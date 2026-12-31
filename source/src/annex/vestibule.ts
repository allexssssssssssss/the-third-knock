import {register} from './register';
import {type Kit,pale,stone,shade,walnut,oak,iron,gold,honey,green,carmine,noise,sin,cos,tau} from './kit';
import {column,portal,passage,windowBay,chandelier} from './common';

function control(k:Kit){
  const a=k.detail,b=k.metal,x=2.49,z=-.24;
  // A ticket desk with a sloping ledger, catch tray, grille and wicket.
  a.box(x,.495,z,1.96,.99,.68,walnut);
  for(const sign of [-1,1]){
    if(sign===1)a.box(x,.071,z,2.07,.142,.76,oak);
    for(let i=-1;i<=1;i++){
      const u=x+i*.62;
      a.box(u,.568,z+sign*.348,.518,.686,.027,oak);
      b.frame(u,.568,z+sign*.37,.461,.604,.017,.021,gold);
      b.box(u,.69,z+sign*.393,.147,.039,.042,gold);
      b.egg(u,.677,z+sign*.419,.032,.032,.027,honey);
    }
    a.box(x+sign*.996,.532,z,.054,.891,.7,oak);
    for(const v of [-.288,.288]){
      b.post(x+sign*.948,1.065,z+v,.029,.962,gold);
      b.egg(x+sign*.948,2.003,z+v,.043,.076,.043,honey);
    }
    a.box(x,1.053,z+sign*.406,2.156,.048,.056,gold);
  }
  a.box(x,1.02,z,2.17,.111,.81,green);
  a.box(x,1.949,z,2.115,.078,.72,walnut);
  b.box(x,1.992,z,2.18,.034,.77,gold);
  for(let i=-8;i<=8;i++){
    const h=Math.abs(i)>2?.832:.448;
    const u=x+i*.111;
    b.post(u,1.91-h,z+.28,.013,h,gold);
    b.post(u,1.85,z+.28,.021,.044,0xba8043,.027);
    b.post(u,1.506,z+.28,.025,.029,0xc48541,.014);
    b.post(u,1.489,z+.28,.025,.015,honey,.027);
  }
  b.box(x,1.469,z+.28,1.84,.043,.037,gold);
  b.box(x,1.496,z+.28,1.857,.011,.052,honey);
  b.box(x,1.447,z+.28,1.844,.012,.048,0xab6635);
  for(const s of [-1,1]){
    b.post(x+.948*s,1.08,z+.288,.049,.041,0x965734,.042);
    b.post(x+.948*s,1.122,z+.288,.042,.049,gold,.031);
    b.post(x+.948*s,1.874,z+.288,.035,.036,gold,.055);
    b.post(x+.948*s,1.905,z+.288,.058,.009,honey,.061);
  }
  for(const s of [-1,1]){
    for(let j=0;j<2;j++){
      const y=1.136+j*.282;
      b.box(x+s*.63,y,z+.28,.55,.027,.031,gold);
    }
    for(let i=0;i<3;i++){
      const m=x+s*(.394+.203*i);
      b.cord(t=>[m+s*.077*cos(t*tau),1.276+.12*sin(t*tau),z+.28],.009,honey,20,5);
      for(const sign of [-1,1]){
        b.egg(m,1.276+sign*.108,z+.287,.018,.021,.018,0xc78a46);
        b.rod([m,1.276+sign*.101,z+.289],[m+.033*s,1.276+sign*.063,z+.289],
          .0094,gold,.001,5);
        b.rod([m,1.276+sign*.101,z+.289],[m-.033*s,1.276+sign*.063,z+.289],
          .0094,gold,.001,5);
      }
    }
  }
  const tray=z+.244;
  a.box(x,1.092,tray,.488,.028,.275,walnut);
  b.box(x,1.108,tray,.448,.014,.231,0xc07e3e);
  for(const s of [-1,1]){
    b.box(x+s*.219,1.119,tray,.008,.009,.225,honey);
    b.box(x,1.119,tray+s*.11,.436,.009,.008,honey);
    b.box(x+s*.231,1.111,tray,.017,.012,.255,0xae6e39);
    b.box(x,1.111,tray+s*.121,.45,.012,.017,0xae6e39);
    for(const r of [-1,1]){
      b.post(x+s*.234,1.118,tray+r*.121,.007,.002,gold,.005,7);
    }
  }
  register(k,x+.083,z-.182);
  // Empty chair on the inner side of the check.
  const v=z-1.01;
  for(const s of [-1,1]){
    for(const f of [-1,1])a.post(x+s*.20,0,v+.196*f,.031,f<0?1.01:.46,oak);
    a.rod([x-.174*s,.55,v-.19],[x+.174*s,.939,v-.19],.024,walnut);
  }
  a.box(x,.466,v,.49,.081,.49,walnut);
  a.box(x,.524,v,.46,.064,.46,carmine);
  a.box(x,.96,v-.191,.509,.14,.068,oak);
  for(const s of [-1,1]){
    for(let i=0;i<4;i++){
      const u=s*(1.41+i*1.12);
      b.post(u,0,.331,.145,.064,iron,.096);
      b.post(u,.064,.331,.037,.818,gold);
      b.egg(u,.883,.331,.072,.072,.072,honey);
      if(i<3)b.cord(t=>[u+s*1.12*t,.822-.204*sin(Math.PI*t),.331],.031,carmine,16);
    }
  }
}

