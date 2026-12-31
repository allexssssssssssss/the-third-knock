import {music} from './music';
import {type Kit,type Batch,type Point,pi,tau,sin,cos,gold,shade,honey,stone,green,smooth} from './kit';

// Invented plaster studies. Lasalle reports busts, without identifying
// either of these sitters, their pedestals or their position in this room.
const plaster=0xf1e5ce, hair=0xe5d4ba, groove=0xb4987e;
const hill=(t:number,s:number)=>Math.exp(-((t/s)**2));
const cut=(x:number,y:number,s:number,t:number)=>hill(x,s)*hill(y,t);
const section=(rings:number[][],h:number)=>{
  let i=0;
  while(i<rings.length-2&&rings[i+1][0]<h)i++;
  const a=rings[i],b=rings[i+1];
  const f=Math.max(0,Math.min(1,(h-a[0])/(b[0]-a[0])));
  return a.map((v,k)=>v+(b[k]-v)*f);
};

function socle(k:Kit,x:number,z:number){
  const b=k.detail;
  b.box(x,.098,z,.75,.196,.72,shade);
  b.box(x,.70,z,.561,1.02,.542,green);
  b.frame(x,.726,z+.277,.428,.79,.019,.016,gold);
  b.box(x,1.246,z,.736,.119,.672,stone);
  b.box(x,.204,z,.639,.042,.617,0x534839);
  b.box(x,.244,z,.60,.042,.571,0x796747);
  b.box(x,1.161,z,.627,.057,.584,0x544732);
  for(const h of [.221,1.181,1.302])k.metal.box(x,h,z,h===1.302?.747:.655,.011,h===1.302?.676:.617,gold);
  for(const s of [-1,1]){
    b.frame(x+s*.172,.721,z+.281,.032,.652,.007,.008,0x776044);
    k.metal.cord(t=>[x+s*(.02+.084*sin(pi*t)),.56+t*.279,z+.286],.0053,gold,10,4);
    for(let i=0;i<7;i++){
      const t=.09+i*.126;
      k.metal.rod([x+s*(.02+.084*sin(pi*t)),.56+t*.279,z+.286],
        [x+s*(.06+.083*sin(pi*t)),.61+t*.265,z+.286],.0098,honey,.0008,5);
    }
  }
  const profile=[[1.305,.191],[1.336,.194],[1.343,.175],[1.353,.164],
    [1.36,.165],[1.367,.147],[1.414,.116],[1.427,.127],[1.441,.153],[1.462,.16]];
  b.grid(k.high?32:16,profile.length-1,(u,v)=>{
    const i=Math.round(v*(profile.length-1)),[y,r]=profile[i];
    b.vertex([x+sin(u*tau)*r,y,z+cos(u*tau)*r],i===4?gold:i===8?stone:0x665346);
  });
}

// The fold follows the slope of the clavicle. One continuous surface from
// the sawn base to the nape avoids the old stack of tubular necklaces.
function shoulders(p:Batch,x:number,z:number){
  const high=p.k.high;
  const rings=[
    [1.427,.139,.115,-.012],[1.468,.203,.138,-.012],[1.539,.287,.143,-.014],
    [1.603,.311,.138,-.018],[1.632,.294,.134,-.018],[1.676,.221,.109,-.021],
    [1.715,.12,.091,-.022],[1.763,.084,.078,-.021],[1.839,.077,.079,-.013],
    [1.916,.08,.083,-.009]
  ];
  p.grid(high?42:24,rings.length-1,(u,v)=>{
    const [y,w,d,m]=rings[Math.round(v*(rings.length-1))],a=tau*u;
    const tendon=hill(Math.abs(sin(a))-.56,.16)*hill(y-1.76,.09)*.009;
    p.vertex([x+w*sin(a),y+.017*sin(a)*hill(y-1.64,.073),z+m+(d+tendon)*cos(a)],
      plaster,0,0,.74+.22*v-.14*hill(y-1.826,.027));
  });
  const drape=(u:number,v:number):Point=>{
    const a=(u-.5)*tau;
    const slack=(1+cos(a))*.5;
    const lift=-.037*sin(a);
    const spread=(.177-.042*sin(a)**2)*v;
    const h=1.532+lift+.028*sin(a)**2+spread-.105*slack*cos(a);
    const [,w,d,m]=section(rings,h);
    const t=v*3.09+.13*sin(a*3+v*3)+.037*sin(5*a);
    const fold=(.026+.018*cos(t*tau))*sin(.29+v*2.52);
    return [x+(w+.011+fold*.54)*sin(a),h,z+m+(d+.019+fold)*cos(a)];
  };
  p.grid(31,15,(u,v)=>{
    const shade=cos(tau*(v*3.09+.13*sin((u-.5)*tau*3+v*3)+.037*sin((u-.5)*tau*5)));
    p.vertex(drape(u,v),plaster,0,0,.845+.131*shade);
  });
  p.grid(high?50:31,3,(u,v)=>{
    const [a,h,d]=drape(u,1);
    p.vertex([x+(a-x)*(1-.29*v),h+.006*sin(pi*v)-.014*v,z+(d-z)*(1-.35*v)],
      plaster,0,0,1-.36*v);
  });
  for(const edge of [0,.993])p.cord(t=>drape(t,edge),edge?.008:.005,plaster,high?42:26,5);
  const [u,y,v]=drape(.372,.893);
  p.egg(u,y,v,.036,.041,.024,groove);
  p.egg(u,y,v+.011,.03,.034,.023,plaster);
  for(let j=0;j<7;j++){
    const a=j*tau/7;
    p.rod([u,y,v+.035],[u+sin(a)*.024,y+cos(a)*.029,v+.028],.0042,plaster,.0021,4);
  }
}

