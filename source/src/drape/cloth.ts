import {BufferGeometry,BufferAttribute,DynamicDrawUsage,Mesh,MeshStandardMaterial,MeshPhysicalMaterial,DoubleSide} from 'three';
import {wovenVelvet} from '../surfaces/velvet';
import {finishSilk} from './surface';
import {brocade} from './brocade';

const {PI,sin,cos,abs,min,max,pow}=Math;
const tau=2*PI;
export const clamp=(v:number)=>max(0,min(1,v));
export function ease(v:number){const t=clamp(v);return t*t*(3-2*t)}
export const head=13.94;
export const travel=9.72;
export const span=6.65;
export const pitch=span/3;
export function bottom(x:number,open:number,time:number){
  // The travelling lines pass through rings at each pickup. The fabric
  // midway between lines settles later, hanging in weighted lobes.
  const lobe=sin(PI*x/pitch)**2;
  const motion=open*(1-open);
  return .055+travel*open-lobe*(.55*open+1.23*motion)+
    motion*(.148*sin(time*3.7+x*1.06)+.082*sin(time*2.6-x*2.6));
}
function rag(x:number){
  return .48+.18*sin(x*4.61)+.12*cos(x*10.94)+.10*sin(x*34.71)+.09*cos(x*52.8);
}
function charHeight(x:number,burn:number){
  const reach=1/(1+.28*(x+2.3)**2);
  return clamp(burn*(.32+rag(x)*.64+reach*.73)+ease((burn-.72)/.28));
}

