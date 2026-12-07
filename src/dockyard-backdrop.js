// Dockyard memory-shot top-band & lower-right infield detail (15.7 / 14.A055):
// (1) TOP BAND: distant lit skyline, far grandstand + crowd, floodlight towers with glow,
//     sponsor banners (invented names), racing flags, hot-air balloon, and backlit sunset clouds.
// (2) LOWER RIGHT: striped grass, decorated infield pond + paved paddock markings, pit tents,
//     stacked tyres, light poles, parked paddock cars, and spectators. Merged/instanced for high FPS.
import * as THREE from 'three';
import { addFloodlightTower, addGrandstand } from './landmark-parts.js';

function makeInfieldTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // 1. Mowed striped racing grass base across entire infield
  for (let i = 0; i < 32; i++) {
    ctx.fillStyle = (i & 1) === 0 ? '#3d6e42' : '#4a804d';
    ctx.fillRect(0, i * 16, 512, 16);
  }
  // Subtle diagonal mow sheen + turf grain
  ctx.fillStyle = 'rgba(255, 240, 190, 0.04)';
  for (let i = -16; i < 32; i += 2) {
    ctx.beginPath();
    ctx.moveTo(i * 28, 0);
    ctx.lineTo(i * 28 + 14, 0);
    ctx.lineTo(i * 28 - 180, 512);
    ctx.lineTo(i * 28 - 194, 512);
    ctx.closePath();
    ctx.fill();
  }

  // 2. Paved paddock & service bay area on the lower/right infield with crisp bay markings
  ctx.fillStyle = '#474f5c';
  ctx.fillRect(42, 236, 360, 224);
  ctx.strokeStyle = '#d5dde8';
  ctx.lineWidth = 5;
  ctx.strokeRect(48, 242, 348, 212);
  // Service access lane + yellow/black safety curb strip
  ctx.fillStyle = '#39404b';
  ctx.fillRect(48, 242, 348, 48);
  ctx.strokeStyle = '#f2a93b';
  ctx.lineWidth = 4;
  ctx.setLineDash([16, 12]);
  ctx.beginPath();
  ctx.moveTo(58, 266);
  ctx.lineTo(386, 266);
  ctx.stroke();
  ctx.setLineDash([]);
  // Painted parking / pit bay stalls
  ctx.strokeStyle = 'rgba(245, 240, 225, 0.85)';
  ctx.lineWidth = 3.5;
  for (let b = 0; b < 5; b++) {
    const bx = 66 + b * 64;
    ctx.strokeRect(bx, 314, 52, 110);
  }
  // Paddock emblem circle
  ctx.strokeStyle = '#f2a93b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(448, 352, 36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(242, 169, 59, 0.22)';
  ctx.fill();

  // 3. Decorated scenic infield pond (upper-left quadrant of infield) with stone border & ripple rings
  ctx.save();
  ctx.translate(168, 126);
  ctx.fillStyle = '#8b949e';
  ctx.beginPath();
  ctx.ellipse(0, 0, 108, 66, -0.14, 0, Math.PI * 2);
  ctx.fill();
  const wg = ctx.createRadialGradient(-20, -10, 8, 0, 0, 98);
  wg.addColorStop(0, '#2c7292');
  wg.addColorStop(0.6, '#1c4f70');
  wg.addColorStop(1, '#133752');
  ctx.fillStyle = wg;
  ctx.beginPath();
  ctx.ellipse(0, 0, 96, 56, -0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(180, 225, 245, 0.28)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(-18, -6, 36, 18, -0.14, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(26, 14, 24, 12, -0.14, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 4. Paved perimeter walkway hugging the inside track edge
  ctx.fillStyle = '#5a6370';
  ctx.fillRect(0, 0, 512, 22);
  ctx.fillRect(0, 0, 22, 512);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBannerStripTexture(text, bg, fg, accent) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 512, 12);
  ctx.fillRect(0, 84, 512, 12);
  ctx.fillStyle = fg;
  ctx.font = '800 54px "Barlow Condensed", "Oswald", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGlowSpriteTex(c0, c1) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, c0);
  g.addColorStop(0.42, c1);
  g.addColorStop(1, 'rgba(255, 190, 100, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCloudTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d');
  const puffs = [
    [68, 56, 52, 24],
    [118, 44, 64, 30],
    [168, 52, 56, 26],
    [206, 62, 36, 18],
    [40, 64, 32, 16],
  ];
  for (const [x, y, rx, ry] of puffs) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, rx);
    g.addColorStop(0.0, 'rgba(255, 178, 102, 0.62)');
    g.addColorStop(0.55, 'rgba(232, 114, 72, 0.34)');
    g.addColorStop(1.0, 'rgba(180, 68, 62, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addPitTent(parts, x, y, z, yaw, roofHex, stripeHex) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const toW = (lx, ly, lz) => [x + lx * cos + lz * sin, y + ly, z - lx * sin + lz * cos];
  for (const [lx, lz] of [[-2.1, -1.7], [2.1, -1.7], [-2.1, 1.7], [2.1, 1.7]]) {
    const [px, py, pz] = toW(lx, 1.4, lz);
    parts.push({ box: [0.14, 2.8, 0.14], color: 0xd0d8e4, px, py, pz, ry: yaw });
  }
  const [rx, ry, rz] = toW(0, 2.95, 0);
  parts.push(
    { box: [4.6, 0.42, 3.8], color: roofHex, px: rx, py: ry, pz: rz, ry: yaw },
    { box: [4.68, 0.16, 3.88], color: stripeHex, px: rx, py: ry - 0.18, pz: rz, ry: yaw },
    { geo: new THREE.ConeGeometry(2.9, 1.15, 4), color: roofHex, px: rx, py: ry + 0.78, pz: rz, ry: yaw + Math.PI * 0.25 },
  );
  // Service table under canopy
  const [tx, ty, tz] = toW(0, 0.48, 0);
  parts.push({ box: [2.6, 0.92, 1.1], color: 0x242c3a, px: tx, py: ty, pz: tz, ry: yaw });
}

function addParkedCar(parts, x, y, z, yaw, bodyHex) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const toW = (lx, ly, lz) => [x + lx * cos + lz * sin, y + ly, z - lx * sin + lz * cos];
  const [bx, by, bz] = toW(0, 0.48, 0);
  const [cx, cy, cz] = toW(0, 1.02, -0.15);
  parts.push(
    { box: [1.82, 0.62, 4.15], color: bodyHex, px: bx, py: by, pz: bz, ry: yaw },
    { box: [1.46, 0.50, 2.05], color: 0x1c2c40, px: cx, py: cy, pz: cz, ry: yaw },
  );
  for (const [lx, lz] of [[-0.86, 1.25], [0.86, 1.25], [-0.86, -1.25], [0.86, -1.25]]) {
    const [wx, wy, wz] = toW(lx, 0.32, lz);
    parts.push({ box: [0.24, 0.62, 0.62], color: 0x181c22, px: wx, py: wy, pz: wz, ry: yaw });
  }
}

