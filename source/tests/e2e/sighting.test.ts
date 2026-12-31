import {test} from 'node:test';
import assert from 'node:assert/strict';
import {LAST_TICK,NIGHT,SITE,parseEquipment} from '../../src/contracts';
import {Experiment} from '../../src/app/experiment';
import {inspectPrediction,leavePrediction,witnessed,sightingLens} from '../../src/app/sighting';
import {Lens} from '../../src/director/camera';
import {instrument} from '../../src/engineering/instrument';
import {sightLines,sightHem,locateLine} from '../../src/ui/sighting';
import {pastMarks,reportJump,findingText} from '../../src/ui/finding';

const fire=(guide:boolean)=>{
 const p=new Experiment();
 p.input=guide?{...NIGHT,work:'delay',care:'repair',fabric:'treated'}:{...NIGHT,work:'hire'};
 assert.ok(p.run('smoke-first'));
 return p
};

test('The inspection only opens on the first actually observed tick in the player design',()=>{
 const p=new Experiment(),lens=new Lens();
 const totals={guide:0,box:0};
 for(const work of ['hire','accept','delay'] as const)for(const care of ['neglect','inspect','repair'] as const)
 for(const fabric of ['ordinary','treated'] as const)for(let k=0;k<8;k++){
  p.input={...NIGHT,work,care,fabric,...parseEquipment(k.toString(2).padStart(3,'0'))};
  if(!p.canPay)continue;
  const guess=k%2?'mark-first':'smoke-first';
  assert.ok(p.run(guess));
  const choice=p.choice,base=p.base;
  const mark=choice.markTick??Infinity,smoke=choice.smokeTick??Infinity,at=Math.min(mark,smoke);
  const target=mark<=smoke?'guide':'box';
  totals[target]++;
  assert.ok(at>1&&at<LAST_TICK);
  p.seek(at-1);
  assert.equal(witnessed(p),null);
  assert.equal(inspectPrediction(p,lens,null),false);
  assert.equal(reportJump(p,'x'),'<b>x</b>');
  assert.ok(pastMarks(p).every(v=>v<at));
  p.seek(at);
  assert.deepEqual(witnessed(p),{at,target});
  assert.ok(pastMarks(p).includes(at));
  assert.match(reportJump(p,'x'),/data-act="witness"/);
  p.seek(LAST_TICK);p.angle='house';p.history=true;p.split=.12;
  const previous={yaw:.25,pitch:-.19,zoom:1.2};
  Object.assign(lens,previous);
  assert.ok(inspectPrediction(p,lens,71));
  assert.equal(inspectPrediction(p,lens,0),false);
  assert.deepEqual([p.tick,p.angle,p.split,p.playing,lens.yaw,lens.pitch,lens.zoom],[at,target,.5,false,0,0,1]);
  assert.ok(pastMarks(p).every(v=>v===mark||v===smoke));
  assert.deepEqual([p.choice,p.base,p.guess],[choice,base,guess]);
  p.seek(at-1,true);lens.pan(.014,.02);p.split=.09;
  assert.equal(witnessed(p),null);
  assert.equal(leavePrediction(p,lens)?.resultScroll,71);
  assert.deepEqual([p.tick,p.angle,p.split,p.history,p.playing,p.sighting],[LAST_TICK,'house',.12,true,false,null]);
  assert.deepEqual({yaw:lens.yaw,pitch:lens.pitch,zoom:lens.zoom},previous);
  assert.equal(leavePrediction(p,lens),undefined)
 }
 assert.deepEqual(totals,{guide:13,box:92})
});

test('The left probe is never allowed to disclose a future right answer',()=>{
 const p=fire(false);
 assert.ok(p.base.smokeTick!<p.choice.smokeTick!);
 p.seek(p.base.smokeTick!);
 assert.equal(p.answerReady,false);
 assert.equal(witnessed(p),null);
 assert.ok(pastMarks(p).includes(p.base.smokeTick!));
 p.history=true;
 assert.deepEqual(pastMarks(p),[]);
 p.seek(1800);assert.ok(inspectPrediction(p,new Lens(),null));
 p.play();p.advance(120);
 assert.equal(p.finished,true);assert.equal(p.sighting,null);
 p.input={...NIGHT};p.run('smoke-first');p.seek(1800);
 assert.equal(p.stats.isPhysicallyIdentical,true);
 assert.match(findingText(p),/Both designs/);
 p.history=true;
 assert.doesNotMatch(findingText(p),/Both designs/);
 assert.ok(inspectPrediction(p,new Lens(),null));
 p.stayHere();assert.equal(p.sighting,null)
});

for(const curtain of [true,false])test((curtain?'Bottom shoe and chalk':'Box observer')+' | projection, ownership, rewinding and clipping',()=>{
 const p=fire(curtain),lens=new Lens();
 p.seek(1800);assert.ok(inspectPrediction(p,lens,null));
 const at=p.tick,project=lens.project.bind(lens);
 for(const [w,h] of [[320,568],[390,844],[568,320],[740,360],[1024,576],[1280,720],[1920,1080]]){
  lens.set(sightingLens(p.sighting!,w/h),w,h);
  p.split=.5;p.seek(at,true);
  const line=sightLines(p,w,h,'en',project);
  assert.equal(line.length,1);
  const g=line[0];
  assert.ok(g.hit&&g.current);
  assert.ok(g.at.x>w*.5+28);
  assert.ok(locateLine(g,w,h,w*.5,86,Math.max(h*.215,108),h<350?167:h*.74));
  if(curtain){
   const f=p.choice.at(p.tick);
   assert.ok(f.gapM<=SITE.chalk[1]);
   const hem=sightHem(p,w,h,project);
   assert.ok(hem&&hem.endX>hem.x);
   const v=project([6.14,f.gapM,.2]);
   assert.equal(hem.endX,v.x*w);
   assert.equal(hem.endY,v.y*h)
  }else{
   const sensor=instrument(p.choice,at);
   assert.ok(sensor.box>=sensor.detect);
   assert.equal(sightHem(p,w,h,project),null)
  }
  p.seek(at-1,true);
  const earlier=sightLines(p,w,h,'en',project)[0];
  assert.ok(!earlier.current&&!earlier.hit&&earlier.level<1);
  p.seek(at,true);
  assert.deepEqual(sightLines(p,w,h,'en',project),line);
  p.split=g.at.x/w+.002;
  assert.deepEqual(sightLines(p,w,h,'en',project),[]);
  assert.equal(sightHem(p,w,h,project),null)
 }
 p.seek(0,true);
 assert.equal(sightHem(p,1280,720,project),null);
 p.seek(100);assert.equal(p.sighting,null)
});
