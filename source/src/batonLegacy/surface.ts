// Both patches run before the performer's normal reconstruction. All distances
// in the relief below are millimetres. Light and fog still come from the stage.
export const stitch = /* glsl */ `
 {
   // Yarn directions are the cut panel's own circumference and arm length.
   // The tucked return continues underneath the front edge of the linen.
   float legacyAz=actorUV.x*6.283185307-vTailor.z;
   float x=37.*atan(sin(legacyAz),cos(legacyAz));
   float d=vTailor.w;
   float facing=smoothstep(.70,.94,vTailor.y);
   vec4 fibres=texture2D(cloth,actorUV*vec2(4.,14.));
   float roll=d-31.+.44*sin(x*.21)+.52*(fibres.g-.5);
   float threadAA=clamp(.53*fwidth(x),.22,1.58);
   float hem=(1.-smoothstep(.0,7.,abs(roll)))*facing;
   float press=exp(-abs(roll-3.)*.52)*facing;
   // Small overcast repair on the father's turned edge, clear of the stud.
   // Unequal stitch length, shallow valleys and a raised return under tension.
   float k=(x-19.8-.26*roll+.29*sin(x*.68)+.17*roll*sin(.66*x))*.357;
   float loop=floor(k+.5);
   float local=(k-loop)*2.8;
   float stop=6.9+1.6*sin(4.14*loop)+1.5*sin(2.21*loop);
   float on=facing*smoothstep(16.,21.,x)*(1.-smoothstep(41.,46.,x));
   float extent=on*smoothstep(-3.,-.3,roll)*(1.-smoothstep(stop-.8,stop+1.,roll));
   float resolved=1.-smoothstep(.48,1.1,fwidth(k));
   float twist=(1.-smoothstep(.09,.54+threadAA,abs(local)))*extent*resolved;
   float shadows=(1.-smoothstep(.32,.85+threadAA,abs(local-.40)))*extent;
   float nip=(1.-smoothstep(.28,1.18+threadAA,length(vec2(local,roll-stop+.53))))*on*resolved;
   float welt=(1.-smoothstep(.11,.88+threadAA,abs(roll-.37)))*on;
   float repair=clamp(twist+.86*welt,0.,1.);
   float wear=hem*(.77+.39*fibres.r)+.44*press;
   diffuseColor.rgb*=max(vec3(.18),1.-vec3(.16,.23,.29)*wear-.34*shadows-.40*nip);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.37,.198,.104)*(.74+.54*fibres.a),repair*.87);
   diffuseColor.rgb+=vec3(.080,.064,.038)*repair*(1.-smoothstep(-.4,.28,local));
   roughnessFactor=clamp(roughnessFactor+.038*wear-.092*repair,.56,1.);
   actorHeight+=.00039*repair-.00020*nip-.00015*shadows+.000118*wear*(fibres.a-.5);
 }
`;

export const pressureFields = /* glsl */ `
 varying vec3 vLegacyStaff;
 uniform float legacyLoad;

 float legacyStroke(float d, float width){
   float px=clamp(fwidth(d)*.56,.23,1.64);
   return 1.-smoothstep(max(.0,width-.42*px),width+px,abs(d));
 }
 float legacyBand(float x,float a,float b,float feather){
   return smoothstep(a-feather,a,x)*(1.-smoothstep(b,b+feather,x));
 }
 // Measured velvet radii from performerGeometry, including its bead at 402.
 float legacyRadius(float h){
   float r=mix(15.9,17.9,smoothstep(213.,220.,h));
   r+=.4*smoothstep(220.,254.,h)-.2*smoothstep(254.,313.,h);
   r+=.1*smoothstep(313.,362.,h)-.3*smoothstep(362.,398.,h);
   r-=1.7*smoothstep(398.,405.,h);
   r=max(r,19.-3.*smoothstep(.71,2.1,abs(h-402.)));
   return max(r,18.8-3.*smoothstep(.8,2.3,abs(h-215.)));
 }
`;

