import * as T from 'three';

// A reflection of the burning frontage and soft spill from a street
// lantern. Both are confined to this small group of materials, preserving
// the light array (and shader cache) of every other shot on the street.
// x arrival, y pressure, z firelight, w seconds
export type Response={value:T.Vector4};

// Project in posed world coordinates. If sampled in bind position, every
// skinned firefighter would receive the lamp response at the origin.
const warm=(branch:boolean)=>`
  vec3 nearLamp=${branch?'(outdoorPoint.x>0.?vec3(14.58,12.95,4.45):vec3(-22.17,2.88,-9.04))':'vec3(10.79,2.35,15.12)'}-outdoorPoint;
  vec3 frontGlow=${branch?'(outdoorPoint.x>0.?vec3(10.08,12.73,.61):vec3(-19.84,4.34,-14.79))':'vec3(7.34,3.08,7.92)'}-outdoorPoint;
  float lampPower=waterCue.z/(1.+.128*dot(nearLamp,nearLamp));
  float firePower=waterCue.z/(1.+.064*dot(frontGlow,frontGlow));
  directLight.visible=true;
  directLight.direction=mat3(viewMatrix)*normalize(nearLamp);
  directLight.color=vec3(7.9,4.55,1.74)*lampPower;
  RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
  directLight.direction=mat3(viewMatrix)*normalize(frontGlow);
  directLight.color=vec3(11.9,3.62,.96)*firePower;
  RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
`;

// A stable dissolve in metre coordinates. The two scissor passes use
// exactly the same threshold. No frame history or camera-space jitter.
export function lightCrew(m:T.MeshStandardMaterial,cue:Response,line=false,branch=false){
 const prev=m.onBeforeCompile;
 const key=m.customProgramCacheKey();
 m.customProgramCacheKey=()=>key+(branch?'_street_lance_2':line?'_street_line_1':'_street_crew_1');
 m.onBeforeCompile=(s,r)=>{
  prev.call(m,s,r);
  s.uniforms.waterCue=cue;
  const common='uniform vec4 waterCue; varying vec3 outdoorPoint;'+(line?'varying vec2 feed;':'');
  s.vertexShader=common+'\n'+s.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    ${line?`
      feed=uv;
      float metres=uv.y-8.*step(8.,uv.y);
      float impulse=sin(5.46*metres-6.2831853*waterCue.w)*smoothstep(0.,.15,metres);
      if(uv.x<.5)transformed+=normal*(.00195*waterCue.y*impulse);
    `:''}
  `).replace('#include <project_vertex>',`
    #include <project_vertex>
    vec4 pp=vec4(transformed,1.);
    #ifdef USE_INSTANCING
     pp=instanceMatrix*pp;
    #endif
    outdoorPoint=(modelMatrix*pp).xyz;
  `);
  s.fragmentShader=common+'\n'+s.fragmentShader
   .replace('#include <alphatest_fragment>',`
    #include <alphatest_fragment>
    float fade=waterCue.x;
    ${line?'if(feed.y>8.)fade=smoothstep(.591,1.,fade);':''}
    if(fade<.9999){
     vec3 noiseCell=floor(outdoorPoint*198.);
     vec3 g=fract(noiseCell*.1031);
     g+=dot(g,g.yzx+33.33);
     if(fract((g.x+g.y)*g.z)>=fade)discard;
    }
   `)
   .replace('#include <metalnessmap_fragment>',`
    #include <metalnessmap_fragment>
    // Broad fire reflections from the covered façade. Keep a burnished
    // silhouette even when three bright sources cross the brass at once.
    float polished=smoothstep(.84,.91,metalnessFactor);
    roughnessFactor+=.115*polished;
    diffuseColor.rgb*=mix(vec3(1.),vec3(.90,.84,.80),polished);
    ${line?`
      metalnessFactor=mix(.035,.81,feed.x);
      roughnessFactor=mix(.71-.21*waterCue.y,.31,feed.x);
      if(feed.x<.5){
       float twill=sin(feed.y*475.+outdoorPoint.x*80.+outdoorPoint.z*126.);
       diffuseColor.rgb*=.94+.043*twill;
      }
    `:''}
   `)
   .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n'+warm(branch));
 };
}
