import {type Shop,type Cut,type P,at,bays,axes,cream,ashlar,ochre,shade,slate,dark,iron,pine,oak,brass,glass,pi,cos,sin,tau,variation} from './kit';

function arc(b:Cut,y:number,r:number,z:number,width:number,d:number,c:number,top=0){
  const n=b.high?26:14;
  for(let i=0;i<n;i++){
    const point=(j:number,outer:number,front:number):P=>{
      const a=j*pi/n;
      return [(r+width*outer)*cos(a),outer&&top?top:y+(r+width*outer)*sin(a),z-d*(1-front)];
    };
    const A=point(i,0,1),B=point(i,1,1),C=point(i+1,1,1),D=point(i+1,0,1);
    const a=point(i,0,0),c1=point(i,1,0),c2=point(i+1,1,0),e=point(i+1,0,0);
    b.quad(A,B,C,D,c);b.quad(a,e,c2,c1,ochre);
    b.quad(A,D,e,a,top?ochre:c);
    if(!top)b.quad(B,c1,c2,C,c);
  }
}
// An arch with a continuous intrados, extrados and separate spring blocks.
function arch(b:Cut,w:number,bottom:number,y:number,r:number,top:number){
  for(const s of [-1,1]){
    const d=w/2-r;
    b.box(s*(r+d/2),(bottom+top)/2,-.37,d,top-bottom,.74,ashlar);
    b.box(s*(r+d/2),y,.051,d+.058,.165,.18,cream);
    b.box(s*(r+.085),(bottom+y)/2,.046,.17,y-bottom,.105,ochre);
    b.box(s*(r+d/2),bottom+.375,.04,d+.043,.75,.124,ochre);
  }
  arc(b,y,r,0,0,.74,ashlar,top);
  arc(b,y,r,.087,.213,.09,cream);
  arc(b,y,r+.14,.148,.046,.07,ochre);
  b.box(0,y+r+.131,.14,.22,.355,.14,cream);
}
function fan(b:Cut,y:number,r:number,z:number){
  b.box(0,y,z,2*r,.109,.12,iron);
  arc(b,y,r*.43,z+.05,.049,.061,iron);
  for(let j=1;j<6;j++){
    const a=pi*j/6;
    b.rod([r*.42*cos(a),y+r*.42*sin(a),z],[r*cos(a),y+r*sin(a),z],.022,iron,.022,5);
  }
}
function leaves(b:Cut,w:number,y:number,base:number,z:number){
  const h=y-base;
  for(const s of [-1,1]){
    const x=s*w*.5;
    b.box(x,base+h/2,z,w-.006,h,.128,0x3e3830);
    b.box(x,base+.282,z+.083,w-.023,.54,.048,iron);
    for(let i=0;i<2;i++)for(let j=0;j<5;j++){
      const u=x+(i-.5)*(w-.081)*.5,v=base+.59+(j+.5)*(h-.66)/5;
      const pw=(w-.086)*.5,ph=(h-.66)/5;
      b.box(u,v,z+.073,pw-.097,ph-.099,.021,0x544d41);
      b.frame(u,v,z+.098,pw-.064,ph-.072,.04,.053,0x292f2a);
    }
    b.box(s*.136,base+1.068,z+.125,.082,.341,.048,brass);
    b.rod([s*.14,base+.98,z+.181],[s*.14,base+1.21,z+.181],.023,brass);
    b.rod([s*.14,base+1.21,z+.12],[s*.14,base+1.21,z+.19],.025,brass);
  }
}
function windowBars(b:Cut,r:number,y:number,base:number){
  fan(b,y,r,-.231);
  for(let i=-2;i<=2;i++)b.box(i*r/3,(y+base)/2,-.205,i===0?.092:.042,y-base,.096,iron);
  for(let j=1;j<5;j++)b.box(0,base+j*(y-base)/5,-.232,2*r,.047,.043,dark);
}
export function facade(k:Shop){
  const lower=bays.map(x=>at(x)),upper=[...lower,at(-21.9),at(21.9)];
  const wings=[at(-21.9,0,7.05),at(21.9,0,7.05),at(-25.6,0,3.525,-pi/2),at(25.6,0,3.525,pi/2)];
  const floor=k.cut('vestibule_stairs','stone','Donnet 19 and photograph, projected steps','estimate');
  floor.box(0,.247,-3.29,51.2,.494,6.62,shade);
  for(const s of [-1,1]){
    floor.box(s*21.9,.247,3.54,7.4,.494,7.08,shade);
    for(let i=0;i<2;i++){
      floor.box(s*21.9,.255+i*.14,7.43-i*.16,3.53,.151,.71-i*.32,ashlar);
      floor.box(s*(25.98-i*.16),.255+i*.14,3.525,.71-i*.32,.151,3.51,ashlar);
    }
  }
  for(let i=0;i<2;i++)floor.box(0,.255+i*.14,.43-i*.17,36.4,.151,.81-i*.34,ashlar);
  floor.mark(.075);
  floor.box(0,3.43,-6.35,51.2,5.88,.28,ochre);
  for(const s of [-1,1]){
    floor.box(s*25.42,3.43,-3.16,.36,5.88,6.32,ashlar);
    for(const x of [2.6,7.8,13]){
      floor.column(s*x,.49,-4.48,.205,5.61,ochre,.17);
      floor.box(s*x,.67,-4.48,.55,.38,.55,ashlar);
    }
  }
  floor.mark(.241);
  floor.box(0,6.26,-3.14,51.2,.32,6.62,ochre);
  for(const s of [-1,1])floor.box(s*21.9,6.28,3.54,7.52,.281,7.22,ashlar);
  floor.mark(.346);
  floor.box(0,.0+9.91,-6.27,51.2,6.98,.34,shade);
  for(const s of [-1,1])floor.box(s*25.41,9.91,-3.17,.38,6.98,6.34,ashlar);
  floor.mark(.466);floor.put();

  for(const side of [false,true]){
    const b=k.cut(side?'pavilion_portals':'seven_arcades','stone','Donnet 19, lower order and recessed archivolts','documented');
    arch(b,side?7.4:5.2,.494,3.97,1.58,6.12);
    b.box(0,6.08,.062,side?7.4:5.2,.22,.34,cream);
    b.box(0,5.867,.02,side?7.4:5.2,.065,.24,shade);
    b.repeat(side?wings:lower,(s,i)=>s.build>=(side?.285:.212)+i*.009);
  }
  const returns=k.cut('pavilion_inner_returns');
  for(const s of [-1,1]){
    returns.box(s*18.57,3.31,3.524,.74,5.622,7.04,ashlar);
    returns.box(s*21.9,3.31,-.372,7.4,5.622,.744,ochre);
    for(const v of [.79,3.96,5.99])returns.box(s*18.25,v,3.53,.269,.153,7.06,cream);
  }
  returns.put(s=>s.build>=.303);
  const transoms=k.cut('radial_transoms','iron','Half-round fanlights, corner photograph','documented');
  fan(transoms,3.97,1.58,-.283);
  transoms.repeat([...lower,...wings],(s,i)=>s.build>.707+.009*i&&(i>=7||s.foyer.fall<.7||i%2===0));
  const gates=k.cut('panelled_doors','wood','Photographic panel grid, spacing inferred','estimate');
  leaves(gates,1.58,3.969,.495,-.357);
  gates.repeat([...wings,lower[0],lower[6],lower[1],lower[5]],(s,i)=>s.build>.75+i*.01);
  // The middle three doors are ajar, their leaves recessed inside the
  // vestibule. Keep the full centre line and both treads accessible.
  const opened=k.cut('held_open','wood','Door leaves pinned back on the three through-arches, inferred');
  for(const s of [-1,1]){
    const j=1.46*s,front=-.36;
    opened.box(j,2.222,front,.167,3.445,.215,0x40271b);
    opened.box(j-s*.026,2.3,-1.167,.129,3.41,1.475,0x462a1d);
    opened.box(j-s*.071,2.24,front+.113,.027,3.388,.037,brass);
    for(const a of [-1,1]){
      opened.box(j-s*.084,2.261,-1.17+a*.579,.028,3.278,.066,0x866445);
      opened.box(j-s*.112,2.26+a*1.65,-.409,.193,.082,.197,0x4e3323)
    }
    for(let i=0;i<4;i++){
     const t=.90+.829*i;
     opened.box(j-s*.091,t,-1.171,.039,.704,1.067,0x241f1c);
     opened.box(j-s*.119,t,-1.171,.022,.616,.996,0x523628);
     for(const a of [-1,1]){
      opened.box(j-s*.13,t+.33*a,-1.17,.026,.022,1.032,0xa98852);
      opened.box(j-s*.13,t,-1.17+.508*a,.026,.68,.023,0xa98852)
     }
    }
    opened.box(j-s*.152,1.609,-1.773,.035,.278,.065,brass);
    opened.rod([j-s*.149,1.598,-1.763],[j-s*.236,1.598,-1.763],.025,brass);
    opened.column(j-s*.231,1.551,-1.764,.025,.224,brass,.031)
  }
  opened.box(0,3.911,-.588,3.152,.119,.225,0x34261e);
  opened.box(0,3.886,-.457,3.162,.013,.039,brass);
  opened.repeat([lower[2],lower[3],lower[4]],(s,i)=>s.build>.77+i*.01);
  const bg=k.cut('doors_in_lobby','wood');
  leaves(bg,1.485,3.89,.495,-6.021);bg.frame(0,2.212,-5.95,3.14,3.54,.131,.22,cream);
  bg.repeat(lower,(s,i)=>s.build>.735+i*.012&&(i===0||i===6||s.foyer.fall<.76));
  const lowGlass=k.cut('fanlight_glazing','frontGlass');
  lowGlass.box(0,4.77,-.41,3.16,1.59,.072,glass);
  lowGlass.repeat([...lower,...wings],(s,i)=>s.build>.707+i*.009&&(i>=7||s.foyer.fall<.61));
  const pools=k.cut('vestibule_sconces','lamp');
  for(const x of [-1.89,1.89])pools.egg(x,2.72,-5.97,.112,.226,.112,cream);
  pools.repeat(lower,s=>s.build>.877&&s.foyer.fall<.5);

  const second=k.cut('nine_upper_archivolts','stone','Donnet 19 and Provost, upper arched openings','documented');
  arch(second,5.2,6.42,11.06,1.503,13.38);
  second.repeat(upper,(s,i)=>s.build>=.385+i*.008&&(Math.abs(i-3)>1||s.foyer.fall<.68));
  const cheeks=k.cut('pavilion_upper_cheeks');
  for(const s of [-1,1])for(const t of [-1,1]){
    cheeks.box(s*21.9+t*3.15,9.90,-.37,1.1,6.96,.74,ashlar);
    cheeks.box(s*21.9+t*2.27,11.89,.081,.36,.49,.161,shade,0,0,pi/4);
    cheeks.egg(s*21.9+t*2.27,11.89,.164,.149,.191,.072,cream);
  }
  cheeks.put(s=>s.build>.452);
  const bars=k.cut('cast_iron_muntins','iron','Cast frames and fanlights, c. 1870 photograph','estimate');
  windowBars(bars,1.503,11.06,6.52);
  bars.repeat(upper,(s,i)=>s.build>.675+i*.014&&(i>6||s.foyer.fall<.56||Math.abs(i-3)>2));
  const windows=k.cut('foyer_glass','frontGlass');
  windows.box(0,9.552,-.37,3.076,6.066,.06,glass);
  windows.repeat(upper,(s,i)=>s.build>.675+i*.014&&(i>6||s.foyer.fall<.42+.12*Math.abs(i-3)));
  const order=k.cut('eight_fluted_shafts','stone','Eight axes on Donnet 19, order interpreted','estimate');
  order.box(0,7.009,.119,.803,1.18,.94,ashlar);
  order.column(0,7.58,.28,.399,.294,cream,.297,16);
  order.column(0,7.87,.28,.283,4.532,ashlar,.242,k.high?22:12);
  if(k.high)for(let i=-5;i<=5;i++){
    const a=i*.29;
    order.rod([.276*sin(a),7.9,.28+.276*cos(a)],[.235*sin(a),12.39,.28+.235*cos(a)],.025,cream,.022,5);
  }
  order.column(0,12.40,.28,.262,.145,cream,.285);
  order.column(0,12.54,.28,.278,.385,ashlar,.431);
  for(const s of [-1,1]){
    order.egg(s*.328,12.86,.564,.14,.145,.126,cream);
    order.box(s*.169,12.72,.546,.093,.331,.145,cream,0,0,-s*.29);
    order.column(s*.673,7.51,.135,.127,3.43,cream,.11);
    order.box(s*.673,11,.136,.351,.192,.421,cream);
    order.box(s*.69,11.86,.21,.271,.271,.224,ochre,0,0,pi*.25);
  }
  order.box(0,13.115,.244,1.03,.37,.924,cream);
  order.repeat(axes.map(x=>at(x)),(s,i)=>s.build>.485+i*.005&&(Math.abs(i-3.5)>.6||s.foyer.fall<.68));

  const parapet=k.cut('frieze_and_parapet');
  for(const [y,h,d,z,c] of [[13.39,.234,1.09,-.12,ochre],[13.64,.24,1.33,-.043,cream],
    [13.90,.32,1.079,-.166,ochre],[14.15,.23,1.59,-.03,cream],[14.75,1,.45,-.275,ashlar],[15.29,.131,.59,-.25,cream]]){
    parapet.box(0,y,z,5.2,h,d,c);
  }
  for(let i=0;i<14;i++)parapet.box((i-6.5)*5.2/14,13.92,.48,.194,.22,.248,cream);
  parapet.repeat(lower,(s,i)=>s.build>.528+i*.005&&(Math.abs(i-3)>1||s.foyer.fall<.68));
  const roof=k.cut('foyer_roof');
  for(const s of [-1,1]){
    roof.box(s*21.9,13.677,-.21,7.42,.59,1.27,cream);
    roof.box(s*21.9,14.624,-.27,7.42,1.32,.416,ashlar);
    roof.box(s*21.9,15.29,-.22,7.49,.14,.65,cream);
  }
  roof.put(s=>s.build>.555);
  const decks=k.cut('gallery_cover','roof');
  decks.box(0,13.547,-3.57,5.2,.179,6.01,slate,.056);
  decks.repeat([...lower,at(-21.9),at(21.9)],(s,i)=>s.build>.633+.007*i&&(Math.abs(i-3)>1||s.foyer.fall<.58));
  const sides=k.cut('gallery_return_cover','roof');
  for(const x of [-24.97,-18.89,18.89,24.97])sides.box(x,13.55,-3.56,1.34,.18,6.031,slate,.056);
  sides.put(s=>s.build>.687);

  const rail=k.cut('pierced_balustrades','stone','Pavilion and gallery balusters in 1844 and photograph','documented');
  for(const [y,h,c] of [[6.542,.23,ashlar],[7.29,.131,cream],[7.405,.104,ochre]]){
    rail.box(0,y,.174,5.198,h,.414,c);
  }
  for(let j=0;j<13;j++){
    const x=(j-6)*.382;
    rail.column(x,6.656,.174,.095,.33,cream,.054,6);
    rail.column(x,6.986,.174,.054,.24,cream,.093,6);
  }
  rail.repeat([...lower,...wings],(s,i)=>s.build>.786+i*.008&&(i>6||s.foyer.fall<.82||Math.abs(i-3)>1));
  const corners=k.cut('terrace_corners');
  for(const s of [-1,1]){
    for(const dx of [-3.14,3.14])corners.box(s*21.9+dx,6.897,7.15,1.13,1.018,.47,ashlar);
    for(const z of [.461,6.592])corners.box(s*25.72,6.889,z,.434,1.022,.944,ashlar);
    corners.box(s*18.326,6.904,3.47,.33,1.024,6.95,ashlar);
    corners.box(s*18.326,7.405,3.47,.44,.117,6.979,cream);
  }
  corners.put(s=>s.build>.776);
}

