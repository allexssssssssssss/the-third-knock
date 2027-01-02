import * as T from 'three';
import {bindScan} from '../surfaces/scans';
import {seatLight} from './seatLight';
import {contactY} from './pitBack';
import {portals,seats,type Cell} from './survey';
import {burnSite,exposed} from '../benchfire/kindling';

// A first bounce on the next length of wood. Precompute two receivers
// per seat in the intact rake, fed only by other cells within a metre.
// The near field on the burning seat itself is evaluated per fragment.
const sources=seats.map(c=>{
 const {lx,lz,threshold,core}=burnSite(c),co=Math.cos(c.yaw),si=Math.sin(c.yaw);
 return {k:c.id*4,threshold,weight:.32+.68*core,
  x:c.x+co*lx*c.w+si*lz,z:c.z-si*lx*c.w+co*lz,y:c.y+(lz>.14?.88:.57)}
});
function receivers(c:Cell){
 const si=Math.sin(c.yaw),co=Math.cos(c.yaw);
 const list:{k:number;threshold:number;left:number;right:number}[]=[];
 for(const p of sources){
  if(p.k===c.id*4)continue;
  const dx=p.x-c.x,dz=p.z-c.z;
  if(dx*dx+dz*dz>1.75)continue;
  const x=dx*co-dz*si, yz=(dx*si+dz*co-.113)**2+(c.y+.68-p.y)**2;
  const reach=(d2:number)=>p.weight*Math.max(0,1-d2)**2/(1+9*d2);
  const left=reach(yz+(x+.5*c.w)**2),right=reach(yz+(x-.5*c.w)**2);
  if(left+right>.006)list.push({k:p.k,threshold:p.threshold,left,right})
 }
 return list
}

/** The two materials share the live four-channel reading. Grain stays with
 * each board, even as the plank rotates and the padding is compressed. */
export function bindBenchSurface(cells:Cell[],...parts:T.BufferGeometry[]){
 const contact=new T.InstancedBufferAttribute(Float32Array.from(cells,contactY),1);
 const live=new T.InstancedBufferAttribute(new Float32Array(4*cells.length),4).setUsage(T.DynamicDrawUsage);
 // Low-frequency bounce from the existing warm lamps by the five
 // thresholds. A rest-space factor suffices while the floor is intact.
 const grain=new T.InstancedBufferAttribute(new Float32Array(4*cells.length),4);
 // One additional static vector, shared by timber and wool. Distances
 // and fibre directions stay in rest space when a row buckles.
 const site=new T.InstancedBufferAttribute(new Float32Array(4*cells.length),4);
 const neighbours=cells.map(receivers);
 const bounce=new T.InstancedBufferAttribute(new Float32Array(2*cells.length),2).setUsage(T.DynamicDrawUsage);
 cells.forEach((c,i)=>{
  const slot=burnSite(c);
  site.setXYZW(i,slot.lx*c.w,slot.lz,slot.threshold,slot.seed);
  let wash=0;
  for(const p of portals){
   const falloff=1/(1+.24*((p.x-c.x)**2+(p.z-c.z)**2));
   wash+=falloff*falloff
  }
  grain.setXYZW(i,c.x,c.w,c.row.id*1.71,Math.min(wash,1))
 });
 for(const geometry of parts){
  geometry.setAttribute('benchContact',contact);
  geometry.setAttribute('benchLive',live);
  geometry.setAttribute('benchGrain',grain);
  geometry.setAttribute('benchSite',site);
  geometry.setAttribute('benchBounce',bounce)
 }
 let blank=true;
 return (sample?:Float32Array)=>{
  if(!sample&&blank)return;
  blank=!sample;
  if(!sample){live.array.fill(0);bounce.array.fill(0)}
  else for(let i=0;i<cells.length;i++){
   const k=cells[i].id*4;
   live.setXYZW(i,sample[k],sample[k+1],sample[k+2],sample[k+3]);
   let l=0,r=0;
   const list=neighbours[i];
   for(let j=0;j<list.length;j++){
    const t=list[j],red=sample[t.k];
    if(red<=t.threshold)continue;
    const w=exposed(red,t.threshold);
    l+=t.left*w;r+=t.right*w
   }
   bounce.setXY(i,l,r)
  }
  bounce.needsUpdate=true;live.needsUpdate=true
 }
}

