import {FPS,LAST_TICK,SITE,type Run} from '../contracts';
import {NORM_VOLUME} from './constants';
import {getRunTelemetry,type RunTelemetry} from './telemetry';

/** Spatial reconstruction of the measured compartment tracer, not an independent
 * fire solver. Macro fluxes are owned by tracer.ts. A positive finite-volume
 * stencil distributes each mass budget within the corresponding compartment.
 * Air entrainment, width mixing and rise coefficients are illustrative. */
export const grid=Object.freeze({x:7,y:14,z:23,stage:12,hall:10,split:.72});
const {x:NX,y:NY,z:NZ,stage:NST,hall:NH}=grid;
const SLICE=NX*NY;
export const VOXELS=SLICE*NZ;
const dx=SITE.hallWidth/NX,dz=SITE.stageDepth/NST;
const cellIndex=(x:number,y:number,z:number)=>x+y*NX+z*SLICE;
const limit=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));
const zones=new Uint8Array(VOXELS);
const volume=new Float64Array([NORM_VOLUME.stage/(NX*NST*NY),NORM_VOLUME.hall/(NX*(NZ-NST)*NH),NORM_VOLUME.roof/(NX*(NZ-NST)*(NY-NH))]);
const uniformHeights=[SITE.hallHeight/NY,SITE.hallHeight*grid.split/NH,SITE.hallHeight*(1-grid.split)/(NY-NH)];
const atX=(x:number)=>limit((x+SITE.hallWidth*.5)/dx-.5,0,NX-1);
const cellAtHeight=(v:number)=>limit(v/uniformHeights[1]-.5,0,NH-1);
for(let z=0;z<NZ;z++)for(let y=0;y<NY;y++)for(let x=0;x<NX;x++){
 zones[cellIndex(x,y,z)]=z<NST?0:y<NH?1:2
}

export function aperture(gapM:number,width:number,breach:number){
 const h=SITE.portalHeight;
 // Same breach centre as the proscenium surface. The small tail is leakage
 // around the edge already present in the compartment transport equation.
 const lower=Math.max(0,gapM)*width;
 const hole=breach*Math.max(0,h-gapM)*SITE.portalWidth;
 const seam=.002/.62*SITE.portalWidth*h;
 const sum=lower+hole+seam;
 return {edge:lower/sum,breach:hole/sum,seam:seam/sum,holeY:gapM+(h-gapM)*.42}
}
export function encodedDensity(c:number){return Math.max(0,Math.min(255,Math.round(255*c/(c+.75))))}
export function decodedDensity(n:number){return .75*n/Math.max(.5,255-n)}

/** y is local to each volume. X varies fastest for gl.texImage3D.
 * Tick n only reads tick n-1. Cells do not communicate across walls.
 * Exchange through the portal and roof interface is added explicitly. */
