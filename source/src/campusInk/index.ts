import type {WalkRoom} from '../app/walk';
import {routes,destination,type Link} from '../app/ways';

type Lang='ru'|'en';
type Point=readonly [number,number];
const names:Record<WalkRoom,readonly [string,string]>={
 forecourt:['Улица','Street'],vestibule:['Вестибюль','Lobby'],house:['Партер','Stalls'],backstage:['Сцена','Stage'],
 dance:['Танцзал','Dance room'],library:['Библиотека','Library'],
 staircase:['Лестница','Stairs'],box:['Ложа','Box'],foyer:['Фойе','Foyer']
};
// Hit areas in the same plate coordinates as the printed labels. The
// second staircase target covers the near flight and both inset landings.
const targets:readonly (readonly [WalkRoom,number,number,number,number])[]=[
 ['forecourt',6,11,54,201],['vestibule',55,14,103,180],['staircase',104,11,196,78],
 ['house',134,79,209,134],['backstage',210,49,310,165],
 ['dance',311,80,376,197],['library',377,16,494,197],
 ['foyer',55,211,103,320],['staircase',104,135,152,320],['box',153,212,219,321]
];
export function campusTargets(lang:Lang):string{
 const percent=(n:number,span:number)=>(n*100/span).toFixed(5)+'%';
 return targets.map(([k,x,y,right,bottom])=>{
  const name=names[k][lang==='ru'?0:1];
  const style='position:absolute;left:'+percent(x,530)+';top:'+percent(y,334)+
   ';width:'+percent(right-x,530)+';height:'+percent(bottom-y,334);
  return '<button type="button" data-room="'+k+'" aria-label="'+name+'" title="'+name+'" style="'+style+'"></button>'
 }).join('')
}

const ink='#3d2b20',fine='#76563d',paper='#f6e6c3',warm='#a23819',cool='#085350';
const repeat=(n:number,f:(i:number)=>string)=>Array.from({length:n},(_,i)=>f(i)).join('');
const round=(x:number)=>Math.round(x*10)/10;
const path=(d:string,w=1,c=ink,fill='none',extra='')=>
 '<path d="'+d+'" stroke="'+c+'" stroke-width="'+w+'" fill="'+fill+'" '+extra+'/>';
const dot=(x:number,y:number,r:number,c=ink)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>';
const tag=(label:string,x:number,y:number,size:number,c=ink,weight=600,extra='')=>
 '<text x="'+x+'" y="'+y+'" font-size="'+size+'" font-weight="'+weight+'" fill="'+c+'" '+extra+'>'+label+'</text>';

