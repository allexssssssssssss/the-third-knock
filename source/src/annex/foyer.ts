import {banquette} from './fan';
import {bust} from './studies';
import {type Kit,type Batch,pi,tau,sin,cos,stone,pale,shade,gold,honey,oak,walnut,green,carmine,noise,smooth,clamp} from './kit';
import {column,portal,passage,windowBay,chandelier} from './common';
import {station} from '../foyerCombustion/field';

function silk(k:Kit,c:Batch,x:number){
  const z=k.Z-.36,g=k.metal;
  // These two untextured batches share the room's metalwork/passementerie.
  // Mark only textile vertices in their spare UVs, including the tassels.
  const start=station(x,-1),end=station(x,1);
  const pelmet=(u:number)=>start+(end-start)*u;
  for(const s of [-1,1]){
    const arrival=s<0?start:end;
    c.grid(k.high?30:16,k.high?25:16,(u,v)=>{
      const tie=Math.exp(-((v-.36)**2)/.017);
      const y=.22+4.9*v;
      const inner=.66+.67*tie-.5*v+.21*sin(v*pi);
      const t=u*1.91+(1-u)*inner;
      const fold=cos(tau*(4*u+.16*sin(7*v+u*3)));
      const f=.137*fold*(1-.76*tie);
      c.vertex([x+s*t,y+.042*fold,z+f-.065*sin(4*v+u)],u<.085?0xff781e:carmine,2+.4*u,arrival,.81+.22*fold-.23*tie);
    });
    const cord=g.uv.length;
    g.cord(t=>[x+s*(1.31+.59*t),2.05-.17*sin(pi*t),z-.065-.162*sin(pi*t)],.036,honey,10);
    g.cord(t=>[x+s*(1.34-.20*sin(t*2)),2.02-.67*t,z-.107-.123*t],.028,gold,10);
    g.post(x+s*1.16,1.055,z-.228,.09,.35,gold,.034);
    g.egg(x+s*1.16,1.4,z-.23,.061,.081,.061,honey);
    for(let j=cord;j<g.uv.length;j+=2){g.uv[j]=3;g.uv[j+1]=arrival}
  }
  c.grid(k.high?38:22,k.high?12:7,(u,v)=>{
    const bow=sin(pi*u),p=sin(tau*(v*2+.18*bow));
    c.vertex([x+3.69*(u-.5),5.15-(.25+.75*bow)*(1-v),z-.19-.088*p],
      v<.19?0xf88420:carmine,4,pelmet(u),.82+.22*p);
  });
  const cord=g.uv.length;
  g.cord(t=>[x+3.69*(t-.5),4.90-.75*sin(pi*t),z-.25],.025,honey,28);
  for(let j=cord;j<g.uv.length;j+=2){
    g.uv[j]=5;g.uv[j+1]=pelmet(clamp(.5+(g.xyz[3*j/2]-x)/3.69))
  }
  g.box(x,5.2,z-.11,3.94,.16,.47,gold);
  for(let j=-1;j<=1;j++)g.egg(x+1.82*j,5.19,z-.36,.079,.127,.071,honey);
}

