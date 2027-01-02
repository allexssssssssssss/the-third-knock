import * as T from 'three';
import {portraitFrames} from '../theatre/vignettes';
import type {Joint} from '../theatre/vignetteSculpt';
import {castGeometry} from './casts';
import {bindScan} from './scans';
import {eveningDress} from './brocade';
import {Moonlight} from './scenery';
import type {View} from '../contracts';

type Actor='aria'|'spectator'|'companion';
type Pair={
 body:T.Mesh; costume:T.BufferGeometry; original:T.BufferGeometry; old:T.Material|T.Material[]; cloth:T.MeshStandardMaterial;
 joint:Joint; head:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
};

// The glasses use the same origin as the eyes. Measurements are in metres
// in that local system. Each figure retains the original animated throat.
const fitting:Record<Actor,readonly [number,number,number,number,number]>={
 aria:[.286,-.002,.001,.001,-.116],
 spectator:[.416,0,-.064,.006,-.116],
 companion:[.36,0,-.059,-.002,-.103],
};

function fit(id:Actor){
 const [size,x,y,z,trim]=fitting[id];
 const g=castGeometry(id).rotateY(-Math.PI/2).scale(size,size,size).translate(x,y,z);
 const p=g.getAttribute('position'),index=g.index!.array;
 // Remove the display plinth, retaining the line of the jaw and a small
 // overlap with the moving collar. The nape is a little higher at the back.
 const keep:number[]=[];
 for(let i=0;i<index.length;i+=3){
  const a=index[i],b=index[i+1],c=index[i+2];
  const dy=(p.getY(a)+p.getY(b)+p.getY(c))/3;
  const z=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3;
  if(dy>trim+(id==='companion'&&z<.033?.044:0))keep.push(a,b,c)
 }
 // Sink the edge of each scanned bust into the actual throat. Preserve
 // hair, earrings and the tip of the chin while tapering the ragged rim.
 if(id!=='aria'){
  const man=id==='companion';
  for(let i=0;i<p.count;i++){
   const y=p.getY(i),z=p.getZ(i),x=p.getX(i);
   const length=man?.069:.102;
   const back=1-T.MathUtils.smoothstep(z,.006,.058);
   const blend=1-T.MathUtils.smoothstep(y,-length-.007,-length+.034);
   const neck=blend*back;
   p.setXYZ(i,x*(1-.61*neck),y+.004*neck,z+(-.006-z)*.69*neck);
  }
 }
 g.setIndex(keep);g.computeBoundingSphere();
 const m=new T.MeshStandardMaterial({roughness:.81,metalness:0});
 m.map=bindScan(m,id).value;
 // Keep a hint of reflected light in the eye sockets at backlit angles.
 m.emissiveMap=m.map;m.emissive.setRGB(.045,.034,.03);
 const head=new T.Mesh(g,m);head.name='cast_'+id;
 head.matrixAutoUpdate=false;head.frustumCulled=false;
 return head
}

export class CompanyPortraits{
 private pairs:Pair[]=[];
 private set:Moonlight;
 private phrase={value:0};
 constructor(root:T.Group){
  this.set=new Moonlight(root as T.Group);
  const fitBody=(name:string,id:Actor)=>{
   const body=root.getObjectByName('vignette_'+name+'_body') as T.Mesh;
   if(!body)return;
   const joint=portraitFrames.get(body),original=body.geometry;
   if(!joint||!original.index)return;
   const old=original.index.array,keep:number[]=[];
   // Share the original dynamic buffers. The old portrait is an independent
   // island in the index, so no triangle ever crosses a moving seam.
   for(let i=0;i<old.length;i+=3){
    if(old[i]<joint.first||old[i]>=joint.end)keep.push(old[i],old[i+1],old[i+2]);
   }
   const costume=new T.BufferGeometry();
   for(const [key,attr] of Object.entries(original.attributes))costume.setAttribute(key,attr);
   costume.setIndex(keep);costume.boundingSphere=original.boundingSphere;
   costume.boundingBox=original.boundingBox;
   const head=fit(id),previous=body.material,cloth=eveningDress(costume);
   if(id==='aria'){
    head.material.customProgramCacheKey=()=> 'first_aria';
    head.material.onBeforeCompile=s=>{
     s.uniforms.phrase=this.phrase;
     s.vertexShader='uniform float phrase;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      // Close the lower lip a little as the singer takes her breath.
      float jaw=(1.-smoothstep(-.074,-.049,position.y))*smoothstep(-.113,-.099,position.y);
      float lipCentre=(1.-smoothstep(.012,.047,abs(position.x)))*smoothstep(.045,.085,position.z);
      transformed.y+=.012*jaw*lipCentre*phrase;
      transformed.z+=.0018*jaw*lipCentre*phrase;
     `);
    }
   }
   body.material=cloth;body.geometry=costume;body.add(head);
   this.pairs.push({body,original,costume,joint,head,old:previous,cloth})
  };
  fitBody('stage_figure','aria');fitBody('patron_a','spectator');fitBody('patron_b','companion');
 }
 apply(v:View){
  this.set.apply(v);const t=v.time;
  this.phrase.value=.36+.22*Math.sin(7.4*t)+.28*Math.cos(4.61*t)+.053*Math.sin(13.53*t);
  for(const {head,joint} of this.pairs){
   head.matrix.copy(joint.pose);head.matrixWorldNeedsUpdate=true;
  }
 }
 dispose(){
  for(const {head,body,costume,original,old,cloth} of this.pairs){
   body.remove(head);body.geometry=original;body.material=old;cloth.dispose();
   head.geometry.dispose();head.material.dispose();costume.dispose()
  }
  this.pairs.length=0
 }
}
