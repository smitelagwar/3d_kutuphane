import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  DEFAULT_SPATIAL_QA_CONFIG,
  QA_JSON_END_MARKER,
  QA_JSON_START_MARKER,
  SAMPLE_BROKEN_ROOM_QA_REPORT,
  generateAiRepairPromptFromReport,
  generateBlender53SpatialQaScript,
  generateBlenderAutoFixScriptFromReport,
  parseSpatialQaReportJson,
  type SpatialQaReport,
} from './spatialQaValidator.ts';

function runPythonQaHarness(harnessCode: string) {
  const qaScript = generateBlender53SpatialQaScript(DEFAULT_SPATIAL_QA_CONFIG);
  const combined = `${qaScript}\n\n# --- TEST HARNESS ---\n${harnessCode}\n`;
  const res = spawnSync('python3', ['-c', combined], {
    encoding: 'utf-8',
    maxBuffer: 16 * 1024 * 1024,
  });
  assert.equal(res.status, 0, `Python QA harness failed:\nSTDOUT:\n${res.stdout}\nSTDERR:\n${res.stderr}`);
  return JSON.parse(res.stdout.trim());
}

test('Spatial QA Python engine catches ALL 6 real defect classes and single-turn suggested_fix resolves them to 0 errors', () => {
  const result = runPythonQaHarness(`
def make_entity(name, role, cx, cy, sx, sy, min_z, max_z, yaw=0.0, placement="floor", extra=None):
    obb = obb_from_center_size_yaw(cx, cy, sx * 0.5, sy * 0.5, yaw)
    xs = [c[0] for c in obb["corners"]]
    ys = [c[1] for c in obb["corners"]]
    d = {
        "name": name,
        "role": role,
        "placement": placement,
        "min_x": min(xs), "max_x": max(xs),
        "min_y": min(ys), "max_y": max(ys),
        "min_z": min_z, "max_z": max_z,
        "dims_m": (max(xs) - min(xs), max(ys) - min(ys), max_z - min_z),
        "location_xyz": (cx, cy, min_z),
        "obb": obb,
        "_has_bvh": False,
        "_cx": cx, "_cy": cy, "_sx": sx, "_sy": sy, "_yaw": yaw,
    }
    if extra:
        d.update(extra)
    return d

def move_entity(e, dx, dy, dz):
    e["_cx"] += dx
    e["_cy"] += dy
    e["min_z"] += dz
    e["max_z"] += dz
    e["obb"] = obb_from_center_size_yaw(e["_cx"], e["_cy"], e["_sx"] * 0.5, e["_sy"] * 0.5, e["_yaw"])
    xs = [c[0] for c in e["obb"]["corners"]]
    ys = [c[1] for c in e["obb"]["corners"]]
    e["min_x"], e["max_x"] = min(xs), max(xs)
    e["min_y"], e["max_y"] = min(ys), max(ys)
    e["location_xyz"] = (e["_cx"], e["_cy"], e["min_z"])

# 6.0m x 5.0m Turkish living room (interior x in [0, 6], y in [0, 5])
entities = [
    make_entity("Zemin_Salon", "floor", 3.0, 2.5, 6.4, 5.4, -0.15, 0.0, placement="structural"),
    make_entity("Duvar_Kuzey", "wall", 3.0, 5.10, 6.4, 0.20, 0.0, 2.80, placement="structural"),
    make_entity("Duvar_Guney", "wall", 3.0, -0.10, 6.4, 0.20, 0.0, 2.80, placement="structural"),
    make_entity("Duvar_Bati", "wall", -0.10, 2.5, 0.20, 5.4, 0.0, 2.80, placement="structural"),
    make_entity("Duvar_Dogu", "wall", 6.10, 2.5, 0.20, 5.4, 0.0, 2.80, placement="structural"),

    # 90 cm entrance door on South wall, hinged at (0.20, 0.0) opening into +Y room
    make_entity("Kapi_Giris", "door", 0.65, 0.0, 0.90, 0.06, 0.0, 2.10, placement="structural", extra={"hinge_xy": (0.20, 0.0), "swing_dir_xy": (0.0, 1.0)}),

    # DEFECT 1: Sofa penetrating North wall (y=5.0) by 12.0 cm (back edge at y=5.12)
    make_entity("Koltuk_L_Kose", "furniture", 2.80, 4.62, 2.20, 1.00, 0.0, 0.85),

    # DEFECT 2: Armchair floating 8.0 cm above Z=0.0 floor (cleanly >= 90 cm away from other furniture)
    make_entity("Berjer_Bukle", "furniture", 2.90, 2.75, 0.80, 0.80, 0.08, 0.88),

    # DEFECT 3: Pouf sunk 5.0 cm below floor (cleanly >= 90 cm away from sofa & other items)
    make_entity("Puf_Kucuk", "furniture", 4.60, 3.40, 0.50, 0.50, -0.05, 0.40),

    # DEFECT 4: Console blocking door 90cm swing arc (center at x=0.70, y=0.60, back near west wall not pinched)
    make_entity("Konsol_Antre", "furniture", 0.70, 0.60, 0.60, 0.35, 0.0, 0.82),

    # DEFECT 5: Dining table leaving only 48 cm passage to East wall (x=6.0 -> table max_x = 5.52)
    make_entity("Yemek_Masasi", "furniture", 4.92, 1.50, 1.20, 0.90, 0.0, 0.76),

    # Tall bookcase at (1.50, 2.60) blocking camera below
    make_entity("Kitaplik_Yuksek", "furniture", 1.50, 2.60, 0.80, 0.40, 0.0, 2.10),
]

cameras = [
    # DEFECT 6a: Camera obstructed 25 cm in front by Kitaplik_Yuksek (y=2.15 looking +Y toward bookcase at y=2.40)
    {
        "name": "Cam_Salon",
        "is_active": True,
        "location_xyz": (1.50, 2.15, 1.50),
        "forward_xyz": (0.0, 1.0, 0.0),
        "right_xyz": (1.0, 0.0, 0.0),
        "up_xyz": (0.0, 0.0, 1.0),
        "fov_h_rad": math.radians(65.0),
        "fov_v_rad": math.radians(40.0),
        "pitch_deg": 90.0,
        "yaw_deg": 0.0,
    },
    # DEFECT 6b: Camera inside West wall (-0.10, 2.50, 1.50)
    {
        "name": "Cam_Duvar_Ici",
        "is_active": False,
        "location_xyz": (-0.10, 2.50, 1.50),
        "forward_xyz": (1.0, 0.0, 0.0),
        "right_xyz": (0.0, -1.0, 0.0),
        "up_xyz": (0.0, 0.0, 1.0),
        "fov_h_rad": math.radians(65.0),
        "fov_v_rad": math.radians(40.0),
        "pitch_deg": 90.0,
        "yaw_deg": -90.0,
    },
]

engine = SpatialQAEngine(DEFAULT_CONFIG)
pass1 = engine.evaluate(entities, cameras)

# Simulate AI applying EVERY suggested_fix in a single turn!
entity_map = {e["name"]: e for e in entities}
cam_map = {c["name"]: c for c in cameras}

for issue in pass1["issues"]:
    fix = issue["suggested_fix"]
    t = fix["target_object"]
    if t in cam_map and fix.get("target_location_xyz_m"):
        cam_map[t]["location_xyz"] = tuple(fix["target_location_xyz_m"])
    elif t in entity_map and fix.get("delta_xyz_m"):
        dx, dy, dz = fix["delta_xyz_m"]
        move_entity(entity_map[t], dx, dy, dz)

pass2 = engine.evaluate(entities, cameras)
print(json.dumps({"pass1": pass1, "pass2": pass2}))
`);

  const pass1 = result.pass1 as SpatialQaReport;
  const pass2 = result.pass2 as SpatialQaReport;

  assert.equal(pass1.passed, false);
  const codes = new Set(pass1.issues.map((i) => i.code));
  assert.ok(codes.has('WALL_PENETRATION'), 'Must detect WALL_PENETRATION');
  assert.ok(codes.has('FLOATING_OBJECT'), 'Must detect FLOATING_OBJECT');
  assert.ok(codes.has('SUNK_BELOW_FLOOR'), 'Must detect SUNK_BELOW_FLOOR');
  assert.ok(codes.has('DOOR_SWING_BLOCKED'), 'Must detect DOOR_SWING_BLOCKED');
  assert.ok(codes.has('NARROW_PASSAGE'), 'Must detect NARROW_PASSAGE');
  assert.ok(codes.has('CAMERA_OBSTRUCTED'), 'Must detect CAMERA_OBSTRUCTED');
  assert.ok(codes.has('CAMERA_INSIDE_SOLID'), 'Must detect CAMERA_INSIDE_SOLID');

  // Verify numerical accuracy of measurements
  const wallIssue = pass1.issues.find((i) => i.code === 'WALL_PENETRATION')!;
  assert.ok(Math.abs(wallIssue.measured_cm - 12.0) <= 0.5, `Expected ~12.0 cm wall penetration, got ${wallIssue.measured_cm}`);

  const floatIssue = pass1.issues.find((i) => i.code === 'FLOATING_OBJECT')!;
  assert.equal(floatIssue.measured_cm, 8.0);

  const sunkIssue = pass1.issues.find((i) => i.code === 'SUNK_BELOW_FLOOR')!;
  assert.equal(sunkIssue.measured_cm, 5.0);

  const passageIssue = pass1.issues.find(
    (i) => i.code === 'NARROW_PASSAGE' && i.object_name === 'Yemek_Masasi',
  )!;
  assert.ok(passageIssue, 'Expected NARROW_PASSAGE on Yemek_Masasi');
  assert.ok(Math.abs(passageIssue.measured_cm - 48.0) <= 0.5, `Expected ~48.0 cm narrow passage, got ${passageIssue.measured_cm}`);

  // Single-turn repair verification!
  assert.equal(
    pass2.passed,
    true,
    `Single-turn AI fix should resolve all issues, remaining: ${JSON.stringify(pass2.issues)}`,
  );
  assert.equal(pass2.summary.critical, 0);
  assert.equal(pass2.summary.warning, 0);
});

