import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createLevelFinish} from '../../src/levelFinish';
import {camera,eye,fixture,shader} from './fixture';

for(const q of ['high','low'] as const){
 test('G30 '+q+' · exact A/B at animated poses, joints and sight lines',()=>{
  const rig=fixture(q);
  const {root,level,finish,parts,original,pose}=rig;
  try{
   assert.equal(createLevelFinish(level.root,q),finish);
   const other:T.Mesh[]=[];
   root.traverse(m=>{if(m instanceof T.Mesh&&!parts.includes(m))other.push(m)});
   const table=other.map(m=>m.material);
   const coated=parts.map(m=>m.material);
   const geos=parts.map(m=>m.geometry);
   const raw=geos.map(g=>Object.entries(g.attributes).map(([name,b])=>({name,b,bytes:b.array.slice()})));
   const total=geos.reduce((sum,g)=>sum+g.attributes.position.count/3,0);
   assert.equal(total,q==='high'?1870:1167);
   const snap=()=>({
    reading:{...level.reading()},world:parts.map(m=>m.matrixWorld.toArray()),
    visible:level.root.visible,children:level.root.children.length
   });
   const previous=new Map<number,ReturnType<typeof snap>>();
   const viewports=[[1280,720],[320,568]];
   const lens=viewports.map(([w,h])=>camera(w,h));
   const ray=new T.Raycaster();
   const pin=parts[1].parent!,stock=parts[0];
   const image=(v:T.Vector3,i:number)=>{
    const p=v.clone().project(lens[i]);
    assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<1);
    return new T.Vector2(p.x*viewports[i][0]/2,p.y*viewports[i][1]/2)
   };
   const check=(f:number)=>{
    const all:T.Mesh[]=[];root.traverseVisible(m=>{if(m instanceof T.Mesh)all.push(m)});
    const visible=(target:T.Vector3,want:T.Mesh)=>{
     ray.set(eye,target.clone().sub(eye).normalize());
     const h=ray.intersectObjects(all,false)[0];
     assert.equal(h?.object.name,want.name);
     assert.equal(h?.object,want);
     return h!
    };
    for(const y of [-.016,-.075,-.127])visible(pin.localToWorld(new T.Vector3(0,y,0)),parts[1]);
    visible(pin.localToWorld(new T.Vector3(0,-.191,0)),parts[2]);
    const line=visible(stock.localToWorld(new T.Vector3(0,.018,-.029)),stock);
    assert.ok(stock.geometry.getAttribute('color').getX(line.face!.a)<.08);
    const mark=stock.localToWorld(new T.Vector3(0,.02546,-.019)),tip=pin.localToWorld(new T.Vector3(0,-.192,0));
    for(let i=0;i<lens.length;i++){
     const px=image(tip,i).distanceTo(image(mark,i));
     if(f===0)assert.ok(px<.1);
     if(f===1)assert.ok(px>8,'tip-to-mark projection '+px)
    }
   };
   for(const n of [...Array.from({length:101},(_,i)=>i),1,100,26,0,50,100,0]){
    const f=n/100;
    finish.apply(false);pose(f);
    const before=snap();
    if(previous.has(n))assert.deepEqual(before,previous.get(n));
    previous.set(n,before);
    parts.forEach((m,i)=>assert.equal(m.material,original[i]));
    if(n%25===0)check(f);
    finish.apply(true);pose(f);finish.apply(true);
    assert.deepEqual(snap(),before);
    parts.forEach((m,i)=>{assert.equal(m.geometry,geos[i]);assert.equal(m.material,coated[i])});
    if(n%25===0)check(f);
   }
   for(const amount of [0,.001,.27,.85,1,.85,0]){
    finish.apply(false);pose(.4,amount);const a=snap();
    finish.apply(true);pose(.4,amount);assert.deepEqual(snap(),a);
    let count=0;level.root.traverseVisible(m=>{if(m instanceof T.Mesh)count++});
    assert.equal(count,amount>0?3:0)
   }
   for(let i=0;i<geos.length;i++)for(const {name,b,bytes} of raw[i]){
    assert.equal(geos[i].getAttribute(name),b);assert.deepEqual(b.array,bytes)
   }
   other.forEach((m,i)=>assert.equal(m.material,table[i]));
   assert.ok(original.every(m=>!shader(m).uniforms.uLevelGrain))
  }finally{rig.dispose()}
 });
 test('G30 '+q+' · shared shader, fibre scale, lifecycle',()=>{
  const rig=fixture(q);
  try{
   const {level,finish,parts,original}=rig;
   const mats=parts.map(m=>m.material);
   const hooks=mats.map(shader);
   const t=hooks[0].uniforms.uLevelGrain.value as T.DataTexture;
   assert.equal(t.format,T.RGFormat);assert.ok(t.generateMipmaps);
   assert.ok(t.image.data instanceof Uint8Array);
   const pixels=t.image.data;
   assert.equal(pixels.byteLength,16384);
   let along=0,across=0,slope=0;
   for(let i=0;i<8192;i++){
    along+=Math.abs(pixels[2*i]-pixels[(2*i+2)%16384]);
    across+=Math.abs(pixels[2*i]-pixels[(2*i+256)%16384]);
    slope+=Math.abs(pixels[2*i+1]-127.5)
   }
   assert.ok(across>2.8*along&&slope/8192>12);
   hooks.forEach((s,i)=>{
    assert.equal(s.uniforms.uLevelGrain.value,t);
    assert.equal(s.uniforms.uLevelPart.value,i);
    assert.equal(s.vertexShader,hooks[0].vertexShader);
    assert.equal(s.fragmentShader,hooks[0].fragmentShader);
    assert.equal(mats[i].customProgramCacheKey(),mats[0].customProgramCacheKey());
    assert.match(s.fragmentShader,/texture2D\(uLevelGrain/);
    assert.ok(s.fragmentShader.indexOf('axis=normalMatrix')<s.fragmentShader.indexOf('#include <lights_physical_fragment>'));
    assert.equal(s.vertexShader.replace('varying vec3 vLevelMM;\n','').replace('\n vLevelMM=position*1000.;\n',''),T.ShaderLib.standard.vertexShader);
    assert.equal(mats[i].side,original[i].side);assert.equal(mats[i].depthWrite,original[i].depthWrite);
    assert.equal(mats[i].emissive.getHex(),0)
   });
   let freed=0,base=0;
   for(const resource of [...mats,t])resource.addEventListener('dispose',()=>freed++);
   for(const m of original)m.addEventListener('dispose',()=>base++);
   finish.dispose();finish.dispose();finish.apply(true);
   assert.equal(freed,4);assert.equal(base,0);
   parts.forEach((m,i)=>assert.equal(m.material,original[i]));
   const next=createLevelFinish(level.root,q);
   const again=shader(parts[0].material).uniforms.uLevelGrain.value as T.DataTexture;
   assert.notEqual(again,t);assert.deepEqual(again.image.data,pixels);
   again.addEventListener('dispose',()=>freed++);
   for(const m of parts)m.material.addEventListener('dispose',()=>freed++);
   level.dispose();next.dispose();assert.equal(freed,8);assert.equal(base,3)
  }finally{rig.dispose()}
 })
}
