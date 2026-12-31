import {BufferGeometry,Color,Float32BufferAttribute,Group,Mesh} from 'three';
import type {Quality} from '../contracts';
import {ATTIC_Z as Z} from '../protection/attic';
import {makeBox,makeStrut,makeCyl,mergeColored,smoothstep,clamp01,tagEvidence} from '../protection/geom';

// A retained pair of knees, two yielding ridge pieces. All dimensions in metres.
// Pivot line through the cheek pins. The coping is the stop, not an animation key.
const X=4.58,Y=20.99,bed=16.71;
const oak=0x6f4d30,light=0x8a613c,iron=0x353b42;
const wood=(x:number,y:number,w:number,h:number,d:number,c=oak,z=Z)=>makeBox(w,h,d,x,y,z,c);
type Point=[number,number,number];

// Continuous end grain across the depth. Both sides use the same torn fibres.
// The millimetre kerf separates the two cut faces even in the unloaded pose.
function split(side:number,high:boolean){
 const xs=high?[.39,.225,.37,.19,.29,.17,.41,.28,.34,.204,.445,.25,.38,.185,.26,.19,.4]:
  [.39,.19,.34,.17,.41,.445,.25,.185,.4];
 const xyz:number[]=[],colors:number[]=[],uv:number[]=[],tint=new Color();
 function quad(a:Point,b:Point,c:Point,d:Point,col:number){
  tint.setHex(col);
  for(const p of side<0?[a,b,c,a,c,d]:[a,c,b,a,d,c]){
   xyz.push(...p);colors.push(tint.r,tint.g,tint.b);
   uv.push(p[0]*.55+p[2]*.24,p[1]*2.5+p[2]*1.35)
  }
 }
 function slice(i:number){
  const z=Z-.12+.24*i/(xs.length-1),x=xs[i]+side*.0005;
  const line=(u:number,y:number):Point=>[u,y,z];
  return [line(side*X,20.65),line(x,20.65),line(x,20.91),line(side*X,20.91)]
 }
 for(let i=1;i<xs.length;i++){
  const a=slice(i-1),b=slice(i);
  for(let k=0;k<4;k++){
   const j=(k+1)%4;
   quad(a[k],a[j],b[j],b[k],k===1?[0xc38547,0xffd38c,0xd8a05c,0x9b6037][i%4]:oak)
  }
  if(i===1)quad(a[3],a[2],a[1],a[0],oak);
  if(i===xs.length-1)quad(b[0],b[1],b[2],b[3],oak)
 }
 // Sapwood streaks on the two exposed edges. These taper back into
 // the bark side, behind the broken lip, clear of the other half.
 for(const face of [-1,1]){
  const start=(face<0?xs[0]:xs[xs.length-1])+side*.001;
  for(let i=0;i<(high?7:4);i++){
   const y=20.67+i*(high?.034:.061),z=Z+face*.1203;
   const length=.047+.112*(.5+.5*Math.cos(i*4.35+face));
   const tip:Point=[start+side*length,y+.012,Z+face*.119];
   const a:Point=[start,y,z],b:Point=[start,y+.011,z];
   tint.setHex(i%2?0xce945c:0xe9b36e);
   for(const p of side*face>0?[a,tip,b]:[a,b,tip]){
    xyz.push(...p);colors.push(tint.r,tint.g,tint.b);uv.push(p[0],p[1])
   }
  }
 }
 const g=new BufferGeometry();
 g.setAttribute('position',new Float32BufferAttribute(xyz,3));
 g.setAttribute('color',new Float32BufferAttribute(colors,3));
 g.setAttribute('uv',new Float32BufferAttribute(uv,2));
 g.computeVertexNormals();
 return g
}

