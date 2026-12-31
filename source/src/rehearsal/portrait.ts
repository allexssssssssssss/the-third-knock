import {type Kit,type Point,skin,tint,cos,sin,tau,pi,mix,noise} from './kit';
// Stations through the jaw, nose, orbit, brow and vault, in millimetres.
// Width, anterior and posterior extent and relief of the bridge.
const skull=[
 [-116,4,56,44,0],[-112,25,77,28,0],[-104,40,86,6,0],[-92,52,89,-23,0],
 [-80,57,85,-46,0],[-72,59,83,-63,0],[-64,61,85,-75,0],[-53,62,86,-83,0],
 [-44,64,84,-92,0],[-39,65,83,-98,6],[-34,67,82,-104,21],[-29,68,82,-107,29],
 [-24,69,81,-109,29],[-16,71,81,-110,23],[-6,72,81,-111,17],[4,73,82,-112,12],
 [12,74,84,-111,9],[20,74,86,-110,5],[29,73,87,-108,2],[48,72,85,-104,0],
 [67,69,81,-98,0],[84,64,71,-89,0],[99,56,57,-77,0],[112,39,38,-56,0],
 [119,20,20,-35,0],[122,1,-7,-10,0]
];
const bell=(u:number)=>Math.exp(-u*u);
export function portrait(k:Kit,her:boolean,name:string){
  const hi=k.high,face=k.batch(name+'.head',her?'faceRose':'faceInk');
  const hair=face,base=skin(her);
  const brown=her?0x442323:0x231921,light=her?0x76432c:0x613629,lip=her?0xba5044:0x903932;
  const factor=her?.924:1.025;
  function section(y:number){
    let i=1;
    while(i<skull.length-1&&skull[i][0]<y)i++;
    const l=skull[i-1],h=skull[i],u=(y-l[0])/(h[0]-l[0]);
    return [mix(l[1],h[1],u)*factor*(her&&y< -42?.94:1),mix(l[2],h[2],u),
      mix(l[3],h[3],u),mix(l[4],h[4],u)];
  }
  function plane(x:number,y:number){
    const [w,f,,nose]=section(y);
    const s=Math.abs(x),u=Math.min(1,s/w),a=bell((s-32)/18)*bell((y-6)/10);
    const cheek=bell((s-43)/16)*bell((y+16)/17),jaw=bell((s-52)/13)*bell((y+52)/19);
    const wing=bell((s-12)/5.9)*bell((y+33)/5.2),fold=bell((s-17+(.38*(y+37)))/3.2)*bell((y+53)/17);
    const brow=bell((s-29)/24)*bell((y-21)/6.8),bridge=bell(x/(her?9.8:11.4));
    const z=f*(1-.22*u*u-.78*u**7)+nose*bridge*(her?.72:1.02)+wing*10+cheek*(her?6.2:4.6)
      -a*6.4-jaw*(her?3.16:6.17)+brow*3.4-fold*(her?1.1:2.4);
    const hollow=bell((s-46)/15)*bell((y+39)/16);
    const tone=1-.52*a-.24*jaw-.193*fold+.059*brow+.078*cheek-.114*hollow-.23*wing-.24*bell((y+39)/3)*bell(x/16)
      -.22*bell((y+71)/4)*bell(x/19)-.19*bell((y+109)/7);
    return {z:z-hollow*(her?.56:2.2),tone};
  }
  const p=(x:number,y:number,dz=0):Point=>[x*.001,y*.001,(plane(x,y).z+dz)*.001];
  const n=hi?64:36;
  face.grid(n,skull.length-1,(u,v)=>{
    const y=skull[Math.round(v*(skull.length-1))][0];
    const [w,,back]=section(y),x=w*sin(tau*u),q=cos(tau*u),{z,tone}=plane(x,y);
    const blush=bell((y+22)/18)*bell((Math.abs(x)-37)/18)+.67*bell((y+30)/12)*bell(x/14);
    const c=k.colour.set(base).lerp(k.colour.clone().set(her?0xa34932:0xd16850),blush*.55);
    if(!her&&y< -53&&Math.abs(x)>19&&q>0)c.lerp(k.colour.clone().set(brown),.19);
    const hairline=14+43*q-3*sin(tau*u*4);
    if(y>hairline)c.set(tint(brown,.77));
    face.vertex([x*.001,y*.001,(q>=0?z:-q*back)*.001],c.getHex(),u,v,q<0?.63:tone);
  },true);
  for(const s of [-1,1]){
    // Recessed concha and a narrow helix, tucked under the temple.
    const earX=.069*factor;
    face.grid(hi?18:11,6,(u,v)=>{
      const angle=tau*u,ca=cos(angle),sa=sin(angle);
      const r=[.055,.31,.52,.66,.82,.92,1][Math.round(v*6)];
      const x=earX+[.002,.004,.008,.007,.011,.010,-.003][Math.round(v*6)];
      const y=-.017+.029*ca*r;
      const z=-.009+.015*sa*r*(1+.19*ca)-.004*ca;
      face.vertex([s*(x+.002*ca),y,z],base,u,v,(.55+.33*v)*(1-.32*(v<.3?1:0)));
    },true);
    face.egg(s*(earX+.003),-.018,.001,.005,.007,.005,tint(base,.72));
    face.egg(s*.0096,-.035,.094,.0055,.0023,.0035,0x613126,s*.2);
    face.grid(hi?14:9,hi?9:6,(u,v)=>{
      const dx=(u-.5)*36,dy=(v-.5)*23;
      const x=s*(her?30:31)+dx,y=5.7+dy+s*dx*(her?.079:.034);
      face.vertex(p(x,y,6.9*bell(dx/15)*bell(dy/9)-2.6*(1-sin(pi*u)*sin(pi*v))),base,
        dx+40,dy,.85-.18*bell(dy/7));
    });
    hair.grid(hi?14:8,3,(u,v)=>{
      const taper=.08+sin(pi*(.16+.84*u)),w=(her?2.24:3.25)*(2*v-1)*taper;
      const x=s*(12+38*u),y=18+(her?5.9:4.4)*sin(pi*u)-u*2.3+w+.43*s;
      hair.vertex(p(x,y,.51+1.22*sin(pi*v)),brown,u,v,.64+.41*v);
    });
    if(hi)for(const row of [-1,1])face.grid(14,2,(u,v)=>{
      const dx=(u-.5)*30,x=s*(her?30:31)+dx,arc=1-(dx/15)**2;
      const y=5.7+s*dx*(her?.079:.034)+row*(arc*(row===1?6.7:5.4)+v*1.07);
      face.vertex(p(x,y,6.9*bell(dx/15)*bell((y-5.7)/9)-.25),base,u,v,.64+.23*v);
    });
    if(her){
      face.egg(s*.069,-.044,-.006,.0048,.0067,.0048,0xf4c887);
      face.egg(s*.069,-.052,-.006,.003,.004,.003,0xffebc2);
    }else{
      for(let j=0;j<(hi?5:3);j++)hair.cord(t=>p(s*(1+(27+j)*t),-44-j*1.9-11*t*t,4.7),
        t=>.0038*(1-.86*t),j===2?light:brown,hi?9:6,4);
      hair.grid(hi?15:9,4,(t,v)=>{
        const wave=1.5*sin(t*5.2);
        const x=s*(63+wave+(v-.5)*8.8*(1-.89*t**3));
        const y=44-76*t+v*5;
        hair.vertex(p(x,y,.56+1.84*sin(pi*v)),brown,4+v,t,.93-.34*t);
      });
      if(hi)for(let f=0;f<6;f++)hair.grid(9,1,(t,v)=>{
        const x=s*(60+f*.79-.75*t+.24*v+sin(t*6));
        hair.vertex(p(x,14-46*t+f*.93,.95+sin(pi*t)),tint(brown,1+.11*f),v,t);
      });
    }
  }
  for(const s of [-1,1])face.grid(hi?16:10,3,(u,v)=>{
    const x=2*u-1,l=1.015-x*x;
    face.vertex(p(x*(her?21:24),-59+1.8*x*x+s*v*l*(s>0?4:5.3)+.65*sin(x*6),
      .47+l*(2.4+2.7*sin(pi*v))),s>0?tint(lip,.77):lip,u,v,v<.1?.39:1);
  });
  face.egg(0,-.068,-.019,.051,.055,.059,tint(base,.84));
  // Hair follows the crown in flattened, tapered groups. Secondary strands
  // depart from the contour and taper back into the mass near the hairline.
  const scalp=(a:number,u:number,h=0):Point=>{
    const end=1.79-.741*cos(a)+.044*sin(a*4)+.042*sin(a*3)+.081*cos(a*6);
    const t=.018+end*u;
    const lift=h+.0015*sin(a*13+u*6);
    return [(.083*factor+lift)*sin(t)*sin(a),.003+(.131+lift)*cos(t),
      -.011+(.117+lift)*sin(t)*cos(a)];
  };
  hair.grid(hi?42:22,10,(u,v)=>hair.vertex(scalp(u*tau,1-v),brown,2+u,v,
    .73+.064*cos(57*u+v)),true);
  hair.egg(0,.113,-.016,.046,.019,.069,brown);
  const locks=hi?32:17;
  for(let i=0;i<locks;i++){
    const a=i*tau/locks,bright=noise(i),s=a<pi?1:-1;
    const sweep=(t:number)=>a+(her?s*.52:-.62)*(1-t)+.104*sin(t*6+2*a)+.067*sin(a*4);
    const u=(t:number)=>.135+(.828+.076*bright)*t;
    hair.grid(hi?12:8,hi?4:3,(t,v)=>{
      const f=sin(t*pi),w=(.058+.066*bright)*(1.21-.98*t**4);
      const h=.0005+(.004+.003*bright)*sin(v*pi)*f+.0016*f;
      hair.vertex(scalp(sweep(t)+w*(2*v-1),u(t),h),i%5===1?tint(light,.65):brown,
        4+v,t,.66+.42*bright+.19*sin(pi*v));
    });
    if(hi)hair.grid(13,1,(t,v)=>{
      const f=sin(pi*t);
      hair.vertex(scalp(sweep(t)+.011*v+.036*sin(t*9+i),u(t)+.008,
        .00015+(.009+.002*bright)*f),i%3?brown:tint(light,.73),v,t);
    });
  }
  if(her){
    hair.egg(0,.0,-.128,.069,.064,.052,brown);
    for(let j=0;j<(hi?10:6);j++){
      const a=tau*j/(hi?10:6);
      hair.grid(hi?13:8,3,(t,v)=>{
        const q=a+1.43*t+.36*v,r=.064*(1-.84*t);
        hair.vertex([r*cos(q),r*sin(q),-.12-.056*sin(1.7*t)-.005*sin(v*pi)],
          j%3?brown:tint(light,.64),4+v,t);
      });
    }
    for(const s of [-1,1]){
      hair.grid(hi?14:9,4,(t,v)=>{
        const angle=t*2.21+.14*v;
        hair.vertex([s*.074*factor*sin(angle),.078-.087*t+.01*sin(7*t)+.009*v,
          .081*cos(angle)-.039*t],brown,4+v,t,.89+.27*sin(pi*v));
      });
      hair.rod([s*.037,.033,-.13],[s*.063,.078,-.109],.0022,0x985632);
      hair.egg(s*.063,.078,-.109,.004,.004,.004,0xba8750);
    }
  }else{
    // Side part: fan tapered tufts over the brow, returning into the temple.
    for(let j=0;j<(hi?9:5);j++)hair.grid(hi?14:8,3,(t,v)=>{
      const r=j/(hi?9:5),a=.51-1.40*t+.08*r;
      const u=.91-.24*r+.125*t-.132*sin(pi*t)+.06*(v-.5)*sin(pi*t);
      hair.vertex(scalp(a,u,.001+(.009+.003*sin(pi*v))*sin(pi*t)),
        j%4===0?tint(light,.66):brown,4+v,t,.74+.21*sin(pi*v));
    });
  }
  if(hi)for(const s of [-1,1]){
    // Wisps follow the parting, then curve in front of the ear.
    for(let j=0;j<7;j++){
      hair.grid(12,1,(t,v)=>{
        const d=.0021*j,step=(1-t)*.00085*v;
        const x=s*(.066*factor+.008*sin(pi*t)+step);
        const y=.063-.081*t+.002*j;
        const z=.032+.009*sin(2*pi*t+d*121)-.0031*j+step;
        hair.vertex([x,y,z],j%4===0?light:brown,v,t,.84);
      });
    }
  }
  return face.mount(k.root);
}
