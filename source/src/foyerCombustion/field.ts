import {FPS,LAST_TICK,type Run} from '../contracts';
import {galleryAt,type GalleryReading} from '../sim/galleries';
import {roomFirePower,VISIBLE_TONGUE} from '../sim/gallerySignal';

/** The simulation resolves the room, not individual threads. Accumulate the
 * existing curtain band, in equivalent seconds at full strength. Do not
 * infer ignition from soot, a falling slab, or even a large heat dose. */
const histories=new WeakMap<Run,{tick:number;seconds:Float64Array}>();
export function exposure(run:Run,now:GalleryReading){
 if(now.brightest===null)return 0;
 let cache=histories.get(run);
 if(!cache){
  cache={tick:0,seconds:new Float64Array(LAST_TICK+1)};
  histories.set(run,cache)
 }
 const {seconds}=cache;
 for(let i=cache.tick+1;i<=now.tick;i++){
  const g=i===now.tick?now:galleryAt(run,'foyer',i);
  const p=roomFirePower(g.glow,g.collapse,5);
  seconds[i]=seconds[i-1]+(p>VISIBLE_TONGUE?p/(FPS*roomFirePower(1,0,5)):0)
 }
 cache.tick=Math.max(cache.tick,now.tick);
 return seconds[now.tick]
}

// Artistic spread along hanging textiles. The first source is on the
// left fold of the -5.2 window. The second straddles the +2.6 pier.
export const delay=(x:number)=>Math.min(
 .09+1.17*Math.max(0,Math.abs(x+5.85)-.67),
 2.82+.88*Math.abs(x-2.6)+.48*(x-2.6));
export const station=(bay:number,side:number)=>delay(bay+side*1.28);
export const rise=.738;
export const clamp=(n:number)=>Math.max(0,Math.min(1,n));
export function smooth(a:number,b:number,v:number){
 const f=clamp((v-a)/(b-a));return f*f*(3-2*f)
}
/** Centre of the torn, folded edge in the same coordinates as silk().
 * x = inner distance from the window axis, y = normalized height,
 * z = sag, w = onset / exhaustion of this particular sheet. */
export function hem(out:{set(x:number,y:number,z:number,w:number):unknown},age:number){
 const v=clamp((rise*age-.22)/4.9),y=.22+4.9*v;
 const gather=Math.exp(-((v-.36)**2)/.017);
 const inner=.66+.67*gather-.5*v+.21*Math.sin(v*Math.PI);
 const sag=smooth(.22,2.5,age)*smooth(.21,1.88,y)*(1-smooth(3.7,5.13,y));
 out.set(inner,v,sag,smooth(0,.36,age)*(1-smooth(6.17,7.37,age)))
}

// A scallop along the weft. The identical function is used on the material
// and in the hot gas, so the foot of the flame follows the rip itself.
export const tearLine=`
 float tearLine(float x){
   vec2 f=abs(2.*fract(vec2(.919*x+.33,2.392*x+.172))-1.);
   return dot(f*f*(3.-2.*f)-.5,vec2(.398,.231));
 }
`;
