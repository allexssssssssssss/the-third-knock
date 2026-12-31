import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {NIGHT,type Quality} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {createBoxPassage,CAMERA_RADIUS as R,FLOOR_Y} from '../../src/boxpassage';
import {createSconceChasing} from '../../src/sconceChasing';
import {Lens} from '../../src/director/camera';
import type {Stage} from '../../src/director/stage';
import {visitPose,END_VISION} from '../../src/vision/path';
import {dressPassage} from '../../src/vision/scene';

const hz=process.env.C68_COMPANY==='full'?240:24;
const times=new Set(Array.from({length:Math.ceil(8.6*hz)},(_,i)=>i/hz));
// Include both sides of every cut, mid-stance and the crossing in close-up.
for(const cut of [1.87,2.57,3.01,3.25,3.95,4.29,5.53,6.36,7.58,7.74,8.58,13.39,END_VISION]){
 times.add(cut-.00001);times.add(cut)
}
for(let i=788;i<=878;i++)times.add(i/240);
const exact=[...times].sort((a,b)=>a-b);
const actors=['blue_coat','returning_stagehand','fan_at_the_box','box_attendant'] as const;
type Role=typeof actors[number];
const V=T.Vector3;
type Shade=T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>;
const minGap=(a:T.Box3,b:T.Box3)=>Math.hypot(
 Math.max(0,a.min.x-b.max.x,b.min.x-a.max.x),
 Math.max(0,a.min.y-b.max.y,b.min.y-a.max.y),
 Math.max(0,a.min.z-b.max.z,b.min.z-a.max.z));

function setup(q:Quality){
 // The regular scene owns all poses, cuts, shadows and disposal. Only
 // Stage.render and the canvas viewport are replaced for the Node run.
 const scene=new T.Scene(),lens=new Lens();
 const canvas={clientWidth:1280,clientHeight:720};
 const stage={scene,quality:q,lens,canvas,render(){}} as unknown as Stage;
 const company=dressPassage(stage,simulate(NIGHT));
 const hall=createBoxPassage(q),chased=createSconceChasing(hall.root,q);
 const group=(name:string)=>{
  const o=scene.getObjectByName(name);assert.ok(o instanceof T.Group,name);return o
 };
 const people=actors.map(name=>({name,root:group(name)}));
 const shades=scene.children.filter(o=>o.name==='footfall_shadow') as Shade[];
 assert.equal(shades.length,3);
 const pivot=hall.root.getObjectByName('hero_door_pivot') as T.Group;
 assert.ok(pivot,'door pivot missing');
 hall.root.updateMatrixWorld(true);
 const floors:T.Triangle[]=[],walls:T.Box3[]=[],lamps:T.Box3[]=[],ashes:T.Box3[]=[];
 // Collect real wall relief, pilasters, frames, handles, glass and the
 // chased metal of all five sconces. Merge nearby faces conservatively.
 function collect(root:T.Object3D,rubble=false){
  const cells=new Map<string,T.Box3>();
  root.updateMatrixWorld(true);
  root.traverseVisible(m=>{
   if(!(m instanceof T.Mesh)||m.parent===pivot||/halos|smoke|scuffed_ash/.test(m.name))return;
   const g=m.geometry as T.BufferGeometry,ix=g.index,p=g.getAttribute('position');
   const point=(i:number)=>new V().fromBufferAttribute(p,ix?ix.getX(i):i).applyMatrix4(m.matrixWorld);
   for(let i=0;i<(ix?.count??p.count);i+=3){
    const a=point(i),b=point(i+1),c=point(i+2);
    if(/oak_floor|woven_runner/.test(m.name)){
     if(a.y===b.y&&b.y===c.y&&a.y>=FLOOR_Y-.00001)floors.push(new T.Triangle(a,b,c));
     continue
    }
    const box=new T.Box3().setFromPoints([a,b,c]);
    if(box.min.y>5.1||box.max.y<FLOOR_Y-.001)continue;
    const mid=box.getCenter(new V());
    const lamp=mid.x>11.7&&mid.y>4.6&&/brass|sconce/.test(m.name);
    const bucket=[m.name,Math.floor(mid.x*6),Math.floor(mid.y*4),Math.floor(mid.z*4),lamp].join('/');
    const cell=cells.get(bucket);
    if(cell)cell.union(box);
    else{cells.set(bucket,box);(rubble?ashes:lamp?lamps:walls).push(box)}
   }
  })
 }
 collect(hall.root);
 company.frame(visitPose(5.9));collect(group('passage_aftermath'),true);
 assert.ok(floors.length&&walls.length&&lamps.length&&ashes.length,'empty collision set');
 const down=new T.Ray(new V(),new V(0,-1,0)),hit=new V();
 function floor(x:number,z:number){
  down.origin.set(x,FLOOR_Y+.08,z);
  let y=-Infinity;
  for(const f of floors)if(f.a.y>y&&down.intersectTriangle(f.a,f.b,f.c,false,hit))y=hit.y;
  assert.ok(Number.isFinite(y),'no floor at '+[x,z]);return y
 }
 return {company,scene,people,shades,lamps,walls,ashes,pivot,hall,floor,lens,canvas,ticket:group('first_invitation'),
  dispose(){company.dispose();chased.dispose();hall.dispose();assert.equal(scene.children.length,0)}}
}
type SetUp=ReturnType<typeof setup>;

