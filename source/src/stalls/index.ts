import {
  Color,DoubleSide,Group,InstancedMesh,Matrix4,Mesh,MeshBasicMaterial,MeshStandardMaterial,
  PlaneGeometry,Vector3,type BufferGeometry,type Material,type Object3D,type Texture
} from 'three';
import type {Quality,View} from '../contracts';
import {chair,Stock} from './joinery';
import {textiles} from './weave';
import {layouts,noise,floor,paths,sideX,crossZ,type Place,type Aisles,type Seating} from './plan';
export {seatCount,type Aisles,type Seating} from './plan';

const styles:Seating[]=['velvet','cane','oak'];
function group(name:string){
  const g=new Group();g.name=name;return g;
}
function runners(plan:Aisles){
  const rug=new Stock(),h=floor+.006;
  function strip(x:number,z:number,w:number,d:number,across=false){
    const y=across?h+.004:h,k=(across?w:d)/(across?1.88:1.95);
    rug.quad([[x-w/2,y,z-d/2],[x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2]],
      0xffffff,across?[[0,0],[1,0],[1,k],[0,k]]:[[0,0],[0,k],[1,k],[1,0]]);
  }
  strip(0,11.16,2.49,14.08);
  for(const s of [-1,1]){
    if(plan!=='centre')strip(sideX*s,10.19,.99,11.94);
    if(plan==='cross')strip(s*4.01,crossZ,5.53,1.02,true);
  }
  return rug.finish();
}

// Locate the supporting rear foot and the upper edge of each actual chair.
// At rest both touch the floor. Recentring uses the rotated bounds.
function topple(parts:BufferGeometry[]){
  const points:Vector3[]=[];
  for(const g of parts){
    const attr=g.getAttribute('position');
    for(let i=0;i<attr.count;i++)points.push(new Vector3().fromBufferAttribute(attr,i));
  }
  let lo=1.24,hi=1.74;
  for(let i=0;i<32;i++){
    const a=(lo+hi)/2;
    let foot=Infinity,back=Infinity;
    for(const p of points){
      const y=p.y*Math.cos(a)-p.z*Math.sin(a);
      if(p.y<.5)foot=Math.min(foot,y);else back=Math.min(back,y);
    }
    if(foot<back)lo=a;else hi=a;
  }
  const turn=new Matrix4().makeRotationX(lo);
  let bottom=Infinity,near=Infinity,far=-Infinity;
  for(const p of points){
    p.applyMatrix4(turn);bottom=Math.min(bottom,p.y);
    near=Math.min(near,p.z);far=Math.max(far,p.z);
  }
  return turn.setPosition(0,-bottom+.000001,-(near+far)/2);
}

function placement(p:Place){
  return new Matrix4().makeRotationY(p.yaw).setPosition(p.x,floor,p.z);
}
function wrecks(plan:Aisles){
  const result:Place[]=[];
  for(const p of layouts[plan]){
    if(noise(p.id+814)>.39||Math.hypot(p.x,p.z-10.3)<3.04)continue;
    if(plan==='cross'&&Math.abs(p.z-crossZ)<1.16)continue;
    if(result.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<1.42))continue;
    result.push(p);
  }
  return result;
}
function shards(plan:Aisles,broken:Place[]){
  const debris=new Stock();
  for(const p of layouts[plan]){
    if(broken.includes(p))continue;
    const n=p.id*13;
    for(let i=0;i<(noise(n)>.44?3:1);i++){
      const k=n+i*4,len=.09+.185*noise(k+1),angle=noise(k+2)*Math.PI;
      const x=p.x+.10*(noise(k+3)-.5),z=p.z+.16*(noise(k+4)-.5);
      const dx=Math.sin(angle)*len,dz=Math.cos(angle)*len;
      const thick=.023+noise(k+7)*.044;
      // Irregular split planks with an exposed end grain.
      const part=(s:number,width:number,top:number)=>{
        const r=width/(2*len),a=x+dx*s,b=z+dz*s;
        return [[a-dz*r,floor,b+dx*r],[a+dz*r,floor,b-dx*r],
          [a+dz*r,floor+top,b-dx*r],[a-dz*r,floor+top,b+dx*r]] as [number,number,number][];
      };
      const a=part(-1,thick,.022),b=part(0,thick*1.23,thick*1.77),c=part(1,thick*.53,.014);
      debris.skin([a,b,c],[0x9f764a,0x53453f,0x342624]);
      debris.quad(a,0xdaa475);debris.quad(c,0x7d5942);
    }
  }
  return debris.finish();
}

