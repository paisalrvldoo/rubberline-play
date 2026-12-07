// Rival 3: Manta Proto — ultra-low Le Mans LMP prototype (arched fender pontoons, fighter-jet bubble canopy,
// prominent dorsal shark fin, dual-plane LMP rear wing, vertical endurance LEDs, <= 4,000 tris).
import * as THREE from 'three';
import { addExhaustTip, buildLoftGeo, buildSurfacePatch } from './car-loft.js';

const ZF = 1.44;
const ZR = -1.38;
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

export function buildMantaParts(spec) {
  const paint = new THREE.Color(spec.color || '#334155').getHex();
  const accent = new THREE.Color(spec.accent || '#FF453A').getHex();
  const carbon = 0x141820;
  const darkRecess = 0x0a0d13;
  const glassTint = 0x0e1a28;
  const paintParts = [];
  const trimParts = [];
  const glassParts = [];
  const glowParts = [];
  const brakeParts = [];

  // 1. CENTRAL LOW LMP CHASSIS TUB + DIPPED NOSE BRIDGE & UNDERBODY CARBON SPLITTER FLOOR
  const tubStations = [
    { z: 2.32, pts: [[0, 0.14], [0.54, 0.15], [0.52, 0.24], [0.36, 0.34], [0, 0.36]] },
    { z: 1.75, pts: [[0, 0.14], [0.56, 0.15], [0.54, 0.36], [0.44, 0.47], [0, 0.49]] },
    { z: 1.00, pts: [[0, 0.14], [0.58, 0.15], [0.56, 0.48], [0.48, 0.56], [0, 0.58]] },
    { z: 0.00, pts: [[0, 0.14], [0.64, 0.15], [0.62, 0.50], [0.52, 0.58], [0, 0.60]] },
    { z: -1.10, pts: [[0, 0.14], [0.62, 0.15], [0.60, 0.52], [0.50, 0.62], [0, 0.64]] },
    { z: -2.24, pts: [[0, 0.18], [0.58, 0.20], [0.56, 0.52], [0.48, 0.58], [0, 0.60]] },
  ];
  paintParts.push(buildLoftGeo(tubStations, {
    creaseCos: 0.52,
    frontCapColor: carbon,
    rearCapColor: darkRecess,
    colorFn: (s, j, xMid, yMid, zMid) => {
      if (j === 0) return carbon;
      if (j === 3 && zMid > 0.95) return accent; // Crisp crimson center nose accent
      return paint;
    },
  }));
  // Clean sculpted carbon LMP underbody floor (tucked cleanly inside wheel tracks + distinct front splitter & sidepod sills)
  trimParts.push({ box: [1.32, 0.036, 4.38], color: carbon, py: 0.135, pz: 0.0 });
  trimParts.push({ box: [1.84, 0.032, 0.42], color: carbon, py: 0.132, pz: 2.04 }); // Front LMP splitter
  trimParts.push({ box: [1.84, 0.032, 0.44], color: carbon, py: 0.135, pz: -2.02 }); // Rear diffuser floor
  for (const s of [-1, 1]) {
    trimParts.push({ box: [0.34, 0.034, 1.88], color: carbon, px: s * 0.80, py: 0.135, pz: -0.02 }); // Mid-body floor planks clear of tyres
  }

  // 2. TALL SCULPTED LEFT & RIGHT LMP FENDER PONTOONS WITH REAL CIRCULAR ARCH CUTOUTS
  const zPon = [
    2.24, 2.08, 1.80,
    1.68, 1.56, 1.44, 1.32, 1.18, 1.082,
    0.72, 0.08, -0.58, -1.004,
    -1.12, -1.26, -1.38, -1.50, -1.64, -1.756,
    -2.02, -2.24,
  ];
  const ponStations = zPon.map((z) => {
    const yArc = archCutY(z);
    const inArch = yArc > 0.15;
    const yBot = inArch ? yArc : 0.15;
    const fPeak = Math.exp(-Math.pow((z - ZF) / 0.54, 2));
    const rPeak = Math.exp(-Math.pow((z - ZR) / 0.58, 2));
    const yTop = 0.54 + fPeak * 0.205 + rPeak * 0.235; // High arched fenders dipping into waist channel!
    const wOut = z > 1.85 ? 0.96 - ((z - 1.85) / 0.40) * 0.12 : (z < -1.85 ? 0.97 - ((-1.85 - z) / 0.40) * 0.09 : 0.98);
    const xIn = z > 0.72 || z < -0.95 ? 0.48 : 0.56;
    const yMid = Math.max(yBot + 0.02, Math.min(yTop - 0.05, 0.46));
    return {
      z,
      pts: [
        [inArch ? wOut - 0.16 : xIn, yBot],
        [wOut - 0.02, yBot + 0.015],
        [wOut + 0.012, yMid],
        [wOut - 0.05, yTop - 0.02],
        [(xIn + wOut) * 0.52, yTop + 0.016],
        [xIn, yTop - 0.04],
      ],
    };
  });
  paintParts.push(buildLoftGeo(ponStations, {
    mirror: true,
    creaseCos: 0.48,
    frontCapColor: paint,
    rearCapColor: darkRecess,
    colorFn: (s, j, xMid, yMid, zMid) => {
      if (j === 0) return darkRecess;
      if (j === 3 && zMid < 0.80 && zMid > -0.85) return accent; // Crimson sidepod crease stripe
      return paint;
    },
  }));

  // Wheel-well inner dark drums + front fender aero louvers + sidepod intake vents
  for (const [zA, yA, rA] of [[ZF, YF, RF], [ZR, YR, RR]]) {
    const tub = new THREE.CylinderGeometry(rA + 0.008, rA + 0.008, 1.66, 10, 1, false, 0, Math.PI);
    tub.rotateZ(Math.PI / 2);
    tub.rotateX(Math.PI / 2);
    trimParts.push({ geo: tub, color: darkRecess, py: yA, pz: zA });
  }
  for (const s of [-1, 1]) {
    trimParts.push({ box: [0.22, 0.02, 0.30], color: darkRecess, px: s * 0.75, py: 0.73, pz: 1.32 }); // Front fender louver
    trimParts.push({ box: [0.30, 0.22, 0.08], color: darkRecess, px: s * 0.76, py: 0.36, pz: -0.58 }); // Rear sidepod intake
  }
  // Symmetric LMP endurance LED headlights, beams, amber indicators, mirrors & centered plates added by car-fx.js.

  // 3. NARROW TEARDROP FIGHTER-JET BUBBLE CANOPY + CURVED WRAP-AROUND GLASS + ROOF SNORKEL
  const canopyStations = [
    { z: 0.94, pts: [[0.46, 0.56], [0.40, 0.62], [0.20, 0.66], [0, 0.67]] },
    { z: 0.36, pts: [[0.50, 0.58], [0.40, 0.96], [0.22, 1.04], [0, 1.06]] },
    { z: -0.34, pts: [[0.48, 0.60], [0.37, 0.98], [0.20, 1.05], [0, 1.07]] },
    { z: -1.16, pts: [[0.44, 0.62], [0.26, 0.78], [0.12, 0.84], [0, 0.85]] },
  ];
  paintParts.push(buildLoftGeo(canopyStations, {
    creaseCos: 0.42,
    capFront: false,
    capRear: false,
    colorFn: (s, j) => (j >= 1 && s === 0 ? darkRecess : (j === 2 && s === 1 ? carbon : paint)),
  }));
  // Wrap-around fighter-jet curved windscreen glass + teardrop side canopy windows
  const wsRows = [];
  for (let i = 0; i <= 2; i++) {
    const t = i / 2;
    const z = 0.91 + (0.36 - 0.91) * t;
    const y = 0.62 + (1.03 - 0.62) * t + Math.sin(t * Math.PI) * 0.025;
    const hw = 0.41 + (0.34 - 0.41) * t;
    const bow = 0.075 * (1 - t * 0.3);
    wsRows.push([[-hw, y, z + 0.012], [0, y + 0.016, z + bow], [hw, y, z + 0.012]]);
  }
  glassParts.push(buildSurfacePatch(wsRows, glassTint, { flip: true }));
  glassParts.push(buildSurfacePatch([
    [[0.49, 0.62, 0.42], [0.47, 0.64, -0.42]],
    [[0.40, 0.96, 0.24], [0.37, 0.97, -0.34]],
  ], glassTint, { mirrorX: true, flip: true }));
  // Overhead carbon roof airbox snorkel scoop
  trimParts.push({ box: [0.16, 0.11, 0.38], color: carbon, py: 1.09, pz: -0.38 });
  trimParts.push({ box: [0.12, 0.07, 0.04], color: darkRecess, py: 1.10, pz: -0.18 });

  // 4. SIGNATURE TALL LMP DORSAL SHARK FIN + DUAL-PLANE REAR WING + FULL-WIDTH LED TAIL BLADE
  paintParts.push(buildLoftGeo([
    { z: -0.44, pts: [[0.022, 0.80], [0.022, 1.09], [0, 1.10]] },
    { z: -1.16, pts: [[0.022, 0.72], [0.022, 1.07], [0, 1.08]] },
    { z: -2.10, pts: [[0.022, 0.60], [0.022, 1.00], [0, 1.01]] },
  ], { color: accent, creaseCos: 0.55 }));
  // Low wide LMP dual-plane rear wing with tall sculpted endplates
  trimParts.push(buildLoftGeo([
    { z: -1.94, pts: [[0.97, 0.96], [0.97, 1.00], [0, 1.01]] },
    { z: -2.30, pts: [[0.97, 1.02], [0.97, 1.055], [0, 1.065]] },
  ], { color: carbon, creaseCos: 0.45 }));
  paintParts.push(buildLoftGeo([
    { z: -2.14, pts: [[0.96, 1.07], [0.96, 1.098], [0, 1.105]] },
    { z: -2.32, pts: [[0.96, 1.125], [0.96, 1.15], [0, 1.155]] },
  ], { color: accent, creaseCos: 0.45 }));
  for (const s of [-1, 1]) {
    trimParts.push({ box: [0.036, 0.42, 0.24], color: carbon, px: s * 0.34, py: 0.80, pz: -2.06 });
    trimParts.push({ box: [0.028, 0.48, 0.50], color: carbon, px: s * 0.985, py: 0.92, pz: -2.12 });
    paintParts.push({ box: [0.012, 0.32, 0.38], color: accent, px: s * 1.002, py: 0.96, pz: -2.12 });
  }
  // Multi-channel carbon rear diffuser, full-width endurance LED tail blade & central FIA rain light
  trimParts.push({ box: [1.62, 0.20, 0.16], color: darkRecess, py: 0.24, pz: -2.22 });
  for (const fx of [-0.56, -0.24, 0.24, 0.56]) {
    trimParts.push({ box: [0.026, 0.16, 0.20], color: carbon, px: fx, py: 0.21, pz: -2.24 });
  }
  addExhaustTip(trimParts, 0, 0.44, -2.22, 0.055, 0.16);
  brakeParts.push({ box: [0.08, 0.14, 0.036], color: 0xffffff, py: 0.28, pz: -2.28 }); // Central FIA rain light
  // Symmetric tail/brake light pairs & rear amber indicators added by car-fx.js.

  return {
    parts: paintParts, trimParts, glassParts, glowParts, brakeParts,
    wheelStyle: 'sport',
    wheelXFront: 0.84, wheelXRear: 0.85,
    wheelZFront: ZF, wheelZRear: ZR,
    wheelYFront: YF, wheelYRear: YR,
  };
}