function edge(x:number,z:number,p:T.Vector3,q:T.Vector3){
 const dx=q.x-p.x,dz=q.z-p.z;
 const t=Math.max(0,Math.min(1,((x-p.x)*dx+(z-p.z)*dz)/(dx*dx+dz*dz||1)));
 return (p.x+dx*t-x)**2+(p.z+dz*t-z)**2
}
// Exact clearance of the eye sphere and the vertical visitor cylinder
// to moving triangles. The projected triangles include all fingertips.
function nearest(root:T.Group,eye:T.Vector3){
 const tri=new T.Triangle(),pt=new V(),box=new T.Box3();
 let body=Infinity,head=Infinity,part='';
 root.traverseVisible(m=>{
  if(!(m instanceof T.Mesh))return;
  const g=m.geometry as T.BufferGeometry,ix=g.index,p=g.getAttribute('position');
  box.setFromObject(m,true);
  const x=eye.x,z=eye.z;
  const flat=Math.max(0,box.min.x-x,x-box.max.x)**2+Math.max(0,box.min.z-z,z-box.max.z)**2;
  if(flat>=body&&box.distanceToPoint(eye)**2>=head)return;
  const vertex=(v:T.Vector3,k:number)=>v.fromBufferAttribute(p,ix?ix.getX(k):k).applyMatrix4(m.matrixWorld);
  const {a,b,c}=tri;
  for(let i=0;i<(ix?.count??p.count);i+=3){
   vertex(a,i);vertex(b,i+1);vertex(c,i+2);
   const u=(b.x-a.x)*(z-a.z)-(b.z-a.z)*(x-a.x);
   const v=(c.x-b.x)*(z-b.z)-(c.z-b.z)*(x-b.x);
   const w=(a.x-c.x)*(z-c.z)-(a.z-c.z)*(x-c.x);
   const d=(u>0&&v>0&&w>0)||(u<0&&v<0&&w<0)?0:Math.min(edge(x,z,a,b),edge(x,z,b,c),edge(x,z,c,a));
   if(d<body){body=d;part=m.name}
   if(d<head){tri.closestPointToPoint(eye,pt);const h=pt.distanceToSquared(eye);if(h<head)head=h}
  }
 });
 return {body:Math.sqrt(body)-R,eye:Math.sqrt(head)-R,part}
}

type Log=(id:string,d:number,detail?:string)=>void;
function shoes(s:SetUp,root:T.Group,shade:Shade,name:Role,log:Log){
 const v=new V(),map=shade.material.map as T.DataTexture;
 const {data,width,height}=map.image;
 const stand=name==='fan_at_the_box'||name==='box_attendant';
 const meshes=stand?['feet']:['left_boot','right_boot'];
 const on=[false,false],bearing=[Infinity,Infinity];
 const mat=new T.Matrix4().copy(shade.matrixWorld).invert();
 const shadePoint=new V(),gapAt=[Infinity,Infinity];
 for(const [index,key] of meshes.entries()){
  const m=root.getObjectByName(key) as T.Mesh;
  const p=m.geometry.getAttribute('position');
  for(let i=0;i<p.count;i++){
   const k=stand?Number(p.getX(i)>0):index;
   v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld);
   if(v.y>FLOOR_Y+.008)continue;
   const surface=s.floor(v.x,v.z),gap=v.y-surface;
   assert.ok(gap>=-.00001,'buried sole '+[name,v.x,v.y,v.z,gap]);
   if(v.y>root.position.y+1e-6)continue;
   on[k]=true;
   if(gap>=bearing[k])continue;
   bearing[k]=gap;shadePoint.copy(v).applyMatrix4(mat);
   const x=Math.floor(width*(.5+shadePoint.x/.78)),y=Math.floor(height*(.5+shadePoint.y/1.07));
   const alpha=x>=0&&x<width&&y>=0&&y<height?data[4*(y*width+x)+3]:0;
   gapAt[k]=alpha*shade.material.opacity/255;
   assert.ok(shade.position.y>surface,'hidden shadow '+name)
  }
 }
 for(let k=0;k<2;k++)if(on[k]){
  assert.ok(bearing[k]<.0016,'unsupported contact '+[name,k,bearing[k]]);
  log('shadowAlpha',gapAt[k],name);log('supportReserve',.0016-bearing[k],name)
 }
 if(stand)assert.ok(on[0]&&on[1],'stationary guest lifted');
 if(name==='blue_coat')assert.ok(on[0]||on[1],'walker lifted');
 return !on[0]&&!on[1]
}

