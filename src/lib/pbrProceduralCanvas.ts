import * as THREE from 'three';
import type {
  PbrMaterialAsset,
  PbrTuningState,
  ProceduralArchetype,
} from './pbrMaterialLibrary';
import { clampByte, hexToRgb, lerp } from './pbrNoiseMath';
import {
  computePeriodicAoRgba,
  computePeriodicNormalGlRgba,
  extractGrayscaleHeightFromRgba,
} from './pbrMapSynthesis';
import {
  PHASE1_OVERHAULED_ARCHETYPES,
  createPhase1Context,
  evaluatePhase1Pixel,
} from './pbrProceduralPhase1';
import {
  PHASE2_OVERHAULED_ARCHETYPES,
  createPhase2Context,
  evaluatePhase2Pixel,
} from './pbrProceduralPhase2';

export interface ProceduralPbrCanvasSet {
  albedoCanvas: HTMLCanvasElement;
  bumpCanvas: HTMLCanvasElement;
  roughnessCanvas: HTMLCanvasElement;
  swatchDataUrl: string;
}

export interface ProceduralPbrExportSet {
  diffuseCanvas: HTMLCanvasElement;
  normalGlCanvas: HTMLCanvasElement;
  roughnessCanvas: HTMLCanvasElement;
  heightCanvas: HTMLCanvasElement;
  aoCanvas: HTMLCanvasElement;
}

export interface ProceduralChannelPreviewSet {
  diffuseUrl: string;
  normalGlUrl: string;
  roughnessUrl: string;
  heightUrl: string;
  aoUrl: string;
}

const swatchCache = new Map<string, string>();
const modalPreviewCache = new Map<string, string>();
const channelPreviewCache = new Map<string, ProceduralChannelPreviewSet>();

