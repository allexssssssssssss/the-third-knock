/** Original living company. Only the occupied opera interlude admits
 * spectators. The gestures and costumes are fictional, in world metres. */
import {
 BufferAttribute,BufferGeometry,Color,CylinderGeometry,Euler,Group,Matrix4,Mesh,TorusGeometry,Vector3
} from 'three';
import type {Quality,View} from '../contracts/index';
import {clamp01,nz} from './geometry';
import type {MaterialBank} from './materials';
import {Sculpt,type Joint,type Point,sin} from './vignetteSculpt';
import {portrait} from './vignettePortrait';
import {coat,gown,hand,ivory,sleeve} from './vignetteCostume';
import {fan,lorgnette} from './vignetteProps';

export interface VignettesBuild {
  group: Group;
  stageDrape: Mesh;
  stageFigure: Group;
  patronA: Group;
  patronAArms: Group;
  patronB: Group | null;
  patronC: Group | null;
  foregroundFan: Group;
  geometries: BufferGeometry[];
  perform: (time:number,lift:number,exit:number)=>void;
}

function colorize(raw: BufferGeometry, hex: string): BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  raw.dispose();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const count = g.getAttribute('position').count;
  const cols = new Float32Array(count * 3);
  const c = new Color(hex);
  for (let i = 0; i < count; i++) {
    cols[i * 3] = c.r;
    cols[i * 3 + 1] = c.g;
    cols[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new BufferAttribute(cols, 3));
  return g;
}

function mergeColored(parts: BufferGeometry[]): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  for (const p of parts) {
    const pos = p.getAttribute('position');
    const nrm = p.getAttribute('normal');
    const uv = p.getAttribute('uv');
    const col = p.getAttribute('color');
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      const nx = nrm.getX(i), ny = nrm.getY(i), nzVal = nrm.getZ(i);
      const len = Math.hypot(nx, ny, nzVal) || 1;
      normals.push(nx / len, ny / len, nzVal / len);
      uvs.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
      colors.push(col ? col.getX(i) : 1, col ? col.getY(i) : 1, col ? col.getZ(i) : 1);
    }
    p.dispose();
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  out.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  out.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  out.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

function smoothstep(a: number, b: number, x: number): number {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}



function plantedHand(s:Sculpt,side:number,c:number,at:Point,yaw:number,pitch:number,roll=0){
 const j=s.joint(()=>hand(s,side,c));
 const arm=sleeve(s,c===ivory?'observer':'companion',
   [.169*side,c===ivory?1.268:1.35,.048],[side*.8,-1,-.52]);
 const wrist=new Vector3(...at);
 return ()=>{arm.reach(wrist);j.turn(...at,yaw,pitch,roll)}
}

