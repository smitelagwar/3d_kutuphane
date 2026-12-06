/**
 * MimarKatalog — JSON Kat Planı → 3D Yapı Kabuğu Derleyicisi v2.0 (Blender 5.3)
 *
 * Production-grade parametric architectural shell compiler for AI & Blender 5.3:
 *  - Single-story AND multi-story buildings (duplex villas, apartment blocks)
 *  - Automatic room-only wall synthesis + AI Auto-Heal (endpoint snap, opening clamp, fuzzy PBR resolution)
 *  - Per-room wall face splitting (shared walls automatically receive each room's PBR material)
 *  - Concave room & stairwell/gallery slab-void triangulation (ear-clipping with holes)
 *  - Illuminated recessed wall niches, doorway floor thresholds, columns, staircases, balconies & roof parapets
 *  - Auto-broken classic or shadow-gap baseboards, hidden curtain pelmets, dropped ceiling + 3000K LED + spotlights
 *  - Smart per-room 2-point interior cameras + 3/4 exterior hero camera + 1:1 metric UV for all 206 PBR shaders
 */

import { TURKISH_PBR_MATERIALS, type PbrMaterialAsset } from './pbrMaterialLibrary.ts';
import {
  clampNum,
  dist2,
  ensureCcwPolygon,
  mergeIntervals,
  minDistanceToPolygonBoundary,
  offsetPolygonInward,
  pointInPolygon,
  pointToSegmentDistCm,
  polygonInteriorPointCm,
  round2,
  signedPolygonAreaCm2,
  subtractFromBaseIntervals,
  synthesizeWallsFromRooms,
  triangulatePolygonWithHoles,
  type Vec2Cm,
} from './floorplanGeometry.ts';
import {
  DEFAULT_FLOORPLAN_DEFAULTS,
  SHELL_BUILD_JSON_END,
  SHELL_BUILD_JSON_START,
  type CardinalEdge,
  type CompiledBalcony,
  type CompiledBalconyRailingEdge,
  type CompiledBaseboardRun,
  type CompiledCameraSpec,
  type CompiledColumn,
  type CompiledCurtainPelmetRun,
  type CompiledDroppedCeiling,
  type CompiledFloorplan,
  type CompiledOpening,
  type CompiledRoom,
  type CompiledSlabVoid,
  type CompiledStair,
  type CompiledStairStep,
  type CompiledStory,
  type CompiledWall,
  type CompiledWallBox,
  type FloorplanDefaultsInput,
  type FloorplanDiagnostic,
  type FloorplanHealResult,
  type FloorplanOpeningInput,
  type FloorplanRoomInput,
  type FloorplanSchemaInput,
  type FloorplanStairInput,
  type FloorplanStoryInput,
  type FloorplanWallInput,
  type HingeSide,
  type OpeningKind,
  type ResolvedFloorplanDefaults,
  type SwingSide,
  type WallKind,
} from './floorplanTypes.ts';
import { FLOORPLAN_PRESETS } from './floorplanPresets.ts';
import { generateBlender53ShellScript } from './floorplanBlenderScript.ts';

export * from './floorplanTypes.ts';
export { FLOORPLAN_PRESETS, generateBlender53ShellScript };
export { triangulatePolygonWithHoles, synthesizeWallsFromRooms, polygonInteriorPointCm };

const PBR_BY_ID = new Map<string, PbrMaterialAsset>(
  TURKISH_PBR_MATERIALS.map((m) => [m.id, m]),
);

export function findPbrMaterialById(id: string | undefined): PbrMaterialAsset | undefined {
  if (!id) return undefined;
  return PBR_BY_ID.get(id);
}

/**
 * Resolves common AI-guessed material keywords (e.g. "traverten", "oak", "marble", "concrete")
 * to exact MimarKatalog 206 PBR material IDs.
 */
export function resolveFuzzyPbrMaterialId(rawId: string | undefined, fallbackId: string): string {
  if (!rawId) return fallbackId;
  const trimmed = rawId.trim();
  if (PBR_BY_ID.has(trimmed)) return trimmed;
  const low = trimmed.toLowerCase();
  if (/travert|limestone/.test(low)) return 'tr-proc-denizli-damarli-traverten';
  if (/mermer|marble|calacatta|marmara/.test(low)) return 'tr-pbr-marmara-beyaz-mermer';
  if (/chevron|balik|herringbone|parke|parquet|oak|mese|meşe/.test(low)) return 'tr-pbr-baliksirti-mese-parke';
  if (/ceviz|walnut|wood|ahsap|ahşap/.test(low)) return 'tr-pbr-amerikan-ceviz-kaplama';
  if (/beton|concrete|brut|brüt/.test(low)) return 'tr-pbr-brut-mimari-beton';
  if (/tas|taş|stone|bodrum|alacati/.test(low)) return 'tr-pbr-bodrum-kesme-tas';
  if (/kasmir|kaşmir|limewash|kirec|kireç|beige|bej/.test(low)) return 'tr-pbr-kasmir-kirec-boya';
  if (/siva|sıva|plaster|stucco|wabi/.test(low)) return 'tr-pbr-wabisabi-villa-siva';
  if (/beyaz|white|alci|alçı/.test(low)) return 'tr-pbr-mat-beyaz-alci-siva';
  if (/siyah|black|ral9005|antrasit|metal|alum/.test(low)) return 'tr-proc-mat-siyah-ral9005';
  if (/bronz|bronze|brass|pirinc|pirinç/.test(low)) return 'tr-proc-saten-antik-bronz';
  if (/lake|lacquer|boiserie/.test(low)) return 'tr-proc-boiserie-satin-lacquer';
  return fallbackId;
}

function resolveDefaults(input?: FloorplanDefaultsInput): ResolvedFloorplanDefaults {
  const d = input ?? {};
  return {
    exteriorWallThicknessCm: clampNum(Number(d.exteriorWallThicknessCm ?? DEFAULT_FLOORPLAN_DEFAULTS.exteriorWallThicknessCm), 8, 60),
    interiorWallThicknessCm: clampNum(Number(d.interiorWallThicknessCm ?? DEFAULT_FLOORPLAN_DEFAULTS.interiorWallThicknessCm), 6, 40),
    wetWallThicknessCm: clampNum(Number(d.wetWallThicknessCm ?? DEFAULT_FLOORPLAN_DEFAULTS.wetWallThicknessCm), 8, 40),
    baseboard: {
      ...DEFAULT_FLOORPLAN_DEFAULTS.baseboard,
      ...(d.baseboard ?? {}),
      style: d.baseboard?.style === 'shadow_gap' ? 'shadow_gap' : 'classic',
      heightCm: clampNum(Number(d.baseboard?.heightCm ?? DEFAULT_FLOORPLAN_DEFAULTS.baseboard.heightCm), 4, 25),
      thicknessCm: clampNum(Number(d.baseboard?.thicknessCm ?? DEFAULT_FLOORPLAN_DEFAULTS.baseboard.thicknessCm), 0.8, 4),
    },
    droppedCeiling: {
      ...DEFAULT_FLOORPLAN_DEFAULTS.droppedCeiling,
      ...(d.droppedCeiling ?? {}),
      dropCm: clampNum(Number(d.droppedCeiling?.dropCm ?? DEFAULT_FLOORPLAN_DEFAULTS.droppedCeiling.dropCm), 8, 45),
      bandWidthCm: clampNum(Number(d.droppedCeiling?.bandWidthCm ?? DEFAULT_FLOORPLAN_DEFAULTS.droppedCeiling.bandWidthCm), 20, 120),
      coveLipCm: clampNum(Number(d.droppedCeiling?.coveLipCm ?? DEFAULT_FLOORPLAN_DEFAULTS.droppedCeiling.coveLipCm), 2, 10),
      ledKelvin: clampNum(Number(d.droppedCeiling?.ledKelvin ?? DEFAULT_FLOORPLAN_DEFAULTS.droppedCeiling.ledKelvin), 2200, 6500),
      ledStrength: clampNum(Number(d.droppedCeiling?.ledStrength ?? DEFAULT_FLOORPLAN_DEFAULTS.droppedCeiling.ledStrength), 1, 60),
      spotLightsEnabled: d.droppedCeiling?.spotLightsEnabled ?? DEFAULT_FLOORPLAN_DEFAULTS.droppedCeiling.spotLightsEnabled,
      spotSpacingCm: clampNum(Number(d.droppedCeiling?.spotSpacingCm ?? DEFAULT_FLOORPLAN_DEFAULTS.droppedCeiling.spotSpacingCm), 80, 300),
      spotPowerW: clampNum(Number(d.droppedCeiling?.spotPowerW ?? DEFAULT_FLOORPLAN_DEFAULTS.droppedCeiling.spotPowerW), 2, 40),
    },
    curtainPelmet: {
      ...DEFAULT_FLOORPLAN_DEFAULTS.curtainPelmet,
      ...(d.curtainPelmet ?? {}),
      depthCm: clampNum(Number(d.curtainPelmet?.depthCm ?? DEFAULT_FLOORPLAN_DEFAULTS.curtainPelmet.depthCm), 10, 35),
      heightCm: clampNum(Number(d.curtainPelmet?.heightCm ?? DEFAULT_FLOORPLAN_DEFAULTS.curtainPelmet.heightCm), 10, 35),
    },
    doorTrim: {
      ...DEFAULT_FLOORPLAN_DEFAULTS.doorTrim,
      ...(d.doorTrim ?? {}),
    },
    windowTrim: {
      ...DEFAULT_FLOORPLAN_DEFAULTS.windowTrim,
      ...(d.windowTrim ?? {}),
    },
    roof: {
      ...DEFAULT_FLOORPLAN_DEFAULTS.roof,
      ...(d.roof ?? {}),
      parapetHeightCm: clampNum(Number(d.roof?.parapetHeightCm ?? DEFAULT_FLOORPLAN_DEFAULTS.roof.parapetHeightCm), 20, 160),
      parapetThicknessCm: clampNum(Number(d.roof?.parapetThicknessCm ?? DEFAULT_FLOORPLAN_DEFAULTS.roof.parapetThicknessCm), 12, 40),
      copingOverhangCm: clampNum(Number(d.roof?.copingOverhangCm ?? DEFAULT_FLOORPLAN_DEFAULTS.roof.copingOverhangCm), 1, 10),
    },
    materials: {
      ...DEFAULT_FLOORPLAN_DEFAULTS.materials,
      ...(d.materials ?? {}),
    },
    microBevelMm: clampNum(Number(d.microBevelMm ?? DEFAULT_FLOORPLAN_DEFAULTS.microBevelMm), 0, 5),
    addStarterCamera: d.addStarterCamera ?? DEFAULT_FLOORPLAN_DEFAULTS.addStarterCamera,
    generateRoomCameras: d.generateRoomCameras ?? DEFAULT_FLOORPLAN_DEFAULTS.generateRoomCameras,
    generateExteriorCamera: d.generateExteriorCamera ?? DEFAULT_FLOORPLAN_DEFAULTS.generateExteriorCamera,
    configureSunSky: d.configureSunSky ?? DEFAULT_FLOORPLAN_DEFAULTS.configureSunSky,
    pbrResolution: d.pbrResolution ?? DEFAULT_FLOORPLAN_DEFAULTS.pbrResolution,
  };
}

function rectOrPolyToCcw(rectCm?: { x: number; y: number; width: number; depth: number }, polygonCm?: Vec2Cm[]): Vec2Cm[] {
  if (Array.isArray(polygonCm) && polygonCm.length >= 3) {
    return ensureCcwPolygon(polygonCm.map((p) => [Number(p[0]), Number(p[1])]));
  }
  if (rectCm && rectCm.width > 5 && rectCm.depth > 5) {
    const { x, y, width, depth } = rectCm;
    return ensureCcwPolygon([
      [x, y],
      [x + width, y],
      [x + width, y + depth],
      [x, y + depth],
    ]);
  }
  return [];
}

