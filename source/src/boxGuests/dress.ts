import {Matrix4} from 'three';
import {Sculpt,tau,cos,sin,type Point} from '../theatre/vignetteSculpt';
export const glove=0xf7e6c9,lace=0xdbbf8b,gold=0xe3ad58,wine=0x612337,velvet=0x361728;
const silk=0x105355,sea=0x28817b,boot=0x271f21;
export const skin=(lady:boolean)=>lady?0xe9ad89:0xc68c69;

export function standing(s:Sculpt,lady:boolean){
 for(const k of [-1,1]){
  const x=k*(lady?.081:.115),z=k*(lady?.025:-.049);
  s.lathe([[0,.001,.002,z,x],[0,.052,.126,z+.04,x],[.021,.057,.128,z+.04,x],
   [.053,.057,.121,z+.04,x],[.084,.052,.074,z,x],[.132,.046,.056,z,x]],boot,14);
  const bottom=s.count;
  s.lathe([[.075,.046,.054,z,x],[.12,.055,.06,z,x],[.265,.062,.066,z-.01,x],
   [.432,.054,.052,z*.68,x],[.482,.062,.068,z*.67+.025,x],
   [.53,.069,.066,z*.61+.014,x],[.696,.079,.086,.009,k*.094],
   [.86,.092,.103,-.003,k*.086],[.941,.074,.089,-.016,k*.077]],lady?0xb99276:0x3a343b,lady?8:16,.022);
  if(lady)s.transform(bottom,new Matrix4().makeScale(.72,1,.77))
 }
 if(!lady){
  s.oval([0,.885,-.013],[.153,.122,.105],0x3a343b,17,8);
  for(const k of [-1,1])s.oval([k*.115,.065,.113-.049*k],[.026,.009,.018],0x947048,8,4)
 }
}
export function hang(s:Sculpt,lady:boolean){
 if(lady){
  const n=s.high?54:32;
  const point=(a:number,t:number,extra=0):[...Point,number]=>{
   const hem=(1-t)**1.62;
   const fold=sin(11*a+.46*cos(4*a)+t)+.43*cos(16*a-2*t);
   const hip=.029*sin(Math.PI*t)**2;
   const w=.147+.121*hem+hip,d=.121+.119*hem+.6*hip;
   const pleat=(.008+.012*hem)*fold+extra;
   return [sin(a)*(w+pleat),.027+1.154*t+.007*hem*cos(7*a),
    cos(a)*(d+pleat)-.038*hem+.019*sin(Math.PI*t),.9+.16*fold]
  };
  s.grid(n,s.high?10:7,silk,(u,t)=>point(u*tau,t),true);
  for(const [a,b,c] of [[.028,.061,sea],[.066,.071,lace],[.019,.024,lace]])
   s.grid(n,1,c,(u,t)=>point(u*tau,a+(b-a)*t,.002),true);
  for(const k of [-1,1]){
   s.grid(s.high?5:3,s.high?10:5,sea,(u,v)=>{
    const a=Math.PI+k*(.12+.26*u+.25*(1-v));
    return point(a,.43+.57*v+.04*u*(1-v),.008+.005*sin(8*u))
   })
  }
 }else{
  for(const k of [-1,1]){
   s.grid(s.high?13:9,6,wine,(u,t)=>{
    const a=(.038+u*1.76)*(1-.06*t);
    return [k*(.211-.039*t)*sin(a),.50+.51*t+.32*u**4*(1-t),
     -(.182-.051*t)*cos(a)-.028*(1-t)+.009*sin(12*u+t),.83+.12*sin(13*u+t)]
   })
  }
 }
}

