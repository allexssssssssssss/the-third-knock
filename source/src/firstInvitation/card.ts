import {BufferGeometry,Float32BufferAttribute,Mesh,MeshStandardMaterial,DoubleSide} from 'three';
import {impression} from './print';

const smooth=(x:number)=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)};
export const press=.00072,half=.00031;

export function card(high:boolean){
 const cols=high?30:24,rows=high?28:22,count=(cols+1)*(rows+1);
 const g=new BufferGeometry(),index:number[]=[];
 const position=new Float32BufferAttribute(new Float32Array(6*count),3);
 const uv=new Float32BufferAttribute(new Float32Array(4*count),2);
 const color=new Float32BufferAttribute(new Float32Array(6*count),3);
 g.setAttribute('position',position);g.setAttribute('uv',uv);g.setAttribute('color',color);
 const v=(i:number,j:number)=>j*(cols+1)+i;
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const a=v(i,j),b=a+cols+1;
  index.push(a,a+1,b,b,a+1,b+1)
 }
 const face=index.length;
 for(let i=0;i<face;i+=3)index.push(index[i]+count,index[i+2]+count,index[i+1]+count);
 const seam=(a:number,b:number)=>index.push(a,a+count,b,b,a+count,b+count);
 for(let i=0;i<cols;i++){seam(i,i+1);seam(v(i+1,rows),v(i,rows))}
 for(let j=0;j<rows;j++){seam(v(cols,j),v(cols,j+1));seam(v(0,j+1),v(0,j))}
 g.setIndex(index);g.addGroup(0,face,0);g.addGroup(face,index.length-face,1);
 const map=impression();
 const front=new MeshStandardMaterial({map,vertexColors:true,roughness:.88});
 const reverse=new MeshStandardMaterial({color:0xe3c89d,vertexColors:true,roughness:.95,side:DoubleSide});
 const mesh=new Mesh(g,[front,reverse]);mesh.name='invitation';
 mesh.userData.frontVertices=count;
 // Resample an eroding margin in the original print, leaving the type in place.
 const cut=new Float64Array(rows+1);
 for(let j=0;j<=rows;j++){
  const h=j/rows;
  cut[j]=2.1+7.7*Math.exp(-((h-.33)**2)/.023)+4.3*Math.exp(-((h-.87)**2)/.01)
   +1.31*Math.sin(2.27*j)+.74*Math.cos(17.3*j)
 }
 function bend(damage:number,pressure:number){
  for(let j=0;j<=rows;j++){
   const y=82*(j/rows-.5),loss=cut[j]*damage;
   for(let i=0;i<=cols;i++){
    const x0=i===6+Math.round(65.4*(cols-6)/146.4)?0:i<6?-81+i*2.6:-65.4+(i-6)*146.4/(cols-6);
    const x=x0+loss*(1-smooth((x0+81)/29)),u=(x+81)/162;
    const dist=x+81-loss,heat=damage*(1-smooth(dist/10)),ash=damage*(1-smooth(dist/4.7));
    const crease=Math.max(0,1-Math.abs(x-10)/7);
    const z=(.0018+.00125*pressure)*(Math.min(0,x)/81)**2+
     .00056*(y/41)**2*(1-smooth((x-10)/23))-.00047*crease-
     press*pressure*smooth((x-6)/30)+.0014*heat*Math.sin(y*.32);
    const a=v(i,j);
    for(let id=a;id<=a+count;id+=count){
     position.setXYZ(id,x*.001,y*.001,z+(id===a?half:-half));
     uv.setXY(id,u,j/rows);
     color.setXYZ(id,(1-.64*heat)*(1-.956*ash),(1-.88*heat)*(1-.94*ash),(1-.93*heat)*(1-.91*ash))
    }
   }
  }
  color.needsUpdate=uv.needsUpdate=position.needsUpdate=true;
  g.computeVertexNormals()
 }
 bend(0,0);g.computeBoundingSphere();g.boundingSphere!.radius+=.006;
 return {mesh,bend,dispose(){g.dispose();map.dispose();front.dispose();reverse.dispose()}}
}
