import {ShaderMaterial,type Vector4} from 'three';

// Local distances in mm keep the print registered on the handset. The room
// image uses the world-space reflection through the curved cover instead.
const vertexShader=`
  attribute float tint;
  varying float vFinish;
  varying vec3 vLocal,vEye,vNormal;
  void main(){
    vLocal=position*1000.;
    vFinish=tint;
    vec4 p=modelMatrix*vec4(position,1.);
    vEye=cameraPosition-p.xyz;
    vNormal=mat3(modelMatrix)*normal;
    gl_Position=projectionMatrix*viewMatrix*p;
  }
`;
const shared=`
  varying float vFinish;
  varying vec3 vLocal,vEye,vNormal;
  float bell(float x,float s){float t=x/s;return exp(-t*t);}
  float sdBox(vec2 p,vec2 b,float radius){
    vec2 d=abs(p)-b+radius;
    return min(max(d.x,d.y),0.)+length(max(d,0.))-radius;
  }
  float ink(float signedDistance){
    float w=max(.13,.56*fwidth(signedDistance));
    return 1.-smoothstep(-w,w,signedDistance);
  }
  float line(float d,float halfWidth){return ink(abs(d)-halfWidth);}
  vec3 ray(){return reflect(-normalize(vEye),normalize(vNormal));}
`;

export function frameFinish(){
  return new ShaderMaterial({
    name:'last_ticket_graphite',vertexShader,fragmentShader:shared+`
    void main(){
      vec3 r=ray();
      float rim=bell(r.x+.37*r.z-.48,.26)+.55*bell(r.z-.58,.17);
      vec3 sheen=vec3(.039,.042,.053)+vec3(.093,.066,.037)*(.4+.6*r.y);
      sheen+=vec3(.29,.187,.092)*rim+vec3(.091,.11,.14)*bell(r.x+.48,.24);
      gl_FragColor=vec4(sheen*vFinish,1.);
    }
    `
  });
}

// A single ticket with an engraved proscenium. All folds, sight lines,
// punched shoulders and the carpenter's incisions are analytic contours.
const print=`
  vec3 admission(vec2 p){
    float x=abs(p.x),y=p.y;
    float cutout=length(vec2(x-27.,y+26.))-4.6;
    float edge=max(sdBox(p,vec2(27.,54.),3.8),-cutout);
    vec3 paper=vec3(.46,.312,.159)*(1.-.00145*(54.-y));
    vec3 wine=vec3(.091,.0048,.012),umber=vec3(.058,.012,.008);
    vec3 gold=vec3(.419,.199,.043)*(.9+.16*cos(.16*y+.12*p.x));
    vec3 color=paper;
    color=mix(color,umber,line(edge+1.84,.33));
    color=mix(color,gold,line(edge+2.55,.28));

    // The lower stub has three tapered cuts. Their bevel catches the light
    // on only one side, echoing the notch on the rail.
    float yy=y+39.4,xx=p.x-.19*yy;
    float cut=xx-clamp(floor(xx/6.6+.5),-1.,1.)*6.6;
    float wedge=max(abs(cut)-1.44+.024*abs(yy),abs(yy+.52*cut)-7.4+1.47*abs(cut));
    color=mix(color,wine,ink(wedge));
    color=mix(color,gold,ink(wedge)*smoothstep(.24,1.31,cut)*.86);
    color=mix(color,umber,line(abs(xx)-15.75,3.8)*line(yy,.32));
    color=mix(color,umber,line(y+26.,.26)*ink(x-20.));

    float panel=sdBox(p-vec2(0.,13.45),vec2(23.6,36.98),1.2);
    vec3 field=wine*(.86+.25*cos(.24*x+.04*y));
    float arch=length(vec2(x,max(y-20.,0.)));
    float band=abs(arch-19.43)-1.6;
    // The arched upper rim has alternating gilded and shaded mouldings.
    field=mix(field,gold,line(arch-21.87,.31));
    field=mix(field,gold,ink(band));
    field=mix(field,umber,line(arch-19.7,.42));
    field=mix(field,paper,line(arch-18.1,.42));
    float rib=abs(y-20.);
    field=mix(field,paper,ink(max(abs(x-19.55)-3.,rib-1.42)));
    field=mix(field,gold,ink(max(abs(x-19.55)-2.38,abs(y-17.3)-.73)));
    field=mix(field,paper,ink(max(x-2.9+.29*(y-40.),abs(y-41.)-3.44)));
    float inArch=ink(arch-17.39);
    float drape=x-13.25+.0064*(y-3.)*(y-3.);
    vec3 hall=vec3(.026,.0055,.009)+vec3(.093,.029,.006)*bell(y-1.,12.)*bell(x,10.);
    vec3 velvet=vec3(.169,.006,.012)*(.72+.38*sin(2.07*drape));
    hall=mix(hall,velvet,ink(-drape));
    hall=mix(hall,gold,line(drape,.48));
    hall=mix(hall,gold,ink(max(abs(x-15.)-2.,abs(y-2.2)-1.07)));
    // A pendant with two arms under the vault, above a dark stage.
    float cord=max(x-.33,24.5-y);
    float branch=max(abs(y-17.6-.081*x*x)-.48,x-7.);
    float lamp=length(vec2(x-6.92,y-22.76))-1.34;
    float crystal=abs(x)*.94+abs(y-18.2)*.52-2.36;
    hall=mix(hall,gold,ink(min(min(cord,branch),min(crystal,x+abs(y-22.)*.28-1.32))));
    hall=mix(hall,paper,ink(min(lamp,length(vec2(x,y-13.2))-.94)));
    field=mix(field,hall,inArch);
    float stage=y+11.9+.007*x*x;
    field=mix(field,gold,ink(stage));
    field=mix(field,wine,ink(stage+1.7));
    field=mix(field,paper,line(stage+4.0,.48)*ink(x-19.5));
    field=mix(field,gold,line(stage+7.,.37)*ink(x-22.));
    color=mix(color,field,ink(panel));
    return color*ink(edge);
  }
`;

