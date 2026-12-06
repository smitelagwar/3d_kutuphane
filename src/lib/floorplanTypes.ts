import type { PbrResolution } from './pbrMaterialLibrary.ts';
import type { Triangle2DCm, Vec2Cm } from './floorplanGeometry.ts';

export type { Triangle2DCm, Vec2Cm };

export type WallKind = 'exterior' | 'interior' | 'wet';
export type OpeningKind = 'door' | 'window' | 'sliding_door' | 'archway' | 'niche';
export type HingeSide = 'left' | 'right';
export type SwingSide = 'positive' | 'negative';
export type BaseboardStyle = 'classic' | 'shadow_gap';
export type StairKind = 'straight' | 'l_shaped' | 'u_shaped';
export type RailingStyle = 'glass' | 'metal' | 'parapet';
export type CardinalEdge = 'south' | 'north' | 'west' | 'east';

export interface FloorplanRoomRectCm {
  x: number;
  y: number;
  width: number;
  depth: number;
}

export interface FloorplanOpeningInput {
  id: string;
  kind: OpeningKind;
  offsetCm: number;
  widthCm: number;
  heightCm: number;
  sillCm?: number;
  hingeSide?: HingeSide;
  swingSide?: SwingSide;
  openAngleDeg?: number;
  panes?: number;
  curtainPelmet?: boolean;
  portalLight?: boolean;
  /** For kind='niche': recess depth into the wall in cm (default 12 cm, preserves solid backplate) */
  recessDepthCm?: number;
  /** For kind='niche': face side ('positive' | 'negative' | 'auto') */
  nicheSide?: 'positive' | 'negative' | 'auto';
  /** For kind='niche': embed warm 3000K top LED strip inside the recess */
  ledEnabled?: boolean;
  /** Optional custom material ID for niche backing or door leaf */
  materialId?: string;
  label?: string;
}

export interface FloorplanWallInput {
  id: string;
  startCm: Vec2Cm;
  endCm: Vec2Cm;
  kind: WallKind;
  thicknessCm?: number;
  heightCm?: number;
  innerMaterialId?: string;
  outerMaterialId?: string;
  openings?: FloorplanOpeningInput[];
}

export interface FloorplanRoomInput {
  id: string;
  name: string;
  polygonCm?: Vec2Cm[];
  rectCm?: FloorplanRoomRectCm;
  floorMaterialId?: string;
  wallMaterialId?: string;
  ceilingMaterialId?: string;
  baseboardEnabled?: boolean;
  droppedCeilingEnabled?: boolean;
  curtainPelmetEnabled?: boolean;
  spotLightsEnabled?: boolean;
  curtainPelmetWallIds?: string[];
}

export interface FloorplanColumnInput {
  id: string;
  xCm: number;
  yCm: number;
  widthCm: number;
  depthCm?: number;
  shape?: 'rect' | 'round';
  heightCm?: number;
  rotationDeg?: number;
  materialId?: string;
  label?: string;
}

export interface FloorplanBalconyInput {
  id: string;
  name?: string;
  rectCm?: FloorplanRoomRectCm;
  polygonCm?: Vec2Cm[];
  /** Exposed edges that receive glass/metal railing (default: all edges not touching a wall) */
  railingEdges?: CardinalEdge[];
  railingStyle?: RailingStyle;
  railingHeightCm?: number;
  stepDownCm?: number;
  floorMaterialId?: string;
}

export interface FloorplanStairInput {
  id: string;
  name?: string;
  kind?: StairKind;
  /** Bottom-left anchor in cm */
  xCm: number;
  yCm: number;
  /** Flight clear width in cm (default 105 cm) */
  widthCm: number;
  /** Total horizontal run length in cm (default 320 cm) */
  runLengthCm: number;
  /** Total floor-to-floor rise in cm (default ceilingHeightCm + slabThicknessCm) */
  totalRiseCm?: number;
  /** Rotation in degrees around (xCm, yCm) — 0 = +X, 90 = +Y, 180 = -X, 270 = -Y */
  directionDeg?: number;
  /** For L/U stairs, turn direction */
  turnDirection?: 'left' | 'right';
  treadMaterialId?: string;
  railingStyle?: 'glass' | 'metal' | 'none';
  /** Automatically cut a matching stairwell void in the ceiling & upper story slab */
  autoCutUpperSlab?: boolean;
}

