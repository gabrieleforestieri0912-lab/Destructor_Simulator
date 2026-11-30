import * as THREE from 'three';

function hash2(x, y, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

const wrap = (a, p) => ((a % p) + p) % p;

function vnoise(x, y, period, seed) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const x0 = wrap(xi, period);
  const x1 = wrap(xi + 1, period);
  const y0 = wrap(yi, period);
  const y1 = wrap(yi + 1, period);
  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

function fbm(u, v, seed) {
  let sum = 0;
  let amp = 0.5;
  let total = 0;
  for (const period of [8, 16, 32, 64, 128]) {
    sum += amp * vnoise(u * period, v * period, period, seed + period);
    total += amp;
    amp *= 0.55;
  }
  return sum / total;
}

/**
 * Crea una texture di dettaglio (quasi bianca) e una normal map
 * procedurali e perfettamente tiling. Una sola texture per tutti
 * i materiali: il colore arriva dai vertex color dei voxel.
 */
export function createSurfaceTextures(renderer) {
  const size = 256;
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const h = fbm(u, v, 1337);
      const grain = hash2(x, y, 7717);
      height[y * size + x] = h * 0.78 + grain * 0.22;
    }
  }

  // --- albedo / dettaglio -------------------------------------------------
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cctx = colorCanvas.getContext('2d');
  const cimg = cctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const h = height[y * size + x];
      let g = 0.86 + h * 0.14;
      const speck = hash2(x, y, 991);
      if (speck > 0.992) g *= 0.82;
      if (speck < 0.008) g *= 1.06;
      const c = Math.max(0, Math.min(255, g * 255));
      const i = (y * size + x) * 4;
      cimg.data[i] = c;
      cimg.data[i + 1] = c;
      cimg.data[i + 2] = c;
      cimg.data[i + 3] = 255;
    }
  }
  cctx.putImageData(cimg, 0, 0);

  // --- normal map ---------------------------------------------------------
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const nctx = normalCanvas.getContext('2d');
  const nimg = nctx.createImageData(size, size);
  const strength = 1.15;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hl = height[y * size + wrap(x - 1, size)];
      const hr = height[y * size + wrap(x + 1, size)];
      const hd = height[wrap(y - 1, size) * size + x];
      const hu = height[wrap(y + 1, size) * size + x];
      const dx = (hr - hl) * strength;
      const dy = (hu - hd) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      nimg.data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
      nimg.data[i + 1] = ((-dy / len) * 0.5 + 0.5) * 255;
      nimg.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      nimg.data[i + 3] = 255;
    }
  }
  nctx.putImageData(nimg, 0, 0);

  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;
  map.needsUpdate = true;

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.anisotropy = anisotropy;
  normalMap.needsUpdate = true;

  return { map, normalMap };
}
