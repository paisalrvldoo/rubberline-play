// Reusable merged-geometry architectural landmark builders (grandstands, cranes, bridges, tunnels, cliffs, windmills, ferris wheel, floodlights).
import * as THREE from 'three';

const _yAxis = new THREE.Vector3(0, 1, 0);
const _qW = new THREE.Quaternion();
const _qL = new THREE.Quaternion();
const _eL = new THREE.Euler();
const _eOut = new THREE.Euler();
const _v = new THREE.Vector3();

export function placePart(out, part, wx, wy, wz, yaw) {
  _qW.setFromAxisAngle(_yAxis, yaw);
  _v.set(part.px || 0, part.py || 0, part.pz || 0).applyQuaternion(_qW);
  _eL.set(part.rx || 0, part.ry || 0, part.rz || 0, 'XYZ');
  _qL.setFromEuler(_eL);
  _qL.premultiply(_qW);
  _eOut.setFromQuaternion(_qL, 'XYZ');
  out.push({
    ...part,
    px: wx + _v.x,
    py: wy + _v.y,
    pz: wz + _v.z,
    rx: _eOut.x,
    ry: _eOut.y,
    rz: _eOut.z,
  });
}

const CROWD_PALETTE = [
  0xd63e34, 0xe8a830, 0x2e6fc4, 0xe8e4da, 0x2a9458, 0xdf6a28,
  0x52647c, 0x3b4252, 0xc84a76, 0x3298c8, 0x8654b8, 0x627a44,
];

export function addGrandstand(parts, glowParts, crowdSlots, wx, wy, wz, yaw, len = 28, accent = 0xd93829) {
  const concrete = 0x4b5362;
  const dark = 0x1d222e;
  const roof = 0xd8dfe8;
  const local = [];
  const tiers = 5;
  for (let t = 0; t < tiers; t++) {
    const h = 1.10 + t * 1.12;
    const zOff = -t * 1.42;
    local.push({ box: [len, 1.02, 1.45], color: t % 2 === 0 ? concrete : 0x596272, py: h * 0.5, pz: zOff });
    // Dark bench seating rail strip on each tier
    local.push({ box: [len - 0.6, 0.14, 0.32], color: dark, py: h + 0.05, pz: zOff + 0.18 });
  }
  // Back wall with glazed VIP press box windows, side cheeks, fascia stripe & cantilevered canopy roof
  local.push({ box: [len, 9.6, 0.7], color: dark, py: 4.8, pz: -tiers * 1.42 - 0.45 });
  local.push({ box: [len * 0.88, 1.65, 0.25], color: 0x344e6b, py: 7.75, pz: -tiers * 1.42 - 0.05 });
  local.push({ box: [0.65, 9.0, 8.2], color: concrete, px: -len * 0.5, py: 4.5, pz: -3.5 });
  local.push({ box: [0.65, 9.0, 8.2], color: concrete, px: len * 0.5, py: 4.5, pz: -3.5 });
  local.push({ box: [len + 0.6, 1.05, 0.45], color: accent, py: 1.45, pz: 0.92 });
  local.push({ box: [len + 0.6, 0.22, 0.48], color: 0xf4f0e4, py: 2.02, pz: 0.92 });
  local.push({ box: [len + 1.4, 0.45, 9.6], color: roof, py: 10.2, pz: -2.4, rx: 0.14 });
  local.push({ box: [len + 1.4, 0.58, 0.36], color: accent, py: 10.75, pz: 2.35 });
  for (const sx of [-len * 0.44, -len * 0.15, len * 0.15, len * 0.44]) {
    local.push({ box: [0.42, 10.3, 0.42], color: dark, px: sx, py: 5.15, pz: -tiers * 1.42 });
  }
  for (const p of local) placePart(parts, p, wx, wy, wz, yaw);

  // Under-canopy warm stadium strip lighting + illuminated VIP booth windows
  placePart(glowParts, { box: [len * 0.92, 0.24, 0.36], color: 0xfff0c2, py: 9.9, pz: 1.45 }, wx, wy, wz, yaw);
  for (let w = -2; w <= 2; w++) {
    placePart(glowParts, { box: [2.8, 1.05, 0.16], color: 0xffe4a4, px: w * (len * 0.17), py: 7.75, pz: -tiers * 1.42 + 0.12 }, wx, wy, wz, yaw);
  }

  // Dense realistic cheering crowd across all 5 tiers with natural spacing & height variation
  _qW.setFromAxisAngle(_yAxis, yaw);
  const cols = Math.floor(len / 0.80);
  for (let t = 0; t < tiers; t++) {
    const sy = 1.08 + t * 1.12;
    const sz = -t * 1.42 + 0.16;
    for (let c = 0; c < cols; c++) {
      const hsh = (c * 17 + t * 31) % 19;
      if (hsh === 0 || hsh === 7) continue;
      const sx = -len * 0.47 + (c / Math.max(1, cols - 1)) * len * 0.94 + ((hsh % 5) - 2) * 0.04;
      _v.set(sx, sy, sz + ((hsh % 3) - 1) * 0.06).applyQuaternion(_qW);
      crowdSlots.push({
        x: wx + _v.x,
        y: wy + _v.y,
        z: wz + _v.z,
        yaw: yaw + ((hsh % 5) - 2) * 0.08,
        color: CROWD_PALETTE[(c * 5 + t * 7 + hsh) % CROWD_PALETTE.length],
        scaleY: 0.86 + (hsh % 5) * 0.06,
      });
    }
  }
}

