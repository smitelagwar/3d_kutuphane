import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { APARTMENT_PRESETS } from './apartmentPresets.ts';
import {
  compileApartmentBuilding,
  generateApartmentAiSystemPrompt,
  parseApartmentJson,
  subtractHolesFromRect,
} from './apartmentCompiler.ts';
import { generateBlender53ApartmentScript } from './apartmentBlenderScript.ts';
import {
  APARTMENT_BUILD_JSON_END,
  APARTMENT_BUILD_JSON_START,
  type ApartmentBuildingInput,
  type ApartmentParcelOrder,
  type ApartmentUnitType,
  type ApartmentUnitsPerFloor,
} from './apartmentTypes.ts';

test('all 5 Turkish single-apartment presets compile with zero spatial errors and full AI manifest', () => {
  assert.equal(APARTMENT_PRESETS.length, 5);
  for (const preset of APARTMENT_PRESETS) {
    const compiled = compileApartmentBuilding(preset.input);
    assert.equal(compiled.valid, true, `Preset ${preset.id} must be valid`);
    assert.equal(
      compiled.spatialIntegrity.allChecksPassed,
      true,
      `Preset ${preset.id} failed spatial integrity: ${JSON.stringify(compiled.spatialIntegrity)}`,
    );
    assert.equal(compiled.spatialIntegrity.roomOverlapCount, 0);
    assert.equal(compiled.spatialIntegrity.coreCollisionCount, 0);
    assert.equal(compiled.spatialIntegrity.partyWallViolations, 0);
    assert.equal(compiled.spatialIntegrity.slabCutoutVerified, true);
    assert.equal(compiled.spatialIntegrity.blondelStairValid, true);
    assert.equal(compiled.cameras.length, 6, `Preset ${preset.id} should have 6 architectural cameras`);
    assert.ok(compiled.metrics.grossBuildingAreaM2 > 400);
    assert.ok(compiled.typicalRooms.length >= 5);
    assert.ok(compiled.typicalInteriorWalls.length >= 4);
    assert.ok(compiled.metrics.interiorDoorCountPerFloor >= 3);
    assert.equal(compiled.aiFurnishingManifest.spatialQaCompatible, true);
    assert.ok(
      Object.keys(compiled.aiFurnishingManifest.roomsByFloor).length >= compiled.config.normalFloors + 1,
    );
  }
});

test('EXHAUSTIVE 36-scenario matrix (3 unitTypes x 3 unitsPerFloor x 4 parcelOrders) guarantees ZERO overlaps, ZERO core collisions, and ZERO party-wall violations', () => {
  const unitTypes: ApartmentUnitType[] = ['2+1', '3+1', '4+1'];
  const unitsPerFloorList: ApartmentUnitsPerFloor[] = [1, 2, 4];
  const parcelOrders: ApartmentParcelOrder[] = [
    'detached',
    'attached_both',
    'attached_left',
    'attached_right',
  ];

  let tested = 0;
  for (const unitType of unitTypes) {
    for (const unitsPerFloor of unitsPerFloorList) {
      for (const parcelOrder of parcelOrders) {
        const compiled = compileApartmentBuilding({
          projectName: `Matrix_${unitType}_${unitsPerFloor}_${parcelOrder}`,
          buildingConfiguration: 'basement_shop_normal',
          parcelOrder,
          basementFloors: 1,
          normalFloors: 4,
          unitType,
          unitsPerFloor,
          hasSetbackTopFloor: true,
          facadeStyle: 'modern_traverten_antrasit',
        });

        assert.equal(compiled.valid, true, `Matrix failed: ${unitType}/${unitsPerFloor}/${parcelOrder}`);
        assert.equal(
          compiled.spatialIntegrity.roomOverlapCount,
          0,
          `Room overlap detected in ${unitType}/${unitsPerFloor}/${parcelOrder}`,
        );
        assert.equal(
          compiled.spatialIntegrity.coreCollisionCount,
          0,
          `Core collision detected in ${unitType}/${unitsPerFloor}/${parcelOrder}`,
        );
        assert.equal(
          compiled.spatialIntegrity.partyWallViolations,
          0,
          `Party-wall window/AC violation in ${unitType}/${unitsPerFloor}/${parcelOrder}`,
        );
        assert.equal(
          compiled.spatialIntegrity.slabCutoutVerified,
          true,
          `Slab cutout overlap in ${unitType}/${unitsPerFloor}/${parcelOrder}`,
        );
        assert.equal(compiled.spatialIntegrity.blondelStairValid, true);
        assert.ok(
          compiled.typicalInteriorWalls.some((w) => w.doors.some((d) => d.kind === 'entry_armored')),
          `Missing armored steel apartment entry door in ${unitType}/${unitsPerFloor}/${parcelOrder}`,
        );

        // Verify 4-unit back units have rear balconies and rear sliders
        if (unitsPerFloor === 4) {
          assert.ok(compiled.balconies.some((b) => b.facade === 'back' && b.kind === 'open_balcony'));
          assert.ok(
            compiled.typicalWindows.some((w) => w.facade === 'back' && w.kind === 'balcony_slider'),
          );
        }
        tested++;
      }
    }
  }
  assert.equal(tested, 36);
});

