/** Fixed architecture underneath both surveys. Inspection adds the run's
 * debris. Each room stops at its threshold. The guided route crosses
 * the intervening passage in its own coordinates (see app/ways). */
import {SITE} from '../contracts';
import {coordinates,ordinate,portals,rows,threshold} from '../finish/survey';
import {WING_DEPTHS,WING_W,wingInnerX,BACKDROP_Z,BACKDROP_W} from '../backstage/flats';
import {BENCH_ANCHOR} from '../backstage/bench';
import {stageFloorY} from '../backstage/geom';

export type Floor='house'|'backstage';
type Entry={id:'front'|'east-pit'|'west-pit'|'east-stair'|'west-stair'|'vestibule'|'stage'|'curtain';x:number;z:number;yaw:number};
type Plan={bounds:readonly [number,number,number,number]};
const plans:Record<Floor,Plan>={
 house:{bounds:[-10.76,3.59,10.76,22.44]},
 backstage:{bounds:[-10.65,-23.65,10.65,-.7]}
};
function entrance(id:Exclude<Entry['id'],'front'|'stage'>):Entry{
 const p=portals.find(door=>door.id===id)!;
 // Start between the open leaves, facing in, before the first stair.
 return {id,...threshold(p,0,.82),yaw:-p.yaw}
}
const entries:Record<Floor,readonly Entry[]>={
 house:[
  {id:'front',x:-1.35,z:4.56,yaw:Math.PI-.16},
  entrance('east-pit'),entrance('west-pit'),
  entrance('east-stair'),entrance('west-stair'),entrance('vestibule')
 ],
 backstage:[{id:'stage',x:-1.65,z:-15.18,yaw:Math.PI-.12},{id:'curtain',x:0,z:-3.3,yaw:Math.PI}]
};
export function floorPlan(k:Floor):Plan{return plans[k]}
export function floorEntries(k:Floor):readonly Entry[]{return entries[k]}
export function floorStart(k:Floor):{x:number;z:number;yaw:number}{
 const {x,z,yaw}=entries[k][0]!;
 return {x,z,yaw}
}

const height=1.62;
export function eyeY(k:Floor,x:number,z:number):number{
 if(k==='backstage')return stageFloorY(z)+height;
 // The local +v axis points out through an open door. The first tread
 // begins at 1.155 - 0.35/2, followed by six more at 0.323 m pitch.
 for(const p of portals){
  const {u,v}=coordinates(p,x,z);
  if(Math.abs(u)>p.w*.5||v<-.6)continue;
  const step=Math.min(7,Math.max(0,Math.floor((v-.98)/.323)+1));
  return p.floor+height+p.rise*step/7
 }
 // Top face of raked_boards in finish/parterre.ts. The outer aisle
 // beyond its edge is on the level floor of the auditorium.
 const rake=Math.abs(x)<6.345&&z>=7.58&&z<=15.74 ? .0875+(z-11.66)*.014/.553 : 0;
 return SITE.floor+height+Math.max(0,rake)
}

function house(x:number,z:number){
 const a=Math.abs(x);
 // The centre of the orchestra rail, including the velvet, ends at
 // z=4.02. Its two returns recede by .66 m between |x|=4.35 and 5.80.
 // Stay outside the diagonal cushion and round the end of the FIRST
 // short bench, never between ranks. The return and side aisle overlap.
 if(z<4.18){
  if(a<4.44+(4.18-z)/.445)return false;
  if(z<=3.86&&a<=6.65)return true
 }
 if(z<=6.5&&a<5.8){
  if(z>ordinate(rows[4]!,x)-.425)return false;
  for(let i=0;i<4;i++){
   const r=rows[i]!;
   if(a>r.start-.245&&z>r.z-r.sag-.415)return false
  }
  return true
 }
 for(const p of portals){
  const {u,v}=coordinates(p,x,z);
  if(v>=-.4&&v<=3.59&&Math.abs(u)<p.w/2-(v<1.16 ? .505 : .36))return true
 }
 return aisle(a,z)
}

// Inner/outer edge of the free strip measured against the projected ends of
// the Debret ranks, pilasters, lights, brass ornaments and landing returns.
// Each triple is [z, inner |x|, outer |x|] in metres. Recheck against
// both mesh qualities after set changes.
const profile=[
 [3.59,6.34,6.84],[4.05,6.34,6.84],[4.30,6.34,6.67],
 [4.38,6.34,6.66],[4.66,6.34,6.66],[4.78,6.34,6.68],[4.9,6.34,6.68],[5.18,6.34,6.8],[5.35,6.34,7.02],[5.9,6.34,7.02],
 [6.12,6.34,6.88],[6.22,6.34,6.72],[6.38,6.31,6.63],[6.55,6.30,6.52],
 [6.76,6.34,6.51],[6.9,6.41,6.55],[7.12,6.53,6.84],[7.65,6.62,6.77],
 [8.4,6.66,6.84],[9.5,6.68,6.78],[10.65,6.7,6.83],[11.26,6.67,6.75],
 [11.82,6.6,6.68],[12.36,6.54,6.61],[12.53,6.52,6.6],[13.04,6.4,6.5],
 [13.45,6.21,6.31],[13.64,6.194,6.285],[13.72,6.163,6.24],[13.8,6.08,6.183],[13.88,6.01,6.12],
 [14.3,5.92,6.02],[14.5,5.72,5.91],[14.78,5.31,5.75],[15,5.32,5.63],
 [15.12,5.23,5.49],[15.2,5.07,5.24],[15.42,4.29,5.01],[15.82,4.34,4.94],
 [16.25,4.2,5.3],[16.47,4.3,5.36],[16.61,4.46,5.33]
] as const;
function aisle(a:number,z:number){
 if(a<4.1||z<profile[0][0])return false;
 for(let i=1;i<profile.length;i++){
  const b=profile[i]!;
  if(z>b[0])continue;
  const p=profile[i-1]!,t=(z-p[0])/(b[0]-p[0]);
  return a>=p[1]+(b[1]-p[1])*t&&a<=p[2]+(b[2]-p[2])*t
 }
 return false
}

