import {ClampToEdgeWrapping,DataTexture,LinearFilter,NoColorSpace,RepeatWrapping,RGBFormat,UnsignedByteType} from 'three';
import {glassRadiance} from './glassSky.generated';

/** Three Y-up panoramas from the auditorium pass, bottom to top:
 * opera, rupture, morning. The caller owns the returned texture. */
export function createGlassSky():DataTexture{
 const bytes=atob(glassRadiance),rgb=new Uint8Array(bytes.length);
 for(let i=0;i<bytes.length;i++)rgb[i]=bytes.charCodeAt(i);
 const sky=new DataTexture(rgb,120,180,RGBFormat,UnsignedByteType);
 sky.name='glass_auditorium_radiance';
 sky.internalFormat='RGB8';
 sky.colorSpace=NoColorSpace;sky.flipY=false;sky.unpackAlignment=1;
 sky.wrapS=RepeatWrapping;sky.wrapT=ClampToEdgeWrapping;
 sky.magFilter=sky.minFilter=LinearFilter;sky.generateMipmaps=false;
 sky.needsUpdate=true;
 return sky
}

// Positive longitude goes from +Z to +X. Clamp the vertical coordinate
// inside the selected band to keep the poles isolated during filtering.
export const glassSkyGLSL=`
uniform sampler2D dropSky;
vec3 sampleGlassSky(vec3 normalizedWorldDirection, float phase){
 vec3 d=normalizedWorldDirection;
 float u=0.5;
 if(dot(d.xz,d.xz)>1e-14)u+=atan(d.x,d.z)*0.15915494309189535;
 float y=clamp(30.0+19.09859317102744*asin(clamp(d.y,-1.0,1.0)),0.5,59.5);
 vec3 code=texture2D(dropSky,vec2(u,(60.0*phase+y)/180.0)).rgb;
 return (exp2(11.0*code)-1.0)*(1.0/128.0);
}
`;
