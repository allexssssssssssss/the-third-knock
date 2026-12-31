import {BufferGeometry,Float32BufferAttribute,Vector3} from 'three';
import {SITE,type Quality} from '../contracts';

/** The cut and the plank are complementary surfaces built from the very same
 * vertices. A swept chisel tapers asymmetrically and breaks a few wood fibres.
 * The long crown is smooth, the two exposed faces meet in an actual valley. */
type Pt=[number,number,number];
type Surface={positions:number[];normals:number[];uv:number[];colors:number[]};
function surface():Surface{return {positions:[],normals:[],uv:[],colors:[]}}
const [X,Y,Z]=SITE.notch;
const no=new Vector3(),ba=new Vector3(),ca=new Vector3();
function face(g:Surface,a:Pt,b:Pt,c:Pt,grain=0,curve=false){
 ba.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
 ca.set(c[0]-a[0],c[1]-a[1],c[2]-a[2]);
 no.crossVectors(ba,ca);
 if(no.lengthSq()<1e-26)return;
 no.normalize();
 for(const [x,y,z] of [a,b,c]){
  g.positions.push(x+X,y+Y,z+Z);
  if(curve){
   const k=2*.004*x/(.058**2),d=Math.hypot(1,k);
   g.normals.push(k/d,1/d,0)
  }else g.normals.push(no.x,no.y,no.z);
  g.uv.push((x+y*.5)*4.2,(z+Z)*.72);
  if(grain){
   const deep=Math.max(.16,Math.min(1,(y+.013)*71));
   const f=grain*deep*(.91+.085*Math.cos(x*2617+z*83));
   g.colors.push(f,f*.81,f*.51)
  }
 }
}
function quad(g:Surface,a:Pt,b:Pt,c:Pt,d:Pt,grain=0,curve=false){
 face(g,a,b,c,grain,curve);face(g,c,b,d,grain,curve)
}
function finish(g:Surface){
 const geo=new BufferGeometry();
 geo.setAttribute('position',new Float32BufferAttribute(g.positions,3));
 geo.setAttribute('normal',new Float32BufferAttribute(g.normals,3));
 geo.setAttribute('uv',new Float32BufferAttribute(g.uv,2));
 if(g.colors.length)geo.setAttribute('color',new Float32BufferAttribute(g.colors,3));
 return geo
}
const top=(x:number)=>.002-.004*(x/.058)**2;
const bevel=[-1,-.88,-.258,0,.208,.91,1];
function cutAt(x:number):Pt[]{
 const u=(x+.052)/.087;
 const amp=u<=0||u>=1?0:Math.pow(Math.sin(u*Math.PI),.56)*(.8+.29*u);
 const mid=-.357*x+.00049*Math.sin(x*230)+.00009*Math.sin(x*1019);
 const half=(.0101+.0007*Math.sin(x*245)+.00031*Math.cos(x*714))*amp;
 const depth=.009*amp*(1+.028*Math.sin(x*263));
 const lows=[0,.145,.927,1,.91,.075,0];
 return bevel.map((v,i)=>[x,top(x)-depth*lows[i],mid+v*half])
}
const stations=(q:Quality)=>{
 const n=q==='high'?60:34;
 return Array.from({length:n+1},(_,i)=>-.052+.087*i/n)
};

/** The uncut crown occupies exactly the opening between the two lips.
 * Same stations, normals and UVs as the stock. It replaces both faces
 * of the V before the knife passes, without covering the adjacent wood. */
export function uncutCrown(q:Quality){
 const xs=stations(q),wood=surface();
 let a=cutAt(xs[0]);
 for(let i=1;i<xs.length;i++){
  const b=cutAt(xs[i]);
  quad(wood,a[0],a.at(-1)!,b[0],b.at(-1)!,0,true);
  a=b
 }
 return finish(wood)
}

/** Hero top at 4.052 m, centreline of the V about a centimetre below. */
export function chisel(z0:number,z1:number,q:Quality){
 const start=z0-Z,end=z1-Z,body=surface(),nick=surface();
 const m=q==='high'?14:8;
 const xs=[-.058,...stations(q),.058];
 const at=(x:number,z:number):Pt=>[x,top(x),z];
 let prev=cutAt(xs[0]);
 for(let i=1;i<xs.length;i++){
  const a=xs[i-1],b=xs[i],next=cutAt(b);
  quad(body,at(a,start),prev[0],at(b,start),next[0],0,true);
  quad(body,prev.at(-1)!,at(a,end),next.at(-1)!,at(b,end),0,true);
  if(i>1&&i<xs.length-1)for(let j=0;j<bevel.length-1;j++){
   const grain=[.86,1.06,.07,.046,.124,.32][j]*(.88+.12*Math.cos(i*1.795));
   quad(nick,prev[j],prev[j+1],next[j],next[j+1],grain)
  }
  prev=next
 }
 // Remaining moulding follows the actual mahogany rail section, in clockwise order.
 const arc=(sign:number,t:number):Pt=>{
  const a=1-t;
  return [sign*(.058*a*a+.19*a*t+.088*t*t),-.002*a*a-.024*a*t-.042*t*t,0]
 };
 const profile:Pt[]=[...xs.map((x):Pt=>[x,top(x),0])];
 for(let i=1;i<=m;i++)profile.push(arc(1,i/m));
 profile.push([.068,-.060,0],[.08,-.085,0],[.06,-.115,0],[-.06,-.115,0],[-.08,-.085,0],[-.068,-.06,0]);
 for(let i=m;i>0;i--)profile.push(arc(-1,i/m));
 for(let i=0;i<profile.length;i++){
  const [x,y]=profile[i],[xx,yy]=profile[(i+1)%profile.length];
  const a:Pt=[x,y,start],b:Pt=[x,y,end],c:Pt=[xx,yy,start],d:Pt=[xx,yy,end];
  if(i>=xs.length-1)quad(body,a,b,c,d);
  face(body,[0,-.05,start],a,c);face(body,[0,-.05,end],d,b)
 }
 return {plank:finish(body),groove:finish(nick)}
}
