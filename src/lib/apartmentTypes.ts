import type { PbrResolution } from './pbrMaterialLibrary.ts';

export type ApartmentVerticalConfig =
  | 'normal_only'
  | 'basement_normal'
  | 'basement_shop_normal';

export type ApartmentUnitType = '2+1' | '3+1' | '4+1';

export type ApartmentUnitsPerFloor = 1 | 2 | 4;

export type ApartmentParcelOrder =
  | 'detached'
  | 'attached_both'
  | 'attached_left'
  | 'attached_right';

export type ApartmentLightingMood =
  | 'daylight_istanbul'
  | 'golden_hour'
  | 'twilight_blue_hour'
  | 'overcast_studio';

export type ApartmentFacadeStyleId =
  | 'modern_traverten_antrasit'
  | 'minimalist_beyaz_kompozit'
  | 'tugla_beton_loft'
  | 'ege_kufeki_ahsap';

export type ApartmentRailingStyle = 'glass_aluminum' | 'smoked_glass_black' | 'vertical_metal';

export type ApartmentGroundMode = 'lobby_apartments' | 'lobby_only' | 'commercial_shops';

export interface ApartmentFacadeMaterialPalette {
  styleId: ApartmentFacadeStyleId;
  labelTr: string;
  subtitleTr: string;
  primaryWallId: string;
  claddingStoneOrPanelId: string;
  accentCompositeId: string;
  windowFrameId: string;
  canopySoffitId: string;
  lobbyMarbleId: string;
  apartmentFloorId: string;
  interiorWallId: string;
  balconyFloorId: string;
  roofSlabId: string;
  copingId: string;
  basementConcreteId: string;
  swatchHex: [string, string, string];
}

export interface ApartmentBuildingInput {
  schemaVersion?: string;
  projectName: string;
  /** Single Turkish apartment vertical scheme */
  buildingConfiguration: ApartmentVerticalConfig;
  /** Turkish urban parcel order: detached (Ayrık Nizam) or attached party walls (Bitişik Nizam) */
  parcelOrder?: ApartmentParcelOrder;
  /** Optional custom building footprint width in cm (overrides default if valid) */
  customFootprintWidthCm?: number;
  /** Optional custom building footprint depth in cm (overrides default if valid) */
  customFootprintDepthCm?: number;
  /** Number of basement floors: 0 for normal_only, 1-2 for basement_* */
  basementFloors: number;
  /** Basement clear floor-to-floor height in cm (default 305 cm) */
  basementFloorHeightCm?: number;
  /** Include underground sloped parking ramp, garage door & kuranglez light wells */
  includeParkingRamp?: boolean;
  /** Ground floor behavior (auto-derived from buildingConfiguration if omitted) */
  groundFloorMode?: ApartmentGroundMode;
  /** Ground floor height in cm (default 320 for lobby/apt, 430 for commercial shops) */
  groundFloorHeightCm?: number;
  /** Elevated subasman height in cm for residential ground floors (0 for street-level shops) */
  subasmanHeightCm?: number;
  /** Number of commercial shops when groundFloorMode='commercial_shops' (1-4) */
  shopCount?: number;
  /** Number of repeating normal residential floors (1-14) */
  normalFloors: number;
  /** Typical normal floor-to-floor height in cm (default 300 cm = 282 clear + 18 slab) */
  normalFloorHeightCm?: number;
  /** Slab structural thickness in cm (default 18 cm) */
  slabThicknessCm?: number;
  /** Apartment layout typology */
  unitType: ApartmentUnitType;
  /** Apartments per typical floor (1, 2 or 4) */
  unitsPerFloor: ApartmentUnitsPerFloor;
  /** Closed cantilever projection on normal floors (kapalı çıkma) in cm (0..150 cm per Turkish zoning code) */
  cantileverDepthCm?: number;
  /** Open balcony depth in cm (100..240 cm) */
  balconyDepthCm?: number;
  /** Include recessed/open balconies on each unit */
  hasOpenBalconies?: boolean;
  /** Include floor-to-ceiling French balconies with flush glass guardrails */
  hasFrenchBalconies?: boolean;
  /** Include concealed louvered AC outdoor unit pockets on exposed facades */
  hasAcPockets?: boolean;
  /** Include cantilevered architectural entrance canopy + 3000K LEDs + street number plaque */
  hasEntranceCanopy?: boolean;
  /** Include horizontal cornice & vertical stone/composite facade joint rhythm on all exposed facades */
  hasFacadeJointRhythm?: boolean;
  /** Facade cladding panel grid module width in cm (default 120 cm) */
  facadePanelModuleCm?: number;
  /** Flat roof parapet height in cm (default 95 cm) */
  parapetHeightCm?: number;
  /** Include elevator machine room & stair access penthouse tower on roof */
  hasRoofPenthouseCore?: boolean;
  /** Pull back the topmost residential floor by 220 cm to form a Turkish 'Çekme Kat' roof terrace */
  hasSetbackTopFloor?: boolean;
  /** Build full interior room partitions with passable doorways inside normal floors */
  buildInteriorPartitions?: boolean;
  /** Floor index (1..normalFloors) receiving full interior trim (baseboards, curtain pelmets, 3000K LED coves) */
  showcaseFloorIndex?: number;
  /** Architectural lighting & sky preset */
  lightingMood?: ApartmentLightingMood;
  /** Legacy shorthand for twilight interior glow (synced with lightingMood='twilight_blue_hour') */
  twilightInteriorGlow?: boolean;
  /** Generate 240-frame (8s @ 30fps) architectural showcase flyby camera animation */
  includeVideoCameraPath?: boolean;
  /** Architectural facade material style */
  facadeStyle: ApartmentFacadeStyleId;
  /** Balcony & French balcony railing style */
  railingStyle?: ApartmentRailingStyle;
  /** Exterior architectural bevel in mm (default 2.0 mm) */
  microBevelMm?: number;
  /** PBR texture resolution for Blender shader loading */
  pbrResolution?: PbrResolution;
}

