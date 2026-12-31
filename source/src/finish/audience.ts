import {DoubleSide,Euler,Float32BufferAttribute,Matrix4,MeshStandardMaterial,Vector3} from 'three';
import {Sculpt,cos,sin,tau,type Path} from '../theatre/vignetteSculpt';
import {portrait} from '../theatre/vignettePortrait';

const tails=[0x1d1e29,0x1a1c28,0x26212a,0x1b2020,0x281e20,0x242233,0x292428,0x27262f];
const silk=[0x995e4a,0x415968,0x783149,0x3a645c,0x96755e,0x716577,0x663343,0x797b80];
const tresses=[0x271b1b,0x34221e,0x191212,0x43251c,0x69432d,0x4b3530,0x211819];
const faces=[0xbc7f61,0xca8e6e,0x955d48,0xe2ad88,0xb27858,0xcf9474,0xb27456];
const lace=[0xddc39d,0xaf9982,0xb6a98f,0x917051,0x6a4050,0x573548];
const flowers=[0x9a3939,0xb08241,0xc8ab87,0x916b78,0x913447];

type Spectator={
 gown:boolean,cloth:number,hair:number,skin:number,trim:number,style:number,rich:boolean
};
function face(s:Sculpt,p:Spectator){
 const {gown,hair,skin,style,rich}=p;
 const jaw=gown?.042:.049;
 const profile=[
  [-.104,.019,.060,.025],[-.077,jaw,.081,-.020],
  [-.042,.063,.084,-.080],[-.021,.068,.086,-.089],
  [.010,.070,.081,-.097],[.038,.073,.086,-.096],[.081,.056,.065,-.066]
 ];
 // Concentrate a few extra vertices on the central bridge so the face
 // still catches one continuous light instead of a triangular dark nose.
 const m=rich?16:s.high?10:8;
 const rim=(u:number)=>{
  const a=tau*u-.74*sin(tau*u),r=cos(a);
  const h=(gown?-.006:.003)+r*(gown?.061:.067)+.008*sin(a*3+.4);
  return {a,r,h,x:.071*sin(a),z:r*.088-.005}
 };
 s.grid(m,profile.length-1,skin,(u,t)=>{
  const i=Math.round(t*(profile.length-1)),[y,w,f,b]=profile[i];
  const {a,r,h,x,z}=rim(u);
  if(i===profile.length-1)return [x,h,z,.88];
  const tip=i===3?(gown?.018:.024):i===4?.006:0;
  const side=Math.max(0,Math.min(1,(.9-r)*1.6));
  const yy=y*(1-side)+(-.106+(h+.106)*t)*side;
  return [w*sin(a),yy,r*(r<0?-b:f)+(u===0?tip:0),i===0?.63:i===2?.84:i===4?.89:1]
 },true);
 for(const k of [-1,1]){
  s.panel([[k*.014,.008,.084],[k*.028,.013,.079],[k*.045,.009,.066],[k*.032,.006,.077]],0x55352c);
  if(rich){
   s.panel([[k*.015,.007,.084],[k*.031,.009,.079],[k*.044,.009,.067],[k*.032,.004,.077]],0xd1af91);
   s.oval([k*.031,.008,.079],[.0055,.0048,.0026],0x322221,5,3)
  }
  if(rich||s.high)s.panel([[k*.014,.024,.085],[k*.035,.026,.079],[k*.048,.020,.064],[k*.029,.022,.079]],hair);
  if(rich)s.oval([k*.068,-.009,-.006],[.011,.024,.014],skin,5,3);
  if(!gown&&style>1)s.panel([[k*.066,.03,.042],[k*.07,.022,-.002],
    [k*.064,-.051,.017],[k*.061,-.048,.04]],hair)
 }
 s.panel([[-.020,-.056,.081],[0,-.061,.085],[.020,-.056,.081],[0,-.053,.086]],
  !gown&&style>1?hair:0x7d3d36);
 if(!gown&&style===4){
  s.sweep([[-.048,-.044,.064,.007],[0,-.048,.093,.011],[.048,-.044,.064,.007]],hair,4);
  s.lathe([[-.134,.01,.016,.049],[-.09,.04,.038,.049],[-.064,.047,.040,.046]],hair,6)
 }

 const part=style%2===0?.16:-.26;
 // Exact shared boundary around the temples and nape. Decimation can
 // no longer expose bits of forehead through the back of a head.
 s.grid(m,rich?4:3,hair,(u,v)=>{
  const {a,r,h,x,z}=rim(u);
  if(v===0)return [x,h,z,.70];
  const f=sin(v*1.565),k=cos(v*1.565)*(1+.048*sin(4*a+v*2));
  const fullness=.101-.018*Math.max(0,r);
  return [fullness*k*sin(a)+part*.018*v,h+(.122-h)*f,
   -.012+(.126-.025*Math.max(0,r))*k*r,.77+.20*cos(a*3+v*4)]
 },true);
 if(gown){
  const high=style===1||style===4,dy=high?.077:.014;
  const size=style===2?.051:.059,side=style%2===0?-1:1;
  s.oval([side*.011,dy,-.084],[size,.057,.058],hair,rich?8:5,rich?5:3);
  if((s.high&&style===4)||rich){
   s.oval([-.023*side,dy-.049,-.095],[.046,.045,.05],hair,6,3);
   s.sweep([[side*.055,.034,-.06,.020],[side*.048,-.018,-.089,.023],
    [side*.059,-.066,-.099,.017],[side*.044,-.105,-.085,.005]],hair,5)
  }
  if((s.high&&style<3)||rich){
   const flower=flowers[style];
   s.oval([side*.057,dy+.021,-.08],[.022,.020,.019],flower,5,3);
   if(rich&&style===1){
    s.oval([side*.042,dy+.034,-.072],[.017,.016,.017],p.trim,5,3);
    s.sweep([[side*.057,dy+.018,-.086,.008],[side*.059,dy+.059,-.091,.015],
     [side*.082,dy+.097,-.107,.002]],p.trim,4)
   }
  }
 }else if(rich||(s.high&&style===1)){
  s.sweep([[.023,.078,.062,.006],[-.018,.094,.052,.019],[-.056,.076,.021,.020],
   [-.073,.040,-.02,.011],[-.056,.012,-.073,.005]],hair,5)
 }
}

