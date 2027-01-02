import * as T from 'three';
import {castGeometry} from './casts';
import {bindScan} from './scans';

// Local +X is forward on this rig, unlike the auditorium portraits.
// Pitch, strap, visor and the base of the skull share the same pivot.
export function pumpCrew(root:T.Group){
 const added:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[]=[];
 for(const id of ['left','right'] as const){
  const veteran=id==='left';
  const part=veteran?'veteran':'recruit';
  const head=root.getObjectByName('ff_'+id+'_head');
  if(!head)continue;
  for(const child of head.children){
   if(child.name.endsWith('_face')||child.name.endsWith('_hair'))child.visible=false;
  }
  head.position.set(.024,.476,0);
  const face=castGeometry(part);
  const size=veteran?.255:.259;
  face.scale(size,size,size*.956).translate(.009,veteran?.19:.187,0);
  // Draw the neck into the standing collar. Leave the beard and jaw intact.
  const p=face.getAttribute('position');
  for(let k=0;k<p.count;k++){
   const x=p.getX(k),y=p.getY(k),z=p.getZ(k);
   const neck=(1-T.MathUtils.smoothstep(y,.078,.136))*(1-T.MathUtils.smoothstep(x,.024,.061));
   p.setXYZ(k,x-.009*neck,y-.053*neck,z*(1-.21*neck));
  }
  face.computeBoundingSphere();
  const skin=new T.MeshStandardMaterial({roughness:.724,metalness:0,color:0xe6dfdc});
  skin.map=bindScan(skin,part).value;
  const skull=new T.Mesh(face,skin);
  const collar=new T.Mesh(new T.CylinderGeometry(.052,.061,.128,14),
   new T.MeshStandardMaterial({color:veteran?0x865849:0xb28369,roughness:.84}));
  collar.position.set(-.009,.071,0);
  for(const o of [skull,collar]){
   o.castShadow=o===skull;o.name=part+(o===skull?'_portrait':'_nape');
   o.userData={evidence:'invented',basis:'Original fictional pump crew'};
   added.push(o);head.add(o)
  }
 }
 return ()=>{for(const o of added){o.removeFromParent();o.geometry.dispose();o.material.dispose()}added.length=0}
}
