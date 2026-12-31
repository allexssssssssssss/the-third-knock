import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Mesh,Raycaster,Vector3,type BufferGeometry,type Material} from 'three';
import {EMPTY_VIEW,SITE,type View} from '../../src/contracts';
import {createTheatre} from '../../src/theatre';
import {setBoxVisit,canWalkBox} from '../../src/theatre/boxThreshold';
import {InteriorFinish} from '../../src/director/interiorFinish';
import {Passages} from '../../src/finish/passages';
import {surveyThreshold} from '../../tools/box-threshold';

test('Box walk stays between the furniture and the rail and joins the door seam',()=>{
  for(let i=0;i<=1850;i++)assert.ok(canWalkBox((9350-i)/1000,5.25));
  for(const [x,z] of [[7.50,5.30],[7.91,5.65],[7.85,4.10],[7.85,6.40],[9.35,5.02],[9.35,5.48]])
    assert.ok(canWalkBox(x,z),[x,z].join('/'));
  for(const [x,z] of [[7.49,5.25],[8.52,4.35],[8.58,6.32],[9.35,5.01],[9.35,5.49],
    [9.351,5.25],[8,3.60],[7.50,6.43],[NaN,5],[8,Infinity]])
    assert.equal(canWalkBox(x,z),false,[x,z].join('/'));
});

for(const quality of ['low','high'] as const){
  test(quality+' · complete 82 × 204 cm passage, turn clearance and sight lines',()=>{
    const s=surveyThreshold(quality);
    assert.deepEqual(s.before.sort(),['auditorium_outer_shell','hero_box_gilt','hero_box_velvet','hero_box_wood']);
    assert.deepEqual(s.door,[]);
    assert.deepEqual(s.corridor,[]);
    assert.equal(s.integration,undefined);
    for(const section of s.reveal){
      assert.ok(Math.abs(section.width-.82)<.0001);
      assert.ok(Math.abs(section.height-2.04)<.0001);
    }
    assert.equal(s.floor.missing,0);
    assert.equal(s.floor.floorMin,3.10);
    assert.ok(s.floor.floorMax<=3.118);
    assert.equal(s.walking.components,1);
    assert.equal(s.walking.centre,186);
    assert.ok(s.walking.available>22000);
    assert.equal(s.walking.collisions,0);
    assert.ok(s.walking.minDistance>=.179999);
    assert.equal(s.leaks,0);
    assert.ok(s.restored);
    for(const p of s.views)assert.equal(p.notch,'hero_notch');
    for(const p of s.views.filter(p=>p.x<=SITE.boxEye[0]))
      assert.ok(p.towardsStage.every(hit=>hit==='clear of box'));
    assert.equal(s.views[1].towardsStage[1],'hero_box_remnant');
    assert.ok(s.deltaTriangles<550&&s.bytes<900000);
  });

  test(quality+' · preserve the regular hall, lower opening, finish bindings and dispose once',()=>{
    const theatre=createTheatre(quality),root=theatre.root;
    const passages=new Passages(root,quality),finish=new InteriorFinish(root,quality);
    const meshes=new Map<Mesh,{geo:BufferGeometry,mat:Material|Material[]}>();
    root.traverse(o=>{if(o instanceof Mesh)meshes.set(o,{geo:o.geometry,mat:o.material});});
    const originals=()=>{for(const [o,item] of meshes)assert.equal(o.geometry===item.geo,true,o.name);};
    const observe=(v:View,enabled:boolean)=>{theatre.apply(v);setBoxVisit(root,enabled);finish.apply(v);};
    const shell=root.getObjectByName('auditorium_outer_shell')!;
    const ray=(y:number,z=5.25)=>new Raycaster(new Vector3(8.6,y,z),new Vector3(1,0,0),0,2).intersectObject(shell,false)[0]?.distance;
    const heightSamples=[[-.10,5.63],[.80,5.63],[.8,3.95],[2.92,5.25],[6.31,5.25],[4.69,13.25]];
    const samples=()=>heightSamples.map(([y,z])=>ray(y,z));
    const baseline=samples();
    let freed=0,materialsFreed=0;
    try{
      observe(EMPTY_VIEW,false);originals();
      assert.ok(ray(4.69));
      observe(EMPTY_VIEW,true);assert.equal(ray(4.69),undefined);
      const changed=[...meshes].filter(([o,m])=>o.geometry!==m.geo).map(([o])=>[o,o.geometry] as const);
      assert.equal(changed.length,5);
      for(const [o,geo] of changed){
        geo.addEventListener('dispose',()=>{freed++;});
        const original=meshes.get(o)!;
        assert.equal(o.material===original.mat,true);
        if(!Array.isArray(original.mat))original.mat.addEventListener('dispose',()=>{materialsFreed++;});
        for(const [name,a] of Object.entries(geo.attributes)){
          assert.notEqual(a.array,original.geo.getAttribute(name).array);
          assert.ok(a.array.every(Number.isFinite));
        }
      }
      assert.deepEqual(samples().map(x=>x?.toFixed(4)),baseline.map(x=>x?.toFixed(4)));
      for(const era of ['timber','opera','night','repaired','ruin','dismantled'] as const){
        observe({...EMPTY_VIEW,era},false);originals();
        observe({...EMPTY_VIEW,age:1},true);
        for(const [o,g] of changed)assert.equal(o.geometry===g,true,o.name);
      }
      for(const v of [
        {...EMPTY_VIEW,build:.4},{...EMPTY_VIEW,fall:{...EMPTY_VIEW.fall,hall:.01}},
        ...(['timber','repaired','ruin','dismantled'] as const).map(era=>({...EMPTY_VIEW,era}))
      ]){
        observe(v,true);originals();
      }
      observe({...EMPTY_VIEW,age:0},true);
      assert.equal(freed,0);assert.equal(materialsFreed,0);
      setBoxVisit(root,false);originals();assert.ok(ray(4.69));
      assert.deepEqual(samples(),baseline);
      setBoxVisit(root,true);assert.equal(ray(4.69),undefined);
    }finally{finish.dispose();passages.dispose();theatre.dispose();theatre.dispose();}
    assert.equal(freed,5);
    originals();
  });
}
