import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createEveningAudience,type EveningAudience} from '../../src/eveningAudience/index';
import {seating,cues,type Patron} from '../../src/eveningAudience/plan';
import {Reader} from '../../src/eveningAudience/device';
import {Sculpt} from '../../src/theatre/vignetteSculpt';
import {benchPose} from '../../src/finish/parterre';
import {seats} from '../../src/finish/survey';

const hall=seating();
const phones=hall.filter(p=>p.cue);
const last=phones.findIndex(p=>p.cell.id===41);
const mesh=(a:EveningAudience,name:string)=>a.root.getObjectByName(name) as T.Mesh;
function bytes(a:EveningAudience){
 return Buffer.concat(a.root.children.flatMap(m=>['position','normal','color'].map(id=>{
  const arr=(m as T.Mesh).geometry.attributes[id].array;
  return Buffer.from(arr.buffer,arr.byteOffset,arr.byteLength)
 })))
}

test('Occupants use the intact RoomSet bench matrices in both quality levels',()=>{
 assert.equal(hall.length,270);
 assert.equal(phones.length,10);
 assert.equal(new Set(hall.map(p=>p.cell.id)).size,hall.length);
 assert.deepEqual(phones.map(p=>p.cell.id),cues.map(c=>c.seat).sort((a,b)=>a-b));
 for(const p of hall){
  const c=p.cell;
  assert.equal(c,seats[c.id]);
  assert.ok(c.z<=12.95||c.z>=16.55||Math.abs(c.x)<=3.48);
  const wood=new T.Matrix4(),pad=new T.Matrix4();
  benchPose(c,0,0,wood,pad);
  pad.scale(new T.Vector3(-1/c.w,1,-1));
  assert.ok(pad.elements.every((n,i)=>Math.abs(n-p.frame.elements[i])<1e-10));
  assert.ok(p.head>1.13&&p.head<1.25);
 }
});

test('Two rigid bones, a fixed grip, no flicker or reversal during a cue',()=>{
 for(const p of phones){
  const s=new Sculpt(true),l=new Sculpt(true),r=new Reader(p,s,l,true);
  const model=s.finish(),glass=l.finish();
  r.bind(glass);
  const a=glass.attributes.position,m=new T.Vector3(),v=new T.Vector3();
  const head=new T.Vector3(p.shift,p.head,p.front+.035);
  for(const phase of ['glimpse','house'] as const){
   let strength=Infinity,fold=0;
   for(let i=0;i<=1200;i++){
    const t=i*(phase==='house'?24:4.45)/1200;
    r.apply(phase,t);
    assert.ok(r.strength<=strength&&r.strength>=0&&r.fold>=fold);
    strength=r.strength;fold=r.fold;
    assert.ok(Math.abs(r.wrist.distanceTo(r.elbow)-.251)<1e-10);
    assert.ok(Math.abs(r.elbow.distanceTo(r.shoulder)-.286)<1e-10);
    assert.ok(Math.abs(r.wrist.distanceTo(r.centre)-Math.hypot(.05,.067,.006))<1e-10);
    assert.ok(r.elbow.y>.62&&r.wrist.y>.585);
    assert.ok(r.face.angleTo(v.copy(head).sub(r.centre))<.28);
    m.set(0,0,0);
    for(let j=0;j<8;j++)m.add(v.fromBufferAttribute(a,j));
    assert.ok(m.multiplyScalar(1/8).addScaledVector(r.face,-.0052).distanceTo(r.centre)<1e-6);
   }
   assert.equal(strength,0);assert.equal(fold,1);
   assert.ok(r.centre.y>.61&&r.centre.y<.62&&r.centre.z>.20);
  }
  model.dispose();glass.dispose()
 }
});

type Section={seat:number;from:number;body:number;head:number;grip:number;end:number};
function measureSeat(p:Patron,section:Section,a:T.BufferAttribute|T.InterleavedBufferAttribute){
 const c=p.cell,local=new T.Vector3(),world=new T.Vector3(),inverse=p.frame.clone().invert();
 const ahead=seats.filter(n=>n.row.id===c.row.id-1&&Math.abs(n.x-c.x)<.8);
 let contact=Infinity,crown=0;
 for(let i=section.from;i<section.end;i++){
  world.fromBufferAttribute(a,i);local.copy(world).applyMatrix4(inverse);
  const {x,y,z}=local;
  if(i>=section.body&&i<section.head)contact=Math.min(contact,y);
  crown=Math.max(y,crown);
  assert.ok(Math.abs(x)<c.w*.5+.003,'outside seat '+c.id);
  if(y>.56&&y<.773)assert.ok(z>-.139,'own backrest '+c.id);
  if(y<.15){
   const deck=c.row.kind==='pit'?Math.max(-1,-.9125+.014/.553*(world.z-11.66)):
    c.row.kind==='amphitheatre'?c.y-.012:c.y;
   assert.ok(world.y>=deck-.001,'shoe below deck '+c.id)
  }
  if(y<.39||y>.775||z<.19)continue;
  for(const n of ahead){
   const dx=world.x-n.x,dz=world.z-n.z,h=world.y-n.y;
   const lateral=(Math.cos(n.yaw)*dx-Math.sin(n.yaw)*dz)/n.w;
   if(Math.abs(lateral)>.511)continue;
   const gap=Math.sin(n.yaw)*dx+Math.cos(n.yaw)*dz;
   if(h<=.456)assert.ok(gap>.158,'next cushion '+c.id);
   if(h>=.625&&h<=.76)assert.ok(gap>.212,'next rail '+c.id);
   if(Math.abs(lateral)>.4&&h<.597&&n.row.kind!=='pit')
    assert.ok(gap>.176,'next armrest '+c.id)
  }
 }
 assert.ok(contact>.420&&contact<.448,'pressure against cushion '+c.id);
 assert.ok(crown>1.2&&crown<1.43)
}

