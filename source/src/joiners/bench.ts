import {rail} from './rail';
import {ribbon} from './ribbon';
import {type Kit,type Point,type Batch,joint,shade,tint,brass,oak,walnut,steel,pi,sin,cos,tau,noise} from './kit';
import {profile} from './hands';
import {planeIron} from './planeIron';
export const top=.89,track=-.05;
export const knob=(s:number)=>s<0?.147:.133;
export const grip=(s:number)=>s<0?-.158:.139;
function hardware(k:Kit,shadow:Batch){
  const b=k.batch('bench','timber'),m=k.batch('dogs','metal');
  const plank=0x956039;
  for(let j=0;j<3;j++)b.box(0,.746,-.17+j*.18,3.19,.119,.179,tint(plank,.92+.086*j));
  for(const s of [-1,1]){
    const x=s*1.186;
    for(const f of [-1,1]){
      const z=.012+f*.171;
      b.box(x,.356,z,.154,.712,.152,plank);
      b.box(x,.795,z,.146,.022,.143,0x684128);
      b.box(x,.204,z,.198,.101,.166,0x845032);
      b.rod([x,.701,z],[x-s*.456,.276,z],.034,walnut,.034,5);
      for(const h of [.202,.613,.648])b.rod([x,h,z+.065],[x,h,z+.081],.015,0x4c2915);
      shade(shadow,x,.002,z,.22,.193,.96);
    }
    b.box(x,.221,.012,.111,.152,.469,oak);
    b.box(x,.631,.012,.118,.113,.466,walnut);
    b.box(0,.249,.012+s*.17,2.464,.092,.11,0x724425);
    b.box(0,.651,.012+s*.169,2.34,.071,.095,0x62311a);
    b.box(s*1.552,.752,.009,.094,.126,.563,0x8a5027);
  }
  for(let i=0;i<7;i++){
    const u=-1.392+i*.464;
    b.rod([u,.735,.261],[u,.735,.284],.012,0x582e19,.012,8);
    b.rod([u,.735,.283],[u,.735,.285],.008,0xc58844,.008,8);
  }
  shade(shadow,0,.0019,.009,1.924,.745,.49);
  // Wooden screw and sliding tommy bar on the near apron.
  b.box(-1.137,.689,.311,.591,.207,.089,0xab7545);
  for(const x of [-1.312,-.976]){
    b.rod([x,.68,.176],[x,.68,.411],.042,walnut);
    b.rod([x,.68,.355],[x,.68,.446],.062,oak,.061,8);
    const p=(u:number):Point=>[x+.041*u,.68+.125*u,.41];
    b.rod(p(-1.28),p(.84),.012,0xc1884e);
    for(const t of [-1.28,.84])b.egg(...p(t),.019,.019,.019,walnut);
    if(k.high)b.cord(t=>[x+.042*sin(t*9*tau),.68+.042*cos(t*9*tau),.256+.051*t],.004,oak,74,4);
  }
  for(let j=0;j<14;j++){
    const x=-1.48+j*.224;
    b.box(x,.8056,.207,.027,.0011,.03,0x351e11);
    if(j%5===0)b.box(x,.812,.207,.026,.019,.029,oak);
  }
  for(const s of [-1,1]){
    b.box(s*1.4185,.829,track,.077,.062,.164,0x603721);
    b.box(s*1.4215,.836,track,.083,.031,.187,0x744626);
    for(const j of [-1,1])m.post(s*1.42,.851,track+.049*j,.008,.003,steel);
  }
  // Driven holdfast at the far end, with a sacrificial leather pad.
  const x=1.30;
  m.post(x,.773,.126,.017,.192,0x353739);
  m.cord(t=>[x,.96+.034*sin(t*pi)-.044*t,.126-.17*t],.017,0x424247,18);
  m.box(x,.913,-.044,.058,.017,.045,steel);
  b.box(x,.897,-.044,.077,.014,.074,walnut);
  // A brass-hinged folding rule and beech striking mallet.
  for(let j=0;j<2;j++){
    const ang=-.103+j*.27,X=.691,Y=.8105+j*.01,Z=.138;
    const p=(u:number,v:number):Point=>[X+u*cos(ang)+v*sin(ang),Y,Z-u*sin(ang)+v*cos(ang)];
    b.box(...p(.184,0),.394,.01,.036,0xd9a457,0,ang);
    for(let i=1;i<=35;i++){
      const d=i%5?.009:.021;
      const [x,y,z]=p(.01*i,.017-d/2);
      b.box(x,y+.00549,z,.0013,.001,d,0x73431e,0,ang);
    }
  }
  m.post(.691,.805,.138,.017,.026,brass,.017,12);
  m.post(.691,.83,.138,.006,.003,steel);
  b.box(-.55,.853,.145,.123,.095,.159,0xb67d44,0,-.12,0);
  b.rod([-.595,.846,.139],[-.214,.823,.185],.021,walnut,.016);
  b.egg(-.209,.824,.187,.013,.018,.017,oak);
  for(let j=0;j<96;j++){
    const x=2.94*noise(j)-1.47,z=.067+.174*noise(j+81);
    b.box(x,.8067,z,.002+.033*noise(j*7),.001,.0019,noise(j+3)>.4?0xc48b50:0x5d3724,0,.5*(noise(j+9)-.5));
  }
  b.mount(k.root);m.mount(k.root);
  const finish=rail(k,top,track);
  const under=k.batch('contact.table','shade');
  for(let j=-2;j<=2;j++)shade(under,j*.508,.8065,track,.64,.143,.61);
  shade(under,-.52,.807,.149,.195,.127,.63);shade(under,.89,.807,.132,.32,.073,.43);
  under.mount(k.root);return finish;
}
function plane(k:Kit){
  const b=k.batch('plane','plane'),m=k.batch('blade','metal');
  const knobs:number[]=[];
  planeIron(b,m);
  for(const s of [-1,1]){
    m.rod([-.066,.047,s*.040],[-.066,.047,s*.043],.005,0x8c6839,.0046,k.high?14:8);
    const h=knob(s),x=grip(s);
    const rings=profile.map(([d,r])=>[h-d,r,r,0,x]).reverse();
    knobs.push(b.xyz.length/3);
    // Same turned profile under both hands. Dull the wood under the
    // curled fingers and let the polished return of the neck catch light.
    const shade=[.56,.72,1.21,1.05,.74,.66,.52,.48,.46,.43,.42];
    const rows=[[.059,.032,.032,0,x],[.071,.031,.031,0,x],...rings];
    b.loft(rows.map((row,i)=>[...row,shade[i]]),s<0?0x743a1c:0x8a4c25,k.high?36:24);
    const n=k.high?30:18;
    m.post(x,.067,0,.0336,.003,0x83592e,.0332,n);
    m.post(x,.07,0,.0332,.002,0xb58343,.03145,n);
  }
  const tool=b.mount(k.root);const edge=m.mount(tool);
  for(const s of [-1,1]){
    joint(tool,'handle'+s,grip(s),knob(s),0);
    for(const d of [-1,1])joint(tool,'sole'+s+'_'+d,s*.173,0,d*.032);
  }
  joint(edge,'mouth',.01,.068,0);
  tool.userData.knobs=knobs;
  return tool;
}

