import {carriage} from './carriage';
import {fitGarment} from './garment';
import * as T from 'three';
import {type Kit,type Batch,joint,shade,skin,tint,ease,brass,linen,leather,walnut,tau,pi,sin,cos} from './kit';
import {hand,wristN} from './hands';
import {portrait} from './portrait';
const indigo=0x435567,brick=0x902f20;
// The folds and their turned edges share the same surface. The upper
// shirt tucks under the wrap instead of showing through its opening.
function neckcloth(b:Batch,old:boolean){
  const cloth=old?0xd5bb91:brick;
  // One bias-cut strip. Tension runs diagonally from the knot up to
  // the opposite ear. The upper lip rolls back into the base of the neck.
  const folds=[
    [.449,.09,.094,.006,.50],[.451,.108,.119,.012,.65],
    [.454,.111,.131,.014,.88],[.458,.109,.135,.014,1.05],
    [.467,.104,.126,.014,.87],[.471,.102,.122,.014,.58],
    [.473,.105,.125,.014,.71],[.485,.108,.124,.014,1.07],
    [.498,.102,.117,.013,.99],[.506,.099,.109,.012,.84],
    [.513,.092,.097,.012,.83],[.519,.087,.092,.012,.92],
    [.525,.079,.083,.011,1.05],[.528,.071,.073,.009,1.01],
    [.528,.065,.067,.007,.71],[.522,.052,.046,.004,.39]
  ];
  b.grid(b.high?36:24,folds.length-1,(u,v)=>{
    const [y,w,d,z,tone]=folds[Math.round(v*(folds.length-1))];
    const a=tau*u,s=sin(a),c=cos(a),front=Math.max(0,c),side=old?1:-1;
    const pull=front**4*Math.exp(-(((s+.26)/.42)**2));
    const gather=sin(5*a+v*3.6)+.62*cos(8*a-v*3.1)+.26*sin(13*a-4*v);
    const drop=front*(.019-.014*v)+pull*(.013-.009*v);
    const slant=s*side*front*(old?.03:.022)*sin(pi*v)+.004*sin(2*a+.56*v);
    const rib=sin(pi*v)**2,rough=(.002+.0031*pull)*gather;
    const hem=.0015*gather+slant+.006*pull*sin(7.6*v)+.005*(1-front)*v;
    const tuck=(old?.0033:.0058)*rib*sin(8*v+1.9*s*side)-.003*pull*front;
    b.vertex([s*(w+rough+tuck),y-drop+hem,z+c*(d+rough+tuck)],
      cloth,u,v,tone*(.97+.066*gather-.16*front*v*v-.21*pull*(1-v)));
  },true);
  // A flattened knot with a tail that narrows back into the knot.
  b.loft([[.347,.005,.002,.166,-.036,.66],[.35,.022,.008,.169,-.04,.84],
    [.368,.023,.01,.17,-.052],[.392,.022,.012,.164,-.057],
    [.418,.017,.011,.161,-.05],[.446,.014,.011,.148,-.033,.59]],tint(cloth,.86),12,.083);
  b.loft([[.414,.011,.01,.143,-.039,.54],[.421,.023,.019,.147,-.037,.71],
    [.432,.03,.026,.148,-.034],[.447,.029,.025,.143,-.029,1.05],
    [.457,.026,.02,.136,-.024,.81],[.463,.014,.01,.127,-.023,.6]],cloth,14,.055);
}
function costume(k:Kit,id:string,old:boolean){
  const b=k.batch(id+'.coat'),shirt=old?indigo:linen;
  b.loft([[-.143,.115,.087,0,0,.47],[-.114,.161,.11],[-.041,.17,.122],
    [.034,.157,.121],[.10,.15,.117],[.123,.16,.12],[.141,.149,.118],[.161,.159,.126],
    [.176,.15,.113],[.215,.162,.122],[.311,.171,.135],[.389,.19,.134],
    [.444,.203,.118],[.477,.203,.101],[.497,.173,.080],[.504,.101,.064],[.514,.048,.045]],
    shirt,k.high?30:18,.038);
  // Recess the shirt front under the knot and both folds, with a
  // gradual return to the shoulder. Do not cut the sleeve attachment.
  for(let i=0;i<b.xyz.length;i+=3){
    const x=b.xyz[i],y=b.xyz[i+1],z=b.xyz[i+2];
    const tucked=(1-ease(Math.abs(x),.078,.149))*ease(y,.409,.445)*ease(z,0,.06);
    b.xyz[i+2]-=.021*tucked;
  }
  const neck=b.xyz.length/3;
  b.loft([[.466,.058,.049],[.529,.059,.061],[.583,.055,.051,.011],[.627,.062,.056,.028],[.655,.054,.052,.043]],
    old?0xa4775d:0xb88464,k.high?18:12);
  // Subtle contact darkening at the inside edge and under the jaw.
  for(let j=0;j<5;j++)for(let i=0;i<=(k.high?18:12);i++){
    const where=(neck+j*(k.high?19:13)+i)*3;
    for(let c=0;c<3;c++)b.rgb[where+c]*=[.64,.8,1,.68,.48][j];
  }
  neckcloth(b,old);
  if(!old){
    for(const s of [-1,1]){
      b.cord(t=>[s*(.093+.027*sin(pi*t)),.425+.093*sin(pi*t),.131-.228*t],
        .014,leather,13,6);
      b.egg(s*.092,.419,.139,.009,.009,.004,brass);
    }
    b.grid(k.high?23:13,11,(u,v)=>{
      const x=2*u-1;
      const z=.151-.043*x*x+.004*sin(14*x-3*v)+.006*sin(v*pi);
      b.vertex([x*(.156-.053*v),.06+.374*v-.016*sin(u*pi)*v,z],leather,u,v,
        .84+.1*cos(14*x-3*v)+.14*v);
    });
    for(const s of [-1,1])b.cord(t=>[s*(.151-.052*t),.061+.372*t,.115+.004*sin(s*14-3*t)+.006*sin(t*pi)],
      .0022,0xc48851,10,4);
    b.cord(t=>[(t-.5)*.201,.433-.016*sin(t*pi),.155-.043*(2*t-1)**2+.004*sin(28*t-17)],.003,walnut);
    b.box(.016,.231,.161,.141,.088,.008,tint(leather,.79),0,0,-.061);
    b.box(.016,.274,.166,.144,.009,.007,0xb17644,0,0,-.061);
    b.rod([.057,.266,.154],[.082,.357,.154],.0048,0xcb8950,.0048,6);
    b.rod([.082,.357,.154],[.085,.368,.154],.0048,0xe7c797,.001,6);
  }else{
    b.cord(t=>[.006*sin(7*t),.176+t*.258,.132+.011*sin(pi*t)],.008,tint(indigo,.74));
    for(let i=0;i<5;i++)b.egg(.003,.226+i*.043,.144,.007,.007,.005,0xaf9b73);
    for(const s of [-1,1])b.cord(t=>[s*(.131-.038*sin(pi*t)),.21+.248*t,.068+.042*sin(pi*t)],.002,tint(indigo,1.5));
  }
  const belt=old?0x843625:0x523020;
  b.loft([[.061,.168,.155],[.078,.174,.16],[.103,.17,.158],[.124,.165,.16],[.132,.16,.153]],
    belt,22,.018);
  if(!old){
    for(const s of [-1,1]){
      b.box(s*.032,.096,.162,.006,.053,.008,brass);b.box(0,.096+s*.024,.162,.068,.006,.009,brass);
    }
  }else{
    b.egg(.141,.103,.089,.038,.039,.031,belt,.51);
    for(const s of [-1,1])b.cord(t=>[.151+.037*t*s,.099-.217*t,.085+.056*t+.01*sin(9*t)],.017,belt,12,6);
  }
  if(k.high&&!old){
    for(const s of [-1,1])for(let j=0;j<15;j++){
      const v=.12+j*.018;
      b.rod([s*(.146-.117*(v-.06)),v,.124],[s*(.145-.117*(v-.06)),v+.009,.124],.00074,0xd0a26d,.00074,4);
    }
  }
  const chest=b.mount(k.root);
  // Apron skirt pivots separately under gravity.
  const a=k.batch(id+'.apron');
  a.grid(k.high?30:16,11,(u,v)=>{
    const x=u*2-1,h=.4+(old?.037:.012);
    const z=.168+.068*(1-v)-.087*x*x+.011*sin(x*15-v*2)*(1.22-v);
    a.vertex([(.205-.049*v)*x,-h*(1-v)+.012*x+.009*cos(8*x)*(1-v),z],
      old?0xb2a183:leather,u,v,.65+.24*v+.16*cos(15*x-2*v)*(1.1-v));
  });
  a.cord(t=>[(t-.5)*.406,-.392-(old?.037:.012)+.012*(2*t-1)+.009*cos(8*(2*t-1)),
    .238-.087*(2*t-1)**2+.013*sin((2*t-1)*15)],.0035,old?0x908069:0x64351b,23,4);
  const apron=a.mount(k.root);
  return {chest,apron,neck};
}

