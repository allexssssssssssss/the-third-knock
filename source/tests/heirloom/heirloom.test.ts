import test from 'node:test';
import assert from 'node:assert/strict';
import {DataTexture,Mesh,MeshStandardMaterial,Vector3,type Object3D,type WebGLRenderer} from 'three';
import {Cast} from '../../src/director/actors';
import {BLOWS} from '../../src/director/score';
import {Lens,storyCamera} from '../../src/director/camera';
import {SITE,type Quality} from '../../src/contracts';
import {createHeirloom} from '../../src/heirloom';

const band='heirloom_three_cuts';
function visible(cast:Cast,name:RegExp){
  const found:Object3D[]=[];
  cast.group.traverseVisible(o=>{if(name.test(o.name))found.push(o)});
  return found;
}
function pose(cast:Cast,t:number){
  const lens=new Lens();
  lens.set(storyCamera(t),1280,720);
  cast.apply(lens.camera,t,'past');
}
function uniforms(cast:Cast){
  const m=(cast.group.getObjectByName(band) as Mesh).material as MeshStandardMaterial;
  const shader={uniforms:{},vertexShader:'',fragmentShader:''};
  m.onBeforeCompile(shader as Parameters<typeof m.onBeforeCompile>[0],{} as WebGLRenderer);
  return shader.uniforms as {hYears:{value:number},hSmoke:{value:number},hPads:{value:DataTexture}};
}

