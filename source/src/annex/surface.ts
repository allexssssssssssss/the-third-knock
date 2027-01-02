import {galleryMask} from '../surfaces/airLight';
import {bindScan,reliefGLSL} from '../surfaces/scans';
import * as T from 'three';
import type {Kit} from './kit';
import {silver,wear} from './wear';

function parquet(k:Kit){
  const n=k.high?1024:512,a=new Uint8Array(n*n*4);
  const rand=(x:number)=>{const t=Math.sin(x*871.5)*42543.71;return t-Math.floor(t)};
  const frac=(x:number)=>x-Math.floor(x),edge=(x:number)=>Math.abs(frac(x)-.5);
  for(let i=0;i<n*n;i++){
    const u=i%n/n,v=Math.floor(i/n)/n;
    let x=(u+v)*8,y=(u-v)*8;
    let c:number[];
    if(k.place==='vestibule'){
      x/=2;y/=2;
      const j=Math.floor(x)+Math.floor(y)*9;
      const r=Math.abs(frac(x)-.5)+Math.abs(frac(y)-.5);
      const vein=Math.sin(x*16+y*7+3*Math.sin(y*5+x*3));
      const l=.94+.08*rand(j)+.037*vein+.05*rand(i);
      c=(r>.83?[43,55,53]:r>.798?[174,127,62]:Math.max(edge(x),edge(y))>.492?[92,88,82]:[211,200,175]).map(b=>b*l);
    }else{
      let id:number;
      if(k.place==='dance'){
        y=v*16;x=u*2+.31*(Math.floor(y)%3);id=Math.floor(y)*3+Math.floor(x)%2;
      }else{
        const a=Math.floor(x),b=Math.floor(y),h=((a-b)%8+8)%8<4;
        if(!h)[x,y]=[y,x];
        const lane=Math.floor(y);x=(x-lane-(h?0:1))/4;
        id=((lane%16+16)%16)*2+(h?0:1);
      }
      const grain=y*120+2*Math.sin(7*x+Math.sin(y*25))+Math.cos(y*30+13*x);
      const l=(.78+.34*rand(id)+.04*Math.sin(grain)+.025*Math.sin(grain*2)+.078*rand(i))*
        (edge(y)>.482||edge(x)>.495?.48:edge(y)>.456?1.09:1);
      c=(k.place==='dance'?[191,134,80]:[177,105,54]).map(b=>b*l);
    }
    a.set([...c,255],i*4);
  }
  const tex=new T.DataTexture(a,n,n);tex.colorSpace=T.SRGBColorSpace;
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.generateMipmaps=true;
  tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.anisotropy=4;
  tex.needsUpdate=true;return tex;
}

