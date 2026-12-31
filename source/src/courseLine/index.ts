import {
 BufferGeometry,Color,Group,Mesh,MeshStandardMaterial,Object3D,PlaneGeometry,
 QuadraticBezierCurve3,TorusGeometry,TubeGeometry,Vector3
} from 'three';
import {colorizeGeo,makeBox,makeCyl,makeStrut,mergeColored} from '../protection/geom';
import type {Quality} from '../contracts';

const span=3.16,postZ=-1.73,cordZ=-1.824,gripZ=-1.846;
const iron=0x403932,brass=0xc88642,oak=0x996540,wax=0xf3c379;

// A folded linen strip. Run the fabric from the short back flap over the
// cord to a slightly uneven front hem. The two pale woven edges turn with it.
function linen(high:boolean){
 const path=[
  [-.036,.016],[.04,.013],[.073,.012],[.081,.009],[.085,0],[.081,-.009],
  [.073,-.012],[.046,-.011],[.023,-.009],[-.055,-.010],[-.077,-.008],[-.088,-.009]
 ];
 const n=high?18:10,plane=new PlaneGeometry(1,1,n,path.length-1);
 const p=plane.getAttribute('position');
 for(let j=0;j<path.length;j++){
  const [h,d]=path[j],t=Math.max(0,(.06-h)/.148);
  for(let i=0;i<=n;i++){
   const u=1-2*i/n;
   p.setXYZ(j*(n+1)+i,.087*u+.004*t*t,h+t*t*(.004*Math.sin(7*u)-.008*u),
    cordZ+d+t*(.004*Math.cos(8*u)+.002*Math.sin(13*u)))
  }
 }
 plane.computeVertexNormals();
 const out=colorizeGeo(plane,0xcf3013),uv=out.getAttribute('uv'),tint=out.getAttribute('color');
 const color=new Color();
 for(let i=0;i<uv.count;i++){
  const u=Math.abs(uv.getX(i)-.5)*2;
  color.setHex(u>.99?0x8b2514:u>.76?0xffdb84:uv.getY(i)>.7?0xba2810:0xf53a12);
  color.multiplyScalar(.94+.06*Math.cos(u*16));
  tint.setXYZ(i,color.r,color.g,color.b)
 }
 return out
}

/** A conjectural mason's line in front of the loft crossbeam. The host
 * chooses when to show it. The centre of the brass pull is the drag point. */
