import * as THREE from 'three';
import {
  getEffectiveSlotDims,
  type ObiVariant,
  type PaperStock,
  type SlotId,
} from '../../config/slots';
import type { SlotData } from '../../store/useMockupStore';

export interface PaperStockConfig {
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  bumpScale: number;
  specularIntensity: number;
  envMapIntensity: number;
}

export const PAPER_STOCK_PRESETS: Record<PaperStock, PaperStockConfig> = {
  silk: {
    roughness: 0.54,
    clearcoat: 0.04,
    clearcoatRoughness: 0.40,
    bumpScale: 0.0016,
    specularIntensity: 0.28,
    envMapIntensity: 0.55,
  },
  gloss: {
    roughness: 0.20,
    clearcoat: 0.32,
    clearcoatRoughness: 0.10,
    bumpScale: 0.0006,
    specularIntensity: 0.55,
    envMapIntensity: 0.72,
  },
  matte: {
    roughness: 0.92,
    clearcoat: 0.0,
    clearcoatRoughness: 0.65,
    bumpScale: 0.0028,
    specularIntensity: 0.10,
    envMapIntensity: 0.42,
  },
};

export interface ProceduralBaseAssets {
  paperBumpMap: THREE.CanvasTexture;
  paperGrainValues: Float32Array;
  paperGrainSize: number;
  plasticScratchMap: THREE.CanvasTexture;
  plasticMicroNormalMap: THREE.CanvasTexture;
  trayStippleBumpMap: THREE.CanvasTexture;
  discRadialBumpMap: THREE.CanvasTexture;
  discAnisotropyMap: THREE.CanvasTexture;
  discMatrixMap: THREE.CanvasTexture;
  dispose: () => void;
}

