// Dockyard memory-corner right-hand trackside detail (15.6 / 14.A05):
// Merged/instanced patterned barrier wrap, coloured kerb markings, tyre stacks, sponsor boards,
// compact spectator grandstand + crowd, sculpted trees, and trackside light pole right below "+16% GRIP LINE".
import * as THREE from 'three';

function makeSponsorBoardTexture(lines) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = lines.bg;
  ctx.fillRect(0, 0, 512, 128);
  // Diagonal racing accent stripes on ends
  ctx.fillStyle = lines.accent;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(54, 0); ctx.lineTo(26, 128); ctx.lineTo(0, 128);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(458, 0); ctx.lineTo(512, 0); ctx.lineTo(512, 128); ctx.lineTo(484, 128);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = lines.accent;
  ctx.fillRect(0, 0, 512, 11);
  ctx.fillRect(0, 117, 512, 11);
  ctx.fillStyle = lines.fg;
  ctx.font = '800 58px "Barlow Condensed", "Oswald", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(lines.title, 256, 56);
  ctx.fillStyle = lines.subCol || '#FFD866';
  ctx.font = '700 22px "Barlow Condensed", "Oswald", sans-serif';
  ctx.fillText(lines.sub, 256, 98);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addTyreStack(parts, x, y, z, cols = 3, rows = 3, accentHex = 0xd93829) {
  for (let c = 0; c < cols; c++) {
    const ox = (c - (cols - 1) * 0.5) * 0.82;
    const oz = ((c & 1) ? 0.12 : -0.06);
    for (let r = 0; r < rows; r++) {
      const col = r === rows - 1 ? accentHex : (r === 1 ? 0xebedf2 : 0x1e222a);
      parts.push({
        geo: new THREE.CylinderGeometry(0.38, 0.38, 0.30, 8),
        color: col,
        px: x + ox,
        py: y + 0.15 + r * 0.30,
        pz: z + oz,
      });
    }
  }
}

function addMiniTree(parts, x, y, z, scale = 1.0) {
  parts.push(
    { geo: new THREE.CylinderGeometry(0.22 * scale, 0.34 * scale, 2.2 * scale, 5), color: 0x563d2b, px: x, py: y + 1.1 * scale, pz: z },
    { geo: new THREE.ConeGeometry(1.95 * scale, 3.0 * scale, 6), color: 0x2f5a3c, px: x, py: y + 3.0 * scale, pz: z },
    { geo: new THREE.ConeGeometry(1.48 * scale, 2.8 * scale, 6), color: 0x3f764e, px: x + 0.1 * scale, py: y + 4.9 * scale, pz: z },
    { geo: new THREE.ConeGeometry(0.92 * scale, 2.2 * scale, 6), color: 0x569262, px: x - 0.06 * scale, py: y + 6.5 * scale, pz: z },
  );
}

function addTrackLightPole(parts, glowParts, x, y, z, yaw, height = 9.5) {
  const sx = Math.sin(yaw);
  const cz = Math.cos(yaw);
  parts.push(
    { box: [0.34, 0.6, 0.34], color: 0x3b4452, px: x, py: y + 0.3, pz: z, ry: yaw },
    { box: [0.18, height, 0.18], color: 0x626f82, px: x, py: y + height * 0.5, pz: z, ry: yaw },
    { box: [0.16, 0.16, 2.4], color: 0x738196, px: x + sx * 1.05, py: y + height - 0.1, pz: z + cz * 1.05, ry: yaw },
    { box: [0.95, 0.24, 0.55], color: 0x262e3a, px: x + sx * 2.1, py: y + height - 0.15, pz: z + cz * 2.1, ry: yaw },
  );
  glowParts.push(
    { box: [0.84, 0.12, 0.44], color: 0xffe4a8, px: x + sx * 2.1, py: y + height - 0.28, pz: z + cz * 2.1, ry: yaw },
  );
}

