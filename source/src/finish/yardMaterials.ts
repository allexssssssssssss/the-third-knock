import * as T from 'three';
import {racks,pileCentre} from './racks';

/** Local registration follows the actual 48 oriented members in eras.ts.
 * A cut end exposes rings, a longitudinal face exposes a sawn grain. */
export function registerStock(geo:T.BufferGeometry){
 const positions=geo.getAttribute('position'),count=positions.count/(racks.length*12);
 if(!Number.isInteger(count)||count<8)throw Error('Invalid salvage stock geometry');
 const values=new Float32Array(4*positions.count);
 for(let i=0;i<positions.count;i++){
  const k=Math.floor(i/count),n=Math.floor(k/12),a=racks[n][2];
  const [cx,cy,cz]=pileCentre(n,k%12);
  const x=positions.getX(i)-cx,y=positions.getY(i)-cy,z=positions.getZ(i)-cz;
  const u=x*Math.cos(a)-z*Math.sin(a),v=z*Math.cos(a)+x*Math.sin(a);
  if(Math.abs(u)>.2201||Math.abs(y)>.1601||Math.abs(v)>1.9501)throw Error('Timber registration drift');
  values.set([u,y,v,k],i*4)
 }
 geo.setAttribute('yardMember',new T.BufferAttribute(values,4))
}
const hash=`
float yardRand(vec2 v){
 vec3 g=fract(vec3(v.xyx)*.1031);
 g+=dot(g,g.yzx+31.77);return fract((g.x+g.y)*g.z);
}
float yardNoise(vec2 v){
 vec2 u=floor(v),s=fract(v);s=s*s*(3.-2.*s);
 return mix(mix(yardRand(u),yardRand(u+vec2(1,0)),s.x),mix(yardRand(u+vec2(0,1)),yardRand(u+1.),s.x),s.y);
}
float yardAO(vec2 p,vec2 c,vec2 r){
 vec2 d=max(vec2(0.),abs(p-c)-r);
 return smoothstep(0.,.42,length(d));
}
`;
const grain=`
 vec3 q=vYard.xyz;
 float id=vYard.w;
 vec2 ring=q.xy+vec2(.063*sin(id*11.73),.053*cos(id*1.7));
 float rough=yardNoise(q.xy*19.+vec2(q.z,id));
 float rad=length(ring)+.0045*sin(5.*q.z+id)+.004*rough;
 float knot=yardNoise(vec2(rad*49.+id,q.z*1.7));
 float group=yardNoise(vec2(rad*144.+knot*.66,q.z*1.6+id));
 float bands=rad*208.+knot;
 float lines=.5+.5*cos(bands*6.283);
 float pores=yardNoise(vec2(rad*920.+.33*rough,q.z*37.+id));
 float bright=.74+.30*knot+.17*group;
 float endGrain=step(1.949,abs(q.z));
 float fine=1.-smoothstep(.35,1.05,fwidth(bands));
 vec3 wood=mix(vec3(.48,.225,.087),vec3(.89,.635,.32),.42*group+.43*cos(id*12.92)+.3);
 wood*=bright*(.8+.2*pores)*mix(.96,.87+.13*lines,fine);
 vec3 endColour=mix(vec3(.62,.375,.19),vec3(.98,.767,.44),.43*group+.29*rough+.24*cos(id*5.));
 endColour*=.89+.11*lines*fine;
 // Open checks emanate from the heart, never from the air around it.
 float check=abs((ring.y+.47*ring.x*sin(id+.8))+.005*rough);
 endColour*=1.-.56*smoothstep(.03,.13,abs(ring.x))*(1.-smoothstep(.00023,.0023,check));
 vec3 timber=mix(wood,endColour,endGrain);
 vec3 d=max(vec3(.22,.16,1.95)-abs(q),vec3(0.));
 float edge=max(min(d.z,d.x),min(d.y,max(d.x,d.z)));
 float chip=smoothstep(.002,.011,edge);
 timber*=mix(.6+.5*rough,1.,chip);
 float exposure=smoothstep(.25,3.,floor(mod(id,12.)/3.));
 timber*=.83+.17*exposure;
 diffuseColor.rgb*=timber;
`;
const ground=`
 vec2 p=vYard.xz;
 float stain=yardNoise(p*.53)+yardNoise(p*.17)*.7;
 vec2 cell=p*vec2(2.56,4.94);
 cell.x+=.5*mod(floor(cell.y),2.);
 float grey=yardRand(floor(cell));
 vec2 edge=min(fract(cell),1.-fract(cell));
 float joint=min(edge.x*1.84,edge.y);
 float mask=smoothstep(.008,.058,joint+.042*yardNoise(p*23.)-.02);
 float grain=yardNoise(p*24.);
 vec3 stone=mix(vec3(.179,.147,.119),vec3(.425,.358,.278),grey*.75+grain*.25);
 stone*=.68+.29*stain;
 stone*=.54+.46*mask;
 float spoil=smoothstep(.86,1.31,stain+grain*.26);
 stone=mix(stone,vec3(.32,.198,.101)*(.58+.69*grain),spoil*.82);
 float shadow=yardAO(p,vec2(-4.1,6.2),vec2(.75,1.94))*yardAO(p,vec2(-4.1,11.4),vec2(.75,1.94));
 shadow*=yardAO(p,vec2(1.6,12.2),vec2(1.94,.75))*yardAO(p,vec2(2.5,4.2),vec2(.75,1.94));
 stone*=.29+.71*shadow;
 float dist=length(cameraPosition.xz-p);
 diffuseColor.rgb*=mix(stone,vec3(.26,.217,.182),.85*smoothstep(15.,36.,dist));
`;
export function yardMaterial(kind:'stock'|'stone'){
 const stock=kind==='stock';
 const m=new T.MeshLambertMaterial({color:0xffffff});
 m.name='dismantled_'+kind;m.customProgramCacheKey=()=>m.name+'/1';
 m.onBeforeCompile=shader=>{
  const varying='varying vec4 vYard;\n';
  shader.vertexShader=(stock?'attribute vec4 yardMember;\n':'')+varying+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\nvYard='+(stock?'yardMember':'modelMatrix*vec4(position,1.)')+';');
  shader.fragmentShader=varying+hash+shader.fragmentShader.replace('#include <color_fragment>',
   '#include <color_fragment>\n{'+(stock?grain:ground)+'}\n')
 };
 return m
}
