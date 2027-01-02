import {DataTexture,LinearFilter,LinearMipmapLinearFilter,MeshStandardMaterial,RepeatWrapping,SRGBColorSpace,Vector4} from 'three';
import type {Person} from '../contracts/actor';
import type {Quality} from '../contracts';
import {createRng} from './geometry';

// One small periodic swatch. R is the broad stain, G broken grain, B pores or
// lint, A the woven cross-thread. All surfaces sample this with local coordinates.
function swatch(q:Quality){
 const n=q==='high'?256:128,random=createRng(1821),data=new Uint8Array(n*n*4);
 const grids=[5,13,31,67].map(size=>{
  const v=Float32Array.from({length:size*size},random);
  const at=(x:number,y:number)=>v[x%size+(y%size)*size];
  return (u:number,w:number)=>{
   const x=Math.floor(u*size),y=Math.floor(w*size),dx=u*size-x,dy=w*size-y;
   const a=dx*dx*(3-2*dx),b=dy*dy*(3-2*dy);
   return ((1-a)*at(x,y)+a*at(x+1,y))*(1-b)+((1-a)*at(x,y+1)+a*at(x+1,y+1))*b
  }
 });
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const u=x/n,v=y/n,i=(x+y*n)*4;
  const [a,b,c,d]=grids.map(f=>f(u,v));
  data[i]=255*(.61*a+.24*b+.1*c+.05*d);
  data[i+1]=255*(.41*b+.39*c+.20*d);
  data[i+2]=255*random();
  const thread=Math.sin(2*Math.PI*(u*32+.08*b)),weft=Math.cos(2*Math.PI*(v*43+.1*a));
  data[i+3]=127+60*thread+33*weft+29*thread*weft
 }
 const texture=new DataTexture(data,n,n);
 texture.wrapS=texture.wrapT=RepeatWrapping;
 texture.minFilter=LinearMipmapLinearFilter;texture.magFilter=LinearFilter;
 texture.generateMipmaps=true;texture.needsUpdate=true;
 return texture
}

function glass(){
 const n=64,data=new Uint8Array(n*n*4);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const g=10+31*Math.exp(-(((x+.6*y)/n-.83)**2)/.006)+8*y/n,i=(x+y*n)*4;
  data[i]=g;data[i+1]=g*1.21;data[i+2]=g*1.57;data[i+3]=255
 }
 const texture=new DataTexture(data,n,n);
 texture.colorSpace=SRGBColorSpace;texture.magFilter=LinearFilter;
 texture.needsUpdate=true;return texture
}

