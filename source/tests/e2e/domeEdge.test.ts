import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {NIGHT} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {debrisSupportHeight} from '../../src/kinetics';
import {cz,rx,rz} from '../../src/director/domeMotion';
import {viewFor} from '../../src/app/experiment';
import {angles,Lens} from '../../src/director/camera';
import {releaseTimes} from '../../src/director/fracture';
import {DomeSkin} from '../../src/director/domeSkin';
import {brokenCell} from '../../src/director/domeEdge';

const run=simulate(NIGHT);
const roof=(tick:number)=>releaseTimes(viewFor(run,tick),run,run.at(tick)).roof;
const close=(a:number,b:number,tolerance=1e-5)=>assert.ok(Math.abs(a-b)<tolerance,`${a} ≈ ${b}`);
const lens=new Lens();
lens.set(angles.house,1024,576);lens.camera.updateMatrixWorld(true);

for(const quality of ['low','high'] as const){
 const high=quality==='high';
 test(quality+' / three torn edges stay closed at every lamina and within the old cell',()=>{
  const p=[new T.Vector3(0,0,18),new T.Vector3(0,0,19),new T.Vector3(1,0,19),new T.Vector3(1,0,18)];
  const q=p.map(v=>v.clone().setY(.086)),f:number[]=[],b:number[]=[];
  const pos:T.Vector3[]=[],loss:T.Vector3[]=[],depth:number[]=[];
  brokenCell(f,b,(pt,_,h=1,d=new T.Vector3())=>{
   pos.push(pt);loss.push(d);depth.push(h);return pos.length-1
  },high,5120,p,q,.37,.033,.092,true,true,true);
  const side=new Set(b.filter(i=>depth[i]>0&&depth[i]<1));
  assert.ok(side.size>=24);
  for(const i of side){
   close(depth[i],pos[i].y/.086);
   assert.ok((depth[i]>.12&&depth[i]<.24)||(depth[i]>.59&&depth[i]<.81))
  }
  for(const age of [0,.11,.5,.97,1]){
   const at=pos.map((v,i)=>v.clone().addScaledVector(loss[i],age));
   const id=(i:number)=>at[i].toArray().map(x=>Math.round(x*1e6)).join('/');
   const links=new Map<string,{n:number;a:number;b:number}>();
   for(const v of at)assert.ok(v.x>=0&&v.x<=1&&v.z>=18&&v.z<=19&&v.y>=0&&v.y<=.086);
   let area=0;
   for(const list of [f,b])for(let j=0;j<list.length;j+=3){
    const [a,b,c]=list.slice(j,j+3);
    const tri=new T.Triangle(at[a],at[b],at[c]);
    assert.ok(tri.getArea()>1e-9);
    if(list===f){
     area+=tri.getArea();
     assert.ok(tri.getNormal(new T.Vector3()).y>.99)
    }
    for(const [u,v] of [[a,b],[b,c],[c,a]]){
     const key=[id(u),id(v)].sort().join('|');
     links.set(key,{n:(links.get(key)?.n??0)+1,a:u,b:v})
    }
   }
   if(age===0)close(area,1);
   if(age===1)assert.ok(area>.56&&area<.98);
   // The fourth side joins the next cell. Only that seam is open here.
   for(const {n,a,b} of links.values()){
    assert.ok(n===2||n===1&&at[a].z===18&&at[b].z===18)
   }
  }
 });
 test(quality+' / house 1666, plaster on leaf 16, original release and reversible landing',()=>{
  const mat=new T.MeshStandardMaterial({side:T.DoubleSide}),frame=new T.Mesh(new T.BoxGeometry(),mat);
  const skin=new DomeSkin(quality,mat),mask=skin.transmission(frame);
  const leaf=skin.leaves[16],mesh=skin.root.getObjectByName('plafond_fallen_plaster') as T.Mesh;
  const g=mesh.geometry,p=g.getAttribute('position'),n=g.getAttribute('normal'),key=g.getAttribute('domeKey');
  const centreRay=(tick:number)=>{
   skin.apply(roof(tick));g.computeBoundingSphere();
   const ray=new T.Raycaster();
   ray.setFromCamera(new T.Vector2(2*601/1024-1,1-2*463/576),lens.camera);
   return ray.intersectObject(mesh)[0]
  };
  try{
   // Measured from the same synthetic frame with the unsplit skin.
   let fingerprint=2166136261;
   for(const x of mask.image.data)fingerprint=Math.imul(fingerprint^x,16777619);
   assert.equal(fingerprint>>>0,high?1063025817:2824550165);
   close(leaf.delay,2.00520183577816,1e-10);
   close(leaf.hit,high?3.8488792323731142:3.863921775784369,1e-10);
   assert.equal(g.groups.length,2);
   assert.ok(g.getIndex()!.count/3<=(high?12000:5600));
   const bytes=Object.values(g.attributes).reduce((a,x)=>a+x.array.byteLength,g.getIndex()!.array.byteLength);
   assert.ok(bytes<(high?960000:450000));
   assert.equal(centreRay(1562),undefined);
   const ids=Array.from({length:p.count},(_,i)=>i).filter(i=>Math.abs(8*key.getX(i)-leaf.delay)<.00007);
   const orig=ids.map(i=>new T.Vector3().fromBufferAttribute(p,i));
   assert.ok(orig.some(v=>v.distanceTo(leaf.pivot)<2e-6));
   const movement=(t:number)=>{
    skin.apply(t);
    const inv=leaf.matrix.clone().invert();
    return ids.map((i,k)=>new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(inv).distanceTo(orig[k]))
   };
   assert.equal(Math.max(...movement(leaf.delay)),0);
   const early=movement(leaf.delay+.1),t=roof(1666),mature=movement(t);
   assert.ok(Math.max(...early)<Math.max(...mature)*.3);
   assert.ok(Math.max(...mature)<.39&&mature.filter(x=>x>.04).length>100);
   assert.ok(mature.filter(x=>x<.00001).length>75);
   const tips=orig.map((v,i)=>({v,i})).filter(({v,i})=>
    Math.hypot(v.x/rx,(v.z-cz)/rz)>.90&&mature[i]>.18);
   assert.ok(tips.length>=24);
   // The projecting ends clear the floor even as the panel tips after
   // contact. All duplicate vertices at the meeting cuts still coincide.
   for(let step=0;step<=30;step++){
    skin.apply(leaf.hit+step/30);
    const claims=new Map<string,T.Vector3>();
    for(const {v,i} of tips){
     const name=v.toArray().join(','),now=new T.Vector3().fromBufferAttribute(p,ids[i]);
     const old=claims.get(name);if(old)close(old.distanceTo(now),0);
     claims.set(name,now);
     for(const at of [now,v.clone().applyMatrix4(leaf.matrix)]){
      assert.ok(at.y-debrisSupportHeight(at.x,at.z,'roof')>.64)
     }
    }
   }
   const hit=centreRay(1666);close(t,3.5);
   assert.equal(hit.face!.materialIndex,0);
   assert.ok(ids.includes(hit.face!.a)&&hit.distance>2.4&&hit.distance<3);
   const before=[p.array.slice(),n.array.slice()];
   assert.ok(centreRay(1800).distance>10);
   const final=movement(7);
   for(let i=0;i<final.length;i++)close(final[i],mature[i]);
   for(let stop=0;stop<=210;stop++)skin.apply(stop/30);
   skin.apply(t);
   assert.deepEqual(p.array,before[0]);assert.deepEqual(n.array,before[1]);
   assert.equal(g.getAttribute('position'),p);
   assert.ok(p.array.every(Number.isFinite)&&n.array.every(Number.isFinite))
  }finally{mask.dispose();frame.geometry.dispose();skin.dispose();mat.dispose()}
 })
}
