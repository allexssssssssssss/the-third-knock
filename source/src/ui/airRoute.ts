/** A reading of Trélat's coloured-air thought experiment in section space.
 * Coordinates are z along the stage / auditorium, y up. The canvas projection
 * in show.ts already flips y, so no additional direction reversal is needed.
 * Travel time is for legibility only. This is independent of smoke telemetry. */
type Point=[number,number];
const curve=(a:number,b:number,c:number,d:number,u:number)=>{
 const v=1-u;
 return v*v*v*a+3*v*v*u*b+3*v*u*u*c+u*u*u*d
};
export function airPoint(lane:number,progress:number):Point{
 const u=Math.max(0,Math.min(1,progress)),x=10.3+lane*.36;
 if(u>=.78)return [x,18.35+7.06*(u-.78)/.22];
 const s=u/.78;
 return [
  curve(-13,-5.6,9.76+lane*.83,x,s),
  curve(6.15+lane*1.38,10.45+lane*1.27,10.96+lane*1.22,18.35,s)
 ]
}
// In a forward shot every pearl goes up. Its invisible wrap is outside
// the chimney. Irregular spacing and a bright leading tip preclude the
// wagon-wheel effect of a tight dash pattern filmed at a low frame rate.
export function airProgress(seconds:number,lane:number,phase:number){
 const n=seconds/(3.48+.17*lane)+phase;
 return n-Math.floor(n)
}
export function drawAirRoute(ctx:CanvasRenderingContext2D,k:number,seconds:number){
 ctx.save();
 const alpha=ctx.globalAlpha,ink='#99f4e6',unit=1/k;
 ctx.lineCap='round';ctx.lineJoin='round';ctx.shadowColor='#041919';
 const path=(lane:number,a:number,b:number,n:number)=>{
  ctx.beginPath();ctx.moveTo(...airPoint(lane,a));
  for(let j=1;j<=n;j++)ctx.lineTo(...airPoint(lane,a+(b-a)*j/n))
 };
 const arrow=(where:number,size:number)=>{
  const [x,y]=airPoint(0,where),[a,b]=airPoint(0,where-.012);
  ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(y-b,x-a));
  const q=size*unit;
  ctx.beginPath();ctx.moveTo(-q,-q*.57);ctx.lineTo(0,0);ctx.lineTo(-q,q*.57);
  ctx.lineWidth=4.5*unit;ctx.strokeStyle='#102422';ctx.stroke();
  ctx.lineWidth=2.4*unit;ctx.strokeStyle='#affff5';ctx.stroke();
  ctx.restore()
 };
 for(const lane of [-1,1,0]){
  ctx.shadowBlur=2;ctx.strokeStyle=ink;
  ctx.globalAlpha=alpha*(lane===0?.8:.51);ctx.lineWidth=(lane===0?1.65:1)*unit;
  path(lane,0,1,80);ctx.stroke();
  const phases=lane===0?[0,.46,.78]:lane<0?[.12,.57]:[.29,.66];
  for(const offset of phases){
   const u=airProgress(seconds,lane,offset);
   const opacity=Math.max(0,Math.min(1,u*18,(1-u)*22));
   ctx.globalAlpha=alpha*opacity;
   ctx.lineWidth=unit*(lane===0?2.6:1.75);
   const a=Math.max(0,u-.077);
   const [x,y]=airPoint(lane,u);
   const g=ctx.createLinearGradient(...airPoint(lane,a),x,y);
   g.addColorStop(0,'rgba(67,210,204,0)');g.addColorStop(1,'#cdfffa');
   ctx.strokeStyle=g;path(lane,a,u,9);ctx.stroke();
   ctx.shadowBlur=6;ctx.shadowColor='#21c8af';ctx.fillStyle='#f0fffc';
   ctx.beginPath();ctx.arc(x,y,(lane===0?3.4:2.3)*unit,0,Math.PI*2);ctx.fill()
  }
 }
 ctx.globalAlpha=alpha;ctx.shadowBlur=0;
 const size=Math.max(6,Math.min(12,k*.61));
 arrow(.355,size);arrow(.67,size);arrow(.97,size*1.18);
 ctx.restore()
}
