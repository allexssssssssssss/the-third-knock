import {Sculpt,cos,sin,tau,type Point} from '../theatre/vignetteSculpt';
export {face} from './heads';

export const coat=0x2e4d71,satin=0x395b84,linen=0xf1e1c2,brass=0xd1a85c,boot=0x302221;
const waist=0x784332,shirt=0xbfb098;
export const skin=(run:boolean)=>run?0xc88760:0xd69b70;
const pants=(run:boolean)=>run?0x393b42:0x686274;

export function body(s:Sculpt,run:boolean){
 const cloth=run?waist:coat,trim=run?0x502e26:satin;
 const hi=s.high;
 // Pitched shoulder, fitted centre back and the paired curved side seams.
 // The seams are cut into the panels and travel with the waist.
 const sections=[
   [-.018,.139,.106,.55],[.051,.151,.116,.8],[.101,.149,.115,.89],
   [.124,.144,.112,.72],[.139,.145,.113,1.1],[.162,.141,.109,.93],
   [.193,.139,.107,1.03],[.235,.146,.11,.97],[.291,.155,.119,1.04],
   [.34,.168,.124,1.08],[.393,.185,.127,1.04],[.433,.194,.119,1.11],
   [.46,.197,.111,1.06],[.479,.186,.10,.87],[.502,.159,.088,1.12],
   [.522,.116,.079,.92],[.538,.07,.062,.61]
 ];
 const back=(i:number,a:number):[...Point,number]=>{
  const [y,w,d,g]=sections[i],k=sin(a),c=cos(a),v=i/16;
  const dart=.48+.30*v*v,delta=Math.abs(k)-dart;
  const ripple=.005*sin(13*a-6*v)+.0026*cos(19*a+v*7);
  const fold=.005*Math.exp(-delta*delta*81);
  const tuck=Math.exp(-k*k*36);
  const bend=.011*sin(3*v-.47)*sin(2*a)*sin(v*Math.PI);
  const shape=sin(Math.PI*v);
  return [w*k,y+bend,d*c+shape*(ripple-fold+.007*tuck)*Math.max(0,-c),
   g*(.97+shape*(14*ripple+.14*cos(8*a-3*v)-.29*tuck-.16*Math.exp(-delta*delta*81)))]
 };
 s.grid(hi?40:24,16,cloth,(u,v)=>back(Math.round(v*16),u*tau),true);
 if(!run){
  for(const k of [-1,0,1]){
   const seam=(i:number)=>{
    const v=i/16,a=Math.PI-k*Math.asin(.48+.30*v*v);
    const [x,y,z]=back(i,a);
    return [x,y,z] as Point
   };
   s.grid(3,12,k===0?0x203751:satin,(u,v)=>{
    const [x,y,z]=seam(Math.round(v*12)+3);
    return [x+.008*(u-.5),y,z-.0017-.0028*sin(Math.PI*u)+k*.003*(u-.5),
      [.57,.64,1.12,.68][Math.round(3*u)]]
   })
  }
 }
 s.lathe([[.482,.065,.055,.01,0,.59],[.554,.056,.054,.022,0,.74],
  [.584,.051,.052,.026,0,.83],[.621,.05,.051,.032,0,.74],[.667,.054,.053,.045,0,.52]],
  skin(run),hi?20:14);
 // Turn both front edges under the scarf in the last row so the shirt
 // cannot pierce the lower fold as the stagehand turns.
 const turnUnder=(v:number)=>run&&v===1?.024:0;
 // A full lining joins the facings to the chest even in profile.
 const front=(x:number,y:number)=>.121+.028*sin(Math.PI*(y-.06)/.435*.84)-x*x*2.15;
 s.grid(hi?16:10,hi?12:8,cloth,(u,v)=>{
  const x=(u-.5)*(.26+.05*v-(run?.075*v**5:0)),y=.048+.455*v;
  return [x,y,front(x,y)-turnUnder(v)-.003-.051*(2*u-1)**8]
 });
 // The basque is tucked beneath the top of both tails. The welt and
 // the back buttons ride on top of their common reinforced seam.
 s.grid(12,4,cloth,(u,v)=>{
  const x=(u-.5)*.297;
  return [x,(run?-.018:-.09)+v*(run?.155:.22),-.14+.042*(x/.15)**2+.022*v,.72+.27*v]
 });
 if(!run){
   s.grid(16,4,coat,(u,v)=>{
    const t=2*u-1;
    return [.15*t,.086+.05*v+.005*t*t,-.138+.035*t*t-.006*sin(v*Math.PI)+.018*v**5,
     [.49,.88,1.08,.73,.62][Math.round(4*v)]]
   });
   for(const k of [-1,1]){
    s.oval([k*.067,.113,-.137],[.014,.014,.006],0x192a3f,9,4);
    s.oval([k*.067,.113,-.142],[.01,.0108,.005],brass,10,5);
    if(hi)s.oval([k*.066,.116,-.146],[.005,.004,.002],0xfae6af,7,3)
   }
 }
 // A different cut down the centre front, with two turned lapels.
 for(const k of [-1,1]){
  s.grid(hi?7:4,8,run?shirt:0xbb7842,(u,v)=>{
   const x=k*u*(run?.02+.062*v**3:.035+.061*v),y=.06+(run?.455:.435)*v;
   return [x,y,front(x,y)-turnUnder(v)+(run?.001:0),.88+.14*u]
  });
  s.grid(4,8,trim,(u,v)=>{
   const x=k*(.023+.075*v+u*(.021+.023*v));
   const y=.13+.371*v-.018*u;
   return [x,y,front(x,y)+.002+.005*sin(Math.PI*u)-.021*u**5,.82+.24*u]
  });

 }
 for(let i=0;i<6;i++){
  const v=.07+.12*i;
  s.oval([0,.06+.435*v,.123+.028*sin(Math.PI*v*.84)],[.008,.008,.006],run?0x493629:brass,7,4)
 }
 if(!run){
  s.lathe([[.488,.114,.101,.016,0,.67],[.52,.099,.093,.02],[.542,.091,.09,.022],
    [.57,.089,.086,.023,0,.75],[.58,.092,.089,.023,0,1.05],
    [.585,.083,.079,.024,0,.9],[.582,.065,.066,.026,0,.67]],trim,22,.013);
  s.lathe([[.515,.082,.083,.046],[.56,.087,.083,.039],[.582,.076,.075,.031,0,.64],
    [.594,.073,.071,.03,0,.91],[.599,.064,.065,.03],[.591,.048,.048,.029,0,.47]],linen,20,.021);
  for(const k of [-1,1])s.oval([k*.037,.501,.123],[.046,.023,.02],linen,9,5,k*.24);
  s.oval([0,.499,.137],[.024,.026,.019],0xfff3ce,8,5)
 }else{
  // Wrap from the shirt outwards, overlapping the opening of the
  // waistcoat. The knot sits below the jaw on the near end of the fold.
  const scarf=[
   [.488,.095,.095,.023,.48],[.481,.109,.128,.029,.72],
   [.494,.119,.134,.028,.96],[.515,.115,.125,.024,1.06],
   [.52,.109,.118,.022,.72],[.527,.108,.12,.024,1.18],
   [.548,.099,.101,.025,1.08],[.559,.09,.09,.028,.77],
   [.569,.085,.082,.029,1],[.582,.068,.069,.03,.82],[.578,.045,.046,.032,.53]
  ];
  s.grid(hi?26:16,scarf.length-1,0x743529,(u,v)=>{
   const a=tau*u,k=sin(a),c=cos(a),[y,w,d,z,g]=scarf[Math.round(v*(scarf.length-1))];
   const drop=.018*Math.max(c,0)*(1-v);
   const turn=.006*k+.007*sin(2*a-4*v)*sin(Math.PI*v);
   return [w*k,y-drop+turn,z+d*c,g*(.94+.08*sin(a*5-v*6))]
  },true);
  s.oval([-.023,.494,.156],[.026,.021,.017],0x733528,10,6,.36);
  for(const k of [-1,1]){
   s.sweep([[-.022,.493,.155,.012],[-.018+k*.014,.467,.155,.014],
    [-.015+k*.026,.45,.154,.008],[-.018+k*.032,.422+.014*k,.149,.002]],0x642b22,7);
   s.sweep([[.082*k,.482,.13,.002],[.062*k,.37,.139,.002],
    [.045*k,.255,.144,.0019],[.026*k,.141,.137,.0016]],0x996b47,5)
  }
  s.lathe([[.056,.154,.116],[.094,.154,.115]],0x402a23,20);
  s.oval([0,.074,.12],[.033,.021,.009],0x98723c,8,4)
 }
}

