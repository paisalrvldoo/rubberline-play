// Shared fleet-wide car FX & symmetric mirrored-pair builder (lamps, beams, brake state, mirrors, plates, flames, smoke anchors).
// Used by ALL 6 car models and ALL 9 field cars — zero per-car copy-paste.
import * as THREE from 'three';
import { CAR_SPECS } from './config.js';
import { CAR_FX_SPECS } from './car-fx-specs.js';

const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _nm = new THREE.Matrix3();
const _col = new THREE.Color();

let _beamTex = null;
let _brakeGlowTex = null;
let _ae86BrakeGlowTex = null;
let _flameTex = null;
const _plateTexCache = new Map();
const _plateMatCache = new Map();
let _sharedBeamMat = null;

function getBrakeGlowTex() {
  if (_brakeGlowTex) return _brakeGlowTex;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 3, 32, 32, 31);
  g.addColorStop(0.0, 'rgba(255,68,48,0.98)');
  g.addColorStop(0.30, 'rgba(255,22,16,0.68)');
  g.addColorStop(0.65, 'rgba(220,10,10,0.24)');
  g.addColorStop(1.0, 'rgba(180,4,8,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  _brakeGlowTex = new THREE.CanvasTexture(c);
  _brakeGlowTex.colorSpace = THREE.SRGBColorSpace;
  return _brakeGlowTex;
}

