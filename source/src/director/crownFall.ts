import * as T from 'three';
import type {Quality,XYZ} from '../contracts';
import {iron,Shop,slate,variation} from '../street/kit';
import type {StreetReading} from './streetTime';
import {courses,firstCrack,stonePose,type Stone} from './crownFallMotion';
import {ease} from './math';

const basis='Inferred joints, outward failure and resting places above the foyer. The surviving front is conjectural.';
type Batch=T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;

function stoneGeometry(chip:boolean,pieces:Stone[]){
 const k=new Shop('low'),b=k.cut('cut_limestone');
 // Unequal arrises and oblique exposed facets. Keep the broad dressed
 // faces in their original planes while the courses are still in bond.
 const points=chip?[[-.5,-.23],[.09,-.46],[.5,-.13],[.29,.39],[-.11,.5],[-.47,.17]]:
  [[-.457,-.5],[.473,-.5],[.5,-.451],[.5,.422],[.468,.5],[-.477,.5],[-.5,.439],[-.5,-.337]];
 const back=[[-.271,-.5],[.353,-.5],[.474,-.219],[.47,.154],[.339,.448],[-.385,.5],[-.5,.136],[-.445,-.227]];
 const point=(i:number,z:number):XYZ=>{
  const [x,y]=(z<0&&!chip?back:points)[i];
  const r=chip?.67+.33*variation(i+z):1;
  return [x*r,y*r,z*(chip?.29+.21*variation(i-71*z):.5)]
 };
 for(let i=0;i<points.length;i++){
  const j=(i+1)%points.length;
  b.triangle(point(i,-1),point(j,-1),point(j,1),i%2?0xbaa78e:0xd2c1a8);
  b.triangle(point(i,-1),point(j,1),point(i,1),i%2?0xe1ceb1:0xffffff);
  b.triangle([0,0,.5],point(i,1),point(j,1),i%2&&chip?0xf6ddbe:0xffffff);
  b.triangle([0,0,-.5],point(j,-1),point(i,-1),i%2?0xbaa58c:0xddc8b1)
 }
 const g=b.geometry();k.finish();
 const bond=new T.InstancedBufferAttribute(new Float32Array(pieces.length*4),4);
 pieces.forEach(({x,y,z,tint},i)=>bond.setXYZW(i,x,y,z,chip?2:tint===slate?.43:1));
 g.setAttribute('bond',bond);return g
}
// Carry the old soot pattern with the outward face. Core of the
// stone exposed by the break is lighter than the weathered outer crust.
function fractureSurface(original:T.MeshStandardMaterial){
 const m=original.clone();
 m.name='crown_limestone';m.customProgramCacheKey=()=>'crown_limestone';
 m.onBeforeCompile=(s,r)=>{
  original.onBeforeCompile(s,r);
  s.vertexShader='attribute vec4 bond; varying float fresh;\n'+s.vertexShader.replace('#include <worldpos_vertex>',`
   vec3 span=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
   float outcrop=smoothstep(.05,.84,length(instanceMatrix[3].xyz-bond.xyz));
   street=bond.xyz+position*span;
   fresh=bond.w>1.5?.84:outcrop*bond.w*(.59-.46*pow(abs(normal.z),8.));
   #include <worldpos_vertex>`);
  s.fragmentShader='varying float fresh;\n'+s.fragmentShader.replace('#include <roughnessmap_fragment>',`
   diffuseColor.rgb=mix(diffuseColor.rgb,vColor.rgb*(.28+.79*dust+.14*fleck(87.*xy)),fresh);
   #include <roughnessmap_fragment>`)
 };
 return m
}
function railGeometry(){
 const k=new Shop('low'),b=k.cut('iron_fret');
 b.box(0,0,0,1,1,1,iron);
 const g=b.geometry();k.finish();return g
}
function batch(name:string,geometry:T.BufferGeometry,mat:T.MeshStandardMaterial,n:number):Batch{
 const mesh=new T.InstancedMesh(geometry,mat,n);
 mesh.name=name;mesh.frustumCulled=false;mesh.receiveShadow=true;
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
 return mesh
}
function source(house:T.Group,name:string){
 const m=house.getObjectByName(name);
 if(!(m instanceof T.Mesh))throw Error('Missing street crown element '+name);
 return m as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
}

/** The stepped head loses its backing with the front roof bays. The
 * five attic lights, their cornice and the surviving end frame stay put. */
