import test from 'node:test';
import assert from 'node:assert/strict';
import { Mesh, Scene, Vector3 } from 'three';
import { createBackstage, WING_DEPTHS, wingInnerX } from '../../src/backstage';
import { Brace, FlatBearing } from '../../src/backstage/flatBearings';
import { WorkingStage } from '../../src/director/workingStage';
import { createTheatre } from '../../src/theatre';
import { historyView } from '../../src/director/score';
import { fixture, sweep, wingNames } from '../../tools/flatBearings/survey';

for(const q of ['low','high'] as const){
  test(q+' | every row bears on the deck throughout the collapse',()=>{
    const r=sweep(q,120);
    assert.equal(r.slope,-1/24);
    assert.equal(r.level,0);
    assert(r.edgeClearance>2.69);
    assert(r.draws<=(q==='high'?18:13));
    assert(r.triangles<=(q==='high'?75000:35000));
    assert(r.maxStep<.04,'pose jumped between samples');
    assert.equal(r.rows.length,q==='high'?10:6);
    for(const row of r.rows){
      const lining=/^wings_\w+_canvas$/.test(row.name); // sewn inside the battens
      for(const gap of row.deepest)assert(gap>=-1e-6,row.name+' entered the stage');
      for(const gap of row.worst)assert(gap<=(lining?.048:1e-6),row.name+' lost support');
    }
  });

  test(q+' | the fixed lower corners, rear stiles, linen and painted faces stay together',()=>{
    const rig=fixture(q);
    const v=new Vector3();
    try{
      const positions=()=>rig.meshes.map(o=>o.geometry.attributes.position.array.slice());
      const paint=rig.meshes.map(o=>o.geometry.attributes.uv.array.slice());
      const initial=positions();
      for(const f of [.05,.221,.75,1,.43]){
        rig.pose(f);
        for(const [j,o] of rig.meshes.entries()){
          const p=o.geometry.attributes.position;
          const n=o.geometry.attributes.normal;
          const side=o.name.includes('left')?-1:1;
          const near=Array.from({length:4},()=>new Set<number>());
          const support=o.name.endsWith('_wood')||o.name.startsWith('stage_');
          const layer=o.name.endsWith('_wood')?-.19:o.name.endsWith('_frames')?-.10:0;
          for(let i=0;i<p.count;i++){
            const l=v.fromBufferAttribute(n,i).length();
            assert(Math.abs(l-1)<2e-6,'invalid normal');
            v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);
            const z=initial[j][3*i+2]+o.matrixWorld.elements[14];
            const index=WING_DEPTHS.findIndex(w=>Math.abs(z-w)<.23);
            if(index<0)continue;
            const wz=WING_DEPTHS[index],x0=side*wingInnerX(index);
            if(support&&Math.abs(z-wz-layer)<.061&&Math.abs(v.x-x0)<1e-6&&Math.abs(v.y+v.z/24)<1e-6)
              near[index].add(Math.round((v.z-wz)*1000));
            if(!o.name.endsWith('_canvas'))continue;
            const front=rig.meshes.find(m=>m.name==='stage_'+(side<0?'left':'right')+'_wings_canvas')!;
            const a=front.geometry.attributes.position;
            const id=index*6; // a material-independent witness on the front plane
            const k=rig.meshes.indexOf(front),origin=o.matrixWorld.elements;
            const d0=Math.hypot(initial[j][i*3]+origin[12]-initial[k][id*3],
              initial[j][i*3+1]+origin[13]-initial[k][id*3+1],z-initial[k][id*3+2]);
            const d=Math.hypot(v.x-a.getX(id),v.y-a.getY(id),v.z-a.getZ(id));
            assert(Math.abs(d-d0)<3e-6,'paint detached from its reverse');
          }
          if(support)for(const contacts of near)
            assert(contacts.size>=(o.name.endsWith('_canvas')?1:2),'missing contact at '+o.name+' '+[...contacts]);
          assert.deepEqual(o.geometry.attributes.uv.array,paint[j]);
        }
      }
      const saved=positions();
      rig.pose(1);rig.pose(0);rig.pose(.43);
      assert.deepEqual(positions(),saved);
      for(const era of ['timber','dismantled','repaired'] as const){
        rig.pose(1);rig.pose(1,era);
        assert.deepEqual(positions(),initial);
      }
    }finally{rig.dispose()}
  });

  test(q+' | old standalone contract, disposal, remounting and a quality change',()=>{
    const th=createTheatre(q),scene=new Scene();
    scene.add(th.root);
    const v=historyView(118);
    const fallen={...v,era:'night' as const,fall:{...v.fall,stage:1}};
    const faces=wingNames.map(n=>th.root.getObjectByName(n)).filter((o):o is Mesh=>o instanceof Mesh);
    const attributes=()=>faces.flatMap(o=>['position','normal','uv'].map(a=>o.geometry.attributes[a].array.slice()));
    const before=attributes();
    const standalone=createBackstage(q);
    try{
      standalone.apply(fallen,1);standalone.apply(v,0);
      assert.deepEqual(attributes(),before);
      for(const quality of [q,q==='high'?'low':'high',q] as const){
        const layer=new WorkingStage(scene,quality,th.root);
        try{
          layer.pose(fallen);
          assert.notDeepEqual(attributes()[0],before[0]);
        }finally{layer.dispose();layer.dispose()}
        assert.equal(scene.getObjectByName('working_backstage'),undefined);
        assert.deepEqual(attributes(),before);
      }
    }finally{standalone.dispose();th.dispose()}
  });
}

test('counterweighted poles pivot at fixed pins, stay on the guides and keep their length',()=>{
  for(const side of [-1,1] as const)for(const [i,z] of WING_DEPTHS.entries()){
    const inner=wingInnerX(i),cx=side*(inner+1.6);
    for(const [dx,h] of [[-.92,3.25],[.92,2.75],[.88,3.25],[side*.65,3.25]]){
      const row=new FlatBearing(side,i,inner,z);
      const top=new Vector3(cx+dx,-z/24+h,z-.274);
      const pin=new Vector3(cx+dx,-(z-1.39)/24+.058*Math.hypot(1,1/24),z-1.39);
      const pole=new Brace(top,pin);
      row.braces.push(pole);
      for(let j=0;j<=100;j++){
        row.pose(j*.01);
        const point=top.clone().applyMatrix4(pole.rod);
        assert(pin.clone().applyMatrix4(pole.rod).distanceTo(pin)<1e-10);
        assert(point.distanceTo(top.clone().applyMatrix4(pole.head))<1e-10);
        assert(Math.abs(point.distanceTo(pin)-top.distanceTo(pin))<1e-10);
        const rel=point.applyMatrix4(row.body.clone().invert());
        assert(Math.max(Math.abs(top.x-rel.x),Math.abs(top.z-rel.z))<1e-10);
        assert(Math.abs(rel.y+z/24-2.71)+.11<=.70);
      }
    }
  }
});
