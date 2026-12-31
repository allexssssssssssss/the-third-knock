import * as T from 'three';
import {unzlibSync} from 'fflate';
import {type Kit,type Point,pi,tau,cos,sin,ease,mix} from './kit';
import {surface} from './surface';
import {masterCast} from './masterCast';
import {apprenticeCast} from './apprenticeCast';

const w=512,h=256,size=w*h;
const bell=(x:number)=>Math.exp(-x*x);

// Keep all the source photometry and radial measurements in one compact
// packet. No remote loader, external mesh or lighting baked into the scene.
function packet(s:string){
  const bytes=unzlibSync(Uint8Array.from(atob(s),c=>c.charCodeAt(0)));
  const ranges=new Float32Array(size);
  for(let i=0;i<size;i++)ranges[i]=(bytes[i]*256+bytes[i+size])/16;
  return {ranges,dyes:bytes.subarray(2*size)};
}
let stored:ReturnType<typeof packet>[]|undefined;
function scans(){return stored??=[packet(masterCast),packet(apprenticeCast)]}
function prepare(k:Kit){
  const profiles=scans();
  if(k.mats.has('castFace'))return profiles;
  const colours=new Uint8Array(4*size*profiles.length);
  for(const [index,{dyes}] of profiles.entries()){
    for(let i=0,p=index*size*4;i<size;i++){
      colours[p++]=dyes[3*i];colours[p++]=dyes[3*i+1];colours[p++]=dyes[3*i+2];colours[p++]=255;
    }
  }
  const map=new T.DataTexture(colours,w,h*profiles.length);
  map.name='Carpenters • theatre atelier';map.colorSpace=T.SRGBColorSpace;
  map.flipY=false;map.generateMipmaps=true;map.wrapS=T.RepeatWrapping;
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;map.needsUpdate=true;
  for(const [mode,key] of [['skin','castFace'],['locks','castHair']]){
    const m=surface(mode) as T.MeshStandardMaterial;
    m.name='joiners.'+key;m.map=map;
    if(mode==='skin')m.addEventListener('dispose',()=>map.dispose());
    k.mats.set(key,m);
  }
  return profiles;
}
function radial(z:Float32Array,u:number,v:number){
  const x=u*w-.5,y=Math.min(h-1,Math.max(0,v*h-.5));
  const a=Math.floor(x),b=Math.floor(y),i=(a+w)%w,j=(i+1)%w;
  const lo=b*w,hi=Math.min(h-1,b+1)*w;
  return mix(mix(z[lo+i],z[lo+j],x-a),mix(z[hi+i],z[hi+j],x-a),y-b);
}
// In millimetres. The bridge, inner and outer canthus follow the scanned
// cheek. Seat each live eyelid in the same shallow recess on both LODs.
function socket(x:number,dy:number,old:boolean){
  const d=Math.abs(x)-31.5;
  return (old?72:66)-.12*d-.013*d*d+9.4*bell((Math.abs(x)-11)/5)+.031*dy*dy;
}
const elevation=(v:number)=>v+.13/tau*sin(tau*v);
const azimuth=(u:number)=>u+.35/tau*sin(tau*u);
export function carving(k:Kit,old:boolean,name:string){
  const profiles=prepare(k),index=old?0:1,{ranges,dyes}=profiles[index];
  const hi=k.high,n=hi?110:66,m=hi?70:44,part=Math.round(m*.74);
  const face=k.batch(name+'.portrait','castFace','Invented theatre carpenter, retopologised portrait');
  const hair=k.batch(name+'.locks','castHair','Hair and headwear of the same portrait');
  const eye=k.batch(name+'.eyes',old?'eyeOld':'eyeYoung');
  const inclination=old?.023:.057;
  const points:Point[]=[];
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
    const u=azimuth(i/n),v=elevation(j/m),a=(u-.5)*tau,b=(v-.5)*pi;
    const r=radial(ranges,u,v),L=cos(b)*r;
    const x=L*sin(a),y=sin(b)*r;
    let z=L*cos(a)-5;
    if(z>41){
      const dx=Math.abs(x)-31.5,dy=y-6-dx*inclination;
      const seat=(1-ease(Math.abs(dx),16.8,22))*(1-ease(Math.abs(dy),6,12))*ease(z,41,54);
      z=mix(z,socket(x,dy,old)-1.6,seat);
    }
    points.push([x*.001,y*.001,z*.001]);
  }
  // Roll the underside of the mandible into the nape. This removes the
  // stock cut from the shoulder study, leaving the lips and ears intact.
  const rs=n+1;
  for(let pass=0;pass<(hi?5:3);pass++){
    const before=points.slice();
    for(let j=1;j<part;j++)for(let i=0;i<=n;i++){
      const k=j*rs+i,[x,y,z]=before[k];
      const jaw=ease(-y,.045,.071)*(1-ease(z,.062,.101));
      if(jaw===0)continue;
      const t=.8*jaw;
      const q:Point=[x,y,z],left=before[i?k-1:k+n-1],right=before[i<n?k+1:k-n+1];
      for(let f=0;f<3;f++)q[f]=mix(q[f],(left[f]+right[f]+before[k-rs][f]+before[k+rs][f])*.25,t);
      points[k]=q;
    }
  }
  let ymin=0;
  for(const p of points)ymin=Math.min(ymin,p[1]);
  for(const p of points)if(p[1]<0)p[1]*=-.116/ymin;
  const point=(b:typeof face,i:number,j:number)=>{
    const u=azimuth(i/n),v=elevation(j/m);
    return b.vertex(points[j*(n+1)+i],0xffffff,u,(index+v)/profiles.length,1.04);
  };
  // The duplications are UV seams. The two batches share positions and
  // normals along the division at the temples and the back of the cap.
  face.grid(n,part-1,(u,v)=>point(face,Math.round(u*n),Math.round(1+v*(part-1))),true);
  hair.grid(n,m-part-1,(u,v)=>point(hair,Math.round(u*n),Math.round(part+v*(m-part-1))),true);
  const bottom=point(face,n/2,0),top=point(hair,n/2,m);
  for(let i=0;i<n;i++){
    const a=(m-part-1)*(n+1)+i;
    face.idx.push(bottom,i+1,i);hair.idx.push(a,a+1,top);
  }
  const sockets:T.Vector3[]=[];
  for(const sign of [-1,1]){
    const centre=new T.Vector3();
    let weight=0;
    eye.grid(hi?20:14,hi?12:8,(u,v)=>{
      const dx=(u-.5)*40,dy=(v-.5)*26,x=sign*31.5+dx;
      const y=6+sign*dx*inclination+dy;
      const bed=socket(x,dy,old);
      const radius=Math.hypot(dx/18,dy/9.6);
      const z=bed+1.45+1.91*bell(dx/13.8)*bell(dy/7.4)
        -6.6*ease(radius,.88,1.15);
      const q=bell(dx/3.086)*bell(dy/3.086);
      centre.x+=x*q;centre.y+=y*q;centre.z+=z*q;weight+=q;
      // Continue the local skin tone from just below the orbit to the live lid.
      const col=Math.floor((.5+Math.atan2(x,bed+5)/tau)*w);
      const row=Math.floor((.5+Math.atan2(-4+.24*dy,Math.hypot(x,bed+5))/pi)*h);
      const p=3*(col+w*row);
      const colour=dyes[p]*65536+dyes[p+1]*256+dyes[p+2];
      eye.vertex([x*.001,y*.001,z*.001],colour,dx,dy,.87-.22*bell(dy/8)-.13*ease(dy,1,9));
    });
    centre.multiplyScalar(.001/weight);centre.z-=.012;sockets.push(centre);
  }
  const head=face.mount(k.root),crown=hair.mount(head),lids=eye.mount(head);
  // Fade the normals of the buried rim into the cheek. Its cut edge
  // should never catch the window light through the upper eyelid.
  const uv=lids.geometry.getAttribute('uv'),pos=lids.geometry.getAttribute('position');
  const norm=lids.geometry.getAttribute('normal');
  for(let i=0;i<norm.count;i++){
    const x=pos.getX(i)*1000,dx=uv.getX(i),dy=uv.getY(i);
    const slope=.5*(socket(x-1,dy,old)-socket(x+1,dy,old));
    const out=k.tmp.set(slope+.021*dx*bell(dx/15),.026*dy-.04,1).normalize();
    const nor=k.dir.fromBufferAttribute(norm,i).lerp(out,.3+.7*ease(Math.hypot(dx/18,dy/9.6),.4,.9)).normalize();
    norm.setXYZ(i,nor.x,nor.y,nor.z);
  }
  const a=head.geometry.getAttribute('normal'),b=crown.geometry.getAttribute('normal');
  for(let i=0;i<=n;i++){
    const j=(n+1)*(part-1)+i;
    const sum=k.tmp.fromBufferAttribute(a,j).add(k.dir.fromBufferAttribute(b,i)).normalize();
    a.setXYZ(j,sum.x,sum.y,sum.z);b.setXYZ(i,sum.x,sum.y,sum.z);
  }
  return {head,lids,sockets};
}
