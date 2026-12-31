import * as T from 'three';
import type {Quality,View,XYZ} from '../contracts';
import {ashWash} from '../director/afterlight';
import {Assembly,release} from './assembly';
import {castTrim,passageGlass,type Casting} from './castTrim';
import {landingFinish,type Finish} from './thresholdLight';
import {dressAisle,spill} from './aisleLight';
import {portals,threshold,passageTop,sconceInset,type Portal} from './survey';
import {cutPassages,pierce} from './openings';
import {createRibbonStrip,sampleHorseshoeArc} from '../theatre/geometry';
import {ease,clamp} from '../director/math';

/** The entry cuts follow Debret's ground plan. The leaves, colours, spacing
 * of stair treads and the lit turn of the corridor are reconstructed. */
const coldGlass=new T.Color(0x818b91);
export class Passages{
 root=new T.Group();
 private trim=new T.MeshStandardMaterial({roughness:.66,metalness:.14});
 private lighting=new T.Vector4(0,0,1,1);
 private glass:T.MeshBasicMaterial;
 private aisle:{value:number};
 private wash=new T.MeshBasicMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,vertexColors:true});
 constructor(theatre:T.Group,q:Quality,cast=castTrim){
  this.glass=passageGlass(q,this.lighting);
  const kinds=new Map<number,Casting>();
  cutPassages(theatre);
  this.root.name='ground_floor_passages';
  const base=new T.MeshStandardMaterial({color:0x351916,roughness:.81,side:T.DoubleSide});
  const toe=createRibbonStrip(sampleHorseshoeArc(-.077,{arcSteps:52,flankSteps:10,zStartRight:1,zEndLeft:1}),-1.04,.016,true);
  pierce(toe);
  const curb=new T.Mesh(toe,base);curb.name='baignoires_plinth';this.root.add(curb);
  const walls=landingFinish(q,this.lighting);
  const rail=new Assembly(),stone=new Assembly(),glass=new Assembly();
  const pts:number[]=[],rgb:number[]=[],tri:number[]=[];
  const build=(door:Portal)=>{
   const {floor,yaw,w}=door,half=w*.5,H=passageTop(door)-floor;
   const high=q==='high',stair=door.key!=='rear',wall=0xe4c595,ivory=0xecc78e,sable=0x2a1213,gold=0xe4a450;
   const at=(u:number,h:number,v:number):XYZ=>{const {x,z}=threshold(door,u,v);return [x,h+floor,z]};
   const box=(a:Assembly,u:number,h:number,v:number,width:number,height:number,depth:number,color:number,ang=0,surface:Finish='outside')=>{
    const {x,z}=threshold(door,u,v);
    if(a===stone)walls.record(door,surface);
    a.box(x,h+floor,z,width,height,depth,color,0,yaw+ang,0)
   };
   const line=(surface:Finish,u:number,h:number,v:number,width:number,height:number,depth:number,color:number,ang=0)=>
    box(stone,u,h,v,width,height,depth,color,ang,surface);
   const top=H-.38;
   // Timber casing, short pilasters, raised plinths and moulded head.
   box(rail,0,H+.045,0,w+.51,.195,.56,ivory);
   box(rail,0,H+.152,-.04,w+.64,.074,.66,gold);
   kinds.set(rail.count,'walnut');
   box(rail,0,top,.012,w+.12,.086,.28,sable);
   box(rail,0,top-.024,-.143,w+.18,.032,.046,gold);
   kinds.set(rail.count,'key');
   box(rail,0,H-.087,.005,.197,.27,.51,0xf9ce81);
   if(door.key==='pit')kinds.set(rail.count,'pitSill');
   box(rail,0,.004,-.16,w+.12,.055,.9,0x986e44);
   // The front edge stays at v=-.35. The ascending runs hide the far
   // end under the steps, but at the vestibule it must end where the
   // descent starts (1.155 - .35/2), or it covers the first two treads.
   const foot=stair?1.51:.98;
   line(stair?'outside':'paving',0,-.15,(foot-.35)*.5,w+.18,.29,foot+.35,0x603529);
   line('plaster',0,H+.114,2.24,w+.28,.285,4.67,0x70442a);
   // Solid joinery above the leaves. Its mouldings face the stair, the
   // auditorium keeps the carved casing. One opaque board and three bulbs
   // per portal share the fittings batch.
   box(glass,0,top+.162,.019,w-.019,.408,.276,0x692d1a);
   const bead=(u:number,h:number,v:number,width:number,height:number,depth:number,brass=false)=>{
    kinds.set(rail.count,brass?'inlay':'walnut');
    box(rail,u,top+h,v,width,height,depth,brass?0xc9924a:0x854123)
   };
   bead(0,.004,.172,w-.109,.084,.041);
   bead(0,.045,.187,w-.205,.008,.021,true);
   bead(0,.304,.168,w-.117,.032,.032);
   bead(0,.282,.173,w-.205,.009,.018,true);
   for(const sign of [-1,1]){
    bead(sign*(half-.08),.164,.171,.042,.238,.035);
    bead(sign*(half-.108),.163,.169,.009,.228,.02,true)
   }
   for(const side of [-1,1]){
    const stem=half*side;
    box(rail,stem+side*.083,H*.5,.005,.188,H,.425,ivory);
    box(rail,stem+side*.083,.109,-.013,.274,.245,.489,sable);
    box(rail,stem+side*.083,.273,-.018,.24,.072,.452,gold);
    box(rail,stem+side*.083,top-.06,-.023,.28,.155,.5,gold);
    box(rail,stem+side*.033,top*.5,-.195,.027,top,.058,gold);
    kinds.set(rail.count,'walnut');
    box(rail,stem-side*.023,top*.5,.023,.092,top,.31,sable);
    if(high)for(const off of [.09,.13])box(rail,stem+side*off,top*.5,-.204,.011,top,.024,0x93532e);
    // Hinges at the jambs. Outward swing leaves the route between them clear.
    const theta=side*(door.key==='pit'?1.375:1.272),len=half-.032;
    const leaf=(t:number,y:number,b:number,sx:number,sy:number,sz:number,c:number)=>{
     box(rail,stem-side*t*Math.cos(theta)+b*Math.sin(theta),y,.141+side*t*Math.sin(theta)+b*Math.cos(theta),sx,sy,sz,c,theta)
    };
    leaf(len*.5,top*.5,0,len,top-.05,.055,0x57251c);
    for(const t of [.046,len-.046])leaf(t,top*.5,-.036,.073,top-.044,.054,0x9d5030);
    for(const h of [.11,.86,top-.104])leaf(len*.5,h,-.04,len-.108,.11,.035,0x81341b);
    if(high)for(const h of [.194,.77,.95,top-.194])leaf(len*.5,h,-.056,len-.204,.024,.025,gold);
    leaf(len-.104,.97,-.086,.06,.124,.095,gold);
    // Warm plaster tunnel behind the pilaster, first landing, handrails.
    // The pale return belongs inside the opening. Seen over the
    // baignoires, the back of the partition is dark timber.
    box(stone,stem+side*.083,H*.5-.40,2.31,.148,H+1.30,4.72,0x21171a);
    // The vestibule descends below the house floor. Carry the reveal
    // down to the paving beside the two jambs, past the wooden dado.
    const apron=Math.min(0,door.rise);
    line('plaster',stem+side*.003,(H+apron)*.5,2.19,.012,H-apron,4.38,side>0?0xe3c69e:wall);
    line('oak',stem-side*.008,.51,1.85,.054,1.2,3.82,0x733d27);
    if(!stair)line('oak',stem-side*.008,-.381,2.379,.054,.582,2.764,0x733d27);
    // Leave the original brass rail, all bracket anchors and the lantern
    // cage clear. The plaster returns stop short of the backplate.
    line('plaster',stem-side*.038,H-.089,2.236,.075,.115,2.888,0xf1ddbf);
    line('brass',stem-side*.072,H-.155,2.23,.026,.021,2.874,0xbb844a);
    if(high){
     for(const v of [.99,3.606])line('plaster',stem-side*.017,H*.5+.46,v,.031,H-1.414,.052,0xf1dcba);
     line('plaster',stem-side*.017,H-.221,2.298,.031,.051,2.689,0xf4e0c0)
    }
    kinds.set(rail.count,'grip');
    rail.link(at(stem-side*.089,.976,1),at(stem-side*.089,.976+door.rise,3.24),.054,.059,gold);
    // The end of the handrail returns to a ferrule on the plaster
    // (or the deep dado on the descending flight). Leave the existing
    // cast brackets in place along the length of the run.
    const v=3.167,y=.976+door.rise*(v-1)/2.24,skin=stair?.003:.035;
    line('brass',stem-side*(skin+.006),y-.075,v,.017,.121,.068,0x8d562b);
    line('brass',stem-side*(skin+.089)/2,y-.079,v,.096-skin,.021,.027,0xc18a44);
    line('brass',stem-side*.089,y-.048,v,.023,.061,.031,0xa46b38);
    const inset=sconceInset(door,side);
    box(glass,stem+side*.33,1.784,-.33+inset,.112,.265,.126,0xffebbc);
    box(rail,stem+side*.33,1.605,-.24+inset/2,.179,.069,.31-inset,0x58301b);
    box(rail,stem+side*.33,1.948,-.326+inset,.158,.053,.154,0xb77d39);
   }
   for(let j=0;j<7;j++){
    const h=door.rise*(j+1)/7;
    line('tread',0,h-.083,1.155+j*.323,w,.158,.35,j%2?0xb08968:0xbe996d);
    line('edge',0,h-.012,1.005+j*.323,w,.035,.07,0xf3ce93);
    line('pile',0,h+.002,1.151+j*.323,.76,.016,.35,0x7d2316)
   }
   const rise=door.rise,litSide=door.x>0?1:-1;
   line('paving',0,rise-.12,3.94,w+.01,.237,1.38,0xb8a384);
   line('opening',0,1.46,4.44,w+.1,5.1,.16,stair?0xedc68d:0x754533);
   // A shallow reveal over the original landing. The inner pair swings
   // away from the walk. Even the heel of a leaf is past the lamp cage.
   const gap=stair?H-.0735-rise:2.43,open=stair?.477:.507;
   for(const side of [-1,1]){
    const jamb=side*(open+.087);
    line('plaster',jamb,rise+gap*.5,4.139,.174,gap,.442,ivory);
    line('oak',side*(open+.014),rise+gap*.5,3.913,.055,gap,.062,0x58311d);
    line('brass',side*(open+.044),rise+gap*.5,3.900,.016,gap,.035,gold);
    line('oak',side*(open+.095),rise+.101,3.921,.155,.202,.069,sable);
    if(high)line('plaster',side*(open+.106),rise+gap*.5,3.909,.078,gap-.452,.034,0xf9e1b7);
    const a=side*(side===litSide?1.152:1.031),len=open-.021;
    const plank=(f:Finish,t:number,h:number,b:number,width:number,height:number,depth:number,color:number)=>
     line(f,side*(open-t*Math.cos(a))+b*Math.sin(a),rise+h,
      3.901+side*t*Math.sin(a)+b*Math.cos(a),width,height,depth,color,a);
    plank('leaf',len/2,gap*.5,0,len,gap-.038,.04,0x874128);
    for(const t of [.032,len-.032])plank('oak',t,gap*.5,-.027,.062,gap-.044,.024,0x9a5231);
    for(const y of [.096,.777,gap-.095])plank('oak',len/2,y,-.027,len-.126,.098,.023,0x9d5128);
    plank('brass',len-.013,gap*.5,-.041,.011,gap-.049,.012,0xdda44a);
    plank('brass',len-.054,.926,-.048,.035,.112,.029,0xa46425);
    plank('brass',len-.068,.94,-.071,.051,.036,.028,0xdba658);
    if(high){
     plank('brass',len-.075,.942,-.089,.034,.028,.013,0xf5c478);
     for(const y of [.156,.717,.837,gap-.155])plank('brass',len/2,y,-.026,len-.134,.013,.016,0xc59556)
    }
   }
   line('oak',0,rise+gap+.021,4.13,open*2+.347,.042,.453,0x713c25);
   line('brass',0,rise+gap+.013,3.897,open*2+.204,.017,.02,gold);
   line('brass',0,rise+.004,3.906,open*2,.013,.064,0xba8550);
   box(glass,litSide*half*.71,rise+1.77,3.81,.098,.233,.1,0xffebcc);
   if(!stair){
    for(let j=0;j<4;j++)box(stone,0,-.086-j*.15,-.43-j*.25,w+.17,.159,.254,0xa26b3e);
   }
   // A soft patch of light reaches underneath each opening. No floor decal
   // beyond the first landing and no emissive rectangles across the door.
   if(stair){
    const n=pts.length/3;
    for(let i=0;i<=6;i++)for(let j=0;j<=6;j++){
     const a=i/6,b=j/3-1;
     // The orchestra is level all the way to the first step. Let the
     // raised threshold itself occlude the light on the floor below.
     pts.push(...(door.key==='pit'
      ?at(spill.width*b,spill.lift,spill.lip+(spill.end-spill.lip)*a)
      :at(half*b*(1+.7*a),.014-.075*a,-.4-1.48*a)));
     const t=(1-a)**2*(1-b*b);rgb.push(t,.43*t,.12*t);
     if(i<6&&j<6){const k=n+i*7+j;tri.push(k,k+7,k+8,k,k+8,k+1)}
    }
   }
  };
  portals.forEach(build);
  const wash=new T.BufferGeometry();
  wash.setAttribute('position',new T.Float32BufferAttribute(pts,3));
  wash.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  wash.setIndex(tri);
  const light=new T.Mesh(wash,this.wash);light.name='threshold_light';
  const trim=cast(rail.build('open_door_leaves',this.trim),kinds,q,this.lighting);
  this.aisle=dressAisle(this.wash,trim,theatre);
  this.root.add(trim,walls.build(stone),glass.build('passage_lamps',this.glass),light);
  this.root.traverse(o=>Object.assign(o.userData,{evidence:'estimate',basis:'Debret PLANS GF 227 f19. Mirrored access with reconstructed short stair and lighting.'}))
 }
 apply(v:View,working=false){
  this.root.visible=v.era!=='timber'&&v.era!=='dismantled'&&v.build>=.72;
  if(!this.root.visible){this.aisle.value=0;return 0}
  const h=clamp(v.soot.hall),fall=v.fall.hall,dawn=ashWash(v);
  // During a closed rehearsal the house sconces are turned down. Leave
  // a narrow pool of light at each landing, clear of the stage silhouettes.
  this.trim.color.setScalar((1-h*.82)*(working?.16:1));
  const lamps=(1-dawn)*(1-ease(.15,.75,fall))*(working?.55:1);
  this.lighting.set(h,dawn,lamps,working?.43:1);
  this.glass.color.set(0xffe1ab).lerp(coldGlass,dawn).multiplyScalar(.19*dawn+1.72*lamps);
  this.wash.opacity=(1-dawn)*(working?.16:.39)*(1-ease(.11,.64,fall));
  this.aisle.value=v.era==='ruin'?0:(1-ease(.025,.18,fall))*(1-.85*h);
  return lamps
 }
 dispose(){release(this.root)}
}
