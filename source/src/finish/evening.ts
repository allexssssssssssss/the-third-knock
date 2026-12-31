import {Group,Mesh} from 'three';
import {identify,release} from './assembly';
import {horseshoeRightX,HALL_PLAN} from '../theatre/geometry';
import {seats} from './survey';
import {seeded} from '../director/math';
import type {Quality,View} from '../contracts';
import {AudienceBatch,spectatorCloth} from './audience';

/** Original spectators. Occupancy and costume draws are independent, so
 * changing quality leaves every shared seat and its guest in place. */
export class Evening {
 root=new Group();
 private clock={value:0};
 private queued=false;
 private disposed=false;
 constructor(_theatre:Group,private readonly quality:Quality,deferred=false){
  this.root.name='performance_evening';
  if(deferred)this.root.visible=false;
  else this.prepare()
 }
 /** People are present only during the performance. A seek may reach
  * the scene ahead of the idle callback. Both paths build the same group. */
 plan(){
  if(this.disposed||this.queued||this.root.children.length)return;
  this.queued=true;
  const work=()=>{this.queued=false;this.prepare()};
  if(typeof requestIdleCallback==='function')requestIdleCallback(work,{timeout:1600});
  else setTimeout(work,120)
 }
 private prepare(){
  if(this.disposed||this.root.children.length)return;
  const q=this.quality;
  const high=q==='high',occupy=seeded(18210816);
  const groups=[new AudienceBatch(high),new AudienceBatch(high),new AudienceBatch(high)];
  for(const place of seats){
   if(occupy()<(high?.18:.46))continue;
   const {x,y,z,id,yaw,row}=place,rnd=seeded(18731028+id*13961);
   const aim=Math.atan2(x,z+3.45);
   const extra=row.kind==='stalls'||row.kind==='wing';
   groups[z<10.5?0:1].add(x,y,z,Math.PI+yaw*.59+aim*.41+(rnd()-.5)*.16,rnd,
     (high&&extra)||row.kind==='wing')
  }
  // Keep the two acting bays and the family rail free, and leave a clear
  // margin on both sides of each loge divider. No extra seats in the aisles.
  const {flankStartZ,centerZ,rearRadiusZ}=HALL_PLAN;
  for(let tier=0;tier<4;tier++)for(const side of [-1,1]){
   const off=[0,.18,.36,.52][tier],y=[3.10,6.22,9.32,12.42][tier];
   for(let bay=0;bay<4;bay++){
    if((!tier&&bay<2)||(tier===1&&side>0&&!bay))continue;
    for(let seat=0;seat<2;seat++){
     const rnd=seeded(23035+tier*437167+side*15613+bay*119879+seat*233939);
     const near=tier===0&&side<0&&bay===2;
     if(near?seat===0:rnd()<(high?.22:.39))continue;
     const t=(bay+.31+seat*.38)/4;
     const z=flankStartZ+(centerZ-flankStartZ)*t-(near?.14:0);
     const x=side*horseshoeRightX(z,off+.48+.12*rnd());
     groups[2].add(x,y+(near?.038:.04)+rnd()*.071,z,Math.PI+Math.atan2(x,z*.65)-side*.11,rnd,near,true)
    }
   }
   const bays=high?10:7;
   for(let bay=0;bay<bays/2;bay++){
    if(2*bay+1===bays&&side<0)continue;
    const rnd=seeded(414393+side*16181+tier*347477+bay*278207);
    if(rnd()<.26)continue;
    const a=(bay+.5)*Math.PI/bays;
    const z=centerZ+(rearRadiusZ+off+.60)*Math.sin(a);
    const x=side*(HALL_PLAN.baseHalfWidth+off+.60)*Math.cos(a);
    groups[2].add(x,y+.057,z,Math.PI+Math.atan2(x,z),rnd,false,true)
   }
  }
  const velvet=spectatorCloth(this.clock);
  groups.forEach((batch,i)=>{
   const g=new Group();g.name='performance_company_'+i;
   const mesh=new Mesh(batch.finish(),velvet);mesh.name='evening_spectators';
   mesh.userData.spectators=batch.count;mesh.receiveShadow=true;
   g.add(mesh);this.root.add(g)
  });
  identify(this.root,'fictional-opening-night')
 }
 apply(v:View,story:boolean){
  this.root.visible=story&&v.era==='opera'&&v.time>=38.44&&v.time<55&&v.build>=.75
   &&Math.max(v.fall.stage,v.fall.hall,v.fall.lamp,v.fall.roof)<.05;
  if(this.root.visible){this.prepare();this.clock.value=v.time}
 }
 dispose(){this.disposed=true;release(this.root)}
}
