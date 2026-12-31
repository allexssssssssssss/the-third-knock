import {BufferGeometry, DynamicDrawUsage, Float32BufferAttribute, Matrix4, Mesh, Object3D, Sphere, Vector3} from 'three';
import {Piece, tau, tint, vec, wool} from './cut';

const {sin,cos,sqrt,max,min}=Math;
const aRoll=tint(0x988975),aHem=tint(0x70624f),aPatch=tint(0x465055);
const turns=[0,.058,.119,.39,.73,1];
const press=[.34,.51,.69,.85];
const folds=[.32,.62,.80];
// Position along the forearm, radius, tint. The last two turn inside the cuff.
const cuff=[
  [.208,.052,.71],[.220,.058,1.18],[.233,.052,.62],[.241,.056,.95],
  [.254,.059,1.18],[.263,.056,.74],[.275,.048,.62],[.293,.048,.97],
  [.301,.049,1.21],[.307,.044,.76],[.309,.029,.45],
];
const elbow=turns.length+press.length, split=elbow+3, wrist=elbow+7+folds.length;
const rows=wrist+cuff.length;

function prepare(first:number,last:number,n:number,side:number){
  const piece=new Piece();
  const seam=Math.round(n*.37);
  for(let j=first;j<=last;j++)for(let i=0;i<n;i++){
    const a=i*tau/n,c=cos(a),s=sin(a),back=max(0,-c),under=max(0,-s);
    const over=j>=elbow&&j<=elbow+6;
    let color=wool;
    let shade=1+.09*cos(a*3+.42*j)+.054*sin(a*5+j*2+side);
    if(j<turns.length)shade*=[.79,.84,1.17,1.18,1,.85][j];
    else if(j<elbow)shade*=[.67,1.34,.76,1.06][j-turns.length];
    else if(over){
      shade*=1+.21*cos((j-elbow)*3+a)-.21*max(0,c);
      if(back>.5 && j>elbow && j<elbow+6){
        color=aPatch;
        shade*=j===elbow+1||j===elbow+5?.68:1.36;
      }
    } else if(j<wrist)shade*=[.77,1.2,.86][j-elbow-7];
    else {
      shade*=cuff[j-wrist][2];
      if(j>wrist+5)color=j===wrist+6||j===wrist+10?aHem:aRoll;
    }
    // Outseam, rubbed high points and the dim inside of the elbow.
    if(j>=3 && j<wrist+6)shade*=i===seam?.41:i===seam-1?1.43:1;
    shade*=1-under*(j<7?.48:.21);
    piece.put(0,0,0,color,shade);
  }
  piece.join(0,n,last-first+1,false,side>0);
  const g=piece.geometry();
  g.boundingSphere=new Sphere(vec(0,.16,0),.42);
  (g.attributes.position as Float32BufferAttribute).setUsage(DynamicDrawUsage);
  (g.attributes.normal as Float32BufferAttribute).setUsage(DynamicDrawUsage);
  return g;
}

// Accumulate the incident faces on both sides of the elbow seam at once.
// Both limb meshes pick up the same normals at their shared row.
function surface(points:Float32Array,normals:Float32Array,n:number,sign:number){
  function tri(a:number,b:number,c:number){
    const x=points[b]-points[a],y=points[b+1]-points[a+1],z=points[b+2]-points[a+2];
    const i=points[c]-points[a],j=points[c+1]-points[a+1],k=points[c+2]-points[a+2];
    const nx=(y*k-z*j)*sign,ny=(z*i-x*k)*sign,nz=(x*j-y*i)*sign;
    normals[a]+=nx;normals[a+1]+=ny;normals[a+2]+=nz;
    normals[b]+=nx;normals[b+1]+=ny;normals[b+2]+=nz;
    normals[c]+=nx;normals[c+1]+=ny;normals[c+2]+=nz;
  }
  return ()=>{
    normals.fill(0);
    for(let j=1;j<rows;j++) for(let i=0;i<n;i++){
      const a=((j-1)*n+i)*3,b=a+((i+1)%n-i)*3;
      tri(a,b,a+n*3);tri(b,b+n*3,a+n*3);
    }
  }
}

