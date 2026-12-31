import {Euler,Group,Matrix4,Mesh,Quaternion,Vector3,
 type BufferGeometry,type MeshStandardMaterial} from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {Digit,forearm,Palm} from '../theatre/performerHand';
import type {PerformerMaterialBank} from '../theatre/performerMaterials';
import {tailor} from '../theatre/performerTailoring';
import type {Quality} from '../contracts';
import {ease} from '../director/math';
import {webs} from './webs';

// One closed hand with five joined webs, built from the same wrist and
// finger sections as the spectator in the earlier present-day scene.
// Bake the relaxed and loaded poses once. The index pad stays fixed
// while the other knuckles uncurl, so no reskinning is needed at runtime.
function lift(d:Digit,angle:number){
 const o=d.base.position;
 for(const part of [d.mesh,d.nail])part.geometry.translate(-o.x,-o.y,-o.z)
  .rotateX(angle).translate(o.x,o.y,o.z)
}
function oppose(d:Digit,other:boolean){
 const o=d.base.position;
 for(const part of [d.mesh,d.nail]){
  const g=part.geometry.translate(-o.x,-o.y,-o.z);
  if(other)g.rotateX(-.07).rotateZ(-.21);
  else g.rotateY(.51).rotateX(.18);
  g.translate(o.x,o.y,o.z)
 }
}

function frame(q:Quality,other:boolean,rotation:Quaternion,m:PerformerMaterialBank){
 const base=new Group(),arm=forearm(q),palm=new Palm(q,m.skinMat);
 const digits=Array.from({length:5},(_,i)=>new Digit(i,q,base,m.skinMat,m.nailMat));
 for(const [i,d] of digits.entries()){
  const open=other&&i>0&&i<4;
  const flex=i===0?.34:open?.48:.33;
  d.apply(open||other&&i===4?'palm':'point',flex,digits[0].tip.position,false);
  if(i===4)oppose(d,other);
  if(open)lift(d,[0,.157,.052,-.066][i])
 }
 palm.bend(rotation,digits,false,arm);
 const skin=[...digits.map(d=>d.mesh.geometry),palm.mesh.geometry,arm];
 const plates=digits.map(d=>d.nail.geometry);
 const count=skin[0].attributes.position.count;
 for(const part of skin){
  const rest=part.attributes.position.clone();
  if(part===palm.mesh.geometry)palm.restBoundary(rest);
  part.setAttribute('actorRest',rest);
  if(part!==arm)part.applyQuaternion(rotation)
 }
 for(const plate of plates)plate.applyQuaternion(rotation);
 const hand=mergeGeometries(skin),nails=mergeGeometries(plates);
 webs(hand,skin,q);
 relax(hand,skin,digits,rotation,other,false);
 relax(nails,plates,digits,rotation,other,true);
 for(const g of skin)g.dispose();
 for(const g of plates)g.dispose();
 return {hand,nails,count}
}

// Fold the second pose about each metacarpal in the baked arm frame.
// The web at the root and the entire index stay put. Distal skin and
// nail share the same rigid arc. Avoid a second copy of the wrist rig.
function relax(g:BufferGeometry,parts:BufferGeometry[],digits:Digit[],rotation:Quaternion,
 other:boolean,nail:boolean){
 const p=g.attributes.position,n=g.attributes.normal;
 const end=p.clone(),slope=n.clone();
 const v=new Vector3(),u=new Vector3(),pivot=new Vector3(),motion=new Quaternion();
 const inverse=rotation.clone().invert();
 let first=parts[0].attributes.position.count;
 for(let i=1;i<5;i++){
  const count=parts[i].attributes.position.count;
  pivot.copy(digits[i].base.position).applyQuaternion(rotation);
  const a=i===4?other?.156:.1:other?.058*(1+.36*i):.155+.023*i;
  motion.setFromEuler(new Euler(a,i===4&&!other?.15:0,0)).premultiply(rotation).multiply(inverse);
  for(let k=first;k<first+count;k++){
   const mix=nail?1:ease(.06,.34,(k-first)/count);
   if(!mix)continue;
   v.fromBufferAttribute(p,k);
   u.copy(v).sub(pivot).applyQuaternion(motion).add(pivot);
   v.lerp(u,mix);end.setXYZ(k,v.x,v.y,v.z);
   v.fromBufferAttribute(n,k);u.copy(v).applyQuaternion(motion);
   v.lerp(u,mix).normalize();slope.setXYZ(k,v.x,v.y,v.z)
  }
  first+=count
 }
 g.morphAttributes.position=[end];g.morphAttributes.normal=[slope];g.computeBoundingSphere();
}