test('Spatial QA detects furniture-to-furniture collision and 30-deg rotated wall penetration accurately', () => {
  const result = runPythonQaHarness(`
def make_entity(name, role, cx, cy, sx, sy, min_z, max_z, yaw=0.0, placement="floor"):
    obb = obb_from_center_size_yaw(cx, cy, sx * 0.5, sy * 0.5, yaw)
    xs = [c[0] for c in obb["corners"]]
    ys = [c[1] for c in obb["corners"]]
    return {
        "name": name, "role": role, "placement": placement,
        "min_x": min(xs), "max_x": max(xs), "min_y": min(ys), "max_y": max(ys),
        "min_z": min_z, "max_z": max_z,
        "dims_m": (max(xs) - min(xs), max(ys) - min(ys), max_z - min_z),
        "location_xyz": (cx, cy, min_z), "obb": obb, "_has_bvh": False,
    }

yaw30 = math.radians(30.0)
# Rotated wall at 30 deg, thickness 0.20m
# Normal to wall is (-sin 30, cos 30) = (-0.5, 0.866)
# Place sofa penetrating 10 cm along wall normal
nx, ny = -math.sin(yaw30), math.cos(yaw30)
entities = [
    make_entity("Zemin", "floor", 0.0, 0.0, 12.0, 12.0, -0.15, 0.0, placement="structural"),
    make_entity("Duvar_Egik_30", "wall", 0.0, 3.0, 5.0, 0.20, 0.0, 2.8, yaw=yaw30, placement="structural"),
    # Distance between centers along normal for flush contact = 0.10 + 0.45 = 0.55m; place at 0.45m -> 10.0 cm penetration!
    make_entity("Koltuk_Egik", "furniture", 0.0 - nx * 0.45, 3.0 - ny * 0.45, 1.80, 0.90, 0.0, 0.85, yaw=yaw30),
    # Two floor cabinets overlapping by 14 cm in X
    make_entity("Dolap_A", "furniture", 3.00, 0.00, 1.00, 0.60, 0.0, 2.00),
    make_entity("Dolap_B", "furniture", 3.86, 0.00, 1.00, 0.60, 0.0, 2.00),
]

engine = SpatialQAEngine(DEFAULT_CONFIG)
print(json.dumps(engine.evaluate(entities, [])))
`) as SpatialQaReport;

  const wallIssue = result.issues.find((i) => i.code === 'WALL_PENETRATION' && i.object_name === 'Koltuk_Egik');
  assert.ok(wallIssue, 'Must detect 30-degree rotated wall penetration');
  assert.ok(Math.abs(wallIssue.measured_cm - 10.0) <= 0.5, `Expected ~10.0 cm rotated wall pen, got ${wallIssue.measured_cm}`);

  const collIssue = result.issues.find((i) => i.code === 'FURNITURE_COLLISION');
  assert.ok(collIssue, 'Must detect FURNITURE_COLLISION');
  assert.ok(Math.abs(collIssue.measured_cm - 14.0) <= 0.5, `Expected ~14.0 cm collision, got ${collIssue.measured_cm}`);
});

