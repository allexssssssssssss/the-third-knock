import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CAMERA_RADIUS,canWalkLibrary,DESK_CX,DESK_CZ,DESK_H,LAMP_X,LAMP_Z,
 ROOM_HALF_D,WIN_CX,WIN_SILL_Y,WIN_TOP_Y} from '../../src/libraryroom';
import {LibraryStage,libraryShot} from '../../src/director/libraryStage';
import {Lens} from '../../src/director/camera';
import {morningLight} from '../../src/director/nightClock';
import {daybreakAt,libraryAt,scoreTime,screenTime} from '../../src/director/score';

const sizes=[[2560,1080],[1280,720],[1024,768],[800,800],[768,1024],[540,960],[390,844],[320,960]];
const cut=1.3,end=3.06;
const times=Array.from({length:307},(_,i)=>i/100);
const close=(x:number,y:number)=>assert.ok(Math.abs(x-y)<1e-8,`${x} vs ${y}`);

test('A morning in the library carries the sheet across one cut in both camera modes',()=>{
 const start=screenTime(141.07),lens=new Lens();
 close(screenTime(143.65)-start,end);
 assert.equal(libraryAt(scoreTime(start-1e-6)),null);
 assert.equal(libraryAt(scoreTime(start+end)),null);
 assert.equal(daybreakAt(scoreTime(start+end)),0);
 for(const t of times){
  const tick=scoreTime(start+t);
  assert.equal(morningLight(tick),1);
  if(t<end){
   const seconds=libraryAt(tick);assert.ok(seconds!==null);close(seconds,t);
   assert.equal(daybreakAt(tick),null)
  }
 }
 for(const [w,h] of sizes){
  const a=w/h,at=(t:number,stable:boolean)=>libraryShot(t,stable,a);
  assert.deepEqual(at(0,true),at(cut-1e-6,true));
  assert.deepEqual(at(cut,true),at(end,true));
  assert.deepEqual(at(-1,false),at(0,false));assert.deepEqual(at(80,false),at(end,false));
  for(const steady of [false,true]){
   const before=at(cut-1e-6,steady),after=at(cut,steady);
   const actualCut=libraryAt(scoreTime(start+cut))!;
   assert.deepEqual(at(actualCut,steady),after);
   assert.deepEqual(at(libraryAt(scoreTime(start+cut-1e-6))!,steady),before);
   assert.ok(new T.Vector3(...before.pos).distanceTo(new T.Vector3(...after.pos))>1.35);
   const page:[number,number,number]=[DESK_CX-.14,DESK_H+.006,DESK_CZ+.08];
   lens.set(before,w,h);const p=lens.project(page);
   lens.set(after,w,h);const q=lens.project(page);
   assert.ok(p.on&&p.x>.43&&p.x<.59&&p.y>.55&&p.y<.66);
   close(p.x,q.x);close(p.y,q.y);
   let last=at(0,steady);
   for(const t of times){
    const shot=at(t,steady);
    assert.ok(canWalkLibrary(shot.pos[0],shot.pos[2]));
    assert.equal(shot.mask+shot.roll,0);
    if(t!==cut)assert.ok(new T.Vector3(...last.pos).distanceTo(new T.Vector3(...shot.pos))<.002);
    last=shot
   }
   assert.deepEqual(times.map(t=>at(t,steady)),[...times].reverse().map(t=>at(t,steady)).reverse())
  }
 }
});

function mesh(s:T.Scene,name:string){
 const o=s.getObjectByName('lib_'+name);assert.ok(o instanceof T.Mesh);
 return o as T.Mesh<T.BufferGeometry,T.Material>
}

function triangleAt(o:T.Mesh<T.BufferGeometry>,i:number,tri:T.Triangle){
 const g=o.geometry,p=g.getAttribute('position'),ix=g.getIndex();
 tri.a.fromBufferAttribute(p,ix?ix.getX(i):i).applyMatrix4(o.matrixWorld);
 tri.b.fromBufferAttribute(p,ix?ix.getX(i+1):i+1).applyMatrix4(o.matrixWorld);
 tri.c.fromBufferAttribute(p,ix?ix.getX(i+2):i+2).applyMatrix4(o.matrixWorld);
 return tri
}
function indices(g:T.BufferGeometry){return g.index?.count??g.getAttribute('position').count}

// A clearance box for each continuous trajectory. Do not fill in a
// fictitious diagonal through the furniture at the editorial cut.
function checkSweeps(scene:T.Scene){
 const paths=[new T.Box3(),new T.Box3()],p=new T.Vector3(),tri=new T.Triangle();
 for(const a of [.33,.7,1,1.12,1.28,1.3,1.78,2.5])for(const t of [0,cut-1e-6,cut,end]){
  paths[+(t>=cut)].expandByPoint(p.fromArray(libraryShot(t,false,a).pos))
 }
 for(const path of paths)path.expandByScalar(CAMERA_RADIUS);
 scene.traverseVisible(o=>{
  if(!(o instanceof T.Mesh))return;
  const count=indices(o.geometry);
  assert.equal(count%3,0,o.name);
  for(let i=0;i+2<count;i+=3){
   triangleAt(o,i,tri);
   for(const path of paths)assert.ok(!path.intersectsTriangle(tri),o.name)
  }
 })
}

