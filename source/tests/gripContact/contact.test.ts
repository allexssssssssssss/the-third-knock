import test from 'node:test';
import assert from 'node:assert/strict';
import {Mesh,Vector3,type DataTexture,type MeshStandardMaterial,type WebGLRenderer} from 'three';
import {Cast} from '../../src/director/actors';
import {Lens,storyCamera} from '../../src/director/camera';
import {BLOWS} from '../../src/director/score';
import {createGripContact} from '../../src/gripContact';
import {createHeirloom} from '../../src/heirloom';
import {gauge} from '../../tools/gripContact/gauge';
import {shape} from '../../tools/gripContact/shape';
import {neighbours} from '../../tools/gripContact/near';

function apply(c:Cast,t:number){
  const lens=new Lens();
  lens.set(storyCamera(t),1280,720);
  c.apply(lens.camera,t,'past');
  c.group.updateMatrixWorld(true);
}
function meshes(c:Cast){
  const list:Mesh[]=[];
  c.group.traverse(o=>{if(o instanceof Mesh)list.push(o)});
  return list;
}
function state(list:Mesh[]){
  return list.map(m=>[m.geometry.getAttribute('position').array.slice(),m.geometry.getAttribute('normal').array.slice()]);
}
function pads(c:Cast){
  const m=(c.group.getObjectByName('heirloom_three_cuts') as Mesh).material as MeshStandardMaterial;
  const shader={uniforms:{},vertexShader:'',fragmentShader:''};
  m.onBeforeCompile(shader as Parameters<typeof m.onBeforeCompile>[0],{} as WebGLRenderer);
  return (shader.uniforms as {hPads:{value:DataTexture}}).hPads.value.image.data;
}

for(const q of ['high','low'] as const){
  test(q+' | closing before release, clearance on both hands and orientation',()=>{
    const c=new Cast(q),finish=createHeirloom(c.group,q),unit=createGripContact(c.group,q);
    const tool=gauge(c.group.getObjectByName('father_to_son')!),skin=shape(c),adjacent=neighbours(c);
    for(const t of [55.36,58.96,59.065,59.11,59.16,59.28,59.343,59.40,59.50,59.66,59.68,60,60.4,61.5,62.659]){
      apply(c,t);skin.capture();unit.apply(t);finish.apply(t);skin.check(t);tool.begin();
      const clear=skin.models.map(m=>tool.scan(m));
      assert(clear.every(s=>s.hard.gap>=-.35));
      assert(tool.outer()>0);
      if(t<59.343)continue;
      const hit=(side:number,id:string)=>clear[skin.models.indexOf(c.hands[side].root.getObjectByName('finger_'+id+'_skin') as Mesh)];
      assert(Math.abs(hit(0,'thumb').wood.gap)<=.4);
      assert(Math.abs(hit(0,'index').hard.gap)<=.35);
      assert(hit(0,'middle').soft.gap<=.2);
      if(t<=59.68)assert(hit(1,'middle').soft.gap<0);
      if(t>=60.4)assert(hit(1,'middle').soft.gap>5);
      assert(adjacent().every(v=>v>0));
    }
    assert.equal(skin.stat.reversed,0);
    assert(skin.stat.maxNormalError<.0001);
    assert(skin.stat.maxExtraSeam<.0001);
    unit.dispose();finish.dispose();c.dispose();
  });

  test(q+' | unchanged rig, father, inherited staff and all outside poses',()=>{
    const c=new Cast(q),finish=createHeirloom(c.group,q),unit=createGripContact(c.group,q);
    const list=meshes(c);
    const transforms=()=>{
      const values:number[][]=[];
      c.group.updateMatrixWorld(true);
      c.group.traverse(o=>values.push([...o.matrixWorld.elements,Number(o.visible)]));
      return values;
    };
    const allowed=['performer_palm','finger_thumb_skin','finger_index_skin','nail_index','nail_thumb']
      .map(n=>c.hands[0].root.getObjectByName(n)!);
    for(const t of [3.2,15.2,...BLOWS,53.4,55.36,58.4,59.15,59.343,59.5,60.4,62.65,62.66]){
      apply(c,t);
      const during=t>58.9&&t<62.66;
      const keep=during?list.filter(m=>!allowed.includes(m)):list;
      // At exit the suppressed performer may retain the last pose. Drain
      // any saved correction once before reading an inactive buffer.
      if(t===62.66)unit.apply(t);
      const base=state(keep),before=transforms();
      unit.apply(t);finish.apply(t);
      assert.deepEqual(transforms(),before);
      assert.deepEqual(state(keep),base);
    }
    unit.dispose();finish.dispose();c.dispose();
  });

  test(q+' | late attach, same pose, existing contact texture, removal and reuse',()=>{
    const c=new Cast(q),finish=createHeirloom(c.group,q);
    apply(c,59.5);finish.apply(59.5);
    const list=meshes(c),old=state(list),texture=pads(c);
    const original=texture.slice();
    const staff=c.group.getObjectByName('father_to_son')!;
    const world=staff.matrixWorld.clone();
    const identifiers=list.map(m=>[m.uuid,m.geometry.uuid,m.material]);
    for(let i=0;i<2;i++){
      const unit=createGripContact(c.group,q);
      unit.apply(59.5);finish.apply(59.5);
      const fitted=state(list),shadow=texture.slice();
      assert.notDeepEqual(shadow,original);
      for(let j=0;j<20;j++)unit.apply(59.5);
      finish.apply(59.5);c.group.updateMatrixWorld(true);
      assert.deepEqual(state(list),fitted);assert.deepEqual(texture,shadow);
      assert(staff.matrixWorld.equals(world));
      assert.deepEqual(meshes(c).map(m=>[m.uuid,m.geometry.uuid,m.material]),identifiers);
      unit.dispose();unit.dispose();unit.apply(59.5);finish.apply(59.5);
      assert.deepEqual(state(list),old);assert.deepEqual(texture,original);
    }
    finish.dispose();c.dispose();
  });

  test(q+' | reverse, arbitrary seek, hidden hand and all three blows',()=>{
    const c=new Cast(q),finish=createHeirloom(c.group,q),unit=createGripContact(c.group,q);
    const list=meshes(c);
    const shot=(t:number)=>{
      apply(c,t);unit.apply(t);finish.apply(t);
      return [state(list.filter(o=>/^finger_|^performer_palm|^nail_/.test(o.name))),pads(c).slice()];
    };
    const ts=[58.96,59.12,59.343,59.5,59.7,60.4,62.659];
    const ref=ts.map(shot);
    for(const i of [6,5,4,3,2,1,0,4,2,6,0,3,3,5,6,2])assert.deepEqual(shot(ts[i]),ref[i]);
    for(const t of [62.66,1.9,22.17,...BLOWS,53,55.36]){
      shot(59.5);
      apply(c,t);unit.apply(t);finish.apply(t);
      const got=state(list);
      apply(c,t);finish.apply(t);
      assert.deepEqual(got,state(list));assert.deepEqual(shot(59.5),ref[3]);
    }
    for(const t of BLOWS){
      apply(c,t);
      const dent=c.hands[0].root.getObjectByName('contact_baton_dent')!;
      const p=dent.getWorldPosition(new Vector3());
      unit.apply(t);finish.apply(t);
      assert(dent.getWorldPosition(new Vector3()).equals(p));
    }
    unit.dispose();finish.dispose();c.dispose();
  });
}
