import {BufferGeometry,Color,Float32BufferAttribute,Mesh,type Material} from 'three';
import type {Quality} from '../contracts';
import {variation} from '../street/kit';

type Point=[number,number,number];
const iron=0x273138,stone=0xc7b69d,plinth=0x83766a,edge=0xead5b4,shadow=0x453b35;
const paving=.158; // curb_and_forecourt, opposite pavement
const wood=[0x344d46,0x763f2d,0x465460,0x654735,0x423c34];
const leaves=[0x44544b,0x75817a,0x746459,0x47555c,0x677673];

/** Street metres. u runs to the viewer's right, depth toward the street.
 * Each run follows its real sill line on adjoining_houses. No street
 * entrance is playable here. All the leaves and shop doors are closed. */
export function frontage(material:Material,q:Quality){
 const high=q==='high';
 const pos:number[]=[],rgb:number[]=[],relief:number[]=[],ids:number[]=[];
 const dye=new Color();
 let side=0,origin=0,z=22.4;
 function vertex([u,y,d]:Point,x:number,v:number,k:number,s:number){
  if(side)pos.push(side*(origin-d),y,z+side*u);
  else pos.push(origin-u,y,z-d);
  rgb.push(dye.r,dye.g,dye.b);relief.push(x,v,k,s)
 }
 function quad(a:Point,b:Point,c:Point,d:Point,col:number,k=0,s=0){
  dye.setHex(col);
  const i=pos.length/3;
  vertex(a,0,0,k,s);vertex(b,1,0,k,s);vertex(c,1,1,k,s);vertex(d,0,1,k,s);
  ids.push(i,i+1,i+2,i,i+2,i+3)
 }
 function face(u:number,y:number,w:number,h:number,d:number,col:number,k=0,s=0){
  const l=u-w/2,r=u+w/2,t=y+h;
  quad([l,y,d],[r,y,d],[r,t,d],[l,t,d],col,k,s)
 }
 // A front moulding, returned against stone or the board beneath it.
 function stock(u:number,y:number,w:number,h:number,d:number,col:number,b=0,k=0,s=0){
  const l=u-w/2,r=u+w/2,t=y+h;
  face(u,y,w,h,d,col,k,s);
  // Omit tiny end caps on long strips. The dominant
  // returns of the jambs, ledges and display cases keep their depth.
  if(h>.17||w<.23||(high&&h>.072)){
   quad([l,y,b],[l,y,d],[l,t,d],[l,t,b],col);
   quad([r,y,d],[r,y,b],[r,t,b],[r,t,d],col)
  }
  if(w>.23||h<.17||(high&&w>.07)){
   quad([l,t,d],[r,t,d],[r,t,b],[l,t,b],col);
   if(y>paving)quad([l,y,b],[r,y,b],[r,y,d],[l,y,d],col)
  }
 }
 // A row of voussoirs and a recessed glazed fanlight. The two outer
 // jambs just fit the 1.76 m masonry pier between the original windows.
 function entry(u:number,pigment:number,seed:number){
  const h=2.53,r=.69,R=.857,n=high?13:9;
  const pt=(a:number,r:number,d:number):Point=>[u+r*Math.cos(a),h+r*Math.sin(a),d];
  stock(u,paving,1.43,.142,.507,plinth);
  stock(u,.30,1.408,h-.30,.047,shadow);
  for(const f of [-1,1]){
   const x=u+f*.345;
   stock(x,.314,.676,2.158,.075,pigment,.047,11,seed);
   stock(u+f*.775,.158,.166,h-.158,.296,stone);
   stock(u+f*.775,2.423,.198,.105,.335,edge);
   stock(u+f*.775,.158,.191,.384,.346,plinth);
   if(high)stock(u+f*.073,1.19,.048,.129,.139,0xd09c54,.075)
  }
  stock(u,.302,.04,2.21,.102,0x352a23,.047);
  stock(u,2.476,1.39,.062,.143,0x574333,.047);
  for(let i=0;i<n;i++){
   const a=Math.PI*i/n,b=Math.PI*(i+1)/n,d=i===(n-1)/2?.364:.289;
   const col=i%3===0?0xb9a78d:stone;
   const index=pos.length/3;
   dye.setHex(0x454746);
   vertex([u,h,.043],.5,0,14,seed);
   vertex(pt(a,r,.043),.5+.5*Math.cos(a),Math.sin(a),14,seed);
   vertex(pt(b,r,.043),.5+.5*Math.cos(b),Math.sin(b),14,seed);
   ids.push(index,index+1,index+2);
   quad(pt(a,r,d),pt(a,R,d),pt(b,R,d),pt(b,r,d),col);
   quad(pt(a,r,.043),pt(a,r,d),pt(b,r,d),pt(b,r,.043),plinth);
   quad(pt(a,R,d),pt(a,R,0),pt(b,R,0),pt(b,R,d),col);
   if(d>.3){
    quad(pt(a,r,.289),pt(a,R,.289),pt(a,R,d),pt(a,r,d),col);
    quad(pt(b,r,d),pt(b,R,d),pt(b,R,.289),pt(b,r,.289),col)
   }
  }
 }
 function shop(left:number,right:number,pigment:number,seed:number){
  const u=(left+right)/2,w=right-left;
  const split=w>7?3:w>3.3?2:1;
  const width=1.16,clear=(w-.2-width)/split;
  const entrance=seed<.36?0:seed<.73?split:1;
  stock(u,paving,w,3.196,.106,pigment);
  stock(u,paving,w+.065,.141,.252,plinth);
  stock(u,3.032,w+.034,.299,.245,pigment,.106,13,seed);
  stock(u,3.318,w+.142,.081,.376,stone);
  stock(u,2.945,w,.089,.255,pigment,.106);
  let X=left+.1;
  for(let i=0;i<=split+1;i++){
   const last=i===split+1,door=i===entrance;
   stock(X,.295,.152,2.648,.268,pigment,.106);
   if(high){
    stock(X,2.8,.204,.143,.299,0xab8f68,.19);
    stock(X,.299,.177,.421,.302,shadow,.173)
   }
   if(last)break;
   const x=X+.5*(door?width:clear);
   X+=door?width:clear;
   if(door){
    // A single narrow entrance is set back from the display glazing.
    face(x,.306,1.02,2.632,.116,0x302927);
    face(x,.876,.805,1.382,.128,0x403b36,16,seed);
    face(x,2.427,.937,.461,.132,0x49443d,16,seed);
    stock(x,.338,.854,.436,.155,pigment,.112,11,seed);
    stock(x,2.305,1.012,.101,.201,pigment,.106);
    if(high)stock(x+.423,1.17,.068,.14,.203,0xd09f5d,.112);
    continue
   }
   const tint=variation(61*seed+37*i);
   const shutter=tint<.215;
   face(x,.766,clear-.13,2.183,.122,shutter?0x716457:0x374450,shutter?4:12,tint);
   stock(x,.324,clear-.15,.398,.173,pigment,.106,11,seed);
   stock(x,.709,clear-.092,.071,.24,pigment,.106);
   if(!shutter){
    stock(x,2.365,clear-.105,.063,.187,pigment,.106);
    if(high)stock(x,.782,.053,2.157,.183,pigment,.106)
   }
  }
 }
 function shutter(u:number,y:number,f:number,a:number,col:number){
  // A rigid half shutter hinged at the jamb. A few stand partly open.
  const c=f*Math.cos(a),s=Math.sin(a),base=u+f*.513;
  const pt=(x:number,t:number,d:number):Point=>[base+c*x-f*s*d,y+t-.901,s*x+d*Math.cos(a)];
  const a0=pt(0,0,.055),a1=pt(.467,0,.055),a2=pt(.467,1.802,.055),a3=pt(0,1.802,.055);
  const b0=pt(0,0,0),b1=pt(.467,0,0),b2=pt(.467,1.802,0),b3=pt(0,1.802,0);
  if(f>0){quad(a0,a1,a2,a3,col,4,.54);quad(a1,b1,b2,a2,col)}
  else{quad(a1,a0,a3,a2,col,4,.54);quad(b1,a1,a2,b2,col)}
  if(high){
   if(f>0)quad(a3,a2,b2,b3,col);else quad(a2,a3,b3,b2,col)
  }
 }
 function balcony(u:number,y:number,w:number){
  stock(u,y-.14,w+.116,.141,.508,stone);
  stock(u,y+.629,w,.061,.482,iron,.423);
  stock(u,y+.061,w,.052,.483,iron,.425);
  for(let i=1,n=Math.ceil(w/2.6);i<n;i++)stock(u+w*(i/n-.5),y-.398,.15,.258,.407,plinth);
  const bars=Math.ceil((w-.07)/(high?.198:.282));
  for(let j=0;j<=bars;j++){
   const x=u+(w-.07)*(j/bars-.5);
   face(x,y,j%5===0?.056:.036,.63,.452,iron);
   if(high&&j%5===2)face(x,y+.199,.081,.049,.458,iron);
   if(high&&j%5===0)face(x,y+.46,.093,.073,.458,iron)
  }
  for(const f of [-1,1]){
   const x=u+f*(w-.065)/2;
   stock(x,y,.061,.643,.472,iron,.405);
   stock(x,y+.631,.066,.059,.427,iron);
   stock(x,y-.377,.174,.237,.35,plinth)
  }
 }
 // Re-use the established street axes, including the shorter houses,
 // the 3.01 m floors and the transverse end house seen from the curb.
 function upper(u:number,y:number,k:number,rich:boolean){
  const seed=variation(k*177+21);
  const h=side?.85:.915;
  if(rich)stock(u,y-h-.103,1.348,.108,.185,stone);
  else face(u,y-h-.103,1.348,.108,.078,stone);
  if(rich&&high){
   stock(u,y+h+.012,1.252,.121,.132,stone);
   for(const f of [-1,1])face(u+f*.545,y-h,.083,2*h,.018,stone)
  }else face(u,y+h+.012,1.207,.133,.028,stone);
  if(seed<.46||(side&&seed>.91)){
   const pigment=leaves[Math.floor(variation(k)*leaves.length)];
   for(const f of [-1,1]){
    if(seed<.092&&f<0)continue;
    if(rich)shutter(u,y,f,.066+.86*variation(27*k+f)**4,pigment);
    else face(u+f*.753,y-.88,.46,1.76,.036,pigment,4,seed)
   }
  }
 }
 function pavement(l:number,r:number,d:number,end:boolean){
  quad([l,paving,d],[r,paving,d],[r,paving,0],[l,paving,0],0x796c5c,15);
  if(end)face((l+r)/2,0,r-l,paving,d,plinth)
 }
 // The extant pavement stops at 21.805, leaving 59.5 cm of bare road.
 // Carry its exact top level to the house before seating the thresholds.
 pavement(-43,43,.595,false);
 for(let i=-2;i<=2;i++){
  origin=-17.2*i;
  const h=11.32+2.13*Math.cos(i*8.7)-.46*i,rich=Math.abs(i)<=1;
  const cornice=3.498+i*.020,portal=(i===1?-1:i===-1?1:0)*2.74;
  const palette=wood[i+2];
  for(const f of [-1,1]){
   const w=8.595-f*portal-.862,x=portal+f*(.862+w/2);
   stock(x,paving,w,.551,.089,plinth,0,10);
   stock(x,.709,w,.095,.103,stone)
  }
  stock(0,cornice,17.19,.151,.272,stone);
  if(i<2){
   const next=11.32+2.13*Math.cos((i+1)*8.7)-.46*(i+1);
   // A closed party joint instead of a hairline glimpse of sky.
   face(8.60,0,.038,Math.min(h,next)-.135,.021,shadow)
  }
  if(rich){
   stock(0,cornice-.056,17.19,.055,.203,0x897362);
   if(i!==1)stock(0,h-.383,17.19,.142,.241,stone);
   for(const f of [-1,1]){
    stock(f*8.261,.816,.389,h-1.228,.105,stone,0,10);
    if(high&&f>0)stock(f*8.456,paving,.091,h-.339,.219,0x404344)
   }
   entry(portal,i===0?0x663b29:0x434d46,variation(i+32));
   for(const f of [-1,1]){
    // Keep a pair of existing lower lights either side of each entry.
    const x=portal+f*1.37;
    stock(x,.842,1.215,.227,.164,stone);
    stock(x,2.935,1.252,.142,.176,stone);
    const l=f<0?-7.963:portal+2.203,r=f<0?portal-2.203:7.963;
    if(f===1&&i===-1)continue;
    shop(l,r,f<0?palette:wood[i+3],variation(i*65+22*f))
   }
   if(i===0){
    balcony(0,4.108,9.828);
    if(high)for(const f of [-1,1])balcony(f*5.48,7.118,4.13)
   }else if(i===-1)balcony(2.74,4.108,6.928);
   else balcony(-4.11,7.118,7.195)
  }else{
   shop(-7.947,-2.248,palette,variation(i*17));
   stock(portal,paving,1.451,2.876,.318,palette,0,11,variation(i));
  }
  for(let j=0;j<6;j++){
   const u=(j-2.5)*2.74;
   for(let y=5.01,level=1;y<h-1;y+=3.01,level++)
    upper(u,y,i*263+11*j+level,rich)
  }
 }
 // End of the lane. Its five ground lights run across z rather than x.
 // The last 4.2 m already stand on curb_and_forecourt.
 side=1;origin=64+4*Math.cos(5)-5.5;z=14;
 pavement(-8.86,3.595,.927,true);
 stock(-.334,paving,17.062,.604,.183,plinth,0,10);
 stock(-.334,3.47,17.062,.217,.228,stone);
 stock(-.334,9.595,17.062,.153,.22,stone);
 shop(-8.25,-2.29,wood[1],.19);
 stock(1.61,paving,1.83,2.917,.247,wood[0],0,11,.15);
 for(let j=-2;j<=2;j++)for(let y=5.1,l=1;y<13.71;y+=3,l++)
  upper(j*3.4,y,j*92+l,false);
 const g=new BufferGeometry();
 g.setAttribute('position',new Float32BufferAttribute(pos,3));
 g.setAttribute('color',new Float32BufferAttribute(rgb,3));
 g.setAttribute('tenancy',new Float32BufferAttribute(relief,4));
 g.setIndex(ids);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
 const mesh=new Mesh(g,material);
 mesh.name='opposite_joinery';
 mesh.userData={evidence:'invented',basis:'Conjectural closed shopfronts and outer shutters on the existing neighbouring houses'};
 mesh.receiveShadow=true;
 return mesh
}