// A stylised environment, not a scene capture. The balcony rails follow
// elevation, the boxes and lamps azimuth. A faint slower glint trails the
// primary reflection. No history texture or frame-to-frame state.
const theatre=`
  uniform float afterglow;
  vec3 gallery(vec3 r){
    float h=asin(clamp(r.y,-1.,1.)),a=atan(r.x,r.z);
    float tier=fract((h-.045)/.193+.5)-.5;
    float bay=fract(a*6.3661977+.315)-.5;
    float brass=bell(tier,.041)+.49*bell(tier+.104,.034);
    float hearth=bell(tier,.197);
    float shadow=bell(tier-.26,.19);
    float lamp=bell(bay,.097)*bell(tier-.145,.073);
    float spill=bell(bay,.196)*bell(tier-.16,.148);
    float aperture=.55+.45*cos(9.*a-1.32*h);
    vec3 room=vec3(.016,.022,.031)+vec3(.004,.006,.013)*(.5+.5*r.y);
    room*=1.-.38*shadow;
    float corner=smoothstep(-.55,-.075,h)*(1.-smoothstep(1.09,1.35,h));
    float trace=sin((h+afterglow-.045)*16.27768);
    vec3 b=vec3(.136,.068,.024)*(brass+.25*hearth)*(.39+.61*aperture);
    b+=vec3(.181,.089,.03)*(lamp+.26*spill);
    b+=vec3(.068,.031,.011)*bell(bay,.047)*(.16+.51*shadow);
    b+=vec3(.025,.019,.016)*bell(trace,.42)*(.55+.45*aperture);
    return room+corner*b;
  }
`;

export function glassFinish(pads:Vector4[]){
  return new ShaderMaterial({
    name:'last_ticket_glass',vertexShader,
    uniforms:{power:{value:0},afterglow:{value:0},pads:{value:pads}},
    fragmentShader:shared+print+theatre+`
      uniform float power;
      uniform vec4 pads[5];
      void main(){
        vec2 p=vLocal.xy;
        vec3 r=ray();
        float contour=sdBox(p,vec2(35.68,73.68),7.43);
        float bevel=smoothstep(-2.2,-.33,contour);
        vec3 reflection=gallery(r);
        vec3 rim=vec3(.081,.091,.115)+vec3(.33,.178,.072)*bell(r.y-.57,.28);
        reflection=mix(reflection,rim,.57*bevel);
        reflection*=1.-.88*line(contour+.23,.42);
        vec2 speaker=p-vec2(0.,69.43);
        float slit=sdBox(speaker,vec2(6.7,.81),.8);
        reflection=mix(reflection,vec3(.06,.046,.039),line(slit,.33));
        reflection=mix(reflection,vec3(.002,.003,.005),ink(slit));
        float shade=0.;
        for(int i=0;i<5;i++){
          vec2 offset=(p-pads[i].xy)/pads[i].zw;
          shade=max(shade,exp(-dot(offset,offset)));
        }
        vec3 screen=reflection*(1.-.81*shade)*(1.-.51*power*ink(contour+5.));
        if(power>0.)screen+=power*admission(p)*(1.-.49*shade);
        gl_FragColor=vec4(screen,1.);
      }
    `
  });
}
