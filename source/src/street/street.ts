import {apron} from '../curbRuin/drift';
import {type Shop,type Cut,type P,at,ashlar,ochre,cream,oak,iron,dark,shade,pine,slate,brass,pi,tau,sin,cos,variation} from './kit';
import {curbRuin} from '../curbRuin';
export const jets=[
  {start:[-20.86,7.69,6.78],target:[-6.93,13.14,-1.66]},
  {start:[13,10.61,3.42],target:[5.95,15.42,-4.7]},
  {start:[-22.89,1.28,-12.4],target:[-13.79,20.66,-20.7]}
] as const;

function lamps(k:Shop){
  const post=k.cut('street_lamp_posts','site','Canted panes and pedestal, photograph c. 1870','estimate');
  const glow=k.cut('street_lamp_glass','lamp');
  post.box(0,.455,0,.436,.551,.436,iron);
  for(const [y,h,w,c] of [[.19,.092,.509,dark],[.72,.092,.477,iron],[.827,.047,.358,brass]]){
    post.box(0,y,0,w,h,w,c);
  }
  post.column(0,.795,0,.173,.246,iron,.096);
  post.column(0,1.04,0,.085,2.316,iron,.048);
  for(const y of [1.08,1.24,2.974,3.15])post.column(0,y,0,.101,.053,brass);
  post.column(0,3.30,0,.075,.119,iron,.229,6);
  glow.column(0,3.419,0,.177,.441,cream,.247,6);
  for(let i=0;i<6;i++){
    const a=tau*i/6;
    post.rod([.175*sin(a),3.391,.175*cos(a)],[.25*sin(a),3.894,.25*cos(a)],.019,iron,.019,5);
  }
  post.column(0,3.857,0,.294,.071,dark,.282,6);
  post.column(0,3.927,0,.281,.153,iron,.054,6);
  post.egg(0,4.147,0,.065,.093,.065,brass);
  const places=[at(-24.94,0,8.48),at(24.94,0,8.48),at(-17.62,0,8.03),at(17.62,0,8.03)];
  for(const part of [post,glow])part.repeat(places,(s,i)=>s.build>.894+i*.009);
}

function context(k:Shop){
  const ground=k.cut('paves','road');
  ground.quad([-450,0,-450],[-450,0,450],[450,0,450],[450,0,-450],0x786f65);
  ground.put();
  const kerb=k.cut('curb_and_forecourt','neighbor','Narrow street and turned sidewalk, corner photograph','estimate');
  kerb.box(0,.086,4.12,54,.172,8.26,shade);
  for(const s of [-1,1]){
    kerb.box(s*22.29,.087,8.14,7.348,.174,1.793,shade);
    for(let i=0;i<19;i++)kerb.box(s*(18.816+i*.381),.09,9.04,.37,.18,.234,ochre);
    for(let i=0;i<3;i++)kerb.box(s*(26.094+i*.341),.09,8.938-.318*i,.474,.18,.327,ochre,0,s*.71);
    kerb.box(s*26.878,.089,4.09,.27,.178,8.27,ochre);
    for(let i=0;i<8;i++){
      const x=s*(1.42+i*2.24);
      kerb.column(x,.178,7.89,.163,.57,iron,.121);
      kerb.egg(x,.768,7.89,.118,.073,.118,shade);
    }
    kerb.box(s*47.5,.086,2.05,41,.172,4.12,ochre);
    // Service court opens along the side of the deep building.
    for(let i=0;i<18;i++)kerb.box(s*15.6,.052,-8-i*2.82,1.921,.104,2.782,shade);
  }
  for(let i=0;i<54;i++)kerb.box(-18.04+i*.681,.09,8.214,.666,.18,.223,ochre);
  kerb.box(0,.079,19.7,144,.158,4.21,shade);
  kerb.box(0,.095,17.67,144,.19,.258,ochre);
  kerb.put();
  const houses=k.cut('adjoining_houses','neighbor','Donnet 19, contrasting neighbours and open left crossing','estimate');
  for(const s of [-1,1]){
    const x=s<0?-44.2:36.19,h=s<0?13.77:12.28,z=s<0?-.93:-.09;
    houses.box(x,h/2,z-6.7,20.96,h,13.4,s<0?0xb2a089:0xc5ab89);
    houses.box(x,h,z-6.65,21.46,.22,13.78,shade);
    for(const f of [-1,1])houses.box(x,h+1.095,z-6.65+f*3.33,21.37,.231,7.05,slate,.318*f);
    for(const d of [-6,3.1,8.1]){
      houses.box(x+d,h+1.707,z-4.31,.685,3.423,.836,ochre);
      houses.box(x+d,h+3.44,z-4.31,.81,.14,1.031,shade);
    }
    const count=s<0?6:7;
    for(let j=0;j<count;j++){
      const a=x+((j+.5)/count-.5)*20.7;
      for(let i=0;i<4;i++){
        const y=h*(.148+i*.247),w=i===0?1.793:1.14,b=i===0?3.19:i===3?1.43:2.056;
        houses.box(a,y,z+.037,w,b,.103,i?0x384149:oak);
        houses.frame(a,y,z+.118,w+.097,b+.094,.114,.189,ashlar);
        houses.box(a,y,z+.142,.055,b,.122,shade);
        houses.box(a,y+.271,z+.139,w,.071,.089,shade);
        if(i===2&&s===1)for(const d of [-1,1])houses.box(a+.417*d,y+1.311,z+.154,.96,.129,.272,ochre,0,0,-d*.404);
      }
    }
    for(const y of [h*.281,h*.781,h-.275])houses.box(x,y,z+.118,21.19,.246,.486,ashlar);
    houses.box(s*28.78,4.231,-32.4,1.186,8.462,37.1,ochre);
    houses.box(s*28.78,8.528,-32.4,1.49,.203,37.3,slate);
  }
  houses.box(0,5.47,-63.12,57.6,10.94,7.88,shade);
  houses.box(0,11,-63.12,58.25,.34,8.23,slate);
  // Muted distant roofs leave the foreground lane and overhead camera clear.
  for(let i=-4;i<=4;i++)for(const back of [false,true]){
    const x=i*17.2,h=11.32+2.13*cos(i*8.7)+.46*i,z=back?-68:22.4;
    const f=back?1:-1;
    houses.box(x,h/2,z-6*f,17.19,h,12,i%2?0x998674:0xb09c85);
    houses.box(x,h,z-6*f,17.25,.29,12.45,shade);
    houses.box(x,h+1.16,z-6*f,17.17,2.28,9.31,slate);
    houses.box(x+5,h+2.8,z-2.9*f,1.44,2.03,.61,ochre);
    for(let j=0;j<6;j++)for(let y=2;y<h-1;y+=3.01)
      houses.box(x+(j-2.5)*2.74,y,z+.06*f,.98,1.83,.13,0x514e47);
  }
  for(const s of [-1,1]){
    for(let j=-3;j<=2;j++){
      const x=s*(64+4*cos(j*5)),z=18*j-4;
      const h=13.86+2.08*sin(j*9);
      houses.box(x,h/2,z,11,h,18,0xa6917c);
      houses.box(x,h,z,11.3,.27,18.1,ochre);
      houses.box(x,h+1,z,9.6,2.1,18,slate);
      houses.box(x,h+2.3,z+4,1.38,2.3,.98,shade);
      for(let v=-2;v<3;v++)for(let y=2.1;y<h-1;y+=3)
        houses.box(x-s*5.52,y,z+v*3.4,.09,1.7,.91,0x423f3e);
    }
  }
  houses.put();
}

