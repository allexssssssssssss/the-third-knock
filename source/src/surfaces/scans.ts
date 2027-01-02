import * as T from 'three';

// All colour scans live in this build. A static Vite URL also works under
// a project prefix. A texture belongs to its scene material, never the DOM.
const urls={
 burntVelour:new URL('../../assets/surfaces/burntVelour.webp',import.meta.url).href,
 ringGold:new URL('../../assets/surfaces/ringGold.webp',import.meta.url).href,
 yardClay:new URL('../../assets/surfaces/yardClay.webp',import.meta.url).href,
 veteran:new URL('../../assets/surfaces/veteran.webp',import.meta.url).href,
 recruit:new URL('../../assets/surfaces/recruit.webp',import.meta.url).href,
 lace:new URL('../../assets/surfaces/lace.webp',import.meta.url).href,
 cartouche:new URL('../../assets/surfaces/cartouche.webp',import.meta.url).href,
 ironConsole:new URL('../../assets/surfaces/ironConsole.webp',import.meta.url).href,
 couched:new URL('../../assets/surfaces/couched.webp',import.meta.url).href,
 wetPave:new URL('../../assets/surfaces/wetPave.webp',import.meta.url).href,
 slate:new URL('../../assets/surfaces/slate.webp',import.meta.url).href,
 shellArm:new URL('../../assets/surfaces/shellArm.webp',import.meta.url).href,
 capital:new URL('../../assets/surfaces/capital.webp',import.meta.url).href,
 smoulder:new URL('../../assets/surfaces/smoulder.webp',import.meta.url).href,
 dropLake:new URL('../../assets/surfaces/dropLake.webp',import.meta.url).href,
 wingLeaf:new URL('../../assets/surfaces/wingLeaf.webp',import.meta.url).href,
 floss:new URL('../../assets/surfaces/floss.webp',import.meta.url).href,
 spandrel:new URL('../../assets/surfaces/spandrel.webp',import.meta.url).href,
 aria:new URL('../../assets/surfaces/aria.webp',import.meta.url).href,
 spectator:new URL('../../assets/surfaces/spectator.webp',import.meta.url).href,
 companion:new URL('../../assets/surfaces/companion.webp',import.meta.url).href,
 pulley:new URL('../../assets/surfaces/pulley.webp',import.meta.url).href,
 fresco:new URL('../../assets/surfaces/fresco.webp',import.meta.url).href,
 balustrade:new URL('../../assets/surfaces/balustrade.webp',import.meta.url).href,
 cord:new URL('../../assets/surfaces/cord.webp',import.meta.url).href,
 ruinWall:new URL('../../assets/surfaces/ruinWall.webp',import.meta.url).href,
 sootWood:new URL('../../assets/surfaces/sootWood.webp',import.meta.url).href,
 tuft:new URL('../../assets/surfaces/tuft.webp',import.meta.url).href,
 applique:new URL('../../assets/surfaces/applique.webp',import.meta.url).href,
 swag:new URL('../../assets/surfaces/swag.webp',import.meta.url).href,
 allegory:new URL('../../assets/surfaces/allegory.webp',import.meta.url).href,
 labour:new URL('../../assets/surfaces/labour.webp',import.meta.url).href,
 finial:new URL('../../assets/surfaces/finial.webp',import.meta.url).href,
 scald:new URL('../../assets/surfaces/scald.webp',import.meta.url).href,
 linen:new URL('../../assets/surfaces/linen.webp',import.meta.url).href,
 hide:new URL('../../assets/surfaces/hide.webp',import.meta.url).href,
 pores:new URL('../../assets/surfaces/pores.webp',import.meta.url).href,
 rug:new URL('../../assets/surfaces/rug.webp',import.meta.url).href,
 smokePaint:new URL('../../assets/surfaces/smokePaint.webp',import.meta.url).href,
 lantern:new URL('../../assets/surfaces/lantern.webp',import.meta.url).href,
 lyre:new URL('../../assets/surfaces/lyre.webp',import.meta.url).href,
 corbel:new URL('../../assets/surfaces/corbel.webp',import.meta.url).href,
 ashlar:new URL('../../assets/surfaces/ashlar.webp',import.meta.url).href,
 pave:new URL('../../assets/surfaces/pave.webp',import.meta.url).href,
 zinc:new URL('../../assets/surfaces/zinc.webp',import.meta.url).href,
 coal:new URL('../../assets/surfaces/coal.webp',import.meta.url).href,
 parquet:new URL('../../assets/surfaces/parquet.webp',import.meta.url).href,
 walnut:new URL('../../assets/surfaces/walnut.webp',import.meta.url).href,
 velvet:new URL('../../assets/surfaces/velvet.webp',import.meta.url).href,
 gilt:new URL('../../assets/surfaces/gilt.webp',import.meta.url).href,
 plaster:new URL('../../assets/surfaces/plaster.webp',import.meta.url).href,
 oak:new URL('../../assets/surfaces/oak.webp',import.meta.url).href,
 damask:new URL('../../assets/surfaces/damask.webp',import.meta.url).href,
 rubble:new URL('../../assets/surfaces/rubble.webp',import.meta.url).href,
};
export type Finish=keyof typeof urls;
const bank=new Map<Finish,{texture:T.Texture;users:number}>();
const pending=new Set<Promise<void>>();
export let scanRevision=0;
export const finishReady=async()=>{await Promise.all(Array.from(pending))};
export function bindScan(material:T.Material, id:Finish){
 let entry=bank.get(id);
 if(!entry){
  const texture=new T.Texture();
  texture.name='Le Peletier / '+id;
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.magFilter=T.LinearFilter;texture.anisotropy=4;
  texture.colorSpace=T.SRGBColorSpace;
  // The small neutral texel keeps the animation independent from decode.
  if(typeof Image!=='undefined'&&typeof document!=='undefined'){
   const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
   const ctx=canvas.getContext('2d');
   if(ctx){ctx.fillStyle='#98918a';ctx.fillRect(0,0,1,1);texture.image=canvas;texture.needsUpdate=true}
   const picture=new Image();picture.decoding='async';picture.src=urls[id];
   const promise=picture.decode().then(()=>{
    if(bank.get(id)?.texture===texture){texture.dispose();texture.image=picture;texture.needsUpdate=true}
   }).catch(()=>{console.warn('Material unavailable: '+id)}).finally(()=>{pending.delete(promise);if(!pending.size)scanRevision++});
   pending.add(promise)
  }
  entry={texture,users:0};bank.set(id,entry)
 }
 const slot=entry;slot.users++;
 const release=()=>{
  material.removeEventListener('dispose',release);
  if(!--slot.users){slot.texture.dispose();bank.delete(id)}
 };
 material.addEventListener('dispose',release);
 return {value:entry.texture}
}

// Dominant plane mapping for building masonry. The grain lives in local
// metres and travels with the surface. Normals come from local displacements.
export const reliefGLSL=`
 #ifndef TTK_SCAN_RELIEF
 #define TTK_SCAN_RELIEF
 vec2 scanPlane(vec3 p) {
   vec3 a=abs(cross(dFdx(p),dFdy(p)));
   return a.y>max(a.x,a.z)?p.xz:a.x>a.z?p.zy:p.xy;
 }
 float fibreY(vec3 c){return dot(c,vec3(.26,.61,.13));}
 vec3 reliefNormal(vec3 n,vec3 viewPosition,float height,float slope) {
   vec3 sx=dFdx(viewPosition),sy=dFdy(viewPosition);
   vec3 r1=cross(sy,n),r2=cross(n,sx);
   float det=dot(sx,r1);
   vec3 grad=(dFdx(height)*r1+dFdy(height)*r2)*sign(det)/max(abs(det),.00000005);
   return normalize(n-grad*min(slope,.54/max(length(grad),.000001)));
 }
 #endif
`;
