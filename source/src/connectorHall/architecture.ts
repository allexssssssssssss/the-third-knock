import {type Craft,type Place,M,PI,cos,sin,rand,black,bronze,gilt,white,stone,buff,oak,nut,oil,iron} from './craft';
import {entrance,panel,pilaster} from './joinery';
import {lightBracket} from './metal';
import {lateral,beyond} from './views';

const bay=8.24/3;
function cornice(k:Craft,s:number){
 const w=k.width,h=k.spring;
 k.box(s*(w-.041),h+.076,-3.60,.153,.124,8.24,buff,M.stone);
 k.box(s*(w-.062),h+.016,-3.60,.18,.05,8.24,k.public?white:nut,M.lime);
 k.box(s*(w-.016),h-.066,-3.60,.15,.118,8.24,k.public?stone:buff,M.lime);
 if(k.public){
  k.box(s*(w-.046),h-.137,-3.60,.143,.027,8.24,gilt,M.metal);
  k.box(s*(w-.091),h+.111,-3.60,.15,.066,8.24,white,M.lime);
  if(k.high)for(let j=0;j<57;j++)
   k.box(s*(w-.104),h-.039,.409-j*.143,.065,.069,.069,white,M.lime)
 }
}
function wallBay(k:Craft,x:number){
 const {kind,spring:h}=k,upper=kind==='landing',paint=upper?oil:nut;
 if(k.public){
  const n=3;
  k.box(x,.505,.036,bay,1.01,.068,paint,M.wood);
  k.box(x,.074,.079,bay,.144,.085,black,M.wood);
  k.box(x,.166,.064,bay,.061,.082,oak,M.wood);
  k.box(x,.975,.089,bay,.082,.112,upper?oil:oak,M.wood);
  k.box(x,1.042,.074,bay,.065,.144,paint,M.wood);
  k.box(x,.943,.129,bay,.016,.033,gilt,M.metal);
  for(let i=0;i<n;i++){
   const u=x+(i-(n-1)/2)*(bay-.29)/n;
   panel(k,u,.561,.072,(bay-.29)/n-.103,.601,upper?0x304e4e:0x65351e,true)
  }
  const y=(h+.851)/2,H=h-1.447;
  k.surround(x,y,.019,bay-.604,H,.055,.065,buff,M.lime);
  k.surround(x,y,.037,bay-.604,H,.036,.046,white,M.lime);
  k.surround(x,y,.026,bay-.698,H-.094,.013,.016,gilt,M.metal);
  if(upper){
   k.box(x,y,.016,bay-.746,H-.135,.021,0x9b6456,M.fabric);
   k.surround(x,y,.041,bay-.737,H-.125,.026,.038,bronze,M.wood)
  }
  for(const s of [-1,1])for(const v of [-1,1]){
   const dx=x+(bay-.734)*.5*s,dy=y+v*(H-.132)/2;
   k.rod([dx,dy,.014],[dx,dy,.057],.048,bronze,M.metal,.041);
   k.rod([dx,dy,.057],[dx,dy,.076],.031,gilt,M.metal,.007)
  }
 }else{
  const damp=kind==='artists';
  k.box(x,.103,.041,bay,.206,.078,damp?0x44382f:buff,M.stone);
  k.box(x,.227,.039,bay,.046,.108,damp?nut:stone,M.stone);
  if(damp){
   k.box(x,.665,.029,bay,.241,.063,0x544236,M.wood);
   k.rod([x-bay/2,.979,.111],[x+bay/2,.979,.111],.038,oak,M.wood);
   for(const j of [-1,1]){
    k.rod([x+.665*j,.861,.016],[x+.665*j,.967,.113],.017,iron,M.iron);
    k.box(x+.665*j,.865,.02,.076,.12,.035,iron,M.metal)
   }
  }else{
   k.box(x,.86,.032,bay,.061,.096,buff,M.stone);
   k.box(x,.904,.054,bay,.037,.122,stone,M.stone)
  }
 }
}
function wall(k:Craft,s:number){
 const W=k.width,H=k.spring,alcove=k.kind==='pit'?1.04:k.kind==='landing'?(s<0?1.13:.955):
  k.kind==='artists'?(s<0?.74:.794):s<0?.82:.903;
 const top=k.kind==='pit'?2.846:k.kind==='landing'?(s<0?3.22:3.11):
  k.kind==='artists'?(s<0?2.425:2.216):s<0?2.68:2.56;
 k.place(s*W,0,-3.6,-s*PI/2,()=>{
  for(const sign of [-1,1]){
   const a=(4.12-alcove)*.5;
   k.box(sign*(alcove+a),k.height/2,-.094,2*a,k.height,.188,k.kind==='artists'?0xb2a28b:white,
    k.kind==='service'?M.stone:M.lime);
   wallBay(k,sign*bay)
  }
  k.box(0,(top+k.height)*.5,-.09,2*alcove,k.height-top,.18,stone,M.lime);
  lateral(k,s);
  for(const sign of [-1,1]){
   const u=sign*bay/2;
   if(k.public){
    pilaster(k,u,H-.033,.259,.264);
    k.place(u,0,.145,0,()=>lightBracket(k,k.kind==='landing'?2.232:2.019));
   }else{
    k.box(u,H/2,.017,.192,H,.176,k.kind==='artists'?0x65503c:stone,k.kind==='artists'?M.wood:M.stone);
    k.box(u,H-.127,.061,.262,.188,.173,buff,M.stone);
    k.box(u,.168,.043,.25,.336,.222,buff,M.stone);
    if(k.kind==='service')k.box(u,.387,.052,.236,.07,.201,stone,M.stone)
   }
  }
  if(!k.public&&(s===1||k.kind==='service')){
   k.place(.82*bay,0,.0,0,()=>lightBracket(k,1.895,k.kind==='artists'))
  }
 });
 cornice(k,s)
}

