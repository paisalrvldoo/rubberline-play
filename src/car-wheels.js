// Shared geometry merger and high-roundness (>=24 segs) 3D automotive wheel builders.
// Distinct left/right outer faces give true deep-dish 5-spoke rims, recessed brake rotors, and clean sidewalls.
import * as THREE from 'three';

const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3(1, 1, 1);
const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _normMat = new THREE.Matrix3();
const _col = new THREE.Color();

// Merge heterogeneous BufferGeometry parts (supporting both flat part.color and pre-baked vertex colors).
export function mergeColoredParts(parts) {
  const positions = [];
  const normals = [];
  const colors = [];
  const indices = [];
  let vOff = 0;

  for (let p = 0; p < parts.length; p++) {
    const part = parts[p];
    if (!part) continue;
    const geo = part.box
      ? new THREE.BoxGeometry(part.box[0], part.box[1], part.box[2])
      : part.geo;
    if (!geo || !geo.attributes || !geo.attributes.position) continue;
    const posAttr = geo.attributes.position;
    let normAttr = geo.attributes.normal;
    if (!normAttr) {
      geo.computeVertexNormals();
      normAttr = geo.attributes.normal;
    }
    const useVCol = Boolean(part.useVertexColors && geo.attributes.color);
    const vColAttr = useVCol ? geo.attributes.color : null;

    _euler.set(part.rx || 0, part.ry || 0, part.rz || 0);
    _quat.setFromEuler(_euler);
    _pos.set(part.px || 0, part.py || 0, part.pz || 0);
    _scale.set(part.sx || 1, part.sy || 1, part.sz || 1);
    _mat4.compose(_pos, _quat, _scale);
    _normMat.getNormalMatrix(_mat4);
    _col.set(part.color !== undefined ? part.color : 0xffffff);

    for (let i = 0; i < posAttr.count; i++) {
      _v.fromBufferAttribute(posAttr, i).applyMatrix4(_mat4);
      _n.fromBufferAttribute(normAttr, i).applyMatrix3(_normMat).normalize();
      positions.push(_v.x, _v.y, _v.z);
      normals.push(_n.x, _n.y, _n.z);
      if (vColAttr) {
        colors.push(vColAttr.getX(i) * _col.r, vColAttr.getY(i) * _col.g, vColAttr.getZ(i) * _col.b);
      } else {
        colors.push(_col.r, _col.g, _col.b);
      }
    }

    const idx = geo.index;
    if (idx) {
      for (let i = 0; i < idx.count; i++) indices.push(idx.getX(i) + vOff);
    } else {
      for (let i = 0; i < posAttr.count; i++) indices.push(i + vOff);
    }
    vOff += posAttr.count;
    if (part.box || part.dispose !== false) geo.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  merged.setIndex(indices);
  return merged;
}

// Build a smooth round wheel (>= 24 radial segments) with outerFace = +1 (left/+X) or -1 (right/-X).
// Features torus-like rounded tyre sidewall, 3D stepped deep-dish rim lip, concave 5-spokes,
// 5 chrome wheel lug nuts, center cap, vented brake rotor, and sculpted brake caliper.
function makeWheelGeo(cfg, outerFace = 1) {
  const {
    radius, width, rimRadius, rimHex, lipHex = 0xe8edf4,
    tireHex = 0x16191f, bandHex = 0x5c6472, caliperHex = 0xc8241e,
    segs = 28, spokes = 5,
  } = cfg;
  const hw = width * 0.5;
  const s = outerFace >= 0 ? 1 : -1;
  const parts = [];

  // 1. Torus-like rounded tyre carcass (12-point curved sidewall + crowned tread, 28 radial segs)
  const shR = rimRadius + (radius - rimRadius) * 0.48;
  const sh2R = rimRadius + (radius - rimRadius) * 0.84;
  const profile = [
    new THREE.Vector2(rimRadius * 0.96, -hw * 0.76),
    new THREE.Vector2(rimRadius * 1.03, -hw * 0.91),
    new THREE.Vector2(shR, -hw * 1.00),
    new THREE.Vector2(sh2R, -hw * 0.96),
    new THREE.Vector2(radius * 0.985, -hw * 0.80),
    new THREE.Vector2(radius, -hw * 0.52),
    new THREE.Vector2(radius, hw * 0.52),
    new THREE.Vector2(radius * 0.985, hw * 0.80),
    new THREE.Vector2(sh2R, hw * 0.96),
    new THREE.Vector2(shR, hw * 1.00),
    new THREE.Vector2(rimRadius * 1.03, hw * 0.91),
    new THREE.Vector2(rimRadius * 0.96, hw * 0.76),
  ];
  const tireGeo = new THREE.LatheGeometry(profile, segs);
  tireGeo.rotateZ(Math.PI / 2);
  // Subtle rubber vertex-color gradient: deep dark tread vs soft charcoal rounded sidewall
  {
    const tp = tireGeo.attributes.position;
    const tc = new Float32Array(tp.count * 3);
    const cTread = new THREE.Color(tireHex).multiplyScalar(0.84);
    const cSide = new THREE.Color(tireHex).offsetHSL(0, 0, 0.045);
    const cTmp = new THREE.Color();
    for (let i = 0; i < tp.count; i++) {
      const r = Math.hypot(tp.getY(i), tp.getZ(i));
      const f = Math.max(0, Math.min(1, (r - rimRadius) / Math.max(0.01, radius - rimRadius)));
      cTmp.copy(cSide).lerp(cTread, Math.pow(f, 1.5));
      tc[i * 3] = cTmp.r;
      tc[i * 3 + 1] = cTmp.g;
      tc[i * 3 + 2] = cTmp.b;
    }
    tireGeo.setAttribute('color', new THREE.BufferAttribute(tc, 3));
  }
  parts.push({ geo: tireGeo, color: 0xffffff, useVertexColors: true });

  // 2. Crisp subtle sidewall rib ring on outer rounded sidewall
  const bandInner = rimRadius + (radius - rimRadius) * 0.42;
  const bandOuter = rimRadius + (radius - rimRadius) * 0.52;
  const bandGeo = new THREE.RingGeometry(bandInner, bandOuter, segs);
  bandGeo.rotateY(s > 0 ? Math.PI / 2 : -Math.PI / 2);
  parts.push({ geo: bandGeo, color: bandHex, px: s * (hw * 0.992) });

  // 3. Genuine 3D stepped deep-dish machined alloy rim lip & recessed barrel (LatheGeometry)
  const dishProfile = [
    new THREE.Vector2(rimRadius * 0.80, -hw * 0.24),
    new THREE.Vector2(rimRadius * 0.83, -hw * 0.54),
    new THREE.Vector2(rimRadius * 0.87, -hw * 0.58),
    new THREE.Vector2(rimRadius * 0.89, -hw * 0.82),
    new THREE.Vector2(rimRadius * 0.96, -hw * 0.845),
    new THREE.Vector2(rimRadius * 1.01, -hw * 0.82),
    new THREE.Vector2(rimRadius * 1.01, -hw * 0.72),
  ];
  const dishGeo = new THREE.LatheGeometry(dishProfile, segs);
  dishGeo.rotateZ(s > 0 ? Math.PI / 2 : -Math.PI / 2);
  parts.push({ geo: dishGeo, color: lipHex });

  // Dark inner structural rim barrel behind the deep dish
  const barrelGeo = new THREE.CylinderGeometry(rimRadius * 0.94, rimRadius * 0.94, width * 0.56, segs, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  parts.push({ geo: barrelGeo, color: 0x222730, px: -s * (hw * 0.16) });

  // 4. Inner dark wheel backing & realistic vented metallic brake disc + sculpted caliper behind spokes
  const backGeo = new THREE.CircleGeometry(rimRadius * 0.92, 18);
  backGeo.rotateY(s > 0 ? Math.PI / 2 : -Math.PI / 2);
  parts.push({ geo: backGeo, color: 0x0b0e14, px: -s * (hw * 0.30) });

  const backInGeo = new THREE.CircleGeometry(rimRadius * 0.92, 14);
  backInGeo.rotateY(s > 0 ? -Math.PI / 2 : Math.PI / 2);
  parts.push({ geo: backInGeo, color: 0x10141c, px: -s * (hw * 0.54) });

  // Vented steel brake rotor disc + inner rotor hat + ventilation groove ring
  const discGeo = new THREE.CircleGeometry(rimRadius * 0.76, 22);
  discGeo.rotateY(s > 0 ? Math.PI / 2 : -Math.PI / 2);
  parts.push({ geo: discGeo, color: 0xbac6d4, px: s * (hw * 0.06) });

  const slotRingGeo = new THREE.RingGeometry(rimRadius * 0.54, rimRadius * 0.59, 20);
  slotRingGeo.rotateY(s > 0 ? Math.PI / 2 : -Math.PI / 2);
  parts.push({ geo: slotRingGeo, color: 0x6c7788, px: s * (hw * 0.068) });

  const hatGeo = new THREE.CircleGeometry(rimRadius * 0.36, 14);
  hatGeo.rotateY(s > 0 ? Math.PI / 2 : -Math.PI / 2);
  parts.push({ geo: hatGeo, color: 0x3b424f, px: s * (hw * 0.074) });

  // Sculpted brake caliper tucked cleanly behind spokes at rear-upper rotor arc
  parts.push({
    box: [width * 0.22, rimRadius * 0.38, rimRadius * 0.24],
    color: caliperHex,
    px: s * (hw * 0.14),
    py: rimRadius * 0.26,
    pz: -rimRadius * 0.44,
    rx: 0.48,
  });
  parts.push({
    box: [width * 0.24, rimRadius * 0.22, rimRadius * 0.14],
    color: caliperHex,
    px: s * (hw * 0.16),
    py: rimRadius * 0.38,
    pz: -rimRadius * 0.34,
    rx: 0.72,
  });

  // 5. Concave deep-dish 5-spoke alloy face (angled inward from outer dish toward recessed hub)
  const spokeLen = rimRadius * 0.72;
  const spokeW = Math.max(0.036, rimRadius * 0.20);
  const spokeDepth = Math.max(0.026, width * 0.16);
  const dishTilt = s * 0.16; // concave rake into hub
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2 + 0.18;
    const rMid = rimRadius * 0.51;
    // Build a tilted concave spoke rotated around X by -a
    const spGeo = new THREE.BoxGeometry(spokeDepth, spokeLen, spokeW);
    spGeo.rotateZ(-dishTilt);
    spGeo.translate(s * (hw * 0.44), rMid, 0);
    spGeo.rotateX(a);
    parts.push({ geo: spGeo, color: rimHex });
    // Subtle outer machined spoke-face highlight rib for visible spoke depth
    const ribGeo = new THREE.BoxGeometry(spokeDepth * 0.35, spokeLen * 0.86, spokeW * 0.52);
    ribGeo.rotateZ(-dishTilt);
    ribGeo.translate(s * (hw * 0.44) + s * (spokeDepth * 0.42), rMid, 0);
    ribGeo.rotateX(a);
    parts.push({ geo: ribGeo, color: new THREE.Color(rimHex).offsetHSL(0, 0, 0.08).getHex() });
  }

  // Center alloy hub + 5 chrome wheel bolts / lug nuts + center cap with machined ring
  const hubGeo = new THREE.CylinderGeometry(rimRadius * 0.26, rimRadius * 0.28, width * 0.26, 16);
  hubGeo.rotateZ(Math.PI / 2);
  parts.push({ geo: hubGeo, color: rimHex, px: s * (hw * 0.34) });

  const boltR = rimRadius * 0.175;
  for (let i = 0; i < 5; i++) {
    const ba = (i / 5) * Math.PI * 2 + 0.18;
    const lugGeo = new THREE.CylinderGeometry(0.011, 0.012, width * 0.12, 6);
    lugGeo.rotateZ(Math.PI / 2);
    parts.push({
      geo: lugGeo,
      color: 0xdde6f2,
      px: s * (hw * 0.48),
      py: Math.cos(ba) * boltR,
      pz: Math.sin(ba) * boltR,
    });
  }

  const capRingGeo = new THREE.RingGeometry(rimRadius * 0.105, rimRadius * 0.135, 14);
  capRingGeo.rotateY(s > 0 ? Math.PI / 2 : -Math.PI / 2);
  parts.push({ geo: capRingGeo, color: lipHex, px: s * (hw * 0.485) });

  const capGeo = new THREE.CircleGeometry(rimRadius * 0.108, 12);
  capGeo.rotateY(s > 0 ? Math.PI / 2 : -Math.PI / 2);
  parts.push({ geo: capGeo, color: 0x161b24, px: s * (hw * 0.49) });

  return mergeColoredParts(parts);
}

function makeWheelPair(cfg) {
  return {
    left: makeWheelGeo(cfg, 1),
    right: makeWheelGeo(cfg, -1),
  };
}

function makeLiveWheelGeo(cfg, outerFace = 1) {
  const { radius, width, rimRadius, rimHex, lipHex = 0xe8edf4, tireHex = 0x16191f } = cfg;
  const hw = width * 0.5;
  const s = outerFace >= 0 ? 1 : -1;
  const segs = 12;
  const parts = [];

  const tireGeo = new THREE.CylinderGeometry(radius, radius, width * 0.96, segs, 1, false);
  tireGeo.rotateZ(Math.PI / 2);
  parts.push({ geo: tireGeo, color: tireHex });

  const lipGeo = new THREE.CylinderGeometry(rimRadius * 1.01, rimRadius * 1.01, width * 0.14, segs, 1, true);
  lipGeo.rotateZ(Math.PI / 2);
  parts.push({ geo: lipGeo, color: lipHex, px: s * (hw * 0.42) });

  const faceGeo = new THREE.CircleGeometry(rimRadius * 0.96, segs);
  faceGeo.rotateY(s > 0 ? Math.PI / 2 : -Math.PI / 2);
  parts.push({ geo: faceGeo, color: 0x161b24, px: s * (hw * 0.485) });

  const spokeLen = rimRadius * 0.78;
  const spokeW = Math.max(0.04, rimRadius * 0.22);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.18;
    const spGeo = new THREE.BoxGeometry(0.022, spokeLen, spokeW);
    spGeo.translate(s * (hw * 0.495), rimRadius * 0.48, 0);
    spGeo.rotateX(a);
    parts.push({ geo: spGeo, color: rimHex });
  }
  return mergeColoredParts(parts);
}