function wallPriority(kind: WallKind, tangent: Vec2Cm, idx: number): number {
  const kindWeight = kind === 'exterior' ? 1000 : kind === 'wet' ? 500 : 100;
  const orientWeight = Math.abs(tangent[0]) >= Math.abs(tangent[1]) ? 50 : 0;
  return kindWeight + orientWeight - idx * 0.01;
}

// ============================================================================
// JSON PARSER (SUPPORTS SINGLE-STORY, MULTI-STORY, AND ROOM-ONLY JSON!)
// ============================================================================

export function parseFloorplanJson(raw: string): { plan: FloorplanSchemaInput | null; error: string | null } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { plan: null, error: 'JSON kat planı boş olamaz.' };
  }
  let cleaned = trimmed;
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) cleaned = fenced[1].trim();
  try {
    const parsed = JSON.parse(cleaned) as FloorplanSchemaInput;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { plan: null, error: 'Kök JSON bir nesne ({ ... }) olmalıdır.' };
    }
    const hasStories = Array.isArray(parsed.stories) && parsed.stories.length > 0;
    const hasRooms = Array.isArray(parsed.rooms) && parsed.rooms.length > 0;
    if (!hasStories && !hasRooms) {
      return {
        plan: null,
        error: 'Kat planında en az 1 oda (`rooms`) veya en az 1 kat (`stories`) bulunmalıdır.',
      };
    }
    return { plan: parsed, error: null };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Geçersiz JSON sözdizimi.';
    return { plan: null, error: `JSON ayrıştırma hatası: ${msg}` };
  }
}

// ============================================================================
// AI AUTO-HEAL ENGINE (REPAIRS MESSY AI JSON IN ONE PASS!)
// ============================================================================

export function healFloorplanInput(input: FloorplanSchemaInput): FloorplanHealResult {
  const plan = JSON.parse(JSON.stringify(input)) as FloorplanSchemaInput;
  const fixesApplied: string[] = [];
  const defaults = resolveDefaults(plan.defaults);

  // Normalize unknown material names in defaults.materials
  if (plan.defaults?.materials) {
    const mMap = plan.defaults.materials as Record<string, string | undefined>;
    const defMap = DEFAULT_FLOORPLAN_DEFAULTS.materials as unknown as Record<string, string>;
    for (const k of Object.keys(mMap)) {
      const val = mMap[k];
      if (val && !PBR_BY_ID.has(val)) {
        const mapped = resolveFuzzyPbrMaterialId(val, defMap[k] || 'tr-pbr-kasmir-kirec-boya');
        mMap[k] = mapped;
        fixesApplied.push(`Bilinmeyen PBR "${val}" → "${mapped}" olarak eşleştirildi.`);
      }
    }
  }

  const healStory = (
    rooms: FloorplanRoomInput[],
    walls: FloorplanWallInput[] | undefined,
    ceilingH: number,
    storyLabel: string,
  ): FloorplanWallInput[] => {
    const safeH = clampNum(Number(ceilingH || 290), 210, 650);
    // Normalize common AI shorthand keys & fuzzy-fix room materials
    for (const r of rooms) {
      const rAny = r as unknown as Record<string, unknown>;
      if (!r.polygonCm && Array.isArray(rAny.polygon)) {
        r.polygonCm = rAny.polygon as Vec2Cm[];
        delete rAny.polygon;
        fixesApplied.push(`[${storyLabel}] "${r.name || r.id}" için "polygon" alanı "polygonCm" olarak normalize edildi.`);
      }
      if (!r.rectCm && rAny.rect && typeof rAny.rect === 'object') {
        r.rectCm = rAny.rect as FloorplanRoomInput['rectCm'];
        delete rAny.rect;
        fixesApplied.push(`[${storyLabel}] "${r.name || r.id}" için "rect" alanı "rectCm" olarak normalize edildi.`);
      }
      if (r.floorMaterialId && !PBR_BY_ID.has(r.floorMaterialId)) {
        const mapped = resolveFuzzyPbrMaterialId(r.floorMaterialId, defaults.materials.floorId);
        fixesApplied.push(`[${storyLabel}] "${r.name}" zemin malzemesi "${r.floorMaterialId}" → "${mapped}" düzeltildi.`);
        r.floorMaterialId = mapped;
      }
      if (r.wallMaterialId && !PBR_BY_ID.has(r.wallMaterialId)) {
        const mapped = resolveFuzzyPbrMaterialId(r.wallMaterialId, defaults.materials.interiorWallId);
        fixesApplied.push(`[${storyLabel}] "${r.name}" duvar malzemesi "${r.wallMaterialId}" → "${mapped}" düzeltildi.`);
        r.wallMaterialId = mapped;
      }
    }

    let nextWalls = Array.isArray(walls) ? walls : [];
    for (const w of nextWalls) {
      const wAny = w as unknown as Record<string, unknown>;
      if (!w.startCm && Array.isArray(wAny.start)) {
        w.startCm = wAny.start as Vec2Cm;
        delete wAny.start;
        fixesApplied.push(`[${storyLabel}] Duvar "${w.id}" için "start" → "startCm" normalize edildi.`);
      }
      if (!w.endCm && Array.isArray(wAny.end)) {
        w.endCm = wAny.end as Vec2Cm;
        delete wAny.end;
        fixesApplied.push(`[${storyLabel}] Duvar "${w.id}" için "end" → "endCm" normalize edildi.`);
      }
    }

    // 1. Auto-synthesize walls if omitted
    if (nextWalls.length === 0 && rooms.length > 0) {
      const synthRefs = rooms
        .map((r, i) => ({
          id: r.id || `room-${i + 1}`,
          name: r.name || `Oda ${i + 1}`,
          polygonCm: rectOrPolyToCcw(r.rectCm, r.polygonCm),
        }))
        .filter((x) => x.polygonCm.length >= 3);
      const { walls: synthesized, insetRoomPolygons } = synthesizeWallsFromRooms(
        synthRefs,
        defaults.exteriorWallThicknessCm,
        defaults.interiorWallThicknessCm,
        defaults.wetWallThicknessCm,
      );
      nextWalls = synthesized.map((sw) => ({ ...sw, openings: [] }));
      for (const r of rooms) {
        const inset = insetRoomPolygons.get(r.id);
        if (inset) {
          r.polygonCm = inset;
          delete r.rectCm;
        }
      }
      fixesApplied.push(`[${storyLabel}] Eksik duvar dizisi ${nextWalls.length} duvar olarak odalardan otomatik üretildi.`);
    }

    // 2. Drop degenerate walls (< 15 cm)
    const beforeCount = nextWalls.length;
    nextWalls = nextWalls.filter((w) => dist2(w.startCm, w.endCm) >= 15);
    if (nextWalls.length < beforeCount) {
      fixesApplied.push(`[${storyLabel}] ${beforeCount - nextWalls.length} adet geçersiz (<15 cm) duvar temizlendi.`);
    }

    // 3. Snap near-coincident wall endpoints within 3.5 cm (kills AI rounding drift!)
    const canonicalPts: Vec2Cm[] = [];
    const snapPt = (pt: Vec2Cm): Vec2Cm => {
      for (const c of canonicalPts) {
        if (dist2(c, pt) <= 3.5 && dist2(c, pt) > 0.01) {
          fixesApplied.push(`[${storyLabel}] Duvar köşe sapması (${round2(pt[0])}, ${round2(pt[1])}) → (${c[0]}, ${c[1]}) cm hizalandı.`);
          return [c[0], c[1]];
        }
      }
      const rounded: Vec2Cm = [round2(pt[0]), round2(pt[1])];
      canonicalPts.push(rounded);
      return rounded;
    };
    for (const w of nextWalls) {
      w.startCm = snapPt(w.startCm);
      w.endCm = snapPt(w.endCm);
    }

    // 4. Heal openings (bounds, height, sill, overlap)
    for (const w of nextWalls) {
      if (!Array.isArray(w.openings) || w.openings.length === 0) continue;
      const wLen = dist2(w.startCm, w.endCm);
      const wH = clampNum(Number(w.heightCm ?? safeH), 100, 650);
      w.openings.sort((a, b) => Number(a.offsetCm) - Number(b.offsetCm));

      let prevEnd = 12;
      for (const op of w.openings) {
        if ((op.kind === 'door' || op.kind === 'sliding_door' || op.kind === 'archway') && Number(op.sillCm ?? 0) > 0) {
          fixesApplied.push(`[${storyLabel}] "${op.id}" kapı parapeti 0 cm zemin kotuna çekildi.`);
          op.sillCm = 0;
        }
        const sill = Math.max(0, Number(op.sillCm ?? (op.kind === 'window' ? 90 : 0)));
        if (sill + Number(op.heightCm) > wH - 5) {
          const newH = Math.max(45, round2(wH - sill - 10));
          fixesApplied.push(`[${storyLabel}] "${op.id}" yüksekliği tavanı aştığı için ${op.heightCm} → ${newH} cm kırpıldı.`);
          op.heightCm = newH;
        }
        const minOff = Math.max(12, prevEnd + 4);
        const maxOff = Math.max(minOff, wLen - Number(op.widthCm) - 12);
        if (Number(op.offsetCm) < minOff || Number(op.offsetCm) + Number(op.widthCm) > wLen - 8) {
          const clamped = round2(clampNum(Number(op.offsetCm), minOff, maxOff));
          if (Math.abs(clamped - Number(op.offsetCm)) > 0.2) {
            fixesApplied.push(`[${storyLabel}] "${op.id}" duvar konumu ${op.offsetCm} → ${clamped} cm güvenli aralığa alındı.`);
            op.offsetCm = clamped;
          }
        }
        prevEnd = Number(op.offsetCm) + Number(op.widthCm);
      }
    }

    return nextWalls;
  };

  if (Array.isArray(plan.stories) && plan.stories.length > 0) {
    for (const st of plan.stories) {
      st.walls = healStory(st.rooms ?? [], st.walls, st.ceilingHeightCm ?? 290, st.name || `Kat ${st.storyIndex}`);
    }
  } else {
    plan.walls = healStory(plan.rooms ?? [], plan.walls, plan.ceilingHeightCm ?? 290, 'Zemin Kat');
  }

  return {
    healedPlan: plan,
    fixesApplied,
    hadChanges: fixesApplied.length > 0,
  };
}

// ============================================================================
// PARAMETRIC STAIRCASE SOLVER (STRAIGHT / L-SHAPED / U-SHAPED)
// ============================================================================

