import {Sculpt,sin,cos,tau,type Point} from '../theatre/vignetteSculpt';
import {glove,skin,gold,wine,lace,velvet} from './dress';

export function sleeve(s:Sculpt,lady:boolean,upper:boolean){
 if(upper){
  if(lady){
   s.lathe([[-.318,.014,.012],[-.3,.039,.044],[-.27,.044,.045],[-.2,.046,.051],[-.114,.057,.062],[-.056,.055,.059]],skin(true),14);
   s.lathe([[-.167,.053,.058],[-.152,.062,.062],[-.126,.081,.085],[-.079,.092,.098],
    [-.011,.087,.087],[.041,.068,.067],[.064,.014,.017],[.066,.001,.001]],0x1a6968,24,.061,9);
   s.lathe([[-.165,.057,.062],[-.157,.063,.064]],lace,16)
  }else{
   s.lathe([[-.332,.016,.021],[-.315,.05,.055],[-.278,.055,.06],[-.258,.049,.054],
    [-.202,.058,.066],[-.091,.068,.072],[-.016,.078,.08],[.04,.064,.067],[.057,.045,.046],[.065,.016,.017],[.066,.001,.001]],wine,19,.028);
   s.lathe([[-.077,.072,.077],[-.063,.074,.078],[-.056,.073,.076]],velvet,18,.03);
   s.lathe([[-.066,.0745,.0785],[-.063,.0745,.0785]],0xbf8a4d,18,.03)
  }
 }else{
  const c=lady?glove:wine;
  s.lathe([[-.248,.029,.031],[-.217,.035,.036],[-.178,.032,.037],[-.103,.044,.047],
   [-.052,.05,.053],[.013,.046,.051],[.04,.018,.019],[.043,.001,.001]],c,14,.023);
  if(lady)s.lathe([[-.04,.052,.056],[-.025,.05,.054],[-.011,.055,.059],[.012,.053,.056],[.018,.048,.049]],lace,16);
  else{
   s.lathe([[-.252,.034,.035],[-.223,.037,.039]],glove,14);
   s.lathe([[-.229,.042,.044],[-.172,.042,.046]],0x401d28,14);
   s.lathe([[-.191,.044,.046],[-.184,.044,.046]],gold,13)
  }
 }
}

type Span=[number,number];
export type Grip={prop:Span;front:Span;back:Span;pin:number};
function block(s:Sculpt,x:number,y:number,z:number,w:number,h:number,d:number,c:number){
 const p:Point[]=[];
 for(let i=0;i<8;i++)p.push([x+w*((i&1)-.5),y+h*(((i>>1)&1)-.5),z+d*((i>>2)-.5)]);
 for(const side of [[0,2,3,1],[4,5,7,6],[0,4,6,2],[1,3,7,5],[0,1,5,4],[2,6,7,3]])
  s.panel(side.map(i=>p[i]),c)
}
function fan(s:Sculpt){
 block(s,0,.004,.075,.018,.094,.01,0x955635);
 s.oval([0,-.032,.08],[.006,.006,.003],gold,7,4);
 const n=s.high?22:16;
 const at=(i:number,r:number):Point=>{
  const a=(i/n-.5)*1.84;
  return [r*sin(a),.044+r*cos(a),.075+(i%2?1:-1)*.006*r/.179]
 };
 for(let i=0;i<n;i++){
  const strip=(a:number,b:number,c:number)=>s.panel([at(i,a),at(i,b),at(i+1,b),at(i+1,a)],c);
  strip(.073,.093,i%2?0x166160:0x103e45);
  strip(.093,.156,i%2?0xf3d59e:0xd6ae70);
  strip(.156,.17,i%2?0x1a7471:0x204f54);strip(.17,.177,gold);
  if(i%2===0)s.sweep([[...at(i,0),.0025],[...at(i,.096),.0015]],0xc29154,5);
  const p=at(i,.137);
  if(i%2)s.oval(p,[.004,.008,.003],0x85452e,6,3,(.5-i/n)*1.84)
 }
 s.sweep([[...at(n,0),.003],[...at(n,.177),.002]],gold,5)
}
function ticket(s:Sculpt){
 block(s,-.045,.045,.075,.14,.076,.001,0xf4dbad);
 for(const y of [.014,.076])block(s,-.045,y,.0757,.129,.002,.0003,0x865331);
 for(const x of [-.062,-.047,-.032])s.oval([x,.045,.0757],[.004,.004,.0005],0x9d4329,6,3)
}

export function hold(s:Sculpt,lady:boolean):Grip{
 const c=lady?glove:skin(false);
 s.oval([0,0,.02],[.034,.041,.039],c,11,7);
 // One pad on each broad face of the ticket or the guard below the pivot.
 const pin=lady?.005:.0005;
 function pad(front:boolean):Span{
  const first=s.count,d=front?1:-1;
  const z=.075+d*(pin+.011);
  s.grid(12,6,c,(u,v)=>{
   const a=tau*u,b=3.128*(v-.5);
   return [.014*sin(a)*cos(b),.023+.011*sin(b),z+.011*cos(a)*cos(b)]
  },true);
  return [first,s.count]
 }
 const front=pad(true),back=pad(false);
 if(lady){
  for(let j=0;j<4;j++){
   const y=.023-.017*j;
   s.sweep([[-.015,y,.032,.011],[-.024,y,.059,.01],[-.023,y,.082,.009],
    [-.013,y,.095,.009],[0,y,.091,.009]],c,7)
  }
  s.sweep([[.021,-.012,.018,.016],[.029,.012,.039,.014],[.019,.023,.056,.012],[0,.023,.059,.01]],c,8)
 }else{
  for(let j=0;j<4;j++){
   const y=.023-.017*j;
   s.sweep([[-.018,y,.028,.011],[-.022,y,.051,.011],[-.013,y,.062,.01],[0,y,.064,.009]],c,7)
  }
  s.sweep([[.023,-.016,.026,.016],[.041,.004,.05,.013],[.04,.019,.079,.011],
   [.026,.023,.093,.011],[0,.023,.087,.009]],c,8)
 }
 const start=s.count;
 if(lady)fan(s);else ticket(s);
 return {front,back,prop:[start,s.count],pin}
}
export function free(s:Sculpt,lady:boolean){
 const c=lady?glove:skin(false);
 s.oval([0,0,.035],[.04,.024,.055],c,11,7);
 for(let j=0;j<4;j++){
  const x=(j-1.5)*.018,l=lady?.126-.005*j:[.112,.129,.139,.145][j];
  const bend=lady?.029:[.034,.026,.016,.003][j];
  s.sweep([[x,0,.058,.011],[x,.003,.083,.01],[x*1.09,bend*.30,l*.85,.009],
   [x*1.15,bend,l,.007],[x*1.15,bend+.002,l+.005,.002]],c,7)
 }
 const k=lady?-1:1;
 s.sweep([[k*.023,0,.017,.016],[k*.046,.01,.045,.013],[k*.051,.023,.069,.01],
  [k*.047,.023,.084,.005]],c,7)
}