export interface ApartmentDiagnostic {
  severity: 'error' | 'warning' | 'info';
  code: string;
  messageTr: string;
}

export interface ApartmentStoryLevel {
  id: string;
  index: number; // -2, -1, 0, 1..N
  code: string; // -2.B, -1.B, Z, 1.K, 2.K...
  nameTr: string;
  role: 'basement' | 'ground_shop' | 'ground_lobby' | 'normal';
  elevationCm: number;
  floorToFloorHeightCm: number;
  clearHeightCm: number;
  slabThicknessCm: number;
  hasCantilever: boolean;
  isSetbackFloor: boolean;
  setbackDepthCm: number;
  unitCount: number;
  shopCount: number;
  grossAreaM2: number;
}

export interface ApartmentRectCm {
  xCm: number;
  yCm: number;
  widthCm: number;
  depthCm: number;
}

export interface ApartmentRoomRect extends ApartmentRectCm {
  id: string;
  unitIndex: number;
  unitLabel: string;
  nameTr: string;
  kind:
    | 'living'
    | 'kitchen'
    | 'master_bedroom'
    | 'bedroom'
    | 'bathroom'
    | 'hall'
    | 'shop'
    | 'lobby'
    | 'parking';
  areaM2: number;
}

export interface ApartmentInteriorDoorSpec {
  id: string;
  kind: 'entry_armored' | 'interior_room' | 'bathroom_door';
  /** Distance from start of wall in cm */
  offsetCm: number;
  widthCm: number;
  heightCm: number;
  labelTr: string;
}

export interface ApartmentInteriorWallSpec {
  id: string;
  x1Cm: number;
  y1Cm: number;
  x2Cm: number;
  y2Cm: number;
  thicknessCm: number;
  doors: ApartmentInteriorDoorSpec[];
}

