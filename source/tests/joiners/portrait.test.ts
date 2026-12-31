import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {Kit} from '../../src/joiners/kit';
import {portrait} from '../../src/joiners/portrait';

const front=new T.Vector3(0,0,-1);
for(const q of ['high','low'] as const){
  test(q+' / sculpted faces stay attached to the gaze and leave the eye aperture visible',()=>{
    const k=new Kit(q);
    const pair=[portrait(k,false,'planeMan'),portrait(k,true,'gauge')];
    const release=k.finish();
    let released=0,count=0,tris=0;
    const tips:number[]=[];
    const materials=new Set<T.Material>();
    try{
      k.root.updateMatrixWorld(true);
      for(const [age,{head,blink}] of pair.entries()){
        const eyes=head.children[1] as T.Mesh<T.BufferGeometry,T.Material>;
        const locks=head.children[0] as T.Mesh<T.BufferGeometry,T.Material>;
        assert.equal(eyes.name,head.name.replace('portrait','eyes'));
        assert.equal(locks.name,head.name.replace('portrait','locks'));
        head.traverse(o=>{
          assert(o instanceof T.Mesh);assert.equal(o.userData.evidence,'invented');
          assert(!Array.isArray(o.material));
          count++;materials.add(o.material);
          const g:T.BufferGeometry=o.geometry;
          const {position,normal}=g.attributes,ix=g.index!,t=new T.Triangle();
          g.addEventListener('dispose',()=>released++);
          tris+=ix.count/3;
          for(let i=0;i<ix.count;i+=3){
            t.setFromAttributeAndIndices(position,ix.getX(i),ix.getX(i+1),ix.getX(i+2));
            assert.ok(t.getArea()>1e-11);
          }
          const v=new T.Vector3();
          for(let i=0;i<position.count;i++){
            assert.ok(Math.abs(v.fromBufferAttribute(normal,i).lengthSq()-1)<1e-5);
          }
        });
        head.geometry.computeBoundingBox();
        const box=head.geometry.boundingBox!;
        assert.ok(Math.abs(box.min.y+.116)<.00001);
        assert.ok(box.max.x>.08&&box.min.x<-.08);
        const hits=(x:number,y:number)=>new T.Raycaster(new T.Vector3(.001*x,.001*y,.25),front).intersectObject(head,true);
        tips.push(hits(0,-27)[0].point.z);
        // Test the eyelid and iris aperture, not the deliberately buried
        // margin used to merge the socket patch with the brow and cheek.
        for(const side of [-1,1])for(let x=-13;x<=13;x+=2)for(let y=-3;y<=4;y++){
          const a=hits(side*31.5+x,6+y+side*x*(age?.023:.057));
          assert.equal(a[0].object.name,eyes.name);
          assert.ok(a.find(h=>h.object===head)!.distance-a[0].distance>.0018);
        }
        const shader={...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
        eyes.material.onBeforeCompile(shader,{} as T.WebGLRenderer);
        assert.equal(shader.uniforms.jLook.value,eyes.material.userData.look);
        assert.equal(shader.uniforms.jOther.value,eyes.material.userData.other);
        assert.doesNotMatch(shader.fragmentShader,/_HEIGHT_|_IRIS_|_FOLD_/);
        assert.match(shader.fragmentShader,/float exposed=/);
        assert.match(shader.vertexShader,/eyeUV=uv/);
        const tool=new T.Vector3(.066,-.093,.86),peer=pair[1-age].head;
        const read=()=>[...shader.uniforms.jLook.value.toArray(),...shader.uniforms.jOther.value.toArray()];
        blink(0,tool,peer,0);const initial=read();
        blink(1,tool,peer,1);assert.equal(read()[0],1);assert.equal(read()[3],1);
        blink(0,tool,peer,0);assert.deepEqual(read(),initial);
      }
      assert.equal(count,6);assert.equal(materials.size,4);
      assert.ok(tips[1]>tips[0]+.004);
      assert.ok(tris<=(q==='high'?35000:13500));
      for(const m of materials)m.addEventListener('dispose',()=>released++);
    }finally{release();release()}
    assert.equal(k.root.children.length,0);
    assert.equal(released,10);
  });
}