function compileStaircase(
  st: FloorplanStairInput,
  storyIndex: number,
  defaultRiseCm: number,
  defaultTreadMatId: string,
): CompiledStair {
  const kind = st.kind === 'l_shaped' || st.kind === 'u_shaped' ? st.kind : 'straight';
  const widthCm = clampNum(Number(st.widthCm || 105), 75, 220);
  const runLengthCm = clampNum(Number(st.runLengthCm || 310), 160, 700);
  const totalRiseCm = clampNum(Number(st.totalRiseCm || defaultRiseCm), 180, 600);
  const dirDeg = Number(st.directionDeg ?? 0);
  const dirRad = (dirDeg * Math.PI) / 180;
  const turnDirection = st.turnDirection === 'right' ? 'right' : 'left';
  const turnSign = turnDirection === 'left' ? 1 : -1;

  // Ergonomic Blondel stair rule: target ~18.5 cm riser for residential villas/duplexes
  const stepCount = clampNum(Math.round(totalRiseCm / 18.5), 8, 24);
  const riserHeightCm = round2(totalRiseCm / stepCount);

  const tx0 = Math.cos(dirRad);
  const ty0 = Math.sin(dirRad);
  const nx0 = -ty0;
  const ny0 = tx0;

  const steps: CompiledStairStep[] = [];
  const ptsForBounds: Vec2Cm[] = [];

  const pushBoxPts = (cx: number, cy: number, tx: number, ty: number, nx: number, ny: number, d: number, w: number) => {
    for (const su of [-d / 2, d / 2]) {
      for (const sv of [-w / 2, w / 2]) {
        ptsForBounds.push([round2(cx + tx * su + nx * sv), round2(cy + ty * su + ny * sv)]);
      }
    }
  };

  if (kind === 'straight') {
    const treadDepthCm = clampNum(round2(runLengthCm / stepCount), 24, 34);
    for (let i = 0; i < stepCount; i++) {
      const u = (i + 0.5) * treadDepthCm;
      const cx = st.xCm + tx0 * u + nx0 * (widthCm * 0.5);
      const cy = st.yCm + ty0 * u + ny0 * (widthCm * 0.5);
      steps.push({
        index: i + 1,
        centerCm: [round2(cx), round2(cy)],
        tangent: [round2(tx0), round2(ty0)],
        normal: [round2(nx0), round2(ny0)],
        widthCm,
        treadDepthCm,
        zTopCm: round2((i + 1) * riserHeightCm),
        riserHeightCm,
        isLanding: false,
      });
      pushBoxPts(cx, cy, tx0, ty0, nx0, ny0, treadDepthCm, widthCm);
    }
  } else if (kind === 'l_shaped') {
    const f1Steps = Math.max(3, Math.floor((stepCount - 1) * 0.52));
    const f2Steps = Math.max(3, stepCount - 1 - f1Steps);
    const treadDepthCm = clampNum(round2(Math.max(120, runLengthCm - widthCm) / f1Steps), 24, 32);

    // Flight 1
    for (let i = 0; i < f1Steps; i++) {
      const u = (i + 0.5) * treadDepthCm;
      const cx = st.xCm + tx0 * u + nx0 * (widthCm * 0.5);
      const cy = st.yCm + ty0 * u + ny0 * (widthCm * 0.5);
      steps.push({
        index: i + 1,
        centerCm: [round2(cx), round2(cy)],
        tangent: [round2(tx0), round2(ty0)],
        normal: [round2(nx0), round2(ny0)],
        widthCm,
        treadDepthCm,
        zTopCm: round2((i + 1) * riserHeightCm),
        riserHeightCm,
        isLanding: false,
      });
      pushBoxPts(cx, cy, tx0, ty0, nx0, ny0, treadDepthCm, widthCm);
    }

    // Square Quarter-Turn Landing
    const landU = f1Steps * treadDepthCm + widthCm * 0.5;
    const landCx = st.xCm + tx0 * landU + nx0 * (widthCm * 0.5);
    const landCy = st.yCm + ty0 * landU + ny0 * (widthCm * 0.5);
    steps.push({
      index: f1Steps + 1,
      centerCm: [round2(landCx), round2(landCy)],
      tangent: [round2(tx0), round2(ty0)],
      normal: [round2(nx0), round2(ny0)],
      widthCm,
      treadDepthCm: widthCm,
      zTopCm: round2((f1Steps + 1) * riserHeightCm),
      riserHeightCm,
      isLanding: true,
    });
    pushBoxPts(landCx, landCy, tx0, ty0, nx0, ny0, widthCm, widthCm);

    // Flight 2 (rotated +/- 90 deg)
    const tx2 = turnSign * nx0;
    const ty2 = turnSign * ny0;
    const nx2 = -ty2;
    const ny2 = tx2;
    for (let j = 0; j < f2Steps; j++) {
      const distFromLand = widthCm * 0.5 + (j + 0.5) * treadDepthCm;
      const cx = landCx + tx2 * distFromLand;
      const cy = landCy + ty2 * distFromLand;
      const idx = f1Steps + 2 + j;
      steps.push({
        index: idx,
        centerCm: [round2(cx), round2(cy)],
        tangent: [round2(tx2), round2(ty2)],
        normal: [round2(nx2), round2(ny2)],
        widthCm,
        treadDepthCm,
        zTopCm: round2(idx * riserHeightCm),
        riserHeightCm,
        isLanding: false,
      });
      pushBoxPts(cx, cy, tx2, ty2, nx2, ny2, treadDepthCm, widthCm);
    }
  } else {
    // U-shaped return stair with split half-landing (symmetrical flights, never overhangs anchor)
    const f1Steps = Math.max(3, Math.ceil((stepCount - 2) / 2));
    const f2Steps = Math.max(3, stepCount - 2 - f1Steps);
    const treadDepthCm = clampNum(round2(Math.max(120, runLengthCm - widthCm) / f1Steps), 24, 31);
    const gapCm = 12;

    for (let i = 0; i < f1Steps; i++) {
      const u = (i + 0.5) * treadDepthCm;
      const cx = st.xCm + tx0 * u + nx0 * (widthCm * 0.5);
      const cy = st.yCm + ty0 * u + ny0 * (widthCm * 0.5);
      steps.push({
        index: i + 1,
        centerCm: [round2(cx), round2(cy)],
        tangent: [round2(tx0), round2(ty0)],
        normal: [round2(nx0), round2(ny0)],
        widthCm,
        treadDepthCm,
        zTopCm: round2((i + 1) * riserHeightCm),
        riserHeightCm,
        isLanding: false,
      });
      pushBoxPts(cx, cy, tx0, ty0, nx0, ny0, treadDepthCm, widthCm);
    }

    const landU = f1Steps * treadDepthCm + widthCm * 0.5;
    const landV1 = widthCm * 0.5;
    const landV2 = widthCm * 0.5 + turnSign * (widthCm + gapCm);
    const halfLandW = widthCm + gapCm * 0.5;
    const land1Cx = st.xCm + tx0 * landU + nx0 * (landV1 + turnSign * gapCm * 0.25);
    const land1Cy = st.yCm + ty0 * landU + ny0 * (landV1 + turnSign * gapCm * 0.25);
    steps.push({
      index: f1Steps + 1,
      centerCm: [round2(land1Cx), round2(land1Cy)],
      tangent: [round2(tx0), round2(ty0)],
      normal: [round2(nx0), round2(ny0)],
      widthCm: halfLandW,
      treadDepthCm: widthCm,
      zTopCm: round2((f1Steps + 1) * riserHeightCm),
      riserHeightCm,
      isLanding: true,
    });
    pushBoxPts(land1Cx, land1Cy, tx0, ty0, nx0, ny0, widthCm, halfLandW);

    const land2Cx = st.xCm + tx0 * landU + nx0 * (landV2 - turnSign * gapCm * 0.25);
    const land2Cy = st.yCm + ty0 * landU + ny0 * (landV2 - turnSign * gapCm * 0.25);
    steps.push({
      index: f1Steps + 2,
      centerCm: [round2(land2Cx), round2(land2Cy)],
      tangent: [round2(-tx0), round2(-ty0)],
      normal: [round2(-nx0), round2(-ny0)],
      widthCm: halfLandW,
      treadDepthCm: widthCm,
      zTopCm: round2((f1Steps + 2) * riserHeightCm),
      riserHeightCm,
      isLanding: true,
    });
    pushBoxPts(land2Cx, land2Cy, -tx0, -ty0, -nx0, -ny0, widthCm, halfLandW);

    const tx2 = -tx0;
    const ty2 = -ty0;
    const nx2 = -nx0;
    const ny2 = -ny0;
    for (let j = 0; j < f2Steps; j++) {
      const u = f1Steps * treadDepthCm - (j + 0.5) * treadDepthCm;
      const cx = st.xCm + tx0 * u + nx0 * landV2;
      const cy = st.yCm + ty0 * u + ny0 * landV2;
      const idx = f1Steps + 3 + j;
      steps.push({
        index: idx,
        centerCm: [round2(cx), round2(cy)],
        tangent: [round2(tx2), round2(ty2)],
        normal: [round2(nx2), round2(ny2)],
        widthCm,
        treadDepthCm,
        zTopCm: round2(idx * riserHeightCm),
        riserHeightCm,
        isLanding: false,
      });
      pushBoxPts(cx, cy, tx2, ty2, nx2, ny2, treadDepthCm, widthCm);
    }
  }

  const minX = Math.min(...ptsForBounds.map((p) => p[0]));
  const maxX = Math.max(...ptsForBounds.map((p) => p[0]));
  const minY = Math.min(...ptsForBounds.map((p) => p[1]));
  const maxY = Math.max(...ptsForBounds.map((p) => p[1]));
  const footprintPolyCm: Vec2Cm[] = ensureCcwPolygon([
    [minX, minY],
    [maxX, minY],
    [maxX, maxY],
    [minX, maxY],
  ]);

  return {
    id: st.id || `stair-${storyIndex + 1}`,
    storyIndex,
    name: st.name || 'Merdiven',
    kind,
    xCm: st.xCm,
    yCm: st.yCm,
    widthCm,
    runLengthCm,
    totalRiseCm,
    directionDeg: dirDeg,
    turnDirection,
    stepCount: steps.length,
    riserHeightCm,
    treadDepthCm: steps[0]?.treadDepthCm ?? 28,
    steps,
    footprintPolyCm,
    treadMaterialId: st.treadMaterialId || defaultTreadMatId,
    railingStyle: st.railingStyle ?? 'glass',
    autoCutUpperSlab: st.autoCutUpperSlab ?? true,
  };
}

// ============================================================================
// SINGLE-STORY COMPILER KERNEL (CALLED FOR EACH STORY IN MULTI-STORY BUILDINGS)
// ============================================================================

interface RawWallPrep {
  id: string;
  kind: WallKind;
  startCm: Vec2Cm;
  endCm: Vec2Cm;
  lengthCm: number;
  tangent: Vec2Cm;
  normal: Vec2Cm;
  thicknessCm: number;
  heightCm: number;
  innerMaterialId: string;
  outerMaterialId: string;
  openings: FloorplanOpeningInput[];
  startExtCm: number;
  endExtCm: number;
  priority: number;
}