let cachedBaseAssets: ProceduralBaseAssets | null = null;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildPlasticNormalMap(size: number, seed: number): THREE.CanvasTexture {
  const height = new Float32Array(size * size);
  const rand = mulberry32(seed);
  // Low-frequency injection-molding flow ripple + micro grain
  for (let y = 0; y < size; y++) {
    const ny = (y / size) * Math.PI * 2;
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * Math.PI * 2;
      const flow =
        Math.sin(nx * 2 + Math.cos(ny * 2) * 0.65) * 0.35 +
        Math.sin(ny * 3 - Math.sin(nx * 3) * 0.5) * 0.25 +
        Math.sin((nx + ny) * 5) * 0.14 +
        (rand() - 0.5) * 0.08;
      height[y * size + x] = flow;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const strength = 0.6;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (height[y * size + xp] - height[y * size + xm]) * strength;
      const dy = (height[yp * size + x] - height[ym * size + x]) * strength;
      const len = Math.hypot(dx, dy, 1.0);
      const idx = (y * size + x) * 4;
      d[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round(((1.0 / len) * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 1.5);
  tex.flipY = false;
  tex.needsUpdate = true;
  return tex;
}

export function getProceduralBaseAssets(maxAnisotropy: number): ProceduralBaseAssets {
  if (cachedBaseAssets) return cachedBaseAssets;

  // 1. High-res coated art-paper micro-grain fiber bump map (1024x1024)
  const pSize = 1024;
  const pCanvas = document.createElement('canvas');
  pCanvas.width = pSize;
  pCanvas.height = pSize;
  const pCtx = pCanvas.getContext('2d')!;
  const pImg = pCtx.createImageData(pSize, pSize);
  const randP = mulberry32(104729);
  const gSize = 256;
  const grainValues = new Float32Array(gSize * gSize);

  for (let y = 0; y < pSize; y++) {
    for (let x = 0; x < pSize; x++) {
      const idx = (y * pSize + x) * 4;
      const n1 = randP();
      const wave =
        Math.sin((x / pSize) * Math.PI * 64 + Math.cos((y / pSize) * Math.PI * 32) * 0.7) * 0.14;
      const v = Math.max(0, Math.min(255, Math.round((0.5 + (n1 - 0.5) * 0.52 + wave * 0.28) * 255)));
      pImg.data[idx] = v;
      pImg.data[idx + 1] = v;
      pImg.data[idx + 2] = v;
      pImg.data[idx + 3] = 255;
      if (x < gSize && y < gSize) {
        grainValues[y * gSize + x] = v / 255;
      }
    }
  }
  pCtx.putImageData(pImg, 0, 0);
  pCtx.globalAlpha = 0.08;
  pCtx.lineWidth = 0.85;
  for (let i = 0; i < 2200; i++) {
    const x = randP() * pSize;
    const y = randP() * pSize;
    const len = 4 + randP() * 18;
    const ang = randP() * Math.PI * 2;
    pCtx.strokeStyle = randP() > 0.5 ? '#ffffff' : '#141414';
    pCtx.beginPath();
    pCtx.moveTo(x, y);
    pCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    pCtx.stroke();
  }
  pCtx.globalAlpha = 1;

  const paperBumpMap = new THREE.CanvasTexture(pCanvas);
  paperBumpMap.wrapS = THREE.RepeatWrapping;
  paperBumpMap.wrapT = THREE.RepeatWrapping;
  paperBumpMap.repeat.set(4, 4);
  paperBumpMap.anisotropy = Math.min(8, maxAnisotropy);
  paperBumpMap.needsUpdate = true;

  // 2. Crystal polystyrene micro-polish & hairline scratch roughnessMap (1024x1024)
  const sSize = 1024;
  const sCanvas = document.createElement('canvas');
  sCanvas.width = sSize;
  sCanvas.height = sSize;
  const sCtx = sCanvas.getContext('2d')!;
  const randS = mulberry32(42911);
  sCtx.fillStyle = 'rgb(200, 200, 200)';
  sCtx.fillRect(0, 0, sSize, sSize);

  const sImg = sCtx.getImageData(0, 0, sSize, sSize);
  for (let i = 0; i < sImg.data.length; i += 4) {
    const delta = Math.round((randS() - 0.5) * 18);
    const val = Math.max(165, Math.min(240, sImg.data[i] + delta));
    sImg.data[i] = val;
    sImg.data[i + 1] = val;
    sImg.data[i + 2] = val;
    sImg.data[i + 3] = 255;
  }
  sCtx.putImageData(sImg, 0, 0);

  // Realistic subtle micro handling hairlines (only visible when catching studio highlights)
  for (let i = 0; i < 64; i++) {
    const x = randS() * sSize;
    const y = randS() * sSize;
    const len = 35 + randS() * 190;
    const ang = (randS() - 0.5) * Math.PI;
    sCtx.strokeStyle = `rgba(255, 255, 255, ${0.12 + randS() * 0.24})`;
    sCtx.lineWidth = 0.65 + randS() * 0.7;
    sCtx.beginPath();
    sCtx.moveTo(x, y);
    sCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    sCtx.stroke();
  }

  const plasticScratchMap = new THREE.CanvasTexture(sCanvas);
  plasticScratchMap.wrapS = THREE.RepeatWrapping;
  plasticScratchMap.wrapT = THREE.RepeatWrapping;
  plasticScratchMap.repeat.set(1.5, 1.5);
  plasticScratchMap.anisotropy = Math.min(8, maxAnisotropy);
  plasticScratchMap.flipY = false;
  plasticScratchMap.needsUpdate = true;

  // 3. Injection-molded flow normal map (512x512)
  const plasticMicroNormalMap = buildPlasticNormalMap(512, 8192);
  plasticMicroNormalMap.anisotropy = Math.min(4, maxAnisotropy);

  // 4. Molded HIPS tray stipple bump map (512x512)
  const tSize = 512;
  const tCanvas = document.createElement('canvas');
  tCanvas.width = tSize;
  tCanvas.height = tSize;
  const tCtx = tCanvas.getContext('2d')!;
  const tImg = tCtx.createImageData(tSize, tSize);
  const randT = mulberry32(99173);
  for (let i = 0; i < tImg.data.length; i += 4) {
    const v = Math.round(108 + randT() * 42);
    tImg.data[i] = v;
    tImg.data[i + 1] = v;
    tImg.data[i + 2] = v;
    tImg.data[i + 3] = 255;
  }
  tCtx.putImageData(tImg, 0, 0);
  const trayStippleBumpMap = new THREE.CanvasTexture(tCanvas);
  trayStippleBumpMap.wrapS = THREE.RepeatWrapping;
  trayStippleBumpMap.wrapT = THREE.RepeatWrapping;
  trayStippleBumpMap.repeat.set(6, 6);
  trayStippleBumpMap.needsUpdate = true;

  // 5. Concentric optical track bump map for CD underside (512x512)
  const dSize = 512;
  const dCanvas = document.createElement('canvas');
  dCanvas.width = dSize;
  dCanvas.height = dSize;
  const dCtx = dCanvas.getContext('2d')!;
  const dImg = dCtx.createImageData(dSize, dSize);
  const half = dSize * 0.5;
  for (let y = 0; y < dSize; y++) {
    for (let x = 0; x < dSize; x++) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const r = Math.hypot(dx, dy);
      const ring =
        Math.sin(r * 280.0) * 0.28 +
        Math.sin(r * 118.0) * 0.16 +
        Math.sin(r * 42.0) * 0.08;
      const v = Math.max(0, Math.min(255, Math.round((0.5 + ring * 0.42) * 255)));
      const idx = (y * dSize + x) * 4;
      dImg.data[idx] = v;
      dImg.data[idx + 1] = v;
      dImg.data[idx + 2] = v;
      dImg.data[idx + 3] = 255;
    }
  }
  dCtx.putImageData(dImg, 0, 0);
  const discRadialBumpMap = new THREE.CanvasTexture(dCanvas);
  discRadialBumpMap.anisotropy = Math.min(8, maxAnisotropy);
  discRadialBumpMap.flipY = false;
  discRadialBumpMap.needsUpdate = true;

  // 6. Native Three.js anisotropy tangent map (512x512) encoding spiral groove direction (RG)
  const aSize = 512;
  const aCanvas = document.createElement('canvas');
  aCanvas.width = aSize;
  aCanvas.height = aSize;
  const aCtx = aCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(aSize, aSize);
  const aHalf = aSize * 0.5;
  for (let y = 0; y < aSize; y++) {
    for (let x = 0; x < aSize; x++) {
      const dx = x - aHalf;
      const dy = y - aHalf;
      const len = Math.max(1e-5, Math.hypot(dx, dy));
      // Tangent vector perpendicular to radius -> concentric brushed CD sheen
      const tx = -dy / len;
      const ty = dx / len;
      const idx = (y * aSize + x) * 4;
      aImg.data[idx] = Math.round((tx * 0.5 + 0.5) * 255);
      aImg.data[idx + 1] = Math.round((ty * 0.5 + 0.5) * 255);
      aImg.data[idx + 2] = 255; // full anisotropy strength
      aImg.data[idx + 3] = 255;
    }
  }
  aCtx.putImageData(aImg, 0, 0);
  const discAnisotropyMap = new THREE.CanvasTexture(aCanvas);
  discAnisotropyMap.flipY = false;
  discAnisotropyMap.needsUpdate = true;

  // 7. Stamper / matrix ring micro-detail bump map for mirror clamping ring (Ø 32..42 mm)
  const mCanvas = document.createElement('canvas');
  mCanvas.width = 512;
  mCanvas.height = 512;
  const mCtx = mCanvas.getContext('2d')!;
  mCtx.fillStyle = '#808080';
  mCtx.fillRect(0, 0, 512, 512);
  mCtx.strokeStyle = '#bcbcbc';
  mCtx.lineWidth = 1.4;
  for (const frac of [0.275, 0.292, 0.308, 0.328, 0.342]) {
    mCtx.beginPath();
    mCtx.arc(256, 256, 256 * frac, 0, Math.PI * 2);
    mCtx.stroke();
  }
  // Tiny subtle barcode-like stamper ticks along inner matrix band
  mCtx.strokeStyle = '#555555';
  mCtx.lineWidth = 1.0;
  for (let i = 0; i < 140; i++) {
    if (i % 3 === 0) continue;
    const a = (i / 140) * Math.PI * 2;
    const r0 = 256 * 0.312;
    const r1 = 256 * 0.324;
    mCtx.beginPath();
    mCtx.moveTo(256 + Math.cos(a) * r0, 256 + Math.sin(a) * r0);
    mCtx.lineTo(256 + Math.cos(a) * r1, 256 + Math.sin(a) * r1);
    mCtx.stroke();
  }
  const discMatrixMap = new THREE.CanvasTexture(mCanvas);
  discMatrixMap.flipY = false;
  discMatrixMap.anisotropy = Math.min(8, maxAnisotropy);
  discMatrixMap.needsUpdate = true;

  cachedBaseAssets = {
    paperBumpMap,
    paperGrainValues: grainValues,
    paperGrainSize: gSize,
    plasticScratchMap,
    plasticMicroNormalMap,
    trayStippleBumpMap,
    discRadialBumpMap,
    discAnisotropyMap,
    discMatrixMap,
    dispose: () => {
      paperBumpMap.dispose();
      plasticScratchMap.dispose();
      plasticMicroNormalMap.dispose();
      trayStippleBumpMap.dispose();
      discRadialBumpMap.dispose();
      discAnisotropyMap.dispose();
      discMatrixMap.dispose();
      cachedBaseAssets = null;
    },
  };
  return cachedBaseAssets;
}

/**
 * Optical crystal polystyrene window pane (front_lid_pane, base_case_pane).
 * Schlick Fresnel alpha ramp keeps head-on artwork razor crisp while grazing angles catch
 * glossy IOR 1.59 reflections & exports with clean native alpha in transparent PNGs.
 */
export function createPolystyrenePaneMaterial(base: ProceduralBaseAssets): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#000000'),
    transparent: true,
    opacity: 1.0,
    roughness: 0.024,
    roughnessMap: base.plasticScratchMap,
    normalMap: base.plasticMicroNormalMap,
    normalScale: new THREE.Vector2(0.012, 0.012),
    metalness: 0.0,
    ior: 1.59,
    reflectivity: 1.0,
    clearcoat: 0.0,
    envMapIntensity: 0.95,
    depthWrite: false,
  });

  mat.customProgramCacheKey = () => 'cd-poly-pane-optical-v4';
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float fresnelNV = clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0);
      float schlick = 0.052 + 0.948 * pow(1.0 - fresnelNV, 5.0);
      vec3 cleanSpec = outgoingLight / (1.0 + outgoingLight * 1.65);
      float specLuma = dot(cleanSpec, vec3(0.2126, 0.7152, 0.0722));
      float paneAlpha = clamp(schlick * 0.52 + specLuma * 0.48, 0.02, 0.38);
      outgoingLight = cleanSpec / max(paneAlpha, 0.04);
      diffuseColor.a = paneAlpha;
      #include <opaque_fragment>
      `
    );
  };
  return mat;
}

/**
 * Injection-molded acrylic beveled frame (front_lid_frame, base_case_frame, cd_disc_hub_clear).
 * Deepens internal edge planes into cool refractive glass & flashes crisp silver bevel highlights.
 */
export function createPolystyreneFrameMaterial(base: ProceduralBaseAssets): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#c6d3e0'),
    transparent: true,
    opacity: 0.3,
    roughness: 0.04,
    roughnessMap: base.plasticScratchMap,
    metalness: 0.06,
    ior: 1.59,
    reflectivity: 1.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    envMapIntensity: 2.3,
    depthWrite: true,
  });

  mat.customProgramCacheKey = () => 'cd-poly-frame-tir-v1';
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float fNV = clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0);
      float edgeRim = pow(1.0 - fNV, 2.3);
      float tir = smoothstep(0.14, 0.72, 1.0 - fNV);
      outgoingLight = mix(outgoingLight, outgoingLight * vec3(0.70, 0.80, 0.91), tir * 0.48);
      outgoingLight += vec3(0.90, 0.95, 1.0) * pow(1.0 - fNV, 4.0) * 0.48;
      diffuseColor.a = clamp(0.20 + edgeRim * 0.64, 0.18, 0.92);
      #include <opaque_fragment>
      `
    );
  };
  return mat;
}

