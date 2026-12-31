import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Vector3} from 'three';
import {createTheatre} from '../../src/theatre';
import {NIGHT,BASELINE,EMPTY_VIEW,LAST_TICK,validView,nextFocus,focusOf,locationOf,type Viewpoint} from '../../src/contracts';
import {encodeReceipt,decodeReceipt} from '../../src/engineering/receipt';
import {solveRiggingKinematics} from '../../src/backstage';
import {WorkingStage,wingsCut,wingView} from '../../src/director/workingStage';
import {historyView} from '../../src/director/score';
import {nightReading} from '../../src/director/nightClock';
import {OneChange} from '../../src/app/oneChange';
import {getRunTelemetry,simulate} from '../../src/sim';
import {brigade} from '../../src/sim/brigade';
import {viewFor} from '../../src/app/experiment';

test('A rehearsal, the carpentry bench and a report of a fire are distinct from the guessed origin',()=>{
 for(const t of [2.8,5.6,14,22,28,59,69,78,95,103,114,154])assert.equal(wingsCut(t,false,false),null);
 for(const t of [71,78,104,109.99])assert.equal(wingsCut(t,true,false)?.index,0);
 assert.equal(wingsCut(110,true,false),null);
 assert.equal(wingsCut(48,false,false)?.index,2);
 assert.equal(wingsCut(106.23,false,false)?.index,0);
 assert.equal(wingsCut(110.55,false,false)?.index,1);
 assert.equal(wingsCut(110.75,false,false),null);
 assert.equal(nightReading(106.23).view,'backstage');assert.equal(nightReading(106.23).hhmm,'20:30');
 assert.equal(nightReading(110.55).view,'backstage2');assert.equal(nightReading(110.55).hhmm,'23:15');
 const a=wingsCut(105.55,false,false)!,b=wingsCut(106.77,false,false)!;
 assert.equal(a.lift,0);assert.equal(b.lift,1);
 assert.equal(wingsCut(106.43,false,true)?.travel,0);
 assert.equal(wingsCut(106.43,false,true)?.lift,wingsCut(106.43,false,false)?.lift);
 assert.equal(historyView(106.34).era,'opera');assert.equal(historyView(110.46).era,'night')
});

test('Backstage has three views of one place. Earlier receipts keep their original lenses.',()=>{
 let k:Viewpoint='backstage';
 for(let i=0;i<3;i++){
  assert.equal(locationOf(k),'backstage');assert.equal(focusOf(k),i);assert.ok(validView(k,true));assert.ok(!validView(k,false));
  const e={input:NIGHT,angle:k,split:.365,guess:'smoke-first',tick:873} as const;
  const s=encodeReceipt(e);assert.equal(decodeReceipt(s)?.angle,k);
  assert.throws(()=>encodeReceipt({...e,input:BASELINE}),RangeError);k=nextFocus(k)
 }
 assert.equal(k,'backstage');assert.equal(nextFocus('stage'),'stage');assert.equal(nextFocus('store'),'store');
 for(const bad of ['backstage0','backstage1','backstage4','backstage23','Backstage','stage2'])assert.equal(validView(bad,true),false)
});

for(const quality of ['low','high'] as const)test(quality+' painted fronts and rear braces stay locked through failure and rewind',()=>{
 const theatre=createTheatre(quality),scene=new Scene();scene.add(theatre.root);
 const layer=new WorkingStage(scene,quality,theatre.root);
 try{
  const joints=['wings_left','wings_right','backdrop'].map(id=>{
   const face=theatre.root.getObjectByName('stage_'+(id==='backdrop'?'backdrop_moonlit':id))!;
   const back=layer.set.root.getObjectByName('backstage_'+id)!;
   return {face,back,origin:back.position.clone()}
  });
  const trial=simulate(NIGHT);
  const frames=[...Array.from({length:21},(_,i)=>viewFor(trial,760+i*12)),historyView(106.24),historyView(117.45),historyView(124),historyView(145)];
  const show=(n:number)=>{
   const v=frames[n];
   theatre.apply(v);layer.pose(v,wingsCut(v.time,false,false)??wingView(n%3));scene.updateMatrixWorld(true);
   const signature=[];
   for(const {face,back,origin} of joints){
    for(const offset of [new Vector3(),new Vector3(-1.5,6,0),new Vector3(1.5,9,.3)]){
     const a=face.localToWorld(origin.clone().add(offset)),b=back.localToWorld(offset);
     assert.ok(a.distanceTo(b)<1e-10,'canvas separated from support')
    }
    signature.push(...face.matrixWorld.elements,...back.matrixWorld.elements)
   }
   return signature
  };
  const baseline=frames.map((_,i)=>show(i));
  for(let n=frames.length-1;n>=0;n--)assert.deepEqual(show(n),baseline[n]);
  for(const t of [105.55,106.21,106.77,106.21]){
   const cut=wingsCut(t,false,false)!;
   layer.pose(historyView(t),cut);const q=solveRiggingKinematics(cut.lift);
   assert.equal(layer.set.root.getObjectByName('rig_piece_group')!.position.y,q.pieceBotY);
   assert.equal(layer.set.root.getObjectByName('rig_arbor')!.position.y,q.arborTopY)
  }
  for(const era of ['timber','dismantled'] as const){
   layer.pose({...EMPTY_VIEW,era});assert.equal(layer.set.root.visible,false)
  }
  assert.equal(layer.shot(wingView(1)).mask,0);
  const rack={...wingView(1),split:true},still={...rack,steady:true};
  const before=layer.shot(rack,0),after=layer.shot(rack,1);
  assert.ok(after.pos[1]>before.pos[1]);
  assert.deepEqual(layer.shot(still,0),layer.shot(still,1));
  assert.deepEqual(layer.shot(rack,0),before);
  const wide={...wingView(0),split:true};
  assert.deepEqual(layer.shot(wide,1),layer.shot(wide,0));
  layer.dispose();assert.equal(layer.set.root.parent,null)
 }finally{layer.dispose();theatre.dispose()}
});

test('Fuel, peak difference between two fires, loss of the hall and loss of the roof occur at distinct model instants',()=>{
 const d=new OneChange(simulate({...NIGHT,store:'depot'})),a=d.selected.control,b=d.trial;
 assert.equal(brigade(a.input).available,1);assert.equal(brigade(b.input).available,.59);
 const left=getRunTelemetry(a)!,right=getRunTelemetry(b)!;
 for(const [r,t] of [[a,left],[b,right]] as const)assert.equal(t.service!.fuel[0],brigade(r.input).available);
 d.view='wings';assert.equal(d.jump.kind,'fire');d.move('cue');
 const delta=(t:number)=>Math.abs(left.fire[t]-right.fire[t]);
 for(let i=0;i<=LAST_TICK;i++)assert.ok(delta(d.tick)>=delta(i));
 assert.equal(d.tick,1378);assert.equal(d.view,'wings');
 assert.equal(a.at(d.tick).zones.stage.damage,'lost');assert.equal(b.at(d.tick).zones.stage.damage,'lost');
 d.view='house';d.move('cue');assert.equal(d.tick,1482);
 d.view='roofs';d.move('cue');assert.equal(d.tick,1561);
 d.move('start');assert.equal(d.tick,0);assert.equal(d.jump.tick,1482);
 const same=new OneChange(simulate({...NIGHT,work:'delay',fabric:'treated',store:'depot'}));
 same.view='wings';assert.equal(same.selected.fire,null);assert.equal(same.jump.kind,'same')
});