// The soot field is in object space so its streaks remain registered on
// swinging leaves, falling panels and reflected geometry.
export function finish(k:Kit,mode:string){
  const floor=mode==='floor',mirror=mode==='silver',cloth=mode==='velvet',metal=mode==='gold';
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:floor?.34:metal?.33:mirror?.16:.79,
    metalness:metal?.47:floor?.08:0,side:cloth||mode==='paint'||mode==='paper'||mode==='chips'||mode==='sky'?T.DoubleSide:T.FrontSide});
  m.name='annex_'+mode;
  if(floor)m.map=parquet(k);
  const foyer=k.place==='foyer';
  const pattern=mode==='plaster'?'ashlar':mode==='wood'?'damask':cloth||mode==='upholstery'?'velvet':
   mode==='chips'?'plaster':metal?'gilt':floor&&foyer?'parquet':null;
  const main=pattern?bindScan(m,pattern):null;
  const scorch=foyer&&pattern?bindScan(m,cloth||mode==='upholstery'?'scald':floor?'sootWood':mode==='wood'?'smokePaint':'ruinWall'):null;
  if(mirror){m.transparent=true;m.opacity=.16;m.depthWrite=false}
  m.customProgramCacheKey=()=>['annex_art',mode,k.place].join('_');
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,k.uniforms);
    if(main)s.uniforms.clothTexture=main;
    if(scorch)s.uniforms.scaledAsh=scorch;
    s.vertexShader='varying vec3 panel;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\npanel=position;');
    if(k.place==='dance'){
      // Light the negative-determinant image at the corresponding physical
      // point. Leave gl_Position in the virtual room for correct parallax.
      s.uniforms.roomWorld={value:k.root.matrixWorld};
      s.vertexShader='uniform mat4 roomWorld;\n'+s.vertexShader
        .replace('#include <normal_vertex>',`
          mat4 roomView=viewMatrix*roomWorld;
          vec3 planeN=normalize(roomView[2].xyz);
          bool imagePass=determinant(mat3(modelMatrix))<0.;
          if(imagePass)transformedNormal=reflect(transformedNormal,planeN);
          #include <normal_vertex>`)
        .replace('vViewPosition = - mvPosition.xyz;',`
          vec3 pivot=(roomView*vec4(0.,0.,-3.8,1.)).xyz;
          vViewPosition=imagePass?-(pivot+reflect(mvPosition.xyz-pivot,planeN)):-mvPosition.xyz;`);
    }
    s.fragmentShader=`
      varying vec3 panel;
      uniform vec4 pulse,air;
      uniform float sunset;
      ${main?'uniform sampler2D clothTexture;'+reliefGLSL:''}
      ${scorch?'uniform sampler2D scaledAsh;'+galleryMask:''}
      float hashA(vec2 p){
        vec3 p3=fract(vec3(p.xyx)*.1031);
        p3+=dot(p3,p3.yzx+33.33);
        return fract((p3.x+p3.y)*p3.z);
      }
      float grainA(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hashA(i),hashA(i+vec2(1,0)),f.x),
           mix(hashA(i+vec2(0,1)),hashA(i+1.),f.x),f.y);
      }
      `+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 a=panel;
      ${mode==='chips'&&k.place==='dance'?`if(a.y>0.03){
        float lath=fract(a.y*5.6);
        diffuseColor.rgb*=.39+.51*smoothstep(.0,.072,lath)+.07*cos(a.x*6.+a.y*120.);
        diffuseColor.rgb*=.79+.24*grainA(a.xy*vec2(1.,112.));
      }`:''}
      float H=${k.H.toFixed(3)},Z=${k.Z.toFixed(3)},X=${k.X.toFixed(3)};
      vec2 xy=vec2(a.x+a.z*.78,a.y+a.z*.39);
      float n=grainA(xy*2.6)*.56+grainA(xy*10.)*.30+grainA(xy*42.)*.14;
      float lintel=abs(mod(a.x+2.6,5.2)-2.6);
      float plume=exp(-.64*lintel*lintel)*smoothstep(2.0,H-.45,a.y+.65*n);
      float ceiling=smoothstep(.44,1.,a.y/H+.28*(n-.4));
      float stains=grainA(xy*vec2(8.,.7));
      float ash=clamp((.09+ceiling*.63+plume*.59+.41*n+.17*stains)*pulse.z
         +pulse.y*(.25*ceiling+.18*n)+pulse.x*.18*ceiling,0.,1.);
      float coal=smoothstep(.63,.97,ash);
      float wall=min(X-abs(a.x),Z-abs(a.z));
      float ao=1.-.28*exp(-7.*abs(a.y))-.18*exp(-5.*abs(H-a.y));
      ${floor?`ao=.98-.73*exp(-2.3*max(0.,wall));
      ash+=air.x*${k.place==='foyer'?'.66':'.18'}*smoothstep(-7.6,-1.9,-abs(a.x+2.6)+2.*n);`:''}
      ${cloth?'ash+=air.x*.32;':''}
      ${floor&&k.place==='dance'?`
        vec2 centre=a.xz-vec2(-3.46,-1.53);
        ao*=1.-.47*exp(-5.*dot(centre,centre));
        centre=(a.xz-vec2(-4.21,1.84))*vec2(2.4,1.1);
        ao*=1.-.59*exp(-dot(centre,centre));`:''}
      ${floor&&k.place==='vestibule'?`
        vec2 centre=(a.xz-vec2(2.49,-.24))*vec2(.89,1.94);
        ao*=1.-.71*exp(-dot(centre,centre));
        centre=a.xz-vec2(2.49,-1.25);
        ao*=1.-.39*exp(-5.*dot(centre,centre));`:''}
      float surfaceRelief=0.;
      float wetOak=0.;
      ${main?`
        vec2 texSpace=scanPlane(panel);
        vec3 sampleMat=texture2D(clothTexture,${floor?'a.xz/3.18':cloth?'texSpace*.93':metal?'texSpace*2.17':'texSpace*.65'}).rgb;
        surfaceRelief=fibreY(sampleMat);
        ${floor?`
          diffuseColor.rgb=sampleMat*vec3(.94,.93,.91);
          float wetBowl=.65*n+.65*grainA(a.xz*vec2(.91,.69))+.21*grainA(a.xz*vec2(12.,2.3));
          wetOak=smoothstep(.53,.86,wetBowl)*(.093+.89*air.x);
          diffuseColor.rgb*=1.-.41*wetOak;
        `:cloth||mode==='upholstery'?`
          diffuseColor.rgb*=vec3(.31,.24,.175)+vec3(2.19,1.62,1.19)*sampleMat.r;
        `:metal?`
          diffuseColor.rgb*=.22+1.01*sampleMat;
        `:mode==='wood'?`
          float field=1.-smoothstep(.104,.22,diffuseColor.r);
          diffuseColor.rgb*=mix(vec3(.85),.29+5.1*sampleMat,field);
        `:`
          diffuseColor.rgb*=.36+1.05*sampleMat;
        `}
      `:''}
      ${wear(k.place,mode)}
      diffuseColor.rgb*=ao*(.905+.18*n+.032*hashA(floor(xy*340.)));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.038,.022,.017)*(.38+n),smoothstep(.06,1.,ash)*.95);
      diffuseColor.rgb*=1.-.49*coal;
      ${scorch?`
       float afterSoot=smoothstep(.08,.94,ash+.15*n);
       afterSoot=max(afterSoot,air.x*${mode==='upholstery'?'.995':cloth?'.946':'.40'});
       ${mode==='upholstery'?'if(air.x>.75&&n+.24*stains<.55) discard;':''}
       vec3 charMat=texture2D(scaledAsh,texSpace*${floor?'1.53':'.84'}).rgb;
       vec3 smoked=mix(vec3(.012,.013,.017),charMat*vec3(.38,.386,.397),.89);
       float tarFlow=grainA(vec2(13.04*a.x+1.9*a.z,.618*a.y));
       smoked*=clamp(.34+.67*tarFlow+.44*stains,.42,1.34);
       diffuseColor.rgb=mix(diffuseColor.rgb,smoked,afterSoot*.89);
       surfaceRelief=mix(surfaceRelief,fibreY(charMat),afterSoot);
       vec3 vWall=(inverse(viewMatrix)*vec4(-vViewPosition,1.)).xyz;
       float sunPane=throughSash(vWall,.013+max(0.,2.91-vWall.z)*.0036);
       float litPane=max(0.,sunset)*sunPane;
       float sunCold=max(0.,-sunset)*(throughSkylight(vWall)+.49*sunPane);
       vec3 keyDirection=normalize(vec3(.43,.565,1.));
       vec3 worldN=inverseTransformDirection(normalize(vNormal),viewMatrix);
       float faceRay=max(0.,dot(worldN,keyDirection));
       float exposedWindow=max(0.,1.-abs(vWall.z-2.9)*.46);
       vec3 fromSash=litPane*vec3(6.09,3.11,1.28)*(.15+faceRay)
        +vec3(2.33,2.67,3.34)*sunCold*(.12+max(0.,worldN.y));
       float fromWing=max(0.,sunset)*exposedWindow*(.08+.79*max(.0,worldN.z));
       vec3 entrance=vec3(max(.0,1.-abs(vWall.x+10.4)*.295),1.,max(.0,1.-abs(vWall.z+2.9)*.338));
       float spillUnder=entrance.x*entrance.z*air.y;
       totalEmissiveRadiance+=diffuseColor.rgb*(fromSash+vec3(.84,.46,.19)*fromWing+spillUnder*vec3(2.75,.55,.085));
       ${floor?`vec2 dropAt=(a.xz-vec2(-8.56,-1.27))*vec2(1.39,2.16);
        diffuseColor.rgb*=1.-air.x*.84*exp(-4.1*dot(dropAt,dropAt));`:''}
       ${cloth?`totalEmissiveRadiance+=vec3(.098,.013,.002)*exposedWindow*max(0.,sunset)*
          pow(.5+.5*cos(16.*vWall.x+vWall.y),2.)*(1.-afterSoot);`:''}
       ${metal?`vec3 polished=normalize(normalize(cameraPosition-vWall)+keyDirection);
         totalEmissiveRadiance+=vec3(2.1,1.39,.53)*pow(max(.0,dot(worldN,polished)),21.)*(.38+litPane)*(1.-afterSoot);`:''}
      `:''}
      ${foyer?`
        float blackened=clamp(air.x*(.46+.38*stains+.16*coal),.0,1.);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.24,.66,.1)))*vec3(.48,.52,.59),blackened);
        diffuseColor.rgb*=1.-.39*max(.0,sunset);
       `:''}
      totalEmissiveRadiance+=vec3(1.,.117,.013)*air.y*pow(n,4.)*(.17+1.75*coal);
      ${mode==='sky'?'totalEmissiveRadiance=vec3(.09,.225,.45)*(.19+air.z*2.95)+vec3(1.,.19,.023)*air.y;':''}
      ${mode==='lamp'?'totalEmissiveRadiance=vec3(1.,.52,.16)*air.w;':''}
      ${mirror?'diffuseColor.a=.10+.16*n+.28*ash+.23*smoothstep(.88,1.,abs(a.x)/3.9);totalEmissiveRadiance=vec3(.16,.26,.31)*(1.-ash);':''}
      ${mirror?silver:''}
      `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
       ${main?'normal=reliefNormal(normal,-vViewPosition,surfaceRelief,'+(floor?'.006':cloth?'.002':'.004')+');':''}
       ${floor?'roughnessFactor=mix(.33,.116,wetOak);':''}
      `);
  };
  return m;
}
