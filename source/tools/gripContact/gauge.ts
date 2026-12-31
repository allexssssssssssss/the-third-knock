import {Matrix4,Mesh,Vector3,type Object3D} from 'three';
import assert from 'node:assert/strict';
type Line={y:number,end:number,r:number,slope:number,kind:string};
export type Hit={gap:number,x:number,y:number,z:number,kind:string,triangle:number};
export function empty():Hit{return {gap:99,x:0,y:0,z:0,kind:'far',triangle:-1}}

// Independent offline narrow phase. Recover the actual lathed surfaces
// at the +Z seam, then split each posed triangle by axial break planes
// and facet boundaries. On every resulting piece the signed clearance
// to the corresponding polygon plane is affine, so test all its corners.
export function gauge(staff:Object3D){
  const sections:Line[]=[];
  const levels=new Set<number>(),az=new Set<number>();
  for(const kind of ['brass','walnut','wrap']){
    const g=(staff.getObjectByName('baton_'+kind) as Mesh).geometry;
    const p=g.getAttribute('position'),id=g.index?.array;
    const seen=new Set<string>();
    for(let i=0;i<p.count;i++)if(kind==='wrap')az.add(Math.round(((Math.atan2(p.getX(i),p.getZ(i))+Math.PI*2)%(Math.PI*2))*1e5)%628319);
    for(let i=0;i<(id?.length??p.count);i+=3)for(let k=0;k<3;k++){
      const a=i+k,b=i+(k+1)%3;
      let j=id?id[a]:a,l=id?id[b]:b;
      if(p.getY(j)>p.getY(l))[j,l]=[l,j];
      if(Math.abs(p.getX(j))+Math.abs(p.getX(l))>1e-7||Math.min(p.getZ(j),p.getZ(l))<=0)continue;
      const y=p.getY(j)*1000,end=p.getY(l)*1000,r=p.getZ(j)*1000,r1=p.getZ(l)*1000;
      const key=[y,end,r,r1].join('/');
      if(y===end||end<94||y>530||seen.has(key))continue;
      seen.add(key);levels.add(y);levels.add(end);
      sections.push({y,end,r,slope:(r1-r)/(end-y),kind});
    }
  }
  const n=az.size,step=Math.PI*2/n;
  assert(n===28||n===16);
  const sx=Array.from({length:n},(_,i)=>Math.sin((i+.5)*step)/Math.cos(step/2));
  const sz=Array.from({length:n},(_,i)=>Math.cos((i+.5)*step)/Math.cos(step/2));
  const planes=Array.from({length:n/2},(_,i)=>[Math.cos(step*i),-Math.sin(step*i)]);
  const sorted=[...levels].sort((a,b)=>a-b);
  const bins=Array.from({length:531},(_,i)=>sections.filter(s=>s.end>=i&&s.y<i+1));
  assert(bins[402].some(s=>s.r>18.99&&s.kind==='brass'));
  const inv=new Matrix4(),m=new Matrix4();
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),u=new Vector3(),w=new Vector3();
  const pts:Vector3[]=[];
  let hard=empty(),soft=empty(),wood=empty(),ti=0;
  let external=Infinity;
  function point(x:number,y:number,z:number){
    if(y<95||y>530)return;
    const i=(Math.floor(Math.atan2(x,z)/step)+n)%n;
    const rho=x*sx[i]+z*sz[i];
    for(const s of bins[Math.floor(y)]){
      if(y<s.y||y>s.end)continue;
      const gap=rho-s.r-s.slope*(y-s.y);
      const old=s.kind==='wrap'?soft:hard;
      if(gap<old.gap)Object.assign(old,{gap,x,y,z,kind:s.kind,triangle:ti});
      if(s.kind==='walnut'&&gap<wood.gap)Object.assign(wood,{gap,x,y,z,kind:s.kind,triangle:ti});
    }
  }
  function meridians(p:Vector3,q:Vector3){
    for(let i=0;i<planes.length;i++){
      const [x,z]=planes[i],d=p.x*x+p.z*z,e=q.x*x+q.z*z;
      if(d*e>=0)continue;
      const f=d/(d-e);
      point(p.x+(q.x-p.x)*f,p.y+(q.y-p.y)*f,p.z+(q.z-p.z)*f);
    }
  }
  function scan(mesh:Mesh){
    hard=empty();soft=empty();wood=empty();
    const g=mesh.geometry,p=g.getAttribute('position'),id=g.index!.array;
    m.multiplyMatrices(inv,mesh.matrixWorld);
    for(let j=0;j<p.count;j++){
      const t=pts[j]??(pts[j]=new Vector3());
      t.fromBufferAttribute(p,j).applyMatrix4(m).multiplyScalar(1000);
    }
    for(let j=0;j<id.length;j+=3){
      ti=j/3;
      a.copy(pts[id[j]]);b.copy(pts[id[j+1]]);c.copy(pts[id[j+2]]);
      const dx=Math.max(0,Math.min(a.x,b.x,c.x),-Math.max(a.x,b.x,c.x));
      const dz=Math.max(0,Math.min(a.z,b.z,c.z),-Math.max(a.z,b.z,c.z));
      const min=Math.min(a.y,b.y,c.y),max=Math.max(a.y,b.y,c.y);
      const r2=dx*dx+dz*dz;
      // The collar and both ends lie outside the grip interval.
      if(min<234||max>500){
        const dr=Math.max(0,Math.sqrt(r2)-24);
        external=Math.min(external,Math.hypot(dr,Math.max(0,min-204.56)),Math.hypot(dr,Math.max(0,530-max)));
      }
      if(r2>27*27||max<95||min>530)continue;
      assert(r2>1,'axis inside bounding box');
      point(a.x,a.y,a.z);point(b.x,b.y,b.z);point(c.x,c.y,c.z);
      meridians(a,b);meridians(b,c);meridians(c,a);
      let lo=a,mid=b,hi=c;
      if(lo.y>mid.y)[lo,mid]=[mid,lo];
      if(mid.y>hi.y)[mid,hi]=[hi,mid];
      if(lo.y>mid.y)[lo,mid]=[mid,lo];
      for(const y of sorted){
        if(y<=min)continue;
        if(y>=max)break;
        u.lerpVectors(lo,hi,(y-min)/(max-min));
        if(y<=mid.y)w.lerpVectors(lo,mid,(y-min)/(mid.y-min));
        else w.lerpVectors(mid,hi,(y-mid.y)/(max-mid.y));
        u.y=w.y=y;
        point(u.x,y,u.z);point(w.x,y,w.z);meridians(u,w);
      }
    }
    return {hard,soft,wood};
  }
  return {scan,begin(){external=Infinity;inv.copy(staff.matrixWorld).invert()},outer:()=>external};
}
