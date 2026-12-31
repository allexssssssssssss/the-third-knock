import {type Cut, type P,shade,variation} from '../street/kit';

const pavement=.172;
type Run={
 x:number; from:number; to:number; twist:number;
 base:number; lean:number; depth:number;
 // The X of a rib, its broken end Z and signed half-width of the
 // attached sheet (negative toward the arcade). Omit for bare iron.
 feet:[number,number,number?][]
};

// The five old bearings along Z=4.06. A few parts of the burned fascia
// remain long. Adjacent pieces have fallen at different inclinations.
// Match the ribs of torn_shelter above, set half a module off the stones.
const wreck:Run[]=[
 {x:-6.24,from:-7.49,to:-4.98,twist:.339,base:.355,lean:.099,depth:.16,feet:[[-6.76,2.91,-.365],[-5.72,2.39]]},
 {x:-3.12,from:-4.167,to:-2.245,twist:-.34,base:.342,lean:-.103,depth:.143,feet:[[-3.64,3.38,.365],[-2.60,1.76]]},
 {x:0,from:-2.07,to:1.638,twist:.195,base:.427,lean:.099,depth:.175,feet:[[-1.56,2.83,.365],[.52,1.76,-.61]]},
 {x:3.12,from:2.18,to:4.23,twist:-.34,base:.398,lean:-.137,depth:.128,feet:[[2.60,2.62],[3.64,3.18,-.365]]},
 {x:6.24,from:5.11,to:7.42,twist:-.081,base:.381,lean:.125,depth:.151,feet:[[5.72,2.72],[6.76,1.13]]}
];

const bottom=(r:Run,x:number)=>r.base+r.lean*(x-r.x);
const centre=(r:Run,x:number)=>4.06+r.twist*(x-r.x);

// Retain the contact on the paving under a tilted length of timber.
// The fragment's highest possible arris is 1.27 times its nominal rise.
export function headroom(x:number,z:number,radius:number){
 let rise=Infinity;
 for(const r of wreck){
  const a=Math.max(x-radius,r.from),b=Math.min(x+radius,r.to);
  if(a>b||Math.abs(z-centre(r,x))>radius*1.06+.097)continue;
  rise=Math.min(rise,(Math.min(bottom(r,a),bottom(r,b))-pavement-.012)/1.28)
 }
 return rise
}

export function besideRibs(x:number,z:number,radius:number){
 for(const r of wreck)for(const [u,v] of r.feet){
  if(Math.abs(x-u)<.065+radius&&z>v-radius&&z<centre(r,u)+.11+radius)return true
 }
 return false
}

// Join closed cross sections, cut ends following the splinter tips.
// Vertex seams keep sharp changes in finish without material groups.
function sweep(g:Cut,rings:P[][],colours:number[],end:number,folded=false){
 const n=colours.length;
 for(let k=1;k<rings.length;k++){
  const a=rings[k-1],b=rings[k];
  for(let j=0;j<n;j++){
   const i=(j+1)%n;
   g.quad(a[j],a[i],b[i],b[j],colours[j])
  }
 }
 for(const [ring,reverse] of [[rings[0],true],[rings[rings.length-1],false]] as const){
  if(folded){
   for(let i=0;i<n/2-1;i++){
    const [a,b,c,d]=[ring[i],ring[i+1],ring[n-2-i],ring[n-1-i]];
    if(reverse)g.quad(d,c,b,a,end);else g.quad(a,b,c,d,end)
   }
   continue
  }
  const p:P=[0,0,0];
  for(const v of ring)for(let k=0;k<3;k++)p[k]+=v[k]/n;
  for(let j=0;j<n;j++){
   const i=(j+1)%n;
   g.triangle(p,ring[reverse?i:j],ring[reverse?j:i],j%3?end:0x594533)
  }
 }
}

// The shadow in a crease is coloured into the same batch. The tapered
// apron of soot clears the little contact feathers by a fraction of a mm.
function dust(g:Cut,rows:P[][]){
 let prev=-1;
 for(const [i,row] of rows.entries()){
  const start=g.xyz.length/3;
  for(let j=0;j<row.length;j++){
   const edge=!j||j===row.length-1||!i||i===rows.length-1;
   g.vertex(row[j],shade,edge?1.77:.29+.50*variation(17*i+j*43))
  }
  if(prev>=0)for(let j=1;j<row.length;j++){
   g.ids.push(prev+j-1,prev+j,start+j,start+j,start+j-1,prev+j-1)
  }
  prev=start
 }
}