function compileSingleStory(
  storyInput: FloorplanStoryInput,
  defaults: ResolvedFloorplanDefaults,
  inheritedFloorVoids: CompiledSlabVoid[],
  hasUpperStory: boolean,
  diagnostics: FloorplanDiagnostic[],
): { compiled: CompiledStory; generatedUpperVoids: CompiledSlabVoid[] } {
  const storyIdx = storyInput.storyIndex;
  const floorElevationCm = Number(storyInput.floorElevationCm ?? 0);
  const slabThicknessCm = clampNum(Number(storyInput.slabThicknessCm ?? 20), 10, 50);
  const ceilingHeightCm = Number(storyInput.ceilingHeightCm ?? 290);

  if (!Number.isFinite(ceilingHeightCm) || ceilingHeightCm < 210 || ceilingHeightCm > 650) {
    diagnostics.push({
      severity: 'error',
      code: 'INVALID_CEILING_HEIGHT',
      storyIndex: storyIdx,
      messageTr: `Kat ${storyIdx} tavan yüksekliği (${ceilingHeightCm} cm) 210–650 cm aralığında olmalıdır.`,
    });
  }
  const safeCeilingH = clampNum(Number.isFinite(ceilingHeightCm) ? ceilingHeightCm : 290, 210, 650);

  // 1. Pre-parse room polygons (and auto-synthesize walls if story.walls is omitted!)
  interface PreParsedRoom {
    raw: FloorplanRoomInput;
    id: string;
    name: string;
    poly: Vec2Cm[];
    areaCm2: number;
    wallMaterialId?: string;
  }

  let workingWalls: FloorplanWallInput[] = Array.isArray(storyInput.walls) ? [...storyInput.walls] : [];
  let autoSynthesizedWalls = false;

  const initialRooms: PreParsedRoom[] = [];
  (storyInput.rooms ?? []).forEach((r, ri) => {
    const roomId = String(r.id || `room-${storyIdx}-${ri + 1}`).trim();
    const roomName = String(r.name || `Oda ${ri + 1}`).trim();
    const poly = rectOrPolyToCcw(r.rectCm, r.polygonCm);
    if (poly.length < 3 || poly.some((p) => !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) {
      diagnostics.push({
        severity: 'error',
        code: 'INVALID_ROOM_POLYGON',
        targetId: roomId,
        storyIndex: storyIdx,
        messageTr: `"${roomName}" (${roomId}) için geçerli en az 3 köşeli polygonCm veya rectCm verilmelidir.`,
      });
      return;
    }
    const areaCm2 = Math.abs(signedPolygonAreaCm2(poly));
    if (areaCm2 < 2500) {
      diagnostics.push({
        severity: 'error',
        code: 'ROOM_TOO_SMALL',
        targetId: roomId,
        storyIndex: storyIdx,
        messageTr: `"${roomName}" oda alanı çok küçük (${round2(areaCm2 / 10000)} m²).`,
      });
      return;
    }
    initialRooms.push({ raw: r, id: roomId, name: roomName, poly, areaCm2, wallMaterialId: r.wallMaterialId });
  });

  if (workingWalls.length === 0 && initialRooms.length > 0) {
    const { walls: synthesized, insetRoomPolygons } = synthesizeWallsFromRooms(
      initialRooms.map((r) => ({ id: r.id, name: r.name, polygonCm: r.poly })),
      defaults.exteriorWallThicknessCm,
      defaults.interiorWallThicknessCm,
      defaults.wetWallThicknessCm,
    );
    workingWalls = synthesized.map((sw) => ({ ...sw, openings: [] }));
    autoSynthesizedWalls = true;
    for (const r of initialRooms) {
      const inset = insetRoomPolygons.get(r.id);
      if (inset && Math.abs(signedPolygonAreaCm2(inset)) >= 2500) {
        r.poly = inset;
        r.areaCm2 = Math.abs(signedPolygonAreaCm2(inset));
      }
    }
  }

  // 2. Pre-parse walls & perform L-corner / T-junction butt-trimming
  const rawWalls: RawWallPrep[] = [];
  const seenWallIds = new Set<string>();
  workingWalls.forEach((w, idx) => {
    const id = String(w.id || `wall-${storyIdx}-${idx + 1}`).trim();
    if (seenWallIds.has(id)) {
      diagnostics.push({
        severity: 'warning',
        code: 'DUPLICATE_WALL_ID',
        targetId: id,
        storyIndex: storyIdx,
        messageTr: `Yinelenen duvar kimliği "${id}" otomatik benzersizleştirildi.`,
      });
    }
    const uniqueId = seenWallIds.has(id) ? `${id}-${idx + 1}` : id;
    seenWallIds.add(uniqueId);

    const startCm: Vec2Cm = [Number(w.startCm?.[0] ?? 0), Number(w.startCm?.[1] ?? 0)];
    const endCm: Vec2Cm = [Number(w.endCm?.[0] ?? 0), Number(w.endCm?.[1] ?? 0)];
    const len = dist2(startCm, endCm);
    if (!Number.isFinite(len) || len < 15) {
      diagnostics.push({
        severity: 'error',
        code: 'DEGENERATE_WALL',
        targetId: uniqueId,
        storyIndex: storyIdx,
        messageTr: `"${uniqueId}" duvarı geçersiz veya 15 cm'den kısa (${round2(len || 0)} cm).`,
      });
      return;
    }

    const kind: WallKind = w.kind === 'exterior' || w.kind === 'interior' || w.kind === 'wet' ? w.kind : 'interior';
    const defaultT =
      kind === 'exterior'
        ? defaults.exteriorWallThicknessCm
        : kind === 'wet'
          ? defaults.wetWallThicknessCm
          : defaults.interiorWallThicknessCm;
    const thicknessCm = Number(w.thicknessCm ?? defaultT);
    if (!Number.isFinite(thicknessCm) || thicknessCm < 5 || thicknessCm > 60) {
      diagnostics.push({
        severity: 'error',
        code: 'INVALID_WALL_THICKNESS',
        targetId: uniqueId,
        storyIndex: storyIdx,
        messageTr: `"${uniqueId}" duvar kalınlığı (${thicknessCm} cm) 5–60 cm aralığında olmalıdır.`,
      });
    }
    const safeT = clampNum(Number.isFinite(thicknessCm) ? thicknessCm : defaultT, 5, 60);
    const heightCm = clampNum(Number(w.heightCm ?? safeCeilingH), 100, 650);
    const tangent: Vec2Cm = [(endCm[0] - startCm[0]) / len, (endCm[1] - startCm[1]) / len];
    const normal: Vec2Cm = [-tangent[1], tangent[0]];

    rawWalls.push({
      id: uniqueId,
      kind,
      startCm,
      endCm,
      lengthCm: len,
      tangent,
      normal,
      thicknessCm: safeT,
      heightCm,
      innerMaterialId: w.innerMaterialId || defaults.materials.interiorWallId,
      outerMaterialId:
        w.outerMaterialId ||
        (kind === 'exterior' ? defaults.materials.exteriorWallId : defaults.materials.interiorWallId),
      openings: Array.isArray(w.openings) ? w.openings : [],
      startExtCm: 0,
      endExtCm: 0,
      priority: wallPriority(kind, tangent, idx),
    });
  });

  const ENDPOINT_TOL = 2.5;
  for (let i = 0; i < rawWalls.length; i++) {
    const wi = rawWalls[i];
    for (let j = i + 1; j < rawWalls.length; j++) {
      const wj = rawWalls[j];
      const dot = Math.abs(wi.tangent[0] * wj.tangent[0] + wi.tangent[1] * wj.tangent[1]);
      if (dot > 0.25) continue;

      const pairs: Array<['start' | 'end', Vec2Cm, 'start' | 'end', Vec2Cm]> = [
        ['start', wi.startCm, 'start', wj.startCm],
        ['start', wi.startCm, 'end', wj.endCm],
        ['end', wi.endCm, 'start', wj.startCm],
        ['end', wi.endCm, 'end', wj.endCm],
      ];

      let handledCorner = false;
      for (const [endI, ptI, endJ, ptJ] of pairs) {
        if (dist2(ptI, ptJ) <= ENDPOINT_TOL) {
          handledCorner = true;
          const winnerIsI = wi.priority >= wj.priority;
          if (winnerIsI) {
            if (endI === 'start') wi.startExtCm = Math.max(wi.startExtCm, wj.thicknessCm / 2);
            else wi.endExtCm = Math.max(wi.endExtCm, wj.thicknessCm / 2);
            if (endJ === 'start') wj.startExtCm = Math.min(wj.startExtCm, -wi.thicknessCm / 2);
            else wj.endExtCm = Math.min(wj.endExtCm, -wi.thicknessCm / 2);
          } else {
            if (endJ === 'start') wj.startExtCm = Math.max(wj.startExtCm, wi.thicknessCm / 2);
            else wj.endExtCm = Math.max(wj.endExtCm, wi.thicknessCm / 2);
            if (endI === 'start') wi.startExtCm = Math.min(wi.startExtCm, -wj.thicknessCm / 2);
            else wi.endExtCm = Math.min(wi.endExtCm, -wj.thicknessCm / 2);
          }
        }
      }
      if (handledCorner) continue;

      const checkTJunction = (abutting: RawWallPrep, host: RawWallPrep) => {
        for (const endKey of ['start', 'end'] as const) {
          const pt = endKey === 'start' ? abutting.startCm : abutting.endCm;
          const relX = pt[0] - host.startCm[0];
          const relY = pt[1] - host.startCm[1];
          const projAlong = relX * host.tangent[0] + relY * host.tangent[1];
          const perpDist = Math.abs(relX * host.normal[0] + relY * host.normal[1]);
          if (
            projAlong > ENDPOINT_TOL &&
            projAlong < host.lengthCm - ENDPOINT_TOL &&
            perpDist <= host.thicknessCm / 2 + ENDPOINT_TOL
          ) {
            const pullback = host.thicknessCm / 2 - perpDist;
            if (pullback > 0.1) {
              if (endKey === 'start') abutting.startExtCm = Math.min(abutting.startExtCm, -pullback);
              else abutting.endExtCm = Math.min(abutting.endExtCm, -pullback);
            }
          }
        }
      };
      checkTJunction(wi, wj);
      checkTJunction(wj, wi);
    }
  }

  // Building centroid for exterior inward-normal fallback
  const allRoomPts = initialRooms.flatMap((pr) => pr.poly);
  const bldgCenterX = allRoomPts.length ? allRoomPts.reduce((s, p) => s + p[0], 0) / allRoomPts.length : 0;
  const bldgCenterY = allRoomPts.length ? allRoomPts.reduce((s, p) => s + p[1], 0) / allRoomPts.length : 0;

  // Helper to resolve exact room PBR on +N and -N at any U along wall `w`
  const probeWallSidesAtU = (
    w: RawWallPrep,
    uCm: number,
    inwardSign: 1 | -1,
  ): { posMat: string; negMat: string } => {
    const px = w.startCm[0] + w.tangent[0] * uCm;
    const py = w.startCm[1] + w.tangent[1] * uCm;
    const probeDist = w.thicknessCm / 2 + 12;
    const posPt: Vec2Cm = [px + w.normal[0] * probeDist, py + w.normal[1] * probeDist];
    const negPt: Vec2Cm = [px - w.normal[0] * probeDist, py - w.normal[1] * probeDist];
    const posRoom = initialRooms.find((pr) => pointInPolygon(posPt, pr.poly));
    const negRoom = initialRooms.find((pr) => pointInPolygon(negPt, pr.poly));

    if (w.kind === 'exterior') {
      const innerRoomMat = (inwardSign === 1 ? posRoom : negRoom)?.wallMaterialId || w.innerMaterialId;
      return {
        posMat: inwardSign === 1 ? innerRoomMat : w.outerMaterialId,
        negMat: inwardSign === 1 ? w.outerMaterialId : innerRoomMat,
      };
    }
    return {
      posMat: posRoom?.wallMaterialId || w.innerMaterialId,
      negMat: negRoom?.wallMaterialId || w.innerMaterialId,
    };
  };

  // 3. Compile Walls with Per-Room Solid Box Splitting + Niches + Doors + Windows
  const compiledWalls: CompiledWall[] = [];
  for (const w of rawWalls) {
    const uMin = -w.startExtCm;
    const uMax = w.lengthCm + w.endExtCm;
    const trimmedLengthCm = uMax - uMin;
    if (trimmedLengthCm < 10) {
      diagnostics.push({
        severity: 'error',
        code: 'WALL_COLLAPSED_AFTER_TRIM',
        targetId: w.id,
        storyIndex: storyIdx,
        messageTr: `"${w.id}" duvarı köşe birleşiminden sonra çok kısa kaldı (${round2(trimmedLengthCm)} cm).`,
      });
      continue;
    }

    const trimmedStartCm: Vec2Cm = [
      round2(w.startCm[0] + w.tangent[0] * uMin),
      round2(w.startCm[1] + w.tangent[1] * uMin),
    ];
    const trimmedEndCm: Vec2Cm = [
      round2(w.startCm[0] + w.tangent[0] * uMax),
      round2(w.startCm[1] + w.tangent[1] * uMax),
    ];

    // Determine wall-level inwardSign by multi-point sampling along the span (handles walls bordering partial rooms!)
    let posVotes = 0;
    let negVotes = 0;
    const probeDist = w.thicknessCm / 2 + 12;
    for (const frac of [0.2, 0.5, 0.8]) {
      const su = uMin + trimmedLengthCm * frac;
      const sx = w.startCm[0] + w.tangent[0] * su;
      const sy = w.startCm[1] + w.tangent[1] * su;
      if (initialRooms.some((pr) => pointInPolygon([sx + w.normal[0] * probeDist, sy + w.normal[1] * probeDist], pr.poly))) {
        posVotes++;
      }
      if (initialRooms.some((pr) => pointInPolygon([sx - w.normal[0] * probeDist, sy - w.normal[1] * probeDist], pr.poly))) {
        negVotes++;
      }
    }
    let inwardSign: 1 | -1 = 1;
    if (posVotes > negVotes) inwardSign = 1;
    else if (negVotes > posVotes) inwardSign = -1;
    else {
      const midX = (trimmedStartCm[0] + trimmedEndCm[0]) / 2;
      const midY = (trimmedStartCm[1] + trimmedEndCm[1]) / 2;
      inwardSign = (bldgCenterX - midX) * w.normal[0] + (bldgCenterY - midY) * w.normal[1] >= 0 ? 1 : -1;
    }

    const compiledOpenings: CompiledOpening[] = [];
    const sortedInputOpenings = [...w.openings].sort((a, b) => Number(a.offsetCm) - Number(b.offsetCm));

    for (let oi = 0; oi < sortedInputOpenings.length; oi++) {
      const op = sortedInputOpenings[oi];
      const opId = String(op.id || `${w.id}-op-${oi + 1}`).trim();
      const opKind: OpeningKind =
        op.kind === 'door' ||
        op.kind === 'window' ||
        op.kind === 'sliding_door' ||
        op.kind === 'archway' ||
        op.kind === 'niche'
          ? op.kind
          : 'door';

      const offsetCm = Number(op.offsetCm);
      const widthCm = Number(op.widthCm);
      const heightCm = Number(op.heightCm);
      const sillCm = op.sillCm !== undefined ? Number(op.sillCm) : opKind === 'window' ? 90 : opKind === 'niche' ? 100 : 0;

      if (!Number.isFinite(widthCm) || widthCm < (opKind === 'niche' ? 25 : 35)) {
        diagnostics.push({
          severity: 'error',
          code: 'INVALID_OPENING_WIDTH',
          targetId: opId,
          storyIndex: storyIdx,
          messageTr: `"${opId}" boşluğu genişliği geçersiz (${widthCm} cm).`,
        });
        continue;
      }
      if (!Number.isFinite(heightCm) || heightCm < (opKind === 'niche' ? 25 : 40)) {
        diagnostics.push({
          severity: 'error',
          code: 'INVALID_OPENING_HEIGHT',
          targetId: opId,
          storyIndex: storyIdx,
          messageTr: `"${opId}" boşluğu yüksekliği geçersiz (${heightCm} cm).`,
        });
        continue;
      }
      if (sillCm < 0 || sillCm + heightCm > w.heightCm + 0.5) {
        diagnostics.push({
          severity: 'error',
          code: 'OPENING_EXCEEDS_WALL_HEIGHT',
          targetId: opId,
          storyIndex: storyIdx,
          messageTr: `"${opId}" boşluğu (${sillCm} + ${heightCm} = ${sillCm + heightCm} cm) "${w.id}" duvar yüksekliğini (${w.heightCm} cm) aşıyor.`,
        });
        continue;
      }
      if (offsetCm < uMin - 0.5 || offsetCm + widthCm > uMax + 0.5) {
        diagnostics.push({
          severity: 'error',
          code: 'OPENING_OUT_OF_WALL_BOUNDS',
          targetId: opId,
          storyIndex: storyIdx,
          messageTr: `"${opId}" boşluğu [${offsetCm}, ${offsetCm + widthCm}] cm aralığında "${w.id}" duvar sınırları ([${round2(uMin)}, ${round2(uMax)}] cm) dışına taşıyor.`,
        });
        continue;
      }
      if (opKind === 'door' && sillCm > 1) {
        diagnostics.push({
          severity: 'warning',
          code: 'DOOR_NONZERO_SILL',
          targetId: opId,
          storyIndex: storyIdx,
          messageTr: `"${opId}" kapısı için parapet ${sillCm} cm verildi; kapılar normalde 0 cm kotunda başlar.`,
        });
      }

      const prev = compiledOpenings[compiledOpenings.length - 1];
      if (prev && offsetCm < prev.offsetCm + prev.widthCm - 0.1) {
        diagnostics.push({
          severity: 'error',
          code: 'OVERLAPPING_OPENINGS',
          targetId: opId,
          storyIndex: storyIdx,
          messageTr: `"${opId}" boşluğu "${w.id}" duvarındaki "${prev.id}" boşluğuyla çakışıyor.`,
        });
        continue;
      }

      const defaultPanes =
        opKind === 'window' || opKind === 'sliding_door'
          ? widthCm >= 240 ? 3 : widthCm >= 140 ? 2 : 1
          : 1;
      const panes = clampNum(Math.round(Number(op.panes ?? defaultPanes)), 1, 5);
      const hingeSide: HingeSide = op.hingeSide === 'right' ? 'right' : 'left';
      const swingSide: SwingSide = op.swingSide === 'negative' ? 'negative' : 'positive';
      const openAngleDeg = clampNum(Number(op.openAngleDeg ?? (opKind === 'door' ? 15 : 0)), 0, 110);
      const recessDepthCm = opKind === 'niche' ? clampNum(Number(op.recessDepthCm ?? 12), 4, Math.max(4, w.thicknessCm - 4)) : 0;
      const nicheInwardSign: 1 | -1 =
        op.nicheSide === 'positive' ? 1 : op.nicheSide === 'negative' ? -1 : inwardSign;

      const u0 = offsetCm;
      const u1 = offsetCm + widthCm;
      const uMid = (u0 + u1) / 2;
      const worldStartCm: Vec2Cm = [round2(w.startCm[0] + w.tangent[0] * u0), round2(w.startCm[1] + w.tangent[1] * u0)];
      const worldEndCm: Vec2Cm = [round2(w.startCm[0] + w.tangent[0] * u1), round2(w.startCm[1] + w.tangent[1] * u1)];
      const worldCenterCm: Vec2Cm = [round2(w.startCm[0] + w.tangent[0] * uMid), round2(w.startCm[1] + w.tangent[1] * uMid)];
      const swingSign = swingSide === 'negative' ? -1 : 1;
      const swingNormal: Vec2Cm = [w.normal[0] * swingSign, w.normal[1] * swingSign];
      const hingeU = hingeSide === 'left' ? u0 + defaults.doorTrim.frameWidthCm : u1 - defaults.doorTrim.frameWidthCm;
      const hingeWorldCm: Vec2Cm = [
        round2(w.startCm[0] + w.tangent[0] * hingeU + swingNormal[0] * (w.thicknessCm / 2)),
        round2(w.startCm[1] + w.tangent[1] * hingeU + swingNormal[1] * (w.thicknessCm / 2)),
      ];

      compiledOpenings.push({
        ...op,
        id: opId,
        kind: opKind,
        offsetCm,
        widthCm,
        heightCm,
        sillCm,
        hingeSide,
        swingSide,
        openAngleDeg,
        panes,
        curtainPelmet: op.curtainPelmet ?? (opKind === 'window' || opKind === 'sliding_door'),
        portalLight:
          op.portalLight ?? ((opKind === 'window' || opKind === 'sliding_door') && defaults.windowTrim.addPortalLight),
        recessDepthCm,
        nicheInwardSign,
        ledEnabled: op.ledEnabled ?? (opKind === 'niche'),
        worldStartCm,
        worldEndCm,
        worldCenterCm,
        hingeWorldCm,
        swingNormal,
      });
    }

    // Collect room-boundary U split points along this wall so per-room wall finishes NEVER bleed across rooms!
    const roomSplitUs: number[] = [];
    for (const pr of initialRooms) {
      for (const pt of pr.poly) {
        const relX = pt[0] - w.startCm[0];
        const relY = pt[1] - w.startCm[1];
        const perp = Math.abs(relX * w.normal[0] + relY * w.normal[1]);
        if (perp <= w.thicknessCm / 2 + 12) {
          const proj = relX * w.tangent[0] + relY * w.tangent[1];
          if (proj > uMin + 6 && proj < uMax - 6) {
            roomSplitUs.push(round2(proj));
          }
        }
      }
    }
    roomSplitUs.sort((a, b) => a - b);

    const halfT = w.thicknessCm / 2;
    const solidBoxes: CompiledWallBox[] = [];

    const pushSplitBoxes = (
      role: CompiledWallBox['role'],
      aU: number,
      bU: number,
      v0: number,
      v1: number,
      z0: number,
      z1: number,
    ) => {
      const cuts = [aU, ...roomSplitUs.filter((u) => u > aU + 4 && u < bU - 4), bU];
      for (let ci = 0; ci < cuts.length - 1; ci++) {
        const c0 = cuts[ci];
        const c1 = cuts[ci + 1];
        if (c1 - c0 <= 0.25) continue;
        const { posMat, negMat } = probeWallSidesAtU(w, (c0 + c1) / 2, inwardSign);
        solidBoxes.push({
          role,
          u0Cm: round2(c0),
          u1Cm: round2(c1),
          v0Cm: round2(v0),
          v1Cm: round2(v1),
          z0Cm: round2(z0),
          z1Cm: round2(z1),
          posSideMaterialId: posMat,
          negSideMaterialId: negMat,
        });
      }
    };

    let cursorU = uMin;
    for (const op of compiledOpenings) {
      const opU0 = op.offsetCm;
      const opU1 = op.offsetCm + op.widthCm;
      if (opU0 - cursorU > 0.25) {
        pushSplitBoxes('pier', cursorU, opU0, -halfT, halfT, 0, w.heightCm);
      }
      if (op.sillCm > 0.25) {
        pushSplitBoxes('spandrel', opU0, opU1, -halfT, halfT, 0, op.sillCm);
      }
      const headZ = op.sillCm + op.heightCm;
      if (w.heightCm - headZ > 0.25) {
        pushSplitBoxes('lintel', opU0, opU1, -halfT, halfT, headZ, w.heightCm);
      }
      // For recessed wall niches: preserve a solid watertight backplate (zero Booleans!)
      if (op.kind === 'niche' && op.recessDepthCm > 0) {
        const v0 = op.nicheInwardSign === 1 ? -halfT : -halfT + op.recessDepthCm;
        const v1 = op.nicheInwardSign === 1 ? halfT - op.recessDepthCm : halfT;
        pushSplitBoxes('niche_back', opU0, opU1, v0, v1, op.sillCm, headZ);
      }
      cursorU = Math.max(cursorU, opU1);
    }
    if (uMax - cursorU > 0.25) {
      pushSplitBoxes('pier', cursorU, uMax, -halfT, halfT, 0, w.heightCm);
    }

    const midSides = probeWallSidesAtU(w, (uMin + uMax) / 2, inwardSign);
    compiledWalls.push({
      id: w.id,
      storyIndex: storyIdx,
      kind: w.kind,
      originalStartCm: w.startCm,
      originalEndCm: w.endCm,
      trimmedStartCm,
      trimmedEndCm,
      startExtensionCm: round2(w.startExtCm),
      endExtensionCm: round2(w.endExtCm),
      originalLengthCm: round2(w.lengthCm),
      trimmedLengthCm: round2(trimmedLengthCm),
      tangent: w.tangent,
      normal: w.normal,
      thicknessCm: w.thicknessCm,
      heightCm: w.heightCm,
      inwardSign,
      innerMaterialId: w.innerMaterialId,
      outerMaterialId: w.outerMaterialId,
      posSideMaterialId: midSides.posMat,
      negSideMaterialId: midSides.negMat,
      openings: compiledOpenings,
      solidBoxes,
    });
  }

  // 4. Compile Columns
  const compiledColumns: CompiledColumn[] = (storyInput.columns ?? []).map((c, idx) => ({
    id: String(c.id || `col-${storyIdx}-${idx + 1}`).trim(),
    storyIndex: storyIdx,
    xCm: Number(c.xCm ?? 0),
    yCm: Number(c.yCm ?? 0),
    widthCm: clampNum(Number(c.widthCm ?? 30), 15, 150),
    depthCm: clampNum(Number(c.depthCm ?? c.widthCm ?? 30), 15, 150),
    shape: c.shape === 'round' ? 'round' : 'rect',
    heightCm: clampNum(Number(c.heightCm ?? safeCeilingH), 100, 650),
    rotationDeg: Number(c.rotationDeg ?? 0),
    materialId: c.materialId || defaults.materials.columnId,
    label: c.label,
  }));

  // 5. Compile Staircases & Auto-Generate Upper Slab Stairwell Voids!
  const compiledStairs: CompiledStair[] = (storyInput.stairs ?? []).map((st) =>
    compileStaircase(st, storyIdx, safeCeilingH + slabThicknessCm, defaults.materials.stairTreadId),
  );

  const compiledVoids: CompiledSlabVoid[] = [...inheritedFloorVoids];
  const generatedUpperVoids: CompiledSlabVoid[] = [];

  for (const v of storyInput.slabVoids ?? []) {
    const poly = rectOrPolyToCcw(v.rectCm, v.polygonCm);
    if (poly.length < 3) continue;
    compiledVoids.push({
      id: v.id || `void-${storyIdx}-${compiledVoids.length + 1}`,
      storyIndex: storyIdx,
      label: v.label || 'Galeri / Merdiven Boşluğu',
      polygonCm: poly,
      cutCeiling: v.cutCeiling ?? true,
      cutFloor: v.cutFloor ?? false,
    });
  }

  for (const st of compiledStairs) {
    if (st.autoCutUpperSlab && hasUpperStory) {
      // Slightly inset void by 2 cm so walls bordering the stair stay cleanly supported
      const voidPoly = offsetPolygonInward(st.footprintPolyCm, st.footprintPolyCm.map(() => -2)) ?? st.footprintPolyCm;
      compiledVoids.push({
        id: `void-ceil-${st.id}`,
        storyIndex: storyIdx,
        label: `${st.name} Tavan Boşluğu`,
        polygonCm: voidPoly,
        cutCeiling: true,
        cutFloor: false,
        autoGeneratedFromStairId: st.id,
      });
      generatedUpperVoids.push({
        id: `void-floor-${st.id}`,
        storyIndex: storyIdx + 1,
        label: `${st.name} Merdiven Boşluğu`,
        polygonCm: voidPoly,
        cutCeiling: false,
        cutFloor: true,
        autoGeneratedFromStairId: st.id,
      });
    }
  }

  const floorHolePolys = compiledVoids.filter((v) => v.cutFloor).map((v) => v.polygonCm);
  const ceilingHolePolys = compiledVoids.filter((v) => v.cutCeiling).map((v) => v.polygonCm);

  // 6. Compile Rooms (Triangulated Floors/Ceilings with Void Holes, Wall-Backed Baseboards, Pelmets, Dropped Ceiling + 3000K Spotlights)
  const compiledRooms: CompiledRoom[] = [];
  for (const pre of initialRooms) {
    const r = pre.raw;
    const poly = pre.poly;
    const minX = Math.min(...poly.map((p) => p[0]));
    const maxX = Math.max(...poly.map((p) => p[0]));
    const minY = Math.min(...poly.map((p) => p[1]));
    const maxY = Math.max(...poly.map((p) => p[1]));
    const interiorPt = polygonInteriorPointCm(poly);

    const floorMaterialId = r.floorMaterialId || defaults.materials.floorId;
    const wallMaterialId = r.wallMaterialId || defaults.materials.interiorWallId;
    const ceilingMaterialId = r.ceilingMaterialId || defaults.materials.ceilingId;
    const baseboardEnabled = r.baseboardEnabled ?? defaults.baseboard.enabled;
    const droppedCeilingEnabled = r.droppedCeilingEnabled ?? defaults.droppedCeiling.enabled;
    const curtainPelmetEnabled = r.curtainPelmetEnabled ?? defaults.curtainPelmet.enabled;
    const spotLightsEnabled = r.spotLightsEnabled ?? defaults.droppedCeiling.spotLightsEnabled;

    const baseboardRuns: CompiledBaseboardRun[] = [];
    const curtainPelmets: CompiledCurtainPelmetRun[] = [];
    const edgePelmetInsets: number[] = [];

    for (let ei = 0; ei < poly.length; ei++) {
      const a = poly[ei];
      const b = poly[(ei + 1) % poly.length];
      const edgeLen = dist2(a, b);
      if (edgeLen < 5) {
        edgePelmetInsets.push(0);
        continue;
      }
      const ex = (b[0] - a[0]) / edgeLen;
      const ey = (b[1] - a[1]) / edgeLen;
      const inwardNormal: Vec2Cm = [-ey, ex];

      const wallIntervals: Array<[number, number]> = [];
      const doorCuts: Array<[number, number]> = [];
      let edgeNeedsCurtainPelmet = false;

      for (const wall of compiledWalls) {
        const align = Math.abs(ex * wall.tangent[0] + ey * wall.tangent[1]);
        if (align < 0.96) continue;
        const midX = (a[0] + b[0]) / 2;
        const midY = (a[1] + b[1]) / 2;
        const perpDist = Math.abs(
          (midX - wall.originalStartCm[0]) * wall.normal[0] +
            (midY - wall.originalStartCm[1]) * wall.normal[1],
        );
        if (perpDist > wall.thicknessCm / 2 + 8) continue;

        const tA = (wall.trimmedStartCm[0] - a[0]) * ex + (wall.trimmedStartCm[1] - a[1]) * ey;
        const tB = (wall.trimmedEndCm[0] - a[0]) * ex + (wall.trimmedEndCm[1] - a[1]) * ey;
        const wMin = Math.min(tA, tB);
        const wMax = Math.max(tA, tB);
        if (wMax <= 2 || wMin >= edgeLen - 2) continue;

        wallIntervals.push([wMin, wMax]);
        if (r.curtainPelmetWallIds?.includes(wall.id)) edgeNeedsCurtainPelmet = true;

        for (const op of wall.openings) {
          if (op.kind === 'niche') continue;
          const opT0 = (op.worldStartCm[0] - a[0]) * ex + (op.worldStartCm[1] - a[1]) * ey;
          const opT1 = (op.worldEndCm[0] - a[0]) * ex + (op.worldEndCm[1] - a[1]) * ey;
          const oMin = Math.min(opT0, opT1);
          const oMax = Math.max(opT0, opT1);
          if (oMax <= 0 || oMin >= edgeLen) continue;

          if (op.sillCm < defaults.baseboard.heightCm + 1) {
            const casingPad = op.kind === 'door' || op.kind === 'archway' ? defaults.doorTrim.casingWidthCm : 1;
            doorCuts.push([oMin - casingPad, oMax + casingPad]);
          }
          if (op.curtainPelmet && (op.kind === 'window' || op.kind === 'sliding_door')) {
            edgeNeedsCurtainPelmet = true;
          }
        }
      }

      if (baseboardEnabled && wallIntervals.length > 0) {
        const segments = subtractFromBaseIntervals(edgeLen, wallIntervals, doorCuts, 6);
        for (const [s0, s1] of segments) {
          baseboardRuns.push({
            roomId: pre.id,
            edgeIndex: ei,
            startCm: [round2(a[0] + ex * s0), round2(a[1] + ey * s0)],
            endCm: [round2(a[0] + ex * s1), round2(a[1] + ey * s1)],
            inwardNormal,
            lengthCm: round2(s1 - s0),
            heightCm: defaults.baseboard.heightCm,
            thicknessCm: defaults.baseboard.thicknessCm,
            style: defaults.baseboard.style,
            materialId: defaults.baseboard.materialId || defaults.materials.baseboardId,
          });
        }
      }

      if (curtainPelmetEnabled && edgeNeedsCurtainPelmet) {
        edgePelmetInsets.push(defaults.curtainPelmet.depthCm);
        curtainPelmets.push({
          roomId: pre.id,
          edgeIndex: ei,
          startCm: [round2(a[0]), round2(a[1])],
          endCm: [round2(b[0]), round2(b[1])],
          inwardNormal,
          lengthCm: round2(edgeLen),
          depthCm: defaults.curtainPelmet.depthCm,
          heightCm: defaults.curtainPelmet.heightCm,
          addRails: defaults.curtainPelmet.addRails,
          addCurtainLed: defaults.curtainPelmet.addCurtainLed,
        });
      } else {
        edgePelmetInsets.push(0);
      }
    }

    // Check if any ceiling void overlaps this room (skip dropped ceiling in pure stairwell rooms)
    const roomHasCeilingVoid = ceilingHolePolys.some((hp) => pointInPolygon(polygonInteriorPointCm(hp), poly));
    let droppedCeiling: CompiledDroppedCeiling | null = null;
    if (droppedCeilingEnabled && !roomHasCeilingVoid && maxX - minX >= 170 && maxY - minY >= 170) {
      const outerPoly = offsetPolygonInward(poly, edgePelmetInsets);
      if (outerPoly) {
        const spanX = Math.max(...outerPoly.map((p) => p[0])) - Math.min(...outerPoly.map((p) => p[0]));
        const spanY = Math.max(...outerPoly.map((p) => p[1])) - Math.min(...outerPoly.map((p) => p[1]));
        const safeBandW = clampNum(
          defaults.droppedCeiling.bandWidthCm,
          18,
          Math.max(18, Math.min(spanX, spanY) / 2 - 35),
        );
        const innerPoly = offsetPolygonInward(outerPoly, outerPoly.map(() => safeBandW));
        if (innerPoly) {
          let ledPerimeterCm = 0;
          const spotPositionsCm: Vec2Cm[] = [];
          for (let k = 0; k < innerPoly.length; k++) {
            const pA = outerPoly[k];
            const pB = outerPoly[(k + 1) % outerPoly.length];
            const qA = innerPoly[k];
            const qB = innerPoly[(k + 1) % innerPoly.length];
            const edgeLenIn = dist2(qA, qB);
            ledPerimeterCm += edgeLenIn;

            if (spotLightsEnabled && edgeLenIn >= 95) {
              const midA: Vec2Cm = [(pA[0] + qA[0]) / 2, (pA[1] + qA[1]) / 2];
              const midB: Vec2Cm = [(pB[0] + qB[0]) / 2, (pB[1] + qB[1]) / 2];
              const bandLen = dist2(midA, midB);
              const count = Math.max(1, Math.floor((bandLen - 40) / defaults.droppedCeiling.spotSpacingCm) + 1);
              for (let si = 0; si < count; si++) {
                const t = count === 1 ? 0.5 : 0.18 + (0.64 * si) / (count - 1);
                const sx = round2(midA[0] + (midB[0] - midA[0]) * t);
                const sy = round2(midA[1] + (midB[1] - midA[1]) * t);
                if (pointInPolygon([sx, sy], outerPoly) && !pointInPolygon([sx, sy], innerPoly)) {
                  spotPositionsCm.push([sx, sy]);
                }
              }
            }
          }
          droppedCeiling = {
            roomId: pre.id,
            outerPolyCm: outerPoly,
            innerPolyCm: innerPoly,
            dropCm: defaults.droppedCeiling.dropCm,
            coveLipCm: defaults.droppedCeiling.coveLipCm,
            ledEnabled: defaults.droppedCeiling.ledEnabled,
            ledKelvin: defaults.droppedCeiling.ledKelvin,
            ledStrength: defaults.droppedCeiling.ledStrength,
            ledPerimeterCm: round2(ledPerimeterCm),
            spotPositionsCm,
            spotPowerW: defaults.droppedCeiling.spotPowerW,
          };
        }
      }
    }

    // Filter holes strictly inside this room before triangulating
    const localFloorHoles = floorHolePolys.filter((hp) =>
      hp.every((v) => pointInPolygon(v, poly) || minDistanceToPolygonBoundary(v, poly) <= 18),
    );
    const localCeilHoles = ceilingHolePolys.filter((hp) =>
      hp.every((v) => pointInPolygon(v, poly) || minDistanceToPolygonBoundary(v, poly) <= 18),
    );

    const floorTrianglesCm = triangulatePolygonWithHoles(poly, localFloorHoles);
    const ceilingTrianglesCm = triangulatePolygonWithHoles(poly, localCeilHoles);
    const floorHoleAreaCm2 = localFloorHoles.reduce((s, h) => s + Math.abs(signedPolygonAreaCm2(h)), 0);

    compiledRooms.push({
      id: pre.id,
      storyIndex: storyIdx,
      name: pre.name,
      polygonCm: poly,
      floorTrianglesCm,
      ceilingTrianglesCm,
      areaM2: round2(Math.max(0, pre.areaCm2 - floorHoleAreaCm2) / 10000),
      centroidCm: interiorPt,
      boundsCm: { minX, minY, maxX, maxY },
      floorMaterialId,
      wallMaterialId,
      ceilingMaterialId,
      baseboardRuns,
      curtainPelmets,
      droppedCeiling,
    });
  }

  // 7. Compile Balconies / Terraces with automatic or explicit railing edges
  const compiledBalconies: CompiledBalcony[] = [];
  for (let bi = 0; bi < (storyInput.balconies ?? []).length; bi++) {
    const b = storyInput.balconies![bi];
    const poly = rectOrPolyToCcw(b.rectCm, b.polygonCm);
    if (poly.length < 3) continue;
    const areaCm2 = Math.abs(signedPolygonAreaCm2(poly));
    const trianglesCm = triangulatePolygonWithHoles(poly, []);
    const railingEdges: CompiledBalconyRailingEdge[] = [];

    for (let ei = 0; ei < poly.length; ei++) {
      const p0 = poly[ei];
      const p1 = poly[(ei + 1) % poly.length];
      const elen = dist2(p0, p1);
      if (elen < 20) continue;
      const ex = (p1[0] - p0[0]) / elen;
      const ey = (p1[1] - p0[1]) / elen;
      // Outward normal for CCW polygon is right normal (ey, -ex)
      const outN: Vec2Cm = [round2(ey), round2(-ex)];
      const mid: Vec2Cm = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];

      let cardinal: CardinalEdge = 'south';
      if (Math.abs(outN[1]) >= Math.abs(outN[0])) {
        cardinal = outN[1] < 0 ? 'south' : 'north';
      } else {
        cardinal = outN[0] < 0 ? 'west' : 'east';
      }

      let includeEdge = false;
      if (Array.isArray(b.railingEdges) && b.railingEdges.length > 0) {
        includeEdge = b.railingEdges.includes(cardinal);
      } else {
        // Auto-detect exposed edges not touching any exterior wall
        const touchesWall = compiledWalls.some(
          (w) => pointToSegmentDistCm(mid, w.trimmedStartCm, w.trimmedEndCm) <= w.thicknessCm / 2 + 12,
        );
        includeEdge = !touchesWall;
      }

      if (includeEdge) {
        railingEdges.push({
          startCm: p0,
          endCm: p1,
          outwardNormal: outN,
          lengthCm: round2(elen),
        });
      }
    }

    compiledBalconies.push({
      id: b.id || `balc-${storyIdx}-${bi + 1}`,
      storyIndex: storyIdx,
      name: b.name || `Balkon ${bi + 1}`,
      polygonCm: poly,
      trianglesCm,
      areaM2: round2(areaCm2 / 10000),
      stepDownCm: clampNum(Number(b.stepDownCm ?? 3), 0, 15),
      railingStyle: b.railingStyle ?? 'glass',
      railingHeightCm: clampNum(Number(b.railingHeightCm ?? 105), 85, 130),
      railingEdges,
      floorMaterialId: b.floorMaterialId || defaults.materials.balconyFloorId,
    });
  }

  // 8. Continuous Structural Floor Slab covering full exterior wall envelope (with stairwell holes cut cleanly!)
  const envPts: Vec2Cm[] = [];
  for (const w of compiledWalls) {
    const ht = w.thicknessCm / 2;
    envPts.push(
      [w.trimmedStartCm[0] + w.normal[0] * ht, w.trimmedStartCm[1] + w.normal[1] * ht],
      [w.trimmedStartCm[0] - w.normal[0] * ht, w.trimmedStartCm[1] - w.normal[1] * ht],
      [w.trimmedEndCm[0] + w.normal[0] * ht, w.trimmedEndCm[1] + w.normal[1] * ht],
      [w.trimmedEndCm[0] - w.normal[0] * ht, w.trimmedEndCm[1] - w.normal[1] * ht],
    );
  }
  let structuralSlabPolyCm: Vec2Cm[] = [];
  if (envPts.length >= 3) {
    const sMinX = round2(Math.min(...envPts.map((p) => p[0])));
    const sMaxX = round2(Math.max(...envPts.map((p) => p[0])));
    const sMinY = round2(Math.min(...envPts.map((p) => p[1])));
    const sMaxY = round2(Math.max(...envPts.map((p) => p[1])));
    structuralSlabPolyCm = ensureCcwPolygon([
      [sMinX, sMinY],
      [sMaxX, sMinY],
      [sMaxX, sMaxY],
      [sMinX, sMaxY],
    ]);
  }
  const structuralSlabTrianglesCm = structuralSlabPolyCm.length >= 3
    ? triangulatePolygonWithHoles(structuralSlabPolyCm, floorHolePolys)
    : [];

  // 9. Smart Collision-Free Interior 2-Point Architectural Cameras per Major Room
  const storyCameras: CompiledCameraSpec[] = [];
  if (defaults.addStarterCamera || defaults.generateRoomCameras) {
    const sortedRooms = [...compiledRooms].sort((a, b) => b.areaM2 - a.areaM2);
    const roomsForCams = defaults.generateRoomCameras
      ? sortedRooms.filter((rm, idx) => idx === 0 || rm.areaM2 >= 11).slice(0, 3)
      : sortedRooms.slice(0, 1);

    for (const rm of roomsForCams) {
      // Pick the corner vertex inside the room that gives the longest clear diagonal view
      let bestCamPt: Vec2Cm = rm.centroidCm;
      let bestDist = -1;
      for (const v of rm.polygonCm) {
        const dx = rm.centroidCm[0] - v[0];
        const dy = rm.centroidCm[1] - v[1];
        const d = Math.hypot(dx, dy);
        if (d < 50) continue;
        const step = Math.min(72, d * 0.35);
        const cand: Vec2Cm = [round2(v[0] + (dx / d) * step), round2(v[1] + (dy / d) * step)];
        if (pointInPolygon(cand, rm.polygonCm) && minDistanceToPolygonBoundary(cand, rm.polygonCm) >= 32) {
          if (d > bestDist) {
            bestDist = d;
            bestCamPt = cand;
          }
        }
      }
      const safeSlug = rm.id.replace(/[^a-zA-Z0-9_]+/g, '_');
      storyCameras.push({
        id: `MK_Cam_S${storyIdx}_${safeSlug}`,
        label: `${rm.name} (24mm)`,
        storyIndex: storyIdx,
        kind: 'interior',
        locationCm: [bestCamPt[0], bestCamPt[1], round2(floorElevationCm + 150)],
        targetCm: [rm.centroidCm[0], rm.centroidCm[1], round2(floorElevationCm + 145)],
        lensMm: 24,
      });
    }
  }

  return {
    compiled: {
      storyIndex: storyIdx,
      name: storyInput.name || (storyIdx === 0 ? 'Zemin Kat' : `${storyIdx}. Kat`),
      floorElevationCm,
      slabThicknessCm,
      ceilingHeightCm: safeCeilingH,
      walls: compiledWalls,
      rooms: compiledRooms,
      columns: compiledColumns,
      balconies: compiledBalconies,
      stairs: compiledStairs,
      slabVoids: compiledVoids,
      structuralSlabPolyCm,
      structuralSlabTrianglesCm,
      cameras: storyCameras,
      autoSynthesizedWalls,
    },
    generatedUpperVoids,
  };
}

