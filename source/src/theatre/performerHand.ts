import {BufferAttribute,BufferGeometry,DynamicDrawUsage,Group,Matrix4,Mesh,Object3D,Quaternion,Vector3,type MeshStandardMaterial} from 'three';
import {Carpus} from './performerWrist';
import type {Grip} from '../contracts/actor';
import type {Quality} from '../contracts';
import {clamp,ease,lerp} from '../director/math';

const tau=2*Math.PI;
const bell=(x:number,r:number)=>Math.exp(-x*x/(r*r));
const tangent=new Vector3(),lateral=new Vector3(),out=new Vector3(),centre=new Vector3();
const v0=new Vector3(),v1=new Vector3(),basis=new Matrix4();
const up=new Vector3(0,1,0);
// The compressible pad at a contact sinks a fraction of a millimetre
// into the pile. It cannot continue through the walnut shaft.
type SkinPositions=ReturnType<BufferGeometry['getAttribute']>;
function compress(p:SkinPositions,i:number){
 const y=p.getY(i)-.077,z=p.getZ(i)+.032,d2=y*y+z*z;
 if(d2<.01775**2&&d2>1e-10){
  const k=.01775/Math.sqrt(d2);
  p.setY(i,.077+y*k);p.setZ(i,-.032+z*k)
 }
}

function layOnCase(p:SkinPositions,i:number){
 const v=p.getZ(i)+.032;
 if(Math.abs(v)>.00455)return;
 const x=p.getX(i)+.006,y=p.getY(i)-.089;
 const n=.5*x+.8660254*y,u=.5*y-.8660254*x;
 const dx=.0366-Math.abs(n),dz=.00455-Math.abs(v);
 if(dx<0||Math.abs(u)>.074)return;
 if(dz<=dx)p.setZ(i,-.032+Math.sign(v)*.00455);
 else {
  const k=Math.sign(n)*dx;
  p.setX(i,p.getX(i)+.5*k);p.setY(i,p.getY(i)+.8660254*k)
 }
}

/** Continuous indexed sections. Sharing the seam avoids a split in the
 * light running along the skin when the finger bends across the shaft. */
function grid(rows:number,cols:number,loop=true,extra=0){
 const g=new BufferGeometry(),n=rows*cols+extra,index:number[]=[];
 const uv=new BufferAttribute(new Float32Array(2*n),2);
 const rgb=new BufferAttribute(new Float32Array(3*n).fill(1),3);
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const a=j*cols+i,b=j*cols+(i+1)%cols;
  uv.setXY(a,i/(loop?cols:cols-1),j/(rows-1));
  if(j<rows-1&&(loop||i<cols-1))index.push(a,a+cols,b,b,a+cols,b+cols)
 }
 g.setIndex(index);
 g.setAttribute('position',new BufferAttribute(new Float32Array(n*3),3).setUsage(DynamicDrawUsage));
 g.setAttribute('color',rgb);g.setAttribute('uv',uv);
 return g
}

const specs=[
 // MCP position, centre distances (last one reaches the pad), half widths
 {name:'index', base:[-.029,.087,.002],length:[.041,.025,.022],r:[.0106,.0091,.0079,.0073]},
 {name:'middle',base:[-.0085,.092,.003],length:[.044,.028,.023],r:[.011,.0094,.008,.0076]},
 {name:'ring',base:[.012,.088,.002],length:[.041,.026,.021],r:[.0101,.0089,.0076,.0072]},
 {name:'little',base:[.0305,.079,-.001],length:[.034,.020,.0195],r:[.0092,.0076,.0067,.0064]},
 {name:'thumb',base:[-.023,.018,-.003],length:[.041,.034,.028],r:[.0165,.013,.0106,.0095]}
] as const;

