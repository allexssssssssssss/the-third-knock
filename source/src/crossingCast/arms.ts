import {Sculpt,type Point,tau,sin,cos} from '../theatre/vignetteSculpt';
import {coat,satin,skin} from './tailor';
const linen=0xc9b594;
export function upper(s:Sculpt,run:boolean){
 const rows=[
  [-.344,.023,.027,.64],[-.317,.052,.058,.72],[-.289,.057,.060,.9],
  [-.266,.055,.054,.81],[-.244,.057,.061,1.10],[-.233,.054,.058,.86],
  [-.211,.060,.064,1.02],[-.17,.061,.067,.99],[-.086,.069,.074,1.04],
  [-.036,.077,.083,.92],[-.013,.08,.084,.86],[.001,.077,.081,1.09],
  [.026,.071,.073,1.03],[.042,.064,.063,.9],[.052,.049,.05,1.09],
  [.06,.027,.031,.88],[.063,.001,.001,.62]
 ];
 s.grid(s.high?21:12,rows.length-1,run?linen:coat,(u,v)=>{
   const [y,w,d,tone]=rows[Math.round(v*(rows.length-1))],a=tau*u;
   const bend=sin(v*Math.PI),gather=.044*sin(7*a-7*v)+.022*cos(4*a+v*4);
   const r=1+gather*bend;
   return [w*r*sin(a),y+.011*bend*sin(2*a+v*4),d*r*cos(a),tone*(1+gather*3)]
 },true);
 if(run){
   // The rolled cuff is a continuous section, with the lining turned in.
   s.lathe([[-.318,.044,.046,0,0,.62],[-.321,.06,.061,0,0,.8],[-.311,.065,.069],
    [-.298,.064,.067,0,0,.93],[-.284,.063,.065,0,0,.72],[-.278,.069,.071],
    [-.256,.07,.073,0,0,1.06],[-.249,.064,.067,0,0,.83],[-.238,.069,.073],
    [-.226,.067,.069],[-.219,.057,.059,0,0,.82]],0xdec7a3,17,.036)
 }
}
export function fore(s:Sculpt,k:number,run:boolean){
 const c=skin(run),paper=!run&&k<0,hi=s.high;
 s.lathe([[-.269,.025,.031,0,0,.83],[-.249,.029,.032],[-.228,.033,.036],
  [-.192,.035,.039],[-.137,.042,.047],[-.084,.048,.054],[-.056,.054,.059],
  [-.041,.052,.056,0,0,.79],[-.026,.055,.058],[.012,.051,.05],[.038,.022,.023],
  [.041,.001,.001]],run?c:coat,hi?18:13,run?.012:.036);
 if(!run){
  s.lathe([[-.273,.034,.036,0,0,.64],[-.27,.036,.038],[-.247,.036,.039]],0xe3d1b6,12);
  s.lathe([[-.257,.04,.042,0,0,.59],[-.252,.042,.044],
   [-.215,.043,.045],[-.207,.044,.046,0,0,.74],[-.204,.044,.046]],satin,14,.013);
  for(const y of [-.237,-.216])s.oval([k*.013,y,-.042],[.0056,.0058,.003],0xb79355,7,3)
 }
 // The wrist broadens into a flattened palm. From forearm space the
 // thumb crosses the near edge of the programme, fingers on the back.
 s.lathe([[-.348,.008,.027,0,0,.63],[-.337,.019,.04,0,.001*k,.88],
   [-.318,.024,.044,.002,.001*k],[-.289,.025,.041,.004],[-.269,.025,.034],
   [-.257,.026,.032,0,0,.79],[-.247,.023,.024,0,0,.62]],c,hi?17:12,.022);
 for(let i=0;i<4;i++){
   const z=.032-.021*i,r=[.0101,.0102,.0097,.0086][i];
   const l=[.076,.081,.077,.063][i],h=run?.363+.005*sin(i*1.7):.321+l;
   const curl=run?.030:paper?.021:.024;
   s.sweep([[.009*k,-.312,z,r*.85],[.014*k,-.33,z,r],
    [.012*k,-(run?.346:.352),z,r*1.03],[.005*k,-h+.005,z,r*.94],
    [-k*curl*.53,-h,z+.001,r*.89],[-k*curl,-h+(run?.021:.012),z+.003,r*.75],
    [-k*curl,-h+(run?.024:.016),z+.003,.001]],c,hi?10:6);
   if(hi){
    // Dorsal knuckle and the compressed fold behind the middle joint.
    s.oval([.015*k,-.325,z],[.009,.013,r],c,7,4);
    s.sweep([[k*.019,-.345,z-r*.52,.0006],[k*.022,-.347,z,.0008],
      [k*.019,-.345,z+r*.52,.0006]],run?0x9f593c:0xc08059,4)
   }
 }
 const grip=paper?.038:run?.042:.035;
 s.sweep([[-.01*k,-.28,.023,.017],[-.021*k,-.297,.035,.016],
   [-grip*k,-.317,.042,.013],[-grip*k,-.337,.031,.012],
   [-grip*k,-.347,.016,.01],[-grip*k,-.349,.014,.003]],c,hi?10:7);
 if(hi)s.oval([-k*(grip+.009),-.342,.024],[.002,.006,.008],run?0xc88b69:0xe2a782,7,4,-.34*k);
 if(paper){
  const corner=(u:number,v:number):Point=>[-k*(.026+.018*u+.006*Math.abs(v-.5)),-.33-.117*u,-.031+.095*v+.024*u];
  for(const j of [0,.5])s.panel([corner(0,j),corner(1,j),corner(1,j+.5),corner(0,j+.5)],j?0xffefc8:0xdac69f);
  s.sweep([[...corner(0,.5),.0014],[...corner(1,.5),.0014]],0xfff8dd,5)
 }
}
