import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as T from 'three';
import {SITE,type Quality,type XYZ} from '../../src/contracts';
import {visitPose,THRESHOLD,DOOR_TIME,END_VISION,type PassageMoment} from '../../src/vision/path';
import {inBoxWalk} from '../../src/app/boxDoor';
import {CAMERA_RADIUS as R, DOOR_CENTER_Z as Z, DOOR_WALL_OUTER_X as seam,DOOR_HINGE_X,
 DOOR_HINGE_Z,DOOR_MAX_ANGLE,FLOOR_Y,EYE_Y,canWalkPassage,clearDoorSwing} from '../../src/boxpassage/collision';
import {canWalkBox} from '../../src/theatre/boxThreshold';
import {createTheatre} from '../../src/theatre';
import {FirstTier} from '../../src/director/firstTier';
import {createPassageAftermath} from '../../src/passageAftermath';
import {Passages} from '../../src/finish/passages';
import {historyView} from '../../src/director/score';
import {Lens} from '../../src/director/camera';

const hz=240;
const times=[...new Set([...Array.from({length:Math.ceil(END_VISION*hz)},(_,i)=>i/hz),
 THRESHOLD,THRESHOLD+DOOR_TIME,END_VISION])].sort((a,b)=>a-b);
const close=(a:number,b:number,e=1e-7)=>assert.ok(Math.abs(a-b)<=e,a+' vs '+b);
const v=(...xyz:XYZ)=>new T.Vector3(...xyz);
type Face={name:string;tri:T.Triangle;box:T.Box3};

// Same ankle cut as the box threshold audit. Carpet and its brass edge
// rise 16 / 17.5 mm. Enclose both head-bob modes in the same cylinder.
const ankle=FLOOR_Y+.018,crown=EYE_Y+.02+R;
const room=new T.Box3(v(7,3.08,1.48),v(12.21,5.32,16.32));
function triangles(root:T.Object3D,local?:T.Group){
 const list:Face[]=[],matrix=new T.Matrix4(),bounds=new T.Box3();
 const inv=local?.matrixWorld.clone().invert();
 root.traverseVisible(m=>{
  if(!(m instanceof T.Mesh)||m.name==='passage_sconce_halos'||m.name==='passage_ceiling_smoke')return;
  const g=m.geometry as T.BufferGeometry,p=g.getAttribute('position'),ix=g.index;
  const n=Math.min(ix?.count??p.count,g.drawRange.start+g.drawRange.count);
  if(!g.boundingBox)g.computeBoundingBox();
  for(let j=0;j<(m instanceof T.InstancedMesh?m.count:1);j++){
   if(m instanceof T.InstancedMesh){m.getMatrixAt(j,matrix);matrix.premultiply(m.matrixWorld)}
   else matrix.copy(m.matrixWorld);
   if(!bounds.copy(g.boundingBox!).applyMatrix4(matrix).intersectsBox(room))continue;
   if(inv)matrix.premultiply(inv);
   const pt=(i:number)=>new T.Vector3().fromBufferAttribute(p,ix?ix.getX(i):i).applyMatrix4(matrix);
   for(let i=g.drawRange.start;i<n;i+=3){
    const a=pt(i),b=pt(i+1),c=pt(i+2);
    bounds.setFromPoints([a,b,c]);
    if(!inv&&!room.intersectsBox(bounds))continue;
    list.push({name:m.name,tri:new T.Triangle(a,b,c),box:bounds.clone()})
   }
  }
 });
 return list
}

