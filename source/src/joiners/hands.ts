import * as T from 'three';
import {type Kit,type Point,skin,joint,pi,sin,cos,ease} from './kit';

// [distance below the crown, radius]. Both knobs are turned to the same profile.
export const profile=[[0,.00005],[0,.019],[.004,.029],[.011,.035],[.019,.037],
  [.026,.036],[.035,.030],[.044,.022],[.052,.020]];
export const wristN=(hi:boolean)=>hi?24:16;
export function hand(k:Kit,id:string,s:number,flat:boolean){
  const c=skin(flat),b=k.batch(id,'hand'),hi=k.high;
  const pitch=flat?.31:.23;
  const wrist:Point=[0,.016+.104*sin(pitch),-.104*cos(pitch)];
  const rows=[
    [wrist[2],.029,.023,wrist[1]],[wrist[2]+.004,.02915,.02295,wrist[1]-(flat?.00162:.00117)],
    [wrist[2]+.008,.0297,.02285,wrist[1]-(flat?.00344:.00253)],[-.082,.033,.022,flat?.04013:.03512],
    [-.069,.039,.021,flat?.03335:.03198],[-.056,.042,.019,.027],
    [-.036,.044,.017,.022],[-.019,.044,.0157,.017],[-.008,.043,.015,.015],
    [.002,.042,.0138,.014],[.008,.04,.011,.014],[.013,.037,.008,.014],
    [.016,.034,.004,.014],[.017,.00008,.00008,.014]
  ];
  const bell=(a:number)=>Math.exp(-a*a);
  const tense:number[]=[];
  b.grid(wristN(hi),rows.length-1,(u,v)=>{
    const row=Math.round(v*(rows.length-1)),[z,w,d,y]=rows[row];
    const a=-2*pi*u,knuckle=bell((z+.004)/.018);
    const round=1-.43*ease(z,-.045,0);
    const oval=(t:number)=>Math.sign(t)*Math.abs(t)**round;
    // Keep the wrist ring untouched. Redistribute the dorsal samples
    // over the four knuckles instead of crowding them at the flanks.
    const back=cos(a)>0?ease(z,-.09,-.022):0;
    const across=hi?sin(a):2*Math.asin(sin(a))/pi;
    const x=w*(oval(sin(a))*(1-back)+across*back);
    const dorsal=Math.max(0,cos(a));
    const arch=back?Math.max(0,1-Math.abs(x/w)**(2/round))**(round*.5):oval(cos(a));
    // The ridges fan away from the wrist to four individual heads. A
    // shorter fifth metacarpal eases into the little finger.
    const ridge=.5-.5*cos((x+.0027*s*ease(-z,.026,.088))*306*(1+.47*ease(-z,.013,.094)));
    // Four metacarpals, with less crown at the little finger and a
    // broad pad over the root of the thumb. The contact face is untouched.
    const head=bell((z+.009+.004*s*x/.044)/.015);
    const tendon=(ridge-.38)*(.0029+.0015*knuckle)*dorsal*sin(pi*v);
    const bone=head*dorsal*(.0006+.0033*ridge)*(1-.41*s*x/.044);
    const thumb=bell((z+.038)/.024)*Math.max(0,-s*sin(a));
    const X=x-s*(flat?.0091:.007)*thumb,Y=y+d*arch+tendon+bone-.0016*thumb;
    const Z=z+.006*knuckle*ridge*sin(pi*v)-.0038*knuckle*s*x/.044;
    const relief=dorsal*head,crease=bell((z+.077)/.006)*dorsal;
    const k=b.vertex([X,Y,Z],c,flat?-u:u,v,(.848+.152*cos(a))*
      (1+.18*knuckle*ridge-.028*crease-.127*(1-ridge)*dorsal*ease(z,-.104,-.055)));
    b.rgb[3*k+1]*=1-.095*relief;
    b.rgb[3*k+2]*=1-.123*relief;
    if(!flat&&Y>.016&&row>2&&row<11&&dorsal>.18){
      tense.push(k,Y,.00172*relief*(.65+ridge)+.00068*ridge*dorsal*bell((z+.049)/.02));
    }
  },true);
  // Project the soft pads onto the convex shoulder of the turned head.
  // A small allowance accommodates the chords between successive vertices.
  const normal=new T.Vector3(),p=normal.clone(),a=p.clone(),d=p.clone(),e=p.clone();
  const planes=profile.slice(1).map(([h,u],i)=>{
    const [a,w]=profile[i],l=Math.hypot(h-a,u-w);
    return {a,w,n:(h-a)/l,m:(u-w)/l};
  });
  function gap(p:T.Vector3){
    const {x,y,z}=p;
    if(y>.002||y<-.052)return 1;
    const r=Math.hypot(x,z);
    if(r>.041)return 1;
    let best=-1,nx=0,ny=0;
    for(let j=0;j<planes.length;j++){
      if(y<-.026?j!==(y<-.044?7:y<-.035?6:5):j>=6)continue;
      const {a,w,n,m}=planes[j],g=n*(r-w)+m*(y+a);
      if(g>best){best=g;nx=n;ny=m}
    }
    normal.set(x*nx/(r||1),ny,z*nx/(r||1));
    return best;
  }
  function move(i:number,by:number){
    b.xyz[i]+=normal.x*by;b.xyz[i+1]+=normal.y*by;b.xyz[i+2]+=normal.z*by;
  }
  function fit(from:number,margin:number){
    for(let i=from;i<b.xyz.length;i+=3){
      if(flat){b.xyz[i+1]=Math.max(.00008,b.xyz[i+1]);continue}
      const g=gap(p.fromArray(b.xyz,i));
      if(g<margin)move(i,margin-g);
    }
  }
  fit(0,.00012);
  const tips:Point[]=[];
  const ranges:number[][]=[];
  function digit(nodes:Point[],r:number,thumb=false){
    const curve=new T.CatmullRomCurve3(nodes.map(p=>new T.Vector3(...p)));
    const at=(t:number):Point=>curve.getPoint(t).toArray();
    const begin=b.xyz.length;
    const seg=hi?24:12,ring=hi?14:8;
    const number=ranges.length;
    // Keep a broader proximal phalanx, taper the shaft before the last
    // joint and round the fingertip over the actual length of its pad.
    const tip=thumb?.868:flat?.861:.845;
    b.cord(at,t=>r*(1.02-.214*t+.056*bell((t-.392)/.077)+.046*bell((t-.673)/.059)
      +.048*bell((t-.814)/.098))*(.415+.585*ease(t,0,.16))*
      (t>tip?Math.sqrt(1-((t-tip)/(1.00008-tip))**2):1),c,seg,ring);
    ranges.push([begin/3,b.xyz.length/3]);
    // The nail and joint creases are on the finger's own skin. Store the
    // distance along the digit and the outward pad direction for shading.
    const axis=new T.Vector3(),out=new T.Vector3(),origin=new T.Vector3();
    const side=new T.Vector3(),radial=new T.Vector3();
    for(let i=0;i<=seg;i++){
      const t=i/seg;
      curve.getPoint(t,origin);curve.getTangent(t,axis);
      if(thumb){
        out.set(-s,flat?1.83:.63,0);out.addScaledVector(axis,-out.dot(axis)).normalize();
      }
      else out.set(0,axis.z,-axis.y).normalize();
      if(!flat){
        // A nail faces away from the knob, even on the two outside
        // digits. Keep the pad flattened where neighbours bear on it.
        radial.set(origin.x,origin.y+.019,origin.z);
        radial.addScaledVector(axis,-radial.dot(axis)).normalize();
        out.lerp(radial,ease(t,.16,.48)).normalize();
      }
      side.crossVectors(out,axis).normalize();
      const fold1=bell((t-.38)/.067),fold2=bell((t-.664)/.055);
      const crease=bell((t-.36)/.027)+.72*bell((t-.643)/.029);
      const crest=bell((t-.423)/.047)+.78*bell((t-.701)/.039);
      const space=thumb?0:flat?.037*bell((t-.271)/.15):
        .076*bell((t-.298)/.132)+.056*bell((t-.849)/.113);
      for(let j=0;j<ring;j++){
        const k=begin/3+i*ring+j;
        const lateral=p.fromArray(b.xyz,3*k).sub(origin).dot(side);
        const dorsal=p.normalize().dot(out);
        // Signed UV bands distinguish each digit and both ages without
        // splitting a draw. The palm uses the original central interval.
        b.uv[k*2]=(flat?-1:1)*(2+2*number+t);b.uv[k*2+1]=dorsal;
        // Slight relief at the cuticle, inside the old plate's outline.
        const bed=.00048*bell((t-(flat?.83:.79))/.073)*ease(dorsal,.6,1);
        const rise=bed+(.00175*fold1+.00122*fold2)*ease(dorsal,.21,.91);
        const warm=(fold1+.8*fold2)*ease(dorsal,.1,.81);
        const joint=(.096*crest-.142*crease)*ease(dorsal,.18,.94);
        const contact=1+joint-.24*ease(t,.19,.42)*(1-ease(dorsal,-.46,.87));
        b.rgb[3*k]*=contact;
        b.rgb[3*k+1]*=contact*(1-.13*warm);b.rgb[3*k+2]*=contact*(1-.14*warm);
        for(let j=0;j<3;j++)b.xyz[3*k+j]+=out.getComponent(j)*rise-side.getComponent(j)*lateral*space;
      }
    }
    const cap=b.xyz.length/3-ring;
    for(let i=2;i<ring;i++)b.idx.push(cap,cap+i-1,cap+i);
    tips.push(at(.93));
    fit(begin,.00020);
  }
  for(let i=0;i<4;i++){
    const x=s*(i-1.5)*.0205,L=[.076,.084,.078,.062][i],r=[.0105,.0106,.01,.0092][i];
    // Fan the digits around the knob, then hook them beneath its widest point.
    const a=s*(i-1.5)*.516;
    const wrap=(d:number,y:number,f=1):Point=>[d*sin(a*f),y,d*cos(a*f)];
    const sweep=[.0034,.0006,-.0018,.0048][i];
    const lean=[.0006,.0014,-.0002,-.0014][i];
    digit(flat?[[x,.015,-.011],[x,.014+lean,.012],[x*1.09,.012+lean,L*.51],
      [x*1.18,r*.774,L*.79],[x*1.21+s*sweep,r*.798,L]]:
      [[x,.015,-.009],[x,.013+lean,.010],wrap(.040,.002+lean,1.057),
       wrap(.046-.00045*i,-.013-lean),wrap(.042,-.027-lean),wrap(.035,-.038,1.082),
       wrap(.029,-.047+[.003,-.001,.001,.008][i],1.16)],r);
  }
  digit(flat?
    [[-s*.023,.027,-.061],[-s*.039,.021,-.041],[-s*.056,.0115,-.016],[-s*.069,.0077,.020]]:
    [[-s*.026,.026,-.062],[-s*.041,.018,-.039],[-s*.046,.0,-.018],
      [-s*.047,-.017,-.004],[-s*.042,-.029,.004],[-s*.034,-.036,.009]],.013,true);
  // A coarse triangle can still cut across the turned shoulder when
  // all three corners are clear. Relax only the affected pads, at build time.
  if(!flat)for(let pass=0;pass<3;pass++){
    for(let i=0;i<b.idx.length;i+=3){
      const l=3*b.idx[i],m=3*b.idx[i+1],r=3*b.idx[i+2];
      if(Math.min(b.xyz[l+1],b.xyz[m+1],b.xyz[r+1])>.001)continue;
      a.fromArray(b.xyz,l);d.fromArray(b.xyz,m).sub(a);e.fromArray(b.xyz,r).sub(a);
      let low=.000135;
      let u=0,v=0;
      for(let j=0;j<=8;j++)for(let k=0;k<=8-j;k++){
        const g=gap(p.copy(a).addScaledVector(d,j/8).addScaledVector(e,k/8));
        if(g<low){low=g;u=j/8;v=k/8}
      }
      if(low<.000135){
        gap(p.copy(a).addScaledVector(d,u).addScaledVector(e,v));
        const w=1-u-v,by=(.00016-low)/(w*w+u*u+v*v);
        move(l,w*by);move(m,u*by);move(r,v*by);
      }
    }
  }
  const palm=b.mount(k.root);
  // Blend across the metacarpals and the bases of the first phalanges.
  // A shared dorsal normal field prevents a hard line where the surfaces
  // overlap. Keep the radius, wrist seam and all the pads unchanged.
  const pos=palm.geometry.attributes.position as T.BufferAttribute,normals=palm.geometry.attributes.normal;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    // The thenar web falls into the index metacarpal. Give the
    // protruding thumb and adjoining palm one flowing normal field.
    const web=ease(-s*x,.025,.039)*(1-ease(-s*x,.046,.061))*ease(y,.009,.024)*
      ease(z,-.061,-.046)*(1-ease(z,-.025,-.010));
    if(web>.001){
      const n=normal.fromBufferAttribute(normals,i);
      p.set(-s*(.32+14*(-s*x-.031)),1,.387).normalize();
      n.lerp(p,web).normalize();normals.setXYZ(i,n.x,n.y,n.z)
    }
    const mask=ease(y,.010,.019)*ease(z,-.012,.003)*(1-ease(z,.015,.029))*
      (1-ease(Math.abs(x),.034,.043));
    if(mask<.001)continue;
    const n=normal.fromBufferAttribute(normals,i);
    const slope=.26+6*z-.22*bell((z+.008)/.014);
    p.set(.19*x/.04-.164*sin(x*306),1,slope).normalize();
    n.lerp(p,mask).normalize();
    normals.setXYZ(i,n.x,n.y,n.z);
  }
  polishTips(ranges,normals as T.BufferAttribute,hi?14:8);
  palm.userData.digits=ranges;
  const cuff=joint(palm,id+'.wrist',...wrist);
  const ends=tips.map((p,i)=>joint(palm,id+'.digit'+i,...p));
  // Only the tendons on the back of the gripping hand tighten.
  // The fingertip vertices, wrist seam and thumb contact remain fixed.
  // Only upload the moving rows, even if the timeline was scrubbed
  // several times between draws. The first upload covers the whole mesh.
  const span=tense.length?{start:3*tense[0],count:3*(tense[tense.length-3]-tense[0]+1)}:null;
  if(span)pos.setUsage(T.DynamicDrawUsage);
  if(flat){
    const surface=k.root.getObjectByName('surface'),board=k.root.getObjectByName('stock');
    if(surface&&board instanceof T.Mesh){
      palm.userData.updatePads=trackPads(palm,ranges,board.material.userData,surface.position.y,s);
      if(s<0)return {palm,cuff,pitch,press:relaxation(palm,ends,surface.position.y,ranges)}
    }
  }
  let last=-1;
  const press=(force:number)=>{
    if(!span||force===last)return;
    last=force;
    for(let i=0;i<tense.length;i+=3)pos.setY(tense[i],tense[i+1]+force*tense[i+2]);
    pos.updateRanges[0]=span;
    pos.needsUpdate=true;
  };
  return {palm,cuff,pitch,press};
}

