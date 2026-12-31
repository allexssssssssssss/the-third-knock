import {BufferGeometry, Float32BufferAttribute, Vector3} from 'three';
import type {Quality} from '../contracts';

const circle=2*Math.PI;
type Section=[height:number, radius:number, finish:number];
type Station=[x:number, y:number, z:number, radius:number];

/** One indexed skin per material. The seam shares its vertices. A single
 * vertex at a pole avoids a row of zero-area triangles on the axis. */
class Skin {
 private positions:number[]=[];
 private normals:number[]=[];
 private uv:number[]=[];
 private finish:number[]=[];
 private elements:number[]=[];
 strip(sides:number,rows:number,at:(row:number,a:number)=>Vector3,paint:(row:number)=>number,poles=false){
  let start=0,previous=0;
  for(let j=0;j<rows;j++){
   const count=poles&&(j===0||j===rows-1)?1:sides;
   const next=this.finish.length;
   for(let i=0;i<count;i++){
    const a=circle*i/sides,p=at(j,a);
    // Profile tangents, not area-weighted caps. The broad interior of the
    // shade must not bend the normals back through its narrow glass rim.
    const across=at(j,a+circle/sides).sub(at(j,a-circle/sides));
    const up=at(Math.min(j+1,rows-1),a).sub(p).normalize();
    const down=at(Math.max(j-1,0),a).sub(p).normalize();
    let normal=across.cross(up.sub(down)).normalize();
    if(count===1){
     const k=j===0?1:rows-2;
     normal=at(k,0).sub(at(k,Math.PI)).cross(at(k,Math.PI/2).sub(at(k,1.5*Math.PI))).normalize();
     if(!j)normal.negate()
    }
    this.normals.push(normal.x,normal.y,normal.z);
    this.positions.push(p.x,p.y,p.z);
    this.uv.push(p.x*3+p.z*.8,p.y*3+p.z*1.7);
    this.finish.push(paint(j))
   }
   if(j)for(let i=0;i<sides;i++){
    const a=start+i%previous,b=start+(i+1)%previous;
    const c=next+i%count,d=next+(i+1)%count;
    if(a!==b)this.elements.push(a,b,c);
    if(c!==d)this.elements.push(c,b,d)
   }
   start=next;previous=count
  }
 }
 turn(x:number,z:number,n:number,profile:Section[]){
  this.strip(n,profile.length,(j,a)=>{
   const [y,r]=profile[j];
   if(n%4===2)a+=Math.PI/n;
   return new Vector3(x+r*Math.sin(a),y,z+r*Math.cos(a))
  },j=>profile[j][2],true)
 }
 // Circular section along a curving stem, tapering into the cup.
 stem(side:number,n:number,stations:Station[]){
  const points=stations.map(([x,y,z])=>new Vector3(side*x,y,z));
  const tangent=points.map((_,i)=>points[Math.min(points.length-1,i+1)].clone().sub(points[Math.max(0,i-1)]).normalize());
  const front=new Vector3(0,0,1);
  const u=tangent.map(t=>t.clone().cross(front).normalize());
  const v=tangent.map((t,i)=>u[i].clone().cross(t));
  this.strip(n,points.length,(j,a)=>{
   const r=stations[j][3];
   return points[j].clone().addScaledVector(u[j],r*Math.sin(a)).addScaledVector(v[j],r*Math.cos(a))
  },j=>j===0?.34:j===points.length-1?.63:1)
 }
 geometry(){
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(this.positions,3));
  g.setAttribute('uv',new Float32BufferAttribute(this.uv,2));
  g.setAttribute('polish',new Float32BufferAttribute(this.finish,1));
  g.setIndex(this.elements);
  g.setAttribute('normal',new Float32BufferAttribute(this.normals,3));
  g.computeBoundingBox();g.computeBoundingSphere();
  return g
 }
}

/** A stage interpretation. Original registration at the column, centres
 * of the two shades and arm projection all remain in the old local frame. */
export function shape(quality:Quality){
 const high=quality==='high', brass=new Skin(),glass=new Skin();
 // Shield with a raised moulding and a recessed field behind the rosette.
 const plate:Section[]=high?[
  [-.021,0,.3],[-.021,.98,.44],[.003,1,1.3],[.011,.9,1.2],[.005,.77,.24],[.021,.54,.52],[.03,0,.37]
 ]:[
  [-.021,0,.3],[-.021,.98,.44],[.007,1,1.2],[.006,.75,.32],[.03,0,.37]
 ];
 brass.strip(high?12:10,plate.length,(j,a)=>{
  const [z,r]=plate[j],s=Math.sin(a),c=-Math.cos(a);
  return new Vector3(r*s*(.058+.007*Math.cos(6*a)),r*c*(.096+.064*c**12),z)
 },j=>plate[j][2],true);
 // The actual fluted shafts are ~84 mm behind the origin. A short
 // tenon closes that distance, continuing into a turned projecting boss.
 const boss:Section[]=[
  [-.098,0,.35],[-.098,.023,.34],[.016,.036,.68],
  [.037,.041,1.4],[.054,.024,.37],[.092,.036,.78],[.109,.026,1.08],[.128,0,.38]
 ];
 brass.strip(high?7:5,boss.length,(j,a)=>{
  const [z,r]=boss[j];
  return new Vector3(r*Math.sin(a),-r*Math.cos(a),z)
 },j=>boss[j][2],true);
 const arm:Station[]=high?[
  [.011,-.005,.087,.014],[.035,-.034,.11,.01],[.068,-.052,.137,.0085],
  [.1,-.056,.158,.008],[.129,-.049,.177,.008],[.15,-.035,.188,.0085],
  [.164,-.014,.193,.009],[.167,.009,.194,.009],[.159,.038,.191,.008],[.155,.065,.19,.014]
 ]:[
  [.011,-.005,.087,.014],[.054,-.045,.127,.009],[.099,-.056,.157,.008],
  [.14,-.043,.182,.009],[.165,-.012,.194,.009],[.163,.024,.193,.009],[.155,.065,.19,.014]
 ];
 const cup:Section[]=high?[
  [.051,0,.48],[.061,.023,1.22],[.071,.016,.43],[.081,.029,.74],[.095,.055,1.1],
  [.104,.041,.36],[.12,.044,1.33],[.12,0,.38]
 ]:[
  [.051,0,.47],[.065,.024,1.18],[.075,.017,.38],[.097,.056,1.05],
  [.104,.041,.36],[.12,.044,1.3],[.12,0,.35]
 ];
 const shade:Section[]=high?[
  [.116,0,.17],[.116,.031,.31],[.133,.045,.58],[.163,.063,1],[.19,.065,1.1],
  [.226,.05,.97],[.247,.05,.75],[.263,.067,.88],[.263,.058,.64],[.225,0,.77]
 ]:[
  [.116,0,.17],[.116,.031,.31],[.155,.06,.93],[.192,.065,1.1],[.238,.049,.79],
  [.263,.065,.88],[.263,.055,.65],[.236,0,1]
 ];
 for(const side of [-1,1]){
  brass.stem(side,high?5:4,arm);
  brass.turn(side*.155,.19,high?7:5,cup);
  glass.turn(side*.155,.19,high?8:6,shade)
 }
 return {brackets:brass.geometry(),globes:glass.geometry()}
}
