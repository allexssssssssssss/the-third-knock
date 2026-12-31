import * as T from 'three';
import {type Kit,type Point,skin,tint,brass,noise,ease,joint,cos,sin,pi} from './kit';

const half=.159,cover=.014;
export function folio(k:Kit){
  const b=k.batch('oxblood','folio');
  // Divide the case and paper block above the grip. Only the free end
  // can flex. The lower cover and the pinched edges stay rigid in hand space.
  for(const upper of [false,true]){
    b.box(0,upper?.1295:-.0455,0,.312,upper?.091:.259,.020,0xe3bb80);
    for(const s of [-1,1])b.box(0,upper?.132:-.048,s*.012,2*half,upper?.096:.264,.004,
      s>0?0x76252b:0x581722);
  }
  for(const s of [-1,1]){
    for(const d of [-1,1]){
      b.box(0,.169*d,s*.01425,.292,.0014,.0005,0xc99660);
      b.box(.146*d,-.04275,s*.01425,.0013,.2535,.0005,0xc99660);
      b.box(.146*d,.12675,s*.01425,.0013,.0855,.0005,0xc99660);
      b.box(.147*d,.174,s*.0146,.024,.012,.001,brass);
      b.box(.147*d,-.174,s*.0146,.024,.012,.001,brass);
    }
    for(let i=0;i<(k.high?32:12);i++){
      b.box(.269*(noise(i+19)-.5),(.171+.008*noise(i+41))*(i%2?1:-1),s*.0144,
        .002+.015*noise(i+2),.001,.0007,0xb07250,0,0,.28*sin(i));
    }
  }
  for(const upper of [false,true]){
    b.box(-.156,upper?.13175:-.04775,0,.006,upper?.0955:.2635,.026,0x64242a);
    for(let j=-2;j<=2;j++)b.box(.156,upper?.128:-.044,.0036*j,.001,upper?.088:.256,
      .0008,0x9f7043);
  }
  const pages=b.xyz.length/3;
  for(let i=0;i<4;i++)b.box(.001*i,.1765+i*.0007,.0054-i*.0036,.304-.003*i,.006,
    .001, i%2?0xf9dfaa:0xe6bf84);
  const mesh=b.mount(k.root);
  for(const s of [-1,1])joint(mesh,'edge'+s,half*s,-.066,0);
  const pos=mesh.geometry.attributes.position as T.BufferAttribute,base=pos.clone();
  pos.setUsage(T.DynamicDrawUsage);
  mesh.userData.pages=pages;
  function follow(t:number){
    const first=ease(t,2.38,2.83)-ease(t,2.83,3.32);
    const stop=ease(t,3.28,3.53)-ease(t,3.53,3.92);
    for(let i=0;i<pos.count;i++){
      const x=base.getX(i),y=base.getY(i),z=base.getZ(i);
      if(y<=.0841)continue;
      const weight=(y-.084)/.096;
      const bow=(.0041*first-.0034*stop)*weight*(.73+x*1.6);
      const leaf=i<pages?0:(1+((i-pages)>>4)*.11)*(.0038*first-.0013*stop);
      pos.setXYZ(i,x,y+leaf,z+bow);
    }
    pos.needsUpdate=true;
  }
  return {mesh,follow};
}
export function palm(k:Kit,id:string,s:number,her:boolean){
  const b=k.batch(id+'.hand'),c=skin(her),hi=k.high,raised=s>0;
  const ranges:number[][]=[];
  const wrist:Point=her?[0,0,0]:[s*.057,-.053,-.072];
  if(her){
    b.loft([[-.028,.023,.017],[0,.028,.018],[.012,.027,.017],[.038,.034,.018],
      [.063,.04,.015],[.084,.038,.012],[.091,.033,.009],[.095,.02,.006]],c,hi?16:10);
    b.egg(-.021*s,.041,.004,.017,.028,.013,tint(c,.94),s*.34);
  }else{
    // Section through the hand outside the page block, from cuff to knuckles.
    b.grid(hi?16:10,9,(u,v)=>{
      const t=Math.min(1,v*9/7);
      const x=.057-.036*t*t,y=-.053+.052*t,z=-.072+.085*t+.026*(v-t);
      const cap=1-.95*Math.max(0,v*4.5-3.5);
      const a=u*pi*2,w=(.026+.014*sin(pi*t*.77))*cap,d=(.017+.0047*sin(pi*t))*cap;
      b.vertex([s*(x+d*cos(a)),y+w*sin(a),z-.014*sin(a)*cap],c,u,v,.91+.09*cos(a));
    },true);
    b.egg(.037*s,-.008,-.019,.017,.031,.024,c,-s*.22);
  }
  function digit(nodes:Point[],r:number,thumb=false){
    const path=new T.CatmullRomCurve3(nodes.map(a=>new T.Vector3(...a)));
    const from=b.xyz.length/3;
    b.cord(t=>path.getPoint(t).toArray(),u=>r*(1-u*.18+.052*cos(u*pi*4))*
      (u>.87?Math.sqrt(1-((u-.87)/.131)**2):1),c,hi?13:9,hi?8:6);
    const a=path.getPoint(.825),forward=path.getTangent(.825);
    const out=new T.Vector3(0,0,thumb?-1:1);
    out.addScaledVector(forward,-out.dot(forward)).normalize();
    const side=new T.Vector3().crossVectors(out,forward);
    b.push(k.ball,a.addScaledVector(out,r*.754).toArray(),[r*.5,r*.076,r*.635],0xe9a787,
      new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(side,out,forward)));
    if(!her){
      for(let j=from*3;j<b.xyz.length;j+=3){
        const x=b.xyz[j]*s;
        if(x<.006){
          const z=(thumb?-1:1)*b.xyz[j+2];
          // Slightly proud of the leather, including the raised gold fillet.
          b.xyz[j+2]=(thumb?-1:1)*Math.max(cover+.00061,z);
        }
      }
    }
    ranges.push([from,b.xyz.length/3]);
  }
  for(let j=0;j<4;j++){
    const x=s*(j-1.5)*.019,h=[.075,.084,.077,.059][j],r=[.0096,.0099,.0092,.0081][j];
    const y=(1.5-j)*.020;
    const bend=raised?.014+j*.002:.026+j*.006;
    digit(her?[[x,.072,0],[x,.091,.001],[x*1.12,.087+h*.43,.004],
      [x*(raised?1.39:1.1),.085+h*.76,bend*.49],[x*(raised?1.58:1.03),.086+h,bend]]:
      [[s*.035,y-.009,-.018-y*.41],[s*.027,y,.009],[s*.012,y+.003,.025],
        [-s*.009,y+.005,.022],[-s*(h-.031),y+.002,.0195]],r);
  }
  digit(her?[[-s*.012,.021,0],[-s*.033,.045,.003],[-s*.051,.058,.014],
    [-s*(raised?.069:.051),.079,.023]]:
    [[s*.041,-.014,-.047],[s*.022,.014,-.036],[s*.002,.027,-.027],[-s*.041,.038,-.021]],.012,true);
  const mesh=b.mount(k.root);mesh.userData.digits=ranges;
  return {mesh,wrist:new T.Vector3(...wrist)};
}
