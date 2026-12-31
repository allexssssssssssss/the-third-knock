import {Group,Matrix4,Mesh,MeshStandardMaterial,Vector3,type Object3D} from 'three';
import type {Quality} from '../contracts';
import {cut} from './model';

export type BenchLevel={
 root:Group;
 update(amount:number):void;
 reading():{angleDeg:number;offsetMm:number};
 dispose():void;
};
const live=new WeakMap<Mesh,{q:Quality;handle:BenchLevel}>();
const tag={evidence:'invented',basis:'Family carpenter’s plumb level. Artistic prop measured against the actual oak worktop.'};

export function createBenchLevel(root:Object3D,quality:Quality):BenchLevel{
 const body=root.getObjectByName('backstage_bench')?.getObjectByName('bench_body');
 if(!(body instanceof Mesh))throw Error('Missing backstage_bench/bench_body');
 const previous=live.get(body);
 if(previous?.q===quality)return previous.handle;
 previous?.handle.dispose();
 // The first prism is the rigid worktop in both bench generations.
 const p=body.geometry.attributes.position;
 let surface=-Infinity;
 for(let i=0;i<36;i++)surface=Math.max(surface,p.getY(i));
 const frame=new Group(),hang=new Group();
 frame.name='bench_level';hang.name='plumb_pivot';
 frame.visible=false;hang.position.set(0,.2175,-.019);
 const parts=cut(quality).map((g,i)=>{
  const mat=new MeshStandardMaterial({vertexColors:true,metalness:i===2?.44:.025,
    roughness:[.68,.95,.32][i]});
  const m=new Mesh(g,mat);
  m.name=['level_stock','level_thread','level_bob'][i];
  return m
 });
 frame.add(parts[0],hang);hang.add(parts[1],parts[2]);
 frame.traverse(o=>{o.userData={...tag}});
 body.add(frame);
 const down=new Vector3(0,-1,0),local=new Vector3(),inverse=new Matrix4();
 const value={angleDeg:0,offsetMm:0};
 let dead=false;
 const handle:BenchLevel={
  root:frame,
  update(amount){
   if(dead)return;
   const a=Number.isFinite(amount)?Math.min(1,Math.max(0,amount)):0;
   frame.visible=a>0;
   frame.position.set(.018,surface+.105*(1-a)*(1-a)*(1+2*a),-.298);
   frame.updateWorldMatrix(true,false);
   const world=frame.matrixWorld,e=world.elements;
   local.copy(down).transformDirection(inverse.copy(world).invert());
   hang.quaternion.setFromUnitVectors(down,local);
   frame.updateMatrixWorld(true);
   // Inclination is positive for a rising +X end. Offset is positive
   // toward +X, so the two signs are opposite for a rigid frame.
   value.angleDeg=Math.atan2(e[1],Math.hypot(e[0],e[2]))*180/Math.PI;
   value.offsetMm=192*local.x
  },
  reading(){return value},
  dispose(){
   if(dead)return;
   dead=true;frame.visible=false;live.delete(body);
   body.material.removeEventListener('dispose',handle.dispose);
   frame.removeFromParent();
   for(const m of parts){m.geometry.dispose();m.material.dispose()}
   hang.clear();frame.clear()
  }
 };
 body.material.addEventListener('dispose',handle.dispose);
 live.set(body,{q:quality,handle});handle.update(0);
 return handle
}
