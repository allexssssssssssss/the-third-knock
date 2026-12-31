/** Site 1: Stage-left spare scenery rack & stored painted flats (x=-7.65, z=-1.96).
 *  Precedent: Gazette des tribunaux, 3 April 1840 (separate scenery storage).
 *  Physical rack & flats are reconstructed for the game variant. */
import { Group, Mesh, type BufferGeometry } from 'three';
import {
  createRakedAnchor,
  makeBox,
  makeCanvasQuad,
  makeCyl,
  makeStrut,
  makeTube,
  mergeColored,
  tagEvidence,
} from './geom';
import type { ProtectionMaterials } from './materials';
import type { Quality } from '../contracts';

import {rackAnchor as STORE_ANCHOR,rackTilt} from '../rackTrace/pose';
export {STORE_ANCHOR};
const BASIS = 'Gazette des tribunaux 3 April 1840 separate scenery store precedent; reconstructed rack and flats';

export interface StoreBuild {
  group: Group;
  rackGroup: Group;
  stockGroup: Group;
  geometries: BufferGeometry[];
  apply(showStock: boolean, fallStage: number, isRuin: boolean): void;
}

const OAK_DARK = 0x5c3e26;
const OAK_MID = 0x7c5737;
const OAK_LIGHT = 0x9b7148;
const PINE_STILE = 0xab8559;
const IRON_DARK = 0x3b4046;
const HEMP_ROPE = 0xb89c6c;
const ROLL_CANVAS_A = 0xe2eafb;
const ROLL_CANVAS_B = 0x4d9ac9;
const ROLL_CANVAS_C = 0xb94e3e;
const canvasTie = 0xffdb93;

/** Build one leaning wooden flat frame (local coords, standing with base at y=0, front +Z). */
function addFlatFrame(
  woodParts: BufferGeometry[],
  frontParts: BufferGeometry[],
  backParts: BufferGeometry[],
  cx: number,
  cz: number,
  w: number,
  h: number,
  ry: number,
  leanX: number,
  showPaintedFront: boolean,
  [u0,u1,tint]: readonly [number,number,number],
  quality: Quality,
): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const stileW = 0.085;
  const frameD = 0.052;
  const innerW = w - stileW * 2;
  const innerH = h - stileW * 2;

  const transform = (g: BufferGeometry): BufferGeometry => {
    if (leanX) g.rotateX(leanX);
    if (ry) g.rotateY(ry);
    g.translate(cx, 0, cz);
    return g;
  };

  // Perimeter stiles, bottom rail, top rail, mid toggle bar
  const frameBox = (bw: number, bh: number, bd: number, bx: number, by: number, bz: number, col: number, rz = 0) => {
    woodParts.push(transform(makeBox(bw, bh, bd, bx, by, bz, col, 0, 0, rz)));
  };

  // Slightly sink base compensation so leaning front/back lower edge sits at y = 0
  const yBase = .075 / Math.cos(leanX) + frameD * .5 * Math.abs(Math.tan(leanX));
  frameBox(stileW, h, frameD, -hw + stileW * 0.5, hh + yBase, 0, PINE_STILE);
  frameBox(stileW, h, frameD, hw - stileW * 0.5, hh + yBase, 0, PINE_STILE);
  frameBox(innerW, stileW, frameD, 0, stileW * 0.5 + yBase, 0, OAK_MID);
  frameBox(innerW, stileW, frameD, 0, h - stileW * 0.5 + yBase, 0, OAK_MID);
  // Central toggle rail + secondary upper toggle on high quality
  frameBox(innerW, 0.075, frameD * 0.88, 0, h * 0.48 + yBase, -0.002, PINE_STILE);
  if (quality === 'high') {
    frameBox(innerW, 0.06, frameD * 0.82, 0, h * 0.75 + yBase, -0.002, OAK_LIGHT);
  }

  // Diagonal timber corner braces (authentic reverse scenery flat carpentry)
  const diagLen = Math.hypot(innerW * 0.44, h * 0.24);
  const diagA = Math.atan2(innerW * 0.44, h * 0.24);
  frameBox(0.055, diagLen, 0.036, -hw * 0.46, h * 0.26 + yBase, -0.012, OAK_LIGHT, -diagA);
  frameBox(0.055, diagLen, 0.036, hw * 0.46, h * 0.72 + yBase, -0.012, OAK_LIGHT, -diagA);

  // Corner gusset plates (triangular/beveled wooden corner blocks)
  if (quality === 'high') {
    for (const sx of [-1, 1]) {
      for (const sy of [0.11, h - 0.11]) {
        frameBox(0.16, 0.16, 0.018, sx * (hw - 0.14), sy + yBase, -frameD * 0.52, OAK_DARK);
      }
      // Mid-toggle cleat gusset
      frameBox(0.13, 0.12, 0.018, sx * (hw - 0.12), h * 0.48 + yBase, -frameD * 0.52, OAK_DARK);
    }
  }

  // Stretched canvas quads inset inside frame thickness (zero Z-fighting!)
  frontParts.push(transform(makeCanvasQuad(w-.01,h-.01,0,hh+yBase,frameD*.53,u0,0,u1,1,tint)));
  const back=makeCanvasQuad(innerW+.04,innerH+.04,0,hh+yBase,frameD*(showPaintedFront?.08:.12));
  if(!showPaintedFront)back.rotateY(Math.PI);
  backParts.push(transform(back));
}

