/** CPU audit of the actual indexed, non-indexed and instanced hall meshes.
 * Run with node --import tsx tools/box-threshold.ts. No renderer required. */
import {pathToFileURL} from 'node:url';
import * as T from 'three';
import {EMPTY_VIEW,SITE,type Quality} from '../src/contracts';
import {Passages} from '../src/finish/passages';
import {createTheatre} from '../src/theatre';
import {canWalkBox,setBoxVisit} from '../src/theatre/boxThreshold';

type V=readonly [number,number,number];
type Face={name:string,tri:T.Triangle,bounds:T.Box3};
const box=(a:V,b:V)=>new T.Box3(new T.Vector3(...a),new T.Vector3(...b));
const volume=box([7.01,2.94,1.49],[12.19,6.18,16.31]);
const door=box([9.215,3.1001,4.8401],[10.8,5.1399,5.6599]);
const corridor=box([9.3501,3.1001,1.50],[12.18,6.0799,16.30]);
const body=box([7.32,3.118,3.88],[9.53,4.87,6.62]);
const rnd=(v:number)=>+v.toFixed(6);

function crop(root:T.Group) {
  const faces:Face[]=[];
  const matrix=new T.Matrix4(),tri=new T.Triangle(),bounds=new T.Box3();
  root.traverseVisible(m=>{
    if(!(m instanceof T.Mesh))return;
    const g=m.geometry,p=g.attributes.position,index=g.index?.array;
    if(!g.boundingBox)g.computeBoundingBox();
    const count=m instanceof T.InstancedMesh?m.count:1;
    for(let inst=0;inst<count;inst++){
      if(m instanceof T.InstancedMesh){
        m.getMatrixAt(inst,matrix);matrix.premultiply(m.matrixWorld);
      }else matrix.copy(m.matrixWorld);
      if(!bounds.copy(g.boundingBox!).applyMatrix4(matrix).intersectsBox(volume))continue;
      for(let i=0;i<(index?.length??p.count);i+=3){
        tri.a.fromBufferAttribute(p,index?.[i]??i).applyMatrix4(matrix);
        tri.b.fromBufferAttribute(p,index?.[i+1]??i+1).applyMatrix4(matrix);
        tri.c.fromBufferAttribute(p,index?.[i+2]??i+2).applyMatrix4(matrix);
        if(volume.intersectsTriangle(tri))faces.push({name:m.name,tri:tri.clone(),bounds:new T.Box3().setFromPoints([tri.a,tri.b,tri.c])});
      }
    }
  });
  return faces;
}

function ray(faces:Face[],origin:V,direction:V) {
  const r=new T.Ray(new T.Vector3(...origin),new T.Vector3(...direction).normalize()),hit=new T.Vector3();
  let distance=Infinity,name='';
  for(const {tri,name:nameOfMesh} of faces){
    if(r.intersectTriangle(tri.a,tri.b,tri.c,false,hit)){
      const d=hit.distanceTo(r.origin);
      if(d<distance){distance=d;name=nameOfMesh;}
    }
  }
  return {distance,name};
}

function projectedDistanceSq(x:number,z:number,face:Face) {
  const {a,b,c}=face.tri;
  const side=(p:T.Vector3,q:T.Vector3)=>(q.x-p.x)*(z-p.z)-(q.z-p.z)*(x-p.x);
  const u=side(a,b),v=side(b,c),w=side(c,a);
  if((u>0&&v>0&&w>0)||(u<0&&v<0&&w<0))return 0;
  const segment=(p:T.Vector3,q:T.Vector3)=>{
    const dx=q.x-p.x,dz=q.z-p.z;
    const t=Math.min(1,Math.max(0,((x-p.x)*dx+(z-p.z)*dz)/(dx*dx+dz*dz||1)));
    return (x-p.x-dx*t)**2+(z-p.z-dz*t)**2;
  };
  return Math.min(segment(a,b),segment(b,c),segment(c,a));
}
function walk(faces:Face[]){
  const close=faces.filter(f=>body.intersectsTriangle(f.tri));
  const w=190,h=245,grid=new Uint8Array(w*h);
  let available=0,components=0,minSq=Infinity,worst='',collisions=0,centre=0;
  for(let i=750;i<=935;i++)for(let j=406;j<=644;j++){
    const x=i/100,z=j/100;
    if(!canWalkBox(x,z))continue;
    grid[(j-405)*w+i-749]=1;
    available++;if(j===525)centre++;
    for(const f of close){
      const {min,max}=f.bounds;
      if(x<min.x-.19||x>max.x+.19||z<min.z-.19||z>max.z+.19)continue;
      const d=projectedDistanceSq(x,z,f);
      if(d<.17999**2)collisions++;
      if(d<minSq){minSq=d;worst=[x,z,f.name].join('/');}
    }
  }
  for(let i=0;i<grid.length;i++)if(grid[i]){
    components++;
    const queue=[i];grid[i]=0;
    for(let j=0;j<queue.length;j++)for(const d of [-w,-1,1,w]){
      const n=queue[j]+d;
      if(grid[n]){grid[n]=0;queue.push(n);}
    }
  }
  return {available,components,centre,collisions,minDistance:rnd(Math.sqrt(minSq)),worst};
}

