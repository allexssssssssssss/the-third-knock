import {test} from 'node:test';
import assert from 'node:assert/strict';
import {HemisphereLight,Mesh,MeshStandardMaterial,PointLight,ShaderMaterial,Vector3} from 'three';
import {createStaircase} from '../../src/staircase';
import {createStairSurveyLight,applyBoxSurveyLight} from '../../src/surveyLight';
import {LAST_TICK,NIGHT,SITE} from '../../src/contracts';
import {chisel} from '../../src/finish/chisel';
import {EYE_Y} from '../../src/boxpassage/collision';
import {boxEntries} from '../../src/app/boxDoor';
import {simulate} from '../../src/sim';
import {viewFor} from '../../src/app/experiment';
import {StairAir} from '../../src/director/stairAir';
import {formerLight,railSamples} from '../../tools/surveyLight/probe';

const control=simulate(NIGHT),own=simulate({...NIGHT,work:'hire',fabric:'treated'});
const ruined=viewFor(control,LAST_TICK),saved=viewFor(own,LAST_TICK);

for(const q of ['low','high'] as const){
  test(q+' | cold globes reflect. Switches, disposal and reinstall preserve the whole stair model',()=>{
    const m=createStaircase(q);
    const glass=m.root.getObjectByName('opaline');
    assert.ok(glass instanceof Mesh&&glass.material instanceof MeshStandardMaterial);
    const material=glass.material;
    const bounce=m.root.getObjectByName('plaster_bounce');
    assert.ok(bounce instanceof HemisphereLight);
    const points=m.root.children.filter(c=>c instanceof PointLight);
    const win=points.find(p=>p.color.b>p.color.r)!;
    assert.equal(points.length,8);
    const structure=()=>m.root.children.map(o=>o instanceof Mesh?
      [o.uuid,o.visible,o.material.uuid,o.material.version,o.geometry.uuid,o.geometry.index?.count]:[o.uuid,o.visible]);
    const snap=()=>({
      tint:material.color.toArray(),glow:material.emissiveIntensity,rough:material.roughness,
      sky:bounce.color.toArray(),ground:bounce.groundColor.toArray(),up:bounce.position.toArray(),
      points:points.map(o=>[o.position.toArray(),o.color.toArray(),o.intensity,o.distance])
    });
    const base=structure(),normal=snap();
    try{
      for(let mount=0;mount<2;mount++){
        const light=createStairSurveyLight(m.root);
        light.apply(false);assert.deepEqual(snap(),normal);
        light.apply(true);const cold=snap();
        assert.equal(cold.glow,0);
        assert.equal(normal.glow,3.75);
        assert.ok(win.distance>8.97);
        for(const [i,p] of points.entries()){
          assert.equal(p.intensity,normal.points[i][2]);
          if(p!==win)assert.deepEqual(cold.points[i],normal.points[i]);
        }
        const c=glass.geometry.getAttribute('color');
        const rgb=[c.getX(0)*cold.tint[0],c.getY(0)*cold.tint[1],c.getZ(0)*cold.tint[2]];
        assert.ok(rgb[0]>rgb[1]&&rgb[1]>rgb[2]&&rgb[0]/rgb[2]<1.4);
        for(const plate of [true,false,true,false,false,true]){
          light.apply(plate);assert.deepEqual(snap(),plate?cold:normal);assert.deepEqual(structure(),base);
        }
        light.dispose();light.dispose();light.apply(true);
        assert.deepEqual(snap(),normal);assert.deepEqual(structure(),base);
      }
    }finally{m.dispose()}
  });

  test(q+' | the chosen side of the arch lights the exposed fibres of the actual V cut',()=>{
    const s=railSamples(q);
    assert.ok(s.triangles>300);
    assert.ok(s.after>s.before&&s.after>s.opposite);
  });

  test(q+' | the intact-box highlight misses both lips of the cut from the walking stop',()=>{
    // Recorded walking pose in c50c-in1/inspection.json, note-notch.
    const entry=boxEntries.find(e=>e.id==='rail')!;
    const eyes=[new Vector3(8.319893919668012,EYE_Y,5.284723695560166),new Vector3(entry.x,EYE_Y,entry.z)];
    const lamp=formerLight();lamp.intensity=47;
    const {plank,groove}=chisel(3.60,6.90,q);
    try{
      // Angle between the local normal and the specular half vector at the
      // real inner rim vertices. The long edges and end caps are excluded.
      const {position,normal}=plank.attributes;
      function closest(eye:Vector3){
        let angle=Math.PI,samples=0;
        for(let i=0;i<position.count;i++){
          if(normal.getY(i)<.98||Math.abs(position.getZ(i)-SITE.notch[2])>.04)continue;
          const p=new Vector3().fromBufferAttribute(position,i);
          const n=new Vector3().fromBufferAttribute(normal,i);
          const half=eye.clone().sub(p).normalize().add(lamp.position.clone().sub(p).normalize());
          angle=Math.min(angle,n.angleTo(half));samples++;
        }
        assert.ok(samples>60);
        return angle*180/Math.PI;
      }
      for(const eye of eyes)assert.ok(closest(eye)<3);
      applyBoxSurveyLight(lamp,{view:saved,plate:true,boxDoor:1});
      for(const eye of eyes)assert.ok(closest(eye)>18);
    }finally{plank.dispose();groove.dispose()}
  });
}

