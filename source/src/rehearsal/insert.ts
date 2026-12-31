type Triple=[number,number,number];
type Insert={pos:Triple;look:Triple;fov:number;roll:0;mask:0};

// The Lens used by the theatre widens its vertical field on narrow screens.
// Stay on the fly-floor side of the eyeline even when looking over her shoulder.
export function rehearsalInsert(seconds:number,stable:boolean,aspect:number):Insert|null{
  if(!Number.isFinite(seconds)||seconds<1.52||seconds>=4.01||!Number.isFinite(aspect)||aspect<=0)return null;
  const t=stable?0:(seconds-1.52)/2.49;
  const drift=t*t*(3-2*t);
  const narrow=Math.max(0,Math.min(1,(1.52-aspect)/1.06));
  return {
    pos:[.68+.05*narrow+.042*drift,1.65-.43*narrow,-6.82-.55*narrow+.048*drift],
    look:[2.132+.068*narrow+.014*drift,1.548+.072*narrow-.017*drift,-5.186+.148*narrow],
    fov:30+20*narrow,roll:0,mask:0
  };
}
