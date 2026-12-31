import * as T from 'three';
import type {Quality} from '../contracts';
import {LAMP_HOLD} from './score';
import {DomeChips} from './domeChips';
import {openingPlaster,type FallingKey} from './openingPlaster';
import {cz,rx,rz} from './domeMotion';
import {pulse,seeded} from './math';
import {splitTimber} from './roofLine';
import type {ImpactAir} from './impactAir';

type Island={start:number;end:number;chip:FallingKey};
const frontNormal=(v:T.Vector3)=>{
 const angle=Math.atan2((v.z-cz)/rz,v.x/rx);
 const r=Math.max(0,(Math.hypot(v.x/rx,(v.z-cz)/rz)-.24)/.76);
 const slope=-2.1*r/(.76*Math.sqrt(Math.max(.0001,1-r*r)));
 return new T.Vector3(slope*Math.cos(angle)/rx,-1,slope*Math.sin(angle)/rz).normalize()
};
function laths(high:boolean){
 const rand=seeded(180342),count=high?54:32;
 const bars=new T.InstancedMesh(splitTimber(),new T.MeshStandardMaterial({
  color:0x70503c,roughness:.92,vertexColors:true
 }),count);
 const scale=new T.Vector3(),place=new T.Vector3(),rot=new T.Quaternion(),mx=new T.Matrix4();
 for(let i=0;i<count;i++){
  const beam=i<8,side=i%2===0?-1:1;
  const z=beam?(i/2|0)*3.7+4.41:3.1+(i-8)*13.3/(count-8);
  const space=beam?0:rand()*4.4-1.2;
  const length=beam?8.7:8-space;
  place.set(side*(8.1-length*.5),beam?19.41:18.83+rand()*.12,z+rand()*.14);
  scale.set(length,beam?.37:.071+rand()*.038,beam?.28:.118+rand()*.055);
  rot.setFromEuler(new T.Euler(.012*rand(),.017*(rand()-.5),-.007+rand()*.014));
  bars.setMatrixAt(i,mx.compose(place,rot,scale))
 }
 bars.name='opening_plaster_backing';return bars
}

/** Close-up of an imagined warning. This short interval ends before the
 * house goes down. The later history and the two experiments still use
 * DomeSkin with measured seating, exposure and their own clocks. */
