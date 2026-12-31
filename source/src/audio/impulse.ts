import { seeded } from '../director/math';
export type Room='wood'|'opera'|'relic';
export type Listener='box'|'rose';
export type Lining='velvet'|'timber';
export const SAMPLE_RATE=24000;
export const SPAN=2.4;
export const TRANSDUCER_GAIN=1.12;
const bank=new Map<string,Float32Array>();
/** Original, non-musical wooden impact with a sparse early reflection field.
 * These are illustrative listening tests, NOT a measured impulse response.
 * The same mono samples feed the etching and speaker. There is no alternate visual envelope. */
export function impulse(room:Room,listener:Listener='box',lining:Lining='velvet'){
 const key=room+'-'+listener+'-'+lining;
 const cached=bank.get(key);if(cached)return cached;
 const arr=new Float32Array(Math.round(SPAN*SAMPLE_RATE));
 const rng=seeded(1821);
 const taps=new Float32Array(Math.round(.185*SAMPLE_RATE));
 let last=0;
 for(let i=0;i<taps.length;i++){
  const t=i/SAMPLE_RATE,white=rng()*2-1;
  const hit=Math.exp(-t*325)*(.58*white+.46*(white-last));
  const resonator=.57*Math.sin(t*1120)*Math.exp(-t*29)+.31*Math.sin(t*2460+.8)*Math.exp(-t*47)+.17*Math.sin(t*5711)*Math.exp(-t*69);
  taps[i]=(.8*hit+resonator)*.61*(1-Math.exp(-t*6300));last=white
 }
 const tap=(t:number,level:number)=>{
  const start=Math.round(t*SAMPLE_RATE);
  for(let i=0;i<Math.min(taps.length,arr.length-start);i++)arr[start+i]+=taps[i]*level
 };
 tap(0,.92);
 if(room!=='relic'){
  const hard=lining==='timber',ceiling=listener==='rose';
  const rt=room==='wood'?.56:hard?1.97:1.32;
  const early=ceiling?[.009,.026,.05,.096,.124]:[.015,.037,.063,.078,.11];
  early.forEach((d,i)=>tap(d,(i%2?-.21:.285)*(hard?1.04:.89)*Math.exp(-d*5)));
  for(let i=0;i<326;i++){
   const t=.055+Math.pow(rng(),1.42)*2.15;
   tap(t,(rng()-.5)*.32*Math.exp(-t*6.9/rt)*(ceiling?1.15:1));
  }
  // Diffuse late field. The same random signs and delays are reused in the material pair.
  let pink=0;
  for(let i=0;i<arr.length;i++){
   const t=i/SAMPLE_RATE;pink=.902*pink+.098*(rng()*2-1);
   arr[i]+=pink*.56*Math.exp(-t*6.9/rt)*Math.min(1,Math.max(0,(t-.04)*20))
  }
 }
 bank.set(key,arr);return arr
}
export function trace(samples:Float32Array,n:number){
 const a=new Float32Array(n);
 for(let j=0;j<n;j++){
  let max=0;
  for(let i=Math.floor(j*samples.length/n);i<Math.floor((j+1)*samples.length/n);i++)
   if(Math.abs(samples[i])>Math.abs(max))max=samples[i];
  a[j]=TRANSDUCER_GAIN*max
 }
 return a
}
