// Closed Catmull-Rom circuit spline with uniform arc-length lookup, curvature, and racing line.
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);

export class TrackSpline {
  constructor(circuitDef, sampleCount = 512) {
    this.def = circuitDef;
    this.halfWidth = circuitDef.roadHalfWidth || 8.2;
    this.sampleCount = sampleCount;

    const ctrl = circuitDef.points.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const curve = new THREE.CatmullRomCurve3(ctrl, true, 'centripetal', 0.5);
    this.length = curve.getLength();
    this.ds = this.length / sampleCount;

    this.pos = new Array(sampleCount);
    this.tan = new Array(sampleCount);
    this.right = new Array(sampleCount);
    this.curvature = new Float32Array(sampleCount);
    this.idealD = new Float32Array(sampleCount);

    for (let i = 0; i < sampleCount; i++) {
      const u = i / sampleCount;
      const p = curve.getPointAt(u);
      const t = curve.getTangentAt(u).normalize();
      const r = new THREE.Vector3().crossVectors(t, UP).normalize();
      this.pos[i] = p;
      this.tan[i] = t;
      this.right[i] = r;
    }

    // Signed horizontal curvature: > 0 turns right (+d is inside), < 0 turns left (-d is inside)
    const diff = new THREE.Vector3();
    for (let i = 0; i < sampleCount; i++) {
      const prev = this.tan[(i - 1 + sampleCount) % sampleCount];
      const next = this.tan[(i + 1) % sampleCount];
      diff.subVectors(next, prev);
      this.curvature[i] = diff.dot(this.right[i]) / (2 * this.ds);
    }

    // Smooth curvature to form an authentic wide-in / clip-inside / wide-out racing line
    const smoothK = new Float32Array(sampleCount);
    const radius = 14;
    for (let i = 0; i < sampleCount; i++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) {
        sum += this.curvature[(i + k + sampleCount) % sampleCount];
      }
      smoothK[i] = sum / (radius * 2 + 1);
    }

    const maxOffset = this.halfWidth * 0.52;
    const rawD = new Float32Array(sampleCount);
    for (let i = 0; i < sampleCount; i++) {
      // Positive curvature (right turn) pulls racing line right (+d), straight sections drift slightly wide
      const kHere = smoothK[i];
      const kAhead = smoothK[(i + 18) % sampleCount];
      const kBehind = smoothK[(i - 14 + sampleCount) % sampleCount];
      const d = kHere * 270 - (kAhead + kBehind) * 52;
      rawD[i] = Math.max(-maxOffset, Math.min(maxOffset, d));
    }

    // Double-pass smoothing for continuous natural racing line
    const tmp = new Float32Array(sampleCount);
    for (let pass = 0; pass < 2; pass++) {
      const src = pass === 0 ? rawD : tmp;
      const dst = pass === 0 ? tmp : this.idealD;
      const w = 10;
      for (let i = 0; i < sampleCount; i++) {
        let s = 0;
        for (let k = -w; k <= w; k++) s += src[(i + k + sampleCount) % sampleCount];
        dst[i] = s / (w * 2 + 1);
      }
    }
    this._projOut = { s: 0, d: 0, sample: null };
  }

  wrapS(s) {
    const len = this.length;
    return ((s % len) + len) % len;
  }

  sampleAtS(s, out = null) {
    const wrapped = this.wrapS(s);
    const f = (wrapped / this.length) * this.sampleCount;
    const i0 = Math.floor(f) % this.sampleCount;
    const i1 = (i0 + 1) % this.sampleCount;
    const a = f - Math.floor(f);

    const p0 = this.pos[i0], p1 = this.pos[i1];
    const t0 = this.tan[i0], t1 = this.tan[i1];
    const r0 = this.right[i0], r1 = this.right[i1];

    const res = out || {
      x: 0, y: 0, z: 0,
      tx: 0, ty: 0, tz: 0,
      rx: 0, ry: 0, rz: 0,
      curvature: 0,
      idealD: 0,
      s: wrapped,
    };

    res.s = wrapped;
    res.x = p0.x + (p1.x - p0.x) * a;
    res.y = p0.y + (p1.y - p0.y) * a;
    res.z = p0.z + (p1.z - p0.z) * a;

    let tx = t0.x + (t1.x - t0.x) * a;
    let ty = t0.y + (t1.y - t0.y) * a;
    let tz = t0.z + (t1.z - t0.z) * a;
    const tLen = Math.hypot(tx, ty, tz) || 1;
    res.tx = tx / tLen;
    res.ty = ty / tLen;
    res.tz = tz / tLen;

    let rx = r0.x + (r1.x - r0.x) * a;
    let ry = r0.y + (r1.y - r0.y) * a;
    let rz = r0.z + (r1.z - r0.z) * a;
    const rLen = Math.hypot(rx, ry, rz) || 1;
    res.rx = rx / rLen;
    res.ry = ry / rLen;
    res.rz = rz / rLen;

    res.curvature = this.curvature[i0] + (this.curvature[i1] - this.curvature[i0]) * a;
    res.idealD = this.idealD[i0] + (this.idealD[i1] - this.idealD[i0]) * a;
    return res;
  }

  worldPosition(s, d, outVec = new THREE.Vector3(), scratch = null) {
    const smp = this.sampleAtS(s, scratch);
    outVec.set(
      smp.x + smp.rx * d,
      smp.y,
      smp.z + smp.rz * d,
    );
    return outVec;
  }

  projectPoint(x, z, hintS = null, out = null) {
    const N = this.sampleCount;
    let bestI = 0;
    let bestDistSq = Infinity;

    if (hintS !== null && Number.isFinite(hintS)) {
      const center = Math.floor((this.wrapS(hintS) / this.length) * N) % N;
      const window = 36;
      for (let k = -window; k <= window; k++) {
        const i = (center + k + N) % N;
        const p = this.pos[i];
        const dx = x - p.x;
        const dz = z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestI = i;
        }
      }
    }

    // Fallback global search if car strayed far from hint
    if (bestDistSq > 900) {
      for (let i = 0; i < N; i++) {
        const p = this.pos[i];
        const dx = x - p.x;
        const dz = z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestI = i;
        }
      }
    }

    const p = this.pos[bestI];
    const t = this.tan[bestI];
    const dx = x - p.x;
    const dz = z - p.z;
    const along = dx * t.x + dz * t.z;
    const s = this.wrapS(bestI * this.ds + along);
    const smp = this.sampleAtS(s, out);
    const d = (x - smp.x) * smp.rx + (z - smp.z) * smp.rz;

    const po = this._projOut;
    po.s = s;
    po.d = d;
    po.sample = smp;
    return po;
  }
}
