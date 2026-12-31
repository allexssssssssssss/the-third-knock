import {type Craft,type Place,M,PI,cos,sin,rand,black,bronze,gilt,white,oak,nut,buff,red,stone,iron} from './craft';
import {panel,pane,fan} from './joinery';
import {knob} from './metal';

function curtain(k:Craft,s:number,y:number,h:number,w:number,z:number,tuck:number){
 const folds=6;
 const p=(u:number,v:number):Place=>{
  const pinch=Math.exp(-((v-.42)**2)/.018);
  const span=(.72+.31*v-.44*pinch)*w;
  const phase=u*2*PI*folds+.66*sin(5*v)+.32*sin(u*13);
  const hem=.024*cos(10*PI*u+.52)+.086*u*u;
  return [s*(1.055-u*span+tuck*pinch),y+v*h+hem*(1-v),z+(.084*cos(phase)+.036*sin(8*v+u))*(1-.65*pinch)]
 };
 k.strip(k.high?42:25,k.high?27:15,(u,j)=>p(u,j/(k.high?27:15)),red,M.fabric);
 k.strip(2,k.high?24:15,(u,j)=>{
  const [x,y,z]=p(.965+.028*u,j/(k.high?24:15));
  return [x,y,z+.016]
 },gilt,M.fabric);
 k.scroll(12,u=>{
  const [x,y,z]=p(u,.42);
  return [x,y-.08*sin(PI*u),z+.092]
 },.014,gilt,M.fabric)
}

function balusters(k:Craft,w:number,y:number,z:number,n:number){
 k.box(0,y+.061,z,w,.122,.209,buff,M.stone);
 k.box(0,y+.961,z,w,.082,.133,nut,M.wood);
 k.box(0,y+1.019,z,w+.01,.052,.175,oak,M.wood);
 k.box(0,y+.985,z+.069,w,.017,.016,gilt,M.metal);
 for(let i=0;i<n;i++){
  const x=w*((i+.5)/n-.5);
  k.lathe(x,y+.117,z,[[0,.054],[.074,.054],[.122,.028],[.184,.044],[.222,.046],[.421,.018],
   [.562,.023],[.657,.049],[.712,.046],[.75,.021],[.809,.043]],k.public?bronze:iron,M.metal,k.high?9:5);
  if(k.high)k.lathe(x,y+.117,z,[[.124,.025],[.127,.035],[.156,.039],[.164,.036]],gilt,M.metal,7)
 }
}

function folios(k:Craft,w:number){
 k.box(0,1.184,-.413,w,2.366,.062,nut,M.wood);
 for(const side of [-1,1])k.box(side*(w/2-.052),1.19,-.237,.104,2.38,.354,oak,M.wood);
 const spines=[0x502720,0x62513c,0x573629,0x384337,0x62362c,0x926235,0x293834];
 for(let j=0;j<6;j++){
  const y=.12+j*.368;
  k.box(0,y,-.231,w-.053,.05,.377,oak,M.wood);
  k.box(0,y-.011,-.036,w-.1,.021,.022,bronze,M.wood);
  let u=-w/2+.109;
  for(let i=0;i<30;i++){
   const seed=93*j+i,dx=.052+.047*rand(seed),h=.213+.101*rand(seed+8);
   // Unbound quires, their two covers and the faded tape around them.
   if((j===2&&i===4)||(j===4&&i===0)||(j===1&&i===10)){
    const cx=u+.229;
    let top=y+.025;
    for(let n=0;n<(j===1?2:4);n++){
     const z=-.213+.021*rand(seed+n),v=cx+.022*(rand(seed+41*n)-.5);
     const full=.036+.014*rand(seed+5*n);
     k.box(v,top+full/2,z,.399,full,.27,n%2?0xa89577:0xbfa889,M.fabric);
     for(const side of [-1,1]){
      k.box(v+side*.116,top+full/2,z,.018,full+.004,.274,n%2?0x544336:nut,M.fabric);
      k.box(v,top+full/2+side*full/2,z,.419,.005,.282,0x65412f,M.wood)
     }
     top+=full+.005
    }
    u+=.457
   }
   if(u+dx>w/2-.11)break;
   const z=-.077-.047*rand(seed+2),cx=u+dx/2;
   k.box(cx,y+.025+h/2,z-.123,dx-.002,h,.246,spines[Math.floor(rand(seed+7)*spines.length)],M.fabric);
   if(rand(seed+63)>.24){
    k.box(cx,y+.025+.68*h,z+.001,dx-.007,.045,.006,i%5?black:0x846243,M.wood);
    for(const v of [.16,.843])k.box(cx,y+.025+v*h,z+.003,dx-.006,.007,.009,
     rand(seed+15)>.53?gilt:bronze,M.metal)
   }
   u+=dx
  }
 }
 k.box(0,2.367,-.22,w+.091,.125,.439,oak,M.wood);
 k.box(0,2.436,-.249,w+.112,.034,.468,buff,M.wood)
}

