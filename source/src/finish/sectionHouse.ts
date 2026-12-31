import * as T from 'three';
import type {Quality,View,XYZ} from '../contracts';
import {ease,seeded} from '../director/math';
import {Assembly,identify,release} from './assembly';
import {stallsStock} from '../worksite/stock';
import {createFlyGable} from './flyGable';

const oak=0x94603c,bronze=0xc49553,iron=0x384047,slat=0xba8858;
// Match the plaster ellipse. The curved ribs bear on the back of the
// painted surface, never across its visible underside.
const cap=(a:number,r:number):XYZ=>{
 const u=Math.max(0,(r-.24)/.76);
 return [8.6*r*Math.cos(a),16.69+2.1*Math.sqrt(1-u*u),10.3+10.2*r*Math.sin(a)]
};

/** The plate gives relationships only. These invented fittings are not a survey.
 * The lantern drum and three timber cellars are visible in the centre cut. */
export class SectionHouse{
 root=new T.Group();
 private shell=new T.Group();
 private tower=new T.Group();
 private attic=new T.Group();
 private cellar=new T.Group();
 private winch=new T.Group();
 private site=new T.Group();
 private readonly lineRoof:ReturnType<typeof createFlyGable>;
 constructor(q:Quality){
  const high=q==='high',rng=seeded(1821);
  const wood=new T.MeshStandardMaterial({roughness:.87}),metal=new T.MeshStandardMaterial({metalness:.31,roughness:.46});
  this.root.name='section_house';
  this.root.add(this.shell,this.cellar,this.tower,this.attic,this.site);
  const beam=new Assembly(),slats=new Assembly(),hood=new Assembly(),shaft=new Assembly(),drum=new Assembly(),raw=new Assembly();
  // Bending ribs and their lath belts trace the elliptical volume of the built room.
  const arcs=high?48:24;
  for(let i=0;i<arcs;i++){
   const a=i*Math.PI*2/arcs,b=(i+1)*Math.PI*2/arcs;
   const secondary=high&&i%2===1;
   for(let j=secondary?7:2;j<12;j++)beam.link(cap(a,j/12),cap(a,(j+1)/12),secondary?.07:.1,.19,secondary?oak:slat);
   for(let j=3;j<=12;j+=high?1:2)beam.link(cap(a,j/12),cap(b,j/12),.088,.065,oak)
  }
  for(let i=0;i<8;i++){
   const z=.7+i*2.78;
   for(const s of [-1,1]){
    const x=s*9.82;
    beam.link([0,22.43,z],[x,18.66,z],.21,.23,slat);
    beam.link([x,18.82,z],[x,14.3,z],.2,.24,oak);
    beam.link([x,18.8,z],[x*.51,18.81,z],.22,.24,oak);
    beam.link([x*.5,18.79,z],[x*.5,20.57,z],.16,.22,oak);
    beam.link([x,18.78,z],[x*.5,20.56,z],.1,.19,oak)
   }
  }
  beam.box(0,22.5,10.42,.2,.28,20.4,oak);
  for(const s of [-1,1])for(const d of [3.5,6.5,9.55])beam.box(d*s,22.43-d*.38,10.53,.14,.15,20.66,oak);
  this.shell.add(beam.build('cut_crown_ribs',wood));
  const tube=new T.CylinderGeometry(.5,.5,1,high?18:10);
  shaft.box(0,21.75,10.3,1.5,4.19,1.5,iron);
  shaft.box(0,23.82,10.3,1.81,.14,1.81,bronze);
  shaft.box(0,24.06,10.3,1.12,.4,1.12,iron);
  const capMesh=new T.Mesh(new T.CylinderGeometry(.75,1.33,1.4,high?28:14,1,true),new T.MeshStandardMaterial({color:0x867464,metalness:.51,roughness:.3,side:T.DoubleSide}));
  capMesh.position.set(0,19.38,10.3);capMesh.name='lantern_hood';
  this.attic.add(capMesh,shaft.build('chimney',metal,tube));
  for(const side of [-1,1]){
   const z=10.3+3.25*side;
   for(const x of [-.84,.84]){
    hood.box(x,19.08,z,.18,1.42,.18,oak);
    hood.link([x,18.47,z-.61],[x,19.71,z],.12,.12,oak);
    hood.link([x,18.47,z+.61],[x,19.71,z],.12,.12,oak)
   }
   hood.box(0,18.6,z,2.92,.22,1.5,oak);
   hood.link([.08,19.76,z],[.08,20.08,10.3+.98*side],.045,.045,bronze);
   hood.link([.08,20.08,10.3+.98*side],[.08,18.11,10.3+.24*side],.045,.045,bronze);
   hood.link([.36,19.56,z],[.36,19.56,z+.87*side],.04,.04,iron);
   hood.box(.36,18.81,z+.84*side,.044,1.46,.044,iron);
   hood.box(.36,18.24,z+.84*side,.34,.82,.33,iron);
   if(side<0){
    drum.box(0,0,0,.65,1.45,.65,oak,0,0,Math.PI/2);
    for(const x of [-.74,.74])drum.box(x,0,0,.92,.067,.92,bronze,0,0,Math.PI/2);
    drum.box(0,0,0,.13,2.3,.13,iron,0,0,Math.PI/2);
    const spokes=new Assembly();
    for(let j=0;j<3;j++)spokes.box(1.11,0,0,.074,1.31,.075,slat,j*Math.PI/3);
    this.winch.position.set(0,19.58,z);
    this.winch.add(drum.build('winding_drum',metal,tube),spokes.build('winch_handspokes',wood))
   }else hood.box(0,19.59,z,1.76,.57,.61,oak)
  }
  this.attic.add(hood.build('counterweights',wood),this.winch);
  // Galleries and loft rise independently above the proscenium.
  for(let i=0;i<10;i++){
   const z=-.53-i*2.51;
   for(const s of [-1,1]){
    slats.box(s*9.62,11.58,z,.22,23.15,.24,oak);
    slats.link([0,25.28,z],[s*9.8,22.75,z],.21,.21,slat);
    slats.link([s*8.43,21.77,z],[s*9.62,19.63,z],.16,.16,oak)
   }
   slats.box(0,21.82,z,19.3,.31,.23,oak)
  }
  // The loft rocks towards the stationary portal. End the upper decks
  // on the second bent (z=-3.04), with a short supported overhang.
  // Even at .059*.68 radians the returns clear the fly beam at z=-1.64.
  const end=-2.52,edge=end-.09,bent=-3.04;
  for(let i=0;i<(high?90:45);i++)slats.box(-9.26+i*(high?.207:.414),22.05,
   (end-23.78)/2,.116,.16,23.78+end,slat);
  // The new end bearer seats under every lath. Four short joists tie
  // it to the transverse timber. Close the exposed edge above the grid.
  slats.box(0,21.82,end-.11,18.70,.31,.18,oak);
  for(const x of [-9.2,-3.12,3.12,9.2])slats.box(x,21.85,-2.8225,.16,.248,.221,oak);
  slats.box(0,22.185,edge,18.68,.12,.092,oak);
  slats.box(0,22.89,edge,18.64,.079,.081,oak);
  for(let i=-5;i<=5;i++)slats.box(i*1.84,22.546,edge,.057,.625,.056,bronze);
  for(const y of [12.14,15.53,18.95])for(const s of [-1,1]){
   if(y===12.14){
    slats.box(s*8.86,y,-12,1.32,.16,23.4,slat);slats.box(s*8.23,y+.84,-12,.086,.074,23.4,oak);
    for(let i=0;i<12;i++)slats.box(s*8.23,y+.45,-.8-i*2.04,.07,.85,.07,bronze);
    continue
   }
   slats.box(s*8.86,y,(end-23.7)/2,1.32,.16,23.7+end,slat);
   slats.box(s*8.87,y-.142,bent,1.33,.136,.184,oak);
   // The moving knee must also pass the drape's head block at x=8.62.
   slats.link([s*9.532,y-.635,bent],[s*8.69,y-.21,bent],.085,.085,oak);
   // The inner rail turns across the gallery and back to the outer post.
   const turn=edge-.03;
   slats.box(s*8.23,y+.84,(turn-23.7)/2,.086,.074,23.7+turn,oak);
   for(let i=0;i<12;i++)slats.box(s*8.23,y+.4415,edge-(23.24+edge)*i/11,.07,.735,.07,bronze);
   slats.box(s*9.48,y+.4415,edge,.07,.735,.07,bronze);
   slats.box(s*8.86,y+.84,edge,1.23,.078,.076,oak);
   slats.box(s*9.49,y+.84,-2.79,.08,.066,.32,oak);
   slats.box(s*8.855,y+.45,edge,1.2,.05,.052,bronze);
   slats.box(s*8.855,y+.138,edge,1.25,.129,.068,oak)
  }
  this.tower.add(slats.build('scene_loft_walkways',wood));
  const cellar=new Assembly();
  for(let deck=1;deck<=3;deck++){
   const y=-2.47*deck;
   for(const x of [-8,-4,0,4,8]){
    cellar.box(x,y,-12,.22,.3,24,oak);
    for(let i=0;i<7;i++){
     const z=-1.2-i*3.52;
     cellar.box(x,y+1.23,z,.17,2.46,.17,slat);
     if(i%2===0)cellar.link([x,y+2.27,z],[x,y+.1,z-2.95],.13,.13,oak)
    }
   }
   for(let i=0;i<12;i++)cellar.box(0,y+.03,-.8-i*2,17,.14,.78,slat)
  }
  for(let i=0;i<10;i++)cellar.box(.41,-7.94,-1-i*2.4,.36,.93,.36,0x5b4230);
  this.cellar.add(cellar.build('three_substage_levels',wood));
  // A low, distant silhouette is only exposed as the open frame rises.
  for(let i=0;i<80;i++){
   const a=i*2*Math.PI/80,r=32+rng()*4,h=3.38+rng()*4.1;
   const x=Math.cos(a)*r,z=Math.sin(a)*r;
   raw.box(x,h/2-1,z,4.06,h,3,0x92765a);
   raw.box(x,h-.88,z,4.06,.27,3.12,0x57525a);
   raw.box(x+.8,h-.29,z,.45,1.14,.43,0x755742);
  }
  for(const b of stallsStock.beams)
   raw.box(b.x,b.y,b.z,b.w,b.h,b.length,slat,0,b.yaw);
  this.site.add(raw.build('worksite_stock_and_city',wood));
  identify(this.root,'Contant-plate-2-inspired-massing');
  this.lineRoof=createFlyGable(this.tower,this.shell,q)
 }
 apply(v:View){
  const built=v.build>.17&&v.era!=='dismantled';
  this.root.visible=v.era!=='dismantled';
  this.site.visible=v.era==='timber';
  this.cellar.visible=true;
  this.tower.visible=built&&v.fall.stage<.68&&v.era!=='ruin';
  this.shell.visible=built&&v.fall.roof<.62&&v.era!=='ruin';
  this.attic.visible=built&&v.fall.roof<.42&&v.era!=='ruin';
  this.shell.rotation.z=-.045*v.fall.roof;
  this.tower.rotation.x=.059*v.fall.stage;
  this.lineRoof(v);
  this.winch.rotation.x=-v.fall.lamp*10.31/.325+12*ease(28,38,v.time)*(v.era==='timber'?1:0)
 }
 dispose(){release(this.root)}
}
