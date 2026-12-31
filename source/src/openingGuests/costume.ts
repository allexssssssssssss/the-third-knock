import {type Sculpt,type Path,type Point,tau,sin,cos} from '../theatre/vignetteSculpt';
import {type Guest,shoe} from './plan';

const black=0x251d1e,gold=0xd4a15b,paper=0xeedebe;
export const glove=0xf5ebd6;

export function fixed(s:Sculpt,g:Guest){
 const {detail:d,cloth,gown,facing}=g;
 if(gown){
  const n=[9,12,16,22,26,38][d];
  // High waist, narrow hem and gathered silk, without a hoop.
  const skirt=(a:number,v:number):[...Point,number]=>{
   const w=.153+.178*(1-v)**1.39,z=.118+.162*(1-v)**1.47;
   const folds=sin(8*a+.93*v+.46*sin(2*a))+.49*sin(13*a-.62*v);
   const p=.073*(1-.54*v)*folds;
   const drape=.032*sin(2.4*v)*g.turn;
   return [drape+sin(a)*w*(1+p),.011+1.172*v+.009*(1-v)*sin(7*a+.11),
    cos(a)*z*(1+p)-.034*(1-v)+.048*Math.max(0,cos(a+.2))*sin(Math.PI*v),.86+.194*folds-.22*Number(v===0)]
  };
  s.grid(n,d===0?3:d===1?4:d<4?5:7,cloth,(u,v)=>skirt(u*tau,v),true);
  if(d>=2)s.grid(n,1,facing,(u,v)=>{
   const a=tau*u,[x,y,z,lum]=skirt(a,.061+v*.028);
   return [x+.009*sin(a),y,z+.009*cos(a),lum]
  },true);
  if(d>=3)s.grid(n,1,gold,(u,v)=>{
   const a=tau*u,[x,y,z]=skirt(a,.094+v*.008);
   return [x+.009*sin(a),y,z+.009*cos(a)]
  },true)
 }else{
  const c=g.i%3===0?0xaf987c:g.i%3===1?0x393336:0x514341;
  for(const k of [-1,1]){
   const [x,z]=shoe(g,k);
   const leg:Parameters<Sculpt['lathe']>[0]=[[.061,.051,.056,z,x,.64],[.454,.061,.066,z+.026,x],
    [.759,.083,.093,.003,.085*k],[.932,.088,.093,-.012,.077*k]];
   if(d===0)leg.splice(2,1);
   if(d>=2)leg.splice(1,0,[.152,.048,.057,z,x,.8],[.328,.065,.067,z+.016,x]);
   s.lathe(leg,c,d<2?5:8);
   if(d===0)s.lathe([[.001,.059,.127,z+.040,x],[.085,.052,.067,z,x]],black,5);
   else s.lathe([[.001,.059,.127,z+.040,x],[.049,.060,.128,z+.040,x],[.091,.052,.072,z-.002,x]],
    black,d<2?5:9)
  }
  // The cutaway waistcoat leaves two tails behind the legs.
  s.grid(d>=2?11:7,d===0?1:2,cloth,(u,v)=>{
   const a=(u-.5)*3.94+Math.PI;
   return [.181*sin(a),.582+.43*v+.072*Math.abs(2*u-1),-.038+.145*cos(a)-.064*(1-v),.73+.26*v]
  })
 }
}

