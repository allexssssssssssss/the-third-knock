import {BufferGeometry,Float32BufferAttribute,Vector3} from 'three';
import type {Quality} from '../contracts';

// Stage side of the iron beam. The structural member, guide and bottom
// flange remain the measuring surfaces. All dimensions below are local.
const back=-.010, web=-.014, cover=-.0212;
export const row=.149, jointHalf=.14, jointHeight=.057;
export const joints=[1.55,4.76] as const;
export const singles=[.33,.945,2.24,2.94,3.55,4.14,5.585] as const;
export const boltX=.076,boltY=.026,small=.0218,large=.031;
const tau=Math.PI*2;
type Node={p:Vector3;l:number;n?:Vector3};
const at=(x:number,y:number,z:number,l:number,n?:Vector3):Node=>({p:new Vector3(x,y,z),l,n});

// A shallow forged channel follows the existing web. The broad upper table
// catches cool incident light. The heel rests behind the projecting shoe.
// [height, depth, relative reflectance]. No geometry at the plumb station.
const SECTION=[
 [.061,-.010,.20],[.062,-.026,.22],[.067,-.032,.57],
 [.076,-.032,.77],[.084,-.019,1.52],[.088,web,.28],
 [.102,web,.62],[.197,web,.68],[.209,web,.29],
 [.214,-.021,.39],[.226,-.025,.84],[.233,-.022,1.64],
 [.239,back,.82]
] as const;

export function makeShoes(quality:Quality){
 const high=quality==='high';
 const xyz:number[]=[],normals:number[]=[],tones:number[]=[],surface:number[]=[];
 const ab=new Vector3(),ac=new Vector3();
 let stock=0;
 function triangle(a:Node,b:Node,c:Node){
  const n=ab.subVectors(b.p,a.p).cross(ac.subVectors(c.p,a.p));
  if(n.lengthSq()<1e-20)return; // trimmed returns meet at the two heels
  n.normalize();
  for(const v of [a,b,c]){
   const d=v.n??n;
   xyz.push(v.p.x,v.p.y,v.p.z);
   normals.push(d.x,d.y,d.z);
   tones.push(v.l,v.l,v.l);
   surface.push(stock);
  }
 }
 function quad(a:Node,b:Node,c:Node,d:Node){
  triangle(a,b,c);triangle(a,c,d)
 }
 function channel(left:number,right:number,steps:number){
  const strips=Array.from({length:steps+1},(_,i)=>{
   const x=left+(right-left)*i/steps;
   return SECTION.map(([y,z,v],j)=>{
    const l=v*(.98+.047*Math.sin(3.43*x+j*.27)+.031*Math.cos(8.82*x+j*.19));
    return at(x,y,z,l)
   })
  });
  for(let i=1;i<=steps;i++)for(let j=1;j<SECTION.length;j++){
   const a=strips[i-1],b=strips[i];
   quad(a[j-1],a[j],b[j],b[j-1])
  }
  // Fold both ends back against the parent. There is no coplanar back face.
  for(const edge of [0,steps]){
   const p=strips[edge],heel=p.map(v=>at(v.p.x,v.p.y,back,.15));
   for(let j=1;j<SECTION.length;j++){
    if(edge)quad(heel[j-1],p[j-1],p[j],heel[j]);
    else quad(heel[j],p[j],p[j-1],heel[j-1])
   }
  }
 }
 // The right wedge reaches further inward than the left guide. The short
 // unplated slots allow the measuring rays to strike bare iron at x=0
 // and x=-5.20, even at the largest cant.
 channel(-6.06,-5.356,1);channel(5.356,5.76,1);
 // A 10 mm joint leaves the exact centre visible. At each of the four
 // splice plates a 6 mm butt joint divides the channel under the strap.
 for(const side of [-1,1]){
  const span=(a:number,b:number,n:number)=>side>0?channel(a,b,n):channel(-b,-a,n);
  span(.005,joints[0]-.003,high?2:1);
  span(joints[0]+.003,joints[1]-.003,high?4:1);
  span(joints[1]+.003,5.044,1)
 }

 function plate(x:number){
  stock=1;
  function rim(dx:number,z:number,v:number){
   const w=jointHalf-dx,h=jointHeight-dx,k=.018;
   return [[w,-h+k],[w,h-k],[w-k,h],[-w+k,h],[-w,h-k],[-w,-h+k],[-w+k,-h],[w-k,-h]]
    .map(([u,y])=>at(x+u,row+y,z,v*(.94+.08*y/h)))
  }
  const rings=[rim(0,web,.14),rim(0,cover+.003,.38),rim(.005,cover,1.08)];
  const centre=at(x,row,cover,.64);
  for(let i=0;i<8;i++){
   const j=(i+1)%8;
   for(let k=1;k<rings.length;k++){
    const a=rings[k-1],b=rings[k];quad(a[i],b[i],b[j],a[j])
   }
   triangle(rings[2][i],centre,rings[2][j])
  }
 }
 // A dark washer seat, a polished lip and a domed cast head. The normals
 // roll over the crown but break where the head meets the flat washer.
 function stud(x:number,y:number,z:number,r:number){
  stock=2;
  const n=high?10:7,h=r===large?.021:.0165,seed=x*9.1+y*24.3;
  const value=1+.088*Math.sin(seed);
  const stack=high?
   [[1,0,.19,.995],[.99,.16,.29,.975],[.90,.235,1.16,.22],[.67,.235,.21,.03],
    [.603,.55,.72,.90],[.402,.88,1.55,.47]]:
   [[1,0,.18,.99],[.92,.226,.92,.35],[.67,.226,.25,.03],[.46,.82,1.49,.62]];
  const rings=stack.map(([scale,depth,tone,nr])=>Array.from({length:n},(_,i)=>{
   const a=tau*i/n+.19*Math.sin(seed),c=Math.cos(a),s=Math.sin(a);
   const wobble=1+.013*Math.sin(3*a+seed)+.008*Math.cos(a*5-seed);
   const d=r*scale*wobble,polish=1+.09*c+.12*s;
   const normal=new Vector3(nr*c,nr*s,-Math.sqrt(1-nr*nr));
   return at(x+c*d,y+s*d,z-depth*h,tone*value*polish,normal)
  }));
  const tip=at(x+.00048*Math.sin(seed),y+.00042*Math.cos(seed),z-h,1.42*value,new Vector3(0,0,-1));
  for(let i=0;i<n;i++){
   const j=(i+1)%n;
   for(let k=1;k<rings.length;k++){
    const a=rings[k-1],b=rings[k];
    quad(a[i],b[i],b[j],a[j])
   }
   const end=rings[rings.length-1];triangle(end[i],tip,end[j])
  }
 }
 for(const s of [-1,1]){
  for(const x of joints){
   plate(s*x);
   for(const u of [-boltX,boltX])for(const v of [-boltY,boltY])stud(s*x+u,row+v,cover,small)
  }
  for(const x of singles)stud(s*x,row,web,large)
 }
 const g=new BufferGeometry();
 g.setAttribute('position',new Float32BufferAttribute(xyz,3));
 g.setAttribute('normal',new Float32BufferAttribute(normals,3));
 g.setAttribute('color',new Float32BufferAttribute(tones,3));
 g.setAttribute('shoeStock',new Float32BufferAttribute(surface,1));
 g.computeBoundingBox();g.computeBoundingSphere();
 return g
}