function rgbaToCanvas(rgba: Uint8ClampedArray, size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  img.data.set(rgba);
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Synthesizes 100% torus-seamless procedural Albedo + Bump + Roughness canvases.
 * All 52 Turkish architectural procedural archetypes (86 materials) are evaluated
 * through the unified Phase 1 (Stone/Marble/Travertine/Ceramic/Porcelain/Mosaic)
 * and Phase 2 (Laminate/Parquet/Wood Slats/Cabinetry/Boiserie/Fabrics/Metals/Glass/Water)
 * mathematically seamless engines.
 */
export function buildProceduralPbrCanvases(
  material: PbrMaterialAsset,
  size = 256,
  options?: { skipSwatch?: boolean; jpegQuality?: number },
): ProceduralPbrCanvasSet {
  const arch: ProceduralArchetype = material.proceduralArchetype ?? 'brushed_brass';
  const albedoCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const roughnessCanvas = document.createElement('canvas');
  albedoCanvas.width = bumpCanvas.width = roughnessCanvas.width = size;
  albedoCanvas.height = bumpCanvas.height = roughnessCanvas.height = size;

  const aCtx = albedoCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;
  const rCtx = roughnessCanvas.getContext('2d')!;

  const aImg = aCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  const c1 = hexToRgb(material.baseHex);
  const baseRough = material.roughness;

  const phase1Ctx = PHASE1_OVERHAULED_ARCHETYPES.has(arch)
    ? createPhase1Context(material)
    : null;
  const phase2Ctx =
    !phase1Ctx && PHASE2_OVERHAULED_ARCHETYPES.has(arch)
      ? createPhase2Context(material)
      : null;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;

      const sample = phase1Ctx
        ? evaluatePhase1Pixel(u, v, phase1Ctx)
        : phase2Ctx
          ? evaluatePhase2Pixel(u, v, phase2Ctx)
          : null;

      const r = sample ? sample.r : c1[0];
      const g = sample ? sample.g : c1[1];
      const b = sample ? sample.b : c1[2];
      const bump = sample ? sample.bump : 0.5;
      const rough = sample ? sample.rough : baseRough;

      aImg.data[idx] = clampByte(r);
      aImg.data[idx + 1] = clampByte(g);
      aImg.data[idx + 2] = clampByte(b);
      aImg.data[idx + 3] = 255;

      const bVal = clampByte(bump * 255);
      bImg.data[idx] = bVal;
      bImg.data[idx + 1] = bVal;
      bImg.data[idx + 2] = bVal;
      bImg.data[idx + 3] = 255;

      const rVal = clampByte(rough * 255);
      rImg.data[idx] = rVal;
      rImg.data[idx + 1] = rVal;
      rImg.data[idx + 2] = rVal;
      rImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  if (options?.skipSwatch) {
    return {
      albedoCanvas,
      bumpCanvas,
      roughnessCanvas,
      swatchDataUrl: '',
    };
  }

  // Build a 100% SEAMLESS micro-relief architectural preview swatch (ZERO circular radial vignette!).
  // Uses periodic wrap-around height gradient (top-left raking studio key light) so bevels, grout,
  // 4V laminate grooves, travertine pores, and 3D flutes read crisply while staying 100% tileable.
  const swatchCanvas = document.createElement('canvas');
  swatchCanvas.width = size;
  swatchCanvas.height = size;
  const sCtx = swatchCanvas.getContext('2d')!;
  const sImg = sCtx.createImageData(size, size);
  const aData = aImg.data;
  const bData = bImg.data;
  const rData = rImg.data;
  const reliefGain = Math.min(0.42, Math.max(0.14, material.normalStrength * 0.32));
  const specBoost = material.metalness > 0.5 ? 16 : (material.clearcoat ?? 0) > 0.35 ? 11 : 5;

  for (let y = 0; y < size; y++) {
    const ym = y === 0 ? size - 1 : y - 1;
    const yp = y === size - 1 ? 0 : y + 1;
    const rowOff = y * size;
    const rowM = ym * size;
    const rowP = yp * size;
    for (let x = 0; x < size; x++) {
      const xm = x === 0 ? size - 1 : x - 1;
      const xp = x === size - 1 ? 0 : x + 1;
      const hL = bData[(rowOff + xm) * 4] / 255;
      const hR = bData[(rowOff + xp) * 4] / 255;
      const hT = bData[(rowM + x) * 4] / 255;
      const hB = bData[(rowP + x) * 4] / 255;

      // Directional raking light from upper-left (-X, -Y)
      const slope = (hR - hL) * -0.58 + (hB - hT) * -0.62;
      const diffuseMod = Math.max(0.76, Math.min(1.22, 1.0 + slope * reliefGain * 2.4));

      const idx = (rowOff + x) * 4;
      const gloss = 1 - rData[idx] / 255;
      const specAdd = slope > 0 ? Math.min(28, slope * gloss * specBoost * 2.2) : 0;

      sImg.data[idx] = clampByte(aData[idx] * diffuseMod + specAdd);
      sImg.data[idx + 1] = clampByte(aData[idx + 1] * diffuseMod + specAdd);
      sImg.data[idx + 2] = clampByte(aData[idx + 2] * diffuseMod + specAdd);
      sImg.data[idx + 3] = 255;
    }
  }
  sCtx.putImageData(sImg, 0, 0);

  return {
    albedoCanvas,
    bumpCanvas,
    roughnessCanvas,
    swatchDataUrl: swatchCanvas.toDataURL('image/jpeg', options?.jpegQuality ?? 0.92),
  };
}

export function getProceduralSwatchDataUrl(material: PbrMaterialAsset): string {
  const cached = swatchCache.get(material.id);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';
  const { swatchDataUrl } = buildProceduralPbrCanvases(material, 224, { jpegQuality: 0.92 });
  swatchCache.set(material.id, swatchDataUrl);
  return swatchDataUrl;
}

/**
 * Higher-resolution (384×384) 100% seamless preview computed on demand for the
 * MaterialBlenderExportModal 2×2 Dikişsiz and Tekil Karo views.
 */
export function getProceduralModalPreviewDataUrl(material: PbrMaterialAsset): string {
  const cached = modalPreviewCache.get(material.id);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';
  const { swatchDataUrl } = buildProceduralPbrCanvases(material, 384, { jpegQuality: 0.95 });
  modalPreviewCache.set(material.id, swatchDataUrl);
  return swatchDataUrl;
}

/**
 * Computes and caches 5 real PBR channel inspection previews (256×256) on demand
 * for the modal "PBR Kanallar" studio inspector: Diffuse, OpenGL NormalGL, Roughness,
 * Height/Displacement, and Ambient Occlusion (AO).
 */
export function getProceduralChannelPreviewUrls(
  material: PbrMaterialAsset,
): ProceduralChannelPreviewSet {
  const cached = channelPreviewCache.get(material.id);
  if (cached) return cached;
  if (typeof document === 'undefined') {
    return { diffuseUrl: '', normalGlUrl: '', roughnessUrl: '', heightUrl: '', aoUrl: '' };
  }

  const size = 256;
  const { albedoCanvas, bumpCanvas, roughnessCanvas } = buildProceduralPbrCanvases(material, size, {
    skipSwatch: true,
  });
  const bData = bumpCanvas.getContext('2d')!.getImageData(0, 0, size, size).data;
  const heightGray = extractGrayscaleHeightFromRgba(bData, size);

  const normalStrength = Math.max(0.9, material.normalStrength * 3.6);
  const normalRgba = computePeriodicNormalGlRgba(heightGray, size, normalStrength);
  const aoRgba = computePeriodicAoRgba(heightGray, size, Math.max(0.85, material.normalStrength * 1.25));

  const normalCanvas = rgbaToCanvas(normalRgba, size);
  const aoCanvas = rgbaToCanvas(aoRgba, size);

  const result: ProceduralChannelPreviewSet = {
    diffuseUrl: albedoCanvas.toDataURL('image/jpeg', 0.92),
    normalGlUrl: normalCanvas.toDataURL('image/jpeg', 0.92),
    roughnessUrl: roughnessCanvas.toDataURL('image/jpeg', 0.92),
    heightUrl: bumpCanvas.toDataURL('image/jpeg', 0.92),
    aoUrl: aoCanvas.toDataURL('image/jpeg', 0.92),
  };
  channelPreviewCache.set(material.id, result);
  return result;
}

/**
 * Generates 512×512 seamless Three.js PBR textures for live 3D inspection:
 * - map (Albedo / Diffuse, sRGB)
 * - normalMap (True periodic Sobel 3×3 Tangent-Space OpenGL NormalGL, Non-Color)
 * - roughnessMap (Micro-roughness variation, Non-Color)
 * - aoMap (Multi-radius cavity Ambient Occlusion bound to UV channel 0, Non-Color)
 */
export function createProceduralThreeTextures(
  material: PbrMaterialAsset,
  maxAnisotropy: number,
  uvRepeat = 2,
): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
} {
  const size = 512;
  const { albedoCanvas, bumpCanvas, roughnessCanvas } = buildProceduralPbrCanvases(material, size, {
    skipSwatch: true,
  });

  const bData = bumpCanvas.getContext('2d')!.getImageData(0, 0, size, size).data;
  const heightGray = extractGrayscaleHeightFromRgba(bData, size);
  const normalStrength = Math.max(0.75, material.normalStrength * 3.8);
  const normalCanvas = rgbaToCanvas(
    computePeriodicNormalGlRgba(heightGray, size, normalStrength),
    size,
  );
  const aoCanvas = rgbaToCanvas(
    computePeriodicAoRgba(heightGray, size, Math.max(0.8, material.normalStrength * 1.15)),
    size,
  );

  const configure = (canvas: HTMLCanvasElement, isColor: boolean, forceUv0 = false) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(uvRepeat, uvRepeat);
    tex.anisotropy = Math.min(8, maxAnisotropy);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (forceUv0) {
      tex.channel = 0;
    }
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: configure(albedoCanvas, true),
    normalMap: configure(normalCanvas, false),
    roughnessMap: configure(roughnessCanvas, false),
    aoMap: configure(aoCanvas, false, true),
  };
}

