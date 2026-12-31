import {BufferGeometry,Color,Float32BufferAttribute,Mesh,MeshStandardMaterial,Vector3,type Group} from 'three';
import type {Quality} from '../contracts';

type Handle={update(collapse:number):void;apply(enabled:boolean):void;dispose():void};
const live=new WeakMap<Mesh,{q:Quality,handle:Handle}>();
const inert:Handle={update(){},apply(){},dispose(){}};

// A single crushed shoulder on the west edge of bay 0. Pairs are local z
// and recess from x=-7.8 in metres. Neither the outline on the floor nor
// the plaster beyond the first top triangle moves. Both LODs share this lip.
const lip=[
 [-.016,0],[.038,.014],[.054,.031],[.105,.037],[.156,.069],
 [.186,.068],[.207,.105],[.253,.117],[.289,.168],[.323,.175],
 [.348,.134],[.401,.129],[.432,.082],[.493,.051],[.519,.027],
 [.582,.023],[.626,0]
] as const;

// Rise from the floor, recess fraction and colour below the existing soot.
// A thin overhang interrupts the exposed core. Preserve the dark undercut
// and the shoulder above it at low detail.
const beds=[
 [.009,0,0x746758],[.018,.13,0x9f846a],[.034,.39,0xd3c2a8],
 [.046,.46,0xb6a48c],[.055,.61,0x635244],[.073,.552,0x3e322b],
 [.084,.60,0xa18b71],[.098,.78,0xcdbca3],[.112,.81,0xa7947a],
 [.127,1,0x806950]
] as const;

// Batch.quad in annex/foyer builds the first strip as bottom, back, two
// long edges and a west end. Decline a changed or foreign vertex layout.
function fits(g:BufferGeometry){
 const {position:p,normal:n,color:c,uv}=g.attributes,id=g.index;
 if(!p||!n||!c||!uv||!id||id.count!==204||p.count!==136||
    n.count!==136||c.count!==136||uv.count!==136||
    Math.abs(p.getX(4)+7.8)>1e-5||Math.abs(p.getX(6)+7.475)>1e-5||
    Math.abs(p.getY(4)-6.077)>1e-5||Math.abs(p.getY(0)-5.95)>1e-5||
    Math.abs(p.getZ(4)+1.0507)>.0001||Math.abs(p.getZ(7)-1.0431)>.0001||
    Math.abs(p.getZ(6)-1.0909)>.0001)return false;
 return [4,6,7,16,17,18,16,18,19].every((v,i)=>id.getX(i<3?9+i:21+i)===v)
}

