import {type Kit,type Batch,type Point,skin,tint,linen,brass,cos,sin,pi,tau} from './kit';
export const sea=0x267478,jet=0x26304a,blouse=0xb99c75;
const braid=0xc7914a,hem=0x163749;
function shoe(b:Batch,x:number,z:number,her:boolean){
  const c=her?0x512823:0x341f21;
  const f=her?.85:1;
  b.loft([[0,.052*f,.139*f,z+.042,x,.34],[.011,.056*f,.147*f,z+.042,x],
    [.022,.056*f,.147*f,z+.042,x],[.028,.053*f,.142*f,z+.042,x],
    [.053,.053*f,.136*f,z+.038,x],[.068,.049*f,.101*f,z+.027,x],
    [.088,.047*f,.068*f,z,x],[.136,.049*f,.055*f,z,x],[.155,.039*f,.045*f,z,x]],
    c,b.high?20:12);
  b.box(x,.011,z-.043,.085*f,.022,.078,c);
  b.cord(t=>[x+.056*f*sin(t*tau),.021,z+.042+.147*f*cos(t*tau)],.0025,0x985835,b.high?20:12,4);
  for(let j=0;j<3;j++)b.rod([x-.021,.082-j*.006,z+.063+j*.009],[x+.021,.078-j*.006,z+.066+j*.009],.0027,0x957151,.0026,4);
}
export function lower(k:Kit,her:boolean,id:string){
  const b=k.batch(id+'.base'),n=k.high?18:12;
  const ranges=[];
  for(const s of [-1,1]){
    const x=s*(her?.108:.139),z=s*(her?.098:-.093);
    const first=b.xyz.length/3;shoe(b,x,z,her);ranges.push([first,b.xyz.length/3]);
    if(!her){
      const rows=[[.103,.059,.072],[.116,.07,.072],[.166,.059,.071],[.183,.066,.071],
        [.209,.058,.065],[.296,.069,.073],[.402,.071,.077],[.46,.066,.074],
        [.487,.075,.082],[.511,.067,.078],[.533,.073,.083],[.659,.081,.092],
        [.785,.094,.101],[.877,.087,.104],[.97,.078,.084],[1.016,.053,.064]];
      b.loft(rows.map(([y,w,d])=>[y,w,d,z*(1-y)+.036*sin(pi*y)*Math.min(1,Math.max(0,(y-.16)/.24)),x*(1-y*.39)-s*.026*Math.max(0,(y-.75)/.266)+.019*y]),
        0x35303b,n,.038);

    }
  }
  if(her){
    // Bias-cut bell, fullness gathered towards the train. The hem clears
    // the stage; both boot soles remain on the inclined local XZ plane.
    const panel=(u:number,v:number,r=0):Point=>{
      const a=tau*u,l=1-v;
      const fold=(.53*sin(17*a+1.7*v)+.28*sin(26*a-2*v)+.28*cos(9*a+v))*(.017+.049*l);
      const wave=1+fold+.023*sin(4*a+2*v);
      return [(.124+.214*l**1.42+r)*sin(a)*wave-.019*v,
        .072+.934*v+.013*l*cos(a*5)+.014*l*sin(2*a),
        (.113+.236*l**1.31+r)*cos(a)*wave-.086*l+.02*v];
    };
    const N=k.high?88:48;
    b.grid(N,14,(u,v)=>b.vertex(panel(u,v),v<.08?hem:sea,u,v,
      (.64+.3*v)*(.91+.13*cos(17*tau*u+1.7*v))*(v>.95?.62:1)),true);
    for(const y of [0,.032,.074,.094,.69]){
      b.grid(N,1,(u,v)=>b.vertex(panel(u,y+v*(y===0?.014:.006),.002),
        y===.074||y===.032?braid:hem,u,v),true);
    }
    b.loft([[.63,.12,.094,-.084],[.76,.142,.118,-.114],[.85,.159,.119,-.129],
      [.89,.141,.122,-.118],[.959,.132,.091,-.073],[.981,.094,.067,-.061],[.998,.058,.032,-.04]],0x205d64,22,.084);
  }
  const mesh=b.mount(k.root);mesh.userData.shoes=ranges;
  return mesh;
}
export function tailor(k:Kit,her:boolean,id:string){
  const b=k.batch(id+'.bodice'),w=her?.89:1,c=her?sea:jet;
  const rows=[[-.102,.189,.155],[-.086,.185,.151],[-.021,.175,.148],[.046,.147,.118],
    [.091,.144,.108],[.116,.149,.113],[.134,.141,.106],[.211,.15,.12],
    [.281,.17,.127],[.342,.185,.145],[.395,.192,.132],[.448,.207,.115],
    [.465,.201,.106],[.498,.168,.085],[.515,.103,.07],[.519,.058,.055]];
  const shell=(u:number,v:number,extra=0):Point=>{
    const j=Math.min(rows.length-2,Math.floor(v)),f=v-j;
    const [y,a,d]=rows[j],next=rows[j+1],ang=u*tau;
    const crease=1+(.012+.018*sin(pi*v/15))*sin(ang*9+v*.83)+.009*cos(ang*14-2*v);
    return [(w*(a+(next[1]-a)*f)+extra)*sin(ang)*crease,
      y+(next[0]-y)*f-.038*Math.max(0,cos(ang))**8*Math.max(0,1-v/2),
      (d+(next[2]-d)*f+extra)*cos(ang)*crease];
  };
  b.grid(k.high?40:24,15,(u,v)=>b.vertex(shell(u,Math.round(v*15)),c,u,v,
    (.82+.18*v)*(.91+.093*sin(9*u*tau+v*12))*(v>.81?.84:1)),true);
  for(const v of [0,1,4,5,13])b.grid(k.high?40:24,1,(u,t)=>
    b.vertex(shell(u,v+t*.27,.0038),v===0||v===5?braid:hem,u,t),true);
  b.loft([[.44,.056,.06],[.512,.056,.055],[.596,.05,.052,.013],[.63,.055,.055,.031]],
    skin(her),16);
  b.loft([[.468,.104,.104],[.511,.082,.079],[.534,.073,.069],[.547,.067,.066],
    [.549,.069,.069],[.555,.066,.065],[.555,.053,.054]],
    linen,k.high?24:14,.018);
  for(const s of [-1,1]){
    b.grid(k.high?14:9,3,(u,v)=>{
      const a=s*(.038+u*1.95),r=.068+.024*v;
      const dip=(1-u)**3;
      b.vertex([r*sin(a),.542-v*(.033+.028*dip)+.004*sin(pi*u),r*cos(a)+.012+.012*v],
        v>.9?tint(linen,.753):linen,u,v,.91+.08*sin(4*pi*u+v));
    });
    b.cord(t=>shell(s*(.062+.031*sin(t*pi)),1+11*t,.0015),
      .0026,her?hem:0x46516a,14,4);
    b.cord(t=>shell(.5+s*.085,2+10*t,.0018),.002,her?hem:0x171e32,13,4);
    b.grid(14,3,(t,v)=>{
      const u=s*t*(.109+(her?.009:.04)*v);
      const y=(her?10.6:7.3)+t*(her?2.94:6.18)-.83*v*sin(pi*t);
      b.vertex(shell(u,y,.012+.007*sin(v*pi)),her?linen:0x525879,t,v);
    });
    if(her)b.cord(t=>shell(s*.108*t,10.4+2.94*t,.012),.006,blouse,12,5);
    else b.cord(t=>shell(s*.107*t,7.3+6.18*t,.011),.003,0xaca27c,12,4);
  }
  if(!her){
    b.grid(10,7,(t,v)=>b.vertex(shell((t-.5)*v*.217,7.35+5.95*v,.009),linen,t,v));
    b.cord(t=>shell(-.174*t,6.7-1.72*sin(pi*t),.007),.0028,brass,19,5);
    for(const s of [-1,1]){
      b.grid(k.high?10:6,5,(u,v)=>{
        const w=2*v-1;
        b.vertex([s*(.006+.048*u),.47+w*(.009+.013*u)+u*s*.005,
          .137-.017*u+.006*sin(2*pi*v+u)+.005*sin(pi*u)],0x632636,u,v,
          .64+.39*sin(pi*v)+.19*cos(2*pi*v+u));
      });
    }
  }
  b.egg(0,.465,.136,.013,.014,.011,her?brass:0x46182a);
  if(her)b.egg(0,.466,.14,.009,.012,.004,0x22616a);
  for(let j=0;j<(her?8:6);j++){
    const v=1.38+j*1.08;
    b.egg(...shell(0,v,.004),.007,.007,.004,brass);
  }
  return b.mount(k.root);
}

