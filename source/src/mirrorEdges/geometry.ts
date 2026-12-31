import {BufferGeometry,Color,Float32BufferAttribute} from 'three';
import type {Quality,XYZ} from '../contracts';

type XY=[number,number];
type Cut=[height:number,left:number,right:number];
const oak=[0x644331,0x76513b,0x57382b,0x865f43,0x624837,0x503225,0x71503e];
const back=-3.778;
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;

// Independent facets keep the dark break and the occasional polished lip distinct.
class Facets{
 private positions:number[]=[];
 private colors:number[]=[];
 private indices:number[]=[];
 private uv:number[]=[];
 private color=new Color();
 face(c:number,a:XYZ,b:XYZ,d:XYZ,e?:XYZ){
  const first=this.positions.length/3;
  const {r,g,b:blue}=this.color.setHex(c);
  for(const p of e?[a,b,d,e]:[a,b,d]){
   this.positions.push(...p);this.colors.push(r,g,blue);this.uv.push(p[0],p[1]+p[2])
  }
  this.indices.push(first,first+1,first+2);
  if(e)this.indices.push(first,first+2,first+3)
 }
 finish(){
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(this.positions,3));
  g.setAttribute('color',new Float32BufferAttribute(this.colors,3));
  g.setAttribute('uv',new Float32BufferAttribute(this.uv,2));
  g.setIndex(this.indices);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
  return g
 }
}

// Horizontal sections of a torn outline. Split at the same board pitch as
// annex/surface. The middle of a board is exactly the trace plane.
function loss(f:Facets,outline:Cut[],high:boolean){
 const rows:Cut[]=[];
 for(let i=1;i<outline.length;i++){
  const [y,l,r]=outline[i-1],[v,a,b]=outline[i];
  rows.push(outline[i-1]);
  for(let n=Math.floor(y*5.6);n<=Math.ceil(v*5.6);n++){
   for(const h of [n/5.6-.006,n/5.6-.004,n/5.6+.004,n/5.6+.006]){
    if(h<=y+.0001||h>=v-.0001)continue;
    const t=(h-y)/(v-y);
    rows.push([h,mix(l,a,t),mix(r,b,t)])
   }
  }
 }
 rows.push(outline[outline.length-1]);
 const sections=rows.map(([y,l,r],i)=>{
  const z=Math.abs(y*5.6-Math.round(y*5.6))<.023?back-.006:back;
  const width=Math.min(.044,(r-l)*.2);
  const a=width*(.32+.67*Math.sin(i*17)**2),b=width*(.28+.7*Math.cos(i*13)**2);
  const row:XYZ[]=[[l,y,back+.011],[l+a,y,back+.007],[l+a*1.52,y,z],
   [r-b*1.52,y,z],[r-b,y,back+.007],[r,y,back+.011]];
  return row
 });
 for(let i=1;i<sections.length;i++){
  const u=sections[i-1],v=sections[i];
  const y=(u[0][1]+v[0][1])/2,j=Math.floor(y*5.6);
  const base=Math.abs(y*5.6-Math.round(y*5.6))<.023?0x271c19:oak[(j+7)%7];
  const strip=(a:number,b:number,col:number)=>f.face(col,u[a],u[b],v[b],v[a]);
  // Carve the narrow penumbra out of the board itself, with no overlay.
  const inset=(row:XYZ[],side:number):XYZ=>{
   const [x,y,z]=row[2+side],d=row[3-side][0]-x;
   return [x+Math.sign(d)*Math.min(.018,Math.abs(d)*.11),y,z]
  };
  const l=inset(u,0),r=inset(u,1),p=inset(v,0),q=inset(v,1);
  f.face(0x301f19,u[2],l,p,v[2]);
  f.face(base,l,r,q,p);
  f.face(0x3e291d,r,u[3],v[3],q);
  // A short split in a few exposed boards. Both ends are inset from
  // the cut and each splinter stays within a single flat band.
  if(high&&i%3!==0&&v[2][1]-u[2][1]>.067&&u[2][2]===back&&v[2][2]===back){
   const at=(t:number,s:number,h:number):XYZ=>[
    mix(mix(u[2][0],u[3][0],s),mix(v[2][0],v[3][0],s),t),
    mix(u[2][1],v[2][1],t),back+h];
   const p=i%2?.17:.82,mid=i%2?.27:.68;
   const tip=at(.64,mid,.0014),heel=at(.52,p,.002);
   f.face(0x39271f,heel,tip,at(.59,p,.003));
   f.face(0x987052,heel,at(.49,mid,.0015),tip)
  }
  for(const s of [0,1]){
   const k=i+5*s;
   const rise=v[0][1]-u[0][1];
   const glint=k%5===2&&rise>.014&&rise<.078&&Math.abs(v[s*5][0]-u[s*5][0])<.095;
   const lip=glint?0xcce1d8:k%3?0x37484c:0x627270;
   if(high){
    strip(s?3:1,s?4:2,k%4===0?0x493932:0x302725);
    strip(s?4:0,s?5:1,lip)
   }else strip(s?3:0,s?5:2,lip)
  }
 }
}