// x charcoal, y weathered skin, z shavings, w silk glove.
// Pigment goes in before illumination. These are never screen overlays.
const surface={
 skin:`
  float glove=family.w, aged=family.y;
  vec2 pos=(vActor.xy+vActor.z*vec2(.32,.77))*14.7;
  vec4 tone=texture2D(cloth,pos), fleck=texture2D(cloth,pos*3.9);
  float x=vActor.x,y=vActor.y,z=vActor.z;
  float dorsal=smoothstep(.003,.014,z),palm=1.-smoothstep(-.015,-.003,z);
  float bone=exp(-pow(abs((y-.085)/.016),2.))*dorsal;
  float wrist=exp(-pow(abs((y+.01)/.063),2.));
  float grain=clamp(1.-fwidth(y)*670.,.0,1.);
  float grime=family.x*smoothstep(.32,.76,tone.r+.16*(fleck.g-.5)+.1*(.5-fleck.b));
  grime*=.87-.54*bone;
  float age=aged*smoothstep(.56,.82,tone.g+.21*(fleck.b-.5));
  // Pale shavings collect in small patches, particularly over the wrist.
  float dust=family.z*smoothstep(.63,.85,tone.g+.24*(fleck.b-.5))*smoothstep(.38,.68,tone.r);
  float pores=.11*(tone.g-.5)+(.14+.06*aged)*(fleck.b-.5)*grain;
  float stain=(.30*aged+.19)*(tone.r-.5);
  vec3 skin=vec3(1.+pores+stain,1.+pores+.55*stain,1.+pores-.31*stain);
  float flushing=bone+.36*palm*wrist+.43*smoothstep(.093,.138,y);
  skin*=vec3(1.+flushing*.092,1.-flushing*.075,1.-flushing*.094);
  // A branching vessel runs up the dorsal wrist before it disappears
  // under the skin. The two flexor creases turn toward the thumb pad.
  float branch=x-.005-.003*sin(61.*y)-.0017*sin(146.*y);
  float fork=x+.008-.12*y-.0025*sin(73.*y);
  float vein=exp(-abs(branch)*690.)+exp(-abs(fork)*620.)*smoothstep(-.059,-.006,y)*.74;
  skin*=1.-dorsal*wrist*vein*vec3(.19,.057,.019)*(.47+tone.r);
  float fold=y+.009+.0024*sin(x*109.)+.0014*(tone.r-.5);
  float aa=max(.00034,fwidth(fold)*.54);
  float crease=(1.-smoothstep(.00012,.00036+aa,abs(fold)))*.94+
   (1.-smoothstep(.00016,.00044+aa,abs(fold+.013-.114*x)))*.63;
  crease*=palm*(1.-smoothstep(.013,.028,abs(x)))*(.53+.41*aged)*(.82+.32*tone.g);
  skin*=1.-crease*vec3(.24,.34,.39);
  skin*=1.-age*vec3(.32,.50,.56);
  skin=mix(skin,skin*vec3(.22,.29,.32),.87*grime);
  skin+=dust*vec3(.49,.57,.42);
  diffuseColor.rgb*=mix(skin,vec3(.89+.17*tone.a+.10*fleck.r),glove);
  // These coordinates were frozen before the fingers curled. Dirt
  // and the pattern in the kid glove follow the knuckles during a grip.
  vec2 fibres=vec2(x+.29*z,y+.67*z)*13.806+vec2(.124,.381);
  vec3 epidermis=texture2D(familyWeave,fibres).rgb;
  vec3 kid=texture2D(gloveGrain,fibres*.8).rgb;
  float flesh=dot(epidermis,vec3(.36,.51,.13));
  float lamb=dot(kid,vec3(.52,.32,.16));
  vec3 blush=vec3(1.,.93,.89)*(.66+.85*flesh)+vec3(.057,.019,0.)*epidermis.r;
  diffuseColor.rgb*=mix(blush,vec3(.69+1.09*lamb),glove);
  float weather=family.x*(1.-glove);
  diffuseColor.rgb*=1.-.40*weather*max(.0,1.-1.63*flesh);
  float oil=.088*bone+.079*tone.r+.05*palm*wrist;
  roughnessFactor=clamp(roughnessFactor-oil+.15*grime+.09*(fleck.b-.5)*grain+.11*crease,.46,.93);
  actorHeight=mix(.000029*grain*fleck.b+.000041*tone.g-.000185*crease,
   .000095*tone.a,glove)+mix(.00024*flesh,.00034*lamb,glove);
 `,
 nail:`
  vec2 p=actorUV;
  float edge=smoothstep(.77,.98,p.y), bed=1.-smoothstep(.02,.19,abs(p.y-.1));
  float dirt=family.x*.52+family.z*.23+family.y*.23;
  float cuticle=1.-smoothstep(.025,.12,min(p.y,min(p.x,1.-p.x)));
  diffuseColor.rgb*=vec3(1.03,.98,.96)+bed*.16+edge*.17-.19*cuticle;
  diffuseColor.rgb*=1.-dirt*(edge+.21)*texture2D(cloth,vActor.xy*41.).r;
 `,
 cloth:`
  float shirt=1.-step(.5,vTailor.x), turned=1.-step(.5,abs(vTailor.x-1.));
  float jacket=step(2.5,vTailor.x), wool=1.-step(.5,abs(vTailor.x-2.));
  float depth=vTailor.w, angle=actorUV.x*6.2831853;
  float az=angle-vTailor.z;
  float radial=atan(sin(az),cos(az));
  float across=radial*(44.+8.*(wool+turned)-7.*shirt);
  float travel=actorUV.y*1000.;
  // Thread grain follows the measured length around the rolls. Avoid
  // stretching texels at the turn or projecting noise in view space.
  vec2 p=vec2(actorUV.x,actorUV.y);
  vec4 broad=texture2D(cloth,p*vec2(2.,5.7));
  vec2 drift=.022*(broad.rg-.5);
  vec4 strand=texture2D(cloth,p*vec2(5.,16.)+drift);
  vec4 twill=texture2D(cloth,vec2(4.*p.x+p.y*10.,p.y*12.-4.*p.x)+drift.yx);
  float seamWidth=max(.23,.38*fwidth(across));
  float lip=1.-smoothstep(.25,1.38+seamWidth,abs(across+2.8));
  float ply=1.-smoothstep(.4,1.45+seamWidth,abs(across-1.65));
  float seamMask=1.-smoothstep(13.,22.,abs(across));
  float threadWidth=max(.28,.48*fwidth(depth));
  float stitchPitch=travel*.21+.04*broad.g;
  float longStitch=smoothstep(-.62,.02,sin(6.2831853*stitchPitch))*(1.-smoothstep(.27,.69,fwidth(stitchPitch)));
  float doubleRun=1.-smoothstep(.10,.51+seamWidth,abs(abs(across-.60)-2.25));
  float seamThread=doubleRun*(.24+.76*longStitch)*seamMask;
  float returnMark=shirt*34.+turned*119.+wool*83.+jacket*99.;
  float edgeDist=abs(depth-returnMark);
  edgeDist=min(edgeDist,abs(depth-(returnMark+3.3)));
  float crossStitch=(1.-smoothstep(.11,.55+threadWidth,edgeDist))*
    (.35+.65*smoothstep(-.76,-.11,cos(angle*61.))*(1.-smoothstep(.022,.07,fwidth(angle))));
  // Buttonholes are bound slits beside the brass shanks, with a pair
  // of close bar tacks at their tips. An open glove cuff has none.
  float closure=(shirt+wool)*(1.-family.w)*(1.-family.z);
  float nearRow=mix(min(abs(depth-96.),abs(depth-115.)),abs(depth-47.),shirt);
  float buttonX=across-.134*(44.+8.*wool-7.*shirt);
  float hole=length(vec2(max(0.,abs(buttonX+3.1)-5.9),nearRow));
  float slot=(1.-smoothstep(.14,.68+threadWidth,hole))*closure;
  float bind=(1.-smoothstep(.18,.65+threadWidth,abs(hole-1.18)))*closure;
  float eye=length(vec2(buttonX,nearRow));
  float contact=(1.-smoothstep(3.6,7.,eye))*closure;
  float tension=closure*exp(-abs(nearRow-.22*buttonX)*.70)*(1.-smoothstep(6.,21.,abs(buttonX)));
  // Compressed cotton knit on the present-day wrist is darker than the
  // canvas sleeve. A narrow double line secures the return.
  float ribBand=jacket*(1.-smoothstep(93.,96.,depth));
  float ribPhase=angle*69.+.19*broad.g;
  float ribs=cos(ribPhase)*(1.-smoothstep(1.25,3.45,fwidth(ribPhase)))*ribBand;
  float cuffRim=ribBand*(1.-smoothstep(.32,.7+threadWidth,abs(abs(depth-48.)-1.4)));
  float bend=1.-smoothstep(42.,153.,depth);
  float soot=family.x*smoothstep(.27,.78,broad.r+.25*(strand.g-.5)+.17*bend);
  float ash=family.x*bend*smoothstep(.43,.80,broad.g+.34*strand.b-.1);
  float flax=shirt+turned+family.z*wool;
  float nap=(.19+.13*flax)*(strand.a-.50)+.21*(twill.a-.50)+.15*(broad.g-.50);
  float thread=.46*seamThread+.29*crossStitch+.38*bind+.24*cuffRim;
  float dark=.29*lip*seamMask+.68*slot+.30*contact+.12*tension;
  float threadShade=.98+nap+.077*ply*seamMask+.15*ribs;
  diffuseColor.rgb*=vTailor.y*max(.22,threadShade+thread-dark);
  diffuseColor.rgb*=mix(vec3(1.),vec3(.46,.51,.48),ribBand);
  diffuseColor.rgb*=mix(vec3(1.),vec3(.12,.14,.16),soot*(.06+.84*bend));
  diffuseColor.rgb+=ash*vec3(.017,.015,.014)+thread*.018;
  roughnessFactor=clamp(roughnessFactor+.14*(strand.a-.5)-.073*thread,.60,.99);
  vec3 localTwill=texture2D(familyWeave,vec2(p.x*3.,p.y*8.33)+drift*.61).rgb;
  float threads=dot(localTwill,vec3(.23,.63,.14));
  float rub=smoothstep(.47,.96,broad.r+.43*ribs-.284*strand.a);
  float cuffDust=family.x*(.08+.87*rub)*(.34+.59*abs(cos(angle)));
  diffuseColor.rgb*=clamp(.51+.79*threads,.48,1.41)*vec3(.94,.958,.978);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.041,.052,.067)*(.58+.98*threads),.63*cuffDust);
  actorHeight=.00045*threads+.000105*strand.a+.000080*twill.a+.000184*ribs+
   .00049*thread-.00044*dark+.000175*ply*seamMask;
 `,
 wood:`
  vec2 p=vec2(actorUV.x,vActor.y);
  vec4 burl=texture2D(cloth,vec2(2.,3.6)*p);
  vec4 grain=texture2D(cloth,vec2(4.*p.x+.21*burl.r+.037*burl.g,2.2*p.y));
  float cut=smoothstep(.57,.74,grain.g);
  float charred=family.x*smoothstep(.36,.77,burl.r+.19*(burl.b-.5));
  diffuseColor.rgb*=(.51+.92*grain.r+.21*burl.g-.38*cut);
  diffuseColor.rgb*=mix(vec3(1.),vec3(.20,.31,.37),charred*.84);
  roughnessFactor+=.11*grain.g+.3*charred;
 `,
 brass:`
  vec4 pits=texture2D(cloth,vec2(3.*actorUV.x,24.*vActor.y));
  float rim=smoothstep(.005,.016,abs(vActor.y-.016));
  float clean=1.-smoothstep(.003,.012,abs(vActor.y-.029));
  float wear=smoothstep(.21,.68,pits.r+.15*(pits.b-.5));
  float brush=1.-smoothstep(.06,.24,abs(actorUV.x-.18));
  float soot=family.x*(.51+.46*wear)*(1.-clean*.88)*(1.-.45*brush*rim);
  diffuseColor.rgb*=(.82+.21*pits.g+.13*rim);
  diffuseColor.rgb*=mix(vec3(1.),vec3(.12,.14,.16),soot);
  roughnessFactor+=.12*pits.g+.35*soot;metalnessFactor*=1.-.61*soot;
 `,
 wrap:`
  diffuseColor.rgb*=.52+1.36*texture2D(gloveGrain,actorUV*vec2(1.7,2.31)).rrr;
  float spiral=vActor.y*108.-actorUV.x;
  float cut=abs(fract(spiral+.5)-.5);
  float seam=1.-smoothstep(.02,.075+.35*fwidth(spiral),cut);
  vec4 nap=texture2D(cloth,vec2(actorUV.x*2.,vActor.y*17.));
  float polish=1.-smoothstep(.013,.052,abs(vActor.y-.296));
  float fade=family.x*(1.-polish)*smoothstep(.1,.7,nap.r);
  diffuseColor.rgb*=(.72+.29*nap.a+.23*nap.r-.36*seam)*(1.-.7*fade);
  roughnessFactor=roughnessFactor-.20*polish+.13*seam;
 `
};


