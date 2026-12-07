// Persistent per-circuit grip map: track arc s x lateral offset d.
// Uses dirty-column incremental updates so live 3D asphalt texture stays fast (>= 30 FPS on SwiftShader).
import * as THREE from 'three';
import { GRIP_D_BINS, GRIP_S_BINS, MARBLE_MAX_PENALTY, RUBBER_MAX_BONUS } from './config.js';
import { createRandom } from './random.js';
import { CIRCUIT_ASPHALT } from './road-material.js';

export class GripMap {
  constructor(spline, seed = 1, liveMode = false) {
    this.spline = spline;
    this.liveMode = Boolean(liveMode);
    this.sBins = GRIP_S_BINS;
    this.dBins = GRIP_D_BINS;
    this.skidDBins = 128;
    this.rubber = new Float32Array(this.sBins * this.dBins);
    this.marbles = new Float32Array(this.sBins * this.dBins);
    this.skid = new Float32Array(this.sBins * this.skidDBins);
    this.dirtyCols = new Uint8Array(this.sBins);
    this.dirty = true;
    this.version = 0;
    this._rawOut = { rubber: 0, marbles: 0 };
    this._gripOut = { rubber: 0, marbles: 0, gripMul: 1, gripPct: 0, pureGripPct: 0 };

    // Pre-bake deterministic fine asphalt grain & marble speckle hash
    const rng = createRandom(seed + 77);
    this.texW = 1024;
    this.texH = 128;
    this.grain = new Uint8Array(this.texW * this.texH);
    for (let i = 0; i < this.grain.length; i++) {
      this.grain[i] = Math.floor(rng() * 255);
    }

    // Offscreen color + specular canvases bound as Three.js CanvasTextures
    this.colorCanvas = document.createElement('canvas');
    this.colorCanvas.width = this.texW;
    this.colorCanvas.height = this.texH;
    this.colorCtx = this.colorCanvas.getContext('2d');
    this.colorImg = this.colorCtx.createImageData(this.texW, this.texH);

    this.specCanvas = document.createElement('canvas');
    this.specCanvas.width = 256;
    this.specCanvas.height = 64;
    this.specCtx = this.specCanvas.getContext('2d');
    this.specImg = this.specCtx.createImageData(256, 64);

    this.colorTexture = new THREE.CanvasTexture(this.colorCanvas);
    this.colorTexture.flipY = false; // v = 0 matches -halfWidth (left), v = 1 matches +halfWidth (right)
    this.colorTexture.wrapS = THREE.RepeatWrapping;
    this.colorTexture.wrapT = THREE.ClampToEdgeWrapping;
    this.colorTexture.minFilter = THREE.LinearFilter;
    this.colorTexture.generateMipmaps = false;
    this.colorTexture.colorSpace = THREE.SRGBColorSpace;

    this.specularTexture = new THREE.CanvasTexture(this.specCanvas);
    this.specularTexture.flipY = false;
    this.specularTexture.wrapS = THREE.RepeatWrapping;
    this.specularTexture.wrapT = THREE.ClampToEdgeWrapping;
    this.specularTexture.minFilter = THREE.LinearFilter;
    this.specularTexture.generateMipmaps = false;

    this.syncTextures(true);
  }

  reset() {
    this.rubber.fill(0);
    this.marbles.fill(0);
    this.skid.fill(0);
    this.dirtyCols.fill(1);
    this.dirty = true;
    this.syncTextures(true);
  }

  cloneState() {
    return {
      sBins: this.sBins,
      dBins: this.dBins,
      rubber: new Float32Array(this.rubber),
      marbles: new Float32Array(this.marbles),
      skid: new Float32Array(this.skid),
    };
  }

  loadState(state) {
    this.rubber.set(state.rubber);
    this.marbles.set(state.marbles);
    if (state.skid) this.skid.set(state.skid);
    else this.skid.fill(0);
    this.dirtyCols.fill(1);
    this.dirty = true;
    this.syncTextures(true);
  }

  _coords(s, d) {
    const u = this.spline.wrapS(s) / this.spline.length;
    const hw = this.spline.halfWidth;
    const v = Math.max(0, Math.min(0.9999, (d + hw) / (2 * hw)));
    return { u, v };
  }