const surface=`
 varying vec4 vBenchLive;
 varying vec3 vBenchGrain;
 varying vec4 vSeatSite;
 varying vec3 vSeatLight;
`;
// Small isotropic patches in the wool, long fissures along the wood.
// Only R and G emit light. Heating can warm a tint, never light a fire.
const grain=`
 float grainValue(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
 }
 float irregular(vec2 p){
  vec2 k=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(grainValue(k),grainValue(k+vec2(1.,0.)),f.x),
             mix(grainValue(k+vec2(0.,1.)),grainValue(k+1.),f.x),f.y);
 }
`;
export function scorch(material:T.MeshStandardMaterial,velvet:boolean,doors:T.Uniform<number>,light=new T.Uniform(new T.Vector4())){
 const charTex=bindScan(material,'burntVelour');
 material.customProgramCacheKey=()=>velvet?'charred-upholstery-4':'charred-rails-4';
 material.onBeforeCompile=shader=>{
  shader.uniforms.doorWash=doors;shader.uniforms.velourAsh=charTex;
  shader.vertexShader=surface+`
   attribute float benchContact;
   attribute vec4 benchLive;
   attribute vec4 benchGrain;
   attribute vec4 benchSite;
   attribute vec2 benchBounce;
  `+shader.vertexShader.replace('#include <project_vertex>',`
   vBenchLive=benchLive;
   // Match exposed() in kindling. Interpolate local coordinates,
   // never vertex colours across a whole board to stand in for a spot.
   float spread=benchSite.z>0.?smoothstep(benchSite.z,benchSite.z+min(.17,.8*benchSite.z),benchLive.r):1.;
   float soleY=benchContact;
   vSeatSite=vec4(position.x*benchGrain.y-benchSite.x,position.y-soleY,position.z-benchSite.y,benchLive.r*spread);
   vSeatLight.y=benchSite.w;
   // Lose the precomputed neighbour term as the bank buckles.
   vSeatLight.z=mix(benchBounce.x,benchBounce.y,clamp(.5+position.x,0.,1.))
     *smoothstep(.31,.9,length(instanceMatrix[1].xyz));
   vSeatLight.x=benchGrain.w*(.22+.78*max(0.,normal.y))*(.2+.8*smoothstep(.22,.74,position.y));
   vBenchGrain=vec3(benchGrain.x+position.x*benchGrain.y+benchGrain.z,position.yz);
   #include <project_vertex>`);
  shader.fragmentShader=surface+'uniform float doorWash;uniform sampler2D velourAsh;\n'+grain+shader.fragmentShader
   .replace('#include <color_fragment>',`
    #include <color_fragment>
    float coal=0.;
    vec2 fineStep=fwidth(vBenchGrain.xy)+fwidth(vBenchGrain.zz);
    // A fixed weave direction on each panel. Use the same apron map for
    // the two faces of an upholstered back. The seat is flat in XZ.
    vec2 panel=vec2(vBenchGrain.x,vBenchGrain.y+.16*vBenchGrain.z);
    vec2 worn=${velvet?'vBenchGrain.xz + vec2(.08,.4*vBenchGrain.y)':'panel'};
    vec3 scorchVelour=texture2D(velourAsh,worn*1.48+vec2(.62,.43)*vSeatLight.y).rgb;
    float clothArea=${velvet?'1.':'piped'};
    float dyeLeft=smoothstep(.006,.065,scorchVelour.r-scorchVelour.g);
    float cinder=smoothstep(.018,.225,scorchVelour.g);
    vec3 benchLight=vec3(0.);
    float reflectedHeat=0.;
    if(dot(vBenchLive,vec4(1.))>.00001){
     vec3 g=vBenchGrain;
     float seed=vSeatLight.y;
     vec2 cell=vec2(g.x+.19*g.z,g.z+.68*g.y+seed*.47);
     float patchiness=irregular(cell*vec2(4.5,7.3));
     float grainDetail=irregular(cell*${velvet?'vec2(45.,58.)':'vec2(12.,119.)'}+1.56*patchiness);
     float footprint=max(fineStep.x,fineStep.y);
     grainDetail=mix(grainDetail,.5,smoothstep(.009,.065,footprint));
     float trail=mix(.74*patchiness+.26*grainDetail,
       .41*patchiness+.48*dyeLeft+.11*grainDetail,clothArea);
     float height=clamp(.24+.94*g.y-.55*g.z,0.,1.);
     float edge=vBenchLive.b-(.22+.62*trail-.18*height);
     coal=smoothstep(-.113,.077,edge)*smoothstep(0.,.11,vBenchLive.b);

     // Grey scales hold on the exposed nap and on the wider flats of
     // the timber. The grain below stays dark and catches the actual lamps.
     float crust=smoothstep(.48,.78,.82*patchiness+.18*seed+.12*(grainDetail-.5));
     float ash=crust*smoothstep(.26,.8,vBenchLive.b)*(.52+.48*height);
     float split=smoothstep(.12,.4,grainDetail);
     vec3 residue=${velvet?'vec3(.032,.019,.017)':'vec3(.043,.031,.023)'}*(.41+.56*trail+.15*seed);
     residue+=vec3(.097,.09,.078)*ash*(.62+.58*grainDetail);
     residue*=mix(.37,1.,split);
     // Keep a hint of the old velvet in sheltered hollows. Grey ash
     // collects in the woven parts instead of taking the timber grain.
     float dustMix=clamp(.91*vBenchLive.b+.18*crust,0.,1.);
     vec3 singed=vec3(.018,.012,.011)*(.84+.43*patchiness)+
       scorchVelour*vec3(.38,.47,.49)+vec3(.076,.061,.04)*cinder;
     singed+=vec3(.115,.004,.008)*dyeLeft*(1.-dustMix);
     residue=mix(residue,singed,clothArea);
     diffuseColor.rgb*=mix(vec3(1.),vec3(.88,.70,.58),vBenchLive.a);
     diffuseColor.rgb=mix(diffuseColor.rgb,residue,coal);

     // Firelight is local to a tear or a char seam. In the interstices
     // a live reading alone must never outline the whole seat in red.
     vec3 d=vSeatSite.xyz*vec3(6.3,9.2,8.5);
     float d2=dot(d,d);
     float site=1.-smoothstep(.03,1.75,d2+.42*(.5-trail));
     reflectedHeat=vSeatSite.w*4.8/(1.+d2*.48);
     float ember=smoothstep(.54,.81,grainDetail+.26*patchiness);
     float fissure=smoothstep(.68,.88,grainDetail+.14*patchiness);
     float seam=1.-smoothstep(.0,.106,abs(edge));
     float heat=site*vSeatSite.w*(.073+.29*ember+.47*fissure*seam);
     float cooling=coal*fissure*smoothstep(.47,.85,patchiness)*vBenchLive.g*(.026+.1*site);
     float thread=clothArea*vSeatSite.w*.53*(1.-smoothstep(.0,1.91,d2))*
       (.26+.74*patchiness)*smoothstep(.061,.49,cinder);
     benchLight=vec3(1.,.157,.022)*heat+vec3(1.,.068,.006)*(cooling+thread);
    }`)
   .replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    roughnessFactor=mix(roughnessFactor,.98,coal);`)
   .replace('#include <emissivemap_fragment>',`
    #include <emissivemap_fragment>
    totalEmissiveRadiance+=benchLight;`)
   .replace('#include <aomap_fragment>',`
    #include <aomap_fragment>
    float bounce=reflectedHeat+2.7*vSeatLight.z*smoothstep(.25,.71,vBenchGrain.y);
    reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.,.60,.31)*vSeatLight.x*doorWash;
    reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.,.278,.071)*min(bounce,2.);`)
 }
 seatLight(material,velvet,light)
}
