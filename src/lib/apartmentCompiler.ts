import {
  APARTMENT_FACADE_PALETTES,
  type ApartmentAcPocketElement,
  type ApartmentAiFurnishingManifest,
  type ApartmentBalconyElement,
  type ApartmentBuildingInput,
  type ApartmentCameraSpec,
  type ApartmentCanopySpec,
  type ApartmentColumnPoint,
  type ApartmentCoreSpec,
  type ApartmentDiagnostic,
  type ApartmentFacadeStyleId,
  type ApartmentFacadeWindowSpec,
  type ApartmentGroundMode,
  type ApartmentInteriorDoorSpec,
  type ApartmentInteriorWallSpec,
  type ApartmentLightingMood,
  type ApartmentParcelOrder,
  type ApartmentParkingRampSpec,
  type ApartmentRectCm,
  type ApartmentRoofSpec,
  type ApartmentRoomRect,
  type ApartmentRoomWorldAnchorM,
  type ApartmentSpatialIntegrity,
  type ApartmentStoryLevel,
  type ApartmentUnitType,
  type ApartmentUnitsPerFloor,
  type ApartmentVerticalConfig,
  type CompiledApartmentBuilding,
} from './apartmentTypes.ts';
import { clampNum, round2 } from './floorplanGeometry.ts';

function sanitizeProjectName(raw: string): string {
  const cleaned = (raw || 'Turk_Apartmani')
    .trim()
    .replace(/[^a-zA-Z0-9_\-ğüşöçıİĞÜŞÖÇ ]+/g, '')
    .replace(/\s+/g, '_');
  return cleaned.length > 0 ? cleaned.slice(0, 64) : 'Turk_Apartmani';
}

function coerceNumber(val: unknown, fallback: number): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val.trim().replace(',', '.'));
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function normalizeVerticalConfig(raw: unknown, autoHealed: string[]): ApartmentVerticalConfig {
  if (raw === 'normal_only' || raw === 'basement_normal' || raw === 'basement_shop_normal') {
    return raw;
  }
  const s = String(raw || '').toLowerCase().trim();
  if (s.includes('dukkan') || s.includes('dükkan') || s.includes('shop') || s.includes('ticari')) {
    autoHealed.push(`buildingConfiguration "${String(raw)}" → "basement_shop_normal" olarak normalize edildi.`);
    return 'basement_shop_normal';
  }
  if (s.includes('bodrum') || s.includes('basement')) {
    autoHealed.push(`buildingConfiguration "${String(raw)}" → "basement_normal" olarak normalize edildi.`);
    return 'basement_normal';
  }
  if (s.includes('normal') || s.includes('sadece') || s.includes('bodrumsuz')) {
    autoHealed.push(`buildingConfiguration "${String(raw)}" → "normal_only" olarak normalize edildi.`);
    return 'normal_only';
  }
  if (raw !== undefined) {
    autoHealed.push(`Bilinmeyen buildingConfiguration "${String(raw)}" varsayılan "basement_shop_normal" yapıldı.`);
  }
  return 'basement_shop_normal';
}

function normalizeParcelOrder(raw: unknown, autoHealed: string[]): ApartmentParcelOrder {
  if (
    raw === 'detached' ||
    raw === 'attached_both' ||
    raw === 'attached_left' ||
    raw === 'attached_right'
  ) {
    return raw;
  }
  const s = String(raw || '').toLowerCase().trim();
  if (!s) return 'detached';
  if (s.includes('bitisik') || s.includes('bitişik') || s.includes('attached')) {
    if (s.includes('sol') || s.includes('left')) {
      autoHealed.push(`parcelOrder "${String(raw)}" → "attached_left" olarak normalize edildi.`);
      return 'attached_left';
    }
    if (s.includes('sag') || s.includes('sağ') || s.includes('right')) {
      autoHealed.push(`parcelOrder "${String(raw)}" → "attached_right" olarak normalize edildi.`);
      return 'attached_right';
    }
    autoHealed.push(`parcelOrder "${String(raw)}" → "attached_both" (Bitişik Nizam) olarak normalize edildi.`);
    return 'attached_both';
  }
  if (s.includes('ayrik') || s.includes('ayrık')) {
    autoHealed.push(`parcelOrder "${String(raw)}" → "detached" olarak normalize edildi.`);
    return 'detached';
  }
  return 'detached';
}

function normalizeFacadeStyle(raw: unknown, autoHealed: string[]): ApartmentFacadeStyleId {
  if (typeof raw === 'string' && raw in APARTMENT_FACADE_PALETTES) {
    return raw as ApartmentFacadeStyleId;
  }
  const s = String(raw || '').toLowerCase();
  if (s.includes('tugla') || s.includes('tuğla') || s.includes('loft')) {
    autoHealed.push(`facadeStyle "${String(raw)}" → "tugla_beton_loft" olarak eşleştirildi.`);
    return 'tugla_beton_loft';
  }
  if (s.includes('beyaz') || s.includes('minimal') || s.includes('kompozit')) {
    autoHealed.push(`facadeStyle "${String(raw)}" → "minimalist_beyaz_kompozit" olarak eşleştirildi.`);
    return 'minimalist_beyaz_kompozit';
  }
  if (s.includes('kufeki') || s.includes('küfeki') || s.includes('ege') || s.includes('urla')) {
    autoHealed.push(`facadeStyle "${String(raw)}" → "ege_kufeki_ahsap" olarak eşleştirildi.`);
    return 'ege_kufeki_ahsap';
  }
  if (raw !== undefined && raw !== '') {
    autoHealed.push(`facadeStyle "${String(raw)}" → "modern_traverten_antrasit" olarak eşleştirildi.`);
  }
  return 'modern_traverten_antrasit';
}

function normalizeLightingMood(
  rawMood: unknown,
  twilightFlag: unknown,
  autoHealed: string[],
): ApartmentLightingMood {
  if (
    rawMood === 'daylight_istanbul' ||
    rawMood === 'golden_hour' ||
    rawMood === 'twilight_blue_hour' ||
    rawMood === 'overcast_studio'
  ) {
    return rawMood;
  }
  const s = String(rawMood || '').toLowerCase();
  if (s.includes('gold') || s.includes('altin') || s.includes('altın') || s.includes('sunset')) {
    autoHealed.push(`lightingMood "${String(rawMood)}" → "golden_hour" olarak eşleştirildi.`);
    return 'golden_hour';
  }
  if (s.includes('twilight') || s.includes('blue') || s.includes('mavi') || s.includes('gece') || s.includes('aksam')) {
    autoHealed.push(`lightingMood "${String(rawMood)}" → "twilight_blue_hour" olarak eşleştirildi.`);
    return 'twilight_blue_hour';
  }
  if (s.includes('overcast') || s.includes('bulut') || s.includes('studio')) {
    autoHealed.push(`lightingMood "${String(rawMood)}" → "overcast_studio" olarak eşleştirildi.`);
    return 'overcast_studio';
  }
  if (Boolean(twilightFlag)) return 'twilight_blue_hour';
  return 'daylight_istanbul';
}

export function resolveApartmentConfigWithHealing(input: ApartmentBuildingInput): {
  config: Required<ApartmentBuildingInput>;
  autoHealed: string[];
} {
  const autoHealed: string[] = [];
  const raw: Record<string, unknown> =
    input && typeof input === 'object' ? (input as unknown as Record<string, unknown>) : {};

  const verticalConfig = normalizeVerticalConfig(raw.buildingConfiguration, autoHealed);
  const parcelOrder = normalizeParcelOrder(raw.parcelOrder, autoHealed);

  const basementFloors =
    verticalConfig === 'normal_only'
      ? 0
      : Math.round(clampNum(coerceNumber(raw.basementFloors, 1), 1, 2));

  const groundFloorMode: ApartmentGroundMode =
    verticalConfig === 'basement_shop_normal'
      ? 'commercial_shops'
      : raw.groundFloorMode === 'lobby_only'
      ? 'lobby_only'
      : 'lobby_apartments';

  const defaultGroundHeight = groundFloorMode === 'commercial_shops' ? 430 : 320;
  const defaultSubasman = groundFloorMode === 'commercial_shops' ? 0 : 80;

  let unitType: ApartmentUnitType = '3+1';
  const rawUnitStr = String(raw.unitType ?? '3+1').replace(/\s+/g, '');
  if (rawUnitStr === '2+1' || rawUnitStr === '3+1' || rawUnitStr === '4+1') {
    unitType = rawUnitStr;
  } else {
    autoHealed.push(`unitType "${String(raw.unitType)}" → "3+1" olarak normalize edildi.`);
  }

  const rawUpf = Math.round(coerceNumber(raw.unitsPerFloor, 2));
  let unitsPerFloor: ApartmentUnitsPerFloor = 2;
  if (rawUpf === 1 || rawUpf === 2 || rawUpf === 4) {
    unitsPerFloor = rawUpf;
  } else if (rawUpf === 3) {
    unitsPerFloor = 2;
    autoHealed.push('Kat başına 3 daire yerine simetrik 2 daire planı seçildi (desteklenen: 1, 2, 4).');
  } else if (rawUpf > 4) {
    unitsPerFloor = 4;
    autoHealed.push(`unitsPerFloor=${rawUpf} maksimum 4 daire/kat olarak sınırlandı.`);
  } else {
    unitsPerFloor = 1;
  }

  const facadeStyle = normalizeFacadeStyle(raw.facadeStyle, autoHealed);
  const lightingMood = normalizeLightingMood(raw.lightingMood, raw.twilightInteriorGlow, autoHealed);
  const twilightInteriorGlow =
    raw.twilightInteriorGlow !== undefined
      ? Boolean(raw.twilightInteriorGlow) || lightingMood === 'twilight_blue_hour'
      : lightingMood === 'twilight_blue_hour';

  const normalFloors = Math.round(clampNum(coerceNumber(raw.normalFloors, 5), 1, 14));
  const rawCant = coerceNumber(raw.cantileverDepthCm, 120);
  const cantileverDepthCm = Math.round(clampNum(rawCant, 0, 150));
  if (rawCant > 150) {
    autoHealed.push(
      `Kapalı çıkma ${rawCant} cm → Planlı Alanlar İmar Yönetmeliği üst sınırı olan 150 cm'ye çekildi.`,
    );
  }

  const customW = raw.customFootprintWidthCm
    ? Math.round(clampNum(coerceNumber(raw.customFootprintWidthCm, 0), 960, 3200))
    : 0;
  const customD = raw.customFootprintDepthCm
    ? Math.round(clampNum(coerceNumber(raw.customFootprintDepthCm, 0), 960, 2600))
    : 0;

  const hasSetbackTopFloor = Boolean(raw.hasSetbackTopFloor ?? false) && normalFloors >= 2;
  if (Boolean(raw.hasSetbackTopFloor) && normalFloors < 2) {
    autoHealed.push('Çekme kat (teras katı) için en az 2 normal kat gereklidir; devre dışı bırakıldı.');
  }

  const showcaseFloorIndex = Math.round(
    clampNum(coerceNumber(raw.showcaseFloorIndex, 1), 1, normalFloors),
  );

  const config: Required<ApartmentBuildingInput> = {
    schemaVersion: String(raw.schemaVersion || '2.0'),
    projectName: sanitizeProjectName(String(raw.projectName || 'Turk_Apartmani')),
    buildingConfiguration: verticalConfig,
    parcelOrder,
    customFootprintWidthCm: customW,
    customFootprintDepthCm: customD,
    basementFloors,
    basementFloorHeightCm: Math.round(
      clampNum(coerceNumber(raw.basementFloorHeightCm, 305), 260, 420),
    ),
    includeParkingRamp:
      verticalConfig === 'normal_only' ? false : Boolean(raw.includeParkingRamp ?? true),
    groundFloorMode,
    groundFloorHeightCm: Math.round(
      clampNum(coerceNumber(raw.groundFloorHeightCm, defaultGroundHeight), 280, 560),
    ),
    subasmanHeightCm:
      groundFloorMode === 'commercial_shops'
        ? 0
        : Math.round(clampNum(coerceNumber(raw.subasmanHeightCm, defaultSubasman), 0, 140)),
    shopCount:
      groundFloorMode === 'commercial_shops'
        ? Math.round(clampNum(coerceNumber(raw.shopCount, 2), 1, 4))
        : 0,
    normalFloors,
    normalFloorHeightCm: Math.round(
      clampNum(coerceNumber(raw.normalFloorHeightCm, 300), 275, 360),
    ),
    slabThicknessCm: Math.round(clampNum(coerceNumber(raw.slabThicknessCm, 18), 14, 30)),
    unitType,
    unitsPerFloor,
    cantileverDepthCm,
    balconyDepthCm: Math.round(clampNum(coerceNumber(raw.balconyDepthCm, 160), 100, 240)),
    hasOpenBalconies: raw.hasOpenBalconies !== undefined ? Boolean(raw.hasOpenBalconies) : true,
    hasFrenchBalconies: raw.hasFrenchBalconies !== undefined ? Boolean(raw.hasFrenchBalconies) : true,
    hasAcPockets: raw.hasAcPockets !== undefined ? Boolean(raw.hasAcPockets) : true,
    hasEntranceCanopy: raw.hasEntranceCanopy !== undefined ? Boolean(raw.hasEntranceCanopy) : true,
    hasFacadeJointRhythm:
      raw.hasFacadeJointRhythm !== undefined ? Boolean(raw.hasFacadeJointRhythm) : true,
    facadePanelModuleCm: Math.round(
      clampNum(coerceNumber(raw.facadePanelModuleCm, 120), 80, 200),
    ),
    parapetHeightCm: Math.round(clampNum(coerceNumber(raw.parapetHeightCm, 95), 40, 150)),
    hasRoofPenthouseCore:
      raw.hasRoofPenthouseCore !== undefined ? Boolean(raw.hasRoofPenthouseCore) : true,
    hasSetbackTopFloor,
    buildInteriorPartitions:
      raw.buildInteriorPartitions !== undefined ? Boolean(raw.buildInteriorPartitions) : true,
    showcaseFloorIndex,
    lightingMood,
    twilightInteriorGlow,
    includeVideoCameraPath: Boolean(raw.includeVideoCameraPath ?? false),
    facadeStyle,
    railingStyle:
      raw.railingStyle === 'smoked_glass_black' || raw.railingStyle === 'vertical_metal'
        ? raw.railingStyle
        : 'glass_aluminum',
    microBevelMm: round2(clampNum(coerceNumber(raw.microBevelMm, 2.0), 0, 4)),
    pbrResolution:
      raw.pbrResolution === '1k' || raw.pbrResolution === '4k' ? raw.pbrResolution : '2k',
  };

  return { config, autoHealed };
}

