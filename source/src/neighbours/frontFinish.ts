// Weather and light are shared with street/surface. There is no new
// source of heat. The warm patch on the glass comes from the theatre.
export const oppositeFinish=/* glsl */`
  bool endHouse=abs(p.x-59.5)<.55&&p.z>4.97&&p.z<22.4;
  bool across=p.z>22.39&&p.z<22.58&&abs(p.x)<43.;
  if(((across||endHouse)&&(kind==1.||kind==5.))||kind>=10.){
   float u=endHouse?p.z:p.x;
   float scale=endHouse?3.4:2.74;
   vec2 joint=vec2(u,p.y)*vec2(.898,2.17);
   joint.x+=.5*mod(floor(joint.y),2.);
   float horizontal=strip(fract(joint.y+.5)-.5,.031,footprint.y*2.17);
   float vertical=strip(fract(joint.x+.5)-.5,.012,footprint.x*.898);
   float course=max(horizontal,.68*vertical);
   vec3 base=diffuseColor.rgb;
   float dirtLine=(1.-smoothstep(.07,.85,p.y-.12+.29*(dust-.5)));
   if(kind==1.){
    float bay=endHouse?14.:17.2*floor(u/17.2+.5);
    float delta=abs(mod(u-bay+(endHouse?1.7:0.),scale)-scale*.5);
    float run=mod(p.y-(endHouse?2.1:2.),endHouse?3.:3.01);
    // Stone darkens under a sill. The wear follows each actual bay.
    float runoff=(1.-smoothstep(.51,.72,delta))*(1.-smoothstep(.1,.78,2.01-run))*step(run,2.04);
    float wash=fleck(vec2(u*6.2,p.y*.53));
    float cap=(1.-smoothstep(.02,.38,3.5-p.y))*step(p.y,3.5);
    base*=1.09-.105*course-.33*cap-.32*runoff*(.52+.62*wash);
    base*=1.-.23*smoothstep(7.991,8.6,abs(u-bay));
   }else if(kind==10.){
    base*=.79+.34*dust-.33*course;
   }else if(kind==11.){
    // Recessed raised panels. The end grain and opposing bevels
    // remain readable below two pixels without a bright outline.
    vec2 side=min(hand,1.-hand);
    float rail=abs(hand.y-.41);
    float stile=max(strip(side.x,.132,px.x),max(strip(side.y,.062,px.y),strip(rail,.039,px.y)));
    float rim=max(strip(side.x-.156,.025,px.x),max(strip(side.y-.076,.015,px.y),strip(rail-.057,.018,px.y)));
    float bevel=(hand.y<.11||(hand.y>.41&&hand.y<.50)||hand.x<.18)?.34:1.69;
    float grain=fleck(vec2(u*34.,p.y*.94));
    base*=mix(mix(.79,bevel,rim),1.2,stile)*(.84+.26*grain);
   }else if(kind==13.){
    float bead=strip(hand.y-.21,.037,px.y)+strip(hand.y-.87,.041,px.y);
    base=mix(base*.78,vec3(.31,.209,.096),bead*.72);
   }else if(kind==15.){
    base*=mix(.37,.92,smoothstep(.025,.67,1.-hand.y))*(.68+.48*dust-.24*vertical);
   }else{
    vec3 sight=normalize(vViewPosition)*mat3(viewMatrix);
    // Cast the view ray back to the theatre's arcade plane. Broad
    // colour only, softened by the waviness of the old panes. Each
    // lamp and each fire response uses this pose's own uniforms.
    vec2 opposite=p.xy-sight.xy*((p.z-.15)/max(.25,-sight.z));
    opposite.x+=.38*(dust-.5)+.22*step(.5,hand.x);
    float extent=endHouse?0.:1.-smoothstep(22.1,26.2,abs(opposite.x));
    float below=extent*(1.-smoothstep(13.73,15.95,opposite.y));
    float col=abs(mod(opposite.x+2.6,5.2)-2.6);
    float gallery=smoothstep(6.1,6.65,opposite.y);
    float reveal=1.-smoothstep(1.12,1.77,col);
    reveal*=1.-smoothstep(11.05,12.72,opposite.y);
    float bayLight=below*reveal*(1.-loss.w*gallery);
    float h=hand.y;
    float edge=min(hand.x,1.-hand.x);
    float rim=max(strip(edge,.065,px.x),strip(abs(h-.5)-.48,.029,px.y));
    float reflection=clamp(.32-.44*sight.y+.16*h+.71*(unit-.46),.1,1.);
    float filterLight=1.;
    float frame;
    if(kind==5.){
     frame=max(rim,max(strip(hand.x-.5,.035,px.x),max(strip(h-.65,.024,px.y),strip(h-.322,.016,px.y))));
     base=mix(base*(.73+.49*unit),vec3(.255,.235,.191),frame*.67);
    }else if(kind==12.||kind==16.){
     frame=max(rim,max(strip(hand.x-.5,.014,px.x),strip(h-.747,.017,px.y)));
     if(kind==16.)frame=rim;
     float depth=.36+.64*smoothstep(.015,.21,min(edge,1.-h));
     vec3 glass=mix(vec3(.021,.026,.023),vec3(.067,.086,.098),reflection*h);
     // A few half-drawn curtains, in a plane just behind the glazing.
     float x=hand.x+clamp(sight.x,-.9,.9)*.084;
     float folds=.65+.27*cos(x*56.+h*.66)+.08*sin(x*91.);
     float height=unit>.52?.47:.18;
     float lace=1.-smoothstep(height-.021,height+.021,h);
     float cord=unit>.7?.52+.3*abs(h-.42):.22+.32*abs(h-.32);
     float fabric=1.-smoothstep(cord-.025,cord+.025,unit>.7?x:1.-x);
     float shade=kind==16.?0.:max(lace*.7,fabric);
     filterLight=mix(1.,folds*.76,shade);
     glass=mix(glass,vec3(.295,.204,.138)*folds,shade*.87);
     base=mix(glass*depth,vec3(.071,.048,.036),frame);
    }else{
     vec2 p2=vec2((hand.x-.5)*2.,h);
     float radius=length(p2);
     float bars=abs(sin(atan(h+.001,p2.x)*7.))*radius;
     frame=max(strip(radius-.89,.035,px.y),strip(bars,.139,px.y*4.));
     frame=max(frame,1.-smoothstep(.18,.245,radius));
     base=mix(vec3(.08,.092,.097),vec3(.032,.025,.018),frame);
     frame=max(frame,step(1.,radius));
    }
    float lit=step(.767,unit)*(.12+.88*lamps)*(1.-day)*(1.-.56*attack)*(.42+.56*fract(unit*12.6));
    float flare=(ember.w*.109+ember.y*.039)*extent;
    vec3 glow=vec3(1.,.473,.172)*lit*(.078+.35*h)*filterLight;
    glow+=vec3(1.,.248,.043)*flare*(.44+.55*dust);
    vec3 sky=vec3(.068,.097,.132);
    vec3 stone=vec3(.066,.054,.045)*(.97-.76*reveal);
    glow+=mix(sky,stone,below)*day*reflection*(.38+.62*h);
    glow+=vec3(.082,.037,.009)*lamps*bayLight;
    totalEmissiveRadiance+=glow*(1.-frame);
    roughnessFactor=.36;
   }
   diffuseColor.rgb=base*(1.-dirtLine*(.31+.21*weather+.13*dirt.w));
  }
`
