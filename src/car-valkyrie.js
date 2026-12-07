// Rival 1: Valkyrie RS — low wide-body GT endurance coupe (crimson + cream accent + carbon aero, <= 4,000 tris).
import * as THREE from 'three';
import {
  addExhaustTip,
  buildLoftGeo,
  buildSurfacePatch,
  makeArchFlare,
} from './car-loft.js';

const ZF = 1.32;
const ZR = -1.28;
const YF = 0.325;
const YR = 0.34;
const RF = 0.358;
const RR = 0.376;

function archCutY(z) {
  const df = Math.abs(z - ZF);
  if (df < RF) return YF + Math.sqrt(RF * RF - df * df);
  const dr = Math.abs(z - ZR);
  if (dr < RR) return YR + Math.sqrt(RR * RR - dr * dr);
  return 0;
}

function halfWidth(z) {
  if (z > 1.66) {
    const t = Math.min(1, (z - 1.66) / 0.54);
    return 0.94 - 0.14 * t * t;
  }
  if (z < -1.64) {
    const t = Math.min(1, (-1.64 - z) / 0.56);
    return 0.98 - 0.11 * t * t;
  }
  const fSwell = Math.exp(-Math.pow((z - ZF) / 0.44, 2)) * 0.036;
  const rSwell = Math.exp(-Math.pow((z - ZR) / 0.50, 2)) * 0.068;
  return 0.918 + fSwell + rSwell;
}

function deckY(z) {
  // Smooth curved GT hood cleanly clearing front arch (y=0.735 over ZF=1.32 -> y=0.45 at nose)
  if (z >= 0.60) {
    const t = (z - 0.60) / (2.20 - 0.60);
    return 0.775 - 0.055 * t - 0.265 * t * t * t;
  }
  const rt = Math.max(0, Math.min(1, (0.60 - z) / 2.80));
  return 0.775 + Math.sin(rt * Math.PI * 0.85) * 0.068;
}

