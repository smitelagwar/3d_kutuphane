import { normalizeTurkish } from './catalogLogic';
import {
  PRESET_TURKISH_PALETTES_WAVE2,
  TURKISH_PBR_MATERIALS_WAVE2,
} from './pbrMaterialLibraryWave2';
import {
  PRESET_TURKISH_PALETTES_WAVE3,
  TURKISH_BRAND_QUARRY_GROUPS as TURKISH_BRAND_QUARRY_GROUPS_WAVE3,
  TURKISH_PBR_MATERIALS_WAVE3,
  type BrandQuarryFilterGroup,
} from './pbrMaterialLibraryWave3';
import {
  PRESET_TURKISH_PALETTES_WAVE4,
  TURKISH_BRAND_QUARRY_GROUPS_WAVE4,
  TURKISH_PBR_MATERIALS_WAVE4,
} from './pbrMaterialLibraryWave4';

export const TURKISH_BRAND_QUARRY_GROUPS: BrandQuarryFilterGroup[] = [
  ...TURKISH_BRAND_QUARRY_GROUPS_WAVE3,
  ...TURKISH_BRAND_QUARRY_GROUPS_WAVE4,
];

export type { BrandQuarryFilterGroup };

export type PbrMaterialCategory =
  | 'Doğal Taş & Mermer'
  | 'Ahşap & Parke'
  | 'Sıva & Mikrobeton'
  | 'Kumaş & Deri'
  | 'Metal & Armatür'
  | 'Seramik & Dış Cephe';

export type PbrSourceKind = 'polyhaven-cc0' | 'procedural-cycles';

export type PbrResolution = '1k' | '2k' | '4k';

export type ProceduralArchetype =
  | 'calacatta_viola'
  | 'vein_cut_travertine'
  | 'brushed_brass'
  | 'satin_bronze'
  | 'powder_coat_black'
  | 'brushed_inox'
  | 'gunmetal_pvd'
  | 'boucle_fabric'
  | 'zellige_tile'
  | 'fluted_glass'
  | 'afyon_sugar_marble'
  | 'emperador_dark_marble'
  | 'mugla_lilac_marble'
  | 'hamam_marmara_stripe'
  | 'fluted_walnut_slat'
  | 'boiserie_satin_lacquer'
  | 'velvet_emerald_sheen'
  | 'corten_villa_steel'
  | 'smoked_mirror_bronze'
  | 'low_e_arch_glass'
  | 'pool_turquoise_water'
  | 'pool_mosaic_glass'
  | 'terracotta_breeze_block'
  | 'led_warm_cove_3000k'
  | 'turkish_breccia_marble'
  | 'turkish_lightning_marble'
  | 'turkish_cloudy_marble'
  | 'turkish_banded_travertine'
  | 'turkish_backlit_onyx'
  | 'turkish_crystalline_granite'
  | 'engineered_quartz_slab'
  | 'porcelain_rectified_marble'
  | 'porcelain_rectified_stone'
  | 'porcelain_wood_plank_20x120'
  | 'ceramic_metro_beveled'
  | 'ceramic_kitkat_fluted'
  | 'ceramic_hexagon_tile'
  | 'ceramic_3d_fluted_wall'
  | 'turkish_iznik_cini'
  | 'turkish_alacati_karo'
  | 'porcelain_terrazzo_venetian'
  | 'laminate_plank_4v'
  | 'laminate_herringbone_macar'
  | 'laminate_chevron_45'
  | 'marble_bookmatch_vein'
  | 'fluted_stone_panel'
  | 'ceramic_handcrafted_10x30'
  | 'pebble_mosaic_r11'
  | 'supramat_cabinet_panel'
  | 'boiserie_wall_molding'
  | 'exterior_fugali_cladding'
  | 'exterior_wpc_slat';

export interface PolyHavenTextureRef {
  assetId: string;
  /** Default Poly Haven suffix is 'diff'; e.g. brown_leather uses 'albedo', brick_wall_001 uses 'diffuse' */
  diffKey?: 'diff' | 'albedo' | 'diffuse';
  /** Default Poly Haven suffix is 'disp'; brick_wall_001 uses 'displacement' */
  dispKey?: 'disp' | 'displacement';
}

export interface PbrMaterialAsset {
  id: string;
  slug: string;
  name: string;
  turkishSubtitle: string;
  category: PbrMaterialCategory;
  sourceKind: PbrSourceKind;
  license: 'CC0 1.0 (Poly Haven)' | 'CC0 Prosedürel (MimarKatalog)';
  /** Optional real-world Turkish ceramic brand or natural marble quarry provenance */
  brandOrQuarry?: string;
  seriesName?: string;
  commercialFormat?: string;
  surfaceFinish?: string;
  /** Real-world physical seamless tile size in centimeters (for 1:1 metric Blender UV mapping) */
  tileSizeCm: { width: number; height: number };
  /** Base physical shader calibration */
  baseHex: string;
  secondaryHex: string;
  accentHex?: string;
  roughness: number;
  metalness: number;
  ior: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  sheen?: number;
  sheenRoughness?: number;
  anisotropy?: number;
  transmission?: number;
  normalStrength: number;
  displacementScaleCm: number;
  /** Architectural usage rooms */
  roomUses: string[];
  architecturalNote: string;
  blenderTip: string;
  searchKeywords: string[];
  /** Verified Poly Haven CC0 texture source (when sourceKind === 'polyhaven-cc0') */
  polyHaven?: PolyHavenTextureRef;
  /** Bespoke procedural Cycles/EEVEE archetype (when sourceKind === 'procedural-cycles') */
  proceduralArchetype?: ProceduralArchetype;
  /** Recommended default 3D preview geometry */
  defaultPreviewMesh: 'sphere' | 'corner' | 'cloth' | 'slab';
}

export interface PbrTuningState {
  uvScale: number; // multiplier: 0.25 .. 4.0 (1.0 = exact 1:1 metric scale)
  roughnessMultiplier: number; // 0.3 .. 1.8
  normalStrength: number; // 0.0 .. 2.0
  tintHex: string; // '#FFFFFF' = neutral
  tintStrength: number; // 0.0 .. 0.6
  resolution: PbrResolution;
  markAsAsset: boolean;
  assignToSelected: boolean;
}

export interface PbrFilterState {
  query: string;
  category: PbrMaterialCategory | 'Tümü';
  source: PbrSourceKind | 'all';
  brandGroupId?: string;
}

export interface ArchitecturalMaterialPalette {
  id: string;
  name: string;
  subtitle: string;
  projectType: string;
  materialIds: string[];
}

export const PBR_CATEGORIES: PbrMaterialCategory[] = [
  'Doğal Taş & Mermer',
  'Ahşap & Parke',
  'Sıva & Mikrobeton',
  'Kumaş & Deri',
  'Metal & Armatür',
  'Seramik & Dış Cephe',
];

export const DEFAULT_PBR_TUNING: PbrTuningState = {
  uvScale: 1.0,
  roughnessMultiplier: 1.0,
  normalStrength: 1.0,
  tintHex: '#FFFFFF',
  tintStrength: 0.0,
  resolution: '2k',
  markAsAsset: true,
  assignToSelected: true,
};

export interface ResolvedPolyHavenMaps {
  thumbnailUrl: string;
  diffuseUrl: string;
  normalGlUrl: string;
  roughnessUrl: string;
  displacementUrl: string;
}

export function resolvePolyHavenMapUrls(
  ref: PolyHavenTextureRef,
  resolution: PbrResolution = '2k',
): ResolvedPolyHavenMaps {
  const id = ref.assetId;
  const diffKey = ref.diffKey ?? 'diff';
  const dispKey = ref.dispKey ?? 'disp';
  const base = `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/${resolution}/${id}`;
  return {
    thumbnailUrl: `https://cdn.polyhaven.com/asset_img/thumbs/${id}.png?width=512`,
    diffuseUrl: `${base}/${id}_${diffKey}_${resolution}.jpg`,
    normalGlUrl: `${base}/${id}_nor_gl_${resolution}.jpg`,
    roughnessUrl: `${base}/${id}_rough_${resolution}.jpg`,
    displacementUrl: `${base}/${id}_${dispKey}_${resolution}.jpg`,
  };
}

