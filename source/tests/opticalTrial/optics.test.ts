import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Group,Vector3} from 'three';
import {SITE} from '../../src/contracts';
import {Lens,storyCamera} from '../../src/director/camera';
import {createOpticalTrial} from '../../src/opticalTrial';

// A read-only adapter for the current host contract. The only text replaced
// is the composition in the existing pass. The gas path remains the original.
const file=readFileSync(new URL('../../src/director/stage.ts',import.meta.url),'utf8');
const start=file.indexOf('const fragment='),end=file.indexOf('export class Stage',start);
const raw=file.slice(start,end);

test('the trial patches one known resolve and leaves the atmospheric call in place',()=>{
 const f=createOpticalTrial(raw,'low').fragmentShader;
 assert.equal(f.split('void main(){').length,2);
 assert.equal(f.split('c=alongRay(c);').length,2);
 assert.equal(f.split('b+=lampPair').length,2);
 assert.equal(f.split('uniform sampler2D').length,raw.split('uniform sampler2D').length);
 assert.ok(f.includes('splitX>=0.||timeWipe>0.'));
 assert.ok(f.includes('smokeA.x>0.||skyBreach.x>0.'));
 assert.throws(()=>createOpticalTrial(f,'high'));
 assert.throws(()=>createOpticalTrial(raw.replace('c+=b*bloom','c+=b*glow'),'high'));
});

for(const q of ['low','high'] as const)test(q+' | absolute camera and lamp state, no mesh edits or previous colour',()=>{
 const lens=new Lens(),parent=new Group(),body=new Group();
 parent.add(body);body.position.set(SITE.lamp[0],SITE.lampBottom,SITE.lamp[2]);
 body.updateMatrixWorld(true);
 const trial=createOpticalTrial(raw,q),{lampClip,lampOrigin}=trial.uniforms;
 const clip=lampClip.value,origin=lampOrigin.value;
 const firstWorld=body.matrixWorld.clone();
 const frame=(t:number,enabled=true,w=1280,h=720)=>{
  lens.set(storyCamera(t),w,h);body.updateMatrixWorld(true);
  const c=lens.camera.matrixWorld.clone(),b=body.matrixWorld.clone();
  trial.prepare(body,lens.camera,enabled);
  assert.deepEqual(lens.camera.matrixWorld,c);assert.deepEqual(body.matrixWorld,b);
  assert.equal(clip,lampClip.value);assert.equal(origin,lampOrigin.value);
  return [...clip,...origin];
 };
 const first=frame(80.8);
 assert.ok(origin[3]>0);
 assert.ok(clip[2]-clip[0]<.6);
 for(const [w,h] of [[1280,720],[390,844],[1024,768]]){
  for(const time of [79.65,80.8,82.2,85]){
   frame(time,true,w,h);
   for(const [radius,height] of [[.72,.62],[1.88,1.24],[2.25,1.46],[1.46,1.82],[.56,2.88]]){
    for(let i=0;i<32;i++){
     const a=i/16*Math.PI;
     const pt=new Vector3(radius*Math.sin(a),height,radius*Math.cos(a)).applyMatrix4(body.matrixWorld).project(lens.camera);
     if(Math.abs(pt.x)>1||Math.abs(pt.y)>1)continue;
     const u=(pt.x+1)/2,v=(pt.y+1)/2;
     assert.ok(clip[0]<=u&&clip[1]<=v&&u<=clip[2]&&v<=clip[3]);
    }
   }
  }
 }
 parent.visible=false;frame(80.8);assert.equal(origin[3],0);
 parent.visible=true;body.position.y-=1;frame(80.8);assert.equal(origin[3],0);
 body.position.y=SITE.lampBottom;frame(80.8,false);assert.equal(origin[3],0);
 assert.deepEqual(frame(80.8),first);
 assert.deepEqual(body.matrixWorld,firstWorld);
 const other=createOpticalTrial(raw,q);other.prepare(body,lens.camera,false);
 assert.notEqual(other.uniforms.lampOrigin.value,lampOrigin.value);
 assert.ok(origin[3]>0);
});