test('Only cold box visits change the source. A closed door value of zero is a visit',()=>{
  const lamp=formerLight();
  const snap=()=>[lamp.position.toArray(),lamp.color.toArray(),lamp.intensity,lamp.distance,lamp.decay];
  const base=snap();
  for(const other of [{view:ruined,plate:true},{view:ruined,boxDoor:1},{view:ruined,plate:false,boxDoor:0},
    {view:saved,plate:true},{view:saved,plate:false,boxDoor:0},{view:saved,boxDoor:1},
    {view:{...saved,fall:{...saved.fall,hall:.01}},plate:true,boxDoor:1},
    {view:{era:'opera' as const},plate:true,boxDoor:1}]){
    applyBoxSurveyLight(lamp,other);assert.deepEqual(snap(),base);
  }
  applyBoxSurveyLight(lamp,{view:ruined,plate:true,boxDoor:0});
  const site=snap();
  assert.deepEqual(lamp.position.toArray(),[6.60,4.71,5.60]);
  assert.equal(lamp.color.getHex(),0xe2edfa);assert.equal(lamp.intensity,9.6);
  assert.deepEqual(site.slice(3),base.slice(3));
  applyBoxSurveyLight(lamp,{view:ruined,plate:true,boxDoor:1});
  assert.deepEqual(snap(),site);
  // On the next pass Stage.apply resets these three fields before the hook.
  lamp.copy(formerLight());applyBoxSurveyLight(lamp,{view:ruined,boxDoor:1});
  assert.deepEqual(snap(),base);
  for(const door of [0,.5,1]){
    lamp.copy(formerLight());lamp.intensity=47;
    applyBoxSurveyLight(lamp,{view:saved,plate:true,boxDoor:door});
    assert.deepEqual(snap(),[[5.81,5.47,6.37],base[1],16,...base.slice(3)]);
    lamp.copy(formerLight());applyBoxSurveyLight(lamp,{view:ruined,plate:true,boxDoor:door});
    assert.deepEqual(snap(),site);
  }
});

test('Stair soot is retained when the air clears on either side of the trial',()=>{
  const material=new ShaderMaterial(),air=new StairAir(material,s=>s);
  try{
    for(const run of [control,own,control]){
      air.apply(run,LAST_TICK,false);
      const full=air.field.slice();
      air.apply(run,LAST_TICK,true);
      assert.ok(air.field.some((v,i)=>i%4===2&&v>0));
      for(const [i,v] of air.field.entries())assert.equal(v,i%4===2?full[i]:0);
      air.apply(run,LAST_TICK,false);assert.deepEqual(air.field,full);
    }
  }finally{air.dispose();material.dispose()}
});
