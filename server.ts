import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { optimizeGlbBuffer } from './src/lib/glbBinaryOptimizer.ts';
import {
  buildDefaultModelingSpec,
  EXTERNAL_PBR_PATTERNS,
  HARDWARE_PATTERNS,
  INITIAL_TURKISH_ASSETS,
  RUG_PATTERNS,
} from './src/lib/catalogData.ts';
import {
  computeSceneLayout,
  filterAssets,
  generateBatchSceneScript,
  generateBlenderPythonScript,
  generateLlmsTxt,
  normalizeTurkish,
  resolveFinish,
} from './src/lib/catalogLogic.ts';
import type {
  ArchitecturalAsset,
  AssetArchetype,
  AssetCategory,
  CatalogFilterState,
  GroundingSource,
  PlacementType,
  PolyHavenSearchItem,
  SceneSelectionItem,
} from './src/lib/catalogTypes.ts';
import {
  DEFAULT_PBR_TUNING,
  PBR_CATEGORIES,
  PRESET_TURKISH_PALETTES,
  TURKISH_BRAND_QUARRY_GROUPS,
  TURKISH_PBR_MATERIALS,
  filterPbrMaterials,
  generateBlenderPbrShaderScript,
  resolvePolyHavenMapUrls,
  type PbrMaterialCategory,
  type PbrResolution,
  type PbrSourceKind,
} from './src/lib/pbrMaterialLibrary.ts';
import {
  DEFAULT_HDRI_RIG_CONFIG,
  HDRI_CATEGORIES,
  TURKISH_ARCH_HDRIS,
  filterHdriAssets,
  generateBlenderHdriLightingScript,
  resolvePolyHavenHdriUrls,
  type CameraAspectPreset,
  type CameraLensMm,
  type HdriFileFormat,
  type HdriLightingCategory,
  type HdriResolution,
  type VideoMotionMode,
} from './src/lib/hdriLightingLibrary.ts';
import { generateBlender53AddonScript } from './src/lib/blender53AddonGenerator.ts';
import {
  generateAiRepairPromptFromReport,
  generateBlender53SpatialQaScript,
  generateBlenderAutoFixScriptFromReport,
  parseSpatialQaReportJson,
} from './src/lib/spatialQaValidator.ts';
import {
  DEFAULT_PERSISTENT_KNOWLEDGE_STORE,
  buildSystemKnowledgeSnapshot,
  renderSystemKnowledgeMarkdown,
  sanitizeKnowledgeEntry,
  type PersistentKnowledgeStore,
} from './src/lib/systemKnowledgeRegistry.ts';
import {
  FLOORPLAN_PRESETS,
  compileFloorplanGeometry,
  generateBlender53ShellScript,
  generateFloorplanAiSystemPrompt,
  healFloorplanInput,
  parseFloorplanJson,
  type FloorplanSchemaInput,
} from './src/lib/floorplanShellCompiler.ts';
import { APARTMENT_PRESETS } from './src/lib/apartmentPresets.ts';
import type { ApartmentBuildingInput } from './src/lib/apartmentTypes.ts';
import {
  compileApartmentBuilding,
  generateApartmentAiSystemPrompt,
  parseApartmentJson,
} from './src/lib/apartmentCompiler.ts';
import {
  buildAssetThreeJsMetadata,
  exportProceduralAssetToGlbBuffer,
  packGltfJsonWithResourcesToGlb,
} from './src/lib/serverThreeGlbExporter.ts';
import {
  buildApartmentThreeSceneDescriptor,
  buildFloorplanThreeSceneDescriptor,
  compileApartmentToThreeGlb,
  compileFloorplanToThreeGlb,
} from './src/lib/threeArchitecturalGlb.ts';
import {
  buildThreeHdriDescriptor,
  buildThreeMaterialDescriptor,
  generateSelectionThreeScenePayload,
  generateSingleAssetThreeSnippet,
  generateThreeJsAiMasterPrompt,
  generateThreeJsSdkModule,
} from './src/lib/threeSdkGenerator.ts';
import { generateBlender53ApartmentScript } from './src/lib/apartmentBlenderScript.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);

// Live in-memory catalog & scene selection shared between Human UI and external AI / Blender MCP clients
const INITIAL_ASSET_IDS = new Set(INITIAL_TURKISH_ASSETS.map((a) => a.id));
let catalogAssets: ArchitecturalAsset[] = [...INITIAL_TURKISH_ASSETS];
const roomRenderOverrides = new Map<string, string>();
let sceneSelection: SceneSelectionItem[] = [];

// In-memory caches for Poly Haven 522+ CC0 Blender model pool
let polyHavenCatalogCache: Record<string, {
  name?: string;
  categories?: string[];
  tags?: string[];
  dimensions?: number[];
  polycount?: number;
}> | null = null;
let polyHavenCatalogCachedAt = 0;
const polyHavenGltfCache = new Map<string, string>();