// Keep actor data out of the serialised scene tree.
export const portraitFrames=new WeakMap<Mesh,Joint>();
export function buildVignettes(materials: MaterialBank, quality: Quality): VignettesBuild {
  const high = quality === 'high';
  const group = new Group();
  group.name = 'opera_vignettes';
  group.visible = false;

  const geometries: BufferGeometry[] = [];
  const track = (geo: BufferGeometry): BufferGeometry => {
    geometries.push(geo);
    return geo;
  };

  // --- 1. Full-Height Gathered Velvet Stage Drape (right wing z=-3.02, framed in t=48!) ---
  const drapeParts: BufferGeometry[] = [];
  const foldCount = high ? 8 : 5;
  for (let i = 0; i < foldCount; i++) {
    const t = i / (foldCount - 1);
    const fx = t * 1.45;
    const fz = Math.sin(i * 1.35) * 0.14;
    const fold = new CylinderGeometry(0.11, 0.20, 10.6, 7);
    fold.scale(1.0, 1.0, 0.56);
    fold.rotateZ(-0.055 * (1 - t));
    fold.translate(fx, 5.3, fz);
    drapeParts.push(colorize(fold, i % 2 === 0 ? '#691820' : '#400e14'));
  }
  const tie = new TorusGeometry(0.42, 0.036, 5, 10, Math.PI);
  tie.rotateX(Math.PI * 0.5);
  tie.scale(1.8, 0.45, 1.0);
  tie.translate(0.72, 2.45, 0.16);
  drapeParts.push(colorize(tie, '#b99345'));
  const stageDrape = new Mesh(track(mergeColored(drapeParts)), materials.vignetteMat);
  stageDrape.name = 'vignette_stage_drape';
  stageDrape.position.set(4.55, 0.13, -3.02);
  group.add(stageDrape);


 const actor=(name:string)=>{
  const g=new Group();g.name=name;group.add(g);return g
 };
 const dress=(g:Group,s:Sculpt,name:string,profile?:Joint)=>{
  const mesh=new Mesh(track(s.finish()),materials.vignetteMat);
  mesh.name=name;g.add(mesh);if(profile)portraitFrames.set(mesh,profile)
 };
 // The soloist addresses the stalls. Her raised wrist describes a phrase,
 // the other hand opens a beat later. Both shoulder seams stay in place.
 const stageFigure=actor('vignette_stage_figure');
 const solo=new Sculpt(high),chest=new Matrix4(),waist=new Vector3();
 solo.frame=chest;
 const bodice=gown(solo,'soloist')!;
 const voice=solo.joint(()=>portrait(solo,'soloist'));
 const lead=sleeve(solo,'soloist',[-.169,1.35,.046],[-1,-1,-.62]);
 const answer=sleeve(solo,'soloist',[.169,1.35,.046],[.76,-1,-.6]);
 const leadHand=solo.joint(()=>hand(solo,-1,0xe5c7a5,true));
 const answerHand=solo.joint(()=>hand(solo,1,0xe5c7a5,true));
 dress(stageFigure,solo,'vignette_stage_figure_body',voice);
 const handPoint=new Vector3();

 // The spectator bends from her waist towards the stage. She supports the
 // glasses on the far hand, leaving the nearer cheek and ear visible.
 const patronA=actor('vignette_patron_a');
 const lady=new Sculpt(high);gown(lady,'observer');
 const gaze=lady.joint(()=>portrait(lady,'observer'));
 const onRail=plantedHand(lady,-1,ivory,[-.181,.990,.362],-.11,.104);
 dress(patronA,lady,'vignette_patron_a_body',gaze);
 const patronAArms=new Group();patronAArms.name='vignette_patron_a_arms';patronA.add(patronAArms);
 const glass=new Sculpt(high);
 const liftArm=sleeve(glass,'observer',[.168,1.268,.042],[1,-.90,.82]);
 const glasses=glass.joint(()=>lorgnette(glass));
 dress(patronAArms,glass,'vignette_patron_a_glasses');
 const eyes=new Matrix4(),hinge=new Matrix4(),angles=new Euler(),wrist=new Vector3();

 // A small answer from the next loge. The hand holding the folded programme
 // does not follow the turn of his head. One opposite box is in shadow.
 const patronB=actor('vignette_left_box_companion');
 const gentleman=new Sculpt(high);coat(gentleman);
 const listener=gentleman.joint(()=>portrait(gentleman,'companion'));
 const elbow=plantedHand(gentleman,-1,0xc69c80,[-.195,.988,.346],-.04,.104,-.18);
 const paperArm=sleeve(gentleman,'companion',[.184,1.348,.069],[.67,-1,-.28]);
 const paperWrist=new Vector3(.149,1.113,.211);
 const fingers=gentleman.joint(()=>hand(gentleman,1,0xc69c80));
 gentleman.panel([[.074,1.097,.206],[.092,1.279,.217],[.179,1.264,.185],[.156,1.083,.183]],0xd5b887);
 gentleman.panel([[.068,1.106,.205],[.066,1.274,.228],[.092,1.279,.217],[.074,1.097,.206]],0x9e774a);
 for(let i=0;i<3;i++){
  const y=1.259-.012*i;
  gentleman.sweep([[.101,y,.218,.0015],[.151-i*.014,y-.008,.201+i*.005,.0015]],0x7e5a3c,4)
 }
 patronB.position.set(-7.70,3.10,6.11);patronB.rotation.y=1.805;
 const patronC=high?actor('vignette_right_shadow_patron'):null;
 const third=high?new Sculpt(false):gentleman,base=third.count;
 gown(third,'guest');
 const face=third.count;portrait(third,'guest');
 third.transform(face,new Matrix4().makeRotationY(-.15).setPosition(0,1.50,.096));
 for(const k of [-1,1])third.sweep([[.13*k,1.306,.043,.025],[.177*k,1.27,.044,.054],
  [.205*k,1.05,.145,.041],[.145*k,.97,.266,.035],[.129*k,.96,.281,.015]],0x315259,8);
 if(patronC)dress(patronC,third,'vignette_patron_c_body');
 else {
  // Keep the opposite box still inside the same draw on low. The companion
  // turns at the neck, so his movement cannot displace somebody across the hall.
  patronB.updateMatrix();
  const shadow=new Matrix4().makeRotationY(-1.96).setPosition(7.76,6.22,4.44);
  third.transform(base,patronB.matrix.clone().invert().multiply(shadow))
 }
 dress(patronB,gentleman,'vignette_patron_b_body',listener);

 const foregroundFan=actor('vignette_foreground_fan');
 const leaf=new Sculpt(high);fan(leaf);dress(foregroundFan,leaf,'vignette_fan_mesh');
 onRail();elbow();paperArm.reach(paperWrist);
 fingers.turn(paperWrist.x,paperWrist.y,paperWrist.z,-1.32,-.63,-1.4);
 function perform(t:number,lift:number,exit:number){
  const phrase=smoothstep(39.4,45.94,t)*(1-smoothstep(47.4,52,t));
  const echo=smoothstep(43.52,46.86,t)*(1-smoothstep(48.3,51.6,t));
  // Draw breath, bring the wrist up after the eyes, and unfold the arm
  // through the elbow. The release leads into the reverse view from the wings.
  const rise=smoothstep(45.82,46.49,t)*(1-smoothstep(46.49,47.32,t));
  const release=smoothstep(46.46,47.39,t)*(1-smoothstep(48.43,50.50,t));
  const follow=smoothstep(45.69,46.37,t)*(1-smoothstep(46.39,47.19,t));
  const note=sin(1.7*t),breath=sin((t-45.74)*2.54);
  chest.makeRotationFromEuler(angles.set(-.039*breath-.032*rise,
    -.157*follow+.09*release,.048*rise-.037*release,'YXZ'));
  waist.set(-.012,1.006,.012).applyMatrix4(chest);
  chest.setPosition(-.012-waist.x,1.006-waist.y+.005*breath,.012-waist.z);
  bodice.turn(0,0,0);
  voice.turn(-.013-.012*phrase,1.582+.005*breath,.091+.013*exit,
    .18-.32*phrase+.07*note-.246*follow+.305*release,
    -.032-.085*phrase+.028*note-.096*follow+.165*release,
    .034-.095*phrase+.128*follow-.025*release);
  handPoint.set(-.458-.052*phrase+.152*rise-.071*release,
    1.22+.341*phrase+.011*note+.111*rise-.206*release,.291-.028*phrase-.024*rise+.041*release);
  lead.reach(handPoint);
  leadHand.turn(handPoint.x,handPoint.y,handPoint.z,
    -1.28+1.04*rise-.21*release,-.07-.83*phrase-.42*rise+.86*release,
    -1.75+.74*phrase+1.13*rise-1.02*release);
  handPoint.set(.375+.127*echo-.127*release,
    1.077+.185*echo+.013*note+.079*release+.028*rise,.285+.026*echo+.026*release);
  answer.reach(handPoint);
  answerHand.turn(handPoint.x,handPoint.y,handPoint.z,1.02+.34*echo-.88*release,
    .41-.73*echo-.136*rise-.173*release,2.39-.24*echo-.86*release);

  // Rotate about the top of the spine, a little below and behind the eyes.
  // A raised lorgnette follows that arc without translating the whole skull.
  const yaw=.222+.219*lift,down=.048+.102*lift,roll=-.059+.024*lift;
  angles.set(down,yaw,roll,'YXZ');
  eyes.makeRotationFromEuler(angles);
  wrist.set(0,.051,.013).applyMatrix4(eyes);
  eyes.setPosition(.002+wrist.x,1.475-.008*lift+wrist.y,.064+.004*lift+wrist.z);
  gaze.move(eyes);
  // The eyecups stop at the eye plane. The grip and the two barrels share
  // the same transform, even during a reverse seek.
  const lower=1-lift;
  hinge.makeRotationX(lower*.66).setPosition(.043*lower,.003-.288*lower,.095+.161*lower);
  eyes.multiply(hinge);glasses.move(eyes);
  wrist.set(.080,-.077,.057).applyMatrix4(eyes);
  liftArm.reach(wrist);
  const listen=smoothstep(41.29,42.53,t)*(1-smoothstep(42.79,43.93,t));
  angles.set(.124-.066*listen,.193+.756*listen+.031*sin(t*1.66),-.02+.055*listen,'YXZ');
  eyes.makeRotationFromEuler(angles);
  wrist.set(0,.049,.010).applyMatrix4(eyes);
  eyes.setPosition(.002+wrist.x,1.502-.005*listen+wrist.y,.072+wrist.z);
  listener.move(eyes);
 }
 const result={group,stageDrape,stageFigure,patronA,patronAArms,patronB,patronC,foregroundFan,geometries,perform};
 perform(40,1,0);
 // Bind shapes are authored around each joint, so measure culling bounds
 // once more after the complete company has assumed its initial poses.
 for(const geo of geometries){geo.computeBoundingSphere();geo.computeBoundingBox();geo.boundingSphere!.radius+=.19}
 return result
}

