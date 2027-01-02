import {Group,Mesh,MeshStandardMaterial} from 'three';
import {castGeometry} from '../surfaces/casts';
import {bindScan} from '../surfaces/scans';
import {Bench,brass,bronze,gilt,hemp,tau,out,up,type P} from './workshop';

export function ornaments(high:boolean){
  const root=new Group();root.name='grand_passament';
  const art=new Bench(high);
  const samples=high?32:20;
  const arc=(point:(u:number)=>P,r:number,c:number,n=samples)=>{
    const path:P[]=[];
    for(let i=0;i<=n;i++)path.push(point(i/n));
    art.sweep(path,r,c,high?5:4);
  };
  function rose(x:number,y:number,z:number,r:number){
    art.cylinder([x,y,z],out,r,.082,bronze,high?16:10);
    art.hoop([x,y,z+.043],r*.85,r*.114,gilt,'xy',high?14:10);
    art.cylinder([x,y,z+.062],out,r*.49,.064,brass,8);
  }
  // Short brass hangers tie both sets of rosettes to their battens.
  for(const x of [-5.91,-1.97,1.97,5.91]){
    art.cylinder([x,13.58,-.951],out,.05,.55,bronze,8);
    art.cylinder([x,9.417,-.817],out,.04,.39,bronze,8);
    art.cylinder([x,9.754,-.976],up,.037,.7,bronze,8);
  }
  art.cylinder([0,12.28,-1.119],out,.17,.724,bronze,10);
  art.block([0,11.274,-.663],.14,.213,.08,brass);
  for(let j=-1;j<=1;j++){
    const x=3.94*j;
    arc(u=>[x+3.94*(u-.5),13.68-1.34*Math.sin(Math.PI*u)**.73,-.732],.047,brass);
    arc(u=>[x+3.94*(u-.5),13.68-1.55*Math.sin(Math.PI*u)**.73,-.705],.019,gilt);
    arc(u=>[x+3.94*(u-.5),9.49-.65*Math.sin(Math.PI*u)**.75,-.626],.027,brass);
    for(let i=1;i<=7;i++){
      const u=i/8;
      art.cylinder([x+3.94*(u-.5),13.67-1.55*Math.sin(Math.PI*u)**.73,-.687],out,.059,.058,gilt,6);
    }
  }
  // Lyre and laurel on a cabochon. Relief is visible from either aisle.
  art.cylinder([0,12.28,-.713],out,.934,.137,0x4f0b19,samples);
  art.hoop([0,12.28,-.632],.924,.048,brass,'xy',samples);
  art.hoop([0,12.28,-.625],.817,.017,gilt,'xy',samples);
  for(const s of [-1,1]){
    arc(u=>[s*(.19+.273*Math.sin(u*3.24)+.32*u**6),11.795+1.02*u,-.575],.051,gilt,14);
    arc(u=>[s*1.19*Math.sin(u*1.92),12.31-1.11*Math.cos(u*1.92),-.63],.024,brass,21);
    for(let i=0;i<10;i++){
      const a=.25+i*.159,x=s*1.19*Math.sin(a),y=12.31-1.11*Math.cos(a);
      for(const b of [-.52,.52]){
        const dx=s*Math.cos(a+b),dy=Math.sin(a+b);
        art.sweep([[x,y,-.63],[x+dx*.092,y+dy*.092,-.607],[x+dx*.207,y+dy*.207,-.607]],
          [.012,.047,.003],i%2?gilt:brass,4);
      }
    }
    for(const x of [1.97,5.91]){
      rose(x*s,13.58,-.70,.176);
      rose(x*s,9.417,-.628,.157);
      arc(u=>[x*s+.062*Math.sin(u*4)*s,9.384-.568*u,-.616],.028,gilt,9);
      art.sweep([[x*s-.046*s,8.855,-.616],[x*s-.046*s,8.766,-.616],
        [x*s-.046*s,8.69,-.616],[x*s-.046*s,8.43,-.616]],[.056,.106,.075,.115],brass,10,[-1,0,0],true);
    }
    // Two woven loops pulled around the heavy side return.
    for(const k of [0,1]){
      arc(u=>[s*(5.173+1.54*u),4.91+.28*u-.244*Math.sin(Math.PI*u)-k*.12,
        -1.443+.603*Math.sin(Math.PI*u)],.052,k?hemp:brass,22);
    }
    art.cylinder([5.49*s,4.767,-1.164],out,.052,.466,bronze,8);
    rose(5.49*s,4.767,-.995,.161);
    arc(u=>[s*(5.49-.59*Math.sin(u*2.14)),4.767-1.31*u,-.969+.154*u],.039,brass);
    arc(u=>[s*(5.49-.49*Math.sin(u*1.76)),4.763-1.31*u,-.966+.152*u],.022,gilt);
  }
  for(let i=-2;i<=2;i++)art.cylinder([i*.087,12.22,-.574],up,.016,.825,gilt,5);
  art.block([0,11.795,-.57],.595,.105,.095,brass);
  art.block([0,12.63,-.573],.854,.075,.068,gilt);
  const carving=art.mesh('grand_lyre_laurels_and_cords',.37,.36);
  root.add(carving);

  const weights=[-1,1].map(sign=>{
    if(high){
      const g=castGeometry('lace').rotateY(-Math.PI/2).scale(.88,.974,.88).translate(.016,-.457,0);
      const m=new MeshStandardMaterial({metalness:.41,roughness:.54});
      m.map=bindScan(m,'lace').value;
      const weight=new Mesh(g,m);
      weight.name='grand_tassel_'+(sign<0?'left':'right');
      weight.position.set(sign*4.995,3.46,-.815);root.add(weight);return weight;
    }
    const ball=new Bench(high);
    const profile=[0,-.081,-.162,-.299,-.358,-.455,-.78];
    ball.sweep(profile.map(y=>[0,y,0]),[.038,.112,.144,.094,.126,.108,.185],brass,high?14:9,[1,0,0],true);
    for(const y of [-.08,-.316,-.392])ball.cylinder([0,y,0],up,.133,.047,gilt,12);
    for(let i=0;i<(high?20:12);i++){
      const a=tau*i/(high?20:12);
      const p=(y:number,r:number):P=>[r*Math.cos(a),y,r*Math.sin(a)];
      ball.sweep([p(-.397,.111),p(-.6,.143),p(-.84-.038*Math.cos(i*4.3),.181)],
        [.019,.021,.014],i%3?gilt:bronze,4,[1,0,0],true);
    }
    const weight=ball.mesh('grand_tassel_'+(sign<0?'left':'right'),.24,.48);
    weight.position.set(sign*4.995,3.46,-.815);root.add(weight);
    return weight;
  });
  function set(open:number,time:number,burn:number){
    const lag=open*(1-open);
    for(let j=0;j<2;j++){
      weights[j].rotation.z=(j?1:-1)*lag*(.58+.27*Math.sin(time*4.82+j));
      weights[j].rotation.x=lag*.132*Math.cos(time*5.53);
    }
    root.visible=burn<.315;
  }
  return {root,set};
}
