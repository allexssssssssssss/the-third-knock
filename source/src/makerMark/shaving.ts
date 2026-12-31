import * as T from 'three';
import type {Kit} from '../joiners/kit';
import {SITE} from '../contracts';
import {crownTopLocal} from '../strike/rail';
import {clamp,ease} from '../director/math';

const [X,Y,Z]=SITE.notch;
// A single thin chip lifts against the bevel. Its growing edge stays at
// the steel until the tool clears the far end, then the curl springs off.
export function ribbon(k:Kit,shadow:T.Vector3){
 const b=k.batch('mark.shaving','shaving'),n=k.high?86:48,m=k.high?8:5;
 b.grid(m,n,(u,v)=>b.vertex([0,0,0],0xf3c37b,v,u,.78+.23*u));
 const mesh=b.mount(k.root);mesh.frustumCulled=false;
 const geo=mesh.geometry,p=geo.getAttribute('position') as T.BufferAttribute;
 const normals=geo.getAttribute('normal') as T.BufferAttribute;
 p.setUsage(T.DynamicDrawUsage);normals.setUsage(T.DynamicDrawUsage);
 return (contact:T.Vector3,u:number,flight:number)=>{
  const length=u*.09238;
  if(length<=.00065||flight>=.66){
   if(mesh.visible){p.array.fill(0);normals.array.fill(0);p.needsUpdate=normals.needsUpdate=true}
   mesh.visible=false;shadow.set(0,1,0);return
  }
  mesh.visible=true;
  const root=crownTopLocal(contact.x-X)+Y-contact.y+.014;
  const spin=flight*6.8,cos=Math.cos(spin),sin=Math.sin(spin);
  const x=contact.x-.64*flight,y=contact.y+.145*flight-4.905*flight*flight,z=contact.z+.23*flight;
  for(let i=0;i<=n;i++){
   const f=i/n,s=length*f,stem=clamp(s/root),a=Math.max(0,s-root)/.01025;
   const r=.0114-.0006*a;
   const along=.0018*stem**3+.0114-r*Math.cos(a);
   const up=root*stem+r*Math.sin(a);
   const source=clamp(u*(1-f));
   const width=.0065*Math.pow(Math.max(0,Math.sin(Math.PI*source)),.62)*
     (.94+.028*Math.cos(source*134)+.032*Math.sin(source*57))*ease(0,.012,s);
   const dx=cos*along-sin*up,dy=sin*along+cos*up;
   for(let j=0;j<=m;j++){
    const q=j/m*2-1;
    const flank=q*(width+.00002),bow=.0008*q*q*stem;
    const skew=flank+.0016*Math.sin(a*.55)*stem;
    p.setXYZ(i*(m+1)+j,x-.942*dx+.336*skew,
      y+dy+bow+.000045+.0004*q*Math.sin(s*179),z+.336*dx+.942*skew)
   }
  }
  p.needsUpdate=true;geo.computeVertexNormals();
  shadow.set(x-X-.013,Math.max(.002,y-Y+.015)+.112*(1-ease(0,.025,length)),z-Z+.005)
 }
}