// Conservatively retain the full projection even if only part of a face
// enters the vertical band. Include the two handles, jambs and low rail.
function obstacles(faces:Face[]){
 const along=new T.Box3(v(10.01,ankle,4.60),v(11.36,crown,15.30));
 const enter=new T.Box3(v(7.00,ankle,4.60),v(11.36,crown,5.91));
 return faces.filter(f=>along.intersectsBox(f.box)||enter.intersectsBox(f.box))
}
function edge(x:number,z:number,p:T.Vector3,q:T.Vector3){
 const dx=q.x-p.x,dz=q.z-p.z;
 const u=Math.max(0,Math.min(1,((x-p.x)*dx+(z-p.z)*dz)/(dx*dx+dz*dz||1)));
 return (p.x+dx*u-x)**2+(p.z+dz*u-z)**2
}
function clearance(faces:Face[],x:number,z:number,radius=.54){
 let d=radius,name='';
 for(const {box,tri,name:mesh} of faces){
  if(x<box.min.x-d||x>box.max.x+d||z<box.min.z-d||z>box.max.z+d)continue;
  const {a,b,c}=tri;
  const u=(b.x-a.x)*(z-a.z)-(b.z-a.z)*(x-a.x);
  const w=(c.x-b.x)*(z-b.z)-(c.z-b.z)*(x-b.x);
  const k=(a.x-c.x)*(z-c.z)-(a.z-c.z)*(x-c.x);
  const dst=(u>0&&w>0&&k>0)||(u<0&&w<0&&k<0)?0:Math.sqrt(Math.min(edge(x,z,a,b),edge(x,z,b,c),edge(x,z,c,a)));
  if(dst<d){d=dst;name=mesh}
 }
 return {d,name}
}
const down=new T.Ray(v(0,ankle,0),v(0,-1,0)),hit=new T.Vector3();
function support(faces:Face[],x:number,z:number){
 let y=-Infinity;
 down.origin.set(x,ankle,z);
 for(const {tri,box} of faces){
  if(x<box.min.x||x>box.max.x||z<box.min.z||z>box.max.z)continue;
  if(down.intersectTriangle(tri.a,tri.b,tri.c,false,hit))y=Math.max(y,hit.y)
 }
 return y
}

