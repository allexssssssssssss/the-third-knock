import assert from 'node:assert/strict';
import {PerspectiveCamera} from 'three';
import {viewFor} from '../../src/app/experiment';
import {NIGHT,LAST_TICK,type Run,type Quality} from '../../src/contracts';
import {historyView} from '../../src/director/score';
import {WeatherFront} from '../../src/director/streetWeather';
import {streetAt,type StreetReading} from '../../src/director/streetTime';
import {eaveEnd,eaveRateAt,openingRate} from '../../src/director/eavePlume';
import {createStreet} from '../../src/street';
import {simulate} from '../../src/sim';

const rounded=(x:number)=>+x.toFixed(9);
const camera=new PerspectiveCamera();

type PortRow={t:number;gap:number;amount:number;old:number;edge:number;bay:number;next:number};
type Change={i:number;distance:number;before:PortRow;after:PortRow;oldLoss:number;newLoss:number};

/** Exercise actual uniform packing, with no simulation or light changes. */
function sweep(q:Quality,run?:Run){
  const scene=createStreet(q),front=new WeatherFront(q,scene.ports,{value:null});
  const u=front.uniforms;
  const previous:PortRow[]=[],crossings:Change[]=[];
  const overlaps:{[id:number]:{start:number;end:number}}={};
  let active=0,steps=0,extra=0,peak=0,worstLoss=0,strongestRatio=0;
  try{
    const first=run?0:10800,last=run?LAST_TICK:14107;
    for(let k=first;k<=last;k++){
      const t=run?k:k/100;
      const reading:StreetReading=streetAt(run?{view:viewFor(run,t),run,frame:run.at(t)}:{view:historyView(t)});
      const key=k%2===0?'A':'B';
      front.apply(camera,reading,key);
      const count=u['plumeCount'+key].value as number;
      const base=key==='A'?0:10;
      const data=(u.outlets.value as Float32Array).subarray(base*4,(base+10)*4);
      const rate=(u.plumeRate.value as Float32Array).subarray(base*2,(base+10)*2);
      const gaps=u['gaps'+key].value.toArray() as number[];
      const levels=u['outside'+key].value.toArray() as number[];
      let packed=0;
      for(let i=2;i<6;i++){
        const [x,y,z]=scene.ports[i].pos;
        const gap=gaps[i-2],amount=levels[i===2?1:i===3?2:0];
        const eaveY=i<4?19.63:21.14;
        const old=amount*(gap<.001?.13:.8*gap);
        let edge=0,bay=0;
        for(let l=0;l<count;l++){
          const j=l*4;
          if(data[j+2]!==Math.fround(z))continue;
          if(data[j]===Math.fround(x)){
            assert.equal(data[j+1],Math.fround(y));
            assert.equal(data[j+3],Math.fround(scene.ports[i].radius));
            assert(gap>0);
            bay+=rate[l*2];
          }else{
            assert.equal(data[j],Math.fround(Math.sign(x)*14.69));
            assert.equal(data[j+1],Math.fround(eaveY));
            assert.equal(data[j+3],Math.fround(.84));
            assert.equal(rate[l*2+1],0);
            edge+=rate[l*2];
          }
        }
        if(gap>0&&gap<eaveEnd&&amount>0){
          assert(edge>0&&bay>0);
          packed++;
          const interval=overlaps[i]??={start:t,end:t};
          interval.end=t;
        }
        const roof=amount*gap*openingRate,leak=amount*eaveRateAt(gap);
        assert(Math.abs(edge-(gap===0&&leak<.001?0:leak))<1e-7);
        assert(Math.abs(bay-(gap>=eaveEnd&&roof<.001?0:roof))<1e-7);
        if(gap===0)assert.equal(bay,0);
        const next=edge+bay;
        const ratio=amount?next/(amount*Math.max(.13,.8*gap)):0;
        assert(ratio<=1.250001);strongestRatio=Math.max(strongestRatio,ratio);
        const row={t,gap,amount,old,edge,bay,next},prev=previous[i];
        if(prev&&(prev.gap<.001)!==(gap<.001)){
          const drop=1-next/prev.next;
          crossings.push({i,distance:rounded(Math.hypot(x-Math.sign(x)*14.69,y-eaveY)),
            before:prev,after:row,oldLoss:1-old/prev.old,newLoss:drop});
        }
        if(prev?.next>0&&gap>0&&prev.gap<eaveEnd)worstLoss=Math.max(worstLoss,1-next/prev.next);
        previous[i]=row;
      }
      peak=Math.max(peak,packed);extra+=packed;steps++;active+=Number(packed>0);
      assert(count<=6+packed);
      assert(data.subarray(count*4).every(v=>v===0));
      assert(rate.subarray(count*2).every(v=>v===0));
    }
  }finally{front.dispose();scene.dispose()}
  return {steps,active,extra,peak,worstLoss,strongestRatio,overlaps,crossings};
}

export function eaveSurvey(){
  const night=simulate(NIGHT),pump=simulate({...NIGHT,water:'pump'});
  const audit=(q:Quality)=>({night:sweep(q,night),story:sweep(q),pump:sweep(q,pump)});
  const high=audit('high'),low=audit('low');
  assert.deepEqual(high,low);
  return high;
}
