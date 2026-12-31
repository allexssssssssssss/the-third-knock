import {BufferGeometry,Color,Float32BufferAttribute,Vector3} from 'three';
import type {Quality} from '../contracts';
import {ease} from '../director/math';

const v=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const {cos,sin,PI}=Math;

// Work in millimetres on the bench, in the local frame of the carpenter's
// pinch. Keep the two faces, thin end grain and broken edge in one mesh.
class Strip{
  private readonly xyz:number[]=[];
  private readonly tint:number[]=[];
  private readonly triangles:number[]=[];
  vertex(p:Vector3,color:Color,value:number){
    this.xyz.push(.001*p.x,.001*p.y,.001*p.z);
    this.tint.push(color.r*value,color.g*value,color.b*value);
    return this.xyz.length/3-1;
  }
  quad(a:number,b:number,c:number,d:number){
    this.triangles.push(a,b,c,a,c,d);
  }
  edge(a:number,b:number,c:number,d:number,shade:number){
    const tint=new Color(0xf7cb80),first=this.xyz.length/3;
    for(const i of [a,b,c,d]){
      this.xyz.push(this.xyz[3*i],this.xyz[3*i+1],this.xyz[3*i+2]);
      this.tint.push(tint.r*shade,tint.g*shade,tint.b*shade);
    }
    this.quad(first,first+1,first+2,first+3);
  }
  finish(){
    // The geometric centre of mass assumes constant density per area of
    // ribbon. Offsetting the vertices here keeps the free spin off the tip.
    const g=new BufferGeometry(),p=new Float32BufferAttribute(this.xyz,3);
    const centre=v(),a=v(),b=v(),c=v(),d=v(),ab=v(),ac=v();
    let area=0;
    for(let i=0;i<this.triangles.length;i+=3){
      a.fromBufferAttribute(p,this.triangles[i]);
      b.fromBufferAttribute(p,this.triangles[i+1]);
      c.fromBufferAttribute(p,this.triangles[i+2]);
      const w=ab.subVectors(b,a).cross(ac.subVectors(c,a)).length();
      centre.addScaledVector(d.copy(a).add(b).add(c),w/3);area+=w;
    }
    centre.multiplyScalar(1/area);
    g.setAttribute('position',p);
    g.setAttribute('color',new Float32BufferAttribute(this.tint,3));
    g.setIndex(this.triangles);
    g.translate(-centre.x,-centre.y,-centre.z);
    g.computeVertexNormals();g.computeBoundingSphere();
    return {geometry:g,centre};
  }
}

