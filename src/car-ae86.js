// Hero AE86 3-door fastback coupe: smooth lofted automotive body, seamless tumblehome greenhouse,
// curved reflective glass, real wheel-arch cutouts + flares, panda two-tone clearcoat, pop-up pods.
import * as THREE from 'three';
import {
  addExhaustTip,
  buildLoftGeo,
  buildSurfacePatch,
  makeArchFlare,
  makeRoundedPart,
} from './car-loft.js';

const ZF = 1.22;  // Front axle (+Z), wheelbase = 2.40m of 4.20m length
const ZR = -1.18; // Rear axle (-Z)
const YF = 0.318;
const YR = 0.326;
const RF = 0.348; // Front arch cutout radius (tyre R=0.318 -> tight 3.0cm arch fill)
const RR = 0.358; // Rear arch cutout radius (tyre R=0.326 -> tight 3.2cm arch fill)

function archCutY(z) {
  const df = Math.abs(z - ZF);
  if (df < RF) return YF + Math.sqrt(RF * RF - df * df);
  const dr = Math.abs(z - ZR);
  if (dr < RR) return YR + Math.sqrt(RR * RR - dr * dr);
  return 0;
}

function planHalfWidth(z) {
  if (z > 1.56) {
    const t = Math.min(1, (z - 1.56) / 0.54);
    return 0.875 - 0.082 * t * t;
  }
  if (z < -1.56) {
    const t = Math.min(1, (-1.56 - z) / 0.54);
    return 0.88 - 0.068 * t * t;
  }
  const fSwell = Math.exp(-Math.pow((z - ZF) / 0.42, 2)) * 0.022;
  const rSwell = Math.exp(-Math.pow((z - ZR) / 0.45, 2)) * 0.028;
  return 0.865 + fSwell + rSwell;
}

function deckHeight(z) {
  // Classic 80s wedge hood clearing front arch cleanly (y=0.715 over ZF=1.22 -> y=0.555 at nose)
  if (z >= 0.62) {
    if (z <= 1.90) {
      const t = (z - 0.62) / (1.90 - 0.62);
      return 0.768 - 0.115 * t - 0.095 * t * t;
    }
    const nt = (z - 1.90) / 0.19;
    return 0.558 - 0.14 * nt * nt;
  }
  const rt = Math.max(0, Math.min(1, (0.62 - z) / 2.70));
  return 0.768 + 0.036 * rt;
}

