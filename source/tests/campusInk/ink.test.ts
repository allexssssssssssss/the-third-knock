import test from 'node:test';
import assert from 'node:assert/strict';
import {campusInk,campusTargets} from '../../src/campusInk';
import {routes,destination,type Link} from '../../src/app/ways';
import type {WalkRoom} from '../../src/app/walk';

const rooms=Object.keys(routes) as WalkRoom[];
const service=new Set<WalkRoom>(['library','dance','backstage']);
const hops=(svg:string)=>svg.match(/data-campus-route="([^"]+)"/)?.[1].split(' ') as WalkRoom[]|undefined;
function min(from:WalkRoom,to:WalkRoom){
 const queue=[from],seen=new Map([[from,0]]);
 for(const k of queue){
  if(k===to)return seen.get(k);
  for(const gate of routes[k]){
   const v=destination(gate);
   if(!seen.has(v)){seen.set(v,seen.get(k)!+1);queue.push(v)}
  }
 }
}
test('Detached floor plans. Current and destination use different hatches even in monochrome',()=>{
 for(const lang of ['ru','en'] as const)for(const room of rooms){
  const svg=campusInk(room,null,lang);
  assert.equal(campusInk(room,room,lang),svg);
  assert(!hops(svg));
  const levels=svg.split('data-campus-level="upper"');
  assert.equal(levels.length,2);
  const paint=(level:string,k:WalkRoom)=>level.includes('data-campus-room="'+k+'"');
  for(const k of rooms){
   assert.equal(paint(levels[0],k),k!=='foyer'&&k!=='box');
   assert.equal(paint(levels[1],k),k==='foyer'||k==='box'||k==='staircase')
  }
  assert.match(svg,lang==='en'?/Foyer above the lobby/:/Фойе над вестибюлем/);
  assert.match(svg,lang==='en'?/Library floor unknown/:/Этаж библиотеки неизвестен/);
  assert.match(svg,/rue Le Peletier/);assert.match(svg,/rue Drouot/);
  assert.equal(new Set([...svg.matchAll(/<pattern id="([^"]+)"/g)].map(m=>m[1])).size,2);
  assert.equal(svg.match(/fill="url\(#[^)]+t\)"/g),null)
 }
});
test('The drawn route uses real directed exits and only one public / backstage connection',()=>{
 for(const room of rooms)for(const to of rooms)if(room!==to){
  const path=hops(campusInk(room,to,'ru'))!;
  assert.deepEqual(hops(campusInk(room,to,'en')),path);
  assert.equal(path[0],room);assert.equal(path.at(-1),to);
  assert.equal(path.length,min(room,to)!+1);
  for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i];
   assert(routes[a].some(g=>destination(g)===b));
   if(service.has(a)!==service.has(b))assert.deepEqual([a,b].sort(),['backstage','house']);
   if(a==='library'||b==='library')assert([a,b].includes('dance'))
  }
 }
});
test('Standalone SVG contains only local resources, finite coordinates and bilingual strings',()=>{
 for(const lang of ['ru','en'] as const)for(const room of rooms)for(const to of [...rooms,null]){
  const svg=campusInk(room,to,lang);
  assert(svg.startsWith('<svg '));assert(svg.endsWith('</svg>'));
  assert.match(svg,/viewBox="0 0 530 334"/);assert.match(svg,/role="img" aria-label="[^"]+"/);
  assert.doesNotMatch(svg,/(?:NaN|Infinity|undefined|<image|<script|<use|<foreignObject|href=|\son\w+=)/i);
  if(lang==='en')assert.doesNotMatch(svg,/[а-яё]/i);
  const ids=[...svg.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(ids.length,new Set(ids).size);
  for(const m of svg.matchAll(/url\(([^)]+)\)/g))assert(ids.includes(m[1].slice(1))&&m[1][0]==='#');
  if(to&&to!==room){
   assert.match(svg,/fill="url\(#[^)]+t\)"/);
   assert.match(svg,/stroke-dasharray="5 5"/)
  }
  assert.equal(campusInk(room,to,lang),svg)
 }
 const bad='" onload="bad' as WalkRoom;
 assert.equal(campusInk(bad,bad,'en'),campusInk('house',null,'en'))
});

