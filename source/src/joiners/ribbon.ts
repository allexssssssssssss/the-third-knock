import * as T from 'three';
import {type Kit,ease,sin,cos,shade} from './kit';

// Two contiguous strips share a boundary. The second folds down to a fine lip.
export function ribbon(k:Kit,top:number,z:number){
  const n=k.high?76:38;
  const strips=[0,1].map(edge=>{
    const b=k.batch('curl.'+edge,'shaving');
    b.grid(n,2,(u,v)=>b.vertex([u,v,0],edge?0xffe5ac:0xf2c37b,u,edge?.947+.053*v:.947*v,
      .82+.13*sin(u*14)+.15*v-.19*sin(v*3.14)));
    const mesh=b.mount(k.root),g=mesh.geometry,p=g.getAttribute('position') as T.BufferAttribute;
    const normal=g.getAttribute('normal') as T.BufferAttribute;
    p.setUsage(T.DynamicDrawUsage);normal.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled=false;
    return {mesh,normal,p};
  });
  const du=new T.Vector3(),dv=new T.Vector3(),scratch=new T.Vector3();
  const gravity=4.905,table=.8055,throat=top+.068;
  const impact=(.30+Math.sqrt(.09+4*gravity*(throat-table)))/(2*gravity);
  const patch=k.batch('landing_contact','shadeDrop');
  shade(patch,0,0,0,.061,.035,.78);
  const shadow=patch.mount(k.root);
  let idle=false;
  return (t:number,a:number,b:number,length:number,x:number)=>{
    const release=b-.408,u=(release-a)/(b-a),feed=ease(t,a,b),end=ease(release,a,b);
    const dt=t<b?Math.max(0,t-release):0;
    const active=feed>.003&&t<b;
    if(!active&&idle)return;
    idle=!active;
    const size=active?Math.min(1,feed/end):.03;
    // Preserve the iron's velocity at the break. After the brief bounce
    // the tail slides beyond the rear arris before falling below the table.
    const base=active?.010+(dt>0?-.918+length*(end+6*u*(1-u)*dt/(b-a)):x):0;
    const after=Math.max(0,dt-impact),over=Math.max(0,dt-.29);
    const y=dt<impact?throat+.30*dt-gravity*dt*dt:
      table+Math.max(0,after*(.18-gravity*after))-gravity*over*over;
    // Each pass takes a slightly different width and curl. The
    // loose shaving turns about gravity as a rigid strip. Dampen its
    // spin on the bench. Its lowest arris retains the ballistic path.
    const depth=z-.80*dt,grain=!active?0:a<1?-1:a<3?0:1;
    const radius=.033-.002*grain;
    const spin=(grain===0?-.21:.29+.079*grain)*ease(dt,.018,.218);
    const ca=cos(spin),sa=sin(spin);
    shadow.position.set(base+.015,table+.00032,depth);
    shadow.scale.z=Math.max(.001,Math.min(1,(depth+.2595)/.035));
    shadow.material.opacity=ease(dt,.138,impact)*(1-ease(dt,.235,.262));
    shadow.visible=active&&shadow.material.opacity>.001&&depth>-.2595;
    for(let edge=0;edge<2;edge++){
      const {mesh,normal,p}=strips[edge];
      mesh.visible=active;
      for(let i=0;i<=n;i++){
        // Curve away from the wedge at the throat, then wind inwards
        // about a fixed centre. A drifting centre made successive turns
        // cross. The shape is frozen throughout flight and landing.
        const f=size*i/n,angle=(11.46+.69*grain)*f,r=radius*(1-.697*f);
        const stem=1-Math.exp(-24*f);
        const dx=.016*stem+r*sin(angle),dy=radius-r*cos(angle)+.012*stem;
        for(let j=0;j<3;j++){
          const w=edge?.0145+j*.00085:-.016+j*.01525;
          const lip=edge?-.00031*j*f:.0008*(j%2)*f;
          const px=dx+w*.14*f,pz=w*(1-.047*grain*f)-.026*f;
          p.setXYZ(i+(n+1)*j,base+ca*px+sa*pz,y+dy+lip,depth+ca*pz-sa*px);
        }
      }
      // Difference along and across the ribbon. Reuse the vectors in the
      // hot path and keep a separate normal on the turned edge.
      for(let i=0;i<=n;i++){
        const at=i+n+1;
        du.fromBufferAttribute(p,at+(i<n?1:0)).sub(scratch.fromBufferAttribute(p,at-(i?1:0)));
        for(let j=0;j<3;j++){
          const k=i+j*(n+1);
          dv.fromBufferAttribute(p,j<2?k+n+1:k).sub(scratch.fromBufferAttribute(p,j?k-n-1:k));
          scratch.crossVectors(du,dv).normalize();
          normal.setXYZ(k,scratch.x,scratch.y,scratch.z);
        }
      }
      p.needsUpdate=normal.needsUpdate=true;
    }
  };
}