export function buildAe86Parts(spec) {
  const white = 0xf8fafd;
  const glossBlack = 0x05070b;
  const trimBlack = 0x11141b;
  const darkRecess = 0x090c12;
  const bumperCharcoal = 0x3b3f47;
  const bumperHighlight = 0x626875;
  const bumperCornerHi = 0x4b505c;
  const bumperUnderside = 0x262930;
  const valanceCharcoal = 0x2d3138;
  const glassTint = 0x101c2a;
  const paintParts = [];
  const trimParts = [];
  const glassParts = [];
  const glowParts = [];
  const brakeParts = [];

  // 1. SMOOTH LOFTED LOWER BODY SHELL (z = +2.09 -> -2.075) WITH ROUNDED PROFILE & CLEAN ARCH CUTOUTS
  const zStations = [
    2.09, 2.05, 1.99, 1.91, 1.80, 1.67, 1.572, 1.564,
    1.51, 1.43, 1.33, 1.22, 1.11, 1.01, 0.93, 0.876, 0.866,
    0.64, 0.34, 0.0, -0.34, -0.68, -0.816, -0.826,
    -0.88, -0.96, -1.07, -1.18, -1.29, -1.40, -1.48, -1.528, -1.542,
    -1.66, -1.78, -1.90, -2.00, -2.072,
  ];

  const stations = zStations.map((z) => {
    const w = planHalfWidth(z);
    const yTop = deckHeight(z);
    const yArc = archCutY(z);
    const inArch = yArc > 0.19;
    const rearQuarter = z <= -1.54;
    // Behind rear wheel arch, body shell ends cleanly at bumper top y=0.436 (no stair steps or bumper overlap)
    const yBot = inArch ? yArc : (rearQuarter ? 0.436 : (z > 1.86 ? 0.21 : 0.18));
    const ySill = inArch
      ? Math.min(yTop - 0.11, yBot + 0.010)
      : (rearQuarter ? 0.440 : Math.min(yTop - 0.11, yBot + 0.055));
    const yPanda = inArch
      ? Math.max(ySill + 0.010, 0.355)
      : (rearQuarter ? 0.446 : Math.max(ySill + 0.02, 0.355));
    const yLowMid = Math.max(yPanda + 0.015, Math.min(yTop - 0.085, 0.495));
    const yMid = Math.max(yLowMid + 0.015, Math.min(yTop - 0.058, 0.595));
    const yUpMid = Math.max(yMid + 0.015, yTop - 0.036);
    const yShldr = Math.max(yUpMid + 0.010, yTop - 0.014);
    const flare = inArch ? 0.020 : 0;
    const wDeck = z > 0.62 ? w * 0.845 : (z < -1.88 ? w * 0.855 : 0.775);
    const crown = z > 0.62 ? 0.028 : 0.018;
    const xBotIn = rearQuarter ? w - 0.08 : (inArch ? w - 0.15 : w - 0.12);
    const xBotOut = rearQuarter ? w - 0.004 : w - 0.042 + flare;
    const xSill = rearQuarter ? w + 0.006 : w - 0.008 + flare;
    const xPanda = rearQuarter ? w + 0.012 : w + 0.005 + flare;
    return {
      z,
      pts: [
        [xBotIn, yBot],
        [xBotOut, rearQuarter ? yBot : yBot + 0.008],
        [xSill, ySill],
        [xPanda, yPanda],
        [w + 0.017 + flare * 0.65, yLowMid],
        [w + 0.019 + flare * 0.35, yMid],
        [w + 0.004, yUpMid],
        [w - 0.016, yShldr],
        [wDeck, yTop],
        [wDeck * 0.52, yTop + crown * 0.70],
        [0, yTop + crown],
      ],
    };
  });

  paintParts.push(buildLoftGeo(stations, {
    creaseCos: 0.58,
    frontCapColor: trimBlack,
    rearCapColor: darkRecess,
    colorFn: (s, j, xMid, yMid, zMid) => {
      if (j === 0) return darkRecess;
      if (zMid > 1.91) return glossBlack;
      if (j >= 8 && zMid > 0.63 && zMid < 1.91) return glossBlack; // Gloss clearcoat panda black bonnet
      // Behind rear arch, side quarter panel stays seamless panda white down to the bumper line (zero stair steps)
      if (zMid <= -1.535) return white;
      // Between wheels & ahead of front arch: crisp horizontal panda sill split at y=0.355 (tucked inside arch flares)
      if (j <= 2 && yMid < 0.365) return glossBlack;
      return white;
    },
  }));

  // 2. SCULPTED WHEEL-ARCH FLARES (18 segs), WHEEL TUBS & SUBTLE HOOD POWER CREASES
  for (const [zA, yA, rA, xFl] of [[ZF, YF, RF, 0.876], [ZR, YR, RR, 0.896]]) {
    trimParts.push(makeArchFlare(zA, yA, rA - 0.004, rA + 0.040, xFl, 0.040, trimBlack, 18));
    const tub = new THREE.CylinderGeometry(rA + 0.008, rA + 0.008, 1.50, 16, 1, false, 0, Math.PI);
    tub.rotateZ(Math.PI / 2);
    tub.rotateX(Math.PI / 2);
    trimParts.push({ geo: tub, color: darkRecess, py: yA, pz: zA });
  }
  trimParts.push({ box: [1.50, 0.04, 3.84], color: darkRecess, py: 0.165, pz: 0.0 });
  // Subtle sculpted twin hood power-bulge creases (glossy clearcoat black in paintParts for crisp specular highlights)
  for (const s of [-1, 1]) {
    paintParts.push(buildSurfacePatch([
      [[s * 0.24, deckHeight(1.86) + 0.021, 1.86], [s * 0.30, deckHeight(1.86) + 0.015, 1.86]],
      [[s * 0.30, deckHeight(1.26) + 0.025, 1.26], [s * 0.38, deckHeight(1.26) + 0.018, 1.26]],
      [[s * 0.36, deckHeight(0.68) + 0.025, 0.68], [s * 0.44, deckHeight(0.68) + 0.018, 0.68]],
    ], glossBlack, { flip: s > 0 }));
  }

  // 3. SEAMLESS TAPERED GREENHOUSE LOFT (low roofline, smooth cant-rail curve, thin A/B/C pillars, clearcoat black roof)
  const cabStations = [
    { z: 0.62, pts: [[0.768, 0.760], [0.752, 0.768], [0.56, 0.774], [0.30, 0.777], [0, 0.779]] },
    { z: 0.35, pts: [[0.770, 0.766], [0.668, 1.002], [0.50, 1.016], [0.26, 1.024], [0, 1.028]] },
    { z: 0.08, pts: [[0.772, 0.772], [0.585, 1.214], [0.46, 1.230], [0.24, 1.242], [0, 1.248]] },
    { z: -0.34, pts: [[0.778, 0.778], [0.585, 1.224], [0.46, 1.242], [0.24, 1.254], [0, 1.260]] },
    { z: -0.78, pts: [[0.784, 0.786], [0.574, 1.210], [0.45, 1.226], [0.23, 1.238], [0, 1.244]] },
    { z: -1.35, pts: [[0.787, 0.792], [0.674, 1.016], [0.52, 1.030], [0.28, 1.038], [0, 1.042]] },
    { z: -1.92, pts: [[0.790, 0.798], [0.772, 0.808], [0.56, 0.815], [0.30, 0.820], [0, 0.823]] },
  ];
  paintParts.push(buildLoftGeo(cabStations, {
    creaseCos: 0.50,
    capFront: false,
    capRear: false,
    colorFn: (s, j) => {
      if (j >= 1 && s >= 2 && s <= 3) return glossBlack; // Gloss clearcoat black panda roof
      if (j >= 1 && (s <= 1 || s >= 4)) return darkRecess; // Dark recess backing under windscreen & fastback hatch glass
      return white; // Thin crisp white A-pillars, cant rails & sweeping C-pillars
    },
  }));
  // Slim white A-pillar & sweeping C-pillar outer strips framing windscreen and rear hatch
  const makeFrameStrip = (z0, y0, x0Out, x0In, z1, y1, x1Out, x1In, col, flipOut) => {
    paintParts.push(buildSurfacePatch([
      [[x0Out, y0, z0], [x0In, y0 + 0.004, z0]],
      [[x1Out, y1, z1], [x1In, y1 + 0.004, z1]],
    ], col, { mirrorX: true, flip: flipOut }));
  };
  makeFrameStrip(0.62, 0.770, 0.754, 0.684, 0.08, 1.218, 0.588, 0.530, white, false);
  makeFrameStrip(-0.78, 1.214, 0.578, 0.502, -1.92, 0.812, 0.774, 0.654, white, false);

  // 4. SEPARATE CURVED GLOSSY TINTED GLASS PANELS (5x5 windscreen/hatch, 4x5 side glass, outward normals)
  // Front curved windscreen (flip: true -> outward normal +Y,+Z)
  const wsRows = [];
  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    const z = 0.59 + (0.10 - 0.59) * t;
    const y = 0.778 + (1.218 - 0.778) * t + Math.sin(t * Math.PI) * 0.015;
    const hw = 0.678 + (0.526 - 0.678) * t;
    const bow = 0.036 * (1 - t * 0.25);
    wsRows.push([
      [-hw, y, z + 0.008], [-hw * 0.52, y + 0.009, z + bow * 0.76],
      [0, y + 0.014, z + bow], [hw * 0.52, y + 0.009, z + bow * 0.76], [hw, y, z + 0.008],
    ]);
  }
  glassParts.push(buildSurfacePatch(wsRows, glassTint, { flip: true }));

  // Wide curved rear hatch glass (flip: true -> outward normal +Y,-Z)
  const hatchRows = [];
  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    const z = -0.80 + (-1.88 - -0.80) * t;
    const y = 1.214 + (0.818 - 1.214) * t + Math.sin(t * Math.PI) * 0.016;
    const hw = 0.502 + (0.650 - 0.502) * t;
    const bow = 0.025;
    hatchRows.push([
      [-hw, y, z - 0.006], [-hw * 0.52, y + 0.009, z - bow * 0.76],
      [0, y + 0.014, z - bow], [hw * 0.52, y + 0.009, z - bow * 0.76], [hw, y, z - 0.006],
    ]);
  }
  glassParts.push(buildSurfacePatch(hatchRows, glassTint, { flip: true }));

  // Flush tumblehome side windows (door + rear quarter glass following exact cabin flank plane)
  const sideX = (z, f) => {
    const xBot = z > -0.34 ? 0.772 + (0.778 - 0.772) * ((0.08 - z) / 0.42) : 0.782;
    const xTop = z > -0.34 ? 0.585 : 0.576;
    return xBot + (xTop - xBot) * f + 0.009;
  };
  const sideWinRows = [];
  for (const f of [0.04, 0.36, 0.68, 0.94]) {
    const zFront = 0.52 + (0.10 - 0.52) * f;
    const zRear = -1.48 + (-0.82 - -1.48) * f;
    const y = 0.776 + (1.214 - 0.776) * f;
    sideWinRows.push([
      [sideX(zFront, f), y, zFront],
      [sideX(0.08, f), y + 0.005 * f, 0.08],
      [sideX(-0.34, f), y + 0.006 * f, -0.34],
      [sideX(-0.82, f), y + 0.004 * f, -0.82],
      [sideX(zRear, f), y - 0.004, zRear],
    ]);
  }
  glassParts.push(buildSurfacePatch(sideWinRows, glassTint, { mirrorX: true, flip: true }));

  // Thin black A/B/C window trim weatherstrips framing windscreen, side glass, and rear hatch
  // Slim matte-black B-pillar divider + rear quarter mullion + upper roof drip-rail + window sill weatherstrip
  trimParts.push(buildSurfacePatch([
    [[sideX(-0.32, 0.0) + 0.005, 0.776, -0.31], [sideX(-0.37, 0.0) + 0.005, 0.776, -0.37]],
    [[sideX(-0.33, 0.98) + 0.005, 1.216, -0.32], [sideX(-0.38, 0.98) + 0.005, 1.216, -0.38]],
  ], trimBlack, { mirrorX: true, flip: true }));
  trimParts.push(buildSurfacePatch([
    [[0.781, 0.766, 0.52], [0.791, 0.784, -1.46]],
    [[0.774, 0.784, 0.50], [0.785, 0.800, -1.44]],
  ], trimBlack, { mirrorX: true, flip: true }));
  // Slim upper cant-rail window trim & front windscreen top/side gasket
  trimParts.push(buildSurfacePatch([
    [[0.594, 1.212, 0.08], [0.586, 1.216, -0.78]],
    [[0.584, 1.224, 0.08], [0.576, 1.226, -0.78]],
  ], trimBlack, { mirrorX: true, flip: true }));
  trimParts.push({ box: [1.07, 0.016, 0.022], color: trimBlack, py: 1.224, pz: 0.095 });
  // Thin black weatherstrip trim framing rear hatch glass (top, bottom, left/right borders)
  trimParts.push({ box: [1.02, 0.018, 0.024], color: trimBlack, py: 1.224, pz: -0.802 });
  trimParts.push({ box: [1.32, 0.020, 0.028], color: trimBlack, py: 0.824, pz: -1.888 });
  for (const s of [-1, 1]) {
    trimParts.push(buildSurfacePatch([
      [[s * 0.490, 1.220, -0.806], [s * 0.508, 1.220, -0.806]],
      [[s * 0.638, 0.824, -1.884], [s * 0.656, 0.824, -1.884]],
    ], trimBlack, { flip: s > 0 }));
    trimParts.push(buildSurfacePatch([
      [[s * 0.668, 0.780, 0.596], [s * 0.686, 0.780, 0.596]],
      [[s * 0.518, 1.220, 0.104], [s * 0.534, 1.220, 0.104]],
    ], trimBlack, { flip: s < 0 }));
  }

  // Twin front windscreen wipers flush on lower windscreen glass + rear hatch wiper + slim centered roof antenna
  for (const [wx, bx] of [[-0.44, -0.25], [0.06, 0.27]]) {
    trimParts.push({ box: [0.22, 0.010, 0.012], color: 0x0e1118, px: wx + 0.09, py: 0.806, pz: 0.592, rz: 0.08 });
    trimParts.push({ box: [0.34, 0.010, 0.014], color: 0x090c12, px: bx, py: 0.818, pz: 0.580, rz: 0.04 });
  }
  // Rear hatch wiper arm + blade resting neatly at base of hatch glass
  trimParts.push({ box: [0.014, 0.014, 0.024], color: 0x181d26, px: 0.0, py: 0.834, pz: -1.882 });
  trimParts.push({ box: [0.34, 0.010, 0.012], color: 0x0b0e14, px: 0.16, py: 0.844, pz: -1.855, rz: 0.06 });
  // Slim angled roof antenna mast (rear center for exact visual symmetry)
  trimParts.push({ box: [0.032, 0.018, 0.050], color: trimBlack, px: 0, py: 1.254, pz: -0.68 });
  const antGeo = new THREE.CylinderGeometry(0.003, 0.0055, 0.24, 6);
  antGeo.rotateX(-0.48);
  trimParts.push({ geo: antGeo, color: 0x2a303c, px: 0, py: 1.355, pz: -0.735 });

  // 5. SCULPTED ROUNDED FRONT BUMPER + AIR DAM RADIATOR GRILLE + CORNER INTAKES + SPLITTER
  trimParts.push(buildLoftGeo([
    { z: 2.135, pts: [[0.70, 0.168], [0.74, 0.205], [0.76, 0.352], [0.72, 0.420], [0, 0.432]] },
    { z: 2.09, pts: [[0.77, 0.168], [0.82, 0.208], [0.84, 0.354], [0.80, 0.422], [0, 0.432]] },
    { z: 2.02, pts: [[0.82, 0.168], [0.87, 0.210], [0.886, 0.355], [0.845, 0.420], [0, 0.430]] },
    { z: 1.82, pts: [[0.84, 0.172], [0.88, 0.210], [0.89, 0.355], [0.86, 0.410], [0, 0.420]] },
  ], { color: trimBlack, creaseCos: 0.44 }));
  trimParts.push(makeRoundedPart(1.82, 0.030, 0.28, 0.14, 0x0e1117, 0, 0.156, 2.01, 0.009)); // Flush front chin splitter
  // Lower bumper air-dam radiator intake with multi-slat grille & left/right corner brake cooling ducts
  trimParts.push({ box: [0.92, 0.102, 0.042], color: darkRecess, py: 0.238, pz: 2.132 });
  for (const gy of [0.212, 0.238, 0.264]) {
    trimParts.push({ box: [0.88, 0.011, 0.048], color: 0x2c3340, py: gy, pz: 2.136 });
  }
  for (const gx of [-0.28, 0, 0.28]) {
    trimParts.push({ box: [0.012, 0.095, 0.046], color: 0x222732, px: gx, py: 0.238, pz: 2.136 });
  }
  for (const s of [-1, 1]) {
    trimParts.push({ box: [0.18, 0.072, 0.04], color: darkRecess, px: s * 0.59, py: 0.240, pz: 2.126, ry: s * -0.14 });
    trimParts.push({ box: [0.16, 0.010, 0.044], color: 0x303846, px: s * 0.59, py: 0.240, pz: 2.129, ry: s * -0.14 });
  }
  // Upper nose slot grille between pop-up headlights with outer silver-grey trim surround + horizontal slats
  trimParts.push({ box: [0.70, 0.068, 0.036], color: 0x2d3542, py: 0.482, pz: 2.025 });
  trimParts.push({ box: [0.66, 0.054, 0.042], color: darkRecess, py: 0.482, pz: 2.032 });
  trimParts.push({ box: [0.64, 0.010, 0.048], color: 0x8a97a8, py: 0.494, pz: 2.036 });
  trimParts.push({ box: [0.64, 0.010, 0.048], color: 0x626e7e, py: 0.470, pz: 2.036 });
  // Pop-up headlight pods, reflectors, bezels, lit lenses, amber indicators & centered plates are built symmetrically by car-fx.js.

  // 6. AE86 REAR: PALE DUCKTAIL LIP, FULL-WIDTH CORAL LAMP BAND + BLACK CENTRE PLATE PANEL,
  // SCULPTED MATTE CHARCOAL WRAPAROUND BUMPER (NO CLEARCOAT, EDGE HIGHLIGHTS, PANEL LINE, SILVER STRIP) & CHROME EXHAUST
  // (Agreed layout preserved exactly: coral bands, outer amber, inner white, black plate panel, chrome tip)
  const rearBumperCurve = [
    { z: -1.538, w: planHalfWidth(-1.538) + 0.018 },
    { z: -1.66, w: planHalfWidth(-1.66) + 0.018 },
    { z: -1.80, w: planHalfWidth(-1.80) + 0.018 },
    { z: -1.94, w: planHalfWidth(-1.94) + 0.020 },
    { z: -2.03, w: planHalfWidth(-2.03) + 0.022 },
    { z: -2.09, w: planHalfWidth(-2.075) + 0.008 },
    { z: -2.132, w: 0.768 },
    { z: -2.148, w: 0.705 },
  ];
  const rearBumperStations = rearBumperCurve.map(({ z, w }) => ({
    z,
    pts: [
      [0, 0.196],
      [w - 0.14, 0.196],
      [w - 0.048, 0.214],
      [w - 0.008, 0.268],
      [w + 0.006, 0.348],
      [w + 0.008, 0.398],
      [w - 0.004, 0.426],
      [w - 0.024, 0.438],
      [0, 0.440],
    ],
  }));
  trimParts.push(buildLoftGeo(rearBumperStations, {
    creaseCos: 0.56,
    frontCapColor: bumperUnderside,
    rearCapColor: bumperCharcoal,
    colorFn: (s, j) => {
      if (j <= 1) return bumperUnderside;
      if (j === 2) return 0x24272d; // Soft lower tuck-under shading
      if (j >= 6) return bumperHighlight; // Soft lighter matte highlight along top bumper shoulder & shelf
      if (s >= 4 && j >= 4) return bumperCornerHi; // Subtle lighter corner highlight wrapping onto rear face
      return bumperCharcoal;
    },
  }));
  // Seamless wraparound path following the exact outer contour of rearBumperCurve (left side -> rear face -> right side)
  const makeBumperWrapStrip = (yBot, yTop, radialOut, color) => {
    const pts = [];
    for (let i = 0; i < rearBumperCurve.length; i++) {
      const { z, w } = rearBumperCurve[i];
      const dz = i === rearBumperCurve.length - 1 ? -radialOut : (i >= 5 ? -radialOut * 0.7 : 0);
      pts.push([w + 0.008 + radialOut, z + dz]);
    }
    // Mirror back to -X across the rear face so the strip is one unbroken ribbon around both corners
    for (let i = rearBumperCurve.length - 1; i >= 0; i--) {
      const { z, w } = rearBumperCurve[i];
      const dz = i === rearBumperCurve.length - 1 ? -radialOut : (i >= 5 ? -radialOut * 0.7 : 0);
      pts.push([-(w + 0.008 + radialOut), z + dz]);
    }
    const rowTop = pts.map(([x, z]) => [x, yTop, z]);
    const rowBot = pts.map(([x, z]) => [x, yBot, z]);
    trimParts.push(buildSurfacePatch([rowTop, rowBot], color, { flip: false }));
  };
  // Soft lighter edge highlight along top shoulder & corners of rear bumper
  makeBumperWrapStrip(0.422, 0.437, 0.004, 0x6c7382);
  // Thin white/silver trim strip wrapping cleanly around the charcoal bumper (zero floating corner dashes)
  makeBumperWrapStrip(0.369, 0.384, 0.006, 0xd4dce6);
  // One crisp thin horizontal panel line across the charcoal bumper + corners
  makeBumperWrapStrip(0.299, 0.308, 0.005, 0x16181e);
  // Matte dark charcoal rear valance strictly on rear face directly below lamp band (tucked inside white side corners)
  trimParts.push({ box: [1.608, 0.184, 0.016], color: valanceCharcoal, py: 0.532, pz: -2.078 });
  trimParts.push({ box: [1.56, 0.009, 0.022], color: 0x16191f, py: 0.443, pz: -2.084 }); // Clean valance-to-bumper shut line
  // Pale duck-tail spoiler lip across rear hatch top edge (flush, no overlapping deck shell)
  paintParts.push(makeRoundedPart(1.56, 0.052, 0.165, 0.04, 0xf2f5fa, 0, 0.834, -1.965, 0.014, -0.26));
  // Full-width dark lamp recess panel strictly on rear face under spoiler lip + BLACK centre plate panel
  trimParts.push({ box: [1.616, 0.148, 0.016], color: darkRecess, py: 0.698, pz: -2.077 });
  // Black centre plate panel joining the two continuous red lamp bands with the plate centred between them
  trimParts.push({ box: [0.484, 0.152, 0.022], color: trimBlack, py: 0.696, pz: -2.080 });
  trimParts.push({ box: [0.476, 0.012, 0.028], color: 0x222732, py: 0.766, pz: -2.084 }); // Crisp straight upper lamp-band lip
  // Crisp matte-black upper/lower bezel trim + clean 4mm dividers separating inner white reverse, solid coral band & outer amber lamp
  for (const s of [-1, 1]) {
    trimParts.push({ box: [0.580, 0.008, 0.012], color: trimBlack, px: s * 0.528, py: 0.765, pz: -2.096 });
    trimParts.push({ box: [0.580, 0.008, 0.012], color: trimBlack, px: s * 0.528, py: 0.627, pz: -2.096 });
    trimParts.push({ box: [0.006, 0.132, 0.014], color: trimBlack, px: s * 0.315, py: 0.696, pz: -2.096 });
    trimParts.push({ box: [0.006, 0.132, 0.014], color: trimBlack, px: s * 0.740, py: 0.696, pz: -2.096 });
  }
  // Clearly visible chrome exhaust tip protruding cleanly under the right side of the rear bumper (-X = right)
  trimParts.push({ box: [0.16, 0.068, 0.07], color: 0x050608, px: -0.54, py: 0.210, pz: -2.10 });
  const muff = new THREE.CylinderGeometry(0.060, 0.064, 0.26, 12);
  muff.rotateX(Math.PI / 2);
  paintParts.push({ geo: muff, color: 0x5c6674, px: -0.54, py: 0.184, pz: -1.84 });
  const exOuter = new THREE.CylinderGeometry(0.048, 0.050, 0.22, 14, 1, true);
  exOuter.rotateX(Math.PI / 2);
  paintParts.push({ geo: exOuter, color: 0xd0dce8, px: -0.54, py: 0.175, pz: -2.075 });
  // Crisp polished chrome lip ring (metallic sheen reads cleanly under the matte-black bumper)
  const exRim = new THREE.RingGeometry(0.036, 0.051, 16);
  exRim.rotateY(Math.PI);
  glowParts.push({ geo: exRim, color: 0xbfd0e2, px: -0.54, py: 0.175, pz: -2.186 });
  const exRimSide = new THREE.CylinderGeometry(0.051, 0.051, 0.020, 16, 1, true);
  exRimSide.rotateX(Math.PI / 2);
  glowParts.push({ geo: exRimSide, color: 0xa4b4c6, px: -0.54, py: 0.175, pz: -2.176 });
  const exBore = new THREE.CircleGeometry(0.038, 12);
  exBore.rotateY(Math.PI);
  trimParts.push({ geo: exBore, color: 0x05070a, px: -0.54, py: 0.175, pz: -2.181 });

  // 7. CRISP BODY CREASE LINES, SCULPTED DOOR HANDLES & TASTEFUL GT-APEX PINSTRIPE (NO text, NO shop name, NO kanji)
  for (const s of [-1, 1]) {
    // Classic matte-black AE86 side rub-strip molding along the beltline
    trimParts.push({ box: [0.016, 0.034, 1.62], color: trimBlack, px: s * 0.884, py: 0.495, pz: 0.02 });
    // Simple tasteful GT-Apex accent pinstripe directly above the rub strip (crimson + hairline silver, zero text)
    paintParts.push({ box: [0.011, 0.012, 1.62], color: 0xc8242a, px: s * 0.884, py: 0.520, pz: 0.02 });
    paintParts.push({ box: [0.010, 0.006, 1.62], color: 0xd0dae6, px: s * 0.883, py: 0.531, pz: 0.02 });
    // Lower panda sill contrast pinstripe
    paintParts.push({ box: [0.010, 0.008, 1.56], color: 0x262d38, px: s * 0.880, py: 0.352, pz: 0.02 });
    // Sculpted flush door handle recess + horizontal pull bar + metallic keyhole dot
    trimParts.push({ box: [0.012, 0.038, 0.135], color: darkRecess, px: s * 0.875, py: 0.678, pz: -0.25 });
    trimParts.push({ box: [0.020, 0.018, 0.115], color: 0x202630, px: s * 0.882, py: 0.680, pz: -0.25 });
    paintParts.push({ box: [0.014, 0.014, 0.014], color: 0x9aa8ba, px: s * 0.879, py: 0.652, pz: -0.29 });
    // Crisp door shut vertical panel creases + lower horizontal door seam
    trimParts.push({ box: [0.008, 0.40, 0.008], color: darkRecess, px: s * 0.882, py: 0.56, pz: 0.58 });
    trimParts.push({ box: [0.008, 0.40, 0.008], color: darkRecess, px: s * 0.883, py: 0.56, pz: -0.44 });
    trimParts.push({ box: [0.008, 0.008, 1.02], color: darkRecess, px: s * 0.882, py: 0.365, pz: 0.07 });
    // Hood-to-fender shut creases & rear hatch side shut lines
    trimParts.push({ box: [0.008, 0.008, 1.24], color: darkRecess, px: s * 0.732, py: 0.676, pz: 1.26, rx: 0.17 });
    trimParts.push({ box: [0.008, 0.008, 0.42], color: darkRecess, px: s * 0.795, py: 0.785, pz: -1.68, rx: -0.04 });
  }
  // Cowl vent louver panel at base of windscreen
  trimParts.push({ box: [1.44, 0.022, 0.085], color: trimBlack, py: 0.768, pz: 0.63 });
  for (const s of [-1, 1]) {
    trimParts.push({ box: [0.42, 0.008, 0.055], color: 0x262d38, px: s * 0.32, py: 0.780, pz: 0.63 });
  }

  return {
    parts: paintParts, trimParts, glassParts, glowParts, brakeParts,
    wheelStyle: 'ae86',
    wheelXFront: 0.805, wheelXRear: 0.835,
    wheelZFront: ZF, wheelZRear: ZR,
    wheelYFront: YF, wheelYRear: YR,
  };
}
