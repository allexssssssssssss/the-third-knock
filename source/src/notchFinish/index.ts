import {Mesh,MeshStandardMaterial,Vector2,type Group} from 'three';
import {LAST_TICK,type Run} from '../contracts';
import {DOSE_LOST,DOSE_REPAIRABLE,getRunTelemetry} from '../sim';
import {clamp,ease} from '../director/math';

type Plate={
  plate?:boolean; boxDoor?:number; run?:Run; frame?:{tick:number};
  story?:boolean; present?:boolean; view:{era:string}; notchFocus?:number;
};

/** Mean of the measured box signal over the whole minute. The second
 * channel is irreversible hall heat dose. These are artistic weights for
 * dry deposition and dulling, not a local thermometer or a water model. */
export function notchExposure(run:Run){
  const box=getRunTelemetry(run)?.box;
  if(!box)return;
  let sum=0;
  for(let i=1;i<=LAST_TICK;i++)sum+=box[i];
  const dose=run.at(LAST_TICK).zones.hall.dose;
  return new Vector2(clamp(sum/LAST_TICK),ease(DOSE_REPAIRABLE.hall,DOSE_LOST.hall,dose));
}

// Use the existing object-space chart and the already filtered grain from
// Patina. Only the upward crown loses its long reflection to falling soot.
// Preserve the overhanging underside and the darker recess below the rail.
const polish=`
 vec3 nfLocal=vMarkedTimber-vec3(7.22,4.05,5.30);
 float nfTop=smoothstep(-.018,-.003,nfLocal.y)*(1.-smoothstep(.059,.086,abs(nfLocal.x)));
 nfTop*=1.-smoothstep(1.48,1.58,abs(nfLocal.z));
 if(nfTop>0.){
   float nfHand=(1.-smoothstep(.017,.056,abs(nfLocal.x+.008)))*
     (1.-smoothstep(.10,.31,abs(nfLocal.z)));
   float nfDull=clamp(.65*uNotchExposure.x+.52*uNotchExposure.y,0.,1.);
   float nfGloss=mix(.37-.057*nfHand,.91,nfDull);
   roughnessFactor=mix(roughnessFactor,nfGloss,nfTop*uNotchLook.y);
   diffuseColor.rgb*=mix(vec3(1.),vec3(1.12,1.025,.94),nfTop*nfHand*(1.-nfDull)*uNotchLook.y);
   // The unbroken highlight stops where the polish was cut. Roll a few
   // millimetres of the shoulder toward the notch in the original chart.
   if(uNotchLook.x>0. && abs(nfLocal.z)<.32){
     float nfU=clamp((nfLocal.x+.052)/.087,0.,1.);
     float nfWidth=.0101*sqrt(4.*nfU*(1.-nfU))*(.80+.29*nfU);
     float nfLine=nfLocal.z+.357*nfLocal.x;
     float nfRim=(1.-smoothstep(.00045,.0034,abs(nfLine)-nfWidth))
          *smoothstep(.0008,.004,nfWidth)*nfTop*uNotchLook.x;
     float nfScuff=nfTop*nfHand*uNotchLook.x*(1.-uNotchLook.y);
     roughnessFactor=mix(roughnessFactor,max(.61,roughnessFactor),nfScuff);
     roughnessFactor=mix(roughnessFactor,max(.73,roughnessFactor),nfRim);
     normal=normalize(normal-mat3(viewMatrix)*vec3(.039,0.,.109)*sign(nfLine)*nfRim);
   }
 }
`;
const bare=`
 roughnessFactor=mix(roughnessFactor,mix(.66,.95,uNotchExposure.x),uNotchLook.y);
 roughnessFactor=mix(roughnessFactor,max(.80,roughnessFactor),uNotchLook.x);
`;
// No extra noise or textures. The same fissures and open pores that carry
// the fibre pattern trap dry particles. The old cut has no varnish film.
const face=`
 float nfDepth=max(0.,.002-.004*local.x*local.x/(.058*.058)-local.y);
 float nfPit=smoothstep(.0007,.0065,nfDepth);
 // At arm's length the old distance-based accent can peak several mm
 // down the wall of the cut. Use the actual depth below the curved rail,
 // a dark valley and the reflected wood colour from before that accent.
 if(uNotchLook.x>0.){
   float nfU=clamp((local.x+.052)/.087,0.,1.);
   float nfTaper=sqrt(4.*nfU*(1.-nfU))*(.8+.29*nfU);
   float nfRatio=clamp(nfDepth/max(.0008,.009*nfTaper),0.,1.);
   float nfFloor=smoothstep(.12,.86,nfRatio);
   float nfNear=smoothstep(-.001,.001,local.z+.357*local.x);
   float nfEdge=(1.-smoothstep(.00022,.00145,nfDepth))*smoothstep(.21,.76,nfTaper);
   float nfLuma=dot(nfTimber,vec3(.2126,.7152,.0722));
   vec3 nfEndGrain=mix(nfTimber,nfLuma*vec3(1.30,.93,.66),.48)/(1.+3.8*nfLuma);
   float nfOpen=mix(.42,1.24,nfNear)*(1.-.94*nfFloor);
   float nfLip=(nfOpen+nfEdge*(.52+.33*lay))*(.42+.58*smoothstep(.06,.68,nfTaper));
   outgoingLight=mix(outgoingLight,nfEndGrain*nfLip,uNotchLook.x);
 }
 float nfPores=smoothstep(.29,.76,1.-pore+.18*(lay-.5));
 float nfCatch=clamp(.23+.53*nfPit+.39*nfPores+.17*fissure,0.,1.);
 outgoingLight*=mix(vec3(1.),vec3(.31,.36,.41),nfCatch*uNotchExposure.x);
 outgoingLight*=1.-.15*uNotchExposure.y*(.72+.28*lay);
`;
const film=`
 float nfSoot=nfTop*uNotchExposure.x;
 float nfCracks=fissure*uNotchExposure.y;
 float nfDust=nfSoot*clamp(.14+.42*(1.-pore)+.31*nfCracks,.08,.77);
 outgoingLight*=mix(vec3(1.),vec3(.49,.62,.75),nfDust);
`;