test('Spatial QA Python engine produces ZERO false positives on realistic clean multi-story architectural scene', () => {
  const report = runPythonQaHarness(`
def make_entity(name, role, cx, cy, sx, sy, min_z, max_z, yaw=0.0, placement="floor", extra=None):
    obb = obb_from_center_size_yaw(cx, cy, sx * 0.5, sy * 0.5, yaw)
    xs = [c[0] for c in obb["corners"]]
    ys = [c[1] for c in obb["corners"]]
    d = {
        "name": name,
        "role": role,
        "placement": placement,
        "min_x": min(xs), "max_x": max(xs),
        "min_y": min(ys), "max_y": max(ys),
        "min_z": min_z, "max_z": max_z,
        "dims_m": (max(xs) - min(xs), max(ys) - min(ys), max_z - min_z),
        "location_xyz": (cx, cy, min_z),
        "obb": obb,
        "_has_bvh": False,
    }
    if extra:
        d.update(extra)
    return d

entities = [
    # Ground floor Z=0.0 and Upper villa floor Z=3.0
    make_entity("Zemin_Kat0", "floor", 3.5, 3.0, 7.2, 6.2, -0.15, 0.0, placement="structural"),
    make_entity("Zemin_Kat1", "floor", 3.5, 3.0, 7.2, 6.2, 2.85, 3.0, placement="structural"),

    # Merged hollow shell wall (should NOT falsely trap interior camera or furniture!)
    make_entity("Room_Walls_Shell", "wall", 3.5, 3.0, 7.2, 6.2, 0.0, 2.80, placement="structural"),

    # Explicit North wall at y=6.0..6.2
    make_entity("Duvar_Kuzey", "wall", 3.5, 6.10, 7.2, 0.20, 0.0, 2.80, placement="structural"),

    # Sofa flush against North wall (max_y == 6.00 -> 0.0 cm penetration!)
    make_entity("Koltuk_Salon", "furniture", 3.5, 5.50, 2.40, 1.00, 0.0, 0.85),

    # Coffee table 42 cm in front of sofa (ergonomic distance -> NO narrow passage!)
    make_entity("Orta_Sehpa_Traverten", "furniture", 3.5, 4.28, 1.20, 0.60, 0.0, 0.42),

    # Vase & table lamp sitting on top of coffee table at Z=0.42 (supported -> NO floating!)
    make_entity("Vazo_Dekor", "decor", 3.4, 4.28, 0.18, 0.18, 0.42, 0.72, placement="tabletop"),

    # Thin rug (1.8 cm) under entrance door (below 2.5 cm undercut -> NO door block!)
    make_entity("Paspas_Hali", "rug", 0.65, 0.45, 0.90, 0.60, 0.0, 0.018, placement="floor"),
    make_entity("Kapi_Giris", "door", 0.65, 0.0, 0.90, 0.06, 0.0, 2.10, placement="structural", extra={"hinge_xy": (0.20, 0.0), "swing_dir_xy": (0.0, 1.0)}),

    # Sliding terrace door with sofa nearby -> sliding doors do NOT need 90 deg swing arc!
    make_entity("Surme_Teras_Kapi", "door", 6.95, 2.5, 0.08, 2.40, 0.0, 2.30, placement="structural"),

    # Dining table + tucked chair (ergonomic pair -> NO narrow passage!)
    make_entity("Yemek_Masasi", "furniture", 1.80, 2.20, 1.40, 0.90, 0.0, 0.76),
    make_entity("Yemek_Sandalyesi_1", "furniture", 1.80, 1.50, 0.48, 0.48, 0.0, 0.85),

    # Wall-mounted TV at Z=1.10 touching North wall -> NO floating, NO wall penetration!
    make_entity("TV_Salon_Duvar", "furniture", 3.5, 5.98, 1.45, 0.05, 1.10, 1.95, placement="wall-mounted"),

    # Rotated 45-deg armchair in clear open space (tests true OBB math)
    make_entity("Berjer_45Deg", "furniture", 5.20, 3.60, 0.78, 0.78, 0.0, 0.82, yaw=math.radians(45.0)),

    # 2nd floor bed + nightstand resting cleanly on Z=3.00 floor!
    make_entity("Yatak_Ebeveyn", "furniture", 3.5, 4.20, 1.80, 2.10, 3.00, 3.60),
    make_entity("Komodin_Sol", "furniture", 2.30, 4.90, 0.50, 0.45, 3.00, 3.55),
]

cameras = [
    {
        "name": "MimarKatalog_ArchCam",
        "is_active": True,
        "location_xyz": (3.5, 0.80, 1.52),
        "forward_xyz": (0.0, 1.0, 0.0),
        "right_xyz": (1.0, 0.0, 0.0),
        "up_xyz": (0.0, 0.0, 1.0),
        "fov_h_rad": math.radians(65.0),
        "fov_v_rad": math.radians(40.0),
        "pitch_deg": 90.0,
        "yaw_deg": 0.0,
    },
]

engine = SpatialQAEngine(DEFAULT_CONFIG)
print(json.dumps(engine.evaluate(entities, cameras)))
`) as SpatialQaReport;

  assert.equal(
    report.passed,
    true,
    `Clean scene must produce 0 false positives, got: ${JSON.stringify(report.issues)}`,
  );
  assert.equal(report.summary.total_issues, 0);
  assert.deepEqual(report.scene_stats.floor_levels_m, [0, 3]);
});

