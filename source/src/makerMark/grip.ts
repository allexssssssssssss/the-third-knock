import * as T from 'three';
import {type Batch,type Kit,type Point,cos,sin,tau,ease,mix,joint} from '../joiners/kit';

const mm=(x:number,y:number,z:number):Point=>[x*.001,y*.001,z*.001];
const grip=[
 [48,.8,.6],[49.4,10.4,7.6],[51,11.8,9.2],[54,11.9,9.3],
 [55,11.65,9.1],[57,12.25,9.4],[63,12.25,9.4],[64,11.5,8.9],
 [66,11.9,9.1],[73,11.7,8.85],[90,11.1,8.5],[109,10.9,8.6],
 [131,11.7,9],[152,12.7,9.6],[163,13,9.7],[169,12.1,9.1],
 [172,10,7.4],[174,6.3,4.8],[175,.1,.08]
];

// Elliptical cross-sections of the scales and their brass bolster.
function haft(k:Kit,tool:T.Group){
 const b=k.batch('mark.scales','plane'),metal=k.batch('mark.fitting','metal');
 const n=k.high?36:22;
 function piece(out:Batch,from:number,to:number,colour:number){
  out.grid(n,to-from,(u,v)=>{
   const [x,w,d]=grip[from+Math.round(v*(to-from))],a=-tau*u;
   const g=out===metal?1+.14*cos(a*2):.89+.14*sin(13*a+x*.036)+.056*cos(19*a-x*.059);
   out.vertex(mm(x,w*sin(a),d*cos(a)),colour,u,v,g)
  },true)
 }
 piece(metal,0,4,0xc49958);piece(metal,4,6,0xe6bd75);piece(metal,6,8,0xb88140);
 piece(b,8,18,0x793d21);
 for(const x of [52.6,61.4]){
  metal.grid(n,2,(u,v)=>metal.vertex(mm(x+.74*(v-.5),12.44*sin(-tau*u),9.61*cos(-tau*u)),0x71502a),true)
 }
 for(const side of [-1,1]){
  metal.egg(.0575,.0007,.0092*side,.00264,.00264,.00081,0x664224);
  metal.egg(.0575,.0007,.0096*side,.00196,.00196,.00064,0xffdf94);
  metal.egg(.149,0,.0094*side,.00194,.00194,.00061,0xc98e42)
 }
 b.mount(tool);metal.mount(tool)
}

// A marking knife with a bright single bevel and a chased back. The
// vertex at the point is the origin of the complete wrist/tool assembly.
function knife(k:Kit,tool:T.Group){
 const b=k.batch('mark.iron','metal');
 const stock=[
  [0,0,0,0],[.9,.56,.94,.16],[2.5,.73,2.75,.42],[6,.48,5.15,.89],
  [12,-.58,7.6,1.37],[20,-1.7,8.35,1.64],[36,-3.82,8.67,1.7],
  [43,-4,8.7,1.69],[46,-3.4,7.22,1.69],[51,-3.4,7.22,1.69]
 ];
 const point=(i:number,j:number,s:number):Point=>{
  const [x,lo,hi,w]=stock[i];
  return mm(x,mix(lo,hi,[0,.28,.91,1][j]),s*w*[.026,.96,1,.58][j])
 };
 const band=(i:number,a:Point,b1:Point,c:Point,d:Point,col:number)=>{
  if(i>0)b.quad(a,b1,c,d,col);
  else{
   const n=b.vertex(a,col);b.vertex(b1,col);b.vertex(c,col);b.idx.push(n,n+1,n+2)
  }
 };
 for(let i=0;i<stock.length-1;i++){
  for(const s of [-1,1]){
   for(let j=0;j<3;j++)band(i,point(i,j,s),point(i+1,j,s),point(i+1,j+1,s),point(i,j+1,s),
    [0xf4e6c8,0xa4b0bc,0x444852][j])
  }
  for(const j of [0,3])band(i,point(i,j,1),point(i+1,j,1),point(i+1,j,-1),point(i,j,-1),j?0xd2d5ce:0xffebc6)
 }
 b.mount(tool)
}

