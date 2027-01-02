import * as T from 'three';
import {sampleHorseshoeArc} from '../theatre/geometry';
import {bindScan,reliefGLSL} from './scans';
import {Casts,type Mount} from './casts';

type Place=[number,number,number,number,number,number,number,number,number,number];
type Scatter='char'|'lime'|'skree'|'copper';
function surface(id:Scatter){
 const lime=id==='lime'||id==='skree',metal=id==='copper';
 const mat=new T.MeshStandardMaterial({roughness:metal?.48:.84,metalness:metal?.52:0});
 mat.map=bindScan(mat,id==='char'?'sootWood':id==='skree'?'rubble':metal?'gilt':'ruinWall').value;
 mat.customProgramCacheKey=()=>'wounded_'+id;
 mat.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 shardPos;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vec3 pivot=instanceMatrix[3].xyz;
   float h=fract(dot(pivot,vec3(3.171,8.889,2.791)));
   float rag=sin(position.x*14.+h*4.+position.z*7.23);
   transformed.y+=.093*(rag+sin(position.x*23.33-h*7.));
   transformed.x+=.046*sin(position.z*7.322+position.y*4.3+h*5.);
   shardPos=(instanceMatrix*vec4(transformed,1.)).xyz;
   #ifdef USE_MAP
   float len=length(instanceMatrix[0].xyz);
   vec2 coord=vec2(transformed.x*len,transformed.z*length(instanceMatrix[2].xyz)+transformed.y*length(instanceMatrix[1].xyz));
   vMapUv=coord*${metal?'vec2(1.16,1.87)':lime?'vec2(.51,.68)':'vec2(.61,1.75)'}+vec2(h,fract(h*21.));
   #endif
  `);
  s.fragmentShader='varying vec3 shardPos;\n'+reliefGLSL+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   float lum=fibreY(diffuseColor.rgb);
   float bed=1.-smoothstep(-.98,-.39,shardPos.y);
   float detailAlpha=smoothstep(.003,.116,lum);
   ${metal?`
   vec3 grime=mix(vec3(.017,.013,.011),diffuseColor.rgb*.41,detailAlpha*.83);
   diffuseColor.rgb=grime;
   `:lime?`
   diffuseColor.rgb=mix(vec3(.012,.011,.009),vec3(.103,.099,.092)+diffuseColor.rgb*.47,detailAlpha*.89);
   `:`
   diffuseColor.rgb=mix(vec3(.008,.007,.005),vec3(.10,.092,.081),clamp(lum*4.,0.,1.));
   `}
   diffuseColor.rgb*=1.-.43*bed;
  `).replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   normal=reliefNormal(normal,-vViewPosition,lum,.021);
  `);
 };
 return mat
}

function debrisBatch(id:Scatter,rows:Place[],high:boolean){
 const shape=id==='skree'?new T.IcosahedronGeometry(.54,0):new T.BoxGeometry(1,1,1,high?3:1,1,1);
 const inst=new T.InstancedMesh(shape,surface(id),rows.length);
 const o=new T.Object3D(),c=new T.Color();
 for(const [i,v] of rows.entries()){
  const [x,y,z,w,h,d,yaw,pitch,roll,l]=v;
  o.position.set(x,y,z);o.rotation.set(pitch,yaw,roll,'YXZ');
  o.scale.set(w,h,d);o.updateMatrix();inst.setMatrixAt(i,o.matrix);
  inst.setColorAt(i,c.setRGB(l,l*.988,l*.959))
 }
 inst.computeBoundingSphere();inst.name='fractured_'+id;
 inst.castShadow=id!=='skree';inst.receiveShadow=true;
 inst.userData={evidence:'invented',basis:'fallen gallery finishes'};
 return inst
}

export class Aftermath{
 readonly root=new T.Group();
 private debris:ReturnType<typeof debrisBatch>[]=[];
 private millwork:Casts[]=[];
 constructor(high:boolean){
  this.root.name='morning_splintered_tiers';
  let state=17265;
  const rnd=()=>(state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296;
  const turn=()=>rnd()-.5,pi=Math.PI;
  const laths:Place[]=[],stone:Place[]=[],bits:Place[]=[],dore:Place[]=[];
  const spall:Mount[]=[];
  for(const [tier,offset,y] of [[0,-.10,-.05],[1,0,3.1],[2,.18,6.22]]){
   const line=sampleHorseshoeArc(offset,{includeRightFlank:true,includeLeftFlank:true,arcSteps:45,flankSteps:11});
   for(let i=0;i<line.length-1;i++){
    const a=line[i],b=line[i+1],x=(a.x+b.x)*.5,z=(a.z+b.z)*.5;
    const span=b.u-a.u,dx=(b.x-a.x)/span,dz=(b.z-a.z)/span;
    const yaw=Math.atan2(a.nx,a.nz);
    // Keep the cut and its immediate surroundings clear.
    if(tier===1&&x>6.1&&z<7.19)continue;
    const hurt=.47+.39*Math.sin(a.u*.847+tier*2)+.23*turn();
    const c=(t:number,w:number)=>x+a.nx*w+dx*t;
    const k=(t:number,w:number)=>z+a.nz*w+dz*t;
    const left=1-.3*hurt;
    if(hurt<.65||rnd()>.42){
     const fallen=.127*hurt*rnd();
     stone.push([c(0,.084),y+.099-fallen,k(0,.084),span*left+.074,.141+rnd()*.061,.157,yaw,.23*turn(),fallen*turn()*2,.64+.43*rnd()]);
     if(rnd()>.26)dore.push([c(0,.142),y+.135-fallen,k(0,.142),span*left,.047,.093,yaw,.265*turn(),fallen*turn(),.54+rnd()*.61])
    }
    if(hurt<.69){
     laths.push([c(0,.065),y+.902+turn()*.052,k(0,.065),span+.036,.101,.176,yaw,.36*turn(),.15*turn(),.83+rnd()*.16])
    }
    if(tier>0&&rnd()<.4){
     const projection=.077+rnd()*.327;
     laths.push([c(0,projection*.46),y-.07,k(0,projection*.46),projection+.54,.168,.115,yaw+pi*.5,0,turn()*.47,.45+rnd()*.48]);
     for(let t=0;t<3;t++){
      const h=rnd()*.16;
      laths.push([c(turn()*.107,projection+.22),y-.049-h,k(0,projection+.22),.23+rnd()*.432,.019+rnd()*.029,.044,yaw+pi*.5+.3*turn(),0,.25+turn()*.57,.71+rnd()*.49])
     }
    }
    const count=high?4:2;
    for(let j=0;j<count;j++){
     const f=turn()*span,p=.091+.049*turn();
     if(j>1&&rnd()>.5){
      const length=.095+.36*hurt*rnd();
      laths.push([c(f,p),y+.924+.42*length,k(f,p),length,.021+.058*rnd(),.034+.044*rnd(),yaw+.88*turn(),.33*turn(),pi*.49+turn()*.54,.72+rnd()*.55])
     }else bits.push([c(f,p),y+.072+.811*rnd(),k(f,p),.104+(.16+.131*hurt)*rnd(),.075+.32*rnd(),.129,yaw,turn(),.46*turn(),.49+.64*rnd()])
    }
    if(i%8===3&&tier>0&&rnd()<.67){
     const r=.58+rnd()*.49;
     spall.push([c(0,.121),y+.25,k(0,.121),r,yaw,.12+turn()*.181,turn()*.62]);
    }
    if(tier>0&&(i%3===1||rnd()>.86)){
     const u=.22+.24*rnd();
     const h=1.74+.46*rnd();
     laths.push([c(0,-u),y+.83+h*.5,k(0,-u),h+.15,.095,.12,yaw,.11*turn(),pi*.5+turn()*.19,.55+.54*rnd()]);
     if(i%4===1){
      const pitch=turn()*.879;
      stone.push([c(0,-u),y+2.73,k(0,-u),.38,.235,.39,yaw,pitch,.16*turn(),.56+.36*rnd()])
     }
    }
   }
  }
  // Bedding in the parterre: gritty outer skirts around three existing
  // banks of heavy debris. Nothing is scattered through the side exits.
  for(const [x,z,rx,rz,level] of [[-3.69,8.17,1.95,3.54,.648],[3.76,9.46,1.94,4.1,.719],[.48,13.89,4.82,2.38,.584],[.035,6.81,2.69,1.41,.18]]){
   for(let i=0;i<(high?324:94);i++){
    const t=rnd()*pi*2,r=Math.sqrt(rnd()),height=level*(1-r*r);
    const px=x+rx*r*Math.cos(t),pz=z+rz*r*Math.sin(t);
    const w=.081+.52*rnd()**2,h=w*(.27+.92*rnd());
    bits.push([px,-1.008+height*.68+h*.27,pz,w,h,.075+.69*w,pi*turn(),pi*turn(),pi*turn(),.37+rnd()*.71]);
    if(i%13===3){
     const len=.47+1.85*rnd();
     laths.push([px,-.925+height*.75,pz,len,.05+.085*rnd(),.06+.1*rnd(),pi*turn(),turn(),.16*turn(),.92+turn()*.54]);
    }
    if(i%34===0)stone.push([px,-.917+height*.68,pz,.39+rnd()*.34,.121+rnd()*.27,.14+rnd()*.26,pi*turn(),turn(),.67*turn(),.78+.53*rnd()]);
   }
  }
  spall.push([-2.51,-.56,6.71,1.36,-.42,-1.04,.43],[2.89,-.59,7.14,.942,-.58,-.84,-.22],[-3.96,-.39,8.98,1.27,.74,-.574,.33]);
  // A heavy beam resting on a shorter joist in the bank on the left.
  laths.push([-3.87,.008,7.83,4.46,.29,.23,-.36,.16,-.383,1.12],
   [-3.18,-.287,7.02,2.18,.24,.26,1.14,-.1,.138,.77],
   [3.14,-.16,9.07,3.926,.228,.29,-.491,.176,.247,1.23]);
  const caps:Mount[]=[];
  const trace=sampleHorseshoeArc(.18,{includeRightFlank:true,includeLeftFlank:true,arcSteps:12,flankSteps:3});
  for(const [j,p] of trace.entries()){
   if(j<2||j%4===0)continue;
   const h=j%3===1?6.14:3.03;
   caps.push([p.x+.047*p.nx,h-.275,p.z+.047*p.nz,.69+.165*rnd(),Math.atan2(p.nx,p.nz),turn()*.161,turn()*.12])
  }
  caps.push([2.21,-.496,6.18,.661,-.54,-.65,-1.1],[-3.45,-.493,9.72,.81,.42,.74,-.82]);
  const split:Mount[]=[
   [-3.96,.067,7.77,2.78,-.43,.131,-.427],
   [-2.84,-.341,7.325,1.47,1.285,-.24,.167],
   [3.34,-.251,8.67,2.27,-.79,.22,.225],
   [-4.31,-.156,9.54,1.74,1.238,.015,.212],
   [2.743,-.568,6.55,1.74,-.28,-.16,-.252],
   [1.946,-.407,14.18,2.42,.49,.33,-.19]
  ];
  this.millwork.push(new Casts('spandrel',spall),new Casts('capital',caps),new Casts('smoulder',split));
  for(const casting of this.millwork){
   casting.node.material.metalness=.12;casting.node.material.roughness=.78;
   casting.update(.046,casting.kind==='spandrel'?.56:.317,0);this.root.add(casting.node)
  }
  this.debris.push(debrisBatch('char',laths,high),debrisBatch('lime',stone,high),debrisBatch('skree',bits,high),debrisBatch('copper',dore,high));
  for(const mesh of this.debris)this.root.add(mesh)
 }
 dispose(){
  for(const m of this.debris){m.geometry.dispose();m.material.dispose();m.dispose()}
  for(const cast of this.millwork)cast.dispose();
  this.root.removeFromParent()
 }
}
