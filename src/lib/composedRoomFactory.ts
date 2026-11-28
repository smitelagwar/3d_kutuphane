import type {
  ArchitecturalAsset,
  ComposedRoomSpec,
  MaterialFinish,
  TurkishMarketInfo,
} from './catalogTypes';
import { ARCHITECTURAL_PBR_PATTERNS } from './expandedInteriorAssets';

export interface RoomThemePalette {
  id: string;
  label: string;
  wallHex: string;
  floorHex: string;
  accentHex: string;
  summary: string;
}

export function makeRoomFinishes(palettes: RoomThemePalette[]): MaterialFinish[] {
  return palettes.map((p) => ({
    id: p.id,
    label: p.label,
    comboSummary: p.summary,
    materialKind: 'wood',
    primaryHex: p.wallHex,
    secondaryHex: p.floorHex,
    accentHex: p.accentHex,
    roughness: 0.62,
    metalness: 0.04,
    preserveOriginalTextures: false,
    paletteRecolorMode: 'multi-part-retail',
    comboRole: 'room_scene',
    partFinishes: {
      primary: { hex: p.wallHex, roughness: 0.78, metalness: 0.0, partLabel: 'Duvar & Ana Lake' },
      secondary: { hex: p.floorHex, roughness: 0.48, metalness: 0.02, partLabel: 'Parke & Ahşap' },
      accent: { hex: p.accentHex, roughness: 0.36, metalness: 0.12, partLabel: 'Dolap / Taş & Metal' },
    },
  }));
}

export interface CuratedRoomInput {
  id: string;
  slug: string;
  name: string;
  turkishMarket: TurkishMarketInfo;
  polyEstimate: number;
  searchKeywords: string[];
  roomTags: string[];
  aiSummary: string;
  surfaceType: string;
  lightingTip: string;
  aiRenderPrompt: string;
  finishes: RoomThemePalette[];
  composedRoom: ComposedRoomSpec;
}

export function buildComposedRoomAsset(input: CuratedRoomInput): ArchitecturalAsset {
  const { shell, placements, designStyle, pinterestInspiration } = input.composedRoom;
  const finishList = makeRoomFinishes(input.finishes);
  const renderPath = `/assets/room-renders/${input.id}.jpg`;

  return {
    id: input.id,
    slug: input.slug,
    name: input.name,
    brandStyle: `${input.turkishMarket.brand} · ${input.turkishMarket.series}`,
    turkishMarket: input.turkishMarket,
    category: 'Oda Tasarımları',
    archetype: 'composed_room',
    placement: 'floor',
    dimensionsCm: {
      width: shell.widthCm,
      depth: shell.depthCm,
      height: shell.heightCm,
    },
    polyEstimate: input.polyEstimate,
    renderEngines: ['Cycles', 'Corona', 'V-Ray', 'EEVEE'],
    uvUnwrapped: true,
    thumbnailUrl: renderPath,
    roomRenderUrl: renderPath,
    searchKeywords: [
      'hazır oda',
      'komple oda',
      'oda tasarımı',
      'pinterest iç mimari',
      designStyle.toLowerCase(),
      ...input.searchKeywords,
    ],
    roomTags: input.roomTags,
    aiSummary: input.aiSummary,
    finishes: finishList,
    defaultFinishId: finishList[0].id,
    patterns: ARCHITECTURAL_PBR_PATTERNS,
    defaultPatternId: 'original_pbr',
    modelingSpec: {
      geometryBreakdown: [
        `${shell.widthCm}×${shell.depthCm}×${shell.heightCm} cm mimari kesit oda kabuğu, süpürgelik, duvar çıtası ve gün ışığı penceresi`,
        `${placements.length} adet gerçek katalog 3D modeli (mobilya, ankastre, vitrifiye, aydınlatma ve bitki) metrik koordinatlarla yerleştirilmiş`,
        `İlham: ${pinterestInspiration}`,
      ],
      textureAndMaps: {
        surfaceType: input.surfaceType,
        uvTileCm: '60×60 / 120×60 cm mimari ölçek',
        bumpDepthMm: '0.6–2.0 mm',
        roughnessRange: '0.18–0.88',
        shaderRecipe:
          'Principled BSDF PBR katmanlama: mat kireç sıva duvar + saten ahşap parke + damarlı mermer/traverten + sıcak 3000K gizli şerit LED.',
      },
      microDetails: [
        'Her mobilya 0.00 cm bitmiş döşeme kotuna sıfır temasla oturtulmuş, yürüyüş koridorları korunmuştur',
        'Blender .PY ve .GLB dışa aktarımda tüm hazır modeller alt grup hiyerarşisiyle ayrılabilir',
      ],
      blenderModifiers: ['Bevel (2 mm kenar pahı)', 'Weighted Normal', 'Cycles Denoise (OpenImageDenoise)'],
      lightingAndCameraTip: input.lightingTip,
      aiRenderPrompt: input.aiRenderPrompt,
      aiBlenderMasterPrompt: `${input.name} (${shell.widthCm}×${shell.depthCm}×${shell.heightCm} cm): ${placements.length} hazır katalog 3D modeli ile ${designStyle} mimari kompozisyon.`,
    },
    modelSource: {
      provider: 'procedural',
      license: 'MimarKatalog Kompoze Sahne (CC0 / PBR)',
    },
    composedRoom: input.composedRoom,
    sourceOrigin: 'room-scene',
  };
}