export function resolveApartmentConfig(
  input: ApartmentBuildingInput,
): Required<ApartmentBuildingInput> {
  return resolveApartmentConfigWithHealing(input).config;
}

export function parseApartmentJson(raw: string): {
  input: ApartmentBuildingInput | null;
  error: string | null;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { input: null, error: 'Apartman JSON girdisi boş olamaz.' };
  }
  let cleaned = trimmed;
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) cleaned = fenced[1].trim();
  try {
    const parsed = JSON.parse(cleaned) as ApartmentBuildingInput;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { input: null, error: 'Kök JSON bir nesne ({ ... }) olmalıdır.' };
    }
    if (!parsed.buildingConfiguration && !parsed.normalFloors && !parsed.unitType) {
      return {
        input: null,
        error:
          'Apartman tanımında en az `buildingConfiguration`, `normalFloors` ve `unitType` alanları bulunmalıdır.',
      };
    }
    return { input: parsed, error: null };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Geçersiz JSON sözdizimi.';
    return { input: null, error: `JSON ayrıştırma hatası: ${msg}` };
  }
}

/** Pure Zero-Boolean rectangle subtraction: splits outer slab into disjoint boxes around shaft cutouts */
export function subtractHolesFromRect(
  outer: ApartmentRectCm,
  holes: ApartmentRectCm[],
): ApartmentRectCm[] {
  let pieces: ApartmentRectCm[] = [{ ...outer }];

  for (const hole of holes) {
    const hx0 = hole.xCm;
    const hx1 = hole.xCm + hole.widthCm;
    const hy0 = hole.yCm;
    const hy1 = hole.yCm + hole.depthCm;
    const nextPieces: ApartmentRectCm[] = [];

    for (const p of pieces) {
      const px0 = p.xCm;
      const px1 = p.xCm + p.widthCm;
      const py0 = p.yCm;
      const py1 = p.yCm + p.depthCm;

      const ix0 = Math.max(px0, hx0);
      const ix1 = Math.min(px1, hx1);
      const iy0 = Math.max(py0, hy0);
      const iy1 = Math.min(py1, hy1);

      if (ix1 <= ix0 + 1 || iy1 <= iy0 + 1) {
        nextPieces.push(p);
        continue;
      }

      // Bottom strip (below hole)
      if (iy0 > py0 + 1) {
        nextPieces.push({ xCm: px0, yCm: py0, widthCm: px1 - px0, depthCm: iy0 - py0 });
      }
      // Top strip (above hole)
      if (py1 > iy1 + 1) {
        nextPieces.push({ xCm: px0, yCm: iy1, widthCm: px1 - px0, depthCm: py1 - iy1 });
      }
      // Left strip (beside hole)
      if (ix0 > px0 + 1) {
        nextPieces.push({ xCm: px0, yCm: iy0, widthCm: ix0 - px0, depthCm: iy1 - iy0 });
      }
      // Right strip (beside hole)
      if (px1 > ix1 + 1) {
        nextPieces.push({ xCm: ix1, yCm: iy0, widthCm: px1 - ix1, depthCm: iy1 - iy0 });
      }
    }
    pieces = nextPieces;
  }

  return pieces.filter((p) => p.widthCm >= 4 && p.depthCm >= 4);
}

function rectsOverlap(a: ApartmentRectCm, b: ApartmentRectCm, tolCm = 2): boolean {
  const ax0 = a.xCm + tolCm;
  const ax1 = a.xCm + a.widthCm - tolCm;
  const ay0 = a.yCm + tolCm;
  const ay1 = a.yCm + a.depthCm - tolCm;
  const bx0 = b.xCm + tolCm;
  const bx1 = b.xCm + b.widthCm - tolCm;
  const by0 = b.yCm + tolCm;
  const by1 = b.yCm + b.depthCm - tolCm;
  return ax0 < bx1 && ax1 > bx0 && ay0 < by1 && ay1 > by0;
}

function computeFootprintAndCore(cfg: Required<ApartmentBuildingInput>): {
  baseWidthCm: number;
  baseDepthCm: number;
  core: ApartmentCoreSpec;
} {
  const extT = 22;
  let baseWidthCm = 1940;
  let baseDepthCm = 1240;
  let coreW = 380;
  let coreD = 620;
  let coreX = 0;
  let coreY = 0;
  let facadeSide: 'front' | 'back' | 'side' = 'front';

  if (cfg.unitsPerFloor === 1) {
    coreW = 360;
    coreD = 540;
    if (cfg.unitType === '2+1') {
      baseWidthCm = 1240;
      baseDepthCm = 1080;
    } else if (cfg.unitType === '3+1') {
      baseWidthCm = 1380;
      baseDepthCm = 1160;
    } else {
      baseWidthCm = 1540;
      baseDepthCm = 1260;
    }
    if (cfg.customFootprintWidthCm >= 1060) baseWidthCm = cfg.customFootprintWidthCm;
    if (cfg.customFootprintDepthCm >= 1020) baseDepthCm = cfg.customFootprintDepthCm;

    // Boutique single-unit apartment: core sits cleanly at rear-right corner (never blocks street salon!)
    coreX = baseWidthCm - extT - coreW;
    coreY = baseDepthCm - extT - coreD;
    facadeSide = 'back';
  } else if (cfg.unitsPerFloor === 2) {
    coreW = cfg.unitType === '2+1' ? 360 : cfg.unitType === '3+1' ? 380 : 400;
    coreD = 640;
    const wingW = cfg.unitType === '2+1' ? 680 : cfg.unitType === '3+1' ? 780 : 920;
    baseWidthCm = wingW * 2 + coreW + extT * 2 + 24;
    baseDepthCm = cfg.unitType === '2+1' ? 1140 : cfg.unitType === '3+1' ? 1240 : 1380;

    if (cfg.customFootprintWidthCm >= 1400) baseWidthCm = cfg.customFootprintWidthCm;
    if (cfg.customFootprintDepthCm >= 1040) baseDepthCm = cfg.customFootprintDepthCm;

    // Classic Turkish symmetric dual-unit apartment: central core starting behind front portal
    coreX = Math.round((baseWidthCm - coreW) / 2);
    coreY = extT;
    facadeSide = 'front';
  } else {
    // 4 units per floor: central spine core strictly separating Left (A, C) & Right (B, D) wings!
    coreW = 420;
    coreD = 660;
    if (cfg.unitType === '2+1') {
      baseWidthCm = 2040;
      baseDepthCm = 1760;
    } else if (cfg.unitType === '3+1') {
      baseWidthCm = 2320;
      baseDepthCm = 1960;
    } else {
      baseWidthCm = 2620;
      baseDepthCm = 2160;
    }
    if (cfg.customFootprintWidthCm >= 1860) baseWidthCm = cfg.customFootprintWidthCm;
    if (cfg.customFootprintDepthCm >= 1620) baseDepthCm = cfg.customFootprintDepthCm;

    coreX = Math.round((baseWidthCm - coreW) / 2);
    coreY = Math.round((baseDepthCm - coreD) / 2);
    facadeSide = 'front';
  }

  // Ergonomic Blondel stair solver: pick even step count where 2R + T is closest to 63 cm
  const treadCm = 28;
  let bestSteps = 18;
  let bestBlondelErr = Infinity;
  for (let steps = 14; steps <= 22; steps += 2) {
    const r = cfg.normalFloorHeightCm / steps;
    const b = 2 * r + treadCm;
    const err = Math.abs(b - 63);
    if (err < bestBlondelErr) {
      bestBlondelErr = err;
      bestSteps = steps;
    }
  }
  const riserCm = round2(cfg.normalFloorHeightCm / bestSteps);
  const blondelSumCm = round2(2 * riserCm + treadCm);

  // Organize internal core so Front Landing Hall ALWAYS opens straight onto street/doors (NO stair blocking entry!)
  const innerPad = 16;
  const landingD = cfg.unitsPerFloor === 1 ? 155 : 195;
  const elevW = 180;
  const elevD = cfg.unitsPerFloor === 1 ? 175 : 185;
  const stairW = coreW - innerPad * 2;
  const stairD = Math.max(190, coreD - innerPad * 2 - landingD - elevD - 10);

  const landingHallRectCm: ApartmentRectCm = {
    xCm: coreX + innerPad,
    yCm: coreY + innerPad,
    widthCm: coreW - innerPad * 2,
    depthCm: landingD,
  };
  const elevatorShaftRectCm: ApartmentRectCm = {
    xCm: coreX + innerPad,
    yCm: coreY + innerPad + landingD,
    widthCm: elevW,
    depthCm: elevD,
  };
  const stairwellRectCm: ApartmentRectCm = {
    xCm: coreX + innerPad,
    yCm: coreY + innerPad + landingD + elevD + 10,
    widthCm: stairW,
    depthCm: stairD,
  };

  const core: ApartmentCoreSpec = {
    xCm: coreX,
    yCm: coreY,
    widthCm: coreW,
    depthCm: coreD,
    elevatorShaftRectCm,
    stairwellRectCm,
    landingHallRectCm,
    facadeSide,
    stairFlightsPerFloor: 2,
    stepsPerFloor: bestSteps,
    riserCm,
    treadCm,
    blondelSumCm,
  };

  return { baseWidthCm, baseDepthCm, core };
}

function makeRoom(
  id: string,
  unitIndex: number,
  unitLabel: string,
  nameTr: string,
  kind: ApartmentRoomRect['kind'],
  xCm: number,
  yCm: number,
  widthCm: number,
  depthCm: number,
): ApartmentRoomRect {
  const w = Math.max(80, Math.round(widthCm));
  const d = Math.max(80, Math.round(depthCm));
  return {
    id,
    unitIndex,
    unitLabel,
    nameTr,
    kind,
    xCm: Math.round(xCm),
    yCm: Math.round(yCm),
    widthCm: w,
    depthCm: d,
    areaM2: round2((w * d) / 10000),
  };
}

/**
 * Generates clean non-overlapping room layout inside a rectangular apartment wing.
 * When `flipY` is true (used for Rear units C & D in 4-unit/floor mode), Salon & Mutfak face the REAR facade!
 */
