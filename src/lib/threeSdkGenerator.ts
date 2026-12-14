import type { ArchitecturalAsset, SceneSelectionItem } from './catalogTypes';
import { computeSceneLayout } from './catalogLogic';
import {
  resolvePolyHavenMapUrls,
  type PbrMaterialAsset,
  type PbrResolution,
} from './pbrMaterialLibrary';
import {
  resolvePolyHavenHdriUrls,
  type HdriEnvironmentAsset,
  type HdriResolution,
} from './hdriLightingLibrary';
import { buildAssetThreeJsMetadata } from './threeMetadata';

// ============================================================================
// 1. KELVIN -> HEX COLOR HELPER (for accurate Three.js DirectionalLight sun tint)
// ============================================================================

export function kelvinToHex(kelvin: number): string {
  const temp = Math.max(1800, Math.min(12000, kelvin)) / 100;
  let r: number;
  let g: number;
  let b: number;

  if (temp <= 66) {
    r = 255;
    g = Math.max(0, Math.min(255, 99.4708025861 * Math.log(temp) - 161.1195681661));
    b =
      temp <= 19
        ? 0
        : Math.max(0, Math.min(255, 138.5177312231 * Math.log(temp - 10) - 305.0447927307));
  } else {
    r = Math.max(0, Math.min(255, 329.698727446 * Math.pow(temp - 60, -0.1332047592)));
    g = Math.max(0, Math.min(255, 288.1221695283 * Math.pow(temp - 60, -0.0755148492)));
    b = 255;
  }

  const toHex = (n: number) => Math.round(n).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

// ============================================================================
// 2. THREE.JS PBR MATERIAL DESCRIPTOR (ALL 206 MATERIALS)
// ============================================================================

export interface ThreeMaterialDescriptor {
  id: string;
  slug: string;
  name: string;
  category: string;
  sourceKind: PbrMaterialAsset['sourceKind'];
  license: string;
  tileSizeMeters: { width: number; height: number };
  threeParams: {
    color: string;
    secondaryHex: string;
    accentHex: string;
    roughness: number;
    metalness: number;
    ior: number;
    clearcoat: number;
    clearcoatRoughness: number;
    sheen: number;
    sheenRoughness: number;
    transmission: number;
    normalScale: number;
    bumpScale: number;
  };
  maps: {
    colorSpaceAlbedo: 'srgb';
    colorSpaceData: 'linear';
    diffuseUrl: string | null;
    normalGlUrl: string | null;
    roughnessUrl: string | null;
    displacementUrl: string | null;
    thumbnailUrl: string | null;
  };
  proceduralCanvasRecipe: {
    patternFamily:
      | 'marble'
      | 'travertine'
      | 'wood_plank'
      | 'herringbone'
      | 'fluted'
      | 'tile_grid'
      | 'terrazzo'
      | 'fabric'
      | 'brushed_metal'
      | 'glass'
      | 'plaster';
    archetype: string;
    baseHex: string;
    secondaryHex: string;
    accentHex: string;
  } | null;
  sdkImportUrl: string;
  oneLineSdkCall: string;
  threeSnippet: string;
}

export function classifyProceduralPatternFamily(
  mat: PbrMaterialAsset,
): NonNullable<ThreeMaterialDescriptor['proceduralCanvasRecipe']>['patternFamily'] {
  const arch = (mat.proceduralArchetype ?? '').toLowerCase();
  if (arch.includes('herringbone') || arch.includes('chevron')) return 'herringbone';
  if (arch.includes('plank') || arch.includes('wood') || arch.includes('walnut') || arch.includes('wpc')) {
    return arch.includes('slat') || arch.includes('fluted') ? 'fluted' : 'wood_plank';
  }
  if (arch.includes('fluted') || arch.includes('kitkat') || arch.includes('slat') || arch.includes('fugali')) {
    return 'fluted';
  }
  if (arch.includes('travertine') || arch.includes('marmara_stripe')) return 'travertine';
  if (arch.includes('marble') || arch.includes('onyx') || arch.includes('calacatta') || arch.includes('quartz')) {
    return 'marble';
  }
  if (arch.includes('terrazzo') || arch.includes('granite') || arch.includes('pebble')) return 'terrazzo';
  if (
    arch.includes('tile') ||
    arch.includes('ceramic') ||
    arch.includes('zellige') ||
    arch.includes('cini') ||
    arch.includes('karo') ||
    arch.includes('mosaic') ||
    arch.includes('breeze_block')
  ) {
    return 'tile_grid';
  }
  if (arch.includes('boucle') || arch.includes('velvet') || arch.includes('fabric')) return 'fabric';
  if (
    arch.includes('brass') ||
    arch.includes('bronze') ||
    arch.includes('inox') ||
    arch.includes('gunmetal') ||
    arch.includes('corten') ||
    arch.includes('powder_coat') ||
    mat.metalness >= 0.55
  ) {
    return 'brushed_metal';
  }
  if (arch.includes('glass') || arch.includes('mirror') || arch.includes('water') || (mat.transmission ?? 0) > 0.25) {
    return 'glass';
  }
  return 'plaster';
}

export function buildThreeMaterialDescriptor(
  material: PbrMaterialAsset,
  baseUrl: string,
  resolution: PbrResolution = '2k',
): ThreeMaterialDescriptor {
  const cleanBase = baseUrl.replace(/\/$/, '');
  const resolvedMaps =
    material.sourceKind === 'polyhaven-cc0' && material.polyHaven
      ? resolvePolyHavenMapUrls(material.polyHaven, resolution)
      : null;

  const tileW = Number((material.tileSizeCm.width / 100).toFixed(4));
  const tileH = Number((material.tileSizeCm.height / 100).toFixed(4));

  const proceduralCanvasRecipe =
    material.sourceKind === 'procedural-cycles'
      ? {
          patternFamily: classifyProceduralPatternFamily(material),
          archetype: material.proceduralArchetype ?? 'plaster',
          baseHex: material.baseHex,
          secondaryHex: material.secondaryHex,
          accentHex: material.accentHex ?? material.secondaryHex,
        }
      : null;

  const oneLineSdkCall = `const mat = await mk.loadMaterial('${material.id}', { repeat: [2, 2] });`;
  const threeSnippet = [
    `// MimarKatalog Three.js PBR Malzeme — ${material.name}`,
    `import * as THREE from 'three';`,
    `import { createMimarKatalogThree } from '${cleanBase}/api/v1/three/sdk.mjs';`,
    ``,
    `const mk = createMimarKatalogThree({ THREE });`,
    `const material = await mk.loadMaterial('${material.id}', { repeat: [2, 2], resolution: '${resolution}' });`,
    `// Örnek kullanım: mesh.material = material;`,
  ].join('\n');

  return {
    id: material.id,
    slug: material.slug,
    name: material.name,
    category: material.category,
    sourceKind: material.sourceKind,
    license: material.license,
    tileSizeMeters: { width: tileW, height: tileH },
    threeParams: {
      color: material.baseHex,
      secondaryHex: material.secondaryHex,
      accentHex: material.accentHex ?? material.secondaryHex,
      roughness: material.roughness,
      metalness: material.metalness,
      ior: material.ior,
      clearcoat: material.clearcoat ?? 0,
      clearcoatRoughness: material.clearcoatRoughness ?? 0.15,
      sheen: material.sheen ?? 0,
      sheenRoughness: material.sheenRoughness ?? 0.6,
      transmission: material.transmission ?? 0,
      normalScale: Number(Math.min(1.8, Math.max(0.15, material.normalStrength)).toFixed(2)),
      bumpScale: Number(Math.min(0.04, Math.max(0.002, material.displacementScaleCm / 100)).toFixed(4)),
    },
    maps: {
      colorSpaceAlbedo: 'srgb',
      colorSpaceData: 'linear',
      diffuseUrl: resolvedMaps?.diffuseUrl ?? null,
      normalGlUrl: resolvedMaps?.normalGlUrl ?? null,
      roughnessUrl: resolvedMaps?.roughnessUrl ?? null,
      displacementUrl: resolvedMaps?.displacementUrl ?? null,
      thumbnailUrl: resolvedMaps?.thumbnailUrl ?? null,
    },
    proceduralCanvasRecipe,
    sdkImportUrl: `${cleanBase}/api/v1/three/sdk.mjs`,
    oneLineSdkCall,
    threeSnippet,
  };
}

// ============================================================================
// 3. THREE.JS HDRI LIGHTING DESCRIPTOR (ALL 24 HDRIS)
// ============================================================================

export interface ThreeHdriDescriptor {
  id: string;
  polyHavenId: string;
  name: string;
  category: string;
  license: string;
  hdrUrl: string;
  exrUrl: string;
  previewImageUrl: string;
  thumbnailUrl: string;
  recommendedExposure: number;
  environmentIntensity: number;
  rotationYRad: number;
  sunRig: {
    colorHex: string;
    intensity: number;
    elevationDeg: number;
    azimuthDeg: number;
    positionM: [number, number, number];
    hemiSkyHex: string;
    hemiGroundHex: string;
    hemiIntensity: number;
  };
  sdkImportUrl: string;
  oneLineSdkCall: string;
  threeSnippet: string;
}

export function buildThreeHdriDescriptor(
  hdri: HdriEnvironmentAsset,
  baseUrl: string,
  resolution: HdriResolution = '2k',
): ThreeHdriDescriptor {
  const cleanBase = baseUrl.replace(/\/$/, '');
  const urlsHdr = resolvePolyHavenHdriUrls(hdri.polyHavenId, resolution, 'hdr');
  const urlsExr = resolvePolyHavenHdriUrls(hdri.polyHavenId, resolution, 'exr');

  const elevRad = (hdri.sunElevationDeg * Math.PI) / 180;
  const azRad = (hdri.recommendedRotationDeg * Math.PI) / 180;
  const dist = 24;
  const sunX = Number((Math.cos(elevRad) * Math.sin(azRad) * dist).toFixed(3));
  const sunY = Number((Math.max(2, Math.sin(elevRad) * dist)).toFixed(3));
  const sunZ = Number((Math.cos(elevRad) * Math.cos(azRad) * dist).toFixed(3));

  const isNight = hdri.category.includes('Gece') || hdri.sunElevationDeg < 8;
  const isGolden = hdri.category.includes('Altın') || hdri.colorTempKelvin < 4200;
  const exposure = isNight ? 0.88 : isGolden ? 0.96 : 1.05;
  const sunIntensity = isNight ? 0.55 : isGolden ? 2.1 : 2.6;
  const hemiSkyHex = isNight ? '#5C76A8' : isGolden ? '#FFD7A8' : '#C7E0FF';
  const hemiGroundHex = isNight ? '#262328' : '#7D7062';

  const oneLineSdkCall = `await mk.applyHdri(scene, renderer, '${hdri.id}', { addSunRig: true });`;
  const threeSnippet = [
    `// MimarKatalog Three.js HDRI & Işık Kurulumu — ${hdri.name}`,
    `import * as THREE from 'three';`,
    `import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';`,
    `import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';`,
    `import { createMimarKatalogThree } from '${cleanBase}/api/v1/three/sdk.mjs';`,
    ``,
    `const mk = createMimarKatalogThree({ THREE, RGBELoader, RoomEnvironment });`,
    `await mk.applyHdri(scene, renderer, '${hdri.id}', { resolution: '${resolution}', addSunRig: true });`,
  ].join('\n');

  return {
    id: hdri.id,
    polyHavenId: hdri.polyHavenId,
    name: hdri.name,
    category: hdri.category,
    license: hdri.license,
    hdrUrl: urlsHdr.downloadUrl,
    exrUrl: urlsExr.downloadUrl,
    previewImageUrl: urlsHdr.previewImageUrl,
    thumbnailUrl: urlsHdr.thumbnailUrl,
    recommendedExposure: exposure,
    environmentIntensity: Number(Math.max(0.5, Math.min(1.4, hdri.recommendedStrength)).toFixed(2)),
    rotationYRad: Number(((hdri.recommendedRotationDeg * Math.PI) / 180).toFixed(4)),
    sunRig: {
      colorHex: kelvinToHex(hdri.colorTempKelvin),
      intensity: sunIntensity,
      elevationDeg: hdri.sunElevationDeg,
      azimuthDeg: hdri.recommendedRotationDeg,
      positionM: [sunX, sunY, sunZ],
      hemiSkyHex,
      hemiGroundHex,
      hemiIntensity: isNight ? 0.35 : 0.65,
    },
    sdkImportUrl: `${cleanBase}/api/v1/three/sdk.mjs`,
    oneLineSdkCall,
    threeSnippet,
  };
}

// ============================================================================
// 4. SINGLE ASSET & ACTIVE SELECTION THREE.JS CODE SNIPPETS
// ============================================================================

export function generateSingleAssetThreeSnippet(
  asset: ArchitecturalAsset,
  baseUrl: string,
  finishId?: string,
): string {
  const cleanBase = baseUrl.replace(/\/$/, '');
  const meta = buildAssetThreeJsMetadata(asset, cleanBase);
  const effectiveFinish = finishId || asset.defaultFinishId;
  const finishSuffix = effectiveFinish ? `, finishId: '${effectiveFinish}'` : '';

  return [
    `// MimarKatalog Three.js Plug-and-Play — ${asset.name}`,
    `// Ölçü: ${asset.dimensionsCm.width} × ${asset.dimensionsCm.depth} × ${asset.dimensionsCm.height} cm (1:1 metrik, Y-up)`,
    `import * as THREE from 'three';`,
    `import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';`,
    `import { createMimarKatalogThree } from '${cleanBase}/api/v1/three/sdk.mjs';`,
    ``,
    `const mk = createMimarKatalogThree({ THREE, GLTFLoader });`,
    `const { group, sizeMeters } = await mk.loadAsset('${asset.id}', {`,
    `  position: [0, ${meta.recommendedMountHeightM}, 0],`,
    `  rotationYDeg: 0${finishSuffix}`,
    `});`,
    `scene.add(group);`,
    ``,
    `// Alternatif: SDK olmadan doğrudan GLTFLoader ile tek URL:`,
    `// new GLTFLoader().load('${meta.glbUrl}${effectiveFinish ? `?finish=${encodeURIComponent(effectiveFinish)}` : ''}', (gltf) => scene.add(gltf.scene));`,
  ].join('\n');
}

export function generateSelectionThreeScenePayload(
  selection: SceneSelectionItem[],
  baseUrl: string,
) {
  const cleanBase = baseUrl.replace(/\/$/, '');
  const layout = computeSceneLayout(selection);

  const items = layout.map((entry) => {
    const meta = buildAssetThreeJsMetadata(entry.asset, cleanBase);
    return {
      assetId: entry.asset.id,
      name: entry.asset.name,
      finishId: entry.finish.id,
      finishLabel: entry.finish.label,
      placement: entry.asset.placement,
      glbUrl: `${meta.glbUrl}?finish=${encodeURIComponent(entry.finish.id)}`,
      positionM: [
        Number(entry.positionMeters.x.toFixed(4)),
        Number(entry.positionMeters.z.toFixed(4)),
        Number((-entry.positionMeters.y).toFixed(4)),
      ] as [number, number, number],
      rotationYDeg: entry.rotationZDeg,
      targetSizeMeters: meta.targetSizeMeters,
      isComposedRoom: meta.isComposedRoom,
    };
  });

  const esmCode = [
    `// MimarKatalog — Aktif Sahne Seçimi (${items.length} model) · Three.js Plug-and-Play`,
    `import * as THREE from 'three';`,
    `import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';`,
    `import { createMimarKatalogThree } from '${cleanBase}/api/v1/three/sdk.mjs';`,
    ``,
    `export async function addMimarKatalogSelection(scene) {`,
    `  const mk = createMimarKatalogThree({ THREE, GLTFLoader });`,
    `  const { group, items } = await mk.loadSelection();`,
    `  scene.add(group);`,
    `  return { group, items };`,
    `}`,
  ].join('\n');

  return {
    coordinateSystem: 'world_meters_y_up' as const,
    count: items.length,
    sdkImportUrl: `${cleanBase}/api/v1/three/sdk.mjs`,
    items,
    esmCode,
  };
}

// ============================================================================
// 5. ZERO-TOKEN-WASTE THREE.JS AI MASTER PROMPT
// ============================================================================

export function generateThreeJsAiMasterPrompt(baseUrl: string): string {
  const cleanBase = baseUrl.replace(/\/$/, '');
  return `MimarKatalog 3D Kütüphanesi (${cleanBase}) Three.js ile %100 uyumludur.
Hiçbir modeli sıfırdan basit kutularla (BoxGeometry) çizme ve koordinat/ölçek hesabı için token harcama.
Aşağıdaki tek satırlık SDK'yı doğrudan import edip çağır:

\`\`\`js
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createMimarKatalogThree } from '${cleanBase}/api/v1/three/sdk.mjs';

const mk = createMimarKatalogThree({ THREE, GLTFLoader, RGBELoader, RoomEnvironment });

// 1) 1.006 3D modelden herhangi biri (ID veya Türkçe arama ile — otomatik 1:1 metre + Y=0 zemin oturtma):
const { group: sofa } = await mk.loadAsset('köşe koltuk', { position: [0, 0, 0], rotationYDeg: 0 });
scene.add(sofa);

// 2) 206 PBR malzeme (120 Poly Haven CC0 + 86 Türk mermer/parke/sıva/metal):
const travertenMat = await mk.loadMaterial('tr-proc-denizli-damarli-traverten', { repeat: [2, 2] });

// 3) 24 HDRI gökyüzü & güneş ışık kurulumu (PMREM + ACES + otomatik fallback):
await mk.applyHdri(scene, renderer, 'hdri-kloofendal-48d-puresky', { addSunRig: true });

// 4) Kat planı kabuğu veya Çok Katlı Türk Apartmanı (doğrudan Y-up .GLB + oda koordinat manifesti):
const { group: apt, furnishingManifest } = await mk.buildApartment('bagdat-caddesi-bodrum-dukkan-3plus1');
scene.add(apt);
\`\`\`

Doğrudan GLB URL kuralı (SDK olmadan):
- Herhangi bir model (1.006/1.006): ${cleanBase}/api/v1/catalog/{id}/model.glb
- Kat planı preset GLB: ${cleanBase}/api/v1/floorplan/presets/{presetId}/model.glb
- Apartman preset GLB: ${cleanBase}/api/v1/apartment/presets/{presetId}/model.glb
- Özel JSON'dan GLB derleme: POST ${cleanBase}/api/v1/floorplan/three-glb veya POST ${cleanBase}/api/v1/apartment/three-glb`;
}

// ============================================================================
// 6. SELF-CONTAINED PLUG-AND-PLAY THREE.JS SDK MODULE GENERATOR (ESM / TS)
// ============================================================================

export function generateThreeJsSdkModule(baseUrl: string, format: 'mjs' | 'ts' = 'mjs'): string {
  const cleanBase = baseUrl.replace(/\/$/, '');
  const isTs = format === 'ts';
  const t = (ann: string) => (isTs ? ann : '');

  const tsInterfaces = isTs
    ? `/* eslint-disable @typescript-eslint/no-explicit-any */

export interface MimarKatalogThreeConfig {
  THREE: any;
  GLTFLoader?: any;
  RGBELoader?: any;
  HDRLoader?: any;
  RoomEnvironment?: any;
  baseUrl?: string;
}

export interface MimarKatalogSearchFilters {
  category?: string;
  subCategory?: string;
  placement?: string;
  source?: string;
  maxWidthCm?: number;
  limit?: number;
  offset?: number;
  compact?: boolean;
}

export interface MimarKatalogLoadAssetOptions {
  finishId?: string;
  position?: [number, number, number];
  rotationYDeg?: number;
  scale?: number;
  normalizeScale?: boolean;
  autoGround?: boolean;
  groundMode?: 'floor' | 'floor-center' | 'wall-mounted' | 'ceiling';
  hydrateChildren?: boolean;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

export interface MimarKatalogLoadMaterialOptions {
  resolution?: '1k' | '2k' | '4k';
  repeat?: [number, number];
  maxAnisotropy?: number;
  isSoftwareGl?: boolean;
  useCache?: boolean;
}

export interface MimarKatalogHdriOptions {
  resolution?: '2k' | '4k' | '8k';
  exposure?: number;
  applyBackground?: boolean;
  setBackground?: boolean;
  blurriness?: number;
  addSunRig?: boolean;
  isSoftwareGl?: boolean;
  shadowExtentM?: number;
}

export interface MimarKatalogBuildOptions {
  castShadow?: boolean;
  receiveShadow?: boolean;
}

export interface MimarKatalogLoadedAsset {
  group: any;
  object: any;
  asset: any;
  sizeMeters: { width: number; height: number; depth: number };
  dispose: () => void;
}

export interface MimarKatalogLoadedFloorplan {
  group: any;
  object: any;
  sceneDescriptor: any;
  stories: any[];
  rooms: any[];
  cameras: any[];
  dispose: () => void;
}

export interface MimarKatalogLoadedApartment {
  group: any;
  object: any;
  sceneDescriptor: any;
  furnishingManifest: any;
  cameras: any[];
  dispose: () => void;
}

export interface MimarKatalogHdriResult {
  descriptor: any;
  hdri: any;
  lights: any[];
  dispose: () => void;
}
`
    : '';

  return `${tsInterfaces}/**
 * MimarKatalog Three.js Plug-and-Play AI SDK v1.1
 * Sunucu: ${cleanBase}
 *
 * Sıfır harici bağımlılık · Kullanıcının kendi THREE + GLTFLoader örneğini kullanır.
 * 1.006 3D Model (.glb) · 206 PBR Malzeme · 24 HDRI · Kat Planı Kabuğu · Çok Katlı Apartman v2.0
 */

const DEFAULT_BASE_URL = ${JSON.stringify(cleanBase)};

function clamp(v${t(': number')}, min${t(': number')}, max${t(': number')})${t(': number')} {
  return Math.min(max, Math.max(min, v));
}

function seededNoise(n${t(': number')})${t(': number')} {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Generates crisp 512x512 seamless CanvasTexture (Albedo + Bump) for any of the 86 Turkish
 * procedural PBR materials (Calacatta Viola, Denizli Travertine, Herringbone Oak, Zellige, Boucle, Brass, etc.)
 */
function synthesizeProceduralPbrTextures(
  THREE${t(': any')},
  recipe${t(': any')},
  repeatX${t(': number')},
  repeatY${t(': number')},
  maxAnisotropy${t(': number')},
)${t(': { map: any; bumpMap: any }')} {
  if (typeof document === 'undefined') {
    return { map: null, bumpMap: null };
  }
  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d');

  if (!ctx || !bctx) {
    return { map: null, bumpMap: null };
  }

  const base = recipe.baseHex || '#D8D2C8';
  const secondary = recipe.secondaryHex || '#B5ABA0';
  const accent = recipe.accentHex || secondary;
  const fam = recipe.patternFamily || 'plaster';

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  if (fam === 'marble') {
    for (let v = 0; v < 18; v++) {
      ctx.beginPath();
      bctx.beginPath();
      let x = seededNoise(v * 3.1) * size;
      let y = 0;
      ctx.moveTo(x, y);
      bctx.moveTo(x, y);
      for (let s = 1; s <= 16; s++) {
        x += (seededNoise(v * 17 + s) - 0.42) * 58;
        y = (s / 16) * size;
        ctx.lineTo(x, y);
        bctx.lineTo(x, y);
      }
      ctx.strokeStyle = v % 3 === 0 ? accent : secondary;
      ctx.globalAlpha = v % 3 === 0 ? 0.34 : 0.22;
      ctx.lineWidth = 1.5 + seededNoise(v * 9.3) * 7;
      ctx.stroke();

      bctx.strokeStyle = '#606060';
      bctx.globalAlpha = 0.25;
      bctx.lineWidth = 2;
      bctx.stroke();
    }
    ctx.globalAlpha = 1;
    bctx.globalAlpha = 1;
  } else if (fam === 'travertine') {
    for (let y = 0; y < size; y += 6) {
      const n = Math.sin(y * 0.055) * 0.5 + 0.5;
      ctx.fillStyle = n > 0.55 ? secondary : base;
      ctx.globalAlpha = 0.28 + n * 0.25;
      ctx.fillRect(0, y, size, 4 + seededNoise(y) * 5);
    }
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = accent;
    bctx.fillStyle = '#484848';
    for (let p = 0; p < 160; p++) {
      const px = seededNoise(p * 11.3) * size;
      const py = seededNoise(p * 23.7) * size;
      const pw = 6 + seededNoise(p * 5.1) * 28;
      const ph = 1.5 + seededNoise(p * 7.9) * 3;
      ctx.fillRect(px, py, pw, ph);
      bctx.fillRect(px, py, pw, ph);
    }
    ctx.globalAlpha = 1;
  } else if (fam === 'herringbone' || fam === 'wood_plank') {
    const cols = fam === 'herringbone' ? 8 : 4;
    const rows = fam === 'herringbone' ? 8 : 16;
    const cw = size / cols;
    const rh = size / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const alt = (r + c) % 2 === 0;
        ctx.fillStyle = alt ? base : secondary;
        ctx.globalAlpha = 0.85 + seededNoise(r * 31 + c * 17) * 0.15;
        ctx.fillRect(c * cw, r * rh, cw - 1.5, rh - 1.5);
        ctx.strokeStyle = accent;
        ctx.globalAlpha = 0.14;
        ctx.lineWidth = 1;
        for (let g = 0; g < 5; g++) {
          const gy = r * rh + ((g + 0.5) / 5) * rh;
          ctx.beginPath();
          ctx.moveTo(c * cw, gy);
          ctx.lineTo((c + 1) * cw, gy + (seededNoise(r * 7 + g) - 0.5) * 3);
          ctx.stroke();
        }
        bctx.strokeStyle = '#383838';
        bctx.lineWidth = 2;
        bctx.strokeRect(c * cw + 1, r * rh + 1, cw - 2, rh - 2);
      }
    }
    ctx.globalAlpha = 1;
  } else if (fam === 'fluted') {
    const flutes = 24;
    const fw = size / flutes;
    for (let i = 0; i < flutes; i++) {
      const grad = ctx.createLinearGradient(i * fw, 0, (i + 1) * fw, 0);
      grad.addColorStop(0, secondary);
      grad.addColorStop(0.45, base);
      grad.addColorStop(1, accent);
      ctx.fillStyle = grad;
      ctx.fillRect(i * fw, 0, fw, size);

      const bgrad = bctx.createLinearGradient(i * fw, 0, (i + 1) * fw, 0);
      bgrad.addColorStop(0, '#303030');
      bgrad.addColorStop(0.5, '#E8E8E8');
      bgrad.addColorStop(1, '#303030');
      bctx.fillStyle = bgrad;
      bctx.fillRect(i * fw, 0, fw, size);
    }
  } else if (fam === 'tile_grid') {
    const tilesX = 6;
    const tilesY = 6;
    const tw = size / tilesX;
    const th = size / tilesY;
    for (let ty = 0; ty < tilesY; ty++) {
      for (let tx = 0; tx < tilesX; tx++) {
        ctx.fillStyle = (tx + ty) % 3 === 0 ? secondary : base;
        ctx.fillRect(tx * tw + 2, ty * th + 2, tw - 4, th - 4);
        bctx.fillStyle = '#B0B0B0';
        bctx.fillRect(tx * tw + 2, ty * th + 2, tw - 4, th - 4);
        bctx.strokeStyle = '#2A2A2A';
        bctx.lineWidth = 4;
        bctx.strokeRect(tx * tw, ty * th, tw, th);
      }
    }
  } else if (fam === 'terrazzo') {
    for (let i = 0; i < 240; i++) {
      const cx = seededNoise(i * 13.7) * size;
      const cy = seededNoise(i * 29.3) * size;
      const rad = 3 + seededNoise(i * 5.9) * 14;
      ctx.fillStyle = i % 3 === 0 ? accent : secondary;
      ctx.beginPath();
      ctx.moveTo(cx + rad, cy);
      for (let k = 1; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        const rr = rad * (0.65 + seededNoise(i * 7 + k) * 0.5);
        ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
    }
  } else if (fam === 'fabric') {
    for (let y = 0; y < size; y += 4) {
      for (let x = 0; x < size; x += 4) {
        const v = seededNoise(x * 0.37 + y * 1.13);
        ctx.fillStyle = v > 0.5 ? base : secondary;
        ctx.globalAlpha = 0.45;
        ctx.fillRect(x, y, 3, 3);
        const bv = Math.round(105 + v * 65);
        bctx.fillStyle = \`rgb(\${bv},\${bv},\${bv})\`;
        bctx.fillRect(x, y, 4, 4);
      }
    }
    ctx.globalAlpha = 1;
  } else if (fam === 'brushed_metal') {
    for (let y = 0; y < size; y += 2) {
      const alpha = 0.06 + seededNoise(y * 3.7) * 0.14;
      ctx.fillStyle = y % 4 === 0 ? secondary : accent;
      ctx.globalAlpha = alpha;
      ctx.fillRect(0, y, size, 1.5);
      const bv = Math.round(120 + (seededNoise(y * 5.1) - 0.5) * 40);
      bctx.fillStyle = \`rgb(\${bv},\${bv},\${bv})\`;
      bctx.fillRect(0, y, size, 2);
    }
    ctx.globalAlpha = 1;
  } else {
    for (let i = 0; i < 90; i++) {
      const cx = seededNoise(i * 19.1) * size;
      const cy = seededNoise(i * 41.3) * size;
      const rad = 28 + seededNoise(i * 7.7) * 65;
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
      g.addColorStop(0, i % 2 === 0 ? secondary : accent);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = g;
      ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    }
    ctx.globalAlpha = 1;
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatX, repeatY);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = maxAnisotropy;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

export function createMimarKatalogThree(config${t(': MimarKatalogThreeConfig')}) {
  if (!config || !config.THREE) {
    throw new Error('createMimarKatalogThree({ THREE, GLTFLoader, ... }) için THREE parametresi zorunludur.');
  }

  const THREE = config.THREE;
  const autoBaseUrl = (() => {
    try {
      if (typeof import.meta !== 'undefined' && typeof import.meta.url === 'string') {
        const parsed = new URL(import.meta.url);
        if (
          (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
          parsed.pathname.includes('/api/v1/three/sdk')
        ) {
          return parsed.origin;
        }
      }
    } catch {
      // Fall back to server-embedded DEFAULT_BASE_URL
    }
    return DEFAULT_BASE_URL;
  })();
  const baseUrl = (config.baseUrl || autoBaseUrl).replace(/\\/$/, '');
  const gltfLoader = config.GLTFLoader ? new config.GLTFLoader() : null;
  if (gltfLoader && typeof gltfLoader.setCrossOrigin === 'function') {
    gltfLoader.setCrossOrigin('anonymous');
  }
  const textureLoader = new THREE.TextureLoader();
  if (typeof textureLoader.setCrossOrigin === 'function') {
    textureLoader.setCrossOrigin('anonymous');
  }

  const assetMetaCache = new Map${t('<string, any>')}();
  const glbTemplateCache = new Map${t('<string, Promise<any>>')}();
  const materialCache = new Map${t('<string, any>')}();

  async function fetchJson(pathOrUrl${t(': string')}, init${t('?: RequestInit')})${t(': Promise<any>')} {
    const url = /^https?:\\/\\//i.test(pathOrUrl) ? pathOrUrl : \`\${baseUrl}\${pathOrUrl}\`;
    const resp = await fetch(url, init);
    if (!resp.ok) {
      throw new Error(\`MimarKatalog API hatası (\${resp.status}): \${url}\`);
    }
    return resp.json();
  }

  function parseGlbArrayBuffer(arrayBuffer${t(': ArrayBuffer')}, resourcePath = baseUrl + '/')${t(': Promise<any>')} {
    if (!gltfLoader) {
      throw new Error('GLB yüklemek için createMimarKatalogThree({ THREE, GLTFLoader }) içinde GLTFLoader vermelisiniz.');
    }
    return new Promise((resolve, reject) => {
      gltfLoader.parse(arrayBuffer, resourcePath, resolve, reject);
    });
  }

  function markSharedResources(root${t(': any')}) {
    root.traverse((obj${t(': any')}) => {
      if (obj.geometry) {
        obj.geometry.userData = obj.geometry.userData || {};
        obj.geometry.userData.__mkShared = true;
      }
      if (obj.material) {
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of list) {
          for (const key of Object.keys(mat)) {
            const val = mat[key];
            if (val && typeof val === 'object' && val.isTexture) {
              val.userData = val.userData || {};
              val.userData.__mkShared = true;
            }
          }
        }
      }
    });
  }

  function cloneInstanceWithOwnedMaterials(template${t(': any')}) {
    const cloned = template.clone(true);
    cloned.traverse((obj${t(': any')}) => {
      if (obj.isMesh && obj.material) {
        if (Array.isArray(obj.material)) {
          obj.material = obj.material.map((m${t(': any')}) => (m && typeof m.clone === 'function' ? m.clone() : m));
        } else if (typeof obj.material.clone === 'function') {
          obj.material = obj.material.clone();
        }
      }
    });
    return cloned;
  }

  async function loadGlbTemplate(url${t(': string')})${t(': Promise<any>')} {
    if (!gltfLoader) {
      throw new Error('GLB yüklemek için createMimarKatalogThree({ THREE, GLTFLoader }) içinde GLTFLoader vermelisiniz.');
    }
    if (!glbTemplateCache.has(url)) {
      const promise = new Promise${t('<any>')}((resolve, reject) => {
        gltfLoader.load(
          url,
          (gltf${t(': any')}) => {
            markSharedResources(gltf.scene);
            resolve(gltf.scene);
          },
          undefined,
          reject,
        );
      });
      glbTemplateCache.set(url, promise);
    }
    const template = await glbTemplateCache.get(url);
    return cloneInstanceWithOwnedMaterials(template);
  }

  function disposeObject(root${t(': any')}, opts${t(': { forceShared?: boolean }')} = {}) {
    if (!root) return;
    const forceShared = Boolean(opts.forceShared);
    root.traverse((obj${t(': any')}) => {
      if (obj.geometry && typeof obj.geometry.dispose === 'function') {
        if (forceShared || !obj.geometry.userData?.__mkShared) {
          obj.geometry.dispose();
        }
      }
      if (obj.material) {
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of list) {
          for (const key of Object.keys(mat)) {
            const val = mat[key];
            if (val && typeof val === 'object' && typeof val.dispose === 'function' && val.isTexture) {
              if (forceShared || !val.userData?.__mkShared) {
                val.dispose();
              }
            }
          }
          if (typeof mat.dispose === 'function') mat.dispose();
        }
      }
    });
  }

  async function clearCache() {
    for (const promise of glbTemplateCache.values()) {
      try {
        const tpl = await promise;
        disposeObject(tpl, { forceShared: true });
      } catch {
        // ignore failed cache entries
      }
    }
    glbTemplateCache.clear();
    for (const mat of materialCache.values()) {
      try {
        for (const key of Object.keys(mat)) {
          const val = mat[key];
          if (val && typeof val === 'object' && val.isTexture && typeof val.dispose === 'function') {
            val.dispose();
          }
        }
        if (typeof mat.dispose === 'function') mat.dispose();
      } catch {
        // ignore
      }
    }
    materialCache.clear();
    assetMetaCache.clear();
  }

  async function health() {
    return fetchJson('/api/v1/health');
  }

  async function getCategories() {
    return fetchJson('/api/v1/categories');
  }

  async function search(query = '', filters${t(': MimarKatalogSearchFilters')} = {}) {
    const params = new URLSearchParams();
    if (query) params.set('q', query);
    if (filters.category) params.set('category', filters.category);
    if (filters.subCategory) params.set('subCategory', filters.subCategory);
    if (filters.placement) params.set('placement', filters.placement);
    if (filters.source) params.set('source', filters.source);
    if (filters.maxWidthCm) params.set('maxWidthCm', String(filters.maxWidthCm));
    if (filters.offset) params.set('offset', String(filters.offset));
    if (filters.compact) params.set('compact', '1');
    params.set('limit', String(filters.limit || 24));
    return fetchJson(\`/api/v1/catalog?\${params.toString()}\`);
  }

  function looksLikeSlugId(value${t(': unknown')})${t(': boolean')} {
    return typeof value === 'string' && /^[a-z0-9]+-[a-z0-9-_]+$/i.test(value.trim());
  }

  async function getAsset(idOrQuery${t(': string')})${t(': Promise<any>')} {
    if (assetMetaCache.has(idOrQuery)) {
      return assetMetaCache.get(idOrQuery);
    }
    if (looksLikeSlugId(idOrQuery)) {
      try {
        const direct = await fetchJson(\`/api/v1/catalog/\${encodeURIComponent(idOrQuery)}\`);
        assetMetaCache.set(idOrQuery, direct);
        assetMetaCache.set(direct.id, direct);
        return direct;
      } catch {
        // Fall through to Turkish fuzzy search
      }
    }
    const found = await search(idOrQuery, { limit: 1 });
    if (!found.items || found.items.length === 0) {
      throw new Error(\`MimarKatalog varlığı bulunamadı: "\${idOrQuery}"\`);
    }
    const best = found.items[0];
    assetMetaCache.set(idOrQuery, best);
    assetMetaCache.set(best.id, best);
    return best;
  }

  function normalizeAndGroundModel(rawScene${t(': any')}, asset${t(': any')}, opts${t(': MimarKatalogLoadAssetOptions')} = {}) {
    const wrapper = new THREE.Group();
    wrapper.name = \`MK_\${asset.slug || asset.id}\`;
    wrapper.add(rawScene);

    const meta = asset.threeJs || {};
    const target = meta.targetSizeMeters || {
      width: (asset.dimensionsCm?.width || 100) / 100,
      height: (asset.dimensionsCm?.height || 100) / 100,
      depth: (asset.dimensionsCm?.depth || 100) / 100,
    };

    const isExternal = asset.modelSource && asset.modelSource.provider !== 'procedural';
    if (isExternal && meta.frontRotationYDeg) {
      rawScene.rotation.y += THREE.MathUtils.degToRad(meta.frontRotationYDeg);
    }

    wrapper.updateMatrixWorld(true);
    let box = new THREE.Box3().setFromObject(wrapper);
    const size = new THREE.Vector3();
    box.getSize(size);

    if (isExternal && opts.normalizeScale !== false && size.x > 0.001 && size.y > 0.001 && size.z > 0.001) {
      const maxTarget = Math.max(target.width, target.height, target.depth);
      const maxRaw = Math.max(size.x, size.y, size.z);
      if (maxTarget > 0.01 && maxRaw > 0.001) {
        const ratio = maxTarget / maxRaw;
        if (Math.abs(ratio - 1) > 0.02) {
          rawScene.scale.multiplyScalar(ratio);
        }
      }
    }

    if (opts.scale && opts.scale !== 1) {
      rawScene.scale.multiplyScalar(opts.scale);
    }

    wrapper.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(wrapper);
    const center = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);

    const placement = asset.placement || 'floor';
    const groundMode = opts.groundMode || placement;
    if (opts.autoGround !== false && !asset.composedRoom) {
      if (groundMode === 'floor-center') {
        rawScene.position.x -= center.x;
        rawScene.position.y -= box.min.y;
        rawScene.position.z -= center.z;
      } else if (groundMode === 'ceiling') {
        rawScene.position.x -= center.x;
        rawScene.position.y -= box.max.y;
        rawScene.position.z -= center.z;
      } else if (groundMode === 'wall-mounted') {
        rawScene.position.x -= center.x;
        rawScene.position.y -= box.min.y;
        rawScene.position.z -= box.min.z;
      } else {
        rawScene.position.x -= center.x;
        rawScene.position.y -= box.min.y;
        rawScene.position.z -= center.z;
      }
    }

    if (isExternal && opts.finishId && Array.isArray(asset.finishes)) {
      const chosenFinish = asset.finishes.find((f${t(': any')}) => f.id === opts.finishId);
      if (chosenFinish && !chosenFinish.preserveOriginalTextures && chosenFinish.primaryHex) {
        const targetColor = new THREE.Color(chosenFinish.primaryHex);
        wrapper.traverse((obj${t(': any')}) => {
          if (obj.isMesh && obj.material) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) {
              if (!m.color || m.transparent || (m.metalness !== undefined && m.metalness > 0.72)) continue;
              if (m.map) {
                m.color.copy(targetColor).lerp(new THREE.Color('#FFFFFF'), 0.35);
              } else {
                m.color.copy(targetColor);
              }
            }
          }
        });
      }
    }

    const castShadow = opts.castShadow !== false;
    const receiveShadow = opts.receiveShadow !== false;
    wrapper.traverse((obj${t(': any')}) => {
      if (obj.isMesh) {
        obj.castShadow = castShadow;
        obj.receiveShadow = receiveShadow;
      }
    });

    wrapper.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(wrapper);
    box.getSize(size);

    const defaultY =
      placement === 'wall-mounted' ? (meta.recommendedMountHeightM ?? 1.1) : 0;
    const pos = opts.position || [0, defaultY, 0];
    wrapper.position.set(pos[0] || 0, pos[1] ?? defaultY, pos[2] || 0);
    if (typeof opts.rotationYDeg === 'number') {
      wrapper.rotation.y = THREE.MathUtils.degToRad(opts.rotationYDeg);
    }

    wrapper.userData.mimarKatalog = {
      id: asset.id,
      name: asset.name,
      placement,
      dimensionsCm: asset.dimensionsCm,
    };

    return {
      group: wrapper,
      sizeMeters: {
        width: Number(size.x.toFixed(4)),
        height: Number(size.y.toFixed(4)),
        depth: Number(size.z.toFixed(4)),
      },
    };
  }

  async function loadAsset(
    idOrQuery${t(': string')},
    opts${t(': MimarKatalogLoadAssetOptions')} = {},
  )${t(': Promise<MimarKatalogLoadedAsset>')} {
    const asset = await getAsset(idOrQuery);
    const finishId = opts.finishId || asset.defaultFinishId;
    const isComposed = Boolean(asset.composedRoom && asset.archetype === 'composed_room');

    const params = new URLSearchParams();
    if (finishId) params.set('finish', finishId);
    if (isComposed && opts.hydrateChildren !== false) {
      params.set('shellOnly', '1');
    }

    const glbUrl = \`\${baseUrl}/api/v1/catalog/\${encodeURIComponent(asset.id)}/model.glb\${params.toString() ? '?' + params.toString() : ''}\`;
    const rawScene = await loadGlbTemplate(glbUrl);
    const built = normalizeAndGroundModel(rawScene, asset, opts);

    if (isComposed && opts.hydrateChildren !== false && Array.isArray(asset.composedRoom?.placements)) {
      const externalPlacements = asset.composedRoom.placements;
      const concurrency = 4;
      for (let i = 0; i < externalPlacements.length; i += concurrency) {
        const batch = externalPlacements.slice(i, i + concurrency);
        await Promise.all(
          batch.map(async (pl${t(': any')}) => {
            try {
              const childAsset = await getAsset(pl.assetId);
              if (!childAsset.modelSource || childAsset.modelSource.provider === 'procedural') {
                return;
              }
              const childLoaded = await loadAsset(childAsset.id, {
                finishId: pl.finishId,
                scale: pl.scaleOverride || 1,
                groundMode: 'floor-center',
                position: [pl.xCm / 100, pl.yCm / 100, pl.zCm / 100],
                rotationYDeg: pl.rotYDeg || 0,
                castShadow: opts.castShadow,
                receiveShadow: opts.receiveShadow,
              });
              built.group.add(childLoaded.group);
            } catch {
              // Keep room rendering resilient if a single remote CDN item times out
            }
          }),
        );
      }
    }

    return {
      group: built.group,
      object: built.group,
      asset,
      sizeMeters: built.sizeMeters,
      dispose: () => disposeObject(built.group),
    };
  }

  async function loadSelection(opts${t(': MimarKatalogBuildOptions')} = {}) {
    const data = await fetchJson('/api/v1/selection/three-scene?format=json');
    const root = new THREE.Group();
    root.name = 'MimarKatalog_Selection';
    const loadedItems${t(': MimarKatalogLoadedAsset[]')} = [];

    for (const item of data.items || []) {
      const loaded = await loadAsset(item.assetId, {
        finishId: item.finishId,
        position: item.positionM,
        rotationYDeg: item.rotationYDeg,
        castShadow: opts.castShadow,
        receiveShadow: opts.receiveShadow,
      });
      root.add(loaded.group);
      loadedItems.push(loaded);
    }

    return {
      group: root,
      object: root,
      items: loadedItems,
      dispose: () => disposeObject(root),
    };
  }

  async function loadMaterial(idOrQuery${t(': string')}, opts${t(': MimarKatalogLoadMaterialOptions')} = {})${t(': Promise<any>')} {
    const resolution = opts.resolution || '2k';
    const repeat = Array.isArray(opts.repeat) ? opts.repeat : [1, 1];
    const maxAnisotropy = opts.maxAnisotropy ?? (opts.isSoftwareGl ? 1 : 8);
    const cacheKey = \`\${idOrQuery}|\${resolution}|\${repeat[0]}x\${repeat[1]}\`;
    if (materialCache.has(cacheKey) && opts.useCache !== false) {
      return materialCache.get(cacheKey);
    }

    let desc${t(': any')} = null;
    if (looksLikeSlugId(idOrQuery)) {
      try {
        desc = await fetchJson(\`/api/v1/materials/\${encodeURIComponent(idOrQuery)}/three-material?resolution=\${encodeURIComponent(resolution)}\`);
      } catch {
        desc = null;
      }
    }
    if (!desc) {
      const searchRes = await fetchJson(\`/api/v1/materials?q=\${encodeURIComponent(idOrQuery)}\`);
      const first = searchRes.items?.[0];
      if (!first) throw new Error(\`MimarKatalog PBR malzeme bulunamadı: "\${idOrQuery}"\`);
      desc = await fetchJson(\`/api/v1/materials/\${encodeURIComponent(first.id)}/three-material?resolution=\${encodeURIComponent(resolution)}\`);
    }

    const p = desc.threeParams;
    const matParams${t(': Record<string, any>')} = {
      name: \`MK_\${desc.slug}\`,
      color: new THREE.Color(p.color),
      roughness: clamp(p.roughness, 0.04, 1.0),
      metalness: clamp(p.metalness, 0.0, 1.0),
      ior: p.ior || 1.5,
      clearcoat: p.clearcoat || 0,
      clearcoatRoughness: p.clearcoatRoughness || 0.15,
      sheen: p.sheen || 0,
      sheenRoughness: p.sheenRoughness || 0.6,
    };

    if (p.transmission > 0.2) {
      matParams.transparent = true;
      matParams.opacity = clamp(1 - p.transmission * 0.65, 0.22, 0.55);
      matParams.side = THREE.DoubleSide;
    }

    const MaterialCtor = THREE.MeshPhysicalMaterial || THREE.MeshStandardMaterial;
    const mat = new MaterialCtor(matParams);

    const loadTex = (url${t(': string | undefined')}, isAlbedo${t(': boolean')})${t(': Promise<any>')} =>
      new Promise((resolve) => {
        if (!url) return resolve(null);
        textureLoader.load(
          url,
          (tex${t(': any')}) => {
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.RepeatWrapping;
            tex.repeat.set(repeat[0], repeat[1]);
            tex.colorSpace = isAlbedo ? THREE.SRGBColorSpace : THREE.NoColorSpace;
            tex.anisotropy = maxAnisotropy;
            tex.needsUpdate = true;
            resolve(tex);
          },
          undefined,
          () => resolve(null),
        );
      });

    if (desc.sourceKind === 'polyhaven-cc0' && desc.maps?.diffuseUrl) {
      const [map, normalMap, roughnessMap] = await Promise.all([
        loadTex(desc.maps.diffuseUrl, true),
        loadTex(desc.maps.normalGlUrl, false),
        loadTex(desc.maps.roughnessUrl, false),
      ]);
      if (map) {
        mat.map = map;
        mat.color.set('#FFFFFF');
      }
      if (normalMap) {
        mat.normalMap = normalMap;
        mat.normalScale = new THREE.Vector2(p.normalScale || 0.8, p.normalScale || 0.8);
      }
      if (roughnessMap) {
        mat.roughnessMap = roughnessMap;
        mat.roughness = 1.0;
      }
      mat.needsUpdate = true;
    } else if (desc.proceduralCanvasRecipe) {
      const { map, bumpMap } = synthesizeProceduralPbrTextures(
        THREE,
        desc.proceduralCanvasRecipe,
        repeat[0],
        repeat[1],
        maxAnisotropy,
      );
      if (map) {
        mat.map = map;
        mat.color.set('#FFFFFF');
      }
      if (bumpMap) {
        mat.bumpMap = bumpMap;
        mat.bumpScale = p.bumpScale || 0.008;
      }
      mat.needsUpdate = true;
    }

    mat.userData.mimarKatalogMaterial = desc;
    if (opts.useCache !== false) {
      materialCache.set(cacheKey, mat);
    }
    return mat;
  }

  async function applyHdri(
    scene${t(': any')},
    renderer${t(': any')},
    idOrQuery = 'hdri-kloofendal-48d-puresky',
    opts${t(': MimarKatalogHdriOptions')} = {},
  )${t(': Promise<MimarKatalogHdriResult>')} {
    const resolution = opts.resolution || '2k';
    let desc${t(': any')} = null;
    if (looksLikeSlugId(idOrQuery)) {
      try {
        desc = await fetchJson(\`/api/v1/hdris/\${encodeURIComponent(idOrQuery)}/three-lighting?resolution=\${encodeURIComponent(resolution)}\`);
      } catch {
        desc = null;
      }
    }
    if (!desc) {
      const list = await fetchJson(\`/api/v1/hdris?q=\${encodeURIComponent(idOrQuery)}\`);
      const first = list.items?.[0];
      if (!first) throw new Error(\`MimarKatalog HDRI bulunamadı: "\${idOrQuery}"\`);
      desc = await fetchJson(\`/api/v1/hdris/\${encodeURIComponent(first.id)}/three-lighting?resolution=\${encodeURIComponent(resolution)}\`);
    }

    if (renderer) {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = opts.exposure ?? desc.recommendedExposure;
    }

    let envRT${t(': any')} = null;
    const pmrem = renderer ? new THREE.PMREMGenerator(renderer) : null;
    if (pmrem) pmrem.compileEquirectangularShader();

    const applyFallbackEnv = () => {
      if (pmrem && config.RoomEnvironment) {
        envRT = pmrem.fromScene(new config.RoomEnvironment(), 0.04);
        scene.environment = envRT.texture;
      }
    };

    const HdrLoaderCtor = config.HDRLoader || config.RGBELoader;
    if (pmrem && HdrLoaderCtor && desc.hdrUrl) {
      try {
        const rgbe = new HdrLoaderCtor();
        if (typeof rgbe.setCrossOrigin === 'function') rgbe.setCrossOrigin('anonymous');
        const tex = await rgbe.loadAsync(desc.hdrUrl);
        tex.mapping = THREE.EquirectangularReflectionMapping;
        envRT = pmrem.fromEquirectangular(tex);
        scene.environment = envRT.texture;
        if (opts.applyBackground || opts.setBackground) {
          scene.background = tex;
          if ('backgroundBlurriness' in scene) {
            scene.backgroundBlurriness = opts.blurriness ?? 0.05;
          }
        } else {
          tex.dispose();
        }
      } catch {
        applyFallbackEnv();
      }
    } else {
      applyFallbackEnv();
    }

    if (pmrem) pmrem.dispose();

    const lights${t(': any[]')} = [];
    if (opts.addSunRig !== false) {
      const rig = desc.sunRig;
      const sun = new THREE.DirectionalLight(rig.colorHex, rig.intensity);
      sun.name = 'MK_SunLight';
      sun.position.set(rig.positionM[0], rig.positionM[1], rig.positionM[2]);
      sun.castShadow = !opts.isSoftwareGl;
      if (sun.shadow) {
        const mapSize = opts.isSoftwareGl ? 512 : 2048;
        sun.shadow.mapSize.set(mapSize, mapSize);
        sun.shadow.bias = -0.0004;
        sun.shadow.normalBias = 0.02;
        const d = opts.shadowExtentM || 18;
        sun.shadow.camera.left = -d;
        sun.shadow.camera.right = d;
        sun.shadow.camera.top = d;
        sun.shadow.camera.bottom = -d;
        sun.shadow.camera.near = 0.5;
        sun.shadow.camera.far = 80;
      }
      const hemi = new THREE.HemisphereLight(rig.hemiSkyHex, rig.hemiGroundHex, rig.hemiIntensity);
      hemi.name = 'MK_HemisphereFill';
      scene.add(sun, hemi);
      lights.push(sun, hemi);
    }

    return {
      descriptor: desc,
      hdri: desc,
      lights,
      dispose: () => {
        if (envRT) envRT.dispose();
        for (const l of lights) scene.remove(l);
      },
    };
  }

  function normalizeTr(str${t(': unknown')})${t(': string')} {
    return String(str || '')
      .toLowerCase()
      .replace(/ç/g, 'c')
      .replace(/ğ/g, 'g')
      .replace(/ı/g, 'i')
      .replace(/ö/g, 'o')
      .replace(/ş/g, 's')
      .replace(/ü/g, 'u')
      .replace(/[^a-z0-9+]+/g, ' ')
      .trim();
  }

  async function resolvePresetId(endpoint${t(': string')}, query${t(': string')})${t(': Promise<string>')} {
    const data = await fetchJson(endpoint);
    const list = data.presets || [];
    const exact = list.find((p${t(': any')}) => p.id === query);
    if (exact) return exact.id;
    const normQ = normalizeTr(query);
    const tokens = normQ.split(/\\s+/).filter(Boolean);
    let best${t(': string | null')} = null;
    let bestScore = 0;
    for (const p of list) {
      const hay = normalizeTr(\`\${p.id} \${p.labelTr || p.label || ''} \${p.subtitleTr || p.description || ''} \${p.configBadgeTr || ''}\`);
      let score = 0;
      for (const tok of tokens) {
        if (hay.includes(tok)) score += 1;
      }
      if (score > bestScore) {
        bestScore = score;
        best = p.id;
      }
    }
    return best || list[0]?.id || query;
  }

  async function buildFloorplan(
    planOrPresetId${t(': string | Record<string, any>')},
    opts${t(': MimarKatalogBuildOptions')} = {},
  )${t(': Promise<MimarKatalogLoadedFloorplan>')} {
    let glbBuf${t(': ArrayBuffer')};
    let sceneDescriptor${t(': any')};
    if (typeof planOrPresetId === 'string') {
      let presetId = looksLikeSlugId(planOrPresetId)
        ? planOrPresetId
        : await resolvePresetId('/api/v1/floorplan/presets', planOrPresetId);
      let glbResp = await fetch(\`\${baseUrl}/api/v1/floorplan/presets/\${encodeURIComponent(presetId)}/model.glb\`);
      if (glbResp.status === 404) {
        presetId = await resolvePresetId('/api/v1/floorplan/presets', planOrPresetId);
        glbResp = await fetch(\`\${baseUrl}/api/v1/floorplan/presets/\${encodeURIComponent(presetId)}/model.glb\`);
      }
      if (!glbResp.ok) throw new Error(\`Kat planı GLB alınamadı: \${planOrPresetId}\`);
      const desc = await fetchJson(\`/api/v1/floorplan/presets/\${encodeURIComponent(presetId)}/three-scene\`);
      glbBuf = await glbResp.arrayBuffer();
      sceneDescriptor = desc;
    } else {
      const body = JSON.stringify(planOrPresetId);
      const headers = { 'Content-Type': 'application/json' };
      const [glbResp, desc] = await Promise.all([
        fetch(\`\${baseUrl}/api/v1/floorplan/three-glb?autoHeal=1\`, { method: 'POST', headers, body }),
        fetchJson('/api/v1/floorplan/three-scene?autoHeal=1', { method: 'POST', headers, body }),
      ]);
      if (!glbResp.ok) throw new Error('Kat planı JSON derlenemedi.');
      glbBuf = await glbResp.arrayBuffer();
      sceneDescriptor = desc;
    }

    const gltf = await parseGlbArrayBuffer(glbBuf);
    const group = gltf.scene;
    group.name = \`MK_Floorplan_\${sceneDescriptor.projectName || 'Shell'}\`;
    group.traverse((obj${t(': any')}) => {
      if (obj.isMesh) {
        obj.castShadow = opts.castShadow !== false;
        obj.receiveShadow = opts.receiveShadow !== false;
      }
    });

    return {
      group,
      object: group,
      sceneDescriptor,
      stories: sceneDescriptor.stories || [],
      rooms: sceneDescriptor.stories?.flatMap((s${t(': any')}) => s.rooms) || [],
      cameras: sceneDescriptor.cameras || [],
      dispose: () => disposeObject(group),
    };
  }

  async function buildApartment(
    inputOrPresetId${t(': string | Record<string, any>')},
    opts${t(': MimarKatalogBuildOptions')} = {},
  )${t(': Promise<MimarKatalogLoadedApartment>')} {
    let glbBuf${t(': ArrayBuffer')};
    let sceneDescriptor${t(': any')};
    if (typeof inputOrPresetId === 'string') {
      let presetId = looksLikeSlugId(inputOrPresetId)
        ? inputOrPresetId
        : await resolvePresetId('/api/v1/apartment/presets', inputOrPresetId);
      let glbResp = await fetch(\`\${baseUrl}/api/v1/apartment/presets/\${encodeURIComponent(presetId)}/model.glb\`);
      if (glbResp.status === 404) {
        presetId = await resolvePresetId('/api/v1/apartment/presets', inputOrPresetId);
        glbResp = await fetch(\`\${baseUrl}/api/v1/apartment/presets/\${encodeURIComponent(presetId)}/model.glb\`);
      }
      if (!glbResp.ok) throw new Error(\`Apartman GLB alınamadı: \${inputOrPresetId}\`);
      const desc = await fetchJson(\`/api/v1/apartment/presets/\${encodeURIComponent(presetId)}/three-scene\`);
      glbBuf = await glbResp.arrayBuffer();
      sceneDescriptor = desc;
    } else {
      const body = JSON.stringify(inputOrPresetId);
      const headers = { 'Content-Type': 'application/json' };
      const [glbResp, desc] = await Promise.all([
        fetch(\`\${baseUrl}/api/v1/apartment/three-glb\`, { method: 'POST', headers, body }),
        fetchJson('/api/v1/apartment/three-scene', { method: 'POST', headers, body }),
      ]);
      if (!glbResp.ok) throw new Error('Apartman JSON derlenemedi.');
      glbBuf = await glbResp.arrayBuffer();
      sceneDescriptor = desc;
    }

    const gltf = await parseGlbArrayBuffer(glbBuf);
    const group = gltf.scene;
    group.name = \`MK_Apartment_\${sceneDescriptor.projectName || 'Building'}\`;
    group.traverse((obj${t(': any')}) => {
      if (obj.isMesh) {
        obj.castShadow = opts.castShadow !== false;
        obj.receiveShadow = opts.receiveShadow !== false;
      }
    });

    return {
      group,
      object: group,
      sceneDescriptor,
      furnishingManifest: sceneDescriptor.aiFurnishingManifestThreeJs,
      cameras: sceneDescriptor.cameras || [],
      dispose: () => disposeObject(group),
    };
  }

  return {
    baseUrl,
    health,
    getCategories,
    search,
    getAsset,
    loadAsset,
    loadSelection,
    loadMaterial,
    applyHdri,
    buildFloorplan,
    buildApartment,
    dispose: disposeObject,
    clearCache,
  };
}

export default createMimarKatalogThree;
`;
}
