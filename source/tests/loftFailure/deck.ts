import {Box3,InstancedMesh,Matrix4,Mesh,Object3D,Triangle,Vector3 as V} from 'three';

// C65 deck method. Test actual triangles against each slightly inset
// instance in its own axes. The filter only discards disjoint world boxes.
export function crossings(deck:InstancedMesh,root:Object3D){
 const unit=new Box3(new V().setScalar(-.49999),new V().setScalar(.49999));
 const matrix=new Matrix4(),world=new Box3(),triangle=new Triangle(),v=new V();
 const hits:Record<string,number[]>={};
 root.traverseVisible(m=>{
  if(!(m instanceof Mesh))return;
  const g=m.geometry,p=g.attributes.position;
  if(!g.boundingBox)g.computeBoundingBox();
  const bounds=g.boundingBox.clone().applyMatrix4(m.matrixWorld);
  for(let j=0;j<deck.count;j++){
   deck.getMatrixAt(j,matrix);matrix.premultiply(deck.matrixWorld);
   if(!world.copy(unit).applyMatrix4(matrix).intersectsBox(bounds))continue;
   matrix.invert().multiply(m.matrixWorld);
   const at=(i:number)=>v.fromBufferAttribute(p,g.index?g.index.getX(i):i).applyMatrix4(matrix);
   for(let i=0;i<(g.index?.count??p.count);i+=3){
    triangle.a.copy(at(i));triangle.b.copy(at(i+1));triangle.c.copy(at(i+2));
    if(unit.intersectsTriangle(triangle)){(hits[m.name]??=[]).push(j);break}
   }
  }
 });
 return hits
}
