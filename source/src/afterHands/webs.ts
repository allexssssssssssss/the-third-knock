import type {BufferGeometry} from 'three';
import type {Quality} from '../contracts';
import {ease} from '../director/math';

// Each piece arrives with a duplicate ring. Join those indices before
// fairing the fleshy root of the thumb and the creases at the knuckles.
// The bony end of a finger, pad, nail and wrist outline never move.
export function webs(g:BufferGeometry,segments:BufferGeometry[],q:Quality){
 const width=q==='high'?16:10,steps=q==='high'?4:3;
 const p=g.attributes.position,rest=g.attributes.actorRest,faces=g.index!;
 const offsets=[0];
 for(const s of segments)offsets.push(offsets.at(-1)!+s.attributes.position.count);
 const remap=new Uint16Array(p.count);
 for(let i=0;i<remap.length;i++)remap[i]=i;
 const ends=offsets[6],crown=ends-width*(4+steps);
 for(let i=0;i<5;i++){
  const j=i===4?ends-width:crown+i*width;
  for(let k=0;k<width;k++)remap[j+k]=offsets[i]+k
 }
 for(let i=0;i<4*width;i++)remap[offsets[5]+i]=offsets[7]-4*width+i;
 const active:number[]=[],weight=new Float32Array(ends),degree=new Uint8Array(ends);
 const sums=new Float32Array(ends*3);
 for(let i=0;i<ends;i++){
  if(i<offsets[4]){
   for(let j=0;j<4;j++)if(i<offsets[j+1]){
    weight[i]=.41*(1-ease(.04,.19,(i-offsets[j])/(offsets[j+1]-offsets[j])));break
   }
  }else if(i<offsets[5]){
   weight[i]=.69*(1-ease(.14,.41,(i-offsets[4])/(offsets[5]-offsets[4])))
  }else{
   const y=rest.getY(i),x=rest.getX(i);
   weight[i]=Math.max(.4*ease(.05,.074,y),.6*ease(-.015,-.03,x)*ease(.001,.016,y))
  }
 }
 for(let i=0;i<faces.count;i+=3){
  const a=remap[faces.getX(i)],b=remap[faces.getX(i+1)],c=remap[faces.getX(i+2)];
  faces.setXYZ(i,a,b,c);
  if(weight[a]){active.push(3*a,3*b,3*c);degree[a]+=2}
  if(weight[b]){active.push(3*b,3*c,3*a);degree[b]+=2}
  if(weight[c]){active.push(3*c,3*a,3*b);degree[c]+=2}
 }
 const coords=p.array;
 for(let k=0;k<4;k++){
  sums.fill(0);
  for(let i=0;i<active.length;i+=3){
   const a=active[i],b=active[i+1],c=active[i+2];
   for(let j=0;j<3;j++)sums[a+j]+=coords[b+j]+coords[c+j]
  }
  for(let i=0;i<ends;i++)if(degree[i]){
   for(let j=3*i;j<3*i+3;j++)coords[j]+=weight[i]*(sums[j]/degree[i]-coords[j])
  }
 }
 g.computeVertexNormals()
}
