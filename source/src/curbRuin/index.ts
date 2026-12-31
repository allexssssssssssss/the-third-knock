import {type Cut,type P,shade,variation} from '../street/kit';
import {besideRibs,fallenCanopy,headroom} from './canopy';

type Pt={x:number;z:number};
type Kind='lime'|'tile'|'brick'|'flake'|'spall';
type Seed=()=>number;
const pavement=.172,railZ=4.06;
const rear=railZ-.206,front=railZ+.206;
const between=(a:number,b:number,t:number)=>a+(b-a)*t;
const distance=(a:Pt,b:Pt)=>Math.hypot(a.x-b.x,a.z-b.z);
function sequence(key:number){
 let i=key*487;
 return ()=>variation(++i)
}

// A shattered ashlar face in plan. Each end loses a different amount
// from the two arrises. Keep a long straight edge on the fired bricks.
function outline(x:number,z:number,w:number,d:number,angle:number,random:Seed,chip:number){
 const c=Math.cos(angle),s=Math.sin(angle);
 const p=(u:number,v:number)=>({x:x+w*u*c-d*v*s,z:z+w*u*s+d*v*c});
 const k=()=>chip*(.12+.83*random());
 return [p(-1+k(),-1),p(1-k(),-1),p(1,-1+k()),p(1,1-k()),
         p(1-k(),1),p(-1+k(),1),p(-1,1-k()),p(-1,-1+k())]
}
function crop(loop:Pt[],side:(p:Pt)=>number){
 const out:Pt[]=[];
 for(let i=0,j=loop.length-1;i<loop.length;j=i++){
  const a=loop[j],b=loop[i],u=side(a),v=side(b);
  if((u<=0)!==(v<=0)){
   const k=u/(u-v);
   out.push({x:between(a.x,b.x,k),z:between(a.z,b.z,k)})
  }
  if(v<=0)out.push(b)
 }
 return out.filter((p,k)=>distance(p,out[(k+1)%out.length])>.001)
}
function centre(p:Pt[]){
 let x=0,z=0;
 for(const v of p){x+=v.x;z+=v.z}
 return {x:x/p.length,z:z/p.length}
}

