import * as T from 'three';
import { SITE,type Quality } from '../contracts';
import { portals, passageTop, threshold } from '../finish/survey';
import { identify } from '../finish/assembly';

// Local +Z points out of the lens (or out of the exit legend).
const up=new T.Vector3(0,1,0);
type Pt=[number,number,number];
const v=(p:Pt)=>new T.Vector3(...p);
const frame=(at:T.Vector3,aim:T.Vector3)=>new T.Matrix4().lookAt(aim,at,up).setPosition(at);
const carbon=0x20232b,graphite=0x343840,edge=0x51555d,black=0x101217;

class Batch {
 private xyz:number[]=[];
 private rgb:number[]=[];
 private normal:number[]=[];
 private faces:number[]=[];
 private p=new T.Vector3();
 private n=new T.Matrix3();
 private c=new T.Color();
 space=new T.Matrix4();
 private add(g:T.BufferGeometry,col:number){
  const first=this.xyz.length/3,ix=g.index!,a=g.attributes.position,b=g.attributes.normal;
  const n=this.n.getNormalMatrix(this.space),p=this.p,c=this.c.setHex(col);
  for(let i=0;i<a.count;i++){
   p.fromBufferAttribute(a,i).applyMatrix4(this.space);this.xyz.push(p.x,p.y,p.z);
   p.fromBufferAttribute(b,i).applyMatrix3(n);this.normal.push(p.x,p.y,p.z);
   this.rgb.push(c.r,c.g,c.b)
  }
  for(let i=0;i<ix.count;i++)this.faces.push(first+ix.getX(i));
  g.dispose()
 }
 copy(source:Batch){
  const first=this.xyz.length/3,p=this.p,n=this.n.getNormalMatrix(this.space);
  for(let i=0;i<source.xyz.length;i+=3){
   p.fromArray(source.xyz,i).applyMatrix4(this.space);this.xyz.push(p.x,p.y,p.z);
   p.fromArray(source.normal,i).applyMatrix3(n);this.normal.push(p.x,p.y,p.z);
   this.rgb.push(source.rgb[i],source.rgb[i+1],source.rgb[i+2])
  }
  for(const k of source.faces)this.faces.push(first+k)
 }
 box(x:number,y:number,z:number,w:number,h:number,d:number,col:number,a=0){
  this.add(new T.BoxGeometry(w,h,d).rotateZ(a).translate(x,y,z),col)
 }
 rod(a:Pt,b:Pt,r:number,col:number,n=6){
  const mid=v(a),dir=v(b).sub(mid);
  mid.addScaledVector(dir,.5);
  this.add(new T.CylinderGeometry(r,r,dir.length(),n)
   .applyQuaternion(new T.Quaternion().setFromUnitVectors(up,dir.normalize()))
   .translate(mid.x,mid.y,mid.z),col)
 }
 lead(path:T.CatmullRomCurve3,steps:number){
  this.add(new T.TubeGeometry(path,steps,.006,5,false),black)
 }
 plate(x:number,y:number,z:number,w:number,h:number,col:number,a=0){
  this.add(new T.PlaneGeometry(w,h).rotateZ(a).translate(x,y,z),col)
 }
 dot(x:number,y:number,z:number,r:number,col:number){
  this.add(new T.CircleGeometry(r,8).translate(x,y,z),col)
 }
 turn(points:number[],n:number,col:number){
  const rings:T.Vector2[]=[];
  for(let i=0;i<points.length;i+=2)rings.push(new T.Vector2(points[i+1],points[i]));
  this.add(new T.LatheGeometry(rings,n).rotateX(Math.PI/2),col)
 }
 mesh(name:string,material:T.Material){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(this.normal,3));
  g.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3));
  g.setIndex(this.faces);g.computeBoundingSphere();
  const mesh=new T.Mesh(g,material);mesh.name=name;return mesh
 }
}

