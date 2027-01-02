import * as T from 'three';

// The left-hand plaster study belongs to this gallery. The same cast is
// picked up under the eaves, rather than a second intact statue. World-space
// centres allow the retaining peg to break when the cornice falls.
export class LooseStudy{
 readonly node:T.Mesh;
 private original=new T.Vector3();
 private rest=new T.Vector3();
 private centre=new T.Vector3();
 private turn=new T.Quaternion().setFromEuler(new T.Euler(.21,-.47,1.44,'YXZ'));
 private tmp=new T.Vector3();
 private light=new T.MeshStandardMaterial({color:0xd8d2c4,roughness:.83,metalness:.01});
 constructor(root:T.Group){
   const left=root.getObjectByName('study_-7.8') as T.Mesh;
   const g=left.geometry;
   g.computeBoundingBox();
   g.boundingBox!.getCenter(this.original);
   const pos=g.getAttribute('position');
   let base=Infinity;
   for(let i=0;i<pos.count;i++){
     const v=this.tmp.fromBufferAttribute(pos,i).sub(this.original).applyQuaternion(this.turn);
     base=Math.min(base,v.y)
   }
   this.rest.set(-8.562,-base+.002,-1.267);
   this.node=new T.Mesh(g,this.light);
   this.node.name='fallen_plaster_study';this.node.visible=false;
   this.node.userData={evidence:'invented',basis:'The broken attachment and location of a fallen study are conjectural'};
 }
 update(collapse:number){
   const p=T.MathUtils.clamp((collapse-.74)/.208,0,1);
   this.node.visible=collapse>=.74;
   if(!this.node.visible)return;
   // First pivot over the rim, then drop, bounce once and come to rest.
   const t=Math.min(1,p/.81),u=Math.max(0,(p-.81)/.19);
   this.centre.copy(this.original).lerp(this.rest,t);
   this.centre.y=this.original.y+(this.rest.y-this.original.y)*t*t+.042*Math.sin(u*Math.PI);
   this.node.quaternion.identity().slerp(this.turn,t-.055*Math.sin(Math.PI*u));
   this.tmp.copy(this.original).applyQuaternion(this.node.quaternion);
   this.node.position.copy(this.centre).sub(this.tmp);
 }
 dispose(){this.node.removeFromParent();this.light.dispose()}
}
