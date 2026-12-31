import test from 'node:test';
import assert from 'node:assert/strict';
import {NIGHT,type Inputs} from '../../src/contracts';
import {Lens,type Shot} from '../../src/director/camera';
import {canStand,eyeY} from '../../src/director/walkFloor';
import {TraceReplay} from '../../src/app/traceReplay';
import {beamEye,beamStand} from '../../src/app/beamWatch';
import {beamTravel,beamTick,beamX} from '../../src/beamTravel';
import {beamLine,inkLift,inkZ} from '../../src/ui/beamMark';
import {markAt,fractionAt} from '../../src/firePost/chalk';
import {simulate} from '../../src/sim';
import {traceMoment} from '../../src/traceMoment';

const rest:Shot={pos:[0,1.7575,-3.3],look:[0,3,-.04],roll:0,mask:0,fov:66};
const base=simulate(NIGHT),lens=new Lens();
const dims=[[320,568],[390,844],[568,320],[667,375],[740,360],[844,390],[800,600],[1024,576],[1280,720],[1920,1080]];

test('The fire camera stays on the stage side of the jamb with unaltered framing while comparing',()=>{
 const {x,z}=beamStand;
 assert.ok(z>=-1.25&&z<=-.7);
 assert.deepEqual(beamEye,[x,eyeY('backstage',x,z),z]);
 assert.ok(canStand('backstage',x,z));
 for(const steady of [false,true]){
  const own=simulate({...NIGHT,work:'hire',fabric:'treated'});
  const c=new TraceReplay('beam',own,base,false,'en',steady,traceMoment('beam',own,'en')!);
  for(const [w,h] of dims){
   c.centre(false);
   const shot=c.shot(rest,w,h);assert.deepEqual(shot.pos,beamEye);
   for(const tick of [0,c.cue.start,c.cue.tick,1800]){
    c.seek(tick);c.compare(true);
    assert.deepEqual(c.shot(rest,w,h),shot);
    assert.equal(c.tick,tick);assert.equal(c.counterpart,own);
    c.compare(false);assert.equal(c.counterpart,base);
    assert.deepEqual(c.shot(rest,w,h),shot)
   }
   c.pan(.1,-.06);c.scale(-8);
   assert.notDeepEqual(c.shot(rest,w,h),shot);
   c.centre(false);assert.deepEqual(c.shot(rest,w,h),shot)
  }
 }
 assert.deepEqual(rest.pos,[0,1.7575,-3.3])
});

test('All six drops retain the same tick through projection and drag, including the short wide window',t=>{
 let n=0,error=0,short=Infinity;
 for(const work of ['hire','accept'] as Inputs['work'][])for(const care of ['inspect','neglect','repair'] as Inputs['care'][]){
  const r=simulate({...NIGHT,work,care}),s=beamTravel(r)!;
  const c=new TraceReplay('beam',r,base,false,'ru',false,traceMoment('beam',r,'ru')!);
  const a=s.heights[s.top],b=s.heights[s.stop];
  for(const [w,h] of dims){
   lens.set(c.shot(rest,w,h),w,h);
   const line=beamLine(lens.camera,a,b,w,h);
   assert.ok(line,work+'/'+care+' '+w);
   short=Math.min(short,line.empty.y-line.full.y);
   for(let i=s.top;i<=s.stop;i++){
    const y=s.heights[i];
    const v=lens.project([beamX,y+inkLift,inkZ]);
    const q=markAt(line,(y-b)/(a-b));
    error=Math.max(error,Math.hypot(w*v.x-q.x,h*v.y-q.y));
    assert.ok(q.x>=25&&q.x<=w-25&&q.y>=40&&q.y<=h-72);
    assert.equal(beamTick(s,b+(a-b)*fractionAt(line,v.x*w,v.y*h)),i);
    n++
   }
  }
 }
 assert.ok(error<1e-8);t.diagnostic(JSON.stringify({ticks:n,maxCssError:error,minVerticalPixels:short}))
});
