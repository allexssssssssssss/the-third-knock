import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Raycaster,Vector2,Vector3} from 'three';
import {SITE,type XYZ} from '../../src/contracts';
import {Lens,type Shot} from '../../src/director/camera';
import {Walk} from '../../src/app/walk';
import {inBoxWalk} from '../../src/app/boxDoor';
import {buildHeroBox} from '../../src/theatre/heroBox';
import {createMaterialBank,disposeMaterials} from '../../src/theatre/materials';
import {traces} from '../../src/afterTrace';
import {closeup} from '../../src/traceCloseup';

const notch=traces.find(t=>t.id==='notch')!;
const sizes=[[1280,720],[1024,768],[320,568],[360,640],[390,844]] as const;
// First two are the c51b note stop and the rail entry. The sides admit a
// long view down the rail. The low corbels leave a small area over the cut.
const stops=[
  [8.319893919668012,5.284723695560166],[7.93,5.33],[7.50,5.30],
  [7.53,4.10],[7.53,6.43],[8.46,5.30],[8.05,4.80],[8.10,5.90]
] as const;
function aimed(x:number,z:number){
  const w=new Walk('box',false);
  w.relocate(x,z);w.face(notch,true);
  return w.shot;
}
const current=aimed(stops[0][0],stops[0][1]);

test('No change to the original walk, another find, or a shot outside the box',()=>{
  const snap=structuredClone(current);
  for(const amount of [0,-1,NaN])assert.equal(closeup('notch',current,notch,amount),current);
  for(const id of ['soot','rail','beam','lamp','other'])assert.equal(closeup(id,current,notch,1),current);
  const passage=aimed(11.32,8.91);
  assert.equal(closeup('notch',passage,notch,1),passage);
  const full=closeup('notch',current,notch,1);
  assert.deepEqual(full,closeup('notch',current,{...notch},2,16/9));
  assert.deepEqual(current,snap);
});

test('Zoom is reversible and monotone, including the first portrait step and manual FOV limits',()=>{
  const lens=new Lens();
  for(const [w,h] of sizes)for(const fov of [36,69,83]){
    const shot={...current,fov};
    const at=(t:number)=>{
      const s=closeup('notch',shot,notch,t,w/h);
      assert.strictEqual(s.pos,shot.pos);
      lens.set(s,w,h);
      const p=lens.project(SITE.notch);
      assert.ok(p.on&&Math.hypot(p.x-.5,p.y-.5)<1e-10);
      return lens.camera.fov;
    };
    const f0=at(0);
    assert.ok(Math.abs(f0-at(1e-8))<.00001);
    let last=f0;
    for(let i=1;i<=32;i++){
      const a=at(i/32);assert.ok(a<last);last=a;
    }
    const mid=at(.5);at(.93);at(.14);
    assert.equal(mid,at(.5));
    assert.equal(f0,at(0));
  }
});

test('A turn from the door stays wide until the cut is on axis',()=>{
  const lens=new Lens();
  const back:Shot={...current,look:[current.pos[0]+1,current.pos[1],current.pos[2]]};
  for(const [w,h] of sizes){
    lens.set(back,w,h);
    const start=lens.camera.fov;
    let last=lens.camera.getWorldDirection(new Vector3());
    for(let i=1;i<=64;i++){
      const s=closeup('notch',back,notch,i/64,w/h);
      lens.set(s,w,h);
      const forward=lens.camera.getWorldDirection(new Vector3());
      assert.ok(last.angleTo(forward)<.15);
      last=forward;
      if(lens.camera.fov<start-.001){
        const p=lens.project(SITE.notch);
        assert.ok(p.on&&Math.hypot(p.x-.5,p.y-.5)<1e-10);
      }
    }
    assert.ok(lens.camera.fov<start/3);
  }
});

for(const q of ['low','high'] as const)test(q+' | real cut, both sides of the comparison and standing positions',()=>{
  const materials=createMaterialBank(q),box=buildHeroBox(materials,q);
  try{
    box.group.updateMatrixWorld(true);
    const attr=box.notchMesh.geometry.getAttribute('position');
    const vertices=Array.from({length:attr.count},(_,i):XYZ=>[attr.getX(i),attr.getY(i),attr.getZ(i)]);
    const left=vertices.reduce((a,b)=>a[0]<b[0]?a:b);
    const right=vertices.reduce((a,b)=>a[0]>b[0]?a:b);
    const lens=new Lens(),ray=new Raycaster(),centre=new Vector2(0,0);
    function width(w:number,h:number){
      const a=lens.project(left),b=lens.project(right);
      return Math.hypot((a.x-b.x)*w,(a.y-b.y)*h);
    }
    const points:Array<readonly [number,number]>=[...stops];
    for(let i=0;i<11;i++)for(let j=0;j<25;j++){
      const x=7.50+i*.10,z=4.06+j*.10;
      // Inspection.moved keeps an existing reading up to 28 cm past its initial radius.
      if(inBoxWalk(x,z)&&Math.hypot(x-notch.x,z-notch.z)<=notch.radius+.28)points.push([x,z]);
    }
    assert.ok(points.length>150);
    for(const [i,[x,z]] of points.entries()){
      assert.ok(inBoxWalk(x,z));
      const shot=aimed(x,z);
      for(const [w,h] of sizes){
        const s=closeup('notch',shot,notch,1,w/h);
        lens.set(s,w,h);
        assert.strictEqual(s.pos,shot.pos);
        const p=lens.project(SITE.notch);
        assert.ok(p.on&&Math.hypot(p.x-.5,p.y-.5)<1e-10);
        const length=width(w,h)/Math.min(w,h);
        assert.ok(length>.20&&length<.235);
        if(i<stops.length)for(const v of vertices){
          const a=lens.project(v);
          assert.ok(a.on&&Math.hypot((a.x-.5)*w,(a.y-.5)*h)<.16*Math.min(w,h));
        }
        // No camera translation. The centre ray is the same at every aspect.
        if(w===1280){
          ray.setFromCamera(centre,lens.camera);
          for(const flank of [box.finishesGroup,box.ruinSplinterMesh]){
            const hit=ray.intersectObjects([box.notchMesh,box.remnantMesh,flank],true)[0];
            assert.equal(hit?.object.name,'hero_notch',x+' '+z);
          }
        }
      }
    }
  }finally{
    for(const g of box.geometries)g.dispose();
    disposeMaterials(materials);
  }
});
