// Procedural PMREM environment reflection map per time-of-day/showroom for clearcoat car reflections.
import * as THREE from 'three';

const ENV_PALETTES = {
  golden: { zenith: '#1b477e', mid: '#568bc0', horizon: '#ffd082', sun: '#fff7da', ground: '#2a2724' },
  dusk: { zenith: '#142654', mid: '#3a5086', horizon: '#ffaa54', sun: '#ffe0a8', ground: '#1c1d28' },
  bluehour: { zenith: '#0e284b', mid: '#2a6892', horizon: '#80cce2', sun: '#ffb862', ground: '#16202d' },
  noon: { zenith: '#1f72cf', mid: '#78bef0', horizon: '#ebf5ff', sun: '#ffffff', ground: '#3e423a' },
  overcast: { zenith: '#465d74', mid: '#8299ad', horizon: '#cad8e4', sun: '#f2f7fc', ground: '#2e333a' },
  night: { zenith: '#0c1836', mid: '#253c6c', horizon: '#5270a6', sun: '#ffd890', ground: '#131722' },
  showroom: { zenith: '#182436', mid: '#2f435e', horizon: '#6882a4', sun: '#ffffff', ground: '#0d111a' },
};

const _envCache = new Map();
const _simpleEnvCache = new Map();

function buildEnvCanvas(key) {
  const pal = ENV_PALETTES[key];
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');

  // Sky-to-horizon-to-ground gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, pal.zenith);
  grad.addColorStop(0.30, pal.mid);
  grad.addColorStop(0.48, pal.horizon);
  grad.addColorStop(0.53, pal.ground);
  grad.addColorStop(1.0, '#0a0c12');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  // Hot specular sun/key softbox strip + cool rim softbox for automotive clearcoat & glass reflections
  if (key === 'showroom') {
    const soft1 = ctx.createLinearGradient(16, 10, 126, 36);
    soft1.addColorStop(0, 'rgba(255, 254, 250, 0.98)');
    soft1.addColorStop(1, 'rgba(230, 242, 255, 0.88)');
    ctx.fillStyle = soft1;
    ctx.fillRect(16, 12, 108, 18);

    ctx.fillStyle = 'rgba(205, 230, 255, 0.90)';
    ctx.fillRect(142, 20, 94, 15);

    // Crisp horizon light-band reflection along car flanks and curved glass
    const horBand = ctx.createLinearGradient(0, 48, 0, 68);
    horBand.addColorStop(0, 'rgba(200, 224, 248, 0.0)');
    horBand.addColorStop(0.5, 'rgba(225, 240, 255, 0.62)');
    horBand.addColorStop(1, 'rgba(200, 224, 248, 0.0)');
    ctx.fillStyle = horBand;
    ctx.fillRect(0, 48, 256, 20);
  } else {
    const sunG = ctx.createRadialGradient(64, 46, 2, 64, 46, 42);
    sunG.addColorStop(0, '#ffffff');
    sunG.addColorStop(0.28, pal.sun);
    sunG.addColorStop(0.62, pal.horizon);
    sunG.addColorStop(1, 'rgba(255, 200, 120, 0)');
    ctx.fillStyle = sunG;
    ctx.fillRect(12, 4, 104, 86);

    // Crisp sky-horizon reflection ribbon along automotive body creases & glass panels
    const horBand = ctx.createLinearGradient(0, 48, 0, 68);
    horBand.addColorStop(0, 'rgba(235, 245, 255, 0.0)');
    horBand.addColorStop(0.5, key === 'night' ? 'rgba(185, 220, 255, 0.48)' : 'rgba(255, 248, 232, 0.56)');
    horBand.addColorStop(1, 'rgba(235, 245, 255, 0.0)');
    ctx.fillStyle = horBand;
    ctx.fillRect(0, 48, 256, 20);

    // Secondary sky highlight band so curved glass always catches a bright sky streak
    const skyStreak = ctx.createLinearGradient(0, 16, 0, 34);
    skyStreak.addColorStop(0, 'rgba(215, 238, 255, 0.0)');
    skyStreak.addColorStop(0.5, 'rgba(225, 242, 255, 0.42)');
    skyStreak.addColorStop(1, 'rgba(215, 238, 255, 0.0)');
    ctx.fillStyle = skyStreak;
    ctx.fillRect(0, 16, 256, 18);

    const rimG = ctx.createRadialGradient(196, 42, 2, 196, 42, 44);
    rimG.addColorStop(0, 'rgba(170, 236, 255, 0.85)');
    rimG.addColorStop(1, 'rgba(170, 236, 255, 0)');
    ctx.fillStyle = rimG;
    ctx.fillRect(146, 2, 100, 84);
  }
  return c;
}

export function getSimpleEnvMapForTod(tod = 'golden') {
  const key = ENV_PALETTES[tod] ? tod : 'golden';
  if (_simpleEnvCache.has(key)) return _simpleEnvCache.get(key);
  const eqTex = new THREE.CanvasTexture(buildEnvCanvas(key));
  eqTex.mapping = THREE.EquirectangularReflectionMapping;
  eqTex.colorSpace = THREE.SRGBColorSpace;
  _simpleEnvCache.set(key, eqTex);
  return eqTex;
}

export function getEnvMapForTod(renderer, tod = 'golden') {
  const key = ENV_PALETTES[tod] ? tod : 'golden';
  if (_envCache.has(key)) return _envCache.get(key);

  const eqTex = new THREE.CanvasTexture(buildEnvCanvas(key));
  eqTex.mapping = THREE.EquirectangularReflectionMapping;
  eqTex.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rt = pmrem.fromEquirectangular(eqTex);
  eqTex.dispose();
  pmrem.dispose();

  _envCache.set(key, rt.texture);
  return rt.texture;
}
