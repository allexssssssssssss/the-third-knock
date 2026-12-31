import {l} from '../ui/print';

// Drawn on a 240 × 132 plate. No SVG resources or document-wide pattern IDs.
function hatch(x:number,y:number,n:number,height:number,step=4) {
  return Array.from({length:n},(_,k)=>'M'+(x+k*step)+' '+y+'l'+(-height*.45)+' '+height).join('');
}
const mirror=(drawing:string)=>drawing+'<g transform="translate(240 0) scale(-1 1)">'+drawing+'</g>';
const path=(d:string)=>'<path d="'+d+'"/>';
const dot=(x:number,y:number,r:number)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'"/>';
const repeat=(n:number,fn:(k:number)=>string)=>Array.from({length:n},(_,k)=>fn(k)).join('');
function block(){
  return path('M14 54L83 21l29 12v42L44 110 14 96ZM14 54l30 13 68-34M44 67v43M58 54l21-10 12 5-21 10ZM62 53l8 4 17-8'+
    'M129 65l25-13V39l60-27 17 8v42l-61 31-16-8V71l-25 13ZM129 65l10 4 27-13M139 69v15l27-13V56l-10-4M154 39l16 8 61-27M170 47v46')+
    path(hatch(21,61,6,30)+hatch(163,45,3,6)+hatch(163,76,2,8))+
    repeat(5,k=>path('M50 '+(70+7*k)+'q26 -11 56 -28M176 '+(51+7*k)+'l49 -25'))+
    path('M97 82l29-15M98 99l30-15M10 114h69m-45 4h89m42-16h50m-67 4h51');
}
function portal(){
  return mirror(path('M17 115h103M23 110h97M25 106h37V96H30v10M33 96V44H26V34H120M36 44h25l4-10M57 44v52M63 96V51Q88 36 120 38M69 104V56Q92 42 120 44M16 30H120M21 26h99M29 22Q70 9 120 9M31 22h89M87 106V62H120M91 103V66h29M77 103V63M80 61v42')+
    path(hatch(41,48,5,12)+hatch(36,99,7,4)+hatch(69,14,12,6))+
    repeat(5,k=>path('M'+(36+k*4)+' 62v30'))+dot(47,39,3)+dot(78,32,2))+
    path('M120 44v12M113 52h14l-7 6ZM107 8l13-5 13 5')+dot(120,16,4);
}
function needle(){
  return path('M14 76h211v35H14zM14 111l7 6h198l6-6M31 76V30h9v46M22 74l9-13M40 61l10 14M28 30h16v-8H28zM44 24h87v7H44M107 31v10h26V31M119 63l21 23-13-27M144 35l55-21v47l-55-14zM147 38l47-18M148 43l46 13')+
    dot(128,43,20)+dot(128,43,15)+dot(128,43,5)+
    '<rect x="19" y="81" width="201" height="25" fill="currentColor"/><path stroke="#f8eccf" d="M22 94h38l3-2 4 3 6-4 4 6 4-8 3 11 4-16 4 19 4-17 4 13 3-10 5 9 4-7 4 5 4-3 5 2 4-1h85"/>'+
    path(hatch(50,25,14,5)+hatch(157,42,10,5));
}
function rose(){
  const petal=path('M120 51Q102 27 120 14Q138 27 120 51ZM120 44V19M112 16l8-7 8 7M115 24l5 7 5-7')+dot(120,11,1.5);
  return [8,12,16,49,53,60].map(r=>dot(120,66,r)).join('')+
    repeat(16,k=>'<g transform="rotate('+(k*22.5)+' 120 66)">'+petal+'</g>')+
    mirror(path('M15 66h43m-36-5h29m-29 10h29M27 49q27 4 39-19M27 83q27-4 39 19')+dot(11,66,2));
}
function stand(){
  return mirror(path('M120 35Q96 20 60 24L48 77Q89 74 120 87M56 39l-11-2-10 46 85 8M37 88l83 8M116 96v18l-27 9h31M42 92l-20 6-7 10M25 111h60')+
    repeat(3,j=>repeat(5,k=>path('M'+(67-4*j)+' '+(33+j*14+k*2)+'q21 -1 43 7')))+
    path(hatch(48,66,2,12)))+path('M120 35v52M123 39v42M81 36v7m15 14v5m42-19v6');
}
function books(){
  return path('M30 36h29v76H30zM62 19h31v93H62zM96 28h22v84H96zM121 42l25-9 23 70-25 9zM149 31l14-5 25 81-14 4zM191 20h23v92h-23zM18 113h207v5H18zM26 122h188')+
    repeat(2,k=>path('M30 '+(44+k*4)+'h29M62 '+(29+k*5)+'h31M96 '+(38+k*4)+'h22M191 '+(29+k*5)+'h23M30 '+(99+k*4)+'h29m3 0h31m3 0h22m73 0h23M'+(124+k*2)+' '+(51+k*5)+'l25-9M'+(139+k*2)+' '+(98+k*5)+'l25-9'))+
    path('M35 55h19v26H35zM69 44h17v35H69zM196 46h13v40h-13z'+hatch(71,83,5,12)+hatch(102,72,4,14)+hatch(40,85,4,10))+
    dot(44,67,4)+dot(77,61,5)+dot(107,56,4);
}
function curtain(){
  return mirror(path('M18 15h102M23 10h97M30 16v99l12-4 13 5 11-5 12 3Q55 91 54 75Q96 65 120 23M30 71l25 2v6l-25-3ZM53 79l9 9-4 3 8 8M29 121h91')+
    repeat(7,k=>path('M'+(34+k*11)+' 17Q'+(34+k*8)+' 53 '+(31+k*3)+' 70M'+(32+k*3)+' 78q0 18 '+(k*3)+' 32'))+
    path(hatch(34,72,5,4)+'M72 16q22 24 48 0M81 16q15 14 30 0'))+
    path('M120 22v65M113 78l7 10 7-10M89 93h62m-53 5h44');
}
export function plate(i:number){
  const title=[l('Шип и паз','Mortise and tenon'),l('Портал сцены','Proscenium'),
    l('Игла над полоской сажи','Stylus over a strip of soot'),l('Потолочная розетка','Ceiling rosette'),
    l('Пюпитр в оркестровой яме','Music stand in the pit'),l('Книги на полке','Books on a shelf'),
    l('Театральный занавес','Stage curtain')][i];
  return '<svg class="fb-plate" role="img" aria-label="'+title+'" viewBox="0 0 240 132" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round" stroke-linecap="round"><title>'+title+'</title>'+
    [block,portal,needle,rose,stand,books,curtain][i]()+'</svg>';
}