// ============================================================================
// TOP-LEVEL MULTI-STORY & SINGLE-STORY FLOORPLAN COMPILER
// ============================================================================

export function compileFloorplanGeometry(input: FloorplanSchemaInput): CompiledFloorplan {
  const diagnostics: FloorplanDiagnostic[] = [];
  const defaults = resolveDefaults(input.defaults);
  const projectName =
    String(input.projectName || 'MimarKatalog_Yapi_Kabugu')
      .trim()
      .replace(/[^\p{L}\p{N}_-]+/gu, '_')
      .slice(0, 64) || 'MimarKatalog_Yapi_Kabugu';

  // Normalize single-story OR multi-story input into an ordered list of stories
  const normalizedStories: FloorplanStoryInput[] =
    Array.isArray(input.stories) && input.stories.length > 0
      ? input.stories.map((s, idx) => ({
          ...s,
          storyIndex: Number.isFinite(Number(s.storyIndex)) ? Math.round(Number(s.storyIndex)) : idx,
          name: s.name || (idx === 0 ? 'Zemin Kat' : `${idx}. Kat`),
        }))
      : [
          {
            storyIndex: Math.max(0, Math.round(Number(input.storyIndex ?? 0))),
            name: Number(input.storyIndex ?? 0) === 0 ? 'Zemin Kat' : `${input.storyIndex}. Kat`,
            floorElevationCm: Number.isFinite(Number(input.floorElevationCm)) ? Number(input.floorElevationCm) : 0,
            slabThicknessCm: Number(input.slabThicknessCm ?? 20),
            ceilingHeightCm: Number(input.ceilingHeightCm ?? 290),
            rooms: input.rooms ?? [],
            walls: input.walls ?? [],
            columns: input.columns ?? [],
            balconies: input.balconies ?? [],
            stairs: input.stairs ?? [],
            slabVoids: input.slabVoids ?? [],
          },
        ];

  // Auto-stack story floor elevations cumulatively when omitted on upper floors
  let runningElevation = Number(normalizedStories[0]?.floorElevationCm ?? 0);
  for (let i = 0; i < normalizedStories.length; i++) {
    const st = normalizedStories[i];
    if (i === 0) {
      st.floorElevationCm = Number.isFinite(Number(st.floorElevationCm)) ? Number(st.floorElevationCm) : 0;
      runningElevation = st.floorElevationCm + Number(st.ceilingHeightCm || 290) + Number(st.slabThicknessCm ?? 20);
    } else {
      if (!Number.isFinite(Number(st.floorElevationCm))) {
        st.floorElevationCm = round2(runningElevation);
      }
      runningElevation = Number(st.floorElevationCm) + Number(st.ceilingHeightCm || 290) + Number(st.slabThicknessCm ?? 20);
    }
  }

  const compiledStories: CompiledStory[] = [];
  let pendingUpperVoids: CompiledSlabVoid[] = [];

  for (let i = 0; i < normalizedStories.length; i++) {
    const { compiled, generatedUpperVoids } = compileSingleStory(
      normalizedStories[i],
      defaults,
      pendingUpperVoids,
      i < normalizedStories.length - 1,
      diagnostics,
    );
    compiledStories.push(compiled);
    pendingUpperVoids = generatedUpperVoids;
  }

  // Flatten all story collections for full backwards-compatibility
  const allWalls = compiledStories.flatMap((s) => s.walls);
  const allRooms = compiledStories.flatMap((s) => s.rooms);
  const allColumns = compiledStories.flatMap((s) => s.columns);
  const allBalconies = compiledStories.flatMap((s) => s.balconies);
  const allStairs = compiledStories.flatMap((s) => s.stairs);
  const allSlabVoids = compiledStories.flatMap((s) => s.slabVoids);
  const allCameras = compiledStories.flatMap((s) => s.cameras);

  // Collect all referenced PBR Material IDs
  const referencedIds = new Set<string>([
    defaults.materials.exteriorWallId,
    defaults.materials.interiorWallId,
    defaults.materials.floorId,
    defaults.materials.ceilingId,
    defaults.materials.baseboardId,
    defaults.materials.doorFrameId,
    defaults.materials.doorLeafId,
    defaults.materials.windowFrameId,
    defaults.materials.sillId,
    'tr-pbr-brut-mimari-beton',
    'tr-proc-low-e-arch-glass',
    'tr-proc-led-warm-cove-3000k',
  ]);
  if (defaults.roof.enabled) {
    if (defaults.roof.roofMaterialId) referencedIds.add(defaults.roof.roofMaterialId);
    if (defaults.roof.copingMaterialId) referencedIds.add(defaults.roof.copingMaterialId);
  }
  for (const w of allWalls) {
    referencedIds.add(w.innerMaterialId);
    referencedIds.add(w.outerMaterialId);
    for (const b of w.solidBoxes) {
      referencedIds.add(b.posSideMaterialId);
      referencedIds.add(b.negSideMaterialId);
    }
    for (const op of w.openings) {
      if (op.materialId) referencedIds.add(op.materialId);
    }
  }
  for (const r of allRooms) {
    referencedIds.add(r.floorMaterialId);
    referencedIds.add(r.wallMaterialId);
    referencedIds.add(r.ceilingMaterialId);
  }
  for (const c of allColumns) referencedIds.add(c.materialId);
  for (const b of allBalconies) referencedIds.add(b.floorMaterialId);
  for (const s of allStairs) referencedIds.add(s.treadMaterialId);

  for (const mid of referencedIds) {
    if (!PBR_BY_ID.has(mid)) {
      diagnostics.push({
        severity: 'warning',
        code: 'UNKNOWN_PBR_MATERIAL_ID',
        targetId: mid,
        messageTr: `"${mid}" PBR malzeme kimliği 206 malzemelik katalogda bulunamadı; Blender betiğinde nötr mimari fallback kullanılacak.`,
      });
    }
  }

  // Overall footprint bounds & building height
  const allPts: Vec2Cm[] = [];
  for (const w of allWalls) {
    const ht = w.thicknessCm / 2;
    allPts.push(
      [w.trimmedStartCm[0] + w.normal[0] * ht, w.trimmedStartCm[1] + w.normal[1] * ht],
      [w.trimmedStartCm[0] - w.normal[0] * ht, w.trimmedStartCm[1] - w.normal[1] * ht],
      [w.trimmedEndCm[0] + w.normal[0] * ht, w.trimmedEndCm[1] + w.normal[1] * ht],
      [w.trimmedEndCm[0] - w.normal[0] * ht, w.trimmedEndCm[1] - w.normal[1] * ht],
    );
  }
  for (const r of allRooms) allPts.push(...r.polygonCm);
  for (const b of allBalconies) allPts.push(...b.polygonCm);

  const bMinX = allPts.length ? Math.min(...allPts.map((p) => p[0])) : 0;
  const bMaxX = allPts.length ? Math.max(...allPts.map((p) => p[0])) : 600;
  const bMinY = allPts.length ? Math.min(...allPts.map((p) => p[1])) : 0;
  const bMaxY = allPts.length ? Math.max(...allPts.map((p) => p[1])) : 450;

  const topStory = compiledStories[compiledStories.length - 1];
  const totalBuildingHeightCm = topStory
    ? round2(
        topStory.floorElevationCm +
          topStory.ceilingHeightCm +
          topStory.slabThicknessCm +
          (defaults.roof.enabled ? defaults.roof.parapetHeightCm : 0),
      )
    : 310;

  // Add 3/4 Exterior Hero Camera if enabled
  if (defaults.generateExteriorCamera && allPts.length > 0) {
    const diag = Math.hypot(bMaxX - bMinX, bMaxY - bMinY);
    const centerX = (bMinX + bMaxX) / 2;
    const centerY = (bMinY + bMaxY) / 2;
    allCameras.push({
      id: `MK_Cam_Exterior_Hero`,
      label: 'Dış Cephe 3/4 Hero (35mm)',
      storyIndex: 0,
      kind: 'exterior',
      locationCm: [
        round2(bMinX - diag * 0.48),
        round2(bMinY - diag * 0.62),
        round2(Math.max(220, totalBuildingHeightCm * 0.55)),
      ],
      targetCm: [round2(centerX), round2(centerY), round2(totalBuildingHeightCm * 0.42)],
      lensMm: 35,
    });
  }

  let doorCount = 0;
  let slidingDoorCount = 0;
  let windowCount = 0;
  let archwayCount = 0;
  let nicheCount = 0;
  let solidSegmentCount = 0;
  let totalWallAreaCm2 = 0;
  for (const w of allWalls) {
    solidSegmentCount += w.solidBoxes.length;
    for (const box of w.solidBoxes) {
      totalWallAreaCm2 += (box.u1Cm - box.u0Cm) * (box.z1Cm - box.z0Cm);
    }
    for (const op of w.openings) {
      if (op.kind === 'door') doorCount++;
      else if (op.kind === 'sliding_door') slidingDoorCount++;
      else if (op.kind === 'window') windowCount++;
      else if (op.kind === 'niche') nicheCount++;
      else archwayCount++;
    }
  }

  let baseboardCm = 0;
  let pelmetCm = 0;
  let ledCm = 0;
  let spotLightCount = 0;
  for (const r of allRooms) {
    for (const b of r.baseboardRuns) baseboardCm += b.lengthCm;
    for (const p of r.curtainPelmets) pelmetCm += p.lengthCm;
    if (r.droppedCeiling?.ledEnabled) ledCm += r.droppedCeiling.ledPerimeterCm;
    if (r.droppedCeiling) spotLightCount += r.droppedCeiling.spotPositionsCm.length;
  }

  const firstStory = compiledStories[0];
  const primaryCam = allCameras[0] ?? {
    locationCm: [100, 100, 150] as [number, number, number],
    targetCm: [300, 250, 145] as [number, number, number],
  };
  const hasErrors = diagnostics.some((d) => d.severity === 'error');

  return {
    valid: !hasErrors && allWalls.length > 0 && allRooms.length > 0,
    projectName,
    storyIndex: firstStory?.storyIndex ?? 0,
    floorElevationCm: firstStory?.floorElevationCm ?? 0,
    slabThicknessCm: firstStory?.slabThicknessCm ?? 20,
    ceilingHeightCm: firstStory?.ceilingHeightCm ?? 290,
    defaults,
    walls: allWalls,
    rooms: allRooms,
    columns: allColumns,
    balconies: allBalconies,
    stairs: allStairs,
    slabVoids: allSlabVoids,
    cameras: allCameras,
    stories: compiledStories,
    diagnostics,
    metrics: {
      storyCount: compiledStories.length,
      roomCount: allRooms.length,
      totalFloorAreaM2: round2(allRooms.reduce((s, r) => s + r.areaM2, 0)),
      balconyAreaM2: round2(allBalconies.reduce((s, b) => s + b.areaM2, 0)),
      wallCount: allWalls.length,
      exteriorWallCount: allWalls.filter((w) => w.kind === 'exterior').length,
      interiorWallCount: allWalls.filter((w) => w.kind !== 'exterior').length,
      solidSegmentCount,
      totalWallAreaM2: round2(totalWallAreaCm2 / 10000),
      doorCount,
      slidingDoorCount,
      windowCount,
      archwayCount,
      nicheCount,
      columnCount: allColumns.length,
      balconyCount: allBalconies.length,
      stairCount: allStairs.length,
      slabVoidCount: allSlabVoids.length,
      spotLightCount,
      cameraCount: allCameras.length,
      baseboardTotalLengthM: round2(baseboardCm / 100),
      curtainPelmetTotalLengthM: round2(pelmetCm / 100),
      coveLedTotalLengthM: round2(ledCm / 100),
      boundsCm: {
        minX: round2(bMinX),
        minY: round2(bMinY),
        maxX: round2(bMaxX),
        maxY: round2(bMaxY),
        width: round2(bMaxX - bMinX),
        depth: round2(bMaxY - bMinY),
      },
      totalBuildingHeightCm,
      referencedMaterialIds: Array.from(referencedIds),
    },
    starterCamera: {
      locationCm: primaryCam.locationCm,
      targetCm: primaryCam.targetCm,
    },
  };
}