// Aim at real triangle interiors, not the empty centre of a quill's box.
function onPen(pen:T.Mesh<T.BufferGeometry>,fraction:number){
 const tri=new T.Triangle(),pt=new T.Vector3(),best=new T.Vector3(),g=pen.geometry;
 g.computeBoundingBox();
 const {min,max}=g.boundingBox!,z=min.z+fraction*(max.z-min.z);
 let score=-Infinity;
 for(let i=0;i+2<indices(g);i+=3){
  triangleAt(pen,i,tri);if(tri.getArea()<1e-12)continue;
  tri.getMidpoint(pt);
  const value=pt.y-2*Math.abs(z-pt.z);
  if(value>score){score=value;best.copy(pt)}
 }
 assert.ok(Number.isFinite(score));return best
}
function screenBounds(o:T.Mesh<T.BufferGeometry>,lens:Lens){
 const p=o.geometry.getAttribute('position'),v=new T.Vector3();
 let left=1,right=0,top=1,bottom=0;
 for(let i=0;i<p.count;i++){
  v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld).project(lens.camera);
  const x=(1+v.x)/2,y=(1-v.y)/2;
  left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)
 }
 return {left,right,top,bottom,width:right-left}
}

for(const q of ['low','high'] as const){
 test(q+' / the room owns its lights, updates once per input pair and survives reverse seeks',()=>{
  const library=new LibraryStage(q),s=library.scene;
  assert.equal(s.children.length,1);assert.equal(s.children[0].name,'library_room');
  const leaf=mesh(s,'desk_curling_sheet').geometry;
  const pos=leaf.getAttribute('position') as T.BufferAttribute;
  const lights:T.Light[]=[],geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>();
  s.traverse(o=>{
   assert.ok(!(o instanceof T.Camera));
   if(o instanceof T.Light)lights.push(o);
   if(o instanceof T.Mesh){
    geometries.add(o.geometry);
    for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m)
   }
  });
  assert.ok(lights.length>0);assert.equal(s.userData.evidence,'invented');
  const snapshot=()=>({
   paper:pos.array.slice(),normal:leaf.getAttribute('normal').array.slice(),
   lights:lights.map(l=>[l.intensity,...l.color.toArray()]),
   coating:[...materials].map(m=>[m.opacity,...(m instanceof T.MeshBasicMaterial?m.map?.offset.toArray()??[]:[])])
  });
  let geoCount=0,matCount=0;
  geometries.forEach(g=>g.addEventListener('dispose',()=>geoCount++));
  materials.forEach(m=>m.addEventListener('dispose',()=>matCount++));
  try{
   const initial=snapshot(),start=pos.version;
   library.apply(1,0);assert.equal(pos.version,start);
   library.apply(1,1.8);
   const original=snapshot(),version=pos.version;
   assert.ok(version>start);assert.notDeepEqual(original.paper,initial.paper);
   for(let k=0;k<30;k++)library.apply(1,1.8);
   assert.equal(pos.version,version);
   library.apply(.24,1.8);assert.notDeepEqual(snapshot().lights,original.lights);
   library.apply(1,3.06);library.apply(.8,.36);library.apply(1,1.8);
   assert.deepEqual(snapshot(),original);
   library.apply(1,0);assert.deepEqual(snapshot(),initial)
  }finally{library.dispose()}
  const atEnd=pos.version;
  library.dispose();library.apply(1,1.6);
  assert.equal(pos.version,atEnd);assert.equal(s.children.length,0);
  assert.equal(geoCount,geometries.size);assert.equal(matCount,materials.size)
 });
 test(q+' / actual window, paper and quill keep clear sight lines from the door and desk',()=>{
  const library=new LibraryStage(q),s=library.scene,lens=new Lens();
  try{
   s.updateMatrixWorld(true);checkSweeps(s);
   const sheet=mesh(s,'desk_curling_sheet'),pen=mesh(s,'quill_pen'),lamp=mesh(s,'lamp_shade');
   const barbs=[.1,.42,.75,.99].map(u=>onPen(pen,u));
   const ray=new T.Raycaster(),direction=new T.Vector3();
   const first=(p:T.Vector3)=>{
    const eye=lens.camera.position;
    ray.set(eye,direction.subVectors(p,eye).normalize());
    return ray.intersectObjects(s.children,true)[0]?.object.name
   };
   const window=new T.Vector3(WIN_CX-.358,2.224,-ROOM_HALF_D-.25);
   const lampCentre=new T.Vector3(LAMP_X,DESK_H+.365,LAMP_Z);
   const widths=new Map<string,number>();
   for(const t of times){
    library.apply(1,t);s.updateMatrixWorld(true);
    for(const [w,h] of sizes)for(const stable of [false,true]){
     const key=w+'/'+h+'/'+stable;
     const shot=libraryShot(t,stable,w/h);lens.set(shot,w,h);
     const paper=screenBounds(sheet,lens),quill=screenBounds(pen,lens);
     for(const rect of [paper,quill]){
      assert.ok(rect.left>.08&&rect.right<.90&&rect.top>.34&&rect.bottom<.70,key+' '+t+' '+JSON.stringify(rect))
     }
     if(t<cut){
      widths.set(key,paper.width);
      for(const y of [WIN_SILL_Y,WIN_TOP_Y])assert.ok(lens.project([WIN_CX,y,-ROOM_HALF_D]).on)
     }else{
      assert.ok(paper.width>2.45*widths.get(key)!);
      assert.ok(quill.width*w>48)
     }
     if(t<cut||w/h>=1.25){
      const shade=screenBounds(lamp,lens);
      assert.ok(shade.left>0&&shade.right<1&&shade.top>0&&shade.bottom<1)
     }
     if(t===0||t===1.29||t===cut||t===2.23||t===end){
      assert.equal(first(new T.Vector3(...shot.look)),sheet.name);
      for(const tip of barbs)assert.equal(first(tip),pen.name,key+' '+t+' '+tip.toArray());
      if(t<cut){
       assert.equal(first(window),'lib_window_glass');
       assert.equal(first(lampCentre),lamp.name)
      }
     }
    }
   }
  }finally{library.dispose()}
 })
}
