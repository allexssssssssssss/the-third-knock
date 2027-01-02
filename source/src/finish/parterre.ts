import * as T from 'three';
import {SITE,type Quality,type View} from '../contracts';
import {Stock} from '../stalls/joinery';
import {pitBack,flatEnd} from './pitBack';
import {chairBack,chairSeat} from './numberedChairs';
import {benchTextiles} from '../stalls/weave';
import {noise} from '../stalls/plan';
import {bindBenchSurface,scorch} from './scorch';
import {Assembly,release} from './assembly';
import {rows,seats,ordinate,type Cell} from './survey';
import {ease,clamp} from '../director/math';

type Point=[number,number,number];
// The horizontal strips meet from one module to the next. The first
// ranks have partitions. The pit itself is a continuous low banquette.
function support(t:Stock,divided:boolean,high:boolean,x:number){
 const c=divided?0x956139:0x895638;
 // The rear leg continues to the crest rail. Both feet have flat soles.
 t.rail([x,0,-.126],[x,.385,-.125],.068,.056,0x693b23,1.22);
 t.rail([x,0,.115],[x,.755,.184],.072,.052,c,1.19);
 if(high){
  t.rail([x,.107,-.111],[x,.236,.131],.049,.035,c);
  t.rail([x,.348,-.164],[x,.348,.164],.086,.08,0x66381f);
 }
 if(!divided)return;
 // The end of a divided bank carries an arm too. The little brass collar
 // sits around the tenon, well below the cap touched by the hand.
 t.rail([x,.37,-.127],[x,.546,-.139],.083,.049,c,.78);
 t.rail([x,.546,-.172],[x,.558,.174],.096,.036,0xb77a40);
 if(high){
  t.rail([x,.564,-.164],[x,.576,.17],.082,.012,0xdd9c54);
  t.rail([x,.502,-.136],[x,.514,-.137],.082,.053,0xeab960);
  t.rail([x,.294,-.125],[x,.317,-.125],.095,.078,0x854424)
 }
}
export function benchSpan(divided:boolean,high:boolean){
 const timber=new Stock(),pad=new Stock();
 const rail=(y:number,z:number,h:number,d:number,color:number,y2=y)=>
  timber.rail([-.502,y,z],[.502,y2,z],h,d,color,1,true);
 const c=divided?0x956139:0x895638;
 rail(.327,-.13,.103,.052,0x60321c);rail(.38,.002,.065,.356,c);
 if(high)rail(.361,-.181,.018,.014,0xe7ad6a);
 if(!divided)pitBack(timber,high);
 // One joint shared between neighbours, with the other end completed
 // only at the end of a physical run (including one-seat wings).
 support(timber,divided,high,-.5);
 if(high){
  rail(.144,.098,.036,.029,0x5d331b);
  if(!divided)rail(.543,.157,.009,.026,0xaa6536)
 }
 if(divided){
  chairBack(timber,pad,high);chairSeat(pad,high);
  return [timber.finish(),pad.finish()]
 }
 // Individual upholstery on a common bearer. The centre strip retains
 // the measured slope used by the flame roots and the seated cast.
 const cushion=(x:number,drop:number):Point[]=>[
  [x,.383,-.159+drop],[x,.404,-.18+drop],[x,.433-drop*.55,-.177+drop],
  [x,.451-drop,-.142+drop],[x,.456-drop,.119-drop],[x,.436-drop*.55,.153-drop],[x,.39,.154-drop]
 ];
 const uv=([x,y,z]:Point):[number,number]=>[.5+x*.618,(z+.29)*2.12+y];
 const end=([,y,z]:Point):[number,number]=>[.5+z*1.52,(y-.35)*2.07];
 const points=[cushion(-flatEnd,0),cushion(flatEnd,0)];
 if(high){points.unshift(cushion(-.46,.008));points.push(cushion(.46,.008))}
 points.unshift(cushion(-.485,.031));points.push(cushion(.485,.031));
 pad.skin(points,high?[0x703a31,0xeead8f,0xffd6b2,0xffd6b2,0xeead8f,0x703a31]:
  [0x8b4830,0xffd2b1,0xffd2b1,0x8b4830],uv);
 pad.close([...points[0]].reverse(),[-.485,.404,0],0x915043,end);
 pad.close(points[points.length-1],[.485,.404,0],0x915043,end);
 return [timber.finish(),pad.finish()]
}
const vector=new T.Vector3(),euler=new T.Euler(0,0,0,'YXZ'),quat=new T.Quaternion(),size=new T.Vector3();
const framePose=new T.Matrix4(),padPose=new T.Matrix4(),contactPose=new T.Matrix4();
type End={mesh:T.InstancedMesh;surface:ReturnType<typeof bindBenchSurface>;indices:number[]};
type Batch={array:Cell[];surface:ReturnType<typeof bindBenchSurface>;wood:T.InstancedMesh;velvet:T.InstancedMesh;shade:T.InstancedMesh;end:End};
export function failure(c:Cell,lamp:number,hall:number){
 const radius=Math.hypot(c.x,c.z-SITE.lamp[2]),n=noise(c.id+59);
 const impact=radius<1.83?ease(.922+.043*Math.min(1,radius),.999,lamp)*(1-ease(1.27,1.83,radius)):0;
 const damage=ease(.13+.42*n+.007*c.z,.67+.29*n,hall);
 return Math.max(impact,damage)
}

