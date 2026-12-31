import * as T from 'three';
import {FPS, ZONES, type Run,type Quality,type Frame,type View,type Zone} from '../contracts';
import {debrisLayout,debrisAt,fractureAt,type Fragment,type DebrisMaterial} from '../kinetics';
import {fallTime} from './score';
import {identify,release} from '../finish/assembly';
import {seeded} from './math';
import {plasterShard} from './plaster';

type Origins=Record<Zone,number>;
const absent=-100;
const losses=new WeakMap<Run,Origins>();
function origin(run:Run){
 let ticks=losses.get(run);
 if(!ticks){
  ticks={stage:Infinity,hall:Infinity,roof:Infinity};
  for(const z of ZONES)ticks[z]=run.events.find(e=>e.zone===z&&e.kind==='lost')?.tick??Infinity;
  losses.set(run,ticks)
 }
 return ticks
}
/** Seconds since local failure. The cinematic track deliberately expands
 * time at the lamp. Each experimental branch uses its own failure ticks. */
export function releaseTimes(v:View,run?:Run,frame?:Frame){
 if(run&&frame){
  const start=origin(run),t=frame.tick;
  const f=fractureAt(run,t);
  return {stage:(t-start.stage)/FPS,hall:(t-start.hall)/FPS,roof:(t-start.roof)/FPS,
   lamp:f.lampSeconds,shock:Math.max(f.shock.stage,f.shock.hall,f.shock.roof)}
 }
 const t=v.time;
 if(v.era==='night'&&t<4.73){
  const u=fallTime(t);
  return {stage:(u-.12)*.92,hall:(u-.56)*.54,roof:(u-.25)*.88,lamp:null,shock:0}
 }
 if(t>=108&&(v.era==='night'||v.era==='ruin')){
  return {stage:(t-116)*.48,hall:(t-128.3)*.61,roof:(t-123.7)*.58,lamp:null,shock:0}
 }
 return {stage:absent,hall:absent,roof:absent,lamp:null,shock:0}
}
export type ReleaseTimes=ReturnType<typeof releaseTimes>;

/** Longitudinal grain and broken ends stay inside the kinetic bounding box.
 * End points vary per corner so a splintered rafter never reads as a cube. */
function shard(kind:DebrisMaterial){
 if(kind==='plaster')return plasterShard();
 const wood=kind==='wood',rng=seeded(wood?104:81),g=new T.BoxGeometry(1,1,1,wood?3:2,1,wood?5:3);
 const p=g.getAttribute('position'),n=g.getAttribute('normal');
 const c=new Float32Array(3*p.count);
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  const jag=.5+.5*Math.sin(x*17.5+y*4.12+z*33.4);
  const end=Math.abs(n.getX(i))>.8;
  const shade=(wood?(end?.84:.56+.28*jag):.71+.23*jag)+.072*rng();
  const cut=wood?.074:.29,edge=wood?.021:.14;
  p.setXYZ(i,x*(1-cut*jag),y*(1-.11*(1-jag)),z*(1-edge*jag));
  c.set([shade*(end&&wood?1.38:1),shade,shade*(wood?.79:1)],3*i)
 }
 g.setAttribute('color',new T.BufferAttribute(c,3));g.computeVertexNormals();return g
}
const tones:Record<DebrisMaterial,number>={wood:0x76472b,slate:0x625d58,plaster:0xd6b997};
type Batch={mesh:T.InstancedMesh;num:number};

/** Replaces the stand-in timber and plaster, preserving A5’s fragments of gilt
 * and cloth, broken supports and masonry. One extra draw for the dust puffs. */
export class Fracture{
 readonly root=new T.Group();
 private parts:readonly Fragment[];
 private seed=1873;
 private old:T.Object3D[]=[];
 private batches={} as Record<DebrisMaterial,Batch>;
 private dummy=new T.Object3D();
 private motes:T.Points<T.BufferGeometry,T.ShaderMaterial>;
 private loc:T.BufferAttribute;
 private alpha:T.BufferAttribute;
 constructor(root:T.Group,private quality:Quality){
  this.root.name='mechanical_fall';
  this.parts=debrisLayout(quality,this.seed);
  for(const n of ['debris_timber_beams','debris_plaster_masonry']){
   const obj=root.getObjectByName(n);if(obj)this.old.push(obj)
  }
  for(const k of ['wood','slate','plaster'] as const){
   const m=new T.MeshStandardMaterial({color:tones[k],vertexColors:true,flatShading:true,roughness:.95});
   const mesh=new T.InstancedMesh(shard(k),m,this.parts.length);
   mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.name='fall_'+k;mesh.receiveShadow=true;
   this.batches[k]={mesh,num:0};this.root.add(mesh)
  }
  const geometry=new T.BufferGeometry(),n=this.parts.length;
  this.loc=new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage);
  this.alpha=new T.BufferAttribute(new Float32Array(n),1).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',this.loc);geometry.setAttribute('force',this.alpha);
  const material=new T.ShaderMaterial({
   uniforms:{px:{value:600}},depthWrite:false,transparent:true,
   vertexShader:`attribute float force;uniform float px;varying float a;
    void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;
     a=force;gl_PointSize=clamp(px*(.32+.79*force)/max(1.,-p.z),2.,130.);}`,
   fragmentShader:`varying float a;
    void main(){vec2 v=gl_PointCoord*2.-1.;float r=dot(v,v);if(r>=1.)discard;
      float d=1.-r;gl_FragColor=vec4(.59,.47,.38,d*d*.35*a);}`
  });
  this.motes=new T.Points(geometry,material);this.motes.name='impact_dust';
  this.motes.frustumCulled=false;this.motes.renderOrder=7;this.root.add(this.motes);
  identify(this.root,'Analytical load release after loss in each zone. Exact members, trajectories and impacts invented.')
 }
 apply(times:ReleaseTimes,pixelHeight:number,seed=1873,plate=false){
  // Gilt and cloth follow the continuing historical dressing.
  for(const obj of this.old)obj.visible=false;
  this.root.visible=times.stage>=0||times.hall>=0||times.roof>=0;
  if(!this.root.visible)return;
  if(seed!==this.seed){this.seed=seed;this.parts=debrisLayout(this.quality,seed)}
  const b=this.batches,d=this.dummy;
  b.wood.num=b.plaster.num=b.slate.num=0;
  let particles=0;
  for(const item of this.parts){
   const t=times[item.zone];
   if(t<item.releaseDelay)continue;
   const phase=debrisAt(item,t);if(!phase.visible)continue;
   const set=b[item.material],p=phase.position;
   d.position.fromArray(p);d.quaternion.fromArray(phase.quaternion);d.scale.fromArray(item.size);
   d.updateMatrix();set.mesh.setMatrixAt(set.num++,d.matrix);
   if(!plate&&phase.impact>.002){
    this.loc.setXYZ(particles,p[0],p[1]+.14,p[2]);
    this.alpha.setX(particles++,phase.impact)
   }
  }
  for(const k of ['wood','slate','plaster'] as const){
   const {mesh,num}=b[k];mesh.count=num;mesh.visible=num>0;
   if(num)mesh.instanceMatrix.needsUpdate=true
  }
  this.motes.visible=particles>0;
  if(particles){
   this.motes.material.uniforms.px.value=pixelHeight;
   this.loc.needsUpdate=true;this.alpha.needsUpdate=true;this.motes.geometry.setDrawRange(0,particles)
  }
 }
 dispose(){this.motes.geometry.dispose();this.motes.material.dispose();release(this.root)}
}
