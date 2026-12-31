import * as T from 'three';
import {Shop,variation,type Cut,type P} from '../street/kit';
import type {BridgeHalf} from './daybreakMotion';

const iron=0x4b4947,forge=0x786552,ash=0xab967e,oak=0x78624d,coal=0x413834;

// Splintered arrises, eroded faces and pale fibre at a fresh break.
// Section points are shared in space, not in normal, across two faces.
function spar(c:Cut,a:P,b:P,h:number,d:number,col:number,seed:number,broken=false){
 const [x,y,z]=a,dx=b[0]-x,dy=b[1]-y,dz=b[2]-z;
 const length=Math.hypot(dx,dy),nx=-dy/length,ny=dx/length;
 const n=c.high?7:4,bevel=c.high?.32:.40;
 const ends=[[-.5,-bevel],[-.5,bevel],[-bevel,.5],[bevel,.5],[.5,bevel],[.5,-bevel],[bevel,-.5],[-bevel,-.5]];
 let prev:P[]=[];
 for(let i=0;i<=n;i++){
  const ring=ends.map(([u,v],j):P=>{
   const r=variation(331*seed+733*i+29*j);
   const w=i===0||i===n?1:.82+.19*r;
   const t=i/n-(i===n&&broken?Math.min(.22,.136/length)*r:0);
   return [x+t*dx+nx*u*h*w,y+t*dy+ny*u*h*w,z+t*dz+v*d*w]
  });
  for(let j=0;j<8;j++){
   const k=(j+1)%8;
   if(i){
    const stain=.61+.40*variation(seed*184+i*77+j*832);
    const colour=(j===4||j===3)&&stain>.76?ash:col;
    const first=c.vertex(prev[j],colour,stain);
    c.vertex(prev[k],colour,stain*.88);
    c.vertex(ring[k],colour,.62+.32*variation(seed+i*21+j));
    c.vertex(ring[j],colour,stain);
    c.ids.push(first,first+1,first+2,first,first+2,first+3)
   }
   if(i===0)c.triangle(a,ring[k],ring[j],coal);
   if(i===n)c.triangle(b,ring[j],ring[k],broken?(j%2?0xb08c65:0x725441):coal)
  }
  prev=ring
 }
}

/** A seized hauling block on one post. The charred line is jammed into
 * the cheek and tied back to the brace so it moves with the timber. */
function sheave(c:Cut,h:number){
 const x=.77,y=h-.296,r=.154;
 c.box(x,y+.114,.066,.072,.336,.057,iron);
 c.rod([x,y,-.132],[x,y,.008],r,0x483a32,r,c.high?13:9);
 for(const z of [-.151,.008])c.rod([x,y,z],[x,y,z+.024],r+.028,forge,r+.022,c.high?13:9);
 c.rod([x,y,-.178],[x,y,.099],.056,iron,.047,7);
 c.rod([x,y,.084],[x,y,.112],.032,ash,.03,6);
 c.rod([x-r,y,-.063],[.401,.49,.137],.022,0x574539,.02,5);
 c.rod([x+r,y,-.063],[1.14,.61,.126],.023,0x675645,.025,5);
 for(let i=0;i<3;i++){
  const a=.585+i*.037;
  c.rod([1.16,a,.173],[1.16,a+.031,.173],.089,0x836e52,.093,7)
 }
}

/** Coordinates inside the mobile member run from the shoe to the split.
 * The two lower stringers have a common, real bearing along their feet. */
