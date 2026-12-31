import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createStreet} from '../../src/street';
import {frontBounds,frontEntries,frontKnots,frontStrip,canStroll,openKnots} from '../../src/frontWalk';
import {walkRooms,walkBounds,type WalkRoom} from '../../src/app/walk';
import {drawPlanInk} from '../../src/planInk';
import {floorRowLines} from '../../src/director/walkFloor';
import {threshold,portals} from '../../src/finish/survey';
import {going,half,N} from '../../src/staircase/route';

// Node needs no canvas package. Record every isolated path in the current
// transform, with a pre-existing non-default state and an unconsumed path.
type Mark={op:string,v:number[]};
class TracePath{
 marks:Mark[]=[];
 moveTo(...v:number[]){this.marks.push({op:'M',v})}
 lineTo(...v:number[]){this.marks.push({op:'L',v})}
 arc(...v:number[]){this.marks.push({op:'A',v})}
 rect(...v:number[]){this.marks.push({op:'R',v})}
 closePath(){this.marks.push({op:'Z',v:[]})}
}
const original=Object.getOwnPropertyDescriptor(globalThis,'Path2D');
test.before(()=>Object.defineProperty(globalThis,'Path2D',{value:TracePath,configurable:true}));
test.after(()=>{if(original)Object.defineProperty(globalThis,'Path2D',original);else Reflect.deleteProperty(globalThis,'Path2D')});

const base={x:0,z:0,a:0,u:1,lineCap:'round',lineJoin:'bevel',lineWidth:9,dash:[4,2],
 strokeStyle:'red',fillStyle:'blue'};