export function createTrayMaterial(
  trayColor: 'clear' | 'black' | 'white',
  base: ProceduralBaseAssets
): THREE.MeshPhysicalMaterial {
  if (trayColor === 'clear') {
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#9fb0c2'),
      transparent: true,
      opacity: 0.16,
      roughness: 0.05,
      roughnessMap: base.plasticScratchMap,
      metalness: 0.04,
      ior: 1.59,
      reflectivity: 1.0,
      clearcoat: 0.95,
      clearcoatRoughness: 0.028,
      envMapIntensity: 1.75,
      depthWrite: false,
    });
    mat.customProgramCacheKey = () => 'cd-clear-tray-tir-v2';
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        float tNV = clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0);
        float tRim = pow(1.0 - tNV, 2.2);
        outgoingLight += vec3(0.86, 0.92, 0.98) * pow(1.0 - tNV, 3.6) * 0.34;
        diffuseColor.a = clamp(0.055 + tRim * 0.52, 0.05, 0.78);
        #include <opaque_fragment>
        `
      );
    };
    return mat;
  }
  if (trayColor === 'black') {
    return new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#131418'),
      roughness: 0.31,
      bumpMap: base.trayStippleBumpMap,
      bumpScale: 0.0008,
      metalness: 0.03,
      clearcoat: 0.28,
      clearcoatRoughness: 0.24,
      envMapIntensity: 1.15,
    });
  }
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#eceae5'),
    roughness: 0.29,
    bumpMap: base.trayStippleBumpMap,
    bumpScale: 0.0007,
    metalness: 0.0,
    clearcoat: 0.25,
    clearcoatRoughness: 0.26,
    envMapIntensity: 0.95,
  });
}

export function createDiscStaticMaterials(base: ProceduralBaseAssets) {
  const hubClear = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#d2dee9'),
    transparent: true,
    opacity: 0.26,
    roughness: 0.05,
    metalness: 0.05,
    ior: 1.58,
    clearcoat: 1.0,
    clearcoatRoughness: 0.025,
    envMapIntensity: 2.2,
    depthWrite: false,
  });
  hubClear.customProgramCacheKey = () => 'cd-disc-hub-fresnel-v1';
  hubClear.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float hNV = clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0);
      float hRim = pow(1.0 - hNV, 2.5);
      outgoingLight += vec3(0.92, 0.96, 1.0) * pow(1.0 - hNV, 3.8) * 0.45;
      diffuseColor.a = clamp(0.14 + hRim * 0.65, 0.14, 0.88);
      #include <opaque_fragment>
      `
    );
  };

  const clampRing = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e8edf2'),
    metalness: 1.0,
    roughness: 0.09,
    anisotropy: 0.88,
    anisotropyMap: base.discAnisotropyMap,
    bumpMap: base.discMatrixMap,
    bumpScale: 0.0011,
    envMapIntensity: 1.85,
  });

  const underside = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#dfe5ee'),
    metalness: 0.98,
    roughness: 0.11,
    anisotropy: 1.0,
    anisotropyMap: base.discAnisotropyMap,
    iridescence: 1.0,
    iridescenceIOR: 1.32,
    iridescenceThicknessRange: [120, 680],
    bumpMap: base.discRadialBumpMap,
    bumpScale: 0.0014,
    envMapIntensity: 1.9,
  });

  // Spectral radial diffraction grating butterfly fan shimmer on CD data underside
  underside.customProgramCacheKey = () => 'cd-underside-diffraction-v1';
  underside.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vDiscLocalPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDiscLocalPos = position.xy;');

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vDiscLocalPos;')
      .replace(
        '#include <opaque_fragment>',
        `
        vec2 dp = normalize(vDiscLocalPos + vec2(1e-5));
        vec3 vDir = normalize(vViewPosition);
        float rDist = length(vDiscLocalPos);
        float radAng = atan(dp.y, dp.x);
        float viewPhase = dot(vDir.xy, dp);
        float grating = radAng * 2.0 + viewPhase * 5.2 + rDist * 8.5;
        vec3 prism = 0.5 + 0.5 * cos(grating + vec3(0.0, 2.094, 4.188));
        float fan = pow(clamp(abs(sin(radAng * 2.0 + viewPhase * 2.6)), 0.0, 1.0), 3.0);
        outgoingLight = mix(outgoingLight, outgoingLight * (0.58 + prism * 1.15) + prism * 0.22, fan * 0.65);
        #include <opaque_fragment>
        `
      );
  };

  return { hubClear, clampRing, underside };
}