function ceiling(k:Kit){
  const {X,Z,H,architecture:a,detail:b,metal:g}=k;
  for(let i=-3;i<=3;i++){
    const x=i*5.2;
    if(i!==-1&&i!==0)a.box(x,H+.12,0,5.2,.24,2*Z,pale);
    const vulnerable=i===0||i===-1;
    const t=vulnerable?k.batch('plafond_'+i,'plaster','Gilded coffer, hypothetical separated ribs'):b;
    for(const s of [-1,1]){
      for(const [w,d,h,c] of [[4.92,4.89,.16,stone],[4.66,4.63,.063,gold],[4.39,4.36,.038,green]]){
        t.box(x+w*s/2,H-h/2,0,h,h,d+h,c);
        t.box(x,H-h/2,d*s/2,w-h,h,h,c);
      }
      for(const j of [-1,1]){
        const u=x+s*1.72,v=j*1.72;
        t.box(u,H-.035,v,.37,.069,.37,green,0,.785);
        t.post(u,H-.10,v,.116,.08,gold);
      }
    }
    for(const r of [1.87,1.77,.54])t.cord(u=>[x+r*cos(tau*u),H-.029,r*sin(tau*u)],r===1.77?.013:.034,gold,k.high?42:24);
    for(let j=0;j<(k.high?18:10);j++){
      const ang=tau*j/(k.high?18:10);
      t.box(x+.86*cos(ang),H-.027,.86*sin(ang),.47,.05,.085,0xcc9950,0,-ang);
    }
    if(vulnerable){
      const obj=k.pivot(t);
      k.steps.push(s=>{obj.visible=s.collapse<(i===0?.5:.28)});
    }
  }
  // Paired jagged cut lines delimit a genuine opening. Each slab shares
  // both edge samples with the remaining plaster and its neighbours.
  const edge=k.batch('lath_edges','chips','Fracture envelope around the missing ceiling');
  const cuts=Array.from({length:33},(_,i)=>{
    const x=-7.8+10.4*i/32;
    const w=1.37+.9*sin(pi*i/32);
    return {x,l:-w+.51*noise(12*i),r:w-.48*noise(37+i)};
  });
  for(let j=0;j<4;j++){
    const panel=k.batch('slab_'+j,'chips','Lasalle p. 274, conjectural break and fall');
    for(let i=8*j;i<8*j+8;i++){
      const {x,l,r}=cuts[i],{x:u,l:f,r:d}=cuts[i+1];
      edge.quad([x,H,-Z],[u,H,-Z],[u,H,f],[x,H,l],pale);
      edge.quad([x,H,r],[u,H,d],[u,H,Z],[x,H,Z],pale);
      panel.quad([x,H,l],[u,H,f],[u,H,d],[x,H,r],pale);
      panel.quad([x,H+.127,l],[u,H+.127,f],[u,H+.127,d],[x,H+.127,r],0x665141);
      for(const [v,w] of [[l,f],[r,d]]){
        edge.quad([x,H,v],[u,H,w],[u,H+.21,w],[x,H+.21,v],shade);
        panel.quad([x,H,v],[u,H,w],[u,H+.127,w],[x,H+.127,v],stone);
      }
      if(i%8===0||i%8===7){
        const [p,q,y]=i%8===0?[x,l,r]:[u,f,d];
        panel.quad([p,H,q],[p,H,y],[p,H+.127,y],[p,H+.127,q],shade);
      }
      b.box(x,H+.18,l+.13,.073,.15,.51+noise(i),walnut);
      b.box(x,H+.21,r-.09,.09,.17,.37+noise(44+i),walnut);
    }
    const obj=k.pivot(panel);
    obj.userData.restY=0;
    k.steps.push(s=>{
      // Four bays release in order. Their local pivots separate as the
      // panel tips. The end state bears flat on the gallery floor.
      const q=clamp((s.collapse-.28-.11*j)/.31),p=q*q;
      const direction=j%2?1:-1,tilt=direction*.32*sin(Math.PI*p);
      obj.scale.set(1-.088*p,1,1-.19*p);
      obj.rotation.x=tilt;
      obj.position.set(((-6.5+j*2.6)*.088-.12)*p,H*(1-p-cos(tilt)),.23*p*direction-H*sin(tilt));
    });
  }
  for(const x of [-7.8,-4.25,1.13,2.6])b.box(x,H+.35,0,.19,.28,2*Z,walnut);
  const wreck=k.batch('rubble','chips','Fallen plaster, splinters and gilded ribs');
  for(let i=0;i<(k.high?216:106);i++){
    const x=-7.1+9*noise(i),z=3.86*(noise(i*7)-.5),w=.07+noise(i*3)*.50;
    const h=.03+.25*noise(i*9);
    // Sample the same broken edge as its landed slab, then seat the
    // lowest vertex on that support or directly on the parquet.
    const u=((x+.235)/.912+7.8)*32/10.4;
    const q=Math.floor(u),t=u-q;
    const v=(z-.23*(Math.floor(q/8)%2?1:-1))/.81;
    const surface=v>cuts[q].l*(1-t)+cuts[q+1].l*t&&v<cuts[q].r*(1-t)+cuts[q+1].r*t?.127:0;
    const start=wreck.xyz.length;
    wreck.rod([x,surface,z],[x+.041,surface+h,z+.038],w*.42,
      [walnut,0xa2947d,0x493427,0x756351,0xbcb3a2][i%5],w*.04,4);
    let low=Infinity;
    for(let j=start+1;j<wreck.xyz.length;j+=3)low=Math.min(low,wreck.xyz[j]);
    for(let j=start+1;j<wreck.xyz.length;j+=3)wreck.xyz[j]+=surface-low;
  }
  for(let i=0;i<15;i++)wreck.box(-6.9+i*.597,.218,cos(i*6.7)*.68,1.14,.182,.106,i%3?oak:gold,0,i*2);
  wreck.cord(t=>[.08+.59*sin(tau*t),.163,.59*cos(tau*t)],.036,gold,24);
  const rubble=k.pivot(wreck);
  k.steps.push(s=>{rubble.visible=s.collapse>=.92});
  for(const x of [-10.4,10.4])chandelier(k,x,0,2.27,.68);
  const brass=k.batch('falling_lustre','gold'),glass=k.batch('falling_lights','lamp');
  chandelier(k,0,0,2.27,.68,[brass,glass]);
  for(const part of [brass,glass]){
    const o=k.pivot(part);
    k.steps.push(s=>{o.visible=s.collapse<.49;o.position.y=-3.27*smooth((s.collapse-.26)/.23)});
  }
  for(const s of [-1,1])for(let i=0;i<(k.high?158:82);i++){
    g.box(-X+.12+i*36.4/(k.high?158:82),H-.27,s*(Z-.135),.097,.11,.136,gold);
  }
}