const TURKISH_TO_POLYHAVEN_TERMS: Record<string, string[]> = {
  koltuk: ['sofa', 'chair', 'armchair', 'couch', 'lounge'],
  kanepe: ['sofa', 'couch', 'day_bed'],
  berjer: ['armchair', 'chair', 'lounge'],
  sandalye: ['chair', 'stool', 'bench'],
  masa: ['table', 'desk', 'dining'],
  sehpa: ['coffee_table', 'side_table', 'table'],
  dolap: ['cabinet', 'drawer', 'commode', 'console'],
  kitaplik: ['shelf', 'shelves', 'bookshelf'],
  raf: ['shelf', 'shelves', 'rack'],
  avize: ['chandelier', 'ceiling_lamp', 'lamp'],
  lamba: ['lamp', 'light', 'lantern', 'sconce'],
  aplik: ['wall_lamp', 'sconce', 'light'],
  bitki: ['plant', 'potted', 'succulent', 'tree'],
  cicek: ['plant', 'flower', 'vase'],
  vazo: ['vase', 'pot', 'jug'],
  ayna: ['mirror'],
  bahce: ['outdoor', 'bench', 'picnic', 'fire_pit', 'planter'],
  teras: ['outdoor', 'bench', 'table', 'lantern'],
  somine: ['heater', 'fire_pit'],
  saat: ['clock'],
  komodin: ['nightstand', 'drawer'],
  yatak: ['bed'],
  puf: ['ottoman', 'stool'],
  kalemlik: ['pen', 'pencil', 'stationery', 'desk', 'organizer'],
  kirtasiye: ['stationery', 'pencil', 'notebook', 'ruler', 'clipboard'],
  laptop: ['laptop', 'computer', 'monitor', 'keyboard', 'desk'],
  bilgisayar: ['computer', 'laptop', 'monitor', 'keyboard', 'mouse'],
  oyuncak: ['toy', 'plush', 'teddy', 'blocks', 'dollhouse', 'train'],
  cocuk: ['kids', 'toy', 'montessori', 'play', 'plush'],
  kitap: ['book', 'books', 'bookcase', 'shelf', 'notebook'],
  defter: ['notebook', 'book', 'stationery'],
  gardirop: ['wardrobe', 'closet', 'cabinet', 'dresser'],
};

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY tanımlı değil. Yapay zeka destekli keşif ve seçim için sunucu ortam anahtarı gereklidir.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getBaseUrl(req: Request): string {
  const rawHost =
    (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim() ||
    req.get('host')?.trim();
  if (rawHost) {
    const isLocalHost = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(rawHost);
    const forwardedProto = (req.headers['x-forwarded-proto'] as string | undefined)
      ?.split(',')[0]
      ?.trim();
    const proto = forwardedProto || (isLocalHost ? 'http' : req.protocol || 'https');
    return `${proto}://${rawHost}`.replace(/\/$/, '');
  }
  if (process.env.APP_URL) {
    return process.env.APP_URL.replace(/\/$/, '');
  }
  return `http://localhost:${PORT}`;
}

function resolveAbsoluteUrl(baseUrl: string, maybeRelative: string | undefined): string {
  if (!maybeRelative) return '';
  if (/^https?:\/\//i.test(maybeRelative)) return maybeRelative;
  return `${baseUrl}${maybeRelative.startsWith('/') ? '' : '/'}${maybeRelative}`;
}

function resolveProductionSafePreviewUrl(baseUrl: string, item: ArchitecturalAsset): string {
  if (item.roomRenderUrl) {
    return resolveAbsoluteUrl(baseUrl, item.roomRenderUrl);
  }
  if (item.hoverCutoutUrl) {
    return resolveAbsoluteUrl(baseUrl, item.hoverCutoutUrl);
  }
  if (item.thumbnailUrl && !item.thumbnailUrl.startsWith('/src/')) {
    return resolveAbsoluteUrl(baseUrl, item.thumbnailUrl);
  }
  return resolveAbsoluteUrl(baseUrl, `/assets/room-renders/${item.id}.jpg`);
}

function pickFallbackThumbnail(archetype: AssetArchetype, category: AssetCategory): string {
  const byArchetype = catalogAssets.find((a) => a.archetype === archetype);
  if (byArchetype) return byArchetype.thumbnailUrl;
  const byCat = catalogAssets.find((a) => a.category === category);
  if (byCat) return byCat.thumbnailUrl;
  return catalogAssets[0].thumbnailUrl;
}

const VALID_ARCHETYPES: AssetArchetype[] = [
  'curved_sofa',
  'corner_sofa',
  'wall_hung_toilet',
  'towel_warmer',
  'modern_rug',
  'nesting_coffee_table',
  'ring_chandelier',
  'bioclimatic_pergola',
  'armchair',
  'dining_table',
  'vanity_cabinet',
  'floor_lamp',
  'laundry_side_by_side_elevated',
  'laundry_stacked_tower_hamper',
  'laundry_side_by_side_counter',
  'laundry_stacked_sink_combo',
  'laundry_utility_broom_closet',
  'laundry_clean_dirty_sorter',
  'laundry_compact_banyo_tower',
  'laundry_villa_quad_wall',
  'tr_alaturka_squat_toilet',
  'tr_geberit_flush_plate',
  'tr_schuko_socket',
  'tr_branded_dishwasher',
  'tr_branded_builtin_oven',
  'tr_pullout_kitchen_faucet',
  'tr_condensing_boiler',
  'tr_panel_radiator',
  'tr_armored_steel_door',
  'tr_magnetic_track_light',
  'tr_modern_fireplace',
  'tr_fuse_box',
  'tr_video_intercom',
  'tr_tv_data_socket',
  'tr_gas_valve_assembly',
  'tr_gas_meter_g4',
  'tr_manifold_cabinet',
  'tr_vertical_radiator',
  'tr_room_thermostat',
  'tr_split_ac_unit',
  'tr_water_meter_group',
  'tr_elevator_landing',
  'tr_elevator_cabin',
  'tr_ac_outdoor_unit',
  'tr_gas_service_box',
  'tr_fire_hose_cabinet',
  'tr_ip44_lidded_socket',
  'tr_electric_meter_panel',
  'tr_gas_smoke_detector',
  'tr_electric_water_heater',
  'tr_linear_floor_drain',
  'tr_surface_fuse_box',
  'tr_mcb_breaker_set',
  'tr_weak_current_panel',
  'tr_rack_cabinet_9u',
  'tr_recessed_spot_round',
  'tr_gimbal_double_spot',
  'tr_led_downlight_panel',
  'tr_cove_led_strip',
  'tr_linear_recessed_led',
  'tr_tiered_ring_chandelier',
  'tr_linear_globe_chandelier',
  'tr_cascade_stair_chandelier',
  'tr_wall_sconce_updown',
  'tr_slatted_bench_vestiyer',
  'tr_mirrored_sliding_vestiyer',
  'tr_compact_entry_portmanto',
  'tr_villa_pivot_steel_door',
  'tr_double_villa_steel_door',
  'tr_door_number_bell_plate',
  'tr_flip_drawer_shoe_cabinet',
  'tr_entryway_shoe_bench',
  'tr_doormat_umbrella_set',
  'tr_entryway_console_mirror_set',
  'tr_arched_led_floor_mirror',
  'tr_organic_led_wall_mirror',
  'tr_acoustic_slat_coat_panel',
  'tr_wall_key_mail_organizer',
  'tr_bosch_ankastre_set_3',
  'tr_siemens_ankastre_set_3',
  'tr_vestel_rustik_set_3',
  'tr_bosch_serie8_oven',
  'tr_siemens_iq700_oven',
  'tr_vestel_builtin_oven',
  'tr_builtin_microwave',
  'tr_induction_hob_60',
  'tr_gas_glass_hob_60',
  'tr_wok_gas_hob_75',
  'tr_downdraft_induction_hob',
  'tr_angled_glass_hood',
  'tr_island_t_hood_90',
  'tr_recessed_cabinet_hood',
  'tr_builtin_coffee_machine',
  'tr_builtin_fridge_column',
  'tr_mirrored_6door_wardrobe',
  'tr_glass_walkin_wardrobe',
  'tr_sliding_wardrobe_220',
  'tr_kids_3door_wardrobe',
  'tr_tall_filled_bookcase',
  'tr_arched_fluted_bookcase',
  'tr_study_desk_hutch_set',
  'tr_montessori_kids_bookshelf',
  'tr_pen_holder_stationery_set',
  'tr_desk_organizer_tray',
  'tr_turkish_textbooks_stack',
  'tr_open_textbook_study_set',
  'tr_bookends_encyclopedia_row',
  'tr_modern_ultrabook_laptop',
  'tr_laptop_stand_workstation',
  'tr_dual_monitor_desk_setup',
  'tr_montessori_rainbow_blocks',
  'tr_toddler_wooden_abacus_xylophone',
  'tr_kids_teepee_play_tent',
  'tr_wooden_kids_play_kitchen',
  'tr_kids_toy_storage_organizer',
  'tr_wooden_dollhouse_3story',
  'composed_room',
  'external_gltf',
];

const VALID_CATEGORIES: AssetCategory[] = [
  'Oda Tasarımları',
  'Çamaşır Odası',
  'Banyo',
  'Salon',
  'Yatak Odası',
  'Yemek & Mutfak',
  'Mutfak Ankastre',
  'Antre & Giriş',
  'Mimari & Çalışma',
  'Çocuk & Oyun',
  'Elektrik Tesisatı',
  'Aydınlatma',
  'Dekor & Bitki',
  'Dış Cephe',
];
const VALID_PLACEMENTS: PlacementType[] = ['floor', 'wall-mounted', 'ceiling', 'exterior-ground'];

function sanitizeAssetInput(raw: Record<string, unknown>, sources: GroundingSource[]): ArchitecturalAsset {
  const name = String(raw.name || 'Özel Türk Mimari Varlığı').trim().slice(0, 90);
  const slugBase = normalizeTurkish(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'varlik';
  const id = `tr-web-${slugBase}-${Date.now().toString(36).slice(-4)}`;

  const category: AssetCategory = VALID_CATEGORIES.includes(raw.category as AssetCategory)
    ? (raw.category as AssetCategory)
    : 'Salon';
  const archetype: AssetArchetype = VALID_ARCHETYPES.includes(raw.archetype as AssetArchetype)
    ? (raw.archetype as AssetArchetype)
    : category === 'Banyo'
      ? 'vanity_cabinet'
      : category === 'Aydınlatma'
        ? 'floor_lamp'
        : category === 'Dış Cephe'
          ? 'bioclimatic_pergola'
          : 'armchair';
  const placement: PlacementType = VALID_PLACEMENTS.includes(raw.placement as PlacementType)
    ? (raw.placement as PlacementType)
    : category === 'Aydınlatma'
      ? 'ceiling'
      : category === 'Dış Cephe'
        ? 'exterior-ground'
        : 'floor';

  const dims = (raw.dimensionsCm || {}) as Record<string, unknown>;
  const width = Math.max(20, Math.min(600, Math.round(Number(dims.width) || 95)));
  const depth = Math.max(8, Math.min(450, Math.round(Number(dims.depth) || 85)));
  const height = Math.max(2, Math.min(360, Math.round(Number(dims.height) || 82)));
  const mountHeight =
    placement === 'wall-mounted'
      ? Math.max(25, Math.min(180, Math.round(Number(dims.mountHeight) || 45)))
      : placement === 'ceiling'
        ? 280
        : undefined;

  const primaryHex = /^#[0-9a-fA-F]{6}$/.test(String(raw.primaryHex || ''))
    ? String(raw.primaryHex)
    : '#E5DFD3';
  const secondaryHex = /^#[0-9a-fA-F]{6}$/.test(String(raw.secondaryHex || ''))
    ? String(raw.secondaryHex)
    : '#5C4330';
  const accentHex = /^#[0-9a-fA-F]{6}$/.test(String(raw.accentHex || ''))
    ? String(raw.accentHex)
    : '#B89A67';

  const keywords = Array.isArray(raw.searchKeywords)
    ? raw.searchKeywords.map((k) => String(k).trim()).filter(Boolean).slice(0, 8)
    : [name.toLowerCase(), category.toLowerCase(), 'türkiye mobilya'];

  const brandStyle = String(raw.brandStyle || 'Türkiye Pazar Stili').trim().slice(0, 70);
  const dimensionsCm = { width, depth, height, ...(mountHeight ? { mountHeight } : {}) };
  const patterns =
    archetype === 'modern_rug'
      ? RUG_PATTERNS
      : category === 'Banyo' || category === 'Aydınlatma' || category === 'Dış Cephe'
        ? HARDWARE_PATTERNS
        : EXTERNAL_PBR_PATTERNS;

  return {
    id,
    slug: slugBase,
    name,
    brandStyle,
    category,
    archetype,
    placement,
    dimensionsCm,
    polyEstimate: 12400,
    renderEngines: ['Cycles', 'EEVEE'],
    uvUnwrapped: true,
    thumbnailUrl: pickFallbackThumbnail(archetype, category),
    searchKeywords: keywords,
    roomTags: [category === 'Banyo' ? 'modern banyo' : category === 'Dış Cephe' ? 'villa teras' : 'modern salon'],
    aiSummary: String(
      raw.aiSummary ||
        `${name} — Türkiye iç mimari ve villa projeleri için 1:1 metrik ölçekte hazırlanmış Blender 3D varlığı.`,
    ).slice(0, 260),
    defaultFinishId: 'standart-kaplama',
    defaultPatternId: patterns[0].id,
    patterns,
    modelingSpec: buildDefaultModelingSpec({
      name,
      brandStyle,
      category,
      dimensionsCm,
      primaryHex,
      surfaceType: String(raw.finishLabel || 'Mimari PBR Kaplama'),
      providerLabel: 'Türkiye Web Keşfi',
    }),
    modelSource: {
      provider: 'procedural',
      license: 'MimarKatalog CAD',
    },
    sourceOrigin: 'turkish-web-discovery',
    groundingSources: sources.slice(0, 4),
    finishes: [
      {
        id: 'standart-kaplama',
        label: String(raw.finishLabel || 'Özgün Kaplama').slice(0, 32),
        materialKind:
          category === 'Banyo'
            ? 'ceramic'
            : category === 'Aydınlatma' || category === 'Dış Cephe'
              ? 'metal'
              : 'fabric',
        primaryHex,
        secondaryHex,
        accentHex,
        roughness: category === 'Banyo' ? 0.24 : category === 'Aydınlatma' ? 0.26 : 0.78,
        metalness: category === 'Aydınlatma' || category === 'Dış Cephe' ? 0.78 : 0.04,
      },
      {
        id: 'mat-antrasit',
        label: 'Mat Antrasit',
        materialKind: 'fabric',
        primaryHex: '#3A3E45',
        secondaryHex: '#23252A',
        accentHex: '#C29E60',
        roughness: 0.72,
        metalness: 0.12,
      },
    ],
  };
}

function extractJsonBlock(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return text.slice(firstBrace, lastBrace + 1);
  }
  return text.trim();
}

async function getPolyHavenModelIndex() {
  const now = Date.now();
  if (polyHavenCatalogCache && now - polyHavenCatalogCachedAt < 1000 * 60 * 30) {
    return polyHavenCatalogCache;
  }
  const resp = await fetch('https://api.polyhaven.com/assets?t=models', {
    headers: { 'User-Agent': 'MimarKatalog/2.0' },
  });
  if (!resp.ok) {
    throw new Error(`Poly Haven kataloğu alınamadı (${resp.status}).`);
  }
  polyHavenCatalogCache = (await resp.json()) as Record<
    string,
    {
      name?: string;
      categories?: string[];
      tags?: string[];
      dimensions?: number[];
      polycount?: number;
    }
  >;
  polyHavenCatalogCachedAt = now;
  return polyHavenCatalogCache;
}

async function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Guaranteed cross-origin access (CORS + CORP) for external sites (e.g. muhendislik-site.vercel.app),
  // WASM/COEP-enabled CAD apps, Three.js browsers, Blender Python scripts, and MCP tools.
  const applyOpenCorsHeaders = (req: Request, res: Response, next: () => void) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
    res.setHeader(
      'Access-Control-Expose-Headers',
      'Content-Length, Content-Disposition, X-Glb-Optimized, X-Original-Bytes, X-Optimized-Bytes',
    );
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  };

  app.use('/api', applyOpenCorsHeaders);
  app.use('/assets', applyOpenCorsHeaders);
  app.use('/llms.txt', applyOpenCorsHeaders);

  // Healthcheck & live integration capabilities probe (Railway / Render / Cloud Run / Vercel clients)
  app.get('/api/v1/health', (req: Request, res: Response) => {
    const baseUrl = getBaseUrl(req);
    res.json({
      status: 'ok',
      service: 'mimarkatalog',
      version: '2.1',
      timestamp: new Date().toISOString(),
      cors: '*',
      corp: 'cross-origin',
      counts: {
        assets: catalogAssets.length,
        pbrMaterials: TURKISH_PBR_MATERIALS.length,
        hdris: TURKISH_ARCH_HDRIS.length,
        floorplanPresets: FLOORPLAN_PRESETS.length,
        apartmentPresets: APARTMENT_PRESETS.length,
      },
      endpoints: {
        catalog: `${baseUrl}/api/v1/catalog?compact=1&limit=24`,
        categories: `${baseUrl}/api/v1/categories`,
        threeSdkMjs: `${baseUrl}/api/v1/three/sdk.mjs`,
        threeSdkTs: `${baseUrl}/api/v1/three/sdk.ts`,
        materials: `${baseUrl}/api/v1/materials`,
        hdris: `${baseUrl}/api/v1/hdris`,
        floorplanPresets: `${baseUrl}/api/v1/floorplan/presets`,
        apartmentPresets: `${baseUrl}/api/v1/apartment/presets`,
        systemRegistryMd: `${baseUrl}/api/v1/system-registry.md`,
        docsIndex: `${baseUrl}/api/v1/docs/readme`,
      },
    });
  });

  // Lightweight category / subCategory / placement / provider tree for external filter UIs (~3 KB)
  app.get('/api/v1/categories', (_req: Request, res: Response) => {
    const categoryMap = new Map<string, { count: number; subCategories: Map<string, number> }>();
    const placementCounts: Record<string, number> = {};
    const providerCounts: Record<string, number> = {};

    for (const item of catalogAssets) {
      let entry = categoryMap.get(item.category);
      if (!entry) {
        entry = { count: 0, subCategories: new Map() };
        categoryMap.set(item.category, entry);
      }
      entry.count += 1;
      const sub = item.subCategory || 'Genel';
      entry.subCategories.set(sub, (entry.subCategories.get(sub) || 0) + 1);

      const placement = item.placement || 'floor';
      placementCounts[placement] = (placementCounts[placement] || 0) + 1;

      const provider = item.modelSource?.provider || 'procedural';
      providerCounts[provider] = (providerCounts[provider] || 0) + 1;
    }

    const categories = Array.from(categoryMap.entries())
      .map(([name, info]) => ({
        name,
        count: info.count,
        subCategories: Array.from(info.subCategories.entries())
          .map(([subName, count]) => ({ name: subName, count }))
          .sort((a, b) => b.count - a.count),
      }))
      .sort((a, b) => b.count - a.count);

    res.json({
      totalCatalog: catalogAssets.length,
      categories,
      placements: placementCounts,
      providers: providerCounts,
    });
  });

  // Serve project Markdown documentation directly over HTTP for autonomous AI agents
  const DOCS_FILE_MAP: Record<string, string> = {
    readme: 'README.md',
    architecture: 'ARCHITECTURE.md',
    'ai-model-fetch-guide': 'AI_MODEL_FETCH_GUIDE.md',
    'muhendislik-site-integration': 'MUHENDISLIK_SITE_INTEGRATION.md',
    master: 'MASTER.md',
  };

  app.get('/api/v1/docs/:name', async (req: Request, res: Response) => {
    const key = String(req.params.name || '')
      .toLowerCase()
      .replace(/\.md$/i, '');
    const fileName = DOCS_FILE_MAP[key];
    if (!fileName) {
      res.status(404).json({
        error: `Doküman bulunamadı: ${req.params.name}`,
        availableDocs: Object.keys(DOCS_FILE_MAP),
      });
      return;
    }
    try {
      const content = await fs.readFile(path.resolve(__dirname, fileName), 'utf-8');
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
      res.send(content);
    } catch {
      res.status(404).json({ error: `${fileName} diskte bulunamadı.` });
    }
  });

  // Persistent MASTER.md project instructions (read/written directly to workspace root /MASTER.md)
  const masterInstructionsPath = path.resolve(__dirname, 'MASTER.md');

  app.get('/api/v1/master-instructions', async (_req: Request, res: Response) => {
    try {
      const content = await fs.readFile(masterInstructionsPath, 'utf-8');
      const stat = await fs.stat(masterInstructionsPath);
      res.json({
        filename: 'MASTER.md',
        content,
        updatedAt: stat.mtime.toISOString(),
      });
    } catch {
      res.status(404).json({ error: 'MASTER.md dosyası bulunamadı.' });
    }
  });

  app.put('/api/v1/master-instructions', async (req: Request, res: Response) => {
    const content = typeof req.body?.content === 'string' ? req.body.content : null;
    if (content === null || content.trim().length < 10) {
      res.status(400).json({ error: 'Geçerli bir talimat içeriği (en az 10 karakter) girilmelidir.' });
      return;
    }
    if (content.length > 200_000) {
      res.status(413).json({ error: 'Talimat dosyası 200 KB sınırını aşamaz.' });
      return;
    }
    try {
      await fs.writeFile(masterInstructionsPath, content, 'utf-8');
      const stat = await fs.stat(masterInstructionsPath);
      res.json({
        filename: 'MASTER.md',
        content,
        updatedAt: stat.mtime.toISOString(),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'MASTER.md kaydedilemedi.';
      res.status(500).json({ error: msg });
    }
  });

  // Persistent living System Knowledge Base (workspace root /SYSTEM_KNOWLEDGE_BASE.json)
  const knowledgeBasePath = path.resolve(__dirname, 'SYSTEM_KNOWLEDGE_BASE.json');

  async function readKnowledgeStore(): Promise<PersistentKnowledgeStore> {
    try {
      const raw = await fs.readFile(knowledgeBasePath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistentKnowledgeStore>;
      if (parsed && Array.isArray(parsed.entries)) {
        return {
          schemaVersion: String(parsed.schemaVersion || '1.0'),
          lastUpdatedAt: String(parsed.lastUpdatedAt || new Date().toISOString()),
          maintenanceProtocolVersion: String(parsed.maintenanceProtocolVersion || '1.0'),
          entries: parsed.entries,
        };
      }
    } catch {
      // Fall back to default seeded store if file missing or unreadable
    }
    return {
      ...DEFAULT_PERSISTENT_KNOWLEDGE_STORE,
      entries: [...DEFAULT_PERSISTENT_KNOWLEDGE_STORE.entries],
    };
  }

  async function writeKnowledgeStore(store: PersistentKnowledgeStore): Promise<PersistentKnowledgeStore> {
    const updated: PersistentKnowledgeStore = {
      ...store,
      lastUpdatedAt: new Date().toISOString(),
    };
    await fs.writeFile(knowledgeBasePath, JSON.stringify(updated, null, 2) + '\n', 'utf-8');
    return updated;
  }

  app.get('/api/v1/system-registry', async (_req: Request, res: Response) => {
    const store = await readKnowledgeStore();
    res.json(buildSystemKnowledgeSnapshot(catalogAssets, store));
  });

  app.get('/api/v1/system-registry.md', async (req: Request, res: Response) => {
    const store = await readKnowledgeStore();
    const snapshot = buildSystemKnowledgeSnapshot(catalogAssets, store);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', 'inline; filename="mimarkatalog-system-knowledge.md"');
    res.send(renderSystemKnowledgeMarkdown(snapshot, getBaseUrl(req)));
  });

  app.post('/api/v1/system-registry/entries', async (req: Request, res: Response) => {
    const entry = sanitizeKnowledgeEntry(req.body || {});
    if (!entry) {
      res.status(400).json({
        error: 'Geçerli bir başlık (en az 3 karakter) ve özet (en az 5 karakter) girilmelidir.',
      });
      return;
    }
    try {
      const store = await readKnowledgeStore();
      const filtered = store.entries.filter((e) => e.id !== entry.id);
      const saved = await writeKnowledgeStore({
        ...store,
        entries: [entry, ...filtered],
      });
      res.status(201).json({
        entry,
        snapshot: buildSystemKnowledgeSnapshot(catalogAssets, saved),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Bilgi havuzu kaydı yazılamadı.';
      res.status(500).json({ error: msg });
    }
  });

  app.put('/api/v1/system-registry/entries/:id', async (req: Request, res: Response) => {
    const targetId = String(req.params.id || '').trim();
    try {
      const store = await readKnowledgeStore();
      const existing = store.entries.find((e) => e.id === targetId);
      if (!existing) {
        res.status(404).json({ error: `Bilgi havuzu kaydı bulunamadı: ${targetId}` });
        return;
      }
      const merged = sanitizeKnowledgeEntry({
        ...existing,
        ...(req.body || {}),
        id: existing.id,
      });
      if (!merged) {
        res.status(400).json({ error: 'Güncellenen kayıt alanları geçersiz.' });
        return;
      }
      const saved = await writeKnowledgeStore({
        ...store,
        entries: store.entries.map((e) => (e.id === existing.id ? merged : e)),
      });
      res.json({
        entry: merged,
        snapshot: buildSystemKnowledgeSnapshot(catalogAssets, saved),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Bilgi havuzu kaydı güncellenemedi.';
      res.status(500).json({ error: msg });
    }
  });

  app.delete('/api/v1/system-registry/entries/:id', async (req: Request, res: Response) => {
    const targetId = String(req.params.id || '').trim();
    try {
      const store = await readKnowledgeStore();
      const exists = store.entries.some((e) => e.id === targetId);
      if (!exists) {
        res.status(404).json({ error: `Bilgi havuzu kaydı bulunamadı: ${targetId}` });
        return;
      }
      const saved = await writeKnowledgeStore({
        ...store,
        entries: store.entries.filter((e) => e.id !== targetId),
      });
      res.json({
        deletedId: targetId,
        snapshot: buildSystemKnowledgeSnapshot(catalogAssets, saved),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Bilgi havuzu kaydı silinemedi.';
      res.status(500).json({ error: msg });
    }
  });

  // Machine-readable AI / Blender MCP discovery file
  app.get('/llms.txt', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(generateLlmsTxt(getBaseUrl(req), catalogAssets));
  });

  // Poly Haven GLTF URI-Rewriting Resolver: rewrites relative buffer/texture URIs to exact dl.polyhaven.org URLs (ZERO 404s!)
  app.get('/api/v1/polyhaven/:id/model.gltf', async (req: Request, res: Response) => {
    const phId = String(req.params.id || '').trim();
    if (!/^[a-zA-Z0-9_-]{2,80}$/.test(phId)) {
      res.status(400).json({ error: 'Geçersiz Poly Haven varlık kimliği.' });
      return;
    }

    const cached = polyHavenGltfCache.get(phId);
    if (cached) {
      res.setHeader('Content-Type', 'model/gltf+json; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(cached);
      return;
    }

    try {
      const filesRes = await fetch(`https://api.polyhaven.com/files/${encodeURIComponent(phId)}`, {
        headers: { 'User-Agent': 'MimarKatalog/2.0' },
      });
      if (!filesRes.ok) {
        res.status(404).json({ error: `Poly Haven '${phId}' dosyaları bulunamadı.` });
        return;
      }
      const filesJson = (await filesRes.json()) as {
        gltf?: Record<
          string,
          {
            gltf?: {
              url?: string;
              include?: Record<string, { url?: string }>;
            };
          }
        >;
      };

      const gltfVariant =
        filesJson.gltf?.['1k']?.gltf ??
        filesJson.gltf?.['2k']?.gltf ??
        Object.values(filesJson.gltf ?? {})[0]?.gltf;

      if (!gltfVariant?.url) {
        res.status(404).json({ error: `Poly Haven '${phId}' için glTF dosyası mevcut değil.` });
        return;
      }

      const gltfResp = await fetch(gltfVariant.url, {
        headers: { 'User-Agent': 'MimarKatalog/2.0' },
      });
      if (!gltfResp.ok) {
        res.status(502).json({ error: 'Poly Haven glTF dosyası indirilemedi.' });
        return;
      }

      const gltfDoc = (await gltfResp.json()) as {
        buffers?: Array<{ uri?: string }>;
        images?: Array<{ uri?: string }>;
      };
      const includeMap = gltfVariant.include ?? {};

      // Build lookup by exact relative path AND by basename
      const resolveUri = (uri: string | undefined): string | undefined => {
        if (!uri || /^https?:\/\/|^data:/i.test(uri)) return uri;
        if (includeMap[uri]?.url) return includeMap[uri].url;
        const baseName = uri.split('/').pop() || uri;
        for (const [k, v] of Object.entries(includeMap)) {
          if (k === uri || k.endsWith('/' + baseName) || k === baseName) {
            if (v?.url) return v.url;
          }
        }
        return uri;
      };

      if (Array.isArray(gltfDoc.buffers)) {
        for (const buf of gltfDoc.buffers) {
          buf.uri = resolveUri(buf.uri);
        }
      }
      if (Array.isArray(gltfDoc.images)) {
        for (const img of gltfDoc.images) {
          img.uri = resolveUri(img.uri);
        }
      }

      const serialized = JSON.stringify(gltfDoc);
      polyHavenGltfCache.set(phId, serialized);
      res.setHeader('Content-Type', 'model/gltf+json; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(serialized);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Poly Haven glTF çözümlenirken hata oluştu.';
      res.status(502).json({ error: msg });
    }
  });

  // Server-side automatic GLB texture optimizer + CORS-guaranteed disk cache for ALL ABO / HF / Khronos / Poly Haven models.
  // Never 302-redirects to origins that omit `Access-Control-Allow-Origin: *` (such as Amazon S3 ABO).
  const GLB_CACHE_DIR = path.join(os.tmpdir(), 'mimarkatalog-glb-cache');
  const GLB_OPTIMIZE_THRESHOLD_BYTES = 4 * 1024 * 1024;
  const smallGlbRedirectCache = new Map<string, string>();
  const glbOptimizeInFlight = new Map<
    string,
    Promise<{ filePath: string; originalBytes: number; optimizedBytes: number } | null>
  >();
  const polyHavenGlbInFlight = new Map<string, Promise<string | null>>();
  let glbCacheDirReady = false;

  async function ensureGlbCacheDir(): Promise<void> {
    if (glbCacheDirReady) return;
    await fs.mkdir(GLB_CACHE_DIR, { recursive: true });
    glbCacheDirReady = true;
  }

  async function servePolyHavenSelfContainedGlb(res: Response, phId: string): Promise<void> {
    if (!/^[a-zA-Z0-9_-]{2,80}$/.test(phId)) {
      res.status(400).json({ error: 'Geçersiz Poly Haven varlık kimliği.' });
      return;
    }
    const safeId = phId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const cachedFilePath = path.join(GLB_CACHE_DIR, `ph_packed_v1_${safeId}.glb`);

    try {
      const stat = await fs.stat(cachedFilePath);
      if (stat.isFile() && stat.size > 200) {
        res.setHeader('Content-Type', 'model/gltf-binary');
        res.setHeader('Content-Length', String(stat.size));
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('X-MimarKatalog-Source', 'polyhaven-packed-glb-cache');
        res.setHeader('Content-Disposition', `inline; filename="${safeId}.glb"`);
        res.sendFile(cachedFilePath);
        return;
      }
    } catch {
      // Cache miss
    }

    let job = polyHavenGlbInFlight.get(safeId);
    if (!job) {
      job = (async () => {
        try {
          await ensureGlbCacheDir();
          const filesRes = await fetch(`https://api.polyhaven.com/files/${encodeURIComponent(phId)}`, {
            headers: { 'User-Agent': 'MimarKatalog/2.0' },
            signal: AbortSignal.timeout(15000),
          });
          if (!filesRes.ok) return null;
          const filesJson = (await filesRes.json()) as {
            gltf?: Record<
              string,
              {
                gltf?: {
                  url?: string;
                  include?: Record<string, { url?: string }>;
                };
              }
            >;
          };
          const gltfVariant =
            filesJson.gltf?.['1k']?.gltf ??
            filesJson.gltf?.['2k']?.gltf ??
            Object.values(filesJson.gltf ?? {})[0]?.gltf;
          if (!gltfVariant?.url) return null;

          const gltfResp = await fetch(gltfVariant.url, {
            headers: { 'User-Agent': 'MimarKatalog/2.0' },
            signal: AbortSignal.timeout(20000),
          });
          if (!gltfResp.ok) return null;

          const gltfDoc = (await gltfResp.json()) as Record<string, unknown>;
          const includeMap = gltfVariant.include ?? {};
          const resolveUri = (uri: string): string => {
            if (/^https?:\/\//i.test(uri)) return uri;
            if (includeMap[uri]?.url) return includeMap[uri].url!;
            const baseName = uri.split('/').pop() || uri;
            for (const [k, v] of Object.entries(includeMap)) {
              if ((k === uri || k.endsWith('/' + baseName) || k === baseName) && v?.url) {
                return v.url;
              }
            }
            return new URL(uri, gltfVariant.url!).toString();
          };

          const glbBuf = await packGltfJsonWithResourcesToGlb(gltfDoc, async (uri) => {
            const targetUrl = resolveUri(uri);
            const r = await fetch(targetUrl, {
              headers: { 'User-Agent': 'MimarKatalog/2.0' },
              signal: AbortSignal.timeout(25000),
            });
            if (!r.ok) {
              throw new Error(`Poly Haven resource ${r.status}: ${targetUrl}`);
            }
            return {
              bytes: Buffer.from(await r.arrayBuffer()),
              mimeType: r.headers.get('content-type')?.split(';')[0] || undefined,
            };
          });

          const tmpPath = `${cachedFilePath}.${Date.now()}.tmp`;
          await fs.writeFile(tmpPath, glbBuf);
          await fs.rename(tmpPath, cachedFilePath);
          return cachedFilePath;
        } catch {
          return null;
        } finally {
          polyHavenGlbInFlight.delete(safeId);
        }
      })();
      polyHavenGlbInFlight.set(safeId, job);
    }

    const donePath = await job;
    if (donePath) {
      const stat = await fs.stat(donePath);
      res.setHeader('Content-Type', 'model/gltf-binary');
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-MimarKatalog-Source', 'polyhaven-packed-glb');
      res.setHeader('Content-Disposition', `inline; filename="${safeId}.glb"`);
      res.sendFile(donePath);
      return;
    }

    res.status(502).json({ error: `Poly Haven '${phId}' modeli ikili .GLB olarak paketlenemedi.` });
  }

  app.get('/api/v1/polyhaven/:id/model.glb', async (req: Request, res: Response) => {
    const phId = String(req.params.id || '').trim();
    await servePolyHavenSelfContainedGlb(res, phId);
  });

  async function serveOptimizedExternalGlb(
    res: Response,
    cacheKey: string,
    upstreamUrl: string,
    opts: { requireCorsProxy?: boolean } = {},
  ): Promise<void> {
    const safeKey = cacheKey.replace(/[^a-zA-Z0-9_-]/g, '_');
    const cachedFilePath = path.join(GLB_CACHE_DIR, `v2_${safeKey}.glb`);

    // 1. Fast hit: already cached on disk (guaranteed CORS=* and Content-Type: model/gltf-binary)
    try {
      const stat = await fs.stat(cachedFilePath);
      if (stat.isFile() && stat.size > 100) {
        res.setHeader('Content-Type', 'model/gltf-binary');
        res.setHeader('Content-Length', String(stat.size));
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('X-Glb-Optimized', 'cache');
        res.sendFile(cachedFilePath);
        return;
      }
    } catch {
      // Cache miss
    }

    // 2. Fast hit: already verified compact + CORS=* CDN origin (only when proxy isn't forced)
    if (!opts.requireCorsProxy && smallGlbRedirectCache.has(safeKey)) {
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.redirect(302, upstreamUrl);
      return;
    }

    // 3. Probe upstream size & CORS header via lightweight HEAD
    if (!opts.requireCorsProxy) {
      try {
        const headResp = await fetch(upstreamUrl, {
          method: 'HEAD',
          redirect: 'follow',
          signal: AbortSignal.timeout(6000),
        });
        if (headResp.ok) {
          const len = Number(
            headResp.headers.get('content-length') || headResp.headers.get('x-linked-size') || 0,
          );
          const corsHeader = headResp.headers.get('access-control-allow-origin');
          const hasCorsWildcard = corsHeader === '*';
          if (hasCorsWildcard && len > 0 && len <= GLB_OPTIMIZE_THRESHOLD_BYTES) {
            smallGlbRedirectCache.set(safeKey, upstreamUrl);
            res.setHeader('Cache-Control', 'public, max-age=86400');
            res.redirect(302, upstreamUrl);
            return;
          }
        }
      } catch {
        // Proceed to fetch/cache below
      }
    }

    // 4. Download, optionally optimize (>4 MB), cache to disk & serve with guaranteed CORS=*
    let job = glbOptimizeInFlight.get(safeKey);
    if (!job) {
      job = (async () => {
        try {
          await ensureGlbCacheDir();
          const resp = await fetch(upstreamUrl, {
            redirect: 'follow',
            signal: AbortSignal.timeout(45000),
          });
          if (!resp.ok) return null;
          const rawBuf = Buffer.from(await resp.arrayBuffer());
          const corsOk = resp.headers.get('access-control-allow-origin') === '*';

          let finalBuf: Buffer = rawBuf;
          let originalBytes = rawBuf.byteLength;
          if (rawBuf.byteLength > GLB_OPTIMIZE_THRESHOLD_BYTES) {
            const optimized = await optimizeGlbBuffer(rawBuf, {
              skipThresholdBytes: GLB_OPTIMIZE_THRESHOLD_BYTES,
            });
            finalBuf = optimized.buffer;
            originalBytes = optimized.originalBytes;
          } else if (!opts.requireCorsProxy && corsOk) {
            smallGlbRedirectCache.set(safeKey, upstreamUrl);
          }

          const tmpPath = `${cachedFilePath}.${Date.now()}.tmp`;
          await fs.writeFile(tmpPath, finalBuf);
          await fs.rename(tmpPath, cachedFilePath);
          return {
            filePath: cachedFilePath,
            originalBytes,
            optimizedBytes: finalBuf.byteLength,
          };
        } catch {
          return null;
        } finally {
          glbOptimizeInFlight.delete(safeKey);
        }
      })();
      glbOptimizeInFlight.set(safeKey, job);
    }

    const done = await job;
    if (done) {
      res.setHeader('Content-Type', 'model/gltf-binary');
      res.setHeader('Content-Length', String(done.optimizedBytes));
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-Glb-Optimized', done.optimizedBytes < done.originalBytes ? 'true' : 'proxied');
      res.setHeader('X-Original-Bytes', String(done.originalBytes));
      res.setHeader('X-Optimized-Bytes', String(done.optimizedBytes));
      res.sendFile(done.filePath);
      return;
    }

    res.status(502).json({ error: 'Harici 3D GLB modeli upstream sunucudan alınamadı.' });
  }

  // Amazon Berkeley Objects (CC BY 4.0) binary .GLB — always CORS-proxied because S3 omits ACAO headers!
  app.get('/api/v1/abo/glb/:dir/:filename', async (req: Request, res: Response) => {
    const dir = String(req.params.dir || '').trim();
    const filename = String(req.params.filename || '').trim();
    if (!/^[0-9a-zA-Z]$/.test(dir) || !/^[A-Z0-9_-]{4,28}\.glb$/i.test(filename)) {
      res.status(400).json({ error: 'Geçersiz 3D GLB varlık yolu.' });
      return;
    }

    const upstreamUrl = `https://amazon-berkeley-objects.s3.amazonaws.com/3dmodels/original/${dir}/${filename}`;
    await serveOptimizedExternalGlb(res, `abo_${dir}_${filename}`, upstreamUrl, {
      requireCorsProxy: true,
    });
  });

  // Hugging Face (NVIDIA USDCraft / SimReady / Objaverse-Clean) — auto-optimizes heavy >4 MB assets
  const ALLOWED_HF_REPOS = new Set(['usdcraft-glb', 'simready-glb', 'objaverse-clean-glb']);
  app.get('/api/v1/hf/glb/:repo/:id', async (req: Request, res: Response) => {
    const repo = String(req.params.repo || '').trim();
    const assetId = String(req.params.id || '').trim();
    if (!ALLOWED_HF_REPOS.has(repo) || !/^[a-zA-Z0-9_-]{2,96}$/.test(assetId)) {
      res.status(400).json({ error: 'Geçersiz hazır 3D model yolu.' });
      return;
    }

    const upstreamUrl = `https://huggingface.co/datasets/codepawl/${repo}/resolve/main/engine/${assetId}/${assetId}.glb`;
    await serveOptimizedExternalGlb(res, `hf_${repo}_${assetId}`, upstreamUrl, {
      requireCorsProxy: true,
    });
  });

  // Khronos glTF-Sample-Assets — auto-optimizes heavy >4 MB sample GLBs
  app.get('/api/v1/khronos/glb/:model', async (req: Request, res: Response) => {
    const model = String(req.params.model || '').trim();
    if (!/^[a-zA-Z0-9_-]{2,80}$/.test(model)) {
      res.status(400).json({ error: 'Geçersiz Khronos 3D model adı.' });
      return;
    }

    const upstreamUrl = `https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/${model}/glTF-Binary/${model}.glb`;
    await serveOptimizedExternalGlb(res, `khronos_${model}`, upstreamUrl, {
      requireCorsProxy: true,
    });
  });

  // Live search across ALL 522+ Poly Haven CC0 Blender 3D models (supports Turkish & English keywords!)
  app.get('/api/v1/polyhaven/search', async (req: Request, res: Response) => {
    const rawQ = String(req.query.q || '').trim();
    const limit = Math.max(1, Math.min(48, Number(req.query.limit) || 24));
    try {
      const all = await getPolyHavenModelIndex();
      const normQ = normalizeTurkish(rawQ);
      const rawTokens = normQ ? normQ.split(/\s+/).filter(Boolean) : [];
      const expandedGroups = rawTokens.map((tok) => {
        const mapped = TURKISH_TO_POLYHAVEN_TERMS[tok];
        return mapped ? [tok, ...mapped] : [tok];
      });

      const entries = Object.entries(all);
      const filtered = entries.filter(([id, info]) => {
        const cats = (info.categories || []).join(' ').toLowerCase();
        const tags = (info.tags || []).join(' ').toLowerCase();
        const name = (info.name || id).toLowerCase();
        const blob = `${id.toLowerCase()} ${name} ${cats} ${tags}`;

        if (expandedGroups.length === 0) {
          // Default view: clean architectural/furniture/lighting/decor/plant models
          return /furniture|seating|lighting|table|shelves|potted|vase|wall decoration|bed/.test(cats);
        }
        return expandedGroups.every((group) => group.some((term) => blob.includes(term)));
      });

      const results: PolyHavenSearchItem[] = filtered.slice(0, limit).map(([id, info]) => {
        const dims = info.dimensions || [800, 800, 800];
        return {
          id,
          name: info.name || id,
          categories: info.categories || [],
          tags: (info.tags || []).slice(0, 8),
          dimensionsCm: {
            width: Math.max(5, Math.round((dims[0] || 800) / 10)),
            depth: Math.max(5, Math.round((dims[1] || 800) / 10)),
            height: Math.max(5, Math.round((dims[2] || 800) / 10)),
          },
          polyEstimate: Number(info.polycount) || 8500,
          thumbnailUrl: `https://cdn.polyhaven.com/asset_img/primary/${id}.png?height=512`,
          gltfUrl: `/api/v1/polyhaven/${id}/model.gltf`,
          blendUrl: `https://dl.polyhaven.org/file/ph-assets/Models/blend/2k/${id}/${id}_2k.blend`,
        };
      });

      res.json({
        query: rawQ,
        totalPool: entries.length,
        matchedCount: filtered.length,
        items: results,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Poly Haven havuzu sorgulanamadı.';
      res.status(502).json({ error: msg });
    }
  });

  // Native Blender 5.3 (Python 3.13) N-Panel Add-on (.py)
  app.get('/api/v1/blender-addon', (req: Request, res: Response) => {
    const script = generateBlender53AddonScript(getBaseUrl(req));
    res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="mimarkatalog_blender53_addon.py"',
    );
    res.send(script);
  });

  // Blender 5.3 Spatial QA Validator (.py) — detects wall penetration, floating objects, blocked door swing, <70cm passages & blocked cameras
  app.get('/api/v1/spatial-qa/blender-script', (req: Request, res: Response) => {
    const parseOptNum = (v: unknown): number | undefined => {
      if (v === undefined || v === null || v === '') return undefined;
      const n = Number(v);
      return Number.isFinite(n) ? n : undefined;
    };
    const script = generateBlender53SpatialQaScript({
      minPassageCm: parseOptNum(req.query.minPassageCm),
      wallToleranceCm: parseOptNum(req.query.wallToleranceCm),
      floorToleranceCm: parseOptNum(req.query.floorToleranceCm),
      cameraClearanceCm: parseOptNum(req.query.cameraClearanceCm),
      doorSwingAngleDeg: parseOptNum(req.query.doorSwingAngleDeg),
      includeVisualMarkers: req.query.markers !== 'false',
      autoFixSafeIssues: req.query.autoFix === 'true',
    });
    res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="mimarkatalog_spatial_qa.py"',
    );
    res.send(script);
  });

  // POST /api/v1/spatial-qa/repair-plan — parses Blender Spatial QA JSON report and returns single-turn AI prompt + executable Blender 5.3 patch script
  app.post('/api/v1/spatial-qa/repair-plan', (req: Request, res: Response) => {
    const rawInput =
      typeof req.body?.rawReport === 'string'
        ? req.body.rawReport
        : typeof req.body?.reportJson === 'string'
          ? req.body.reportJson
          : req.body?.report
            ? JSON.stringify(req.body.report)
            : typeof req.body === 'object' && Array.isArray(req.body?.issues)
              ? JSON.stringify(req.body)
              : '';

    const { report, error } = parseSpatialQaReportJson(rawInput);
    if (!report || error) {
      res.status(400).json({ error: error || 'Geçersiz Spatial QA raporu.' });
      return;
    }

    res.json({
      passed: report.passed,
      summary: report.summary,
      sceneStats: report.scene_stats,
      issues: report.issues,
      aiRepairPrompt: generateAiRepairPromptFromReport(report),
      blenderFixScript: generateBlenderAutoFixScriptFromReport(report),
    });
  });

  // =========================================================================
  // JSON KAT PLANI -> 3D YAPI KABUĞU DERLEYİCİSİ v2.0 (Blender 5.3 Zero-Boolean)
  // =========================================================================
  function resolveIncomingFloorplan(body: unknown): {
    plan: FloorplanSchemaInput | null;
    error: string | null;
    autoHealRequested: boolean;
  } {
    if (typeof body === 'string') {
      const parsed = parseFloorplanJson(body);
      return { ...parsed, autoHealRequested: false };
    }
    if (body && typeof body === 'object') {
      const rec = body as Record<string, unknown>;
      const autoHealRequested = rec.autoHeal === true || rec.autoHeal === '1' || rec.autoHeal === 'true';
      if (typeof rec.rawJson === 'string') {
        const parsed = parseFloorplanJson(rec.rawJson);
        return { ...parsed, autoHealRequested };
      }
      if (typeof rec.planJson === 'string') {
        const parsed = parseFloorplanJson(rec.planJson);
        return { ...parsed, autoHealRequested };
      }
      if (rec.plan && typeof rec.plan === 'object') {
        const parsed = parseFloorplanJson(JSON.stringify(rec.plan));
        return { ...parsed, autoHealRequested };
      }
      if (Array.isArray(rec.stories) || Array.isArray(rec.rooms) || Array.isArray(rec.walls)) {
        const parsed = parseFloorplanJson(JSON.stringify(rec));
        return { ...parsed, autoHealRequested };
      }
    }
    return {
      plan: null,
      error:
        'Geçerli bir kat planı JSON gövdesi (`rooms`, `walls`+`rooms`, çok katlı `stories` dizisi veya `plan` alanı) gereklidir.',
      autoHealRequested: false,
    };
  }

  function isAutoHealQueryEnabled(req: Request, bodyFlag: boolean): boolean {
    const q = String(req.query.autoHeal || '').toLowerCase();
    return bodyFlag || q === '1' || q === 'true' || q === 'yes';
  }

  app.get('/api/v1/floorplan/presets', (req: Request, res: Response) => {
    const baseUrl = getBaseUrl(req);
    res.json({
      schemaVersion: '2.0',
      units: 'cm',
      compileEndpoint: `${baseUrl}/api/v1/floorplan/compile`,
      validateEndpoint: `${baseUrl}/api/v1/floorplan/validate`,
      healEndpoint: `${baseUrl}/api/v1/floorplan/heal`,
      aiSystemPrompt: generateFloorplanAiSystemPrompt(baseUrl),
      presets: FLOORPLAN_PRESETS.map((p) => ({
        id: p.id,
        label: p.label,
        subtitle: p.subtitle,
        areaBadge: p.areaBadge,
        storyBadge: p.storyBadge,
        blenderScriptUrl: `${baseUrl}/api/v1/floorplan/presets/${p.id}/blender-script`,
        plan: p.plan,
      })),
    });
  });

  app.get('/api/v1/floorplan/presets/:id/blender-script', (req: Request, res: Response) => {
    const preset = FLOORPLAN_PRESETS.find((p) => p.id === req.params.id);
    if (!preset) {
      res.status(404).send('# Hata: Kat planı şablonu bulunamadı.');
      return;
    }
    const compiled = compileFloorplanGeometry(preset.plan);
    const script = generateBlender53ShellScript(compiled);
    res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="mimarkatalog_shell_${preset.id}.py"`,
    );
    res.send(script);
  });

  app.get('/api/v1/floorplan/presets/:id/model.glb', async (req: Request, res: Response) => {
    const preset = FLOORPLAN_PRESETS.find((p) => p.id === req.params.id);
    if (!preset) {
      res.status(404).json({ error: 'Kat planı şablonu bulunamadı.' });
      return;
    }
    try {
      const compiled = compileFloorplanGeometry(preset.plan);
      const { glbBuffer } = await compileFloorplanToThreeGlb(compiled);
      res.setHeader('Content-Type', 'model/gltf-binary');
      res.setHeader('Content-Length', String(glbBuffer.byteLength));
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.setHeader('Content-Disposition', `inline; filename="mimarkatalog_shell_${preset.id}.glb"`);
      res.send(glbBuffer);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'GLB derleme hatası.' });
    }
  });

  app.get('/api/v1/floorplan/presets/:id/three-scene', (req: Request, res: Response) => {
    const preset = FLOORPLAN_PRESETS.find((p) => p.id === req.params.id);
    if (!preset) {
      res.status(404).json({ error: 'Kat planı şablonu bulunamadı.' });
      return;
    }
    const baseUrl = getBaseUrl(req);
    const compiled = compileFloorplanGeometry(preset.plan);
    const descriptor = buildFloorplanThreeSceneDescriptor(compiled);
    res.json({
      ...descriptor,
      glbUrl: `${baseUrl}/api/v1/floorplan/presets/${preset.id}/model.glb`,
      sdkImportUrl: `${baseUrl}/api/v1/three/sdk.mjs`,
    });
  });

  app.post('/api/v1/floorplan/heal', (req: Request, res: Response) => {
    const { plan, error } = resolveIncomingFloorplan(req.body);
    if (!plan || error) {
      res.status(400).json({ valid: false, error: error || 'Geçersiz kat planı JSON.' });
      return;
    }
    const healed = healFloorplanInput(plan);
    const compiled = compileFloorplanGeometry(healed.healedPlan);
    res.status(compiled.valid ? 200 : 422).json({
      valid: compiled.valid,
      hadChanges: healed.hadChanges,
      fixesApplied: healed.fixesApplied,
      healedPlan: healed.healedPlan,
      projectName: compiled.projectName,
      storyCount: compiled.stories.length,
      diagnostics: compiled.diagnostics,
      metrics: compiled.metrics,
    });
  });

  app.post('/api/v1/floorplan/validate', (req: Request, res: Response) => {
    const { plan, error, autoHealRequested } = resolveIncomingFloorplan(req.body);
    if (!plan || error) {
      res.status(400).json({ valid: false, error: error || 'Geçersiz kat planı JSON.' });
      return;
    }
    const useHeal = isAutoHealQueryEnabled(req, autoHealRequested);
    const healResult = useHeal ? healFloorplanInput(plan) : null;
    const effectivePlan = healResult ? healResult.healedPlan : plan;
    const compiled = compileFloorplanGeometry(effectivePlan);
    res.status(compiled.valid ? 200 : 422).json({
      valid: compiled.valid,
      autoHealed: Boolean(healResult?.hadChanges),
      fixesApplied: healResult?.fixesApplied ?? [],
      projectName: compiled.projectName,
      storyIndex: compiled.storyIndex,
      storyCount: compiled.stories.length,
      ceilingHeightCm: compiled.ceilingHeightCm,
      diagnostics: compiled.diagnostics,
      metrics: compiled.metrics,
      stories: compiled.stories.map((s) => ({
        storyIndex: s.storyIndex,
        storyName: s.name,
        floorElevationCm: s.floorElevationCm,
        ceilingHeightCm: s.ceilingHeightCm,
        roomsCount: s.rooms.length,
        wallsCount: s.walls.length,
        columnsCount: s.columns.length,
        balconiesCount: s.balconies.length,
        stairsCount: s.stairs.length,
        slabVoidsCount: s.slabVoids.length,
        spotLightsCount: s.rooms.reduce((sum, r) => sum + (r.droppedCeiling?.spotPositionsCm.length ?? 0), 0),
        camerasCount: s.cameras.length,
      })),
      rooms: compiled.rooms.map((r) => ({
        id: r.id,
        name: r.name,
        areaM2: r.areaM2,
        centroidCm: r.centroidCm,
        baseboardSegments: r.baseboardRuns.length,
        curtainPelmets: r.curtainPelmets.length,
        hasDroppedCeiling: r.droppedCeiling !== null,
      })),
      walls: compiled.walls.map((w) => ({
        id: w.id,
        kind: w.kind,
        thicknessCm: w.thicknessCm,
        trimmedLengthCm: w.trimmedLengthCm,
        inwardSign: w.inwardSign,
        openingsCount: w.openings.length,
        solidBoxesCount: w.solidBoxes.length,
      })),
    });
  });

  app.post('/api/v1/floorplan/compile', (req: Request, res: Response) => {
    const { plan, error, autoHealRequested } = resolveIncomingFloorplan(req.body);
    if (!plan || error) {
      res.status(400).json({ valid: false, error: error || 'Geçersiz kat planı JSON.' });
      return;
    }
    const useHeal = isAutoHealQueryEnabled(req, autoHealRequested);
    const healResult = useHeal ? healFloorplanInput(plan) : null;
    const effectivePlan = healResult ? healResult.healedPlan : plan;
    const compiled = compileFloorplanGeometry(effectivePlan);
    if (!compiled.valid) {
      res.status(422).json({
        valid: false,
        autoHealed: Boolean(healResult?.hadChanges),
        fixesApplied: healResult?.fixesApplied ?? [],
        error: 'Kat planında kritik geometri hataları bulundu; `?autoHeal=1` ile otomatik onarmayı deneyebilir veya diagnostics listesini düzeltebilirsiniz.',
        diagnostics: compiled.diagnostics,
        metrics: compiled.metrics,
      });
      return;
    }

    const script = generateBlender53ShellScript(compiled);
    const wantsPython =
      req.query.format === 'python' ||
      req.query.format === 'py' ||
      (req.headers.accept || '').includes('text/x-python');

    if (wantsPython) {
      res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="mimarkatalog_shell_${compiled.projectName.toLowerCase()}.py"`,
      );
      res.send(script);
      return;
    }

    res.json({
      valid: true,
      autoHealed: Boolean(healResult?.hadChanges),
      fixesApplied: healResult?.fixesApplied ?? [],
      projectName: compiled.projectName,
      storyIndex: compiled.storyIndex,
      storyCount: compiled.stories.length,
      ceilingHeightCm: compiled.ceilingHeightCm,
      diagnostics: compiled.diagnostics,
      metrics: compiled.metrics,
      starterCamera: compiled.starterCamera,
      exteriorCamera: compiled.cameras.find((c) => c.kind === 'exterior') ?? null,
      blenderScript: script,
    });
  });

  app.post('/api/v1/floorplan/three-glb', async (req: Request, res: Response) => {
    const { plan, error, autoHealRequested } = resolveIncomingFloorplan(req.body);
    if (!plan || error) {
      res.status(400).json({ valid: false, error: error || 'Geçersiz kat planı JSON.' });
      return;
    }
    const useHeal = req.query.autoHeal !== '0' && req.query.autoHeal !== 'false';
    const effectivePlan = useHeal ? healFloorplanInput(plan).healedPlan : plan;
    const compiled = compileFloorplanGeometry(effectivePlan);
    if (!compiled.valid) {
      res.status(422).json({ valid: false, diagnostics: compiled.diagnostics });
      return;
    }
    try {
      const { glbBuffer } = await compileFloorplanToThreeGlb(compiled);
      const safeName = compiled.projectName.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
      res.setHeader('Content-Type', 'model/gltf-binary');
      res.setHeader('Content-Length', String(glbBuffer.byteLength));
      res.setHeader('Content-Disposition', `attachment; filename="mimarkatalog_shell_${safeName}.glb"`);
      res.send(glbBuffer);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Kat planı GLB üretilemedi.' });
    }
  });

  app.post('/api/v1/floorplan/three-scene', (req: Request, res: Response) => {
    const { plan, error } = resolveIncomingFloorplan(req.body);
    if (!plan || error) {
      res.status(400).json({ valid: false, error: error || 'Geçersiz kat planı JSON.' });
      return;
    }
    const useHeal = req.query.autoHeal !== '0' && req.query.autoHeal !== 'false';
    const effectivePlan = useHeal ? healFloorplanInput(plan).healedPlan : plan;
    const compiled = compileFloorplanGeometry(effectivePlan);
    if (!compiled.valid) {
      res.status(422).json({ valid: false, diagnostics: compiled.diagnostics });
      return;
    }
    const baseUrl = getBaseUrl(req);
    res.json({
      ...buildFloorplanThreeSceneDescriptor(compiled),
      glbPostEndpoint: `${baseUrl}/api/v1/floorplan/three-glb`,
      sdkImportUrl: `${baseUrl}/api/v1/three/sdk.mjs`,
    });
  });

  // =========================================================================
  // MULTI-STORY TURKISH APARTMENT BUILDING GENERATOR (SINGLE APARTMENT STYLE)
  // =========================================================================
  function resolveIncomingApartment(body: unknown): {
    input: ApartmentBuildingInput | null;
    error: string | null;
  } {
    if (typeof body === 'string') {
      return parseApartmentJson(body);
    }
    if (body && typeof body === 'object') {
      const rec = body as Record<string, unknown>;
      if (typeof rec.json === 'string') {
        return parseApartmentJson(rec.json);
      }
      if (rec.building && typeof rec.building === 'object') {
        return parseApartmentJson(JSON.stringify(rec.building));
      }
      if (rec.buildingConfiguration || rec.normalFloors || rec.unitType) {
        return parseApartmentJson(JSON.stringify(rec));
      }
    }
    return {
      input: null,
      error:
        'Geçerli bir apartman bina JSON gövdesi (`buildingConfiguration`, `normalFloors`, `unitType` veya `building` alanı) gereklidir.',
    };
  }

  app.get('/api/v1/apartment/presets', (req: Request, res: Response) => {
    const baseUrl = getBaseUrl(req);
    res.json({
      schemaVersion: '2.0',
      units: 'cm',
      compileEndpoint: `${baseUrl}/api/v1/apartment/compile`,
      validateEndpoint: `${baseUrl}/api/v1/apartment/validate`,
      aiSystemPrompt: generateApartmentAiSystemPrompt(baseUrl),
      presets: APARTMENT_PRESETS.map((p) => ({
        id: p.id,
        labelTr: p.labelTr,
        subtitleTr: p.subtitleTr,
        configBadgeTr: p.configBadgeTr,
        blenderScriptUrl: `${baseUrl}/api/v1/apartment/presets/${p.id}/blender-script`,
        input: p.input,
      })),
    });
  });

  app.get('/api/v1/apartment/presets/:id/blender-script', (req: Request, res: Response) => {
    const preset = APARTMENT_PRESETS.find((p) => p.id === req.params.id);
    if (!preset) {
      res.status(404).send('# Hata: Apartman şablonu bulunamadı.');
      return;
    }
    const compiled = compileApartmentBuilding(preset.input);
    const script = generateBlender53ApartmentScript(compiled);
    res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="mimarkatalog_apartman_${preset.id}.py"`,
    );
    res.send(script);
  });

  app.get('/api/v1/apartment/presets/:id/model.glb', async (req: Request, res: Response) => {
    const preset = APARTMENT_PRESETS.find((p) => p.id === req.params.id);
    if (!preset) {
      res.status(404).json({ error: 'Apartman şablonu bulunamadı.' });
      return;
    }
    try {
      const compiled = compileApartmentBuilding(preset.input);
      const { glbBuffer } = await compileApartmentToThreeGlb(compiled);
      res.setHeader('Content-Type', 'model/gltf-binary');
      res.setHeader('Content-Length', String(glbBuffer.byteLength));
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.setHeader('Content-Disposition', `inline; filename="mimarkatalog_apartman_${preset.id}.glb"`);
      res.send(glbBuffer);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Apartman GLB derleme hatası.' });
    }
  });

  app.get('/api/v1/apartment/presets/:id/three-scene', (req: Request, res: Response) => {
    const preset = APARTMENT_PRESETS.find((p) => p.id === req.params.id);
    if (!preset) {
      res.status(404).json({ error: 'Apartman şablonu bulunamadı.' });
      return;
    }
    const baseUrl = getBaseUrl(req);
    const compiled = compileApartmentBuilding(preset.input);
    res.json({
      ...buildApartmentThreeSceneDescriptor(compiled),
      glbUrl: `${baseUrl}/api/v1/apartment/presets/${preset.id}/model.glb`,
      sdkImportUrl: `${baseUrl}/api/v1/three/sdk.mjs`,
    });
  });

  app.post('/api/v1/apartment/validate', (req: Request, res: Response) => {
    const { input, error } = resolveIncomingApartment(req.body);
    if (!input || error) {
      res.status(400).json({ valid: false, error: error || 'Geçersiz apartman JSON.' });
      return;
    }
    const compiled = compileApartmentBuilding(input);
    res.status(compiled.valid ? 200 : 422).json({
      valid: compiled.valid,
      schemaVersion: '2.0',
      projectName: compiled.projectName,
      buildingConfiguration: compiled.config.buildingConfiguration,
      parcelOrder: compiled.config.parcelOrder,
      lightingMood: compiled.config.lightingMood,
      autoHealed: compiled.autoHealed,
      diagnostics: compiled.diagnostics,
      spatialIntegrity: compiled.spatialIntegrity,
      metrics: compiled.metrics,
      levels: compiled.levels,
      cameras: compiled.cameras,
      aiFurnishingManifest: compiled.aiFurnishingManifest,
    });
  });

  app.post('/api/v1/apartment/compile', (req: Request, res: Response) => {
    const { input, error } = resolveIncomingApartment(req.body);
    if (!input || error) {
      res.status(400).json({ valid: false, error: error || 'Geçersiz apartman JSON.' });
      return;
    }
    const compiled = compileApartmentBuilding(input);
    if (!compiled.valid) {
      res.status(422).json({
        valid: false,
        error: 'Apartman konfigürasyonunda kritik hata bulundu.',
        autoHealed: compiled.autoHealed,
        diagnostics: compiled.diagnostics,
        spatialIntegrity: compiled.spatialIntegrity,
        metrics: compiled.metrics,
      });
      return;
    }

    const script = generateBlender53ApartmentScript(compiled);
    const wantsPython =
      req.query.format === 'python' ||
      req.query.format === 'py' ||
      (req.headers.accept || '').includes('text/x-python');

    if (wantsPython) {
      res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="mimarkatalog_apartman_${compiled.projectName.toLowerCase()}.py"`,
      );
      res.send(script);
      return;
    }

    res.json({
      valid: true,
      schemaVersion: '2.0',
      projectName: compiled.projectName,
      buildingConfiguration: compiled.config.buildingConfiguration,
      parcelOrder: compiled.config.parcelOrder,
      lightingMood: compiled.config.lightingMood,
      autoHealed: compiled.autoHealed,
      diagnostics: compiled.diagnostics,
      spatialIntegrity: compiled.spatialIntegrity,
      metrics: compiled.metrics,
      levels: compiled.levels,
      cameras: compiled.cameras,
      aiFurnishingManifest: compiled.aiFurnishingManifest,
      blenderScript: script,
    });
  });

  app.post('/api/v1/apartment/three-glb', async (req: Request, res: Response) => {
    const { input, error } = resolveIncomingApartment(req.body);
    if (!input || error) {
      res.status(400).json({ valid: false, error: error || 'Geçersiz apartman JSON.' });
      return;
    }
    const compiled = compileApartmentBuilding(input);
    if (!compiled.valid) {
      res.status(422).json({ valid: false, diagnostics: compiled.diagnostics });
      return;
    }
    try {
      const { glbBuffer } = await compileApartmentToThreeGlb(compiled);
      const safeName = compiled.projectName.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
      res.setHeader('Content-Type', 'model/gltf-binary');
      res.setHeader('Content-Length', String(glbBuffer.byteLength));
      res.setHeader('Content-Disposition', `attachment; filename="mimarkatalog_apartman_${safeName}.glb"`);
      res.send(glbBuffer);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Apartman GLB üretilemedi.' });
    }
  });

  app.post('/api/v1/apartment/three-scene', (req: Request, res: Response) => {
    const { input, error } = resolveIncomingApartment(req.body);
    if (!input || error) {
      res.status(400).json({ valid: false, error: error || 'Geçersiz apartman JSON.' });
      return;
    }
    const compiled = compileApartmentBuilding(input);
    if (!compiled.valid) {
      res.status(422).json({ valid: false, diagnostics: compiled.diagnostics });
      return;
    }
    const baseUrl = getBaseUrl(req);
    res.json({
      ...buildApartmentThreeSceneDescriptor(compiled),
      glbPostEndpoint: `${baseUrl}/api/v1/apartment/three-glb`,
      sdkImportUrl: `${baseUrl}/api/v1/three/sdk.mjs`,
    });
  });

  // =========================================================================
  // THREE.JS PLUG-AND-PLAY AI SDK & ZERO-FRICTION RUNTIME ENDPOINTS
  // =========================================================================
  app.get('/api/v1/three/sdk.mjs', (req: Request, res: Response) => {
    const sdk = generateThreeJsSdkModule(getBaseUrl(req), 'mjs');
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(sdk);
  });

  app.get('/api/v1/three/sdk.ts', (req: Request, res: Response) => {
    const sdk = generateThreeJsSdkModule(getBaseUrl(req), 'ts');
    res.setHeader('Content-Type', 'text/typescript; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(sdk);
  });

  app.get('/api/v1/three/ai-prompt', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(generateThreeJsAiMasterPrompt(getBaseUrl(req)));
  });

  app.get('/api/v1/manifest.json', (req: Request, res: Response) => {
    const baseUrl = getBaseUrl(req);
    res.json({
      name: 'MimarKatalog',
      locale: 'tr-TR',
      supportedEngines: [
        'Blender 5.3 (Python 3.13 · 4.2+ uyumlu · Z-up)',
        'Three.js (glTF 2.0 / .GLB · Plug-and-Play ESM SDK · Y-up)',
      ],
      blenderVersion: '5.3 (Python 3.13 · 4.2+ uyumlu)',
      threeJsSdk: `${baseUrl}/api/v1/three/sdk.mjs`,
      units: 'metric (meters; Blender Z-up / Three.js Y-up automatic)',
      totalAssets: catalogAssets.length,
      totalPbrMaterials: TURKISH_PBR_MATERIALS.length,
      totalHdris: TURKISH_ARCH_HDRIS.length,
      selectedCount: sceneSelection.reduce((acc, s) => acc + s.quantity, 0),
      endpoints: {
        threeJsSdkMjs: `${baseUrl}/api/v1/three/sdk.mjs`,
        threeJsSdkTs: `${baseUrl}/api/v1/three/sdk.ts`,
        threeJsAiPrompt: `${baseUrl}/api/v1/three/ai-prompt`,
        assetGlb: `${baseUrl}/api/v1/catalog/{id}/model.glb`,
        assetThreeSnippet: `${baseUrl}/api/v1/catalog/{id}/three-snippet`,
        selectionThreeScene: `${baseUrl}/api/v1/selection/three-scene`,
        materialThreeRecipe: `${baseUrl}/api/v1/materials/{id}/three-material`,
        hdriThreeLighting: `${baseUrl}/api/v1/hdris/{id}/three-lighting`,
        floorplanThreeGlb: `${baseUrl}/api/v1/floorplan/three-glb`,
        floorplanThreeScene: `${baseUrl}/api/v1/floorplan/three-scene`,
        floorplanPresetGlb: `${baseUrl}/api/v1/floorplan/presets/{id}/model.glb`,
        apartmentThreeGlb: `${baseUrl}/api/v1/apartment/three-glb`,
        apartmentThreeScene: `${baseUrl}/api/v1/apartment/three-scene`,
        apartmentPresetGlb: `${baseUrl}/api/v1/apartment/presets/{id}/model.glb`,
        blenderAddon: `${baseUrl}/api/v1/blender-addon`,
        apartmentPresets: `${baseUrl}/api/v1/apartment/presets`,
        apartmentValidate: `${baseUrl}/api/v1/apartment/validate`,
        apartmentCompile: `${baseUrl}/api/v1/apartment/compile`,
        floorplanPresets: `${baseUrl}/api/v1/floorplan/presets`,
        floorplanHeal: `${baseUrl}/api/v1/floorplan/heal`,
        floorplanValidate: `${baseUrl}/api/v1/floorplan/validate`,
        floorplanCompile: `${baseUrl}/api/v1/floorplan/compile`,
        spatialQaBlenderScript: `${baseUrl}/api/v1/spatial-qa/blender-script`,
        spatialQaRepairPlan: `${baseUrl}/api/v1/spatial-qa/repair-plan`,
        catalog: `${baseUrl}/api/v1/catalog`,
        assetDetail: `${baseUrl}/api/v1/catalog/{id}`,
        assetBlenderScript: `${baseUrl}/api/v1/catalog/{id}/blender-script`,
        polyhavenSearch: `${baseUrl}/api/v1/polyhaven/search?q=sofa`,
        polyhavenGltf: `${baseUrl}/api/v1/polyhaven/{id}/model.gltf`,
        materials: `${baseUrl}/api/v1/materials`,
        materialBlenderScript: `${baseUrl}/api/v1/materials/{id}/blender-script`,
        hdris: `${baseUrl}/api/v1/hdris`,
        hdriBlenderScript: `${baseUrl}/api/v1/hdris/{id}/blender-script`,
        selection: `${baseUrl}/api/v1/selection`,
        selectionBlenderScript: `${baseUrl}/api/v1/selection/blender-script`,
        discoverTurkishWeb: `${baseUrl}/api/v1/discover`,
        aiSelectScene: `${baseUrl}/api/v1/ai-select`,
        masterInstructions: `${baseUrl}/api/v1/master-instructions`,
        systemRegistry: `${baseUrl}/api/v1/system-registry`,
        systemRegistryMarkdown: `${baseUrl}/api/v1/system-registry.md`,
        llmsTxt: `${baseUrl}/llms.txt`,
      },
      mcpTools: [
        {
          name: 'search_turkish_blender_assets',
          description:
            `Katalogdaki ${catalogAssets.length} hazır modern mobilya (İnegöl/ABO GLB), Poly Haven CC0, Khronos PBR ve Türk mimari 3D varlığını Türkçe arama, ölçü ve kategori ile sorgular.`,
          method: 'GET',
          url: `${baseUrl}/api/v1/catalog`,
          parameters: {
            q: 'Türkçe arama kelimesi (örn. inegöl, mermer sehpa, köşe koltuk, yemek masası, asma klozet, havlupan, halı, avize)',
            category: 'Salon | Yemek & Mutfak | Banyo | Aydınlatma | Dekor & Bitki | Dış Cephe',
            placement: 'floor | wall-mounted | ceiling | exterior-ground',
            source: 'all | hf | abo | polyhaven | khronos | procedural',
            subCategory: 'Banyo alt kategorisi (örn. Klozet & Pisuvar, Duşakabin & Küvet, Duş Seti & Batarya, Havluluk & Kağıtlık, Banyo Halısı & Tekstil)',
            maxWidthCm: 'Maksimum genişlik (cm)',
          },
        },
        {
          name: 'search_polyhaven_cc0_pool',
          description: 'Poly Haven 522+ ücretsiz CC0 Blender 3D model havuzunda canlı arama yapar.',
          method: 'GET',
          url: `${baseUrl}/api/v1/polyhaven/search`,
          parameters: {
            q: 'Türkçe veya İngilizce arama terimi (örn. koltuk, masa, chair, lamp, plant)',
          },
        },
        {
          name: 'select_asset_for_blender_scene',
          description: 'Belirtilen 3D varlığı aktif Blender sahne listesine ekler.',
          method: 'POST',
          url: `${baseUrl}/api/v1/selection`,
          bodySchema: {
            action: 'add',
            assetId: 'bath-uc-ds-r789-03',
            finishId: 'mat-siyah',
            addedBy: 'ai',
          },
        },
        {
          name: 'get_blender_python_scene_script',
          description: 'Seçili tüm varlıkları 1:1 metrik ölçekle Blender sahnesine kuran bpy Python kodunu döndürür.',
          method: 'GET',
          url: `${baseUrl}/api/v1/selection/blender-script`,
        },
        {
          name: 'run_blender_spatial_qa',
          description:
            'Blender 5.3 sahnesinde duvara giren mobilyaları, zeminden havada kalan objeleri, kapı açılım engelini, 70 cm altı dar geçişleri ve önü kapanan kameraları denetleyip JSON hata raporu üreten Python betiğini döndürür.',
          method: 'GET',
          url: `${baseUrl}/api/v1/spatial-qa/blender-script`,
          parameters: {
            minPassageCm: 'Minimum geçiş genişliği (varsayılan 70)',
            wallToleranceCm: 'Duvar temas toleransı cm (varsayılan 1.5)',
            floorToleranceCm: 'Zemin temas toleransı cm (varsayılan 1.5)',
            cameraClearanceCm: 'Kamera ön boşluk eşiği cm (varsayılan 45)',
            autoFix: 'true ise güvenli Z ve duvar düzeltmelerini otomatik uygular',
          },
        },
        {
          name: 'compile_floorplan_to_blender_shell',
          description:
            'v2.0: Tek/çok katlı (`stories[]`) veya sadece oda listeli (otomatik duvar sentezli) 1:1 cm JSON kat planını alır; oda-bazlı çift yüz duvar kaplaması, konkav L/U oda ve merdiven boşluğu üçgenlemesi, kolon/balkon/merdiven/ışıklı niş/çatı parapeti, 3000K spot & gizli LED, 2mm mimari bevel, fiziksel gökyüzü ve her oda için 2-nokta kameralı Blender 5.3 Python kabuk betiğine derler.',
          method: 'POST',
          url: `${baseUrl}/api/v1/floorplan/compile`,
          parameters: {
            format: 'json (varsayılan) | python (doğrudan çalıştırılabilir .py betiği)',
            autoHeal: '1 veya true ise AI yuvarlama sapmalarını, hatalı açıklıkları ve tahmin edilen PBR isimlerini derlemeden önce otomatik onarır',
          },
        },
        {
          name: 'compile_turkish_apartment_building',
          description:
            'Tek apartman stiline göre v2.0 parametrik Türk apartmanı üretir: bodrum+dükkan+normal, bodrum+normal veya yalnızca normal katlar; ayrık/bitişik nizam, 2+1/3+1/4+1 sıfır çakışmalı kat planları, döşeme boşluklu asansör+U-merdiven çekirdeği, geçilebilir iç kapılar + çelik daire kapıları, örnek kat süpürgelik/perde havuzu/LED, opsiyonel Çekme Teras Katı, 4 cephe taş/kompozit derz ritmi, eğimli bodrum otopark rampası + kuranglez, 6 mimari kamera, opsiyonel 8sn video turu ve AI mobilya yerleşim koordinat manifesti (aiFurnishingManifest) üretir.',
          method: 'POST',
          url: `${baseUrl}/api/v1/apartment/compile`,
          parameters: {
            format: 'json (varsayılan — aiFurnishingManifest + spatialIntegrity + blenderScript) | python (doğrudan çalıştırılabilir .py betiği)',
          },
        },
      ],
    });
  });

  // GET /api/v1/catalog
  app.get('/api/v1/catalog', (req: Request, res: Response) => {
    const q = String(req.query.q || '');
    const categoryParam = String(req.query.category || 'Tümü');
    const subCategoryParam = String(req.query.subCategory || 'Tümü');
    const productGroupParam = String(req.query.productGroup || 'all');
    const placementParam = String(req.query.placement || 'all');
    const sourceParam = String(req.query.source || 'all');
    const maxWidthParam = req.query.maxWidthCm ? Number(req.query.maxWidthCm) : undefined;

    const category = VALID_CATEGORIES.includes(categoryParam as AssetCategory)
      ? (categoryParam as AssetCategory)
      : 'Tümü';
    const placement = VALID_PLACEMENTS.includes(placementParam as PlacementType)
      ? (placementParam as PlacementType)
      : 'all';
    const validSources = ['all', 'hf', 'abo', 'polyhaven', 'khronos', 'procedural'] as const;
    const source = validSources.includes(sourceParam as (typeof validSources)[number])
      ? (sourceParam as (typeof validSources)[number])
      : 'all';

    const items = filterAssets(catalogAssets, {
      query: q,
      category,
      subCategory: subCategoryParam as CatalogFilterState['subCategory'],
      productGroup: productGroupParam,
      placement,
      source,
      maxWidthCm: maxWidthParam,
    });

    const offsetRaw = req.query.offset ? Number(req.query.offset) : 0;
    const offset = Number.isFinite(offsetRaw) && offsetRaw > 0 ? Math.floor(offsetRaw) : 0;
    const limitRaw = req.query.limit ? Number(req.query.limit) : undefined;
    const slicedItems =
      limitRaw && Number.isFinite(limitRaw) && limitRaw > 0
        ? items.slice(offset, offset + Math.min(2000, Math.floor(limitRaw)))
        : offset > 0
          ? items.slice(offset)
          : items;

    const compact =
      String(req.query.compact || '').toLowerCase() === '1' ||
      String(req.query.compact || '').toLowerCase() === 'true' ||
      String(req.query.fields || '').toLowerCase() === 'lite';

    const baseUrl = getBaseUrl(req);
    res.json({
      count: slicedItems.length,
      offset,
      matchedCount: items.length,
      totalCatalog: catalogAssets.length,
      compact,
      threeJsSdkUrl: `${baseUrl}/api/v1/three/sdk.mjs`,
      threeJsSdkTsUrl: `${baseUrl}/api/v1/three/sdk.ts`,
      items: slicedItems.map((item) => {
        const threeJs = buildAssetThreeJsMetadata(item, baseUrl);
        const absRoomRender = item.roomRenderUrl
          ? resolveAbsoluteUrl(baseUrl, item.roomRenderUrl)
          : undefined;
        const absCutout = item.hoverCutoutUrl
          ? resolveAbsoluteUrl(baseUrl, item.hoverCutoutUrl)
          : undefined;
        const previewImageUrl = resolveProductionSafePreviewUrl(baseUrl, item);

        if (compact) {
          return {
            id: item.id,
            slug: item.slug,
            name: item.name,
            category: item.category,
            subCategory: item.subCategory,
            archetype: item.archetype,
            placement: item.placement,
            dimensionsCm: item.dimensionsCm,
            defaultFinishId: item.defaultFinishId,
            finishes: item.finishes.map((f) => ({
              id: f.id,
              label: f.label,
              primaryHex: f.primaryHex,
              secondaryHex: f.secondaryHex,
            })),
            roomTags: item.roomTags,
            searchKeywords: item.searchKeywords,
            provider: item.modelSource?.provider || 'procedural',
            brand: item.turkishMarket?.brand,
            previewImageUrl,
            roomRenderUrl: absRoomRender,
            hoverCutoutUrl: absCutout,
            model3dUrl: threeJs.glbUrl,
            threeJs,
            apiUrls: {
              detail: `${baseUrl}/api/v1/catalog/${item.id}`,
              glb: threeJs.glbUrl,
              threeSnippet: threeJs.snippetUrl,
              blenderScript: `${baseUrl}/api/v1/catalog/${item.id}/blender-script`,
            },
          };
        }

        return {
          ...item,
          roomRenderUrl: absRoomRender,
          hoverCutoutUrl: absCutout,
          previewImageUrl,
          referenceImageUrl: previewImageUrl,
          model3dUrl: threeJs.glbUrl,
          threeJs,
          apiUrls: {
            detail: `${baseUrl}/api/v1/catalog/${item.id}`,
            glb: threeJs.glbUrl,
            threeSnippet: threeJs.snippetUrl,
            blenderScript: `${baseUrl}/api/v1/catalog/${item.id}/blender-script`,
          },
        };
      }),
    });
  });

  // Lightweight UI sync endpoint: returns only runtime-added assets, room-render overrides, and library counts
  // so initial preview load stays <1 KB instead of fetching 10.5 MB of bundled catalog JSON.
  app.get('/api/v1/catalog/sync', (_req: Request, res: Response) => {
    const addedAssets = catalogAssets.filter((a) => !INITIAL_ASSET_IDS.has(a.id));
    res.json({
      totalCatalog: catalogAssets.length,
      pbrCount: TURKISH_PBR_MATERIALS.length,
      hdriCount: TURKISH_ARCH_HDRIS.length,
      addedAssets,
      roomRenderOverrides: Object.fromEntries(roomRenderOverrides),
    });
  });

  // POST /api/v1/catalog — register a newly imported/discovered asset into the live catalog
  app.post('/api/v1/catalog', (req: Request, res: Response) => {
    const incoming = req.body?.asset as ArchitecturalAsset | undefined;
    if (!incoming || !incoming.id || !incoming.name) {
      res.status(400).json({ error: 'Geçerli bir varlık nesnesi (asset.id ve asset.name) gereklidir.' });
      return;
    }
    const existing = catalogAssets.find((a) => a.id === incoming.id);
    if (!existing) {
      catalogAssets = [incoming, ...catalogAssets];
    }
    res.status(201).json({ asset: existing ?? incoming, totalCatalog: catalogAssets.length });
  });

  // GET /api/v1/catalog/:id
  app.get('/api/v1/catalog/:id', (req: Request, res: Response) => {
    const asset = catalogAssets.find(
      (a) => a.id === req.params.id || a.slug === req.params.id,
    );
    if (!asset) {
      res.status(404).json({ error: 'Varlık katalogda bulunamadı.' });
      return;
    }
    const baseUrl = getBaseUrl(req);
    const threeJs = buildAssetThreeJsMetadata(asset, baseUrl);
    const absRoomRender = asset.roomRenderUrl
      ? resolveAbsoluteUrl(baseUrl, asset.roomRenderUrl)
      : undefined;
    const absCutout = asset.hoverCutoutUrl
      ? resolveAbsoluteUrl(baseUrl, asset.hoverCutoutUrl)
      : undefined;
    const previewImageUrl = resolveProductionSafePreviewUrl(baseUrl, asset);
    res.json({
      ...asset,
      roomRenderUrl: absRoomRender,
      hoverCutoutUrl: absCutout,
      previewImageUrl,
      referenceImageUrl: previewImageUrl,
      model3dUrl: threeJs.glbUrl,
      threeJs,
      apiUrls: {
        detail: `${baseUrl}/api/v1/catalog/${asset.id}`,
        glb: threeJs.glbUrl,
        threeSnippet: threeJs.snippetUrl,
        blenderScript: `${baseUrl}/api/v1/catalog/${asset.id}/blender-script`,
      },
    });
  });

  // GET /api/v1/catalog/:id/model.glb — GUARANTEED CORS-enabled 3D model endpoint for ALL 1,006 assets!
  app.get('/api/v1/catalog/:id/model.glb', async (req: Request, res: Response) => {
    const asset = catalogAssets.find(
      (a) => a.id === req.params.id || a.slug === req.params.id,
    );
    if (!asset) {
      res.status(404).json({ error: `3D model bulunamadı: ${req.params.id}` });
      return;
    }

    const provider = asset.modelSource?.provider ?? 'procedural';
    const rawUrl = asset.modelSource?.gltfUrl || '';

    if (provider === 'procedural' || !rawUrl) {
      try {
        const finishId = req.query.finish ? String(req.query.finish) : undefined;
        const shellOnly = req.query.shellOnly === '1' || req.query.shellOnly === 'true';
        const catalogById = new Map<string, ArchitecturalAsset>(
          catalogAssets.map((a) => [a.id, a]),
        );
        const glbBuffer = await exportProceduralAssetToGlbBuffer(asset, catalogById, {
          finishId,
          shellOnly,
        });
        res.setHeader('Content-Type', 'model/gltf-binary');
        res.setHeader('Content-Length', String(glbBuffer.byteLength));
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('X-MimarKatalog-Source', asset.archetype === 'composed_room' ? 'composed-room-glb' : 'procedural-cad-glb');
        res.setHeader('Content-Disposition', `inline; filename="${asset.slug}.glb"`);
        res.send(glbBuffer);
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Prosedürel GLB derlenemedi.',
        });
      }
      return;
    }

    if (provider === 'polyhaven' && asset.modelSource.polyhavenId) {
      await servePolyHavenSelfContainedGlb(res, asset.modelSource.polyhavenId);
      return;
    }

    // Resolve ABO / HF / Khronos directly via our CORS-guaranteed binary GLB proxy (no 302 to non-CORS S3!)
    const aboMatch = rawUrl.match(/^\/api\/v1\/abo\/glb\/([0-9a-zA-Z])\/([A-Z0-9_-]{4,28}\.glb)$/i);
    if (aboMatch) {
      const upstreamUrl = `https://amazon-berkeley-objects.s3.amazonaws.com/3dmodels/original/${aboMatch[1]}/${aboMatch[2]}`;
      await serveOptimizedExternalGlb(res, `abo_${aboMatch[1]}_${aboMatch[2]}`, upstreamUrl, {
        requireCorsProxy: true,
      });
      return;
    }

    const hfMatch = rawUrl.match(/^\/api\/v1\/hf\/glb\/([a-z0-9_-]+)\/([a-zA-Z0-9_-]{2,96})$/i);
    if (hfMatch && ALLOWED_HF_REPOS.has(hfMatch[1])) {
      const upstreamUrl = `https://huggingface.co/datasets/codepawl/${hfMatch[1]}/resolve/main/engine/${hfMatch[2]}/${hfMatch[2]}.glb`;
      await serveOptimizedExternalGlb(res, `hf_${hfMatch[1]}_${hfMatch[2]}`, upstreamUrl, {
        requireCorsProxy: true,
      });
      return;
    }

    const khMatch = rawUrl.match(/^\/api\/v1\/khronos\/glb\/([a-zA-Z0-9_-]{2,80})$/i);
    if (khMatch) {
      const upstreamUrl = `https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/${khMatch[1]}/glTF-Binary/${khMatch[1]}.glb`;
      await serveOptimizedExternalGlb(res, `khronos_${khMatch[1]}`, upstreamUrl, {
        requireCorsProxy: true,
      });
      return;
    }

    if (/^https?:\/\//i.test(rawUrl)) {
      await serveOptimizedExternalGlb(res, `ext_${asset.id}`, rawUrl, {
        requireCorsProxy: true,
      });
      return;
    }

    res.status(404).json({ error: 'Model kaynağı çözümlenemedi.' });
  });

  // GET /api/v1/catalog/:id/three-snippet
  app.get('/api/v1/catalog/:id/three-snippet', (req: Request, res: Response) => {
    const asset = catalogAssets.find(
      (a) => a.id === req.params.id || a.slug === req.params.id,
    );
    if (!asset) {
      res.status(404).send('// Hata: Varlık bulunamadı.');
      return;
    }
    const finishId = req.query.finish ? String(req.query.finish) : asset.defaultFinishId;
    const snippet = generateSingleAssetThreeSnippet(asset, getBaseUrl(req), finishId);
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Content-Disposition', `inline; filename="${asset.slug}_three.mjs"`);
    res.send(snippet);
  });

  // GET /api/v1/catalog/:id/blender-script
  app.get('/api/v1/catalog/:id/blender-script', (req: Request, res: Response) => {
    const asset = catalogAssets.find(
      (a) => a.id === req.params.id || a.slug === req.params.id,
    );
    if (!asset) {
      res.status(404).send('# Hata: Varlık bulunamadı.');
      return;
    }
    const finishId = req.query.finish ? String(req.query.finish) : asset.defaultFinishId;
    const patternId = req.query.pattern ? (String(req.query.pattern) as ArchitecturalAsset['defaultPatternId']) : undefined;
    const script = generateBlenderPythonScript(
      asset,
      finishId,
      { x: 0, y: 0, z: 0 },
      getBaseUrl(req),
      undefined,
      patternId,
    );
    res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
    res.setHeader('Content-Disposition', `inline; filename="${asset.slug}.py"`);
    res.send(script);
  });

  // GET /api/v1/selection
  app.get('/api/v1/selection', (req: Request, res: Response) => {
    const baseUrl = getBaseUrl(req);
    const layout = computeSceneLayout(sceneSelection);
    res.json({
      count: sceneSelection.reduce((sum, item) => sum + item.quantity, 0),
      items: sceneSelection,
      layout,
      blenderSceneScriptUrl: `${baseUrl}/api/v1/selection/blender-script`,
    });
  });

  // POST /api/v1/selection
  app.post('/api/v1/selection', (req: Request, res: Response) => {
    const { action = 'add', assetId, finishId, customFinish, quantity, addedBy = 'user', note } = req.body || {};

    if (action === 'clear') {
      sceneSelection = [];
    } else if (action === 'remove') {
      sceneSelection = sceneSelection.filter(
        (s) => !(s.asset.id === assetId && (!finishId || s.finishId === finishId)),
      );
    } else if (action === 'setQuantity') {
      const qty = Math.max(0, Math.min(10, Math.floor(Number(quantity) || 0)));
      if (qty === 0) {
        sceneSelection = sceneSelection.filter(
          (s) => !(s.asset.id === assetId && (!finishId || s.finishId === finishId)),
        );
      } else {
        sceneSelection = sceneSelection.map((s) =>
          s.asset.id === assetId && (!finishId || s.finishId === finishId)
            ? { ...s, quantity: qty }
            : s,
        );
      }
    } else if (action === 'add') {
      const asset = catalogAssets.find((a) => a.id === assetId || a.slug === assetId);
      if (!asset) {
        res.status(404).json({ error: `Katalogda '${assetId}' kimlikli varlık bulunamadı.` });
        return;
      }
      const safeCustom =
        customFinish &&
        typeof customFinish.primaryHex === 'string' &&
        /^#[0-9a-fA-F]{6}$/.test(customFinish.primaryHex)
          ? {
              id: String(customFinish.id || `ozel-${customFinish.primaryHex.slice(1).toLowerCase()}`),
              label: String(customFinish.label || `Özel (${customFinish.primaryHex})`).slice(0, 40),
              materialKind: customFinish.materialKind || 'metal',
              primaryHex: customFinish.primaryHex,
              secondaryHex: customFinish.secondaryHex || customFinish.primaryHex,
              accentHex: customFinish.accentHex || customFinish.primaryHex,
              roughness: Math.max(0.04, Math.min(0.98, Number(customFinish.roughness) || 0.35)),
              metalness: Math.max(0, Math.min(1, Number(customFinish.metalness) || 0.2)),
            }
          : undefined;
      const resolvedFinish = resolveFinish(asset, finishId, safeCustom);
      const existingIdx = sceneSelection.findIndex(
        (s) => s.asset.id === asset.id && s.finishId === resolvedFinish.id,
      );
      if (existingIdx >= 0) {
        sceneSelection[existingIdx] = {
          ...sceneSelection[existingIdx],
          customFinish: safeCustom ?? sceneSelection[existingIdx].customFinish,
          quantity: Math.min(10, sceneSelection[existingIdx].quantity + (Number(quantity) || 1)),
        };
      } else {
        sceneSelection.push({
          asset,
          finishId: resolvedFinish.id,
          customFinish: safeCustom,
          quantity: Math.max(1, Math.min(10, Number(quantity) || 1)),
          addedBy: addedBy === 'ai' ? 'ai' : 'user',
          note: typeof note === 'string' ? note.slice(0, 140) : undefined,
        });
      }
    } else {
      res.status(400).json({ error: 'Geçersiz işlem türü.' });
      return;
    }

    const baseUrl = getBaseUrl(req);
    res.json({
      count: sceneSelection.reduce((sum, item) => sum + item.quantity, 0),
      items: sceneSelection,
      layout: computeSceneLayout(sceneSelection),
      blenderSceneScriptUrl: `${baseUrl}/api/v1/selection/blender-script`,
    });
  });

  // GET /api/v1/selection/blender-script
  app.get('/api/v1/selection/blender-script', (req: Request, res: Response) => {
    const script = generateBatchSceneScript(sceneSelection, getBaseUrl(req));
    res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
    res.setHeader('Content-Disposition', 'inline; filename="mimarkatalog_sahne.py"');
    res.send(script);
  });

  // GET /api/v1/selection/three-scene
  app.get('/api/v1/selection/three-scene', (req: Request, res: Response) => {
    const payload = generateSelectionThreeScenePayload(sceneSelection, getBaseUrl(req));
    if (req.query.format === 'json' || (req.headers.accept || '').includes('application/json')) {
      res.json(payload);
      return;
    }
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Content-Disposition', 'inline; filename="mimarkatalog_sahne_three.mjs"');
    res.send(payload.esmCode);
  });

  // POST /api/v1/discover — Real Gemini + Google Search Grounding for Turkish Furniture & Fixtures
  app.post('/api/v1/discover', async (req: Request, res: Response) => {
    const query = String(req.body?.query || '').trim();
    if (!query || query.length < 2) {
      res.status(400).json({ error: 'Lütfen en az 2 karakterli Türkçe bir mobilya veya mimari arama terimi girin.' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const prompt = `Sen Türkiye mimari görselleştirme ve iç mimarlık (Blender 3D) uzmanısın.
Kullanıcı Türkiye'de Google Görseller ve Pinterest'te aradığı şu mobilya/mimari eleman için gerçek Türkiye pazarına uygun 3D varlık önerileri istiyor: "${query}".

Google Arama kullanarak Türkiye'deki gerçek mobilya, vitrifiye, aydınlatma veya dış cephe markalarının güncel modellerini, gerçek santimetre ölçülerini ve malzeme renklerini araştır.

SADECE geçerli bir JSON nesnesi döndür (ek açıklama yazma). JSON yapısı:
{
  "summary": "Arama sonucuna dair 1-2 cümlelik Türkçe mimari özet",
  "assets": [
    {
      "name": "Türkçe gerçekçi model adı",
      "brandStyle": "Türkiye marka / tarz referansı",
      "category": "Salon | Yemek & Mutfak | Banyo | Aydınlatma | Dekor & Bitki | Dış Cephe",
      "archetype": "wall_hung_toilet | towel_warmer | modern_rug | bioclimatic_pergola | armchair | dining_table | vanity_cabinet | floor_lamp",
      "placement": "floor | wall-mounted | ceiling | exterior-ground",
      "dimensionsCm": { "width": 85, "depth": 82, "height": 78, "mountHeight": 0 },
      "finishLabel": "Krem Bukle / Ceviz Ayak",
      "primaryHex": "#E8E2D7",
      "secondaryHex": "#5E4330",
      "accentHex": "#C29E60",
      "searchKeywords": ["anahtar1", "anahtar2", "anahtar3"],
      "aiSummary": "Blender mimari sahnesi için kısa Türkçe teknik özet"
    }
  ]
}
Tam olarak 3 farklı, Türkiye'de gerçekte kullanılan model döndür.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });

      const rawText = (response.text ?? '').trim();
      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const groundingSources: GroundingSource[] = chunks
        .map((ch) => ch.web)
        .filter((w): w is { uri?: string; title?: string } => Boolean(w && w.uri))
        .map((w) => ({
          title: w.title || w.uri || 'Türkiye Web Kaynağı',
          uri: w.uri || '',
        }))
        .slice(0, 6);

      const parsed = JSON.parse(extractJsonBlock(rawText)) as {
        summary?: string;
        assets?: Record<string, unknown>[];
      };

      const discoveredAssets = (parsed.assets ?? [])
        .slice(0, 3)
        .map((item) => sanitizeAssetInput(item, groundingSources));

      if (discoveredAssets.length === 0) {
        res.status(502).json({
          error: 'Arama sonucu yapılandırılmış varlığa dönüştürülemedi. Lütfen daha spesifik bir Türkçe mobilya adı deneyin.',
        });
        return;
      }

      res.json({
        query,
        summary:
          parsed.summary ||
          `"${query}" için Türkiye mobilya ve mimari pazarından 3 adet Blender 1:1 metrik varlık derlendi.`,
        discoveredAssets,
        groundingSources,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Keşif sırasında beklenmeyen bir sunucu hatası oluştu.';
      res.status(500).json({ error: message });
    }
  });

  // POST /api/v1/ai-select — AI Architectural Brief -> Automatic Catalog Selection for Blender
  app.post('/api/v1/ai-select', async (req: Request, res: Response) => {
    const brief = String(req.body?.brief || '').trim();
    const applyToSelection = req.body?.applyToSelection !== false;

    if (!brief || brief.length < 4) {
      res.status(400).json({
        error: 'Lütfen mimari sahne brifinizi yazın (ör. "Bodrum modern villa salonu ve banyosu için mobilya seç").',
      });
      return;
    }

    try {
      const ai = getGeminiClient();
      const catalogDigest = catalogAssets.map((a) => ({
        id: a.id,
        name: a.name,
        category: a.category,
        placement: a.placement,
        dimensionsCm: a.dimensionsCm,
        finishes: a.finishes.map((f) => ({ id: f.id, label: f.label })),
        keywords: a.searchKeywords.slice(0, 5),
      }));

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Sen Blender mimari görselleştirme projeleri için çalışan uzman bir iç mimar yapay zeka ajanısın.
Aşağıdaki mevcut 3D varlık kataloğundan, kullanıcının verdiği mimari brife en uygun varlıkları ve kaplama seçeneklerini seç.

Mimari Brif: "${brief}"

Mevcut Katalog JSON:
${JSON.stringify(catalogDigest)}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              rationale: {
                type: Type.STRING,
                description: 'Seçilen mobilya ve vitrifiyelerin mimari uyumunu açıklayan kısa Türkçe özet.',
              },
              selections: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    assetId: { type: Type.STRING },
                    finishId: { type: Type.STRING },
                    quantity: { type: Type.INTEGER },
                    placementNote: { type: Type.STRING },
                  },
                  required: ['assetId', 'finishId', 'quantity', 'placementNote'],
                },
              },
            },
            required: ['rationale', 'selections'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        rationale?: string;
        selections?: Array<{
          assetId: string;
          finishId: string;
          quantity: number;
          placementNote: string;
        }>;
      };

      const matchedItems: SceneSelectionItem[] = [];
      for (const sel of parsed.selections ?? []) {
        const asset = catalogAssets.find((a) => a.id === sel.assetId);
        if (!asset) continue;
        const finish = resolveFinish(asset, sel.finishId);
        matchedItems.push({
          asset,
          finishId: finish.id,
          quantity: Math.max(1, Math.min(4, Number(sel.quantity) || 1)),
          addedBy: 'ai',
          note: sel.placementNote,
        });
      }

      if (applyToSelection && matchedItems.length > 0) {
        for (const item of matchedItems) {
          const existingIdx = sceneSelection.findIndex(
            (s) => s.asset.id === item.asset.id && s.finishId === item.finishId,
          );
          if (existingIdx >= 0) {
            sceneSelection[existingIdx] = { ...sceneSelection[existingIdx], addedBy: 'ai', note: item.note };
          } else {
            sceneSelection.push(item);
          }
        }
      }

      res.json({
        rationale:
          parsed.rationale || 'Mimari brifinize uygun 3D varlıklar seçilerek Blender sahne listesine eklendi.',
        selectedItems: matchedItems,
        totalSelectionCount: sceneSelection.reduce((sum, s) => sum + s.quantity, 0),
        sceneSelection,
        layout: computeSceneLayout(sceneSelection),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI sahne seçimi sırasında hata oluştu.';
      res.status(500).json({ error: message });
    }
  });

  // Turkish Architecture PBR Material & Shader Library API (Blender 4.x Cycles/EEVEE & MCP)
  app.get('/api/v1/materials', (req: Request, res: Response) => {
    const query = typeof req.query.q === 'string' ? req.query.q : '';
    const categoryParam = typeof req.query.category === 'string' ? req.query.category : 'Tümü';
    const sourceParam = typeof req.query.source === 'string' ? req.query.source : 'all';
    const brandParam = typeof req.query.brand === 'string' ? req.query.brand : 'all';

    const validCategory: PbrMaterialCategory | 'Tümü' =
      categoryParam === 'Tümü' || (PBR_CATEGORIES as readonly string[]).includes(categoryParam)
        ? (categoryParam as PbrMaterialCategory | 'Tümü')
        : 'Tümü';
    const validSource: PbrSourceKind | 'all' =
      sourceParam === 'polyhaven-cc0' || sourceParam === 'procedural-cycles'
        ? sourceParam
        : 'all';

    const baseUrl = getBaseUrl(req);
    const items = filterPbrMaterials(TURKISH_PBR_MATERIALS, {
      query,
      category: validCategory,
      source: validSource,
      brandGroupId: brandParam,
    }).map((mat) => ({
      ...mat,
      maps: mat.polyHaven ? resolvePolyHavenMapUrls(mat.polyHaven, '2k') : null,
      blenderScriptUrl: `${baseUrl}/api/v1/materials/${mat.id}/blender-script`,
      threeMaterialUrl: `${baseUrl}/api/v1/materials/${mat.id}/three-material`,
    }));

    res.json({
      total: TURKISH_PBR_MATERIALS.length,
      count: items.length,
      categories: PBR_CATEGORIES,
      brandGroups: TURKISH_BRAND_QUARRY_GROUPS,
      palettes: PRESET_TURKISH_PALETTES,
      threeJsSdkUrl: `${baseUrl}/api/v1/three/sdk.mjs`,
      items,
    });
  });

  app.get('/api/v1/materials/:id/three-material', (req: Request, res: Response) => {
    const material = TURKISH_PBR_MATERIALS.find(
      (m) => m.id === req.params.id || m.slug === req.params.id,
    );
    if (!material) {
      res.status(404).json({ error: `PBR malzeme bulunamadı: ${req.params.id}` });
      return;
    }
    const resParam = typeof req.query.resolution === 'string'
      ? req.query.resolution.toLowerCase()
      : typeof req.query.res === 'string'
        ? req.query.res.toLowerCase()
        : '2k';
    const resolution: PbrResolution =
      resParam === '1k' || resParam === '2k' || resParam === '4k' ? resParam : '2k';
    res.json(buildThreeMaterialDescriptor(material, getBaseUrl(req), resolution));
  });

  app.get('/api/v1/materials/:id/blender-script', (req: Request, res: Response) => {
    const material = TURKISH_PBR_MATERIALS.find((m) => m.id === req.params.id);
    if (!material) {
      res.status(404).json({ error: `PBR malzeme bulunamadı: ${req.params.id}` });
      return;
    }

    const resParam = typeof req.query.res === 'string' ? req.query.res.toLowerCase() : '2k';
    const resolution: PbrResolution =
      resParam === '1k' || resParam === '2k' || resParam === '4k' ? resParam : '2k';

    const uvScaleRaw = Number(req.query.uvScale);
    const roughnessRaw = Number(req.query.roughness);
    const normalRaw = Number(req.query.normal);
    const markAsAsset = req.query.assetMark !== 'false';

    const script = generateBlenderPbrShaderScript(material, {
      ...DEFAULT_PBR_TUNING,
      resolution,
      markAsAsset,
      uvScale: Number.isFinite(uvScaleRaw)
        ? Math.min(4, Math.max(0.25, uvScaleRaw))
        : DEFAULT_PBR_TUNING.uvScale,
      roughnessMultiplier: Number.isFinite(roughnessRaw)
        ? Math.min(1.8, Math.max(0.3, roughnessRaw))
        : DEFAULT_PBR_TUNING.roughnessMultiplier,
      normalStrength: Number.isFinite(normalRaw)
        ? Math.min(2.0, Math.max(0, normalRaw))
        : DEFAULT_PBR_TUNING.normalStrength,
    });

    res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="mimarkatalog_${material.id}_${resolution}.py"`);
    res.send(script);
  });

  // Turkish Architecture HDRI Sky, Lighting & Camera/Video Studio API (Blender 4.x Cycles/AgX)
  app.get('/api/v1/hdris', (req: Request, res: Response) => {
    const query = typeof req.query.q === 'string' ? req.query.q : '';
    const categoryParam = typeof req.query.category === 'string' ? req.query.category : 'Tümü';
    const validCategory: HdriLightingCategory | 'Tümü' =
      categoryParam === 'Tümü' || (HDRI_CATEGORIES as readonly string[]).includes(categoryParam)
        ? (categoryParam as HdriLightingCategory | 'Tümü')
        : 'Tümü';

    const baseUrl = getBaseUrl(req);
    const items = filterHdriAssets(TURKISH_ARCH_HDRIS, query, validCategory).map((hdri) => ({
      ...hdri,
      urls: resolvePolyHavenHdriUrls(hdri.polyHavenId, '4k', 'exr'),
      blenderScriptUrl: `${baseUrl}/api/v1/hdris/${hdri.id}/blender-script`,
      threeLightingUrl: `${baseUrl}/api/v1/hdris/${hdri.id}/three-lighting`,
    }));

    res.json({
      total: TURKISH_ARCH_HDRIS.length,
      count: items.length,
      categories: HDRI_CATEGORIES,
      threeJsSdkUrl: `${baseUrl}/api/v1/three/sdk.mjs`,
      items,
    });
  });

  app.get('/api/v1/hdris/:id/three-lighting', (req: Request, res: Response) => {
    const hdri = TURKISH_ARCH_HDRIS.find(
      (h) => h.id === req.params.id || h.polyHavenId === req.params.id,
    );
    if (!hdri) {
      res.status(404).json({ error: `HDRI atmosferi bulunamadı: ${req.params.id}` });
      return;
    }
    const resParam = typeof req.query.resolution === 'string'
      ? req.query.resolution.toLowerCase()
      : typeof req.query.res === 'string'
        ? req.query.res.toLowerCase()
        : '2k';
    const resolution: HdriResolution =
      resParam === '2k' || resParam === '4k' || resParam === '8k' ? resParam : '2k';
    res.json(buildThreeHdriDescriptor(hdri, getBaseUrl(req), resolution));
  });

  app.get('/api/v1/hdris/:id/blender-script', (req: Request, res: Response) => {
    const hdri = TURKISH_ARCH_HDRIS.find(
      (h) => h.id === req.params.id || h.polyHavenId === req.params.id,
    );
    if (!hdri) {
      res.status(404).json({ error: `HDRI atmosferi bulunamadı: ${req.params.id}` });
      return;
    }

    const resParam = typeof req.query.res === 'string' ? req.query.res.toLowerCase() : '4k';
    const resolution: HdriResolution =
      resParam === '2k' || resParam === '4k' || resParam === '8k' ? resParam : '4k';

    const fmtParam = typeof req.query.format === 'string' ? req.query.format.toLowerCase() : 'exr';
    const format: HdriFileFormat = fmtParam === 'hdr' ? 'hdr' : 'exr';

    const rotRaw = Number(req.query.rot);
    const strRaw = Number(req.query.strength);
    const lensRaw = Number(req.query.lens);
    const aspectParam = typeof req.query.aspect === 'string' ? req.query.aspect : '16:9';
    const motionParam = typeof req.query.motion === 'string' ? req.query.motion : 'still';
    const useNishita = req.query.nishita === 'true';

    const lensMm: CameraLensMm = lensRaw === 35 || lensRaw === 50 ? lensRaw : 24;
    const aspectPreset: CameraAspectPreset =
      aspectParam === '4:5' || aspectParam === '9:16' || aspectParam === '4:3'
        ? aspectParam
        : '16:9';
    const videoMotion: VideoMotionMode =
      motionParam === 'slow_dolly' || motionParam === 'villa_orbit' ? motionParam : 'still';

    const script = generateBlenderHdriLightingScript(hdri, {
      ...DEFAULT_HDRI_RIG_CONFIG,
      resolution,
      format,
      rotationDeg: Number.isFinite(rotRaw) ? ((rotRaw % 360) + 360) % 360 : hdri.recommendedRotationDeg,
      strength: Number.isFinite(strRaw) ? Math.min(3.0, Math.max(0.2, strRaw)) : hdri.recommendedStrength,
      useNishitaPhysicalSky: useNishita,
      lensMm,
      aspectPreset,
      videoMotion,
    });

    res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="mimarkatalog_isik_${hdri.polyHavenId}_${resolution}.py"`,
    );
    res.send(script);
  });

  // Save calibrated 3D room-stage renders (optimized 800x600 mozjpeg) into public/assets/room-renders/
  app.post(
    '/api/v1/batch-render/save',
    express.json({ limit: '16mb' }),
    async (req: Request, res: Response) => {
      try {
        const assetId = typeof req.body?.assetId === 'string' ? req.body.assetId.trim() : '';
        const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';

        if (!/^[a-zA-Z0-9_-]{3,120}$/.test(assetId)) {
          res.status(400).json({ error: 'Geçersiz assetId formatı.' });
          return;
        }
        const targetAsset = catalogAssets.find((a) => a.id === assetId);
        if (!targetAsset) {
          res.status(404).json({ error: `Katalogda varlık bulunamadı: ${assetId}` });
          return;
        }

        const match = dataUrl.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/);
        if (!match) {
          res.status(400).json({ error: 'Geçersiz görsel dataUrl formatı.' });
          return;
        }

        const rawBuf = Buffer.from(match[2], 'base64');
        const { default: sharp } = await import('sharp');
        const optimized = await sharp(rawBuf)
          .resize(800, 600, { fit: 'cover', kernel: 'lanczos3' })
          .jpeg({ quality: 86, mozjpeg: true })
          .toBuffer();

        const outDir = path.resolve(__dirname, 'public', 'assets', 'room-renders');
        await fs.mkdir(outDir, { recursive: true });
        const outPath = path.join(outDir, `${assetId}.jpg`);
        await fs.writeFile(outPath, optimized);

        // Live-update in-memory catalog so immediately refreshing the app shows the new render
        targetAsset.roomRenderUrl = `/assets/room-renders/${assetId}.jpg`;
        roomRenderOverrides.set(assetId, targetAsset.roomRenderUrl);

        res.json({
          ok: true,
          assetId,
          url: targetAsset.roomRenderUrl,
          bytes: optimized.length,
        });
      } catch (err) {
        console.error('batch-render/save error:', err);
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Render kaydedilirken hata oluştu.',
        });
      }
    },
  );

  // Serve generated studio thumbnails & local static assets immediately in both dev and production
  app.use(
    '/assets',
    express.static(path.resolve(__dirname, 'public', 'assets'), {
      maxAge: process.env.NODE_ENV === 'production' ? '7d' : 0,
    }),
  );

  // Mount Vite dev server in development or serve built dist/ in production
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: !disableHmr,
        ws: disableHmr ? false : undefined,
        watch: disableHmr ? null : {},
      },
      appType: 'spa',
    });
    if (disableHmr) {
      app.get('/@vite/client', (_req: Request, res: Response) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
      });
    }
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MimarKatalog full-stack server running at http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
