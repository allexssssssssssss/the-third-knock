import {marquise} from './marquise';
import {type Shop,type Cut,type P,at,bays,axes,step,cream,ashlar,ochre,shade,slate,dark,iron,oak,brass,pi,sin,cos,tau,variation} from './kit';

// A column of folds widens onto the plinth. The raised knee and the
// belt are offsets of the same section, keeping the stone continuous.
function statue(b:Cut,pose:number){
  const n=b.high?42:21;
  const tilt=pose?-.057:.054;
  const rings=[
    [0,.328,.243,.049],[.076,.311,.221,.044],[.49,.249,.182,.042],
    [.79,.205,.164,.028],[.924,.22,.15,.02],[1.055,.159,.128,.007],
    [1.088,.177,.146,.009],[1.132,.168,.141,.006],[1.326,.206,.157,.009],
    [1.414,.232,.138,.004],[1.501,.111,.093,0]
  ];
  const base=b.xyz.length/3;
  rings.forEach(([y,w,d,r],j)=>{
    for(let i=0;i<n;i++){
      const a=i*tau/n,t=a+.37*y+.12*sin(4*y+a);
      const p=.67*cos(t*9)+.33*cos(t*12);
      const x=sin(a)*(w+p*r)+tilt*(y-.61);
      const z=cos(a)*(d+p*r)+.084*Math.exp(-((y-.64)**2)/.102)*Math.max(0,cos(a-.46));
      const v=b.vertex([x,y,z],cream,.876+.12*p),u=base+j*n+(i+1)%n;
      if(j)b.ids.push(v-n,u-n,v,v,u-n,u);
    }
  });
  b.column(tilt,1.437,0,.068,.172,ashlar);
  b.egg(tilt,1.678,.021,.132,.166,.123,cream,-tilt*2);
  b.egg(tilt,1.772,-.017,.14,.11,.137,ochre);
  b.egg(tilt,1.749,-.147,.084,.081,.079,ashlar);
  b.egg(tilt+.013,1.656,.132,.021,.035,.024,cream);
  for(const s of [-1,1]){
    const elbow:P=[s*.297,1.077,.021];
    const hand:P=s===1?[pose?.323:.068,pose?1.526:1.22,.205]:[-.119,1.046,.232];
    b.rod([tilt+s*.174,1.399,0],elbow,.101,ashlar,.076);
    b.rod(elbow,hand,.067,cream,.048);
    b.egg(...hand,.051,.068,.058,cream);
    b.egg(tilt+s*.178,1.372,-.017,.113,.136,.139,cream);
  }
  for(let i=0;i<3;i++)b.rod([-.202,1.397-.063*i,.113],[.142,1.248-.055*i,.132],.027,ashlar);
  if(pose)b.rod([.296,.434,.114],[.335,1.748,.246],.026,cream);
  else b.box(-.053,1.176,.229,.214,.316,.055,ochre,0,0,-.28);
}

export function ornaments(k:Shop){
  const pad=k.cut('projecting_plinths','stone','Donnet 19 and Provost, plinths at axes','estimate');
  pad.box(0,14.278,.287,1.271,.213,1.109,cream);
  pad.box(0,14.592,.29,.908,.421,.831,ashlar);
  pad.box(0,14.843,.318,1.025,.10,.932,cream);
  const survives=(f:number,i:number)=>Math.abs(i-3.5)>1.51||f<.68;
  pad.repeat(axes.map(x=>at(x)),(s,i)=>s.build>.822+i*.006&&survives(s.foyer.fall,i));
  for(const j of [0,1]){
    const figure=k.cut(j?'muses_staff':'muses_tablet','stone','Anonymous draped figures. Count from Lasalle p. 240, pose invented');
    statue(figure,j);
    figure.repeat([0,1,2,3].map(i=>at(axes[2*i+j],14.893,.379,.31*sin(2*i+j))),
      (s,i)=>s.build>=.876+.012*(2*i+j)&&survives(s.foyer.fall,2*i+j));
  }
  const frames=bays.map(x=>at(x));
  const cloth=k.cut('striped_marquee','canvas','Provost 1844, scalloped cloth. Colour inferred','estimate');
  for(let i=0;i<16;i++){
    const x=-2.6+.325*i,u=x+.325,c=i%2?cream:0xd9b877;
    cloth.quad([x,6.017,.169],[x,4.72,6.27],[u,4.72,6.27],[u,6.017,.169],c);
    for(let j=0;j<5;j++){
      const p=(t:number):P=>[x+t*.325,4.584-.143*sin(pi*t),6.27];
      cloth.quad(p(j/5),p((j+1)/5),[x+.065*(j+1),4.726,6.27],[x+.065*j,4.726,6.27],c);
    }
    if(i%4===0)cloth.rod([x,5.962,.179],[x,4.68,6.27],.037,oak,.037,5);
  }
  cloth.box(0,4.672,6.22,step,.081,.086,oak);
  cloth.repeat(frames,(s,i)=>s.build>=.931&&s.age>=.26&&s.age<.712&&s.foyer.fall<.41+.1*Math.abs(i-3));
  marquise(k);
  const pipes=k.cut('rainwater_and_lanterns','iron');
  const bulbs=k.cut('lantern_glass','lamp');
  for(const x of [-25.39,25.39,-18.04,18.04]){
    pipes.column(x,.43,7.373,.056,5.76,iron);
    for(const y of [.92,2.4,4.26,5.98])pipes.column(x,y,7.373,.086,.07,brass);
    pipes.rod([x,.457,7.373],[x,.306,7.645],.062,iron);
  }
  for(const x of axes){
    pipes.box(x,3.011,.299,.069,.076,.71,iron);
    pipes.column(x,3.006,.621,.061,.109,iron,k.high?.088:.161);
    bulbs.box(x,3.323,.621,.247,.407,.247,cream);
    if(!k.high)pipes.column(x,3.518,.621,.251,.188,iron,.066,4);
    else{
      pipes.column(x,2.749,.173,.044,.483,brass);
      pipes.column(x,3.218,.173,.089,.126,iron,.017);
      pipes.rod([x,2.773,.158],[x,3.011,.579],.029,iron,.021);
    }
  }
  pipes.put(s=>s.build>.813);bulbs.put(s=>!k.high&&s.build>.813);
}

