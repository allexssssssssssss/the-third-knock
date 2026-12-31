import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {
  BufferGeometry, DataTexture, Mesh, MeshStandardMaterial, Raycaster, Vector3, Vector4
} from 'three';
import {buildStore} from '../../src/protection/store';
import {
  applySootToMaterials, createProtectionMaterials, disposeProtectionMaterials
} from '../../src/protection/materials';
import {rackPoint} from '../../src/rackTrace/pose';
import {createSceneryBurn} from '../../src/scorchedFlats';
import {compile, field, stencil} from './stencil';

type Panel = Mesh<BufferGeometry, MeshStandardMaterial>;
type Grid = ReturnType<typeof stencil>;
const near = (a:number,b:number,eps=2e-6) => assert.ok(Math.abs(a-b)<eps, a+' vs '+b);
const row = (a:Vector4,p:Vector3) => a.x*p.x + a.y*p.y + a.z*p.z + a.w;

function rayPairs(store: ReturnType<typeof buildStore>, front: Panel, back: Panel, grid: Grid) {
  const pos = front.geometry.getAttribute('position');
  for (const fall of [0,.45,.83,.94,1]) {
    store.apply(true,fall,fall===1);
    store.group.updateMatrixWorld(true);
    for (let i=0;i<5;i++) {
      const o = new Vector3().fromBufferAttribute(pos,i*6);
      const u = new Vector3().fromBufferAttribute(pos,i*6+1).sub(o);
      const v = new Vector3().fromBufferAttribute(pos,i*6+2).sub(o).sub(u);
      const n = new Vector3().crossVectors(u,v).transformDirection(front.matrixWorld);
      for (const [x,y] of [[.5,.5],[.12,.31],[.88,.84]]) {
        const p = o.clone().addScaledVector(u,x).addScaledVector(v,y);
        front.localToWorld(p);
        if (!i && x===.5) {
          const mark=rackPoint(false,fall);
          near(p.distanceTo(new Vector3(mark.x,mark.y,mark.z)),0);
        }
        // Verify corresponding hits from opposite sides, including the two
        // reversed narrower backs, with the actual toe rotation and stage rake.
        for (const side of [-1,1]) {
          const beam = new Raycaster(p.clone().addScaledVector(n,side*.08), n.clone().multiplyScalar(-side),0,.15);
          const hits = beam.intersectObjects([front,back],false);
          const a=hits.find(hit=>hit.object===front), b=hits.find(hit=>hit.object===back);
          assert.ok(a && b);
          assert.equal(Math.floor(a.faceIndex!/2),i);
          assert.equal(Math.floor(b.faceIndex!/2),i);
          // Rotating the inset by PI reverses its depth as well as its U direction.
          near(Math.abs(b.distance-a.distance), .052*(i%2 ? .53+.12 : .53-.08));
          const pA=front.worldToLocal(a.point), pB=back.worldToLocal(b.point);
          const xa=row(grid.u[i],pA), ya=row(grid.v[i],pA);
          const xb=row(grid.u[i],pB), yb=row(grid.v[i],pB);
          near(xa,x); near(ya,y); near(xb,x); near(yb,y);
          near(grid.arrival(i,xa,ya),grid.arrival(i,xb,yb),1e-5);
        }
      }
    }
  }
}