function construction(k:Shop){
  const plot=k.cut('unbuilt_site','site');
  plot.box(0,.016,-31,29.9,.032,60,0x987553);
  for(const s of [-1,1]){
    for(let i=0;i<5;i++)plot.box(s*(16.92+i*1.075),.334,2.95,.986,.332,1.68,ashlar);
    for(let j=0;j<7;j++)plot.box(s*13.75,.302+j*.173,3.77,4.43,.169,.89,pine);
  }
  plot.put(s=>s.build<.83);
  const fence=k.cut('site_palisade','site');
  for(let i=-55;i<=55;i++){
    if(Math.abs(i)<5)continue;
    fence.box(i*.471,.962,7.72,.46,1.52+.041*variation(i),.093,i%2?pine:oak);
  }
  for(const s of [-1,1])for(const y of [.534,1.318])fence.box(s*14.172,y,7.809,24.16,.136,.12,oak);
  fence.put(s=>s.build<.901);
  const scaffold=k.cut('scaffolding_bents','site');
  for(let j=0;j<4;j++){
    const h=.172+j*3.68;
    for(const z of [.87,2.48]){
      scaffold.column(.03,h,z,.061,3.68,pine);
      scaffold.column(2.52,h,z,.061,3.68,pine);
      scaffold.box(1.28,h+3.24,z,2.611,.148,.158,oak);
      scaffold.column(0,h+3.19,z,.106,.17,oak);
    }
    scaffold.rod([0,h+.2,2.535],[2.55,h+3.23,2.535],.064,pine);
    scaffold.box(0,h+3.291,1.67,.152,.121,1.994,pine);
    for(let i=0;i<4;i++)scaffold.box(1.28,h+3.4,1.012+i*.433,2.555,.107,.393,i%2?pine:oak);
  }
  // Each bent has its own pair of uprights down to the pavement.
  scaffold.repeat(Array.from({length:14},(_,i)=>at((i-7)*2.55)),(s,i)=>
    s.build>.136+i*.004&&s.build<.913-i*.005);
}

function response(k:Shop){
  const ladders=k.cut('scaling_ladders','site','Illustration, 8 November 1873, placements inferred');
  const feet=[-13,13,19.83];
  for(const x of feet){
    const top=x>14?7.46:13.54;
    const base=12.64,contact=x>14?7.39:.604;
    for(const d of [-.274,.274])ladders.rod([x+d,.06,base],[x+d,top,contact],.055,pine,.048,6);
    const n=Math.ceil(Math.hypot(top,base-contact)/.37);
    for(let i=1;i<n;i++){
      const t=i/n;
      ladders.box(x,.06+(top-.06)*t,base+(contact-base)*t,.611,.064,.074,oak);
    }
  }
  ladders.put(s=>s.build>=.94&&s.attack>.32);
  const hoses=k.cut('water_hoses','site');
  for(let i=0;i<3;i++){
    const x=feet[i];
    const point=(t:number):P=>[x+(i%2?1:-1)*23*t,.069,12.64+2.63*t+sin(9*t+i)*.43*t];
    for(let j=0;j<40;j++)hoses.rod(point(j/40),point((j+1)/40),.065,0x453b2f,.065,5);
    const a=point(0);hoses.rod(a,[a[0],a[1],a[2]-.253],.087,brass);
  }
  hoses.put(s=>s.build>=.94&&s.attack>.09);

  const remains=k.cut('gallery_remains','broken');
  for(let i=-7;i<=7;i++){
    const x=i*1.04,h=.44+variation(i)*2.11;
    remains.box(x,6.42+h/2,-.369,1.038,h,.734,ochre);
  }
  curbRuin(remains);
  remains.put(s=>s.build>=.68&&s.foyer.fall>=.68);
}
export function street(k:Shop){
  context(k);lamps(k);construction(k);response(k);apron(k);
}