function drawFittedArtwork(
  ctx: CanvasRenderingContext2D,
  bmp: ImageBitmap,
  targetW: number,
  targetH: number,
  slotId: SlotId,
  slotData: SlotData,
  obiVariant: ObiVariant
) {
  const dims = getEffectiveSlotDims(slotId, obiVariant);
  let sx = 0;
  let sy = 0;
  let sw = bmp.width;
  let sh = bmp.height;

  if (slotData.trimBleed && dims.bleedMm > 0) {
    const fullW = dims.trimMm[0] + dims.bleedMm * 2;
    const fullH = dims.trimMm[1] + dims.bleedMm * 2;
    sx = bmp.width * (dims.bleedMm / fullW);
    sy = bmp.height * (dims.bleedMm / fullH);
    sw = bmp.width * (dims.trimMm[0] / fullW);
    sh = bmp.height * (dims.trimMm[1] / fullH);
  }

  let dw = targetW;
  let dh = targetH;
  const srcAspect = sw / sh;
  const dstAspect = targetW / targetH;

  if (slotData.fit === 'cover') {
    if (srcAspect > dstAspect) {
      dh = targetH;
      dw = targetH * srcAspect;
    } else {
      dw = targetW;
      dh = targetW / srcAspect;
    }
  } else if (slotData.fit === 'contain') {
    if (srcAspect > dstAspect) {
      dw = targetW;
      dh = targetW / srcAspect;
    } else {
      dh = targetH;
      dw = targetH * srcAspect;
    }
  }

  dw *= slotData.scale;
  dh *= slotData.scale;

  const dx = (targetW - dw) * 0.5 + slotData.offsetX * targetW;
  const dy = (targetH - dh) * 0.5 + slotData.offsetY * targetH;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, sx, sy, sw, sh, dx, dy, dw, dh);
}

