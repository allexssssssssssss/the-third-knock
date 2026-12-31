import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createJoiners} from '../../src/joiners';

type Face={triangle:T.Triangle;bounds:T.Box3};
const V=T.Vector3;
function faces(m:T.Mesh,range?:[number,number],clip?:T.Box3){
  const p=m.geometry.getAttribute('position'),ix=m.geometry.index!,out:Face[]=[];
  const points=Array.from({length:p.count},(_,i)=>new V().fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld));
  const bounds=new T.Box3();
  for(let i=0;i<ix.count;i+=3){
    const v=ix.getX(i);
    if(range&&(v<range[0]||v>=range[1]))continue;
    const a=points[v],b=points[ix.getX(i+1)],c=points[ix.getX(i+2)];
    bounds.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c);
    if(clip&&!clip.intersectsBox(bounds))continue;
    out.push({bounds:bounds.clone(),triangle:new T.Triangle(a,b,c)});
  }
  return out;
}
function crossing(left:Face[],right:Face[]){
  const ray=new T.Ray(),hit=new V();
  const edge=(a:T.Vector3,b:T.Vector3,t:T.Triangle)=>{
    ray.origin.copy(a);ray.direction.subVectors(b,a);
    if(!ray.intersectTriangle(t.a,t.b,t.c,false,hit))return false;
    const d=hit.distanceToSquared(a);
    return d>1e-16&&d<ray.direction.lengthSq()-1e-16;
  };
  const pierces=(p:T.Triangle,q:T.Triangle)=>edge(p.a,p.b,q)||edge(p.b,p.c,q)||edge(p.c,p.a,q);
  for(const a of left)for(const b of right){
    if(!a.bounds.intersectsBox(b.bounds))continue;
    if(pierces(a.triangle,b.triangle)||pierces(b.triangle,a.triangle))return true;
  }
  return false;
}
function clear(m:T.Mesh,n:T.Mesh,t:number){
  const a=new T.Box3().setFromObject(m,true),b=new T.Box3().setFromObject(n,true);
  if(!a.intersectsBox(b))return;
  assert.ok(!crossing(faces(m,undefined,b),faces(n,undefined,a)),m.name+' intersects '+n.name+' at '+t);
}

