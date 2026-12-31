import * as T from 'three';
// Local coordinates survive moving the parent into the director's scene.
// All grain, veins, joints and pools of contact shade are generated in place.
export function surface(mode:string){
  const metal=mode==='gold',wood=mode==='wood',step=mode==='steps',floor=mode==='tile';
  const m=new T.MeshStandardMaterial({
    vertexColors:true,side:T.DoubleSide,roughness:metal?.31:wood?.34:floor?.46:.77,
    metalness:metal?.47:.025
  });
  if(mode==='lamp'){m.emissive.set(0xffbb66);m.emissiveIntensity=3.75}
  if(mode==='sky'){m.emissive.set(0x96b6d4);m.emissiveIntensity=.61}
  m.name='stair_'+mode;
  m.customProgramCacheKey=()=>m.name;
  m.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 vRoom;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vRoom=position;
      #ifdef USE_INSTANCING
        vRoom=(instanceMatrix*vec4(position,1.)).xyz;
      #endif
    `);
    s.fragmentShader=`
      varying vec3 vRoom;
      float speck(vec2 p){
        vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);
      }
      float grain(vec2 p){
        vec2 a=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(speck(a),speck(a+vec2(1,0)),f.x),
                   mix(speck(a+vec2(0,1)),speck(a+1.),f.x),f.y);
      }
      float band(float d,float w){float fw=max(.0003,fwidth(d));return 1.-smoothstep(w-fw,w+fw,abs(d));}
    `+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=vRoom;float X=abs(p.x);
      vec2 uvS=p.xz+vec2(.49,.86)*p.y;
      float grit=grain(uvS*7.4),fine=grain(uvS*117.);
      float marble=grain(uvS*1.6+grit*.34);
      float foot=exp(-pow(abs(X-1.62+.08*sin(4.*p.z))*1.54,2.));
      float ramp=3.2+sign(p.x)*3.2*clamp((p.z+2.85)/5.7,0.,1.);
      float corner=min(3.05-X,5.35-abs(p.z));
      float depth=abs(p.y-ramp);
      float shade=1.-.24*exp(-13.*abs(corner))-.19*exp(-8.*depth);
      shade-=.17*exp(-6.*abs(11.97-p.y));
      float seam=abs(fract((p.z*sign(p.x)+2.85)/.285+.5)-.5);
      float bed=abs(fract(p.y/.16+.5)-.5);
      if(abs(p.z)<2.85&&depth<.19&&X>.30&&X<3.02)
        shade*=1.-.34*(1.-smoothstep(.29,.5,bed))*(1.-smoothstep(.025,.09,seam))*(.99-.77*bed);
      shade*=1.-.24*exp(-12.*abs(p.y-ramp-1.31))*exp(-8.*abs(X-3.0));
      float vein=abs(sin(uvS.x*7.-uvS.y*13.+5.*marble+.92*grit));
      float patina=grain(vec2(uvS.x*9.,uvS.y*.69));
      diffuseColor.rgb*=.84+.12*marble+.1*grit+.073*fine;
      ${step?`
        float f=fract((p.z*sign(p.x)+2.85)/.285+.5);
        float seat=.97-.42*smoothstep(.61,.98,f);
        vec2 peg=vec2(X-.43,mod(p.z+.285,.57)-.285);
        shade-=.31*exp(-126.*dot(peg,peg));
        float onTop=step(.115,fract(p.y/.16+.125));
        float track=foot*onTop;
        diffuseColor.rgb*=vec3(.92,.92,.90)+vec3(.211,.183,.142)*track;
        diffuseColor.rgb*=seat*(1.-.24*exp(-11.*abs(X-.43)));
      `:''}
      ${floor?`
        vec2 u=(p.xz+vec2(.34,.014))/.51;
        vec2 a=abs(fract(u)-.5);
        float joint=band(.5-max(a.x,a.y),.0028);
        float cabochon=smoothstep(.816,.832,a.x+a.y);
        diffuseColor.rgb*=mix(vec3(.92+.15*speck(floor(u))),vec3(.12,.17,.17),cabochon)*(1.-.32*joint);
        float edge=min(corner,p.z< -2.85?5.35+p.z:X-.32);
        diffuseColor.rgb*=1.-.77*band(edge-.184,.045)-.63*band(edge-.28,.012);
        float pool=length((p.xz-vec2(-2.59,4.84))*vec2(1.2,1.));
        shade-=.64*exp(-9.*pool*pool);
        vec2 post=vec2(X-.43,p.z-2.85);
        shade-=.52*exp(-27.*dot(post,post));
        if(p.y<.01&&p.x>0.){
          vec2 pillar=vec2(min(abs(X-.58),abs(X-2.78)),p.z-3.45);
          shade*=.59-.44*exp(-7.*dot(pillar,pillar));
        }
        if(p.z< -2.85){
          shade-=.36*exp(-19.*abs(length(vec2(X,p.z+2.85))-.43));
        }
      `:''}
      ${wood?`
        float lines=sin(uvS.x*250.+patina*18.+fine*.6+12.*marble);
        diffuseColor.rgb*=.86+.27*patina+.096*lines;
      `:metal?`
        diffuseColor.rgb*=.8+.28*patina+.13*fine;
      `:`
        diffuseColor.rgb*=1.-.112*band(vein,.057);
      `}
      diffuseColor.rgb*=max(.22,shade);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      ${step?'roughnessFactor-=.45*foot;':wood?'roughnessFactor+=.15*patina-.22*grit;':metal?'roughnessFactor+=.21*grit-.14;':''}
    `);
  };
  return m;
}
