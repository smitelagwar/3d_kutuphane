import { normalizeTurkish } from './catalogLogic';
import {
  DEFAULT_PBR_TUNING,
  TURKISH_PBR_MATERIALS,
  generateBlenderPbrShaderScript,
  resolvePolyHavenMapUrls,
  type PbrMaterialAsset,
  type PbrResolution,
  type PbrSourceKind,
  type PbrTuningState,
} from './pbrMaterialLibrary';

export type SurfaceCollectionId =
  | 'all'
  | 'seramik'
  | 'mermer'
  | 'laminant'
  | 'duvar-dolap'
  | 'cephe-cati'
  | 'kumas-metal';

export type RoomFilterId =
  | 'all'
  | 'banyo'
  | 'mutfak'
  | 'salon'
  | 'dis-cephe';

export type GallerySortMode =
  | 'featured'
  | 'name-asc'
  | 'matte-first'
  | 'glossy-first';

export interface MaterialGalleryFilterState {
  collection: SurfaceCollectionId;
  query: string;
  room: RoomFilterId;
  source: PbrSourceKind | 'all';
  sortBy: GallerySortMode;
}

export interface SurfaceCollectionDefinition {
  id: SurfaceCollectionId;
  label: string;
  shortLabel: string;
  description: string;
  exampleTerms: string[];
}

export const SURFACE_COLLECTIONS: SurfaceCollectionDefinition[] = [
  {
    id: 'all',
    label: 'Tüm Yüzeyler',
    shortLabel: 'Tümü',
    description: 'Türkiye mimarisinde kullanılan tüm seramik, mermer, laminat, cephe ve iç mekan PBR dokuları.',
    exampleTerms: ['seramik', 'mermer', 'laminant', 'traverten', 'supramat'],
  },
  {
    id: 'seramik',
    label: 'Seramik & Porselen',
    shortLabel: 'Seramik',
    description: 'VitrA, Kalebodur, NG Kütahya, Bien, Qua Granite, Seranit, Ege Seramik ve İznik/Alaçatı karoları.',
    exampleTerms: ['60x120', 'banyo seramik', 'metro', 'kit-kat', 'terrazzo'],
  },
  {
    id: 'mermer',
    label: 'Mermer & Doğal Taş',
    shortLabel: 'Mermer',
    description: 'Afyon, Marmara, Denizli traverten, Elazığ Vişne, Statuario/Calacatta Bookmatch, bazalt ve kuvars plakalar.',
    exampleTerms: ['traverten', 'bookmatch', 'calacatta', 'marmara', 'limra'],
  },
  {
    id: 'laminant',
    label: 'Laminat & Parke',
    shortLabel: 'Laminat',
    description: 'Çamsan, AGT, Yıldız Entegre VarioClic, Floorpan, Krono, Kronotex, Classen ve balıksırtı/chevron parkeler.',
    exampleTerms: ['çamsan', 'agt', 'varioclic', 'balıksırtı', 'chevron'],
  },
  {
    id: 'duvar-dolap',
    label: 'Duvar, Sıva & Dolap',
    shortLabel: 'Duvar & Dolap',
    description: 'AGT Supramat kapaklar, MDFLAM ahşap kaplamalar, duvar çıtalama (boiserie), akustik çıta ve mikrobeton.',
    exampleTerms: ['supramat', 'çıtalama', 'mikrobeton', 'mdflam', 'akustik'],
  },
  {
    id: 'cephe-cati',
    label: 'Dış Cephe & Çatı',
    shortLabel: 'Cephe & Çatı',
    description: 'Fugalı mantolama, WPC cephe latası, brüt beton, Corten çelik, Alaturka/Marsilya/antrasit çatı kiremidi ve havuz.',
    exampleTerms: ['fugalı', 'wpc', 'kiremit', 'brüt beton', 'havuz'],
  },
  {
    id: 'kumas-metal',
    label: 'Kumaş & Metal',
    shortLabel: 'Kumaş & Metal',
    description: 'Yün bukle, kadife, keten döşemelikler ile fırçalı pirinç, bronz, mat siyah ve PVD metal armatür dokuları.',
    exampleTerms: ['bukle', 'kadife', 'pirinç', 'bronz', 'mat siyah'],
  },
];