function secondSkin(src:MeshStandardMaterial,hex:number){
 const m=src.clone();m.color.setHex(hex);
 m.onBeforeCompile=src.onBeforeCompile;m.customProgramCacheKey=src.customProgramCacheKey;
 return m
}

// The neighbour has a shorter turned cuff with two woven edges.
function knitted(q:Quality,cloth:MeshStandardMaterial){
 const g=tailor(q,'modern'),p=g.attributes.position,uv=g.attributes.uv,cut=g.attributes.tailor;
 for(let i=0;i<p.count;i++){
  const d=cut.getW(i),a=2*Math.PI*uv.getX(i);
  const t=1-ease(92,154,d),rib=.00097*Math.sin(16*a+.02*d);
  const drape=.0023*Math.sin(6*a-.046*d)*ease(78,116,d);
  const k=1+.088*t;
  p.setXYZ(i,p.getX(i)*k+(rib*t+drape)*Math.cos(a),
   p.getY(i)+.016*t+.0028*Math.sin(a+.39),p.getZ(i)*k+(rib*t+drape)*Math.sin(a));
 }
 g.computeVertexNormals();g.computeBoundingSphere();
 const m=secondSkin(cloth,0x307675),base=m.onBeforeCompile;
 m.customProgramCacheKey=()=>'afterHands/rib';
 m.onBeforeCompile=(s,r)=>{
  base.call(m,s,r);
  s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',`
   float atRib=vTailor.w;
   float yarn=cos(actorUV.x*100.531+.022*atRib);
   float ribMask=1.-smoothstep(89.,97.,atRib);
   float lines=1.-smoothstep(.72,1.58,min(abs(atRib-51.),abs(atRib-57.)));
   diffuseColor.rgb*=1.+(.5+.18*yarn)*ribMask;
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.57,.376,.204)*vTailor.y*(1.+.21*yarn),lines*.88);
   #include <normal_fragment_maps>
  `)
 };
 return new Mesh(g,m)
}

export function makeHand(q:Quality,other:boolean,m:PerformerMaterialBank){
 const profile=other?.405:.473,incline=other?-.044:-.108;
 const tilt=new Quaternion().setFromEuler(new Euler(incline-profile,other?-.307:-.319,0,'XYZ'));
 const loaded=frame(q,other,tilt,m);
 const skin=new Mesh(loaded.hand,other?secondSkin(m.skinMat,0xb87e64):m.skinMat);
 const nail=new Mesh(loaded.nails,other?secondSkin(m.nailMat,0x9d4754):m.nailMat);
 if(other){
  skin.material.emissive.setHex(0x9b6453);skin.material.emissiveIntensity=.107;
  nail.material.emissive.setHex(0x94414a);nail.material.emissiveIntensity=.105;
  nail.material.roughness=.34
 }
 const sleeve=other?knitted(q,m.sleeveMat):new Mesh(tailor(q,'modern'),m.sleeveMat);
 const arm=new Group(),hand=new Group(),parts=[skin,nail,sleeve];
 hand.name=other?'neighbour':'spectator';arm.name=hand.name+'.arm';
 for(const [i,part] of parts.entries())part.name=hand.name+['.skin','.nails','.cuff'][i];
 hand.add(arm);arm.add(...parts);
 const across=new Vector3(0,0,-1),toward=new Vector3(-Math.cos(incline),-Math.sin(incline),0);
 arm.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(across,toward,
  new Vector3().crossVectors(across,toward)));
 // Locate the actual low point of the rounded pad at this tessellation.
 const point=new Vector3(),pad=new Vector3(0,Infinity,0);
 for(let i=0;i<loaded.count;i++){
  point.fromBufferAttribute(skin.geometry.attributes.position,i).applyQuaternion(arm.quaternion);
  if(point.y<pad.y)pad.copy(point)
 }
 arm.position.copy(pad).negate();
 const size=other?.89:1;
 hand.scale.set(size,size,other?-size:size);
 skin.userData.indexCount=loaded.count;
 const flex=(u:number)=>{skin.morphTargetInfluences![0]=nail.morphTargetInfluences![0]=u};
 function dispose(){
  for(const p of parts){p.geometry.dispose();if(other)p.material.dispose()}
  arm.clear();hand.clear()
 }
 return {hand,flex,dispose}
}