// Over the extensor tendons the skin is thinner, with a cooler halftone.
// The thenar and hypothenar pads bulge on the palmar side of this same skin.
const palmProfile=[
 [-.013,.0305,.0210,.0215,0],[-.006,.029,.020,.020,0],[.002,.0294,.0178,.0205,0],
 [.019,.034,.0168,.0215,-.002],[.036,.0405,.0158,.0218,-.0025],
 [.055,.042,.0156,.018,-.001]
];
export class Palm {
 readonly mesh:Mesh;
 private readonly start:Float32Array;
 private readonly join=new Quaternion();
 private readonly carpus=new Carpus();
 private readonly baseCount:number;
 private readonly cols:number;
 private readonly crown:number[]=[];
 private readonly last:number;
 private readonly bridges:number;
 private readonly opening:number[]=[];
 private readonly hidden:number[]=[];
 private readonly thumbFirst:number;
 constructor(q:Quality,material:MeshStandardMaterial){
  const steps=q==='high'?4:3,cols=this.cols=q==='high'?64:40;
  const rings=(palmProfile.length-1)*steps+1;
  this.bridges=q==='high'?6:4;
  const g=grid(rings+1,cols,true,(1+this.bridges)*cols-3+steps*cols/4);
  const pos=g.getAttribute('position'),colors=g.getAttribute('color');
  for(let j=0;j<rings;j++){
   const k=Math.min(palmProfile.length-2,Math.floor(j/steps)),t=j/steps-k;
   const [y,rx,dorsal,palmar,ox]=palmProfile[k].map((a,i)=>lerp(a,palmProfile[k+1][i],t));
   for(let i=0;i<cols;i++){
    const a=tau*i/cols,c=Math.cos(a),s=Math.sin(a);
    const broad=ease(.022,.055,y);
    const u=lerp(c,2/Math.PI*Math.asin(c),.80*broad);
    const sv=Math.sign(s)*Math.pow(Math.max(0,1-u*u),.5-.19*broad);
    let x=rx*u+ox,z=(s>0?dorsal:palmar)*sv;
    const hand=ease(-.013,.026,y);
    const thenar=bell(x+.021,.017)*bell(y-.033,.025);
    const heel=bell(x-.021,.016)*bell(y-.035,.03);
    let knuckles=0,tendon=0;
    for(let digit=0;digit<4;digit++){
     const [bx,by]=specs[digit].base;
     knuckles+=bell(x-bx,.0077)*bell(y-by,.011);
     tendon+=bell(x-bx*(.44+.55*clamp(y/.084)),.0032)*bell(y-.053,.042)
    }
    const vein=bell(x-.006-.004*Math.sin(y*76)-y*.046,.002)*bell(y-.029,.035);
    if(s>=0){
     z+=s*hand*(.0022+.0042*knuckles+.00155*tendon+.00065*vein);
    }else{
     z+=s*hand*(.011*thenar+.007*heel-.003*bell(x,.016)*bell(y-.039,.021));
     x-=.003*thenar*hand
    }
    z-=hand*x*x*1.09;
    const back=Math.max(0,s),inner=Math.max(0,-s);
    const shade=.79+.18*back+knuckles*.24+.12*tendon-.12*vein+.12*inner-.14*ease(.086,.10,y);
    const warmth=.19*knuckles+.11*(thenar+heel);
    const n=j*cols+i;
    pos.setXYZ(n,x,y,z);
    colors.setXYZ(n,shade+warmth-.18*vein,shade-.22*warmth,shade+.10*tendon-.3*warmth+.09*vein)
   }
  }
  // The single cross-section splits at the three webs, with a common
  // vertex on each side of the split. From here on each loop follows
  // the corresponding digit. No flat socket or spherical joint is drawn.
  // The thumb grows out of the thenar pad. Cut its oval opening through
  // the side of the hand and stitch the opposing digit to that boundary.
  const left=cols/2,right=left+cols/8-steps,low=3*steps,high=4*steps;
  const index=Array.from(g.getIndex()!.array).filter((_,i)=>{
   const cell=Math.floor(i/6),j=Math.floor(cell/cols),k=cell%cols;
   return j<low||j>=high||k<left||k>=right
  });
  const mid=low+Math.floor(steps/2);
  for(let j=mid;j<high;j++)this.opening.push(j*cols+right);
  for(let k=right;k>left;k--)this.opening.push(high*cols+k);
  for(let j=high;j>low;j--)this.opening.push(j*cols+left);
  for(let k=left;k<right;k++)this.opening.push(low*cols+k);
  for(let j=low;j<mid;j++)this.opening.push(j*cols+right);
  for(let j=low+1;j<high;j++)for(let k=left+1;k<right;k++)this.hidden.push(j*cols+k);
  const d=cols/4,half=d/2,knuckles=cols*rings;
  let next=knuckles+cols;
  for(let i=0;i<4;i++)for(let k=0;k<d;k++){
   this.crown.push(k===half&&i>0?this.crown[(i-1)*d]:next++)
  }
  const quad=(a:number,b:number,c:number,e:number)=>index.push(a,c,b,b,c,e);
  for(let i=0;i<4;i++)for(let k=0;k<d;k++){
   const a=d*i+k,b=d*i+(k+1)%d;
   // At k=half the radial surface has distinct dorsal and palmar
   // points, while the digital ring has a single side point.
   const row=k<half?(3-i)*half+k:cols-(3-i)*half-(d-k);
   const f=knuckles+row,h=knuckles+(row+1)%cols;
   quad(f,h,this.crown[a],this.crown[b]);
   let prev=this.crown[a],prevB=this.crown[b];
   for(let j=0;j<this.bridges;j++){
    const top=next+j*cols;
    quad(prev,prevB,top+a,top+b);
    prev=top+a;prevB=top+b
   }
  }
  this.last=next+(this.bridges-1)*cols;
  this.thumbFirst=next+this.bridges*cols;
  for(let i=0;i<d;i++){
   let a=this.opening[i],b=this.opening[(i+1)%d];
   for(let j=0;j<steps;j++){
    const row=this.thumbFirst+j*d;
    const e=row+i,f=row+(i+1)%d;
    quad(a,b,e,f);
    a=e;b=f
   }
  }
  g.setIndex(index);
  const knuckleStart=knuckles+cols;
  for(let i=0;i<4;i++)for(let k=0;k<d;k++){
   const [x,y,z]=specs[i].base;
   const angle=tau*k/d,s=Math.sin(angle),c=Math.cos(angle);
   const n=this.crown[i*d+k],side=k===0||k===half;
   const adjacent=k===0?i+1:i-1,other=side&&adjacent>=0&&adjacent<4&&specs[adjacent];
   const mx=other?(other.base[0]+x)/2:x+specs[i].r[0]*c;
   const my=other?Math.min(y,other.base[1])-.002:y-.004+.002*s;
   const mz=z+(s>0?.016:.014)*Math.sign(s)*Math.pow(Math.abs(s),.55);
   pos.setXYZ(n,mx,my,other?-.001:mz);
   const cool=.90+.1*s-.08*c*c;
   colors.setXYZ(n,cool+.12,cool,cool-.04)
  }
  for(let i=0;i<cols;i++){
   const n=knuckles+i,b=n-cols;
   const a=i<=cols/2?i:cols-i;
   const digit=Math.max(0,3-Math.floor(a/half));
   const k=a-(3-digit)*half;
   const tip=this.crown[digit*d+(i<=cols/2?k:(d-k)%d)];
   const channel=Math.sin(Math.PI*k/half),side=i===0||i===cols/2;
   const sg=i<=cols/2?1:-1;
   pos.setXYZ(n,lerp(pos.getX(b),pos.getX(tip),.6),lerp(pos.getY(b),pos.getY(tip),.5),
    side?pos.getZ(b):sg*(.013+.0026*channel)+.18*pos.getZ(b));
   colors.setXYZ(n,.86+.18*channel,.82+.12*channel,.83+.12*channel)
  }
  for(let j=knuckleStart;j<pos.count;j++){
   g.getAttribute('uv').setXY(j,(j-knuckleStart)%cols/cols,.98)
  }
  this.start=(pos.array as Float32Array).slice();
  this.baseCount=4*steps*cols;
  g.computeVertexNormals();this.mesh=new Mesh(g,material);
  this.mesh.name='performer_palm';this.mesh.frustumCulled=false
 }
 restBoundary(rest:SkinPositions){
  const p=this.start;
  for(let i=0;i<this.baseCount;i++)rest.setXYZ(i,p[i*3],p[i*3+1],p[i*3+2]);
 }

