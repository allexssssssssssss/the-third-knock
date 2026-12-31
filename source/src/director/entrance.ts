import {Frustum,Group,Matrix4,type Camera,type Scene,type Mesh,type WebGLRenderer} from 'three';

/** Give the driver all programs for the first view at once. The temporary
 * list only borrows references. No parent change or geometry duplication. */
export function openingList(scene:Scene,camera:Camera){
 scene.updateMatrixWorld();
 if(!camera.parent)camera.updateMatrixWorld();
 const list=new Group(),frustum=new Frustum().setFromProjectionMatrix(
  new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
 scene.traverseVisible(node=>{
  const object=node as Mesh;
  if(!object.material||!object.layers.test(camera.layers))return;
  if(!Array.isArray(object.material)&&!object.material.visible)return;
  if(object.frustumCulled&&!frustum.intersectsObject(object))return;
  list.children.push(object)
 });
 return list
}

/** Poll only the optional non-blocking KHR flag. A driver without KHR or
 * with an unusually slow link still takes the normal draw path. */
export function linking(renderer:WebGLRenderer){
 const gl=renderer.getContext(),ext=gl.getExtension('KHR_parallel_shader_compile');
 if(!ext)return Promise.resolve();
 const programs=(renderer.info.programs??[]).map(p=>p.program).filter((p):p is WebGLProgram=>!!p);
 const deadline=performance.now()+9000;
 return new Promise<void>(done=>{
  function check(){
   if(performance.now()>=deadline||gl.isContextLost()){done();return}
   while(programs.length&&gl.getProgramParameter(programs[programs.length-1],ext!.COMPLETION_STATUS_KHR))programs.pop();
   if(!programs.length){done();return}
   setTimeout(check,28)
  }
  check()
 })
}
