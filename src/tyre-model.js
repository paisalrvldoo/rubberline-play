// 4-wheel contact patch tyre model sampling the live GripMap under each wheel individually.
// Computes true front & rear tyre slip angles and Pacejka-style lateral forces for authentic drift equilibrium.

const WHEEL_OFFSETS = [
  { name: 'fl', fwd: 1.32, right: -0.90, isFront: true },
  { name: 'fr', fwd: 1.32, right: 0.90, isFront: true },
  { name: 'rl', fwd: -1.32, right: -0.92, isFront: false },
  { name: 'rr', fwd: -1.32, right: 0.92, isFront: false },
];

export const AXLE_LF = 1.32;
export const AXLE_LR = 1.32;
export const MAX_STEER_RAD = 0.68;

// Smooth Pacejka-inspired lateral force curve: crisp turn-in peak, controllable 20-24 deg drift plateau, progressive catch >23 deg
function lateralForceRatio(alpha, peakAlpha, troughKeep) {
  const absA = Math.abs(alpha);
  if (absA < 1e-5) return 0;
  const x = absA / peakAlpha;
  let mag;
  if (x <= 1.0) {
    mag = (2 * x) / (1 + x * x);
  } else {
    const drop = troughKeep + (1 - troughKeep) * Math.exp(-(x - 1.0) * 1.5);
    const catchUp = Math.max(0, (absA - 0.40) * 0.92);
    mag = Math.min(1.12, drop + catchUp);
  }
  return -Math.sign(alpha) * mag;
}

export function evaluateTyres(car, gripMap, spline, out) {
  const sinH = Math.sin(car.heading);
  const cosH = Math.cos(car.heading);
  const rightX = -cosH;
  const rightZ = sinH;

  let frontGrip = 0;
  let rearGrip = 0;
  let sumGripPct = 0;
  let pureGripPctSum = 0;
  let sumRubber = 0;
  let sumMarbles = 0;

  const smp = car._sample;
  const hw = spline.halfWidth;
  const res = out || {
    gripMul: 1,
    frontGrip: 1,
    rearGrip: 1,
    gripPct: 0,
    pureGripPct: 0,
    rubber: 0,
    marbles: 0,
    slipAngleRad: 0,
    slipDeg: 0,
    rearSlipRad: 0,
    rearSlipDeg: 0,
    frontSlipRad: 0,
    fyFront: 0,
    fyRear: 0,
    scrub: 0,
    rlS: 0, rlD: 0, rrS: 0, rrD: 0,
  };

  for (let i = 0; i < 4; i++) {
    const w = WHEEL_OFFSETS[i];
    const wx = car.x + sinH * w.fwd + rightX * w.right;
    const wz = car.z + cosH * w.fwd + rightZ * w.right;

    const dx = wx - smp.x;
    const dz = wz - smp.z;
    const ws = smp.s + dx * smp.tx + dz * smp.tz;
    const wd = dx * smp.rx + dz * smp.rz;

    if (w.name === 'rl') { res.rlS = ws; res.rlD = wd; }
    else if (w.name === 'rr') { res.rrS = ws; res.rrD = wd; }

    const g = gripMap.sampleGripInto(ws, wd, car.spec.marbleResist);

    // Grass / gravel verge grip drop outside kerbs
    const offTrack = Math.max(0, Math.abs(wd) - (hw + 0.9));
    const grassPenalty = offTrack > 0 ? Math.min(0.42, offTrack * 0.17) : 0;
    const wheelGrip = Math.max(0.42, g.gripMul - grassPenalty);

    if (w.isFront) frontGrip += wheelGrip;
    else rearGrip += wheelGrip;

    sumGripPct += g.gripPct;
    pureGripPctSum += g.pureGripPct;
    sumRubber += g.rubber;
    sumMarbles += g.marbles;
  }

  frontGrip *= 0.5;
  rearGrip *= 0.5;

  res.frontGrip = frontGrip * car.spec.baseGrip;
  res.rearGrip = rearGrip * car.spec.baseGrip;
  res.gripMul = (res.frontGrip + res.rearGrip) * 0.5;
  res.gripPct = sumGripPct * 0.25;
  res.pureGripPct = pureGripPctSum * 0.25;
  res.rubber = sumRubber * 0.25;
  res.marbles = sumMarbles * 0.25;

  const speed = Math.hypot(car.vx, car.vz);
  if (speed > 2.0) {
    const vFwd = car.vx * sinH + car.vz * cosH;
    const vLat = car.vx * rightX + car.vz * rightZ;
    const vLong = Math.max(3.5, Math.abs(vFwd));
    const vLatFront = vLat - car.yawRate * AXLE_LF;
    const vLatRear = vLat + car.yawRate * AXLE_LR;
    const steerRad = car.steerAngle * MAX_STEER_RAD;

    res.slipAngleRad = Math.atan2(vLat, vLong);
    res.frontSlipRad = Math.atan2(vLatFront, vLong) - steerRad;
    res.rearSlipRad = Math.atan2(vLatRear, vLong);
  } else {
    res.slipAngleRad = 0;
    res.frontSlipRad = 0;
    res.rearSlipRad = 0;
  }
  res.slipDeg = (res.slipAngleRad * 180) / Math.PI;
  res.rearSlipDeg = (res.rearSlipRad * 180) / Math.PI;

  const rearSlide = car.spec.rearSlide || 1.0;
  const loadTransfer = car.brake * 0.14 - car.throttle * 0.04;
  const frontLoad = Math.max(0.45, Math.min(0.62, 0.51 + loadTransfer));
  const rearLoad = 1.0 - frontLoad;
  // Friction circle: throttle in RWD drift cars softens rear lateral grip for smooth progressive oversteer
  const rearTractionUse = Math.min(0.19, car.throttle * 0.11 * Math.max(0.3, rearSlide - 0.7));
  const frontCap = res.frontGrip * frontLoad * 60.0;
  const rearCap = (res.rearGrip * rearLoad * (1 - rearTractionUse) / (0.96 + Math.max(0, rearSlide - 1.0) * 0.14)) * 58.0;

  res.fyFront = lateralForceRatio(res.frontSlipRad, 0.16, 0.88) * frontCap;
  res.fyRear = lateralForceRatio(res.rearSlipRad, 0.14, 0.78) * rearCap;

  const absRearSlip = Math.abs(res.rearSlipRad);
  const brakeScrub = car.brake > 0.40 && speed > 16 ? car.brake * 0.55 : 0;
  const marbleScrub = res.marbles > 0.22 && speed > 14 ? res.marbles * 0.35 : 0;
  res.scrub = Math.min(1.0, Math.max(0, (absRearSlip - 0.06) * 3.4) + brakeScrub + marbleScrub);

  return res;
}
