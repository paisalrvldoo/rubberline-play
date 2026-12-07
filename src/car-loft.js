// Smooth automotive geometry builders: lofted curved body shells, curved glass patches,
// semicircular wheel-arch flares, rounded extrusions, aero mirrors, and recessed exhaust tips.
import * as THREE from 'three';

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _ab = new THREE.Vector3();
const _ac = new THREE.Vector3();
const _fn = new THREE.Vector3();
const _col = new THREE.Color();

// Compute crease-aware smooth normals for non-indexed triangle geometry (welds same pos+color within angle).
export function computeCreaseNormals(posArr, colArr, creaseCos = 0.52) {
  const vCount = posArr.length / 3;
  const fNormals = new Float32Array(vCount * 3);
  const buckets = new Map();

  for (let i = 0; i < vCount; i += 3) {
    const i0 = i * 3, i1 = (i + 1) * 3, i2 = (i + 2) * 3;
    _a.set(posArr[i0], posArr[i0 + 1], posArr[i0 + 2]);
    _b.set(posArr[i1], posArr[i1 + 1], posArr[i1 + 2]);
    _c.set(posArr[i2], posArr[i2 + 1], posArr[i2 + 2]);
    _ab.subVectors(_b, _a);
    _ac.subVectors(_c, _a);
    _fn.crossVectors(_ab, _ac);
    const len = _fn.length();
    if (len > 1e-8) _fn.divideScalar(len);
    else _fn.set(0, 1, 0);

    for (let k = 0; k < 3; k++) {
      const vi = i + k;
      const o = vi * 3;
      fNormals[o] = _fn.x;
      fNormals[o + 1] = _fn.y;
      fNormals[o + 2] = _fn.z;
      const key = `${Math.round(posArr[o] * 500)},${Math.round(posArr[o + 1] * 500)},${Math.round(posArr[o + 2] * 500)},${Math.round(colArr[o] * 20)},${Math.round(colArr[o + 1] * 20)},${Math.round(colArr[o + 2] * 20)}`;
      let list = buckets.get(key);
      if (!list) { list = []; buckets.set(key, list); }
      list.push(vi);
    }
  }

  const out = new Float32Array(vCount * 3);
  for (let vi = 0; vi < vCount; vi++) {
    const o = vi * 3;
    const fx = fNormals[o], fy = fNormals[o + 1], fz = fNormals[o + 2];
    const key = `${Math.round(posArr[o] * 500)},${Math.round(posArr[o + 1] * 500)},${Math.round(posArr[o + 2] * 500)},${Math.round(colArr[o] * 20)},${Math.round(colArr[o + 1] * 20)},${Math.round(colArr[o + 2] * 20)}`;
    const list = buckets.get(key);
    let sx = 0, sy = 0, sz = 0;
    for (let m = 0; m < list.length; m++) {
      const oi = list[m] * 3;
      const nx = fNormals[oi], ny = fNormals[oi + 1], nz = fNormals[oi + 2];
      if (fx * nx + fy * ny + fz * nz >= creaseCos) {
        sx += nx; sy += ny; sz += nz;
      }
    }
    const sl = Math.hypot(sx, sy, sz);
    if (sl > 1e-6) { out[o] = sx / sl; out[o + 1] = sy / sl; out[o + 2] = sz / sl; }
    else { out[o] = fx; out[o + 1] = fy; out[o + 2] = fz; }
  }
  return out;
}