function inspect(s:SetUp){
 const minima:Record<string,{d:number;t:number;detail:string}>={};
 const samples:Record<string,number>={};
 let flying=0;
 for(const t of exact){
  const p=visitPose(t),log:Log=(id,d,detail='')=>{
   if(!minima[id]||d<minima[id].d)minima[id]={d,t,detail}
  };
  s.company.frame(p);s.scene.updateMatrixWorld(true);
  s.hall.apply({door:p.door,age:0,lamps:1,smoke:0,soot:0});
  s.pivot.updateMatrixWorld(true);
  const blade=new T.Box3().setFromObject(s.pivot,true);
  const list=s.people.filter(a=>a.root.visible);
  const shadow=s.shades.filter(o=>o.visible);
  const card=s.ticket.visible?new T.Box3().setFromObject(s.ticket,true):null;
  assert.equal(shadow.length,list.length);
  const eyes=[new V(...p.shot.pos),new V(...visitPose(t,true).shot.pos)];
  const boxes:T.Box3[]=[];
  for(const {name,root} of list){
   samples[name]=(samples[name]??0)+1;
   const run=name==='returning_stagehand',walk=name==='blue_coat';
   assert.equal(run,p.moment==='warning');
   const mark=walk||run?root.getObjectByName('stride')!:root;
   const center=mark.getWorldPosition(new V());
   const shade=shadow.find(m=>Math.hypot(m.position.x-center.x,m.position.z-center.z)<1e-6);
   assert.ok(shade,'missing ground shadow for '+name+' at '+t);
   // The runner's centre follows the seam between braid and border.
   // Check the actual top under either side of this 16 mm strip.
   const top=Math.max(...[-.008,0,.008].map(dx=>s.floor(center.x+dx,center.z)));
   const above=shade.position.y-top;
   assert.ok(above>0&&above<.003,'shadow height '+[name,t,above]);
   if(shoes(s,root,shade,name,log))flying++;
   const b=new T.Box3().setFromObject(root,true);
   for(const other of boxes)log('actors',minGap(b,other),name);
   boxes.push(b);
   log('door',minGap(b,blade),name);
   for(const surface of s.walls)log('wall',minGap(b,surface),name);
   for(const lamp of s.lamps)log('sconce',minGap(b,lamp),name);
   if(card)log('invitation',minGap(b,card),name);
   if(run)for(const ash of s.ashes)log('ash',minGap(b,ash),name);
   for(const [k,eye] of eyes.entries()){
    const tag=k?'stable':'walking';
    const d=Math.hypot(Math.max(0,b.min.x-eye.x,eye.x-b.max.x),Math.max(0,b.min.z-eye.z,eye.z-b.max.z))-R;
    if(d>=Math.max(minima[tag+'Body']?.d??Infinity,minima[tag+'Eye']?.d??Infinity))continue;
    const a=nearest(root,eye);
    log(tag+'Body',a.body,name+'/'+a.part);log(tag+'Eye',a.eye,name)
   }
  }
  assert.equal(list.length,p.runnerVisible?1:p.guestVisible?t<7.74?3:1:0);
 }
 assert.ok(flying>0&&samples.returning_stagehand>flying,'missing flight or stance');
 if(process.env.C68_COMPANY)console.log(JSON.stringify({hz,samples,flying,minima}));
 for(const [key,v] of Object.entries(minima))
  assert.ok(v.d>0,key+' '+JSON.stringify(v));
 assert.ok(minima.walkingBody.d>.02&&minima.stableBody.d>.02,'less than 2 cm to coat');
 assert.ok(minima.shadowAlpha.d>.05,'no shade at planted point')
}

// The lowered invitation used to pass through the runner's right cuff
// below the image. Both cuts must stay below the frame even while looking around.
function invitation(s:SetUp){
 const pt=new V();
 for(const [w,h] of [[1280,720],[390,844],[320,568]]){
  s.canvas.clientWidth=w;s.canvas.clientHeight=h;
  for(const stable of [false,true])for(const [yaw,pitch] of [[0,0],[-1.1,.63],[1.1,-.56]]){
   s.lens.yaw=yaw;s.lens.pitch=pitch;
   for(const t of [3.24999,3.25,3.425,3.60,3.94999,3.95]){
    s.company.frame(visitPose(t,stable));s.scene.updateMatrixWorld(true);
    assert.equal(s.ticket.visible,t<3.25||t>=3.95);
    s.ticket.traverseVisible(m=>{
     if(!(m instanceof T.Mesh))return;
     const p=m.geometry.getAttribute('position');
     for(let i=0;i<p.count;i++){
      pt.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).project(s.lens.camera);
      if(pt.z>=-1&&pt.z<=1)assert.ok(pt.y< -1.01,'visible invitation at '+[t,w,h,yaw,pitch])
     }
    })
   }
  }
 }
}

for(const q of ['low','high'] as const){
 test(q+' vision company on the actual floor through cuts, passing and door swing',()=>{
  const s=setup(q);
  try{inspect(s);invitation(s)}finally{s.dispose()}
 })
}