for (const quality of ['high','low'] as const) {
  test(quality+' | five real tilted pairs, independent masks, no hole on moon or anchor', () => {
    const mats=createProtectionMaterials(quality), store=buildStore(mats,quality);
    const group=store.stockGroup, front=group.getObjectByName('store_flats_canvas_front') as Panel;
    const back=group.getObjectByName('store_flats_canvas_back') as Panel;
    const meshes=group.children.slice(), geo=store.geometries.map(g=>Object.values(g.attributes).map(a=>a.array.slice()));
    const shared = new Mesh(front.geometry,mats.sceneryFront);
    const marker = () => 'upstream';
    mats.sceneryFront.customProgramCacheKey = marker;
    mats.sceneryFront.onBeforeCompile = shader => {shader.uniforms.upstream={value:7};};
    const burn=createSceneryBurn(group,quality);
    try {
      assert.equal(createSceneryBurn(group,quality),burn);
      assert.notEqual(front.material,mats.sceneryFront);
      assert.notEqual(back.material,mats.linenBack);
      assert.equal(shared.material,mats.sceneryFront);
      assert.equal(shared.material.customProgramCacheKey,marker);
      assert.equal(compile(shared.material).uniforms.uSpareBurn,undefined);
      assert.equal(front.material.map,mats.sceneryFront.map);
      assert.equal(back.material.map,mats.linenBack.map);
      assert.equal((group.children[0] as Panel).material,mats.oak);
      const a=compile(front.material), b=compile(back.material), u=a.uniforms;
      assert.equal(u.upstream.value,7);
      assert.ok(front.material.customProgramCacheKey().startsWith(marker()+'/'));
      assert.equal(u.uSpareCloth,b.uniforms.uSpareCloth);
      assert.equal(u.uSpareBurn,b.uniforms.uSpareBurn);
      assert.equal((u.uSpareCloth.value as DataTexture).image.data.byteLength,65536);
      assert.equal((a.vertexShader.match(/gl_VertexID < 30/g) ?? []).length,1);
      assert.ok(a.fragmentShader.includes('uSpareBurn.x > 0.0 && vSpareLinen.z > -0.5'));
      assert.ok(a.fragmentShader.includes('if (margin < 0.0) discard'));
      assert.ok(a.fragmentShader.includes('uSpareBurn.y * hem'));
      assert.ok(back.geometry.getAttribute('position').count>30);
      const grid=stencil(u);
      rayPairs(store,front,back,grid);
      const sets=Array.from({length:5},(_,i)=>field(grid,i));
      assert.ok(sets[0].disc>1.3 && grid.arrival(0,.5,.5)>1.3);
      for (let i=0;i<5;i++) {
        const f=sets[i], small=f.survey(.39).open, large=f.survey(.65).open;
        assert.equal(f.survey(.1).open,0);
        assert.ok(small<.12 && large>small+.10 && large<.40);
        const lost=f.survey(1).open;
        assert.ok(lost>.36 && lost<.77);
        for (const t of [.39,.47,.65,.82,.95,1]) {
          const result=f.survey(t);
          assert.ok(result.largest < .004 && result.detached < .012,'unsupported patch on '+i+' at '+t);
        }
        for (let j=0;j<i;j++) {
          const different=f.values.reduce((n,x,k)=>n+Number((x<1)!==(sets[j].values[k]<1)),0);
          assert.ok(different>.18*f.values.length);
        }
      }
      const ver=front.material.version, mark=u.uSpareBurn.value;
      for (const [d,g,expected] of [[.65,.8,[.65,.8]],[1,0,[1,0]],[0,1,[0,0]],[.65,.8,[.65,.8]],
        [-1,1,[0,0]],[2,4,[1,1]],[NaN,1,[0,0]]] as const) {
        burn.apply(d,g);
        assert.deepEqual(mark.toArray(),expected);
        assert.equal(front.material.version,ver);
      }
      applySootToMaterials(mats,.71,0);
      assert.equal(front.material.color,mats.sceneryFront.color);
      assert.equal(back.material.color,mats.linenBack.color);
      assert.equal(group.children.length,meshes.length);
      meshes.forEach((m,i)=>assert.equal(group.children[i],m));
      assert.deepEqual(store.geometries.map(g=>Object.values(g.attributes).map(v=>v.array)),geo);
      let releases=0;
      for (const resource of [front.material,back.material,u.uSpareCloth.value as DataTexture]) {
        resource.addEventListener('dispose',()=>{++releases;});
      }
      burn.dispose(); burn.dispose();
      assert.equal(releases,3);
      assert.equal(front.material,mats.sceneryFront);
      assert.equal(back.material,mats.linenBack);
      const again=createSceneryBurn(group,quality), next=compile(front.material).uniforms;
      assert.deepEqual(next.uSpareCloth.value.image.data,grid.data);
      burn.apply(1,1); burn.dispose();
      assert.deepEqual(next.uSpareBurn.value.toArray(),[0,0]);
      again.dispose();
    } finally {
      burn.dispose();
      for (const g of store.geometries) g.dispose();
      disposeProtectionMaterials(mats);
    }
  });
}