const bell=(v:number)=>Math.exp(-v*v);
const pigment=0xd08f67;
function palmAndSleeve(k:Kit,tool:T.Group){
 const b=k.batch('mark.palm','skin');
 // X along the haft. The palm fans into the knuckles, then turns down
 // and towards the observer at the wrist. No spherical wrist joint.
 const rows=[
  [97,3,4,35,-16],[102,9,10,35,-15],[109,13,17,35,-13],[119,17,25,34,-10],
  [132,19,31,33,-6],[145,19,34,33,-2],[156,19,35,32,1],[165,18,35,31.6,4],
  [171,17,34,30,6],[176,18,34,27.5,8],[182,20,33,24,11],[191,23,32,18,15],[204,25,30,8,21],
  [211,25,29,3,24],[216,25,29,-.4,26],[224,26,30,-6,29],
  [235,27,32,-14,34],[260,29,34,-31,44],[295,32,37,-54,59]
 ];
 const loft=(p:Batch,rows:number[][],c:number,cloth=false)=>{
  p.grid(k.high?40:24,rows.length-1,(u,v)=>{
   const [x,r,w,y,z,g=1]=rows[Math.round(v*(rows.length-1))];
   const a=-tau*u,back=Math.max(0,sin(a)),folds=cloth?.032*sin(9*a+7*v)+.018*cos(14*a-9*v):0;
   const tendons=back*bell((x-137)/32)*(.78*sin(12*a-.024*x)+.29*cos(17*a+.041*x));
   const knuckle=bell((x-119)/18)*back;
   // Let the radial edge descend to the thumb instead of forming
   // an overhanging shelf above the first web space.
   const thenar=cloth?0:bell((x-135)/29)*Math.max(0,cos(a))**2;
   const Y=y+r*sin(a)*(1+folds)+1.13*tendons+knuckle-10.4*thenar;
   const Z=z+w*cos(a)*(1+folds)+5*thenar;
   p.vertex(mm(x,Y,Z),c,u,v,g*(.85+.148*sin(a)+.05*tendons+folds*3-.08*thenar))
  },true)
 };
 loft(b,rows,pigment);const palm=b.mount(tool);
 const cloth=k.batch('mark.cuff','cloth');
 loft(cloth,[[248,24,30,-23,39,.55],[247,32,37,-23,39,.82],[249,36,40,-24,40,1],
  [254,37,41,-27,42,1.11],[262,36,40,-32,45,.77],[264,38,43,-33,46,1.06],
  [272,39,44,-38,49,1.04],[277,37,42,-41,51,.74],[284,40,44,-46,54,.91],
  [299,43,47,-56,61,1],[326,45,49,-74,72,1],[458,53,57,-158,132,.75]],
  0xbda98a,true);cloth.mount(tool);return palm
}

