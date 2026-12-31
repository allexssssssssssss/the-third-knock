import {type Kit,type Point,at,stone,shade,pale,iron,gold,honey,oak,walnut,green,pi,tau,cos,sin} from './kit';
import {N,going,rise,half,mid,height} from './route';
const run=half*2,angle=Math.atan(rise/going),len=Math.hypot(run,mid);
const inner=.43;
const brassDark=0x926735;
function flights(k:Kit){
  const a=k.shell,b=k.trim,t=k.batch('limestone_nosings','steps'),f=k.batch('inlaid_landings','tile');
  const tiles=(x:number,y:number,z:number,w:number,d:number)=>{
    f.box(x,y-.046,z,w,.092,d,0xe8d8bd);
    a.box(x,y-.28,z,w,.378,d,stone);
    b.box(x,y-.452,z,w+.045,.061,d+.04,shade);
  };
  tiles(0,mid,-4.1,6.1,2.5);tiles(0,0,4.1,6.1,2.5);tiles(1.685,height,4.1,2.73,2.5);
  f.box(1.325,-.063,0,3.45,.113,5.7,0xb4a996);
  a.box(0,-.57,0,6.1,.18,10.7,shade);
  a.box(0,1.13,-4.5,6.1,3.22,1.66,stone);
  for(const s of [-1,1]){
    const x=s*1.685,base=s<0?0:mid,y=base+mid/2;
    a.box(x,y-.23,0,2.73,.31,len,stone,-s*angle);
    // Inner string and bed moulding on the exposed soffit.
    for(const [off,drop,w,h,c] of [[.392,.23,.184,.37,stone],[.379,.391,.201,.087,pale],
      [.375,.456,.207,.043,shade],[.374,.501,.185,.056,stone]]){
      b.box(s*off,y-drop,0,w,h,len,c,-s*angle);
    }
    for(let i=0;i<N;i++){
      const h=base+(i+1)*rise,z0=-half+(i+.5)*going;
      const d=i===N-1?going/2:going,z=s*(z0+d/2);
      a.box(x,h-.181,z,2.716,.255,d,0xb8a88f);
      t.box(x,h-.032,z-s*.012,2.752,.064,d+.024,0xe1d2b9);
      t.rod([x-1.375,h-.031,s*(z0-.021)],[x+1.375,h-.031,s*(z0-.021)],.031,pale,.031,k.high?12:7);
      b.box(x,h-.079,s*(z0-.006),2.72,.031,.025,shade);
      if(k.high)b.box(x,h-.097,s*(z0-.009),2.72,.011,.018,0xd4c7ab);
    }
    t.box(x,base-.056,s*(-half+going*.25),2.73,.112,going*.5,0xe1d2b9);
    // Flush end closures and two piers below the foyer landing.
    if(s>0){
      for(const u of [.58,2.78]){
        a.box(u,2.72,3.45,.41,6.45,.57,stone);
        b.box(u,.137,3.45,.575,.274,.749,shade);
        b.box(u,.329,3.45,.525,.119,.699,stone);
        b.box(u,.415,3.45,.472,.053,.622,pale);
        b.box(u,5.78,3.45,.48,.31,.75,pale);
        b.box(u,5.57,3.45,.44,.125,.68,shade);
      }
      for(let j=-2;j<=2;j++){
        const z=1.12*j,y0=y-.438+z*rise/going;
        for(const u of [-1,1]){
          b.box(1.685+u*1.087,y0,z,.068,.043,1.09/cos(angle),0xe2cfae,-angle);
          b.box(1.685,y0+u*.522*rise/going,z+u*.522,2.123,.045,.065,0xe2cfae,-angle);
        }
      }
      for(const [h,w,col] of [[.17,.32,shade],[.967,1.27,0x455356],[1.64,.091,pale]]){
        b.box(2.974,h,.036,.166,w,5.864,col);
        b.box(1.64,h,5.29,2.83,w,.173,col);
      }
      a.box(1.685,5.82,3.16,2.73,.34,.62,stone);
    }
    for(const [h,w,d,c] of [[.128,.13,.27,shade],[.643,.066,1.028,green],[1.19,.111,.116,shade],
      [1.26,.125,.04,gold],[1.32,.156,.087,pale],[1.38,.131,.045,stone]]){
      // Shear the moulding so its end is vertical and mates the flat return.
      const offset=b.xyz.length;
      b.box(s*(3.05-w/2),y+h,0,w,d,run,c);
      for(let j=offset;j<b.xyz.length;j+=3)b.xyz[j+1]+=s*b.xyz[j+2]*rise/going;
      for(const j of [-1,1]){
        b.box(s*(3.05-w/2),y+h+j*s*mid/2,j*4.1,w,d,2.5,c);
      }
      if(s===1)b.box(0,mid+h,-5.35+w/2,5.87,d,w,c);
    }
    for(const j of [-1,1]){
      for(const h of [.349,1.046])b.box(s*2.972,y+h+j*s*mid/2,j*4.1,.035,.025,2.246,0xab8a58);
      for(const u of [-1.109,1.109])b.box(s*2.973,y+.698+j*s*mid/2,4.1*j+u,.031,.71,.023,0xab8a58);
    }
    for(let i=0;i<5;i++){
      const z=(i-2)*1.14;
      for(const h of [.349,1.046])b.box(s*2.972,y+h+s*z*rise/going,z,.035,.025,1.08/cos(angle),0xab8a58,-s*angle);
      for(const u of [-.489,.489])b.box(s*2.973,y+.698+s*(z+u)*rise/going,z+u,.031,.71,.023,0xab8a58);
    }
  }
}
function ironwork(k:Kit){
  const panel=k.batch('lyre_balusters','gold'),bar=k.batch('turned_spindles','gold');
  panel.copies=[];bar.copies=[];
  const wood=k.wood,g=k.brass,thin=k.high?7:4;
  // A pair of inward iron scrolls and a gilt rosette between major uprights.
  for(const s of [-1,1]){
    const path=(u:number):Point=>{
      const a=pi*(.51+u*1.86),z=s*(.116-.095*u)*cos(a)+s*.11;
      return [0,.62+z*rise/going+(.125-.09*u)*sin(a),z];
    };
    panel.cord(path,.013,iron,k.high?24:11,thin);
    panel.egg(...path(1),.022,.022,.022,gold);
    panel.cord(t=>[0,.27+.48*t+s*(.11+.087*sin(t*pi))*rise/going,s*(.11+.087*sin(t*pi))],.014,iron,k.high?10:6,thin);
    panel.rod([0,.236,0],[0,.29+s*.12*rise/going,s*.12],.015,brassDark);
  }
  panel.post(0,.192,0,.014,.621,iron);
  panel.cord(t=>[0,.451+.113*sin(t*tau),.084*cos(t*tau)],.011,gold,k.high?20:10,thin);
  panel.rod([-.031,.451,0],[.031,.451,0],.043,honey,.043,8);
  if(k.high)for(let j=0;j<8;j++)panel.egg(0,.451+.043*sin(j*pi/4),.043*cos(j*pi/4),.027,.015,.015,gold);
  bar.box(0,-.028,0,.102,.209,.103,iron);
  bar.post(0,.048,0,.058,.045,brassDark,.047);
  bar.post(0,.082,0,.021,.774,iron,.018);
  bar.post(0,.182,0,.032,.143,iron,.019);
  for(const h of [.138,.303,.762,.817])bar.post(0,h,0,.035,.024,gold);
  for(const s of [-1,1]){
    const y=s<0?1.6:4.8,x=s*inner;
    // Anchor the repeated panels in the local uphill frame.
    for(let j=0;j<=10;j++){
      const z=-half+j*2*going;
      bar.copies.push(at(x,y+z*rise/going,s*z,s<0?pi:0));
      if(j<10)panel.copies.push(at(x,y+(z+going)*rise/going,s*(z+going),s<0?pi:0));
    }
    for(const [h,r,c] of [[.157,.019,iron],[.818,.022,iron],[.862,.016,gold],[.92,.052,oak]]){
      const rail=h>.9?wood:g;
      rail.rod([x,y+.5*s*mid+h,half],[x,y-.5*s*mid+h,-half],r,c,r,k.high?18:10);
      if(s>0){
        rail.rod([x,height+h,half],[x,height+h,5.35],r,c);
        rail.cord(t=>[-inner*cos(pi*t),mid+h,-half-inner*sin(pi*t)],r,c,k.high?32:16,k.high?12:7);
      }
    }
    for(const h of [.865,.92]){
      const r=h<.9?.017:.049;
      const rail=h<.9?g:wood;
      rail.rod([s*2.846,y+.5*s*mid+h,half],[s*2.846,y-.5*s*mid+h,-half],r,h<.9?gold:walnut);
      for(const j of [-1,1]){
        const Y=y+.5*s*j*mid+h;
        rail.rod([s*2.846,Y,j*half],[s*2.846,Y,j*(j===1?4.29:5.14)],r,h<.9?gold:walnut);
        rail.egg(s*2.846,Y,j*half,r,r,r,oak);
      }
      if(s===1)rail.rod([-2.85,mid+h,-5.14],[2.85,mid+h,-5.14],r,h<.9?gold:walnut);
    }
    for(let j=-4;j<=4;j++){
      const z=j*1.031,Y=y+.732+s*Math.min(half,Math.max(-half,z))*rise/going;
      g.rod([s*3,Y,z],[s*2.846,Y+.133,z],.029,brassDark);
      g.rod([s*3.01,Y,z],[s*2.961,Y,z],.067,gold);
    }
    // Fluted square pedestals, moulded caps and bronze finials.
    const H=s<0?0:height;
    for(const [h,w,d,c] of [[.059,.343,.118,shade],[.139,.305,.046,pale],[.487,.245,.67,green],[.841,.273,.04,gold],
      [.889,.317,.058,stone],[.933,.352,.038,pale],[.974,.28,.046,shade]]){
      k.trim.box(x,H+h,half,w,d,w,c);
    }
    for(const u of [-1,1]){
      g.frame(x,H+.489,half+u*.126,.159,.573,.012,.012,gold);
      g.box(x+u*.126,H+.489,half,.014,.561,.048,brassDark);
    }
    g.post(x,H+.993,half,.112,.093,gold,.061);
    g.egg(x,H+1.153,half,.095,.118,.095,honey);
    g.post(x,H+1.256,half,.037,.054,gold,.002);
  }
  for(let j=1;j<8;j++)bar.copies.push(at(-inner*cos(j*pi/8),mid,-half-inner*sin(j*pi/8)));
  for(let i=1;i<11;i++)bar.copies.push(at(inner,height,half+i*.237));
  for(const x of [-2,-1,0,1,2])g.rod([x,3.9,-5.28],[x,4.067,-5.14],.026,brassDark);
}
export function stairs(k:Kit){flights(k);ironwork(k)}
