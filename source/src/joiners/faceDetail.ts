import type {Material,Vector3} from 'three';

// Each of the two existing eye materials covers just one actor's sockets.
// UV is tangent distance in mm. Keep gaze and closure in the two original
// uniforms, so that the fold, wet rim and iris agree even while scrubbing.
export function modelEyes(mat:Material,old:boolean){
  const {look,other}=mat.userData as {look:Vector3;other:Vector3};
  mat.onBeforeCompile=s=>{
    s.uniforms.jLook={value:look};s.uniforms.jOther={value:other};
    s.vertexShader='varying vec2 eyeUV;varying float sideX;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\neyeUV=uv;sideX=position.x;');
    s.fragmentShader='varying vec2 eyeUV;varying float sideX;uniform vec3 jLook,jOther;\n'+
     s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 gaze=sideX<0.?jLook:jOther;
      float outwards=sideX<0.?-eyeUV.x:eyeUV.x;
      float aperture=1.-gaze.x;
      float lidShape=max(0.,1.-pow(abs(outwards)/14.8,1.75));
      float medial=clamp(.5-outwards/30.,0.,1.);
      float bottom=(-3.65-.37*gaze.y)*lidShape;
      float top=bottom+lidShape*aperture*(_HEIGHT_+.98*medial);
      float du=top-eyeUV.y,dd=eyeUV.y-bottom;
      float widthJ=clamp(fwidth(eyeUV.y)*.47,.18,1.46);
      float exposed=smoothstep(-widthJ,widthJ,min(du,dd))*smoothstep(.0,.22,lidShape*aperture);
      vec2 offsetJ=eyeUV-vec2(gaze.z,-gaze.y);
      float irisR=length(offsetJ);
      float irisAA=clamp(fwidth(irisR)*.48,.19,1.18);
      vec3 iris=_IRIS_*(.61+.48*smoothstep(-4.2,2.6,-offsetJ.y));
      iris=mix(vec3(.009,.006,.005),iris,smoothstep(1.86-irisAA,2.12+irisAA,irisR));
      iris*=1.-.74*smoothstep(4.1-irisAA,5.38,irisR);
      vec3 sclera=mix(vec3(.38,.261,.213),vec3(.30,.115,.076),smoothstep(10.6,15.,abs(outwards)));
      vec3 globe=mix(iris,sclera,smoothstep(5.55-irisAA,5.55+irisAA,irisR));
      globe*=.43+.57*smoothstep(-.2,3.7,du);
      float fold=exp(-abs(du+_FOLD_)*.83)*lidShape;
      float lash=exp(-abs(du)*.89)*lidShape;
      float edge=exp(-abs(dd)*.82)*lidShape;
      diffuseColor.rgb*=1.-.28*fold-.67*lash-.13*edge;
      diffuseColor.rgb+=vec3(.049,.019,.013)*edge;
      diffuseColor.rgb=mix(diffuseColor.rgb,globe,exposed);
      // A single small, softened reflection of the workshop window.
      vec2 catchJ=offsetJ-vec2(-1.8,1.25);
      float gleam=exp(-dot(catchJ,catchJ)/(.73+.51*irisAA));
      totalEmissiveRadiance+=exposed*(vec3(.215,.191,.153)*gleam+vec3(.017,.013,.009)*edge);
    `.replace('_HEIGHT_',old?'6.9':'7.94').replace('_FOLD_',old?'5.3':'4.1')
     .replace('_IRIS_',old?'vec3(.104,.090,.066)':'vec3(.125,.052,.018)'))
    .replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(.74,.43,exposed);
    `);
  };
}
