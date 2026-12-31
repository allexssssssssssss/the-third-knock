import {Group,Vector3} from 'three';
import {Bench,axis,up,out,tau,brass,bronze,gilt,hemp,iron,oak,type P} from './workshop';
import {pitch,travel} from './cloth';

const deckY=4.25;
const cx=8.45,cy=deckY+1.092,cz=-1.80;
const radius=.369,lead=.059,start=-.436,dead=6;
const turns=travel/Math.hypot(tau*radius,lead);
const exitX=(t:number)=>cx+start+(dead+t)*lead;
const ropeZ=-2.72;

// True hollow bronze journal sleeve around the X axis so the rotating axle
// passes through a genuine open bore with positive radial clearance.
function sleeve(b:Bench,c:P,rIn:number,rOut:number,d:number,colour:number,n:number){
  const [x,y,z]=c,h=d*.5;
  const ring=(rx:number,r:number,shade=1)=>{
    const base=b.xyz.length/3;
    for(let i=0;i<n;i++){
      const a=tau*i/n;
      b.vertex(new Vector3(rx,y+r*Math.cos(a),z+r*Math.sin(a)),colour,shade+.1*Math.cos(a));
    }
    return base;
  };
  const lo=ring(x-h,rOut,1),ro=ring(x+h,rOut,.92);
  const li=ring(x-h,rIn,.68),ri=ring(x+h,rIn,.68);
  b.join(lo,ro,n);b.join(ri,li,n);
  // Annular end faces connecting inner and outer circumferences.
  for(let i=0;i<n;i++){
    const j=(i+1)%n;
    b.ids.push(lo+i,li+i,lo+j,lo+j,li+i,li+j);
    b.ids.push(ro+i,ro+j,ri+i,ro+j,ri+j,ri+i);
  }
}