// Derivatives in view space give the textile grain a grazing highlight.
// Bound the small-scale slope at silhouettes and on the crease itself.
const surfaceRelief=`
 {
  vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
  vec3 bx=cross(dy,normal),by=cross(normal,dx);
  float area=dot(dx,bx);
  vec3 grad=(bx*dFdx(actorHeight)+by*dFdy(actorHeight))*sign(area)/max(1e-10,abs(area));
  normal=normalize(normal-grad/(1.+5.8*length(grad)));
 }
`;

import {bindScan} from '../surfaces/scans';

export function createPerformerMaterials(q:Quality){
 const cloth=swatch(q),phoneGlass=glass();
 const family=new Vector4(),uniqueMaterials:MeshStandardMaterial[]=[];
 function material(name:string,color:number,roughness:number,metalness=0,finish?:keyof typeof surface){
  const m=new MeshStandardMaterial({name:'perf_'+name,color,roughness,metalness,
   vertexColors:finish==='skin'||finish==='nail'});
  if(finish){
   const fibre=finish==='skin'?bindScan(m,'pores'):finish==='cloth'?bindScan(m,'linen'):null;
   const glove=finish==='skin'||finish==='wrap'?bindScan(m,'hide'):null;
   m.customProgramCacheKey=()=> 'ttk/performer/5/'+finish;
   m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{family:{value:family},cloth:{value:cloth}});
    if(fibre)shader.uniforms.familyWeave=fibre;
    if(glove)shader.uniforms.gloveGrain=glove;
    const fabric=finish==='cloth',resting=finish==='skin';
    const vary='varying vec3 vActor; varying vec2 actorUV;\n'+(fabric?'varying vec4 vTailor;\n':'');
    const attr=resting?'attribute vec3 actorRest;\n':fabric?'attribute vec4 tailor;\n':'';
    const sample=(resting?'actorRest':'position')+'; actorUV=uv;'+(fabric?' vTailor=tailor;':'');
    shader.vertexShader=attr+vary+shader.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\nvActor='+sample);
    // The construction plane reveals the wooden courses. The carpenter
    // is in front of this section even when the camera rises past it.
    if(resting||fabric||finish==='nail')shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>','');
    shader.fragmentShader=vary+'uniform vec4 family; uniform sampler2D cloth, familyWeave, gloveGrain;\n'+shader.fragmentShader
     .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nfloat actorHeight=0.;\n{'+surface[finish]+'}\n');
    if(fabric||resting)shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',
     '#include <normal_fragment_maps>\n'+surfaceRelief);
   }
  }
  uniqueMaterials.push(m);return m
 }
 const phoneScreenMat=material('phone_screen',0xcdd8e4,.11,.28);
 phoneScreenMat.map=phoneGlass;
 return {family,uniqueMaterials,uniqueTextures:[cloth,phoneGlass],
  skinMat:material('skin',0xbe896b,.71,0,'skin'),nailMat:material('nail',0xd59379,.48,0,'nail'),
  cuffMat:material('cuff',0xcfc2aa,.86,0,'cloth'),sleeveMat:material('sleeve',0x374051,.89,0,'cloth'),
  trimMat:material('trim',0xb39457,.42,.5),bandMat:material('wedding_band',0xe9b568,.27,.73),
  threadMat:material('snagged_thread',0xe6dfcb,.76),
  batonWoodMat:material('baton_wood',0x713619,.33,0,'wood'),
  batonBrassMat:material('baton_brass',0xd9a452,.27,.7,'brass'),
  batonVelvetMat:material('baton_velvet',0x77252a,.79,0,'wrap'),
  phoneBodyMat:material('phone_body',0x25282e,.28,.78),phoneScreenMat}
}

