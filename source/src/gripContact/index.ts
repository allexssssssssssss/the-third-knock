import {Mesh,type Group,type BufferAttribute} from 'three';
import type {Quality} from '../contracts';

function smooth(a:number,b:number,x:number){
  const u=Math.min(1,Math.max(0,(x-a)/(b-a)));
  return u*u*(3-2*u);
}

// Millimetres in the performer's wrist frame. The rope axis runs along
// -X through (0,77,-32). In the son's closed hand the rolled bead at
// 402 mm is therefore 31 mm towards the thumb from the grip centre.
// Both sides of the stitched knuckle use precisely the same mapping.
function offset(x:number,y:number,z:number,thumb:boolean,load:number,relax:number,out:Float64Array,i:number){
  if(thumb){
    // Oppose the pad, allowing the distal phalanx to roll away from the
    // index. Carry the nail bed along with it. Leave the web at rest.
    const d=load*smooth(48,58,y)*(.22+.78*smooth(-63,-46,z));
    out[i]=.805*d;out[i+1]=.593*d;
  }else{
    const v=y-77,w=z+32,r=Math.sqrt(v*v+w*w);
    const d=(load-relax*smooth(81.2,89,y))*smooth(20,26,-x)*smooth(48,36,-x)*smooth(31,21,r)/Math.max(1,r);
    out[i]=v*d;out[i+1]=w*d;
  }
}

function patch(mesh:Mesh){
  const g=mesh.geometry,p=g.getAttribute('position') as BufferAttribute,n=g.getAttribute('normal') as BufferAttribute;
  const thumb=mesh.name.includes('thumb');
  const xyz=p.array as Float32Array,norm=n.array as Float32Array;
  const saved=xyz.slice(),oldNormals=norm.slice(),d=new Float64Array(8);
  let stamp=-1;
  // Digit.apply and Palm.bend write the whole position attribute and
  // advance its version. A fresh pose supersedes the saved copy, while
  // a repeated apply or a hidden hand can still own the previous write.
  function restore(){
    if(stamp===p.version){
      xyz.set(saved);norm.set(oldNormals);
      p.needsUpdate=n.needsUpdate=true;
      if(g.boundingBox)g.computeBoundingBox();
      if(g.boundingSphere)g.computeBoundingSphere();
    }
    stamp=-1;
  }
  function fit(spread:number,press:number,relax:number){
    const load=thumb?press:spread;
    if(!load)return;
    const h=.002;
    let changed=false;
    for(let i=0;i<xyz.length;i+=3){
      const x=xyz[i]*1000,y=xyz[i+1]*1000,z=xyz[i+2]*1000;
      if(thumb ? y<48 : x>=-20||x<=-48)continue;
      offset(x,y,z,thumb,load,relax,d,0);
      if(!d[0]&&!d[1])continue;
      if(!changed){saved.set(xyz);oldNormals.set(norm);changed=true}
      xyz[i+1]+=d[0]*.001;xyz[i+2]+=d[1]*.001;
      // Inverse transpose of the local differential, applied to the
      // already seam-blended normals. X is unchanged by both maps.
      offset(x+h,y,z,thumb,load,relax,d,2);
      offset(x,y+h,z,thumb,load,relax,d,4);
      offset(x,y,z+h,thumb,load,relax,d,6);
      const a=(d[2]-d[0])/h,b=(d[3]-d[1])/h;
      const c=1+(d[4]-d[0])/h,e=(d[5]-d[1])/h;
      const f=(d[6]-d[0])/h,k=1+(d[7]-d[1])/h;
      const ny=k*norm[i+1]-e*norm[i+2],nz=c*norm[i+2]-f*norm[i+1];
      const nx=(c*k-e*f)*norm[i]-a*ny-b*nz;
      const inv=1/Math.sqrt(nx*nx+ny*ny+nz*nz);
      norm[i]=nx*inv;norm[i+1]=ny*inv;norm[i+2]=nz*inv;
    }
    if(!changed)return;
    p.needsUpdate=n.needsUpdate=true;
    stamp=p.version;
    if(g.boundingBox)g.computeBoundingBox();
    if(g.boundingSphere)g.computeBoundingSphere();
  }
  return {fit,restore};
}

/** After Cast.apply, before the existing heirloom.apply, in score seconds. */
export function createGripContact(castGroup:Group,q:Quality){
  const hand=castGroup.getObjectByName('performer_root_right');
  const staff=castGroup.getObjectByName('father_to_son');
  if(!hand||!staff)throw Error('Missing family handoff');
  const layers=['performer_palm','finger_index_skin','nail_index','finger_thumb_skin','nail_thumb'].map(name=>{
    const mesh=hand.getObjectByName(name);
    if(!(mesh instanceof Mesh))throw Error('Missing '+name);
    return patch(mesh);
  });
  let active=false,disposed=false;
  function reset(){
    if(active)for(const layer of layers)layer.restore();
    active=false;
  }
  return {
    apply(t:number){
      if(disposed)return;
      reset();
      if(!(t>58.90&&t<62.66&&castGroup.visible&&staff.visible&&hand.visible))return;
      // Pre-shape on approach. Take the load only after closing the thumb.
      const seat=smooth(58.90,59.085,t);
      const weight=smooth(59.68,60.28,t);
      // The coarser web spans a longer chord at first touch.
      const high=q==='high';
      const spread=seat*(high ? 1.85 : 1.71-.04*smooth(59.16,59.33,t));
      const relax=seat*((high ? .35 : .065)+.04*weight);
      const press=smooth(59.12,59.39,t)*((high ? 1.94 : 2.00)+.09*weight);
      for(const layer of layers)layer.fit(spread,press,relax);
      active=true;
    },
    dispose(){reset();disposed=true}
  };
}
