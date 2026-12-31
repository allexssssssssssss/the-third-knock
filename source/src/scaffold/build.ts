import {TorusGeometry,Quaternion,Vector3} from 'three';
import {type Cut,type P,variation} from '../street/kit';

// Work shown between the vestibule slab and the installation of the glass.
// The material, access, work sequence and fastening are artistic estimates.
const core=0x65432e,pole=0x795742,cut=0xb48659,shade=0x482e1f,cord=0xcdac74;
const planks=[0x936b47,0x966d50,0xbc9a71,0x795237,0xb08b69,0xbfa27d];
const board=(i:number)=>planks[Math.floor(variation(i)*planks.length)];
export type Part={first:number;end:number;start:number;stop:number};

/** Local X runs along the wall. Positive Z always faces the workers' yard. */
class Site {
 constructor(readonly b:Cut,readonly parts:Part[],readonly flank=false){}
 private pt(x:number,y:number,z:number):P{return this.flank?[-z,y,x]:[x,y,z]}
 batch(start:number,stop:number,fn:()=>void){
  const first=this.b.ids.length;fn();
  this.parts.push({first,end:this.b.ids.length,start,stop})
 }
 box(x:number,y:number,z:number,w:number,h:number,d:number,c:number,a=0){
  const p=this.pt(x,y,z);
  this.b.box(p[0],p[1],p[2],w,h,d,c,0,this.flank?-Math.PI/2:0,a)
 }
 across(x:number,y:number,z:number,toX:number,toY:number,width:number,depth:number,c:number){
  this.box((x+toX)/2,(y+toY)/2,z,Math.hypot(toX-x,toY-y),width,depth,c,Math.atan2(toY-y,toX-x))
 }
 // Raked props perpendicular to the wall, squared on both cheeks.
 shore(x:number,y:number,z:number,toY:number,toZ:number,r:number,c:number){
  const p=this.pt(x,(y+toY)/2,(z+toZ)/2);
  this.b.box(p[0],p[1],p[2],r,Math.hypot(toY-y,toZ-z),r,c,Math.atan2(toZ-z,toY-y),this.flank?-Math.PI/2:0)
 }
 lash(x:number,y:number,z:number,r=.09){
  if(!this.b.high)return;
  this.box(x,y,z,2*r,.096,2*r,shade);
  for(const dy of [-.028,.028])this.box(x,y+dy,z,2*r+.006,.026,2*r+.006,cord,.031)
 }
 // The two stiles are cut horizontally at their feet. The top rung is
 // just below the landing, not a painted line on an unbroken deck.
 ladder(x:number,y:number,z:number,dx:number,dy:number,dz:number,width:number){
  const cross=dx!==0;
  const point=(t:number,u:number,v:number,h:number)=>this.pt(
   x+t*dx+(cross?u:v),y+t*dy+h,z+t*dz+(cross?-v:u));
  for(const s of [-1,1]){
   const w=s*width*.5;
   const face=(u:number,v:number,t:number)=>this.pt(x+t*dx+(cross?u:w+u),y+t*dy,z+t*dz+(cross?w+v:v));
   const b=this.b,r=.039;
   for(const direction of [-1,1]){
    const a=direction*r;
    b.quad(face(a, a,0),face(a,-a,0),face(a,-a,1),face(a,a,1),pole);
    b.quad(face(-a,a,0),face(a,a,0),face(a,a,1),face(-a,a,1),cut);
    const t=direction<0?0:1;
    b.quad(face(-r,-a,t),face(-r,a,t),face(r,a,t),face(r,-a,t),board(4))
   }
  }
  const n=Math.ceil(dy/.328);
  for(let i=1;i<n;i++){
   // Leave the two end faces inside the stiles unmeshed.
   const p=(u:number,w:number,h:number)=>point(i/n,u*.026,w*width/2,h*.031);
   for(const a of [-1,1]){
    this.b.quad(p(a,a,-1),p(a,a,1),p(a,-a,1),p(a,-a,-1),pole);
    this.b.quad(p(1,-a,a),p(1,a,a),p(-1,a,a),p(-1,-a,a),cut)
   }
  }
 }
}

