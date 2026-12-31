import * as T from 'three';
import type {Quality} from '../contracts';
import {HOSE_END} from '../brigade';
import {jets} from '../street/street';
import {arcPoint} from './streams';
import {lightCrew,type Response} from './brigadeLight';
import {seeded} from './math';

export const pumpSite=[9.45,0,12.52] as const;
export const streetSocket=[13,.069,12.387] as const;
const vec=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);
const jet=jets[1];
const mouth=vec(...jet.start);
const aim=vec(...arcPoint(jet,1,.0001)).sub(mouth).normalize();
const onRail=(y:number)=>12.64-(y-.06)*(12.64-.604)/(13.54-.06);
const collar=(y:number)=>vec(12.591,y,onRail(y)-.088);

export function tagOutside(o:T.Object3D,name:string,basis:string){
 o.name=name;
 o.userData={evidence:'invented',basis};
}

// One linen delivery line. The existing street coupling is used as the
// branch fitting at the foot of the existing ladder. Continue up the free
// outside of its left rail and tangent to the published jet, not a new arc.
export function route(){
 const tail=vec(...pumpSite).add(vec(...HOSE_END)),tap=vec(...streetSocket);
 const ground=new T.CatmullRomCurve3([
  tail,tail.clone().add(vec(.011,0,-.147)),vec(9.562,.049,8.627),
  vec(9.912,.048,8.557),vec(10.72,.047,8.784),vec(11.43,.048,9.311),
  vec(12.27,.048,9.781),vec(12.803,.049,10.67),vec(12.935,.048,11.47),
  vec(13,.052,12.177),tap
 ]);
 const lift=new T.CatmullRomCurve3([
  tap.clone().add(vec(0,0,.081)),vec(12.936,.174,12.28),vec(12.801,.279,12.203),
  collar(.52),collar(1.83),collar(5.3),collar(8.84),vec(12.542,9.464,4.025),
  vec(12.677,9.708,3.782),vec(12.932,9.887,3.614),vec(13.159,10.021,3.45),
  mouth.clone().addScaledVector(aim,-.316).add(vec(0,0,-.104))
 ]);
 return {ground,lift};
}

type Roads=ReturnType<typeof route>;
function makeLine(q:Quality,cue:Response,roads:Roads){
 const high=q==='high';
 const pos:number[]=[],normal:number[]=[],colour:number[]=[],uv:number[]=[],idx:number[]=[];
 const direction=vec(0,1,0),c=new T.Color();
 const {ground,lift}=roads;
 const feedLength=ground.getLength(),riseLength=lift.getLength();
 function add(geo:T.BufferGeometry,tone:number,bronze:boolean,up:boolean){
  const a=geo.getAttribute('position'),n=geo.getAttribute('normal'),t=geo.getAttribute('uv');
  const base=pos.length/3;c.set(tone);
  for(let j=0;j<a.count;j++){
   pos.push(a.getX(j),a.getY(j),a.getZ(j));
   normal.push(n.getX(j),n.getY(j),n.getZ(j));
   const seam=bronze?1:.93+.07*Math.cos(6.283*t.getY(j));
   colour.push(c.r*seam,c.g*seam,c.b*seam);
   // Physical metres along the line. Offset the riser by eight to
   // gate it with the ladder and restore the distance in the vertex shader.
   uv.push(bronze?1:0,up?8+feedLength+t.getX(j)*riseLength:t.getX(j)*feedLength);
  }
  const ix=geo.index!;
  for(let j=0;j<ix.count;j++)idx.push(ix.array[j]+base);
  geo.dispose();
 }
 function brass(a:T.Vector3,b:T.Vector3,r:number,s=r,col=0xbe8b47,up=true){
  const delta=b.clone().sub(a),len=delta.length(),mid=a.clone().lerp(b,.5);
  const g=new T.CylinderGeometry(s,r,len,high?12:8);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(direction,delta.normalize()));
  g.translate(mid.x,mid.y,mid.z);
  add(g,col,true,up);
 }
 add(new T.TubeGeometry(ground,high?68:42,.0435,high?10:7,false),0xa18c70,false,false);
 const segments=high?152:96;
 add(new T.TubeGeometry(lift,segments,.0435,high?10:7,false),0x96866d,false,true);

 // The connector already on G8's pavement runs in Z from 12.387 to 12.64.
 // Seat the rising elbow into its side without extending the old hose twice.
 brass(vec(13,.082,12.466),vec(12.961,.152,12.349),.058,.056,0x9c7044);
 // Clamp around the actual polygonal tube, including both bends.
 const stations=lift.getSpacedPoints(segments);
 for(const y of [.88,2.73,4.72,6.48,8.45,9.54]){
  const i=stations.findIndex(p=>p.y>=y);
  const p=stations[i-1].clone().lerp(stations[i],.5);
  const axis=stations[i].clone().sub(stations[i-1]).normalize();
  brass(p.clone().addScaledVector(axis,-.026),p.clone().addScaledVector(axis,.026),.051,.051,0xa3733c);
  brass(p,vec(12.726,p.y,onRail(p.y)),.019,.027,0x634734);
 }

 // Short tapered lance. Its lip is the first sample of the existing stream.
 const at=(d:number)=>mouth.clone().addScaledVector(aim,-d);
 const rear=at(.316).add(vec(0,0,-.104));
 brass(rear.clone().add(vec(0,-.029,.008)),rear.clone().add(vec(0,.033,-.004)),.064,.056,0xad7840);
 brass(rear,at(.14),.056,.048,0xddac56);
 brass(at(.153),at(.049),.049,.037,0xddac56);
 brass(at(.056),at(0),.046,.043,0xf7c577);
 brass(rear.clone().lerp(at(.14),.56),vec(13.274,10.36,onRail(10.36)),.016,.026,0x604331);

 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colour,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(idx);g.computeBoundingSphere();
 const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.53});
 lightCrew(m,cue,true);
 const hose=new T.Mesh(g,m);
 tagOutside(hose,'street_delivery_linen','Invented hose, lashings and lance between the pump and G8 jet 1');
 hose.receiveShadow=true;
 return hose;
}