export function hips(s:Sculpt,run:boolean){
 s.oval([0,.012,0],[.164,.125,.118],pants(run),20,9)
}
export function tail(s:Sculpt,k:number,run:boolean){
 const h=run?.122:.523,w=run?.13:.147,c=run?waist:coat;
 // Radial fullness from the two back buttons opens into a box pleat.
 const pleat=(u:number,v:number)=>u+.043*k*v*v+.027*sin(4*v);
 const at=(u:number,v:number):Point=>{
  const fall=Math.sin(Math.PI*v*.64);
  const p=pleat(u,v),fullness=Math.exp(-(p-.445)*(p-.445)*49);
  const fold=(.021*fullness-.012*cos(11*p+v*.76)+.008*sin(18*p-.7*v))*fall;
  return [k*(.003+.012*v*v+(w+.023*v)*u),
    -h*v+(run?.012:.069)*u**3*v+.008*sin(8*u+.65*k)*v*v,
    .036*u*u-.055*v-(run?.37:1)*fold]
 };
 s.grid(12,8,c,(u,v)=>{
  const p=pleat(u,v),shadow=.26*Math.exp(-(p-.31)*(p-.31)*100);
  return [...at(u,v),.83+.09*cos(11*p+v*.76)-shadow+.11*sin(18*p-.7*v)-.18*(1-v)**6]
 });
 for(const edge of [0,1])s.grid(1,8,run?0x583427:satin,(u,v)=>{
  const [x,y,z]=at(edge,v);
  return [x-k*(2*edge-1)*u*.006,y,z-.0011,.94-.48*u]
 });
 s.grid(12,1,run?0x522f25:satin,(u,v)=>{
  const [x,y,z]=at(u,1);
  return [x,y+.007*v,z-.0013,1.01-.5*v]
 })
}
export function leg(s:Sculpt,run:boolean,upper:boolean){
 const c=pants(run);
 if(upper){
  s.lathe([[-.496,.012,.014],[-.475,.054,.051],[-.438,.063,.064],[-.407,.061,.064,0,0,.84],[-.393,.065,.071,0,0,1.07],
   [-.355,.066,.064],[-.255,.076,.084],[-.105,.086,.099],[-.015,.085,.105],[.064,.071,.072]],c,16,.025);
 }else{
  s.lathe([[-.44,.044,.045],[-.404,.047,.049],[-.386,.049,.05],[-.372,.05,.052,0,0,.72],[-.352,.052,.054,0,0,1.12],
   [-.318,.053,.056],[-.185,.067,.078,-.011],[-.081,.059,.067],[-.071,.062,.074,0,0,.89],[-.053,.062,.071,0,0,.72],[-.031,.063,.066],[.018,.061,.06],[.05,.022,.023]],c,16,.035);
  if(run)s.lathe([[-.434,.053,.061],[-.327,.061,.063],[-.304,.064,.066],[-.292,.068,.07]],boot,14)
 }
}
export function shoe(s:Sculpt,run:boolean){
 // Both extreme sole stations are sampled at both qualities.
 const n=s.high?20:12;
 const ring=(rows:number[][],c:number)=>s.grid(n,rows.length-1,c,(u,v)=>{
  const [y,w,d,z]=rows[Math.round(v*(rows.length-1))],a=tau*u;
  return [w*sin(a)*(1+.125*cos(a)),y,z+d*cos(a)]
 },true);
 ring([[0,.001,.001,.05],[0,.052,.1325,.0575],[.016,.057,.1325,.0575],[.024,.057,.13,.057]],0x1e1919);
 ring([[.021,.056,.13,.057],[.028,.056,.13,.057],[.052,.055,.124,.054],
  [.071,.052,.097,.031],[.091,.05,.065,.004],[.142,.049,.054,0],[.157,.044,.05,0]],run?boot:0x251f23);
 ring([[.016,.0575,.133,.0575],[.021,.057,.132,.0575]],run?0x75533b:0x543b2d);
 for(let j=0;j<3;j++)s.sweep([[-.032,.071+.008*j,.096-.016*j,.003],[0,.079+.009*j,.11-.017*j,.003],[.032,.071+.008*j,.096-.016*j,.003]],0x6c503d,5)
}