function buildUnitRoomsInWing(
  unitIndex: number,
  unitLabel: string,
  unitType: ApartmentUnitType,
  x0: number,
  y0: number,
  w: number,
  d: number,
  mirrorX: boolean,
  flipY = false,
  hallAtInnerEdge = false,
): ApartmentRoomRect[] {
  const rooms: ApartmentRoomRect[] = [];
  const wallT = 12;

  const place = (
    suffix: string,
    nameTr: string,
    kind: ApartmentRoomRect['kind'],
    rx: number,
    ry: number,
    rw: number,
    rd: number,
  ) => {
    const absX = mirrorX ? x0 + w - (rx + rw) : x0 + rx;
    const absY = flipY ? y0 + d - (ry + rd) : y0 + ry;
    rooms.push(
      makeRoom(`u${unitIndex}_${suffix}`, unitIndex, unitLabel, nameTr, kind, absX, absY, rw, rd),
    );
  };

  const frontD = Math.round(d * 0.41);
  // In 4-unit mode (hallAtInnerEdge), swap mid/inner bands so bedrooms sit in the outer/side daylight strip
  // and Antre & Hol + Banyo sit directly against the central core & plumbing shaft!
  const hallBandD = Math.round(d * 0.26);
  const bedBandD = d - frontD - hallBandD;

  const hallY = hallAtInnerEdge ? frontD + bedBandD : frontD;
  const hallD = hallAtInnerEdge ? hallBandD : hallBandD - wallT;
  const bedY = hallAtInnerEdge ? frontD : frontD + hallBandD;
  const bedD = hallAtInnerEdge ? bedBandD - wallT : bedBandD;

  // Front facade strip: Salon (street/balcony facing) + Mutfak (adjacent to core/inner)
  const salonW = Math.round(w * (unitType === '2+1' ? 0.6 : 0.58));
  const mutfakW = w - salonW - wallT;
  place('salon', 'Salon', 'living', 0, 0, salonW, frontD - wallT);
  place('mutfak', 'Mutfak', 'kitchen', salonW + wallT, 0, mutfakW, frontD - wallT);

  // Hall/wet strip & Bedroom strip: Antre & Hol always placed closest to the central core (rx high before mirrorX!)
  if (unitType === '2+1') {
    const banyoW = Math.round(w * 0.44);
    const antreW = w - banyoW - wallT;
    place('banyo', 'Banyo', 'bathroom', 0, hallY, banyoW, hallD);
    place('antre', 'Antre & Hol', 'hall', banyoW + wallT, hallY, antreW, hallD);

    const ebeveynW = Math.round(w * 0.56);
    const oda2W = w - ebeveynW - wallT;
    place('ebeveyn', 'Ebeveyn Yatak Odası', 'master_bedroom', 0, bedY, ebeveynW, bedD);
    place('oda2', 'Yatak Odası 2', 'bedroom', ebeveynW + wallT, bedY, oda2W, bedD);
  } else if (unitType === '3+1') {
    const oda2W = Math.round(w * 0.4);
    const banyoW = Math.round(w * 0.27);
    const antreW = w - oda2W - banyoW - wallT * 2;
    place('oda2', 'Yatak Odası 2', 'bedroom', 0, hallY, oda2W, hallD);
    place('banyo', 'Ortak Banyo', 'bathroom', oda2W + wallT, hallY, banyoW, hallD);
    place('antre', 'Antre & Hol', 'hall', oda2W + banyoW + wallT * 2, hallY, antreW, hallD);

    const ebeveynW = Math.round(w * 0.45);
    const ebBanyoW = Math.round(w * 0.21);
    const oda3W = w - ebeveynW - ebBanyoW - wallT * 2;
    place('ebeveyn', 'Ebeveyn Yatak Odası', 'master_bedroom', 0, bedY, ebeveynW, bedD);
    place('eb_banyo', 'Ebeveyn Banyo', 'bathroom', ebeveynW + wallT, bedY, ebBanyoW, bedD);
    place(
      'oda3',
      'Çocuk / Misafir Odası',
      'bedroom',
      ebeveynW + ebBanyoW + wallT * 2,
      bedY,
      oda3W,
      bedD,
    );
  } else {
    // 4+1 luxury spacious layout
    const oda2W = Math.round(w * 0.31);
    const banyoW = Math.round(w * 0.19);
    const oda4W = Math.round(w * 0.25);
    const antreW = w - oda2W - banyoW - oda4W - wallT * 3;
    place('oda2', 'Yatak Odası 2', 'bedroom', 0, hallY, oda2W, hallD);
    place('banyo', 'Ortak Banyo', 'bathroom', oda2W + wallT, hallY, banyoW, hallD);
    place('oda4', 'Çalışma / Misafir Odası', 'bedroom', oda2W + banyoW + wallT * 2, hallY, oda4W, hallD);
    place('antre', 'Geniş Antre & Hol', 'hall', oda2W + banyoW + oda4W + wallT * 3, hallY, antreW, hallD);

    const ebeveynW = Math.round(w * 0.44);
    const ebBanyoW = Math.round(w * 0.2);
    const oda3W = w - ebeveynW - ebBanyoW - wallT * 2;
    place('ebeveyn', 'Ebeveyn Süiti', 'master_bedroom', 0, bedY, ebeveynW, bedD);
    place('eb_banyo', 'Ebeveyn Banyo & Giyinme', 'bathroom', ebeveynW + wallT, bedY, ebBanyoW, bedD);
    place('oda3', 'Yatak Odası 3', 'bedroom', ebeveynW + ebBanyoW + wallT * 2, bedY, oda3W, bedD);
  }

  return rooms;
}

/**
 * Generates clean, deduplicated interior partition walls strictly between adjacent rooms
 * (never overlapping exterior walls) and carves passable architectural doors + armored entry doors!
 */
function buildInteriorWallsWithDoors(
  rooms: ApartmentRoomRect[],
  core: ApartmentCoreSpec,
  baseWidthCm: number,
  frontY: number,
  baseDepthCm: number,
): ApartmentInteriorWallSpec[] {
  const walls: ApartmentInteriorWallSpec[] = [];
  const wallT = 12;
  const gapMax = 24;
  let wid = 1;
  let did = 1;

  // 1. Shared interior walls between every pair of rooms in the same unit (or adjacent units)
  for (let i = 0; i < rooms.length; i++) {
    const a = rooms[i];
    const ax0 = a.xCm;
    const ax1 = a.xCm + a.widthCm;
    const ay0 = a.yCm;
    const ay1 = a.yCm + a.depthCm;

    for (let j = i + 1; j < rooms.length; j++) {
      const b = rooms[j];
      const bx0 = b.xCm;
      const bx1 = b.xCm + b.widthCm;
      const by0 = b.yCm;
      const by1 = b.yCm + b.depthCm;

      // Vertical shared partition (a left of b, or b left of a)
      const hOverlap0 = Math.max(ay0, by0);
      const hOverlap1 = Math.min(ay1, by1);
      if (hOverlap1 - hOverlap0 >= 40) {
        let wallX: number | null = null;
        if (bx0 >= ax1 && bx0 - ax1 <= gapMax) wallX = Math.round((ax1 + bx0) / 2);
        else if (ax0 >= bx1 && ax0 - bx1 <= gapMax) wallX = Math.round((bx1 + ax0) / 2);

        if (wallX !== null && wallX > 35 && wallX < baseWidthCm - 35) {
          const sameUnit = a.unitIndex === b.unitIndex;
          const len = hOverlap1 - hOverlap0;
          const doors: ApartmentInteriorDoorSpec[] = [];
          if (sameUnit && len >= 115) {
            const isBath = a.kind === 'bathroom' || b.kind === 'bathroom';
            const involvesHall = a.kind === 'hall' || b.kind === 'hall';
            const masterBath =
              (a.kind === 'master_bedroom' && b.kind === 'bathroom') ||
              (b.kind === 'master_bedroom' && a.kind === 'bathroom');
            const livingKitchen =
              (a.kind === 'living' && b.kind === 'kitchen') ||
              (b.kind === 'living' && a.kind === 'kitchen');
            if (involvesHall || masterBath || livingKitchen) {
              const dw = isBath ? 80 : 90;
              doors.push({
                id: `door_${did++}`,
                kind: isBath ? 'bathroom_door' : 'interior_room',
                offsetCm: Math.round((len - dw) / 2),
                widthCm: dw,
                heightCm: 210,
                labelTr: `${a.nameTr} ↔ ${b.nameTr}`,
              });
            }
          }
          walls.push({
            id: `iw_${wid++}`,
            x1Cm: wallX,
            y1Cm: hOverlap0,
            x2Cm: wallX,
            y2Cm: hOverlap1,
            thicknessCm: sameUnit ? wallT : 18,
            doors,
          });
        }
      }

      // Horizontal shared partition (a in front of b, or b in front of a)
      const wOverlap0 = Math.max(ax0, bx0);
      const wOverlap1 = Math.min(ax1, bx1);
      if (wOverlap1 - wOverlap0 >= 40) {
        let wallY: number | null = null;
        if (by0 >= ay1 && by0 - ay1 <= gapMax) wallY = Math.round((ay1 + by0) / 2);
        else if (ay0 >= by1 && ay0 - by1 <= gapMax) wallY = Math.round((by1 + ay0) / 2);

        if (wallY !== null && wallY > frontY + 35 && wallY < baseDepthCm - 35) {
          const sameUnit = a.unitIndex === b.unitIndex;
          const len = wOverlap1 - wOverlap0;
          const doors: ApartmentInteriorDoorSpec[] = [];
          if (sameUnit && len >= 115) {
            const isBath = a.kind === 'bathroom' || b.kind === 'bathroom';
            const involvesHall = a.kind === 'hall' || b.kind === 'hall';
            const connectsZone =
              involvesHall ||
              a.kind === 'living' ||
              b.kind === 'living' ||
              a.kind === 'kitchen' ||
              b.kind === 'kitchen';
            if (connectsZone) {
              const dw = isBath ? 80 : 90;
              doors.push({
                id: `door_${did++}`,
                kind: isBath ? 'bathroom_door' : 'interior_room',
                offsetCm: Math.round((len - dw) / 2),
                widthCm: dw,
                heightCm: 210,
                labelTr: `${a.nameTr} ↔ ${b.nameTr}`,
              });
            }
          }
          walls.push({
            id: `iw_${wid++}`,
            x1Cm: wOverlap0,
            y1Cm: wallY,
            x2Cm: wOverlap1,
            y2Cm: wallY,
            thicknessCm: sameUnit ? wallT : 18,
            doors,
          });
        }
      }
    }
  }

  // 2. Armored Steel Entry Doors (Çelik Kapı) separating Central Core from each apartment unit!
  const unitIndices = Array.from(new Set(rooms.map((r) => r.unitIndex))).sort((a, b) => a - b);
  for (const uIdx of unitIndices) {
    const unitRooms = rooms.filter((r) => r.unitIndex === uIdx);
    const hall = unitRooms.find((r) => r.kind === 'hall') || unitRooms[0];
    if (!hall) continue;

    // Determine whether unit sits left of core, right of core, or in front of core
    const hallRight = hall.xCm + hall.widthCm;
    const coreRight = core.xCm + core.widthCm;
    if (Math.abs(hallRight - core.xCm) <= 30) {
      const y0 = Math.max(hall.yCm, core.yCm);
      const y1 = Math.min(hall.yCm + hall.depthCm, core.yCm + core.depthCm);
      const span = y1 - y0;
      if (span >= 115) {
        walls.push({
          id: `iw_entry_u${uIdx}`,
          x1Cm: core.xCm,
          y1Cm: y0,
          x2Cm: core.xCm,
          y2Cm: y1,
          thicknessCm: 18,
          doors: [
            {
              id: `door_entry_u${uIdx}`,
              kind: 'entry_armored',
              offsetCm: Math.round((span - 100) / 2),
              widthCm: 100,
              heightCm: 215,
              labelTr: `Daire ${uIdx} Çelik Giriş Kapısı`,
            },
          ],
        });
      }
    } else if (Math.abs(hall.xCm - coreRight) <= 30) {
      const y0 = Math.max(hall.yCm, core.yCm);
      const y1 = Math.min(hall.yCm + hall.depthCm, core.yCm + core.depthCm);
      const span = y1 - y0;
      if (span >= 115) {
        walls.push({
          id: `iw_entry_u${uIdx}`,
          x1Cm: coreRight,
          y1Cm: y0,
          x2Cm: coreRight,
          y2Cm: y1,
          thicknessCm: 18,
          doors: [
            {
              id: `door_entry_u${uIdx}`,
              kind: 'entry_armored',
              offsetCm: Math.round((span - 100) / 2),
              widthCm: 100,
              heightCm: 215,
              labelTr: `Daire ${uIdx} Çelik Giriş Kapısı`,
            },
          ],
        });
      }
    } else {
      // Fallback: put entry door along closest horizontal edge to core
      const x0 = Math.max(hall.xCm, core.xCm);
      const x1 = Math.min(hall.xCm + hall.widthCm, coreRight);
      const span = x1 - x0;
      if (span >= 115) {
        walls.push({
          id: `iw_entry_u${uIdx}`,
          x1Cm: x0,
          y1Cm: core.yCm,
          x2Cm: x1,
          y2Cm: core.yCm,
          thicknessCm: 18,
          doors: [
            {
              id: `door_entry_u${uIdx}`,
              kind: 'entry_armored',
              offsetCm: Math.round((span - 100) / 2),
              widthCm: 100,
              heightCm: 215,
              labelTr: `Daire ${uIdx} Çelik Giriş Kapısı`,
            },
          ],
        });
      }
    }
  }

  return walls;
}