// Raised timber fly landing over the stage-right fire post (clear of y<3.0
// over the pump/watch footprint, flush on the 1/24 raked deck and anchored
// into the masonry wall at x=11.00 with dowels, corbels and knee braces).
function landing(bed:Bench,high:boolean){
  const postXs=[9.52,10.82],girderZs=[-2.52,-1.08];
  const tieY=1.95,girdBot=3.95,girdTop=4.19;
  const wallTimber=0x684328,corbelWood=0x573627,postWood=0x7c4322,girdWood=0x743e1f;

  // 1. Four floor-bearing oak posts on raked iron base shoes + mid-height ties.
  for(const px of postXs){
    const w=px<10?.18:.16,shoeW=px<10?.26:.24;
    for(const pz of girderZs){
      const fy=-pz/24;
      bed.block([px,fy+.055,pz],shoeW,.11,.28,iron,0,true);
      if(high){
        for(const k of [-1,1]){
          bed.cylinder([px,fy+.12-k*.10/24,pz+k*.10],up,.022,.024,bronze,6);
        }
      }
      const shaftBot=fy+.08,shaftH=girdBot-shaftBot;
      bed.block([px,shaftBot+shaftH*.5,pz],w,shaftH,.18,postWood);
      bed.block([px,girdBot-.045,pz],.26,.09,.22,wallTimber);
      for(const k of [-1,1]){
        bed.block([px,girdBot+.01,pz+k*.101],.24,.26,.022,iron);
        if(high){
          bed.cylinder([px-.06,girdBot+.08,pz+k*.12],out,.016,.022,brass,6);
          bed.cylinder([px+.06,girdBot+.08,pz+k*.12],out,.016,.022,brass,6);
        }
      }
    }
  }
  for(const pz of girderZs){
    bed.block([10.17,tieY,pz],1.18,.14,.14,postWood);
  }
  bed.block([10.82,tieY,-1.80],.12,.14,1.32,wallTimber);

  // 2. Masonry wall ledger, corbels, and dowels (нагели) anchored into x=11.0.
  bed.block([10.915,4.07,-1.80],.17,.24,1.80,wallTimber);
  for(const pz of girderZs){
    bed.block([10.91,3.81,pz],.18,.28,.20,corbelWood);
    bed.block([10.91,2.86,pz],.18,.26,.18,corbelWood);
  }
  for(const [dy,dz] of [[4.07,-2.52],[4.07,-1.80],[4.07,-1.08],[2.86,-2.52],[2.86,-1.08],[1.95,-2.52],[1.95,-1.08]]){
    bed.cylinder([10.90,dy,dz],axis,.032,.20,corbelWood,6);
    bed.block([10.82,dy,dz],.024,.11,.11,iron);
  }

  // 3. Main oak girders, center spine joist, cross-headers & front guide-post tie.
  for(const pz of girderZs){
    bed.block([8.96,4.07,pz],4.00,.24,.16,girdWood);
    bed.block([8.96,3.940,pz],3.92,.022,.122,0x5d3219);
    if(high){
      for(const tx of [7.65,7.86,9.25,9.52,10.82]){
        const side=pz<-1.8?-1:1;
        bed.block([tx,4.07,pz+side*.086],.14,.16,.016,iron);
        bed.cylinder([tx-.04,4.07,pz+side*.098],out,.014,.018,brass,6);
        bed.cylinder([tx+.04,4.07,pz+side*.098],out,.014,.018,brass,6);
      }
    }
  }
  bed.block([8.92,4.10,-1.80],3.88,.18,.14,postWood);
  for(const hx of [7.04,7.648,9.252,9.52,10.82]){
    bed.block([hx,4.09,-1.80],.14,.20,1.32,0x6e3a1e);
  }
  // Tie downstage girder corner cleanly into existing right curtain guide post.
  bed.block([6.97,4.07,-.96],.16,.20,.28,wallTimber);
  bed.block([6.93,4.07,-.866],.18,.14,.20,iron);

  // 4. Six loaded diagonal timber knee braces (подкосы).
  const inAng=-Math.atan2(.90,1.60),wallAng=-Math.atan2(1.08,.82);
  for(const pz of girderZs){
    bed.block([8.66,3.51,pz],1.84,.14,.14,0x824724,inAng);
    bed.block([9.42,3.00,pz],.12,.22,.16,0x5d3219);
    bed.block([7.86,3.95,pz],.20,.06,.18,iron);
    bed.block([10.37,3.42,pz],1.36,.12,.13,0x824724,wallAng);
  }
  for(const s of [-1,1]){
    bed.sweep([[9.52,3.24,-1.80+s*.70],[9.52,4.045,-1.80+s*.14]],.068,postWood,4,axis,true);
  }

  // 5. Eighteen short warm oak deck planks (y_top === deckY === 4.250).
  const planks=18,x0=6.96,pitchX=(10.94-x0)/planks;
  const tones=[0x9d5c30,0x8d4e26,0xa96636,0x854723,0x9e5e31];
  for(let i=0;i<planks;i++){
    const xi=x0+(i+.5)*pitchX,col=tones[i%tones.length];
    if(high){
      bed.block([xi,4.228,-1.80],.207,.044,1.76,col);
      bed.block([xi,4.198,-1.80],.185,.018,1.72,0x733d1e);
      if(i%2===0){
        for(const side of [-1,1]){
          bed.block([xi,4.212,-1.80+side*.888],.024,.018,.014,iron);
        }
      }
    }else{
      bed.block([xi,4.220,-1.80],.207,.060,1.76,col);
    }
  }
  bed.block([8.95,4.205,-2.69],3.98,.08,.032,wallTimber);
  bed.block([8.95,4.205,-.91],3.98,.08,.032,wallTimber);
  bed.block([6.955,4.205,-1.80],.036,.08,1.78,wallTimber);

  // 6. Guardrails (clear of spinning wheel) & vertical oak ladder at x∈[10.02,10.54].
  for(const sx of [7.55,8.65,9.75,10.82]){
    bed.block([sx,deckY+.48,-.95],.082,.96,.082,postWood);
    bed.block([sx,deckY+.04,-.95],.11,.08,.11,iron);
  }
  bed.block([9.22,deckY+.95,-.95],3.44,.068,.086,0x9c5a2e);
  bed.block([9.22,deckY+.49,-.95],3.36,.048,.058,0x8a4d25);
  bed.block([9.22,deckY+.06,-.95],3.36,.12,.034,girdWood);

  for(const sx of [9.52,9.94,10.82]){
    bed.block([sx,deckY+.48,-2.64],.082,.96,.082,postWood);
    bed.block([sx,deckY+.04,-2.64],.11,.08,.11,iron);
  }
  bed.block([9.73,deckY+.95,-2.64],.46,.068,.086,0x9c5a2e);
  bed.block([9.73,deckY+.49,-2.64],.42,.048,.058,0x8a4d25);
  bed.block([9.73,deckY+.06,-2.64],.42,.12,.034,girdWood);
  bed.cylinder([10.90,deckY+.86,-2.64],axis,.028,.20,corbelWood,6);

  const ladZ=-2.72,ladXs=[10.02,10.54];
  for(const lx of ladXs){
    bed.block([lx,2.72/24+.045,ladZ],.092,.090,.13,iron,0,true);
    bed.block([lx,2.67,ladZ],.060,5.02,.082,postWood);
    bed.block([lx,5.16,-2.63],.052,.052,.18,0x9c5a2e);
    for(const by of [tieY,4.07]){
      bed.block([lx,by,-2.62],.06,.07,.24,iron);
    }
  }
  for(let r=0;r<14;r++){
    bed.block([10.28,.40+r*.29,ladZ],.58,.034,.044,0xa86435);
  }
  // Keep top of deck girders clean and unused-variable lint free.
  void girdTop;
}

