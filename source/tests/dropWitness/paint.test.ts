import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SITE,type Inputs} from '../../src/contracts';
import {DropWitness,paintWitness,type DropReading,type WitnessPaint} from '../../src/dropWitness';
import {dryRun} from '../../src/app/dropTest';
import {trace,inspect} from '../../tools/dropWitness/trace';
import {classes} from './cases';

const devices=[[1280,720,464,492],[390,844,223,238],[740,360,215,229],[320,568,138,147]];
function fake(){
  const noop=()=>{};
  const ctx={font:'',save:noop,restore:noop,moveTo:noop,lineTo:noop,beginPath:noop,
    fillText:noop,fill:noop,stroke:noop,closePath:noop,quadraticCurveTo:noop,setLineDash:noop,
    measureText(text:string){
      const size=Number(/([\d.]+)px/.exec(this.font)?.[1])||12;
      return {width:(text.length-.43*(text.split(' ').length-1))*size*.62};
    }};
  return ctx as unknown as CanvasRenderingContext2D;
}
function make(device:number[],lang:'ru'|'en',reading:DropReading){
  const [width,height,w,h]=device;
  const left=21,right=left+w,top=69,bottom=top+h;
  // Deliberately nonlinear. Interpolating between the two known y values
  // would put the tick marks in the wrong places.
  const yAt=(m:number)=>bottom-3-(h-3)*(m/(1+.012*m))/(SITE.portalHeight/(1+.012*SITE.portalHeight));
  const args:WitnessPaint={width,height,left,right,top,bottom,lang,reading,yAt};
  const diameter=height<=575?37:width<690?40:56;
  const grip={x:left+w/2-diameter/2,y:yAt(reading.current!.gapM)-diameter-9,w:diameter,h:diameter};
  const chalk={x:left,y:yAt(SITE.chalk[1])-18,w:lang==='ru'?27:36,h:17};
  return {args,grip,chalk};
}
const plans=classes();
function read(a:Inputs,b?:Inputs){
  const w=new DropWitness();
  for(const i of b?[a,b]:[a]){w.select(i);assert(w.record(i,dryRun(i).at(-1)!))}
  return w.read(b??a);
}
for(const lang of ['ru','en'] as const){
  test(lang+' | every first stop and ordered pair stays clear of the ring, the chalk and both labels',()=>{
    for(const device of devices)for(const {input:a} of plans)for(const b of plans){
      const r=read(a,b.input);
      const {args,grip,chalk}=make(device,lang,r);
      const ops=trace(paintWitness,fake(),args);
      const hint=[device[0],r.current!.gapM,r.previous?.gapM].join(' / ');
      assert.deepEqual(inspect(ops,args,grip,chalk),[],hint);
      const labels=ops.labels.map(v=>v.text).join(' ');
      for(const mark of [r.current,r.previous])if(mark){
        const number=mark.gapM.toFixed(2).replace('.',lang==='ru'?',':'.');
        assert(labels.includes(number),hint+' '+number+' '+labels);
      }
      if(r.previous){
        const arrow=ops.lines.find(l=>l.x<args.left+(args.right-args.left)/2&&
          l.x===l.x1&&l.y===args.yAt(r.previous!.gapM)&&l.y1===args.yAt(r.current!.gapM));
        assert(arrow);assert.equal(arrow.dashed,r.deltaM!<0);
      }
      if(device[0]===1280&&r.current!.gapM>1.3){
        assert(ops.lines.some(l=>l.x>(args.left+args.right)/2&&l.y===args.yAt(1)&&l.y===l.y1));
      }
    }
  });
}
test('returning to the same drawing is deterministic, including two almost coincident stops',()=>{
  const i=plans[0].input;
  const a=read(i,{...i,initialFit:i.initialFit+.0007});
  const b=read(plans[2].input,plans[3].input);
  const c=fake();
  for(const size of devices){
    const {args,grip,chalk}=make(size,'en',a);
    const first=trace(paintWitness,c,args);
    assert.deepEqual(inspect(first,args,grip,chalk),[]);
    assert(first.labels.length>=2);
    trace(paintWitness,c,make(size,'en',b).args);
    assert.deepEqual(trace(paintWitness,c,args),first);
  }
});
test('bad, clipped and incomplete projections are bounded and do not invent a floor',()=>{
  const reading=read(plans[0].input,plans[1].input);
  const {args}=make(devices[0],'en',reading);
  for(const options of [
    {width:NaN},{left:Infinity},{height:-1},{top:args.bottom},{right:args.left+1},
    {yAt:()=>Infinity},{reading:{previous:null,current:null,deltaM:null}},
    {reading:{...reading,current:{...reading.current!,gapM:Infinity}}}
  ]){
    const t=trace(paintWitness,fake(),{...args,...options});
    assert.deepEqual(t,{labels:[],lines:[],balanced:true});
  }
  const short={...args,bottom:args.yAt(0)-15};
  const t=trace(paintWitness,fake(),short);
  assert(t.balanced);
  assert(t.lines.every(l=>l.y<=short.bottom&&l.y1<=short.bottom));
  assert(!t.lines.some(l=>l.y===short.bottom&&l.y1===l.y&&l.x!==l.x1));
});