for(const q of ['high','low'] as Quality[]){
  test(q+' | three origins, one dent, no change to deformed hands or motion',()=>{
    const cast=new Cast(q);
    const unit=createHeirloom(cast.group,q);
    for(const t of [...BLOWS,55.36,58.4,59.5,60.9,62.65,62.66,22.17,69.57,154.84]){
      pose(cast,t);cast.group.updateMatrixWorld(true);
      const old=visible(cast,/.*/).filter(o=>o.name!==band);
      const before=old.map(o=>o.matrixWorld.toArray());
      const skin=visible(cast,/^finger_.*_skin$|^performer_palm$/) as Mesh[];
      const surface=()=>skin.map(o=>o.geometry.getAttribute('position').array.slice());
      const vertices=surface();
      unit.apply(t);cast.group.updateMatrixWorld(true);
      assert.deepEqual(old.map(o=>o.matrixWorld.toArray()),before);
      assert.deepEqual(surface(),vertices);
      const n=t===62.66?0:1,pass=t>=55.36&&t<62.66;
      assert.equal(skin.length,6*(n+Number(pass)));
      assert.equal(visible(cast,/^finger_thumb_skin$/).length,n+Number(pass));
      assert.equal(visible(cast,/^performer_wedding_band$/).length,Number(pass));
      assert.equal(visible(cast,/^prop_baton$|^father_to_son$/).length,n);
      assert.equal(visible(cast,/^heirloom_three_cuts$/).length,n);
      assert.equal(visible(cast,/^baton_(wrap|walnut|brass)$/).length,n*3);
      if(!BLOWS.some(v=>t===v))continue;
      const foot=visible(cast,/^contact_baton_foot$/)[0].getWorldPosition(new Vector3());
      const dent=visible(cast,/^contact_baton_dent$/)[0];
      assert(foot.distanceTo(new Vector3(...SITE.notch).add(new Vector3(0,t===BLOWS[0]?.002:.003,0)))<1e-8);
      assert.deepEqual(dent.position.toArray(),[-.00068,.0021,.0138]);
      assert(new Vector3(0,0,1).transformDirection(dent.matrixWorld)
        .distanceTo(new Vector3(.70,0,.714).normalize())<1e-7);
    }
    unit.dispose();cast.dispose();
  });

  test(q+' | independent contact regions, release, seek and wear',()=>{
    const cast=new Cast(q),unit=createHeirloom(cast.group,q);
    const u=uniforms(cast),image=u.hPads.value.image;
    const sample=(t:number)=>{
      pose(cast,t);unit.apply(t);
      const pixels=Uint8Array.from(image.data as Uint8Array);
      const peak=(lo:number,hi:number)=>Math.max(...pixels.slice(
        Math.ceil((lo-125)*image.height/384)*image.width,Math.floor((hi-125)*image.height/384)*image.width));
      return {father:peak(220,291),son:peak(340,405),years:u.hYears.value,smoke:u.hSmoke.value,pixels};
    };
    const a=sample(59.5);
    assert(a.father>230&&a.son>230&&a.years>=.63&&a.smoke===0);
    const old=sample(154.53);
    assert.equal(old.smoke,1);assert.equal(old.years,1);
    assert.deepEqual(sample(59.5),a);
    const early=sample(57.9),late=sample(61.5);
    assert(early.father>230&&early.son===0);
    assert(late.son>230&&late.father===0);
    const release=Array.from({length:31},(_,i)=>sample(60+i/60).father);
    assert(release.some(v=>v>0&&v<220));
    assert.equal(sample(22.53).years,0);
    assert(sample(69.53).years>a.years);
    assert(Math.abs(sample(59.0001).years-sample(58.9999).years)<1e-7);
    // Real skin only. Moving just the finger surface in a separate
    // test fixture must leave no phantom imprint from the wrist or palm.
    pose(cast,59.5);
    for(const m of visible(cast,/^finger_.*_skin$/))m.position.x+=2;
    unit.apply();
    assert.equal(u.hYears.value,0);
    assert.equal(Math.max(...Array.from(image.data as Uint8Array)),0);
    unit.dispose();cast.dispose();
  });

  test(q+' | budget, clone ownership, restoration and reattachment',()=>{
    const cast=new Cast(q),sources=new Map<Mesh,MeshStandardMaterial>();
    let originalDisposals=0;
    cast.group.traverse(o=>{
      if(!(o instanceof Mesh))return;
      sources.set(o,o.material);
      o.material.addEventListener('dispose',()=>originalDisposals++);
      o.geometry.addEventListener('dispose',()=>originalDisposals++);
    });
    for(const level of [q,q==='high'?'low':'high'] as const){
      const unit=createHeirloom(cast.group,level);
      const owned=new Set<MeshStandardMaterial>(),copies=new Map<MeshStandardMaterial,MeshStandardMaterial>();
      const bands:Mesh[]=[];
      cast.group.traverse(o=>{if(o instanceof Mesh&&o.name===band)bands.push(o)});
      assert.equal(bands.length,3);
      const g=bands[0].geometry;
      assert(g.index!.count/3<=(level==='high'?3600:1280));
      for(const o of bands){
        assert.equal(o.userData.evidence,'invented');
        assert.equal(o.geometry,g);
        assert.equal(o.material,bands[0].material);
        owned.add(o.material as MeshStandardMaterial);
      }
      const p=g.getAttribute('position'),normal=g.getAttribute('normal');
      for(let i=0;i<p.count;i++){
        assert(p.getY(i)>.14799&&p.getY(i)<.20456);
        assert(Math.hypot(p.getX(i),p.getZ(i))<.0207);
        assert(Math.abs(new Vector3().fromBufferAttribute(normal,i).length()-1)<1e-5);
      }
      // Reject folded strips even on the unseen side, allowing flat end caps.
      const columns=level==='high'?48:20,rows=level==='high'?34:29;
      for(let i=0;i<columns;i++)for(let j=1;j<rows;j++){
        const k=i*rows+j;
        assert(p.getY(k)>=p.getY(k-1),'reversed edge at '+i+','+j);
      }
      for(const [mesh,source] of sources){
        if(!/^baton_(wrap|walnut|brass)$/.test(mesh.name)){assert.equal(mesh.material,source);continue}
        const m=mesh.material as MeshStandardMaterial;
        assert.notEqual(m,source);assert.notEqual(m.onBeforeCompile,source.onBeforeCompile);
        if(copies.has(source))assert.equal(m,copies.get(source));
        copies.set(source,m);owned.add(m);
      }
      assert.equal(copies.size,6);
      const resources=[...owned,g,uniforms(cast).hPads.value];
      const calls=resources.map(()=>0);
      resources.forEach((r,i)=>r.addEventListener('dispose',()=>calls[i]++));
      pose(cast,59.5);unit.apply(59.5);
      unit.dispose();unit.dispose();unit.apply(22.53);
      assert(calls.every(c=>c===1));assert.equal(originalDisposals,0);
      for(const [o,m] of sources)assert.equal(o.material,m);
      assert.equal(cast.group.getObjectByName(band),undefined);
    }
    cast.dispose();
  });
}