export function recess(k:Craft,r:number,height:number,depth:number){
 k.box(0,height/2,-depth-.045,2*r+.19,height,.09,stone,M.lime);
 for(const s of [-1,1])k.box(s*(r+.032),height/2,-depth/2-.006,.08,height,depth,buff,M.stone);
 k.box(0,-.074,-depth/2,2*r,.146,depth+.024,stone,M.stone);
 k.box(0,height+.031,-depth/2-.006,2*r,.078,depth,buff,M.stone)
}

/** A view across the landing, with a return flight below its rail.
 * The floor of the playable room does not extend onto these steps. */
export function lateral(k:Craft,s:number){
 const {kind}=k;
 if(kind==='landing'&&s===-1){
  recess(k,1.13,3.22,3.23);
  pane(k,1.86,1.87,2.52,-3.112,0xb2cee5,4,5);
  const railZ=-1.469;
  k.rod([1.063,1.015,railZ],[-1.073,2.47,railZ],.052,oak,M.wood);
  for(let i=0;i<10;i++){
   const x=.99-i*.218,y=.134+i*.147,cap=1.015+(1.063-x)*1.455/2.136;
   k.box(x,y/2,-2.07,.218,y,1.34,stone,M.stone);
   k.box(x,y-.031,-1.39,.217,.032,.028,buff,M.stone);
   k.box(x+.099,y-.004,-2.07,.04,.024,1.38,white,M.stone);
   k.rod([x,y,railZ],[x,cap,railZ],.024,bronze,M.metal);
   k.lathe(x,y,railZ,[[0,.043],[.056,.043],[.084,.027],[.099,.02]],bronze,M.metal,6);
   k.lathe(x,y+.478,railZ,[[0,.021],[.054,.041],[.083,.032],[.107,.024]],gilt,M.metal,6)
  }
  balusters(k,2.23,0,-.068,10);
  for(const d of [-1,1])k.box(d*1.125,1.507,.022,.103,3.014,.187,white,M.lime);
  k.arch(0,2.57,.067,1.049,.582,.11,.135,gilt,M.metal);
  return
 }
 if(kind==='landing'){
  // A glimpse down the loge passage, beyond an inner walnut door.
  recess(k,.955,3.11,.53);
  const w=.837;
  for(const d of [-1,1]){
   const x=d*w/2;
   k.box(x,1.275,-.324,w-.006,2.534,.134,oak,M.wood);
   panel(k,x,.441,-.251,w-.182,.548,nut,true);
   panel(k,x,1.603,-.251,w-.182,1.514,oak,true);
   knob(k,d*.068,1.08,-.252,true);
   k.box(d*.899,1.264,-.208,.124,2.53,.426,white,M.lime)
  }
  fan(k,.792,2.563,.441,-.199,0xd6a05f);
  k.box(0,2.537,-.26,1.9,.109,.234,nut,M.wood);
  return
 }
 if(kind==='pit'){
  recess(k,1.04,2.846,.858);
  if(s<0){
   pane(k,1.69,1.55,2.125,-.785,0x839dae,4,4);
   balusters(k,2.04,0,-.044,9)
  }else{
   for(const d of [-1,1])curtain(k,d,.09,2.634,.989,-.49,.03);
   k.rod([-1.031,1.02,-.035],[1.031,1.02,-.035],.045,oak,M.wood);
   for(const d of [-1,1])k.rod([d*1.004,1.02,-.035],[d*1.04,1.02,-.035],.068,bronze,M.metal,.087)
  }
  k.arch(0,2.286,.03,.967,.505,.121,.157,white,M.lime);
  k.arch(0,2.286,.116,.96,.5,.018,.025,gilt,M.metal);
  return
 }
 if(kind==='service'&&s===1){
  recess(k,.903,2.56,.448);folios(k,1.806);return
 }
 if(kind==='artists'&&s===1){
  // Work clothes drying by the passage, on three real wooden pegs.
  recess(k,.794,2.216,.337);
  k.box(0,1.774,-.297,1.53,.15,.077,nut,M.wood);
  for(const p of [-.514,-.267,.017,.284,.573]){
   k.rod([p,1.757,-.275],[p,1.809,-.072],.026,oak,M.wood,.02);
   k.rod([p,1.81,-.072],[p,1.816,-.057],.035,buff,M.wood,.036)
  }
  for(const [x,w,c,d] of [[-.514,.345,0x6a392d,.69],[.017,.421,0x918067,1.03],[.573,.264,0x343636,.88]]){
   const n=k.high?15:9;
   k.strip(k.high?24:14,n,(u,j)=>{
    const t=j/n,s=sin(5*t+8*u);
    return [x+(u-.5)*w*(.13+.92*Math.pow(1-t,.39))+.022*(1-t)*s,
     1.802-(1-t)*(d+.076*cos(8*u))-.083*Math.abs(u-.5),
     -.114+.039*sin(8*PI*u+.8*s)+.045*(1-t)]
   },c,M.fabric)
  }
  k.box(0,.259,-.142,1.51,.067,.286,nut,M.wood);
  for(const d of [-1,1])k.box(d*.621,.119,-.17,.104,.238,.159,oak,M.wood);
  return
 }
 const low=kind==='artists';
 const h=low?.785:1.83,y=low?1.997:1.73,w=low?1.48:1.64;
 recess(k,w/2,y+h/2+.035,.47);
 k.box(0,(y-h/2)/2,-.233,w,y-h/2,.466,buff,M.stone);
 pane(k,w-.102,y,h-.104,-.336,low?0x7d96a9:0xacc5dc,4,low?2:4);
 k.box(0,y-h/2+.014,.05,w+.24,.091,.267,stone,M.stone);
 for(const x of [-.53,-.265,0,.265,.53])k.rod([x,y-h/2,-.121],[x,y+h/2,-.121],.012,iron,M.iron)
}

