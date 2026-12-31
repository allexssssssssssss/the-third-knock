import type {Group, Mesh, BufferAttribute, BufferGeometry} from 'three';

type Quality='low'|'high';
const {sin,cos,PI,exp,max,min}=Math;
const bell=(x:number)=>exp(-x*x);
function smooth(t:number){t=max(0,min(1,t));return t*t*(3-2*t)}
function object(root:Group,name:string){
  const o=root.getObjectByName(name);
  if(!o)throw Error('Missing rehearsal joint '+name);
  return o;
}
function buffer(g:BufferGeometry,key:string){return g.getAttribute(key) as BufferAttribute}

// Keep the rig's original buffers alive: arm.pose writes them even while
// the renderer sees our cut. Carry its turned linen cuff and wrist verbatim.
function cut(root:Group,id:string,high:boolean){
  const her=id.startsWith('signal'),side=id.endsWith('L')?1:-1;
  const mesh=object(root,id+'.sleeve') as Mesh;
  const chest=object(root,id.split('.')[0]+'.bodice');
  const a=object(root,id+'.shoulder').position,e=object(root,id+'.elbow').position;
  const w=object(root,id+'.wrist').position;
  const old=mesh.geometry,{rows,n}=mesh.userData.sections;
  const start=rows*(n+1),N=high?32:20,cap=high?12:8,upper=high?14:9;
  const bend=high?16:10,fore=high?20:13,ends=cap+upper+bend+fore;
  const step=N+1,offset=(ends+1)*step;
  const g=old.clone(),idx:number[]=[];
  for(let j=0;j<ends;j++)for(let i=0;i<N;i++){
    const k=j*step+i;
    idx.push(k,k+step,k+1,k+step,k+step+1,k+1);
  }
  for(const k of old.index!.array)if(k>=start)idx.push(k-start+offset);
  g.setIndex(idx);
  for(const key of ['position','normal','uv','color']){
    const b=buffer(old,key),size=b.itemSize;
    const Attr=b.constructor as new(data:Float32Array,size:number)=>BufferAttribute;
    const data=new Float32Array((offset+b.count-start)*size);
    data.set(b.array.subarray(size*start),offset*size);
    g.setAttribute(key,new Attr(data,size).setUsage(b.usage));
  }
  g.userData={evidence:'invented',rings:ends+1,segments:N,cuff:offset};
  const pos=buffer(g,'position'),nor=buffer(g,'normal'),color=buffer(g,'color'),uv=buffer(g,'uv');
  const p0=buffer(old,'position'),n0=buffer(old,'normal');
  const tail=p0.array.subarray(3*start),normals=n0.array.subarray(3*start);
  const yarn=buffer(old,'color'),sample=7*(n+1);
  const red=yarn.getX(sample),green=yarn.getY(sample),blue=yarn.getZ(sample);
  const u=a.clone(),v=a.clone(),z=a.clone(),x=a.clone(),t=a.clone(),c=a.clone();
  const armhole=a.clone(),axis=a.clone(),turn=a.clone(),normal=a.clone(),bin=a.clone();
  const tmp=a.clone(),rot=chest.quaternion.clone();
  // One angular basis per meridian. The last column is a UV seam only.
  const stride=21,angles=new Float64Array(stride*N);
  const darts=new Float64Array(3*N*(cap+1));
  const rings=new Float64Array(6*(ends+1));
  for(let i=0;i<N;i++){
    const q=2*PI*i/N,h=cos(q),b=sin(q),bias=side*b,inner=(1-h)*.5;
    // The cuff loft travels from +bin towards +x in reverse order.
    const f=(N/4-i+N)%N,k=Math.floor(f*n/N);
    const first=Math.ceil(k*N/n),next=Math.ceil((k+1)*N/n);
    const section=k+(f-first)/(next-first),lo=Math.floor(section);
    angles.set([h,b,inner,bias,.009*sin(q*2+.6),.009*sin(q+.7),
      .11+1.30*inner-.92*inner*inner,1-.59*h*h,
      cos(6*q+.47*side),sin(6*q+.47*side),sin(9*q),cos(9*q),
      sin(3*q+side),cos(3*q+side),cos(5*q),sin(5*q),sin(3*q),cos(3*q),
      3*(start+lo),3*(start+min(n,lo+1)),section-lo],i*stride);
    for(let j=0;j<=cap;j++){
      const head=1-j/cap;
      darts.set([bell((head-.34-.13*h-.054*bias)/.09),
        bell((head-.56+.053*bias)/.062),bell((head-.675+.053*bias)/.048)],3*(j*N+i));
    }
  }
  for(let j=0;j<=ends;j++){
    const f=j<cap?j/cap:j<=cap+upper?(j-cap)/upper:
      j<=cap+upper+bend?(j-cap-upper)/bend:(j-cap-upper-bend)/fore;
    const head=max(0,1-j/cap),phase=j>cap+upper&&j<=cap+upper+bend?sin(f*PI):0;
    const hem=j>cap+upper+bend?smooth((f-.72)/.28):0;
    const width=j<cap?(her?.056:.060)+.003*head+.006*sin(PI*f):
      j<=cap+upper?(her?.056:.060)-.013*f+.002*sin(PI*f):
      j<=cap+upper+bend?(her?.043:.047)-.003*phase:
      (her?.043:.047)+.004*sin(f*PI*1.6)-.005*f+.011*hem;
    rings.set([f,head,phase,hem,width,bell((head-.48)/.31)],6*j);
    for(let i=0;i<=N;i++)uv.setXY(j*step+i,.31+.66*i/N,j/ends);
  }
  const P=pos.array,C=color.array,D=nor.array;
  const row=3*step;
  function weld(array:typeof P,at:number){
    const end=at+3*N;
    array[end]=array[at];array[end+1]=array[at+1];array[end+2]=array[at+2];
  }
  mesh.geometry=g;
  function apply(){
    const L=u.subVectors(e,a).length(),R=v.subVectors(w,e).length();
    u.normalize();v.normalize();z.crossVectors(u,v).normalize();
    const angle=u.angleTo(v),load=smooth((angle-.58)/1.64);
    const radius=.074-.010*load,trim=radius*Math.tan(angle/2);
    const hand=R-.069;
    axis.set(side,0,0).applyQuaternion(chest.quaternion);
    armhole.set(side*(her?.102:.123),.425,.002).applyQuaternion(chest.quaternion).add(chest.position);
    turn.crossVectors(axis,u).normalize();
    const swing=axis.angleTo(u);
    // A fan cut on the bias. Transport the same warp from the shoulder
    // opening to the elbow without letting it roll as the palm turns.
    for(let j=0;j<=ends;j++){
      const l=6*j,f=rings[l],head=rings[l+1],phase=rings[l+2],hem=rings[l+3],width=rings[l+4];
      let dist=0;
      if(j<cap){
        rot.setFromAxisAngle(turn,-swing*head);
        t.copy(u).applyQuaternion(rot);
        bin.copy(z).applyQuaternion(rot);
        c.copy(armhole).multiplyScalar(head*head)
          .addScaledVector(a,1-head*head).addScaledVector(u,.098*f*f);
        dist=-(L-.098-trim+radius*angle*.5)-.14*head;
      }else if(j<=cap+upper){
        const d=.098+f*(L-trim-.098);
        c.copy(a).addScaledVector(u,d);t.copy(u);bin.copy(z);
        dist=d-L+trim-radius*angle*.5;
      }else if(j<=cap+upper+bend){
        const theta=f*angle;
        x.crossVectors(u,z);
        c.copy(e).addScaledVector(u,-trim+radius*sin(theta)).addScaledVector(x,radius*(cos(theta)-1));
        t.copy(u).multiplyScalar(cos(theta)).addScaledVector(x,-sin(theta));bin.copy(z);
        dist=radius*(theta-angle*.5);
      }else{
        const d=trim+f*(hand-trim);
        c.copy(e).addScaledVector(v,d);t.copy(v);bin.copy(z);
        dist=d-trim+radius*angle*.5;
      }
      x.crossVectors(t,bin);
      // Angle addition separates the ring phase from the fixed angular
      // harmonics. No previous pose or quantised phase is involved.
      const c14=cos(14*dist),s14=sin(14*dist),s9=sin(9*dist),c9=cos(9*dist);
      const c12=cos(12*dist),s12=sin(12*dist),s8=sin(8*dist),c8=cos(8*dist);
      const gain=rings[l+5]+.75*bell((dist-.13)/.041),shade=bell(dist/.071);
      const radial=1-.09*phase,depth=1+.085*phase+.05*head;
      let m=3*N*min(j,cap);
      for(let i=0,o=0,k=j*row;i<N;i++,o+=stride,k+=3,m+=3){
        const h=angles[o],b=angles[o+1],inner=angles[o+2],bias=angles[o+3];
        const pleat=dist+.019*bias+angles[o+4]+.012*(1-load);
        const pinch=bell((pleat+.038)/.010)+.84*bell((pleat-.015+.011*bias)/.009)
          +.55*bell((pleat-.064)/.012);
        const ridge=bell((pleat+.022)/.016)+.83*bell((pleat-.033)/.016);
        const strain=angles[o+6]*(.52+.70*load)*(her?1:1.06);
        const fan=dist-.043*bias+angles[o+5]+.018*load;
        const crease=bell((fan+.084)/.012)+.78*bell((fan-.058)/.011)
          +.72*bell((fan+.125-.012*h)/.010);
        const tension=(.35+.65*load)*angles[o+7];
        const capFold=darts[m],tuck=darts[m+1],seam=darts[m+2];
        if(j===ends){
          const lo=angles[o+18],hi=angles[o+19],f=angles[o+20],raw=p0.array;
          for(let d=0;d<3;d++)P[k+d]=raw[lo+d]+(raw[hi+d]-raw[lo+d])*f;
        }else{
          const pull=bell((fan+.065)/.019)+.85*bell((fan-.077)/.014);
          const gathers=(.0021*(angles[o+8]*c14-angles[o+9]*s14)
            +.0017*(angles[o+10]*c9-angles[o+11]*s9))*gain;
          const drape=.0023*(angles[o+12]*c9+angles[o+13]*s9)
            +.0016*(angles[o+14]*c12+angles[o+15]*s12);
          const r=width+(1-hem)*(gathers+drape+strain*(.0044*ridge-.0067*pinch)
            -.0011*tuck+.0009*seam-.002*capFold+tension*(.005*pull-.0073*crease)-.004*inner*phase);
          const dx=h*r*radial,dz=b*r*depth;
          P[k]=c.x+x.x*dx+bin.x*dz;
          P[k+1]=c.y+x.y*dx+bin.y*dz;
          P[k+2]=c.z+x.z*dx+bin.z*dz;
        }
        const value=(1-.36*strain*pinch-.37*tension*crease-.12*capFold+.06*ridge*strain-.18*tuck+.065*seam)
          *(.97-.19*inner*shade+.042*(angles[o+16]*c8+angles[o+17]*s8));
        C[k]=red*value;C[k+1]=green*value;C[k+2]=blue*value;
      }
      weld(P,j*row);weld(C,j*row);
    }
    // Same centred differences and Float32 positions as the rig.
    if(her)rot.copy(chest.quaternion).invert();
    for(let j=0;j<=ends;j++){
      const up=j===ends?0:row,down=j===0?0:row;
      const weight=her&&j<cap?1-smooth((j/cap-.42)/.55):0;
      for(let i=0,k=j*row;i<N;i++,k+=3){
        const right=k+3,left=i?k-3:k+3*(N-1);
        const ax=P[k+up]-P[k-down],ay=P[k+up+1]-P[k-down+1],az=P[k+up+2]-P[k-down+2];
        const bx=P[right]-P[left],by=P[right+1]-P[left+1],bz=P[right+2]-P[left+2];
        normal.set(ay*bz-az*by,az*bx-ax*bz,ax*by-ay*bx).normalize();
        if(weight){
          tmp.fromArray(P,k).sub(chest.position).applyQuaternion(rot);
          const spread=Math.hypot(tmp.x/.181,tmp.z/.117,(tmp.y-.418)/.121);
          tmp.set(tmp.x*.49,(tmp.y-.418)*1.25,tmp.z).normalize().applyQuaternion(chest.quaternion);
          normal.lerp(tmp,.83*smooth((1.50-spread)/.47)*weight).normalize();
        }
        D[k]=normal.x;D[k+1]=normal.y;D[k+2]=normal.z;
      }
      weld(D,j*row);
    }
    pos.array.set(tail,3*offset);nor.array.set(normals,3*offset);
    pos.needsUpdate=nor.needsUpdate=color.needsUpdate=true;
  }
  return {apply,dispose(){mesh.geometry=old;g.dispose()}};
}

