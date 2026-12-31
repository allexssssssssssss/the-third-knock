import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Color,Group,Mesh,Vector3,type Object3D} from 'three';
import {createTheatre} from '../../src/theatre';
import {historyView} from '../../src/director/score';
import {Evening} from '../../src/finish/evening';

function points(root:Object3D,role:string,pigment:number){
 const mesh=root.getObjectByName('vignette_'+role) as Mesh;
 const p=mesh.geometry.getAttribute('position'),c=mesh.geometry.getAttribute('color');
 const rgb=new Color(pigment),target=new Vector3(rgb.r,rgb.g,rgb.b),v=new Vector3(),out:Vector3[]=[];
 for(let i=0;i<c.count;i++){
  if(v.fromBufferAttribute(c,i).distanceToSquared(target)>1e-10)continue;
  v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
  if(v.x<0||role.startsWith('stage'))out.push(v.clone())
 }
 assert.ok(out.length,role);
 return out
}
const centre=(arr:Vector3[])=>arr.reduce((m,p)=>m.add(p),new Vector3()).divideScalar(arr.length);
for(const quality of ['low','high'] as const){
 test(quality+' binoculars follow the stage, lift once, hold, lower and replay exactly',()=>{
  const theatre=createTheatre(quality),root=theatre.root;
  const scene=root.getObjectByName('opera_vignettes')!;
  const eyes=(actor:string)=>centre(points(root,actor,0x261916));
  const lens=()=>points(root,'patron_a_glasses',0x192b39);
  try{
   theatre.apply(historyView(40.2));
   const steady=lens(),eye=eyes('patron_a_body'),front=centre(steady);
   const half=steady.length/2;
   const spacing=centre(steady.slice(0,half)).distanceTo(centre(steady.slice(half)));
   assert.ok(Math.abs(spacing-.064)<.001);
   const axis=front.clone().sub(eye);
   assert.ok(axis.length()>.11&&axis.length()<.15);
   assert.ok(axis.normalize().dot(new Vector3(3,1.74,-3.45).sub(eye).normalize())>.995);
   const listener=eyes('patron_b_body');
   theatre.apply(historyView(42.54));assert.deepEqual(lens(),steady);
   assert.ok(eyes('patron_b_body').z<listener.z-.06);
   for(const [actor,mat] of [['patron_a_body',0xe5d1b0],['patron_b_body',0xc69c80]] as const){
    const rail=points(root,actor,mat).filter(v=>v.x>=-7.34&&v.x<=-7.18);
    const y=Math.min(...rail.map(v=>v.y));
    assert.ok(Math.abs(y-4.05)<.005,actor+' hand height '+y)
   }
   let calls=0;scene.traverseVisible(o=>{if(o instanceof Mesh)calls++});
   assert.equal(calls,quality==='high'?7:6);
   const singer=eyes('stage_figure_body');
   theatre.apply(historyView(45.48));
   assert.ok(eyes('stage_figure_body').distanceTo(singer)>.012);
   const handHeight=()=>Math.max(...points(root,'stage_figure_body',0xe5c7a5).map(p=>p.y));
   theatre.apply(historyView(45.99));const start=handHeight();
   theatre.apply(historyView(46.38));const high=handHeight(),breath=eyes('stage_figure_body');
   assert.ok(high>start+.07);
   theatre.apply(historyView(47.34));
   assert.ok(handHeight()<high-.22);
   assert.ok(eyes('stage_figure_body').distanceTo(breath)>.078);
   theatre.apply(historyView(46.38));assert.equal(handHeight(),high);
   theatre.apply(historyView(52));assert.ok(centre(lens()).y<front.y-.24);
   theatre.apply(historyView(55));assert.equal(scene.visible,false);
   theatre.apply(historyView(42.54));assert.deepEqual(lens(),steady)
  }finally{theatre.dispose()}
 });
 test(quality+' audience has three spatial batches, individual pivots, no guests after the cut',()=>{
  const a=new Evening(new Group(),quality),b=new Evening(new Group(),quality);
  try{
   const cues=new Set<number>();
   assert.equal(a.root.children.length,3);
   for(const [i,g] of a.root.children.entries()){
    const mesh=g.children[0] as Mesh,other=b.root.children[i].children[0] as Mesh;
    const cue=mesh.geometry.getAttribute('spectator'),p=mesh.geometry.getAttribute('position');
    assert.equal(cue.count,p.count);
    assert.deepEqual(cue.array,other.geometry.getAttribute('spectator').array);
    assert.deepEqual(p.array,other.geometry.getAttribute('position').array);
    for(let k=0;k<cue.count;k++)if(cue.getW(k)>0)cues.add(cue.getW(k));
    assert.equal(mesh.userData.evidence,'invented')
   }
   assert.ok(cues.size>275);
   for(const t of [0,35,38.43,38.45,52,55,79,118,149,42.54]){
    a.apply(historyView(t),true);assert.equal(a.root.visible,t>=38.44&&t<55)
   }
   a.apply(historyView(42.54),false);assert.equal(a.root.visible,false);
   a.apply({...historyView(43),era:'night'},true);assert.equal(a.root.visible,false)
  }finally{a.dispose();b.dispose()}
 })
}