export function spanGeometry(shop:Shop,p:BridgeHalf){
 const c=shop.cut('daybreak_half'),s=p.support.side,L=p.length,k=s<0?7:21;
 for(const z of [-.191,.191]){
  spar(c,[0,.122,z],[L,.122,z],.244,.135,oak,k+(z>0?1:0));
  for(const x of [.17,1.48,2.84])c.box(x,.126,z,.057,.242,.15,iron)
 }
 const count=c.high?11:8;
 for(let i=0;i<count;i++){
  if(i===count-2||s>0&&i===2)continue;
  const seed=variation(i*74+k),x=.16+i*(L-.33)/count;
  c.box(x,.265,0,(L-.48)/count,.062,.53,seed>.57?0x645342:0x887767,0,seed*.078-.039)
 }
 // The missing inner section of the handrail leaves room for the scarf
 // to open. Two quite different silhouettes survive on its two sides.
 const mid=s<0?1.16:1.61,h=s<0?1.29:1.06,last=s<0?2.51:2.14;
 spar(c,[.195,.19,.17],[.22,h+.07,.17],.128,.13,coal,k+1,true);
 spar(c,[mid,.16,.175],[mid-.024,h-.01,.175],.114,.115,oak,k+2,true);
 spar(c,[.20,.32,.152],[mid-.015,h-.145,.152],.106,.10,0x685341,k+3);
 spar(c,[.145,h-.04,.16],[last,h-.19,.16],.137,.15,0x765641,k+4,true);
 if(s<0){
  sheave(c,h);
  spar(c,[mid,h-.17,.175],[2.25,.24,.175],.097,.092,oak,k+5);
  spar(c,[2.29,.20,.18],[2.25,h-.15,.18],.106,.127,coal,k+6);
  spar(c,[.19,.28,-.179],[.44,1.57,-.179],.1,.1,0x665747,k+8,true)
 }else{
  spar(c,[2.21,.23,.15],[2.7,.64,.15],.097,.089,0x766455,k+8,true);
  spar(c,[1.92,.2,-.17],[1.55,.91,-.17],.114,.094,coal,k+9,true)
 }
 // Joint plates and a handful of cut dowels break the plain upper line.
 for(const x of [.222,mid]){
  c.box(x,.368,.236,.135,.251,.029,iron);
  c.box(x,h-.096,.237,.159,.142,.035,forge);
  if(c.high)for(const y of [.31,.43,h-.103])c.rod([x,y,.239],[x,y,.277],.026,0x9b8973,.019,6)
 }
 for(let j=0;j<(c.high?7:3);j++){
  const t=variation(j*139+k);
  c.rod([last-.16,h-.225+.074*t,.14+.087*t],[last+.22*t,h-.289+.175*t,.177],
   .012,0xb28a5f,.003,4)
 }
 // Positive local x points towards the centre until the final reflection.
 // A rounded relief cut keeps both halves apart as the middle sags.
 for(let i=0;i<c.xyz.length;i+=3){
  const y=c.xyz[i+1]=Math.max(0,c.xyz[i+1]);
  c.xyz[i]=-s*Math.min(Math.max(0,c.xyz[i]),Math.sqrt(L*L-y*y));
  c.xyz[i+2]*=.82
 }
 return c.geometry()
}

/** No duplicate fly loft. Four surviving tie points in stage_fly_grid
 * carry two small unmoving iron shoes, even after the timber has gone. */
export function hangerGeometry(shop:Shop,panels:BridgeHalf[]){
 const c=shop.cut('daybreak_hangers');
 for(const {support:s} of panels){
  const {x,y,z}=s.shoe,k=s.side;
  const pin:P=[x+k*.09,y+.14,z];
  c.rod(s.rod.toArray(),[x,y+.67,z],.026,iron,.038,6);
  c.rod([x,y+.67,z],pin,.036,forge,.043,6);
  c.rod(s.stay.toArray(),[pin[0],pin[1],z-.11],.044,0x696055,.033,7);
  c.rod([x,y+.61,z],[pin[0],pin[1],z-.15],.022,0xa19583,.033,6);
  c.box(x+k*.102,y+.141,z,.204,.282,.478,iron);
  c.rod([pin[0],pin[1],z-.29],[pin[0],pin[1],z+.27],.056,forge,.054,8);
  spar(c,[x+k*.205,y+.153,z],[x+k*.82,y+.11,z+.02],.202,.288,0x463a32,65+19*k,true);
  for(let j=0;j<4;j++){
   const v=y+.35+j*.075;
   c.rod([x,v,z],[x,v+.054,z],.063,j%2?oak:coal,.063,7)
  }
 }
 return c.geometry()
}
