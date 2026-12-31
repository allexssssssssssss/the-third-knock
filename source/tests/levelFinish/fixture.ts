import * as T from 'three';
import {createBackstage} from '../../src/backstage';
import {createBenchSupport} from '../../src/benchSupport';
import {createBenchTools} from '../../src/benchTools';
import {createBenchLevel} from '../../src/benchLevel';
import {createLevelFinish} from '../../src/levelFinish';
import {benchLens} from '../../src/traceCloseup';
import {benchStand,benchSight} from '../../src/app/inspection';
import {eyeY} from '../../src/director/walkFloor';
import {Lens} from '../../src/director/camera';
import {type Quality,type View} from '../../src/contracts';

export const eye=new T.Vector3(benchStand.x,eyeY('backstage',benchStand.x,benchStand.z),benchStand.z);
export function camera(w:number,h:number){
 const lens=new Lens();
 const shot=benchLens({pos:[eye.x,eye.y,eye.z],look:[benchSight.x,benchSight.y,benchSight.z],fov:69,roll:0,mask:0},1,w/h,h);
 lens.set(shot,w,h);
 return lens.camera
}
export function fixture(q:Quality){
 const stage=createBackstage(q),root=stage.root;
 const support=createBenchSupport(root,q),tools=createBenchTools(root,q);
 const level=createBenchLevel(root,q);
 const parts=['level_stock','level_thread','level_bob'].map(s=>level.root.getObjectByName(s) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>);
 const original=parts.map(m=>m.material);
 const finish=createLevelFinish(level.root,q);
 const pose=(f:number,amount=1)=>{
  const v:View={era:f?'ruin':'opera',age:.9,build:1,time:0,device:null,
   fall:{stage:f,hall:0,lamp:0,roof:0},soot:{hall:0,stage:f,roof:0}};
  // During the intermediate states, keep the exact fall fraction.
  stage.apply(f<1?{...v,era:'opera'}:v,1);
  support.update(f);tools.update(f);level.update(amount);root.updateMatrixWorld(true);
  return v
 };
 return {root,level,finish,parts,original,pose,dispose(){
  finish.dispose();level.dispose();tools.dispose();support.dispose();stage.dispose()
 }}
}
export function shader(m:T.MeshStandardMaterial){
 type Hook=Parameters<typeof m.onBeforeCompile>;
 const s={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader} as Hook[0];
 m.onBeforeCompile(s,undefined as unknown as Hook[1]);return s
}
