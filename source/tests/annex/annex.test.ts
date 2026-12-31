import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import * as T from 'three';
import {createAnnex,type Annex,type AnnexState} from '../../src/annex';

const base:AnnexState={time:31,soot:0,smoke:0,heat:0,glow:0,day:.13,door:0,collapse:0};
const fire:AnnexState={time:92,soot:.6,smoke:.53,heat:.9,glow:.8,day:0,door:.51,collapse:.59};
const end:AnnexState={time:401,soot:1,smoke:.1,heat:0,glow:0,day:1,door:1,collapse:1};
const v=(...xyz:[number,number,number])=>new T.Vector3(...xyz);
const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-5,a+' vs '+b);
function visible(root:T.Object3D){
  const meshes:T.Mesh[]=[];
  root.traverseVisible(o=>{if(o instanceof T.Mesh)meshes.push(o)});
  return meshes;
}
function ray(root:T.Object3D,origin:T.Vector3,dir:T.Vector3,far:number){
  return new T.Raycaster(origin,dir.normalize(),0,far).intersectObjects(visible(root),false);
}
function stamp(a:Annex){
  const hash=createHash('sha256');
  a.root.traverse(o=>{
    hash.update(JSON.stringify([o.visible,o.name,o.matrixWorld.elements]));
    if(o instanceof T.Mesh){
      const g=o.geometry as T.BufferGeometry;
      for(const attr of [g.index!,...Object.values(g.attributes)]){
        hash.update(Buffer.from(attr.array.buffer,attr.array.byteOffset,attr.array.byteLength));
      }
      hash.update(JSON.stringify([o.material.color,o.material.emissive,o.material.opacity]));
    }
  });
  return hash.digest('hex');
}
function refs(root:T.Group){
  const geo=new Set<T.BufferGeometry>(),mat=new Set<T.MeshStandardMaterial>(),textures=new Set<T.Texture>();
  const nodes:T.Object3D[]=[];
  root.traverse(o=>{
    nodes.push(o);
    if(o instanceof T.Mesh){
      geo.add(o.geometry);mat.add(o.material);
      if(o.material.map)textures.add(o.material.map);
    }
  });
  return {geo,mat,textures,nodes,resources:[...geo,...mat,...textures]};
}

