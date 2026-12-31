import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {Group,InstancedMesh,Vector3,Matrix4,type BufferGeometry} from 'three';
import {EMPTY_VIEW} from '../../src/contracts';
import {benchCells,Parterre} from '../../src/finish/parterre';
import {portals,seats,rows} from '../../src/finish/survey';
import {historyView} from '../../src/director/score';
import {Walk} from '../../src/app/walk';
import {lookAtStudy,studies} from '../../src/app/walkStudies';

test('all 28 runs end at a support, including the inner ends of the four west ranks',()=>{
 assert.equal(seats.length,484);
 assert.equal(seats.filter(s=>s.rightEnd).length,28);
 for(const r of rows){
  const cells=seats.filter(c=>c.row===r);
  for(const run of r.start?[cells.filter(c=>c.x<0),cells.filter(c=>c.x>0)]:[cells]){
   const sorted=run.slice().sort((a,b)=>a.x-b.x);
   assert.deepEqual(sorted.filter(c=>c.rightEnd).map(c=>c.id),[sorted.at(-1)!.id]);
   for(const [i,c] of sorted.slice(1).entries()){
    const prev=sorted[i];
    assert.ok(Math.abs((c.x-prev.x)-.5*(Math.cos(c.yaw)*c.w+Math.cos(prev.yaw)*prev.w))<1e-6)
   }
  }
 }
});

test('the two lateral approaches and all review positions start on walkable floor',()=>{
 const w=new Walk('house',false,0);
 for(const s of studies){
  assert.ok(lookAtStudy(w,s.id),s.id);
  assert.equal(w.room,s.visit.split('/')[0]);assert.equal(w.x,s.x);assert.equal(w.z,s.z);
  assert.ok(Number.isFinite(w.pitch+w.yaw))
 }
 assert.equal(lookAtStudy(w,'invalid'),false);
 for(const sign of [-1,1]){
  const p=portals.find(x=>x.key==='pit'&&Math.sign(x.x)===sign)!;
  const near=seats.filter(c=>Math.sign(c.x)===sign&&Math.abs(c.z-p.z)<1.02);
  assert.ok(near.length>0);
  for(const c of near){
   const outer=Math.abs(c.x)+c.w*.55*Math.cos(c.yaw)+.216*Math.abs(Math.sin(c.yaw));
   assert.ok(Math.abs(p.x)-outer>1.008)
  }
 }
});

// Edge incidence is checked after welding the duplicate UV seams.
function closedCushion(geo:BufferGeometry){
 const p=geo.getAttribute('position'),idx=geo.index!.array,counts=new Map<string,number>();
 const key=(i:number)=>[p.getX(i),p.getY(i),p.getZ(i)].join(',');
 for(let n=0;n<idx.length;n+=3)for(let k=0;k<3;k++){
  const a=key(idx[n+k]),b=key(idx[n+(k+1)%3]);assert.notEqual(a,b);
  const id=a<b?a+'|'+b:b+'|'+a;
  counts.set(id,(counts.get(id)??0)+1)
 }
 for(const [key,n] of counts)assert.equal(n,2,'open cloth near '+key);
}

for(const q of ['low','high'] as const)test(q+' • terminal feet, cold and hot, exactly follow their own seat',()=>{
 const room=new Group();
 for(const name of ['stalls_seat_frames','stalls_seat_cushions','broken_seats']){
  const old=new Group();old.name=name;room.add(old)
 }
 const p=new Parterre(room,q),field=new Float32Array(4*seats.length);
 for(let i=0;i<field.length;i++)field[i]=(i%197)/198;
 const mat=new Matrix4(),ref=new Matrix4(),v=new Vector3();
 try{
  for(const t of [39,125.55,133.4,146,39]){
   const state=t===39?EMPTY_VIEW:historyView(t);
   p.apply(state,t===39?undefined:field);
   for(const divided of [false,true]){
    const name=divided?'numbered_stalls':'continuous_benches';
    const mesh=(suffix:string)=>p.root.getObjectByName(name+suffix) as InstancedMesh;
    const legs=mesh('_terminal'),seat=mesh('_joinery'),cloth=mesh('_upholstery');
    const cells=benchCells(divided);
    assert.equal(legs.count,divided?10:18);closedCushion(cloth.geometry);
    if(divided){
     assert.equal(cells.length,74);assert.equal(cells.filter(c=>c.row.kind==='wing').length,26);
     const back=seat.geometry.getAttribute('position'),velvet=cloth.geometry.getAttribute('position');
     let crown=0,shoulder=0;
     for(let i=0;i<back.count;i++){
      const x=Math.abs(back.getX(i)),y=back.getY(i);
      if(x<.01)crown=Math.max(crown,y);
      if(x>.415)shoulder=Math.max(shoulder,y);
      assert.ok(back.getZ(i)<.216)
     }
     // Adjacent crowns need a visible dip. Keep velvet clear of shared posts.
     assert.ok(crown>.82&&crown<.84&&shoulder<crown-.048);
     for(let i=0;i<velvet.count;i++){
      assert.ok(Math.abs(velvet.getX(i))<.463);
      assert.ok(velvet.getY(i)<crown)
     }
     const tris=(o:InstancedMesh)=>o.count*o.geometry.index!.count/3;
     assert.ok(tris(seat)+tris(cloth)+tris(legs)<(q==='high'?45000:16000))
    }
    const live=legs.geometry.getAttribute('benchLive'),pos=legs.geometry.getAttribute('position');
    let j=0;
    for(let i=0;i<cells.length;i++){
     const c=cells[i];if(!c.rightEnd)continue;
     seat.getMatrixAt(i,mat);legs.getMatrixAt(j,ref);
     assert.ok(mat.equals(ref));
     assert.equal(live.getX(j),t===39?0:field[4*c.id]);
     if(t===39){
      const touches=new Set<number>();
      for(let k=0;k<pos.count;k++)if(pos.getY(k)===0){
       v.fromBufferAttribute(pos,k).applyMatrix4(mat);
       assert.ok(Math.abs(v.y-c.y)<1e-6);
       touches.add(Math.sign(pos.getZ(k)))
      }
      assert.equal(touches.size,2)
     }
     j++
    }
    assert.equal(j,legs.count)
   }
  }
 }finally{p.dispose()}
});
