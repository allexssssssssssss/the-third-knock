import * as T from 'three';
import type {Shop} from './kit';

export function surface(k:Shop,kind:string){
  const road=kind==='road',window=kind.endsWith('Glass'),light=kind==='lamp';
  const metal=kind==='iron'||kind==='roof'||kind==='stageRoof';
  const sector=kind.startsWith('stage')?'x':kind.startsWith('hall')?'y':kind==='roof'?'z':
    ['neighbor','road','lamp','site'].includes(kind)?null:'w';
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:metal?.47:window?.21:.81,
    metalness:metal?.32:window?.13:0,side:kind==='canvas'||kind==='broken'?T.DoubleSide:T.FrontSide});
  m.name='street_'+kind;
  m.customProgramCacheKey=()=>'street_'+kind;
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,k.state);
    s.uniforms.streetOrigin={value:k.root.matrixWorld};
    s.vertexShader='varying vec3 street;uniform mat4 streetOrigin;\n'+s.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec4 localPoint=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        localPoint=instanceMatrix*localPoint;
      #endif
      street=(inverse(streetOrigin)*modelMatrix*localPoint).xyz;
    `);
    s.fragmentShader=`
      varying vec3 street;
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
      float wet=0.;
      ${road?`
        vec2 q=p.xz*vec2(2.7,4.9);
        q+=.042*vec2(fleck(q*.93),fleck(q*2.76));
        q.x+=.5*mod(floor(q.y),2.);
        vec2 f=abs(fract(q)-.5);
        float cut=smoothstep(.34,.519,max(f.x,f.y)+.20*min(f.x,f.y)*min(f.x,f.y));
        float dist8=1.-smoothstep(19.,41.,length(p.xz-vec2(0.,9.)));
        wet=attack*smoothstep(.15,.62,fleck(p.xz*.38)+.28*dust)*dist8;
        wear*=(.62+.56*rnd8(floor(q))-.41*cut*dist8)*(1.-.47*wet);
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
    `).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.14+.24*dust,wet);');
  };
  return m;
}

