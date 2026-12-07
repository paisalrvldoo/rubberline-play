// Pooled instanced sparks, celebratory finish confetti, and glowing stadium flares (3 draw calls, zero per-frame allocs).
import * as THREE from 'three';
import { createRandom } from './random.js';

const MAX_SPARKS = 220;
const MAX_CONFETTI = 320;
const MAX_FLARES = 84;

function makeGlowSpriteTexture(innerHex, midHex) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, innerHex);
  g.addColorStop(0.32, midHex);
  g.addColorStop(1, 'rgba(255, 160, 60, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class RaceVfxSystem {
  constructor() {
    this.group = new THREE.Group();
    this._dummy = new THREE.Object3D();
    this._col = new THREE.Color();

    // 1. Slim fiery golden-amber drifting/scrape spark streaks
    const sparkGeo = new THREE.BoxGeometry(0.018, 0.018, 0.36);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffd26a,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_SPARKS);
    this.sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sparkMesh.frustumCulled = false;
    this.sparkLife = new Float32Array(MAX_SPARKS);
    this.sparkMax = new Float32Array(MAX_SPARKS);
    this.spx = new Float32Array(MAX_SPARKS);
    this.spy = new Float32Array(MAX_SPARKS);
    this.spz = new Float32Array(MAX_SPARKS);
    this.svx = new Float32Array(MAX_SPARKS);
    this.svy = new Float32Array(MAX_SPARKS);
    this.svz = new Float32Array(MAX_SPARKS);
    this.sparkCursor = 0;
    this.sparkAccum = 0;
    this.activeSparks = 0;
    for (let i = 0; i < MAX_SPARKS; i++) {
      this._col.setHex(i % 3 === 0 ? 0xfff8c8 : (i % 3 === 1 ? 0xffb838 : 0xff6e24));
      this.sparkMesh.setColorAt(i, this._col);
    }
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
    this.group.add(this.sparkMesh);

    // 2. Celebratory airborne fluttering confetti ribbons at finish gantry (never flat slabs on road)
    const confGeo = new THREE.PlaneGeometry(0.24, 0.13);
    const confMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    this.confettiMesh = new THREE.InstancedMesh(confGeo, confMat, MAX_CONFETTI);
    this.confettiMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.confettiMesh.frustumCulled = false;
    this.confLife = new Float32Array(MAX_CONFETTI);
    this.cpx = new Float32Array(MAX_CONFETTI);
    this.cpy = new Float32Array(MAX_CONFETTI);
    this.cpz = new Float32Array(MAX_CONFETTI);
    this.cvx = new Float32Array(MAX_CONFETTI);
    this.cvy = new Float32Array(MAX_CONFETTI);
    this.cvz = new Float32Array(MAX_CONFETTI);
    this.crot = new Float32Array(MAX_CONFETTI * 3);
    this.activeConfetti = 0;
    const confPalette = [0xffd84a, 0xff4e42, 0x38bdf8, 0xffffff, 0x22c55e, 0xf97316, 0xf472b6];
    for (let i = 0; i < MAX_CONFETTI; i++) {
      this._col.setHex(confPalette[i % confPalette.length]);
      this.confettiMesh.setColorAt(i, this._col);
    }
    if (this.confettiMesh.instanceColor) this.confettiMesh.instanceColor.needsUpdate = true;
    this.group.add(this.confettiMesh);

    // 3. Soft glowing stadium flares & amber celebration plumes
    const flareGeo = new THREE.PlaneGeometry(1, 1);
    const flareMat = new THREE.MeshBasicMaterial({
      map: makeGlowSpriteTexture('rgba(255,252,230,0.95)', 'rgba(255,130,52,0.52)'),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.flareMesh = new THREE.InstancedMesh(flareGeo, flareMat, MAX_FLARES);
    this.flareMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.flareMesh.frustumCulled = false;
    this.flareData = [];
    this.group.add(this.flareMesh);

    // 4. Dramatic photo-finish camera-flash / light streak across the finish line (shown only in burstFinishCelebration)
    const streakGeo = new THREE.PlaneGeometry(0.45, 7.5);
    const streakMat = new THREE.MeshBasicMaterial({
      map: makeGlowSpriteTexture('rgba(255,255,248,0.92)', 'rgba(255,214,120,0.34)'),
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.flashStreakGroup = new THREE.Group();
    this.flashStreakGroup.visible = false;
    this._flashBeamA = new THREE.Mesh(streakGeo, streakMat);
    this._flashBeamB = new THREE.Mesh(new THREE.PlaneGeometry(18.0, 0.55), streakMat);
    this._flashCore = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.8), streakMat);
    this.flashStreakGroup.add(this._flashBeamA, this._flashBeamB, this._flashCore);
    this.group.add(this.flashStreakGroup);

    this.reset();
  }

  reset() {
    this.sparkLife.fill(0);
    this.confLife.fill(0);
    this.flareData.length = 0;
    this.sparkMesh.count = 0;
    this.confettiMesh.count = 0;
    this.flareMesh.count = 0;
    this.sparkMesh.visible = false;
    this.confettiMesh.visible = false;
    this.flareMesh.visible = false;
    if (this.flashStreakGroup) this.flashStreakGroup.visible = false;
    this.activeSparks = 0;
    this.activeConfetti = 0;
  }

  emitSparks(car, dt, forceBurst = false) {
    const absSlip = Math.abs(car.rearSlipDeg || car.slipDeg || 0);
    const hot = forceBurst || (absSlip >= 11 && car.speed > 18);
    if (!hot) return;
    const rate = forceBurst ? 110 : (28 + absSlip * 2.2);
    this.sparkAccum += dt * rate;
    const sinH = Math.sin(car.heading);
    const cosH = Math.cos(car.heading);
    const rightX = -cosH;
    const rightZ = sinH;
    const vNorm = Math.max(10, car.speed);
    const bx = -car.vx / vNorm;
    const bz = -car.vz / vNorm;

    while (this.sparkAccum >= 1) {
      this.sparkAccum -= 1;
      const i = this.sparkCursor;
      this.sparkCursor = (this.sparkCursor + 1) % MAX_SPARKS;
      const side = (i & 1) === 0 ? -0.94 : 0.94;
      const j = ((i * 17) % 11 - 5) * 0.10;
      this.spx[i] = car.x - sinH * (1.55 + (i % 4) * 0.25) + rightX * (side + j * 0.25);
      this.spy[i] = car.y + 0.055 + (i % 3) * 0.02;
      this.spz[i] = car.z - cosH * (1.55 + (i % 4) * 0.25) + rightZ * (side + j * 0.25);
      const spd = 12 + (i % 7) * 2.1;
      this.svx[i] = bx * spd + rightX * (side * 1.4 + j * 2.0);
      this.svy[i] = 0.28 + (i % 5) * 0.12;
      this.svz[i] = bz * spd + rightZ * (side * 1.4 + j * 2.0);
      if (this.sparkLife[i] <= 0) this.activeSparks++;
      this.sparkMax[i] = 0.28 + (i % 4) * 0.06;
      this.sparkLife[i] = this.sparkMax[i];
    }
  }

  emitContactSparks(x, y, z, vx = 0, vz = 0, count = 6) {
    for (let k = 0; k < count; k++) {
      const i = this.sparkCursor;
      this.sparkCursor = (this.sparkCursor + 1) % MAX_SPARKS;
      const ang = (k / count) * Math.PI * 2 + (i % 7) * 0.4;
      const spd = 4.5 + (k % 3) * 2.4;
      this.spx[i] = x + Math.cos(ang) * 0.18;
      this.spy[i] = y + (k % 3) * 0.06;
      this.spz[i] = z + Math.sin(ang) * 0.18;
      this.svx[i] = vx * 0.45 + Math.cos(ang) * spd;
      this.svy[i] = 1.6 + (k % 4) * 0.65;
      this.svz[i] = vz * 0.45 + Math.sin(ang) * spd;
      if (this.sparkLife[i] <= 0) this.activeSparks++;
      this.sparkMax[i] = 0.24 + (k % 3) * 0.05;
      this.sparkLife[i] = this.sparkMax[i];
    }
  }

  burstFinishCelebration(spline, seed = 1) {
    const rng = createRandom(seed * 4129 + 91);
    const s0 = spline.sampleAtS(0);
    const hw = spline.halfWidth;

    // Burst 140 crisp airborne confetti ribbons framing the upper gantry & finish air (clear of cars)
    for (let i = 0; i < 140; i++) {
      const along = (rng() - 0.52) * 18;
      const lat = (rng() - 0.62) * (hw * 1.9);
      const h = 2.0 + rng() * 3.8;
      this.cpx[i] = s0.x + s0.tx * along + s0.rx * lat;
      this.cpy[i] = s0.y + h;
      this.cpz[i] = s0.z + s0.tz * along + s0.rz * lat;
      this.cvx[i] = (rng() - 0.5) * 3.2 + s0.tx * 1.6;
      this.cvy[i] = -0.25 - rng() * 0.45;
      this.cvz[i] = (rng() - 0.5) * 3.2 + s0.tz * 1.6;
      this.crot[i * 3 + 0] = rng() * Math.PI * 2;
      this.crot[i * 3 + 1] = rng() * Math.PI * 2;
      this.crot[i * 3 + 2] = rng() * Math.PI * 2;
      this.confLife[i] = 2.4 + rng() * 1.4;
    }
    this.activeConfetti = 140;

    // Place glowing amber/gold gantry floodlights + camera-flash starbursts across packed grandstand tiers!
    this.flareData.length = 0;
    for (let k = -3; k <= 3; k++) {
      const lat = k * (hw * 0.34);
      this.flareData.push({
        x: s0.x + s0.rx * lat,
        y: s0.y + 4.85,
        z: s0.z + s0.rz * lat,
        size: 2.6 + (Math.abs(k) % 2) * 0.55,
      });
    }
    // Tall stadium floodlight towers glowing behind the finish grandstand
    for (const along of [-14, -4, 6, 16]) {
      this.flareData.push({
        x: s0.x + s0.tx * along - s0.rx * (hw + 14.0),
        y: s0.y + 9.2,
        z: s0.z + s0.tz * along - s0.rz * (hw + 14.0),
        size: 4.2,
      });
    }
    for (let k = -5; k <= 5; k++) {
      const along = k * 3.1;
      for (const side of [-1, 1]) {
        const lat = side * (hw + 11.5);
        for (let p = 0; p < 3; p++) {
          if (((k + p * 3 + (side > 0 ? 1 : 0)) & 1) !== 0) continue;
          this.flareData.push({
            x: s0.x + s0.tx * along + s0.rx * lat,
            y: s0.y + 2.1 + p * 1.55,
            z: s0.z + s0.tz * along + s0.rz * lat,
            size: 1.55 + ((k + p) & 1) * 1.05,
          });
        }
      }
    }

    // Position the crisp camera-flash accent high near the finish gantry so crowd & KOW stay razor clear
    if (this.flashStreakGroup) {
      this.flashStreakGroup.visible = true;
      this.flashStreakGroup.position.set(s0.x - s0.rx * (hw * 0.72), s0.y + 4.45, s0.z - s0.rz * (hw * 0.72));
      this._flashBeamA.position.set(0, 0.3, 0);
      this._flashBeamB.position.set(0, -0.25, 0);
      this._flashCore.position.set(0, -0.25, 0);
    }
  }

  stepPhysics(dt) {
    if (dt <= 0) return;
    let sc = 0;
    for (let i = 0; i < MAX_SPARKS; i++) {
      if (this.sparkLife[i] <= 0) continue;
      this.sparkLife[i] -= dt;
      if (this.sparkLife[i] <= 0) {
        this.sparkLife[i] = 0;
        continue;
      }
      this.svy[i] -= 14.0 * dt;
      this.spx[i] += this.svx[i] * dt;
      this.spy[i] = Math.max(0.04, this.spy[i] + this.svy[i] * dt);
      this.spz[i] += this.svz[i] * dt;
      sc++;
    }
    this.activeSparks = sc;

    let cc = 0;
    for (let i = 0; i < MAX_CONFETTI; i++) {
      if (this.confLife[i] <= 0) continue;
      this.confLife[i] -= dt;
      if (this.confLife[i] <= 0) {
        this.confLife[i] = 0;
        continue;
      }
      this.cpx[i] += this.cvx[i] * dt;
      this.cpy[i] = Math.max(1.35, this.cpy[i] + this.cvy[i] * dt);
      this.cpz[i] += this.cvz[i] * dt;
      this.crot[i * 3 + 0] += 5.2 * dt;
      this.crot[i * 3 + 1] += 3.8 * dt;
      cc++;
    }
    this.activeConfetti = cc;
  }

  syncMeshes(cameraQuat = null) {
    const dummy = this._dummy;
    if (this.activeSparks > 0 || this.sparkMesh.count > 0) {
      let sc = 0;
      for (let i = 0; i < MAX_SPARKS; i++) {
        if (this.sparkLife[i] <= 0) continue;
        const t = this.sparkLife[i] / this.sparkMax[i];
        dummy.position.set(this.spx[i], this.spy[i], this.spz[i]);
        const yaw = Math.atan2(this.svx[i], this.svz[i]);
        const pitch = -Math.atan2(this.svy[i], Math.hypot(this.svx[i], this.svz[i]) + 0.1);
        dummy.rotation.set(pitch, yaw, 0, 'YXZ');
        dummy.scale.set(0.8 + t * 0.5, 0.8 + t * 0.5, 0.65 + t * 1.35);
        dummy.updateMatrix();
        this.sparkMesh.setMatrixAt(sc++, dummy.matrix);
      }
      this.sparkMesh.count = sc;
      this.activeSparks = sc;
      this.sparkMesh.visible = sc > 0;
      if (sc > 0) this.sparkMesh.instanceMatrix.needsUpdate = true;
    }

    if (this.activeConfetti > 0 || this.confettiMesh.count > 0) {
      let cc = 0;
      for (let i = 0; i < MAX_CONFETTI; i++) {
        if (this.confLife[i] <= 0) continue;
        dummy.position.set(this.cpx[i], this.cpy[i], this.cpz[i]);
        dummy.rotation.set(this.crot[i * 3 + 0], this.crot[i * 3 + 1], this.crot[i * 3 + 2]);
        dummy.scale.set(1.2, 1.2, 1.2);
        dummy.updateMatrix();
        this.confettiMesh.setMatrixAt(cc++, dummy.matrix);
      }
      this.confettiMesh.count = cc;
      this.activeConfetti = cc;
      this.confettiMesh.visible = cc > 0;
      if (cc > 0) this.confettiMesh.instanceMatrix.needsUpdate = true;
    }

    const fc = Math.min(MAX_FLARES, this.flareData.length);
    if (fc > 0) {
      for (let i = 0; i < fc; i++) {
        const f = this.flareData[i];
        dummy.position.set(f.x, f.y, f.z);
        if (cameraQuat) dummy.quaternion.copy(cameraQuat);
        else dummy.rotation.set(0, 0, 0);
        dummy.scale.set(f.size, f.size, 1);
        dummy.updateMatrix();
        this.flareMesh.setMatrixAt(i, dummy.matrix);
      }
      this.flareMesh.count = fc;
      this.flareMesh.visible = true;
      this.flareMesh.instanceMatrix.needsUpdate = true;
    } else if (this.flareMesh.visible || this.flareMesh.count !== 0) {
      this.flareMesh.count = 0;
      this.flareMesh.visible = false;
    }
    if (this.flashStreakGroup && this.flashStreakGroup.visible && cameraQuat) {
      this.flashStreakGroup.quaternion.copy(cameraQuat);
    }
  }

  update(dt, cameraQuat = null) {
    if (dt > 0) this.stepPhysics(dt);
    this.syncMeshes(cameraQuat);
  }
}
