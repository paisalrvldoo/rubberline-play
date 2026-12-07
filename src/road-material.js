// Rich dark-charcoal asphalt look: per-circuit warm/cool tint, crisp high-freq tiling aggregate/seams/patches,
// glossy sun-catching rubber sheen, and damp/wet Fresnel variety by time of day.
import * as THREE from 'three';
import { createRandom } from './random.js';

export const CIRCUIT_ASPHALT = {
  // [r, g, b] in 0..255 sRGB base bare asphalt (warm sunlit contrast vs near-black glossy rubber ribbon)
  ironworks: { base: [138, 116, 94], specHex: 0xffe4b0, fresnelHex: 0xffcc80, damp: 0.14, sheen: 0.92 },
  saltbowl:  { base: [108, 94, 72], specHex: 0xfff0cc, fresnelHex: 0xffe2a8, damp: 0.08, sheen: 0.90 },
  redclay:   { base: [118, 84, 66], specHex: 0xffd090, fresnelHex: 0xffa864, damp: 0.14, sheen: 0.95 },
  dockyard:  { base: [96, 106, 120], specHex: 0xffcf8c, fresnelHex: 0xa4cce8, damp: 0.36, sheen: 1.14 },
  millstone: { base: [84, 96, 88], specHex: 0xd8e8f2, fresnelHex: 0x9abac8, damp: 0.34, sheen: 1.05 },
  foundry:   { base: [74, 86, 108], specHex: 0xffc87a, fresnelHex: 0x7eb2e0, damp: 0.44, sheen: 1.18 },
  kestrel:   { base: [78, 92, 110], specHex: 0xc2def4, fresnelHex: 0x82bedc, damp: 0.38, sheen: 1.12 },
  basalt:    { base: [76, 82, 100], specHex: 0xffae6e, fresnelHex: 0x7c9ed4, damp: 0.42, sheen: 1.18 },
};

let _detailTex = null;

function getAsphaltDetailTexture() {
  if (_detailTex) return _detailTex;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(S, S);
  const d = img.data;
  const rng = createRandom(9137);

  // Fine mineral aggregate stone grit + subtle dark tarmac seams + micro-patches
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      const fine = (rng() - 0.5) * 46;
      const coarse = (Math.sin(x * 0.14 + y * 0.09) * Math.cos(y * 0.17 - x * 0.08)) * 12;
      const speckle = rng() > 0.94 ? 26 : (rng() < 0.06 ? -28 : 0);
      // Longitudinal paving lane seam at y ~ 128 and subtle transverse joint at x ~ 12
      const longSeam = Math.abs(y - 128) < 2 ? -24 : 0;
      const transJoint = x < 3 && (y % 4 !== 0) ? -18 : 0;
      const v = Math.max(48, Math.min(220, 128 + fine + coarse + speckle + longSeam + transJoint));
      // Slight warm/cool mineral stone glint variation
      d[i + 0] = Math.min(255, v + (speckle > 0 ? 6 : 0));
      d[i + 1] = v;
      d[i + 2] = Math.max(0, v - (speckle > 0 ? 4 : -4));
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Subtle dark tar crack/patch lines
  ctx.strokeStyle = 'rgba(20, 22, 26, 0.36)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, 74);
  ctx.bezierCurveTo(64, 68, 160, 82, 256, 74);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapNearestFilter;
  _detailTex = tex;
  return tex;
}

export function buildRoadMaterial(spline, gripMap, tod = 'golden', liveMode = false) {
  if (liveMode) {
    return new THREE.MeshLambertMaterial({
      map: gripMap.colorTexture,
    });
  }
  const prof = CIRCUIT_ASPHALT[spline.def.id] || CIRCUIT_ASPHALT.ironworks;
  const wetTod = tod === 'night' || tod === 'dusk' || tod === 'bluehour' || tod === 'overcast';
  const dampAmt = Math.min(0.75, prof.damp + (wetTod ? 0.24 : 0.0));
  const detailTex = getAsphaltDetailTexture();
  const repU = Math.max(60, Math.round(spline.length / 4.2));
  const repV = 3.0;

  const mat = new THREE.MeshPhongMaterial({
    map: gripMap.colorTexture,
    specularMap: gripMap.specularTexture,
    specular: new THREE.Color(prof.specHex).multiplyScalar(0.42 * prof.sheen + dampAmt * 0.16),
    shininess: Math.round(92 + dampAmt * 46),
  });

  const fresnelCol = new THREE.Color(prof.fresnelHex);
  mat.customProgramCacheKey = () => `road-p8-${spline.def.id}-${tod}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDetailMap = { value: detailTex };
    shader.uniforms.uDetailRepeat = { value: new THREE.Vector2(repU, repV) };
    shader.uniforms.uDamp = { value: dampAmt };
    shader.uniforms.uFresnelCol = { value: fresnelCol };

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_pars_fragment>',
        `#include <map_pars_fragment>
        uniform sampler2D uDetailMap;
        uniform vec2 uDetailRepeat;
        uniform float uDamp;
        uniform vec3 uFresnelCol;
        float _roadDetail = 1.0;`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float detG = texture2D(uDetailMap, vMapUv * uDetailRepeat).g;
        _roadDetail = 0.78 + detG * 0.44;
        diffuseColor.rgb *= (0.84 + detG * 0.34);`,
      )
      .replace(
        '#include <specularmap_fragment>',
        `#include <specularmap_fragment>
        specularStrength = clamp(max(specularStrength * 1.18, uDamp * 0.30) * (0.85 + 0.30 * _roadDetail), 0.0, 1.0);`,
      )
      .replace(
        '#include <dithering_fragment>',
        `vec3 vDir = normalize(vViewPosition);
        float om = 1.0 - clamp(abs(dot(normalize(normal), vDir)), 0.0, 1.0);
        float fres = om * om * om;
        float sheenMask = clamp(specularStrength * 0.85 + uDamp * 0.32, 0.0, 1.0);
        gl_FragColor.rgb += uFresnelCol * fres * sheenMask * (0.14 + uDamp * 0.12);
        #include <dithering_fragment>`,
      );
  };

  return mat;
}
