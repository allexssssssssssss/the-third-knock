import {Stock} from '../stalls/joinery';
import type {Cell} from './survey';
import {burnSite} from '../benchfire/kindling';
import {chairContact} from './numberedChairs';

type Pt=[number,number,number];
// Upholstered divisions on the continuous pit rail. The shared stiles,
// low rail and foot centres stay on Debret's curved ranks. The relief,
// piping and the choice of fabric are an interpretation, not a survey.
const cy=.677;
const crown=[[0,.869],[.128,.866],[.237,.855],[.333,.833],[.4,.796],[.437,.753],[.45,.701]] as const;
const side=[[.442,.630],[.412,.579],[.338,.543],[.214,.530],[0,.525]] as const;
const profile=[...crown,...side];
const section=[...profile,...profile.slice(1,-1).reverse().map(([x,y])=>[-x,y] as const)];

export const flatEnd=.392;
export function pitContact(lx:number,isPad=false,lz=0){
 if(isPad)return {y:.451+.005*(lz+.142)/.261,sx:0,sz:.005/.261,
  spreadX:flatEnd-Math.abs(lx)-.001,spreadZ:Math.min(.119-lz,lz+.142)-.004};
 const x=Math.abs(lx);
 for(let i=1;i<crown.length;i++){
  const [a,ay]=crown[i-1],[b,by]=crown[i];
  if(x>b)continue;
  const slope=(by-ay)/(b-a);
  // A flame's base sits on one flat tangent between neighbouring
  // profile knots. Near a joint allow at most 2 mm of extra run in
  // pitch coordinates before the next face changes the slope.
  return {y:ay+slope*(x-a),sx:slope*Math.sign(lx),sz:0,
   spreadX:Math.min(.045,Math.min(x-a,b-x)+.002),spreadZ:.0045};
 }
 throw new RangeError('Fire site outside the curved back')
}

export function contactY(cell:Cell){
 const {lx,lz,isPad}=burnSite(cell);
 if(cell.row.kind==='wing'||cell.row.kind==='stalls')return chairContact(true,isPad,lx,lz).y;
 return pitContact(lx,isPad,lz).y;
}

export function pitBack(stock:Stock,high:boolean){
 const border=high?section:section.filter((_,i)=>i<=6||i>=section.length-6||i===8||i===11||i===14);
 const point=(x:number,y:number,d:number):Pt=>[x,y,.169+.116*(y-cy)-.081*x*x+d];
 const ring=(k:number,d:number)=>border.map(([x,y])=>point(x*k,cy+k*(y-cy),d));
 // The top ribbon spans both ignition points, including the lower
 // resolution version. Keep its whole upper surface planar between knots.
 const rim=high?[ring(.903,.022),ring(.969,.029),ring(1,.022),ring(1,-.021),ring(.947,-.026),ring(.882,-.018)]:
  [ring(.904,.022),ring(1,.022),ring(1,-.021),ring(.882,-.018)];
 // A section coordinate across the moulding, from back to front.
 // The grain runs around each bent piece of walnut, never across the crest.
 const track=new Map<Pt,number>();
 const band=high?[0,.133,.233,.738,.878,1]:[0,.233,.738,1];
 rim.forEach((r,i)=>{for(const p of r)track.set(p,band[i])});
 stock.skin(rim,high?[0x703b20,0xe09e53,0xb26839,0xb37840,0xe5ad65,0x623118]:
  [0x88502a,0xd89755,0xb27744,0x78381c],p=>[-6,track.get(p)!]);
 stock.rail([-.502,.572,.157],[.502,.572,.157],.043,.035,0x592c1a);
 // The face and reverse must read from the stage and the rear stalls.
 // A raised welt with a recessed saddle separates the velvet and walnut.
 // The radial value is kept independent of the vertex colour.
 for(const dir of [-1,1]){
  const slit=dir<0?.002:.004;
  const shape=high?[[.914,.016],[.856,.028],[.786,.034],[.48,.044]]:
    [[.914,.016],[.848,.029],[.69,.038]];
  const skin=shape.map(([k,d])=>ring(k,dir*(d+slit)));
  const radial=new Map<Pt,number>();
  skin.forEach((r,i)=>{for(const p of r)radial.set(p,shape[i][0])});
  // The guide coordinates are decoded by the same shader as the frame,
  // avoiding a separate draw per row. All material is bound to one pose.
  const map=(p:Pt):[number,number]=>[10+p[0],radial.get(p)??0];
  stock.skin(skin,high?[0x88553d,0xf7deb4,0xe3b397,0xf3cfb3]:
   [0x765334,0xecc381,0xf9d8ae],map);
  stock.close(skin[skin.length-1],point(0,cy,dir*.047),0xf3c7ad,map)
 }
}