export class CrownFall{
 readonly root=new T.Group();
 private stepped:T.Mesh;
 private broken:T.Mesh;
 private ironwork:T.Mesh;
 private courses:Stone[];
 private chips:Stone[];
 private stone:Batch;
 private flakes:Batch;
 private rail:Batch;
 private matrix=new T.Matrix4();
 private hinge=new T.Matrix4();
 private bar=new T.Matrix4();
 private clock=NaN;
 private open=false;
 private previous?:boolean[];
 private done=false;
 constructor(house:T.Group,quality:Quality){
  const stepped=this.stepped=source(house,'stepped_crown');
  this.broken=source(house,'broken_crown');
  const fret=this.ironwork=source(house,'attic_fret');
  const {stones,chips}=courses();
  this.courses=stones;
  this.chips=(quality==='high'?chips:chips.filter((_,i)=>i%3===0)).sort((a,b)=>a.end-b.end);
  const surface=fractureSurface(stepped.material);
  this.stone=batch('fractured_courses',stoneGeometry(false,stones),surface,stones.length);
  this.flakes=batch('limestone_spalls',stoneGeometry(true,this.chips),surface,this.chips.length);
  this.rail=batch('bent_fret',railGeometry(),fret.material,90);
  this.stone.castShadow=this.rail.castShadow=true;
  const color=new T.Color();
  stones.forEach((p,i)=>this.stone.setColorAt(i,color.set(p.tint)));
  this.chips.forEach((p,i)=>this.flakes.setColorAt(i,color.set(p.tint)));
  this.root.name='crown_fall';
  this.root.add(this.stone,this.rail,this.flakes);
  this.root.traverse(o=>{o.userData={evidence:'invented',basis}});
  this.root.visible=false;this.pose(0,false)
 }
 // Hinges are on the ledge, not the midpoints of the crossed straps.
 // The projecting toe of the centre panel drags the rail over.
 private bend(t:number){
  let n=0;
  const m=this.matrix,h=this.hinge,b=this.bar,rail=this.rail;
  for(let i=0;i<30;i++){
   const x=(i-14.5)*.962,edge=i===0?-1:i===29?1:0;
   const load=1-ease(1.66,3.85,Math.abs(x+.6));
   const phase=t-(firstCrack+1.68+.034*(x+2));
   const sag=load*((1.21+.28*variation(i))*ease(0,.53,phase)+.08*Math.sin(14*phase)*ease(.32,.73,phase)*(1-ease(.69,1.43,phase)));
   h.makeRotationX(sag).setPosition(x,20.387,-6.28);
   b.makeScale(.962+.21*Math.abs(edge),.061,.136).setPosition(edge*.105,.706,-.006);
   rail.setMatrixAt(n++,m.multiplyMatrices(h,b));
   for(const side of [-1,1]){
    b.makeRotationZ(side*.62).scale(strap).setPosition(0,.345,0);
    rail.setMatrixAt(n++,m.multiplyMatrices(h,b))
   }
  }
  rail.instanceMatrix.needsUpdate=true
 }
 apply(s:StreetReading){
  if(this.done)return;
  const t=s.release.hall,open=s.foyer.fall>=.58;
  const active=s.build>=.6394&&t>firstCrack;
  this.previous=[this.stepped.visible,this.broken.visible,this.ironwork.visible];
  // The original model switches to a static remnant according to the
  // damage curve. Restore the actual construction prefix even on a seek.
  this.stepped.visible=!active&&this.stepped.geometry.drawRange.count>0;
  this.broken.visible=false;
  this.ironwork.visible=!active&&s.build>.846;
  this.root.visible=active;
  this.rail.visible=s.build>.846;
  this.pose(active?Math.min(t,8):0,active&&open)
 }
 private pose(t:number,open:boolean){
  if(t===this.clock&&this.open===open)return;
  this.clock=t;this.open=open;
  this.bend(t);
  for(let i=0;i<this.courses.length;i++)
   this.stone.setMatrixAt(i,stonePose(this.courses[i],t,open,this.matrix));
  this.stone.instanceMatrix.needsUpdate=true;
  let count=0;
  for(const p of this.chips){
   if(t<p.end)break;
   this.flakes.setMatrixAt(count++,stonePose(p,t,open,this.matrix))
  }
  // A seek also restores unused matrices, even when the group is hidden.
  this.flakes.instanceMatrix.array.fill(0,count*16);
  this.flakes.count=count;this.flakes.visible=count>0;
  if(count)this.flakes.instanceMatrix.needsUpdate=true
 }
 dispose(){
  if(this.done)return;
  this.done=true;
  if(this.previous)[this.stepped.visible,this.broken.visible,this.ironwork.visible]=this.previous;
  // The iron still borrows its material from the architect's model.
  this.stone.material.dispose();
  for(const mesh of [this.stone,this.flakes,this.rail]){mesh.dispose();mesh.geometry.dispose()}
  this.root.removeFromParent();this.root.clear()
 }
}
const strap=new T.Vector3(1.19,.054,.063);