// The side run grows on the existing service pavement. The shorter stair
// tower in front bears on the upper floor of the foyer and is removed
// before the first roof sheet above it. Both have a dedicated ladder bay.
function staging(k:Site){
 const side=k.flank;
 const x0=side?-23.63:-4.6,pitch=3.24,z0=side?15.06:-5.68,z1=side?16.32:-3.2;
 const ground=side?.104:6.42,step=side?3.11:3.024;
 const top=(j:number)=>ground+j*step;
 const count=side?6:3;
 const start=(j:number,i:number)=>(side?.20:.353)+(side?.056:.030)*j+(side?.008:.002)*i;
 const end=(j:number,i:number)=>(side?.905:.641)-(side?.032:.009)*j-.003*i;
 const inner=z0+.093,outer=z1-.093;
 for(let j=0;j<count;j++){
  const y=top(j+1),lo=top(j);
  const bays=side?[4,4,4,4,3,3][j]:1;
  for(let i=0;i<bays;i++){
   const x=x0+i*pitch,next=x+pitch,front=z1+.067;
   const on=start(j,i),off=end(j,i);
   k.batch(on,off,()=>{
    for(const a of i===0?[x,next]:[next]){
     if(!j)k.box(a,ground+.05,(z0+z1)/2,.324,.10,z1-z0+.298,core);
     for(const z of [z0,z1]){
      const foot=j===0?ground+.10:lo+.197;
      k.box(a,(y+.197+foot)/2,z,.135,y+.197-foot,.135,(i+j)%3===1?pole:core)
     }
     k.box(a,y-.15,(z0+z1)/2,.136,.14,z1-z0+.36,cut);
     if(j>=count-2)k.lash(a,y+.096,z1)
    }
    const mid=(x+next)*.5;
    // Toe into solid courses between windows. Ties are only put in when
    // the corresponding storey exists, below the head of the lifting rig.
    if(side&&(i===0||i===2)&&(j===0||j===2||j===3||j===5)){
     const u=i===0?x:next;
     k.box(u,y-.243,14.635,.205,.211,.078,core);
     k.box(u,y-.243,14.86,.107,.116,.44,pole);
     k.shore(u,y-.248,15.024,y-.926,16.279,.083,core)
    }
    // The joist frames the ladder's opening between two smaller landings.
    const hatch=inner+(side?.681:.876),landing=.807;
    if(!i){
     for(const z of [inner+.058,hatch-.05])k.box(mid,y-.282,z,pitch,.136,.108,core);
     for(const dir of [-1,1]){
      const u=dir<0?x+landing:next-landing;
      k.box(u,y-.15,(inner+hatch)/2,.105,.14,hatch-inner,core);
      k.box((u+(dir<0?x:next))*.5,y-.04,(inner+hatch)/2,landing-.006,.08,hatch-inner-.012,board(j*7+dir))
     }
     const foot=x+.564,head=next-landing-.033;
     k.ladder(foot,lo,(inner+hatch)/2,head-foot,step,0,.487);
    }
    const a=i?inner:hatch,width=outer-a;
    // The buried lower decks are a single run in the short profile.
    const n=!k.b.high&&j<count-2?1:Math.ceil(width/(k.b.high?.268:.395));
    for(let d=0;d<n;d++){
     const span=width/n;
     k.box(mid,y-.04,a+(d+.5)*span,pitch-.006,.08,span-.012,board(i*41+j*7+d))
    }
    // Bracing stays outside the walk. Leave the ascending path open.
    if(!side||i===0||i===bays-1){
     const reverse=(i+j)%2===0;
     k.across(reverse?x:next,lo+.21,front,reverse?next:x,y-.322,.096,.082,pole)
    }
    if(j>=count-2||!side){
     k.box(mid,y-.286,front,pitch+.095,.117,.088,core);
     if(i!==0||j<count-1||side){
      k.box(mid,y+.817,z1,pitch+.081,.072,.054,cut)
     }
    }
   });
   // A short guard post gives way to the continuous standard above. Restore
   // it during dismantling, without ever leaving duplicate timbers in place.
   if(j===count-1&&side||j===count-2||!side&&j<count-1){
    const rise=()=>{for(const post of i===0?[x,next]:[next])k.box(post,y+.525,z1,.085,.656,.085,pole)};
    if(j===count-1)k.batch(on,off,rise);
    else{
     k.batch(on,start(j+1,i),rise);
     k.batch(end(j+1,i),off,rise)
    }
   }
  }
 }
}

const sill=18.0285; // highest sill course of the actual five attic lights
const deck=sill+.244+.262+.14+.078;
const guard=-4.254;
function putlog(k:Site,x:number){
 // Tail trapped under the lintel inside a real, as yet unglazed light.
 k.box(x,sill+.122,-5.921,.208,.244,3.55,pole);
 k.box(x,18.98125,-6.838,.154,1.4175,.152,core);
 k.box(x,19.631,-6.838,.41,.118,.36,cut);
 k.box(x,15.683,-6.529,.243,.461,.142,shade);
 k.shore(x,15.62,-6.493,18.017,-4.47,.166,core);
 k.box(x,(deck+sill+.244)/2,guard,.142,deck-sill-.244,.143,pole);
 k.lash(x,sill+.318,guard,.102)
}

