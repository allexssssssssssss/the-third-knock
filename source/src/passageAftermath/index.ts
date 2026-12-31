import {
  BufferGeometry,Color,DataTexture,Float32BufferAttribute,Group,Mesh,MeshStandardMaterial,
  DoubleSide,LinearFilter,LinearMipmapLinearFilter,SRGBColorSpace
} from 'three';
import type {Quality} from '../contracts';
import {FLOOR_Y} from '../boxpassage/collision';

const {cos,sin,abs,min,max,hypot,PI}=Math;
const X0=9.468,X1=12.038,Z0=2.48,Z1=13.98;
const clamp=(a:number)=>min(1,max(0,a));
function random(seed:number){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

type Kind='board'|'lime'|'leaf'|'paper'|'coal';
type Rubble={kind:Kind,x:number,z:number,w:number,l:number,h:number,c:number,s:number,seed:number};

// Plan in metres. Reserve each shard's whole footprint on bare boards,
// leaving the leaf, escutcheons, thresholds and carpet edges clear.
function layout(high:boolean){
  const pieces:Rubble[]=[];
  const next=random(18211873);
  function add(kind:Kind,x:number,z:number,w:number,l:number,a:number,h:number){
    const c=cos(a),s=sin(a),dx=(abs(c)*w+abs(s)*l)*.5,dz=(abs(s)*w+abs(c)*l)*.5;
    if(x-dx<X0+.012||x+dx>X1-.012||z-dz<Z0+.05||z+dz>Z1-.06)return false;
    if(x<10.74 ? x+dx>10.029||z+dz>4.66&&z-dz<6.71 : x-dx<11.541)return false;
    for(const p of pieces){
      const u=p.x-x,v=p.z-z,b=abs(c*p.c+s*p.s),t=abs(c*p.s-s*p.c);
      if(2*abs(c*u+s*v)>w+b*p.w+t*p.l+.004||2*abs(c*v-s*u)>l+b*p.l+t*p.w+.004)continue;
      if(2*abs(p.c*u+p.s*v)>p.w+b*w+t*l+.004||2*abs(p.c*v-p.s*u)>p.l+b*l+t*w+.004)continue;
      return false;
    }
    pieces.push({kind,x,z,w,l,h,c,s,seed:Math.floor(next()*4294967296)});
    return true;
  }

  // A broken panel beyond the door, then a skirting, a narrow return,
  // and split runs of the moulding beneath the sconces.
  add('board',9.716,3.88,.303,1.13,-.118,.074);
  add('board',9.936,3.69,.047,.61,-.20,.033);
  add('board',9.640,7.43,.172,1.17,.089,.066);
  add('board',11.854,6.20,.137,1.06,-.107,.055);
  add('board',11.92,9.72,.090,.81,.115,.041);
  add('board',9.642,11.25,.113,.74,-.194,.04);
  add('paper',9.90,7.92,.162,.213,-.32,.043);
  add('paper',11.688,10.68,.145,.196,.48,.029);
  for(const [x,z,w,l,a] of [
    [9.917,4.375,.023,.35,-.29],[11.623,5.31,.033,.317,.15],
    [11.664,6.64,.026,.248,-.83],[9.835,7.2,.031,.352,-.19],
    [9.867,8.61,.036,.30,.59],[11.67,8.79,.027,.321,.38],
    [11.66,10.26,.034,.234,-.60],[9.754,11.886,.023,.38,-.62],
  ])add('leaf',x,z,w,l,a,.022+.024*next());
  for(const [x,z,w,l,a,h] of [
    [9.66,3.08,.21,.24,.21,.054],[11.757,4.92,.25,.256,.52,.071],
    [11.695,5.92,.162,.226,.12,.045],[11.836,7.35,.199,.219,-.68,.037],
    [9.896,7.57,.166,.209,-.36,.077],[9.697,8.264,.294,.241,.45,.073],
    [9.688,9.060,.178,.288,-.53,.049],[11.779,8.346,.264,.315,.379,.081],
    [11.689,9.54,.153,.244,.23,.063],[9.675,10.515,.211,.204,.38,.043],
    [11.851,11.155,.172,.337,-.4,.06],[9.86,11.38,.175,.26,.11,.058],
    [9.716,12.522,.262,.314,.528,.07],
  ])add('lime',x,z,w,l,a,h);

  // The main disposition, down to the smaller chips, is shared. The
  // second scattering adds only fine crumbs on the high setting.
  const banks=[
    [9.81,4.24,.23,.41,8],[11.78,5.29,.24,.85,11],[11.74,6.83,.22,.48,7],
    [9.828,7.76,.29,.98,16],[11.77,8.44,.21,.84,12],[9.619,8.74,.28,.62,10],
    [11.789,9.98,.25,.64,7],[9.739,10.89,.27,.78,10],[11.835,11.12,.22,.54,7],
    [9.716,12.41,.26,.78,8],[11.735,12.94,.23,.37,4]
  ];
  for(let pass=0;pass<(high?2:1);pass++)for(const [x,z,w,l,pieces] of banks){
    const want=pass?Math.ceil(pieces*.65):pieces;
    for(let tries=0,n=0;n<want&&tries<11*want;tries++){
      const charcoal=next()<.28,scale=pass?.018+.042*next():.032+.122*next()**1.8;
      const u=x+(next()*2-1)*w,v=z+(next()*2-1)*l;
      if(add(charcoal?'coal':'lime',u,v,scale*(charcoal?.28:.56+.31*next()),
        scale*(charcoal?1.33:1),PI*next(),scale*(.16+.23*next())))n++;
    }
  }
  return pieces;
}

class Batch{
  xyz:number[]=[];rgb:number[]=[];indices:number[]=[];
  private col=new Color();
  point(p:Rubble,u:number,y:number,v:number,hex:number,value=1){
    const {r,g,b}=this.col.setHex(hex);
    this.rgb.push(r*value,g*value,b*value);
    this.xyz.push(p.x+p.c*u-p.s*v,FLOOR_Y+y,p.z+p.s*u+p.c*v);
    return this.xyz.length/3-1;
  }
  quad(a:number,b:number,c:number,d:number){
    this.indices.push(a,c,b,b,c,d);
  }
  grid(base:number,across:number,along:number){
    for(let j=0;j<along-1;j++)for(let i=0;i<across-1;i++){
      const k=base+j*across+i;
      this.quad(k,k+1,k+across,k+across+1);
    }
  }
  geometry(){
    const g=new BufferGeometry();
    g.setIndex(this.indices);
    g.setAttribute('position',new Float32BufferAttribute(this.xyz,3));
    g.setAttribute('color',new Float32BufferAttribute(this.rgb,3));
    g.computeVertexNormals();
    return g;
  }
}

// A fluted moulding split along the grain. A dull sliver of ground
// remains on one bead. The two ends splinter at different lengths.
function board(g:Batch,p:Rubble,high:boolean){
  const rng=random(p.seed);
  const profile=[
    [0,.45],[.029,.64],[.094,.74],[.136,.51],[.16,.40],[.176,.63],
    [.205,.45],[.334,.44],[.365,.35],[.381,.48],[.576,.56],[.675,.42],
    [.791,.49],[.814,.81],[.867,.96],[.913,.80],[.944,.46],[1,.37]
  ];
  const lines=p.w<.10?profile.filter((_,i)=>[0,2,5,8,10,12,14,16,17].includes(i)):
    high||p.w>.2?profile:profile.filter((_,i)=>![4,7,9,11,13,15].includes(i));
  const n=lines.length, steps=high?8:5, base=g.xyz.length/3;
  const cut=lines.map(()=>[rng()**2*.191,rng()**2*.206,.58+.65*rng()]);
  for(let j=0;j<steps;j++)for(let i=0;i<n;i++){
    const t=j/(steps-1),[start,end,light]=cut[i],[x,r]=lines[i];
    const z=t*(1-start-end)+start-.5;
    const d=min(x,1-x);
    const u=x-.5+min(d,.0023)*sin(i*1.43+t*9);
    const grain=x===.365||x===.16||x===.944||x===.791;
    const h=p.h*(.14+.86*r)*(.78+.19*sin(t*4+i*.23)+.04*rng());
    const col=x===.867&&j>1&&rng()>.37?0xa57d43:grain?0x1b1715:x<.123?0x574030:0x40332b;
    g.point(p,u*p.w,h,z*p.l,col,light*(.48+.64*rng())*(j===0||j===steps-1?.56:1));
  }
  g.grid(base,n,steps);
  const edge=(a:number,b:number)=>{
    const k=g.xyz.length/3;
    for(const bottom of [true,false])for(const i of [a,b]){
      g.xyz.push(g.xyz[3*i],bottom?FLOOR_Y:g.xyz[3*i+1],g.xyz[3*i+2]);
      const light=bottom?.07:.33+.67*rng();
      g.rgb.push(light*.122,light*.071,light*.039);
    }
    g.quad(k,k+1,k+2,k+3);
  };
  for(let i=0;i<n-1;i++){
    const a=base+i,b=a+(steps-1)*n;
    edge(a,a+1);edge(b+1,b);
  }
  for(let j=0;j<steps-1;j++){
    const a=base+j*n,b=a+n-1;
    edge(a+n,a);edge(b,b+n);
  }
}

function flake(g:Batch,p:Rubble,high:boolean){
  const rng=random(p.seed),dark=p.kind==='coal';
  const fine=p.l<.078||dark, layered=!fine&&(high||p.l>.15);
  const n=fine?(high?5:4):high?9:6, start=g.xyz.length/3;
  const layers=layered?3:2;
  const face=dark?0x3d322e:[0x917d69,0x64554d,0xb8a588,0xc3b59d,0x806654][Math.floor(rng()*5)];
  const phase=rng()*2*PI,notch=Math.floor(rng()*n);
  const incline=sin(phase)*.23;
  const corners=Array.from({length:n},(_,i)=>{
    const a=(i+.42*rng())*PI*2/n,c=cos(a),s=sin(a);
    // Broken sheets, with one missing bite, a broad planar top and a
    // mineral cross-section that is thicker along the high side.
    const r=(.36+.133*rng())/max(abs(c),abs(s));
    const cut=i===notch?.51:i===(notch+1)%n?.78:1;
    const x=c*r*cut,z=s*r*cut;
    return {u:x*p.w,v:z*p.l,h:p.h*(.55+incline*x+.19*z+.066*rng())};
  });
  // Keep the fracture between adjacent faces sharp. Matching values
  // at the seam mean the two independent normals introduce no crack.
  const ledge=corners.map(()=>.43+.16*rng());
  for(let i=0;i<n;i++){
    for(let j=0;j<layers;j++){
      const mid=layered&&j===1,weight=mid?1:j?.93:.92;
      const col=!j?0x352820:dark?0x594436:mid?0x877463:0xe2d1af;
      const light=.64+.44*rng();
      for(const k of [i,(i+1)%n]){
        const {u,v,h}=corners[k];
        g.point(p,u*weight,!j?0:mid?h*ledge[k]:h,v*weight,col,light);
      }
      if(j){
        const k=start+2*(i*layers+j);
        g.quad(k-2,k-1,k,k+1);
      }
    }
  }
  // Duplicate the sharp rim for a separate light-catching cross section.
  const top=g.xyz.length/3;
  for(const {u,v,h} of corners)g.point(p,u*.93,h,v*.93,dark?0x201a18:face,.47+.56*rng());
  if(layered)for(const {u,v,h} of corners){
    const s=.48+.33*rng();
    g.point(p,u*s,h*s+.568*(1-s)*p.h,v*s,rng()<.32?0xd3bb94:face,.75+.25*rng());
  }
  const centre=g.point(p,0,p.h*.592,0,face,.70+.36*rng());
  for(let i=0;i<n;i++){
    const a=top+i,b=top+(i+1)%n;
    if(layered)g.quad(a,b,a+n,b+n);
    const off=layered?n:0;
    g.indices.push(a+off,centre,b+off);
  }
}

// Scorched paper corners and delaminated gilding, curled away from
// two small resting patches. No lettering or repeated paper sprite.
function curl(g:Batch,p:Rubble,high:boolean){
  const rng=random(p.seed),paper=p.kind==='paper',base=g.xyz.length/3;
  const spans=paper?(high?10:7):(high?5:3),rows=high?13:9;
  const phase=6.28*rng(),cuts=Array.from({length:spans+1},()=>rng()*.152);
  for(let j=0;j<rows;j++){
    const t=j/(rows-1),rim=.76+.14*rng(),nick=.13*rng();
    for(let i=0;i<=spans;i++){
      const s=i/spans,x=s-.5;
      const u=paper?x*(rim-nick)+.045*sin(5*t+phase):x*(.60-nick)+.19*sin(7*t+phase);
      const z=t-.5+(1-2*t)*(paper?cuts[i]:.24*cuts[i]+.024);
      const bed=j===(rows-1)/4||j===3*(rows-1)/4;
      const highEdge=paper?.68*(t-.6)**2+.91*x*x:.102+.77*cos(2*PI*t+phase)**2;
      const form=bed?.012:highEdge*(1+.15*sin(10*t+phase+3*x));
      const rest=bed&&i===(j<(rows-1)/2?1:spans-1);
      const margin=min(i,spans-i,j,rows-1-j);
      const col=paper?(margin===0?0x624737:margin===1?0xba8d57:0xe4d4ad):
        margin===0?0x714124:rng()<.22?0xb7884c:0xe4bd69;
      g.point(p,p.w*u,rest?0:.00072+p.h*form,p.l*z,col,.77+.29*rng());
    }
  }
  g.grid(base,spans+1,rows);
}

// The exposed oak between binding and braid is just four millimetres wide.
// Subdivide the dust at the nine surveyed levels in boxpassage/architecture.
// Nothing is drawn in the westward opening or within the door's swept arc.
function ground(){
  const xs=[X0,10.18,10.27,10.274,10.296,10.448,11.184,11.206,11.21,11.30,X1];
  const levels=[0,.006,0,.00645,.005,.005,.00645,0,.006,0];
  const zs=[Z0,4.67,6.70,Z1];
  const xyz:number[]=[],uv:number[]=[],index:number[]=[];
  for(let i=0;i<levels.length;i++)for(let j=0;j<3;j++){
    if(j===1&&xs[i]<10.448)continue;
    const k=xyz.length/3;
    for(const z of [zs[j],zs[j+1]])for(const x of [xs[i],xs[i+1]]){
      xyz.push(x,FLOOR_Y+levels[i]+.00018,z);
      uv.push((x-X0)/(X1-X0),(z-Z0)/(Z1-Z0));
    }
    index.push(k,k+2,k+1,k+1,k+2,k+3);
  }
  const g=new BufferGeometry();
  g.setIndex(index);
  g.setAttribute('position',new Float32BufferAttribute(xyz,3));
  g.setAttribute('uv',new Float32BufferAttribute(uv,2));
  g.computeVertexNormals();
  return g;
}

// One filtered, metre-registered ground wash. The darker footprints
// are openings in the ash exposing the original carpet, not black paint.
function wash(pieces:Rubble[],high:boolean){
  const width=high?224:144,height=width*4,len=width*height;
  const sx=(X1-X0)/width,sz=(Z1-Z0)/height;
  const rng=random(1873),noise=Float32Array.from({length:4096},rng);
  function cloud(x:number,z:number){
    const ix=x|0,iz=z|0,k=ix+iz*67,fx=x-ix,fz=z-iz;
    return (noise[k&4095]*(1-fx)+noise[(k+1)&4095]*fx)*(1-fz)
      +(noise[(k+67)&4095]*(1-fx)+noise[(k+68)&4095]*fx)*fz;
  }
  const pixels=new Uint8Array(4*len);
  const occlusion=new Uint8Array(len);
  for(const p of pieces){
    const pen=.018+p.h*.45,ux=abs(p.c)*p.w+abs(p.s)*p.l,uz=abs(p.c)*p.l+abs(p.s)*p.w;
    const x0=max(0,Math.floor((p.x-X0-.5*ux-2*pen)/sx)),x1=min(width,Math.ceil((p.x-X0+.5*ux+2*pen)/sx));
    const z0=max(0,Math.floor((p.z-Z0-.5*uz-2*pen)/sz)),z1=min(height,Math.ceil((p.z-Z0+.5*uz+2*pen)/sz));
    const rectangular=p.kind==='board'||p.kind==='paper'||p.kind==='leaf';
    for(let j=z0;j<z1;j++)for(let i=x0;i<x1;i++){
      const x=X0+(i+.5)*sx-p.x+.18*p.h,z=Z0+(j+.5)*sz-p.z+.12*p.h;
      const u=abs(p.c*x+p.s*z),v=abs(p.c*z-p.s*x);
      const d=rectangular?max(u-p.w*.48,v-p.l*.427)
        :(hypot(u/p.w,v/p.l)-.414)*min(p.w,p.l);
      const k=j*width+i;
      occlusion[k]=max(occlusion[k],Math.round(185*clamp(.82-d/pen)**2));
    }
  }

  for(let j=0;j<height;j++){
    const z=Z0+(j+.5)*sz;
    const passage=10.69+.078*sin(z*2.36)+.065*sin(z*.89)-.38*clamp((6.56-z)/1.23);
    const fall=clamp(1-abs(z-8.24)*1.18)+.84*clamp(1-abs(z-11.07)*1.27)+.57*clamp(1-abs(z-5.34));
    const step=(z-7.155)/.54,k=Math.round(step),along=step-k;
    const fade=clamp(min(z-Z0,Z1-z)*2.3);
    for(let i=0;i<width;i++){
      const x=X0+(i+.5)*sx;
      const swath=cloud(x*2,z*1.82)-.5,rind=cloud(x*8,z*7.2)-.5;
      const grit=cloud(x*21,z*24)-.5;
      const side=min(x-X0,X1-x),wall=clamp(1-side*1.65+.48*swath);
      const worn=x-passage+.074*swath+.029*rind;
      const swept=clamp((abs(worn)-.16)*6+.72*rind);
      const lane=clamp(.26*swept+1.18*fall+.96*wall+.98*swath+.49*rind-.31);
      let density=lane*(.51+.38*swept+.21*wall+.25*grit);
      // Unequal, incomplete toe and heel pulls. The path is broken where
      // the floor is bare and tapers out before reaching the threshold.
      if(k>=0&&k<=7){
        const foot=worn+(k&1?.115:-.118)+.062*along-.05*swath;
        const toe=foot*foot*217+(along+.093)**2*30;
        const heel=foot*foot*345+(along-.174)**2*110;
        const gap=clamp(1.31-min(toe,heel)+.41*rind+.15*grit);
        density*=1-gap*.95;
      }
      const edge=clamp(max(x-10.45,4.66-z,z-6.71)*6);
      const b=clamp(.38+.48*swath+.58*rind+.31*grit+.42*fall-.48*wall);
      const shadow=occlusion[j*width+i]/255,a=clamp(.86*density)*fade*edge;
      const v=(1-shadow)*a,alpha=shadow+v,ash=v/max(.0001,alpha);
      const base=(j*width+i)*4,light=ash*(53+113*b);
      pixels[base]=21+light;
      pixels[base+1]=18+.925*light;
      pixels[base+2]=17+.81*light;
      pixels[base+3]=Math.round(alpha*255);
    }
  }
  const map=new DataTexture(pixels,width,height);
  map.name='passage_ash_and_contact';
  map.generateMipmaps=true;
  map.minFilter=LinearMipmapLinearFilter;
  map.magFilter=LinearFilter;
  map.colorSpace=SRGBColorSpace;
  map.needsUpdate=true;
  return map;
}

/** A conjectural glimpse of the aftermath. Mounted in theatre coordinates,
 * never a collision layer or a change to the simulated passage. */
export function createPassageAftermath(quality:Quality){
  const high=quality==='high',pieces=layout(high),hard=new Batch(),thin=new Batch();
  for(const p of pieces){
    if(p.kind==='board')board(hard,p,high);
    else if(p.kind==='leaf'||p.kind==='paper')curl(thin,p,high);
    else flake(hard,p,high);
  }
  const root=new Group();
  root.name='passage_aftermath';
  root.visible=false;
  root.userData.evidence='invented';
  root.userData.basis='An imagined trace in the first-tier corridor, not a survey.';
  const map=wash(pieces,high);
  const dust=new MeshStandardMaterial({map,roughness:1,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const solid=new MeshStandardMaterial({roughness:.95,transparent:true,vertexColors:true});
  const loose=new MeshStandardMaterial({roughness:.71,transparent:true,vertexColors:true,side:DoubleSide});
  loose.forceSinglePass=true;
  const parts=[
    new Mesh(ground(),dust),
    new Mesh(hard.geometry(),solid),
    new Mesh(thin.geometry(),loose),
  ];
  for(let i=0;i<parts.length;i++){
    const m=parts[i];
    m.name=['passage_scuffed_ash','passage_plaster_and_boards','passage_leaf_and_paper'][i];
    m.material.name='mat_'+m.name;
    m.material.opacity=0;
    m.renderOrder=i;
    m.userData.evidence=root.userData.evidence;
    m.userData.basis=root.userData.basis;
    root.add(m);
  }
  let disposed=false;
  return {
    root,
    apply(strength:number){
      if(disposed)return;
      const amount=Number.isFinite(strength)?clamp(strength):0;
      root.visible=amount>0;
      dust.opacity=solid.opacity=loose.opacity=amount;
    },
    dispose(){
      if(disposed)return;
      disposed=true;
      root.visible=false;
      for(const m of parts){m.material.dispose();m.geometry.dispose()}
      map.dispose();
      root.clear();
      root.removeFromParent();
    }
  };
}
