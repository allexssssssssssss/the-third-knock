import assert from 'node:assert/strict';
import {test} from 'node:test';
import {BoxDoor,boxBounds,boxEntries,inBoxWalk} from '../../src/app/boxDoor';
import {SITE} from '../../src/contracts';
import {Lens} from '../../src/director/camera';
import {EYE_Y,clearDoorSwing,canWalkPassage,corridorStarts} from '../../src/boxpassage/collision';
import {cadences,routes,traceDoor} from '../../tools/box-door-path';

test('Box visits start at the rail, along the corridor, at the lamp and opposite a shut door',()=>{
  const door=new BoxDoor(),[left,near,right,far]=boxBounds;
  assert.deepEqual(boxEntries.map(e=>e.id),['rail','passage','lamp','threshold']);
  assert.deepEqual(boxEntries[1],corridorStarts[0]);
  for(const e of boxEntries){
    door.reset(e.id);
    assert.equal(door.value,e.id==='rail'?1:0);
    assert.equal(door.open,e.id==='rail');assert.equal(door.moving,false);
    assert.ok(e.x>=left&&e.x<=right&&e.z>=near&&e.z<=far);
    assert.ok(door.allows(e.x,e.z));
    assert.equal(door.advance(1/60,e.x,e.z),e.id==='threshold');
    assert.equal(door.moving,e.id==='threshold');
  }
  const entry=boxEntries[3];
  assert.ok(entry.x>=10.7);assert.equal(entry.z,5.25);
  assert.equal(entry.yaw,-Math.PI/2);
  door.reset('threshold');
  for(let i=0;i<100;i++)door.advance(.016,entry.x,entry.z);
  assert.ok(door.open&&!door.moving);
  assert.ok(!door.advance(.5,entry.x,entry.z));
});

test('Rail view frames both the gouge and the stage at default Walk zoom',()=>{
  const lens=new Lens(),{x,z,yaw,pitch=0}=boxEntries[0],d=Math.cos(pitch);
  assert.ok(inBoxWalk(x,z)&&Math.hypot(x-SITE.notch[0],z-SITE.notch[2])<.8);
  for(const [w,h] of [[1600,900],[390,844],[900,900]]){
    lens.set({pos:[x,EYE_Y,z],look:[x+Math.sin(yaw)*d,EYE_Y+Math.sin(pitch),z-Math.cos(yaw)*d],fov:69,roll:0,mask:0},w,h);
    const mark=lens.project(SITE.notch),stage=lens.project([0,1.6,0]);
    assert.ok(mark.on&&stage.on);
    assert.ok(mark.x>.14&&mark.x<.42&&mark.y>.68&&mark.y<.86);
    assert.ok(stage.x>.5&&stage.x<.75&&stage.y>.42&&stage.y<.54);
  }
});

test('The lamp viewpoint shows both flame tips at the closest wall light',()=>{
  const lens=new Lens(),{x,z,yaw,pitch=0}=boxEntries[2],d=Math.cos(pitch);
  for(const [w,h] of [[1600,900],[390,844],[320,680]]){
    lens.set({pos:[x,EYE_Y,z],look:[x+Math.sin(yaw)*d,EYE_Y+Math.sin(pitch),z-Math.cos(yaw)*d],fov:69,roll:0,mask:0},w,h);
    for(const tip of [8.315,8.585]){
      const p=lens.project([11.88,4.98,tip]);assert.ok(p.on&&p.x>.2&&p.x<.91&&p.y>.24&&p.y<.55)
    }
  }
});