// Continuous, tapered ribbon. A dark fissure with a turned face on just
// one side. Branches sit below the main split, both behind exposed wood.
function crack(f:Facets,path:XY[],branch=false){
 const z=branch?-3.796:-3.791;
 const rows=path.map(([x,y],i)=>{
  const a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)];
  const dx=b[0]-a[0],dy=b[1]-a[1];
  const w=(branch?.0048:.009)*(1-.76*i/(path.length-1))/Math.hypot(dx,dy);
  const at=(k:number,h:number):[number,number,number]=>[x-k*dy*w,y+k*dx*w,z+h];
  const band=[at(-.68,0),at(.24,.0017),at(.83,0)];
  // Translate only the initial section. The exposed end of the second
  // right crack is embedded in the board, not attached to a mullion.
  if(!i&&!branch){
   const seam=Math.round(x/1.905)*1.905;
   const axis=y>3.62?1:0;
   if(axis||Math.abs(x-seam)<.012){
    const toward=axis?1:Math.sign(seam-x);
    const stop=axis?3.63:seam-toward*(Math.abs(seam)>3?0:.0055);
    const closest=Math.max(...band.map(p=>toward*p[axis]));
    for(const p of band)p[axis]+=stop-toward*(closest+.00015)
   }
  }
  return band
 });
 for(let i=1;i<rows.length;i++){
  const a=rows[i-1],b=rows[i];
  f.face(0x211d1c,a[0],b[0],b[1],a[1]);
  f.face(!branch&&i%4===2?0xa3b6b0:0x4c5a58,a[1],b[1],b[2],a[2])
 }
}

function tooth(f:Facets,x:number,width:number,tx:number,ty:number){
 const a:XYZ=[x,3.628,-3.765],b:XYZ=[x+width,3.628,-3.765];
 const p:XYZ=[tx,ty,-3.759],d:XYZ=[x+width*.93,3.628,-3.762];
 f.face(0x4d6265,a,p,d);f.face(0xb3c6b8,d,p,b)
}

function fragments(f:Facets,high:boolean){
 // x, z, length, half-width and yaw. All tips clear the parquet border.
 const pieces=[
  [2.67,-3.18,.43,.042,.41],[2.46,-3.09,.24,.055,-.75],
  [2.97,-3.24,.15,.021,.12],[2.86,-2.84,.29,.035,1.04],
  [3.28,-3.12,.33,.041,-.49],[2.12,-3.18,.21,.057,.59],
  [2.39,-2.54,.11,.015,.7],[-2.88,-3.12,.37,.036,-.1],
  [-3.28,-3.23,.19,.052,.9],[-2.68,-2.92,.17,.028,-.6],
  [-2.32,-3.22,.28,.033,.31],[-.91,-3.14,.26,.061,-.27],
  [-1.12,-2.91,.132,.02,.94],[1.35,-3.21,.17,.021,-.51],
  [2.19,-3.02,.087,.019,.52],[2.56,-2.93,.11,.024,.33],
  [3.08,-3.11,.07,.012,-.31],[-2.86,-3.27,.101,.027,-.17],
  [-3.07,-2.81,.092,.019,.81],[.81,-3.16,.093,.017,.19]
 ];
 for(const [i,[x,z,l,w,a]] of pieces.entries()){
  if(!high&&i>=14)break;
  const p=(u:number,v:number,h:number):XYZ=>{
   const t=z+l*u*Math.sin(a)+w*v*Math.cos(a);
   return [x+l*u*Math.cos(a)-w*v*Math.sin(a),.022*t+h,t]
  };
  const tip=p(.55,0,.002),heel=p(-.45,-1,.003),side=p(-.31,1,.003);
  const ridge=p(-.26,.76,.006),c=[0x708586,0x42565b,0x899593,0x506365][i%4];
  f.face(c,heel,ridge,tip);
  f.face(i%4===0?0xd4e1dc:0x354849,ridge,side,tip);
  f.face(0x243135,heel,side,ridge);
  if(i%3===1)f.face(0x5d7274,heel,p(-.64,.52,.001),side)
 }
}