// Loft symmetric automotive stations ordered front (+Z) -> rear (-Z).
// Each station: { z, pts: [[x, y], ...] } ordered bottom-center -> outer -> top-center.
export function buildLoftGeo(stations, opts = {}) {
  const {
    color = 0xffffff,
    colorFn = null,
    capFront = true,
    capRear = true,
    frontCapColor = null,
    rearCapColor = null,
    creaseCos = 0.50,
    mirror = true,
  } = opts;

  const pos = [];
  const col = [];
  const pushTri = (p0, p1, p2, hex) => {
    _col.set(hex);
    pos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
    col.push(_col.r, _col.g, _col.b, _col.r, _col.g, _col.b, _col.r, _col.g, _col.b);
  };

  const S = stations.length;
  const P = stations[0].pts.length;
  const sides = mirror ? [1, -1] : [1];

  for (let s = 0; s < S - 1; s++) {
    const stA = stations[s];
    const stB = stations[s + 1];
    const zMid = (stA.z + stB.z) * 0.5;
    for (let j = 0; j < P - 1; j++) {
      const a0 = stA.pts[j], a1 = stA.pts[j + 1];
      const b0 = stB.pts[j], b1 = stB.pts[j + 1];
      const yMid = (a0[1] + a1[1] + b0[1] + b1[1]) * 0.25;
      const xMid = (a0[0] + a1[0] + b0[0] + b1[0]) * 0.25;
      const hex = colorFn ? colorFn(s, j, xMid, yMid, zMid) : color;
      if (hex === null || hex === undefined) continue;

      for (const side of sides) {
        const pa = [a0[0] * side, a0[1], stA.z];
        const pb = [b0[0] * side, b0[1], stB.z];
        const pc = [b1[0] * side, b1[1], stB.z];
        const pd = [a1[0] * side, a1[1], stA.z];
        if (side > 0) {
          pushTri(pa, pb, pc, hex);
          pushTri(pa, pc, pd, hex);
        } else {
          pushTri(pa, pc, pb, hex);
          pushTri(pa, pd, pc, hex);
        }
      }
    }
  }

  const addCap = (st, isFront, capHex) => {
    let ySum = 0;
    for (let j = 0; j < P; j++) ySum += st.pts[j][1];
    const ctr = [0, ySum / P, st.z];
    const sIdx = isFront ? 0 : S - 1;
    for (let j = 0; j < P - 1; j++) {
      const p0 = st.pts[j], p1 = st.pts[j + 1];
      const hex = capHex !== null ? capHex : (colorFn ? colorFn(sIdx, j, (p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5, st.z) : color);
      if (hex === null || hex === undefined) continue;
      for (const side of sides) {
        const va = [p0[0] * side, p0[1], st.z];
        const vb = [p1[0] * side, p1[1], st.z];
        const flip = (isFront ? 1 : -1) * side;
        if (flip > 0) pushTri(ctr, va, vb, hex);
        else pushTri(ctr, vb, va, hex);
      }
    }
  };
  if (capFront) addCap(stations[0], true, frontCapColor);
  if (capRear) addCap(stations[S - 1], false, rearCapColor);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(computeCreaseNormals(pos, col, creaseCos), 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return { geo, color: 0xffffff, useVertexColors: true };
}

// Smooth curved 3D quad-grid surface patch (for flush windscreens, hatch glass, curved panels).
export function buildSurfacePatch(rows, color, opts = {}) {
  const { flip = false, mirrorX = false } = opts;
  const pos = [];
  const col = [];
  _col.set(color);
  const pushTri = (a, b, c) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    col.push(_col.r, _col.g, _col.b, _col.r, _col.g, _col.b, _col.r, _col.g, _col.b);
  };
  const sides = mirrorX ? [1, -1] : [1];
  for (const s of sides) {
    const rev = (s < 0) !== flip;
    for (let r = 0; r < rows.length - 1; r++) {
      for (let c = 0; c < rows[r].length - 1; c++) {
        const p00 = [rows[r][c][0] * s, rows[r][c][1], rows[r][c][2]];
        const p10 = [rows[r + 1][c][0] * s, rows[r + 1][c][1], rows[r + 1][c][2]];
        const p11 = [rows[r + 1][c + 1][0] * s, rows[r + 1][c + 1][1], rows[r + 1][c + 1][2]];
        const p01 = [rows[r][c + 1][0] * s, rows[r][c + 1][1], rows[r][c + 1][2]];
        if (!rev) { pushTri(p00, p10, p11); pushTri(p00, p11, p01); }
        else { pushTri(p00, p11, p10); pushTri(p00, p01, p11); }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(computeCreaseNormals(pos, col, 0.25), 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return { geo, color: 0xffffff, useVertexColors: true };
}

// Smooth semicircular wheel-arch flare lip hugging the tyre arch on both left (+X) & right (-X).
export function makeArchFlare(zCenter, yCenter, rInner, rOuter, xBase, flareOut, color, segs = 14) {
  const stations = [];
  const startA = -0.14;
  const endA = Math.PI + 0.14;
  for (let i = 0; i <= segs; i++) {
    const a = startA + (endA - startA) * (i / segs);
    const ca = Math.cos(a), sa = Math.sin(a);
    const zIn = zCenter + ca * rInner;
    const yIn = Math.max(0.16, yCenter + sa * rInner);
    const zMid = zCenter + ca * ((rInner + rOuter) * 0.5);
    const yMid = Math.max(0.16, yCenter + sa * ((rInner + rOuter) * 0.5));
    const zOut = zCenter + ca * rOuter;
    const yOut = Math.max(0.16, yCenter + sa * rOuter);
    stations.push([
      [xBase - 0.06, yIn, zIn],
      [xBase + flareOut, yIn, zIn],
      [xBase + flareOut * 1.15, yMid, zMid],
      [xBase - 0.01, yOut, zOut],
    ]);
  }
  return buildSurfacePatch(stations, color, { mirrorX: true, flip: true });
}

// Smooth rounded box/slab via ExtrudeGeometry with bevelSegments >= 3 (no sharp cube edges).
export function makeRoundedPart(w, h, d, r, color, px = 0, py = 0, pz = 0, bevel = 0.024, rx = 0, ry = 0, rz = 0) {
  const hw = Math.max(0.01, w * 0.5 - bevel);
  const hd = Math.max(0.01, d * 0.5 - bevel);
  const cr = Math.min(r, hw * 0.9, hd * 0.9);
  const s = new THREE.Shape();
  s.moveTo(-hw + cr, -hd);
  s.lineTo(hw - cr, -hd);
  s.quadraticCurveTo(hw, -hd, hw, -hd + cr);
  s.lineTo(hw, hd - cr);
  s.quadraticCurveTo(hw, hd, hw - cr, hd);
  s.lineTo(-hw + cr, hd);
  s.quadraticCurveTo(-hw, hd, -hw, hd - cr);
  s.lineTo(-hw, -hd + cr);
  s.quadraticCurveTo(-hw, -hd, -hw + cr, -hd);
  const innerH = Math.max(0.01, h - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: innerH,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 3,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -innerH * 0.5, 0);
  return { geo, color, px, py, pz, rx, ry, rz };
}

// Smooth aerodynamic teardrop side mirrors + angled stalks (no boxy rectangles).
export function addAeroMirrors(parts, trimParts, xDoor, yBase, zPos, housingColor, stalkColor = 0x161920) {
  for (const s of [-1, 1]) {
    const stalk = new THREE.CylinderGeometry(0.013, 0.017, 0.11, 6);
    stalk.rotateZ(s * -1.05);
    trimParts.push({ geo: stalk, color: stalkColor, px: s * (xDoor + 0.04), py: yBase + 0.025, pz: zPos });
    const pod = new THREE.SphereGeometry(0.064, 10, 6);
    pod.scale(1.18, 0.68, 1.38);
    parts.push({ geo: pod, color: housingColor, px: s * (xDoor + 0.105), py: yBase + 0.052, pz: zPos - 0.018 });
  }
}

// Metallic cylindrical exhaust tip with dark hollow bore (low-tri crisp steel ring rim).
export function addExhaustTip(trimParts, x, y, z, radius = 0.042, len = 0.22) {
  const outer = new THREE.CylinderGeometry(radius, radius * 1.04, len, 12, 1, true);
  outer.rotateX(Math.PI / 2);
  trimParts.push({ geo: outer, color: 0xc2cbd6, px: x, py: y, pz: z });
  const rim = new THREE.RingGeometry(radius * 0.78, radius * 1.04, 12);
  rim.rotateY(Math.PI);
  trimParts.push({ geo: rim, color: 0xe2e8f0, px: x, py: y, pz: z - len * 0.5 });
  const bore = new THREE.CircleGeometry(radius * 0.80, 10);
  bore.rotateY(Math.PI);
  trimParts.push({ geo: bore, color: 0x0b0d12, px: x, py: y, pz: z - len * 0.49 });
}
