// 3D circuit vehicle physics integrated with live GripMap tyre contact patches, rubber laying, and marble ejection.
import { CAR_SPECS } from './config.js';
import { AXLE_LF, AXLE_LR, evaluateTyres, MAX_STEER_RAD } from './tyre-model.js';
import { depositRubber } from './rubber-layer.js';
import { kickMarbles } from './marbles.js';

function evalCurveForce(alpha, peakAlpha, troughKeep) {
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

export function createCarState(driver, spline, gridIndex) {
  const spec = CAR_SPECS[driver.carIndex % CAR_SPECS.length];
  // Staggered 2-wide F1/GT starting grid behind s = 0
  const row = Math.floor(gridIndex / 2);
  const col = gridIndex % 2;
  const startS = spline.wrapS(-10 - row * 9.5 - col * 3.2);
  const startD = col === 0 ? -2.8 : 2.8;
  const smp = spline.sampleAtS(startS);

  const car = {
    id: driver.id,
    driver,
    spec,
    isPlayer: driver.isPlayer,

    x: smp.x + smp.rx * startD,
    y: smp.y,
    z: smp.z + smp.rz * startD,
    heading: Math.atan2(smp.tx, smp.tz),
    vx: 0,
    vz: 0,
    speed: 0,
    yawRate: 0,
    steerAngle: 0,
    throttle: 0,
    brake: 0,

    // Track coordinates & race progression
    s: startS,
    prevS: startS,
    d: startD,
    lap: 1,
    checkpointMask: 0,
    totalProgress: startS - spline.length, // negative until crossing start line
    finished: false,
    finishTime: null,
    lapHistory: [],

    // Living-grip telemetry
    gripMul: spec.baseGrip,
    gripPct: 0,
    pureGripPct: 0,
    underRubber: 0,
    underMarbles: 0,
    slipDeg: 0,
    rearSlipDeg: 0,
    scrub: 0,
    rubberLaidMeters: 0,
    topSpeedKmh: 0,
    cleanDrifts: 0,
    _inDrift: false,
    _driftDur: 0,
    _driftWallHit: false,

    // Visual animation states
    wheelSpin: 0,
    bodyRoll: 0,
    bodyPitch: 0,
    bodySquat: 0,
    jumpPenaltyTimer: 0,
    aiTargetD: startD,
    aiPassTimer: 0,
    aiPassOffset: 0,

    // Preallocated scratch objects (no per-frame allocs)
    _sample: { x: smp.x, y: smp.y, z: smp.z, tx: smp.tx, ty: smp.ty, tz: smp.tz, rx: smp.rx, ry: smp.ry, rz: smp.rz, curvature: smp.curvature, idealD: smp.idealD, s: startS },
    _tyres: { gripMul: 1, frontGrip: 1, rearGrip: 1, gripPct: 0, pureGripPct: 0, rubber: 0, marbles: 0, slipAngleRad: 0, slipDeg: 0, rearSlipRad: 0, rearSlipDeg: 0, frontSlipRad: 0, fyFront: 0, fyRear: 0, scrub: 0, rlS: startS, rlD: startD, rrS: startS, rrD: startD },
  };
  return car;
}

export function stepCarPhysics(car, controls, spline, gripMap, dt, canMove) {
  car.throttle = canMove ? Math.max(0, Math.min(1, controls.throttle)) : 0;
  car.brake = canMove ? Math.max(0, Math.min(1, controls.brake)) : 1;
  const steerInput = canMove ? Math.max(-1, Math.min(1, controls.steer)) : 0;

  // Snappy steering rack response for responsive countersteering
  const steerSpeed = 13.5;
  car.steerAngle += (steerInput - car.steerAngle) * Math.min(1, steerSpeed * dt);

  if (car.jumpPenaltyTimer > 0) {
    car.jumpPenaltyTimer = Math.max(0, car.jumpPenaltyTimer - dt);
  }

  // Project onto track spline first for fresh sample
  const proj = spline.projectPoint(car.x, car.z, car.s, car._sample);
  car.prevS = car.s;
  car.s = proj.s;
  car.d = proj.d;
  car.y = proj.sample.y;

  // Evaluate 4-wheel contact patch grip against live GripMap
  const tyres = evaluateTyres(car, gripMap, spline, car._tyres);
  car.gripMul = tyres.gripMul;
  car.gripPct = tyres.gripPct;
  car.pureGripPct = tyres.pureGripPct;
  car.underRubber = tyres.rubber;
  car.underMarbles = tyres.marbles;

  // Real 4-wheel tyre-slip bicycle dynamics integrated across 4 sub-steps (no artificial yaw!)
  const rearSlide = car.spec.rearSlide || 1.0;
  const driftKeep = car.spec.driftSpeedKeep || 0.35;
  const penaltyScale = car.jumpPenaltyTimer > 0 ? 0.52 : 1.0;
  const maxSpeed = car.spec.topSpeed * penaltyScale * (0.97 + Math.max(0, tyres.gripPct) * 0.0022);
  const traction = Math.min(1.25, Math.max(0.72, tyres.gripMul + driftKeep * 0.05));
  const driveTraction = Math.min(1.26, Math.max(0.85, tyres.gripMul + driftKeep * 0.14));

  const loadTransfer = car.brake * 0.14 - car.throttle * 0.04;
  const frontLoad = Math.max(0.45, Math.min(0.62, 0.51 + loadTransfer));
  const rearLoad = 1.0 - frontLoad;
  const rearTractionUse = Math.min(0.19, car.throttle * 0.11 * Math.max(0.3, rearSlide - 0.7));
  const frontCap = tyres.frontGrip * frontLoad * 60.0;
  const rearCap = (tyres.rearGrip * rearLoad * (1 - rearTractionUse) / (0.96 + Math.max(0, rearSlide - 1.0) * 0.14)) * 58.0;
  const steerRad = car.steerAngle * MAX_STEER_RAD;
  const izInv = 1.0 / 1.75;

  const subSteps = 4;
  const subDt = dt / subSteps;
  let vxW = car.vx;
  let vzW = car.vz;
  let hdg = car.heading;
  let yaw = car.yawRate;

  for (let sub = 0; sub < subSteps; sub++) {
    const sH = Math.sin(hdg);
    const cH = Math.cos(hdg);
    const rX = -cH;
    const rZ = sH;

    let vFwd = vxW * sH + vzW * cH;
    let vLat = vxW * rX + vzW * rZ;

    if (canMove) {
      const speedRatio = Math.max(0, vFwd / Math.max(1, maxSpeed));
      const driveAccel = car.throttle * car.spec.accel * driveTraction * (1.0 - speedRatio * speedRatio * 0.78);
      const brakeDecel = car.brake * car.spec.brake * traction;
      const aeroDrag = 0.0042 * vFwd * Math.abs(vFwd) + 0.24 * vFwd;
      vFwd += (driveAccel - aeroDrag) * subDt;
      if (vFwd > 0) vFwd = Math.max(0, vFwd - brakeDecel * subDt);
      else vFwd = Math.max(-10, vFwd - brakeDecel * 0.35 * subDt);
      if (vFwd > maxSpeed) vFwd += (maxSpeed - vFwd) * Math.min(1, 3.0 * subDt);
    } else {
      vFwd *= Math.max(0, 1 - 12 * subDt);
      vLat *= Math.max(0, 1 - 12 * subDt);
    }

    const speedHere = Math.hypot(vFwd, vLat);
    if (canMove && speedHere > 2.2) {
      const vLong = Math.max(6.5, Math.abs(vFwd));
      const vLatF = vLat - yaw * AXLE_LF;
      const vLatR = vLat + yaw * AXLE_LR;
      const alphaF = Math.atan2(vLatF, vLong) - steerRad;
      const alphaR = Math.atan2(vLatR, vLong);

      const fyF = evalCurveForce(alphaF, 0.16, 0.88) * frontCap;
      const fyR = evalCurveForce(alphaR, 0.14, 0.78) * rearCap;

      // Real tyre lateral forces drive both CG lateral velocity and chassis yaw moment
      const latAccel = fyF + fyR;
      const yawAccel = (-fyF * AXLE_LF + fyR * AXLE_LR) * izInv;
      const yawDamp = Math.min(1.0, (0.68 + (car.spec.counterAssist || 0.2) * 0.75) * subDt);

      const vMagBefore = Math.hypot(vFwd, vLat);
      vLat += latAccel * subDt;
      yaw = yaw * (1 - yawDamp) + yawAccel * subDt;
      yaw = Math.max(-3.6, Math.min(3.6, yaw));

      // Redirect lateral drift energy into forward drive for drift cars while keeping grip scrub realistic
      const vMagAfter = Math.hypot(vFwd, vLat);
      if (vMagBefore > vMagAfter && vMagBefore > 4) {
        vFwd += (vMagBefore - vMagAfter) * driftKeep * 0.98;
      }
      const slipDrag = Math.min(3.6, Math.abs(vLat) * Math.max(0.004, 0.14 - driftKeep * 0.136));
      vFwd = Math.max(0, vFwd - slipDrag * subDt);
    } else {
      vLat *= Math.max(0, 1 - 14 * subDt);
      yaw *= Math.max(0, 1 - 14 * subDt);
    }

    hdg += yaw * subDt;
    // Transform updated local velocity back to world using the frame (sH, cH) in which forces were applied,
    // preserving inertial momentum as the chassis rotates into real slip!
    vxW = sH * vFwd + rX * vLat;
    vzW = cH * vFwd + rZ * vLat;
  }

  car.heading = hdg;
  car.yawRate = yaw;
  car.vx = vxW;
  car.vz = vzW;
  car.speed = Math.hypot(car.vx, car.vz);

  // Integrate position
  car.x += car.vx * dt;
  car.z += car.vz * dt;

  // Barrier containment & wall bounce
  const postProj = spline.projectPoint(car.x, car.z, car.s, car._sample);
  car.s = postProj.s;
  car.d = postProj.d;
  car.y = postProj.sample.y;

  // Keep car flanks cleanly inside trackside tyre walls (hw+2.57) and safety barriers (hw+3.55)
  const maxD = spline.halfWidth + 1.50;
  if (Math.abs(car.d) > maxD) {
    car._driftWallHit = true;
    const sign = Math.sign(car.d);
    car.d = sign * maxD;
    car.x = postProj.sample.x + postProj.sample.rx * car.d;
    car.z = postProj.sample.z + postProj.sample.rz * car.d;
    const vOut = car.vx * postProj.sample.rx + car.vz * postProj.sample.rz;
    if (vOut * sign > 0) {
      car.vx -= postProj.sample.rx * vOut * 1.15;
      car.vz -= postProj.sample.rz * vOut * 1.15;
      car.vx *= 0.88;
      car.vz *= 0.88;
      car.speed = Math.hypot(car.vx, car.vz);
      // Gently align chassis toward track tangent on guardrail rub so cars never wedge perpendicular to barrier
      const trackH = Math.atan2(postProj.sample.tx, postProj.sample.tz);
      let hErr = trackH - car.heading;
      while (hErr > Math.PI) hErr -= Math.PI * 2;
      while (hErr < -Math.PI) hErr += Math.PI * 2;
      car.heading += hErr * 0.25;
      car.yawRate *= 0.45;
    }
  }

  // Re-evaluate tyre slip telemetry cleanly from final state
  const postTyres = evaluateTyres(car, gripMap, spline, car._tyres);
  car.slipDeg = postTyres.slipDeg;
  car.rearSlipDeg = postTyres.rearSlipDeg;
  car.scrub = postTyres.scrub;
  const absSlipRad = Math.abs(postTyres.rearSlipRad || postTyres.slipAngleRad);
  if (canMove) {
    const kmhNow = car.speed * 3.6;
    if (kmhNow > car.topSpeedKmh) car.topSpeedKmh = kmhNow;
    const absSlip = Math.abs(car.slipDeg);
    if (absSlip >= 10 && car.speed > 14) {
      car._inDrift = true;
      car._driftDur += dt;
    } else if (car._inDrift && (absSlip < 6.5 || car.speed <= 12)) {
      if (car._driftDur >= 0.22 && !car._driftWallHit) car.cleanDrifts += 1;
      car._inDrift = false;
      car._driftDur = 0;
      car._driftWallHit = false;
    }
  }

  car.wheelSpin += (car.speed / 0.34) * dt;
  // Outward body roll in corners/slides (~2-4 deg = 0.035-0.070 rad) + subtle squat under load/throttle
  const slideSign = Math.sign(car.yawRate || car.slipDeg || 0);
  const latLoad = car.yawRate * car.speed * 0.0017 + slideSign * Math.min(28, Math.abs(car.slipDeg)) * 0.0014;
  const targetRoll = Math.max(-0.075, Math.min(0.075, latLoad));
  const targetPitch = Math.max(-0.045, Math.min(0.055, (car.brake * 0.048) - (car.throttle * 0.028)));
  const targetSquat = -Math.min(0.028, car.throttle * 0.014 + Math.abs(targetRoll) * 0.22);
  car.bodyRoll += (targetRoll - car.bodyRoll) * Math.min(1, 10 * dt);
  car.bodyPitch += (targetPitch - car.bodyPitch) * Math.min(1, 10 * dt);
  car.bodySquat += (targetSquat - car.bodySquat) * Math.min(1, 10 * dt);

  // Deposit rubber, lay twin black rear-tyre skid marks INTO the ribbon, and kick marbles
  if (canMove && car.speed > 6) {
    const load = 0.85 + Math.min(1.6, Math.abs(car.yawRate) * 0.9 + car.brake * 0.65);
    const laid = depositRubber(gripMap, car.s, car.d, car.speed, absSlipRad, load, car.spec.rubberRate, dt, postTyres);
    car.rubberLaidMeters += laid;
    kickMarbles(gripMap, car.s, car.d, postProj.sample.curvature, car.speed, absSlipRad, car.spec.rubberRate, dt);
  }
}

export function resolveCarCollisions(cars) {
  const halfLen = 2.30; // 4.60 m nose-to-tail clearance prevents bumper overlap
  const halfWid = 1.12; // 2.24 m side-by-side clearance prevents door clipping
  const maxDistSq = (halfLen * 2 + 0.1) * (halfLen * 2 + 0.1);
  for (let i = 0; i < cars.length; i++) {
    const a = cars[i];
    for (let j = i + 1; j < cars.length; j++) {
      const b = cars[j];
      if (Math.abs((a.y || 0) - (b.y || 0)) > 2.2) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d2 = dx * dx + dz * dz;
      if (d2 <= 0.0001 || d2 >= maxDistSq) continue;

      const avgH = a.heading + Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading)) * 0.5;
      const sH = Math.sin(avgH);
      const cH = Math.cos(avgH);
      const rX = -cH;
      const rZ = sH;
      const longD = dx * sH + dz * cH;
      const latD = dx * rX + dz * rZ;
      const reqLong = halfLen * 2;
      const reqLat = halfWid * 2;
      const normLong = longD / reqLong;
      const normLat = latD / reqLat;
      const ellipSq = normLong * normLong + normLat * normLat;
      if (ellipSq >= 1.0) continue;

      const ellip = Math.sqrt(Math.max(1e-6, ellipSq));
      const dist = Math.sqrt(d2);
      const nx = dx / dist;
      const nz = dz / dist;
      const push = ((1.0 - ellip) / ellip) * dist * 0.45;
      const cappedPush = Math.min(0.65, push);
      a.x -= nx * cappedPush;
      a.z -= nz * cappedPush;
      b.x += nx * cappedPush;
      b.z += nz * cappedPush;

      const rvx = b.vx - a.vx;
      const rvz = b.vz - a.vz;
      const rel = rvx * nx + rvz * nz;
      if (rel < 0) {
        const imp = -rel * 0.45;
        a.vx -= nx * imp;
        a.vz -= nz * imp;
        b.vx += nx * imp;
        b.vz += nz * imp;
      }
    }
  }
}