export function addPitComplex(parts, glowParts, wx, wy, wz, yaw, len = 34, accent = 0xd93829) {
  const wall = 0x5c6472;
  const dark = 0x1b202a;
  const roof = 0xdbe2ec;
  const glass = 0x2c4b6e;
  // Main pit garage building back + roof + cantilevered pit-lane apron overhang
  placePart(parts, { box: [len, 7.6, 8.2], color: wall, py: 3.8, pz: -5.4 }, wx, wy, wz, yaw);
  placePart(parts, { box: [len + 1.2, 0.55, 11.4], color: roof, py: 7.85, pz: -4.1 }, wx, wy, wz, yaw);
  placePart(parts, { box: [len + 1.2, 0.68, 0.42], color: accent, py: 8.35, pz: 1.55 }, wx, wy, wz, yaw);
  placePart(parts, { box: [len + 0.4, 0.28, 0.44], color: 0xf4f0e4, py: 4.15, pz: -1.25 }, wx, wy, wz, yaw);
  // 6 open illuminated garage bays on ground floor + glazed race-control windows on 2nd floor
  const bays = 6;
  const bayW = (len - 2.4) / bays;
  for (let b = 0; b < bays; b++) {
    const bx = -len * 0.5 + 1.2 + (b + 0.5) * bayW;
    placePart(parts, { box: [bayW - 0.75, 3.2, 0.6], color: 0x0e121a, px: bx, py: 1.6, pz: -1.15 }, wx, wy, wz, yaw);
    placePart(glowParts, { box: [bayW - 1.2, 0.24, 0.35], color: 0xfff0c6, px: bx, py: 3.05, pz: -1.0 }, wx, wy, wz, yaw);
    placePart(parts, { box: [bayW - 0.9, 1.85, 0.26], color: glass, px: bx, py: 5.75, pz: -1.25 }, wx, wy, wz, yaw);
    if ((b & 1) === 0) {
      placePart(glowParts, { box: [bayW - 1.3, 1.25, 0.14], color: 0xffe49e, px: bx, py: 5.75, pz: -1.10 }, wx, wy, wz, yaw);
    }
  }
  // Low pit wall with team timing stand canopies along pit-lane edge
  placePart(parts, { box: [len, 1.05, 0.55], color: 0x7b8390, py: 0.52, pz: 3.6 }, wx, wy, wz, yaw);
  placePart(parts, { box: [len, 0.22, 0.58], color: accent, py: 1.08, pz: 3.6 }, wx, wy, wz, yaw);
  for (const tx of [-len * 0.28, len * 0.22]) {
    placePart(parts, { box: [4.2, 2.3, 1.6], color: dark, px: tx, py: 1.85, pz: 2.65 }, wx, wy, wz, yaw);
    placePart(glowParts, { box: [3.2, 0.65, 0.18], color: 0x62c4ff, px: tx, py: 1.95, pz: 3.48 }, wx, wy, wz, yaw);
  }
}

