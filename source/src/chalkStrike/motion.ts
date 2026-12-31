import {SITE} from '../contracts';
import {ease} from '../director/math';

// The long cord is perpendicular to the jamb. A short chalked return runs
// from its existing nail to a tack just inside the arris. A bridle joins
// its midpoint to a ring on the long cord, outboard of the fingers.
export const [face,level,peg]=SITE.chalk;
export const tack=.426,centre=(peg+tack)*.5,radius=.00215;
export const strike=15.78;
const release=15.62;

/** Project the pull in the plane normal to the return. The bridle's axial
 * span is fixed, so the excess length in this plane is all the travel
 * available at the centre of the cord. Gravity takes up any slack below. */
export class Bridle {
 readonly run:number;
 readonly peak:number;
 bow=0;
 rise=0;
 sag=0;
 constructor(readonly eyeX:number){
  this.run=face-radius-eyeX;
  const top=.22*(face-.027-eyeX)/(face-.027-5.93);
  this.peak=Math.hypot(this.run,top)-this.run
 }
 apply(t:number,lift:number){
  const dt=t-strike;
  const length=Math.hypot(this.run,lift);
  let travel=length-this.run;
  if(t>release){
   // The cord outruns the descending hand, then rebounds on the wood.
   // No negative gap is possible, even at an arbitrary fractional seek.
   const free=dt<0?this.peak*Math.cos(Math.PI*.5*(t-release)/(strike-release)):
    this.peak*.29*Math.abs(Math.sin(39*dt))*Math.exp(-11*dt)*(1-ease(.34,.55,dt));
   travel=Math.max(free,travel);
  }
  this.bow=travel*this.run/length;
  this.rise=travel*lift/length;
  // Fit a shallow hanging arc to the available slack. Gravity is projected
  // perpendicular to the chord. Solve for sag² (well conditioned at zero).
  const ds=this.run*this.run-(length-travel)**2;
  this.sag=0;
  if(ds<1e-12)return;
  const full=Math.hypot(this.run,centre-peg),step2=(full*full-ds)/64;
  let h2=3*ds/16;
  for(let n=0;n<2;n++){
   let total=0,slope=0;
   for(let j=1;j<=7;j+=2){
    const b=(j/16)**2,leg=Math.sqrt(step2+b*h2);
    total+=2*leg;slope+=b/leg
   }
   h2+=(full-total)/slope
  }
  this.sag=Math.sqrt(Math.max(0,h2))
 }
}
