import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createProtectionMaterials,disposeProtectionMaterials} from '../../src/protection/materials';
import {buildWater,PUMP_STROKE_FREQ_HZ} from '../../src/protection/water';
import {createStageWatch} from '../../src/stageWatch';
import {createPumpTailor} from '../../src/pumpTailor';

const v=()=>new T.Vector3();
const clothes=['torso','face','uarm_L','uarm_R','farm_L','farm_R'];
const sides=['L','R'] as const;
const xyz=(m:T.Mesh,i:number)=>v().fromBufferAttribute(m.geometry.attributes.position,i).applyMatrix4(m.matrixWorld);
const direction=(m:T.Mesh,i:number)=>v().fromBufferAttribute(m.geometry.attributes.normal,i).transformDirection(m.matrixWorld);

// Examine actual indexed faces. Reversals in a deeply bent armhole or
// compressed cuff can hide behind otherwise matching seam positions.
function fabric(g:T.BufferGeometry){
  const index=g.index!,p=g.attributes.position,n=g.attributes.normal;
  assert.ok(index&&g.attributes.color.count===p.count);
  const a=v(),b=v(),c=v(),face=v(),mean=v();
  let area=Infinity,dot=1;
  for(let i=0;i<index.count;i+=3){
    const x=index.getX(i),y=index.getX(i+1),z=index.getX(i+2);
    a.fromBufferAttribute(p,x);
    b.fromBufferAttribute(p,y).sub(a);
    c.fromBufferAttribute(p,z).sub(a);
    face.crossVectors(b,c);
    area=Math.min(area,face.length()*.5);
    mean.fromBufferAttribute(n,x).add(b.fromBufferAttribute(n,y)).add(c.fromBufferAttribute(n,z));
    dot=Math.min(dot,face.normalize().dot(mean)/3);
  }
  assert.ok(area>1e-7&&dot>0,g.name+' min area '+area+' m², winding '+dot);
}

// Trace from the outside towards the true leather cuff, on the same
// cross-section as each point along the turned-in edge of the sleeve.
function cuff(arm:T.Mesh,glove:T.Mesh,count:number){
  const ray=new T.Raycaster(),toHand=glove.matrixWorld.clone().invert();
  const base=arm.geometry.attributes.position.count-count;
  let margin=Infinity;
  for(let i=0;i<count;i++){
    const p=xyz(arm,base+i),radial=p.clone().applyMatrix4(toHand).setX(0).transformDirection(glove.matrixWorld);
    const start=p.clone().addScaledVector(radial,.025);
    ray.set(start,radial.negate());
    const hit=ray.intersectObject(glove,false)[0];
    assert.ok(hit);
    margin=Math.min(margin,.025-hit.distance);
  }
  assert.ok(margin>.0005,'minimum cuff tuck '+margin);
}

function eyes(g:T.BufferGeometry){
  const out:number[]=[],c=new T.Color(),p=v(),n=v();
  for(let i=0;i<g.attributes.color.count;i++){
    const k=c.fromBufferAttribute(g.attributes.color,i).getHex();
    if(k===0x1e1816||k===0xcfbda8)out.push(k,...p.fromBufferAttribute(g.attributes.position,i).toArray(),
      ...n.fromBufferAttribute(g.attributes.normal,i).toArray());
  }
  assert.ok(out.length>700);
  return out;
}

