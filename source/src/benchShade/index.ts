import {Matrix4,Mesh,MeshStandardMaterial,Vector3,type BufferGeometry,type Group} from 'three';
import type {Quality} from '../contracts';
import {castX,castZ,footprint} from './footprint';

type Shade={update(level?:Group):void;apply(enabled:boolean):void;dispose():void};
const live=new WeakMap<Mesh,{q:Quality;geometry:BufferGeometry;shade:Shade}>();

// The timber material is shared with the wings and rigging. Only the six
// vertices of the top rectangle match all three extents and face upward.
// Keep transformed coordinates in the vertex shader, not in every pixel.
const vertex=`
  vBenchShade=vec4(-2.0);
  vec3 benchCorner=abs(vec3(abs(position.x),position.y,abs(position.z))-vec3(0.96,0.86,0.36));
  if(normal.y>0.999 && all(lessThan(benchCorner,vec3(0.00001)))){
    vBenchShade=vec4((uCraftFromBoard*vec4(position,1.0)).xz,
                     (uLevelFromBoard*vec4(position,1.0)).xz);
  }`;
const fragment=`
  if(uShadeOn>0.5 && vBenchShade.x > -0.5){
    float transmission=1.0;
    if(uBenchVisibility.x>0.0)
      transmission-=texture2D(uCraftShade,vBenchShade.xy).r;
    if(uBenchVisibility.y>0.0)
      transmission*=1.0-uBenchVisibility.y*texture2D(uLevelShade,vBenchShade.zw,uBenchVisibility.z).r;
    outgoingLight*=transmission;
  }
`;

function toolsMap(g:BufferGeometry,scale:number,top:number){
  const map=footprint('bench tools contact',576*scale,224*scale,.0035/scale);
  map.bake(g,top);
  return map.texture;
}

export function createBenchShade(root:Group,quality:Quality):Shade {
  const bench=root.getObjectByName('backstage_bench');
  const body=bench?.getObjectByName('bench_body'),craft=bench?.getObjectByName('bench_craft');
  if(!(body instanceof Mesh) || !(craft instanceof Mesh) || !(body.material instanceof MeshStandardMaterial))
    return {update(){},apply(){},dispose(){}};
  const source=craft.geometry as BufferGeometry,mat=body.material as MeshStandardMaterial;
  const previous=live.get(body);
  if(previous?.q===quality && previous.geometry===source)return previous.shade;
  previous?.shade.dispose();

  const top=body.geometry.getAttribute('position').getY(0);
  const scale=quality==='high'?2:1;
  const tool=toolsMap(source,scale,top);
  const stock=footprint('bench level contact',224*scale,96*scale,.0025/scale);
  const craftUV=new Matrix4().makeScale(1/2.016,1,1/.784).setPosition(.5,0,.5);
  const levelUV=new Matrix4().makeScale(1/.56,1,1/.24);
  const fromCraft=new Matrix4(),fromLevel=new Matrix4(),visibility=new Vector3();
  const on={value:1},uniforms={
    uShadeOn:on,uCraftShade:{value:tool},uLevelShade:{value:stock.texture},
    uCraftFromBoard:{value:fromCraft},uLevelFromBoard:{value:fromLevel},
    uBenchVisibility:{value:visibility}
  };
  const old=mat.onBeforeCompile,key=mat.customProgramCacheKey,base=key.call(mat);
  const hook:typeof old=function(shader,renderer){
    old.call(mat,shader,renderer);
    const start='#include <begin_vertex>',end='#include <opaque_fragment>';
    if(!shader.vertexShader.includes(start)||!shader.fragmentShader.includes(end))return;
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=`uniform mat4 uCraftFromBoard,uLevelFromBoard;
varying vec4 vBenchShade;
`+shader.vertexShader.replace(start,start+vertex);
    shader.fragmentShader=`uniform sampler2D uCraftShade,uLevelShade;
uniform vec3 uBenchVisibility;
uniform float uShadeOn;
varying vec4 vBenchShade;
`+shader.fragmentShader.replace(end,fragment+end);
  };
  const program=()=>base+'/ttk/bench-shade-1';
  let stockGeometry:BufferGeometry|undefined;
  let dead=false;
  const shade:Shade={
    update(level){
      if(dead)return;
      // Tools and top are siblings. The removable level is a child of the
      // top. A37 moves the whole bench, so world transforms cancel out.
      fromCraft.copy(craft.matrix).invert().multiply(body.matrix).premultiply(craftUV);
      visibility.set(craft.visible&&craft.geometry===source?1:0,0,0);
      if(!level?.visible || level.parent!==body)return;
      const frame=level.getObjectByName('level_stock');
      if(!(frame instanceof Mesh)||!frame.visible)return;
      if(stockGeometry!==frame.geometry){
        stockGeometry=frame.geometry;
        stock.bake(frame.geometry,0);
      }
      const lift=Math.max(0,level.matrix.elements[13]-top);
      levelUV.setPosition(.5-castX*lift/.56,0,.5-castZ*lift/.24);
      fromLevel.multiplyMatrices(level.matrix,frame.matrix).invert().premultiply(levelUV);
      visibility.y=Math.max(0,1-lift/.105)/(1+72*lift);
      visibility.z=Math.min(3.8,Math.log2(1+lift*150));
    },
    apply(enabled){if(!dead)on.value=enabled?1:0},
    dispose(){
      if(dead)return;
      dead=true;on.value=0;
      live.delete(body);mat.removeEventListener('dispose',shade.dispose);
      if(mat.onBeforeCompile===hook)mat.onBeforeCompile=old;
      if(mat.customProgramCacheKey===program)mat.customProgramCacheKey=key;
      mat.needsUpdate=true;
      tool.dispose();stock.texture.dispose();stockGeometry=undefined;
    }
  };
  mat.onBeforeCompile=hook;
  mat.customProgramCacheKey=program;
  mat.addEventListener('dispose',shade.dispose);mat.needsUpdate=true;
  live.set(body,{q:quality,geometry:source,shade});
  shade.update();
  return shade;
}