test('All doors, including the two orchestra wings, follow audience left and right on both levels',()=>{
 const drawn=(svg:string)=>{
  const d=svg.match(/data-campus-route="[^"]+"[^>]*><path d="M([^"]+)"/)?.[1];
  assert(d);return d.split('L').map(pair=>pair.split(' ').map(Number))
 };
 for(const r of rooms){
  const results=new Set<string>();
  const branches=routes[r];
  for(const gate of branches){
   const to=destination(gate),ru=campusInk(r,to,'ru',gate),en=campusInk(r,to,'en',{...gate});
   const path=drawn(ru),ys=path.map(p=>p[1]);
   assert.deepEqual(path,drawn(en));
   results.add(JSON.stringify(path));
   if((r==='house'||r==='vestibule'&&to==='staircase')&&gate.x<0||gate.to.includes('west-')){
    assert(Math.max(...ys)<108);assert.match(en,/Left as you face the stage/)
   }
   if((r==='house'||r==='vestibule'&&to==='staircase')&&gate.x>0||gate.to.includes('east-')){
    assert(Math.min(...ys)>108);assert.match(ru,/Справа, если смотреть на сцену/)
   }
   if(gate.to==='house/vestibule'||r==='house'&&to==='vestibule'&&!gate.x){
    assert(ys.every(y=>y===108));assert.match(en,/Behind the last row/)
   }
   if(to==='box')assert(ys.at(-1)!>266);
   if(r==='box')assert(ys[0]>266);
   if(r==='foyer'&&to==='box')assert.equal(ys[0]<266,gate.x<0);
   if(r==='staircase')assert.equal(Math.min(...ys)>208,to==='foyer'||to==='box');
   if(to==='staircase')assert.equal(Math.min(...ys)>208,r==='foyer'||r==='box')
  }
  assert.equal(results.size,branches.length,r+' has visually identical exits')
 }
 const stale={...routes.house[0],x:9000,to:'<bad/>'};
 assert.equal(campusInk('house','vestibule','en',stale),campusInk('house','vestibule','en'))
});

function polyline(svg:string){
 return svg.match(/data-campus-route="[^"]+"[^>]*><path d="M([^"]+)"/)?.[1]
}
function checkTrip(room:WalkRoom,steps:readonly Link[]){
 const expected=[room,...steps.map(destination)],to=expected[expected.length-1];
 const frozen=Object.freeze(steps.map(g=>Object.freeze({...g})));
 const svg=campusInk(room,to,'ru',undefined,frozen);
 assert.deepEqual(hops(svg),expected);
 assert.deepEqual(polyline(svg),polyline(campusInk(room,to,'en',steps[0],steps)));
 const path=polyline(svg)!;
 let cursor=0;
 for(const [i,gate] of steps.entries()){
  const leg=polyline(campusInk(expected[i],expected[i+1],'ru',gate))!;
  const j=path.indexOf(leg,cursor);
  assert(j>=cursor,'missing ordered gate '+expected[i]+' -> '+gate.to);
  cursor=j+leg.length
 }
 return svg
}
test('Multi-step selection honours every handed-off door, including repeated rooms',()=>{
 const west=routes.house.find(g=>g.x<0&&g.to==='vestibule/vestibule')!;
 const east=routes.vestibule.find(g=>g.to==='house/east-pit')!;
 const right=routes.house.find(g=>g.x>0&&g.to==='backstage/curtain')!;
 const left=routes.house.find(g=>g.x<0&&g.to==='backstage/curtain')!;
 const steps=[west,east,right];
 const svg=checkTrip('house',steps);
 assert.match(checkTrip('house',[west,east]),/Назад/);
 // In this pocket the only usable exit heads to the lobby. The direct
 // choice on the left would point into the fallen roof.
 assert.equal(svg,campusInk('house','backstage','ru',left,steps));
 assert(!polyline(svg)!.includes(polyline(campusInk('house','backstage','ru',left))!));
 const reverse=routes.vestibule.find(g=>g.to==='house/vestibule')!;
 const rear=routes.house.find(g=>g.x===0&&g.to==='vestibule/vestibule')!;
 checkTrip('house',[rear,east,right]);
 const around=routes.foyer.find(g=>g.to==='box/passage'&&g.x>0)!;
 const upper=routes.box.find(g=>g.to==='staircase/upper')!;
 const lobby=routes.staircase.find(g=>g.to==='vestibule/vestibule')!;
 checkTrip('foyer',[around,upper,lobby,reverse]);
 checkTrip('foyer',[around,upper,routes.staircase.find(g=>g.to==='foyer/foyer')!]);
 for(const r of rooms)for(const a of routes[r])for(const b of routes[destination(a)]){
  checkTrip(r,[a,b])
 }
});
test('Stale, interrupted and empty explicit paths cannot silently become a direct arrow',()=>{
 const service=routes.house.find(g=>g.to==='backstage/curtain')!;
 const wrong={...service,x:service.x+.1};
 for(const broken of [[],[wrong],[{...service,to:'bad"><script>'}],[routes.library[0]],[service,routes.backstage[0]]]){
  const svg=campusInk('house','backstage','en',service,broken);
  assert(!hops(svg));assert(!svg.includes('<script>'))
 }
 assert(hops(campusInk('house','backstage','en',service)))
});
test('Independent room buttons are disjoint, labelled, inside the plate and stable in either locale',()=>{
 type Box={room:string;x:number;y:number;w:number;h:number};
 const read=(lang:'en'|'ru')=>{
  const html=campusTargets(lang);
  assert.doesNotMatch(html,/color|background|onclick|url\(|<svg|class=/i);
  const all=[...html.matchAll(/<button type="button" data-room="(\w+)" aria-label="([^"]+)" title="\2" style="position:absolute;left:([\d.]+)%;top:([\d.]+)%;width:([\d.]+)%;height:([\d.]+)%"><\/button>/g)];
  assert.equal(html,all.map(a=>a[0]).join(''));
  assert.equal(all.length,10);
  return all.map(([,room,label,x,y,w,h])=>{
   assert.equal(/[а-яё]/i.test(label),lang==='ru');
   return {room,x:+x*5.3,y:+y*3.34,w:+w*5.3,h:+h*3.34}
  })
 };
 const areas:Box[]=read('en');
 assert.deepEqual(areas,read('ru'));
 assert.deepEqual(new Set(areas.map(b=>b.room)),new Set(rooms));
 assert.equal(areas.filter(b=>b.room==='staircase').length,2);
 for(const [i,a] of areas.entries()){
  assert(a.x>=0&&a.y>=0&&a.x+a.w<=530&&a.y+a.h<=334);
  for(const width of [268,280,320,350,390,530,600])assert(Math.min(a.w,a.h)*width/530>=24);
  for(const b of areas.slice(i+1))assert(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y)
 }
 const at=(x:number,y:number)=>areas.find(b=>x>b.x&&x<b.x+b.w&&y>b.y&&y<b.y+b.h)?.room;
 for(const [x,y,room] of [[22,106,'forecourt'],[44,148,'forecourt'],[36,108,'forecourt'],
  [79,62,'vestibule'],[79,108,'vestibule'],[162,103,'house'],[259,104,'backstage'],[341,122,'dance'],
  [342,179,'dance'],[428,72,'library'],[141,31,'staircase'],[116,67,'staircase'],[116,149,'staircase'],
  [116,228,'staircase'],[116,304,'staircase'],[80,266,'foyer'],[162,266,'box'],[179,296,'box']] as const)assert.equal(at(x,y),room)
});

test('Street sits outside the ground-floor portico and retains a dedicated target in either language',()=>{
 for(const [lang,label] of [['ru','Улица'],['en','Street']] as const){
  const ink=campusInk('forecourt',null,lang),buttons=campusTargets(lang);
  const [ground,upper]=ink.split('data-campus-level="upper"');
  assert.equal(ink.split('data-campus-room="forecourt"').length,2);
  assert.match(ground,/data-campus-room="forecourt"/);assert(!upper.includes('data-campus-room="forecourt"'));
  assert(ink.includes('>'+label+'</text>'));assert(ink.includes('>rue Le Peletier</text>'));
  assert(buttons.includes('data-room="forecourt" aria-label="'+label+'" title="'+label+'"'));
  assert.equal((buttons.match(/data-room="forecourt"/g)??[]).length,1)
 }
});

test('Street uses the central lobby door in both directions, including deliberate returns',()=>{
 assert.equal(rooms.length,9);
 for(const from of rooms)for(const gate of routes[from]){
  const to=destination(gate);
  if(from==='forecourt'||to==='forecourt')assert.deepEqual([from,to].sort(),['forecourt','vestibule'])
 }
 const outside=routes.vestibule.find(g=>destination(g)==='forecourt');
 const inside=routes.forecourt.find(g=>destination(g)==='vestibule');
 assert(inside&&outside);
 const door=polyline(checkTrip('forecourt',[inside]))!.split('L');
 assert.deepEqual(door,['36 108','52 108','69 108','95 108']);
 assert.deepEqual(polyline(checkTrip('vestibule',[outside]))!.split('L'),door.reverse());
 for(const start of ['forecourt','vestibule'] as const){
  const order=start==='forecourt'?[inside,outside]:[outside,inside];
  assert.match(checkTrip(start,order),/Назад/);
  assert.match(campusInk(start,start,'en',undefined,order),/>Back<\/text>/)
 }
 const west=routes.house.find(g=>g.x<0&&destination(g)==='vestibule')!;
 const east=routes.vestibule.find(g=>g.to==='house/east-pit')!;
 const stage=routes.house.find(g=>g.x>0&&destination(g)==='backstage')!;
 checkTrip('house',[west,outside,inside,east,stage]);
 for(const room of rooms)if(room!=='forecourt'){
  const arrival=hops(campusInk(room,'forecourt','ru'))!;
  const departure=hops(campusInk('forecourt',room,'en'))!;
  assert.equal(arrival.at(-2),'vestibule');
  assert.equal(departure[1],'vestibule')
 }
});
