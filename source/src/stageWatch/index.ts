/** A conjectural stagehand, local to the raked pump skid. No timing or simulation here. */
import * as T from 'three';
import type {Quality} from '../contracts';
import {createPumpTailor} from '../pumpTailor';
import {buildFirefighter,LEFT_FIREFIGHTER_SPEC} from '../brigade/firefighter';
import {clamp01,smoothstep,createLoftedGeo,ellipseRing,makeSphere,makeTube,mergeColored,
  orientLimbBetween,solveTwoBoneIK,tagEvidence} from '../brigade/geom';

const blue=0x465964,canvas=0xa4977a,capBrown=0x544337;
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const basis='Invented backstage worker at the hand pump. Staging only.';

/** The street palette includes wet wood, hose and brass textures. This
 * figure needs only matte cloth, skin, leather and a small footprint gradient. */
function palette(){
  const surface=(roughness:number)=>new T.MeshStandardMaterial({roughness,vertexColors:true,transparent:true});
  const cloth=surface(.95),skin=surface(.76),leather=surface(.62);
  const bytes=new Uint8Array(32*32*4);
  for(let i=0;i<1024;i++){
    const x=(i%32-15.5)/15.5,y=((i>>5)-15.5)/15.5;
    bytes[i*4+3]=Math.round(156*Math.max(0,1-x*x-y*y)**2);
  }
  const shade=new T.DataTexture(bytes,32,32);
  shade.magFilter=shade.minFilter=T.LinearFilter;
  shade.needsUpdate=true;
  const shadow=new T.MeshStandardMaterial({map:shade,transparent:true,depthWrite:false,roughness:1});
  return {
    mats:{woolCloth:cloth,skinMat:skin,leatherWet:leather,shadowMat:shadow,woodWet:cloth,
      brassWet:cloth,helmetBrass:cloth,ironWet:cloth,hoseLinen:cloth,waterMat:cloth,textures:[shade]},
    fade(f:number){cloth.opacity=skin.opacity=leather.opacity=shadow.opacity=f},
    dispose(){cloth.dispose();skin.dispose();leather.dispose();shadow.dispose();shade.dispose()}
  };
}

// A9 combines left and right boots and (on Low) the leather helmet strap.
// Partition the local non-indexed triangles just once, before the first draw.
function select(g:T.BufferGeometry,keep:(index:number)=>boolean){
  const out=new T.BufferGeometry(),indices:number[]=[];
  for(let i=0;i<g.attributes.position.count;i+=3)if(keep(i))indices.push(i,i+1,i+2);
  for(const name of ['position','normal','color','uv']){
    const a=g.attributes[name],dst=new T.BufferAttribute(new Float32Array(indices.length*a.itemSize),a.itemSize);
    for(let i=0;i<indices.length;i++)dst.copyAt(i,a as T.BufferAttribute,indices[i]);
    out.setAttribute(name,dst);
  }
  return out;
}

function smock(high:boolean){
  const n=high?24:14;
  function cloth(profile:number[][],color:number,pleat:number){
    return createLoftedGeo(profile.map(([y,rx,rz,ox=0])=>
      ellipseRing(n,y,rx,rz,ox).map((p,i)=>{
        const a=i*2*Math.PI/n;
        const f=1+pleat*(Math.sin(5*a+4*y)+.56*Math.cos(8*a-2*y));
        return {x:p.x*f,y:p.y+pleat*.24*Math.sin(a*3+12*y),z:p.z*f};
      })),color);
  }
  // Indigo blouse gathered over a high sash, tied kerchief and open linen collar.
  const pieces=[
    cloth([[-.156,.131,.18],[-.095,.148,.191],[.01,.138,.176],[.053,.132,.169]],0x383435,.024),
    cloth([[.065,.134,.171],[.11,.139,.173],
      [.125,.152,.181],[.15,.145,.176],[.23,.144,.186],[.36,.166,.212],
      [.432,.158,.24],[.462,.145,.228],[.489,.117,.17],[.506,.081,.082]],blue,.034),
    cloth([[.02,.141,.182],[.036,.148,.186],[.049,.144,.183],[.09,.147,.185],[.11,.145,.18]],0x43332a,.014),
    cloth([[.466,.121,.124],[.491,.095,.098],[.533,.081,.085]],canvas,.018),
    cloth([[.47,.112,.129],[.485,.114,.118],[.508,.095,.103]],0x7d3929,.026),
    makeSphere(.021,8,6,.134,.468,-.023,0x804332,1,.95,1.32),
    makeTube([[.132,.47,-.022],[.154,.44,-.018],[.162,.41,-.033],[.164,.387,-.047]],5,.015,5,0x66312a)
  ];
  if(high){
    pieces.push(makeTube([[.148,.409,-.035],[.16,.366,-.043],[.144,.279,-.036],[.147,.206,-.024]],6,.004,5,0x313d44));
    for(const [x,y,z] of [[.165,.374,-.033],[.158,.309,-.029],[.151,.242,-.023]])
      pieces.push(makeSphere(.007,6,4,x,y,z,0x95836c,.45,1,1));
  }
  return mergeColored(pieces);
}