export function fallenCanopy(g:Cut,scatter:(x:number,z:number,tip:number)=>void){
 for(const r of wreck){
  const h=r.depth;
  const along=(x:number,y:number,z:number):P=>[x,bottom(r,x)+y,centre(r,x)+z];
  // A mortised lip, a split along the grain on the inside, one narrow
  // remnant of paint and two split ends with irregular tongues.
  const section=[
   [0,-.079],[.06,-.094],[.48,-.094],[.52,-.079],[.59,-.096],[.83,-.096],
   [1,-.071],[1,.071],[.86,.096],[.74,.096],[.69,.089],[.08,.089],[0,.074]
  ];
  const side=[0x514435,0x443830,0x2e2620,0x6c513b,0x403731,0x947355,
   0x554a3d,0x786248,0xac8559,0x604735,0x433936,0x4a4138,0x302e2d];
  const cut=(x:number,k:number)=>section.map(([y,z],i)=>{
   const split=variation(i*51+x)*.21+(i===3?.145:0);
   return along(x+k*split,y*h,z)
  });
  sweep(g,[cut(r.from,1),cut(r.to,-1)],side,0x956f50);
  const n=Math.ceil((r.to-r.from)/.237);
  dust(g,Array.from({length:n+1},(_,i)=>{
   const x=r.from+(r.to-r.from)*i/n,v=centre(r,x);
   const row=(d:number):P=>[x,.1738,v+d];
   return [row(-.41-.56*variation(i+x)),row(-.15-.17*variation(x)),row(.078),row(.34+.42*variation(2*i-x))]
  }));
  for(const [u,v,lap=0] of r.feet){
   const len=centre(r,u)-v;
   scatter(u,centre(r,u),v);
   // One crumpled, continuous return per seat. Both the heel and the
   // broken-off tail bear flat on the ground. The wide lip at the heel
   // slopes exactly with the remaining underside of the fascia.
   function bent(z:number,y:number,rise:number,w:number){
    const ring=(x:number,t:number):P=>{
     const top=rise?y+rise:bottom(r,u+x);
     return [u+x,y+t*(top-y),centre(r,u+x)+z]
    };
    return [ring(-w,0),ring(w,0),ring(w,.78),ring(.69*w,1),ring(-.76*w,1),ring(-w,.69)]
   }
   const arch=.023+.086*variation(u*19);
   sweep(g,[bent(-len,pavement,.051,.037),bent(-len*.78,pavement,.077,.052),
    bent(-len*.48,pavement+arch,.066,.046),bent(-.187,pavement,.096,.058),
    bent(-.059,pavement,0,.052),bent(.058,pavement,0,.052)],
    [0x282a2c,0x424038,0x77624e,0x525053,0x676262,0x34353a],0x554a41);
   dust(g,[-len-.026,-len*.82,-len*.45,-.17,.03].reverse().map((z,i)=>{
    const p=(x:number):P=>[x,.17347,centre(r,x)+z];
    return [p(u-.084-.105*variation(u-i)),p(u-.037),p(u+.029),p(u+.081+.08*variation(u+i))]
   }));
   // A few ragged pieces of the old covering are still pinned under
   // the iron. Its flat lap is seated on the timber before it buckles.
   const sideOfLap=Math.sign(lap);
   const cap=h+(sideOfLap?.021:0);
   if(sideOfLap){
    const width=Math.abs(lap);
    const panels:P[][]=[];
    for(let i=0;i<=6;i++){
     const x=u+width*(i/3-1),cut=variation(3*i+u),fold=.017+.094*variation(23*u+i);
     const p=(t:number,z:number):P=>along(x,h+t,sideOfLap*z);
     const bind=(y:number)=>[p(y,-.069),p(y,.071),p(y+.032,.201),p(y+fold,.28+cut*.64)];
     const outline=[...bind(0),...bind(.021).reverse()];
     panels.push(sideOfLap<0?outline:[...outline].reverse())
    }
    const slate=sideOfLap<0?[0x28292d,0x353338,0x383739,0x88715d,0x655f57,0x4d5052,0x574f45,0x534943]:
     [0x574f45,0x4d5052,0x655f57,0x88715d,0x383739,0x353338,0x28292d,0x534943];
    sweep(g,panels,slate,0x5e503d,true)
   }
   // A riveted keeper sits on the flat surviving part of the top.
   const strap=(x:number)=>[along(x,cap,-.067),along(x,cap+.024,-.067),along(x,cap+.024,.067),along(x,cap,.067)];
   sweep(g,[strap(u-.084),strap(u+.084)],[0x82766a,0x625d53,0x463d35,0x373538],0x504a43);
   const bolt=(y:number,radius:number)=>Array.from({length:6},(_,i)=>{
    const a=i*Math.PI/3;
    return along(u+Math.cos(a)*radius,cap+y,-Math.sin(a)*radius)
   });
   sweep(g,[bolt(.024,.032),bolt(.045,.021)],[0x76644e,0x7e705d,0x605b56,0x50493d,0x514e49,0x78644c],0x99876f)
  }
 }
}