// Hand drawn after Donnet / Orgiazzi, pl. 20. Rotate the long axis, reflect
// the two half-plans separately. The front wall and the portal stay aligned.
// The administration is indicated as an entire wing, excluding its courts.
const ground:Partial<Record<WalkRoom,string>>={
 forecourt:'M9 12H36V44H66V172H36V201H9Z',
 vestibule:'M69 42H97V173H69Z',
 staircase:'M100 57H132V77H100ZM100 139H132V159H100Z',
 house:'M195 76L185 82C150 62 125 81 125 108S150 154 185 134L195 140L204 128V88Z',
 backstage:'M212 54H309V162H212Z',
 dance:'M324 104H360V141H324Z',
 library:'M363 19H481L490 30V196H449V174H390V196H363Z M395 34H434V65H395Z M395 81H466Q493 119 466 155H395Z'
};
const upper:Partial<Record<WalkRoom,string>>={
 foyer:'M69 214H96V318H69Z',
 staircase:'M100 218H132V238H100ZM100 294H132V314H100Z',
 box:'M198 222V244L188 246C152 231 132 246 132 266S152 301 188 286L198 288V310H136C94 295 94 237 136 222Z'
};
const stair=(y:number,reverse=false)=>{
 const stripe=repeat(10,i=>'M'+(103+i*2.55)+' '+(y-9)+'v18');
 return path('M99 '+(y-10)+'h33v20H99M100 '+y+'h27',1.7)+path(stripe,.7,fine)+
  path('M105 '+(y+4)+'h20',4.1,paper)+
  path(reverse?'M124 '+(y+4)+'h-18l4 -2m-4 2l4 2':'M106 '+(y+4)+'h18l-4 -2m4 2l-4 2',1.55)
};
const colonnade=(count:number,y:number,step:number)=>repeat(count,i=>{
 const z=round(y+i*step);
 return path('M67 '+(z-1.85)+'h4v3.7h-4ZM94 '+(z-2)+'h4v4h-4Z',.6,ink,ink)+dot(72,z,1,fine)
});
// Four short ranks by the pit, two divided rows and the narrowing arc of the stalls.
const seats=repeat(16,i=>{
 const x=round(134.4+i*3.15),h=round(13+12*Math.sin(.3+i*.124));
 return 'M'+x+' '+round(108-h)+'q-9 '+h+' 0 '+round(2*h)
})+repeat(4,i=>'M'+round(184+i*3)+' '+(84-i)+'l-1 10M'+round(184+i*3)+' '+(132+i)+'l-1 -10');
const flank=repeat(8,i=>'M'+(220+i*11)+' 54v15M'+(220+i*11)+' 162v-15');
// Paving courses, edge of the pavement and the two leaves of the centre
// entrance. The street is a strip outside the recessed front, ground only.
const pavement=
 path('M34 13V96M34 120V201M36 13V96M36 120V201M41 44V94M41 122V172',.78,fine)+
 path(repeat(13,i=>'M'+(i%2?36:34)+' '+(16+i*15)+'h4')+
  repeat(8,i=>'M48 '+(49+i*16.25)+'h15')+
  'M49 46V91M53 49V96M57 46V91M61 49V96M55 121V167M60 117V169',.49,fine)+
 path('M66 98H72V118H66ZM41 96H47V120H41Z',0,'none',paper)+
 path('M36 97H68M36 119H68M47 97V119M52 97V119M57 97V119',.86,ink)+
 path('M69 97L60 101M69 119L60 115',1.7)+
 path('M60 101Q61 106 69 107M60 115Q61 110 69 109',.62,fine,'none','stroke-dasharray="1.4 1.6"')+
 dot(40,96,1.65)+dot(40,120,1.65)+dot(69,97,1.65)+dot(69,119,1.65);
const groundLines=
 // Street portico, vestibule, side passage and opposing flights
 path('M41 44V19H126M137 19H206V54H98V64M211 54H98V72M98 81V93M98 124V135M98 144V162H211M42 43H69V172H42V194H127V162M69 172V192H98V176M98 168V162M69 42V19',2.5)+
 path('M38 45V16H209M38 170V197H130M42 45H64V170H42M46 46V168M69 162H97M69 54H97M214 160V56',.78,fine)+
 path('M69 46V166M96 46V91M96 125V167',1.25,fine)+colonnade(9,43,16.25)+
 path('M98 43H193V19M192 43H206M207 20V53M125 19V23M42 46V42M70 175H97V193',1.9)+
 path(repeat(7,i=>'M'+(44+3*i)+' 23v15')+repeat(7,i=>'M'+(44+3*i)+' 176v15'),.7,fine)+
 stair(67)+stair(149,true)+
 path('M99 93H125M99 123H125M100 83H117V92M100 133H117V124M106 93V123',1.65)+
 repeat(3,i=>dot(110+i*5,100,1.3)+dot(110+i*5,116,1.3))+
 // Rail, shallow boxes, aisle returns and proscenium
 path('M132 54V64H199V67M199 76V78M132 162V152H199V149M199 140V138M205 79L195 88M205 137L195 128',2.45)+
 path('M185 82C152 62 125 79 125 108S152 154 185 134M188 74C164 60 137 65 129 82M188 142C164 156 137 151 129 134M186 82Q174 108 186 134M196 92Q188 108 196 124',1.25)+
 path(seats,.79,fine)+
 path(repeat(7,i=>{const x=137.5+i*7.3,y=round(74.1-(i<3?i:6-i)*1.7);
  return 'M'+round(x)+' '+y+'l2 6M'+round(x)+' '+round(216-y)+'l2 -6'}),1.15)+
 path('M211 54V67M211 76V87H206V92H215V87M211 162V149M211 140V129H206V124H215V129M207 54v13M207 162v-13',3.5)+
 path('M208 92V124M211 92V124M205 92V124',.8)+
 // Deep stage, wings, artists' passage and dressing rooms
 path('M211 54H310V79H323V53M324 162V137H310V162H211M324 53H352V45H365M324 162H359M311 79V89M311 97V119M311 127V137',2.8)+
 path(flank,2.55)+path(repeat(8,i=>'M'+(220+i*11)+' 70v14m0 49v13'),.6,fine,'none','stroke-dasharray="2 1.8"')+
 path('M216 81H308M216 83H308M216 133H308M216 135H308M303 84V132',.8,fine)+
 path('M209 19H356M222 19V54M249 19V44H302V53M313 19V53M249 32H306M324 79H361M324 104H360M324 141H360M324 79V111M324 119V162M360 53V153',2.1)+
 path(repeat(6,i=>'M'+(258+i*9)+' 19v9m0 8v8')+'M232 20V52M233 32H248M313 32H342V20M311 89V127',1.2)+
 path('M317 84V132',.9,fine,'none','stroke-dasharray="1 3"')+repeat(6,i=>dot(323,84+i*10,1.33))+
 path('M127 192H323M323 180V196H490M323 161V172M313 163V192M341 161V192M125 166H135V192',1.9)+
 path('M128 189H310M135 165H307M127 167H130M319 165V189M347 163V190',.68,fine)+
 // The eastern court has a concave street gate. The library's floor is unknown.
 path('M359 19H481L490 32V111M490 127V196M389 196V174H448V196M363 53V80M363 93V140M363 147V161M363 80H432M444 80H471M471 155H395V124M395 113V81M468 80Q488 95 490 112M468 155Q488 143 490 126M395 34H434V64H395V33',2.5)+
 path('M368 20V53H394M381 20V34H395M381 34V64H395M434 19V34H469V19M446 34V55H489M446 55V80M469 35V55M462 55V80M483 55V80M382 65V81M435 64H447M363 108H395M363 140H395M363 155H395M363 180V196M375 175V196M449 174H487M464 174V196M478 174V196M395 158H477M362 167H490',1.45)+
 path('M400 84H464Q482 97 484 109M400 151H464Q482 139 484 127M487 107V128M327 76H355M356 107V138',.85,fine)+
 path(repeat(6,i=>'M'+(399+i*4)+' 155v12')+repeat(6,i=>'M'+(457+i*4)+' 155v12')+repeat(6,i=>'M'+(367+i*4)+' 84v15'),.73,fine)+
 repeat(4,i=>dot(396+i*20,81,1.9)+dot(396+i*20,155,1.9));