function buildTypicalFloorLayout(
  cfg: Required<ApartmentBuildingInput>,
  baseWidthCm: number,
  baseDepthCm: number,
  core: ApartmentCoreSpec,
): {
  rooms: ApartmentRoomRect[];
  interiorWalls: ApartmentInteriorWallSpec[];
  balconies: ApartmentBalconyElement[];
  acPockets: ApartmentAcPocketElement[];
  windows: ApartmentFacadeWindowSpec[];
} {
  const rooms: ApartmentRoomRect[] = [];
  const balconies: ApartmentBalconyElement[] = [];
  const acPockets: ApartmentAcPocketElement[] = [];
  const windows: ApartmentFacadeWindowSpec[] = [];

  const extT = 22;
  const frontY = -cfg.cantileverDepthCm;
  const upperDepth = baseDepthCm + cfg.cantileverDepthCm;
  const innerFrontY = frontY + extT;
  const innerDepth = upperDepth - extT * 2;
  const leftBlind = cfg.parcelOrder === 'attached_both' || cfg.parcelOrder === 'attached_left';
  const rightBlind = cfg.parcelOrder === 'attached_both' || cfg.parcelOrder === 'attached_right';

  if (cfg.unitsPerFloor === 1) {
    // STRICTLY NON-OVERLAPPING SINGLE-UNIT BOUTIQUE FLOOR PLAN:
    // Front panoramic strip ends strictly BEFORE core.yCm!
    const innerW = baseWidthCm - extT * 2;
    const frontD = Math.max(340, core.yCm - innerFrontY - 12);
    const salonW = Math.round(innerW * 0.62);
    const mutfakW = innerW - salonW - 12;
    rooms.push(
      makeRoom('u1_salon', 1, 'Daire 1', 'Panoramik Salon', 'living', extT, innerFrontY, salonW, frontD),
    );
    rooms.push(
      makeRoom(
        'u1_mutfak',
        1,
        'Daire 1',
        'Mutfak & Yemek',
        'kitchen',
        extT + salonW + 12,
        innerFrontY,
        mutfakW,
        frontD,
      ),
    );

    // Rear private zone sits STRICTLY TO THE LEFT OF CORE (x = extT .. core.xCm - 12, y = core.yCm .. baseDepthCm - extT)
    const leftOfCoreW = core.xCm - extT - 12;
    const rearStartY = core.yCm;
    const rearTotalD = baseDepthCm - extT - rearStartY;
    const row1D = Math.round((rearTotalD - 12) * 0.46);
    const row2D = rearTotalD - row1D - 12;
    const row2Y = rearStartY + row1D + 12;

    if (cfg.unitType === '2+1') {
      const banyoW = Math.round(leftOfCoreW * 0.42);
      const antreW = leftOfCoreW - banyoW - 12;
      rooms.push(makeRoom('u1_banyo', 1, 'Daire 1', 'Banyo', 'bathroom', extT, rearStartY, banyoW, row1D));
      rooms.push(
        makeRoom('u1_antre', 1, 'Daire 1', 'Antre & Hol', 'hall', extT + banyoW + 12, rearStartY, antreW, row1D),
      );
      const ebW = Math.round(leftOfCoreW * 0.56);
      const o2W = leftOfCoreW - ebW - 12;
      rooms.push(
        makeRoom('u1_ebeveyn', 1, 'Daire 1', 'Ebeveyn Yatak Odası', 'master_bedroom', extT, row2Y, ebW, row2D),
      );
      rooms.push(
        makeRoom('u1_oda2', 1, 'Daire 1', 'Yatak Odası 2', 'bedroom', extT + ebW + 12, row2Y, o2W, row2D),
      );
    } else if (cfg.unitType === '3+1') {
      const o2W = Math.round(leftOfCoreW * 0.4);
      const banyoW = Math.round(leftOfCoreW * 0.28);
      const antreW = leftOfCoreW - o2W - banyoW - 24;
      rooms.push(makeRoom('u1_oda2', 1, 'Daire 1', 'Yatak Odası 2', 'bedroom', extT, rearStartY, o2W, row1D));
      rooms.push(
        makeRoom('u1_banyo', 1, 'Daire 1', 'Ortak Banyo', 'bathroom', extT + o2W + 12, rearStartY, banyoW, row1D),
      );
      rooms.push(
        makeRoom(
          'u1_antre',
          1,
          'Daire 1',
          'Antre & Hol',
          'hall',
          extT + o2W + banyoW + 24,
          rearStartY,
          antreW,
          row1D,
        ),
      );
      const ebW = Math.round(leftOfCoreW * 0.46);
      const ebBanyoW = Math.round(leftOfCoreW * 0.22);
      const o3W = leftOfCoreW - ebW - ebBanyoW - 24;
      rooms.push(
        makeRoom('u1_ebeveyn', 1, 'Daire 1', 'Ebeveyn Yatak Odası', 'master_bedroom', extT, row2Y, ebW, row2D),
      );
      rooms.push(
        makeRoom('u1_eb_banyo', 1, 'Daire 1', 'Ebeveyn Banyo', 'bathroom', extT + ebW + 12, row2Y, ebBanyoW, row2D),
      );
      rooms.push(
        makeRoom(
          'u1_oda3',
          1,
          'Daire 1',
          'Çocuk / Misafir Odası',
          'bedroom',
          extT + ebW + ebBanyoW + 24,
          row2Y,
          o3W,
          row2D,
        ),
      );
    } else {
      // 4+1 luxury spacious single-unit floor
      const o2W = Math.round(leftOfCoreW * 0.31);
      const banyoW = Math.round(leftOfCoreW * 0.2);
      const o4W = Math.round(leftOfCoreW * 0.25);
      const antreW = leftOfCoreW - o2W - banyoW - o4W - 36;
      rooms.push(makeRoom('u1_oda2', 1, 'Daire 1', 'Yatak Odası 2', 'bedroom', extT, rearStartY, o2W, row1D));
      rooms.push(
        makeRoom('u1_banyo', 1, 'Daire 1', 'Ortak Banyo', 'bathroom', extT + o2W + 12, rearStartY, banyoW, row1D),
      );
      rooms.push(
        makeRoom(
          'u1_oda4',
          1,
          'Daire 1',
          'Çalışma / Misafir Odası',
          'bedroom',
          extT + o2W + banyoW + 24,
          rearStartY,
          o4W,
          row1D,
        ),
      );
      rooms.push(
        makeRoom(
          'u1_antre',
          1,
          'Daire 1',
          'Geniş Antre & Hol',
          'hall',
          extT + o2W + banyoW + o4W + 36,
          rearStartY,
          antreW,
          row1D,
        ),
      );
      const ebW = Math.round(leftOfCoreW * 0.45);
      const ebBanyoW = Math.round(leftOfCoreW * 0.21);
      const o3W = leftOfCoreW - ebW - ebBanyoW - 24;
      rooms.push(
        makeRoom('u1_ebeveyn', 1, 'Daire 1', 'Ebeveyn Süiti', 'master_bedroom', extT, row2Y, ebW, row2D),
      );
      rooms.push(
        makeRoom(
          'u1_eb_banyo',
          1,
          'Daire 1',
          'Ebeveyn Banyo & Giyinme',
          'bathroom',
          extT + ebW + 12,
          row2Y,
          ebBanyoW,
          row2D,
        ),
      );
      rooms.push(
        makeRoom(
          'u1_oda3',
          1,
          'Daire 1',
          'Yatak Odası 3',
          'bedroom',
          extT + ebW + ebBanyoW + 24,
          row2Y,
          o3W,
          row2D,
        ),
      );
    }

    // Front open balcony for Salon
    if (cfg.hasOpenBalconies) {
      const balW = Math.min(440, Math.round(salonW * 0.65));
      balconies.push({
        id: 'bal_u1_front',
        kind: 'open_balcony',
        facade: 'front',
        unitIndex: 1,
        xCm: extT + 45,
        yCm: frontY - cfg.balconyDepthCm,
        widthCm: balW,
        depthCm: cfg.balconyDepthCm,
        railingHeightCm: 105,
      });
      windows.push({
        id: 'win_u1_slider',
        facade: 'front',
        kind: 'balcony_slider',
        xCm: extT + 70,
        yCm: frontY,
        widthCm: Math.min(340, balW - 50),
        heightCm: 235,
        sillCm: 0,
        panes: 3,
        hasFrenchGuardrail: false,
      });
    } else {
      windows.push({
        id: 'win_u1_salon_std',
        facade: 'front',
        kind: 'standard_window',
        xCm: extT + 90,
        yCm: frontY,
        widthCm: Math.min(280, salonW - 180),
        heightCm: 175,
        sillCm: 75,
        panes: 3,
        hasFrenchGuardrail: false,
      });
    }

    // French balcony on Mutfak
    if (cfg.hasFrenchBalconies) {
      const frX = extT + salonW + 45;
      const frW = Math.min(200, Math.max(125, mutfakW - 165));
      balconies.push({
        id: 'fbal_u1_front',
        kind: 'french_balcony',
        facade: 'front',
        unitIndex: 1,
        xCm: frX,
        yCm: frontY - 18,
        widthCm: frW,
        depthCm: 18,
        railingHeightCm: 105,
      });
      windows.push({
        id: 'win_u1_french_front',
        facade: 'front',
        kind: 'french_door',
        xCm: frX,
        yCm: frontY,
        widthCm: frW,
        heightCm: 230,
        sillCm: 0,
        panes: 2,
        hasFrenchGuardrail: true,
      });
    }

    // Concealed AC pocket on front-right pier
    if (cfg.hasAcPockets) {
      acPockets.push({
        id: 'ac_u1_front',
        facade: 'front',
        unitIndex: 1,
        xCm: baseWidthCm - extT - 110,
        yCm: frontY,
        widthCm: 95,
        depthCm: 56,
        heightCm: 120,
        sillCm: 95,
        louverCount: 9,
      });
    }

    // Side window on left facade ONLY when left is NOT a blind party wall
    if (!leftBlind) {
      windows.push({
        id: 'win_left_bed',
        facade: 'left',
        kind: cfg.hasFrenchBalconies ? 'french_door' : 'standard_window',
        xCm: 0,
        yCm: rearStartY + Math.round((row1D - 150) / 2),
        widthCm: 150,
        heightCm: cfg.hasFrenchBalconies ? 225 : 165,
        sillCm: cfg.hasFrenchBalconies ? 0 : 85,
        panes: 2,
        hasFrenchGuardrail: cfg.hasFrenchBalconies,
      });
    }

    // Rear bedroom windows + stairwell glass
    windows.push({
      id: 'win_u1_rear_1',
      facade: 'back',
      kind: cfg.hasFrenchBalconies ? 'french_door' : 'standard_window',
      xCm: extT + 80,
      yCm: baseDepthCm,
      widthCm: 185,
      heightCm: cfg.hasFrenchBalconies ? 225 : 165,
      sillCm: cfg.hasFrenchBalconies ? 0 : 85,
      panes: 2,
      hasFrenchGuardrail: cfg.hasFrenchBalconies,
    });
    windows.push({
      id: 'win_core_stair',
      facade: 'back',
      kind: 'stairwell_glass',
      xCm: core.xCm + 65,
      yCm: baseDepthCm,
      widthCm: Math.max(150, core.widthCm - 130),
      heightCm: cfg.normalFloorHeightCm - 24,
      sillCm: 0,
      panes: 2,
      hasFrenchGuardrail: false,
    });
  } else if (cfg.unitsPerFloor === 2) {
    // Classic Turkish symmetric 2-unit apartment (strictly disjoint left & right wings around central core!)
    const leftWingW = core.xCm - extT - 12;
    const rightWingX = core.xCm + core.widthCm + 12;
    const rightWingW = baseWidthCm - rightWingX - extT;

    rooms.push(
      ...buildUnitRoomsInWing(1, 'Daire A (Sol)', cfg.unitType, extT, innerFrontY, leftWingW, innerDepth, false),
    );
    rooms.push(
      ...buildUnitRoomsInWing(2, 'Daire B (Sağ)', cfg.unitType, rightWingX, innerFrontY, rightWingW, innerDepth, true),
    );

    const balW = Math.min(350, Math.round(leftWingW * 0.48));
    const frW = Math.min(180, Math.round(leftWingW * 0.24));

    if (cfg.hasOpenBalconies) {
      balconies.push({
        id: 'bal_u1_front',
        kind: 'open_balcony',
        facade: 'front',
        unitIndex: 1,
        xCm: extT + 30,
        yCm: frontY - cfg.balconyDepthCm,
        widthCm: balW,
        depthCm: cfg.balconyDepthCm,
        railingHeightCm: 105,
      });
      windows.push({
        id: 'win_u1_slider',
        facade: 'front',
        kind: 'balcony_slider',
        xCm: extT + 55,
        yCm: frontY,
        widthCm: balW - 50,
        heightCm: 235,
        sillCm: 0,
        panes: 3,
        hasFrenchGuardrail: false,
      });

      const rBalX = baseWidthCm - extT - 30 - balW;
      balconies.push({
        id: 'bal_u2_front',
        kind: 'open_balcony',
        facade: 'front',
        unitIndex: 2,
        xCm: rBalX,
        yCm: frontY - cfg.balconyDepthCm,
        widthCm: balW,
        depthCm: cfg.balconyDepthCm,
        railingHeightCm: 105,
      });
      windows.push({
        id: 'win_u2_slider',
        facade: 'front',
        kind: 'balcony_slider',
        xCm: rBalX + 25,
        yCm: frontY,
        widthCm: balW - 50,
        heightCm: 235,
        sillCm: 0,
        panes: 3,
        hasFrenchGuardrail: false,
      });
    } else {
      const stdW = Math.min(260, balW);
      windows.push(
        {
          id: 'win_u1_salon_std',
          facade: 'front',
          kind: 'standard_window',
          xCm: extT + 60,
          yCm: frontY,
          widthCm: stdW,
          heightCm: 175,
          sillCm: 75,
          panes: 3,
          hasFrenchGuardrail: false,
        },
        {
          id: 'win_u2_salon_std',
          facade: 'front',
          kind: 'standard_window',
          xCm: baseWidthCm - extT - 60 - stdW,
          yCm: frontY,
          widthCm: stdW,
          heightCm: 175,
          sillCm: 75,
          panes: 3,
          hasFrenchGuardrail: false,
        },
      );
    }

    if (cfg.hasFrenchBalconies) {
      const lFrX = extT + 30 + balW + 40;
      if (lFrX + frW < core.xCm - 25) {
        balconies.push({
          id: 'fbal_u1_front',
          kind: 'french_balcony',
          facade: 'front',
          unitIndex: 1,
          xCm: lFrX,
          yCm: frontY - 18,
          widthCm: frW,
          depthCm: 18,
          railingHeightCm: 105,
        });
        windows.push({
          id: 'win_u1_french_front',
          facade: 'front',
          kind: 'french_door',
          xCm: lFrX,
          yCm: frontY,
          widthCm: frW,
          heightCm: 230,
          sillCm: 0,
          panes: 2,
          hasFrenchGuardrail: true,
        });
      }
      const rFrX = baseWidthCm - (lFrX + frW);
      if (rFrX > core.xCm + core.widthCm + 25) {
        balconies.push({
          id: 'fbal_u2_front',
          kind: 'french_balcony',
          facade: 'front',
          unitIndex: 2,
          xCm: rFrX,
          yCm: frontY - 18,
          widthCm: frW,
          depthCm: 18,
          railingHeightCm: 105,
        });
        windows.push({
          id: 'win_u2_french_front',
          facade: 'front',
          kind: 'french_door',
          xCm: rFrX,
          yCm: frontY,
          widthCm: frW,
          heightCm: 230,
          sillCm: 0,
          panes: 2,
          hasFrenchGuardrail: true,
        });
      }
    }

    // Central stairwell vertical glass curtain strip on front facade
    windows.push({
      id: 'win_core_stair_front',
      facade: 'front',
      kind: 'stairwell_glass',
      xCm: core.xCm + 65,
      yCm: frontY,
      widthCm: Math.max(170, core.widthCm - 130),
      heightCm: cfg.normalFloorHeightCm - 18,
      sillCm: 0,
      panes: 2,
      hasFrenchGuardrail: false,
    });

    // Concealed louvered AC pockets — strictly respecting Bitişik Nizam blind party walls!
    if (cfg.hasAcPockets) {
      const pocketW = 92;
      if (!leftBlind) {
        acPockets.push({
          id: 'ac_u1_side',
          facade: 'left',
          unitIndex: 1,
          xCm: 0,
          yCm: Math.round(innerFrontY + innerDepth * 0.16),
          widthCm: pocketW,
          depthCm: 55,
          heightCm: 118,
          sillCm: 95,
          louverCount: 9,
        });
      } else {
        // Relocate neatly onto rear service pier when left party wall is blind!
        acPockets.push({
          id: 'ac_u1_rear',
          facade: 'back',
          unitIndex: 1,
          xCm: Math.max(extT + 300, core.xCm - 115),
          yCm: baseDepthCm,
          widthCm: pocketW,
          depthCm: 54,
          heightCm: 118,
          sillCm: 95,
          louverCount: 9,
        });
      }

      if (!rightBlind) {
        acPockets.push({
          id: 'ac_u2_side',
          facade: 'right',
          unitIndex: 2,
          xCm: baseWidthCm,
          yCm: Math.round(innerFrontY + innerDepth * 0.16),
          widthCm: pocketW,
          depthCm: 55,
          heightCm: 118,
          sillCm: 95,
          louverCount: 9,
        });
      } else {
        acPockets.push({
          id: 'ac_u2_rear',
          facade: 'back',
          unitIndex: 2,
          xCm: core.xCm + core.widthCm + 22,
          yCm: baseDepthCm,
          widthCm: pocketW,
          depthCm: 54,
          heightCm: 118,
          sillCm: 95,
          louverCount: 9,
        });
      }

      // Flanking front service AC pockets when wall piers have enough clear width
      const leftPierEnd = core.xCm - 16;
      const rightPierStart = core.xCm + core.widthCm + 16;
      const lastLeftEnd = extT + 30 + balW + 40 + (cfg.hasFrenchBalconies ? frW : 0);
      if (leftPierEnd - lastLeftEnd >= 104) {
        acPockets.push(
          {
            id: 'ac_u1_front',
            facade: 'front',
            unitIndex: 1,
            xCm: leftPierEnd - 90,
            yCm: frontY,
            widthCm: 88,
            depthCm: 52,
            heightCm: 115,
            sillCm: 95,
            louverCount: 8,
          },
          {
            id: 'ac_u2_front',
            facade: 'front',
            unitIndex: 2,
            xCm: rightPierStart + 2,
            yCm: frontY,
            widthCm: 88,
            depthCm: 52,
            heightCm: 115,
            sillCm: 95,
            louverCount: 8,
          },
        );
      }
    }

    // Side bedroom windows — aligned strictly inside mid-row bedroom Y range, suppressed on blind party walls!
    const midBandCenterY = Math.round(innerFrontY + innerDepth * 0.53);
    if (!leftBlind) {
      windows.push({
        id: 'win_left_bed',
        facade: 'left',
        kind: cfg.hasFrenchBalconies ? 'french_door' : 'standard_window',
        xCm: 0,
        yCm: midBandCenterY - 80,
        widthCm: 160,
        heightCm: cfg.hasFrenchBalconies ? 225 : 165,
        sillCm: cfg.hasFrenchBalconies ? 0 : 85,
        panes: 2,
        hasFrenchGuardrail: cfg.hasFrenchBalconies,
      });
    }
    if (!rightBlind) {
      windows.push({
        id: 'win_right_bed',
        facade: 'right',
        kind: cfg.hasFrenchBalconies ? 'french_door' : 'standard_window',
        xCm: baseWidthCm,
        yCm: midBandCenterY - 80,
        widthCm: 160,
        heightCm: cfg.hasFrenchBalconies ? 225 : 165,
        sillCm: cfg.hasFrenchBalconies ? 0 : 85,
        panes: 2,
        hasFrenchGuardrail: cfg.hasFrenchBalconies,
      });
    }

    // Rear master bedroom windows
    windows.push(
      {
        id: 'win_u1_rear_master',
        facade: 'back',
        kind: cfg.hasFrenchBalconies ? 'french_door' : 'standard_window',
        xCm: extT + 80,
        yCm: baseDepthCm,
        widthCm: 185,
        heightCm: cfg.hasFrenchBalconies ? 225 : 165,
        sillCm: cfg.hasFrenchBalconies ? 0 : 85,
        panes: 2,
        hasFrenchGuardrail: cfg.hasFrenchBalconies,
      },
      {
        id: 'win_u2_rear_master',
        facade: 'back',
        kind: cfg.hasFrenchBalconies ? 'french_door' : 'standard_window',
        xCm: baseWidthCm - extT - 265,
        yCm: baseDepthCm,
        widthCm: 185,
        heightCm: cfg.hasFrenchBalconies ? 225 : 165,
        sillCm: cfg.hasFrenchBalconies ? 0 : 85,
        panes: 2,
        hasFrenchGuardrail: cfg.hasFrenchBalconies,
      },
    );
  } else {
    // 4 UNITS PER FLOOR — STRICTLY DISJOINT LEFT & RIGHT WINGS AROUND CENTRAL CORE SPINE!
    // ZERO room-to-core collision and ZERO room-to-room overlap guaranteed!
    const leftWingW = core.xCm - extT - 14;
    const rightWingX = core.xCm + core.widthCm + 14;
    const rightWingW = baseWidthCm - rightWingX - extT;
    const halfD = Math.round((innerDepth - 18) / 2);
    const rearWingY = innerFrontY + halfD + 18;

    rooms.push(
      ...buildUnitRoomsInWing(1, 'Daire A (Ön-Sol)', cfg.unitType, extT, innerFrontY, leftWingW, halfD, false, false, true),
    );
    rooms.push(
      ...buildUnitRoomsInWing(2, 'Daire B (Ön-Sağ)', cfg.unitType, rightWingX, innerFrontY, rightWingW, halfD, true, false, true),
    );
    rooms.push(
      ...buildUnitRoomsInWing(3, 'Daire C (Arka-Sol)', cfg.unitType, extT, rearWingY, leftWingW, halfD, false, true, true),
    );
    rooms.push(
      ...buildUnitRoomsInWing(4, 'Daire D (Arka-Sağ)', cfg.unitType, rightWingX, rearWingY, rightWingW, halfD, true, true, true),
    );

    const balW = Math.min(340, Math.round(leftWingW * 0.46));
    const frW = Math.min(175, Math.round(leftWingW * 0.24));

    if (cfg.hasOpenBalconies) {
      // Front balconies (Units 1 & 2) + Rear balconies (Units 3 & 4) — ALL 4 WITH REAL SLIDING DOORS!
      const rBalX = baseWidthCm - extT - 35 - balW;
      balconies.push(
        {
          id: 'bal_u1_front',
          kind: 'open_balcony',
          facade: 'front',
          unitIndex: 1,
          xCm: extT + 35,
          yCm: frontY - cfg.balconyDepthCm,
          widthCm: balW,
          depthCm: cfg.balconyDepthCm,
          railingHeightCm: 105,
        },
        {
          id: 'bal_u2_front',
          kind: 'open_balcony',
          facade: 'front',
          unitIndex: 2,
          xCm: rBalX,
          yCm: frontY - cfg.balconyDepthCm,
          widthCm: balW,
          depthCm: cfg.balconyDepthCm,
          railingHeightCm: 105,
        },
        {
          id: 'bal_u3_back',
          kind: 'open_balcony',
          facade: 'back',
          unitIndex: 3,
          xCm: extT + 35,
          yCm: baseDepthCm,
          widthCm: balW,
          depthCm: cfg.balconyDepthCm,
          railingHeightCm: 105,
        },
        {
          id: 'bal_u4_back',
          kind: 'open_balcony',
          facade: 'back',
          unitIndex: 4,
          xCm: rBalX,
          yCm: baseDepthCm,
          widthCm: balW,
          depthCm: cfg.balconyDepthCm,
          railingHeightCm: 105,
        },
      );
      windows.push(
        {
          id: 'win_u1_slider',
          facade: 'front',
          kind: 'balcony_slider',
          xCm: extT + 60,
          yCm: frontY,
          widthCm: balW - 50,
          heightCm: 235,
          sillCm: 0,
          panes: 3,
          hasFrenchGuardrail: false,
        },
        {
          id: 'win_u2_slider',
          facade: 'front',
          kind: 'balcony_slider',
          xCm: rBalX + 25,
          yCm: frontY,
          widthCm: balW - 50,
          heightCm: 235,
          sillCm: 0,
          panes: 3,
          hasFrenchGuardrail: false,
        },
        {
          id: 'win_u3_slider',
          facade: 'back',
          kind: 'balcony_slider',
          xCm: extT + 60,
          yCm: baseDepthCm,
          widthCm: balW - 50,
          heightCm: 235,
          sillCm: 0,
          panes: 3,
          hasFrenchGuardrail: false,
        },
        {
          id: 'win_u4_slider',
          facade: 'back',
          kind: 'balcony_slider',
          xCm: rBalX + 25,
          yCm: baseDepthCm,
          widthCm: balW - 50,
          heightCm: 235,
          sillCm: 0,
          panes: 3,
          hasFrenchGuardrail: false,
        },
      );
    }

    // Central stairwell vertical glass strip on front & rear facades
    windows.push(
      {
        id: 'win_core_stair_front',
        facade: 'front',
        kind: 'stairwell_glass',
        xCm: core.xCm + 65,
        yCm: frontY,
        widthCm: Math.max(170, core.widthCm - 130),
        heightCm: cfg.normalFloorHeightCm - 18,
        sillCm: 0,
        panes: 2,
        hasFrenchGuardrail: false,
      },
      {
        id: 'win_core_stair_back',
        facade: 'back',
        kind: 'stairwell_glass',
        xCm: core.xCm + 65,
        yCm: baseDepthCm,
        widthCm: Math.max(170, core.widthCm - 130),
        heightCm: cfg.normalFloorHeightCm - 18,
        sillCm: 0,
        panes: 2,
        hasFrenchGuardrail: false,
      },
    );

    if (cfg.hasFrenchBalconies) {
      const lFrX = extT + 35 + balW + 40;
      const rFrX = baseWidthCm - (lFrX + frW);
      if (lFrX + frW < core.xCm - 25) {
        balconies.push(
          {
            id: 'fbal_u1_front',
            kind: 'french_balcony',
            facade: 'front',
            unitIndex: 1,
            xCm: lFrX,
            yCm: frontY - 18,
            widthCm: frW,
            depthCm: 18,
            railingHeightCm: 105,
          },
          {
            id: 'fbal_u2_front',
            kind: 'french_balcony',
            facade: 'front',
            unitIndex: 2,
            xCm: rFrX,
            yCm: frontY - 18,
            widthCm: frW,
            depthCm: 18,
            railingHeightCm: 105,
          },
          {
            id: 'fbal_u3_back',
            kind: 'french_balcony',
            facade: 'back',
            unitIndex: 3,
            xCm: lFrX,
            yCm: baseDepthCm,
            widthCm: frW,
            depthCm: 18,
            railingHeightCm: 105,
          },
          {
            id: 'fbal_u4_back',
            kind: 'french_balcony',
            facade: 'back',
            unitIndex: 4,
            xCm: rFrX,
            yCm: baseDepthCm,
            widthCm: frW,
            depthCm: 18,
            railingHeightCm: 105,
          },
        );
        windows.push(
          {
            id: 'win_u1_fr',
            facade: 'front',
            kind: 'french_door',
            xCm: lFrX,
            yCm: frontY,
            widthCm: frW,
            heightCm: 230,
            sillCm: 0,
            panes: 2,
            hasFrenchGuardrail: true,
          },
          {
            id: 'win_u2_fr',
            facade: 'front',
            kind: 'french_door',
            xCm: rFrX,
            yCm: frontY,
            widthCm: frW,
            heightCm: 230,
            sillCm: 0,
            panes: 2,
            hasFrenchGuardrail: true,
          },
          {
            id: 'win_u3_fr',
            facade: 'back',
            kind: 'french_door',
            xCm: lFrX,
            yCm: baseDepthCm,
            widthCm: frW,
            heightCm: 230,
            sillCm: 0,
            panes: 2,
            hasFrenchGuardrail: true,
          },
          {
            id: 'win_u4_fr',
            facade: 'back',
            kind: 'french_door',
            xCm: rFrX,
            yCm: baseDepthCm,
            widthCm: frW,
            heightCm: 230,
            sillCm: 0,
            panes: 2,
            hasFrenchGuardrail: true,
          },
        );
      }
    }

    if (cfg.hasAcPockets) {
      if (!leftBlind) {
        acPockets.push(
          {
            id: 'ac_u1_left',
            facade: 'left',
            unitIndex: 1,
            xCm: 0,
            yCm: Math.round(innerFrontY + halfD * 0.45),
            widthCm: 92,
            depthCm: 55,
            heightCm: 118,
            sillCm: 95,
            louverCount: 9,
          },
          {
            id: 'ac_u3_left',
            facade: 'left',
            unitIndex: 3,
            xCm: 0,
            yCm: Math.round(rearWingY + halfD * 0.45),
            widthCm: 92,
            depthCm: 55,
            heightCm: 118,
            sillCm: 95,
            louverCount: 9,
          },
        );
      }
      if (!rightBlind) {
        acPockets.push(
          {
            id: 'ac_u2_right',
            facade: 'right',
            unitIndex: 2,
            xCm: baseWidthCm,
            yCm: Math.round(innerFrontY + halfD * 0.45),
            widthCm: 92,
            depthCm: 55,
            heightCm: 118,
            sillCm: 95,
            louverCount: 9,
          },
          {
            id: 'ac_u4_right',
            facade: 'right',
            unitIndex: 4,
            xCm: baseWidthCm,
            yCm: Math.round(rearWingY + halfD * 0.45),
            widthCm: 92,
            depthCm: 55,
            heightCm: 118,
            sillCm: 95,
            louverCount: 9,
          },
        );
      }
      // If both sides are blind, place front & back flanking AC pockets
      if (leftBlind && rightBlind) {
        acPockets.push(
          {
            id: 'ac_u1_front',
            facade: 'front',
            unitIndex: 1,
            xCm: core.xCm - 105,
            yCm: frontY,
            widthCm: 88,
            depthCm: 52,
            heightCm: 115,
            sillCm: 95,
            louverCount: 8,
          },
          {
            id: 'ac_u2_front',
            facade: 'front',
            unitIndex: 2,
            xCm: core.xCm + core.widthCm + 17,
            yCm: frontY,
            widthCm: 88,
            depthCm: 52,
            heightCm: 115,
            sillCm: 95,
            louverCount: 8,
          },
          {
            id: 'ac_u3_back',
            facade: 'back',
            unitIndex: 3,
            xCm: core.xCm - 105,
            yCm: baseDepthCm,
            widthCm: 88,
            depthCm: 52,
            heightCm: 115,
            sillCm: 95,
            louverCount: 8,
          },
          {
            id: 'ac_u4_back',
            facade: 'back',
            unitIndex: 4,
            xCm: core.xCm + core.widthCm + 17,
            yCm: baseDepthCm,
            widthCm: 88,
            depthCm: 52,
            heightCm: 115,
            sillCm: 95,
            louverCount: 8,
          },
        );
      }
    }
  }

  const interiorWalls = buildInteriorWallsWithDoors(rooms, core, baseWidthCm, frontY, baseDepthCm);
  return { rooms, interiorWalls, balconies, acPockets, windows };
}