// A transparent film leaves the original cobblestone joints visible.
// A narrow strip against the line is included in the same geometry.
function makeWet(q:Quality,cue:Response,roads:Roads){
 const xyz=[6.57,.0016,8.35,6.57,.0016,15.36,13.985,.0016,8.35,13.985,.0016,15.36];
 const uv=[0,0,0,0],idx=[0,1,2,2,1,3];
 const n=q==='high'?60:42;
 const curves=[roads.ground,new T.CatmullRomCurve3([
  vec(9.41,.05,11.56),vec(9.51,.05,11.10),vec(9.47,.05,10.78),
  vec(9.37,.05,10.34),vec(9.50,.05,9.84),vec(9.43,.05,9.30),roads.ground.points[0]
 ])];
 for(const path of curves){
  for(let i=0;i<=n;i++){
   const p=path.getPointAt(i/n),d=path.getTangentAt(i/n),j=xyz.length/3;
   for(const s of [-1,1]){
    xyz.push(p.x+s*.104*d.z,.0027,p.z-s*.104*d.x);
    uv.push(2+s);
   }
   if(i<n)idx.push(j,j+2,j+1,j+2,j+3,j+1);
  }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
 geo.setAttribute('contact',new T.Float32BufferAttribute(uv,1));geo.setIndex(idx);
 const mat=new T.ShaderMaterial({
  uniforms:{waterCue:cue},transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
  vertexShader:`
   attribute float contact;
   varying vec2 groundP;
   varying float narrow;
   void main(){
    narrow=contact;
    groundP=position.xz;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }
  `,
  fragmentShader:`
   varying vec2 groundP;
   varying float narrow;
   uniform vec4 waterCue;
   float fleck(vec2 p){
    vec3 g=fract(p.xyx*.1031);
    g+=dot(g,g.yzx+33.33);
    return fract((g.x+g.y)*g.z);
   }
   float grain(vec2 p){
    vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(fleck(i),fleck(i+vec2(1,0)),f.x),mix(fleck(i+vec2(0,1)),fleck(i+1.),f.x),f.y);
   }
   void main(){
    if(narrow>.5){
     gl_FragColor=vec4(.008,.006,.004,waterCue.x*(1.-smoothstep(.12,.99,abs(narrow-2.)))*.71);
     return;
    }
    vec2 p=groundP-vec2(9.45,12.52);
    vec2 r=(groundP-vec2(10.1,11.81))*vec2(.31,.316);
    float n=grain(p*vec2(3.7,4.3))*.42+grain(p*vec2(1.9,2.7))*.58;
    float film=(1.-smoothstep(.39,.94,length(r)+.27*(n-.5)));
    if(film<.002)discard;
    float t=waterCue.w;
    vec2 view=normalize(cameraPosition.xz-groundP+vec2(.0001));
    // The same stagger and irregular joints as the street pavement.
    vec2 cell=groundP*vec2(2.7,4.9);
    cell+=.042*vec2(grain(cell*.93),grain(cell*2.76));
    cell.x+=.5*mod(floor(cell.y),2.);
    vec2 edge=abs(fract(cell)-.5);
    float inset=min(edge.x,edge.y);
    float joints=1.-smoothstep(.34,.519,max(edge.x,edge.y)+.20*inset*inset);
    float jitter=grain(p*vec2(17.7,46.)+vec2(.0,sin(t*2.3)*.071));
    float flash=pow(max(0.,dot(view,normalize(groundP-vec2(8.05,7.92)))),12.);
    float glint=pow(max(0.,dot(view,normalize(groundP-vec2(12.35,8.03)))),13.);
    float ripple=length((p-vec2(.48,.44))*vec2(1.,1.28));
    float ring=1.-smoothstep(.005,.035,abs(ripple-.39*fract(t)));
    float shine=(.09+.91*joints)*(.17+.99*jitter);
    float warm=(.57*flash+.25*glint)*shine+.19*ring*waterCue.y;
    vec3 light=vec3(.136,.186,.241)*(.36+.47*jitter)+vec3(1.29,.441,.119)*warm*waterCue.z;
    float alpha=.43*waterCue.x*film*(.72+.28*waterCue.y)*(.54+.85*n);
    // Mirror just the luminous front. Keep the central carriage shadow.
    light*=.32+.68*smoothstep(.31,1.02,length(p*vec2(.78,1.)));
    gl_FragColor=vec4(light,alpha);
   }
  `
 });
 const film=new T.Mesh(geo,mat);
 tagOutside(film,'street_pump_runoff','Invented wet paving and soft contact under the delivery hose');
 film.renderOrder=-3;
 return film;
}

function makeDrops(q:Quality,cue:Response){
 const rand=seeded(3105),p:number[]=[],seed:number[]=[];
 const count=q==='high'?51:26;
 for(let i=0;i<count;i++){
  const side=i%2?1:-1;
  if(i%4===0)p.push(13.03,.136,12.459);
  else if(i%4===1)p.push(9.45,.102,8.93);
  else p.push(9.45+side*(.23+.32*rand()),.727,12.84);
  seed.push(rand(),.18+.48*rand(),.04+.24*rand(),.25+.61*rand());
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setAttribute('scatter',new T.Float32BufferAttribute(seed,4));
 g.computeBoundingSphere();g.boundingSphere!.radius+=1;
 const m=new T.ShaderMaterial({uniforms:{waterCue:cue},transparent:true,depthWrite:false,
  vertexShader:`
    uniform vec4 waterCue;attribute vec4 scatter;
    varying float alpha;
    void main(){
     float u=fract(waterCue.w-scatter.x*.26);
     float duration=position.y>.6?.443:.20;
     float dt=min(1.,u/duration)*duration;
     vec3 a=position;
     a.x+=dt*(scatter.y-.42);
     a.z+=dt*(.31+scatter.z);
     a.y+=.53*dt-4.905*dt*dt;
     vec4 eye=modelViewMatrix*vec4(a,1.);
     gl_Position=projectionMatrix*eye;
     gl_PointSize=clamp((5.1+scatter.w*3.)/max(1.,-eye.z),.87,2.33);
     alpha=waterCue.x*waterCue.y*scatter.w*(1.-smoothstep(duration-.081,duration,u));
    }`,
  fragmentShader:`
    varying float alpha;
    void main(){
     vec2 p=gl_PointCoord*2.-1.;
     gl_FragColor=vec4(.96,.81,.66,alpha*(1.-smoothstep(.05,1.,dot(p,p))));
    }`
 });
 const drops=new T.Points(g,m);
 tagOutside(drops,'street_pump_drops','Invented rhythmic overflow and fine droplets at the couplings');
 drops.renderOrder=7;
 return drops;
}

export function outfit(q:Quality,cue:Response){
 const roads=route();
 const line=makeLine(q,cue,roads),wet=makeWet(q,cue,roads),drops=makeDrops(q,cue);
 return {line,wet,drops,dispose(){
  for(const o of [line,wet,drops]){
   o.removeFromParent();o.geometry.dispose();o.material.dispose();
  }
 }};
}