export const ROOM_FILTERS: Array<{ id: RoomFilterId; label: string }> = [
  { id: 'all', label: 'Tüm Alanlar' },
  { id: 'banyo', label: 'Banyo & Spa' },
  { id: 'mutfak', label: 'Mutfak & Tezgah' },
  { id: 'salon', label: 'Salon & Oda' },
  { id: 'dis-cephe', label: 'Dış Cephe & Teras' },
];

export const GALLERY_SORT_OPTIONS: Array<{ id: GallerySortMode; label: string }> = [
  { id: 'featured', label: 'Öne Çıkanlar' },
  { id: 'name-asc', label: 'Ada Göre (A–Z)' },
  { id: 'matte-first', label: 'Mat → Parlak' },
  { id: 'glossy-first', label: 'Parlak → Mat' },
];

export const DEFAULT_GALLERY_FILTERS: MaterialGalleryFilterState = {
  collection: 'all',
  query: '',
  room: 'all',
  source: 'all',
  sortBy: 'featured',
};

const SERAMIK_TOKENS = [
  'seramik',
  'porselen',
  'karo',
  'fayans',
  'vitra',
  'kalebodur',
  'kalesinterflex',
  'ng kutahya',
  'bien',
  'qua granite',
  'seranit',
  'ege seramik',
  'seramiksan',
  'yurtbay',
  'decovita',
  'graniser',
  'zellige',
  'kit-kat',
  'kitkat',
  'metro',
  'altigen',
  'terrazzo',
  'cini',
  'iznik',
  'alacati',
  'mozaik',
  'verano',
  'lappato',
  'rektifiyeli',
  'flut',
  'kabartma',
];

const MERMER_TOKENS = [
  'mermer',
  'traverten',
  'oniks',
  'granit',
  'bazalt',
  'andezit',
  'limra',
  'kayrak',
  'arduvaz',
  'kuvars',
  'cimstone',
  'belenco',
  'laminam',
  'neolith',
  'dekton',
  'calacatta',
  'statuario',
  'emperador',
  'marmara',
  'afyon',
  'burdur',
  'denizli',
  'elazig',
  'toros',
  'tundra',
  'mugla',
  'milas',
  'verde guatemala',
  'taj mahal',
  'bookmatch',
  'dogal tas',
  'yivli traverten',
];

const LAMINANT_TOKENS = [
  'laminat',
  'laminant',
  'parke',
  'camsan',
  'agt effect',
  'agt bella',
  'agt armonia',
  'agt parke',
  'varioclic',
  'vario',
  'floorpan',
  'krono',
  'kronotex',
  'classen',
  'logoclic',
  'euro home',
  'vitale',
  'peli',
  'terraclick',
  'baliksirti',
  'chevron',
  '4v derzli',
  'plank',
  'rabita',
  'lamine',
  'teak deck',
];

const CEPHE_CATI_TOKENS = [
  'kiremit',
  'cati',
  'fugali',
  'mantolama',
  'wpc',
  'corten',
  'havuz',
  'breeze block',
  'kapadokya',
  'alacati tas',
  'bodrum tas',
  'tugla',
  'brut beton',
  'low-e',
  'dis cephe',
];

const DUVAR_DOLAP_TOKENS = [
  'supramat',
  'mdflam',
  'dolap',
  'boiserie',
  'citalama',
  'lambri',
  'akustik',
  'duvar paneli',
  'siva',
  'mikrobeton',
  'limewash',
  'kirec',
  'lake',
  'alci',
  'led',
  'ayna',
  'yivli cam',
  'mobilya',
  'veneer',
  'kaplama',
];

const NON_FLOORING_WOOD_TOKENS = [
  'mdflam',
  'dolap',
  'mobilya',
  'lambri',
  'akustik',
  'duvar paneli',
  'duvar cita',
  'supramat',
  'boiserie',
  'kaplama',
  'veneer',
  'wpc',
  'cephe lata',
];

function buildMaterialIdentityHaystack(mat: PbrMaterialAsset): string {
  return normalizeTurkish(
    [
      mat.name,
      mat.turkishSubtitle,
      mat.category,
      mat.brandOrQuarry ?? '',
      mat.seriesName ?? '',
      mat.commercialFormat ?? '',
      mat.surfaceFinish ?? '',
    ].join(' '),
  );
}