export interface ApartmentCoreSpec extends ApartmentRectCm {
  elevatorShaftRectCm: ApartmentRectCm;
  stairwellRectCm: ApartmentRectCm;
  landingHallRectCm: ApartmentRectCm;
  /** Facade edge where vertical stairwell glazing sits */
  facadeSide: 'front' | 'back' | 'side';
  stairFlightsPerFloor: number;
  stepsPerFloor: number;
  riserCm: number;
  treadCm: number;
  /** Blondel ergonomics check: 2 * riserCm + treadCm (ideal 60..64 cm) */
  blondelSumCm: number;
}

export interface ApartmentBalconyElement extends ApartmentRectCm {
  id: string;
  kind: 'open_balcony' | 'french_balcony';
  facade: 'front' | 'back' | 'left' | 'right';
  unitIndex: number;
  railingHeightCm: number;
}

export interface ApartmentAcPocketElement extends ApartmentRectCm {
  id: string;
  facade: 'front' | 'back' | 'left' | 'right';
  unitIndex: number;
  heightCm: number;
  sillCm: number;
  louverCount: number;
}

export interface ApartmentFacadeWindowSpec {
  id: string;
  facade: 'front' | 'back' | 'left' | 'right';
  kind:
    | 'standard_window'
    | 'french_door'
    | 'balcony_slider'
    | 'stairwell_glass'
    | 'shopfront'
    | 'lobby_portal'
    | 'kuranglez'
    | 'garage_door';
  xCm: number;
  yCm: number;
  widthCm: number;
  heightCm: number;
  sillCm: number;
  panes: number;
  hasFrenchGuardrail: boolean;
}

export interface ApartmentColumnPoint {
  id: string;
  xCm: number;
  yCm: number;
  widthCm: number;
  depthCm: number;
}

export interface ApartmentCanopySpec {
  enabled: boolean;
  xCm: number;
  yCm: number;
  widthCm: number;
  projectionCm: number;
  thicknessCm: number;
  elevationCm: number;
  ledCount: number;
  streetNumberLabel: string;
}

export interface ApartmentParkingRampSpec {
  enabled: boolean;
  facade: 'right' | 'front';
  xCm: number;
  yCm: number;
  widthCm: number;
  runLengthCm: number;
  bottomElevationCm: number;
  doorHeightCm: number;
}

export interface ApartmentRoofSpec {
  slabElevationCm: number;
  parapetHeightCm: number;
  parapetThicknessCm: number;
  copingOverhangCm: number;
  hasPenthouseCore: boolean;
  penthouseHeightCm: number;
  penthouseRectCm: ApartmentRectCm;
  mechanicalScreenRectCm: ApartmentRectCm;
  setbackTerraceRectCm: ApartmentRectCm | null;
}

export interface ApartmentCameraSpec {
  id: string;
  labelTr: string;
  locationCm: [number, number, number];
  targetCm: [number, number, number];
  lensMm: number;
  shiftY: number;
  isInterior?: boolean;
}

/** World-space metric anchor for AI furniture placement & Spatial QA */
export interface ApartmentRoomWorldAnchorM {
  roomId: string;
  floorCode: string;
  storyIndex: number;
  unitIndex: number;
  unitLabel: string;
  nameTr: string;
  kind: ApartmentRoomRect['kind'];
  xMinM: number;
  xMaxM: number;
  yMinM: number;
  yMaxM: number;
  zFloorM: number;
  zCeilingM: number;
  widthM: number;
  depthM: number;
  clearHeightM: number;
  areaM2: number;
  centerM: [number, number, number];
}

export interface ApartmentAiFurnishingManifest {
  coordinateSystem: 'world_meters_z_up';
  spatialQaCompatible: boolean;
  collectionRoot: string;
  showcaseFloorIndex: number;
  recommendedCatalogQueries: Record<string, string>;
  roomsByFloor: Record<string, ApartmentRoomWorldAnchorM[]>;
}

