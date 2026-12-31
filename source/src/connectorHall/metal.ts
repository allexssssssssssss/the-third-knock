import {type Craft,type Place,M,PI,cos,sin,bronze,gilt,paleGold,iron,black} from './craft';

export function knob(k:Craft,x:number,y:number,z:number,polished:boolean){
 const c=polished?gilt:0x9a713b;
 k.box(x,y,z,.066,.232,.014,bronze,M.metal);
 k.box(x,y,z+.008,.053,.211,.010,c,M.metal);
 for(const s of [-1,1]){
  k.rod([x,y+s*.089,z+.012],[x,y+s*.089,z+.015],.0063,black,M.iron,.0025);
  k.rod([x,y+s*.115,z-.003],[x,y+s*.115,z+.012],.03,c,M.metal,.018)
 }
 k.box(x,y-.048,z+.016,.011,.033,.006,black,M.iron);
 k.rod([x,y+.029,z],[x,y+.029,z+.031],.034,bronze,M.metal,.017);
 k.rod([x,y+.029,z+.031],[x,y+.029,z+.092],.014,c,M.metal,.019);
 k.lathe(x,y+.029,z+.096,[[-.037,.006],[-.032,.027],[-.022,.04],[.002,.044],[.023,.037],[.034,.024],[.037,.003]],c,M.metal);
 k.rod([x,y+.029,z+.133],[x,y+.029,z+.145],.019,paleGold,M.metal,.007)
}

export function lightBracket(k:Craft,h:number,oil=false){
 const outside=k.public,depth=outside?.405:k.kind==='artists'?.235:.307;
 const metal=oil?iron:bronze,gold=oil?0x92633b:gilt;
 const peg=(a:Place,b:Place,r:number,c=metal)=>k.rod(a,b,r,c,M.metal);
 // Oval bosses at the top and foot of the wall plate, and the curved stay.
 k.box(0,h-.143,.036,.098,.527,.068,metal,M.metal);
 k.box(0,h-.143,.074,.063,.474,.012,gold,M.metal);
 for(const sign of [-1,1]){
  const y=h-.143+sign*.21;
  k.rod([0,y,.04],[0,y,.084],.069,metal,M.metal,.053);
  k.rod([0,y,.084],[0,y,.097],.033,gold,M.metal,.014);
  k.box(0,y,.098,.016,.003,.003,black,M.iron)
 }
 if(outside){
  k.lathe(0,h-.155,.083,[[-.214,.006],[-.175,.018],[-.156,.027],[-.1,.013],[.08,.026],[.118,.042],[.154,.018],[.22,.008]],gold,M.metal);
  k.scroll(k.high?21:13,u=>{
   const a=2.5*PI*u-.3,r=.02+.126*u;
   return [0,h-.252+r*sin(a),.19+r*cos(a)]
  },.013,gold,M.metal);
  k.scroll(k.high?14:9,u=>[0,h-.147-.043*sin(PI*u),.067+(depth-.067)*u],.024,metal,M.metal);
  k.scroll(k.high?16:8,u=>[0,h-.392+.244*u*u,.055+(depth-.055)*u],.014,gold,M.metal);
  k.lathe(0,h,depth,[[-.249,.008],[-.22,.036],[-.192,.018],[-.166,.036],[-.137,.04],
   [-.109,.093],[-.096,.115],[-.078,.116],[-.07,.07]],bronze,M.metal);
  k.lathe(0,h,depth,[[-.122,.068],[-.11,.105],[-.101,.108],[-.097,.07]],gilt,M.metal);
  k.lathe(0,h,depth,[[-.154,.022],[-.149,.043],[-.141,.046],[-.133,.023]],paleGold,M.metal);
  // A real translucent-looking opaline cup. No additive halo cards.
  k.lathe(0,h,depth,[[-.085,.066],[-.051,.103],[-.003,.117],[.045,.113],[.093,.087],
    [.135,.075],[.16,.096],[.172,.103],[.177,.096],[.169,.087],[.134,.066]],0xffca76,M.globe,k.high?18:11);
  k.lathe(0,h,depth,[[.16,.094],[.169,.108],[.174,.11],[.18,.096]],gilt,M.metal);
  for(let i=0,n=k.high?10:6;i<n;i++){
   const a=2*PI*i/n;
   k.rod([.105*sin(a),h-.09,depth+.105*cos(a)],[.117*sin(a),h-.028,depth+.117*cos(a)],.012,gold,M.metal,.002,4)
  }
 }else{
  peg([0,h+.064,.069],[0,h+.242,.083],.016);
  peg([0,h+.229,.083],[0,h+.221,depth],.017);
  k.lathe(0,h,.083,[[.215,.024],[.243,.024],[.261,.009]],gold,M.metal,7);
  peg([0,h-.168,.045],[0,h-.166,depth],.021);
  peg([0,h-.335,.047],[0,h-.177,depth-.012],.011);
  k.lathe(0,h,depth,[[-.199,.014],[-.171,.028],[-.16,.083],[-.142,.094],[-.124,.078]],metal,M.iron);
  k.lathe(0,h,depth,[[-.139,.059],[-.12,.072],[.102,.075],[.13,.068]],0xffb754,M.globe);
  k.lathe(0,h,depth,[[.123,.082],[.146,.11],[.171,.09],[.2,.038],[.231,.03],[.246,.003]],metal,M.iron);
  for(const y of [-.124,.059,.124])k.lathe(0,h+y,depth,[[-.005,.079],[.005,.079]],gold,M.metal);
  for(let i=0;i<6;i++){
   const x=.079*cos(i*PI/3),z=depth+.079*sin(i*PI/3);
   peg([x,h-.14,z],[x,h+.14,z],.006)
  }
 }
 k.source(0,h+.014,depth,outside?.97:oil?.48:.65)
}
