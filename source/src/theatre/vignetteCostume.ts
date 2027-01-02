import {CatmullRomCurve3,Matrix4,Vector3} from 'three';
import {Arm,Sculpt,type Path,type Point,cos,sin,tau} from './vignetteSculpt';
import type {Role} from './vignettePortrait';

export const ivory=0xe5d1b0, gold=0xd79b4c, scarlet=0xbb1325;
const silk=0x658292, navy=0x294558, wine=0x68223f, berry=0xa34159;
const lining=0x432039;

function cameo(s:Sculpt,[x,y,z]:Point,r:number,jewel:number){
 s.oval([x,y,z],[r,r*1.14,r*.58],gold);
 s.oval([x,y,z+.003],[r*.71,r*.83,r*.66],jewel);
 s.oval([x-r*.24,y+r*.34,z+r*.80],[r*.14,r*.14,r*.10],0xffefce,6,4)
}

function skirt(s:Sculpt,solo:boolean,guest:boolean){
 const n=s.high&&!guest?44:24,tint=solo?silk:guest?0x305458:wine;
 const inset=solo?navy:guest?0x233e46:lining;
 const drop=solo?1:.93;
 // Flattened front apron over a back-weighted skirt with a short train.
 const cut=(u:number,t:number,over:number,hem:number):Point=>{
  const a=tau*u,f=cos(a),back=Math.max(0,-f),swell=(1-t)**1.27;
  const r=.119+.222*swell+.032*sin(t*3.1);
  const p=1+(.061-.034*t)*(sin(10*a+t*2)+.35*sin(7*a-t*3));
  const d=r*(.95+back*.85)+(back*.083*Math.exp(-(((t-.71)/.18)**2)));
  const gather=Math.min(1,Math.max(0,(.986-t)/.165));
  const z=f*(d*p+over*gather);
  const y=drop*t+hem*gather+(solo?Math.max(0,-z/24)*(1-t):0);
  return [sin(a)*(r*p+over*gather)-.019*t,y,z]
 };
 s.grid(n,9,tint,(u,v)=>{
  const p=cut(u,v,.001,.002);
  return [...p,.69+.25*v+.15*sin(10*tau*u+v*2)]
 },true);
 if(guest)return;
 // One linked flounce at a time gives the folds weight without a stack of cones.
 for(const t of [.082,.196,.315])s.grid(n,4,inset,(u,v)=>{
  const wave=.02*sin(5*tau*u+t*3),lift=t+.031*wave+v*.114;
  const p=cut(u,lift,.032*(1-v)+.003,.009*sin(tau*u*9+v)*(.9-v));
  return [...p,.64+.52*sin(v*2.7)+.16*sin(tau*u*12+t)]
 },true);
 for(const t of [.036,.089,.202,.321])s.grid(n,1,t===.036?gold:ivory,(u,v)=>
  cut(u,t+v*.009,t===.036?.006:.035,t===.036?0:.008*sin(tau*u*9)),true);
 for(let l=0;l<2;l++)s.grid(n,5,l===0?tint:inset,(u,v)=>{
  const a=tau*u;
  const h=.389+.115*l+.101*sin(a+.65)+.050*cos(3*a)-.06*cos(a);
  return [...cut(u,h+(1-h)*v,.026+.026*sin(v*3.14)+(.016*l),.014*sin(10*a+v)),.76+.20*v+.1*sin(a*10+v)]
 },true);
 for(const offset of [0,.016])s.grid(n,1,offset===0?gold:tint,(u,v)=>{
  const a=tau*u,h=.504+.101*sin(a+.65)+.050*cos(3*a)-.06*cos(a);
  return cut(u,h+offset+.008*v,.046+.004*v,.014*sin(10*a))
 },true);
}

