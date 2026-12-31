/** Fictional changes to the theatre. Omitting them exactly preserves a v1 run. */
export const seats=['velvet','cane','oak'] as const;
export const aisles=['centre','side','cross'] as const;
export const hangings=['grand','short','stored'] as const;
export type Seating=typeof seats[number];
export type Aisles=typeof aisles[number];
export type Drape=typeof hangings[number];
export type Room={seating:Seating;aisles:Aisles;drape:Drape};
export type RoomKey=keyof Room;
export const ORIGINAL_ROOM:Readonly<Room>=Object.freeze({seating:'velvet',aisles:'centre',drape:'grand'});
// Measured in game seats, checked against all of the G5 instance layouts.
export const PLACES:Readonly<Record<Aisles,number>>=Object.freeze({centre:168,side:122,cross:106});
export const SEAT_COST=Object.freeze({velvet:0,cane:6,oak:5});
export const AISLE_COST=Object.freeze({centre:0,side:3,cross:5});
export const DRAPE_COST=Object.freeze({grand:0,short:4,stored:3});
export function roomOf(i:Readonly<Partial<Room>>):Room{
 return {seating:i.seating??'velvet',aisles:i.aisles??'centre',drape:i.drape??'grand'}
}
export function roomDelta(i:Readonly<Partial<Room>>):Partial<Room>{
 const out:Partial<Room>={};
 if(i.seating&&i.seating!=='velvet')out.seating=i.seating;
 if(i.aisles&&i.aisles!=='centre')out.aisles=i.aisles;
 if(i.drape&&i.drape!=='grand')out.drape=i.drape;
 return out
}
export function refitCost(i:Readonly<Partial<Room>>){
 const r=roomOf(i);
 return SEAT_COST[r.seating]+AISLE_COST[r.aisles]+DRAPE_COST[r.drape]
}
export function roomCode(input:Readonly<Partial<Room>>){
 const r=roomOf(input);
 const parts=[seats.indexOf(r.seating),aisles.indexOf(r.aisles),hangings.indexOf(r.drape)];
 if(parts.includes(-1))throw new RangeError('Unknown theatre arrangement');
 return parts.every(n=>n===0)?'':parts.join('')
}
export function readRoomCode(token:string):Partial<Room>|null{
 if(!/^[012]{3}$/.test(token)||token==='000')return null;
 return roomDelta({seating:seats[Number(token[0])],aisles:aisles[Number(token[1])],drape:hangings[Number(token[2])]})
}