function addCompactGrandstand(parts, glowParts, crowdSlots, x, y, z, yaw, width = 14.5, accentHex = 0xdfa022) {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const toW = (lx, ly, lz) => [x + lx * cos + lz * sin, y + ly, z - lx * sin + lz * cos];

  // Compact concrete deck + 4 tiered seating rows + angled steel canopy + colourful fascia
  const [bx, by, bz] = toW(0, 0.55, -0.4);
  parts.push({ box: [width, 1.1, 6.2], color: 0x333c4a, px: bx, py: by, pz: bz, ry: yaw });
  const [fx, fy, fz] = toW(0, 1.25, 2.55);
  parts.push({ box: [width, 0.45, 0.26], color: accentHex, px: fx, py: fy, pz: fz, ry: yaw });

  const tierColors = [0x263244, 0x303e54, 0x263244, 0x303e54];
  const shirtPalette = [0xf2a93b, 0xd93829, 0x38bdf8, 0xf8fafc, 0x22c55e, 0xf97316, 0xe879f9, 0xfacc15];
  for (let t = 0; t < 4; t++) {
    const ty = 1.35 + t * 0.72;
    const tz = 1.65 - t * 1.18;
    const [tx, tty, ttz] = toW(0, ty, tz);
    parts.push({ box: [width - 0.6, 0.56, 1.05], color: tierColors[t], px: tx, py: tty, pz: ttz, ry: yaw });
    const cols = Math.floor((width - 1.4) / 0.72);
    for (let c = 0; c < cols; c++) {
      if (((c * 5 + t * 3) % 7) === 0) continue;
      const lx = -width * 0.5 + 0.9 + c * 0.72;
      const [px, py, pz] = toW(lx, ty + 0.30, tz + 0.14);
      crowdSlots.push({
        x: px,
        y: py,
        z: pz,
        yaw,
        color: shirtPalette[(c * 3 + t * 5) % shirtPalette.length],
        scaleY: 0.88 + ((c + t) % 3) * 0.10,
      });
    }
  }

  // Back wall + twin canopy pillars + overhanging roof + warm underside strip
  const [bkx, bky, bkz] = toW(0, 3.2, -3.3);
  parts.push({ box: [width, 5.2, 0.36], color: 0x1e2634, px: bkx, py: bky, pz: bkz, ry: yaw });
  for (const s of [-1, 1]) {
    const [px, py, pz] = toW(s * (width * 0.45), 3.3, -2.9);
    parts.push({ box: [0.34, 5.4, 0.34], color: 0x627084, px, py, pz, ry: yaw });
  }
  const [rfx, rfy, rfz] = toW(0, 5.85, -0.4);
  parts.push({ box: [width + 0.6, 0.28, 6.6], color: 0x273142, px: rfx, py: rfy, pz: rfz, ry: yaw });
  const [rfex, rfey, rfez] = toW(0, 5.85, 2.85);
  parts.push({ box: [width + 0.6, 0.34, 0.28], color: accentHex, px: rfex, py: rfey, pz: rfez, ry: yaw });
  const [glx, gly, glz] = toW(0, 5.66, 0.8);
  glowParts.push({ box: [width - 1.2, 0.12, 0.42], color: 0xffe4a0, px: glx, py: gly, pz: glz, ry: yaw });
}