export const TURKISH_PBR_MATERIALS: PbrMaterialAsset[] = [
  // =========================================================================
  // 1. DOĞAL TAŞ & MERMER (8)
  // =========================================================================
  {
    id: 'tr-pbr-marmara-beyaz-mermer',
    slug: 'marmara_beyaz_mermer',
    name: 'Marmara & Calacatta Beyaz Mermer',
    turkishSubtitle: 'Cilalı damarlı beyaz mermer plaka (150×150 cm)',
    category: 'Doğal Taş & Mermer',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 150, height: 150 },
    baseHex: '#ECEAE5',
    secondaryHex: '#9A9EA3',
    roughness: 0.14,
    metalness: 0.0,
    ior: 1.54,
    clearcoat: 0.35,
    clearcoatRoughness: 0.08,
    normalStrength: 0.45,
    displacementScaleCm: 0.2,
    roomUses: ['Mutfak', 'Banyo', 'Salon', 'Antre'],
    architecturalNote:
      'Mutfak adası şelale tezgahları, banyo duvarları ve Parisien antre zeminlerinde yüksek ışık yansıması sağlar.',
    blenderTip: 'Cycles’ta Coat Weight 0.35 ile ıslak-cilalı mermer fresnel yansıması güçlenir.',
    searchKeywords: ['mermer', 'marble', 'calacatta', 'marmara', 'beyaz mermer', 'tezgah', 'banyo'],
    polyHaven: { assetId: 'marble_01' },
    defaultPreviewMesh: 'slab',
  },
  {
    id: 'tr-proc-calacatta-viola',
    slug: 'calacatta_viola_mermer',
    name: 'Calacatta Viola Bordo Damarlı Mermer',
    turkishSubtitle: 'Prosedürel İtalyan breşiya & vişne damarlı lüks mermer',
    category: 'Doğal Taş & Mermer',
    sourceKind: 'procedural-cycles',
    license: 'CC0 Prosedürel (MimarKatalog)',
    tileSizeCm: { width: 160, height: 160 },
    baseHex: '#F2ECE4',
    secondaryHex: '#592330',
    accentHex: '#8C6268',
    roughness: 0.12,
    metalness: 0.0,
    ior: 1.55,
    clearcoat: 0.65,
    clearcoatRoughness: 0.06,
    normalStrength: 0.35,
    displacementScaleCm: 0.15,
    roomUses: ['Mutfak', 'Banyo', 'Salon'],
    architecturalNote:
      'Architectural Digest mutfak tezgahları, şömine giydirmeleri ve butik spa lavabo blokları için sonsuz çözünürlüklü prosedürel mermer.',
    blenderTip: 'Object koordinatı kullanır; UV açmadan büyük mutfak adalarına kesintisiz bookmatch görünümü verir.',
    searchKeywords: ['calacatta viola', 'bordo mermer', 'mor mermer', 'lüks tezgah', 'şömine', 'viola'],
    proceduralArchetype: 'calacatta_viola',
    defaultPreviewMesh: 'slab',
  },
  {
    id: 'tr-proc-denizli-damarli-traverten',
    slug: 'denizli_damarli_traverten',
    name: 'Denizli Damar Kesim (Vein-Cut) Traverten',
    turkishSubtitle: 'Honlu, doğal mikro gözenekli yatay damarlı Türk traverteni',
    category: 'Doğal Taş & Mermer',
    sourceKind: 'procedural-cycles',
    license: 'CC0 Prosedürel (MimarKatalog)',
    tileSizeCm: { width: 120, height: 120 },
    baseHex: '#D8CAB6',
    secondaryHex: '#B6A287',
    accentHex: '#8E795E',
    roughness: 0.56,
    metalness: 0.0,
    ior: 1.52,
    normalStrength: 0.72,
    displacementScaleCm: 0.45,
    roomUses: ['Banyo', 'Salon', 'Antre', 'Dış Cephe'],
    architecturalNote:
      'Bodrum ve Çeşme villa banyoları, traverten orta sehpalar ve kemerli nişlerde sıcak doğal taş dokusu üretir.',
    blenderTip: 'Yatay gözenekler Wave + Voronoi kombinasyonuyla üretilir; tekrarsız geniş duvar kaplamaları için idealdir.',
    searchKeywords: ['traverten', 'denizli traverten', 'vein cut', 'honlu taş', 'doğal taş', 'spa banyo'],
    proceduralArchetype: 'vein_cut_travertine',
    defaultPreviewMesh: 'corner',
  },
  {
    id: 'tr-pbr-denizli-honed-traverten',
    slug: 'denizli_honlu_kirec_karo',
    name: 'Honlu Kireçtaşı & Traverten Zemin Karosu',
    turkishSubtitle: 'Derzli mat iç mekan doğal taş döşeme (190×190 cm)',
    category: 'Doğal Taş & Mermer',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 190, height: 190 },
    baseHex: '#DDD5C7',
    secondaryHex: '#BEB4A4',
    roughness: 0.48,
    metalness: 0.0,
    ior: 1.5,
    normalStrength: 0.8,
    displacementScaleCm: 0.6,
    roomUses: ['Antre', 'Banyo', 'Mutfak', 'Salon'],
    architecturalNote:
      'Geniş antre holleri, mutfak zeminleri ve yazlık villa salonlarında parlama yapmayan ipeksi mat doğal taş karosu.',
    blenderTip: 'Displacement değerini 0.004–0.006 m aralığında tutarak ince mimari derz derinliği elde edin.',
    searchKeywords: ['kireçtaşı', 'limestone', 'traverten karo', 'zemin taşı', 'antre zemin', 'karo'],
    polyHaven: { assetId: 'interior_tiles' },
    defaultPreviewMesh: 'corner',
  },
  {
    id: 'tr-pbr-akdeniz-terrazzo',
    slug: 'akdeniz_terrazzo_zemin',
    name: 'Akdeniz & İtalyan Terrazzo Karo',
    turkishSubtitle: 'Doğal mermer kırıklı mat terrazzo yüzey (200×200 cm)',
    category: 'Doğal Taş & Mermer',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 200, height: 200 },
    baseHex: '#D8D1C6',
    secondaryHex: '#7A6F64',
    roughness: 0.34,
    metalness: 0.0,
    ior: 1.52,
    clearcoat: 0.2,
    normalStrength: 0.65,
    displacementScaleCm: 0.35,
    roomUses: ['Banyo', 'Mutfak', 'Antre', 'Çamaşır Odası'],
    architecturalNote:
      'Modern butik banyo, çamaşır odası tezgahı ve Akdeniz tarzı antrelerde karakterli mermer agregalı yüzey.',
    blenderTip: 'Roughness çarpanını 0.8’e düşürerek cilalı terrazzo, 1.25’e çıkararak honlu mat görünüm alabilirsiniz.',
    searchKeywords: ['terrazzo', 'mozaik zemin', 'mermer kırıklı', 'banyo zemin', 'akdeniz'],
    polyHaven: { assetId: 'terrazzo_tiles' },
    defaultPreviewMesh: 'slab',
  },
  {
    id: 'tr-pbr-banyo-mermer-mozaik',
    slug: 'banyo_mermer_mozaik',
    name: 'Spa Banyo Doğal Mermer Mozaik',
    turkishSubtitle: 'Duş içi ve ıslak hacim doğal taş mozaik (200×200 cm)',
    category: 'Doğal Taş & Mermer',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 200, height: 200 },
    baseHex: '#C9C4BC',
    secondaryHex: '#8C857B',
    roughness: 0.36,
    metalness: 0.0,
    ior: 1.52,
    normalStrength: 0.9,
    displacementScaleCm: 0.55,
    roomUses: ['Banyo'],
    architecturalNote:
      'Walk-in duş zeminleri, hamam kurnası duvarları ve niş içlerinde kaymaz doğal taş mozaik dokusu.',
    blenderTip: 'Duş zemininde UV ölçeğini 1.5x artırarak daha zarif küçük taş mozaik ritmi yakalayın.',
    searchKeywords: ['mozaik', 'mermer mozaik', 'duş zemin', 'hamam', 'banyo duvar'],
    polyHaven: { assetId: 'marble_mosaic_tiles' },
    defaultPreviewMesh: 'corner',
  },
  {
    id: 'tr-pbr-antrasit-granit',
    slug: 'antrasit_granit_plaka',
    name: 'Fırçalı Antrasit Granit Zemin & Tezgah',
    turkishSubtitle: 'Koyu gri kristal dokulu dayanıklı granit karo (230×230 cm)',
    category: 'Doğal Taş & Mermer',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 230, height: 230 },
    baseHex: '#4E5156',
    secondaryHex: '#2E3136',
    roughness: 0.38,
    metalness: 0.0,
    ior: 1.54,
    normalStrength: 0.75,
    displacementScaleCm: 0.5,
    roomUses: ['Mutfak', 'Antre', 'Dış Cephe', 'Banyo'],
    architecturalNote:
      'Modern villa giriş basamakları, koyu mutfak tezgahları ve apartman lobi zeminleri için antrasit granit.',
    blenderTip: 'Altın saat güneşinde mikro kristal parlamaları için Roughness çarpanını 0.75 seviyesinde kullanın.',
    searchKeywords: ['granit', 'antrasit taş', 'koyu zemin', 'basamak', 'lobi', 'tezgah'],
    polyHaven: { assetId: 'granite_tile' },
    defaultPreviewMesh: 'slab',
  },
  {
    id: 'tr-pbr-villa-buyuk-plaka-tas',
    slug: 'villa_buyuk_plaka_tas',
    name: 'Büyük Format Villa Teras & Hol Taşı',
    turkishSubtitle: 'Geniş derzli doğal kesme plaka taş döşeme (237×237 cm)',
    category: 'Doğal Taş & Mermer',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 237, height: 237 },
    baseHex: '#C5BEB2',
    secondaryHex: '#948C80',
    roughness: 0.62,
    metalness: 0.0,
    ior: 1.5,
    normalStrength: 0.95,
    displacementScaleCm: 0.85,
    roomUses: ['Dış Cephe', 'Antre', 'Salon'],
    architecturalNote:
      'Villa pergola altı teras döşemeleri, veranda ve geniş giriş avlularında doğal taş plaka ritmi.',
    blenderTip: 'Dış mekan renderlarında Cycles Adaptive Subdivision ile Displacement açık tutulduğunda kenar kırıkları gerçekçi görünür.',
    searchKeywords: ['plaka taş', 'teras taşı', 'veranda', 'avlu', 'dış mekan zemin', 'slab'],
    polyHaven: { assetId: 'slab_tiles' },
    defaultPreviewMesh: 'corner',
  },

  // =========================================================================
  // 2. AHŞAP & PARKE (8)
  // =========================================================================
  {
    id: 'tr-pbr-baliksirti-mese-parke',
    slug: 'baliksirti_mese_parke',
    name: 'Balıksırtı Doğal Meşe Lamine Parke',
    turkishSubtitle: 'İpek mat cilalı klasik balıksırtı (Herringbone) parke (340×340 cm)',
    category: 'Ahşap & Parke',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 340, height: 340 },
    baseHex: '#B68C61',
    secondaryHex: '#8D6740',
    roughness: 0.34,
    metalness: 0.0,
    ior: 1.5,
    clearcoat: 0.18,
    clearcoatRoughness: 0.24,
    normalStrength: 0.7,
    displacementScaleCm: 0.3,
    roomUses: ['Salon', 'Yatak Odası', 'Antre', 'Çalışma Odası'],
    architecturalNote:
      'İstanbul Nişantaşı/Suadiye daireleri ve modern villa salonlarının imza zemini; pencereden gelen ışığı yumuşak kırar.',
    blenderTip: 'Gerçek 340×340 cm ölçeğiyle tek tık yerleşir; daha sıcak bal rengi için hafif kehribar ton ekleyin.',
    searchKeywords: ['balıksırtı', 'herringbone', 'parke', 'meşe parke', 'lamine parke', 'salon zemin'],
    polyHaven: { assetId: 'herringbone_parquet' },
    defaultPreviewMesh: 'corner',
  },
  {
    id: 'tr-pbr-chevron-mese-parke',
    slug: 'chevron_mese_parke',
    name: 'Fransız Chevron / Diyagonal Meşe Parke',
    turkishSubtitle: 'Parisien tarzı 45° diyagonal doğal ahşap parke (236×236 cm)',
    category: 'Ahşap & Parke',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 236, height: 236 },
    baseHex: '#AD8258',
    secondaryHex: '#7D5A39',
    roughness: 0.38,
    metalness: 0.0,
    ior: 1.5,
    normalStrength: 0.75,
    displacementScaleCm: 0.35,
    roomUses: ['Salon', 'Yatak Odası', 'Antre'],
    architecturalNote:
      'Çıtalı boiserie duvarlarla eşleşen Fransız klasik-modern daire ve rezidans projeleri için diyagonal parke.',
    blenderTip: 'Oda yönüne göre Mapping Z rotasyonunu 45° çevirerek pencereye paralel çizgi oluşturabilirsiniz.',
    searchKeywords: ['chevron', 'fransız parke', 'diyagonal parke', 'parisien', 'meşe', 'zemin'],
    polyHaven: { assetId: 'diagonal_parquet' },
    defaultPreviewMesh: 'corner',
  },
  {
    id: 'tr-pbr-klasik-masif-parke',
    slug: 'klasik_masif_parke',
    name: 'Klasik Dikdörtgen Masif Meşe Parke',
    turkishSubtitle: 'Doğal hareli sıcak masif ahşap döşeme (225×225 cm)',
    category: 'Ahşap & Parke',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 225, height: 225 },
    baseHex: '#B2885E',
    secondaryHex: '#84603E',
    roughness: 0.42,
    metalness: 0.0,
    ior: 1.5,
    normalStrength: 0.7,
    displacementScaleCm: 0.3,
    roomUses: ['Salon', 'Yatak Odası', 'Çalışma Odası'],
    architecturalNote:
      'Sakin ve zamansız apartman içi yaşam alanları ile çocuk/genç odalarında sıcak doğal ahşap zemini.',
    blenderTip: 'Mat yağlı parke hissi için Roughness çarpanını 1.15 olarak bırakın.',
    searchKeywords: ['masif parke', 'dikdörtgen parke', 'ahşap zemin', 'meşe', 'yatak odası'],
    polyHaven: { assetId: 'rectangular_parquet' },
    defaultPreviewMesh: 'corner',
  },
  {
    id: 'tr-pbr-dogal-mese-kaplama',
    slug: 'dogal_mese_kaplama',
    name: 'Doğal Meşe Mobilya & Mutfak Kaplaması',
    turkishSubtitle: 'İnce damarlı doğal meşe kaplama (Oak Veneer, 183×183 cm)',
    category: 'Ahşap & Parke',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 183, height: 183 },
    baseHex: '#C7A377',
    secondaryHex: '#9D7B52',
    roughness: 0.46,
    metalness: 0.0,
    ior: 1.5,
    normalStrength: 0.55,
    displacementScaleCm: 0.2,
    roomUses: ['Mutfak', 'Yatak Odası', 'Salon', 'Antre'],
    architecturalNote:
      'Lineadecor/İntema tarzı meşe mutfak dolapları, akustik duvar çıtaları, TV üniteleri ve giyinme dolapları için birebir.',
    blenderTip: 'Dolap kapaklarında dikey damar yönü için UV’de 90° döndürme kontrolü yapın.',
    searchKeywords: ['meşe kaplama', 'oak veneer', 'mutfak dolabı', 'ahşap kaplama', 'çıta', 'mobilya'],
    polyHaven: { assetId: 'oak_veneer_01' },
    defaultPreviewMesh: 'slab',
  },
  {
    id: 'tr-pbr-amerikan-ceviz-kaplama',
    slug: 'amerikan_ceviz_kaplama',
    name: 'Amerikan Ceviz Mobilya & TV Ünitesi Kaplaması',
    turkishSubtitle: 'Zengin sıcak kahve damarlı doğal ceviz (100×100 cm)',
    category: 'Ahşap & Parke',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 100, height: 100 },
    baseHex: '#6F4A32',
    secondaryHex: '#482D1D',
    roughness: 0.38,
    metalness: 0.0,
    ior: 1.5,
    clearcoat: 0.12,
    normalStrength: 0.55,
    displacementScaleCm: 0.2,
    roomUses: ['Salon', 'Mutfak', 'Yatak Odası', 'Çalışma Odası'],
    architecturalNote:
      'Lazzoni/Enza tarzı lüks ceviz yemek masaları, başlık lambri duvarları, çalışma masaları ve mutfak ada kaplamaları.',
    blenderTip: 'Fırçalı pirinç veya kaşmir lake ile eşleştirildiğinde yüksek kontrastlı lüks iç mekan üretir.',
    searchKeywords: ['amerikan ceviz', 'walnut', 'ceviz kaplama', 'tv ünitesi', 'yemek masası', 'ahşap'],
    polyHaven: { assetId: 'walnut_veneer_02' },
    defaultPreviewMesh: 'slab',
  },
  {
    id: 'tr-pbr-genis-plank-parke',
    slug: 'genis_plank_mese_parke',
    name: 'Geniş Plank Modern Meşe Parke',
    turkishSubtitle: 'Minimal derzli geniş şeritli lamine zemin (170×170 cm)',
    category: 'Ahşap & Parke',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 170, height: 170 },
    baseHex: '#BE9B74',
    secondaryHex: '#937350',
    roughness: 0.4,
    metalness: 0.0,
    ior: 1.5,
    normalStrength: 0.65,
    displacementScaleCm: 0.25,
    roomUses: ['Salon', 'Yatak Odası', 'Mutfak', 'Çalışma Odası'],
    architecturalNote:
      'Japandi ve İskandinav villa/daire iç mekanlarında temiz, modern, kesintisiz geniş plank ahşap döşeme.',
    blenderTip: 'Geniş salonlarda UV ölçeğini 0.85 yaparak ekstra uzun 220 cm mimari plank efekti oluşturabilirsiniz.',
    searchKeywords: ['geniş plank', 'lamine parke', 'laminat', 'japandi zemin', 'iskandinav parke'],
    polyHaven: { assetId: 'laminate_floor_02' },
    defaultPreviewMesh: 'corner',
  },
  {
    id: 'tr-pbr-fume-koyu-ceviz',
    slug: 'fume_koyu_ceviz_ahsap',
    name: 'Füme Koyu Ceviz & Espresso Mimari Ahşap',
    turkishSubtitle: 'Koyu dumanlı lüks ahşap cephe ve mobilya yüzeyi (200×200 cm)',
    category: 'Ahşap & Parke',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 200, height: 200 },
    baseHex: '#3B2C24',
    secondaryHex: '#231A15',
    roughness: 0.44,
    metalness: 0.0,
    ior: 1.5,
    normalStrength: 0.65,
    displacementScaleCm: 0.3,
    roomUses: ['Salon', 'Yatak Odası', 'Mutfak', 'Antre'],
    architecturalNote:
      'Penthouse giyinme odaları, füme camlı dolap gövdeleri, villa pivot kapıları ve koyu kitaplık modülleri için.',
    blenderTip: 'İç LED aydınlatmalı dolaplarda koyu ahşap damarları 2700K sıcak ışıkla çok dramatik okunur.',
    searchKeywords: ['füme ahşap', 'koyu ceviz', 'espresso ahşap', 'penthouse', 'giyinme odası'],
    polyHaven: { assetId: 'dark_wood' },
    defaultPreviewMesh: 'slab',
  },
  {
    id: 'tr-pbr-masif-mese-deck',
    slug: 'masif_mese_teras_deck',
    name: 'Masif Ahşap Villa Teras & Tavan Lambri',
    turkishSubtitle: 'Dış mekan deck ve pergola tavan ahşabı (120×120 cm)',
    category: 'Ahşap & Parke',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 120, height: 120 },
    baseHex: '#9C7853',
    secondaryHex: '#6E5135',
    roughness: 0.64,
    metalness: 0.0,
    ior: 1.5,
    normalStrength: 0.9,
    displacementScaleCm: 0.6,
    roomUses: ['Dış Cephe', 'Salon'],
    architecturalNote:
      'Havuz kenarı iroko/teak deck döşemeleri, veranda tavan lambrileri ve dış cephe ahşap giydirmeleri için.',
    blenderTip: 'Teak/iroko sıcaklığı için Ton Sıcaklığına hafif kızıl-kehribar (#D89B65) %20 tint uygulayın.',
    searchKeywords: ['deck', 'iroko', 'teak', 'teras ahşap', 'tavan lambri', 'havuz kenarı', 'dış cephe'],
    polyHaven: { assetId: 'oak_wood_planks' },
    defaultPreviewMesh: 'corner',
  },

  // =========================================================================
  // 3. SIVA & MİKROBETON (5)
  // =========================================================================
  {
    id: 'tr-pbr-mat-beyaz-alci-siva',
    slug: 'mat_beyaz_alci_siva',
    name: 'Mat Beyaz Mimari Alçı & Saten Duvar',
    turkishSubtitle: 'İnce dokulu sıcak kırık beyaz iç mekan duvarı (100×100 cm)',
    category: 'Sıva & Mikrobeton',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 100, height: 100 },
    baseHex: '#F2F0EC',
    secondaryHex: '#E0DDD6',
    roughness: 0.78,
    metalness: 0.0,
    ior: 1.46,
    normalStrength: 0.45,
    displacementScaleCm: 0.15,
    roomUses: ['Salon', 'Yatak Odası', 'Antre', 'Mutfak'],
    architecturalNote:
      'Kusursuz düz CGI duvar görünümünü kırarak gerçek fırça/rulo mikro dokusu veren galeri kalitesinde duvar boyası.',
    blenderTip: 'Asla %100 saf beyaz (#FFFFFF) kullanmayın; bu dokunun 0.85 albedo değeri Cycles GI ışığını gerçekçi sektirir.',
    searchKeywords: ['beyaz duvar', 'alçı sıva', 'saten boya', 'iç cephe boya', 'kırık beyaz', 'plaster'],
    polyHaven: { assetId: 'white_plaster_02' },
    defaultPreviewMesh: 'corner',
  },
  {
    id: 'tr-pbr-kasmir-kirec-boya',
    slug: 'kasmir_kirec_boya_siva',
    name: 'Kaşmir & Sıcak Kum Kireç Sıva (Limewash)',
    turkishSubtitle: 'Akdeniz ve Japandi duvarlar için doğal mineral sıva (300×300 cm)',
    category: 'Sıva & Mikrobeton',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 300, height: 300 },
    baseHex: '#DDD2C2',
    secondaryHex: '#C5B7A3',
    roughness: 0.82,
    metalness: 0.0,
    ior: 1.46,
    normalStrength: 0.65,
    displacementScaleCm: 0.35,
    roomUses: ['Salon', 'Yatak Odası', 'Antre', 'Dış Cephe'],
    architecturalNote:
      'Bodrum/Urla villaları ve Wabi-Sabi iç mekanların vazgeçilmez sıcak kaşmir-bej mineral kireç boyası.',
    blenderTip: '300×300 cm geniş tarama alanı sayesinde büyük villa duvarlarında tekrarlama (tiling) belli olmaz.',
    searchKeywords: ['limewash', 'kireç sıva', 'kireç boya', 'kaşmir duvar', 'kum sıva', 'bej duvar'],
    polyHaven: { assetId: 'beige_wall_001' },
    defaultPreviewMesh: 'corner',
  },
  {
    id: 'tr-pbr-sicak-gri-mikrobeton',
    slug: 'sicak_gri_mikrobeton',
    name: 'Sıcak Gri Mikrobeton & Mala Sıva',
    turkishSubtitle: 'Derzsiz modern banyo ve loft zemin/duvar mikrobetonu (150×150 cm)',
    category: 'Sıva & Mikrobeton',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 150, height: 150 },
    baseHex: '#B9B5AE',
    secondaryHex: '#948F88',
    roughness: 0.54,
    metalness: 0.0,
    ior: 1.48,
    clearcoat: 0.1,
    normalStrength: 0.6,
    displacementScaleCm: 0.25,
    roomUses: ['Banyo', 'Salon', 'Mutfak', 'Antre'],
    architecturalNote:
      'Derzsiz spa banyo duvarları, minimalist mutfak tezgahları ve modern rezidans zeminlerinde ipeksi mikrobeton.',
    blenderTip: 'Islak hacim vernikli mikrobeton için Roughness çarpanını 0.72 seviyesine çekin.',
    searchKeywords: ['mikrobeton', 'microcement', 'mala sıva', 'gri sıva', 'banyo duvar', 'derzsiz zemin'],
    polyHaven: { assetId: 'plaster_grey_04' },
    defaultPreviewMesh: 'corner',
  },
  {
    id: 'tr-pbr-wabisabi-villa-siva',
    slug: 'wabisabi_villa_ic_siva',
    name: 'Wabi-Sabi El Çekimi Villa Sıvası',
    turkishSubtitle: 'Organik mala izli karakterli Akdeniz sıvası (320×320 cm)',
    category: 'Sıva & Mikrobeton',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 320, height: 320 },
    baseHex: '#CFC9BF',
    secondaryHex: '#A7A095',
    roughness: 0.84,
    metalness: 0.0,
    ior: 1.46,
    normalStrength: 0.85,
    displacementScaleCm: 0.5,
    roomUses: ['Salon', 'Yatak Odası', 'Dış Cephe'],
    architecturalNote:
      'Kemerli nişler, şömine bacaları ve Bodrum dış cephelerinde gün ışığıyla kabartması belirginleşen el sıvası.',
    blenderTip: 'Yandan gelen grazing (sıyırma) güneş ışığında Normal Strength 1.2 ile nefes kesen doku derinliği verir.',
    searchKeywords: ['wabi sabi', 'el sıvası', 'villa sıva', 'dekoratif sıva', 'kemer duvar', 'dış cephe sıva'],
    polyHaven: { assetId: 'plastered_wall_04' },
    defaultPreviewMesh: 'corner',
  },
  {
    id: 'tr-pbr-brut-mimari-beton',
    slug: 'brut_mimari_beton',
    name: 'Brüt Mimari Beton Duvar & Kolon',
    turkishSubtitle: 'Doğal hava boşluklu modern brüt beton (123×123 cm)',
    category: 'Sıva & Mikrobeton',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 123, height: 123 },
    baseHex: '#9C9A96',
    secondaryHex: '#73716D',
    roughness: 0.76,
    metalness: 0.0,
    ior: 1.48,
    normalStrength: 0.9,
    displacementScaleCm: 0.55,
    roomUses: ['Dış Cephe', 'Salon', 'Çalışma Odası'],
    architecturalNote:
      'Çağdaş minimalist Türk villalarının brüt beton cepheleri, galeri merdiven duvarları ve loft kolonları için.',
    blenderTip: 'Ceviz ahşap ve sıcak 2700K lineer LED profille birleştiğinde Architectural Digest kontrastı yaratır.',
    searchKeywords: ['brüt beton', 'beton duvar', 'concrete', 'loft', 'villa cephe', 'kolon'],
    polyHaven: { assetId: 'rough_concrete' },
    defaultPreviewMesh: 'slab',
  },

  // =========================================================================
  // 4. KUMAŞ & DERİ (7)
  // =========================================================================
  {
    id: 'tr-proc-krem-bukle',
    slug: 'wabisabi_krem_bukle_kumas',
    name: 'Wabi-Sabi Krem Bukle Döşemelik Kumaş',
    turkishSubtitle: 'Prosedürel ilmek dokulu & Sheen yumuşak bukle kumaş',
    category: 'Kumaş & Deri',
    sourceKind: 'procedural-cycles',
    license: 'CC0 Prosedürel (MimarKatalog)',
    tileSizeCm: { width: 22, height: 22 },
    baseHex: '#EFEAE0',
    secondaryHex: '#D8CFC0',
    accentHex: '#C4B7A4',
    roughness: 0.92,
    metalness: 0.0,
    ior: 1.45,
    sheen: 0.92,
    sheenRoughness: 0.65,
    normalStrength: 1.15,
    displacementScaleCm: 0.25,
    roomUses: ['Salon', 'Yatak Odası'],
    architecturalNote:
      'Kavisli koltuklar, berjerler, puflar ve yatak başlıklarında son yılların en çok talep edilen krem bukle kumaşı.',
    blenderTip: 'Blender 4.x Principled BSDF Sheen Weight 0.92 kenar tüylenmesini (fuzz) doğal kadifemsi yumuşatır.',
    searchKeywords: ['bukle', 'boucle', 'krem koltuk', 'kumaş', 'döşemelik', 'berjer', 'wabi sabi'],
    proceduralArchetype: 'boucle_fabric',
    defaultPreviewMesh: 'cloth',
  },
  {
    id: 'tr-pbr-dogal-ham-keten',
    slug: 'dogal_ham_keten_kumas',
    name: 'Doğal Ham Keten Döşemelik & Fon Perde',
    turkishSubtitle: 'Nefes alan organik dokuma keten tekstil (27×27 cm)',
    category: 'Kumaş & Deri',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 27, height: 27 },
    baseHex: '#D9CFC0',
    secondaryHex: '#B6A894',
    roughness: 0.88,
    metalness: 0.0,
    ior: 1.45,
    sheen: 0.65,
    sheenRoughness: 0.55,
    normalStrength: 0.85,
    displacementScaleCm: 0.15,
    roomUses: ['Salon', 'Yatak Odası', 'Yemek & Mutfak'],
    architecturalNote:
      'Köşe koltuklar, yemek sandalyeleri, yatak örtüleri ve yerden tavana tül/fon perdelerde gerçek dokuma hissi.',
    blenderTip: 'Perdelerde ışık geçirgenliği için Principled BSDF içinde Subsurface veya Translucent BSDF %15 karıştırın.',
    searchKeywords: ['keten', 'linen', 'perde', 'koltuk kumaşı', 'yatak örtüsü', 'doğal kumaş'],
    polyHaven: { assetId: 'rough_linen' },
    defaultPreviewMesh: 'cloth',
  },
  {
    id: 'tr-pbr-baliksirti-yun-dokuma',
    slug: 'baliksirti_yun_kumas',
    name: 'Balıksırtı Yün Dokuma Koltuk Kumaşı',
    turkishSubtitle: 'İnce balıksırtı örgülü sıcak yün döşemelik (27×28 cm)',
    category: 'Kumaş & Deri',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 27, height: 28 },
    baseHex: '#ABA49A',
    secondaryHex: '#7D766D',
    roughness: 0.9,
    metalness: 0.0,
    ior: 1.45,
    sheen: 0.78,
    sheenRoughness: 0.6,
    normalStrength: 0.9,
    displacementScaleCm: 0.15,
    roomUses: ['Salon', 'Çalışma Odası', 'Yatak Odası'],
    architecturalNote:
      'Modern maskülen salon berjerleri, L koltuk minderleri ve ev ofisi akustik duvar panelleri için yün dokuma.',
    blenderTip: 'Vizon, adaçayı veya antrasit tonlama için Ton Sıcaklığı rengini seçip %35 tint uygulayın.',
    searchKeywords: ['yün kumaş', 'balıksırtı kumaş', 'dokuma', 'koltuk', 'berjer', 'tekstil'],
    polyHaven: { assetId: 'poly_wool_herringbone' },
    defaultPreviewMesh: 'cloth',
  },
  {
    id: 'tr-pbr-kadife-dosemelik',
    slug: 'kadife_dosemelik_kumas',
    name: 'Lüks Mat Kadife Döşemelik (Sheen PBR)',
    turkishSubtitle: 'Zengin ışık kırılımlı döşemelik kadife (28×27 cm)',
    category: 'Kumaş & Deri',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 28, height: 27 },
    baseHex: '#7E2B34',
    secondaryHex: '#4E161D',
    roughness: 0.82,
    metalness: 0.0,
    ior: 1.45,
    sheen: 1.0,
    sheenRoughness: 0.42,
    normalStrength: 0.75,
    displacementScaleCm: 0.12,
    roomUses: ['Salon', 'Yatak Odası', 'Antre'],
    architecturalNote:
      'Vişne, zümrüt yeşil veya lacivert vurgulu berjerler, antre bankları ve butik yatak başlıkları için kadife.',
    blenderTip: 'Sheen Weight 1.0 sayesinde kıvrım kenarlarında gerçek kadife parlaması otomatik oluşur.',
    searchKeywords: ['kadife', 'velvet', 'bordo kadife', 'berjer', 'antre bankı', 'yatak başlığı'],
    polyHaven: { assetId: 'velour_velvet' },
    defaultPreviewMesh: 'cloth',
  },
  {
    id: 'tr-pbr-ipek-saten-tekstil',
    slug: 'sampanya_saten_tekstil',
    name: 'Şampanya İpek-Saten Kırlent & Tekstil',
    turkishSubtitle: 'Zarif parlak kırlent ve yatak örtüsü kumaşı (26×27 cm)',
    category: 'Kumaş & Deri',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 26, height: 27 },
    baseHex: '#D9C29B',
    secondaryHex: '#B2966C',
    roughness: 0.42,
    metalness: 0.05,
    ior: 1.48,
    sheen: 0.65,
    sheenRoughness: 0.3,
    normalStrength: 0.55,
    displacementScaleCm: 0.1,
    roomUses: ['Yatak Odası', 'Salon'],
    architecturalNote:
      'Ebeveyn yatak odası dekoratif kırlentleri, yatak şalı (runner) ve klasik-modern perde bağları için.',
    blenderTip: 'Kırlentlerde Cloth Simulation veya Sculpt kıvrımlarıyla birleştiğinde saten ışık oyunu canlı görünür.',
    searchKeywords: ['saten', 'ipek', 'kırlent', 'şampanya', 'yatak tekstili', 'perde'],
    polyHaven: { assetId: 'crepe_satin' },
    defaultPreviewMesh: 'cloth',
  },
  {
    id: 'tr-pbr-konyak-anilin-deri',
    slug: 'konyak_anilin_deri',
    name: 'Konyak / Taba Hakiki Anilin Deri',
    turkishSubtitle: 'Doğal gözenekli ve kırışıklı lüks berjer derisi (40×40 cm)',
    category: 'Kumaş & Deri',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 40, height: 40 },
    baseHex: '#7F4A2D',
    secondaryHex: '#522C18',
    roughness: 0.36,
    metalness: 0.0,
    ior: 1.5,
    clearcoat: 0.15,
    clearcoatRoughness: 0.35,
    normalStrength: 0.8,
    displacementScaleCm: 0.18,
    roomUses: ['Salon', 'Çalışma Odası', 'Antre'],
    architecturalNote:
      'İtalyan tarzı konyak deri berjerler, yönetici çalışma koltukları, deri yatak başlıkları ve yemek sandalyeleri.',
    blenderTip: 'Natural anilin deri parlaması için Roughness çarpanını 0.9–1.0 arasında tutun.',
    searchKeywords: ['konyak deri', 'taba deri', 'leather', 'hakiki deri', 'berjer', 'koltuk'],
    polyHaven: { assetId: 'brown_leather', diffKey: 'albedo' },
    defaultPreviewMesh: 'cloth',
  },
  {
    id: 'tr-pbr-fildisi-nappa-deri',
    slug: 'fildisi_nappa_deri',
    name: 'Fildişi / Krem Yumuşak Nappa Deri',
    turkishSubtitle: 'İnce taneli modern açık renk döşemelik deri (30×30 cm)',
    category: 'Kumaş & Deri',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 30, height: 30 },
    baseHex: '#EAE4DA',
    secondaryHex: '#CFC7BA',
    roughness: 0.38,
    metalness: 0.0,
    ior: 1.5,
    clearcoat: 0.12,
    normalStrength: 0.65,
    displacementScaleCm: 0.12,
    roomUses: ['Salon', 'Yemek & Mutfak', 'Yatak Odası'],
    architecturalNote:
      'Minimalist krem deri yemek sandalyeleri, bar tabureleri, giyinme odası puf ve yatak başlığı panelleri.',
    blenderTip: 'Hafif sıcak kaşmir tonuna çekmek için #E6DAC8 ile %20 tint ekleyebilirsiniz.',
    searchKeywords: ['beyaz deri', 'krem deri', 'nappa', 'sandalye derisi', 'bar taburesi', 'puf'],
    polyHaven: { assetId: 'leather_white' },
    defaultPreviewMesh: 'cloth',
  },

  // =========================================================================
  // 5. METAL & ARMATÜR (5 — 100% Prosedürel Cycles/EEVEE Hassas Anizotropik)
  // =========================================================================
  {
    id: 'tr-proc-fircali-pirinc',
    slug: 'fircali_saten_pirinc',
    name: 'Fırçalı Saten Pirinç (Armatür & Profil)',
    turkishSubtitle: 'Anizotropik yönlü fırça izli Artema/Grohe tarzı sıcak pirinç',
    category: 'Metal & Armatür',
    sourceKind: 'procedural-cycles',
    license: 'CC0 Prosedürel (MimarKatalog)',
    tileSizeCm: { width: 25, height: 25 },
    baseHex: '#D4B06A',
    secondaryHex: '#A78440',
    accentHex: '#EAD19A',
    roughness: 0.24,
    metalness: 0.96,
    ior: 1.5,
    anisotropy: 0.78,
    normalStrength: 0.32,
    displacementScaleCm: 0.02,
    roomUses: ['Banyo', 'Mutfak', 'Salon', 'Antre'],
    architecturalNote:
      'Banyo lavabo/duş bataryaları, mutfak kulpları, dresuar metal profilleri ve halka LED avize gövdelerinde standart lüks metal.',
    blenderTip: 'Blender 4.x Principled BSDF Anisotropic 0.78 + yönlü Noise ile gerçek CNC torna/fırça yansıması verir.',
    searchKeywords: ['pirinç', 'brass', 'gold', 'altın metal', 'batarya', 'kulp', 'armatür', 'fırçalı'],
    proceduralArchetype: 'brushed_brass',
    defaultPreviewMesh: 'sphere',
  },
  {
    id: 'tr-proc-saten-antik-bronz',
    slug: 'saten_mimari_bronz',
    name: 'Saten Mimari Bronz (Doğrama & Aksesuar)',
    turkishSubtitle: 'Sıcak kahve-bronz fırçalı mimari metal kaplama',
    category: 'Metal & Armatür',
    sourceKind: 'procedural-cycles',
    license: 'CC0 Prosedürel (MimarKatalog)',
    tileSizeCm: { width: 30, height: 30 },
    baseHex: '#8E6B4F',
    secondaryHex: '#5E4430',
    accentHex: '#B69274',
    roughness: 0.28,
    metalness: 0.94,
    ior: 1.5,
    anisotropy: 0.68,
    normalStrength: 0.35,
    displacementScaleCm: 0.02,
    roomUses: ['Salon', 'Mutfak', 'Banyo', 'Dış Cephe'],
    architecturalNote:
      'Villa alüminyum doğrama profilleri, füme camlı giyinme dolabı çerçeveleri, merdiven korkulukları ve mimari aplikler.',
    blenderTip: 'Traverten ve Amerikan cevizi ile birlikte kullanıldığında en dengeli sıcak mimari metal tonudur.',
    searchKeywords: ['bronz', 'bronze', 'saten bronz', 'doğrama', 'profil', 'korkuluk', 'aplik'],
    proceduralArchetype: 'satin_bronze',
    defaultPreviewMesh: 'sphere',
  },
  {
    id: 'tr-proc-mat-siyah-ral9005',
    slug: 'mat_siyah_aluminyum_ral9005',
    name: 'Mat Siyah Elektrostatik Alüminyum (RAL 9005)',
    turkishSubtitle: 'İnce tekstürlü elektrostatik toz boya mimari profil & havlupan',
    category: 'Metal & Armatür',
    sourceKind: 'procedural-cycles',
    license: 'CC0 Prosedürel (MimarKatalog)',
    tileSizeCm: { width: 20, height: 20 },
    baseHex: '#1F2124',
    secondaryHex: '#121315',
    accentHex: '#35383D',
    roughness: 0.38,
    metalness: 0.82,
    ior: 1.5,
    normalStrength: 0.26,
    displacementScaleCm: 0.01,
    roomUses: ['Banyo', 'Mutfak', 'Salon', 'Dış Cephe'],
    architecturalNote:
      'Duşakabin profilleri, mat siyah havlupanlar, bioklimatik pergola taşıyıcıları, ray spotlar ve sehpa ayakları.',
    blenderTip: 'Tam #000000 yerine #1F2124 albedo kullanılarak köşe ışık vurgularının kaybolması önlenmiştir.',
    searchKeywords: ['mat siyah', 'ral 9005', 'alüminyum', 'toz boya', 'duşakabin', 'pergola', 'havlupan'],
    proceduralArchetype: 'powder_coat_black',
    defaultPreviewMesh: 'sphere',
  },
  {
    id: 'tr-proc-fircali-inox-celik',
    slug: 'fircali_inox_paslanmaz_celik',
    name: 'Fırçalı İnox Paslanmaz Çelik (Ankastre)',
    turkishSubtitle: 'Anizotropik 304 kalite mutfak evye ve ankastre çelik',
    category: 'Metal & Armatür',
    sourceKind: 'procedural-cycles',
    license: 'CC0 Prosedürel (MimarKatalog)',
    tileSizeCm: { width: 25, height: 25 },
    baseHex: '#CDD1D6',
    secondaryHex: '#9FA5AC',
    accentHex: '#E5E8EC',
    roughness: 0.22,
    metalness: 0.98,
    ior: 1.5,
    anisotropy: 0.84,
    normalStrength: 0.28,
    displacementScaleCm: 0.01,
    roomUses: ['Mutfak', 'Banyo', 'Çamaşır Odası'],
    architecturalNote:
      'Bosch/Siemens ankastre fırın ve buzdolabı ön yüzeyleri, Franke paslanmaz mutfak evyeleri ve davlumbazlar.',
    blenderTip: 'Evye ve ankastre cihazlarda Bevel modifier (1–2 mm) ile birleştiğinde kenar parlamaları kusursuzlaşır.',
    searchKeywords: ['inox', 'paslanmaz çelik', 'steel', 'ankastre', 'evye', 'krom', 'mutfak'],
    proceduralArchetype: 'brushed_inox',
    defaultPreviewMesh: 'sphere',
  },
  {
    id: 'tr-proc-gunmetal-antrasit-metal',
    slug: 'gunmetal_pvd_antrasit_metal',
    name: 'Füme Gunmetal / PVD Antrasit Armatür',
    turkishSubtitle: 'Titanyum füme saten banyo bataryası ve lüks kulp metali',
    category: 'Metal & Armatür',
    sourceKind: 'procedural-cycles',
    license: 'CC0 Prosedürel (MimarKatalog)',
    tileSizeCm: { width: 25, height: 25 },
    baseHex: '#4B4F56',
    secondaryHex: '#2E3137',
    accentHex: '#6F7580',
    roughness: 0.24,
    metalness: 0.96,
    ior: 1.5,
    anisotropy: 0.72,
    normalStrength: 0.3,
    displacementScaleCm: 0.01,
    roomUses: ['Banyo', 'Mutfak', 'Salon'],
    architecturalNote:
      'Yeni nesil lüks banyo bataryaları (PVD Füme / Gunmetal), gizli duş setleri ve modern kapı kolları için.',
    blenderTip: 'Siyah kadar sert değil, krom kadar soğuk değil — traverten ve gri mermer banyolarda mükemmel uyum sağlar.',
    searchKeywords: ['gunmetal', 'füme metal', 'pvd', 'antrasit batarya', 'kapı kolu', 'armatür'],
    proceduralArchetype: 'gunmetal_pvd',
    defaultPreviewMesh: 'sphere',
  },

  // =========================================================================
  // 6. SERAMİK & DIŞ CEPHE (7)
  // =========================================================================
  {
    id: 'tr-proc-zumrut-zellige',
    slug: 'zumrut_el_yapimi_zellige',
    name: 'El Yapımı Zümrüt Yeşil Zellige Seramik',
    turkishSubtitle: 'Prosedürel sırlı, karolar arası hafif ton & eğim dalgalı seramik',
    category: 'Seramik & Dış Cephe',
    sourceKind: 'procedural-cycles',
    license: 'CC0 Prosedürel (MimarKatalog)',
    tileSizeCm: { width: 60, height: 60 },
    baseHex: '#1D5B4C',
    secondaryHex: '#144439',
    accentHex: '#2E7866',
    roughness: 0.16,
    metalness: 0.0,
    ior: 1.52,
    clearcoat: 0.9,
    clearcoatRoughness: 0.07,
    normalStrength: 0.85,
    displacementScaleCm: 0.25,
    roomUses: ['Banyo', 'Mutfak'],
    architecturalNote:
      'Butik otel banyoları ve mutfak tezgah arası (backsplash) için her karosu hafifçe farklı ışık yansıtan Fas/Akdeniz Zellige seramiği.',
    blenderTip: 'Blender düğüm ağacı her bir 10×10 cm karoya rastgele hafif normal eğimi ve ton farkı vererek el yapımı cam sırrı taklit eder.',
    searchKeywords: ['zellige', 'zümrüt seramik', 'yeşil fayans', 'tezgah arası', 'banyo seramik', 'sırlı karo'],
    proceduralArchetype: 'zellige_tile',
    defaultPreviewMesh: 'corner',
  },
  {
    id: 'tr-proc-yivli-fluted-cam',
    slug: 'mimari_yivli_fluted_cam',
    name: 'Mimari Yivli (Fluted / Reeded) Cam',
    turkishSubtitle: 'Dikey oluklu buzlu-kırılımlı duşakabin & bölme camı (IOR 1.52)',
    category: 'Seramik & Dış Cephe',
    sourceKind: 'procedural-cycles',
    license: 'CC0 Prosedürel (MimarKatalog)',
    tileSizeCm: { width: 40, height: 40 },
    baseHex: '#E5ECEB',
    secondaryHex: '#C4D2D0',
    accentHex: '#FFFFFF',
    roughness: 0.14,
    metalness: 0.0,
    ior: 1.52,
    clearcoat: 0.85,
    clearcoatRoughness: 0.04,
    transmission: 0.88,
    normalStrength: 1.1,
    displacementScaleCm: 0.35,
    roomUses: ['Banyo', 'Salon', 'Mutfak', 'Antre'],
    architecturalNote:
      'Modern duşakabin camları, antre-salon cam bölmeleri, vitrin kapakları ve giyinme odası sürgülü camları için.',
    blenderTip: 'Cycles’ta Light Paths → Transmission bounces en az 8 olmalı; cam panele Solidify (8 mm) verin.',
    searchKeywords: ['fluted cam', 'yivli cam', 'reeded glass', 'duşakabin camı', 'bölme cam', 'vitrin camı'],
    proceduralArchetype: 'fluted_glass',
    defaultPreviewMesh: 'slab',
  },
  {
    id: 'tr-pbr-bodrum-kesme-tas',
    slug: 'bodrum_alacati_tas_duvar',
    name: 'Bodrum / Alaçatı Doğal Taş Villa Cephesi',
    turkishSubtitle: 'Dış cephe yığma doğal taş duvar (170×170 cm)',
    category: 'Seramik & Dış Cephe',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 170, height: 170 },
    baseHex: '#B8ADA0',
    secondaryHex: '#847B70',
    roughness: 0.86,
    metalness: 0.0,
    ior: 1.5,
    normalStrength: 1.25,
    displacementScaleCm: 2.2,
    roomUses: ['Dış Cephe', 'Salon'],
    architecturalNote:
      'Bodrum, Çeşme ve Alaçatı taş villalarının dış cepheleri, bahçe ihata duvarları ve şömine bacaları için.',
    blenderTip: 'Dış cephe güneşinde gerçek taş derinliği için Displacement Scale 0.02 m + Subdivision kullanın.',
    searchKeywords: ['bodrum taşı', 'alaçatı taşı', 'taş duvar', 'villa dış cephe', 'yığma taş', 'stone wall'],
    polyHaven: { assetId: 'stone_wall_04' },
    defaultPreviewMesh: 'corner',
  },
  {
    id: 'tr-pbr-urla-kufeki-tasi',
    slug: 'urla_kesme_kufeki_tasi',
    name: 'Urla / Ege Büyük Kesme Küfeki Taşı',
    turkishSubtitle: 'Blok kesim sıcak kumtaşı mimari cephe (300×300 cm)',
    category: 'Seramik & Dış Cephe',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 300, height: 300 },
    baseHex: '#CBBBA2',
    secondaryHex: '#9E8D74',
    roughness: 0.84,
    metalness: 0.0,
    ior: 1.5,
    normalStrength: 1.15,
    displacementScaleCm: 1.6,
    roomUses: ['Dış Cephe', 'Antre'],
    architecturalNote:
      'Ege ve Akdeniz çağdaş taş villaları, kemerli giriş revakları ve avlu duvarları için kesme küfeki/kumtaşı.',
    blenderTip: 'Altın saat (3400K) Nishita güneş ışığında sıcak bal tonu çok doğal canlanır.',
    searchKeywords: ['küfeki', 'kumtaşı', 'sandstone', 'urla villa', 'kesme taş', 'dış cephe'],
    polyHaven: { assetId: 'large_sandstone_blocks_01' },
    defaultPreviewMesh: 'corner',
  },
  {
    id: 'tr-pbr-loft-harman-tugla',
    slug: 'loft_harman_tugla_duvar',
    name: 'Loft & Villa Cephe Harman Tuğlası',
    turkishSubtitle: 'Sıcak pişmiş kil harman tuğla duvar (300×300 cm)',
    category: 'Seramik & Dış Cephe',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 300, height: 300 },
    baseHex: '#9C5B44',
    secondaryHex: '#6E3C2B',
    roughness: 0.82,
    metalness: 0.0,
    ior: 1.5,
    normalStrength: 1.1,
    displacementScaleCm: 1.2,
    roomUses: ['Dış Cephe', 'Salon', 'Çalışma Odası'],
    architecturalNote:
      'Karaköy/Cihangir loft iç mekanları, modern tuğla villa cepheleri ve şömine/barbekü alanları için.',
    blenderTip: 'Siyah çelik profiller ve Amerikan cevizi ile birlikte sıcak endüstriyel loft atmosferi oluşturur.',
    searchKeywords: ['tuğla', 'harman tuğla', 'brick', 'loft duvar', 'kırmızı tuğla', 'dış cephe'],
    polyHaven: { assetId: 'brick_wall_001', diffKey: 'diffuse', dispKey: 'displacement' },
    defaultPreviewMesh: 'corner',
  },
  {
    id: 'tr-pbr-akdeniz-kiremit-cati',
    slug: 'akdeniz_kiremit_villa_cati',
    name: 'Akdeniz Kiremit Villa Çatısı',
    turkishSubtitle: 'Geleneksel kavisli pişmiş kil çatı kiremidi (250×250 cm)',
    category: 'Seramik & Dış Cephe',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 250, height: 250 },
    baseHex: '#A65B41',
    secondaryHex: '#7A3E2A',
    roughness: 0.78,
    metalness: 0.0,
    ior: 1.5,
    normalStrength: 1.25,
    displacementScaleCm: 2.5,
    roomUses: ['Dış Cephe'],
    architecturalNote:
      'Ege, Akdeniz ve Marmara müstakil villa çatı renderlarında drone ve cephe açıları için gerçekçi kiremit.',
    blenderTip: 'Kuşbakışı drone videolarında çatı eğimi boyunca oluk yönünün aşağı baktığından emin olun.',
    searchKeywords: ['kiremit', 'çatı', 'roof', 'villa çatı', 'akdeniz çatı', 'dış cephe'],
    polyHaven: { assetId: 'clay_roof_tiles_02' },
    defaultPreviewMesh: 'slab',
  },
  {
    id: 'tr-pbr-havuz-teras-tasi',
    slug: 'havuz_kenari_teras_tasi',
    name: 'Kaymaz Havuz Kenarı & Bahçe Teras Taşı',
    turkishSubtitle: 'Dış mekana dayanıklı doğal dokulu teras döşemesi (215×215 cm)',
    category: 'Seramik & Dış Cephe',
    sourceKind: 'polyhaven-cc0',
    license: 'CC0 1.0 (Poly Haven)',
    tileSizeCm: { width: 215, height: 215 },
    baseHex: '#BDB5A8',
    secondaryHex: '#8E867B',
    roughness: 0.7,
    metalness: 0.0,
    ior: 1.5,
    normalStrength: 0.95,
    displacementScaleCm: 0.9,
    roomUses: ['Dış Cephe'],
    architecturalNote:
      'Villa yüzme havuzu çevresi, bioklimatik pergola altı oturma alanı ve bahçe yürüyüş yolları için.',
    blenderTip: 'Havuz kenarında ıslak taş efekti için Roughness çarpanını 0.45’e düşürerek güneş parıltısı ekleyebilirsiniz.',
    searchKeywords: ['havuz kenarı', 'teras taşı', 'bahçe zemin', 'patio', 'dış mekan', 'kaymaz taş'],
    polyHaven: { assetId: 'patio_tiles' },
    defaultPreviewMesh: 'corner',
  },
  ...TURKISH_PBR_MATERIALS_WAVE2,
  ...TURKISH_PBR_MATERIALS_WAVE3,
  ...TURKISH_PBR_MATERIALS_WAVE4,
];

