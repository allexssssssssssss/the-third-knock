import * as T from 'three';
import type {LampWreck} from '../director/lampWreck';
import {createGlassSky,glassSkyGLSL} from '../director/glassSky';
import {Opal} from './opal';
import {bindScan,reliefGLSL} from './scans';
import {Casts,type Mount} from './casts';

const tau=Math.PI*2;
const point=(r:number,y:number,a:number)=>new T.Vector3(r*Math.sin(a),y,r*Math.cos(a));
type Span={a:T.Vector3,b:T.Vector3,length:number,dip:number,r:number,n:number};
type Ornament={mid:T.Vector3,top:T.Vector3,side:T.Vector3,size:number};

/** Chased palmettes, bead swags and collars, all clamped onto the existing
 * hoops. The folded brass and the free sections select the very same poses
 * as the large drops, on either side of the comparison and on a seek. */
export class LampTrim{
 private cast:Casts;
 private opal:Opal;
 private rows:Ornament[]=[];
 private spans:Span[]=[];
 private phase=-9;
 private sky=createGlassSky();
 private crest:T.MeshStandardMaterial;
 private old:T.MeshStandardMaterial;
 private frame:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
 private beads:T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
 private u=new T.Vector3();private v=new T.Vector3();private n=new T.Vector3();
 private a=new T.Vector3();private b=new T.Vector3();private direction=new T.Vector3();
 private m=new T.Matrix4();
 private world=new T.Object3D();
 private up=new T.Vector3(0,1,0);
 constructor(body:T.Object3D,high:boolean,private wreck:LampWreck,private light:T.Vector4){
  const shell=this.frame=body.getObjectByName('lamp_brass_frame') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
  this.opal=new Opal(body,this.light,this.sky);
  this.old=shell.material;
  const crest=this.crest=shell.material.clone();shell.material=crest;
  crest.name='imperial_lamp_rim';crest.roughness=.316;crest.metalness=.74;
  crest.color.set(0xa67743);
  this.reflect(crest,true);
  const mounts:Mount[]=[];
  for(const [count,r,h,w] of [[high?24:12,1.919,1.322,.385],[12,1.506,1.853,.239],[8,.75,.638,.228]]){
   for(let j=0;j<count;j++){
    const a=tau*(j+.5)/count;
    const mid=point(r,h,a),top=point(r,h+.06,a),side=point(r,h,a+.036);
    this.rows.push({mid,top,side,size:w});
    mounts.push([mid.x,mid.y,mid.z,w,a])
   }
  }
  const decor=this.cast=new Casts('shellArm',mounts);
  decor.node.name='lamp_chased_palmettes';decor.node.frustumCulled=false;
  decor.node.material.metalness=.52;decor.node.material.roughness=.41;
  decor.node.geometry.rotateY(-Math.PI/2);body.add(decor.node);
  const add=(a:T.Vector3,b:T.Vector3,dip:number,r:number,max:number)=>{
   const length=a.distanceTo(b);
   this.spans.push({a,b,dip,r,n:Math.min(max,Math.max(4,Math.ceil((length+dip*.5)/(r*1.96)))),length})
  };
  const upper=high?24:12;
  for(let j=0;j<upper;j++){
   const a=j*tau/upper,d=tau/upper;
   add(point(1.909,1.272,a),point(1.909,1.272,a+d),.147,.018,20);
   if(high||!(j%2)){
    add(point(.567,2.886,a),point(.997,2.361,a),.042,.0185,19);
    add(point(.992,2.363,a),point(1.461,1.82,a),.064,.018,22);
    add(point(1.458,1.822,a),point(1.874,1.408,a),.11,.0184,20);
    add(point(.726,.626,a),point(1.865,1.231,a),.124,.021,32);
   }
  }
  for(let j=0;j<12;j++){
   const a=j*tau/12;
   add(point(1.472,1.826,a),point(1.472,1.826,a+tau/12),.126,.016,25)
  }
  const stone=new T.MeshStandardMaterial({roughness:.17,metalness:.14,color:0xd5c4b3});
  this.reflect(stone,false);
  const quantity=this.spans.reduce((n,row)=>n+row.n,0);
  const bead=this.beads=new T.InstancedMesh(new T.OctahedronGeometry(1,0),stone,quantity);
  bead.name='lamp_crystal_bead_strands';bead.frustumCulled=false;
  bead.userData={evidence:'invented',basis:'interpretation of the chandelier trimmings'};
  body.add(bead);this.apply();
 }
 private reflect(material:T.MeshStandardMaterial,copper:boolean){
  const gilt=copper?bindScan(material,'ringGold'):null;
  material.customProgramCacheKey=()=>copper?'frame_speculum':'bead_speculum';
  material.onBeforeCompile=s=>{
   s.uniforms.dropSky={value:this.sky};s.uniforms.plating={value:this.light};
   if(gilt){
    s.uniforms.laurelGilt=gilt;
    // The coordinates belong to the original brass. Keep the decoration
    // attached as the separated sectors fold against the stalls.
    s.vertexShader='attribute vec3 lampRest;varying vec3 localBand;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n localBand=lampRest;');
    s.fragmentShader='varying vec3 localBand;uniform sampler2D laurelGilt;\n'+reliefGLSL+s.fragmentShader
     .replace('#include <color_fragment>',`
      #include <color_fragment>
      float hoopRadius=length(localBand.xz);
      float inRim=step(1.793,hoopRadius)*step(hoopRadius,1.986)*
        smoothstep(1.197,1.23,localBand.y)*(1.-smoothstep(1.415,1.436,localBand.y));
      float bandAngle=atan(localBand.x,localBand.z+.000001)*.159154943;
      vec2 bandUV=vec2(18.*bandAngle,.5+5.14*(localBand.y-1.32));
      vec3 engraving=texture2D(laurelGilt,bandUV).rgb;
      float chased=smoothstep(.034,.498,engraving.r);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.049,.023,.011)+engraving*.817,inRim);
     `)
     .replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      normal=reliefNormal(normal,-vViewPosition,chased*inRim,.0034);
      roughnessFactor=mix(roughnessFactor,.56-.27*chased,inRim);
     `)
   }
   s.fragmentShader=glassSkyGLSL+'uniform vec4 plating;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 eye1=normalize(-vViewPosition);
    vec3 bounce1=normalize(reflect(-eye1,normal)*mat3(viewMatrix));
    vec3 scene1=sampleGlassSky(bounce1,0.)*plating.x+sampleGlassSky(bounce1,1.)*plating.y+sampleGlassSky(bounce1,2.)*plating.z;
    float viewRim=pow(1.-abs(dot(normal,eye1)),2.4);
    float lensEnergy=max(scene1.r,max(scene1.g,scene1.b));
    vec3 spec1=scene1/(1.+.32*lensEnergy);
    ${copper?`
     vec3 metal=mix(vec3(.709,.407,.19),vec3(.41,.369,.32),.85*plating.z);
     float chaseLight=mix(1.,.35+.97*chased,inRim);
     vec3 polished=outgoingLight*(.56-.33*plating.z);
     polished=polished/(1.+.183*max(polished.r,max(polished.g,polished.b)));
     polished+=spec1*metal*(.25+.56*viewRim)*chaseLight;
     polished+=metal*(.034+.024*plating.x+.068*viewRim)*chaseLight;
     outgoingLight=polished+inRim*(.032+.28*plating.x+.224*plating.y)*engraving;
    `:`
     float glassEdge=.38+.62*viewRim;
     vec3 spark=vec3(.48,.453,.423)*min(1.,8.*lensEnergy);
     outgoingLight=outgoingLight*.088+glassEdge*(spec1*2.42+spark*.471)*(.368+.62*plating.w);
    `}
    #include <opaque_fragment>
   `);
  }
 }
 apply(){
  const {x,y,z}=this.light;
  this.opal.apply();
  this.cast.update(.194*x+.061*y+.058*z,.76*z+.14*y,.31*y);
  if(this.phase===this.wreck.strikePhase)return;
  this.phase=this.wreck.strikePhase;
  const d=this.cast.node;
  for(let j=0;j<this.rows.length;j++){
   const {mid,side,top,size}=this.rows[j];
   this.wreck.fixture(mid,this.a);
   this.wreck.fixture(side,this.u,mid).sub(this.a).normalize();
   this.wreck.fixture(top,this.v,mid).sub(this.a).normalize();
   this.n.crossVectors(this.u,this.v).normalize();
   this.u.crossVectors(this.v,this.n);
   this.m.makeBasis(this.u,this.v,this.n).scale(this.b.set(size,size,size)).setPosition(this.a);
   d.setMatrixAt(j,this.m)
  }
  d.instanceMatrix.needsUpdate=true;
  let idx=0;
  for(const span of this.spans){
   this.wreck.fixture(span.a,this.a);this.wreck.fixture(span.b,this.b);
   const dist=this.a.distanceTo(this.b),taut=Math.min(1,span.length/Math.max(.01,dist));
   const dip=Math.min(span.dip*taut+.22*Math.max(0.,span.length-dist),Math.max(0.,(this.a.y+this.b.y)*.5-.05));
   const half=.51*(dist+.5*dip)/span.n;
   const o=this.world;
   for(let j=0;j<span.n;j++){
    const t=(j+.5)/span.n,k=4*t*(1.-t);
    o.position.lerpVectors(this.a,this.b,t);o.position.y-=k*dip;
    this.direction.subVectors(this.b,this.a);this.direction.y+=4*(2*t-1)*dip;
    o.quaternion.setFromUnitVectors(this.up,this.direction.normalize());
    o.rotateY((j%3)*1.21+t);
    o.scale.set(span.r,half*1.136,span.r);o.updateMatrix();this.beads.setMatrixAt(idx++,o.matrix)
   }
  }
  this.beads.instanceMatrix.needsUpdate=true
 }
 dispose(){
  this.opal.dispose();this.frame.material=this.old;this.crest.dispose();
  this.cast.dispose();this.beads.removeFromParent();this.beads.geometry.dispose();
  this.beads.material.dispose();this.beads.dispose();this.sky.dispose()
 }
}
