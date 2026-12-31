import * as T from 'three';
import {inflateSync} from 'fflate';
import type {Quality} from '../contracts';
import type {Portal} from './survey';
import {gasTiles,gasFaces,gasData} from './pitField';

// Only the two mirrored pit flights share this bake. The rise, lamp
// height and reveal on the ascending and rear flights are different.
const size=512;
function decompress(){
 const binary=atob(gasData);
 const bytes=new Uint8Array(binary.length);
 for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i);
 const pixels=inflateSync(bytes);
 if(pixels.length!==size*size*2)throw Error('Truncated landing illumination');
 return pixels
}
let pixels:Uint8Array<ArrayBufferLike>|undefined;
export function gasField(q:Quality){
 const tile:number[]=[];
 let west=0,east=0;
 return {
  record(p:Portal){
   const id=p.key!=='pit'?0:p.x>0?gasFaces[q+'E'][east++]:gasFaces[q+'W'][west++];
   tile.push(id)
  },
  attach(geo:T.BufferGeometry){
   if(east!==gasFaces[q+'E'].length||west!==gasFaces[q+'W'].length)
    throw Error('Landing geometry changed. Rebuild tools/pitLight.');
   for(let axis=0;axis<3;axis++){
    const a=new Float32Array(tile.length*4);
    tile.forEach((id,i)=>{
     const record=gasTiles[id-1];
     if(!record)return;
     for(let j=0;j<4;j++)a[4*i+j]=record[4*axis+j];
    });
    geo.setAttribute('gasFace'+'XYZ'[axis],new T.InstancedBufferAttribute(a,4))
   }
   const texture=new T.DataTexture(pixels??=decompress(),size,size,T.RGFormat,T.UnsignedByteType);
   texture.name='pit_lamps_and_diffuse_return';
   texture.minFilter=texture.magFilter=T.LinearFilter;
   texture.generateMipmaps=false;texture.needsUpdate=true;
   return texture
  }
 }
}

// Sample the original unscaled box axes. Mirroring the whole entrance
// reverses both local X and the orientation of the two casement leaves.
export const gasVertex=`
 vec3 localP=position*vec3(stairData.z,1.,1.);
 vec3 localN=normal*vec3(stairData.z,1.,1.);
 bool gasX=abs(localN.x)>.5,gasY=abs(localN.y)>.5;
 vec4 tile=gasX?gasFaceX:gasY?gasFaceY:gasFaceZ;
 float address=dot(localN,vec3(1.))>0.?tile.x:tile.y;
 vec2 uvFace=(gasX?localP.zy:gasY?localP.xz:localP.xy)+.5;
 vec2 corner=vec2(mod(address,512.),floor(address/512.));
 stairUV=vec3((corner+vec2(.5)+uvFace*(tile.zw-1.))/512.,step(.5,address));
`;

// Fitted white balance of warm sconces against the existing cooler daylight.
// Decode two *linear* radiance fields. No baked soot, exposure, glass, people
// or gallery. Fire simulation still controls all lamp power and smoke.
export const gasFragment=`
 uniform sampler2D stairAtlas;
 vec3 gasIrradiance(vec2 uv){
   vec2 sampleRG=texture2D(stairAtlas,uv).rg;
   vec2 a=sampleRG*sampleRG;
   vec2 total=.66*a/max(vec2(.003),1.-a);
   vec3 diffuse=vec3(1.,.671,.369)*total.x+vec3(1.,.515,.265)*total.y;
   float energy=total.x+total.y;
   return vec3(.049,.041,.037)+1.12*diffuse/(.84+.274*energy);
 }
`;
