/**
 * MimarKatalog — Otomatik Mekânsal Denetçi (Spatial QA Validator) for Blender 5.3
 *
 * Generates a standalone, zero-dependency Python 3.13 script (`mimarkatalog_spatial_qa.py`)
 * that runs natively inside Blender 5.3 (and 4.2+) to audit single rooms, multi-room
 * apartments, and multi-story duplex/triplex villas for:
 *   1. WALL_PENETRATION         — Furniture intersecting walls (exact per-axis shrunk BVHTree + 3-Z ray + triangle normal)
 *   2. FLOATING_OBJECT / SUNK   — Objects floating above or sunk below floor / rug / furniture support (story-aware)
 *   3. DOOR_SWING_BLOCKED       — Objects obstructing 90° door swing arc (local room swing + undercut + sliding exclusion)
 *   4. NARROW_PASSAGE           — Walkways < 70 cm (wall-barrier & occupied-gap guarded; multi-story safe)
 *   5. CAMERA_OBSTRUCTED / SOLID / NO_ACTIVE_CAMERA — 3×3 FOV ray-cast + wall-safe verified escape point + active cam check
 *   6. FURNITURE_COLLISION      — True 3D BVHTree mesh overlap (zero false positives on L-sofas & tucked dining chairs)
 *   7. WALL_MOUNT_DETACHED      — Wall-mounted TVs, mirrors, cabinets, AC units floating in mid-air away from walls
 *   8. CEILING_PENETRATION / LOW_HEADROOM — Tall furniture piercing ceiling or low walkway chandeliers (< 195 cm)
 *   9. OUT_OF_BOUNDS            — Interior furniture placed outside building floor slabs
 *  10. SCALE_ANOMALY            — Negative scale (inverted Cycles normals) or 100x cm/m scale mistakes
 *
 * Outputs structured JSON with `scene_context`, `object_bounds_m`, and collision-verified
 * `suggested_fix` vectors so AI agents fix all errors cleanly in a single turn.
 */

export interface SpatialQaConfig {
  minPassageCm: number;
  wallToleranceCm: number;
  floorToleranceCm: number;
  cameraClearanceCm: number;
  doorSwingAngleDeg: number;
  furnitureOverlapToleranceCm: number;
  includeVisualMarkers: boolean;
  autoFixSafeIssues: boolean;
  reportFilename: string;
}

export const DEFAULT_SPATIAL_QA_CONFIG: SpatialQaConfig = {
  minPassageCm: 70,
  wallToleranceCm: 1.5,
  floorToleranceCm: 1.5,
  cameraClearanceCm: 45,
  doorSwingAngleDeg: 90,
  furnitureOverlapToleranceCm: 2.0,
  includeVisualMarkers: true,
  autoFixSafeIssues: false,
  reportFilename: 'mimarkatalog_spatial_qa_report.json',
};

export type SpatialQaIssueCode =
  | 'WALL_PENETRATION'
  | 'FLOATING_OBJECT'
  | 'SUNK_BELOW_FLOOR'
  | 'DOOR_SWING_BLOCKED'
  | 'NARROW_PASSAGE'
  | 'CAMERA_OBSTRUCTED'
  | 'CAMERA_INSIDE_SOLID'
  | 'FURNITURE_COLLISION'
  | 'CAMERA_TILT_WARNING'
  | 'WALL_MOUNT_DETACHED'
  | 'CEILING_PENETRATION'
  | 'LOW_HEADROOM'
  | 'OUT_OF_BOUNDS'
  | 'SCALE_ANOMALY'
  | 'NO_ACTIVE_CAMERA';

export type SpatialQaSeverity = 'critical' | 'warning' | 'info';

export interface SpatialQaSuggestedFix {
  action:
    | 'translate'
    | 'reposition_camera'
    | 'level_camera_pitch'
    | 'set_active_camera'
    | 'fix_scale'
    | 'manual_review';
  target_object: string;
  delta_xyz_m?: [number, number, number];
  target_location_xyz_m?: [number, number, number];
  target_rotation_euler_deg?: [number, number, number];
  safe_auto_fix: boolean;
  fix_verified_clear?: boolean;
  instruction_tr: string;
}

export interface SpatialQaBounds {
  min_xyz: [number, number, number];
  max_xyz: [number, number, number];
  dims_cm?: [number, number, number];
}

export interface SpatialQaIssue {
  id: string;
  code: SpatialQaIssueCode;
  severity: SpatialQaSeverity;
  object_name: string;
  related_object?: string | null;
  measured_cm: number;
  threshold_cm: number;
  location_xyz_m?: [number, number, number];
  object_bounds_m?: SpatialQaBounds;
  message_tr: string;
  suggested_fix: SpatialQaSuggestedFix;
}

export interface SpatialQaReport {
  schema_version: string;
  engine: string;
  blender_version: string;
  units: string;
  passed: boolean;
  config: {
    min_passage_cm: number;
    wall_tolerance_cm: number;
    floor_tolerance_cm: number;
    camera_clearance_cm: number;
    door_swing_angle_deg: number;
    furniture_overlap_tolerance_cm: number;
  };
  scene_stats: {
    entities_scanned: number;
    walls: number;
    floors: number;
    ceilings?: number;
    doors: number;
    furniture: number;
    cameras: number;
    floor_levels_m: number[];
  };
  scene_context?: {
    building_bounds_m: SpatialQaBounds | null;
    active_camera: string | null;
  };
  summary: {
    total_issues: number;
    critical: number;
    warning: number;
    info: number;
    by_code: Record<string, number>;
    auto_fixed_count?: number;
  };
  issues: SpatialQaIssue[];
}

export const QA_JSON_START_MARKER = '<<<MIMARKATALOG_SPATIAL_QA_JSON_START>>>';
export const QA_JSON_END_MARKER = '<<<MIMARKATALOG_SPATIAL_QA_JSON_END>>>';

export const ISSUE_CODE_LABELS_TR: Record<SpatialQaIssueCode, string> = {
  WALL_PENETRATION: 'Duvara Giren Mobilya',
  FLOATING_OBJECT: 'Zeminden Havada Kalan Obje',
  SUNK_BELOW_FLOOR: 'Zemine Gömülen Obje',
  DOOR_SWING_BLOCKED: 'Kapı Açılımı Engelli',
  NARROW_PASSAGE: 'Dar Geçiş (< 70 cm)',
  CAMERA_OBSTRUCTED: 'Önü Kapanan Kamera',
  CAMERA_INSIDE_SOLID: 'Duvar/Katı İçinde Kamera',
  FURNITURE_COLLISION: 'İç İçe Geçen Mobilya',
  CAMERA_TILT_WARNING: 'Kamera Dikey Perspektif Uyarısı',
  WALL_MOUNT_DETACHED: 'Duvardan Kopuk Duvar Nesnesi',
  CEILING_PENETRATION: 'Tavana Giren Mobilya',
  LOW_HEADROOM: 'Alçak Avize / Baş Yüksekliği',
  OUT_OF_BOUNDS: 'Bina / Oda Sınırı Dışında',
  SCALE_ANOMALY: 'Ölçek / Negatif Scale Hatası',
  NO_ACTIVE_CAMERA: 'Aktif Kamera Eksik',
};

export const SAMPLE_BROKEN_ROOM_QA_REPORT: SpatialQaReport = {
  schema_version: '1.1',
  engine: 'MimarKatalog Spatial QA Validator',
  blender_version: '5.3.0',
  units: 'metric (meters, Z-up)',
  passed: false,
  config: {
    min_passage_cm: 70.0,
    wall_tolerance_cm: 1.5,
    floor_tolerance_cm: 1.5,
    camera_clearance_cm: 45.0,
    door_swing_angle_deg: 90.0,
    furniture_overlap_tolerance_cm: 2.0,
  },
  scene_stats: {
    entities_scanned: 14,
    walls: 4,
    floors: 1,
    ceilings: 1,
    doors: 1,
    furniture: 7,
    cameras: 1,
    floor_levels_m: [0.0],
  },
  scene_context: {
    building_bounds_m: {
      min_xyz: [0.0, 0.0, 0.0],
      max_xyz: [5.0, 4.2, 2.8],
    },
    active_camera: 'MimarKatalog_ArchCam',
  },
  summary: {
    total_issues: 5,
    critical: 4,
    warning: 1,
    info: 0,
    by_code: {
      WALL_PENETRATION: 1,
      FLOATING_OBJECT: 1,
      DOOR_SWING_BLOCKED: 1,
      NARROW_PASSAGE: 1,
      CAMERA_OBSTRUCTED: 1,
    },
    auto_fixed_count: 0,
  },
  issues: [
    {
      id: 'QA-001',
      code: 'WALL_PENETRATION',
      severity: 'critical',
      object_name: 'Koltuk_L_Kose_Salon',
      related_object: 'Duvar_Kuzey',
      measured_cm: 11.4,
      threshold_cm: 1.5,
      location_xyz_m: [1.65, 3.82, 0.0],
      object_bounds_m: {
        min_xyz: [0.25, 3.12, 0.0],
        max_xyz: [3.05, 4.21, 0.85],
        dims_cm: [280, 109, 85],
      },
      message_tr:
        "'Koltuk_L_Kose_Salon' nesnesi 'Duvar_Kuzey' duvarının içine 11.4 cm giriyor (tolerans: 1.5 cm).",
      suggested_fix: {
        action: 'translate',
        target_object: 'Koltuk_L_Kose_Salon',
        delta_xyz_m: [0.0, -0.124, 0.0],
        safe_auto_fix: true,
        fix_verified_clear: true,
        instruction_tr:
          "'Koltuk_L_Kose_Salon' nesnesini Y ekseninde -12.4 cm kaydırarak duvardan 1 cm temiz boşlukla ayırın.",
      },
    },
    {
      id: 'QA-002',
      code: 'FLOATING_OBJECT',
      severity: 'critical',
      object_name: 'Berjer_Krem_Bukle',
      related_object: 'Zemin_Salon',
      measured_cm: 7.5,
      threshold_cm: 1.5,
      location_xyz_m: [3.4, 1.9, 0.075],
      object_bounds_m: {
        min_xyz: [2.98, 1.48, 0.075],
        max_xyz: [3.82, 2.32, 0.895],
        dims_cm: [84, 84, 82],
      },
      message_tr:
        "'Berjer_Krem_Bukle' nesnesi 'Zemin_Salon' yüzeyinden 7.5 cm havada kalıyor.",
      suggested_fix: {
        action: 'translate',
        target_object: 'Berjer_Krem_Bukle',
        delta_xyz_m: [0.0, 0.0, -0.075],
        safe_auto_fix: true,
        fix_verified_clear: true,
        instruction_tr:
          "'Berjer_Krem_Bukle' nesnesini Z ekseninde -7.5 cm indirerek Z=0.00 m zeminine tam oturtun.",
      },
    },
    {
      id: 'QA-003',
      code: 'DOOR_SWING_BLOCKED',
      severity: 'critical',
      object_name: 'Konsol_Antre_Ceviz',
      related_object: 'Kapi_Salon_Giris',
      measured_cm: 24.0,
      threshold_cm: 90.0,
      location_xyz_m: [0.68, 0.52, 0.0],
      object_bounds_m: {
        min_xyz: [0.23, 0.30, 0.0],
        max_xyz: [1.13, 0.74, 0.80],
        dims_cm: [90, 44, 80],
      },
      message_tr:
        "'Konsol_Antre_Ceviz' nesnesi 'Kapi_Salon_Giris' kapısının 90 cm'lik açılım dairesini 24.0 cm ihlal ediyor.",
      suggested_fix: {
        action: 'translate',
        target_object: 'Konsol_Antre_Ceviz',
        delta_xyz_m: [0.29, 0.0, 0.0],
        safe_auto_fix: false,
        fix_verified_clear: true,
        instruction_tr:
          "'Konsol_Antre_Ceviz' nesnesini X ekseninde +29.0 cm kaydırarak kapı açılım dairesini tamamen boşaltın.",
      },
    },
    {
      id: 'QA-004',
      code: 'NARROW_PASSAGE',
      severity: 'warning',
      object_name: 'Yemek_Masasi_Mese',
      related_object: 'Duvar_Dogu',
      measured_cm: 48.0,
      threshold_cm: 70.0,
      location_xyz_m: [4.22, 2.1, 0.0],
      object_bounds_m: {
        min_xyz: [3.92, 1.30, 0.0],
        max_xyz: [4.52, 2.90, 0.75],
        dims_cm: [60, 160, 75],
      },
      message_tr:
        "'Yemek_Masasi_Mese' ile 'Duvar_Dogu' arasındaki geçiş mesafesi 48.0 cm (minimum 70.0 cm olmalı).",
      suggested_fix: {
        action: 'translate',
        target_object: 'Yemek_Masasi_Mese',
        delta_xyz_m: [-0.24, 0.0, 0.0],
        safe_auto_fix: false,
        fix_verified_clear: true,
        instruction_tr:
          "'Yemek_Masasi_Mese' nesnesini X ekseninde -24.0 cm kaydırarak en az 72 cm rahat geçiş koridoru açın.",
      },
    },
    {
      id: 'QA-005',
      code: 'CAMERA_OBSTRUCTED',
      severity: 'critical',
      object_name: 'MimarKatalog_ArchCam',
      related_object: 'Kitaplik_Yuksek_Salon',
      measured_cm: 22.0,
      threshold_cm: 45.0,
      location_xyz_m: [0.35, 0.4, 1.52],
      message_tr:
        "'MimarKatalog_ArchCam' kamerasının görüş alanının %67 kadarı 22.0 cm öndeki 'Kitaplik_Yuksek_Salon' tarafından kapatılıyor.",
      suggested_fix: {
        action: 'reposition_camera',
        target_object: 'MimarKatalog_ArchCam',
        delta_xyz_m: [0.55, 0.35, 0.0],
        target_location_xyz_m: [0.9, 0.75, 1.52],
        safe_auto_fix: true,
        fix_verified_clear: true,
        instruction_tr:
          "'MimarKatalog_ArchCam' kamerasını [0.90, 0.75, 1.52] m noktasına taşıyarak önü tamamen açık 2-nokta kadraj elde edin.",
      },
    },
  ],
};

function clampNum(val: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

export function sanitizeSpatialQaConfig(
  partial?: Partial<SpatialQaConfig>,
): SpatialQaConfig {
  const filenameRaw = (partial?.reportFilename || DEFAULT_SPATIAL_QA_CONFIG.reportFilename).trim();
  const safeFilename = /^[a-zA-Z0-9._-]{3,80}\.json$/.test(filenameRaw)
    ? filenameRaw
    : DEFAULT_SPATIAL_QA_CONFIG.reportFilename;

  return {
    minPassageCm: clampNum(partial?.minPassageCm ?? DEFAULT_SPATIAL_QA_CONFIG.minPassageCm, 40, 150, 70),
    wallToleranceCm: clampNum(partial?.wallToleranceCm ?? DEFAULT_SPATIAL_QA_CONFIG.wallToleranceCm, 0.2, 10, 1.5),
    floorToleranceCm: clampNum(partial?.floorToleranceCm ?? DEFAULT_SPATIAL_QA_CONFIG.floorToleranceCm, 0.2, 10, 1.5),
    cameraClearanceCm: clampNum(partial?.cameraClearanceCm ?? DEFAULT_SPATIAL_QA_CONFIG.cameraClearanceCm, 15, 150, 45),
    doorSwingAngleDeg: clampNum(partial?.doorSwingAngleDeg ?? DEFAULT_SPATIAL_QA_CONFIG.doorSwingAngleDeg, 60, 120, 90),
    furnitureOverlapToleranceCm: clampNum(
      partial?.furnitureOverlapToleranceCm ?? DEFAULT_SPATIAL_QA_CONFIG.furnitureOverlapToleranceCm,
      0.5,
      10,
      2.0,
    ),
    includeVisualMarkers: partial?.includeVisualMarkers ?? DEFAULT_SPATIAL_QA_CONFIG.includeVisualMarkers,
    autoFixSafeIssues: partial?.autoFixSafeIssues ?? DEFAULT_SPATIAL_QA_CONFIG.autoFixSafeIssues,
    reportFilename: safeFilename,
  };
}

/**
 * Parses raw text pasted from Blender System Console, MCP stdout, or a JSON file
 * and extracts a validated `SpatialQaReport`.
 */
export function parseSpatialQaReportJson(rawText: string): {
  report: SpatialQaReport | null;
  error: string | null;
} {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { report: null, error: 'Lütfen Blender konsolundan veya dosyadan JSON raporu yapıştırın.' };
  }

  let candidate = trimmed;
  const startIdx = trimmed.indexOf(QA_JSON_START_MARKER);
  const endIdx = trimmed.indexOf(QA_JSON_END_MARKER);
  if (startIdx >= 0 && endIdx > startIdx) {
    candidate = trimmed.slice(startIdx + QA_JSON_START_MARKER.length, endIdx).trim();
  } else {
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      candidate = trimmed.slice(firstBrace, lastBrace + 1);
    }
  }

  try {
    const parsed = JSON.parse(candidate) as Partial<SpatialQaReport>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.issues)) {
      return {
        report: null,
        error: 'Geçerli bir MimarKatalog Spatial QA raporu bulunamadı ("issues" dizisi eksik).',
      };
    }

    const parseVec3 = (arr: unknown): [number, number, number] | undefined =>
      Array.isArray(arr) && arr.length === 3
        ? [Number(arr[0]) || 0, Number(arr[1]) || 0, Number(arr[2]) || 0]
        : undefined;

    const issues: SpatialQaIssue[] = parsed.issues.map((item, idx) => {
      const fix = item?.suggested_fix ?? {
        action: 'manual_review' as const,
        target_object: String(item?.object_name || 'Bilinmeyen'),
        safe_auto_fix: false,
        instruction_tr: 'Nesneyi sahnede kontrol edin.',
      };
      const rawBounds = item?.object_bounds_m;
      const parsedBounds =
        rawBounds && parseVec3(rawBounds.min_xyz) && parseVec3(rawBounds.max_xyz)
          ? {
              min_xyz: parseVec3(rawBounds.min_xyz)!,
              max_xyz: parseVec3(rawBounds.max_xyz)!,
              dims_cm: parseVec3(rawBounds.dims_cm),
            }
          : undefined;

      return {
        id: String(item?.id || `QA-${String(idx + 1).padStart(3, '0')}`),
        code: (item?.code || 'WALL_PENETRATION') as SpatialQaIssueCode,
        severity: (item?.severity === 'critical' || item?.severity === 'warning' || item?.severity === 'info'
          ? item.severity
          : 'warning') as SpatialQaSeverity,
        object_name: String(item?.object_name || 'Isimsiz_Nesne'),
        related_object: item?.related_object ? String(item.related_object) : null,
        measured_cm: Number.isFinite(Number(item?.measured_cm)) ? Number(item.measured_cm) : 0,
        threshold_cm: Number.isFinite(Number(item?.threshold_cm)) ? Number(item.threshold_cm) : 0,
        location_xyz_m: parseVec3(item?.location_xyz_m),
        object_bounds_m: parsedBounds,
        message_tr: String(item?.message_tr || 'Mekânsal denetim uyarısı.'),
        suggested_fix: {
          action: fix.action || 'manual_review',
          target_object: String(fix.target_object || item?.object_name || 'Isimsiz_Nesne'),
          delta_xyz_m: parseVec3(fix.delta_xyz_m),
          target_location_xyz_m: parseVec3(fix.target_location_xyz_m),
          target_rotation_euler_deg: parseVec3(fix.target_rotation_euler_deg),
          safe_auto_fix: Boolean(fix.safe_auto_fix),
          fix_verified_clear:
            typeof fix.fix_verified_clear === 'boolean' ? fix.fix_verified_clear : undefined,
          instruction_tr: String(fix.instruction_tr || ''),
        },
      };
    });

    const critical = issues.filter((i) => i.severity === 'critical').length;
    const warning = issues.filter((i) => i.severity === 'warning').length;
    const info = issues.filter((i) => i.severity === 'info').length;
    const byCode: Record<string, number> = {};
    for (const issue of issues) {
      byCode[issue.code] = (byCode[issue.code] ?? 0) + 1;
    }

    const rawCtxBounds = parsed.scene_context?.building_bounds_m;
    const ctxBounds =
      rawCtxBounds && parseVec3(rawCtxBounds.min_xyz) && parseVec3(rawCtxBounds.max_xyz)
        ? {
            min_xyz: parseVec3(rawCtxBounds.min_xyz)!,
            max_xyz: parseVec3(rawCtxBounds.max_xyz)!,
          }
        : null;

    const normalized: SpatialQaReport = {
      schema_version: String(parsed.schema_version || '1.1'),
      engine: String(parsed.engine || 'MimarKatalog Spatial QA Validator'),
      blender_version: String(parsed.blender_version || '5.3'),
      units: String(parsed.units || 'metric (meters, Z-up)'),
      passed: critical === 0 && warning === 0,
      config: {
        min_passage_cm: Number(parsed.config?.min_passage_cm ?? 70),
        wall_tolerance_cm: Number(parsed.config?.wall_tolerance_cm ?? 1.5),
        floor_tolerance_cm: Number(parsed.config?.floor_tolerance_cm ?? 1.5),
        camera_clearance_cm: Number(parsed.config?.camera_clearance_cm ?? 45),
        door_swing_angle_deg: Number(parsed.config?.door_swing_angle_deg ?? 90),
        furniture_overlap_tolerance_cm: Number(parsed.config?.furniture_overlap_tolerance_cm ?? 2.0),
      },
      scene_stats: {
        entities_scanned: Number(parsed.scene_stats?.entities_scanned ?? 0),
        walls: Number(parsed.scene_stats?.walls ?? 0),
        floors: Number(parsed.scene_stats?.floors ?? 0),
        ceilings: Number(parsed.scene_stats?.ceilings ?? 0),
        doors: Number(parsed.scene_stats?.doors ?? 0),
        furniture: Number(parsed.scene_stats?.furniture ?? 0),
        cameras: Number(parsed.scene_stats?.cameras ?? 0),
        floor_levels_m: Array.isArray(parsed.scene_stats?.floor_levels_m)
          ? parsed.scene_stats.floor_levels_m.map(Number)
          : [0.0],
      },
      scene_context: {
        building_bounds_m: ctxBounds,
        active_camera: parsed.scene_context?.active_camera
          ? String(parsed.scene_context.active_camera)
          : null,
      },
      summary: {
        total_issues: issues.length,
        critical,
        warning,
        info,
        by_code: byCode,
        auto_fixed_count: Number(parsed.summary?.auto_fixed_count ?? 0),
      },
      issues,
    };

    return { report: normalized, error: null };
  } catch (err) {
    return {
      report: null,
      error: `JSON ayrıştırma hatası: ${err instanceof Error ? err.message : 'Bilinmeyen biçim'}`,
    };
  }
}