function face(k:Site){
 // Windows are five metres apart, too far for one set of light planks.
 // Two deep longitudinal bearers take intermediate transverse joists.
 const marks=[-10.4,-5.2,0,5.2];
 for(let i=0;i<marks.length;i++){
  const x=marks[i],on=.503+i*.009,off=.755-i*.006;
  k.batch(on,off,()=>putlog(k,x));
  if(!i)continue;
  const left=marks[i-1];
  k.batch(on+.004,off-.002,()=>{
   for(const z of [-5.922,-4.515])k.box(x-2.6,sill+.375,z,5.2,.262,.18,core);
   for(let j=i===1?0:1;j<=3;j++)k.box(left+5.2*j/3,deck-.148,-5.218,.133,.14,1.783,pole);
   const n=k.b.high?6:5;
   for(let j=0;j<n;j++){
    const z=-6.082+(j+.5)*1.726/n;
    k.box(x-2.6,deck-.039,z,5.19,.078,1.726/n-.014,board(31*i+j))
   }
   for(const a of i===1?[left,x]:[x]){
    k.box(a,deck+.47,guard,.121,.94,.121,core);
    k.lash(a,deck+.773,guard)
   }
   // The unrailed section is the delivery point of the stair below.
   if(i===2){
    for(const s of [-1,1]){
     const at=-2.914+s*.524,other=s<0?left:x;
     k.box(at,deck+.427,guard-.08,.084,.945,.131,pole);
     k.box((at+other)/2,deck+.828,guard,Math.abs(at-other)+.078,.073,.06,cut)
    }
   }else k.box(x-2.6,deck+.828,guard,5.309,.073,.06,cut)
  })
 }
 k.batch(.526,.616,()=>{
  k.ladder(-2.914,15.492,-3.47,0,deck-15.492,-.863,.548)
 });
 // The upper return occupies just one bay at the rising stepped head.
 const upper=deck+2.857;
 k.batch(.562,.708,()=>{
  for(const a of [-5.2,0]){
   for(const z of [-5.874,-4.578]){
    k.box(a,deck+1.481,z,.127,2.962,.121,core);
    k.lash(a,upper-.307,z,.088)
   }
   k.box(a,upper-.15,-5.226,.141,.15,1.666,pole);
   if(a<0)k.shore(a,deck+.143,-5.869,upper-.28,-4.578,.099,pole)
  }
  for(const z of [-5.842,-4.618])k.box(-2.6,upper-.311,z,5.2,.172,.12,core);
  k.box(-2.6,upper-.15,-5.226,.135,.15,1.662,pole);
  const n=k.b.high?5:4;
  for(let i=0;i<n;i++)k.box(-2.6,upper-.0375,-5.78+(i+.5)*1.10/n,5.4,.075,1.10/n-.008,board(101+i));
  k.across(-5.184,deck+.296,-4.449,0,upper-.38,.106,.157,cut);
  k.ladder(1.34,deck,-5.2,-1.205,upper-deck,0,.56);
  for(const x of [-5.2,-2.6,0]){
   k.box(x,upper+.408,-4.559,.079,.945,.093,pole);
   k.lash(x,upper+.782,-4.559,.064)
  }
  k.box(-2.61,upper+.81,-4.57,5.483,.075,.067,core)
 });
 k.batch(.536,.687,()=>{
  // Stock lies against the masonry and leaves a clear outside passage.
  for(let i=0;i<3;i++)for(let j=0;j<2;j++)
   k.box(-8.152+.081*i+j*.126,deck+.057+.114*i,-5.84+j*.204,2.91-.17*i,.114,.191,board(76+i+j));
  if(!k.b.high)return;
  for(const x of [-9.04,-7.435]){
   k.box(x,deck+.357,-5.738,.054,.03,.426,shade);
   for(const z of [-5.945,-5.532])k.box(x,deck+.181,z,.054,.361,.031,shade)
  }
  const tilt=new Quaternion().setFromAxisAngle(new Vector3(1,0,0),-Math.PI/2);
  for(let i=0;i<3;i++){
   const loop=new TorusGeometry(.263-.021*i,.029,5,16);
   k.b.insert(loop,[-9.755+i*.017,deck+.029+i*.053,-5.165],[1.04,1,1],i===1?pole:cord,tilt);
   loop.dispose()
  }
 })
}

export function buildFrames(b:Cut){
 const parts:Part[]=[];
 staging(new Site(b,parts,true));
 staging(new Site(b,parts));
 face(new Site(b,parts));
 return parts
}
