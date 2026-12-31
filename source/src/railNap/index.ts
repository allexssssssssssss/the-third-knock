import {Mesh,MeshStandardMaterial,Vector3,type Group} from 'three';

// Measure the front at the shoulder and at the tip once. Only the
// upright velvet apron reaches below y=0 in this batch. Both returns
// share the same mitre, and the cap is set back slightly from its ends.
function mitre(mesh:Mesh){
 const p=mesh.geometry.getAttribute('position');
 let shoulder=0,front=-Infinity,end=0,tip=-Infinity;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  if(x<=0||x>=5.76||y>=0||y<=-.05)continue;
  if(z>front){front=z;shoulder=x}
  if(x>end||x===end&&z>tip){end=x;tip=z}
 }
 const slope=end>shoulder?(front-tip)/(end-shoulder):0;
 return new Vector3(shoulder,slope,Math.hypot(1,slope)-1)
}

// These two pads are part of the same mesh as the tall proscenium panels.
// Work before Three's BRDF, after InteriorFinish and its existing discard.
// The fixed chart wraps over the top, with a slight bias to the pile.
const nap=`
 float railEnd=max(0.,abs(vBenchPoint.x)-railMitre.x);
 float railShift=railEnd*railMitre.y;
 if (railVisit > .5 && abs(vBenchPoint.x)<5.76 &&
     vBenchPoint.z+railShift>3.70 && vBenchPoint.z+railShift<4.04 &&
     vBenchPoint.y>-.05 && vBenchPoint.y<.27) {
   // Use the unbent cross-section and length along the actual fabric.
   vec3 rp=vBenchPoint;
   rp.z+=railShift;
   rp.x+=sign(rp.x)*railEnd*railMitre.z;
   float top=vBenchFace.x;
   float h=mix(rp.y,4.20-rp.z,top);
   vec2 xy=vec2(1.82*rp.x-.28*h,.73*h+.061*rp.x);
   vec2 tufts=texture2D(benchStock,xy).rg-.5;
   float nearPad=1.-smoothstep(2.6,5.4,length(vViewPosition));
   float face=(1.-top)*step(4.,rp.z);
   float lip=face*smoothstep(.136,.186,rp.y+.008*tufts.x);
   float hem=face*(1.-smoothstep(-.04,.017,rp.y));
   float tilt=.26*lip-.16*hem+.044*tufts.x;
   // A narrow return under the cushion lies in the shadow of its turn.
   // The main roll spans z=3.72..3.98. Shape both edges across that
   // width instead of putting a bright, flat strip along the barrier.
   float cap=step(.22,rp.y);
   float across=clamp((rp.z-3.85)/.13+.057*tufts.x,-1.,1.);
   float roll=top*mix(.32,.44*across*abs(across),cap);
   float bevel=sign(rp.x)*railMitre.y*smoothstep(0.,.012,railEnd);
   vec2 tangentXZ=normalize(vec2(1.,-bevel));
   vec2 fibresXZ=.082*tufts.y*tangentXZ+roll*vec2(-tangentXZ.y,tangentXZ.x);
   vec3 brush=mat3(viewMatrix)*vec3(fibresXZ.x,tilt,fibresXZ.y);
   vec3 raised=normalize(normal+brush);
   vec3 eye=normalize(vViewPosition);
   float graze=1.-clamp(dot(raised,eye),0.,1.);
   // Hall dye already carries age and the trial's deposited soot. Keep a
   // darkened remnant on a standing but heavily smoke-stained apron.
   #ifdef USE_MAP
    float dye=smoothstep(.015,.37,diffuse.r);
   #else
    float dye=smoothstep(.015,.095,diffuse.r);
   #endif
   vec3 warp=mix(vec3(.064,.006,.010),vec3(.194,.013,.026),dye);
   float lay=.95+.54*tufts.x+.28*tufts.y;
   float loft=lay*(1.+.13*lip-.46*hem-.19*top);
   vec3 coat=warp*loft+vec3(.076,.021,.017)*graze*graze*(.25+.75*dye);
   // Keep the existing damask in relief under the brushed nap. No
   // emission: the rolled shoulder and the wear respond to incident light.
   float backscatter=mix(.205,.51-.25*across*across,cap);
   vec3 padColor=(coat+.53*diffuseColor.rgb)*mix(1.,backscatter,top);
   diffuseColor.rgb=mix(diffuseColor.rgb,padColor,nearPad);
   roughnessFactor=mix(roughnessFactor,mix(.91-.084*lip-.07*tufts.x,.98,top),nearPad);
   normal=normalize(mix(normal,raised,nearPad));
 }
`;

/** Install once after InteriorFinish. Only a uniform changes on entering
 * or leaving the auditorium. The theatre still owns material and maps. */
export function createRailNap(root:Group){
 const target=root.getObjectByName('proscenium_velvet_panels');
 const material=target instanceof Mesh?target.material:undefined;
 if(!(target instanceof Mesh)||!(material instanceof MeshStandardMaterial)||material.name!=='mat_velvet_hall')
  return {apply(_active:boolean){},dispose(){}};

 const original=material.onBeforeCompile;
 const cache=material.customProgramCacheKey,base=cache.call(material);
 const visit={value:0},cut={value:mitre(target)};
 const hook:typeof original=function(shader,renderer){
  original.call(material,shader,renderer);
  if(shader.uniforms.benchProfile?.value!==4||!shader.uniforms.benchStock)return;
  const anchor='#include <lights_physical_fragment>';
  shader.uniforms.railVisit=visit;
  shader.uniforms.railMitre=cut;
  shader.fragmentShader='uniform float railVisit;\nuniform vec3 railMitre;\n'+shader.fragmentShader.replace(anchor,nap+'\n'+anchor)
 };
 const key=()=>base+'/ttk/rail-nap-3';
 material.onBeforeCompile=hook;
 material.customProgramCacheKey=key;
 material.needsUpdate=true;
 let disposed=false;
 return {
  apply(active:boolean){visit.value=!disposed&&active?1:0},
  dispose(){
   if(disposed)return;
   disposed=true;
   visit.value=0;
   if(material.onBeforeCompile===hook)material.onBeforeCompile=original;
   if(material.customProgramCacheKey===key)material.customProgramCacheKey=cache;
   material.needsUpdate=true
  }
 }
}
