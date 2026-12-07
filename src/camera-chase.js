// Dynamic chase camera tuned for a dramatic close-up hero car silhouette + sweeping rubber ribbon ahead,
// plus photo-finish gantry camera and golden-hour atlas preview camera.
import * as THREE from 'three';

export class ChaseCamera {
  constructor(camera) {
    this.camera = camera;
    this.pos = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.swingRad = 0;
    this.initialized = false;
    this._targetPos = new THREE.Vector3();
    this._targetLook = new THREE.Vector3();
    this._spline = null;
    this._wallBoxes = [];
    this._smpTmp = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, rx: 0, ry: 0, rz: 0, curvature: 0, idealD: 0, s: 0 };
  }

  setCollisionContext(spline, wallBoxes = []) {
    this._spline = spline || null;
    this._wallBoxes = Array.isArray(wallBoxes) ? wallBoxes : [];
  }

  // Cheap raycast car -> camPos against precomputed wall/building OBBs and trackside barrier corridor (zero allocs).
  // Pulls camPos cleanly in along the ray on any hit so chase camera never sits inside walls or buildings.
  _clampAgainstWalls(car, camPos) {
    const ox = car.x;
    const oy = (car.y || 0) + 1.10;
    const oz = car.z;
    const dx = camPos.x - ox;
    const dy = camPos.y - oy;
    const dz = camPos.z - oz;
    const pad = 0.58;
    let bestT = 1.0;

    // 1. Exact slab ray-vs-OBB against cheap list of building / grandstand / pit / wall boxes
    const boxes = this._wallBoxes;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      const rx = ox - b.cx;
      const ry = oy - b.cy;
      const rz = oz - b.cz;
      // Rotate origin & ray direction into box local frame (inverse yaw rotation)
      const cos = b.cos;
      const sin = b.sin;
      const lox = rx * cos - rz * sin;
      const loz = rx * sin + rz * cos;
      const ldx = dx * cos - dz * sin;
      const ldz = dx * sin + dz * cos;

      const hx = b.hx + pad;
      const hy = b.hy + pad;
      const hz = b.hz + pad;

      let tmin = 0.0;
      let tmax = bestT;

      // X slab
      if (Math.abs(ldx) < 1e-6) {
        if (lox < -hx || lox > hx) continue;
      } else {
        let t1 = (-hx - lox) / ldx;
        let t2 = (hx - lox) / ldx;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        if (t1 > tmin) tmin = t1;
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) continue;
      }
      // Y slab
      if (Math.abs(dy) < 1e-6) {
        if (ry < -hy || ry > hy) continue;
      } else {
        let t1 = (-hy - ry) / dy;
        let t2 = (hy - ry) / dy;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        if (t1 > tmin) tmin = t1;
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) continue;
      }
      // Z slab
      if (Math.abs(ldz) < 1e-6) {
        if (loz < -hz || loz > hz) continue;
      } else {
        let t1 = (-hz - loz) / ldz;
        let t2 = (hz - loz) / ldz;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        if (t1 > tmin) tmin = t1;
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) continue;
      }

      if (tmin >= 0 && tmin < bestT) {
        bestT = tmin;
      }
    }

    // 2. Trackside concrete barrier corridor guard (barriers sit at |d| = hw + 3.55, height ~3.4 with catch fence)
    const sp = this._spline;
    if (sp && camPos.y < (car.y || 0) + 3.4) {
      const maxCamD = sp.halfWidth + 2.55;
      for (let s = 1; s <= 4; s++) {
        const tf = (s / 4) * bestT;
        const px = ox + dx * tf;
        const pz = oz + dz * tf;
        const proj = sp.projectPoint(px, pz, car.s, this._smpTmp);
        if (Math.abs(proj.d) > maxCamD) {
          // Binary refine corridor boundary hit between prev sample and tf
          let lo = ((s - 1) / 4) * bestT;
          let hi = tf;
          for (let it = 0; it < 4; it++) {
            const mid = (lo + hi) * 0.5;
            const mp = sp.projectPoint(ox + dx * mid, oz + dz * mid, car.s, this._smpTmp);
            if (Math.abs(mp.d) > maxCamD) hi = mid;
            else lo = mid;
          }
          if (lo < bestT) bestT = lo;
          break;
        }
      }
    }

    if (bestT < 0.999) {
      const pulled = Math.max(0.32, bestT - 0.06);
      camPos.set(ox + dx * pulled, oy + dy * pulled + (1 - pulled) * 0.45, oz + dz * pulled);
    }
  }

  reset() {
    this.swingRad = 0;
    this.initialized = false;
    this.camera.clearViewOffset();
  }

  updateChase(car, dt, snap = false, camMode = 'chase') {
    this.camera.clearViewOffset();

    // Swing chase cam side-on during a drift so the AE86 fills >=40% frame width with full curved tyre-smoke plume behind both rear wheels
    const slipRad = (car.slipDeg || 0) * (Math.PI / 180);
    const maxSwing = (35 * Math.PI) / 180;
    const rawSwing = Math.sign(slipRad) * Math.min(maxSwing, Math.max(0, (Math.abs(slipRad) - 0.03) * 1.45));
    if (snap || !this.initialized) {
      this.swingRad = rawSwing;
    } else {
      this.swingRad += (rawSwing - this.swingRad) * Math.min(1, 6.5 * dt);
    }

    const driftSide = Math.sign(car.slipDeg || car.yawRate || 1) || 1;
    let fov = 44;
    if (camMode === 'low34') {
      const a = car.heading + driftSide * 0.70;
      this._targetPos.set(car.x + Math.sin(a) * 5.6, car.y + 1.45, car.z + Math.cos(a) * 5.6);
      this._targetLook.set(car.x - Math.sin(car.heading) * 1.0, car.y + 0.72, car.z - Math.cos(car.heading) * 1.0);
      fov = 43;
    } else if (camMode === 'side34') {
      const a = car.heading + driftSide * 0.62;
      this._targetPos.set(car.x - Math.sin(a) * 5.8, car.y + 1.92, car.z - Math.cos(a) * 5.8);
      this._targetLook.set(car.x + Math.sin(car.heading) * 3.8, car.y + 0.84, car.z + Math.cos(car.heading) * 3.8);
    } else {
      const camAngle = car.heading + this.swingRad;
      const sinC = Math.sin(camAngle);
      const cosC = Math.cos(camAngle);
      const rightCX = -cosC;
      const rightCZ = sinC;
      const slideFrac = Math.min(1, Math.abs(this.swingRad) / maxSwing);
      const dist = 5.65 + slideFrac * 0.25;
      const height = 2.08 - slideFrac * 0.08;
      // Offset look slightly toward the inside of the slide so the AE86 centers cleanly at ~48% W, clear of tower & speedo,
      // while leaving open asphalt below the rear tyres for the dramatic drift smoke plume!
      const latShift = -driftSide * (0.42 + slideFrac * 0.36);
      this._targetPos.set(car.x - sinC * dist, car.y + height, car.z - cosC * dist);
      this._targetLook.set(
        car.x + sinC * (3.6 - slideFrac * 0.85) + rightCX * latShift,
        car.y + 0.56,
        car.z + cosC * (3.6 - slideFrac * 0.85) + rightCZ * latShift,
      );
    }

    if (!this.initialized || snap) {
      this.pos.copy(this._targetPos);
      this.look.copy(this._targetLook);
      this.initialized = true;
    } else {
      const kPos = Math.min(1, 9.5 * dt);
      const kLook = Math.min(1, 13.0 * dt);
      this.pos.lerp(this._targetPos, kPos);
      this.look.lerp(this._targetLook, kLook);
    }

    this._clampAgainstWalls(car, this.pos);

    this.camera.fov = fov;
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.look);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  setPhotoFinishView(spline, winnerCar, runnerUpCar, aspect = 16 / 9, camMode = 'chase') {
    this.camera.clearViewOffset();
    const startSmp = spline.sampleAtS(0);
    const midY = (winnerCar.y + runnerUpCar.y) * 0.5;
    const fwdX = startSmp.tx;
    const fwdZ = startSmp.tz;
    const rightX = startSmp.rx;
    const rightZ = startSmp.rz;

    // Side-3/4 photo-finish line camera elevated just enough that BOTH YOU (AE86, nearest/biggest)
    // and P2 (KOW, far lane) read 100% cleanly side-by-side with the nose gap across the checkered line
    // and the crisp cheering grandstand crowd framed behind them.
    this.camera.aspect = aspect;
    const hw = spline.halfWidth;
    const camSide = winnerCar.d >= runnerUpCar.d ? 1 : -1;
    const spanDist = Math.min(hw + 1.45, 9.05);
    const fwdOff = camMode === 'low34' ? 4.2 : (camMode === 'side34' ? 2.4 : 3.2);
    const camY = camMode === 'low34' ? 2.55 : (camMode === 'side34' ? 3.25 : 3.05);
    this.camera.fov = camMode === 'low34' ? 38 : 40;
    const targetX = winnerCar.x * 0.52 + runnerUpCar.x * 0.48;
    const targetZ = winnerCar.z * 0.52 + runnerUpCar.z * 0.48;
    this.camera.position.set(
      startSmp.x + fwdX * fwdOff + rightX * (camSide * spanDist),
      midY + camY,
      startSmp.z + fwdZ * fwdOff + rightZ * (camSide * spanDist),
    );
    this.camera.lookAt(
      targetX - fwdX * 0.45 - rightX * (camSide * 0.35),
      midY + 1.05,
      targetZ - fwdZ * 0.45 - rightZ * (camSide * 0.35),
    );
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  setFinishBackdropView(spline) {
    this.camera.clearViewOffset();
    this.camera.aspect = (window.innerWidth || 1280) / (window.innerHeight || 720);
    const smp = spline.sampleAtS(spline.length * 0.94);
    this.camera.fov = 45;
    this.camera.position.set(
      smp.x - smp.tx * 10 + smp.rx * 5.5,
      smp.y + 4.8,
      smp.z - smp.tz * 10 + smp.rz * 5.5,
    );
    this.camera.lookAt(smp.x + smp.tx * 24, smp.y + 1.4, smp.z + smp.tz * 24);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  setAtlasBackdropView(spline) {
    this.camera.clearViewOffset();
    const smp = spline.sampleAtS(spline.length * (spline.def.coverTargetS || 0.20));
    this.camera.fov = 46;
    this.camera.position.set(
      smp.x - smp.tx * 22 + smp.rx * 10,
      smp.y + 8.5,
      smp.z - smp.tz * 22 + smp.rz * 10,
    );
    this.camera.lookAt(smp.x + smp.tx * 14, smp.y + 0.8, smp.z + smp.tz * 14);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }
}