export interface FloorplanSlabVoidInput {
  id: string;
  label?: string;
  rectCm?: FloorplanRoomRectCm;
  polygonCm?: Vec2Cm[];
  /** Cut ceiling of this story (default true) */
  cutCeiling?: boolean;
  /** Cut finished & structural floor of this story (e.g. stairwell landing from below) */
  cutFloor?: boolean;
}

export interface FloorplanRoofConfig {
  enabled: boolean;
  parapetHeightCm: number;
  parapetThicknessCm: number;
  copingOverhangCm: number;
  roofMaterialId?: string;
  copingMaterialId?: string;
}

export interface FloorplanStoryInput {
  storyIndex: number;
  name: string;
  /** Auto-computed cumulatively if omitted */
  floorElevationCm?: number;
  slabThicknessCm?: number;
  ceilingHeightCm: number;
  rooms: FloorplanRoomInput[];
  walls?: FloorplanWallInput[];
  columns?: FloorplanColumnInput[];
  balconies?: FloorplanBalconyInput[];
  stairs?: FloorplanStairInput[];
  slabVoids?: FloorplanSlabVoidInput[];
}

export interface FloorplanBaseboardConfig {
  enabled: boolean;
  style: BaseboardStyle;
  heightCm: number;
  thicknessCm: number;
  materialId?: string;
}

export interface FloorplanDroppedCeilingConfig {
  enabled: boolean;
  dropCm: number;
  bandWidthCm: number;
  coveLipCm: number;
  ledEnabled: boolean;
  ledKelvin: number;
  ledStrength: number;
  spotLightsEnabled: boolean;
  spotSpacingCm: number;
  spotPowerW: number;
}

export interface FloorplanCurtainPelmetConfig {
  enabled: boolean;
  depthCm: number;
  heightCm: number;
  addRails: boolean;
  addCurtainLed: boolean;
}

export interface FloorplanDoorTrimConfig {
  frameWidthCm: number;
  casingWidthCm: number;
  casingDepthCm: number;
  leafThicknessCm: number;
  handleHeightCm: number;
  addThreshold: boolean;
}

export interface FloorplanWindowTrimConfig {
  frameWidthCm: number;
  sillThicknessCm: number;
  interiorSillProtrusionCm: number;
  exteriorSillProtrusionCm: number;
  sillOverhangCm: number;
  addPortalLight: boolean;
  addInteriorCasing: boolean;
}

export interface FloorplanMaterialMap {
  exteriorWallId: string;
  interiorWallId: string;
  floorId: string;
  ceilingId: string;
  baseboardId: string;
  doorFrameId: string;
  doorLeafId: string;
  windowFrameId: string;
  sillId: string;
  balconyFloorId: string;
  stairTreadId: string;
  columnId: string;
  thresholdId: string;
}

export interface FloorplanDefaultsInput {
  exteriorWallThicknessCm?: number;
  interiorWallThicknessCm?: number;
  wetWallThicknessCm?: number;
  baseboard?: Partial<FloorplanBaseboardConfig>;
  droppedCeiling?: Partial<FloorplanDroppedCeilingConfig>;
  curtainPelmet?: Partial<FloorplanCurtainPelmetConfig>;
  doorTrim?: Partial<FloorplanDoorTrimConfig>;
  windowTrim?: Partial<FloorplanWindowTrimConfig>;
  roof?: Partial<FloorplanRoofConfig>;
  materials?: Partial<FloorplanMaterialMap>;
  microBevelMm?: number;
  addStarterCamera?: boolean;
  generateRoomCameras?: boolean;
  generateExteriorCamera?: boolean;
  configureSunSky?: boolean;
  pbrResolution?: PbrResolution;
}

export interface FloorplanSchemaInput {
  schemaVersion?: string;
  projectName: string;
  units?: 'cm';
  /** Single-story fields (100% backwards-compatible) */
  storyIndex?: number;
  floorElevationCm?: number;
  slabThicknessCm?: number;
  ceilingHeightCm?: number;
  rooms?: FloorplanRoomInput[];
  walls?: FloorplanWallInput[];
  columns?: FloorplanColumnInput[];
  balconies?: FloorplanBalconyInput[];
  stairs?: FloorplanStairInput[];
  slabVoids?: FloorplanSlabVoidInput[];
  /** Multi-story building array (overrides single-story fields when non-empty) */
  stories?: FloorplanStoryInput[];
  defaults?: FloorplanDefaultsInput;
}