export function build(quality:Quality){
 const high=quality==='high',a=new Facets(),b=new Facets(),c=new Facets(),floor=new Facets();
 // Right sheet. Leave the witness at (2.61,2.51) inside a flat board.
 loss(a,[[1.81,2.83,2.88],[1.947,2.708,2.967],[1.97,2.62,2.976],[2.08,2.59,3.06],[2.13,2.49,3.11],[2.32,2.37,3.08],
  [2.41,2.16,3.15],[2.52,2.195,3.24],[2.574,2.171,3.302],[2.59,2.257,3.32],[2.69,2.29,3.42],[2.73,2.21,3.39],[2.91,2.05,3.48],
  [3.015,2.244,3.452],[3.068,2.31,3.29],[3.17,2.39,3.33],[3.22,2.45,3.51],[3.345,2.58,3.633],[3.37,2.519,3.664],[3.42,2.55,3.69],[3.629,2.51,3.76]],high);
 tooth(a,2.61,.14,2.76,3.34);tooth(a,2.765,.046,2.8,3.52);tooth(a,3.46,.22,3.39,3.18);
 crack(a,[[1.914,2.69],[2.06,2.64],[2.37,2.55]]);
 crack(a,[[3.808,1.38],[3.55,1.42],[3.18,1.63],[2.91,2.027]]);
 crack(a,[[3.18,1.63],[3.14,1.37],[3.01,1.14]],true);
 crack(a,[[-1.897,2.93],[-1.62,2.89],[-1.31,2.72],[-.69,2.57],[-.38,2.34]]);
 crack(a,[[.68,3.626],[.72,3.21],[.61,2.88],[.29,2.37],[.24,2.08]]);

 loss(b,[ [1.42,-3.51,-3.25],[1.445,-3.57,-3.08],[1.49,-3.58,-3.02],
  [1.62,-3.61,-2.974],[1.671,-3.63,-3.238],[1.682,-3.631,-3.25],
  [1.703,-3.633,-2.947],[1.746,-3.64,-2.89],[1.87,-3.52,-3.08],
  [2.015,-3.68,-2.92],[2.054,-3.704,-2.96],[2.21,-3.76,-2.63],[2.36,-3.72,-2.69],[2.46,-3.7,-2.39],[2.585,-3.72,-2.4],[2.615,-3.72,-2.23],[2.93,-3.74,-2.18],
  [3.09,-3.61,-2.45],[3.33,-3.41,-2.31],[3.629,-3.32,-2.68]],high);
 tooth(b,-3.27,.26,-3.31,3.36);tooth(b,-2.94,.09,-2.89,3.47);
 crack(b,[[-1.915,1.38],[-2.16,1.53],[-2.33,1.8],[-2.72,2.16],[-2.84,2.29]]);
 crack(b,[[-2.33,1.8],[-2.69,1.86],[-2.91,1.81]],true);
 crack(b,[[-3.807,1.88],[-3.71,1.91],[-3.49,1.93]]);
 crack(b,[[2.86,1.938],[2.83,1.58],[2.56,1.04],[2.47,.65],[2.26,.43],[2.12,.07]]);
 crack(b,[[2.56,1.04],[2.29,.94],[2.15,.82]],true);
 crack(b,[[1.898,2.07],[1.66,2.03],[1.42,1.98],[1.23,1.76],[.71,1.52],[.47,1.21]]);

 loss(c,[[.65,-1.7,-1.66],[1.09,-1.72,-1.29],[1.27,-1.64,-1.35],
  [1.48,-1.78,-1.073],[1.56,-1.8,-1.15],[1.74,-1.84,-.64],[1.9,-1.82,-.86],[2.21,-1.74,-.82],[2.33,-1.84,-1.12],[2.49,-1.84,-1.16],[2.67,-1.86,-1.28],
  [2.81,-1.84,-1.56],[2.94,-1.76,-1.72]],high);
 loss(c,[[-.074,1.04,1.73],[.23,1.28,1.82],[.36,1.16,1.71],[.57,1.53,1.76],[.68,1.58,1.61]],high);
 crack(c,[[-.0085,1.34],[-.26,1.42],[-.41,1.69],[-.82,1.81]]);
 crack(c,[[-.26,1.42],[-.29,1.18],[-.51,.94]],true);
 crack(c,[[.007,.81],[.38,.79],[.72,.59],[1.02,.56],[1.37,.32]]);
 crack(c,[[3.79,3.627],[3.743,3.29],[3.55,3.17],[3.29,3.12]]);
 if(high)crack(c,[[.72,3.21],[1.02,3.15],[1.26,3.16]],true);
 fragments(floor,high);
 return [a,b,c,floor].map(f=>f.finish())
}
