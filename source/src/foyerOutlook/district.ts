import {BufferGeometry,Color,Float32BufferAttribute} from 'three';
import type {Quality} from '../contracts';

type P=[number,number,number];
const slate=0x465465,lead=0x647486,sill=0xbcb9ac,shade=0x586371,glass=0x354757;
const walls=[0xafa79a,0x93989b,0xb7afa2,0xa5a39d,0xc0b6a2,0x9a9391];
const rand=(i:number)=>{const a=Math.sin(i*17.72+3.1)*4237.88;return a-Math.floor(a)};

// Theatre-local coordinates, +Z across the street. The two returns turn
// into the ends of the street so a grazing view never meets a cut edge.
export function district(q:Quality){
 const high=q==='high',pos:number[]=[],rgb:number[]=[],kind:number[]=[],index:number[]=[];
 const paint=new Color();
 let turn=0;
 function face(a:P,b:P,c:P,d:P|null,tint:number,gain=1,light=0){
  const n=kind.length;
  paint.setHex(tint).multiplyScalar(gain);
  for(const [x,y,z] of d?[a,b,c,d]:[a,b,c]){
   if(turn)pos.push(turn*z,y,x);else pos.push(x,y,z);
   rgb.push(paint.r,paint.g,paint.b);kind.push(light)
  }
  index.push(n,n+1,n+2);
  if(d)index.push(n,n+2,n+3)
 }
 function panel(x:number,y:number,z:number,w:number,h:number,tint:number,gain=1,light=0){
  const a=x-w/2,b=x+w/2;
  face([a,y,z],[b,y,z],[b,y+h,z],[a,y+h,z],tint,gain,light)
 }
 function ledge(l:number,r:number,y:number,z:number,d:number,h:number,col:number){
  panel((l+r)/2,y,z-d,r-l,h,col);
  face([l,y,z-d],[r,y,z-d],[r,y,z],[l,y,z],col,.54);
  face([l,y+h,z-d],[r,y+h,z-d],[r,y+h,z],[l,y+h,z],col,1.14);
  for(const x of [l,r])face([x,y,z-d],[x,y,z],[x,y+h,z],[x,y+h,z-d],col,.72)
 }
 function stack(x:number,y:number,z:number,w:number,h:number,col:number){
  const l=x-w/2,r=x+w/2;
  panel(x,y,z,w,h,col,.82);
  for(const a of [l,r])face([a,y,z],[a,y,z+.51],[a,y+h,z+.51],[a,y+h,z],col,a===l?.61:1.04);
  face([l,y+h,z],[l,y+h,z+.51],[r,y+h,z+.51],[r,y+h,z],shade);
  if(high)panel(x,y+h-.16,z-.04,w+.13,.12,sill,.8)
 }
 function dormer(x:number,y:number,z:number,t:number){
  const l=x-.62,r=x+.62;
  panel(x,y,z,1.24,1.34,sill,.88);
  panel(x,y+.12,z-.034,.84,1.03,glass);
  if(t<.4){
   for(const a of [l,r])face([a,y,z],[a,y+1.34,z],[a,y+1.34,z+1.36],null,slate);
   face([l-.12,y+1.34,z-.1],[r+.12,y+1.34,z-.1],[r+.12,y+1.52,z+1.36],[l-.12,y+1.52,z+1.36],lead);
   panel(x,y+1.29,z-.1,1.48,.06,slate);
   return
  }
  for(const a of [l,r]){
   face([a,y,z],[a,y+1.34,z],[a,y+1.34,z+1.36],[a,y,z+1.36],slate);
   face([a,y+1.34,z-.09],[x,y+1.75,z-.09],[x,y+1.75,z+1.5],[a,y+1.34,z+1.5],lead)
  }
  face([l,y+1.34,z],[x,y+1.75,z],[r,y+1.34,z],null,sill,.76);
  if(high){
   panel(x,y+.12,z-.055,.053,1.03,sill,.77);
   if(t>.5)panel(x,y+.76,z-.056,.84,.05,sill,.77)
  }
 }
 function opening(x:number,y:number,z:number,w:number,h:number,id:number,close:boolean){
  const t=rand(id),lit=t<.115?.15+rand(id+73)*.85:0;
  panel(x,y,z-.036,w,h,glass,.72+.63*rand(id+4),lit);
  if(!close)return;
  const l=x-w/2,r=x+w/2;
  panel(x,y-.09,z-.124,w+.26,.11,sill,.91);
  if(high){
   // Quarter-round fan of stone above selected top-floor casements.
   if(h<1.8&&id%3===0){
    for(let k=0;k<6;k++){
     const rim=(n:number,v:number):P=>[x+Math.cos(n*Math.PI/6)*(w/2+v),y+h+.08+Math.sin(n*Math.PI/6)*(.19+v),z-.112];
     face(rim(k,0),rim(k+1,0),rim(k+1,.108),rim(k,.108),sill,k===3?1.2:.89)
    }
   }
   panel(x,y+h,z-.08,w+.16,.135,sill,.97);
   panel(x,y,z-.062,.06,h,shade,.93);
   panel(x,y+h*.68,z-.068,w,.065,shade);
   for(const a of [l,r])face([a,y,z-.04],[a,y,z-.119],[a,y+h,z-.119],[a,y+h,z-.04],sill,.78);
   if(rand(id+26)>.69){
    panel(x,y+.05,z-.15,w+.09,.046,glass);
    panel(x,y+.43,z-.15,w+.09,.046,glass);
    for(const s of [-.42,-.19,0,.19,.42])panel(x+w*s,y+.07,z-.151,.032,.36,glass)
   }
  }
  if(t>.78){
   const side=rand(id+44)>.5?1:-1,a=x+w*.5*side;
   const b=a+(t>.91?-.32:.45)*w*side;
   const d=z-(t>.91?.49:.23);
   face([a,y,z-.10],[b,y,d],[b,y+h,d],[a,y+h,z-.10],t>.92?0x516461:0x69736e);
   if(high)for(const f of [.12,.28,.44,.60,.76,.92])face([a,y+h*f,z-.12],[b,y+h*f,d-.02],[b,y+h*f+.055,d-.02],[a,y+h*f+.055,z-.12],shade)
  }
 }
 // Eaves, roof pitch and fenestration are independent across the parcels.
 function house(l:number,r:number,z:number,y:number,bays:number,id:number,close:boolean){
  const stone=walls[id%walls.length],w=r-l,m=(r+l)/2;
  const broken=id%3!==1,step=broken?1.33:2.55,rise=broken?2.16:1.45;
  const roof=[0x3c4957,0x535868,0x59646c,slate][id%4];
  panel(m,-6.5,z,w,y+6.5,stone);
  for(const a of [l,r]){
   face([a,-6.5,z],[a,y,z],[a,y,z+8],[a,-6.5,z+8],stone,a===l?.68:.84);
   face([a,y,z],[a,y+rise,z+step],[a,y+rise+.85,z+5],[a,y,z+5],stone,.74);
   face([a,y,z+5],[a,y+rise+.85,z+5],[a,y,z+8],null,stone,.74)
  }
  face([l,y,z],[r,y,z],[r,y+rise,z+step],[l,y+rise,z+step],roof);
  face([l,y+rise,z+step],[r,y+rise,z+step],[r,y+rise+.85,z+5],[l,y+rise+.85,z+5],lead);
  face([l,y+rise+.85,z+5],[r,y+rise+.85,z+5],[r,y,z+8],[l,y,z+8],roof,.77);
  if(close){
   // Narrow service lights on the two exposed returns of the crossing.
   if(id===4||id===5){
    const sign=id===4?1:-1,x=(sign===1?r:l)+sign*.025;
    for(const depth of [1.46,4.35])for(let row=0;row<3;row++){
     const a=y-2.44-2.89*row,b=a+1.5,u=z+depth;
     face([x,a,u],[x,b,u],[x,b,u+.77],[x,a,u+.77],glass,1.04);
     face([x,a,u-.1],[x+sign*.09,a-.1,u-.1],[x+sign*.09,a-.1,u+.87],[x,a,u+.87],sill)
    }
   }
   const pipe=id%2?r-.24:l+.24;
   panel(pipe,-6.46,z-.162,.107,y+6.32,shade);
   if(high){
    panel(pipe-.027,-6.46,z-.171,.024,y+6.31,lead,1.35);
    for(let a=y-.58;a>-6.34;a-=1.73)panel(pipe,a,z-.194,.168,.092,slate);
    for(const side of [l+.18,r-.18])for(let a=y-.75;a>-6.36;a-=.66)
     panel(side,a,z-.026,.34,.326,sill,.84);
    if(broken)for(let k=1;k<w;k++){
     const u=l+k;
     face([u,y,z-.022],[u+.038,y,z-.022],[u+.038,y+rise,z+step-.022],[u,y+rise,z+step-.022],lead,.93)
    }
   }
   ledge(l,r,y-.24,z,.26,.24,sill);
   panel(m,y-.36,z-.014,w,.12,shade,.8);
   if(high)panel(m,y+.012,z-.29,w,.063,lead);
   if(id%3!==0)ledge(l,r,y-3.13,z,.127,.144,sill)
  }else panel(m,y-.17,z-.12,w,.17,sill);
  const pitch=w/bays;
  for(let i=0;i<bays;i++){
   const x=l+pitch*(i+.5);
   if(close&&broken&&(i+id)%2===0)dormer(x,y+.09,z+.031,rand(i+id));
   for(let j=0;j<5;j++){
    const bottom=y-2.37-j*2.88;
    if(bottom< -6.42||(!close&&j>1)||(!close&&!high&&i%2))break;
    if((i===0&&id%5===1&&bays>2)||(id%4===0&&j===1&&i===bays-1))continue;
    opening(x,bottom,z,Math.min(pitch*.53,1.06+.09*(id%3)),j?2.06:1.65,id*53+i*6+j,close)
   }
  }
  for(const s of (id%3===0?[-1,1]:[id%2?1:-1])){
   const x=m+s*w*.343,a=y+rise,h=1.28+rand(id+s)*1.58;
   stack(x,a,z+3.3,.68+.31*rand(id),h,0x85736c);
   if(close||high)for(const u of [-.18,.18])stack(x+u,a+h,z+3.43,.17,.34+.21*rand(u+id),0x6a5551)
  }
 }
 // The envelope is entirely behind the metal rails. Its farthest corner
 // stays within the 85 m gallery lens even from the opposite end.
 const end=45,back=46,top=27;
 panel(0,-6.5,back,2*end,top+6.5,0xffffff,1,-1);
 face([-end,top,4],[end,top,4],[end,top,back],[-end,top,back],0xffffff,1,-1);
 face([-end,-6.5,4],[end,-6.5,4],[end,-6.5,back],[-end,-6.5,back],0x726f6d);
 face([-end,-6.36,14],[end,-6.36,14],[end,-6.36,28],[-end,-6.36,28],0x97918b);
 panel(0,-6.5,14,2*end,.14,shade);
 const front=[
  [-34,-25,19,4.3,3],[-25,-18,18.3,1.7,3],[-18,-9,20,4.7,4],
  [-9,-3.6,20.7,3.6,2],[1.5,11,17.8,2.1,4],[11,17,18.6,4.98,2],
  [17,27,19.1,3.4,4],[29,36,21,2.1,3]
 ];
 front.forEach(([l,r,z,y,n],i)=>house(l,r,z,y,n,i+1,true));
 let l=-44;
 for(let i=0;i<10;i++){
  const r=l+8.8;
  house(l,r,32+3*rand(i),4.1+6.7*rand(i+23),3+i%2,20+i,false);l=r
 }
 for(const s of [-1,1]){
  turn=s;
  panel(25,-6.5,end,42,top+6.5,0xffffff,1,-1);
  house(4,13,35,3.15,3,s+35,true);
  house(13,25,37,5.34,4,s+39,true);
  house(25,36,38,4,4,s+42,false)
 }
 const g=new BufferGeometry();
 g.setAttribute('position',new Float32BufferAttribute(pos,3));
 g.setAttribute('color',new Float32BufferAttribute(rgb,3));
 g.setAttribute('signal',new Float32BufferAttribute(kind,1));
 g.setIndex(index);g.computeBoundingBox();g.computeBoundingSphere();
 return g
}
