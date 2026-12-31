import type {Quality} from '../contracts';
import {
 MOTE_STRIDE,RIGID_STRIDE,MOTE_TRACK_FPS,MOTE_TRACK_FRAMES,RIGID_TRACK_FPS,RIGID_TRACK_FRAMES,
 type buildAllTracks,type MoteTrack,type RigidTrack
} from '../strike/physics';

export type StrikeData={quality:Quality,tracks:ReturnType<typeof buildAllTracks>};

/** Only pass the numeric tapes between threads. Three objects belong to the scene. */
export function strikeTransfers({tracks}:StrikeData){
 const buffers=new Set<ArrayBuffer>();
 const take=(a:Float32Array)=>buffers.add(a.buffer as ArrayBuffer);
 for(const {groups,motes:m} of tracks){
  for(const g of groups){take(g.data);take(g.baseScale);take(g.baseColor);take(g.radii)}
  if(m){take(m.data);take(m.sizes);take(m.colors);take(m.seeds)}
 }
 return [...buffers]
}

const sized=(a:unknown,n:number)=>a instanceof Float32Array&&a.length===n;
function tape(t:RigidTrack|MoteTrack,stride:number){
 const hard=stride===RIGID_STRIDE;
 return Number.isSafeInteger(t.count)&&t.count>0&&
  t.fps===(hard?RIGID_TRACK_FPS:MOTE_TRACK_FPS)&&t.frames===(hard?RIGID_TRACK_FRAMES:MOTE_TRACK_FRAMES)&&
  sized(t.data,t.count*t.frames*stride)
}
function rigid(g:RigidTrack){
 return !!g&&tape(g,RIGID_STRIDE)&&sized(g.radii,g.count)&&sized(g.baseScale,3*g.count)&&
  sized(g.baseColor,3*g.count)&&g.byteLength===g.data.byteLength+28*g.count
}
function motes(m:MoteTrack){
 return !!m&&tape(m,MOTE_STRIDE)&&sized(m.sizes,m.count)&&sized(m.seeds,m.count)&&
  sized(m.colors,3*m.count)&&m.byteLength===m.data.byteLength+20*m.count
}
/** Reject obsolete/corrupt worker responses before binding an instanced draw.
 * Validate the very small header, never rescan the entire tape on the main thread. */
export function validStrikeData(q:Quality,raw:unknown):raw is StrikeData{
 const d=raw as StrikeData|null;
 if(d?.quality!==q||!Array.isArray(d.tracks)||d.tracks.length!==3)return false;
 let size=0;
 for(let h=0;h<3;h++){
  const t=d.tracks[h];
  if(!t||t.hit!==h||!Array.isArray(t.groups)||t.groups.length!==(h===1?1:2))return false;
  let bytes=0;
  for(const g of t.groups){if(!rigid(g))return false;bytes+=g.byteLength}
  if(h===0&&q==='low'){if(t.motes!==null)return false}
  else if(!t.motes||!motes(t.motes))return false;
  bytes+=t.motes?.byteLength??0;
  if(bytes!==t.byteLength)return false;
  size+=bytes
 }
 return size<=2*1024*1024
}
