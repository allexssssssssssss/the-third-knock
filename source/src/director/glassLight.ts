import {BufferGeometry,Vector3,Vector4} from 'three';
import {liveNight} from './afterlight';
import type {View} from '../contracts';
import type {Thermal} from './thermal';
import type {Weather} from './air';
import {clamp,ease} from './math';

/** Outward planes of a single actual cut, before instancing. Merge both
 * halves of an exactly flat bevel. Doubled faces are harmless but cost
 * another test for every ray. The glasswork tests assert convexity. */
export function facetPlanes(g:BufferGeometry){
 const pos=g.getAttribute('position'),index=g.index;
 const read=(out:Vector3,i:number)=>out.fromBufferAttribute(pos,index?index.getX(i):i);
 const faces:Vector4[]=[],a=new Vector3(),b=new Vector3(),c=new Vector3();
 for(let i=0;i<(index?.count??pos.count);i+=3){
  read(a,i);read(b,i+1);read(c,i+2);
  const n=b.sub(a).cross(c.sub(a)).normalize();
  const f=new Vector4(n.x,n.y,n.z,n.dot(a));
  if(!faces.some(q=>Math.abs(f.x-q.x)+Math.abs(f.y-q.y)+Math.abs(f.z-q.z)+Math.abs(f.w-q.w)<1e-5))faces.push(f)
 }
 if(!faces.length||faces.length>60)throw Error('Unexpected shape of the cut glass');
 return faces
}

/** Warm gallery, fire in this particular hall, cold daylight, and
 * the part of the crystal still clear of soot. Any direct light in
 * the comparison must first have got past the proscenium. */
export function glassLighting(v:View,w:Weather,t:Thermal|undefined,out:Vector4){
 const trial=liveNight(v),cold=!trial&&v.era==='ruin';
 const day=cold?1:ease(.035,.87,w.day);
 const scorch=cold?1:clamp(v.soot.hall);
 const fire=t?clamp(.87*t.direct+1.18*t.hall+.56*t.roof+.49*w.burn):0;
 const hot=(1-day)*ease(.025,.75,fire);
 const warm=(1-day-hot)*(trial||v.era==='night'?.45:.92);
 // Soot first dulls the cut. Ash and the impact finally cloud it.
 const clarity=1-.12*scorch-.58*scorch*(cold?1:ease(.948,1,v.fall.lamp));
 return out.set(warm,hot,day,clarity)
}