 bend(rotation:Quaternion,digits:Digit[],wrapped:boolean,forearm:BufferGeometry,trace=false,baton=false){
  // The first ring co-rotates with the forearm, the last with the hand.
  // Between them the carpus turns progressively, without a separate socket.
  const g=this.mesh.geometry,p=g.getAttribute('position');
  p.array.set(this.start);
  this.join.copy(rotation).invert();
  this.carpus.fit(rotation,forearm,p,this.start,this.baseCount,this.cols);
  const width=this.cols/4,color=g.getAttribute('color'),close=trace||baton;
  if(close){
   const n=this.crown[0];
   p.setXYZ(n,-.01905,.081,.0068);
  }
  for(let i=0;i<4;i++){
   const digit=digits[i].mesh.geometry,pos=digit.getAttribute('position');
   const rgb=digit.getAttribute('color');
   const [x,y,z]=specs[i].base;
   for(let k=0;k<width;k++){
    const n=i*width+k,a=this.crown[n];
    const angle=tau*k/width,s=Math.sin(angle),c=Math.cos(angle);
    const dome=s>0?.0162:.0116;
    let cx=x+c*specs[i].r[0]*1.018;
    let cy=y+.003+.007*s;
    let cz=z+dome*Math.sign(s)*Math.pow(Math.abs(s),.77);
    // An extended index has no projecting fist. Let its extensor run
    // over a low metacarpal head and leave parallel to the first phalanx.
    // Keep the web shared with the middle finger and both terminal rings.
    if(trace&&i===0&&s>1e-6){
     const swell=Math.pow(s,.69);
     p.setZ(a,p.getZ(a)-.0047*swell);
     cy=lerp(p.getY(a),pos.getY(k),.53);
     cz=lerp(p.getZ(a),pos.getZ(k),.90)+.00034*s;
    }
    if(close){
     // Let the two folded webs part rather than growing both tubes
     // through one another. Leave their common vertex joined.
     if(i<=1&&a!==this.crown[0]){
      const side=i===0?-1:1;
      p.setX(a,-.01905+side*Math.max(.0009,(p.getX(a)+.01905)*side));
     }
     if(i<=1)cx=i===0?Math.min(cx,-.01968):Math.max(cx,-.01842);
     if((i!==0||baton)&&s<-.0001){
      const u=Math.pow(-s,.78);
      p.setY(a,lerp(p.getY(a),p.getY(a)-.011,u));
      p.setZ(a,lerp(p.getZ(a),-.0054,u));
      cy=lerp(p.getY(a),pos.getY(k),.65);
      cz=lerp(p.getZ(a),pos.getZ(k),.25)+.0012*u;
     }
    }
    for(let j=0;j<this.bridges;j++){
     const at=this.last+n-this.cols*j;
     const t=1-j/this.bridges,h=(1-t)**2,m=2*t*(1-t),q=t*t;
     p.setXYZ(at,h*p.getX(a)+m*cx+q*pos.getX(k),
      h*p.getY(a)+m*cy+q*pos.getY(k),h*p.getZ(a)+m*cz+q*pos.getZ(k));
     color.setXYZ(at,h*color.getX(a)+m*(1+.21*s)+q*rgb.getX(k),
      h*color.getY(a)+m*(.83+.15*s)+q*rgb.getY(k),h*color.getZ(a)+m*(.79+.13*s)+q*rgb.getZ(k))
    }
   }
  }
  const thumb=digits[4].mesh.geometry.getAttribute('position');
  const steps=(p.count-this.thumbFirst)/width;
  for(let k=0;k<width;k++){
   const a=this.opening[k],theta=tau*k/width;
   for(let j=1;j<=steps;j++){
    const t=j/steps,w=t*(1-t),at=this.thumbFirst+(j-1)*width+k;
    const shade=lerp(color.getX(a),.91+.07*Math.sin(theta),t);
    p.setXYZ(at,lerp(p.getX(a),thumb.getX(k),t)-(close?.004:.015)*w,
     lerp(p.getY(a),thumb.getY(k),t)+(close?.005:.012)*w*Math.sin(theta),
     lerp(p.getZ(a),thumb.getZ(k),t)-(close?.007:.012)*w*Math.cos(theta));
    color.setXYZ(at,shade,shade-.05*t,shade-.075*t)
   }
  }
  if(wrapped)for(let i=this.baseCount;i<p.count;i++)compress(p,i);
  p.needsUpdate=true;g.computeVertexNormals();
  if(g.boundingBox)g.computeBoundingBox();
  const normal=g.getAttribute('normal');
  for(const n of this.hidden)normal.setXYZ(n,-1,0,0);
  // Both normals were regenerated for this exact pose. Blend their one-sided slopes.
  const armNormal=forearm.getAttribute('normal'),armColor=forearm.getAttribute('color');
  const last=armNormal.count-this.cols;
  for(let i=0;i<this.cols;i++){
   v0.fromBufferAttribute(normal,i).applyQuaternion(rotation)
    .add(v1.fromBufferAttribute(armNormal,last+i)).normalize();
   armNormal.setXYZ(last+i,v0.x,v0.y,v0.z);
   v0.applyQuaternion(this.join);normal.setXYZ(i,v0.x,v0.y,v0.z);
   color.setXYZ(i,armColor.getX(last+i),armColor.getY(last+i),armColor.getZ(last+i))
  }
  armNormal.needsUpdate=true;
  for(let i=0;i<5;i++){
   const dn=digits[i].mesh.geometry.getAttribute('normal');
   for(let k=0;k<width;k++){
    const a=i===4?p.count-width+k:this.last+i*width+k;
    v0.fromBufferAttribute(normal,a).add(v1.fromBufferAttribute(dn,k)).normalize();
    normal.setXYZ(a,v0.x,v0.y,v0.z);dn.setXYZ(k,v0.x,v0.y,v0.z)
   }
  }
 }
}