function buildMaterialSearchHaystack(mat: PbrMaterialAsset): string {
  return normalizeTurkish(
    [
      mat.name,
      mat.turkishSubtitle,
      mat.category,
      mat.brandOrQuarry ?? '',
      mat.seriesName ?? '',
      mat.commercialFormat ?? '',
      mat.surfaceFinish ?? '',
      mat.architecturalNote,
      mat.roomUses.join(' '),
      mat.searchKeywords.join(' '),
    ].join(' '),
  );
}

function hasAnyToken(haystack: string, tokens: string[]): boolean {
  return tokens.some((token) => haystack.includes(token));
}

/**
 * Normalizes Turkish surface search queries, including common colloquial
 * architectural spellings like "laminant" -> "laminat" and "fayans" / "karo".
 */
export function expandTurkishSurfaceQuery(rawQuery: string): string[] {
  const normalized = normalizeTurkish(rawQuery);
  if (!normalized) return [];

  const tokens = normalized.split(/\s+/).filter(Boolean);
  return tokens.map((token) => {
    if (token === 'laminant') return 'laminat';
    if (token === 'mermerit') return 'mermer';
    if (token === 'parkeler') return 'parke';
    if (token === 'seramikler') return 'seramik';
    if (token === 'mermerler') return 'mermer';
    return token;
  });
}

/**
 * Classifies a PBR material into all applicable Turkish surface collections
 * using primary identity fields (never pairing notes, preventing false cross-leakage).
 */
export function getMaterialSurfaceCollections(
  material: PbrMaterialAsset,
): SurfaceCollectionId[] {
  const identity = buildMaterialIdentityHaystack(material);
  const groups = new Set<SurfaceCollectionId>();

  const arch = material.proceduralArchetype;
  const isNonFlooringWood =
    arch === 'fluted_walnut_slat' ||
    arch === 'supramat_cabinet_panel' ||
    arch === 'boiserie_wall_molding' ||
    arch === 'boiserie_satin_lacquer' ||
    arch === 'exterior_wpc_slat' ||
    hasAnyToken(identity, NON_FLOORING_WOOD_TOKENS);

  // 1. Laminat & Parke (strictly flooring: laminate, herringbone, chevron, solid/engineered parquet, deck)
  if (
    arch === 'laminate_plank_4v' ||
    arch === 'laminate_herringbone_macar' ||
    arch === 'laminate_chevron_45' ||
    (!isNonFlooringWood &&
      (hasAnyToken(identity, LAMINANT_TOKENS) ||
        (material.category === 'Ahşap & Parke' &&
          hasAnyToken(identity, ['zemin', 'doseme', 'floor']))))
  ) {
    groups.add('laminant');
  }

  // 2. Seramik & Porselen
  if (
    arch === 'porcelain_rectified_marble' ||
    arch === 'porcelain_rectified_stone' ||
    arch === 'porcelain_wood_plank_20x120' ||
    arch === 'ceramic_metro_beveled' ||
    arch === 'ceramic_kitkat_fluted' ||
    arch === 'ceramic_hexagon_tile' ||
    arch === 'ceramic_3d_fluted_wall' ||
    arch === 'ceramic_handcrafted_10x30' ||
    arch === 'turkish_iznik_cini' ||
    arch === 'turkish_alacati_karo' ||
    arch === 'porcelain_terrazzo_venetian' ||
    arch === 'zellige_tile' ||
    arch === 'pebble_mosaic_r11' ||
    arch === 'pool_mosaic_glass' ||
    hasAnyToken(identity, SERAMIK_TOKENS)
  ) {
    groups.add('seramik');
  }

  // 3. Mermer & Doğal Taş
  if (
    material.category === 'Doğal Taş & Mermer' ||
    arch === 'marble_bookmatch_vein' ||
    arch === 'fluted_stone_panel' ||
    arch === 'calacatta_viola' ||
    arch === 'vein_cut_travertine' ||
    arch === 'afyon_sugar_marble' ||
    arch === 'emperador_dark_marble' ||
    arch === 'mugla_lilac_marble' ||
    arch === 'hamam_marmara_stripe' ||
    arch === 'turkish_breccia_marble' ||
    arch === 'turkish_lightning_marble' ||
    arch === 'turkish_cloudy_marble' ||
    arch === 'turkish_banded_travertine' ||
    arch === 'turkish_backlit_onyx' ||
    arch === 'turkish_crystalline_granite' ||
    arch === 'engineered_quartz_slab' ||
    hasAnyToken(identity, MERMER_TOKENS)
  ) {
    groups.add('mermer');
  }

  // 4. Duvar, Sıva & Dolap
  if (
    material.category === 'Sıva & Mikrobeton' ||
    arch === 'supramat_cabinet_panel' ||
    arch === 'boiserie_wall_molding' ||
    arch === 'boiserie_satin_lacquer' ||
    arch === 'fluted_walnut_slat' ||
    arch === 'fluted_glass' ||
    arch === 'smoked_mirror_bronze' ||
    arch === 'led_warm_cove_3000k' ||
    (material.category === 'Ahşap & Parke' && isNonFlooringWood) ||
    hasAnyToken(identity, DUVAR_DOLAP_TOKENS)
  ) {
    groups.add('duvar-dolap');
  }

  // 5. Dış Cephe & Çatı
  if (
    arch === 'exterior_fugali_cladding' ||
    arch === 'exterior_wpc_slat' ||
    arch === 'corten_villa_steel' ||
    arch === 'pool_turquoise_water' ||
    arch === 'terracotta_breeze_block' ||
    arch === 'low_e_arch_glass' ||
    hasAnyToken(identity, CEPHE_CATI_TOKENS)
  ) {
    groups.add('cephe-cati');
  }

  // 6. Kumaş & Metal
  if (material.category === 'Kumaş & Deri' || material.category === 'Metal & Armatür') {
    groups.add('kumas-metal');
  }

  // Guarantee every material belongs to at least one surface collection
  if (groups.size === 0) {
    if (material.category === 'Seramik & Dış Cephe') groups.add('seramik');
    else if (material.category === 'Ahşap & Parke') groups.add('laminant');
    else groups.add('duvar-dolap');
  }

  return Array.from(groups);
}