/**
 * Generates high-resolution seamless 5-channel PBR export maps (1K = 1024px or 2K = 2048px):
 * - Diffuse (Albedo PNG, with live Architectural Tint applied)
 * - NormalGL (True Tangent-Space OpenGL Sobel 3x3 Normal Map with periodic seamless wrap)
 * - Roughness (Calibrated with live roughnessMultiplier)
 * - Height / Displacement (Seamless 8-bit heightfield)
 * - Ambient Occlusion (AO — multi-radius periodic cavity occlusion)
 */
export function buildProceduralExportMaps(
  material: PbrMaterialAsset,
  size: 1024 | 2048,
  tuning: PbrTuningState,
): ProceduralPbrExportSet {
  const { albedoCanvas, bumpCanvas, roughnessCanvas } = buildProceduralPbrCanvases(material, size, {
    skipSwatch: true,
  });

  // 1. Apply live architectural tint to Diffuse if active
  const diffuseCanvas = document.createElement('canvas');
  diffuseCanvas.width = size;
  diffuseCanvas.height = size;
  const dCtx = diffuseCanvas.getContext('2d')!;
  dCtx.drawImage(albedoCanvas, 0, 0);
  if (tuning.tintStrength > 0.001 && tuning.tintHex.toUpperCase() !== '#FFFFFF') {
    const [tr, tg, tb] = hexToRgb(tuning.tintHex);
    const img = dCtx.getImageData(0, 0, size, size);
    const s = Math.min(0.75, Math.max(0, tuning.tintStrength));
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = clampByte(lerp(img.data[i], (img.data[i] * tr) / 255, s));
      img.data[i + 1] = clampByte(lerp(img.data[i + 1], (img.data[i + 1] * tg) / 255, s));
      img.data[i + 2] = clampByte(lerp(img.data[i + 2], (img.data[i + 2] * tb) / 255, s));
    }
    dCtx.putImageData(img, 0, 0);
  }

  // 2. Apply live roughness multiplier to Roughness canvas
  const calRoughCanvas = document.createElement('canvas');
  calRoughCanvas.width = size;
  calRoughCanvas.height = size;
  const rCtx = calRoughCanvas.getContext('2d')!;
  rCtx.drawImage(roughnessCanvas, 0, 0);
  if (Math.abs(tuning.roughnessMultiplier - 1.0) > 0.005) {
    const rImg = rCtx.getImageData(0, 0, size, size);
    for (let i = 0; i < rImg.data.length; i += 4) {
      const val = clampByte(rImg.data[i] * tuning.roughnessMultiplier);
      rImg.data[i] = val;
      rImg.data[i + 1] = val;
      rImg.data[i + 2] = val;
    }
    rCtx.putImageData(rImg, 0, 0);
  }

  // 3. Compute seamless Tangent-Space OpenGL Normal Map (NormalGL) & Ambient Occlusion (AO)
  const bCtx = bumpCanvas.getContext('2d')!;
  const bData = bCtx.getImageData(0, 0, size, size).data;
  const heightGray = extractGrayscaleHeightFromRgba(bData, size);

  const resScale = size === 2048 ? 1.25 : 1.0;
  const strength = Math.max(0.2, material.normalStrength * tuning.normalStrength * 4.5 * resScale);
  const normalGlCanvas = rgbaToCanvas(
    computePeriodicNormalGlRgba(heightGray, size, strength),
    size,
  );
  const aoCanvas = rgbaToCanvas(
    computePeriodicAoRgba(heightGray, size, Math.max(0.85, material.normalStrength * 1.2)),
    size,
  );

  return {
    diffuseCanvas,
    normalGlCanvas,
    roughnessCanvas: calRoughCanvas,
    heightCanvas: bumpCanvas,
    aoCanvas,
  };
}

