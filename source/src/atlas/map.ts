import {paris} from './paris';

export const stops=[
 {x:35.1,y:29.8,spread:8,label:['Люстра','Chandelier']},
 {x:60.3,y:29.8,spread:10,label:['Сцена','Stage']},
 {x:83.2,y:33.6,spread:11,label:['За сценой','Backstage']},
 {x:108,y:33.2,spread:11,label:['Двор','Courtyard']},
] as const;
export type CityLang='ru'|'en';
type L=(ru:string,en:string)=>string;
export const msg=(language:CityLang):L=>(ru,en)=>language==='ru'?ru:en;
const repeat=(n:number,part:(i:number)=>string)=>Array.from({length:n},(_,i)=>part(i)).join('');
/** Traced in metres, west front to the left. The two parts of the 1821
 * engraving show different floors. Lines here describe the envelope and
 * relationships only. Ornaments, rows and hatching are illustrative. */
function opera(){
 const outer='M0 1 H119 L122 5 V59.7 H85 V45.5 H74.4 V47.6 H46.7 V45.6 H25 V59 H1.1 V51 H8.7 V8.4 H0Z';
 const portico=repeat(8,i=>'<rect x="8.7" y="'+(9.32+i*5.83)+'" width=".95" height="1.05"/><rect x="16.35" y="'+(9.32+i*5.83)+'" width="1.24" height="1.23"/>');
 const arc=repeat(13,i=>{const x=29.2+i*1.02,h=Math.min(7,3.55+Math.sqrt(i)*1.21);return '<path d="M'+x.toFixed(1)+' '+(29.8-h).toFixed(1)+' q-4 '+h.toFixed(1)+' 0 '+(2*h).toFixed(1)+'"/>'});
 const stairs=repeat(9,i=>'<path d="M'+(20+i*.46)+' 3 v4.6 M'+(20+i*.46)+' 52.2 v4.6"/>');
 const wings=repeat(8,i=>'<path d="M'+(47.7+3.28*i)+' 13 v4.8 m0 29.4 v-4.8"/>');
 const truss=repeat(6,i=>'<path d="M'+(50.2+i*4.3)+' 18.4 v22.9"/>');
 const boxes=repeat(18,i=>{const a=i/17*Math.PI+.5*Math.PI,co=Math.cos(a),si=Math.sin(a);return '<path d="M'+(33+10.85*co).toFixed(2)+' '+(29.8+10.85*si).toFixed(2)+' l'+(co*2.45).toFixed(2)+' '+(si*2.45).toFixed(2)+'"/>'});
 return '<g stroke-linejoin="round" stroke="#ebc77f" fill="none">'+
 '<path d="'+outer+'" fill="#503d27" fill-opacity=".75" stroke-width=".52"/>'+
 '<path d="M17 1v58m8-58v12H46.7V1m0 58V46H25v13M8.7 8.4V51m-7-51v9h7V1m-7 58v-8h7v8M9 7.8h8m-8 44h8M1 8.5v42.2M4 9.2v41" stroke-width=".42"/>'+
 '<g stroke-width=".17">'+stairs+'</g><g fill="#f6d395" stroke-width=".12">'+portico+'</g>'+
 '<path d="M20 13h26.7v33H20ZM33 1v8H20v4m21-12v12m-16-5h16m33-7v12H47m8-12v8h19" stroke-width=".49"/>'+
 '<path d="M43 16.4H33 A13.4 13.4 0 0 0 33 43.2H43V40.7H33A10.9 10.9 0 0 1 33 18.9H43Z" fill="url(#site-hatch)" stroke-width=".4"/>'+
 '<g stroke-width=".18">'+boxes+arc+'<path d="M33 16.4v2.5m3-2.5v2.5m3-2.5v2.5m-6 21.8v2.5m3-2.5v2.5m3-2.5v2.5 M43 19v21.7"/></g>'+
 '<path d="M46.7 13H73.8V47H46.7V37H44V22h2.7Z" fill="#6d4430" fill-opacity=".62" stroke-width=".59"/>'+
 '<g stroke-width=".19" stroke-dasharray=".65 .5">'+truss+'</g><g stroke-width=".72">'+wings+'</g>'+
 '<path d="M46.7 22v15 M74 18h3.4v29H74M91 1v59M77.4 16H91M77.4 26H91M77.4 39H91M85 1v15M85 39v21M74 8h11m-6 8V1 M90 23h6M96 12v37m0-40h22v12H96m0 21h22v12H96v6m6-59v20m7-20v20m6 0V9m-20 3H85m14 30v12m6-12v12m6-12v12M96 23h21q5 8 0 18H96m-5 14h31M119 4v17" stroke-width=".47"/>'+
 '<path d="M90 2h31v6H90M6 1v7M6 51v8M74 2h16v6H74M0 30h96" stroke-width=".16" stroke-dasharray="1 .6"/>'+
 '<g fill="#f7d68f" stroke-width=".1">'+repeat(8,i=>'<rect x="76.2" y="'+(17+i*3.8)+'" width="1" height=".85"/>')+'</g></g>'
}
const letter=(x:number,y:number,s:string,r=0,cls='at-way')=>'<text class="'+cls+'" transform="translate('+x+' '+y+') rotate('+r+')" text-anchor="middle">'+s+'</text>';
export function citySvg(language:CityLang){
 const t=msg(language);
 return '<svg viewBox="-17 -15 164 128" class="at-sheet" role="img" aria-label="'+t('План Оперы и кадастровая карта 9-го округа Парижа','The Opera plan over the cadastre of the 9th arrondissement of Paris')+'" xmlns="http://www.w3.org/2000/svg">'+
 '<defs><pattern id="site-grid" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 5V0H5" stroke="#92b1ae" fill="none" stroke-width=".09" opacity=".37"/></pattern>'+
 '<pattern id="site-hatch" width=".85" height=".85" patternUnits="userSpaceOnUse" patternTransform="rotate(33)"><line y2="1" stroke="#eac680" stroke-width=".27"/></pattern>'+
 '<pattern id="lane-hatch" width="1.6" height="1.6" patternUnits="userSpaceOnUse" patternTransform="rotate(-42)"><line y2="1.7" stroke="#88ffe1" stroke-width=".38" opacity=".72"/></pattern>'+
 '<clipPath id="stage-area"><path d="M46.7 12.7H73.8V47H46.7Z"/></clipPath></defs>'+
 '<path fill="url(#site-grid)" d="M-17-15H147V113H-17Z"/>'+
 '<g class="at-current"><path d="'+paris.houses+'" fill="#30474f" stroke="#8aabaa" stroke-width=".18" fill-rule="evenodd"/>'+
 '<path d="'+paris.office+'" fill="#407476" fill-opacity=".58"/><path d="'+paris.east+'" fill="#4e6871" fill-opacity=".84"/>'+
 '<path d="'+paris.parcels+'" fill="none" stroke="#95b5b5" stroke-width=".225"/>'+
 '<path d="'+paris.road+'" fill="#163e3f" stroke="#7be4ce" stroke-opacity=".55" stroke-width=".26"/>'+
 letter(33,75,'AU 106',-6,'at-lot')+letter(95,71,'PARIS IX',-6,'at-lot')+
 letter(75,101,'BOULEVARD HAUSSMANN',-6)+letter(72,-4.1,'RUE ROSSINI')+'</g>'+
 '<g class="at-past">'+opera()+'<g class="at-old-name">'+letter(61,52.9,'COUR LATÉRALE',0,'at-caption')+'</g>'+
 letter(30,6.6,t('ЗАЛ','HOUSE'),0,'at-caption')+letter(60,9.8,t('СЦЕНА','STAGE'),0,'at-caption')+
 letter(107.5,27.1,'COUR',0,'at-caption')+'</g>'+
 '<g class="at-crossing"><path d="'+paris.road+'" fill="#31b9ae" fill-opacity=".27" stroke="#80edcd" stroke-width=".4" stroke-dasharray="2 .84"/>'+
 '<path d="'+paris.road+'" clip-path="url(#stage-area)" fill="url(#lane-hatch)"/></g>'+
 '<g class="at-current">'+letter(62.7,57.4,'RUE CHAUCHAT',83.5,'at-lane')+'</g>'+
 '<g class="at-street-name">'+letter(-3.9,37,'RUE LE PELETIER',-92.7)+letter(129,34,'RUE DROUOT',89)+'</g>'+
 '<g class="at-old-name">'+letter(72,-4.1,'RUE PINON')+letter(129,31,'RUE DE LA GRANGE BATELIÈRE',90)+letter(-4,30,'RUE LE PELETIER',-90)+'</g>'+
 '<g class="at-halo"><circle r="9" stroke-width=".22" stroke="#ffdf9e" stroke-dasharray="1 .8" fill="#f2af43" fill-opacity=".09"/><circle r="4.9" fill="none" stroke="#ffe4a2" stroke-width=".24"/></g>'+
 stops.map((p,i)=>'<g class="at-pin" data-site-point="'+i+'" transform="translate('+p.x+' '+p.y+')"><circle r="5.85" fill="transparent"/><circle class="at-dot" r="3.03" stroke-width=".39"/><text x="0" y="1.04" text-anchor="middle">'+(i+1)+'</text></g>').join('')+
 '<g transform="translate(136 90) rotate(-'+paris.angle+')"><path d="M0-8L2.3 2 0 .3-2.3 2Z" fill="#f2cf8e"/>'+letter(0,-9.1,'N',0,'at-caption')+'</g>'+
 '<g transform="translate(-7 104)" fill="#e7dac7"><path d="M0-1V1H20V-1M10 1V-1" fill="none" stroke="#d3c9b7" stroke-width=".26"/><path d="M0 0H10V1H0Z"/>'+letter(0,-1.9,'0',0,'at-metre')+letter(20,-1.9,t('20 м','20 m'),0,'at-metre')+'</g></svg>'
}