// Distance from the axis to the local supporting plane of the grip.
// The contact pad is pressed against this plane rather than sunk into
// the hardwood. All sculpting happens once in tool space, in millimetres.
function support(x:number,ny:number,nz:number){
 if(x<48||x>175)return 0;
 let i=1;
 while(i<grip.length-1&&grip[i][0]<x)i++;
 const [a,r,d]=grip[i-1],[b,s,e]=grip[i],u=(x-a)/(b-a);
 const ferrule=x>=49&&x<=64?.26:0;
 return Math.hypot(ny*mix(r,s,u),nz*mix(d,e,u))+ferrule
}
function digits(k:Kit,tool:T.Group){
 // The shared 'hand' shader paints another set of nails on top
 // of the modelled plates. Keep the skin grain alone on these fingers.
 const b=k.batch('mark.grasp','skin'),hi=k.high;
 const ranges:number[][]=[];
 const nails=k.batch('mark.nails','skin');
 const out=new T.Vector3(),side=new T.Vector3(),q=new T.Vector3();
 function finger(nodes:Point[],radius:number,thumb=false){
  const curve=new T.CatmullRomCurve3(nodes.map(p=>new T.Vector3(...p)),false,'catmullrom',.41);
  const start=b.xyz.length/3;
  const n=hi?44:27,m=hi?26:18;
  b.grid(m,n,(u,t)=>{
   const centre=curve.getPoint(t),axis=curve.getTangent(t);
   const l=Math.hypot(centre.y,centre.z),ny=centre.y/l,nz=centre.z/l;
   out.set(0,thumb?.04:ny,thumb?1:nz).projectOnPlane(axis).normalize();
   side.crossVectors(axis,out).normalize();
   const a=tau*u,h=cos(a);
   const joint=thumb?bell((t-.555)/.089):bell((t-.36)/.058)+.72*bell((t-.65)/.056);
   const arch=.016*sin(a)+.008*cos(3*a);
   const furrow=thumb?bell((t-.55+arch)/.022)+.44*bell((t-.59+arch)/.017):
    bell((t-.34+arch)/.025)+.82*bell((t-.628+arch)/.021);
   const pad=bell((t-.828)/.131);
   const tip=t<.84?1:Math.sqrt(Math.max(.0009,1-((t-.84)/.16)**2));
   const r=radius*(thumb?1+.26*bell((t-.18)/.17)-.055*bell((t-.46)/.092):.63+.37*ease(t,0,.14))*(1-.115*t+.067*joint-.032*furrow+.064*pad)*tip;
   const nail=.39*bell((t-.86)/.065)*ease(h,.6,1);
   const bearing=thumb?1:1-.21*bell((t-.24)/.147)-.055*bell((t-.38)/.062);
   q.copy(centre).addScaledVector(side,r*bearing*sin(a)).addScaledVector(out,r*h*(1-.127*pad)+nail);
   const overlap=support(q.x,ny,nz)+(hi?.14:.28)-q.y*ny-q.z*nz;
   if(overlap>0){q.y+=ny*overlap;q.z+=nz*overlap}
   const bed=bell((t-.71)/.021)*ease(h,.75,1);
   const tone=(.84+.16*h)*(1-.2*ease(-centre.y,1,17))*(1-.16*bell((t-.13)/.16))*(1+.053*joint-.15*bed-.21*furrow-.115*Math.min(1,Math.max(0,overlap)));
   const j=b.vertex(mm(q.x,q.y,q.z),pigment,2+t,h,tone);
   b.rgb[j*3+1]*=1-.109*joint;
   b.rgb[j*3+2]*=1-.127*joint
  },true);
  const end=b.xyz.length/3;
  for(let i=1;i<m-1;i++)b.idx.push(end-m-1,end-m-1+i,end-m+i);
  ranges.push([start,end]);
  // A shallow curved plate seated in the last phalanx. Sample the same
  // rings as the pressed skin so the cuticle does not float at low quality.
  const point=new T.Vector3(),base=new T.Vector3(),up=new T.Vector3();
  nails.grid(hi?14:9,hi?12:7,(u,v)=>{
   const a=2*u-1,edge=a*a;
   const t=mix(.699+.042*edge,.948-.022*edge,v),i=t*n,row=Math.floor(i);
   const turn=a*(thumb?.727:.69)*(.78+.22*sin(v*Math.PI));
   const r=m*((1+turn/tau)%1),j=Math.floor(r);
   const at=start+row*(m+1)+j;
   point.set(0,0,0);
   for(const s of [0,1])for(const k of [0,1]){
    const w=(s?i-row:1-i+row)*(k?r-j:1-r+j);
    point.addScaledVector(base.fromArray(b.xyz,(at+s*(m+1)+k)*3),w)
   }
   up.copy(point).multiplyScalar(1000).sub(curve.getPoint(t)).normalize();
   point.addScaledVector(up,.00056*(1-edge)*sin(v*Math.PI)+.00009-.00013*edge**4);
   const tone=.71+.23*ease(v,0,.21)+.095*(1-edge)-.14*edge**2;
   nails.vertex(point.toArray(),v>.9?0xe7c09d:0xde9f83,u,v,tone)
  })
 }
 // Index on the blunt bolster. The other three fingers curl under the
 // scales. The opposed thumb leaves the blade and its pivot visible.
 finger([[125,32,-10],[108,36,-15],[94,34,-15],[82,27,-12],
  [73,21.1,-8],[66,19.05,-5],[57.5,18,-3]],10.4);
 for(let i=0;i<3;i++){
  const x=92+i*21.7;
  finger([[x+21,27,-18],[x+11,12,-26],[x+4,-3,-25],[x+1,-17,-17],
   [x,-21,-3],[x+1,-16.7-i*.28,10-i*.65],[x+4-i,-11.9-i*1.7,17.4-i*1.7]],[10.6,10.2,9.2][i])
 }
 finger([[159,22,16],[142,22,23],[124,17,26],[106,10,24],[94,5,21.8],[82,3,19.65],[69,2,18.9]],13.45,true);
 const mesh=b.mount(tool);mesh.userData.digits=ranges;nails.mount(tool);return mesh
}


