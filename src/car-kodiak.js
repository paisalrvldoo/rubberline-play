// Rival 4: Kodiak V8 — muscular coupe (long hood, short rear deck, raised hood scoop,
// Coke-bottle rear haunches, recessed shark-nose quad headlamps, triple-bar tail lamps, <= 4,000 tris).
import * as THREE from 'three';
import {
  addExhaustTip,
  buildLoftGeo,
  buildSurfacePatch,
  makeArchFlare,
} from './car-loft.js';

const ZF = 1.42;
const ZR = -1.24;
const YF = 0.325;
const YR = 0.34;
const RF = 0.36;
const RR = 0.378;

function archCutY(z) {
  const df = Math.abs(z - ZF);
  if (df < RF) return YF + Math.sqrt(RF * RF - df * df);
  const dr = Math.abs(z - ZR);
  if (dr < RR) return YR + Math.sqrt(RR * RR - dr * dr);
  return 0;
}

function halfWidth(z) {
  if (z > 1.78) {
    const t = Math.min(1, (z - 1.78) / 0.50);
    return 0.94 - 0.08 * t * t;
  }
  if (z < -1.68) {
    const t = Math.min(1, (-1.68 - z) / 0.58);
    return 0.985 - 0.075 * t * t;
  }
  const fSwell = Math.exp(-Math.pow((z - ZF) / 0.45, 2)) * 0.028;
  // Classic Coke-bottle waist tuck at doors -> wide muscular rear hips over ZR
  const rHip = Math.exp(-Math.pow((z - (ZR + 0.10)) / 0.54, 2)) * 0.072;
  return 0.915 + fSwell + rHip;
}

function deckY(z) {
  // Long flat-sloping V8 hood (z=0.30 -> z=2.26), rising muscular kick-up over rear hips
  if (z >= 0.30) {
    const t = (z - 0.30) / (2.26 - 0.30);
    return 0.845 - 0.14 * t - 0.055 * t * t;
  }
  const rt = Math.max(0, Math.min(1, (0.30 - z) / 2.54));
  const hipKick = Math.exp(-Math.pow((z - (ZR + 0.16)) / 0.58, 2)) * 0.048;
  return 0.845 + hipKick - 0.025 * rt;
}

