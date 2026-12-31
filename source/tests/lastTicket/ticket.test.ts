import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Mesh,ShaderMaterial,type BufferAttribute,type Group,type Material} from 'three';
import {BLOWS} from '../../src/director/score';
import {measure,rig} from './study';

// Compare actual contents, including hidden actors and rig transforms.
// Ignore generated UUIDs and redundant GPU upload counters.
function state(root:Group){
  const hash=createHash('sha256');
  function add(p:BufferAttribute){
    hash.update(new Uint8Array(p.array.buffer,p.array.byteOffset,p.array.byteLength));
  }
  root.updateMatrixWorld(true);
  root.traverse(o=>{
    hash.update(JSON.stringify([o.name,o.visible,o.matrixWorld.elements]));
    if(!(o instanceof Mesh))return;
    if(o.geometry.index)add(o.geometry.index);
    for(const key of Object.keys(o.geometry.attributes).sort()){
      hash.update(key);add(o.geometry.attributes[key]);
    }
    const mat=o.material;
    hash.update(JSON.stringify([mat.name,mat.color?.getHex(),mat.opacity,mat.emissiveIntensity]));
    if(mat instanceof ShaderMaterial&&mat.name==='last_ticket_glass')hash.update(JSON.stringify(mat.uniforms));
  });
  return hash.digest('hex');
}

for(const q of ['high','low'] as const){
  test(q+' | real phone cross-sections, full finger triangles, nail and key clearance',()=>{
    const r=measure(q,48);
    for(const {name,min,max} of r.contact)assert(min>-.001&&max<.05,name+' '+min+' '+max);
    assert(r.minFaceDot>.3&&r.closestNail>4&&r.buttonSeparation>.25);
    assert(r.maxNailShift<.3);
    assert(Math.abs(r.glassAtPress)<.001);
    assert(r.largestStep<1.12);
    assert(r.extraTriangles<(q==='high'?6000:3000));
  });

  test(q+' | switch on at first use, idempotent press, late entry, seek, release and reinstall',()=>{
    const r=rig(q);
    try{
      r.pose(.38);
      const old=state(r.cast.group);
      const count=r.phone.children.length;
      const src=[r.body.geometry,r.screen.geometry,r.body.material,r.screen.material];
      const left=r.cast.hands[1].root.getObjectByName('phone_screen') as Mesh;
      const other=left.material;
      const ticket=r.install();
      ticket.apply(.38,false);
      assert.equal(state(r.cast.group),old);
      r.phone.parent!.visible=false;
      ticket.apply(.38,true);
      r.phone.parent!.visible=true;
      assert.equal(state(r.cast.group),old);
      ticket.apply(.38,true);
      assert.equal(r.phone.children.length,count);
      assert.equal(left.material,other);
      const active=state(r.cast.group);
      assert.notEqual(active,old);
      const resources=[r.body.geometry,r.screen.geometry,r.body.material as Material,r.screen.material as Material];
      const released=resources.map(()=>0);
      resources.forEach((v,i)=>{assert.notEqual(v,src[i]);v.addEventListener('dispose',()=>released[i]++)});
      for(let j=0;j<4;j++)ticket.apply(.38,true);
      assert.equal(state(r.cast.group),active);
      ticket.apply(1.93,true);
      assert.equal(state(r.cast.group),old);
      for(const t of [.38,1.10,.64,.76,1.92999,2.4,.38])r.pose(t);
      assert.equal(state(r.cast.group),active);
      r.remove();ticket.dispose();ticket.apply(.38,true);
      assert.deepEqual(released,[1,1,1,1]);
      assert.equal(state(r.cast.group),old);
      const returned=[r.body.geometry,r.screen.geometry,r.body.material,r.screen.material];
      src.forEach((v,i)=>assert.equal(v,returned[i]));
      r.pose(1.1);const next=r.install();next.apply(1.1,true);
      assert.equal((r.screen.material as ShaderMaterial).uniforms.power.value,0);
      r.pose(.38);assert.equal(state(r.cast.group),active);
      assert.equal(r.phone.children.length,count);
    }finally{r.dispose()}
  });

  test(q+' | matched control after 1.93, away from present, at handoff and all knocks',()=>{
    const r=rig(q),baseline=rig(q);
    try{
      r.install();
      for(const t of [1.93,2.41,3.019,3.82,4.449]){
        r.pose(.34);baseline.pose(.34);
        r.pose(t);baseline.pose(t);
        assert.equal(state(r.cast.group),state(baseline.cast.group),'present '+t);
      }
      for(const t of [0,.38,1.92,3.2,58.96,59.42,60.53,61.87,...BLOWS]){
        r.pose(.38);baseline.pose(.38);
        r.pose(t,'past');baseline.pose(t,'past');
        assert.equal(state(r.cast.group),state(baseline.cast.group),'past '+t);
      }
      r.pose(.38);baseline.pose(.38);
      r.pose(0,null);baseline.pose(0,null);
      assert.equal(state(r.cast.group),state(baseline.cast.group));
    }finally{r.dispose();baseline.dispose()}
  });
}

test('high → low → high on newly created performers',()=>{
  const keys=(['high','low','high'] as const).map(q=>{
    const r=rig(q);
    try{r.install();r.pose(.38);return state(r.cast.group)}
    finally{r.dispose()}
  });
  assert.equal(keys[0],keys[2]);assert.notEqual(keys[0],keys[1]);
});
