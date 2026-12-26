import * as THREE from 'three';
import type { RoomLightingPreset } from '../../store/useMockupStore';

interface SoftboxSpec {
  azDeg: number;   // -180..180 around Y (0 = +Z front, -90 = -X left, +90 = +X right, 180 = -Z back)
  elDeg: number;   // -90..90 elevation
  widthDeg: number;
  heightDeg: number;
  tiltDeg?: number;
  softness: number;
  rgb: [number, number, number];
  intensity: number;
}

interface FlagSpec {
  azDeg: number;
  elDeg: number;
  widthDeg: number;
  heightDeg: number;
  softness: number;
  floor: number;
}

const DEG = Math.PI / 180;

function wrapAngleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function softRectWeight(
  az: number,
  el: number,
  spec: { azDeg: number; elDeg: number; widthDeg: number; heightDeg: number; tiltDeg?: number; softness: number }
): number {
  const daz = wrapAngleDiff(az, spec.azDeg * DEG);
  const del = el - spec.elDeg * DEG;
  const tilt = (spec.tiltDeg ?? 0) * DEG;
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  const rx = (daz * ct - del * st) / Math.max(0.01, (spec.widthDeg * 0.5) * DEG);
  const ry = (daz * st + del * ct) / Math.max(0.01, (spec.heightDeg * 0.5) * DEG);
  // Smooth superellipse profile (round-edged studio softbox)
  const d = Math.pow(Math.pow(Math.abs(rx), 3.4) + Math.pow(Math.abs(ry), 3.4), 1 / 3.4);
  if (d >= 1 + spec.softness) return 0;
  if (d <= 1 - spec.softness * 0.4) return 1;
  const t = Math.max(0, Math.min(1, (d - (1 - spec.softness * 0.4)) / (spec.softness * 1.4)));
  const s = t * t * (3 - 2 * t);
  return 1 - s;
}