export function forearm(q:Quality){
 const cols=q==='high'?64:40;
 // Bias tessellation toward the bones of the wrist. The last section
 // must have exactly the same rest coordinates as the hand opening.
 const levels=[-.242,-.195,-.164,-.141,-.122,-.109,-.095,-.081,-.070,-.060,-.051,
  -.044,-.038,-.034,-.031,-.028,-.025,-.022,-.019,-.016,-.013];
 const g=grid(levels.length,cols);
 const p=g.getAttribute('position'),color=g.getAttribute('color');
 for(let j=0;j<levels.length;j++){
  const y=levels[j],t=(-.013-y)/.229;
  const fade=ease(.013,.030,-y);
  const mass=bell(y+.147,.071)*fade;
  for(let i=0;i<cols;i++){
   const a=tau*i/cols,s=Math.sin(a),co=Math.cos(a),k=j*cols+i;
   const rx=.0305+.0108*t+.0019*mass;
   const rz=(s>0?.021:.0215)+.0142*t+.0022*mass;
   const x=co*rx+.0027*t;
   const ulna=bell(x-.026,.006)*bell(y+.028,.012);
   const radius=bell(x+.025,.007)*bell(y+.035,.018);
   const back=Math.max(0,s),inside=Math.max(0,-s);
   const tendon=bell(x+.009-y*.06,.0034)+.56*bell(x-.006+y*.046,.0032);
   const muscle=tendon*bell(y+.052,.042);
   const vein=bell(x-.005-.003*Math.sin(y*61),.0018)*bell(y+.042,.063);
   const crease=bell(y+.023+.0018*Math.sin(x*125),.0018);
   const relief=fade*(.0018*ulna+.0013*radius+
    (.00095*back+.00112*inside)*muscle+.00044*back*vein-.00056*inside*crease);
   const shade=.79+.18*back+.12*inside+fade*(.045*muscle-.12*inside*crease+.048*ulna);
   p.setXYZ(k,x+co*relief,y,s*(rz+relief));
   color.setXYZ(k,shade-.105*vein*fade,shade-.036*vein*fade,shade+.034*vein*fade);
  }
 }
 g.setAttribute('actorRest',p.clone());
 g.computeVertexNormals();
 return g
}

