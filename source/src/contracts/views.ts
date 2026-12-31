/** Printed receipts keep their original positions. Secondary views are
 * suffixes so that restoring an experiment restores its actual camera. */
export const mainViews=['house','guide','stage','box','bird'] as const;
export const nearViews=['store','water','attic','doors'] as const;
export const houseViews=[...mainViews,...nearViews] as const;
export const galleryViews=['foyer','vestibule','dance'] as const;
export const streetViews=['street','court'] as const;
const detailedViews=[...galleryViews,...streetViews,'backstage'] as const;
export const viewpoints=[...houseViews,...detailedViews] as const;
export type HouseView=typeof houseViews[number];
export type GalleryPlace=typeof galleryViews[number];
export type StreetPlace=typeof streetViews[number];
export type PlaceKey=typeof viewpoints[number];
export const crewViews=['street4','street5','street6','street7'] as const;
export type CrewView=typeof crewViews[number];
export const isCrewView=(v:string):v is CrewView=>crewViews.some(k=>k===v);
export type Viewpoint=PlaceKey|`${GalleryPlace|StreetPlace|'backstage'}${2|3}`|CrewView|'court4'|'court5'|'court6';
export function validView(value:string,night:boolean):value is Viewpoint{
 if(!night)return mainViews.some(k=>k===value);
 return isCrewView(value)||value==='court4'||value==='court5'||value==='court6'||viewpoints.some(k=>k===value)||detailedViews.some(k=>value===k+'2'||value===k+'3')
}
export function locationOf(v:Viewpoint):PlaceKey{return v.replace(/[2-7]$/,'') as PlaceKey}
export function isGallery(k:PlaceKey):k is GalleryPlace{return galleryViews.some(n=>n===k)}
export function isStreet(k:PlaceKey):k is StreetPlace{return streetViews.some(n=>n===k)}
export function focusOf(v:Viewpoint):0|1|2|3|4|5|6{
 const last=v.charAt(v.length-1);
 return last==='7'?6:last==='6'?5:last==='5'?4:last==='4'?3:last==='3'?2:last==='2'?1:0
}
export function nextFocus(v:Viewpoint):Viewpoint{
 const k=locationOf(v);
 if(!isGallery(k)&&!isStreet(k)&&k!=='backstage')return v;
 if(v==='street3')return 'street4';
 if(isCrewView(v))return crewViews[crewViews.indexOf(v)+1]??'street';
 if(v==='court3')return 'court4';
 if(v==='court5'||v==='court6')return 'court2';
 return focusOf(v)===0?`${k}2`:focusOf(v)===1?`${k}3`:k
}