// A long feather of sapwood held by its narrow end. The rise, reverse
// bend and changing radius follow one sheet, with an open centre.
export function planeCurl(quality:Quality){
  const high=quality==='high',stem=high?23:14,turn=high?106:67;
  const n=stem+turn,half=high?7:4,cols=2*half+1,sheet=new Strip();
  // The last millimetre rests in the actual pad contact, slightly off
  // the cord marker. The coarser finger has a different rounded section.
  const tip=high?v(-2.96,.957,2.76):v(-2.70,1.095,3.12);
  const normal=v(.034,.957,-.284).normalize(),along=v(-.58,-.213,-.79);
  along.addScaledVector(normal,-normal.dot(along)).normalize();
  const wide=v().crossVectors(normal,along);
  function centre(i:number){
    const u=Math.min(1,i/stem),t=Math.max(0,(i-stem)/turn),angle=11.14*t;
    const r=14.2-10.1*t*t*(2-t);
    const x=26.4*u+r*sin(angle);
    const y=2.3*ease(.24,.91,u)+14.2-r*cos(angle);
    const z=.9*ease(.32,1,u)+5.7*t+.33*sin(angle*1.65);
    const roll=.45;
    return tip.clone().addScaledVector(along,x)
      .addScaledVector(normal,y*cos(roll)-z*sin(roll))
      .addScaledVector(wide,y*sin(roll)+z*cos(roll));
  }
  const face=new Color(0xeab471),reverse=new Color(0xd19a58),lip=new Color(0xffdf9f);
  const bits:ReturnType<Strip['finish']>[]=[];
  const base=(i:number,side:number)=>i*2*cols+side*cols;
  for(let i=0;i<=n;i++){
    const u=i/stem,t=Math.max(0,(i-stem)/turn);
    const mid=centre(i),d=centre(i+1).sub(centre(i-1)).normalize();
    // The strip turns flat in the pinch. It twists back into the light
    // just beyond the fingertips before making its first full curl.
    const twist=ease(.17,.95,u)*(.45+.08*sin(4*PI*t)+.06*sin(u*3.2))
      +.80*ease(0,.17,u)*(1-ease(.33,.87,u));
    const across=wide.clone().multiplyScalar(cos(twist)).addScaledVector(normal,-sin(twist));
    across.addScaledVector(d,-across.dot(d)).normalize();
    const out=v().crossVectors(d,across);
    const swell=ease(.11,.87,u),tear=ease(.90,1,t);
    const width=1.27+ease(.092,.638,u)*(4.35+.46*sin(8*t+.28)+.18*sin(27*t)-2.34*tear);
    const buckle=swell*(.085*sin(i*.87)+.095*sin(i*1.93));
    for(let side=0;side<2;side++)for(let j=0;j<cols;j++){
      const cross=(j-half)/half,outer=Math.abs(cross),fine=sin(cross*18+.29*sin(10*t));
      const split=tear*(.68*sin(cross*6.4)+.27*sin(j*3.2));
      const ridge=.052*fine+.26*cross*cross+.42*ease(.76,1,cross);
      const stub=.092*ease(.018,.064,u)*(1-ease(.105,.22,u));
      const halfThickness=(high?.166:.216)+stub+swell*(.034*sin(t*24)-.051*outer-.036*tear);
      const p=mid.clone().addScaledVector(across,width*cross+buckle*outer)
        .addScaledVector(out,swell*ridge+(side?-1:1)*halfThickness)
        .addScaledVector(d,split);
      const edge=outer>.98,grain=.90+.091*fine+.057*sin(11*cross+1.9*t)+.045*sin(t*28);
      const value=grain*(1.13-.13*swell)*(1-.33*t*t)*(edge?1.095:1);
      const id=sheet.vertex(p,edge?lip:side?reverse:face,value);
      if(i>0&&j>0){
        const a=id-2*cols-1,b=id-1,c=id,e=id-2*cols;
        if(side)sheet.quad(a,e,c,b);else sheet.quad(a,b,c,e);
      }
      if(!side&&j===0&&(i===stem-2||i===stem+Math.round(.22*turn)||
        (high&&i===stem+Math.round(.63*turn))))
        bits.push(flake(p,d,across,out,bits.length));
    }
  }
  for(let i=1;i<=n;i++){
    const a=base(i-1,0),b=base(i,0),k=cols-1;
    sheet.edge(a,a+cols,b+cols,b,.99);
    sheet.edge(b+k,b+k+cols,a+k+cols,a+k,1.08);
  }
  for(let j=0;j<cols-1;j++){
    const a=base(0,0)+j,b=base(n,0)+j;
    sheet.edge(a+1,a+1+cols,a+cols,a,.95);
    sheet.edge(b,b+cols,b+1+cols,b+1,.89);
  }
  return [sheet.finish(),...bits];
}

// A few slivers still clinging to the torn edge before the release.
function flake(origin:Vector3,d:Vector3,w:Vector3,h:Vector3,i:number){
  const f=new Strip(),honey=new Color(0xeab270);
  for(let side=0;side<2;side++)for(const [a,b,c] of [[0,0,0],[1.64,-.42,.14],[3.46-.49*i,-1.62,.76],[-.36,-.79,.27]])
    f.vertex(origin.clone().addScaledVector(d,a).addScaledVector(w,b).addScaledVector(h,c-.115*side),honey,.91+.27*c-.13*side);
  f.quad(3,2,1,0);f.quad(4,5,6,7);
  for(let k=0;k<4;k++)f.edge(k,(k+1)%4,(k+1)%4+4,k+4,.91);
  return f.finish();
}