function backstage(x:number,z:number){
 const a=Math.abs(x);
 // Keep the same space available with and without the stock, pump
 // and windlass. The live trial can change those without moving the eye.
 if(z> -1.92&&a>4.55)return false;
 if(z> -3.08&&a>6.22)return false;
 // At full lean the tall roll sweeps an eye at (-6.219,-2.70), even
 // when the observer stands still and only moves the fire clock.
 // Reserve the entire sweep on either side of B, including the near plane.
 if(x< -5.98&&z> -3.08&&z< -2.40)return false;
 if(z<BACKDROP_Z+.27&&z>BACKDROP_Z-.64&&a<BACKDROP_W/2+.27)return false;
 // The two loft galleries rest on ten posts each. Full-length aisles
 // remain available on both sides of the posts.
 if(Math.abs(a-9.62)<.36&&Math.abs((z+.53)-Math.round((z+.53)/2.51)*2.51)<.37)return false;
 if(x>8.02&&x<9.25&&z> -10.62&&z< -7.98)return false;
 // Bench and adjacent saw horse in the carpenter's rotated coordinates.
 const dx=x-BENCH_ANCHOR.x,dz=z-BENCH_ANCHOR.z,c=Math.cos(BENCH_ANCHOR.yaw),s=Math.sin(BENCH_ANCHOR.yaw);
 const u=dx*c-dz*s,v=dx*s+dz*c;
 if(u> -1.22&&u<2.04&&v>-.75&&v<.85)return false;
 for(let i=0;i<WING_DEPTHS.length;i++){
  const d=WING_DEPTHS[i]!-z;
  if(d<-.27||d>1.96)continue;
  const inner=wingInnerX(i);
  if(d<.55&&a>inner-.3&&a<inner+WING_W+.3)return false;
  const proj=a-(inner+WING_W/2);
  // Union of both rigging layouts. High quality adds a second shoe and
  // a sandbag on the first. The carpenter's bench replaces one brace.
  if(i===3&&x<0){
   if(proj> -1.28&&proj<.96)return false;
   continue
  }
  if(Math.abs(proj+.92)<.4||Math.abs(proj-.78)<.53)return false;
  const bag=x<0?1.16:-.68;
  if(d>1.13&&Math.abs(proj-bag)<.46)return false
 }
 return true
}

export function canStand(k:Floor,x:number,z:number):boolean{
 const b=plans[k].bounds;
 if(!(x>=b[0]&&x<=b[2]&&z>=b[1]&&z<=b[3]))return false;
 return k==='house'?house(x,z):backstage(x,z)
}

type Point=readonly [number,number];
type Lines=readonly (readonly Point[])[];
const empty:Lines=[];

// The last point lies on the centreline of the door passage. Keep these
// corners available to both the printed plan and automated approaches.
const eastBend:readonly Point[]=[
 [4.6,4.3],[5.11,3.982],[5.39,3.814],[5.87,3.73],[6.26,3.73],[6.46,3.81],
 [6.51,4.05],[6.51,4.78],[6.52,4.90],[6.59,5.18],[6.825,5.63]
];
const westBend:readonly Point[]=eastBend.map(([x,z])=>[-x,z]);
export function pitBend(side:-1|1):readonly Point[]{return side<0?westBend:eastBend}

/** A thin route can be narrower than one plan pixel. Preserve the two
 * curves and their door branches independently of raster resolution. */
function guides():Lines{
 const lines:Point[][]=[
  [[-4.6,4.3],[-2.38,5.30],[-1.85,5.78],[0,5.88],[1.85,5.78],[2.38,5.30],[4.6,4.3]]
 ];
 for(const sign of [-1,1] as const){
  const line=[...pitBend(sign)];
  for(const [z,a,b] of profile)if(z>line[line.length-1][1])line.push([sign*(a+b)/2,z]);
  lines.push(line)
 }
 for(const p of portals){
  const start=p.key==='pit'?-.295:p.key==='stairs'?-.06:-.35;
  const path:Point[]=[];
  if(p.key==='stairs')path.push([Math.sign(p.x)*4.83,16.47]);
  for(const v of [start,0,3.54]){
   const {x,z}=threshold(p,0,v);
   path.push([x,z])
  }
  lines.push(path)
 }
 return lines
}

/** Draw the same parabolic centre lines used by the actual benches.
 * The four front ranks have a gap in the middle for the orchestra. */
function ranks():Lines{
 const lines:Point[][]=[];
 for(const row of rows){
  const segment=(lo:number,hi:number)=>{
   const n=Math.max(1,Math.ceil((hi-lo)/.48)),line:Point[]=[];
   for(let i=0;i<=n;i++){
    const x=lo+(hi-lo)*i/n;
    line.push([x,ordinate(row,x)])
   }
   lines.push(line)
  };
  if(row.start===0)segment(-row.end,row.end);
  else{segment(-row.end,-row.start);segment(row.start,row.end)}
 }
 return lines
}
const routes=guides(),benches=ranks();
export function floorGuides(k:Floor):Lines{return k==='house'?routes:empty}
export function floorRowLines(k:Floor):Lines{return k==='house'?benches:empty}
