import {paintArch,paintDrop} from './sceneryPaint';

type Sheets={arch:Uint8Array,drop:Uint8Array};
type Batch=Sheets&{size:number,used:number,complete:boolean};
let pending:Batch|undefined;
export type PaintPath='serial'|'worker'|'fallback';

/** A single in-flight batch only during start-up. Materials can be assembled
 * immediately. Their first upload waits for the sheets, including fallback. */
export function sheetPixels(which:keyof Sheets,size:number){
 if(pending?.size===size){
  const row=pending;
  row.used|=which==='arch'?1:2;
  if(row.complete&&row.used===3)pending=undefined;
  return row[which]
 }
 return which==='arch'?paintArch(size):paintDrop(size)
}
export function startPainting(size:256|512,factory?:()=>Worker):Promise<PaintPath>{
 if(!factory||pending&&!pending.complete)return Promise.resolve('serial');
 let worker:Worker;
 try{worker=factory()}catch{return Promise.resolve('serial')}
 const length=size*size*4;
 const batch:Batch=pending={size,used:0,complete:false,arch:new Uint8Array(length),drop:new Uint8Array(length)};
 return new Promise((resolve,reject)=>{
  const finish=(sheets?:Sheets)=>{
   if(pending!==batch||batch.complete)return;
   // If the worker won the race with the playbill, retain the results
   // until the constructors have claimed them. Consume them just once.
   batch.complete=true;
   if(batch.used===3)pending=undefined;
   clearTimeout(timer);
   worker.terminate();
   try{
    const valid=sheets?.arch instanceof Uint8Array&&sheets.arch.length===length&&
      sheets.drop instanceof Uint8Array&&sheets.drop.length===length;
    batch.arch.set(valid?sheets.arch:paintArch(size));
    batch.drop.set(valid?sheets.drop:paintDrop(size));
    resolve(valid?'worker':'fallback')
   }catch(e){reject(e)}
  };
  const timer=setTimeout(()=>finish(),5000);
  worker.onerror=e=>{e.preventDefault();finish()};
  worker.onmessageerror=()=>finish();
  worker.onmessage=e=>finish(e.data);
  try{worker.postMessage(size)}catch{finish()}
 })
}
