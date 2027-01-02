import {
 BufferGeometry, Color, DynamicDrawUsage, Euler, Float32BufferAttribute, Matrix4, Quaternion, Vector3
} from 'three';

export type Point = [x:number, y:number, z:number];
export type Path = [...Point, radius:number, depth?:number];
type Section = [y:number, rx:number, rz:number, z?:number, x?:number, light?:number];
type Sample = (u:number,v:number)=>[...Point,light?:number];
export const tau=Math.PI*2;
export const sin=Math.sin, cos=Math.cos;
const axis=new Vector3(0,1,0);
const colour=new Color();
const pigments=new Map<number, Color>();

/** Indexed cross-sections for the small company. Local +Z is the gaze direction.
 * A costume, face, hair and jewellery share one surface buffer and material. */
export class Sculpt {
 private xyz:number[]=[];
 private color:number[]=[];
 private uv:number[]=[];
 private triangles:number[]=[];
 private pieces:Joint[]=[];
 frame?:Matrix4;
 constructor(readonly high:boolean){}
 get count(){return this.xyz.length/3}
 vertex(x:number,y:number,z:number,c:number,light=1,u=0,v=0){
  let rgb=pigments.get(c);
  if(!rgb){rgb=colour.setHex(c).clone();pigments.set(c,rgb)}
  const i=this.count;
  this.xyz.push(x,y,z);
  this.color.push(rgb.r*light,rgb.g*light,rgb.b*light);
  this.uv.push(u,v);
  return i
 }
 face(a:number,b:number,c:number){this.triangles.push(a,b,c)}
 quad(a:number,b:number,c:number,d:number){this.triangles.push(a,b,c,b,d,c)}
 /** Grid sampled in [0,1]. The wrapped seam reuses its normals. */
 grid(n:number,m:number,c:number,at:Sample,loop=false){
  const start=this.count,w=loop?n:n+1;
  for(let j=0;j<=m;j++)for(let i=0;i<w;i++){
   const u=i/n,v=j/m,[x,y,z,g]=at(u,v);
   this.vertex(x,y,z,c,g,u,v);
   if(i<n&&j<m){
    const a=start+j*w+i,b=start+j*w+(i+1)%w;
    this.quad(a,b,a+w,b+w)
   }
  }
 }
 lathe(rows:Section[],c:number,n=this.high?20:12,folds=0,waves=9){
  if(!this.high)n=Math.max(5,Math.round(n*.69));
  this.grid(n,rows.length-1,c,(u,t)=>{
   const [y,w,d,z=0,x=0,lum=1]=rows[Math.round(t*(rows.length-1))];
   const a=u*tau,r=1+folds*(sin(waves*a+.73*t)+.25*sin((waves-2)*a-t));
   return [x+w*r*sin(a),y,z+d*r*cos(a),lum*(1+(r-1)*3)]
  },true)
 }
 oval([x,y,z]:Point,[rx,ry,rz]:Point,c:number,n=this.high?10:7,m=this.high?6:4,tilt=0){
  if(!this.high){n=Math.max(4,Math.round(n*.64));m=Math.max(2,Math.round(m*.64))}
  const cs=cos(tilt),ss=sin(tilt);
  this.grid(n,m,c,(u,v)=>{
   const a=u*tau,b=(v-.5)*3.125,dx=sin(a)*cos(b)*rx,dy=sin(b)*ry;
   return [x+cs*dx-ss*dy,y+ss*dx+cs*dy,z+cos(a)*cos(b)*rz]
  },true)
 }
 /** Tapered sweep with parallel-transported basis. Cross sections can flatten
  * at knuckles, bow ends and at the edges of draped cloth. */
 sweep(path:Path[],c:number,n=this.high?8:6){
  if(!this.high)n=Math.max(3,Math.round(n*.71));
  const normal=new Vector3(),side=new Vector3(),dir=new Vector3();
  let base=this.count;
  for(let j=0;j<path.length;j++){
   const [x,y,z,r,d=r]=path[j];
   const a=path[Math.max(0,j-1)],b=path[Math.min(path.length-1,j+1)];
   dir.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
   if(!j)side.set(Math.abs(dir.x)<.87?1:0,0,Math.abs(dir.x)<.87?0:1);
   normal.crossVectors(side,dir).normalize();
   side.crossVectors(dir,normal).normalize();
   for(let i=0;i<n;i++){
    const t=tau*i/n,dx=r*sin(t),dz=d*cos(t);
    this.vertex(x+side.x*dx+normal.x*dz,y+side.y*dx+normal.y*dz,z+side.z*dx+normal.z*dz,c,1,i/n,j/(path.length-1));
    if(j){const p=base+i,q=base+(i+1)%n;this.quad(p-n,q-n,p,q)}
   }
   base+=n
  }
 }
 panel(points:Point[],c:number){
  const k=this.count;
  for(let i=0;i<points.length;i++){
   this.vertex(...points[i],c);
   if(i>=2)this.face(k,k+i-1,k+i)
  }
 }
 transform(start:number,m:Matrix4){
  const p=new Vector3();
  for(let i=start*3;i<this.xyz.length;i+=3)p.fromArray(this.xyz,i).applyMatrix4(m).toArray(this.xyz,i)
 }
 joint(draw:()=>void){
  const start=this.count;draw();return this.section(start)
 }
 section(start:number){
  const piece=new Joint(start,this.count,this.frame);
  this.pieces.push(piece);return piece
 }
 finish(){
  const geo=new BufferGeometry();
  const p=new Float32BufferAttribute(this.xyz,3);
  geo.setAttribute('position',p);
  geo.setAttribute('color',new Float32BufferAttribute(this.color,3));
  geo.setAttribute('uv',new Float32BufferAttribute(this.uv,2));
  geo.setIndex(this.triangles);geo.computeVertexNormals();
  const n=geo.getAttribute('normal') as Float32BufferAttribute;
  for(let i=0;i<n.count;i++)if(Math.abs(n.getX(i))+Math.abs(n.getY(i))+Math.abs(n.getZ(i))<.01)n.setXYZ(i,0,1,0);
  if(this.pieces.length){
   p.setUsage(DynamicDrawUsage);n.setUsage(DynamicDrawUsage);
   for(const joint of this.pieces)joint.bind(p,n);
  }
  geo.computeBoundingBox();geo.computeBoundingSphere();
  if(this.pieces.length)geo.boundingSphere!.radius+=.6;
  return geo
 }
}

