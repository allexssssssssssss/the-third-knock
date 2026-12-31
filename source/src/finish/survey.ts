import {SITE} from '../contracts';
/**
 * François Debret, BnF PLANS GF 227, leaf 19 (1821).
 * Read ONLY the Le Peletier half. The right half is rue de Richelieu.
 * Relative positions, not an as-built survey. Map the traced bands to
 * the present stage, pit, balcony rim and 10.3 m chandelier axis.
 */
export type Row={id:number;kind:'stalls'|'pit'|'amphitheatre'|'wing';z:number;start:number;end:number;sag:number;y:number};
export type Cell={row:Row;id:number;x:number;y:number;z:number;yaw:number;w:number;edge:boolean;rightEnd:boolean};
export function ordinate(row:Row,x:number){return row.z-row.sag*(x/row.end)**2}
export const rows:Row[]=[];
const put=(kind:Row['kind'],z:number,start:number,end:number,sag:number,lift:number)=>{
 rows.push({id:rows.length,kind,z,start,end,sag,y:SITE.floor+lift})
};
// The first four short ranks flank the musicians. Two longer divided
// ranks cross behind them, followed by fourteen continuous bench rows.
// Fitted to the 3D stair landings. Retain the traced four lengths,
// module pitch and stable fire/audience indices on each side.
const wingWidths=[.40,.82,1.50,3.35];
const wingEnd=6.06;
for(let i=0;i<4;i++)put('wing',4.46+i*.525,wingEnd-wingWidths[i],wingEnd,.184,0);
put('stalls',6.88,0,6.02,.55,0);
put('stalls',7.54,0,6.09,.59,0);
for(let i=0;i<14;i++){
 const half=[6.31,6.35,6.39,6.41,6.43,6.43,6.43,6.41,6.35,6.29,6.14,5.98,5.66,5.07][i];
 put('pit',8.16+.553*i,0,half,.0226*half*half,i*.014)
}
for(let i=0;i<4;i++)put('amphitheatre',15.98+i*.631,0,[4.01,3.88,3.19,2.58][i],.026*[16,15,10,6.7][i],.33+.155*i);

export const seats:Cell[]=[];
for(const row of rows){
 const n=Math.max(1,Math.round((row.end-row.start)/(row.kind==='pit'?.48:.501)));
 const dx=(row.end-row.start)/n;
 for(const d of [-1,1])for(let i=0;i<n;i++){
  const a=d*(row.start+i*dx),b=a+d*dx;
  const x=(a+b)*.5,z=(ordinate(row,a)+ordinate(row,b))*.5;
  const slope=(ordinate(row,b)-ordinate(row,a))/(b-a);
  seats.push({row,id:seats.length,x,y:row.y,z,w:Math.hypot(dx,dx*slope),yaw:-Math.atan(slope),edge:i===n-1,
   rightEnd:d>0?i===n-1:row.start>0&&i===0})
 }
}

export type Portal={id:string;x:number;z:number;yaw:number;w:number;floor:number;rise:number;key:'rear'|'stairs'|'pit'};
/** Read as routes, not the number or colour of historical door leaves.
 * Positive local Z always leads out of the room. */
export const portals:Portal[]=[{id:'vestibule',key:'rear',x:0,z:18.8,yaw:0,w:1.82,floor:SITE.floor+.59,rise:-.65}];
for(const sign of [-1,1]){
 const a=.761;
 portals.push({id:sign===1?'east-stair':'west-stair',key:'stairs',x:sign*7.12*Math.sin(a),z:10.3+8.5*Math.cos(a),
  yaw:sign*Math.atan2(Math.sin(a)/7.12,Math.cos(a)/8.50),w:1.48,floor:SITE.floor+.18,rise:.69});
 portals.push({id:sign===1?'east-pit':'west-pit',key:'pit',x:sign*7.12,z:5.63,yaw:sign*Math.PI/2,
  w:1.48,floor:SITE.floor,rise:.59})
}
/** A short arm on the two pit jambs that face the orchestra aisle.
 * The glass, cage, console and both stays must move together. */
export const sconceInset=(p:Portal,side:number)=>p.key==='pit'&&side*p.x>0?.112:0;
export const passageTop=(p:Portal)=>p.floor+(p.key==='rear'?2.95:2.65);
export function threshold(p:Portal,u:number,v:number){
 const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
 return {x:p.x+c*u+s*v,z:p.z-s*u+c*v}
}
export function coordinates(p:Portal,x:number,z:number){
 const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
 return {u:(x-p.x)*c-(z-p.z)*s,v:(x-p.x)*s+(z-p.z)*c}
}
