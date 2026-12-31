import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group,InstancedMesh,Matrix4,Mesh,Vector3,Texture,type Material,type MeshStandardMaterial,type MeshBasicMaterial} from 'three';
import {EMPTY_VIEW,SITE,type View} from '../../src/contracts';
import {seatCount,createStalls,type Seating,type Aisles} from '../../src/stalls';

const plans:Aisles[]=['centre','side','cross'];
const types:Seating[]=['velvet','cane','oak'];
const ruin:View={...EMPTY_VIEW,era:'ruin',fall:{stage:1,hall:1,lamp:1,roof:1}};
const lamp:View={...EMPTY_VIEW,fall:{...EMPTY_VIEW.fall,lamp:1}};
function visible(root:Group){
  const out:Mesh[]=[];
  root.traverseVisible(m=>{if(m instanceof Mesh)out.push(m)});
  return out;
}
function signature(root:Group){
  return visible(root).map(m=>{
    const mat=m.material as MeshStandardMaterial|MeshBasicMaterial;
    return [m.name,m.geometry.uuid,mat.uuid,mat.color.toArray(),mat.opacity,mat.map?.uuid,
      'roughness' in mat?[mat.roughness,mat.metalness]:null,
      m instanceof InstancedMesh?[...m.instanceMatrix.array]:null];
  });
}

// A conservative 2D separating-axis test. Each rectangle encloses every
// actual vertex of frame, trim and insert, including the reclined back.
type Rect={x:number;z:number;w:number;d:number;c:number;s:number};
function gap(a:Rect,b:Rect){
  const x=b.x-a.x,z=b.z-a.z;
  function along(o:Rect){
    const cos=Math.abs(a.c*b.c+a.s*b.s),sin=Math.abs(a.s*b.c-a.c*b.s);
    const p=o===a?b:a;
    return Math.max(Math.abs(x*o.c+z*o.s)-o.w-p.w*cos-p.d*sin,
      Math.abs(-x*o.s+z*o.c)-o.d-p.d*cos-p.w*sin);
  }
  return Math.max(along(a),along(b));
}
function measure(root:Group,plan:Aisles,fallen:boolean){
  const meshes=visible(root);
  const pieces=meshes.filter((m):m is InstancedMesh=>m instanceof InstancedMesh&&!m.name.startsWith('floor_marks'));
  assert.equal(pieces.length,3);
  const marks=meshes.find(m=>m.name.startsWith('floor_marks')) as InstancedMesh;
  assert.equal(marks.count,seatCount(plan));
  const count=pieces[0].count;
  if(fallen)assert.ok(count>10&&count<seatCount(plan));else assert.equal(count,seatCount(plan));
  const positions:Rect[]=[],v=new Vector3(),mat=new Matrix4();
  let centre=100,side=100,cross=100,radius=100,pit=100,wall=100,spacing=100;
  for(let i=0;i<count;i++){
    pieces[0].getMatrixAt(i,mat);
    const e=mat.elements,c=e[0],s=e[2];
    if(!fallen){
      assert.ok(e[8]*e[12]>0&&e[10]>.94,'chair faces stage and turns inward');
      assert.equal(e[13],SITE.floor);
    }
    let left=Infinity,right=-Infinity,front=Infinity,back=-Infinity,base=Infinity,high=-Infinity;
    const touches=new Set<string>();
    for(const mesh of pieces){
      assert.equal(mesh.count,count);
      const model=new Matrix4();
      mesh.getMatrixAt(i,model);assert.ok(model.equals(mat));
      const attr=mesh.geometry.getAttribute('position');
      for(let j=0;j<attr.count;j++){
        v.fromBufferAttribute(attr,j).applyMatrix4(mat);
        const {x,y,z}=v;
        const a=x*c+z*s,b=-x*s+z*c;
        left=Math.min(left,a);right=Math.max(right,a);front=Math.min(front,b);back=Math.max(back,b);
        base=Math.min(base,y);high=Math.max(high,y);
        if(y<SITE.floor+.00002)touches.add(Math.round(z*10)+':'+Math.round(x*10));
        // Independent lower balcony radius, apron back and runner boundaries.
        wall=Math.min(wall,7.12-Math.hypot(x,Math.max(z-10.3,0)*7.12/8.5));
        pit=Math.min(pit,z-3.96);
        centre=Math.min(centre,Math.abs(x));
        side=Math.min(side,Math.abs(Math.abs(x)-4.65));
        cross=Math.min(cross,Math.abs(z-10.49));
      }
    }
    assert.ok(Math.abs(base+1)<.00001&&base>=-1.000001,'ground contact '+base);
    assert.ok(touches.size>=(fallen?2:4),'distinct supports '+touches.size);
    assert.ok(fallen?high<-.22:high>-.09,'height '+high);
    // Distance to a vertical cylinder, including edges and interior.
    const u=10.3*s,t=10.3*c;
    radius=Math.min(radius,Math.hypot(Math.max(left-u,0,u-right),Math.max(front-t,0,t-back)));
    const ax=(right+left)/2,bz=(back+front)/2;
    const rect={x:ax*c-bz*s,z:ax*s+bz*c,w:(right-left)/2,d:(back-front)/2,c,s};
    for(const other of positions)spacing=Math.min(spacing,gap(rect,other));
    positions.push(rect);
  }
  const message=JSON.stringify({centre,side,cross,wall,pit,radius,spacing});
  assert.ok(spacing>0&&wall>.12&&pit>.18&&radius>2.30&&centre>1.245,message);
  if(plan!=='centre')assert.ok(side>.495,message);
  if(plan==='cross')assert.ok(cross>.51,message);
  return {centre,side,cross,wall,pit,radius,spacing};
}
test('fixed number of seats and removal of whole rows and lanes',()=>{
  assert.deepEqual(plans.map(seatCount),[168,122,106]);
  assert.ok(seatCount('centre')>=135&&seatCount('centre')>seatCount('side')&&seatCount('side')>seatCount('cross'));
});

