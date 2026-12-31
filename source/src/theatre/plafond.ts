/** Original, conjectural ornament for the auditorium. This is a continuous
 * paint layer in ceiling UV space. A broken key keeps its own bit of paint.
 * Distances here are drafting units in a centred 1024-unit square. */
export function paintPlafond(c:CanvasRenderingContext2D,size:number){
 const pi=Math.PI,tau=2*pi;
 const navy='#183351',lapis='#326591',umber='#633325',bronze='#a9632c',leaf='#ddb565',edge='#fbe4ad',ivory='#f3deb8';
 c.save();c.translate(size*.5,size*.5);c.scale(size/1024,size/1024);
 c.lineJoin='round';c.lineCap='round';
 const path=(d:string,fill:string|CanvasGradient|null,ink:string|null=null,w=1)=>{
  const p=new Path2D(d);
  if(fill){c.fillStyle=fill;c.fill(p)}
  if(ink){c.strokeStyle=ink;c.lineWidth=w;c.stroke(p)}
 };
 const orbit=(r:number,ink:string,w:number)=>{
  c.beginPath();c.arc(0,0,r,0,tau);c.lineWidth=w;c.strokeStyle=ink;c.stroke()
 };
 const dot=(x:number,y:number,r:number,ink:string,ry=r,rotation=0)=>{
  c.beginPath();c.ellipse(x,y,r,ry,rotation,0,tau);c.fillStyle=ink;c.fill()
 };
 const mirrored=(draw:()=>void)=>{
  c.save();draw();c.scale(-1,1);draw();c.restore()
 };
 const laurel=(x:number,y:number,w:number,h:number)=>{
  c.save();c.translate(x,y);c.scale(w/100,h/100);
  mirrored(()=>{
   path('M -9 46 Q 61 16 23 -44',null,umber,4);
   path('M -9 45 Q 60 16 23 -44',null,edge,2);
   for(let j=0;j<9;j++){
    const t=j/9,a=(1-t)*(1-t),b=2*(1-t)*t,d=t*t;
    c.save();c.translate(-9*a+61*b+23*d,46*a+16*b-44*d);
    c.rotate(Math.atan2(70-108*t,30+30*t));
    path('M0 0Q-10 -5 -8 -12Q-2 -9 0 0',leaf,umber,.72);
    path('M1 3Q11 2 12 -6Q5 -5 1 3',edge,bronze,.71);
    c.restore()
   }
  });c.restore()
 };
 const lyre=()=>{
  mirrored(()=>{
   path('M0 25 C28 27 39 14 29 -4 Q21 -19 32 -26 L38 -28 Q43 -38 34 -39 Q24 -41 21 -28 C12 -8 39 11 0 19',leaf,umber,2);
   path('M2 21 C28 20 33 10 25 -5 Q17 -29 33 -33',null,edge,2);
   dot(34,-35,2.4,umber)
  });
  for(let k=-3;k<=3;k++)path('M'+k*5+' -21 L'+k*4+' 21',null,ivory,1.6);
  path('M-31 -24H31V-19H-31ZM-10 24L-16 33H16L10 24Z',leaf,umber,1.6)
 };
 const mask=()=>{
  path('M-24 -24 C-28 -6 -15 31 0 32 Q21 28 24 -24Q0 -36 -24 -24',ivory,umber,2.4);
  mirrored(()=>{
   path('M3 -9Q12 -17 19 -10Q11 -3 3 -9',navy);
   path('M2 8L6 6L3 -5M2 -17Q12 -24 19 -16',null,bronze,2);
   for(let k=0;k<6;k++)dot(5+k*4,-30+1.4*k*k,4.6,k%2?bronze:leaf,7.8,-.45*k)
  });
  path('M-11 11Q0 18 11 11Q2 27 -11 11',umber)
 };
 const ground=c.createRadialGradient(0,0,107,0,0,507);
 for(const [p,col] of [[0,navy],[.21,lapis],[.45,'#73949e'],[.68,'#ceac7e'],[.9,'#85372c'],[1,umber]] as const)ground.addColorStop(p,col);
 c.fillStyle=ground;c.fillRect(-512,-512,1024,1024);
 for(let i=0;i<8;i++){
  c.save();c.rotate(i*pi/4);
  const sky=c.createLinearGradient(0,-364,0,-146);
  sky.addColorStop(0,'#e0b885');sky.addColorStop(.52,i%2?'#6490a0':'#547392');sky.addColorStop(1,navy);
  path('M0 -165 C37 -181 73 -200 70 -235 C66 -266 102 -273 111 -295 C117 -314 85 -330 56 -330 Q17 -331 0 -357 Q-17 -331 -56 -330 C-85 -330 -117 -314 -111 -295 C-102 -273 -66 -266 -70 -235 C-73 -200 -37 -181 0 -165',sky,umber,8);
  mirrored(()=>{
   path('M0 -165 Q80 -193 69 -234 Q73 -259 100 -280 Q136 -319 63 -331 Q25 -333 0 -357',null,leaf,5);
   path('M0 -168 Q76 -198 66 -239 C75 -268 108 -274 107 -298',null,ivory,1.8);
   path('M0 -343Q13 -320 48 -323Q95 -322 96 -300C96 -284 66 -282 72 -301Q81 -312 88 -301Q81 -304 79 -298C100 -280 101 -321 44 -313Q23 -309 0 -322',leaf,umber,1.5);
   path('M56 -272 Q84 -301 65 -311Q70 -297 57 -299Q72 -292 56 -272',edge);
   path('M16 -198C47 -221 30 -250 57 -252C73 -252 68 -230 57 -237Q65 -244 57 -246Q42 -246 41 -217Z',leaf,umber,1.5);
   path('M93 -341 Q111 -352 134 -342 L131 -325 Q125 -349 117 -330Q116 -344 93 -341',edge);
   for(let k=0;k<5;k++)dot(17+k*7,-185-k*6,4.6-k*.5,edge,1.8,-.69)
  });
  c.translate(0,-264);dot(0,0,53,umber,63);dot(0,-1,50,leaf,60);dot(0,-1,47,navy,57);
  dot(0,-1,42,i%2?'#752e30':'#254766',51);laurel(0,2,141,130);
  c.save();c.scale(.78,.89);if(i%2)mask();else lyre();c.restore();
  c.translate(0,-150);
  path('M-132 25Q-86 -11 -57 -9C-32 -36 32 -36 57 -9Q86 -11 132 25Q83 4 39 24L0 31L-39 24Q-83 4 -132 25',navy,leaf,4);
  mirrored(()=>{
   path('M0 19C32 2 32 -20 62 0Q86 11 104 6C86 22 49 0 45 11Q68 9 68 23Q61 15 44 21Q24 29 0 19',leaf,umber,1.6);
   dot(44,3,4,edge)
  });
  for(let j=0;j<10;j++){c.rotate(tau/10);dot(0,12,3.9,edge,8)}
  dot(0,0,7,bronze);dot(-1,-2,4.3,ivory);
  c.restore()
 }
 for(const [r,v,w] of [[143,umber,24],[141,leaf,18],[141,navy,11],[161,ivory,2],[360,umber,11],[358,edge,4],[370,leaf,6],[385,navy,14],[393,edge,3],[455,umber,14],[453,leaf,5],[471,navy,18],[461,ivory,1.8],[487,leaf,8]] as const)orbit(r,v,w);
 for(let j=0;j<192;j++){
  c.rotate(tau/192);
  dot(0,-471,5,leaf,6.8,.42);dot(.2,-473,2.3,edge);
  if(j%2===0)dot(0,-385,7.7,leaf,3.2,-.41);
  if(j%3===0)dot(0,-141,3.3,ivory)
 }
 c.restore()
}