for(const q of ['low','high'] as const)test('C66 | fitted smock, bent elbows, turned cuffs and restoration | '+q,t=>{
  const mats=createProtectionMaterials(q),pump=buildWater(mats,q),rocker=pump.pumpRocker;
  const watch=createStageWatch(rocker.parent as T.Group,rocker,q),root=watch.root;
  const costume=createPumpTailor(root,q);
  const part=(name:string)=>root.getObjectByName('ff_left_'+name) as T.Mesh;
  const sleeveCount=q==='high'?16:12;
  function seek(t:number,effort=1,attendance=1){
    pump.apply(true,t,.52,effort,0,false);
    watch.apply(t,effort,attendance);
    pump.group.updateMatrixWorld(true);
  }
  try{
    assert.equal(createPumpTailor(root,q),costume);
    seek(.435);
    const nodes:T.Mesh[]=[];
    root.traverse(o=>{if(o instanceof T.Mesh)nodes.push(o)});
    const surfaces=nodes.map(o=>o.material);
    const triangles=()=>nodes.reduce((sum,o)=>sum+(o.geometry.index??o.geometry.attributes.position).count/3,0);
    const total=triangles();
    assert.ok(nodes.length<=16&&total<=(q==='high'?12000:8500));
    const tailored=clothes.map(s=>part(s).geometry),hands=sides.map(s=>part('hand_'+s+'_mesh').geometry);
    const face=eyes(part('face').geometry);
    for(const g of tailored)fabric(g);

    const shirt=part('torso');
    const rim=Array.from({length:shirt.geometry.attributes.position.count},(_,i)=>xyz(shirt,i));
    const stitches=sides.map(s=>Array.from({length:sleeveCount},(_,i)=>{
      const p=xyz(part('uarm_'+s),i);
      const k=rim.findIndex(pt=>pt.distanceTo(p)<1e-6);
      assert.ok(k>=0);
      return k;
    }));
    function check(down:boolean,measure:boolean){
      for(let j=0;j<sides.length;j++){
        const side=sides[j],up=part('uarm_'+side),low=part('farm_'+side),hand=part('hand_'+side+'_mesh');
        const joint=up.geometry.attributes.position.count-sleeveCount;
        assert.equal(hand.geometry,hands[j]);
        for(let i=0;i<stitches[j].length;i++){
          assert.ok(xyz(up,i).distanceTo(xyz(shirt,stitches[j][i]))<1e-6);
          assert.ok(xyz(up,joint+i).distanceTo(xyz(low,i))<1e-6);
          assert.ok(direction(up,joint+i).distanceTo(direction(low,i))<1e-6);
        }
        if(down){
          const end=new T.Vector3(-.88,.06,j?.14:-.14).applyMatrix4(rocker.matrixWorld);
          assert.ok(end.distanceTo(hand.getWorldPosition(v()))<1e-6);
        }
        if(measure){
          fabric(up.geometry);fabric(low.geometry);
          cuff(low,hand,sleeveCount);
        }
      }
    }
    for(let i=0;i<=48;i++){
      seek(i/(48*PUMP_STROKE_FREQ_HZ));
      check(true,i%6===0);
    }
    for(const t of [.2174,.6522])for(const u of [.02,.15,.37,.51,.67,.81,.98,1]){
      seek(t,1,u);
      check(u===1,true);
    }
    function snapshot(){
      return tailored.map(g=>[g.attributes.position.array.slice(),g.attributes.normal.array.slice()]);
    }
    for(const u of [.28,.91,1]){
      seek(.48,0,u);const then=snapshot();
      seek(.2174);seek(.6522);seek(0,0,0);assert.equal(root.visible,false);
      seek(.48,0,u);assert.deepEqual(snapshot(),then);
      costume.apply();assert.deepEqual(snapshot(),then);
    }

    // Teardown restores the exact host buffers, even on a second installation.
    let freed=0;
    for(const g of tailored)g.addEventListener('dispose',()=>freed++);
    costume.dispose();costume.dispose();costume.apply();
    assert.equal(freed,6);
    const old=clothes.map(s=>part(s).geometry);
    let bytes=0,dynamic=0;
    for(const g of tailored){
      bytes+=g.index!.array.byteLength;
      for(const a of Object.values(g.attributes) as T.BufferAttribute[]){
        bytes+=a.array.byteLength;
        if(a.usage===T.DynamicDrawUsage)dynamic+=a.array.byteLength;
      }
    }
    t.diagnostic(JSON.stringify({q,meshes:nodes.length,oldTriangles:triangles(),triangles:total,bytes,dynamic}));
    for(let i=0;i<old.length;i++)assert.notEqual(old[i],tailored[i]);
    assert.deepEqual(eyes(old[1]),face);
    const again=createPumpTailor(root,q);
    again.apply();
    try{
      const fixed=nodes.map(o=>o.matrixWorld.clone());
      again.apply();root.updateMatrixWorld(true);
      for(let i=0;i<nodes.length;i++){
        assert.equal(nodes[i].material,surfaces[i]);
        assert.ok(nodes[i].matrixWorld.equals(fixed[i]));
      }
      check(true,true);
    }finally{again.dispose()}
    for(let i=0;i<clothes.length;i++)assert.equal(part(clothes[i]).geometry,old[i]);
  }finally{
    watch.dispose();watch.dispose();
    for(const g of pump.geometries)g.dispose();
    disposeProtectionMaterials(mats);
  }
});