/**
 * Whisper-subtle physically motivated ambient occlusion along recessed plastic overhangs & paper folds.
 */
function applyRecessedPaperAO(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  slotId: SlotId
) {
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';

  // Outer perimeter lip shadow (max 9% on outermost 2.2% margin)
  const edge = Math.max(8, Math.round(Math.min(w, h) * 0.024));
  const aoAlpha = slotId === 'obi_strip' ? 0.05 : 0.1;

  const topG = ctx.createLinearGradient(0, 0, 0, edge);
  topG.addColorStop(0, `rgba(8, 10, 14, ${aoAlpha})`);
  topG.addColorStop(1, 'rgba(8, 10, 14, 0)');
  ctx.fillStyle = topG;
  ctx.fillRect(0, 0, w, edge);

  const botG = ctx.createLinearGradient(0, h, 0, h - edge);
  botG.addColorStop(0, `rgba(8, 10, 14, ${aoAlpha})`);
  botG.addColorStop(1, 'rgba(8, 10, 14, 0)');
  ctx.fillStyle = botG;
  ctx.fillRect(0, h - edge, w, edge);

  const leftG = ctx.createLinearGradient(0, 0, edge, 0);
  leftG.addColorStop(0, `rgba(8, 10, 14, ${aoAlpha * 0.85})`);
  leftG.addColorStop(1, 'rgba(8, 10, 14, 0)');
  ctx.fillStyle = leftG;
  ctx.fillRect(0, 0, edge, h);

  const rightG = ctx.createLinearGradient(w, 0, w - edge, 0);
  rightG.addColorStop(0, `rgba(8, 10, 14, ${aoAlpha * 0.85})`);
  rightG.addColorStop(1, 'rgba(8, 10, 14, 0)');
  ctx.fillStyle = rightG;
  ctx.fillRect(w - edge, 0, edge, h);

  // Subtle spine/gutter fold crease shadows
  const creasePositions: number[] =
    slotId === 'booklet_inner'
      ? [0.5]
      : slotId === 'back_inlay' || slotId === 'tray_insert'
        ? [0.04, 0.96]
        : [];
  const creaseW = Math.max(12, Math.round(w * 0.016));
  for (const fx of creasePositions) {
    const cx = w * fx;
    const cg = ctx.createLinearGradient(cx - creaseW, 0, cx + creaseW, 0);
    cg.addColorStop(0, 'rgba(8, 10, 14, 0)');
    cg.addColorStop(0.5, 'rgba(8, 10, 14, 0.085)');
    cg.addColorStop(1, 'rgba(8, 10, 14, 0)');
    ctx.fillStyle = cg;
    ctx.fillRect(cx - creaseW, 0, creaseW * 2, h);
  }

  ctx.restore();
}