// The inspecting hand uncurls onto the board and softens as the palm
// comes off it. The thumb and little finger release independently. Pose
// all vertices and normals from their rest data, including a reverse seek.
function relaxation(palm:T.Mesh,tips:T.Object3D[],top:number,ranges:number[][]){
 const p=palm.geometry.attributes.position as T.BufferAttribute;
 const n=palm.geometry.attributes.normal as T.BufferAttribute;
 const spots=tips.map(o=>o.position.clone());
 const fingers=ranges.map(([from,to],i)=>{
  const z0=i===4?-.027:.009,z1=spots[i].z;
  const angle=[.14,.18,.228,.31,.101][i];
  const rest=p.array.slice(3*from,3*to),normal=n.array.slice(3*from,3*to);
  const turn=new Float32Array(to-from);
  for(let j=0;j<turn.length;j++){
   const t=(rest[j*3+2]-z0)/(z1-z0);
   turn[j]=angle*ease(t,0,.87)
  }
  return {from,to,angle,z0,rest,normal,turn}
 });
 const span={start:3*ranges[0][0],count:3*(p.count-ranges[0][0])};
 p.setUsage(T.DynamicDrawUsage);n.setUsage(T.DynamicDrawUsage);
 let prev=0;
 return ()=>{
  const lift=ease(palm.position.y-top,.001,.035);
  if(lift===prev)return;
  prev=lift;
  for(let i=0;i<5;i++){
   const {from,to,z0,angle,rest,normal,turn}=fingers[i],spot=spots[i];
   const d=angle*lift;
   const end=tips[i].position;
   end.set(spot.x,spot.y-(spot.z-z0)*sin(d)*.54,z0+(spot.z-z0)*cos(d*.63));
   for(let k=from;k<to;k++){
    const j=k-from,a=lift*turn[j],t=j*3,h=rest[t+2]-z0;
    p.setY(k,rest[t+1]-.54*h*sin(a));
    p.setZ(k,z0+h*cos(a*.63));
    n.setY(k,normal[t+1]*cos(a)-normal[t+2]*sin(a));
    n.setZ(k,normal[t+1]*sin(a)+normal[t+2]*cos(a))
   }
  }
  p.updateRanges[0]=n.updateRanges[0]=span;
  p.needsUpdate=n.needsUpdate=true
 }
}

