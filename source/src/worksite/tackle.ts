import {Frame,Joinery,type Point} from './joinery';

// An unloaded single block laid on its cheek. Local +x runs towards the eye.
// Keep the two ends and the flaked line above the chalk cord in projection.
const tackle=new Frame(5.155,-1.77,-.205,true);
const tau=2*Math.PI;
const wheelSteps=(high:boolean)=>high?16:10;
const hemp=0xc89b61, ash=0xae6939, heart=0x814324, wear=0xd39b5d;
const black=0x443932, steel=0x74675a, edge=0xb09774;

function cap(j:Joinery,ring:Point[],tint:number){
  for(let i=0;i<ring.length/2-1;i++){
    const k=ring.length-1-i;
    j.face(ring[i],ring[i+1],ring[k-1],ring[k],tint);
  }
}

/** A level cross-section stays tight to the boards even where a slack line
 * turns upwards to enter the shell. Span is the arclength of the centre. */
function sweep(j:Joinery,frame:Frame,path:Point[],radius:number,n:number,color:number,
               yarn:boolean,open=false) {
  let length=0,prev:Point[]=[];
  for(let i=0;i<path.length;i++){
    const [x,y,z]=path[i],a=path[Math.max(i-1,0)],b=path[Math.min(i+1,path.length-1)];
    // At both tangent points on the wheel's diameter the straight
    // section fixes the direction, irrespective of the arc tessellation.
    const tangent=frame===tackle&&yarn&&Math.abs(x)<1e-8;
    const dx=b[0]-a[0],dz=tangent?0:b[2]-a[2],scale=radius/Math.hypot(dx,dz);
    const next:Point[]=[];
    for(let k=0;k<n;k++){
      const theta=tau*k/n,r=scale*Math.sin(theta);
      next.push(frame.at(x-dz*r,y-radius*Math.cos(theta),z+dx*r));
    }
    if(i){
      const distance=length+Math.hypot(x-a[0],y-a[1],z-a[2]);
      for(let k=0;k<n;k++){
        const l=(k+1)%n;
        const shade=.79-.23*Math.cos(tau*(k+.5)/n);
        if(yarn)j.cord(prev[k],next[k],next[l],prev[l],color,shade,length,distance,k,n);
        else j.face(prev[k],next[k],next[l],prev[l],color,shade);
      }
      length=distance;
    }
    if(!open&&(i===0||i===path.length-1))cap(j,next,color);
    prev=next;
  }
}

/** A machined pin, sheave or collar, made from successive (height,radius)
 * pairs. This axis is normal to the face of the block. */
function turned(j:Joinery,n:number,x:number,profile:number[],colours:number[]){
  let prev:Point[]=[];
  for(let i=0;i<profile.length;i+=2){
    const h=profile[i],r=profile[i+1],ring:Point[]=[];
    for(let k=0;k<n;k++){
      const a=tau*k/n;
      ring.push(tackle.at(x+r*Math.sin(a),h,r*Math.cos(a)));
    }
    if(i)for(let k=0;k<n;k++){
      const l=(k+1)%n;
      j.face(prev[k],prev[l],ring[l],ring[k],colours[i/2-1]);
    }
    if(i===profile.length-2)cap(j,ring,colours.at(-1)!);
    prev=ring;
  }
}

function shell(j:Joinery,high:boolean) {
  // Stations follow the oval sheave at the heel, then taper towards a solid
  // head. Chamfers leave the lower cheek with a broad, perfectly flat seat.
  const cuts=high?[[-.12,.028],[-.107,.074],[-.066,.103],[-.012,.113],[.041,.109],
    [.097,.087],[.143,.061],[.169,.037]]:
    [[-.12,.041],[-.065,.103],[.013,.113],[.106,.084],[.169,.037]];
  for(const bottom of [0,.083]){
    for(let i=1;i<cuts.length;i++){
      const ring=([x,z]:number[],s:number)=>[
        tackle.at(x*.94,bottom,z*.92*s),tackle.at(x,bottom+.005,z*s),
        tackle.at(x,bottom+.028,z*s),tackle.at(x*.94,bottom+.035,z*.92*s)
      ];
      const a=ring(cuts[i-1],-1),b=ring(cuts[i],-1),c=ring(cuts[i],1),d=ring(cuts[i-1],1);
      j.face(a[0],b[0],c[0],d[0],heart,.8);
      j.face(a[3],d[3],c[3],b[3],i%3===1?0xa76535:ash,bottom?1:.65);
      for(let k=0;k<3;k++){
        const tint=[heart,ash,wear][k];
        j.face(a[k],a[k+1],b[k+1],b[k],tint,.85);
        j.face(d[k],c[k],c[k+1],d[k+1],tint);
        if(i===1)j.face(a[k],d[k],d[k+1],a[k+1],tint,.9);
        if(i===cuts.length-1)j.face(b[k],b[k+1],c[k+1],c[k],tint,.78);
      }
    }
  }
  // Faces are 48 mm apart. The 30 mm line rides on the waist of a 130 mm
  // sheave. Leave the mouth open, with daylight on both sides of the rope.
  turned(j,2*wheelSteps(high),0,[.035,.076,.043,.076,.051,.065,.067,.065,.075,.076,.083,.076],
    [heart,wear,heart,wear,heart]);
  j.block(.135,.059,0,.06,.048,.072,heart,tackle);
  // Forged eye and top strap. Its short straight tails meet the head.
  const eye:Point[]=[[.165,.059,-.024],[.188,.059,-.037]];
  const steps=high?16:9;
  for(let k=0;k<=steps;k++){
    const t=Math.PI*k/steps;
    eye.push([.218+.047*Math.sin(t),.059,-.047*Math.cos(t)]);
  }
  eye.push([.188,.059,.037],[.165,.059,.024]);
  sweep(j,tackle,eye,.012,high?8:6,steel,false,true);
  j.block(.052,.122,0,.205,.008,.043,black,tackle);
  j.block(.052,.127,-.019,.203,.002,.004,steel,tackle);
  turned(j,high?12:8,0,[.126,.032,.132,.032,.137,.024,.139,.016,.142,.014],
    [steel,edge,black,steel]);
  turned(j,high?10:6,.126,[.126,.013,.131,.013,.134,.009],[black,edge]);
}

