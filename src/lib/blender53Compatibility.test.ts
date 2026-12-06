import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { INITIAL_TURKISH_ASSETS } from './catalogData.ts';
import {
  generateBatchSceneScript,
  generateBlenderPythonScript,
} from './catalogLogic.ts';
import {
  DEFAULT_PBR_TUNING,
  TURKISH_PBR_MATERIALS,
  generateBatchPbrLibraryScript,
  generateBlenderPbrShaderScript,
} from './pbrMaterialLibrary.ts';
import {
  DEFAULT_HDRI_RIG_CONFIG,
  TURKISH_ARCH_HDRIS,
  generateBlenderHdriLightingScript,
} from './hdriLightingLibrary.ts';
import { generateBlender53AddonScript } from './blender53AddonGenerator.ts';
import {
  DEFAULT_SPATIAL_QA_CONFIG,
  SAMPLE_BROKEN_ROOM_QA_REPORT,
  generateBlender53SpatialQaScript,
  generateBlenderAutoFixScriptFromReport,
} from './spatialQaValidator.ts';
import {
  FLOORPLAN_PRESETS,
  compileFloorplanGeometry,
  generateBlender53ShellScript,
} from './floorplanShellCompiler.ts';

test('100% EXHAUSTIVE Blender 5.3 audit: ALL 1,006 catalog assets + ALL 206 PBR shaders + ALL 24 HDRIs + Batch + Add-on parse in Python 3 AST with ZERO removed 4.x APIs', () => {
  const scripts: Array<{ id: string; code: string }> = [];

  for (const asset of INITIAL_TURKISH_ASSETS) {
    scripts.push({
      id: `asset:${asset.id}`,
      code: generateBlenderPythonScript(
        asset,
        asset.defaultFinishId,
        { x: 0, y: 0, z: 0 },
        'https://mimarkatalog.example',
      ),
    });
  }

  for (const mat of TURKISH_PBR_MATERIALS) {
    scripts.push({
      id: `pbr:${mat.id}`,
      code: generateBlenderPbrShaderScript(mat, DEFAULT_PBR_TUNING),
    });
  }

  for (const hdri of TURKISH_ARCH_HDRIS) {
    scripts.push(
      {
        id: `hdri-still:${hdri.id}`,
        code: generateBlenderHdriLightingScript(hdri, {
          ...DEFAULT_HDRI_RIG_CONFIG,
          useNishitaPhysicalSky: false,
          videoMotion: 'still',
        }),
      },
      {
        id: `hdri-dolly:${hdri.id}`,
        code: generateBlenderHdriLightingScript(hdri, {
          ...DEFAULT_HDRI_RIG_CONFIG,
          useNishitaPhysicalSky: true,
          videoMotion: 'slow_dolly',
          aspectPreset: '9:16',
        }),
      },
      {
        id: `hdri-orbit:${hdri.id}`,
        code: generateBlenderHdriLightingScript(hdri, {
          ...DEFAULT_HDRI_RIG_CONFIG,
          useNishitaPhysicalSky: false,
          videoMotion: 'villa_orbit',
        }),
      },
    );
  }

  // Batch scene mixing GLB (including quoted inch name!), CAD, and Composed Room
  const quotedAsset = INITIAL_TURKISH_ASSETS.find((a) => a.name.includes('"'))!;
  const cadAsset = INITIAL_TURKISH_ASSETS.find(
    (a) => a.archetype !== 'external_gltf' && a.archetype !== 'composed_room',
  )!;
  const roomAsset = INITIAL_TURKISH_ASSETS.find((a) => a.archetype === 'composed_room')!;

  scripts.push(
    {
      id: 'batch-scene',
      code: generateBatchSceneScript(
        [
          { asset: quotedAsset, finishId: quotedAsset.defaultFinishId, quantity: 1, addedBy: 'user' },
          { asset: cadAsset, finishId: cadAsset.defaultFinishId, quantity: 1, addedBy: 'ai' },
          { asset: roomAsset, finishId: roomAsset.defaultFinishId, quantity: 1, addedBy: 'user' },
        ],
        'https://mimarkatalog.example',
      ),
    },
    {
      id: 'batch-pbr-all-206',
      code: generateBatchPbrLibraryScript(TURKISH_PBR_MATERIALS, '2k', true),
    },
    {
      id: 'addon-blender53',
      code: generateBlender53AddonScript('https://mimarkatalog.example'),
    },
    {
      id: 'spatial-qa-validator',
      code: generateBlender53SpatialQaScript(DEFAULT_SPATIAL_QA_CONFIG),
    },
    {
      id: 'spatial-qa-autofix-patch',
      code: generateBlenderAutoFixScriptFromReport(SAMPLE_BROKEN_ROOM_QA_REPORT),
    },
    ...FLOORPLAN_PRESETS.map((preset) => ({
      id: `floorplan-shell:${preset.id}`,
      code: generateBlender53ShellScript(compileFloorplanGeometry(preset.plan)),
    })),
  );

  // Single fast Python 3 process parsing EVERY generated script and verifying Blender 5.0-5.3 API rules
  const verifier = `
import ast, json, re, sys

items = json.load(sys.stdin)
errors = []

for item in items:
    sid = item["id"]
    code = item["code"]
    try:
        ast.parse(code)
    except SyntaxError as exc:
        errors.append(f"SYNTAX {sid}: {exc}")
        continue

    for forbidden in (
        "BLENDER_EEVEE_NEXT",
        "scene.node_tree",
        "ShaderNodeMixRGB",
        "ShaderNodeTexMusgrave",
        "use_auto_smooth",
        "bpy.ops.object.transform_apply",
        'nodes.get("Principled BSDF")',
        "nodes.get('Principled BSDF')",
        "urlretrieve(",
        "bpy.context.scene[",
    ):
        if forbidden in code:
            errors.append(f"FORBIDDEN_API {sid}: contains {forbidden}")

    lines = code.splitlines()
    for i, raw in enumerate(lines):
        s = raw.strip()
        if s.startswith("#"):
            continue
        if re.search(r"\\b(world|mat)\\.use_nodes\\s*=\\s*True", s):
            prev = lines[i - 1].strip() if i > 0 else ""
            if "bpy.app.version < (5, 0, 0)" not in prev:
                errors.append(f"UNGUARDED_USE_NODES {sid} L{i+1}: {s}")
        if ".action.fcurves" in s:
            errors.append(f"REMOVED_FCURVES {sid} L{i+1}: {s}")

print(json.dumps({"audited": len(items), "errors": errors[:20], "errorCount": len(errors)}))
`;

  const result = spawnSync('python3', ['-c', verifier], {
    input: JSON.stringify(scripts),
    encoding: 'utf-8',
    maxBuffer: 64 * 1024 * 1024,
  });

  assert.equal(result.status, 0, `Python verifier crashed: ${result.stderr}`);
  const report = JSON.parse(result.stdout) as {
    audited: number;
    errors: string[];
    errorCount: number;
  };
  assert.ok(report.audited >= 1280, `Expected >= 1280 audited scripts, got ${report.audited}`);
  assert.equal(
    report.errorCount,
    0,
    `Blender 5.3 compatibility failures (${report.errorCount}):\n${report.errors.join('\n')}`,
  );
});