export function addFloodlightTower(parts, glowParts, wx, wy, wz, yaw, height = 22) {
  const steel = 0x3a4352;
  const dark = 0x1e242e;
  placePart(parts, { box: [1.4, 2.2, 1.4], color: 0x5c6470, py: 1.1 }, wx, wy, wz, yaw);
  placePart(parts, { box: [0.75, height, 0.75], color: steel, py: height * 0.5 }, wx, wy, wz, yaw);
  placePart(parts, { box: [5.4, 2.6, 0.55], color: dark, py: height + 0.6, pz: 0.45, rx: 0.28 }, wx, wy, wz, yaw);
  for (const lx of [-1.8, 0, 1.8]) {
    for (const ly of [-0.55, 0.55]) {
      placePart(glowParts, {
        box: [1.35, 0.78, 0.22],
        color: 0xfff6dc,
        px: lx,
        py: height + 0.6 + ly,
        pz: 0.80,
        rx: 0.28,
      }, wx, wy, wz, yaw);
    }
  }
}

export function addSteelBridge(parts, glowParts, wx, wy, wz, yaw, spanW = 24, clearH = 6.2, accent = 0xc93b2b) {
  const steel = 0x3c4654;
  const half = spanW * 0.5;
  // Side truss piers outside barriers
  for (const s of [-1, 1]) {
    placePart(parts, { box: [1.4, clearH + 3.8, 2.4], color: steel, px: s * half, py: (clearH + 3.8) * 0.5 }, wx, wy, wz, yaw);
  }
  // Upper & lower deck chords + overhead arch truss
  placePart(parts, { box: [spanW + 2.0, 1.35, 2.6], color: 0x1b202b, py: clearH + 0.8 }, wx, wy, wz, yaw);
  placePart(parts, { box: [spanW + 2.0, 0.55, 2.7], color: accent, py: clearH + 1.65 }, wx, wy, wz, yaw);
  placePart(parts, { box: [spanW * 0.72, 0.48, 2.2], color: steel, py: clearH + 4.0 }, wx, wy, wz, yaw);
  for (const s of [-1, 1]) {
    placePart(parts, { box: [5.2, 0.48, 2.2], color: steel, px: s * (half - 2.2), py: clearH + 2.8, rz: s * -0.58 }, wx, wy, wz, yaw);
    for (let k = -2; k <= 2; k++) {
      placePart(parts, { box: [0.30, 2.8, 0.30], color: steel, px: k * 3.2, py: clearH + 2.5, pz: s * 0.95, rz: (k % 2 === 0 ? 0.42 : -0.42) }, wx, wy, wz, yaw);
    }
  }
  placePart(glowParts, { box: [spanW * 0.82, 0.22, 0.36], color: 0xffd97d, py: clearH + 0.05, pz: 1.15 }, wx, wy, wz, yaw);
  placePart(glowParts, { box: [spanW * 0.82, 0.22, 0.36], color: 0xffd97d, py: clearH + 0.05, pz: -1.15 }, wx, wy, wz, yaw);
}

