import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Matrix4,Mesh,Ray,Raycaster,Triangle,Vector3} from 'three';
import {createLoftFailure} from '../../src/loftFailure';
import {ATTIC_Z as Z,buildAttic} from '../../src/protection/attic';
import {createProtectionMaterials,disposeProtectionMaterials} from '../../src/protection/materials';
import {serviceCameras} from '../../src/director/camera';

const v=(x=0,y=0,z=0)=>new Vector3(x,y,z);
function faces(m:Mesh){
  const p=m.geometry.attributes.position,out:Triangle[]=[];
  const at=(i:number)=>v().fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld);
  for(let i=0;i<p.count;i+=3)out.push(new Triangle(at(i),at(i+1),at(i+2)));
  return out;
}
const points=(t:Triangle)=>[t.a,t.b,t.c];

for(const quality of ['low','high'] as const)test('C67 | king-post seat and sliding release | '+quality,t=>{
  const mats=createProtectionMaterials(quality),attic=buildAttic(mats,quality),group=attic.openGroup;
  const driver=createLoftFailure(group,quality);
  const left=group.getObjectByName('loft_left_collar') as Mesh;
  const right=group.getObjectByName('loft_right_collar') as Mesh;
  const pose=(f:number)=>{driver.apply(f,true);group.updateMatrixWorld(true)};
  try{
    pose(0);
    const l0=left.matrixWorld.clone(),r0=right.matrixWorld.clone(),leftBack=l0.clone().invert();
    const l=faces(left),r=faces(right);
    const crest=l.filter(face=>points(face).every(p=>p.y>21.9));
    const rafter=r.filter(face=>points(face).some(p=>p.y>21.9));
    const roof=new Box3().setFromPoints(rafter.flatMap(points));
    const tie=new Box3().setFromPoints(r.filter(face=>!rafter.includes(face)).flatMap(points));
    const sides=rafter.filter(face=>points(face).every(p=>p.z===roof.min.z)||points(face).every(p=>p.z===roof.max.z));
    assert.equal(sides.length,4);
    assert.ok(roof.min.x>.62&&roof.max.y>22.24);

    // A side ray through each anchor meets two separate faces at the
    // bedding plane. Include the packer-to-oak contacts on both sides.
    for(const s of [-1,1])for(const [x,y,depths] of [
      [.008,22.074,[.1275,.1495,.1585]],[.356,22.174,[.1025,.1275,.1495,.1585]]
    ] as const){
      const ray=new Ray(v(x,y,Z+.3*s),v(0,0,-s)),hit=v(),n=v();
      for(const d of depths){
        const ends=new Set<number>();
        for(const f of crest)if(ray.intersectTriangle(f.a,f.b,f.c,false,hit)&&Math.abs(s*(hit.z-Z)-d)<1e-6)
          ends.add(Math.sign(f.getNormal(n).z));
        assert.ok(ends.has(-1)&&ends.has(1),'unsupported joint at '+[s,x,y,d]);
      }
    }

    // G32's short wood still ends before the slipping rafter. Test the
    // view through the old opening, not the bounding box of the new part.
    const eye=v(...serviceCameras.attic.pos),ray=new Raycaster();
    for(const f of [0,.105]){
      pose(f);
      for(let i=0;i<=8;i++)for(let j=0;j<=8;j++){
        const p=v(.56+.01*i,22.135+.010*j,Z);
        ray.set(eye,p.clone().sub(eye).normalize());
        const first=ray.intersectObject(left,false)[0];
        assert.ok(first&&first.point.z<Z-.127,'light through joint '+[f,i,j]);
      }
    }

    // Partition the real mesh by the rafter side planes. A cheek is
    // wholly outside a plane or must clear the rafter in projected XY.
    // Rotations are about Z, so the first case holds between samples.
    const exterior=crest.filter(face=>points(face).every(p=>p.z>=roof.max.z)||points(face).every(p=>p.z<=roof.min.z));
    const interior=crest.filter(face=>!exterior.includes(face));
    assert.ok(interior.length&&exterior.length);
    const tips=[...new Map(exterior.flatMap(points)
      .filter(p=>p.z===roof.max.z||p.z===roof.min.z)
      .map(p=>[p.toArray().join('/'),p])).values()];
    assert.equal(tips.length,4);
    for(const tip of tips)assert.ok(sides.some(face=>face.a.z===tip.z&&face.containsPoint(tip)));
    const upper=new Box3().setFromPoints(crest.flatMap(points));
    const rel=new Matrix4(),a=v(),b=v(),c=v(),moved=new Box3();
    const opened=[0,0,0,0];
    let minTie=Infinity,minSeat=Infinity,late=Infinity;
    for(let i=0;i<=5000;i++){
      const f=i/5000;
      pose(f);
      // Bring the moving left crown into the rest frame of the right.
      rel.copy(right.matrixWorld).invert().premultiply(r0).multiply(left.matrixWorld).multiply(leftBack);
      assert.equal(rel.elements[2],0);assert.equal(rel.elements[6],0);
      assert.ok(Math.abs(rel.elements[10]-1)<1e-12&&Math.abs(rel.elements[14])<1e-12);
      moved.copy(upper).applyMatrix4(rel);
      minTie=Math.min(minTie,moved.min.y-tie.max.y);
      if((f>=.321&&f<=.400)||Math.abs(f-.55)<.00021)late=Math.min(late,moved.min.y-roof.max.y);
      for(const face of interior){
        a.copy(face.a).applyMatrix4(rel);b.copy(face.b).applyMatrix4(rel);c.copy(face.c).applyMatrix4(rel);
        minSeat=Math.min(minSeat,Math.max(roof.min.x-Math.max(a.x,b.x,c.x),Math.min(a.y,b.y,c.y)-roof.max.y));
      }
      for(let j=0;j<tips.length;j++){
        const p=a.copy(tips[j]).applyMatrix4(rel);
        const touch=sides.some(face=>Math.abs(face.a.z-p.z)<1e-12&&face.containsPoint(p));
        if(!touch&&!opened[j])opened[j]=f;
        assert.equal(touch,!opened[j],'returned to the free end at '+f);
      }
    }
    assert.ok(opened.every(f=>f>.15&&f<.2));
    assert.ok(minTie>.8&&minSeat>.02&&late>.3);
    t.diagnostic(JSON.stringify({quality,minTie,minSeat,late,opened}));
    pose(0);
    assert.ok(left.matrixWorld.equals(l0)&&right.matrixWorld.equals(r0));
  }finally{
    driver.dispose();
    for(const g of attic.geometries)g.dispose();
    disposeProtectionMaterials(mats);
  }
});
