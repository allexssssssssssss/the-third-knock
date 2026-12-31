import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Matrix4,Mesh,Raycaster,Vector2,Vector3} from 'three';
import {createJoiners} from '../../src/joiners';
import {Lens} from '../../src/director/camera';
import {joineryAt} from '../../src/director/score';
import {joineryShot} from '../../src/director/joineryStage';

const v=new Vector3(),ray=new Raycaster(),back=new Vector3(0,0,-1);
function checkFit(chest:Mesh,skirt:Mesh,arms:Mesh[],hi:boolean,master:boolean){
 const shirt=new Mesh(chest.geometry,chest.material);
 const {position:p,uv}=chest.geometry.attributes;
 const hit=(point:Vector3,first:number,last:number)=>{
  ray.ray.origin.set(point.x,point.y,.4);ray.ray.direction.copy(back);
  const contact=ray.intersectObject(shirt,false).find(h=>{
   const band=uv.getX(h.face!.a);
   return band>=first&&band<last
  });
  assert.ok(contact,'missing supporting garment');
  return contact.point.z-point.z
 };
 const relative=new Matrix4();
 let shoulder=1,waist=1,embed=1;
 for(const arm of arms){
  const a=arm.geometry.attributes.position;
  relative.copy(chest.matrixWorld).invert().multiply(arm.matrixWorld);
  for(let i=0;i<a.count/18;i++){
   v.fromBufferAttribute(a,i).applyMatrix4(relative);
   shoulder=Math.min(shoulder,hit(v,2,6));
   assert.ok(Math.abs(Math.abs(v.x)-.104)<.000001)
  }
 }
 relative.copy(chest.matrixWorld).invert().multiply(skirt.matrixWorld);
 const stride=hi?31:17,start=master?20:18;
 for(let i=11*stride;i<12*stride;i++){
  v.fromBufferAttribute(skirt.geometry.attributes.position,i).applyMatrix4(relative);
  waist=Math.min(waist,hit(v,start,start+2))
 }
 let backs=0,fronts=0;
 if(!master)for(let i=0;i<p.count;i++)if(uv.getX(i)===22){
  v.fromBufferAttribute(p,i);
  const depth=hit(v,18,20);
  if(depth>0){assert(depth<.00151);embed=Math.min(embed,depth);backs++}
  else {assert(-depth>.0069&&-depth<.00751);fronts++}
 }
 if(!master){
  assert.equal(backs,48);assert.equal(fronts,48);assert(embed>.00099)
 }
 return {shoulder,waist}
}
for(const q of ['high','low'] as const)test('1821 · garment fit, sleeves, shot and rewind / '+q,()=>{
 const actors=createJoiners(q),get=(name:string)=>actors.root.getObjectByName(name) as Mesh;
 const artists=['planeMan','gauge'].map(id=>({
  chest:get(id+'.coat'),skirt:get(id+'.apron'),
  arms:['.L','.R'].map(side=>get(id+side+'.sleeve')),
  rolls:['.L','.R'].map(side=>get(id+side+'.forearm'))
 }));
 try{
  for(const {chest,skirt,arms,rolls} of artists){
   for(const fore of rolls){
    const uv=fore.geometry.attributes.uv;
    for(let i=0;i<uv.count;i++){
     const x=uv.getX(i);
     assert(i<fore.userData.cuffStart?x>=0&&x<=1:x>=8&&x<=9)
    }
   }
   // No triangle straddles charts or brings a cuff effect onto bare skin.
   for(const mesh of [chest,skirt,...arms,...rolls]){
    const index=mesh.geometry.index!,uv=mesh.geometry.attributes.uv;
    const id=(j:number)=>Math.floor(uv.getX(index.getX(j))*.5);
    for(let i=0;i<index.count;i+=3)assert(id(i)===id(i+1)&&id(i)===id(i+2),mesh.name)
   }
  }
  let shoulder=1,waist=1;
  const stamps:string[]=[];
  function pose(t:number){
   actors.apply(t);
   const hash=createHash('sha256');
   for(const {arms,skirt} of artists)for(const m of [...arms,skirt]){
    for(const key of ['position','normal']){
     const array=m.geometry.attributes[key].array;
     hash.update(new Uint8Array(array.buffer,array.byteOffset,array.byteLength))
    }
   }
   return hash.digest('hex')
  }
  for(let k=0;k<=32;k++){
   stamps.push(pose(k/4));
   for(const [i,{chest,skirt,arms}] of artists.entries()){
    const fit=checkFit(chest,skirt,arms,q==='high',i===1);
    shoulder=Math.min(shoulder,fit.shoulder);waist=Math.min(waist,fit.waist);
    for(const arm of arms){
     const {position:p,normal:n}=arm.geometry.attributes,stride=p.count/18;
     assert(p.array.every(Number.isFinite)&&n.array.every(Number.isFinite));
     for(let j=p.count-stride;j<p.count;j++)assert.equal(n.getY(j),1);
     for(let row=0;row<18;row++)for(const a of [p,n]){
      const first=row*stride;
      v.fromBufferAttribute(a,first);
      assert(v.distanceToSquared(new Vector3().fromBufferAttribute(a,first+stride-1))===0)
     }
    }
   }
  }
  assert(shoulder>.013&&waist>.005);
  assert.equal(stamps[0],stamps[32]);assert.notEqual(stamps[4],stamps[26]);
  for(let k=0;k<=32;k++){
   const key=(k*13)%33;
   assert.equal(pose(key/4),stamps[key])
  }
  const lens=new Lens(),cursor=new Vector2(),t=joineryAt(18.84)!;
  actors.apply(t);lens.set(joineryShot(t),1280,720);
  const fore=artists[0].rolls[0],arm=artists[0].arms[0];
  let coverage=0,rawEdge=0;
  for(let y=96;y<=208;y+=4)for(let x=920;x<=982;x+=4){
   ray.setFromCamera(cursor.set(x/640-1,1-y/360),lens.camera);
   const first=ray.intersectObjects([arm,fore],false)[0];
   if(!first)continue;
   coverage++;
   if(first.object===fore&&first.face!.a<fore.userData.cuffStart+(q==='high'?21:13))rawEdge++
  }
  console.log(q,{shoulder,waist,coverage,rawEdge});
  assert(coverage>300);assert.equal(rawEdge,0)
 }finally{actors.dispose()}
});
