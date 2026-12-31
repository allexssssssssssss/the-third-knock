import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {SITE} from '../../src/contracts';
import {createTheatre} from '../../src/theatre';
import {GRAVITY_MPS2} from '../../src/kinetics';
import {openingPlaster} from '../../src/director/openingPlaster';
import {DomeFall} from '../../src/director/domeFall';
import {atmosphere} from '../../src/director/air';
import {calamity} from '../../src/director/camera';
import {historyView,heldFall,LAMP_HOLD} from '../../src/director/score';
import {releaseTimes} from '../../src/director/fracture';

const vec=()=>new T.Vector3();
const distance=(a:T.Matrix4,b:T.Matrix4)=>Math.max(...a.elements.map((v,i)=>Math.abs(v-b.elements[i])));
function snapshot(g:T.BufferGeometry) {
  return [g.attributes.position.array.slice(),g.attributes.normal.array.slice()];
}

test('opening fracture has independent LODs, a common release wave and continuous rigid motion',()=>{
  const high=openingPlaster(true),low=openingPlaster(false);
  assert.ok(high.length>8 && high.length===low.length);
  let dropping=0,held=0,waiting=0;
  const times=new Set<number>();
  for(let i=0;i<high.length;i++){
    const k=high[i].chip,other=low[i].chip;
    assert.notEqual(k,other);
    assert.equal(k.delay,other.delay);
    assert.equal(k.hanging,other.hanging);
    assert.ok(k.delay>0 && k.hinge>0);
    const release=k.delay+k.hinge;
    if(k.delay<LAMP_HOLD)times.add(k.delay);
    else waiting++;
    if(k.hanging)held++;
    assert.ok(distance(k.at(k.delay),new T.Matrix4())<1e-10);
    for(const t of [k.delay,release,LAMP_HOLD]){
      const left=k.at(t-1e-6).clone(),right=k.at(t+1e-6);
      assert.ok(distance(left,right)<.001,'break in trajectory at '+t);
    }
    assert.deepEqual(k.at(LAMP_HOLD).clone(),k.at(2.8));
    for(const t of [0,.65,1.35,LAMP_HOLD,1.35,0]){
      const a=k.at(t).clone(),b=other.at(t).clone();
      assert.ok(distance(a,b)<1e-9);
      assert.ok(Math.abs(a.determinant()-1)<1e-8);
      other.at(LAMP_HOLD-t);
      assert.deepEqual(k.matrix,a);
    }
    if(k.hanging || release+.1>=LAMP_HOLD)continue;
    dropping++;
    const pos=(t:number)=>k.centre.clone().applyMatrix4(k.at(t));
    const h=1e-5,delta=.05,a=pos(release);
    const left=a.clone().sub(pos(release-h)).divideScalar(h);
    const right=pos(release+h).sub(a).divideScalar(h);
    assert.ok(left.distanceTo(right)<.01,'jump in centre velocity on release');
    const accel=pos(release+2*delta).addScaledVector(pos(release+delta),-2).add(a).divideScalar(delta*delta);
    assert.ok(accel.distanceTo(new T.Vector3(0,-GRAVITY_MPS2,0))<1e-6);
  }
  assert.ok(dropping>1 && held>0 && waiting>0);
  assert.ok(times.size>4 && Math.max(...times)-Math.min(...times)>.2);
});

type Edge={a:number;b:number;n:number};
function edge(map:Map<string,Edge>,a:number,b:number,owner=-1){
  assert.notEqual(a,b);
  const key=owner+'/'+Math.min(a,b)+'/'+Math.max(a,b);
  const old=map.get(key);
  if(old){
    assert.ok(old.n===1 && old.a===b && old.b===a,'multiple or reversed seam');
    old.n++;
  } else map.set(key,{a,b,n:1});
}

