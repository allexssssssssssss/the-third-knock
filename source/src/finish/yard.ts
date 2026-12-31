import * as T from 'three';
import {seeded} from '../director/math';
import {type Quality,SITE} from '../contracts';
import {member,racks,yardPoint} from './racks';
import {registerStock,yardMaterial} from './yardMaterials';

const {PI}=Math;
const f=SITE.floor;
const turn=new T.Euler(),rotation=new T.Quaternion(),p=new T.Vector3(),s=new T.Vector3();
const pigment=new T.Color();
type Colour=number|string|T.Color;

/** Thin timbers and stencilled assembly marks share instanced drawing calls.
 * Everything is built just once, on the first visit to the optional salvage yard. */
class Joiner {
 poses:T.Matrix4[]=[];
 colours:T.Color[]=[];
 add(x:number,y:number,z:number,w:number,h:number,d:number,colour:Colour,yaw=0,pitch=0,roll=0){
  turn.set(pitch,yaw,roll,'YXZ');rotation.setFromEuler(turn);
  this.poses.push(new T.Matrix4().compose(p.set(x,y,z),rotation,s.set(w,h,d)));
  this.colours.push(pigment.set(colour).clone())
 }
 finish(name:string,geometry:T.BufferGeometry,mat:T.Material,shadow:boolean){
  const mesh=new T.InstancedMesh(geometry,mat,this.poses.length);
  mesh.name='dismantled_'+name;
  this.poses.forEach((pose,i)=>{mesh.setMatrixAt(i,pose);mesh.setColorAt(i,this.colours[i])});
  mesh.castShadow=shadow;mesh.receiveShadow=shadow;mesh.computeBoundingSphere();
  return mesh
 }
}
function stencil(marks:Joiner,stakes:Joiner){
 const numbers=['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'];
 for(const [n,[,,r]] of racks.entries()){
  for(let k=0;k<12;k++){
   const u=(k%3-1)*.54,y=.14+.39*Math.floor(k/3)+.16;
   const label=numbers[k];
   for(const sign of [1,-1]){
    const a=r+(sign>0?0:PI);
    const dab=(x:number,dy:number,w:number,l:number,rho=0)=>
     marks.add(...yardPoint(n,u+x*sign,y+dy,sign*(member[2]/2+.0012)),w,l,.0025,0x382215,a,0,rho);
    const spacing=.065;
    [...label].forEach((letter,i)=>{
     const u=(i-(label.length-1)/2)*spacing;
     if(letter==='I'){
      dab(u,0,.012,.109,-.035);dab(u,.052,.034,.009);dab(u,-.052,.034,.009)
     }else if(letter==='X'){dab(u,0,.013,.116,.45);dab(u,0,.013,.116,-.45)}
     else {dab(u-.013,0,.012,.113,.245);dab(u+.013,0,.012,.113,-.254)}
    });
    // Small tally identifying the original row of the theatre.
    for(let j=0;j<=n;j++)dab(-.177+j*.017,.108,.006,.041,-.28);
   }
   for(const z of [-1.54,1.54]){
    stakes.add(...yardPoint(n,u,y+.16,z),.041,.003,.045,0x5c3c2c,r);
    stakes.add(...yardPoint(n,u,y+.163,z),.028,.003,.032,0xa7774d,r)
   }
  }
 }
}
function enclosure(join:Joiner){
 const rng=seeded(1821);
 for(let side=0;side<4;side++){
  const a=side*PI*.5,run=side%2?38:29,distance=side%2?14.5:19;
  const place=(x:number,y:number,z:number,w:number,h:number,d:number,color:Colour,roll=0)=>
   join.add(x*Math.cos(a)+(z-distance)*Math.sin(a),f+y,6+(z-distance)*Math.cos(a)-x*Math.sin(a),w,h,d,color,a,0,roll);
  for(let i=0;i<run*4;i++){
   const x=-run/2+.125+i*.25;
   if(side===0&&x>3&&x<7)continue;
   const h=2.03+rng()*.09;
   place(x,h/2,0,.245,h,.04,new T.Color(0x845c38).multiplyScalar(.55+.45*rng()))
  }
  for(let i=0;i<=run;i+=2){
   const x=i-run/2+1;
   if(side===0&&x>2&&x<8)continue;
   place(x-1,1.1,.04,.115,2.2,.12,0x533926);
   place(x,1.65,.058,2,.135,.062,0x79543a);
   place(x,.36,.058,2,.105,.062,0x74513a);
   if(i%10===0)place(x,1,.1,2.32,.084,.07,0x795438,.58)
  }
 }
}
/** Invented background streets give scale to the empty footprint. They make
 * no claim about the exact lots, occupants or street elevation of Paris. */
