import {Matrix4,Vector3} from 'three';
import type {Quality} from '../contracts';

type CastRow=readonly [id:string,x:number,y:number,z:number,yaw:number,scale:number,rank:number,
 gown:boolean,cloth:number,facing:number,skin:number,hair:number];

// Each mark is in street metres. The west pavilion faces the observer
// at z=7.05. Its side return faces -X. Three central arcades are open.
// The near figures wait outside the closed doors without crossing them.
const marks:readonly CastRow[]=[
 ['invitation',-23.23,0.174,8.21,0.82,1.055,4,false,0x171f2d,0xc0ad85,0xf2cab0,0x382016],
 ['fan',-21.91,0.174,8.387,-1.685,0.975,4,true,0x9d3542,0x2d594d,0xe3aa84,0x4d291b],
 ['threshold',-23.166,0.4705,7.342,3.13,1.021,1,false,0x513b33,0x9d6948,0xc18455,0x42251c],
 ['neck',-19.75,0.174,8.1,-2.61,1.01,2,true,0x337086,0xd7b67c,0xdc9e74,0x381d16],
 ['escort',-18.989,0.174,8.52,-1.71,1.073,2,false,0x252327,0xc57558,0xb27355,0x37201c],
 ['side',-25.839,0.4705,3.10,1.5708,1,2,false,0x253349,0x695a4c,0xe9b499,0x634032],
 ['wait',-26.101,0.172,5.739,2.637,0.958,2,true,0xe3c091,0x73352b,0xce906f,0x2a1812],
 ['ask',-26.142,0.172,6.596,-.19,1.048,2,false,0x3c3934,0xb39973,0xbb7758,0x443028],
 ['turn',-26.345,0.172,7.68,-2.438,0.989,2,true,0x82425a,0xd3af76,0xe8b080,0x533229],
 ['friends',-15.022,0.172,7.24,1.63,0.972,1,true,0xccab86,0x783848,0xd3946c,0x42221e],
 ['answer',-13.939,0.172,7.14,-1.21,1.03,1,false,0x333042,0x9d7149,0xc1875e,0x453731],
 ['blue',-9.212,0.172,5.66,1.78,1.03,1,true,0x562d36,0xb2a58a,0xa36146,0x584635],
 ['chaperon',-8.448,0.172,6.366,-1.95,1,1,false,0x45372d,0xd4a379,0xe1b383,0x573823],
 ['bell',-5.91,0.3305,0.697,3.14159,1.01,1,false,0x41392d,0xc7976e,0xbf8656,0x372926],
 ['usher',0.76,0.494,-0.84,-0.28,1.04,1,false,0x344256,0xc7a384,0xbd7352,0x634a33],
 ['friend',-3.846,0.172,2.14,-2.36,0.96,1,true,0xaf654a,0xe3c495,0xaf7251,0x3b2425],
 ['steps',5.52,0.4705,0.287,3.14159,0.99,1,false,0x2d3334,0xe8c59d,0xcb8d5f,0x403631],
 ['lace',5.361,0.172,1.74,2.94,1,1,true,0x4d6c77,0xdaa66d,0xe4ac8b,0x36231e],
 ['thirdM',-3.226,0.172,6.44,-1.821,1.055,1,false,0x593f34,0xbc8068,0xc7825e,0x583f30],
 ['last',-.248,0.172,7.132,-1.987,0.954,1,true,0xe9d098,0xa06242,0xce8f62,0x523527],
 ['lastM',-1.487,0.172,6.494,1.71,1.07,1,false,0x293342,0xd4b47e,0xe6b07d,0x44291d]
];

export function marksFor(quality:Quality){
 const high=quality==='high';
 return marks.map(([id,x,y,z,yaw,scale,rank,gown,cloth,facing,skin,hair],i)=>{
  const world=new Matrix4().makeRotationY(yaw).setPosition(x,y,z).scale(new Vector3(scale,scale,scale));
  const detail=id==='threshold'?(high?2:1):rank===4?(high?5:4):rank===2?(high?3:2):high?1:0;
  const phase=(i*2.39+.114)%6.28,turn=Math.sin(phase),stride=y>.25?0:id==='invitation'?.128:.055+.031*Math.sin(i);
  const brim=!gown&&id!=='invitation'&&id!=='usher'&&id!=='ask'&&id!=='lastM';
  return {id,x,y,z,yaw,scale,rank,gown,cloth,facing,skin,hair,i,world,detail,phase,turn,stride,brim}
 })
}
export type Guest=ReturnType<typeof marksFor>[number];
export function shoe(g:Guest,k:number){
 return [k*(.091+.013*g.turn),k*g.stride] as const
}
export const onStreet=(enabled:boolean,t:number)=>enabled&&t>=38.46&&t<41.17;