export class SmokeField{
 private readonly flow:RunTelemetry;
 private readonly packed=new Uint8Array(VOXELS*(LAST_TICK+1));
 private current=new Float64Array(VOXELS);
 private spare=new Float64Array(VOXELS);
 private scaled=new Float64Array(3);
 private sums=new Float64Array(3);
 private speed=new Float64Array(3);
 private heat=new Float64Array(3);
 private latest=0;
 constructor(private run:Run){
  const flow=getRunTelemetry(run);
  if(!flow)throw Error('The spatial field requires original tracer transfers');
  this.flow=flow
 }
 get ticks(){return this.latest}
 get bytes(){return this.packed.byteLength}
 /** Widen an incoming jet with bilinear deposition on the exact vertical and lateral coordinates. */
 private inject(x:number,y:number,z:number,amount:number){
  if(!amount)return;
  const x0=Math.floor(x),x1=Math.min(NX-1,x0+1),xK=x-x0;
  const y0=Math.floor(y),y1=Math.min(z<NST?NY-1:NH-1,y0+1),yK=y-y0;
  const a=this.current;
  a[cellIndex(x0,y0,z)]+=amount*(1-xK)*(1-yK);
  a[cellIndex(x1,y0,z)]+=amount*xK*(1-yK);
  a[cellIndex(x0,y1,z)]+=amount*(1-xK)*yK;
  a[cellIndex(x1,y1,z)]+=amount*xK*yK
 }
 private cross(from:number,to:number,amount:number){
  if(!amount)return;
  let sum=0;
  for(let z=NST;z<NZ;z++)for(let x=0;x<NX;x++)sum+=this.current[cellIndex(x,from,z)];
  if(sum<1e-14){this.current[cellIndex(3,to,NST+1)]+=amount;return}
  const ratio=amount/sum;
  for(let z=NST;z<NZ;z++)for(let x=0;x<NX;x++)
   this.current[cellIndex(x,to,z)]+=ratio*this.current[cellIndex(x,from,z)]
 }
 private advance(tick:number){
  const f=this.run.at(tick),q=this.flow,incoming=q.stageToHall[tick];
  this.inject(atX(SITE.ignition[0]),0,Math.floor((SITE.stageDepth+SITE.ignition[2])/dz),q.emit[tick]);
  if(incoming>0){
   const route=aperture(f.gapM,q.portalWidth,q.breach[tick]);
   const edgeY=cellAtHeight(Math.min(f.gapM*.89,.62+15*Math.sqrt(f.zones.stage.heat)));
   const front=incoming*route.edge;
   this.inject(atX(-2.4),edgeY,NST,front*.57);
   this.inject(atX(-.3),edgeY,NST,front*.31);
   this.inject(atX(2.1),edgeY,NST,front*.12);
   this.inject(atX(-1.35),cellAtHeight(route.holeY),NST,incoming*route.breach);
   for(const side of [-1,1])this.inject(atX(side*(q.portalWidth*.5-.1)),NH-1,NST,incoming*route.seam*.5)
  }
  this.cross(NH-1,NH,q.hallToRoof[tick]);
  this.cross(NH,NH-1,q.roofToHall[tick]);
  const c=this.current,d=this.spare,totals=this.sums;
  totals.fill(0);d.fill(0);
  // A full row is always in one compartment. Keep the same add order.
  for(let i=0;i<VOXELS;){
   const zone=zones[i],end=i+NX;
   let sum=totals[zone];
   for(;i<end;i++)sum+=c[i];
   totals[zone]=sum
  }
  // Withdrawal by outflow, venting and deposition is proportional to donor
  // mass, consistent with the well-mixed exchange used by the parent solver.
  this.scaled[0]=totals[0]>0?q.massStage[tick]/totals[0]:0;
  this.scaled[1]=totals[1]>0?q.massHall[tick]/totals[1]:0;
  this.scaled[2]=totals[2]>0?q.massRoof[tick]/totals[2]:0;
  this.heat[0]=Math.sqrt(f.zones.stage.heat);this.heat[1]=Math.sqrt(f.zones.hall.heat);this.heat[2]=Math.sqrt(f.zones.roof.heat);
  for(let j=0;j<3;j++)this.speed[j]=(.23+4.6*this.heat[j])/(FPS*uniformHeights[j]);
  for(let z=0,i=0;z<NZ;z++)for(let y=0;y<NY;y++){
   const zone=zones[i],top=zone===1?NH-1:NY-1,bottom=zone===2?NH:0;
   const high=(y-bottom)/(top-bottom),lift=this.speed[zone],mix=.009+.011*this.heat[zone];
   const side=mix*(.8+high),long=mix*(.93+high);
   const drift=zone===0?0:(.12+high*.88)*(1-z/NZ)*(.4+4.15*this.heat[zone])/(FPS*dz);
   const leftZ=z===(zone?NST:0)?0:SLICE,rightZ=z===(zone?NZ-1:NST-1)?0:SLICE;
   const below=y===bottom?0:NX,above=y===top?0:NX;
   const scale=this.scaled[zone],vol=volume[zone],vertical=mix*.85;
   const stay=1-2*(side+vertical+long),forward=long+drift;
   if(!scale){i+=NX;continue}
   for(let x=0;x<NX;x++,i++){
    const mass=c[i]*scale;
    if(!mass)continue;
    const up=lift/(1+mass/vol*.34);
    // Upwind drift plus symmetric diffusion. Every missing neighbour
    // reflects to the same cell. Sum of outgoing coefficients stays < 1.
    d[i]+=mass*(stay-up-drift);
    d[i-(x>0?1:0)]+=mass*side;d[i+(x+1<NX?1:0)]+=mass*side;
    d[i-below]+=mass*vertical;d[i+above]+=mass*(vertical+up);
    d[i-leftZ]+=mass*long;d[i+rightZ]+=mass*forward
   }
  }
  const offset=tick*VOXELS,pack=this.packed;
  // For density >= 0 the encoded value is in [0,255]. Doubling is
  // exact. floor((floor(2*x)+1)/2) preserves half-up ties without
  // rounding x + .5 up prematurely at the boundary.
  for(let i=0;i<VOXELS;){
   const vol=volume[zones[i]],end=i+NX;
   for(;i<end;i++){
    const density=d[i]/vol,value=255*density/(density+.75);
    pack[offset+i]=((value*2|0)+1)>>1
   }
  }
  this.spare=c;this.current=d;this.latest=tick
 }
 /** Immutable by convention. Do not write to the subarray. */
 frame(tick:number){
  const t=this.run.at(tick).tick;
  for(let i=this.latest+1;i<=t;i++)this.advance(i);
  return this.packed.subarray(t*VOXELS,(t+1)*VOXELS)
 }
 /** QA operates on the unquantized state, before upload compression. */
 audit(){
  const mass=[0,0,0],height=[0,0,0];
  let min=Infinity,max=0;
  for(let i=0;i<VOXELS;i++){
   const n=this.current[i],z=zones[i],y=Math.floor(i/NX)%NY;
   const h=z===2?SITE.hallHeight*grid.split+(y-NH+.5)*uniformHeights[z]:(y+.5)*uniformHeights[z];
   mass[z]+=n;height[z]+=n*h;min=Math.min(min,n);max=Math.max(max,n)
  }
  const t=this.latest,q=this.flow,target=[q.massStage[t],q.massHall[t],q.massRoof[t]];
  return {tick:t,mass,target,min,max,centreY:height.map((v,i)=>mass[i]?v/mass[i]:0),
   residual:Math.max(...mass.map((m,i)=>Math.abs(m-target[i])))}
 }
}
const fields=new WeakMap<Run,SmokeField>();
export function spatialSmoke(run:Run){
 let result=fields.get(run);if(!result){result=new SmokeField(run);fields.set(run,result)}
 return result
}