// Build the common optics housing only once, then stamp it in the twelve
// different local frames. The yokes stay vertical when the tubes tilt.
function profile(high:boolean){
 const shell=new Batch(),n=high?16:7;
 // Tapered heat sink, breech, shutter blades, focus tube and snoot.
 shell.turn([-.283,0,-.283,.09,-.263,.113,-.062,.113,-.022,.123,.051,.123,.09,.089,.239,.089,.239,.074],n,carbon);
 shell.turn([-.28,.089,-.278,.098,-.251,.116,-.246,.112],n,edge);
 shell.turn([.229,.087,.244,.103,.313,.103,.313,.092],n,graphite);
 shell.turn([.304,.103,.307,.106,.315,.106,.315,.093,.313,.092],n,edge);
 shell.turn([.313,.092,.248,.092,.237,.075],n,black);
 for(const a of high?[-.053,.035,.126,.214]:[-.053,.126]){
  const r=a<0?.117:a<.09?.124:.09;
  shell.turn([a,r-.006,a,.006+r,a+.012,.006+r,a+.012,r-.006],n,graphite)
 }
 for(let k=0;k<(high?14:7);k++){
  const a=k*Math.PI*2/(high?14:7);
  shell.box(Math.cos(a)*.117,Math.sin(a)*.117,-.158,.019,.01,.158,graphite,a)
 }
 for(const s of [-1,1]){
  shell.box(0,.122*s,.071,.035,.08,.007,edge);
  shell.box(0,.159*s,.071,.054,.032,.018,black)
 }
 // Rear connector and a short slack lead clipped back to the pipe.
 shell.rod([0,-.039,-.314],[0,-.039,-.281],.017,graphite);
 shell.box(0,.027,-.286,.102,.049,.008,black);
 shell.box(.009,.027,-.291,.06,.021,.004,0x35464e);
 if(high)for(let k=-2;k<=2;k++)shell.box(.038+k*.009,-.032,-.285,.004,.032,.006,black);
 return shell
}

// Each short bar is supported on the straight cheeks, clear of the brass
// medallions. Three different crosses light the centre and the near apron.
function projectors(house:T.Group,body:Batch,shell:Batch,glass:Batch,high:boolean,sign:number,second:boolean){
 const rim=SITE.notch[0]+(second?.18:0),y=SITE.notch[1]+(second?3.10:0);
 const x=sign*(rim-.456),bar=y-.278;
 // Stagger the fork pivots into the gaps between bosses as seen from both
 // the first box and stalls. Keep the near bar below the repaired handrail.
 shell.space.identity();
 shell.rod([x,bar,4.75],[x,bar,9.24],.023,graphite,high?10:7);
 for(const z of [4.85,6.54,8.43]){
  const hero=sign===1&&!second&&z<6.9;
  // Seat a shallow mounting pad directly on the scalloped panel. Use a
  // local, untransformed mesh so an earlier collapse cannot bias the fit.
  const panel=house.getObjectByName(hero?'hero_box_velvet':sign>0?'hall_right_ivory':'hall_left_ivory');
  const ray=new T.Raycaster(new T.Vector3(x,bar,z),new T.Vector3(sign,0,0),0,.56);
  const surface=panel instanceof T.Mesh?ray.intersectObject(new T.Mesh(panel.geometry,panel.material),false)[0]:undefined;
  const inside=surface?.point.x??sign*(rim+(hero?-.095:0));
  shell.box(inside-sign*.006,bar,z,.02,.126,.096,black);
  shell.box((inside+x)*.5,bar,z,Math.abs(inside-x),.041,.033,carbon);
  shell.box(x,bar,z,.067,.067,.056,edge);
  shell.rod([inside-sign*.006,bar-.051,z],[x+sign*.095,bar,z],.011,graphite)
 }
 const n=high?16:7;
 for(let j=0;j<3;j++){
  const z=[5.55,7.21,8.86][j]+(second?.04:0);
  const pivot=new T.Vector3(x,bar-(second?.281:.204),z);
  const aim=new T.Vector3(-sign*[2.95,.32,-1.6][j],second?1.27:1.04,second?-.41:.24);
  const flat=aim.clone();flat.y=pivot.y;
  // Split clamp, tilt fork, two locknuts on the same trunnion.
  shell.box(x,bar,z,.071,.071,.066,carbon);
  shell.rod([x,bar-.062,z],[x,bar,z],.021,edge);
  shell.space=frame(pivot,flat);
  const rise=bar-pivot.y-.057;
  shell.box(0,rise,0,.307,.019,.045,graphite);
  for(const s of [-1,1]){
   shell.box(.145*s,rise*.5,0,.017,rise,.044,graphite);
   shell.rod([s*.096,0,0],[s*.165,0,0],.033,carbon,high?9:6);
   shell.rod([s*.164,0,0],[s*.179,0,0],.02,edge);
   shell.box(.18*s,0,0,.019,.055,.017,black,.47)
  }
  shell.space=glass.space=frame(pivot,aim);
  shell.copy(body);
  const bend=new T.CatmullRomCurve3([
   new T.Vector3(0,-.039,-.314).applyMatrix4(shell.space),
   new T.Vector3(x+sign*.304,pivot.y-.052,z+.183),
   new T.Vector3(x+sign*.275,pivot.y+.018,z+.264),
   new T.Vector3(x+sign*.012,bar,z+.157)]);
  shell.space=new T.Matrix4();
  shell.lead(bend,high?9:5);
  shell.box(x,bar,z+.157,.06,.059,.02,carbon);
  // A recessed convex glass surface. Only the front aperture emits,
  // with the casing itself masking oblique views from the audience.
  glass.turn([.239,.077,.246,.065,.251,.048],n,second?0x86a2b3:0xce935c);
  glass.turn([.251,.048,.257,.023,.257,0],n,second?0xd4e6f4:0xffe5bc)
 }
}

