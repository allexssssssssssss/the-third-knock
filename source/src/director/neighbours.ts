import * as T from 'three';
import {Shop,at,variation,shade,dark,iron,slate,ashlar,ochre,cream} from '../street/kit';
import type {StreetReading} from './streetTime';
import type {Quality} from '../contracts';

/** Street context only. The shapes beyond the two plan edges are estimates.
 * No propagation, collapse or historical address is assigned to these blocks. */
export class Neighbours{
 readonly root:T.Group;
 private houses:T.InstancedMesh[]=[];
 private windows:T.InstancedMesh[]=[];
 private haze=new T.MeshBasicMaterial({color:0xe19556});
 private materials:T.MeshStandardMaterial[];
 private climate:T.Vector4;
 private frustum=new T.Frustum();
 private view=new T.Matrix4();
 private blocks:{frames:T.Matrix4[],bounds:T.Box3[]}[]=[];
 constructor(q:Quality){
  const shop=new Shop(q);
  this.root=shop.root;this.root.name='surrounding_blocks';
  this.root.userData={evidence:'invented',basis:'Paris street context beyond the surveyed building'};
  const frames:T.Matrix4[][]=[[],[],[]];
  let i=0;
  function block(x:number,z:number,angle:number,w=11.2,h=1){
   const m=at(x,0,z,angle);
   m.scale(new T.Vector3(w/11.2,h*(.88+.235*variation(i+76)),1));
   frames[(i*2+Math.floor(i/5))%3].push(m);i++
  }
  // Close the street perspective beyond the immediate pavilions.
  for(let a=0;a<5;a++){
   block(51.71+a*11.2,-.35-a*.12,0);
   block(-60.33-a*11.2,-.78-a*.33,0)
  }
  for(const s of [-1,1]){
   for(let k=0;k<6;k++)block(s*(25.5+11.2*k),23.84,Math.PI,11.2,1.11);
   for(let k=0;k<7;k++)block(s*31.28,-20.1-k*11.2,-s*Math.PI/2,11.2,.95);
   for(let k=0;k<4;k++)block(s*86.3,-10.4+11.2*k,-s*Math.PI/2,11.2,1.16)
  }
  for(let k=-6;k<=6;k++){
   block(11.2*k,-71.53,0,11.2,1.23);
   block(11.2*k+3.7,-94.3,0,11.2,1.53)
  }
  for(const s of [-1,1])for(let k=0;k<4;k++)block(s*56.82,-24.3-k*11.2,-s*Math.PI/2,11.2,1.24);
  for(let j=0;j<3;j++){
   const b=shop.cut('rental_'+j,'neighbor','Unidentified neighbouring façades and roof lines');
   const glow=shop.cut('rooms_'+j,'neighbor','Scattered night windows');
   const wall=[0xac9779,0xc9b9a3,0xae9a87][j],tint=[0x4b544e,0x535459,0x584738][j];
   const levels=j===1?4:3,w=11.2,h=4.42+levels*3.08;
   b.box(0,h/2,-6,w,h,12,wall);
   for(const y of [1.02,3.8,h-.19])b.box(0,y,.12,w-.007,.187,.46,y>3?ashlar:shade);
   b.box(0,h+.1,-5.97,w+.014,.282,12.75,shade);
   const pitch=.458+j*.076;
   for(const s of [-1,1]){
    b.box(0,h+3.1*Math.tan(pitch),-6+s*3.1,w+.004,.217,6.48/Math.cos(pitch),slate,s*pitch);
    b.triangle([s*w*.5,h,-12.18],[s*w*.5,h,0],[s*w*.5,h+6.1*Math.tan(pitch),-6],wall)
   }
   for(const x of [-4.24,1.37,4.73]){
    const z=-4.9+2.12*variation(x*123+j),y=h+4.25+variation(x+j);
    b.box(x,h+1.93,z,.71,2*(y-h-1.93),.67,ochre);
    b.box(x,y,z,.897,.17,.817,shade);
    if(q==='high')for(const side of [-1,1])b.column(x+side*.17,y,z,.119,.47+side*.11,0x85533d,.092,5)
   }
   const count=j===0?3:4,space=10.84/count;
   for(let a=0;a<count;a++){
    const x=space*(a-(count-1)/2),top=h+.67;
    b.box(x,1.83,.07,2.19,3.47,.21,a===1?0x42332c:0x374249);
    b.box(x,1.83,.199,.09,3.47,.086,shade);
    if(q==='high'){
     b.box(x,top,-.88,1.38,1.32,.97,ashlar);
     b.box(x,top,-.362,.874,1.14,.118,dark);
     b.box(x,top+.747,-1.01,1.65,.12,1.57,slate,.19)
    }
    for(let l=0;l<levels;l++){
     const y=l*3.08+5.51,u=.564,v=.954;
     const glass=variation(a*72+l*171+37*j)>.63?glow:b;
     glass.quad([x-u,y-v,.043],[x+u,y-v,.043],[x+u,y+v,.043],[x-u,y+v,.043],0x30454d);
     b.box(x,y-v-.024,.171,1.53,.14,.339,cream);
     b.box(x,y,.085,.057,1.904,.094,tint);
     if(q==='high'){
      b.box(x,y+.298,.083,1.15,.07,.095,tint);
      for(const s of [-1,1])b.box(x+s*.874,y,.064,.482,1.915,.11,tint);
      if(l===0){
       b.box(x,y-.405,.323,1.49,.06,.061,iron);
       for(let k=0;k<4;k++)b.box(x-.601+k*.4,y-.687,.321,.048,.583,.06,iron)
      }
     }
    }
   }
   const m=b.repeat(frames[j],()=>true);m.castShadow=false;this.houses.push(m);
   const glass:T.InstancedMesh=glow.repeat(frames[j],()=>true);
   glass.castShadow=false;glass.material=this.haze;this.windows.push(glass);
   m.geometry.computeBoundingBox();
   this.blocks.push({frames:frames[j],bounds:frames[j].map(f=>m.geometry.boundingBox!.clone().applyMatrix4(f))});
   for(const mesh of [m,glass])mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  }
  shop.finish();
  this.climate=shop.state.climate.value;this.materials=[...shop.materials.values()];
  this.root.updateMatrixWorld(true)
 }
 apply(s:StreetReading,camera:T.Camera){
  this.frustum.setFromProjectionMatrix(this.view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  for(let j=0;j<this.blocks.length;j++){
   const h=this.houses[j],w=this.windows[j],{frames,bounds}=this.blocks[j];
   let n=0;
   for(let i=0;i<frames.length;i++)if(this.frustum.intersectsBox(bounds[i])){
    h.setMatrixAt(n,frames[i]);w.setMatrixAt(n++,frames[i])
   }
   h.count=w.count=n;h.visible=w.visible=n>0;
   h.instanceMatrix.needsUpdate=w.instanceMatrix.needsUpdate=true
  }
  const night=(1-s.day)*(.89+.11*s.attack);
  this.haze.color.setRGB(.024+1.81*night,.047+.657*night,.076+.122*night);
  this.climate.set(s.age,s.day,s.lamps,0)
 }
 dispose(){
  for(const o of [...this.houses,...this.windows]){o.dispose();o.geometry.dispose()}
  for(const m of this.materials)m.dispose();
  this.haze.dispose();this.root.clear()
 }
}
