import {BufferGeometry,Color,Float32BufferAttribute,Vector3} from 'three';

export type P=[number,number,number];
export type Sample={p:P;hex:number;light:number;thread:P};
export const tau=Math.PI*2;
export const clamp=(a:number)=>Math.max(0,Math.min(1,a));
export function sample(p:P,hex:number,light=1,thread:P=[0,0,0]):Sample{
 return {p,hex,light,thread}
}

/** Measurements at the workbench are in millimetres. Every strip has
 * shared, closed edges. Batch by finish rather than by individual fibre. */
export class Surface {
 private pos:number[]=[];
 private rgb:number[]=[];
 private thread:number[]=[];
 private indices:number[]=[];
 private paint=new Color();
 constructor(readonly high:boolean){}
 private vertex(v:Sample){
  const n=this.pos.length/3,c=this.paint.setHex(v.hex).multiplyScalar(v.light);
  this.pos.push(v.p[0]*.001,v.p[1]*.001,v.p[2]*.001);
  this.rgb.push(c.r,c.g,c.b);
  this.thread.push(...v.thread);
  return n
 }
 loft(rows:Sample[][]){
  const n=rows[0].length,base=this.pos.length/3;
  for(let i=0;i<rows.length;i++){
   for(const v of rows[i])this.vertex(v);
   if(i===0)continue;
   for(let j=0;j<n;j++){
    const a=base+(i-1)*n+j,b=base+(i-1)*n+(j+1)%n;
    this.indices.push(a,b,a+n,b,b+n,a+n)
   }
  }
  for(const end of [0,rows.length-1]){
   const c:P=[0,0,0],thread:P=[0,0,0];
   let light=0;
   for(const v of rows[end]){
    for(let i=0;i<3;i++){c[i]+=v.p[i]/n;thread[i]+=v.thread[i]/n}
    light+=v.light/n
   }
   const k=this.vertex(sample(c,rows[end][0].hex,light,thread));
   for(let j=0;j<n;j++){
    const a=base+end*n+j,b=base+end*n+(j+1)%n;
    if(end)this.indices.push(k,a,b);else this.indices.push(k,b,a)
   }
  }
 }
 cord(points:P[],radius:number,hex:number,n:number,taper=.24){
  const path=points.map(p=>new Vector3(...p)),rows:Sample[][]=[];
  const tangent=new Vector3(),u=new Vector3(1,0,0),v=new Vector3();
  for(let i=0;i<path.length;i++){
   const p=path[i],t=i/(path.length-1);
   tangent.subVectors(path[Math.min(path.length-1,i+1)],path[Math.max(0,i-1)]).normalize();
   if(Math.abs(tangent.dot(u))>.985)u.set(0,0,1);
   u.addScaledVector(tangent,-u.dot(tangent)).normalize();
   v.crossVectors(tangent,u);
   const row:Sample[]=[];
   for(let j=0;j<n;j++){
    const a=tau*j/n,r=radius*(1-taper*t*t);
    const x=r*Math.cos(a),y=r*Math.sin(a);
    row.push(sample([p.x+x*u.x+y*v.x,p.y+x*u.y+y*v.y,p.z+x*u.z+y*v.z],
     hex,.91+.08*Math.sin(2*a+1.47*i),[p.z,p.y,0]))
   }
   rows.push(row)
  }
  this.loft(rows)
 }
 finish(){
  const g=new BufferGeometry();
  for(const [name,data] of [['position',this.pos],['color',this.rgb],['probeThread',this.thread]] as const)
   g.setAttribute(name,new Float32BufferAttribute(data,3));
  g.setIndex(this.indices);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
  g.userData.evidence='invented';
  return g
 }
}