const longRings=[-.27,-.14,0,.13,.28,.52,.74,.87,.94,.98,1,1.052,1.11,1.24,1.45,1.68,1.86,1.95,2,2.078,2.16,2.31,2.51,2.69,2.78,2.86,2.92,2.965,2.993,3];
const shortRings=[-.27,0,.29,.64,.86,.96,1.05,1.2,1.52,1.84,1.96,2.09,2.37,2.68,2.86,2.95,2.995,3];
const bendOrdinary=[
 [1.06,1.04,.73],[1.48,1.17,.76],[1.50,1.20,.77],[1.46,1.16,.77]
] as const;
// Joints around the long edge of the phone. First coordinates are
// distances from the centre of the case along the short and long axes.
const phoneJoints=[
 [[.021,.039,-.010],[.046,.043,-.022],[.042,.045,-.043]],
 [[.030,.019,-.010],[.047,.021,-.030],[.036,.024,-.049]],
 [[.037,-.002,-.011],[.046,-.002,-.032],[.034,.001,-.049]],
 [[.038,-.024,-.010],[.045,-.024,-.031],[.036,-.022,-.047]]
] as const;

/** A digit has three controlled segments, one skin and a nail bed. Joint
 * creases live on the moving skin. Pitch changes never reveal cylinder caps. */
