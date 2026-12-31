import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Group,Mesh,Vector3,Light,Camera,type BufferGeometry,type MeshStandardMaterial} from 'three';
import {EMPTY_VIEW,SITE,type View} from '../../src/contracts';
import {createDrape,type Drape} from '../../src/drape';

type Rig=ReturnType<typeof createDrape>;
const grand:Drape='grand';
const view=(time=2.38,soot=0,fall=0):View=>({...EMPTY_VIEW,time,
  soot:{...EMPTY_VIEW.soot,stage:soot},fall:{...EMPTY_VIEW.fall,stage:fall}});
const mesh=(d:Rig,name:string)=>d.root.getObjectByName('grand_'+name) as Mesh<BufferGeometry,MeshStandardMaterial>;
function state(d:Rig){
  const h=createHash('sha256');
  d.root.traverse(o=>{
    h.update(JSON.stringify([o.name,o.visible,o.matrixWorld.elements]));
    if(o instanceof Mesh){
      const g=o.geometry as BufferGeometry;
      h.update(JSON.stringify([o.material.color,g.drawRange,g.boundingSphere,g.boundingBox]));
      for(const a of [g.index!,...Object.values(g.attributes)]){
        h.update(Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength));
      }
    }
  });
  return h.digest('hex');
}
for(const quality of ['high','low'] as const){
  const high=quality==='high',n=high?204:120,m=high?76:44;
  test(quality+' / absolute split, rewind, independent sheet, endpoint clamps',()=>{
    const d=createDrape(quality);
    const render=(v:View,lift:number)=>{d.apply(v,grand,lift);return state(d)};
    const a=view(),b={...view(12.1,.95,.37),era:'night' as const,
      device:{closure:.53,breach:.14,char:.36,jammed:true,fit:.87}};
    const inputs=JSON.stringify([a,b]);
    const half=render(a,.4),damaged=render(b,.06);
    assert.notEqual(half,damaged);
    assert.equal(render(a,.4),half);
    assert.equal(render({...a,device:b.device},.4),half);
    assert.equal(render({...a,device:{...b.device,closure:1,breach:.29}},.4),half);
    assert.equal(render(b,.06),damaged);
    const open=render(a,1),closed=render(a,0);
    assert.notEqual(open,closed);
    assert.equal(render(view(11),-1),closed);
    assert.equal(render(a,NaN),closed);
    assert.equal(render(view(11),1.7),open);
    assert.equal(render({...b,era:'repaired'},1),open);
    assert.equal(render(a,0),closed);
    assert.equal(JSON.stringify([a,b]),inputs);
    d.dispose();
  });

  test(quality+' / portal coverage, unbroken hem, folds, travel and windlass',()=>{
    const d=createDrape(quality);
    const cloth=mesh(d,'pleated_drop_and_fixed_returns').geometry;
    const p=cloth.getAttribute('position'),drum=mesh(d,'six_spoke_windlass');
    const turns=mesh(d,'winding_hemp'),cord=mesh(d,'seven_travelling_lines').geometry.getAttribute('position');
    const tassel=mesh(d,'tassel_right');
    let length=0,last=-1;
    for(const open of [0,.1,.4,.71,.91,1]){
      d.apply(view(),grand,open);
      assert.ok(p.getX(0)<-SITE.portalWidth/2&&p.getX(n)>SITE.portalWidth/2);
      let lo=Infinity,hi=0,deep=0,near=-Infinity;
      for(let i=0;i<=n;i++){
        lo=Math.min(lo,p.getY(i));hi=Math.max(hi,p.getY(i));
        deep=Math.min(deep,p.getZ(i));near=Math.max(near,p.getZ(i));
        assert.ok(Math.abs(p.getY(m*(n+1)+i)-13.94)<1e-5);
        if(!open)assert.ok(p.getY(i)+p.getZ(i)/24<.06);
      }
      for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
        const k=j*(n+1)+i;
        if(i)assert.ok(p.getX(k)>p.getX(k-1));
        if(j)assert.ok(p.getY(k)>p.getY(k-n-1));
        if(i<n&&j<m){
          const idx=6*(j*n+i);
          assert.equal(cloth.index!.getX(idx),k);
          assert.equal(cloth.index!.getX(idx+5),k+n+2);
        }
      }
      assert.ok(near-deep>.31&&lo>last);last=lo;
      if(open===1)assert.ok(lo>9.2&&hi-lo>.5);
      if(open===.4)assert.ok(lo>3.2&&hi<4.1&&hi-lo>.46);
      // Seven first rings on the free edge, six vertices per section.
      for(let j=0;j<7;j++){
        const ring=18*(j+1),base=j*n/6;
        assert.ok(Math.abs(cord.getY(ring)-p.getY(base)-.102)<1e-5);
        assert.ok(Math.abs(cord.getX(ring)-p.getX(base)-.018)<1e-5);
        assert.ok(Math.abs(cord.getZ(ring)-p.getZ(base)+.012)<1e-5);
      }
      assert.ok(drum.position.x>SITE.portalWidth/2);
      assert.ok(Math.abs(drum.rotation.x+2*Math.PI*9.72*open/Math.hypot(2*Math.PI*.369,.059))<1e-6);
      assert.equal(turns.rotation.x,drum.rotation.x);
      assert.ok(turns.geometry.drawRange.count>length);length=turns.geometry.drawRange.count;
      assert.equal(tassel.rotation.z!==0,open>0&&open<1);
    }
    d.apply(view(0),grand,.4);
    const angle=tassel.rotation.z,y=p.getY(n/2),rot=drum.rotation.x;
    d.apply(view(.49),grand,.4);
    assert.notEqual(tassel.rotation.z,angle);assert.notEqual(p.getY(n/2),y);
    assert.equal(drum.rotation.x,rot);
    d.dispose();
  });

  test(quality+' / full world-space envelope, raked floor and budgets',t=>{
    const d=createDrape(quality),v=new Vector3();
    let zMin=0,zMax=-10,yMax=0,deck=5,edge=5,facade=-10,draws=0,triangles=0;
    for(let j=0;j<=12;j++){
      d.apply(view(j*.51,j>10?.83:0,j===12?.4:0),grand,Math.min(1,j/10));
      d.root.traverseVisible(o=>{
        assert.equal(o.userData.evidence,'invented');
        assert.ok(!(o instanceof Light||o instanceof Camera));
        if(!(o instanceof Mesh))return;
        const g=o.geometry as BufferGeometry;
        if(!j){draws++;triangles+=g.index!.count/3}
        const p=g.getAttribute('position');
        for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite));
        assert.ok(g.index!.array.every(i=>i>=0&&i<p.count));
        for(let i=0;i<p.count;i++){
          v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);
          const {x,y,z}=v;
          if(Math.abs(x)>SITE.portalWidth/2||y>SITE.portalHeight)facade=Math.max(facade,z);
          zMin=Math.min(zMin,z);zMax=Math.max(zMax,z);yMax=Math.max(yMax,y);
          deck=Math.min(deck,y+z/24);
          if(o.name==='grand_hanging_fringe')edge=Math.min(edge,y+z/24);
          if(y>8)assert.ok(Math.abs(x)<8.74);
        }
      });
    }
    assert.ok(deck>=-1e-6&&deck<1e-5&&edge>.007&&edge<.012);
    assert.ok(zMin> -2.90&&zMax< -.43&&facade< -.625&&yMax<=19.131);
    assert.ok(draws<=(high?18:10)&&triangles<=(high?100000:42000));
    t.diagnostic(JSON.stringify({draws,triangles,zMin,zMax,yMax,facade,deck,edge}));
    d.dispose();
  });

  test(quality+' / separate soot and collapse, visibility and repair',()=>{
    const d=createDrape(quality);
    const g=mesh(d,'pleated_drop_and_fixed_returns').geometry;
    const p=g.getAttribute('position'),col=g.getAttribute('color');
    d.apply(view(),grand,0);
    const clean=state(d),light=col.getX(n/2),bottom=p.getY(n/2);
    d.apply(view(2.38,.36),grand,0);
    assert.ok(col.getX(n/2)<light&&p.getY(n/2)<bottom+.01);
    d.apply(view(2.38,.96),grand,0);
    assert.ok(p.getY(n/2)>bottom+1);
    d.apply(view(2.38,0,.45),grand,0);
    const heights=Array.from({length:n+1},(_,i)=>p.getY(i));
    assert.ok(Math.max(...heights)-Math.min(...heights)>4);
    assert.equal(d.root.getObjectByName('grand_passament')!.visible,false);
    assert.equal(mesh(d,'seven_travelling_lines').visible,false);
    assert.ok(mesh(d,'six_spoke_windlass').rotation.x===0);
    for(const era of ['timber','dismantled','ruin'] as const){
      d.apply({...view(),era},grand,0);assert.equal(d.root.visible,false);
    }
    d.apply({...view(),build:.849},grand,0);assert.equal(d.root.visible,false);
    d.apply({...view(),build:.85},grand,0);assert.equal(d.root.visible,true);
    d.apply(view(4,1,.85),grand,.7);assert.equal(d.root.visible,false);
    d.apply({...view(5,1,1),era:'repaired'},grand,0);assert.equal(state(d),clean);
    d.dispose();
  });

  test(quality+' / resources retained across poses and released exactly once',()=>{
    const d=createDrape(quality);
    assert.ok(d.root instanceof Group);
    const resources=()=>{
      const refs=new Set<BufferGeometry|MeshStandardMaterial|import('three').Texture>();
      d.root.traverse(o=>{
        if(o instanceof Mesh){
          refs.add(o.geometry);refs.add(o.material);
          if(o.material.map)refs.add(o.material.map);
        }
      });
      return [...refs];
    };
    const refs=resources(),events=refs.map(()=>0);
    refs.forEach((r,i)=>r.addEventListener('dispose',()=>{events[i]++}));
    for(const f of [0,.45,1,0]){
      d.apply(view(3,f,f),grand,1-f);
      const live=resources();
      assert.equal(live.length,refs.length);
      live.forEach((r,i)=>assert.equal(r,refs[i]));
    }
    assert.ok(events.length>10);assert.deepEqual(events,refs.map(()=>0));
    d.dispose();d.dispose();d.apply(view(),grand,.5);
    assert.deepEqual(events,refs.map(()=>1));
    assert.equal(d.root.visible,false);assert.equal(d.root.children.length,0);
  });
}
