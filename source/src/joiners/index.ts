import type {Quality} from '../contracts';
import {Kit,shade,ease,tau,sin} from './kit';
import {bench,knob,grip,top,track} from './bench';
import {figure} from './body';

const strikes=[
  [.28,1.19,1.99,.648],
  [2.07,2.89,3.64,.595],
  [3.75,4.94,5.99,.686]
];
function arc(t:number,a:number,b:number){
  const u=ease(t,a,b);return 4*u*(1-u);
}
function blink(t:number,at:number){return arc(t,at,at+.168)**2}

export function createJoiners(quality:Quality){
  const k=new Kit(quality),{root}=k;
  const {tool,contact,shadow,shave,finish}=bench(k);
  const brace=.857;
  const A=figure(k,false,shadow),B=figure(k,true,shadow);
  const cut=tool.position.clone(),throat=tool.getObjectByName('mouth')!.position;
  shadow.mount(root);
  const under=k.batch('brace_contacts','shadeBrace');
  shade(under,0,0,0,.082,.098,.73);
  const pad=under.mount(root);
  const fixed=k.batch('holding_contact','shade');
  shade(fixed,brace,top+.00051,track-.025,.083,.086,.72);fixed.mount(root);
  const release=k.finish();
  let dead=false;
  function apply(seconds:number){
    if(dead)return;
    const t=Number.isFinite(seconds)?((seconds%8)+8)%8:0;
    const [a,b,c,length]=strikes[t<2?0:t<3.7?1:2];
    const drive=ease(t,a,b),back=ease(t,b+.089,c-.084);
    const dist=length*(drive-back);
    const f=dist/.686,effort=arc(t,a,b),recover=arc(t,b,c);
    // Set the forward grip before the stroke and follow through with
    // the shoulder. The sole stays on the rail until the iron stops.
    const load=ease(t,a-.06,a+.13)-ease(t,b-.11,b+.092);
    const lift=ease(t,b,b+.197)-ease(t,c-.20,c);
    const rise=(.055+.007*recover)*lift;
    const glance=ease(t,5.14,5.84)-ease(t,6.81,7.62);
    const check=ease(t,4.94,5.96)-ease(t,6.49,7.68);
    const nod=arc(t,6.465,6.91),breath=sin(t*tau/8*2),phase=sin(t*tau/8*3);
    const x=-.918+dist,z=track-.014*recover;
    tool.position.set(x,top+rise,z);
    tool.rotation.z=lift*(.032-.05*ease(t,b+.17,c-.12));
    contact.position.set(x,top,z);contact.scale.set(1,1,1+rise*5);
    contact.material.opacity=.96-rise*11;
    shave(t,a,b,length,x);
    finish(t,x,a,b,length);
    A.chest.position.set(-.825+.336*f+.017*effort,.901-.026*f-.017*effort-.011*load+.004*breath,
      -.543-.022*recover+.013*load);
    A.chest.rotation.set(.382+.143*f+.061*effort+.021*load-.126*glance,
      .255+.184*f+.033*effort+.24*glance,-.031-.065*f+.019*phase,'YXZ');
    for(let i=0;i<2;i++){
      const s=2*i-1,p=A.sides[i].palm;
      p.position.set(grip(s),knob(s),0).applyQuaternion(tool.quaternion).add(tool.position);
    }
    A.pose(tool.quaternion,load,drive);
    // The master waits for the blade to clear. Touch the actual end of
    // the third pass, test the fibres over 71 mm, then answer the boy.
    const answer=ease(t,5.76,6.28)-ease(t,6.92,7.52);
    const sweep=ease(t,5.055,5.785)-ease(t,6.62,7.77);
    const trace=ease(t,5.79,6.17)-ease(t,6.32,6.68);
    const feel=arc(t,5.035,5.77)+arc(t,6.58,7.78);
    // He transfers his weight to the hand that feels the cut. Moving
    // just the head would twist the neck and pull the wrist off the rail.
    const attend=ease(t,5.39,6.27)-ease(t,6.77,7.67);
    B.chest.position.set(.630-.167*check-.013*effort-.063*attend,
      .852-.055*check+.006*phase-.005*attend,-.512-.012*breath+.060*attend);
    B.chest.rotation.set(.353+.275*check+.022*phase-.192*attend,
      -.27-.182*check-.374*attend,.044+.129*check-.155*attend,'YXZ');
    for(let i=0;i<2;i++){
      const p=B.sides[i].palm;
      p.position.set(i?brace:.374-.616*sweep-.071*trace,top+(i?0:.036*feel),
        track-.025+(i?0:.004*sweep-.011*feel));
    }
    pad.position.copy(B.sides[0].palm.position);pad.position.y=top+.00052;
    pad.material.opacity=1-feel*.65;
    B.pose();
    // First follow the cut, then lift the gaze. The older man answers later.
    cut.copy(throat).applyQuaternion(tool.quaternion).add(tool.position);
    for(let i=0;i<2;i++){
      A.look.face(cut,B.head.position,glance,.024*arc(t,6.82,7.17),phase);
      B.look.face(B.sides[0].palm.position,A.head.position,answer,.134*nod,phase)
    }
    A.look.skin();B.look.skin();
    A.blink(blink(t,1.36)+blink(t,3.42)+blink(t,5.21)+blink(t,7.08),
      cut,B.head,glance);
    B.blink(blink(t,.821)+blink(t,2.959)+blink(t,5.97)+blink(t,7.47),
      B.sides[0].palm.position,A.head,answer);
    root.updateMatrixWorld(true);
  }
  function dispose(){if(!dead){dead=true;release()}}
  apply(0);
  return {root,apply,dispose};
}
