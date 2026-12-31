import {CatmullRomCurve3,DoubleSide,Sphere,Mesh,MeshStandardMaterial,Vector3 as V} from 'three';
import {Sculpt,tau,cos,sin,type Point} from '../theatre/vignetteSculpt';
import {half,press} from './card';

type Knot=[number,number,number,number,number];
const bell=(t:number)=>Math.exp(-t*t);
const unit=(x:number)=>Math.min(1,Math.max(0,x));
const skinTone=0xd99570;

export function grip(high:boolean){
 const skin=new Sculpt(high),nails=new Sculpt(high),cloth=new Sculpt(high);
 const spans:Record<string,number[]>={};
 // Cross sections in mm. The nail plate and the cuticle sample the
 // same curved dorsal surface as the finger beneath them.
 function form(name:string,rows:Knot[],out:Point,steps:number,n:number,hex:number,digit=false,clothPart=false){
  const s=clothPart?cloth:skin,first=s.count;
  const curve=new CatmullRomCurve3(rows.map(([x,y,z])=>new V(x,y,z)));
  const axis=new V(),normal=new V(),across=new V(),centre=new V();
  const side=name==='thumb'?1:name==='index'?-1:0;
  function section(t:number){
   curve.getPoint(t,centre);curve.getTangent(t,axis);
   // Follow the bend of each curled finger. A fixed dorsal vector
   // flips through the finger when the tangent turns towards the nail.
   normal.set(...out);
   if(digit&&!side)normal.crossVectors(axis,normal);across.crossVectors(axis,normal).normalize();normal.crossVectors(across,axis)
  }
  let last=-1;
  function sample(t:number,a:number,relief=0):[number,number,number,number]{
   if(t!==last){section(t);last=t}
   const j=t*(rows.length-1),i=Math.min(rows.length-2,Math.floor(j)),f=j-i;
   const cap=digit&&i===rows.length-2?Math.sqrt(1-f*f):1-f;
   const w=rows[i][3]*cap+rows[i+1][3]*f,d=rows[i][4]*cap+rows[i+1][4]*f;
   const c=cos(a),b=sin(a),dorsal=Math.max(0,c);
   const crease=name==='thumb'?.83*bell((t-.577+.018*b)/.026):digit?bell((t-.40+.008*cos(3*a))/.018)+.66*bell((t-.657)/.021):
    name==='palm'?.59*bell((t-.31-.07*b)/.023)+.28*bell((t-.36-.065*b)/.02):0;
   const joint=name==='thumb'?bell((t-.57)/.088):digit?bell((t-.384)/.074)+.72*bell((t-.637)/.057):0;
   const pleat=clothPart?sin(9*a+3*t)+.65*sin(13*a-2*t):0;
   const tendon=name==='palm'?1.15*sin(10*a+1.1*t)*sin(Math.PI*t):0;
   const r=relief+.75*joint-.57*crease+pleat*.71+tendon;
   const x=centre.x+across.x*b*(w+r)+normal.x*c*(d+r);
   const y=centre.y+across.y*b*(w+r)+normal.y*c*(d+r);
   let z=centre.z+across.z*b*(w+r)+normal.z*c*(d+r);
   if(side)z+=side*unit((99-x)/14)*Math.max(0,half*1000-side*z);
   const pad=side?.21*bell((Math.abs(z)-.31)/2.6):0;
   const shade=clothPart?1:1-.23*bell((t-.04)/.11)-.145*bell((x-93)/13)*bell((y+42)/18)*bell(z/12)
    -.13*bell((x-103)/15)*bell((y+67)/16)*bell((z-23)/11);
   const nailFold=digit?.11*dorsal*dorsal*bell((t-.684-.04*b*b)/.022):0;
   const lum=shade*(.75+.22*dorsal+.033*joint-.24*crease+.075*pleat+.033*tendon-pad-nailFold)*(digit&&name!=='thumb'?.84+.16*unit(t*4):1);
   return [x*.001,y*.001,z*.001,lum]
  }
  s.grid(side?16:n,steps,hex,(u,v)=>sample(v,u*tau),true);
  if(!clothPart)spans[name]=[first,s.count];
  if(digit){
   const thumb=name==='thumb';
   nails.grid(high?12:8,high?10:6,0xe7ab90,(u,v)=>{
    const q=2*u-1;
    const t=(thumb?.667:.696)+.231*v+.034*q*q*(1-2*v);
    const a=q*(thumb?.78:.69)*(.84+.16*sin(Math.PI*v));
    const [x,y,z]=sample(t,a,-.07+.76*Math.min(1,8*v,8*(1-v),5*(1-Math.abs(q)))+.11*sin(Math.PI*v));
    return [x,y,z,.91+.08*(1-q*q)+.17*unit((v-.83)*9)-.11*bell((v-.08)/.1)]
   })
  }
 }
 const N=high?16:12,L=high?30:20;
 form('palm',[[157,-111,66,27,21],[146,-99,52,29,22],[132,-84,35,33,24],
  [121,-70,20,38,24],[115,-59,7,40,21],[109,-50,-3,37,18],
  [106,-45,-9,32,15],[104,-42,-12,25,10],[102,-40,-14,2,1]],
  [-.44,.27,1],high?22:17,high?32:24,skinTone);
 form('thenar',[[141,-89,39,11,10],[127,-74,24,22,18],[115,-61,19,22,17],
  [105,-52,14,16,14],[98,-46,13,7,6]],[-.25,.2,1],14,N,skinTone);
 form('thumb',[[124,-68,19,14,12],[113,-57,19,17,15],[102,-48,18,15.8,14],[90,-40,15.5,13,12],
  [81,-33,12,11.8,10.6],[74,-28,10.1,11.6,10.4],[67,-24.8,9.2,11,10.3],
  [61,-22.4,9.1,9.4,8.8],[53,-20,8.9,.16,.16]],[-.03,.072,1],L,N,skinTone,true);
 form('index',[[125,-32,-7,11,11],[117,-25,-12,11.3,11],[106,-20,-16,10,10],
  [94,-18,-17,10,9.8],[83,-19,-14,9,9],[75,-21,-10.4,9,9],
  [67,-23,-8.1,9.2,9],[62,-24,-8.1,8.1,7.8],[55,-24,-8,.16,.16]],
  [0,0,-1],L,N,skinTone,true);
 // The middle finger follows the lower edge. Each shorter finger
 // closes a little further into the palm, with its own bending plane.
 form('middle',[[114,-44,-10,10,10],[103,-39,-17,10,9.8],[89,-38,-21,9.7,9.3],
  [76,-40,-23,9.4,9.4],[65,-43,-21,8.9,8.6],[56,-47,-17,8.6,8.3],
  [50,-50,-11,8.5,8],[48,-52,-5,7.3,7],[49,-54,1.3,.2,.2]],[-.21,1,.12],L,N,skinTone,true);
 form('ring',[[107,-58,1,10.3,9.5],[95,-57,-7,10,9.4],[82,-58,-11,9.2,8.9],
  [72,-61,-11,9.1,9],[64,-65,-7,8.4,8.2],[60,-68,0,8.2,7.7],
  [59,-69,7,7.8,7.5],[61,-69,13,6.9,6.6],[65,-69,18.5,.2,.2]],[-.26,1,.05],L,N,skinTone,true);
 form('little',[[109,-75,13,8.8,8.6],[96,-74,6,8.6,8.3],[88,-76,2,8.1,7.8],
  [81,-79,2,8,7.6],[76,-82,6,7.6,7.3],[74,-85,12,7.1,6.8],
  [75,-86,18,6.9,6.6],[78,-86,22,6,5.9],[83,-85,25,.15,.15]],[-.28,1,.03],L,N,skinTone,true);

 const wrist=new V(146,-99,52),dir=new V(94,-121,128).normalize();
 function band(name:string,profile:number[][],color:number){
  const path:Knot[]=profile.map(([t,w,d])=>{
   const p=wrist.clone().addScaledVector(dir,t);
   return [p.x,p.y,p.z,w,d]
  });
  form(name,path,[0,0,1],profile.length-1,high?38:26,color,false,true)
 }
 band('linen',[[0,24,18],[1,34,27],[3,35,28],[6,34,27],[10,35,29],[18,36,30],[26,36,30],[41,37,30]],0xefe5d0);
 band('piping',[[5,34,28],[6,35,28.4],[7,34,28]],0xbba985);
 band('coat',[[24,35,29],[25,41,37],[28,43,39],[31,42,38],[36,41,37],[54,43,38],
  [68,45,39],[78,48,41],[88,45,39],[94,43,38],[107,49,43],[128,50,43],[161,52,45],[200,55,46]],0x192943);
 band('braid',[[46,42,38],[48,43.5,39],[50,43,38]],0x384761);
 const parts=[skin,nails,cloth].map((s,i)=>{
  const mesh=new Mesh(s.finish(),new MeshStandardMaterial({vertexColors:true,side:DoubleSide,roughness:[.71,.41,.92][i]}));
  mesh.name=['hand','nails','sleeve'][i];return mesh
 });
 parts[0].userData.ranges=spans;
 // The palm and the roots of the fingers should share a soft normal
 // field in close sidelight. Preserve the pinch and the nail bed.
 const hand=parts[0].geometry.attributes;
 const normal=hand.normal,color=hand.color,p=hand.position;
 const n0=normal.array.slice(),rgb=color.array.slice();
 const adjacent=new V(),dir0=new V(),sum=new V(),tone=new V(),tint=new V();
 const end=spans.little[1];
 // Bin by X once to exclude the fingertips from the neighbourhood search.
 const bin=new Map<number,number[]>();
 for(let i=0;i<end;i++){
  const x=p.getX(i);
  if(x<.058)continue;
  const k=Math.floor(x/.021);
  for(let j=k-1;j<=k+1;j++){
   if(!bin.has(j))bin.set(j,[]);
   bin.get(j)!.push(i)
  }
 }
 for(let i=0;i<end;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  if(x<.079||y<-.11)continue;
  const strength=.99*unit((x-.079)/.017)*unit((y+.11)/.025);
  dir0.fromArray(n0,3*i);tone.fromArray(rgb,3*i);sum.setScalar(0);tint.setScalar(0);
  let total=0;
  for(const j of bin.get(Math.floor(x/.021))!){
   const dx=x-p.getX(j);
   if(Math.abs(dx)>.021)continue;
   const dy=y-p.getY(j),dz=z-p.getZ(j);
   const weight=1-(dx*dx+dy*dy+dz*dz)/.000441;
   if(weight<=0)continue;
   adjacent.fromArray(n0,3*j);
   const w=weight*weight*unit((dir0.dot(adjacent)+.58)*2);
   sum.addScaledVector(adjacent,w);
   tint.addScaledVector(adjacent.fromArray(rgb,3*j),w);total+=w
  }
  if(total>0){
   dir0.lerp(sum.normalize(),strength).normalize();
   normal.setXYZ(i,dir0.x,dir0.y,dir0.z);
   tone.lerp(tint.multiplyScalar(1/total),strength);
   color.setXYZ(i,tone.x,tone.y,tone.z)
  }
 }
 // Small compression towards the leaf. All vertices on the contact
 // planes stay on them. The same map carries the nail bed.
 const deform=parts.slice(0,2).map(m=>{
  const pos=m.geometry.attributes.position;
  const z=new Float32Array(pos.count),dz=z.slice();
  for(let i=0;i<pos.count;i++){
   const t=unit((.098-pos.getX(i))/.021)*unit((pos.getY(i)+.053)/.014);
   z[i]=pos.getZ(i);
   dz[i]=-.026*t*(z[i]-Math.sign(z[i])*half)
  }
  if(m===parts[1]){
   // The outermost nail plates are diagonally opposed. Centre the
   // culling sphere on their approximate diameter, then enclose every
   // vertex at both pressure stops (the paths between them are linear).
   const point=new V(),centre=new V().fromBufferAttribute(pos,0);
   function farthest(from:V){
    let best=-1,index=0;
    for(let j=0;j<pos.count;j++){
     const d=point.fromBufferAttribute(pos,j).distanceToSquared(from);
     if(d>best){best=d;index=j}
    }
    return new V().fromBufferAttribute(pos,index)
   }
   const end=farthest(centre);
   centre.lerpVectors(end,farthest(end),.5);
   const sphere=new Sphere(centre,0);
   for(let j=0;j<pos.count;j++){
    point.fromBufferAttribute(pos,j);
    sphere.radius=Math.max(sphere.radius,point.distanceTo(centre));
    point.z=Math.fround(z[j]+dz[j]);
    sphere.radius=Math.max(sphere.radius,point.distanceTo(centre))
   }
   m.geometry.boundingSphere=sphere
  }
  return (p:number)=>{
   for(let j=0;j<pos.count;j++)pos.setZ(j,z[j]+dz[j]*p);
   pos.needsUpdate=true
  }
 });
 function squeeze(p:number){
  for(let i=0;i<3;i++)parts[i].position.z=-press*p;
  deform[0](p);deform[1](p)
 }
 return {parts,squeeze,dispose(){for(const m of parts){m.geometry.dispose();m.material.dispose()}}}
}