for(const quality of ['high','low'] as const)for(const place of ['foyer','vestibule','dance'] as const){
  const high=quality==='high',label=quality+' '+place;
  test(label+' / dimensions, bounds, geometry and budgets',t=>{
    const a=createAnnex(place,quality);
    const {textures,nodes,geo}=refs(a.root);
    let bytes=0;
    for(const t of textures)bytes+=t.image.width*t.image.height*4*4/3;
    assert.ok(bytes>0&&bytes<16*1024**2);
    for(const o of nodes){
      assert.ok(o.userData.basis&&['estimate','invented','documented'].includes(o.userData.evidence));
      assert.ok(!(o instanceof T.Camera||o instanceof T.Light));
    }
    for(const g of geo){
      const n=g.getAttribute('position').count;
      assert.ok(n>2&&g.index!.array.every(x=>x>=0&&x<n));
      for(const attr of Object.values(g.attributes)){
        assert.equal(attr.count,n);assert.ok(attr.array.every(Number.isFinite));
      }
    }
    assert.equal(a.views.length,3);
    const bounds=new T.Box3(v(...a.bounds.min),v(...a.bounds.max)).expandByScalar(.0001);
    const H=place==='dance'?4.35:place==='vestibule'?4.45:5.95;
    const X=place==='dance'?4.9:18.2,Z=place==='dance'?3.8:2.9;
    const floor=a.root.getObjectByName('pavement') as T.Mesh;
    const p=floor.geometry.getAttribute('position');
    for(let i=0;i<4;i++){
      near(Math.abs(p.getX(i)),X);near(Math.abs(p.getZ(i)),Z);
      near(p.getY(i),p.getZ(i)*(place==='dance'?.022:0));
    }
    const head=ray(a.root,v(.42,2,.19),v(0,1,0),8);
    assert.ok(head.length&&head[0].point.y<=H+.001&&head[0].point.y>H-2.55);
    let tris=0,draws=0;
    for(const s of [base,fire,end,{...fire,collapse:.34,door:1.4}]){
      a.apply(s);
      for(const o of nodes)assert.ok(o.matrixWorld.elements.every(Number.isFinite));
      const meshes=visible(a.root);
      draws=Math.max(draws,meshes.length);
      tris=Math.max(tris,meshes.reduce((t,o)=>t+o.geometry.index!.count/3,0));
      const pt=new T.Vector3();
      for(const o of meshes){
        if(o.name.startsWith('image_'))continue;
        const pos=o.geometry.getAttribute('position');
        for(let i=0;i<pos.count;i++){
          pt.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);
          if(!bounds.containsPoint(pt))assert.fail(o.name+' '+pt.toArray());
        }
      }
      for(const camera of a.views){
        const pos=v(...camera.pos),dir=v(...camera.look).sub(pos);
        assert.ok(bounds.containsPoint(pos)&&camera.fov>25&&camera.fov<=84);
        assert.equal(ray(a.root,pos,dir,.28).length,0);
      }
    }
    assert.ok(draws<=(high?60:32)&&tris<=(high?210000:85000));
    t.diagnostic(JSON.stringify({draws,tris,bytes:Math.ceil(bytes)}));a.dispose();
  });

  test(label+' / hinges follow the port normal, closed and open rays, floors and jambs',()=>{
    const a=createAnnex(place,quality);
    assert.equal(a.ports.length,place==='dance'?1:place==='foyer'?5:4);
    for(const door of [-.2,0,.5,1,1.3]){
      a.apply({...base,door});
      for(const [id,p] of a.ports.entries()){
        const dir=v(...p.normal),c=v(...p.center);
        near(dir.length(),1);near(dir.z*c.z,place==='dance'?3.8:2.9);
        near(c.y-p.height/2,place==='dance'?3.8*.022:0);
        for(const s of [-1,1]){
          const leaf=a.root.getObjectByName('leaf_'+id+'_'+s)!;
          near(leaf.position.x,c.x+s*p.width/2);
          const tip=v(-s*p.width/2,1,0).applyMatrix4(leaf.matrixWorld);
          near(tip.clone().sub(leaf.position).dot(dir),p.width*.5*Math.sin(Math.min(1,Math.max(0,door))*Math.PI/2));
          if(door>=1)near(tip.x,leaf.position.x);
          const jamb=c.clone().add(v(s*(p.width/2+.09),0,0)).addScaledVector(dir,-.38);
          assert.ok(ray(a.root,jamb,dir,1).length>0);
        }
        if(door===.5)continue;
        for(const u of [-.39,-.19,0,.19,.39])for(const t of [-.41,-.15,.24,.41]){
          const from=c.clone().add(v(p.width*u,p.height*t,0)).addScaledVector(dir,-.29);
          const hits=ray(a.root,from,dir,.85);
          if(door<=0)assert.ok(hits[0]?.object.name.startsWith('leaf_'),id+' '+u+' '+t);
          else assert.equal(hits.length,0,hits[0]?.object.name);
        }
      }
    }
    a.dispose();
  });

  test(label+' / rewind, stable mesh buffers, resource ownership',()=>{
    const a=createAnnex(place,quality),before=refs(a.root);
    const events=before.resources.map(()=>0);
    before.resources.forEach((r,i)=>r.addEventListener('dispose',()=>{events[i]++}));
    const idle=stamp(a);
    a.apply(Object.freeze(fire));const middle=stamp(a);
    assert.notEqual(middle,idle);a.apply(end);assert.notEqual(stamp(a),middle);
    for(let j=0;j<55;j++)a.apply({...fire,collapse:j/54,door:1-j/54,time:j+.3});
    a.apply(fire);assert.equal(stamp(a),middle);
    a.apply(base);assert.equal(stamp(a),idle);
    const after=refs(a.root);
    for(const key of ['nodes','resources'] as const){
      assert.equal(after[key].length,before[key].length);
      after[key].forEach((o,i)=>assert.equal(o,before[key][i]));
    }
    assert.deepEqual(events,events.map(()=>0));
    a.dispose();a.dispose();a.apply(fire);
    assert.equal(a.root.children.length,0);assert.deepEqual(events,events.map(()=>1));
  });

  if(place==='dance')test(label+' / clipping, correspondence, silver loss and parallax',()=>{
    const a=createAnnex(place,quality),main=a.root.getObjectByName('interior')!;
    const virtual=a.root.getObjectByName('virtual_room')!;
    const wall=a.root.getObjectByName('mirror_aperture')!;
    const glass=a.root.getObjectByName('silver')!;
    const start=v(0,1.5,2);
    for(const x of [-4.1,-2.2,.32,2,4.1])for(const y of [.12,1.65,3.49,3.88]){
      const d=v(x,y,-3.8).sub(start);
      const inside=Math.abs(x)<3.81&&y<3.63;
      assert.equal(ray(glass,start,d,10).length>0,inside);
      assert.equal(ray(wall,start,d,10).length>0,!inside);
      if(inside)assert.ok(ray(virtual,start,d,20).length>0);
    }
    // The centre seam is a physical 11 mm strip over the silver.
    assert.ok(ray(wall,start,v(0,0,-1),6).length);
    const path:number[]=[];
    for(const pose of [base,fire,end,base]){
      a.apply(pose);
      const losses=visible(a.root).filter(o=>o.name.startsWith('lost_silver_')).length;
      assert.equal(losses,pose===end?3:pose===fire?2:0);
      for(const src of main.children){
        const clone=virtual.getObjectByName('image_'+src.name) as T.Mesh;
        assert.equal(clone.geometry,(src as T.Mesh).geometry);
        const p=v(.4,1,.2).applyMatrix4(src.matrixWorld),q=v(.4,1,.2).applyMatrix4(clone.matrixWorld);
        near(q.z,-7.6-p.z);near(q.y,p.y);near(q.x,p.x);
        if(src.name==='leaf_0_1')path.push(q.z);
      }
    }
    assert.equal(new Set(path).size,3);
    const reflected=v(-3.46,1.1,-7.6+1.53);
    const intercepts=a.views.map(c=>{
      const eye=v(...c.pos);
      const hit=eye.clone().lerp(reflected,(-3.8-eye.z)/(reflected.z-eye.z));
      const incident=hit.clone().sub(eye).normalize().reflect(v(0,0,1));
      near(incident.dot(v(-3.46,1.1,-1.53).sub(hit).normalize()),1);
      return hit.x;
    });
    assert.ok(Math.max(...intercepts)-Math.min(...intercepts)>.8);a.dispose();
  });
  if(place==='foyer')test(label+' / open sky, bearing surfaces and intact boundaries',()=>{
    const a=createAnnex(place,quality);
    const up=v(0,1,0),eye=v(-2.81,1.7,.34);
    assert.ok(ray(a.root,eye,up,6).length);
    a.apply(end);assert.equal(ray(a.root,eye,up,6).length,0);
    assert.ok(ray(a.root,v(6,2,.1),up,6).length);
    for(let i=0;i<4;i++){
      const o=a.root.getObjectByName('slab_'+i)!;
      const box=new T.Box3().setFromObject(o,true);near(box.min.y,0);near(box.max.y,.127);
    }
    const debris=a.root.getObjectByName('rubble')!;
    assert.ok(debris.visible);assert.ok(new T.Box3().setFromObject(debris,true).min.y>=-.0001);
    a.apply(base);assert.ok(!debris.visible&&ray(a.root,eye,up,6).length>0);
    a.dispose();
  });
}
