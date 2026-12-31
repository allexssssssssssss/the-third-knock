import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Vector4,WebGLRenderTarget} from 'three';
import {FPS,NIGHT,SITE} from '../../src/contracts';
import {angles,Lens} from '../../src/director/camera';
import {boxSight} from '../../src/director/raySpacing';
import {Transport,depthMap} from '../../src/director/transport';
import {simulate} from '../../src/sim';
import {instrument} from '../../src/engineering/instrument';

test('Near smoke sampling fades with the eye, including free views from the box',()=>{
 const center=new Vector3(...SITE.boxProbe),out=new Vector4();
 const lens=new Lens();
 for(const [name,shot] of Object.entries(angles)){
  lens.set(shot,720,405);
  const a=boxSight(out,lens.camera.position);
  assert.equal(a,out);
  assert.ok(new Vector3(a.x,a.y,a.z).add(lens.camera.position).distanceTo(center)<1e-12);
  assert.equal(a.w,name==='box'?1:0,name)
 }
 const axis=new Vector3(.73,-.37,.49).normalize();
 let prev=1;
 for(let i=0;i<420;i++){
  const p=center.clone().addScaledVector(axis,i*.01);
  const w=boxSight(out,p).w;
  assert.ok(w<=prev&&w>=0&&prev-w<.013);
  if(i<180)assert.equal(w,1);
  if(i>310)assert.equal(w,0);
  prev=w
 }
});

test('Comparison slots share a lens and preserve separate density fields through A–B–A',()=>{
 const lens=new Lens(),transport=new Transport(),u=transport.uniforms,focus=u.boxSight.value;
 const a=new WebGLRenderTarget(4,4,{depthTexture:depthMap()}),b=new WebGLRenderTarget(4,4,{depthTexture:depthMap()});
 const left=simulate(NIGHT),right=simulate({...NIGHT,work:'hire'});
 function sample(tick:number,view:'box'|'doors',high:boolean,swap=false){
  const [l,r]=swap?[right,left]:[left,right];
  const af=l.at(tick),bf=r.at(tick),ta=tick/FPS;
  lens.set(angles[view],720,405);
  transport.set(lens.camera,{frame:af,run:l,scale:1,phase:ta},{frame:bf,run:r,scale:1,phase:ta},a,b,high);
  assert.equal(u.boxSight.value,focus);
  assert.equal(focus.w,view==='box'?1:0);
  assert.equal(u.distanceA.value,a.depthTexture);
  assert.equal(u.distanceB.value,b.depthTexture);
  assert.equal(u.gasSteps.value,high?12:6);
  assert.deepEqual(u.probeSignal.value.toArray(),[instrument(l,tick).box,instrument(r,tick).box]);
  assert.equal(u.smokeA.value.z,instrument(l,tick).fire);
  assert.equal(u.smokeB.value.z,instrument(r,tick).fire);
  return [u.gasA.value.image.data.slice(),u.gasB.value.image.data.slice()]
 }
 try{
  const original=sample(1653,'box',false);
  assert.notDeepEqual(original[0],original[1]);
  assert.deepEqual(sample(1653,'doors',true),original);
  assert.deepEqual(sample(1653,'box',true,true),[original[1],original[0]]);
  sample(1220,'box',false);
  assert.deepEqual(sample(1653,'box',false),original)
 }finally{a.dispose();b.dispose();transport.dispose()}
});
