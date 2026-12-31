export type Surface='boards'|'stone'|'carpet'|'plaster';

const rate=48000;
const duration={boards:310,stone:368,carpet:264,plaster:376};
const peak={boards:.51,stone:.615,carpet:.235,plaster:.54};

/** A single boot, mono 48 kHz. Times in the contact score are milliseconds. */
export function footfall(surface:Surface,variation:number):Float32Array{
 const v=variation&3;
 const samples=new Float32Array(duration[surface]*48);
 let seed=(v+1)*0x1369ad ^ duration[surface]*0x7495;
 function noise(){
  seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
  return seed/2147483648
 }
 // Short, broad bands of noise. The extra low pass rounds the upper edge
 // of each impact without extending the envelope into a pitched tail.
 function burst(ms:number,attack:number,decay:number,hz:number,q:number,gain:number){
  const w=2*Math.PI*hz/rate,a=Math.sin(w)/(2*q);
  const b=a/(1+a),c=2*Math.cos(w)/(1+a),d=(a-1)/(1+a);
  const roll=1-Math.exp(-1.65*w),level=gain/Math.sqrt(b);
  const start=Math.round(ms*48),end=Math.min(samples.length,start+Math.ceil(7*decay*48));
  const rise=1-Math.exp(-1/(48*attack)),fall=Math.exp(-1/(48*decay));
  let x1=0,x2=0,y1=0,y2=0,lp=0,pressure=0,env=level;
  for(let i=start;i<end;i++){
   const x=noise(),y=b*(x-x2)+c*y1+d*y2;
   x2=x1;x1=x;y2=y1;y1=y;
   lp+=roll*(y-lp);
   samples[i]+=lp*pressure*env;
   pressure+=rise*(1-pressure);env*=fall
  }
 }
 const toe=[92,115,79,103][v],size=[1,.89,1.11,.96][v];
 const load=[.69,.93,.8,.61][v],heel=[1,.83,1.16,.94][v];
 if(surface==='carpet'){
  burst(0,2.8,34,112*size,.76,1);
  burst(1,4,24,380*size,.65,.36);
  burst(7,10,28,1160,.55,.1);
  burst(toe*.76,8,31,155*size,.7,load*.81);
  burst(toe,8,22,710,.55,load*.18)
 }else if(surface==='stone'){
  burst(0,.19,5,3810*size,.68,heel*.78);
  burst(.4,.48,11,1350*size,1.06,.89);
  burst(1,.92,24,385*size,.86,.76);
  burst(2,1.9,33,121*size,.86,1.23);
  burst(toe-22,9,28,1980,.63,.16);
  burst(toe,.55,10,2100*size,.9,load*.61);
  burst(toe+1,1.6,22,192*size,.8,load);
  burst(toe+4,7,34,2330*size,.7,.096);
  // Non-recursive returns from the landing and the stairwell.
  const dry=samples.slice();
  for(const [delay,weight] of [[26+v,.28],[47+2*v,.165],[83-v,.093],[117+v,.047]]){
   let reflected=0;
   for(let i=delay*48;i<samples.length;i++){
    reflected+=.44*(dry[i-delay*48]-reflected);
    samples[i]+=weight*reflected
   }
  }
 }else{
  burst(0,.31,6,1950*size,.75,heel*.55);
  burst(.6,.75,14,580*size,1.22,.82);
  burst(1,1.6,34,128*size,1.24,1.32);
  burst(5,2,23,275*size,1.6,.56);
  burst(toe-24,8,29,1140,.65,.18);
  burst(toe,1.4,15,470*size,1,.45*load);
  burst(toe+2,3,26,149*size,1,load*.95);
  if(surface==='boards')burst(toe+6,6,32,1650*size,.65,.105);
  if(surface==='plaster'){
   burst(3,6,46,1840,.58,.32);
   burst(toe-7,5,46,2560,.65,.23);
   // A few fragments break under the heel, then under the ball of the foot.
   for(const at of [8,19,36,toe-9,toe+5,toe+24,toe+43,184,211]){
    const t=at+noise()*5,grain=1+.35*noise();
    const strength=(at>165?.24:.53)*Math.sqrt(grain);
    burst(t,.25,3.2*grain,3740*grain,.89,strength);
    burst(t+.4,.24,5,1570*grain,1.36,.55*strength)
   }
  }
 }
 // Remove the integral under the same taper used to close the buffer.
 let sum=0,area=0,max=0;
 const taper=(i:number)=>{
  const t=Math.min(1,i/24,(samples.length-1-i)/1152);
  return t*t*(3-2*t)
 };
 for(let i=0;i<samples.length;i++){
  const w=taper(i);sum+=w*samples[i];area+=w
 }
 const dc=sum/area;
 for(let i=0;i<samples.length;i++){
  samples[i]=(samples[i]-dc)*taper(i);
  max=Math.max(max,Math.abs(samples[i]))
 }
 const gain=peak[surface]*[1,.94,1.04,.97][v]/max;
 for(let i=1;i<samples.length-1;i++)samples[i]*=gain;
 samples[0]=samples[samples.length-1]=0;
 return samples
}