for(const quality of ['high','low'] as const){
 test(quality+' / knuckles, cast clearance, return, tactile inspection and answer',()=>{
  const {root,apply,dispose}=createJoiners(quality);
  const part=(id:string)=>root.getObjectByName(id) as T.Mesh<T.BufferGeometry,T.Material>;
  const check=part('gauge.R.hand'),plane=part('plane'),rail=part('stock');
  const top=new T.Box3().setFromObject(rail,true).max.y;
  const tip=new V(),rest=new V();
  try{
    const arms=['planeMan.R','planeMan.L','gauge.R','gauge.L'].map(id=>{
      const palm=part(id+'.hand'),fore=part(id+'.forearm');
      const a=palm.geometry.attributes,c=fore.geometry.attributes;
      const n=quality==='high'?24:16;
      for(let j=0;j<=n;j++){
        assert.equal(tip.fromBufferAttribute(a.color,j).distanceToSquared(
          rest.fromBufferAttribute(c.color,fore.userData.seam+j)),0,id+' colour seam');
        assert.ok(tip.fromBufferAttribute(a.normal,j).angleTo(rest.fromBufferAttribute(a.normal,j+n+1))<.13,
          id+' wrist ridge');
      }
      // The roots merge inside the palm. The visible phalanges must
      // not pass through the neighbouring finger during the grasp.
      const fingers=(palm.userData.digits as [number,number][]).map(([i,j])=>faces(palm,[i+.2*(j-i),j]));
      for(let i=0;i<fingers.length;i++)for(let j=0;j<i;j++)
        assert.ok(!crossing(fingers[i],fingers[j]),id+' crossed digits '+[i,j]);
      return {palm,fore,last:fore.position.clone(),base:palm.geometry.getAttribute('position').array.slice()};
    });
    // In local coat space the shirt used to emerge through the folds
    // at ±75–85 mm. Probe the actual first visible surface and its dye.
    const ray=new T.Raycaster();
    for(const name of ['planeMan','gauge']){
      const coat=part(name+'.coat'),cloth=new T.Mesh(coat.geometry,coat.material);
      for(const x of [-80,-76,-70,-40,0,40,70,76,80])for(const y of [456,462,466,472,479,486,492]){
        ray.ray.origin.set(.001*x,.001*y,.30);
        const face=ray.intersectObject(cloth,false)[0].face!;
        const colour=cloth.geometry.attributes.color;
        for(const k of [face.a,face.b,face.c]){
          const dye=colour.getX(k)/colour.getY(k);
          assert.ok(dye>(name==='planeMan'?4.5:1.12),name+' exposed shirt '+[x,y,dye]);
        }
      }
    }
    let touched=0,reach=Infinity,finish=-Infinity,relief=0,bend=0,elbowSpeed=0,toolGap=Infinity;
    const jaw=new T.Matrix4();
    for(let i=0;i<=960;i++){
      const t=i/120;
      apply(t);
      for(const {fore,last,palm,base} of arms){
        elbowSpeed=Math.max(elbowSpeed,fore.position.distanceTo(last)*120);
        last.copy(fore.position);
        const p=palm.geometry.getAttribute('position') as T.BufferAttribute;
        if(i===294){
          const range=p.updateRanges[0];
          if(palm.name.startsWith('planeMan')){
            assert.equal(p.updateRanges.length,1);
            assert.ok(range.count<p.count,'full upload on grip');
          }
          for(let j=0;j<p.count;j++){
            const d=p.getY(j)-base[j*3+1];
            if(base[j*3+1]<.016)assert.equal(d,0,'pad moved');
            if(d!==0)assert.ok(range&&3*j+1>=range.start&&3*j+1<range.start+range.count);
            relief=Math.max(relief,d);
          }
        }
      }
      if(i%30===0)for(const id of ['planeMan','gauge']){
        const head=part(id+'.portrait'),coat=part(id+'.coat');
        jaw.copy(coat.matrixWorld).invert().multiply(head.matrixWorld);
        const p=head.geometry.getAttribute('position');
        let lowest=Infinity;
        for(let j=0;j<p.count;j++){
          tip.fromBufferAttribute(p,j);
          if(tip.y<-.060&&tip.z>.035&&Math.abs(tip.x)<.045)
            lowest=Math.min(lowest,tip.applyMatrix4(jaw).y);
        }
        assert.ok(lowest>.534&&Number.isFinite(lowest),id+' tucked chin at '+t);
        for(const side of ['.R','.L'])clear(part(id+side+'.forearm'),coat,t);
      }
      if(t>=5.03&&t<=5.48)for(const a of ['sleeve','forearm','hand'])for(const b of ['sleeve','forearm','hand'])
        clear(part('planeMan.L.'+a),part('gauge.R.'+b),t);
      if(t>=4.94&&t<=7.80){
        const blade=new T.Box3().setFromObject(plane,true),p=check.geometry.getAttribute('position');
        let on=false;
        for(let j=0;j<p.count;j++){
          tip.fromBufferAttribute(p,j).applyMatrix4(check.matrixWorld);
          toolGap=Math.min(toolGap,blade.distanceToPoint(tip));
          // The middle of the actual cut band, clear of the shader's
          // feathered edge, with the plane already out of the way.
          const cut=rail.material.userData.cut;
          if(cut.z>.99&&cut.y===2&&Math.abs(tip.y-top)<.00035&&Math.abs(tip.z+.05)<.020&&
            tip.x<cut.x-.011&&tip.x>-.89)on=true;
        }
        if(on){
          touched++;
          reach=Math.min(reach,check.position.x);finish=Math.max(finish,check.position.x);
        }
        if(t>5.78&&t<6.45)assert.ok(on,'inspection misses the cut '+t);
      }
      if(t>=6.33&&t<=6.82){
        const head=part('gauge.portrait');
        if(i===760)rest.set(0,0,1).transformDirection(head.matrixWorld);
        if(i>760)bend=Math.max(bend,rest.y-tip.set(0,0,1).transformDirection(head.matrixWorld).y);
      }
    }
    assert.ok(touched>84&&finish-reach>.06,'no tactile pass');
    assert.ok(relief>.001&&relief<.0035,'no load on gripping hand');
    assert.ok(toolGap>.10,'master too close to plane');
    assert.ok(elbowSpeed<1.6,'elbow jump');
    assert.ok(bend>.08,'master has not answered');
    for(const [a,b] of [[.28,1.19],[2.07,2.89],[3.75,4.94]]){
      apply((a+b)/2);assert.equal(plane.rotation.z,0);
      apply(b+.21);assert.ok(plane.rotation.z>.025,'flat return');
      const curl=part('curl.0'),v=curl.geometry.getAttribute('position');
      apply(b-.408+.17);assert.ok(curl.visible);
      assert.ok(Math.abs(v.getX(0)-v.getX(2*(v.count/3)))>.003,'curl has no spin');
    }
    if(process.env.C69_GESTURE)console.log(JSON.stringify({quality,touched,reach,finish,relief,elbowSpeed,toolGap,bend}));
  }finally{dispose()}
 });
}
