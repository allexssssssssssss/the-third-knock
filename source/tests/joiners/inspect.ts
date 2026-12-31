import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {createHash} from 'node:crypto';
import * as T from 'three';
import type {Quality} from '../../src/contracts';
import {createJoiners} from '../../src/joiners';

const windows=[[.28,1.19,1.99],[2.07,2.89,3.64],[3.75,4.94,5.99]];
const samples=481;
export function inspect(q:Quality){
  const {root,apply,dispose}=createJoiners(q);
  const nodes=new Map<string,T.Object3D>(),meshes:T.Mesh[]=[],mats=new Set<T.Material>();
  root.traverse(o=>{
    assert.ok(o.name&&!nodes.has(o.name));nodes.set(o.name,o);assert.equal(o.userData.evidence,'invented');
    if(o instanceof T.Mesh){
      meshes.push(o);mats.add(o.material);
      for(const attr of Object.values(o.geometry.attributes) as T.BufferAttribute[])assert.ok(attr.array.every(Number.isFinite));
    }
    assert.ok(!(o instanceof T.Camera||o instanceof T.Light));
  });
  const pos=(name:string)=>new T.Vector3().setFromMatrixPosition(nodes.get(name)!.matrixWorld);
  const mesh=(name:string)=>nodes.get(name) as T.Mesh;
  const state=(t:number)=>{
    apply(t);
    const hash=createHash('sha256');
    for(const o of nodes.values()){
      hash.update(JSON.stringify([o.visible,...o.matrixWorld.elements]));
      if(o instanceof T.Mesh){
        hash.update(JSON.stringify(o.material.opacity));
        for(const attr of Object.values(o.geometry.attributes) as T.BufferAttribute[]){
          hash.update(new Uint8Array(attr.array.buffer,attr.array.byteOffset,attr.array.byteLength));
        }
      }
    }
    return hash.digest('hex');
  };
  assert.equal(state(0),state(8));
  for(const t of [.53125,1.625,3.03125,4.59,6.03125,7.125]){
    const a=state(t);apply(5.879);apply(-1.7);assert.equal(a,state(t));
  }
  assert.equal(state(-.5),state(7.5));
  const sides=['planeMan.R','planeMan.L','gauge.R','gauge.L'];
  const boots=sides.map(id=>pos(id+'.sole'));
  let calls=0,triangles=0,xmax=0,zmax=0,ymin=Infinity,ymax=-Infinity,minBlade=Infinity,minTool=Infinity;
  let pairGap=0,boneError=0,footDrift=0,rise=0,holdGap=0,padError=0,soleWorst=0;
  let support=0,glance=0;const handMin=[0,0];
  const stats=windows.map(()=>({cutSamples:0,maxSoleGap:0,returnSamples:0,minMidLift:Infinity,shavings:0,fromX:Infinity,toX:-Infinity}));
  const point=new T.Vector3(),handPoint=new T.Vector3();
  const firstX=pos('plane').x;
  let prev=firstX,active=0;
  for(let i=0;i<samples;i++){
    const t=i/60;apply(t);
    const stroke=windows.findIndex(([a,b])=>t>=a&&t<=b);
    const back=windows.findIndex(([,b,c])=>t>b+.225&&t<c-.225);
    const cut=stroke>=0;
    let draws=0,tris=0;
    for(const o of nodes.values())assert.ok(o.matrixWorld.elements.every(Number.isFinite));
    handMin.fill(Infinity);
    const blade=mesh('blade'),iron=blade.geometry.attributes.position;
    let bladeX=-Infinity;
    for(let j=0;j<iron.count;j++)bladeX=Math.max(bladeX,point.fromBufferAttribute(iron,j).applyMatrix4(blade.matrixWorld).x);
    const height=mesh('stock').geometry.getAttribute('position');
    let ground=-Infinity;
    for(let j=0;j<height.count;j++)ground=Math.max(ground,point.fromBufferAttribute(height,j).applyMatrix4(mesh('stock').matrixWorld).y);
    let minimum=Infinity;
    for(const m of meshes){
      if(!m.visible)continue;
      draws++;tris+=m.geometry.index!.count/3;
      const attr=m.geometry.getAttribute('position');
      const gauge=m.name==='gauge.R.hand'?0:m.name==='gauge.L.hand'?1:-1;
      const shoe=m.name==='plane',toolBit=shoe||m.name==='blade';
      if(m.name.startsWith('curl')){
        assert.ok(cut);stats[stroke].shavings++;
        assert.ok(m.geometry.attributes.normal.array.every(Number.isFinite));
      }
      for(let j=0;j<attr.count;j++){
        point.fromBufferAttribute(attr,j).applyMatrix4(m.matrixWorld);
        xmax=Math.max(xmax,Math.abs(point.x));zmax=Math.max(zmax,Math.abs(point.z));
        ymin=Math.min(ymin,point.y);ymax=Math.max(ymax,point.y);
        if(shoe)minimum=Math.min(minimum,point.y);
        if(toolBit)minTool=Math.min(minTool,point.y-ground);
        if(gauge>=0){
          minBlade=Math.min(minBlade,point.x-bladeX);
          handMin[gauge]=Math.min(handMin[gauge],point.y);
        }
      }
    }
    assert.ok(Number.isFinite(xmax+zmax+ymin+ymax));
    calls=Math.max(draws,calls);triangles=Math.max(tris,triangles);
    if(cut){
      const s=stats[stroke];s.cutSamples++;active++;
      const xTool=pos('plane').x;
      assert.ok(xTool>=s.toX);s.fromX=Math.min(s.fromX,xTool);s.toX=xTool;
      s.maxSoleGap=Math.max(s.maxSoleGap,Math.abs(minimum-ground));
      for(const x of [-1,1])for(const z of [-1,1])s.maxSoleGap=Math.max(s.maxSoleGap,Math.abs(pos('sole'+x+'_'+z).y-ground));
      soleWorst=Math.max(soleWorst,s.maxSoleGap);
    }
    if(back>=0){
      assert.ok(pos("plane").x<prev);
      const s=stats[back];s.returnSamples++;s.minMidLift=Math.min(s.minMidLift,minimum-ground);
    }
    prev=pos("plane").x;rise=Math.max(rise,minimum-ground);
    for(const [j,id] of sides.entries()){
      const distance=(a:string,b:string)=>pos(id+a).distanceTo(pos(id+b));
      pairGap=Math.max(pairGap,distance('.elbow','.forearm'),distance('.radiusEnd','.hand.wrist'),
        distance('.knee','.shin'),distance('.heel','.ankle'));
      const expected=j<2?[.325,.286,.448,.425]:[.303,.263,.413,.395];
      for(const [idx,d] of [distance('.sleeve','.forearm'),distance('.forearm','.hand.wrist'),
        distance('.thigh','.shin'),distance('.shin','.ankle')].entries())boneError=Math.max(boneError,Math.abs(d-expected[idx]));
      footDrift=Math.max(footDrift,pos(id+'.sole').distanceTo(boots[j]),Math.abs(pos(id+'.sole').y));
      for(let m=0;m<5;m++)assert.ok(nodes.has(id+'.hand.digit'+m));
      if(j<2){
        const p=pos('handle'+(j?1:-1));
        holdGap=Math.max(holdGap,p.distanceTo(pos(id+'.hand')));
        // Also find the nearest actual palm vertex to the top of the grip.
        const hand=mesh(id+'.hand'),vertices=hand.geometry.getAttribute('position');
        let nearest=Infinity;
        for(let v=0;v<vertices.count;v++)nearest=Math.min(nearest,
          handPoint.fromBufferAttribute(vertices,v).applyMatrix4(hand.matrixWorld).distanceTo(p));
        padError=Math.max(padError,nearest);
      }else if(cut||j===3)support=Math.max(support,Math.abs(handMin[j-2]-ground));
    }
    if(t>=6.28&&t<=6.46){
      const a=pos('planeMan.portrait'),b=pos('gauge.portrait');
      const sight=(name:string)=>new T.Vector3(0,0,1).transformDirection(mesh(name+'.portrait').matrixWorld);
      glance=Math.max(glance,Math.min(sight('planeMan').dot(b.clone().sub(a).normalize()),
        sight('gauge').dot(a.clone().sub(b).normalize())));
    }
  }
  const timings=[];
  for(let i=-2;i<9;i++){
    const start=performance.now();
    for(let j=0;j<240;j++)apply(j/30);
    if(i>=0)timings.push((performance.now()-start)/240);
  }
  timings.sort((a,b)=>a-b);
  const resources=new Set([...meshes.map(m=>m.geometry),...mats]);
  let disposed=0;
  for(const item of resources)item.addEventListener('dispose',()=>disposed++);
  dispose();dispose();apply(2);
  assert.equal(root.children.length,0);assert.equal(disposed,resources.size);
  const data={q,samples,active,stats,holdGap,padError,soleWorst,rise,support,minBlade,minTool,
    footDrift,pairGap,boneError,glance,xmax,zmax,ymin,ymax,calls,triangles,
    medianApplyMs:timings[4],maxBatchAverageMs:timings[8],disposed};
  console.log(JSON.stringify(data));
  assert.ok(calls<=(q==='high'?74:50)&&triangles<=(q==='high'?105000:48000));
  assert.ok(xmax<=2.1&&zmax<=1.25&&ymin>=-1e-6);
  for(const x of stats)assert.ok(x.toX-x.fromX>.58&&x.cutSamples>35&&x.shavings>8&&x.returnSamples>=10&&x.minMidLift>.045);
  assert.ok(soleWorst<.003&&minTool>-.003);
  assert.ok(support<.003&&minBlade>.32);
  assert.ok(holdGap<.001&&padError<.003);
  assert.ok(footDrift<1e-7&&pairGap<1e-6&&boneError<1e-6);
  assert.ok(glance>.88);
  return data;
}
