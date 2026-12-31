import {type Kit,type Point,gold,honey,iron,walnut,oak,cos,sin,pi,tau,noise} from './kit';
import {impressions} from './impressions';

// The rehearsal book and ticket desk are inventions. Both use the same
// binding construction, a dipped gutter and a loose top leaf caught in use.
export function register(k:Kit,x:number,z:number){
  const dance=k.place==='dance',d=k.detail,g=k.metal;
  const paper=k.batch(dance?'rehearsal_plan':'wicket_ledger','paper',dance?
    'Invented rehearsal directions and footpaths, not music':
    'Invented ledger and printed checks. No documented names or amounts');
  k.mat('paper').map=impressions(k.high,dance);
  const angle=dance?-.39:-1.005,y=dance?1.20:1.178;
  const h=dance?.337:.333,w=dance?.282:.314;
  const n=dance?.023:.012,leaves=dance?.007:.019;
  const point=(u:number,v:number,dz:number):Point=>
    [x+u,y+v*cos(angle)-dz*sin(angle),z+v*sin(angle)+dz*cos(angle)];
  const ribbon=0x8f2031,leather=dance?0x421c22:0x531f16;
  d.box(...point(0,0,n),2*w+.018,h+.018,.012,leather,angle);
  if(!dance){
    // The desk's writing slope is closed against the countertop on three sides.
    const bottom=1.0756;
    const foot=(u:number,v:number):Point=>[x+u,bottom,point(u,v,n-.006)[2]];
    for(const s of [-1,1]){
      const q=s*(w+.008);
      const vertices=[foot(q,-h*.5),point(q,-h*.5,n-.006),point(q,h*.5,n-.006),foot(q,h*.5)];
      if(s>0)vertices.reverse();
      d.quad(vertices[0],vertices[1],vertices[2],vertices[3],walnut);
      const u=s*(h*.5);
      const close=[foot(-w,u),foot(w,u),point(w,u,n-.006),point(-w,u,n-.006)];
      if(s>0)close.reverse();
      d.quad(close[0],close[1],close[2],close[3],oak);
    }
    d.box(...point(0,-h*.5-.006,n+.017),.67,.018,.053,walnut,angle);
    g.box(...point(0,-h*.5+.004,n+.028),.658,.003,.019,gold,angle);
  }
  const steps=k.high?24:14;
  for(const side of [-1,1]){
    // Each book block has its own spine swell and a turned outer corner.
    const shape=(u:number,v:number,leaf:boolean,edge=1):Point=>{
      const f=side===1?u:1-u;
      const curl=Math.max(0,f+v-1.68)**2;
      const turn=(leaf?1:0)*curl*(side===1?.34:.055);
      const rise=.017*sin(Math.sqrt(f)*pi)-.005*f+.0025*sin(v*4+side)*f;
      return point((f*w+.0006-turn*.61)*side,(v-.5)*h-turn*.36,
        n+.006+rise+leaves*edge+(leaf?.0026+.002*sin(f*pi)+turn:0));
    };
    paper.grid(steps,k.high?14:8,(u,v)=>{
      const f=side===1?u:1-u;
      const px=(side===1?400:0)+2+u*396;
      const value=.99-.41*Math.exp(-f*15)-.072*f+.028*cos(7*f+v*3.6);
      paper.vertex(shape(u,v,true),0xfff8ed,px/1024,(3+(1-v)*506)/512,value);
    });
    // Exposed leaf edges, uneven cut and a deep shadow under the loose corner.
    d.grid(steps,6,(u,v)=>d.vertex(shape(u,v,false),0xc59c68));
    for(const s of [0,1]){
      d.grid(steps,5,(u,v)=>d.vertex(shape(s?1-u:u,s,false,v),v<.7?0xc4955e:0xe5c091,0,0,.88+.13*cos(v*15)));
    }
    d.grid(6,5,(u,v)=>d.vertex(shape(side===1?1:0,side===1?u:1-u,false,v),0xd6b480,0,0,.85+.12*cos(v*15)));
  }
  d.cord(t=>point(0,(t-.5)*h,n+leaves+.007),.0017,0x51372a,8,5);
  // Pinned point and narrow fabric bookmark.
  const bookmark=(t:number,dx:number):Point=>{
    const end=Math.max(0,t-.75);
    const [u,v,w]=point(-.13+dx+.013*sin(t*5),(t-.33)*.31,n+leaves+.018);
    return [u,v+.064*end,w-.26*end];
  };
  d.grid(1,14,(u,v)=>d.vertex(bookmark(v,(u-.5)*.014),ribbon));
  if(dance){
    for(const s of [-1,1]){
      const u=s*.275;
      const start=point(u,-h*.5-.016,.113),tip=point(u,-h*.5+.054,.043);
      g.rod(start,tip,.0056,gold,.0043);
      g.egg(...tip,.011,.012,.008,honey);
    }
    // A sharpened pencil left along the lip.
    const at=(t:number)=>point(-.226+t*.216,-.172,.111-.014*t);
    d.rod(at(0),at(.88),.0067,0x962f26,.0067,6);
    d.rod(at(.88),at(.98),.0067,0xdeab71,.0018,6);
    d.rod(at(.98),at(1),.0018,0x271c20,.0001,6);
    g.rod(at(.02),at(.057),.0074,gold,.0074,6);
  }else{
    const trayX=2.49,trayZ=.004;
    // Stubs fan towards the buyer, with a torn edge, shadow and stamped half.
    for(const [i,[off,dz,a,colour]] of [
      [-.085,-.026,-.21,0xd2dfdb],[-.046,.012,.22,0xffc19e],[-.012,-.024,-.13,0xf3d7a0],
      [.036,-.012,.14,0xd0e2d6],[.105,.021,-.46,0xfff3df]
    ].entries()){
      const point=(u:number,v:number,shadow=false):Point=>{
        const dx=(u-.5)*.169,dz0=(.5-v)*.078;
        const edge=Math.max(0,u-.73);
        const dy=.005*(u-.42)**2+(i===4?.093:.023)*edge*edge;
        return [trayX+off+dx*cos(a)+dz0*sin(a),1.116+i*.0023+(shadow?0:dy+.0008),
          trayZ+dz+dz0*cos(a)-dx*sin(a)];
      };
      d.quad(point(0,0,true),point(1,0,true),point(1,1,true),point(0,1,true),0x624027);
      paper.grid(9,4,(u,v)=>paper.vertex(point(u,v),colour,(819+u*195)/1024,
        (5+90*(1-v)+(i%2)*109)/512));
    }
    d.rod([2.036,1.084,-.199],[2.294,1.084,-.242],.008,walnut,.006);
    g.rod([2.294,1.084,-.242],[2.323,1.084,-.247],.006,gold,.0004);
    // Lathed desk bell. The steel plunger remains dark against the bright brass.
    const bellX=2.029,bellZ=-.338;
    const profile=[[.094,1.0756],[.096,1.085],[.081,1.099],[.068,1.101],[.067,1.113],
      [.081,1.116],[.079,1.125],[.066,1.134],[.06,1.16],[.043,1.182],[.019,1.194],[.009,1.195]];
    g.grid(k.high?28:15,profile.length-1,(u,v)=>{
      const j=Math.round(v*(profile.length-1)),[r,y]=profile[j];
      g.vertex([bellX+r*sin(u*tau),y,bellZ+r*cos(u*tau)],j<4?iron:j===4?0x332014:j===5?honey:gold);
    });
    g.post(bellX,1.191,bellZ,.0073,.04,iron);
    g.egg(bellX,1.23,bellZ,.029,.011,.029,iron);
    g.egg(bellX,1.238,bellZ,.014,.004,.014,gold);
    for(let i=0;i<3;i++){
      const r=.016-.002*noise(42+i);
      g.post(2.314+.023*i,1.116+.002*i,trayZ-.051+.017*i,r,.0035,i%2?gold:0xb67c53);
    }
  }
}