export function buildDockyardBackdropAndInfield(spline, group, parts, glowParts, crowdSlots, anchors, liveMode = false) {
  const hw = spline.halfWidth;
  const len = spline.length;
  const outSide = -1;
  const shirtPalette = [0xf2a93b, 0xd93829, 0x38bdf8, 0xf8fafc, 0x22c55e, 0xf97316, 0xe879f9];

  // =========================================================================
  // (1) TOP BAND: Distant skyline, far grandstand + crowd, floodlight towers
  //     with glow, sponsor banners (invented names), flags, hot-air balloon,
  //     and sunset clouds (keeping the approved red-orange dusk sky colour!).
  // =========================================================================

  // 1a. Distant harbor-city skyline silhouette with warm lit window strips across the far horizon (z = -152 .. -174)
  const skylineSpecs = [
    [-108, 16, 22, 12], [-86, 22, 28, 14], [-64, 18, 34, 13], [-42, 20, 26, 12],
    [-18, 24, 40, 14], [8, 18, 30, 12], [34, 22, 36, 14], [60, 18, 25, 12], [88, 24, 32, 14],
  ];
  for (let i = 0; i < skylineSpecs.length; i++) {
    const [sx, w, h, d] = skylineSpecs[i];
    const sz = -158 - (i % 3) * 9;
    const tone = (i & 1) === 0 ? 0x182438 : 0x212e44;
    parts.push(
      { box: [w, h, d], color: tone, px: sx, py: h * 0.5, pz: sz },
      { box: [w * 0.55, 2.2, d * 0.55], color: 0x2a3850, px: sx, py: h + 1.1, pz: sz },
    );
    // Glowing warm amber/gold office window bands facing the track
    const rows = Math.max(2, Math.floor((h - 4) / 5.5));
    for (let r = 0; r < rows; r++) {
      glowParts.push({
        box: [w * 0.72, 0.95, 0.3],
        color: ((i + r) % 3 === 0) ? 0x9ad8ff : 0xffcf7a,
        px: sx,
        py: 4.5 + r * 5.2,
        pz: sz + d * 0.5 + 0.16,
      });
    }
  }

  // 1b. Far outer grandstand with colourful crowd behind the corner fence (facing the bend!)
  const farGsSmp = spline.sampleAtS(0.245 * len);
  const farGsX = farGsSmp.x + farGsSmp.rx * outSide * (hw + 14.5);
  const farGsZ = farGsSmp.z + farGsSmp.rz * outSide * (hw + 14.5);
  const farGsYaw = Math.atan2(-farGsSmp.rx * outSide, -farGsSmp.rz * outSide);
  parts.push({ box: [32, 0.9, 13], color: 0x3b4452, px: farGsX, py: -0.45, pz: farGsZ, ry: farGsYaw });
  addGrandstand(parts, glowParts, crowdSlots, farGsX, 0, farGsZ, farGsYaw, 28, 0xd93829);
  anchors.push({ name: 'dockyard-far-grandstand', x: farGsX, y: 6, z: farGsZ, radius: 16 });

  // 1c. Three tall stadium floodlight towers rising into the red-orange sky + warm additive glow sprites
  const glowSprites = [];
  for (const [ff, dist, h] of [[0.188, hw + 17.5, 23], [0.232, hw + 19.0, 26], [0.285, hw + 18.0, 24]]) {
    const fs = spline.sampleAtS(ff * len);
    const fx = fs.x + fs.rx * outSide * dist;
    const fz = fs.z + fs.rz * outSide * dist;
    const fyaw = Math.atan2(-fs.rx * outSide, -fs.rz * outSide);
    addFloodlightTower(parts, glowParts, fx, 0, fz, fyaw, h);
    glowSprites.push({ x: fx, y: h + 0.5, z: fz, size: 11.5 });
    anchors.push({ name: 'dockyard-floodlight', x: fx, y: h, z: fz, radius: 8 });
  }
  if (!liveMode && glowSprites.length > 0) {
    const gMat = new THREE.SpriteMaterial({
      map: makeGlowSpriteTex('rgba(255,248,218,0.92)', 'rgba(255,176,84,0.38)'),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    for (const g of glowSprites) {
      const sp = new THREE.Sprite(gMat);
      sp.position.set(g.x, g.y, g.z);
      sp.scale.set(g.size, g.size, 1);
      group.add(sp);
    }
  }

  // 1d. High sponsor banners (invented names) behind the far corner fence & grandstand fascia
  if (!liveMode) {
    const topBanners = [
      { f: 0.206, dist: hw + 7.2, y: 4.4, w: 12.5, h: 2.3, text: 'VOLTA RACING', bg: '#141B2D', fg: '#FFF6E0', ac: '#F2A93B' },
      { f: 0.258, dist: hw + 7.2, y: 4.4, w: 12.5, h: 2.3, text: 'SHINKO LABS', bg: '#201318', fg: '#FFD866', ac: '#D93829' },
    ];
    for (const tb of topBanners) {
      const smp = spline.sampleAtS(tb.f * len);
      const bx = smp.x + smp.rx * outSide * tb.dist;
      const bz = smp.z + smp.rz * outSide * tb.dist;
      const yaw = Math.atan2(-smp.rx * outSide, -smp.rz * outSide);
      parts.push(
        { box: [0.24, tb.y, 0.24], color: 0x526072, px: bx - Math.cos(yaw) * 4.5, py: tb.y * 0.5, pz: bz + Math.sin(yaw) * 4.5, ry: yaw },
        { box: [0.24, tb.y, 0.24], color: 0x526072, px: bx + Math.cos(yaw) * 4.5, py: tb.y * 0.5, pz: bz - Math.sin(yaw) * 4.5, ry: yaw },
      );
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(tb.w, tb.h),
        new THREE.MeshLambertMaterial({ map: makeBannerStripTexture(tb.text, tb.bg, tb.fg, tb.ac), side: THREE.DoubleSide }),
      );
      mesh.position.set(bx, tb.y, bz);
      mesh.rotation.y = yaw;
      group.add(mesh);
    }
  }

  // 1e. Colourful fluttering flags along the far fence + a glowing striped hot-air balloon in the dusk sky!
  const flagCols = [0xd93829, 0xf2a93b, 0x38bdf8, 0xf8fafc, 0x22c55e, 0xf97316];
  for (let fi = 0; fi < 7; fi++) {
    const fs = spline.sampleAtS((0.175 + fi * 0.022) * len);
    const fx = fs.x + fs.rx * outSide * (hw + 6.2);
    const fz = fs.z + fs.rz * outSide * (hw + 6.2);
    parts.push(
      { box: [0.12, 7.6, 0.12], color: 0xd0d8e4, px: fx, py: 3.8, pz: fz },
      { box: [2.1, 1.05, 0.08], color: flagCols[fi % flagCols.length], px: fx + 1.05, py: 6.9, pz: fz, ry: 0.22 },
    );
  }
  // Striped hot-air balloon floating cleanly in the upper-center dusk sky (clear of callout boxes!)
  const bx = -12, by = 32, bz = -138;
  parts.push(
    { geo: new THREE.SphereGeometry(5.6, 12, 10), color: 0xd93829, px: bx, py: by + 5.8, pz: bz, sx: 1.0, sy: 1.15, sz: 1.0 },
    { geo: new THREE.CylinderGeometry(5.55, 5.45, 2.2, 12), color: 0xffd866, px: bx, py: by + 6.2, pz: bz },
    { geo: new THREE.CylinderGeometry(4.5, 2.3, 3.2, 10), color: 0x1c3152, px: bx, py: by + 1.4, pz: bz },
    { box: [1.9, 1.5, 1.9], color: 0x6e4a2e, px: bx, py: by - 2.4, pz: bz },
  );
  glowParts.push({ box: [1.1, 1.1, 1.1], color: 0xffe49e, px: bx, py: by - 0.6, pz: bz });

  // 1f. Soft backlit sunset clouds floating across the upper dusk sky (keeps red-orange sky colour!)
  if (!liveMode) {
    const cloudTex = makeCloudTexture();
    const cloudMat = new THREE.MeshBasicMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const cloudDefs = [
      [-65, 22, -172, 48, 12],
      [-8, 25, -178, 56, 13],
      [48, 23, -174, 52, 12],
      [96, 20, -168, 44, 11],
    ];
    for (const [cx, cy, cz, cw, ch] of cloudDefs) {
      const cm = new THREE.Mesh(new THREE.PlaneGeometry(cw, ch), cloudMat);
      cm.position.set(cx, cy, cz);
      cm.lookAt(-68, 6, -54);
      group.add(cm);
    }
  }

  // =========================================================================
  // (2) LOWER RIGHT INFIELD: Striped grass, decorated infield pond & paved
  //     paddock markings, pit tents, stacked tyres, light poles, parked cars,
  //     and infield spectators (replaces plain grey floor + flat dark blue!).
  // =========================================================================

  // 2a. Textured infield deck spanning x=[-65..+25], z=[-72..-16] at y=-0.02 (cleanly above -0.14 harbor water!)
  const infieldMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(86, 56),
    new THREE.MeshLambertMaterial({ map: makeInfieldTexture() }),
  );
  infieldMesh.rotation.x = -Math.PI * 0.5;
  infieldMesh.position.set(-22, -0.02, -44);
  group.add(infieldMesh);

  // 2b. Colourful race-team pit tents right in the visible lower-right striped-grass / paved infield pocket
  addPitTent(parts, -53.5, 0, -63.5, 0.35, 0xd93829, 0xf8fafc);
  addPitTent(parts, -44.5, 0, -59.0, 0.25, 0x1c3558, 0xf2a93b);
  addPitTent(parts, -35.5, 0, -55.5, 0.15, 0x228b64, 0xf8fafc);

  // 2c. Parked paddock cars neatly angled in the visible lower-right infield paddock
  addParkedCar(parts, -57.5, 0, -57.5, 0.45, 0xe04832);
  addParkedCar(parts, -49.5, 0, -54.0, 0.38, 0x3b82c4);
  addParkedCar(parts, -41.5, 0, -51.5, 0.32, 0xf2b438);

  // 2d. Stacked tyre bundles + infield light poles along the visible lower-right apron
  for (const [tx, tz] of [[-58.5, -66.5], [-49.5, -62.5], [-39.5, -58.5]]) {
    for (let c = 0; c < 3; c++) {
      for (let r = 0; r < 3; r++) {
        parts.push({
          geo: new THREE.CylinderGeometry(0.38, 0.38, 0.30, 8),
          color: r === 2 ? 0xf2a93b : (r === 1 ? 0xebedf2 : 0x1e222a),
          px: tx + c * 0.80,
          py: 0.15 + r * 0.30,
          pz: tz,
        });
      }
    }
  }
  for (const [lx, lz] of [[-55.0, -61.0], [-42.0, -56.5]]) {
    parts.push(
      { box: [0.22, 8.2, 0.22], color: 0x627082, px: lx, py: 4.1, pz: lz },
      { box: [1.4, 0.26, 0.65], color: 0x262e3a, px: lx, py: 8.2, pz: lz },
    );
    glowParts.push({ box: [1.25, 0.14, 0.52], color: 0xffe4a8, px: lx, py: 8.04, pz: lz });
  }

  // 2e. Infield spectators & pit crew standing near the pit tents, parked cars & pond walkway
  const crewSpots = [
    [-56.0, -64.5], [-54.8, -64.0], [-51.0, -61.8], [-49.8, -61.2], [-47.0, -60.5],
    [-45.8, -60.0], [-41.8, -58.0], [-40.4, -57.4], [-37.8, -56.2], [-36.4, -55.8],
    [-53.0, -57.0], [-51.5, -56.4], [-45.5, -54.2], [-44.2, -53.6],
  ];
  for (let k = 0; k < crewSpots.length; k++) {
    const [cx, cz] = crewSpots[k];
    crowdSlots.push({
      x: cx,
      y: 0.02,
      z: cz,
      yaw: -0.65 + (k % 3) * 0.35,
      color: shirtPalette[k % shirtPalette.length],
      scaleY: 0.92 + (k % 3) * 0.08,
    });
  }
}