export const PRESET_TURKISH_PALETTES: ArchitecturalMaterialPalette[] = [
  {
    id: 'palette-bodrum-villa',
    name: 'Bodrum Taş & Traverten Villa',
    subtitle: 'Ege yazlık villa dış & iç mekan bütünleşik malzeme seti',
    projectType: 'Müstakil Villa',
    materialIds: [
      'tr-proc-denizli-damarli-traverten',
      'tr-pbr-kasmir-kirec-boya',
      'tr-pbr-bodrum-kesme-tas',
      'tr-pbr-dogal-ham-keten',
      'tr-proc-saten-antik-bronz',
    ],
  },
  {
    id: 'palette-parisien-daire',
    name: 'Parisien Kaşmir & Calacatta Daire',
    subtitle: 'Boiserie duvar, chevron parke, Calacatta Viola ve saten pirinç',
    projectType: 'Lüks Daire',
    materialIds: [
      'tr-proc-calacatta-viola',
      'tr-pbr-chevron-mese-parke',
      'tr-pbr-mat-beyaz-alci-siva',
      'tr-pbr-kadife-dosemelik',
      'tr-proc-fircali-pirinc',
    ],
  },
  {
    id: 'palette-japandi-salon',
    name: 'Japandi Meşe & Bukle Salon',
    subtitle: 'Balıksırtı meşe, krem bukle, sıcak sıva ve mat siyah detaylar',
    projectType: 'Modern Salon',
    materialIds: [
      'tr-pbr-baliksirti-mese-parke',
      'tr-proc-krem-bukle',
      'tr-pbr-wabisabi-villa-siva',
      'tr-pbr-dogal-mese-kaplama',
      'tr-proc-mat-siyah-ral9005',
    ],
  },
  {
    id: 'palette-spa-banyo',
    name: 'Zümrüt Zellige & Pirinç Spa Banyo',
    subtitle: 'El yapımı Zellige, mikrobeton, yivli cam ve fırçalı pirinç',
    projectType: 'Spa Banyo',
    materialIds: [
      'tr-proc-zumrut-zellige',
      'tr-pbr-sicak-gri-mikrobeton',
      'tr-proc-yivli-fluted-cam',
      'tr-pbr-marmara-beyaz-mermer',
      'tr-proc-fircali-pirinc',
    ],
  },
  ...PRESET_TURKISH_PALETTES_WAVE2,
  ...PRESET_TURKISH_PALETTES_WAVE3,
  ...PRESET_TURKISH_PALETTES_WAVE4,
];

