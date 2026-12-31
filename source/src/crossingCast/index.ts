import {DoubleSide,Group,Mesh,MeshStandardMaterial,Vector3 as V} from 'three';
import type {Quality} from '../contracts';
import {Sculpt,tau,sin,cos} from '../theatre/vignetteSculpt';
import {solveTwoBoneIK,tagEvidence} from '../brigade/geom';
import {body,face,hips,leg,shoe,tail} from './tailor';
import {upper,fore} from './arms';

const unit=(x:number)=>Math.min(1,Math.max(0,Number.isFinite(x)?x:0));
const ease=(x:number)=>{x=unit(x);return x*x*(3-2*x)};
const down=new V(0,-1,0);
const thigh=.45,shin=.435;
const softMin=(a:number,b:number)=>Math.min(a,b)-Math.max(0,.018-Math.abs(a-b))**2/.072;

export function createCrossingPerson(role:'guest'|'runner',quality:Quality){
 const run=role==='runner',speed=run?3.08:1.12,cycle=run?.704:1.14,stance=run?.345:.607;
 const root=new Group(),travel=new Group();
 root.name='crossing_'+role;travel.name='stride';root.add(travel);
 // Sculpt's +Z faces the audience. Turn the complete local frame once.
 travel.rotation.y=Math.PI;
 const fabric=new MeshStandardMaterial({vertexColors:true,roughness:.83,side:DoubleSide});
 const parts:Mesh[]=[];
 function part(name:string,draw:(s:Sculpt)=>void,parent:Group|Mesh=travel){
  const s=new Sculpt(quality==='high');draw(s);
  const m=new Mesh(s.finish(),fabric);m.name=name;parent.add(m);parts.push(m);return m
 }
 const seat=part('pelvis',s=>hips(s,run)),chest=part('chest',s=>body(s,run)),head=part('head',s=>face(s,run));
 const legs=[-1,1].map(k=>{
  const label=k<0?'right_':'left_';
  const femur=part(label+'thigh',s=>leg(s,run,true)),calf=part(label+'shin',s=>leg(s,run,false));
  const boot=part(label+'boot',s=>shoe(s,run));
  const sleeve=part(label+'sleeve',s=>upper(s,run),chest);
  const hand=part(label+'fore',s=>fore(s,k,run),chest);
  const flap=part(label+'tail',s=>tail(s,k,run));
  const pole=new V(k*.043,0,1),ankle=new V(),hip=new V(),knee=new V(),axis=new V();
  function step(phase:number){
   const u=unit((phase-stance)/(1-stance)),swing=ease(u);
   const heel=run?-.115:-.19,up=run?.96:.66;
   const pitch=phase<stance?
    heel*(1-ease(phase/(run?.066:.108)))+up*ease((phase-stance*.62)/(stance*.38)):
    up+(run?.32:.18)*sin(Math.PI*unit(u/.58))-(up-heel)*ease((u-.19)/.68);
   const pivot=pitch>0?.19:-.075;
   const lift=(run?.245:.069)*sin(Math.PI*u)**2*(1+(run?.32:.31)*cos(Math.PI*u));
   const cushion=run?.078*ease((u-.47)/.31)*(1-ease((u-.78)/.215)):0;
   const z=(run?.281:.327)+speed*cycle*(swing-phase)+pivot*(1-cos(pitch));
   // Turn the toe out around the planted sole vertex. Its world
   // position must stay fixed during the roll from heel to toe.
   const yaw=k*((run?.009:.064)+.043*sin(Math.PI*u)**2);
   const heelRoll=pivot*(1-cos(pitch));
   boot.rotation.set(pitch,yaw,0,'YXZ');
   boot.position.set(k*((run?.071:.094)+.018*sin(Math.PI*u)**2)+heelRoll*sin(yaw),
     lift+cushion+pivot*sin(pitch),z+heelRoll*(cos(yaw)-1));
   ankle.set(0,.08,0).applyQuaternion(boot.quaternion).add(boot.position);
   hip.set(k*.089,0,0).applyQuaternion(seat.quaternion).add(seat.position);
   const reach=(thigh+shin)*.994;
   return ankle.y+Math.sqrt(Math.max(0,reach*reach-(hip.z-ankle.z)**2-(hip.x-ankle.x)**2))
  }
  function pose(t:number,phase:number,look:number,y:number){
   hip.y+=y;
   solveTwoBoneIK(hip,ankle,pole,thigh,shin,knee);
   femur.position.copy(hip);calf.position.copy(knee);
   femur.quaternion.setFromUnitVectors(down,axis.subVectors(knee,hip).normalize());
   calf.quaternion.setFromUnitVectors(down,axis.subVectors(ankle,knee).normalize());
   const beat=cos(tau*(phase-.033)),guard=run&&k>0?look:0;
   const pump=(run?.51:.025)+(run?.85:.305)*beat;
   // Fold a forward swing in toward the ribs. Turn the shielding hand
   // across the body only after the wrist has cleared the thigh.
   const tuck=run?ease((.31-pump)/.61)*(1-guard):0;
   const guardAcross=ease((guard-.16)/.80);
   const elbow=pump*(1-guard)-1.26*guard;
   sleeve.position.set(.193*k,.438+.016*guard,0);
   sleeve.rotation.set(elbow,0,k*((run?.218:.184)+.03*look-.041*guard-.121*tuck),'ZXY');
   hand.position.set(0,-.306,0).applyQuaternion(sleeve.quaternion).add(sleeve.position);
   const curl=run?1.39+.19*sin(tau*phase):k<0?.48:.32;
   hand.rotation.set((pump-curl)*(1-guard)-2.59*guard,-k*(.12+1.22*guardAcross+.23*tuck),k*(.108+.059*guard-.045*tuck),'YXZ');
   // Drag behind each thigh, with a phase lag in the outside pleat.
   const lag=sin(tau*(phase-.14));
   flap.position.set(k*.002,.112,-.126).applyQuaternion(chest.quaternion).add(chest.position);
   flap.rotation.set((run?.25:.169)+.10*lag+Math.max(0,hip.z-knee.z)*(run?1:1.98),
    seat.rotation.y*.44+k*.049*cos(tau*phase),k*(.02+.026*sin(t*6+k)),'YXZ')
  }
  return {step,pose}
 });
 tagEvidence(root,'Invented adult figures for the premiere and a premonition, not a record of attendance.');
 let dead=false;
 function apply(seconds:number,lookBack:number){
  if(dead)return;
  const t=Number.isFinite(seconds)?Math.max(0,Math.min(10,seconds)):0,look=unit(lookBack);
  const phase=(t/cycle+.087)%1,other=(phase+.5)%1,angle=tau*phase;
  travel.position.z=-speed*t;
  const sway=-sin(angle)*(run?.017:.033),twist=cos(angle)*(run?.145:.1);
  seat.position.set(sway,0,0);seat.rotation.set(0,twist,-.034*sin(angle),'YXZ');
  const a=legs[0].step(phase),b=legs[1].step(other);
  const natural=run?.905-.033*cos(2*(angle-tau*.123)):.934-.014*cos(2*angle);
  const y=softMin(softMin(natural,a),b);
  seat.position.y=y;
  const lean=run?.236+.025*cos(2*angle):.046+.013*sin(t*3.2);
  chest.position.copy(seat.position);
  chest.rotation.set(lean,-twist-.575*look,.035*sin(angle)-.015*look,'XYZ');
  head.position.set(0,.706,.055).applyQuaternion(chest.quaternion).add(chest.position);
  head.rotation.set((run?.054:.014)+.024*sin(2*angle)-.08*look,
   -2.018*look-(run?0:1.16)*look*(1-look)**2-.041*cos(angle-.37),.027*sin(angle)-.077*look,'YXZ');
  legs[0].pose(t,phase,look,y);legs[1].pose(t,other,look,y)
 }
 function dispose(){
  if(dead)return;
  dead=true;root.removeFromParent();root.clear();
  for(const m of parts)m.geometry.dispose();
  fabric.dispose()
 }
 apply(0,0);
 return {root,apply,dispose}
}