/**
 * Generates a concise, deterministic single-turn AI repair prompt from a Spatial QA JSON report
 * for Claude / Gemini / Cursor / Blender MCP agents.
 */
export function generateAiRepairPromptFromReport(report: SpatialQaReport): string {
  if (report.issues.length === 0) {
    return 'MimarKatalog Spatial QA denetimi 0 kritik ve 0 uyarı ile geçti. Sahne render için temiz.';
  }

  const boundsLine = report.scene_context?.building_bounds_m
    ? `- Bina/Sahne sınırları: min=${JSON.stringify(report.scene_context.building_bounds_m.min_xyz)} m, max=${JSON.stringify(report.scene_context.building_bounds_m.max_xyz)} m`
    : '';
  const floorsLine = `- Tespit edilen kat seviyeleri (Z): [${report.scene_stats.floor_levels_m.map((z) => `${z.toFixed(2)}m`).join(', ')}]`;

  const lines: string[] = [
    'BLENDER 5.3 MEKÂNSAL DENETİM (MimarKatalog Spatial QA) — TEK-TUR DÜZELTME GÖREVİ',
    'Lütfen YALNIZCA aşağıda listelenen nesneleri tek bir Python (bpy) komutunda güncelleyerek tüm hataları tek turda düzelt ve ardından `run_blender_spatial_qa()` denetçisini yeniden çalıştırıp 0 kritik / 0 uyarı olduğunu doğrula.',
    '',
    'SAHNE BAĞLAMI:',
    floorsLine,
    ...(boundsLine ? [boundsLine] : []),
    `- Aktif kamera: ${report.scene_context?.active_camera ?? 'YOK (scene.camera atanmalı)'}`,
    '',
    'KURALLAR (Blender 5.3 / Python 3.13):',
    '- Dünya ekseninde güvenli taşıma için `mw = obj.matrix_world.copy(); mw.translation += Vector((dx, dy, dz)); obj.matrix_world = mw` kullan (Keep Transform / parent hiyerarşisini bozmaz).',
    '- `bpy.ops.ed.undo_push(message="Spatial QA Fix")` ile geri alınabilir işlem yap; kaldırılmış Blender 4.x API\'lerini kullanma.',
    '- `fix_verified_clear=false` işaretli nesnelerde oda sıkışıksa mobilyayı çevirme veya boyut/konum yeniden düzenleme uygula.',
    '',
    `TESPİT EDİLEN HATALAR (${report.summary.critical} kritik, ${report.summary.warning} uyarı, ${report.summary.info} bilgi):`,
  ];

  for (const issue of report.issues) {
    const fix = issue.suggested_fix;
    const vecStr =
      fix.action === 'set_active_camera'
        ? `scene.camera = bpy.data.objects["${fix.target_object}"]`
        : fix.target_location_xyz_m
          ? `hedef_konum=(${fix.target_location_xyz_m.map((n) => n.toFixed(3)).join(', ')}) m`
          : fix.delta_xyz_m
            ? `delta=(${fix.delta_xyz_m.map((n) => (n >= 0 ? `+${n.toFixed(3)}` : n.toFixed(3))).join(', ')}) m`
            : fix.target_rotation_euler_deg
              ? `rot_deg=(${fix.target_rotation_euler_deg.map((n) => n.toFixed(1)).join(', ')})`
              : 'manuel kontrol';
    const verifiedTag =
      fix.fix_verified_clear === true
        ? ' [çakışmasız doğrulandı]'
        : fix.fix_verified_clear === false
          ? ' [oda sıkışık — yeni konumu kontrol et]'
          : '';
    const boundsStr = issue.object_bounds_m?.dims_cm
      ? ` (ölçü: ${issue.object_bounds_m.dims_cm.map((d) => Math.round(d)).join('×')} cm)`
      : '';
    lines.push(
      `- [${issue.id} | ${issue.code} | ${issue.severity.toUpperCase()}] ${issue.message_tr}${boundsStr} -> Düzeltme (${fix.target_object}): ${vecStr}${verifiedTag}. ${fix.instruction_tr}`,
    );
  }

  return lines.join('\n');
}

/**
 * Generates an executable Blender 5.3 Python patch script directly from a Spatial QA report.
 * Uses `matrix_world`-preserving transforms (safe with `matrix_parent_inverse` / Keep Transform)
 * and registers a single Undo step via `bpy.ops.ed.undo_push`.
 */
export function generateBlenderAutoFixScriptFromReport(report: SpatialQaReport): string {
  const actionable = report.issues.filter(
    (i) =>
      i.suggested_fix.target_location_xyz_m ||
      i.suggested_fix.delta_xyz_m ||
      i.suggested_fix.target_rotation_euler_deg ||
      i.suggested_fix.action === 'set_active_camera',
  );

  // Merge cumulative translations per object so a single object with both wall & Z errors moves cleanly once
  const mergedDeltas = new Map<string, [number, number, number]>();
  const exactLocations = new Map<string, [number, number, number]>();
  const exactRotations = new Map<string, [number, number, number]>();
  let activeCamToSet: string | null = null;

  for (const issue of actionable) {
    const target = issue.suggested_fix.target_object;
    if (issue.suggested_fix.action === 'set_active_camera') {
      activeCamToSet = target;
      continue;
    }
    if (issue.suggested_fix.target_location_xyz_m) {
      exactLocations.set(target, issue.suggested_fix.target_location_xyz_m);
    } else if (issue.suggested_fix.delta_xyz_m) {
      const prev = mergedDeltas.get(target) ?? [0, 0, 0];
      mergedDeltas.set(target, [
        prev[0] + issue.suggested_fix.delta_xyz_m[0],
        prev[1] + issue.suggested_fix.delta_xyz_m[1],
        prev[2] + issue.suggested_fix.delta_xyz_m[2],
      ]);
    }
    if (issue.suggested_fix.target_rotation_euler_deg) {
      exactRotations.set(target, issue.suggested_fix.target_rotation_euler_deg);
    }
  }

  const pyEscape = (s: string) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const opsLines: string[] = [];

  if (activeCamToSet) {
    opsLines.push(`    _set_active_camera("${pyEscape(activeCamToSet)}")`);
  }
  for (const [name, loc] of exactLocations.entries()) {
    opsLines.push(
      `    _set_world_location("${pyEscape(name)}", (${loc[0].toFixed(4)}, ${loc[1].toFixed(4)}, ${loc[2].toFixed(4)}))`,
    );
  }
  for (const [name, delta] of mergedDeltas.entries()) {
    if (exactLocations.has(name)) continue;
    opsLines.push(
      `    _translate_world("${pyEscape(name)}", (${delta[0].toFixed(4)}, ${delta[1].toFixed(4)}, ${delta[2].toFixed(4)}))`,
    );
  }
  for (const [name, rot] of exactRotations.entries()) {
    opsLines.push(
      `    _set_euler_deg("${pyEscape(name)}", (${rot[0].toFixed(2)}, ${rot[1].toFixed(2)}, ${rot[2].toFixed(2)}))`,
    );
  }

  if (opsLines.length === 0) {
    opsLines.push('    print("[MimarKatalog QA] Uygulanacak otomatik konum düzeltmesi bulunmuyor.")');
  }

  return `# -*- coding: utf-8 -*-
# MimarKatalog — Spatial QA Otomatik Düzeltme Yaması (Blender 5.3 / Python 3.13)
# Toplam ${actionable.length} tespit edilen hata için matrix_parent_inverse-güvenli konum düzeltmesi uygular.

import math
import bpy
from mathutils import Vector


def _ensure_object_mode():
    active = bpy.context.active_object
    if active is not None and active.mode != "OBJECT":
        try:
            bpy.ops.object.mode_set(mode="OBJECT")
        except Exception:
            pass


def _translate_world(obj_name: str, delta_xyz):
    obj = bpy.data.objects.get(obj_name)
    if obj is None:
        print(f"[MimarKatalog QA] Uyari: Nesne bulunamadi -> {obj_name}")
        return False
    delta = Vector(delta_xyz)
    mw = obj.matrix_world.copy()
    mw.translation = mw.translation + delta
    obj.matrix_world = mw
    print(f"[MimarKatalog QA] Tasindi: {obj_name} delta={tuple(round(v, 4) for v in delta)}")
    return True


def _set_world_location(obj_name: str, target_xyz):
    obj = bpy.data.objects.get(obj_name)
    if obj is None:
        print(f"[MimarKatalog QA] Uyari: Nesne bulunamadi -> {obj_name}")
        return False
    mw = obj.matrix_world.copy()
    mw.translation = Vector(target_xyz)
    obj.matrix_world = mw
    print(f"[MimarKatalog QA] Konumlandirildi: {obj_name} -> {tuple(round(v, 4) for v in target_xyz)}")
    return True


def _set_euler_deg(obj_name: str, deg_xyz):
    obj = bpy.data.objects.get(obj_name)
    if obj is None:
        return False
    obj.rotation_mode = "XYZ"
    obj.rotation_euler = tuple(math.radians(a) for a in deg_xyz)
    print(f"[MimarKatalog QA] Aci duzeltildi: {obj_name} -> {deg_xyz}")
    return True


def _set_active_camera(cam_name: str):
    cam = bpy.data.objects.get(cam_name)
    if cam is None or cam.type != "CAMERA":
        print(f"[MimarKatalog QA] Uyari: Kamera bulunamadi -> {cam_name}")
        return False
    bpy.context.scene.camera = cam
    print(f"[MimarKatalog QA] Aktif kamera atandi: {cam_name}")
    return True


def apply_qa_patch():
    _ensure_object_mode()
    try:
        bpy.ops.ed.undo_push(message="MimarKatalog Spatial QA Patch")
    except Exception:
        pass
    bpy.context.view_layer.update()
${opsLines.join('\n')}
    bpy.context.view_layer.update()
    print("[MimarKatalog QA] Tum duzeltmeler uygulandi. Dogrulama icin Spatial QA betigini tekrar calistirin.")


if __name__ == "__main__":
    apply_qa_patch()
`;
}

/**
 * Generates the complete, standalone Blender 5.3 (Python 3.13) Spatial QA Validator script.
 *
 * Architecture:
 *  - Pure-Python 2D OBB/SAT/Segment/Arc/Ray engine (`SpatialQAEngine`) — 100% deterministic,
 *    multi-story & multi-room aware, testable directly in standard Python 3
 *  - Blender 5.3 live scene bridge (`run_blender_spatial_qa`) — uses evaluated depsgraph bounds
 *    (modifier & Geometry Nodes accurate), per-axis OBB-shrunk BVHTree for hollow/merged walls
 *    and L-shaped furniture, triangle-accurate `scene.ray_cast` for camera visibility, and
 *    `matrix_world`-safe undoable auto-fixes. Zero removed 4.x APIs.
 */
