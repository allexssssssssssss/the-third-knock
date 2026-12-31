import {walkBounds,walkable,type Walk} from '../app/walk';
import {roomProjection,type Aim,type Preview,type Projection,type Spot,type Stop} from '../app/floorSheet';
import {drawPlanInk} from '../planInk';
import {drawBlockedInk} from '../planDebris';

type Pen=CanvasRenderingContext2D;
const tau=Math.PI*2;
const amber='#ac521e',teal='#175058',indigo='#132e46',cream='#fff0cc',red='#982b1b';
export function focusPlate(w:Walk,width:number,height:number,zoom:number,center:Spot):Projection{
 const fit=roomProjection(w.room,width,height);
 if(zoom===1)return fit;
 const [left,top,right,bottom]=walkBounds(w.room),unit=fit.unit*zoom;
 function middle(a:number,b:number,q:number,pixels:number){
  const half=Math.max(0,pixels*.5-24)/unit;
  return b-a<2*half?(a+b)*.5:Math.min(b-half,Math.max(a+half,q))
 }
 const cx=middle(left,right,center.x,width),cz=middle(top,bottom,center.z,height);
 const project=(x:number,z:number):[number,number]=>[width*.5+(x-cx)*unit,height*.5+(z-cz)*unit];
 const unproject=(x:number,y:number)=>({x:cx+(x-width*.5)/unit,z:cz+(y-height*.5)/unit});
 return {project,unproject,width,height,unit}
}
export function clearPlate(canvas:HTMLCanvasElement,p:Projection):Pen{
 const ratio=Math.max(1.25,Math.min(2,window.devicePixelRatio||1));
 const x=Math.ceil(p.width*ratio),y=Math.ceil(p.height*ratio);
 if(canvas.width!==x||canvas.height!==y){canvas.width=x;canvas.height=y}
 const c=canvas.getContext('2d')!;
 c.setTransform(x/p.width,0,0,y/p.height,0,0);c.clearRect(0,0,p.width,p.height);
 c.lineJoin='round';c.lineCap='round';return c
}
// Fill runs of clear floor in one compound path, leaving furniture,
// voids and the occupied centre of the auditorium in the darker wash.
export function ground(c:Pen,w:Walk,p:Projection){
 const {width,height,project,unit}=p;
 const [a,b,d,e]=walkBounds(w.room);
 const narrow=w.room==='forecourt'&&!!w.tour?.fallenShelter;
 const [x0,y0]=project(a,b),[x1,y1]=project(d,e),[ox,oy]=project(0,0);
 const start=Math.max(0,x0),end=Math.min(width,x1);
 const step=unit<16?.85:unit<40?1.1:1.75;
 c.save();
 c.fillStyle='#fffae5';c.beginPath();
 for(let y=Math.max(0,y0);y<Math.min(height,y1);y+=step){
  const z=(y+step*.5-oy)/unit;
  let from=-1;
  for(let x=start;x<end;x+=step){
   const at=(x+step*.5-ox)/unit;
   if(walkable(w.room,at,z)&&(!narrow||w.tour!.permits(w.room,at,z))){
    if(from<0)from=x
   }else if(from>=0){c.rect(from,y,x-from,step+.03);from=-1}
  }
  if(from>=0)c.rect(from,y,end-from,step+.03)
 }
 c.fill();
 c.lineWidth=.6;c.strokeStyle='#603f1e28';c.beginPath();
 const grid=unit>55?.5:unit>18?1:2;
 for(let x=Math.ceil(a/grid)*grid;x<=d;x+=grid){c.moveTo(...project(x,b));c.lineTo(...project(x,e))}
 for(let z=Math.ceil(b/grid)*grid;z<=e;z+=grid){c.moveTo(...project(a,z));c.lineTo(...project(d,z))}
 c.stroke();c.restore();
 drawPlanInk(c,w.room,project,unit,narrow);
 const t=w.tour;
 return !!t&&!t.before&&drawBlockedInk(c,w.room,t.run,project,unit)
}

