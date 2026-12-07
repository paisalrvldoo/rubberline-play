// Per-model symmetric anchor specs for the shared car-fx system (6 models x mirrored pairs, plates, exhausts, smoke).
// Only the +X (left) side is authored for paired lamps/mirrors/indicators; car-fx.js mirrors every pair onto -X.

export const CAR_FX_SPECS = {
  ae86: {
    plateText: 'RBL 86',
    headlights: [
      { key: 'hl-main', x: 0.54, y: 0.635, z: 1.868, w: 0.26, h: 0.102, d: 0.032, color: 0xfff6dc, beamSize: 0.72, popup: { podZ0: 1.855, podZ1: 1.61, yBase0: 0.565, yTop0: 0.702, yBase1: 0.618, yTop1: 0.662, halfW: 0.165 } },
    ],
    indicators: [
      { key: 'ind-front', x: 0.56, y: 0.342, z: 2.138, w: 0.24, h: 0.056, d: 0.028 },
    ],
    tailLights: [
      { key: 'tail-main', x: 0.528, y: 0.696, z: -2.085, w: 0.420, h: 0.130, d: 0.028 },
    ],
    tailIndicators: [
      { key: 'ind-rear', x: 0.778, y: 0.696, z: -2.085, w: 0.072, h: 0.128, d: 0.030 },
      { key: 'ind-rear-wrap', x: 0.818, y: 0.696, z: -2.012, w: 0.040, h: 0.128, d: 0.154 },
    ],
    reverseLights: [
      { key: 'rev-rear', x: 0.278, y: 0.696, z: -2.085, w: 0.070, h: 0.128, d: 0.030 },
    ],
    mirrors: { x: 0.77, y: 0.785, z: 0.45, color: 0x0b0e14, stalkColor: 0x151920 },
    plates: {
      front: { y: 0.318, z: 2.162, w: 0.36, h: 0.105, rx: 0.03 },
      rear: { y: 0.692, z: -2.094, w: 0.33, h: 0.112, rx: 0 },
    },
    exhausts: [
      { x: -0.54, y: 0.175, z: -2.19, r: 0.048 },
    ],
    smokeAnchors: [
      { x: -0.815, y: 0.14, z: -1.18 },
      { x: 0.815, y: 0.14, z: -1.18 },
    ],
  },

  valkyrie: {
    plateText: 'RBL GT',
    headlights: [
      { key: 'hl-main', x: 0.61, y: 0.495, z: 2.092, w: 0.28, h: 0.064, d: 0.11, rx: 0.26, ry: -0.16, color: 0xfff5d8, beamSize: 0.76 },
    ],
    indicators: [
      { key: 'ind-front', x: 0.64, y: 0.352, z: 2.205, w: 0.19, h: 0.048, d: 0.04, ry: -0.14 },
    ],
    tailLights: [
      { key: 'tail-out', x: 0.56, y: 0.672, z: -2.198, w: 0.48, h: 0.074, d: 0.036 },
      { key: 'tail-in', x: 0.20, y: 0.672, z: -2.198, w: 0.22, h: 0.056, d: 0.032 },
    ],
    tailIndicators: [
      { key: 'ind-rear', x: 0.78, y: 0.612, z: -2.185, w: 0.14, h: 0.042, d: 0.034 },
    ],
    mirrors: { x: 0.80, y: 0.79, z: 0.44, color: 0x161a22, stalkColor: 0x161a22 },
    plates: {
      front: { y: 0.265, z: 2.212, w: 0.36, h: 0.105, rx: 0.06 },
      rear: { y: 0.445, z: -2.192, w: 0.36, h: 0.105, rx: -0.04 },
    },
    exhausts: [
      { x: -0.38, y: 0.21, z: -2.23, r: 0.044 },
      { x: 0.38, y: 0.21, z: -2.23, r: 0.044 },
    ],
    smokeAnchors: [
      { x: -0.845, y: 0.14, z: -1.28 },
      { x: 0.845, y: 0.14, z: -1.28 },
    ],
  },

  dart: {
    plateText: 'RBL 24',
    headlights: [
      { key: 'hl-main', x: 0.50, y: 0.485, z: 0.598, w: 0.17, h: 0.072, d: 0.052, color: 0xfff6e0, beamSize: 0.68 },
      { key: 'hl-nose', x: 0.125, y: 0.375, z: 1.985, w: 0.070, h: 0.042, d: 0.11, rx: 0.20, color: 0xeef8ff, beamSize: 0.44 },
    ],
    indicators: [
      { key: 'ind-front', x: 0.67, y: 0.425, z: 0.592, w: 0.10, h: 0.044, d: 0.036 },
    ],
    tailLights: [
      { key: 'tail-out', x: 0.655, y: 0.78, z: -2.265, w: 0.056, h: 0.20, d: 0.036 },
      { key: 'tail-pod', x: 0.18, y: 0.34, z: -1.96, w: 0.095, h: 0.065, d: 0.034 },
    ],
    tailIndicators: [
      { key: 'ind-rear', x: 0.655, y: 0.63, z: -2.255, w: 0.052, h: 0.075, d: 0.034 },
    ],
    mirrors: { x: 0.36, y: 0.555, z: 0.42, color: 0x2563eb, stalkColor: 0x161a22 },
    plates: {
      front: { y: 0.265, z: 2.405, w: 0.22, h: 0.075, rx: 0.24 },
      rear: { y: 0.545, z: -1.975, w: 0.24, h: 0.085, rx: -0.05 },
    },
    exhausts: [
      { x: 0.0, y: 0.42, z: -2.07, r: 0.054 },
    ],
    smokeAnchors: [
      { x: -0.83, y: 0.14, z: -1.42 },
      { x: 0.83, y: 0.14, z: -1.42 },
    ],
  },

  manta: {
    plateText: 'RBL MP',
    headlights: [
      { key: 'hl-main', x: 0.74, y: 0.505, z: 2.16, w: 0.15, h: 0.115, d: 0.16, rx: 0.28, color: 0xfff6dc, beamSize: 0.78 },
    ],
    indicators: [
      { key: 'ind-front', x: 0.74, y: 0.41, z: 2.245, w: 0.16, h: 0.042, d: 0.045 },
    ],
    tailLights: [
      { key: 'tail-out', x: 0.62, y: 0.62, z: -2.265, w: 0.48, h: 0.064, d: 0.036 },
      { key: 'tail-in', x: 0.22, y: 0.62, z: -2.265, w: 0.24, h: 0.054, d: 0.034 },
    ],
    tailIndicators: [
      { key: 'ind-rear', x: 0.85, y: 0.54, z: -2.248, w: 0.13, h: 0.042, d: 0.036 },
    ],
    mirrors: { x: 0.425, y: 0.72, z: 0.36, color: 0x141820, stalkColor: 0x141820 },
    plates: {
      front: { y: 0.245, z: 2.338, w: 0.34, h: 0.098, rx: 0.14 },
      rear: { y: 0.365, z: -2.265, w: 0.34, h: 0.098, rx: -0.04 },
    },
    exhausts: [
      { x: 0.0, y: 0.44, z: -2.31, r: 0.056 },
    ],
    smokeAnchors: [
      { x: -0.85, y: 0.14, z: -1.38 },
      { x: 0.85, y: 0.14, z: -1.38 },
    ],
  },

  kodiak: {
    plateText: 'RBL V8',
    headlights: [
      { key: 'hl-out', x: 0.68, y: 0.53, z: 2.292, w: 0.15, h: 0.115, d: 0.036, color: 0xfff5d6, beamSize: 0.74 },
      { key: 'hl-in', x: 0.50, y: 0.53, z: 2.292, w: 0.13, h: 0.105, d: 0.036, color: 0xffe8a8, beamSize: 0.56 },
    ],
    indicators: [
      { key: 'ind-front', x: 0.68, y: 0.34, z: 2.282, w: 0.18, h: 0.048, d: 0.034 },
    ],
    tailLights: [
      { key: 'tail-1', x: 0.46, y: 0.66, z: -2.268, w: 0.095, h: 0.145, d: 0.038 },
      { key: 'tail-2', x: 0.60, y: 0.66, z: -2.268, w: 0.095, h: 0.145, d: 0.038 },
      { key: 'tail-3', x: 0.74, y: 0.66, z: -2.268, w: 0.095, h: 0.145, d: 0.038 },
    ],
    tailIndicators: [
      { key: 'ind-rear', x: 0.83, y: 0.545, z: -2.248, w: 0.085, h: 0.044, d: 0.036 },
    ],
    mirrors: { x: 0.81, y: 0.86, z: 0.04, color: 0xf59e0b, stalkColor: 0x161a22 },
    plates: {
      front: { y: 0.285, z: 2.295, w: 0.36, h: 0.105, rx: 0.03 },
      rear: { y: 0.425, z: -2.255, w: 0.36, h: 0.105, rx: -0.03 },
    },
    exhausts: [
      { x: -0.56, y: 0.22, z: -2.31, r: 0.048 },
      { x: 0.56, y: 0.22, z: -2.31, r: 0.048 },
    ],
    smokeAnchors: [
      { x: -0.855, y: 0.14, z: -1.24 },
      { x: 0.855, y: 0.14, z: -1.24 },
    ],
  },

  bison: {
    plateText: 'RBL WR',
    headlights: [
      { key: 'hl-main', x: 0.68, y: 0.56, z: 2.015, w: 0.24, h: 0.092, d: 0.045, color: 0xfff5d4, beamSize: 0.74 },
      { key: 'hl-pod-out', x: 0.32, y: 0.53, z: 2.115, w: 0.11, h: 0.11, d: 0.055, round: true, color: 0xfff8dc, beamSize: 0.54 },
      { key: 'hl-pod-in', x: 0.11, y: 0.53, z: 2.115, w: 0.11, h: 0.11, d: 0.055, round: true, color: 0xfff8dc, beamSize: 0.54 },
    ],
    indicators: [
      { key: 'ind-front', x: 0.68, y: 0.415, z: 2.018, w: 0.20, h: 0.046, d: 0.036 },
    ],
    tailLights: [
      { key: 'tail-out', x: 0.74, y: 0.72, z: -2.032, w: 0.15, h: 0.20, d: 0.042 },
    ],
    tailIndicators: [
      { key: 'ind-rear', x: 0.74, y: 0.565, z: -2.028, w: 0.14, h: 0.052, d: 0.038 },
    ],
    mirrors: { x: 0.80, y: 0.85, z: 0.44, color: 0x161a22, stalkColor: 0x161a22 },
    plates: {
      front: { y: 0.265, z: 2.045, w: 0.36, h: 0.105, rx: 0.03 },
      rear: { y: 0.445, z: -2.025, w: 0.36, h: 0.105, rx: -0.03 },
    },
    exhausts: [
      { x: 0.52, y: 0.23, z: -2.08, r: 0.052 },
    ],
    smokeAnchors: [
      { x: -0.845, y: 0.14, z: -1.22 },
      { x: 0.845, y: 0.14, z: -1.22 },
    ],
  },
};
