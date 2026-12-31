import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix4,Mesh,Object3D,Vector3} from 'three';
import {SITE} from '../../src/contracts';
import {Cast} from '../../src/director/actors';
import {Lens,storyCamera} from '../../src/director/camera';
import {BLOWS} from '../../src/director/score';
import {createPerformer} from '../../src/theatre/performer';

const digitNames=['index','middle','ring','little','thumb'].map(n=>'finger_'+n+'_skin');
const skin=[...digitNames,'performer_palm'];
const pos=(object:Object3D)=>object.getWorldPosition(new Vector3());
function points(root:Object3D,name:string,space:Object3D,visit:(v:Vector3,i:number)=>void){
 const mesh=root.getObjectByName(name) as Mesh,g=mesh.geometry.getAttribute('position');
 const toLocal=new Matrix4().copy(space.matrixWorld).invert().multiply(mesh.matrixWorld),v=new Vector3();
 for(let i=0;i<g.count;i++)visit(v.fromBufferAttribute(g,i).applyMatrix4(toLocal),i)
}
function cylinder(hand:Object3D,shaft:Object3D,closed:boolean){
 for(const name of skin){
  let closest=Infinity;
  points(hand,name,shaft,p=>{closest=Math.min(closest,Math.hypot(p.x,p.z))});
  // The pile compresses slightly under the pads. The shaft itself is solid.
  assert.ok(closest>.01745,name+' inside shaft, radius '+closest);
  if(closed)assert.ok(closest<.0191,name+' no contact, radius '+closest)
 }
}
function pose(cast:Cast,lens:Lens,t:number){
 lens.set(storyCamera(t),1280,720);
 cast.apply(lens.camera,t,'past');cast.group.updateMatrixWorld(true)
}
test('entrances and exits cross the edge of the shot before the model is toggled',()=>{
 const cast=new Cast('low'),lens=new Lens(),view=new Matrix4(),v=new Vector3();
 const boundaries=[1.701,4.799,5.161,9.649,12.301,17.949,18.661,25.049,
  26.751,34.869,50.001,54.999,55.361,62.659,65.661,72.049,148.831,151.739,151.761,156.349];
 try{
  for(const [width,height] of [[1280,720],[390,844]])for(const t of boundaries){
   lens.set(storyCamera(t),width,height);
   cast.apply(lens.camera,t,'past');cast.group.updateMatrixWorld(true);
   let vertices=0,inFrame=0;
   cast.group.traverseVisible(o=>{
    if(!(o instanceof Mesh))return;
    view.multiplyMatrices(lens.camera.projectionMatrix,lens.camera.matrixWorldInverse).multiply(o.matrixWorld);
    const p=o.geometry.getAttribute('position');
    vertices+=p.count;
    for(let i=0;i<p.count;i++){
     v.fromBufferAttribute(p,i).applyMatrix4(view);
     if(Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))<=1)inFrame++
    }
   });
   assert.ok(vertices>0,'missing pose at '+t);
   assert.equal(inFrame,0,width+'px cut at '+t)
  }
 }finally{cast.dispose()}
});
for(const q of ['low','high'] as const){
 test(q+' | the five pads wrap the grip, one dent and one foot meet the notch',()=>{
  const cast=new Cast(q),lens=new Lens(),r=cast.hands[0].root;
  try{
   const shaft=r.getObjectByName('prop_baton')!;
   const foot=shaft.getObjectByName('contact_baton_foot')!;
   const dent=shaft.getObjectByName('contact_baton_dent')!;
   const held=new Set<number>();
   for(const time of BLOWS){
    pose(cast,lens,time);assert.ok(shaft.visible);
    const mark=pos(foot),offset=pos(dent).sub(mark);
    assert.ok(mark.distanceTo(new Vector3(...SITE.notch).add(new Vector3(0,time===BLOWS[0]?.002:.003,0)))<1e-6);
    assert.ok(offset.x>0&&offset.z>0&&Math.abs(.714*offset.x-.70*offset.z)<.001);
    assert.ok(Math.abs(offset.y-.0021)<1e-6);
    held.add(Math.round((pos(r.getObjectByName('contact_rope_axis')!).y-mark.y)*1000));
    cylinder(r,shaft,true);
    let bottom=Infinity,low=Infinity,high=0;
    points(r,'baton_brass',shaft,p=>{
     bottom=Math.min(bottom,p.y);
     const radius=Math.hypot(p.x,p.z);
     if(Math.abs(p.y-.0021)<.00001){
      low=Math.min(low,radius);high=Math.max(high,radius)
     }
    });
    assert.ok(Math.abs(bottom)<1e-7);assert.ok(high-low>.0019&&high-low<.0024);
    const previous=pos(dent);lens.camera.rotateY(.55);
    cast.apply(lens.camera,time,'past');cast.group.updateMatrixWorld(true);
    assert.ok(previous.distanceTo(pos(dent))<1e-6)
   }
   assert.equal(held.size,3,'each generation holds the baton at a different height')
  }finally{cast.dispose()}
 });

 test(q+' | one shaft, no change of hands or clipping while the father lets go',()=>{
  const cast=new Cast(q),lens=new Lens(),[son,father]=cast.hands.map(h=>h.root);
  const prop=cast.group.getObjectByName('father_to_son')!;
  try{
   for(let frame=0;frame<=80;frame++){
    const time=58.6+frame*.025;pose(cast,lens,time);
    let feet=0;
    cast.group.traverseVisible(o=>{if(o.name==='contact_baton_foot')feet++});
    assert.equal(feet,1);assert.ok(son.visible&&father.visible&&prop.visible);
    assert.equal(son.getObjectByName('performer_wedding_band')!.visible,false);
    assert.equal(father.getObjectByName('performer_wedding_band')!.visible,true);
    cylinder(son,prop,time>=59.49);
    cylinder(father,prop,time<=59.68)
   }
   pose(cast,lens,69.53);assert.equal(prop.visible,false)
  }finally{cast.dispose()}
 });

 test(q+' | skin remains sewn across the wrist after a seek and when mirrored',()=>{
  for(const left of [false,true]){
   const {root,apply,dispose}=createPerformer(q,left);
   try{
    const seam=q==='high'?64:40,v=new Vector3(),u=new Vector3();
    const palm=root.getObjectByName('performer_palm') as Mesh;
    const arm=root.getObjectByName('performer_forearm') as Mesh;
    const p=palm.geometry.getAttribute('position'),a=arm.geometry.getAttribute('position');
    const pn=palm.geometry.getAttribute('normal'),an=arm.geometry.getAttribute('normal');
    for(const grip of ['baton','phone','point','cord','palm','rope'] as const){
     apply({person:'researcher',grip,flex:.73,time:0});root.updateMatrixWorld(true);
     for(let i=0;i<seam;i++){
      const j=a.count-seam+i;
      v.fromBufferAttribute(p,i).applyMatrix4(palm.matrixWorld);
      u.fromBufferAttribute(a,j).applyMatrix4(arm.matrixWorld);
      assert.ok(v.distanceTo(u)<1e-6,grip+' wrist seam '+i);
      v.fromBufferAttribute(pn,i).transformDirection(palm.matrixWorld);
      u.fromBufferAttribute(an,j).transformDirection(arm.matrixWorld);
      assert.ok(v.dot(u)>.999,grip+' wrist normal '+i)
     }
     const snapshot=skin.map(n=>(root.getObjectByName(n) as Mesh).geometry.getAttribute('position').array.slice());
     apply({person:'patron',grip:'palm',flex:1,time:51.8});
     apply({person:'researcher',grip,flex:.73,time:0});
     for(const [i,name] of skin.entries()){
      const g=(root.getObjectByName(name) as Mesh).geometry;
      assert.deepEqual(g.getAttribute('position').array,snapshot[i]);
      const normal=g.getAttribute('normal');
      for(let k=0;k<normal.count;k++){
       const length=v.fromBufferAttribute(normal,k).length();
       assert.ok(Math.abs(length-1)<.002,grip+' '+name+' normal '+k)
      }
     }
     if(grip==='phone'){
      const phone=root.getObjectByName('prop_phone')!;
      for(const name of digitNames){
       let min=Infinity;
       points(root,name,phone,v=>{min=Math.min(min,Math.max(Math.abs(v.x)-.0366,Math.abs(v.y)-.0746,Math.abs(v.z)-.00455))});
       assert.ok(min>-.00001&&min<.0014,name+' touches the case, clearance '+min)
      }
     }
    }
   }finally{dispose()}
  }
 })
}