export interface ResolvedFloorplanDefaults {
  exteriorWallThicknessCm: number;
  interiorWallThicknessCm: number;
  wetWallThicknessCm: number;
  baseboard: FloorplanBaseboardConfig;
  droppedCeiling: FloorplanDroppedCeilingConfig;
  curtainPelmet: FloorplanCurtainPelmetConfig;
  doorTrim: FloorplanDoorTrimConfig;
  windowTrim: FloorplanWindowTrimConfig;
  roof: FloorplanRoofConfig;
  materials: FloorplanMaterialMap;
  microBevelMm: number;
  addStarterCamera: boolean;
  generateRoomCameras: boolean;
  generateExteriorCamera: boolean;
  configureSunSky: boolean;
  pbrResolution: PbrResolution;
}

export interface FloorplanDiagnostic {
  severity: 'error' | 'warning';
  code: string;
  targetId?: string;
  storyIndex?: number;
  messageTr: string;
}

export interface CompiledWallBox {
  role: 'pier' | 'spandrel' | 'lintel' | 'niche_back';
  u0Cm: number;
  u1Cm: number;
  v0Cm: number;
  v1Cm: number;
  z0Cm: number;
  z1Cm: number;
  posSideMaterialId: string;
  negSideMaterialId: string;
}

export interface CompiledOpening extends FloorplanOpeningInput {
  sillCm: number;
  hingeSide: HingeSide;
  swingSide: SwingSide;
  openAngleDeg: number;
  panes: number;
  curtainPelmet: boolean;
  portalLight: boolean;
  recessDepthCm: number;
  nicheInwardSign: 1 | -1;
  ledEnabled: boolean;
  worldStartCm: Vec2Cm;
  worldEndCm: Vec2Cm;
  worldCenterCm: Vec2Cm;
  hingeWorldCm: Vec2Cm;
  swingNormal: Vec2Cm;
}

export interface CompiledWall {
  id: string;
  storyIndex: number;
  kind: WallKind;
  originalStartCm: Vec2Cm;
  originalEndCm: Vec2Cm;
  trimmedStartCm: Vec2Cm;
  trimmedEndCm: Vec2Cm;
  startExtensionCm: number;
  endExtensionCm: number;
  originalLengthCm: number;
  trimmedLengthCm: number;
  tangent: Vec2Cm;
  normal: Vec2Cm;
  thicknessCm: number;
  heightCm: number;
  inwardSign: 1 | -1;
  innerMaterialId: string;
  outerMaterialId: string;
  posSideMaterialId: string;
  negSideMaterialId: string;
  openings: CompiledOpening[];
  solidBoxes: CompiledWallBox[];
}

export interface CompiledBaseboardRun {
  roomId: string;
  edgeIndex: number;
  startCm: Vec2Cm;
  endCm: Vec2Cm;
  inwardNormal: Vec2Cm;
  lengthCm: number;
  heightCm: number;
  thicknessCm: number;
  style: BaseboardStyle;
  materialId: string;
}

export interface CompiledCurtainPelmetRun {
  roomId: string;
  edgeIndex: number;
  startCm: Vec2Cm;
  endCm: Vec2Cm;
  inwardNormal: Vec2Cm;
  lengthCm: number;
  depthCm: number;
  heightCm: number;
  addRails: boolean;
  addCurtainLed: boolean;
}

export interface CompiledDroppedCeiling {
  roomId: string;
  outerPolyCm: Vec2Cm[];
  innerPolyCm: Vec2Cm[];
  dropCm: number;
  coveLipCm: number;
  ledEnabled: boolean;
  ledKelvin: number;
  ledStrength: number;
  ledPerimeterCm: number;
  spotPositionsCm: Vec2Cm[];
  spotPowerW: number;
}

export interface CompiledRoom {
  id: string;
  storyIndex: number;
  name: string;
  polygonCm: Vec2Cm[];
  floorTrianglesCm: Triangle2DCm[];
  ceilingTrianglesCm: Triangle2DCm[];
  areaM2: number;
  centroidCm: Vec2Cm;
  boundsCm: { minX: number; minY: number; maxX: number; maxY: number };
  floorMaterialId: string;
  wallMaterialId: string;
  ceilingMaterialId: string;
  baseboardRuns: CompiledBaseboardRun[];
  curtainPelmets: CompiledCurtainPelmetRun[];
  droppedCeiling: CompiledDroppedCeiling | null;
}