export function createStalls(quality:Quality){
  const high=quality==='high',root=group('invented_parterre');
  const maps=textiles(high);
  function material(name:string,map:Texture|null,roughness:number,metalness=0){
    const mat=new MeshStandardMaterial({map,roughness,metalness,vertexColors:true,side:DoubleSide});
    mat.name='stalls_'+name;
    return mat;
  }
  const wood=material('polished_wood',maps.wood,.44);
  const gilt=material('brass',null,.31,.48);
  const fabric=material('carmine',maps.velvet,.84);
  const cane=material('rush',maps.cane,.79);
  cane.alphaTest=.39;
  const rug=material('runner',maps.carpet,.93);
  rug.alphaTest=.29;
  const remnants=material('splinters',maps.wood,.97);
  const shadow=new MeshBasicMaterial({map:maps.shade,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  shadow.name='stalls_contact';
  const shade=new PlaneGeometry(.88,.9).rotateX(-Math.PI/2).translate(0,.003,0);
  const models=styles.map(s=>{
    const geo=chair(s,high);
    return {style:s,geo,tip:topple(Object.values(geo)),fill:s==='velvet'?fabric:s==='cane'?cane:wood};
  });
  function copies(parent:Group,name:string,g:BufferGeometry,m:Material,places:Place[],fall?:Matrix4){
    const mesh=new InstancedMesh(g,m,places.length);
    mesh.name=name;
    places.forEach((p,i)=>{
      const matrix=placement(p);
      if(fall){
        const edge=Math.abs(Math.abs(p.x)-sideX)<1.09;
        matrix.makeRotationY(edge?(noise(3*p.id)-.5)*.39:p.yaw+(noise(3*p.id)-.5)*.52);
        matrix.setPosition(p.x,floor,p.z).multiply(fall);
      }
      mesh.setMatrixAt(i,matrix);
      if(m!==shadow){
        const scale=.76+.29*noise(p.id+390);
        mesh.setColorAt(i,new Color(scale,scale*(.92+.09*noise(p.id)),scale*.94));
      }
    });
    mesh.computeBoundingSphere();
    parent.add(mesh);
  }
  const plans=paths.map(plan=>{
    const layout=group('aisles_'+plan),places=layouts[plan],fallen=wrecks(plan);
    const carpet=new Mesh(runners(plan),rug);
    carpet.name='runner_'+plan;
    const fragments=new Mesh(shards(plan,fallen),remnants);
    fragments.name='split_rails_'+plan;
    layout.add(carpet,fragments);
    copies(layout,'floor_marks_'+plan,shade,shadow,places);
    const sets=models.map(({style,geo,tip,fill})=>{
      const states=[false,true].map(fall=>{
        const prefix=style+'_'+plan+(fall?'_overturned':'_standing');
        const row=group(prefix);
        const batch=(name:string,g:BufferGeometry,m:Material)=>
          copies(row,prefix+'_'+name,g,m,fall?fallen:places,fall?tip:undefined);
        batch('frames',geo.frame,wood);batch('panels',geo.panel,fill);batch('brass',geo.trim,gilt);
        layout.add(row);return row;
      });
      return {style,intact:states[0],fallen:states[1]};
    });
    root.add(layout);
    return {plan,layout,fragments,sets};
  });

  const geometries=new Set<BufferGeometry>(),materials=new Set<Material>(),batches:InstancedMesh[]=[];
  root.traverse((o:Object3D)=>{
    o.userData.evidence='invented';
    if(o instanceof Mesh){
      geometries.add(o.geometry);materials.add(o.material);
      if(o instanceof InstancedMesh)batches.push(o);
    }
  });
  root.visible=false;
  let disposed=false;
  function apply(view:Readonly<View>,seating:Seating,aisles:Aisles){
    if(disposed)return;
    const ruin=view.era==='ruin'||view.fall.hall>.45;
    root.visible=view.era!=='dismantled'&&view.era!=='timber'&&
      (view.build>=.75||view.era==='ruin'||view.era==='repaired');
    for(const entry of plans){
      entry.layout.visible=entry.plan===aisles;
      entry.fragments.visible=ruin;
      for(const variant of entry.sets){
        variant.intact.visible=variant.style===seating&&!ruin;
        variant.fallen.visible=variant.style===seating&&ruin;
      }
    }
    const smoke=Math.min(1,Math.max(0,view.soot.hall));
    const char=ruin?1:smoke;
    const light=1-.88*char;
    for(const m of [wood,gilt,fabric,cane])m.color.setRGB(light,light*(1-.06*char),light*(1-.1*char));
    gilt.metalness=.48-.38*char;
    wood.roughness=.44+.51*char;
    // Lose the colour of the pile, keep the path legible under ash.
    rug.map=ruin?maps.ash:maps.carpet;
    rug.color.setRGB(1-.60*char,1-.68*char,1-.69*char);
    shadow.map=ruin?maps.print:maps.shade;
    shadow.opacity=ruin?.57:.94;
  }
  function dispose(){
    if(disposed)return;
    disposed=true;root.visible=false;
    for(const batch of batches)batch.dispose();
    for(const geo of geometries)geo.dispose();
    for(const m of materials)m.dispose();
    for(const tex of Object.values(maps))tex.dispose();
    root.clear();
  }
  return {root,apply,dispose};
}
