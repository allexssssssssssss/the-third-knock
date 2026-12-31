import { seeded } from '../director/math';
import { Frame, Joinery, type Point } from './joinery';
import { inclinedDeck } from './rake';
import {benchWork} from './bench';
import {liftingBlock} from './tackle';
import {postKeys} from './keys';

const walnut=0x66371f, beech=0xc08147, cut=0xd6a065, edge=0xe6b574;
const iron=0x4a4941, horn=0x914f26;
const rake=new Frame(0,0,0,true);

/** A bent shaving starts on the surface, then turns back on itself. */
function curl(j:Joinery,f:Frame,y:number,r:number,pitch:number,n:number,tint:number) {
  function edgeAt(t:number,side:number) {
    const a=2.5*Math.PI*t, w=r*(1-.5*t);
    return f.at(Math.sin(a)*w,y+r-Math.cos(a)*w,t*pitch+side*r*(.68-.24*t));
  }
  for(let k=0;k<n;k++){
    const a=k/n,b=(k+1)/n;
    j.face(edgeAt(a,-1),edgeAt(a,1),edgeAt(b,1),edgeAt(b,-1),tint,.95-.25*b);
  }
}

/** A wooden jointer by the snap line. The contrasting wedge, iron and
 * through handle need distinct silhouettes at a distance of two metres. */
function jointer(j:Joinery,ao:Joinery,high:boolean) {
  const f=new Frame(6.03,-1.79,.47,true);
  ao.contact(.018,0,.005,.373,.117,.64,f,16);
  ao.contact(0,0,.003,.302,.073,.74,f,16);
  j.block(0,.006,0,.468,.012,.082,walnut,f);
  j.block(0,.046,0,.466,.068,.084,beech,f);
  j.block(0,.084,0,.452,.008,.072,cut,f);
  for(const s of [-1,1]){
    j.face(f.at(-.233,.080,.042*s),f.at(.233,.080,.042*s),
      f.at(.226,.088,.036*s),f.at(-.226,.088,.036*s),edge);
    j.face(f.at(.233*s,.080,-.042),f.at(.233*s,.080,.042),
      f.at(.226*s,.088,.036),f.at(.226*s,.088,-.036),edge);
  }
  // Mortise in the stock, dark iron bed and inclined locking wedge.
  j.block(.023,.089,0,.094,.002,.048,0x391f14,f);
  j.block(.010,.142,0,.012,.106,.045,iron,f,-.095);
  j.block(.028,.127,0,.025,.076,.044,horn,f,-.066);
  j.block(-.036,.164,0,.032,.009,.048,beech,f,-.006);
  j.block(-.086,.195,0,.015,.006,.046,0xaca495,f,-.004);
  for(const z of [-.034,.034])j.block(.011,.096,z,.049,.018,.012,horn,f);
  j.block(.01,.106,0,.018,.016,.074,walnut,f);
  // The tote is open in the middle. Elliptical sections follow the handle
  // so its grip reads even against the darker floorboards.
  const path=[
    [-.208,.085,.014],[-.201,.119,.015],[-.19,.166,.016],[-.19,.192,.019],
    [-.171,.194,.015],[-.141,.186,.014],[-.123,.164,.012],[-.130,.132,.011],
    [-.136,.119,.012],[-.13,.098,.017],[-.121,.083,.021]
  ];
  const rings:Point[][]=[], n=high?10:6;
  for(let i=0;i<path.length;i++){
    const [x,y,r]=path[i], a=path[Math.max(0,i-1)], b=path[Math.min(path.length-1,i+1)];
    const angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
    const ring:Point[]=[];
    for(let k=0;k<n;k++){
      const t=2*Math.PI*k/n, radial=r*Math.cos(t);
      ring.push(f.at(x-Math.sin(angle)*radial,y+Math.cos(angle)*radial,.017*Math.sin(t)));
    }
    rings.push(ring);
    if(i>0)for(let k=0;k<n;k++){
      const l=(k+1)%n, p=rings[i-1];
      j.face(p[k],ring[k],ring[l],p[l],horn,k%2?.92:1);
    }
  }
  j.block(-.166,.091,0,.111,.011,.047,walnut,f);
  j.block(.146,.093,0,.041,.01,.04,horn,f);
  for(let k=0;k<(high?10:6);k++){
    const n=high?10:6, a=k*2*Math.PI/n, b=(k+1)*2*Math.PI/n;
    const profile=[[.096,.013],[.126,.011],[.14,.02],[.153,.019],[.158,.012],[.159,.001]];
    const p=(t:number,[y,r]:number[])=>f.at(.146+r*Math.sin(t),y,r*Math.cos(t));
    for(let i=1;i<profile.length;i++)
      j.face(p(a,profile[i-1]),p(b,profile[i-1]),p(b,profile[i]),p(a,profile[i]),horn);
  }
  const [x,,z]=f.at(.048,0,0);
  curl(j,new Frame(x,z,.47,true),.09,.023,.012,high?22:14,edge);

  const random=seeded(9128);
  for(let i=0;i<(high?20:9);i++){
    const a=random()*5.2-.85, dx=.17+.44*random(), dist=.12+.21*random();
    const u=.045+dx*Math.cos(a),v=dist*Math.sin(a);
    if(Math.abs(u)<.26&&Math.abs(v)<.112)continue;
    const [x,,z]=f.at(u,0,v);
    const r=.009+.012*random(), sliver=new Frame(x,z,random()*5,true);
    curl(j,sliver,0,r,.032+random()*.03,high?14:9,i%2?edge:cut);
    ao.contact(.002,0,.018,r*1.6,.062,.64,sliver,8);
  }
  // Narrow offcuts and flecks left by the blade. Keep the cord's value
  // higher and its line continuous.
  for(let i=0;i<(high?43:15);i++){
    const x=6+random()*1.08-.45,z=-1.74+random()*.54-.36;
    const f=new Frame(x,z,random()*Math.PI,true);
    const l=.007+random()*.04;
    j.face(f.at(-l,.001,0),f.at(l,.001,.004),f.at(l*.52,.002,.009),f.at(-l*.55,.001,.007),
      i%3?beech:edge);
  }
}

