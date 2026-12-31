import {BufferGeometry,Float32BufferAttribute} from 'three';

type P=[number,number,number];
/** A piece of moulded plaster. Unequal fractures expose the darker backing
 * below the worn lime finish. The solver still owns the metre-sized envelope. */
export function plasterShard(){
 const outline:[number,number][]=[
  [.5,-.19],[.371,.188],[.272,.165],[.174,.316],[-.16,.5],
  [-.436,.115],[-.405,.005],[-.5,-.049],[-.31,-.436],[.067,-.5]
 ];
 const n=outline.length,points:P[]=[],tones:P[]=[];
 const layers:P[][]=[[],[],[]];
 for(let i=0;i<n;i++){
  const [x,z]=outline[i],r=.77+.14*Math.sin(i*17);
  layers[0].push([x*r,-.5+((i%3)*.033),z*r]);
  layers[1].push([x,.11+.14*Math.cos(i*15),z]);
  layers[2].push([x*(.96-.034*(i%3)),i%2?.5:.413,z*(.88+.06*(i%3))])
 }
 const face=(a:P,b:P,c:P,t:number)=>{
  points.push(a,b,c);
  const k:P=[t,t*(.79+.2*t),t*(.68+.26*t)];
  tones.push(k,k,k)
 };
 for(let i=0;i<n;i++){
  const j=(i+1)%n,[base,core,cap]=layers;
  face([-.06,-.435,-.07],base[i],base[j],.23+.065*(i%3));
  face([-.03,.46,-.05],cap[j],cap[i],.69+.086*Math.cos(i*1.65));
  for(let band=0;band<2;band++){
   const lo=layers[band],hi=layers[band+1],tone=.33+.22*band+.08*Math.sin(i*8);
   face(lo[i],hi[i],lo[j],tone);
   face(lo[j],hi[i],hi[j],tone+.048)
  }
 }
 const g=new BufferGeometry();
 g.setAttribute('position',new Float32BufferAttribute(points.flat(),3));
 g.setAttribute('color',new Float32BufferAttribute(tones.flat(),3));
 g.setAttribute('uv',new Float32BufferAttribute(points.flatMap(([x,,z])=>[.5+x,.5+z]),2));
 g.computeVertexNormals();
 return g
}
