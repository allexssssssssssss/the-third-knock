import type {StreetReading} from '../director/streetTime';
import {openingAt} from '../director/roofMotion';

// FlameBand bottoms, world centres and heights from StreetStage. The first
// six use the StreetPort radii. The last four are the three arches and the
// confluence above the loft. Never derive flux from soot or elapsed damage.
export const bands=[
 [-5.16,13.91-1.65,-2.30,4.4*1.95],
 [4.91,13.85-1.65,-3.80,4.4*1.8],
 [-8.2*.77,24.03-5.87,-15.19,5.64*2.33],
 [2.8*.77,26.71-5.87,-23.9,5.64*3.94],
 [-6.6*.77,25.93-5.87,-40,5.64*2.9],
 [5.1*.77,26.77-5.87,-48.66,5.64*3.36],
 [-5.2,7.44,.03,6.07],[0,7.47,-.27,7.71],[5.2,7.44,.01,6.6],
 [.3,18.14,-44.86,16.6]
] as const;

export function updateField(out:Float32Array,s:StreetReading,power:readonly number[]){
 let active=0;
 out.fill(0);
 if(!(s.build>=.94&&s.age>0&&Number.isFinite(s.time)))return 0;
 for(let i=0;i<bands.length;i++){
  const [x,bottom,z,h]=bands[i],j=4*i;
  const p=Number.isFinite(power[i])?Math.min(1,power[i]):0;
  if(p<=.014)continue; // Fire.applySources visibility
  const hall=i===2||i===3,stage=i===4||i===5||i===9;
  const heat=hall?s.heat.hall+s.heat.roof:stage?s.heat.stage:s.foyer.heat;
  if(!(heat>0))continue;
  if(stage||hall){
   const roof=stage?'stage':'hall';
   // p already includes the continuous opening factor. Only reject closed
   // vents here, without applying that factor twice.
   if(!(openingAt(s.release[roof],roof,z,Math.sign(x))>0))continue
  }
  const t=s.time+7.51*i;
  const ripple=.94+.087*Math.sin(t*(5.1+.37*i))+.052*Math.cos(t*(11.6-.41*i)+x);
  out[j]=x;
  out[j+1]=bottom+h*(.19+.83*p)*(hall||stage?.76:.52);
  out[j+2]=z;
  out[j+3]=p*ripple;
  active++
 }
 return active
}