export function buildValkyrieParts(spec) {
  const paint = new THREE.Color(spec.color || '#E53935').getHex();
  const accent = new THREE.Color(spec.accent || '#FFF2CC').getHex();
  const carbon = 0x161a22;
  const darkRecess = 0x0b0e14;
  const glassTint = 0x101c2a;
  const paintParts = [];
  const trimParts = [];
  const glassParts = [];
  const glowParts = [];
  const brakeParts = [];

  // 1. SMOOTH WIDE-BODY GT3 LOWER SHELL WITH CIRCULAR ARCH CUTOUTS
  const zStations = [
    2.19, 2.08, 1.88, 1.678,
    1.56, 1.44, 1.32, 1.20, 1.08, 0.962,
    0.58, -0.05, -0.68, -0.904,
    -1.02, -1.16, -1.28, -1.40, -1.54, -1.656,
    -1.92, -2.18,
  ];
  const stations = zStations.map((z) => {
    const w = halfWidth(z);
    const yTop = deckY(z);
    const yArc = archCutY(z);
    const inArch = yArc > 0.16;
    const yBot = inArch ? yArc : 0.155;
    const ySkirt = Math.max(yBot + 0.015, 0.24);
    const yMid = Math.max(ySkirt + 0.02, Math.min(yTop - 0.06, 0.54));
    const yShldr = Math.max(yMid + 0.014, yTop - 0.024);
    const wDeck = z > 0.60 ? w * 0.82 : (z < -1.85 ? w * 0.82 : 0.78);
    const crown = z > 0.60 ? 0.022 : 0.014;
    return {
      z,
      pts: [
        [inArch ? w - 0.15 : w - 0.10, yBot],
        [w - 0.015, ySkirt],
        [w + 0.018, yMid],
        [w - 0.014, yShldr],
        [wDeck, yTop],
        [0, yTop + crown],
      ],
    };
  });

  paintParts.push(buildLoftGeo(stations, {
    creaseCos: 0.54,
    frontCapColor: carbon,
    rearCapColor: carbon,
    colorFn: (s, j, xMid, yMid, zMid) => {
      if (j === 0) return darkRecess;
      if (zMid > 2.09 || zMid < -2.09) return carbon;
      return paint;
    },
  }));

  // Sculpted carbon arch lip flares + deep wheel wells + underbody floor & side skirts
  for (const [zA, yA, rA, xB] of [[ZF, YF, RF, 0.94], [ZR, YR, RR, 0.975]]) {
    trimParts.push(makeArchFlare(zA, yA, rA - 0.004, rA + 0.030, xB, 0.030, carbon, 8));
    const tub = new THREE.CylinderGeometry(rA + 0.008, rA + 0.008, 1.60, 10, 1, false, 0, Math.PI);
    tub.rotateZ(Math.PI / 2);
    tub.rotateX(Math.PI / 2);
    trimParts.push({ geo: tub, color: darkRecess, py: yA, pz: zA });
  }
  trimParts.push({ box: [1.64, 0.04, 4.08], color: darkRecess, py: 0.145, pz: 0 });
  for (const s of [-1, 1]) {
    trimParts.push({ box: [0.09, 0.055, 1.84], color: carbon, px: s * 0.945, py: 0.162, pz: 0.02 });
    paintParts.push({ box: [0.018, 0.042, 1.62], color: accent, px: s * 0.94, py: 0.295, pz: 0.02 });
    // Sleek recessed front fender brake gill vent behind front wheel
    trimParts.push({ box: [0.03, 0.21, 0.14], color: darkRecess, px: s * 0.925, py: 0.45, pz: 0.72 });
  }

  // 2. LOW TEARDROP FASTBACK GREENHOUSE + CURVED REFLECTIVE GLASS
  const cabStations = [
    { z: 0.62, pts: [[0.78, 0.770], [0.74, 0.778], [0.37, 0.790], [0, 0.794]] },
    { z: 0.02, pts: [[0.79, 0.790], [0.56, 1.168], [0.28, 1.190], [0, 1.198]] },
    { z: -0.60, pts: [[0.80, 0.812], [0.55, 1.174], [0.27, 1.194], [0, 1.202]] },
    { z: -1.86, pts: [[0.82, 0.822], [0.75, 0.832], [0.38, 0.838], [0, 0.840]] },
  ];
  paintParts.push(buildLoftGeo(cabStations, {
    creaseCos: 0.50,
    capFront: false,
    capRear: false,
    colorFn: (s, j) => {
      if (j >= 1 && s === 1) return carbon;
      if (j >= 1 && (s === 0 || s === 2)) return darkRecess;
      return paint;
    },
  }));
  // Cleanly contoured twin racing hood pinstripes following curved deckY + crown (zero clipping)
  for (const sx of [-0.28, 0.28]) {
    const stripeRows = [1.98, 1.65, 1.32, 0.98, 0.64].map((z) => {
      const y = deckY(z) + 0.022;
      return [[sx - 0.030, y, z], [sx + 0.030, y, z]];
    });
    paintParts.push(buildSurfacePatch(stripeRows, accent, { flip: true }));
  }

  // Curved raked GT windscreen
  const wsRows = [];
  for (let i = 0; i <= 2; i++) {
    const t = i / 2;
    const z = 0.59 + (0.04 - 0.59) * t;
    const y = 0.784 + (1.172 - 0.784) * t + Math.sin(t * Math.PI) * 0.015;
    const hw = 0.675 + (0.505 - 0.675) * t;
    const bow = 0.048 * (1 - t * 0.25);
    wsRows.push([[-hw, y, z + 0.008], [0, y + 0.014, z + bow], [hw, y, z + 0.008]]);
  }
  glassParts.push(buildSurfacePatch(wsRows, glassTint, { flip: true }));

  // Sloped fastback rear glass between crimson C-pillars (cleanly offset above cab backing, zero z-fighting)
  const rearGlassRows = [];
  for (let i = 0; i <= 3; i++) {
    const t = i / 3;
    const z = -0.62 + (-1.78 - -0.62) * t;
    const y = 1.188 + (0.850 - 1.188) * t + Math.sin(t * Math.PI) * 0.014;
    const hw = 0.48 + (0.58 - 0.48) * t;
    const crown = 0.022 * (1 - t * 0.55);
    rearGlassRows.push([
      [-hw, y, z - 0.018],
      [-hw * 0.52, y + crown * 0.78, z - 0.026],
      [0, y + crown, z - 0.030],
      [hw * 0.52, y + crown * 0.78, z - 0.026],
      [hw, y, z - 0.018],
    ]);
  }
  glassParts.push(buildSurfacePatch(rearGlassRows, glassTint, { flip: true }));

  // Teardrop side windows + slim black B-pillar
  const sideWinRows = [];
  for (const f of [0.05, 0.94]) {
    const zF = 0.48 + (0.06 - 0.48) * f;
    const zR = -1.32 + (-0.66 - -1.32) * f;
    const x = 0.795 + (0.565 - 0.795) * f + 0.010;
    const y = 0.795 + (1.170 - 0.795) * f;
    sideWinRows.push([[x, y, zF], [x, y + 0.006, -0.28], [x, y - 0.004, zR]]);
  }
  glassParts.push(buildSurfacePatch(sideWinRows, glassTint, { mirrorX: true, flip: true }));
  trimParts.push(buildSurfacePatch([
    [[0.808, 0.80, -0.34], [0.808, 0.80, -0.40]],
    [[0.578, 1.172, -0.38], [0.578, 1.172, -0.44]],
  ], carbon, { mirrorX: true, flip: true }));

  // 3. FRONT GT3 SPLITTER, GRILLE MOUTH, FLUSH HOOD VENT & RECESSED SWEPT LED HEADLIGHTS
  trimParts.push(buildLoftGeo([
    { z: 2.30, pts: [[0.80, 0.125], [0.84, 0.155], [0, 0.16]] },
    { z: 2.08, pts: [[0.95, 0.125], [0.98, 0.155], [0, 0.16]] },
    { z: 1.88, pts: [[0.95, 0.13], [0.98, 0.155], [0, 0.16]] },
  ], { color: carbon, creaseCos: 0.45 }));
  trimParts.push({ box: [1.18, 0.17, 0.05], color: darkRecess, py: 0.27, pz: 2.18 });
  trimParts.push({ box: [0.44, 0.018, 0.34], color: darkRecess, py: 0.742, pz: 1.32, rx: 0.14 }); // Flush hood vent
  for (const s of [-1, 1]) {
    trimParts.push({ box: [0.06, 0.022, 0.22], color: carbon, px: s * 0.872, py: 0.245, pz: 2.02, rz: s * 0.20 });
  }
  // Symmetric LED headlights, beam glows, amber indicators & centered plates are added by car-fx.js.

  // 4. SWAN-NECK GT3 CARBON REAR WING, FULL-WIDTH LED TAIL BLADE, DIFFUSER & TWIN EXHAUST
  trimParts.push(buildLoftGeo([
    { z: -1.94, pts: [[0.94, 1.07], [0.94, 1.105], [0, 1.12]] },
    { z: -2.28, pts: [[0.94, 1.115], [0.94, 1.15], [0, 1.165]] },
  ], { color: carbon, creaseCos: 0.45 }));
  for (const s of [-1, 1]) {
    trimParts.push({ box: [0.036, 0.32, 0.20], color: carbon, px: s * 0.42, py: 0.95, pz: -2.02, rx: -0.20 });
    trimParts.push({ box: [0.024, 0.25, 0.44], color: carbon, px: s * 0.955, py: 1.09, pz: -2.12 });
    paintParts.push({ box: [0.012, 0.19, 0.36], color: accent, px: s * 0.970, py: 1.09, pz: -2.12 });
    addExhaustTip(trimParts, s * 0.38, 0.21, -2.14, 0.042, 0.16);
  }
  trimParts.push({ box: [1.50, 0.18, 0.12], color: darkRecess, py: 0.24, pz: -2.14 });
  for (const fx of [-0.50, -0.20, 0.20, 0.50]) {
    trimParts.push({ box: [0.024, 0.14, 0.16], color: carbon, px: fx, py: 0.21, pz: -2.16 });
  }
  trimParts.push({ box: [1.64, 0.14, 0.05], color: darkRecess, py: 0.66, pz: -2.17 });
  // Symmetric tail/brake pairs, rear amber indicators, mirrors & plates are added by car-fx.js.

  return {
    parts: paintParts, trimParts, glassParts, glowParts, brakeParts,
    wheelStyle: 'sport',
    wheelXFront: 0.835, wheelXRear: 0.845,
    wheelZFront: ZF, wheelZRear: ZR,
    wheelYFront: YF, wheelYRear: YR,
  };
}