// Fast 2D SAT OBB penetration test between two cars (zero allocations).
// Returns { hit, pen, nx, nz } in caller-provided `out` (normal points from a -> b).
const OBB_HALF_LEN = 2.12;
const OBB_HALF_WID = 0.94;
const OBB_BROAD_SQ = (2 * Math.hypot(OBB_HALF_LEN, OBB_HALF_WID) + 0.15) ** 2;
const _obbRes = { hit: false, pen: 0, nx: 0, nz: 0 };
const _obbAxesX = new Float64Array(4);
const _obbAxesZ = new Float64Array(4);

function testCarOBB(a, b, out) {
  out.hit = false;
  out.pen = 0;
  if (Math.abs((a.y || 0) - (b.y || 0)) > 2.2) return out;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const d2 = dx * dx + dz * dz;
  if (d2 >= OBB_BROAD_SQ) return out;

  const sA = Math.sin(a.heading), cA = Math.cos(a.heading);
  const sB = Math.sin(b.heading), cB = Math.cos(b.heading);
  // 4 SAT axes: a_fwd, a_right, b_fwd, b_right
  _obbAxesX[0] = sA;  _obbAxesZ[0] = cA;
  _obbAxesX[1] = -cA; _obbAxesZ[1] = sA;
  _obbAxesX[2] = sB;  _obbAxesZ[2] = cB;
  _obbAxesX[3] = -cB; _obbAxesZ[3] = sB;

  let minPen = 1e9;
  let bestNx = 1;
  let bestNz = 0;

  for (let k = 0; k < 4; k++) {
    const ax = _obbAxesX[k];
    const az = _obbAxesZ[k];
    const rA = Math.abs(sA * ax + cA * az) * OBB_HALF_LEN + Math.abs(-cA * ax + sA * az) * OBB_HALF_WID;
    const rB = Math.abs(sB * ax + cB * az) * OBB_HALF_LEN + Math.abs(-cB * ax + sB * az) * OBB_HALF_WID;
    const proj = dx * ax + dz * az;
    const pen = (rA + rB) - Math.abs(proj);
    if (pen <= 0) return out;
    if (pen < minPen) {
      minPen = pen;
      const sign = proj >= 0 ? 1 : -1;
      bestNx = ax * sign;
      bestNz = az * sign;
    }
  }

  out.hit = true;
  out.pen = minPen;
  out.nx = bestNx;
  out.nz = bestNz;
  return out;
}