test('Zero-Boolean slab hole subtraction preserves exact floor area with zero overlap', () => {
  const outer = { xCm: 0, yCm: -120, widthCm: 1940, depthCm: 1360 };
  const hole1 = { xCm: 800, yCm: 220, widthCm: 180, depthCm: 185 };
  const hole2 = { xCm: 800, yCm: 415, widthCm: 348, depthCm: 240 };
  const pieces = subtractHolesFromRect(outer, [hole1, hole2]);
  const expectedArea =
    outer.widthCm * outer.depthCm -
    hole1.widthCm * hole1.depthCm -
    hole2.widthCm * hole2.depthCm;
  const actualArea = pieces.reduce((sum, p) => sum + p.widthCm * p.depthCm, 0);
  assert.equal(actualArea, expectedArea);
});

test('sloppy AI inputs auto-heal cleanly with Turkish zoning compliance and front parking ramp relocation on Bitişik Nizam', () => {
  const sloppyInput = {
    projectName: 'AI Sloppy Test',
    buildingConfiguration: 'bodrumlu dükkanlı',
    parcelOrder: 'bitişik nizam',
    facadeStyle: 'harman tuğla loft',
    lightingMood: 'altın saat',
    basementFloors: '1',
    normalFloors: '6',
    unitType: '3+1',
    unitsPerFloor: '3',
    cantileverDepthCm: 220,
    customFootprintWidthCm: 1780,
    customFootprintDepthCm: 1300,
    includeParkingRamp: true,
    hasSetbackTopFloor: true,
    includeVideoCameraPath: true,
  } as unknown as ApartmentBuildingInput;

  const compiled = compileApartmentBuilding(sloppyInput);
  assert.equal(compiled.valid, true);
  assert.equal(compiled.config.buildingConfiguration, 'basement_shop_normal');
  assert.equal(compiled.config.parcelOrder, 'attached_both');
  assert.equal(compiled.config.facadeStyle, 'tugla_beton_loft');
  assert.equal(compiled.config.lightingMood, 'golden_hour');
  assert.equal(compiled.config.unitsPerFloor, 2);
  assert.equal(compiled.config.cantileverDepthCm, 150);
  assert.equal(compiled.metrics.footprintWidthCm, 1780);
  assert.equal(compiled.metrics.footprintDepthCm, 1300);
  assert.equal(compiled.parkingRamp.facade, 'front');
  assert.equal(compiled.levels[compiled.levels.length - 1].isSetbackFloor, true);
  assert.ok(compiled.roof.setbackTerraceRectCm !== null);
  assert.ok(compiled.autoHealed.length >= 5);
  assert.ok(compiled.diagnostics.some((d) => d.code === 'RAMP_RELOCATED_FRONT'));
});