export class Digit {
 readonly mesh:Mesh;
 readonly nail:Mesh;
 readonly base=new Object3D();
 readonly tip=new Object3D();
 private readonly pip=new Object3D();
 private readonly dip=new Object3D();
 private readonly p=[new Vector3(),new Vector3(),new Vector3(),new Vector3()];
 private readonly spec;
 private readonly thumb:boolean;
 private readonly rings:number[];
 private readonly cols:number;
 private readonly nailRows:number;
 private readonly nailCols:number;
 private readonly thumbOut=new Vector3();
 private readonly curl=new Float64Array(3);
 constructor(private readonly index:number,q:Quality,parent:Group,skin:MeshStandardMaterial,nail:MeshStandardMaterial){
  this.spec=specs[index];
  this.thumb=index===4;
  const high=q==='high',name=this.spec.name;
  const rings=high?longRings:shortRings;
  this.rings=this.thumb?rings.filter(t=>t>.84):[.14,...rings.filter(t=>t>=.23)];
  this.cols=high?16:10;
  this.nailRows=high?9:6;this.nailCols=high?10:6;
  const g=grid(this.rings.length,this.cols);
  const color=g.getAttribute('color');
  for(let j=0;j<this.rings.length;j++){
   const t=this.rings[j];
   const joint=bell(t-1,.177)+bell(t-2,.15);
   const fold=bell(t-.98,.045)+bell(t-1.11,.039)+bell(t-2,.048);
   for(let k=0;k<this.cols;k++){
    const s=Math.sin(tau*k/this.cols);
    const shade=.91+.08*s-.23*fold*(1.35-.45*s)-.27*(1-ease(-.1,.21,t));
    const warm=.13*joint+.12*ease(2.44,2.9,t);
    color.setXYZ(j*this.cols+k,shade+warm,shade-.28*warm,shade-.43*warm)
   }
  }
  this.mesh=new Mesh(g,skin);this.mesh.name='finger_'+name+'_skin';
  const plate=grid(this.nailRows,this.nailCols,false);
  const nc=plate.getAttribute('color');
  for(let j=0;j<this.nailRows;j++)for(let k=0;k<this.nailCols;k++){
   const u=k/(this.nailCols-1)*2-1,v=j/(this.nailRows-1);
   const shade=.96-.19*u*u-.13*(1-ease(0,.19,v))+.11*ease(.84,.97,v);
   nc.setXYZ(j*this.nailCols+k,shade*1.05,shade,shade)
  }
  this.nail=new Mesh(plate,nail);this.nail.name='nail_'+name;
  this.nail.frustumCulled=this.mesh.frustumCulled=false;
  this.tip.name='contact_'+name+'_tip';
  this.base.name='finger_'+name+'_mcp';this.pip.name='finger_'+name+'_pip';this.dip.name='finger_'+name+'_dip';
  parent.add(this.mesh,this.nail,this.base,this.tip,this.pip,this.dip)
 }