/** Paired trestles carry one piece with a half-lap to cut at its near end.
 * The two trestles are separate and could be lifted away individually. */
function trestles(j:Joinery,ao:Joinery,high:boolean){
  const f=new Frame(5.29,-3.26,-.24,true);
  for(const x of [-.875,.875]){
    for(const s of [-1,1]){
      for(const end of [-1,1]){
        const u=x+.267*end, v=.371*s;
        j.block(u,.35,v,.073,.70,.079,end<0?horn:beech,f,-.066*end,-.212*s);
        ao.contact(u,0,v,.152,.162,.72,f);
      }
      j.block(x,.204,s*.357,.636,.087,.042,walnut,f);
      if(high)for(const e of [-1,1])
        j.block(x+e*.249,.209,s*.381,.025,.025,.011,iron,f);
    }
    j.block(x,.2875,0,.078,.08,.725,horn,f);
    for(let k=-1;k<=1;k++)j.block(x+k*.191,.751,0,.184,.102,.794,cut,f);
    ao.contact(x,0,0,.62,.75,.38,f);
  }
  benchWork(j,ao,f,high);
  const scatter=seeded(1814);
  for(let i=0;i<(high?11:4);i++){
    const x=5.27+(scatter()-.5)*1.12,z=-2.47+(scatter()-.5)*.51;
    const r=.009+.016*scatter();
    curl(j,new Frame(x,z,scatter()*6,true),0,r,.032+scatter()*.037,high?14:9,i%2?beech:cut);
    ao.contact(x,0,z,.045,.064,.54,rake,8);
  }
}

export function carpentry(j:Joinery,ao:Joinery,high:boolean){
  trestles(j,ao,high);
  jointer(j,ao,high);
  liftingBlock(j,ao,high);
  postKeys(j,ao,high);
  // A low stack adjacent to the existing pair at x=3.2 and 3.6.
  for(const z of [-4.94,-7.24]){
    j.block(2.40,.058,z,.854,.116,.147,walnut,inclinedDeck);
    ao.contact(2.40,0,z,.57,.276,.64,inclinedDeck);
  }
  for(let i=0;i<3;i++){
    const x=2.13+i*.267;
    j.block(x,.18,-6.12+i*.103,.239,.128,3.54,beech,inclinedDeck);
    ao.contact(x,0,-6.08,.285,2.61,.43,inclinedDeck);
  }
  for(const z of [-4.94,-7.24])j.block(2.4,.267,z,.773,.046,.09,horn,inclinedDeck);
  for(let i=0;i<2;i++)j.block(2.25+i*.28,.365,-6.21+i*.215,.236,.15,3.6,cut,inclinedDeck);
}