function buildHdriDataTexture(preset: RoomLightingPreset): THREE.DataTexture {
  const width = 512;
  const height = 256;
  const data = new Float32Array(width * height * 4);

  let skyRgb: [number, number, number];
  let horizonRgb: [number, number, number];
  let floorRgb: [number, number, number];
  let boxes: SoftboxSpec[];
  let flags: FlagSpec[];

  if (preset === 'daylight') {
    skyRgb = [0.56, 0.60, 0.66];
    horizonRgb = [0.68, 0.70, 0.74];
    floorRgb = [0.36, 0.38, 0.42];
    boxes = [
      // Main overhead daylight diffuser
      { azDeg: 0, elDeg: 70, widthDeg: 110, heightDeg: 38, softness: 0.50, rgb: [1.0, 0.99, 0.97], intensity: 4.2 },
      // Tall cool left rim strip (carves spine ribs, hinge pins & acrylic bevel)
      { azDeg: -78, elDeg: 14, widthDeg: 18, heightDeg: 86, softness: 0.38, rgb: [0.90, 0.95, 1.0], intensity: 6.2 },
      // Front-right oblique acrylic glint strip
      { azDeg: 60, elDeg: 28, widthDeg: 11, heightDeg: 74, tiltDeg: -20, softness: 0.40, rgb: [1.0, 0.99, 0.98], intensity: 4.0 },
      // Elevated rear fill (clean Back inlay)
      { azDeg: 180, elDeg: 56, widthDeg: 115, heightDeg: 34, softness: 0.55, rgb: [0.97, 0.98, 1.0], intensity: 3.6 },
      // Right-rear warm bevel rim
      { azDeg: 118, elDeg: 16, widthDeg: 18, heightDeg: 78, softness: 0.38, rgb: [1.0, 0.95, 0.90], intensity: 4.6 },
    ];
    flags = [
      // Side grazing negative-fill cards (smooth feather, clear of front/3-4 reflections)
      { azDeg: -46, elDeg: 0, widthDeg: 22, heightDeg: 58, softness: 0.45, floor: 0.14 },
      { azDeg: 88, elDeg: 0, widthDeg: 24, heightDeg: 58, softness: 0.45, floor: 0.14 },
    ];
  } else if (preset === 'dark') {
    skyRgb = [0.04, 0.045, 0.06];
    horizonRgb = [0.08, 0.09, 0.11];
    floorRgb = [0.02, 0.022, 0.028];
    boxes = [
      // Overhead sculpted softbox
      { azDeg: 0, elDeg: 70, widthDeg: 110, heightDeg: 38, softness: 0.50, rgb: [1.0, 0.99, 0.97], intensity: 4.6 },
      // Intense cool left knife rim
      { azDeg: -78, elDeg: 14, widthDeg: 18, heightDeg: 86, softness: 0.38, rgb: [0.90, 0.95, 1.0], intensity: 8.2 },
      // Front-right oblique acrylic glint strip
      { azDeg: 60, elDeg: 28, widthDeg: 11, heightDeg: 74, tiltDeg: -20, softness: 0.40, rgb: [1.0, 0.99, 0.98], intensity: 5.0 },
      // Elevated rear fill (clean Back inlay)
      { azDeg: 180, elDeg: 56, widthDeg: 115, heightDeg: 34, softness: 0.55, rgb: [0.97, 0.98, 1.0], intensity: 3.0 },
      // Right-rear warm bevel rim
      { azDeg: 118, elDeg: 16, widthDeg: 18, heightDeg: 78, softness: 0.38, rgb: [1.0, 0.95, 0.90], intensity: 5.8 },
    ];
    flags = [
      { azDeg: -46, elDeg: 0, widthDeg: 22, heightDeg: 58, softness: 0.45, floor: 0.015 },
      { azDeg: 88, elDeg: 0, widthDeg: 24, heightDeg: 58, softness: 0.45, floor: 0.015 },
    ];
  } else {
    // 'studio': balanced neutral photography cyclorama with crisp softboxes + side flags
    skyRgb = [0.16, 0.17, 0.20];
    horizonRgb = [0.22, 0.23, 0.27];
    floorRgb = [0.06, 0.065, 0.075];
    boxes = [
      // 1. Overhead main softbox
      { azDeg: 0, elDeg: 70, widthDeg: 110, heightDeg: 38, softness: 0.50, rgb: [1.0, 0.99, 0.97], intensity: 4.4 },
      // 2. Left cool rim strip (spine ribs / Obi / hinge pins)
      { azDeg: -78, elDeg: 14, widthDeg: 18, heightDeg: 86, softness: 0.38, rgb: [0.90, 0.95, 1.0], intensity: 6.8 },
      // 3. Front-right oblique acrylic glint strip (sweeps across lid when rotating)
      { azDeg: 60, elDeg: 28, widthDeg: 11, heightDeg: 74, tiltDeg: -20, softness: 0.40, rgb: [1.0, 0.99, 0.98], intensity: 3.8 },
      // 4. Rear elevated fill (clean Back inlay)
      { azDeg: 180, elDeg: 56, widthDeg: 115, heightDeg: 34, softness: 0.55, rgb: [0.97, 0.98, 1.0], intensity: 3.6 },
      // 5. Right-rear warm bevel rim
      { azDeg: 118, elDeg: 16, widthDeg: 18, heightDeg: 78, softness: 0.38, rgb: [1.0, 0.95, 0.90], intensity: 4.8 },
    ];
    flags = [
      // Side grazing angles only, smooth feather
      { azDeg: -46, elDeg: 0, widthDeg: 22, heightDeg: 58, softness: 0.45, floor: 0.04 },
      { azDeg: 88, elDeg: 0, widthDeg: 24, heightDeg: 58, softness: 0.45, floor: 0.04 },
    ];
  }

  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    const el = (v - 0.5) * Math.PI; // -pi/2 floor .. +pi/2 zenith
    const tUp = Math.max(0, Math.min(1, el / (Math.PI * 0.5)));
    const tDn = Math.max(0, Math.min(1, -el / (Math.PI * 0.5)));

    let baseR = horizonRgb[0];
    let baseG = horizonRgb[1];
    let baseB = horizonRgb[2];
    if (el >= 0) {
      const k = Math.pow(tUp, 0.72);
      baseR += (skyRgb[0] - horizonRgb[0]) * k;
      baseG += (skyRgb[1] - horizonRgb[1]) * k;
      baseB += (skyRgb[2] - horizonRgb[2]) * k;
    } else {
      const k = Math.pow(tDn, 0.55);
      baseR += (floorRgb[0] - horizonRgb[0]) * k;
      baseG += (floorRgb[1] - horizonRgb[1]) * k;
      baseB += (floorRgb[2] - horizonRgb[2]) * k;
    }

    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      // Match Three.js equirectUv(dir): u = atan(dir.z, dir.x)/(2pi)+0.5 -> compass azimuth (0=+Z, -90=-X, +90=+X)
      const phi = (u - 0.5) * Math.PI * 2;
      const az = Math.atan2(Math.cos(phi), Math.sin(phi));

      let r = baseR;
      let g = baseG;
      let b = baseB;

      // Apply black negative-fill flags first for dramatic contrast gradients
      for (const fl of flags) {
        const w = softRectWeight(az, el, fl);
        if (w > 0) {
          r = r * (1 - w) + fl.floor * w;
          g = g * (1 - w) + fl.floor * w;
          b = b * (1 - w) + fl.floor * w;
        }
      }

      // Layer HDR softboxes
      for (const sb of boxes) {
        const w = softRectWeight(az, el, sb);
        if (w > 0) {
          const boost = w * sb.intensity;
          r += sb.rgb[0] * boost;
          g += sb.rgb[1] * boost;
          b += sb.rgb[2] * boost;
        }
      }

      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 1.0;
    }
  }

  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

const pmremCache = new Map<RoomLightingPreset, THREE.WebGLRenderTarget>();

export function getStudioEnvironmentTexture(
  renderer: THREE.WebGLRenderer,
  preset: RoomLightingPreset
): THREE.Texture {
  const existing = pmremCache.get(preset);
  if (existing) return existing.texture;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const hdri = buildHdriDataTexture(preset);
  const rt = pmrem.fromEquirectangular(hdri);
  hdri.dispose();
  pmrem.dispose();

  pmremCache.set(preset, rt);
  return rt.texture;
}

export function disposeStudioEnvironmentCache() {
  for (const rt of pmremCache.values()) {
    rt.dispose();
  }
  pmremCache.clear();
}