export function gown(s:Sculpt,role:Exclude<Role,'companion'>){
 const solo=role==='soloist',guest=role==='guest';
 const base=solo?navy:guest?0x214549:wine,edge=solo?silk:guest?0x537977:berry;
 const skin=solo?0xc98265:guest?0xaa7054:0xe0ab89;
 skirt(s,solo,guest);
 const start=s.count;
 // A shaped basque, with different inclinations at hip, waist and shoulder.
 s.lathe([[.968,.125,.115,.004,-.016,.59],[.988,.121,.105,.004,-.014],
  [1.039,.115,.098,.012,-.011],[1.124,.139,.104,.030,-.009],
  [1.197,.157,.122,.037,-.006],[1.257,.173,.129,.044],
  [1.302,.184,.115,.044],[1.335,.185,.094,.040],[1.356,.142,.068,.039]],base,20,.019);
 s.lathe([[1.292,.153,.097,.044],[1.328,.183,.100,.043],[1.360,.188,.089,.042],
  [1.383,.142,.073,.044],[1.404,.076,.052,.045],[1.433,.046,.045,.052],
  [1.481,.045,.046,.061,solo?-.009:0,.63],[solo?1.555:1.504,.046,.049,.072,solo?-.019:.004,.39],
  [solo?1.566:1.513,.023,.032,.078,solo?-.019:.004,.32]],skin,18);
 s.lathe([[.952,.160,.149,.003,-.017,.58],[.962,.161,.151,.003,-.017],
  [.984,.142,.130,.005,-.016,.9],[1.009,.134,.120,.011,-.013],
  [1.036,.127,.111,.015,-.011,.91]],solo?scarlet:lining,30);
 s.lathe([[.957,.162,.153,.003,-.017],[.963,.162,.153,.003,-.017]],gold,30);
 const count=s.high&&!guest?56:32;
 for(let layer=0;layer<3;layer++){
  s.grid(count,2,layer===0?ivory:layer===1?edge:base,(u,v)=>{
   const t=(1+layer-v)/3,a=u*tau,x=sin(a),f=cos(a);
   const y=1.338-.064*t+.008*sin(a*10)*t*t-.020*f*f+.009*x;
   return [x*(.196+.012*t),y,.042+f*(.134+.016*t),.91+.13*sin(a*11)]
  },true)
 }
 if(!guest){
  for(const side of [-1,1])for(const j of [0,1]){
   const k=side*(j===0?1:.55);
   s.sweep([[-.013+.051*k,1.025,.117-.011*k*k,.002],[-.009+.069*k,1.126,.141-.012*k*k,.003],
    [.091*k,1.208,.167-.021*k*k,.003],[.110*k,1.289,.168-.02*k*k,.002]],j===0?edge:gold,5)
  }
  const pearls:Path[]=[];
  for(let i=0;i<=20;i++){
   const a=(i/20-.5)*3.50;
   const y=1.406-.054*cos(a);
   const h=(y-1.352)/.054;
   const x=sin(a)*(.111-.050*h),z=.047+(.104-.043*h)*cos(a);
   pearls.push([x,y,z,.0016]);
   s.oval([x,y,z],[.0048,.0053,.0046],0xefdac0,6,4)
  }
  s.sweep(pearls,gold,4);
  cameo(s,[0,1.343,.150],.012,solo?0x75111a:0x194747);
  cameo(s,[.026,1.263,.202],.017,solo?0xac1924:0x312033)
 }
 if(solo){
  // A single ribbon from the knot across the breast, over the raised
  // seam and down the back. The shoulder is rounded in depth as well as height.
  const line:Point[]=[
   [-.157,1.000,.036],[-.117,1.036,.112],[-.062,1.119,.155],
   [-.007,1.184,.184],[.049,1.255,.204],[.086,1.312,.188],
   [.116,1.365,.146],[.137,1.399,.102],[.144,1.417,.043],
   [.136,1.402,-.019],[.103,1.329,-.097],[.038,1.237,-.128],
   [-.046,1.132,-.126],[-.114,1.033,-.092],[-.157,.997,-.045]
  ];
  const route=new CatmullRomCurve3(line.map(p=>new Vector3(...p)));
  const rows=route.getPoints(s.high?56:35);
  s.grid(s.high?10:6,rows.length-1,scarlet,(u,v)=>{
   const {x,y,z}=rows[Math.round(v*(rows.length-1))];
   const edge=(u-.5)*.066,angle=(1-Math.max(0,Math.min(1,(y-1.29)/.102)));
   const facing=v<.57?1:-1;
   const rib=.0035*sin(u*11+.72*v);
   return [x+edge,y-.57*edge*angle+rib*(1-angle),
    z+facing*(rib*angle-.16*edge*angle),.88+.18*sin(u*11+.72*v)]
  });
  for(const k of [-1,1]){
   s.oval([-.155,1.012,-.062+.064*k],[.063,.044,.082],scarlet,12,6,-k*.31);
   s.grid(7,14,scarlet,(u,v)=>{
    const x=-.146-v*.147+.030*sin(v*6.5+k)+.074*(u-.5);
    const y=1.016-(k===1?.63:.83)*v+.033*u;
    const z=-.084-(.19-.067*k)*v+.111*k+.021*sin(u*10+v*7);
    return [x,y,z,.79+.18*sin(u*9+v*7)]
   })
  }
 }
 if(solo)return s.section(start);
 s.transform(start,new Matrix4().makeTranslation(0,-.083,0))
}