export function buildStore(mats: ProtectionMaterials, quality: Quality): StoreBuild {
  const high = quality === 'high';
  const group = createRakedAnchor(STORE_ANCHOR.x, STORE_ANCHOR.z, 'protection_store');

  const rackGroup = new Group();
  rackGroup.name = 'store_rack_group';
  const stockGroup = new Group();
  stockGroup.name = 'store_stock_group';
  group.add(rackGroup, stockGroup);

  const geometries: BufferGeometry[] = [];
  const track = (g: BufferGeometry) => {
    geometries.push(g);
    return g;
  };

  // --- 1. Permanent Slotted Scenery Rack (always visible even when store='depot') ---
  const rackWood: BufferGeometry[] = [];
  const rackIron: BufferGeometry[] = [];

  // Two heavy grounded floor sill rails running along Z (local z ∈ [-0.82, +0.82])
  rackWood.push(makeBox(0.18, 0.09, 1.68, -0.92, 0.045, 0, OAK_DARK));
  rackWood.push(makeBox(0.18, 0.09, 1.68, 0.34, 0.045, 0, OAK_DARK));
  // Cross floor sleepers connecting sills + mortised slot cleats (пазы)
  for (const sz of [-0.74, -0.36, 0.02, 0.40, 0.74]) {
    rackWood.push(makeBox(1.44, 0.075, 0.12, -0.29, 0.0375, sz, OAK_MID));
  }
  // Angled floor stop chocks (упоры) forming 5 clear diagonal flat slots
  for (let i = 0; i < 6; i++) {
    const sx = -0.84 + i * 0.24;
    rackWood.push(makeBox(0.06, 0.11, 0.92, sx, 0.095, -0.05, OAK_LIGHT));
  }

  // Tall rear/outer upright rack standards (x = -0.98) supporting leaning flats
  for (const pz of [-0.72, 0.0, 0.72]) {
    rackWood.push(makeBox(0.13, 3.50, 0.13, -0.98, 1.75, pz, OAK_DARK));
    // Knee brace at base
    if (pz) rackWood.push(makeStrut(-0.98, 0.92, Math.sign(pz)*.79, -0.58, 0.08, Math.sign(pz)*.79, 0.075, 0.075, OAK_MID));
    // Upper iron mounting bracket strap
    rackIron.push(makeBox(0.16, 0.06, 0.17, -0.98, 2.75, pz, IRON_DARK));
    rackIron.push(makeBox(0.16, 0.06, 0.17, -0.98, 0.95, pz, IRON_DARK));
  }
  // Upper horizontal guide rail & mid rail with timber separator pegs
  rackWood.push(makeBox(0.11, 0.13, 1.66, -0.90, 2.76, 0, OAK_MID));
  rackWood.push(makeBox(0.10, 0.11, 1.66, -0.90, 1.48, 0, OAK_MID));
  // Small stops are pegged to transverse headers at the ends of the flats.
  for(const z of [-.799,.799]){
    rackWood.push(makeBox(1.42,.11,.08,-.295,2.76,z,OAK_MID));
    rackWood.push(makeBox(.076,2.765,.076,.367,1.3825,z,OAK_DARK));
    rackIron.push(makeBox(.086,.12,.086,.367,2.71,z,IRON_DARK));
  }
  // Slotted upper separator arms projecting inward to cradle each leaning flat
  for (let i = 0; i < 6; i++) {
    const sx = -0.84 + i * 0.24;
    rackWood.push(makeBox(0.05, 0.08, 0.44, sx, 2.76, -0.58, OAK_LIGHT));
    rackWood.push(makeBox(0.05, 0.08, 0.44, sx, 2.76, 0.58, OAK_LIGHT));
  }
  // Top tie beam closing the upright bays cleanly
  rackWood.push(makeBox(0.14, 0.12, 1.66, -0.98, 3.48, 0, OAK_DARK));

  // Front-right low roll-cradle & carpenter wedge trough (grounded flush at y = 0)
  rackWood.push(makeBox(0.56, 0.08, 0.40, 0.72, 0.04, 0.56, OAK_DARK));
  rackWood.push(makeBox(0.56, 0.16, 0.04, 0.72, 0.12, 0.74, OAK_MID));
  rackWood.push(makeBox(0.56, 0.12, 0.04, 0.72, 0.10, 0.38, OAK_MID));
  // Two low cradles for horizontal rolled drops
  for (const cz of [-0.56, 0.22]) {
    rackWood.push(makeBox(0.46, 0.11, 0.08, 0.72, 0.055, cz, OAK_MID));
    rackWood.push(makeBox(.054,.17,.08,.490,.106,cz,OAK_DARK));
    rackWood.push(makeBox(.054,.17,.08,.948,.106,cz,OAK_DARK));
    rackWood.push(makeBox(.012,.044,.073,.726,.132,cz,OAK_LIGHT));
  }
  // Wooden rope cleat mounted on downstage upright post
  rackWood.push(makeBox(0.14, 0.06, 0.06, -0.92, 1.38, 0.80, OAK_LIGHT));
  rackWood.push(makeBox(0.05, 0.26, 0.05, -0.92, 1.38, 0.83, OAK_LIGHT));

  // Forged iron sill anchor straps & corner gusset plates
  for (const sz of [-0.74, 0.74]) {
    rackIron.push(makeBox(0.22, 0.03, 0.16, -0.92, 0.095, sz, IRON_DARK));
    rackIron.push(makeBox(0.22, 0.03, 0.16, 0.34, 0.095, sz, IRON_DARK));
    rackIron.push(makeBox(0.16, 0.18, 0.03, -0.98, 3.42, sz - Math.sign(sz) * 0.08, IRON_DARK));
  }

  if (high) {
    const rackWoodMesh = new Mesh(track(mergeColored(rackWood)), mats.oak);
    rackWoodMesh.name = 'store_rack_timber';
    rackWoodMesh.castShadow = true;
    rackWoodMesh.receiveShadow = true;
    const rackIronMesh = new Mesh(track(mergeColored(rackIron)), mats.iron);
    rackIronMesh.name = 'store_rack_iron';
    rackGroup.add(rackWoodMesh, rackIronMesh);
  } else {
    const mergedRack = new Mesh(track(mergeColored([...rackWood, ...rackIron])), mats.oak);
    mergedRack.name = 'store_rack_timber';
    mergedRack.castShadow = true;
    mergedRack.receiveShadow = true;
    rackGroup.add(mergedRack);
  }

  // --- 2. Stored Spare Scenery (hidden when store='depot') ---
  const flatWood: BufferGeometry[] = [];
  const flatFront: BufferGeometry[] = [];
  const flatBack: BufferGeometry[] = [];

  // Each foot occupies one actual slot, on top of the transverse sleepers.
  // The leading half-flat is a painted arch. Leave the taller canvas backs
  // and their joinery visible behind it, facing the viewer in the wings.
  // A single moon on the lead arch. The other four flats are painted
  // side wings, cut from the same wash on either side of the disc.
  const quarter=Math.PI/2;
  addFlatFrame(flatWood,flatFront,flatBack, .24, 0,1.37,1.96,quarter,-.019,true,[.035,.975,0xffffff],quality);
  addFlatFrame(flatWood,flatFront,flatBack,   0, 0,1.42,2.62,-quarter,.019,false,[.514,.983,0xeccba6],quality);
  addFlatFrame(flatWood,flatFront,flatBack,-.24, 0,1.35,3.29,quarter,-.019,true,[.012,.309,0xd1d9e8],quality);
  addFlatFrame(flatWood,flatFront,flatBack,-.48, 0,1.39,3.03,-quarter,.019,false,[.31,.062,0xf0c795],quality);
  addFlatFrame(flatWood,flatFront,flatBack,-.72, 0,1.34,3.42,quarter,-.019,true,[.955,.53,0xb7bfde],quality);

  // The three drops are woven linen wound round wooden battens. Model a
  // visible return, a hem, binding tapes and the winding on the exposed end.
  // Reuse the linen batch instead of burning a draw call for every band.
  const rollSegs=high?28:15;
  function roll(x:number,y:number,z:number,r:number,length:number,shade:number,up=false){
    function at(g:BufferGeometry){
      if(!up)g.rotateX(Math.PI/2);
      return g.translate(x,y,z);
    }
    const textile=(g:BufferGeometry)=>flatBack.push(at(g));
    const axis=(radius:number,len:number,dy:number,col:number,open=false)=>
      makeCyl(radius,radius,len,rollSegs,0,dy,0,col,0,0,0,open);
    const l=length/2;
    flatWood.push(at(axis(.021,length+.095,0,OAK_DARK)));
    textile(axis(r,length,0,shade));
    for(const side of [-1,1]){
      const rim=l-.026;
      textile(axis(r+.0018,.028,side*rim,0xf7f0db,true));
      textile(axis(r+.002,.007,side*(rim-.025),0xb03222,true));
      const tape=side*(l-.235);
      textile(axis(r+.003,.031,tape,canvasTie,true));
      textile(axis(r+.0035,.004,tape+.007,0x744224,true));
      const points=(side:number):[number,number,number][]=>[
        [r+.002,tape-.016,.009],[r+.008,tape,.03],[r+.021,tape+.014,.016],
        [r+.007,tape+.012,.01],[r+.024,tape+.02*side,-.008],[r+.013,tape+.043*side,-.044]
      ];
      textile(makeTube(points(side),high?13:7,.0055,5,canvasTie));
      if(!high&&side>0)continue;
      const wind:[number,number,number][]=[];
      const n=high?72:24;
      for(let j=0;j<=n;j++){
        const d=j/n,a=d*Math.PI*(high?9:5),rr=.024+d*(r-.028);
        wind.push([rr*Math.cos(a),side*(l+.0006),rr*Math.sin(a)]);
      }
      textile(makeTube(wind,n,.00155,3,0x684733))
    }
    const seam=r+.0005;
    textile(makeTube([[seam*.84,-l+.005,seam*.544],[seam*.83,0,seam*.559],[seam*.84,l-.005,seam*.544]],6,.0028,4,0xffebe1));
  }
  roll(.622,.208,-.17,.098,1.07,ROLL_CANVAS_A);
  roll(.826,.201,-.17,.091,1.04,ROLL_CANVAS_B);
  // Upright cloth at the far end of the line, clear of the horizontal drops.
  roll(.522,1.255,-.809,.073,2.415,ROLL_CANVAS_C,true);

  // Oak shims lie flat under the coil. The tray floor is .08 m above the boards.
  for(const x of [.54,.653,.766,.879]){
    flatWood.push(makeBox(.106,.055,.283,x,.1075,.56,OAK_LIGHT))
  }
  flatWood.push(makeBox(.45,.035,.262,.713,.1525,.56,OAK_MID));

  // Coiled hemp rope (моток каната) draped tightly over downstage wooden peg cleat
  for (let i = 0; i < (high ? 3 : 2); i++) {
    const offX = (i - 1) * 0.022;
    const pts: Array<[number, number, number]> = [
      [-0.92 + offX, 1.40, 0.81],
      [-0.92 + offX, 1.36, 0.86],
      [-0.92 + offX, 1.16, 0.88],
      [-0.92 + offX, 0.96, 0.84],
      [-0.92 + offX, 1.00, 0.77],
      [-0.92 + offX, 1.22, 0.77],
      [-0.92 + offX, 1.40, 0.79],
    ];
    flatWood.push(makeTube(pts, high ? 20 : 12, 0.017, 5, HEMP_ROPE, true));
  }
  // A coil in the trough, alongside the wooden wedges.
  const coil:[number,number,number][]=[];
  for(let i=0;i<=38;i++){
    const a=i/38*Math.PI*5.6;
    coil.push([.704+Math.cos(a)*.174,.181+i*.00172,.562+Math.sin(a)*.119])
  }
  flatBack.push(makeTube(coil,high?52:32,.011,5,HEMP_ROPE));

  const stockWoodMesh = new Mesh(track(mergeColored(flatWood)), mats.oak);
  stockWoodMesh.name = 'store_flats_wood';
  stockWoodMesh.castShadow = true;
  stockWoodMesh.receiveShadow = true;

  const stockFrontMesh = new Mesh(track(mergeColored(flatFront)), mats.sceneryFront);
  stockFrontMesh.name = 'store_flats_canvas_front';
  stockFrontMesh.castShadow = true;

  const stockBackMesh = new Mesh(track(mergeColored(flatBack)), mats.linenBack);
  stockBackMesh.name = 'store_flats_canvas_back';

  stockGroup.add(stockWoodMesh, stockFrontMesh, stockBackMesh);

  tagEvidence(group, BASIS);

  const apply = (showStock: boolean, fallStage: number, isRuin: boolean): void => {
    stockGroup.visible = showStock;
    // The loaded cradle rolls about the outside toe of its tray, x=1.
    // Keep the spare flats and the keeper rails in the same rigid frame.
    // A smooth start and a small damped check at the end of the lean.
    const angle = rackTilt(isRuin?1:fallStage);
    const x = 1-Math.cos(angle), y = Math.sin(angle);
    rackGroup.rotation.set(0,0,-angle);
    rackGroup.position.set(x,y,0);
    stockGroup.rotation.copy(rackGroup.rotation);
    stockGroup.position.copy(rackGroup.position);
  };

  return { group, rackGroup, stockGroup, geometries, apply };
}