/** Absolute cues. No wall-clock integration, no new scene nodes per frame. */
export function updateVignettes(vig:VignettesBuild,view:Readonly<View>):void{
 const t=Number.isFinite(view.time)?view.time:0;
 const maxFall=Math.max(clamp01(view.fall.stage),clamp01(view.fall.hall),clamp01(view.fall.roof),clamp01(view.fall.lamp));
 const active=view.era==='opera'&&clamp01(view.build)>=.75&&t>=35&&t<=55&&maxFall<.05;
 vig.group.visible=active&&t<55;
 if(!active)return;
 const enter=smoothstep(35,42.5,t),exit=smoothstep(49.5,55,t),present=enter*(1-exit);
 vig.stageDrape.rotation.set(0,0,nz(-.035*present));
 vig.stageDrape.position.set(4.55+.18*present,.13,-3.02);
 const x=3.95-present*.95-exit*.45,z=-3.45-exit*2.55;
 vig.stageFigure.position.set(x,Math.max(.14,-z/24),z);
 vig.stageFigure.rotation.set(0,-.254-exit*1.65+sin(t*.67)*.049,0);

 const lift=smoothstep(36,39.8,t)*(1-smoothstep(44.5,53.5,t));
 vig.patronA.position.set(-7.70,3.10,4.44);
 vig.patronA.rotation.set(.024,1.81,.003*lift,'YXZ');
 if(vig.patronC){
  vig.patronC.position.set(7.76,6.22,4.44);
  vig.patronC.rotation.set(0,-1.96+.06*sin(t*.94),0)
 }
 const wave=sin(t*2.88);
 vig.foregroundFan.position.set(7.23,4.12+.002*sin(1.1*t),4.48);
 vig.foregroundFan.rotation.set(.19+wave*.108,.68+wave*.06,-.12+wave*.043);
 vig.perform(t,lift,exit)
}
