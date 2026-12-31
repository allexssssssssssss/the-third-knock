/** Independent measurement from the rendered buffers. Intentionally does
 * not import the placement data or the generator used to lay out the stock. */
import * as T from 'three';
import assert from 'node:assert/strict';
import {SITE,type Quality} from '../../src/contracts';
import {historyView} from '../../src/director/score';
import {SectionHouse} from '../../src/finish/sectionHouse';
import {buildEraProps} from '../../src/theatre/eras';
import {createBoxGeometryAt,mergeNormalized} from '../../src/theatre/geometry';
import {createMaterialBank,disposeMaterials} from '../../src/theatre/materials';
import {buildStage} from '../../src/theatre/stage';
import {createWorksite} from '../../src/worksite';

type V=T.Vector3;
const tolerance=1e-5;
const incline=Math.atan(1/24);
const X=new T.Vector3(1,0,0);
function span(points:V[],axis:V){
  const projections=points.map(p=>p.dot(axis));
  return [Math.min(...projections),Math.max(...projections)];
}
function joined(a:number[],b:number[]){
  return Math.min(a[1],b[1])-Math.max(a[0],b[0]);
}
function solid(points:V[],id:string,zAxis=new T.Vector3(0,0,1)){
  const xAxis=new T.Vector3(zAxis.z,0,-zAxis.x);
  const x=span(points,xAxis),z=span(points,zAxis),y=span(points,new T.Vector3(0,1,0));
  const box=new T.Box3().setFromPoints(points);
  // A true rectangular timber has 8 unique corners even after rotation.
  for(const [axis,interval] of [[xAxis,x],[zAxis,z],[new T.Vector3(0,1,0),y]] as const)
    for(const p of points)assert(interval.some(v=>Math.abs(p.dot(axis)-v)<tolerance),id+' is sheared');
  const corners=new Set(points.map(p=>Number(p.dot(xAxis)-x[0]>tolerance)+
    2*Number(p.dot(zAxis)-z[0]>tolerance)+4*Number(p.y-y[0]>tolerance)));
  assert.equal(corners.size,8,id+' corners');
  return {points,id,axes:[xAxis,zAxis],box,y,w:x[1]-x[0],length:z[1]-z[0]};
}
type Solid=ReturnType<typeof solid>;

function minimumOverlap(a:Solid,b:Solid){
  return Math.min(...a.axes.concat(b.axes).map(axis=>joined(span(a.points,axis),span(b.points,axis))));
}
function audit(name:string,beams:Solid[],pads:Solid[],ground:number,tower:Solid[]=[]){
  const bodies=beams.concat(pads),collisions:string[]=[];
  let pairs=0,worstGap=0,shortestSpan=Infinity,contacts=0,feet=0;
  let minCrossWidth=Infinity;
  for(let i=0;i<bodies.length;i++){
    const a=bodies[i];
    for(const b of bodies.slice(i+1).concat(tower)){
      pairs++;
      if(joined(a.y,b.y)>tolerance&&minimumOverlap(a,b)>tolerance)collisions.push(a.id+' x '+b.id);
    }
    const gap=a.y[0]-ground;
    assert(gap>=-tolerance,a.id+' below its deck');
    if(gap<tolerance){
      assert(pads.includes(a),a.id+' lacks raised seats');
      worstGap=Math.max(worstGap,Math.abs(gap));
      feet++;
      continue;
    }
    const carrying=(beams.includes(a)?pads:beams).filter(b=>
      Math.abs(b.y[1]-a.y[0])<tolerance && minimumOverlap(a,b)>.035);
    assert(carrying.length>=2,name+' '+a.id+' bears on '+carrying.length+' pieces');
    if(beams.includes(a)){
      const bearing=carrying.map(b=>b.box.getCenter(new T.Vector3()).dot(a.axes[1]));
      const supportSpan=Math.max(...bearing)-Math.min(...bearing);
      assert(supportSpan>=1.8,a.id+' supports are too close');
      const centre=a.box.getCenter(new T.Vector3()).dot(a.axes[1]);
      assert(Math.min(...bearing)<centre&&Math.max(...bearing)>centre,a.id+' cantilever');
      shortestSpan=Math.min(shortestSpan,supportSpan);
      contacts+=carrying.length;
    }
    for(const b of carrying){
      worstGap=Math.max(worstGap,Math.abs(b.y[1]-a.y[0]));
      minCrossWidth=Math.min(minCrossWidth,minimumOverlap(a,b));
    }
  }
  assert.deepEqual(collisions,[]);
  return {beams:beams.length,pads:pads.length,pairs,collisions,contacts,feet,shortestSpan,
    worstGap,minCrossWidth,length:beams.reduce((s,p)=>s+p.length,0)};
}

