import type {BufferGeometry, Group, InstancedMesh, MeshStandardMaterial} from 'three';
import type {Quality} from '../contracts';
import {shape} from './shape';

// Retain the house's light rig. Roll off the very hot reflection from the
// portrait fill on the metal itself, preserving hue on the raised edges.
const brass=`
 outgoingLight*=vec3(.87,.75,.66)*vMount.w;
 outgoingLight/=1.+.47*max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
`;
const opal=`
 // Frosted bell, polished rim, narrow wheel-cut garland at the neck.
 vec2 wheel=vec2(abs(vMount.x)-.155,vMount.z-.19);
 float turn=atan(wheel.x,wheel.y+.0000001);
 float a=vMount.y;
 float footprint=max(fwidth(a),.0001);
 float cut=1.-smoothstep(.0008,.0018+footprint,abs(a-.216-.0045*cos(8.*turn)));
 float ring=1.-smoothstep(.0007,.0014+footprint,abs(a-.23));
 float flute=cos(12.*turn+.17*sin(a*148.+turn));
 float clarity=1.-smoothstep(.003,.012,footprint);
 float engraving=clarity*max(cut,ring);
 float f=smoothstep(.12,.17,a)*(1.-smoothstep(.184,.265,a));
 float lip=smoothstep(.251,.263,a);
 float facing=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
 vec3 shade=mix(vec3(.72,.49,.28),vec3(1.,1.02,1.08),f);
 shade*=vMount.w*(.39+.76*facing)*(.96+.076*clarity*flute-.48*engraving);
 // Filter the narrow tints to the original opal when the complete bell
 // spans only a few pixels. Preserve the existing far rows of house lights.
 shade=mix(vec3(.94,.89,.82),shade,.32+.68*clarity);
 vec3 reflection=reflectedLight.directSpecular+reflectedLight.indirectSpecular;
 reflection/=1.+.29*max(reflection.r,max(reflection.g,reflection.b));
 vec3 frost=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse;
 frost/=1.+1.8*max(frost.r,max(frost.g,frost.b));
 outgoingLight=shade*(.51*frost+totalEmissiveRadiance*(.97+.76*f))
   +reflection*(1.31-.38*engraving)+lip*(frost*.68+totalEmissiveRadiance*.72);
`;
const vary='varying vec4 vMount;\n';
function finish(original:MeshStandardMaterial,glass:boolean){
 const m=original.clone(),key=original.customProgramCacheKey();
 m.color=original.color;m.emissive=original.emissive;
 // Both the complete and detached batches use the same material. Read the
 // theatre's current values for this pass, including the cold/black glass.
 m.onBeforeRender=()=>{
  m.emissiveIntensity=original.emissiveIntensity;
  m.metalness=original.metalness;
  m.roughness=original.roughness
 };
 m.customProgramCacheKey=()=>key+'/ttk/sconce-1/'+(glass?'opal':'brass');
 m.onBeforeCompile=(shader,r)=>{
  original.onBeforeCompile(shader,r);
  shader.vertexShader=vary+'attribute float polish;\n'+shader.vertexShader.replace(
   '#include <begin_vertex>','#include <begin_vertex>\n vMount=vec4(position,polish);');
  shader.fragmentShader=vary+shader.fragmentShader.replace(
   '#include <opaque_fragment>',(glass?opal:brass)+'\n#include <opaque_fragment>')
 };
 return m
}

type Batch=InstancedMesh<BufferGeometry,MeshStandardMaterial>;

/** Install once after InteriorFinish and TierFall have measured the house.
 * No update call, reparenting, additional draw, lamp or texture. Dispose
 * before TierFall and InteriorFinish, including on a quality change. */
export function createBoxSconce(root:Group,quality:Quality,falling?:Group){
 const batches=(part:string)=>{
  const name='hall_sconce_'+part;
  const main=root.getObjectByName(name) as Batch;
  const tier=falling?.getObjectByName('tier_'+name) as Batch|undefined;
  if(!main?.isInstancedMesh||!main.material.isMeshStandardMaterial||
    (falling&&(!tier?.isInstancedMesh||tier.geometry!==main.geometry||tier.material!==main.material))){
   throw new Error('Missing matching sconce batch: '+name)
  }
  return tier?[main,tier]:[main]
 };
 const metal=batches('brackets'),glass=batches('globes');
 const {brackets,globes}=shape(quality);
 function install(nodes:Batch[],geo:BufferGeometry,opal:boolean){
  const first=nodes[0],source=first.material,previous=first.geometry;
  const material=finish(source,opal);
  const restore=nodes.map(node=>{
   const sphere=node.boundingSphere,box=node.boundingBox;
   node.geometry=geo;node.material=material;
   node.boundingSphere=null;node.boundingBox=null;
   if(sphere)node.computeBoundingSphere();
   if(box)node.computeBoundingBox();
   return ()=>{
    if(node.material===material)node.material=source;
    if(node.geometry===geo){
     node.geometry=previous;node.boundingSphere=sphere;node.boundingBox=box
    }
   }
  });
  return ()=>{
   for(const undo of restore)undo();
   geo.dispose();material.dispose()
  }
 }
 const undo=[install(metal,brackets,false),install(glass,globes,true)];
 return {dispose(){for(const release of undo)release();undo.length=0}}
}
