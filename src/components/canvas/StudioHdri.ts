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
    skyRgb = [0.78, 0.82, 0.88];
    horizonRgb = [0.95, 0.96, 0.98];
    floorRgb = [0.58, 0.60, 0.64];
    boxes = [
      // Main overhead daylight diffuser
      { azDeg: 8, elDeg: 66, widthDeg: 118, heightDeg: 44, softness: 0.45, rgb: [1.0, 0.99, 0.96], intensity: 6.2 },
      // Tall cool left rim strip (carves spine ribs, hinge pins & acrylic bevel)
      { azDeg: -72, elDeg: 14, widthDeg: 22, heightDeg: 95, softness: 0.35, rgb: [0.90, 0.95, 1.0], intensity: 9.8 },
      // Diagonal hero window strip sweeping across clear lid
      { azDeg: 42, elDeg: 24, widthDeg: 16, heightDeg: 84, tiltDeg: -16, softness: 0.32, rgb: [1.0, 0.99, 0.98], intensity: 7.4 },
      // Elevated rear fill (keeps white back cover crisp, zero flat horizon glare)
      { azDeg: 170, elDeg: 48, widthDeg: 120, heightDeg: 42, softness: 0.55, rgb: [0.96, 0.98, 1.0], intensity: 4.5 },
      // Right rear accent rim
      { azDeg: 128, elDeg: 16, widthDeg: 20, heightDeg: 82, softness: 0.35, rgb: [1.0, 0.95, 0.90], intensity: 6.5 },
    ];
    flags = [
      // Negative fill cards next to strips so metallic CDs & acrylic bevels retain crisp dark contrast
      { azDeg: -42, elDeg: 10, widthDeg: 26, heightDeg: 72, softness: 0.3, floor: 0.08 },
      { azDeg: 74, elDeg: 8, widthDeg: 24, heightDeg: 68, softness: 0.3, floor: 0.09 },
    ];
  } else if (preset === 'dark') {
    skyRgb = [0.05, 0.06, 0.08];
    horizonRgb = [0.10, 0.11, 0.14];
    floorRgb = [0.025, 0.027, 0.032];
    boxes = [
      // Overhead sculpted softbox
      { azDeg: -6, elDeg: 68, widthDeg: 82, heightDeg: 32, softness: 0.4, rgb: [1.0, 0.97, 0.94], intensity: 6.5 },
      // Intense cool left knife rim
      { azDeg: -68, elDeg: 12, widthDeg: 14, heightDeg: 98, softness: 0.28, rgb: [0.84, 0.92, 1.0], intensity: 12.5 },
      // Right diagonal acrylic glint strip
      { azDeg: 44, elDeg: 22, widthDeg: 12, heightDeg: 84, tiltDeg: -18, softness: 0.28, rgb: [1.0, 0.96, 0.92], intensity: 9.2 },
      // Rear subtle elevated fill so Back inlay remains legible
      { azDeg: 174, elDeg: 46, widthDeg: 96, heightDeg: 36, softness: 0.5, rgb: [0.88, 0.92, 1.0], intensity: 3.8 },
      // Right-rear warm rim
      { azDeg: 132, elDeg: 14, widthDeg: 14, heightDeg: 78, softness: 0.3, rgb: [1.0, 0.91, 0.82], intensity: 7.8 },
    ];
    flags = [
      { azDeg: -18, elDeg: 6, widthDeg: 36, heightDeg: 58, softness: 0.25, floor: 0.01 },
      { azDeg: 82, elDeg: 8, widthDeg: 32, heightDeg: 62, softness: 0.25, floor: 0.01 },
    ];
  } else {
    // 'studio': balanced neutral photography cyclorama with crisp high-contrast softboxes + black flags
    skyRgb = [0.22, 0.24, 0.28];
    horizonRgb = [0.34, 0.36, 0.41];
    floorRgb = [0.10, 0.11, 0.13];
    boxes = [
      // 1. Overhead main feathered softbox (warm-neutral 5200K)
      { azDeg: 4, elDeg: 66, widthDeg: 108, heightDeg: 40, softness: 0.45, rgb: [1.0, 0.98, 0.95], intensity: 7.0 },
      // 2. Tall left cool rim strip (6500K) carving spine ribs, hinge pins & obi fold
      { azDeg: -68, elDeg: 14, widthDeg: 18, heightDeg: 96, softness: 0.32, rgb: [0.88, 0.94, 1.0], intensity: 11.2 },
      // 3. Right-front diagonal hero reflection strip sweeping across clear front lid
      { azDeg: 40, elDeg: 24, widthDeg: 13, heightDeg: 86, tiltDeg: -16, softness: 0.3, rgb: [1.0, 0.99, 0.98], intensity: 6.2 },
      // 4. Elevated rear bounce softbox (off-axis so Back inlays read crisp with deep blacks)
      { azDeg: 168, elDeg: 52, widthDeg: 112, heightDeg: 34, softness: 0.55, rgb: [0.96, 0.98, 1.0], intensity: 4.4 },
      // 5. Right-rear warm bevel accent strip
      { azDeg: 126, elDeg: 15, widthDeg: 18, heightDeg: 82, softness: 0.32, rgb: [1.0, 0.94, 0.88], intensity: 7.4 },
    ];
    flags = [
      // Deep black negative-fill cards right beside key strips for snappy metallic CD & acrylic contrast
      { azDeg: -38, elDeg: 8, widthDeg: 28, heightDeg: 68, softness: 0.28, floor: 0.015 },
      { azDeg: 76, elDeg: 6, widthDeg: 26, heightDeg: 64, softness: 0.28, floor: 0.018 },
      { azDeg: -135, elDeg: 10, widthDeg: 30, heightDeg: 60, softness: 0.32, floor: 0.02 },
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
      const az = (u - 0.5) * Math.PI * 2;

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