/**
 * Returns the primary Turkish surface label for concise card display.
 */
export function getPrimarySurfaceLabel(material: PbrMaterialAsset): string {
  const groups = getMaterialSurfaceCollections(material);
  if (groups.includes('laminant')) return 'Laminat & Parke';
  if (groups.includes('seramik') && material.category === 'Seramik & Dış Cephe') {
    return 'Seramik & Porselen';
  }
  if (groups.includes('mermer')) return 'Mermer & Doğal Taş';
  if (groups.includes('seramik')) return 'Seramik & Porselen';
  if (groups.includes('cephe-cati')) return 'Dış Cephe & Çatı';
  if (groups.includes('duvar-dolap')) return 'Duvar & Dolap';
  return 'Kumaş & Metal';
}

export function matchesRoomFilter(material: PbrMaterialAsset, room: RoomFilterId): boolean {
  if (room === 'all') return true;
  const hay = normalizeTurkish(
    `${material.roomUses.join(' ')} ${material.name} ${material.turkishSubtitle} ${material.architecturalNote}`,
  );
  if (room === 'banyo') {
    return /banyo|dus|hamam|spa|lavabo|islak/.test(hay);
  }
  if (room === 'mutfak') {
    return /mutfak|tezgah|ada|dolap/.test(hay);
  }
  if (room === 'salon') {
    return /salon|oturma|yatak|antre|hol|koridor|calisma|ofis|lobi/.test(hay);
  }
  if (room === 'dis-cephe') {
    return /cephe|teras|balkon|havuz|bahce|cati|villa dis|veranda|avlu/.test(hay);
  }
  return true;
}

export function computeSurfaceCollectionCounts(
  materials: PbrMaterialAsset[] = TURKISH_PBR_MATERIALS,
): Record<SurfaceCollectionId, number> {
  const counts: Record<SurfaceCollectionId, number> = {
    all: materials.length,
    seramik: 0,
    mermer: 0,
    laminant: 0,
    'duvar-dolap': 0,
    'cephe-cati': 0,
    'kumas-metal': 0,
  };

  for (const mat of materials) {
    const groups = getMaterialSurfaceCollections(mat);
    for (const g of groups) {
      counts[g] += 1;
    }
  }
  return counts;
}

function getFeaturedPriorityScore(mat: PbrMaterialAsset, collection: SurfaceCollectionId): number {
  let score = 0;
  // Prioritize named Turkish brands / quarries first so iconic models lead each collection
  if (mat.brandOrQuarry) score += 20;
  if (collection === 'laminant' && mat.id.startsWith('tr-w4-')) score += 30;
  if (collection === 'seramik' && (mat.id.startsWith('tr-w3-') || mat.id.startsWith('tr-w4-'))) {
    score += 25;
  }
  if (collection === 'mermer' && (mat.id.startsWith('tr-w4-') || mat.id.startsWith('tr-w3-'))) {
    score += 20;
  }
  if (collection === 'all' && mat.brandOrQuarry) score += 10;
  return score;
}