export interface ApartmentSpatialIntegrity {
  roomOverlapCount: number;
  coreCollisionCount: number;
  partyWallViolations: number;
  slabCutoutVerified: boolean;
  blondelStairValid: boolean;
  blondelSumCm: number;
  allChecksPassed: boolean;
}

export interface ApartmentBuildingMetrics {
  totalFloorCount: number;
  basementFloorCount: number;
  normalFloorCount: number;
  hasGroundShops: boolean;
  hasSetbackTopFloor: boolean;
  totalUnits: number;
  totalShops: number;
  footprintWidthCm: number;
  footprintDepthCm: number;
  upperFloorWidthCm: number;
  upperFloorDepthCm: number;
  aboveGroundHeightM: number;
  belowGroundDepthM: number;
  totalVerticalSpanM: number;
  grossBuildingAreaM2: number;
  typicalUnitNetAreaM2: number;
  groundShopAreaM2: number;
  basementAreaM2: number;
  openBalconyCount: number;
  frenchBalconyCount: number;
  acPocketCount: number;
  interiorDoorCountPerFloor: number;
  columnCountPerFloor: number;
  facadeWindowCount: number;
  facadeGlazingRatioPct: number;
  exposedFacades: Array<'front' | 'back' | 'left' | 'right'>;
  blindPartyWalls: Array<'left' | 'right'>;
  referencedMaterialIds: string[];
}

export interface CompiledApartmentBuilding {
  valid: boolean;
  projectName: string;
  config: Required<ApartmentBuildingInput>;
  palette: ApartmentFacadeMaterialPalette;
  levels: ApartmentStoryLevel[];
  core: ApartmentCoreSpec;
  /** Zero-Boolean slab rectangles around elevator & stairwell voids */
  typicalSlabPiecesCm: ApartmentRectCm[];
  groundSlabPiecesCm: ApartmentRectCm[];
  slabCutoutRectsCm: ApartmentRectCm[];
  columns: ApartmentColumnPoint[];
  typicalRooms: ApartmentRoomRect[];
  typicalInteriorWalls: ApartmentInteriorWallSpec[];
  groundRooms: ApartmentRoomRect[];
  balconies: ApartmentBalconyElement[];
  acPockets: ApartmentAcPocketElement[];
  typicalWindows: ApartmentFacadeWindowSpec[];
  groundOpenings: ApartmentFacadeWindowSpec[];
  basementOpenings: ApartmentFacadeWindowSpec[];
  parkingRamp: ApartmentParkingRampSpec;
  canopy: ApartmentCanopySpec;
  roof: ApartmentRoofSpec;
  cameras: ApartmentCameraSpec[];
  aiFurnishingManifest: ApartmentAiFurnishingManifest;
  spatialIntegrity: ApartmentSpatialIntegrity;
  autoHealed: string[];
  diagnostics: ApartmentDiagnostic[];
  metrics: ApartmentBuildingMetrics;
}

export interface ApartmentPresetDefinition {
  id: string;
  labelTr: string;
  subtitleTr: string;
  configBadgeTr: string;
  input: ApartmentBuildingInput;
}

export const APARTMENT_BUILD_JSON_START = '<<<MIMARKATALOG_APARTMENT_BUILD_JSON_START>>>';
export const APARTMENT_BUILD_JSON_END = '<<<MIMARKATALOG_APARTMENT_BUILD_JSON_END>>>';