export function benchCells(split:boolean){
 return seats.filter(c=>split===(c.row.kind==='stalls'||c.row.kind==='wing'))
}

/** Reproduce a bench pose without touching a live instance buffer. */
export function benchPose(c:Cell,lamp:number,hall:number,frame:T.Matrix4,pad:T.Matrix4,contact?:T.Matrix4){
 const a=failure(c,lamp,hall);
 const s=noise(7+c.id),dir=Math.sign(c.x),rad=Math.hypot(c.x,c.z-SITE.lamp[2]);
 const sx=c.x+dir*a*(rad<1.8?.09+.26*s:.018+.072*s);
 const sz=c.z+Math.sign(c.z-SITE.lamp[2])*a*(.035+.107*s);
 const intact=Math.max(.1,1-a*(.87+.04*s));
 const sy=c.y+a*(.059+.029*s);
 quat.setFromEuler(euler.set(a*(s-.5)*.38,c.yaw+a*(s-.5)*.45,a*(s-.5)*.26));
 vector.set(sx,sy,sz);size.set(c.w,intact,1-.22*a);
 frame.compose(vector,quat,size);
 size.y*=1-.62*a;pad.compose(vector,quat,size);
 if(contact){
  vector.y=c.y+.021;size.set(c.w,1,1);
  quat.setFromEuler(euler.set(c.row.kind==='pit'?-.025:0,c.yaw,0));
  contact.compose(vector,quat,size)
 }
}