function makeLiveWheelPair(cfg) {
  return { left: makeLiveWheelGeo(cfg, 1), right: makeLiveWheelGeo(cfg, -1) };
}

const isPhotoWheels = typeof window !== 'undefined' && Boolean(new URLSearchParams(window.location.search).get('shot'));

const WHEEL_CFGS = {
  ae86Front: { radius: 0.318, width: 0.25, rimRadius: 0.212, rimHex: 0x303846, lipHex: 0xd6e0ec, bandHex: 0x464e5c, caliperHex: 0xd42622, segs: 28 },
  ae86Rear: { radius: 0.326, width: 0.295, rimRadius: 0.218, rimHex: 0x303846, lipHex: 0xd6e0ec, bandHex: 0x464e5c, caliperHex: 0xd42622, segs: 28 },
  sportFront: { radius: 0.33, width: 0.28, rimRadius: 0.22, rimHex: 0xd0d8e4, lipHex: 0xf0f4fa, bandHex: 0x8b95a6, segs: 28 },
  sportRear: { radius: 0.345, width: 0.35, rimRadius: 0.23, rimHex: 0xd0d8e4, lipHex: 0xf0f4fa, bandHex: 0x8b95a6, segs: 28 },
  rallyFront: { radius: 0.33, width: 0.27, rimRadius: 0.205, rimHex: 0xd9a842, lipHex: 0xf2cc6c, bandHex: 0x9aa4b4, segs: 28 },
  rallyRear: { radius: 0.335, width: 0.30, rimRadius: 0.21, rimHex: 0xd9a842, lipHex: 0xf2cc6c, bandHex: 0x9aa4b4, segs: 28 },
  formulaFront: { radius: 0.32, width: 0.33, rimRadius: 0.185, rimHex: 0x2a303c, lipHex: 0xd8dfe8, bandHex: 0xe8382c, caliperHex: 0xf59e0b, segs: 28 },
  formulaRear: { radius: 0.355, width: 0.43, rimRadius: 0.20, rimHex: 0x2a303c, lipHex: 0xd8dfe8, bandHex: 0xe8382c, caliperHex: 0xf59e0b, segs: 28 },
};

const wheelPairBuilder = isPhotoWheels ? makeWheelPair : makeLiveWheelPair;

export const WHEEL_GEOS = {
  ae86Front: wheelPairBuilder(WHEEL_CFGS.ae86Front),
  ae86Rear: wheelPairBuilder(WHEEL_CFGS.ae86Rear),
  sportFront: wheelPairBuilder(WHEEL_CFGS.sportFront),
  sportRear: wheelPairBuilder(WHEEL_CFGS.sportRear),
  rallyFront: wheelPairBuilder(WHEEL_CFGS.rallyFront),
  rallyRear: wheelPairBuilder(WHEEL_CFGS.rallyRear),
  formulaFront: wheelPairBuilder(WHEEL_CFGS.formulaFront),
  formulaRear: wheelPairBuilder(WHEEL_CFGS.formulaRear),
};

export const WHEEL_MAT = isPhotoWheels
  ? new THREE.MeshPhongMaterial({
      vertexColors: true,
      shininess: 52,
      specular: new THREE.Color(0x6e7b8e),
    })
  : new THREE.MeshLambertMaterial({
      vertexColors: true,
    });
