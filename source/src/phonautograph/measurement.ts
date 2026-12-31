import {SAMPLE_RATE,SPAN,trace} from '../audio/impulse';

export const END_MS=Math.round(SPAN*1000);
export const WINDOW_MS=40;
export const COUNT=Math.round(SAMPLE_RATE*WINDOW_MS/1000);

export function msAt(value:number){
  return Math.min(END_MS,Math.max(0,Math.round(value)||0));
}

// Keep a full, half-open interval even at the two ends. No zero padding.
export function bounds(millis:number){
  const ms=msAt(millis);
  const left=Math.max(0,Math.min(END_MS-WINDOW_MS,ms-WINDOW_MS/2));
  const start=Math.round(left*SAMPLE_RATE/1000);
  return {ms,left,start,end:start+COUNT,offset:(ms-left)/WINDOW_MS};
}

export function examine(samples:Float32Array,millis:number){
  const window=bounds(millis);
  const part=samples.subarray(window.start,window.end);
  let squares=0;
  for(const v of part)squares+=v*v;
  return {part,rms:Math.sqrt(squares/part.length),window};
}

// Milli-units of the model. Only numerical zero may be printed as silence.
export function reading(rms:number,ru:boolean){
  if(rms===0)return ru?'0 · тишина':'0 · silent';
  const n=rms*1000;
  const digits=Math.max(0,2-Math.floor(Math.log10(n)));
  const text=digits>8?n.toExponential(2):n.toFixed(digits);
  return ru?text.replace('.',','):text;
}

// Signed, strictly increasing and shared by both materials and both views.
export function ordinate(value:number){
  return .5-.398*Math.asinh(900*value)/Math.asinh(900);
}

export interface Etching { x:Float64Array; y:Float64Array }

// Retain the time of each signed peak, rather than centring or delaying it.
// trace() determines the pen deflection including the instrument gain.
export function etching(samples:Float32Array):Etching{
  const peaks=trace(samples,END_MS);
  const x=new Float64Array(peaks.length+2),y=new Float64Array(x.length);
  y[0]=.5;
  for(let i=0;i<peaks.length;i++){
    let at=Math.floor(i*samples.length/peaks.length);
    const stop=Math.floor((i+1)*samples.length/peaks.length);
    for(let k=at+1;k<stop;k++)if(Math.abs(samples[k])>Math.abs(samples[at]))at=k;
    x[i+1]=at/samples.length;
    y[i+1]=ordinate(peaks[i]);
  }
  x[x.length-1]=1;y[y.length-1]=ordinate(trace(samples.subarray(-1),1)[0]);
  return {x,y};
}

// Interpolate on the very polyline etched on the paper. No frame history.
export function tip({x,y}:Etching,fraction:number){
  if(fraction<=0)return y[0];
  if(fraction>=1)return y[y.length-1];
  let lo=0,hi=x.length-1;
  while(hi-lo>1){
    const mid=(hi+lo)>>1;
    if(x[mid]<=fraction)lo=mid;else hi=mid;
  }
  return y[lo]+(y[hi]-y[lo])*(fraction-x[lo])/(x[hi]-x[lo]);
}