test('GLB & Composed Room scripts enforce 1:1 metric normalization, Edit-Mode safety, and world-space anchor bounds', () => {
  const glbAsset = INITIAL_TURKISH_ASSETS.find(
    (a) => a.archetype === 'external_gltf' && a.modelSource?.gltfUrl,
  )!;
  const glbCode = generateBlenderPythonScript(
    glbAsset,
    glbAsset.defaultFinishId,
    { x: 0, y: 0, z: 0 },
    'https://mimarkatalog.example',
  );
  assert.ok(glbCode.includes('_ensure_object_mode'));
  assert.ok(glbCode.includes('_normalize_metric_bounds'));
  assert.ok(glbCode.includes('scene.unit_settings.system = "METRIC"'));
  assert.ok(glbCode.includes('MimarKatalog-Blender/5.3'));

  const roomAsset = INITIAL_TURKISH_ASSETS.find((a) => a.archetype === 'composed_room')!;
  const roomCode = generateBlenderPythonScript(
    roomAsset,
    roomAsset.defaultFinishId,
    { x: 5, y: 0, z: 0 },
    'https://mimarkatalog.example',
  );
  assert.ok(roomCode.includes('_ensure_object_mode'));
  assert.ok(roomCode.includes('_apply_scale_to_mesh'));
  assert.ok(roomCode.includes('Matrix.Diagonal'));
  assert.ok(roomCode.includes('target_world = anchor.matrix_world.translation.copy()'));
  assert.ok(roomCode.includes('n.type == "BSDF_PRINCIPLED"'));
  assert.ok(roomCode.includes('cam_data.lens = 24.0'));
});

test('Blender 5.3 N-Panel add-on aligns with exact server catalog categories, JSON keys, and safe operators', () => {
  const addon = generateBlender53AddonScript('https://mimarkatalog.example/');
  assert.ok(addon.includes('bl_info = {'));
  assert.ok(addon.includes('DEFAULT_SERVER_URL = "https://mimarkatalog.example"'));
  assert.ok(addon.includes('entry.get("model3dUrl")'));
  assert.ok(addon.includes('entry.get("polyEstimate"'));
  assert.ok(addon.includes('bpy.context.preferences.addons.get("cycles")'));
  assert.ok(addon.includes('MULTIPLE_SCATTERING'));

  // Every catalog category in the dataset must exist in the add-on dropdown
  const uniqueCategories = new Set(INITIAL_TURKISH_ASSETS.map((a) => a.category));
  for (const cat of uniqueCategories) {
    assert.ok(
      addon.includes(`("${cat}",`),
      `Add-on category_filter missing exact server category "${cat}"`,
    );
  }
});