function wayfinding(shell:Batch,signs:Batch){
 for(const door of portals){
  // The cut passages have a projecting lintel bead at v = -.297.
  const p=threshold(door,0,-.352);
  shell.space=signs.space=new T.Matrix4().makeRotationY(door.yaw+Math.PI)
   .setPosition(p.x,passageTop(door)+.04,p.z);
  shell.box(0,0,-.029,.412,.18,.058,carbon);
  shell.box(0,0,.001,.396,.164,.009,edge);
  signs.plate(0,0,.0085,.38,.147,0x00854e);
  const white=0xe5fff0;
  // Arrow-free door and figure, mirrored only by the two facing walls.
  signs.plate(-.055,0,.01,.072,.118,white);
  signs.plate(-.034,-.006,.012,.046,.106,0x06714a);
  signs.dot(.028,.039,.013,.013,white);
  const stroke=(x:number,y:number,u:number,v:number,t=.013)=>{
   signs.plate((x+u)*.5,(y+v)*.5,.0125,Math.hypot(u-x,v-y)+.005,t,white,Math.atan2(v-y,u-x))
  };
  stroke(.03,.022,.05,-.012,.022);
  stroke(.027,.016,.005,-.002);stroke(.005,-.002,-.011,.008);
  stroke(.034,.018,.068,.018);stroke(.068,.018,.079,-.002);
  stroke(.046,-.008,.016,-.026,.016);stroke(.016,-.026,-.002,-.051,.016);
  stroke(.047,-.01,.07,-.044,.016);stroke(.07,-.044,.101,-.044,.016)
 }
}

export function fittings(q:Quality,house:T.Group){
 const body=profile(q==='high'),shell=new Batch(),glass=new Batch(),signs=new Batch(),root=new T.Group();
 root.name='house_today';
 for(const side of [-1,1])for(const upper of [false,true])projectors(house,body,shell,glass,q==='high',side,upper);
 wayfinding(shell,signs);
 const optics=new T.MeshBasicMaterial({vertexColors:true});
 root.add(shell.mesh('profile_bars',new T.MeshStandardMaterial({vertexColors:true,metalness:.21,roughness:.58})),
  glass.mesh('profile_lenses',optics),signs.mesh('lit_exits',new T.MeshBasicMaterial({vertexColors:true})));
 identify(root,'Counterfactual present-day fit-out, after the house was restored. Placement and appearance are conjectural.');
 return {root,optics}
}
