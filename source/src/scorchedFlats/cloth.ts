import { DataTexture, LinearFilter, RepeatWrapping } from 'three';

// Five separate studies in order of exposure. Each row runs across the
// painted side, top to bottom. Darker digits yield first. In the first flat
// the upper-right rent bites into the arch, the left rip rises from below.
// Keep the painted moon and a length of its moulding on a hanging tongue.
const studies = [
  [
    '8439cddc97332',
    '51489befa5230',
    '6239cdfe92210',
    '975dffffb6411',
    'bcdeffffc9633',
    'deffffffda874',
    'bcdeffffe9755',
    'acbcfffffb726',
    '846adfffda416',
    '53379dedb7238',
    '20248bb976589',
    '012269978bbca',
    '022379b9bcdeb',
    '245596776adcb',
    '1678ba8746ab9',
    '368aba9856897',
    '6588765347636',
  ],
  [
    '8641020011479',
    '654100001257b',
    'a79002010026a',
    'bb9224200038c',
    '99a673136428c',
    '67c764267417a',
    '32a8947796158',
    '23bca637ba33a',
    '27cdcb59dab9c',
    '4acbeb7cdbcca',
    '6cacc97cda979',
    '8c97943ac8315',
    '6ab8757a93102',
    '64ac648772324',
    '559a72539367a',
    '67894238b89ba',
    '8689735999877',
  ],
  [
    'ddc9a72589242',
    'dca8411354421',
    'abc9322333210',
    '8bcb427321000',
    '599ab86542100',
    '5869bc6532100',
    '3738ccd962110',
    '258abcda51100',
    '137aba9844210',
    '3336842666753',
    '765894135aa86',
    'adba531249bc9',
    'bec8210025bcb',
    'aeb96300379bd',
    'ddb87414488ad',
    'dda877669b9bc',
    'abb89a9a9b9ba',
  ],
  [
    '015b9a80338bd',
    '01389ba2253ca',
    '03498450211a7',
    '037aa46110178',
    '016c939313487',
    '116cbc7124874',
    '005aca7038aa7',
    '0279c94159c87',
    '157bb6327bc44',
    '3289a378a9754',
    '949a5789a6369',
    'a67b98987227a',
    'baacb99201179',
    'cbcbdd8302298',
    'adb9bd95779cd',
    '9bb6bc8a7bcca',
    'abb797899aaba',
  ],
  [
    '68bbbcaa559cc',
    '4489be99358bb',
    '2135aeb4214ab',
    '30148ce822159',
    '6676bc9851036',
    '9ba7ce8651127',
    '9dbbb96136678',
    '7bdcc73021476',
    '6aec820124656',
    '38b975477a755',
    '569750358bc86',
    '887670257adcb',
    '8634298569dca',
    '62269cb98baba',
    '3024bddccecba',
    '6149beeeeeccb',
    '84abbccdbb998',
  ],
];

/** One 64 KiB linear atlas. R contains the five fields. GB are independent
 *  tiling disturbances. A follows the warp threads and the coarser weft. */
export function clothAtlas() {
  const size = 128, bytes = new Uint8Array(size * size * 4);
  const grid = new Uint8Array(size * size);
  let seed = 0x7e137;
  for (let i = 0; i < grid.length; ++i) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    grid[i] = seed >>> 24;
  }
  function noise(x: number, y: number, w: number, h: number, start: number) {
    const sx = x * w / size, sy = y * h / size;
    const i = sx | 0, j = sy | 0;
    const next = (i+1) % w, a = start + j*size, b = start + ((j+1) % h)*size;
    const u = sx-i, v = sy-j;
    return (grid[a+i]*(1-u) + grid[a+next]*u)*(1-v) + (grid[b+i]*(1-u) + grid[b+next]*u)*v;
  }
  for (let y = 0; y < size; ++y) {
    for (let x = 0; x < size; ++x) {
      const i = 4 * (y*size+x);
      bytes[i+1] = .52*noise(x,y,6,5,0) + .32*noise(x,y,17,19,29) + .16*noise(x,y,61,64,15);
      bytes[i+2] = .49*noise(x,y,5,7,44) + .34*noise(x,y,21,24,76) + .17*noise(x,y,54,49,66);
      bytes[i+3] = .64*noise(x,y,128,9,0) + .22*noise(x,y,11,101,43) + .14*grid[i/4];
    }
  }
  for (let f = 0; f < studies.length; ++f) {
    for (let y = 0; y <= 16; ++y) {
      const line = studies[f][16-y];
      for (let x = 0; x <= 12; ++x) bytes[4*((24*f + y)*size+x)] = 51 + 13*parseInt(line[x],16);
    }
  }
  const map = new DataTexture(bytes, size, size);
  map.name = 'spare_linen_fronts';
  map.wrapS = map.wrapT = RepeatWrapping;
  map.minFilter = map.magFilter = LinearFilter;
  map.generateMipmaps = false;
  map.needsUpdate = true;
  return map;
}