export function sleeve(hole:{point:Vector3;normal:Vector3}[],side:number,upper:Mesh,lower:Mesh,hand:Object3D){
  const n=hole.length;
  const top=prepare(0,split,n,side), bottom=prepare(split,rows-1,n,side);
  const xyz=new Float32Array(rows*n*3), normal=new Float32Array(xyz.length);
  const renew=surface(xyz,normal,n,side);
  const up=new Matrix4(), low=new Matrix4();
  const S=vec(), E=vec(), W=vec();
  const D=vec(), H=vec(), Z=vec(), F=vec(), fw=vec(), bw=vec(), tip=vec();
  const p=vec(), q=vec(), b=vec(), start=vec(), end=vec(), dir=vec();
  const angles=hole.map((_,i)=>{
    const a=i*tau/n, shift=i-Math.round(n*.37);
    const t=Math.abs(shift)===1?a-shift*.49*tau/n:a;
    return {s:sin(t),c:cos(t),a:t,seam:shift===0};
  });
  function write(g:BufferGeometry,from:number,inverse:Matrix4){
    const pos=g.attributes.position as Float32BufferAttribute;
    const nor=g.attributes.normal as Float32BufferAttribute;
    for(let i=0;i<pos.count;i++){
      const k=(from*n+i)*3;
      p.fromArray(xyz,k).applyMatrix4(inverse);
      pos.setXYZ(i,p.x,p.y,p.z);
      p.fromArray(normal,k);
      if(k<3*n&&angles[i].s>-.75){
        // The shared seam lifts slightly, but it follows the yoke normal.
        const h=hole[i].normal;
        p.normalize().lerp(h,.33*Math.max(0,.75+.25*p.dot(h)));
      }
      p.transformDirection(inverse);
      nor.setXYZ(i,p.x,p.y,p.z);
    }
    pos.needsUpdate=nor.needsUpdate=true;
  }
  function apply(toSpine:Matrix4){
    upper.updateMatrix();lower.updateMatrix();
    up.multiplyMatrices(toSpine,upper.matrix);
    low.multiplyMatrices(toSpine,lower.matrix);
    S.setFromMatrixPosition(up);
    E.setFromMatrixPosition(low);
    W.set(0,.31,0).applyMatrix4(low);
    D.subVectors(E,S).normalize();
    H.subVectors(W,E).normalize();
    Z.crossVectors(D,H).normalize();
    F.crossVectors(Z,D);
    // Rotate the last inches of the cuff to the actual glove axis.
    tip.copy(hand.position).applyMatrix4(toSpine).sub(W).normalize();
    bw.set(0,0,1).transformDirection(toSpine);
    fw.crossVectors(bw,tip).normalize();
    const dot=Math.max(-.95,min(.999,D.dot(H)));
    const bend=Math.acos(dot);
    const reach=min(.131,.084*sqrt((1-dot)/(1+dot)));
    const radius=reach*sqrt((1+dot)/(1-dot));
    start.copy(E).addScaledVector(D,-reach);
    end.copy(E).addScaledVector(H,reach);
    for(let i=0;i<n;i++){
      const {s,c,a,seam}=angles[i], under=max(0,-s), outside=max(0,s);
      const ripple=.0035*sin(a*4+side)+.002*cos(3*a-.85*side);
      const bulk=.073+ripple+(seam?.002:0);
      const base=.116-.033*s+.006*c;
      b.copy(S).addScaledVector(D,base).addScaledVector(F,c*bulk)
        .addScaledVector(Z,side*(s*(bulk-.004)+.008));
      const h=hole[i].point;
      // A raglan cap flows from the yoke to the upper arm. The outside
      // travels over the shoulder; under the arm the fabric is compressed.
      q.copy(h);
      q.x+=.016*c+(.010+.010*under)*D.x;
      q.y+=.005*outside-.008*under;
      q.z+=side*(.061+.046*outside-(.037+.039*c)*under);
      // Give the back of the armhole more cloth. The deep bias here
      // lets the underarm unfold on the upstroke without doubling back.
      dir.copy(b).addScaledVector(D,-.049-.036*outside+.039*under)
        .addScaledVector(Z,side*(.009+.003*s+(.009-.027*c)*under))
        .addScaledVector(F,-.020*under);
      for(let j=0;j<turns.length;j++){
        const t=turns[j],u=1-t;
        p.copy(h).multiplyScalar(u*u*u).addScaledVector(q,3*t*u*u)
          .addScaledVector(dir,3*t*t*u).addScaledVector(b,t*t*t);
        if(j===2)p.addScaledVector(F,.0014*c).addScaledVector(Z,.0014*side*s);
        p.toArray(xyz,3*(j*n+i));
      }
      for(let j=0;j<press.length;j++){
        const t=press[j]+.07*sin(a+.55*side);
        const r=.071-.006*t+ripple*.74+.005*cos(3*j+a*.94);
        p.copy(S).addScaledVector(D,base+(.33-reach-base)*t)
          .addScaledVector(F,c*r).addScaledVector(Z,side*(s*r+.007*(1-t)));
        p.toArray(xyz,3*((turns.length+j)*n+i));
      }
      // Roll around a moving elbow instead of meeting two rigid caps.
      for(let j=0;j<=6;j++){
        const u=j/6, angle=bend*(u+.033*sin(a+side)*sin(Math.PI*u));
        const load=sin(Math.PI*u);
        const r=.065-.007*u+.65*ripple+.003*cos(a*3+j*2.84)
          +load*(.011*max(-c,0)-.016*max(c,0));
        const delta=radius-c*r;
        p.copy(start).addScaledVector(F,radius-delta*cos(angle))
          .addScaledVector(D,delta*sin(angle)).addScaledVector(Z,side*s*(r+.005*load));
        p.toArray(xyz,3*((elbow+j)*n+i));
      }
      F.crossVectors(Z,H);
      for(let j=0;j<folds.length;j++){
        const t=folds[j]+.078*cos(a-.24*side);
        const r=.06-.007*t+.0055*cos(2.9*j+.91*a)+ripple*.72;
        p.copy(end).addScaledVector(H,(.208-reach)*t).addScaledVector(F,c*r).addScaledVector(Z,side*s*r);
        p.toArray(xyz,3*((elbow+7+j)*n+i));
      }
      for(let j=0;j<cuff.length;j++){
        const line=cuff[j], t=max(0,min(1,(line[0]-.209)/.088));
        const t2=t*t;
        const r=line[1]+ripple*(1-.85*t);
        const along=line[0]-.31+.006*(1-t)*sin(a+.53*side);
        p.copy(W).addScaledVector(H,along*(1-t2)).addScaledVector(tip,along*t2)
          .addScaledVector(F,c*r*(1-t)).addScaledVector(Z,side*s*r*(1-t))
          .addScaledVector(fw,c*r*t).addScaledVector(bw,side*s*r*t);
        p.toArray(xyz,3*((wrist+j)*n+i));
      }
      F.crossVectors(Z,D);
    }
    renew();
    write(top,0,up.invert());
    write(bottom,split,low.invert());
  }
  return {top,bottom,apply};
}
