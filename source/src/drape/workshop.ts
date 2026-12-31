import {BufferGeometry,Color,DoubleSide,Float32BufferAttribute,Mesh,MeshStandardMaterial,Vector3} from 'three';

export type P=[number,number,number];
export const tau=Math.PI*2;
export const brass=0xe7a447,gilt=0xffd676,bronze=0x976031,iron=0x413437,oak=0x915028,hemp=0xc69153;
export const axis:P=[1,0,0],up:P=[0,1,0],out:P=[0,0,1];
const point=(p:P)=>new Vector3(...p);

// Build once, with shared normals around turned surfaces. Caps and arrises
// have their own vertices. Every piece in a batch shares the same finish.
export class Bench{
  xyz:number[]=[];rgb:number[]=[];ids:number[]=[];
  readonly n:number;
  constructor(public high:boolean){this.n=high?20:12}
  vertex(p:Vector3,c:number,shade=1){
    const col=new Color(c);
    this.xyz.push(p.x,p.y,p.z);this.rgb.push(col.r*shade,col.g*shade,col.b*shade);
    return this.xyz.length/3-1;
  }
  join(a:number,b:number,n:number){
    for(let i=0;i<n;i++){
      const j=(i+1)%n;
      this.ids.push(a+i,a+j,b+i,b+i,a+j,b+j);
    }
  }
  cap(base:number,n:number){
    for(let j=1;j<n-1;j++)this.ids.push(base,base+j,base+j+1);
  }
  // Sweep cross-sections along a path. A persistent transverse direction
  // prevents a twisting seam where a cord turns over a pulley.
  sweep(points:P[],r:number|number[],colour:number,n=5,guide:P=out,closed=false){
    let prev=0;
    const path=points.map(point),normal=point(guide);
    path.forEach((p,j)=>{
      const dir=path[Math.min(path.length-1,j+1)].clone().sub(path[Math.max(0,j-1)]).normalize();
      normal.addScaledVector(dir,-normal.dot(dir));
      if(normal.lengthSq()<.000001)normal.set(1,0,0).cross(dir);
      normal.normalize();
      const other=new Vector3().crossVectors(dir,normal);
      const base=this.xyz.length/3,radius=typeof r==='number'?r:r[j];
      for(let i=0;i<n;i++){
        const a=tau*i/n;
        this.vertex(p.clone().addScaledVector(normal,radius*Math.cos(a)).addScaledVector(other,radius*Math.sin(a)),
          colour,1+.12*Math.cos(a)-.18*(j%2));
      }
      if(j)this.join(prev,base,n);
      if(closed&&(j===0||j===path.length-1))this.cap(base,n);
      prev=base;
    });
  }
  cylinder(c:P,dir:P,r:number,d:number,colour:number,n=this.n){
    const ends=[-1,1].map(s=>point(c).addScaledVector(point(dir),s*d*.5).toArray() as P);
    this.sweep(ends,r,colour,n,dir===out?axis:out,true);
  }
  block(c:P,w:number,h:number,d:number,colour:number,angle=0,slope=false){
    const first=this.xyz.length/3;
    for(const z of [-1,1])for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      const p=new Vector3(x*w/2,y*h/2,z*d/2).applyAxisAngle(new Vector3(0,0,1),angle);
      if(slope)p.y-=p.z/24;
      this.vertex(p.add(point(c)),colour,y<0?.65:1);
    }
    this.join(first,first+4,4);this.cap(first,4);this.cap(first+4,4);
  }
  hoop(c:P,r:number,tube:number,colour:number,plane:'yz'|'xy'='yz',n=this.high?36:24){
    const path:P[]=[];
    for(let i=0;i<=n;i++){
      const a=tau*i/n,x=r*Math.cos(a),y=r*Math.sin(a);
      path.push(plane==='yz'?[c[0],c[1]+y,c[2]+x]:[c[0]+x,c[1]+y,c[2]]);
    }
    this.sweep(path,tube,colour,this.high?7:4,plane==='yz'?axis:out);
  }
  mesh(name:string,metalness=.12,roughness=.56){
    const geo=new BufferGeometry();
    geo.setAttribute('position',new Float32BufferAttribute(this.xyz,3));
    geo.setAttribute('color',new Float32BufferAttribute(this.rgb,3));
    geo.setIndex(this.ids);geo.computeVertexNormals();
    const material=new MeshStandardMaterial({metalness,roughness,vertexColors:true,side:DoubleSide});
    material.name=name+'_finish';
    const mesh=new Mesh(geo,material);mesh.name=name;return mesh;
  }
}
