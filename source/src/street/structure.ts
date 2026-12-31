import {type Shop,type Cut,type Pose,at,cream,ashlar,ochre,shade,slate,dark,iron,pine,oak,glass,variation,pi,sin,cos,ease} from './kit';

// A lost room can retain its roof. Only the actual roof event removes it.
const roofLoss=(s:Pose)=>s.fall.roof;

function truss(b:Cut,h:number){
  const w=14.34;
  b.box(0,0,0,w*2,.32,.328,oak);
  for(const s of [-1,1]){
    b.box(s*w*.5,h*.5,0,Math.hypot(w,h),.34,.263,pine,0,0,-s*Math.atan(h/w));
    for(let i=1;i<5;i++){
      const y=h*(1-i/5);
      b.box(s*i*w/5,y*.5,0,.153,y,.172,oak);
      b.rod([s*i*w/5,0,0],[s*(i-1)*w/5,y+h*.2,0],.113,pine,.113,4);
    }
  }
  b.box(0,h/2,0,.29,h,.278,oak);
}

function volume(k:Shop,stage:boolean){
  const start=stage?-33:-6.6,span=stage?24.6:26.4,H=stage?21.96:20.29;
  const end=start-span,centre=(start+end)/2;
  const title=stage?'stage':'hall',mode=stage?'stageRoof':'roof',rise=stage?6.5:7.20;
  const loss=(s:Pose)=>stage?s.fall.stage:roofLoss(s);
  const wall=k.cut(title+'_shell',title,'Donnet 19 longitudinal section, 20 stage and house footprints','estimate');
  wall.box(0,.24,centre,29.2,.48,span,shade);
  wall.mark(stage?.115:.083);
  for(let j=0;j<6;j++){
    const h=(H-.48)/6,y=.48+(j+.5)*h;
    for(const s of [-1,1]){
      wall.box(s*14.25,y,centre,.70,h,span,ashlar);
      wall.box(s*14.609,y-h*.5+.079,centre,.059,.153,span,ochre);
    }
    // The common crosswall belongs to the rear of the auditorium.
    wall.box(0,y,end+.34,27.8,h,.68,ochre);
    if(!stage&&j<5)wall.box(0,y,start-.326,27.8,h,.652,ashlar);
    for(let i=0;i<6;i++)for(const s of [-1,1]){
      const z=start-(i+.48)*span/6;
      wall.box(s*14.661,y,z,.26,h,.619,ochre);
      wall.box(s*14.72,y+h/2-.145,z,.318,.262,.772,cream);
    }
    wall.mark(.151+(stage?.019:0)+.065*j);
  }
  wall.put();
  const details=k.cut(title+'_side_lights',title+'Glass');
  const frames=k.cut(title+'_side_frames',title);
  for(let j=0;j<5;j++)for(const s of [-1,1]){
    const z=start-(j+.99)*span/6;
    for(const y of (stage?[5.2,15.42]:[4.98,10.58,15.93])){
      details.box(s*14.625,y,z,.071,2.17,1.08,glass);
      for(const dy of [-1.107,1.107])frames.box(s*14.71,y+dy,z,.244,.134,1.48,cream);
      for(const dz of [0,-.567,.567])frames.box(s*14.689,y,z+dz,.142,2.15,.089,dark);
      frames.box(s*14.728,y+.396,z,.08,.071,1.19,dark);
    }
    frames.mark(.716+j*.021+(s+1)*.004);
    details.mark(.724+j*.021+(s+1)*.004);
  }
  frames.put();details.put(s=>s.fall[title]<.64);
  const lines=k.cut(title+'_timber_galleries',title);
  for(let i=0;i<9;i++){
    const z=start-1-i*(span-2)/8;
    for(const s of [-1,1]){
      lines.box(s*12.91,H/2,z,.373,H,.368,oak);
      for(const h of [7,13,18.84]){
        lines.rod([s*12.9,h-2.6,z],[s*10.36,h,z],.161,pine,.161,4);
        lines.box(s*12.02,h,z,3.68,.32,.231,oak);
      }
    }
    lines.mark(.263+i*.025);
  }
  for(const s of [-1,1])for(const y of [7.2,13.2,19.04])lines.box(12.04*s,y,centre,3.71,.164,span-.64,oak);
  lines.mark(.47);lines.put(s=>s.fall[title]<.78);
  const tr=k.cut(title+'_tied_trusses',title,'Timber construction inferred from longitudinal section');
  truss(tr,rise);
  const posts=Array.from({length:9},(_,i)=>at(0,H+.13,start-.54-(span-1.08)*i/8));
  // The fourth and third frames from the street are in the path of the
  // centre frame until it clears each bay. Erect those two after clearance.
  const install=posts.map((_,i)=>!stage&&i===2?.591:!stage&&i===3?.627:!stage&&i===4?.666:.5+i*.014);
  tr.repeat(posts,(s,i)=>s.build>=install[i]&&(loss(s)<.55+.071*Math.abs(i-4)||i===8||stage&&i===0));
  if(!stage){
    const last=k.cut('last_truss','hall');truss(last,rise);
    const m=last.put(s=>s.build>=.522&&s.build<.666);
    k.steps.push(s=>{
      const t=ease((s.build-.522)/.144);
      m.position.set(0,H+.13,centre);m.rotation.x=(1-t)*pi/2;
    });
    const hoist=k.cut('gin_poles','site');
    for(const s of [-1,1]){
      for(const j of [-1,1])hoist.rod([s*14.17,H,centre+j*4],[s*10,H+9,centre],.139,pine);
      hoist.rod([s*10,H+9,centre],[s*14.31,H,centre],.041,oak);
    }
    hoist.box(0,H+9,centre,20.24,.272,.272,oak);
    hoist.put(s=>s.build>.51&&s.build<.687);
    const rig=k.cut('hoisting_tackle','site');
    for(const side of [-1,1])rig.column(side*5.72,0,0,.031,1,oak);
    const cable=rig.put(s=>s.build>=.522&&s.build<.666);
    k.steps.push(()=>{
      const y=H+.13+.601*rise*cos(m.rotation.x);
      cable.position.set(0,y,centre+.601*rise*sin(m.rotation.x));
      const dz=centre-cable.position.z;
      cable.scale.y=Math.hypot(H+9-y,dz);cable.rotation.x=Math.atan2(dz,H+9-y);
    });
  }
  const slateSkin=k.cut(title+'_pitched_roof',mode,'Roof heights and depth from Donnet 19, reconstructed covering','estimate');
  const pitch=Math.atan(rise/14.34),len=Math.hypot(rise,14.34);
  for(const s of [-1,1]){
    slateSkin.box(7.17*s,H+.382+rise*.5,0,len+.39,.177,span/8+.002,slate,0,0,-s*pitch);
    for(let j=0;j<5;j++)slateSkin.box(7.17*s,H+.49+rise*.5,(j-2)*span/40,len+.39,.049,.058,dark,0,0,-s*pitch);
  }
  slateSkin.box(0,H+.437+rise,0,.38,.29,span/8+.004,dark);
  slateSkin.repeat(Array.from({length:8},(_,i)=>at(0,0,start-(i+.5)*span/8)),
    (s,i)=>s.build>=.691+i*.009&&(loss(s)<.30+.138*Math.abs(i-3.5)||(!stage&&i===7)));
  const broken=k.cut(title+'_sunken_laths',title);
  // One end still bears on the masonry. The free ends hang in the void.
  for(const sign of [-1,1])for(let j=0;j<22;j++){
    const z=start-3.9-j*(span-7.7)/21;
    const t=variation(j+sign*41),d=1.43+5.86*t;
    broken.box(sign*(14.2-d/2),H-.48*d,z,d*1.41,.116,.12,oak,0,.044*cos(j),sign*.766);
    if(j%4===1)broken.box(sign*13.54,H-.62,z,.203,.143,3.43,dark);
    broken.box(sign*14.26,H+.281,z,.63,.12,.136,shade);
  }
  broken.put(s=>s.build>.69&&loss(s)>.72);
  const gable=k.cut(title+'_ridge_end',title);
  const z=end+.145;
  gable.triangle([-14.4,H,z-.15],[0,H+rise+.46,z-.15],[14.4,H,z-.15],ochre);
  gable.triangle([-14.4,H,z],[14.4,H,z],[0,H+rise+.46,z],ashlar);
  gable.put(s=>s.build>.653);
  if(stage){
    const endWall=k.cut('fly_tower_gable','stage');
    endWall.box(0,H-1,start-.117,28.78,2.04,.248,ochre);
    endWall.triangle([-14.45,H,start],[14.45,H,start],[0,H+rise+.426,start],ashlar);
    endWall.put(s=>s.build>.651);
  }
}