export function foyer(k:Kit){
  const {X,Z,H,architecture:a,detail:b,metal:g}=k;
  const cloth=k.batch('amaranth_orange','velvet','Lasalle p. 241, 1821 colours, inferred cut and tiebacks');
  passage(k,-1);
  for(let i=-3;i<=3;i++){
    const x=i*5.2;
    windowBay(k,x,3.29,5.12,.47);silk(k,cloth,x);
    if(Math.abs(i)<=2)portal(k,x,-1,2.28,3.4);
    else a.box(x,H/2,-Z-.18,2.28,H,.36,pale);
    for(const s of [-1,1]){
      a.box(x+s*2.1225,H/2,Z+.18,.955,H,.36,pale);
      a.box(x+s*1.87,H/2,-Z-.18,1.46,H,.36,pale);
      const u=x+s*1.922;
      for(const [y,h] of [[.69,.91],[2.79,2.82]]){
        b.frame(u,y,-Z+.048,.94,h,.063,.096,stone);
        g.frame(u,y,-Z+.085,.79,h-.173,.019,.047,gold);
      }
      b.box(x+s*1.87,.088,-Z+.068,1.46,.176,.135,shade);
    }
    b.frame(x,4.65,-Z+.038,2.71,.89,.08,.076,stone);
    g.cord(t=>[x+1.06*(2*t-1),4.84-.4*sin(pi*t),-Z+.12],.035,gold);
    if(!k.high)g.egg(x,4.64,-Z+.136,.177,.23,.069,gold);
    // Ebonised panels above the two service cupboards at the dead ends.
    // No handles at person height or openings suggesting a false exit.
    if(k.high&&Math.abs(i)===3){
      for(const j of [-1,1]){
        const u=x+.552*j;
        b.box(u,1.99,-Z+.033,1.096,3.98,.079,0x243334);
        for(const [cy,h] of [[.62,.88],[2.51,2.55]]){
          b.frame(u,cy,-Z+.091,.872,h,.049,.034,walnut);
          g.frame(u,cy,-Z+.115,.814,h-.08,.014,.018,gold);
          g.frame(u,cy,-Z+.115,.914,h+.024,.012,.018,honey);
          b.box(u,cy,-Z+.085,.783,h-.115,.031,0x344344);
        }
        g.post(u-j*.404,1.075,-Z+.131,.018,.099,honey);
      }
      b.box(x,3.974,-Z+.091,2.31,.109,.23,walnut);
      g.box(x,3.945,-Z+.188,2.317,.024,.041,honey);
    }
  }
  for(let i=-3;i<=3;i++){
    const u=i*5.2+2.6;if(u>X-.5)continue;
    column(k,u,Z-.44,H-.24,.218);
    b.box(u,H/2,-Z+.11,.44,H,.225,pale);
    for(const s of [-1,1])g.box(u+s*.175,2.7,-Z+.245,.027,5.33,.055,gold);
    g.box(u,2.8,-Z+.37,.084,.033,.38,gold);
    g.post(u,2.76,-Z+.564,.118,.105,gold,.075);
    k.lit.egg(u,2.99,-Z+.564,.077,.117,.077,honey);
    if(k.high){
      g.cord(t=>[u,2.81-.24*sin(t*pi),-Z+.233+.331*t],.022,gold,13);
      g.egg(u,2.78,-Z+.258,.146,.218,.052,gold);
      g.post(u,2.777,-Z+.564,.14,.045,gold,.093);
      for(let a=0;a<5;a++){
        const t=tau*a/5;
        g.rod([u+.095*cos(t),2.804,-Z+.564+.095*sin(t)],[u+.115*cos(t),3.092,-Z+.564+.115*sin(t)],.006,honey,.004,4);
      }
      g.post(u,3.092,-Z+.564,.128,.06,gold,.044);
      g.post(u,3.145,-Z+.564,.033,.071,honey,.006);
    }
  }
  for(const s of [-1,1]){
    for(const z of [-2.07,2.07])column(k,s*(X-.45),z,H-.17,.205);
    for(let i=-1;i<=1;i++){
      const z=1.45*i;
      b.box(s*(X-.054),2.65,z,.11,4.94,1.34,stone);
      b.box(s*(X-.12),2.65,z,.036,4.81,1.21,green);
      for(const j of [-1,1])g.box(s*(X-.16),2.65,z+j*.50,.053,4.43,.023,gold);
    }
    bust(k,7.8*s);
  }
  banquette(k);
  ceiling(k);
  k.views=[
    {pos:[-17.09,1.60,-.08],look:[-4,2.41,.34],fov:57},
    {pos:[-9.74,1.70,.02],look:[-7.34,1.87,-2.04],fov:43},
    {pos:[-5.2,1.59,-2.64],look:[-3.91,3.36,2.31],fov:76}
  ];
}
