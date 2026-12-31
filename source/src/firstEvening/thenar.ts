import {Mesh,Vector3,type BufferGeometry,type Group} from 'three';
import type {Quality} from '../contracts';
import {ease} from '../director/math';

type Point={
  rest:Vector3;position:Vector3;sum:Vector3;normal:Vector3;
  weight:number;neighbors:Set<number>;
};
const pad=(x:number,y:number,z:number)=>Math.exp(-x*x-y*y-z*z);

// Keep a compact pose correction, not the temporary surface graph.
// Both position and normal buffers belong to the hand. Its next apply
// repopulates them, including the two sides of the common seam.
function patch(g:BufferGeometry,points:Point[],map:Uint16Array){
  const p=g.getAttribute('position');
  const indices:number[]=[],values:number[]=[];
  for(let i=0;i<p.count;i++){
    const a=points[map[i]];
    if(!a.weight)continue;
    const v=a.position,u=a.normal;
    indices.push(i);values.push(v.x,v.y,v.z,u.x,u.y,u.z);
  }
  return replay(g,new Uint16Array(indices),new Float32Array(values));
}
function replay(g:BufferGeometry,indices:Uint16Array,values:Float32Array){
  const p=g.getAttribute('position'),n=g.getAttribute('normal');
  return ()=>{
    for(let i=0,j=0;i<indices.length;i++,j+=6){
      const k=indices[i];
      p.setXYZ(k,values[j],values[j+1],values[j+2]);
      n.setXYZ(k,values[j+3],values[j+4],values[j+5]);
    }
    p.needsUpdate=n.needsUpdate=true;
    if(g.boundingBox)g.computeBoundingBox();
    if(g.boundingSphere)g.computeBoundingSphere();
  };
}

// Ease the two opposing metacarpal folds apart before the first full
// row of each finger. The web has one shared vertex where the rows fork.
function knuckles(points:Point[],maps:Uint16Array[],ring:number,high:boolean){
  const first=maps[2][0]-4*ring*(high?5:3),fork=first-4*ring+3;
  const axis=points[fork].position.x-.0003;
  const joint=points[fork];
  joint.position.set(axis,joint.position.y-.002,joint.position.z+.009);
  joint.weight=1;
  function separate(p:Point,side:number){
    const v=p.position,dist=Math.abs(v.x-axis);
    if(dist>=.011)return;
    const t=ease(.072,.083,v.y)*(1-ease(.098,.108,v.y));
    const f=1-ease(.004,.011,dist),crown=(1-ease(.087,.096,v.y))*ease(.002,.011,v.z);
    const reach=Math.max((v.x-axis)*side,.00032)+.0018*crown*f;
    v.x+=t*(axis+side*reach-v.x);
    p.weight=Math.max(p.weight,t*f);
  }
  for(let i=1;i<2*ring-1;i++)separate(points[fork+i],i<ring?-1:1);
  // Four loops in each bridge row. The first two feed index and middle.
  for(let j=first;j<maps[2][0];j+=4*ring)for(let i=0;i<2*ring;i++)
    separate(points[j+i],i<ring?-1:1);
  for(const digit of [2,3])for(let i=0;i<2*ring;i++)
    separate(points[maps[digit][i]],digit===2?-1:1);
}