export function jacket(s:Sculpt,lady:boolean){
 const c=skin(lady);
 if(lady){
  s.lathe([[1.13,.144,.117],[1.181,.143,.119],[1.22,.154,.137,.012],
   [1.273,.164,.138,.018],[1.306,.157,.111,.011],[1.316,.141,.087]],silk,24,.021);
  s.lathe([[1.275,.149,.095,.019],[1.344,.162,.098,.008],[1.381,.129,.078],
   [1.416,.052,.051,.008],[1.441,.046,.045,.011,0,.88],[1.515,.052,.05,.019,0,.59]],c,20);
  s.grid(32,3,sea,(u,v)=>{
   const a=u*tau;
   return [.175*sin(a),1.304-.022*cos(a)+.049*v,.015+.141*cos(a)*(.99-.24*v),.9+.12*cos(15*a)]
  },true);
  s.lathe([[1.138,.153,.13],[1.151,.155,.133],[1.187,.152,.135],[1.193,.149,.13]],sea,24);
  s.lathe([[1.18,.154,.136],[1.188,.154,.136]],lace,24);
  const thread:[number,number,number,number][]=[];
  for(let i=-7;i<=7;i++){
   const a=i*.174;
   const x=.122*sin(a),y=1.322+.063*(1-cos(a)),z=.016+.113*cos(a);
   thread.push([x,y,z,.0015]);s.oval([x,y,z],[.005,.005,.005],glove,6,3)
  }
  s.sweep(thread,gold,4);
  s.oval([0,1.31,.145],[.016,.022,.009],gold,9,5);
  s.oval([0,1.31,.151],[.011,.016,.008],0x186e70,8,4);
  for(const k of [-1,1])s.oval([k*.043,1.157,-.131],[.052,.027,.021],sea,9,4,k*.29)
 }else{
  s.lathe([[.865,.158,.112],[.938,.177,.137],[1.06,.174,.14,.018],
   [1.17,.177,.144,.022],[1.31,.184,.141,.021],[1.404,.21,.13,.009],
   [1.463,.208,.109],[1.502,.157,.09],[1.523,.08,.065]],wine,28,.012);
  s.lathe([[1.453,.077,.068,.018],[1.545,.061,.061,.035,0,.66],[1.57,.053,.054,.042,0,.78],[1.636,.065,.058,.056,0,.51]],c,16);
  s.lathe([[1.441,.109,.107,.026],[1.515,.096,.092,.02],[1.55,.088,.086,.026],[1.554,.075,.073,.032],[1.549,.059,.063,.037]],velvet,18);
  s.lathe([[1.459,.072,.078,.068],[1.49,.08,.074,.066],[1.539,.067,.064,.056],[1.549,.056,.052,.052]],0xdcc9a7,17,.032);
  s.lathe([[1.535,.087,.087,.029],[1.541,.092,.092,.029],[1.544,.092,.092,.029]],0x9f663a,20);
  s.oval([0,1.464,.167],[.019,.019,.015],0x2a1a22,11,6);
  s.oval([0,1.464,.178],[.007,.007,.005],gold,7,5);
  for(const k of [-1,1]){
   s.grid(4,8,velvet,(u,v)=>{
    const x=k*(.024+.079*v+.043*u);
    return [x,1.15+.34*v-.038*u,.177-.032*v*v-2.08*x*x+.006*sin(u*Math.PI)]
   });
   for(const edge of [0,1]){
    const points:[number,number,number,number][]=[];
    for(let j=0;j<=7;j++){
     const t=j/7,x=k*(.024+.079*t+.043*edge);
     points.push([x,1.15+.34*t-.038*edge,.179-.032*t*t-2.08*x*x,edge?.0014:.0024])
    }
    s.sweep(points,edge?0x361825:0xb67b40,5)
   }
   for(let i=0;i<5;i++){
    const y=1.004+.083*i;
    const x=k*(.055+.004*i),z=i<2?.155+.011*i-1.9*x*x:.18-.032*((y-1.15)/.34)**2-2*x*x;
    s.oval([x,y,z],[.013,.013,.012],gold,9,5)
   }
   s.oval([k*.028,1.47,.153],[.043,.024,.016],0x2a2328,9,5,.31*k);
   s.oval([k*.072,.99,-.121],[.011,.011,.007],gold,7,4)
  }
 }
}
