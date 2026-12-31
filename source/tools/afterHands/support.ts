import {Vector3,Mesh,type BufferGeometry,type Object3D} from 'three';
import {chisel} from '../../src/finish/chisel';
import {buildBrassPinsGeometry,buildKerfAndButterflyGeometry,buildScarfInlayGeometry} from '../../src/railRepair/geometry';
import {SITE,type Quality} from '../../src/contracts';

type Point={x:number;y:number;z:number};
const origin=new Vector3(...SITE.notch);
const side=(a:Point,b:Point,v:Point)=>(b.x-a.x)*(v.z-a.z)-(b.z-a.z)*(v.x-a.x);
function tri(a:Point,b:Point,c:Point,name:string){
 const area=side(a,b,c);
 const dyx=((b.y-a.y)*(c.z-a.z)-(c.y-a.y)*(b.z-a.z))/area;
 const dyz=((b.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b.y-a.y))/area;
 return {a,b,c,area,dyx,dyz,name,minX:Math.min(a.x,b.x,c.x),maxX:Math.max(a.x,b.x,c.x),
  minZ:Math.min(a.z,b.z,c.z),maxZ:Math.max(a.z,b.z,c.z)}
}
type Tri=ReturnType<typeof tri>;
const clip=(input:Point[],a:Point,b:Point,s:number)=>{
 const out:Point[]=[];
 let v=input.at(-1)!;
 if(!v)return out;
 let d=side(a,b,v)*s;
 for(const w of input){
  const next=side(a,b,w)*s;
  if((d<0)!==(next<0)){
   const k=d/(d-next);
   out.push({x:v.x+k*(w.x-v.x),y:v.y+k*(w.y-v.y),z:v.z+k*(w.z-v.z)})
  }
  if(next>=0)out.push(w);
  v=w;d=next
 }
 return out
};
// Intersect the XZ projections and minimise the signed height over
// the whole polygon, including contacts between two triangle edges.
function gap(a:Point,b:Point,c:Point,t:Tri){
 const s=Math.sign(t.area);
 const covered=clip(clip(clip([a,b,c],t.a,t.b,s),t.b,t.c,s),t.c,t.a,s);
 let min=Infinity;
 for(const v of covered)min=Math.min(min,v.y-t.a.y-(v.x-t.a.x)*t.dyx-(v.z-t.a.z)*t.dyz);
 return min
}
export function deck(q:Quality){
 const faces:Tri[]=[];
 const {plank,groove}=chisel(3.6,6.9,q);
 function add(g:BufferGeometry,name:string){
  const p=g.attributes.position;
  const point=(i:number)=>new Vector3().fromBufferAttribute(p,g.index?.getX(i)??i).sub(origin);
  for(let i=0;i<(g.index?.count??p.count);i+=3){
   const t=tri(point(i),point(i+1),point(i+2),name);
   if(Math.abs(t.area)>1e-14&&Math.max(t.a.y,t.b.y,t.c.y)>-.012)faces.push(t)
  }
  g.dispose()
 }
 // Company installs the high repair insert on both render settings.
 add(plank,'crown');add(groove,'groove');add(buildScarfInlayGeometry('high'),'scarf');
 add(buildKerfAndButterflyGeometry('high'),'key');add(buildBrassPinsGeometry('high'),'pin');
 return faces
}

const scratch=new WeakMap<BufferGeometry,Float64Array>();
export function inspect(hand:Object3D,deck:Tri[]){
 let minZ=Infinity,maxZ=-Infinity,minY=Infinity,clearance=Infinity,material='',part='';
 const bySurface:Record<string,number>={};
 const v=new Vector3();
 hand.traverse(node=>{
  if(!(node instanceof Mesh))return;
  const g=node.geometry as BufferGeometry,p=g.attributes.position,idx=g.index!;
  let pts=scratch.get(g);
  if(!pts){pts=new Float64Array(3*p.count);scratch.set(g,pts)}
  let low=Infinity,loX=Infinity,hiX=-Infinity;
  for(let i=0;i<p.count;i++){
   node.getVertexPosition(i,v).applyMatrix4(node.matrixWorld).sub(origin).toArray(pts,3*i);
   loX=Math.min(loX,v.x);hiX=Math.max(hiX,v.x);
   minZ=Math.min(minZ,v.z);maxZ=Math.max(maxZ,v.z);
   if(Math.abs(v.x)<.11)minY=Math.min(minY,v.y);
   low=Math.min(low,v.y)
  }
  if(low>.004||loX>.094||hiX<-.094)return;
  const a=new Vector3(),b=new Vector3(),c=new Vector3();
  for(let i=0;i<idx.count;i+=3){
   const ia=3*idx.getX(i),ib=3*idx.getX(i+1),ic=3*idx.getX(i+2);
   if(Math.min(pts[ia+1],pts[ib+1],pts[ic+1])>.004)continue;
   a.fromArray(pts,ia);b.fromArray(pts,ib);c.fromArray(pts,ic);
   const lo=Math.min(a.x,b.x,c.x),hi=Math.max(a.x,b.x,c.x);
   if(lo>.094||hi<-.094)continue;
   const near=Math.min(a.z,b.z,c.z),far=Math.max(a.z,b.z,c.z);
   for(const t of deck){
    if(lo>t.maxX||hi<t.minX||near>t.maxZ||far<t.minZ)continue;
    const height=gap(a,b,c,t);
    if(height<(bySurface[t.name]??Infinity))bySurface[t.name]=height;
    if(height<clearance){
     clearance=height;material=t.name;
     part=node.name+(idx.getX(i)<node.userData.indexCount?'.index':'')
    }
   }
  }
 });
 return {minZ,maxZ,minY,clearance,material,part,bySurface}
}
