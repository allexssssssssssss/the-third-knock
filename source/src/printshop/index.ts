import type { Game } from '../app/session';
import { LAST_TICK } from '../contracts';
import { recordFor,type RecordData } from './record';
import { W,H,canvas,paper,photograph,chandelier,rosette,rule,line,
  ink,red,muted,book,hand,bold,face,type Pen } from './press';

function front(data:RecordData,frame:HTMLCanvasElement){
  const p=paper();
  const {portrait,x,width,y,height}=photograph(p,frame,data.stamp);
  const caption='PARIS    ·    SALLE LE PELETIER';
  if(portrait){
    const left=x+width+45,space=W-left-74,cx=left+space/2;
    chandelier(p,cx,278);
    line(p,caption,cx,451,space,23,bold,red,'center',2);
    rule(p,cx-126,488,cx+126,488);
    const words=data.title.split(' ');
    let cut=1;
    for(let i=2;i<words.length;i++){
      if(Math.abs(words.slice(0,i).join(' ').length-data.title.length/2)
        <Math.abs(words.slice(0,cut).join(' ').length-data.title.length/2))cut=i;
    }
    const lines=[words.slice(0,cut).join(' '),words.slice(cut).join(' ')];
    p.font='600 78px "Cormorant Garamond", Georgia, serif';
    const size=Math.min(78,Math.floor(78*space/Math.max(...lines.map(s=>p.measureText(s).width))));
    lines.forEach((s,i)=>line(p,s,cx,565+i*size,space,size,book,ink,'center'));
    rosette(p,cx,730,24);
    line(p,data.series,cx,794,space,18,bold,muted,'center',4);
  }else{
    const base=y+height,extra=736-base;
    line(p,caption,700,base+51+extra*.32,900,21,bold,red,'center',4);
    line(p,data.title,700,base+120+extra*.52,1180,70,book,ink,'center');
    line(p,data.series,700,901,510,18,bold,muted,'center',4);
    for(const x of [215,1185]){
      rule(p,x-115,894,x+115,894);rosette(p,x,894,16);
    }
  }
  return p.canvas;
}

function entry(p:Pen,[label,value]:string[],x:number,y:number,w:number){
  p.font='500 23px Manrope, Arial, sans-serif';
  const left=Math.min(w*.54,p.measureText(label).width+3);
  line(p,label,x,y,left,23,face,muted);
  line(p,value,x+w,y,w-left-18,24,bold,ink,'right');
}

function trial(p:Pen,d:Extract<RecordData,{kind:'run'}>){
  const {tr}=d;
  rule(p,690,207,690,516);
  line(p,tr('Моё решение','My decision'),84,234,555,40,book,red);
  line(p,tr('У меловой черты','At the chalk line'),733,234,580,40,book,red);
  d.terms.forEach((row,k)=>entry(p,row,84,273+k*29,565));
  d.events.forEach((row,k)=>entry(p,row,733,278+k*37,580));
  rule(p,733,369,1313,369);
  const cols=[733,1000,1313] as const;
  const headings=[tr('Такт ','Tick ')+LAST_TICK,tr('База','Base'),tr('Мой итог','My result')];
  headings.forEach((s,j)=>line(p,s,cols[j],397,164,20,bold,red,j===0?'left':j===1?'center':'right'));
  d.zones.forEach((row,k)=>row.forEach((s,j)=>
    line(p,s,cols[j],433+37*k,180,23,j===2?bold:face,j===0?muted:ink,j===0?'left':j===1?'center':'right')));
  rule(p,84,536,1316,536);
  line(p,tr('Первое отличие от базы','First difference from base'),84,580,421,30,book,red);
  line(p,d.divergence,1316,580,775,26,bold,ink,'right');
  line(p,d.detail,84,624,1232,26,face,ink);
  p.font='700 25px Manrope, Arial, sans-serif';
  if(d.code && p.measureText(d.code).width<=985){
    line(p,tr('КОД ОПЫТА','TRIAL CODE'),84,690,224,19,bold,red,'left',2);
    line(p,d.code,1316,690,985,25,bold,ink,'right');
  }
}

function salvage(p:Pen,d:Extract<RecordData,{kind:'salvage'}>){
  const {tr}=d;
  line(p,d.detail,700,265,1200,49,hand,ink,'center');
  // An etched pile of numbered timbers on the reverse only.
  for(let k=0;k<3;k++){
    const x=530+[22,-10,0][k],y=329+k*40;
    p.strokeStyle=muted;p.lineWidth=2;p.strokeRect(x,y,340,36);
    for(let j=1;j<=k+1;j++)rule(p,x+20+j*7,y+8,x+18+j*7,y+26,red,3);
    for(let j=0;j<4;j++){
      p.beginPath();p.moveTo(x+60,y+7+j*7);
      p.bezierCurveTo(x+150,y+j*7,x+195,y+17+j*6,x+330,y+6+j*7);p.lineWidth=1;p.strokeStyle=muted;p.stroke();
    }
  }
  const rows=[[tr('Сохранено','Kept'),d.kept],[tr('Утрачено','Lost'),d.lost]];
  rows.forEach(([key,s],i)=>{
    line(p,key,109,555+i*81,223,38,book,red);
    line(p,s,365,555+i*81,920,31,face,ink);
  });
}

function back(d:RecordData){
  const p=paper();
  line(p,d.stamp,84,96,660,19,bold,red,'left',2.5);
  line(p,'SALLE LE PELETIER    /    PARIS',1316,96,560,18,bold,muted,'right',2);
  line(p,d.title,84,161,1210,62,book,ink);
  rosette(p,1289,146,24);
  rule(p,84,184,1316,184,muted,2);
  if(d.kind==='run')trial(p,d);else salvage(p,d);
  rule(p,84,722,1316,722,muted,2);
  line(p,d.limit,84,762,1232,24,bold,red);
  line(p,d.history,84,801,1232,23,face,ink);
  d.sources.forEach((s,i)=>line(p,s,84,849+i*32,1232,22,face,muted));
  return p.canvas;
}

export function makeCard(g:Game,frame:HTMLCanvasElement):HTMLCanvasElement[]{
  const data=recordFor(g);
  return [front(data,frame),back(data)];
}

export function downloadPair(cards:HTMLCanvasElement[]):void{
  const out=canvas(H*2),p=out.getContext('2d')!;
  cards.forEach((card,i)=>p.drawImage(card,0,H*i));
  out.toBlob(blob=>{
    if(!blob)return;
    const a=document.createElement('a');
    a.download='Le-Peletier-Alternative.png';
    a.href=URL.createObjectURL(blob);
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  },'image/png');
}
