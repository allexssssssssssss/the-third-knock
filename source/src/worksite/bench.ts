import {Frame,Joinery,type Point} from './joinery';
import {lash} from './tackle';

const oak=0xbc783f,cut=0xe5b16d,walnut=0x65361f,iron=0x4f4a40;

/** The cheek has recently been split away. The sawn shoulder, stair of
 * chisel cuts, and narrow bright arris are actual surfaces of one timber. */
function shoulder(j:Joinery,f:Frame,high:boolean){
  const heel=-1.46,stop=1.194,toe=1.46,w=.1285,bottom=.802;
  const a=f.at(heel,bottom,-w),b=f.at(heel,bottom,w);
  const c=f.at(heel,1,w),d=f.at(heel,1,-w);
  const e=f.at(stop,1,w),h=f.at(stop,1,-w);
  j.face(a,b,c,d,0xb46e36);
  j.face(d,c,e,h,oak);
  j.face(a,f.at(toe,bottom,-w),f.at(toe,bottom,w),b,walnut);
  for(const s of [-1,1]){
    const z=w*s;
    const left=s>0?stop:heel,right=s>0?heel:stop;
    j.face(f.at(left,bottom,z),f.at(left,1,z),f.at(right,1,z),f.at(right,bottom,z),oak,s>0?1:.85);
  }
  // Split down the grain, with a couple of shorter adze bites at the end.
  const cuts=high?[[stop,.902],[1.241,.906],[1.274,.904],[1.283,.908],[1.357,.901],
    [1.382,.897],[1.393,.902],[1.43,.901],[toe,.896]]:
    [[stop,.902],[1.274,.906],[1.357,.901],[toe,.896]];
  j.face(h,e,f.at(stop,.902,w),f.at(stop,.902,-w),0x9d5d2e);
  for(let i=1;i<cuts.length;i++){
    const [x,y]=cuts[i-1],[u,v]=cuts[i];
    j.face(f.at(x,y,-w),f.at(x,y,w),f.at(u,v,w),f.at(u,v,-w),i%3===1?cut:0xde9e56);
    for(const s of [-1,1]){
      const z=w*s;
      const q=f.at(x,bottom,z),r=f.at(x,y,z),t=f.at(u,v,z),k=f.at(u,bottom,z);
      if(s<0)j.face(q,r,t,k,oak,.93);
      else j.face(k,t,r,q,oak,.93);
    }
  }
  j.face(f.at(toe,bottom,-w),f.at(toe,.896,-w),f.at(toe,.896,w),f.at(toe,bottom,w),cut,.86);
  // Gauge, saw kerf and a few fine checks. No floating front cap.
  for(const [x,width,tint] of [[1.153,.005,0xe2caa4],[1.185,.003,walnut]]){
    j.face(f.at(x,1.0006,-w),f.at(x,1.0006,w),f.at(x+width,1.0006,w),f.at(x+width,1.0006,-w),tint);
    j.face(f.at(x,.884,w+.0006),f.at(x+width,.89,w+.0006),f.at(x+width,1,w+.0006),f.at(x,1,w+.0006),tint);
  }
  for(const [x,y,length,width] of [[1.46,.866,-.214,.007],[1.46,.843,-.075,.004],
    [-1.46,.881,.306,.009],[-1.46,.927,.202,.005],[.288,.93,-.184,.003]]){
    const z=w+.0006;
    j.face(f.at(x,y,z),f.at(x+length*.39,y+.004,z),f.at(x+length,y+.005,z),
      f.at(x,y-width,z),walnut,.85);
  }
}

function mallet(j:Joinery,ao:Joinery,f:Frame,high:boolean){
  const [x,,z]=f.at(.318,0,-.004);
  const m=new Frame(x,z,.056,true);
  // A flat on the octagonal head carries the weight. The through handle
  // emerges from the face, with a darker wedge on the other side.
  const head:Point[][]=[];
  for(const [v,size] of [[-.107,.91],[-.096,1],[.096,1],[.107,.91]]){
    const ring:Point[]=[];
    const corners=[[-.045,-.061],[.045,-.061],[.063,-.044],[.063,.044],
      [.045,.061],[-.045,.061],[-.063,.044],[-.063,-.044]];
    for(const [u,y] of corners)ring.push(m.at(u*size,1.061+y*size,v));
    if(head.length){
      const prev=head.at(-1)!;
      for(let k=0;k<8;k++){
        const l=(k+1)%8;
        j.face(prev[k],prev[l],ring[l],ring[k],v===.096?cut:oak,k%2?1.04:.95);
      }
    }
    head.push(ring);
  }
  for(const r of [head[0].reverse(),head.at(-1)!]){
    for(let k=0;k<3;k++)j.face(r[k],r[k+1],r[6-k],r[7-k],0xb4763d);
  }
  j.block(-.068,1.061,0,.01,.05,.036,walnut,m);
  j.block(.216,1.061,0,.306,.05,.037,0x934a21,m);
  j.block(.393,1.061,0,.048,.058,.042,0x7d3e21,m);
  if(high)for(const u of [.081,.089,.341])j.block(u,1.061,0,.004,.053,.04,walnut,m);
  ao.contact(.318,1,0,.138,.122,.68,f);
  ao.contact(.503,1,-.051,.195,.051,.42,f);
}

export function benchWork(j:Joinery,ao:Joinery,f:Frame,high:boolean){
  shoulder(j,f,high);
  // Fit the blade against the wooden stock, with two flush heads.
  j.block(-.541,1.016,.103,.316,.032,.045,walnut,f);
  j.block(-.655,1.004,-.137,.043,.008,.435,iron,f);
  for(const x of [-.658,-.412])j.block(x,1.033,.103,.014,.002,.014,cut,f);
  ao.contact(-.54,1,.094,.189,.032,.58,f);
  ao.contact(-.652,1,-.019,.038,.102,.53,f);
  mallet(j,ao,f,high);
  lash(j,f,high);
}
