import {type Shape,type Finish,brass,bronze,gold,skin,cloth,leather,dark,crimson} from './form';

const shades=[cloth(0x273449),cloth(0x1f2b42)];
const braid=cloth(0xac3532),belt=leather(0x362522),binding=leather(0x45352a);
const trousers=cloth(0x202838);
const brown=leather(0x955735),hand=leather(0xb77c47);
const profile=brass(0xc49746),crest=brass(0xe0bd70);

export function portrait(p:Shape,id:number){
 const flesh=skin(id?0xc38e6e:0xddaa81),flush=skin(id?0x945f4b:0xba7b61);
 const black=cloth(0x241916),hair=cloth(id?0x594334:0x39271c);
 const seg=p.high?17:12;
 // Head origin at the collar. The lance man squints along the stream,
 // his older mate bends over the line, wearing a fuller beard.
 p.loft(flesh,[[-.035,.061,.061],[.079,.057,.054,.012],[.117,.063,.054,.015]]);
 p.loft(flesh,[[.056,.043,.041,.041],[.068,.075,.058,.022],
  [.106,.087,.078,.013],[.139,.093,.082,.007],
  [.161,.095,.08,.002],[.191,.098,.084,.006],[.231,.096,.086,-.002],
  [.266,.076,.072,-.007],[.282,.047,.052,-.007]],seg);
 p.oval(flesh,.105,.151,0,.013,.029,.011,8,.32);
 p.oval(flesh,.114,.133,0,.014,.009,.014,7);
 p.oval(flush,.098,.106,0,.007,.005,.021,7);
 p.oval(hair,-.068,.162,0,.052,.094,.091,seg);
 for(const sign of [-1,1]){
  const z=sign*.034;
  p.oval(flesh,-.016,.149,sign*.084,.016,.025,.011,7);
  p.oval(flush,-.014,.146,sign*.093,.008,.014,.004,6);
  p.oval(black,.092,.163,z,.006,.0045,.013,6,-.08);
  p.tube(hair,[[.097,.176,z*.43],[.095,.181,z],[.084,.177,z*1.55]],.0048,4,5);
  p.oval(hair,.009,.145,sign*.081,.017,.046,.009,7,-.06);
  p.oval(hair,.102,.116,sign*.015,.008,.007,.017,7,-.18);
  p.tube(hair,[[.109,.119,sign*.006],[.101,.115,sign*.021],[.092,.11,sign*.033],[.086,.105,sign*.038]],.0045,4,5);
  p.oval(hair,.001,.144,.082*sign,.011,.043,.007,6,-.159);
  if(id)p.tube(hair,[[.01,.126,.08*sign],[.051,.089,.061*sign],[.078,.072,.044*sign],[.095,.067,.021*sign]],.017,6,6);
  p.tube(binding,[[-.039,.213,sign*.097],[.004,.154,sign*.091],[.038,.091,sign*.068],[.045,.054,sign*.023],[.045,.054,0]],.005,6,5);
 }
 if(id)p.oval(hair,.084,.071,0,.031,.031,.051,9,-.21);
 // Rolled edge, crest comb, front plate, rivets and a leather lining.
 const h=id?.008:0;
 p.loft(profile,[[.179+h,.126,.101,-.011],[.2+h,.124,.104,-.011],[.233+h,.113,.098,-.01],
  [.273+h,.097,.09,-.016],[.298+h,.056,.062,-.022],[.307+h,.02,.025,-.025]],seg);
 p.oval(dark,-.008,.181+h,0,.163,.008,.113,seg,.075);
 p.oval(crest,-.008,.185+h,0,.168,.008,.118,seg,.075);
 p.loft(bronze,[[.188+h,.127,.103,-.009],[.202+h,.126,.104,-.009]],seg);
 p.oval(gold,.112,.214+h,0,.009,.025,.031,8,.16);
 p.oval(bronze,.121,.213+h,0,.004,.016,.013,7);
 for(const sign of [-1,1]){
  const z=.014*sign;
  p.tube(gold,[[-.147,.175+h,z],[-.134,.251+h,z],[-.101,.316+h,z],[-.039,.351+h,z],
   [.026,.334+h,z],[.071,.287+h,z],[.08,.258+h,z]],.009,12,6);
  p.tube(bronze,[[-.136,.179+h,z],[-.123,.245+h,z],[-.09,.302+h,z],[-.033,.322+h,z],[.037,.302+h,z],[.07,.263+h,z]],.012,10,5);
  p.oval(gold,-.027,.198+h,.107*sign,.013,.013,.005,7);
 }
 p.tube(profile,[[-.143,.177+h,0],[-.131,.248+h,0],[-.086,.308+h,0],[-.036,.334+h,0],
  [.026,.317+h,0],[.071,.271+h,0]],.018,11,7);
}