test('JSON parser rejects malformed inputs cleanly and AI system prompt documents v2.0 features', () => {
  assert.ok(parseApartmentJson('').error);
  assert.ok(parseApartmentJson('[]').error);
  assert.ok(parseApartmentJson('{invalid').error);
  assert.ok(parseApartmentJson('{}').error);

  const ok = parseApartmentJson(
    '```json\n{"projectName":"Test","buildingConfiguration":"normal_only","basementFloors":0,"normalFloors":4,"unitType":"2+1","unitsPerFloor":2,"facadeStyle":"modern_traverten_antrasit"}\n```',
  );
  assert.equal(ok.error, null);
  assert.equal(ok.input?.normalFloors, 4);

  const prompt = generateApartmentAiSystemPrompt('http://localhost:3000');
  assert.ok(prompt.includes('parcelOrder'));
  assert.ok(prompt.includes('hasSetbackTopFloor'));
  assert.ok(prompt.includes('includeVideoCameraPath'));
  assert.ok(prompt.includes('aiFurnishingManifest'));
});

test('REAL Python 3 AST, Blender 5.3 forbidden-API audit, AND live headless mock-bpy execution + idempotency verification', () => {
  const scenarios = [
    ...APARTMENT_PRESETS.map((p) => ({ name: p.id, input: p.input })),
    {
      name: 'custom-4unit-bitisik-cekme-video',
      input: {
        projectName: 'Test_4Daire_Bitisik_Cekme_Video',
        buildingConfiguration: 'basement_shop_normal' as const,
        parcelOrder: 'attached_both' as const,
        basementFloors: 1,
        includeParkingRamp: true,
        normalFloors: 4,
        unitType: '3+1' as const,
        unitsPerFloor: 4 as const,
        hasSetbackTopFloor: true,
        includeVideoCameraPath: true,
        lightingMood: 'twilight_blue_hour' as const,
        facadeStyle: 'ege_kufeki_ahsap' as const,
        railingStyle: 'vertical_metal' as const,
      },
    },
  ];

  const scriptsMap: Record<string, string> = {};
  for (const sc of scenarios) {
    const compiled = compileApartmentBuilding(sc.input);
    scriptsMap[sc.name] = generateBlender53ApartmentScript(compiled);
  }

  // Python 3 verifier:
  // 1) Parses every script with ast.parse() and audits forbidden pre-5.3 APIs
  // 2) Runs build_apartment_building() TWICE in a realistic mock bpy/bmesh/mathutils runtime
  //    to catch any runtime NameError/KeyError/TypeError/ZeroDivisionError AND prove idempotent cleanup!
  const pyAuditAndRun = `
import ast, io, json, math, re, sys, types, contextlib

scripts = json.loads(sys.stdin.read())
forbidden = [
    (r"\\.use_auto_smooth\\b", "use_auto_smooth removed in Blender 4.1+"),
    (r"\\.calc_normals_split\\b", "calc_normals_split removed in Blender 4.1+"),
    (r"\\.shadow_method\\b", "shadow_method removed in Blender 4.2+"),
    (r"\\.blend_method\\b", "blend_method removed in Blender 4.2+"),
    (r"BLENDER_EEVEE_NEXT", "BLENDER_EEVEE_NEXT removed in Blender 5.0+"),
    (r"bpy\\.ops\\.object\\.modifier_apply\\(.*boolean", "Boolean modifier forbidden"),
]

# --- 1. AST & Forbidden API Audit ---
for name, code in scripts.items():
    ast.parse(code, filename=f"{name}.py")
    for pat, reason in forbidden:
        if re.search(pat, code, re.IGNORECASE):
            raise SystemExit(f"FORBIDDEN_API in {name}: {reason}")
    assert "MULTIPLE_SCATTERING" in code, f"Missing MULTIPLE_SCATTERING in {name}"
    assert "def _purge_collection_tree" in code, f"Missing idempotent cleanup in {name}"

# --- 2. Realistic Mock bpy / bmesh / mathutils Runtime Execution ---
class FakeVec:
    def __init__(self, coords=(0.0, 0.0, 0.0)):
        self.x, self.y, self.z = float(coords[0]), float(coords[1]), float(coords[2])
    def __sub__(self, other):
        return FakeVec((self.x - other.x, self.y - other.y, self.z - other.z))
    @property
    def length(self):
        return math.sqrt(self.x*self.x + self.y*self.y + self.z*self.z)
    def to_track_quat(self, a, b):
        return types.SimpleNamespace(to_euler=lambda: (0.0, 0.0, 0.0))

class FakeNodeInput:
    def __init__(self, name):
        self.name = name
        self.default_value = (0.5, 0.5, 0.5, 1.0)

class FakeColorRampElements(list):
    def new(self, pos):
        el = types.SimpleNamespace(position=pos, color=(0.5, 0.5, 0.5, 1))
        self.append(el)
        return el

class FakeNode:
    def __init__(self, ntype):
        self.type = ntype
        self.location = (0, 0)
        self.inputs = {
            "Base Color": FakeNodeInput("Base Color"),
            "Roughness": FakeNodeInput("Roughness"),
            "Metallic": FakeNodeInput("Metallic"),
            "IOR": FakeNodeInput("IOR"),
            "Transmission Weight": FakeNodeInput("Transmission Weight"),
            "Alpha": FakeNodeInput("Alpha"),
            "Color": FakeNodeInput("Color"),
            "Strength": FakeNodeInput("Strength"),
            "Surface": FakeNodeInput("Surface"),
            "Normal": FakeNodeInput("Normal"),
            "Height": FakeNodeInput("Height"),
            "Scale": FakeNodeInput("Scale"),
            "Detail": FakeNodeInput("Detail"),
            "Vector": FakeNodeInput("Vector"),
            "Fac": FakeNodeInput("Fac"),
            "A": FakeNodeInput("A"),
            "B": FakeNodeInput("B"),
            "Coat Weight": FakeNodeInput("Coat Weight"),
            "Specular IOR Level": FakeNodeInput("Specular IOR Level"),
            "Distance": FakeNodeInput("Distance"),
            "Displacement": FakeNodeInput("Displacement"),
            "Offset": FakeNodeInput("Offset"),
        }
        self.outputs = {
            "BSDF": "BSDF",
            "Emission": "Emission",
            "Color": "Color",
            "Background": "Background",
            "Fac": "Fac",
            "Normal": "Normal",
            "Vector": "Vector",
            "Object": "Object",
            "UV": "UV",
            "Generated": "Generated",
            "Result": "Result",
            "Displacement": "Displacement",
        }
        self.color_ramp = types.SimpleNamespace(
            interpolation="LINEAR",
            elements=FakeColorRampElements([
                types.SimpleNamespace(position=0.0, color=(0, 0, 0, 1)),
                types.SimpleNamespace(position=1.0, color=(1, 1, 1, 1)),
            ]),
        )
        self.image = None

class FakeNodeList(list):
    def new(self, cls_name):
        t = "BSDF_PRINCIPLED" if "BsdfPrincipled" in cls_name else cls_name
        n = FakeNode(t)
        self.append(n)
        return n
    def clear(self):
        super().clear()

class FakeLinks:
    def new(self, a, b):
        return (a, b)

class FakeNodeTree:
    def __init__(self):
        self.nodes = FakeNodeList([FakeNode("BSDF_PRINCIPLED")])
        self.links = FakeLinks()

class FakeList(list):
    def get(self, name):
        for x in self:
            if getattr(x, "name", None) == name:
                return x
        return None
    def remove(self, item, do_unlink=False):
        if item in self:
            super().remove(item)
    def link(self, item):
        if item not in self:
            self.append(item)
    def unlink(self, item):
        if item in self:
            super().remove(item)

class FakeMesh:
    def __init__(self, name):
        self.name = name
        self.materials = FakeList()
        self.users = 1
        self.vert_count = 0
        self.face_count = 0

class FakeCamera:
    def __init__(self, name):
        self.name = name
        self.users = 1

class FakeLight:
    def __init__(self, name, type="AREA"):
        self.name = name
        self.type = type
        self.users = 1

class FakeObj(dict):
    def __init__(self, name, data):
        super().__init__()
        self.name = name
        self.data = data
        self.users_collection = []
        self.location = (0.0, 0.0, 0.0)
        self.rotation_euler = (0.0, 0.0, 0.0)
        self.modifiers = types.SimpleNamespace(new=lambda name, type: types.SimpleNamespace(name=name, type=type))
        self.constraints = types.SimpleNamespace(new=lambda type: types.SimpleNamespace(type=type))
        self.keyframes = []
    def keyframe_insert(self, data_path, frame):
        self.keyframes.append((data_path, frame, self.location))

class FakeCollection:
    def __init__(self, name):
        self.name = name
        self.objects = FakeList()
        self.children = FakeList()
    def _link_obj_hook(self, obj):
        if obj not in self.objects:
            self.objects.append(obj)
        if self not in obj.users_collection:
            obj.users_collection.append(self)

class FakeBMVert:
    def __init__(self, co):
        self.co = FakeVec(co)

class FakeBMLoop(dict):
    def __init__(self, v):
        super().__init__()
        self.vert = v
    def __getitem__(self, key):
        return self.setdefault(key, types.SimpleNamespace(uv=(0.0, 0.0)))

class FakeBMFace:
    def __init__(self, verts):
        self.verts = verts
        self.loops = [FakeBMLoop(v) for v in verts]
        self.normal = FakeVec((0.0, 0.0, 1.0))
        self.material_index = 0

class FakeBMesh:
    def __init__(self):
        self.verts = FakeList()
        self.faces = FakeList()
        self.verts.new = lambda co: (self.verts.append(FakeBMVert(co)) or self.verts[-1])
        self.faces.new = lambda vs: (self.faces.append(FakeBMFace(vs)) or self.faces[-1])
        self.loops = types.SimpleNamespace(layers=types.SimpleNamespace(uv=types.SimpleNamespace(verify=lambda: "UVMap")))
    def to_mesh(self, mesh):
        mesh.vert_count = len(self.verts)
        mesh.face_count = len(self.faces)
    def free(self):
        pass

def make_fake_bpy():
    bpy_mod = types.ModuleType("bpy")
    bpy_mod.app = types.SimpleNamespace(version=(5, 3, 0))
    bpy_mod.types = types.SimpleNamespace(Mesh=FakeMesh, Camera=FakeCamera, Light=FakeLight)
    scene_col = FakeCollection("Scene Collection")
    world = types.SimpleNamespace(name="World", use_nodes=True, node_tree=FakeNodeTree())
    scene = types.SimpleNamespace(
        collection=scene_col,
        world=world,
        camera=None,
        frame_start=1,
        frame_end=250,
        unit_settings=types.SimpleNamespace(system="METRIC", scale_length=1.0),
        render=types.SimpleNamespace(engine="CYCLES", fps=30),
        cycles=types.SimpleNamespace(use_denoising=True, samples=64, max_bounces=8),
        view_settings=types.SimpleNamespace(view_transform="AgX", look="None", exposure=0.0),
    )
    bpy_mod.context = types.SimpleNamespace(scene=scene, object=None)
    bpy_mod.ops = types.SimpleNamespace(object=types.SimpleNamespace(mode_set=lambda mode: None))

    cols = FakeList()
    objs = FakeList()
    meshes = FakeList()
    cams = FakeList()
    lights = FakeList()
    mats = FakeList()
    worlds = FakeList([world])

    def new_col(name):
        c = FakeCollection(name)
        orig_link = c.objects.link
        def tracked_link(o):
            orig_link(o)
            if c not in o.users_collection:
                o.users_collection.append(c)
        c.objects.link = tracked_link
        cols.append(c)
        return c

    def new_obj(name, data):
        o = FakeObj(name, data)
        objs.append(o)
        return o

    def new_mat(name):
        m = types.SimpleNamespace(name=name, use_nodes=True, node_tree=FakeNodeTree())
        mats.append(m)
        return m

    cols.new = new_col
    objs.new = new_obj
    meshes.new = lambda name: (meshes.append(FakeMesh(name)) or meshes[-1])
    cams.new = lambda name: (cams.append(FakeCamera(name)) or cams[-1])
    lights.new = lambda name, type="AREA": (lights.append(FakeLight(name, type)) or lights[-1])
    mats.new = new_mat
    worlds.new = lambda name: (worlds.append(types.SimpleNamespace(name=name, use_nodes=True, node_tree=FakeNodeTree())) or worlds[-1])

    bpy_mod.data = types.SimpleNamespace(
        collections=cols, objects=objs, meshes=meshes, cameras=cams, lights=lights, materials=mats, worlds=worlds
    )
    return bpy_mod

bmesh_mod = types.ModuleType("bmesh")
bmesh_mod.new = lambda: FakeBMesh()
bmesh_mod.ops = types.SimpleNamespace(recalc_face_normals=lambda bm, faces: None)

mathutils_mod = types.ModuleType("mathutils")
mathutils_mod.Vector = FakeVec
mathutils_mod.Matrix = lambda *a, **k: None

sys.modules["bmesh"] = bmesh_mod
sys.modules["mathutils"] = mathutils_mod

# Execute 3 diverse scenarios LIVE (including idempotent 2nd run!)
for run_name in [
    "bagdat-caddesi-bodrum-dukkan-3plus1",
    "moda-loft-bodrum-dukkan-2plus1",
    "custom-4unit-bitisik-cekme-video",
]:
    fake_bpy = make_fake_bpy()
    sys.modules["bpy"] = fake_bpy
    ns = {"__name__": "__main__"}
    buf1 = io.StringIO()
    with contextlib.redirect_stdout(buf1):
        exec(compile(scripts[run_name], f"{run_name}.py", "exec"), ns)
    out1 = buf1.getvalue()
    assert "${APARTMENT_BUILD_JSON_START}" in out1 and "${APARTMENT_BUILD_JSON_END}" in out1
    json_str = out1.split("${APARTMENT_BUILD_JSON_START}")[1].split("${APARTMENT_BUILD_JSON_END}")[0].strip()
    rep1 = json.loads(json_str)
    assert rep1["ok"] is True
    assert rep1["spatialQaCompatible"] is True
    assert len(rep1["cameras"]) == 6
    assert rep1["videoCamera"] == "Cam_Video_Mimari_Tur"
    assert len(rep1["aiFurnishingManifest"]["roomsByFloor"]) >= 5
    obj_count_1 = len(fake_bpy.data.objects)
    mesh_verts_1 = sum(m.vert_count for m in fake_bpy.data.meshes)
    assert obj_count_1 >= 25, f"Too few objects built in {run_name}: {obj_count_1}"
    assert mesh_verts_1 >= 2000, f"Too few vertices built in {run_name}: {mesh_verts_1}"

    # Run a SECOND time in the exact same Blender session — idempotent purge must yield IDENTICAL object count!
    buf2 = io.StringIO()
    with contextlib.redirect_stdout(buf2):
        ns["build_apartment_building"]()
    obj_count_2 = len(fake_bpy.data.objects)
    assert obj_count_2 == obj_count_1, f"Idempotency FAILED on {run_name}: run1={obj_count_1}, run2={obj_count_2}"

print(json.dumps({"audited": len(scripts), "executedAndIdempotent": 3}))
`;

  const stdout = execFileSync('python3', ['-c', pyAuditAndRun], {
    input: JSON.stringify(scriptsMap),
    encoding: 'utf-8',
    maxBuffer: 25 * 1024 * 1024,
  });
  const parsed = JSON.parse(stdout.trim());
  assert.equal(parsed.audited, 6);
  assert.equal(parsed.executedAndIdempotent, 3);
});
