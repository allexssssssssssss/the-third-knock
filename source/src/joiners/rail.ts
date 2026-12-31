import {type Kit,type Point,joint,tint,cos,sin,pi,ease} from './kit';

// A flat planing bed with a rounded lip, scotia and lower bead.
// Offsets are measured from the finished face, in metres.
export function rail(k:Kit,top:number,z:number){
  const b=k.batch('stock','rail');
  const half=[[0,0],[.057,0]];
  const n=k.high?12:6;
  for(let j=1;j<=n;j++){
    const a=j*pi/(2*n);
    half.push([.057+.031*sin(a),.031*(cos(a)-1)]);
  }
  half.push([.086,-.034],[.074,-.039],[.07,-.042],[.068,-.045],[.068,-.049],
    [.07,-.053],[.078,-.06],[.079,-.064],[.077,-.066],[.072,-.067],[.072,-.071],
    [.065,-.081],[.061,-.0845],[0,-.0845]);
  const loop=half.concat(half.slice(1,-1).reverse().map(([d,y])=>[-d,y]));
  const p=(x:number,i:number):Point=>[x,top+loop[i][1],z+loop[i][0]];
  const wood=0xe1ac68;
  for(let i=0;i<loop.length;i++){
    const j=(i+1)%loop.length;
    const colour=tint(wood,loop[i][1]<-.034?.79:1);
    b.quad(p(-1.38,i),p(-1.38,j),p(1.38,j),p(1.38,i),colour);
  }
  for(const x of [-1.38,1.38]){
    const c=b.vertex([x,top-.041,z],wood);
    for(let i=0;i<loop.length;i++)b.vertex(p(x,i),wood);
    for(let i=0;i<loop.length;i++){
      const l=c+i+1,r=c+1+(i+1)%loop.length;
      b.idx.push(c,x>0?l:r,x>0?r:l);
    }
  }
  const work=b.mount(k.root);
  joint(work,'surface',0,top,z);
  const cut=work.material.userData.cut;
  return (t:number,x:number,a:number,b:number,length:number)=>{
    const pass=a<1?0:a<3?1:2;
    cut.set(t>=b?-.914+length:x+.004,pass,1-ease(t,6.73,7.98));
  };
}