export function addHarborCrane(parts, glowParts, wx, wy, wz, yaw, scale = 1.0) {
  const red = 0xd64030;
  const cream = 0xf0ede4;
  const dark = 0x262e3c;
  const s = scale;
  // 4 portal legs + cross-bracing
  for (const lx of [-4.5 * s, 4.5 * s]) {
    for (const lz of [-3.5 * s, 3.5 * s]) {
      placePart(parts, { box: [1.1 * s, 22 * s, 1.1 * s], color: red, px: lx, py: 11 * s, pz: lz }, wx, wy, wz, yaw);
    }
  }
  placePart(parts, { box: [10.5 * s, 1.4 * s, 8.2 * s], color: cream, py: 11 * s }, wx, wy, wz, yaw);
  placePart(parts, { box: [10.8 * s, 1.6 * s, 8.4 * s], color: red, py: 21.5 * s }, wx, wy, wz, yaw);
  // Machinery house & towering A-frame apex
  placePart(parts, { box: [7.5 * s, 4.0 * s, 6.0 * s], color: cream, py: 24.2 * s, pz: -1.0 * s }, wx, wy, wz, yaw);
  placePart(parts, { box: [1.0 * s, 10 * s, 1.0 * s], color: red, px: -3.2 * s, py: 27 * s, rz: -0.28 }, wx, wy, wz, yaw);
  placePart(parts, { box: [1.0 * s, 10 * s, 1.0 * s], color: red, px: 3.2 * s, py: 27 * s, rz: 0.28 }, wx, wy, wz, yaw);
  // Long cantilevered crane boom arm
  placePart(parts, { box: [2.4 * s, 1.4 * s, 34 * s], color: red, py: 22.8 * s, pz: 8.5 * s, rx: -0.14 }, wx, wy, wz, yaw);
  placePart(parts, { box: [0.25 * s, 0.25 * s, 24 * s], color: dark, px: -1.0 * s, py: 28 * s, pz: 10.5 * s, rx: 0.28 }, wx, wy, wz, yaw);
  placePart(parts, { box: [0.25 * s, 0.25 * s, 24 * s], color: dark, px: 1.0 * s, py: 28 * s, pz: 10.5 * s, rx: 0.28 }, wx, wy, wz, yaw);
  // Colorful stacked containers at base
  const cCols = [0x2c6ca8, 0xe29724, 0x2e8c68, 0xc94235];
  for (let i = 0; i < 4; i++) {
    placePart(parts, {
      box: [3.2 * s, 2.8 * s, 7.6 * s],
      color: cCols[i],
      px: (-5.5 + (i % 2) * 3.8) * s,
      py: (1.4 + Math.floor(i / 2) * 2.85) * s,
      pz: -10.5 * s,
    }, wx, wy, wz, yaw);
  }
  placePart(glowParts, { box: [1.2 * s, 1.2 * s, 1.2 * s], color: 0xff5a36, py: 32 * s }, wx, wy, wz, yaw);
  placePart(glowParts, { box: [1.0 * s, 1.0 * s, 1.0 * s], color: 0xffe49e, py: 25.2 * s, pz: 24 * s }, wx, wy, wz, yaw);
}

export function addTunnelMouth(parts, glowParts, wx, wy, wz, yaw, spanW = 22, clearH = 6.8, rockHex = 0x7b5442) {
  const half = spanW * 0.5;
  const conc = 0x545963;
  // Portal walls & deep tunnel sleeve
  for (const s of [-1, 1]) {
    placePart(parts, { box: [3.6, clearH + 5.5, 16], color: conc, px: s * (half + 1.4), py: (clearH + 5.5) * 0.5 }, wx, wy, wz, yaw);
    placePart(parts, { box: [9.0, 14, 18], color: rockHex, px: s * (half + 6.5), py: 6.5, rz: s * -0.14 }, wx, wy, wz, yaw);
  }
  placePart(parts, { box: [spanW + 6.5, 4.5, 16], color: conc, py: clearH + 2.3 }, wx, wy, wz, yaw);
  placePart(parts, { box: [spanW + 18, 9.5, 15], color: rockHex, py: clearH + 8.0 }, wx, wy, wz, yaw);
  // High-contrast warning lintel + glowing ceiling lamps inside tunnel
  placePart(parts, { box: [spanW + 1.2, 0.85, 0.5], color: 0xf2a93b, py: clearH + 0.4, pz: 8.1 }, wx, wy, wz, yaw);
  placePart(parts, { box: [spanW + 1.2, 0.85, 0.5], color: 0xf2a93b, py: clearH + 0.4, pz: -8.1 }, wx, wy, wz, yaw);
  for (const tz of [-5.2, 0, 5.2]) {
    placePart(glowParts, { box: [spanW * 0.65, 0.3, 0.65], color: 0xffd27a, py: clearH - 0.1, pz: tz }, wx, wy, wz, yaw);
  }
}

export function addQuarryCliff(parts, wx, wy, wz, yaw, colA = 0x9c553b, colB = 0x754030, scale = 1.0) {
  const s = scale;
  placePart(parts, { box: [32 * s, 14 * s, 18 * s], color: colB, py: 7 * s }, wx, wy, wz, yaw);
  placePart(parts, { box: [24 * s, 12 * s, 14 * s], color: colA, px: -3 * s, py: 18 * s, pz: -2 * s }, wx, wy, wz, yaw);
  placePart(parts, { box: [14 * s, 10 * s, 10 * s], color: colB, px: 4 * s, py: 25 * s, pz: -3 * s }, wx, wy, wz, yaw);
}