const reflection='#include <lights_physical_fragment>';
const contact='outgoingLight*=shadowOfHand(vMarkedTimber);';
const accent='if(inCut>.5){';

function bind(root:Group,name:string,cut:boolean,exposure:{value:Vector2},look:{value:Vector2}){
  const mesh=root.getObjectByName(name);
  if(!(mesh instanceof Mesh)||!(mesh.material instanceof MeshStandardMaterial))
    throw new Error('Missing inspection timber '+name);
  // Capture the complete material chain once, before NotchLight starts
  // switching groove variants. The cold copy is lazy and never shared.
  const source:MeshStandardMaterial=mesh.material;
  let original:MeshStandardMaterial|undefined,copy:MeshStandardMaterial|undefined;
  function make(){
    const m=source.clone();
    m.color=source.color;m.emissive=source.emissive;
    m.onBeforeRender=(...args)=>{
      source.onBeforeRender(...args);
      m.roughness=source.roughness;
      m.metalness=source.metalness;
      m.emissiveIntensity=source.emissiveIntensity;
      m.opacity=source.opacity;
    };
    const key=source.customProgramCacheKey()+'/ttk/survey-wood-2/'+name;
    m.customProgramCacheKey=()=>key;
    m.onBeforeCompile=(shader,renderer)=>{
      source.onBeforeCompile(shader,renderer);
      const f=shader.fragmentShader;
      if(!shader.uniforms.inCut||!f.includes(contact)||!f.includes(reflection)||!f.includes(accent))return;
      shader.uniforms.uNotchExposure=exposure;
      shader.uniforms.uNotchLook=look;
      const timber=cut?f.replace(accent,'vec3 nfTimber=outgoingLight;\n'+accent):f;
      shader.fragmentShader='uniform vec2 uNotchExposure,uNotchLook;\n'+timber
        .replace(reflection,(cut?bare:polish)+'\n'+reflection)
        .replace(contact,(cut?face:film)+'\n'+contact);
    };
    return m;
  }
  return {
    use(){
      if(original)return;
      copy??=make();
      original=mesh.material;
      mesh.material=copy;
    },
    restore(){
      if(original&&mesh.material===copy)mesh.material=original;
      original=undefined;
    },
    dispose(){this.restore();copy?.dispose();copy=undefined}
  };
}

/** Install immediately after InteriorFinish. Apply BEFORE NotchLight.apply
 * on every pass, including the first pass back to the story. Release before
 * NotchLight and InteriorFinish. Passing undefined is the unchanged control. */
export function createNotchFinish(root:Group){
  const factors=new WeakMap<Run,Vector2>();
  const uniform={value:new Vector2()},look={value:new Vector2()};
  const rail=bind(root,'hero_box_remnant',false,uniform,look);
  const cut=bind(root,'hero_notch',true,uniform,look);
  let current:Run|'before'|undefined,disposed=false;
  return {
    apply(take?:Plate){
      if(disposed)return;
      const visit=take&&take.boxDoor!==undefined&&!take.story&&!take.present?take:undefined;
      const focus=visit?.notchFocus??0;
      const run=visit?.plate&&visit.frame?.tick===LAST_TICK&&
        (visit.view.era==='night'||visit.view.era==='ruin')?visit.run:undefined;
      const before=visit&&!visit.plate&&!visit.run&&visit.view.era==='opera'&&focus>0&&Number.isFinite(focus);
      const next=before?'before':run;
      if(!next&&!current)return;
      look.value.set(Number.isFinite(focus)?ease(.08,.94,focus):0,run?1:0);
      if(next===current)return;
      if(next){
        const weights=next==='before'?uniform.value.set(0,0):factors.get(next)??notchExposure(next);
        if(weights){
          if(next!=='before')factors.set(next,weights);
          uniform.value.copy(weights);
          rail.use();cut.use();current=next;
          return;
        }
      }
      rail.restore();cut.restore();current=undefined;
    },
    dispose(){
      if(disposed)return;
      rail.dispose();cut.dispose();current=undefined;disposed=true;
    }
  };
}