function buildGroundFloorLayout(
  cfg: Required<ApartmentBuildingInput>,
  baseWidthCm: number,
  baseDepthCm: number,
  core: ApartmentCoreSpec,
): {
  groundRooms: ApartmentRoomRect[];
  groundOpenings: ApartmentFacadeWindowSpec[];
  canopy: ApartmentCanopySpec;
} {
  const groundRooms: ApartmentRoomRect[] = [];
  const groundOpenings: ApartmentFacadeWindowSpec[] = [];
  const extT = 22;

  // Lobby portal aligns cleanly with the central core (or rear-right core corridor in 1-unit mode)
  const lobbyW = Math.max(260, Math.min(360, core.widthCm - 16));
  const lobbyX =
    cfg.unitsPerFloor === 1
      ? Math.round(core.xCm + (core.widthCm - lobbyW) / 2)
      : Math.round((baseWidthCm - lobbyW) / 2);

  groundRooms.push(
    makeRoom(
      'g_lobby',
      0,
      'Ortak Alan',
      'Apartman Giriş Lobisi',
      'lobby',
      lobbyX,
      extT,
      lobbyW,
      Math.min(480, baseDepthCm - extT * 2),
    ),
  );

  // Entrance glass portal opening
  groundOpenings.push({
    id: 'g_lobby_portal',
    facade: 'front',
    kind: 'lobby_portal',
    xCm: lobbyX + 20,
    yCm: 0,
    widthCm: lobbyW - 40,
    heightCm: Math.min(285, cfg.groundFloorHeightCm - 55),
    sillCm: 0,
    panes: 3,
    hasFrenchGuardrail: false,
  });

  if (cfg.groundFloorMode === 'commercial_shops') {
    const leftAvailW = Math.max(0, lobbyX - extT - 20);
    const rightStartX = lobbyX + lobbyW + 20;
    const rightAvailW = Math.max(0, baseWidthCm - extT - rightStartX);
    const shopDepth = baseDepthCm - extT * 2;

    const shopZones: Array<{ x: number; w: number }> = [];
    if (cfg.shopCount === 1) {
      if (leftAvailW >= rightAvailW) shopZones.push({ x: extT, w: leftAvailW });
      else shopZones.push({ x: rightStartX, w: rightAvailW });
    } else if (cfg.shopCount === 2) {
      if (leftAvailW >= 240) shopZones.push({ x: extT, w: leftAvailW });
      if (rightAvailW >= 240) shopZones.push({ x: rightStartX, w: rightAvailW });
      if (shopZones.length < 2 && leftAvailW >= 480) {
        shopZones.length = 0;
        const half = Math.round((leftAvailW - 16) / 2);
        shopZones.push({ x: extT, w: half }, { x: extT + half + 16, w: half });
      }
    } else {
      const leftCount = Math.ceil(cfg.shopCount / 2);
      const rightCount = cfg.shopCount - leftCount;
      if (leftAvailW >= 240 && leftCount > 0) {
        const sw = Math.round((leftAvailW - 16 * (leftCount - 1)) / leftCount);
        for (let i = 0; i < leftCount; i++) {
          shopZones.push({ x: extT + i * (sw + 16), w: sw });
        }
      }
      if (rightAvailW >= 240 && rightCount > 0) {
        const sw = Math.round((rightAvailW - 16 * (rightCount - 1)) / rightCount);
        for (let i = 0; i < rightCount; i++) {
          shopZones.push({ x: rightStartX + i * (sw + 16), w: sw });
        }
      }
    }

    shopZones.forEach((zone, idx) => {
      groundRooms.push(
        makeRoom(
          `g_shop_${idx + 1}`,
          0,
          `Dükkan ${idx + 1}`,
          `Cadde Dükkanı ${idx + 1}`,
          'shop',
          zone.x,
          extT,
          zone.w,
          shopDepth,
        ),
      );
      const vitrinW = Math.max(180, zone.w - 40);
      groundOpenings.push({
        id: `g_shopfront_${idx + 1}`,
        facade: 'front',
        kind: 'shopfront',
        xCm: zone.x + 20,
        yCm: 0,
        widthCm: vitrinW,
        heightCm: Math.min(340, cfg.groundFloorHeightCm - 85),
        sillCm: 0,
        panes: Math.max(3, Math.round(vitrinW / 120)),
        hasFrenchGuardrail: false,
      });
    });
  } else if (cfg.groundFloorMode === 'lobby_apartments') {
    const leftW = lobbyX - extT - 18;
    const rightX = lobbyX + lobbyW + 18;
    const rightW = baseWidthCm - rightX - extT;
    if (leftW >= 320) {
      groundRooms.push(
        makeRoom(
          'g_apt_1',
          1,
          'Zemin Daire 1',
          'Zemin Kat Dairesi (Sol)',
          'living',
          extT,
          extT,
          leftW,
          baseDepthCm - extT * 2,
        ),
      );
      groundOpenings.push({
        id: 'g_win_left_1',
        facade: 'front',
        kind: 'standard_window',
        xCm: extT + 60,
        yCm: 0,
        widthCm: Math.min(260, leftW - 120),
        heightCm: 155,
        sillCm: 105,
        panes: 3,
        hasFrenchGuardrail: false,
      });
    }
    if (rightW >= 320) {
      groundRooms.push(
        makeRoom(
          'g_apt_2',
          2,
          'Zemin Daire 2',
          'Zemin Kat Dairesi (Sağ)',
          'living',
          rightX,
          extT,
          rightW,
          baseDepthCm - extT * 2,
        ),
      );
      groundOpenings.push({
        id: 'g_win_right_1',
        facade: 'front',
        kind: 'standard_window',
        xCm: rightX + 60,
        yCm: 0,
        widthCm: Math.min(260, rightW - 120),
        heightCm: 155,
        sillCm: 105,
        panes: 3,
        hasFrenchGuardrail: false,
      });
    }
  } else {
    groundRooms.push(
      makeRoom(
        'g_lounge_left',
        0,
        'Ortak Alan',
        'Lobi Bekleme & Güvenlik',
        'lobby',
        extT,
        extT,
        Math.max(240, lobbyX - extT - 16),
        baseDepthCm - extT * 2,
      ),
    );
  }

  // Ensure entrance canopy always keeps at least 26 cm clearance below 1st-floor cantilever soffit!
  const firstNormalSoffitZ = cfg.subasmanHeightCm + cfg.groundFloorHeightCm - cfg.slabThicknessCm;
  const idealCanopyZ =
    cfg.subasmanHeightCm + (cfg.groundFloorMode === 'commercial_shops' ? 305 : 265);
  const canopyElevation = Math.min(idealCanopyZ, firstNormalSoffitZ - 48);
  const canopyWidth = lobbyW + 90;

  const canopy: ApartmentCanopySpec = {
    enabled: cfg.hasEntranceCanopy,
    xCm: Math.round(lobbyX - 45),
    yCm: 0,
    widthCm: canopyWidth,
    projectionCm: 190,
    thicknessCm: 22,
    elevationCm: Math.max(cfg.subasmanHeightCm + 235, canopyElevation),
    ledCount: Math.max(3, Math.round(canopyWidth / 90)),
    streetNumberLabel: 'No: 24',
  };

  return { groundRooms, groundOpenings, canopy };
}