export interface DisposableTextureBundle {
  colorMap: THREE.CanvasTexture | null;
  roughnessMap: THREE.CanvasTexture | null;
  metalnessMap: THREE.CanvasTexture | null;
  dispose: () => void;
}

export async function buildPaperTextureBundle(
  slotId: SlotId,
  slotData: SlotData,
  obiVariant: ObiVariant,
  base: ProceduralBaseAssets,
  maxAnisotropy: number
): Promise<DisposableTextureBundle> {
  if (!slotData.blob) {
    return {
      colorMap: null,
      roughnessMap: null,
      metalnessMap: null,
      dispose: () => {},
    };
  }

  const dims = getEffectiveSlotDims(slotId, obiVariant);
  const longEdge = 2048;
  const width =
    dims.aspect >= 1 ? longEdge : Math.max(512, Math.round(longEdge * dims.aspect));
  const height =
    dims.aspect >= 1 ? Math.max(512, Math.round(longEdge / dims.aspect)) : longEdge;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const ctx = colorCanvas.getContext('2d')!;
  ctx.fillStyle = '#f4f3ef';
  ctx.fillRect(0, 0, width, height);

  const bmp = await createImageBitmap(slotData.blob);
  try {
    drawFittedArtwork(ctx, bmp, width, height, slotId, slotData, obiVariant);
  } finally {
    bmp.close();
  }

  applyRecessedPaperAO(ctx, width, height, slotId);

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = maxAnisotropy;
  colorMap.flipY = false;
  colorMap.needsUpdate = true;

  // Auto Ink-Sheen Pass: heavy CMYK ink catches studio highlights smoother than bare paper
  const rSize = 256;
  const rCanvas = document.createElement('canvas');
  rCanvas.width = rSize;
  rCanvas.height = rSize;
  const rCtx = rCanvas.getContext('2d', { willReadFrequently: true })!;
  rCtx.drawImage(colorCanvas, 0, 0, rSize, rSize);
  const img = rCtx.getImageData(0, 0, rSize, rSize);
  const d = img.data;
  const grain = base.paperGrainValues;
  const gSize = base.paperGrainSize;

  for (let y = 0; y < rSize; y++) {
    for (let x = 0; x < rSize; x++) {
      const i = (y * rSize + x) * 4;
      const lum = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
      const g = grain[(y % gSize) * gSize + (x % gSize)];
      const factor = 0.76 + lum * 0.18 + (g - 0.5) * 0.09;
      const byte = Math.max(170, Math.min(255, Math.round(factor * 255)));
      d[i] = byte;
      d[i + 1] = byte;
      d[i + 2] = byte;
      d[i + 3] = 255;
    }
  }
  rCtx.putImageData(img, 0, 0);

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.anisotropy = Math.min(4, maxAnisotropy);
  roughnessMap.flipY = false;
  roughnessMap.needsUpdate = true;

  return {
    colorMap,
    roughnessMap,
    metalnessMap: null,
    dispose: () => {
      colorMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export async function buildDiscTextureBundle(
  slotData: SlotData,
  discInk: 'white' | 'metallic',
  maxAnisotropy: number
): Promise<DisposableTextureBundle> {
  if (!slotData.blob) {
    return {
      colorMap: null,
      roughnessMap: null,
      metalnessMap: null,
      dispose: () => {},
    };
  }

  const size = 2048;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;
  ctx.fillStyle = discInk === 'metallic' ? '#dde3ea' : '#f4f4f1';
  ctx.fillRect(0, 0, size, size);

  const bmp = await createImageBitmap(slotData.blob);
  try {
    drawFittedArtwork(ctx, bmp, size, size, 'cd_disc', slotData, 'off');
  } finally {
    bmp.close();
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = maxAnisotropy;
  colorMap.flipY = false;
  colorMap.needsUpdate = true;

  if (discInk === 'white') {
    return {
      colorMap,
      roughnessMap: null,
      metalnessMap: null,
      dispose: () => {
        colorMap.dispose();
      },
    };
  }

  // Metallic-Through Mode: bright artwork pixels reveal underlying anisotropic silver disc
  const mSize = 512;
  const mCanvas = document.createElement('canvas');
  mCanvas.width = mSize;
  mCanvas.height = mSize;
  const mCtx = mCanvas.getContext('2d', { willReadFrequently: true })!;
  mCtx.drawImage(colorCanvas, 0, 0, mSize, mSize);
  const srcImg = mCtx.getImageData(0, 0, mSize, mSize);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = mSize;
  rCanvas.height = mSize;
  const rCtx = rCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(mSize, mSize);

  const sd = srcImg.data;
  const rd = rImg.data;
  for (let i = 0; i < sd.length; i += 4) {
    const lum = (0.2126 * sd[i] + 0.7152 * sd[i + 1] + 0.0722 * sd[i + 2]) / 255;
    const metalVal = Math.max(0, Math.min(255, Math.round((0.14 + Math.pow(lum, 1.1) * 0.82) * 255)));
    const roughVal = Math.max(0, Math.min(255, Math.round((0.36 - lum * 0.22) * 255)));
    sd[i] = metalVal;
    sd[i + 1] = metalVal;
    sd[i + 2] = metalVal;
    sd[i + 3] = 255;
    rd[i] = roughVal;
    rd[i + 1] = roughVal;
    rd[i + 2] = roughVal;
    rd[i + 3] = 255;
  }
  mCtx.putImageData(srcImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const metalnessMap = new THREE.CanvasTexture(mCanvas);
  metalnessMap.anisotropy = Math.min(4, maxAnisotropy);
  metalnessMap.flipY = false;
  metalnessMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.anisotropy = Math.min(4, maxAnisotropy);
  roughnessMap.flipY = false;
  roughnessMap.needsUpdate = true;

  return {
    colorMap,
    roughnessMap,
    metalnessMap,
    dispose: () => {
      colorMap.dispose();
      roughnessMap.dispose();
      metalnessMap.dispose();
    },
  };
}
