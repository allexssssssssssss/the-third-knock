import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { Vector3 } from 'three';
import { makeMascaron, packWallContact, reliefSite } from '../../src/boxpassage/mascaron';
import { EAST_WALL_INNER_X } from '../../src/boxpassage/collision';

test('the east relief is a closed casting with its reverse just inside plaster', () => {
 const g=makeMascaron();
 try{
  const p=g.getAttribute('position'), n=g.getAttribute('normal'), c=g.getAttribute('color'), idx=g.getIndex()!;
  assert.equal(reliefSite.x,EAST_WALL_INNER_X);
  assert.equal(p.count,3977); assert.equal(idx.count,7950*3);
  const edges=new Map<number,number>(), v=new Vector3(), a=new Vector3(), b=new Vector3();
  const add=(x:number,y:number)=>{
   assert.notEqual(x,y);
   const k=x*p.count+y;
   edges.set(k,(edges.get(k)??0)+1)
  };
  for(let i=0;i<p.count;i++){
   assert.ok(Math.abs(v.fromBufferAttribute(n,i).length()-1)<1e-4);
   assert.ok(c.getX(i)>c.getY(i)&&c.getY(i)>c.getZ(i)&&c.getZ(i)>0);
  }
  for(let i=0;i<idx.count;i+=3){
   const x=idx.getX(i),y=idx.getX(i+1),z=idx.getX(i+2);
   add(x,y);add(y,z);add(z,x);
   v.fromBufferAttribute(p,x);
   a.fromBufferAttribute(p,y).sub(v); b.fromBufferAttribute(p,z).sub(v);
   assert.ok(a.cross(b).lengthSq()>1e-24)
  }
  for(const [k,count] of edges){
   assert.equal(count,1);
   assert.equal(edges.get(k%p.count*p.count+Math.floor(k/p.count)),1)
  }
  g.computeBoundingBox();
  const {min,max}=g.boundingBox!;
  assert.ok(Math.abs(max.x-reliefSite.x-.00025)<1e-6);
  assert.ok(reliefSite.x-min.x<.12&&reliefSite.x-min.x>.10);
  assert.ok(min.y>reliefSite.y-.2&&max.y<reliefSite.y+.2);
  assert.ok(min.z>reliefSite.z-.22&&max.z<reliefSite.z+.22)
 }finally{g.dispose()}
});

test('plaster keeps roughness and alpha, smaller lamp maps integrate all four samples', ()=>{
 const map=(s:number)=>{
  const data=new Uint8Array(s*s*4);
  for(let i=0;i<data.length;i++)data[i]=(i*61+9)%256;
  packWallContact(data,s);
  for(let i=0;i<data.length;i++)if(i%2===1)assert.equal(data[i],(i*61+9)%256);
  return data
 };
 const a=map(128),b=map(64);
 for(const c of [0,2]){
  assert.ok(a.some((v,i)=>i%4===c&&v>175));
  for(let i=0;i<128;i++)for(const p of [i,127*128+i,i*128,i*128+127])assert.equal(a[4*p+c],0);
  for(let i=0;i<4096;i++){
   const p=(Math.floor(i/64)*256+(i%64)*2)*4+c;
   const mean=(a[p]+a[p+4]+a[p+512]+a[p+516])*.25;
   assert.ok(Math.abs(b[4*i+c]-mean)<=1)
  }
 }
 assert.throws(()=>packWallContact(new Uint8Array(1),128),RangeError);
 assert.throws(()=>packWallContact(new Uint8Array(32*32*4),32),RangeError);
});