  sampleRawInto(u, v, out) {
    const sf = ((u % 1) + 1) % 1 * this.sBins;
    const df = Math.max(0, Math.min(this.dBins - 1.0001, v * (this.dBins - 1)));
    const s0 = Math.floor(sf) % this.sBins;
    const s1 = (s0 + 1) % this.sBins;
    const d0 = Math.floor(df);
    const d1 = Math.min(this.dBins - 1, d0 + 1);
    const fs = sf - Math.floor(sf);
    const fd = df - d0;

    const i00 = s0 * this.dBins + d0;
    const i10 = s1 * this.dBins + d0;
    const i01 = s0 * this.dBins + d1;
    const i11 = s1 * this.dBins + d1;

    const r0 = this.rubber[i00] + (this.rubber[i10] - this.rubber[i00]) * fs;
    const r1 = this.rubber[i01] + (this.rubber[i11] - this.rubber[i01]) * fs;
    out.rubber = r0 + (r1 - r0) * fd;

    const m0 = this.marbles[i00] + (this.marbles[i10] - this.marbles[i00]) * fs;
    const m1 = this.marbles[i01] + (this.marbles[i11] - this.marbles[i01]) * fs;
    out.marbles = m0 + (m1 - m0) * fd;
    return out;
  }

  sampleRaw(u, v) {
    return this.sampleRawInto(u, v, { rubber: 0, marbles: 0 });
  }

  sampleGripInto(s, d, marbleResist = 0, out = this._gripOut) {
    const u = this.spline.wrapS(s) / this.spline.length;
    const hw = this.spline.halfWidth;
    const v = Math.max(0, Math.min(0.9999, (d + hw) / (2 * hw)));
    const raw = this.sampleRawInto(u, v, this._rawOut);
    const effectiveMarbles = raw.marbles * (1 - marbleResist * 0.45);
    const gripMul = 1.0 + raw.rubber * RUBBER_MAX_BONUS - effectiveMarbles * MARBLE_MAX_PENALTY;
    const pureGripMul = 1.0 + raw.rubber * RUBBER_MAX_BONUS - raw.marbles * MARBLE_MAX_PENALTY;
    out.rubber = raw.rubber;
    out.marbles = raw.marbles;
    out.gripMul = gripMul;
    out.gripPct = (gripMul - 1.0) * 100;
    out.pureGripPct = (pureGripMul - 1.0) * 100;
    return out;
  }

  sampleGrip(s, d, marbleResist = 0) {
    const g = this.sampleGripInto(s, d, marbleResist, this._gripOut);
    return { rubber: g.rubber, marbles: g.marbles, gripMul: g.gripMul, gripPct: g.gripPct };
  }

  sampleGripPure(s, d) {
    const g = this.sampleGripInto(s, d, 0, this._gripOut);
    return { rubber: g.rubber, marbles: g.marbles, gripMul: 1.0 + g.pureGripPct / 100, gripPct: g.pureGripPct };
  }

  addRubber(sIdx, dIdx, amount) {
    const si = ((sIdx % this.sBins) + this.sBins) % this.sBins;
    const idx = si * this.dBins + dIdx;
    const prev = this.rubber[idx];
    const next = Math.min(1.0, prev + amount * (1 - prev * 0.48));
    if (next !== prev) {
      this.rubber[idx] = next;
      if (this.marbles[idx] > 0) this.marbles[idx] = Math.max(0, this.marbles[idx] - amount * 0.72);
      this.dirtyCols[si] = 1;
      this.dirty = true;
    }
  }

  addMarbles(sIdx, dIdx, amount) {
    const si = ((sIdx % this.sBins) + this.sBins) % this.sBins;
    const idx = si * this.dBins + dIdx;
    const prev = this.marbles[idx];
    const damp = Math.max(0.12, 1 - this.rubber[idx] * 0.92);
    const next = Math.min(1.0, prev + amount * damp * (1 - prev * 0.55));
    if (next !== prev) {
      this.marbles[idx] = next;
      this.dirtyCols[si] = 1;
      this.dirty = true;
    }
  }

  addSkid(s, d, strength) {
    const { u, v } = this._coords(s, d);
    const siCenter = Math.floor(u * this.sBins) % this.sBins;
    const diCenter = Math.max(0, Math.min(this.skidDBins - 1, Math.round(v * (this.skidDBins - 1))));
    for (let ds = 0; ds <= 1; ds++) {
      const si = (siCenter - ds + this.sBins) % this.sBins;
      const sW = ds === 0 ? 1.0 : 0.72;
      for (let dd = -1; dd <= 1; dd++) {
        const di = Math.max(0, Math.min(this.skidDBins - 1, diCenter + dd));
        const dW = dd === 0 ? 1.0 : 0.55;
        const idx = si * this.skidDBins + di;
        const next = Math.min(1.0, this.skid[idx] + strength * sW * dW);
        if (next !== this.skid[idx]) {
          this.skid[idx] = next;
          this.dirtyCols[si] = 1;
          this.dirty = true;
        }
      }
    }
  }

