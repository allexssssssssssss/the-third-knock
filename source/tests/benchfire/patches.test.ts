import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,InstancedMesh,Matrix4,Ray,Vector3,type BufferGeometry} from 'three';
import {NIGHT,EMPTY_VIEW,LAST_TICK,type Quality} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {viewFor} from '../../src/app/experiment';
import {createBenchFire} from '../../src/benchfire';
import {burnSite,exposed} from '../../src/benchfire/kindling';
import {benchReading} from '../../src/finish/benchLight';
import {Parterre,benchCells} from '../../src/finish/parterre';
import {seats} from '../../src/finish/survey';
import {flowAt} from '../../src/director/transport';
import {historyView,LAMP_HOLD} from '../../src/director/score';

function setup(q:Quality) {
  const theatre=new Group();
  for(const name of ['stalls_seat_frames','stalls_seat_cushions','broken_seats']){
    const o=new Group();o.name=name;theatre.add(o);
  }
  const set=new Parterre(theatre,q),fire=createBenchFire(q);
  const layers=fire.root.children as InstancedMesh[];
  const heat=new Float32Array(4*seats.length);
  const batches=[true,false].map(split=>{
    const prefix=split?'numbered_stalls':'continuous_benches';
    const get=(suffix:string)=>set.root.getObjectByName(prefix+suffix) as InstancedMesh;
    const wood=get('_joinery'),pad=get('_upholstery'),cells=benchCells(split);
    for(const key of ['benchSite','benchBounce','benchLive']){
      assert.equal(wood.geometry.getAttribute(key),pad.geometry.getAttribute(key));
    }
    return {wood,pad,cells};
  });
  const signals=()=>batches.map(b=>b.wood.geometry.getAttribute('benchBounce').array.slice());
  const snap=()=>layers.map(m=>['aRoot','aSole','aParams'].map(k=>{
    const a=m.geometry.getAttribute(k);return a.array.slice(0,m.count*a.itemSize);
  }));
  return {set,fire,layers,heat,batches,signals,snap,dispose(){set.dispose();fire.dispose()}};
}

