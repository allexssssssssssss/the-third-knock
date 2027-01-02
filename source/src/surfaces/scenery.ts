import * as T from 'three';
import type {View} from '../contracts';
import {bindScan} from './scans';

// Linen flats, painted on the audience side. Using the existing wing
// geometry keeps the battens, rising sightlines and burned holes aligned.
// A side flat and the distant drop have different painted perspectives.
export class Moonlight{
 private wick={value:0};
 constructor(root:T.Group){
  for(const [kind,name] of [['wingLeaf','stage_right_wings_canvas'],['dropLake','stage_backdrop_moonlit']] as const){
   const mesh=root.getObjectByName(name) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
   const m=mesh.material,old=m.onBeforeCompile.bind(m),key=m.customProgramCacheKey();
   m.map=bindScan(m,kind).value;
   m.customProgramCacheKey=()=>key+'_painted_'+kind;
   m.onBeforeCompile=(s,r)=>{
    old(s,r);s.uniforms.paintedWick=this.wick;
    s.vertexShader='varying vec3 dropLocal;\n'+s.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     dropLocal=position;
    `);
    s.fragmentShader='uniform float paintedWick;varying vec3 dropLocal;\n'+s.fragmentShader.replace('#include <map_fragment>',`
     vec2 uvInk=vMapUv;
     ${kind==='wingLeaf'?`
     uvInk.x=1.-uvInk.x;
     // Each succession of wings is a different cut of the architecture.
     float layer=saturate((-dropLocal.z-3.2)/12.4);
     uvInk.x=.43+.55*uvInk.x-.39*layer;
     if(layer>.84)uvInk.x=.21*uvInk.x+.553;
     if(layer>.17&&layer<.46)uvInk.x=.29*uvInk.x+.142;
     uvInk.y=.039+.935*uvInk.y-.031*layer;
     if(dropLocal.y>9.7)uvInk.y=.81+.18*uvInk.y;
     `:''}
     vec3 paint=texture2D(map,clamp(uvInk,.001,.999)).rgb;
     if(cameraPosition.z<dropLocal.z)paint=mix(paint,vec3(.31,.202,.12),.91);
     ${kind==='wingLeaf'?`
       paint*=smoothstep(.0,.11,vMapUv.x)*.4+.6;
       paint*=mix(vec3(.94,.83,.77),vec3(.35,.435,.627),layer);
       paint*=.48+.36*smoothstep(0.,.39,vMapUv.y);
     `:''}
     float eyeLight=pow(1.-saturate(uvInk.y),2.);
     float blueHigh=1.-eyeLight;
     float lime=smoothstep(.13,.68,paint.r);
     float line=max(0.,sin(dropLocal.x*8.84+dropLocal.z*.42));
     vec3 pigment=paint*(1.-.17*line*line*line);
     diffuseColor.rgb*=pigment;
     vec3 foot=vec3(1.,.601,.264)*eyeLight;
     vec3 skydome=vec3(.456,.717,1.11)*blueHigh;
     totalEmissiveRadiance+=pigment*(foot+skydome)*paintedWick*${kind==='wingLeaf'?'1.39':'1.53'}*(.77+.26*lime);
    `).replace('#include <normal_fragment_begin>',`
     #include <normal_fragment_begin>
     ${kind==='wingLeaf'?'if(dropLocal.x>0.)normal=-normal;':''}
    `);
   }
  }
 }
 apply(v:View){
  const performance=v.era==='opera'||v.era==='repaired';
  this.wick.value=performance?.46:0;
 }
}