function triangles(g:T.BufferGeometry){
  const p=g.getAttribute('position'),index=g.getIndex();
  return Array.from({length:index?index.count:p.count},(_,i)=>
    new T.Vector3().fromBufferAttribute(p,index?index.getX(i):i));
}
function blocks(points:V[],tag:string,turn=false){
  assert.equal(points.length%36,0);
  return Array.from({length:points.length/36},(_,i)=>{
    const segment=points.slice(i*36,(i+1)*36);
    // Joinery's first top-face edge is parallel to each bearer’s local z.
    const z=turn?segment[1].clone().sub(segment[0]).normalize():undefined;
    return solid(segment,tag+i,z);
  });
}
function verifyTower(g:T.BufferGeometry){
  const original=mergeNormalized([
    ...[12.2,14.2].flatMap(z=>[-5.2,-3.5].map(x=>createBoxGeometryAt(.18,12.2,.18,x,5.1,z))),
    ...[3.2,6.8,10.2].map(y=>createBoxGeometryAt(2.1,.14,2.3,-4.35,y,13.2))
  ]);
  try{
    for(const attr of ['position','normal','uv']){
      const copy=original.getAttribute(attr).array;
      assert.deepEqual(g.getAttribute(attr).array.slice(0,copy.length),copy);
    }
  }finally{original.dispose()}
}

export function inspectStock(q:Quality){
  const bank=createMaterialBank(q),era=buildEraProps(bank,q),stage=buildStage(bank,q);
  const house=new SectionHouse(q),root=new T.Group();
  root.add(era.group,stage.group);
  const site=createWorksite(root,q);
  try{
    const old=house.root.getObjectByName('worksite_stock_and_city') as T.InstancedMesh;
    const slot=root.getObjectByName('worksite_bearings') as T.Mesh;
    const joiner=root.getObjectByName('worksite_joiner') as T.Mesh;
    const start=old.instanceMatrix.array.slice();
    const origin=era.timberScaffolding.geometry;
    const pose=origin.getAttribute('position').array.slice();
    for(const t of [14,22,34.9,36.55,98,28.622,0,18.48,14]){
      const v=historyView(t);
      house.apply(v);site.apply(v);
      assert.equal(old.parent!.visible,v.era==='timber');
      assert.equal(slot.parent!.visible,v.era==='timber');
      assert.equal(era.timberScaffolding.geometry,origin);
      assert.deepEqual(old.instanceMatrix.array,start);
      assert.deepEqual(origin.getAttribute('position').array,pose);
    }
    verifyTower(origin);
    assert.equal(old.count,257);
    const beams:Solid[]=[],matrix=new T.Matrix4();
    for(let i=240;i<old.count;i++){
      old.getMatrixAt(i,matrix);
      const points=triangles(old.geometry).map(p=>p.applyMatrix4(matrix));
      const b=solid(points,'stock.'+i,new T.Vector3().setFromMatrixColumn(matrix,2).normalize());
      assert(Math.abs(b.w-.19)<tolerance&&Math.abs(b.y[1]-b.y[0]-.206)<tolerance);
      beams.push(b);
    }
    const pads=blocks(triangles(slot.geometry).filter(p=>
      Math.abs(p.x)<3.3&&p.y>=-1.00001&&p.y<-.50&&p.z>=5.1&&p.z<16.45),'stallPad.',true);
    assert.equal(pads.length,16);
    const scaffold=triangles(origin);
    const tower=blocks(scaffold.filter(p=>p.x<0),'tower.');
    const stalls=audit('stalls',beams,pads,SITE.floor,tower);
    assert(Math.abs(stalls.length-57.33100277949123)<.00001);
    const lots=beams.concat(pads);
    const clearance=Math.min(...lots.flatMap(b=>b.points.map(p=>Math.abs(p.x))));
    const front=lots.filter(b=>b.box.max.z<11),back=lots.filter(b=>b.box.min.z>11);
    assert.equal(front.length+back.length,lots.length);
    const cross=Math.min(...back.map(b=>b.box.min.z))-Math.max(...front.map(b=>b.box.max.z));
    assert(clearance>=2.1&&cross>=1.5);
    // Unrotate the measured scene once to do contact tests in deck coordinates.
    const untilt=(p:V)=>p.applyAxisAngle(X,-incline);
    const deck=triangles((stage.group.getObjectByName('stage_floor') as T.Mesh).geometry);
    for(const p of deck.filter(p=>p.z<-.1))assert(Math.abs(untilt(p).y)<tolerance);
    const oldCuts=blocks(scaffold.filter(p=>p.x>0).map(untilt),'oldStage.');
    assert.equal(oldCuts.length,4);
    const extra=blocks(triangles(joiner.geometry).filter(p=>p.x<2.84&&p.z<-4).map(untilt),'stage.');
    assert.equal(extra.length,9);
    const stageLot=oldCuts.concat(extra);
    const deckStock=audit('rake',stageLot.filter(b=>b.length>2),stageLot.filter(b=>b.length<2),0);
    assert.equal(deckStock.beams,7);
    for(const b of oldCuts.filter(b=>b.length>2)){
      assert(Math.abs(b.w-.18)<tolerance&&Math.abs(b.length-3.8)<tolerance);
      assert(Math.abs(b.y[0]-.08)<tolerance);
    }
    const calls=(slot.parent!.children as T.Mesh[]).length;
    const tris=(slot.parent!.children as T.Mesh[]).reduce((n,m)=>n+m.geometry.index!.count/3,0);
    return {q,stalls,deckStock,centreAisle:2*clearance,crossAisle:cross,unchangedTower:tower.length,
      originalStageLength:oldCuts.filter(b=>b.length>2).reduce((sum,b)=>sum+b.length,0),calls,tris};
  }finally{
    site.dispose();house.dispose();
    for(const g of era.geometries.concat(stage.geometries))g.dispose();
    disposeMaterials(bank);
  }
}