  meanLineRubber() {
    let sum = 0;
    const hw = this.spline.halfWidth;
    for (let si = 0; si < this.sBins; si++) {
      const s = (si / this.sBins) * this.spline.length;
      const smp = this.spline.sampleAtS(s);
      const dIdx = Math.max(0, Math.min(this.dBins - 1, Math.round(((smp.idealD + hw) / (2 * hw)) * (this.dBins - 1))));
      sum += this.rubber[si * this.dBins + dIdx];
    }
    return sum / this.sBins;
  }

  // Single authoritative source for the built racing-line grip gain percentage (%) at a corner window or full lap.
  // Used by cover banner headline, cover line callout, memory "+N% GRIP LINE" label, and memory Lap 1/3/5 badges.
  lineGainPct(centerS = null, spanS = null) {
    const len = this.spline.length;
    let peakRub = 0;
    let sumRub = 0;
    let cnt = 0;
    if (centerS !== null && Number.isFinite(centerS)) {
      const span = Number.isFinite(spanS) && spanS > 0 ? spanS : 0.095 * len;
      const steps = 32;
      for (let i = 0; i <= steps; i++) {
        const sp = this.spline.sampleAtS(centerS + (-0.44 + i / steps) * span);
        const r = this.sampleGripPure(sp.s, sp.idealD).rubber;
        sumRub += r;
        cnt++;
        if (r > peakRub) peakRub = r;
      }
    } else {
      for (let si = 0; si < this.sBins; si++) {
        const sp = this.spline.sampleAtS((si / this.sBins) * len);
        const r = this.sampleGripPure(sp.s, sp.idealD).rubber;
        sumRub += r;
        cnt++;
        if (r > peakRub) peakRub = r;
      }
    }
    const lineRub = cnt > 0 ? Math.max(sumRub / cnt, peakRub) : 0;
    return lineRub * RUBBER_MAX_BONUS * 100;
  }

