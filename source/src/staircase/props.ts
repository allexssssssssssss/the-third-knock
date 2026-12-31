import * as T from 'three';
import {type Kit,type Point,gold,honey,green,iron,carmine,oak,walnut,pi,tau,sin,cos} from './kit';

function umbrellas(k:Kit){
  const g=k.batch('drip_tray','gold'),c=k.batch('folded_umbrellas','velvet'),w=k.wood;
  const x=-2.582,z=4.831;
  for(const [y,r,h,col] of [[.013,.286,.038,iron],[.052,.29,.018,gold],[.07,.265,.013,0x303932]]){
    g.post(x,y,z,r,h,col,r,24);
  }
  for(let j=0;j<8;j++){
    const dx=.245*cos(j*pi/4),dz=.245*sin(j*pi/4);
    g.post(x+dx,.071,z+dz,.012,.484,gold);
    g.egg(x+dx,.576,z+dz,.024,.034,.024,honey);
    if(j%2===0)g.rod([x+dx,.55,z+dz],[x,.55,z],.009,gold);
  }
  for(const y of [.136,.51,.55])g.cord(t=>[x+.245*cos(t*tau),y,z+.245*sin(t*tau)],.014,gold,36);
  for(const [dx,dz,h,col,yaw] of [[.082,.094,1.026,carmine,.62],[-.105,-.075,.937,0x213433,-1.17],
    [.083,-.109,.861,0x273346,1.61]]){
    const p=(v:number,u=0):Point=>[x+(1+v*.71)*dx+u*cos(yaw),.082+v*h,z+(1+v*.71)*dz+u*sin(yaw)];
    w.rod(p(0),p(.971),.012,oak);
    g.rod(p(0),p(.14),.007,gold,.019);
    c.grid(k.high?64:32,k.high?16:9,(u,v)=>{
      const a=tau*u,fold=cos(a*8+.8*v);
      const [X,Y,Z]=p(.119+v*(.673+.037*fold));
      const r=(.019+.076*v+.008*sin(v*3*pi)-.029*Math.exp(-((v-.74)**2)/.003))*(.854+.16*fold);
      c.vertex([X+r*cos(a),Y,Z+r*sin(a)],col,u,v,.75+.35*fold);
    });
    for(let j=0;j<8;j++){
      const [X,Y,Z]=p(.819),a=tau*j/8-.1;
      g.egg(X+.096*cos(a),Y,Z+.096*sin(a),.006,.014,.006,honey);
    }
    const [X,Y,Z]=p(.62);
    g.post(X,Y,Z,.055,.023,0x936130);
    g.rod(p(.834),p(.893),.019,honey);
    w.rod(p(.891),p(1),.021,walnut);
    const hook=(t:number):Point=>p(1+.068*sin(t*pi*1.14)/h,.068*(1-cos(t*pi*1.14)));
    w.cord(hook,.021,oak,24,9);
    g.egg(...hook(1),.023,.026,.023,gold);
  }
}

function lights(k:Kit){
  const g=k.brass,b=k.lit;
  function light(x:number,y:number,z:number,power:number,reach:number,color=0xffb45f){
    const l=new T.PointLight(color,power,reach,2);
    l.name='stair_light_'+k.root.children.length;
    l.position.set(x,y,z);k.root.add(l);
  }
  function globe(x:number,y:number,z:number,r:number){
    b.egg(x,y,z,r,1.29*r,r,0xffdc94);
    g.post(x,y-r*1.64,z,r*.29,r*.64,gold,r*.781);
    g.post(x,y+r*1.12,z,r*.662,r*.266,gold,r*.34);
    g.egg(x,y+r*1.46,z,r*.17,r*.23,r*.17,honey);
    for(let i=0;i<4;i++){
      const a=pi*i/2;
      g.cord(t=>[x+cos(a)*r*1.026*cos(t*2.26-1.13),y+r*1.28*sin(t*2.26-1.13),
        z+sin(a)*r*1.026*cos(t*2.26-1.13)],.006,gold,10,4);
    }
  }
  for(const s of [-1,1])for(const z of [-2.04,2.04]){
    const y=5.923+s*1.6+z*s*1.6/2.85;
    g.rod([3.022*s,y-.289,z],[2.919*s,y-.289,z],.135,gold,.109);
    g.egg(s*2.934,y-.289,z,.062,.311,.121,green);
    for(const j of [-1,1]){
      g.cord(t=>[s*(2.937-.367*sin(t*pi/2)),y-.292-.208*sin(pi*t)+.1*t,z+j*t*.207],.024,gold);
      globe(s*2.57,y,z+j*.207,.127);
    }
    light(s*2.36,y,z,8.8,5.8);
  }
  for(const [x,y,z,r] of [[0,8.039,-1.76,.77],[1.64,9.594,7.278,.55]]){
    g.post(x,y,z,.028,11.923-y,gold);
    g.post(x,y-.323,z,.106,.51,gold,.073);
    g.egg(x,y-.17,z,.201,.166,.201,honey);
    g.egg(x,y-.451,z,.079,.147,.079,gold);
    for(let i=0;i<8;i++){
      const a=i*pi/4;
      const p=(u:number,v:number):Point=>[x+r*u*cos(a),y+v,z+r*u*sin(a)];
      g.cord(t=>p(.21+.79*t,-.14-.154*sin(t*pi)+.117*t),.025,gold);
      g.cord(t=>p(.895*t,.85-t*1.03-.167*sin(pi*t)),.009,honey);
      globe(...p(1,.166),.119);
      g.egg(...p(.68,-.363),.026,.103,.026,honey);
    }
    light(x,y,z,31,8.6);
  }
  // Entrance pendant hangs independently of the gallery fixture.
  g.post(-1.64,3.854,3.751,.019,8.108,gold);
  globe(-1.64,3.64,3.751,.231);
  light(-1.64,3.38,3.75,14.2,6.32);
  light(0,6.41,-4.148,29,8.97,0xb1d7ff);
  const fill=new T.HemisphereLight(0xffefd8,0xd1ae93,1.056);
  fill.name='plaster_bounce';k.root.add(fill);
}
export function props(k:Kit){umbrellas(k);lights(k)}