export const LINE_FOOT=16.90,LINE_RISE=5.55;
export function createCourseLine(quality:Quality){
 const high=quality==='high',sides=high?10:6;
 const root=new Group(),grip=new Object3D();
 root.name='course_line';grip.name='course_line_grip';
 root.add(grip);
 const stands:BufferGeometry[]=[],shoes:BufferGeometry[]=[],cord:BufferGeometry[]=[];
 for(const x of [-span,span]){
  // The two stone courses present different faces at -1.17 and -1.14.
  // Turn a short iron knee out from each, then tie the upright back to
  // the exposed side of stage_fly_grid at y=19.30, z=-1.64.
  stands.push(
   makeBox(.166,.128,.034,x,16.64,-1.186,iron),
   makeBox(.153,.246,.034,x,16.433,-1.156,iron),
   makeBox(.113,.058,.604,x,16.657,-1.488,iron),
   makeStrut(x,16.356,-1.168,x,16.643,-1.728,.056,.048,iron),
   makeBox(.113,.062,.11,x,16.715,postZ,0x755238),
   makeBox(.072,5.90,.07,x,19.695,postZ,oak),
   makeBox(.105,.107,.058,x,19.3,-1.668,iron),
   makeBox(.091,.033,.09,x,22.654,postZ,iron)
  );
  for(const s of [-1,1]){
   stands.push(makeBox(.011,.087,.084,x+s*.0405,19.3,-1.714,iron));
   for(const [y,z] of [[16.635,-1.207],[16.494,-1.177]])
    stands.push(makeCyl(.012,.014,.013,6,x+s*.061,y,z,brass,Math.PI/2));
   if(high)stands.push(makeBox(.004,5.79,.005,x+s*.029,19.713,-1.764,0x70432b))
  }
  // Narrow T guide on the front. The shoe's two returns clear both
  // the timber and the tie behind it at every height.
  stands.push(makeBox(.022,5.80,.013,x,19.712,-1.7705,iron),
   makeBox(.044,5.80,.011,x,19.712,-1.7815,0x9a7950));
  for(const y of [16.819,22.62])
   stands.push(makeBox(.073,.028,.046,x,y,-1.786,brass));
  shoes.push(makeBox(.081,.11,.017,x,.09,-1.797,brass));
  for(const s of [-1,1]){
   shoes.push(makeBox(.010,.087,.024,x+s*.029,.09,-1.7815,iron),
    makeBox(.013,.087,.006,x+s*.0195,.09,-1.772,iron),
    makeCyl(.007,.008,.007,6,x,.09+s*.037,-1.808,iron,Math.PI/2))
  }
  const eye=new TorusGeometry(.017,.006,high?6:4,high?14:10);
  eye.rotateY(Math.PI/2);eye.translate(x,.09,cordZ);
  shoes.push(colorizeGeo(eye,0xc18d50));
  // Stopper knots and a short whipping on each side of the folded linen.
  const sign=Math.sign(x);
  for(let i=0;i<3;i++)cord.push(makeCyl(.014,.014,.008,sides,x+sign*(.015+i*.007),
   .09,cordZ,i===1?0xac7036:wax,0,0,Math.PI/2));
  cord.push(makeCyl(.010,.010,.028,sides,sign*.10,.073,cordZ,0xaa5b23,0,0,Math.PI/2))
 }
 const spanEnd=span+.032;
 const curve=new QuadraticBezierCurve3(new Vector3(-spanEnd,.09,cordZ),
  new Vector3(0,.056,cordZ),new Vector3(spanEnd,.09,cordZ));
 cord.push(colorizeGeo(new TubeGeometry(curve,high?24:12,.0075,sides),wax));
 const ring=new TorusGeometry(.052,.0095,high?8:5,high?28:18);
 ring.translate(0,0,gripZ);shoes.push(colorizeGeo(ring,0xffcf70));
 const tab=[linen(high),makeCyl(.013,.013,.031,sides,0,.052,gripZ,0xffc765,0,0,Math.PI/2),
  makeStrut(0,.076,-1.836,0,.052,-1.857,.031,.005,0xf0b34a)];
 function batch(name:string,parts:BufferGeometry[],parent:Object3D,roughness:number,metalness:number,emissive=0){
  const geo=mergeColored(parts);
  if(parent===grip)geo.translate(0,0,-gripZ);
  const mesh=new Mesh(geo,new MeshStandardMaterial({vertexColors:true,roughness,metalness,emissive}));
  mesh.name='course_line_'+name;
  parent.add(mesh);
  return mesh
 }
 const meshes=[
  batch('guides',stands,root,.79,.09),
  batch('slides_and_pull',shoes,grip,.42,.36),
  batch('waxed_cord',cord,grip,.74,.02,0x56310e),
  batch('linen',tab,grip,.88,0,0x400a01)
 ];
 root.traverse(o=>{o.userData.evidence='invented'});
 let disposed=false;
 function apply(p:number){
  if(!disposed)grip.position.set(0,LINE_FOOT+LINE_RISE*(p>=1?1:p>0?p:0),gripZ)
 }
 function dispose(){
  if(disposed)return;
  disposed=true;root.removeFromParent();root.visible=false;
  for(const mesh of meshes){mesh.geometry.dispose();mesh.material.dispose()}
  grip.clear();root.clear()
 }
 apply(0);
 return {root,grip,apply,dispose}
}
