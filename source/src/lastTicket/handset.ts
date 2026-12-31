import {BufferGeometry,Float32BufferAttribute} from 'three';
import type {Quality} from '../contracts';

// Millimetres in prop_phone space. The glass and frame meet on a common
// perimeter, including at the four radiused corners. Their caps never overlap.
export const halfWidth=36.6,halfDepth=4.55,shoulder=2.25;
export const side=halfWidth-shoulder,flat=halfDepth-shoulder;
const corner=8.35;

export function shell(q:Quality,glass:boolean){
  const vertices:number[]=[],normals:number[]=[],tone:number[]=[],indices:number[]=[];
  const n=q==='high'?9:5;
  // Each cross section goes counterclockwise as seen from outside (+z).
  // Rotate a second, smaller profile about Y to make a real inset side key.
  function ring(width:number,height:number,r:number,z:number,angle:number,tint:number,key=false){
    const first=tone.length;
    const radial=Math.cos(angle),axial=Math.sin(angle);
    for(let i=0;i<4;i++)for(let j=0;j<=n;j++){
      const a=(i+j/n)*Math.PI/2,c=Math.cos(a),s=Math.sin(a);
      const x=((i===0||i===3?1:-1)*(width-r)+c*r);
      const y=(i<2?1:-1)*(height-r)+s*r;
      if(key){
        vertices.push(-z*.001,(y+58.5)*.001,x*.001);
        normals.push(-axial,radial*s,radial*c);
      }else{
        vertices.push(x*.001,y*.001,z*.001);
        normals.push(radial*c,radial*s,axial);
      }
      tone.push(tint);
    }
    return first;
  }
  const count=4*(n+1);
  function bridge(a:number,b:number){
    for(let i=0;i<count;i++){
      const j=(i+1)%count;
      indices.push(a+i,a+j,b+j,a+i,b+j,b+i);
    }
  }
  function cap(a:number,front=true){
    for(let i=1;i<count-1;i++){
      if(front)indices.push(a,a+i,a+i+1);
      else indices.push(a,a+i+1,a+i);
    }
  }
  function edge(deg:number,face:number,tint:number){
    const a=deg*Math.PI/180,inset=shoulder*(1-Math.cos(a));
    return ring(halfWidth-inset,74.6-inset,corner-inset,face*flat+shoulder*Math.sin(a),a,tint);
  }
  if(glass){
    const seam=edge(54,1,1),lip=edge(72,1,1),face=edge(90,1,1);
    bridge(seam,lip);bridge(lip,face);cap(face);
  }else{
    let prev=edge(-90,-1,.28);
    cap(prev,false);
    for(const [angle,direction,tint] of [
      [-68,-1,.46],[-44,-1,1],[-22,-1,.63],[0,-1,.45],
      [0,1,.48],[18,1,.75],[33,1,1.9],[44,1,.98],[54,1,.085]
    ]){
      const next=edge(angle,direction,tint);
      bridge(prev,next);prev=next;
    }
    const root=ring(1.46,6.1,1.36,36.39,0,.06,true);
    const gap=ring(1.46,6.1,1.36,36.79,0,.09,true);
    const key=ring(1.23,5.75,1.19,37.16,.5,1.44,true);
    const top=ring(.94,5.52,.9,37.32,Math.PI/2,.67,true);
    bridge(root,gap);bridge(gap,key);bridge(key,top);cap(top);
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(vertices,3));
  g.setAttribute('normal',new Float32BufferAttribute(normals,3));
  g.setAttribute('tint',new Float32BufferAttribute(tone,1));
  g.setIndex(indices);g.computeBoundingSphere();
  return g;
}