export function filterPbrMaterials(
  materials: PbrMaterialAsset[],
  filters: PbrFilterState,
): PbrMaterialAsset[] {
  const q = normalizeTurkish(filters.query.trim());
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const activeBrandGroup =
    filters.brandGroupId && filters.brandGroupId !== 'all'
      ? TURKISH_BRAND_QUARRY_GROUPS.find((g) => g.id === filters.brandGroupId)
      : undefined;

  return materials.filter((mat) => {
    if (filters.category !== 'Tümü' && mat.category !== filters.category) {
      return false;
    }
    if (filters.source !== 'all' && mat.sourceKind !== filters.source) {
      return false;
    }
    const haystack = normalizeTurkish(
      [
        mat.name,
        mat.turkishSubtitle,
        mat.category,
        mat.brandOrQuarry ?? '',
        mat.seriesName ?? '',
        mat.commercialFormat ?? '',
        mat.surfaceFinish ?? '',
        mat.architecturalNote,
        ...mat.roomUses,
        ...mat.searchKeywords,
      ].join(' '),
    );
    if (activeBrandGroup && activeBrandGroup.matchTokens.length > 0) {
      const matchesBrand = activeBrandGroup.matchTokens.some((tok) =>
        haystack.includes(normalizeTurkish(tok)),
      );
      if (!matchesBrand) return false;
    }
    if (tokens.length === 0) return true;
    return tokens.every((t) => haystack.includes(t));
  });
}

function hexToLinearTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const toLin = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return [Number(toLin(r).toFixed(4)), Number(toLin(g).toFixed(4)), Number(toLin(b).toFixed(4))];
}