export async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('PNG kodlama başarısız oldu.'));
    }, 'image/png');
  });
  return new Uint8Array(await blob.arrayBuffer());
}

export function buildProceduralMaterialReadme(
  material: PbrMaterialAsset,
  resolutionLabel: string,
  tuning: PbrTuningState,
): string {
  const tileW = Math.round(material.tileSizeCm.width / tuning.uvScale);
  const tileH = Math.round(material.tileSizeCm.height / tuning.uvScale);
  return [
    '========================================================================',
    'MimarKatalog — Dikişsiz (Seamless) 5-Kanal PBR & Blender 4.x Paketi',
    '========================================================================',
    `Malzeme      : ${material.name}`,
    `Kategori     : ${material.category}`,
    material.brandOrQuarry ? `Marka / Ocak : ${material.brandOrQuarry}` : null,
    material.seriesName ? `Seri         : ${material.seriesName}` : null,
    material.commercialFormat ? `Ticari Ebat  : ${material.commercialFormat}` : null,
    material.surfaceFinish ? `Yüzey Bitişi : ${material.surfaceFinish}` : null,
    `Çözünürlük   : ${resolutionLabel} (Dikişsiz / Seamless PNG)`,
    `Fiziksel UV  : ${tileW} × ${tileH} cm (1:1 Metrik Ölçek)`,
    `IOR / Metal  : IOR ${material.ior.toFixed(2)} · Metallic ${material.metalness.toFixed(2)}`,
    `Roughness    : ${Math.min(1, material.roughness * tuning.roughnessMultiplier).toFixed(2)}`,
    '',
    'PAKET İÇERİĞİ (5 PBR KANAL + BLENDER 4.x SCRIPT):',
    `  1. ${material.slug}_diff_${resolutionLabel}.png   -> Base Color / Albedo (sRGB)`,
    `  2. ${material.slug}_nor_gl_${resolutionLabel}.png -> Normal Map OpenGL (Non-Color)`,
    `  3. ${material.slug}_rough_${resolutionLabel}.png  -> Roughness Haritası (Non-Color)`,
    `  4. ${material.slug}_disp_${resolutionLabel}.png   -> Height / Displacement Haritası (Non-Color)`,
    `  5. ${material.slug}_ao_${resolutionLabel}.png     -> Ambient Occlusion / Kavite Gölgesi (Non-Color)`,
    `  6. mimarkatalog_${material.slug}_blender4.py -> Hazır Blender 4.x Cycles/EEVEE Scripti`,
    '',
    'KULLANIM NOTU (Blender / V-Ray / D5 Render / SketchUp / Corona / Lumion):',
    '  - Tüm 5 harita 100% dikişsiz (torus-periodic tileable) olarak üretilmiştir.',
    '  - Blender .py dosyasını PNG haritalarla aynı klasörde çalıştırırsanız 5 kanal (AO Multiply dahil) otomatik bağlanır.',
    '  - Normal haritası OpenGL (+Y yukarı) formatındadır (Blender & D5 ile doğrudan uyumludur).',
    '  - 3ds Max / DirectX motorlarında Normal haritasının yeşil (G) kanalını ters çevirmeniz yeterlidir.',
    `  - Blender İpucu: ${material.blenderTip}`,
    '',
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
}
