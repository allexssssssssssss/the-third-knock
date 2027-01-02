import * as T from 'three';
import {unzlibSync} from 'fflate';
import lamp from './lantern.generated';
import lyre from './lyre.generated';
import corbel from './corbel.generated';
import {bindScan} from './scans';

import applique from './applique.generated';
import swag from './swag.generated';
import allegory from './allegory.generated';
import labour from './labour.generated';
import finial from './finial.generated';
import pulley from './pulley.generated';
import aria from './aria.generated';
import spectator from './spectator.generated';
import companion from './companion.generated';
import spandrel from './spandrel.generated';
import shellArm from './shellArm.generated';
import capital from './capital.generated';
import smoulder from './smoulder.generated';
import lace from './lace.generated';
import cartouche from './cartouche.generated';
import ironConsole from './ironConsole.generated';
import veteran from './veteran.generated';
import recruit from './recruit.generated';
const archive={veteran,recruit,lace,cartouche,ironConsole,shellArm,capital,smoulder,spandrel,aria,spectator,companion,pulley,applique,swag,allegory,labour,finial,lantern:lamp,lyre,corbel};
type Form=keyof typeof archive;
export type Mount=readonly [number,number,number,number,number?,number?,number?];

// One tightly packed indexed copy is shared by every instance of this
// form within its room. The original glass tint lives in the base colour.
export function castGeometry(id:Form){
 const raw=unzlibSync(Uint8Array.from(atob(archive[id]),c=>c.charCodeAt(0)));
 const d=new DataView(raw.buffer,raw.byteOffset,raw.byteLength);
 const count=d.getUint32(0,true),n=count*3;
 const p=new Float32Array(n),norm=new Int8Array(n),uv=new Uint16Array(count*2);
 for(let i=0;i<count;i++){
  const k=i*14+4;
  for(let j=0;j<3;j++){
   p[i*3+j]=d.getInt16(k+2*j,true)/65500;
   norm[i*3+j]=d.getInt8(k+6+j)
  }
  uv[i*2]=d.getUint16(k+10,true);uv[i*2+1]=65535-d.getUint16(k+12,true)
 }
 const g=new T.BufferGeometry(),start=count*14+4;
 g.setAttribute('position',new T.BufferAttribute(p,3));
 g.setAttribute('normal',new T.BufferAttribute(norm,3,true));
 g.setAttribute('uv',new T.BufferAttribute(uv,2,true));
 g.setIndex(new T.BufferAttribute(new Uint16Array(raw.slice(start).buffer),1));
 g.computeBoundingSphere();return g
}

const poses:Record<Form,number>={veteran:-Math.PI*.5,recruit:-Math.PI*.5,lace:-Math.PI*.5,cartouche:-Math.PI*.5,ironConsole:-Math.PI*.5,shellArm:-Math.PI*.5,capital:-Math.PI*.5,smoulder:-Math.PI*.5,spandrel:-Math.PI*.5,aria:-Math.PI*.5,spectator:-Math.PI*.5,companion:-Math.PI*.5,pulley:-Math.PI*.5,applique:-Math.PI*.5,swag:-Math.PI*.5,allegory:-Math.PI*.5,labour:-Math.PI*.5,finial:-Math.PI*.5,lantern:-Math.PI*.5,lyre:-Math.PI*.5,corbel:-Math.PI*.5};
export class Casts{
 readonly node:T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
 private state={value:new T.Vector3(0,0,0)};
 constructor(readonly kind:Form,rows:ReadonlyArray<Mount>){
  const geometry=castGeometry(kind),lamp=kind==='lantern';
  const mat=new T.MeshStandardMaterial({roughness:lamp?.38:.42,metalness:lamp?.25:.51,side:T.FrontSide});
  mat.map=bindScan(mat,kind).value;
  mat.customProgramCacheKey=()=>kind+'_cast_80';
  mat.onBeforeCompile=s=>{
   s.uniforms.patina=this.state;
   s.vertexShader='varying vec3 localCast;\n'+s.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\nlocalCast=position;');
   s.fragmentShader='uniform vec3 patina; varying vec3 localCast;\n'+s.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    float loss=patina.y,fire=patina.z;
    vec3 baseCast=diffuseColor.rgb;
    float vCast=dot(baseCast,vec3(.28,.59,.13));
    float worn=mix(.13,.69,smoothstep(.09,.5,vCast))*loss;
    diffuseColor.rgb=mix(baseCast,vec3(vCast)*vec3(.31,.33,.39),loss*.91)*(1.-worn);
    ${lamp?`
     float white=clamp(1.-abs(baseCast.r-baseCast.b)*3.7,0.,1.);
     float reservoir=smoothstep(-.306,-.292,localCast.y)*(1.-smoothstep(.136,.175,localCast.y));
     float pane=smoothstep(.16,.39,vCast)*white*reservoir;
     totalEmissiveRadiance+=vec3(1.,.46,.121)*patina.x*(pane*(4.9+2.7*(1.-abs(localCast.y+.072)*4.))+.45*baseCast.r)
      +vec3(1.,.44,.19)*fire*.37*vCast;
    `:`
     vec3 nn=normalize(vNormal),eye=normalize(vViewPosition);
     float edge=pow(1.-max(.0,dot(nn,eye)),2.);
     float glint=pow(max(0.,dot(nn,normalize(eye+vec3(-.45,.74,.38)))),18.);
     totalEmissiveRadiance+=diffuseColor.rgb*(.16+patina.x*(.51+1.6*edge+4.*glint))
      +fire*vec3(1.,.221,.036)*baseCast.r*(.13+glint);
    `}
   `)
  };
  const node=this.node=new T.InstancedMesh(geometry,mat,rows.length);
  node.name='hot_cast_'+kind;node.receiveShadow=true;node.castShadow=true;
  node.userData={evidence:'invented',basis:'Interpretive ornament, modelled from an original study for this theatre'};
  const o=new T.Object3D();
  for(const [i,[x,y,z,size,yaw=0,pitch=0,roll=0]] of rows.entries()){
   o.position.set(x,y,z);o.rotation.set(pitch,poses[kind]+yaw,roll,'ZXY');
   o.scale.setScalar(size);o.updateMatrix();node.setMatrixAt(i,o.matrix)
  }
  node.computeBoundingSphere()
 }
 update(light:number,loss:number,fire:number){this.state.value.set(light,Math.min(1,Math.max(0,loss)),fire)}
 dispose(){const m=this.node;m.removeFromParent();m.dispose();m.geometry.dispose();m.material.dispose()}
}