// No dependency on A13 while its author works on the corridor. The separate
// integration runner can supply a real door and a collision predicate.
type Corridor={
  createBoxPassage(q:Quality):{
    root:T.Group;
    apply(state:{age:number,lamps:number,smoke:number,soot:number,door:number}):void;
    dispose():void;
  };
  canWalkPassage(x:number,z:number,door:number):boolean;
};
export function surveyThreshold(q:Quality,passage?:Corridor){
  const theatre=createTheatre(q),passages=new Passages(theatre.root,q);
  const scene=new T.Group(),a13=passage?.createBoxPassage(q);
  scene.add(theatre.root,passages.root);
  try{
    theatre.apply(EMPTY_VIEW);passages.apply(EMPTY_VIEW);scene.updateMatrixWorld(true);
    const original=crop(scene);
    const blocked=(faces:Face[],b:T.Box3)=>[...new Set(faces.filter(f=>b.intersectsTriangle(f.tri)).map(f=>f.name))];
    const originals=new Map<T.Mesh,T.BufferGeometry>();
    theatre.root.traverse(o=>{if(o instanceof T.Mesh)originals.set(o,o.geometry);});
    setBoxVisit(theatre.root,true);
    const isolated=crop(scene);
    const frame=(door:number)=>{
      if(!a13)return [];
      a13.apply({age:1,lamps:1,smoke:0,soot:0,door});
      a13.root.updateMatrixWorld(true);
      return crop(a13.root).filter(f=>f.bounds.min.z<6.7&&f.bounds.max.z>3.8&&f.bounds.min.x<10.81);
    };
    const closed=frame(0);
    const opened=frame(1);
    const faces=[...isolated,...opened];
    const travel=box([9.215,3.118,5.07],[10.8,4.87,5.43]);
    let connected=0;
    if(passage)for(let i=750;i<=1080;i++){
      if(i<=935?canWalkBox(i/100,5.25):passage.canWalkPassage(i/100,5.25,1))connected++;
    }
    const integration=passage?{
      connected,open:blocked(faces,travel),closed:blocked(closed,travel),
      seam:passage.canWalkPassage(9.35,5.25,1)&&!passage.canWalkPassage(9.35,5.25,0),
      floorOverlap:blocked(isolated,box([9.3501,3.0999,4.85],[9.46,3.1001,5.65])),
      closedLeaf:ray(closed,[10.8,4.69,5.25],[-1,0,0]).name
    }:undefined;
    const alternatives=[...originals].filter(([m,g])=>m.geometry!==g);
    const triangles=(g:T.BufferGeometry)=>(g.index?.count??g.attributes.position.count)/3;
    const deltaTriangles=alternatives.reduce((sum,[m,g])=>sum+triangles(m.geometry)-triangles(g),0);
    const bytes=alternatives.reduce((s,[m])=>s+Object.values(m.geometry.attributes).reduce((n,a)=>n+a.array.byteLength,0),0);
    let floorMin=Infinity,floorMax=-Infinity,missing=0,floorChecks=0;
    const deck=faces.filter(f=>f.bounds.min.y<3.12&&f.bounds.max.y>3.09&&f.bounds.max.x>8.98);
    for(let i=900;i<=(a13?946:935);i++)for(let j=485;j<=565;j++){
      const y=3.2-ray(deck,[i/100,3.2,j/100],[0,-1,0]).distance;
      if(!(y>=3.09999&&y<=3.118))missing++;
      floorMin=Math.min(floorMin,y);floorMax=Math.max(floorMax,y);floorChecks++;
    }
    const trim=faces.filter(f=>f.bounds.max.x>=9.18&&f.bounds.min.x<=9.41);
    const reveal=[9.216,9.23,9.27,9.32,9.349,...(a13?[9.351,9.38,9.409]:[])].map(x=>{
      const o:V=[x,4.69,5.25];
      return {x,width:rnd(ray(trim,o,[0,0,-1]).distance+ray(trim,o,[0,0,1]).distance),
        height:rnd(ray(trim,o,[0,-1,0]).distance+ray(trim,o,[0,1,0]).distance)};
    });
    const views=[10.8,9.35,8.9,7.91,7.5].map(x=>{
      const eye:V=[x,4.69,5.25];
      const see=(v:V)=>ray(faces,eye,[v[0]-x,v[1]-4.69,v[2]-5.25]).name;
      return {x,notch:see(SITE.notch),towardsStage:[-4,0,4].map(u=>see([u,1.6,0])||'clear of box')};
    });
    // Light-tight behind the loge except for the exact three-sided casing.
    const back=isolated.filter(f=>f.bounds.max.x>9.19&&f.bounds.min.x<9.60);
    let leaks=0,wallChecks=0;
    for(let z=362;z<690;z+=3)for(let y=313;y<608;y+=3){
      if(z>=484&&z<=566&&y<=514)continue;
      wallChecks++;
      if(!ray(back,[9.04,y/100,z/100],[1,0,0]).name)leaks++;
    }
    setBoxVisit(theatre.root,false);
    const restored=[...originals].every(([m,g])=>m.geometry===g);
    return {q,before:blocked(original,door),door:blocked(isolated,door),corridor:blocked(isolated,corridor),integration,
      floor:{floorChecks,floorMin:rnd(floorMin),floorMax:rnd(floorMax),missing},
      walking:walk(faces),reveal,views,wallChecks,leaks,restored,
      replaced:alternatives.map(([m])=>m.name),deltaTriangles,bytes};
  } finally {a13?.dispose();passages.dispose();theatre.dispose();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  console.log(JSON.stringify((['low','high'] as const).map(q=>surveyThreshold(q)),null,2));
}