// The underside is an annulus even when a cell crosses the unrolled
// angular cut. Weld in the *stored* float coordinates, without tolerance.
// Any unmatched interior seam would change the boundary or its winding.
function verifySkin(d:DomeFall,g:T.BufferGeometry) {
  const p=g.attributes.position,n=g.attributes.normal,ix=g.index!;
  const islands=d.first.islands;
  const ids=new Int32Array(p.count).fill(-1);
  islands.forEach(({start,end},i)=>ids.fill(i,start,end));
  const weld=new Map<string,number>(),positions:T.Vector3[]=[];
  const index=Array.from(ids,(_,i)=>{
    const v=vec().fromBufferAttribute(p,i),key=v.toArray().join('/');
    if(!weld.has(key))weld.set(key,positions.push(v)-1);
    return weld.get(key)!;
  });
  const surface=new Map<string,Edge>(),solids=new Map<string,Edge>();
  const volume=islands.map(()=>0),normal=vec(),tangent=vec(),expected=vec();
  const paint=g.groups.find(group=>group.materialIndex===0)!;
  for(let i=0;i<ix.count;i+=3){
    const j=ix.getX(i),k=ix.getX(i+1),l=ix.getX(i+2);
    const owner=ids[j];
    if(owner<0)continue; // separate fixed reveal
    assert.equal(owner,ids[k]);assert.equal(owner,ids[l]);
    const a=index[j],b=index[k],c=index[l],u=positions[a],v=positions[b],w=positions[c];
    normal.subVectors(v,u).cross(tangent.subVectors(w,u));
    assert.ok(normal.lengthSq()>1e-18);
    volume[owner]+=u.dot(normal)/6;
    edge(solids,a,b,owner);edge(solids,b,c,owner);edge(solids,c,a,owner);
    if(i<paint.start || i>=paint.start+paint.count)continue;
    expected.fromBufferAttribute(n,j);
    assert.ok(normal.dot(expected)>0 && expected.y<0,'paint faces the auditorium');
    edge(surface,a,b);edge(surface,b,c);edge(surface,c,a);
  }
  assert.ok(volume.every(v=>v>0));
  for(const e of solids.values())assert.equal(e.n,2,'open back or side');
  const boundary=new Map<number,number>();
  for(const {a,b,n} of surface.values())if(n===1){
    assert.ok(!boundary.has(a));
    boundary.set(a,b);
  }
  const azimuth=(i:number)=>Math.atan2(positions[i].z-SITE.rosette[2],positions[i].x-SITE.rosette[0]);
  const loops:number[]=[];
  while(boundary.size){
    const first=boundary.keys().next().value!;
    let i=first,turn=0;
    do {
      const next=boundary.get(i);
      assert.ok(next!==undefined,'unpaired periodic edge');
      const delta=azimuth(next)-azimuth(i);
      turn+=Math.atan2(Math.sin(delta),Math.cos(delta));
      boundary.delete(i);i=next;
    } while(i!==first);
    assert.ok(Math.abs(Math.abs(turn)-2*Math.PI)<1e-7);
    loops.push(Math.sign(turn));
  }
  assert.deepEqual(loops.sort(),[-1,1]);
}

// Every triangle must either miss the axial band of the hub or have a
// separating tangent plane. Checking just three radii could miss a chord
// through the metal. Test the hardware in its actual tilted local frame.
function clearances(hub:T.Mesh,lamp:T.Object3D,g:T.BufferGeometry,first:(t:number)=>void) {
  const metal=hub.geometry.attributes.position,extents=new T.Box3(),v=vec();
  let radius=0;
  for(let i=0;i<metal.count;i++){
    extents.expandByPoint(v.fromBufferAttribute(metal,i));
    radius=Math.max(radius,Math.hypot(v.x,v.z));
  }
  const p=g.attributes.position,ix=g.index!,crown=new T.Box3();
  const local=Array.from({length:p.count},vec),inverse=new T.Matrix4();
  for(let step=0;step<=48;step++){
    const t=step===48?2.8:LAMP_HOLD*step/47;
    first(t);
    hub.updateMatrixWorld(true);
    inverse.copy(hub.matrixWorld).invert();
    const eye=calamity(t).pos;
    const top=crown.setFromObject(lamp).max.y;
    let lowest=Infinity;
    for(let i=0;i<p.count;i++){
      local[i].fromBufferAttribute(p,i).applyMatrix4(inverse);
      lowest=Math.min(lowest,p.getY(i));
    }
    assert.ok(lowest>Math.max(top,eye[1],SITE.floor),'keep clear of lamp, eye and floor');
    for(let j=0;j<ix.count;j+=3){
      const a=local[ix.getX(j)],b=local[ix.getX(j+1)],c=local[ix.getX(j+2)];
      if(Math.min(a.y,b.y,c.y)>extents.max.y || Math.max(a.y,b.y,c.y)<extents.min.y)continue;
      const axis=v.copy(a).add(b).add(c).setY(0).normalize();
      assert.ok(Math.min(axis.dot(a),axis.dot(b),axis.dot(c))>radius,'plaster crosses the hub at '+t);
    }
  }
}