// C67. A pair of forged straps bridges the open scarf without lengthening
// G32's free rafter. They ride with the king post. The lower arris and the
// wider shoulder at the joint stay legible from the low stage viewpoint.
const inner=.1275,outer=.1495;
function cheek(face:number){
 const outline=[
  [-.084,22.042,22.104],[-.057,22.013,22.133],[.075,22.013,22.137],
  [.229,22.069,22.208],[.399,22.079,22.218],[.527,22.018,22.227],
  [.658,21.985,22.220],[.766,21.978,22.189],[.953,21.958,22.108],[.989,21.978,22.067]
 ];
 const positions:number[]=[],colors:number[]=[],uv:number[]=[],tint=new Color();
 const sections=outline.map(([x,lo,hi])=>{
  const at=(y:number,d:number):Point=>[x,y,Z+face*d];
  return [at(lo,inner),at(hi,inner),at(hi,outer-.007),
   at(hi-.007,outer),at(lo+.007,outer),at(lo,outer-.007)]
 });
 function triangle(a:Point,b:Point,c:Point,col:number){
  tint.setHex(col);
  for(const p of face>0?[a,b,c]:[a,c,b]){
   positions.push(...p);colors.push(tint.r,tint.g,tint.b);
   uv.push(p[0]+p[2]*.45,p[1]*.67+p[2])
  }
 }
 const grain=[0x352e29,0x504a40,0x89745b,0x414042,0x74604b,0x363332];
 for(let i=1;i<sections.length;i++){
  const a=sections[i-1],b=sections[i];
  for(let j=0;j<a.length;j++){
   const k=(j+1)%a.length;
   triangle(a[j],a[k],b[k],grain[j]);
   triangle(a[j],b[k],b[j],grain[j])
  }
 }
 const start=sections[0],end=sections[sections.length-1];
 for(let j=1;j<start.length-1;j++){
  triangle(start[0],start[j+1],start[j],iron);
  triangle(end[0],end[j],end[j+1],iron)
 }
 const g=new BufferGeometry();
 g.setAttribute('position',new Float32BufferAttribute(positions,3));
 g.setAttribute('color',new Float32BufferAttribute(colors,3));
 g.setAttribute('uv',new Float32BufferAttribute(uv,2));
 g.computeVertexNormals();
 return g
}

function ridgeSeat(parts:BufferGeometry[],segments:number){
 for(const f of [-1,1]){
  // First attachment bears directly on the old 255 mm iron band. A
  // solid packer takes up the difference over the 205 mm oak insert.
  parts.push(cheek(f),makeCyl(.034,.034,.025,segments,.353,22.174,Z+f*.115,iron,Math.PI/2));
  for(const [x,y] of [[.005,22.074],[.353,22.174],[.790,22.09],[.935,22.041]]){
   // Two shallow crowned pressure buttons per cheek, NOT through-bolts
   // into the moving end. Only their tips reach the 240 mm timber faces.
   if(x>.68)parts.push(makeCyl(0,.036,inner-.12,segments,x,y,Z+f*(inner+.12)/2,iron,-f*Math.PI/2));
   parts.push(makeCyl(.036,.040,.009,segments,x,y,Z+f*(outer+.0045),0x282929,f*Math.PI/2),
    makeCyl(.024,.029,.016,6,x,y,Z+f*(outer+.017),0x937555,f*Math.PI/2))
  }
 }
}

function frame(s:number,high:boolean,feet:BufferGeometry[],straps:BufferGeometry[]){
 const pin=s*X,n=high?12:6;
 // Keep the sill, two post axes, toe straps, plank and outer brace independent
 // of the breaking collar. Cut the seat flush to the existing stone.
 feet.push(wood(s*6.55,18.3825,.28,3.345,.28),
  wood(s*8.95,18.0825,.26,2.745,.26),
  makeStrut(s*8.95,18.2,Z,s*6.55,19.85,Z,.18,.18,light),
  wood(s*7.80,16.76,2.45,.10,.56,light,Z-.1),
  makeStrut(s*9.3,19.35,Z,s*5.01,20.66,Z,.28,.24,oak),
  makeStrut(s*6.55,18.6,Z,s*5.05,20.63,Z,.20,.18,light));
 for(const y of [16.82,19.95])straps.push(wood(s*6.55,y,.32,.08,.32,iron));
 // Two iron cheeks straddle the sweep. Pin and washers stay on the bearing.
 for(const face of [-1,1]){
  const z=Z+face*.14;
  straps.push(makeStrut(s*5.16,20.61,z,pin,Y,z,.24,.034,iron),
   makeCyl(.074,.074,.055,n,pin,Y,Z+face*.154,0x92745a,Math.PI/2),
   makeCyl(.05,.05,.04,6,s*5.16,20.61,Z+face*.16,0x675847,Math.PI/2))
 }
 straps.push(makeCyl(.043,.043,.29,n,pin,Y,Z,iron,Math.PI/2),
  makeCyl(.04,.04,.3,n,s*5.16,20.61,Z,iron,Math.PI/2));
 const tie=split(s,high);
 // Leave the slipping end short of the king post: its lower corner
 // otherwise sweeps across the long fibres at one third of the fall.
 const parts=[tie,wood(pin,20.955,.15,.176,.214,light),makeStrut(pin,20.81,Z,s*(s<0?.20:.68),22.12,Z,.28,.24,oak)];
 if(s<0){
  parts.push(wood(0,21.48,.24,1.32,.22,light),
   wood(-.115,22.07,.42,.14,.255,iron),wood(.15,22.18,.79,.10,.205,light),wood(0,20.82,.3,.34,.28,iron));
  for(const f of [-1,1])for(const y of [20.74,20.91])
   parts.push(makeCyl(.042,.042,.034,n,0,y,Z+f*.156,0x95785d,Math.PI/2));
  ridgeSeat(parts,n)
 }
 // Localise once. Stop at the first corner touching the horizontal bed.
 const g=mergeColored(parts);g.translate(-pin,-Y,-Z);
 const p=g.attributes.position;
 let angle=Math.PI/2;
 for(let i=0;i<p.count;i++){
  const dx=-s*p.getX(i),dy=-p.getY(i),r=Math.hypot(dx,dy);
  if(r>=Y-bed&&dx>0)angle=Math.min(angle,Math.asin((Y-bed)/r)-Math.atan2(dy,dx))
 }
 return {g,angle}
}

