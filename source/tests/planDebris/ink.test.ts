import {test} from 'node:test';
import assert from 'node:assert/strict';
import {NIGHT,type Run} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {walkBounds,walkRooms,walkable,type WalkRoom} from '../../src/app/walk';
import {debrisAllows} from '../../src/afterFloor';
import {pitBend} from '../../src/director/walkFloor';
import {foyerAllows} from '../../src/foyerFloor';
import {drawBlockedInk} from '../../src/planDebris';
import {blockedContours} from '../../src/planDebris/contour';

const rooms=['house','backstage','foyer'] as const;
const fire=simulate(NIGHT),saved=simulate({...NIGHT,work:'hire',fabric:'treated'});
const blocked=(room:WalkRoom,run:Run,x:number,z:number)=>
 walkable(room,x,z)&&!(room==='foyer'?foyerAllows(run,x,z):debrisAllows(run,room,x,z));
type Rings=ReturnType<typeof blockedContours>;

// Intersect independent horizontal survey lines with the vector loops.
// Even/odd pairs preserve slots between fragments as well as solid islands.
function crossings(rings:Rings,z:number){
 const xs:number[]=[];
 for(const ring of rings)for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const a=ring[j],b=ring[i];
  if((a.z>z)!==(b.z>z))xs.push(a.x+(b.x-a.x)*(z-a.z)/(b.z-a.z))
 }
 assert.equal(xs.length%2,0);
 return xs.sort((a,b)=>a-b)
}

for(const room of rooms){
 test('After-only footprint against independent 22.7 mm probes · '+room,t=>{
  const [left,top,right,bottom]=walkBounds(room);
  const rings=blockedContours(room,fire);
  assert.ok(rings.length);
  for(const ring of rings){
   assert.ok(ring.length>=3);
   for(const p of ring)assert.ok(blocked(room,fire,p.x,p.z),JSON.stringify(p))
  }
  let samples=0,actual=0,miss=0,extra=0,area=0;
  const pitch=.0227;
  for(let z=top+.428*pitch;z<bottom;z+=pitch){
   const xs=crossings(rings,z);
   for(let i=0;i<xs.length;i+=2)area+=(xs[i+1]-xs[i])*pitch;
   let j=0;
   for(let x=left+.532*pitch;x<right;x+=pitch){
    while(j<xs.length&&xs[j]<=x)j++;
    const rule=blocked(room,fire,x,z),ink=j%2===1;
    samples++;if(rule)actual++;
    if(ink===rule)continue;
    if(ink)extra++;else miss++;
    // Any discrepancy must be next to a true edge, not a closed passage.
    let near=false;
    for(let i=0;i<12&&!near;i++){
     near=blocked(room,fire,x+.003*Math.cos(i*Math.PI/6),z+.003*Math.sin(i*Math.PI/6))!==rule
    }
    assert.ok(near,room+' '+[x,z])
   }
  }
  const vertices=rings.reduce((n,r)=>n+r.length,0);
  assert.ok(vertices<800);
  assert.equal(extra,0);
  assert.ok(actual>0&&miss/actual<.003);
  t.diagnostic(JSON.stringify({rings:rings.length,vertices,areaM2:+area.toFixed(3),samples,actual,miss,extra}));
  assert.deepEqual(blockedContours(room,saved),[]);
  assert.equal(blockedContours(room,fire),rings);
  for(let z=top+.021;z<bottom;z+=.098)for(let x=left+.043;x<right;x+=.098)
   assert.ok(!blocked(room,saved,x,z))
 })
}

test('House ink follows the straight rear edge and both newly walkable turns',()=>{
 const rings=blockedContours('house',fire);
 const ink=(x:number,z:number)=>crossings(rings,z).filter(a=>a<x).length%2===1;
 // Find the actual start of the obstruction behind the last rank, without
 // using the map grid's origin. The line must stay on the blocked side.
 for(const x of [-.371,0,.39]){
  let lo=18.3,hi=18.5;
  assert(!blocked('house',fire,x,lo)&&blocked('house',fire,x,hi));
  for(let j=0;j<20;j++){
   const z=(lo+hi)/2;
   if(blocked('house',fire,x,z))hi=z;else lo=z
  }
  assert(!ink(x,lo));
  assert(ink(x,hi+.00005))
 }
 for(const side of [-1,1] as const){
  const turn=pitBend(side);
  for(let i=1;i<turn.length;i++){
   const [x,z]=turn[i-1],[u,v]=turn[i];
   const n=Math.ceil(Math.hypot(u-x,v-z)/.01);
   for(let j=0;j<=n;j++){
    const a=x+(u-x)*j/n,b=z+(v-z)*j/n;
    assert(walkable('house',a,b)&&debrisAllows(fire,'house',a,b));
    assert(!ink(a,b))
   }
  }
  // Farther up the aisle a western fragment still bars the way.
  const x=side*6.69;
  assert.equal(blocked('house',fire,x,8.3),side<0);
  assert.equal(ink(x,8.3),side<0)
 }
});

