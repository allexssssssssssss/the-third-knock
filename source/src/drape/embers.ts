import {BufferAttribute,Mesh,MeshStandardMaterial,Vector4,type Group,type Object3D} from 'three';
import {SITE} from '../contracts';
import {PIECE_CX,PIECE_BOT_MAX,Z_MID} from '../backstage/flyLayout';

// Coordinates belong to the hanging sheet, including its reverse side.
// The pitch of a falling frame does not sweep a fresh fire over the paint.
const common=`
 varying vec4 vLoom;
 uniform vec4 threadDose;
`;
const fibres=`
 float tuftHash(vec2 uv){
  vec3 v=fract(uv.xyx*vec3(.1099,.1176,.1241));
  v+=dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
 }
 float tuft(vec2 p){
  vec2 i=floor(p),a=fract(p);a=a*a*(3.-2.*a);
  return mix(mix(tuftHash(i),tuftHash(i+vec2(1.,0.)),a.x),
             mix(tuftHash(i+vec2(0.,1.)),tuftHash(i+1.),a.x),a.y);
 }
`;

// Thresholds locate a few drafted fronts within the stage's one measured
// dose. The distance field stays fixed in the weave. Only the moving glow
// has a time component. Height protects a rib still sewn to a batten.
const tear=`
 vec3 lintLight=vec3(0.);
 float blackSelvage=0.;
 if(threadDose.x>0. && vLoom.w>.5){
  vec3 p=vLoom.xyz;
  float part=vLoom.w;
  float ax=abs(p.x);
  float upstage=abs(p.z-(${SITE.ignition[2].toFixed(2)}));
  float fromFire=abs(p.x-(${SITE.ignition[0].toFixed(2)}));
  float rightHouse=step(0.,p.x);
  float pull=0.,hold=0.,later=0.;
  if(part>4.5){
   // Side returns, the pleated drop, heading and lower festoon are
   // overlapping surfaces. Each piece has its own sewn upper edge.
   if(part>5.5 && part<6.5){
    float outer=max(0.,ax-4.91);
    pull=1.03*rightHouse+(.297+.088*outer)*max(0.,p.y-.51)+.97*outer;
    hold=clamp(1.-(13.94-p.y)*.134,0.,1.);
    later=.62;
   }else if(part>7.5){
    pull=1.85+.204*fromFire+.61*max(0.,p.y-8.64);
    hold=clamp(1.-(10.11-p.y)*.965,0.,1.);
   }else{
    float crown=step(6.5,part);
    pull=1.59+.27*fromFire+.67*max(0.,p.y-8.92)+1.21*crown;
    hold=clamp(1.-(13.97+.31*crown-p.y)*.216,0.,1.);
   }
  }else if(part>3.5){
   pull=2.95+.266*fromFire+.48*max(0.,p.y-6.2);
   hold=clamp(1.-(8.25-p.y)*.97,0.,1.);
  }else if(part>2.5){
   // The painted front has already been replaced by torn scenery. Never
   // expose a second, intact rectangle of unprimed linen behind it.
   if(threadDose.w>.5)discard;
   pull=6.61+.29*fromFire+.31*p.y;
   hold=clamp(1.-(13.41-p.y)*.23,0.,1.);
  }else if(part>1.5){
   pull=2.12+.184*fromFire+.396*upstage+.72*max(0.,p.y-9.74);
   hold=clamp(1.-(12.96+.043*upstage-p.y)*.42,0.,1.);
  }else{
   pull=.348*upstage+.281*max(0.,p.y-.58)+.71*max(0.,ax-5.10)+1.28*rightHouse;
   hold=clamp(1.-(10.6-p.z/24.-p.y)*.16,0.,1.);
   later=.87;
  }
  vec2 cloth=p.xy+(floor(p.z*.25)+.54*part)*vec2(4.04,2.97);
  float nap=tuft(cloth*vec2(1.42,.81));
  float knot=tuft(cloth*vec2(4.8,3.97)+.49*nap);
  float slub=tuft(cloth*vec2(21.63,13.9)+knot);
  float rib=tuft(cloth*vec2(2.49,.073)+vec2(3.18,.67));
  float twist=tuft(vec2(cloth.x*11.36,cloth.y*.29)+knot*.08);
  float variation=(nap-.53)*1.32+(knot-.48)*.69+(slub-.48)*.28;
  // Ragged points hanging from intact upper stitches. Coarse and fine
  // vertical fibres end at different lengths, including across a seam.
  float ropes=smoothstep(.276,.724,rib+.155*(twist-.5));
  float anchor=hold*hold*(1.66+17.42*ropes+5.64*twist);
  float limit=pull+anchor+variation*(.69+.55*later+.19*pull+.53*hold);
  float border=max(0.,limit)-threadDose.x;
  if(border<0.)discard;
  float width=.62+.22*knot+.47*hold+.24*later;
  blackSelvage=1.-smoothstep(.08,width*1.9,border);
  // Large remnants lose saturation even where the final fringe has cooled.
  blackSelvage=max(blackSelvage,smoothstep(3.,11.2,threadDose.x)*(.79+.137*nap));
  float living=threadDose.y*smoothstep(0.,.12,threadDose.x);
  if(part>7.5 && living>.0001){
   float facing=(1.-smoothstep(8.48,9.36,p.y))*(1.-smoothstep(.8,4.9,fromFire));
   lintLight=vec3(1.,.212,.024)*facing*living*(.14+.94*slub*nap);
  }
  if(living>.0001 && border<width*2.){
   float loose=tuft(cloth*vec2(17.39,6.8)+vec2(.24*nap,-threadDose.z*2.56));
   float furnace=smoothstep(.14,.83,nap*.67+.27*knot+.38*loose);
   float coal=1.-smoothstep(.009,width*(.125+.21*loose),border);
   float curling=(1.-smoothstep(.09,width*1.48,border))*furnace;
   float ember=smoothstep(.674,.898,.61*slub+.39*knot);
   float flicker=.82+.18*sin(8.72*threadDose.z+14.7*knot+53.1*slub);
   float broken=.06+.94*smoothstep(.31,.753,.37*nap+.237*slub+.393*loose);
   float lock=mix(.79+.21*broken,broken,smoothstep(1.23,4.65,threadDose.x));
   float filament=(3.67*coal*lock+.548*curling+3.78*ember*curling)*living*flicker;
   lintLight+=vec3(1.,.071+.202*coal+.082*ember,.006+.023*coal)*filament;
  }
 }
`;