// The three rings and the sloping cap all project inside a convex cell.
// No billboard, detached lid, or other piece needed as a bearing.
function fragment(g:Cut,o:Pt,loop:Pt[],height:number,kind:Kind,random:Seed){
 const chip=kind==='spall',small=kind==='flake'||chip,brick=kind==='brick';
 const fractured=!small||chip,simple=!g.high&&!small&&(kind!=='lime'||height<.185);
 const n=loop.length;
 const outer=brick?0x875341:kind==='tile'?0xc7b496:random()<.42?0x92816a:0xb0987b;
 const split=brick?0xb37958:random()<.51?0xe9dabd:0xd4c2a4;
 const top=chip&&variation(o.z+o.x*91)<.54?outer:brick?0x8b5d4b:small?split:random()<.45?0x806f5d:outer;
 const coat=random()<.38?outer:split;
 const base=small?.94:brick?.84:.811;
 const bevel=chip?.66+.23*variation(o.z*37+o.x):small?.68:brick?.74:.58+.21*random();
 const slope=(random()-.5)*(brick?.31:.73),swing=(random()-.5)*.33;
 const wear=(chip?.89:1)*(.8+.33*random());
 let w=0,d=0;
 for(const p of loop){w=Math.max(w,Math.abs(p.x-o.x));d=Math.max(d,Math.abs(p.z-o.z))}
 const pin=(p:Pt,k:number,y:number):P=>[between(o.x,p.x,k),y,between(o.z,p.z,k)];
 function plane(p:Pt,k:number){
  const tilt=slope*(p.x-o.x)/w+swing*(p.z-o.z)/d;
  return height*(.85+k*tilt)
 }
 const feet=loop.map(p=>pin(p,base,pavement));
 // On a broken slab each cut reaches a different distance into the face.
 // Keep the crown within its own radial sector, even at acute cut ends.
 const lips=loop.map((p,i)=>{
  const loss=fractured?variation(o.x*19+o.z*73+i*13)**2:0;
  const k=bevel*(1-(chip?.46:.34)*loss);
  return pin(p,k,pavement+plane(p,k)*(1-(chip?.48:.23)*loss))
 });
 const belt=loop.map((p,i)=>pin(p,base-.019*random(),pavement+
  Math.min(plane(p,base),lips[i][1]-pavement)*(brick?.76+.19*random():.34+.56*random())));
 const face=(a:P,b:P,c:P,e:P,col:number,s:number,t:number)=>{
  const l=g.vertex(a,col,s);
  g.vertex(b,col,t);g.vertex(c,col,t);g.vertex(e,col,s);
  g.ids.push(l,l+1,l+2,l,l+2,l+3)
 };
 // A dusty contact feather only centimetres wide. The darker inside
 // rises from the pavement, and fades out before any neighbouring cell.
 if(!small){
  const rim=loop.map(p=>pin(p,1,pavement+.0011));
  const toe=loop.map(p=>pin(p,base,pavement+.0011));
  for(let i=0,j=n-1;i<n;j=i++)face(toe[i],rim[i],rim[j],toe[j],shade,.115,1.58)
 }
 for(let i=0,j=n-1;i<n;j=i++){
  const edge=.79+.29*random();
  if(!small){
   const c=random()<.21?split:outer;
   const edgeColour=random()<.28?outer:coat;
   if(simple)face(feet[j],lips[j],lips[i],feet[i],edgeColour,.23*edge,1.02*edge);
   else{
    face(feet[j],belt[j],belt[i],feet[i],c,.21*edge,.93*edge);
    face(belt[j],lips[j],lips[i],belt[i],edgeColour,.81*edge,1.12*edge)
   }
  }else face(feet[j],lips[j],lips[i],feet[i],outer,.32,.98)
 }
 for(const [points,upper] of [[feet,false],[lips,true]] as const){
  const start=g.xyz.length/3;
  for(const p of points)g.vertex(p,upper?top:outer,upper?wear*(.5+.74*random()):.24);
  if(upper&&fractured){
   const mid=g.vertex([o.x,pavement+(chip?.77:.85)*height,o.z],top,.9*wear);
   for(let i=0,j=n-1;i<n;j=i++)g.ids.push(mid,start+i,start+j)
  }else for(let i=2;i<n;i++)if(upper)g.ids.push(start,start+i,start+i-1);else g.ids.push(start,start+i-1,start+i)
 }
}

// Scatter a small broken-off lip only where it fits beside the main
// footprint. Each group stays inside its original radius and Z interval.
function chips(g:Cut,loop:Pt[],o:Pt,r:number,lo:number,hi:number,random:Seed){
 const parts:{p:Pt;r:number}[]=[];
 const count=Math.min(g.high?5:2,2+Math.floor(random()*6));
 for(let i=0;i<23&&parts.length<count;i++){
  const angle=random()*6.2831853,len=r*(.68+.215*random()),b=r*(.058+.131*random());
  const p={x:o.x+len*Math.cos(angle),z:o.z+len*Math.sin(angle)};
  if(len+b>r||p.z-b<lo||p.z+b>hi||parts.some(t=>distance(p,t.p)<t.r+b+.004))continue;
  if(!loop.some((v,j)=>{
   const w=loop[(j+1)%loop.length];
   return (v.z-w.z)*(p.x-v.x)+(w.x-v.x)*(p.z-v.z)<-distance(v,w)*(b+.003)
  }))continue;
  parts.push({p,r:b});
  const poly=outline(p.x,p.z,.82*b,.46*b,angle*2.31,random,.81);
  const chip=i%3?[poly[0],poly[3],poly[5]]:[poly[0],poly[2],poly[4],poly[6]];
  fragment(g,centre(chip),chip,b*(.19+.59*random()),'flake',random)
 }
}

