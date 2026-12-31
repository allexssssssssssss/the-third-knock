import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {SITE} from '../../src/contracts';
import {createMakerMark,markShot} from '../../src/makerMark';
import {chisel} from '../../src/finish/chisel';
import {RAIL_Z_MIN,RAIL_Z_MAX,crownTopLocal} from '../../src/strike/rail';
import {Lens} from '../../src/director/camera';

const [X,Y]=SITE.notch;
type Attribute=T.BufferAttribute|T.InterleavedBufferAttribute;
type Face={p:Attribute;j:number;x:number;z:number;a:number;b:number;c:number;d:number;det:number};

// Independent vertical ray against the current triangles. Bin immutable
// horizontal footprints once and read live heights after each seek.
function surface(...pieces:T.Mesh[]){
 const bins=new Map<number,Face[]>();
 for(const mesh of pieces){
  const p=mesh.geometry.getAttribute('position');
  assert.equal(mesh.geometry.index,null);
  for(let j=0;j<p.count;j+=3){
   const x=p.getX(j),z=p.getZ(j),x1=p.getX(j+1),z1=p.getZ(j+1),x2=p.getX(j+2),z2=p.getZ(j+2);
   const a=x1-x,b=z1-z,c=x2-x,d=z2-z,det=a*d-b*c;
   if(Math.abs(det)<1e-15)continue;
   const tri={j,p,x,z,a,b,c,d,det};
   for(let i=Math.floor(Math.min(x,x1,x2)*1000);i<=Math.floor(Math.max(x,x1,x2)*1000);i++){
    if(!bins.has(i))bins.set(i,[]);
    bins.get(i)!.push(tri)
   }
  }
 }
 return (x:number,z:number)=>{
  let y=-Infinity;
  for(const {j,p,x:x0,z:z0,a,b,c,d,det} of bins.get(Math.floor(x*1000))??[]){
   const s=((x-x0)*d-(z-z0)*c)/det,t=((z-z0)*a-(x-x0)*b)/det;
   if(s< -1e-7||t< -1e-7||s+t>1.0000001)continue;
   y=Math.max(y,(1-s-t)*p.getY(j)+s*p.getY(j+1)+t*p.getY(j+2))
  }
  return y
 }
}
const probes=[[.5,.5,0],[0,.5,.5],[.5,0,.5],[1/3,1/3,1/3],[.85,.075,.075],[.075,.85,.075],[.075,.075,.85]];
for(const q of ['high','low'] as const){
 test(q+' / the edge cuts a continuous V and peels off a single grounded chip',()=>{
  const mark=createMakerMark(q),{scene}=mark;
  const part=(s:string)=>scene.getObjectByName('mark.'+s) as T.Mesh;
  const rail=part('rail'),groove=part('valley'),knife=part('iron'),curl=part('shaving');
  const p=groove.geometry.getAttribute('position'),last=p.array.slice();
  const floor=surface(rail,groove),stock=chisel(RAIL_Z_MIN,RAIL_Z_MAX,q);
  const v=new T.Vector3(),w=new T.Vector3(),tip=part('stroke').position;
  const min:Record<string,number>={};
  const hz=120;
  let maxError=0,deep=0,previous=X+.036;
  function check(o:T.Mesh,t:number){
   if(!o.visible)return;
   const p=o.geometry.getAttribute('position'),ix=o.geometry.index!;
   let margin=min[o.name]??Infinity;
   for(let i=0;i<p.count;i++){
    if(o===knife&&p.getX(i)===0)continue;
    v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);
    // Conservative clearance for skin and grip, including their faces.
    if(o!==knife&&o!==curl)margin=Math.min(margin,v.y-Y-.002);
    else if(v.y<=Y+.022)margin=Math.min(margin,v.y-floor(v.x,v.z))
   }
   if(o===knife||o===curl){
    for(let i=0;i<ix.count;i+=3){
     if(o===knife&&p.getX(ix.getX(i))>.026)continue;
     if(o===curl&&t>1.73)break;
     for(const [a,b,c] of probes){
      v.fromBufferAttribute(p,ix.getX(i)).multiplyScalar(a)
       .addScaledVector(w.fromBufferAttribute(p,ix.getX(i+1)),b)
       .addScaledVector(w.fromBufferAttribute(p,ix.getX(i+2)),c).applyMatrix4(o.matrixWorld);
      if(v.y<=Y+.022)margin=Math.min(margin,v.y-floor(v.x,v.z))
     }
    }
   }
   assert.ok(margin>0,o.name+' through timber at '+t+' '+margin);
   min[o.name]=margin
  }
  const pieces=[knife,curl,...['grasp','palm','cuff','nails','scales','fitting'].map(part)];
  try{
   for(let i=0;i<p.count;i++)assert.ok(Math.abs(p.getY(i)-Y-crownTopLocal(p.getX(i)-X))<.000001);
   for(let i=0;i<=2.4*hz;i++){
    const t=i/hz;mark.apply(t);scene.updateMatrixWorld(true);
    if(t>=.35&&t<=1.59){
     assert.ok(tip.x<previous);previous=tip.x;
     maxError=Math.max(maxError,Math.abs(tip.y-floor(tip.x,tip.z)));
     deep=Math.max(deep,Y+crownTopLocal(tip.x-X)-tip.y);
     if(curl.visible){
      const root=curl.geometry.getAttribute('position');
      assert.ok(v.fromBufferAttribute(root,0).distanceTo(tip)<.00008)
     }
    }
    for(const mesh of pieces)check(mesh,t);
    for(let j=1;j<p.array.length;j+=3){
     if(p.array[j]>last[j]+1e-6)assert.fail('wood reappeared ahead of knife at '+t);
     last[j]=p.array[j]
    }
   }
   assert.ok(deep>.0079&&maxError<1e-6);
   assert.ok(min['mark.grasp']>.01&&min['mark.fitting']>.006);
   for(const [actual,ref] of [[rail,stock.plank],[groove,stock.groove]] as const)
    for(const name of ['position','normal'])assert.deepEqual(actual.geometry.getAttribute(name).array,ref.getAttribute(name).array);
   if(process.env.MARK_REPORT)console.log(JSON.stringify({q,hz,maxError,deep,min}))
  }finally{stock.plank.dispose();stock.groove.dispose();mark.dispose()}
 });

 test(q+' / open cut, HUD margins, reversible pose and resource ownership',()=>{
  const mark=createMakerMark(q),{scene}=mark;
  const list:T.Mesh[]=[],mats=new Set<T.Material>(),geos=new Set<T.BufferGeometry>();
  let count=0,freed=0;
  scene.traverse(o=>{
   if(!(o instanceof T.Mesh))return;
   list.push(o);mats.add(o.material);geos.add(o.geometry);
   count+=(o.geometry.index?.count??o.geometry.getAttribute('position').count)/3
  });
  assert.ok(count<60000&&list.length<=38);
  for(const item of [...mats,...geos])item.addEventListener('dispose',()=>freed++);
  const frozen=(t:number)=>{
   mark.apply(t);scene.updateMatrixWorld(true);
   return list.map(o=>[o.visible,...o.matrixWorld.elements,...(o.name==='mark.valley'||o.name==='mark.shaving'?
     ['position','normal'].map(a=>o.geometry.getAttribute(a).array.slice()):[])])
  };
  const before=frozen(0),cut=frozen(1.132),after=frozen(2.4);
  assert.deepEqual(frozen(.0),before);
  assert.deepEqual(frozen(1.132),cut);
  assert.deepEqual(frozen(17),after);assert.deepEqual(frozen(NaN),before);
  const lens=new Lens(),ray=new T.Raycaster(),dir=new T.Vector3();
  const hand=list.filter(o=>o.name!=='mark.iron'&&o.parent?.name==='mark.stroke');
  const tip=scene.getObjectByName('mark.stroke')!.position;
  for(const [w,h] of [[1280,720],[960,720],[390,844],[320,568]])for(const stable of [false,true]){
   if(stable)assert.deepEqual(markShot(0,true,w/h),markShot(2.4,true,w/h));
   for(const t of [.35,.65,1,1.32,1.56,1.59]){
    mark.apply(t);scene.updateMatrixWorld(true);lens.set(markShot(t,stable,w/h),w,h);
    const p=lens.project(tip.toArray());
    assert.ok(p.on&&p.x>.14&&p.x<.76&&p.y>.31&&p.y<.63,JSON.stringify({t,w,h,p}));
    const eye=lens.camera.position;ray.set(eye,dir.subVectors(tip,eye).normalize());ray.far=eye.distanceTo(tip);
    assert.equal(ray.intersectObjects(hand,false).length,0,'grip hides the point')
   }
  }
  mark.dispose();mark.dispose();mark.apply(1);
  assert.equal(scene.children.length,0);assert.equal(freed,mats.size+geos.size);
  if(process.env.MARK_REPORT)console.log(JSON.stringify({q,triangles:count,calls:list.length,freed}))
 })
}
