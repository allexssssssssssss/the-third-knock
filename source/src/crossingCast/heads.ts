import {type Sculpt,type Point,type Path,tau,cos,sin} from '../theatre/vignetteSculpt';

const bell=(x:number)=>Math.exp(-x*x);
const pi=Math.PI;

// The guest's nape is in view for several seconds. The other man crosses
// almost at arm's length, first in profile, then turning into the light.
export function face(s:Sculpt,run:boolean){
 const skin=run?0xc88760:0xd69b70,hair=run?0x37211a:0x49281e,hi=s.high;
 const warm=run?0x9e513c:0xb76a4a,dark=0x2a1918;
 // Horizontal sections through chin, masseter, cheek and brow.
 const rings=[
  [-.112,.012,.060,.035,0],[-.107,.030,.077,.002,0],[-.096,.045,.084,-.031,0],
  [-.082,.056,.082,-.057,0],[-.069,.061,.079,-.076,0],[-.056,.065,.084,-.086,0],
  [-.043,.068,.083,-.091,.003],[-.033,.070,.082,-.096,.009],[-.027,.072,.083,-.099,.026],
  [-.019,.074,.084,-.102,.030],[-.006,.075,.083,-.104,.021],
  [.008,.076,.081,-.106,.015],[.018,.075,.080,-.105,.012],[.029,.075,.086,-.103,.008],
  [.047,.074,.086,-.097,.003],[.070,.069,.080,-.09,0],[.095,.056,.061,-.067,0],
  [.114,.029,.033,-.032,0],[.119,.002,.004,-.005,0]
 ];
 const rows=hi?rings:rings.filter((_,i)=>![1,4,6,10,16].includes(i));
 s.grid(hi?44:22,rows.length-1,skin,(u,v)=>{
  const [y,w,f,b,nose]=rows[Math.round(v*(rows.length-1))];
  const a=u*tau,k=sin(a),c=cos(a),x=w*k*(run&&y<-.03?1.055:1);
  if(c<0)return [x,y,-b*c,.67];
  const d=Math.abs(x),orbit=bell((d-.031)/.022)*bell((y-.009)/.012);
  const cheek=bell((d-.049)/.021)*bell((y+.019)/.022);
  const z=f*(1-.305*k*k-.695*k**6)+nose*bell(x/(run?.0128:.011))+
    .0065*cheek-.0062*orbit+.009*bell((d-.012)/.006)*bell((y+.031)/.008);
  const shade=1-.41*orbit+.098*cheek-.23*bell((y+.036)/.007)-
    .2*bell((y+.076)/.011)-.20*bell((y+.099)/.017);
  return [x,y,z,shade*(run&&y<-.043?.81:1)]
 },true);

 for(const side of [-1,1]){
  // The ear rolls back around a darker concha. Leave a clear channel
  // between the temple, the ear rim and the hair at the back of the neck.
  const outer=[.002,.49,.81,.99,1,.68,.16];
  const xoff=[.076,.077,.085,.081,.075,.068,.064];
  s.grid(hi?13:9,6,skin,(u,v)=>{
   const j=Math.round(6*v),a=tau*u*side,r=outer[j];
   const y=.027*r*cos(a),z=.017*r*sin(a)-.006-.21*y;
   return [side*(xoff[j]+y*.045),y-.008,z,[.36,.52,.98,1.08,.8,.68,.6][j]]
  },true);
  s.sweep([[side*.076,-.023,-.004,.002],[side*.080,-.005,-.009,.003],
    [side*.08,.002,-.004,.002],[side*.078,.004,.002,.001]],warm,5);
  const x=side*.031,y=.009+(run?.001*side:0);
  const iris=x-(run?.0020:.0006),lid=run?.0053:.004;
  const socket=(d:number)=>.0827-5.48*d*d;
  const eye=(t:number,h:number):Point=>{
    const d=x+side*.015*t;
    return [d,y+(lid*h-.0008)*(1-t*t)+t*.0008,socket(d)+.0017*(1-t*t)]
  };
  s.grid(hi?10:6,3,run?0xdbc8ac:0xbfa789,(u,v)=>{
   const p=eye(u*2-1,v*2-1);
   return [...p,.58+.29*sin(v*pi)]
  });
  s.oval([iris,y-.00015,socket(iris)+.0013],[.0048,.0048,.0019],dark,9,4);
  if(hi)s.oval([iris-.001,y+.001,socket(iris)+.0033],[.001,.00086,.0005],0xeee5ca,5,2);
  const lidLine=(h:number,r:number):Path[]=>[-1,-.5,0,.5,1].map(t=>[...eye(t,h),r*(1-.57*t*t)]);
  s.sweep(lidLine(1,.00128),0x533026,5);
  if(hi)s.sweep(lidLine(-1,.0014),warm,5);
  const raised=run?.0036*(side===1?1:.48):0;
  s.sweep([[side*.013,.024+raised,.088,.0014],[side*.024,.027+raised,.0855,.0036],
   [side*.034,.03+.54*raised,.082,.0038],[side*.046,.028,.075,.0028],
   [side*.058,.021,.055,.0009]],hair,6);
  s.oval([side*.0105,-.032,.0955],[.0036,.00145,.0027],0x763c2a,6,3)
 }
 // A caught breath for the stagehand, closed lips for the guest.
 s.oval([0,-.057,.084],[.023,run?.0049:.0016,.0036],0x411d1b,9,4);
 s.sweep([[-.019,-.058,.081,.001],[0,run?-.064:-.06,.085,.0034],[.018,-.059,.081,.001]],warm,7);
 if(run)for(const k of [-1,1])s.sweep([[0,-.044,.084,.002],[.009*k,-.046,.085,.0045],
   [.018*k,-.05,.082,.0038],[.028*k,-.056,.076,.001]],hair,7);

 const cap=(a:number,v:number,add=0):Point=>{
  const c=cos(a),k=sin(a);
  const edge=(c>0?.059*c-.006:.073*c-.008)+.004*sin(5*a+.6)+.017*bell((Math.abs(k)-1)/.042);
  const b=Math.asin((edge-.007)/.134)*(1-v)+v*1.553;
  const wave=.022*sin(8*a-4*v)+.017*cos(13*a+3*v)+.018*cos(5*a+7*v);
  const r=cos(b)**.86*(1+wave);
  return [k*(.084+add)*r,.007+(.134+add)*sin(b),-.012+c*(.118+add)*r]
 };
 s.grid(hi?32:20,hi?11:7,hair,(u,v)=>{
   const a=tau*u,p=cap(a,v);
   return [...p,.85+.06*cos(12*a-3*v)+.13*v]
 },true);
 // Shallow overlapping locks take their curvature from the skull. The
 // combed crown and the swept-back forelock have separate partings.
 const count=run?15:18;
 for(let i=0;i<count;i++){
  const base=tau*i/count+.083*sin(2.4*i),flow=(run?.51:.79)+.29*sin(i*4.7);
  s.grid(hi?4:2,hi?7:5,hair,(u,v)=>{
   const a=base+flow*v+.17*sin(5*v+i*2.7)+(u-.5)*(tau/count)*(.12+1.22*sin(pi*v));
   const h=v*(.69+.12*sin(i))+.017+.128*cos(i*3)**2;
   const curl=(.002+.006*sin(pi*u))*sin(pi*v)**.64-.0006;
   return [...cap(a,h,curl),.94+.16*sin(pi*u)+.095*cos(15*v+base)+.06*sin(11*i)]
  })
 }
 for(const side of [-1,1]){
  s.sweep([[side*.057,.067,.048,.013],[side*.074,.036,.028,.013],
   [side*.071,.007,.016,.010],[side*.07,-.025,.017,.007],[side*.064,-.047,.019,.002]],hair,7);
  // A lock behind the ear, tapered towards the nape.
  s.sweep([[side*.071,.031,-.056,.014],[side*.079,.005,-.044,.011],
   [side*.072,-.029,-.047,.008],[side*.055,-.058,-.058,.002]],hair,7)
 }
 // A wavy, swept forelock tapers under the crown. The varying
 // hairline leaves the two temples and the arch of each ear exposed.
 s.grid(hi?20:12,hi?7:4,hair,(u,v)=>{
  const a=(u-.5)*2,w=sin(Math.PI*u),c=sin(Math.PI*v);
  const wave=.0065*cos(8*u+.33)+.004*sin(19*u+3*v);
  const fringe=(run?.05:.058)+wave+.013*u;
  const x=a*.066+.014*c*w,y=fringe+v*(.043*w+.009);
  const z=.083-.045*a*a+.008*w+.008*c+.0032*sin(18*u-4*v)-.029*v*v;
  return [x,y,z,.86+.18*sin(16*u-5*v)+.16*c]
 });
 if(hi)for(const side of [-1,1])for(let i=0;i<2;i++){
  const x=.045+.014*i;
  s.sweep([[side*x,.048,-.094,.002],[side*(x+.007),.018,-.096+i*.012,.006],
   [side*(x+.008),-.009,-.097+i*.012,.007],[side*x,-.04,-.093+i*.012,.004],
   [side*(x-.012),-.056,-.09+i*.014,.001]],hair,5)
 }
}