/** One continuous fall. Start with the whipped tail, pass round the wheel,
 * then lay a loose spiral inwards. The turn spacing exceeds the diameter. */
export function reeve(high:boolean):Point[]{
  const r=.015,steps=wheelSteps(high);
  // Match every corner of the wheel, including those on the cheaper
  // hexagonal rope. Its widest pair of vertices straddles the waist.
  const bend=.065+(high?r:r*Math.sqrt(3)/2);
  const line:Point[]=[
    // The last free end is thrown across the coil, not another winding.
    // It rises by one rope diameter where it lies over the other turns.
    [-.568,r,.234],[-.51,r,.234],[-.469,.024,.233],[-.439,.045,.219],[-.425,.045,.194],
    [-.427,.045,.139],[-.442,.045,.073],[-.453,.045,.001],[-.462,.045,-.069],
    [-.464,.045,-.154],[-.45,.045,-.199],[-.431,.024,-.231],[-.394,r,-.244],
    [-.339,r,-.237],[-.273,r,-.217],
    [-.224,.017,-.181],[-.191,.025,-.132],[-.155,.044,-.099],[-.121,.056,-bend],
    [-.077,.059,-bend]
  ];
  for(let i=0;i<=steps;i++){
    const t=i*Math.PI/steps;
    line.push([bend*Math.sin(t),.059,-bend*Math.cos(t)]);
  }
  line.push([-.081,.059,bend],[-.125,.054,bend],[-.167,.04,.095],[-.21,.024,.129],
    [-.259,.016,.163],[-.308,r,.183],[-.362,r,.193]);
  const perTurn=high?30:16;
  for(let i=0;i<=Math.floor(3.64*perTurn);i++){
    const u=i/perTurn,t=tau*u;
    const adjust=.007*Math.sin(t*3+.6)+.004*Math.cos(2*t+.15*u)-.038*u;
    line.push([-.439-(.215+adjust)*Math.sin(t),r,(.188+adjust)*Math.cos(t)]);
  }
  return line;
}

export function liftingBlock(j:Joinery,ao:Joinery,high:boolean) {
  const line=reeve(high);
  sweep(j,tackle,line,.015,high?8:6,hemp,true);
  ao.layShadow(line,.015,tackle);
  // Dark seizings at the cut end, slightly proud of the hemp.
  for(let i=0;i<(high?3:1);i++){
    const x=-.558+i*.01;
    sweep(j,tackle,[[x,.016,.234],[x+(high?.009:.029),.016,.234]],
      .016,high?8:6,i===1?heart:black,false,true);
  }
  shell(j,high);
  ao.contact(.027,0,0,.211,.151,.88,tackle,16);
  ao.contact(.035,0,.033,.238,.161,.65,tackle,16);
  ao.contact(.226,0,.024,.097,.085,.49,tackle);
}

/** Tie the far end to the trestle. The sloping runs are the common outside
 * tangents of the stock and the crosspiece. They pass between the legs. */
export function lash(j:Joinery,frame:Frame,high:boolean){
  // The plane of this sweep is vertical, perpendicular to the work.
  const sling=new class extends Frame {
    override at(z:number,u:number,y:number){return frame.at(-.875+u,y,z)}
  };
  const line:Point[]=[[.468,-.055,.492],[.442,-.045,.573],[.456,-.03,.665],[.433,-.026,.732]];
  const path=[
    [.409,.769],[.409,.799],[.405,.813],[.142,1.006],[.126,1.011],[-.126,1.011],
    [-.142,1.006],[-.405,.813],[-.409,.799],[-.409,.7],[-.405,.691],[-.394,.689],
    [.394,.689],[.405,.691],[.409,.7],[.409,.738]
  ];
  for(let k=0;k<2;k++)for(let i=0;i<path.length;i++){
    const [z,h]=path[i];
    const shift=i<=10?0:i===11?.1:1;
    line.push([z,.027*(k-1+shift),h]);
  }
  line.push([.428,.027,.764],[.445,.023,.748],[.46,.026,.709],[.462,.039,.65]);
  sweep(j,sling,line,.011,high?8:4,0xc48e52,true);
  // Frapping turns at the face of the crosspiece hold the short tails.
  for(let k=0;k<2;k++){
    const h=.739+.017*k;
    sweep(j,frame,[[-.917,h,.409],[-.901,h+.004,.448],[-.858,h+.006,.452],
      [-.838,h,.436],[-.834,h-.005,.409]],.009,high?8:4,k?0xc8894c:0xa8743d,true);
  }
}
