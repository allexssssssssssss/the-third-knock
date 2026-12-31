import {Box3,DoubleSide,DynamicDrawUsage,Group,Matrix4,Mesh,MeshBasicMaterial,
 MeshStandardMaterial,Vector3,type BufferAttribute,type BufferGeometry} from 'three';
import type {Quality} from '../contracts';
import {ease,lerp,pulse} from '../director/math';
import {Sculpt,type Joint} from '../theatre/vignetteSculpt';
import {identify,release} from '../finish/assembly';
import {seating,type Patron,type Phase} from './plan';
import {above,below,folded,portrait} from './forms';
import {Reader} from './device';

export type EveningAudience={
 readonly root:Group;
 apply(phase:Phase,t:number):void;
 dispose():void;
};

class Listener{
 private coat:Joint;
 private gaze:Joint;
 private reader?:Reader;
 private upper=new Matrix4();
 private shift=new Matrix4();
 private glow?:{from:number;original:Float32Array;target:BufferAttribute;factor:Float32Array};
 readonly section:{seat:number;from:number;body:number;head:number;grip:number;end:number};
 constructor(private p:Patron,s:Sculpt,glass:Sculpt,high:boolean){
  const {cell:c,band}=p;
  const distant=c.x>4.5||c.z>10.9||c.x< -3.2&&c.z>8.35;
  const d=high?(band>=2?band+1:band===1&&!distant?2:band):band===3?3:band===2?1:0;
  const from=s.count;
  below(s,p,d);
  s.transform(from,p.frame);
  const body=s.count;
  s.frame=glass.frame=this.upper;
  this.coat=s.joint(()=>{
   above(s,p,d);folded(s,p,d,-1);
   if(!p.cue)folded(s,p,d,1)
  });
  const head=s.count;
  this.gaze=s.joint(()=>portrait(s,p,d));
  const grip=s.count;
  if(p.cue)this.reader=new Reader(p,s,glass,high);
  this.section={seat:p.cell.id,from,body,head,grip,end:s.count}
 }
 bind(g:BufferGeometry,glass:BufferGeometry){
  if(!this.reader)return;
  this.reader.bind(glass);
  const {head,grip,end}=this.section,target=g.attributes.color as BufferAttribute;
  const original=new Float32Array(target.array.slice(3*head,3*end));
  const factor=new Float32Array(end-head);
  const position=g.attributes.position;
  for(let i=head;i<end;i++){
   // Small cool bounce on the chin and the fingers. Exclude hair and dark cloth.
   const warm=original[3*(i-head)]>.14;
   factor[i-head]=warm?(i<grip?ease(-.035,.09,position.getZ(i))*ease(.067,-.072,position.getY(i)):.39):0
  }
  this.glow={from:head*3,original,target,factor};
  target.setUsage(DynamicDrawUsage)
 }
 move(phase:Phase,t:number){
  const p=this.p,short=phase==='glimpse',s=t*(1.17+.54*p.bob)+p.phase;
  const breath=Math.sin(s),life=Math.cos(s*.46);
  const ready=short?ease(.54+p.delay,2+p.delay,t):ease(12.12+p.delay,14.4+p.delay,t);
  const strike=short?0:pulse(19.15+p.delay*.25,19.36+p.delay*.33,19.62+p.delay,21.14+p.delay,t);
  const quiet=1-.46*ready;
  const bend=quiet*(.014*breath+.026*life)-.022*strike;
  this.shift.makeRotationX(bend).setPosition(.005*life*quiet,.453*(1-Math.cos(bend))+.003*breath,
    -.453*Math.sin(bend));
  this.upper.multiplyMatrices(p.frame,this.shift);
  this.coat.turn(0,0,0);
  this.reader?.apply(phase,t);
  const lift=this.reader?this.reader.fold:1;
  const talking=p.aside*(1-ready)*(.56+.44*Math.sin(s*.64));
  const yaw=lerp(.052,p.aim+talking+.038*life*quiet,lift);
  const pitch=lerp(.629+.042*life,-.136+p.twist*.16+.043*breath*quiet-.079*strike,lift);
  this.gaze.turn(p.shift,p.head+.003*breath,p.front+.035+.022*(1-lift),
    yaw,pitch,p.twist*.132+.017*life);
  if(this.glow&&this.reader){
   const {from,original,target,factor}=this.glow;
   const level=this.reader.strength*(1-lift);
   for(let i=0,j=0;i<factor.length;i++,j+=3){
    const l=level*factor[i];
    target.array[from+j]=original[j]+.066*l;
    target.array[from+j+1]=original[j+1]+.131*l;
    target.array[from+j+2]=original[j+2]+.245*l
   }
   target.needsUpdate=true
  }
 }
}

function bounds(g:BufferGeometry){
 // Animated sections start in local coordinates. Bound all seated poses,
 // including the upper risers, instead of culling against the bind pose.
 g.boundingBox=new Box3(new Vector3(-6.62,-1.05,3.8),new Vector3(6.62,1.31,18.3));
 g.boundingBox.getBoundingSphere(g.boundingSphere!)
}

export function createEveningAudience(_theatre:Group,q:Quality):EveningAudience{
 // RoomSet replaces the original theatre chairs with the Debret modules.
 // Read the same survey, keeping the host's upholstery and 1821 cast untouched.
 const root=new Group();
 root.name='restored_evening_audience';root.visible=false;
 const people=seating(),high=q==='high';
 const cloth=new MeshStandardMaterial({roughness:.88,side:DoubleSide,vertexColors:true});
 cloth.name='present_wool_and_skin';
 const panel=new MeshBasicMaterial({side:DoubleSide,vertexColors:true,toneMapped:false});
 panel.name='present_display_glass';
 const lightbox=new Sculpt(true);
 const groups=[false,true].map(rear=>{
  const model=new Sculpt(true);
  const list=people.filter(p=>(p.cell.row.id>10&&!p.cue)===rear).map(p=>new Listener(p,model,lightbox,high));
  const g=model.finish();
  bounds(g);
  const mesh=new Mesh(g,cloth);
  mesh.name=rear?'today_rear_rows':'today_front_rows';
  mesh.receiveShadow=true;mesh.userData.cells=list.map(l=>l.section);
  root.add(mesh);
  return {list,mesh}
 });
 const led=lightbox.finish();bounds(led);
 (led.attributes.color as BufferAttribute).setUsage(DynamicDrawUsage);
 const phones=new Mesh(led,panel);
 phones.name='today_handsets';root.add(phones);
 for(const {list,mesh} of groups)for(const listener of list)listener.bind(mesh.geometry,led);
 identify(root,'Invented modern audience seated in the restored theatre. Debret cells from RoomSet.');
 let disposed=false;
 function apply(phase:Phase,seconds:number){
  if(disposed)return;
  root.visible=phase!=='off';
  if(!root.visible)return;
  const t=Number.isFinite(seconds)?Math.max(0,Math.min(phase==='glimpse'?4.45:24,seconds)):0;
  for(let i=0;i<groups.length;i++){
   const {list,mesh}=groups[i];
   mesh.visible=!i||phase==='house';
   for(let j=0;j<list.length;j++)list[j].move(phase,t)
  }
 }
 function dispose(){
  if(disposed)return;
  disposed=true;root.visible=false;
  release(root);root.clear();groups.length=0
 }
 return {root,apply,dispose}
}