export const pressure = /* glsl */ `
 float legacyOcclusion=0.;
 {
   vec3 p=vActor*1000.;
   float x=p.x,y=p.y;
   float palmar=1.-smoothstep(-15.,-4.,p.z);
   float years=family.y;
   // actorRest is shared across the wrist and finger joins. This is where
   // creases and hard pads live, even as the arm and hand counter-rotate.
   vec2 worn=(vActor.xy+vActor.z*vec2(.32,.77))*14.7;
   vec4 grain=texture2D(cloth,worn), fibre=texture2D(cloth,worn*3.9);
   float drift=.72*(grain.g-.5)+.39*(fibre.g-.5);
   float young=1.-years;
   float thenar=length((p.xy-vec2(-31.+1.9*young,19.+3.3*young))*vec2(.91,.78))-
               (24.9-2.8*young)+drift+.36*years*sin(.47*y+.19*x);
   float inner=legacyBand(x,-24.,0.,8.)*legacyBand(y,6.,50.,8.);
   float sweep=legacyStroke(thenar,.43)*inner;
   float branch=legacyStroke(thenar+2.35-.032*y,.21)*inner*legacyBand(y,10.,35.,7.);
   float diagonal=y-47.+.23*x-2.4*sin(.096*x)+drift;
   float upper=legacyStroke(diagonal,.44)*legacyBand(x,-25.,17.,10.);
   float distal=y-62.-.18*x+1.74*sin(.12*x+.8)+drift;
   float head=legacyStroke(distal,.41)*legacyBand(x,-8.,29.,9.);
   float fine=legacyStroke(diagonal+3.1+.19*x,.17)*legacyBand(x,-8.,19.,8.)+
              legacyStroke(y-10.-.17*x+1.8*sin(x*.10)+drift,.2)*legacyBand(x,0.,19.,7.);
   // On the father's hand a short secondary fold parts from the crease
   // over the pad. It stops before the wrist articulation.
   float spur=thenar+1.3+.38*(y-29.)-.42*sin(.42*y);
   float fork=legacyStroke(spur,.32)*inner*legacyBand(y,30.,41.,6.);
   float catchLight=legacyStroke(spur-.82,.39)*inner*legacyBand(y,30.,41.,6.);
   float strain=clamp(sweep+.78*upper+.78*head+.49*branch+.42*fine+.65*years*fork,0.,1.)*palmar;
   float rise=legacyStroke(thenar+.99,.46)*inner*palmar;
   float dry=(.32+.68*years)*(.91+.15*legacyLoad)*(.58+.54*grain.g);
   // Dry weight-bearing pads under the fingers and on the thumb eminence.
   float padX=mod(x+19.,19.8)-9.9;
   float across=length(vec2(padX*.85,y-72.+.082*x));
   float pad=1.-smoothstep(3.,10.,across+2.*drift);
   pad+=.65*(1.-smoothstep(4.,15.,length((p.xy-vec2(-20.,25.))*vec2(1.,.75))+2.*drift));
   pad*=palmar*legacyBand(x,-32.,29.,5.)*dry;
   float rib=sin(thenar*2.7+.3*y+fibre.g);
   float grainOK=1.-smoothstep(.68,1.65,fwidth(thenar));
   float valley=strain*dry;
   diffuseColor.rgb*=1.-valley*vec3(.41,.54,.56);
   diffuseColor.rgb*=1.+dry*(rise+.59*years*catchLight*palmar)*vec3(.17,.18,.16)+pad*vec3(.17,.22,.11);
   roughnessFactor=clamp(roughnessFactor+.11*pad+.044*valley,.43,.95);
   actorHeight+=-.00032*valley+.00011*rise*dry+.000046*pad*rib*grainOK;

   // Evaluate the other side of the existing heirloom contact field. The
   // cylinder is in the staff's current frame, never in the wrist rest pose.
   // Only the facing skin near the real grip can lose incident light.
   float height=vLegacyStaff.y;
   float gap=max(0.,length(vLegacyStaff.xz)-legacyRadius(height));
   float nearGrip=legacyBand(height,206.,421.,28.);
   float block=1.-smoothstep(.2,12.6,gap);
   float press=legacyLoad*(1.-smoothstep(.16,3.8,gap))*nearGrip;
   legacyOcclusion=nearGrip*(.48*block+.17*(1.-smoothstep(1.,23.,gap)));
   diffuseColor.rgb*=1.+press*vec3(.096,.19,.16);
   roughnessFactor-=.062*press;
 }
`;
