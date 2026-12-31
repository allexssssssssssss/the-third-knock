import * as T from 'three';

export type Point = [number, number, number];

/** A bench, tool, or packing block has its own horizontal grain direction.
 * The stage is a 1:24 rake. Shearing the feet with the deck keeps the heel
 * and toe in contact without tilting the uprights. */
export class Frame {
  private readonly c:number;
  private readonly s:number;
  constructor(private x=0, private z=0, yaw=0, private rake=false) {
    this.c=Math.cos(yaw);
    this.s=Math.sin(yaw);
  }
  at(x:number,y:number,z:number):Point {
    const Z=this.z+z*this.c-x*this.s;
    return [this.x+x*this.c+z*this.s, y-(this.rake?Z/24:0), Z];
  }
}

const level=new Frame();

/** One indexed surface per pass. Write straight into typed arrays during
 * assembly. UVs follow the long edge of each face, including diagonals. */
export class Joinery {
  private positions:Float32Array;
  private normals:Float32Array;
  private colors:Float32Array;
  private uvs:Float32Array;
  private indices:Uint16Array;
  private vertices=0;
  private elements=0;
  private tint=new T.Color();
  private palette=new Map<number,T.Color>();
  private seed=0;
  constructor(capacity:number,private shadow=false){
    // Two triangles per quad. Contact fans share the centre and the rim.
    const n=shadow?Math.ceil(capacity*1.15):capacity*2;
    this.positions=new Float32Array(3*n);
    this.normals=new Float32Array(shadow?0:3*n);
    this.colors=new Float32Array((shadow?4:3)*n);
    this.uvs=new Float32Array(shadow?0:2*n);
    this.indices=new Uint16Array(capacity*3);
  }
  private point(p:Point,u:number,v:number,shade:number,alpha:number) {
    const i=this.vertices++,k=i*3,c=this.shadow?4*i:k;
    this.positions[k]=p[0];this.positions[k+1]=p[1];this.positions[k+2]=p[2];
    this.colors[c]=this.tint.r*shade;
    this.colors[c+1]=this.tint.g*shade;
    this.colors[c+2]=this.tint.b*shade;
    if(this.shadow)this.colors[c+3]=alpha;
    else { this.uvs[i*2]=u;this.uvs[i*2+1]=v }
  }
  private triangle(a:number,b:number,c:number) {
    this.indices[this.elements++]=a;
    this.indices[this.elements++]=b;
    this.indices[this.elements++]=c;
  }
  face(a:Point,b:Point,c:Point,d:Point,color:number,shade=1) {
    const i=this.vertices, u=(++this.seed*.327)%1;
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2];
    const vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
    const ab=Math.sqrt(ux*ux+uy*uy+uz*uz), ad=Math.sqrt(vx*vx+vy*vy+vz*vz);
    // Independent flat faces. Calculate the face normal only once rather
    // than traversing every index and normalising it again on upload.
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
    const inv=1/Math.sqrt(nx*nx+ny*ny+nz*nz);
    for(let k=i*3;k<i*3+12;k+=3){
      this.normals[k]=nx*inv;this.normals[k+1]=ny*inv;this.normals[k+2]=nz*inv;
    }
    let c0=this.palette.get(color);
    if(!c0)this.palette.set(color,c0=new T.Color(color));
    this.tint=c0;
    // One shared strip of the atlas, with guard bands for trilinear sampling.
    const length=Math.max(ab,ad)*.56,width=Math.min(.584,Math.min(ab,ad)*1.8);
    const v=.04+(this.seed*.243%1)*(.584-width);
    this.point(a,u,v,shade,1);
    this.point(b,u+(ab>=ad?length:0),v+(ab<ad?width:0),shade,1);
    this.point(c,u+length,v+width,shade,1);
    this.point(d,u+(ab<ad?length:0),v+(ab>=ad?width:0),shade,1);
    this.triangle(i,i+1,i+2);
    this.triangle(i,i+2,i+3);
  }
  /** Keep the strand lay continuous over the sweep. The lower seam runs
   * along the heel of the line where it touches the inclined boards. */
  cord(a:Point,b:Point,c:Point,d:Point,color:number,shade:number,
       start:number,end:number,side:number,sides:number) {
    const k=this.vertices*2;
    this.face(a,b,c,d,color,shade);
    const v=(68+24*side/sides)/96,w=v+.25/sides;
    this.uvs[k]=this.uvs[k+6]=start/.132;
    this.uvs[k+2]=this.uvs[k+4]=end/.132;
    this.uvs[k+1]=this.uvs[k+3]=v;
    this.uvs[k+5]=this.uvs[k+7]=w;
  }
  /** Bottom and top rectangles may be offset, e.g. splayed trestle legs. */
  block(x:number,y:number,z:number,w:number,h:number,l:number,color:number,
        frame=level,dx=0,dz=0) {
    const X=w*.5, Z=l*.5, lo=y-h*.5, hi=y+h*.5;
    const a=frame.at(x-X,lo,z-Z), b=frame.at(x+X,lo,z-Z);
    const c=frame.at(x+X,lo,z+Z), d=frame.at(x-X,lo,z+Z);
    const e=frame.at(x-X+dx,hi,z-Z+dz), f=frame.at(x+X+dx,hi,z-Z+dz);
    const g=frame.at(x+X+dx,hi,z+Z+dz), k=frame.at(x-X+dx,hi,z+Z+dz);
    this.face(e,k,g,f,color);
    this.face(a,b,c,d,color,.62);
    this.face(a,e,f,b,color,.87);
    this.face(c,g,k,d,color,.92);
    this.face(b,f,g,c,color,.81);
    this.face(d,k,e,a,color,.82);
  }
  /** A squared brace with both cuts perpendicular to its axis. */
  brace(a:Point,b:Point,width:number,depth:number,color:number) {
    const axis=new T.Vector3().subVectors(new T.Vector3(...b),new T.Vector3(...a)).normalize();
    const right=new T.Vector3(Math.abs(axis.z)>.94?1:0,0,Math.abs(axis.z)>.94?0:1);
    right.cross(axis).normalize();
    const out=new T.Vector3().crossVectors(axis,right);
    const corner=(p:Point,s:number,t:number):Point=>[
      p[0]+width*s*right.x+depth*t*out.x,p[1]+width*s*right.y+depth*t*out.y,p[2]+width*s*right.z+depth*t*out.z
    ];
    const low=[corner(a,-.5,-.5),corner(a,.5,-.5),corner(a,.5,.5),corner(a,-.5,.5)];
    const top=[corner(b,-.5,-.5),corner(b,.5,-.5),corner(b,.5,.5),corner(b,-.5,.5)];
    for(let i=0;i<4;i++)this.face(low[i],low[(i+1)%4],top[(i+1)%4],top[i],color,i===3?.8:.96);
    this.face(low[3],low[2],low[1],low[0],color,.75);
    this.face(top[0],top[1],top[2],top[3],color,.86);
  }
  /** Soft contact patch, with the same rake and yaw as its supporting surface. */
  contact(x:number,y:number,z:number,rx:number,rz:number,alpha:number,frame=level,n=12) {
    this.tint.setHex(0x291913);
    const first=this.vertices, height=y+.0012;
    this.point(frame.at(x,height,z),0,0,1,alpha);
    for(let i=0;i<n;i++) {
      const t=2*Math.PI*i/n;
      this.point(frame.at(x+rx*Math.cos(t),height,z+rz*Math.sin(t)),0,0,1,0);
      this.triangle(first,first+1+(i+1)%n,first+1+i);
    }
  }
  /** Three rails with a full fade to either side. The line is in local deck
   * coordinates. Its shadow opens out and softens where it leaves the floor. */
  layShadow(line:Point[],radius:number,f:Frame) {
    this.tint.setHex(0x2a1911);
    for(let i=0;i<line.length;i++){
      const [x,h,z]=line[i],a=line[Math.max(0,i-1)],b=line[Math.min(i+1,line.length-1)];
      const dx=b[0]-a[0],dz=b[2]-a[2],r=radius*1.28+h*.53;
      const ratio=r/Math.hypot(dx,dz);
      const k=this.vertices;
      for(let j=-1;j<=1;j++){
        const p=f.at(x+.38*h-dz*ratio*j,.0012,z+.42*h+dx*ratio*j);
        this.point(p,0,0,1,j===0?.83*radius/Math.max(radius,h):0);
      }
      if(i)for(let j=k;j<k+2;j++){
        this.triangle(j-3,j-2,j+1);
        this.triangle(j-3,j+1,j);
      }
    }
  }
  finish() {
    const g=new T.BufferGeometry(),n=this.vertices,channels=this.shadow?4:3;
    if(n*3>this.positions.length||this.elements>this.indices.length)
      throw new RangeError('1821 worksite exceeds reserved geometry');
    g.setAttribute('position',new T.BufferAttribute(this.positions.subarray(0,n*3),3));
    g.setAttribute('color',new T.BufferAttribute(this.colors.subarray(0,n*channels),channels));
    if(!this.shadow){
      g.setAttribute('uv',new T.BufferAttribute(this.uvs.subarray(0,n*2),2));
      g.setAttribute('normal',new T.BufferAttribute(this.normals.subarray(0,n*3),3));
    }
    g.setIndex(new T.BufferAttribute(this.indices.subarray(0,this.elements),1));
    g.computeBoundingSphere();
    return g;
  }
}

