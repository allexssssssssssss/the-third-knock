import * as T from 'three';
import {SITE,type Quality} from '../contracts';
import {variation} from '../street/kit';
import {clamp,ease} from './math';

type V={p:T.Vector3;u:number;v:number};
class Cloth{
 private positions:number[]=[];
 private uv:number[]=[];
 private normals:number[]=[];
 private tri(a:V,b:V,c:V){
  const n=new T.Triangle(a.p,b.p,c.p).getNormal(new T.Vector3());
  if(n.lengthSq()<.1)return;
  for(const s of [a,b,c]){
   this.positions.push(s.p.x,s.p.y,s.p.z);
   this.normals.push(n.x,n.y,n.z);this.uv.push(s.u,s.v)
  }
 }
 panel(a:V,b:V,c:V,d:V){
  this.tri(a,b,c);this.tri(a,c,d)
 }
 copy(src:T.BufferGeometry,index:number){
  const p=src.getAttribute('position'),n=src.getAttribute('normal'),uv=src.getAttribute('uv');
  this.positions.push(p.getX(index),p.getY(index),p.getZ(index));
  this.normals.push(n.getX(index),n.getY(index),n.getZ(index));
  this.uv.push(uv.getX(index),uv.getY(index))
 }
 geometry(){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
  g.computeBoundingBox();g.computeBoundingSphere();return g
 }
}

/** Only the border immediately inside the arch is burned through.
 * Copy every other border with its original vertices, UVs and normals. */
function border(src:T.BufferGeometry,high:boolean){
 const out=new Cloth(),p=src.getAttribute('position'),uv=src.getAttribute('uv');
 const bottom=new Map<number,T.Vector3>(),top=new Map<number,T.Vector3>();
 for(let i=0;i<p.count;i++){
  if(p.getZ(i)<-5){out.copy(src,i);continue}
  const v=uv.getY(i);
  if(v===0||v===1)(v===0?bottom:top).set(uv.getX(i),new T.Vector3().fromBufferAttribute(p,i))
 }
 const cols=[...bottom.keys()].sort((a,b)=>a-b);
 if(!cols.length||!top.size)throw Error('Missing leading stage border');
 const n=high?145:76;
 const at=(u:number)=>{
  const c=Math.min(cols.length-2,Math.floor(u*(cols.length-1))),a=cols[c],b=cols[c+1];
  const w=clamp((u-a)/(b-a));
  const edge=(map:Map<number,T.Vector3>)=>map.get(a)!.clone().lerp(map.get(b)!,w);
  const start=edge(top),end=edge(bottom);
  // The upper edge is already heeled to the left with the damaged rig.
  const x=start.x-1.02,r=variation(1003*u+61);
  const side=ease(3.32,5.30,Math.abs(x)+.21*Math.sin(7*x)+.26*r);
  const tail=(.027*r+.136*r**9)*(.48+.52*ease(.4,3.6,Math.abs(x)));
  const h=clamp(side*(.66+.22*r+.086*Math.cos(x*4))+tail);
  const hem=start.clone().lerp(end,h);hem.z+=h*.13*(r-.5);
  return [{p:start,u,v:1},{p:hem,u,v:1-h}]
 };
 let old=at(0);
 for(let i=1;i<=n;i++){
  const row=at((i+(i===n?0:.46*(variation(i*23)-.5)))/n);
  out.panel(old[1],row[1],row[0],old[0]);old=row
 }
 return out.geometry()
}

/** Reuse each charred remnant's front, preserving its tilt and depth.
 * Short broken fibres touch the lintel. The side lengths frame the drop. */
function ribbons(src:T.BufferGeometry,high:boolean){
 const out=new Cloth(),p=src.getAttribute('position'),uv=src.getAttribute('uv'),normal=src.getAttribute('normal');
 for(let first=0;first<p.count;first+=36){
  const v:T.Vector3[]=[];
  for(let i=first;i<first+36;i++)if(normal.getZ(i)>.9){
   v[uv.getX(i)+2*uv.getY(i)]=new T.Vector3().fromBufferAttribute(p,i)
  }
  const centre=(v[0].x+v[1].x)*.5,h=v[2].distanceTo(v[0]);
  const n=high?16:9,side=ease(3.24,5.68,Math.abs(centre));
  const at=(u:number)=>{
   const r=variation(51*first+711*u+5),sweep=.5+.5*Math.sin(10*u+first*.61);
   const length=.13+.23*sweep+.14*r+.29*r**7+
    side*h*(.41+.29*sweep+.12*r-.106*(1-r)**4);
   const root=v[2].clone().lerp(v[3],u),tail=v[0].clone().lerp(v[1],u);
   root.y=SITE.portalHeight;
   const drift=clamp(length/(root.y-tail.y));
   const edge=root.clone().lerp(tail,drift);
   edge.z+=.058*Math.sin(19*u+first);
   const back=(a:T.Vector3)=>a.clone().add(new T.Vector3(0,0,-.044));
   return [{p:root,u,v:1},{p:edge,u,v:1-drift},{p:back(edge),u,v:1-drift},{p:back(root),u,v:1}]
  };
  let old=at(0);out.panel(old[0],old[3],old[2],old[1]);
  for(let i=1;i<=n;i++){
   const row=at(i/n);
   for(let k=0;k<3;k++)out.panel(old[k+1],row[k+1],row[k],old[k]);
   old=row
  }
  out.panel(old[0],old[1],old[2],old[3])
 }
 return out.geometry()
}

/** The replacement references live only during the frozen morning shot.
 * Materials, the struck batten and the other scenery are never changed. */
export class DaybreakCloth{
 private bindings:{mesh:T.Mesh;source:T.BufferGeometry;worn:T.BufferGeometry}[]=[];
 constructor(theatre:T.Group,q:Quality){
  for(const [key,make] of [['stage_borders_canvas',border],['scorched_drapery',ribbons]] as const){
   const mesh=theatre.getObjectByName(key);
   if(!(mesh instanceof T.Mesh))throw Error('Missing daybreak cloth '+key);
   const source=mesh.geometry;
   this.bindings.push({mesh,source,worn:make(source,q==='high')})
  }
 }
 apply(open:boolean){
  for(const {mesh,source,worn} of this.bindings){
   if(open&&mesh.geometry===source)mesh.geometry=worn;
   else if(!open&&mesh.geometry===worn)mesh.geometry=source
  }
 }
 dispose(){
  this.apply(false);
  for(const item of this.bindings)item.worn.dispose();
  this.bindings.length=0
 }
}
