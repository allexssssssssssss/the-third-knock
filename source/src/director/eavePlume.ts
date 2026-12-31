/** Visual transfer only. Keep the existing opening source (.8*g). Let the
 * residual flow at the wall plate fall as a square. Matching both slope
 * and value at the ends gives d(total)/dg=0 at g=0 and .8 at g=.325.
 * The total is monotone and at most 1.25 times max(.13,.8*g). */
export const eaveRate=.13;
export const openingRate=.8;
export const eaveEnd=2*eaveRate/openingRate;
export const eaveX=14.69, hallEaveY=19.63, stageEaveY=21.14, eaveRadius=.84;
export function eaveRateAt(gap:number){
  const remaining=Math.max(0,1-gap/eaveEnd);
  return eaveRate*remaining*remaining;
}
