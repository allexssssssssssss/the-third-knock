import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Mesh,Ray,Raycaster,Triangle,Vector3} from 'three';
import {createCrossingPerson} from '../../src/crossingCast';
import {visitPose} from '../../src/vision/path';
import {pulse} from '../../src/director/math';

// Mesh bounds reject distant pairs. Once two bounds overlap, test the
// triangle surfaces in world space. A Box3 around the chest Object3D
// would include its sleeves and hands, masking the actual clearance.
function shell(mesh:Mesh){
 const geometry=mesh.geometry,p=geometry.getAttribute('position'),ix=geometry.getIndex()!;
 const points=Array.from({length:p.count},()=>new Vector3());
 const faces=Array.from({length:ix.count/3},(_,i)=>{
  const at=(j:number)=>points[ix.getX(i*3+j)];
  return {triangle:new Triangle(at(0),at(1),at(2)),box:new Box3()}
 });
 const box=new Box3();
 let stamp=-1,triStamp=-1;
 function bounds(i:number){
  if(stamp===i)return box;
  stamp=i;box.makeEmpty();
  for(let j=0;j<points.length;j++)box.expandByPoint(points[j].fromBufferAttribute(p,j).applyMatrix4(mesh.matrixWorld));
  return box
 }
 function near(i:number,other:Box3){
  if(i!==triStamp){
   for(const {triangle:t,box:b} of faces)b.makeEmpty().expandByPoint(t.a).expandByPoint(t.b).expandByPoint(t.c);
   triStamp=i
  }
  return faces.filter(f=>f.box.intersectsBox(other))
 }
 return {name:mesh.name,bounds,near}
}

const ray=new Ray(),hit=new Vector3();
function pierce(a:Vector3,b:Vector3,t:Triangle){
 ray.origin.copy(a);ray.direction.subVectors(b,a);
 const len=ray.direction.length();
 if(len<1e-7)return false;
 ray.direction.multiplyScalar(1/len);
 if(!ray.intersectTriangle(t.a,t.b,t.c,false,hit))return false;
 const d=a.distanceTo(hit);
 return d>1e-6&&d<len-1e-6
}
const through=(s:Triangle,t:Triangle)=>pierce(s.a,s.b,t)||pierce(s.b,s.c,t)||pierce(s.c,s.a,t);
type Shell=ReturnType<typeof shell>;
function cuts(a:Shell,b:Shell,i:number){
 const l=a.bounds(i),r=b.bounds(i);
 if(!l.intersectsBox(r))return false;
 const left=a.near(i,r),right=b.near(i,l);
 for(const s of left)for(const t of right)if(s.box.intersectsBox(t.box)&&
   (through(s.triangle,t.triangle)||through(t.triangle,s.triangle)))return true;
 return false
}

for(const role of ['guest','runner'] as const)for(const q of ['high','low'] as const)
 test(role+' '+q+' / hands, sleeves, coat tails and boots stay clear during the approach',()=>{
  const {root,apply,dispose}=createCrossingPerson(role,q);
  try{
   const cache=new Map<string,Shell>();
   function get(id:string){
    if(!cache.has(id))cache.set(id,shell(root.getObjectByName(id) as Mesh));
    return cache.get(id)!
   }
   const pairs:[Shell,Shell][]=[];
   function pair(a:string,b:string){pairs.push([get(a),get(b)])}
   // Anatomical seams (e.g. shoulder/sleeve or knee/shin) are joined,
   // so the checks are restricted to independently moving surfaces.
   for(const k of ['left_','right_']){
    for(const a of ['chest','pelvis','head','right_tail','left_tail','left_thigh','right_thigh','left_boot','right_boot'])pair(k+'fore',a);
    for(const a of ['left_tail','right_tail','left_thigh','right_thigh','pelvis'])pair(k+'sleeve',a);
    for(const a of ['left_thigh','right_thigh','left_shin','right_shin'])pair(k+'tail',a);
   }
   pair('left_fore','right_fore');pair('left_tail','right_tail');pair('left_boot','right_boot');
   const runner=role==='runner',hz=process.env.C68_COMPANY==='full'?120:20;
   let samples=0;
   for(let i=0;i<hz*9;i++){
    const t=i/hz,p=visitPose(t);
    if(!(runner?p.runnerVisible:p.guestVisible))continue;
    apply(runner?p.runnerTime:p.guestTime,runner?p.actorLook:.34*pulse(1.32,2.96,3.4,4.92,t));
    root.updateMatrixWorld(true);samples++;
    for(const [a,b] of pairs)if(cuts(a,b,i))assert.fail(a.name+' crosses '+b.name+' at '+t);
   }
   assert(samples>hz*(runner?1.9:5.6));
   if(hz===120)console.log(JSON.stringify({role,q,hz,samples,pairs:pairs.length}));
  }finally{dispose()}
 });

// The bright shirt formerly punctured the red scarf in two places on
// the upper chest. Probe the folds in garment space so reframing is safe.
for(const q of ['high','low'] as const)test(q+' / shirt stays under both sides of the neckerchief',()=>{
 const {root,apply,dispose}=createCrossingPerson('runner',q);
 try{
  const p=visitPose(3.35);
  apply(p.runnerTime,p.actorLook);root.updateMatrixWorld(true);
  const m=root.getObjectByName('chest') as Mesh,ink=m.geometry.getAttribute('color');
  const ray=new Raycaster();
  for(const [x,y] of [[-.072,.504],[-.063,.505],[.063,.510]]){
   ray.set(new Vector3(x,y,.3).applyMatrix4(m.matrixWorld),new Vector3(0,0,-1).transformDirection(m.matrixWorld));
   const hits=ray.intersectObject(m,false),first=hits[0]?.face;
   assert.ok(first,'missing scarf surface');
   assert.ok(ink.getX(first.a)>ink.getY(first.a)*2,'exposed shirt at '+[x,y]);
   assert.ok(hits.some(h=>h.face&&ink.getY(h.face.a)>.28),'missing underlayer');
  }
 }finally{dispose()}
});
