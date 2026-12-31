import type {Sculpt,Path,Point} from '../theatre/vignetteSculpt';
import type {Patron} from './plan';

const {cos,sin,PI}=Math;
const black=0x1b171b;

// The seat is centred on the survey cell. The real padded roll ends
// at -.178 m with its crest at .456 m and the back rail at -.147 m.
export function below(s:Sculpt,p:Patron,d:number){
 const {trousers,cell}=p;
 const tuck=cell.row.id===6&&Math.abs(cell.x)>3.45?.036:cell.row.id===6?.019:0;
 const rake=cell.row.kind==='pit'?Math.max(-1-cell.y,-.9125-cell.y+(cell.z-.27-11.66)*.014/.553):
   cell.row.kind==='amphitheatre'?-.012:0;
 for(const k of [-1,1]){
  const x=k*(.081+.012*p.twist),foot=x+p.twist*.063;
  const path:Path[]=[[foot,.04+rake,.329,.053,.041],[foot,.058+rake,.245,.052,.044],
   [x,.474,.268,.066,.071],[x,.507,-.076,.078,.073]];
  if(d>=4)path.splice(2,0,[foot,.162,.237,.045,.045],[x,.407,.255,.063,.051]);
  if(d===0)path.splice(0,2,[foot,.04+rake,.282,.055,.048]);
  if(d>=3)path.splice(path.length-1,0,[x,.50,.197,.075,.075]);
  if(tuck)for(let i=0;i<path.length-1;i++)path[i][2]-=tuck;
  s.sweep(path,trousers,d<2?3:d===2?4:5);
  if(d>=4)s.sweep([[foot,.042,.38,.046,.023],[foot,.049,.317,.055,.038],
   [foot,.058+rake,.232,.053,.053],[foot,.108,.232,.045,.047]],black,d===4?6:4)
 }
 if(d>=2){
  // A fold of coat skirts crosses the pressure patch on the cushion.
  s.panel([[-.164,.455,-.108],[-.161,.455,.12],[.162,.455,.12],[.164,.455,-.108]],0x370f14)
 }
}

// Cut the cloth and its facing from the very same radial edges. A flat
// triangle drawn across the lapels disappears inside a convex chest.
export function above(s:Sculpt,p:Patron,d:number){
 const {shoulder:y,head:h,width:w,front:z,shift:x,cut,cloth,lining,skin}=p;
 const lapels=cut===0||cut===3,open=lapels||cut===1;
 const top=x*.73,shade=cut===0?0xc0ad99:cut===3?0x60585a:lining;
 const trunk:Parameters<Sculpt['lathe']>[0]=[
  [.434,.145,.116,.012,0,.53],[.667,w*.91,.114,.026,x*.34,.8],
  [y-.015,w+.037,.114,z,top,.96],[y+.048,.071,.071,z+.012,x,.91]
 ];
 if(d>=2)trunk.splice(2,0,[y-.136,w+.006,.137,z-.019,x*.62,.85]);
 if(d>=3)trunk.splice(1,0,[.513,w+.018,.136,.021,0,.69]);
 const n=[4,5,7,8,11][d];
 s.lathe(trunk,cloth,n);
 s.lathe([[y+.024,.06,.062,z+.017,x,.62],[h-.051,.047,.046,z+.035,x,.81]],skin,d===4?7:d===0?3:4);
 if(d===0){
  s.panel([[x-.069,y+.018,z+.082],[x,y-.079,z+.127],[x+.069,y+.018,z+.082]],shade);
  return
 }
 const front=(row:number,width:number):Point=>{
  const [height,rx,rz,k=0,u=0]=trunk[trunk.length-1-row];
  const slope=Math.tan(PI/n)*rz/rx;
  return [u+width,height,k+rz-slope*Math.abs(width)+.005]
 };
 if(open){
  for(const k of [-1,1]){
   const w0=k*.034,w1=k*(lapels?.041:.011);
   s.panel([front(0,0),front(0,w0),front(1,w1),front(1,0)],shade);
   if(d>=2)s.panel([front(1,0),front(1,w1),front(2,0)],shade);
   if(d>=2&&lapels){
    const trim=cut===0?0x473e3b:0x282f34;
    s.panel([front(0,w0),front(0,k*.041),front(1,k*.086),front(1,w1)],trim);
    s.panel([front(1,w1),front(1,k*.077),front(2,0)],trim)
   }
  }
  if(d>=2)s.lathe([[y+.022,.084,.085,z+.01,x,.85],[y+.066,.067,.067,z+.018,x,.88]],shade,6)
 }else if(d>=2){
  s.lathe([[y-.053,.159,.125,z+.022,top,.62],[y+.017,.131,.121,z+.029,x],[y+.068,.083,.086,z+.031,x,.92]],lining,d===2?5:8,.044,4);
  if(d>=3&&cut===2)s.sweep([[x-.076,y,z+.118,.038,.019],[x-.048,y-.12,z+.149,.049,.017],
    [x-.061,y-.231,z+.132,.042,.014]],lining,5)
 }
 if(d===4&&p.cut!==2){
  const [y0,,r0,t0=0,m0=0]=trunk[2];
  s.oval([m0,y0,t0+r0],[.008,.008,.006],0xb29571,5,2)
 }
}