function vault(k:Craft){
 const W=k.width,h=k.spring,height=k.height-h,N=k.high?33:19;
 k.strip(N,1,(u,j)=>[W*cos(PI*u),h+height*sin(PI*u),j*8.24-7.72],k.kind==='artists'?0x897665:white,M.lime);
 for(const z of [-3.60-bay/2,-3.60+bay/2]){
  if(k.kind==='artists'){
   k.box(0,2.367,z,2*W,.184,.202,0x533826,M.wood);
   for(const s of [-1,1]){
    k.box(s*(W-.181),2.303,z,.241,.142,.235,0x4e3524,M.wood);
    k.rod([s*(W-.118),1.98,z],[s*(W-.456),2.3,z],.063,0x49311d,M.wood,.063,5)
   }
   continue
  }
  k.arch(0,h,z,W-.158,height-.123,.184,.235,k.public?stone:buff,M.stone,N);
  for(const s of [-1,1]){
   k.arch(0,h,z+s*.116,W-.176,height-.134,.057,.045,k.public?white:stone,M.lime,N);
   if(k.public)k.arch(0,h,z+s*.132,W-.106,height-.069,.031,.026,gilt,M.metal,N)
  }
  k.box(0,k.height-.089,z,.228,.178,.358,white,M.stone)
 }
 if(k.kind==='landing'){
  // A shallow painted vault on the upper landing, with narrow gilt fillets.
  for(const t of [.154,.195,.805,.846]){
   k.rod([W*cos(PI*t),h+height*sin(PI*t),-7.681],
    [W*cos(PI*t),h+height*sin(PI*t),.476],.017,gilt,M.metal)
  }
 }
}
function plaster(k:Craft){
 const w=k.width;
 k.damage(()=>{
  // Fragments lodge mostly around the feet of the ribs, rather than
  // making two unbroken lines along the whole length of the passage.
  for(let i=0,n=k.high?96:54;i<n;i++){
   const side=rand(77+i)>.48?1:-1;
   const z=i%3 ? -3.6+(rand(7*i)>.5?-1:1)*bay/2+1.47*(rand(i+32)-.5) : -.18-6.84*rand(i+3);
   const size=.019+Math.min(.114,w-1.223)*rand(3*i+17)**2;
   const fromWall=.194+size*.72;
   const x=side*(w-fromWall-Math.min(.58,w-.932-fromWall-.74*size)*rand(i+14)**1.57);
   const h=.004+size*(.127+.338*rand(i+46)),turn=rand(i+22)*PI;
   const p:Place[]=[];
   for(let j=0;j<5;j++){
    const a=j*PI*.4+turn+.23*rand(i*19+j);
    p.push([x+(.41+.32*rand(i*12+j))*size*cos(a),0,z+size*sin(a)])
   }
   const up=p.map(([u,,v],j):Place=>[u+(x-u)*.18,h*(.61+.39*rand(i+j)),v+(z-v)*.17]);
   for(let j=0;j<5;j++){
    const a=(j+1)%5;
    k.quad(p[j],p[a],up[a],up[j],j===2?bronze:i%4?0xdec9a4:0x503d31,M.ash)
   }
   k.quad(up[0],up[1],up[2],up[3],i%3?buff:black,M.ash);
   k.tri(up[0],up[3],up[4],i%5?buff:stone,M.ash)
  }
 })
}

export function build(k:Craft){
 const w=k.width;
 k.box(0,-.09,-3.6,2*w,.18,8.24,white,M.floor);
 for(const side of [-1,1])wall(k,side);
 vault(k);
 for(const far of [false,true]){
  k.place(0,0,far?-7.72:.52,far?0:PI,()=>{
   entrance(k,far);beyond(k,far)
  })
 }
 plaster(k)
}
