import {Mesh,Vector3} from 'three';
import type {Cast} from '../../src/director/actors';

export function shape(cast:Cast){
  const models:Mesh[]=[];
  for(const hand of [cast.hands[0]])hand.root.traverse(o=>{
    if(o instanceof Mesh&&/^finger_.*_skin$|^nail_|^performer_palm$/.test(o.name))models.push(o);
  });
  const stat={checked:0,reversed:0,minCos:1,minAreaRatio:1,maxNormalError:0,
    maxShift:0,maxNormalTurn:0,maxExtraSeam:0,maxSeamAngle:0,worst:''};
  const xyz=(mesh:Mesh)=>mesh.geometry.getAttribute('position');
  const normal=(mesh:Mesh)=>mesh.geometry.getAttribute('normal');
  const old=models.map(o=>new Float32Array(xyz(o).array));
  const norms=models.map(o=>new Float32Array(normal(o).array));
  const a=new Vector3(),b=new Vector3(),u=new Vector3(),v=new Vector3(),z=new Vector3();
  const links:number[][]=[];
  function capture(){
    models.forEach((m,i)=>{old[i].set(xyz(m).array);norms[i].set(normal(m).array)});
    if(links.length)return;
    const palm=models.findIndex(m=>m.name==='performer_palm');
    const cols=xyz(models[palm]).count>1200?16:10;
    for(const n of ['index','thumb','middle','ring','little']){
      const f=models.findIndex(m=>m.name==='finger_'+n+'_skin');
      for(let j=0;j<cols;j++){
        a.fromArray(old[f],3*j);
        let id=0,dist=Infinity;
        for(let i=0;i<old[palm].length;i+=3){
          const d=b.fromArray(old[palm],i).distanceToSquared(a);
          if(d<dist){dist=d;id=i}
        }
        links.push([palm,id,f,3*j,Math.sqrt(dist)]);
      }
    }
  }
  function check(t:number){
    for(let i=0;i<models.length;i++){
      const m=models[i],p=xyz(m).array,n=normal(m).array,idx=m.geometry.index!.array;
      for(let j=0;j<p.length;j+=3){
        const len=u.fromArray(n,j).length();
        if(!Number.isFinite(len+p[j]+p[j+1]+p[j+2]))throw Error('Nonfinite at '+t);
        stat.maxNormalError=Math.max(stat.maxNormalError,Math.abs(len-1));
        stat.maxNormalTurn=Math.max(stat.maxNormalTurn,u.distanceTo(v.fromArray(norms[i],j)));
        stat.maxShift=Math.max(stat.maxShift,a.fromArray(old[i],j).distanceTo(b.fromArray(p,j))*1000);
      }
      for(let j=0;j<idx.length;j+=3){
        const x=3*idx[j],y=3*idx[j+1],w=3*idx[j+2];
        a.fromArray(old[i],x);
        u.fromArray(old[i],y).sub(a).cross(z.fromArray(old[i],w).sub(a));
        b.fromArray(p,x);
        v.fromArray(p,y).sub(b).cross(z.fromArray(p,w).sub(b));
        const l=u.length(),r=v.length();
        if(l===0)continue;
        const cos=u.dot(v)/(l*r);
        stat.checked++;
        if(!(cos>0))stat.reversed++;
        if(cos<stat.minCos){stat.minCos=cos;stat.worst=m.name+' '+j/3+' @ '+t}
        stat.minAreaRatio=Math.min(stat.minAreaRatio,r/l);
      }
    }
    for(const [p,i,f,j] of links){
      const delta=a.fromArray(xyz(models[p]).array,i).sub(u.fromArray(old[p],i));
      const other=b.fromArray(xyz(models[f]).array,j).sub(v.fromArray(old[f],j));
      stat.maxExtraSeam=Math.max(stat.maxExtraSeam,1000*delta.distanceTo(other));
      stat.maxSeamAngle=Math.max(stat.maxSeamAngle,a.fromArray(normal(models[p]).array,i)
        .angleTo(b.fromArray(normal(models[f]).array,j))*180/Math.PI);
    }
  }
  return {stat,capture,check,models};
}
