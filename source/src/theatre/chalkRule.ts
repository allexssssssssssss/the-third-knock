import {BufferGeometry,DataTexture,Float32BufferAttribute,LinearFilter,LinearMipmapLinearFilter,SRGBColorSpace} from 'three';
import {SITE} from '../contracts';

// UV follows a single pencil rule around the arris. The short return
// helps the carpenter sight the mark from the other side of the post.
const start=-.262,edge=.435-SITE.chalk[2],end=edge+.239,half=.128;
function layout(stone:boolean){
 const [x,y,z]=SITE.chalk;
 // The dressed post ends at z=.45 and its gilt moulding starts at x+.13.
 // Keep the datum on the inner wall fixed and taper the return before the gilt.
 const faceZ=stone?.4507:.4357,turn=stone?faceZ-z:edge;
 const inner=x-.0007,lip=stone?inner:x,outer=x+(stone?.125:.239);
 const p:number[]=[],uv:number[]=[],nx:number[]=[];
 function corner(u:number,v:number,front:boolean){
  const faceX=u===end?outer:lip;
  p.push(front?faceX:inner,y+v,front?faceZ:z+u);
  uv.push((u-start)/(end-start),.5+.5*v/half);
  nx.push(front?0:-1,0,front?1:0)
 }
 for(const face of [false,true]){
  const a=face?turn:start,b=face?end:turn;
  corner(a,-half,face);corner(b,-half,face);corner(b,half,face);
  corner(b,half,face);corner(a,half,face);corner(a,-half,face)
 }
 return {p:new Float32Array(p),uv:new Float32Array(uv),nx,faceZ:Math.fround(faceZ)}
}
const timber=layout(false),masonry=layout(true);
export function ruleGeometry(){
 const g=new BufferGeometry(),{p,nx,uv}=timber;
 g.setAttribute('position',new Float32BufferAttribute(p,3));
 g.setAttribute('normal',new Float32BufferAttribute(nx,3));
 g.setAttribute('uv',new Float32BufferAttribute(uv,2));
 return g
}
/** Reuse the same mesh and GPU attributes across construction, seeks and split views. */
export function fitRule(g:BufferGeometry,stone:boolean){
 const pose=stone?masonry:timber;
 const p=g.getAttribute('position');
 // The last vertex belongs to the front face. Compare both values as Float32.
 if(p.getZ(p.count-1)===pose.faceZ)return;
 const uv=g.getAttribute('uv');
 p.array.set(pose.p);uv.array.set(pose.uv);
 p.needsUpdate=uv.needsUpdate=true;
 if(g.boundingBox)g.computeBoundingBox();
 if(g.boundingSphere)g.computeBoundingSphere()
}
const sat=(x:number)=>Math.max(0,Math.min(x,1));
/** Original pigment field. Patchy transfer on successive ridges, a double
 * strike at the datum and the dust swept off to the outside by the hand. */
export function ruleTexture(){
 const w=768,h=256,data=new Uint8Array(w*h*4);
 let state=18210417;
 const grain=()=>{state=(1664525*state+1013904223)>>>0;return state/4294967296};
 const ridge=new Float32Array(w);
 for(let j=0;j<w;j++)ridge[j]=.52+.19*Math.sin(j*1.218)+.23*grain()+.065*Math.cos(j*.264);
 for(let i=0;i<h;i++)for(let j=0;j<w;j++){
  const x=start+(end-start)*(j+.5)/w,y=half*(2*(i+.5)/h-1),n=grain();
  const gap=ridge[j],seam=x-edge;
  const band=Math.abs(y-.0012*Math.sin(38*x)-.00063*Math.cos(82*x)+.006*seam*(seam>0?1:0));
  const taper=sat((x+.174)*37)*sat((end-.015-x)*25);
  const stripe=.92*taper*sat((.007+.0023*gap-band)*385);
  const vertical=Math.abs(x-.031*y-.0015*Math.sin(66*y));
  const mark=sat((.009-vertical)*231)*sat((.095-Math.abs(y-.008))*48);
  const check=sat((.0045-Math.abs(x-.027+.22*y))*406)*sat((.043-Math.abs(y-.028))*70);
  const tick=sat((.006-Math.abs(seam-.083-.048*y))*310)*sat((.042-Math.abs(y))*66);
  const weight=Math.max(stripe,mark,tick,.71*check);
  const dust=Math.max(taper*Math.exp(-band*78),Math.exp(-vertical*89)*sat((.11-Math.abs(y))*44));
  const speck=(n>.95?.73:.18)*dust;
  const body=weight*(.63+.49*gap)*(.5+.57*n)*sat(1.4*gap+n*.68);
  const intensity=Math.max(0,Math.round(233+15*n-14*(1-gap))),k=(i*w+j)*4;
  data[k]=intensity;data[k+1]=intensity-5;data[k+2]=intensity-16;data[k+3]=Math.round(sat(body+speck)*255)
 }
 const tex=new DataTexture(data,w,h);
 tex.colorSpace=SRGBColorSpace;tex.generateMipmaps=true;tex.magFilter=LinearFilter;
 tex.minFilter=LinearMipmapLinearFilter;tex.anisotropy=4;tex.needsUpdate=true;
 return tex
}