for(const q of ['high','low'] as const){
 test(q+' · bodies and handsets clear the adjoining seats on the rake',()=>{
  const a=createEveningAudience(new T.Group(),q),byId=new Map(hall.map(p=>[p.cell.id,p]));
  for(const t of [0,2,3.54,4.2,12.74,13.43,18.2,18.75,19,19.5,23]){
   a.apply('house',t);
   let count=0;
   for(const node of a.root.children){
    const sections=node.userData.cells as Section[]|undefined;
    if(!sections)continue;
    for(const s of sections){
     measureSeat(byId.get(s.seat)!,s,(node as T.Mesh).geometry.attributes.position);
     count++
    }
   }
   assert.equal(count,hall.length)
  }
  a.dispose()
 });

 test(q+' · visible display groups, hand position, draw budgets and absolute rewind',()=>{
  const a=createEveningAudience(new T.Group(),q);
  assert.equal(a.root.visible,false);
  const display=mesh(a,'today_handsets').geometry.attributes;
  function active(){
   return phones.filter((_,i)=>display.color.getY(i*24)>.02).map(p=>p.cell.id)
  }
  const budget=()=>{
   let tris=0,calls=0;
   a.root.traverseVisible(o=>{if(o instanceof T.Mesh){
    calls++;tris+=o.geometry.index!.count/3;
    assert.equal(o.geometry.groups.length,0)
   }});
   return {tris,calls}
  };
  a.apply('glimpse',0);
  assert.equal(active().length,10);assert.equal(budget().calls,2);
  assert.ok(budget().tris<(q==='high'?72000:28000));
  assert.equal(mesh(a,'today_front_rows').userData.cells.length,144);
  a.apply('glimpse',1.31);assert.equal(active().length,0);
  a.apply('glimpse',4.45);const end=bytes(a);
  a.apply('glimpse',9);assert.ok(bytes(a).equals(end));
  for(const [t,count] of [[0,10],[3.6,5],[12.35,5],[13.2,1],[18.2,1],[18.75,0],[24,0]]){
   a.apply('house',t);assert.equal(active().length,count);
   if(count===1)assert.deepEqual(active(),[41])
  }
  assert.equal(budget().calls,3);assert.ok(budget().tris<(q==='high'?95000:42000));
  a.apply('house',18.2);
  const pos=new T.Vector3(),v=new T.Vector3();
  for(let i=last*24;i<last*24+8;i++)pos.add(v.fromBufferAttribute(display.position,i));
  // Seat 41 moved with the divided rank when the door landing was cleared.
  // Measure the grip in the listener's frame so the test still catches a
  // detached wrist even if the whole bench gets another placement survey.
  const cell=seats[41];
  const local=new T.Matrix4().makeRotationY(Math.PI+cell.yaw).setPosition(cell.x,cell.y,cell.z).invert();
  pos.multiplyScalar(1/8).applyMatrix4(local);
  assert.ok(pos.distanceTo(new T.Vector3(.0282555,1.0036992,.3395044))<.00002);
  const ref=bytes(a);
  a.apply('off',0);assert.equal(budget().calls,0);
  a.apply('glimpse',.38);const glimpse=bytes(a);
  a.apply('house',20);a.apply('house',18.2);assert.ok(ref.equals(bytes(a)));
  a.apply('glimpse',.38);assert.ok(glimpse.equals(bytes(a)));
  a.apply('house',NaN);const initial=bytes(a);
  a.apply('house',0);assert.ok(initial.equals(bytes(a)));
  a.dispose()
 });

 test(q+' · releasing the crowd is idempotent and preserves the 1821 cast',()=>{
  const host=new T.Group(),other=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial());
  other.name='stalls_seat_cushions';host.add(other);
  const a=createEveningAudience(host,q);host.add(a.root);a.apply('house',2);
  let hostFreed=0;
  other.geometry.addEventListener('dispose',()=>hostFreed++);
  other.material.addEventListener('dispose',()=>hostFreed++);
  const resources=new Set<T.BufferGeometry|T.Material>();
  for(const n of a.root.children){
   const m=n as T.Mesh;
   resources.add(m.geometry);resources.add(m.material as T.Material)
  }
  const events=new Map<object,number>();
  for(const item of resources)item.addEventListener('dispose',()=>events.set(item,(events.get(item)??0)+1));
  a.dispose();a.dispose();a.apply('house',1);
  assert.equal(a.root.visible,false);assert.equal(a.root.parent,null);assert.equal(a.root.children.length,0);
  assert.equal(events.size,5);assert.ok([...events.values()].every(v=>v===1));
  assert.equal(hostFreed,0);assert.equal(host.children.length,1);assert.equal(host.children[0],other);
  assert.equal(other.visible,true);other.geometry.dispose();other.material.dispose()
 })
}
