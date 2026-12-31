import {Mesh,Raycaster,Vector2,Vector3} from 'three';
import {SITE,type Quality} from '../../src/contracts';
import {createTheatre} from '../../src/theatre';
import {Cast} from '../../src/director/actors';
import {Lens,storyCamera} from '../../src/director/camera';
import {historyView} from '../../src/director/score';
import {chisel} from '../../src/finish/chisel';

const site=new Vector3(...SITE.notch);
const point=new Vector3();
const mm=(d:number)=>+(d*1000).toFixed(5);
const relative=(p:Vector3)=>p.clone().sub(site).toArray().map(mm);

// Independent vertical intersection with the actual crown and the cut.
// X bins accelerate the many vertex checks on a moving thumb.
function surface(q:Quality){
 const grid=Array.from({length:64},()=>[] as ((x:number,z:number)=>number)[]);
 const cell=(x:number)=>Math.max(0,Math.min(63,Math.floor((x-site.x+.096)/.003)));
 const rail=chisel(3.6,6.9,q);
 for(const g of [rail.plank,rail.groove]){
  const a=g.attributes.position;
  for(let i=0;i<a.count;i+=3){
   const [u,v,w]=[0,1,2].map(j=>new Vector3().fromBufferAttribute(a,i+j));
   const bx=v.x-u.x,bz=v.z-u.z,cx=w.x-u.x,cz=w.z-u.z,d=bx*cz-bz*cx;
   if(Math.abs(d)<1e-14||Math.max(u.y,v.y,w.y)<site.y-.05)continue;
   const height=(x:number,z:number)=>{
    const dx=x-u.x,dz=z-u.z,b=(dx*cz-dz*cx)/d,c=(bx*dz-bz*dx)/d;
    return b>=-1e-6&&c>=-1e-6&&b+c<=1.000001?u.y+b*(v.y-u.y)+c*(w.y-u.y):-Infinity;
   };
   for(let j=cell(Math.min(u.x,v.x,w.x));j<=cell(Math.max(u.x,v.x,w.x));j++)grid[j].push(height);
  }
  g.dispose()
 }
 return (x:number,z:number)=>{
  let y=-Infinity;
  if(Math.abs(x-site.x)<.096)for(const calc of grid[cell(x)])y=Math.max(y,calc(x,z));
  return y
 }
}