function seated(s:Sculpt,p:Spectator,rnd:()=>number,lean:number,shift:number,height:number){
 const {cloth,gown,trim,skin,rich}=p,n=rich?10:s.high?6:5;
 const y=height-.17,w=(gown?.154:.170)*(.90+.14*rnd());
 const cf=gown?trim:0xdacbb5;
 // Skirt folds over the knees, coat falls between the chair arms.
 s.lathe([[-.025,.166,.161,.073,0,.58],
  [.199,w*.85,.104,.028+lean*.25,shift*.31,.79],
  [y-.07,w,.116,lean*.91,shift*.81],[y,w+.011,.094,lean,shift],
  [y+.052,.065,.057,lean+.01,shift]],cloth,n);
 if(gown&&rich){
  s.lathe([[-.42,.17,.076,.213,0,.43],[-.19,.165,.082,.211,0,.67],
   [.033,.166,.158,.135],[.078,.159,.146,.113]],cloth,n,.03,5)
 }else if(rich){
  for(const k of [-1,1])s.sweep([[k*.078,-.409,.19,.054],[k*.083,-.18,.209,.056],
   [k*.084,.004,.226,.073],[k*.074,.009,.056,.079]],cloth,5)
 }
 const neckZ=lean+.025;
 s.lathe([[y+.020,.063,.057,neckZ,shift,.64],[y+.122,.041,.045,neckZ+.012,shift,.67]],skin,5);
 if(gown){
  s.lathe([[y-.040,w+.01,.124,lean,shift],[y-.009,w+.022,.115,lean,shift],
    [y+.016,w+.009,.095,lean,shift]],trim,n,.041,5);
  s.lathe([[y+.001,w,.098,lean+.003,shift,.94],[y+.042,.075,.064,neckZ,shift,.81]],skin,n);
  if(rich){
   s.oval([shift,y-.028,lean+.131],[.012,.017,.012],0xe1aa74,6,4);
   for(const k of [-1,1])s.sweep([[shift,y-.03,lean+.129,.004],[shift+k*.11,y-.010,lean+.1,.008],
    [shift+k*.169,y-.039,lean+.040,.007]],0xb89569,5)
  }
 }else{
  s.lathe([[y+.039,.071,.067,neckZ,shift,.72],[y+.089,.061,.056,neckZ+.008,shift]],cf,n);
  s.panel([[shift-.071,y+.044,lean+.082],[shift,y-.137,lean+.136],
   [shift+.069,y+.044,lean+.082]],cf);
  for(const k of [-1,1]){
   s.panel([[shift+k*.074,y+.041,lean+.091],[shift+k*.124,y-.036,lean+.087],
    [shift+k*.013,y-.152,lean+.146]],0x39303a);
   s.panel([[shift,y+.018,lean+.113],[shift+k*.045,y+.041,lean+.101],
    [shift+k*.044,y+.001,lean+.112]],0x291820)
  }
 }
 const look=rnd(),lead=rnd()>.5?1:-1;
 for(const k of [-1,1]){
  const x=w*k,x0=x+shift*.74,front=lean+.020,raised=look<.123&&k===lead;
  const ex=k*(.171+.017*rnd()),ez=lean*.57+(raised?.140:.024)+rnd()*.054;
  const ey=raised?y-.210:.163+.072*rnd();
  const wx=raised?shift+k*.078:(.035+.088*rnd())*k;
  const wy=raised?height-.102:.106+.039*rnd(),wz=raised?lean+.149:.186+rnd()*.039;
  const clothPath:Path[]=[[x0*.84,y+.022,front,.026],[x0,y-.017,front,.051],
   [x0*.54+ex*.46,y-.125,(front+ez)*.49,.047],[ex,ey,ez,.041],[wx,wy,wz,.029]];
  if(!rich)clothPath.splice(2,1);
  s.sweep(clothPath,cloth,rich?6:4);
  const gloved=gown?0xcdb597:skin;
  if(rich||raised)s.sweep([[wx,wy,wz,.025],[wx*.71,wy+(raised?.035:.003),wz+(raised?-.002:.009),.028],
   [wx*.62,wy+(raised?.063:-.006),wz+(raised?-.022:.038),.011]],gloved,5);
  if(raised||rich)s.sweep([[wx+.008*k,wy+.012,wz-.012,.031],[wx,wy,wz,.033]],cf,5)
 }
}

