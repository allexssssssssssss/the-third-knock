import {decodeReceipt,encodeReceipt,type Receipt} from '../engineering/receipt';
import type {Game} from './session';

/** A receipt describes two numerical runs, a standard camera and a tick.
 * Completion, verdicts, manual pan, storage keys and the history branch never travel. */
export function bookmark(g:Game):string|null{
 if(!g.unlocked||g.mode!=='pair'||!g.pair.result||!g.pair.guess)return null;
 const {choice,tick,guess,split,angle}=g.pair;
 return encodeReceipt({input:choice.input,tick,guess,split,angle})
}
export function parseBookmark(raw:unknown):Receipt|null{
 if(typeof raw!=='string'||raw.length>128)return null;
 const code=raw.trim().replace(/^#/,'');
 const r=decodeReceipt(code);
 if(!r||!['mark-first','smoke-first'].includes(r.guess))return null;
 return encodeReceipt(r)===code?r:null
}
export function replayBookmark(g:Game,raw:unknown){
 const r=parseBookmark(raw);
 if(!r||!g.unlocked||g.options.replay)return false;
 const p=g.pair;
 p.input={...r.input};p.guess=r.guess;
 if(!g.run())return false;
 g.traceMark=null;
 p.angle=r.angle;p.split=r.split;p.seek(r.tick);
 return true
}
export function cleanSave(v:unknown){
 const x=v&&typeof v==='object' ? v as Record<string,unknown> : {};
 const pref=x.pref&&typeof x.pref==='object'?x.pref as Record<string,unknown>:{};
 const read=Array.isArray(x.read)?x.read.filter((n:unknown):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>=0&&n<=6):[];
 return {
  unlocked:x.unlocked===true,
  runs:typeof x.runs==='number'&&Number.isSafeInteger(x.runs)&&x.runs>=0?x.runs:0,
  read:[...new Set(read)],
  last:typeof x.last==='string'&&parseBookmark(x.last)?x.last:null,
  pref:{
   lang:pref.lang==='ru'||pref.lang==='en'?pref.lang:undefined,
   quality:pref.quality==='low'||pref.quality==='high'?pref.quality as 'low'|'high':undefined,
   stable:typeof pref.stable==='boolean'?pref.stable:undefined
  }
 }
}