test('TypeScript JSON parser extracts reports from noisy Blender console logs and generates valid Blender 5.3 patch scripts', () => {
  const noisyConsole = `Blender 5.3.0 (hash abc123)\nRead blend: /projects/villa.blend\n${QA_JSON_START_MARKER}\n${JSON.stringify(
    SAMPLE_BROKEN_ROOM_QA_REPORT,
    null,
    2,
  )}\n${QA_JSON_END_MARKER}\nSaved session recovery.`;

  const { report, error } = parseSpatialQaReportJson(noisyConsole);
  assert.equal(error, null);
  assert.ok(report);
  assert.equal(report.passed, false);
  assert.equal(report.summary.critical, 4);
  assert.equal(report.summary.warning, 1);

  const bad = parseSpatialQaReportJson('not json at all');
  assert.equal(bad.report, null);
  assert.ok(bad.error && bad.error.length > 5);

  const prompt = generateAiRepairPromptFromReport(report);
  assert.ok(prompt.includes('Koltuk_L_Kose_Salon'));
  assert.ok(prompt.includes('MimarKatalog_ArchCam'));
  assert.ok(prompt.includes('Blender 5.3'));

  const patchScript = generateBlenderAutoFixScriptFromReport(report);
  assert.ok(patchScript.includes('_translate_world("Koltuk_L_Kose_Salon"'));
  assert.ok(patchScript.includes('_set_world_location("MimarKatalog_ArchCam"'));
  assert.ok(patchScript.includes('matrix_world.copy()'), 'Patch must preserve matrix_parent_inverse via matrix_world');
  assert.ok(patchScript.includes('bpy.ops.ed.undo_push'), 'Patch must push an undo step for safe Ctrl+Z');

  // Parse the generated patch script in Python 3 AST
  const pyCheck = spawnSync('python3', ['-c', 'import ast, sys; ast.parse(sys.stdin.read())'], {
    input: patchScript,
    encoding: 'utf-8',
  });
  assert.equal(pyCheck.status, 0, `Patch script failed Python 3 AST parse: ${pyCheck.stderr}`);
});