function pyVec4(hex: string): string {
  const [r, g, b] = hexToLinearTuple(hex);
  return `(${r}, ${g}, ${b}, 1.0)`;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function buildBlenderHelpersSnippet(): string {
  return `def _set_input(node, names, value):
    for name in names:
        sock = node.inputs.get(name)
        if sock is not None:
            sock.default_value = value
            return sock
    return None

def _get_input(node, names):
    for name in names:
        sock = node.inputs.get(name)
        if sock is not None:
            return sock
    return None

def _download_texture(url, dest_path):
    if os.path.exists(dest_path) and os.path.getsize(dest_path) > 1024:
        return dest_path
    os.makedirs(os.path.dirname(dest_path), exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": "MimarKatalog-Blender/5.3"})
    with urllib.request.urlopen(req, timeout=30) as resp, open(dest_path, "wb") as out:
        out.write(resp.read())
    return dest_path

def _ensure_mat_nodes(mat):
    """Blender 5.0–5.3: Yeni materyallerde node_tree varsayılan açıktır; use_nodes eski sürümler içindir."""
    if bpy.app.version < (5, 0, 0) and hasattr(mat, "use_nodes"):
        mat.use_nodes = True
    return mat.node_tree

def _load_image_node(nodes, url, local_path, colorspace, location):
    tex = nodes.new("ShaderNodeTexImage")
    tex.location = location
    try:
        path = _download_texture(url, local_path)
        img = bpy.data.images.load(path, check_existing=True)
        img.colorspace_settings.name = colorspace
        tex.image = img
    except Exception as exc:
        print(f"[MimarKatalog] Doku indirilemedi ({url}): {exc}")
    return tex

def _find_local_pbr_maps(slug, tex_root=None):
    search_dirs = []
    try:
        script_file = globals().get("__file__")
        if script_file:
            search_dirs.append(os.path.dirname(os.path.abspath(script_file)))
    except Exception:
        pass
    if bpy.data.filepath:
        blend_dir = os.path.dirname(bpy.data.filepath)
        search_dirs.append(blend_dir)
        search_dirs.append(os.path.join(blend_dir, slug))
    if tex_root:
        search_dirs.append(tex_root)
        search_dirs.append(os.path.join(tex_root, slug))
    for d in search_dirs:
        if not d or not os.path.isdir(d):
            continue
        for res in ("2k", "1k"):
            diff = os.path.join(d, f"{slug}_diff_{res}.png")
            if os.path.isfile(diff):
                return {
                    "diff": diff,
                    "nor_gl": os.path.join(d, f"{slug}_nor_gl_{res}.png"),
                    "rough": os.path.join(d, f"{slug}_rough_{res}.png"),
                    "disp": os.path.join(d, f"{slug}_disp_{res}.png"),
                    "ao": os.path.join(d, f"{slug}_ao_{res}.png"),
                }
    return None

def _wire_local_pbr_maps(nodes, links, mapping, bsdf, out, maps, normal_strength, disp_scale):
    def _load_local(path, colorspace, loc):
        if not path or not os.path.isfile(path):
            return None
        tex = nodes.new("ShaderNodeTexImage")
        tex.location = loc
        img = bpy.data.images.load(path, check_existing=True)
        img.colorspace_settings.name = colorspace
        tex.image = img
        links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
        return tex

    tex_diff = _load_local(maps.get("diff"), "sRGB", (-460, 380))
    tex_ao = _load_local(maps.get("ao"), "Non-Color", (-460, 120))
    tex_rough = _load_local(maps.get("rough"), "Non-Color", (-460, -140))
    tex_nor = _load_local(maps.get("nor_gl"), "Non-Color", (-460, -400))
    tex_disp = _load_local(maps.get("disp"), "Non-Color", (-460, -660))

    if tex_diff is not None and tex_ao is not None:
        ao_mix = nodes.new("ShaderNodeMix")
        ao_mix.data_type = 'RGBA'
        ao_mix.blend_type = 'MULTIPLY'
        ao_mix.location = (-80, 260)
        ao_mix.inputs["Factor"].default_value = 0.45
        links.new(tex_diff.outputs["Color"], ao_mix.inputs[6])
        links.new(tex_ao.outputs["Color"], ao_mix.inputs[7])
        links.new(ao_mix.outputs[2], bsdf.inputs["Base Color"])
    elif tex_diff is not None:
        links.new(tex_diff.outputs["Color"], bsdf.inputs["Base Color"])
    if tex_rough is not None:
        links.new(tex_rough.outputs["Color"], bsdf.inputs["Roughness"])
    if tex_nor is not None:
        nor_map = nodes.new("ShaderNodeNormalMap")
        nor_map.location = (160, -340)
        nor_map.inputs["Strength"].default_value = normal_strength
        links.new(tex_nor.outputs["Color"], nor_map.inputs["Color"])
        links.new(nor_map.outputs["Normal"], bsdf.inputs["Normal"])
    if tex_disp is not None and disp_scale > 0.0:
        disp = nodes.new("ShaderNodeDisplacement")
        disp.location = (520, -480)
        disp.inputs["Midlevel"].default_value = 0.5
        disp.inputs["Scale"].default_value = disp_scale
        links.new(tex_disp.outputs["Color"], disp.inputs["Height"])
        links.new(disp.outputs["Displacement"], out.inputs["Displacement"])`;
}

export function buildSingleMaterialFunctionCode(
  mat: PbrMaterialAsset,
  tuning: PbrTuningState,
): string {
  const fnName = `build_mat_${mat.slug}`;
  const scaleX = Number((100 / Math.max(10, mat.tileSizeCm.width) * tuning.uvScale).toFixed(4));
  const scaleY = Number((100 / Math.max(10, mat.tileSizeCm.height) * tuning.uvScale).toFixed(4));
  const effRough = Number(clamp(mat.roughness * tuning.roughnessMultiplier, 0.02, 1.0).toFixed(3));
  const effNormal = Number(clamp(mat.normalStrength * tuning.normalStrength, 0.0, 2.5).toFixed(3));
  const dispMeters = Number(((mat.displacementScaleCm / 100) * tuning.normalStrength).toFixed(4));
  const tintStrength = Number(clamp(tuning.tintStrength, 0, 0.85).toFixed(3));
  const safeName = mat.name.replace(/"/g, '\\"');
  const safeDesc = mat.architecturalNote.replace(/"/g, '\\"');
  const tagsList = [...mat.roomUses, mat.category, 'MimarKatalog'].map((t) => `"${t}"`).join(', ');

  const assetMarkBlock = tuning.markAsAsset
    ? `
    try:
        mat.asset_mark()
        mat.asset_data.description = "${safeDesc}"
        mat.asset_data.author = "MimarKatalog PBR"
        for tag in [${tagsList}]:
            mat.asset_data.tags.new(tag, skip_if_exists=True)
    except Exception:
        pass`
    : '';

  if (mat.sourceKind === 'polyhaven-cc0' && mat.polyHaven) {
    const urls = resolvePolyHavenMapUrls(mat.polyHaven, tuning.resolution);
    return `def ${fnName}(tex_root):
    mat = bpy.data.materials.get("${safeName}") or bpy.data.materials.new(name="${safeName}")
    nt = _ensure_mat_nodes(mat)
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    out.location = (900, 0)

    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (540, 0)
    _set_input(bsdf, ("Metallic",), ${mat.metalness})
    _set_input(bsdf, ("IOR",), ${mat.ior})
    ${mat.clearcoat ? `_set_input(bsdf, ("Coat Weight", "Clearcoat"), ${mat.clearcoat})` : ''}
    ${mat.clearcoatRoughness ? `_set_input(bsdf, ("Coat Roughness", "Clearcoat Roughness"), ${mat.clearcoatRoughness})` : ''}
    ${mat.sheen ? `_set_input(bsdf, ("Sheen Weight", "Sheen"), ${mat.sheen})` : ''}
    ${mat.sheenRoughness ? `_set_input(bsdf, ("Sheen Roughness",), ${mat.sheenRoughness})` : ''}
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tc = nodes.new("ShaderNodeTexCoord")
    tc.location = (-960, 0)
    mapping = nodes.new("ShaderNodeMapping")
    mapping.location = (-740, 0)
    mapping.inputs["Scale"].default_value = (${scaleX}, ${scaleY}, ${scaleX})
    links.new(tc.outputs["UV"], mapping.inputs["Vector"])

    mat_dir = os.path.join(tex_root, "${mat.slug}_${tuning.resolution}")
    tex_diff = _load_image_node(nodes, "${urls.diffuseUrl}", os.path.join(mat_dir, "diff.jpg"), "sRGB", (-420, 320))
    tex_rough = _load_image_node(nodes, "${urls.roughnessUrl}", os.path.join(mat_dir, "rough.jpg"), "Non-Color", (-420, 20))
    tex_nor = _load_image_node(nodes, "${urls.normalGlUrl}", os.path.join(mat_dir, "nor_gl.jpg"), "Non-Color", (-420, -280))
    tex_disp = _load_image_node(nodes, "${urls.displacementUrl}", os.path.join(mat_dir, "disp.jpg"), "Non-Color", (-420, -580))

    for t in (tex_diff, tex_rough, tex_nor, tex_disp):
        links.new(mapping.outputs["Vector"], t.inputs["Vector"])

    # Base Color + Opsiyonel Ton Sıcaklığı
    if ${tintStrength} > 0.001:
        mix_col = nodes.new("ShaderNodeMix")
        mix_col.data_type = "RGBA"
        mix_col.blend_type = "MULTIPLY"
        mix_col.location = (120, 320)
        mix_col.inputs["Factor"].default_value = ${tintStrength}
        mix_col.inputs[7].default_value = ${pyVec4(tuning.tintHex)}
        links.new(tex_diff.outputs["Color"], mix_col.inputs[6])
        links.new(mix_col.outputs[2], bsdf.inputs["Base Color"])
    else:
        links.new(tex_diff.outputs["Color"], bsdf.inputs["Base Color"])

    # Roughness Çarpanı (Kalibre Edilmiş)
    rough_mult = nodes.new("ShaderNodeMath")
    rough_mult.operation = "MULTIPLY"
    rough_mult.use_clamp = True
    rough_mult.location = (120, 20)
    rough_mult.inputs[1].default_value = ${Number(tuning.roughnessMultiplier.toFixed(3))}
    links.new(tex_rough.outputs["Color"], rough_mult.inputs[0])
    links.new(rough_mult.outputs["Value"], bsdf.inputs["Roughness"])

    # Normal Map (OpenGL)
    nor_map = nodes.new("ShaderNodeNormalMap")
    nor_map.location = (120, -280)
    nor_map.inputs["Strength"].default_value = ${effNormal}
    links.new(tex_nor.outputs["Color"], nor_map.inputs["Color"])
    links.new(nor_map.outputs["Normal"], bsdf.inputs["Normal"])

    # Gerçek Metrik Displacement (Blender 5.3 mat.displacement_method)
    if hasattr(mat, "displacement_method"):
        mat.displacement_method = "BOTH"
    disp = nodes.new("ShaderNodeDisplacement")
    disp.location = (540, -480)
    disp.inputs["Midlevel"].default_value = 0.5
    disp.inputs["Scale"].default_value = ${dispMeters}
    links.new(tex_disp.outputs["Color"], disp.inputs["Height"])
    links.new(disp.outputs["Displacement"], out.inputs["Displacement"])
${assetMarkBlock}
    return mat`;
  }

  // Bespoke 100% Procedural Cycles/EEVEE Principled BSDF graphs
  const arch = mat.proceduralArchetype ?? 'brushed_brass';
  let procBody = '';

  if (arch === 'calacatta_viola') {
    procBody = `
    links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    noise_macro = nodes.new("ShaderNodeTexNoise")
    noise_macro.location = (-440, 260)
    noise_macro.inputs["Scale"].default_value = 2.6
    noise_macro.inputs["Detail"].default_value = 10.0
    noise_macro.inputs["Roughness"].default_value = 0.62
    noise_macro.inputs["Distortion"].default_value = 1.65
    links.new(mapping.outputs["Vector"], noise_macro.inputs["Vector"])

    vor = nodes.new("ShaderNodeTexVoronoi")
    vor.location = (-440, -40)
    vor.feature = "DISTANCE_TO_EDGE"
    vor.inputs["Scale"].default_value = 4.2
    links.new(noise_macro.outputs["Color"], vor.inputs["Vector"])

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.location = (-120, 220)
    cr = ramp.color_ramp
    cr.elements[0].position = 0.0
    cr.elements[0].color = ${pyVec4(mat.secondaryHex)}
    e_mid = cr.elements.new(0.11)
    e_mid.color = ${pyVec4(mat.accentHex ?? '#8C6268')}
    cr.elements[1].position = 0.24
    cr.elements[1].color = ${pyVec4(mat.baseHex)}
    links.new(vor.outputs["Distance"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

    rough_ramp = nodes.new("ShaderNodeMapRange")
    rough_ramp.location = (140, 20)
    rough_ramp.inputs["To Min"].default_value = ${Number(clamp(effRough * 0.7, 0.03, 0.6).toFixed(3))}
    rough_ramp.inputs["To Max"].default_value = ${Number(clamp(effRough * 1.9, 0.08, 0.85).toFixed(3))}
    links.new(vor.outputs["Distance"], rough_ramp.inputs["Value"])
    links.new(rough_ramp.outputs["Result"], bsdf.inputs["Roughness"])

    bump = nodes.new("ShaderNodeBump")
    bump.location = (220, -240)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.22, 0.0, 1.0).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.002
    links.new(vor.outputs["Distance"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'vein_cut_travertine') {
    procBody = `
    links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    wave = nodes.new("ShaderNodeTexWave")
    wave.location = (-460, 240)
    wave.wave_type = "BANDS"
    wave.bands_direction = "Z"
    wave.inputs["Scale"].default_value = 4.5
    wave.inputs["Distortion"].default_value = 6.2
    wave.inputs["Detail"].default_value = 8.0
    wave.inputs["Detail Roughness"].default_value = 0.65
    links.new(mapping.outputs["Vector"], wave.inputs["Vector"])

    pores = nodes.new("ShaderNodeTexNoise")
    pores.location = (-460, -80)
    pores.inputs["Scale"].default_value = 28.0
    pores.inputs["Detail"].default_value = 12.0
    pores.inputs["Roughness"].default_value = 0.72
    links.new(mapping.outputs["Vector"], pores.inputs["Vector"])

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.location = (-120, 240)
    cr = ramp.color_ramp
    cr.elements[0].position = 0.12
    cr.elements[0].color = ${pyVec4(mat.secondaryHex)}
    e_mid = cr.elements.new(0.48)
    e_mid.color = ${pyVec4(mat.baseHex)}
    cr.elements[1].position = 0.88
    cr.elements[1].color = ${pyVec4(mat.accentHex ?? '#8E795E')}
    links.new(wave.outputs["Fac"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

    pore_ramp = nodes.new("ShaderNodeValToRGB")
    pore_ramp.location = (-120, -80)
    pore_ramp.color_ramp.elements[0].position = 0.28
    pore_ramp.color_ramp.elements[1].position = 0.42
    links.new(pores.outputs["Fac"], pore_ramp.inputs["Fac"])

    rough_map = nodes.new("ShaderNodeMapRange")
    rough_map.location = (180, 40)
    rough_map.inputs["To Min"].default_value = ${Number(clamp(effRough * 0.78, 0.15, 0.95).toFixed(3))}
    rough_map.inputs["To Max"].default_value = ${Number(clamp(effRough * 1.28, 0.25, 1.0).toFixed(3))}
    links.new(pore_ramp.outputs["Color"], rough_map.inputs["Value"])
    links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])

    bump = nodes.new("ShaderNodeBump")
    bump.location = (220, -240)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.55, 0.0, 1.5).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.004
    links.new(pore_ramp.outputs["Color"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'boucle_fabric') {
    procBody = `
    links.new(tc.outputs["UV"], mapping.inputs["Vector"])
    vor_loop = nodes.new("ShaderNodeTexVoronoi")
    vor_loop.location = (-460, 180)
    vor_loop.inputs["Scale"].default_value = 95.0
    vor_loop.inputs["Randomness"].default_value = 0.92
    links.new(mapping.outputs["Vector"], vor_loop.inputs["Vector"])

    noise_yarn = nodes.new("ShaderNodeTexNoise")
    noise_yarn.location = (-460, -100)
    noise_yarn.inputs["Scale"].default_value = 180.0
    noise_yarn.inputs["Detail"].default_value = 10.0
    noise_yarn.inputs["Roughness"].default_value = 0.78
    links.new(mapping.outputs["Vector"], noise_yarn.inputs["Vector"])

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.location = (-120, 200)
    ramp.color_ramp.elements[0].position = 0.15
    ramp.color_ramp.elements[0].color = ${pyVec4(mat.secondaryHex)}
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = ${pyVec4(mat.baseHex)}
    links.new(vor_loop.outputs["Distance"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

    _set_input(bsdf, ("Roughness",), ${effRough})
    _set_input(bsdf, ("Sheen Weight", "Sheen"), ${mat.sheen ?? 0.92})
    _set_input(bsdf, ("Sheen Roughness",), ${mat.sheenRoughness ?? 0.65})

    bump = nodes.new("ShaderNodeBump")
    bump.location = (200, -180)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.75, 0.0, 2.0).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.003
    links.new(vor_loop.outputs["Distance"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'zellige_tile') {
    procBody = `
    links.new(tc.outputs["UV"], mapping.inputs["Vector"])
    brick = nodes.new("ShaderNodeTexBrick")
    brick.location = (-480, 220)
    brick.offset = 0.0
    brick.inputs["Scale"].default_value = 6.0
    brick.inputs["Mortar Size"].default_value = 0.014
    brick.inputs["Mortar Smooth"].default_value = 0.15
    brick.inputs["Brick Width"].default_value = 0.5
    brick.inputs["Row Height"].default_value = 0.5
    brick.inputs["Color1"].default_value = ${pyVec4(mat.baseHex)}
    brick.inputs["Color2"].default_value = ${pyVec4(mat.accentHex ?? mat.secondaryHex)}
    brick.inputs["Mortar"].default_value = (0.68, 0.66, 0.62, 1.0)
    links.new(mapping.outputs["Vector"], brick.inputs["Vector"])
    links.new(brick.outputs["Color"], bsdf.inputs["Base Color"])

    glaze_noise = nodes.new("ShaderNodeTexNoise")
    glaze_noise.location = (-480, -140)
    glaze_noise.inputs["Scale"].default_value = 14.0
    glaze_noise.inputs["Detail"].default_value = 4.0
    links.new(mapping.outputs["Vector"], glaze_noise.inputs["Vector"])

    rough_map = nodes.new("ShaderNodeMapRange")
    rough_map.location = (120, 20)
    rough_map.inputs["To Min"].default_value = ${Number(clamp(effRough * 0.7, 0.05, 0.45).toFixed(3))}
    rough_map.inputs["To Max"].default_value = ${Number(clamp(effRough * 1.45, 0.12, 0.65).toFixed(3))}
    links.new(glaze_noise.outputs["Fac"], rough_map.inputs["Value"])
    links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])

    bump_tile = nodes.new("ShaderNodeBump")
    bump_tile.location = (120, -240)
    bump_tile.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.45, 0.0, 1.5).toFixed(3))}
    bump_tile.inputs["Distance"].default_value = 0.003
    links.new(glaze_noise.outputs["Fac"], bump_tile.inputs["Height"])

    bump_grout = nodes.new("ShaderNodeBump")
    bump_grout.location = (320, -240)
    bump_grout.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.7, 0.0, 1.8).toFixed(3))}
    bump_grout.inputs["Distance"].default_value = 0.004
    links.new(brick.outputs["Fac"], bump_grout.inputs["Height"])
    links.new(bump_tile.outputs["Normal"], bump_grout.inputs["Normal"])
    links.new(bump_grout.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'fluted_glass') {
    procBody = `
    links.new(tc.outputs["UV"], mapping.inputs["Vector"])
    wave = nodes.new("ShaderNodeTexWave")
    wave.location = (-460, -80)
    wave.wave_type = "BANDS"
    wave.bands_direction = "X"
    wave.wave_profile = "SIN"
    wave.inputs["Scale"].default_value = 18.0
    wave.inputs["Distortion"].default_value = 0.0
    links.new(mapping.outputs["Vector"], wave.inputs["Vector"])

    _set_input(bsdf, ("Base Color",), ${pyVec4(mat.baseHex)})
    _set_input(bsdf, ("Roughness",), ${effRough})
    _set_input(bsdf, ("IOR",), ${mat.ior})
    _set_input(bsdf, ("Transmission Weight", "Transmission"), ${mat.transmission ?? 0.88})
    _set_input(bsdf, ("Coat Weight", "Clearcoat"), ${mat.clearcoat ?? 0.85})

    bump = nodes.new("ShaderNodeBump")
    bump.location = (200, -180)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.85, 0.0, 2.0).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.006
    links.new(wave.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (
    arch === 'afyon_sugar_marble' ||
    arch === 'emperador_dark_marble' ||
    arch === 'mugla_lilac_marble'
  ) {
    const noiseScale = arch === 'emperador_dark_marble' ? 4.4 : arch === 'mugla_lilac_marble' ? 2.9 : 3.2;
    const vorScale = arch === 'emperador_dark_marble' ? 6.5 : arch === 'mugla_lilac_marble' ? 3.8 : 4.8;
    const veinStop = arch === 'emperador_dark_marble' ? 0.06 : arch === 'mugla_lilac_marble' ? 0.09 : 0.055;
    const midStop = arch === 'emperador_dark_marble' ? 0.16 : arch === 'mugla_lilac_marble' ? 0.2 : 0.15;
    const sssWeight = arch === 'afyon_sugar_marble' ? 0.1 : 0.04;
    procBody = `
    links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    noise_m = nodes.new("ShaderNodeTexNoise")
    noise_m.location = (-460, 260)
    noise_m.inputs["Scale"].default_value = ${noiseScale}
    noise_m.inputs["Detail"].default_value = 11.0
    noise_m.inputs["Roughness"].default_value = 0.64
    noise_m.inputs["Distortion"].default_value = ${arch === 'mugla_lilac_marble' ? 2.1 : 1.5}
    links.new(mapping.outputs["Vector"], noise_m.inputs["Vector"])

    vor = nodes.new("ShaderNodeTexVoronoi")
    vor.location = (-460, -40)
    vor.feature = "DISTANCE_TO_EDGE"
    vor.inputs["Scale"].default_value = ${vorScale}
    links.new(noise_m.outputs["Color"], vor.inputs["Vector"])

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.location = (-120, 220)
    cr = ramp.color_ramp
    cr.elements[0].position = 0.0
    cr.elements[0].color = ${pyVec4(mat.secondaryHex)}
    e_mid = cr.elements.new(${veinStop})
    e_mid.color = ${pyVec4(mat.accentHex ?? mat.secondaryHex)}
    cr.elements[1].position = ${midStop}
    cr.elements[1].color = ${pyVec4(mat.baseHex)}
    links.new(vor.outputs["Distance"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

    _set_input(bsdf, ("Subsurface Weight", "Subsurface"), ${sssWeight})
    rough_ramp = nodes.new("ShaderNodeMapRange")
    rough_ramp.location = (140, 20)
    rough_ramp.inputs["To Min"].default_value = ${Number(clamp(effRough * 0.75, 0.04, 0.55).toFixed(3))}
    rough_ramp.inputs["To Max"].default_value = ${Number(clamp(effRough * 1.8, 0.1, 0.75).toFixed(3))}
    links.new(vor.outputs["Distance"], rough_ramp.inputs["Value"])
    links.new(rough_ramp.outputs["Result"], bsdf.inputs["Roughness"])

    bump = nodes.new("ShaderNodeBump")
    bump.location = (220, -240)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.2, 0.0, 0.8).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.0015
    links.new(vor.outputs["Distance"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'hamam_marmara_stripe') {
    procBody = `
    links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    wave = nodes.new("ShaderNodeTexWave")
    wave.location = (-460, 220)
    wave.wave_type = "BANDS"
    wave.bands_direction = "X"
    wave.inputs["Scale"].default_value = 5.5
    wave.inputs["Distortion"].default_value = 3.2
    wave.inputs["Detail"].default_value = 7.0
    wave.inputs["Detail Roughness"].default_value = 0.55
    links.new(mapping.outputs["Vector"], wave.inputs["Vector"])

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.location = (-120, 220)
    cr = ramp.color_ramp
    cr.elements[0].position = 0.18
    cr.elements[0].color = ${pyVec4(mat.secondaryHex)}
    e_mid = cr.elements.new(0.45)
    e_mid.color = ${pyVec4(mat.accentHex ?? '#C5CBD3')}
    cr.elements[1].position = 0.72
    cr.elements[1].color = ${pyVec4(mat.baseHex)}
    links.new(wave.outputs["Fac"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

    _set_input(bsdf, ("Roughness",), ${effRough})
    _set_input(bsdf, ("Subsurface Weight", "Subsurface"), 0.06)

    bump = nodes.new("ShaderNodeBump")
    bump.location = (200, -180)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.18, 0.0, 0.8).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.0015
    links.new(wave.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'fluted_walnut_slat') {
    procBody = `
    links.new(tc.outputs["UV"], mapping.inputs["Vector"])
    # Dikey 2.8 cm ceviz lamel + 1.4 cm siyah akustik keçe maskesi
    slat_brick = nodes.new("ShaderNodeTexBrick")
    slat_brick.location = (-480, 240)
    slat_brick.offset = 0.0
    slat_brick.inputs["Scale"].default_value = 14.0
    slat_brick.inputs["Mortar Size"].default_value = 0.16
    slat_brick.inputs["Mortar Smooth"].default_value = 0.05
    slat_brick.inputs["Brick Width"].default_value = 1.0
    slat_brick.inputs["Row Height"].default_value = 10.0
    slat_brick.inputs["Color1"].default_value = ${pyVec4(mat.baseHex)}
    slat_brick.inputs["Color2"].default_value = ${pyVec4(mat.accentHex ?? mat.baseHex)}
    slat_brick.inputs["Mortar"].default_value = ${pyVec4(mat.secondaryHex)}
    links.new(mapping.outputs["Vector"], slat_brick.inputs["Vector"])

    grain_map = nodes.new("ShaderNodeMapping")
    grain_map.location = (-520, -100)
    grain_map.inputs["Scale"].default_value = (18.0, 1.8, 1.0)
    links.new(mapping.outputs["Vector"], grain_map.inputs["Vector"])

    wood_noise = nodes.new("ShaderNodeTexNoise")
    wood_noise.location = (-300, -100)
    wood_noise.inputs["Scale"].default_value = 6.5
    wood_noise.inputs["Detail"].default_value = 10.0
    wood_noise.inputs["Distortion"].default_value = 0.8
    links.new(grain_map.outputs["Vector"], wood_noise.inputs["Vector"])

    mix_grain = nodes.new("ShaderNodeMix")
    mix_grain.data_type = "RGBA"
    mix_grain.blend_type = "MULTIPLY"
    mix_grain.location = (-40, 220)
    mix_grain.inputs["Factor"].default_value = 0.28
    links.new(slat_brick.outputs["Color"], mix_grain.inputs[6])
    links.new(wood_noise.outputs["Color"], mix_grain.inputs[7])
    links.new(mix_grain.outputs[2], bsdf.inputs["Base Color"])

    rough_map = nodes.new("ShaderNodeMapRange")
    rough_map.location = (140, 40)
    rough_map.inputs["To Min"].default_value = ${Number(clamp(effRough, 0.2, 0.75).toFixed(3))}
    rough_map.inputs["To Max"].default_value = 0.94
    links.new(slat_brick.outputs["Fac"], rough_map.inputs["Value"])
    links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])

    bump = nodes.new("ShaderNodeBump")
    bump.location = (220, -200)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal, 0.0, 2.0).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.018
    bump.invert = True
    links.new(slat_brick.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'boiserie_satin_lacquer') {
    procBody = `
    links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    orange_peel = nodes.new("ShaderNodeTexNoise")
    orange_peel.location = (-420, -80)
    orange_peel.inputs["Scale"].default_value = 260.0
    orange_peel.inputs["Detail"].default_value = 4.0
    orange_peel.inputs["Roughness"].default_value = 0.55
    links.new(mapping.outputs["Vector"], orange_peel.inputs["Vector"])

    _set_input(bsdf, ("Base Color",), ${pyVec4(mat.baseHex)})
    rough_map = nodes.new("ShaderNodeMapRange")
    rough_map.location = (120, 40)
    rough_map.inputs["To Min"].default_value = ${Number(clamp(effRough * 0.85, 0.08, 0.6).toFixed(3))}
    rough_map.inputs["To Max"].default_value = ${Number(clamp(effRough * 1.15, 0.14, 0.7).toFixed(3))}
    links.new(orange_peel.outputs["Fac"], rough_map.inputs["Value"])
    links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])

    bump = nodes.new("ShaderNodeBump")
    bump.location = (200, -180)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.12, 0.0, 0.5).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.0002
    links.new(orange_peel.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'velvet_emerald_sheen') {
    procBody = `
    links.new(tc.outputs["UV"], mapping.inputs["Vector"])
    # Layer Weight (Facing) ile gerçek İtalyan kadife kıvrım parlaması
    lw = nodes.new("ShaderNodeLayerWeight")
    lw.location = (-420, 260)
    lw.inputs["Blend"].default_value = 0.35

    pile_noise = nodes.new("ShaderNodeTexNoise")
    pile_noise.location = (-420, -100)
    pile_noise.inputs["Scale"].default_value = 320.0
    pile_noise.inputs["Detail"].default_value = 8.0
    links.new(mapping.outputs["Vector"], pile_noise.inputs["Vector"])

    col_ramp = nodes.new("ShaderNodeValToRGB")
    col_ramp.location = (-120, 240)
    col_ramp.color_ramp.elements[0].position = 0.08
    col_ramp.color_ramp.elements[0].color = ${pyVec4(mat.secondaryHex)}
    e_mid = col_ramp.color_ramp.elements.new(0.58)
    e_mid.color = ${pyVec4(mat.baseHex)}
    col_ramp.color_ramp.elements[1].position = 0.92
    col_ramp.color_ramp.elements[1].color = ${pyVec4(mat.accentHex ?? '#598A79')}
    links.new(lw.outputs["Facing"], col_ramp.inputs["Fac"])
    links.new(col_ramp.outputs["Color"], bsdf.inputs["Base Color"])

    _set_input(bsdf, ("Roughness",), ${effRough})
    _set_input(bsdf, ("Sheen Weight", "Sheen"), ${mat.sheen ?? 1.0})
    _set_input(bsdf, ("Sheen Roughness",), ${mat.sheenRoughness ?? 0.34})

    bump = nodes.new("ShaderNodeBump")
    bump.location = (200, -180)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.35, 0.0, 1.2).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.001
    links.new(pile_noise.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'corten_villa_steel') {
    procBody = `
    links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    rust_macro = nodes.new("ShaderNodeTexNoise")
    rust_macro.location = (-480, 240)
    rust_macro.inputs["Scale"].default_value = 3.6
    rust_macro.inputs["Detail"].default_value = 12.0
    rust_macro.inputs["Roughness"].default_value = 0.72
    links.new(mapping.outputs["Vector"], rust_macro.inputs["Vector"])

    streak_map = nodes.new("ShaderNodeMapping")
    streak_map.location = (-520, -100)
    streak_map.inputs["Scale"].default_value = (6.0, 6.0, 0.9)
    links.new(mapping.outputs["Vector"], streak_map.inputs["Vector"])

    rust_fine = nodes.new("ShaderNodeTexNoise")
    rust_fine.location = (-280, -100)
    rust_fine.inputs["Scale"].default_value = 16.0
    rust_fine.inputs["Detail"].default_value = 10.0
    links.new(streak_map.outputs["Vector"], rust_fine.inputs["Vector"])

    col_ramp = nodes.new("ShaderNodeValToRGB")
    col_ramp.location = (-80, 220)
    cr = col_ramp.color_ramp
    cr.elements[0].position = 0.22
    cr.elements[0].color = ${pyVec4(mat.secondaryHex)}
    e_mid = cr.elements.new(0.55)
    e_mid.color = ${pyVec4(mat.baseHex)}
    cr.elements[1].position = 0.84
    cr.elements[1].color = ${pyVec4(mat.accentHex ?? '#BA6536')}
    links.new(rust_macro.outputs["Fac"], col_ramp.inputs["Fac"])
    links.new(col_ramp.outputs["Color"], bsdf.inputs["Base Color"])

    metal_map = nodes.new("ShaderNodeMapRange")
    metal_map.location = (140, 120)
    metal_map.inputs["To Min"].default_value = 0.08
    metal_map.inputs["To Max"].default_value = 0.45
    links.new(rust_fine.outputs["Fac"], metal_map.inputs["Value"])
    links.new(metal_map.outputs["Result"], bsdf.inputs["Metallic"])

    rough_map = nodes.new("ShaderNodeMapRange")
    rough_map.location = (140, -20)
    rough_map.inputs["To Min"].default_value = ${Number(clamp(effRough * 0.78, 0.35, 0.9).toFixed(3))}
    rough_map.inputs["To Max"].default_value = ${Number(clamp(effRough * 1.22, 0.55, 0.98).toFixed(3))}
    links.new(rust_macro.outputs["Fac"], rough_map.inputs["Value"])
    links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])

    bump = nodes.new("ShaderNodeBump")
    bump.location = (220, -220)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.65, 0.0, 1.5).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.0035
    links.new(rust_fine.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'smoked_mirror_bronze') {
    procBody = `
    links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    _set_input(bsdf, ("Base Color",), ${pyVec4(mat.baseHex)})
    _set_input(bsdf, ("Metallic",), 0.96)
    _set_input(bsdf, ("Roughness",), ${Number(clamp(effRough, 0.015, 0.14).toFixed(3))})
    _set_input(bsdf, ("Coat Weight", "Clearcoat"), 1.0)
    _set_input(bsdf, ("Coat Roughness", "Clearcoat Roughness"), 0.015)`;
  } else if (arch === 'low_e_arch_glass') {
    procBody = `
    links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    # Cycles Thin Architectural Low-E Glass (Is Shadow Ray -> Transparent BSDF: sıfır iç mekan noise!)
    _set_input(bsdf, ("Base Color",), ${pyVec4(mat.baseHex)})
    _set_input(bsdf, ("Roughness",), ${Number(clamp(effRough, 0.01, 0.12).toFixed(3))})
    _set_input(bsdf, ("IOR",), 1.52)
    _set_input(bsdf, ("Transmission Weight", "Transmission"), 0.95)
    _set_input(bsdf, ("Coat Weight", "Clearcoat"), 1.0)

    lp = nodes.new("ShaderNodeLightPath")
    lp.location = (220, 320)
    transp = nodes.new("ShaderNodeBsdfTransparent")
    transp.location = (520, -260)
    transp.inputs["Color"].default_value = (0.94, 0.97, 0.98, 1.0)

    mix_sh = nodes.new("ShaderNodeMixShader")
    mix_sh.location = (740, 0)
    out.location = (980, 0)
    links.new(lp.outputs["Is Shadow Ray"], mix_sh.inputs["Fac"])
    links.new(bsdf.outputs["BSDF"], mix_sh.inputs[1])
    links.new(transp.outputs["BSDF"], mix_sh.inputs[2])
    links.new(mix_sh.outputs["Shader"], out.inputs["Surface"])`;
  } else if (arch === 'pool_turquoise_water') {
    procBody = `
    links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    # Fiziksel IOR 1.333 Sonsuzluk Havuzu Suyu + 4D Animasyonlu Dalga + Volume Absorption
    ripple_big = nodes.new("ShaderNodeTexNoise")
    ripple_big.location = (-460, -40)
    ripple_big.noise_dimensions = "4D"
    ripple_big.inputs["Scale"].default_value = 3.2
    ripple_big.inputs["Detail"].default_value = 6.0
    ripple_big.inputs["Roughness"].default_value = 0.45
    ripple_big.inputs["W"].default_value = 0.0
    links.new(mapping.outputs["Vector"], ripple_big.inputs["Vector"])

    ripple_fine = nodes.new("ShaderNodeTexNoise")
    ripple_fine.location = (-460, -280)
    ripple_fine.noise_dimensions = "4D"
    ripple_fine.inputs["Scale"].default_value = 11.5
    ripple_fine.inputs["Detail"].default_value = 5.0
    links.new(mapping.outputs["Vector"], ripple_fine.inputs["Vector"])

    mix_rip = nodes.new("ShaderNodeMath")
    mix_rip.operation = "ADD"
    mix_rip.location = (-180, -140)
    links.new(ripple_big.outputs["Fac"], mix_rip.inputs[0])
    links.new(ripple_fine.outputs["Fac"], mix_rip.inputs[1])

    _set_input(bsdf, ("Base Color",), (0.94, 0.99, 1.0, 1.0))
    _set_input(bsdf, ("Roughness",), ${Number(clamp(effRough, 0.01, 0.12).toFixed(3))})
    _set_input(bsdf, ("IOR",), 1.333)
    _set_input(bsdf, ("Transmission Weight", "Transmission"), 0.98)

    bump = nodes.new("ShaderNodeBump")
    bump.location = (180, -160)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.32, 0.0, 1.0).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.008
    links.new(mix_rip.outputs["Value"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    vol_abs = nodes.new("ShaderNodeVolumeAbsorption")
    vol_abs.location = (520, -320)
    vol_abs.inputs["Color"].default_value = ${pyVec4(mat.baseHex)}
    vol_abs.inputs["Density"].default_value = 0.35
    links.new(vol_abs.outputs["Volume"], out.inputs["Volume"])`;
  } else if (arch === 'pool_mosaic_glass') {
    procBody = `
    links.new(tc.outputs["UV"], mapping.inputs["Vector"])
    # 2.5x2.5 cm Havuz İçi Turkuaz Cam Mozaik
    brick = nodes.new("ShaderNodeTexBrick")
    brick.location = (-480, 220)
    brick.offset = 0.0
    brick.inputs["Scale"].default_value = 12.0
    brick.inputs["Mortar Size"].default_value = 0.045
    brick.inputs["Mortar Smooth"].default_value = 0.12
    brick.inputs["Brick Width"].default_value = 0.5
    brick.inputs["Row Height"].default_value = 0.5
    brick.inputs["Color1"].default_value = ${pyVec4(mat.baseHex)}
    brick.inputs["Color2"].default_value = ${pyVec4(mat.accentHex ?? '#5AC4D4')}
    brick.inputs["Mortar"].default_value = (0.86, 0.9, 0.92, 1.0)
    links.new(mapping.outputs["Vector"], brick.inputs["Vector"])
    links.new(brick.outputs["Color"], bsdf.inputs["Base Color"])

    _set_input(bsdf, ("Roughness",), ${effRough})
    _set_input(bsdf, ("Coat Weight", "Clearcoat"), 0.95)
    _set_input(bsdf, ("Coat Roughness", "Clearcoat Roughness"), 0.04)

    bump = nodes.new("ShaderNodeBump")
    bump.location = (200, -180)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.65, 0.0, 1.5).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.0025
    bump.invert = True
    links.new(brick.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'terracotta_breeze_block') {
    procBody = `
    links.new(tc.outputs["UV"], mapping.inputs["Vector"])
    brick = nodes.new("ShaderNodeTexBrick")
    brick.location = (-480, 220)
    brick.offset = 0.5
    brick.inputs["Scale"].default_value = 4.0
    brick.inputs["Mortar Size"].default_value = 0.025
    brick.inputs["Mortar Smooth"].default_value = 0.2
    brick.inputs["Brick Width"].default_value = 0.6
    brick.inputs["Row Height"].default_value = 0.6
    brick.inputs["Color1"].default_value = ${pyVec4(mat.baseHex)}
    brick.inputs["Color2"].default_value = ${pyVec4(mat.accentHex ?? '#CC8060')}
    brick.inputs["Mortar"].default_value = (0.64, 0.58, 0.51, 1.0)
    links.new(mapping.outputs["Vector"], brick.inputs["Vector"])

    clay_noise = nodes.new("ShaderNodeTexNoise")
    clay_noise.location = (-480, -120)
    clay_noise.inputs["Scale"].default_value = 24.0
    clay_noise.inputs["Detail"].default_value = 10.0
    clay_noise.inputs["Roughness"].default_value = 0.72
    links.new(mapping.outputs["Vector"], clay_noise.inputs["Vector"])

    mix_col = nodes.new("ShaderNodeMix")
    mix_col.data_type = "RGBA"
    mix_col.blend_type = "MULTIPLY"
    mix_col.location = (-60, 200)
    mix_col.inputs["Factor"].default_value = 0.22
    links.new(brick.outputs["Color"], mix_col.inputs[6])
    links.new(clay_noise.outputs["Color"], mix_col.inputs[7])
    links.new(mix_col.outputs[2], bsdf.inputs["Base Color"])

    _set_input(bsdf, ("Roughness",), ${effRough})
    bump = nodes.new("ShaderNodeBump")
    bump.location = (220, -180)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.7, 0.0, 1.6).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.005
    links.new(clay_noise.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'led_warm_cove_3000k') {
    procBody = `
    links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    # Blackbody 3000K Sıcak Mimari Gizli LED Emission Shader
    bb = nodes.new("ShaderNodeBlackbody")
    bb.location = (-200, 220)
    bb.inputs["Temperature"].default_value = 3000.0

    em = nodes.new("ShaderNodeEmission")
    em.location = (180, 220)
    em.inputs["Strength"].default_value = 12.0
    links.new(bb.outputs["Color"], em.inputs["Color"])
    links.new(em.outputs["Emission"], out.inputs["Surface"])`;
  } else if (arch === 'turkish_breccia_marble') {
    procBody = `
    links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    warp = nodes.new("ShaderNodeTexNoise")
    warp.location = (-520, 260)
    warp.inputs["Scale"].default_value = 3.1
    warp.inputs["Detail"].default_value = 11.0
    warp.inputs["Roughness"].default_value = 0.64
    warp.inputs["Distortion"].default_value = 1.9
    links.new(mapping.outputs["Vector"], warp.inputs["Vector"])

    vor = nodes.new("ShaderNodeTexVoronoi")
    vor.location = (-300, 220)
    vor.feature = "DISTANCE_TO_EDGE"
    vor.inputs["Scale"].default_value = 4.6
    links.new(warp.outputs["Color"], vor.inputs["Vector"])

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.location = (-20, 220)
    cr = ramp.color_ramp
    cr.elements[0].position = 0.01
    cr.elements[0].color = ${pyVec4(mat.secondaryHex)}
    e_mid = cr.elements.new(0.09)
    e_mid.color = ${pyVec4(mat.accentHex ?? mat.secondaryHex)}
    cr.elements[1].position = 0.24
    cr.elements[1].color = ${pyVec4(mat.baseHex)}
    links.new(vor.outputs["Distance"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

    rough_map = nodes.new("ShaderNodeMapRange")
    rough_map.location = (180, 20)
    rough_map.inputs["To Min"].default_value = ${Number(clamp(effRough * 0.72, 0.04, 0.5).toFixed(3))}
    rough_map.inputs["To Max"].default_value = ${Number(clamp(effRough * 1.6, 0.08, 0.78).toFixed(3))}
    links.new(vor.outputs["Distance"], rough_map.inputs["Value"])
    links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])

    bump = nodes.new("ShaderNodeBump")
    bump.location = (220, -220)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.22, 0.0, 0.9).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.0018
    links.new(vor.outputs["Distance"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'turkish_lightning_marble') {
    procBody = `
    links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    wave = nodes.new("ShaderNodeTexWave")
    wave.location = (-480, 220)
    wave.wave_type = "BANDS"
    wave.bands_direction = "DIAGONAL"
    wave.inputs["Scale"].default_value = 2.4
    wave.inputs["Distortion"].default_value = 11.5
    wave.inputs["Detail"].default_value = 10.0
    wave.inputs["Detail Roughness"].default_value = 0.68
    links.new(mapping.outputs["Vector"], wave.inputs["Vector"])

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.location = (-120, 220)
    cr = ramp.color_ramp
    cr.elements[0].position = 0.0
    cr.elements[0].color = ${pyVec4(mat.baseHex)}
    e_mid = cr.elements.new(0.84)
    e_mid.color = ${pyVec4(mat.accentHex ?? mat.baseHex)}
    cr.elements[1].position = 0.94
    cr.elements[1].color = ${pyVec4(mat.secondaryHex)}
    links.new(wave.outputs["Fac"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    _set_input(bsdf, ("Roughness",), ${effRough})

    bump = nodes.new("ShaderNodeBump")
    bump.location = (200, -200)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.18, 0.0, 0.8).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.0015
    links.new(wave.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'turkish_cloudy_marble' || arch === 'engineered_quartz_slab') {
    const isQuartz = arch === 'engineered_quartz_slab';
    procBody = `
    links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    cloud = nodes.new("ShaderNodeTexNoise")
    cloud.location = (-500, 240)
    cloud.inputs["Scale"].default_value = ${isQuartz ? 2.2 : 3.4}
    cloud.inputs["Detail"].default_value = ${isQuartz ? 7.0 : 10.0}
    cloud.inputs["Roughness"].default_value = ${isQuartz ? 0.52 : 0.65}
    cloud.inputs["Distortion"].default_value = ${isQuartz ? 2.4 : 1.1}
    links.new(mapping.outputs["Vector"], cloud.inputs["Vector"])

    vein = nodes.new("ShaderNodeTexWave")
    vein.location = (-500, -40)
    vein.wave_type = "BANDS"
    vein.bands_direction = "DIAGONAL"
    vein.inputs["Scale"].default_value = 1.9
    vein.inputs["Distortion"].default_value = 9.0
    vein.inputs["Detail"].default_value = 8.0
    links.new(mapping.outputs["Vector"], vein.inputs["Vector"])

    mix_fac = nodes.new("ShaderNodeMath")
    mix_fac.operation = "MULTIPLY_ADD"
    mix_fac.location = (-240, 140)
    mix_fac.inputs[1].default_value = ${isQuartz ? 0.35 : 0.6}
    links.new(cloud.outputs["Fac"], mix_fac.inputs[0])
    links.new(vein.outputs["Fac"], mix_fac.inputs[2])

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.location = (-20, 200)
    cr = ramp.color_ramp
    cr.elements[0].position = 0.22
    cr.elements[0].color = ${pyVec4(mat.secondaryHex)}
    e_mid = cr.elements.new(0.58)
    e_mid.color = ${pyVec4(mat.baseHex)}
    cr.elements[1].position = 0.92
    cr.elements[1].color = ${pyVec4(mat.accentHex ?? mat.baseHex)}
    links.new(mix_fac.outputs["Value"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    _set_input(bsdf, ("Roughness",), ${effRough})

    bump = nodes.new("ShaderNodeBump")
    bump.location = (220, -200)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * (isQuartz ? 0.08 : 0.2), 0.0, 0.8).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.0012
    links.new(cloud.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'turkish_banded_travertine') {
    procBody = `
    links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    wave = nodes.new("ShaderNodeTexWave")
    wave.location = (-480, 240)
    wave.wave_type = "BANDS"
    wave.bands_direction = "Z"
    wave.inputs["Scale"].default_value = 5.2
    wave.inputs["Distortion"].default_value = 5.5
    wave.inputs["Detail"].default_value = 9.0
    links.new(mapping.outputs["Vector"], wave.inputs["Vector"])

    pores = nodes.new("ShaderNodeTexNoise")
    pores.location = (-480, -80)
    pores.inputs["Scale"].default_value = 34.0
    pores.inputs["Detail"].default_value = 12.0
    pores.inputs["Roughness"].default_value = 0.74
    links.new(mapping.outputs["Vector"], pores.inputs["Vector"])

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.location = (-120, 220)
    cr = ramp.color_ramp
    cr.elements[0].position = 0.14
    cr.elements[0].color = ${pyVec4(mat.secondaryHex)}
    e_mid = cr.elements.new(0.52)
    e_mid.color = ${pyVec4(mat.baseHex)}
    cr.elements[1].position = 0.88
    cr.elements[1].color = ${pyVec4(mat.accentHex ?? mat.baseHex)}
    links.new(wave.outputs["Fac"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    _set_input(bsdf, ("Roughness",), ${effRough})

    bump = nodes.new("ShaderNodeBump")
    bump.location = (220, -220)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.55, 0.0, 1.5).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.0035
    links.new(pores.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'turkish_backlit_onyx') {
    procBody = `
    links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    wave = nodes.new("ShaderNodeTexWave")
    wave.location = (-480, 240)
    wave.wave_type = "BANDS"
    wave.bands_direction = "DIAGONAL"
    wave.inputs["Scale"].default_value = 3.2
    wave.inputs["Distortion"].default_value = 7.4
    wave.inputs["Detail"].default_value = 8.0
    links.new(mapping.outputs["Vector"], wave.inputs["Vector"])

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.location = (-120, 220)
    cr = ramp.color_ramp
    cr.elements[0].position = 0.12
    cr.elements[0].color = ${pyVec4(mat.accentHex ?? '#8E4F1E')}
    e_mid = cr.elements.new(0.48)
    e_mid.color = ${pyVec4(mat.baseHex)}
    cr.elements[1].position = 0.85
    cr.elements[1].color = ${pyVec4(mat.secondaryHex)}
    links.new(wave.outputs["Fac"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

    _set_input(bsdf, ("Roughness",), ${effRough})
    _set_input(bsdf, ("Subsurface Weight", "Subsurface"), 0.55)
    _set_input(bsdf, ("Subsurface Scale",), 0.045)
    _set_input(bsdf, ("Emission Strength",), 0.22)
    em_col = _get_input(bsdf, ("Emission Color", "Emission"))
    if em_col is not None:
        links.new(ramp.outputs["Color"], em_col)`;
  } else if (arch === 'turkish_crystalline_granite') {
    procBody = `
    links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    crys = nodes.new("ShaderNodeTexVoronoi")
    crys.location = (-480, 220)
    crys.inputs["Scale"].default_value = 88.0
    crys.inputs["Randomness"].default_value = 0.95
    links.new(mapping.outputs["Vector"], crys.inputs["Vector"])

    grain = nodes.new("ShaderNodeTexNoise")
    grain.location = (-480, -80)
    grain.inputs["Scale"].default_value = 38.0
    grain.inputs["Detail"].default_value = 12.0
    links.new(mapping.outputs["Vector"], grain.inputs["Vector"])

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.location = (-120, 220)
    cr = ramp.color_ramp
    cr.elements[0].position = 0.18
    cr.elements[0].color = ${pyVec4(mat.secondaryHex)}
    e_mid = cr.elements.new(0.55)
    e_mid.color = ${pyVec4(mat.baseHex)}
    cr.elements[1].position = 0.86
    cr.elements[1].color = ${pyVec4(mat.accentHex ?? mat.baseHex)}
    links.new(crys.outputs["Color"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

    rough_map = nodes.new("ShaderNodeMapRange")
    rough_map.location = (180, 40)
    rough_map.inputs["To Min"].default_value = ${Number(clamp(effRough * 0.65, 0.08, 0.85).toFixed(3))}
    rough_map.inputs["To Max"].default_value = ${Number(clamp(effRough * 1.25, 0.2, 0.98).toFixed(3))}
    links.new(grain.outputs["Fac"], rough_map.inputs["Value"])
    links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])

    bump = nodes.new("ShaderNodeBump")
    bump.location = (220, -220)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.52, 0.0, 1.5).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.0025
    links.new(grain.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'porcelain_rectified_marble' || arch === 'porcelain_rectified_stone') {
    const isMarble = arch === 'porcelain_rectified_marble';
    const ratioW = mat.tileSizeCm.height > mat.tileSizeCm.width ? 0.5 : 1.0;
    procBody = `
    links.new(tc.outputs["UV"], mapping.inputs["Vector"])
    # 60x120 / 120x240 Rektifiye Porselen 2mm Mikro Derz Izgarası
    brick = nodes.new("ShaderNodeTexBrick")
    brick.location = (-520, -80)
    brick.offset = 0.0
    brick.inputs["Scale"].default_value = 2.0
    brick.inputs["Mortar Size"].default_value = 0.0045
    brick.inputs["Mortar Smooth"].default_value = 0.2
    brick.inputs["Brick Width"].default_value = ${ratioW}
    brick.inputs["Row Height"].default_value = 0.5
    brick.inputs["Color1"].default_value = (1.0, 1.0, 1.0, 1.0)
    brick.inputs["Color2"].default_value = (0.96, 0.96, 0.96, 1.0)
    brick.inputs["Mortar"].default_value = (0.0, 0.0, 0.0, 1.0)
    links.new(mapping.outputs["Vector"], brick.inputs["Vector"])

    vein = nodes.new("${isMarble ? 'ShaderNodeTexWave' : 'ShaderNodeTexNoise'}")
    vein.location = (-520, 260)
    ${
      isMarble
        ? `vein.wave_type = "BANDS"
    vein.bands_direction = "DIAGONAL"
    vein.inputs["Scale"].default_value = 2.6
    vein.inputs["Distortion"].default_value = 9.2
    vein.inputs["Detail"].default_value = 9.0`
        : `vein.inputs["Scale"].default_value = 5.5
    vein.inputs["Detail"].default_value = 10.0
    vein.inputs["Roughness"].default_value = 0.64`
    }
    links.new(mapping.outputs["Vector"], vein.inputs["Vector"])

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.location = (-220, 260)
    cr = ramp.color_ramp
    cr.elements[0].position = 0.14
    cr.elements[0].color = ${pyVec4(mat.secondaryHex)}
    e_mid = cr.elements.new(0.55)
    e_mid.color = ${pyVec4(mat.baseHex)}
    cr.elements[1].position = 0.88
    cr.elements[1].color = ${pyVec4(mat.accentHex ?? mat.baseHex)}
    links.new(vein.outputs["Fac"], ramp.inputs["Fac"])

    mix_grout = nodes.new("ShaderNodeMix")
    mix_grout.data_type = "RGBA"
    mix_grout.location = (120, 220)
    mix_grout.inputs[7].default_value = (0.52, 0.51, 0.49, 1.0)
    links.new(brick.outputs["Fac"], mix_grout.inputs["Factor"])
    links.new(ramp.outputs["Color"], mix_grout.inputs[6])
    links.new(mix_grout.outputs[2], bsdf.inputs["Base Color"])

    rough_map = nodes.new("ShaderNodeMapRange")
    rough_map.location = (160, 20)
    rough_map.inputs["To Min"].default_value = ${effRough}
    rough_map.inputs["To Max"].default_value = 0.88
    links.new(brick.outputs["Fac"], rough_map.inputs["Value"])
    links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])

    bump = nodes.new("ShaderNodeBump")
    bump.location = (220, -220)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.55, 0.0, 1.2).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.0025
    bump.invert = True
    links.new(brick.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'porcelain_wood_plank_20x120') {
    procBody = `
    links.new(tc.outputs["UV"], mapping.inputs["Vector"])
    brick = nodes.new("ShaderNodeTexBrick")
    brick.location = (-520, -100)
    brick.offset = 0.333
    brick.inputs["Scale"].default_value = 2.0
    brick.inputs["Mortar Size"].default_value = 0.005
    brick.inputs["Brick Width"].default_value = 1.0
    brick.inputs["Row Height"].default_value = 0.166
    links.new(mapping.outputs["Vector"], brick.inputs["Vector"])

    grain_map = nodes.new("ShaderNodeMapping")
    grain_map.location = (-560, 260)
    grain_map.inputs["Scale"].default_value = (1.5, 14.0, 1.0)
    links.new(mapping.outputs["Vector"], grain_map.inputs["Vector"])

    grain = nodes.new("ShaderNodeTexWave")
    grain.location = (-340, 260)
    grain.wave_type = "BANDS"
    grain.bands_direction = "Y"
    grain.inputs["Scale"].default_value = 4.2
    grain.inputs["Distortion"].default_value = 5.4
    grain.inputs["Detail"].default_value = 8.0
    links.new(grain_map.outputs["Vector"], grain.inputs["Vector"])

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.location = (-80, 260)
    cr = ramp.color_ramp
    cr.elements[0].position = 0.15
    cr.elements[0].color = ${pyVec4(mat.secondaryHex)}
    e_mid = cr.elements.new(0.55)
    e_mid.color = ${pyVec4(mat.baseHex)}
    cr.elements[1].position = 0.88
    cr.elements[1].color = ${pyVec4(mat.accentHex ?? mat.baseHex)}
    links.new(grain.outputs["Fac"], ramp.inputs["Fac"])

    mix_grout = nodes.new("ShaderNodeMix")
    mix_grout.data_type = "RGBA"
    mix_grout.location = (180, 220)
    mix_grout.inputs[7].default_value = (0.36, 0.3, 0.25, 1.0)
    links.new(brick.outputs["Fac"], mix_grout.inputs["Factor"])
    links.new(ramp.outputs["Color"], mix_grout.inputs[6])
    links.new(mix_grout.outputs[2], bsdf.inputs["Base Color"])
    _set_input(bsdf, ("Roughness",), ${effRough})

    bump = nodes.new("ShaderNodeBump")
    bump.location = (220, -220)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.45, 0.0, 1.2).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.002
    links.new(grain.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'ceramic_metro_beveled') {
    procBody = `
    links.new(tc.outputs["UV"], mapping.inputs["Vector"])
    brick = nodes.new("ShaderNodeTexBrick")
    brick.location = (-480, 180)
    brick.offset = 0.5
    brick.inputs["Scale"].default_value = 4.0
    brick.inputs["Mortar Size"].default_value = 0.016
    brick.inputs["Mortar Smooth"].default_value = 0.65
    brick.inputs["Brick Width"].default_value = 0.5
    brick.inputs["Row Height"].default_value = 0.125
    brick.inputs["Color1"].default_value = ${pyVec4(mat.baseHex)}
    brick.inputs["Color2"].default_value = ${pyVec4(mat.accentHex ?? mat.baseHex)}
    brick.inputs["Mortar"].default_value = ${pyVec4(mat.secondaryHex)}
    links.new(mapping.outputs["Vector"], brick.inputs["Vector"])
    links.new(brick.outputs["Color"], bsdf.inputs["Base Color"])

    rough_map = nodes.new("ShaderNodeMapRange")
    rough_map.location = (140, 20)
    rough_map.inputs["To Min"].default_value = ${effRough}
    rough_map.inputs["To Max"].default_value = 0.88
    links.new(brick.outputs["Fac"], rough_map.inputs["Value"])
    links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])

    bump = nodes.new("ShaderNodeBump")
    bump.location = (220, -220)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.72, 0.0, 1.5).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.004
    bump.invert = True
    links.new(brick.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'ceramic_kitkat_fluted' || arch === 'ceramic_3d_fluted_wall') {
    const isKitkat = arch === 'ceramic_kitkat_fluted';
    procBody = `
    links.new(tc.outputs["UV"], mapping.inputs["Vector"])
    flute = nodes.new("ShaderNodeTexWave")
    flute.location = (-480, 220)
    flute.wave_type = "BANDS"
    flute.bands_direction = "X"
    flute.wave_profile = "SIN"
    flute.inputs["Scale"].default_value = ${isKitkat ? 15.0 : 12.0}
    flute.inputs["Distortion"].default_value = 0.0
    links.new(mapping.outputs["Vector"], flute.inputs["Vector"])

    brick = nodes.new("ShaderNodeTexBrick")
    brick.location = (-480, -100)
    brick.offset = 0.0
    brick.inputs["Scale"].default_value = ${isKitkat ? 3.0 : 1.0}
    brick.inputs["Mortar Size"].default_value = ${isKitkat ? 0.015 : 0.006}
    brick.inputs["Brick Width"].default_value = ${isKitkat ? 0.066 : 0.9}
    brick.inputs["Row Height"].default_value = ${isKitkat ? 0.5 : 0.333}
    brick.inputs["Color1"].default_value = ${pyVec4(mat.baseHex)}
    brick.inputs["Color2"].default_value = ${pyVec4(mat.accentHex ?? mat.baseHex)}
    brick.inputs["Mortar"].default_value = ${pyVec4(mat.secondaryHex)}
    links.new(mapping.outputs["Vector"], brick.inputs["Vector"])
    links.new(brick.outputs["Color"], bsdf.inputs["Base Color"])
    _set_input(bsdf, ("Roughness",), ${effRough})

    bump = nodes.new("ShaderNodeBump")
    bump.location = (220, -220)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.85, 0.0, 1.8).toFixed(3))}
    bump.inputs["Distance"].default_value = ${isKitkat ? 0.005 : 0.008}
    links.new(flute.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'ceramic_hexagon_tile') {
    procBody = `
    links.new(tc.outputs["UV"], mapping.inputs["Vector"])
    vor = nodes.new("ShaderNodeTexVoronoi")
    vor.location = (-480, 200)
    vor.feature = "DISTANCE_TO_EDGE"
    vor.inputs["Scale"].default_value = 6.0
    vor.inputs["Randomness"].default_value = 0.0
    links.new(mapping.outputs["Vector"], vor.inputs["Vector"])

    grout_ramp = nodes.new("ShaderNodeValToRGB")
    grout_ramp.location = (-180, 200)
    grout_ramp.color_ramp.elements[0].position = 0.0
    grout_ramp.color_ramp.elements[0].color = ${pyVec4(mat.secondaryHex)}
    grout_ramp.color_ramp.elements[1].position = 0.055
    grout_ramp.color_ramp.elements[1].color = ${pyVec4(mat.baseHex)}
    links.new(vor.outputs["Distance"], grout_ramp.inputs["Fac"])
    links.new(grout_ramp.outputs["Color"], bsdf.inputs["Base Color"])
    _set_input(bsdf, ("Roughness",), ${effRough})

    bump = nodes.new("ShaderNodeBump")
    bump.location = (220, -220)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.6, 0.0, 1.4).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.003
    links.new(vor.outputs["Distance"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'turkish_iznik_cini' || arch === 'turkish_alacati_karo') {
    procBody = `
    links.new(tc.outputs["UV"], mapping.inputs["Vector"])
    checker = nodes.new("ShaderNodeTexChecker")
    checker.location = (-480, 240)
    checker.inputs["Scale"].default_value = 8.0
    checker.inputs["Color1"].default_value = ${pyVec4(mat.baseHex)}
    checker.inputs["Color2"].default_value = ${pyVec4(mat.secondaryHex)}
    links.new(mapping.outputs["Vector"], checker.inputs["Vector"])

    vor = nodes.new("ShaderNodeTexVoronoi")
    vor.location = (-480, -40)
    vor.feature = "F1"
    vor.inputs["Scale"].default_value = 8.0
    vor.inputs["Randomness"].default_value = 0.0
    links.new(mapping.outputs["Vector"], vor.inputs["Vector"])

    rosette = nodes.new("ShaderNodeValToRGB")
    rosette.location = (-200, -40)
    rosette.color_ramp.elements[0].position = 0.16
    rosette.color_ramp.elements[0].color = ${pyVec4(mat.accentHex ?? mat.secondaryHex)}
    rosette.color_ramp.elements[1].position = 0.34
    rosette.color_ramp.elements[1].color = ${pyVec4(mat.baseHex)}
    links.new(vor.outputs["Distance"], rosette.inputs["Fac"])

    mix_pat = nodes.new("ShaderNodeMix")
    mix_pat.data_type = "RGBA"
    mix_pat.blend_type = "MULTIPLY"
    mix_pat.location = (120, 200)
    mix_pat.inputs["Factor"].default_value = 0.85
    links.new(checker.outputs["Color"], mix_pat.inputs[6])
    links.new(rosette.outputs["Color"], mix_pat.inputs[7])
    links.new(mix_pat.outputs[2], bsdf.inputs["Base Color"])
    _set_input(bsdf, ("Roughness",), ${effRough})

    bump = nodes.new("ShaderNodeBump")
    bump.location = (220, -220)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.32, 0.0, 1.0).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.002
    links.new(vor.outputs["Distance"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'porcelain_terrazzo_venetian') {
    procBody = `
    links.new(tc.outputs["UV"], mapping.inputs["Vector"])
    chips = nodes.new("ShaderNodeTexVoronoi")
    chips.location = (-480, 220)
    chips.inputs["Scale"].default_value = 26.0
    chips.inputs["Randomness"].default_value = 0.94
    links.new(mapping.outputs["Vector"], chips.inputs["Vector"])

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.location = (-160, 220)
    cr = ramp.color_ramp
    cr.interpolation = "CONSTANT"
    cr.elements[0].position = 0.0
    cr.elements[0].color = ${pyVec4(mat.secondaryHex)}
    e1 = cr.elements.new(0.18)
    e1.color = ${pyVec4(mat.accentHex ?? mat.secondaryHex)}
    e2 = cr.elements.new(0.36)
    e2.color = ${pyVec4(mat.baseHex)}
    links.new(chips.outputs["Distance"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    _set_input(bsdf, ("Roughness",), ${effRough})

    bump = nodes.new("ShaderNodeBump")
    bump.location = (220, -220)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.25, 0.0, 1.0).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.0015
    links.new(chips.outputs["Distance"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (
    arch === 'laminate_plank_4v' ||
    arch === 'laminate_herringbone_macar' ||
    arch === 'laminate_chevron_45'
  ) {
    const isHerring = arch === 'laminate_herringbone_macar';
    const isChevron = arch === 'laminate_chevron_45';
    const brickW = isHerring ? 0.665 : isChevron ? 0.9 : 1.2;
    const brickH = isHerring ? 0.133 : isChevron ? 0.15 : 0.1925;
    const rotZ = isChevron ? 0.7854 : isHerring ? 0.7854 : 0.0;
    procBody = `
    links.new(tc.outputs["UV"], mapping.inputs["Vector"])
    ${rotZ !== 0 ? `mapping.inputs["Rotation"].default_value = (0.0, 0.0, ${rotZ})` : ''}

    plank = nodes.new("ShaderNodeTexBrick")
    plank.location = (-520, 260)
    plank.offset = 0.333
    plank.inputs["Scale"].default_value = 1.0
    plank.inputs["Brick Width"].default_value = ${brickW}
    plank.inputs["Row Height"].default_value = ${brickH}
    plank.inputs["Mortar Size"].default_value = 0.0045
    plank.inputs["Mortar Smooth"].default_value = 0.45
    plank.inputs["Color1"].default_value = ${pyVec4(mat.baseHex)}
    plank.inputs["Color2"].default_value = ${pyVec4(mat.accentHex ?? mat.baseHex)}
    plank.inputs["Mortar"].default_value = ${pyVec4(mat.secondaryHex)}
    links.new(mapping.outputs["Vector"], plank.inputs["Vector"])

    grain_map = nodes.new("ShaderNodeMapping")
    grain_map.location = (-520, -40)
    grain_map.inputs["Scale"].default_value = (1.6, 18.0, 1.6)
    links.new(mapping.outputs["Vector"], grain_map.inputs["Vector"])

    grain = nodes.new("ShaderNodeTexNoise")
    grain.location = (-280, -40)
    grain.inputs["Scale"].default_value = 6.5
    grain.inputs["Detail"].default_value = 10.0
    grain.inputs["Roughness"].default_value = 0.62
    grain.inputs["Distortion"].default_value = 1.35
    links.new(grain_map.outputs["Vector"], grain.inputs["Vector"])

    grain_ramp = nodes.new("ShaderNodeValToRGB")
    grain_ramp.location = (-40, 20)
    grain_ramp.color_ramp.elements[0].position = 0.25
    grain_ramp.color_ramp.elements[0].color = ${pyVec4(mat.secondaryHex)}
    grain_ramp.color_ramp.elements[1].position = 0.78
    grain_ramp.color_ramp.elements[1].color = ${pyVec4(mat.baseHex)}
    links.new(grain.outputs["Fac"], grain_ramp.inputs["Fac"])

    mix_wood = nodes.new("ShaderNodeMix")
    mix_wood.data_type = "RGBA"
    mix_wood.blend_type = "MULTIPLY"
    mix_wood.location = (180, 220)
    mix_wood.inputs["Factor"].default_value = 0.42
    links.new(plank.outputs["Color"], mix_wood.inputs[6])
    links.new(grain_ramp.outputs["Color"], mix_wood.inputs[7])
    links.new(mix_wood.outputs[2], bsdf.inputs["Base Color"])

    rough_map = nodes.new("ShaderNodeMapRange")
    rough_map.location = (180, 20)
    rough_map.inputs["To Min"].default_value = ${Number(clamp(effRough * 0.8, 0.18, 0.72).toFixed(3))}
    rough_map.inputs["To Max"].default_value = ${Number(clamp(effRough * 1.25, 0.3, 0.92).toFixed(3))}
    links.new(grain.outputs["Fac"], rough_map.inputs["Value"])
    links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])

    bump_mix = nodes.new("ShaderNodeMath")
    bump_mix.operation = "MULTIPLY"
    bump_mix.location = (120, -220)
    links.new(plank.outputs["Fac"], bump_mix.inputs[0])
    bump_mix.inputs[1].default_value = -0.85

    bump = nodes.new("ShaderNodeBump")
    bump.location = (320, -220)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.55, 0.0, 1.0).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.002
    links.new(bump_mix.outputs["Value"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'marble_bookmatch_vein') {
    procBody = `
    links.new(tc.outputs["UV"], mapping.inputs["Vector"])
    sep = nodes.new("ShaderNodeSeparateXYZ")
    sep.location = (-560, 120)
    links.new(mapping.outputs["Vector"], sep.inputs["Vector"])

    ping = nodes.new("ShaderNodeMath")
    ping.operation = "PINGPONG"
    ping.location = (-380, 180)
    ping.inputs[1].default_value = 0.5
    links.new(sep.outputs["X"], ping.inputs[0])

    comb = nodes.new("ShaderNodeCombineXYZ")
    comb.location = (-200, 120)
    links.new(ping.outputs["Value"], comb.inputs["X"])
    links.new(sep.outputs["Y"], comb.inputs["Y"])
    links.new(sep.outputs["Z"], comb.inputs["Z"])

    wave = nodes.new("ShaderNodeTexWave")
    wave.location = (0, 220)
    wave.wave_type = "BANDS"
    wave.bands_direction = "DIAGONAL"
    wave.inputs["Scale"].default_value = 2.4
    wave.inputs["Distortion"].default_value = 9.5
    wave.inputs["Detail"].default_value = 8.0
    wave.inputs["Detail Scale"].default_value = 1.8
    links.new(comb.outputs["Vector"], wave.inputs["Vector"])

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.location = (220, 220)
    cr = ramp.color_ramp
    cr.elements[0].position = 0.0
    cr.elements[0].color = ${pyVec4(mat.secondaryHex)}
    e1 = cr.elements.new(0.16)
    e1.color = ${pyVec4(mat.accentHex ?? mat.secondaryHex)}
    cr.elements[1].position = 0.42
    cr.elements[1].color = ${pyVec4(mat.baseHex)}
    links.new(wave.outputs["Fac"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    _set_input(bsdf, ("Roughness",), ${effRough})

    bump = nodes.new("ShaderNodeBump")
    bump.location = (260, -180)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.2, 0.0, 1.0).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.001
    links.new(wave.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'fluted_stone_panel' || arch === 'exterior_wpc_slat') {
    const isWpc = arch === 'exterior_wpc_slat';
    procBody = `
    links.new(tc.outputs["UV"], mapping.inputs["Vector"])
    flute = nodes.new("ShaderNodeTexWave")
    flute.location = (-460, 220)
    flute.wave_type = "BANDS"
    flute.bands_direction = "X"
    flute.wave_profile = "${isWpc ? 'SAW' : 'SIN'}"
    flute.inputs["Scale"].default_value = ${isWpc ? '10.0' : '14.0'}
    flute.inputs["Distortion"].default_value = 0.0
    links.new(mapping.outputs["Vector"], flute.inputs["Vector"])

    strata = nodes.new("ShaderNodeTexNoise")
    strata.location = (-460, -40)
    strata.inputs["Scale"].default_value = ${isWpc ? '14.0' : '6.0'}
    strata.inputs["Detail"].default_value = 8.0
    links.new(mapping.outputs["Vector"], strata.inputs["Vector"])

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.location = (-140, 200)
    ramp.color_ramp.elements[0].position = ${isWpc ? '0.22' : '0.12'}
    ramp.color_ramp.elements[0].color = ${pyVec4(mat.secondaryHex)}
    ramp.color_ramp.elements[1].position = ${isWpc ? '0.32' : '0.82'}
    ramp.color_ramp.elements[1].color = ${pyVec4(mat.baseHex)}
    links.new(flute.outputs["Fac"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    _set_input(bsdf, ("Roughness",), ${effRough})

    bump = nodes.new("ShaderNodeBump")
    bump.location = (220, -180)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.9, 0.0, 1.0).toFixed(3))}
    bump.inputs["Distance"].default_value = ${isWpc ? '0.012' : '0.008'}
    links.new(flute.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'ceramic_handcrafted_10x30') {
    procBody = `
    links.new(tc.outputs["UV"], mapping.inputs["Vector"])
    brick = nodes.new("ShaderNodeTexBrick")
    brick.location = (-480, 220)
    brick.offset = 0.5
    brick.inputs["Scale"].default_value = 2.0
    brick.inputs["Brick Width"].default_value = 0.6
    brick.inputs["Row Height"].default_value = 0.2
    brick.inputs["Mortar Size"].default_value = 0.01
    brick.inputs["Mortar Smooth"].default_value = 0.25
    brick.inputs["Color1"].default_value = ${pyVec4(mat.baseHex)}
    brick.inputs["Color2"].default_value = ${pyVec4(mat.accentHex ?? mat.secondaryHex)}
    brick.inputs["Mortar"].default_value = (0.72, 0.70, 0.66, 1.0)
    links.new(mapping.outputs["Vector"], brick.inputs["Vector"])

    glaze = nodes.new("ShaderNodeTexNoise")
    glaze.location = (-480, -80)
    glaze.inputs["Scale"].default_value = 18.0
    glaze.inputs["Detail"].default_value = 4.0
    links.new(mapping.outputs["Vector"], glaze.inputs["Vector"])

    links.new(brick.outputs["Color"], bsdf.inputs["Base Color"])
    _set_input(bsdf, ("Roughness",), ${effRough})

    bump = nodes.new("ShaderNodeBump")
    bump.location = (220, -200)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.48, 0.0, 1.0).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.0025
    links.new(glaze.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (arch === 'pebble_mosaic_r11') {
    procBody = `
    links.new(tc.outputs["UV"], mapping.inputs["Vector"])
    vor = nodes.new("ShaderNodeTexVoronoi")
    vor.location = (-480, 220)
    vor.feature = "DISTANCE_TO_EDGE"
    vor.inputs["Scale"].default_value = 16.0
    vor.inputs["Randomness"].default_value = 0.85
    links.new(mapping.outputs["Vector"], vor.inputs["Vector"])

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.location = (-160, 220)
    ramp.color_ramp.elements[0].position = 0.08
    ramp.color_ramp.elements[0].color = ${pyVec4(mat.secondaryHex)}
    ramp.color_ramp.elements[1].position = 0.16
    ramp.color_ramp.elements[1].color = ${pyVec4(mat.baseHex)}
    links.new(vor.outputs["Distance"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    _set_input(bsdf, ("Roughness",), ${effRough})

    bump = nodes.new("ShaderNodeBump")
    bump.location = (220, -180)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.78, 0.0, 1.0).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.004
    links.new(vor.outputs["Distance"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else if (
    arch === 'supramat_cabinet_panel' ||
    arch === 'boiserie_wall_molding' ||
    arch === 'exterior_fugali_cladding'
  ) {
    const isFugali = arch === 'exterior_fugali_cladding';
    const isMolding = arch === 'boiserie_wall_molding';
    procBody = `
    links.new(tc.outputs["UV"], mapping.inputs["Vector"])
    panel = nodes.new("ShaderNodeTexBrick")
    panel.location = (-480, 220)
    panel.offset = 0.0
    panel.inputs["Scale"].default_value = 1.0
    panel.inputs["Brick Width"].default_value = ${isFugali ? '4.0' : isMolding ? '0.6' : '0.6'}
    panel.inputs["Row Height"].default_value = ${isFugali ? '0.2' : isMolding ? '0.9' : '1.2'}
    panel.inputs["Mortar Size"].default_value = ${isFugali ? '0.012' : isMolding ? '0.025' : '0.004'}
    panel.inputs["Mortar Smooth"].default_value = ${isMolding ? '0.45' : '0.2'}
    panel.inputs["Color1"].default_value = ${pyVec4(mat.baseHex)}
    panel.inputs["Color2"].default_value = ${pyVec4(mat.baseHex)}
    panel.inputs["Mortar"].default_value = ${pyVec4(mat.secondaryHex)}
    links.new(mapping.outputs["Vector"], panel.inputs["Vector"])

    micro = nodes.new("ShaderNodeTexNoise")
    micro.location = (-480, -80)
    micro.inputs["Scale"].default_value = ${isFugali ? '140.0' : '60.0'}
    micro.inputs["Detail"].default_value = 8.0
    links.new(mapping.outputs["Vector"], micro.inputs["Vector"])

    links.new(panel.outputs["Color"], bsdf.inputs["Base Color"])
    _set_input(bsdf, ("Roughness",), ${effRough})

    bump = nodes.new("ShaderNodeBump")
    bump.location = (220, -200)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * (isFugali ? 0.65 : isMolding ? 0.85 : 0.25), 0.0, 1.0).toFixed(3))}
    bump.inputs["Distance"].default_value = ${isMolding ? '0.009' : isFugali ? '0.006' : '0.0015'}
    links.new(panel.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  } else {
    // Anisotropic Brushed Architectural Metals (Brass, Bronze, Powder-Coat Black, Inox, Gunmetal)
    const isPowderCoat = arch === 'powder_coat_black';
    const stretchX = isPowderCoat ? 180.0 : 14.0;
    const stretchY = isPowderCoat ? 180.0 : 280.0;
    procBody = `
    links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    brush_map = nodes.new("ShaderNodeMapping")
    brush_map.location = (-540, -100)
    brush_map.inputs["Scale"].default_value = (${stretchX}, ${stretchY}, ${stretchX})
    links.new(mapping.outputs["Vector"], brush_map.inputs["Vector"])

    brush_noise = nodes.new("ShaderNodeTexNoise")
    brush_noise.location = (-300, -100)
    brush_noise.inputs["Scale"].default_value = 4.0
    brush_noise.inputs["Detail"].default_value = 10.0
    brush_noise.inputs["Roughness"].default_value = 0.65
    links.new(brush_map.outputs["Vector"], brush_noise.inputs["Vector"])

    col_ramp = nodes.new("ShaderNodeValToRGB")
    col_ramp.location = (-40, 200)
    col_ramp.color_ramp.elements[0].position = 0.2
    col_ramp.color_ramp.elements[0].color = ${pyVec4(mat.secondaryHex)}
    col_ramp.color_ramp.elements[1].position = 0.82
    col_ramp.color_ramp.elements[1].color = ${pyVec4(mat.baseHex)}
    links.new(brush_noise.outputs["Fac"], col_ramp.inputs["Fac"])
    links.new(col_ramp.outputs["Color"], bsdf.inputs["Base Color"])

    rough_map = nodes.new("ShaderNodeMapRange")
    rough_map.location = (120, 20)
    rough_map.inputs["To Min"].default_value = ${Number(clamp(effRough * 0.76, 0.06, 0.85).toFixed(3))}
    rough_map.inputs["To Max"].default_value = ${Number(clamp(effRough * 1.24, 0.12, 0.96).toFixed(3))}
    links.new(brush_noise.outputs["Fac"], rough_map.inputs["Value"])
    links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])

    _set_input(bsdf, ("Metallic",), ${mat.metalness})
    ${mat.anisotropy ? `_set_input(bsdf, ("Anisotropic",), ${mat.anisotropy})` : ''}

    bump = nodes.new("ShaderNodeBump")
    bump.location = (200, -200)
    bump.inputs["Strength"].default_value = ${Number(clamp(effNormal * 0.25, 0.0, 1.0).toFixed(3))}
    bump.inputs["Distance"].default_value = 0.0008
    links.new(brush_noise.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])`;
  }

  const indentedProcBody = procBody
    .split('\n')
    .map((line) => (line.trim().length > 0 ? `    ${line}` : line))
    .join('\n');

  const isSpecialOptics =
    arch === 'low_e_arch_glass' ||
    arch === 'pool_turquoise_water' ||
    arch === 'led_warm_cove_3000k' ||
    arch === 'smoked_mirror_bronze';

  return `def ${fnName}(tex_root=None):
    mat = bpy.data.materials.get("${safeName}") or bpy.data.materials.new(name="${safeName}")
    nt = _ensure_mat_nodes(mat)
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    out.location = (860, 0)

    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (520, 0)
    _set_input(bsdf, ("Metallic",), ${mat.metalness})
    _set_input(bsdf, ("IOR",), ${mat.ior})
    ${mat.clearcoat ? `_set_input(bsdf, ("Coat Weight", "Clearcoat"), ${mat.clearcoat})` : ''}
    ${mat.clearcoatRoughness ? `_set_input(bsdf, ("Coat Roughness", "Clearcoat Roughness"), ${mat.clearcoatRoughness})` : ''}
    ${mat.sheen ? `_set_input(bsdf, ("Sheen Weight", "Sheen"), ${mat.sheen})` : ''}
    ${mat.sheenRoughness ? `_set_input(bsdf, ("Sheen Roughness",), ${mat.sheenRoughness})` : ''}
    ${mat.anisotropy ? `_set_input(bsdf, ("Anisotropic",), ${mat.anisotropy})` : ''}
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tc = nodes.new("ShaderNodeTexCoord")
    tc.location = (-940, 0)
    mapping = nodes.new("ShaderNodeMapping")
    mapping.location = (-740, 0)
    mapping.inputs["Scale"].default_value = (${scaleX}, ${scaleY}, ${scaleX})
${
  isSpecialOptics
    ? `${procBody}`
    : `
    # ZIP paketinden çıkan 1K/2K dikişsiz PNG haritaları script yanında varsa otomatik bağla;
    # yoksa Blender 5.3 Cycles/EEVEE prosedürel düğüm ağacını kur.
    local_maps = _find_local_pbr_maps("${mat.slug}", tex_root)
    if local_maps is not None:
        links.new(tc.outputs["UV"], mapping.inputs["Vector"])
        if hasattr(mat, "displacement_method"):
            mat.displacement_method = "BOTH"
        _wire_local_pbr_maps(nodes, links, mapping, bsdf, out, local_maps, ${effNormal}, ${dispMeters})
        print(f"[MimarKatalog] Yerel dikişsiz PNG PBR haritaları bağlandı: ${mat.slug}")
    else:
${indentedProcBody}`
}
${assetMarkBlock}
    return mat`;
}

export function generateBlenderPbrShaderScript(
  material: PbrMaterialAsset,
  tuning: PbrTuningState = DEFAULT_PBR_TUNING,
): string {
  const fnName = `build_mat_${material.slug}`;
  const assignBlock = tuning.assignToSelected
    ? `
    obj = bpy.context.active_object
    if obj and obj.type == "MESH":
        if len(obj.data.materials) == 0:
            obj.data.materials.append(mat)
        else:
            obj.data.materials[0] = mat
        print(f"[MimarKatalog] '{mat.name}' aktif nesneye atandı: {obj.name}")
    else:
        print(f"[MimarKatalog] '{mat.name}' malzeme kütüphanesine eklendi.")`
    : `
    print(f"[MimarKatalog] '{mat.name}' malzeme kütüphanesine eklendi.")`;

  return `# ==============================================================================
# MimarKatalog — Türk Mimarisi PBR Shader Scripti (Blender 5.3 Cycles & BLENDER_EEVEE)
# Uyumluluk : Blender 5.0–5.3+ (Python 3.13 · 4.2+ Geriye Uyumlu)
# Malzeme   : ${material.name}
# Kategori  : ${material.category}${material.brandOrQuarry ? `\n# Marka/Ocak: ${material.brandOrQuarry}${material.seriesName ? ` — ${material.seriesName}` : ''}` : ''}${material.commercialFormat ? `\n# Ticari Ebat: ${material.commercialFormat}${material.surfaceFinish ? ` · ${material.surfaceFinish}` : ''}` : ''}
# Kaynak    : ${material.license}
# Ölçek     : ${material.tileSizeCm.width}×${material.tileSizeCm.height} cm (UV Çarpanı: ${tuning.uvScale.toFixed(2)}x)
# ==============================================================================
import os
import tempfile
import urllib.request
import bpy

${buildBlenderHelpersSnippet()}

${buildSingleMaterialFunctionCode(material, tuning)}

def main():
    base_dir = os.path.dirname(bpy.data.filepath) if bpy.data.filepath else tempfile.gettempdir()
    tex_root = os.path.join(base_dir, "mimarkatalog_textures")
    mat = ${fnName}(tex_root)
${assignBlock}

if __name__ == "__main__":
    main()
`;
}

export function generateBatchPbrLibraryScript(
  materials: PbrMaterialAsset[],
  resolution: PbrResolution = '2k',
  markAsAsset = true,
): string {
  const tuning: PbrTuningState = {
    ...DEFAULT_PBR_TUNING,
    resolution,
    markAsAsset,
    assignToSelected: false,
  };

  const funcs = materials.map((m) => buildSingleMaterialFunctionCode(m, tuning)).join('\n\n');
  const calls = materials
    .map((m) => `    created.append(build_mat_${m.slug}(tex_root))`)
    .join('\n');

  return `# ==============================================================================
# MimarKatalog — Toplu Türk Mimarisi PBR Malzeme Kütüphanesi (Blender 5.3 · 4.2+ Uyumlu)
# İçerik    : ${materials.length} adet 1:1 Metrik PBR Shader (${resolution.toUpperCase()})
# Asset Tag : ${markAsAsset ? 'Blender Asset Browser için otomatik işaretli (asset_mark)' : 'Standart Materyal'}
# ==============================================================================
import os
import tempfile
import urllib.request
import bpy

${buildBlenderHelpersSnippet()}

${funcs}

def main():
    base_dir = os.path.dirname(bpy.data.filepath) if bpy.data.filepath else tempfile.gettempdir()
    tex_root = os.path.join(base_dir, "mimarkatalog_textures")
    created = []
${calls}
    print(f"[MimarKatalog] {len(created)} adet PBR malzeme başarıyla oluşturuldu:")
    for m in created:
        print(f"  - {m.name}")

if __name__ == "__main__":
    main()
`;
}
