// Rival 2: Dart 240 — modern open-wheel formula racer (nose cone, halo, undercut sidepods,
// exposed double wishbones, multi-element front & rear wings with endplates, <= 4,000 tris).
import * as THREE from 'three';
import { addExhaustTip, buildLoftGeo, buildSurfacePatch } from './car-loft.js';

const ZF = 1.62;
const ZR = -1.42;
const YF = 0.315;
const YR = 0.35;

function addStrut(target, x0, y0, z0, x1, y1, z1, r, col) {
  const p0 = new THREE.Vector3(x0, y0, z0);
  const p1 = new THREE.Vector3(x1, y1, z1);
  const dir = p1.clone().sub(p0);
  const len = dir.length();
  if (len < 1e-4) return;
  const geo = new THREE.CylinderGeometry(r, r, len, 6);
  const mid = p0.clone().add(p1).multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  const e = new THREE.Euler().setFromQuaternion(q);
  target.push({ geo, color: col, px: mid.x, py: mid.y, pz: mid.z, rx: e.x, ry: e.y, rz: e.z });
}

export function buildDartParts(spec) {
  const paint = new THREE.Color(spec.color || '#2563EB').getHex();
  const accent = new THREE.Color(spec.accent || '#F8FAFC').getHex();
  const carbon = 0x161a22;
  const darkRecess = 0x0b0e14;
  const glassTint = 0x0e1824;
  const paintParts = [];
  const trimParts = [];
  const glassParts = [];
  const glowParts = [];
  const brakeParts = [];

  // 1. SCULPTED TAPERED MONOCOQUE, SLOPED NOSE CONE & AIRBOX ENGINE COVER
  const monoStations = [
    { z: 2.38, pts: [[0, 0.21], [0.09, 0.22], [0.10, 0.27], [0.06, 0.30], [0, 0.31]] },
    { z: 1.95, pts: [[0, 0.22], [0.15, 0.24], [0.16, 0.36], [0.10, 0.42], [0, 0.435]] },
    { z: 1.32, pts: [[0, 0.19], [0.22, 0.22], [0.24, 0.48], [0.18, 0.56], [0, 0.58]] },
    { z: 0.72, pts: [[0, 0.17], [0.28, 0.20], [0.31, 0.54], [0.24, 0.62], [0, 0.64]] },
    { z: 0.22, pts: [[0, 0.16], [0.30, 0.19], [0.32, 0.56], [0.27, 0.62], [0, 0.56]] }, // Cockpit depression
    { z: -0.26, pts: [[0, 0.16], [0.29, 0.19], [0.30, 0.64], [0.15, 0.94], [0, 0.97]] }, // Tall airbox roll-hoop
    { z: -0.88, pts: [[0, 0.17], [0.26, 0.20], [0.25, 0.60], [0.11, 0.80], [0, 0.83]] },
    { z: -1.48, pts: [[0, 0.19], [0.19, 0.22], [0.17, 0.48], [0.08, 0.62], [0, 0.64]] },
    { z: -1.94, pts: [[0, 0.22], [0.11, 0.24], [0.10, 0.40], [0.05, 0.46], [0, 0.47]] },
  ];
  paintParts.push(buildLoftGeo(monoStations, {
    creaseCos: 0.45,
    frontCapColor: accent,
    rearCapColor: carbon,
    colorFn: (s, j, xMid, yMid, zMid) => {
      if (j === 0) return carbon;
      if (j === 3 && zMid > 0.72) return accent; // Crisp white top nose stripe
      if (j === 3 && zMid < -0.22 && zMid > -1.45) return accent; // White airbox spine
      return paint;
    },
  }));
  // Dark overhead airbox intake mouth & slim carbon dorsal shark fin on engine cover
  trimParts.push({ box: [0.16, 0.14, 0.08], color: darkRecess, py: 0.88, pz: -0.22 });
  paintParts.push(buildSurfacePatch([
    [[0.016, 0.95, -0.34], [0.016, 0.63, -1.66]],
    [[0.016, 0.84, -0.34], [0.016, 0.48, -1.66]],
  ], paint, { mirrorX: true, flip: true }));

  // 2. CURVED HALO COCKPIT PROTECTION HOOP + DRIVER HELMET & REFLECTIVE VISOR
  addStrut(trimParts, 0, 0.62, 0.64, 0, 0.86, 0.44, 0.022, carbon); // Center Halo front post
  for (const s of [-1, 1]) {
    addStrut(trimParts, 0, 0.86, 0.44, s * 0.22, 0.855, 0.24, 0.024, carbon);
    addStrut(trimParts, s * 0.22, 0.855, 0.24, s * 0.26, 0.82, -0.02, 0.024, carbon);
    addStrut(trimParts, s * 0.26, 0.82, -0.02, s * 0.25, 0.69, -0.24, 0.024, carbon);
  }
  // Cockpit dark surround & driver racing helmet with dark reflective visor
  trimParts.push({ box: [0.42, 0.10, 0.74], color: darkRecess, py: 0.58, pz: 0.14 });
  const helmetGeo = new THREE.SphereGeometry(0.145, 10, 8);
  paintParts.push({ geo: helmetGeo, color: accent, py: 0.71, pz: 0.05 });
  const visorGeo = new THREE.CylinderGeometry(0.148, 0.148, 0.068, 10, 1, true, -0.95, 1.9);
  glassParts.push({ geo: visorGeo, color: glassTint, py: 0.72, pz: 0.055 });

  // 3. SCULPTED UNDERCUT SIDEPODS (Coke-bottle taper) + CARBON FLOOR PLANK & DIFFUSER
  for (const s of [-1, 1]) {
    const podStations = [
      { z: 0.58, pts: [[0.24, 0.18], [0.70, 0.24], [0.74, 0.46], [0.64, 0.56], [0.27, 0.56]] },
      { z: 0.16, pts: [[0.24, 0.17], [0.73, 0.22], [0.77, 0.44], [0.65, 0.55], [0.27, 0.55]] },
      { z: -0.42, pts: [[0.22, 0.17], [0.64, 0.21], [0.66, 0.40], [0.52, 0.50], [0.24, 0.52]] },
      { z: -0.98, pts: [[0.18, 0.18], [0.42, 0.21], [0.42, 0.36], [0.32, 0.44], [0.19, 0.46]] },
      { z: -1.42, pts: [[0.14, 0.20], [0.24, 0.22], [0.24, 0.32], [0.18, 0.38], [0.14, 0.40]] },
    ].map((st) => ({ z: st.z, pts: st.pts.map(([x, y]) => [x * s, y]) }));
    // Mirror winding cleanly by using buildLoftGeo once with mirror: true on +X only!
    if (s > 0) {
      paintParts.push(buildLoftGeo(podStations, {
        mirror: true,
        creaseCos: 0.45,
        frontCapColor: darkRecess,
        rearCapColor: carbon,
        colorFn: (idx, j) => (j === 2 ? paint : (j === 3 ? accent : paint)),
      }));
    }
    // Carbon sidepod radiator mouth lip (symmetric mirrors, lamps & indicators added by car-fx.js)
    trimParts.push({ box: [0.38, 0.20, 0.06], color: darkRecess, px: s * 0.50, py: 0.41, pz: 0.59 });
  }
  // Stepped carbon floor plank (tucked cleanly inside rear tyre inner track) + wide mid-body sidepod floor planks
  trimParts.push({ box: [1.10, 0.036, 2.52], color: carbon, py: 0.145, pz: -0.30 });
  trimParts.push({ box: [1.48, 0.034, 1.56], color: carbon, py: 0.145, pz: -0.10 });
  trimParts.push({ box: [0.84, 0.16, 0.30], color: darkRecess, py: 0.22, pz: -1.86, rx: 0.22 });

  // 4. EXPOSED DOUBLE-WISHBONE CARBON SUSPENSION ARMS (FRONT & REAR)
  for (const s of [-1, 1]) {
    // Front upper & lower V-wishbones + pushrod
    addStrut(trimParts, s * 0.18, 0.44, 1.72, s * 0.78, 0.36, ZF, 0.015, carbon);
    addStrut(trimParts, s * 0.20, 0.44, 1.38, s * 0.78, 0.36, ZF, 0.015, carbon);
    addStrut(trimParts, s * 0.18, 0.24, 1.70, s * 0.78, 0.27, ZF, 0.016, carbon);
    addStrut(trimParts, s * 0.20, 0.24, 1.38, s * 0.78, 0.27, ZF, 0.016, carbon);
    // Rear upper & lower wishbones
    addStrut(trimParts, s * 0.18, 0.46, -1.24, s * 0.74, 0.40, ZR, 0.016, carbon);
    addStrut(trimParts, s * 0.16, 0.44, -1.62, s * 0.74, 0.40, ZR, 0.016, carbon);
    addStrut(trimParts, s * 0.18, 0.24, -1.24, s * 0.74, 0.28, ZR, 0.017, carbon);
    addStrut(trimParts, s * 0.16, 0.24, -1.62, s * 0.74, 0.28, ZR, 0.017, carbon);
  }

  // 5. MULTI-ELEMENT FRONT WING WITH SHAPED ENDPLATES
  trimParts.push(buildLoftGeo([
    { z: 2.48, pts: [[0.92, 0.13], [0.94, 0.155], [0, 0.17]] },
    { z: 2.12, pts: [[0.95, 0.14], [0.95, 0.175], [0, 0.185]] },
  ], { color: carbon, creaseCos: 0.45 }));
  paintParts.push(buildLoftGeo([
    { z: 2.30, pts: [[0.90, 0.19], [0.92, 0.215], [0, 0.21]] },
    { z: 2.08, pts: [[0.92, 0.25], [0.92, 0.275], [0, 0.23]] },
  ], { color: paint, creaseCos: 0.45 }));
  for (const s of [-1, 1]) {
    trimParts.push({ box: [0.032, 0.16, 0.24], color: carbon, px: s * 0.10, py: 0.22, pz: 2.24 }); // Nose wing pylons
    paintParts.push({ box: [0.028, 0.25, 0.46], color: accent, px: s * 0.96, py: 0.23, pz: 2.26 }); // Endplates
    trimParts.push({ box: [0.09, 0.025, 0.44], color: carbon, px: s * 0.93, py: 0.125, pz: 2.26 }); // Footplate
  }

  // 6. DUAL-PLANE FORMULA REAR WING WITH CURVED ENDPLATES, RAIN LIGHT & EXHAUST
  trimParts.push(buildLoftGeo([
    { z: -1.86, pts: [[0.64, 0.88], [0.64, 0.915], [0, 0.925]] },
    { z: -2.20, pts: [[0.64, 0.94], [0.64, 0.975], [0, 0.985]] },
  ], { color: carbon, creaseCos: 0.45 }));
  paintParts.push(buildLoftGeo([
    { z: -2.02, pts: [[0.63, 1.00], [0.63, 1.028], [0, 1.032]] },
    { z: -2.22, pts: [[0.63, 1.07], [0.63, 1.095], [0, 1.10]] },
  ], { color: accent, creaseCos: 0.45 }));
  trimParts.push({ box: [0.042, 0.54, 0.24], color: carbon, py: 0.68, pz: -1.96, rx: -0.14 }); // Central swan pillar
  for (const s of [-1, 1]) {
    paintParts.push({ box: [0.028, 0.54, 0.44], color: paint, px: s * 0.655, py: 0.87, pz: -2.04 });
    paintParts.push({ box: [0.012, 0.36, 0.34], color: accent, px: s * 0.672, py: 0.91, pz: -2.04 });
  }
  addExhaustTip(trimParts, 0, 0.42, -1.98, 0.052, 0.16);
  brakeParts.push({ box: [0.085, 0.16, 0.04], color: 0xffffff, py: 0.28, pz: -2.02 }); // Central FIA rain light
  // Symmetric rear wing & pod tail/brake lamps, amber indicators, headlamps & plates added by car-fx.js.

  return {
    parts: paintParts, trimParts, glassParts, glowParts, brakeParts,
    wheelStyle: 'formula',
    wheelXFront: 0.85, wheelXRear: 0.83,
    wheelZFront: ZF, wheelZRear: ZR,
    wheelYFront: YF, wheelYRear: YR,
  };
}
