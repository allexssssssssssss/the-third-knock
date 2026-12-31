import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {EMPTY_VIEW,type View} from '../../src/contracts';
import {createTheatre} from '../../src/theatre';
import {createStageThreshold} from '../../src/stageThreshold';
import {canStand} from '../../src/director/walkFloor';

const V=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);
const ruin:View={...EMPTY_VIEW,era:'ruin',age:1,fall:{hall:1,stage:1,roof:1,lamp:1},soot:{hall:.82,stage:1,roof:.56}};
const build=(value:number):View=>({...EMPTY_VIEW,era:'timber',build:value});
const get=(root:T.Object3D,name:string)=>root.getObjectByName(name) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
for(const q of ['high','low'] as const){
 test('stage returns '+q+' · 900 mm opening, blind back, rake, reversible poses',()=>{
  const t=createTheatre(q),shell=get(t.root,'auditorium_outer_shell');
  const source=shell.geometry,mat=shell.material,base=shell.children.length;
  const h=createStageThreshold(t.root,q);
  try{
   assert.equal(h,createStageThreshold(t.root,q));
   const pair=get(t.root,'stage_service_returns'),g=pair.geometry;
   assert.equal(shell.children.length,base+1);assert.equal(pair.parent,shell);
   assert.equal(pair.userData.evidence,'invented');
   assert.equal(pair.material.map,null);assert.ok(!pair.material.transparent&&pair.material.depthWrite);
   assert.equal(pair.material.emissive.getHex(),0);
   const id=g.index!,a=g.attributes;
   assert.ok(id.count/3<=(q==='high'?1300:900));
   const vertex=(i:number)=>new T.Vector3().fromBufferAttribute(a.position,id.getX(i));
   const n=new T.Vector3();
   let slope=0;
   for(let i=0;i<id.count;i+=3){
    const tri=new T.Triangle(vertex(i),vertex(i+1),vertex(i+2));
    assert.ok(tri.getArea()>1e-8);
    assert.ok(tri.getNormal(n).dot(new T.Vector3().fromBufferAttribute(a.normal,id.getX(i)))>.99999);
    for(const p of [tri.a,tri.b,tri.c]){
     assert.ok(Math.abs(p.x)>=9.95&&Math.abs(p.x)<11.17&&p.z>=-.422&&p.z<=1.771);
     if(p.z<0&&p.y<.024){assert.ok(Math.abs(p.y+p.z/24)<1e-7);slope++}
     if(p.z<0)assert.ok(p.y+p.z/24>-1e-7)
    }
   }
   assert.ok(slope>0);
   const ray=new T.Raycaster();
   const pose=(v:View)=>{t.apply(v);h.update(v);t.root.updateMatrixWorld(true)};
   const shown=()=>{let count=0;t.root.traverseVisible(o=>{if(o===pair)count++});return count};
   const shot=(x:number,y:number)=>{
    ray.set(V(x,y,-1.2),V(0,0,1));
    return ray.intersectObject(pair,false)[0]
   };
   for(const v of [EMPTY_VIEW,ruin,build(.34),build(.35),build(.61),build(.74),build(.75),{...EMPTY_VIEW,era:'dismantled'} as View,
    {...EMPTY_VIEW,era:'repaired'} as View,ruin,EMPTY_VIEW]){
    pose(v);
    assert.equal(shown(),v.era==='dismantled'||v.build<.35?0:1);
    assert.equal(g.drawRange.count<id.count,v.era==='timber'&&v.build<.75);
    if(shown())for(const s of [-1,1]){
     assert.equal(canStand('backstage',s*10.55,-.8),false);
     for(const x of [10.101,10.122,10.18,10.34,10.55,10.90,10.973,10.999]){
      for(const y of [.04,.17,.42,.90,1.04,1.77,2.1,2.218,2.23,2.37,2.6,7,16.49]){
       const hit=shot(s*x,y);assert.ok(hit,'unsealed sky at '+[s*x,y]);
       const z=hit.point.z;
       if(y<2.22)assert.ok(z>.29&&z<1.69,'obstruction at '+[x,y,z]);
       else assert.ok(z<-.29,'missing head')
      }
     }
    }
    h.apply(false);pose(v);assert.equal(shown(),0);h.apply(true);
    assert.equal(source,shell.geometry);assert.equal(mat,shell.material)
   }
  }finally{h.dispose();t.dispose()}
 });
 test('stage returns '+q+' · clip, soot, A/B and both release orders',()=>{
  const t=createTheatre(q),w=createStageThreshold(t.root,q);
  try{
   const pair=get(t.root,'stage_service_returns');
   const m=pair.material;
   type Hook=Parameters<typeof m.onBeforeCompile>;
   const s={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader} as Hook[0];
   m.onBeforeCompile(s,undefined as unknown as Hook[1]);
   assert.match(s.fragmentShader,/#include <clipping_planes_fragment>/);
   assert.match(s.vertexShader,/#include <clipping_planes_vertex>/);
   assert.match(s.fragmentShader,/outgoingLight\*=stBounce/);
   assert.ok(s.fragmentShader.indexOf('diffuseColor.rgb*=dirt')<s.fragmentShader.indexOf('#include <lights_physical_fragment>'));
   const stamp=()=>s.uniforms.uLandingWear.value.toArray();
   w.update(ruin);const a=stamp();
   w.apply(false);w.update(EMPTY_VIEW);assert.equal(pair.visible,false);assert.equal(stamp()[0],0);
   w.apply(true);w.update(ruin);assert.deepEqual(a,stamp());assert.deepEqual(a,[1,.82,1]);
   let freed=0;
   const watch=(m:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>)=>{
    for(const o of [m.geometry,m.material])o.addEventListener('dispose',()=>freed++)
   };
   watch(pair);w.dispose();w.dispose();w.apply(true);assert.equal(freed,2);assert.equal(pair.parent,null);
   const next=createStageThreshold(t.root,q);watch(get(t.root,'stage_service_returns'));
   const third=createStageThreshold(t.root,q==='high'?'low':'high');
   watch(get(t.root,'stage_service_returns'));assert.equal(freed,4);
   t.dispose();next.dispose();third.dispose();assert.equal(freed,6);
   assert.equal(t.root.getObjectByName('stage_service_returns'),undefined)
  }finally{w.dispose();t.dispose()}
 })
}
