import {Matrix4} from 'three';
import {Sculpt,cos,sin,type Path,type Point} from './vignetteSculpt';
import {gold,ivory} from './vignetteCostume';

/** Paired mother-of-pearl barrels, focusing bridge, brass rims and separate
 * lenses. The origin is midway between the two ocular rims. */
export function lorgnette(s:Sculpt){
 const brass=0xb98439,black=0x29202a,blue=0x192b39;
 for(const k of [-1,1]){
  const x=.032*k,n=s.high?16:10;
  const band=(z:number,end:number,r:number,r2:number,c:number)=>
   s.sweep([[x,0,z,r],[x,0,end,r2]],c,n);
  band(0,.017,.016,.017,black);band(.004,.008,.018,.018,brass);
  band(.016,.026,.019,.022,brass);
  band(.026,.079,.0215,.027,0xb69a71);
  for(let j=0;j<3;j++)band(.026+j*.022,.030+j*.022,.023+j*.0025,.0235+j*.0025,brass);
  band(.077,.110,.029,.030,black);band(.077,.083,.030,.031,gold);
  band(.096,.115,.031,.031,brass);band(.113,.116,.032,.026,0xffd582);
  s.oval([x,0,.112],[.026,.026,.004],blue,n,6);
  s.oval([x-.009,.012,.116],[.008,.003,.0012],0xd3d8ba,7,4,.55);
  s.oval([x+.011,-.012,.116],[.003,.003,.001],0x758695,6,3)
 }
 s.sweep([[0,0,.015,.004],[0,0,.11,.005]],brass);
 for(const z of [.021,.059])s.sweep([[-.036,.004,z,.006],[0,.006,z,.007],[.036,.004,z,.006]],gold,6);
 s.sweep([[0,.006,.029,.010],[0,.006,.043,.010]],black);
 // Left glove cradles the far objective. Four knuckles close over its
 // outer edge, the thumb runs under the bridge.
 s.sweep([[.080,-.077,.057,.018,.018],[.075,-.053,.057,.024,.028],
   [.065,-.024,.056,.020,.036],[.066,-.007,.055,.012,.032]],ivory,10);
 for(let i=0;i<4;i++){
  const z=.029+i*.016,y=.026-.003*i;
  s.sweep([[.070,-.024,z,.009],[.069,.000,z,.009],[.061,y-.010,z+.003,.008],
   [.047,y,z+.003,.0075],[.038,y+.003,z,.006],[.036,y+.004,z,.001]],ivory,6)
 }
 s.sweep([[.069,-.052,.038,.014],[.039,-.037,.033,.011],
   [.020,-.026,.031,.009],[.013,-.016,.030,.007],[.011,-.015,.030,.001]],ivory,6)
}

/** One pleated leaf with folded gold edges. Flowers and gilt tendrils sit
 * on each individual fold, so the light changes when the fan rocks. */
export function fan(s:Sculpt){
 const sticks=s.high?16:12,dark=0x291820,plum=0x542433,light=0xd4aa73;
 const radius=.231,n=sticks*2,step=2.19/n;
 const at=(i:number,t:number,front=0):Point=>{
  const a=-1.095+step*i,r=radius*t;
  const z=.009*(1-Math.abs(1-i%2))*t+.003*sin(a*3)+front;
  return [sin(a)*r,cos(a)*r,z]
 };
 const line=(i:number,t1:number,t2:number,w:number,c:number,z=.002)=>
  s.sweep([[...at(i,t1,z),w],[...at(i,t2,z),w*.75]],c,5);
 for(let i=0;i<n;i++){
  const band=(t:number,b:number,c:number)=>s.panel([at(i,t),at(i+1,t),at(i+1,b),at(i,b)],c);
  band(.426,.469,gold);band(.469,.502,dark);band(.502,.878,i%2?plum:0x852f42);
  band(.878,.900,light);band(.9,.951,dark);band(.951,.970,gold);
  band(.970,.99,plum);
  const p=at(i,.99),q=at(i+1,.99);
  s.panel([p,q,at(i+.5,1.016)],0xb68853);
  if(i%2===0){
   line(i,0,.98,.0029,dark);line(i,.105,.94,.0013,light,.004);
   s.oval(at(i,.379,.005),[.0028,.0028,.002],gold,6,4);
   s.oval(at(i,.926,.003),[.0026,.0026,.002],gold,6,4)
  }
  const ivy:Path[]=[];
  for(let k=0;k<=6;k++){
   const t=k/6;
   ivy.push([...at(i+t,.662+.115*cos((t+i)*Math.PI),.0016),.0013])
  }
  s.sweep(ivy,gold,4);
  if(i%2===0)for(let j=0;j<3;j++){
   const p=at(i+.53,.775+.021*(j===1?1:0),.002);
   s.oval([p[0]+.004*(j-1),p[1],p[2]],[.0028,.006,.0016],
    j===1?ivory:light,5,3,(1-j)*.71)
  }
 }
 for(const i of [0,n]){
  line(i,0,1,.0053,dark,.006);line(i,.13,.98,.0024,gold,.011)
 }
 s.oval([0,0,.009],[.011,.011,.007],gold,12,6);
 s.oval([0,0,.016],[.005,.005,.003],0x34404d,10,5);
 s.sweep([[-.005,-.002,-.001,.009],[.035,-.006,-.001,.008],[.086,-.016,-.005,.007]],dark,8);
 s.sweep([[.015,-.018,-.015,.021,.012],[.042,-.025,-.012,.030,.020],
   [.071,-.031,-.007,.033,.023],[.097,-.036,-.003,.024,.019]],ivory,10);
 for(let i=0;i<4;i++){
  const x=.010+i*.014;
  s.sweep([[x+.025,-.036,-.008,.0085],[x+.006,-.032,.006,.0086],
    [x,-.022,.011,.008],[x,-.009,.006,.007],[x+.004,-.007,.002,.002]],ivory,7)
 }
 s.sweep([[.078,-.032,.003,.014],[.057,-.021,.013,.012],[.036,-.007,.018,.010],
   [.019,-.004,.016,.007],[.015,-.004,.015,.001]],ivory,8);
 s.sweep([[.088,-.035,-.005,.022],[.108,-.042,-.003,.026],[.128,-.046,0,.028]],ivory,10);
 s.sweep([[.112,-.043,.001,.032],[.117,-.044,.001,.033]],gold,10);
 s.sweep([[.117,-.044,.001,.034],[.142,-.051,.003,.041],[.177,-.062,.004,.042],
   [.230,-.094,.003,.048],[.333,-.128,.006,.049]],plum,12);
 s.transform(0,new Matrix4().makeRotationZ(.08))
}
