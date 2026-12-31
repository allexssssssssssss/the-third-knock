import {BufferGeometry, Color} from 'three';
import {Piece, tau, tint} from './cut';

const {abs,min,max,sin,cos}=Math;
const skin=tint(0x946049), hair=tint(0x412e22), felt=tint(0x524438), leather=tint(0x352927);

/** Keep the original skull, expression, brows, eyes and beard. Remove the
 * spherical hair, the first cap and the small round features being recut. */
export function head(original:BufferGeometry,high:boolean){
  const g=new Piece(), c=new Color();
  const a=original.attributes, p=a.position;
  const keep:number[]=[];
  for(let i=0;i<p.count;i+=3){
    const hex=c.fromBufferAttribute(a.color,i).getHex();
    if(hex===0x382d26||hex===0x544337||hex===0x372d25)continue;
    const x=(p.getX(i)+p.getX(i+1)+p.getX(i+2))/3;
    const y=(p.getY(i)+p.getY(i+1)+p.getY(i+2))/3;
    if(hex===0x473326&&x<.026&&y>.144)continue;
    if(hex===0xc38d6e){
      let neck=true,nose=true,ear=true,underCap=true;
      for(let j=i;j<i+3;j++){
        const yy=p.getY(j),xz=abs(p.getZ(j));
        neck&&=min(abs(yy+.015),abs(yy-.048),abs(yy-.132))<1e-5;
        nose&&=xz<.013&&p.getX(j)>.077&&yy>.15&&yy<.218;
        ear&&=xz>.077&&abs(p.getX(j)+.006)<.0115&&abs(yy-.175)<.024;
        underCap&&=yy>.245;
      }
      if(neck||nose||ear||underCap)continue;
    }
    for(let j=i;j<i+3;j++){
      const x=p.getX(j),y=p.getY(j),z=p.getZ(j);
      let tone=1,ox=0,oy=0;
      if(hex===0xc38d6e){
        const jaw=max(0,min(1,(.158-y)*20));
        const temple=max(0,min(1,(.07-x)*9));
        const under=max(0,min(1,(y-.193)*29));
        tone=.86-.22*jaw-.28*temple-.35*under+.045*sin(94*z+21*y);
      }else if(hex===0x473326){
        tone=.81+.24*sin(269*z+78*x)+.09*cos(142*y-93*x);
        if(y<.15){
          ox=.002*sin(122*z+105*x);
          oy=.003*cos(136*z+97*x)+.006*abs(z)*16;
        }
      }
      keep.push(j);
      g.index.push(g.put(x+ox,y+oy,z,c,tone));
    }
  }

  // The nape sinks into the shirt. Two ridges run from behind the ears
  // to a low hollow in front instead of a straight cylindrical support.
  const n=high?20:12;
  const nape=g.xyz.length/3;
  for(const [y,rx,rz,ox,t] of [
    [.008,.080,.072,-.015,.54],[.054,.068,.063,-.011,.67],
    [.078,.064,.061,-.013,.92],[.109,.068,.063,-.009,.78],[.14,.071,.069,-.002,.54],
  ])for(let i=0;i<n;i++){
    const a=i*tau/n, f=cos(a), l=sin(a);
    const tendon=.006*max(0,cos(4*(abs(l)-.83)+18*y-1));
    g.put(ox+(rx+tendon)*f,y+.006*f,(rz+tendon)*l,skin,t*(.9+.14*f+.07*sin(5*a)));
  }
  g.join(nape,n,5);

  const nose=g.xyz.length/3;
  for(const [y,x,rx,rz,t] of [
    [.156,.101,.008,.012,.62],[.162,.108,.015,.014,.91],
    [.170,.109,.016,.010,1.08],[.189,.099,.012,.008,.95],[.212,.094,.009,.011,.72],
  ])for(let i=0;i<8;i++){
    const a=tau*i/8;
    g.put(x+rx*cos(a),y,rz*sin(a),skin,t*(1.14+.14*cos(a)));
  }
  g.join(nose,8,5);

  const e=high?12:8;
  for(const side of [-1,1]){
    const ear=g.xyz.length/3;
    for(const [r,z,t] of [[1,.077,.52],[1,.089,.91],[.77,.096,1.2],[.50,.091,.72],[.21,.087,.31]]){
      for(let i=0;i<e;i++){
        const a=tau*i/e;
        g.put(-.005+.013*r*cos(a)-.005*r*sin(a),.175+.025*r*sin(a),
          side*(z+.0017*sin(2*a)),skin,t);
      }
    }
    g.join(ear,e,5,false,side>0);
    const centre=g.put(-.005,.175,side*.086,skin,.41);
    for(let i=0;i<e;i++){
      const l=ear+4*e+i,r=ear+4*e+(i+1)%e;
      g.index.push(centre,side>0?l:r,side>0?r:l);
    }
  }

  // An irregular cut beneath the band, short at the ears and longer
  // behind them. Uneven clumps put the scalloped outline in silhouette.
  const locks=high?28:18,start=g.xyz.length/3;
  for(let j=0;j<6;j++)for(let i=0;i<=locks;i++){
    const a=1.14+(tau-2.28)*i/locks,s=sin(a),f=cos(a);
    const ear=max(0,(abs(s)-.929)/.071),rear=max(0,-f);
    const strand=.53*sin(i*2.23)+.29*cos(i*1.57)+.18*cos(i*3.55);
    const hem=.127+.058*ear-.031*rear+.021*strand+.007*sin(3*a);
    const t=[0,.12,.31,.58,.81,1][j];
    const y=hem*(1-t)+.25*t, r=.006*strand+.0028*sin(i*1.35+5*t);
    const sweep=.067*sin(4*a+3*t)+.053*(1-t);
    const edge=max(0,1-abs(i-locks/2)*5/locks);
    const flow=a+sweep+.095*(1-t)*(1-edge)*(1-2*i/locks);
    const x=[.057,.074,.084,.096,.099,.095][j]+.014*ear+r;
    const z=[.058,.075,.086,.091,.091,.084][j]+r;
    g.put(-.011+x*cos(flow),y,z*sin(flow),hair,
      (.92+.65*strand+.22*sin(i*4+t*3))*[.42,1.14,.67,1.1,.76,.38][j]);
  }
  g.join(start,locks+1,6,true);
  // Fine outlying locks turn against the plaster-lit nape. Their roots
  // begin under the main sweep rather than hanging below the hairline.
  for(let i=1;i<locks;i++){
    const a=g.point(start+locks+1+i), b=g.point(start+i),d=g.point(start+i+1);
    b.lerp(d,.32);
    const arc=sin(i*4.59);
    const t=g.put(b.x-.005,b.y-.005-.005*arc,b.z+.006*arc,hair,.52);
    const l=g.put(a.x-.008,a.y+.012,a.z-.010,hair,1.27+.45*arc);
    const r=g.put(a.x-.008,a.y+.009,a.z+.009,hair,.59+.28*arc);
    g.index.push(t,r,l);
  }

  // A pinched, slightly off-centre panelled crown and its turned sweatband.
  const panels=high?24:16, cap=g.xyz.length/3;
  const profile=[
    [.218,.100,.090,-.008,.58],[.222,.112,.097,-.008,1.24],
    [.228,.114,.098,-.008,.75],[.242,.115,.098,-.008,.91],
    [.245,.118,.101,-.008,.47],[.255,.132,.109,.004,.92],
    [.268,.137,.114,.008,1.09],[.292,.119,.106,.002,.95],
    [.311,.084,.084,-.015,1.06],[.320,.041,.045,-.024,.96],
    [.323,.011,.011,-.024,.67],
  ];
  for(let j=0;j<profile.length;j++)for(let i=0;i<panels;i++){
    const [y,rx,rz,x,t]=profile[j],a=tau*i/panels, f=cos(a),s=sin(a);
    const gather=j>=5&&j<10, seam=gather&&i%4===0;
    const d=gather?.003*sin(3*a+1.2)+.002*cos(5*a-j*.33)-(seam?.004:0):0;
    const slope=.006*s-.003*f+(gather?(j===5||j===9?.43:1)*(.008*sin(a*2+.42)-.004):0);
    g.put(x+(rx+d)*f,y+slope*(j===10?.12:1),-.009*max(0,j-4)/6+(rz+d)*s,
      j<5?leather:felt,t*(seam?.59:1)*(.92+.08*cos(3*a+.7*j)));
  }
  g.join(cap,panels,profile.length);
  const button=g.put(-.024,.329,-.009,leather,.78),last=button-panels;
  for(let i=0;i<panels;i++)g.index.push(button,last+(i+1)%panels,last+i);

  const steps=high?12:8;
  for(let pair=0;pair<3;pair++){
    const brim=g.xyz.length/3;
    for(let j=pair;j<=pair+1;j++)for(let i=0;i<=steps;i++){
      const a=-1.12+2.24*i/steps,t=j===1||j===2?1:0;
      g.put(.098*cos(a)+.058*t*cos(a)**2,.225-.009*t-.01*sin(a)**2+.005*(j>1?1:0),
        .100*sin(a),leather,[.55,.6,1.27,.91][j]);
    }
    g.join(brim,steps+1,2,true);
  }
  const geo=g.geometry(), norm=geo.attributes.normal;
  for(let i=0;i<keep.length;i++){
    const k=keep[i];
    norm.setXYZ(i,a.normal.getX(k),a.normal.getY(k),a.normal.getZ(k));
  }
  return geo;
}
