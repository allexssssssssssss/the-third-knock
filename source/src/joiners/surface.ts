import {bindScan,reliefGLSL} from '../surfaces/scans';
import {garmentShader} from './garment';
import * as T from 'three';
export function surface(mode:string){
  if(mode.startsWith('shade')){
    const shadow=new T.MeshBasicMaterial({color:0x29170b,transparent:true,depthWrite:false,
      vertexColors:true,side:T.DoubleSide});
    shadow.forceSinglePass=true;
    shadow.name='joiners.penumbra';
    shadow.onBeforeCompile=s=>{
      s.vertexShader='varying vec2 patchXY;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\npatchXY=uv*2.-1.;');
      s.fragmentShader='varying vec2 patchXY;\n'+s.fragmentShader.replace('#include <color_fragment>',
        'diffuseColor.a*=vColor.r*pow(max(0.,1.-dot(patchXY,patchXY)),2.);');
    };
    return shadow;
  }
  const hand=mode==='hand',eyes=mode.startsWith("eye"),rail=mode==='rail',skin=mode==='skin'||hand;
  const metal=mode==='metal',wood=mode==='timber'||mode==='plane',chip=mode==='shaving',locks=mode==='locks';
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:metal?.32:wood?.56:skin?.69:.849,
    metalness:metal?.63:.012,side:T.DoubleSide});
  m.name='joiners.'+mode;
  const finish=wood||rail?'oak':mode==='cloth'?'linen':skin?'pores':null;
  const stock=finish?bindScan(m,finish):null;
  if(eyes){m.userData.look=new T.Vector3();m.userData.other=new T.Vector3()}
  if(rail){
    m.userData.cut=new T.Vector3();
    m.userData.palmWeight=new T.Vector2();
    m.userData.palmPads=Array.from({length:10},()=>new T.Vector4())
  }
  m.customProgramCacheKey=()=>m.name;
  m.onBeforeCompile=s=>{
    if(eyes){
      s.uniforms.jLook={value:m.userData.look};
      s.uniforms.jOther={value:m.userData.other};
    }
    if(rail){
      s.uniforms.railCut={value:m.userData.cut};
      s.uniforms.palmWeight={value:m.userData.palmWeight};
      s.uniforms.palmPads={value:m.userData.palmPads}
    }
    s.vertexShader='varying vec2 jEye;varying vec3 jp;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\njp=position;jEye=uv;');
    s.fragmentShader=`
      ${stock?reliefGLSL+'uniform sampler2D stockJ;':''}
      varying vec2 jEye;
      uniform vec3 jLook,jOther;
      varying vec3 jp;
      uniform vec3 railCut;
      ${rail?'uniform vec2 palmWeight;uniform vec4 palmPads[10];':''}
      float hashJ(vec2 u){
        vec3 r=fract(u.xyx*vec3(.1031,.1030,.0973));r+=dot(r,r.yzx+33.33);
        return fract((r.x+r.y)*r.z);
      }
      float valueJ(vec2 u){
        vec2 p=floor(u),f=fract(u);f=f*f*(3.-2.*f);
        return mix(mix(hashJ(p),hashJ(p+vec2(1.,0.)),f.x),
          mix(hashJ(p+vec2(0.,1.)),hashJ(p+1.),f.x),f.y);
      }
    `+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 st=jp.xy+vec2(.57,.81)*jp.z;
      float broad=valueJ(st*23.),grain=valueJ(st*112.),pores=valueJ(st*468.);
      float visibleJ=1.-smoothstep(.00058,.0035,length(fwidth(st)));
      ${eyes?`
        vec3 eyePose=jp.x<0.?jLook:jOther;
        float dx=jEye.x,dy=jEye.y,op=1.-eyePose.x;
        float lid=1.-pow(min(1.,abs(dx)/15.2),1.74);
        float upper=lid*(7.25*op-3.5-.44*eyePose.y),lower=(-3.5-.44*eyePose.y)*lid;
        float rim=min(upper-dy,dy-lower);
        vec2 pupil=jEye-vec2(eyePose.z,-eyePose.y);
        float iris=length(pupil);
        float aa=clamp(fwidth(dy)*.55,.25,1.5);
        vec3 sclera=vec3(.39,.29,.22)*(.58+.16*lid);
        vec3 pigment=mix(vec3(.012,.007,.006),vec3(.112,.055,.024),smoothstep(2.,2.9,iris));
        pigment*=1.-.52*smoothstep(3.4,4.8,iris);
        pigment+=vec3(.19,.16,.14)*exp(-1.8*dot(pupil-vec2(-1.,1.2),pupil-vec2(-1.,1.2)));
        vec3 eyeJ=mix(pigment,sclera,smoothstep(4.7-aa,5.2+aa,iris));
        eyeJ*=.57+.43*smoothstep(.1,3.5,upper-dy);
        float fold=exp(-pow(abs(dy-upper-3.8)*.76,2.))*lid;
        diffuseColor.rgb*=1.-.3*fold-.68*exp(-abs(dy-upper)*.89)*lid-.23*exp(-abs(dy-lower)*.8)*lid;
        diffuseColor.rgb=mix(diffuseColor.rgb,eyeJ,smoothstep(-aa,aa,rim)*smoothstep(0.,.19,op*lid));
      `:rail?`
        float x=jp.x,z=jp.z+.05,y=jp.y-.89;
        float fw=max(.00016,length(fwidth(jp)));
        float ripple=(valueJ(vec2(x*13.,z*288.))-.5)*.0023;
        float band=1.-smoothstep(.024-fw,.0285+fw,abs(z)+ripple);
        float first=railCut.y>.5?-.266:railCut.x;
        float second=railCut.y>1.5?-.319:railCut.x;
        float lead=x+ripple*1.8+z*z*2.;
        float polish=railCut.z*band*smoothstep(-.914,-.899,lead)*step(-.0002,y)*(
          .63*(1.-smoothstep(first-.009,first,lead))
          +.21*step(.5,railCut.y)*(1.-smoothstep(second-.009,second,lead))
          +.16*step(1.5,railCut.y)*(1.-smoothstep(railCut.x-.009,railCut.x,lead)));
        float wave=.004*sin(7.*x)+.0012*sin(x*17.+1.3);
        float vein=length(vec2((z+.018+wave)*.84,y+.093+.008*sin(5.*x)));
        float ring=vein+.0016*valueJ(vec2(x*2.,vein*86.));
        float endJ=step(1.37999,abs(x));
        float gJ=ring*172.+.08*valueJ(vec2(x*4.,ring*250.));
        float ray=pow(.5+.5*sin(gJ*6.2832),5.);
        float pore=valueJ(vec2(x*126.,(ring+.17*z)*3740.));
        float trace=1.-smoothstep(.0003,.0018+fw,abs(z-wave-.013-.004*sin(4.*x)-.6*y));
        float pen=min(abs(x-1.163),abs(x-1.193));
        if(abs(z)<.012)pen=min(pen,abs(abs(x-1.178)-.82*abs(z)));
        float pencil=(1.-smoothstep(.00024,.00062+fw,pen))*step(-.018,y);
        vec3 timber=mix(vec3(.76,.64,.54),vec3(1.08,1.09,.99),polish);
        timber*=.89+.23*valueJ(vec2(1.85*x,vein*212.))-.25*ray*(1.-smoothstep(.002,.006,fw));
        timber*=1.+(1.-.53*polish)*((grain-.5)*.21+visibleJ*((pore-.5)*.33+(pores-.5)*.16));
        timber*=1.-.53*pencil-.27*trace*(1.-endJ)-.16*endJ;
        // The two palms already have a broad shadow. Seat only the ten
        // touching pads in it. Keep the polish, cut and shoulder unchanged.
        if(y>-.001){
          float touch=0.;
          for(int i=0;i<10;i++){
            vec4 mark=palmPads[i];
            vec2 pq=mark.zw-mark.xy,base=jp.xz-mark.xy;
            float u=clamp(dot(base,pq)/max(.000001,dot(pq,pq)),0.,1.);
            float d=length(base-u*pq);
            float w=i<5?palmWeight.x:palmWeight.y;
            touch=max(touch,w*(1.-smoothstep(.004,.014,d)));
          }
          timber*=1.-.64*touch;
        }
        diffuseColor.rgb*=timber;
      `:wood?`
        vec2 uvW=vec2(jp.x,jp.y+.67*jp.z);
        float knot=length((uvW-vec2(.575,.914))*vec2(1.,2.));
        float sw=uvW.y+.003*sin(uvW.x*16.)+.008*exp(-knot*11.)*sin(knot*131.);
        float lines=valueJ(vec2(uvW.x*3.1,sw*216.+broad*.67));
        diffuseColor.rgb*=.64+.42*lines+.13*grain+.081*broad+.09*pores;
        diffuseColor.rgb*=1.-.16*visibleJ*pow(abs(sin(sw*847.+2.3*lines)),7.);
        diffuseColor.rgb*=.88+.12*smoothstep(.0,.42,jp.y);
        ${mode==='plane'?`
          float socket=min(length(jp.xz-vec2(-.158,0.)),length(jp.xz-vec2(.139,0.)));
          float throat=length((jp.xz-vec2(.009,0.))*vec2(2.7,1.));
          diffuseColor.rgb*=.52+.48*smoothstep(.03,.052,socket);
          diffuseColor.rgb*=.74+.26*smoothstep(.026,.078,throat);
          diffuseColor.rgb*=.72+.28*smoothstep(.063,.079,jp.y);
        `:''}
      `:skin?`
        diffuseColor.rgb*=.901+.087*broad+.091*grain+.132*(pores-.5)*visibleJ;
        diffuseColor.r+=.013*grain;
        ${hand?`
          float extent=abs(jEye.x);
          float older=step(jEye.x,-.0001);
          float plate=step(1.5,extent);
          float digit=floor((extent+.46)*.5);
          float t=extent-2.*digit,pad=jEye.y;
          float thumb=step(4.5,digit);
          float pressure=smoothstep(-.095,-.062,jp.z);
          float nail=0.,heightJ=0.;
          if(plate>.5){
           float facing=smoothstep(.19,.78,pad);
           float side=1.-max(0.,pad);
           float arc=.061*side+.009*sin(4.1*digit+55.*jp.x);
           float hinge=min(abs(t-.385+arc),abs(t-.667+arc));
           float crease=1.-smoothstep(.003,.02,hinge);
           float line=1.-smoothstep(.003,.013,abs(hinge-.043));
           float turn=1.-smoothstep(.009,.119,hinge);
           float foot=smoothstep(.074,.26,t);
           float root=(1.-smoothstep(.175,.42,t))*(1.-smoothstep(.14,.92,pad));
           float burnish=mix(.773,.857,older)+.008*thumb;
           float bed=(t-burnish)/mix(.103,.102,older);
           float margin=bed*bed*bed*bed+side/(.253+.068*thumb);
           float aa=clamp(.54*fwidth(margin),.096,.5);
           nail=1.-smoothstep(1.-aa,1.+aa,margin);
           float rim=(1.-smoothstep(.87,1.36,abs(margin)))*smoothstep(.54,.9,margin);
           float edge=smoothstep(.67,.92,bed+.41*side);
           vec3 rose=diffuseColor.rgb*vec3(.92,.84,.83)+vec3(.187,.098,.076);
           vec3 tip=mix(rose,vec3(.817,.532,.327),edge*.67);
           vec3 flesh=diffuseColor.rgb*mix(vec3(.75,.70,.697),vec3(1.,.996,.985),facing);
           flesh*=1.-(.129*crease+.043*line)*facing-.215*rim-.23*root;
           flesh+=vec3(.031,-.002,-.002)*turn*facing;
           flesh+=vec3(.011,.004,.001)*facing*older;
           diffuseColor.rgb=mix(diffuseColor.rgb,mix(flesh,tip,nail),foot);
           heightJ=(.00033*nail-.00017*rim-.00023*crease*facing)*foot;
          }else{
           // Keep both sides of the wrist equally matte, then pick up
           // the raised metacarpals and the troughs between the tendons.
           float above=max(0.,cos(6.2831853*jEye.x));
           float spread=jp.x*(1.+.47*(1.-smoothstep(-.095,-.014,jp.z)));
           float channel=.5+.5*cos(306.*spread);
           float back=pressure*above;
           float wrist=1.-smoothstep(.001,.004,abs(jp.z+.079+.0015*sin(114.*jp.x)));
           float knuckles=1.-smoothstep(.005,.024,abs(jp.z+.007));
           float relief=knuckles*.61+.39;
           float sinew=(1.-channel)*relief;
           float vein=valueJ(vec2(spread*82.,jp.z*26.));
           float trace=spread+.0057*sin(37.*jp.z+.65)+.0013*sin(162.*jp.z);
           float veinG=(1.-smoothstep(.00059,.00265,abs(trace-.009)))*(1.-knuckles);
           diffuseColor.rgb*=1.+back*(.087*sinew-.162*channel*relief-.068*wrist);
           diffuseColor.rgb+=back*(.29+.71*older)*((vein-.54)*vec3(.082,.048,.021)
            -veinG*vec3(.081,.012,-.001));
           heightJ=back*(.00071*sinew-.000157*wrist+.00029*(vein-.5)+.00037*veinG);
          }
        `:''}
      `:locks?`
        float strand=atan(jp.x,jp.z+.008)*.078+.48*jp.y+.0012*sin(87.*jp.y);
        float wisps=valueJ(vec2(strand*780.,jp.y*21.));
        diffuseColor.rgb*=.74+.23*grain+.25*wisps+.17*(pores-.5)*visibleJ;
      `:metal?`
        diffuseColor.rgb*=.81+.27*valueJ(vec2(st.x*93.,st.y*816.))+.11*broad;
        diffuseColor.rgb*=.8+.2*smoothstep(.06,.081,jp.y);
      `:chip?`
        float fibre=valueJ(jEye*vec2(8.8,107.));
        float edgeJ=smoothstep(.88,.965,jEye.y)+1.-smoothstep(.01,.095,jEye.y);
        float belly=.71+.15*cos(11.46*jEye.x+.6);
        diffuseColor.rgb*=belly*(.79+.31*fibre+.15*edgeJ);
        totalEmissiveRadiance+=diffuseColor.rgb*(.134+.095*edgeJ);
      `:`
        float thread=sin(st.x*2860.)*cos(st.y*3240.);
        float wear=.77+.18*broad+.14*grain+.124*pores;
        diffuseColor.rgb*=wear*(1.+.16*thread*visibleJ);
      `}
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+.19*(grain-.5)+.12*(pores-.5),.18,1.);
      ${hand?'roughnessFactor=mix(roughnessFactor,max(.792,roughnessFactor),pressure)-.24*nail;':''}
      ${metal?'roughnessFactor=max(.41,roughnessFactor);':''}
      ${mode==='plane'?'roughnessFactor=max(.61,roughnessFactor);':''}
      ${rail?'roughnessFactor=mix(.8,.465+.069*(grain-.5),polish);':''}
    `);
    if(stock){
     s.uniforms.stockJ=stock;
     s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',`
       vec2 layoutJ=${skin?'st*14.2':wood||rail?'vec2(jp.x+.11*jp.z,jp.z*.91+jp.y*.85)*1.69':'st*8.23'};
       vec3 stockB=texture2D(stockJ,layoutJ).rgb;
       float tooth=fibreY(stockB);
       diffuseColor.rgb*=${skin?'(.67+tooth*.91)*vec3(.97,1.,1.03)':wood||rail?
        'vec3(.33,.39,.42)+stockB*vec3(1.36,1.75,2.17)':'vec3(.33+.97*tooth)'};
       #include <roughnessmap_fragment>`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
         normal=reliefNormal(normal,-vViewPosition,tooth,${skin?'.00017':wood||rail?'.00166':'.00036'});
      `)
    }
    if(mode==='cloth'||mode==='skin')garmentShader(s,mode==='skin');
    if(hand)s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 puJ=dFdx(-vViewPosition),pvJ=dFdy(-vViewPosition);
      vec3 guJ=cross(pvJ,normal),gvJ=cross(normal,puJ);
      float areaJ=dot(puJ,guJ);
      vec3 slopeJ=(dFdx(heightJ)*guJ+dFdy(heightJ)*gvJ);
      normal=normalize(normal-sign(areaJ)*slopeJ/max(abs(areaJ),1.e-10));
    `).replace('#include <opaque_fragment>',`
      // Broad, matte metacarpals, with a narrower sheen on the nails.
      outgoingLight-=totalSpecular*(.56-.48*nail)*pressure;
      #include <opaque_fragment>
    `);
  };
  return m;
}
