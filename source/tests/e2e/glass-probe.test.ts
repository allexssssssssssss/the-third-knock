import assert from 'node:assert/strict';
import test from 'node:test';
import {ClampToEdgeWrapping,LinearFilter,NoColorSpace,RepeatWrapping,RGBFormat,UnsignedByteType} from 'three';
import {createGlassSky,glassSkyGLSL} from '../../src/director/glassSky';

test('glass probes are independent local RGB8 textures, filtered within a phase',()=>{
 const a=createGlassSky(),b=createGlassSky();
 try{
  assert.notEqual(a.image.data,b.image.data);
  assert.deepEqual(a.image.data,b.image.data);
  assert.equal(a.image.data.length,64800);
  assert.equal(a.image.width,120);assert.equal(a.image.height,180);
  assert.equal(a.format,RGBFormat);assert.equal(a.internalFormat,'RGB8');
  assert.equal(a.type,UnsignedByteType);assert.equal(a.colorSpace,NoColorSpace);
  assert.equal(a.wrapS,RepeatWrapping);assert.equal(a.wrapT,ClampToEdgeWrapping);
  assert.equal(a.minFilter,LinearFilter);assert.equal(a.magFilter,LinearFilter);
  assert.equal(a.flipY,false);assert.equal(a.generateMipmaps,false);assert.ok(a.version>0);
  assert.match(glassSkyGLSL,/uniform sampler2D dropSky/);
  assert.match(glassSkyGLSL,/vec3 sampleGlassSky\(vec3 \w+,\s*float \w+\)/);
 }finally{a.dispose();b.dispose()}
});

test('the fire is on the stage side and the missing ceiling reflects blue sky',()=>{
 const sky=createGlassSky(),data=sky.image.data;
 // Independent centre sampler at the six primary directions. Latitude zero
 // and the four meridians fall between texel centres. Pole taps stay local.
 const read=(band:number,x:number,y:number)=>{
  const left=(x+119)%120,right=x%120;
  const row=band*60,lo=row+Math.max(0,y-1),hi=row+Math.min(59,y);
  const channel=(k:number)=>{
   const at=(u:number,v:number)=>data[3*(u+120*v)+k];
   const q=(at(left,lo)+at(left,hi)+at(right,lo)+at(right,hi))/4;
   return (2**(q*11/255)-1)/128
  };
  return [channel(0),channel(1),channel(2)]
 };
 try{
  const rear=read(1,60,30),stage=read(1,0,30),left=read(1,30,30),right=read(1,90,30);
  assert.ok(stage[0]>1&&stage[0]>rear[0]*4&&stage[0]>4*stage[1]);
  assert.ok(left[0]>right[0]*1.3);
  const skyLight=read(2,60,60),floor=read(2,60,0);
  assert.ok(skyLight[2]>.5&&skyLight[2]>skyLight[0]*1.5&&skyLight[2]>floor[2]*8);
  assert.ok(read(0,60,0)[0]>read(0,60,0)[2]*6);
  for(let i=0;i<3;i++){
   const pixels=data.subarray(i*21600,(i+1)*21600);
   const max=Math.max(...pixels);
   assert.ok(max<255&&max>[230,185,155][i]);
  }
 }finally{sky.dispose()}
});
