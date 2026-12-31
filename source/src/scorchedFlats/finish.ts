// The non-indexed store batches begin with five quads (30 vertices).
// The backs also contain rolls, their lashings, and the coil: never address
// the mask on those triangles. The basis is measured on the painted face.
export const vertexHeader = `
uniform vec4 uSpareU[5];
uniform vec4 uSpareV[5];
varying vec4 vSpareLinen;
`;
export const vertexPatch = `
  vSpareLinen = vec4(position.xz, -1.0, position.y);
  if (gl_VertexID < 30) {
    int panel = gl_VertexID / 6;
    vec4 u = uSpareU[panel], v = uSpareV[panel];
    vec4 p = vec4(position, 1.0);
    vSpareLinen = vec4(dot(u,p), dot(v,p), float(panel), length(u.xyz)/length(v.xyz));
  }
`;

export const fragmentHeader = `
uniform vec2 uSpareBurn;
uniform sampler2D uSpareCloth;
varying vec4 vSpareLinen;
`;

export const fragmentPatch = `
  if (uSpareBurn.x > 0.0 && vSpareLinen.z > -0.5) {
    vec2 weave = vSpareLinen.xy * vec2(1.0, vSpareLinen.w);
    vec2 shift = vSpareLinen.z * vec2(.37, .19);
    vec3 fold = texture2D(uSpareCloth, weave * .74 + shift).gba - .5;
    vec3 thread = texture2D(uSpareCloth, weave * 3.42 - shift).gba - .5;
    vec2 torn = (.248 * fold.xy + .074 * thread.xy) / vec2(1.0, vSpareLinen.w);
    vec2 chart = clamp(vSpareLinen.xy + torn, 0.0, 1.0) * vec2(12.,16.);
    vec2 atlas = (chart + vec2(.5, .5 + 24.0*vSpareLinen.z)) * (1.0/128.0);
    float arrival = texture2D(uSpareCloth, atlas).r * 1.6;
    float margin = arrival + .095*fold.y + .113*thread.x + .086*thread.z - uSpareBurn.x;
    if (margin < 0.0) discard;

    // First the ground shows through the paint. The shrinking ground then
    // blackens, leaving short, dry strands interrupting the darker hem.
    float extent = smoothstep(0.0, .32, uSpareBurn.x);
    float smoke = extent * (1.0-smoothstep(.08, .5, margin + .12*fold.x));
    float peel = extent * (1.0-smoothstep(.13, .32, margin + .17*thread.x));
    float carbon = extent * (1.0-smoothstep(.056, .182, margin + .09*fold.z));
    float hem = extent * (1.0-smoothstep(.004, .064, margin));
    float dry = smoothstep(-.04, .30, thread.z + .48*fold.x);
    vec3 linen = diffuse * vec3(.32,.23,.145) * (.79 + .6*thread.z);
    vec3 cinder = diffuse * vec3(.016,.012,.009) * (.9 + thread.y);
    vec3 ground = mix(diffuseColor.rgb, linen, peel * (.22 + .59*dry));
    ground *= mix(vec3(1.), vec3(.57,.4,.29), smoke);
    diffuseColor.rgb = mix(ground, cinder, carbon) + diffuse * hem * dry * vec3(.21,.18,.145);
    roughnessFactor = mix(roughnessFactor, .99, carbon);
    metalnessFactor *= 1.0 - smoke;

    // No glow in the hole, on intact paint or on a cold remnant.
    float flecks = smoothstep(-.06,.22, fold.y + thread.y + .2*thread.z);
    float live = uSpareBurn.y * hem * flecks * flecks * (1.0 - .66*dry);
    totalEmissiveRadiance += vec3(2.85,.405,.037) * live;
  } else if (uSpareBurn.x > 0.0 && vSpareLinen.z < -0.5) {
    // Compressed rolls and bindings. The outer winding chars while the
    // core stays solid. Sample fibre noise only, never the flats' holes.
    vec3 local = vSpareLinen.xwy;
    vec2 weave = local.xz + local.y*vec2(.45,.986);
    vec3 fuzz = texture2D(uSpareCloth,weave*1.52).gba - .5;
    float depth = uSpareBurn.x - .36 + .20*(local.y-.21) - .07*local.z;
    float edge = depth + .35*fuzz.x + .26*fuzz.y + .15*fuzz.z;
    float charred = smoothstep(.0,.48,edge)*smoothstep(.0,.33,uSpareBurn.x);
    float ash = smoothstep(.67,.89,edge) * (.44+fuzz.y);
    vec3 wrap = diffuseColor.rgb * vec3(.089,.052,.045);
    diffuseColor.rgb = mix(diffuseColor.rgb,wrap+diffuse*vec3(.103,.087,.070)*ash,charred);
    roughnessFactor = mix(roughnessFactor,.98,charred);
  }
`;