export function beyond(k:Craft,far:boolean){
 const artist=k.kind==='artists',library=k.kind==='service',upper=k.kind==='landing';
 // A complete shallow room behind each opening keeps the view through the
 // hinge side and the low, glancing view from the far jamb credible too.
 const w=k.width+.61,h=k.height,d=3.214;
 recess(k,w,h,d);
 if(far&&library){
  k.place(0,0,-2.728,0,()=>folios(k,2.21));
  for(const x of [-1.42,1.42])k.box(x,1.36,-2.85,.175,2.72,.35,nut,M.wood)
 }else if(artist&&far){
  pane(k,1.627,1.914,1.65,-3.087,0xb2c8de,4,3);
  k.rod([-1.791,1.063,-2.821],[1.791,1.063,-2.821],.046,red,M.fabric);
  for(const x of [-1.35,-.54,.54,1.35])
   k.rod([x,.892,-3.22],[x,1.055,-2.833],.022,iron,M.metal)
 }else if(far||library||upper){
  const W=upper?2.103:1.784;
  pane(k,W,1.675,2.457,-3.12,far?0xb7cfdd:0xb19367,4,5);
  if(k.public){
   fan(k,.862,2.954,.463,-3.142,0x92abc1);
   for(const d of [-1,1])curtain(k,d,.025,3.12,.651,-2.608,.16);
   if(upper)balusters(k,2.124,0,-1.92,10)
  }
 }else if(artist){
  k.box(0,1.29,-3.119,3.63,2.59,.113,nut,M.wood);
  for(let i=-3;i<=3;i++)k.box(i*.476,1.31,-3.01,.086,2.62,.126,oak,M.wood);
  for(const d of [-1,1])k.rod([d*.94,2.9,-2.644],[d*1.34,0,-2.768],.051,oak,M.wood);
  k.box(0,1.944,-2.919,2.45,.088,.073,buff,M.wood)
 }else{
  for(const d of [-1,1])curtain(k,d,.016,3.033,1.149,-2.773,.072);
  k.box(0,.709,-1.912,3.51,.948,.18,nut,M.wood);
  k.box(0,1.215,-1.912,3.55,.093,.216,red,M.fabric);
  k.box(0,1.162,-1.788,3.52,.024,.028,gilt,M.metal);
  for(const d of [-1,1])k.box(d*1.624,1.54,-2.199,.33,3.08,.427,white,M.lime)
 }
}