// Ease the dark raised back piping into the same cloth, then tension
// the panel diagonally from the moving shoulder blade to the waist.
function back(root:Group){
  const mesh=object(root,'signal.bodice') as Mesh;
  const old=mesh.geometry,g=old.clone(),src=buffer(old,'position');
  const pos=buffer(g,'position'),colors=buffer(g,'color'),uv=buffer(g,'uv');
  const shoulder=object(root,'signal.L.shoulder').position,elbow=object(root,'signal.L.elbow').position;
  const dir=elbow.clone(),inv=mesh.quaternion.clone();
  const folds:{i:number,x:number,y:number,z:number,weight:number}[]=[];
  // Replace the two tubular back cords by pressed darts in the panel.
  // Back cords in wardrobe.ts are hem dye (#163749), with no UV span.
  const keep:number[]=[],tri=old.index!.array;
  for(let k=0;k<tri.length;k+=3){
    const i=tri[k];
    if(src.getZ(i)<0&&uv.getX(i)===0&&uv.getY(i)===0&&Math.abs(colors.getY(i)-.03820437)<.00001)continue;
    keep.push(i,tri[k+1],tri[k+2]);
  }
  if(tri.length-keep.length!==2*13*4*6)throw Error('Unexpected wardrobe seams');
  g.setIndex(keep);
  for(let i=0;i<src.count;i++){
    const x=src.getX(i),y=src.getY(i),z=src.getZ(i);
    if(z>-.034||y<.12||y>.508)continue;
    const dart=bell((Math.abs(x)-.073-.076*(y-.31))/.014);
    colors.setXYZ(i,colors.getX(i)*(1-.21*dart),colors.getY(i)*(1-.21*dart),colors.getZ(i)*(1-.21*dart));
    const weight=smooth((y-.12)/.12)*smooth((.51-y)/.064)*smooth((-z-.034)/.066);
    folds.push({i,z,x,y,weight});
  }
  // Only these vertices retain newly computed normals. Store their
  // incident faces in original order, encoding untouched corners as ~index.
  const P=pos.array,n=buffer(g,'normal'),D=n.array,base=buffer(old,'normal').array;
  const active=new Uint8Array(src.count),targets:number[]=[],faces:number[]=[];
  for(let i=0;i<src.count;i++){
    if(src.getZ(i)<=-.045&&src.getY(i)>=.12&&src.getY(i)<=.508){
      active[i]=1;targets.push(3*i);
    }
  }
  for(let j=0;j<keep.length;j+=3){
    if(active[keep[j]]||active[keep[j+1]]||active[keep[j+2]]){
      for(let d=0;d<3;d++){
        const i=keep[j+d];
        faces.push(active[i]?3*i:~(3*i));
      }
    }
  }
  const touched=new Int32Array(targets),incident=new Int32Array(faces);
  function updateNormals(){
    for(let i=0;i<touched.length;i++){
      const k=touched[i];D[k]=D[k+1]=D[k+2]=0;
    }
    for(let j=0;j<incident.length;j+=3){
      const u=incident[j],v=incident[j+1],w=incident[j+2];
      const a=u<0?~u:u,b=v<0?~v:v,c=w<0?~w:w;
      const x=P[c]-P[b],y=P[c+1]-P[b+1],z=P[c+2]-P[b+2];
      const l=P[a]-P[b],m=P[a+1]-P[b+1],r=P[a+2]-P[b+2];
      const nx=y*r-z*m,ny=z*l-x*r,nz=x*m-y*l;
      for(let i=j;i<j+3;i++){
        const k=incident[i];
        if(k>=0){D[k]+=nx;D[k+1]+=ny;D[k+2]+=nz}
      }
    }
    for(let i=0;i<touched.length;i++){
      const k=touched[i];
      dir.fromArray(D,k).normalize();
      if(dir.lengthSq()===0)dir.fromArray(base,k);
      dir.toArray(D,k);
    }
    n.needsUpdate=true;
  }
  mesh.geometry=g;
  return {apply(){
    dir.subVectors(elbow,shoulder).normalize().applyQuaternion(inv.copy(mesh.quaternion).invert());
    const reach=dir.z;
    for(const f of folds){
      const d=f.y-.34-.4*f.x+.019*reach;
      pos.setZ(f.i,f.z-f.weight*(.007*reach*bell((f.x-.052)/.08)*bell(d/.079)
        +(.002+.002*reach)*sin(54*d+f.x*6)));
    }
    pos.needsUpdate=true;
    updateNormals();
  },dispose(){mesh.geometry=old;g.dispose()}};
}

/** After rehearsal.apply(localSeconds). Dispose before the original cast. */
export function createCostumeFinish(rehearsalRoot:Group,quality:Quality){
  const parts=['signal.L','signal.R','reader.R','reader.L'].map(id=>cut(rehearsalRoot,id,quality==='high'));
  try{parts.push(back(rehearsalRoot))}catch(error){for(const p of parts)p.dispose();throw error}
  let live=true;
  return {
    apply(){if(live)for(const part of parts)part.apply()},
    dispose(){if(live){live=false;for(const part of parts)part.dispose()}}
  };
}