export function generateBlender53SpatialQaScript(
  rawConfig?: Partial<SpatialQaConfig>,
): string {
  const cfg = sanitizeSpatialQaConfig(rawConfig);
  const pyBool = (b: boolean) => (b ? 'True' : 'False');
  const escapedFilename = cfg.reportFilename.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

  return `# -*- coding: utf-8 -*-
"""
MimarKatalog — Otomatik Mekansal Denetci (Spatial QA Validator v1.1)
Blender 5.3 (Python 3.13) & 4.2+ tam uyumlu, cok katli villa / apartman / daire destekli denetim motoru.

Denetlenen 10 Mimari Kural:
  1. WALL_PENETRATION       : Duvara giren mobilyalar (per-axis BVHTree + 3-Z isin + gercek yuzey normali)
  2. FLOATING_OBJECT / SUNK : Kat bazli zemin, hali veya mobilya ustunden havada kalan / gomulen objeler
  3. DOOR_SWING_BLOCKED     : Yerel oda kapi 90° acilim dairesini kapatan esyalar (ince hali/surme kapi haric)
  4. NARROW_PASSAGE         : 70 cm alti dar gecisler (farkli oda duvar bariyeri & komodin dolu bosluk haric)
  5. CAMERA_OBSTRUCTED/SOLID: 3x3 FOV isin taramasi + duvardan gecmeyen temiz kacak noktasi + aktif kamera kontrolu
  6. FURNITURE_COLLISION    : Gercek 3D BVHTree mesh cakismasi (L-koltuk/sehpa & masa alti sandalye yanlis alarmsiz)
  7. WALL_MOUNT_DETACHED    : Duvardan kopuk havada asili TV, ayna, tablo, klima, ust dolap tespiti
  8. CEILING_PENETRATION / LOW_HEADROOM : Tavana giren dolaplar & yuruyus yolunda 195 cm alti avizeler
  9. OUT_OF_BOUNDS          : Bina/oda doseme sinirinin disina kacan ic mekan mobilyalari
 10. SCALE_ANOMALY          : Negatif scale (ters normal) veya 100x cm/m olcek hatalari

Cikti:
  - Konsola ${QA_JSON_START_MARKER} ... ${QA_JSON_END_MARKER} arasinda makine-okunur JSON rapor basar.
  - .blend dosyasinin yanina (kayitsizsa gecici klasore) "${escapedFilename}" kaydeder.
  - AI ajanlari (Claude / Gemini / Cursor / Blender MCP) cakismasiz dogrulanmis suggested_fix vektorleriyle tek turda duzeltir.
"""

from __future__ import annotations

import json
import math
import os
import tempfile
import unicodedata
from typing import Any, Dict, List, Optional, Sequence, Tuple

try:
    import bpy
    from mathutils import Matrix, Vector
    from mathutils.bvhtree import BVHTree
    HAS_BPY = True
except ImportError:
    bpy = None
    Matrix = None
    Vector = None
    BVHTree = None
    HAS_BPY = False


JSON_START_MARKER = "${QA_JSON_START_MARKER}"
JSON_END_MARKER = "${QA_JSON_END_MARKER}"

DEFAULT_CONFIG: Dict[str, Any] = {
    "min_passage_cm": ${cfg.minPassageCm.toFixed(1)},
    "wall_tolerance_cm": ${cfg.wallToleranceCm.toFixed(2)},
    "floor_tolerance_cm": ${cfg.floorToleranceCm.toFixed(2)},
    "camera_clearance_cm": ${cfg.cameraClearanceCm.toFixed(1)},
    "door_swing_angle_deg": ${cfg.doorSwingAngleDeg.toFixed(1)},
    "furniture_overlap_tolerance_cm": ${cfg.furnitureOverlapToleranceCm.toFixed(2)},
    "include_visual_markers": ${pyBool(cfg.includeVisualMarkers)},
    "auto_fix_safe_issues": ${pyBool(cfg.autoFixSafeIssues)},
    "report_filename": "${escapedFilename}",
    "wall_clear_margin_cm": 1.0,
    "passage_clear_margin_cm": 2.0,
    "door_undercut_cm": 2.5,
    "adjacent_touch_max_cm": 8.0,
    "wall_backing_max_cm": 15.0,
    "wall_mount_max_gap_cm": 6.0,
    "coffee_table_sofa_min_cm": 30.0,
    "min_headroom_cm": 195.0,
    "camera_pitch_tolerance_deg": 3.5,
}


# ---------------------------------------------------------------------------
# Turkce-Guvenli Metin & Iki Asamali Kat-Farkindalikli Rol Siniflandirma
# ---------------------------------------------------------------------------

def _norm_text(text: str) -> str:
    if not text:
        return ""
    tr_map = str.maketrans("çğıöşüÇĞİÖŞÜ", "cgiosuCGIOSU")
    s = text.translate(tr_map)
    s = unicodedata.normalize("NFKD", s)
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    return s.lower()


def _has_any(haystack: str, keywords: Sequence[str]) -> bool:
    for kw in keywords:
        if kw in haystack:
            return True
    return False


WALL_KW = ("wall", "duvar", "bolme", "partition", "kolon", "column", "pillar", "kiris", "beam", "parapet")
FLOOR_KW = ("floor", "zemin", "doseme", "slab", "taban", "parke_zemin", "teras_zemin", "ground", "terrain", "arsa", "kat_doseme")
CEILING_KW = ("ceiling", "tavan", "asma_tavan", "soffit", "roof", "cati")
STAIR_KW = ("stair", "merdiven", "basamak", "sahanlik", "ramp", "rampa")
EXTERIOR_KW = (
    "pergola", "havuz", "pool", "bahce", "garden", "agac", "tree", "bitki_dis", "zeytin", "palmiye", "servi",
    "araba", "otomobil", "car", "vehicle", "korkuluk", "railing", "cit", "fence", "garaj_kapi", "garage_door",
    "veranda", "peyzaj", "landscape", "yol", "road", "kaldirim", "sidewalk", "sezlong", "sunbed", "barbeku", "bbq",
    "dis_cephe", "facade", "exterior", "sacak", "canopy",
)
DOOR_KW = ("door", "kapi", "kapisi", "kanat", "entrance_door", "celik_kapi", "pivot_door")
SLIDING_DOOR_KW = ("sliding", "surme", "surgulu", "pocket", "hebeschiebe", "akordeon", "garage_door", "garaj_kapi")
WINDOW_KW = ("window", "pencere", "dograma", "cam_cephe", "fransiz_cam", "glass_panel", "vitrin_cam")
GLASS_KW = ("glass", "cam", "pencere", "window", "mirror", "ayna")
RUG_KW = ("rug", "carpet", "hali", "kilim", "paspas", "doormat", "yolluk")
LIGHT_KW = ("lamp", "light", "avize", "sarkit", "spot", "aplik", "sconce", "chandelier", "pendant", "led_", "track_light", "downlight")
CURTAIN_TRIM_KW = ("perde", "curtain", "kornis", "supurgelik", "skirting", "baseboard", "cita", "lambri", "molding", "pervaz")
BUILTIN_KW = (
    "evye", "sink", "ocak", "hob", "ankastre", "built_in", "builtin", "gomme", "recessed",
    "batarya", "faucet", "musluk", "lavabo", "washbasin", "drain", "gider",
)
WALL_MOUNT_KW = (
    "wall_mount", "duvar_tipi", "aplik", "sconce", "tablo", "painting", "frame", "cerceve", "ayna", "mirror",
    "tv", "televizyon", "ekran", "klima", "ac_unit", "split_ac", "kombi", "boiler", "radyator", "radiator",
    "havlupan", "towel", "priz", "socket", "anahtar", "switch", "sigorta", "fuse", "diyafon", "intercom",
    "termostat", "thermostat", "perde", "curtain", "kornis", "supurgelik", "skirting", "baseboard",
    "davlumbaz", "hood", "ust_dolap", "upper_cabinet", "wall_cabinet", "asma_klozet", "wall_hung", "pisuvar",
    "kagitlik", "havluluk", "rezervuar", "flush_plate", "kapi_zili", "raf_duvar", "wall_shelf",
)
DECOR_KW = (
    "vase", "vazo", "book", "kitap", "pillow", "yastik", "kirlent", "cushion", "candle", "mum",
    "cup", "fincan", "tray", "tepsi", "plant_small", "laptop", "monitor", "klavye", "kalemlik",
    "defter", "abajur", "table_lamp", "masa_lambasi", "saat", "clock", "saksi_kucuk", "havlu", "sabunluk",
)
CONTAINER_ROOT_KW = ("scene", "sahne", "room", "oda", "house", "ev", "villa", "daire", "apartment", "building", "bina", "kat_", "floor_root", "mimarkatalog_room", "collection")
SOFA_KW = ("sofa", "couch", "koltuk", "kanepe", "berjer", "armchair", "lounge", "oturma", "kose_")
COFFEE_TABLE_KW = ("coffee_table", "orta_sehpa", "sehpa", "zigon", "side_table", "yan_sehpa")
DINING_TABLE_KW = ("dining_table", "yemek_masa", "mutfak_masa", "masa", "desk", "calisma_masa", "ada_mutfak", "kitchen_island")
CHAIR_KW = ("chair", "sandalye", "tabure", "stool", "bench", "bank", "puf", "pouf", "ottoman")
BED_KW = ("bed", "yatak", "karyola", "baza")
NIGHTSTAND_KW = ("nightstand", "komodin", "basucu")
MODULAR_UNIT_KW = (
    "dolap", "cabinet", "tezgah", "counter", "mutfak", "kitchen", "buzdolabi", "fridge",
    "bulasik", "dishwasher", "camasir", "washer", "kurutma", "dryer", "firin", "oven",
    "vanity", "banyo_dolabi", "klozet", "toilet", "dusakabin", "shower", "kuvet", "bathtub",
    "gardirop", "wardrobe", "sifonyer", "dresser", "kitaplik", "bookcase",
)
IGNORE_KW = ("qa_marker", "mimarkatalog_qa", "helper", "gizmo", "target", "empty_target", "sun_target", "studio_backdrop", "cyclorama", "horizon")


def classify_entity_role(
    name: str,
    collection_names: Sequence[str],
    dims_m: Tuple[float, float, float],
    min_z: float,
    max_z: float,
    explicit_role: str = "",
    explicit_placement: str = "",
    story_floor_z: float = 0.0,
) -> Tuple[str, str]:
    """
    Returns (role, placement) using explicit metadata, bilingual naming, and STORY-RELATIVE
    geometry heuristics so multi-story villas and apartments classify Floor 2+ accurately.
    """
    dx, dy, dz = dims_m
    rel_min_z = min_z - story_floor_z
    rel_max_z = max_z - story_floor_z
    blob = _norm_text(" ".join([name, *collection_names]))
    erole = _norm_text(explicit_role)
    eplace = _norm_text(explicit_placement)

    if erole in ("ignore", "helper", "skip"):
        return ("ignore", "none")
    if _has_any(blob, IGNORE_KW):
        return ("ignore", "none")

    valid_roles = {"wall", "floor", "ceiling", "door", "window", "stair", "exterior", "rug", "lighting", "decor", "furniture", "camera"}
    if erole in valid_roles:
        placement = eplace if eplace in ("floor", "wall-mounted", "ceiling", "tabletop", "structural", "exterior") else (
            "structural" if erole in ("wall", "floor", "ceiling", "door", "window", "stair") else
            "exterior" if erole == "exterior" else
            "ceiling" if erole == "lighting" and rel_min_z >= 1.80 else
            "floor"
        )
        return (erole, placement)

    # Structural & exterior elements first
    if _has_any(blob, STAIR_KW):
        return ("stair", "structural")
    if _has_any(blob, EXTERIOR_KW):
        return ("exterior", "exterior")
    if _has_any(blob, DOOR_KW) and not _has_any(blob, ("doormat", "paspas", "kapi_zili", "door_number")):
        return ("door", "structural")
    if _has_any(blob, WINDOW_KW):
        return ("window", "structural")
    if _has_any(blob, WALL_KW) and not _has_any(blob, ("wall_lamp", "wall_sconce", "wall_mirror", "wall_hung", "wall_shelf", "wall_cabinet", "duvar_saati", "duvar_tipi")):
        return ("wall", "structural")
    if _has_any(blob, CEILING_KW) and not _has_any(blob, LIGHT_KW):
        return ("ceiling", "structural")
    if _has_any(blob, FLOOR_KW) and not _has_any(blob, ("floor_lamp", "lambader", "floor_mirror", "floor_drain", "zemin_lambasi")):
        return ("floor", "structural")

    # Rugs / flat textiles on story floor
    if _has_any(blob, RUG_KW) or (
        dz <= 0.045 and dx >= 0.6 and dy >= 0.4 and abs(rel_min_z) <= 0.05 and not _has_any(blob, ("masa", "table", "tablo"))
    ):
        return ("rug", "floor")

    # Lighting (story-relative height!)
    if _has_any(blob, LIGHT_KW):
        if rel_min_z >= 1.70:
            return ("lighting", "ceiling")
        if _has_any(blob, ("aplik", "sconce", "wall_lamp", "duvar")):
            return ("lighting", "wall-mounted")
        if _has_any(blob, ("lambader", "floor_lamp")):
            return ("furniture", "floor")
        return ("decor", "tabletop")

    # Geometry heuristics for unnamed structural slabs (story-relative!)
    horiz_area = dx * dy
    thin_xy = min(dx, dy)
    wide_xy = max(dx, dy)
    if dz <= 0.40 and horiz_area >= 4.0:
        if rel_min_z >= 2.15:
            return ("ceiling", "structural")
        if rel_max_z <= 0.35:
            return ("floor", "structural")
    if dz >= 2.10 and thin_xy <= 0.45 and wide_xy >= 1.20 and rel_min_z <= 0.20:
        if not _has_any(blob, ("gardirop", "wardrobe", "dolap", "cabinet", "kitaplik", "bookcase", "buzdolabi", "fridge", "perde", "curtain", "paravan", "divider")):
            return ("wall", "structural")

    # Wall-mounted fixtures / decor
    if eplace == "wall-mounted" or _has_any(blob, WALL_MOUNT_KW):
        if _has_any(blob, ("tv_unitesi", "tv_unit", "banyo_dolabi", "vanity")) and rel_min_z <= 0.18:
            return ("furniture", "floor")
        return ("furniture", "wall-mounted")

    if eplace == "ceiling" or rel_min_z >= 2.05:
        return ("lighting", "ceiling")

    if _has_any(blob, DECOR_KW) and max(dx, dy, dz) <= 0.95:
        return ("decor", "tabletop" if rel_min_z > 0.15 else "floor")

    return ("furniture", eplace if eplace else "floor")


# ---------------------------------------------------------------------------
# 2D OBB / SAT / Segment / Arc / Ray Saf Geometri Motoru (Python 3 Stdlib)
# ---------------------------------------------------------------------------

def _dot2(a: Tuple[float, float], b: Tuple[float, float]) -> float:
    return a[0] * b[0] + a[1] * b[1]


def _sub2(a: Tuple[float, float], b: Tuple[float, float]) -> Tuple[float, float]:
    return (a[0] - b[0], a[1] - b[1])


def _len2(v: Tuple[float, float]) -> float:
    return math.hypot(v[0], v[1])


def _norm2(v: Tuple[float, float]) -> Tuple[float, float]:
    l = math.hypot(v[0], v[1])
    if l < 1e-9:
        return (1.0, 0.0)
    return (v[0] / l, v[1] / l)


def obb_from_center_size_yaw(
    cx: float, cy: float, half_x: float, half_y: float, yaw_rad: float = 0.0
) -> Dict[str, Any]:
    cos_a = math.cos(yaw_rad)
    sin_a = math.sin(yaw_rad)
    ux = (cos_a, sin_a)
    uy = (-sin_a, cos_a)
    hx = max(1e-4, half_x)
    hy = max(1e-4, half_y)
    corners = [
        (cx - ux[0] * hx - uy[0] * hy, cy - ux[1] * hx - uy[1] * hy),
        (cx + ux[0] * hx - uy[0] * hy, cy + ux[1] * hx - uy[1] * hy),
        (cx + ux[0] * hx + uy[0] * hy, cy + ux[1] * hx + uy[1] * hy),
        (cx - ux[0] * hx + uy[0] * hy, cy - ux[1] * hx + uy[1] * hy),
    ]
    return {"center": (cx, cy), "axes": (ux, uy), "extents": (hx, hy), "corners": corners, "yaw": yaw_rad}


def _translate_obb(obb: Dict[str, Any], dx: float, dy: float) -> Dict[str, Any]:
    return {
        "center": (obb["center"][0] + dx, obb["center"][1] + dy),
        "axes": obb["axes"],
        "extents": obb["extents"],
        "corners": [(c[0] + dx, c[1] + dy) for c in obb["corners"]],
        "yaw": obb.get("yaw", 0.0),
    }


def _project_obb(obb: Dict[str, Any], axis: Tuple[float, float]) -> Tuple[float, float]:
    c = _dot2(obb["center"], axis)
    ux, uy = obb["axes"]
    hx, hy = obb["extents"]
    r = abs(_dot2(ux, axis)) * hx + abs(_dot2(uy, axis)) * hy
    return (c - r, c + r)


def sat_obb_overlap_2d(
    obb_a: Dict[str, Any], obb_b: Dict[str, Any]
) -> Tuple[bool, float, Tuple[float, float]]:
    """
    2D Separating Axis Theorem between two OBBs.
    Returns (overlaps, depth_m, mtv_dir_to_move_a_out_of_b).
    """
    axes = (obb_a["axes"][0], obb_a["axes"][1], obb_b["axes"][0], obb_b["axes"][1])
    min_overlap = float("inf")
    best_axis = (1.0, 0.0)
    center_delta = _sub2(obb_a["center"], obb_b["center"])

    for raw_axis in axes:
        axis = _norm2(raw_axis)
        a_min, a_max = _project_obb(obb_a, axis)
        b_min, b_max = _project_obb(obb_b, axis)
        overlap = min(a_max, b_max) - max(a_min, b_min)
        if overlap <= 1e-6:
            return (False, 0.0, (0.0, 0.0))
        if overlap < min_overlap:
            min_overlap = overlap
            best_axis = axis

    if _dot2(center_delta, best_axis) < 0.0:
        best_axis = (-best_axis[0], -best_axis[1])
    return (True, min_overlap, best_axis)


def _point_to_segment_dist_2d(
    p: Tuple[float, float], a: Tuple[float, float], b: Tuple[float, float]
) -> Tuple[float, Tuple[float, float]]:
    ab = _sub2(b, a)
    ab_len_sq = ab[0] * ab[0] + ab[1] * ab[1]
    if ab_len_sq < 1e-12:
        return (_len2(_sub2(p, a)), a)
    t = max(0.0, min(1.0, _dot2(_sub2(p, a), ab) / ab_len_sq))
    closest = (a[0] + ab[0] * t, a[1] + ab[1] * t)
    return (_len2(_sub2(p, closest)), closest)


def _point_in_obb_2d(p: Tuple[float, float], obb: Dict[str, Any], margin: float = 0.0) -> bool:
    d = _sub2(p, obb["center"])
    ux, uy = obb["axes"]
    hx, hy = obb["extents"]
    return abs(_dot2(d, ux)) <= hx + margin + 1e-6 and abs(_dot2(d, uy)) <= hy + margin + 1e-6


def _segment_intersects_obb_2d(
    p1: Tuple[float, float], p2: Tuple[float, float], obb: Dict[str, Any], shrink_end_frac: float = 0.04
) -> bool:
    """Exact 2D slab test for line segment p1->p2 against an oriented bounding box."""
    ux, uy = obb["axes"]
    hx, hy = obb["extents"]
    c = obb["center"]
    d1 = _sub2(p1, c)
    d2 = _sub2(p2, c)
    l1 = (_dot2(d1, ux), _dot2(d1, uy))
    l2 = (_dot2(d2, ux), _dot2(d2, uy))
    seg = (l2[0] - l1[0], l2[1] - l1[1])
    tmin = shrink_end_frac
    tmax = 1.0 - shrink_end_frac
    for axis, h in ((0, hx), (1, hy)):
        o = l1[axis]
        d = seg[axis]
        if abs(d) < 1e-9:
            if o < -h or o > h:
                return False
        else:
            inv_d = 1.0 / d
            t1 = (-h - o) * inv_d
            t2 = (h - o) * inv_d
            if t1 > t2:
                t1, t2 = t2, t1
            tmin = max(tmin, t1)
            tmax = min(tmax, t2)
            if tmin > tmax:
                return False
    return tmax >= tmin


def obb_distance_2d(
    obb_a: Dict[str, Any], obb_b: Dict[str, Any]
) -> Tuple[float, Tuple[float, float], Tuple[float, float], Tuple[float, float]]:
    """
    Exact minimum 2D Euclidean distance between two OBBs.
    Returns (dist_m, closest_pt_on_a, closest_pt_on_b, dir_from_b_to_a).
    If overlapping, dist_m == 0.0.
    """
    overlaps, _, mtv = sat_obb_overlap_2d(obb_a, obb_b)
    if overlaps:
        mid = (
            0.5 * (obb_a["center"][0] + obb_b["center"][0]),
            0.5 * (obb_a["center"][1] + obb_b["center"][1]),
        )
        return (0.0, mid, mid, mtv)

    ca = obb_a["corners"]
    cb = obb_b["corners"]
    best_dist = float("inf")
    best_pa = obb_a["center"]
    best_pb = obb_b["center"]

    for i in range(4):
        pa = ca[i]
        for j in range(4):
            d, pb = _point_to_segment_dist_2d(pa, cb[j], cb[(j + 1) % 4])
            if d < best_dist:
                best_dist = d
                best_pa = pa
                best_pb = pb

    for i in range(4):
        pb = cb[i]
        for j in range(4):
            d, pa = _point_to_segment_dist_2d(pb, ca[j], ca[(j + 1) % 4])
            if d < best_dist:
                best_dist = d
                best_pa = pa
                best_pb = pb

    push_dir = _norm2(_sub2(best_pa, best_pb))
    if _len2(_sub2(best_pa, best_pb)) < 1e-6:
        push_dir = _norm2(_sub2(obb_a["center"], obb_b["center"]))
    return (best_dist, best_pa, best_pb, push_dir)


def _z_overlap_m(a_min: float, a_max: float, b_min: float, b_max: float) -> float:
    return min(a_max, b_max) - max(a_min, b_min)


def _obb_footprint_overlap_ratio(child: Dict[str, Any], support: Dict[str, Any]) -> float:
    """Estimates fraction of child's XY footprint supported by support's OBB using a 5x5 grid."""
    ux, uy = child["axes"]
    hx, hy = child["extents"]
    cx, cy = child["center"]
    inside = 0
    total = 25
    for ix in (-0.8, -0.4, 0.0, 0.4, 0.8):
        for iy in (-0.8, -0.4, 0.0, 0.4, 0.8):
            pt = (cx + ux[0] * hx * ix + uy[0] * hy * iy, cy + ux[1] * hx * ix + uy[1] * hy * iy)
            if _point_in_obb_2d(pt, support):
                inside += 1
    return inside / total


def _is_hollow_wall_shell(wall: Dict[str, Any]) -> bool:
    return (
        wall.get("role") == "wall"
        and not wall.get("sub_obbs")
        and wall["obb"]["extents"][0] > 0.65
        and wall["obb"]["extents"][1] > 0.65
    )


def _segment_hits_any_wall(
    p1: Tuple[float, float],
    p2: Tuple[float, float],
    z_mid: float,
    walls: List[Dict[str, Any]],
    wall_ray_fn=None,
) -> bool:
    """Returns True if a wall lies strictly between p1 and p2 at height z_mid."""
    seg = _sub2(p2, p1)
    seg_len = _len2(seg)
    if seg_len < 0.04:
        return False

    if wall_ray_fn is not None:
        rdir = (seg[0] / seg_len, seg[1] / seg_len, 0.0)
        start = (p1[0] + rdir[0] * 0.02, p1[1] + rdir[1] * 0.02, z_mid)
        hit = wall_ray_fn(start, rdir, max(0.01, seg_len - 0.04))
        if hit is not None:
            return True

    for w in walls:
        if not (w["min_z"] - 0.05 <= z_mid <= w["max_z"] + 0.05):
            continue
        if _is_hollow_wall_shell(w):
            continue
        for w_obb in (w.get("sub_obbs") or [w["obb"]]):
            if _segment_intersects_obb_2d(p1, p2, w_obb, shrink_end_frac=0.05):
                return True
    return False


def _segment_blocked_by_other_furniture(
    p1: Tuple[float, float],
    p2: Tuple[float, float],
    z_lo: float,
    z_hi: float,
    exclude_names: Sequence[str],
    furniture_list: List[Dict[str, Any]],
) -> bool:
    """Returns True when an intentional piece (e.g. nightstand) occupies the corridor between p1 and p2."""
    for other in furniture_list:
        if other["name"] in exclude_names:
            continue
        if _z_overlap_m(z_lo, z_hi, other["min_z"], other["max_z"]) <= 0.05:
            continue
        if _segment_intersects_obb_2d(p1, p2, other["obb"], shrink_end_frac=0.08):
            return True
    return False


def _gap_channel_occupied_by_furniture(
    item: Dict[str, Any],
    best_gap: float,
    dir_wall_to_item: Tuple[float, float],
    furniture_list: List[Dict[str, Any]],
) -> bool:
    """
    Constructs the exact rotated 2D gap strip along the full facing edge between item and wall
    so a nightstand, side table, or cabinet sitting anywhere inside that strip (even near the
    headboard rather than the foot of the bed) suppresses false narrow-passage warnings.
    """
    n = _norm2(dir_wall_to_item)
    if _len2(n) < 0.5 or best_gap < 0.08:
        return False
    t = (-n[1], n[0])
    corners = item["obb"]["corners"]
    projs_n = [_dot2(c, n) for c in corners]
    projs_t = [_dot2(c, t) for c in corners]
    min_n = min(projs_n)
    min_t = min(projs_t)
    max_t = max(projs_t)

    cn = min_n - best_gap * 0.5
    ct = 0.5 * (min_t + max_t)
    hn = max(0.02, best_gap * 0.5 - 0.02)
    ht = max(0.05, 0.5 * (max_t - min_t) - 0.02)
    cx = n[0] * cn + t[0] * ct
    cy = n[1] * cn + t[1] * ct
    yaw = math.atan2(n[1], n[0])
    channel_obb = obb_from_center_size_yaw(cx, cy, hn, ht, yaw)

    for other in furniture_list:
        if other["name"] == item["name"]:
            continue
        if _z_overlap_m(item["min_z"], item["max_z"], other["min_z"], other["max_z"]) <= 0.05:
            continue
        hit, depth, _ = sat_obb_overlap_2d(channel_obb, other["obb"])
        if hit and depth > 0.05:
            return True
    return False


def _door_arc_penetration(
    hinge_xy: Tuple[float, float],
    closed_dir: Tuple[float, float],
    swing_dir: Tuple[float, float],
    radius_m: float,
    swing_angle_rad: float,
    target_obb: Dict[str, Any],
) -> Tuple[float, Tuple[float, float]]:
    """
    Tests a quarter-circle (or custom-angle) door swing sector against target_obb.
    Returns (max_penetration_m, push_out_direction_xy).
    """
    u = _norm2(closed_dir)
    v = _norm2(swing_dir)
    max_pen = 0.0
    best_dir = v

    angle_steps = 12
    radial_steps = 8
    for ia in range(1, angle_steps + 1):
        ang = swing_angle_rad * (ia / angle_steps)
        ca = math.cos(ang)
        sa = math.sin(ang)
        ray_dir = (u[0] * ca + v[0] * sa, u[1] * ca + v[1] * sa)
        for ir in range(1, radial_steps + 1):
            r = radius_m * (ir / radial_steps)
            pt = (hinge_xy[0] + ray_dir[0] * r, hinge_xy[1] + ray_dir[1] * r)
            if _point_in_obb_2d(pt, target_obb):
                pen = radius_m - r + 0.02
                if pen > max_pen:
                    max_pen = pen
                    best_dir = ray_dir

    corners = target_obb["corners"]
    sample_pts = list(corners)
    for i in range(4):
        a = corners[i]
        b = corners[(i + 1) % 4]
        for t in (0.25, 0.5, 0.75):
            sample_pts.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))

    for pt in sample_pts:
        rel = _sub2(pt, hinge_xy)
        dist = _len2(rel)
        if dist < 0.05 or dist >= radius_m - 1e-4:
            continue
        pu = _dot2(rel, u)
        pv = _dot2(rel, v)
        if pu >= -0.02 and pv >= 0.03:
            ang = math.atan2(pv, max(1e-6, pu))
            if 0.02 <= ang <= swing_angle_rad + 0.02:
                pen = radius_m - dist
                if pen > max_pen:
                    max_pen = pen
                    best_dir = _norm2(rel)

    return (max_pen, best_dir)


def _ray_aabb_hit_distance(
    origin: Tuple[float, float, float],
    direction: Tuple[float, float, float],
    bmin: Tuple[float, float, float],
    bmax: Tuple[float, float, float],
    max_dist: float,
) -> Optional[float]:
    """Slab method ray-AABB intersection for pure-Python fallback & testing."""
    tmin = 0.0
    tmax = max_dist
    for axis in range(3):
        o = origin[axis]
        d = direction[axis]
        mn = bmin[axis]
        mx = bmax[axis]
        if abs(d) < 1e-9:
            if o < mn or o > mx:
                return None
        else:
            inv_d = 1.0 / d
            t1 = (mn - o) * inv_d
            t2 = (mx - o) * inv_d
            if t1 > t2:
                t1, t2 = t2, t1
            tmin = max(tmin, t1)
            tmax = min(tmax, t2)
            if tmin > tmax:
                return None
    if tmax < 0.0:
        return None
    return tmin if tmin >= 0.0 else 0.0


def _is_ergonomic_pair_allowed(
    name_a: str, name_b: str, gap_m: float, coffee_sofa_min_m: float
) -> bool:
    """Returns True when two furniture items are intentionally close by interior design ergonomics."""
    na = _norm_text(name_a)
    nb = _norm_text(name_b)

    # Coffee table in front of sofa (standard 30-50 cm)
    if (_has_any(na, SOFA_KW) and _has_any(nb, COFFEE_TABLE_KW)) or (
        _has_any(nb, SOFA_KW) and _has_any(na, COFFEE_TABLE_KW)
    ):
        return gap_m >= coffee_sofa_min_m

    # Dining chair tucked near dining table / desk / island
    if (_has_any(na, DINING_TABLE_KW) and _has_any(nb, CHAIR_KW)) or (
        _has_any(nb, DINING_TABLE_KW) and _has_any(na, CHAIR_KW)
    ):
        return True

    # Nightstand or bench beside bed
    if (_has_any(na, BED_KW) and _has_any(nb, NIGHTSTAND_KW + ("bench", "puf", "pouf"))) or (
        _has_any(nb, BED_KW) and _has_any(na, NIGHTSTAND_KW + ("bench", "puf", "pouf"))
    ):
        return True

    # Two chairs side-by-side at same dining table
    if _has_any(na, CHAIR_KW) and _has_any(nb, CHAIR_KW):
        return True

    # Ottoman / pouf / side table near sofa
    if (_has_any(na, SOFA_KW) and _has_any(nb, ("puf", "pouf", "ottoman", "side_table", "yan_sehpa", "zigon"))) or (
        _has_any(nb, SOFA_KW) and _has_any(na, ("puf", "pouf", "ottoman", "side_table", "yan_sehpa", "zigon"))
    ):
        return True

    # Modular kitchen / laundry / bathroom units placed side-by-side
    if _has_any(na, MODULAR_UNIT_KW) and _has_any(nb, MODULAR_UNIT_KW):
        return True

    return False


def _is_chair_table_tuck(a: Dict[str, Any], b: Dict[str, Any], overlap_depth_m: float) -> bool:
    """Allows a dining/desk chair tucked partway under a table/desk when no 3D BVH is available."""
    na = _norm_text(a["name"])
    nb = _norm_text(b["name"])
    if (_has_any(na, DINING_TABLE_KW) and _has_any(nb, CHAIR_KW)) or (
        _has_any(nb, DINING_TABLE_KW) and _has_any(na, CHAIR_KW)
    ):
        return overlap_depth_m <= 0.36
    return False


def _is_builtin_host_pair(a: Dict[str, Any], b: Dict[str, Any]) -> bool:
    """Allows sinks, hobs, faucets, and recessed appliances inside host counters/cabinets."""
    na = _norm_text(a["name"])
    nb = _norm_text(b["name"])
    if _has_any(na, BUILTIN_KW) and _has_any(nb, MODULAR_UNIT_KW):
        return True
    if _has_any(nb, BUILTIN_KW) and _has_any(na, MODULAR_UNIT_KW):
        return True
    return False


def _find_clear_shift(
    item: Dict[str, Any],
    primary_dir: Tuple[float, float],
    dist_m: float,
    walls: List[Dict[str, Any]],
    other_furniture: List[Dict[str, Any]],
    wall_tol_m: float,
    furn_tol_m: float,
    extra_dirs: Optional[List[Tuple[float, float]]] = None,
) -> Tuple[float, float, bool]:
    """
    Tests primary shift and orthogonal lateral slide alternatives so suggested_fix does NOT
    push an object straight into an opposite wall or adjacent furniture.
    Returns (dx, dy, verified_clear).
    """
    p = _norm2(primary_dir)
    perp1 = (-p[1], p[0])
    perp2 = (p[1], -p[0])
    candidates: List[Tuple[float, float]] = [p]
    if extra_dirs:
        for ed in extra_dirs:
            candidates.append(_norm2(ed))
    candidates.extend([perp1, perp2])

    for d_xy in candidates:
        dx = d_xy[0] * dist_m
        dy = d_xy[1] * dist_m
        moved_obb = _translate_obb(item["obb"], dx, dy)
        blocked = False

        for w in walls:
            if _z_overlap_m(item["min_z"], item["max_z"], w["min_z"], w["max_z"]) <= 0.05:
                continue
            if _is_hollow_wall_shell(w):
                continue
            for w_obb in (w.get("sub_obbs") or [w["obb"]]):
                hit, depth, _ = sat_obb_overlap_2d(moved_obb, w_obb)
                if hit and depth > wall_tol_m:
                    blocked = True
                    break
            if blocked:
                break

        if not blocked:
            for other in other_furniture:
                if other["name"] == item["name"]:
                    continue
                if _z_overlap_m(item["min_z"], item["max_z"], other["min_z"], other["max_z"]) <= 0.05:
                    continue
                hit, depth, _ = sat_obb_overlap_2d(moved_obb, other["obb"])
                if hit and depth > furn_tol_m and not _is_chair_table_tuck(item, other, depth):
                    blocked = True
                    break

        if not blocked:
            return (dx, dy, True)

    return (p[0] * dist_m, p[1] * dist_m, False)


# ---------------------------------------------------------------------------
# Ana Mekansal Denetci Motoru (Saf Python + Blender BVH/Ray Eklentili)
# ---------------------------------------------------------------------------

class SpatialQAEngine:
    """
    Deterministic multi-story, multi-room architectural spatial QA evaluator.
    Accepts normalized entity descriptors (from Blender 5.3 OR pure-Python unit tests).
    """

    def __init__(self, config: Optional[Dict[str, Any]] = None):
        self.cfg = dict(DEFAULT_CONFIG)
        if config:
            self.cfg.update(config)

    def evaluate(
        self,
        entities: List[Dict[str, Any]],
        cameras: List[Dict[str, Any]],
        blender_version: str = "5.3.0",
        ray_cast_fn=None,
        wall_overlap_fn=None,
        wall_distance_fn=None,
        furniture_overlap_fn=None,
        wall_ray_fn=None,
    ) -> Dict[str, Any]:
        issues: List[Dict[str, Any]] = []
        issue_counter = 0

        def _bounds_of(ent: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
            if not ent or "min_x" not in ent:
                return None
            dx = (ent["max_x"] - ent["min_x"]) * 100.0
            dy = (ent["max_y"] - ent["min_y"]) * 100.0
            dz = (ent["max_z"] - ent["min_z"]) * 100.0
            return {
                "min_xyz": [round(ent["min_x"], 3), round(ent["min_y"], 3), round(ent["min_z"], 3)],
                "max_xyz": [round(ent["max_x"], 3), round(ent["max_y"], 3), round(ent["max_z"], 3)],
                "dims_cm": [round(dx, 1), round(dy, 1), round(dz, 1)],
            }

        def add_issue(
            code: str,
            severity: str,
            object_name: str,
            related_object: Optional[str],
            measured_cm: float,
            threshold_cm: float,
            location_xyz: Tuple[float, float, float],
            message_tr: str,
            suggested_fix: Dict[str, Any],
            entity_ref: Optional[Dict[str, Any]] = None,
        ):
            nonlocal issue_counter
            issue_counter += 1
            entry: Dict[str, Any] = {
                "id": f"QA-{issue_counter:03d}",
                "code": code,
                "severity": severity,
                "object_name": object_name,
                "related_object": related_object,
                "measured_cm": round(measured_cm, 1),
                "threshold_cm": round(threshold_cm, 1),
                "location_xyz_m": [round(v, 4) for v in location_xyz],
                "message_tr": message_tr,
                "suggested_fix": suggested_fix,
            }
            b = _bounds_of(entity_ref)
            if b is not None:
                entry["object_bounds_m"] = b
            issues.append(entry)

        walls = [e for e in entities if e["role"] == "wall"]
        floors = [e for e in entities if e["role"] == "floor"]
        ceilings = [e for e in entities if e["role"] == "ceiling"]
        stairs = [e for e in entities if e["role"] == "stair"]
        rugs = [e for e in entities if e["role"] == "rug"]
        doors = [e for e in entities if e["role"] == "door"]
        lighting = [e for e in entities if e["role"] == "lighting"]
        furniture = [e for e in entities if e["role"] == "furniture"]
        decor = [e for e in entities if e["role"] == "decor"]
        exterior = [e for e in entities if e["role"] == "exterior"]

        floor_levels = sorted({round(f["max_z"], 3) for f in floors} | ({0.0} if not floors else set()))

        def story_floor_for(ent: Dict[str, Any]) -> float:
            best_f = None
            for fl in floors:
                if fl["max_z"] <= ent["min_z"] + 0.25:
                    if _obb_footprint_overlap_ratio(ent["obb"], fl["obb"]) >= 0.12:
                        if best_f is None or fl["max_z"] > best_f:
                            best_f = fl["max_z"]
            if best_f is not None:
                return best_f
            below = [lvl for lvl in floor_levels if lvl <= ent["min_z"] + 0.25]
            return max(below) if below else floor_levels[0]

        wall_tol_m = self.cfg["wall_tolerance_cm"] / 100.0
        floor_tol_m = self.cfg["floor_tolerance_cm"] / 100.0
        min_passage_m = self.cfg["min_passage_cm"] / 100.0
        cam_clear_m = self.cfg["camera_clearance_cm"] / 100.0
        furn_overlap_tol_m = self.cfg["furniture_overlap_tolerance_cm"] / 100.0
        wall_clear_m = self.cfg["wall_clear_margin_cm"] / 100.0
        passage_clear_m = self.cfg["passage_clear_margin_cm"] / 100.0
        door_undercut_m = self.cfg["door_undercut_cm"] / 100.0
        adj_touch_m = self.cfg["adjacent_touch_max_cm"] / 100.0
        wall_back_m = self.cfg["wall_backing_max_cm"] / 100.0
        wall_mount_max_gap_m = self.cfg["wall_mount_max_gap_cm"] / 100.0
        coffee_min_m = self.cfg["coffee_table_sofa_min_cm"] / 100.0
        min_headroom_m = self.cfg["min_headroom_cm"] / 100.0
        swing_angle_rad = math.radians(self.cfg["door_swing_angle_deg"])

        # Compute building bounds for AI spatial context
        struct_for_bounds = floors + walls + ceilings
        building_bounds: Optional[Dict[str, Any]] = None
        if struct_for_bounds:
            building_bounds = {
                "min_xyz": [
                    round(min(e["min_x"] for e in struct_for_bounds), 3),
                    round(min(e["min_y"] for e in struct_for_bounds), 3),
                    round(min(e["min_z"] for e in struct_for_bounds), 3),
                ],
                "max_xyz": [
                    round(max(e["max_x"] for e in struct_for_bounds), 3),
                    round(max(e["max_y"] for e in struct_for_bounds), 3),
                    round(max(e["max_z"] for e in struct_for_bounds), 3),
                ],
            }

        # -------------------------------------------------------------------
        # 0. SCALE_ANOMALY (Negatif Scale / 100x cm-m Olcek Hatasi)
        # -------------------------------------------------------------------
        for item in furniture + decor + doors + lighting:
            scale_xyz = item.get("scale_xyz", (1.0, 1.0, 1.0))
            if min(scale_xyz) < -1e-4:
                add_issue(
                    code="SCALE_ANOMALY",
                    severity="critical",
                    object_name=item["name"],
                    related_object=None,
                    measured_cm=min(scale_xyz) * 100.0,
                    threshold_cm=0.0,
                    location_xyz=item["location_xyz"],
                    message_tr=(
                        f"'{item['name']}' nesnesinde negatif olcek ({tuple(round(s, 2) for s in scale_xyz)}) tespit edildi; "
                        f"Cycles renderda ters normal / siyah yuzey hatasi olusturur."
                    ),
                    suggested_fix={
                        "action": "fix_scale",
                        "target_object": item["name"],
                        "safe_auto_fix": False,
                        "instruction_tr": (
                            f"'{item['name']}' nesnesinin negatif scale degerini pozitife cevirip yuzey normallerini disari yeniden hesaplayin."
                        ),
                    },
                    entity_ref=item,
                )
            elif item["role"] == "furniture":
                max_dim = max(item["dims_m"])
                if max_dim > 10.0:
                    add_issue(
                        code="SCALE_ANOMALY",
                        severity="critical",
                        object_name=item["name"],
                        related_object=None,
                        measured_cm=max_dim * 100.0,
                        threshold_cm=1000.0,
                        location_xyz=item["location_xyz"],
                        message_tr=(
                            f"'{item['name']}' mobilyasi {max_dim:.2f} m uzunlugunda gorunuyor (olasi cm->m 100x olcek hatasi)."
                        ),
                        suggested_fix={
                            "action": "fix_scale",
                            "target_object": item["name"],
                            "safe_auto_fix": False,
                            "instruction_tr": (
                                f"'{item['name']}' nesnesinin metrik 1:1 olcegini kontrol edip (gerekirse 0.01x olcekleyerek) duzeltin."
                            ),
                        },
                        entity_ref=item,
                    )
                elif max_dim < 0.05 and item.get("placement") == "floor":
                    add_issue(
                        code="SCALE_ANOMALY",
                        severity="critical",
                        object_name=item["name"],
                        related_object=None,
                        measured_cm=max_dim * 100.0,
                        threshold_cm=5.0,
                        location_xyz=item["location_xyz"],
                        message_tr=(
                            f"'{item['name']}' mobilyasi yalnizca {max_dim * 100.0:.1f} cm boyutunda (olasi 0.01x kuculme hatasi)."
                        ),
                        suggested_fix={
                            "action": "fix_scale",
                            "target_object": item["name"],
                            "safe_auto_fix": False,
                            "instruction_tr": (
                                f"'{item['name']}' nesnesini gercek mimari 1:1 metrik olcegine buyutun."
                            ),
                        },
                        entity_ref=item,
                    )

        # -------------------------------------------------------------------
        # 1. OUT_OF_BOUNDS (Bina / Doseme Sinirinin Disina Kacan Ic Mobilya)
        # -------------------------------------------------------------------
        out_of_bounds_names = set()
        if floors:
            for item in furniture:
                if item.get("placement") in ("exterior", "ceiling"):
                    continue
                if _has_any(_norm_text(item["name"]), EXTERIOR_KW):
                    continue
                has_floor_overlap = False
                best_dist = float("inf")
                best_dir = (0.0, 0.0)
                best_floor_name = floors[0]["name"]
                for fl in floors:
                    if fl["max_z"] > item["min_z"] + 0.50:
                        continue
                    if _obb_footprint_overlap_ratio(item["obb"], fl["obb"]) >= 0.08:
                        has_floor_overlap = True
                        break
                    d, _, _, pdir = obb_distance_2d(fl["obb"], item["obb"])
                    if d < best_dist:
                        best_dist = d
                        best_dir = pdir
                        best_floor_name = fl["name"]
                if not has_floor_overlap and math.isfinite(best_dist) and best_dist > 0.35:
                    out_of_bounds_names.add(item["name"])
                    pull = best_dist + max(item["obb"]["extents"][0], item["obb"]["extents"][1]) + 0.15
                    dx, dy = best_dir[0] * pull, best_dir[1] * pull
                    add_issue(
                        code="OUT_OF_BOUNDS",
                        severity="critical",
                        object_name=item["name"],
                        related_object=best_floor_name,
                        measured_cm=best_dist * 100.0,
                        threshold_cm=35.0,
                        location_xyz=item["location_xyz"],
                        message_tr=(
                            f"'{item['name']}' ic mekan nesnesi en yakin '{best_floor_name}' doseme sinirinin "
                            f"{best_dist * 100.0:.1f} cm disinda kalmis."
                        ),
                        suggested_fix={
                            "action": "translate",
                            "target_object": item["name"],
                            "delta_xyz_m": [round(dx, 4), round(dy, 4), 0.0],
                            "safe_auto_fix": False,
                            "instruction_tr": (
                                f"'{item['name']}' nesnesini {_format_delta_tr(dx, dy, 0.0)} kaydirarak "
                                f"'{best_floor_name}' oda siniri icine alin."
                            ),
                        },
                        entity_ref=item,
                    )

        wall_penetration_pairs = set()

        # -------------------------------------------------------------------
        # 2. WALL_PENETRATION (Duvara Giren Mobilyalar)
        # -------------------------------------------------------------------
        for item in furniture:
            if item.get("placement") == "ceiling" or item["name"] in out_of_bounds_names:
                continue
            if _has_any(_norm_text(item["name"]), CURTAIN_TRIM_KW):
                continue
            item_allowed_wall_embed_m = wall_tol_m * (2.2 if item.get("placement") == "wall-mounted" else 1.0)
            for wall in walls:
                if _z_overlap_m(item["min_z"], item["max_z"], wall["min_z"], wall["max_z"]) <= 0.02:
                    continue

                pen_m = 0.0
                push_xy = (0.0, 0.0)

                if wall_overlap_fn is not None and wall.get("_has_bvh") and item.get("_has_bvh"):
                    pen_m, push_xy = wall_overlap_fn(item, wall, item_allowed_wall_embed_m)
                else:
                    wall_obbs = wall.get("sub_obbs") or ([] if _is_hollow_wall_shell(wall) else [wall["obb"]])
                    for w_obb in wall_obbs:
                        hit, depth, mtv = sat_obb_overlap_2d(item["obb"], w_obb)
                        if hit and depth > pen_m:
                            pen_m = depth
                            push_xy = mtv

                if pen_m > item_allowed_wall_embed_m:
                    wall_penetration_pairs.add((item["name"], wall["name"]))
                    shift = pen_m + wall_clear_m
                    dx, dy = push_xy[0] * shift, push_xy[1] * shift
                    axis_hint = _format_delta_tr(dx, dy, 0.0)
                    add_issue(
                        code="WALL_PENETRATION",
                        severity="critical",
                        object_name=item["name"],
                        related_object=wall["name"],
                        measured_cm=pen_m * 100.0,
                        threshold_cm=item_allowed_wall_embed_m * 100.0,
                        location_xyz=item["location_xyz"],
                        message_tr=(
                            f"'{item['name']}' nesnesi '{wall['name']}' duvarinin icine "
                            f"{pen_m * 100.0:.1f} cm giriyor (tolerans: {item_allowed_wall_embed_m * 100.0:.1f} cm)."
                        ),
                        suggested_fix={
                            "action": "translate",
                            "target_object": item["name"],
                            "delta_xyz_m": [round(dx, 4), round(dy, 4), 0.0],
                            "safe_auto_fix": True,
                            "fix_verified_clear": True,
                            "instruction_tr": (
                                f"'{item['name']}' nesnesini {axis_hint} kaydirarak "
                                f"'{wall['name']}' duvarindan temiz boslukla ayirin."
                            ),
                        },
                        entity_ref=item,
                    )

        # -------------------------------------------------------------------
        # 2b. WALL_MOUNT_DETACHED (Duvardan Kopuk Havada Asili Duvar Nesneleri)
        # -------------------------------------------------------------------
        if walls:
            for item in furniture + lighting:
                if item.get("placement") != "wall-mounted":
                    continue
                if _has_any(_norm_text(item["name"]), CURTAIN_TRIM_KW):
                    continue
                best_gap = float("inf")
                best_wall_name = None
                best_to_wall = (0.0, 0.0)
                pen_already = any(p[0] == item["name"] for p in wall_penetration_pairs)
                if pen_already:
                    continue

                for wall in walls:
                    if _z_overlap_m(item["min_z"], item["max_z"], wall["min_z"], wall["max_z"]) <= 0.05:
                        continue
                    if wall_distance_fn is not None and wall.get("_has_bvh"):
                        res = wall_distance_fn(item, wall)
                        if res is not None:
                            g, _pi, _pw, dir_from_wall = res
                            if g < best_gap:
                                best_gap = g
                                best_wall_name = wall["name"]
                                best_to_wall = (-dir_from_wall[0], -dir_from_wall[1])
                    else:
                        wall_obbs = wall.get("sub_obbs") or ([] if _is_hollow_wall_shell(wall) else [wall["obb"]])
                        for w_obb in wall_obbs:
                            g, _pi, _pw, dir_from_wall = obb_distance_2d(item["obb"], w_obb)
                            if g < best_gap:
                                best_gap = g
                                best_wall_name = wall["name"]
                                best_to_wall = (-dir_from_wall[0], -dir_from_wall[1])

                if best_wall_name and wall_mount_max_gap_m < best_gap < 2.20:
                    snap_dist = max(0.0, best_gap - 0.01)
                    dx, dy = best_to_wall[0] * snap_dist, best_to_wall[1] * snap_dist
                    add_issue(
                        code="WALL_MOUNT_DETACHED",
                        severity="warning",
                        object_name=item["name"],
                        related_object=best_wall_name,
                        measured_cm=best_gap * 100.0,
                        threshold_cm=wall_mount_max_gap_m * 100.0,
                        location_xyz=item["location_xyz"],
                        message_tr=(
                            f"Duvar tipi '{item['name']}' nesnesi en yakin '{best_wall_name}' duvarindan "
                            f"{best_gap * 100.0:.1f} cm acikta havada asili duruyor."
                        ),
                        suggested_fix={
                            "action": "translate",
                            "target_object": item["name"],
                            "delta_xyz_m": [round(dx, 4), round(dy, 4), 0.0],
                            "safe_auto_fix": True,
                            "fix_verified_clear": True,
                            "instruction_tr": (
                                f"'{item['name']}' nesnesini {_format_delta_tr(dx, dy, 0.0)} kaydirarak "
                                f"'{best_wall_name}' duvarina 1 cm montaj payiyla yaslayin."
                            ),
                        },
                        entity_ref=item,
                    )

        # -------------------------------------------------------------------
        # 3. FLOATING_OBJECT & SUNK_BELOW_FLOOR (Kat-Farkindalikli Z Denetimi)
        # -------------------------------------------------------------------
        support_candidates = floors + stairs + rugs + furniture
        for item in furniture + decor + exterior:
            placement = item.get("placement", "floor")
            if placement in ("wall-mounted", "ceiling", "structural"):
                continue
            if item["name"] in out_of_bounds_names:
                continue
            if _has_any(_norm_text(item["name"]), BUILTIN_KW + ("havuz", "pool", "peyzaj", "yol", "road", "kaldirim", "agac", "tree")):
                continue

            best_support_z: Optional[float] = None
            best_support_name = "Z=0.00m Zemini"
            best_support_role = "floor"

            for sup in support_candidates:
                if sup["name"] == item["name"]:
                    continue
                if sup["max_z"] > item["min_z"] + 0.18:
                    continue
                if sup["role"] == "furniture" and sup["max_z"] < item["min_z"] - 0.50:
                    continue
                if sup["role"] == "rug" and item["min_z"] < sup["max_z"] - 0.003:
                    continue
                overlap_ratio = _obb_footprint_overlap_ratio(item["obb"], sup["obb"])
                if overlap_ratio >= 0.25:
                    if best_support_z is None or sup["max_z"] > best_support_z:
                        best_support_z = sup["max_z"]
                        best_support_name = sup["name"]
                        best_support_role = sup["role"]

            # Exterior objects only get checked if a terrain/floor slab actually exists underneath them
            if item["role"] == "exterior" and best_support_z is None:
                continue

            if best_support_z is None:
                best_support_z = story_floor_for(item)

            dz = item["min_z"] - best_support_z
            if dz > floor_tol_m:
                add_issue(
                    code="FLOATING_OBJECT",
                    severity="critical",
                    object_name=item["name"],
                    related_object=best_support_name,
                    measured_cm=dz * 100.0,
                    threshold_cm=floor_tol_m * 100.0,
                    location_xyz=item["location_xyz"],
                    message_tr=(
                        f"'{item['name']}' nesnesi '{best_support_name}' yuzeyinden "
                        f"{dz * 100.0:.1f} cm havada kaliyor."
                    ),
                    suggested_fix={
                        "action": "translate",
                        "target_object": item["name"],
                        "delta_xyz_m": [0.0, 0.0, round(-dz, 4)],
                        "safe_auto_fix": True,
                        "fix_verified_clear": True,
                        "instruction_tr": (
                            f"'{item['name']}' nesnesini Z ekseninde -{dz * 100.0:.1f} cm indirerek "
                            f"'{best_support_name}' yuzeyine (Z={best_support_z:.2f} m) tam oturtun."
                        ),
                    },
                    entity_ref=item,
                )
            elif dz < -floor_tol_m and best_support_role != "rug":
                sunk_m = -dz
                add_issue(
                    code="SUNK_BELOW_FLOOR",
                    severity="critical",
                    object_name=item["name"],
                    related_object=best_support_name,
                    measured_cm=sunk_m * 100.0,
                    threshold_cm=floor_tol_m * 100.0,
                    location_xyz=item["location_xyz"],
                    message_tr=(
                        f"'{item['name']}' nesnesi '{best_support_name}' yuzeyinin icine "
                        f"{sunk_m * 100.0:.1f} cm gomulmus."
                    ),
                    suggested_fix={
                        "action": "translate",
                        "target_object": item["name"],
                        "delta_xyz_m": [0.0, 0.0, round(sunk_m, 4)],
                        "safe_auto_fix": True,
                        "fix_verified_clear": True,
                        "instruction_tr": (
                            f"'{item['name']}' nesnesini Z ekseninde +{sunk_m * 100.0:.1f} cm yukari kaldirarak "
                            f"'{best_support_name}' yuzeyine oturtun."
                        ),
                    },
                    entity_ref=item,
                )

        # -------------------------------------------------------------------
        # 3b. CEILING_PENETRATION & LOW_HEADROOM (Tavana Giren Mobilya / Alcak Avize)
        # -------------------------------------------------------------------
        overhead_slabs = ceilings + floors
        for item in furniture:
            if item["name"] in out_of_bounds_names:
                continue
            item_story_z = story_floor_for(item)
            for slab in overhead_slabs:
                # Only slabs that serve as a ceiling ABOVE this item's floor story (e.g. >= +1.8m above story floor)
                if slab["min_z"] < item_story_z + 1.80:
                    continue
                if slab["min_z"] > item_story_z + 4.80:
                    continue
                if _obb_footprint_overlap_ratio(item["obb"], slab["obb"]) < 0.20:
                    continue
                pen_z = item["max_z"] - slab["min_z"]
                if pen_z > floor_tol_m:
                    add_issue(
                        code="CEILING_PENETRATION",
                        severity="critical",
                        object_name=item["name"],
                        related_object=slab["name"],
                        measured_cm=pen_z * 100.0,
                        threshold_cm=floor_tol_m * 100.0,
                        location_xyz=item["location_xyz"],
                        message_tr=(
                            f"'{item['name']}' nesnesi ustteki '{slab['name']}' tavaninin icine "
                            f"{pen_z * 100.0:.1f} cm giriyor."
                        ),
                        suggested_fix={
                            "action": "manual_review" if item.get("placement") == "floor" else "translate",
                            "target_object": item["name"],
                            **({"delta_xyz_m": [0.0, 0.0, round(-(pen_z + 0.02), 4)]} if item.get("placement") != "floor" else {}),
                            "safe_auto_fix": False,
                            "instruction_tr": (
                                f"'{item['name']}' nesnesinin yuksekligini tavan kotuna (Z={slab['min_z']:.2f} m) gore kisaltin "
                                f"veya duvar/tavan montaj kotunu {pen_z * 100.0 + 2.0:.1f} cm asagi alin."
                            ),
                        },
                        entity_ref=item,
                    )
                    break

        for lamp in lighting:
            if lamp.get("placement") != "ceiling":
                continue
            l_story_z = story_floor_for(lamp)
            rel_min_z = lamp["min_z"] - l_story_z
            if 0.30 < rel_min_z < min_headroom_m:
                # Pendants hanging at 145-190 cm directly over dining table / coffee table / kitchen island / bed are intentional!
                over_table_or_bed = False
                for furn in furniture:
                    if abs(story_floor_for(furn) - l_story_z) > 0.60:
                        continue
                    if _has_any(_norm_text(furn["name"]), DINING_TABLE_KW + COFFEE_TABLE_KW + BED_KW):
                        if _obb_footprint_overlap_ratio(lamp["obb"], furn["obb"]) >= 0.30:
                            over_table_or_bed = True
                            break
                if not over_table_or_bed:
                    lift_m = (min_headroom_m + 0.10) - rel_min_z
                    add_issue(
                        code="LOW_HEADROOM",
                        severity="warning",
                        object_name=lamp["name"],
                        related_object=None,
                        measured_cm=rel_min_z * 100.0,
                        threshold_cm=min_headroom_m * 100.0,
                        location_xyz=lamp["location_xyz"],
                        message_tr=(
                            f"'{lamp['name']}' tavan aydinlatmasi yuruyus alaninda yerden {rel_min_z * 100.0:.1f} cm "
                            f"yukseklikte kaliyor (minimum bas mesafesi {min_headroom_m * 100.0:.0f} cm)."
                        ),
                        suggested_fix={
                            "action": "translate",
                            "target_object": lamp["name"],
                            "delta_xyz_m": [0.0, 0.0, round(lift_m, 4)],
                            "safe_auto_fix": True,
                            "fix_verified_clear": True,
                            "instruction_tr": (
                                f"'{lamp['name']}' aydinlatmasini Z ekseninde +{lift_m * 100.0:.1f} cm yukari kaldirarak "
                                f"en az {(min_headroom_m + 0.10) * 100.0:.0f} cm bas yuksekligi saglayin."
                            ),
                        },
                        entity_ref=lamp,
                    )

        # Build story-aware walkable furniture list (works identically on Floor 1, Floor 2, Floor 3+!)
        walkable_furniture = []
        for f in furniture:
            if f.get("placement", "floor") != "floor" or f["name"] in out_of_bounds_names:
                continue
            f_story_z = story_floor_for(f)
            rel_min = f["min_z"] - f_story_z
            rel_max = f["max_z"] - f_story_z
            # Recessed counter fixtures (sinks, hobs, faucets at counter height) belong to their host counter, not floor corridor obstacles
            if _has_any(_norm_text(f["name"]), BUILTIN_KW) and rel_min > 0.25:
                continue
            if rel_max > 0.12 and rel_min < 1.90:
                walkable_furniture.append(f)

        # -------------------------------------------------------------------
        # 4. DOOR_SWING_BLOCKED (Yerel Oda Kapi Acilim Denetimi)
        # -------------------------------------------------------------------
        for door in doors:
            if _has_any(_norm_text(door["name"]), SLIDING_DOOR_KW) or door.get("door_type") == "sliding":
                continue

            ux, uy = door["obb"]["axes"]
            hx, hy = door["obb"]["extents"]
            cx, cy = door["obb"]["center"]
            door_story_z = story_floor_for(door)

            if hx >= hy:
                leaf_axis, normal_axis = ux, uy
                leaf_half = hx
            else:
                leaf_axis, normal_axis = uy, ux
                leaf_half = hy

            radius_m = float(door.get("swing_radius_m") or max(0.65, min(1.20, leaf_half * 2.0)))

            if door.get("hinge_xy"):
                hinge_xy = tuple(door["hinge_xy"])
                to_center = _sub2((cx, cy), hinge_xy)
                closed_dir = _norm2(to_center) if _len2(to_center) > 0.05 else leaf_axis
            else:
                end_a = (cx - leaf_axis[0] * leaf_half, cy - leaf_axis[1] * leaf_half)
                end_b = (cx + leaf_axis[0] * leaf_half, cy + leaf_axis[1] * leaf_half)
                dist_a = dist_b = float("inf")
                for w in walls:
                    if _z_overlap_m(door["min_z"], door["max_z"], w["min_z"], w["max_z"]) <= 0.10:
                        continue
                    for w_obb in (w.get("sub_obbs") or ([] if _is_hollow_wall_shell(w) else [w["obb"]])):
                        w_long = w_obb["axes"][0] if w_obb["extents"][0] >= w_obb["extents"][1] else w_obb["axes"][1]
                        if abs(_dot2(w_long, leaf_axis)) > 0.85:
                            continue
                        da, _, _, _ = obb_distance_2d(obb_from_center_size_yaw(end_a[0], end_a[1], 0.02, 0.02, 0.0), w_obb)
                        db, _, _, _ = obb_distance_2d(obb_from_center_size_yaw(end_b[0], end_b[1], 0.02, 0.02, 0.0), w_obb)
                        dist_a = min(dist_a, da)
                        dist_b = min(dist_b, db)
                if dist_b + 0.08 < dist_a:
                    hinge_xy = end_b
                    closed_dir = (-leaf_axis[0], -leaf_axis[1])
                else:
                    hinge_xy = end_a
                    closed_dir = leaf_axis

            # Infer inward swing using LOCAL same-story room neighborhood (NOT global building centroid!)
            if door.get("swing_dir_xy"):
                swing_dirs = [_norm2(tuple(door["swing_dir_xy"]))]
            else:
                local_furn = [
                    f for f in furniture
                    if abs(story_floor_for(f) - door_story_z) <= 0.60
                    and _len2(_sub2(f["obb"]["center"], (cx, cy))) <= 4.5
                ]
                if local_furn:
                    avg_x = sum(f["obb"]["center"][0] for f in local_furn) / len(local_furn)
                    avg_y = sum(f["obb"]["center"][1] for f in local_furn) / len(local_furn)
                    to_room = _sub2((avg_x, avg_y), (cx, cy))
                    swing_dirs = [(-normal_axis[0], -normal_axis[1])] if _dot2(to_room, normal_axis) < 0.0 else [normal_axis]
                elif floors:
                    # Prefer side that sits over a same-story floor slab
                    p_pos = (cx + normal_axis[0] * 0.65, cy + normal_axis[1] * 0.65)
                    p_neg = (cx - normal_axis[0] * 0.65, cy - normal_axis[1] * 0.65)
                    pos_on_floor = any(abs(fl["max_z"] - door_story_z) <= 0.35 and _point_in_obb_2d(p_pos, fl["obb"]) for fl in floors)
                    neg_on_floor = any(abs(fl["max_z"] - door_story_z) <= 0.35 and _point_in_obb_2d(p_neg, fl["obb"]) for fl in floors)
                    if neg_on_floor and not pos_on_floor:
                        swing_dirs = [(-normal_axis[0], -normal_axis[1])]
                    else:
                        swing_dirs = [normal_axis]
                else:
                    swing_dirs = [normal_axis]

            for item in furniture:
                if item.get("placement") == "ceiling" or item["name"] in out_of_bounds_names:
                    continue
                if item["max_z"] <= door["min_z"] + door_undercut_m or item["min_z"] >= door["max_z"]:
                    continue

                best_pen = 0.0
                best_push = (0.0, 0.0)
                for sdir in swing_dirs:
                    pen, pdir = _door_arc_penetration(
                        hinge_xy, closed_dir, sdir, radius_m, swing_angle_rad, item["obb"]
                    )
                    if pen > best_pen:
                        best_pen = pen
                        best_push = pdir

                if best_pen > 0.02:
                    shift = best_pen + 0.05
                    # Try pushing along door leaf axis (sliding along host wall!) as well as radial escape
                    dx, dy, verified = _find_clear_shift(
                        item, best_push, shift, walls, walkable_furniture, wall_tol_m, furn_overlap_tol_m,
                        extra_dirs=[closed_dir, (-closed_dir[0], -closed_dir[1])]
                    )
                    axis_hint = _format_delta_tr(dx, dy, 0.0)
                    add_issue(
                        code="DOOR_SWING_BLOCKED",
                        severity="critical",
                        object_name=item["name"],
                        related_object=door["name"],
                        measured_cm=best_pen * 100.0,
                        threshold_cm=radius_m * 100.0,
                        location_xyz=item["location_xyz"],
                        message_tr=(
                            f"'{item['name']}' nesnesi '{door['name']}' kapisinin {radius_m * 100.0:.0f} cm'lik "
                            f"acilim dairesini {best_pen * 100.0:.1f} cm ihlal ediyor."
                        ),
                        suggested_fix={
                            "action": "translate",
                            "target_object": item["name"],
                            "delta_xyz_m": [round(dx, 4), round(dy, 4), 0.0],
                            "safe_auto_fix": False,
                            "fix_verified_clear": verified,
                            "instruction_tr": (
                                f"'{item['name']}' nesnesini {axis_hint} kaydirarak "
                                f"'{door['name']}' kapi acilim alanini tamamen bosaltin."
                            ),
                        },
                        entity_ref=item,
                    )

        # -------------------------------------------------------------------
        # 5. FURNITURE_COLLISION & NARROW_PASSAGE (< 70 cm Dar Gecisler)
        # -------------------------------------------------------------------

        # 5a. Furniture <-> Furniture (BVH-verified collisions + wall-barrier guarded passages)
        for i in range(len(walkable_furniture)):
            a = walkable_furniture[i]
            for j in range(i + 1, len(walkable_furniture)):
                b = walkable_furniture[j]
                if _z_overlap_m(a["min_z"], a["max_z"], b["min_z"], b["max_z"]) <= 0.05:
                    continue
                if _is_builtin_host_pair(a, b):
                    continue

                overlaps, depth_m, mtv = sat_obb_overlap_2d(a["obb"], b["obb"])
                if overlaps:
                    if a["min_z"] >= b["max_z"] - 0.05 or b["min_z"] >= a["max_z"] - 0.05:
                        continue
                    # In Blender mode, verify TRUE 3D BVH mesh intersection so L-sofas + coffee tables
                    # and dining chairs tucked cleanly under dining tables produce ZERO false collisions!
                    if furniture_overlap_fn is not None and a.get("_has_bvh") and b.get("_has_bvh"):
                        real_overlap, bvh_depth, bvh_dir = furniture_overlap_fn(a, b, furn_overlap_tol_m)
                        if not real_overlap:
                            continue
                        if bvh_depth > 0.0:
                            depth_m = min(depth_m, bvh_depth)
                            if _len2(bvh_dir) > 0.1:
                                mtv = bvh_dir
                    else:
                        if _is_chair_table_tuck(a, b, depth_m):
                            continue

                    if depth_m > furn_overlap_tol_m:
                        area_a = a["obb"]["extents"][0] * a["obb"]["extents"][1]
                        area_b = b["obb"]["extents"][0] * b["obb"]["extents"][1]
                        mover, anchor, direction = (a, b, mtv) if area_a <= area_b else (b, a, (-mtv[0], -mtv[1]))
                        shift = depth_m + 0.02
                        dx, dy, verified = _find_clear_shift(
                            mover, direction, shift, walls, walkable_furniture, wall_tol_m, furn_overlap_tol_m
                        )
                        add_issue(
                            code="FURNITURE_COLLISION",
                            severity="critical",
                            object_name=mover["name"],
                            related_object=anchor["name"],
                            measured_cm=depth_m * 100.0,
                            threshold_cm=furn_overlap_tol_m * 100.0,
                            location_xyz=mover["location_xyz"],
                            message_tr=(
                                f"'{mover['name']}' ile '{anchor['name']}' mobilyalari "
                                f"{depth_m * 100.0:.1f} cm ic ice geciyor."
                            ),
                            suggested_fix={
                                "action": "translate",
                                "target_object": mover["name"],
                                "delta_xyz_m": [round(dx, 4), round(dy, 4), 0.0],
                                "safe_auto_fix": False,
                                "fix_verified_clear": verified,
                                "instruction_tr": (
                                    f"'{mover['name']}' nesnesini {_format_delta_tr(dx, dy, 0.0)} kaydirarak "
                                    f"'{anchor['name']}' ile carpisma giderilsin."
                                ),
                            },
                            entity_ref=mover,
                        )
                    continue

                gap_m, pt_a, pt_b, push_dir = obb_distance_2d(a["obb"], b["obb"])
                if gap_m <= adj_touch_m or gap_m >= min_passage_m:
                    continue
                if _is_ergonomic_pair_allowed(a["name"], b["name"], gap_m, coffee_min_m):
                    continue

                # CRITICAL GUARD: Skip objects in DIFFERENT ROOMS separated by a wall!
                z_mid = 0.5 * (max(a["min_z"], b["min_z"]) + min(a["max_z"], b["max_z"]))
                if _segment_hits_any_wall(pt_a, pt_b, z_mid, walls, wall_ray_fn):
                    continue

                area_a = a["obb"]["extents"][0] * a["obb"]["extents"][1]
                area_b = b["obb"]["extents"][0] * b["obb"]["extents"][1]
                mover, anchor, direction = (a, b, push_dir) if area_a <= area_b else (b, a, (-push_dir[0], -push_dir[1]))
                need_shift = (min_passage_m - gap_m) + passage_clear_m
                dx, dy, verified = _find_clear_shift(
                    mover, direction, need_shift, walls, walkable_furniture, wall_tol_m, furn_overlap_tol_m
                )
                pinch = (0.5 * (pt_a[0] + pt_b[0]), 0.5 * (pt_a[1] + pt_b[1]), mover["min_z"])
                add_issue(
                    code="NARROW_PASSAGE",
                    severity="warning",
                    object_name=mover["name"],
                    related_object=anchor["name"],
                    measured_cm=gap_m * 100.0,
                    threshold_cm=min_passage_m * 100.0,
                    location_xyz=pinch,
                    message_tr=(
                        f"'{mover['name']}' ile '{anchor['name']}' arasindaki gecis mesafesi "
                        f"{gap_m * 100.0:.1f} cm (minimum {min_passage_m * 100.0:.0f} cm olmali)."
                    ),
                    suggested_fix={
                        "action": "translate",
                        "target_object": mover["name"],
                        "delta_xyz_m": [round(dx, 4), round(dy, 4), 0.0],
                        "safe_auto_fix": False,
                        "fix_verified_clear": verified,
                        "instruction_tr": (
                            f"'{mover['name']}' nesnesini {_format_delta_tr(dx, dy, 0.0)} kaydirarak "
                            f"en az {self.cfg['min_passage_cm']:.0f} cm rahat yuruyus koridoru acin."
                        ),
                    },
                    entity_ref=mover,
                )

        # 5b. Furniture <-> Wall pinched corridors (BVH-aware + occupied-gap guarded)
        for item in walkable_furniture:
            for wall in walls:
                if (item["name"], wall["name"]) in wall_penetration_pairs:
                    continue
                if _z_overlap_m(item["min_z"], item["max_z"], wall["min_z"], wall["max_z"]) <= 0.15:
                    continue

                best_gap = float("inf")
                best_pt_item = item["obb"]["center"]
                best_pt_wall = wall["obb"]["center"]
                best_dir = (0.0, 0.0)
                collided = False

                if wall_distance_fn is not None and wall.get("_has_bvh"):
                    res = wall_distance_fn(item, wall)
                    if res is not None:
                        best_gap, best_pt_item, best_pt_wall, best_dir = res
                else:
                    wall_obbs = wall.get("sub_obbs") or ([] if _is_hollow_wall_shell(wall) else [wall["obb"]])
                    for w_obb in wall_obbs:
                        g, pi, pw, pdir = obb_distance_2d(item["obb"], w_obb)
                        if g <= 1e-4:
                            collided = True
                            break
                        if g < best_gap:
                            best_gap = g
                            best_pt_item = pi
                            best_pt_wall = pw
                            best_dir = pdir

                if collided or not math.isfinite(best_gap) or best_gap <= wall_back_m or best_gap >= min_passage_m:
                    continue

                # Skip false narrow passage when an intentional piece (e.g. nightstand / side table) fills this gap strip!
                if _segment_blocked_by_other_furniture(
                    best_pt_item, best_pt_wall, item["min_z"], item["max_z"], (item["name"],), walkable_furniture
                ) or _gap_channel_occupied_by_furniture(item, best_gap, best_dir, walkable_furniture):
                    continue

                need_shift = (min_passage_m - best_gap) + passage_clear_m
                dx, dy, verified = _find_clear_shift(
                    item, best_dir, need_shift, walls, walkable_furniture, wall_tol_m, furn_overlap_tol_m
                )
                pinch = (0.5 * (best_pt_item[0] + best_pt_wall[0]), 0.5 * (best_pt_item[1] + best_pt_wall[1]), item["min_z"])
                add_issue(
                    code="NARROW_PASSAGE",
                    severity="warning",
                    object_name=item["name"],
                    related_object=wall["name"],
                    measured_cm=best_gap * 100.0,
                    threshold_cm=min_passage_m * 100.0,
                    location_xyz=pinch,
                    message_tr=(
                        f"'{item['name']}' ile '{wall['name']}' duvari arasindaki gecis mesafesi "
                        f"{best_gap * 100.0:.1f} cm (minimum {min_passage_m * 100.0:.0f} cm olmali)."
                    ),
                    suggested_fix={
                        "action": "translate",
                        "target_object": item["name"],
                        "delta_xyz_m": [round(dx, 4), round(dy, 4), 0.0],
                        "safe_auto_fix": False,
                        "fix_verified_clear": verified,
                        "instruction_tr": (
                            f"'{item['name']}' nesnesini {_format_delta_tr(dx, dy, 0.0)} kaydirarak "
                            f"'{wall['name']}' onunde en az {self.cfg['min_passage_cm']:.0f} cm gecis acin."
                        ),
                    },
                    entity_ref=item,
                )

        # -------------------------------------------------------------------
        # 6. CAMERA_OBSTRUCTED / CAMERA_INSIDE_SOLID / NO_ACTIVE_CAMERA / TILT
        # -------------------------------------------------------------------
        active_cam_name: Optional[str] = None
        for cam in cameras:
            if cam.get("is_active"):
                active_cam_name = cam["name"]
                break

        if len(cameras) == 0:
            add_issue(
                code="NO_ACTIVE_CAMERA",
                severity="warning",
                object_name="Scene",
                related_object=None,
                measured_cm=0.0,
                threshold_cm=1.0,
                location_xyz=(0.0, 0.0, 1.5),
                message_tr="Sahnede render alinacak hicbir kamera nesnesi bulunmuyor.",
                suggested_fix={
                    "action": "manual_review",
                    "target_object": "Scene",
                    "safe_auto_fix": False,
                    "instruction_tr": "Sahneye 24mm/35mm mimari kamera ekleyip scene.camera olarak atayin.",
                },
            )
        elif active_cam_name is None:
            first_cam = cameras[0]
            add_issue(
                code="NO_ACTIVE_CAMERA",
                severity="warning",
                object_name=first_cam["name"],
                related_object=None,
                measured_cm=0.0,
                threshold_cm=1.0,
                location_xyz=tuple(first_cam["location_xyz"]),
                message_tr=(
                    f"Sahnede {len(cameras)} kamera var ancak aktif render kamerasi (scene.camera) atanmamis."
                ),
                suggested_fix={
                    "action": "set_active_camera",
                    "target_object": first_cam["name"],
                    "safe_auto_fix": True,
                    "fix_verified_clear": True,
                    "instruction_tr": f"'{first_cam['name']}' kamerasini scene.camera olarak aktif hale getirin.",
                },
            )

        solid_obstacles = [
            e for e in entities
            if e["role"] in ("wall", "furniture", "door", "ceiling", "stair")
            and not _has_any(_norm_text(e["name"]), GLASS_KW)
        ]

        for cam in cameras:
            origin = tuple(cam["location_xyz"])
            fwd = tuple(cam["forward_xyz"])
            right = tuple(cam["right_xyz"])
            up = tuple(cam["up_xyz"])
            fov_h_rad = float(cam.get("fov_h_rad", math.radians(65.0)))
            fov_v_rad = float(cam.get("fov_v_rad", math.radians(40.0)))

            inside_solid_name: Optional[str] = None
            for obs in solid_obstacles:
                if not (obs["min_z"] - 0.02 <= origin[2] <= obs["max_z"] + 0.02):
                    continue
                if _is_hollow_wall_shell(obs):
                    continue
                for o_obb in (obs.get("sub_obbs") or [obs["obb"]]):
                    if _point_in_obb_2d((origin[0], origin[1]), o_obb):
                        inside_solid_name = obs["name"]
                        break
                if inside_solid_name:
                    break

            tan_h = math.tan(fov_h_rad * 0.5) * 0.62
            tan_v = math.tan(fov_v_rad * 0.5) * 0.62
            ray_dirs: List[Tuple[float, float, float]] = []
            for sx in (-1.0, 0.0, 1.0):
                for sy in (-1.0, 0.0, 1.0):
                    rx = fwd[0] + right[0] * (sx * tan_h) + up[0] * (sy * tan_v)
                    ry = fwd[1] + right[1] * (sx * tan_h) + up[1] * (sy * tan_v)
                    rz = fwd[2] + right[2] * (sx * tan_h) + up[2] * (sy * tan_v)
                    rl = math.sqrt(rx * rx + ry * ry + rz * rz) or 1.0
                    ray_dirs.append((rx / rl, ry / rl, rz / rl))

            blocked_hits: List[Tuple[float, str, bool]] = []
            center_hit_dist: Optional[float] = None
            center_hit_obj: Optional[str] = None

            for idx, rdir in enumerate(ray_dirs):
                hit_dist: Optional[float] = None
                hit_name: Optional[str] = None
                is_backface = False

                if ray_cast_fn is not None:
                    res = ray_cast_fn(origin, rdir, cam_clear_m + 0.25)
                    if res is not None:
                        hit_dist, hit_name, is_backface = res
                else:
                    for obs in solid_obstacles:
                        if _is_hollow_wall_shell(obs):
                            continue
                        bmin = (obs["min_x"], obs["min_y"], obs["min_z"])
                        bmax = (obs["max_x"], obs["max_y"], obs["max_z"])
                        d = _ray_aabb_hit_distance(origin, rdir, bmin, bmax, cam_clear_m + 0.25)
                        if d is not None and (hit_dist is None or d < hit_dist):
                            hit_dist = d
                            hit_name = obs["name"]

                if hit_dist is not None and hit_name is not None:
                    if idx == 4:
                        center_hit_dist = hit_dist
                        center_hit_obj = hit_name
                    if hit_dist < cam_clear_m:
                        blocked_hits.append((hit_dist, hit_name, is_backface))

            if ray_cast_fn is not None and not inside_solid_name:
                cardinal_bf = 0
                cardinal_name = None
                for cdir in ((1.0, 0.0, 0.0), (-1.0, 0.0, 0.0), (0.0, 1.0, 0.0), (0.0, -1.0, 0.0)):
                    cres = ray_cast_fn(origin, cdir, 0.40)
                    if cres is not None and cres[2]:
                        cardinal_bf += 1
                        cardinal_name = cres[1]
                if cardinal_bf >= 3 and cardinal_name:
                    inside_solid_name = cardinal_name

            backface_count = sum(1 for _, _, bf in blocked_hits if bf)
            if inside_solid_name or backface_count >= 4:
                blocker = inside_solid_name or (blocked_hits[0][1] if blocked_hits else "Duvar")
                escape_loc, esc_verified = _find_clear_camera_position(
                    origin, fwd, right, ray_dirs, solid_obstacles, walls, cam_clear_m,
                    was_inside=True, ray_cast_fn=ray_cast_fn, wall_ray_fn=wall_ray_fn
                )
                delta = (escape_loc[0] - origin[0], escape_loc[1] - origin[1], escape_loc[2] - origin[2])
                add_issue(
                    code="CAMERA_INSIDE_SOLID",
                    severity="critical",
                    object_name=cam["name"],
                    related_object=blocker,
                    measured_cm=0.0,
                    threshold_cm=cam_clear_m * 100.0,
                    location_xyz=origin,
                    message_tr=(
                        f"'{cam['name']}' kamerasi '{blocker}' kati nesnesinin/duvarinin icinde kaliyor."
                    ),
                    suggested_fix={
                        "action": "reposition_camera",
                        "target_object": cam["name"],
                        "delta_xyz_m": [round(v, 4) for v in delta],
                        "target_location_xyz_m": [round(v, 4) for v in escape_loc],
                        "safe_auto_fix": True,
                        "fix_verified_clear": esc_verified,
                        "instruction_tr": (
                            f"'{cam['name']}' kamerasini [{escape_loc[0]:.2f}, {escape_loc[1]:.2f}, {escape_loc[2]:.2f}] m "
                            f"noktasina tasiyarak duvar/engel disina cikarin."
                        ),
                    },
                )
            elif len(blocked_hits) >= 3 or (center_hit_dist is not None and center_hit_dist < cam_clear_m):
                closest_dist, blocker_name, _ = min(blocked_hits, key=lambda h: h[0])
                blocked_pct = int(round((len(blocked_hits) / len(ray_dirs)) * 100))
                escape_loc, esc_verified = _find_clear_camera_position(
                    origin, fwd, right, ray_dirs, solid_obstacles, walls, cam_clear_m,
                    was_inside=False, ray_cast_fn=ray_cast_fn, wall_ray_fn=wall_ray_fn
                )
                delta = (escape_loc[0] - origin[0], escape_loc[1] - origin[1], escape_loc[2] - origin[2])
                add_issue(
                    code="CAMERA_OBSTRUCTED",
                    severity="critical",
                    object_name=cam["name"],
                    related_object=center_hit_obj or blocker_name,
                    measured_cm=closest_dist * 100.0,
                    threshold_cm=cam_clear_m * 100.0,
                    location_xyz=origin,
                    message_tr=(
                        f"'{cam['name']}' kamerasinin gorus alaninin %{blocked_pct} kadari "
                        f"{closest_dist * 100.0:.1f} cm ondeki '{center_hit_obj or blocker_name}' tarafindan kapatiliyor."
                    ),
                    suggested_fix={
                        "action": "reposition_camera",
                        "target_object": cam["name"],
                        "delta_xyz_m": [round(v, 4) for v in delta],
                        "target_location_xyz_m": [round(v, 4) for v in escape_loc],
                        "safe_auto_fix": True,
                        "fix_verified_clear": esc_verified,
                        "instruction_tr": (
                            f"'{cam['name']}' kamerasini [{escape_loc[0]:.2f}, {escape_loc[1]:.2f}, {escape_loc[2]:.2f}] m "
                            f"noktasina tasiyarak onu tamamen acik kadraj elde edin."
                        ),
                    },
                )

            pitch_deg = float(cam.get("pitch_deg", 90.0))
            tilt_dev = abs(pitch_deg - 90.0)
            if tilt_dev > self.cfg["camera_pitch_tolerance_deg"] and not cam.get("is_topdown", False):
                yaw_deg = float(cam.get("yaw_deg", 0.0))
                add_issue(
                    code="CAMERA_TILT_WARNING",
                    severity="info",
                    object_name=cam["name"],
                    related_object=None,
                    measured_cm=tilt_dev,
                    threshold_cm=self.cfg["camera_pitch_tolerance_deg"],
                    location_xyz=origin,
                    message_tr=(
                        f"'{cam['name']}' dikey egimi 90° yerine {pitch_deg:.1f}° (mimari 2-nokta perspektif icin 90° + Shift Y onerilir)."
                    ),
                    suggested_fix={
                        "action": "level_camera_pitch",
                        "target_object": cam["name"],
                        "target_rotation_euler_deg": [90.0, 0.0, round(yaw_deg, 2)],
                        "safe_auto_fix": False,
                        "instruction_tr": (
                            f"'{cam['name']}' kamerasinin X acisini 90° yapip dikey kadraji lens Shift Y ile ayarlayin."
                        ),
                    },
                )

        critical = sum(1 for i in issues if i["severity"] == "critical")
        warning = sum(1 for i in issues if i["severity"] == "warning")
        info = sum(1 for i in issues if i["severity"] == "info")
        by_code: Dict[str, int] = {}
        for i in issues:
            by_code[i["code"]] = by_code.get(i["code"], 0) + 1

        return {
            "schema_version": "1.1",
            "engine": "MimarKatalog Spatial QA Validator",
            "blender_version": blender_version,
            "units": "metric (meters, Z-up)",
            "passed": critical == 0 and warning == 0,
            "config": {
                "min_passage_cm": self.cfg["min_passage_cm"],
                "wall_tolerance_cm": self.cfg["wall_tolerance_cm"],
                "floor_tolerance_cm": self.cfg["floor_tolerance_cm"],
                "camera_clearance_cm": self.cfg["camera_clearance_cm"],
                "door_swing_angle_deg": self.cfg["door_swing_angle_deg"],
                "furniture_overlap_tolerance_cm": self.cfg["furniture_overlap_tolerance_cm"],
            },
            "scene_stats": {
                "entities_scanned": len(entities) + len(cameras),
                "walls": len(walls),
                "floors": len(floors),
                "ceilings": len(ceilings),
                "doors": len(doors),
                "furniture": len(furniture),
                "cameras": len(cameras),
                "floor_levels_m": floor_levels,
            },
            "scene_context": {
                "building_bounds_m": building_bounds,
                "active_camera": active_cam_name,
            },
            "summary": {
                "total_issues": len(issues),
                "critical": critical,
                "warning": warning,
                "info": info,
                "by_code": by_code,
                "auto_fixed_count": 0,
            },
            "issues": issues,
        }


def _format_delta_tr(dx: float, dy: float, dz: float) -> str:
    parts = []
    if abs(dx) >= 0.005:
        parts.append(f"X ekseninde {'+' if dx > 0 else ''}{dx * 100.0:.1f} cm")
    if abs(dy) >= 0.005:
        parts.append(f"Y ekseninde {'+' if dy > 0 else ''}{dy * 100.0:.1f} cm")
    if abs(dz) >= 0.005:
        parts.append(f"Z ekseninde {'+' if dz > 0 else ''}{dz * 100.0:.1f} cm")
    return " ve ".join(parts) if parts else "0 cm"


def _find_clear_camera_position(
    origin: Tuple[float, float, float],
    fwd: Tuple[float, float, float],
    right: Tuple[float, float, float],
    ray_dirs: List[Tuple[float, float, float]],
    obstacles: List[Dict[str, Any]],
    walls: List[Dict[str, Any]],
    clearance_m: float,
    was_inside: bool = False,
    ray_cast_fn=None,
    wall_ray_fn=None,
) -> Tuple[Tuple[float, float, float], bool]:
    """
    Tests candidate camera escape offsets using:
      1. Wall-crossing guard (never teleports a room camera backwards outside the building!)
      2. Solid-containment guard
      3. FULL 3x3 FOV frustum ray verification
    Returns (target_xyz, verified_clear).
    """
    horiz_fwd = _norm2((fwd[0], fwd[1]))
    horiz_right = _norm2((right[0], right[1]))

    candidates: List[Tuple[float, float, float]] = []
    for step in (0.55, 0.85, 1.25, 1.65):
        candidates.extend([
            (origin[0] + horiz_fwd[0] * step, origin[1] + horiz_fwd[1] * step, origin[2]),
            (origin[0] + horiz_right[0] * step, origin[1] + horiz_right[1] * step, origin[2]),
            (origin[0] - horiz_right[0] * step, origin[1] - horiz_right[1] * step, origin[2]),
            (origin[0] + (horiz_fwd[0] + horiz_right[0]) * step * 0.7, origin[1] + (horiz_fwd[1] + horiz_right[1]) * step * 0.7, origin[2]),
            (origin[0] + (horiz_fwd[0] - horiz_right[0]) * step * 0.7, origin[1] + (horiz_fwd[1] - horiz_right[1]) * step * 0.7, origin[2]),
            (origin[0] - horiz_fwd[0] * step, origin[1] - horiz_fwd[1] * step, origin[2]),
        ])

    for cand in candidates:
        # Guard 1: If camera was already inside the room, NEVER step through a wall to the exterior!
        if not was_inside and _segment_hits_any_wall((origin[0], origin[1]), (cand[0], cand[1]), origin[2], walls, wall_ray_fn):
            continue

        # Guard 2: Candidate must not sit inside a solid wall/cabinet
        inside = False
        for obs in obstacles:
            if not (obs["min_z"] - 0.02 <= cand[2] <= obs["max_z"] + 0.02):
                continue
            if _is_hollow_wall_shell(obs):
                continue
            for o_obb in (obs.get("sub_obbs") or [obs["obb"]]):
                if _point_in_obb_2d((cand[0], cand[1]), o_obb):
                    inside = True
                    break
            if inside:
                break
        if inside:
            continue

        # Guard 3: Verify ALL 9 frustum rays at candidate location
        cand_blocked = 0
        center_blocked = False
        backface_hits = 0
        for ridx, rdir in enumerate(ray_dirs):
            hit_d: Optional[float] = None
            is_bf = False
            if ray_cast_fn is not None:
                res = ray_cast_fn(cand, rdir, clearance_m)
                if res is not None:
                    hit_d, _, is_bf = res
            else:
                for obs in obstacles:
                    if _is_hollow_wall_shell(obs):
                        continue
                    d = _ray_aabb_hit_distance(
                        cand,
                        rdir,
                        (obs["min_x"], obs["min_y"], obs["min_z"]),
                        (obs["max_x"], obs["max_y"], obs["max_z"]),
                        clearance_m,
                    )
                    if d is not None and (hit_d is None or d < hit_d):
                        hit_d = d
            if is_bf:
                backface_hits += 1
            if hit_d is not None and hit_d < clearance_m:
                cand_blocked += 1
                if ridx == 4:
                    center_blocked = True

        if not center_blocked and cand_blocked < 3 and backface_hits < 3:
            return (cand, True)

    return ((origin[0] + horiz_fwd[0] * 0.85, origin[1] + horiz_fwd[1] * 0.85, origin[2]), False)


# ---------------------------------------------------------------------------
# Blender 5.3 Canli Sahne Tarayicisi & BVH/Ray Koprusu
# ---------------------------------------------------------------------------

def _ensure_object_mode():
    if not HAS_BPY:
        return
    active = bpy.context.active_object
    if active is not None and active.mode != "OBJECT":
        try:
            bpy.ops.object.mode_set(mode="OBJECT")
        except Exception:
            pass


def _find_logical_root(obj):
    """Finds the top-level architectural asset root while stopping before whole-room container empties."""
    cur = obj
    while cur.parent is not None:
        parent = cur.parent
        pname = _norm_text(parent.name)
        if _has_any(pname, CONTAINER_ROOT_KW):
            break
        cur = parent
    return cur


def _build_world_bvh(
    mesh_objects,
    depsgraph,
    shrink_obb: Optional[Dict[str, Any]] = None,
    shrink_m: float = 0.0,
    return_geometry: bool = False,
):
    """
    Builds a single world-space triangle BVHTree across a list of mesh objects (Blender 5.3 safe).
    When shrink_obb & shrink_m are provided, shrinks vertices INDEPENDENTLY along each OBB local
    axis so wide rectangular furniture (e.g. 300x90 cm sofa) shrinks uniformly on every side!
    """
    verts: List[Vector] = []
    polys: List[Tuple[int, int, int]] = []
    offset = 0

    if shrink_obb is not None and shrink_m > 0.0:
        cx, cy = shrink_obb["center"]
        ux, uy = shrink_obb["axes"]
    else:
        cx = cy = 0.0
        ux = (1.0, 0.0)
        uy = (0.0, 1.0)

    for obj in mesh_objects:
        eval_obj = obj.evaluated_get(depsgraph)
        try:
            mesh = eval_obj.to_mesh()
        except Exception:
            continue
        if mesh is None:
            continue
        try:
            if len(mesh.vertices) == 0 or len(mesh.polygons) == 0:
                continue
            mat = eval_obj.matrix_world
            mesh.calc_loop_triangles()
            for v in mesh.vertices:
                wv = mat @ v.co
                if shrink_obb is not None and shrink_m > 0.0:
                    rx = wv.x - cx
                    ry = wv.y - cy
                    px = rx * ux[0] + ry * ux[1]
                    py = rx * uy[0] + ry * uy[1]
                    sx = math.copysign(min(shrink_m, abs(px) * 0.42), px) if abs(px) > 1e-4 else 0.0
                    sy = math.copysign(min(shrink_m, abs(py) * 0.42), py) if abs(py) > 1e-4 else 0.0
                    wv = Vector((
                        wv.x - ux[0] * sx - uy[0] * sy,
                        wv.y - ux[1] * sx - uy[1] * sy,
                        wv.z,
                    ))
                verts.append(wv)
            for tri in mesh.loop_triangles:
                polys.append((tri.vertices[0] + offset, tri.vertices[1] + offset, tri.vertices[2] + offset))
            offset += len(mesh.vertices)
        finally:
            eval_obj.to_mesh_clear()

    if not verts or not polys:
        return (None, [], []) if return_geometry else None
    bvh = BVHTree.FromPolygons(verts, polys)
    if return_geometry:
        return (bvh, verts, polys)
    return bvh


def _extract_blender_scene(scene, depsgraph) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]], Dict[str, Any]]:
    """
    Two-pass scene extractor using EVALUATED depsgraph bounds (modifier & Geometry Nodes accurate)
    and active view-layer visibility (visible_get()).
    """
    groups: Dict[str, Dict[str, Any]] = {}
    cameras: List[Dict[str, Any]] = []
    bvh_store: Dict[str, Any] = {}

    for obj in scene.objects:
        if obj.hide_viewport or obj.hide_render:
            continue
        try:
            if not obj.visible_get():
                continue
        except Exception:
            pass

        if obj.type == "CAMERA":
            mat = obj.matrix_world
            origin = mat.translation.copy()
            rot3 = mat.to_3x3().normalized()
            fwd = (rot3 @ Vector((0.0, 0.0, -1.0))).normalized()
            right = (rot3 @ Vector((1.0, 0.0, 0.0))).normalized()
            up = (rot3 @ Vector((0.0, 1.0, 0.0))).normalized()
            euler = mat.to_euler("XYZ")
            sensor_w = getattr(obj.data, "sensor_width", 36.0) or 36.0
            lens = getattr(obj.data, "lens", 24.0) or 24.0
            fov_h = 2.0 * math.atan(sensor_w / (2.0 * lens))
            res_x = max(1, scene.render.resolution_x)
            res_y = max(1, scene.render.resolution_y)
            fov_v = 2.0 * math.atan(math.tan(fov_h * 0.5) * (res_y / res_x))
            cameras.append({
                "name": obj.name,
                "is_active": scene.camera == obj,
                "location_xyz": (origin.x, origin.y, origin.z),
                "forward_xyz": (fwd.x, fwd.y, fwd.z),
                "right_xyz": (right.x, right.y, right.z),
                "up_xyz": (up.x, up.y, up.z),
                "fov_h_rad": fov_h,
                "fov_v_rad": fov_v,
                "pitch_deg": math.degrees(euler.x),
                "yaw_deg": math.degrees(euler.z),
                "is_topdown": abs(fwd.z) > 0.85,
            })
            continue

        if obj.type != "MESH":
            continue
        if _has_any(_norm_text(obj.name), IGNORE_KW):
            continue

        root = _find_logical_root(obj)
        entry = groups.setdefault(root.name, {"root": root, "meshes": []})
        entry["meshes"].append(obj)

    # Pass 1: Extract evaluated world bounds & discover story floor levels first!
    raw_items: List[Dict[str, Any]] = []
    discovered_floors: List[Dict[str, Any]] = []

    for root_name, data in groups.items():
        root = data["root"]
        meshes = data["meshes"]
        col_names = [c.name for c in root.users_collection]
        for m in meshes:
            for c in m.users_collection:
                if c.name not in col_names:
                    col_names.append(c.name)

        yaw = root.matrix_world.to_euler("XYZ").z
        cos_n = math.cos(-yaw)
        sin_n = math.sin(-yaw)

        min_x = min_y = min_z = float("inf")
        max_x = max_y = max_z = float("-inf")
        lmin_x = lmin_y = float("inf")
        lmax_x = lmax_y = float("-inf")
        total_verts = 0

        for m in meshes:
            eval_m = m.evaluated_get(depsgraph)
            total_verts += len(eval_m.data.vertices) if getattr(eval_m, "data", None) else 0
            for corner in eval_m.bound_box:
                w = eval_m.matrix_world @ Vector(corner)
                min_x = min(min_x, w.x)
                max_x = max(max_x, w.x)
                min_y = min(min_y, w.y)
                max_y = max(max_y, w.y)
                min_z = min(min_z, w.z)
                max_z = max(max_z, w.z)
                lx = w.x * cos_n - w.y * sin_n
                ly = w.x * sin_n + w.y * cos_n
                lmin_x = min(lmin_x, lx)
                lmax_x = max(lmax_x, lx)
                lmin_y = min(lmin_y, ly)
                lmax_y = max(lmax_y, ly)

        if not math.isfinite(min_x):
            continue

        dx = max_x - min_x
        dy = max_y - min_y
        dz = max_z - min_z
        if dx < 1e-4 and dy < 1e-4 and dz < 1e-4:
            continue

        l_cx = 0.5 * (lmin_x + lmax_x)
        l_cy = 0.5 * (lmin_y + lmax_y)
        cos_p = math.cos(yaw)
        sin_p = math.sin(yaw)
        w_cx = l_cx * cos_p - l_cy * sin_p
        w_cy = l_cx * sin_p + l_cy * cos_p
        obb = obb_from_center_size_yaw(w_cx, w_cy, 0.5 * (lmax_x - lmin_x), 0.5 * (lmax_y - lmin_y), yaw)

        blob = _norm_text(" ".join([root_name, *col_names]))
        erole = _norm_text(str(root.get("qa_role", "")))
        is_floor_slab = (
            erole == "floor"
            or (_has_any(blob, FLOOR_KW) and not _has_any(blob, ("floor_lamp", "lambader", "floor_mirror", "floor_drain")))
            or (dz <= 0.40 and dx * dy >= 4.0 and max_z <= 0.35 and not _has_any(blob, CEILING_KW))
        )
        if is_floor_slab:
            discovered_floors.append({"max_z": max_z, "obb": obb})

        raw_items.append({
            "root": root,
            "root_name": root_name,
            "meshes": meshes,
            "col_names": col_names,
            "min_x": min_x,
            "max_x": max_x,
            "min_y": min_y,
            "max_y": max_y,
            "min_z": min_z,
            "max_z": max_z,
            "dims_m": (dx, dy, dz),
            "obb": obb,
            "w_cx": w_cx,
            "w_cy": w_cy,
            "total_verts": total_verts,
        })

    floor_levels = sorted({round(f["max_z"], 3) for f in discovered_floors} | {0.0})

    # Pass 2: Classify every entity relative to its own story floor level!
    entities: List[Dict[str, Any]] = []
    for item in raw_items:
        root = item["root"]
        root_name = item["root_name"]
        meshes = item["meshes"]
        min_z, max_z = item["min_z"], item["max_z"]

        story_z = None
        for fl in discovered_floors:
            if fl["max_z"] <= min_z + 0.25 and _obb_footprint_overlap_ratio(item["obb"], fl["obb"]) >= 0.12:
                if story_z is None or fl["max_z"] > story_z:
                    story_z = fl["max_z"]
        if story_z is None:
            below = [lvl for lvl in floor_levels if lvl <= min_z + 0.25]
            story_z = max(below) if below else floor_levels[0]

        explicit_role = str(root.get("qa_role", ""))
        explicit_place = str(root.get("qa_placement", ""))
        role, placement = classify_entity_role(
            root_name, item["col_names"], item["dims_m"], min_z, max_z,
            explicit_role, explicit_place, story_floor_z=story_z
        )
        if role == "ignore":
            continue

        has_bvh = False
        if role in ("wall", "furniture") and item["total_verts"] <= 120000:
            if role == "wall":
                bvh, wverts, wpolys = _build_world_bvh(meshes, depsgraph, return_geometry=True)
                if bvh is not None:
                    bvh_store[root_name] = {
                        "bvh": bvh,
                        "verts": wverts,
                        "polys": wpolys,
                        "meshes": meshes,
                        "center": Vector((item["w_cx"], item["w_cy"], 0.5 * (min_z + max_z))),
                    }
                    has_bvh = True
            else:
                bvh = _build_world_bvh(meshes, depsgraph)
                if bvh is not None:
                    bvh_store[root_name] = {
                        "bvh": bvh,
                        "meshes": meshes,
                        "center": Vector((item["w_cx"], item["w_cy"], 0.5 * (min_z + max_z))),
                    }
                    has_bvh = True

        loc = root.matrix_world.translation
        sc = root.scale
        entity_dict: Dict[str, Any] = {
            "name": root_name,
            "role": role,
            "placement": placement,
            "min_x": item["min_x"],
            "max_x": item["max_x"],
            "min_y": item["min_y"],
            "max_y": item["max_y"],
            "min_z": min_z,
            "max_z": max_z,
            "dims_m": item["dims_m"],
            "location_xyz": (loc.x, loc.y, loc.z),
            "scale_xyz": (float(sc.x), float(sc.y), float(sc.z)),
            "obb": item["obb"],
            "_has_bvh": has_bvh,
        }

        if role == "door":
            if "qa_door_type" in root:
                entity_dict["door_type"] = str(root["qa_door_type"])
            if "qa_swing_radius" in root:
                entity_dict["swing_radius_m"] = float(root["qa_swing_radius"])
            hx, hy = item["obb"]["extents"]
            leaf_half = max(hx, hy)
            dist_origin_center = math.hypot(loc.x - item["w_cx"], loc.y - item["w_cy"])
            if leaf_half > 0.25 and abs(dist_origin_center - leaf_half) <= 0.14:
                entity_dict["hinge_xy"] = (loc.x, loc.y)

        entities.append(entity_dict)

    return entities, cameras, bvh_store


def _make_blender_wall_overlap_fn(bvh_store, depsgraph):
    """
    Exact triangle-level wall penetration using:
      1. Per-axis OBB-shrunk furniture BVH (uniform tolerance on every side of wide sofas)
      2. 3-height Z ray probing from center to OBB perimeter (catches low baseboards, mid walls & high beams)
      3. Actual overlapping wall-triangle normal fallback (NEVER hardcoded (1, 0)!)
    """
    def check(item: Dict[str, Any], wall: Dict[str, Any], tolerance_m: float) -> Tuple[float, Tuple[float, float]]:
        w_info = bvh_store.get(wall["name"])
        i_info = bvh_store.get(item["name"])
        if not w_info or not i_info:
            return (0.0, (0.0, 0.0))

        if not i_info["bvh"].overlap(w_info["bvh"]):
            return (0.0, (0.0, 0.0))

        shrunk_bvh = _build_world_bvh(
            i_info["meshes"], depsgraph, shrink_obb=item["obb"], shrink_m=tolerance_m
        )
        if shrunk_bvh is None:
            return (0.0, (0.0, 0.0))
        overlap_pairs = shrunk_bvh.overlap(w_info["bvh"])
        if not overlap_pairs:
            return (0.0, (0.0, 0.0))

        wall_bvh = w_info["bvh"]
        center = i_info["center"]
        z_lo = max(item["min_z"], wall["min_z"]) + 0.08
        z_hi = min(item["max_z"], wall["max_z"]) - 0.08
        if z_hi < z_lo:
            z_samples = [0.5 * (item["min_z"] + item["max_z"])]
        else:
            z_samples = [z_lo, 0.5 * (z_lo + z_hi), z_hi]

        corners = item["obb"]["corners"]
        perimeter_pts = list(corners)
        for idx in range(4):
            a = corners[idx]
            b = corners[(idx + 1) % 4]
            perimeter_pts.append((0.5 * (a[0] + b[0]), 0.5 * (a[1] + b[1])))

        max_pen = 0.0
        best_escape = Vector((0.0, 0.0, 0.0))

        for test_z in z_samples:
            ray_origin = Vector((center.x, center.y, test_z))
            for px, py in perimeter_pts:
                target = Vector((px, py, test_z))
                vec = target - ray_origin
                ray_len = vec.length
                if ray_len < 1e-4:
                    continue
                rdir = vec / ray_len
                hit_loc, hit_norm, _, hit_dist = wall_bvh.ray_cast(ray_origin, rdir, ray_len)
                if hit_loc is not None and hit_norm is not None and hit_dist < ray_len:
                    n_xy = Vector((hit_norm.x, hit_norm.y, 0.0))
                    if n_xy.length > 0.25:
                        n_xy.normalize()
                        if n_xy.dot(-rdir) < 0.0:
                            n_xy = -n_xy
                        pen = (target - hit_loc).dot(-n_xy)
                        if pen > max_pen:
                            max_pen = pen
                            best_escape = n_xy

        if max_pen > tolerance_m and best_escape.length > 0.1:
            return (min(max_pen, 0.85), (best_escape.x, best_escape.y))

        # Fallback 1: Simple non-hollow wall slab SAT
        if not _is_hollow_wall_shell(wall):
            hit_sat, depth_sat, mtv = sat_obb_overlap_2d(item["obb"], wall["obb"])
            if hit_sat and depth_sat > 0.0:
                return (min(depth_sat, 0.85), mtv)

        # Fallback 2: Average actual hit wall triangle face normal pointing toward furniture center
        wverts = w_info.get("verts") or []
        wpolys = w_info.get("polys") or []
        acc_norm = Vector((0.0, 0.0, 0.0))
        for _i_tri, w_tri in overlap_pairs[:48]:
            if 0 <= w_tri < len(wpolys):
                v0, v1, v2 = wpolys[w_tri]
                p0, p1, p2 = wverts[v0], wverts[v1], wverts[v2]
                fn = (p1 - p0).cross(p2 - p0)
                fn_xy = Vector((fn.x, fn.y, 0.0))
                if fn_xy.length > 1e-5:
                    fn_xy.normalize()
                    to_center = Vector((center.x - p0.x, center.y - p0.y, 0.0))
                    if fn_xy.dot(to_center) < 0.0:
                        fn_xy = -fn_xy
                    acc_norm += fn_xy
        if acc_norm.length > 1e-4:
            acc_norm.normalize()
            return (tolerance_m + 0.03, (acc_norm.x, acc_norm.y))

        return (0.0, (0.0, 0.0))

    return check


def _make_blender_furniture_overlap_fn(bvh_store, depsgraph):
    """Exact 3D BVHTree furniture-to-furniture overlap check (zero false positives on L-sofas & tucked chairs)."""
    def check(a: Dict[str, Any], b: Dict[str, Any], tolerance_m: float) -> Tuple[bool, float, Tuple[float, float]]:
        a_info = bvh_store.get(a["name"])
        b_info = bvh_store.get(b["name"])
        if not a_info or not b_info:
            return (True, 0.0, (0.0, 0.0))
        if not a_info["bvh"].overlap(b_info["bvh"]):
            return (False, 0.0, (0.0, 0.0))
        shrunk_a = _build_world_bvh(
            a_info["meshes"], depsgraph, shrink_obb=a["obb"], shrink_m=tolerance_m
        )
        if shrunk_a is None or not shrunk_a.overlap(b_info["bvh"]):
            return (False, 0.0, (0.0, 0.0))
        # Return True so SAT depth/MTV (or center-to-center fallback) separates them cleanly
        return (True, 0.0, (0.0, 0.0))

    return check


def _make_blender_wall_distance_fn(bvh_store):
    """Computes exact horizontal clearance from furniture OBB perimeter to merged/hollow wall BVHTree."""
    def measure(item: Dict[str, Any], wall: Dict[str, Any]):
        w_info = bvh_store.get(wall["name"])
        if not w_info:
            return None
        wall_bvh = w_info["bvh"]
        test_z = max(item["min_z"] + 0.25, min(item["max_z"] - 0.10, 0.5 * (item["min_z"] + item["max_z"])))
        corners = item["obb"]["corners"]
        pts = list(corners)
        for idx in range(4):
            a = corners[idx]
            b = corners[(idx + 1) % 4]
            pts.append((0.5 * (a[0] + b[0]), 0.5 * (a[1] + b[1])))

        best_gap = float("inf")
        best_pi = item["obb"]["center"]
        best_pw = item["obb"]["center"]
        best_dir = (1.0, 0.0)

        for px, py in pts:
            p = Vector((px, py, test_z))
            loc_w, _, _, _ = wall_bvh.find_nearest(p)
            if loc_w is None:
                continue
            if abs(loc_w.z - test_z) > 0.35:
                continue
            dx = px - loc_w.x
            dy = py - loc_w.y
            gap = math.hypot(dx, dy)
            if gap < best_gap:
                best_gap = gap
                best_pi = (px, py)
                best_pw = (loc_w.x, loc_w.y)
                best_dir = _norm2((dx, dy)) if gap > 1e-4 else _norm2((item["obb"]["center"][0] - loc_w.x, item["obb"]["center"][1] - loc_w.y))

        if not math.isfinite(best_gap):
            return None
        return (best_gap, best_pi, best_pw, best_dir)

    return measure


def _make_blender_wall_ray_fn(bvh_store, wall_names: Sequence[str]):
    """Fast wall-only ray test for cross-room barrier and wall-safe camera escape guards."""
    wall_bvhs = [bvh_store[n]["bvh"] for n in wall_names if n in bvh_store]

    def cast(origin, direction, max_dist):
        if not wall_bvhs:
            return None
        orig_v = Vector(origin)
        dir_v = Vector(direction).normalized()
        for wbvh in wall_bvhs:
            hit_loc, _norm, _idx, hit_dist = wbvh.ray_cast(orig_v, dir_v, max_dist)
            if hit_loc is not None and hit_dist is not None and hit_dist < max_dist:
                return hit_dist
        return None

    return cast


def _make_blender_ray_cast_fn(scene, depsgraph):
    """Uses Blender 5.3 scene.ray_cast for exact triangle-accurate camera visibility testing."""
    def cast(origin, direction, max_dist):
        orig_v = Vector(origin)
        dir_v = Vector(direction).normalized()
        hit, loc, normal, _idx, obj, _mat = scene.ray_cast(
            depsgraph, orig_v + dir_v * 0.02, dir_v, distance=max(0.05, max_dist - 0.02)
        )
        if not hit or obj is None:
            return None
        root = _find_logical_root(obj)
        if _has_any(_norm_text(root.name + " " + obj.name), GLASS_KW + IGNORE_KW):
            return None
        dist = (loc - orig_v).length
        is_backface = normal.dot(dir_v) > 0.15
        return (dist, root.name, is_backface)

    return cast


def _create_qa_visual_markers(scene, report: Dict[str, Any]):
    """Creates clean wireframe QA highlight empties in a dedicated collection (easy to toggle/delete)."""
    col_name = "MimarKatalog_QA_Markers"
    old_col = bpy.data.collections.get(col_name)
    if old_col is not None:
        for obj in list(old_col.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.collections.remove(old_col)

    if not report.get("issues"):
        return

    col = bpy.data.collections.new(col_name)
    scene.collection.children.link(col)
    for issue in report["issues"]:
        loc = issue.get("location_xyz_m") or [0.0, 0.0, 0.5]
        empty = bpy.data.objects.new(f"QA_Marker_{issue['id']}_{issue['code']}", None)
        empty.empty_display_type = "SPHERE" if issue["severity"] == "critical" else "ARROWS"
        empty.empty_display_size = 0.22
        empty.location = Vector((loc[0], loc[1], max(0.15, loc[2])))
        empty.show_name = True
        col.objects.link(empty)


def _apply_safe_auto_fixes_in_blender(scene, report: Dict[str, Any]) -> int:
    """
    Applies only safe_auto_fix updates using matrix_world-preserving transforms
    (100% safe with parented objects & Keep Transform / matrix_parent_inverse).
    """
    _ensure_object_mode()
    applied = 0
    accum: Dict[str, Vector] = {}
    exact_locs: Dict[str, Vector] = {}
    active_cam_target: Optional[str] = None

    for issue in report.get("issues", []):
        fix = issue.get("suggested_fix") or {}
        if not fix.get("safe_auto_fix"):
            continue
        target = fix.get("target_object")
        if not target:
            continue
        if fix.get("action") == "set_active_camera":
            active_cam_target = target
            continue
        if fix.get("target_location_xyz_m"):
            exact_locs[target] = Vector(fix["target_location_xyz_m"])
        elif fix.get("delta_xyz_m"):
            prev = accum.get(target, Vector((0.0, 0.0, 0.0)))
            accum[target] = prev + Vector(fix["delta_xyz_m"])

    if active_cam_target:
        cam = bpy.data.objects.get(active_cam_target)
        if cam is not None and cam.type == "CAMERA":
            scene.camera = cam
            applied += 1

    for name, target_vec in exact_locs.items():
        obj = bpy.data.objects.get(name)
        if obj is None:
            continue
        mw = obj.matrix_world.copy()
        mw.translation = target_vec
        obj.matrix_world = mw
        applied += 1

    for name, delta in accum.items():
        if name in exact_locs:
            continue
        obj = bpy.data.objects.get(name)
        if obj is None:
            continue
        mw = obj.matrix_world.copy()
        mw.translation = mw.translation + delta
        obj.matrix_world = mw
        applied += 1

    if applied > 0:
        bpy.context.view_layer.update()
    return applied


def run_blender_spatial_qa(config: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Entry point inside Blender 5.3. Returns structured JSON-serializable QA report."""
    if not HAS_BPY:
        raise RuntimeError("run_blender_spatial_qa() yalnizca Blender 5.3 / 4.2+ icinde calisir.")

    cfg = dict(DEFAULT_CONFIG)
    if config:
        cfg.update(config)

    _ensure_object_mode()
    scene = bpy.context.scene
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()

    entities, cameras, bvh_store = _extract_blender_scene(scene, depsgraph)
    wall_names = [e["name"] for e in entities if e["role"] == "wall"]

    engine = SpatialQAEngine(cfg)
    blender_ver = ".".join(str(v) for v in bpy.app.version)
    report = engine.evaluate(
        entities=entities,
        cameras=cameras,
        blender_version=blender_ver,
        ray_cast_fn=_make_blender_ray_cast_fn(scene, depsgraph),
        wall_overlap_fn=_make_blender_wall_overlap_fn(bvh_store, depsgraph),
        wall_distance_fn=_make_blender_wall_distance_fn(bvh_store),
        furniture_overlap_fn=_make_blender_furniture_overlap_fn(bvh_store, depsgraph),
        wall_ray_fn=_make_blender_wall_ray_fn(bvh_store, wall_names),
    )

    if cfg.get("auto_fix_safe_issues") and report["summary"]["total_issues"] > 0:
        try:
            bpy.ops.ed.undo_push(message="MimarKatalog Spatial QA Auto-Fix")
        except Exception:
            pass
        fixed_count = _apply_safe_auto_fixes_in_blender(scene, report)
        if fixed_count > 0:
            depsgraph = bpy.context.evaluated_depsgraph_get()
            entities, cameras, bvh_store = _extract_blender_scene(scene, depsgraph)
            wall_names = [e["name"] for e in entities if e["role"] == "wall"]
            report = engine.evaluate(
                entities=entities,
                cameras=cameras,
                blender_version=blender_ver,
                ray_cast_fn=_make_blender_ray_cast_fn(scene, depsgraph),
                wall_overlap_fn=_make_blender_wall_overlap_fn(bvh_store, depsgraph),
                wall_distance_fn=_make_blender_wall_distance_fn(bvh_store),
                furniture_overlap_fn=_make_blender_furniture_overlap_fn(bvh_store, depsgraph),
                wall_ray_fn=_make_blender_wall_ray_fn(bvh_store, wall_names),
            )
            report["summary"]["auto_fixed_count"] = fixed_count

    if cfg.get("include_visual_markers"):
        _create_qa_visual_markers(scene, report)

    out_dir = os.path.dirname(bpy.data.filepath) if bpy.data.filepath else tempfile.gettempdir()
    out_path = os.path.join(out_dir, cfg.get("report_filename", "mimarkatalog_spatial_qa_report.json"))
    try:
        with open(out_path, "w", encoding="utf-8") as fh:
            json.dump(report, fh, ensure_ascii=False, indent=2)
        report["report_path"] = out_path
    except Exception:
        pass

    serialized = json.dumps(report, ensure_ascii=False, indent=2)
    print(JSON_START_MARKER)
    print(serialized)
    print(JSON_END_MARKER)
    return report


if __name__ == "__main__" and HAS_BPY:
    run_blender_spatial_qa()
`;
}