export interface CompiledColumn {
  id: string;
  storyIndex: number;
  xCm: number;
  yCm: number;
  widthCm: number;
  depthCm: number;
  shape: 'rect' | 'round';
  heightCm: number;
  rotationDeg: number;
  materialId: string;
  label?: string;
}

export interface CompiledBalconyRailingEdge {
  startCm: Vec2Cm;
  endCm: Vec2Cm;
  outwardNormal: Vec2Cm;
  lengthCm: number;
}

export interface CompiledBalcony {
  id: string;
  storyIndex: number;
  name: string;
  polygonCm: Vec2Cm[];
  trianglesCm: Triangle2DCm[];
  areaM2: number;
  stepDownCm: number;
  railingStyle: RailingStyle;
  railingHeightCm: number;
  railingEdges: CompiledBalconyRailingEdge[];
  floorMaterialId: string;
}

export interface CompiledStairStep {
  index: number;
  centerCm: Vec2Cm;
  tangent: Vec2Cm;
  normal: Vec2Cm;
  widthCm: number;
  treadDepthCm: number;
  zTopCm: number;
  riserHeightCm: number;
  isLanding: boolean;
}

export interface CompiledStair {
  id: string;
  storyIndex: number;
  name: string;
  kind: StairKind;
  xCm: number;
  yCm: number;
  widthCm: number;
  runLengthCm: number;
  totalRiseCm: number;
  directionDeg: number;
  turnDirection: 'left' | 'right';
  stepCount: number;
  riserHeightCm: number;
  treadDepthCm: number;
  steps: CompiledStairStep[];
  footprintPolyCm: Vec2Cm[];
  treadMaterialId: string;
  railingStyle: 'glass' | 'metal' | 'none';
  autoCutUpperSlab: boolean;
}

export interface CompiledSlabVoid {
  id: string;
  storyIndex: number;
  label: string;
  polygonCm: Vec2Cm[];
  cutCeiling: boolean;
  cutFloor: boolean;
  autoGeneratedFromStairId?: string;
}

export interface CompiledCameraSpec {
  id: string;
  label: string;
  storyIndex: number;
  kind: 'interior' | 'exterior';
  locationCm: [number, number, number];
  targetCm: [number, number, number];
  lensMm: number;
}

export interface CompiledStory {
  storyIndex: number;
  name: string;
  floorElevationCm: number;
  slabThicknessCm: number;
  ceilingHeightCm: number;
  walls: CompiledWall[];
  rooms: CompiledRoom[];
  columns: CompiledColumn[];
  balconies: CompiledBalcony[];
  stairs: CompiledStair[];
  slabVoids: CompiledSlabVoid[];
  structuralSlabPolyCm: Vec2Cm[];
  structuralSlabTrianglesCm: Triangle2DCm[];
  cameras: CompiledCameraSpec[];
  autoSynthesizedWalls: boolean;
}

export interface CompiledFloorplanMetrics {
  storyCount: number;
  roomCount: number;
  totalFloorAreaM2: number;
  balconyAreaM2: number;
  wallCount: number;
  exteriorWallCount: number;
  interiorWallCount: number;
  solidSegmentCount: number;
  totalWallAreaM2: number;
  doorCount: number;
  slidingDoorCount: number;
  windowCount: number;
  archwayCount: number;
  nicheCount: number;
  columnCount: number;
  balconyCount: number;
  stairCount: number;
  slabVoidCount: number;
  spotLightCount: number;
  cameraCount: number;
  baseboardTotalLengthM: number;
  curtainPelmetTotalLengthM: number;
  coveLedTotalLengthM: number;
  boundsCm: { minX: number; minY: number; maxX: number; maxY: number; width: number; depth: number };
  totalBuildingHeightCm: number;
  referencedMaterialIds: string[];
}