const tickets=repeat(23,i=>{
 const u=1.19+i*(Math.PI*2-2.38)/22;
 const x=Math.cos(u),y=Math.sin(u);
 return 'M'+round(163+31*x)+' '+round(266+26*y)+'L'+round(163+41*x)+' '+round(266+34*y)
});
const upperLines=path('M69 214V318H96V285M96 276V255M96 242V214H69M96 214H212V244M212 288V318H96M206 220V244H197V231H182M206 312V288H197V301H182',2.35)+
 path('M62 215V317M65 215V317M97 241H108V255M97 291H108V277M118 253V279',.85,fine)+
 colonnade(7,216,16.65)+stair(228)+stair(304,true)+
 path('M196 231H163A41 35 0 1 0 163 301H196M195 241H163A31 25 0 1 0 163 291H195',1.65)+
 path(tickets+'M184 231V241M191 231V241M184 291V301M191 291V301',1.08)+
 path('M197 246H163A25 20 0 1 0 163 286H197M204 249V283',.78,fine,'none','stroke-dasharray="3 2"')+
 path('M137 216H195M137 316H195M137 219H195M137 313H195',.9,fine);

// Stations are drawing coordinates. Never use these to position the walker.
// Every polyline joins a pair of neighbouring sets. Crossing the paper gutter
// represents the staircase between the two drawings, not a second door.
const points:Record<WalkRoom,Point>={
 forecourt:[36,108],vestibule:[95,108],house:[161,124],backstage:[257,121],dance:[341,122],
 library:[388,150],staircase:[116,149],box:[179,296],foyer:[95,266]
};
const landing:Point=[116,228];
const elbows:Partial<Record<WalkRoom,Partial<Record<WalkRoom,Point[]>>>>={
 forecourt:{vestibule:[[52,108],[69,108]]},
 vestibule:{house:[[114,108],[125,108],[135,124]],staircase:[[95,149]]},
 house:{staircase:[[135,124],[126,136],[126,149]],backstage:[[177,132],[195,144],[215,144],[226,121]]},
 backstage:{dance:[[293,121],[294,92],[317,92],[317,122]]},
 dance:{library:[[345,149],[375,149]]},
 staircase:{foyer:[[102,228],[95,245]],box:[[113,247],[116,270],[127,292],[147,305],[170,303]]},
 foyer:{box:[[113,266],[121,286],[139,302],[160,305]]}
};
function itinerary(room:WalkRoom,to:WalkRoom){
 const seen=new Set([room]),queue=[[room]];
 for(const p of queue){
  const k=p[p.length-1];
  if(k===to)return p;
  for(const gate of routes[k]){
   const dest=destination(gate);
   if(!seen.has(dest)){seen.add(dest);queue.push([...p,dest])}
  }
 }
 return []
}
const upstairs=(k:WalkRoom)=>k==='box'||k==='foyer';
// Look from the street towards the stage (to the right on this sheet).
// The audience's left is therefore UP. The vestibule and both flights have
// independent local axes. Use their destination door, never their global x.
function side(a:WalkRoom,b:WalkRoom,gate:Link){
 return a==='house'?Math.sign(gate.x):gate.to.includes('/west-')?-1:gate.to.includes('/east-')?1:
  a==='vestibule'&&b==='staircase'?Math.sign(gate.x):0
}
function chosen(a:WalkRoom,b:WalkRoom,gate:Link|undefined):Point[]{
 if(!gate)return [];
 const reverse=(k:WalkRoom,v:Point[])=>a===k?v:v.reverse();
 const d=side(a,b,gate);
 const p=(x:number,z:number):Point=>[x,108+d*z];
 if(a==='backstage'&&b==='house')return [[257,125],[232,125],[215,144],[195,144],[182,135]];
 if(a==='house'&&b==='backstage')
  return [p(177,26),p(195,36),p(215,36),p(232,17),p(257,17)];
 if((a==='house'&&b==='vestibule')||(a==='vestibule'&&b==='house')){
  if(!d)return reverse('house',[[126,108],[95,108]]);
  return reverse('house',[p(181,33),p(177,56),p(96,56),p(95,26)])
 }
 if((a==='house'&&b==='staircase')||(a==='staircase'&&b==='house'))
  return reverse('house',[p(138,29),p(128,37),p(116,41)]);
 if(a==='vestibule'&&b==='staircase')
  return [p(95,22),p(95,37),p(116,41)];
 // One playable box, on the right. Both ends of the foyer reach this
 // corridor. Do not draw a second reconstructed box at the other end.
 if(a==='foyer'&&b==='box'&&gate.x<0)
  return [[95,240],[111,246],[115,266],[121,286],[137,300],[155,302],[179,296]];
 if((a==='foyer'&&b==='box')||(a==='box'&&b==='foyer'))
  return reverse('foyer',[[95,295],[109,315],[137,315],[160,307],[179,296]]);
 if((a==='staircase'&&b==='box')||(a==='box'&&b==='staircase'))
  return reverse('staircase',[[116,304],[141,308],[154,306],[179,296]]);
 return []
}
function resolveGate(room:WalkRoom,link:Link){
 return routes[room].find(g=>g.x===link.x&&g.z===link.z&&g.to===link.to)
}
// Only the caller knows which side of a collapse the walker is on. Validate
// the ordered hand-off, including repeated rooms. No shortest-path fallback.
function resolveSteps(room:WalkRoom,to:WalkRoom,steps:readonly Link[]){
 const hops=[room],gates:Link[]=[];
 for(const step of steps){
  const gate=step&&resolveGate(hops[hops.length-1],step);
  if(!gate)return;
  gates.push(gate);hops.push(destination(gate))
 }
 if(hops[hops.length-1]===to&&gates.length)return {hops,gates}
}
function leg(from:WalkRoom,to:WalkRoom,gate?:Link){
 const precise=chosen(from,to,gate);
 if(precise.length)return precise;
 const a=from==='staircase'&&upstairs(to)?landing:points[from];
 const b=to==='staircase'&&upstairs(from)?landing:points[to];
 const m=elbows[from]?.[to]??elbows[to]?.[from]?.slice().reverse();
 return m?[a,...m,b]:[]
}
// A change of side inside the stalls follows the edge of the orchestra.
// The detached rear door must never acquire a line across the last bench.
function between(room:WalkRoom,a:Point,b:Point):Point[]|null{
 if(room==='backstage'&&Math.min(a[1],b[1])<108&&Math.max(a[1],b[1])>108){
  return [[292,a[1]],[292,b[1]]]
 }
 if(room==='house'){
  const p=Math.sign(a[1]-108),q=Math.sign(b[1]-108);
  if(p!==q){
   if(!p||!q)return null;
   return [[180,108+p*32],[201,108+p*22],[201,108+q*22],[180,108+q*32]]
  }
 }
 return []
}
function way(hops:WalkRoom[],gates?:readonly Link[]){
 if(hops.length<2)return '';
 let d='',stops='';
 let start:Point|undefined,finish:Point|undefined,penultimate:Point|undefined;
 for(let i=1;i<hops.length;i++){
  const room=hops[i-1];
  const line=leg(room,hops[i],gates?.[i-1]);
  if(line.length<2)return '';
  const turn=finish?between(room,finish,line[0]):null;
  if(finish&&gates)stops+=dot(finish[0],finish[1],3.7,paper)+dot(finish[0],finish[1],2.4,warm);
  if(!start)start=line[0];
  d+=(turn?'L':'M')+(turn?[...turn,...line]:line).map(p=>p.join(' ')).join('L');
  finish=line[line.length-1];penultimate=line[line.length-2]
 }
 if(!start||!finish||!penultimate)return '';
 const [sx,sy]=start,[x,y]=finish,[px,py]=penultimate;
 const angle=round(Math.atan2(y-py,x-px)*180/Math.PI);
 const mark='M2 0L-9 -6L-7 0L-9 6Z';
 return '<g data-campus-route="'+hops.join(' ')+'" stroke-linecap="round" stroke-linejoin="round">'+
  path(d,5.3,paper)+path(d,3,warm,'none','stroke-dasharray="5 5"')+stops+dot(sx,sy,6,paper)+
  dot(sx,sy,4.6,cool)+dot(sx,sy,1.8,paper)+'<g transform="translate('+x+' '+y+') rotate('+angle+')">'+
  path(mark,3,paper,warm)+path(mark,.9,warm,warm)+'</g></g>'
}