test('Multi-story Floor 2 (Z=3.0m) catches ALL upper-story defects and does NOT misclassify Floor 2 furniture as ceiling lighting', () => {
  const result = runPythonQaHarness(`
def make_entity(name, role, cx, cy, sx, sy, min_z, max_z, yaw=0.0, placement="floor", extra=None):
    obb = obb_from_center_size_yaw(cx, cy, sx * 0.5, sy * 0.5, yaw)
    xs = [c[0] for c in obb["corners"]]
    ys = [c[1] for c in obb["corners"]]
    d = {
        "name": name, "role": role, "placement": placement,
        "min_x": min(xs), "max_x": max(xs), "min_y": min(ys), "max_y": max(ys),
        "min_z": min_z, "max_z": max_z,
        "dims_m": (max(xs) - min(xs), max(ys) - min(ys), max_z - min_z),
        "location_xyz": (cx, cy, min_z), "obb": obb, "_has_bvh": False,
        "scale_xyz": (1.0, 1.0, 1.0),
    }
    if extra:
        d.update(extra)
    return d

# First verify classify_entity_role on Floor 2 objects at Z=3.0m!
r_sofa, p_sofa = classify_entity_role("Koltuk_UstKat", [], (2.1, 0.95, 0.85), 3.0, 3.85, story_floor_z=3.0)
r_lamp, p_lamp = classify_entity_role("Sarkit_UstKat", [], (0.5, 0.5, 0.35), 5.20, 5.55, story_floor_z=3.0)
r_stair, p_stair = classify_entity_role("Merdiven_Dubleks", [], (1.2, 3.2, 3.0), 0.0, 3.0, story_floor_z=0.0)
r_pool, p_pool = classify_entity_role("Bahce_Havuz", [], (8.0, 4.0, 1.4), -1.4, 0.0, story_floor_z=0.0)

# Build a 2-story duplex (Kat 0 at Z=0..2.8, Kat 1 at Z=3.0..5.8) with Floor 2 errors!
entities = [
    make_entity("Zemin_Kat0", "floor", 3.5, 3.0, 7.2, 6.2, -0.15, 0.0, placement="structural"),
    make_entity("Zemin_Kat1", "floor", 3.5, 3.0, 7.2, 6.2, 2.85, 3.0, placement="structural"),
    make_entity("Tavan_Kat1", "ceiling", 3.5, 3.0, 7.2, 6.2, 5.70, 5.85, placement="structural"),
    make_entity("Duvar_Kat1_Kuzey", "wall", 3.5, 6.10, 7.2, 0.20, 3.0, 5.70, placement="structural"),
    make_entity("Duvar_Kat1_Dogu", "wall", 7.10, 3.0, 0.20, 6.2, 3.0, 5.70, placement="structural"),

    # Floor 2 ERROR 1: Floating sofa 10 cm above Z=3.0
    make_entity("Koltuk_Kat1_Havada", "furniture", 2.0, 2.0, 1.80, 0.90, 3.10, 3.95),

    # Floor 2 ERROR 2: Bed penetrating Kat1 North wall (y=6.0) by 15 cm
    make_entity("Yatak_Kat1_Duvar", "furniture", 2.0, 5.15, 1.60, 2.00, 3.0, 3.65),

    # Floor 2 ERROR 3: Desk leaving 45 cm narrow passage to Kat1 East wall (x=7.0 -> max_x=6.55)
    make_entity("Calisma_Masasi_Kat1", "furniture", 5.95, 1.80, 1.20, 0.70, 3.0, 3.75),

    # Floor 2 ERROR 4: Two colliding wardrobes on Floor 2 (overlapping 12 cm)
    make_entity("Gardrop_Kat1_A", "furniture", 4.50, 3.80, 1.00, 0.60, 3.0, 5.20),
    make_entity("Gardrop_Kat1_B", "furniture", 5.38, 3.80, 1.00, 0.60, 3.0, 5.20),

    # Floor 2 ERROR 5: Wall-mounted TV detached 25 cm in front of North wall (max_y=5.75 vs wall y=6.0)
    make_entity("TV_Kat1_Kopuk", "furniture", 5.20, 5.72, 1.40, 0.06, 4.10, 4.95, placement="wall-mounted"),

    # Floor 2 ERROR 6: Tall cabinet piercing Floor 2 ceiling (max_z=5.95 > 5.70)
    make_entity("Dolap_Kat1_Tavan", "furniture", 0.90, 3.80, 0.80, 0.55, 3.0, 5.95),

    # Floor 2 ERROR 7: Walkway chandelier hanging at rel_min_z=1.70m (Z=4.70) NOT over any table
    make_entity("Avize_Kat1_Alcak", "lighting", 3.50, 1.50, 0.60, 0.60, 4.70, 5.70, placement="ceiling"),
]

cameras = [
    {
        "name": "Cam_Kat1", "is_active": True,
        "location_xyz": (3.5, 0.80, 4.50),
        "forward_xyz": (0.0, 1.0, 0.0), "right_xyz": (1.0, 0.0, 0.0), "up_xyz": (0.0, 0.0, 1.0),
        "fov_h_rad": math.radians(65.0), "fov_v_rad": math.radians(40.0),
    }
]

engine = SpatialQAEngine(DEFAULT_CONFIG)
report = engine.evaluate(entities, cameras)
print(json.dumps({
    "roles": {"sofa": [r_sofa, p_sofa], "lamp": [r_lamp, p_lamp], "stair": [r_stair, p_stair], "pool": [r_pool, p_pool]},
    "report": report,
}))
`);

  assert.deepEqual(result.roles.sofa, ['furniture', 'floor'], 'Floor 2 sofa at Z=3.0m MUST be furniture/floor, not ceiling lighting');
  assert.deepEqual(result.roles.lamp, ['lighting', 'ceiling'], 'Floor 2 ceiling light at rel_z=2.2m MUST be lighting/ceiling');
  assert.deepEqual(result.roles.stair, ['stair', 'structural']);
  assert.deepEqual(result.roles.pool, ['exterior', 'exterior']);

  const report = result.report as SpatialQaReport;
  const codes = new Set(report.issues.map((i) => i.code));
  assert.ok(codes.has('FLOATING_OBJECT'), 'Must catch Floor 2 floating sofa');
  assert.ok(codes.has('WALL_PENETRATION'), 'Must catch Floor 2 wall penetration');
  assert.ok(codes.has('NARROW_PASSAGE'), 'Must catch Floor 2 narrow passage');
  assert.ok(codes.has('FURNITURE_COLLISION'), 'Must catch Floor 2 furniture collision');
  assert.ok(codes.has('WALL_MOUNT_DETACHED'), 'Must catch Floor 2 detached wall-mounted TV');
  assert.ok(codes.has('CEILING_PENETRATION'), 'Must catch Floor 2 ceiling penetration');
  assert.ok(codes.has('LOW_HEADROOM'), 'Must catch Floor 2 low walkway chandelier');

  const tvIssue = report.issues.find((i) => i.code === 'WALL_MOUNT_DETACHED')!;
  assert.ok(Math.abs(tvIssue.measured_cm - 25.0) <= 1.0, `Expected ~25cm detached TV, got ${tvIssue.measured_cm}`);
  assert.ok(tvIssue.suggested_fix.delta_xyz_m && tvIssue.suggested_fix.delta_xyz_m[1] > 0.20, 'TV snap delta must pull TV toward North wall (+Y)');
});