export const APARTMENT_FACADE_PALETTES: Record<ApartmentFacadeStyleId, ApartmentFacadeMaterialPalette> = {
  modern_traverten_antrasit: {
    styleId: 'modern_traverten_antrasit',
    labelTr: 'Modern Traverten & Antrasit Kompozit',
    subtitleTr: 'Bağdat Caddesi / Nişantaşı lüks rezidans cephesi',
    primaryWallId: 'tr-pbr-wabisabi-villa-siva',
    claddingStoneOrPanelId: 'tr-proc-denizli-damarli-traverten',
    accentCompositeId: 'tr-proc-gunmetal-antrasit-metal',
    windowFrameId: 'tr-proc-mat-siyah-ral9005',
    canopySoffitId: 'tr-pbr-amerikan-ceviz-kaplama',
    lobbyMarbleId: 'tr-pbr-marmara-beyaz-mermer',
    apartmentFloorId: 'tr-pbr-baliksirti-mese-parke',
    interiorWallId: 'tr-pbr-kasmir-kirec-boya',
    balconyFloorId: 'tr-pbr-havuz-teras-tasi',
    roofSlabId: 'tr-pbr-brut-mimari-beton',
    copingId: 'tr-proc-gunmetal-antrasit-metal',
    basementConcreteId: 'tr-pbr-brut-mimari-beton',
    swatchHex: ['#D9CFC1', '#2B303A', '#7A5438'],
  },
  minimalist_beyaz_kompozit: {
    styleId: 'minimalist_beyaz_kompozit',
    labelTr: 'Minimalist Beyaz & Füme Kompozit',
    subtitleTr: 'Ataşehir / Mavişehir çağdaş apartman mimarisi',
    primaryWallId: 'tr-pbr-mat-beyaz-alci-siva',
    claddingStoneOrPanelId: 'tr-pbr-sicak-gri-mikrobeton',
    accentCompositeId: 'tr-proc-gunmetal-antrasit-metal',
    windowFrameId: 'tr-proc-mat-siyah-ral9005',
    canopySoffitId: 'tr-pbr-dogal-mese-kaplama',
    lobbyMarbleId: 'tr-pbr-marmara-beyaz-mermer',
    apartmentFloorId: 'tr-pbr-genis-plank-parke',
    interiorWallId: 'tr-pbr-mat-beyaz-alci-siva',
    balconyFloorId: 'tr-pbr-havuz-teras-tasi',
    roofSlabId: 'tr-pbr-brut-mimari-beton',
    copingId: 'tr-proc-mat-siyah-ral9005',
    basementConcreteId: 'tr-pbr-brut-mimari-beton',
    swatchHex: ['#F1F3F5', '#3B424D', '#B69574'],
  },
  tugla_beton_loft: {
    styleId: 'tugla_beton_loft',
    labelTr: 'Harman Tuğla & Brüt Beton Loft',
    subtitleTr: 'Moda / Cihangir / Karaköy butik apartman',
    primaryWallId: 'tr-pbr-brut-mimari-beton',
    claddingStoneOrPanelId: 'tr-pbr-loft-harman-tugla',
    accentCompositeId: 'tr-proc-mat-siyah-ral9005',
    windowFrameId: 'tr-proc-mat-siyah-ral9005',
    canopySoffitId: 'tr-pbr-fume-koyu-ceviz',
    lobbyMarbleId: 'tr-pbr-antrasit-granit',
    apartmentFloorId: 'tr-pbr-klasik-masif-parke',
    interiorWallId: 'tr-pbr-kasmir-kirec-boya',
    balconyFloorId: 'tr-pbr-antrasit-granit',
    roofSlabId: 'tr-pbr-brut-mimari-beton',
    copingId: 'tr-proc-mat-siyah-ral9005',
    basementConcreteId: 'tr-pbr-brut-mimari-beton',
    swatchHex: ['#9E5640', '#8E9299', '#1E2024'],
  },
  ege_kufeki_ahsap: {
    styleId: 'ege_kufeki_ahsap',
    labelTr: 'Urla Küfeki Taşı & Ceviz Lamel',
    subtitleTr: 'Ege / İzmir / Bodrum çağdaş butik apartman',
    primaryWallId: 'tr-pbr-kasmir-kirec-boya',
    claddingStoneOrPanelId: 'tr-pbr-urla-kufeki-tasi',
    accentCompositeId: 'tr-proc-saten-antik-bronz',
    windowFrameId: 'tr-proc-saten-antik-bronz',
    canopySoffitId: 'tr-pbr-amerikan-ceviz-kaplama',
    lobbyMarbleId: 'tr-pbr-denizli-honed-traverten',
    apartmentFloorId: 'tr-pbr-baliksirti-mese-parke',
    interiorWallId: 'tr-pbr-kasmir-kirec-boya',
    balconyFloorId: 'tr-pbr-havuz-teras-tasi',
    roofSlabId: 'tr-pbr-brut-mimari-beton',
    copingId: 'tr-pbr-denizli-honed-traverten',
    basementConcreteId: 'tr-pbr-brut-mimari-beton',
    swatchHex: ['#E0D4BE', '#7E644B', '#9D7F5D'],
  },
};