// A rolled edge follows the actual faces of the sleeve, including the
// changing radius of each fold. No detached circular piping over the cuff.
function hem(b:Batch,n:number,at:number,row:number,from:number,to:number,c:number){
  b.grid(n,1,(u,v)=>{
    const i=3*(at+row*(n+1)+Math.round(u*n)),j=i+3*(n+1);
    const f=from+(to-from)*v;
    const x=b.xyz[i]+(b.xyz[j]-b.xyz[i])*f;
    const y=b.xyz[i+1]+(b.xyz[j+1]-b.xyz[i+1])*f;
    const z=b.xyz[i+2]+(b.xyz[j+2]-b.xyz[i+2])*f;
    b.vertex([1.006*x,y,1.006*z],c,u,v,.83+.28*v);
  },true);
}
function sleeve(k:Kit,id:string,old:boolean,l:number){
  const b=k.batch(id),c=old?indigo:linen,n=k.high?20:12;
  b.loft([[-.071,.011,.012],[-.055,.053,.055],[-.028,.079,.079],[.014,.088,.084],
    [.042,.082,.083],[.077,.075,.071],[.097,.081,.076],[.11,.075,.064],
    [.146,.073,.075],[.192,.067,.069],[.222,.071,.066],[.243,.061,.064],[.251,.068,.069],
    [.265,.063,.063],[l-.031,.059,.06],[l,.055,.054],[l+.033,.043,.042],[l+.049,.013,.01]],
    c,n,.058);
  // Bunched linen at the elbow, a shallow gathering at the shoulder.
  for(let i=0;i<b.xyz.length/3;i++){
    const row=Math.floor(i/(n+1)),a=tau*(i%(n+1))/n;
    const phase=old?.72:0;
    if(row>2&&row<14){
      const d=.005*sin(a+phase)+.004*sin(2*a+phase+row*.36);
      b.xyz[3*i+1]+=d;
      const fold=.94+.059*cos(3*a+row*.43);
      b.rgb[i*3]*=fold;b.rgb[i*3+1]*=fold;b.rgb[i*3+2]*=fold;
    }
  }
  return b.mount(k.root);
}
function forearm(k:Kit,id:string,old:boolean,l:number){
  const b=k.batch(id,'skin'),c=skin(old);
  // The last two loops are driven in forearm space by the corresponding palm.
  const n=wristN(k.high);
  b.loft([[-.024,.041,.041],[0,.049,.047],[.044,.052,.051],[.083,.052,.049],
    [.112,.049,.047],[.157,.043,.041],[l-.081,.036,.034],[l-.051,.032,.029],
    [l-.033,.031,.026],[l-.015,.03,.024],[l,.029,.023]],c,n);
  // Subcutaneous ridge over the outer wrist. Finish before the two
  // animated loops that mate to the hand.
  const s=id.includes('.R.')?-1:1;
  for(let i=5*(n+1);i<9*(n+1);i++){
    const row=Math.floor(i/(n+1)),a=tau*(i%(n+1))/n;
    const ridge=Math.max(0,s*sin(a))**6;
    const relief=.0017*ridge*(row-5)/3;
    b.xyz[3*i]+=s*relief;
    b.xyz[3*i+2]+=.00085*cos(a)*sin(4*a+.73*row);
    const light=.953+.071*ridge+.042*cos(a);
    b.rgb[i*3]*=light;b.rgb[i*3+1]*=light;b.rgb[i*3+2]*=light;
  }
  const cloth=old?indigo:linen,cn=k.high?20:12,at=b.xyz.length/3;
  b.loft([[-.022,.056,.054],[.001,.062,.061],[.021,.055,.055],[.035,.065,.064],[.057,.068,.069],
    [.063,.065,.066],[.078,.068,.066],[.095,.061,.061],[.098,.053,.049,0,0,.59],[.098,.044,.042,0,0,.51],[.083,.04,.037,0,0,.51]],
    tint(cloth,.92),cn,.044);
  for(let i=at;i<b.xyz.length/3;i++){
    const a=tau*((i-at)%(cn+1))/cn,row=Math.floor((i-at)/(cn+1));
    b.xyz[i*3+1]+=.006*sin(a*s+.43)+.003*sin(3*a+.28*row);
    const shade=.91+.122*cos(a)+.105*sin(6*a-.41*row);
    b.rgb[i*3]*=shade;b.rgb[i*3+1]*=shade;b.rgb[i*3+2]*=shade;
  }
  hem(b,cn,at,4,.19,.67,tint(cloth,.73));
  hem(b,cn,at,6,.68,.799,tint(cloth,.64));
  const m=b.mount(k.root);
  m.userData.cuffStart=11*(n+1);m.userData.seam=10*(n+1);
  return m;
}
// Wrist edge shares the positions and normals of the hand, including during roll.
function skinJoin(m:T.Mesh,palm:T.Mesh,n:number){
  const p=m.geometry.attributes.position as T.BufferAttribute;
  const a=m.geometry.attributes.normal as T.BufferAttribute;
  const b=palm.geometry.attributes.position,h=palm.geometry.attributes.normal;
  const tone=m.geometry.attributes.color,skinTone=palm.geometry.attributes.color;
  const axis=new T.Vector3(),cross=axis.clone(),local=axis.clone(),bend=axis.clone();
  const point=axis.clone(),normal=axis.clone(),basis=new T.Matrix4(),q=new T.Quaternion();
  const at=m.userData.seam as number;
  // Continue the colour field through the exact position/normal seam.
  for(let i=0;i<=n;i++){
    const j=at+i;
    point.fromBufferAttribute(skinTone,i);
    tone.setXYZ(j,point.x,point.y,point.z);
    point.lerp(cross.fromBufferAttribute(tone,j-2*(n+1)),.47);
    tone.setXYZ(j-n-1,point.x,point.y,point.z);
  }
  p.setUsage(T.DynamicDrawUsage);a.setUsage(T.DynamicDrawUsage);
  return ()=>{
    axis.set(0,1,0).applyQuaternion(m.quaternion);
    cross.set(-1,0,0).applyQuaternion(palm.quaternion);
    bend.crossVectors(cross,axis).normalize();cross.crossVectors(axis,bend);
    m.quaternion.setFromRotationMatrix(basis.makeBasis(cross,axis,bend));
    q.copy(m.quaternion).invert();
    local.subVectors(palm.position,m.position).applyQuaternion(q);q.multiply(palm.quaternion);
    for(let i=0;i<=n;i++){
      const j=at+i,l=j-2*(n+1);
      point.fromBufferAttribute(b,i).applyQuaternion(q).add(local);
      normal.fromBufferAttribute(h,i).applyQuaternion(q);
      p.setXYZ(j,point.x,point.y,point.z);a.setXYZ(j,normal.x,normal.y,normal.z);
      point.lerp(cross.fromBufferAttribute(p,l),.47);
      normal.lerp(cross.fromBufferAttribute(a,l),.5).normalize();
      p.setXYZ(j-n-1,point.x,point.y,point.z);a.setXYZ(j-n-1,normal.x,normal.y,normal.z);
    }
    p.needsUpdate=a.needsUpdate=true;
  };
}
function leg(k:Kit,id:string,old:boolean,l:number,top:boolean){
  const b=k.batch(id),c=old?0x544033:0x394148;
  const section=top?[[-.078,.028,.043],[-.045,.081,.081],[.042,.092,.097],[.138,.095,.091],
    [.258,.082,.081],[l-.064,.073,.07],[l-.03,.079,.074],[l,.065,.068],[l+.044,.048,.041],
    [l+.055,.009,.015]]:[[-.029,.062,.065],[.018,.069,.069],[.045,.066,.068],[.081,.078,.073],
    [.095,.069,.071],[.166,.07,.074],[.241,.062,.059],[.265,.068,.06],[.28,.064,.057],
    [l-.071,.052,.051],[l-.039,.061,.058],[l,.047,.041]];
  b.loft(section,c,k.high?18:12,.045);
  if(!top)b.loft([[l-.101,.061,.06],[l-.027,.058,.056],[l,.061,.061]],0x30231e,14,.036);
  return b.mount(k.root);
}
function boot(b:Batch,x:number,z:number){
  const c=0x38251e;
  b.loft([[0,.053,.14,z+.045,x,.32],[.012,.058,.148,z+.045,x,.53],[.022,.058,.147,z+.045,x],
    [.034,.056,.144,z+.046,x],[.051,.054,.137,z+.045,x],[.062,.052,.117,z+.037,x],
    [.076,.049,.087,z+.021,x],[.109,.048,.065,z,x],[.146,.054,.059,z,x],[.165,.055,.06,z,x]],
    c,b.high?24:14);
  b.box(x,.009,z-.043,.096,.018,.081,0x251917);
  b.cord(t=>[x+.057*sin(t*tau),.024,z+.045+.145*cos(t*tau)],.0026,0x8b6341,b.high?24:16,4);
  for(let j=0;j<3;j++)b.rod([x-.025,.094-j*.008,z+.052+j*.015],[x+.025,.091-j*.008,z+.065+j*.015],.003,walnut,.003,5);
}
const Y=new T.Vector3(0,1,0);
function chain(first:T.Mesh,second:T.Mesh,l:number,r:number,pole:T.Vector3){
  const d=new T.Vector3(),v=d.clone(),q=d.clone(),u=d.clone();
  function span(m:T.Mesh,a:T.Vector3,b:T.Vector3){
    m.position.copy(a);m.quaternion.setFromUnitVectors(Y,u.subVectors(b,a).normalize());
  }
  return (start:T.Vector3,end:T.Vector3)=>{
    const dist=d.subVectors(end,start).length();d.normalize();
    const along=(dist*dist+l*l-r*r)/(2*dist);
    v.copy(pole).addScaledVector(d,-pole.dot(d)).normalize();
    q.copy(start).addScaledVector(d,along).addScaledVector(v,Math.sqrt(Math.max(0,l*l-along*along)));
    span(first,start,q);span(second,q,end);
  };
}
export function figure(k:Kit,old:boolean,shadow:Batch){
  const name=old?'gauge':'planeMan';
  const {chest,apron,neck}=costume(k,name,old);
  const {head,blink}=portrait(k,old,name);
  const shoes=k.batch(name+'.boots','cloth');
  const buildSide=(s:number)=>{
    const id=name+(s<0?'.R':'.L');
    const armL=old?.303:.325,armR=old?.263:.286,legL=old?.413:.448,legR=old?.395:.425;
    const upper=sleeve(k,id+'.sleeve',old,armL),fore=forearm(k,id+'.forearm',old,armR);
    const thigh=leg(k,id+'.thigh',old,legL,true),shin=leg(k,id+'.shin',old,legR,false);
    const {palm,cuff,pitch,press}=hand(k,id+'.hand',s,old);
    joint(upper,id+'.elbow',0,armL);joint(fore,id+'.radiusEnd',0,armR);
    joint(thigh,id+'.knee',0,legL);joint(shin,id+'.heel',0,legR);
    const pole=new T.Vector3(),delta=pole.clone();
    const arm=chain(upper,fore,armL,armR,pole);
    const fuse=skinJoin(fore,palm,wristN(k.high));
    const reach=armR+Math.hypot(cuff.position.z,cuff.position.y-.016);
    const legs=chain(thigh,shin,legL,legR,new T.Vector3(s*.19,0,1));
    const foot=new T.Vector3((old?.624:-.64)+s*(old?.189:.231),.098,
      (old?-.557:-.589)+s*(old?-.025:.091));
    boot(shoes,foot.x,foot.z);
    shade(shadow,foot.x,.0022,foot.z+.045,.131,.254,.89);
    shade(shadow,foot.x,.0021,foot.z+.04,.196,.39,.43);
    const shoulder=new T.Vector3(),hip=shoulder.clone(),wrist=hip.clone();
    const inv=new T.Quaternion();
    return {id,foot,palm,pose(tool?:T.Quaternion,load=0,phase=0){
      press(load*(.52+.48*(s<0?phase:1-phase)));
      shoulder.set(.182*s,.459,.003).applyQuaternion(chest.quaternion).add(chest.position);
      // Solve on the cone of forearm directions through the grip. Keep the
      // outward elbow solution and retain a little natural flex at the wrist.
      delta.subVectors(palm.position,shoulder);
      if(tool)delta.applyQuaternion(inv.copy(tool).invert());
      delta.y+=.016;
      const projection=(delta.lengthSq()+reach*reach-armL*armL)/(2*reach);
      const ratio=(projection+sin(pitch)*delta.y)/(cos(pitch)*Math.hypot(delta.x,delta.z));
      const neutral=Math.atan2(delta.x,delta.z)-s*Math.acos(Math.max(-1,Math.min(1,ratio)));
      const rest=old?(s<0?-.12:.24):(s<0?.24:-.48);
      const flex=.815+.042*load;
      // Keep the supporting elbow outside the coat when the master
      // is upright. The palm stays planted as he leans across the rail.
      const out=old&&s>0?.19*(1-ease(neutral,.24,.59)):0;
      palm.rotation.set(0,flex*neutral+(1-flex)*rest-out,0);
      if(tool)palm.quaternion.premultiply(tool);
      pole.set(0,sin(pitch),-cos(pitch)).applyQuaternion(palm.quaternion);
      wrist.copy(cuff.position).applyQuaternion(palm.quaternion).add(palm.position);
      arm(shoulder,wrist);fuse();
      hip.set(.093*s,0,0).applyQuaternion(apron.quaternion).add(chest.position);
      legs(hip,foot);
    }};
  };
  const sides=[buildSide(-1),buildSide(1)];
  const boots=shoes.mount(k.root);
  const drape=fitGarment(chest,apron,old);
  for(const {id,foot} of sides){
    joint(boots,id+'.ankle',...foot.toArray());joint(boots,id+'.sole',foot.x,0,foot.z-.04);
  }
  const look=carriage(chest,head,old,neck,k.high?18:12);
  return {chest,head,blink,look,sides,pose(tool?:T.Quaternion,load=0,phase=0){
    apron.position.set(0,.089,0).applyQuaternion(chest.quaternion).add(chest.position);
    apron.rotation.set(.037,chest.rotation.y*.51,0,'YXZ');
    head.position.set(0,.677,.057).applyQuaternion(chest.quaternion).add(chest.position);
    for(const side of sides)side.pose(tool,load,phase);
    drape();
  }};
}
