import {BufferGeometry, Color, Float32BufferAttribute, Vector3} from 'three';

export const tau = 2*Math.PI;
export const tint = (hex:number) => new Color(hex);
export const wool = tint(0x445968);
export const vec = (x=0,y=0,z=0) => new Vector3(x,y,z);

/** Indexed panels. Neighbouring rings share normals, including across the back. */
export class Piece {
  readonly xyz:number[]=[];
  readonly rgb:number[]=[];
  readonly index:number[]=[];
  put(x:number,y:number,z:number,c:Color,t=1){
    this.rgb.push(c.r*t,c.g*t,c.b*t);
    this.xyz.push(x,y,z);
    return this.xyz.length/3-1;
  }
  point(i:number){return vec().fromArray(this.xyz,3*i)}
  quad(a:number,b:number,c:number,d:number,flip=false){
    if(flip)this.index.push(a,c,b,b,c,d);
    else this.index.push(a,b,c,b,d,c);
  }
  /** Surface going up the y axis, from positive x around towards positive z. */
  join(start:number,segments:number,rows:number,open=false,flip=false){
    for(let j=0;j<rows-1;j++)for(let i=0;i<segments-(open?1:0);i++){
      const a=start+j*segments+i,b=a+(i+1)%segments-i;
      this.quad(a,a+segments,b,b+segments,flip);
    }
  }
  geometry(){
    const g=new BufferGeometry();
    g.setIndex(this.index);
    g.setAttribute('position',new Float32BufferAttribute(this.xyz,3));
    g.setAttribute('color',new Float32BufferAttribute(this.rgb,3));
    g.computeVertexNormals();
    return g;
  }
}
