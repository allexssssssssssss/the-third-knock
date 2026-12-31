import type {BufferGeometry} from 'three';
import {Sculpt,sin,cos,tau} from '../theatre/vignetteSculpt';
import {glove,gold,skin} from './dress';
const bell=(x:number)=>Math.exp(-x*x);
const ease=(x:number)=>x<=0?0:x>=1?1:x*x*(3-2*x);
export type Features={face:number,ears:number[],lids:number[],brows:number[],lips:number[],eyes:number[]};
export function likeness(s:Sculpt,lady:boolean,marks:Features){
 const {eyes,ears,lids,brows,lips}=marks;
 const hair=lady?0x3d201b:0x989083,light=lady?0x653427:0xd7ceba,c=skin(lady);
 // Cross sections from the underside of the mandible to the crown.
 const rows=[
  [-.107,.014,.022,-.018,0],[-.103,.031,.073,-.014,0],[-.094,.045,.08,-.041,0],
  [-.081,.055,.08,-.065,0],[-.069,.061,.079,-.08,0],
  [-.057,.064,.085,-.087,0],[-.043,.066,.084,-.092,.002],
  [-.035,.068,.081,-.096,.009],[-.031,.069,.081,-.097,lady?.019:.026],
  [-.025,.07,.081,-.098,lady?.023:.031],[-.015,.071,.081,-.101,lady?.018:.024],
  [-.006,.072,.081,-.103,.015],[.004,.072,.079,-.104,.012],
  [.015,.073,.081,-.105,.009],[.026,.074,.085,-.104,.003],
  [.054,.073,.083,-.098,0],[.084,.063,.071,-.077,0],[.113,.039,.042,-.052,0],[.123,.003,.006,-.008,0]
 ];
 const front=s.high?24:16,rear=s.high?10:6;
 s.grid(front+rear,rows.length-1,c,(u,v)=>{
  const [y,w,f,b,n]=rows[Math.round(v*(rows.length-1))],i=u*(front+rear);
  const a=Math.PI*(i<=front?i/front-.5:.5+(i-front)/rear),l=sin(a);
  const x=l*w*(lady?1:1.07+.067*ease(-y*16)),r=Math.abs(x);
  const eye=bell((r-.031)/.021)*bell((y-.004)/.014);
  const cheek=bell((r-.044)/.023)*bell((y+.025)/.019);
  const fold=bell((r-.019+(y+.033)*.46)/.006)*bell((y+.045)/.016);
  const z=f*(1-.33*l*l-.67*l**6)+n*bell(x/.0135)+.006*bell((r-.012)/.006)*bell((y+.029)/.006)-.005*eye+.007*cheek-.0024*fold;
  return [x,y,(i>front?-b*cos(a):z)+(v===0?.036:0),i>front?.83:.97+.065*cheek-.5*eye-.19*fold-.22*bell((y+.036)/.009)*bell(x/.02)-.21*bell((y+.07)/.007)*bell(x/.021)]
 },true);
 // Seal the underside when the usher bends to read.
 const base=s.vertex(0,-.106,.036,c,.68);
 for(let i=0;i<front+rear;i++)s.face(base,(i+1)%(front+rear),i);
 marks.face=s.count;
 for(const k of [-1,1]){
  ears.push(s.count);
  const e=lady?.076:.082;
  s.oval([e*k,-.013,-.003],[.014,.029,.017],0xd99072,9,6,.15*k);
  s.grid(s.high?10:7,3,lady?0xd18266:0xbc7356,(u,v)=>{
   const a=tau*u,r=.05+.95*v;
   return [k*(e+.014+.003*sin(4*v)-.003*bell(v/.28)-.007*v**5),-.01+.021*r*sin(a),-.003+.012*r*cos(a),.42+.6*v]
  },true);
  ears.push(s.count);
  // One shared curve for the lid margins, lash and almond-shaped opening.
  const steps=s.high?10:6;
  function strip(lo:number,hi:number,color:number){
   s.grid(steps,hi-lo,color,(u,v)=>{
    const t=(2*u-1)*k,x=.031+.015*t,r=1-t*t;
    const row=lo+Math.round(v*(hi-lo));
    const y=.003+.001*t+r*[-.01,-.006,-.0036,.0048,.0068,.009,.013][row];
    const z=.076-.006*t-(lady?.006:.004)*t*t+r*[-.007,-.001,.002,.002,.0026,.0002,-.006][row];
    return [k*x,y,z,[.85,1,.73,.97,.84,1,.56][row]]
   })
  }
  lids.push(s.count);
  strip(0,2,lady?0xe39d81:0xbe805f);strip(2,3,0xe2c5ab);strip(3,4,0x4c2822);strip(4,6,lady?0xd59173:0xb57358);
  lids.push(s.count);
  eyes.push(s.count);
  s.oval([.031*k,.0034,.0784],[.0053,.0045,.0017],lady?0x203431:0x39241e,8,4,.3*k);
  s.oval([.031*k+.001,.005,.0801],[.0011,.0011,.0006],0xffefd8,5,3);
  eyes.push(s.count);
  brows.push(s.count);
  s.grid(s.high?9:6,2,lady?hair:0x655045,(u,v)=>{
   const t=k>0?u:1-u;
   return [k*(.012+.043*t),.02+.006*sin(t*3.3)+(v-.5)*(lady?.0045:.0054)*(1.18-t*t),
    .0858-.004*t-(lady?.018:.014)*t*t+.0008*sin(v*Math.PI)-.006*t**10,.94-.42*v]
  });
  brows.push(s.count);
  s.oval([k*.01,-.032,.092],[.0036,.0016,.0032],0x734133,6,3);
  if(lady){
   s.oval([k*.078,-.043,.006],[.005,.014,.005],gold,7,4);
   s.oval([k*.078,-.055,.006],[.007,.009,.007],glove,7,4)
  }else{
   s.sweep([[k*.066,.052,.014,.016],[k*.075,.016,.032,.014],[k*.072,-.032,.038,.014],
    [k*.059,-.068,.047,.011],[k*.049,-.077,.052,.002]],hair,9);
   s.sweep([[k*.067,.054,.02,.006],[k*.081,.012,.042,.005],[k*.078,-.031,.048,.004],
    [k*.056,-.07,.053,.001]],light,6)
  }
 }
 lips.push(s.count);
 for(const sign of [-1,1]){
  s.grid(s.high?12:8,2,lady?(sign>0?0xa34641:0xd27060):(sign>0?0x854538:0xaf6450),(u,v)=>{
   const t=2*u-1,r=1-t*t,h=sign>0?v:1-v;
   const seam=-.056-.0007*bell(t/.23);
   const bow=sign>0?.005+.002*bell((Math.abs(t)-.28)/.21):lady?.0055:.0048;
   return [.024*t,seam+sign*r*bow*h,.085-.004*t*t+r*(.0035+.002*sin(Math.PI*h)-.0048*h),.49+.62*sin(h*2.2)]
  })
 }
 if(!lady)for(const k of [-1,1]){
  s.grid(10,4,light,(u,v)=>{
   const t=k>0?u:1-u;
   return [k*(.043*t-.0005),-.055-.01*t**3+(.018-.017*t*t)*v,
    .09-.014*t*t-.011*t**4+.007*sin(v*Math.PI)-.006*v,.67+.36*v+.09*cos(23*t+v)]
  })
 }
 lips.push(s.count);

 s.grid(lady?(s.high?26:16):(s.high?28:18),lady?7:8,hair,(u,v)=>{
  // Retain the G36 crown and rear silhouette as the head pitches.
  const a=tau*u,temple=(1-ease(v*2))*ease(4*cos(a)+1);
  const line=.65*cos(a)-.045+(lady?0:.2*Math.max(0,cos(a)));
  const b=(line-.038*temple)*(1-v)+1.56*v,r=cos(b)*(1+.037*cos(9*a+3*v));
  return [(lady?.086:.089+.003*temple)*sin(a)*r,.004+.134*sin(b),-.012+.116*cos(a)*r,.88+.32*sin(11*a-4*v)+.14*cos(17*a-5*v)]
 },true);
 if(lady){
  s.oval([.006,.113,-.073],[.069,.062,.076],hair,11,6);
  for(let j=0;j<7;j++){
   const a=j*tau/7;
   s.oval([.043*cos(a),.119+.038*sin(a),-.113],[.029,.027,.035],j%2?hair:light,8,4,a)
  }
  for(const k of [-1,1])for(let i=0;i<4;i++)
   s.oval([k*(.063+.006*sin(i)),.06-.02*i,.047-.008*i],[.021,.023,.023],i%2?light:hair,8,4,.44*k);
  for(const k of [-1,1])s.sweep([[0,.081,.075,.008],[.029*k,.074,.078,.012],[.053*k,.061,.066,.011],[.067*k,.029,.044,.006]],light,7);
  s.sweep([[-.078,.048,.019,.005],[-.055,.106,.045,.007],[0,.133,.036,.008],
   [.053,.108,.04,.007],[.08,.042,.019,.005]],gold,7);
  for(let i=-3;i<=3;i++)s.oval([.015*i,.138-.002*i*i,.041],[.007,.009,.007],glove,7,4)
 }else{
  s.oval([0,.004,-.058],[.073,.102,.059],hair,16,9);
  for(let i=0;i<4;i++){
   const row:[number,number,number,number][]=[];
   for(let j=0;j<=12;j++){
    const a=(j/12-.5)*2.89;
    row.push([.079*sin(a),.023+(.071+.008*i)*cos(a)+.005*sin(a),.021+(.043-.004*i)*cos(a)-.004*i,.01+.004*cos(a)])
   }
   s.sweep(row,i%2?hair:light,7)
  }
 }
}

