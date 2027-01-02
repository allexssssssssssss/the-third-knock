import {type Cut,type P,type Shop,axes,bays,iron,at,variation as rand,pi,cos,sin} from './kit';

// Four metre-high console springs share the pier of the masonry arcade.
// Geometry is an interpretation. The surviving image does not document
// the exact brackets or the failure of individual members.
const brass=0xb38752, zinc=0x79746c, oxide=0x4d4035, black=0x282a2c;
const onset=(x:number)=>.41+.10*Math.abs(x/5.2);
function beam(g:Cut,a:P,b:P,w:number,h:number,c:number){
 // A rectangular section with closed end faces, swept on a path in XZ.
 const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz)||1;
 const ring=(p:P):P[]=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>
  [p[0]+dz/len*w*i,p[1]+h*j,p[2]-dx/len*w*i]);
 const m=ring(a),n=ring(b);
 for(let i=0;i<4;i++){const j=(i+1)%4;g.quad(m[i],m[j],n[j],n[i],c)}
 g.quad(m[3],m[2],m[1],m[0],c);g.quad(n[0],n[1],n[2],n[3],c)
}
function curl(g:Cut,x:number,z:number,y:number,r:number,dir:number,base:number,fallen=false){
 const n=g.high?23:10;
 const pt=(i:number):P=>{
  const t=i/n,a=base+dir*t*8.22,rad=r*(1-.912*t);
  return fallen?[x+rad*cos(a),y+.053*sin(a*.4),z+rad*sin(a)]:[x,y+rad*sin(a),z+rad*cos(a)]
 };
 for(let j=0;j<n;j++)beam(g,pt(j),pt(j+1),fallen?.038:.026,.019,j===n-1?brass:oxide)
}
function brackets(g:Cut){
 g.box(0,5.127,.165,.196,1.55,.155,black);
 for(const y of [4.45,5.72]){
  g.box(0,y,.224,.23,.19,.08,oxide);
  g.column(0,y-.036,.265,.053,.075,brass,.053,6)
 }
 // Bow, tension strap, two wrought iron scrolls and a wall plate.
 const n=g.high?13:5;
 const knot=(t:number):P=>[0,4.51+1.08*(1-(1-t)**2),.225+t*2.03];
 for(let j=0;j<n;j++)beam(g,knot(j/n),knot((j+1)/n),.046,.045,black);
 beam(g,[0,5.851,.12],[0,5.538,2.35],.066,.058,iron);
 if(g.high){
  curl(g,0,.588,5.304,.306,1,pi*1.05);curl(g,0,1.197,5.412,.22,-1,pi*.43);
  g.rod([0,5.59,2.18],[0,5.77,.27],.025,brass)
 }
}
function canopy(g:Cut){
 const y=(z:number)=>5.932-.132*z;
 g.box(0,5.472,3.455,5.2,.092,6.806,zinc,.131);
 for(const z of [.32,2.28,4.51,6.71])g.box(0,y(z)-.107,z,5.2,.111,.092,black);
 const seams=g.high?10:4;
 for(let j=0;j<seams;j++){
  const x=(j/seams-.5)*5.2;
  beam(g,[x,5.912,.086],[x,5.019,6.808],.018,.073,oxide);
  if(j%(seams/2)===0){
   beam(g,[x+.04,5.795,.095],[x+.04,4.897,6.828],.069,.091,iron);
   if(g.high){
    beam(g,[x+.04,5.7,.095],[x+.04,4.796,6.828],.091,.019,oxide);
    for(const z of [.33,2.29,4.5,6.728])g.egg(x+.04,y(z)-.245,z,.034,.024,.034,brass)
   }
  }
 }
 g.box(0,4.941,6.833,5.2,.271,.139,iron);
 g.box(0,5.047,6.899,5.2,.051,.172,brass);
 g.rod([-2.6,4.832,6.935],[2.6,4.832,6.935],.093,oxide,.093,g.high?10:5);
 if(g.high)for(let j=0;j<10;j++){
  const x=-2.6+.26+j*.52;
  g.box(x,4.938,6.923,.44,.06,.022,oxide);
  g.egg(x,4.939,6.946,.036,.035,.025,brass)
 }
}
function shard(g:Cut,idx:number,x:number,span:number,depth:number,drop:number,twist:number){
 const n=g.high?7:3,m=g.high?6:3;
 const lane=(i:number,j:number):P=>{
  const u=i/n,t=j/m,v=rand(i*70+idx+18);
  const kick=(.13+.28*v)*t**6;
  const z=.082+depth*t+twist*(u-.5)*t-kick;
  const bend=drop*(.21*t+.79*t**1.81);
  const kink=(.7+.3*v)*(t>.49?(.66-t)*.25:-.012);
  return [x+span*u+.14*t*t*sin(idx+u*2),
   5.92-.131*z-bend+twist*t*(.48-u)+kink+(.048*sin(i*3.12+idx+3*t)+.14*(v-.5))*t,
   z]
 };
 for(let j=0;j<m;j++){
  for(let i=0;i<n;i++){
   const a=lane(i,j),b=lane(i+1,j),c=lane(i+1,j+1),d=lane(i,j+1);
   const col=rand(idx+8*i)>.53?0x665d50:0x4c4a44;
   if(j===m-1&&rand(idx*5+i)<.28)g.triangle(a,b,d,col);
   else g.quad(a,b,c,d,col);
   if(g.high&&i%2===0)beam(g,a,d,.015,.024,oxide)
  }
  const left=lane(0,j),end=lane(0,j+1);
  left[1]-=.079;end[1]-=.079;
  beam(g,left,end,.043,.063,black);
  if(g.high)beam(g,lane(n,j),lane(n,j+1),.034,.068,oxide)
 }
}
function wreck(g:Cut,i:number){
 const x=5.2*i;
 g.box(x,5.85,.162,5.2,.16,.178,iron);
 if(i===-1){
  // Cantilever on the west side folds over the mound. Both jagged
  // margins touch the substructure, well beyond the upper tread.
  shard(g,20,x-2.59,2.86,2.46,.84,.87);
  shard(g,23,x+.42,2.12,5.64,4.52,.42);

  const first:P=[-4.78,5.83,.19],breakP:P=[-4.71,4.91,1.985],heel:P=[-4.84,.606,5.34];
  beam(g,first,breakP,.071,.091,black);beam(g,breakP,heel,.062,.074,oxide);
  g.rod(heel,[-3.28,.73,5.75],.081,zinc);
  g.rod([-3.28,.73,5.75],[-2.093,.266,6.78],.074,oxide);
  return
 }
 const j=i+3;
 // Separate silhouettes on either side of the breach. Outer panels
 // hold much longer. The central bearings lost most of their covering.
 const spans=[[5.4,4.15],[3.6,1.78],[2,4],[1.1,1.75],[1.21,3.13],[3.15,5.33],[5.49,6.87]][j];
 const split=1.34+2.1*rand(i+9);
 for(const side of [0,1]){
  const depth=spans[side],twist=.93*(rand(i*4+side)-.5);
  shard(g,12*j+side,x-2.594+side*split,(side?5.18-split:split)-.046,depth,
   depth*(.06+.31*rand(i*21+side+77)),twist)
 }
 if(Math.abs(i)>1){
  const a:P=[x-2.55,5.83,.13],b:P=[x-2.4,5.32,2.32],c:P=[x-2.06,3.93+rand(j)*.79,5.05+rand(j)]
  beam(g,a,b,.059,.052,black);beam(g,b,c,.066,.059,black);
  g.rod(c,[x+1.95,2.68+rand(i),3.73+rand(i+5)],.059,oxide)
 }
}
export function marquise(k:Shop){
 const panel=k.cut('late_shelter','iron','Late entrance shelter in the corner photograph, construction inferred','estimate');
 canopy(panel);
 panel.repeat(bays.map(x=>at(x)),(s,i)=>s.build>=.931&&s.age>=.712&&s.foyer.fall<onset(bays[i]));
 const braces=k.cut('console_scrolls','iron');
 brackets(braces);
 braces.repeat(axes.map(x=>at(x)),(s,i)=>s.build>=.931&&s.age>=.712&&
   (s.foyer.fall<.68||i!==3&&i!==5));
 const torn=k.cut('torn_shelter','broken');
 for(let i=0;i<=3;i++){
  wreck(torn,i);if(i)wreck(torn,-i);
  torn.mark(onset(5.2*i))
 }
 const intervals=torn.intervals;torn.intervals=[];
 const mesh=torn.put(s=>s.build>=.931&&s.age>=.712&&s.foyer.fall>=.41);
 k.steps.push(s=>{
  let end=0;
  for(const g of intervals)if(s.foyer.fall>=g.build)end=g.end;
  mesh.geometry.setDrawRange(0,end)
 })
}
export function fallenScroll(g:Cut,x:number,y:number,z:number){
 curl(g,x,z,y,.472,1,.43,true);
 beam(g,[x+.418,y,z+.182],[x+1.32,y-.074,z+.395],.052,.057,oxide)
}
