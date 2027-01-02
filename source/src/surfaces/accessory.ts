import * as T from 'three';
import {Casts} from './casts';
import {SCONCE_POSITIONS_Z} from '../boxpassage/collision';

// The original foot and its small dent remain the contact surface. Fit
// this new piece between the lower turned rings and the three repair cuts.
export class Ferrule{
 private mount=new Casts('finial',[[0,0,0,1]]);
 private carriers:T.Group[]=[];
 private last?:T.Group;
 constructor(group:T.Group){
  const model=this.mount.node.geometry,p=model.getAttribute('position');
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),z=p.getZ(i),t=p.getY(i)+.5;
   const r=Math.hypot(x,z);
   const size=Math.min(.01835,Math.max(.01654,.0174+(r-.181)*.058));
   const k=r<.11?.081:size/r;
   p.setXYZ(i,x*k,.079+t*.0639,z*k);
  }
  p.needsUpdate=true;model.computeBoundingSphere();
  this.mount.node.computeBoundingSphere();this.mount.node.castShadow=false;
  this.mount.node.name='chased_ferrule';
  group.traverse(o=>{if(o instanceof T.Group&&(o.name==='prop_baton'||o.name==='father_to_son'))this.carriers.push(o)});
 }
 update(t:number){
  const carrier=this.carriers.find(c=>{
   for(let p:T.Object3D|null=c;p;p=p.parent)if(!p.visible)return false;
   return true
  });
  if(!carrier)return;
  if(this.last!==carrier){carrier.add(this.mount.node);this.last=carrier}
  const years=T.MathUtils.smoothstep(t,23,107);
  this.mount.update(.41-.25*years,.17*years+.45*T.MathUtils.smoothstep(t,109,140),0)
 }
 dispose(){this.mount.dispose()}
}

// The two wicks are 270mm apart, exactly as in the light transport.
// Their projections meet the same wall pools as the later glass shades.
export class TwinCandles{
 readonly all=new Casts('applique',SCONCE_POSITIONS_Z.map(z=>[11.982,4.771,z,.484,-Math.PI/2]));
 private brass:T.Mesh;
 private original:T.BufferGeometry;
 private fewer:T.BufferGeometry;
 private globes:T.Mesh;
 private lights:T.Object3D[];
 private active=false;
 constructor(root:T.Group){
  this.brass=root.getObjectByName('passage_brass_and_mark') as T.Mesh;
  this.globes=root.getObjectByName('passage_sconce_globes') as T.Mesh;
  this.lights=['passage_sconce_flames','passage_sconce_halos'].map(x=>root.getObjectByName(x)!);
  this.original=this.brass.geometry;
  const [i,j]=this.original.userData.sconceRange;
  const total=this.original.getAttribute('position').count;
  const keep=[];
  for(let k=0;k<total;k++)if(k<i||k>=j)keep.push(k);
  const g=this.fewer=new T.BufferGeometry();
  for(const [key,a] of Object.entries(this.original.attributes))g.setAttribute(key,a);
  g.setIndex(keep);
  this.all.node.geometry.scale(2.17,1,1);
  this.all.node.geometry.computeBoundingSphere();this.all.node.computeBoundingSphere();
  this.all.node.visible=false;root.add(this.all.node)
 }
 show(on:boolean,light:number,chased:{apply(v:boolean):void}){
  this.all.node.visible=on;
  if(this.active!==on){
   if(on){
    chased.apply(false);this.brass.geometry=this.fewer;
   }else{
    this.brass.geometry=this.original;chased.apply(true)
   }
   this.globes.visible=!on;
   for(const part of this.lights)part.position.x=on?.102:0;
   this.active=on
  }
  if(on)this.all.update(.54*light,0,0)
 }
 dispose(){this.brass.geometry=this.original;this.fewer.dispose();this.all.dispose()}
}
