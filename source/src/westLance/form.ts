import * as T from 'three';

export type Point=[number,number,number];
export type Finish=readonly [number,number,number];
export const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
export const cloth=(color:number):Finish=>[color,.018,.84];
export const skin=(color:number):Finish=>[color,.018,.67];
export const leather=(color:number):Finish=>[color,.074,.51];
export const brass=(color:number):Finish=>[color,.74,.34];
export const bronze=brass(0xb47c3f),gold=brass(0xe2b765),steel=brass(0x615654);
export const dark=leather(0x261c19),crimson=cloth(0x9a2a29);
const Y=V(0,1,0);

// One indexed skin for both men and their line. Each part is rigidly bound
// to one local joint. The closely overlapping caps articulate the sleeves.
export class Frame {
 readonly bones:T.Bone[]=[];
 readonly positions:number[]=[];
 readonly normals:number[]=[];
 readonly shades:number[]=[];
 readonly finish:number[]=[];
 readonly indices:number[]=[];
 readonly joints:number[]=[];
 readonly weights:number[]=[];
 constructor(readonly high:boolean){}
 part(name:string){
  const node=new T.Bone();node.name=name;
  this.bones.push(node);return new Shape(this,node,this.bones.length-1);
 }
 build(){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
  g.setAttribute('normal',new T.Int16BufferAttribute(this.normals,3,true));
  g.setAttribute('color',new T.Float32BufferAttribute(this.shades,3));
  g.setAttribute('uv',new T.Uint8BufferAttribute(this.finish,2,true));
  g.setAttribute('skinIndex',new T.Uint8BufferAttribute(this.joints,4));
  g.setAttribute('skinWeight',new T.Uint8BufferAttribute(this.weights,4,true));
  g.setIndex(this.indices);
  // A rig keeps its joints alive. Drop the temporary assembly buffers
  // once their compact GPU attributes have been allocated.
  this.positions.length=this.normals.length=this.shades.length=this.finish.length=0;
  this.joints.length=this.weights.length=this.indices.length=0;
  const cue={value:new T.Vector2()};
  const m=new T.MeshStandardMaterial({vertexColors:true});
  m.name='west_sapeurs_wool_brass';
  m.userData={evidence:'estimate',basis:'Dyed wool, worn brass, leather and soaked linen'};
  m.onBeforeCompile=s=>{
   s.uniforms.westLight=cue;
   s.vertexShader='varying vec2 westSurface;\n'+s.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\n westSurface=uv;');
   s.fragmentShader='varying vec2 westSurface;uniform vec2 westLight;\n'+s.fragmentShader
    .replace('#include <metalnessmap_fragment>',`
     #include <metalnessmap_fragment>
     metalnessFactor=westSurface.x;
     roughnessFactor=westSurface.y;
    `)
    .replace('#include <lights_fragment_end>',`
     #include <lights_fragment_end>
     // Local reflection of the fire and the existing west street lamp.
     directLight.direction=mat3(viewMatrix)*normalize(vec3(.87,.27,-.44));
     directLight.color=vec3(7.5,2.59,.81)*westLight.x;
     directLight.visible=true;
     RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
     directLight.direction=mat3(viewMatrix)*normalize(vec3(-.62,-.38,.54));
     directLight.color=vec3(2.92,1.98,1.04)*westLight.y;
     RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
    `);
  };
  const mesh=new T.SkinnedMesh(g,m);
  mesh.name='west_terrace_lance';
  mesh.add(...this.bones);
  const bones=new T.Skeleton(this.bones,this.bones.map(()=>new T.Matrix4()));
  mesh.bind(bones,new T.Matrix4());
  mesh.boundingSphere=new T.Sphere(V(-22.58,4.12,9.822),6.81);
  mesh.castShadow=mesh.receiveShadow=true;
  return {mesh,cue,dispose(){
   mesh.removeFromParent();bones.dispose();g.dispose();m.dispose();mesh.clear();
  }};
 }
}

type Ring=[number,number,number,number?,number?];
export class Shape{
 constructor(private batch:Frame,readonly node:T.Bone,private index:number){}
 get high(){return this.batch.high}
 add(g:T.BufferGeometry,s:Finish){
  const a=g.getAttribute('position'),n=g.getAttribute('normal');
  const b=this.batch,base=b.positions.length/3,c=new T.Color(s[0]);
  for(let i=0;i<a.count;i++){
   b.positions.push(a.getX(i),a.getY(i),a.getZ(i));
   b.normals.push(Math.round(n.getX(i)*32767),Math.round(n.getY(i)*32767),Math.round(n.getZ(i)*32767));
   b.finish.push(Math.round(s[1]*255),Math.round(s[2]*255));
   b.shades.push(c.r,c.g,c.b);b.joints.push(this.index,0,0,0);b.weights.push(255,0,0,0);
  }
  const ix=g.index;
  for(let i=0;i<(ix?.count??a.count);i++)b.indices.push(base+(ix?ix.array[i]:i));
  g.dispose();
 }
 oval(s:Finish,x:number,y:number,z:number,w:number,h:number,d:number,n=this.high?10:7,tilt=0){
  const g=new T.SphereGeometry(1,n,Math.max(4,Math.floor(n*.64)));
  g.scale(w,h,d);if(tilt)g.rotateZ(tilt);this.add(g.translate(x,y,z),s);
 }
 box(s:Finish,x:number,y:number,z:number,w:number,h:number,d:number,r=0){
  this.add(new T.BoxGeometry(w,h,d).rotateZ(r).translate(x,y,z),s);
 }
 rod(s:Finish,a:Point,b:Point,r:number,t=r,n=this.high?10:7){
  const v=V(...a),d=V(...b).sub(v),mid=v.clone().addScaledVector(d,.5);
  const g=new T.CylinderGeometry(t,r,d.length(),n);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(Y,d.normalize()));
  this.add(g.translate(...mid.toArray()),s);
 }
 tube(s:Finish,p:Point[],r:number,steps:number,n=this.high?7:5){
  this.add(new T.TubeGeometry(new T.CatmullRomCurve3(p.map(a=>V(...a))),steps,r,n,false),s);
 }
 // Cross sections run from bottom to top. Preserve a closed, rounded seam.
 loft(s:Finish,rings:Ring[],n=this.high?14:10){
  const xyz:number[]=[],ix:number[]=[];
  for(let j=0;j<rings.length;j++){
   const [y,rx,rz,x=0,z=0]=rings[j];
   for(let i=0;i<n;i++){
    const t=i*Math.PI*2/n;
    xyz.push(x+rx*Math.cos(t),y,z+rz*Math.sin(t));
    if(j){
     const a=(j-1)*n+i,b=(j-1)*n+(i+1)%n;
     ix.push(a,a+n,b,b,a+n,b+n);
    }
   }
  }
  const end=(rings.length-1)*n;
  for(let i=1;i<n-1;i++)ix.push(0,i,i+1,end,end+i+1,end+i);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setIndex(ix);g.computeVertexNormals();this.add(g,s);
 }
}
