import {Matrix4,Mesh,type Camera,type Group} from 'three';

// Hulls of the actual animated meshes, in lens coordinates. The hand sits
// in front of the ink. Each digit has its own hull, so a line in the space
// between fingers is not lost. No readback of WebGL or full-frame texture.
const N=20;
const xx=Float32Array.from({length:N},(_,i)=>Math.cos(i*Math.PI*2/N));
const yy=Float32Array.from({length:N},(_,i)=>Math.sin(i*Math.PI*2/N));
const score=new Float32Array(N),xs=new Float32Array(N),ys=new Float32Array(N);
const vp=new Matrix4(),mvp=new Matrix4();
const skin=/^(performer_(forearm|cuff_rolled|sleeve_period|palm)|finger_\w+_skin)$/;

export function clearHand(c:CanvasRenderingContext2D,w:number,h:number,camera:Camera,hand:Group,amount:number){
 if(!hand.visible||amount<=0)return;
 vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
 c.save();c.globalAlpha=amount;c.globalCompositeOperation='destination-out';c.fillStyle='#000';
 c.strokeStyle='#000';c.lineJoin='round';c.lineWidth=1.16;
 hand.traverseVisible(mesh=>{
  if(!(mesh instanceof Mesh)||!skin.test(mesh.name))return;
  const p=mesh.geometry.getAttribute('position'),m=mvp.multiplyMatrices(vp,mesh.matrixWorld).elements;
  score.fill(-Infinity);
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   const d=m[3]*x+m[7]*y+m[11]*z+m[15];
   if(d<.02)continue;
   const a=.5*w*(1+(m[0]*x+m[4]*y+m[8]*z+m[12])/d);
   const b=.5*h*(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/d);
   for(let j=0;j<N;j++){
    const dot=a*xx[j]+b*yy[j];
    if(dot>score[j]){score[j]=dot;xs[j]=a;ys[j]=b}
   }
  }
  if(score[0]===-Infinity)return;
  c.beginPath();c.moveTo(xs[0],ys[0]);for(let j=1;j<N;j++)c.lineTo(xs[j],ys[j]);
  c.closePath();c.fill();c.stroke()
 });
 c.restore()
}
