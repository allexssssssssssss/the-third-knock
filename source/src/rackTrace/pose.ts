// Shared by the 3D rack and the inspection. This module has no scene dependencies.
export const rackAnchor=Object.freeze({x:-7.65,z:-1.96});
export const rackStand={x:-4.45,z:-2.67};
export const rackSight={x:-7.35,y:1.54,z:-1.95};
export const rackRadius=3.10;

/** Radians towards the stage, including the small recoil after the first stop. */
export function rackTilt(fall:number):number{
 const f=!Number.isFinite(fall)||fall<=0?0:fall>=1?1:fall;
 const yieldAt=Math.min(f/.83,1);
 const bounce=Math.max(0,(f-.83)/.17);
 return .49*yieldAt*yieldAt*(2-yieldAt)-.037*Math.sin(bounce*Math.PI)*(1-bounce)
}

// The first 1.96 m flat leans by −.019 about its local X, then turns by π/2.
// Its canvas sits just forward of the 52 mm frame on the 75 mm sleeper.
const c=Math.cos(.019),s=Math.sin(.019);
const center=1.96/2+.075/c+.026*Math.tan(.019);
const cloth=.052*.53;
const arch={u:.24+cloth*c-center*s,v:center*c+cloth*s,w:0};
// With the flats removed, follow the +X face of the upstage oak upright.
const post={u:.367+.076/2,v:1.42,w:-.799};
const rake=Math.atan(1/24),cosRake=Math.cos(rake),sinRake=Math.sin(rake);

export function rackPoint(depot:boolean,fall:number):{x:number;y:number;z:number}{
 const {u,v,w}=depot?post:arch;
 const angle=rackTilt(fall),cos=Math.cos(angle),sin=Math.sin(angle);
 // Rock about the outer toe of the tray at u=1, then place on the raked deck.
 const rise=(1-u)*sin+v*cos;
 return {
  x:rackAnchor.x+1+(u-1)*cos+v*sin,
  y:-rackAnchor.z/24+rise*cosRake-w*sinRake,
  z:rackAnchor.z+rise*sinRake+w*cosRake
 }
}
