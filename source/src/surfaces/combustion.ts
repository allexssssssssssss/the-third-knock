// The flame sheet lives at the boundary between the hot fuel and air.
// Use rest-space sources and pulled-up eddies instead of screen noise.
// Keep the volume/ray density at its original budget on both tiers.
export const combustionFront=`
#if defined(MAIN_STAGE) || defined(BOX_FRONT)
  #ifdef MAIN_STAGE
   // Break the broad heat envelope into leaning scenery and the much
   // narrower curls which rise along both vertical wings. The back of the
   // stage is deliberately darker where it can be seen between jets.
   float reachC=smoothstep(.07,.33,h);
   float cellX=w.x+(.41+.86*reachC)*(v-.49)+.31*(f-.5)+.11*sin(w.y*1.15-sec*1.93+bay*5.);
   float cellZ=w.z+.35*(f-.5);
   float lobes=.5+.5*sin(cellX*3.59+2.8*bay+1.51*f+.77*cellZ);
   float gaps=.5+.5*sin(cellX*1.68+1.18*cellZ-2.8*bay);
   float fuel=.35+.37*lobes+.28*gaps;
   float cold=.32+(.46*lobes+.27*gaps);
   float wedge=mix(.60,1.21,clamp(fuel,0.,1.));
   energy*=mix(.95,cold,reachC)*(.87+.21*f);
   float tail=smoothstep(.05,.24,h)*source;
   energy+=tail*(.45*(wedge-.78)+.32*(f-.5));
   float plume=max(0.,.54*lobes+.39*bay+.41*v+.62*f-.87-h*.66);
   energy+=.51*plume*source*(.62+.38*reachC);
  #endif
  #ifdef BOX_FRONT
   // Keep hotter filaments on the ledge itself, separated by dark gaps.
   float pleatC=.5+.5*sin(6.1*w.z+6.3*v+1.96*sec+3.4*tier);
   energy*=.82+.32*pleatC+.09*(f-.5);
  #endif
  float eFine=.5;
  #if FIRE_STEPS > 10
    if(energy>.025){
     vec3 stream=p*vec3(5.44,2.77,4.66)+vec3(4.*f+2.7*v,.96*sec,3.*bay+v);
     eFine=n3(stream);
     energy+=.32*(eFine-.5)*smoothstep(.023,.31,energy);
    }
  #else
   eFine=.48*v+.52*f;
  #endif
#endif
`;
export const incandescent=`
    #if defined(MAIN_STAGE) || defined(BOX_FRONT)
      float pinch=smoothstep(.032,.415,energy);
      float sheetC=.52*v+.33*f+.15*eFine;
      float contactC=abs(sheetC+.24*(energy-.46)-.603);
      float reaction=(1.-smoothstep(.015,.123,contactC))*pinch;
      float filament=(1.-smoothstep(.004,.032,abs(contactC-.051)))*pinch;
      float alight=clamp( .61*energy+.326*reaction+.147*filament+.14*(f-.45)+.043*(eFine-.51),0.,1.43);
      float opacityC=1.-exp(-max(0.,energy-.182)*dt*(.69+1.19*reaction+.43*filament));
      float flameC=opacityC*intensity;
      float chimney=smoothstep(.10,.46,h)*(1.-smoothstep(.67,.98,h));
      float shadowC=smoothstep(.21,.67,v+.38*bay-.49*f)*chimney*boundaries;
      #ifdef BOX_FRONT
        shadowC*=activeFuel*mantle*cling;
        flameC*=.74;
      #else
        shadowC*=source;
      #endif
      float smokeFront=min(.25,shadowC*dt*.39*intensity);
      a=clamp(flameC+smokeFront*(1.-flameC),0.,.998);
      vec3 redHot=mix(vec3(.316,.013,.001),vec3(1.42,.163,.008),smoothstep(.162,.474,alight));
      redHot=mix(redHot,vec3(4.5,1.02,.071),smoothstep(.474,.751,alight));
      redHot=mix(redHot,vec3(9.45,4.72,.85),smoothstep(.752,1.034,alight));
      redHot=mix(redHot,vec3(15.2,10.3,4.57),smoothstep(1.04,1.39,alight));
      vec3 ashC=vec3(.036,.021,.016)+vec3(.178,.044,.014)*pinch;
      colour=mix(ashC,redHot,clamp(flameC/max(a,.0001),0.,1.));
    #endif

`;