export class Parterre{
 root=new T.Group();
 private maps:ReturnType<typeof benchTextiles>;
 private batches:Batch[]=[];
 private wood:T.MeshStandardMaterial;
 private velvet:T.MeshStandardMaterial;
 private deck:T.MeshStandardMaterial;
 private doors=new T.Uniform(0);
 private upholster=new T.Uniform(new T.Vector4());
 private priorLamp=-1;private priorHall=-1;
 private old:T.Object3D[];
 constructor(theatre:T.Group,q:Quality){
  const high=q==='high',maps=this.maps=benchTextiles(high);
  this.root.name='debret_parterre';
  this.old=['stalls_seat_frames','stalls_seat_cushions','broken_seats'].map(k=>theatre.getObjectByName(k)!);
  this.wood=new T.MeshStandardMaterial({map:maps.wood,roughness:.61,side:T.DoubleSide,vertexColors:true});
  this.wood.name='debret_bench_rail';
  this.velvet=new T.MeshStandardMaterial({map:maps.velvet,roughness:.86,vertexColors:true,side:T.DoubleSide});
  this.velvet.name='debret_bench_cloth';
  scorch(this.wood,false,this.doors,this.upholster);scorch(this.velvet,true,this.doors,this.upholster);
  this.deck=new T.MeshStandardMaterial({roughness:.85});
  const dark=new T.MeshBasicMaterial({map:maps.shade,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const feet=new T.PlaneGeometry(1.75,.7).rotateX(-Math.PI/2);
  const timber=new Assembly();
  // A shallow rake behind the numbered rows, then four risers.
  timber.box(0,-1.016,11.66,12.69,.207,8.16,0x74452d,-Math.atan(.014/.553));
  for(const r of rows.filter(x=>x.kind==='amphitheatre')){
   for(let i=-9;i<9;i++){
    const dx=r.end/9,x=(i+.5)*dx,z=ordinate(r,x);
    timber.box(x,(SITE.floor+r.y)/2-.012,z,dx+.1,r.y-SITE.floor,.726,0x815034,0,Math.atan(2*.026*x));
   }
  }
  this.root.add(timber.build('raked_boards',this.deck));
  for(const split of [false,true]){
   const [frame,pad]=benchSpan(split,high),array=benchCells(split);
   const wood=new T.InstancedMesh(frame,this.wood,array.length);
   const velvet=new T.InstancedMesh(pad,this.velvet,array.length);
   const shade=new T.InstancedMesh(feet,dark,array.length);
   const label=split?'numbered_stalls':'continuous_benches';
   wood.name=label+'_joinery';velvet.name=label+'_upholstery';shade.name=label+'_contact';
   const indices=array.flatMap((c,i)=>c.rightEnd?[i]:[]);
   const stop=new Stock();support(stop,split,high,.5);
   const ends=new T.InstancedMesh(stop.finish(),this.wood,indices.length);
   ends.name=label+'_terminal';
   for(const o of [wood,velvet,shade,ends]){o.frustumCulled=false;o.receiveShadow=true;o.instanceMatrix.setUsage(T.DynamicDrawUsage)}
   for(let i=0;i<array.length;i++){
    const variation=.884+.075*noise(array[i].row.id*41+3)+.083*noise(array[i].id*367+1);
    velvet.setColorAt(i,new T.Color().setScalar(variation));wood.setColorAt(i,new T.Color().setScalar(variation))
   }
   const surface=bindBenchSurface(array,frame,pad);
   const color=new T.Color();
   indices.forEach((i,j)=>{wood.getColorAt(i,color);ends.setColorAt(j,color)});
   const end={mesh:ends,surface:bindBenchSurface(indices.map(i=>array[i]),ends.geometry),indices};
   this.batches.push({wood,velvet,shade,array,surface,end});this.root.add(wood,velvet,shade,ends)
  }
  this.root.traverse(o=>Object.assign(o.userData,{evidence:'estimate',basis:'Debret PLANS GF 227 f19. Projected arcs, Cavos pp.43-44. Joinery, fabric and breakage imagined.'}));
 }
 apply(v:View,field?:Float32Array,lamps=0){
  for(const o of this.old)o.visible=false;
  this.root.visible=v.era!=='dismantled'&&v.era!=='timber'&&v.build>=.75;
  if(!this.root.visible)return;
  const lamp=v.fall.lamp,hall=v.era==='ruin'?1:v.fall.hall;
  const soot=clamp(v.soot.hall);
  const night=v.era==='night',live=night?clamp(v.soot.stage*.74+v.soot.hall*.44):0;
  this.upholster.value.set(live,1-clamp(v.fall.lamp),v.era==='ruin'?1:0,soot);
  this.doors.value=v.device&&field?lamps*1.72:0;
  this.deck.color.setScalar(1-soot*.86);this.wood.color.setScalar(1-soot*(field ? .48 : .87));
  this.velvet.color.setRGB(.62,.61,.67).multiplyScalar(1-soot*(field ? .56 : .968));
  this.wood.roughness=.58+soot*(field ? .23 : .4);
  // The other side can have exactly the same deformations and different fuel.
  for(const b of this.batches){b.surface(field);b.end.surface(field)}
  if(this.priorHall===hall&&this.priorLamp===lamp)return;
  this.priorHall=hall;this.priorLamp=lamp;
  for(const {array,wood,velvet,shade,end} of this.batches){
   for(let i=0;i<array.length;i++){
    benchPose(array[i],lamp,hall,framePose,padPose,contactPose);
    wood.setMatrixAt(i,framePose);velvet.setMatrixAt(i,padPose);shade.setMatrixAt(i,contactPose)
   }
   // Use the very same instance transform, even when the seat collapses.
   end.indices.forEach((i,j)=>{wood.getMatrixAt(i,framePose);end.mesh.setMatrixAt(j,framePose)});
   for(const o of [wood,velvet,shade,end.mesh])o.instanceMatrix.needsUpdate=true
  }
 }
 dispose(){release(this.root);for(const m of Object.values(this.maps))m.dispose()}
}
