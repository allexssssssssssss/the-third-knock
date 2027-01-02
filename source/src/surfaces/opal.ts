import * as T from 'three';
import {glassSkyGLSL} from '../director/glassSky';

// Thin etched milk glass on the chandelier only. Gas emission follows the
// original light circuit. A switched off glass can still return a reflection
// of the burning stage. The mesh shares the wreck's actual instance matrices.
export class Opal {
 private mesh:T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
 private original:T.MeshStandardMaterial;
 private opal:T.MeshStandardMaterial;
 constructor(body:T.Object3D,light:T.Vector4,sky:T.DataTexture){
  const mesh=this.mesh=body.getObjectByName('lamp_gas_globes') as T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
  const source=this.original=mesh.material;
  const m=this.opal=source.clone();
  m.name='etched_burner_globes';
  m.customProgramCacheKey=()=>m.name;
  mesh.material=m;
  m.onBeforeCompile=s=>{
   s.uniforms.dropSky={value:sky};s.uniforms.glassPower={value:light};
   s.vertexShader='varying vec3 bowlPoint;\n'+s.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\n bowlPoint=position;');
   s.fragmentShader=glassSkyGLSL+'uniform vec4 glassPower;varying vec3 bowlPoint;\n'+
    s.fragmentShader.replace('#include <opaque_fragment>',`
     float belly=bowlPoint.y;
     float theta=atan(bowlPoint.z,bowlPoint.x);
     float lip=smoothstep(.078,.088,belly)+1.-smoothstep(-.083,-.069,belly);
     float bands=abs(abs(belly+.004)-.045);
     float acid=1.-smoothstep(.0011,.0031+fwidth(bands),bands);
     float petal=.5+.5*cos(theta*12.+1.42*sin(belly*58.));
     float frost=acid*.36+.13*petal+.03;
     vec3 eyeO=normalize(-vViewPosition);
     vec3 rayO=normalize(reflect(-eyeO,normal)*mat3(viewMatrix));
     float sideO=pow(1.-abs(dot(normal,eyeO)),2.33);
     vec3 memory=sampleGlassSky(rayO,0.)*glassPower.x+sampleGlassSky(rayO,1.)*glassPower.y+
       sampleGlassSky(rayO,2.)*glassPower.z;
     vec3 reflected=memory/(1.+.33*max(memory.r,max(memory.g,memory.b)));
     vec3 chalk=vec3(.91,.743,.552)*glassPower.x+vec3(.812,.508,.322)*glassPower.y+
       vec3(.44,.44,.47)*glassPower.z;
     float live=clamp(glassPower.w,.0,1.);
     vec3 wash=chalk*(.106+.205*sideO+.17*frost+.122*lip);
     vec3 glints=reflected*(.082+.51*sideO+.23*lip);
     float yolk=1.-smoothstep(.006,.079,abs(belly+.015));
     outgoingLight=outgoingLight*(.52+.16*yolk)+live*(glints+wash)+
       totalEmissiveRadiance*(.16+.36*yolk+.18*frost);
     #include <opaque_fragment>`);
  }
 }
 apply(){
  const m=this.opal,b=this.original;
  m.color.copy(b.color);m.emissive.copy(b.emissive);
  m.emissiveIntensity=b.emissiveIntensity;m.roughness=b.roughness
 }
 dispose(){this.mesh.material=this.original;this.opal.dispose()}
}
