import { InstancedMesh, Mesh, Scene, Vector3 } from 'three';
import type { Quality, View } from '../../src/contracts';
import { createTheatre } from '../../src/theatre';
import { WorkingStage } from '../../src/director/workingStage';
import { historyView } from '../../src/director/score';

export const wingNames = ['left', 'right'].flatMap(side => [
  'stage_' + side + '_wings_canvas', 'stage_' + side + '_wings_frames',
  'wings_' + side + '_wood', 'wings_' + side + '_iron', 'wings_' + side + '_canvas'
]);

export function fixture(q: Quality) {
  const theatre = createTheatre(q), scene = new Scene();
  scene.add(theatre.root);
  const stage = new WorkingStage(scene, q, theatre.root);
  const view: View = {...historyView(118), era:'night', build:1};
  const meshes = wingNames.map(n=>scene.getObjectByName(n)).filter((o):o is Mesh=>o instanceof Mesh);
  const floor = scene.getObjectByName('stage_floor') as Mesh;
  floor.updateWorldMatrix(true,false);
  const points = floor.geometry.attributes.position;
  const corners = Array.from({length:6},(_,i)=>new Vector3().fromBufferAttribute(points,i).applyMatrix4(floor.matrixWorld));
  const up = corners.reduce((a,b)=>a.z<b.z?a:b), down = corners.reduce((a,b)=>a.z>b.z?a:b);
  const slope = (up.y-down.y)/(up.z-down.z);
  const level = down.y - slope*down.z;
  const limit = Math.max(...corners.map(v=>Math.abs(v.x)));
  function pose(fall:number, era:View['era']='night'){
    view.fall = {...view.fall, stage:fall};
    view.era = era;
    theatre.apply(view);
    stage.pose(view);
    for(const obj of meshes)obj.updateWorldMatrix(true,false);
  }
  pose(0);
  return {theatre,stage,scene,view,meshes,pose,level,slope,limit,up,down,
    dispose(){stage.dispose();theatre.dispose()}};
}

/** Measure the world vertices of the final merged buffers against the real planks. */
export function sweep(q:Quality,steps:number) {
  const rig=fixture(q);
  const rows=rig.meshes.map(o=>({name:o.name,worst:[-9,-9,-9,-9],deepest:[9,9,9,9],
    snapshots:[] as {f:number;gap:number[]}[]}));
  const v=new Vector3(),previous=rig.meshes.map(o=>new Float32Array(o.geometry.attributes.position.count*3));
  let maxStep=0, edgeClearance=Infinity, count=0;
  try {
    for(let k=0;k<=steps;k++){
      const f=k/steps;
      rig.pose(f);
      for(let j=0;j<rig.meshes.length;j++){
        const o=rig.meshes[j],row=rows[j],a=o.geometry.attributes.position, t=previous[j];
        const gap=[9,9,9,9];
        for(let i=0;i<a.count;i++){
          v.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld);
          const z=v.z,slot=z>-5.2?0:z>-9.3?1:z>-13.5?2:3;
          const d=v.y-rig.level-rig.slope*z;
          gap[slot]=Math.min(gap[slot],d);
          edgeClearance=Math.min(edgeClearance,rig.limit-Math.abs(v.x),z-rig.up.z,rig.down.z-z);
          if(k>0)maxStep=Math.max(maxStep,(t[3*i]-v.x)**2+(t[3*i+1]-v.y)**2+(t[3*i+2]-v.z)**2);
          t[3*i]=v.x;t[3*i+1]=v.y;t[3*i+2]=v.z;
          count++;
        }
        for(let i=0;i<4;i++){
          row.worst[i]=Math.max(row.worst[i],gap[i]);
          row.deepest[i]=Math.min(row.deepest[i],gap[i]);
        }
        if((4*k)%steps===0)row.snapshots.push({f,gap});
      }
    }
    let draws=0,triangles=0;
    rig.stage.set.root.traverse(o=>{if(o instanceof Mesh){
      draws++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3*(o instanceof InstancedMesh?o.count:1)
    }});
    return {q,steps,count,draws,triangles,slope:rig.slope,level:rig.level,edgeClearance,maxStep:Math.sqrt(maxStep),rows};
  }finally{rig.dispose()}
}