test('Fixtures, passages and slits do not become rubble. The partial trials differ by room',()=>{
 assert.deepEqual([fire.estimate.cost,saved.estimate.cost],[10,62]);
 for(const room of walkRooms){
  if(room==='house'||room==='backstage'||room==='foyer')continue;
  for(const r of [fire,saved])assert.deepEqual(blockedContours(room,r),[])
 }
 for(const r of [simulate({...NIGHT,work:'hire'}),simulate({...NIGHT,work:'hire',care:'repair'})]){
  assert.ok(blockedContours('backstage',r).length);
  assert.deepEqual(blockedContours('house',r),[]);
  assert.deepEqual(blockedContours('foyer',r),[])
 }
 const spots:[WalkRoom,number,number,boolean][]=[
  ['house',-1.35,4.56,true],['house',-1,5.88,false],['house',0,10.3,false],
  ['house',0,20.7,true],['backstage',0,-10,true],['backstage',-1.65,-15.18,false],
  ['backstage',0,-3.3,false],['backstage',-4.85,-17.35,false],
  ['backstage',4.68,-19.05488,false],['foyer',-7.28,-.45,true],['foyer',-7.28,-1.45,false],
  ['foyer',-8.51,-.812,false],['foyer',-2.71612,.07,false],['foyer',0,0,true]
 ];
 for(const [room,x,z,expected] of spots){
  const xs=crossings(blockedContours(room,fire),z);
  assert.equal(blocked(room,fire,x,z),expected,room+' '+[x,z]);
  assert.equal(xs.filter(a=>a<x).length%2===1,expected,room+' '+[x,z])
 }
});

// A recording path substitute in this Node test only. No DOM, renderer
// or canvas package is required for checking the Canvas2D command stream.
type Pair=[number,number];
class Path{
 readonly subpaths:Pair[][]=[];
 closed=0;
 moveTo(x:number,y:number){this.subpaths.push([[x,y]])}
 lineTo(x:number,y:number){this.subpaths.at(-1)!.push([x,y])}
 closePath(){this.closed++}
}

test('Two clipped ink strokes, independent of DPR. Save/restore even if a stroke fails',()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'Path2D');
 const styles={strokeStyle:'black',fillStyle:'white',lineWidth:3,lineJoin:'miter',lineCap:'round',
  dash:[.5,2],shadowColor:'red'};
 let restored=0,painted=0,fail=false;
 let clip:Path|undefined;
 const strokes:Path[]=[];
 const ctx={
  ...styles,
  save(){assert.equal(clip,undefined)},
  restore(){Object.assign(this,styles);clip=undefined;restored++},
  clip(path:Path,rule:string){assert.equal(rule,'evenodd');clip=path},
  fillRect(){assert.ok(clip);painted++},
  stroke(path:Path){
   assert.ok(clip);
   assert.equal(this.dash.length,0);
   if(fail)throw Error('interrupted');
   strokes.push(path)
  },
  setLineDash(dash:number[]){this.dash=dash}
 };
 const canvas=ctx as unknown as CanvasRenderingContext2D;
 const draw=(room:WalkRoom,r:Run,unit:number)=>
  drawBlockedInk(canvas,room,r,(x,z)=>[263+x*unit,97+z*unit],unit);
 try{
  Object.defineProperty(globalThis,'Path2D',{value:Path,configurable:true});
  for(const room of walkRooms){
   assert.equal(draw(room,saved,18),false);
   if(room!=='house'&&room!=='backstage'&&room!=='foyer')assert.equal(draw(room,fire,18),false)
  }
  assert.equal(draw('house',fire,0),false);
  assert.equal(restored,0);
  for(const room of rooms)for(const unit of [9.25,28.5]){
   assert.ok(draw(room,fire,unit));
   assert.equal(strokes.length,2);
   const [hatch,outline]=strokes.splice(0);
   const rings=blockedContours(room,fire);
   assert.equal(outline.closed,rings.length);
   assert.deepEqual(outline.subpaths,rings.map(loop=>loop.map(p=>[263+unit*p.x,97+unit*p.z])));
   assert.ok(hatch.subpaths.length>1);
   for(const [[a,b],[c,d]] of hatch.subpaths)assert.ok(a<c&&d<b);
   assert.equal(clip,undefined);
   for(const [k,v] of Object.entries(styles))assert.deepEqual(ctx[k as keyof typeof styles],v)
  }
  assert.equal(painted,6);assert.equal(restored,6);
  fail=true;
  assert.throws(()=>draw('foyer',fire,10),/interrupted/);
  assert.equal(restored,7);
  assert.equal(clip,undefined)
 }finally{
  if(original)Object.defineProperty(globalThis,'Path2D',original);
  else Reflect.deleteProperty(globalThis,'Path2D')
 }
});