type Stroke={op:string,color:string,width:number,marks:Mark[]};
class CanvasProbe{
 stack:(typeof base)[]=[];
 state={...base};
 calls:Stroke[]=[];
 save(){this.stack.push({...this.state})}
 restore(){this.state=this.stack.pop()!}
 point(x:number,z:number){
  const m=this.state,c=Math.cos(m.a),s=Math.sin(m.a);
  return [m.x+m.u*(x*c-z*s),m.z+m.u*(z*c+x*s)]
 }
 translate(x:number,z:number){[this.state.x,this.state.z]=this.point(x,z)}
 scale(x:number,z:number){assert.equal(x,z);this.state.u*=x}
 rotate(a:number){this.state.a+=a}
 set lineWidth(w:number){this.state.lineWidth=w}
 set lineCap(v:string){this.state.lineCap=v}
 set lineJoin(v:string){this.state.lineJoin=v}
 set fillStyle(v:string){this.state.fillStyle=v}
 set strokeStyle(v:string){this.state.strokeStyle=v}
 setLineDash(d:number[]){this.state.dash=d}
 stroke(path:TracePath){this.record('stroke',path)}
 fill(path:TracePath){this.record('fill',path)}
 clip(path:TracePath){this.record('clip',path)}
 record(op:string,p:TracePath){
  const m=this.state;
  const marks=p.marks.map(({op,v})=>{
   const [x,z,a,b]=v;
   const args=op==='Z'?[]:op==='R'?[...this.point(x,z),...this.point(x+a,z+b)]:op==='A'?
    [...this.point(x,z),a*m.u,b+m.a,v[4]+m.a]:this.point(x,z);
   assert.ok(args.every(Number.isFinite));
   return {op,v:args}
  });
  this.calls.push({op,marks,color:op==='fill'?m.fillStyle:m.strokeStyle,width:m.lineWidth*m.u})
 }
}
function draw(room:WalkRoom,width:number,damaged=true){
 const [x,z,r,b]=walkBounds(room),pad=room==='forecourt'?1.1:['dance','foyer','vestibule','backstage'].includes(room)?.95:.45;
 const unit=width/(Math.max(r-x,b-z)+pad*2);
 const project=(u:number,v:number):[number,number]=>[19+(u-x+pad)*unit,13+(v-z+pad)*unit];
 const c=new CanvasProbe();
 drawPlanInk(c as unknown as CanvasRenderingContext2D,room,project,unit,damaged);
 assert.deepEqual(c.state,base);
 assert.equal(c.stack.length,0);
 const [clip,...art]=c.calls;
 assert.equal(clip.op,'clip');assert.equal(clip.marks[0].op,'R');
 const [L,T,R,B]=clip.marks[0].v,[l,t]=project(x-pad,z-pad),[right,bottom]=project(r+pad,b+pad);
 assert.ok(L>=l-5&&L<=l&&T>=t-5&&T<=t&&R<=right+5&&R>=right&&B<=bottom+5&&B>=bottom);
 assert.ok(art.some(s=>s.op==='fill')&&art.filter(s=>s.op==='stroke').length>=20);
 assert.ok(art.every(s=>s.width>0&&Number.isFinite(s.width)&&s.op!=='clip'));
 const has=(u:number,v:number)=>{
  const [a,b]=project(u,v);
  return art.some(s=>s.marks.some(({v:[x,z]})=>Math.hypot(x-a,z-b)<1e-6))
 };
 return {art,has,project,unit}
}
for(const width of [240,740]){
 test('All independent rooms at '+width+' CSS px. Stable under room changes and repeated drawing',()=>{
  const keys=new Set<string>();
  for(const room of walkRooms){
   const {art}=draw(room,width);
   keys.add(JSON.stringify(art));
   draw(room==='house'?'box':'house',width);
   assert.deepEqual(draw(room,width).art,art)
  }
  assert.equal(keys.size,9)
 });
 test('Rows, doors, steps and furniture stay at the surveyed coordinates at '+width,()=>{
  const {has}=draw('house',width);
  for(const row of floorRowLines('house'))for(const [x,z] of row)assert.ok(has(x,z));
  for(const p of portals)for(let i=0;i<7;i++){
   const {x,z}=threshold(p,-p.w/2,.98+i*.323);assert.ok(has(x,z))
  }
  const stairs=draw('staircase',width);
  for(const s of [-1,1])for(let i=0;i<N;i++)assert.ok(stairs.has(s*.32,s*(-half+(i+.5)*going-.021)));
  for(const [room,x,z] of [
   ['box',8.52,4.35],['box',8.58,6.32],['box',9.455,5.685],['library',-.26,-.82],
   ['foyer',-7.8,-1.99],['dance',-3.46,-1.53],['vestibule',2.49,-1.25],
   ['backstage',5.05+1.6-.92,-3.4]
  ] as const)assert.ok(draw(room,width).has(x,z),room+' '+x+','+z)
 })
}
for(const width of [240,740,1480]){
 test('Forecourt, both accessible footprints and one fixed set of masonry at '+width,()=>{
  assert.deepEqual(walkBounds('forecourt'),frontBounds);
  const broken=draw('forecourt',width),intact=draw('forecourt',width,false);
  assert.notDeepEqual(intact.art,broken.art);
  // Only the translucent apron and the cut-side hatching may move.
  assert.deepEqual(intact.art.slice(2),broken.art.slice(2));
  assert.deepEqual(draw('forecourt',width).art,broken.art);
  for(const damaged of [true,false]){
   const {art,project,has,unit}=damaged?broken:intact;
   const [quiet,hatch]=art;
   assert.equal(quiet.op,'fill');assert.equal(quiet.marks[0].op,'R');
   const poly=quiet.marks.filter(m=>m.op==='M'||m.op==='L');
   const open=(x:number,z:number)=>{
    const [X,Z]=project(x,z);let hit=false;
    for(let j=0,i=poly.length-1;j<poly.length;i=j++){
     const [a,b]=poly[i].v,[c,d]=poly[j].v;
     if((b>Z)!==(d>Z)&&X<a+(Z-b)*(c-a)/(d-b))hit=!hit
    }
    return hit
   };
   for(const {x,z} of [...frontEntries,...(damaged?frontKnots:openKnots)])assert.ok(open(x,z));
   for(const [x,lo,hi] of frontStrip){
    const X=Math.max(frontBounds[0]+1e-6,Math.min(frontBounds[2]-1e-6,x));
    for(const z of [lo-.004,lo+.004,hi-.004,hi+.004,4,7.249]){
     assert.equal(open(X,z),canStroll(X,z,damaged),[width,damaged,X,z].join(','))
    }
   }
   const [ox,oz]=project(0,0);
   for(let i=0;i<hatch.marks.length;i+=2){
    const [x,z]=hatch.marks[i].v,[X,Z]=hatch.marks[i+1].v;
    for(let j=0;j<=10;j++){
     const a=(x+(X-x)*j/10-ox)/unit,b=(z+(Z-z)*j/10-oz)/unit;
     assert.ok(!canStroll(a,b,damaged),'hatching covers the route '+a+','+b)
    }
   }
   for(const z of [.02,.495,.835])for(const x of [frontBounds[0]-1.1,frontBounds[2]+1.1])assert.ok(has(x,z));
   for(const x of [-10.4,-5.2,0])for(const s of [-1,1])assert.ok(has(x+s*1.58,.0985));
   for(const x of [-12.62,-10.38,-8.14,-5.9,-3.66,-1.42,1.42])assert.ok(has(x,7.89));
   for(let i=8;i<30;i++)assert.ok(has(-18.04+i*.681-.333,8.1025))
  }
 })
}