  syncTextures(force = false) {
    if (!this.dirty && !force) return;
    this.dirty = false;
    this.version++;

    const W = this.texW;
    const H = this.texH;
    const data = this.colorImg.data;
    const grain = this.grain;
    const colsPerBin = W / this.sBins; // 4 px per sBin
    const prof = CIRCUIT_ASPHALT[this.spline.def.id] || CIRCUIT_ASPHALT.ironworks;
    const [baseR, baseG, baseB] = prof.base;

    const rawTmp = this._rawOut;
    let dirtyMinX = W;
    let dirtyMaxX = -1;
    for (let si = 0; si < this.sBins; si++) {
      if (!force && !this.dirtyCols[si] && !this.dirtyCols[(si - 1 + this.sBins) % this.sBins]) continue;
      const xStart = Math.floor(si * colsPerBin);
      const xEnd = Math.min(W, Math.ceil((si + 1) * colsPerBin));
      if (xStart < dirtyMinX) dirtyMinX = xStart;
      if (xEnd > dirtyMaxX) dirtyMaxX = xEnd;

      for (let x = xStart; x < xEnd; x++) {
        const u = x / W;
        const isFinish = x < 8;
        for (let y = 0; y < H; y++) {
          const idx4 = (y * W + x) * 4;
          if (isFinish) {
            const check = ((Math.floor(x / 4) + Math.floor(y / 6)) & 1) === 0;
            const c = check ? 236 : 18;
            data[idx4] = c;
            data[idx4 + 1] = c;
            data[idx4 + 2] = c;
            data[idx4 + 3] = 255;
            continue;
          }

          const v = y / (H - 1);
          const isEdgeLine = (v > 0.026 && v < 0.048) || (v > 0.952 && v < 0.974);
          const g = grain[y * W + x];
          this.sampleRawInto(u, v, rawTmp);
          const rubber = rawTmp.rubber;
          const marbles = rawTmp.marbles;
          const skIdx = si * this.skidDBins + Math.min(this.skidDBins - 1, Math.floor(v * this.skidDBins));
          const skidVal = this.skid[skIdx];

          // Rich dark charcoal bare asphalt with per-circuit warm/cool tint, aggregate grit, wear lanes & tar seams
          const noise = ((g & 31) - 15) * 0.56 + (((g >> 5) & 7) - 3) * 0.72;
          const wearLane = Math.sin(v * Math.PI * 4.0) * 4.5 + Math.cos(u * 26.0) * 3.0;
          let r = baseR + noise + wearLane * 0.85;
          let gr = baseG + noise + wearLane * 0.80;
          let b = baseB + noise + wearLane * 0.75;
          const snakeA = Math.abs(v - (0.24 + Math.sin(u * 44.0) * 0.045));
          const snakeB = Math.abs(v - (0.76 + Math.cos(u * 38.0 + 1.4) * 0.045));
          if ((snakeA < 0.009 || snakeB < 0.009) && ((x & 15) < 12)) {
            r *= 0.62;
            gr *= 0.62;
            b *= 0.65;
          }

          if (isEdgeLine) {
            r = 244;
            gr = 240;
            b = 230;
          }

          if (rubber > 0.01) {
            // Progressive rubber evolution across Laps 1 -> 3 -> 5: clean light-grey -> clearly forming groove -> firm glossy black line
            const edgeT = Math.max(0, Math.min(1, (rubber - 0.12) / 0.80));
            const shaped = Math.pow(edgeT, 1.45) * 0.96 + Math.min(0.03, rubber * 0.05);
            const streak = ((y * 5 + (g & 7)) % 9 === 0) ? 1.22 : 0.85;
            const ribR = Math.round(baseR * 0.10 * streak);
            const ribG = Math.round(baseG * 0.10 * streak);
            const ribB = Math.round(baseB * 0.12 * streak);
            r = r + (ribR - r) * shaped * 0.97;
            gr = gr + (ribG - gr) * shaped * 0.97;
            b = b + (ribB - b) * shaped * 0.97;
          }

          if (skidVal > 0.05 && !isEdgeLine) {
            const sk = Math.min(1, skidVal * 1.15);
            r = r * (1 - sk * 0.92) + 3;
            gr = gr * (1 - sk * 0.92) + 3;
            b = b * (1 - sk * 0.92) + 4;
          }

          // Dusty lighter off-line verge with darker rubber marble chunks + bright pale grit flecks
          const outerEdge = v < 0.32 || v > 0.68;
          if (marbles > 0.18 && outerEdge && !isEdgeLine && rubber < 0.28) {
            const mDens = Math.min(1, (marbles - 0.16) * 1.25);
            r += mDens * 18;
            gr += mDens * 15;
            b += mDens * 11;
            if (g > 244 - mDens * 30) {
              r = 232;
              gr = 228;
              b = 218;
            } else if (g < 22 + mDens * 26) {
              r *= 0.42;
              gr *= 0.42;
              b *= 0.45;
            }
          }

          data[idx4] = Math.max(0, Math.min(255, r));
          data[idx4 + 1] = Math.max(0, Math.min(255, gr));
          data[idx4 + 2] = Math.max(0, Math.min(255, b));
          data[idx4 + 3] = 255;
        }
      }
    }
    this.dirtyCols.fill(0);
    if (dirtyMaxX > dirtyMinX) {
      if (force || (dirtyMaxX - dirtyMinX) >= W - 8) {
        this.colorCtx.putImageData(this.colorImg, 0, 0);
      } else {
        this.colorCtx.putImageData(this.colorImg, 0, 0, dirtyMinX, 0, dirtyMaxX - dirtyMinX, H);
      }
      this.colorTexture.needsUpdate = true;
    }

    // Specular map: bare dusty asphalt = matte (0), rubber ribbon = glossy satin streak (~235)
    // Skip specular canvas rebuild in live race (live road uses fast MeshLambertMaterial)
    if (!this.liveMode && (force || (this.version % 4) === 0)) {
      const sW = this.specCanvas.width;
      const sH = this.specCanvas.height;
      const sData = this.specImg.data;
      for (let y = 0; y < sH; y++) {
        const v = y / (sH - 1);
        for (let x = 0; x < sW; x++) {
          const u = x / sW;
          this.sampleRawInto(u, v, rawTmp);
          const rubber = rawTmp.rubber;
          const edgeS = Math.max(0, Math.min(1, (rubber - 0.22) / 0.26));
          const groove = ((y % 4) === 1 || (y % 4) === 2) ? 1.0 : 0.74;
          const spec = edgeS > 0.02 ? Math.min(252, Math.round(edgeS * 245 * groove)) : 0;
          const idx4 = (y * sW + x) * 4;
          sData[idx4] = spec;
          sData[idx4 + 1] = spec;
          sData[idx4 + 2] = spec;
          sData[idx4 + 3] = 255;
        }
      }
      this.specCtx.putImageData(this.specImg, 0, 0);
      this.specularTexture.needsUpdate = true;
    }
  }
}
