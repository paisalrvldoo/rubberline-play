// Rival 5: Bison GT-R — WRC widebody rally hot hatch (blistered fenders, 4 red rally mud flaps,
// big roofline dual-plane WRC wing, roof vent scoop, quad rally driving pods, gold 5-spoke alloys, <= 4,000 tris).
import * as THREE from 'three';
import {
  addExhaustTip,
  buildLoftGeo,
  buildSurfacePatch,
  makeArchFlare,
} from './car-loft.js';

const ZF = 1.24;
const ZR = -1.22;
const YF = 0.325;
const YR = 0.33;
const RF = 0.362;
const RR = 0.368;

function archCutY(z) {
  const df = Math.abs(z - ZF);
  if (df < RF) return YF + Math.sqrt(RF * RF - df * df);
  const dr = Math.abs(z - ZR);
  if (dr < RR) return YR + Math.sqrt(RR * RR - dr * dr);
  return 0;
}

function halfWidth(z) {
  if (z > 1.62) {
    const t = Math.min(1, (z - 1.62) / 0.42);
    return 0.94 - 0.11 * t * t;
  }
  if (z < -1.62) {
    const t = Math.min(1, (-1.62 - z) / 0.40);
    return 0.95 - 0.09 * t * t;
  }
  // Dramatic Group-B / WRC blistered widebody fenders over both axles
  const fBlister = Math.exp(-Math.pow((z - ZF) / 0.38, 2)) * 0.068;
  const rBlister = Math.exp(-Math.pow((z - ZR) / 0.40, 2)) * 0.072;
  return 0.895 + fBlister + rBlister;
}

function deckY(z) {
  // Compact sloped rally hood (clearing front arch cleanly) + sturdy tall hatch beltline
  if (z >= 0.64) {
    const t = (z - 0.64) / (2.02 - 0.64);
    return 0.835 - 0.105 * t - 0.145 * t * t;
  }
  const rt = Math.max(0, Math.min(1, (0.64 - z) / 2.64));
  return 0.835 + 0.032 * rt;
}