type Driver={apply(fallRoof:number,visible:boolean):void;dispose():void};
const installed=new WeakMap<Group,Driver>();
export function createLoftFailure(openGroup:Group,quality:Quality):Driver{
 const current=installed.get(openGroup);
 if(current)return current;
 const old=openGroup.getObjectByName('attic_open_trusses');
 const band=openGroup.getObjectByName('attic_open_iron');
 if(!(old instanceof Mesh))return {apply(){},dispose(){}};
 const original=openGroup.children.map(o=>({o,visible:o.visible}));
 const feet:BufferGeometry[]=[],straps:BufferGeometry[]=[];
 const high=quality==='high',left=frame(-1,high,feet,straps),right=frame(1,high,feet,straps);
 const root=new Group();root.name='loft_failure';
 const beam=(g:BufferGeometry,x:number,name:string)=>{
  const m=new Mesh(g,old.material);m.position.set(x,Y,Z);m.name=name;root.add(m);return m
 };
 const a=beam(left.g,-X,'loft_left_collar'),b=beam(right.g,X,'loft_right_collar');
 if(!(band instanceof Mesh))feet.push(...straps);
 else{
  const m=new Mesh(mergeColored(straps),band.material);
  m.name='loft_pin_plates';root.add(m)
 }
 const fixed=new Mesh(mergeColored(feet),old.material);
 fixed.name='loft_bearings';root.add(fixed);
 tagEvidence(root,'Invented fracture of the open A7 tie, arrested on the proscenium coping.');
 openGroup.add(root);
 const pos=openGroup.position.clone(),rot=openGroup.quaternion.clone();
 let visible=openGroup.visible,dead=false,owned=false;
 function apply(raw:number,on:boolean){
  if(dead)return;
  // Save the host pose when equipment.apply has supplied one.
  if(!owned||openGroup.position.lengthSq()||openGroup.quaternion.w!==1||!on||raw===0){
   pos.copy(openGroup.position);rot.copy(openGroup.quaternion);visible=openGroup.visible
  }
  openGroup.visible=on;root.visible=on;owned=on;
  old!.visible=false;if(band)band.visible=false;
  if(!on)return;
  openGroup.position.set(0,0,0);openGroup.rotation.set(0,0,0);
  const f=clamp01(raw),give=.003*smoothstep(0,.105,f);
  b.rotation.z=give+(right.angle-.003)*smoothstep(.105,.795,f);
  a.rotation.z=-(give+(left.angle-.003)*smoothstep(.244,.985,f))
 }
 function dispose(){
  if(dead)return;
  dead=true;installed.delete(openGroup);
  openGroup.remove(root);
  for(const m of root.children)if(m instanceof Mesh)m.geometry.dispose();
  for(const {o,visible:v} of original)o.visible=v;
  openGroup.position.copy(pos);openGroup.quaternion.copy(rot);openGroup.visible=visible
 }
 root.visible=false;
 const driver={apply,dispose};installed.set(openGroup,driver);return driver
}
