import {SITE,type XYZ} from '../contracts';

// Every pile has three columns, four rows and a pair of oak spacers per row.
// Numbers increase upwards, reading across the exposed ends.
export const racks=[
 [-4.1,6.2,0],[-4.1,11.4,0],[1.6,12.2,Math.PI*.5],[2.5,4.2,.03]
] as const;
export const member=[.44,.32,3.9] as const;
export function yardPoint(n:number,x:number,y:number,z:number):XYZ{
 const [ox,oz,r]=racks[n];
 return [ox+x*Math.cos(r)+z*Math.sin(r),SITE.floor+y,oz+z*Math.cos(r)-x*Math.sin(r)]
}
export function pileCentre(n:number,index:number):XYZ{
 return yardPoint(n,(index%3-1)*.54,.14+.39*Math.floor(index/3)+member[1]/2,0)
}
export function spacers(){
 const pieces:{dims:XYZ,pos:XYZ,yaw:number}[]=[];
 for(const [n,[,,yaw]] of racks.entries()){
  for(const z of [-1.36,1.36]){
   pieces.push({dims:[1.9,.14,.24],pos:yardPoint(n,0,.07,z),yaw});
   for(let i=0;i<3;i++){
    pieces.push({dims:[1.85,.07,.13],pos:yardPoint(n,0,.495+.39*i,z),yaw})
   }
  }
 }
 return pieces
}
