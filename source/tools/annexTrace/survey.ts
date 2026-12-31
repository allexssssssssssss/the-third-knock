import {strict as assert} from 'node:assert';
import {Mesh, Raycaster, Vector2, Vector3} from 'three';
import {Walk,walkable} from '../../src/app/walk';
import {Lens} from '../../src/director/camera';
import {createAnnex} from '../../src/annex';
import {createLibraryRoom} from '../../src/libraryroom';
import {createStaircase} from '../../src/staircase';
import {positionTrace,readTrace,traces,type Trace} from '../../src/annexTrace';
import {galleryAt} from '../../src/sim/galleries';
import {simulate} from '../../src/sim';
import {NIGHT,LAST_TICK,FPS,type Run,type Quality} from '../../src/contracts';

type Room=Trace['room'];
type Stop=readonly [number,number];
const stops:Record<Room,Stop[]>={
  foyer:[[-9.4,.44]],
  dance:[[2.48,-1.52]],
  vestibule:[[0,-.3]],
  // The long route proves both flights and the bend can be traversed without a cut.
  staircase:[[-1.68,-4.26],[1.68,-4.26],[1.68,3.74]],
  library:[[-1.72,-.45]]
};

export function walkToTrace(t:Trace,rate:number,short=false){
  const w=new Walk(t.room,true,LAST_TICK);
  if(short&&t.room==='staircase')assert.ok(w.visit('staircase/upper'));
  const route=short?stops[t.room].slice(-1):stops[t.room];
  const start=[w.x,w.z];
  let steps=0,metres=0;
  const advance=()=>{
    const x=w.x,z=w.z;
    w.advance(1/rate);
    assert.ok(walkable(t.room,w.x,w.z),t.id+' out of bounds');
    steps++;
    metres+=Math.hypot(w.x-x,w.z-z);
  };
  for(const [x,z] of route){
    const goal=Math.atan2(x-w.x,w.z-z);
    w.look(goal-w.yaw,-w.pitch);
    w.key('KeyW',true);
    // Brake roughly one decay length before the stop. No pose writes.
    const remaining=()=>(x-w.x)*Math.sin(goal)-(z-w.z)*Math.cos(goal);
    while(remaining()>1.63/18+.76/rate&&steps<40*rate)advance();
    w.key('KeyW',false);
    for(let i=0;i<rate;i++)advance();
    assert.ok(Math.hypot(w.x-x,w.z-z)<.055,t.id+' route blocked at '+[w.x,w.z]);
  }
  assert.equal(w.tick,LAST_TICK);
  return {w,start,steps,metres};
}

export function sight(w:Walk,t:Trace,run:Run){
  const a=positionTrace(t,run);
  const x=a.x-w.x,z=a.z-w.z,d=Math.hypot(x,z);
  assert.ok(d<t.radius,t.id+' outside reach');
  w.look(Math.atan2(x,-z)-w.yaw,-w.pitch);
  const baseline=w.shot;
  const grade=Math.asin(baseline.look[1]-baseline.pos[1]);
  const pitch=Math.atan2(a.y-baseline.pos[1],d);
  w.look(0,pitch-grade);
  const pose=w.shot,lens=new Lens();
  for(const [width,height] of [[1280,720],[390,844]]){
    lens.set(pose,width,height);
    const uv=lens.project([a.x,a.y,a.z]);
    assert.ok(uv.on&&Math.hypot(uv.x-.5,uv.y-.5)<1e-6,t.id+' cannot aim');
  }
  return {pose,d,yaw:w.yaw,pitch:w.pitch,opticalPitch:pitch,anchor:[a.x,a.y,a.z]};
}

function scene(room:Room,q:Quality){
  if(room==='library'){
    const m=createLibraryRoom(q);
    return {root:m.root,dispose:m.dispose,finish:()=>m.apply(1,LAST_TICK/FPS)};
  }
  if(room==='staircase'){
    const m=createStaircase(q);
    // Only the lighting and post shader change here. The mesh remains fixed.
    return {root:m.root,dispose:m.dispose,finish:()=>{}};
  }
  const m=createAnnex(room,q);
  return {root:m.root,dispose:m.dispose,finish(run:Run){
    const {soot,collapse}=galleryAt(run,room,LAST_TICK);
    m.apply({time:LAST_TICK/FPS,day:1,soot,collapse,smoke:0,glow:0,heat:0,lampPower:0,
      door:(room==='dance'?.33:.82)-.26*collapse+.13});
  }};
}

const expected:Record<Room,readonly string[]>={
  foyer:['slab_0'],dance:['lost_silver_0','silver'],vestibule:['joinery'],
  staircase:['profiles'],library:['lib_book_bindings']
};

export function survey(){
  const runs=[simulate(NIGHT),simulate({...NIGHT,work:'hire',fabric:'treated'})];
  const results=[];
  for(const q of ['low','high'] as const)for(const trace of traces){
    const m=scene(trace.room,q);
    try {
      const {w,start,metres}=walkToTrace(trace,60);
      let first='';
      for(const [turn,run] of [runs[0],runs[1],runs[0]].entries()){
        m.finish(run);
        m.root.updateMatrixWorld(true);
        const meshes:Mesh[]=[];
        m.root.traverseVisible(o=>{if(o instanceof Mesh)meshes.push(o)});
        const {pose,d,yaw,pitch,opticalPitch,anchor}=sight(w,trace,run);
        const point=new Vector3(...anchor);
        const lens=new Lens(),ray=new Raycaster();
        const sizes=[];
        for(const [width,height] of [[1280,720],[390,844]]){
          lens.set(pose,width,height);
          ray.setFromCamera(new Vector2(0,0),lens.camera);
          const hit=ray.intersectObjects(meshes,false)[0];
          assert.ok(hit,trace.id+' empty ray');
          const error=point.distanceTo(hit.point),mesh=hit.object.name;
          assert.equal(mesh,expected[trace.room][trace.room==='dance'&&turn===1?1:0],
            trace.id+' occluded by '+mesh);
          assert.ok(error<.002,trace.id+' detached by '+error+' m');
          sizes.push({width,height,mesh,errorMM:1000*error});
        }
        const record={q,id:trace.id,cost:run.estimate.cost,start,metres,eye:pose.pos,yaw,pitch,
          opticalPitch,anchor,distanceXZ:d,radius:trace.radius,sizes,
          ru:readTrace(trace.id,run,'ru'),en:readTrace(trace.id,run,'en')};
        if(turn===0)first=JSON.stringify(record);
        if(turn===2)assert.equal(JSON.stringify(record),first);
        else results.push(record);
      }
    }finally{m.dispose()}
  }
  return results;
}