function getAe86BrakeGlowTex() {
  if (_ae86BrakeGlowTex) return _ae86BrakeGlowTex;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  // Uniform soft-edged rectangular coral-red on-lens glow (matches 2198895 #fa7f5d hue, zero sideways spill)
  ctx.clearRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y++) {
    const fy = Math.min(y / 3, (63 - y) / 3, 1);
    for (let x = 0; x < 64; x++) {
      const fx = Math.min(x / 2, (63 - x) / 2, 1);
      const edge = Math.max(0, Math.min(1, fx * fy));
      const a = edge * edge * (3 - 2 * edge) * 0.41;
      if (a > 0.002) {
        ctx.fillStyle = `rgba(255,80,84,${a.toFixed(3)})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  _ae86BrakeGlowTex = new THREE.CanvasTexture(c);
  _ae86BrakeGlowTex.colorSpace = THREE.SRGBColorSpace;
  return _ae86BrakeGlowTex;
}

function getBeamTex() {
  if (_beamTex) return _beamTex;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0.0, 'rgba(255,252,232,0.92)');
  g.addColorStop(0.28, 'rgba(255,232,174,0.45)');
  g.addColorStop(0.68, 'rgba(255,205,120,0.12)');
  g.addColorStop(1.0, 'rgba(255,190,90,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  _beamTex = new THREE.CanvasTexture(c);
  _beamTex.colorSpace = THREE.SRGBColorSpace;
  return _beamTex;
}

function getFlameTex() {
  if (_flameTex) return _flameTex;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 48, 3, 32, 32, 30);
  g.addColorStop(0.0, 'rgba(215,242,255,0.98)');
  g.addColorStop(0.32, 'rgba(255,192,72,0.85)');
  g.addColorStop(0.72, 'rgba(255,86,28,0.42)');
  g.addColorStop(1.0, 'rgba(255,50,10,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  _flameTex = new THREE.CanvasTexture(c);
  _flameTex.colorSpace = THREE.SRGBColorSpace;
  return _flameTex;
}

function getPlateTex(text) {
  if (_plateTexCache.has(text)) return _plateTexCache.get(text);
  const c = document.createElement('canvas');
  c.width = 256; c.height = 80;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f2f4f7';
  ctx.fillRect(0, 0, 256, 80);
  ctx.strokeStyle = '#141820';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 72);
  ctx.fillStyle = '#d93829';
  ctx.fillRect(8, 8, 22, 64);
  ctx.fillStyle = '#11151d';
  ctx.font = '800 44px "Barlow Condensed", "Oswald", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 140, 44);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _plateTexCache.set(text, tex);
  return tex;
}

function createBuf() {
  return { pos: [], norm: [], col: [], uv: [], idx: [], ranges: [] };
}

function pushGeo(buf, geo, cfg, mirrorX = false, tag = null) {
  const pa = geo.attributes.position;
  let na = geo.attributes.normal;
  if (!na) { geo.computeVertexNormals(); na = geo.attributes.normal; }
  const ua = geo.attributes.uv;
  _e.set(cfg.rx || 0, cfg.ry || 0, cfg.rz || 0);
  _q.setFromEuler(_e);
  _p.set(cfg.px || 0, cfg.py || 0, cfg.pz || 0);
  _s.set(cfg.sx || 1, cfg.sy || 1, cfg.sz || 1);
  _m4.compose(_p, _q, _s);
  _nm.getNormalMatrix(_m4);
  _col.set(cfg.color !== undefined ? cfg.color : 0xffffff);

  const start = buf.pos.length / 3;
  const sign = mirrorX ? -1 : 1;
  for (let i = 0; i < pa.count; i++) {
    _v.fromBufferAttribute(pa, i).applyMatrix4(_m4);
    _n.fromBufferAttribute(na, i).applyMatrix3(_nm).normalize();
    buf.pos.push(_v.x * sign, _v.y, _v.z);
    buf.norm.push(_n.x * sign, _n.y, _n.z);
    buf.col.push(_col.r, _col.g, _col.b);
    buf.uv.push(ua ? ua.getX(i) : 0, ua ? ua.getY(i) : 0);
  }
  const ix = geo.index;
  if (ix) {
    for (let i = 0; i < ix.count; i += 3) {
      const a = ix.getX(i) + start, b = ix.getX(i + 1) + start, c = ix.getX(i + 2) + start;
      if (mirrorX) buf.idx.push(a, c, b);
      else buf.idx.push(a, b, c);
    }
  } else {
    for (let i = 0; i < pa.count; i += 3) {
      const a = i + start, b = i + 1 + start, c = i + 2 + start;
      if (mirrorX) buf.idx.push(a, c, b);
      else buf.idx.push(a, b, c);
    }
  }
  if (tag) buf.ranges.push({ ...tag, side: mirrorX ? 'R' : 'L', start, count: pa.count });
}

function addMirroredPair(buf, geo, cfg, key, kind) {
  pushGeo(buf, geo, cfg, false, { key, kind });
  pushGeo(buf, geo, cfg, true, { key, kind });
  geo.dispose();
}

function finalizeBuf(buf, needUv = false) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(buf.norm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(buf.col, 3));
  if (needUv) g.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2));
  g.setIndex(buf.idx);
  return g;
}

function makePopupPodGeo(p) {
  const hw = p.halfW;
  const z0 = p.podZ0, z1 = p.podZ1;
  const yb0 = p.yBase0, yt0 = p.yTop0, yb1 = p.yBase1, yt1 = p.yTop1;
  // 8 vertices of a clean wedge pop-up headlight pod centered around local x=0
  const pos = new Float32Array([
    -hw, yb0, z0,  hw, yb0, z0,  hw, yt0, z0, -hw, yt0, z0,
    -hw, yb1, z1,  hw, yb1, z1,  hw, yt1, z1, -hw, yt1, z1,
  ]);
  const idx = [
    0, 1, 2, 0, 2, 3, 5, 4, 7, 5, 7, 6,
    3, 2, 6, 3, 6, 7, 4, 5, 1, 4, 1, 0,
    1, 5, 6, 1, 6, 2, 4, 0, 3, 4, 3, 7,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const isPhotoFx = typeof window !== 'undefined' && Boolean(new URLSearchParams(window.location.search).get('shot'));
const fxTrimMat = isPhotoFx
  ? new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 18, specular: 0x262c38 })
  : new THREE.MeshLambertMaterial({ vertexColors: true });
const fxLampMat = new THREE.MeshBasicMaterial({ vertexColors: true });

export function buildCarFx(spec) {
  const fxSpec = CAR_FX_SPECS[spec.id] || CAR_FX_SPECS.ae86;
  const isAe86 = spec.id === 'ae86';
  const group = new THREE.Group();
  const trimB = createBuf();
  const lampB = createBuf();
  const brakeB = createBuf();
  const brakeGlowB = createBuf();
  const beamB = createBuf();
  const plateB = createBuf();

  // 1. Mirrored Headlights (optional sculpted pop-up pod + bezel + metallic reflector surround + warm lens + beam glow)
  for (const hl of fxSpec.headlights) {
    if (hl.popup) {
      addMirroredPair(trimB, makePopupPodGeo(hl.popup), { px: hl.x, py: 0, pz: 0, color: 0x10151e }, `${hl.key}-pod`, 'headlight-pod');
      // Crisp metallic top lid edge & side shroud trim on pop-up pod
      const lidW = hl.popup.halfW * 2.02;
      const lidD = Math.abs(hl.popup.podZ0 - hl.popup.podZ1);
      addMirroredPair(
        trimB,
        new THREE.BoxGeometry(lidW, 0.014, lidD),
        { px: hl.x, py: (hl.popup.yTop0 + hl.popup.yTop1) * 0.5 + 0.004, pz: (hl.popup.podZ0 + hl.popup.podZ1) * 0.5, rx: 0.16, color: 0x1e2530 },
        `${hl.key}-lid`,
        'headlight-pod',
      );
    }
    // Outer dark headlight bezel housing
    const bezGeo = hl.round
      ? new THREE.CylinderGeometry(hl.w * 0.58, hl.w * 0.60, hl.d + 0.022, 14).rotateX(Math.PI / 2)
      : new THREE.BoxGeometry(hl.w + 0.056, hl.h + 0.038, hl.d + 0.022);
    addMirroredPair(trimB, bezGeo, { px: hl.x, py: hl.y, pz: hl.z - 0.014, rx: hl.rx, ry: hl.ry, color: 0x141922 }, `${hl.key}-bez`, 'headlight-bezel');
    // Bright metallic chrome reflector bowl framing the lens
    const reflGeo = hl.round
      ? new THREE.CylinderGeometry(hl.w * 0.51, hl.w * 0.52, hl.d + 0.012, 14).rotateX(Math.PI / 2)
      : new THREE.BoxGeometry(hl.w + 0.024, hl.h + 0.018, hl.d + 0.010);
    addMirroredPair(trimB, reflGeo, { px: hl.x, py: hl.y, pz: hl.z - 0.006, rx: hl.rx, ry: hl.ry, color: 0xcbd6e4 }, `${hl.key}-refl`, 'headlight-bezel');
    // Warm lit glass lens + bright central halogen filament/projector core
    const lensGeo = hl.round
      ? new THREE.CylinderGeometry(hl.w * 0.45, hl.w * 0.47, hl.d, 14).rotateX(Math.PI / 2)
      : new THREE.BoxGeometry(hl.w, hl.h, hl.d);
    addMirroredPair(lampB, lensGeo, { px: hl.x, py: hl.y, pz: hl.z, rx: hl.rx, ry: hl.ry, color: hl.color || 0xfff6dc }, hl.key, 'headlight');
    if (!hl.round) {
      // Subtle fluted glass lens divider & central bright halogen bulb core
      addMirroredPair(
        trimB,
        new THREE.BoxGeometry(hl.w * 0.96, 0.008, 0.008),
        { px: hl.x, py: hl.y, pz: hl.z + hl.d * 0.5 + 0.002, rx: hl.rx, ry: hl.ry, color: 0x9aa8ba },
        `${hl.key}-flute`,
        'headlight-bezel',
      );
      addMirroredPair(
        lampB,
        new THREE.BoxGeometry(hl.w * 0.44, hl.h * 0.46, 0.008),
        { px: hl.x, py: hl.y, pz: hl.z + hl.d * 0.5 + 0.003, rx: hl.rx, ry: hl.ry, color: 0xffffff },
        `${hl.key}-core`,
        'headlight-bezel',
      );
    }
    const bs = hl.beamSize || 0.72;
    addMirroredPair(beamB, new THREE.PlaneGeometry(bs, bs * 0.68), { px: hl.x, py: hl.y, pz: hl.z + 0.045, color: 0xfff0c8 }, `${hl.key}-beam`, 'beam');
  }

  // 2. Mirrored Front/Rear Amber Indicators & Reverse Lights (all cars that declare them, incl. AE86 outer amber + inner white reverse)
  for (const ind of fxSpec.indicators || []) {
    addMirroredPair(
      trimB,
      new THREE.BoxGeometry(ind.w + 0.022, ind.h + 0.016, ind.d + 0.008),
      { px: ind.x, py: ind.y, pz: ind.z - 0.006, rx: ind.rx, ry: ind.ry, color: 0x181d26 },
      `${ind.key}-bez`,
      'headlight-bezel',
    );
    addMirroredPair(lampB, new THREE.BoxGeometry(ind.w, ind.h, ind.d), { px: ind.x, py: ind.y, pz: ind.z, rx: ind.rx, ry: ind.ry, color: 0xffa41c }, ind.key, 'indicator');
  }
  for (const ind of fxSpec.tailIndicators || []) {
    addMirroredPair(lampB, new THREE.BoxGeometry(ind.w, ind.h, ind.d), { px: ind.x, py: ind.y, pz: ind.z, color: isAe86 ? 0xffb624 : 0xff9e1c }, ind.key, 'indicator');
  }
  for (const rev of fxSpec.reverseLights || []) {
    addMirroredPair(lampB, new THREE.BoxGeometry(rev.w, rev.h, rev.d), { px: rev.x, py: rev.y, pz: rev.z, color: isAe86 ? 0xf6faff : 0xeef3fa }, rev.key, 'reverse');
  }

  // 3. Mirrored Tail / Brake Lights (AE86 gets tight lens-confined band glow; all other cars keep 2198895 halo + cone)
  let tlMinX = Infinity, tlMaxX = -Infinity, tlMinY = Infinity, tlMaxY = -Infinity, tlMinZ = Infinity;
  for (const tl of fxSpec.tailLights) {
    addMirroredPair(brakeB, new THREE.BoxGeometry(tl.w, tl.h, tl.d), { px: tl.x, py: tl.y, pz: tl.z, rx: tl.rx, ry: tl.ry, color: 0xffffff }, tl.key, 'tail');
  }
  const haloSource = isAe86
    ? (() => {
        const rearFacing = fxSpec.tailLights.filter((tl) => tl.w >= tl.d * 0.7);
        return rearFacing.length > 0 ? rearFacing : fxSpec.tailLights;
      })()
    : fxSpec.tailLights;
  for (const tl of haloSource) {
    tlMinX = Math.min(tlMinX, tl.x - tl.w * 0.5);
    tlMaxX = Math.max(tlMaxX, tl.x + tl.w * 0.5);
    tlMinY = Math.min(tlMinY, tl.y - tl.h * 0.5);
    tlMaxY = Math.max(tlMaxY, tl.y + tl.h * 0.5);
    tlMinZ = Math.min(tlMinZ, tl.z - tl.d * 0.5);
  }
  if (Number.isFinite(tlMinX)) {
    const gx = (tlMinX + tlMaxX) * 0.5;
    const gy = (tlMinY + tlMaxY) * 0.5;
    if (isAe86) {
      const gw = Math.max(0.10, (tlMaxX - tlMinX) * 1.01);
      const gh = Math.max(0.10, (tlMaxY - tlMinY) * 1.04);
      // Lens-confined coral-red brake glow directly on the AE86 rear lamp face (never spills sideways past body)
      addMirroredPair(brakeGlowB, new THREE.PlaneGeometry(gw, gh), { px: gx, py: gy, pz: tlMinZ - 0.006, color: 0xffffff }, 'brake-halo', 'brake-glow');
    } else {
      const gw = Math.max(0.68, (tlMaxX - tlMinX) * 1.85);
      const gh = Math.max(0.38, (tlMaxY - tlMinY) * 2.75);
      // Crisp crimson brake halo centered directly on each tail lamp (reads even at 382 px)
      addMirroredPair(brakeGlowB, new THREE.PlaneGeometry(gw, gh), { px: gx, py: gy, pz: tlMinZ - 0.025, color: 0xff281c }, 'brake-halo', 'brake-glow');
      // Soft rearward red light cone fanning behind each lamp when braking
      const coneH = new THREE.PlaneGeometry(gw * 1.15, 0.92);
      coneH.rotateX(Math.PI * 0.45);
      addMirroredPair(brakeGlowB, coneH, { px: gx, py: gy - 0.02, pz: tlMinZ - 0.44, color: 0xff1a14 }, 'brake-cone', 'brake-glow');
    }
  }

  // 4. Mirrored Teardrop Side Mirrors with rear reflective mirror-glass inset
  if (fxSpec.mirrors) {
    const mr = fxSpec.mirrors;
    const stalk = new THREE.CylinderGeometry(0.013, 0.017, 0.11, 6);
    stalk.rotateZ(-1.05);
    addMirroredPair(trimB, stalk, { px: mr.x + 0.04, py: mr.y + 0.025, pz: mr.z, color: mr.stalkColor || 0x161a22 }, 'mirror-stalk', 'mirror');
    const pod = new THREE.SphereGeometry(0.062, 10, 6);
    pod.scale(1.18, 0.68, 1.38);
    addMirroredPair(trimB, pod, { px: mr.x + 0.105, py: mr.y + 0.052, pz: mr.z - 0.018, color: mr.color || 0x161a22 }, 'mirror-pod', 'mirror');
    const mGlass = new THREE.PlaneGeometry(0.115, 0.062);
    mGlass.rotateY(Math.PI);
    addMirroredPair(trimB, mGlass, { px: mr.x + 0.105, py: mr.y + 0.052, pz: mr.z - 0.106, color: 0x8fb0d0 }, 'mirror-glass', 'mirror');
  }

  // 5. Centered Front & Rear Number Plates (x = 0 exact)
  const plateRanges = [];
  for (const [end, pl] of [['front', fxSpec.plates.front], ['rear', fxSpec.plates.rear]]) {
    const face = new THREE.PlaneGeometry(pl.w, pl.h);
    if (end === 'rear') face.rotateY(Math.PI);
    pushGeo(plateB, face, { px: 0, py: pl.y, pz: pl.z, rx: pl.rx || 0, color: 0xffffff }, false, { key: `plate-${end}`, kind: 'plate' });
    face.dispose();
    const back = new THREE.BoxGeometry(pl.w + 0.036, pl.h + 0.026, 0.018);
    pushGeo(trimB, back, { px: 0, py: pl.y, pz: pl.z + (end === 'front' ? -0.012 : 0.012), rx: pl.rx || 0, color: 0x12161e }, false);
    back.dispose();
  }

  // 6. Exhaust Flames at model's exact exhaust positions
  const flameB = createBuf();
  const flameMat = new THREE.MeshBasicMaterial({ map: getFlameTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (const ex of fxSpec.exhausts) {
    const p1 = new THREE.PlaneGeometry(ex.r * 4.0, ex.r * 7.8);
    p1.rotateX(Math.PI / 2);
    pushGeo(flameB, p1, { px: ex.x, py: ex.y, pz: ex.z - ex.r * 2.6, color: 0xffffff }, false);
    p1.dispose();
    const p2 = new THREE.PlaneGeometry(ex.r * 4.0, ex.r * 7.8);
    p2.rotateX(Math.PI / 2);
    p2.rotateZ(Math.PI / 2);
    pushGeo(flameB, p2, { px: ex.x, py: ex.y, pz: ex.z - ex.r * 2.6, color: 0xffffff }, false);
    p2.dispose();
  }

  const trimMesh = new THREE.Mesh(finalizeBuf(trimB), fxTrimMat);
  const lampMesh = new THREE.Mesh(finalizeBuf(lampB), fxLampMat);
  const brakeMat = isPhotoFx
    ? new THREE.MeshPhongMaterial({
        color: 0x380506,
        emissive: 0xc21210,
        specular: 0xffb8b0,
        shininess: 165,
      })
    : new THREE.MeshBasicMaterial({ color: 0xc21210 });
  const brakeMesh = new THREE.Mesh(finalizeBuf(brakeB), brakeMat);
  const brakeGlowMat = new THREE.MeshBasicMaterial({
    map: isAe86 ? getAe86BrakeGlowTex() : getBrakeGlowTex(),
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const brakeGlowMesh = new THREE.Mesh(finalizeBuf(brakeGlowB, true), brakeGlowMat);
  brakeGlowMesh.userData.isFxGlow = true;
  brakeGlowMesh.visible = false;
  if (!_sharedBeamMat) {
    _sharedBeamMat = new THREE.MeshBasicMaterial({ map: getBeamTex(), transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  }
  const beamMesh = new THREE.Mesh(finalizeBuf(beamB, true), _sharedBeamMat);
  beamMesh.userData.isFxGlow = true;
  let plateMat = _plateMatCache.get(fxSpec.plateText);
  if (!plateMat) {
    plateMat = new THREE.MeshBasicMaterial({ map: getPlateTex(fxSpec.plateText) });
    _plateMatCache.set(fxSpec.plateText, plateMat);
  }
  const plateMesh = new THREE.Mesh(finalizeBuf(plateB, true), plateMat);
  const flameMesh = new THREE.Mesh(finalizeBuf(flameB, true), flameMat);
  flameMesh.userData.isFxGlow = true;
  flameMesh.userData.isExhaustFlame = true;
  flameMesh.visible = false;
  group.add(trimMesh, lampMesh, brakeMesh, brakeGlowMesh, beamMesh, plateMesh, flameMesh);

  const symRanges = [
    ...trimB.ranges.map((r) => ({ ...r, mesh: trimMesh })),
    ...lampB.ranges.map((r) => ({ ...r, mesh: lampMesh })),
    ...brakeB.ranges.map((r) => ({ ...r, mesh: brakeMesh })),
  ];
  for (const r of plateB.ranges) plateRanges.push({ ...r, mesh: plateMesh });

  const fx = {
    specId: spec.id, group, fxSpec, trimMesh, lampMesh, brakeMesh, brakeMat, brakeGlowMesh, brakeGlowMat,
    beamMesh, plateMesh, flameMesh, symRanges, plateRanges,
    lightsOn: true, brakeLightState: 'TAIL', flameIntensity: 0, prevThrottle: 0,
    exhaustState: {
      active: false, intensity: 0, reason: 'none', burstTimer: 0,
      launchUsed: false, cooldown: 0, prevThrottle: 0, popSeed: 1337,
      speedKmh: 0, throttle: 0,
    },
    _exOut: { exhaustFlameActive: false, speedKmh: 0, throttle: 0, reason: 'none', intensity: 0 },
  };
  return fx;
}

export function stepCarExhaust(fx, input = {}, dt = 1 / 60) {
  if (!fx || !fx.exhaustState) return { exhaustFlameActive: false, speedKmh: 0, throttle: 0, reason: 'none', intensity: 0 };
  const es = fx.exhaustState;
  const out = fx._exOut;
  const pose = input.pose || '';
  const speedKmh = pose === 'launch' ? Math.max(0, Math.min(28, input.speedKmh ?? 12)) : Math.max(0, input.speedKmh || 0);
  const throttle = pose === 'launch' ? 1.0 : Math.max(0, Math.min(1, input.throttle || 0));
  const rpmNorm = input.rpmNorm !== undefined ? input.rpmNorm : Math.min(1, 0.35 + (speedKmh / 195) * 0.65);

  es.speedKmh = Math.round(speedKmh * 100) * 0.01;
  es.throttle = Math.round(throttle * 1000) * 0.001;

  if (pose === 'launch') {
    es.active = true;
    es.intensity = 0.92;
    es.reason = 'launch';
    es.burstTimer = 0.55;
    es.prevThrottle = throttle;
    out.exhaustFlameActive = true;
    out.speedKmh = es.speedKmh;
    out.throttle = es.throttle;
    out.reason = 'launch';
    out.intensity = es.intensity;
    return out;
  }

  // Hard physics rule: NEVER flame when stopped/idle (speed < 3 km/h and throttle off)
  if (speedKmh < 3 && throttle <= 0.05) {
    es.active = false;
    es.intensity = 0;
    es.reason = 'none';
    es.burstTimer = 0;
    es.launchUsed = false;
    es.prevThrottle = throttle;
    out.exhaustFlameActive = false;
    out.speedKmh = es.speedKmh;
    out.throttle = es.throttle;
    out.reason = 'none';
    out.intensity = 0;
    return out;
  }

  const stepDt = Math.max(0, Math.min(0.1, dt || 0));
  es.cooldown = Math.max(0, es.cooldown - stepDt);
  if (speedKmh < 5 && throttle < 0.25) es.launchUsed = false;

  if (es.burstTimer > 0) {
    es.burstTimer = Math.max(0, es.burstTimer - stepDt);
    if (es.reason === 'launch' && (throttle <= 0.8 || speedKmh >= 30)) {
      es.burstTimer = 0;
    }
    if (es.burstTimer <= 0) {
      es.active = false;
      es.intensity = 0;
      es.reason = 'none';
    }
  }

  // (a) Launch / start burst: throttle > 0.8 and speed < 30 km/h, short burst 0.3-0.8 s
  if (throttle > 0.8 && speedKmh < 30 && !es.launchUsed && es.burstTimer <= 0) {
    es.popSeed = (es.popSeed * 1103515245 + 12345) & 0x7fffffff;
    es.burstTimer = 0.36 + ((es.popSeed >>> 16) % 10) * 0.04;
    es.reason = 'launch';
    es.active = true;
    es.launchUsed = true;
  } else if (
    // (b) Backfire pops on lift-off / downshift: throttle released while speed > 40 km/h and rpm high
    throttle < 0.18 &&
    es.prevThrottle > 0.55 &&
    speedKmh > 40 &&
    rpmNorm >= 0.62 &&
    es.cooldown <= 0 &&
    es.burstTimer <= 0
  ) {
    es.popSeed = (es.popSeed * 1103515245 + 12345) & 0x7fffffff;
    if (((es.popSeed >>> 12) % 10) < 7) {
      es.burstTimer = 0.12 + ((es.popSeed >>> 16) % 17) * 0.01;
      es.reason = 'backfire';
      es.active = true;
      es.cooldown = 0.55 + ((es.popSeed >>> 8) % 9) * 0.06;
    }
  }

  es.intensity = es.active ? Math.min(1, 0.72 + Math.min(1, es.burstTimer * 4.0) * 0.28) : 0;
  es.prevThrottle = throttle;
  out.exhaustFlameActive = es.active;
  out.speedKmh = es.speedKmh;
  out.throttle = es.throttle;
  out.reason = es.active ? es.reason : 'none';
  out.intensity = es.intensity;
  return out;
}

export function getExhaustTelemetry(fx, vfx = null, visuals = null) {
  let flameMeshesVisible = 0;
  if (Array.isArray(visuals) && visuals.length > 0) {
    for (let i = 0; i < visuals.length; i++) {
      const root = visuals[i]?.root;
      if (root) {
        root.traverse((obj) => {
          if (obj.userData?.isExhaustFlame && obj.visible) flameMeshesVisible++;
        });
      } else if (visuals[i]?.fx?.flameMesh?.visible) {
        flameMeshesVisible++;
      }
    }
  } else if (fx?.flameMesh?.visible) {
    flameMeshesVisible = 1;
  }
  const sparkParticlesVisible = (vfx && vfx.sparkMesh && vfx.sparkMesh.visible) ? (vfx.sparkMesh.count || 0) : 0;
  const es = fx?.exhaustState;
  if (!es) {
    return {
      exhaustFlameActive: false,
      flameMeshesVisible,
      sparkParticlesVisible,
      speedKmh: 0,
      throttle: 0,
      reason: 'none',
    };
  }
  const active = Boolean(es.active && (fx?.flameMesh?.visible ?? false));
  return {
    exhaustFlameActive: active,
    flameMeshesVisible,
    sparkParticlesVisible,
    speedKmh: es.speedKmh,
    throttle: es.throttle,
    reason: active ? es.reason : 'none',
  };
}

export function updateCarFx(fx, state = {}) {
  if (!fx) return;
  const isAe86 = fx.specId === 'ae86';
  const lightsOn = state.lightsOn !== undefined ? Boolean(state.lightsOn) : true;
  const braking = Boolean(state.braking);
  fx.lightsOn = lightsOn;
  fx.beamMesh.visible = lightsOn;
  const hasEmissive = Boolean(fx.brakeMat.emissive);
  if (braking) {
    fx.brakeLightState = 'BRAKE';
    if (hasEmissive) {
      fx.brakeMat.color.setHex(0x880a08);
      fx.brakeMat.emissive.setHex(0xff3222);
    } else {
      fx.brakeMat.color.setHex(0xff3826);
    }
    if (fx.brakeGlowMesh) {
      fx.brakeGlowMesh.visible = true;
      fx.brakeGlowMat.opacity = 1.0;
    }
  } else if (lightsOn) {
    fx.brakeLightState = 'TAIL';
    if (isAe86) {
      if (hasEmissive) {
        fx.brakeMat.color.setHex(0x380506);
        fx.brakeMat.emissive.setHex(0xc21210);
      } else {
        fx.brakeMat.color.setHex(0xdf3628);
      }
    } else {
      if (hasEmissive) {
        fx.brakeMat.color.setHex(0x300306);
        fx.brakeMat.emissive.setHex(0x880a0e);
      } else {
        fx.brakeMat.color.setHex(0xb81818);
      }
    }
    if (fx.brakeGlowMesh) {
      fx.brakeGlowMesh.visible = true;
      fx.brakeGlowMat.opacity = isAe86 ? 0.28 : 0.12;
    }
  } else {
    fx.brakeLightState = 'OFF';
    if (hasEmissive) {
      fx.brakeMat.color.setHex(0x4a0808);
      fx.brakeMat.emissive.setHex(0x280404);
    } else {
      fx.brakeMat.color.setHex(0x5a0d0d);
    }
    if (fx.brakeGlowMesh) {
      fx.brakeGlowMesh.visible = false;
      fx.brakeGlowMat.opacity = 0;
    }
  }
  const flame = Math.max(0, Math.min(1, state.flameIntensity || 0));
  const active = flame > 0.05 && Boolean(fx.exhaustState?.active);
  fx.flameIntensity = active ? flame : 0;
  fx.flameMesh.visible = active;
  if (fx.flameMesh.visible) {
    fx.flameMesh.material.opacity = 0.55 + flame * 0.45;
  }
}

export function measureCarSymmetry(root) {
  const fx = root?.userData?.carFx;
  if (!fx) return { pairs: 0, unpaired: 1, maxMirrorErr: 9, headlightsLit: 0, tailPairs: 0, plateOffsetX: 9 };
  root.updateMatrixWorld(true);
  const invRoot = root.matrixWorld.clone().invert();
  const toLocal = new THREE.Matrix4();
  const byKey = new Map();

  const centroidOf = (r) => {
    const pos = r.mesh.geometry.attributes.position;
    toLocal.multiplyMatrices(invRoot, r.mesh.matrixWorld);
    let sx = 0, sy = 0, sz = 0;
    for (let i = r.start; i < r.start + r.count; i++) {
      _v.fromBufferAttribute(pos, i).applyMatrix4(toLocal);
      sx += _v.x; sy += _v.y; sz += _v.z;
    }
    const n = Math.max(1, r.count);
    return { x: sx / n, y: sy / n, z: sz / n };
  };

  for (const r of fx.symRanges) {
    if (!byKey.has(r.key)) byKey.set(r.key, { kind: r.kind, L: null, R: null });
    byKey.get(r.key)[r.side] = centroidOf(r);
  }

  let pairs = 0, unpaired = 0, maxMirrorErr = 0, headlightsLit = 0, tailPairs = 0;
  let frontLeft = 0, frontRight = 0, rearLeft = 0, rearRight = 0;
  let visibleFrontLeft = 0, visibleFrontRight = 0;

  // Genuine front-camera raycast against car body meshes to verify front lamps are NOT buried inside the bodywork
  const occluders = [];
  root.traverse((obj) => {
    if (!obj.isMesh || obj.userData?.isShadow || obj.userData?.isFxGlow) return;
    if (obj === fx.lampMesh || obj === fx.brakeMesh || obj === fx.plateMesh) return;
    occluders.push(obj);
  });
  const raycaster = new THREE.Raycaster();
  const frontEye = new THREE.Vector3(0, 0.72, 10.0).applyMatrix4(root.matrixWorld);
  const lampWorld = new THREE.Vector3();
  const rayDir = new THREE.Vector3();

  const isVisibleFromFront = (localPt) => {
    lampWorld.set(localPt.x, localPt.y, localPt.z).applyMatrix4(root.matrixWorld);
    const dist = frontEye.distanceTo(lampWorld);
    rayDir.subVectors(lampWorld, frontEye).normalize();
    raycaster.set(frontEye, rayDir);
    raycaster.far = Math.max(0.1, dist - 0.12);
    const hits = raycaster.intersectObjects(occluders, false);
    return hits.length === 0;
  };

  for (const entry of byKey.values()) {
    if (!entry.L || !entry.R) { unpaired++; continue; }
    pairs++;
    const err = Math.max(Math.abs(entry.L.x + entry.R.x), Math.abs(entry.L.y - entry.R.y), Math.abs(entry.L.z - entry.R.z));
    if (err > maxMirrorErr) maxMirrorErr = err;
    if (entry.kind === 'headlight' && fx.lightsOn) headlightsLit += 2;
    if (entry.kind === 'tail') tailPairs++;
    if (entry.kind === 'headlight' || entry.kind === 'indicator' || entry.kind === 'tail' || entry.kind === 'reverse') {
      for (const pt of [entry.L, entry.R]) {
        if (pt.z > 0) {
          if (pt.x < -0.02) { frontLeft++; if (isVisibleFromFront(pt)) visibleFrontLeft++; }
          else if (pt.x > 0.02) { frontRight++; if (isVisibleFromFront(pt)) visibleFrontRight++; }
        } else {
          if (pt.x < -0.02) rearLeft++;
          else if (pt.x > 0.02) rearRight++;
        }
      }
    }
  }

  let plateOffsetX = 0;
  for (const pr of fx.plateRanges) {
    const c = centroidOf(pr);
    if (Math.abs(c.x) > plateOffsetX) plateOffsetX = Math.abs(c.x);
  }

  return {
    pairs,
    unpaired,
    maxMirrorErr: Number(maxMirrorErr.toFixed(5)),
    headlightsLit,
    tailPairs,
    plateOffsetX: Number(plateOffsetX.toFixed(5)),
    lampCounts: { frontLeft, frontRight, rearLeft, rearRight, visibleFrontLeft, visibleFrontRight },
  };
}

export function collectFleetMetrics(director, carVisuals) {
  const models = CAR_SPECS.map((spec) => {
    const s = CAR_FX_SPECS[spec.id] || CAR_FX_SPECS.ae86;
    const matchVis = (carVisuals || []).find((v) => v?.fx?.specId === spec.id);
    const fx = matchVis?.fx;
    return {
      id: spec.id,
      lampPairs: s.headlights.length + (s.indicators?.length || 0) + s.tailLights.length + (s.tailIndicators?.length || 0) + (s.reverseLights?.length || 0),
      headlightsLit: (fx ? (fx.lightsOn ? s.headlights.length * 2 : 0) : s.headlights.length * 2),
      brakeLightState: fx ? fx.brakeLightState : 'TAIL',
      exhaustEmitters: s.exhausts.length,
      smokeEmitters: s.smokeAnchors.length,
    };
  });
  const field = (director?.cars || []).map((car, i) => {
    const s = CAR_FX_SPECS[car.spec.id] || CAR_FX_SPECS.ae86;
    const fx = carVisuals?.[i]?.fx;
    return {
      driver: car.driver.code,
      model: car.spec.id,
      lampPairs: s.headlights.length + (s.indicators?.length || 0) + s.tailLights.length + (s.tailIndicators?.length || 0) + (s.reverseLights?.length || 0),
      brakeLightState: fx ? fx.brakeLightState : (car.brake > 0.12 ? 'BRAKE' : 'TAIL'),
      exhaustEmitters: s.exhausts.length,
      smokeEmitters: s.smokeAnchors.length,
    };
  });
  return { models, field };
}
