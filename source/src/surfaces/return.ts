import * as T from 'three';

/**
 * A small, real second view for wax and rainwater. Reproject the reflected
 * camera through the original floor hit. This is computed per side at the
 * current tick, so the comparison and seeking never borrow a previous view.
 * No copy of the scene, screen-space history, render loop or disposal hooks.
 */
export class FloorReturn{
 private target?:T.WebGLRenderTarget;
 private view=new T.PerspectiveCamera();
 private plane=new T.Plane();
 private clip=new T.Vector4();
 private counter=new T.Vector4();
 private v=new T.Vector3();
 private world=new T.Vector3();
 private image={value:null as T.Texture|null};
 private xform={value:new T.Matrix4()};
 private strength={value:0};
 private receivers:T.Mesh[]=[];
 private muted:T.Mesh[]=[];
 constructor(root:T.Object3D,private readonly level:number){
  const street=level>.1;
  const installed=new Set<T.Material>();
  root.traverse(o=>{
   if(!(o instanceof T.Mesh)||!['curb_and_forecourt','paves','pavement'].includes(o.name))return;
   this.receivers.push(o);
   const m=o.material as T.MeshStandardMaterial;
   if(installed.has(m))return;
   installed.add(m);
   const previous=m.onBeforeCompile,key=m.customProgramCacheKey();
   const isRoad=o.name==='paves';
   m.customProgramCacheKey=()=>key+'_waxed_'+level;
   m.onBeforeCompile=(shader,r)=>{
    previous.call(m,shader,r);
    Object.assign(shader.uniforms,{returnEye:this.xform,returnImage:this.image,returnGain:this.strength});
    shader.fragmentShader=`uniform mat4 returnEye;uniform sampler2D returnImage;uniform float returnGain;
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
     if(returnGain>.001){
      vec3 hit=${street?'street':'panel'};
      vec4 uvR=returnEye*vec4(hit,1.);
      vec2 uvM=uvR.xy/(max(uvR.w,.0001)*2.)+.5;
      vec3 wn=inverseTransformDirection(normal,viewMatrix);
      float edgeR=min(min(uvM.x,uvM.y),min(1.-uvM.x,1.-uvM.y));
      float litR=returnGain*smoothstep(.0,.047,edgeR)*step(.0001,uvR.w)*smoothstep(.59,.94,wn.y);
      float glancing=1.-clamp(dot(wn,normalize(cameraPosition-hit)),0.,1.);
      float ripple=${street?'(.15+.75*wet)':'(.23+.56*grainA(panel.xz*1.6)+.18*n)'};
      vec2 wobble=wn.xz*vec2(.027,.051)+vec2(0.,.008)*(ripple-.53);
      float rough=${street?'2.7-1.63*wet':'2.14+.54*n-1.25*wetOak'};
      vec3 returned=textureLod(returnImage,clamp(uvM+wobble,vec2(.002),vec2(.998)),rough).rgb;
      returned=min(returned,vec3(5.3));
      float fresnel=.043+.57*pow(glancing,3.1);
      float weight=litR*fresnel*${street?(isRoad?'(.66+.4*wet)':'(.29+1.13*wet)*skyFac'):'(.59+.74*wetOak)*ao'};
      outgoingLight=mix(outgoingLight,returned,clamp(weight,0.,.67));
     }
     #include <opaque_fragment>`)
   };
  })
 }
 reflect(r:T.WebGLRenderer,scene:T.Scene,eye:T.PerspectiveCamera){
  this.strength.value=0;
  const y=this.level;
  if(!this.receivers.length||eye.position.y<=y+.09||eye.position.y>5.45)return;
  const back=r.getRenderTarget();
  if(!back)return;
  const target=this.target??=new T.WebGLRenderTarget(4,4,{
   minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,generateMipmaps:true,
   type:back.texture.type,depthBuffer:true,stencilBuffer:false
  });
  const scale=Math.min(.5,768/Math.max(back.width,back.height));
  target.setSize(Math.max(4,Math.round(back.width*scale)),Math.max(4,Math.round(back.height*scale)));
  const view=this.view;
  view.near=eye.near;view.far=eye.far;view.position.copy(eye.position);view.position.y=2*y-eye.position.y;
  eye.getWorldDirection(this.v);this.v.y*=-1;
  view.up.set(0,1,0).transformDirection(eye.matrixWorld);view.up.y*=-1;
  view.lookAt(this.v.add(view.position));view.updateMatrixWorld(true);
  view.projectionMatrix.copy(eye.projectionMatrix);
  const p=view.projectionMatrix.elements;p[8]*=-1;
  this.xform.value.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse);
  this.plane.set(this.world.set(0,1,0),-y-.008).applyMatrix4(view.matrixWorldInverse);
  const n=this.plane.normal,cut=this.clip.set(n.x,n.y,n.z,this.plane.constant);
  const q=this.counter.set((Math.sign(cut.x)+p[8])/p[0],(Math.sign(cut.y)+p[9])/p[5],-1,(1+p[10])/p[14]);
  const denom=cut.dot(q);
  if(denom<.001)return;
  cut.multiplyScalar(2/denom);
  p[2]=cut.x;p[6]=cut.y;p[10]=cut.z+1;p[14]=cut.w;
  view.projectionMatrixInverse.copy(view.projectionMatrix).invert();
  const sc=r.getScissorTest(),sm=r.shadowMap,auto=sm.autoUpdate,dirty=sm.needsUpdate;
  this.image.value=null;
  try{
   for(const m of this.receivers)if(m.visible){m.visible=false;this.muted.push(m)}
   sm.autoUpdate=false;sm.needsUpdate=false;
   r.setRenderTarget(target);r.setScissorTest(false);
   r.clear();r.render(scene,view);
  }finally{
   for(const m of this.muted)m.visible=true;
   this.muted.length=0;
   r.setRenderTarget(back);r.setScissorTest(sc);
   sm.autoUpdate=auto;sm.needsUpdate=dirty
  }
  this.image.value=target.texture;this.strength.value=1
 }
 dispose(){this.target?.dispose();this.image.value=null;this.receivers.length=0}
}