export function buildBisonParts(spec) {
  const paint = new THREE.Color(spec.color || '#EA580C').getHex();
  const accent = new THREE.Color(spec.accent || '#FFE8B6').getHex();
  const trimBlack = 0x161a22;
  const darkRecess = 0x0a0d13;
  const mudflapRed = 0xd62820;
  const glassTint = 0x101c2a;
  const paintParts = [];
  const trimParts = [];
  const glassParts = [];
  const glowParts = [];
  const brakeParts = [];

  // 1. CHUNKY WIDEBODY RALLY HATCH LOWER SHELL WITH CIRCULAR ARCH CUTOUTS
  const zStations = [
    2.02, 1.94, 1.76, 1.602,
    1.50, 1.38, 1.24, 1.10, 0.98, 0.878,
    0.58, 0.02, -0.56, -0.852,
    -0.96, -1.08, -1.22, -1.36, -1.48, -1.588,
    -1.78, -1.94, -2.00,
  ];
  const stations = zStations.map((z) => {
    const w = halfWidth(z);
    const yTop = deckY(z);
    const yArc = archCutY(z);
    const inArch = yArc > 0.19;
    const yBot = inArch ? yArc : (z > 1.72 ? 0.19 : 0.195);
    const ySkirt = Math.max(yBot + 0.015, 0.295);
    const yMid = Math.max(ySkirt + 0.02, Math.min(yTop - 0.06, 0.58));
    const yShldr = Math.max(yMid + 0.015, yTop - 0.026);
    const wDeck = z > 0.64 ? w * 0.84 : (z < -1.78 ? w * 0.88 : 0.785);
    const crown = z > 0.64 ? 0.020 : 0.014;
    return {
      z,
      pts: [
        [inArch ? w - 0.15 : w - 0.10, yBot],
        [w - 0.02, ySkirt],
        [w + 0.015, yMid],
        [w - 0.012, yShldr],
        [wDeck, yTop],
        [0, yTop + crown],
      ],
    };
  });

  paintParts.push(buildLoftGeo(stations, {
    creaseCos: 0.54,
    frontCapColor: trimBlack,
    rearCapColor: trimBlack,
    colorFn: (s, j, xMid, yMid, zMid) => {
      if (j === 0) return darkRecess;
      if (j === 1 && zMid > -1.72 && zMid < 1.72) return trimBlack; // Matte black rally rocker cladding
      if (zMid > 1.94 || zMid < -1.94) return trimBlack;
      return paint;
    },
  }));

  // Matte-black arch flares, deep wheel wells & 4 PROMINENT RED RALLY MUD FLAPS behind every wheel!
  for (const [zA, yA, rA, xB, mfW] of [[ZF, YF, RF, 0.945, 0.29], [ZR, YR, RR, 0.95, 0.31]]) {
    trimParts.push(makeArchFlare(zA, yA, rA - 0.004, rA + 0.032, xB, 0.032, trimBlack, 8));
    const tub = new THREE.CylinderGeometry(rA + 0.008, rA + 0.008, 1.56, 10, 1, false, 0, Math.PI);
    tub.rotateZ(Math.PI / 2);
    tub.rotateX(Math.PI / 2);
    trimParts.push({ geo: tub, color: darkRecess, py: yA, pz: zA });
    // Iconic hanging red rally mud flaps trailing behind each tyre (visible from front34, side & rear34!)
    for (const s of [-1, 1]) {
      trimParts.push({
        box: [mfW, 0.27, 0.024],
        color: mudflapRed,
        px: s * 0.825,
        py: 0.165,
        pz: zA - rA - 0.02,
        rx: 0.12,
      });
    }
  }
  trimParts.push({ box: [1.56, 0.04, 3.74], color: darkRecess, py: 0.185, pz: 0 });
  // Bold rally cream-accent diagonal side graphic strips
  for (const s of [-1, 1]) {
    paintParts.push({ box: [0.018, 0.065, 1.48], color: accent, px: s * 0.912, py: 0.50, pz: 0.02 });
    paintParts.push({ box: [0.018, 0.036, 1.38], color: trimBlack, px: s * 0.914, py: 0.44, pz: 0.02 });
  }

  // 2. TALL UPRIGHT HOT-HATCH GREENHOUSE + ROOF RALLY AIR VENT SCOOP + CURVED GLASS
  const cabStations = [
    { z: 0.64, pts: [[0.785, 0.830], [0.755, 0.840], [0.38, 0.852], [0, 0.855]] },
    { z: 0.08, pts: [[0.790, 0.842], [0.625, 1.350], [0.32, 1.374], [0, 1.382]] },
    { z: -1.30, pts: [[0.800, 0.858], [0.620, 1.348], [0.31, 1.372], [0, 1.380]] },
    { z: -1.94, pts: [[0.815, 0.862], [0.765, 0.872], [0.38, 0.880], [0, 0.882]] },
  ];
  paintParts.push(buildLoftGeo(cabStations, {
    creaseCos: 0.52,
    capFront: false,
    capRear: false,
    colorFn: (s, j) => (j >= 1 && (s === 0 || s === 2) ? darkRecess : (j >= 1 && s === 1 ? paint : paint)),
  }));
  // Rally roof intake vent scoop
  trimParts.push(buildLoftGeo([
    { z: -0.02, pts: [[0.14, 1.375], [0.16, 1.44], [0, 1.45]] },
    { z: -0.44, pts: [[0.13, 1.375], [0.14, 1.415], [0, 1.42]] },
  ], { color: trimBlack, frontCapColor: darkRecess, creaseCos: 0.5 }));
  trimParts.push({ box: [0.22, 0.045, 0.03], color: darkRecess, py: 1.41, pz: -0.01 });

  // Curved upright windscreen, steep hatch glass & long side hatch windows with black B/C dividers
  const wsRows = [];
  for (let i = 0; i <= 2; i++) {
    const t = i / 2;
    const z = 0.61 + (0.10 - 0.61) * t;
    const y = 0.846 + (1.354 - 0.846) * t + Math.sin(t * Math.PI) * 0.012;
    const hw = 0.685 + (0.555 - 0.685) * t;
    const bow = 0.036 * (1 - t * 0.25);
    wsRows.push([[-hw, y, z + 0.008], [0, y + 0.012, z + bow], [hw, y, z + 0.008]]);
  }
  glassParts.push(buildSurfacePatch(wsRows, glassTint, { flip: true }));

  const rgRows = [];
  for (let i = 0; i <= 3; i++) {
    const t = i / 3;
    const z = -1.32 + (-1.90 - -1.32) * t;
    const y = 1.366 + (0.892 - 1.366) * t + Math.sin(t * Math.PI) * 0.014;
    const hw = 0.56 + (0.66 - 0.56) * t;
    const crown = 0.024 * (1 - t * 0.55);
    rgRows.push([
      [-hw, y, z - 0.020],
      [-hw * 0.52, y + crown * 0.78, z - 0.028],
      [0, y + crown, z - 0.032],
      [hw * 0.52, y + crown * 0.78, z - 0.028],
      [hw, y, z - 0.020],
    ]);
  }
  glassParts.push(buildSurfacePatch(rgRows, glassTint, { flip: true }));

  const swRows = [];
  for (const f of [0.05, 0.94]) {
    const zF = 0.50 + (0.12 - 0.50) * f;
    const zR = -1.62 + (-1.28 - -1.62) * f;
    const x = 0.798 + (0.630 - 0.798) * f + 0.010;
    const y = 0.854 + (1.350 - 0.854) * f;
    swRows.push([[x, y, zF], [x, y + 0.006, -0.58], [x, y - 0.004, zR]]);
  }
  glassParts.push(buildSurfacePatch(swRows, glassTint, { mirrorX: true, flip: true }));
  for (const zb of [-0.36, -1.04]) {
    trimParts.push(buildSurfacePatch([
      [[0.810, 0.856, zb + 0.03], [0.810, 0.856, zb - 0.04]],
      [[0.644, 1.352, zb + 0.01], [0.644, 1.352, zb - 0.05]],
    ], trimBlack, { mirrorX: true, flip: true }));
  }

  // 3. BIG WRC ROOF-LINE DUAL-PLANE REAR WING WITH CLEAN WRAP-AROUND ENDPLATES
  paintParts.push(buildLoftGeo([
    { z: -1.48, pts: [[0.85, 1.39], [0.85, 1.43], [0, 1.44]] },
    { z: -1.98, pts: [[0.85, 1.44], [0.85, 1.48], [0, 1.49]] },
  ], { color: paint, creaseCos: 0.45 }));
  trimParts.push(buildLoftGeo([
    { z: -1.76, pts: [[0.83, 1.49], [0.83, 1.52], [0, 1.525]] },
    { z: -2.02, pts: [[0.83, 1.54], [0.83, 1.57], [0, 1.575]] },
  ], { color: trimBlack, creaseCos: 0.45 }));
  for (const s of [-1, 1]) {
    // Sleek WRC side endplates cleanly mounted at roof height, zero piercing into body/hatch
    paintParts.push({ box: [0.030, 0.36, 0.52], color: paint, px: s * 0.865, py: 1.41, pz: -1.76 });
    paintParts.push({ box: [0.012, 0.24, 0.38], color: accent, px: s * 0.882, py: 1.42, pz: -1.76 });
    trimParts.push({ box: [0.04, 0.12, 0.32], color: trimBlack, px: s * 0.42, py: 1.385, pz: -1.52 });
  }

  // 4. RALLY INTERCOOLER MOUTH, QUAD AUXILIARY LIGHT PODS, HEADLAMPS, TAIL LAMPS & EXHAUST
  trimParts.push({ box: [1.14, 0.20, 0.06], color: darkRecess, py: 0.31, pz: 2.01 });
  trimParts.push({ box: [0.96, 0.14, 0.04], color: 0x8e9aa8, py: 0.31, pz: 2.02 }); // Exposed metallic intercooler core
  trimParts.push({ box: [1.04, 0.08, 0.05], color: darkRecess, py: 0.56, pz: 2.00 }); // Upper front grille
  trimParts.push({ box: [0.46, 0.025, 0.26], color: darkRecess, py: 0.745, pz: 1.24, rx: 0.18 }); // Hood turbo vent
  // Rally light pod mounting bar (symmetric quad round driving lamps, outer headlamps, indicators, tails, mirrors & plates via car-fx.js)
  trimParts.push({ box: [0.92, 0.13, 0.12], color: trimBlack, py: 0.53, pz: 2.04 });
  for (const s of [-1, 1]) {
    trimParts.push({ box: [0.18, 0.24, 0.10], color: darkRecess, px: s * 0.74, py: 0.72, pz: -1.98 });
  }
  trimParts.push({ box: [1.54, 0.16, 0.10], color: trimBlack, py: 0.24, pz: -1.98 });
  addExhaustTip(trimParts, 0.52, 0.23, -1.98, 0.052, 0.18);

  return {
    parts: paintParts, trimParts, glassParts, glowParts, brakeParts,
    wheelStyle: 'rally',
    wheelXFront: 0.84, wheelXRear: 0.845,
    wheelZFront: ZF, wheelZRear: ZR,
    wheelYFront: YF, wheelYRear: YR,
  };
}