/** The seventy-five original bearings are retained. Where the former
 * four-sided cones overlapped, split the bed between their centres.
 * Reduce crowns under broken beams, allowing for the bevel and tilt. */
export function curbRuin(g:Cut){
 const occupied:{x:number;z:number;r:number}[]=[];
 for(let i=-7;i<=7;i++){
  const x=i*1.04;
  const row=Array.from({length:5},(_,j)=>({j,z:variation(i*46+j)*5.53+1.16,
   r:.125+.37*variation(j+i),h:.158+.38*variation(j*17+i)})).sort((a,b)=>a.z-b.z);
  for(const [idx,{j,z,r,h}] of row.entries()){
   const rd=sequence(103+(i+7)*5+j),o={x,z};
   const lo=Math.max(.851,idx?(row[idx-1].z+z)/2+.004:0,z>front?front:0);
   const hi=Math.min(idx<4?(row[idx+1].z+z)/2-.004:8,z<rear?rear:8);
   occupied.push({x,z,r});
   const pick=rd(),kind=pick<.25&&r<=.30?'brick':pick<.43?'tile':'lime';
   const a=.69+.15*rd(),b=Math.sqrt(.99-a*a)*(.71+.26*rd());
   const shape=outline(x,z,r*a,r*b,rd()*Math.PI,rd,kind==='brick'?.52:1);
   const hull=crop(crop(shape,p=>lo-p.z),p=>p.z-hi);
   const height=Math.min(headroom(x,z,r),kind==='brick'?.066+.046*rd():kind==='tile'?.042+.085*rd():Math.min(.096+.63*h,1.04*r));
   let main=hull;
   if(r>.22&&rd()<.66){
    // A piece sheared away from the main block. Leave the surviving
    // bearing inside the larger face, with a fresh edge across the bed.
    const angle=rd()*Math.PI*2,c=Math.cos(angle),s=Math.sin(angle);
    const axis=(p:Pt)=>c*(p.x-x)+s*(p.z-z);
    const length=Math.max(...hull.map(axis)),cut=length*(.21+.37*rd());
    if(length>.075){
     const off=crop(hull,p=>cut+.004-axis(p));
     main=crop(hull,p=>axis(p)-cut+.004);
     fragment(g,centre(off),off,height*(.26+.47*rd()),kind==='brick'?'brick':'tile',rd)
    }
   }
   fragment(g,o,main,height,kind,rd);
   if(r>.17)chips(g,hull,o,r,lo,hi,rd)
  }
 }

 // The canopy tore away with some of the stone. Keep the spalls closely
 // grouped at the feet without scattering them onto the open return.
 fallenCanopy(g,(x,z,tip)=>{
  const rd=sequence(Math.round(x*100)+4011);
  let count=g.high?12:8;
  for(let i=0;i<90&&count;i++){
   const r=i<22?.15+.094*rd():.042+.104*rd(),reach=Math.max(2.15,tip);
   const p={x:x+(i%2?-1:1)*(.074+r+rd()*.225),z:between(reach,z+.57,rd())};
   if(besideRibs(p.x,p.z,r)||occupied.some(c=>(c.x-p.x)**2+(c.z-p.z)**2<(c.r+r+.004)**2))continue;
   occupied.push({...p,r});count--;
   const poly=outline(p.x,p.z,.82*r,.556*r,rd()*Math.PI,rd,.95);
   const chipped=r>.138;
   const chip=chipped?[poly[0],poly[1],poly[3],poly[5],poly[6]]:i%3?[poly[0],poly[2],poly[5],poly[6]]:[poly[1],poly[3],poly[6]];
   fragment(g,centre(chip),chip,Math.min(r*(.3+.71*rd()),headroom(p.x,p.z,r)),chipped?'spall':'flake',rd)
  }
 })
}