 private finger(grip:Grip,flex:number){
  const i=this.index,point=grip==='point',pinch=grip==='cord',spread=grip==='palm';
  const wrapped=grip==='baton'||grip==='rope';
  const weight=grip==='baton'?.968+.032*flex:ease(.06,.92,flex);
  const splay=wrapped?(1-weight)*(.16-.1*i):spread?.095-.067*i:point?.064-.043*i:.047-.033*i;
  const curl=this.curl;
  if(grip==='phone'){
   for(let j=0;j<3;j++){
    const [n,u,z]=phoneJoints[i][j];
    this.p[j+1].set(-.006+.5*n-.8660254*u,.089+.8660254*n+.5*u,z)
   }
   return
  }
  if(wrapped){
   // Each centreline leaves its joint along the tangent to an enlarged
   // cylinder. The allowance comprises the shaft radius and the soft pad.
   let y=this.p[0].y-.077,z=this.p[0].z+.032;
   for(let j=0;j<3;j++){
    const radius=.0181+.90*this.spec.r[j+1];
    const d=Math.hypot(y,z);
    const alpha=Math.atan2(y,z)+Math.acos(clamp(radius/d,-1,1));
    curl[j]=lerp(.20+.29*j+.042*i,alpha,weight);
    y+=this.spec.length[j]*Math.cos(alpha);
    z-=this.spec.length[j]*Math.sin(alpha)
   }
  }else{
   let a=0;
   for(let j=0;j<3;j++){
    if(point&&i===0)a+=.034+.064*flex;
    else if(spread)a+=.078+.082*flex+.011*i;
    else if(pinch&&i===0)a+=j===2?.93:.805;
    else if(pinch)a+=.69+.098*i+.14*flex;
    else a+=bendOrdinary[i][j]*(.9+.21*flex);
    curl[j]=a
   }
  }
  for(let j=0;j<3;j++){
   const a=curl[j],len=this.spec.length[j];
   this.p[j+1].copy(this.p[j]);
   this.p[j+1].x-=Math.sin(splay)*len;
   this.p[j+1].y+=Math.cos(splay)*Math.cos(a)*len;
   this.p[j+1].z-=Math.cos(splay)*Math.sin(a)*len
  }
 }

 private oppose(grip:Grip,flex:number,indexTip:Vector3,trace:boolean){
  const [,mcp,ip,tip]=this.p;
  this.thumbOut.set(-.54,0,.84);
  if(grip==='baton'||grip==='rope'){
   const k=grip==='baton'?.96+.04*flex:ease(.16,.97,flex);
   mcp.set(-.048,.038,-.021-.009*k);
   ip.set(-.063+.022*k,.047+.0095*k,-.046-.007*k);
   tip.set(-.074+.057*k,.067-.003*k,-.066-.006*k);
   if(grip==='baton'){
    // Pad against the curled index. Preserve the proximal bearing
    // against the velvet and leave the moving hand-off independent.
    ip.y+=.0008;
    tip.z+=.00334;
    tip.y+=.00163;
   }
   this.thumbOut.set(-.73,-.36,-.69)
  }else if(grip==='cord'){
   mcp.set(-.052,.043,-.022);
   ip.set(-.051,.064,-.047);
   tip.copy(indexTip);tip.x-=.006-.002*flex;tip.z-=.002;
   this.thumbOut.set(-.78,.25,-.51)
  }else if(grip==='palm'){
   mcp.set(-.051,.047,-.009);ip.set(-.073,.067,-.013);tip.set(-.088,.089,-.017-.008*flex)
  }else if(grip==='phone'){
   mcp.set(-.051,.034,-.015);ip.set(-.057,.058,-.038);
   tip.set(-.029,.064+.011*flex,-.047);
   this.thumbOut.set(-.75,.14,-.66)
  }else if(trace){
   // Rest beside the curled middle finger. Its distal phalanx used to
   // run straight through the pad of the thumb when following the cut.
   mcp.set(-.046,.043,-.022);
   ip.set(-.050,.068,-.043);
   tip.set(-.0285,.080-.005*flex,-.055);
   this.thumbOut.set(-.76,.21,-.61)
  }else{
   mcp.set(-.045,.042,-.025);ip.set(-.039,.063,-.05);tip.set(-.018,.071,-.060);
   this.thumbOut.set(-.92,.25,-.42)
  }
 }