export type PerformerMaterialBank=ReturnType<typeof createPerformerMaterials>;

// Skin, nails, wrist, coat, fastenings, skin roughness.
const colors:Record<Person,number[]>={
 carpenter: [0xc68c65,0xd59a82,0xc4b089,0x98866a,0x896035,.75],
 father:    [0xbb8869,0xd79880,0xd3be98,0x534734,0xb38b50,.77],
 stagehand: [0xc38664,0xdf9d85,0xb1ad9f,0x344859,0x584834,.73],
 researcher:[0x79523f,0x9f735d,0x544c42,0x231e20,0x63472c,.79],
 patron:    [0xe3dbc7,0xe3dbc7,0xd5c3a4,0x4c1d2f,0xdfb05e,.69],
 today:     [0xd49a79,0xda9b89,0x41504b,0x394344,0x596663,.67]
};
export function applyPersonMaterials(m:PerformerMaterialBank,person:Person){
 const c=colors[person];
 m.skinMat.color.setHex(c[0]);m.skinMat.roughness=c[5];m.nailMat.color.setHex(c[1]);
 m.cuffMat.color.setHex(c[2]);m.sleeveMat.color.setHex(c[3]);m.trimMat.color.setHex(c[4]);
 m.family.set(+(person==='researcher'),+(person==='father'),+(person==='carpenter'),+(person==='patron'))
}
export function disposePerformerMaterials(m:PerformerMaterialBank){
 for(const mat of m.uniqueMaterials)mat.dispose();
 for(const tex of m.uniqueTextures)tex.dispose()
}