export function addWindmill(parts, glowParts, wx, wy, wz, yaw, height = 28) {
  const white = 0xf2f4f8;
  const hub = 0xd64535;
  placePart(parts, { geo: new THREE.CylinderGeometry(0.55, 1.35, height, 8), color: white, py: height * 0.5 }, wx, wy, wz, yaw);
  placePart(parts, { box: [1.7, 1.7, 3.6], color: white, py: height + 0.3, pz: 0.4 }, wx, wy, wz, yaw);
  placePart(parts, { box: [1.2, 1.2, 1.0], color: hub, py: height + 0.3, pz: 2.3 }, wx, wy, wz, yaw);
  for (let b = 0; b < 3; b++) {
    const ang = (b / 3) * Math.PI * 2 + 0.35;
    placePart(parts, {
      box: [0.85, 11.5, 0.28],
      color: white,
      px: Math.sin(ang) * 5.7,
      py: height + 0.3 + Math.cos(ang) * 5.7,
      pz: 2.55,
      rz: -ang,
    }, wx, wy, wz, yaw);
  }
  placePart(glowParts, { box: [0.55, 0.55, 0.55], color: 0xff4b3a, py: height + 1.45, pz: -0.4 }, wx, wy, wz, yaw);
}

export function addFerrisWheel(parts, glowParts, wx, wy, wz, yaw, radius = 17) {
  const cy = radius + 4.5;
  const white = 0xedf2f8;
  const steel = 0x3b485c;
  const podCols = [0xe8483c, 0xf4b63d, 0x38bdf8, 0x22c55e, 0xf97316, 0xec4899];
  // Twin A-frame legs
  for (const s of [-1, 1]) {
    placePart(parts, { box: [0.9, cy + 1.5, 0.9], color: steel, px: s * 5.5, py: cy * 0.5, pz: -2.2, rz: s * 0.24 }, wx, wy, wz, yaw);
    placePart(parts, { box: [0.9, cy + 1.5, 0.9], color: steel, px: s * 5.5, py: cy * 0.5, pz: 2.2, rz: s * 0.24 }, wx, wy, wz, yaw);
  }
  // Dual spoked rim & colorful gondolas
  const segs = 12;
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const nx = Math.cos(a) * radius;
    const ny = Math.sin(a) * radius;
    const segLen = (2 * Math.PI * radius) / segs + 0.5;
    placePart(parts, { box: [0.42, radius * 2, 0.42], color: white, py: cy, rz: a }, wx, wy, wz, yaw);
    placePart(parts, { box: [segLen, 0.72, 2.2], color: white, px: nx, py: cy + ny, rz: a + Math.PI * 0.5 }, wx, wy, wz, yaw);
    placePart(glowParts, { box: [0.85, 0.85, 2.45], color: 0xffe48c, px: nx, py: cy + ny }, wx, wy, wz, yaw);
    placePart(parts, { box: [1.85, 2.25, 1.85], color: podCols[i % podCols.length], px: nx, py: cy + ny - 1.5 }, wx, wy, wz, yaw);
  }
}

export function addSmelterTower(parts, glowParts, wx, wy, wz, yaw, scale = 1.0) {
  const s = scale;
  const iron = 0x454c58;
  const rust = 0x7c4a3a;
  placePart(parts, { box: [14 * s, 12 * s, 10 * s], color: iron, py: 6 * s }, wx, wy, wz, yaw);
  placePart(parts, { geo: new THREE.CylinderGeometry(2.6 * s, 3.2 * s, 19 * s, 10), color: rust, px: -3.5 * s, py: 9.5 * s }, wx, wy, wz, yaw);
  placePart(parts, { geo: new THREE.CylinderGeometry(1.5 * s, 2.0 * s, 26 * s, 8), color: iron, px: 3.6 * s, py: 13 * s }, wx, wy, wz, yaw);
  placePart(parts, { geo: new THREE.CylinderGeometry(1.55 * s, 1.65 * s, 2.6 * s, 8), color: 0xd93829, px: 3.6 * s, py: 22.5 * s }, wx, wy, wz, yaw);
  placePart(glowParts, { box: [4.2 * s, 1.8 * s, 0.5 * s], color: 0xff8c38, px: -1.2 * s, py: 5.5 * s, pz: 5.1 * s }, wx, wy, wz, yaw);
  placePart(glowParts, { box: [1.1 * s, 0.7 * s, 1.1 * s], color: 0xff5430, px: 3.6 * s, py: 26.3 * s }, wx, wy, wz, yaw);
}