for(const q of ['low','high'] as const) {
  test(q+' | continuous painted ceiling, frozen pass, exit through the cut and later catastrophe',()=>{
    const theatre=createTheatre(q);
    const d=new DomeFall(theatre.root,q,{value:null});
    const get=(n:string)=>theatre.root.getObjectByName(n)!;
    const old=['intact','left_breach','rear_breach','right_breach'].map(k=>get('dome_fresco_'+k));
    const hub=get('rosette_hub'),rafters=get('roof_broken_rafters');
    const initialScale=hub.scale.clone();
    const g=(d.first.root.getObjectByName('first_plaster_fall') as T.Mesh).geometry as T.BufferGeometry;
    const late=(d.skin.root.getObjectByName('plafond_fallen_plaster') as T.Mesh).geometry as T.BufferGeometry;
    function frame(t:number,story=true){
      const v=historyView(t);
      theatre.apply(v);
      d.apply(v,releaseTimes(v),atmosphere(v),false,story);
    }
    function first(t:number){
      frame(t);
      assert.ok(d.first.root.visible && !d.skin.root.visible);
      assert.ok(hub.visible && !rafters.visible && old.every(o=>!o.visible),'old plates at '+t);
    }
    function pose(){
      hub.updateMatrixWorld(true);
      const chips=d.first.chips.root,geo=(chips.children[0] as T.Mesh).geometry as T.BufferGeometry;
      const dust:number[]=[];
      d.root.traverseVisible(o=>{
        if(!(o instanceof T.Mesh) || !(o.geometry instanceof T.InstancedBufferGeometry))return;
        const {centre,load}=o.geometry.attributes;
        if(!centre||!load)return;
        const count=o.geometry.instanceCount;
        for(const a of [centre,load])for(let j=0;j<count*a.itemSize;j++)dust.push(a.array[j]);
      });
      return {skin:snapshot(g),hub:hub.matrixWorld.toArray(),dust,
        chips:chips.visible?geo.attributes.position.array.slice():null};
    }
    try {
      first(0);
      verifySkin(d,g);
      const still=pose();
      first(1.35);const falling=pose();
      first(2.8);const freeze=pose();
      assert.notDeepEqual(freeze.skin,falling.skin);
      assert.notDeepEqual(falling.skin,still.skin);
      first(1.35);assert.deepEqual(pose(),falling);
      first(0);assert.deepEqual(pose(),still);
      assert.notDeepEqual(calamity(LAMP_HOLD).pos,calamity(2.8).pos);
      for(const t of [LAMP_HOLD,2.8,3.1]){
        assert.equal(heldFall(t),LAMP_HOLD);
        first(t);assert.deepEqual(pose(),freeze);
      }
      for(const t of [3.85,4.3,4.72,4.73,4.799,4.8,4.96,5.05])first(t);
      assert.deepEqual(pose(),still);
      frame(5.2);
      assert.ok(!d.first.root.visible && !d.skin.root.visible);
      assert.ok(old.every(o=>o.visible));
      assert.deepEqual(hub.scale,initialScale);
      frame(1.35,false);
      assert.ok(!d.first.root.visible && !d.skin.root.visible);
      assert.deepEqual(hub.scale,initialScale);
      frame(125);
      assert.ok(!d.first.root.visible && d.skin.root.visible && old.every(o=>!o.visible));
      const mid=snapshot(late);
      frame(146);
      assert.ok(!d.first.root.visible && d.skin.root.visible && old.every(o=>!o.visible));
      assert.deepEqual(hub.scale,initialScale);
      const ruin=snapshot(late);
      assert.notDeepEqual(mid,ruin);
      first(1.35);assert.deepEqual(pose(),falling);
      frame(146);assert.deepEqual(snapshot(late),ruin);
      clearances(hub as T.Mesh,get('lamp_body'),g,first);
      first(0);assert.deepEqual(pose(),still);
    } finally {
      d.dispose();theatre.dispose();
      assert.deepEqual(hub.scale,initialScale);
    }
  });
}
