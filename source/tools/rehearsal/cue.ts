import {scoreTime,screenTime} from '../../src/director/score';
import {wingsCut} from '../../src/director/workingStage';

// The public module takes seconds on screen. Only this test fixture
// knows about the production score and its half-open shot boundary.
export function rehearsalCue(s:number,steady=false){
  const t=Math.min(106.81-1e-7,scoreTime(screenTime(105.55)+Math.max(0,s)));
  const cut=wingsCut(t,false,steady);
  if(!cut||cut.index!==0)throw Error('Expected the fly-floor shot');
  return {t,cut};
}
