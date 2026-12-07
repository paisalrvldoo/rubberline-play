// RUBBERLINE core constants and roster data.
// Numeric counts MUST match index.html <title>, README.md and atlas screen headline.

export const TRACKS = 8;
export const CARS = 6;
export const FIELD = 9;
export const LAPS = 5;

export const FIXED_DT = 1 / 60;

// Persistent grip-map resolution along track arc s and lateral offset d
export const GRIP_S_BINS = 256;
export const GRIP_D_BINS = 32;

// Grip modifiers: rubber adds up to +16%, off-line marbles remove up to -28%
export const RUBBER_MAX_BONUS = 0.16;
export const MARBLE_MAX_PENALTY = 0.28;

// 6 distinct cars with balanced lap pace and living-grip trade-offs (AE86 first = default hero)
export const CAR_SPECS = [
  {
    id: 'ae86',
    name: 'AE86',
    tag: 'DRIFT LEGEND',
    shape: 'ae86',
    color: '#FFFFFF',
    accent: '#12151B',
    topSpeed: 75.4,
    accel: 34.4,
    brake: 44.0,
    baseGrip: 0.95,
    rubberRate: 1.50,
    marbleResist: 0.28,
    rearSlide: 1.92,
    counterAssist: 0.85,
    driftSpeedKeep: 0.96,
    stats: { rubber: 96, grip: 62, slide: 98 },
  },
  {
    id: 'valkyrie',
    name: 'Valkyrie RS',
    tag: 'BALANCED GT',
    shape: 'coupe',
    color: '#E53935',
    accent: '#FFF2CC',
    topSpeed: 72.0,
    accel: 30.8,
    brake: 44.0,
    baseGrip: 1.04,
    rubberRate: 1.16,
    marbleResist: 0.22,
    rearSlide: 1.08,
    counterAssist: 0.25,
    driftSpeedKeep: 0.45,
    stats: { rubber: 80, grip: 86, slide: 68 },
  },
  {
    id: 'dart',
    name: 'Dart 240',
    tag: 'CORNER BLADE',
    shape: 'formula',
    color: '#2563EB',
    accent: '#F8FAFC',
    topSpeed: 69.5,
    accel: 30.0,
    brake: 46.5,
    baseGrip: 1.09,
    rubberRate: 0.94,
    marbleResist: 0.08,
    rearSlide: 0.84,
    counterAssist: 0.15,
    driftSpeedKeep: 0.30,
    stats: { rubber: 64, grip: 98, slide: 42 },
  },
  {
    id: 'manta',
    name: 'Manta Proto',
    tag: 'LONG TAIL',
    shape: 'proto',
    color: '#334155',
    accent: '#FF453A',
    topSpeed: 74.8,
    accel: 29.8,
    brake: 42.5,
    baseGrip: 1.03,
    rubberRate: 1.02,
    marbleResist: 0.16,
    rearSlide: 0.92,
    counterAssist: 0.20,
    driftSpeedKeep: 0.35,
    stats: { rubber: 72, grip: 88, slide: 52 },
  },
  {
    id: 'kodiak',
    name: 'Kodiak V8',
    tag: 'RUBBER LAYER',
    shape: 'muscle',
    color: '#F59E0B',
    accent: '#1B1F29',
    topSpeed: 73.8,
    accel: 32.0,
    brake: 41.0,
    baseGrip: 0.99,
    rubberRate: 1.38,
    marbleResist: 0.26,
    rearSlide: 1.32,
    counterAssist: 0.42,
    driftSpeedKeep: 0.62,
    stats: { rubber: 90, grip: 74, slide: 84 },
  },
  {
    id: 'bison',
    name: 'Bison GT-R',
    tag: 'MARBLE PROOF',
    shape: 'rally',
    color: '#EA580C',
    accent: '#FFE8B6',
    topSpeed: 71.2,
    accel: 30.6,
    brake: 44.5,
    baseGrip: 1.02,
    rubberRate: 1.24,
    marbleResist: 0.48,
    rearSlide: 1.22,
    counterAssist: 0.48,
    driftSpeedKeep: 0.60,
    stats: { rubber: 84, grip: 82, slide: 76 },
  },
];

// 9-car field driver roster (index 0 is player driving AE86 by default)
export const DRIVERS = [
  { id: 0, code: 'YOU', fullName: 'YOU', isPlayer: true, carIndex: 0, skill: 1.0, lineBias: 0.0, aggro: 0.55 },
  { id: 1, code: 'KOW', fullName: 'M. KOWALSKI', isPlayer: false, carIndex: 3, skill: 0.996, lineBias: -0.04, aggro: 0.72 },
  { id: 2, code: 'SATO', fullName: 'K. SATO', isPlayer: false, carIndex: 2, skill: 0.992, lineBias: 0.05, aggro: 0.66 },
  { id: 3, code: 'ROSS', fullName: 'L. ROSSI', isPlayer: false, carIndex: 4, skill: 0.986, lineBias: -0.08, aggro: 0.80 },
  { id: 4, code: 'VEGA', fullName: 'C. VEGA', isPlayer: false, carIndex: 5, skill: 0.980, lineBias: 0.09, aggro: 0.62 },
  { id: 5, code: 'LIND', fullName: 'A. LIND', isPlayer: false, carIndex: 1, skill: 0.974, lineBias: -0.10, aggro: 0.58 },
  { id: 6, code: 'MORI', fullName: 'H. MORI', isPlayer: false, carIndex: 1, skill: 0.968, lineBias: 0.11, aggro: 0.75 },
  { id: 7, code: 'NOVK', fullName: 'P. NOVAK', isPlayer: false, carIndex: 4, skill: 0.962, lineBias: -0.06, aggro: 0.68 },
  { id: 8, code: 'BELA', fullName: 'R. BELA', isPlayer: false, carIndex: 5, skill: 0.956, lineBias: 0.12, aggro: 0.52 },
];