/**
 * Perimeter & core-corner structural reinforced-concrete column grid (avoids dropping columns into room centers!).
 */
function buildColumnGrid(
  baseWidthCm: number,
  baseDepthCm: number,
  core: ApartmentCoreSpec,
): ApartmentColumnPoint[] {
  const cols: ApartmentColumnPoint[] = [];
  const xStops = [30, Math.round(core.xCm), Math.round(core.xCm + core.widthCm), baseWidthCm - 30];
  const uniqueX = Array.from(new Set(xStops)).sort((a, b) => a - b);
  const refinedX: number[] = [];
  for (let i = 0; i < uniqueX.length; i++) {
    refinedX.push(uniqueX[i]);
    if (i < uniqueX.length - 1 && uniqueX[i + 1] - uniqueX[i] > 640) {
      refinedX.push(Math.round((uniqueX[i] + uniqueX[i + 1]) / 2));
    }
  }

  // Keep perimeter Y axes at front (30) and rear (baseDepthCm - 30) plus core back corner
  const yStops = [30, Math.min(baseDepthCm - 180, core.yCm + core.depthCm), baseDepthCm - 30];
  const uniqueY = Array.from(new Set(yStops)).sort((a, b) => a - b);

  let idx = 1;
  for (const x of refinedX) {
    for (const y of uniqueY) {
      // Skip interior mid-span column unless it sits on perimeter or core corners
      const onPerimeterX = x <= 40 || x >= baseWidthCm - 40;
      const onPerimeterY = y <= 40 || y >= baseDepthCm - 40;
      const onCoreCorner =
        (Math.abs(x - core.xCm) < 10 || Math.abs(x - (core.xCm + core.widthCm)) < 10) &&
        (Math.abs(y - core.yCm) < 50 || Math.abs(y - (core.yCm + core.depthCm)) < 50);
      if (onPerimeterX || onPerimeterY || onCoreCorner) {
        cols.push({
          id: `col_${idx++}`,
          xCm: x,
          yCm: y,
          widthCm: 40,
          depthCm: 50,
        });
      }
    }
  }
  return cols;
}

