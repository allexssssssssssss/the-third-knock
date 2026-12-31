import {Mesh,Vector3,Raycaster,Triangle,PerspectiveCamera,type ShaderMaterial,type BufferGeometry,type Group} from 'three';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {createAnnex} from '../../src/annex';
import {clean} from '../../src/annex/kit';
import {createFoyerOutlook} from '../../src/foyerOutlook';
import {walkable} from '../../src/app/walk';
import type {Quality} from '../../src/contracts';

export const views:[string,number,number,number,number,number,number][]=[
 ['west',-13.74,.44,1,.088,.43,69],['east',13.74,.44,-1,.088,.43,69],
 ['left',-.63,1.5,0,.10,1,69],['centre',0,1.5,0,.10,1,69],['right',.63,1.5,0,.10,1,69],
 ['balcony',5.49,1.76,-.38,.092,1,66],['across',-5.3,-1.6,.18,.2,1,59],
 ['diagonal',-11.35,.76,1,.19,.57,69]
];
export function lens([,x,z,dx,dy,dz,fov]:typeof views[number]){
 const cam=new PerspectiveCamera(fov,16/9,.028,85);
 cam.position.set(x,1.61,z);cam.lookAt(x+dx,1.61+dy,z+dz);cam.updateMatrixWorld();return cam
}
export function aperture(eye:Vector3,v:Vector3){
 const f=(2.90-eye.z)/(v.z-eye.z);
 const x=eye.x+(v.x-eye.x)*f,y=eye.y+(v.y-eye.y)*f;
 return f>0&&f<1&&Math.abs(x)<=17.245&&Math.abs(x-5.2*Math.round(x/5.2))<=1.645&&y>=.47&&y<=5.12
}
function hash(g:BufferGeometry){
 const h=createHash('sha256');
 for(const a of [...Object.values(g.attributes),g.index!])h.update(new Uint8Array(a.array.buffer,a.array.byteOffset,a.array.byteLength));
 return h.digest('hex')
}
export function audit(q:Quality,save?:(root:Group,q:Quality)=>void){
 const model=createAnnex('foyer',q),root=model.root;
 const mesh=(name:string)=>root.getObjectByName(name) as Mesh;
 const sky=mesh('daylight'),trim=mesh('joinery'),old=trim.geometry,skyGeo=sky.geometry;
 const initial=hash(old),before=sky.visible;
 const objects=()=>{const ids:number[]=[];root.traverse(o=>ids.push(o.id));return ids};
 const ids=objects();
 const handle=createFoyerOutlook(root,q);
 const town=mesh('foyer_outlook') as Mesh<BufferGeometry,ShaderMaterial>;
 assert.ok(town?.visible&&!sky.visible&&town.userData.evidence==='invented'&&town.userData.basis);
 assert.ok(createFoyerOutlook(root,q)===handle);
 assert.equal(objects().length,ids.length+1);
 const g=town.geometry,material=town.material,stamp=hash(g),index=g.index!,triangles=index.count/3;
 assert.ok(triangles<=(q==='high'?15000:5400));
 assert.ok(!town.castShadow&&!town.receiveShadow&&!material.transparent&&!g.groups.length&&!material.fragmentShader.includes('sampler'));
 const {position:p,signal}=g.attributes;
 for(const a of Object.values(g.attributes))assert.ok(a.count===p.count&&a.array.every(Number.isFinite));
 let minArea=Infinity,night=0,day=0;
 const pts=Array.from({length:p.count},(_,i)=>new Vector3().fromBufferAttribute(p,i));
 for(let k=0;k<index.count;k+=3){
  const [a,b,c]=[0,1,2].map(j=>index.getX(k+j));
  assert.ok(a<p.count&&b<p.count&&c<p.count);
  minArea=Math.min(minArea,new Triangle(pts[a],pts[b],pts[c]).getArea());
  if(signal.getX(a)>.04)night++;
  if(signal.getX(a)>.94)day++
 }
 assert.ok(minArea>1e-8&&night>day);
 const cut=(old.index!.count-trim.geometry.index!.count)/3;
 assert.equal(cut,756);assert.equal(skyGeo.index!.count/3,84);
 const set=(d:number,s:number)=>{
  model.apply({...clean,day:d,smoke:s,collapse:1});handle.update(d,s);
  assert.equal(material.uniforms.day.value,d);assert.equal(material.uniforms.smoke.value,s);
  assert.equal(hash(town.geometry),stamp)
 };
 set(1,0);set(0,.82);set(1,0);
 const ray=new Raycaster(),inside:Mesh[]=[];
 root.traverseVisible(o=>{if(o instanceof Mesh&&o!==town)inside.push(o)});
 const shoot=(eye:Vector3,t:Vector3)=>ray.set(eye,t.clone().sub(eye).normalize());
 const gate=(eye:Vector3,t:Vector3)=>{
  shoot(eye,t);const hit=ray.intersectObject(town,false)[0];
  return hit&&aperture(eye,hit.point)?hit:null
 };
 // Outside the seven openings the shader must never contribute. Test the
 // worst walkable angles at both ends, including bottom and top corners.
 let grazing=0;
 for(const x of [-17.12,-6.8,0,9.7,17.12])for(const z of [-1.23,1.78]){
  const eye=new Vector3(x,1.61,z);
  for(let i=-3;i<=3;i++)for(const delta of [-1.51,1.51])for(const y of [.57,4.99]){
   const t=new Vector3(5.2*i+delta,y,2.9);
   const exit=eye.clone().lerp(t,(3.26-z)/(2.9-z));
   if(Math.abs(exit.x-5.2*i)>1.64||exit.y<.47||exit.y>5.12)continue;
   const hit=gate(eye,t);assert.ok(hit&&hit.distance<85);grazing++
  }
 }
 assert.ok(grazing>12);
 const probes=[];
 for(const view of views){
  const cam=lens(view),eye=cam.position;
  assert.ok(walkable('foyer',eye.x,eye.z));
  const nearest=5.2*Math.round(eye.x/5.2);
  let uncovered=0,skyCount=0,blocked=0,missing=0;
  for(let i=-4;i<=4;i++)for(let j=0;j<6;j++){
   const target=new Vector3(nearest+i*.355, .89+j*.757,3.02);
   const hit=gate(eye,target);
   const roomHit=ray.intersectObjects(inside,false)[0];
   if(roomHit&&roomHit.distance<(hit?.distance??Infinity)){blocked++;continue}
   if(!hit){missing++;continue}
   assert.ok(hit.distance<85);uncovered++;
   if(signal.getX(hit.face!.a)<0)skyCount++
  }
  assert.ok(!missing&&uncovered>0&&skyCount>0,JSON.stringify({view,missing,uncovered,skyCount}));
  probes.push({name:view[0],uncovered,skyCount,blocked})
 }
 // Each mullion and horizontal rail must win depth at the front of the opening.
 let frameHits=0,wallHits=0;
 for(let i=-3;i<=3;i++){
  const x=i*5.2,eye=new Vector3(x+.27,1.61,1.58);
  for(const [dx,y] of [[0,1.7],[.8225,2.4],[-.8225,2.1],[.39,2.795]]){
   const t=new Vector3(x+dx,y,3.02),outside=gate(eye,t);
   const frame=ray.intersectObject(trim,false)[0];assert.ok(frame&&outside&&frame.distance<outside.distance);
   frameHits++
  }
  for(const s of [-1,1]){
   const t=new Vector3(x+s*1.98,2.31,2.9);
   assert.ok(!gate(eye,t));assert.ok(ray.intersectObject(mesh('envelope'),false).length);wallHits++
  }
 }
 const origin=new Vector3(-2,1.61,-1);
 let roof=0;
 for(const x of [-7,-5,-3,-1,1,2])for(const z of [-.6,.1,.79]){
  const t=new Vector3(x,5.95,z);
  assert.ok(!gate(origin,t));roof++
 }
 // Door side and other elevations never pass the aperture.
 for(const x of [-10.4,0,10.4]){
  assert.ok(!gate(origin,new Vector3(x,1.8,-3)));
  assert.ok(!gate(origin,new Vector3(x,5.52,2.9)))
 }
 // Pick a real surface by ray, then reproject the SAME point in all three views.
 const cams=views.slice(2,5).map(lens);
 function track(lo:number,hi:number){
  for(let y=1.89;y<2.77;y+=.085)for(let step=0;step<40;step++){
   const x=(step%2?1:-1)*(.119+.035*Math.floor(step/2));
   const h=gate(cams[1].position,new Vector3(x,y,3.02));
   if(!h||h.point.z<lo||h.point.z>hi||signal.getX(h.face!.a)<0)continue;
   const p=h.point,i=h.faceIndex;
   if(!cams.every(cam=>{
    const hit=gate(cam.position,p);
    if(!hit||Math.abs(hit.distance-p.distanceTo(cam.position))>.0002)return false;
    return !ray.intersectObjects(inside,false).length
   }))continue;
   const pixels=cams.map(cam=>(p.clone().project(cam).x+1)*640);
   return {i,p,pixels,shift:Math.abs(pixels[2]-pixels[0])}
  }
  throw Error('No visible track '+lo)
 }
 const near=track(16,24),far=track(31,40);
 assert.ok(near.shift>far.shift*1.25);
 save?.(root,q);
 handle.apply(false);assert.ok(!town.visible&&sky.visible===before&&trim.geometry===old);
 handle.apply(true);assert.ok(town.visible&&!sky.visible&&trim.geometry!==old);
 let freed=0;
 for(const x of [town.geometry,trim.geometry,material])x.addEventListener('dispose',()=>freed++);
 handle.dispose();handle.dispose();assert.equal(freed,3);assert.deepEqual(objects(),ids);
 assert.ok(sky.visible===before&&sky.geometry===skyGeo&&trim.geometry===old&&hash(old)===initial);
 const alt=createFoyerOutlook(root,q==='high'?'low':'high');
 const again=createFoyerOutlook(root,q);
 alt.dispose();assert.equal(objects().length,ids.length+1);
 assert.equal(hash(mesh('foyer_outlook').geometry),stamp);again.dispose();model.dispose();
 const re=createAnnex('foyer',q),h=createFoyerOutlook(re.root,q);
 assert.equal(hash((re.root.getObjectByName('foyer_outlook') as Mesh).geometry),stamp);
 re.dispose();h.dispose();
 return {q,triangles,cut,stamp,minArea,nightWindows:night/2,dayWindows:day/2,near,far,probes,grazing,frameHits,wallHits,roof,freed}
}