/** Linear greyscale atlas. Sawn wood occupies the first 64 rows. A three-
 * strand lay with a little hair and shadow uses the last 32, including
 * gutters. Both repeat along the fibres, no additional sampler or pass. */
export function grainMap(){
  const w=96,h=96,px=new Uint8Array(w*h*4);
  const tau=Math.PI*2;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=x/w,v=y/64,i=4*(w*y+x);
    if(y>=64){
      const t=(y-67.5)/24,s=4*u+3*t+.03*Math.sin(tau*(u+3*t));
      const valley=.5+.5*Math.cos(tau*s);
      const dust=8*Math.sin(tau*(18*u-7*t))+6*Math.cos(tau*(25*u+8*t));
      const c=Math.min(255,Math.round(205-128*valley**3+37*Math.sin(tau*s)+dust));
      px[i]=px[i+1]=px[i+2]=c;px[i+3]=255;
      continue;
    }
    const dx=(u-.32)*9, dz=(v-.5)*5;
    const r=dx*dx+dz*dz, knot=Math.exp(-r*3.2);
    const f=v*19+.23*Math.sin(u*tau)+.2*Math.sin(u*tau*2+v*tau*3)+1.4*dz*knot
      +.26*Math.sin(tau*(v*3+.14*Math.sin(tau*u)));
    const fibre=.5+.5*Math.cos(tau*f), l=fibre*fibre;
    const c=Math.max(50,Math.round(222+14*Math.sin(tau*(v*6+.08*Math.sin(u*tau)))
      -32*l*l-74*knot*(.7+.3*Math.cos(r*75))+6*Math.sin(13*y+tau*22*u)));
    px[i]=px[i+1]=px[i+2]=c;px[i+3]=255;
  }
  const map=new T.DataTexture(px,w,h);
  map.name='worksite_sawn_fibres';
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipMapLinearFilter;
  map.needsUpdate=true;
  return map;
}