/** Generated once in three spatial batches. Each vertex knows its wearer's
 * neck pivot and private cue. The seat, legs and hips stay planted. */
export class AudienceBatch {
 private figures:Sculpt;
 private cues:number[]=[];
 private local=new Matrix4();
 private rotation=new Euler();
 private pivot=new Vector3();
 count=0;
 constructor(private high:boolean){this.figures=new Sculpt(high)}
 add(x:number,y:number,z:number,yaw:number,rnd:()=>number,rich:boolean,box=false){
  const s=this.figures,base=s.count;
  const pick=(colors:number[])=>colors[Math.floor(rnd()*colors.length)];
  const gown=rich&&box?true:rnd()<(box?.55:.40);
  const p:Spectator={gown,rich,skin:pick(faces),cloth:pick(gown?silk:tails),
   trim:pick(lace),hair:!gown&&rnd()<.15?0x78665a:pick(tresses),style:Math.floor(rnd()*5)};
  if(box&&rich){p.skin=0xb27858;p.cloth=0x254449;p.trim=0x6d807b}
  const lean=.008+rnd()*.106,shift=(rnd()-.5)*.065,height=.626+rnd()*.122+(gown?0:.025);
  const turn=box?(x<0?1:-1)*(.21+rnd()*.29):(rnd()-.5)*(rnd()>.88?.99:.34);
  const dip=box?.17+rnd()*.078:-.23+.25*rnd(),roll=(rnd()-.5)*.22;
  seated(s,p,rnd,lean,shift,height);
  const head=s.count;
  if(box&&rich)portrait(s,'guest');else face(s,p);
  const centre=this.pivot.set(shift,height,lean+.055);
  this.local.makeRotationFromEuler(this.rotation.set(dip,turn,roll,'YXZ')).setPosition(centre);
  s.transform(head,this.local);
  const mat=this.local.makeRotationY(yaw).setPosition(x,y+.452,z);
  s.transform(base,mat);
  centre.applyMatrix4(mat);
  const phase=.5+7*rnd();
  for(let i=base;i<s.count;i++)this.cues.push(centre.x,centre.y,centre.z,i<head?-phase:phase);
  this.count++
 }
 finish(){
  const geo=this.figures.finish();
  geo.setAttribute('spectator',new Float32BufferAttribute(this.cues,4));
  geo.boundingSphere!.radius+=.035;
  return geo
 }
}

export function spectatorCloth(time:{value:number}){
 const material=new MeshStandardMaterial({roughness:.86,vertexColors:true,side:DoubleSide});
 material.name='evening_broadcloth';
 material.customProgramCacheKey=()=> 'ttk/audience/1';
 material.onBeforeCompile=shader=>{
  shader.uniforms.performanceTime=time;
  shader.vertexShader='attribute vec4 spectator; uniform float performanceTime;\n'+shader.vertexShader
   .replace('#include <beginnormal_vertex>',`
    #include <beginnormal_vertex>
    float phase=abs(spectator.w);
    float t=performanceTime*(.84+.084*phase)+6.71*phase;
    float body=smoothstep(-.564,-.087,position.y-spectator.y);
    float turn=step(0.,spectator.w)*(.062*sin(.86*t)+.18*pow(max(0.,sin(t*.68)),8.));
    float ca=cos(turn),sa=sin(turn);
    mat2 glance=mat2(ca,-sa,sa,ca);
    objectNormal.xz=glance*objectNormal.xz;
   `)
   .replace('#include <begin_vertex>',`
    #include <begin_vertex>
    transformed.xz=spectator.xz+glance*(transformed.xz-spectator.xz);
    transformed+=body*vec3(.009*sin(t*.94),.004*sin(t*1.44),.011*cos(t*.67));
   `);
 };
 return material
}
