import * as T from 'three';
import type {Quality} from '../contracts';

export type Casting='grip'|'key'|'inlay'|'walnut'|'pitSill';

/** A single static batch. Use the surveyed centre line of each brass
 * grip and its actual end sockets, not the square section used for
 * transporting light. Profile rings stack along local +Y. */
export function castTrim(source:T.InstancedMesh,kinds:ReadonlyMap<number,Casting>,q:Quality,state:T.Vector4):T.Mesh{
 const pos:number[]=[],norm:number[]=[],rgb:number[]=[],grip:number[]=[],tri:number[]=[];
 const p=new T.Vector3(),n=new T.Vector3(),m=new T.Matrix4(),rot=new T.Matrix3(),colour=new T.Color();
 const dims=new T.Vector3();
 const profile=[
  [0,-.5],[.49,-.5],[.49,-.492],[.449,-.49],[.455,-.486],[.49,-.484],
  [.49,.484],[.455,.486],[.449,.49],[.49,.492],[.49,.5],[0,.5]
 ].map(([x,y])=>new T.Vector2(x,y));
 const tube=new T.LatheGeometry(q==='high'?profile:[profile[0],profile[1],profile.at(-2)!,profile.at(-1)!],q==='high'?14:9);
 for(let i=0;i<source.count;i++){
  const kind=kinds.get(i);
  const piece=kind==='grip'?tube:source.geometry;
  const at=pos.length/3;
  const location=piece.getAttribute('position'),normal=piece.getAttribute('normal');
  source.getMatrixAt(i,m);source.getColorAt(i,colour);
  dims.setFromMatrixScale(m);rot.getNormalMatrix(m);
  for(let j=0;j<location.count;j++){
   p.fromBufferAttribute(location,j);
   const axial=(p.y+.5)*dims.y;
   n.fromBufferAttribute(normal,j);
   if(kind==='key'){
    // A taper on the house face. Its shoulder terminates in the rebate.
    p.x*=.857+.286*p.y;
    p.y=.128+.744*p.y;
    p.z=-.5+(p.z+.5)*.5588;
    n.y-=.14*Math.abs(n.x);
   }
   p.applyMatrix4(m);n.applyMatrix3(rot).normalize();
   pos.push(p.x,p.y,p.z);norm.push(n.x,n.y,n.z);
   rgb.push(colour.r,colour.g,colour.b);
   grip.push(kind==='grip'?Math.min(axial,dims.y-axial):kind==='inlay'?-3:kind==='walnut'?-2:kind==='pitSill'?-1.25:-1)
  }
  const indices=piece.getIndex()!;
  for(let j=0;j<indices.count;j+=3){
   const a=indices.getX(j),b=indices.getX(j+1),c=indices.getX(j+2);
   // A lathe's polar row repeats the centre for every spoke. Drop
   // the zero-area half of each cap quad instead of rasterising it.
   if(kind==='grip'){
    const centre=(k:number)=>location.getX(k)===0&&location.getZ(k)===0;
    if(+centre(a)+ +centre(b)+ +centre(c)>1)continue
   }
   tri.push(a+at,b+at,c+at)
  }
 }
 tube.dispose();source.dispose();source.geometry.dispose();
 const geo=new T.BufferGeometry();
 geo.setIndex(tri);
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 geo.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
 geo.setAttribute('gripStation',new T.Float32BufferAttribute(grip,1));
 geo.computeBoundingSphere();
 const mat=source.material as T.MeshStandardMaterial;
 mat.vertexColors=true;
 mat.customProgramCacheKey=()=>'/ttk/cast-trim/2';
 mat.onBeforeCompile=s=>{
  s.uniforms.gripLight={value:state};
  s.vertexShader='attribute float gripStation;varying float nearSocket;\n'+s.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\nnearSocket=gripStation;');
  s.fragmentShader='uniform vec4 gripLight;varying float nearSocket;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
   if(nearSocket< -1.5){
    vec3 wn=inverseTransformDirection(normal,viewMatrix);
    float up=clamp(.67+.44*wn.y,.2,1.);
    float edge=1.-max(0.,dot(normalize(vViewPosition),normal));
    vec3 sun=mix(vec3(1.,.85,.74),vec3(.65,.75,.9),gripLight.y);
    float power=up*(.43+.91*gripLight.z+.48*gripLight.y)*(1.-.84*gripLight.x)*gripLight.w;
    vec3 wood=vec3(.138,.037,.016);
    vec3 gilt=vec3(.414,.205,.067)*(.54+.32*edge+.47*up);
    outgoingLight=(nearSocket< -2.5?gilt:wood)*sun*power+.08*outgoingLight;
   }
   if(nearSocket>=0.){
    vec3 eye=normalize(vViewPosition);
    vec3 worldN=inverseTransformDirection(normal,viewMatrix);
    vec3 ray=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
    float patina=gripLight.x,live=gripLight.z;
    float polish=smoothstep(-.33,.86,worldN.y);
    float fresnel=pow(1.-max(0.,dot(eye,normal)),3.);
    float pool=.33+.67*exp(-3.1*nearSocket);
    float beam=exp(-21.*abs(ray.y-.38+.06*pool))+.17*exp(-8.*abs(ray.y+.22));
    float rim=exp(-50.*abs(ray.y-.82));
    float band=1.-smoothstep(.0008,.0028+fwidth(nearSocket),abs(nearSocket-.024));
    vec3 bronze=vec3(.311,.136,.049)*(.23+.79*polish+.14*fresnel);
    vec3 glint=mix(vec3(.87,.91,.98),vec3(1.,.657,.237),live);
    vec3 metal=bronze+glint*(.028+.57*beam+.39*rim)*(.26+live*.94)*(.54+.57*pool);
    metal*=1.-.32*band;
    metal*=1.-.68*patina;
    outgoingLight=mix(outgoingLight,metal*gripLight.w,.94);
   }
   #include <opaque_fragment>
  `);
 };
 const mesh=new T.Mesh(geo,mat);
 mesh.name=source.name;mesh.castShadow=mesh.receiveShadow=true;
 return mesh
}

/** One opaque batch. Only the three small lights per door have a luminous core. */
export function passageGlass(q:Quality,state:T.Vector4){
 const mat=new T.MeshBasicMaterial();
 mat.customProgramCacheKey=()=>'/ttk/landing-joinery/'+q;
 mat.onBeforeCompile=s=>{
  s.uniforms.lanternState={value:state};
  s.vertexShader='varying vec4 pane;\n'+s.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\npane=vec4(position,length(instanceMatrix[0].xyz));');
  s.fragmentShader='uniform vec4 lanternState;varying vec4 pane;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
   if(pane.w>1.){
    // Metres across the oak board, with raised bolection and inset fillet.
    vec2 v=vec2(pane.x*pane.w,pane.y*.408);
    float edge=min((pane.w*.5-.121)-abs(v.x),.105-abs(v.y));
    float px=clamp(fwidth(edge),.0005,.018);
    float t=v.y+.005*sin(v.x*5.+v.y*19.)+.002*sin(v.x*10.-11.*v.y);
    float grain=.067*sin(t*338.)+.045*sin(147.*t+3.*sin(v.x*12.))+.039*sin(t*73.);
    float day=lanternState.y,light=lanternState.z;
    float warm=.7+.24*smoothstep(-.133,.104,-v.y)+.25*pow(abs(v.x)*1.21,2.);
    float mid=smoothstep(.019-px,.028+px,edge);
    float hollow=1.-smoothstep(.002,.009+px,abs(edge-.009));
    float bevel=1.-smoothstep(.005,.017+px,abs(edge-.018));
    float gild=1.-smoothstep(.002,.004+px,abs(edge-.033));
    float gloss=.19+.73*smoothstep(-.016,.034,v.y);
    vec3 wood=mix(vec3(.094,.027,.013),vec3(.107,.033,.016),mid);
    wood*=1.+grain-.62*hollow+bevel*mix(-.44,.97,gloss);
    vec3 leaf=vec3(.272,.098,.032)*(.24+.72*gloss);
    wood=mix(wood,leaf,gild*.48);
    // A shallow ogee casts one edge into shade. The opposite rake
    // receives the light washing up from the carpet.
    float rim=1.-smoothstep(.001,.004+px,abs(edge-.022));
    wood*=.85+rim*(.21+.54*gloss)-.28*exp(-55.*max(0.,edge));
    wood*=1.-.28*smoothstep(.048,.144,v.y);
    wood*=.95+.064*cos(7.3*v.x+2.*v.y);
    if(pane.y<-.499)wood=vec3(.067,.025,.014)*(.61+.28*pane.z);
    vec3 air=vec3(.3,.32,.35)+day*vec3(.53,.73,.94)+light*warm*vec3(1.45,1.14,.77);
    outgoingLight=wood*air*(1.-.82*lanternState.x)*lanternState.w;
   }else{
    float dx=min(abs(pane.x),abs(pane.z));
    float bottom=smoothstep(-.5,-.36,pane.y),top=1.-smoothstep(.30,.50,pane.y);
    float wick=exp(-14.*dx*dx-4.*(pane.y+.06)*(pane.y+.06));
    vec3 sleeve=mix(vec3(.65,.487,.32),vec3(.914,.86,.755),bottom*top);
    outgoingLight=outgoingLight*sleeve+vec3(.84,.62,.348)*wick*lanternState.z;
   }
   #include <opaque_fragment>
  `)
 };
 return mat
}