function setup(q:Quality){
 const theatre=createTheatre(q),gates=new Passages(theatre.root,q);
 const filter=new T.ShaderMaterial(),tier=new FirstTier(theatre.root,q,filter,s=>s);
 const ash=createPassageAftermath(q),root=new T.Group(),model=tier.model;
 root.add(theatre.root,gates.root,model.root,ash.root);
 const find=(name:string)=>{const o=model.root.getObjectByName(name);assert.ok(o,name);return o};
 const pivot=find('hero_door_pivot') as T.Group;
 const hinges=['top','bot'].map(end=>[find('hinge_'+end+'_fixed'),find('hinge_'+end+'_moving')]);
 function door(phase:number){
  model.apply({age:0,door:phase,lamps:1,smoke:0,soot:0});pivot.updateMatrixWorld(true)
 }
 function snapshot(moment:PassageMoment){
  const t={night:39.27,ashes:146.5,warning:124.1,alarm:0}[moment],view=historyView(t);
  theatre.apply(view);gates.apply(view);tier.show(view,0);
  ash.apply(moment==='ashes'?1:moment==='warning'?.38:0);
  pivot.visible=false;root.updateMatrixWorld(true);
  const all=triangles(root);pivot.visible=true;
  const fixed=obstacles(all);
  const floor=all.filter(f=>f.box.max.y<=ankle&&f.box.max.y>FLOOR_Y-1e-5);
  // Report each chair separately, including the upholstery below eye level.
  const seats=[4.35,6.32].map(z=>all.filter(({name,box})=>
   (name==='hero_box_wood'||name==='hero_box_velvet')&&box.min.x>8&&box.max.x<9&&
   box.min.z>z-.5&&box.max.z<z+.5&&box.max.y>ankle&&box.min.y<4.5));
  return {fixed,floor,seats}
 }
 const states={warning:snapshot('warning'),ashes:snapshot('ashes'),alarm:snapshot('alarm'),night:snapshot('night')};
 const leaf=triangles(pivot,pivot).filter(f=>f.box.max.y>ankle&&f.box.min.y<crown);
 const wood=leaf.filter(f=>f.name==='hero_door_leaf_wood'),brass=leaf.filter(f=>f.name==='hero_door_leaf_brass');
 assert.ok(wood.length&&brass.length);
 const handle=brass.filter(f=>f.box.max.z<-.6&&f.box.min.y>FLOOR_Y+.5);
 const lever=handle.filter(f=>f.box.max.x>0),knob=handle.filter(f=>f.box.min.x<-.04);
 assert.ok(lever.length&&knob.length);
 return {root,pivot,states,door,hinges,wood,brass,lever,knob,dispose(){
  tier.dispose();filter.dispose();ash.dispose();gates.dispose();theatre.dispose();root.clear()
 }}
}
type Setup=ReturnType<typeof setup>;
function trace(s:Setup,stable:boolean,reverse:boolean,frames:Map<number,number[]>){
 const local=new T.Vector3(),fixed=new T.Vector3(),moving=new T.Vector3();
 const min:Record<string,number>={};
 let nearest='',nearestT=0,maxHeight=0;
 let old:ReturnType<typeof visitPose>|undefined,firstInside=Infinity,firstSweep=Infinity;
 const note=(id:string,d:number)=>{min[id]=Math.min(d,min[id]??Infinity)};
 for(const t of reverse?[...times].reverse():times){
  const p=visitPose(t,stable),{shot,door}=p,[x,y,z]=shot.pos;
  assert.ok(inBoxWalk(x,z,door),[t,x,y,z,door].join('/'));
  if(x<=seam){
   assert.ok(door===1&&canWalkBox(x,z));firstInside=Math.min(firstInside,t)
  }else assert.ok(canWalkPassage(x,z,door));
  if(!clearDoorSwing(x,z)){firstSweep=Math.min(firstSweep,t);assert.equal(door,1)}
  if(t<=THRESHOLD)assert.equal(door,0);
  if(t>=THRESHOLD+DOOR_TIME)assert.equal(door,1);
  if(t>=THRESHOLD&&t<=THRESHOLD+.9){close(x,10.68);close(z,Z);close(y,EYE_Y-.034)}
  if(stable)assert.equal(shot.roll,0);
  if(old){
   const [u,h,w]=old.shot.pos;
   const dt=Math.abs(t-old.t);
   assert.ok(dt<=1/hz+1e-10&&Math.hypot(x-u,y-h,z-w)<=1.46*dt+1e-9);
   assert.ok(reverse?door<=old.door:door>=old.door);
   if((x<=seam)!==(u<=seam))assert.ok(Math.abs(z-Z)<.01&&Math.abs(w-Z)<.01)
  }
  old=p;
  const state=s.states[p.moment];
  const ground=support(state.floor,x,z);
  assert.ok(ground>=FLOOR_Y-1e-5&&ground<ankle,'floor '+[t,x,z,ground]);
  assert.ok(y-ground>1.53&&y-ground<1.61);
  for(const side of [-R,R]){
   assert.ok(support(state.floor,x+side,z)>=FLOOR_Y-1e-5,'lateral floor '+t);
   assert.ok(support(state.floor,x,z+side)>=FLOOR_Y-1e-5,'longitudinal floor '+t)
  }
  note('minHeight',y-ground);maxHeight=Math.max(maxHeight,y-ground);
  s.door(door);
  close(s.pivot.rotation.y,-door*DOOR_MAX_ANGLE);
  const sample=[door,...shot.pos,...shot.look,shot.roll,shot.fov,shot.mask,...s.pivot.matrixWorld.elements];
  if(reverse)assert.deepEqual(sample,frames.get(t));
  else frames.set(t,sample);
  for(const [a,b] of s.hinges){
   a.getWorldPosition(fixed);b.getWorldPosition(moving);
   close(fixed.x,DOOR_HINGE_X);close(fixed.z,DOOR_HINGE_Z);close(fixed.distanceTo(moving),0)
  }
  s.pivot.worldToLocal(local.set(x,y,z));
  const st=clearance(state.fixed,x,z),wd=clearance(s.wood,local.x,local.z),br=clearance(s.brass,local.x,local.z);
  // At peak speed even a point .87 m from the pin and a walking
  // camera close by <10 mm within half a sample. Keep a 12 mm guard.
  for(const r of [st,wd,br])if(r.d<R+.012)assert.fail('body clearance '+[t,x,y,z,r.name,r.d]);
  const best=min.fixed??Infinity;
  if(st.d-R<best||(st.d-R===best&&t<nearestT)){nearest=st.name;nearestT=t}
  note('fixed',st.d-R);note('wood',wd.d-R);note('brass',br.d-R);
  if(door>0&&door<1){
   note('swing',Math.min(wd.d,br.d)-R);
   note('lever',clearance(s.lever,local.x,local.z).d-R);
   note('knob',clearance(s.knob,local.x,local.z).d-R)
  }
  if(Math.abs(x-seam)<.04)note('jamb',st.d-R);
  if(x<seam)for(const [i,chair] of state.seats.entries()){
   assert.ok(chair.length>0);
   note('chair'+i,clearance(chair,x,z,1.2).d-R)
  }
 }
 assert.ok(firstSweep>THRESHOLD+DOOR_TIME+.15&&firstSweep<firstInside);
 assert.ok(firstInside>10&&firstInside<10.3);
 assert.ok(nearest.startsWith('hero_box_')&&min.fixed>.05,nearest);
 assert.ok(min.jamb>.19&&min.swing>.20&&min.chair0>0&&min.chair1>0);
 return {...min,maxHeight,firstSweep,firstInside,nearest,nearestT}
}

