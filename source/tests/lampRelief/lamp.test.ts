import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as T from 'three';
import {lampRelief} from '../../src/libraryroom/lampRelief';
import {reflectLamp} from '../../src/libraryroom/lampLight';
import {LAMP_X,LAMP_BASE_Y,LAMP_Z,canWalkLibrary,createLibraryRoom} from '../../src/libraryroom';
import {prepareLibrary} from '../../src/libraryroom/prepare';

const base=new T.Vector3(LAMP_X,LAMP_BASE_Y,LAMP_Z);
const close=(a:number,b:number,eps=2e-6)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b);
type Facet={points:T.Vector3[];indices:number[];bounds:T.Box3;normal:T.Vector3};
const axis=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3();
// Separating axes for two triangles, including coplanar triangles.
function overlaps(f:Facet,g:Facet){
 const u=f.points,v=g.points;
 const sep=(k:T.Vector3)=>{
  const mag=k.lengthSq();
  if(mag<1e-30)return false;
  const p=u[0].dot(k),q=u[1].dot(k),r=u[2].dot(k),x=v[0].dot(k),y=v[1].dot(k),z=v[2].dot(k);
  const gap=Math.max(Math.min(p,q,r)-Math.max(x,y,z),Math.min(x,y,z)-Math.max(p,q,r));
  return gap>Math.sqrt(mag)*1e-10;
 };
 if(sep(f.normal)||sep(g.normal))return false;
 for(let i=0;i<3;i++){
  a.subVectors(u[(i+1)%3],u[i]);
  if(sep(axis.crossVectors(a,f.normal)))return false;
  for(let j=0;j<3;j++){
   b.subVectors(v[(j+1)%3],v[j]);
   if(sep(axis.crossVectors(a,b))||sep(axis.crossVectors(b,g.normal)))return false;
  }
 }
 return true;
}
for(const q of ['high','low'] as const){
 test(q+' / turned lamp is one closed oriented shell, supported on walnut and cloth',()=>{
  const lamp=lampRelief(q),idx=lamp.index!,p=lamp.attributes.position,n=lamp.attributes.normal;
  const coords=Array.from({length:p.count},(_,k)=>new T.Vector3().fromBufferAttribute(p,k).sub(base));
  const edge=new Map<number,number>(),facets:Facet[]=[];
  const footprint=[new T.Vector3(),new T.Vector3(),new T.Vector3()],area=[0,0,0];
  const solid=new T.Vector3(),shell=new T.Vector3();
  // In the initial room the left edge of the blotter splits the foot in two.
  const cloth=new T.Box3(new T.Vector3(0,0,-.04),new T.Vector3(1.22,.003-1e-7,.58));
  let volume=0,total=0,minDot=1,outer=0,throat=0,top=-1,low=1;
  for(let k=0;k<p.count;k++){
   const v=coords[k],r=Math.hypot(v.x,v.z);outer=Math.max(outer,r);
   top=Math.max(top,v.y);low=Math.min(low,v.y);
   if(v.y>.29599)throat=Math.max(throat,r);
   close(new T.Vector3().fromBufferAttribute(n,k).length(),1);
   assert.ok(v.y>=-1e-7 && r<=.092001);
   if(v.y>.29299)assert.ok(r<=.026001,'Stem must remain inside burner seat');
  }
  close(outer,.092);close(throat,.026);close(top,.296);close(low,0);
  for(let i=0;i<idx.count;i+=3){
   const indices=[idx.getX(i),idx.getX(i+1),idx.getX(i+2)];
   const points=indices.map(v=>coords[v]),[a,b,c]=points;
   const tri=new T.Triangle(a,b,c),normal=tri.getNormal(new T.Vector3());
   const size=tri.getArea();
   assert.ok(size>1e-10);
   assert.ok(!cloth.intersectsTriangle(tri),'Metal intersects the desk blotter at '+points.map(v=>v.toArray()));
   const centroid=tri.getMidpoint(new T.Vector3());
   const dv=a.dot(new T.Vector3().crossVectors(b,c))/6;
   solid.addScaledVector(centroid,dv*.75);volume+=dv;
   shell.addScaledVector(centroid,size);total+=size;
   // Three disconnected bearing patches, two on timber, one on green baize.
   if(points.every(v=>Math.abs(v.y)<1e-7)||points.every(v=>Math.abs(v.y-.003)<1e-7)){
    const foot=centroid.y>.002?0:centroid.z<-.04?1:2;
    if(foot===0)assert.ok(points.every(v=>v.x>0&&v.z>-.04));
    else assert.ok(points.every(v=>v.x<0||v.z<-.04));
    area[foot]+=size;footprint[foot].addScaledVector(centroid,size);
   }
   let dot=0;
   for(let j=0;j<3;j++){
    const x=indices[j],y=indices[(j+1)%3],id=x*p.count+y;
    assert.ok(!edge.has(id),'Repeated oriented edge');edge.set(id,y*p.count+x);
    dot+=normal.dot(new T.Vector3().fromBufferAttribute(n,x))/3;
   }
   minDot=Math.min(minDot,dot);
   facets.push({points,indices,bounds:new T.Box3().setFromPoints(points),normal});
  }
  for(const opposite of edge.values())assert.ok(edge.has(opposite),'Open edge');
  assert.equal(p.count-edge.size/2+idx.count/3,2,'Euler characteristic');
  assert.ok(volume>0&&minDot>.1);
  facets.sort((a,b)=>a.bounds.min.y-b.bounds.min.y);
  for(let i=0;i<facets.length;i++){
   const f=facets[i];
   for(let j=i+1;j<facets.length&&facets[j].bounds.min.y<=f.bounds.max.y;j++){
    const g=facets[j];
    if(!f.bounds.intersectsBox(g.bounds)||f.indices.some(id=>g.indices.includes(id)))continue;
    assert.ok(!overlaps(f,g),'Nonadjacent faces intersect '+f.indices+' '+g.indices);
   }
  }
  for(let i=0;i<3;i++){
   assert.ok(area[i]>1e-5);footprint[i].divideScalar(area[i]);
  }
  solid.divideScalar(volume);shell.divideScalar(total);
  const projected=footprint.map(v=>new T.Vector3(v.x,0,v.z));
  const support=new T.Triangle(...projected);
  const margins=[solid,shell,new T.Vector3()].map(v=>{
   const p=new T.Vector3(v.x,0,v.z);
   assert.ok(support.containsPoint(p));
   return Math.min(...projected.map((a,i)=>new T.Line3(a,projected[(i+1)%3]).closestPointToPoint(p,true,new T.Vector3()).distanceTo(p)));
  });
  assert.ok(Math.min(...margins)>.025);
  const mm=(v:T.Vector3)=>v.toArray().map(x=>+(x*1000).toFixed(4));
  console.log('Support',q,JSON.stringify({triangles:idx.count/3,patches:footprint.map(mm),areaMm2:area.map(a=>+(a*1e6).toFixed(2)),solid:mm(solid),shell:mm(shell),marginMm:margins.map(a=>+(a*1000).toFixed(3)),minDot}));
  lamp.dispose();
 });
 test(q+' / only stem uses the new shader, existing contacts, lamps, buffers and disposal survive',()=>{
  const data=prepareLibrary(q),room=createLibraryRoom(q,data);
  const lamp=lampRelief(q),b=room.root.getObjectByName('lib_brass_hardware') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
  const attr=b.geometry.attributes.position,raw=lamp.attributes.position,idx=lamp.index!;
  const hook=b.material;
  let offset=-1,meshes=0,tris=0,lights=0;
  for(let i=0;i<attr.count;i++){
   const j=idx.getX(0);
   if(attr.getX(i)===raw.getX(j)&&attr.getY(i)===raw.getY(j)&&attr.getZ(i)===raw.getZ(j)){offset=i;break}
  }
  assert.ok(offset>=0&&offset+idx.count<=attr.count);
  for(let i=0;i<attr.count;i++){
   const x=attr.getX(i)-LAMP_X,y=attr.getY(i)-LAMP_BASE_Y,z=attr.getZ(i)-LAMP_Z;
   if(i>=offset&&i<offset+idx.count){
    const j=idx.getX(i-offset);
    assert.equal(attr.getX(i),raw.getX(j));assert.equal(attr.getY(i),raw.getY(j));assert.equal(attr.getZ(i),raw.getZ(j));
   }else assert.ok(y<-.00001||y>=.29299||x*x+z*z>=(y<.289?.00860:.00090),'Affected adjacent brass');
  }
  const wide=new T.Box3(new T.Vector3(-.09274,-.00001,-.09274),new T.Vector3(.09274,.289,.09274));
  const narrow=new T.Box3(new T.Vector3(-.03,.289,-.03),new T.Vector3(.03,.29299,.03));
  const assembly=new T.Vector3(),facet=new T.Triangle(),centre=new T.Vector3();
  let total=0;
  for(const name of ['lib_brass_hardware','lib_clear_glass','lib_lamp_shade']){
   const solid=room.root.getObjectByName(name) as T.Mesh<T.BufferGeometry>;
   const p=solid.geometry.attributes.position;
   for(let j=0;j<p.count;j+=3){
    facet.setFromAttributeAndIndices(p,j,j+1,j+2);
    facet.a.sub(base);facet.b.sub(base);facet.c.sub(base);
    if(name==='lib_brass_hardware'&&(j<offset||j>=offset+idx.count)){
     assert.ok(!wide.intersectsTriangle(facet)&&!narrow.intersectsTriangle(facet),'Shader leaks onto other brass');
    }
    const avg=facet.getMidpoint(centre);
    if(avg.y<-.000001||avg.y>.58||Math.hypot(avg.x,avg.z)>.150)continue;
    const weight=facet.getArea();assembly.addScaledVector(avg,weight);total+=weight;
   }
  }
  assembly.divideScalar(total);
  assert.ok(Math.hypot(assembly.x,assembly.z)<.001,'Including glass, shade and controls must not upset the lamp');
  room.root.traverse(o=>{
   if(o instanceof T.Light)lights++;
   if(o instanceof T.Mesh){meshes++;tris+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3}
  });
  assert.equal(meshes,24);assert.equal(lights,4);assert.ok(tris<=(q==='high'?65000:34000));
  const lampLight=room.root.getObjectByName('lib_desk_lamp_light') as T.PointLight;
  close(lampLight.position.distanceTo(base),.42);
  assert.ok(canWalkLibrary(-.812,-.287));
  assert.equal(room.root.userData.textureBytes,data.maps.reduce((n,m)=>n+m.data.byteLength,0)+64*96*4);
  console.log('Room',q,JSON.stringify({meshes,tris,lights,textureBytes:room.root.userData.textureBytes,offset,assemblyMm:assembly.toArray().map(v=>+(v*1000).toFixed(4))}));
  const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader} as Parameters<typeof hook.onBeforeCompile>[0];
  hook.onBeforeCompile(shader,{} as T.WebGLRenderer);
  assert.match(shader.fragmentShader,/c72Bronze.y<.29299/);
  const field=shader.uniforms.c72Chase.value as T.DataTexture;
  let release=0;field.addEventListener('dispose',()=>release++);
  const full=attr.array.slice();
  for(const d of [1,0,1,.4,0,1]){
   room.apply(d,2.81);assert.equal(shader.uniforms.c72Morning.value,d);assert.deepEqual(attr.array,full);
  }
  room.dispose();room.dispose();lamp.dispose();assert.equal(release,1);
 });
}
test('Existing material program hooks and keys are chained independently',()=>{
 const m=new T.MeshStandardMaterial();
 let n=0,key='prior-a';
 m.onBeforeCompile=shader=>{n++;shader.vertexShader+='// prior'};
 m.customProgramCacheKey=()=>key;
 const bytes=reflectLamp(m,{value:1});
 const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader} as Parameters<typeof m.onBeforeCompile>[0];
 m.onBeforeCompile(shader,{} as T.WebGLRenderer);
 assert.equal(n,1);assert.match(shader.vertexShader,/prior/);
 assert.match(m.customProgramCacheKey(),/^prior-a\//);
 key='prior-b';assert.match(m.customProgramCacheKey(),/^prior-b\//);
 assert.equal(bytes,24576);m.dispose();
});