export function house(k:Shop){
  volume(k,false);volume(k,true);
  const a=k.cut('attic','hall','Donnet plate 19, five openings beneath a stepped head','documented');
  const g=k.cut('five_attic_lights','hallGlass');
  a.box(0,17.47,-6.92,28.16,1.117,.702,ashlar);
  a.box(0,19.991,-6.92,28.21,.602,.702,ashlar);
  for(let i=-2;i<=2;i++){
    const x=i*5.2;
    for(const s of [-1,1])a.box(x+s*1.61,18.859,-6.92,1.98,1.665,.702,ashlar);
    a.box(x,17.955,-6.513,1.46,.135,.233,cream);
    g.box(x,18.82,-6.9,1.246,1.87,.113,dark);
  }
  for(const s of [-1,1])a.box(s*13.65,18.85,-6.92,1.31,1.83,.71,ashlar);
  a.box(0,20.29,-6.8,29.12,.28,1.01,cream);
  a.put(s=>s.build>.497);g.put(s=>s.build>.762&&s.fall.hall<.53);
  const front=k.cut('stepped_crown','hall');
  for(let j=0;j<15;j++){
    const w=28.862-1.892*j;
    front.box(0,20.628+j*.493,-6.84,w,.493,.568,ashlar);
    for(const s of [-1,1])front.box(s*(w/2-.444),20.881+j*.493,-6.843,1.123,.108,.723,slate);
    front.mark(.561+j*.0056);
  }
  front.put(s=>roofLoss(s)<.719);
  const remnant=k.cut('broken_crown','hall');
  for(let i=-13;i<=13;i++){
    const n=Math.min(14-Math.abs(i),1+Math.round(variation(i)*4));
    remnant.box(i*1.043,20.411+n*.231,-6.883,1.047,.47*n,.51,ochre);
  }
  remnant.put(s=>s.build>.59&&roofLoss(s)>=.719);
  const ironwork=k.cut('attic_fret','iron');
  ironwork.box(0,21.093,-6.286,29.28,.061,.136,iron);
  for(let i=0;i<30;i++){
    const x=(i-14.5)*.962;
    for(const s of [-1,1])ironwork.box(x,20.732,-6.28,1.19,.054,.063,iron,0,0,s*.62);
  }
  ironwork.put(s=>s.build>.846&&roofLoss(s)<.719);
}