test('seat coordinates stay fixed with furniture and quality, only deleted in wider plans',()=>{
  const reference=new Map<Aisles,string[]>();
  for(const quality of ['high','low'] as const){
    const m=createStalls(quality);
    for(const style of types)for(const plan of plans){
      m.apply(EMPTY_VIEW,style,plan);
      const frames=visible(m.root).find(mesh=>mesh.name.endsWith('_frames')) as InstancedMesh;
      const locations=Array.from({length:frames.count},(_,i)=>{
        const mat=new Matrix4();frames.getMatrixAt(i,mat);
        return mat.elements.join(',');
      });
      assert.equal(new Set(locations).size,seatCount(plan));
      if(!reference.has(plan))reference.set(plan,locations);
      assert.deepEqual(locations,reference.get(plan));
      if(plan!=='centre'){
        const base=reference.get(plan==='side'?'centre':'side')!;
        assert.ok(locations.every(x=>base.includes(x)));
      }
    }
    m.dispose();
  }
});

for(const q of ['low','high'] as const){
  for(const plan of plans)test(q+' '+plan+' | floor, lamp, wall, neighbours, runners and budgets',()=>{
    const m=createStalls(q);
    assert.ok(m.root instanceof Group);
    for(const style of types){
      for(const view of [lamp,ruin]){
        m.apply(view,style,plan);
        const meshes=visible(m.root);
        const result=measure(m.root,plan,view===ruin);
        if(view===lamp)console.log(q,plan,style,JSON.stringify(result));
        assert.ok(meshes.length<=(q==='high'?14:9));
        const triangles=meshes.reduce((n,o)=>n+(o.geometry.index?.count??o.geometry.attributes.position.count)/3*
          (o instanceof InstancedMesh?o.count:1),0);
        assert.ok(triangles<=(q==='high'?170000:70000),String(triangles));
        for(const o of meshes){
          assert.ok(o.name.includes(plan));
          if(o.name.endsWith('_frames'))assert.ok(o.name.startsWith(style));
          if(!(o instanceof InstancedMesh)){
            const v=new Vector3(),pos=o.geometry.getAttribute('position');
            for(let j=0;j<pos.count;j++){
              v.fromBufferAttribute(pos,j);
              assert.ok(v.y>=SITE.floor);
              assert.ok(Math.hypot(v.x,Math.max(0,v.z-10.3)*7.12/8.5)<7.12);
              if(o.name.startsWith('split_rails')){
                assert.ok(Math.abs(v.x)>1.245);
                if(plan!=='centre')assert.ok(Math.abs(Math.abs(v.x)-4.65)>.495);
                if(plan==='cross')assert.ok(Math.abs(v.z-10.49)>.51);
              }
            }
          }
        }
      }
    }
    m.dispose();
  });

  test(q+' | A/B/A, time, build, soot, hall and lamp states',()=>{
    const m=createStalls(q);
    const run=(v:Readonly<View>,s:Seating='velvet',a:Aisles='centre')=>{
      m.apply(Object.freeze(v),s,a);return signature(m.root);
    };
    const before=run(EMPTY_VIEW);
    assert.deepEqual(run(lamp),before);
    assert.deepEqual(run({...EMPTY_VIEW,era:'repaired',time:99}),before);
    const wreckage=run(ruin,'oak','cross');
    assert.deepEqual(run({...EMPTY_VIEW,fall:{...EMPTY_VIEW.fall,hall:.451}},'oak','cross'),wreckage);
    assert.deepEqual(run({...EMPTY_VIEW,fall:{...EMPTY_VIEW.fall,hall:.45}}),before);
    for(const v of [{...EMPTY_VIEW,era:'timber' as const},{...ruin,era:'dismantled' as const},{...EMPTY_VIEW,build:.749}])
      assert.equal(run(v).length,0);
    assert.deepEqual(run({...EMPTY_VIEW,build:.75}),before);
    for(const style of types){
      let prior=Infinity;
      for(const hall of [0,.01,.2,.25,.5,.9,1]){
        run({...EMPTY_VIEW,era:'night',soot:{...EMPTY_VIEW.soot,hall}},style,'side');
        const panel=visible(m.root).find(o=>o.name.endsWith('_panels'))!;
        const col=(panel.material as MeshStandardMaterial).color;
        assert.ok(col.r<prior);prior=col.r;
      }
    }
    assert.deepEqual(run(ruin,'oak','cross'),wreckage);
    assert.deepEqual(run(EMPTY_VIEW),before);
    m.dispose();
  });

  test(q+' | deterministic resources, provenance, no additions in apply, dispose once',()=>{
    const m=createStalls(q);
    const resources=new Set<InstancedMesh|Mesh['geometry']|Material|Texture>();
    const snapshot=()=>{
      const ids:string[]=[];
      m.root.traverse(o=>{
        assert.ok(o.name);assert.equal(o.userData.evidence,'invented');
        assert.ok(!('isLight' in o||'isCamera' in o));
        ids.push(o.uuid);
        if(o instanceof Mesh){
          if(o instanceof InstancedMesh)resources.add(o);
          resources.add(o.geometry);resources.add(o.material);
          ids.push(o.geometry.uuid,o.material.uuid);
          if(o.material.map)resources.add(o.material.map);
        }
      });return ids;
    };
    const ids=snapshot();
    for(const a of plans)for(const s of types){
      m.apply(EMPTY_VIEW,s,a);assert.deepEqual(snapshot(),ids);
      m.apply(ruin,s,a);assert.deepEqual(snapshot(),ids);
    }
    const counts=new Map<string,number>();
    for(const o of resources){
      const handle:{addEventListener(type:'dispose',listener:()=>void):void}=o;
      handle.addEventListener('dispose',()=>counts.set(o.uuid,(counts.get(o.uuid)??0)+1));
    }
    m.dispose();m.dispose();m.apply(EMPTY_VIEW,'velvet','centre');
    assert.equal(visible(m.root).length,0);assert.equal(counts.size,resources.size);
    for(const n of counts.values())assert.equal(n,1);
  });
}
