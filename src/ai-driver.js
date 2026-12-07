// AI racing driver: follows the rubbered racing line with lateral offsets, brakes for corners,
// weaves off-line to overtake (risking marbles), and writes to the shared GripMap.

const _lookSmp = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, rx: 0, ry: 0, rz: 0, curvature: 0, idealD: 0, s: 0 };
const _aheadSmp = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, rx: 0, ry: 0, rz: 0, curvature: 0, idealD: 0, s: 0 };
const _aiCtrl = { throttle: 0, brake: 0, steer: 0 };

export function computeAiControls(car, allCars, spline, gripMap, dt, paceAdjust = 0) {
  const hw = spline.halfWidth;
  const len = spline.length;

  if (car.aiPassTimer > 0) {
    car.aiPassTimer = Math.max(0, car.aiPassTimer - dt);
    if (car.aiPassTimer <= 0) car.aiPassOffset = 0;
  }

  let blockedAhead = false;
  let drafting = false;
  let blockerD = 0;
  for (let i = 0; i < allCars.length; i++) {
    const other = allCars[i];
    if (other === car) continue;
    if (Math.abs((other.y || 0) - (car.y || 0)) > 2.2) continue;
    let ds = other.s - car.s;
    if (ds < -len * 0.5) ds += len;
    if (ds > len * 0.5) ds -= len;
    if (ds > 2.2 && ds < 22.0 && Math.abs(other.d - car.d) < 2.8) {
      drafting = true;
      if (ds < 14.5) {
        blockedAhead = true;
        blockerD = other.d;
        break;
      }
    }
  }

  // Look ahead scales smoothly with velocity (zero low-speed weaving)
  const lookDist = 11 + car.speed * 0.25;
  const look = spline.sampleAtS(car.s + lookDist, _lookSmp);

  if (blockedAhead && car.aiPassTimer <= 0) {
    // Pick the clearer side that preserves grip rather than diving blind into heavy marbles
    const offMag = 2.2 + car.driver.aggro * 1.1;
    const candL = Math.max(-hw * 0.78, Math.min(hw * 0.78, look.idealD - offMag));
    const candR = Math.max(-hw * 0.78, Math.min(hw * 0.78, look.idealD + offMag));
    const gL = gripMap.sampleGripInto(car.s + 16, candL, car.spec.marbleResist).gripMul;
    const gR = gripMap.sampleGripInto(car.s + 16, candR, car.spec.marbleResist).gripMul;
    const preferRight = blockerD <= 0 ? 1 : -1;
    const chosen = Math.abs(gL - gR) > 0.08 ? (gR > gL ? 1 : -1) : preferRight;
    car.aiPassOffset = chosen * offMag;
    car.aiPassTimer = 1.15;
  }

  // Ideal line + driver's natural line bias + side-by-side finish straight sprint (YOU takes near-camera +d lane)
  let sprintOffset = 0;
  if ((car.lap >= 5 && car.s > len * 0.88) || car.finished) {
    if (car.isPlayer) sprintOffset = 1.45;
    else if (car.id === 1) sprintOffset = -1.95;
  }
  const desiredD = Math.max(
    -hw * 0.78,
    Math.min(hw * 0.78, look.idealD + sprintOffset + car.driver.lineBias * hw * 0.34 + car.aiPassOffset),
  );
  car.aiTargetD += (desiredD - car.aiTargetD) * Math.min(1, 5.2 * dt);

  // Lateral trim keeping cars centered right on the rubber ribbon (idealD) instead of cutting inside kerbs
  const latCorrection = Math.max(-2.8, Math.min(2.8, (car.aiTargetD - car.d) * 0.95));
  const aimD = Math.max(-hw * 0.85, Math.min(hw * 0.85, car.aiTargetD + latCorrection));
  const tx = look.x + look.rx * aimD;
  const tz = look.z + look.rz * aimD;
  const desiredHeading = Math.atan2(tx - car.x, tz - car.z);

  // Real tyre-slip drift steering: command front slip angle alphaF relative to CG slip vector
  // so entry turns in smoothly and mid-corner naturally COUNTERSTEERS front wheels toward corner exit!
  const velHeading = car.speed > 6 ? Math.atan2(car.vx, car.vz) : car.heading;
  let courseErr = desiredHeading - velHeading;
  while (courseErr > Math.PI) courseErr -= Math.PI * 2;
  while (courseErr < -Math.PI) courseErr += Math.PI * 2;

  const slipRad = (car.slipDeg || 0) * (Math.PI / 180);
  const isDrift = (car.spec.rearSlide || 1.0) >= 1.5;
  const absK = Math.abs(look.curvature);
  const lineAlign = Math.max(0.25, 1.0 - Math.abs(car.d - car.aiTargetD) * 0.18);
  const onTrack = Math.abs(car.d - car.aiTargetD) < 4.5 && car.speed > 24;
  const targetSlip = isDrift && onTrack && absK > 0.0040
    ? -Math.sign(look.curvature) * Math.min(0.41, absK * 30) * lineAlign
    : 0;
  // PD drift controller: command yaw velocity proportional to slip deficit, damping overshoot smoothly at 20-24 deg
  const targetYaw = -look.curvature * car.speed + (targetSlip - slipRad) * 2.4;
  const yawErr = car.yawRate - targetYaw;
  const rawAlphaF = courseErr * 0.78 + (targetSlip - slipRad) * (isDrift ? 0.72 : 0.45) - yawErr * 0.11;
  const desiredAlphaF = Math.max(-0.16, Math.min(0.16, rawAlphaF));
  const desiredWheelRad = slipRad - desiredAlphaF;
  const steer = Math.max(-1, Math.min(1, desiredWheelRad / 0.68));

  // Scan upcoming curvature to set cornering speed, amplified by live GripMap grip!
  let maxK = Math.abs(car._sample.curvature);
  for (let dLook = 10; dLook <= 58; dLook += 12) {
    const a = spline.sampleAtS(car.s + dLook, _aheadSmp);
    const ak = Math.abs(a.curvature);
    if (ak > maxK) maxK = ak;
  }

  const aheadGrip = gripMap.sampleGripInto(car.s + 18, car.aiTargetD, car.spec.marbleResist).gripMul;
  const rhythm = Math.sin(car.lap * 1.7 + car.id * 2.1 + car.s * 0.008) * 0.018;
  const draftBonus = drafting && paceAdjust >= 0 ? 0.030 : 0;
  const straightMul = car.driver.skill + paceAdjust + rhythm + draftBonus;
  const cornerMul = car.driver.skill + Math.max(-0.24, Math.min(0.11, paceAdjust * 0.85)) + rhythm + draftBonus;

  // High-speed circuit cornering grip envelope tuned to match the real 4-wheel tyre model
  const effectiveCornerGrip = aheadGrip * (0.68 + 0.32 * car.spec.baseGrip + (car.spec.driftSpeedKeep || 0) * 0.12);
  const cornerCap = maxK > 0.003
    ? Math.sqrt((43.5 * effectiveCornerGrip) / Math.max(0.003, maxK))
    : car.spec.topSpeed;
  const targetSpeed = Math.min(car.spec.topSpeed * straightMul, cornerCap * cornerMul);

  let throttle = 1.0;
  let brake = 0.0;
  if (car.speed > targetSpeed + 2.0) {
    throttle = 0.0;
    brake = Math.min(1.0, (car.speed - targetSpeed) * 0.15);
  } else if (car.speed > targetSpeed - 1.5) {
    throttle = 0.62;
  }

  _aiCtrl.throttle = throttle;
  _aiCtrl.brake = brake;
  _aiCtrl.steer = steer;
  return _aiCtrl;
}