test('Adversarial false-positive audit: cross-room walls, nightstands, tucked chairs, built-in sinks, over-table pendants, stairs, curtains, exterior -> 0 errors', () => {
  const report = runPythonQaHarness(`
def make_entity(name, role, cx, cy, sx, sy, min_z, max_z, yaw=0.0, placement="floor", extra=None):
    obb = obb_from_center_size_yaw(cx, cy, sx * 0.5, sy * 0.5, yaw)
    xs = [c[0] for c in obb["corners"]]
    ys = [c[1] for c in obb["corners"]]
    d = {
        "name": name, "role": role, "placement": placement,
        "min_x": min(xs), "max_x": max(xs), "min_y": min(ys), "max_y": max(ys),
        "min_z": min_z, "max_z": max_z,
        "dims_m": (max(xs) - min(xs), max(ys) - min(ys), max_z - min_z),
        "location_xyz": (cx, cy, min_z), "obb": obb, "_has_bvh": False,
        "scale_xyz": (1.0, 1.0, 1.0),
    }
    if extra:
        d.update(extra)
    return d

# Two adjacent rooms: Room A (x in [0, 4]) and Room B (x in [4.15, 8.5]), separated by Duvar_Ara at x=4.00..4.15
entities = [
    make_entity("Zemin_Daire", "floor", 4.25, 3.0, 8.8, 6.2, -0.15, 0.0, placement="structural"),
    make_entity("Tavan_Daire", "ceiling", 4.25, 3.0, 8.8, 6.2, 2.75, 2.90, placement="structural"),
    make_entity("Duvar_Bati", "wall", -0.10, 3.0, 0.20, 6.2, 0.0, 2.75, placement="structural"),
    make_entity("Duvar_Ara_Bolme", "wall", 4.075, 3.0, 0.15, 6.2, 0.0, 2.75, placement="structural"),
    make_entity("Duvar_Dogu", "wall", 8.60, 3.0, 0.20, 6.2, 0.0, 2.75, placement="structural"),

    # 1. Cross-room furniture flush against BOTH sides of Duvar_Ara_Bolme (only 25 cm apart across wall -> MUST NOT flag!)
    make_entity("Yatak_OdaA", "furniture", 3.00, 4.10, 1.90, 1.80, 0.0, 0.65),
    make_entity("Koltuk_OdaB", "furniture", 5.10, 3.80, 1.80, 0.90, 0.0, 0.85),

    # 2. Nightstand placed BETWEEN Yatak_Ebeveyn (min_x=0.60) and Duvar_Bati (x=0.0), well clear (>1.0m) of Yatak_OdaA!
    make_entity("Yatak_Ebeveyn", "furniture", 1.50, 1.20, 1.80, 2.00, 0.0, 0.65),
    make_entity("Komodin_Sol", "furniture", 0.29, 1.90, 0.50, 0.45, 0.0, 0.55),

    # 3. Dining table + tucked chair overlapping 20 cm under table + pendant at Z=1.65m directly over dining table!
    make_entity("Yemek_Masasi", "furniture", 6.50, 1.90, 1.60, 0.90, 0.0, 0.76),
    make_entity("Yemek_Sandalyesi_1", "furniture", 6.50, 1.40, 0.48, 0.48, 0.0, 0.86),
    make_entity("Sarkit_Yemek_Masasi", "lighting", 6.50, 1.90, 0.50, 0.50, 1.65, 2.75, placement="ceiling"),

    # 4. Built-in kitchen sink & hob recessed inside kitchen counter flush against Duvar_Dogu (x=8.50, >1.0m from Koltuk_OdaB!)
    make_entity("Mutfak_Tezgah", "furniture", 7.30, 5.65, 2.40, 0.65, 0.0, 0.90),
    make_entity("Evye_Ankastre", "furniture", 6.90, 5.65, 0.75, 0.50, 0.72, 0.92),
    make_entity("Ocak_Induksiyon", "furniture", 7.90, 5.65, 0.60, 0.52, 0.88, 0.94),

    # 5. Curtain hanging from ceiling rail (MUST NOT flag WALL_MOUNT_DETACHED or FLOATING!)
    make_entity("Perde_Tul_Salon", "decor", 8.40, 3.00, 0.10, 2.40, 0.02, 2.72, placement="wall-mounted"),

    # 6. Staircase & Exterior villa elements outside floor slab (MUST NOT flag OUT_OF_BOUNDS!)
    make_entity("Merdiven_Villa", "stair", 1.80, 5.20, 1.20, 2.40, 0.0, 2.75, placement="structural"),
    make_entity("Havuz_Bahce", "exterior", -5.0, 3.0, 6.0, 3.5, -1.4, 0.0, placement="exterior"),
    make_entity("Araba_Garaj", "exterior", 14.0, 3.0, 4.6, 1.9, 0.0, 1.5, placement="exterior"),
]

cameras = [
    {
        "name": "Cam_OdaB", "is_active": True,
        "location_xyz": (6.50, 0.60, 1.50),
        "forward_xyz": (0.0, 1.0, 0.0), "right_xyz": (1.0, 0.0, 0.0), "up_xyz": (0.0, 0.0, 1.0),
        "fov_h_rad": math.radians(65.0), "fov_v_rad": math.radians(40.0),
    }
]

engine = SpatialQAEngine(DEFAULT_CONFIG)
print(json.dumps(engine.evaluate(entities, cameras)))
`) as SpatialQaReport;

  assert.equal(
    report.passed,
    true,
    `Adversarial realistic scene MUST have 0 false positives, got: ${JSON.stringify(report.issues)}`,
  );
  assert.equal(report.summary.total_issues, 0);
});

