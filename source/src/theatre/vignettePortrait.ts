import {Sculpt, type Path, sin,cos,tau} from './vignetteSculpt';

export type Role='soloist'|'observer'|'companion'|'guest';
const bell=(x:number)=>Math.exp(-x*x);

/** From mental point to crown, in metres. Width, profile of the cheek,
 * occipital extent, height of the bridge above the plane of the cheek.
 * The light and dark planes are part of the face, including the nose. */
const planes=[
 [-.111,.009,.054,.042,0],[-.106,.025,.077,.025,0],[-.098,.037,.085,.006,0],
 [-.089,.045,.087,-.014,0],[-.079,.050,.084,-.033,0],[-.070,.054,.085,-.062,.001],
 [-.058,.058,.088,-.078,.002],[-.047,.061,.087,-.088,.004],
 [-.038,.064,.085,-.094,.006],[-.033,.065,.085,-.096,.016],
 [-.028,.067,.084,-.097,.023],[-.022,.068,.084,-.098,.026],
 [-.016,.069,.084,-.099,.022],[-.005,.070,.082,-.101,.017],
 [.006,.071,.080,-.102,.014],[.014,.071,.081,-.103,.012],
 [.023,.072,.084,-.102,.009],[.030,.071,.086,-.101,.006],
 [.041,.070,.086,-.098,.003],[.058,.068,.083,-.094,0],
 [.073,.065,.078,-.088,0],[.089,.059,.068,-.077,0],
 [.100,.048,.057,-.063,0],[.110,.029,.037,-.043,0],[.115,.004,.004,-.009,0]
];
export function portrait(s:Sculpt,role:Role){
 const man=role==='companion',solo=role==='soloist',guest=role==='guest';
 const skin=man?0xc69275:solo?0xc98265:guest?0xaa7054:0xe0ab89;
 const hair=man?0x38251e:solo?0x361c15:guest?0x241819:0x46251c;
 const auburn=man?0x574237:solo?0x583026:0x673327;
 const makeUp=man?0x774337:solo?0x8f1823:0x943e42;
 const hi=s.high&&!guest;
 const count=hi?48:32;
 const cheek=(x:number,y:number,f:number,nose:number,w:number)=>{
  const side=Math.abs(x),a=side/w;
  const socket=bell((side-.031)/.020)*bell((y-.009)/.010);
  const bone=bell((side-.040)/.018)*bell((y+.016)/.017);
  const hollow=bell((side-.049)/.017)*bell((y+.052)/.025);
  const wing=bell((side-.012)/.006)*bell((y+.029)/.006);
  const ridge=bell(x/(man?.012:.0105));
  const z=f*(1-.25*a*a-.75*Math.pow(a,6)) +nose*ridge*(man?1.18:1)
   +.007*wing+.005*bone-.006*socket-.004*hollow;
  const light=1-.47*socket-.31*hollow+.075*bone-.24*wing-.22*bell((y+.035)/.003)*bell(x/.017)
   -.22*bell((y+.074)/.005)*bell(x/.023)-.18*bell((y+.108)/.009);
  return {z,light}
 };
 function browToChin(x:number,y:number){
  let i=1;while(i<planes.length-1&&planes[i][0]<y)i++;
  const a=planes[i-1],b=planes[i],t=(y-a[0])/(b[0]-a[0]);
  const at=(i:number)=>a[i]+t*(b[i]-a[i]);
  return cheek(x,y,at(2),at(4),at(1)*(man&&y<-.03?1.09:1)).z
 }
 s.grid(count,planes.length-1,skin,(u,v)=>{
  const [y,w,f,back,nose]=planes[Math.round(v*(planes.length-1))];
  const a=tau*u,wide=w*(man&&y<-.03?1.09:1),x=sin(a)*wide;
  if(cos(a)<0)return [x,y,-cos(a)*back,.78];
  const p=cheek(x,y,f,nose,wide);
  return [x,y,p.z,p.light*(solo?.91+.11*x/w:1)]
 },true);

 s.oval([0,-.079,.026],[.039,.025,.032],skin,12,6);
 for(const side of [-1,1]){
  const k=side;
  // Recessed eye, raised upper lid and eyelashes. The white is warm and
  // partly in occlusion, so the profile still reads in the lamplit box.
  const eyeline=(u:number)=>.008+.0014*u+(k>0?.0006:0);
  const eyeSurface=(u:number,v:number)=>{
   const x=k*(.016+u*.031),y=eyeline(u)+(.008*v-.003)*sin(u*Math.PI);
   return [x,y,browToChin(x,y)+.0021+.003*sin(Math.PI*u)] as const
  };
  s.grid(8,3,0xb9a497,(u,v)=>[...eyeSurface(u,v)]);
  const cx=.030+(man?.002:0)*k,cy=.0095;
  const iz=browToChin(k*cx,cy)+.0051;
  s.oval([k*cx,cy,iz],[.005,.0047,.0024],0x261916,8,4);
  if(hi)s.oval([k*cx-.0015,cy+.001,iz+.0022],[.00095,.001,.0006],0xfff6dc,5,3);
  const lid:Path[]=[],crease:Path[]=[],brow:Path[]=[];
  for(let i=0;i<=8;i++){
   const t=i/8,h=sin(Math.PI*t);
   const [x,y,z]=eyeSurface(t,1);
   lid.push([x,y+.0006,z+.0004,.00065+.0015*h]);
   crease.push([x,y+.005,browToChin(x,y+.005)+.0005,.0004+.00065*h]);
   const bx=k*(.012+t*.043),by=.027+.005*h-.003*t+(man?-.003:0);
   brow.push([bx,by,browToChin(bx,by)+.0009,.0006+(man?.0039:.00275)*Math.pow(1-t,.55),.0017])
  }
  s.sweep(lid,0x321e1a,5);s.sweep(brow,hair,6);
  if(hi)s.sweep(crease,0x985445,4);
  s.oval([k*.0105,-.031,browToChin(k*.0105,-.031)+.0009],[.0041,.00165,.0022],0x60352e,7,4,k*.22);

  s.oval([k*.069,-.009,-.005],[.011,.027,.016],skin,10,6,-k*.22);
  s.oval([k*.077,-.007,-.004],[.004,.018,.011],0x985646,8,4,-k*.14);
  s.oval([k*.077,-.019,.001],[.004,.009,.005],skin,7,4);
  if(!man){
   s.oval([k*.078,-.030,.002],[.0055,.005,.0055],0xffda95,7,4);
   s.sweep([[k*.078,-.029,.002,.0018],[k*.079,-.051,.002,.0013]],0xb17d39,5);
   s.oval([k*.079,-.055,.002],[.0055,.010,.005],solo?0xcd2c26:0xffdfbf,7,5)
  }
 }
 const mouth=(u:number)=>{
  const t=2*u-1,h=1-t*t;
  const x=(man?.026:.023)*t,cy=-.057+.0025*t*t+.0006*t;
  return {x,h,cy,top:cy+(solo?.005:.0009)*h,bottom:cy-(solo?.009:.0009)*h}
 };
 s.grid(16,2,0x3d171a,(u,v)=>{
  const {x,h,top,bottom}=mouth(u),y=bottom+(top-bottom)*v;
  return [x,y,browToChin(x,y)+.0016+.002*h]
 });
 for(const side of [1,-1]){
  s.grid(16,4,makeUp,(u,v)=>{
   const {x,h,top,bottom}=mouth(u),t=2*u-1;
   const depth=side>0?.0045+.002*bell((Math.abs(t)-.33)/.19):.0052;
   const y=(side>0?top:bottom)+side*depth*h*v;
   return [x,y,browToChin(x,y)+.001+(.003+.002*sin(Math.PI*v))*h,side===1?.76:1.15]
  })
 }
 // Hairline rises at each temple, drops to the nape at the back.
 s.grid(hi?32:22,9,hair,(u,t)=>{
  const a=tau*u,front=cos(a),waves=sin(7*a+t*3);
  const h=-.003+.076*front+.008*sin(2*a+.24);
  const b=Math.asin(h/.129)*(1-t)+1.564*t,r=cos(b)*(1+.018*waves);
  return [sin(a)*.083*r,.004+.127*sin(b),-.009+front*.107*r,.91+.12*waves]
 },true);
 for(const side of [-1,1]){
  // Parted rolls with offset ridges swept back above the ear.
  for(let j=0;j<(hi?5:3);j++){
   const a=j*.0045,k=side;
   const r=j===0?.020:.009;
   s.sweep([
    [-.009,.094+a,.066-a,.003],[k*.031,.091+a,.067-a,r],
    [k*.059,.071+a,.048-a,r*1.08],[k*.071,.048+a,.020-a,r],
    [k*.074,.023+a,-.024-a,r*.75],[k*.059,.004+a,-.066-a,r*.81],
    [k*.026,.003+a,-.092,.005]
   ],j%2===0?hair:auburn,hi?7:5)
  }
  if(man){
   s.sweep([[side*.070,.046,.033,.015],[side*.071,.001,.023,.014],
    [side*.067,-.034,.028,.013],[side*.057,-.061,.031,.003]],hair);
   s.sweep([[side*.073,.035,.026,.006],[side*.079,-.003,.024,.004],
    [side*.073,-.033,.028,.001]],0x917663,5);
   s.sweep([[side*.001,-.045,.092,.004],[side*.015,-.049,.092,.009],
    [side*.028,-.055,.087,.006],[side*.039,-.056,.080,.0035],
    [side*.043,-.052,.074,.0008]],hair)
  }else{
   s.sweep([[side*.071,.049,.035,.014],[side*.072,.017,.031,.010],
    [side*.066,-.002,.038,.003],[side*.065,-.013,.032,.0006]],hair,6)
  }
 }
 if(!man){
  const y=solo?.033:.060;
  s.oval([0,y,-.106],[.064,.062,.058],hair,13,9);
  s.oval([.009,y-.070,-.104],[.058,.044,.052],hair,12,7);
  for(let j=0;j<(hi?11:7);j++){
   const a=j*tau/(hi?11:7);
   s.oval([.054*sin(a),y+.048*cos(a),-.113-.012*cos(2*a)],[.019,.027,.033],
    j%3===2?auburn:hair,7,5,-a+.40)
  }
  for(const k of [-1,1])for(let j=0;j<4;j++){
   const a=j*.43-.25;
   s.oval([k*(.072-.031*sin(a)),.080+.049*sin(a),-.022-.068*sin(a)],[.005,.005,.005],0xf4d6a5,6,4)
  }
  const accent=solo?0xbc1120:0xc68743;
  for(let j=0;j<6;j++){
   const a=tau*j/6;
   s.oval([-.064,.084+.015*sin(a),-.073+.016*cos(a)],[.012,.011,.013],accent,7,4,a)
  }
  s.oval([-.077,.084,-.073],[.009,.010,.010],0xf6d4a8,7,5)
 }
}