export function drive(high:boolean){
  const root=new Group();root.name='grand_fly_gear';
  const bed=new Bench(high),rotor=new Bench(high),coil=new Bench(high);
  const n=high?32:20;
  landing(bed,high);
  // Two level oak sill plates bolted to the raised fly landing, with split
  // pillow-block bearing cheeks around true open bronze sleeves.
  for(const s of [-1,1]){
    const x=cx+s*.802;
    bed.block([x,deckY+.084,cz],.30,.168,1.52,oak);
    bed.block([x,4.7775,cz],.22,.719,.28,oak);
    bed.block([x,cy-.150,cz],.256,.110,.408,0x69351c);
    bed.block([x,cy+.132,cz],.252,.076,.401,0xb57237);
    sleeve(bed,[x,cy,cz],.092,.128,.264,bronze,high?16:12);
    for(const k of [-1,1]){
      bed.block([x,cy-.048,cz+k*.150],.256,.096,.108,0x69351c);
      bed.block([x,cy+.048,cz+k*.150],.252,.096,.105,0xb57237);
      bed.sweep([[x,deckY+.155,cz+k*.58],[x,cy-.265,cz+k*.11]],.082,0xad6734,4,axis,true);
      bed.block([x,cy+.005,cz+k*.178],.056,.34,.056,iron);
      bed.cylinder([x,cy+.190,cz+k*.178],up,.044,.042,brass,6);
      bed.block([x,deckY+.095,cz+k*.65],.32,.172,.083,iron);
      bed.cylinder([x,deckY+.196,cz+k*.65],up,.039,.03,bronze,6);
    }
  }
  bed.block([cx,deckY+.084,cz+.066],1.34,.145,.122,0x673a22);
  bed.block([0,14.057,-2.041],13.6,.322,.245,0x5b3021);
  bed.block([0,14.017,-1.299],13.72,.36,.195,0x562617);
  bed.block([0,10.87,-1.471],13.35,2.17,.062,0x480718);
  bed.block([0,10.085,-1.11],13.27,.07,.79,0x50141b);
  for(const x of [-5.8,-1.97,1.97,5.8])bed.block([x,13.02,-1.463],.054,2.37,.052,iron);
  // Continuous header hung from the first truss at z=-1.50.
  bed.block([0,14.31,-1.63],13.94,.285,1.07,oak);
  bed.block([.78,15.194,-2.46],15.68,.2,.344,0x684328);
  for(const x of [-6.93,6.93]){
    bed.block([x,7.69,-.866],.139,15.2,.16,oak);
    bed.block([x,.1+.866/24,-.866],.265,.2,.30,iron,0,true);
    bed.block([x,14.62,-1.75],.16,1.29,1.91,0x573627);
  }
  for(const x of [-6,-2,2,6,8.37]){
    bed.block([x,17.155,-1.5],.096,3.95,.096,iron);
    bed.block([x,15.23,-1.986],.13,.14,1.124,iron);
    if(x<7)bed.block([x,14.79,-1.5],.088,.79,.085,iron);
  }
  for(let i=-3;i<=3;i++){
    const x=i*pitch;
    bed.block([x+.105,14.891,-2.54],.096,.492,.36,iron);
    bed.cylinder([x+.105,14.82,ropeZ],out,.115,.097,bronze,12);
    bed.cylinder([x+.105,14.82,ropeZ],out,.04,.149,gilt,8);
  }
  // Common lift line over the right return sheave.
  bed.sweep([[-6.57,14.925,ropeZ],[8.19,14.925,ropeZ]],.028,hemp,6);
  bed.block([8.208,14.986,-2.481],.31,.31,.293,iron);
  bed.cylinder([8.202,14.733,ropeZ],out,.21,.128,bronze);
  bed.cylinder([8.202,14.733,ropeZ],out,.074,.212,brass,10);

  rotor.cylinder([0,0,0],axis,.086,2.56,iron);
  rotor.cylinder([0,0,0],axis,.328,1.12,0x5f301c,n);
  // Individual oak staves, collars and a six-spoke flywheel.
  for(let i=0;i<18;i++){
    const a=i*tau/18,y=.302*Math.cos(a),z=.302*Math.sin(a);
    const p:P[]=[[-.552,y,z],[.552,y,z]];
    rotor.sweep(p,.058,[0xab6031,0x8e4927,0xc38044,0x95582d][i%4],6,[0,Math.cos(a),Math.sin(a)],true);
  }
  for(const s of [-1,1]){
    rotor.cylinder([s*.572,0,0],axis,.462,.081,oak,n);
    rotor.hoop([s*.578,0,0],.46,.026,brass);
    rotor.cylinder([s*.63,0,0],axis,.167,.069,bronze);
    rotor.cylinder([s*1.201,0,0],axis,.118,.067,brass);
    for(let j=0;j<8;j++){
      const a=tau*j/8;
      rotor.cylinder([s*.618,.382*Math.cos(a),.382*Math.sin(a)],axis,.021,.028,gilt,6);
    }
  }
  const wx=-1.121;
  rotor.hoop([wx,0,0],.694,.057,oak,'yz',n);
  rotor.hoop([wx-.04,0,0],.701,.019,brass,'yz',n);
  for(let i=0;i<6;i++){
    const a=tau*i/6,y=Math.cos(a),z=Math.sin(a);
    const p=(r:number):P=>[wx,y*r,z*r];
    rotor.sweep([p(.115),p(.223),p(.45),p(.667),p(.781)],[.07,.059,.035,.051,.051],0xbc7736,high?8:5,axis,true);
    rotor.cylinder([wx-.037,.69*y,.69*z],axis,.04,.063,gilt,8);
    if(i===0)rotor.sweep([[wx,.737,0],[wx-.13,.737,0],[wx-.279,.737,0]],[.043,.059,.042],oak,10,out,true);
  }
  rotor.cylinder([wx,0,0],axis,.179,.156,bronze,n);
  rotor.hoop([wx-.076,0,0],.154,.018,gilt);
  rotor.cylinder([wx-.121,0,0],axis,.073,.091,gilt,6);
  const fixed=bed.mesh('grand_oak_trestles_and_head_blocks');
  const drum=rotor.mesh('grand_six_spoke_windlass',.22,.396);
  drum.position.set(cx,cy,cz);

  const steps=high?48:27,sides=high?7:5;
  const path:P[]=[];
  for(let i=0;i<=Math.ceil((dead+turns)*steps);i++){
    const t=i/steps,a=tau*t;
    path.push([start+t*lead,radius*Math.sin(a),-radius*Math.cos(a)]);
  }
  coil.sweep(path,.029,hemp,sides,axis);
  const wrap=coil.mesh('grand_winding_hemp',.04,.93);
  wrap.position.copy(drum.position);
  // A last short segment fills the fractional turn between the final
  // full sample and the instantaneous tangent point on the drum.
  const lines=new Bench(high);
  const parts:{from:number;to:number}[]=[];
  for(let j=0;j<8;j++){
    const from=lines.xyz.length/3;
    lines.sweep([[0,0,0],[0,.1,0],[0,1,0]],j?.018:.028,hemp,6,axis);
    parts.push({from,to:lines.xyz.length/3});
  }
  const travels=lines.mesh('grand_seven_travelling_lines');
  const attr=travels.geometry.getAttribute('position');
  root.add(fixed,drum,wrap,travels);
  function set(open:number,burn:number,hem:(line:number,coord:number)=>number){
    const t=turns*open,angle=t*tau;
    wrap.rotation.x=drum.rotation.x=-angle;
    const last=Math.floor((dead+t)*steps);
    wrap.geometry.setDrawRange(0,last*sides*6);
    const delta=tau*(last/steps-dead-t);
    const x=exitX(t);
    let line=0;
    for(const part of parts){
      const i=line-4,at=pitch*i;
      for(let j=part.from;j<part.to;j++){
        const k=j-part.from,ring=Math.floor(k/6),a=tau*k/6;
        const r=line?.018:.028;
        const dx=r*Math.cos(a),dz=-r*Math.sin(a);
        if(line===0){
          attr.setXYZ(j,(ring===2?8.402:ring===1?x:cx+start+last/steps*lead)+dx,
            ring===2?14.73:cy+(ring===0?radius*Math.sin(delta):0),
            (ring===2?ropeZ:cz-radius*(ring===0?Math.cos(delta):1))+dz);
        }else{
          const y=hem(line-1,1)+.102;
          attr.setXYZ(j,(ring===0?hem(line-1,0):at)+dx,ring===2?14.82:y+(ring===0?dz:.069),
            ring===0?hem(line-1,2)-.012:ropeZ+dz);
        }
      }
      line++;
    }
    attr.needsUpdate=true;
    travels.geometry.computeVertexNormals();travels.geometry.computeBoundingSphere();travels.geometry.computeBoundingBox();
    travels.visible=burn<.01;
  }
  return {root,set};
}
