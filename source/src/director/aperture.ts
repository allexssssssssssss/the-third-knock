import * as T from 'three';

/** Stamp real, retained fragments along an oblique direction into one
 * reusable aperture. This is the silhouette of the finished break only.
 * The comparison gates it separately after each ceiling has settled. */
const n=224;
const horizon=16.4;
const u=(x:number,y:number)=>(.5+(x-.445*(horizon-y))/20)*n-.5;
const v=(z:number,y:number)=>(.5+(z-10.3+.22*(horizon-y))/23)*n-.5;
export function aperture(skin:T.BufferGeometry,timbers:T.InstancedMesh,rafters:T.Mesh){
 const field=new Uint8Array(n*n);
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const x=((i+.5)/n-.5)*20/8.44,z=((j+.5)/n-.5)*23/9.96;
  if(x*x+z*z<=1)field[j*n+i]=255
 }
 const tri=(a:T.Vector3,b:T.Vector3,c:T.Vector3)=>{
  if(Math.max(a.y,b.y,c.y)<11.3)return;
  const ax=u(a.x,a.y),ay=v(a.z,a.y),bx=u(b.x,b.y),by=v(b.z,b.y),cx=u(c.x,c.y),cy=v(c.z,c.y);
  const x1=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x2=Math.min(n-1,Math.floor(Math.max(ax,bx,cx)));
  const y1=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y2=Math.min(n-1,Math.floor(Math.max(ay,by,cy)));
  for(let j=y1;j<=y2;j++)for(let i=x1;i<=x2;i++){
   const first=(bx-ax)*(j-ay)-(by-ay)*(i-ax),second=(cx-bx)*(j-by)-(cy-by)*(i-bx);
   const third=(ax-cx)*(j-cy)-(ay-cy)*(i-cx);
   if(first>=0&&second>=0&&third>=0||first<=0&&second<=0&&third<=0)field[j*n+i]=0
  }
 };
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),m=new T.Matrix4();
 const draw=(g:T.BufferGeometry,mat?:T.Matrix4)=>{
  const p=g.getAttribute('position'),k=g.getIndex(),end=k?k.count:p.count;
  for(let i=0;i<end;i+=3){
   a.fromBufferAttribute(p,k?k.getX(i):i);b.fromBufferAttribute(p,k?k.getX(i+1):i+1);c.fromBufferAttribute(p,k?k.getX(i+2):i+2);
   if(mat){a.applyMatrix4(mat);b.applyMatrix4(mat);c.applyMatrix4(mat)}
   tri(a,b,c)
  }
 };
 draw(skin);draw(rafters.geometry);
 for(let i=0;i<timbers.count;i++){
  timbers.getMatrixAt(i,m);if(m.elements[13]<10)continue;draw(timbers.geometry,m)
 }
 const tex=new T.DataTexture(field,n,n,T.RedFormat);
 tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
 return tex
}

export const skyRay=`
 uniform sampler2D openingMap;
 uniform vec2 skyBreach;
 float transom(vec3 p){
  float height=16.4-p.y;
  vec2 at=.5+((p.xz-vec2(0.,10.3))+vec2(-.445,.22)*height)/vec2(20.,23.);
  if(any(lessThan(at,vec2(0.)))||any(greaterThan(at,vec2(1.))))return 0.;
  // Diffusion increases as the beam travels away from the opening.
  return textureLod(openingMap,at,clamp(.23+.131*height,0.,2.58)).r;
 }
`;