export function buildDockyardRightTrackside(spline, group, parts, glowParts, crowdSlots, anchors, liveMode = false) {
  const hw = spline.halfWidth;
  const len = spline.length;
  const memF = spline.def.memoryCenterS || 0.19;
  const memSmp = spline.sampleAtS(memF * len);
  const inSide = memSmp.curvature >= 0 ? 1 : -1;

  // 1. Patterned barrier wrap + coloured apron/kerb chevron markings along the RIGHT roadside edge (frac 0.145 .. 0.315)
  const segCount = 40;
  for (let i = 0; i < segCount; i++) {
    const f = 0.148 + (i / segCount) * 0.168;
    const smp = spline.sampleAtS(f * len);
    const yaw = Math.atan2(smp.tx, smp.tz);

    // Painted racing stripe wrap proudly mounted on the track-facing face of the inside concrete wall
    const wallDist = hw + 3.06;
    const wx = smp.x + smp.rx * inSide * wallDist;
    const wz = smp.z + smp.rz * inSide * wallDist;
    const stripeCol = (i % 3 === 0) ? 0xdfa022 : ((i % 3 === 1) ? 0x1b2b44 : 0xf2f4f8);
    parts.push(
      { box: [0.18, 0.56, 2.50], color: stripeCol, px: wx, py: smp.y + 0.66, pz: wz, ry: yaw },
      { box: [0.22, 0.18, 2.50], color: 0xd93829, px: wx, py: smp.y + 1.04, pz: wz, ry: yaw },
    );

    // Coloured kerb / painted verge chevron pads between kerb & inside wall (replaces boring plain grey concrete verge!)
    const padDist = hw + 1.98;
    const px = smp.x + smp.rx * inSide * padDist;
    const pz = smp.z + smp.rz * inSide * padDist;
    const padCol = (i & 1) === 0 ? 0x243448 : 0xe4a628;
    parts.push(
      { box: [1.55, 0.05, 1.85], color: padCol, px, py: smp.y + 0.03, pz, ry: yaw },
    );
  }

  // 2. Stacked tyre bundles right along the inside barrier edge
  for (const [f, distOff, accent] of [
    [0.166, 2.52, 0xd93829],
    [0.186, 2.55, 0xf2a93b],
    [0.208, 2.55, 0xd93829],
    [0.244, 2.55, 0xf2a93b],
    [0.284, 2.55, 0xd93829],
  ]) {
    const smp = spline.sampleAtS(f * len);
    addTyreStack(
      parts,
      smp.x + smp.rx * inSide * (hw + distOff),
      smp.y,
      smp.z + smp.rz * inSide * (hw + distOff),
      3,
      3,
      accent,
    );
  }

  // 3. Two bold sponsor boards with original invented names along the right wall (clear of yellow pointer!)
  const boardSpecs = [
    { f: 0.174, dist: hw + 3.95, yawBias: -0.25, title: 'TORQWORKS', sub: 'SYNTHETIC RACE OIL', bg: '#131A26', fg: '#FFF6E0', accent: '#F2A93B' },
    { f: 0.254, dist: hw + 4.40, yawBias: -0.45, title: 'KUMO GRIP', sub: 'COMPOUND TYRES', bg: '#1E1418', fg: '#FFD866', accent: '#D93829' },
  ];
  for (let b = 0; b < boardSpecs.length; b++) {
    const bs = boardSpecs[b];
    const smp = spline.sampleAtS(bs.f * len);
    const bx = smp.x + smp.rx * inSide * bs.dist;
    const bz = smp.z + smp.rz * inSide * bs.dist;
    const yaw = Math.atan2(-smp.rx * inSide, -smp.rz * inSide) + (bs.yawBias || 0);
    // Steel support frame merged into static parts
    parts.push(
      { box: [7.8, 2.1, 0.26], color: 0x1b2230, px: bx, py: smp.y + 2.05, pz: bz, ry: yaw },
      { box: [0.22, 1.8, 0.22], color: 0x5c697c, px: bx - Math.cos(yaw) * 3.0, py: smp.y + 0.90, pz: bz + Math.sin(yaw) * 3.0, ry: yaw },
      { box: [0.22, 1.8, 0.22], color: 0x5c697c, px: bx + Math.cos(yaw) * 3.0, py: smp.y + 0.90, pz: bz - Math.sin(yaw) * 3.0, ry: yaw },
    );
    if (!liveMode) {
      const tex = makeSponsorBoardTexture(bs);
      const face = new THREE.Mesh(
        new THREE.PlaneGeometry(7.5, 1.9),
        new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide }),
      );
      face.position.set(bx + Math.sin(yaw) * 0.16, smp.y + 2.05, bz + Math.cos(yaw) * 0.16);
      face.rotation.y = yaw;
      group.add(face);
      const backFace = new THREE.Mesh(
        new THREE.PlaneGeometry(7.5, 1.9),
        new THREE.MeshLambertMaterial({ map: tex }),
      );
      backFace.position.set(bx - Math.sin(yaw) * 0.16, smp.y + 2.05, bz - Math.cos(yaw) * 0.16);
      backFace.rotation.y = yaw + Math.PI;
      group.add(backFace);
    }
    anchors.push({ name: `dockyard-sponsor-${b}`, x: bx, y: smp.y + 2, z: bz, radius: 6 });
  }

  // 4. Compact spectator grandstand + colourful cheering crowd angled TOWARD the camera & corner apex!
  const gsSmp = spline.sampleAtS(0.246 * len);
  const gsX = gsSmp.x + gsSmp.rx * inSide * (hw + 12.2);
  const gsZ = gsSmp.z + gsSmp.rz * inSide * (hw + 12.2);
  // Face the grandstand toward the camera/corner entry (-X, +Z direction) so colourful spectators & canopy lights read cleanly!
  const camRef = spline.sampleAtS(0.145 * len);
  const gsYaw = Math.atan2(camRef.x - gsX, camRef.z - gsZ);
  // Concrete pier platform grounded solidly over the harbor cove edge
  parts.push({ box: [24.0, 0.7, 13.5], color: 0x5d6775, px: gsX, py: gsSmp.y - 0.35, pz: gsZ, ry: gsYaw });
  addCompactGrandstand(parts, glowParts, crowdSlots, gsX, gsSmp.y, gsZ, gsYaw, 15.5, 0xdfa022);
  anchors.push({ name: 'dockyard-right-grandstand', x: gsX, y: gsSmp.y + 4, z: gsZ, radius: 12 });

  // 5. Two lush sculpted trees flanking the compact grandstand (clear of road & pointer line!)
  const tr1Smp = spline.sampleAtS(0.214 * len);
  addMiniTree(parts, tr1Smp.x + tr1Smp.rx * inSide * (hw + 14.5), tr1Smp.y, tr1Smp.z + tr1Smp.rz * inSide * (hw + 14.5), 1.05);
  const tr2Smp = spline.sampleAtS(0.282 * len);
  addMiniTree(parts, tr2Smp.x + tr2Smp.rx * inSide * (hw + 12.5), tr2Smp.y, tr2Smp.z + tr2Smp.rz * inSide * (hw + 12.5), 1.20);

  // 6. Trackside light poles illuminating the right wall & apex
  for (const lf of [0.188, 0.232, 0.276]) {
    const ls = spline.sampleAtS(lf * len);
    const lYaw = Math.atan2(-ls.rx * inSide, -ls.rz * inSide);
    addTrackLightPole(
      parts,
      glowParts,
      ls.x + ls.rx * inSide * (hw + 4.05),
      ls.y,
      ls.z + ls.rz * inSide * (hw + 4.05),
      lYaw,
      9.8,
    );
  }
}