export function buildKodiakParts(spec) {
  const paint = new THREE.Color(spec.color || '#F59E0B').getHex();
  const accent = new THREE.Color(spec.accent || '#1B1F29').getHex();
  const trimBlack = 0x161a22;
  const darkRecess = 0x0a0d13;
  const glassTint = 0x101c2a;
  const paintParts = [];
  const trimParts = [];
  const glassParts = [];
  const glowParts = [];
  const brakeParts = [];

  // 1. MUSCULAR LONG-HOOD LOWER BODY WITH COKE-BOTTLE HIPS & CIRCULAR ARCH CUTOUTS
  const zStations = [
    2.26, 2.18, 1.98, 1.78,
    1.66, 1.54, 1.42, 1.30, 1.18, 1.06,
    0.58, 0.04, -0.52, -0.862,
    -0.98, -1.12, -1.24, -1.36, -1.50, -1.618,
    -1.92, -2.14, -2.24,
  ];
  const stations = zStations.map((z) => {
    const w = halfWidth(z);
    const yTop = deckY(z);
    const yArc = archCutY(z);
    const inArch = yArc > 0.18;
    const yBot = inArch ? yArc : (z > 2.00 ? 0.21 : 0.185);
    const yRocker = Math.max(yBot + 0.015, 0.28);
    const yMid = Math.max(yRocker + 0.02, Math.min(yTop - 0.06, 0.58));
    const yShldr = Math.max(yMid + 0.015, yTop - 0.028);
    const wDeck = z > 0.30 ? w * 0.85 : (z < -1.80 ? w * 0.87 : 0.80);
    const crown = z > 0.30 ? 0.020 : 0.014;
    return {
      z,
      pts: [
        [inArch ? w - 0.15 : w - 0.10, yBot],
        [w - 0.02, yRocker],
        [w + 0.018, yMid],
        [w - 0.012, yShldr],
        [wDeck, yTop],
        [0, yTop + crown],
      ],
    };
  });

  paintParts.push(buildLoftGeo(stations, {
    creaseCos: 0.55,
    frontCapColor: darkRecess,
    rearCapColor: trimBlack,
    colorFn: (s, j, xMid, yMid, zMid) => {
      if (j === 0) return darkRecess;
      if (zMid > 2.18 || zMid < -2.16) return trimBlack;
      return paint;
    },
  }));

  // Sculpted matte-black wheel-arch lips, deep dark wheel wells, floor pan & black rockers
  for (const [zA, yA, rA, xB] of [[ZF, YF, RF, 0.935], [ZR, YR, RR, 0.975]]) {
    trimParts.push(makeArchFlare(zA, yA, rA - 0.004, rA + 0.028, xB, 0.028, trimBlack, 8));
    const tub = new THREE.CylinderGeometry(rA + 0.008, rA + 0.008, 1.62, 10, 1, false, 0, Math.PI);
    tub.rotateZ(Math.PI / 2);
    tub.rotateX(Math.PI / 2);
    trimParts.push({ geo: tub, color: darkRecess, py: yA, pz: zA });
  }
  trimParts.push({ box: [1.62, 0.04, 4.18], color: darkRecess, py: 0.175, pz: 0 });
  for (const s of [-1, 1]) {
    trimParts.push({ box: [0.06, 0.075, 1.98], color: trimBlack, px: s * 0.925, py: 0.20, pz: 0.08 });
    // Classic side hockey-stick black body accent stripe along doors
    trimParts.push({ box: [0.018, 0.048, 1.72], color: accent, px: s * 0.935, py: 0.66, pz: 0.05 });
  }

  // 2. COMPACT REARWARD-SET MUSCLE FASTBACK GREENHOUSE (LONG HOOD / SHORT DECK PROPORTION!)
  const cabStations = [
    { z: 0.30, pts: [[0.79, 0.840], [0.75, 0.850], [0.38, 0.862], [0, 0.865]] },
    { z: -0.24, pts: [[0.80, 0.852], [0.60, 1.248], [0.30, 1.270], [0, 1.278]] },
    { z: -0.96, pts: [[0.81, 0.868], [0.59, 1.246], [0.29, 1.268], [0, 1.275]] },
    { z: -1.80, pts: [[0.83, 0.852], [0.76, 0.862], [0.38, 0.868], [0, 0.870]] },
  ];
  paintParts.push(buildLoftGeo(cabStations, {
    creaseCos: 0.52,
    capFront: false,
    capRear: false,
    colorFn: (s, j) => (j >= 1 && (s === 0 || s === 2) ? darkRecess : paint),
  }));

  // Curved windscreen, fastback rear glass, side windows + slim B-pillar
  const wsRows = [];
  for (let i = 0; i <= 2; i++) {
    const t = i / 2;
    const z = 0.27 + (-0.22 - 0.27) * t;
    const y = 0.856 + (1.252 - 0.856) * t + Math.sin(t * Math.PI) * 0.012;
    const hw = 0.685 + (0.535 - 0.685) * t;
    const bow = 0.038 * (1 - t * 0.25);
    wsRows.push([[-hw, y, z + 0.008], [0, y + 0.012, z + bow], [hw, y, z + 0.008]]);
  }
  glassParts.push(buildSurfacePatch(wsRows, glassTint, { flip: true }));

  const rgRows = [];
  for (let i = 0; i <= 3; i++) {
    const t = i / 3;
    const z = -0.98 + (-1.75 - -0.98) * t;
    const y = 1.262 + (0.880 - 1.262) * t + Math.sin(t * Math.PI) * 0.014;
    const hw = 0.52 + (0.64 - 0.52) * t;
    const crown = 0.024 * (1 - t * 0.55);
    rgRows.push([
      [-hw, y, z - 0.018],
      [-hw * 0.52, y + crown * 0.78, z - 0.026],
      [0, y + crown, z - 0.030],
      [hw * 0.52, y + crown * 0.78, z - 0.026],
      [hw, y, z - 0.018],
    ]);
  }
  glassParts.push(buildSurfacePatch(rgRows, glassTint, { flip: true }));

  const swRows = [];
  for (const f of [0.06, 0.94]) {
    const zF = 0.16 + (-0.20 - 0.16) * f;
    const zR = -1.42 + (-1.00 - -1.42) * f;
    const x = 0.805 + (0.60 - 0.805) * f + 0.010;
    const y = 0.862 + (1.248 - 0.862) * f;
    swRows.push([[x, y, zF], [x, y + 0.005, -0.58], [x, y - 0.004, zR]]);
  }
  glassParts.push(buildSurfacePatch(swRows, glassTint, { mirrorX: true, flip: true }));
  trimParts.push(buildSurfacePatch([
    [[0.818, 0.864, -0.68], [0.818, 0.864, -0.75]],
    [[0.614, 1.250, -0.72], [0.614, 1.250, -0.79]],
  ], trimBlack, { mirrorX: true, flip: true }));

  // 3. PROMINENT RAISED BLACK V8 HOOD SCOOP + TWIN RACING STRIPES + SHARK-NOSE GRILLE & QUAD HEADLAMPS
  paintParts.push(buildLoftGeo([
    { z: 1.72, pts: [[0.25, 0.72], [0.28, 0.76], [0.24, 0.865], [0, 0.88]] },
    { z: 1.18, pts: [[0.27, 0.78], [0.30, 0.82], [0.26, 0.92], [0, 0.935]] },
    { z: 0.62, pts: [[0.26, 0.82], [0.28, 0.84], [0.22, 0.88], [0, 0.89]] },
  ], { color: accent, frontCapColor: darkRecess, rearCapColor: accent, creaseCos: 0.5 }));
  trimParts.push({ box: [0.42, 0.085, 0.04], color: darkRecess, py: 0.815, pz: 1.725 }); // Scoop mouth
  glowParts.push({ box: [0.40, 0.016, 0.045], color: 0xe63222, py: 0.775, pz: 1.73 }); // Red shaker rim accent
  // Twin matte-black racing stripes flush across nose, roof & short rear deck
  for (const sx of [-0.17, 0.17]) {
    trimParts.push(buildSurfacePatch([
      [[sx - 0.06, deckY(2.18) + 0.017, 2.18], [sx + 0.06, deckY(2.18) + 0.017, 2.18]],
      [[sx - 0.06, deckY(1.95) + 0.018, 1.95], [sx + 0.06, deckY(1.95) + 0.018, 1.95]],
      [[sx - 0.06, deckY(1.72) + 0.018, 1.72], [sx + 0.06, deckY(1.72) + 0.018, 1.72]],
    ], accent, { flip: true }));
    trimParts.push({ box: [0.12, 0.012, 0.74], color: accent, px: sx, py: 1.276, pz: -0.60 });
    trimParts.push({ box: [0.12, 0.012, 0.44], color: accent, px: sx, py: 0.842, pz: -2.00 });
  }
  // Menacing recessed shark-nose front grille + front chin spoiler + quad glowing muscle headlamps
  trimParts.push(buildLoftGeo([
    { z: 2.31, pts: [[0.84, 0.16], [0.88, 0.21], [0, 0.215]] },
    { z: 2.08, pts: [[0.92, 0.16], [0.95, 0.21], [0, 0.215]] },
  ], { color: trimBlack, creaseCos: 0.45 }));
  trimParts.push({ box: [1.66, 0.22, 0.08], color: darkRecess, py: 0.51, pz: 2.24 });
  trimParts.push({ box: [1.28, 0.11, 0.05], color: darkRecess, py: 0.28, pz: 2.26 });
  // Symmetric quad muscle headlamps, beams, amber indicators & centered plates added by car-fx.js.

  // 4. SHORT DECK DUCKTAIL LIP, TRIPLE-BAR MUSCLE TAIL LAMPS, VALANCE & TWIN EXHAUSTS
  trimParts.push(buildLoftGeo([
    { z: -2.08, pts: [[0.84, 0.82], [0.85, 0.86], [0, 0.87]] },
    { z: -2.28, pts: [[0.83, 0.88], [0.84, 0.925], [0, 0.935]] },
  ], { color: accent, creaseCos: 0.45 }));
  trimParts.push({ box: [1.74, 0.20, 0.06], color: darkRecess, py: 0.66, pz: -2.23 });
  for (const s of [-1, 1]) {
    addExhaustTip(trimParts, s * 0.56, 0.22, -2.21, 0.048, 0.18);
  }
  trimParts.push({ box: [1.56, 0.15, 0.10], color: trimBlack, py: 0.23, pz: -2.21 });
  // Symmetric triple-bar tail/brake lamps, indicators, mirrors & plates added by car-fx.js.

  return {
    parts: paintParts, trimParts, glassParts, glowParts, brakeParts,
    wheelStyle: 'sport',
    wheelXFront: 0.835, wheelXRear: 0.855,
    wheelZFront: ZF, wheelZRear: ZR,
    wheelYFront: YF, wheelYRear: YR,
  };
}
