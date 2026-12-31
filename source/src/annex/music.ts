import {BufferAttribute,Color,type BufferGeometry} from 'three';
import {inflateSync} from 'fflate';
import {cast} from './musicData';

const signed=(q:number)=>(q>>>1)^-(q&1);
const fold=(x:number,y:number)=>(x<0?-1:1)*(1-Math.abs(y));

// One watertight anonymous plaster study. Decode directly into the existing
// pivot, so the shared plaster finish, collapse and disposal paths stay intact.
export function music(g:BufferGeometry,x:number,z:number,plaster:number){
  const raw=atob(cast),bytes=new Uint8Array(raw.length);
  for(let i=0;i<bytes.length;i++)bytes[i]=raw.charCodeAt(i);
  const data=inflateSync(bytes);
  const n=data[0]+256*data[1],faces=2*n-4,links=2+9*n;
  const index=new Uint16Array(3*faces),local=new Int16Array(3*n);
  const points=new Float32Array(3*n),color=new Float32Array(3*n),normal=new Float32Array(3*n);
  const base=new Color(plaster);
  for(let i=0;i<n;i++){
    const j=i+2,k=3*i;
    for(let d=0;d<3;d++)local[k+d]=signed(data[j+d*n]+256*data[j+(d+3)*n]);
    const a=data[j+6*n]/127.5-1,b=data[j+7*n]/127.5-1,c=1-Math.abs(a)-Math.abs(b);
    const u=c<0?fold(a,b):a,v=c<0?fold(b,a):b,len=Math.sqrt(u*u+v*v+c*c);
    normal[k]=u/len;normal[k+1]=v/len;normal[k+2]=c/len;
    const shade=data[j+8*n]/200;
    color[k]=base.r*shade;color[k+1]=base.g*shade;color[k+2]=base.b*shade;
  }
  // Each newly reached face shares a reversed edge with its parent. Zero
  // skips a visited face, one predicts a fresh point, higher tags reuse a
  // vertex. Reconstruct entirely in integer space before applying the seat.
  index.set([0,1,2]);
  let vertices=3,tail=3,edge=links;
  for(let i=0;i<tail;i+=3)for(let j=i?1:0;j<3;j++){
    const tag=data[edge]+256*data[edge+2*faces+1];
    edge++;
    if(!tag)continue;
    const u=index[i+j],v=index[i+(j+1)%3],w=index[i+(j+2)%3];
    index[tail++]=v;index[tail++]=u;
    if(tag===1){
      const t=vertices++;
      for(let d=0;d<3;d++)local[3*t+d]+=local[3*u+d]+local[3*v+d]-local[3*w+d];
      index[tail++]=t;
    }else index[tail++]=w+signed(tag-2);
  }
  for(let i=0;i<local.length;i+=3){
    points[i]=x+local[i]/16384;
    points[i+1]=1.462+local[i+1]/16384;
    points[i+2]=z+local[i+2]/16384;
  }
  g.setIndex(new BufferAttribute(index,1));
  g.setAttribute('position',new BufferAttribute(points,3));
  g.setAttribute('normal',new BufferAttribute(normal,3));
  g.setAttribute('color',new BufferAttribute(color,3));
  g.setAttribute('uv',new BufferAttribute(new Float32Array(2*n),2));
  g.computeBoundingBox();g.computeBoundingSphere();
}
