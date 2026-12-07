// Volumetric dual-rear-wheel tyre smoke system (single pooled InstancedMesh, zero per-frame allocations).
// Caps live race smoke for fast SwiftShader FPS while keeping lush outer-wake drift plumes on cover.
import * as THREE from 'three';
import { CAR_FX_SPECS } from './car-fx-specs.js';

const MAX_SMOKE = 560;
const LIVE_SMOKE_CAP = 32;
const GRID_W = 160;
const GRID_H = 90;

function makeSmokeCloudTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  // Thick volumetric multi-lobe tyre-smoke puff: bright neutral white core, soft billowy edges
  const lobes = [
    [64, 60, 44, 'rgba(255,255,255,0.72)', 'rgba(232,235,240,0.30)'],
    [42, 68, 32, 'rgba(245,247,250,0.62)', 'rgba(214,218,226,0.22)'],
    [86, 66, 33, 'rgba(250,250,252,0.62)', 'rgba(218,222,230,0.22)'],
    [62, 40, 34, 'rgba(255,255,255,0.70)', 'rgba(236,238,242,0.26)'],
    [48, 48, 26, 'rgba(252,253,255,0.56)', 'rgba(225,228,234,0.20)'],
    [80, 50, 26, 'rgba(252,253,255,0.56)', 'rgba(225,228,234,0.20)'],
  ];
  for (const [cx, cy, r, c0, c1] of lobes) {
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    g.addColorStop(0.0, c0);
    g.addColorStop(0.55, c1);
    g.addColorStop(1.0, 'rgba(215,218,226,0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSmokeShader(tex) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: tex },
      uOpacity: { value: 0.84 },
    },
    vertexShader: `
      attribute vec3 aColor;
      attribute float aAlpha;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vUv = uv;
        vColor = aColor;
        vAlpha = aAlpha;
        vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec4 s = texture2D(uMap, vUv);
        float a = s.a * vAlpha * uOpacity;
        if (a < 0.015) discard;
        // Subtle volumetric self-shading + sunlit core highlight (replaces separate glow pass)
        float shade = 0.88 + vUv.y * 0.22 + s.a * 0.08;
        gl_FragColor = vec4(s.rgb * vColor * shade, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.NormalBlending,
  });
}

export class TyreSmokeSystem {
  constructor() {
    this.group = new THREE.Group();
    const tex = makeSmokeCloudTexture();

    const geoA = new THREE.PlaneGeometry(1.0, 0.94);
    this.colArr = new Float32Array(MAX_SMOKE * 3);
    this.alpArr = new Float32Array(MAX_SMOKE);
    this.colAttr = new THREE.InstancedBufferAttribute(this.colArr, 3);
    this.alpAttr = new THREE.InstancedBufferAttribute(this.alpArr, 1);
    this.colAttr.setUsage(THREE.DynamicDrawUsage);
    this.alpAttr.setUsage(THREE.DynamicDrawUsage);
    geoA.setAttribute('aColor', this.colAttr);
    geoA.setAttribute('aAlpha', this.alpAttr);
    this.mesh = new THREE.InstancedMesh(geoA, makeSmokeShader(tex), MAX_SMOKE);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
    this.group.add(this.mesh);

    this.life = new Float32Array(MAX_SMOKE);
    this.maxLife = new Float32Array(MAX_SMOKE);
    this.px = new Float32Array(MAX_SMOKE);
    this.py = new Float32Array(MAX_SMOKE);
    this.pz = new Float32Array(MAX_SMOKE);
    this.vx = new Float32Array(MAX_SMOKE);
    this.vy = new Float32Array(MAX_SMOKE);
    this.vz = new Float32Array(MAX_SMOKE);
    this.baseSize = new Float32Array(MAX_SMOKE);
    this.growSize = new Float32Array(MAX_SMOKE);
    this.spin = new Float32Array(MAX_SMOKE);
    this.tailMix = new Float32Array(MAX_SMOKE);
    this.cursor = 0;
    this.liveCursor = 0;
    this.activeCount = 0;
    this.maxUsed = LIVE_SMOKE_CAP;
    this.emitAccum = 0;
    this.windX = 0.6;
    this.windZ = -0.4;

    this._dummy = new THREE.Object3D();
    this._spinQ = new THREE.Quaternion();
    this._zAxis = new THREE.Vector3(0, 0, 1);
    this._projV = new THREE.Vector3();
    this._col = new THREE.Color();
    this._tailCol = new THREE.Color(0xff5240);
    this._sunCol = new THREE.Color(0xf6f6f4);
    this._coolCol = new THREE.Color(0xc4ccd8);
    this._grid = new Uint8Array(GRID_W * GRID_H);
    this.reset();
  }

  setSunTint(sunHex = 0xf6f6f4, windX = 0.6, windZ = -0.4) {
    // Keep tyre smoke convincingly white/warm-grey lit by sun (never orange fire!)
    this._sunCol.setHex(sunHex).lerp(new THREE.Color(0xfafbfc), 0.78);
    this.windX = windX;
    this.windZ = windZ;
  }

  reset() {
    this.life.fill(0);
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.activeCount = 0;
    this.maxUsed = LIVE_SMOKE_CAP;
    this.cursor = 0;
    this.liveCursor = 0;
    this.emitAccum = 0;
  }

  emitForCar(car, dt, forceBurst = false, denseHero = false, stationaryBurst = false) {
    const absSlip = Math.abs(car.rearSlipDeg || car.slipDeg || 0);
    const drifting = absSlip >= 9 && car.speed > 12;
    const active = forceBurst || drifting || (car.scrub > 0.24 && car.speed > 16);
    if (!active) return;

    const rate = denseHero
      ? (forceBurst ? 1320 : (1080 + Math.min(260, absSlip * 10.0)))
      : (forceBurst ? 48 : (drifting ? (22 + absSlip * 1.1) : (10 + car.scrub * 14)));
    this.emitAccum += dt * rate;
    const maxBatch = denseHero ? 60 : 16;
    if (this.emitAccum > maxBatch) this.emitAccum = maxBatch;
    if (denseHero) this.maxUsed = MAX_SMOKE;

    const sinH = Math.sin(car.heading);
    const cosH = Math.cos(car.heading);
    const rightX = -cosH;
    const rightZ = sinH;
    const spd = Math.max(8, car.speed);
    const trailX = -car.vx / spd;
    const trailZ = -car.vz / spd;
    // Slide direction curls wake outward along the drift arc well behind the rear bumper
    const slideSign = Math.sign(car.slipDeg || car.yawRate || 1) || 1;
    const outX = rightX * slideSign;
    const outZ = rightZ * slideSign;

    const anchors = (CAR_FX_SPECS[car.spec?.id] || CAR_FX_SPECS.ae86).smokeAnchors;
    while (this.emitAccum >= 1) {
      this.emitAccum -= 1;
      for (let a = 0; a < anchors.length; a++) {
        const anc = anchors[a];
        const side = anc.x;
        let i;
        if (denseHero) {
          i = this.cursor;
          this.cursor = (this.cursor + 1) % MAX_SMOKE;
        } else {
          i = this.liveCursor;
          this.liveCursor = (this.liveCursor + 1) % LIVE_SMOKE_CAP;
        }
        if (this.life[i] <= 0) this.activeCount++;
        const h1 = ((i * 37) % 19) / 18 - 0.5;
        const h2 = ((i * 53) % 17) / 16 - 0.5;
        const h3 = ((i * 29) % 13) / 12;
        // Start cleanly behind the model's driven rear tyres and curl along the outer drift wake (open lower-left road!)
        const rearOff = Math.abs(anc.z) + 1.38 + h3 * 0.36;
        const latPos = side * 0.52 + slideSign * (0.56 + h3 * 0.52) + h1 * 0.14;
        this.px[i] = car.x - sinH * rearOff + trailX * (0.14 + h3 * 0.20) + rightX * latPos;
        this.py[i] = car.y + (anc.y || 0.10) + h3 * 0.05;
        this.pz[i] = car.z - cosH * rearOff + trailZ * (0.14 + h3 * 0.20) + rightZ * latPos;
        // Billow lushly across the open outer road wake (below timing tower, left of speedo, clear of hero car)
        const carry = stationaryBurst ? (-0.28 + h2 * 0.08) : (denseHero ? (0.94 + h2 * 0.03) : 0.48);
        const spread = 2.4 + h3 * 2.8;
        this.vx[i] = car.vx * carry - sinH * (0.9 + h3 * 1.1) + outX * (6.2 + spread) + rightX * (side * 0.08 + h1 * 0.52);
        this.vy[i] = 0.22 + h3 * 0.26;
        this.vz[i] = car.vz * carry - cosH * (0.9 + h3 * 1.1) + outZ * (6.2 + spread) + rightZ * (side * 0.08 + h1 * 0.52);
        // Bigger soft sprites keep lush 8-20% cover coverage with fewer particles
        this.baseSize[i] = denseHero ? (0.56 + h3 * 0.14) : (0.42 + h3 * 0.12);
        this.growSize[i] = denseHero ? (4.10 + h3 * 0.90) : (1.15 + h3 * 0.42);
        this.spin[i] = ((i * 19) % 23) * 0.27;
        this.tailMix[i] = car.brake > 0.1 ? 0.32 : 0.20;
        this.maxLife[i] = denseHero ? (0.86 + h3 * 0.22) : (0.42 + h3 * 0.14);
        this.life[i] = this.maxLife[i];
      }
    }
  }

  stepPhysics(dt) {
    if (dt <= 0 || this.activeCount <= 0) return;
    const drag = Math.exp(-1.55 * dt);
    const lim = this.maxUsed;
    let alive = 0;
    for (let i = 0; i < lim; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.life[i] = 0;
        continue;
      }
      alive++;
      this.vx[i] = this.vx[i] * drag + this.windX * (1 - drag) * 0.45;
      this.vz[i] = this.vz[i] * drag + this.windZ * (1 - drag) * 0.45;
      this.px[i] += (this.vx[i] + this.windX * 0.35) * dt;
      this.py[i] += this.vy[i] * dt;
      this.pz[i] += (this.vz[i] + this.windZ * 0.35) * dt;
      this.vy[i] = Math.max(0.32, this.vy[i] * (1 - 0.85 * dt));
    }
    this.activeCount = alive;
  }

  update(dt, cameraQuat = null) {
    if (dt > 0) this.stepPhysics(dt);
    if (this.activeCount <= 0) {
      if (this.mesh.count !== 0 || this.mesh.visible) {
        this.mesh.count = 0;
        this.mesh.visible = false;
      }
      return;
    }
    const dummy = this._dummy;
    const lim = this.maxUsed;
    let count = 0;

    for (let i = 0; i < lim; i++) {
      if (this.life[i] <= 0) continue;

      const t = 1 - this.life[i] / this.maxLife[i];
      const sc = this.baseSize[i] + Math.pow(t, 1.25) * this.growSize[i];
      const fadeIn = Math.min(1, t / 0.06);
      const fadeOut = Math.pow(Math.max(0, 1 - t), 0.78);
      const alpha = fadeIn * fadeOut;

      dummy.position.set(this.px[i], this.py[i], this.pz[i]);
      if (cameraQuat) {
        dummy.quaternion.copy(cameraQuat);
        this._spinQ.setFromAxisAngle(this._zAxis, this.spin[i] + t * 1.15);
        dummy.quaternion.multiply(this._spinQ);
      } else {
        dummy.rotation.set(0, 0, this.spin[i]);
      }
      dummy.scale.set(sc * 1.06, sc * 0.88, 1);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(count, dummy.matrix);

      // Subtle crimson taillight blush ONLY right behind rear bumper -> pure sunlit white/warm-grey -> soft grey haze
      const redAmt = Math.max(0, 1 - t * 8.5) * this.tailMix[i];
      const coolAmt = Math.max(0, (t - 0.35) * 1.15);
      this._col.copy(this._sunCol).lerp(this._coolCol, Math.min(0.55, coolAmt)).lerp(this._tailCol, redAmt);
      this.colArr[count * 3 + 0] = this._col.r;
      this.colArr[count * 3 + 1] = this._col.g;
      this.colArr[count * 3 + 2] = this._col.b;
      this.alpArr[count] = alpha;
      count++;
    }

    this.mesh.count = count;
    this.mesh.visible = count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.colAttr.needsUpdate = true;
    this.alpAttr.needsUpdate = true;
  }

  orientToCamera(cameraQuat) {
    this.update(0, cameraQuat);
  }

  // Static photo-mode helper for multi-car drift packs (?shot=memory): lush white plumes behind each car's rear tyres.
  emitDriftPack(cars) {
    this.reset();
    this.maxUsed = MAX_SMOKE;
    let idx = 0;
    const perCar = Math.min(48, Math.floor((MAX_SMOKE - 8) / Math.max(1, cars.length)));
    for (let c = 0; c < cars.length; c++) {
      const car = cars[c];
      if (!car) continue;
      const sinH = Math.sin(car.heading);
      const cosH = Math.cos(car.heading);
      const rightX = -cosH;
      const rightZ = sinH;
      const spd = Math.max(8, car.speed || 35);
      const trailX = -(car.vx || sinH * spd) / spd;
      const trailZ = -(car.vz || cosH * spd) / spd;
      const slideSign = Math.sign(car.slipDeg || 1) || 1;
      const anchors = (CAR_FX_SPECS[car.spec?.id] || CAR_FX_SPECS.ae86).smokeAnchors;
      const steps = Math.floor(perCar / Math.max(1, anchors.length));
      for (let s = 0; s < steps; s++) {
        const frac = s / Math.max(1, steps - 1); // 0 = right at rear tyres, 1 = tail of drift plume
        for (let a = 0; a < anchors.length; a++) {
          if (idx >= MAX_SMOKE) break;
          const anc = anchors[a];
          const h1 = ((idx * 37 + c * 13) % 19) / 18 - 0.5;
          const h2 = ((idx * 53 + s * 7) % 17) / 16 - 0.5;
          // Drift wake curls toward the OUTSIDE of the corner (-slideSign along car right vector)
          const latShift = anc.x * 0.72 - slideSign * (0.45 + frac * 2.15) + h1 * 0.25;
          this.px[idx] = car.x - sinH * (Math.abs(anc.z) + 0.35) + trailX * (frac * 4.35) + rightX * latShift;
          this.py[idx] = car.y + (anc.y || 0.14) + frac * 0.65 + Math.abs(h2) * 0.14;
          this.pz[idx] = car.z - cosH * (Math.abs(anc.z) + 0.35) + trailZ * (frac * 4.35) + rightZ * latShift;
          this.vx[idx] = 0;
          this.vy[idx] = 0;
          this.vz[idx] = 0;
          this.baseSize[idx] = 0.54 + frac * 0.30;
          this.growSize[idx] = 1.42 + frac * 1.15;
          this.spin[idx] = ((idx * 19) % 23) * 0.27;
          this.tailMix[idx] = car.brake > 0.15 && frac < 0.20 ? 0.18 : 0.02;
          this.maxLife[idx] = 1.0;
          // Progress t = 1 - life/maxLife so near tyres is dense & crisp, tail curls outward and fades cleanly
          this.life[idx] = Math.max(0.16, 0.88 - frac * 0.70);
          idx++;
        }
      }
    }
    this.activeCount = idx;
    this.cursor = idx % MAX_SMOKE;
    this.update(0);
  }

  measureScreenMetrics(camera, carRect = null, heroPos = null, viewW = 1280, viewH = 720, hudRects = []) {
    if (!camera || this.mesh.count === 0) {
      return { smokeParticlesInFrame: 0, smokeCoveragePct: 0, smokeOverHeroPct: 0, hudOccludedByFx: 0 };
    }
    this._grid.fill(0);
    const fovFactor = 1 / Math.tan((camera.fov * Math.PI) / 360);
    const heroDist = heroPos ? camera.position.distanceTo(heroPos) : 999;
    let inFrame = 0;

    for (let i = 0; i < MAX_SMOKE; i++) {
      if (this.life[i] <= 0) continue;
      this._projV.set(this.px[i], this.py[i], this.pz[i]);
      const dist = this._projV.distanceTo(camera.position);
      if (dist < 0.9 || dist > 140) continue;
      this._projV.project(camera);
      if (this._projV.z < -1 || this._projV.z > 1) continue;
      if (Math.abs(this._projV.x) <= 1.02 && Math.abs(this._projV.y) <= 1.02) inFrame++;

      const t = 1 - this.life[i] / this.maxLife[i];
      const sc = this.baseSize[i] + Math.pow(t, 1.25) * this.growSize[i];
      const gx = (this._projV.x * 0.5 + 0.5) * GRID_W;
      const gy = (-this._projV.y * 0.5 + 0.5) * GRID_H;
      const rGrid = ((sc * 0.32 * fovFactor) / dist) * (GRID_H * 0.5);
      if (rGrid < 0.35) continue;

      const flag = dist <= heroDist - 0.15 ? 3 : 1; // bit 0: visible in frame, bit 1: in front of hero body
      const x0 = Math.max(0, Math.floor(gx - rGrid));
      const x1 = Math.min(GRID_W - 1, Math.ceil(gx + rGrid));
      const y0 = Math.max(0, Math.floor(gy - rGrid * 0.9));
      const y1 = Math.min(GRID_H - 1, Math.ceil(gy + rGrid * 0.9));
      const r2 = rGrid * rGrid;
      for (let y = y0; y <= y1; y++) {
        const dy = (y - gy) / 0.9;
        const row = y * GRID_W;
        for (let x = x0; x <= x1; x++) {
          const dx = x - gx;
          if (dx * dx + dy * dy <= r2) this._grid[row + x] |= flag;
        }
      }
    }

    let covered = 0;
    for (let k = 0; k < this._grid.length; k++) if (this._grid[k] & 1) covered++;
    const smokeCoveragePct = Number(((covered / (GRID_W * GRID_H)) * 100).toFixed(2));

    let smokeOverHeroPct = 0;
    if (carRect && carRect.w > 4 && carRect.h > 4) {
      const cx0 = Math.max(0, Math.floor((carRect.x / viewW) * GRID_W));
      const cx1 = Math.min(GRID_W - 1, Math.ceil(((carRect.x + carRect.w) / viewW) * GRID_W));
      const cy0 = Math.max(0, Math.floor((carRect.y / viewH) * GRID_H));
      const cy1 = Math.min(GRID_H - 1, Math.ceil(((carRect.y + carRect.h) / viewH) * GRID_H));
      let tot = 0, hit = 0;
      for (let y = cy0; y <= cy1; y++) {
        const row = y * GRID_W;
        for (let x = cx0; x <= cx1; x++) {
          tot++;
          if (this._grid[row + x] & 2) hit++;
        }
      }
      smokeOverHeroPct = tot > 0 ? Number(((hit / tot) * 100).toFixed(2)) : 0;
    }

    let hudTot = 0, hudHit = 0;
    for (let r = 0; r < hudRects.length; r++) {
      const hr = hudRects[r];
      if (!hr || hr.w <= 4 || hr.h <= 4) continue;
      const hx0 = Math.max(0, Math.floor((hr.x / viewW) * GRID_W));
      const hx1 = Math.min(GRID_W - 1, Math.ceil(((hr.x + hr.w) / viewW) * GRID_W));
      const hy0 = Math.max(0, Math.floor((hr.y / viewH) * GRID_H));
      const hy1 = Math.min(GRID_H - 1, Math.ceil(((hr.y + hr.h) / viewH) * GRID_H));
      for (let y = hy0; y <= hy1; y++) {
        const row = y * GRID_W;
        for (let x = hx0; x <= hx1; x++) {
          hudTot++;
          if (this._grid[row + x] & 1) hudHit++;
        }
      }
    }
    const hudOccludedByFx = hudTot > 0 ? Number((hudHit / hudTot).toFixed(4)) : 0;

    return { smokeParticlesInFrame: inFrame, smokeCoveragePct, smokeOverHeroPct, hudOccludedByFx };
  }
}
