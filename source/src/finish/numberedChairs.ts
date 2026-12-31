import {Stock} from '../stalls/joinery';

type Point=[number,number,number];

// A divided seat in the Orchestre public. Keep each back inside its own
// pair of standards. Across x the unit is the seat pitch. Depth and height
// are metres. The outline, moulding and padded insert are interpretations.
const crest:readonly (readonly [number,number])[]=[
 [0,1],[.52,.966],[.84,.815],[.966,.641],[1,.328],[.947,-.702],
 [.867,-.921],[.60,-.99],[0,-1]
];
const cy=.672;
const carve=([x,y]:readonly [number,number],k:number,depth:number):Point=>[
 .462*x*k,cy+.158*y*k,.169+.018*y*k+depth-.023*x*x*k*k
];
const crownBands=(high:boolean)=>high?[[1,.011],[1,-.013]] as const:[[.931,.025],[1,-.006]] as const;
export function chairBack(frame:Stock,pad:Stock,high:boolean){
 const side=high?crest:crest.filter((_,i)=>i%2===0);
 const border=[...side,...side.slice(1,-1).reverse().map(([x,y])=>[-x,y] as const)];
 const ring=(k:number,depth:number)=>border.map(p=>carve(p,k,depth));
 const crown=crownBands(high).map(([k,d])=>ring(k,d));
 // The outside is walnut. A rounded shoulder rolls forward to the fine
 // gilt fillet, leaving a recessed dark seam around the upholstered pad.
 const rim=high?[ring(.914,.028),...crown,ring(.952,-.024),ring(.909,-.024),ring(.868,-.017)]:
  [...crown,ring(.908,-.021)];
 frame.skin(rim,high?[0x6f3820,0xbb7a3c,0x854225,0xf1b95e,0xc68746,0x371c15]:
  [0x67311a,0xc28246,0x85411f]);
 frame.close([...rim[0]].reverse(),[0,cy,.034+.169],0x754023);
 frame.close(rim[rim.length-1],[0,cy,.158],0x431e17);
 // Upholstery rolls over the edge of the backing. Cap front and reverse
 // separately so both remain closed when the velvet collapses in the fire.
 const face=high?[ring(.855,-.015),ring(.861,-.027),ring(.757,-.041),ring(.44,-.05)]:[ring(.865,-.018),ring(.775,-.041)];
 const weave=([x,y]:Point):[number,number]=>[.5+.746*x,.5+(y-cy)*1.86];
 pad.skin(face,high?[0x8d4737,0xc87c66,0xf5c3a6,0xffd5bd]:[0xbc7762,0xf1b596],weave);
 pad.close([...face[0]].reverse(),[0,cy,.151],0x975445,weave);
 pad.close(face[face.length-1],[0,cy,.12],0xffccb4,weave);
 // Recessed stretcher joins the curved back to the shared stiles. Leave
 // a hand's breadth of air between the lower rail and the seat squab.
 frame.rail([-.504,.552,.163],[.504,.552,.163],.043,.038,0x71391f);
 if(high){
  frame.rail([-.496,.547,.139],[.496,.547,.139],.008,.008,0xc78e51);
  frame.rail([-.08,.679,.206],[.08,.679,.206],.034,.008,0xe6a959);
 }
}

const squab=(high:boolean)=>high?[.384,.004] as const:[.46,.018] as const;
const section=(x:number,bend:number):Point[]=>[
  [x,.384,-.161+bend],[x,.411,-.184+bend],[x,.439-bend*.53,-.169+bend],
  [x,.455-bend*.76,-.108],[x,.46-bend,.07],[x,.442-bend*.5,.15-bend],[x,.388,.152-bend]
 ];
export function chairSeat(pad:Stock,high:boolean){
 const [r,b]=squab(high);
 const core=[section(-r,b),section(0,0),section(r,b)];
 const rings=high?[section(-.46,.022),...core,section(.46,.022)]:core;
 const weave=([x,y,z]:Point):[number,number]=>[.5+x*.72,.5+z*1.82+y-.446];
 const end=([,y,z]:Point):[number,number]=>[.5+z*1.7,(y-.37)*2.21];
 pad.skin(rings,high?[0xaa6150,0xf3bd9e,0xffd1b4,0xf3bd9e,0xaa6150]:
  [0xda9376,0xffccb0,0xda9376],weave);
 pad.close([...rings[0]].reverse(),[-.46,.412,0],0xce8a6d,end);
 pad.close(rings[rings.length-1],[.46,.412,0],0xce8a6d,end)
}

// Probe just the two triangles spanning the selected strip, once per fire
// site. The split diagonal is the one used by Stock.skin. X is measured in
// seat pitches, Y and Z in metres. A bevel is not a horizontal shelf.
export function chairContact(high:boolean,pad:boolean,x:number,z:number){
 let a:Point,b:Point,c:Point,d:Point;
 if(pad){
  const [r,bend]=squab(high);
  const left=x<0?section(-r,bend):section(0,0),right=x<0?section(0,0):section(r,bend);
  a=left[3];b=left[4];c=right[3];d=right[4]
 }else{
  const [u,v]=crest[high?1:2],flank=[Math.sign(x)*u,v] as const;
  const [left,right]=x<0?[flank,crest[0]]:[crest[0],flank];
  const [back,front]=crownBands(high);
  a=carve(left,back[0],back[1]);b=carve(right,back[0],back[1]);
  c=carve(left,front[0],front[1]);d=carve(right,front[0],front[1])
 }
 function face(p:Point,q:Point,r:Point){
  const dx=q[0]-p[0],dz=q[2]-p[2],ex=r[0]-p[0],ez=r[2]-p[2],den=dx*ez-dz*ex;
  const u=((x-p[0])*ez-(z-p[2])*ex)/den,v=(dx*(z-p[2])-dz*(x-p[0]))/den;
  if(u < -1e-7 || v < -1e-7 || u+v>1.0000001)return;
  const dy=q[1]-p[1],ey=r[1]-p[1];
  return {y:p[1]+u*dy+v*ey,sx:(dy*ez-ey*dz)/den,sz:(ey*dx-dy*ex)/den}
 }
 const plane=face(a,b,c)??face(c,b,d);
 if(!plane)throw new Error('Fire site outside chair profile');
 return plane
}