function curls(k:Kit){
  const chips=k.batch('fallen_shavings','shaving');
  for(let i=1;i<=47;i++){
    const floor=i>22,x=(noise(i+854)-.5)*(floor?2.85:1.55);
    const z=floor?.36+.54*noise(38*i):.078+.155*noise(15*i);
    const r=.006+.015*noise(1+i*6),n=1.1+noise(i*7)*1.7;
    const angle=noise(i+23)*pi;
    chips.grid(k.high?26:14,1,(u,v)=>{
      const t=u*tau*n,l=u*.05+v*.012,a=r*(1-u*.54)*sin(t);
      chips.vertex([x+a*cos(angle)-l*sin(angle),(floor?.001:.806)+r+r*(1-u*.54)*cos(t),z+a*sin(angle)+l*cos(angle)],
        i%3?0xf0c47c:0xc68c48,u,v,.8+.21*sin(t));
    });
  }
  chips.mount(k.root);
  return ribbon(k,top,track);
}
export function bench(k:Kit){
  const shadow=k.batch('floor_contacts','shade'),finish=hardware(k,shadow);
  const tool=plane(k),shave=curls(k);
  const shadeTool=k.batch('plane_contact','shadeTool');shade(shadeTool,0,.0006,0,.264,.055,.86);
  const contact=shadeTool.mount(k.root);
  return {tool,shadow,shave,contact,finish};
}
