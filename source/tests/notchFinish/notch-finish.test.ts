import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MeshStandardMaterial,ShaderLib,type WebGLRenderer} from 'three';
import {NIGHT,LAST_TICK,type Run} from '../../src/contracts';
import {getRunTelemetry,simulate} from '../../src/sim';
import {viewFor} from '../../src/app/experiment';
import {Cast} from '../../src/director/actors';
import {createMaterialBank,disposeMaterials,updateMaterials} from '../../src/theatre/materials';
import {buildHeroBox} from '../../src/theatre/heroBox';
import {Patina} from '../../src/finish/patina';
import {createNotchLight} from '../../src/notchLight';
import {InteriorFinish} from '../../src/director/interiorFinish';
import {createNotchFinish,notchExposure} from '../../src/notchFinish';

const control=simulate(NIGHT),saved=simulate({...NIGHT,work:'hire',fabric:'treated'});
const plate=(run:Run)=>({run,frame:run.at(LAST_TICK),view:viewFor(run,LAST_TICK),plate:true,boxDoor:0});

test('Two actual minute-long records, including smoke below the detection threshold',()=>{
  const a=notchExposure(control)!,b=notchExposure(saved)!;
  assert.equal(control.estimate.cost,10);assert.equal(saved.estimate.cost,62);
  for(const [run,w] of [[control,a],[saved,b]] as const){
    const box=getRunTelemetry(run)!.box;
    assert.equal(w.x,box.subarray(1).reduce((sum,v)=>sum+v,0)/LAST_TICK);
    assert.ok(w.x>0&&w.x<=1&&w.y>=0&&w.y<=1);
  }
  assert.ok(a.x>b.x&&a.y>b.y);
  assert.equal(notchExposure({...control}),undefined); // no registered probe
});

// Run the actual material hooks against Three's unexpanded standard shader.
// Compilation and the final pixels are verified by the separate WebGL pass.
function shader(m:MeshStandardMaterial){
  const s={...ShaderLib.standard,uniforms:{...ShaderLib.standard.uniforms}} as Parameters<MeshStandardMaterial['onBeforeCompile']>[0];
  m.onBeforeCompile(s,{} as WebGLRenderer);
  return s;
}
for(const q of ['low','high'] as const)test(q+' | dry finish is isolated, reversible and has the same two meshes',()=>{
  const bank=createMaterialBank(q),b=buildHeroBox(bank,q);
  const cast=new Cast(q);cast.group.visible=false;
  const patina=new Patina(b.group,cast),light=createNotchLight(b.group,q);
  const interior=new InteriorFinish(b.group,q);
  const surfaces=[b.remnantMesh,b.notchMesh];
  const geometry=surfaces.map(m=>m.geometry);
  const shape=()=>surfaces.map(m=>[m.geometry.uuid,m.geometry.getAttribute('position').count,m.visible]);
  const materials=()=>surfaces.map(m=>m.material as MeshStandardMaterial);
  const oldShape=shape(),initial=materials();
  const original=initial.map(m=>[m.onBeforeCompile,m.customProgramCacheKey(),m.version]);
  const count=b.group.children.length;
  const finish=createNotchFinish(b.group);
  function apply(run:Run){
    const t=plate(run);
    updateMaterials(bank,t.view);patina.apply(t.view);interior.apply(t.view);
    finish.apply(t);light.apply('off',60);
  }
  try{
    light.apply('off',60);
    const ordinary=materials();
    const base=plate(control);
    for(const t of [{...base,plate:false},{...base,boxDoor:undefined},{...base,story:true},
      {...base,present:true},{...base,frame:control.at(LAST_TICK-1)},{...base,run:{...control}}]){
      finish.apply(t);assert.ok(materials().every((m,i)=>m===ordinary[i]));
    }
    apply(control);
    const cold=materials(),compiled=cold.map(shader);
    assert.ok(cold.every((m,i)=>m!==ordinary[i]&&m!==initial[i]&&m.map===initial[i].map));
    const [rail,cut]=compiled;
    assert.ok(rail.fragmentShader.includes('float nfTop='));
    assert.ok(cut.fragmentShader.includes('float nfPit='));
    assert.ok(cut.fragmentShader.includes('vec3 nfTimber=outgoingLight;'));
    assert.ok(cut.fragmentShader.indexOf('vec3 nfTimber=')<cut.fragmentShader.indexOf('if(inCut>.5){'));
    assert.ok(cut.fragmentShader.includes('nfDepth/max(.0008,.009*nfTaper)'));
    assert.ok(rail.fragmentShader.includes('float nfRim='));
    for(const s of compiled){
      assert.ok(s.fragmentShader.indexOf('uNotchExposure')<s.fragmentShader.indexOf('#include <lights_physical_fragment>'));
      assert.ok(s.fragmentShader.includes('outgoingLight*=shadowOfHand(vMarkedTimber);'));
      assert.ok(s.vertexShader.includes('vMarkedTimber=position;'));
      assert.equal(s.uniforms.uNotchStory.value,0);assert.equal(s.uniforms.uNotchPresent.value,0);
    }
    for(const run of [control,saved,control,saved]){
      apply(run);
      assert.ok(materials().every((m,i)=>m===cold[i]));
      for(const s of compiled)assert.deepEqual(s.uniforms.uNotchExposure.value,notchExposure(run));
      assert.deepEqual(shape(),oldShape);
      assert.equal(b.group.children.length,count);
    }
    const before={boxDoor:1,view:{era:'opera'},notchFocus:1};
    for(const t of [before,{...base,notchFocus:1},{...base,notchFocus:.51},before]){
      finish.apply(t);light.apply('off',60);
      assert.ok(materials().every((m,i)=>m===cold[i]));
      for(const s of compiled){
        const values=s.uniforms.uNotchLook.value;
        const old=t.view.era==='opera';
        assert.equal(values.y,old?0:1);
        assert.ok(Math.abs(values.x-(t.notchFocus===1?1:.5))<1e-10);
        assert.deepEqual(s.uniforms.uNotchExposure.value.toArray(),old?[0,0]:notchExposure(control)!.toArray());
      }
    }
    finish.apply({...before,notchFocus:0});
    assert.ok(materials().every((m,i)=>m===ordinary[i]));
    finish.apply({...before,story:true});
    assert.ok(materials().every((m,i)=>m===ordinary[i]));
    apply(control);
    for(const s of compiled)assert.deepEqual(s.uniforms.uNotchLook.value.toArray(),[0,1]);
    for(const [phase,t] of [['present',3.8],['story',52],['off',0]] as const){
      finish.apply();light.apply(phase,t);
      const expected=phase==='off'?ordinary:initial;
      assert.ok(materials().every((m,i)=>m===expected[i]));
      assert.ok(materials().every(m=>!shader(m).fragmentShader.includes('uNotchExposure')));
      apply(control);
    }
    let disposed=0;
    for(const m of cold)m.addEventListener('dispose',()=>disposed++);
    finish.dispose();finish.dispose();finish.apply(base);
    assert.equal(disposed,2);
    assert.ok(materials().every((m,i)=>m===ordinary[i]));
    assert.deepEqual(initial.map(m=>[m.onBeforeCompile,m.customProgramCacheKey(),m.version]),original);
    assert.ok(surfaces.every((m,i)=>m.geometry===geometry[i]));
  }finally{
    finish.dispose();light.dispose();interior.dispose();cast.dispose();
    for(const g of b.geometries)g.dispose();
    disposeMaterials(bank);
  }
});