function softCap(high:boolean){
  const n=high?20:12;
  const band=createLoftedGeo([ellipseRing(n,.225,.113,.095,-.009),ellipseRing(n,.253,.115,.096,-.009)],0x382d26);
  const crown=createLoftedGeo([[.242,.119,.099,-.009],[.258,.129,.111,-.004],
    [.28,.126,.112,.004],[.302,.106,.091,.002],[.324,.052,.054,-.014],[.329,.021,.022,-.02]]
    .map(([y,rx,rz,x])=>ellipseRing(n,y,rx,rz,x,-(y-.24)*.22).map((p,i)=>({
      x:p.x,y:p.y+.005*Math.cos(i*6*Math.PI/n)+.042*p.z,z:p.z
    }))),capBrown);
  const brim=makeSphere(1,n,5,0,0,0,0x372d25,.059,.006,.088).rotateZ(-.13).translate(.091,.236,0);
  return [band,crown,brim];
}

// Widen the inside of the existing leather gloves around the 52 mm T.
// Preserve the wrist, palm pivot and widths along the grip axis.
function fitGlove(g:T.BufferGeometry,high:boolean){
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),r=Math.hypot(x,y);
    if(r>0&&r<.047){
      const adjusted=Math.max((high?.02667:.02745)+.19*(r-.019),r+.004*(1-smoothstep(.026,.047,r)));
      p.setXY(i,x*adjusted/r,y*adjusted/r);
    }
  }
  g.computeBoundingSphere();g.computeBoundingBox();
}


// Ease the sleeve over the elbow, break the straight trouser leg at the
// knee and fill the boot between the toe cap and shaft. Fold directions
// are fixed in the parent limb, including while its local axes turn.
function tailor(high:boolean,part:(name:string)=>T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>){
  const n=high?11:8,boots=part('boots');
  const join=(mesh:T.Mesh,...cloth:T.BufferGeometry[])=>{mesh.geometry=mergeColored([mesh.geometry,...cloth])};
  function folds(color:number,profile:number[][],side:number){
    return createLoftedGeo(profile.map(([y,r])=>ellipseRing(n,y,r,r*.98).map((p,i)=>{
      const a=i*2*Math.PI/n;
      p.y+=side*.008*Math.cos(a+.6)+.0025*Math.sin(3*a+5*y);
      p.x*=1+.04*Math.cos(4*a+12*y);return p;
    })),color);
  }
  for(const s of ['L','R']){
    const sign=s==='L'?-1:1;
    const glove=part('hand_'+s+'_mesh');
    join(glove,makeSphere(1,n,5,-.011,.036,0,0x95623c,.025,.009,.038));
    fitGlove(glove.geometry,high);
    const leather=glove.geometry.attributes.color;
    for(let i=0;i<leather.count;i++){
      const burnish=.58+.045*Math.cos(210*glove.geometry.attributes.position.getZ(i));
      leather.setXYZ(i,leather.getX(i)*burnish,leather.getY(i)*burnish,leather.getZ(i)*(burnish+.06));
    }
    join(part('uarm_'+s),
      folds(blue,[[.071,.068],[.117,.074],[.198,.071],[.221,.067],[.24,.072],[.267,.055]],sign),
      folds(0x687075,[[.248,.064],[.257,.072],[.28,.071],[.285,.059]],sign));
    const {position:p,color:c}=part('farm_'+s).geometry.attributes;
    const rolled=new T.Color(0x767061),linen=new T.Color(0x928770),shade=new T.Color(0x534d46);
    for(let i=0;i<c.count;i++){
      const y=p.getY(i),col=y<.065?rolled:y>.261?shade:linen;
      const wear=.80+.11*Math.sin(p.getZ(i)*115+y*53);
      c.setXYZ(i,col.r*wear,col.g*wear,col.b*wear);
    }
    join(part('thigh_'+s),folds(0x393736,
      [[.248,.076],[.329,.082],[.35,.078],[.368,.083],[.384,.078],[.408,.08],[.424,.063]],sign));
    const foot=s==='L'?[-1.30,-.20]:[-1.59,.18];
    const vamp=createLoftedGeo([[.024,.121,.054,.054],[.053,.111,.056,.046],[.078,.082,.054,.029],[.113,.053,.048,.009]]
      .map(([y,rx,rz,x])=>ellipseRing(n,y,rx,rz,x)),0x30231c);
    join(boots,vamp.rotateY(sign*.1).translate(foot[0],0,foot[1]));
  }
}

/** Pass the actual water_pump_rig and its direct rocker child. Call apply
 * after water.apply. The live rocker transform is the sole source of phase. */
