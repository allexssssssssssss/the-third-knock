import {DataTexture,type BufferGeometry,type Group,type Mesh,type MeshStandardMaterial} from 'three';
import type {Quality,View} from '../contracts';
import {ease} from '../director/math';
import {makeThread} from './thread';
import {level,peg,strike,tack} from './motion';

type Surface=Mesh<BufferGeometry,MeshStandardMaterial>;

/** Leave the initial gauge ticks, the dry arris and the return around the
 * corner alone. Only the length between the two tacks receives pigment.
 * The sample comes from the same woven alpha field as the finished rule. */
function unstruck(mark:Surface){
 const src=mark.material.map!;
 const {width:w,height:h,data}=src.image as {width:number,height:number,data:Uint8Array};
 const pre=data.slice();
 const p=mark.geometry.getAttribute('position'),uv=mark.geometry.getAttribute('uv');
 const scale=(p.getZ(1)-p.getZ(0))/(uv.getX(1)-uv.getX(0));
 for(let j=0;j<w;j++){
  const u=p.getZ(0)+((j+.5)/w-uv.getX(0))*scale-peg;
  const transfer=ease(.006,.013,u)*(1-ease(tack-peg-.003,tack-peg+.004,u));
  if(!transfer)continue;
  if(u>.062&&transfer===1){
   for(let k=4*j+3;k<pre.length;k+=4*w)pre[k]=0;
   continue
  }
  for(let i=0;i<h;i++){
   const y=((i+.5)/h-.5)*.256;
   const tick=1-ease(.003,.006,Math.abs(u-.027+.22*y));
   const k=4*(i*w+j)+3;
   pre[k]=Math.round(pre[k]*(1-transfer*(1-tick)))
  }
 }
 const tex=new DataTexture(pre,w,h);
 tex.colorSpace=src.colorSpace;tex.generateMipmaps=src.generateMipmaps;
 tex.minFilter=src.minFilter;tex.magFilter=src.magFilter;
 tex.anisotropy=src.anisotropy;tex.needsUpdate=true;
 return tex
}

/** Called after theatre.apply and Air.apply. No dependence on previous
 * direction of travel or presentation rate, including in the quick cut. */
export function createChalkStrike(theatre:Group,air:Group,q:Quality){
 const mark=theatre.getObjectByName('chalk_mark') as Surface;
 const span=air.getObjectByName('carpenter.line') as Surface;
 const p=span.geometry.getAttribute('position');
 // Locate a ring by its physical position, not the tessellation level.
 let a=0;
 while(a+1<p.count&&p.getX(a)<6.08)a++;
 const x=p.getX(a);
 let b=a+1;
 while(b<p.count&&p.getX(b)===x)b++;
 const original=mark.material;
 const previous=original.clone();
 previous.map=unstruck(mark);
 const thread=makeThread(x,q==='high');
 const mesh=thread.body;
 span.parent!.add(mesh);
 let last=-1,disposed=false;
 function apply(v:View,story:boolean){
  if(disposed)return;
  const t=v.time,raw=story&&v.era==='timber'&&v.device===null;
  const early=raw&&t<strike;
  mark.material=early?previous:original;
  if(early){previous.color.copy(original.color);previous.roughness=original.roughness}
  mesh.visible=raw&&t>=11&&t<18.4;
  // Idle approach and held lift have exactly constant ring positions.
  // Avoid redundant vertex uploads for these two long holds.
  const pose=t<=14?14:t>=15&&t<=15.62?15:t;
  if(!mesh.visible||pose===last)return;
  last=pose;
  let total=0;
  for(let i=a;i<b;i++)total+=p.getY(i);
  thread.apply(t,total/(b-a)-level)
 }
 function dispose(){
  if(disposed)return;
  disposed=true;mark.material=original;mesh.removeFromParent();
  mesh.geometry.dispose();mesh.material.dispose();
  previous.map!.dispose();previous.dispose()
 }
 return {apply,dispose}
}