// One hand can rest across the lap, the other at a coat fastening or
// near the chin. A phone arm is replaced by the two-bone assembly.
export function folded(s:Sculpt,p:Patron,d:number,k:number){
 const {cloth,front,shoulder:y,shift:x,side}=p;
 const up=!p.cue&&k===side&&p.bob>.81;
 const ex=k*Math.min(p.cell.w*.5-.056,.173+.014*p.twist),ez=up?.210:.113+.038*p.twist;
 const sx=x*.55+k*(p.width-.012);
 const wx=x+k*(up?.057:.076+p.twist*.09),wy=up?y+.008:.609+.038*(k===side?1:0),wz=up?front+.172:.201+.032*k*p.side;
 const path:Path[]=[[sx,y,front,.055],[ex,y-(up?.216:.285),ez,.044],[wx,wy,wz,.032]];
 if(d>=2)path.unshift([sx*.84,y+.027,front,.036]);
 if(d>=3)path.splice(path.length-1,0,[(wx+ex)*.5,wy*.46+(y-(up?.213:.283))*.54,(wz+ez)*.5,.047]);
 s.sweep(path,cloth,d<=1?3:d===2?4:5);
 const hand:Point=up?[x+k*.056,y+.073,front+.142]:[wx-k*.065,wy-.02,wz+.024];
 if(d===0||d===1&&k===1){
  const a=s.vertex(wx-.025,wy,wz,p.skin);
  s.vertex(wx+.025,wy,wz,p.skin);s.vertex(wx,wy+.018,wz+.025,p.skin);s.vertex(...hand,p.skin);
  s.face(a,a+1,a+3);s.face(a+1,a+2,a+3);s.face(a+2,a,a+3)
 }else{
  const [u,v,r]=hand;
  const dexterity:Path[]=[[wx,wy,wz,.028],[u,v,r,.035,.023],[u-k*.031,v+(up?.021:-.024),r-.014,.011,.008]];
  if(d>=3){
   dexterity.splice(2,0,[u-k*.021,v+(up?.018:-.013),r-.002,.026,.016]);
   s.sweep([[wx,wy,wz+.021,.012],[u+k*.022,v+.014,r+.008,.013],[u,v+.021,r+.011,.007]],p.skin,3)
  }
  s.sweep(dexterity,p.skin,d<=2?3:5)
 }
}

