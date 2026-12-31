import {Mesh,MeshStandardMaterial} from 'three';
import type {Quality} from '../contracts';
import {boltX,boltY,jointHalf,jointHeight,joints,large,makeShoes,row,singles,small} from './shape';

// Follow the same punch centres in the material and in the actual mesh.
// The narrow occlusion at each seat belongs to its receiving face.
const nearest=(xs:readonly number[])=>xs.map(x=>'abs(shx-'+x+')').reduce((a,b)=>'min('+a+','+b+')');
const common=/* glsl */`
varying vec4 vShoe;
float shoeHash(vec2 q){
 vec3 p=fract(vec3(q.xyx)*vec3(.1031,.1030,.0973));
 p+=dot(p,p.yzx+33.33);
 return fract((p.x+p.y)*p.z);
}
float shoeScale(vec2 p){
 vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
 return mix(mix(shoeHash(a),shoeHash(a+vec2(1.,0.)),b.x),
            mix(shoeHash(a+vec2(0.,1.)),shoeHash(a+vec2(1.)),b.x),b.y);
}
`;
const surface=/* glsl */`
 vec2 shP=vShoe.xy;
 float shx=abs(shP.x),shy=shP.y-${row};
 float shPixel=clamp(length(fwidth(shP)),.00035,.08);
 float shAA=.34*shPixel;
 float shJoint=${nearest(joints)};
 vec2 shR=vec2(shJoint,abs(shy))-vec2(${jointHalf},${jointHeight});
 float shSeam=max(max(shR.x,shR.y),.707107*(shR.x+shR.y+.018));
 vec2 shSeat=vShoe.w<.5?vec2(${nearest(singles)},shy):vec2(shJoint-${boltX},abs(shy)-${boltY});
 float shRadius=vShoe.w<.5?${large}:${small};
 float shContact=length(shSeat)-shRadius;
 float shAO=1.;
 if(vShoe.w<1.5){
  shAO=.21+.79*smoothstep(-.001-shAA,.014+shAA,shContact);
  if(vShoe.w<.5)shAO*=.29+.71*smoothstep(-.002-shAA,.019+shAA,shSeam);
 }
 // Scale gathers on the recessed web. Drawn-out mill marks and interrupted
 // scuffs live in local coordinates and fade below pixel size.
 float shCloud=shoeScale(shP*vec2(3.21,17.4)+4.);
 float shStreak=shoeScale(shP*vec2(32.,5.35)+shCloud);
 float shFine=(shoeScale(shP*vec2(43.,385.)+shStreak*.61)-.5)*(1.-smoothstep(.0008,.011,shPixel));
 float shWear=smoothstep(.71,1.35,vColor.r);
 float shOxide=clamp(.17+.49*(shCloud-.43)+.58*(shStreak-.47)-.39*shWear+.21*(1.-shAO),0.,1.);
 vec3 shTint=mix(vec3(.84,.94,1.08),vec3(1.24,.75,.49),shOxide);
 float shGrain=1.+.32*(shCloud-.5)+.23*(shStreak-.5)+.39*shFine;
 diffuseColor.rgb*=shAO*shTint*shGrain;
`;
// The response of the rolled edges follows the direction of the opening.
// It is bounded by the actual indirect light and vanishes in darkness.
const glint=/* glsl */`
 vec3 shRay=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
 float shBand=1.-smoothstep(.06,.68,abs(shRay.y-.51));
 vec3 shReturn=mix(vec3(1.21,.85,.58),vec3(.58,.78,1.09),smoothstep(-.45,.24,shRay.y));
 outgoingLight+=min(reflectedLight.indirectDiffuse,vec3(.064))*shReturn*(.10+.47*shBand)*(.35+shWear);
`;

/** Imagined stage-side ironwork. The parent's mechanism still owns pose,
 * visibility and wear. No references to the original iron are mutated. */
export function createBeamShoes(beam:Mesh,quality:Quality){
 const metal=new MeshStandardMaterial({name:'rolled_iron',vertexColors:true,metalness:.51,roughness:.52});
 function finish(){
  const m=beam.material;
  if(m instanceof MeshStandardMaterial){
   metal.color.copy(m.color);
   metal.roughness=.46+.64*(m.roughness-.48)
  }else metal.color.set(0x42474d)
 }
 finish();
 metal.onBeforeRender=finish;
 metal.customProgramCacheKey=()=>'ttk/rolled-iron/1';
 metal.onBeforeCompile=s=>{
  s.vertexShader='attribute float shoeStock;\nvarying vec4 vShoe;\n'+s.vertexShader.replace(
   '#include <begin_vertex>','#include <begin_vertex>\n vShoe=vec4(position,shoeStock);');
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\n'+common)
   .replace('#include <color_fragment>','#include <color_fragment>\n'+surface)
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=clamp(roughnessFactor+.21*shOxide-.19*shWear+.14*shFine,.315,.87);')
   .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n metalnessFactor=clamp(metalnessFactor+.12*shWear-.29*shOxide,.23,.69);')
   .replace('#include <opaque_fragment>',glint+'\n#include <opaque_fragment>')
 };
 const root=new Mesh(makeShoes(quality),metal);
 root.name='stage_iron_shoes';
 root.userData={evidence:'invented',basis:'Imagined iron straps, chafing edges and peened fasteners on the upstage web.'};
 root.receiveShadow=beam.receiveShadow;
 root.matrixAutoUpdate=false;
 beam.add(root);
 let disposed=false;
 function dispose(){
  if(disposed)return;
  disposed=true;
  root.removeFromParent();metal.onBeforeRender=()=>{};
  root.geometry.dispose();metal.dispose()
 }
 return {root,dispose}
}