function landmarks(s:Setup,stable:boolean){
 const eye=new Lens(),solids:T.Mesh[]=[];
 s.root.traverseVisible(o=>{if(o instanceof T.Mesh)solids.push(o)});
 function see(t:number,target:XYZ,name:string){
  const {shot,door}=visitPose(t,stable);
  s.door(door);
  for(const [w,h] of [[1280,720],[390,844],[320,568]]){
   eye.set(shot,w,h);
   const p=eye.project(target);
   assert.ok(p.on&&p.x>.08&&p.x<.92&&p.y>.1&&p.y<.92);
   const ray=new T.Raycaster();
   ray.setFromCamera(new T.Vector2(p.x*2-1,1-p.y*2),eye.camera);
   const first=ray.intersectObjects(solids,false)[0];
   assert.equal(first?.object.name,name);
   if(t===THRESHOLD)close(first.point.distanceTo(v(...target)),0,.0001)
  }
 }
 see(THRESHOLD,[9.5025,4.10,4.957],'hero_door_leaf_brass');
 see(10.14,SITE.notch,'hero_notch');
 see(10.8,SITE.notch,'hero_notch');
 const {shot}=visitPose(END_VISION,stable);
 close(shot.pos[0],7.564);close(shot.pos[2],Z+.014);
 assert.ok(shot.pos[0]>SITE.notch[0]+R&&shot.pos[0]<SITE.notch[0]+.4);
 eye.set(shot,1280,720);
 const lamp=eye.project(SITE.lamp);
 assert.ok(lamp.on&&Math.abs(lamp.x-.5)<.02&&Math.abs(lamp.y-.5)<.06)
}

for(const q of ['low','high'] as const){
 test(q+' vision: floor, swinging leaf, both hinges, lever, passage, box and rail in both directions',()=>{
  const s=setup(q);
  try{
   for(const stable of [false,true]){
    const frames=new Map<number,number[]>(),forward=trace(s,stable,false,frames);
    assert.deepEqual(trace(s,stable,true,frames),forward);
    landmarks(s,stable);
    if(process.env.VISION_METRICS)console.log(JSON.stringify({q,stable,frames:frames.size,...forward}))
   }
  }finally{s.dispose()}
 })
}