export function sleeve(s:Sculpt,role:Role,shoulder:Point,pole:Point){
 const man=role==='companion',solo=role==='soloist';
 const c=man?0x252534:solo?silk:role==='guest'?0x305458:wine;
 const glove=man?0xc69c80:solo?0xe5c7a5:ivory;
 const upper=man?.313:.289,lower=man?.268:.250;
 const up=s.joint(()=>{
  s.lathe([[-.048,.008,.008],[-.040,.037,.034],[-.017,.055,.053],
    [.017,.065,.064],[.061,.062,.061],[.102,.048,.052],[.134,.046,.046]],c,12,.018);
  if(man)s.lathe([[.113,.049,.051],[.166,.048,.049],[upper-.031,.042,.045],
    [upper,.040,.040],[upper+.023,.028,.026],[upper+.035,.005,.005]],c,12,.018);
  if(!man){
   s.lathe([[-.045,.031,.030],[-.027,.059,.058],[.018,.071,.073],[.055,.072,.068],[.085,.052,.051]],solo?navy:berry,16,.028,7);
   s.lathe([[.078,.059,.059],[.095,.056,.055],[.104,.051,.054]],gold,14);
   s.lathe([[.114,.050,.053],[.15,.049,.050],[.21,.045,.046],[upper,.039,.040],
    [upper+.029,.023,.022],[upper+.036,.003,.003]],glove,12);
   s.lathe([[.109,.053,.054],[.128,.053,.055]],ivory,14,.03,6)
  }
 });
 const fore=s.joint(()=>{
  s.lathe([[-.03,.007,.007],[-.021,.026,.026],[0,.037,.037],
   [.037,.040,.041],[.086,.037,.038],[lower-.067,.029,.028],[lower-.025,.024,.026],
   [lower,.023,.024],[lower+.015,.015,.016]],man?c:glove,12);
  if(man)s.lathe([[.031,.048,.047],[.082,.050,.049],[.126,.044,.043],
   [.163,.042,.042],[.217,.040,.041],[.230,.039,.039]],c,12,.02,6);
  s.lathe([[lower-.048,.039,.039],[lower-.036,.039,.04],[lower-.026,.036,.036],
   [lower-.021,.031,.031]],man?ivory:gold,14);
  if(!man)s.lathe([[lower-.022,.029,.029],[lower-.013,.027,.027]],role==='soloist'?scarlet:berry,12)
 });
 return new Arm(up,fore,new Vector3(...shoulder),new Vector3(...pole),upper,lower)
}

/** Wrist at 0, fingers point forward. The outside edges of the palm run
 * into different length fingers. Thumb lies on the inside of each hand. */
export function hand(s:Sculpt,side:number,c:number,open=false){
 s.sweep([[0,0,-.009,.016,.013],[0,0,.010,.026,.019],[0,0,.039,.036,.019],
  [0,0,.068,.036,.016],[0,.001,.080,.029,.012],[0,.001,.085,.004,.003]],c,10);
 for(let i=0;i<4;i++){
  const x=side*(i-1.5)*.0168,h=[.071,.078,.071,.057][i],lift=open?.021-.012*i:-.008-.002*i;
  const fan=x*(open?.54:.095),r=.0094-.00045*i;
  s.sweep([[x,.001,.066,r],[x+fan*.21,.004,.089,r],
   [x+fan*.45,.004+lift*.3,.076+h*.55,r*.85],
   [x+fan*.82,lift,.074+h*.87,r*.74],[x+fan,lift-.006,.072+h,r*.59],
   [x+fan,lift-.007,.075+h,.001]],c,6)
 }
 s.sweep([[-side*.015,-.006,.022,.014],[-side*.032,-.01,.035,.014],
  [-side*.047,-.013,.053,.0105],[-side*(open?.061:.047),-.013,.079,.008],
  [-side*(open?.064:.045),-.013,.083,.001]],c,7)
}

