import {Piece, tau, tint, vec, wool} from './cut';

// The yoke and sleeve share the actual cut edge. Four rows on each
// side of the scye and a curved seam from the underarm over the top.
export function coat(high:boolean){
  const cloth=new Piece(), n=high?24:16, half=high?2:1;
  const trouser=tint(0x403837),belt=tint(0x513629),piping=tint(0x354752);
  const rows=[
    [-.164,.135,.179,.8],[-.089,.147,.191,.93],[.004,.138,.175,.72],
    [.012,.144,.182,.69],[.026,.147,.186,1.12],[.067,.144,.182,.83],
    [.079,.143,.181,.6],[.095,.139,.178,.64],[.108,.159,.196,1.06],
    [.126,.151,.187,.76],[.162,.154,.186,1.08],[.212,.147,.184,.87],
    [.260,.151,.194,.98],
    [.287,.157,.197,.91],[.365,.170,.204,1.05],[.424,.166,.201,.92],
    [.479,.137,.187,1.04],[.504,.128,.143,.71]
  ];
  const arm=13;
  for(let j=0;j<rows.length;j++)for(let i=0;i<n;i++){
    const [y,rx,rz,light]=rows[j], a=tau*i/n,c=Math.cos(a),s=Math.sin(a);
    const side=Math.round(i/(n/2)-.5)*n/2+n/4;
    const corner=Math.min(1,Math.abs(i-side)/half);
    const gather=Math.sin(a*6+y*10)+.56*Math.cos(9*a-7*y)+.27*Math.sin(12*a+y*18);
    const ridge=Math.sin(a*5-14*y)+.55*Math.cos(3*a+23*y);
    const pleat=j<7?.0025:j<12?.011:.006;
    // Shoulder blades and the pull of the back pleat towards the sash.
    const blade=c<0&&j>=12&&j<=16 ? .017*Math.sin(s*4.4)**2 : 0;
    const back=c<0&&i===n/2&&j>=7&&j<16;
    const fold=j<7?.003:j<10?.005:j<13?.014:.005;
    let h=y+fold*ridge;
    if(j===arm) h+=.036*corner*Math.abs(s);
    if(j===arm+3)h-=.027-.012*s*s;
    if(j===arm+4)h=.481+.005*s*s-.010*Math.max(c,0)+.0015*ridge;
    const x=(rx+pleat*gather+blade-(back?.013:0))*c;
    const z=(rz+pleat*gather*.65)*s;
    const wear=.079*Math.cos(8*a+4*y)+.064*Math.sin(17*a+14*y);
    const tinting=(light+wear+(j>=7?.18*gather:0))*(back?.47:1);
    cloth.put(x,h,z,j<3?trouser:j<7?belt:wool,tinting);
    if(!j)continue;
    if(j>arm&&j<=arm+4&&i>=side-half&&i<side+half)continue;
    const k=(j-1)*n+i, l=k+(i+1)%n-i;
    cloth.quad(k,k+n,l,l+n);
  }
  function armhole(sign:number){
    const c=sign>0?n/4:3*n/4;
    const p=(x:number,y:number)=>(arm+y)*n+c+sign*x;
    const loop=[p(-half,2),p(-half,3)];
    for(let i=-half;i<half;i++)loop.push(p(i,4));
    for(let i=4;i>0;i--)loop.push(p(half,i));
    for(let i=half;i>-half;i--)loop.push(p(i,0));
    loop.push(p(-half,0),p(-half,1));
    loop.forEach((k,i)=>{
      const a=tau*i/loop.length,x=Math.cos(a),y=Math.sin(a);
      cloth.xyz[k*3]=.083*x+.003*y-(x<0?.011*x*x*x*x:0);
      cloth.xyz[k*3+1]=.418+.084*y-.007*x;
      cloth.xyz[k*3+2]=sign*(.162-.032*y-.005*x*x);
    });
    return loop;
  }

  const left=armhole(-1),right=armhole(1);

  // Twice-turned yoke seam. Its dip on the spine breaks the straight
  // line across the back, and a dark return catches under the fold.
  const run=n/2-2*half+1;
  const at=cloth.xyz.length/3;
  for(let j=0;j<3;j++)for(let i=0;i<run;i++){
    const k=(arm+1)*n+n/4+half+i;
    const p=cloth.point(k).lerp(cloth.point(k+n),.16+.28*Math.abs(2*i/(run-1)-1)+.098*j);
    cloth.put(p.x-(j===1?.006:.0028),p.y,p.z,j===1?wool:piping,j===1?1.93:.49);
  }
  cloth.join(at,run,3,true);

  const flax=tint(0x948770),wine=tint(0x753927);
  // Turned neckerchief with a relieved throat and a high, worn linen edge.
  const collar=[
    [.495,.117,.119,.56],[.510,.123,.116,1.12],[.519,.11,.107,.56],
    [.529,.110,.100,1.14],[.533,.103,.101,.61],
    [.54,.096,.09,.82],[.556,.091,.089,.96],[.560,.089,.086,1.26],
    [.559,.081,.078,.64],[.515,.071,.068,.41],
  ];
  const band=cloth.xyz.length/3;
  for(let j=0;j<collar.length;j++)for(let i=0;i<n;i++){
    const [y,rx,rz,shade]=collar[j],a=tau*i/n,c=Math.cos(a),s=Math.sin(a);
    const knot=Math.max(0,c)**7;
    const wave=.0035*Math.sin(3*a+.6)+.0018*Math.cos(6*a+24*y);
    const bias=.007*s*s-.018*knot-.002*c;
    const curved=bias+wave;
    const overlap=[0,.034,.038,.034,.029,.028,.024,.020,.018,.014][j];
    const p=cloth.point((arm+4)*n+i);
    // Sew the bottom directly to the cut neck. A curved bias keeps
    // the returned edge above the yoke all the way around the shoulder.
    if(j===0){
      const zz=rz*s;
      cloth.put((rx+.005*c)*c-.004+.010*Math.max(c,0)**3,
        y+curved,zz,wine,shade);
      continue;
    }
    const u=(j===1?.24:j===2?.13:0)*s*s;
    const extra=j>4?.006*Math.sin(4*a+1.4):0;
    const x=(rx+.003*Math.cos(5*a+j*.34))*c-.005+overlap*Math.max(0,c)**3;
    const h=y+curved-.002*Math.min(j,4)*knot+extra;
    const z=(rz+.003*Math.sin(3*a+j))*s;
    cloth.put(x*(1-u)+p.x*u,h,z*(1-u)+p.z*u,j<5?wine:flax,
      shade*(.95+.16*Math.cos(3*a+j*.4)+.058*Math.sin(7*a-.3*j)));
  }
  // A short panel around the neck lets the scarf tuck into the wool
  // instead of stretching the red bias across both shoulders.
  const throat=cloth.xyz.length/3;
  for(let i=0;i<n;i++){
    const lo=(arm+4)*n+i,hi=throat+i,next=(i+1)%n-i;
    const p=cloth.point(band+i);
    cloth.put(p.x,p.y,p.z,wool,.60);
    cloth.quad(lo,hi,lo+next,hi+next);
  }
  cloth.join(band,n,collar.length);
  // Splayed ends of the neckerchief. The flat front placket follows the chest.
  const tails=cloth.xyz.length/3;
  for(const [x,y,z,w] of [[.170,.371,-.045,.012],[.184,.409,-.029,.020],
    [.176,.447,-.019,.015],[.169,.466,-.010,.024],[.151,.478,-.014,.027],
    [.129,.489,-.012,.020],[.118,.505,-.012,.010]]){
    for(let i=0;i<6;i++){
      const a=tau*i/6;
      cloth.put(x+Math.cos(a)*w*.86,y+.006*Math.sin(a),z+Math.sin(a)*w,wine,.95+.34*Math.cos(2*a));
    }
  }
  cloth.join(tails,6,7);
  const placket=cloth.xyz.length/3;
  for(let j=9;j<16;j++){
    const p=cloth.point(j*n);
    cloth.put(p.x+.003,p.y,-.011,piping,.48);
    cloth.put(p.x+.006,p.y,.002,wool,1.25);
    cloth.put(p.x+.002,p.y,.008,piping,.70);
  }
  cloth.join(placket,3,7,true);
  const brass=tint(0xab8f65);
  for(const j of [10,12,14]){
    const p=cloth.point(j*n),centre=cloth.put(p.x+.011,p.y,0,brass);
    for(let k=0;k<6;k++){
      const a=tau*k/6;
      cloth.put(p.x+.005,p.y+.007*Math.cos(a),.007*Math.sin(a),brass,.58);
      cloth.index.push(centre,centre+1+k,centre+1+(k+1)%6);
    }
  }
  const geometry=cloth.geometry();
  const opening=(loop:number[])=>loop.map(i=>({
    point:cloth.point(i),normal:vec().fromBufferAttribute(geometry.attributes.normal,i)
  }));
  return {geometry,left:opening(left),right:opening(right)};
}
