import {SITE} from '../contracts';
import {Frame,Joinery,type Point} from './joinery';

// The raw post and the boarded return share a 420 mm long bearing below
// the chalked face. A stop and two opposed keys fill the last 66 mm.
const f=new Frame(SITE.chalk[0]),seat=.12;
const seam=(z:number)=>-.052+.116*z;
const stop=-.066;
const heel=-.129;

function timber(j:Joinery,z:number,end:number,left:number,right:number,
                a:number,b:number,h:number,tint:number) {
  const section=(y:number,d:number)=>[
    f.at(left+d,y,z+d),f.at(a+d,y,end-d),f.at(b-d,y,end-d),f.at(right-d,y,z+d)
  ];
  const base=section(seat,0),rim=section(h-.003,0),cap=section(h,.003);
  for(let k=0;k<4;k++){
    const l=(k+1)%4;
    j.face(base[k],base[l],rim[l],rim[k],tint,k%2?.71:.86);
    j.face(rim[k],rim[l],cap[l],cap[k],tint,k%2?1.04:1.21);
  }
  j.face(base[3],base[2],base[1],base[0],tint,.45);
  j.face(cap[0],cap[1],cap[2],cap[3],tint);
}

function nail(j:Joinery,ao:Joinery,z:number,phase:number,high:boolean) {
  const sides=high?8:6,x=(heel+stop)/2;
  // Slightly offset crown, with rubbed high spots on the hammered head.
  const rings:Point[][]=[];
  for(const [y,r] of [[.169,.0135],[.172,.013],[.176,.007]]){
    const ring:Point[]=[];
    for(let i=0;i<sides;i++){
      const u=phase+i*Math.PI*2/sides, radius=r*(1+.085*Math.sin(3*u));
      ring.push(f.at(x+Math.sin(u)*radius,y,z+Math.cos(u)*radius));
    }
    if(rings.length){
      const prev=rings.at(-1)!;
      for(let i=0;i<sides;i++){
        const k=(i+1)%sides;
        j.face(prev[i],prev[k],ring[k],ring[i],rings.length===1?0x332821:i%3?0x5b4938:0x907251);
      }
    }
    rings.push(ring);
  }
  const top=rings.at(-1)!;
  for(let i=0;i<sides/2-1;i++)j.face(top[i],top[i+1],top[sides-2-i],top[sides-1-i],0x4a3928);
  ao.contact(x,.169,z,.024,.029,.73,f,8);
}

export function postKeys(j:Joinery,ao:Joinery,high:boolean) {
  timber(j,-.055,.345,heel,stop,heel,stop,.169,0x855134);
  timber(j,.014,.393,stop,seam(.014),stop,seam(.393),.178,0xbb7f4b);
  timber(j,-.073,.331,seam(-.073),0,seam(.331),0,.185,0x9b6234);
  nail(j,ao,.013,.41,high);
  nail(j,ao,.288,1.52,high);
  // A cleft on the driven end, where the hammer caught the short fibres.
  const tip=(x:number,z:number)=>f.at(x,.1785,z);
  j.face(tip(-.043,.39),tip(-.041,.357),tip(-.038,.348),tip(-.04,.39),0x66371f);
  ao.contact(-.072,seat,.163,.124,.342,.78,f,16);
  ao.contact(-.043,seat,.37,.07,.076,.77,f,10);
}