export function coat(p:Shape,id:number){
 const wool=shades[id];
 p.loft(wool,[[-.119,.126,.178,-.027],[-.066,.124,.189,-.01],[.044,.131,.179],
  [.121,.12,.152],[.186,.112,.148],[.254,.124,.164],[.35,.14,.189],
  [.413,.128,.214,-.008],[.467,.117,.209,-.014],[.499,.11,.154,-.012],
  [.518,.077,.079,-.005]]);
 p.loft(crimson,[[.493,.092,.091],[.51,.085,.086],[.545,.082,.08]]);
 p.loft(braid,[[.538,.084,.083],[.545,.084,.083]]);
 p.loft(belt,[[.084,.133,.174],[.139,.127,.159]]);
 p.box(bronze,.132,.112,0,.018,.052,.075);
 p.box(gold,.143,.113,0,.005,.039,.058);
 p.tube(braid,[[.12,.144,.011],[.126,.249,.011],[.141,.352,.011],[.118,.439,.011],[.088,.503,.011]],.0043,7,5);
 for(const side of [-1,1]){
  for(const [x,y] of [[.117,.172],[.123,.248],[.135,.333],[.12,.412]]){
   p.oval(bronze,x,y,.043*side,.007,.009,.009,6);
  }
  p.oval(crimson,-.007,.475,side*.18,.072,.019,.063,9);
  p.oval(gold,.008,.49,side*.163,.013,.008,.012,6);
 }
 // Slung leather strap stands proud of the coat, with a brass keeper.
 for(const f of [-1,1]){
  p.tube(belt,[[.001,.491,-.139],[f*.081,.468,-.115],[f*.119,.413,-.066],
   [f*.144,.327,0],[f*.111,.222,.09],[f*.061,.128,.142]],.017,11,7);
 }
 p.box(bronze,.147,.32,0,.015,.031,.044,-.14);
 p.box(binding,-.049,.049,.177,.133,.108,.055);
 p.box(dark,-.049,.077,.202,.14,.054,.018);
 p.oval(bronze,-.051,.059,.213,.008,.007,.005,6);
 // The ends of the belt and the keeper stay readable in the rear view.
 p.box(binding,-.137,.111,-.031,.013,.047,.082);
 p.box(bronze,-.145,.112,-.057,.006,.05,.008);
 p.box(belt,-.135,.096,.036,.027,.082,.019);
 for(const f of [-1,1])p.rod(braid,[-.064,.469,.151*f],[.064,.458,.136*f],.0045,.004,5);
}

export function sleeve(p:Shape,id:number,lower:boolean,len:number){
 const r=lower?.063:.075,w=shades[id];
 p.loft(w,[[0,r*.84,r*.84],[.029,r,r],[len*.29,r*1.05,r],[len*.68,r*.913,r*.96],
  [len*.82,r*.87,r*.87],[len,r*.8,r*.85]],p.high?10:7);
 p.oval(w,0,.012,0,r,.066,r,9);
 p.oval(w,0,len-.014,0,r*.84,r*.83,r*.84,8);
 if(lower){
  p.rod(crimson,[0,len-.073,0],[0,len-.026,0],.057,.055);
  p.rod(braid,[0,len-.033,0],[0,len-.029,0],.0565);
  p.rod(belt,[0,len-.028,0],[0,len+.009,0],.051,.046);
  if(p.high)p.rod(cloth(0x394355),[0,len*.52,0],[0,len*.557,0],.062,.059,8);
  p.oval(gold,.054,len-.048,0,.005,.008,.008,6);
 }
}

export function leg(p:Shape,lower:boolean,len:number){
 const r=lower?.079:.092;
 p.loft(trousers,[[0,r*.9,r*.88],[.03,r,r],[len*.25,r*1.04,r],[len*.54,r*.94,r*.91],
  [len*.72,r*.87,r*.88],[len*.77,r*.9,r*.91],[len*.84,r*.85,r*.84],[len,r*.8,r*.83]],p.high?11:8);
 p.oval(trousers,0,len-.019,0,r*.87,r*.79,r*.87,9);
 p.oval(trousers,0,0,0,r,.073,r,8);
 if(lower){
  p.rod(dark,[0,len-.17,0],[0,len+.013,0],.078,.068);
  p.rod(binding,[0,len-.165,0],[0,len-.146,0],.08,.079);
 }
}

export function shoe(p:Shape){
 p.loft(dark,[[0,.14,.058,.055],[.024,.146,.062,.055],[.041,.146,.064,.055]],12);
 p.oval(belt,.06,.052,0,.14,.043,.061,10,-.082);
 p.oval(dark,-.009,.087,0,.078,.078,.066,10);
 p.box(dark,-.038,.014,0,.089,.026,.11);
}

export function glove(p:Shape,r:number,index:number){
 const d=r+.016,c:Finish=index?brown:hand;
 p.oval(c,-.006,.003,-d,.047,.041,.0175,9);
 p.oval(brown,index?-.029:-.019,index?-.009:0,-d-.017,.044,.036,.03,8,index?.25:.14);
 for(let j=0;j<4;j++){
  const x=(j-1.5)*.018,a=r+.0087;
  p.tube(c,[[x,.02,-d],[x,a*.83,-a*.65],[x,a,.003],[x,a*.68,a*.76],[x,0,a],[x,-a*.51,a*.86]],.0095,p.high?9:6,p.high?6:5);
  if(p.high)p.oval(c,x,a*.9,-a*.42,.0102,.0097,.01,6);
 }
 const s=index?-1:1,a=r+.011;
 p.tube(brown,[[s*.034,-.008,-d],[s*.032,-a*.745,-a*.711],[s*.025,-a,0],[s*.012,-a*.842,a*.559]],.0115,7,6);
}