function breakEdge(g:BufferGeometry,q:Quality){
 const {position,normal,color,uv}=g.attributes;
 const xyz=Array.from(position.array),norm=Array.from(normal.array);
 const rgb=Array.from(color.array),tex=Array.from(uv.array);
 const ids=Array.from(g.index!.array);
 // Only replace the visible back half-triangle (4,6,7) and west end.
 ids.splice(24,6);ids.splice(9,3);
 const x=position.getX(4),dx=position.getX(6)-x;
 const lo=position.getZ(4),hi=position.getZ(7),far=position.getZ(6);
 const bottom=position.getY(0),top=position.getY(4);
 const point=(i:number)=>new Vector3().fromBufferAttribute(position,i);
 const A=point(16),B=point(17),C=point(18),D=point(19),F=point(6);
 const edge=new Vector3(),face=new Vector3(),tone=new Color(),old=new Color(0x746758);
 // Reuse every original corner on its own plane. Only a genuine facet
 // break needs separate normals and a separate strip of plaster colour.
 const outer=new Map([[A,16],[B,17],[C,18],[D,19]]);
 const plane=new Map([[D,4],[F,6],[C,7]]);
 function tri(a:Vector3,b:Vector3,c:Vector3,paint=0x746758,back=false){
  const share=back?plane:paint===0x746758?outer:undefined;
  face.subVectors(b,a).cross(edge.subVectors(c,a)).normalize();
  tone.setHex(paint);
  for(const p of [a,b,c]){
   const cached=share?.get(p);
   if(cached!==undefined){ids.push(cached);continue}
   const id=xyz.length/3;ids.push(id);share?.set(p,id);
   xyz.push(p.x,p.y,p.z);norm.push(face.x,face.y,face.z);
   const f=share?1:Math.min(1,(p.z-lip[0][0])/.075,(lip[lip.length-1][0]-p.z)/.075);
   rgb.push(old.r+(tone.r-old.r)*f,old.g+(tone.g-old.g)*f,old.b+(tone.b-old.b)*f);
   // Exact affine UV interpolation in the source triangle, including the
   // shared diagonal with the untouched half of the back. G27 still uses
   // the original top height, plane normals and world-space registration.
   if(back){
    const u=(p.x-x)/dx;
    tex.push(u,(p.z-lo-u*(far-hi))/(hi-lo))
   }else tex.push((p.z-lo)/(hi-lo),(p.y-bottom)/(top-bottom))
  }
 }
 const last=lip.length-1;
 const layers=(q==='high'?[0,1,2,3,4,5,6,7,8,9]:[0,2,4,5,7,9]);
 const grid=layers.map(j=>lip.map(([z,d],i)=>{
  const [rise,ratio]=beds[j];
  const inner=j!==0&&j!==9;
  const grain=inner?Math.sin(i*17+(j===5?4:j)*31):0;
  return new Vector3(x+d*(ratio+.048*grain),j===9?top:bottom+rise+.0021*grain,z)
 }));
 // In the yz projection this is a graph, even under the overhanging lip.
 // No detached faces. The first 9 mm continue to bear on the original rim.
 const p=grid[0],end=grid[grid.length-1];
 tri(A,B,p[last]);
 for(let i=0;i<last;i++)tri(A,p[i+1],p[i]);
 for(let j=0;j<grid.length-1;j++){
  const a=grid[j],b=grid[j+1];
  tri(A,a[0],b[0]);tri(B,b[last],a[last]);
  const paint=beds[layers[j+1]][2];
  for(let i=0;i<last;i++){
   if((i+j)%2){
    tri(a[i],a[i+1],b[i+1],paint);tri(a[i],b[i+1],b[i],paint)
   }else{
    tri(a[i],a[i+1],b[i],paint);tri(a[i+1],b[i+1],b[i],paint)
   }
  }
 }
 tri(A,end[0],D);tri(B,C,end[last]);
 // Preserve the old diagonal from D to F. An interior spine on its near
 // side partitions the concave bite into monotone strips, with no T-joints.
 const spine=end.map(v=>new Vector3(x+.947*dx*(v.z-lo)/(far-lo),top,v.z));
 const skin=(a:Vector3,b:Vector3,c:Vector3)=>tri(a,b,c,0x665141,true);
 skin(D,spine[0],end[0]);skin(F,spine[0],D);
 for(let i=0;i<last;i++){
  skin(end[i],spine[i],spine[i+1]);skin(end[i],spine[i+1],end[i+1]);
  skin(F,spine[i+1],spine[i])
 }
 skin(end[last],spine[last],C);skin(F,C,spine[last]);
 const out=new BufferGeometry();
 out.name=g.name;
 out.setAttribute('position',new Float32BufferAttribute(xyz,3));
 out.setAttribute('normal',new Float32BufferAttribute(norm,3));
 out.setAttribute('color',new Float32BufferAttribute(rgb,3));
 out.setAttribute('uv',new Float32BufferAttribute(tex,2));
 out.setIndex(ids);out.computeBoundingBox();out.computeBoundingSphere();
 return out
}

/** Install in the foyer after the chip batch and its baked contact mask.
 * The first slab lands when (.59-.28)/.31 reaches one in annex/foyer.
 * Keep the original buffers in flight. Impact breaks the edge in place. */
export function createPlasterEdge(root:Group,quality:Quality):Handle{
 const panel=root.getObjectByName('slab_0');
 if(root.name!=='annex_foyer'||!(panel instanceof Mesh)||
    !(panel.material instanceof MeshStandardMaterial)||panel.material.name!=='annex_chips'||
    !(panel.geometry instanceof BufferGeometry))return inert;
 const prior=live.get(panel);
 if(prior?.q===quality)return prior.handle;
 prior?.handle.dispose();
 const original=panel.geometry;
 if(!fits(original))return inert;
 const chipped=breakEdge(original,quality);
 let landed=false,enabled=true,dead=false;
 const sync=()=>{
  if(dead||(panel.geometry!==original&&panel.geometry!==chipped))return;
  panel.geometry=landed&&enabled?chipped:original
 };
 const handle:Handle={
  update(collapse){landed=Number.isFinite(collapse)&&collapse>=.59;sync()},
  apply(on){enabled=on;sync()},
  dispose(){
   if(dead)return;
   dead=true;live.delete(panel);original.removeEventListener('dispose',handle.dispose);
   if(panel.geometry===chipped)panel.geometry=original;
   chipped.dispose()
  }
 };
 live.set(panel,{q:quality,handle});
 original.addEventListener('dispose',handle.dispose);
 return handle
}
