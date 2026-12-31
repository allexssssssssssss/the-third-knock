// Drive the production controller from the keyboard, with no position setters.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Walk} from '../../src/app/walk';
import {canStand,type Floor} from '../../src/director/walkFloor';

type Point=readonly [number,number];

function follow(k:Floor,entry:string,points:readonly Point[]){
 const w=new Walk(k,true);
 assert.ok(w.visit(k+'/'+entry));
 let distance=0;
 for(const [x,z] of points){
  w.stop();
  assert.ok(w.key('KeyW',true));
  for(let i=0;i<1800;i++){
   const rx=x-w.x,rz=z-w.z;
   if(Math.hypot(rx,rz)<.012)break;
   w.look(Math.atan2(rx,-rz)-w.yaw,0);
   const px=w.x,pz=w.z;
   w.advance(1/100);
   distance+=Math.hypot(px-w.x,pz-w.z);
   assert.ok(canStand(k,w.x,w.z));
  }
  assert.ok(Math.hypot(w.x-x,w.z-z)<.012,'stopped at '+[w.x,w.z]+' on route to '+[x,z]);
 }
 w.stop();
 const end=w.shot.pos;
 w.observe();w.key('KeyW',true);
 for(const t of [0,1506,1536,1586,1800,0]){
  w.seek(t);w.advance(.1);
  assert.deepEqual(w.shot.pos,end);
 }
 return distance;
}

test('both lateral doorways lead to upper landings using ordinary steering',()=>{
 const east:Point[]=[
  [6.79,5.63],[6.73,6.09],[6.535,6.35],[6.465,6.6],[6.47,6.76],[6.505,6.9],
  [6.68,7.15],[6.7,7.65],[6.74,8.4],[6.74,10.65],[6.705,11.27],[6.64,11.82],
  [6.568,12.38],[6.563,12.52],[6.45,13.04],[6.26,13.45],[6.238,13.64],
  [6.2,13.72],[6.13,13.8],[6.068,13.88],[5.955,14.3],[5.82,14.5],[5.56,14.78],
  [5.45,15],[5.35,15.12],[5.13,15.2],[4.73,15.42],[4.65,15.85],[4.71,16.1],
  [4.91,16.455],[7.47,18.7]
 ];
 for(const sign of [-1,1]){
  const route=east.map(([x,z])=>[sign*x,z] as const);
  assert.ok(follow('house',sign===1?'east-pit':'west-pit',route)>15);
 }
});

test('a full backstage circuit passes between the flats, behind the backdrop and around the fly tower',()=>{
 const route:Point[]=[
  [0,-1.1],[-1,-6],[-8.95,-6],[-8.95,-21.7],[8.95,-21.7],[8.95,-14.3],
  [10.3,-14.3],[10.3,-6.1],[0,-6.1],[-1.65,-15.18]
 ];
 assert.ok(follow('backstage','stage',route)>90);
});