// Average the cap normals at each distal pole, including the small fan
// that closes the fingertip. No extra faces, displaced nails or decals.
function polishTips(ranges:number[][],n:T.BufferAttribute,ring:number){
 const pole=new T.Vector3(),v=new T.Vector3();
 for(const [,to] of ranges){
  pole.setScalar(0);
  for(let i=to-ring;i<to;i++)pole.add(v.fromBufferAttribute(n,i));
  pole.normalize();
  for(let i=to-2*ring;i<to;i++){
   const w=i<to-ring?.17:1;
   v.fromBufferAttribute(n,i).lerp(pole,w).normalize();
   n.setXYZ(i,v.x,v.y,v.z)
  }
 }
}

// Endpoints of the bearing pads on the wood. Sample the actual turned
// under surfaces once. Set both endpoints in the bench coordinates once
// per pose, after the hand's yaw has been solved.
function trackPads(palm:T.Mesh,ranges:number[][],board:Record<string,unknown>,top:number,s:number){
 const pos=palm.geometry.attributes.position;
 const points=board.palmPads as T.Vector4[],amount=board.palmWeight as T.Vector2;
 const off=s<0?0:5;
 const marks=ranges.map(([first,last])=>{
  const lo=new T.Vector3(),hi=lo.clone();
  let count=0,z=0;
  for(let i=first;i<last;i++)if(pos.getY(i)<.00083){count++;z+=pos.getZ(i)}
  z/=count;
  let a=0,b=0;
  for(let i=first;i<last;i++)if(pos.getY(i)<.00083){
   const near=pos.getZ(i)<z,pt=near?lo:hi;
   pt.x+=pos.getX(i);pt.z+=pos.getZ(i);
   if(near)a++;else b++
  }
  lo.divideScalar(a||1);hi.divideScalar(b||1);
  return {lo,hi}
 });
 const a=new T.Vector3(),b=a.clone();
 return ()=>{
  amount.setComponent(s<0?0:1,1-ease(palm.position.y-top,0,.018));
  for(let i=0;i<marks.length;i++){
   a.copy(marks[i].lo).applyQuaternion(palm.quaternion).add(palm.position);
   b.copy(marks[i].hi).applyQuaternion(palm.quaternion).add(palm.position);
   points[off+i].set(a.x,a.z,b.x,b.z)
  }
 }
}