test('Detects OUT_OF_BOUNDS, SCALE_ANOMALY (negative & 100x), NO_ACTIVE_CAMERA, wall-safe camera escape, and lateral fix verification', () => {
  const report = runPythonQaHarness(`
def make_entity(name, role, cx, cy, sx, sy, min_z, max_z, yaw=0.0, placement="floor", extra=None):
    obb = obb_from_center_size_yaw(cx, cy, sx * 0.5, sy * 0.5, yaw)
    xs = [c[0] for c in obb["corners"]]
    ys = [c[1] for c in obb["corners"]]
    d = {
        "name": name, "role": role, "placement": placement,
        "min_x": min(xs), "max_x": max(xs), "min_y": min(ys), "max_y": max(ys),
        "min_z": min_z, "max_z": max_z,
        "dims_m": (max(xs) - min(xs), max(ys) - min(ys), max_z - min_z),
        "location_xyz": (cx, cy, min_z), "obb": obb, "_has_bvh": False,
        "scale_xyz": (1.0, 1.0, 1.0),
    }
    if extra:
        d.update(extra)
    return d

entities = [
    make_entity("Zemin_Salon", "floor", 3.0, 2.5, 6.2, 5.2, -0.15, 0.0, placement="structural"),
    make_entity("Duvar_Guney", "wall", 3.0, -0.10, 6.4, 0.20, 0.0, 2.8, placement="structural"),
    make_entity("Duvar_Bati", "wall", -0.10, 2.5, 0.20, 5.4, 0.0, 2.8, placement="structural"),
    make_entity("Duvar_Dogu", "wall", 6.10, 2.5, 0.20, 5.4, 0.0, 2.8, placement="structural"),
    make_entity("Duvar_Kuzey", "wall", 3.0, 5.10, 6.4, 0.20, 0.0, 2.8, placement="structural"),

    # 1. OUT_OF_BOUNDS interior sofa floating outside the building at x=-3.0
    make_entity("Koltuk_Disarda", "furniture", -3.0, 2.5, 2.0, 0.9, 0.0, 0.85),

    # 2. Negative scale (inverted normals in Cycles!)
    make_entity("Berjer_Ters_Normal", "furniture", 4.5, 3.5, 0.8, 0.8, 0.0, 0.85, extra={"scale_xyz": (-1.0, 1.0, 1.0)}),

    # 3. 100x cm->m mistake (18m giant sofa)
    make_entity("Sandalye_Dev_100x", "furniture", 2.5, 3.0, 18.0, 1.0, 0.0, 1.0),

    # 4. Tall obstacle 22 cm in front of a camera that has South wall 25 cm behind it!
    make_entity("Dolap_Kamera_Onu", "furniture", 3.0, 0.65, 0.80, 0.36, 0.0, 2.20),
]

cameras = [
    {
        "name": "Cam_Arka_Duvar_Yakin",
        "is_active": False,  # Also tests NO_ACTIVE_CAMERA!
        "location_xyz": (3.0, 0.25, 1.50),
        "forward_xyz": (0.0, 1.0, 0.0),
        "right_xyz": (1.0, 0.0, 0.0),
        "up_xyz": (0.0, 0.0, 1.0),
        "fov_h_rad": math.radians(65.0),
        "fov_v_rad": math.radians(40.0),
    }
]

engine = SpatialQAEngine(DEFAULT_CONFIG)
print(json.dumps(engine.evaluate(entities, cameras)))
`) as SpatialQaReport;

  const codes = new Set(report.issues.map((i) => i.code));
  assert.ok(codes.has('OUT_OF_BOUNDS'), 'Must detect OUT_OF_BOUNDS interior furniture');
  assert.ok(codes.has('SCALE_ANOMALY'), 'Must detect SCALE_ANOMALY');
  assert.ok(codes.has('NO_ACTIVE_CAMERA'), 'Must detect NO_ACTIVE_CAMERA when scene.camera is unset');
  assert.ok(codes.has('CAMERA_OBSTRUCTED'), 'Must detect CAMERA_OBSTRUCTED');

  const scaleIssues = report.issues.filter((i) => i.code === 'SCALE_ANOMALY');
  assert.equal(scaleIssues.length, 2, 'Must catch both negative scale and 100x giant scale anomaly');

  const noActiveCam = report.issues.find((i) => i.code === 'NO_ACTIVE_CAMERA')!;
  assert.equal(noActiveCam.suggested_fix.action, 'set_active_camera');
  assert.equal(noActiveCam.suggested_fix.target_object, 'Cam_Arka_Duvar_Yakin');

  // CRITICAL: Camera escape MUST NOT jump backwards through Duvar_Guney (y < 0.0)!
  const camObstr = report.issues.find((i) => i.code === 'CAMERA_OBSTRUCTED')!;
  const targetLoc = camObstr.suggested_fix.target_location_xyz_m;
  assert.ok(targetLoc, 'Must propose an escape coordinate');
  assert.ok(
    targetLoc[1] >= 0.05 && targetLoc[1] <= 4.95 && targetLoc[0] >= 0.05 && targetLoc[0] <= 5.95,
    `Camera escape MUST stay inside room walls and NOT cross Duvar_Guney! Got ${JSON.stringify(targetLoc)}`,
  );

  // Verify scene_context & object_bounds_m are populated for AI reasoning
  assert.ok(report.scene_context?.building_bounds_m, 'Must expose building_bounds_m for AI context');
  assert.ok(
    report.issues.some((i) => i.object_bounds_m?.dims_cm?.length === 3),
    'Issues should include object_bounds_m with dims_cm',
  );
});