// Local shape keys. All displacements come from the same neutral buffer,
// even during reverse scrubbing through the few frames of the blink.
export function expression(g:BufferGeometry,lady:boolean,m:Features){
 const p=g.attributes.position,rest=p.array.slice(),rgb=g.attributes.color;
 const mask=new Float32Array(m.face);
 for(let i=0;i<m.face;i++){
  const x=Math.abs(p.getX(i)),y=p.getY(i),z=p.getZ(i);
  if(z<.032)continue;
  const cheek=bell((x-.043)/.022)*bell((y+.024)/.02);
  const heat=.235*cheek+.26*bell((x-.031)/.023)*bell((y-.005)/.015)+.17*bell(x/.018)*bell((y+.028)/.01);
  rgb.setXYZ(i,rgb.getX(i)*(1+.08*heat),rgb.getY(i)*(1-heat),rgb.getZ(i)*(1-.66*heat));
  mask[i]=cheek
 }
 return (t:number,turn:number,dx:number,dy:number)=>{
  const time=t-(lady?2.702:4.398);
  const start=turn*ease((time+.195)/.1)*(1-ease((time+.085)/.092));
  const settle=turn*ease((time+.005)/.145);
  const smile=(lady?.0058:.0036)*settle+.0009*turn-.0014*start;
  for(let i=0;i<m.face;i++)if(mask[i]){
   const j=i*3;
   p.setXYZ(i,rest[j],rest[j+1]+mask[i]*smile*.48,rest[j+2]+mask[i]*smile*.24)
  }
  for(let b=0;b<4;b+=2){
   const s=b-1,d=time+s*(lady?.009:-.007);
   const close=turn*ease((d+.075)/.069)*(1-ease((d-.009)/.095));
   const open=1-.995*close+(lady?.26:.13)*start-.12*settle;
   for(let i=m.lids[b];i<m.lids[b+1];i++){
    const j=i*3,x=rest[j],y=rest[j+1],line=.001+.063*(Math.abs(x)-.031);
    const edge=1-ease((Math.abs(y-.003)-.006)/.004);
    // Preserve the thickness of the dark edge when the sclera is hidden.
    const row=Math.floor((i-m.lids[b])*10/(m.lids[b+1]-m.lids[b]));
    const lash=row===6||row===7?.00145*close*ease((.015-Math.abs(Math.abs(x)-.031))/.01):0;
    p.setXYZ(i,x,y+edge*(y-line)*(open-1)+lash,rest[j+2])
   }
   for(let i=m.eyes[b];i<m.eyes[b+1];i++){
    const j=i*3;
    p.setXYZ(i,rest[j]+dx,.001+(rest[j+1]+dy-.001)*open,rest[j+2]-.39*s*dx-.003*close)
   }
   for(let i=m.brows[b];i<m.brows[b+1];i++){
    const j=i*3,w=1-Math.abs(rest[j])/.07;
    const lift=(lady?.006:.004)*start*(1+.22*s)+turn*.002-.002*close+settle*.001*s;
    p.setXYZ(i,rest[j],rest[j+1]+w*lift,rest[j+2]+.08*w*lift)
   }
  }
  for(let i=m.lips[0];i<m.lips[1];i++){
   const j=i*3,x=rest[j],r=Math.min(1,Math.abs(x)/.024);
   const lift=smile*r*r*(x>0?1:.77)*ease((-rest[j+1]-.039)/.014);
   p.setXYZ(i,x+x*lift*6,rest[j+1]+lift,rest[j+2]-.22*lift)
  }
  p.needsUpdate=true
 }
}
