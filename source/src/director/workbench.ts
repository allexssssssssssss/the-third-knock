import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {SITE,type View,type XYZ} from '../contracts';
import {clamp} from './math';
const jointY=4.60;
const x=SITE.portalWidth/2+.04;
const z=.639;
export function onGuide(fit:number,y=jointY):XYZ{
 const d=1-clamp(fit);
 return [x+d*.24+Math.sin(d*.065)*y,Math.cos(d*.065)*y,z+.079]
}
/** An exposed inspection shoe in front of the recessed guide.
 * It inherits the room's actual guide transform, so the in-room seam follows the simulation fit. */
export class Joinery {
 root=new T.Group();moving=new T.Group();
 private channel:T.Object3D|undefined;
 private trim=new T.MeshStandardMaterial({color:0xb67d39,metalness:.4,roughness:.37});
 private steel=new T.MeshStandardMaterial({color:0x3e3c38,metalness:.46,roughness:.57});
 private chalk=new T.MeshStandardMaterial({color:0xffefc6,roughness:.88});
 private wood=new T.MeshStandardMaterial({color:0x472116,roughness:.76});
 constructor(room:T.Group){
  this.channel=room.getObjectByName('device_right_guide');
  this.root.name='device_inspection';this.moving.name='device_shoe';this.root.add(this.moving);
  const cube=(w:number,h:number,l:number,px:number,py:number,pz:number)=>new T.BoxGeometry(w,h,l).toNonIndexed().translate(px,py,pz);
  const group=(part:T.Group,parts:T.BufferGeometry[],mat:T.Material)=>{
   const geo=mergeGeometries(parts,false);parts.forEach(g=>g.dispose());part.add(new T.Mesh(geo,mat))
  };
  group(this.root,[cube(.62,5.56,.077,x+.1,4.83,z-.135)],this.wood);
  for(const top of [true,false]){
   const sign=top?1:-1,parent=top?this.moving:this.root,cx=top?0:x;
   const dark=[cube(.176,2.14,.11,cx,jointY+sign*1.077,z),cube(.254,.31,.084,cx,jointY+sign*.187,z-.018)];
   const bright:T.BufferGeometry[]=[],white:T.BufferGeometry[]=[];
   for(const edge of [-1,1])bright.push(cube(.017,2.132,.039,cx+.072*edge,jointY+sign*1.074,z+.057));
   for(let i=0;i<4;i++){
    const py=jointY+sign*(.09+i*.392);
    for(const dx of [-.094,.094]){
     const bolt=new T.CylinderGeometry(.018,.016,.071,6).toNonIndexed().rotateX(Math.PI/2).translate(cx+dx,py,z+.039);
     bright.push(bolt);
    }
    dark.push(cube(.287,.122,.048,cx,py,z+.005))
   }
   // The broken chalk line is continuous only when the two shoes align.
   for(let i=0;i<15;i++)white.push(cube(.009+.002*Math.cos(i*5),.035,.002,cx+.0008*Math.cos(i*3),jointY+sign*(.021+i*.031),z+.056));
   for(let i=0;i<3;i++)bright.push(cube(.062,.005,.006,cx,jointY+sign*(.14+.023*i),z+.056));
   group(parent,dark,this.steel);group(parent,bright,this.trim);group(parent,white,this.chalk)
  }
  this.root.traverse(o=>Object.assign(o.userData,{evidence:'invented',basis:'inspection-prop'}))
 }
 apply(v:View){
  this.root.visible=!!v.device&&v.era!=='ruin'&&v.fall.hall<.42&&v.fall.stage<.7;
  if(!v.device)return;
  const d=1-v.device.fit;
  this.moving.position.x=this.channel?.position.x??x+d*.24;
  this.moving.rotation.z=this.channel?.rotation.z??-d*.065
 }
 dispose(){
  this.root.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()});
  for(const m of [this.chalk,this.trim,this.steel,this.wood])m.dispose()
 }
}