/** Schematic, not a walkability or fire map. Library evidence identifies the wing only. */
export function campusInk(room:WalkRoom,to:WalkRoom|null,lang:Lang,link?:Link,steps?:readonly Link[]):string{
 const here=Object.hasOwn(names,room)?room:'house';
 const goal=to&&Object.hasOwn(names,to)?to:null;
 const chain=steps&&goal?resolveSteps(here,goal,steps):undefined;
 const next=goal&&(goal!==here||chain)?goal:null;
 const ru=lang==='ru',t=(r:string,e:string)=>ru?r:e;
 const name=(k:WalkRoom)=>names[k][ru?0:1];
 const direct=link&&next?resolveGate(here,link):undefined;
 const gates=steps?chain?.gates:direct&&destination(direct)===next?[direct]:undefined;
 const gate=gates?.[0],first=gate?destination(gate):next;
 const d=gate&&first?side(here,first,gate):0;
 const note=steps&&next&&!chain?t('Путь не отмечен','Route not marked'):
  (here==='forecourt'||first==='forecourt')&&next?t('Главный вход с rue Le Peletier','Main entrance on rue Le Peletier'):
  d<0?t('Слева, если смотреть на сцену','Left as you face the stage'):
  d>0?t('Справа, если смотреть на сцену','Right as you face the stage'):
  gate&&here==='foyer'&&first==='box'?gate.x<0?t('У бюста','By the bust'):t('Дальний конец фойе','Far end of the foyer'):
  gate&&(here==='house'&&first==='vestibule'||gate.to==='house/vestibule')?t('За последним рядом','Behind the last row'):
  next?t('Переход показан условно','Route shown schematically'):t('Ложи над партером','Boxes above the stalls');
 const hops=steps?chain?.hops??[]:next?itinerary(here,next):[];
 const id='ttk-cp-'+here+'-'+(next??'at')+(ru?'-r':'-e');
 const resource=(v:string)=>'url(#'+id+v+')';
 const tint=(k:WalkRoom)=>here===k?cool:next===k?warm:ink;
 const swatch=(k:WalkRoom)=>resource(k===here?'h':'t');
 const wash=(surface:typeof ground)=>Object.entries(surface).map(([k,d])=>{
  const key=k as WalkRoom;
  const selected=key===here||key===next;
  return '<g data-campus-room="'+key+'">'+path(d,selected?1.8:.6,selected?tint(key):fine,
   selected?swatch(key):key==='library'?'#e5d4b4':'#fbedd2',
   'fill-rule="evenodd"'+(key==='library'?' stroke-dasharray="3 3"':''))+'</g>'
 }).join('');
 const stamp=(k:WalkRoom,x:number,y:number,angle=0,sz=16,label=name(k))=>
  '<g transform="translate('+x+' '+y+') rotate('+angle+')">'+tag(label,0,sz*.32,sz,tint(k),700,
   'paint-order="stroke" stroke="'+paper+'" stroke-width="4" stroke-linejoin="round"')+'</g>';
 const row=(k:WalkRoom,y:number,s:string,goal=false)=>
  path('M238 '+(y-14)+'h30v17h-30Z',1,goal?warm:cool,resource(goal?'t':'h'))+
  tag(s,278,y,16,ink,500,'text-anchor="start" font-style="italic"')+
  tag(name(k),351,y,20,goal?warm:cool,700,'text-anchor="start"');
 const title=t('План Оперы. Вы здесь — ','Opera plan. You are here — ')+name(here)+(next?t('. Цель — ','. Destination — ')+name(next):'')+'.';
 const libraryNote=t('Этаж библиотеки неизвестен','Library floor unknown');
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 530 334" width="100%" role="img" aria-label="'+
  title+'" style="display:block;height:auto" font-family="Georgia,Times New Roman,serif" text-anchor="middle" stroke-linejoin="round">'+
  '<title>'+title+'</title><desc>'+t('Внизу вынесен верхний этаж. ','The upper tier is shown in the inset below. ')+
  note+'. '+libraryNote+'.</desc><defs>'+
  '<linearGradient id="'+id+'p" x2=".2" y2="1"><stop stop-color="#eddbb4"/><stop offset=".55" stop-color="'+paper+'"/><stop offset="1" stop-color="#ead6af"/></linearGradient>'+
  '<pattern id="'+id+'h" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#b6d4c1"/>'+
  path('M-1 1L1 -1M-1 7L7 -1M5 7L7 5',1.18,cool)+'</pattern>'+
  '<pattern id="'+id+'t" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#eec08a"/>'+
  path('M0 0L8 8M8 0L0 8',1.1,warm)+'</pattern></defs>'+
  '<rect width="530" height="334" fill="'+resource('p')+'"/>'+
  path('M5 5H525V329H5ZM8 8H522M8 326H522M11 205H519M223 212V322',.92,fine)+
  path('M8 9H522M8 325H522M11 207H519',.45,fine)+
  '<g data-campus-level="ground">'+wash(ground)+groundLines+pavement+'</g>'+
  '<g data-campus-level="upper">'+wash(upper)+upperLines+'</g>'+
  '<g paint-order="stroke" stroke="'+paper+'" stroke-width="3.6">'+
  tag('rue Le Peletier',0,0,14.5,ink,500,'letter-spacing="1.25" font-style="italic" transform="translate(22 106) rotate(-90)"')+'</g>'+
  tag('rue Drouot',0,0,15,ink,500,'letter-spacing="1.2" font-style="italic" transform="translate(506 106) rotate(90)"')+
  tag(t('Этаж лож','Box tier'),0,0,16,ink,600,'transform="translate(33 266) rotate(-90)"')+
  path('M125 40V58M338 168V139M179 284V292',3.5,paper)+
  path('M125 40V58',1.4,tint('staircase'))+path('M338 168V139',1.4,tint('dance'))+
  path('M179 284V292',1.3,tint('box'))+dot(338,139,2.35,tint('dance'))+dot(125,58,2.35,tint('staircase'))+
  stamp('forecourt',44,148,-90,15)+stamp('vestibule',79,59,-90,14)+stamp('staircase',149,31,0,16)+
  stamp('house',167,103,0,15.3)+stamp('backstage',259,104,0,17)+
  stamp('dance',343.5,179,0,14,t('Танцзал','Dance'))+stamp('library',428,72,0,15.6)+
  tag(t('Двор','Mansion'),436,112,14.5,fine,500,'font-style="italic"')+
  tag(t('особняка','court'),436,132,14.5,fine,500,'font-style="italic"')+
  stamp('box',179,266,0,15.5)+stamp('foyer',79,266,-90,17)+
  way(hops,gates)+
  row(here,235,t('Здесь','Here'))+
  (next?row(next,264,next===here?t('Назад','Back'):t('Куда','To'),true):tag(t('Фойе над вестибюлем','Foyer above the lobby'),238,264,18,ink,500,'text-anchor="start"'))+
  path('M238 276H507',.85,fine)+
  tag(note,238,294,15,ink,500,'text-anchor="start" font-style="italic"')+
  tag(libraryNote,238,314,15,ink,500,'text-anchor="start" font-style="italic"')+'</svg>'
}