export function rig(q:Quality){
 const theatre=createTheatre(q),cast=new Cast(q),lens=new Lens(),camera=lens.camera;
 const hand=cast.hands[0].root,cord=hand.getObjectByName('performer_snagged_thread') as Mesh;
 const thumb=hand.getObjectByName('finger_thumb_skin') as Mesh;
 const notch=theatre.root.getObjectByName('hero_notch') as Mesh;
 const silk=theatre.root.getObjectByName('hero_notch_thread') as Mesh;
 const wood=theatre.root.getObjectByName('hero_box_remnant') as Mesh;
 const top=surface(q),skin:Mesh[]=[],occluders:Mesh[]=[wood,notch,silk];
 theatre.apply(historyView(52));theatre.root.updateMatrixWorld(true);
 cast.bindGloveRail(theatre.root);
 function pose(t:number,stable=false,w=1280,h=720){
  lens.set(storyCamera(t,stable),w,h);cast.apply(camera,t,'past');
  cast.group.updateMatrixWorld(true)
 }
 pose(52);
 hand.traverseVisible(o=>{
  if(o instanceof Mesh&&o!==cord){
   occluders.push(o);
   if(o.name==='performer_palm'||o.name.endsWith('_skin'))skin.push(o)
  }
 });
 const ring=(j:number)=>{
  const v=new Vector3(),p=cord.geometry.attributes.position;
  for(let i=0;i<6;i++)v.add(point.fromBufferAttribute(p,j*6+i));
  return v.multiplyScalar(1/6).applyMatrix4(cord.matrixWorld)
 };
 const atThumb=()=>new Vector3().fromBufferAttribute(thumb.geometry.attributes.position,q==='high'?282:96).applyMatrix4(thumb.matrixWorld);
 const gap=(meshes=skin)=>{
  let min=Infinity;
  for(const o of meshes){
   const a=o.geometry.attributes.position;
   for(let i=0;i<a.count;i++){
    const v=point.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld);
    if(v.y>site.y+.1||Math.abs(v.x-site.x)>.095)continue;
    min=Math.min(min,v.y-top(v.x,v.z))
   }
  }
  return min
 };
 const inspect=(w:number,h:number)=>{
  const proj=(v:Vector3)=>{
   const a=v.clone().project(camera);
   return new Vector2(w*.5*(a.x+1),h*.5*(1-a.y))
  };
  const ray=new Raycaster(),a=ring(0),b=ring(12),tip=ring(11),torn=ring(23);
  let clear=0;
  for(const o of skin)o.geometry.computeBoundingSphere();
  for(let i=1;i<=20;i++){
   point.lerpVectors(a,b,i/21);
   ray.ray.origin.copy(camera.position);ray.ray.direction.copy(point).sub(camera.position).normalize();
   ray.far=point.distanceTo(camera.position)-.0001;
   if(!ray.intersectObjects(occluders,false).length)clear++
  }
  return {pin:relative(a),seam:relative(b),railTip:relative(tip),thumbTip:relative(torn),
   pinXY:proj(a).toArray().map(Math.round),seamXY:proj(b).toArray().map(Math.round),
   px:+proj(a).distanceTo(proj(b)).toFixed(2),clear20:clear,breakDistanceMm:mm(tip.distanceTo(torn)),
   railTailPx:+proj(a).distanceTo(proj(tip)).toFixed(2)}
 };
 return {pose,inspect,cast,cord,hand,thumb,notch,silk,skin,theatre,gap,ring,atThumb,top,camera,
  dispose(){cast.dispose();theatre.dispose()}}
}

export function survey(q:Quality,stable:boolean){
 const f=rig(q);
 let deepest=Infinity,when=0,cordDepth=Infinity,offPeg=Infinity,drift=0,miss=0,opening=0,maxJump=0;
 const needle=new Vector3(),prev=new Vector3(),rows=[];
 try{
  for(let k=5000;k<=5499;k++){
   const t=k/100;
   f.pose(t,stable);
   const v=f.atThumb(),d=f.gap();
   if(t>=51.35&&t<=54.18)maxJump=Math.max(maxJump,v.distanceTo(prev));
   prev.copy(v);
   if(d<deepest){deepest=d;when=t}
   if(t===53.48)needle.copy(f.ring(0));
   if(!f.cord.visible)continue;
   cordDepth=Math.min(cordDepth,f.gap([f.cord]));
   const a=f.cord.geometry.attributes.position;
   for(let i=0;i<a.count;i++){
    const v=point.fromBufferAttribute(a,i).applyMatrix4(f.cord.matrixWorld);
    if(v.distanceToSquared(needle)>.003**2)offPeg=Math.min(offPeg,v.y-f.top(v.x,v.z))
   }
   drift=Math.max(drift,needle.distanceTo(f.ring(0)));
   miss=Math.max(miss,v.distanceTo(f.ring(12)));
   if(t<=53.94)opening=Math.max(opening,f.ring(11).distanceTo(f.ring(23)));
  }
  for(const [w,h] of [[1280,720],[390,844]]){
   for(const t of [53.48,53.56,53.64,53.72,53.8,53.94,53.98,54.1,54.44,54.94]){
    f.pose(t,stable,w,h);
    rows.push({t,w,h,...f.inspect(w,h)});
   }
  }
  return {q,stable,deepest:mm(deepest),when,cordDepth:mm(cordDepth),outsidePeg3mm:mm(offPeg),drift:mm(drift),
   miss:mm(miss),opening:mm(opening),maxJumpMmPer10ms:mm(maxJump),rows};
 }finally{f.dispose()}
}
