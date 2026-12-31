import test from 'node:test';
import assert from 'node:assert/strict';
import {Mesh,ShaderMaterial,type Object3D,type Vector4,type Material} from 'three';
import {Cast} from '../../src/director/actors';
import {Lens,returnToRail,storyCamera} from '../../src/director/camera';
import {BLOWS} from '../../src/director/score';
import {createGripContact} from '../../src/gripContact';
import {createHeirloom} from '../../src/heirloom';
import {createLastTicket} from '../../src/lastTicket';
import {surfaces} from '../../tools/lastTicket/surface';
import {shape} from '../../tools/lastTicket/shape';
import type {Quality} from '../../src/contracts';

// One of each per Cast, in the same order used by Stage.
function fixture(q:Quality){
  const c=new Cast(q),lens=new Lens();
  const finish=createHeirloom(c.group,q),seated=createGripContact(c.group,q);
  const hand=c.hands[0].root,phone=hand.getObjectByName('prop_phone')!;
  const screen=phone.getObjectByName('phone_screen') as Mesh;
  const body=phone.getObjectByName('phone_body') as Mesh;
  function pose(t:number,present=true){
    lens.set(present?returnToRail(t):storyCamera(t),1280,720);
    c.apply(lens.camera,t,present?'present':'past');
    seated.apply(t);finish.apply(t);c.group.updateMatrixWorld(true);
  }
  return {c,hand,phone,screen,body,pose,close(){seated.dispose();finish.dispose();c.dispose()}};
}
function snapshot(root:Object3D){
  const out:unknown[]=[];
  root.traverse(o=>{
    out.push([o.name,o.visible,o.matrixWorld.toArray()]);
    if(o instanceof Mesh){
      const g=o.geometry;
      out.push([o.material.name,g.index?.array.slice(),
        ...Object.keys(g.attributes).map(k=>g.getAttribute(k).array.slice())]);
    }
  });
  return out;
}
function identity(m:Mesh){return [m.geometry.uuid,(m.material as Material).uuid]}

for(const q of ['high','low'] as const){
  test(q+' | five real pads, nails, buttons, no flips and no wrist shift',()=>{
    const f=fixture(q),unit=createLastTicket(f.c.group,q),test=shape(f.c);
    const guards=['performer_wrist','performer_sleeve_modern','performer_forearm','prop_phone','contact_phone_grip'];
    const transforms=()=>guards.map(n=>f.hand.getObjectByName(n)!.matrixWorld.toArray());
    const nails=test.models.filter(o=>o.name.startsWith('nail_')&&o.name!=='nail_thumb');
    for(const t of [0,.38,.76,.875,.885,1.10,1.235,1.245,1.5,1.92999]){
      f.pose(t);
      const old=transforms(),plates=nails.map(snapshot);
      test.capture();unit.apply(t,true);f.c.group.updateMatrixWorld(true);test.check(t);
      assert.deepEqual(transforms(),old);
      assert.deepEqual(nails.map(snapshot),plates);
      const s=surfaces(f.c);
      assert.equal(Object.keys(s).length,11);
      for(const [name,row] of Object.entries(s)){
        const d=Math.min(row.side,row.glass);
        assert(d>=-.001&&row.buttonBound>.25);
        if(name.startsWith('finger_'))assert(d<.05);
      }
      assert(s.finger_thumb_skin.glass<.05);
    }
    assert.equal(test.stat.reversed,0);
    assert(test.stat.maxNormalError<1e-5&&test.stat.maxExtraSeam<1e-5);
    unit.dispose();f.close();
  });
  test(q+' | fade, shadow, reverse, repeated apply, late attach',()=>{
    const f=fixture(q),unit=createLastTicket(f.c.group,q);
    const sample=(t:number)=>{
      f.pose(t);unit.apply(t,true);
      assert(f.screen.material instanceof ShaderMaterial);
      const u=f.screen.material.uniforms;
      return {hand:snapshot(f.hand),light:u.power.value,lag:u.afterglow.value,
        shadow:u.pads.value.map((p:Vector4)=>p.toArray())};
    };
    const ts=[0,.38,.58,.65,.76,1.1,1.57,1.92],ref=ts.map(sample);
    assert.equal(ref[0].light,1);assert(ref[1].light>.6&&ref[2].light>0);
    assert(ref.slice(3).every(s=>s.light===0));
    assert(ref[5].lag>0);
    assert.notDeepEqual(ref[0].shadow[4],ref[1].shadow[4]);
    assert.notDeepEqual(ref[0].shadow[4],ref[6].shadow[4]);
    for(const i of [7,6,5,4,3,2,1,0,1,5,3,2,1,7]){
      assert.deepEqual(sample(ts[i]),ref[i]);
      unit.apply(ts[i],true);unit.apply(ts[i],true);
      assert.deepEqual(snapshot(f.hand),ref[i].hand);
    }
    unit.dispose();
    for(const i of [5,7,0]){
      f.pose(ts[i]);const late=createLastTicket(f.c.group,q);
      late.apply(ts[i],true);assert.deepEqual(snapshot(f.hand),ref[i].hand);
      late.dispose();
    }
    f.close();
  });
  test(q+' | original buffers at cut, rail, G15/G16 exchange and blows',()=>{
    const f=fixture(q),unit=createLastTicket(f.c.group,q);
    const base=identity(f.screen);
    for(const t of [1.93,2.4,3.82,4.2,0,...BLOWS,59.343,59.5,60.4]){
      const present=t>=1.93&&t<4.45;
      f.pose(.76);unit.apply(.76,true);
      f.pose(t,present);unit.apply(t,present);
      const after=snapshot(f.c.group);
      assert.deepEqual(identity(f.screen),base);
      f.pose(t,present);assert.deepEqual(snapshot(f.c.group),after);
    }
    unit.dispose();f.close();
  });
  test(q+' | owned resources disposed once, no allocation when hidden, restoration',()=>{
    const f=fixture(q);
    f.pose(.38);
    const base=snapshot(f.c.group),id=[identity(f.screen),identity(f.body)];
    const original=[f.screen.material as Material,f.screen.geometry,f.body.material as Material,f.body.geometry];
    let lost=0;
    for(const item of original)item.addEventListener('dispose',()=>lost++);
    for(let i=0;i<2;i++){
      const unit=createLastTicket(f.c.group,q);
      f.hand.visible=false;unit.apply(.38,true);f.hand.visible=true;
      unit.apply(.38,false);
      assert.deepEqual(snapshot(f.c.group),base);
      unit.apply(.38,true);
      assert.equal(f.phone.children.filter(o=>o instanceof Mesh).length,2);
      const own=[f.screen.material as Material,f.screen.geometry,f.body.material as Material,f.body.geometry];
      const calls=own.map(()=>0);
      own.forEach((o,j)=>o.addEventListener('dispose',()=>calls[j]++));
      unit.dispose();unit.dispose();unit.apply(.38,true);
      assert.equal(lost,0);assert(calls.every(n=>n===1));
      assert.deepEqual([identity(f.screen),identity(f.body)],id);
      assert.deepEqual(snapshot(f.c.group),base);
    }
    f.close();
  });
}