export function createStageWatch(rig:T.Group,rocker:T.Group,q:Quality){
  const high=q==='high',finish=palette(),front:[number,number]=[-1.30,-.20];
  const spec={...LEFT_FIREFIGHTER_SPEC,tunicColor:blue,trouserColor:0x383435,
    skinColor:0xc38d6e,hairColor:0x473326,leftFoot:front,rightFoot:[-1.59,.18] as const,
    neutralPelvisX:-1.44};
  const person=buildFirefighter(spec,finish.mats,q),root=person.group;
  root.name='stage_watch';
  const part=(name:string)=>root.getObjectByName('ff_left_'+name) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
  function discard(name:string){
    const mesh=part(name);
    mesh.removeFromParent();mesh.geometry.dispose();
  }
  discard('helmet');discard('buttons');discard('leather');
  const face=part('face'),head=face.parent!,torso=part('torso');
  torso.geometry.dispose();torso.geometry=smock(high);
  if(high){
    discard('chinstrap');
    const hair=part('hair');
    hair.removeFromParent();
    face.geometry=mergeColored([face.geometry,hair.geometry,...softCap(high)]);
  }else{
    const g=face.geometry,col=g.attributes.color,strap=new T.Color(0x281c16);
    const bare=select(g,i=>Math.abs(col.getX(i)-strap.r)+Math.abs(col.getY(i)-strap.g)+Math.abs(col.getZ(i)-strap.b)>1e-5);
    g.dispose();face.geometry=mergeColored([bare,...softCap(high)]);
  }

  tailor(high,part);

  // The rear boot stays planted throughout. Move the leading boot and solve
  // its elevated ankle in the short step before the worker takes the bar.
  function separate(name:string){
    const fixed=part(name),g=fixed.geometry,p=g.attributes.position;
    const moving=new T.Mesh(select(g,i=>p.getZ(i)<0),fixed.material);
    moving.name=fixed.name+'_lead';moving.castShadow=fixed.castShadow;
    fixed.geometry=select(g,i=>p.getZ(i)>0);g.dispose();
    root.add(moving);
    return moving;
  }
  const boot=separate('boots'),shadow=separate('boot_shadows');
  // Geometry ownership follows the final tree. Release the builder's list
  // so replaced uniform pieces need not survive for the watch's lifetime.
  person.geometries.length=0;
  const costume=createPumpTailor(root,q);
  const thigh=part('thigh_L'),shin=part('shin_L');
  const knee=v(),ankle=v(),pole=v(1,.15,0).normalize(),axis=v(0,0,1);
  const a=v(),b=v(),grip=new T.Matrix4();
  let disposed=false;
  root.visible=false;
  tagEvidence(root,basis);
  rig.add(root);

  function apply(seconds:number,effort:number,attendance:number){
    if(disposed)return;
    const u=clamp01(attendance);
    root.visible=u>0;
    if(!root.visible)return;
    const work=clamp01(effort),t=Number.isFinite(seconds)?seconds:0;
    finish.fade(smoothstep(0,.18,u));
    const step=smoothstep(.08,.51,u),rise=.061*4*step*(1-step),dx=-.33*(1-step);
    front[0]=-1.30+dx;
    boot.position.set(dx,rise,0);
    shadow.position.x=dx;
    person.contacts.leftBoot.position.set(front[0],rise,front[1]);
    spec.neutralPelvisX=-1.44-.187*(1-smoothstep(.11,.59,u));
    const theta=rocker.rotation.z,stroke=T.MathUtils.clamp(theta/.25,-1,1);
    grip.compose(rocker.position,rocker.quaternion,rocker.scale);
    // Slip each curled glove over the free end. Never sweep closed fingers
    // through the timber. The nearer hand engages a fraction earlier.
    target(a,-1,u+.038);target(b,1,u);
    person.apply(a,b,stroke,(.72+.28*work)*smoothstep(.2,.6,u));
    head.rotation.z-=.21+.055*stroke+.012*Math.sin(2*t)*work;
    head.rotation.y+=.109+.035*stroke;
    if(rise>0){
      ankle.set(front[0],rise+.095,front[1]);
      solveTwoBoneIK(thigh.position,ankle,pole,.46,.44,knee);
      orientLimbBetween(thigh,thigh.position,knee,axis);
      orientLimbBetween(shin,knee,ankle,axis);
    }
    costume.apply();
  }

  function target(out:T.Vector3,side:number,u:number){
    const reach=smoothstep(.18,.67,u),slide=smoothstep(.68,1,u);
    out.set(-.88,.06,side*(.28-.14*slide)).applyMatrix4(grip);
    const spare=1-reach;
    out.x=reach*out.x-spare*1.275;
    out.y=reach*out.y+spare*1.016+.061*4*spare*reach;
  }

  function dispose(){
    if(disposed)return;
    disposed=true;root.visible=false;
    costume.dispose();
    root.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()});
    root.removeFromParent();root.clear();finish.dispose();
  }
  return {root,apply,dispose};
}
