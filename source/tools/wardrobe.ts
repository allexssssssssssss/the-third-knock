// Surface-level A3 regression probe. This intentionally measures triangles,
// rather than using an animation marker as a proxy for a skin or cloth seam.
import * as T from 'three';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createPerformer } from '../src/theatre/performer';
import type { Grip,Person } from '../src/contracts/actor';
import type { Quality } from '../src/contracts';

const vec=()=>new T.Vector3();
const n=(v:number)=>+v.toFixed(6);
const mm=(v:number)=>n(v*1000);
const mesh=(root:T.Object3D,part:string)=> {
 const m=root.getObjectByName('performer_'+part);
 assert.ok(m instanceof T.Mesh,part);
 return m as T.Mesh<T.BufferGeometry>;
};
const scenes:[Person,Grip][]=[
 ['carpenter','baton'],['stagehand','baton'],['researcher','baton'],
 ['carpenter','cord'],['carpenter','point'],['father','rope'],['stagehand','rope'],
 ['researcher','point'],['patron','palm'],['today','point'],['today','phone']
];

function seamProbe(root:T.Group,q:Quality){
 const arm=mesh(root,'forearm'),palm=mesh(root,'palm');
 const cols=q==='high'?64:40;
 const a=arm.geometry.attributes.position,b=palm.geometry.attributes.position;
 const na=arm.geometry.attributes.normal,nb=palm.geometry.attributes.normal;
 const armStart=a.count-cols*6,steps=q==='high'?4:3;
 const rows=6+3*steps;
 const surface=Array.from({length:rows},()=>Array.from({length:cols},vec));
 const centre=Array.from({length:rows},vec);
 const edge0=vec(),edge1=vec(),face=vec(),out=vec();
 const local=new T.Matrix4();
 const minimum={wristAlignment:1,wristOrientation:1,triangleAreaMm2:Infinity,shortestMm:Infinity};
 let inverted=0,worst=0,triangles=0;
 function sample(){
  local.copy(arm.matrixWorld).invert().multiply(palm.matrixWorld);
  for(let j=0;j<cols;j++){
   const k=a.count-cols+j;
   edge0.fromBufferAttribute(a,k);
   edge1.fromBufferAttribute(b,j).applyMatrix4(local);
   worst=Math.max(worst,edge0.distanceTo(edge1));
   const cosine=edge0.fromBufferAttribute(na,k).dot(edge1.fromBufferAttribute(nb,j).transformDirection(local));
   minimum.wristAlignment=Math.min(minimum.wristAlignment,cosine);
  }
  for(let i=0;i<rows;i++){
   const center=centre[i].set(0,0,0);
   for(let j=0;j<cols;j++){
    const v=surface[i][j];
    if(i<6)v.fromBufferAttribute(a,armStart+i*cols+j);
    else v.fromBufferAttribute(b,(i-5)*cols+j).applyMatrix4(local);
    center.add(v);
   }
   center.divideScalar(cols);
  }
  function check(p:T.Vector3,r:T.Vector3,t:T.Vector3,center:T.Vector3){
   face.crossVectors(edge0.subVectors(r,p),edge1.subVectors(t,p));
   const area=face.length()*.5;
   const cosine=face.normalize().dot(out.subVectors(p,center).normalize());
   minimum.wristOrientation=Math.min(minimum.wristOrientation,cosine);
   minimum.triangleAreaMm2=Math.min(minimum.triangleAreaMm2,area*1e6);
   minimum.shortestMm=Math.min(minimum.shortestMm,p.distanceTo(r)*1000);
   if(cosine<=0)inverted++;
   triangles++;
  }
  for(let j=0;j<cols;j++)for(let i=0;i<rows-1;i++){
   const next=(j+1)%cols;
   const p=surface[i][j],r=surface[i+1][j],t=surface[i][next],s=surface[i+1][next];
   check(p,r,t,centre[i]);check(s,t,r,centre[i+1]);
  }
 }
 return {sample,report:()=>({
  triangles,inverted,worstGapMm:mm(worst),wristAlignment:n(minimum.wristAlignment),
  wristOrientation:n(minimum.wristOrientation),triangleAreaMm2:n(minimum.triangleAreaMm2),shortestMm:n(minimum.shortestMm)
 })};
}
function cost(root:T.Group){
 let calls=0,triangles=0;
 root.traverseVisible(m=>{
  if(m instanceof T.Mesh){calls++;triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3}
 });
 return {calls,triangles};
}
function shaftContact(root:T.Group){
 const shaft=root.getObjectByName('prop_baton')!;
 const inverse=shaft.matrixWorld.clone().invert();
 const surface=['performer_palm',...['index','middle','ring','little','thumb'].map(n=>'finger_'+n+'_skin')];
 const results:Record<string,number>={};
 for(const name of surface){
  const hand=root.getObjectByName(name) as T.Mesh<T.BufferGeometry>;
  const g=hand.geometry,p=g.attributes.position,index=g.index!;
  const matrix=inverse.clone().multiply(hand.matrixWorld);
  const vertices=Array.from({length:p.count},(_,i)=>vec().fromBufferAttribute(p,i).applyMatrix4(matrix));
  let nearest=Infinity;
  for(let j=0;j<index.count;j+=3){
   let winding=0;
   for(let k=0;k<3;k++){
    const a=vertices[index.getX(j+k)],b=vertices[index.getX(j+(k+1)%3)];
    const x=b.x-a.x,z=b.z-a.z;
    const t=T.MathUtils.clamp(-(a.x*x+a.z*z)/Math.max(1e-14,x*x+z*z),0,1);
    nearest=Math.min(nearest,Math.hypot(a.x+x*t,a.z+z*t));
    winding+=Math.sign(a.x*b.z-a.z*b.x);
   }
   if(Math.abs(winding)===3)nearest=0;
  }
  results[name]=mm(nearest);
 }
 return results;
}
function inspectCloth(root:T.Group){
 const garments=['cuff_linen','cuff_rolled','sleeve_period','sleeve_modern'];
 const cloth:Record<string,{crossings:number,seamMm:number,alignment:number,triangles:number}>={};
 function orient(a:T.Vector2,b:T.Vector2,c:T.Vector2){
  return (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
 }
 for(const name of garments){
  const g=mesh(root,name).geometry,p=g.attributes.position,normal=g.attributes.normal,uv=g.attributes.uv;
  let stride=1;
  while(stride<p.count&&uv.getX(stride)>0)stride++;
  let gap=0,cosine=1,crossings=0;
  assert.ok(g.index&&g.attributes.tailor?.count===p.count);
  for(let j=0;j<p.count;j+=stride){
   gap=Math.max(gap,vec().fromBufferAttribute(p,j).distanceTo(vec().fromBufferAttribute(p,j+stride-1)));
   cosine=Math.min(cosine,vec().fromBufferAttribute(normal,j).dot(vec().fromBufferAttribute(normal,j+stride-1)));
  }
  for(let k=0;k<stride-1;k++){
   const axis=new T.Vector3(Math.cos(uv.getX(k)*Math.PI*2),0,Math.sin(uv.getX(k)*Math.PI*2));
   const line:T.Vector2[]=[];
   for(let j=k;j<p.count;j+=stride){
    line.push(new T.Vector2(axis.dot(vec().fromBufferAttribute(p,j)),p.getY(j)));
   }
   for(let i=1;i<line.length;i++)for(let j=i+2;j<line.length;j++){
    const a=line[i-1],b=line[i],c=line[j-1],d=line[j];
    if(orient(a,b,c)*orient(a,b,d)<0&&orient(c,d,a)*orient(c,d,b)<0)crossings++;
   }
  }
  cloth[name]={crossings,seamMm:mm(gap),alignment:n(cosine),triangles:g.index.count/3};
 }
 // Compute actual centre lines of the three hollow fastenings. Raycast
 // through the shank against the cloth underneath its centre.
 const button=mesh(root,'cuff_button'),{position,uv}=button.geometry.attributes;
 const count=position.count/3,buttons=[];
 const ray=new T.Raycaster();
 for(let k=0;k<3;k++){
  const base=vec(),top=vec(),v=vec();
  let j0=0,j1=0;
  for(let j=k*count;j<(k+1)*count;j++){
   v.fromBufferAttribute(position,j).applyMatrix4(button.matrixWorld);
   if(uv.getY(j)===0){base.add(v);j0++}
   if(uv.getY(j)===1){top.add(v);j1++}
  }
  base.divideScalar(j0);top.divideScalar(j1);
  ray.set(top,base.clone().sub(top).normalize());
  const hit=ray.intersectObject(mesh(root,k===0?'cuff_linen':'sleeve_period'),false)[0];
  assert.ok(hit,'button below cloth, row '+k);
  buttons.push({centreMm:mm(hit.distance),shankMm:mm(base.distanceTo(top)-hit.distance)});
 }
 return {cloth,buttons};
}
export function measure(q:Quality,left:boolean){
 const actor=createPerformer(q,left),{root}=actor;
 const probe=seamProbe(root,q);
 const budget:Record<string,ReturnType<typeof cost>>={};
 let poses=0;
 try{
  for(const [person,grip] of scenes)for(let f=0;f<=10;f++){
   actor.apply({person,grip,flex:f/10,time:3.4});
   root.updateMatrixWorld(true);
   if(!f)budget[person+'-'+grip]=cost(root);
   probe.sample();poses++;
  }
  actor.apply({person:'researcher',grip:'baton',flex:.96,time:154.53});
  root.updateMatrixWorld(true);
  const panels=inspectCloth(root),grips=[];
  for(const person of ['carpenter','stagehand','researcher'] as const){
   actor.apply({person,grip:'baton',flex:.96,time:0});
   root.updateMatrixWorld(true);
   grips.push({person,axisMm:shaftContact(root)});
  }
  return {q,left,poses,skin:probe.report(),budget,...panels,grips};
 }finally{actor.dispose()}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const tag=process.argv[2]??'after';
 assert.ok(['after','before','trial'].includes(tag));
 const rows=[];
 for(const q of ['low','high'] as const)for(const side of [false,true]){
  const row=measure(q,side);
  console.log(q,side,row.skin,row.budget['carpenter-baton']);if(!side)console.log(row.cloth,row.buttons);
  rows.push(row);
 }
 writeFileSync('evidence/codex/c37-wardrobe/'+tag+'-surfaces.json',JSON.stringify(rows,null,2)+'\n');
}