export interface CompiledFloorplan {
  valid: boolean;
  projectName: string;
  /** Primary/first story compatibility fields */
  storyIndex: number;
  floorElevationCm: number;
  slabThicknessCm: number;
  ceilingHeightCm: number;
  defaults: ResolvedFloorplanDefaults;
  /** Flattened arrays across all stories for instant backwards-compatibility */
  walls: CompiledWall[];
  rooms: CompiledRoom[];
  columns: CompiledColumn[];
  balconies: CompiledBalcony[];
  stairs: CompiledStair[];
  slabVoids: CompiledSlabVoid[];
  cameras: CompiledCameraSpec[];
  /** Full per-story structured compilation (1 story for single-floor, N for multi-story) */
  stories: CompiledStory[];
  diagnostics: FloorplanDiagnostic[];
  metrics: CompiledFloorplanMetrics;
  starterCamera: {
    locationCm: [number, number, number];
    targetCm: [number, number, number];
  };
}

export interface FloorplanPresetDefinition {
  id: string;
  label: string;
  subtitle: string;
  areaBadge: string;
  storyBadge?: string;
  plan: FloorplanSchemaInput;
}

export interface FloorplanHealResult {
  healedPlan: FloorplanSchemaInput;
  fixesApplied: string[];
  hadChanges: boolean;
}

export const SHELL_BUILD_JSON_START = '<<<MIMARKATALOG_SHELL_BUILD_JSON_START>>>';
export const SHELL_BUILD_JSON_END = '<<<MIMARKATALOG_SHELL_BUILD_JSON_END>>>';

export const DEFAULT_FLOORPLAN_DEFAULTS: ResolvedFloorplanDefaults = {
  exteriorWallThicknessCm: 20,
  interiorWallThicknessCm: 10,
  wetWallThicknessCm: 15,
  baseboard: {
    enabled: true,
    style: 'classic',
    heightCm: 10,
    thicknessCm: 1.6,
    materialId: 'tr-proc-boiserie-satin-lacquer',
  },
  droppedCeiling: {
    enabled: true,
    dropCm: 15,
    bandWidthCm: 45,
    coveLipCm: 4,
    ledEnabled: true,
    ledKelvin: 3000,
    ledStrength: 14,
    spotLightsEnabled: true,
    spotSpacingCm: 145,
    spotPowerW: 9,
  },
  curtainPelmet: {
    enabled: true,
    depthCm: 18,
    heightCm: 15,
    addRails: true,
    addCurtainLed: true,
  },
  doorTrim: {
    frameWidthCm: 5,
    casingWidthCm: 7,
    casingDepthCm: 1.8,
    leafThicknessCm: 4.2,
    handleHeightCm: 105,
    addThreshold: true,
  },
  windowTrim: {
    frameWidthCm: 5.5,
    sillThicknessCm: 3,
    interiorSillProtrusionCm: 4,
    exteriorSillProtrusionCm: 4,
    sillOverhangCm: 3,
    addPortalLight: true,
    addInteriorCasing: false,
  },
  roof: {
    enabled: true,
    parapetHeightCm: 65,
    parapetThicknessCm: 20,
    copingOverhangCm: 3,
    roofMaterialId: 'tr-pbr-brut-mimari-beton',
    copingMaterialId: 'tr-pbr-marmara-beyaz-mermer',
  },
  materials: {
    exteriorWallId: 'tr-pbr-wabisabi-villa-siva',
    interiorWallId: 'tr-pbr-kasmir-kirec-boya',
    floorId: 'tr-pbr-baliksirti-mese-parke',
    ceilingId: 'tr-pbr-mat-beyaz-alci-siva',
    baseboardId: 'tr-proc-boiserie-satin-lacquer',
    doorFrameId: 'tr-proc-boiserie-satin-lacquer',
    doorLeafId: 'tr-pbr-amerikan-ceviz-kaplama',
    windowFrameId: 'tr-proc-mat-siyah-ral9005',
    sillId: 'tr-pbr-marmara-beyaz-mermer',
    balconyFloorId: 'tr-pbr-havuz-teras-tasi',
    stairTreadId: 'tr-pbr-dogal-mese-kaplama',
    columnId: 'tr-pbr-brut-mimari-beton',
    thresholdId: 'tr-pbr-marmara-beyaz-mermer',
  },
  microBevelMm: 1.8,
  addStarterCamera: true,
  generateRoomCameras: true,
  generateExteriorCamera: true,
  configureSunSky: true,
  pbrResolution: '2k',
};
