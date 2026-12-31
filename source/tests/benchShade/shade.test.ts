import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import * as T from 'three';
import {createBackstage} from '../../src/backstage';
import {createBenchSupport} from '../../src/benchSupport';
import {createBenchTools} from '../../src/benchTools';
import {makeTools} from '../../src/benchTools/geometry';
import {createBenchLevel} from '../../src/benchLevel';
import {createBenchShade} from '../../src/benchShade';
import {EMPTY_VIEW,type Quality} from '../../src/contracts';

const V=T.Vector3;
const bakeHash=(t:T.DataTexture)=>createHash('sha256').update(t.image.data).digest('hex');
function bytes(t:T.DataTexture){
  let n=0,w=t.image.width,h=t.image.height;
  assert.equal(t.format,T.RedFormat);
  assert.equal(t.type,T.UnsignedByteType);
  assert.ok(t.generateMipmaps && !t.flipY);
  for(;;){
    n+=w*h;if(w===1&&h===1)return n;
    w=Math.max(w>>1,1);h=Math.max(h>>1,1);
  }
}
function sample(t:T.DataTexture,p:T.Vector3){
  const {width:w,height:h,data}=t.image;
  const x=p.x*w-.5,z=p.z*h-.5,ix=Math.floor(x),iz=Math.floor(z);
  const read=(x:number,z:number)=>data[Math.min(h-1,Math.max(0,z))*w+Math.min(w-1,Math.max(0,x))]/255;
  const a=T.MathUtils.lerp(read(ix,iz),read(ix+1,iz),x-ix),b=T.MathUtils.lerp(read(ix,iz+1),read(ix+1,iz+1),x-ix);
  return T.MathUtils.lerp(a,b,z-iz);
}
function shader(mat:T.MeshStandardMaterial){
  const s={...T.ShaderLib.standard,uniforms:{}} as Parameters<typeof mat.onBeforeCompile>[0];
  mat.onBeforeCompile(s,{} as T.WebGLRenderer);
  return s;
}
function setup(q:Quality){
  const room=createBackstage(q),r=room.root;
  const support=createBenchSupport(r,q),tools=createBenchTools(r,q);
  const board=r.getObjectByName('bench_body') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
  const craft=r.getObjectByName('bench_craft') as T.Mesh;
  const mat=board.material;
  const pose=(f:number)=>{
    room.apply({...EMPTY_VIEW,era:'night',build:1,fall:{...EMPTY_VIEW.fall,stage:f},soot:{...EMPTY_VIEW.soot,stage:f}},1);
    support.update(f);tools.update(f);
  };
  return {r,board,craft,mat,tools,pose,release(){tools.dispose();support.dispose();room.dispose()}};
}

