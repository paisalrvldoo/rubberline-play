// Off-line marble ejection rules and 3D instanced grit pellet visual layer.
import * as THREE from 'three';
import { createRandom } from './random.js';

const MAX_MARBLE_FLAKES = 3200;

export function kickMarbles(gripMap, s, d, curvature, speed, slipMag, rubberRate, dt) {
  if (speed < 10) return;
  const absK = Math.abs(curvature);
  const cornerEnergy = absK * 75 + slipMag * 1.9;
  if (cornerEnergy < 0.25) return;

  const spline = gripMap.spline;
  const hw = spline.halfWidth;
  const sBins = gripMap.sBins;
  const dBins = gripMap.dBins;
  const u = spline.wrapS(s) / spline.length;
  const sCenter = Math.floor(u * sBins) % sBins;

  // Outside of the corner is opposite the sign of curvature; marbles pile onto outer edge
  const outerSign = absK > 0.0022 ? -Math.sign(curvature) : (d >= 0 ? -1 : 1);
  const marbleCenterD = Math.max(
    -hw * 0.91,
    Math.min(hw * 0.91, outerSign * (hw * 0.74)),
  );
  const vMarble = (marbleCenterD + hw) / (2 * hw);
  const dBinCenter = vMarble * (dBins - 1);

  const amount = 0.36 * dt * Math.min(2.6, cornerEnergy) * rubberRate;
  const dMin = Math.max(1, Math.floor(dBinCenter - 3.4));
  const dMax = Math.min(dBins - 2, Math.ceil(dBinCenter + 3.4));

  for (let ds = -1; ds <= 1; ds++) {
    const sW = ds === 0 ? 1.0 : 0.5;
    const si = (sCenter + ds + sBins) % sBins;
    for (let di = dMin; di <= dMax; di++) {
      const dist = (di - dBinCenter) / 1.95;
      const gW = Math.exp(-0.5 * dist * dist);
      if (gW > 0.1) {
        gripMap.addMarbles(si, di, amount * sW * gW);
      }
    }
  }
}

export class MarbleVisuals {
  constructor(spline, seed = 1, liveMode = false) {
    this.spline = spline;
    this.seed = seed;
    this.maxFlakes = liveMode ? 760 : MAX_MARBLE_FLAKES;
    // Low-poly 3-sided rubber grit chunk (3 visible faces = 3 tris vs 12 for BoxGeometry -> 4x fewer tris!)
    const geo = new THREE.ConeGeometry(0.145, 0.064, 3, 1, true);
    geo.translate(0, 0.032, 0);
    const mat = new THREE.MeshLambertMaterial({
      color: 0xf4f5f8,
      emissive: 0x363a42,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, this.maxFlakes);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;

    const rng = createRandom(seed + 909);
    this.candidates = new Float32Array(this.maxFlakes * 4);
    for (let i = 0; i < this.maxFlakes; i++) {
      this.candidates[i * 4 + 0] = rng();
      // Concentrate candidates along the outer quarters so outer-edge marbles read crisply
      const sidePick = rng() < 0.5 ? (0.04 + rng() * 0.30) : (0.66 + rng() * 0.30);
      this.candidates[i * 4 + 1] = rng() < 0.85 ? sidePick : (0.06 + rng() * 0.88);
      this.candidates[i * 4 + 2] = rng() * Math.PI * 2;
      this.candidates[i * 4 + 3] = 0.72 + rng() * 0.95;
    }

    this._dummy = new THREE.Object3D();
    this._rawOut = { rubber: 0, marbles: 0 };
    this._smp = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, rx: 0, ry: 0, rz: 0, curvature: 0, idealD: 0, s: 0 };
    this._lastVersion = -1;
  }

  sync(gripMap, force = false) {
    if (!force && gripMap.version === this._lastVersion) return;
    this._lastVersion = gripMap.version;

    const hw = this.spline.halfWidth;
    const len = this.spline.length;
    const dummy = this._dummy;
    const raw = this._rawOut;
    let count = 0;

    for (let i = 0; i < this.maxFlakes; i++) {
      const u = this.candidates[i * 4 + 0];
      const v = this.candidates[i * 4 + 1];
      gripMap.sampleRawInto(u, v, raw);
      const marbles = raw.marbles;
      if (marbles < 0.14 || raw.rubber > 0.34) continue;

      const rotY = this.candidates[i * 4 + 2];
      const sc = this.candidates[i * 4 + 3] * (0.7 + marbles * 0.7);
      const d = (v * 2 - 1) * hw;
      const smp = this.spline.sampleAtS(u * len, this._smp);

      dummy.position.set(
        smp.x + smp.rx * d,
        smp.y + 0.024,
        smp.z + smp.rz * d,
      );
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(sc, 1, sc);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(count, dummy.matrix);
      count++;
    }

    this.mesh.count = count;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