export function generateFloorplanAiSystemPrompt(origin: string): string {
  return `MimarKatalog — JSON Kat Planı → 3D Yapı Kabuğu Derleyicisi v2.0 Talimatı (Blender 5.3)

KURALLAR:
1. Blender'da duvar, pencere boşluğu, merdiven boşluğu, süpürgelik, perde havuzu, niş veya asma tavanı ASLA ham bpy / Boolean koduyla çizme.
2. Bunun yerine yalnızca temiz 1:1 santimetre JSON kat planı üret ve şu uç noktaya POST et:
   POST ${origin}/api/v1/floorplan/compile?format=python&autoHeal=1
   Content-Type: application/json
   (Not: \`autoHeal=1\` ile 3.5 cm altı köşe sapmaları, eksik duvarlar ve tahmini PBR isimleri derleme öncesinde otomatik onarılır.)
3. Tek katlı daireler için \`rooms\` + \`walls\`, çok katlı dubleks/apartmanlar için \`stories: [...]\` dizisini kullan.
   Duvar koordinatı hesaplamak istemezsen yalnızca \`rooms\` ver — derleyici dış (20 cm) ve iç/ıslak (10/15 cm) duvarları otomatik sentezler!
4. Derleyici Blender 5.3'te şu mimari elemanları sıfır Boolean hatasıyla kurar:
   - Oda-bazlı duvar yüzey bölme (aynı dış/iç duvar banyoda traverten, yatak odasında kireç sıva alır)
   - Concave L-tipi odalar + merdiven/galeri boşluklu delikli döşemeler (\`stairs\` + \`autoCutUpperSlab: true\` veya \`slabVoids\`)
   - Kapı/sürme/kemer zemin eşikleri (sıfır ışık sızıntısı), ışıklı duvar nişleri (\`kind: "niche"\`), taşıyıcı kolonlar (\`columns\`), cam korkuluklu balkon/teraslar (\`balconies\`) ve çatı parapet + harpuşta (\`roof\`)
   - Klasik veya gizli gölge-derz süpürgelik, 18 cm perde havuzu (çift ray + perde LED), 3000K gizli LED asma tavan + gömme spot ışıklar, 1.8 mm mimari köşe bevel ve 1:1 metrik UV
   - Her büyük oda için 2-nokta 24mm iç kamera + 3/4 dış cephe Hero kamerası + Blender 5.3 MULTIPLE_SCATTERING güneş/gökyüzü
   - Tüm nesnelerde Spatial QA v1.1 uyumlu \`mk_role\`, \`mk_floor_level\` ve \`mk_door_*\` etiketleri

HIZLI JSON ŞEMA ÖZETİ (v2.0):
{
  "schemaVersion": "2.0",
  "projectName": "Proje_Adi",
  "units": "cm",
  "defaults": {
    "exteriorWallThicknessCm": 25,
    "interiorWallThicknessCm": 12,
    "microBevelMm": 1.8,
    "baseboard": { "enabled": true, "style": "classic", "heightCm": 10 },
    "droppedCeiling": { "enabled": true, "dropCm": 16, "ledKelvin": 3000, "spotLightsEnabled": true },
    "roof": { "enabled": true, "parapetHeightCm": 70 }
  },
  "stories": [
    {
      "storyIndex": 0,
      "name": "Zemin Kat",
      "ceilingHeightCm": 320,
      "rooms": [{ "id": "salon", "name": "Salon", "rectCm": { "x": 12.5, "y": 12.5, "width": 600, "depth": 480 } }],
      "walls": [{ "id": "w1", "startCm": [0, 0], "endCm": [625, 0], "kind": "exterior", "openings": [
        { "id": "s1", "kind": "sliding_door", "offsetCm": 120, "widthCm": 320, "heightCm": 260, "sillCm": 0, "panes": 3 }
      ]}],
      "columns": [{ "id": "c1", "xCm": 580, "yCm": 440, "widthCm": 35, "depthCm": 35, "shape": "rect" }],
      "balconies": [{ "id": "b1", "name": "Teras", "rectCm": { "x": 0, "y": -220, "width": 625, "depth": 207.5 }, "railingStyle": "glass" }],
      "stairs": [{ "id": "st1", "kind": "l_shaped", "xCm": 40, "yCm": 260, "widthCm": 105, "runLengthCm": 240, "autoCutUpperSlab": true }]
    }
  ]
}`;
}

// Suppress unused import lint if mergeIntervals is re-exported/used elsewhere
export { mergeIntervals, SHELL_BUILD_JSON_START, SHELL_BUILD_JSON_END };