export function vestibule(k:Kit){
  const {X,Z,H,architecture:a,detail:b,metal:g}=k;
  a.box(0,H+.1,0,X*2,.20,Z*2,stone);
  for(let i=-3;i<=3;i++){
    const x=i*5.2;
    if(!i)portal(k,x,1,2.54,3.23);
    else windowBay(k,x,2.54,3.23,.66);
    if(Math.abs(i)<=1)portal(k,x,-1,2.54,3.23);
    else a.box(x,H/2,-Z-.18,2.54,H,.36,stone);
    for(const s of [-1,1]){
      const u=x+s*1.935;
      for(const dir of [-1,1]){
        a.box(u,H/2,dir*(Z+.18),1.33,H,.36,stone);
        for(let j=0;j<10;j++)b.box(u,.195+j*.391,dir*(Z-.017),1.311,.378,.055,j%3?0xe0d0b5:0xd6c3a5);
        b.box(u,.181,dir*(Z-.059),1.33,.362,.156,shade);
      }
      b.box(x+2.44*s,H-.15,0,.29,.31,Z*2,pale);
      g.box(x+2.44*s,H-.311,0,.221,.033,Z*2,shade);
    }
    for(const z of [-2.33,2.33]){
      if(i<3)column(k,x+2.6,z,H-.22,.251);
    }
    if(Math.abs(i)<=2)chandelier(k,x,0,1.48,.40);
  }
  passage(k,-1,8.35);
  // A short colonnade beyond the rear portals. Only the first flight is shown.
  for(const s of [-1,1])for(let i=0;i<4;i++){
    column(k,s*1.72,-4.75-i*1.72,H-.09,.205);
  }
  for(let i=0;i<12;i++){
    const z=-4.57-i*.31,h=.16*(i+1);
    b.box(-5.2,h/2,z,2.86,h,.31,stone);
    b.box(-5.2,h,z+.14,2.91,.048,.091,shade);
    for(const s of [-1,1])g.post(-5.2+s*1.32,h,z,.027,.89,iron);
  }
  for(const s of [-1,1])b.rod([-5.2+s*1.32,1.05,-4.57],[-5.2+s*1.32,2.81,-7.98],.055,oak);
  a.box(-5.2,.96,-9.55,2.9,1.92,3.14,stone);
  a.box(0,-.102,Z+2.26,2*X,.204,4.52,shade);
  for(let i=-3;i<=3;i++)b.box(i*.538,-.022,Z+1.63,.524,.051,3.23,stone);
  // Bollards, lamps and recessed opposing bays give the street-facing
  // aperture a second depth plane. They are outside the swing of the leaves.
  for(let i=-4;i<=4;i++){
    const x=i*1.16;
    b.post(x,0,6.64,.098,.665,iron,.061);
    b.egg(x,.67,6.64,.072,.071,.072,iron);
    if(Math.abs(i)===2){
      b.post(x,.62,6.64,.057,2.15,iron,.033);
      b.post(x,2.77,6.64,.079,.145,iron,.196);
      k.lit.box(x,3.07,6.64,.25,.32,.25,honey);
      b.post(x,3.23,6.64,.238,.24,iron,.039,4);
    }
    a.box(x,2.3,7.39,1.15,4.64,.18,0x535365);
    b.box(x,1.59,7.28,.82,2.61,.09,0x171f2c);
    b.frame(x,1.59,7.21,.83,2.62,.062,.14,shade);
    b.box(x,1.55,7.21,.045,2.64,.088,shade);
    b.box(x,2.27,7.21,.82,.058,.088,shade);
  }
  for(const s of [-1,1]){
    for(let i=0;i<4;i++)b.box(s*(X-.085),1.86,(i-1.5)*1.21,.138,3.72,1.165,0xbba07a);
    b.box(s*(X-.18),.39,0,.281,.78,5.65,shade);
  }
  control(k);
  const broken=k.batch('fallen_render','chips','Local spalling around lintels');
  for(let i=0;i<126;i++){
    const x=(noise(i)-.5)*9,z=-2.39+.81*noise(92+i),h=.021+.087*noise(i+13);
    if(Math.abs(x)<1.36)continue;
    broken.rod([x,0,z],[x+.019,h,z],.03+noise(87+i)*.09,i%2?shade:stone,.009,4);
  }
  const chips=k.pivot(broken);k.steps.push(s=>{chips.visible=s.collapse>.48});
  k.views=[
    {pos:[-4.16,1.66,-1.07],look:[.8,1.86,1.22],fov:67},
    {pos:[1.13,1.56,1.84],look:[2.31,1.32,-.41],fov:49},
    {pos:[0,1.54,2.76],look:[-.38,1.77,-3.13],fov:68}
  ];
}