for (const q of ['low','high'] as const) {
  test('Actual opening clusters, afterglow, clean run and return ('+q+')',()=>{
    const f=setup(q);
    const show=(t:number)=>{
      const view=historyView(t),flow=flowAt(view);
      const heat=benchReading(f.heat,view,flow)!;
      f.set.apply(view,heat);
      f.fire.apply(heat,flow?.phase??t,view.fall.lamp,view.fall.hall);
      return f.layers[0].count;
    };
    try{
      const count=show(LAMP_HOLD);
      const active=seats.filter(c=>exposed(f.heat[c.id*4],burnSite(c).threshold)>.09);
      const adjacent=active.filter(c=>active.some(n=>n!==c&&Math.hypot(n.x-c.x,n.z-c.z)<.88));
      assert.ok(count>20&&count<seats.length*.35,'cold gaps between a few active banks');
      assert.ok(adjacent.length>active.length*.62,'most visible sites have a burning neighbour');
      const a=f.snap(),b=f.signals();
      const flow=flowAt(historyView(LAMP_HOLD))!;
      const fall=historyView(LAMP_HOLD).fall;
      f.fire.apply(f.heat,flow.phase+.21,fall.lamp,fall.hall);
      const changed=f.snap();
      assert.deepEqual(changed[0][0],a[0][0]);
      assert.deepEqual(changed[0][1],a[0][1]);
      assert.notDeepEqual(changed[0][2],a[0][2]);
      assert.ok(b.some(w=>w.some(x=>x>0)));
      const sizes=f.layers[0].geometry.getAttribute('aParams');
      const metres=Array.from({length:count},(_,i)=>sizes.getY(i));
      assert.ok(Math.max(...metres)>Math.min(...metres)*4);
      const peak=show(120),ebb=show(128);
      assert.ok(peak>count&&peak<seats.length*.75&&ebb<count);
      assert.equal(show(146),0);
      assert.ok(f.signals().every(w=>w.every(x=>x===0)));
      const saved=simulate({...NIGHT,work:'hire',fabric:'treated'});
      for(const tick of [900,1410,LAST_TICK]){
        const v=viewFor(saved,tick),frame=saved.at(tick),flow=flowAt(v,saved,frame);
        const sample=benchReading(f.heat,v,flow,saved,frame)!;
        f.set.apply(v,sample);f.fire.apply(sample,tick,0,0);
        assert.equal(f.fire.root.visible,false);
        assert.ok(f.signals().every(w=>w.every(x=>x===0)));
        assert.ok(f.heat.every((x,i)=>x===0||i%4===3));
      }
      show(LAMP_HOLD);assert.deepEqual(f.snap(),a);assert.deepEqual(f.signals(),b);
      f.set.apply(EMPTY_VIEW);assert.ok(f.signals().every(w=>w.every(x=>x===0)));
      console.log(q,{count,strong:active.length,adjacent:adjacent.length,peak,ebb});
    }finally{f.dispose()}
  });

  test('Sites match the real crest, cloth and exposed plank triangles ('+q+')',()=>{
    const f=setup(q);
    try{
      // Soft-edge data point back to the actual ring in local space.
      for(const mesh of f.layers){
        const g=mesh.geometry,p=g.getAttribute('position'),h=g.getAttribute('aHeight');
        const rim=g.getAttribute('aRim'),l=g.getAttribute('aLobe');
        assert.equal(rim.count,p.count);
        for(let i=0;i<p.count;i++){
          const x1=rim.getX(i),z1=rim.getY(i),x2=rim.getZ(i),z2=rim.getW(i);
          const ax=p.getX(i),az=p.getZ(i);
          const area=(x1-ax)*(z2-az)-(z1-az)*(x2-ax);
          if(h.getX(i)===1){assert.equal(Math.abs(area),0);continue}
          assert.ok(Math.abs(area)>.001);
          const hasPoint=(x:number,z:number)=>{
            for(let n=0;n<p.count;n++)if(h.getX(n)===h.getX(i)&&l.getX(n)===l.getX(i)
              &&p.getX(n)===x&&p.getZ(n)===z)return true;
            return false;
          };
          assert.ok(hasPoint(x1,z1)&&hasPoint(x2,z2));
        }
      }
      for(const c of seats)f.heat[c.id*4]=1;
      const root=new Vector3(),fm=new Matrix4(),pm=new Matrix4();
      let worst=0,checked=0;
      for(const [lamp,hall] of [[0,0],[1,0],[1,.53],[1,1]]){
        f.set.apply({...EMPTY_VIEW,fall:{...EMPTY_VIEW.fall,lamp,hall}},f.heat);
        f.fire.apply(f.heat,1.8,lamp,hall);
        const main=f.layers[0].geometry;
        assert.equal(f.layers[0].count,seats.length);
        for(const {wood,pad,cells} of f.batches){
          const site=wood.geometry.getAttribute('benchSite');
          for(let i=0;i<cells.length;i++){
            const c=cells[i];
            wood.getMatrixAt(i,fm);pad.getMatrixAt(i,pm);
            root.fromBufferAttribute(main.getAttribute('aRoot'),c.id);
            const x=site.getX(i)/c.w,z=site.getY(i);
            const upper=Math.max(top(wood.geometry,x,z)*scaleY(fm),top(pad.geometry,x,z)*scaleY(pm));
            const point=new Vector3(x,upper/scaleY(fm),z).applyMatrix4(fm);
            const distance=root.distanceTo(point);
            assert.ok(distance<.00001,'seat '+c.id+' gap '+distance);
            worst=Math.max(worst,distance);checked++;
          }
        }
      }
      console.log(q,{checked,worstMm:worst*1000});
    }finally{f.dispose()}
  });
}

const down=new Ray(new Vector3(),new Vector3(0,-1,0));
const hit=new Vector3(),a=new Vector3(),b=new Vector3(),c=new Vector3();
function scaleY(m:Matrix4){return Math.hypot(...m.elements.slice(4,7))}
function top(g:BufferGeometry,x:number,z:number){
  const p=g.getAttribute('position'),i=g.index;
  down.origin.set(x,1,z);
  let top=-Infinity;
  for(let n=0;n<(i?.count??p.count);n+=3){
    a.fromBufferAttribute(p,i?i.getX(n):n);
    b.fromBufferAttribute(p,i?i.getX(n+1):n+1);
    c.fromBufferAttribute(p,i?i.getX(n+2):n+2);
    if(down.intersectTriangle(a,b,c,false,hit))top=Math.max(top,hit.y);
  }
  return top;
}