export class OpeningFall{
 readonly root=new T.Group();
 readonly islands:Island[]=[];
 readonly chips:DomeChips;
 private skin=new T.BufferGeometry();
 private base:Float32Array;
 private ns:Float32Array;
 private paint:T.MeshStandardMaterial;
 private lime=new T.MeshStandardMaterial({roughness:.94,vertexColors:true,side:T.DoubleSide,flatShading:true});
 private timber:ReturnType<typeof laths>;
 private elapsed={value:0};
 private last=-1;
 constructor(q:Quality,private fresco:T.MeshStandardMaterial){
  const high=q==='high',rng=seeded(187329);
  const pts:number[]=[],normals:number[]=[],uv:number[]=[],colour:number[]=[],tear:number[]=[];
  const painted:number[]=[],broken:number[]=[];
  const add=(p:T.Vector3,n:T.Vector3,a:number,b:number,c:number,crack:number,time:number)=>{
   pts.push(p.x,p.y,p.z);normals.push(n.x,n.y,n.z);colour.push(a,b,c);
   uv.push(.5+.48*p.x/rx,.5+.48*(p.z-cz)/rz);
   tear.push(crack,time);
   return pts.length/3-1
  };
  for(const {vertices:vs,centre:m,chip} of openingPlaster(high)){
   const start=pts.length/3,depth=.062+.047*rng(),tone=.42+.4*rng(),when=chip.delay;
   const emit=(v:T.Vector3,rim:boolean)=>{
    const n=frontNormal(v);
    const mark=add(v,n,1,1,1,+rim,when);
    const b=v.clone();b.y+=depth*(rim?.63+.5*rng():1);
    const grain=.25+.39*rng();
    add(b,n.negate(),.075*tone,.041*tone,.027*tone,0,when);
    if(rim){
     add(v,n,grain,grain*.77,grain*.52,0,when);
     add(b,n,grain*.33,grain*.19,grain*.095,0,when)
    }
    return mark
   };
   const top=emit(m,false),ring=vs.map(v=>emit(v,true));
   for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length];
    painted.push(top,b,a);
    broken.push(top+1,a+1,b+1,a+2,b+2,a+3,a+3,b+2,b+3)
   }
   this.islands.push({start,end:pts.length/3,chip})
  }
  // The fixed brass reveal sits behind the opening. Give the smaller
  // hanging boss real clearance all around, including at its lowest tilt.
  const n=high?84:48,down=new T.Vector3(0,-1,0);
  const rings=[[1.72,18.704,.051],[1.83,18.678,.15],[1.88,18.654,.34],[1.96,18.667,.12],
   [2.23,18.691,.068],[2.31,18.669,.25],[2.34,18.663,.146],[2.5,18.696,.059]];
  const first=pts.length/3;
  for(let i=0;i<rings.length;i++)for(let j=0;j<n;j++){
   const a=j*2*Math.PI/n,[r,y,h]=rings[i],f=h*(.94+.12*rng());
   const k=add(new T.Vector3(r*Math.cos(a),y,cz+r*Math.sin(a)),down,f,f*.56,f*.21,0,0);
   const m=first+i*n+(j+1)%n;
   if(i)broken.push(k-n,k,m,m,m-n,k-n)
  }
  const mesh=this.skin;
  mesh.setIndex([...painted,...broken]);
  mesh.addGroup(0,painted.length,0);mesh.addGroup(painted.length,broken.length,1);
  mesh.setAttribute('position',new T.Float32BufferAttribute(pts,3).setUsage(T.DynamicDrawUsage));
  mesh.setAttribute('normal',new T.Float32BufferAttribute(normals,3).setUsage(T.DynamicDrawUsage));
  mesh.setAttribute('color',new T.Float32BufferAttribute(colour,3));
  mesh.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  mesh.setAttribute('keyLoss',new T.Float32BufferAttribute(tear,2));
  this.base=new Float32Array(pts);this.ns=new Float32Array(normals);
  const paint=this.paint=fresco.clone();
  paint.customProgramCacheKey=()=>'opening-pigment';
  paint.onBeforeCompile=shader=>{
   shader.uniforms.fallClock=this.elapsed;
   shader.vertexShader='attribute vec2 keyLoss;varying vec2 vBreak;\n'+shader.vertexShader
    .replace('#include <uv_vertex>','#include <uv_vertex>\nvBreak=keyLoss;');
   shader.fragmentShader='varying vec2 vBreak;uniform float fallClock;\n'+shader.fragmentShader
    .replace('#include <color_fragment>',`#include <color_fragment>
     float since=fallClock-vBreak.y;
     float px=max(fwidth(vBreak.x),.0001);
     float seam=smoothstep(1.-px*1.38,1.,vBreak.x);
     diffuseColor.rgb*=1.-.91*seam*smoothstep(-.17,.035,since);
    `)
  };
  const plaster=new T.Mesh(mesh,[paint,this.lime]);
  plaster.frustumCulled=false;plaster.name='first_plaster_fall';
  this.chips=new DomeChips(q);
  this.timber=laths(high);
  this.root.name='opening_plafond';this.root.add(plaster,this.timber,this.chips.root);
  this.root.traverse(node=>Object.assign(node.userData,{evidence:'invented',basis:'Imagined plaster keys giving way near the suspension block'}))
 }
 apply(t:number,air:ImpactAir){
  t=Math.min(t,LAMP_HOLD);
  this.root.visible=t>=0;
  this.chips.apply(t);
  if(!this.root.visible)return;
  this.paint.color.copy(this.fresco.color);
  for(let i=0;i<this.islands.length;i++){
   const {chip}=this.islands[i],d=t-chip.delay;
   if(d<=0||d>=1.13||i%3)continue;
   const f=chip.pin;
   air.cloud(f.x-.09*d,f.y-.2-.83*d,f.z+.31*d,.17+1.16*d,d,
    .43*pulse(0,.2,.45,1.13,d),.28,.12)
  }
  if(this.last===t)return;
  this.elapsed.value=this.last=t;
  const p=this.skin.getAttribute('position'),n=this.skin.getAttribute('normal');
  const pos=p.array,nor=n.array,base=this.base,ns=this.ns;
  for(const {start,end,chip} of this.islands){
   const a=chip.at(t).elements;
   for(let k=start*3;k<end*3;k+=3){
    for(let j=0;j<3;j++){
     pos[k+j]=a[j]*base[k]+a[4+j]*base[k+1]+a[8+j]*base[k+2]+a[12+j];
     nor[k+j]=a[j]*ns[k]+a[4+j]*ns[k+1]+a[8+j]*ns[k+2]
    }
   }
  }
  p.needsUpdate=n.needsUpdate=true
 }
 dispose(){
  this.chips.dispose();this.timber.dispose();this.timber.geometry.dispose();this.timber.material.dispose();
  this.paint.dispose();this.lime.dispose();this.skin.dispose();this.root.removeFromParent();this.root.clear()
 }
}