export const APARTMENT_VERTICAL_CONFIG_LABELS: Record<
  ApartmentVerticalConfig,
  { labelTr: string; shortTr: string; descTr: string }
> = {
  basement_shop_normal: {
    labelTr: 'Bodrum + Dükkan + Normal Katlar',
    shortTr: 'Bodrum + Dükkan + Normal',
    descTr: 'Kapalı otopark/depo bodrum, yüksek tavanlı vitrinli cadde dükkanları, ayrı apartman lobisi ve tekrarlı konut katları.',
  },
  basement_normal: {
    labelTr: 'Bodrum + Normal Katlar',
    shortTr: 'Bodrum + Normal',
    descTr: 'Kapalı otopark/sığınak bodrum, subasmanlı zemin giriş lobisi/daireler ve tekrarlı normal konut katları.',
  },
  normal_only: {
    labelTr: 'Yalnızca Normal Katlar',
    shortTr: 'Normal Katlar',
    descTr: 'Bodrumsuz, doğrudan subasman + zemin giriş lobisi ve üstünde tekrarlı normal daire katları.',
  },
};

export const APARTMENT_PARCEL_ORDER_LABELS: Record<
  ApartmentParcelOrder,
  { labelTr: string; descTr: string }
> = {
  detached: {
    labelTr: 'Ayrık Nizam (4 Cephe Açık)',
    descTr: 'Dört cephede de pencere, taş/kompozit kaplama ve yan bahçe/otopark erişimi.',
  },
  attached_both: {
    labelTr: 'Bitişik Nizam (İki Yan Sağır)',
    descTr: 'Kadıköy / Şişli / Moda şehir parseli — sol ve sağ komşu duvarlar sağır, tüm açıklık ve klimalar ön/arka cephede.',
  },
  attached_left: {
    labelTr: 'Sol Bitişik (Köşe Parsel)',
    descTr: 'Sol cephe komşuya bitişik sağır duvar, sağ cephe açık ve otopark rampasına uygun.',
  },
  attached_right: {
    labelTr: 'Sağ Bitişik (Köşe Parsel)',
    descTr: 'Sağ cephe komşuya bitişik sağır duvar, sol cephe açık ve ışık alıyor.',
  },
};

export const APARTMENT_LIGHTING_MOOD_LABELS: Record<
  ApartmentLightingMood,
  { labelTr: string; sunElevDeg: number; exposure: number }
> = {
  daylight_istanbul: { labelTr: 'Gündüz (İstanbul 34°)', sunElevDeg: 34, exposure: 0.0 },
  golden_hour: { labelTr: 'Altın Saat (14° Sıcak)', sunElevDeg: 14, exposure: -0.15 },
  twilight_blue_hour: { labelTr: 'Mavi Saat (İç Işık & LED)', sunElevDeg: 5.5, exposure: -0.45 },
  overcast_studio: { labelTr: 'Yumuşak Bulutlu (Mimari)', sunElevDeg: 42, exposure: 0.1 },
};