// The palm and the finger roots remain separate indexed surfaces. Sample
// a common normal and colour field at the webs only, once at construction.
// Trilinear splatting keeps the work linear in the number of vertices.
function blendWebs(palm:T.Mesh,grasp:T.Mesh){
 const cells=new Map<number,{sum:T.Vector3;tint:T.Vector3;weight:number}>();
 const n=new T.Vector3(),c=new T.Vector3(),sum=new T.Vector3(),tint=new T.Vector3();
 for(const read of [false,true])for(const mesh of [palm,grasp]){
  const {position:p,normal,color}=mesh.geometry.attributes;
  for(let i=0;i<p.count;i++){
   const x=p.getX(i)*1000,y=p.getY(i)*1000,z=p.getZ(i)*1000;
   if(x<72||x>185||y<-3)continue;
   const root=ease(x,81,104)*(1-ease(x,155,182))*ease(y,0,14);
   if(read&&!root)continue;
   n.fromBufferAttribute(normal,i);c.fromBufferAttribute(color,i);
   const a=x/13,b=y/13,d=z/13;
   sum.setScalar(0);tint.setScalar(0);
   let weight=0;
   for(let j=0;j<8;j++){
    const u=Math.floor(a)+(j&1),v=Math.floor(b)+((j>>1)&1),w=Math.floor(d)+(j>>2);
    const f=(1-Math.abs(a-u))*(1-Math.abs(b-v))*(1-Math.abs(d-w));
    const key=u+32*v+1024*w;
    let cell=cells.get(key);
    if(!cell){cell={sum:new T.Vector3(),tint:new T.Vector3(),weight:0};cells.set(key,cell)}
    if(read){
     sum.addScaledVector(cell.sum,f);tint.addScaledVector(cell.tint,f);weight+=cell.weight*f
    }else{
     const scale=f*(mesh===palm?4:1);
     cell.sum.addScaledVector(n,scale);cell.tint.addScaledVector(c,scale);cell.weight+=scale
    }
   }
   if(read&&weight&&sum.lengthSq()>1e-8){
    n.lerp(sum.normalize(),.96*root).normalize();
    c.lerp(tint.multiplyScalar(1/weight),root);
    normal.setXYZ(i,n.x,n.y,n.z);color.setXYZ(i,c.x,c.y,c.z)
   }
  }
 }
}

export function buildGrip(k:Kit){
 const tool=joint(k.root,'mark.stroke');
 knife(k,tool);haft(k,tool);
 blendWebs(palmAndSleeve(k,tool),digits(k,tool));
 return tool
}