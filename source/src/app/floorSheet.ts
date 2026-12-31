import {walkTarget,type WalkTarget} from '../walkTarget';
import {finds,sightLine,type Find} from './inspection';
import {walkBounds,entrances,type Walk,type WalkRoom} from './walk';

export type Spot={x:number;z:number};
export type Stop=Spot&({type:'trace';find:Find}|{type:'gate';to:string;index:number});
export type Aim=Stop|(Spot&{type:'floor'});
export type Preview=WalkTarget&{other?:string};

export function roomStops(w:Walk):Stop[]{
 const t=w.tour;
 const stations=t?t.links(w):entrances(w.room).map(e=>({x:e.x,z:e.z,to:w.room+'/'+e.id}));
 return [
  ...finds.filter(f=>f.room===w.room).map(f=>{const {x,z}=t?.point(f)??f;return {type:'trace' as const,find:f,x,z}}),
  ...stations.map(({x,z,to},index)=>({type:'gate' as const,index,to,x,z}))
 ]
}

const distance=(p:Spot,q:Spot)=>Math.hypot(p.x-q.x,p.z-q.z);
function route(w:Walk,p:Aim,start:Spot=w){
 if(p.type==='trace'){
  const f=p.find;
  return w.routeNear(p,f.radius,(x,z)=>sightLine(w,f,x,z,true),start)
 }
 return w.routeNear(p,.15,()=>true,start)
}
// These are starts on the same survey, not passages across the room.
// No marker can move the observer until they explicitly take this option.
function otherEntry(w:Walk,p:Aim){
 const starts=entrances(w.room).map((e,i)=>({id:e.id,from:w.startAt(i)}))
   .sort((a,b)=>distance(a.from,p)-distance(b.from,p));
 for(const {id,from} of starts)
  if(distance(from,w)>.05&&route(w,p,from))return w.room+'/'+id
}
export function previewRoute(w:Walk,p:Aim):Preview{
 const t=w.tour;
 if(t?.replay||w.watch)return {kind:'outside'};
 if(p.type==='trace'){
  if(p.find.room!==w.room)return {kind:'outside'};
  const path=route(w,p);
  if(!path)return {kind:'disconnected',other:otherEntry(w,p)};
  if(!path.length)return {kind:'here'};
  return {kind:'clear',path,length:path.reduce((d,q,i)=>d+distance(q,i?path[i-1]:w),0)}
 }
 if(p.type==='gate'){
  if(t){
   const gate=t.links(w)[p.index];
   if(!gate||gate.to!==p.to||distance(gate,p)>.001)return {kind:'outside'};
   if(t.link(w)===gate)return {kind:'here'}
  }else{
   const e=entrances(w.room)[p.index];
   if(!e||p.to!==w.room+'/'+e.id||distance(e,p)>.001)return {kind:'outside'}
  }
 }
 const result=walkTarget(w,p.x,p.z);
 return result.kind==='disconnected'?{...result,other:otherEntry(w,p)}:result
}

export function followPlan(w:Walk,p:Aim,steady:boolean,fromEntry?:string){
 // Resolve again at confirmation. A change of layer can move a trace,
 // cover the chosen spot, or even move the observer onto clear ground.
 if(w.watch||w.tour?.replay)return false;
 const aim=p.type==='trace'?{...p,...(w.tour?.point(p.find)??p.find)}:p;
 const preview=previewRoute(w,aim);
 if(preview.kind==='disconnected'&&preview.other&&preview.other===fromEntry)
  return w.visit(preview.other)?'entry':false;
 if(preview.kind!=='here'&&preview.kind!=='clear')return false;
 if(aim.type==='trace'){
  if(w.tour)w.tour.approach(w,aim.find,steady);
  else if(!w.approach(aim.find,aim.find.radius,(x,z)=>sightLine(w,aim.find,x,z,true),steady))return false
 }else if(aim.type==='gate'&&!w.tour){
  if(!w.walkTo(preview.kind==='clear'?preview.path:[],steady,aim.index))return false
 }else if(preview.kind==='clear'){
  if(!w.walkTo(preview.path,steady))return false
 }else if(aim.type==='gate')w.tour!.enter();
 return 'walk'
}

/** One uniform metre scale per local set. Include objects on the walls
 * just outside the walkable strip. The original origin stays unchanged. */
export function roomProjection(k:WalkRoom,width:number,height:number){
 const [a,b,c,d]=walkBounds(k);
 const pad=k==='forecourt'?1.1:k==='foyer'?1.2:['vestibule','backstage','dance'].includes(k)?.95:.45;
 const unit=Math.max(.001,Math.min((width-30)/(c-a+2*pad),(height-30)/(d-b+2*pad)));
 const dx=(width-(c+a)*unit)*.5,dy=(height-(b+d)*unit)*.5;
 const project=(x:number,z:number):[number,number]=>[dx+unit*x,dy+unit*z];
 const unproject=(x:number,y:number):Spot=>({x:(x-dx)/unit,z:(y-dy)/unit});
 return {project,unproject,unit,width,height}
}
export type Projection=ReturnType<typeof roomProjection>;