function streets(city:Joiner,quality:Quality){
 const rng=seeded(187301);
 const panels=[0xba966e,0xc4ac8f,0xbca185,0xd9bda0,0xcdae90,0xb49884];
 const trim=0xd5c2a0,slate=0x474f58,iron=0x262122,shade=0x5d564b;
 for(let k=0;k<4;k++){
  const a=k*PI*.5,l=k%2?27:24;
  const front=(x:number,y:number,z:number,w:number,h:number,d:number,color:Colour,pitch=0)=>
   city.add(x*Math.cos(a)+(z-l)*Math.sin(a),f+y,6+(z-l)*Math.cos(a)-x*Math.sin(a),w,h,d,color,a,pitch);
  for(let i=-2;i<=2;i++){
   const centre=12*i+(k%2===0&&i!==0?Math.sign(i)*2.7:0);
   const levels=2+Math.floor(rng()*3),top=3.62+levels*3.04;
   const stone=panels[Math.floor(rng()*panels.length)];
   front(centre,top/2,-3.7,11.93,top,7.4,stone);
   front(centre,1.54,.02,11.97,3.07,.33,shade);
   for(let j=0;j<4;j++){
    const x=centre+(j-1.5)*2.73;
    front(x,1.41,.23,2.28,2.75,.12,j===0?0x422617:0x2d3636);
    front(x,2.67,.31,2.15,.39,.04,0x94784e);
    front(x,1.24,.31,.086,2.43,.04,0x644b38);
    if((j+i+k)%3===1)front(x,2.25,.62,2.47,.09,1.24,0x793425,.27)
   }
   front(centre,3.28,.16,12,.21,.49,trim);
   for(let level=0;level<levels;level++){
    const y=4.95+level*3.04;
    for(let j=0;j<5;j++){
     const x=centre+(j-2)*2.32;
     front(x,y,.04,1.42,2.09,.08,0x937456);
     front(x,y,.1,1.13,1.93,.09,rng()<.13?0x9f7950:0x394046);
     front(x,y-1,.18,1.51,.14,.31,trim);
     if(quality==='high'){
      front(x,y,.15,.06,1.94,.04,trim);
      front(x,y+.34,.15,1.13,.068,.043,trim);
      front(x,y+1.14,.12,1.45,.105,.16,trim)
     }
    }
    if(level===0||level===levels-1){
     front(centre,y-1.1,.34,11.86,.14,.82,trim);
     front(centre,y-.31,.71,11.86,.07,.06,iron);
     front(centre,y-.93,.71,11.86,.045,.06,iron);
     const count=quality==='high'?43:21;
     for(let j=0;j<count;j++)front(centre+(j/(count-1)-.5)*11.81,y-.66,.705,.033,.72,.04,iron)
    }
   }
   front(centre,top+.075,.17,12.05,.24,.64,trim);
   front(centre,top+.39,.01,12,.34,.29,shade);
   front(centre,top+1.51,-1.09,12.02,.2,3.46,slate,.85);
   front(centre,top+1.53,-4.92,12,3.01,5.44,slate);
   for(let j=-2;j<=2;j++){
    const x=centre+2.24*j;
    front(x,top+1.09,-.53,1.27,1.55,1.08,shade);
    front(x,top+1.17,.018,.88,1.19,.14,0x253442);
    front(x,top+1.93,-.41,1.51,.14,1.4,slate,-.1)
   }
   for(let j=-1;j<2;j+=2){
    const y=top+3.35+rng(),x=centre+5.3*j;
    front(x,y-1,-2.96,.73,2.4,1.49,stone);
    for(let b=-1;b<=1;b+=2)front(x,y+.38,-2.96+b*.42,.28,.59,.28,0x874831)
   }
  }
 }
}
function props(wood:Joiner,rings:Joiner){
 const rng=seeded(821);
 // Low handcart against the fence, a couple of braced sawhorses and joinery offcuts.
 for(let i=0;i<2;i++){
  const x=-8.35+i*1.38;
  rings.add(x,f+.74,5.18,1.36,1.36,1.65,0x37261d,PI/2);
  rings.add(x,f+.74,5.18,.41,.41,2.4,0x754622,PI/2);
  for(let k=0;k<7;k++)wood.add(x,f+.74,5.18,.052,.066,1.38,0x613d20,0,PI*k/7);
  wood.add(x,f+.74,5.18,.16,.15,.16,0x342e28);
  wood.add(x,f+.43,3.36,.17,.13,4.82,0x5b3622,0,-.16);
  wood.add(x,f+1.15,5.15,.12,.58,2.43,0x805131)
 }
 wood.add(-7.66,f+.74,5.18,1.7,.12,.12,0x432716);
 wood.add(-7.66,f+.93,5.15,1.31,.15,2.43,0x906038);
 for(let i=0;i<2;i++){
  const z=6.26-2*i;
  for(let s=-1;s<=1;s+=2)wood.add(-7.66+s*.66,f+1.24,z,.09,.85,.09,0x473222)
 }
 for(const z of [5.5,7.3]){
  wood.add(4.98,f+1.02,z,1.4,.14,.22,0x855633);
  for(const s of [-1,1])wood.add(4.98+s*.42,f+.5,z,.11,1.1,.12,0x603921,0,0,.38*s)
 }
 for(let i=0;i<4;i++)wood.add(4.56+i*.28,f+1.15,6.58,.25,.12,3+rng()*.77,0xce9961);
 for(let i=0;i<135;i++){
  const x=2.54+3.4*rng(),z=2.54+6*rng();
  wood.add(x,f+.009,z,.01+.041*rng(),.014,.034+rng()**2*.42,i%4===0?0x64472a:0xb88b52,rng()*PI)
 }
}
/** One rope with a coiled middle and loose ends. */
function salvageLine(yarn:T.Material,quality:Quality){
 const knots:T.Vector3[]=[];
 for(let i=0;i<=336;i++){
  const u=i/24,theta=u*2*PI;
  const r=.31+.184*(.5-.5*Math.cos(PI*u/4.55))+.006*Math.sin(theta*2.73);
  const h=.025+.04*Math.floor((u+.3)/4.55);
  knots.push(new T.Vector3(-2.46+r*Math.cos(theta),f+h,9.29+r*Math.sin(theta)))
 }
 for(const [x,h,z] of [[-2.14,.149,9.54],[-2.15,.098,9.79],[-2.35,.024,10.16],[-2.82,.024,10.21],[-3.12,.024,9.93]])knots.push(new T.Vector3(x,f+h,z));
 const rope=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(knots),quality==='high'?620:338,.021,6,false),yarn);
 rope.name='dismantled_coil';rope.castShadow=rope.receiveShadow=true;return rope
}
export class Yard{
 private group=new T.Group();
 private hemp=new T.MeshLambertMaterial({color:0xb78a58});
 private marks=new T.MeshLambertMaterial({color:0xf8f5ee});
 private ground=yardMaterial('stone');
 private stock=yardMaterial('stock');
 private meshes:T.Mesh[]=[];
 constructor(room:T.Object3D,quality:Quality){
  const site=room.getObjectByName('dismantled_site')!;
  const paving=site.getObjectByName('dismantled_site_ground') as T.Mesh;
  const timbers=site.getObjectByName('dismantled_numbered_timbers') as T.Mesh;
  registerStock(timbers.geometry);
  timbers.material=this.stock;paving.material=this.ground;
  const back=new T.Mesh(new T.PlaneGeometry(100,100),this.ground);
  back.rotation.x=-PI/2;back.position.set(0,f-.01,6);back.name='dismantled_street_level';back.receiveShadow=true;
  const marks=new Joiner(),wood=new Joiner(),rings=new Joiner(),city=new Joiner();
  stencil(marks,wood);props(wood,rings);enclosure(wood);streets(city,quality);
  const box=new T.BoxGeometry();
  this.meshes=[
   back,salvageLine(this.hemp,quality),marks.finish('numbers',box,this.marks,false),wood.finish('yard',box,this.marks,true),
   rings.finish('wheels',new T.TorusGeometry(.5,.027,6,28),this.marks,true),
   city.finish('invented_street',box,this.marks,false)
  ];
  this.group.name='dismantled_furnishings';this.group.add(...this.meshes);site.add(this.group);
  for(const name of ['dismantled_numbered_timbers','dismantled_trestle_and_drums','dismantled_footprint_cord','hero_dismantled_rail']){
   const item=room.getObjectByName(name)!;item.castShadow=true;item.receiveShadow=true
  }
 }
 dispose(){
  this.group.removeFromParent();
  for(const o of this.meshes)if(o instanceof T.InstancedMesh)o.dispose();
  for(const g of new Set(this.meshes.map(m=>m.geometry)))g.dispose();
  this.ground.dispose();this.stock.dispose();this.marks.dispose();this.hemp.dispose()
 }
}
