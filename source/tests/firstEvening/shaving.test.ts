import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Mesh,Vector3,type Object3D,type BufferGeometry,type MeshStandardMaterial} from 'three';
import {createPerformer} from '../../src/theatre/performer';
import {sample,screen,gapMm,tipSamples,normals,junction,firstWeb} from './measure';

function state(root:Object3D,owner=true,skipThenar=false){
  const hash=createHash('sha256');
  root.traverse(node=>{
    if(owner||node!==root)
      hash.update(JSON.stringify([node.name,node.visible,node.position,node.quaternion,node.scale]));
    if(!(node instanceof Mesh))return;
    const m=node.material as MeshStandardMaterial;
    hash.update(JSON.stringify([m.name,m.color,m.roughness,m.metalness,m.opacity]));
    const patch=skipThenar&&(node.name==='performer_palm'||/^finger_(thumb|index|middle)_skin$/.test(node.name));
    for(const [name,a] of Object.entries((node.geometry as BufferGeometry).attributes)){
      if(patch&&(name==='normal'||name==='position'))continue;
      hash.update(Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength));
    }
  });
  return hash.digest('hex');
}

for(const q of ['high','low'] as const){
  test(q+' · real pinch, exit, world acceleration and framing',()=>{
    const s=sample(q),{hand,shaving,chip,camera,tick,part}=s;
    try{
      tick(44.96);
      const points=tipSamples(chip,hand.root);
      assert.ok(points.length>=16);
      const props=shaving.root.children as Mesh[];
      assert.ok(props.length>=3&&props.length<=4);
      for(const m of props){
        const {maxError,reversed,flat}=normals(m);
        assert.ok(maxError<1e-6&&reversed===0&&flat===0);
        assert.equal(m.geometry.groups.length,0);
      }
      chip.geometry.computeBoundingSphere();
      const diameter=chip.geometry.boundingSphere!.radius*2;
      assert.ok(diameter>.035&&diameter<.057,diameter.toString());
      for(const [w,h] of [[1280,720],[390,844],[320,568]]){
        for(const t of [44.3,44.59,44.94]){
          tick(t,w,h);
          const box=screen(chip,camera,w,h);
          assert.ok(box.min.x>w*.49&&box.max.x<w*.71);
          assert.ok(box.min.y>h*.27&&box.max.y<h*.67);
          assert.ok(box.max.y-box.min.y>h*.068);
          assert.ok(box.min.z>0&&box.max.z<1);
          assert.ok(screen(part('finger_index_skin'),camera,w,h).max.x<w);
        }
        for(const t of [44.96,44.961,44.98,45.03]){
          tick(t,w,h,true);
          for(const name of ['index','thumb']){
            const gap=gapMm(chip,points,part('finger_'+name+'_skin'));
            const limit=t===44.96?gap<0&&gap>-.045:
              gap>(t===44.961?.07:t===44.98?3:7);
            assert.ok(limit,[w,h,t,name,gap].join(' '));
          }
        }
        // Match both position and inherited velocity on the moving camera rail.
        const dt=.00001;
        tick(44.96-dt,w,h);const prev=chip.position.clone();
        tick(44.96,w,h);const end=chip.position.clone(),orientation=chip.quaternion.clone();
        tick(44.96+dt,w,h);
        assert.ok(prev.add(chip.position).addScaledVector(end,-2).length()/dt<.0002);
        assert.ok(chip.quaternion.angleTo(orientation)<.001);
        const positions=[44.96,45,45.04].map(t=>{
          tick(t,w,h);return props.map(m=>m.position.clone());
        });
        for(let i=0;i<props.length;i++){
          const a=positions[0][i].add(positions[2][i]).addScaledVector(positions[1][i],-2)
            .multiplyScalar(1/.04**2);
          assert.ok(a.distanceTo(new Vector3(0,-9.81,0))<1e-7,a.toArray().join(','));
        }
        tick(43.8,w,h);
        assert.ok(screen(chip,camera,w,h).min.y>h);
        tick(45.46,w,h);
        assert.ok(screen(hand.root,camera,w,h).min.y>h);
        assert.equal(shaving.root.visible,false);
        tick(45.76,w,h);assert.equal(hand.root.visible,false);
      }
    }finally{s.dispose()}
  });

  test(q+' · joint release preserves the palm seam, nail bed and normals',()=>{
    const s=sample(q),{part,tick}=s;
    try{
      for(const name of ['index','thumb']){
        tick(44.96);
        const finger=part('finger_'+name+'_skin'),nail=part('nail_'+name);
        const point=part('contact_'+name+'_tip');
        const skin=finger.geometry,palm=part('performer_palm').geometry,uv=skin.getAttribute('uv');
        const a=new Vector3(),b=new Vector3();
        const active=normals(finger);
        const nailRadii=()=>{
          const p=nail.geometry.getAttribute('position');
          return Array.from({length:p.count},(_,i)=>a.fromBufferAttribute(p,i).distanceTo(point.position));
        };
        const radii=nailRadii(),seam:number[]=[];
        for(let i=0;uv.getY(i)===0;i++){
          a.fromBufferAttribute(skin.getAttribute('position'),i);
          const p=palm.getAttribute('position');
          let j=0;
          while(j<p.count&&a.distanceTo(b.fromBufferAttribute(p,j))>1e-7)j++;
          assert.ok(j<p.count);seam.push(j);
        }
        assert.ok(seam.length>=8);
        for(const elapsed of [.001,.006,.02,.04,.07,.11,.15]){
          tick(44.96+elapsed);
          for(const attr of ['position','normal'])for(const [i,j] of seam.entries()){
            a.fromBufferAttribute(skin.getAttribute(attr),i);
            b.fromBufferAttribute(palm.getAttribute(attr),j);
            assert.ok(a.distanceTo(b)<1e-7);
          }
          assert.ok(nailRadii().every((r,i)=>Math.abs(r-radii[i])<2e-8));
          for(const mesh of [finger,nail]){
            const n=normals(mesh);
            assert.ok(n.maxError<1e-6&&n.flat===0);
            assert.ok(n.reversed<=(mesh===finger&&elapsed<.006?active.reversed:0));
          }
        }
      }
    }finally{s.dispose()}
  });


  test(q+' · rounded thumb root changes the posed surface without moving other seams',()=>{
    const s=sample(q),{hand,tick,part}=s;
    try{
      const palm=part('performer_palm'),thumb=part('finger_thumb_skin');
      const pose={person:'carpenter',grip:'cord',flex:0,time:44.9} as const;
      hand.apply(pose);
      const old=junction(palm,thumb),source=state(hand.root,false);
      const rest=palm.geometry.getAttribute('position').clone();
      const digits=['index','middle','ring','little','thumb'];
      const expected=digits.map(name=>{
        const finger=part('finger_'+name+'_skin').geometry.getAttribute('position');
        return Array.from({length:old.ring},(_,i)=>{
          const a=new Vector3().fromBufferAttribute(finger,i),b=new Vector3();
          let j=0;
          while(j<rest.count&&!a.equals(b.fromBufferAttribute(rest,j)))j++;
          assert.ok(j<rest.count);return j;
        });
      });
      const p=new Vector3(),v=new Vector3();
      tick(44.9);
      let count=0,maxTravel=0;
      for(let i=0;i<rest.count;i++){
        p.fromBufferAttribute(rest,i);
        const travel=p.distanceTo(v.fromBufferAttribute(palm.geometry.getAttribute('position'),i));
        if(!travel)continue;
        const thumbSide=p.x<-.020&&p.y>-.007&&p.y<.082;
        const knuckle=p.x>-.031&&p.x<-.007&&p.y>.071&&p.y<.109;
        assert.ok(thumbSide||knuckle,'outside thumb and first web');
        maxTravel=Math.max(maxTravel,travel);count++;
      }
      assert.ok(count>100&&maxTravel>.006&&maxTravel<.020);
      for(const t of [44.35,44.96,44.98,45.04,45.13]){
        tick(t);
        const now=junction(palm,thumb);
        if(t===44.96||t===45.13){
          const fold=firstWeb(palm,part('finger_index_skin'),part('finger_middle_skin'));
          assert.equal(fold.crossings,0);assert.ok(fold.maxDegrees<82);
        }
        assert.equal(now.reversed,0);
        assert.ok(now.minDot>.2&&now.maxDegrees<46);
        assert.ok(now.meanDegrees<old.meanDegrees*.6);
        for(const [d,name] of digits.entries())for(const attr of ['position','normal']){
          const f=part('finger_'+name+'_skin').geometry.getAttribute(attr);
          for(const [i,j] of expected[d].entries()){
            p.fromBufferAttribute(f,i);
            v.fromBufferAttribute(palm.geometry.getAttribute(attr),j);
            assert.ok(p.equals(v),[t,name,attr,i].join(' '));
          }
        }
      }
      hand.apply(pose);
      assert.equal(state(hand.root,false),source);
    }finally{s.dispose()}
  });

  test(q+' · absolute rewind, adjacent actions, camera ownership and repeated disposal',()=>{
    const s=sample(q),ref=createPerformer(q);
    const {all,hand,tick,shaving,camera,part}=s;
    try{
      tick(44.73);
      ref.apply({person:'carpenter',grip:'cord',flex:0,time:44.73});
      assert.equal(state(hand.root,false,true),state(ref.root,false,true),
        'closed pinch keeps all other fingers, nails, markers and materials');
      tick(45.047);const release=state(all);
      tick(44.59);const closed=state(all);
      tick(45.047);assert.equal(state(all),release);
      tick(45.23);tick(44.59);assert.equal(state(all),closed);
      const cameraBefore=state(camera),projection=camera.projectionMatrix.clone();
      for(const [person,grip] of [['patron','palm'],['stagehand','rope'],['carpenter','cord'],
        ['today','phone'],['researcher','point'],['father','baton']] as const){
        shaving.apply(camera,45.09);
        const pose={person,grip,flex:.71,time:52};
        hand.apply(pose);ref.apply(pose);
        assert.equal(state(hand.root,false),state(ref.root,false),person);
        const owned=state(hand.root);
        for(const t of [-1,43.79999,45.98,77,NaN]){
          shaving.apply(camera,t);
          assert.equal(shaving.root.visible,false);
        }
        assert.equal(state(hand.root),owned);
      }
      assert.equal(state(camera),cameraBefore);
      assert.deepEqual(camera.projectionMatrix,projection);
      let geometries=0,materials=0,borrowed=0;
      const n=shaving.root.children.length;
      for(const m of shaving.root.children as Mesh[])
        m.geometry.addEventListener('dispose',()=>geometries++);
      (s.chip.material as MeshStandardMaterial).addEventListener('dispose',()=>materials++);
      part('finger_index_skin').geometry.addEventListener('dispose',()=>borrowed++);
      shaving.dispose();shaving.dispose();
      assert.equal(shaving.root.parent,null);
      assert.deepEqual([geometries,materials,borrowed],[n,1,0]);
      const old=state(hand.root);
      shaving.apply(camera,45.01);
      assert.equal(state(hand.root),old);
    }finally{s.dispose();ref.dispose()}
  });
}