export function torso(s:Sculpt,g:Guest){
 const {detail:d,gown,cloth,facing,skin}=g;
 const n=[6,8,11,13,16,19][d];
 s.lathe([[1.354,.062,.060,.027],[1.474,.050,.054,.032],[1.54,.052,.055,.041]],skin,d===0?4:d<3?6:9);
 if(gown){
  s.lathe([[1.096,.154,.123],[1.17,.147,.124,.01],[1.264,.162,.137,.025],
    [1.328,.166,.117,.020],[1.371,.188,.087,.013],[1.407,.062,.059,.016]],cloth,n);
  s.lathe([[1.128,.162,.135,.007],[1.179,.157,.134,.010]],facing,n);
  // A deep wrap follows the shoulders and falls down the back.
  s.grid(n,2,facing,(u,v)=>{
   const a=tau*u,y=1.311-.076*cos(a)+.082*v,r=.228-.041*v;
   return [r*sin(a),y,.017+(.151-.013*v)*cos(a),.73+.27*v]
  },true);
  if(d>=2){
   s.grid(d>=4?12:7,4,facing,(u,v)=>{
    const a=2*u-1,x=.201*a*(1-.11*v),p=.016*sin(14*u+1.7*v);
    return [x,.762+.584*v+.166*Math.abs(a)*(1-v),-.20+.076*v+.091*a*a+p,.83+6*p]
   });
   s.sweep([[-.037,1.395,.078,.003],[0,1.382,.098,.005],[.042,1.400,.077,.003]],gold,5)
  }
  if(d>=3){
   // Contrasting ends of the narrow waist ribbon.
   s.grid(4,5,facing,(u,v)=>[.149+.066*v+.047*(u-.5),1.155-.33*v+.028*u,
    .034+.06*v-.096*(u-.5)+.011*sin(8*u),.82+.14*sin(8*u)])
  }
  if(d>=4){
   s.oval([0,1.229,.173],[.017,.021,.009],gold,9,5);
   s.oval([0,1.229,.181],[.010,.012,.005],0x8c1f24,6,3)
  }
 }else{
  s.lathe([[.846,.177,.142,-.014],[.979,.153,.127,.002],[1.088,.143,.112,.009],
   [1.232,.177,.143,.016],[1.375,.207,.118,.008],[1.414,.161,.090,.018],
   [1.44,.073,.064,.023]],cloth,n);
  s.grid(d>=2?5:3,d===0?2:4,facing,(u,v)=>{
   const x=(u-.5)*(.095+.083*v),y=.960+.419*v;
   const z=.146+.018*sin(Math.PI*v)-.020*sin(tau*v)-1.35*x*x;
   return [x,y,z,.82+.16*v]
  });
  const a=1.405;
  s.lathe([[1.358,.079,.083,.028],[a,.084,.093,.036],[1.466,.066,.070,.034]],paper,n);
  s.panel([[-.068,1.385,.114],[.067,1.386,.114],[0,1.217,.180]],paper);
  if(d>=2){
   for(const k of [-1,1]){
    s.panel([[k*.073,1.397,.103],[k*.127,1.331,.112],[k*.048,1.133,.170],
     [k*.045,1.278,.178]],g.i%2?0x42343b:0x24242f);
    s.oval([k*.026,1.387,.128],[.031,.020,.016],paper,6,3,-.25*k)
   }
   for(let j=0;j<3;j++)s.oval([.011,1.078+.063*j,.167+.008*j],[.008,.008,.006],gold,5,2)
  }
 }
}
export function armAtRest(s:Sculpt,g:Guest,k:number){
 const {detail:d,gown,cloth,turn}=g;
 const held=g.id==='invitation'&&k===1;
 const across=(g.i+k)%3===0&&!held||g.id==='fan'||g.id==='neck'&&k<0;
 const x=k*(across?.073:.237),y=held?.884:across?1.13+.072*turn:.865+.046*turn,z=held?.16:across?.217:.102;
 const path:Path[]=[[k*.155,1.378,.015,.055],[k*.199,1.266,.019,.063],
  [k*(across?.277:.242),1.090,across?.093:.039,.046],[x,y,z,.032]];
 if(d===0)path.splice(1,1);
 if(d>=3)path.splice(3,0,[.5*(x+path[2][0]),.5*(y+1.090),.5*(z+path[2][2]),.043]);
 s.sweep(path,cloth,d<2?4:7);
 if(d>=2&&gown)s.oval([k*.192,1.307,.028],[.077,.091,.080],cloth,7,4);
 const tip:Point=held?[k*.246,.798,.188]:across?[x-k*.093,y+.017,z+.012]:[x+.017*k,y-.099,z+.016];
 s.sweep([[x,y+.01,z-.004,.026],[x,y,z,.034],[...tip,.021]],gown||held?glove:g.skin,d<2?4:7);
 if(held){
  // He has taken off his hat to greet her. The fingers curl over its brim.
  s.lathe([[.575,.107,.116,.179,.251],[.757,.097,.106,.179,.251],
   [.766,.151,.149,.179,.251],[.780,.148,.148,.179,.251],[.782,.003,.003,.179,.251]],black,d===5?16:10);
  s.lathe([[.724,.102,.114,.179,.251],[.754,.103,.115,.179,.251]],0x594343,11);
  s.sweep([[.229,.816,.179,.028],[.241,.787,.198,.022],[.255,.779,.226,.015]],glove,8)
 }
}
