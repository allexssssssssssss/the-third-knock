import {type Craft,type Place,M,PI,cos,sin,black,bronze,gilt,paleGold,oak,nut,oil,buff,white,stone,iron} from './craft';
import {knob} from './metal';

export function panel(k:Craft,x:number,y:number,z:number,w:number,h:number,paint:number,rich=false){
 // A dark bevel projects onto the recessed field, leaving the rail proud.
 k.surround(x,y,z+.012,w,h,.058,.039,paint,M.wood);
 k.surround(x,y,z+.019,w-.054,h-.054,.021,.018,rich?gilt:bronze,rich?M.metal:M.wood);
 k.surround(x,y,z+.008,w-.086,h-.086,.04,.017,black,M.wood);
 k.box(x,y,z+.013,w-.120,h-.120,.028,paint,M.wood);
 if(rich&&k.high)k.surround(x,y,z+.028,w-.168,h-.168,.009,.005,0xb37b41,M.metal)
}

export function pane(k:Craft,w:number,y:number,h:number,z:number,col:number,div:number,rows:number){
 k.box(0,y,z-.042,w,h,.051,col,M.light);
 k.surround(0,y,z,w,h,.084,.13,buff,M.lime);
 k.surround(0,y,z+.055,w-.085,h-.085,.032,.05,oil,M.wood);
 for(let i=1;i<div;i++){
  const centre=2*i===div;
  k.box(w*(i/div-.5),y,z+.033,centre?.057:.025,h-.12,.057,oil,M.wood);
  if(centre)k.box(0,y,z+.069,.028,h-.114,.02,0x54635c,M.wood)
 }
 for(let i=1;i<rows;i++)k.box(0,y+h*(i/rows-.5),z+.024,w-.12,.028,.046,oil,M.wood);
 k.box(0,y-h/2-.044,z+.045,w+.29,.082,.25,stone,M.stone);
 k.box(0,y-h/2-.098,z+.022,w+.17,.037,.18,buff,M.stone)
}

export function fan(k:Craft,r:number,h:number,e:number,z:number,lit=0xb4cbe3){
 const n=k.high?22:12;
 // The glazed lunette sits below the solid arch, over a dark transom.
 const pos=(u:number):Place=>[r*cos(PI*u),h+e*sin(PI*u),z];
 for(let j=0;j<n;j++)k.tri([0,h,z],pos(j/n),pos((j+1)/n),lit,M.light);
 k.arch(0,h,z+.052,r,e,.064,.093,bronze,M.wood,n);
 k.arch(0,h,z+.088,r-.009,e-.009,.026,.046,gilt,M.metal,n);
 k.arch(0,h,z+.064,r*.37,e*.47,.026,.039,bronze,M.metal,n);
 for(let j=1;j<8;j++){
  const a=PI*j/8;
  k.rod([r*.37*cos(a),h+.47*e*sin(a),z+.071],[r*cos(a),h+e*sin(a),z+.071],.012,bronze,M.iron,.014,5)
 }
 k.box(0,h,z+.056,2*r+.15,.077,.134,nut,M.wood);
 k.box(0,h+.025,z+.125,2*r+.081,.015,.019,gilt,M.metal)
}

export function pilaster(k:Craft,x:number,h:number,w:number,d:number,c=stone){
 const b=k.public;
 k.box(x,h/2,0,w,h,d,c,M.stone);
 k.box(x,.109,.035,w+.077,.218,d+.083,buff,M.stone);
 k.box(x,.24,.031,w+.042,.057,d+.075,c,M.lime);
 k.box(x,h-.119,.022,w+.091,.158,d+.054,c,M.lime);
 k.box(x,h-.218,.041,w+.089,.035,d+.073,b?gilt:buff,b?M.metal:M.stone);
 k.box(x,h-.012,.056,w+.149,.084,d+.112,white,M.stone);
 if(b){
  k.box(x,h/2,d*.5+.016,w-.052,h-.5,.056,white,M.lime);
  for(const side of [-1,1])k.box(x+.32*w*side,h/2,d*.5+.046,.014,h-.587,.012,gilt,M.metal);
  if(k.high)k.box(x,h/2,d*.5+.045,.013,h-.61,.007,buff,M.stone)
 }
}