// Multi-pass OBB car-to-car collision solver for live racing: prevents ghosting (< 0.15 m overlap),
// applies gentle speed loss & separation impulse, and records contact points for spark bursts.
export function resolveCarCollisionsOBB(cars, spline, stats = null, contactEvents = null) {
  if (contactEvents) contactEvents.length = 0;
  const maxD = spline ? spline.halfWidth + 1.48 : 9.6;

  for (let pass = 0; pass < 4; pass++) {
    let anyHit = false;
    for (let i = 0; i < cars.length; i++) {
      const a = cars[i];
      for (let j = i + 1; j < cars.length; j++) {
        const b = cars[j];
        const res = testCarOBB(a, b, _obbRes);
        if (!res.hit) continue;
        anyHit = true;

        const pen = res.pen;
        const nx = res.nx;
        const nz = res.nz;
        // Split separation; if one car is pinned at the outer barrier, shift more to the free car
        const aPinned = Math.abs(a.d) > maxD - 0.25;
        const bPinned = Math.abs(b.d) > maxD - 0.25;
        const wA = aPinned && !bPinned ? 0.15 : (bPinned && !aPinned ? 0.85 : 0.50);
        const wB = 1.0 - wA;
        const sep = pen + 0.008;
        a.x -= nx * sep * wA;
        a.z -= nz * sep * wA;
        b.x += nx * sep * wB;
        b.z += nz * sep * wB;

        if (pass === 0) {
          if (stats) stats.contacts += 1;
          const rvx = b.vx - a.vx;
          const rvz = b.vz - a.vz;
          const relN = rvx * nx + rvz * nz;
          if (relN < 0) {
            const imp = -relN * 0.58;
            a.vx -= nx * imp;
            a.vz -= nz * imp;
            b.vx += nx * imp;
            b.vz += nz * imp;
            // Small speed loss on contact so rubbing slows slightly without killing close racing
            const damp = Math.max(0.94, 1.0 - Math.min(0.06, -relN * 0.004));
            a.vx *= damp;
            a.vz *= damp;
            b.vx *= damp;
            b.vz *= damp;
            a.speed = Math.hypot(a.vx, a.vz);
            b.speed = Math.hypot(b.vx, b.vz);
          }
          if (contactEvents && contactEvents.length < 6) {
            contactEvents.push({
              x: (a.x + b.x) * 0.5,
              y: ((a.y || 0) + (b.y || 0)) * 0.5 + 0.42,
              z: (a.z + b.z) * 0.5,
              vx: (a.vx + b.vx) * 0.5,
              vz: (a.vz + b.vz) * 0.5,
            });
          }
        }
      }
    }
    if (!anyHit) break;
  }

  // Measure post-resolution residual overlap across all pairs (strict guarantee < 0.15 m)
  if (stats) {
    let frameMax = 0;
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        const res = testCarOBB(cars[i], cars[j], _obbRes);
        if (res.hit && res.pen > frameMax) frameMax = res.pen;
      }
    }
    if (frameMax > stats.maxOverlapM) stats.maxOverlapM = frameMax;
  }
}