export function compileApartmentBuilding(rawInput: ApartmentBuildingInput): CompiledApartmentBuilding {
  const diagnostics: ApartmentDiagnostic[] = [];
  const { config: cfg, autoHealed } = resolveApartmentConfigWithHealing(rawInput);
  const palette = APARTMENT_FACADE_PALETTES[cfg.facadeStyle];

  if (
    rawInput.normalFloors !== undefined &&
    (Number(rawInput.normalFloors) < 1 || Number(rawInput.normalFloors) > 14)
  ) {
    diagnostics.push({
      severity: 'warning',
      code: 'NORMAL_FLOORS_CLAMPED',
      messageTr: `Normal kat sayısı ${cfg.normalFloors} olarak sınırlandı (1–14 arası desteklenir).`,
    });
  }
  if (
    rawInput.buildingConfiguration === 'normal_only' &&
    rawInput.basementFloors &&
    Number(rawInput.basementFloors) > 0
  ) {
    diagnostics.push({
      severity: 'warning',
      code: 'BASEMENT_IGNORED_NORMAL_ONLY',
      messageTr: '"Yalnızca Normal Katlar" kurgusunda bodrum kat sayısı 0 olarak ayarlandı.',
    });
  }
  if (cfg.groundFloorMode === 'commercial_shops' && cfg.groundFloorHeightCm < 350) {
    diagnostics.push({
      severity: 'warning',
      code: 'LOW_SHOP_CEILING',
      messageTr: `Dükkan zemin kat yüksekliği (${cfg.groundFloorHeightCm} cm) ticari vitrin standardı olan 350+ cm altındadır.`,
    });
  }
  if (cfg.normalFloorHeightCm - cfg.slabThicknessCm < 260) {
    diagnostics.push({
      severity: 'warning',
      code: 'LOW_CLEAR_HEIGHT',
      messageTr: `Net kat yüksekliği (${cfg.normalFloorHeightCm - cfg.slabThicknessCm} cm) 260 cm yönetmelik eşiğinin altındadır.`,
    });
  }

  const { baseWidthCm, baseDepthCm, core } = computeFootprintAndCore(cfg);
  const upperWidthCm = baseWidthCm;
  const upperDepthCm = baseDepthCm + cfg.cantileverDepthCm;
  const setbackDepthCm = cfg.hasSetbackTopFloor ? 220 : 0;

  const baseFootprintM2 = round2((baseWidthCm * baseDepthCm) / 10000);
  const upperFootprintM2 = round2((upperWidthCm * upperDepthCm) / 10000);
  const setbackFootprintM2 = round2(
    (upperWidthCm * Math.max(600, upperDepthCm - setbackDepthCm)) / 10000,
  );

  // Ordered vertical levels
  const levels: ApartmentStoryLevel[] = [];
  for (let b = cfg.basementFloors; b >= 1; b--) {
    const elev = -b * cfg.basementFloorHeightCm;
    levels.push({
      id: `B${b}`,
      index: -b,
      code: `-${b}.B`,
      nameTr:
        b === 1
          ? '1. Bodrum Kat (Otopark & Tesisat)'
          : `${b}. Bodrum Kat (Otopark & Sığınak)`,
      role: 'basement',
      elevationCm: elev,
      floorToFloorHeightCm: cfg.basementFloorHeightCm,
      clearHeightCm: cfg.basementFloorHeightCm - cfg.slabThicknessCm,
      slabThicknessCm: cfg.slabThicknessCm,
      hasCantilever: false,
      isSetbackFloor: false,
      setbackDepthCm: 0,
      unitCount: 0,
      shopCount: 0,
      grossAreaM2: baseFootprintM2,
    });
  }

  const groundUnitsCount =
    cfg.groundFloorMode === 'lobby_apartments' ? Math.min(2, cfg.unitsPerFloor) : 0;

  levels.push({
    id: 'Z',
    index: 0,
    code: 'Z',
    nameTr:
      cfg.groundFloorMode === 'commercial_shops'
        ? `Zemin Kat (${cfg.shopCount} Dükkan + Apartman Lobisi)`
        : cfg.groundFloorMode === 'lobby_only'
        ? 'Zemin Kat (Geniş Rezidans Lobisi)'
        : `Zemin Kat (Lobi + ${groundUnitsCount} Daire)`,
    role: cfg.groundFloorMode === 'commercial_shops' ? 'ground_shop' : 'ground_lobby',
    elevationCm: cfg.subasmanHeightCm,
    floorToFloorHeightCm: cfg.groundFloorHeightCm,
    clearHeightCm: cfg.groundFloorHeightCm - cfg.slabThicknessCm,
    slabThicknessCm: cfg.slabThicknessCm,
    hasCantilever: false,
    isSetbackFloor: false,
    setbackDepthCm: 0,
    unitCount: groundUnitsCount,
    shopCount: cfg.shopCount,
    grossAreaM2: baseFootprintM2,
  });

  let curZ = cfg.subasmanHeightCm + cfg.groundFloorHeightCm;
  for (let f = 1; f <= cfg.normalFloors; f++) {
    const isSetback = cfg.hasSetbackTopFloor && f === cfg.normalFloors;
    levels.push({
      id: `K${f}`,
      index: f,
      code: isSetback ? `${f}.ÇK` : `${f}.K`,
      nameTr: isSetback
        ? `${f}. Kat (Çekme Teras Katı · ${cfg.unitsPerFloor} × ${cfg.unitType})`
        : `${f}. Normal Kat (${cfg.unitsPerFloor} × ${cfg.unitType})`,
      role: 'normal',
      elevationCm: curZ,
      floorToFloorHeightCm: cfg.normalFloorHeightCm,
      clearHeightCm: cfg.normalFloorHeightCm - cfg.slabThicknessCm,
      slabThicknessCm: cfg.slabThicknessCm,
      hasCantilever: cfg.cantileverDepthCm > 0 && !isSetback,
      isSetbackFloor: isSetback,
      setbackDepthCm: isSetback ? setbackDepthCm : 0,
      unitCount: cfg.unitsPerFloor,
      shopCount: 0,
      grossAreaM2: isSetback ? setbackFootprintM2 : upperFootprintM2,
    });
    curZ += cfg.normalFloorHeightCm;
  }

  const roofSlabElevationCm = curZ;
  const penthouseHeightCm = cfg.hasRoofPenthouseCore ? 265 : 0;
  const setbackTerraceRectCm: ApartmentRectCm | null = cfg.hasSetbackTopFloor
    ? {
        xCm: 0,
        yCm: -cfg.cantileverDepthCm,
        widthCm: baseWidthCm,
        depthCm: setbackDepthCm,
      }
    : null;

  const roof: ApartmentRoofSpec = {
    slabElevationCm: roofSlabElevationCm,
    parapetHeightCm: cfg.parapetHeightCm,
    parapetThicknessCm: 22,
    copingOverhangCm: 4,
    hasPenthouseCore: cfg.hasRoofPenthouseCore,
    penthouseHeightCm,
    penthouseRectCm: {
      xCm: core.xCm,
      yCm: core.yCm,
      widthCm: core.widthCm,
      depthCm: core.depthCm,
    },
    mechanicalScreenRectCm: {
      xCm: Math.max(80, Math.round(baseWidthCm * 0.14)),
      yCm: Math.round(baseDepthCm * 0.52),
      widthCm: 280,
      depthCm: 190,
    },
    setbackTerraceRectCm,
  };

  const {
    rooms: typicalRooms,
    interiorWalls: typicalInteriorWalls,
    balconies,
    acPockets,
    windows: typicalWindows,
  } = buildTypicalFloorLayout(cfg, baseWidthCm, baseDepthCm, core);

  const { groundRooms, groundOpenings, canopy } = buildGroundFloorLayout(
    cfg,
    baseWidthCm,
    baseDepthCm,
    core,
  );
  const columns = buildColumnGrid(baseWidthCm, baseDepthCm, core);

  // Zero-Boolean slab cutouts for Elevator Shaft & U-Stairwell (NEVER slice slabs through stairs/elevator!)
  const slabCutoutRectsCm: ApartmentRectCm[] = [
    { ...core.elevatorShaftRectCm },
    { ...core.stairwellRectCm },
  ];
  const typicalSlabPiecesCm = subtractHolesFromRect(
    {
      xCm: 0,
      yCm: -cfg.cantileverDepthCm,
      widthCm: baseWidthCm,
      depthCm: baseDepthCm + cfg.cantileverDepthCm,
    },
    slabCutoutRectsCm,
  );
  const groundSlabPiecesCm = subtractHolesFromRect(
    { xCm: 0, yCm: 0, widthCm: baseWidthCm, depthCm: baseDepthCm },
    slabCutoutRectsCm,
  );

  // Basement parking ramp & kuranglez light wells (respecting Bitişik Nizam blind party walls!)
  const rightBlind = cfg.parcelOrder === 'attached_both' || cfg.parcelOrder === 'attached_right';
  const leftBlind = cfg.parcelOrder === 'attached_both' || cfg.parcelOrder === 'attached_left';
  const basementOpenings: ApartmentFacadeWindowSpec[] = [];

  const parkingRamp: ApartmentParkingRampSpec = {
    enabled: cfg.basementFloors > 0 && cfg.includeParkingRamp,
    facade: rightBlind ? 'front' : 'right',
    xCm: rightBlind ? baseWidthCm - 370 : baseWidthCm,
    yCm: rightBlind ? 0 : Math.round(baseDepthCm * 0.44),
    widthCm: 340,
    runLengthCm: 640,
    bottomElevationCm: -cfg.basementFloorHeightCm,
    doorHeightCm: 235,
  };

  if (cfg.basementFloors > 0) {
    if (parkingRamp.enabled) {
      basementOpenings.push({
        id: 'b1_garage_door',
        facade: parkingRamp.facade,
        kind: 'garage_door',
        xCm: parkingRamp.xCm,
        yCm: parkingRamp.yCm,
        widthCm: parkingRamp.widthCm,
        heightCm: parkingRamp.doorHeightCm,
        sillCm: 0,
        panes: 1,
        hasFrenchGuardrail: false,
      });
      if (rightBlind) {
        diagnostics.push({
          severity: 'info',
          code: 'RAMP_RELOCATED_FRONT',
          messageTr:
            'Sağ cephe bitişik nizam (sağır) olduğu için otopark rampası ön cephe sağ köşeye alındı.',
        });
      }
    }
    if (cfg.subasmanHeightCm >= 60) {
      basementOpenings.push(
        {
          id: 'b1_kuranglez_left',
          facade: 'front',
          kind: 'kuranglez',
          xCm: 130,
          yCm: 0,
          widthCm: 150,
          heightCm: 55,
          sillCm: 0,
          panes: 2,
          hasFrenchGuardrail: false,
        },
        {
          id: 'b1_kuranglez_right',
          facade: 'front',
          kind: 'kuranglez',
          xCm: baseWidthCm - 280,
          yCm: 0,
          widthCm: 150,
          heightCm: 55,
          sillCm: 0,
          panes: 2,
          hasFrenchGuardrail: false,
        },
      );
    }
  }

  // 6 Professional Architectural Cameras (Hero 3/4, Front Elevation, Entry Detail, Aerial Drone, Lobby Interior, Showcase Salon)
  const aboveGroundHeightCm =
    roofSlabElevationCm + cfg.parapetHeightCm + (cfg.hasRoofPenthouseCore ? 120 : 0);
  const midX = Math.round(baseWidthCm / 2);
  const heroDist = Math.round(Math.max(baseWidthCm, aboveGroundHeightCm) * 1.44);
  const showcaseLv =
    levels.find((l) => l.role === 'normal' && l.index === cfg.showcaseFloorIndex) ||
    levels.find((l) => l.role === 'normal')!;
  const sampleSalon = typicalRooms.find((r) => r.kind === 'living') || typicalRooms[0];
  const lobbyRoom = groundRooms.find((r) => r.kind === 'lobby') || groundRooms[0];
  const groundZ = cfg.subasmanHeightCm;

  const cameras: ApartmentCameraSpec[] = [
    {
      id: 'Cam_01_Cephe_Hero_3_4',
      labelTr: '3/4 Dış Cephe Hero (28mm · 2-Nokta)',
      locationCm: [
        Math.round(-baseWidthCm * 0.46),
        -heroDist,
        Math.round(Math.min(280, aboveGroundHeightCm * 0.16)),
      ],
      targetCm: [midX, Math.round(baseDepthCm * 0.25), Math.round(aboveGroundHeightCm * 0.46)],
      lensMm: 28,
      shiftY: 0.14,
      isInterior: false,
    },
    {
      id: 'Cam_02_On_Cephe_Simetri',
      labelTr: 'Ön Cephe Simetrik Görünüş (35mm)',
      locationCm: [midX, -Math.round(heroDist * 1.18), Math.round(aboveGroundHeightCm * 0.36)],
      targetCm: [midX, 0, Math.round(aboveGroundHeightCm * 0.45)],
      lensMm: 35,
      shiftY: 0.08,
      isInterior: false,
    },
    {
      id: 'Cam_03_Giris_ve_Vitrin',
      labelTr: 'Giriş Saçağı & Zemin Vitrin Detayı (24mm)',
      locationCm: [Math.round(canopy.xCm - 260), -680, 165],
      targetCm: [
        Math.round(canopy.xCm + canopy.widthCm * 0.5),
        40,
        Math.round(canopy.elevationCm * 0.68),
      ],
      lensMm: 24,
      shiftY: 0.06,
      isInterior: false,
    },
    {
      id: 'Cam_04_Drone_Kusbakisi',
      labelTr: 'Havadan Drone 3/4 Çatı & Teras (32mm)',
      locationCm: [
        Math.round(baseWidthCm * 1.48),
        -Math.round(heroDist * 0.95),
        Math.round(aboveGroundHeightCm * 1.42),
      ],
      targetCm: [midX, Math.round(baseDepthCm * 0.4), Math.round(aboveGroundHeightCm * 0.55)],
      lensMm: 32,
      shiftY: 0.0,
      isInterior: false,
    },
    {
      id: 'Cam_05_Zemin_Lobi_Ic',
      labelTr: 'Zemin Kat Apartman Lobisi İçi (22mm)',
      locationCm: [
        Math.round((lobbyRoom?.xCm ?? midX - 100) + (lobbyRoom?.widthCm ?? 260) * 0.5),
        60,
        groundZ + 155,
      ],
      targetCm: [
        Math.round((lobbyRoom?.xCm ?? midX - 100) + (lobbyRoom?.widthCm ?? 260) * 0.5),
        Math.min(baseDepthCm - 80, core.elevatorShaftRectCm.yCm + 60),
        groundZ + 150,
      ],
      lensMm: 22,
      shiftY: 0.02,
      isInterior: true,
    },
    {
      id: 'Cam_06_Ornek_Daire_Salon',
      labelTr: `${showcaseLv.index}. Kat Örnek Daire Salon İçi (24mm)`,
      locationCm: [
        Math.round((sampleSalon?.xCm ?? 120) + (sampleSalon?.widthCm ?? 400) * 0.8),
        Math.round((sampleSalon?.yCm ?? 100) + (sampleSalon?.depthCm ?? 400) * 0.82),
        showcaseLv.elevationCm + 148,
      ],
      targetCm: [
        Math.round((sampleSalon?.xCm ?? 120) + (sampleSalon?.widthCm ?? 400) * 0.35),
        -cfg.cantileverDepthCm - 60,
        showcaseLv.elevationCm + 138,
      ],
      lensMm: 24,
      shiftY: 0.02,
      isInterior: true,
    },
  ];

  // Build AI Furnishing Manifest (exact world-meter room coordinates for EVERY floor for 1-shot AI furnishing & Spatial QA!)
  const roomsByFloor: Record<string, ApartmentRoomWorldAnchorM[]> = {};
  const toAnchor = (lv: ApartmentStoryLevel, r: ApartmentRoomRect): ApartmentRoomWorldAnchorM => {
    const xMinM = round2(r.xCm / 100);
    const xMaxM = round2((r.xCm + r.widthCm) / 100);
    const yMinM = round2(r.yCm / 100);
    const yMaxM = round2((r.yCm + r.depthCm) / 100);
    const zFloorM = round2((lv.elevationCm + 2) / 100); // top of finished parquet/marble
    const zCeilingM = round2((lv.elevationCm + lv.clearHeightCm) / 100);
    return {
      roomId: `${lv.id}_${r.id}`,
      floorCode: lv.code,
      storyIndex: lv.index,
      unitIndex: r.unitIndex,
      unitLabel: r.unitLabel,
      nameTr: r.nameTr,
      kind: r.kind,
      xMinM,
      xMaxM,
      yMinM,
      yMaxM,
      zFloorM,
      zCeilingM,
      widthM: round2(r.widthCm / 100),
      depthM: round2(r.depthCm / 100),
      clearHeightM: round2((lv.clearHeightCm - 2) / 100),
      areaM2: r.areaM2,
      centerM: [
        round2((xMinM + xMaxM) / 2),
        round2((yMinM + yMaxM) / 2),
        zFloorM,
      ],
    };
  };

  for (const lv of levels) {
    if (lv.role === 'ground_shop' || lv.role === 'ground_lobby') {
      roomsByFloor[lv.id] = groundRooms.map((r) => toAnchor(lv, r));
    } else if (lv.role === 'normal') {
      roomsByFloor[lv.id] = typicalRooms.map((r) => toAnchor(lv, r));
    }
  }

  const aiFurnishingManifest: ApartmentAiFurnishingManifest = {
    coordinateSystem: 'world_meters_z_up',
    spatialQaCompatible: true,
    collectionRoot: `MK_Apartman_${cfg.projectName}`,
    showcaseFloorIndex: cfg.showcaseFloorIndex,
    recommendedCatalogQueries: {
      living: '/api/v1/assets?category=Oturma%20Grubu&limit=10',
      kitchen: '/api/v1/assets?category=Mutfak&limit=10',
      master_bedroom: '/api/v1/assets?category=Yatak%20Odas%C4%B1&limit=10',
      bathroom: '/api/v1/assets?category=Banyo&limit=10',
      lobby: '/api/v1/assets?category=Ayd%C4%B1nlatma&limit=10',
    },
    roomsByFloor,
  };

  // Automated Spatial Integrity Self-Audit (zero-cheat invariant check!)
  let roomOverlapCount = 0;
  for (let i = 0; i < typicalRooms.length; i++) {
    for (let j = i + 1; j < typicalRooms.length; j++) {
      if (rectsOverlap(typicalRooms[i], typicalRooms[j], 2)) {
        roomOverlapCount++;
      }
    }
  }

  let coreCollisionCount = 0;
  for (const r of typicalRooms) {
    if (rectsOverlap(r, core, 2)) {
      coreCollisionCount++;
    }
  }

  let partyWallViolations = 0;
  for (const w of typicalWindows) {
    if ((leftBlind && w.facade === 'left') || (rightBlind && w.facade === 'right')) {
      partyWallViolations++;
    }
  }
  for (const ac of acPockets) {
    if ((leftBlind && ac.facade === 'left') || (rightBlind && ac.facade === 'right')) {
      partyWallViolations++;
    }
  }

  const slabCutoutVerified = typicalSlabPiecesCm.every((p) =>
    slabCutoutRectsCm.every((h) => !rectsOverlap(p, h, 1)),
  );
  const blondelStairValid = core.blondelSumCm >= 58 && core.blondelSumCm <= 66;

  const spatialIntegrity: ApartmentSpatialIntegrity = {
    roomOverlapCount,
    coreCollisionCount,
    partyWallViolations,
    slabCutoutVerified,
    blondelStairValid,
    blondelSumCm: core.blondelSumCm,
    allChecksPassed:
      roomOverlapCount === 0 &&
      coreCollisionCount === 0 &&
      partyWallViolations === 0 &&
      slabCutoutVerified &&
      blondelStairValid,
  };

  if (!spatialIntegrity.allChecksPassed) {
    diagnostics.push({
      severity: 'error',
      code: 'SPATIAL_INTEGRITY_FAILED',
      messageTr: `Mekânsal bütünlük uyarısı: çakışma=${roomOverlapCount}, çekirdek=${coreCollisionCount}, sağır cephe=${partyWallViolations}.`,
    });
  }

  // Aggregate accurate architectural metrics
  const totalUnits = levels.reduce((sum, l) => sum + l.unitCount, 0);
  const totalShops = levels.reduce((sum, l) => sum + l.shopCount, 0);
  const grossBuildingAreaM2 = round2(levels.reduce((sum, l) => sum + l.grossAreaM2, 0));
  const unit1Rooms = typicalRooms.filter((r) => r.unitIndex === 1);
  const typicalUnitNetAreaM2 = round2(unit1Rooms.reduce((sum, r) => sum + r.areaM2, 0));
  const groundShopAreaM2 = round2(
    groundRooms.filter((r) => r.kind === 'shop').reduce((sum, r) => sum + r.areaM2, 0),
  );
  const basementAreaM2 = round2(
    levels.filter((l) => l.role === 'basement').reduce((sum, l) => sum + l.grossAreaM2, 0),
  );

  const openBalconiesPerFloor = balconies.filter((b) => b.kind === 'open_balcony').length;
  const frenchBalconiesPerFloor = balconies.filter((b) => b.kind === 'french_balcony').length;
  const normalNonSetbackCount = cfg.hasSetbackTopFloor ? cfg.normalFloors - 1 : cfg.normalFloors;
  const openBalconyCount = openBalconiesPerFloor * normalNonSetbackCount;
  const frenchBalconyCount = frenchBalconiesPerFloor * cfg.normalFloors;
  const acPocketCount = acPockets.length * cfg.normalFloors;
  const interiorDoorCountPerFloor = typicalInteriorWalls.reduce((sum, w) => sum + w.doors.length, 0);

  const frontWindowAreaCm2 =
    typicalWindows
      .filter((w) => w.facade === 'front')
      .reduce((sum, w) => sum + w.widthCm * w.heightCm, 0) *
      cfg.normalFloors +
    groundOpenings
      .filter((w) => w.facade === 'front')
      .reduce((sum, w) => sum + w.widthCm * w.heightCm, 0);
  const totalFrontFacadeAreaCm2 = Math.max(1, baseWidthCm * roofSlabElevationCm);
  const facadeGlazingRatioPct = Math.round(
    clampNum((frontWindowAreaCm2 / totalFrontFacadeAreaCm2) * 100, 12, 72),
  );

  const belowGroundDepthM = round2((cfg.basementFloors * cfg.basementFloorHeightCm) / 100);
  const aboveGroundHeightM = round2(
    (roofSlabElevationCm + cfg.parapetHeightCm + penthouseHeightCm) / 100,
  );

  const exposedFacades: Array<'front' | 'back' | 'left' | 'right'> = ['front', 'back'];
  const blindPartyWalls: Array<'left' | 'right'> = [];
  if (leftBlind) blindPartyWalls.push('left');
  else exposedFacades.push('left');
  if (rightBlind) blindPartyWalls.push('right');
  else exposedFacades.push('right');

  const referencedMaterialIds = Array.from(
    new Set([
      palette.primaryWallId,
      palette.claddingStoneOrPanelId,
      palette.accentCompositeId,
      palette.windowFrameId,
      palette.canopySoffitId,
      palette.lobbyMarbleId,
      palette.apartmentFloorId,
      palette.interiorWallId,
      palette.balconyFloorId,
      palette.roofSlabId,
      palette.copingId,
      palette.basementConcreteId,
      'tr-proc-fircali-inox-celik',
      'tr-pbr-marmara-beyaz-mermer',
    ]),
  );

  return {
    valid: diagnostics.every((d) => d.severity !== 'error'),
    projectName: cfg.projectName,
    config: cfg,
    palette,
    levels,
    core,
    typicalSlabPiecesCm,
    groundSlabPiecesCm,
    slabCutoutRectsCm,
    columns,
    typicalRooms,
    typicalInteriorWalls,
    groundRooms,
    balconies,
    acPockets,
    typicalWindows,
    groundOpenings,
    basementOpenings,
    parkingRamp,
    canopy,
    roof,
    cameras,
    aiFurnishingManifest,
    spatialIntegrity,
    autoHealed,
    diagnostics,
    metrics: {
      totalFloorCount: levels.length,
      basementFloorCount: cfg.basementFloors,
      normalFloorCount: cfg.normalFloors,
      hasGroundShops: cfg.groundFloorMode === 'commercial_shops',
      hasSetbackTopFloor: cfg.hasSetbackTopFloor,
      totalUnits,
      totalShops,
      footprintWidthCm: baseWidthCm,
      footprintDepthCm: baseDepthCm,
      upperFloorWidthCm: upperWidthCm,
      upperFloorDepthCm: upperDepthCm,
      aboveGroundHeightM,
      belowGroundDepthM,
      totalVerticalSpanM: round2(aboveGroundHeightM + belowGroundDepthM),
      grossBuildingAreaM2,
      typicalUnitNetAreaM2,
      groundShopAreaM2,
      basementAreaM2,
      openBalconyCount,
      frenchBalconyCount,
      acPocketCount,
      interiorDoorCountPerFloor,
      columnCountPerFloor: columns.length,
      facadeWindowCount: typicalWindows.length * cfg.normalFloors + groundOpenings.length,
      facadeGlazingRatioPct,
      exposedFacades,
      blindPartyWalls,
      referencedMaterialIds,
    },
  };
}