test('Door requires a clear swing, releases on departure and reverses without jumping',()=>{
  const door=new BoxDoor();door.reset('threshold');
  assert.ok(!door.allows(9.35,5.25)&&!door.allows(10.12,5.25));
  assert.equal(door.advance(.5,10.12,5.25),false);
  assert.ok(door.advance(.6,10.82,5.25)&&door.moving&&!door.open);
  assert.ok(!door.allows(10.12,5.25)&&!door.allows(7.50,5.25));
  const v=door.value;
  assert.ok(door.advance(.05,11.39,5.25)&&door.value>v);
  door.advance(1,11.39,5.25);assert.ok(door.open);
  assert.ok(door.allows(9.35,5.25)&&door.allows(7.50,5.25));
  assert.ok(!door.advance(2,7.80,6.25));
  assert.ok(!door.advance(2,10.75,6.66));
  assert.ok(door.advance(.6,10.75,7.52)&&door.moving);
  const before=door.value;
  door.advance(1/60,10.82,5.25);assert.ok(Math.abs(before-door.value)<.022);
  door.advance(1.35,10.82,5.25);assert.ok(door.open);
  door.advance(2,10.9,7.51);assert.equal(door.value,0);
  assert.equal(door.advance(1,11.38,5.25),false);
  for(const v of [0,-1,Infinity,NaN])assert.equal(door.advance(v,10.82,5.25),false);
  assert.equal(door.advance(.01,NaN,5.25),false);
  assert.ok(!inBoxWalk(NaN,5)&&!inBoxWalk(8,Infinity)&&!inBoxWalk(8,5,NaN));
});

test('Normal and intermittent frames agree on the opening curve',()=>{
  const at=(steps:number[])=>{
    const door=new BoxDoor();door.reset('threshold');
    for(const dt of steps)door.advance(dt,10.82,5.25);
    return door.value;
  };
  for(const fps of [6,12,20,30,60,120]){
    const fine=at(Array(fps).fill(1/fps));
    assert.ok(Math.abs(fine-at([1]))<1e-12);
    assert.ok(Math.abs(fine-at([.17,.02,.3,.01,.5]))<1e-12);
  }
});

test('Casing, inclined panels, lamp arms, the swing and the open observation pose all agree',()=>{
  for(const [x,z] of [[9.5,5.0],[9.5,5.5],[9.60,4.8],[11.87,5.4],[9.82,15.72],[8.52,4.35],[8.58,6.32]])
    assert.equal(inBoxWalk(x,z),false,[x,z].join('/'));
  for(const z of [5.02,5.25,5.48]){
    assert.ok(inBoxWalk(9.35,z)&&inBoxWalk(9.351,z));
    assert.equal(inBoxWalk(9.35,z,0),false);
  }
  for(let i=750;i<=1080;i++)assert.ok(inBoxWalk(i/100,5.25));
  for(let i=930;i<=1075;i+=2)for(let j=450;j<=685;j+=2){
    const x=i/100,z=j/100;
    if(inBoxWalk(x,z,.5)){
      assert.ok(clearDoorSwing(x,z)&&inBoxWalk(x,z,1));
      for(const t of [0,.25,.50,.75,1])assert.ok(canWalkPassage(x,z,t));
    }
  }
});

test('Walk can approach, cross and retreat at a sprint, diagonally and on a long frame',()=>{
  for(const route of routes)for(const hz of cadences)for(const speed of [1.63,2.76]){
    const trip=traceDoor(route,hz,speed);
    assert.ok(trip.maxStep<=.0420001&&trip.firstOpen>0&&trip.firstOpen<trip.railTime);
    assert.ok(trip.minX>=7.5&&trip.minX<=7.545);
  }
});

test('A single walkable region joins all starts and stays connected when the swing is reserved',()=>{
  const [x0,z0,x1,z1]=boxBounds,step=.04;
  const w=Math.ceil((x1-x0)/step)+3,h=Math.ceil((z1-z0)/step)+3;
  for(const value of [0,.4,1]){
    const cells=new Uint8Array(w*h);
    for(let i=1;i<w-1;i++)for(let j=1;j<h-1;j++)
      if(inBoxWalk(x0+(i-1)*step,z0+(j-1)*step,value))cells[j*w+i]=1;
    const index=(x:number,z:number)=>(Math.round((z-z0)/step)+1)*w+Math.round((x-x0)/step)+1;
    const queue=[index(10.82,5.25)];assert.equal(cells[queue[0]],1);
    cells[queue[0]]=2;
    for(let i=0;i<queue.length;i++)for(const dir of [-1,1,-w,w]){
      const k=queue[i]+dir;
      if(cells[k]===1){cells[k]=2;queue.push(k);}
    }
    assert.ok(!cells.includes(1));
    for(const entry of boxEntries)
      assert.equal(cells[index(entry.x,entry.z)],entry.id==='rail'&&value!==1?0:2);
  }
});
