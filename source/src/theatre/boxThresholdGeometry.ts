import {BufferGeometry, Float32BufferAttribute} from 'three';
import {createBoxGeometryAt as block, mergeNormalized} from './geometry';

// The loge and the acoustic wall are merged batches. During an inspection
// they keep their draw calls, material bindings and shadows. The source
// geometry (including the openings made on the ground floor) is read only.
type Plane = readonly [axis:0|1|2, limit:number, sense:1|-1];
type Vertex = number[]; // position, normal, UV
function subtract(source:BufferGeometry, planes:Plane[]) {
  const p=source.getAttribute('position'), n=source.getAttribute('normal'), uv=source.getAttribute('uv');
  const idx=source.index?.array;
  const vertex=(i:number):Vertex=>{
    const j=idx?.[i]??i;
    return [p.getX(j),p.getY(j),p.getZ(j),n.getX(j),n.getY(j),n.getZ(j),uv.getX(j),uv.getY(j)];
  };
  const positions:number[]=[],normals:number[]=[],texels:number[]=[];
  let start=Infinity,end=-Infinity;
  const emit=(v:Vertex)=>{
    positions.push(v[0],v[1],v[2]);normals.push(v[3],v[4],v[5]);texels.push(v[6],v[7]);
  };
  for(let i=0;i<(idx?.length??p.count);i+=3){
    const a=vertex(i),b=vertex(i+1),c=vertex(i+2);
    if(planes.some(([k,h,s])=>(a[k]-h)*s<0&&(b[k]-h)*s<0&&(c[k]-h)*s<0)){
      emit(a);emit(b);emit(c);continue;
    }
    // Split each triangle into disjoint exterior polygons and an interior
    // remainder. Carry normals and UVs through every inserted vertex.
    let rest=[a,b,c];
    for(const [k,h,s] of planes){
      const outside:Vertex[]=[],inside:Vertex[]=[];
      let prev=rest[rest.length-1],u=(prev[k]-h)*s;
      for(const now of rest){
        const v=(now[k]-h)*s;
        if(u*v<0){
          const cross=prev.map((x,j)=>x+(now[j]-x)*u/(u-v));
          outside.push(cross);inside.push(cross);
        }
        if(v<=0)outside.push(now);
        if(v>=0)inside.push(now);
        prev=now;u=v;
      }
      for(let j=2;j<outside.length;j++){
        emit(outside[0]);emit(outside[j-1]);emit(outside[j]);
      }
      rest=inside;
      if(rest.length<3)break;
    }
    for(const v of rest){start=Math.min(start,v[2]);end=Math.max(end,v[2]);}
  }
  const cut=new BufferGeometry();
  cut.setAttribute('position',new Float32BufferAttribute(positions,3));
  cut.setAttribute('normal',new Float32BufferAttribute(normals,3));
  cut.setAttribute('uv',new Float32BufferAttribute(texels,2));
  return {cut,start,end};
}

// Recess the back of the neighbouring boxes only where the straight A13
// corridor would meet the curved wall. The chord ends differ at each LOD.
// Turn the lining back over the slab edges to seal both horizontal joints.
const low=3.086, high=6.094, face=9.339;
function lining(source:BufferGeometry) {
  const {cut,start,end}=subtract(source,[[0,face,1],[2,1.49,1],[2,16.31,-1],[1,low,1],[1,high,-1]]);
  const panel=(z0:number,z1:number,y0:number)=>
    block(.010,high-y0,z1-z0,face,(high+y0)/2,(z0+z1)/2);
  return mergeNormalized([
    cut,panel(start-.002,4.813,low),panel(5.687,end+.002,low),panel(4.813,5.687,5.164),
    block(.24,.012,end-start+.004,9.454,low+.004,(start+end)/2),
    block(.24,.012,end-start+.004,9.454,high-.004,(start+end)/2)
  ]);
}

// A charred return at z≈8.07 rises through several floors. Its outer
// 21 cm would project through the next closed door, behind the visitor.
// Recess that strip only in the thickness of this storey. The intact
// lining, floor and soffit cover the three cut surfaces.
export function recessBoxPier(source:BufferGeometry){
  const {cut}=subtract(source,[[0,face-.009,1],[2,7.78,1],[2,8.35,-1],[1,low,1],[1,high,-1]]);
  cut.computeBoundingBox();cut.computeBoundingSphere();
  return cut;
}

// Invented joinery. The existing 82 cm casing is retained around a deep
// oak reveal. Its inner faces end exactly at x=9.35. Leave the door, hinge,
// lockset and the corridor side of the trim to A13.
function dressing(brass:boolean) {
  const parts:BufferGeometry[]=[];
  for(const sign of [-1,1]){
    const at=(d:number)=>5.25+sign*d;
    if(brass){
      parts.push(block(.006,2.095,.008,9.202,4.165,at(.457)));
      parts.push(block(.005,.008,.071,9.194,3.313,at(.458)));
    }else{
      parts.push(block(.135,2.04,.042,9.2825,4.12,at(.431)));
      parts.push(block(.031,2.088,.076,9.218,4.144,at(.458)));
      parts.push(block(.019,2.122,.019,9.209,4.161,at(.501),0,Math.PI/4));
      parts.push(block(.037,.199,.090,9.214,3.1995,at(.457)));
      parts.push(block(.044,.026,.096,9.212,3.313,at(.46)));
    }
  }
  if(brass){
    parts.push(block(.006,.008,.922,9.202,5.187,5.25));
    // Protect the carpet edge. The original beam already forms the sill.
    parts.push(block(.014,.005,.91,9.138,3.115,5.25));
  }else{
    parts.push(block(.135,.060,.904,9.2825,5.17,5.25));
    parts.push(block(.031,.071,.992,9.218,5.1905,5.25));
    parts.push(block(.019,.019,1.022,9.209,5.228,5.25,0,0,Math.PI/4));
    // Short bevel runs down from the 16 mm pile to y=3.10 before the jamb.
    const bevel=block(.065,.020,.91,9.1745,3.099,5.25);
    const p=bevel.getAttribute('position');
    for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)-.016*(p.getX(i)-9.1745)/.065);
    bevel.computeVertexNormals();parts.push(bevel);
  }
  return parts;
}

export function thresholdGeometry(name:string,source:BufferGeometry) {
  if(name==='auditorium_outer_shell')return lining(source);
  if(name==='hero_box_remnant'){
    // Only the end of the structural deck projects beyond x=9.35.
    // It would share 70 mm of coplanar surface with the A13 saddle.
    const deck=source.clone(),pos=deck.getAttribute('position');
    for(let i=0;i<pos.count;i++)if(pos.getX(i)>9.35)pos.setX(i,9.35);
    deck.computeBoundingBox();deck.computeBoundingSphere();
    return deck;
  }
  // A slightly wider rebate is hidden under the solid casing on each side.
  const {cut}=subtract(source,[[0,9.142,1],[2,4.80,1],[2,5.70,-1],[1,5.166,-1]]);
  if(name==='hero_box_velvet'){
    // Tuck the existing side-wall upholstery inside the new backing.
    const pos=cut.getAttribute('position');
    for(let i=0;i<pos.count;i++)if(pos.getX(i)>9.332)pos.setX(i,9.332);
    cut.computeBoundingBox();cut.computeBoundingSphere();
    return cut;
  }
  return mergeNormalized([cut,...dressing(name==='hero_box_gilt')]);
}