/** Small rigid sections inside one indexed mesh. Copy only the articulated
 * ranges from their bind pose, independent of frame order and playback rate. */
export class Joint {
 private p!:Float32BufferAttribute;
 private n!:Float32BufferAttribute;
 private xyz!:Float32Array;
 private normals!:Float32Array;
 private m=new Matrix4();
 private e=new Euler();
 private world=new Matrix4();
 readonly pose=new Matrix4();
 constructor(readonly first:number,readonly end:number,private frame?:Matrix4){}
 bind(p:Float32BufferAttribute,n:Float32BufferAttribute){
  this.p=p;this.n=n;
  this.xyz=Float32Array.from(p.array.subarray(this.first*3,this.end*3));
  this.normals=Float32Array.from(n.array.subarray(this.first*3,this.end*3))
 }
 turn(x:number,y:number,z:number,yaw=0,pitch=0,roll=0){
  this.move(this.m.makeRotationFromEuler(this.e.set(pitch,yaw,roll,'YXZ')).setPosition(x,y,z))
 }
 move(m:Matrix4){
  // Preserve the fitted pose before the eyecup, sleeve or wrist moves again.
  const a=this.pose.copy(this.frame?this.world.multiplyMatrices(this.frame,m):m).elements;
  const b=this.xyz,n=this.normals,p=this.p.array,d=this.n.array;
  for(let i=0,k=this.first*3;i<b.length;i+=3,k+=3){
   let x=b[i],y=b[i+1],z=b[i+2];
   p[k]=x*a[0]+y*a[4]+z*a[8]+a[12];p[k+1]=x*a[1]+y*a[5]+z*a[9]+a[13];p[k+2]=x*a[2]+y*a[6]+z*a[10]+a[14];
   x=n[i];y=n[i+1];z=n[i+2];
   d[k]=x*a[0]+y*a[4]+z*a[8];d[k+1]=x*a[1]+y*a[5]+z*a[9];d[k+2]=x*a[2]+y*a[6]+z*a[10]
  }
  this.p.needsUpdate=this.n.needsUpdate=true
 }
}

/** Two rigid lengths and a preferred elbow direction. The wrist rides the
 * prop exactly. No stretching when the opera glasses are raised or lowered. */
export class Arm {
 private aim=new Vector3();
 private elbow=new Vector3();
 private bend=new Vector3();
 private q=new Quaternion();
 private m=new Matrix4();
 constructor(readonly upper:Joint,readonly fore:Joint,private shoulder:Vector3,private pole:Vector3,
  private humerus:number,private radius:number){}
 reach(wrist:Vector3){
  const d=this.aim.copy(wrist).sub(this.shoulder).length();
  this.aim.normalize();
  const a=(d*d+this.humerus*this.humerus-this.radius*this.radius)/(2*d);
  this.bend.copy(this.pole).addScaledVector(this.aim,-this.pole.dot(this.aim)).normalize();
  this.elbow.copy(this.shoulder).addScaledVector(this.aim,a).addScaledVector(this.bend,Math.sqrt(Math.max(0,this.humerus*this.humerus-a*a)));
  this.bone(this.upper,this.shoulder,this.elbow);
  this.bone(this.fore,this.elbow,wrist);
 }
 private bone(joint:Joint,start:Vector3,end:Vector3){
  this.q.setFromUnitVectors(axis,this.aim.copy(end).sub(start).normalize());
  joint.move(this.m.makeRotationFromQuaternion(this.q).setPosition(start))
 }
}