function leaf(k:Craft,s:number,w:number,h:number,paint:number,angle:number){
 const g=k.public,ironwork=g?gilt:iron;
 // Leaves swing away from the playable room. Put the axis behind the
 // heel, with separate straps on the door and on the frame.
 for(const y of [.27,h*.54,h-.27]){
  k.lathe(s*w,y,-.137,[[-.106,.004],[-.09,.018],[-.076,.013],[-.072,.018],[.074,.018],
   [.078,.011],[.091,.019],[.107,.004]],ironwork,M.metal,k.high?8:5);
  k.box(s*(w+.031),y+.048,-.137,.063,.046,.021,ironwork,M.metal)
 }
 k.place(s*w,0,-.137,-s*angle,()=>{
  for(const y of [.27,h*.54,h-.27])k.box(-s*.061,y,.004,.122,.052,.012,ironwork,M.metal);
  k.place(-s*.021,0,.043,0,()=>face(k,s,w-.021,h,paint))
 })
}
function face(k:Craft,s:number,w:number,h:number,paint:number){
  const g=k.public,x=-s*w*.5;
  k.box(x,h*.5,0,w-.006,h-.018,.077,paint,M.wood);
  if(k.kind==='artists'){
   for(let i=1;i<6;i++)k.box(-s*w*i/6,h*.5,.039,.006,h-.025,.004,black,M.wood);
   for(const y of [.34,h-.34]){
    k.box(x,y,.054,w-.089,.085,.04,iron,M.iron);
    for(const u of [.14,.79])k.rod([-s*w*u,y,.072],[-s*w*u,y,.088],.014,bronze,M.metal,.009)
   }
  }else{
   k.box(x,.087,.042,w-.045,.127,.018,g?0xa87338:0x473629,M.metal);
   panel(k,x,.512,.04,w-.19,.54,paint,g);
   panel(k,x,.476+h*.5,.04,w-.19,h-1.19,paint,g);
   k.box(x,.86,.047,w-.072,.021,.025,g?gilt:nut,g?M.metal:M.wood);
   if(k.high)k.box(-s*(w-.036),h*.5,.048,.023,h-.054,.02,nut,M.wood)
  }
  knob(k,-s*(w-.074),1.044,.045,g)
}

// A pair of unequal, outward-opening leaves. Their complete sweeps stay
// beyond the ends of the walking rectangle (52 cm from either stopping point).
export function entrance(k:Craft,far:boolean){
 const {kind,width:W,height:H}=k,b=k.public;
 const archRoom=kind==='landing',back=kind==='artists',r=archRoom?1.048:back?.775:.891;
 const h=archRoom?2.703:back?2.17:2.394;
 const paint=archRoom?oil:kind==='service'?0x603729:back?0x564631:0x713b24;
 const top=b?h+.07:h;
 for(const s of [-1,1]){
  k.box(s*(W+r)/2,H/2,-.145,W-r,H,.26,stone,M.lime);
  pilaster(k,s*(r+.152),top,.224,.252,b?white:buff);
  k.box(s*(r+.014),h/2,-.11,.088,h,.28,paint,M.wood);
  k.box(s*(r+.005),h/2,.052,.034,h,.054,b?gilt:oak,b?M.metal:M.wood);
  k.box(s*(r+.136),.139,.095,.31,.278,.249,bronze,M.stone);
  leaf(k,s,r-.05,h-.021,paint,s===(far?1:-1)?1.277:.932)
 }
 k.box(0,top+(H-top)*.5,-.15,r*2,H-top,.253,stone,M.lime);
 k.box(0,h-.006,-.086,r*2+.12,.104,.31,paint,M.wood);
 if(!back){
  const rise=archRoom?.74:kind==='service'?.51:.615;
  fan(k,r-.033,top+.127,rise,.014,far?0x97b8d5:0xdda76d);
  k.arch(0,top+.127,.057,r+.068,rise+.092,.133,.203,white,M.stone);
  k.arch(0,top+.127,.158,r+.053,rise+.079,.033,.054,b?gilt:buff,b?M.metal:M.stone);
  k.box(0,top+rise+.29,.121,.198,.259,.239,white,M.stone);
  k.box(0,top+rise+.198,.224,.159,.062,.074,b?gilt:buff,M.metal)
 }
 k.box(0,top+.045,.042,r*2+.665,.10,.348,b?white:buff,M.stone);
 k.box(0,top-.013,.089,r*2+.587,.027,.264,b?gilt:nut,b?M.metal:M.wood);
 k.box(0,.013,-.097,2*r,.026,.42,buff,M.stone);
 k.box(0,.028,.095,2*r-.08,.012,.024,b?gilt:iron,M.metal);
 if(b&&k.high)for(const s of [-1,1]){
  k.box(s*(r+.152),top-.116,.189,.086,.12,.046,gilt,M.metal);
  k.rod([s*(r+.152),top-.116,.21],[s*(r+.152),top-.116,.232],.032,paleGold,M.metal,.014)
 }
}