// Only for the carpenter's closed cord pose. At this angle the thumb
// used to meet a very small opening on the side of the palm. Shape the
// thenar eminence and the web as one continuous surface in wrist space.
export function fitThenar(root:Group,quality:Quality){
  const palm=(root.getObjectByName('performer_palm') as Mesh).geometry as BufferGeometry;
  const thumb=(root.getObjectByName('finger_thumb_skin') as Mesh).geometry as BufferGeometry;
  const uv=thumb.getAttribute('uv'),high=quality==='high';
  let ring=1;
  while(ring<uv.count&&uv.getY(ring)===0)ring++;
  const index=(root.getObjectByName('finger_index_skin') as Mesh).geometry as BufferGeometry;
  const middle=(root.getObjectByName('finger_middle_skin') as Mesh).geometry as BufferGeometry;
  const parts=[palm,thumb,index,middle],maps:Uint16Array[]=[];
  const count=palm.getAttribute('position').count,knots=count-ring*(high?8:7);
  const seams=[0,count-ring,knots,knots+ring];
  const points:Point[]=[],faces:number[]=[];
  for(const [part,g] of parts.entries()){
    const pos=g.getAttribute('position'),normal=g.getAttribute('normal'),ix=g.index!;
    const map=new Uint16Array(pos.count);maps.push(map);
    // Each digit shares its first ring with the last row of its palm loft.
    for(let i=0;i<pos.count;i++){
      if(part>0&&i<ring){map[i]=seams[part]+i;continue}
      map[i]=points.length;
      const rest=new Vector3().fromBufferAttribute(pos,i),{x,y,z}=rest;
      const weight=g===palm?
        (1-ease(-.033,-.021,x))*ease(-.006,.010,y)*(1-ease(.062,.081,y)):
        g===thumb?1-ease(0,high?9:5.22,Math.floor(i/ring)):0;
      if(weight){
        const ball=pad((x+.035)/.016,(y-.024)/.023,(z+.009)/.019);
        const fold=pad((x+.033)/.016,(y-.049)/.019,(z+.016)/.017);
        const muscle=pad((x+.037)/.012,(y-.056)/.016,(z+.002)/.013);
        const hollow=pad((x+.034)/.009,(y-.032)/.019,(z-.008)/.011);
        rest.x+=weight*(-.0063*ball-.0016*fold-.0047*muscle+.00175*hollow);
        rest.y+=weight*(-.0022*ball+.0029*fold);
        rest.z-=weight*(.0046*ball+.0085*fold);
      }
      points.push({rest,weight,position:rest.clone(),normal:new Vector3().fromBufferAttribute(normal,i),
        sum:new Vector3(),neighbors:new Set()});
    }
    for(let i=0;i<ix.count;i+=3){
      const a=map[ix.getX(i)],b=map[ix.getX(i+1)],c=map[ix.getX(i+2)];
      faces.push(a,b,c);
      if(!(points[a].weight||points[b].weight||points[c].weight))continue;
      points[a].neighbors.add(b).add(c);points[b].neighbors.add(a).add(c);points[c].neighbors.add(a).add(b);
    }
  }
  for(const p of points)if(!p.neighbors.size)p.weight=0;
  const moving=points.filter(p=>p.weight);
  // Fair the narrow loft into the palm. The opposite side, carpus and
  // fingertips stay fixed. A weak spring preserves volume in the folds.
  for(let i=0;i<(high?16:8);i++){
    for(const p of moving){
      p.sum.set(0,0,0);
      for(const j of p.neighbors)p.sum.add(points[j].position);
      p.sum.multiplyScalar(1/p.neighbors.size).lerp(p.rest,.038);
    }
    for(const p of moving)p.position.lerp(p.sum,.65*p.weight);
  }
  for(const p of moving){
    const v=p.position;
    const web=pad((v.x+.037)/.013,(v.y-.043)/.012,(v.z+.022)/.010)*p.weight;
    v.x-=.0042*web;v.y+=.0048*web;v.z-=.0038*web;
    p.sum.set(0,0,0);
  }
  knuckles(points,maps,ring,high);
  // One normal field over the welded join, faded into the original skin.
  const e=new Vector3(),f=new Vector3();
  for(let i=0;i<faces.length;i+=3){
    const a=points[faces[i]],b=points[faces[i+1]],c=points[faces[i+2]];
    if(!(a.weight||b.weight||c.weight))continue;
    e.subVectors(b.position,a.position).cross(f.subVectors(c.position,a.position));
    a.sum.add(e);b.sum.add(e);c.sum.add(e);
  }
  for(const p of points)if(p.weight)p.normal.lerp(p.sum.normalize(),ease(0,.27,p.weight)).normalize();
  const apply=parts.map((g,i)=>patch(g,points,maps[i]));
  return ()=>{for(let i=0;i<apply.length;i++)apply[i]()};
}
