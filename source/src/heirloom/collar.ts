import {BufferGeometry,Float32BufferAttribute} from 'three';
import type {Quality} from '../contracts';

/** Rolled brass repair, in mm around the existing walnut. The lower edge
 * follows a pointed tongue. Three separate tapered file cuts sink into
 * the shell itself. The land below each cut stays outside the shaft. */
export function makeCollar(q:Quality){
  const high=q==='high',count=high?48:20;
  const position:number[]=[],work:number[]=[],index:number[]=[];
  const point=(x:number,y:number,z:number,pit:number,burnish:number,stud=0)=>{
    position.push(x*.001,y*.001,z*.001);
    work.push(pit,burnish,stud);
  };
  const strip=(a:number,b:number,n:number)=>{
    for(let i=0;i<n;i++){
      const j=(i+1)%n;
      index.push(a+i,a+j,b+i,b+i,a+j,b+j);
    }
  };
  const angle=.13;
  let rows=0;
  for(let col=0;col<count;col++){
    const u=(col>=count/2?col-count:col)*Math.PI*2/count;
    const a=angle+u;
    const rise=Math.min(1,Math.abs(Math.sin(u*.5))*1.13);
    const hem=148+18*rise+1.6*Math.sin(u);
    const lean=5.7*Math.sin(u)+.45*Math.sin(3*u);
    const hammer=.065*Math.sin(7*u)+.045*Math.sin(13*u+.4);
    let row=0;
    function ring(y:number,r:number,pit=0,polish=0){
      const radius=r+hammer+.048*Math.sin(y*.19+u*5);
      point(Math.sin(a)*radius,y,Math.cos(a)*radius,pit,polish);
      row++;
    }
    ring(hem,15.55,.88);
    ring(hem,17.95,.32);
    ring(hem+.65,18.86,0,1);
    ring(hem+1.8,18.97,0,.76);
    ring(hem+2.55,18.33,.24);
    if(high)ring(hem+3.1,18.22,.55);
    ring(hem+3.9,18.34,.08);
    let shoulder=192;
    for(let i=0;i<3;i++){
      const t=Math.max(0,Math.min(1,(.85+.065*i-Math.abs(u+.055*(i-1)))*3.1));
      const bite=t*t*(3-2*t);
      const y=164.4+i*8.9+lean+(1-bite)*Math.max(0,hem+7-164.4-lean);
      ring(y-2.9,18.42,0,.03);
      if(high)ring(y-2.14,18.42+.23*bite,0,.93*bite);
      ring(y-1.21,18.42-.46*bite,.88*bite);
      ring(y,18.42-1.31*bite,bite);
      ring(y+1.23,18.42-.48*bite,.98*bite);
      ring(y+2.18,18.42+.12*bite,0,.66*bite);
      // Where the tongue rises round the back, keep this transition
      // above the previous row. Otherwise the strip folds into itself.
      shoulder=Math.max(shoulder,y+3);
    }
    ring(shoulder,18.45);
    ring(199.2,18.48);
    if(high)ring(199.8,18.28,.6);
    ring(200.45,18.34,.42);
    ring(201.25,19.28,0,.83);
    ring(202.58,19.63,0,1);
    ring(203.85,19.39,0,.77);
    ring(204.55,18.71,0,.55);
    ring(204.55,15.8,.78);
    rows=row;
  }
  for(let i=0;i<count;i++){
    const a=i*rows,b=((i+1)%count)*rows;
    for(let j=0;j<rows-1;j++)index.push(a+j,b+j,a+j+1,a+j+1,b+j,b+j+1);
  }
  // Peened head, sunk washer and a flattened, hand-hammered crown.
  const n=high?22:12;
  const profile=high?[[4.5,17.45,.95,0],[4.4,18.6,.9,0],[3.77,18.9,.45,.2],
    [3.36,18.75,.91,0],[3.2,19.33,.24,.24],[2.65,20.18,0,.83],[1.46,20.6,0,1]]:
    [[4.5,17.4,.95,0],[4.38,18.67,.9,0],[3.25,18.92,.68,.2],[2.68,20.1,0,.87],[1.42,20.6,0,1]];
  for(const [j,[radius,z,pit,polish]] of profile.entries()){
    const start=position.length/3;
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n;
      const x=Math.cos(a)*radius;
      point(x*Math.cos(angle)+z*Math.sin(angle),193.98+Math.sin(a)*radius,
        z*Math.cos(angle)-x*Math.sin(angle),pit,polish,1);
    }
    if(j)strip(start-n,start,n);
  }
  const cap=position.length/3;
  point(20.64*Math.sin(angle),194,20.64*Math.cos(angle),0,1,1);
  for(let i=0;i<n;i++)index.push(cap-n+i,cap-n+(i+1)%n,cap);
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(position,3));
  g.setAttribute('work',new Float32BufferAttribute(work,3));
  g.setIndex(index);g.computeVertexNormals();g.computeBoundingSphere();
  return g;
}
