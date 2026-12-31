import {BufferAttribute,Vector3,type BufferGeometry} from 'three';
import {ease} from '../director/math';

// Keep the performers' animated skeleton, book, grip and gaze drivers.
// Remodel their existing head batches in the local, unposed frame (mm).
export const openProfile=13*Math.PI/180;
const g=(x:number)=>Math.exp(-x*x);
export function reshape(source:BufferGeometry,her:boolean){
 const geo=source.clone();
 const p=geo.getAttribute('position'),uv=geo.getAttribute('uv'),c=geo.getAttribute('color');
 const part=new BufferAttribute(new Float32Array(p.count),1);
 // The first complete UV patch is the cranium. On both details the
 // first 2..3 patch is the crown, followed by its swept locks.
 let end=0;
 while(end<p.count&&!(uv.getX(end)===1&&uv.getY(end)===1))end++;
 let crown=end+1;
 while(crown<p.count&&(uv.getX(crown)<2||uv.getX(crown)>3))crown++;
 if(crown===p.count)throw Error('Missing rehearsal portrait stations');
 let n=1;
 while(n<end&&uv.getX(n)!==1)n++;
 const turn=her?openProfile:0;
 for(let i=0;i<p.count;i++){
  let x=p.getX(i)*1000,y=p.getY(i)*1000,z=p.getZ(i)*1000;
  const u=uv.getX(i),v=uv.getY(i),r=c.getX(i),green=c.getY(i);
  const s=Math.sign(x),a=Math.abs(x),skull=i<=end,cap=i>=crown;
  const eye=u>10;
  const lip=!skull&&!cap&&z>79&&y< -52&&y> -67&&a<25&&r>.08&&green<r*.24;
  const brow=!skull&&!cap&&!eye&&r<.14&&y>9&&y<28&&z>60;
  const moustache=!her&&!skull&&!cap&&y< -38&&z>80&&u===0&&v===0&&r<.15;
  let id=eye?2*s:lip?3:brow?4:moustache?5:cap||u>=4&&u<=5||skull&&r<.075?1:0;
  if(cap&&r>.20)id=6; // pins
  if(skull){
   // The old jaw changed width at a single station. Continue the
   // cheek into the jaw below the ear, keeping the angle of the chin.
   if(her){
    if(y< -42)x/=.94;
    x*=1-.067*ease(-25,-84,y);
    z-=3.4*g(x/10)*g((y+26)/11);
    z+=1.13*g((a-10)/4.5)*g((y+31)/5);
    z-=2.6*g((y+91)/13)*ease(44,79,z);
   }else{
    z-=1.7*g(x/9.6)*g((y+25)/9);
    z+=.95*g((a-38)/14)*g((y+16)/15);
   }
   if(her&&z>12&&y>24&&y<75){
    // At the exposed temple the painted scalp used to jump by one
    // whole 19 mm station. Feather the part along the curved hairline.
    const line=59-29*(a/61)**2+1.6*Math.sin(x*.17);
    const hair=ease(-12,10,y-line);
    c.setXYZ(i,.817-.77*hair,.385-.371*hair,.227-.214*hair);
    id=hair>.5?1:0
   }else if(z>0&&id===0){
    const cheek=g((a-37)/15)*g((y+20)/20);
    const fold=g((y+48)/18)*g((a-30)/21);
    c.setXYZ(i,r*(1+.085*cheek+.061*fold),green*(1-.12*cheek+.05*fold),
     c.getZ(i)*(1-.065*cheek+.065*fold))
   }
  }
  if(eye){
   // Give the exposed cornea its curvature and a lateral falloff. The
   // outside of each socket blends back into the original temple.
   const dx=u-40,dy=v,edge=1-ease(.66,1,Math.max(Math.abs(dx)/18,Math.abs(dy)/11.5));
   const socket=(her?83.54:83.45)-(her?.455:.32)*s*dx-(her?.009:.014)*dx*dx-.038*dy*dy;
   z+=(socket-z)*edge;
  }else if(lip){
   // Let both vermilion edges turn into the face instead of projecting
   // the entire strip in front of the upper lip in profile.
   z-=(1.74+.5*v)*g(x/10)+1.62*v;
   y-=.56*g(x/6)
  }else if(!cap&&!skull&&a>60&&y> -41&&y<13&&z<14&&z> -26&&r>.18){
   x+=s*(her?1.4:4.15);
   z-=.146*(y+17);
   y=-17+(y+17)*.9;
   id=8
  }else if(moustache){
   y+=.56+(a/30)**2*2.15;
   z-=.44
  }else if(id===1&&cap){
   // Open a curved temple, then comb hair backwards above the ear.
   const near=ease(-20,56,z),temple=near*ease(16,54,a)*(1-ease(26,90,y));
   const ridge=ease(27,100,y);
   const ear=g((z+10)/25)*g((y-1)/23);
   const front=ease(51,85,z)*(1-ease(65,99,y));
   const mass=1-(.075-(her?.04:.086)*ear)*ease(30,75,a)*(1-ease(23,76,y));
   x*=mass;
   y+=(her?9:7)*temple-.038*ridge*y-(her?5:4)*front;
   z-=(her?5:2)*temple+(her?8:4)*front;
   if(her&&z< -75){
    const bun=ease(-75,-127,z)*(1-ease(44,96,y));
    y+=(9-.088*y)*bun;
    z+=.081*(-z-75)*bun
   }
   const fibre=1+.088*Math.sin(.53*x+.11*y-.28*z);
   c.setXYZ(i,r*fibre,green*fibre,c.getZ(i)*fibre)
  }
  part.setX(i,id);
  p.setXYZ(i,x*.001,y*.001,z*.001)
 }
 geo.setAttribute('portraitPart',part);
 geo.computeVertexNormals();
 const normal=geo.getAttribute('normal'),v=new Vector3(),w=new Vector3();
 // Repair the longitudinal seams after sculpting. Otherwise the profile
 // develops an unrelated bright sliver through the centre of the nose.
 function close(a:number,b:number){
  v.fromBufferAttribute(normal,a).add(w.fromBufferAttribute(normal,b)).normalize();
  normal.setXYZ(a,v.x,v.y,v.z);normal.setXYZ(b,v.x,v.y,v.z)
 }
 for(let i=0;i<=end;i+=n+1)close(i,i+n);
 let width=1;
 while(crown+width<p.count&&uv.getX(crown+width)!==3)width++;
 for(let i=crown;i+width<p.count&&uv.getX(i)===2;i+=width+1)close(i,i+width);
 if(turn)geo.rotateY(turn);
 geo.computeBoundingSphere();geo.computeBoundingBox();
 return geo
}