 // Quadratic round-over of each bony corner, interpolating the two
 // phalangeal axes over at most a few millimetres on either side.
 private section(t:number,round=false){
  const j=Math.min(2,Math.max(0,Math.floor(t))),k=Math.round(t);
  const lo=this.p[j],hi=this.p[j+1];
  tangent.subVectors(hi,lo);
  centre.copy(lo).addScaledVector(tangent,t-j);
  const w=this.thumb?.264:round?.38:.19;
  if((k===1||k===2)&&Math.abs(t-k)<w){
   const s=(t-k+w)/(2*w);
   v0.subVectors(this.p[k],this.p[k-1]);
   v1.subVectors(this.p[k+1],this.p[k]);
   centre.copy(this.p[k]).addScaledVector(v0,-w*(1-s)**2).addScaledVector(v1,w*s*s);
   tangent.lerpVectors(v0,v1,s)
  }
  tangent.normalize();
  if(this.thumb)lateral.crossVectors(tangent,v0.lerpVectors(up,this.thumbOut,ease(.86,2.2,t))).normalize();
  else lateral.set(1,0,0).addScaledVector(tangent,-tangent.x).normalize();
  out.crossVectors(lateral,tangent).normalize();
  if(t===0)this.base.quaternion.setFromRotationMatrix(basis.makeBasis(lateral,tangent,out));
  const radius=lerp(this.spec.r[j],this.spec.r[j+1],clamp(t-j));
  return radius*(1+.08*bell(t-1,.2)+.047*bell(t-2,.15)+.038*bell(t-2.65,.25))*
    (t<0?1+.91*t:t>2.71?Math.sqrt(Math.max(.00008,1-((t-2.71)/.29)**2)):1)
 }

 apply(grip:Grip,flex:number,indexTip:Vector3,gloved:boolean,trace=false){
  this.p[0].fromArray(this.spec.base);
  if(this.thumb)this.oppose(grip,flex,indexTip,trace);
  else this.finger(grip,flex);
  this.base.position.copy(this.p[0]);this.pip.position.copy(this.p[1]);this.dip.position.copy(this.p[2]);
  this.tip.position.copy(this.p[3]);
  this.section(0);
  const g=this.mesh.geometry,pos=g.getAttribute('position');
  for(let j=0;j<this.rings.length;j++){
   const close=trace||grip==='baton';
   const t=this.rings[j],r=this.section(t,close)*(gloved?1.048:1);
   const joint=bell(t-.98,.052)+bell(t-1.11,.049)+bell(t-2,.046);
   for(let k=0;k<this.cols;k++){
    const a=tau*k/this.cols,s=Math.sin(a);
    const depth=r*s*((s>0?.89:.97)-.051*joint);
    v0.copy(centre).addScaledVector(lateral,r*Math.cos(a)).addScaledVector(out,depth);
    if(close&&this.thumb&&s>0&&t<1.48){
     const root=s*(1-ease(.86,1.48,t));
     v0.x-=(trace?.0095:.006)*root;
     v0.z-=(trace?.005:.003)*root;
     v0.y-=.003*root*Math.max(0,Math.cos(a))
    }
    if(close&&!this.thumb&&this.index<2&&t<.52){
     v0.x=this.index===0?Math.min(v0.x,-.01937):Math.max(v0.x,-.01873)
    }
    pos.setXYZ(j*this.cols+k,v0.x,v0.y,v0.z)
   }
  }
  if(grip==='baton'||grip==='rope')for(let i=0;i<pos.count;i++)compress(pos,i);
  if(grip==='phone')for(let i=0;i<pos.count;i++)layOnCase(pos,i);
  pos.needsUpdate=true;g.computeVertexNormals();
  if(g.boundingBox)g.computeBoundingBox();
  this.nail.visible=!gloved;
  const nail=this.nail.geometry,nailP=nail.getAttribute('position');
  for(let j=0;j<this.nailRows;j++){
   const t=j/(this.nailRows-1);
   const r=this.section(2.31+.56*t,trace||grip==='baton');
   const w=(this.thumb?.70:.63)*(.68+.32*Math.pow(Math.sin(Math.PI*t),.42));
   for(let k=0;k<this.nailCols;k++){
    const u=(1-k*2/(this.nailCols-1))*w;
    v0.copy(centre).addScaledVector(lateral,r*u).addScaledVector(out,r*.89*Math.sqrt(1-u*u)+.00037);
    nailP.setXYZ(j*this.nailCols+k,v0.x,v0.y,v0.z)
   }
  }
  nailP.needsUpdate=true;nail.computeVertexNormals()
 }
}
