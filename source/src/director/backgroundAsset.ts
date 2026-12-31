import type {Quality} from '../contracts';

export type CreateWorker=()=>Worker;
type Check<T>=(quality:Quality,raw:unknown)=>raw is T;
type Phase='idle'|'pending'|'ready'|'failed'|'consumed';

function defer(work:()=>void){
 if(typeof requestIdleCallback==='function'&&typeof cancelIdleCallback==='function'){
  const id=requestIdleCallback(work,{timeout:550});
  return ()=>cancelIdleCallback(id)
 }
 const id=setTimeout(work,30);
 return ()=>clearTimeout(id)
}

/** A single speculative calculation for this quality. The renderer never waits.
 * If a seek overtakes a worker, take() cancels it and the caller builds normally.
 * Once the buffers have arrived, a seek may claim them before the idle callback. */
export class BackgroundAsset<T>{
 private phase:Phase='idle';
 private worker?:Worker;
 private timer?:ReturnType<typeof setTimeout>;
 private cancelIdle?:()=>void;
 private data?:T;
 get state(){return this.phase}
 start(q:Quality,create:CreateWorker,valid:Check<T>,ready:()=>void){
  if(this.phase!=='idle')return;
  this.phase='pending';
  try{
   const w=this.worker=create();
   const fail=()=>{
    if(this.worker!==w)return;
    this.stop();this.phase='failed'
   };
   w.onerror=e=>{e.preventDefault();fail()};
   w.onmessageerror=fail;
   w.onmessage=({data})=>{
    if(this.worker!==w)return;
    if(!valid(q,data)){fail();return}
    this.stop();this.phase='ready';this.data=data;
    this.cancelIdle=defer(()=>{
     this.cancelIdle=undefined;
     if(this.phase==='ready'&&this.data===data)ready()
    })
   };
   this.timer=setTimeout(fail,20000);
   w.postMessage(q)
  }catch{
   this.stop();this.phase='failed'
  }
 }
 take(){
  const data=this.data;
  this.stop();this.phase='consumed';
  return data
 }
 reset(){this.stop();this.phase='idle'}
 private stop(){
  const w=this.worker;
  this.worker=undefined;this.data=undefined;
  if(w){
   w.onerror=null;w.onmessage=null;w.onmessageerror=null;
   w.terminate()
  }
  clearTimeout(this.timer);this.timer=undefined;
  this.cancelIdle?.();this.cancelIdle=undefined
 }
}