export function coat(s:Sculpt){
 const c=0x222431,facing=0x383443;
 for(const k of [-1,1]){
  s.lathe([[.015,.084,.081,-.02,.098*k],[.44,.072,.074,.003,.098*k],
   [.69,.092,.105,-.01,.092*k],[.88,.102,.115,-.019,.083*k]],0x1e1c28,10)
 }
 s.lathe([[.724,.184,.157,-.018],[.839,.194,.148,-.005],[.983,.152,.118,.016],
  [1.081,.149,.119,.026],[1.245,.183,.135,.048],[1.337,.210,.127,.063],
  [1.382,.211,.107,.066],[1.409,.159,.085,.066],[1.440,.077,.066,.067]],c);
 s.lathe([[1.4,.059,.066,.067],[1.465,.053,.054,.079,0,.71],[1.503,.053,.055,.077,.002,.42],[1.527,.048,.046,.076,.004,.34],[1.539,.026,.032,.077,.004,.26]],0xbe886d,14);
 s.lathe([[1.393,.085,.076,.086],[1.450,.071,.067,.086],[1.475,.067,.064,.086]],0xeee0c4,14);
 // The shirt front and silk revers follow the same curvature as the coat.
 const front=(y:number,x:number)=>.155+.041*sin(Math.PI*(y-1.095)/.372)-1.52*x*x;
 s.grid(6,7,ivory,(u,v)=>{
  const y=1.171+.241*v,x=(u-.5)*(.028+.141*v);
  return [x,y,front(y,x)+.011]
 });
 s.grid(8,4,0x866550,(u,v)=>{
  const x=(u-.5)*(.13+.092*v),y=1.089+.078*v+.075*v*Math.abs(u-.5)*2;
  return [x,y,front(y,x)+.016]
 });
 for(const k of [-1,1]){
  s.grid(4,9,facing,(u,v)=>{
   const x=k*(.009+.048*v+u*(.008+.067*Math.pow(sin(Math.PI*v),.67)));
   const y=1.102+.316*v+.005*u;
   return [x,y,front(y,x)+.026+.007*sin(u*Math.PI),.75+.24*u]
  });
  const seam:Path[]=[];
  for(let i=0;i<=10;i++){
   const t=i/10,x=k*(.009+.048*t),y=1.102+.316*t;
   seam.push([x,y,front(y,x)+.027,.0017])
  }
  s.sweep(seam,0x63555a,4);
  s.panel([[k*.053,1.422,.185],[k*.151,1.348,.166],[k*.095,1.334,.210]],facing);
  s.oval([k*.032,1.403,.199],[.034,.024,.013],0x17131b,12,6,k*.21);
  s.panel([[k*.064,1.465,.130],[k*.034,1.391,.192],[k*.007,1.426,.168]],0xffebd2)
 }
 s.oval([.003,1.403,.212],[.018,.015,.014],0x30232a);
 const chain:Path[]=[];
 for(let i=0;i<=10;i++){
  const t=i/10;
  const x=-.01-.115*t,y=1.183-.065*sin(Math.PI*t)-.018*t;
  chain.push([x,y,front(y,x)+.038-.028*t*t*t,.0028])
 }
 s.sweep(chain,gold,5);
 for(let i=0;i<4;i++){
  const y=1.35-i*.056;
  s.oval([0,y,front(y,0)+.015],[.005,.005,.004],gold,6,4)
 }
 for(const a of [-.8,0,.8])s.oval([.125+.012*sin(a),1.323+.011*cos(a),.196],[.013,.014,.009],0xb35247,7,5)
}