export function filterMaterialGallery(
  materials: PbrMaterialAsset[],
  filters: MaterialGalleryFilterState,
): PbrMaterialAsset[] {
  const queryTokens = expandTurkishSurfaceQuery(filters.query);

  const filtered = materials.filter((mat) => {
    if (filters.collection !== 'all') {
      const groups = getMaterialSurfaceCollections(mat);
      if (!groups.includes(filters.collection)) return false;
    }

    if (filters.source !== 'all' && mat.sourceKind !== filters.source) {
      return false;
    }

    if (!matchesRoomFilter(mat, filters.room)) {
      return false;
    }

    if (queryTokens.length > 0) {
      const hay = buildMaterialSearchHaystack(mat);
      const groups = getMaterialSurfaceCollections(mat).join(' ');
      const combined = `${hay} ${groups}`;
      const allMatch = queryTokens.every((tok) => combined.includes(tok));
      if (!allMatch) return false;
    }

    return true;
  });

  if (filters.sortBy === 'name-asc') {
    return [...filtered].sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  }
  if (filters.sortBy === 'matte-first') {
    return [...filtered].sort((a, b) => b.roughness - a.roughness);
  }
  if (filters.sortBy === 'glossy-first') {
    return [...filtered].sort((a, b) => a.roughness - b.roughness);
  }
  return [...filtered].sort(
    (a, b) =>
      getFeaturedPriorityScore(b, filters.collection) -
      getFeaturedPriorityScore(a, filters.collection),
  );
}

export interface BlenderPbrPackageSpec {
  scriptFilename: string;
  zipFilename: string;
  blenderScript: string;
  mapChannels: Array<{
    key: 'diff' | 'nor_gl' | 'rough' | 'disp' | 'ao';
    label: string;
    colorSpace: 'sRGB' | 'Non-Color';
    externalUrl?: string;
  }>;
  tileDimensionLabel: string;
  isProcedural: boolean;
}

export function buildBlenderPbrPackageSpec(
  material: PbrMaterialAsset,
  resolution: PbrResolution,
  options?: { markAsAsset?: boolean; assignToSelected?: boolean },
): BlenderPbrPackageSpec {
  const tuning: PbrTuningState = {
    ...DEFAULT_PBR_TUNING,
    resolution,
    markAsAsset: options?.markAsAsset ?? true,
    assignToSelected: options?.assignToSelected ?? true,
  };

  const isProcedural = material.sourceKind === 'procedural-cycles';
  const polyUrls =
    !isProcedural && material.polyHaven
      ? resolvePolyHavenMapUrls(material.polyHaven, resolution)
      : null;

  const proceduralResLabel = resolution === '1k' ? '1k' : '2k';

  const mapChannels: BlenderPbrPackageSpec['mapChannels'] = [
    {
      key: 'diff',
      label: 'Diffuse / Base Color',
      colorSpace: 'sRGB',
      externalUrl: polyUrls?.diffuseUrl,
    },
    {
      key: 'nor_gl',
      label: 'NormalGL (OpenGL)',
      colorSpace: 'Non-Color',
      externalUrl: polyUrls?.normalGlUrl,
    },
    {
      key: 'rough',
      label: 'Roughness',
      colorSpace: 'Non-Color',
      externalUrl: polyUrls?.roughnessUrl,
    },
    {
      key: 'disp',
      label: 'Displacement / Height',
      colorSpace: 'Non-Color',
      externalUrl: polyUrls?.displacementUrl,
    },
  ];

  if (isProcedural) {
    mapChannels.push({
      key: 'ao',
      label: 'Ambient Occlusion (AO)',
      colorSpace: 'Non-Color',
    });
  }

  return {
    scriptFilename: `mimarkatalog_pbr_${material.slug}_${resolution}.py`,
    zipFilename: `mimarkatalog_${material.slug}_${proceduralResLabel}_pbr.zip`,
    blenderScript: generateBlenderPbrShaderScript(material, tuning),
    mapChannels,
    tileDimensionLabel: `${material.tileSizeCm.width}×${material.tileSizeCm.height} cm`,
    isProcedural,
  };
}
