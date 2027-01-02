import type {MeshPhysicalMaterial} from 'three';
import {bindScan,reliefGLSL} from './scans';

// Two sets of coordinates are deliberate. The historic gold orphrey
// stops at the hem. The velvet pile continues all the way to the batten.
export function wovenVelvet(material:MeshPhysicalMaterial){
 const repeat=bindScan(material,'couched');
 material.customProgramCacheKey=()=> 'velvet_facing_80';
 material.onBeforeCompile=s=>{
  s.uniforms.repeatPile=repeat;
  s.vertexShader='attribute vec2 warp;varying vec3 jacquard;\n'+s.vertexShader.replace(
   '#include <begin_vertex>','#include <begin_vertex>\njacquard=vec3(warp,position.y);');
  s.fragmentShader='varying vec3 jacquard;uniform sampler2D repeatPile;\n'+reliefGLSL+s.fragmentShader
   .replace('#include <color_fragment>',`
    #include <color_fragment>
    vec3 velvet=texture2D(repeatPile,jacquard.xy).rgb;
    float goldThread=smoothstep(.036,.29,diffuseColor.g);
    float reliefPile=velvet.r+.16*velvet.g;
    float weft=smoothstep(.036,.198,reliefPile);
    float pile=.556+.594*weft;
    // Gathered fabric sits in shade behind the borders. The lamp at
    // the apron picks up the relief of the scallop and bullion threads.
    float overhang=1.-.318*smoothstep(5.82,9.87,jacquard.z);
    vec3 cutVelvet=vec3(pile*.9,pile*.73,pile*.72)*overhang;
    diffuseColor.rgb*=mix(cutVelvet,vec3(1.18,1.13,1.08),goldThread);
   `)
   .replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    normal=reliefNormal(normal,-vViewPosition,reliefPile+.187*goldThread,.0042);
    float rake=pow(1.-abs(dot(normalize(vViewPosition),normal)),2.);
    diffuseColor.rgb+=rake*vec3(.084,.023,.023)*(.27+weft)*min(1.,diffuseColor.r*6.6);
    roughnessFactor=mix(.88-.151*weft,.418,goldThread);
    metalnessFactor=.458*goldThread;
   `);
 }
}
