import * as T from 'three';

// No additional lights or textures. Baked seam darkening is in the mesh.
// The warm edge is directional, in world space toward the house.
export function surface(mode:string){
  if(mode==='shade'){
    const m=new T.MeshBasicMaterial({transparent:true,depthWrite:false,vertexColors:true,
      color:0x160b0c,side:T.DoubleSide});
    m.forceSinglePass=true;
    m.onBeforeCompile=s=>{
      s.vertexShader='varying vec2 soleUV;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nsoleUV=uv*2.-1.;');
      s.fragmentShader='varying vec2 soleUV;\n'+s.fragmentShader.replace('#include <color_fragment>',
        'diffuseColor.a*=vColor.r*pow(max(0.,1.-dot(soleUV,soleUV)),2.);');
    };
    return m;
  }
  const face=mode.startsWith('face'),hide=mode==='folio';
  const m=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:hide?.54:.78});
  m.name='rehearsal.'+mode;
  if(face){m.userData.gaze=new T.Vector3();m.userData.pupils=new T.Vector4()}
  m.customProgramCacheKey=()=>m.name;
  m.onBeforeCompile=s=>{
    if(face){s.uniforms.gaze={value:m.userData.gaze};s.uniforms.pupils={value:m.userData.pupils}}
    s.vertexShader='varying vec3 clothP; varying vec2 pattern;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nclothP=position;pattern=uv;');
    s.fragmentShader=`
      varying vec3 clothP;
      varying vec2 pattern;
      uniform vec3 gaze;
      uniform vec4 pupils;
      float fleck(vec2 p){
        vec3 h=fract(p.xyx*vec3(.1031,.11369,.13787));
        h+=dot(h,h.yzx+19.19);
        return fract((h.x+h.y)*h.z);
      }
    `+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 st=clothP.xy+clothP.z*vec2(.57,.92);
      ${mode==='tailored'?`
        st=pattern*vec2(.385,.544);
        float hem=abs(pattern.x-.236);
        diffuseColor.rgb*=(.957+.049*cos(28.*pattern.x+5.*pattern.y))*(1.-.33*exp(-190.*hem));
      `:''}
      float pixel=max(.00004,length(fwidth(st)));
      float grit=fleck(floor(st*850.))-.5;
      float twill=sin(st.x*2270.)*cos(st.y*2210.+st.x*636.);
      diffuseColor.rgb*=1.+(.19*grit+.113*twill)*(1.-smoothstep(.0002,.0021,pixel));
      ${hide?`
        float scuff=smoothstep(.14,.161,abs(clothP.x))+smoothstep(.153,.18,abs(clothP.y));
        diffuseColor.rgb+=vec3(.097,.043,.017)*scuff*(.55+grit);
      `:''}
      ${face?`
        if(pattern.x>=2.&&pattern.x<=5.){
          float hairLine=sin(pattern.x*42.+sin(pattern.y*11.));
          diffuseColor.rgb*=.87+.14*hairLine+.07*sin(pattern.x*93.+pattern.y*8.);
        }
        if(pattern.x>10.){
          float dx=pattern.x-40.,dy=pattern.y;
          float f=max(0.,1.-pow(abs(dx)/14.9,1.8));
          vec2 fixation=clothP.x<0.?pupils.xy:pupils.zw;
          float low=f*(-3.25+fixation.y*.21);
          float lid=low+f*(7.63+fixation.y*.49)*(1.-gaze.x);
          float aa=clamp(fwidth(dy)*.5,.31,1.55);
          float iris=length(vec2(dx,dy)-fixation);
          vec3 pigment=mix(vec3(.008,.004,.005),vec3(.089,.045,.021),smoothstep(2.,3.,iris));
          vec3 eyeball=mix(pigment,vec3(.56,.465,.36),smoothstep(4.35-aa,4.76+aa,iris));
          float openEye=smoothstep(-aa,aa,min(lid-dy,dy-low))*smoothstep(.0,.22,(1.-gaze.x)*f);
          diffuseColor.rgb*=1.-.32*f*exp(-abs(dy-lid-2.7)*.83)-.71*exp(-abs(dy-lid)*.89)*f-.29*exp(-abs(dy-low))*f;
          diffuseColor.rgb=mix(diffuseColor.rgb,eyeball*(.54+.41*smoothstep(0.,3.,lid-dy)),openEye);
        }
      `:''}
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 houseDir=normalize(mat3(viewMatrix)*vec3(-.14,.63,1.));
      float border=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),2.2);
      totalEmissiveRadiance+=diffuseColor.rgb*.126+vec3(1.,.48,.17)*(.017+.32*border)*max(0.,dot(normal,houseDir));
    `);
  };
  return m;
}
