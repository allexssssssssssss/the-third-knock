import {bindScan,reliefGLSL} from '../surfaces/scans';
import * as T from 'three';
import type {Shop} from './kit';

export function surface(k:Shop,kind:string){
  const road=kind==='road',window=kind.endsWith('Glass'),light=kind==='lamp';
  const metal=kind==='iron'||kind==='roof'||kind==='stageRoof';
  const sector=kind.startsWith('stage')?'x':kind.startsWith('hall')?'y':kind==='roof'?'z':
    ['neighbor','road','lamp','site'].includes(kind)?null:'w';
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:metal?.47:window?.21:.81,
    metalness:metal?.32:window?.13:0,side:kind==='canvas'||kind==='drift'||kind==='broken'?T.DoubleSide:T.FrontSide});
  m.name='street_'+kind;
  const streetFloor=kind==='neighbor'||road,chip=kind==='broken'||kind==='drift';
  const scan=metal?'zinc':kind==='wood'?'walnut':kind==='drift'?'ashlar':road?'wetPave':kind==='broken'?'plaster':
    ['stone','neighbor','stageStone','hallStone','wall','paving'].includes(kind)?'ashlar':null;
  const face=scan?bindScan(m,scan):null;
  const bent=kind==='broken'?bindScan(m,'zinc'):null;
  const pavers=kind==='neighbor'?bindScan(m,'pave'):kind==='drift'?bindScan(m,'rubble'):null;
  const stains=scan&&(!metal&&!chip&&!road&&kind!=='wood')?bindScan(m,'plaster'):null;
  m.customProgramCacheKey=()=>'street_'+kind;
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,k.state);
    if(face)s.uniforms.surveyScan=face;
    if(pavers)s.uniforms.courseScan=pavers;
    if(bent)s.uniforms.ironScan=bent;
    if(stains)s.uniforms.rakedScan=stains;
    s.uniforms.streetOrigin={value:k.root.matrixWorld};
    s.vertexShader='varying vec3 street;varying float bankPiece;uniform mat4 streetOrigin;\n'+s.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      bankPiece=uv.y;
      vec4 localPoint=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        localPoint=instanceMatrix*localPoint;
      #endif
      street=(inverse(streetOrigin)*modelMatrix*localPoint).xyz;
    `);
    s.fragmentShader=`
      varying vec3 street;varying float bankPiece;
      ${bent?'uniform sampler2D ironScan;':''}
      ${face?reliefGLSL+'\nuniform sampler2D surveyScan;':''}
      ${pavers?'uniform sampler2D courseScan;':''}
      ${stains?'uniform sampler2D rakedScan;':''}
      uniform vec4 ember,dirt,air,climate,loss;
      float rnd8(vec2 uv){
        vec3 p=fract(vec3(uv.xyx)*.1031);
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      float fleck(vec2 q){
        vec2 i=floor(q),f=fract(q); f=f*f*(3.-2.*f);
        return mix(mix(rnd8(i),rnd8(i+vec2(1,0)),f.x),mix(rnd8(i+vec2(0,1)),rnd8(i+1.),f.x),f.y);
      }
    `+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=street;
      vec2 xy=vec2(p.x+.82*p.z,p.y+.23*p.z);
      float dust=fleck(1.3*xy)*.53+fleck(6.*xy)*.31+.16*fleck(37.*xy);
      float weather=climate.x,day=climate.y,lamps=climate.z,attack=climate.w;
      float wear=.94+.14*dust-.18*weather*(1.-dust);
      float wetDawn=day*smoothstep(.23,.91,loss.w);
      float coldDawn=wetDawn*clamp(.63+loss.w*.33,0.,1.);
      float wet=0.;
      float grainRelief=0.;
      float skyFac=0.;
      ${face?`
        vec2 st=scanPlane(p);
        vec3 stoneScan=texture2D(surveyScan,st*${road?'.62':metal?'.63':chip?'.91':'.657'}).rgb;
        ${bent?'stoneScan=mix(stoneScan,texture2D(ironScan,st*.59).rgb*1.54,smoothstep(.73,1.04,p.y));':''}
        float courseY=fibreY(stoneScan);
        ${kind==='wood'?`
         diffuseColor.rgb*=vec3(.51,.38,.31)+2.91*stoneScan;
         grainRelief=courseY*.86;
         float shine=exp(-.98*abs(p.y-2.93))*lamps;
         totalEmissiveRadiance+=vec3(.14,.052,.013)*shine*courseY;
        `:kind==='neighbor'?`
         float edge=abs(p.y-.172);
         float apron=1.-smoothstep(.001,.004,edge);
         vec2 qU=vec2(p.x,p.z)*vec2(.97,.83);
         qU.x+=.5*mod(floor(qU.y),2.);
         vec2 cutEdge=abs(fract(qU)-.5);
         float joint=smoothstep(.487,.499,max(cutEdge.x,cutEdge.y)+.005*(dust-.5));
         vec3 grit=texture2D(courseScan,p.xz*.272).rgb;
         vec3 mortar=mix(vec3(1.),(.43+1.36*stoneScan),.72);
         vec3 block=mix(vec3(.52)+.88*grit,.29+1.42*stoneScan,.43);
         block*=.77+.46*rnd8(floor(qU))-.49*joint;
         diffuseColor.rgb*=mix(mortar,block,apron);
         float surface=.34+.66*fleck(p.xz*vec2(.58,.92))+.29*fibreY(grit)-.28*joint+.1*wetDawn;
         wet=apron*smoothstep(.43,.85,surface)*(.73+.26*attack);
         grainRelief=mix(courseY,fibreY(grit)*.32-.116*joint+.07*courseY,apron);
         skyFac=apron;
         wear*=1.-apron*(.22+.38*wet);
        `:road?`
         diffuseColor.rgb*=.26+4.49*stoneScan;
         grainRelief=1.97*courseY;
         skyFac=1.;
        `:metal?`
         diffuseColor.rgb*=.41+3.02*stoneScan;
         grainRelief=courseY*.33;
         wear*=.91+.12*dust;
        `:chip?`
         ${kind==='drift'?`
           float blend=step(1.5,bankPiece);
           vec3 pebbles=texture2D(courseScan,p.xz*.89+.008*dust).rgb;
           diffuseColor.rgb*=mix(vec3(.212)+1.54*stoneScan,.22+2.72*pebbles,blend);
           grainRelief=mix(courseY*.67,fibreY(pebbles),blend);
           wet=clamp(.45+.50*fleck(st*vec2(5.4,1.5)),.3,.84);
         `:`
           float coat=smoothstep(.4,1.5,p.y);
           diffuseColor.rgb*=.21+stoneScan*(1.53+coat*3.8);
           grainRelief=.59*courseY;
           wet=.73+.17*dust;
           float rebate=abs(fract(p.x*1.148+.175*p.y)-.5);
           diffuseColor.rgb*=1.-coat*.59*smoothstep(.462,.498,rebate);
           totalEmissiveRadiance+=vec3(.023,.032,.047)*day*coat*(.27+.7*grainRelief);
         `}
         wear*=1.-.21*attack;
        `:`
         vec3 plasterScan=texture2D(rakedScan,st*vec2(.32,.59)+.05*vec2(.32,dust)).rgb;
         vec3 neutral=(.31+1.37*stoneScan);
         float ageing=clamp(.17*weather+loss.w*(.36+.46*dust),0.,1.);
         diffuseColor.rgb*=mix(neutral,.11+1.9*plasterScan,ageing);
         grainRelief=mix(courseY,fibreY(plasterScan),ageing);
         float blocks=mod(floor(st.y*2.29),2.)*.5+st.x*.9;
         float cutLine=1.-smoothstep(.004,.012,abs(fract(blocks)-.5));
         wear*=(1.-.21*cutLine)*(.86+.18*rnd8(vec2(floor(blocks+.5),floor(st.y*2.29))));
        `}
      `:''}
      ${road?`
        vec2 q=p.xz*vec2(3.1,5.58);
        q+=.042*vec2(fleck(q*.93),fleck(q*2.76));
        q.x+=.5*mod(floor(q.y),2.);
        vec2 f=abs(fract(q)-.5);
        float cut=smoothstep(.34,.519,max(f.x,f.y)+.20*min(f.x,f.y)*min(f.x,f.y));
        float dist8=1.-smoothstep(19.,41.,length(p.xz-vec2(0.,9.)));
        wet=(.55+.39*attack)*smoothstep(.14,.68,fleck(p.xz*.38)+.28*dust)*dist8;
        wet=clamp(wet+(.31+.26*attack)*dist8*(1.-smoothstep(.026,.102,courseY)),0.,1.);
        wear*=(.86+.15*rnd8(floor(q)))*(1.-.48*wet);
        float path=exp(-1.6*abs(p.z-10.35));
        wear*=1.-.28*path;
        float rays=exp(-.98*abs(mod(p.x+2.6,5.2)-2.6));
        totalEmissiveRadiance+=vec3(.41,.18,.054)*wet*rays*(.17+.94*dust)*exp(-.098*abs(p.z-4.))*lamps;
        vec2 toward=normalize(cameraPosition.xz-p.xz+vec2(.001));
        vec2 bounce=p.xz-toward*(abs(p.z)+.34*(dust-.5));
        float windowRays=1.-smoothstep(.06,1.78,abs(mod(bounce.x+2.6,5.2)-2.6)+.3*cut);
        float spill=(.076+.92*fleck(q*.95))*wet*exp(-.047*abs(p.z-5.));
        float glowStreet=.69*ember.w+.19*ember.y+.13*ember.z;
        totalEmissiveRadiance+=vec3(.95,.227,.032)*spill*glowStreet*(.15+.7*windowRays);
      `:''}
      ${sector?`
        float heat=ember.${sector},ash=dirt.${sector},haze=air.${sector},fall=loss.${sector};
        float dx=abs(mod(p.x+2.6,5.2)-2.6);
        float level=mod(p.y+.32,6.58);
        float plume=exp(-dx*dx/(.21+.24*level))*smoothstep(3.35,5.17,level+dust);
        float streak=fleck(xy*vec2(7.,.57));
        float stain=ash*${sector==='w'?'(.26+.49*plume+.25*fall)':'1.'};
        float burnt=clamp(stain*(.14+.54*dust+.28*streak+.54*plume+.35*smoothstep(5.,15.,p.y))
          +.20*fall+.07*haze,0.,1.);
        wear*=1.-.94*smoothstep(.18,1.05,burnt);
        wear*=.80+.20*smoothstep(.28,1.42,p.y);
        ${kind==='stone'?`
          float mortar=abs(fract(p.y*2.29)-.5);
          wear*=1.-.106*smoothstep(.45,.5,mortar);
          wear*=1.-.22*exp(-8.*abs(level-.06));
          float crack=abs(mod(xy.x+1.4+.48*fleck(xy*2.)+.09*fleck(xy*17.),4.57)-2.3);
          wear*=1.-.86*fall*(1.-smoothstep(.007,.028,crack))*smoothstep(.14,.71,dust);
          if(abs(p.x)<18.3&&p.y<6.3&&p.z<.7)wear*=1.-.34*smoothstep(.04,.38,weather);
        `:''}
        ${metal?`wear*=.73+.26*smoothstep(.03,.14,abs(fract((p.x+p.z)*1.47)-.5));`:''}
        ${window?`
          float lit=.48+.52*fleck(vec2(floor(p.x/2.6),floor(p.z/5.)));
          lit*=.65+.35*smoothstep(0.,.4,fract(p.y*.33));
          diffuseColor.rgb*=1.-.84*haze;
          totalEmissiveRadiance+=vec3(1.,.50,.14)*lamps*lit*(1.-fall)*(1.-.94*haze)
             +vec3(.13,.23,.33)*day*(1.-ash)*(.3+.66*dust)
             +vec3(1.,.184,.019)*heat*(1.3+1.25*dust);
        `:`
          totalEmissiveRadiance+=vec3(1.,.176,.026)*heat*(.059+.276*plume)*dust;
        `}
      `:''}
      ${light?'totalEmissiveRadiance+=vec3(1.,.56,.18)*max(lamps,step(7.79,p.z)*weather*(1.-smoothstep(.12,.51,day))*.44)*5.;':''}
      diffuseColor.rgb*=wear;
      ${light?'':`
      float gLum=dot(diffuseColor.rgb,vec3(.296,.575,.129));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(gLum)*vec3(.88,.957,1.07),.62*coldDawn);
      diffuseColor.rgb*=1.-coldDawn*.11;
      `}
      ${kind==='stone'||kind==='iron'||kind==='wood'?`
        float ab=abs(mod(p.x,5.2)-2.6);
        float inArc=(1.-smoothstep(17.8,18.6,abs(p.x)))*(1.-smoothstep(5.4,6.12,p.y))*smoothstep(-6.1,-.6,p.z);
        float lightRadius=length(vec3(ab,p.y-3.36,p.z-.62));
        float bowl=exp(-max(0.,lightRadius-.42)*2.9);
        float rust=exp(-ab*ab*.81-abs(p.y-3.21)*.69);
        diffuseColor.rgb*=1.-inArc*(.20+.22*smoothstep(4.22,5.6,p.y))*(1.-loss.w);
        totalEmissiveRadiance+=lamps*inArc*diffuseColor.rgb*vec3(2.4,1.17,.34)*(1.88*bowl+.59*rust);
        float nearWall=1.-smoothstep(-.49,.0,p.z);
        diffuseColor.rgb*=1.-nearWall*(1.-smoothstep(-3.2,1.,p.z))*(.4+.37*coldDawn);
      `:''}
      ${metal?`
        vec3 vEye=normalize(cameraPosition-p);
        vec3 vN=inverseTransformDirection(normalize(vNormal),viewMatrix);
        vec3 backRay=reflect(-vEye,vN);
        float facing=pow(1.-clamp(dot(vEye,vN),0.,1.),3.);
        float reflectedSky=smoothstep(-.14,.36,backRay.y)*smoothstep(-.6,.72,backRay.z);
        totalEmissiveRadiance+=day*vec3(.15,.18,.24)*reflectedSky*(.18+facing);
      `:''}
      ${streetFloor?`
       float distGlass=1.-smoothstep(11.,36.,abs(p.z));
       float pavement=skyFac*distGlass;
       float repair=loss.w*day;
       vec3 eye=normalize(cameraPosition-p);
       vec2 through=p.xz-eye.xz/max(.053,eye.y)*3.16;
       vec2 tileID=vec2(p.x+.045*dust,p.z);
       float under=1.-smoothstep(5.42,7.8,p.z+1.82*loss.w);
       float xFall=abs(mod(through.x,5.2)-2.6);
       float edgeLight=smoothstep(.12,.55,eye.y);
       float shadow=1.-.36*under*(1.-loss.w);
       float bed=length((p.xz-vec2(-4.55,5.15))*vec2(.327,.68));
       float bed2=length((p.xz-vec2(2.44,4.37))*vec2(.266,.63));
       float below=smoothstep(.21,.98,1.-.62*min(bed,bed2)+.48*(dust-.5));
       shadow*=1.-.83*below*loss.w;
       diffuseColor.rgb*=mix(1.,shadow*(1.-.45*repair*(1.-edgeLight)),pavement);
       float halo=exp(-1.65*abs(through.y-.61)-1.7*xFall);
       vec3 skyLight=mix(vec3(.016,.025,.054),vec3(.26,.31,.4),day);
       totalEmissiveRadiance+=pavement*wet*(1.-edgeLight)*(skyLight*(.23+.52*loss.w)
         +vec3(3.57,1.72,.43)*lamps*halo);
      `:''}
      ${light?'totalEmissiveRadiance*=1.-smoothstep(.3,.87,loss.w);':''}
    `).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.097+.164*dust,wet);')
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        ${face?`normal=reliefNormal(normal,-vViewPosition,grainRelief,${metal?'.0062':chip?'.018':streetFloor?'.014':'.007'});`:''}
      `);
  };
  return m;
}