test('The curb, pavement, recessed thresholds and three arcades use the actual street meshes',()=>{
 const street=createStreet('low');
 try{
  const parts=['vestibule_stairs','curb_and_forecourt','paves'].map(n=>street.root.getObjectByName(n)!);
  const arcade=street.root.getObjectByName('seven_arcades')!;
  const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0);
  function floor(x:number,z:number,y:number){
   ray.set(new T.Vector3(x,2,z),down);
   assert.ok(Math.abs(ray.intersectObjects(parts,false)[0].point.y-y)<.0001,[x,z,y].join(','))
  }
  // The physical 5 mm joint is narrower than a nib at both native sizes.
  for(const x of [-9.55,-5.2,0])for(const [z,y] of [
   [.018,.494],[.027,.4705],[.493,.4705],[.497,.3305],[.834,.3305],[.836,.172]
  ])floor(x,z,y);
  for(const x of [-12.62,-10.38,-8.14,-5.9,-3.66,-1.42,1.42]){
   floor(x,7.89,.841);floor(x+.17,7.89,.172)
  }
  for(let i=8;i<30;i++){
   const x=-18.04+i*.681;
   floor(x,8.10,.172);floor(x,8.11,.18);floor(x,8.32,.18);floor(x,8.33,0)
  }
  for(const x of [-10.4,-5.2,0])for(const side of [-1,1]){
   const face=(offset:number)=>{
    ray.set(new T.Vector3(x+side*offset,1.77,1),new T.Vector3(0,0,-1));
    return ray.intersectObject(arcade,false)[0]?.point.z
   };
   assert.equal(face(1.578),undefined);assert.ok(Math.abs(face(1.582)-.0985)<.0001)
  }
 }finally{street.dispose()}
});

test('Zero scale and failed projections leave the caller intact',()=>{
 const c=new CanvasProbe(),ctx=c as unknown as CanvasRenderingContext2D;
 for(const n of [0,-1,Infinity,NaN])drawPlanInk(ctx,'house',()=>[0,0],n);
 assert.equal(c.calls.length,0);
 assert.throws(()=>drawPlanInk(ctx,'house',()=>{throw Error('interrupted')},14),/interrupted/);
 assert.deepEqual(c.state,base);assert.equal(c.stack.length,0)
})