type Strip={offset:number;n:number;m:number;kind:'drop'|'wing'|'crown'|'swag';sign:number;folds?:Float64Array};
class Silk{
  readonly geometry=new BufferGeometry();
  readonly xyz:BufferAttribute;
  readonly uv:BufferAttribute;
  readonly colour:BufferAttribute;
  constructor(count:number,index:number[]){
    const attr=(size:number)=>new BufferAttribute(new Float32Array(size*count),size).setUsage(DynamicDrawUsage);
    this.xyz=attr(3);this.uv=attr(2);this.colour=attr(3);
    this.geometry.setAttribute('position',this.xyz);
    this.geometry.setAttribute('color',this.colour);
    this.geometry.setAttribute('uv',this.uv);
    this.geometry.setIndex(index);
  }
  end(cached:boolean){
    this.xyz.needsUpdate=this.colour.needsUpdate=this.uv.needsUpdate=true;
    if(cached)return finishSilk(this.geometry);
    this.geometry.computeVertexNormals();this.geometry.computeBoundingSphere();this.geometry.computeBoundingBox();
  }
}
export function makeCloth(high:boolean,cached=false){
  let count=0;
  const ids:number[]=[],strips:Strip[]=[];
  function sheet(kind:Strip['kind'],n:number,m:number,sign=1){
    const offset=count;
    strips.push({kind,n,m,sign,offset});
    for(let j=0;j<m;j++)for(let i=0;i<n;i++){
      const a=offset+j*(n+1)+i,b=a+n+1;
      ids.push(a,a+1,b,b,a+1,b+1);
    }
    count+=(n+1)*(m+1);
  }
  sheet('drop',high?204:120,high?76:44);
  for(const s of [-1,1])sheet('wing',high?36:22,high?62:38,s);
  sheet('crown',high?168:96,high?46:26);
  sheet('swag',high?156:96,high?23:14);
  const drop=strips[0],bw=high?4:2;
  const bands=[1,2].map(i=>{
    const offset=count,col=drop.n*i/3-bw/2;
    for(let j=0;j<drop.m;j++)for(let k=0;k<bw;k++){
      const a=offset+j*(bw+1)+k,b=a+bw+1;
      ids.push(a,a+1,b,b,a+1,b+1);
    }
    count+=(drop.m+1)*(bw+1);
    return {offset,col};
  });
  const silk=new Silk(count,ids);
  const warp=new BufferAttribute(new Float32Array(count*2),2).setUsage(DynamicDrawUsage);
  silk.geometry.setAttribute('warp',warp);
  // Keep each valance on its own warp. Inferring the layer from world Y
  // would attach a sagging festoon to the heading directly behind it.
  const band=new Uint8Array(count).fill(5);
  const layer=(kind:Strip['kind'])=>kind==='wing'?6:kind==='crown'?7:kind==='swag'?8:5;
  for(const s of strips)band.fill(layer(s.kind),s.offset,s.offset+(s.n+1)*(s.m+1));
  silk.geometry.setAttribute('loomBand',new BufferAttribute(band,1));
  const textile=new MeshPhysicalMaterial({map:brocade(high),side:DoubleSide,vertexColors:true,
    roughness:.83,specularIntensity:.18,sheen:.23,sheenColor:0x962237,sheenRoughness:.8});
  textile.name='grand_cut_velvet';wovenVelvet(textile);
  const cloth=new Mesh(silk.geometry,textile);cloth.name='grand_pleated_drop_and_fixed_returns';
  const trim=new MeshStandardMaterial({side:DoubleSide,vertexColors:true,roughness:.43,metalness:.29});
  trim.name='grand_bullion';
  const strands:number[]=[];
  const edges=strips.filter(s=>s.kind!=='wing');
  const mult=high?3:2;
  for(const s of edges)for(let i=0;i<s.n*mult;i++){
    const k=strands.length/6*4;strands.push(k,k+1,k+2,k+2,k+1,k+3);
  }
  const edge=new Silk(strands.length/6*4,strands);
  const border=new Uint8Array(strands.length/6*4);
  let cursor=0;
  for(const s of edges){
    const end=cursor+s.n*mult*4;
    border.fill(layer(s.kind),cursor,end);cursor=end;
  }
  edge.geometry.setAttribute('loomBand',new BufferAttribute(border,1));
  const fringe=new Mesh(edge.geometry,trim);fringe.name='grand_hanging_fringe';
  const gold=[1,.55,.127];

  function sew(s:Strip,open:number,time:number,burn:number,soot:number,loss:number){
    const {kind,n,m,offset,sign}=s;
    const move=open*(1-open);
    const flutter=move+.16*soot;
    const b=kind==='drop'?burn:kind==='wing'?ease((burn-.16)/.84):ease((burn-.36)/.64);
    // A raised, unburnt strip has a fixed weave. Keep just its time-independent
    // terms in double precision. Wind, soot and the embroidered hem are still
    // sampled at the actual time on either side, in either direction.
    const still=cached&&open===1&&b===0;
    const saved=still?s.folds:undefined;
    const record=still&&!saved?new Float64Array(7*(n+1)*(m+1)):undefined;
    let atFold=0;
    for(let i=0;i<=n;i++){
      const u=i/n,at=offset+i;
      const x0=(2*u-1)*span;
      const x=kind==='wing'?sign*(4.65+u*2.19):x0;
      const width=kind==='drop'?2*pitch:3.94;
      const lobe=.5+.5*cos(tau*x/width);
      const bow=pow(max(0,lobe),.43);
      const ripple=sin(9.2*x+.32*sin(5*x));
      const tear=charHeight(x,b);
      const lift=kind==='drop'?bottom(x,open,time):0;
      const scallop=kind==='crown'?10.96-.96*bow:9.64-1.05*bow;
      const low=kind==='drop'?lift:kind==='wing'?.051:scallop;
      // Keep the heading fixed. Below a lost tie, adjacent folds carry very
      // different lengths of velvet. A deep fold can hang past a burnt one.
      const side=kind==='wing',strip=loss>0?ease((loss-(x>0?1.03:0)-(side?0:1.8))/4.37):0;
      const droop=strip*(.26+.53*rag(x)+.31*bow)*(side?.89:kind==='swag'?1.38:.72);
      const slope=side?-.27*sign:.083*sin(2.85*x);
      const highY=kind==='swag'?10.11:kind==='crown'?14.3:head;
      for(let j=0;j<=m;j++){
        const k=at+j*(n+1);
        // Reparameterise the surviving cloth above the burn front.
        const v=tear+(1-tear)*j/m;
        const loose=1-v;
        let y:number,z:number,tone:number,tu:number,tv:number,drift:number,pleat:number;
        if(saved){
          y=saved[atFold++];z=saved[atFold++];tone=saved[atFold++];
          tu=saved[atFold++];tv=saved[atFold++];drift=saved[atFold++];pleat=saved[atFold++]
        }else{
          y=low+(highY-low)*v;tu=10*u;tv=(highY-low)*v/1.04;
          drift=pleat=0;
          if(kind==='drop'){
            // Fine warp pleats cross wider festoons. Their collected depth
            // increases as the distance from the batten to the hem shortens.
            const tuck=sin(PI*v);
            const a=tau*(12.7*u+.068*sin(15*u+5*v)+.066*sin(6*v-33*u)+.08*sin(4*v+4*x));
            const p=cos(a*2+.6*sin(a)+.21*sin(5*v+x))*.63+sin(a)*.34;
            const q=tau*(6.75*v+bow*(.35+.39*v)+.08*sin(13*u));
            const sag=bow*tuck;
            const gather=(.162+.107*open)*sag;
            z=-2.095+(.176+.064*loose)*p+gather*(cos(q)+.225*sin(2*q));
            pleat=.026*sin(19*x+v*11)*tuck;
            drift=.048*sin(x*3+5*v)*tuck;
            y+=.088*tuck*bow*sin(q);
            tone=(.59+.298*p+.205*cos(q)*sag)*(.68+.32*ease(9.66-y))*(1-.46*ease((abs(x)-4.36)/1.7));
            tone*=1-.53*Math.exp(-.34*(x*x+(y-4)**2));
            // Keep the embroidery's physical width as the surplus cloth
            // gathers. Extra thin gold-edged drops echo the columns of the print.
            tu=u*12;
            tv=(y-low)/1.07;
          }else if(kind==='wing'){
            const knot=Math.exp(-((v-.347)**2)/.018);
            const inner=4.44+.96*knot+.215*open*(1-knot)-.28*sin(PI*v)+.19*cos(5*v);
            const a=tau*(4.63*u+.22*sin(4.9*v)+.1*cos(9*v+u*5)+.077*sin(4*u+v*26));
            const p=.78*cos(a)+.22*cos(2*a+.43);
            drift=inner+(6.83-inner)*u;
            // Compress the returns where they run behind the valance.
            const under=ease((y-8.4)/1.53);
            z=-1.315-.032*under+(1-.62*under)*((.204-.115*knot)*p+.049*sin(10*v+u*4));
            // Dress the lower stage-right return towards the auditorium.
            // Keep the fire watch clear of velvet on both bills. The tie,
            // moving grand curtain and separate fire barrier stay fixed.
            if(sign>0)z+=.43*ease((drift-4.8)/.7)*(1-ease((y-2.1)/1.6));
            tu=y*1.32;tv=u*6.2;
            tone=(.61+.33*p-.18*knot)*(.9-.28*u);
          }else{
            const crown=kind==='crown';
            const phase=tau*((crown?4.34:2.45)*v+.12*bow*sin(4*v)+.052*ripple);
            const p=.78*sin(phase)+.22*sin(2*phase-.8);
            y+=.045*ripple*sin(PI*v);
            z=(crown?-1.01:-.849)+(.066+.088*bow)*p+.045*ripple;
            // Turn the selvage towards the back of the jamb. This closes the
            // oblique sightline along the valance from the front of the pit.
            const lip=ease((abs(x)-6.07)/.58);
            z+=lip*((crown?-.755:-.69)-z);
            tone=(crown?.8:.67)+.27*p+.09*ripple-.14*ease((abs(x)-5.1)/1.1);
            tu=14*u;tv=(y-low)/(crown?.58:.39);
          }
          if(record){
            record[atFold++]=y;record[atFold++]=z;record[atFold++]=tone;
            record[atFold++]=tu;record[atFold++]=tv;record[atFold++]=drift;record[atFold++]=pleat
          }
        }
        let px=x;
        if(kind==='drop'){
          z+=.075*flutter*sin(time*3.2+2.3*x+6*v)*loose+pleat;
          px+=drift+.037*flutter*sin(4*v+time+x)*loose
        }else if(kind==='wing'){
          px=sign*(drift+.026*flutter*loose*sin(6*v+time))
        }
        if(droop>0){
          // A slack length bends under its own weight. Fade the lateral
          // release toward the fixed jamb, and keep the toe on the rake.
          const pull=droop*loose;
          px+=pull*slope*(side?1-u:1);
          y-=min(max(0,y-.051),pull*(side?ease(y/3):1));
        }
        const rim=1-ease((v-tear)*19);
        const dark=(1-.92*soot)*(1-.93*rim*ease(b*9))*(1-.59*tear);
        const light=max(.004,tone*dark);
        silk.xyz.setXYZ(k,px,y-z/24*max(0,1-y),z);
        silk.uv.setXY(k,tu,min(.91,tv));
        warp.setXY(k,kind==='wing'?2.72*u:10.72*u,v*(kind==='drop'||kind==='wing'?10.5:kind==='crown'?3.4:1.18));
        silk.colour.setXYZ(k,light,light*(1-.55*soot),light*(1-.56*soot));
      }
    }
    if(record)s.folds=record
  }
  function embroider(open:number,time:number,burn:number,soot:number){
    let k=0;
    for(const {kind,offset,n} of edges){
      const main=kind==='drop';
      const shade=(1-soot*.96)*(1-ease((burn-(main?0:.33))/.15));
      for(let i=0;i<n*mult;i++){
        const j=offset+Math.floor(i/mult),f=(i%mult+.5)/mult;
        const pos=silk.xyz;
        const x=(1-f)*pos.getX(j)+f*pos.getX(j+1);
        const y=(1-f)*pos.getY(j)+f*pos.getY(j+1);
        const z=(1-f)*pos.getZ(j)+f*pos.getZ(j+1)+.012;
        const taper=1-ease((burn-(main?0:.33))/.13);
        const h=(main?.221:.151)*(.88+.13*cos(i*2.12)+.09*cos(i*.6))*taper;
        const lag=main?open*(1-open)*.17*sin(time*4+x*.78):0;
        const w=(span/n/mult)*.89;
        const depth=(pos.getZ(j+1)-pos.getZ(j))*.445/mult;
        for(let t=0;t<4;t++){
          const tip=t>1,side=t%2===0?-1:1;
          const light=shade*(tip?.66:1.08)*(.88+.19*cos(4.3*i));
          const tz=z+side*depth*(tip?.63:1)+(tip?.012*cos(i):0);
          edge.xyz.setXYZ(k,x+side*w*(tip?.78:1)+(tip?lag:0),tip?max(.009-tz/24,y-h):y+.023,tz);
          edge.colour.setXYZ(k++,gold[0]*light,gold[1]*light,gold[2]*light);
        }
      }
    }
  }
  // Each orphrey shares its underlying pleats with the drop. Separate UVs
  // turn the embroidered repeat through 90 degrees without smearing its edge.
  function orphreys(){
    const p=silk.xyz,c=silk.colour;
    for(const {offset,col} of bands){
      for(let j=0;j<=drop.m;j++)for(let i=0;i<=bw;i++){
        const a=col+i+j*(drop.n+1),k=offset+j*(bw+1);
        const b=k+i,y=p.getY(a);
        p.setXYZ(b,p.getX(a),y,p.getZ(a)+.01);
        silk.uv.setXY(b,y*1.55,i/bw*.74);
        c.copyAt(b,c,a);warp.copyAt(b,warp,a);
      }
    }
  }
  function hem(line:number,axis:number){
    return silk.xyz.array[3*(line*drop.n/6)+axis];
  }
  function set(open:number,time:number,burn:number,soot:number,loss=0){
    for(const s of strips)sew(s,open,time,burn,soot,loss);
    orphreys();warp.needsUpdate=true;silk.end(cached);
    embroider(open,time,burn,soot);edge.end(cached);
    fringe.visible=burn<.465;
  }
  return {cloth,fringe,set,hem};
}