export function generateApartmentAiSystemPrompt(origin: string): string {
  return `# MimarKatalog — Çok Katlı Türk Apartmanı Üreticisi v2.0 (AI & Blender 5.3 Protokolü)

Tek parsel Türk apartmanı (bodrum + normal katlar, bodrum + dükkan + normal katlar veya yalnızca normal katlar) üretirken ham bpy kodu yazma!
Aşağıdaki JSON şemasını \`POST ${origin}/api/v1/apartment/compile?format=python\` ucuna gönder; sistem sıfır çakışmalı, asansör/merdiven döşeme boşluklu, geçilebilir iç kapılı, ayrık/bitişik nizam uyumlu, 6 kameralı (+ opsiyonel 8 sn video flyby) Blender 5.3 Python betiğini üretir.

## 1. Dikey Kurgu (\`buildingConfiguration\`) & Nizam (\`parcelOrder\`)
- \`buildingConfiguration\`: \`"basement_shop_normal"\` | \`"basement_normal"\` | \`"normal_only"\`
- \`parcelOrder\`: \`"detached"\` (Ayrık Nizam — 4 cephe açık) | \`"attached_both"\` (Bitişik Nizam — iki yan sağır) | \`"attached_left"\` | \`"attached_right"\`
- \`lightingMood\`: \`"daylight_istanbul"\` | \`"golden_hour"\` | \`"twilight_blue_hour"\` | \`"overcast_studio"\`
- \`hasSetbackTopFloor\`: \`true\` yapılırsa son kat 220 cm geri çekilerek Türk tipi **Çekme Teras Katı** (+ pergola & cam korkuluk) üretilir.
- \`includeVideoCameraPath\`: \`true\` yapılırsa 240 karelik (8 sn @ 30fps) dış cephe mimari showcase video kamerası (\`Cam_Video_Mimari_Tur\`) eklenir.

## 2. Örnek İstek JSON'u
\`\`\`json
{
  "projectName": "Bagdat_Caddesi_3plus1_Apartman",
  "buildingConfiguration": "basement_shop_normal",
  "parcelOrder": "detached",
  "basementFloors": 1,
  "groundFloorHeightCm": 430,
  "shopCount": 2,
  "normalFloors": 5,
  "normalFloorHeightCm": 300,
  "unitType": "3+1",
  "unitsPerFloor": 2,
  "cantileverDepthCm": 120,
  "balconyDepthCm": 165,
  "hasSetbackTopFloor": false,
  "showcaseFloorIndex": 1,
  "lightingMood": "golden_hour",
  "includeVideoCameraPath": true,
  "facadeStyle": "modern_traverten_antrasit",
  "railingStyle": "glass_aluminum"
}
\`\`\`

## 3. İç Mekan Mobilya Yerleşimi & Spatial QA Akışı (AI İçin)
1. Önce \`POST ${origin}/api/v1/apartment/validate\` çağır; dönen \`aiFurnishingManifest.roomsByFloor\` içinde her kattaki her odanın dünya metre koordinatları (\`xMinM, xMaxM, yMinM, yMaxM, zFloorM, zCeilingM\`) hazırdır.
2. \`POST ${origin}/api/v1/apartment/compile?format=python\` betiğini Blender 5.3'te çalıştır (tekrar çalıştırıldığında eski apartman koleksiyonunu otomatik temizler — sıfır kopya çakışması).
3. \`showcaseFloorIndex\` katındaki daire (süpürgelik + perde havuzu + 3000K LED asma tavanlı) içine MimarKatalog 1,006 mobilya kataloğundan asset yerleştir ve \`POST ${origin}/api/v1/spatial-qa/script\` ile otomatik mekânsal denetim yap.`;
}