export function bust(k:Kit,x:number){
  const z=-1.99,high=k.high;
  socle(k,x,z);
  const p=k.batch('study_'+x,'plaster','Invented anonymous sculpted likeness. Lasalle p. 278 attests busts only.');
  const o=k.pivot(p);
  k.steps.push(s=>{o.visible=s.collapse<.74});
  if(x<0){
    music(o.geometry,x,z,plaster);
    return;
  }
  shoulders(p,x,z);
  const yaw=.43,tilt=-.085,pitch=-.044;
  const at=(u:number,y:number,w:number):Point=>{
    const q=y-1.965,v=q*cos(tilt)+u*sin(tilt),r=u*cos(tilt)-q*sin(tilt);
    const d=w*cos(pitch)+v*sin(pitch);
    return [x+r*cos(yaw)+d*sin(yaw),1.965+v*cos(pitch)-w*sin(pitch),z+d*cos(yaw)-r*sin(yaw)];
  };

  // The frontal profile is narrower than the occiput near the chin.
  // The cheekbone, glabella and wings of the nose are part of the mesh.
  const profile=[
    [1.81,.004,.072,.065],[1.819,.042,.11,.036],[1.835,.061,.126,.007],
    [1.852,.077,.129,-.031],[1.868,.088,.126,-.062],[1.892,.098,.131,-.087],
    [1.928,.111,.127,-.121],[1.958,.121,.122,-.142],[1.99,.119,.126,-.15],
    [2.014,.119,.134,-.156],[2.041,.121,.132,-.16],[2.081,.115,.12,-.15],
    [2.108,.097,.105,-.138],[2.139,.074,.07,-.097],[2.159,.038,.031,-.061],
    [2.168,.001,-.011,-.014],
  ];
  const cheek=(u:number,y:number)=>{
    const q=Math.abs(u);
    const orbit=cut(q-.05,y-1.984,.034,.018);
    const brow=cut(q-.045,y-2.008+.095*q,.043,.011);
    const bridge=hill(u,.014+.006*smooth((y-1.936)/.072))*
      (.013+.035*smooth((2.001-y)/.063))*smooth((y-1.914)/.023)*smooth((2.02-y)/.033);
    const tip=.017*cut(u,y-1.933,.019,.011);
    const wing=.022*cut(q-.019,y-1.925,.011,.008);
    const cheekbone=.012*cut(q-.068,y-1.953,.039,.022);
    const chin=.006*cut(u,y-1.845,.035,.016);
    const philtrum=.0038*cut(q-.007,y-1.907,.006,.013);
    const lip=.005*cut(u,y-1.889,.032,.016);
    return {d:bridge+tip+wing+cheekbone+chin+philtrum+lip+.009*brow-.015*orbit,
      light:1-.28*orbit-.24*cut(q-.012,y-1.917,.021,.005)-.11*cut(q,y-1.87,.032,.006)};
  };
  const face=(u:number,y:number)=>{
    const [,w,f,b]=section(profile,y);
    const e=Math.sqrt(Math.max(0,1-(u/w)**2));
    return b+(f-b)*(.5+.5*e)+cheek(u,y).d;
  };
  p.grid(high?56:42,high?49:38,(u,v)=>{
    // Concentrate samples across the nasolabial triangle.
    const t=2*u-1,a=pi*t*(.408+.592*Math.abs(t)**1.8);
    const y=v<=.69?1.81+v*.2/.69:2.01+(v-.69)*.158/.31;
    const [,w,f,b]=section(profile,y),q=w*sin(a),o=(1+cos(a))*.5;
    const relief=cheek(q,y),front=smooth(cos(a)*3);
    p.vertex(at(q,y,b+(f-b)*o+relief.d*front),plaster,0,0,
      (.76+.24*o)*(1-(1-relief.light)*front)-.24*hill(y-1.81,.022));
  });

  for(const s of [-1,1]){
    // Almond-shaped carved eyes. Incisions run along the upper lid and
    // within the concha, instead of separate eyeballs glued to a profile.
    const aperture=(t:number,v:number,lip=0,depth=0):Point=>{
      const span=sin(pi*t),u=.05*s+.027*(t*2-1);
      const y=1.984+(t-.5)*s*.0028+span*((v-.46)*.015)+lip;
      const h=.009*span*(1-.36*(2*v-1)**2);
      return at(u,y,face(u,y)+h+.0007+depth);
    };
    p.grid(high?16:10,5,(u,v)=>p.vertex(aperture(u,v),plaster,0,0,.87-.19*v));
    p.grid(high?14:9,3,(u,v)=>{
      // Incised iris in the same material as the eye.
      const a=u*tau,off=v*.121*sin(a),h=v*.39*cos(a);
      p.vertex(aperture(.466+off,.54+h,0,.00081),plaster,0,0,v<.34?.53:v<.79?.78:.67);
    });
    for(const f of [0,1]){
      p.cord(t=>aperture(t,f,f?.0015:-.0014),f?.0026:.0021,plaster,high?14:9,5);
      p.cord(t=>aperture(t,f,f?-.0014:-.0036),.0008,groove,high?12:8,4);
    }
    p.cord(t=>{
      const u=.047*s+.034*(2*t-1),y=1.991+.0079*sin(t*pi);
      return at(u,y,face(u,y)+.001);
    },.0011,groove,high?14:9,4);
    p.cord(t=>{
      const u=s*(.009+t*.013),y=1.921+.002*sin(t*pi);
      return at(u,y,face(u,y)+.0014);
    },.00195,groove,8,5);
    const ear=(u:number,v:number):Point=>{
      const a=tau*u,l=.021*(.91+.13*sin(a))*v;
      return at(s*(.117+.016*sin(v*pi*.81)),1.965+l*sin(a)*1.82,-.029+s*l*cos(a)*.87-l*sin(a)*.33);
    };
    p.grid(high?20:13,5,(u,v)=>p.vertex(ear(u,v),plaster,0,0,.52+.42*v));
    p.cord(t=>ear(t,.85),.005,plaster,high?19:12,5);
  }
  const lips=(t:number,v:number,upper:boolean)=>{
    const u=(t-.5)*.066,span=sin(t*pi);
    const seam=1.889+.0018*cos(2*pi*t)+.0013*hill(u,.007);
    const rise=upper?(.008+.003*hill(Math.abs(u)-.009,.005))*v:-.009*v;
    const y=seam+rise*span,d=.0008+(.006+.006*sin(pi*v))*span;
    return at(u,y,face(u,y)+d*(1-.56*v));
  };
  for(const upper of [true,false]){
    p.grid(high?20:13,5,(u,v)=>p.vertex(lips(upper?u:1-u,v,upper),plaster,0,0,
      (upper?.84:.98)-.18*(1-v)));
  }
  p.cord(t=>lips(t,0,true),.00155,groove,high?18:12,4);

  // Swept locks are elliptical sections over a shaped scalp. The ridges
  // continue into the back of the head, so the profile reads from both aisles.
  const cap=(a:number,v:number,raised=0):Point=>{
    const base=-.13+.46*cos(a)+.052*cos(2*a)+.06*sin(3*a);
    const angle=base+v*(pi*.5-base);
    const t=a+.14*sin(5*v+cos(a));
    const relief=cos(19*t+2*sin(7*t))+cos(33*t)*.38;
    const r=(.143+.004*relief*smooth((v+.08)/.21)+raised)*cos(angle);
    return at(r*sin(a),1.992+(.204+raised)*sin(angle),-.019+1.217*r*cos(a));
  };
  // Turn the hairline into the brow without a separate underside seam.
  // The first rows share normals with the crown at the roll.
  p.grid(high?44:40,high?18:12,(u,v)=>{
    const a=tau*(u-.5),turn=Math.max(0,1-6*v);
    const t=turn>0?-.106*turn:(6*v-1)/5;
    p.vertex(cap(a,t,-.044*turn**2),hair,0,0,.95+.059*cos(19*a+2*sin(8*t)));
  });
  for(const s of [-1,1]){
    const count=4;
    for(let i=0;i<count;i++){
      p.grid(high?24:13,high?6:4,(u,v)=>{
        const t=s<0?1-u:u;
        const f=(i+v)/count;
        const a=.07+s*(t*2.671+.06*f+.078*sin(t*6.41+.94*f));
        const wave=.137*sin(t*tau+.31*s+.63*f)-.063*sin(t*10.3+.67*f);
        const h=-.009+.605*f+.176*t+(1-.67*f)*wave*smooth(t*7);
        const relief=(.004+.016*sin(v*pi))*(1-.44*f)*smooth(t*9)*smooth((1-t)*9);
        p.vertex(cap(a,h,relief),hair,0,0,.86+.115*sin(v*pi)+.04*cos(a*14+f*23));
      });
    }
    const curl=(t:number):Point=>{
      const a=1.14+.44*t+.167*sin(t*5.3);
      return at(s*(.119+.011*sin(t*7.3))*sin(a),2.045-.117*t,
        -.009+.114*cos(a)+.028*sin(t*4.1));
    };
    p.cord(curl,.013,hair,high?18:11,6);
    p.cord(t=>at(s*(.108+.014*sin(t*4.6)),2.056-.116*t,
      .062-.035*t+.019*sin(5.63*t)),.011,hair,high?16:10,5);
  }
}