const parts:Record<string,number>={
 stage_left_wings_canvas:1,stage_right_wings_canvas:1,stage_borders_canvas:2,
 stage_backdrop_moonlit:3,wings_left_canvas:1,wings_right_canvas:1,
 backdrop_back:3,backdrop_back_canvas:3,rig_piece_front:4,rig_piece_back:4
};

// A low-quality backing can include wooden braces in the same draw. Only
// the first six vertices of that batch belong to the double-sided cloth.
function chart(mesh:Mesh,part:number){
 const geometry=mesh.geometry,pos=geometry.attributes.position;
 const rest=new BufferAttribute(new Float32Array(pos.count*4),4);
 const back=mesh.name==='wings_left_canvas'||mesh.name==='wings_right_canvas'||mesh.name.startsWith('backdrop_back');
 const rear=back?mesh.parent!.position:null;
 const count=mesh.name==='rig_piece_back'||mesh.name==='backdrop_back'?6:pos.count;
 for(let i=0;i<count;i++){
  let x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
  if(part===4){x+=PIECE_CX;y+=PIECE_BOT_MAX;z=Z_MID}
  else if(rear){x+=rear.x;y+=rear.y;z+=rear.z+(part===1?.028:.036)}
  rest.setXYZW(i,x,y,z,part)
 }
 geometry.setAttribute('loomRest',rest);
 return ()=>{if(geometry.attributes.loomRest===rest)geometry.deleteAttribute('loomRest')}
}

export function embroiderFire(root:Group,theatre:Group|undefined,signal:Vector4){
 const heat={value:signal},unused={value:new Vector4()};
 const hooked=new Set<MeshStandardMaterial>();
 const restore:Array<()=>void>=[];
 function bind(obj:Object3D){
  if(!(obj instanceof Mesh))return;
  const part=parts[obj.name]??0;
  if(!part&&!/^grand_(pleated_drop_and_fixed_returns|hanging_fringe|tassel_left|tassel_right|lyre_laurels_and_cords)/.test(obj.name))return;
  const mat=obj.material;
  if(!(mat instanceof MeshStandardMaterial))return;
  if(part)restore.push(chart(obj,part));
  else if(!obj.geometry.attributes.loomBand){
   const p=obj.geometry.attributes.position,band=new Uint8Array(p.count);
   for(let i=0;i<p.count;i++){
    const y=p.getY(i);
    band[i]=y<6?6:y<10.22?8:7
   }
   obj.geometry.setAttribute('loomBand',new BufferAttribute(band,1))
  }
  if(hooked.has(mat))return;
  hooked.add(mat);
  const prev=mat.onBeforeCompile,oldKey=mat.customProgramCacheKey;
  const suffix=part?'flat':'velvet';
  const key=()=>oldKey.call(mat)+'/ttk/stage-cloth-1/'+suffix;
  const compile:typeof prev=function(shader,r){
   prev.call(mat,shader,r);
   shader.uniforms.threadDose=heat;
   // Cinders uses a general timber front. These two materials are
   // exclusive to painted canvases and receive their own edge light.
   if(part&&shader.uniforms.loadGlow)shader.uniforms.loadGlow=unused;
   const decl=part?'attribute vec4 loomRest;\n':'attribute float loomBand;\n';
   const mapped=part?'vLoom=loomRest.z<0.?loomRest:vec4(0.);':'vLoom=vec4((modelMatrix*vec4(transformed,1.)).xyz,loomBand);';
   shader.vertexShader=common+decl+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n'+mapped);
   shader.fragmentShader=common+fibres+shader.fragmentShader
    .replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n'+tear)
    .replace('#include <opaque_fragment>',`
      outgoingLight=outgoingLight*mix(vec3(1.),vec3(.056,.036,.027),blackSelvage)+lintLight;
      #include <opaque_fragment>
    `)
  };
  mat.onBeforeCompile=compile;mat.customProgramCacheKey=key;mat.needsUpdate=true;
  restore.push(()=>{
   if(mat.onBeforeCompile===compile)mat.onBeforeCompile=prev;
   if(mat.customProgramCacheKey===key)mat.customProgramCacheKey=oldKey;
   mat.needsUpdate=true
  })
 }
 let mounted=false,backstage=false,count=-1;
 function mount(){
  if(!mounted){
   mounted=true;root.traverse(bind);theatre?.traverse(bind)
  }
  // WorkingStage may be created after RoomSet. Bind the original canvas
  // backs before its first pose, and never scan the scene in each frame.
  const scene=theatre?.parent;
  if(!backstage&&scene&&count!==scene.children.length){
   count=scene.children.length;
   const back=scene.children.find(o=>o.name==='working_backstage');
   if(back){back.traverse(bind);backstage=true}
  }
 }
 return {mount,dispose(){for(const release of restore)release();restore.length=0;hooked.clear()}}
}
