import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Box3,BufferAttribute,Mesh,Raycaster,Vector3,type MeshStandardMaterial} from 'three';
import {EMPTY_VIEW,NIGHT,SITE,type View} from '../../src/contracts';
import {daylight,viewFor} from '../../src/app/experiment';
import {simulate} from '../../src/sim';
import {angles,Lens,type Shot} from '../../src/director/camera';
import {historyView} from '../../src/director/score';
import {forecastPose} from '../../src/forecastCue';
import {createTheatre} from '../../src/theatre';

const closed=simulate({...NIGHT,work:'delay',care:'repair',fabric:'treated'});
const base=simulate(NIGHT);
const target=[6.36,SITE.chalk[1],.4507] as const;
const preview={width:1280,height:720,clear:{x:10,y:76,width:799,height:544},
 focus:null,focusAge:0,stable:false,lang:'ru'} as const;

for(const q of ['low','high'] as const)test(q+' | the chalk wraps the current post through rehearsal, contact and rewind',()=>{
 const scene=createTheatre(q),lens=new Lens();
 try{
  const mark=scene.root.getObjectByName('chalk_mark'),beam=scene.root.getObjectByName('device_bottom_beam');
  assert.ok(mark instanceof Mesh&&beam instanceof Mesh);
  const parent=mark.parent,geometry=mark.geometry;
  const pos=geometry.getAttribute('position'),uv=geometry.getAttribute('uv');
  assert.ok(pos instanceof BufferAttribute&&uv instanceof BufferAttribute);
  const snapshot=()=>[...pos.array,...uv.array];
  const apply=(v:View)=>{
   scene.apply(v);
   assert.equal(mark.parent,parent);
   assert.equal(mark.geometry,geometry);
   assert.equal(geometry.getAttribute('position'),pos);
   assert.equal(geometry.getAttribute('uv'),uv);
  };
  const raw=historyView(15.1);
  apply(raw);
  const timber=snapshot();
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
  assert.equal(geometry.boundingBox.max.z,Math.fround(.4357));
  assert.equal(geometry.boundingBox.max.x,Math.fround(6.539));
  apply({...raw,build:.2999});
  assert.deepEqual(snapshot(),timber);
  apply({...raw,build:.30});
  const stone=snapshot();
  assert.equal(geometry.boundingBox.max.z,Math.fround(target[2]));
  assert.ok(geometry.boundingBox.max.x<6.43);
  const ink=(mark.material as MeshStandardMaterial).map!.image as {data:Uint8Array;width:number;height:number};
  const inspect=(shot:Shot)=>{
   lens.set(shot,1280,720);
   assert.ok(lens.project(target).on);
   const eye=lens.camera.position,direction=new Vector3(...target).sub(eye),d=direction.length();
   const ray=new Raycaster(eye,direction.normalize(),0,d+.01);
   const meshes:Mesh[]=[];
   scene.root.traverseVisible(o=>{if(o instanceof Mesh)meshes.push(o)});
   const hits=ray.intersectObjects(meshes,false);
   const first=hits[0],back=hits.find(v=>v.object!==mark);
   assert.equal(first?.object.name,'chalk_mark');
   assert.ok(Math.abs(first.distance-d)<.00001);
   assert.equal(back?.object.name,'proscenium_frame');
   assert.ok(back&&back.distance-d>.0005&&back.distance-d<.002);
   const coord=first.uv!;
   const texel=Math.floor(coord.y*ink.height)*ink.width+Math.floor(coord.x*ink.width);
   assert.ok(ink.data[4*texel+3]>64,'the ray must hit pigment, not a bare margin');
  };
  const pv=pos.version,tv=uv.version;
  for(const [run,elapsed] of [[base,0],[closed,1.4]] as const){
   const f=forecastPose({...preview,elapsed});
   apply({...EMPTY_VIEW,age:0,time:7,device:{fit:run.estimate.finalFit,closure:f.closure,jammed:false}});
   inspect(f.camera);
  }
  assert.equal(closed.markTick,347);
  for(const t of [346,347]){
   apply(viewFor(closed,t));
   const y:number=new Box3().setFromObject(beam,true).min.y;
   assert.equal(y<=SITE.chalk[1],t===347);
   assert.ok(Math.abs(y-closed.at(t).gapM)<.00001);
  }
  for(const shot of [angles.house,angles.guide,angles.box])inspect(shot);
  for(const v of [viewFor(base,452),historyView(144),daylight(),viewFor(closed,347)]){
   apply(v);assert.deepEqual(snapshot(),stone);
  }
  assert.equal(pos.version,pv);assert.equal(uv.version,tv);
  apply(daylight(true));
  assert.equal(parent!.visible,false);
  apply(raw);
  assert.deepEqual(snapshot(),timber);
  assert.equal(geometry.boundingBox.max.z,Math.fround(.4357));
  apply(viewFor(closed,347));
  assert.deepEqual(snapshot(),stone);
  inspect(angles.box);
 }finally{scene.dispose()}
});