for (const q of ['low','high'] as const) {
  test(q+' | six receiver vertices, chained material and no added geometry',()=>{
    const s=setup(q),{r,mat,board}=s;
    const ids:number[]=[],map=mat.map,geo=board.geometry;
    r.traverse(o=>ids.push(o.id));
    const prior=mat.onBeforeCompile;
    mat.onBeforeCompile=function(shader,renderer){
      prior.call(mat,shader,renderer);
      shader.vertexShader+='\n// prior vertex';
      shader.fragmentShader+='\n// prior fragment';
    };
    mat.customProgramCacheKey=()=> 'bench-parent';
    const hook=mat.onBeforeCompile,cache=mat.customProgramCacheKey;
    const shade=createBenchShade(r,q);
    try{
      assert.equal(createBenchShade(r,q),shade);
      const program=shader(mat),u=program.uniforms;
      assert.ok(program.vertexShader.endsWith('// prior vertex'));
      assert.ok(program.fragmentShader.endsWith('// prior fragment'));
      assert.match(mat.customProgramCacheKey(),/^bench-parent\//);
      assert.match(program.fragmentShader,/outgoingLight\*=transmission;\s*}\s*#include <opaque_fragment>/);
      assert.doesNotMatch(program.fragmentShader,/gl_FragDepth/);
      assert.equal(mat.map,map);assert.equal(board.geometry,geo);
      const after:number[]=[];let count=0;
      r.traverse(o=>{
        after.push(o.id);
        if(!(o instanceof T.Mesh)||o.material!==mat)return;
        const {position:p,normal:n}=o.geometry.attributes;
        for(let i=0;i<p.count;i++){
          if(n.getY(i)>.999&&Math.abs(Math.abs(p.getX(i))-.96)<1e-5&&
             Math.abs(p.getY(i)-.86)<1e-5&&Math.abs(Math.abs(p.getZ(i))-.36)<1e-5){
            assert.equal(o.name,board.name);count++;
          }
        }
      });
      assert.deepEqual(after,ids);assert.equal(count,6);
      const version=mat.version;
      for(const on of [false,true,true,false,true]){
        shade.apply(on);assert.equal(u.uShadeOn.value,Number(on));
        assert.equal(mat.version,version);
      }
      assert.equal(u.uBenchVisibility.value.y,0);
    }finally{
      shade.dispose();shade.dispose();
      assert.equal(mat.onBeforeCompile,hook);assert.equal(mat.customProgramCacheKey,cache);
      s.release();
    }
  });

  test(q+' | each tool stays over its own shadow through the slide, repeated ticks and rewind',()=>{
    const s=setup(q),shade=createBenchShade(s.r,q);
    const u=shader(s.mat).uniforms;
    const tex=u.uCraftShade.value as T.DataTexture,stock=u.uLevelShade.value as T.DataTexture;
    const M=u.uCraftFromBoard.value as T.Matrix4;
    const before=bakeHash(tex),version=tex.version;
    const {geometry,ranges}=makeTools(q),p=geometry.attributes.position;
    try{
      const taps=ranges.map(({name,start,end})=>{
        let best=new V(),a=0;
        for(let i=start;i<end;i++){
          const v=new V().fromBufferAttribute(p,i);
          if(Math.abs(v.y-.86)>1e-6)continue;
          const amount=sample(tex,v.clone().applyMatrix4(M));
          if(amount>a){best=v;a=amount}
        }
        assert.ok(a>.08,name+' contact '+a);
        return {name,best,a};
      });
      assert.ok(bytes(tex)+bytes(stock)<=(q==='high'?1024*1024:256*1024));
      for(const f of [...Array.from({length:101},(_,i)=>i/100),1,.25,0,.33,1,.33,0]){
        s.pose(f);shade.update();
        assert.equal(tex.version,version);
        assert.equal(u.uBenchVisibility.value.x,1);
        for(const tap of taps){
          const xyz=tap.best.clone().applyMatrix4(s.craft.matrix);
          const shadeAt=sample(tex,xyz.applyMatrix4(M));
          assert.ok(Math.abs(shadeAt-tap.a)<1e-7,tap.name+' at '+f);
        }
        assert.equal(sample(tex,new V(.58,.86,.35).applyMatrix4(M)),0);
      }
      assert.equal(bakeHash(tex),before);
      s.tools.apply(false);shade.update();assert.equal(u.uBenchVisibility.value.x,0);
      s.tools.apply(true);shade.update();assert.equal(u.uBenchVisibility.value.x,1);
      s.craft.visible=false;shade.update();assert.equal(u.uBenchVisibility.value.x,0);
    }finally{geometry.dispose();shade.dispose();s.release()}
  });

  test(q+' | two distinct heel contacts, raised rail, lift, hide, removal and replay',()=>{
    const s=setup(q),shade=createBenchShade(s.r,q);
    const u=shader(s.mat).uniforms;
    const t=u.uLevelShade.value as T.DataTexture,M=u.uLevelFromBoard.value as T.Matrix4;
    const active=u.uBenchVisibility.value as T.Vector3;
    const initial=t.version,level=createBenchLevel(s.r,q);
    const occlusion=(x:number,z=0)=>sample(t,new V(.018+x,.86,z-.298).applyMatrix4(M));
    try{
      shade.update(level.root);assert.equal(active.y,0);assert.equal(t.version,initial);
      level.update(.01);shade.update(level.root);
      assert.ok(t.version>initial);
      const stamp=t.version,hash=bakeHash(t);
      const sweep=()=>{
        let prior=0,bias=Infinity;
        const values:number[]=[];
        for(let i=1;i<=100;i++){
          s.pose(i/100);level.update(i/100);shade.update(level.root);
          assert.equal(t.version,stamp);
          assert.ok(active.y>prior&&active.y<=1);
          assert.ok(active.z<=bias&&active.z>=0);
          prior=active.y;bias=active.z;
          values.push(prior,bias,...M.elements);
        }
        return values;
      };
      const a=sweep();
      assert.equal(active.y,1);assert.equal(active.z,0);
      assert.ok(occlusion(0)>.2&&occlusion(0)<.44);
      for(const x of [-.132,.132]){
        assert.ok(occlusion(x)>.8);
        const edge=occlusion(x,-.033);
        assert.ok(edge>.10&&edge<.36);
        assert.equal(occlusion(x,-.052),0);
      }
      assert.equal(occlusion(.20),0);
      shade.update();assert.equal(active.y,0);
      level.update(0);shade.update(level.root);assert.equal(active.y,0);
      assert.deepEqual(sweep(),a);
      assert.equal(bakeHash(t),hash);
      const stock=level.root.getObjectByName('level_stock')!;
      stock.visible=false;shade.update(level.root);assert.equal(active.y,0);
      stock.visible=true;shade.update(level.root);assert.equal(active.y,1);
      level.dispose();shade.update(level.root);assert.equal(active.y,0);
      assert.equal(t.version,stamp);
      // A replacement level has different geometry but the same sole.
      // Reuse both scratch arrays without retaining the previous bake.
      const replacement=createBenchLevel(s.r,q);
      try{
        const data=t.image.data;
        data.fill(255);
        replacement.update(1);shade.update(replacement.root);
        assert.equal(t.image.data,data);assert.equal(t.version,stamp+1);
        assert.equal(bakeHash(t),hash);
        assert.equal(active.y,1);
      }finally{replacement.dispose()}
    }finally{level.dispose();shade.dispose();s.release()}
  });
}

test('Replacement by quality, material-owned disposal and detached handle',()=>{
  const s=setup('low'),hook=s.mat.onBeforeCompile,key=s.mat.customProgramCacheKey;
  function observe(){
    const u=shader(s.mat).uniforms;
    let count=0;
    for(const slot of [u.uCraftShade,u.uLevelShade]){
      (slot.value as T.DataTexture).addEventListener('dispose',()=>count++);
    }
    return ()=>count;
  }
  const low=createBenchShade(s.r,'low'),old=observe();
  const high=createBenchShade(s.r,'high'),fresh=observe();
  try{
    assert.equal(old(),2);assert.equal(fresh(),0);
    low.dispose();low.update();low.apply(false);
    assert.equal(shader(s.mat).uniforms.uShadeOn.value,1);
    s.mat.dispose();assert.equal(fresh(),2);
    assert.equal(s.mat.onBeforeCompile,hook);assert.equal(s.mat.customProgramCacheKey,key);
    high.dispose();assert.equal(fresh(),2);
    const empty=createBenchShade(new T.Group(),'high');
    empty.apply(false);empty.update();empty.dispose();
  }finally{high.dispose();s.release()}
});