// The temple line is shared by the swept hair cap and the face, so it
// stays closed when the head pitches from a glowing lap to the proscenium.
export function portrait(s:Sculpt,p:Patron,d:number){
 const {skin,hair,style}=p,short=style<4,auburn=style===4||style===7;
 const n=[4,5,7,10,14][d];
 const seam=(a:number)=>{
  const t=cos(a),flank=sin(a);
  const recede=style===0?.025:0;
  const h=-.006+.066*t+recede+.013*sin(3*a+p.phase)-.021*(1-t*t);
  return [flank*.079,h,t*.092-.004] as const
 };
 const angle=(u:number)=>u*2*PI-(d>=2?.68:0)*sin(2*PI*u);
 const jaw=short?.057:.049;
 const face:Parameters<Sculpt['lathe']>[0]=[[-.109,.029,.039,.037],[-.046,.070,.089,.001],[.001,.076,.087]];
 if(d>=2)face.splice(1,0,[-.079,jaw,.068,.017]);
 if(d>=3)face.splice(face.length-1,0,[-.026,.073,.092]);
 if(d>=3)face.push([.023,.078,.092]);
 const rows=d?face.length:2;
 const chin=s.count;
 s.grid(n,rows,skin,(u,t)=>{
  const a=angle(u),z=cos(a),[rx,ry,rz]=seam(a);
  if(t===1)return [rx,ry,rz,.96];
  const [y,w,depth,b=0]=face[Math.round(t*rows)];
  const side=Math.max(0,Math.min(1,(.68-z)*2));
  const bridge=u===0?y===-.026?.025:y===-.046?.013:y===.001?.011:0:0;
  const light=t===0?.52:y===.001?.74:y===-.046?.81:.96;
  return [w*sin(a),y+side*(-.106+(ry+.106)*t-y),b+z*depth+bridge,light]
 },true);
 if(d>=2)for(let i=1;i<n-1;i++)s.face(chin,chin+i+1,chin+i);
 // Separate crown fan avoids a whole row of zero-area triangles and
 // makes the part, temple and occiput catch a continuous strip of light.
 const wave=style===5||style===3?.092:.038;
 const bands=d<3?2:d===3?3:4,peak=style===0?.107:style===5?.148:.123;
 const first=s.count;
 for(let j=0;j<bands;j++){
  const t=j/bands;
  for(let i=0;i<n;i++){
   const a=angle(i/n),[x,y,z]=seam(a);
   const r=cos(PI*.5*t)*(1+wave*cos(a*5+t*4+p.phase));
   if(!j)s.vertex(x,y,z,hair,.56);
   else s.vertex(sin(a)*r*(short?.094:.106)+p.twist*t*.05,y+(peak-y)*sin(PI*.5*t),
    -.013+cos(a)*r*(short?.11:.117),hair,.80+.18*sin(a*3+4*t+p.phase));
   const u=first+j*n+i,v=first+j*n+(i+1)%n;
   if(j)s.quad(u-n,v-n,u,v)
  }
 }
 const tip=s.vertex(p.twist*.05,peak,-.013,hair,.93);
 for(let i=0;i<n;i++)s.face(tip-n+i,tip-n+(i+1)%n,tip);
 if(d>=1){
  for(const k of [-1,1]){
   const y=.002+.003*p.twist;
   s.panel([[k*.014,y,.091],[k*.029,y+.005,.086],[k*.046,y,.075],[k*.031,y-.005,.085]],0x382323);
   if(d>=3){
    s.panel([[k*.013,.016,.094],[k*.027,.023,.09],[k*.049,.017,.075],[k*.029,.017,.09]],hair);
    s.panel([[k*.017,y-.001,.091],[k*.028,y+.002,.087],[k*.042,y,.079],[k*.03,y-.003,.087]],0xd7b090);
    s.panel([[k*.025,y,.09],[k*.031,y+.003,.088],[k*.036,y,.086],[k*.031,y-.003,.088]],0x311e1a);
    s.oval([k*.073,-.015,.001],[.011,.023,.014],skin,d===4?6:4,3);
    if(short&&style!==0)s.panel([[k*.062,.03,.046],[k*.081,.017,-.004],[k*.075,-.022,.015],[k*.071,-.014,.024]],hair)
   }
  }
  s.panel([[-.021,-.063,.085],[0,-.067,.091],[.021,-.063,.085],[0,-.058,.091]],0x793f3c)
 }
 if(d>=3){
  for(const k of [-1,1]){
   s.panel([[0,-.04,.105],[.011*k,-.036,.1],[.012*k,-.043,.093],[.005*k,-.045,.099]],0x774838);
   if(d===4)s.oval([k*.084,-.014,.005],[.003,.014,.008],0x985740,4,3)
  }
  if(style!==0&&style!==4)s.sweep([[-.062,.026,.057,.014],[-.029,.073,.072,.022],
   [.019,.084,.063,.029],[.067,.04,.038,.018]],hair,4);
  if(short&&p.cut===2)for(const k of [-1,1])s.panel([[0,-.049,.101],[.019*k,-.054,.089],[.027*k,-.062,.083],[0,-.056,.098]],hair)
 }
 if(!short&&d>=2){
  if(auburn)s.oval([.011,.038,-.092],[.064,.059,.055],hair,d===4?8:5,d>=3?4:2);
  else s.lathe([[-.139,.102,.069,-.052,0,.68],[-.071,.111,.084,-.041],[.012,.094,.069,-.038]],hair,d===4?8:5,.038,5)
 }
 if(d>=3&&p.cut===3&&p.style%2===0){
  for(const k of [-1,1])s.sweep([[k*.005,.008,.102,.0023],[k*.032,.017,.095,.0024],
   [k*.056,.013,.081,.0024],[k*.079,.008,.003,.0024]],black,3)
 }
}