function dot(c:Pen,x:number,y:number,r:number){
 c.beginPath();c.arc(x,y,r,0,tau)
}
function cross(c:Pen,x:number,y:number,r:number){
 c.beginPath();c.moveTo(x-r,y-r);c.lineTo(x+r,y+r);c.moveTo(x+r,y-r);c.lineTo(x-r,y+r)
}
function ink(c:Pen,colour:string,width:number){
 c.lineWidth=width+2.6;c.strokeStyle=cream;c.stroke();
 c.lineWidth=width;c.strokeStyle=colour;c.stroke()
}
function badge(c:Pen,w:Walk,s:Stop,x:number,y:number,size:number){
 const isTrace=s.type==='trace';
 const closed=!isTrace&&!!w.tour&&!w.tour.permits(w.room,s.x,s.z);
 c.save();c.translate(x,y);
 if(isTrace){
  dot(c,0,0,size);c.fillStyle=amber
 }else{
  c.beginPath();c.rect(-size,-size,2*size,2*size);c.fillStyle=closed?red:teal
 }
 c.strokeStyle=cream;c.lineWidth=3.3;c.stroke();c.fill();
 c.lineWidth=1.6;c.strokeStyle=cream;
 if(closed){cross(c,0,0,.47*size);c.stroke()}
 else if(isTrace){
  if(w.tour?.found.has(s.find.id)){
   c.beginPath();c.moveTo(-size*.56,0);c.lineTo(-size*.16,size*.42);c.lineTo(size*.59,-size*.46);c.stroke()
  }else{
   dot(c,0,0,size*.38);c.fillStyle=cream;c.fill()
  }
 }else{
  c.font='700 '+Math.max(10,Math.round(size*1.52))+'px Arial, sans-serif';
  c.textAlign='center';c.textBaseline='middle';c.fillStyle=cream;c.fillText(String(s.index+1),0,.5)
 }
 c.restore()
}
const radius=(p:Projection)=>Math.min(p.width,p.height)<250?6.1:Math.min(p.width,p.height)<380?7.2:9.2;
// If a mark is directly underfoot, put its label on a short leader.
// Pointer hit testing uses these same endpoints at every zoom level.
export function locateMark(w:Walk,p:Projection,s:Stop){
 const [x,y]=p.project(w.x,w.z),[u,v]=p.project(s.x,s.z),r=radius(p);
 if(Math.hypot(u-x,v-y)>r+10)return {u,v,tx:u,ty:v};
 const dx=u>p.width*.5?-1:1;
 return {u,v,tx:u+(r+18)*dx,ty:v>p.height*.5?v-11:v+11}
}

export function markings(c:Pen,w:Walk,p:Projection,stops:Stop[],aim?:Aim,result?:Preview){
 const {width,height,project}=p,[x,y]=project(w.x,w.z);
 const reach=Math.min(width,height);
 const r=radius(p);
 c.save();
 if(result?.kind==='clear'){
  c.beginPath();c.moveTo(x,y);
  for(const q of result.path)c.lineTo(...project(q.x,q.z));
  c.strokeStyle=cream;c.lineWidth=5.6;c.stroke();
  c.setLineDash([6,4]);c.lineWidth=3;c.strokeStyle=indigo;c.stroke();c.setLineDash([]);
  const end=result.path[result.path.length-1];
  dot(c,...project(end.x,end.z),3.7);c.fillStyle=indigo;c.fill()
 }
 for(const s of stops){
  const {u,v,tx,ty}=locateMark(w,p,s);
  if(u!==tx||v!==ty){
   c.beginPath();c.moveTo(u,v);c.lineTo(tx,ty);ink(c,s.type==='trace'?amber:teal,1.3)
  }
  badge(c,w,s,tx,ty,r)
 }
 if(aim){
  const label=aim.type==='floor'?null:locateMark(w,p,aim);
  const [u,v]=label?[label.tx,label.ty]:project(aim.x,aim.z);
  const ok=result?.kind==='clear'||result?.kind==='here';
  const a=aim.type==='floor'?r:r+4.3;
  dot(c,u,v,a);ink(c,ok?indigo:red,2);
  if(!ok&&aim.type==='floor'){cross(c,u,v,r*.56);ink(c,red,2)}
  if(ok&&aim.type!=='floor'&&result?.kind==='clear'){
   const tip=result.path[result.path.length-1];
   const [tx,ty]=project(tip.x,tip.z);
   if(Math.hypot(u-tx,v-ty)>a+7){
    const phi=Math.atan2(ty-v,tx-u);
    c.beginPath();c.moveTo(tx,ty);c.lineTo(u+Math.cos(phi)*a,v+Math.sin(phi)*a);
    c.setLineDash([1,4]);ink(c,amber,1.3);c.setLineDash([])
   }
  }
 }
 c.translate(x,y);c.rotate(w.yaw);
 const k=Math.min(1,reach/285)*.22+.78;c.scale(k,k);
 const half=w.fov*Math.PI/360;
 const shade=c.createRadialGradient(0,0,4,0,0,43);
 shade.addColorStop(0,'#1b3852aa');shade.addColorStop(1,'#1b385200');
 c.fillStyle=shade;c.beginPath();c.moveTo(0,0);c.arc(0,0,43,-Math.PI/2-half,-Math.PI/2+half);c.closePath();c.fill();
 c.beginPath();c.moveTo(0,-14);c.lineTo(9,9);c.lineTo(0,5);c.lineTo(-9,9);c.closePath();
 c.lineWidth=3.5;c.strokeStyle=cream;c.stroke();c.fillStyle=indigo;c.fill();
 c.restore()
}
