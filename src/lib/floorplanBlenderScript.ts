import {
  DEFAULT_PBR_TUNING,
  TURKISH_PBR_MATERIALS,
  buildBlenderHelpersSnippet,
  buildSingleMaterialFunctionCode,
  type PbrMaterialAsset,
} from './pbrMaterialLibrary.ts';
import { clampNum, round2 } from './floorplanGeometry.ts';
import {
  SHELL_BUILD_JSON_END,
  SHELL_BUILD_JSON_START,
  type CompiledFloorplan,
} from './floorplanTypes.ts';

const PBR_BY_ID = new Map<string, PbrMaterialAsset>(
  TURKISH_PBR_MATERIALS.map((m) => [m.id, m]),
);

function kelvinToLinearRgb(kelvin: number): [number, number, number] {
  const k = clampNum(kelvin, 2200, 6500);
  if (k <= 2700) return [1.0, 0.62, 0.28];
  if (k <= 3200) return [1.0, 0.72, 0.42];
  if (k <= 4200) return [1.0, 0.86, 0.68];
  return [0.96, 0.98, 1.0];
}

export function generateBlender53ShellScript(compiled: CompiledFloorplan): string {
  const pbrTuning = {
    ...DEFAULT_PBR_TUNING,
    resolution: compiled.defaults.pbrResolution,
    markAsAsset: false,
    assignToSelected: false,
  };

  const resolvedMaterials: PbrMaterialAsset[] = [];
  const seenSlugs = new Set<string>();
  for (const id of compiled.metrics.referencedMaterialIds) {
    const mat = PBR_BY_ID.get(id);
    if (mat && !seenSlugs.has(mat.slug)) {
      seenSlugs.add(mat.slug);
      resolvedMaterials.push(mat);
    }
  }

  const pbrFunctionsBlock = resolvedMaterials
    .map((m) => buildSingleMaterialFunctionCode(m, pbrTuning))
    .join('\n\n');

  const pbrDispatchEntries = resolvedMaterials
    .map((m) => `    "${m.id}": build_mat_${m.slug},`)
    .join('\n');

  const ledRgb = kelvinToLinearRgb(compiled.defaults.droppedCeiling.ledKelvin);

  const payload = {
    projectName: compiled.projectName,
    defaults: compiled.defaults,
    ledRgb,
    stories: compiled.stories.map((st) => ({
      storyIndex: st.storyIndex,
      name: st.name,
      floorElevationM: round2(st.floorElevationCm) / 100,
      slabThicknessM: round2(st.slabThicknessCm) / 100,
      ceilingHeightM: round2(st.ceilingHeightCm) / 100,
      walls: st.walls,
      rooms: st.rooms,
      columns: st.columns,
      balconies: st.balconies,
      stairs: st.stairs,
      slabVoids: st.slabVoids,
      structuralSlabPolyCm: st.structuralSlabPolyCm,
      structuralSlabTrianglesCm: st.structuralSlabTrianglesCm,
      cameras: st.cameras,
    })),
    cameras: compiled.cameras,
    boundsCm: compiled.metrics.boundsCm,
  };
  const payloadJsonLiteral = JSON.stringify(payload);

  return `# ==============================================================================
# MimarKatalog — JSON Kat Planı -> 3D Yapı Kabuğu Derleyicisi v2.0 (Blender 5.3)
# Uyumluluk : Blender 5.0–5.3+ (Python 3.13 · 4.2+ Geriye Uyumlu · Zero-Boolean)
# Proje     : ${compiled.projectName}
# Metraj    : ${compiled.metrics.storyCount} Kat · ${compiled.metrics.roomCount} Oda (${compiled.metrics.totalFloorAreaM2} m²) · ${compiled.metrics.wallCount} Duvar · ${compiled.metrics.doorCount + compiled.metrics.slidingDoorCount} Kapı · ${compiled.metrics.windowCount} Pencere · ${compiled.metrics.nicheCount} Niş · ${compiled.metrics.balconyCount} Balkon · ${compiled.metrics.stairCount} Merdiven
# Detaylar  : Oda-bazlı duvar yüzey bölme, delikli döşeme üçgenleme, kapı eşikleri,
#             ışıklı duvar nişleri, kolon/merdiven/balkon, çatı parapet + harpuşta,
#             gizli perde havuzu, 3000K spot & LED kanal, ${compiled.defaults.microBevelMm}mm bevel ve 1:1 UV
# ==============================================================================
import json
import math
import os
import tempfile
import urllib.request
import bpy
import bmesh
from mathutils import Matrix, Vector

SHELL_SPEC = json.loads(r'''${payloadJsonLiteral}''')

${buildBlenderHelpersSnippet()}

# --- Gömülü MimarKatalog PBR Shader Üreticileri (${resolvedMaterials.length} adet 1:1 Metrik Shader) ---
${pbrFunctionsBlock}

PBR_BUILDERS = {
${pbrDispatchEntries}
}

_MATERIAL_CACHE = {}


def _ensure_object_mode():
    try:
        if bpy.context.object and bpy.context.object.mode != "OBJECT":
            bpy.ops.object.mode_set(mode="OBJECT")
    except Exception:
        pass


def _get_or_create_collection(name, parent=None):
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        if parent is None:
            bpy.context.scene.collection.children.link(col)
        else:
            parent.children.link(col)
    return col


def _link_only_to(obj, col):
    for existing in list(obj.users_collection):
        existing.objects.unlink(obj)
    col.objects.link(obj)


def _build_fallback_material(name, rgba, roughness=0.55, metallic=0.0):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name=name)
    nt = _ensure_mat_nodes(mat)
    nodes = nt.nodes
    links = nt.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    out.location = (420, 0)
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (120, 0)
    bsdf.inputs["Base Color"].default_value = rgba
    _set_input(bsdf, ("Roughness",), roughness)
    _set_input(bsdf, ("Metallic",), metallic)
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def _build_cycles_arch_glass():
    key = "__mk_arch_glass"
    if key in _MATERIAL_CACHE:
        return _MATERIAL_CACHE[key]
    mat = bpy.data.materials.get("MK_LowE_Arch_Glass") or bpy.data.materials.new(name="MK_LowE_Arch_Glass")
    nt = _ensure_mat_nodes(mat)
    nodes = nt.nodes
    links = nt.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    out.location = (640, 0)
    mix = nodes.new("ShaderNodeMixShader")
    mix.location = (380, 0)
    lp = nodes.new("ShaderNodeLightPath")
    lp.location = (80, 260)
    glass = nodes.new("ShaderNodeBsdfGlass")
    glass.location = (80, 40)
    glass.inputs["Color"].default_value = (0.93, 0.97, 0.96, 1.0)
    glass.inputs["Roughness"].default_value = 0.02
    glass.inputs["IOR"].default_value = 1.52
    trans = nodes.new("ShaderNodeBsdfTransparent")
    trans.location = (80, -140)
    trans.inputs["Color"].default_value = (0.97, 0.99, 0.99, 1.0)
    links.new(lp.outputs["Is Shadow Ray"], mix.inputs["Fac"])
    links.new(glass.outputs["BSDF"], mix.inputs[1])
    links.new(trans.outputs["BSDF"], mix.inputs[2])
    links.new(mix.outputs["Shader"], out.inputs["Surface"])
    _MATERIAL_CACHE[key] = mat
    return mat


def _build_cove_led_material(rgb, strength, name="MK_Cove_LED_3000K"):
    key = f"__mk_led_{name}_{round(float(strength), 2)}"
    if key in _MATERIAL_CACHE:
        return _MATERIAL_CACHE[key]
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name=name)
    nt = _ensure_mat_nodes(mat)
    nodes = nt.nodes
    links = nt.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    out.location = (420, 0)
    emit = nodes.new("ShaderNodeEmission")
    emit.location = (120, 0)
    emit.inputs["Color"].default_value = (rgb[0], rgb[1], rgb[2], 1.0)
    emit.inputs["Strength"].default_value = float(strength)
    links.new(emit.outputs["Emission"], out.inputs["Surface"])
    _MATERIAL_CACHE[key] = mat
    return mat


def _resolve_material(mat_id, tex_root, fallback_rgba=(0.86, 0.85, 0.83, 1.0), roughness=0.55, metallic=0.0):
    if mat_id in _MATERIAL_CACHE:
        return _MATERIAL_CACHE[mat_id]
    builder = PBR_BUILDERS.get(mat_id)
    if builder is not None:
        try:
            mat = builder(tex_root)
            _MATERIAL_CACHE[mat_id] = mat
            return mat
        except Exception as exc:
            print(f"[MimarKatalog] PBR '{mat_id}' fallback kullanıldı: {exc}")
    mat = _build_fallback_material(f"MK_Mat_{mat_id}", fallback_rgba, roughness, metallic)
    _MATERIAL_CACHE[mat_id] = mat
    return mat


def _apply_metric_uvs(bm, origin=None, tangent=None):
    """Assign exact 1:1 world-meter UVs so 1.0 UV unit = 1.0 meter on every face."""
    uv_layer = bm.loops.layers.uv.verify()
    orig = origin if origin is not None else Vector((0.0, 0.0, 0.0))
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        if az >= 0.7:
            for loop in face.loops:
                co = loop.vert.co
                loop[uv_layer].uv = (co.x, co.y)
        elif tangent is not None:
            for loop in face.loops:
                rel = loop.vert.co - orig
                u = rel.x * tangent[0] + rel.y * tangent[1]
                v = loop.vert.co.z
                loop[uv_layer].uv = (u, v)
        elif ax >= ay:
            for loop in face.loops:
                co = loop.vert.co
                loop[uv_layer].uv = (co.y, co.z)
        else:
            for loop in face.loops:
                co = loop.vert.co
                loop[uv_layer].uv = (co.x, co.z)


def _add_oriented_box(bm, origin_xy, tangent, normal, u0, u1, v0, v1, z0, z1, mat_index=0):
    """Adds a watertight solid rectangular prism directly in exact world meters."""
    if u1 - u0 <= 1e-5 or v1 - v0 <= 1e-5 or z1 - z0 <= 1e-5:
        return []
    ox, oy = origin_xy
    tx, ty = tangent
    nx, ny = normal

    def pt(u, v, z):
        return Vector((ox + tx * u + nx * v, oy + ty * u + ny * v, z))

    verts = [
        bm.verts.new(pt(u0, v0, z0)),
        bm.verts.new(pt(u1, v0, z0)),
        bm.verts.new(pt(u1, v1, z0)),
        bm.verts.new(pt(u0, v1, z0)),
        bm.verts.new(pt(u0, v0, z1)),
        bm.verts.new(pt(u1, v0, z1)),
        bm.verts.new(pt(u1, v1, z1)),
        bm.verts.new(pt(u0, v1, z1)),
    ]
    faces_idx = (
        (0, 3, 2, 1),  # bottom
        (4, 5, 6, 7),  # top
        (0, 1, 5, 4),  # -normal face
        (2, 3, 7, 6),  # +normal face
        (0, 4, 7, 3),  # u0 cap
        (1, 2, 6, 5),  # u1 cap
    )
    created = []
    for idxs in faces_idx:
        f = bm.faces.new([verts[i] for i in idxs])
        f.material_index = mat_index
        created.append(f)
    return created


def _add_micro_bevel(obj, bevel_mm):
    """Subtle architectural edge chamfer so Cycles catches realistic specular rim highlights."""
    width_m = float(bevel_mm) / 1000.0
    if width_m < 0.0004:
        return
    try:
        mod = obj.modifiers.new(name="MK_ArchBevel", type="BEVEL")
        mod.width = width_m
        mod.segments = 2
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(32.0)
        mod.harden_normals = False
        mod.use_clamp_overlap = True
    except Exception:
        pass


def _finalize_mesh_object(
    name,
    bm,
    materials,
    col,
    role,
    story_idx,
    extra_props=None,
    uv_origin=None,
    uv_tangent=None,
    bevel_mm=0.0,
):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    _apply_metric_uvs(bm, origin=uv_origin, tangent=uv_tangent)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    for m in materials:
        obj.data.materials.append(m)
    _link_only_to(obj, col)
    obj["mk_role"] = role
    obj["mk_floor_level"] = int(story_idx)
    obj["mk_metric_uv"] = True
    if extra_props:
        for k, v in extra_props.items():
            obj[k] = v
    if bevel_mm and bevel_mm > 0.0:
        _add_micro_bevel(obj, bevel_mm)
    return obj


def _build_triangulated_slab_mesh(
    name,
    triangles_cm,
    z0,
    z1,
    mat,
    col,
    role,
    story_idx,
    extra_props=None,
    bevel_mm=0.0,
):
    """Builds a 100% manifold solid extruded slab from exact 2D triangles (handles concave rooms & stairwell voids)."""
    if not triangles_cm:
        return None
    bm = bmesh.new()
    top_cache = {}
    bot_cache = {}

    def get_v(pt_cm, z_val, cache):
        key = (round(pt_cm[0], 2), round(pt_cm[1], 2))
        v = cache.get(key)
        if v is None:
            v = bm.verts.new(Vector((pt_cm[0] / 100.0, pt_cm[1] / 100.0, z_val)))
            cache[key] = v
        return v

    # Track directed boundary edges so outer + hole skirts are closed cleanly without internal walls
    edge_counts = {}
    for tri in triangles_cm:
        pts = (tri["a"], tri["b"], tri["c"])
        tvs = [get_v(p, z1, top_cache) for p in pts]
        bvs = [get_v(p, z0, bot_cache) for p in pts]
        try:
            bm.faces.new(tvs)
        except ValueError:
            pass
        try:
            bm.faces.new([bvs[0], bvs[2], bvs[1]])
        except ValueError:
            pass
        for k in range(3):
            p0 = (round(pts[k][0], 2), round(pts[k][1], 2))
            p1 = (round(pts[(k + 1) % 3][0], 2), round(pts[(k + 1) % 3][1], 2))
            rev = (p1, p0)
            if rev in edge_counts:
                edge_counts[rev] -= 1
                if edge_counts[rev] <= 0:
                    del edge_counts[rev]
            else:
                edge_counts[(p0, p1)] = edge_counts.get((p0, p1), 0) + 1

    # Close all true exterior & hole perimeter vertical skirt faces
    for (p0, p1), count in edge_counts.items():
        if count <= 0:
            continue
        b0 = bot_cache.get(p0)
        b1 = bot_cache.get(p1)
        t1 = top_cache.get(p1)
        t0 = top_cache.get(p0)
        if b0 and b1 and t1 and t0:
            try:
                bm.faces.new([b0, b1, t1, t0])
            except ValueError:
                pass

    return _finalize_mesh_object(name, bm, [mat], col, role, story_idx, extra_props, bevel_mm=bevel_mm)


def _build_dropped_ceiling_band_mesh(
    name,
    outer_m,
    inner_m,
    z_bot,
    z_top,
    lip_h,
    lip_w,
    mat,
    col,
    story_idx,
    room_id,
    bevel_mm=0.0,
):
    """Builds a mitered watertight perimeter dropped ceiling soffit + inward upturned cove lip."""
    bm = bmesh.new()
    n = len(outer_m)
    for i in range(n):
        j = (i + 1) % n
        p0, p1 = outer_m[i], outer_m[j]
        q0, q1 = inner_m[i], inner_m[j]
        vb = [
            bm.verts.new(Vector((p0[0], p0[1], z_bot))),
            bm.verts.new(Vector((p1[0], p1[1], z_bot))),
            bm.verts.new(Vector((q1[0], q1[1], z_bot))),
            bm.verts.new(Vector((q0[0], q0[1], z_bot))),
        ]
        vt = [
            bm.verts.new(Vector((p0[0], p0[1], z_top))),
            bm.verts.new(Vector((p1[0], p1[1], z_top))),
            bm.verts.new(Vector((q1[0], q1[1], z_top))),
            bm.verts.new(Vector((q0[0], q0[1], z_top))),
        ]
        bm.faces.new([vb[0], vb[3], vb[2], vb[1]])
        bm.faces.new([vt[0], vt[1], vt[2], vt[3]])
        bm.faces.new([vb[0], vb[1], vt[1], vt[0]])
        bm.faces.new([vb[2], vb[3], vt[3], vt[2]])

    # Inward upturned gypsum cove lip (trimmed slightly at corners to avoid Z-fighting)
    for i in range(n):
        j = (i + 1) % n
        a = inner_m[i]
        b = inner_m[j]
        dx = b[0] - a[0]
        dy = b[1] - a[1]
        seg_len = math.hypot(dx, dy)
        if seg_len < 0.12:
            continue
        tx, ty = dx / seg_len, dy / seg_len
        nx, ny = -ty, tx
        _add_oriented_box(bm, a, (tx, ty), (nx, ny), 0.002, seg_len - 0.002, 0.0, lip_w, z_bot, z_bot + 0.018, 0)
        _add_oriented_box(
            bm,
            a,
            (tx, ty),
            (nx, ny),
            0.002,
            seg_len - 0.002,
            max(0.0, lip_w - 0.016),
            lip_w,
            z_bot + 0.018,
            z_bot + 0.018 + lip_h,
            0,
        )

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
    return _finalize_mesh_object(
        name,
        bm,
        [mat],
        col,
        "ceiling",
        story_idx,
        {"mk_room_id": room_id, "mk_element": "dropped_ceiling_band"},
        bevel_mm=bevel_mm,
    )


def _configure_physical_sky_world(scene):
    """Blender 5.3 MULTIPLE_SCATTERING architectural daylight sky (safe fallback on 4.x)."""
    try:
        world = scene.world or bpy.data.worlds.new("MK_Arch_Sky_World")
        scene.world = world
        if bpy.app.version < (5, 0, 0):
            world.use_nodes = True
        nt = world.node_tree
        nodes = nt.nodes
        links = nt.links
        nodes.clear()
        out = nodes.new("ShaderNodeOutputWorld")
        out.location = (420, 0)
        bg = nodes.new("ShaderNodeBackground")
        bg.location = (180, 0)
        bg.inputs["Strength"].default_value = 0.38
        sky = nodes.new("ShaderNodeTexSky")
        sky.location = (-120, 0)
        for sky_type in ("MULTIPLE_SCATTERING", "NISHITA", "HOSEK_WILKIE"):
            try:
                sky.sky_type = sky_type
                break
            except Exception:
                continue
        if hasattr(sky, "sun_elevation"):
            sky.sun_elevation = math.radians(32.0)
        if hasattr(sky, "sun_rotation"):
            sky.sun_rotation = math.radians(145.0)
        if hasattr(sky, "air_density"):
            sky.air_density = 1.15
        links.new(sky.outputs["Color"], bg.inputs["Color"])
        links.new(bg.outputs["Background"], out.inputs["Surface"])
    except Exception:
        pass


def build_architectural_shell(spec=None):
    _ensure_object_mode()
    data = spec or SHELL_SPEC
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0

    base_dir = os.path.dirname(bpy.data.filepath) if bpy.data.filepath else tempfile.gettempdir()
    tex_root = os.path.join(base_dir, "mimarkatalog_textures")

    proj_name = data["projectName"]
    defaults = data["defaults"]
    mats_cfg = defaults["materials"]
    door_trim = defaults["doorTrim"]
    win_trim = defaults["windowTrim"]
    roof_cfg = defaults["roof"]
    bevel_mm = float(defaults.get("microBevelMm", 1.8))

    # Idempotent rebuild: clean up prior build of the exact same project collection
    root_col_name = f"MK_Shell_{proj_name}"
    existing_root = bpy.data.collections.get(root_col_name)
    if existing_root is not None:
        def _purge_col(c):
            for ch in list(c.children):
                _purge_col(ch)
            for ob in list(c.objects):
                bpy.data.objects.remove(ob, do_unlink=True)
            bpy.data.collections.remove(c)
        _purge_col(existing_root)

    root_col = _get_or_create_collection(root_col_name)
    col_cameras = _get_or_create_collection(f"{root_col_name}_Cameras_Lighting", root_col)

    # Resolve shared architectural materials
    mat_door_frame = _resolve_material(mats_cfg["doorFrameId"], tex_root, (0.94, 0.93, 0.91, 1.0), 0.35)
    mat_door_leaf = _resolve_material(mats_cfg["doorLeafId"], tex_root, (0.38, 0.27, 0.19, 1.0), 0.42)
    mat_win_frame = _resolve_material(mats_cfg["windowFrameId"], tex_root, (0.08, 0.08, 0.09, 1.0), 0.32, 0.75)
    mat_sill = _resolve_material(mats_cfg["sillId"], tex_root, (0.90, 0.89, 0.86, 1.0), 0.18)
    mat_threshold = _resolve_material(mats_cfg.get("thresholdId", mats_cfg["sillId"]), tex_root, (0.88, 0.87, 0.84, 1.0), 0.22)
    mat_struct_concrete = _resolve_material("tr-pbr-brut-mimari-beton", tex_root, (0.62, 0.61, 0.59, 1.0), 0.72)
    mat_handle = _build_fallback_material("MK_Mat_Door_Handle_Brushed", (0.12, 0.12, 0.13, 1.0), 0.25, 0.92)
    mat_rail = _build_fallback_material("MK_Mat_Curtain_Rail_Alu", (0.86, 0.86, 0.87, 1.0), 0.28, 0.82)
    mat_shadow_gap = _build_fallback_material("MK_Mat_ShadowGap_RAL9005", (0.04, 0.04, 0.045, 1.0), 0.38, 0.75)
    mat_spot_trim = _build_fallback_material("MK_Mat_Spot_Trim_Matte", (0.92, 0.92, 0.92, 1.0), 0.35, 0.2)
    mat_glass = _build_cycles_arch_glass()
    mat_led = _build_cove_led_material(data["ledRgb"], defaults["droppedCeiling"]["ledStrength"])
    mat_niche_led = _build_cove_led_material(data["ledRgb"], max(6.0, defaults["droppedCeiling"]["ledStrength"] * 0.75), "MK_Niche_LED_3000K")

    stats = {
        "stories": len(data["stories"]),
        "walls": 0,
        "floors": 0,
        "structural_slabs": 0,
        "doors": 0,
        "sliding_doors": 0,
        "windows": 0,
        "niches": 0,
        "thresholds": 0,
        "columns": 0,
        "balconies": 0,
        "stairs": 0,
        "baseboards": 0,
        "ceilings": 0,
        "pelmets": 0,
        "led_strips": 0,
        "spot_lights": 0,
        "portal_lights": 0,
        "cameras": 0,
        "roof_parapet": 0,
    }

    all_rooms_report = []
    stories = data["stories"]

    for s_idx_arr, story in enumerate(stories):
        story_idx = int(story["storyIndex"])
        story_tag = f"S{story_idx:02d}"
        story_col = _get_or_create_collection(f"{root_col_name}_{story_tag}_{story['name'][:20]}", root_col)
        col_walls = _get_or_create_collection(f"{story_tag}_01_Walls_Columns", story_col)
        col_floors = _get_or_create_collection(f"{story_tag}_02_Floors_Balconies", story_col)
        col_openings = _get_or_create_collection(f"{story_tag}_03_Doors_Windows_Niches", story_col)
        col_baseboards = _get_or_create_collection(f"{story_tag}_04_Baseboards", story_col)
        col_ceilings = _get_or_create_collection(f"{story_tag}_05_Ceilings_LED_Spots", story_col)
        col_stairs = _get_or_create_collection(f"{story_tag}_06_Stairs", story_col)

        z_floor = float(story["floorElevationM"])
        slab_t = float(story["slabThicknessM"])
        ceil_h = float(story["ceilingHeightM"])

        # A. CONTINUOUS STRUCTURAL FLOOR SLAB (supports stairwell holes & exterior walls)
        if story.get("structuralSlabTrianglesCm"):
            _build_triangulated_slab_mesh(
                f"MK_StructSlab_{story_tag}",
                story["structuralSlabTrianglesCm"],
                z_floor - slab_t,
                z_floor - 0.025,
                mat_struct_concrete,
                col_floors,
                "floor",
                story_idx,
                {"mk_element": "structural_slab", "mk_story_name": story["name"]},
                bevel_mm=0.0,
            )
            stats["structural_slabs"] += 1

        # B. BUILD WALLS + PER-BOX ROOM-SPECIFIC PBR FACES + OPENINGS + NICHES + THRESHOLDS
        for w in story["walls"]:
            w_id = w["id"]
            ox = w["originalStartCm"][0] / 100.0
            oy = w["originalStartCm"][1] / 100.0
            tx, ty = w["tangent"]
            nx, ny = w["normal"]
            t_m = w["thicknessCm"] / 100.0
            half_t = t_m / 2.0
            inward_sign = float(w.get("inwardSign", 1))

            # Collect unique materials needed across all split solidBoxes of this wall
            wall_mats = []
            mat_slot_map = {}

            def get_wall_mat_slot(mid):
                if mid not in mat_slot_map:
                    m_obj = _resolve_material(mid, tex_root, (0.87, 0.85, 0.82, 1.0), 0.65)
                    mat_slot_map[mid] = len(wall_mats)
                    wall_mats.append(m_obj)
                return mat_slot_map[mid]

            bm_wall = bmesh.new()
            box_face_records = []
            for box in w["solidBoxes"]:
                pos_slot = get_wall_mat_slot(box.get("posSideMaterialId", w["posSideMaterialId"]))
                neg_slot = get_wall_mat_slot(box.get("negSideMaterialId", w["negSideMaterialId"]))
                created_faces = _add_oriented_box(
                    bm_wall,
                    (ox, oy),
                    (tx, ty),
                    (nx, ny),
                    box["u0Cm"] / 100.0,
                    box["u1Cm"] / 100.0,
                    box["v0Cm"] / 100.0,
                    box["v1Cm"] / 100.0,
                    z_floor + box["z0Cm"] / 100.0,
                    z_floor + box["z1Cm"] / 100.0,
                    pos_slot,
                )
                box_face_records.append((created_faces, pos_slot, neg_slot))

            bmesh.ops.recalc_face_normals(bm_wall, faces=bm_wall.faces)
            n_vec = Vector((nx, ny, 0.0))
            for created_faces, pos_slot, neg_slot in box_face_records:
                if pos_slot == neg_slot:
                    continue
                for face in created_faces:
                    if abs(face.normal.z) < 0.5 and face.normal.dot(n_vec) < -0.5:
                        face.material_index = neg_slot

            _finalize_mesh_object(
                f"MK_Wall_{story_tag}_{w_id}",
                bm_wall,
                wall_mats if wall_mats else [mat_struct_concrete],
                col_walls,
                "wall",
                story_idx,
                {"mk_wall_id": w_id, "mk_wall_kind": w["kind"], "mk_thickness_cm": w["thicknessCm"]},
                uv_origin=Vector((ox, oy, z_floor)),
                uv_tangent=(tx, ty),
                bevel_mm=bevel_mm,
            )
            stats["walls"] += 1

            # Build openings: door, archway, window, sliding_door, and illuminated recessed niche!
            for op in w["openings"]:
                op_id = op["id"]
                kind = op["kind"]
                u0 = op["offsetCm"] / 100.0
                op_w = op["widthCm"] / 100.0
                op_h = op["heightCm"] / 100.0
                u1 = u0 + op_w
                sill_z = z_floor + op["sillCm"] / 100.0
                head_z = sill_z + op_h

                if kind == "niche":
                    rec_d = op.get("recessDepthCm", 12) / 100.0
                    n_sign = float(op.get("nicheInwardSign", inward_sign))
                    v_face = n_sign * half_t
                    v_back = n_sign * (half_t - rec_d)
                    v_lo, v_hi = min(v_face, v_back), max(v_face, v_back)
                    niche_mat_id = op.get("materialId") or w.get("innerMaterialId")
                    mat_niche = _resolve_material(niche_mat_id, tex_root, (0.78, 0.72, 0.64, 1.0), 0.45)

                    # Thin architectural liner inside the niche (back, top, bottom, left, right)
                    bm_niche = bmesh.new()
                    lt = 0.014
                    # Back backing panel
                    bk0 = v_back
                    bk1 = v_back + (lt if n_sign > 0 else -lt)
                    _add_oriented_box(bm_niche, (ox, oy), (tx, ty), (nx, ny), u0, u1, min(bk0, bk1), max(bk0, bk1), sill_z, head_z, 0)
                    # Bottom & top shelf liners
                    _add_oriented_box(bm_niche, (ox, oy), (tx, ty), (nx, ny), u0, u1, v_lo, v_hi, sill_z, sill_z + lt, 0)
                    _add_oriented_box(bm_niche, (ox, oy), (tx, ty), (nx, ny), u0, u1, v_lo, v_hi, head_z - lt, head_z, 0)
                    _add_oriented_box(bm_niche, (ox, oy), (tx, ty), (nx, ny), u0, u0 + lt, v_lo, v_hi, sill_z + lt, head_z - lt, 0)
                    _add_oriented_box(bm_niche, (ox, oy), (tx, ty), (nx, ny), u1 - lt, u1, v_lo, v_hi, sill_z + lt, head_z - lt, 0)

                    _finalize_mesh_object(
                        f"MK_Niche_{story_tag}_{op_id}",
                        bm_niche,
                        [mat_niche],
                        col_openings,
                        "wall_niche",
                        story_idx,
                        {"mk_opening_id": op_id, "mk_wall_id": w_id},
                        uv_origin=Vector((ox, oy, z_floor)),
                        uv_tangent=(tx, ty),
                        bevel_mm=min(bevel_mm, 1.2),
                    )
                    if op.get("ledEnabled", True):
                        bm_nled = bmesh.new()
                        led_v = v_back + (0.025 if n_sign > 0 else -0.025)
                        _add_oriented_box(
                            bm_nled, (ox, oy), (tx, ty), (nx, ny),
                            u0 + 0.025, u1 - 0.025,
                            led_v - 0.007, led_v + 0.007,
                            head_z - lt - 0.012, head_z - lt, 0,
                        )
                        _finalize_mesh_object(
                            f"MK_NicheLED_{story_tag}_{op_id}",
                            bm_nled,
                            [mat_niche_led],
                            col_openings,
                            "cove_led",
                            story_idx,
                            {"mk_opening_id": op_id},
                        )
                        stats["led_strips"] += 1
                    stats["niches"] += 1
                    continue

                # Doorway / Sliding-door / Archway floor threshold infill (eliminates floor gaps & light leaks!)
                if door_trim.get("addThreshold", True) and op["sillCm"] <= 2 and kind in ("door", "sliding_door", "archway"):
                    bm_thr = bmesh.new()
                    _add_oriented_box(
                        bm_thr, (ox, oy), (tx, ty), (nx, ny),
                        u0, u1, -half_t - 0.002, half_t + 0.002,
                        z_floor - 0.025, z_floor + 0.002, 0,
                    )
                    _finalize_mesh_object(
                        f"MK_Threshold_{story_tag}_{op_id}",
                        bm_thr,
                        [mat_threshold],
                        col_floors,
                        "floor",
                        story_idx,
                        {"mk_opening_id": op_id, "mk_element": "threshold"},
                        uv_origin=Vector((ox, oy, z_floor)),
                        uv_tangent=(tx, ty),
                    )
                    stats["thresholds"] += 1

                if kind in ("door", "archway"):
                    fw = door_trim["frameWidthCm"] / 100.0
                    cw = door_trim["casingWidthCm"] / 100.0
                    cd = door_trim["casingDepthCm"] / 100.0
                    frame_half = half_t + 0.003

                    bm_frame = bmesh.new()
                    _add_oriented_box(bm_frame, (ox, oy), (tx, ty), (nx, ny), u0, u0 + fw, -frame_half, frame_half, sill_z, head_z, 0)
                    _add_oriented_box(bm_frame, (ox, oy), (tx, ty), (nx, ny), u1 - fw, u1, -frame_half, frame_half, sill_z, head_z, 0)
                    _add_oriented_box(bm_frame, (ox, oy), (tx, ty), (nx, ny), u0 + fw, u1 - fw, -frame_half, frame_half, head_z - fw, head_z, 0)

                    for side_sign in (-1.0, 1.0):
                        v_a = side_sign * frame_half
                        v_b = side_sign * (frame_half + cd)
                        v_lo, v_hi = min(v_a, v_b), max(v_a, v_b)
                        _add_oriented_box(bm_frame, (ox, oy), (tx, ty), (nx, ny), u0 - cw, u0 + 0.012, v_lo, v_hi, sill_z, head_z + cw, 0)
                        _add_oriented_box(bm_frame, (ox, oy), (tx, ty), (nx, ny), u1 - 0.012, u1 + cw, v_lo, v_hi, sill_z, head_z + cw, 0)
                        _add_oriented_box(bm_frame, (ox, oy), (tx, ty), (nx, ny), u0 + 0.012, u1 - 0.012, v_lo, v_hi, head_z - 0.012, head_z + cw, 0)

                    _finalize_mesh_object(
                        f"MK_DoorFrame_{story_tag}_{op_id}",
                        bm_frame,
                        [mat_door_frame],
                        col_openings,
                        "door_frame",
                        story_idx,
                        {"mk_opening_id": op_id, "mk_wall_id": w_id},
                        uv_origin=Vector((ox, oy, z_floor)),
                        uv_tangent=(tx, ty),
                        bevel_mm=min(bevel_mm, 1.5),
                    )

                    if kind == "door":
                        leaf_t = door_trim["leafThicknessCm"] / 100.0
                        leaf_w = max(0.30, op_w - 2.0 * fw - 0.006)
                        leaf_h = max(1.60, op_h - fw - 0.008)
                        hinge_side = op.get("hingeSide", "left")
                        swing_sign = -1.0 if op.get("swingSide") == "negative" else 1.0
                        open_rad = math.radians(float(op.get("openAngleDeg", 15.0)))

                        hinge_u = (u0 + fw + 0.003) if hinge_side == "left" else (u1 - fw - 0.003)
                        hinge_v = swing_sign * (half_t - leaf_t * 0.5)
                        hinge_world = Vector((
                            ox + tx * hinge_u + nx * hinge_v,
                            oy + ty * hinge_u + ny * hinge_v,
                            sill_z + 0.005,
                        ))

                        bm_leaf = bmesh.new()
                        x_dir = 1.0 if hinge_side == "left" else -1.0
                        x0 = 0.0 if x_dir > 0 else -leaf_w
                        x1 = leaf_w if x_dir > 0 else 0.0
                        _add_oriented_box(bm_leaf, (0.0, 0.0), (1.0, 0.0), (0.0, 1.0), x0, x1, -leaf_t / 2.0, leaf_t / 2.0, 0.0, leaf_h, 0)

                        hz = min(leaf_h - 0.15, door_trim["handleHeightCm"] / 100.0)
                        hx = (leaf_w - 0.075) if x_dir > 0 else -(leaf_w - 0.075)
                        for h_side in (-1.0, 1.0):
                            _add_oriented_box(
                                bm_leaf, (0.0, 0.0), (1.0, 0.0), (0.0, 1.0),
                                hx - 0.024, hx + 0.024,
                                min(h_side * leaf_t / 2.0, h_side * (leaf_t / 2.0 + 0.01)),
                                max(h_side * leaf_t / 2.0, h_side * (leaf_t / 2.0 + 0.01)),
                                hz - 0.024, hz + 0.024, 1,
                            )
                            stem_y0 = h_side * (leaf_t / 2.0 + 0.01)
                            stem_y1 = h_side * (leaf_t / 2.0 + 0.052)
                            _add_oriented_box(
                                bm_leaf, (0.0, 0.0), (1.0, 0.0), (0.0, 1.0),
                                hx - 0.01, hx + 0.01,
                                min(stem_y0, stem_y1), max(stem_y0, stem_y1),
                                hz - 0.01, hz + 0.01, 1,
                            )
                            bar_a = hx - 0.01 if x_dir > 0 else hx + 0.01
                            bar_b = hx - 0.125 if x_dir > 0 else hx + 0.125
                            bar_y0 = h_side * (leaf_t / 2.0 + 0.045)
                            bar_y1 = h_side * (leaf_t / 2.0 + 0.064)
                            _add_oriented_box(
                                bm_leaf, (0.0, 0.0), (1.0, 0.0), (0.0, 1.0),
                                min(bar_a, bar_b), max(bar_a, bar_b),
                                min(bar_y0, bar_y1), max(bar_y0, bar_y1),
                                hz - 0.009, hz + 0.009, 1,
                            )

                        leaf_mat = _resolve_material(op.get("materialId") or mats_cfg["doorLeafId"], tex_root, (0.38, 0.27, 0.19, 1.0), 0.42)
                        leaf_obj = _finalize_mesh_object(
                            f"MK_Door_{story_tag}_{op_id}",
                            bm_leaf,
                            [leaf_mat, mat_handle],
                            col_openings,
                            "door",
                            story_idx,
                            {
                                "mk_opening_id": op_id,
                                "mk_wall_id": w_id,
                                "mk_door_width_m": round(leaf_w, 4),
                                "mk_door_hinge_world": [round(hinge_world.x, 4), round(hinge_world.y, 4), round(hinge_world.z, 4)],
                                "mk_door_swing_dir": [round(nx * swing_sign, 4), round(ny * swing_sign, 4), 0.0],
                            },
                            bevel_mm=min(bevel_mm, 1.5),
                        )
                        wall_angle = math.atan2(ty, tx)
                        rot_sign = swing_sign if hinge_side == "left" else -swing_sign
                        leaf_obj.location = hinge_world
                        leaf_obj.rotation_euler = (0.0, 0.0, wall_angle + rot_sign * open_rad)
                        stats["doors"] += 1

                elif kind in ("window", "sliding_door"):
                    fw = win_trim["frameWidthCm"] / 100.0
                    panes = max(1, int(op.get("panes", 2)))
                    frame_d = min(t_m * 0.72, 0.11 if kind == "sliding_door" else 0.085)
                    half_fd = frame_d / 2.0

                    bm_win = bmesh.new()
                    bm_glass = bmesh.new()

                    _add_oriented_box(bm_win, (ox, oy), (tx, ty), (nx, ny), u0, u0 + fw, -half_fd, half_fd, sill_z, head_z, 0)
                    _add_oriented_box(bm_win, (ox, oy), (tx, ty), (nx, ny), u1 - fw, u1, -half_fd, half_fd, sill_z, head_z, 0)
                    _add_oriented_box(bm_win, (ox, oy), (tx, ty), (nx, ny), u0 + fw, u1 - fw, -half_fd, half_fd, sill_z, sill_z + fw, 0)
                    _add_oriented_box(bm_win, (ox, oy), (tx, ty), (nx, ny), u0 + fw, u1 - fw, -half_fd, half_fd, head_z - fw, head_z, 0)

                    clear_w = max(0.20, op_w - 2.0 * fw)
                    pane_w = clear_w / panes
                    sash_w = 0.042 if kind == "sliding_door" else 0.036

                    for pi in range(panes):
                        pu0 = u0 + fw + pi * pane_w
                        pu1 = pu0 + pane_w
                        v_off = ((pi % 2) - 0.5) * 0.026 if (kind == "sliding_door" and panes > 1) else 0.0
                        _add_oriented_box(bm_win, (ox, oy), (tx, ty), (nx, ny), pu0, pu0 + sash_w, v_off - 0.022, v_off + 0.022, sill_z + fw, head_z - fw, 0)
                        _add_oriented_box(bm_win, (ox, oy), (tx, ty), (nx, ny), pu1 - sash_w, pu1, v_off - 0.022, v_off + 0.022, sill_z + fw, head_z - fw, 0)
                        _add_oriented_box(bm_win, (ox, oy), (tx, ty), (nx, ny), pu0 + sash_w, pu1 - sash_w, v_off - 0.022, v_off + 0.022, sill_z + fw, sill_z + fw + sash_w, 0)
                        _add_oriented_box(bm_win, (ox, oy), (tx, ty), (nx, ny), pu0 + sash_w, pu1 - sash_w, v_off - 0.022, v_off + 0.022, head_z - fw - sash_w, head_z - fw, 0)

                        _add_oriented_box(
                            bm_glass, (ox, oy), (tx, ty), (nx, ny),
                            pu0 + sash_w - 0.004, pu1 - sash_w + 0.004,
                            v_off - 0.006, v_off + 0.006,
                            sill_z + fw + sash_w - 0.004, head_z - fw - sash_w + 0.004, 0,
                        )

                    _finalize_mesh_object(
                        f"MK_WindowFrame_{story_tag}_{op_id}",
                        bm_win,
                        [mat_win_frame],
                        col_openings,
                        "sliding_door" if kind == "sliding_door" else "window",
                        story_idx,
                        {"mk_opening_id": op_id, "mk_wall_id": w_id, "mk_panes": panes},
                        uv_origin=Vector((ox, oy, z_floor)),
                        uv_tangent=(tx, ty),
                        bevel_mm=min(bevel_mm, 1.2),
                    )
                    _finalize_mesh_object(
                        f"MK_WindowGlass_{story_tag}_{op_id}",
                        bm_glass,
                        [mat_glass],
                        col_openings,
                        "window_glass",
                        story_idx,
                        {"mk_opening_id": op_id, "mk_wall_id": w_id},
                        uv_origin=Vector((ox, oy, z_floor)),
                        uv_tangent=(tx, ty),
                    )

                    if kind == "window" and op["sillCm"] > 5:
                        sill_t = win_trim["sillThicknessCm"] / 100.0
                        in_pro = win_trim["interiorSillProtrusionCm"] / 100.0
                        out_pro = win_trim["exteriorSillProtrusionCm"] / 100.0
                        overhang = win_trim["sillOverhangCm"] / 100.0
                        v_in = inward_sign * (half_t + in_pro)
                        v_out = -inward_sign * (half_t + out_pro)

                        bm_sill = bmesh.new()
                        _add_oriented_box(
                            bm_sill, (ox, oy), (tx, ty), (nx, ny),
                            u0 - overhang, u1 + overhang,
                            min(v_in, v_out), max(v_in, v_out),
                            sill_z - sill_t, sill_z + 0.002, 0,
                        )
                        _finalize_mesh_object(
                            f"MK_WindowSill_{story_tag}_{op_id}",
                            bm_sill,
                            [mat_sill],
                            col_openings,
                            "window_sill",
                            story_idx,
                            {"mk_opening_id": op_id, "mk_wall_id": w_id},
                            uv_origin=Vector((ox, oy, z_floor)),
                            uv_tangent=(tx, ty),
                            bevel_mm=min(bevel_mm, 1.8),
                        )

                    if op.get("portalLight"):
                        light_data = bpy.data.lights.new(name=f"MK_Portal_{story_tag}_{op_id}", type="AREA")
                        light_data.shape = "RECTANGLE"
                        light_data.size = max(0.25, op_w - 0.08)
                        light_data.size_y = max(0.25, op_h - 0.08)
                        if hasattr(light_data, "is_portal"):
                            light_data.is_portal = True
                        light_obj = bpy.data.objects.new(f"MK_Portal_{story_tag}_{op_id}", light_data)
                        mid_u = (u0 + u1) * 0.5
                        light_obj.location = Vector((
                            ox + tx * mid_u + nx * inward_sign * (half_t + 0.02),
                            oy + ty * mid_u + ny * inward_sign * (half_t + 0.02),
                            (sill_z + head_z) * 0.5,
                        ))
                        inward_vec = Vector((nx * inward_sign, ny * inward_sign, 0.0)).normalized()
                        light_obj.rotation_euler = inward_vec.to_track_quat("-Z", "Y").to_euler()
                        _link_only_to(light_obj, col_cameras)
                        stats["portal_lights"] += 1

                    if kind == "sliding_door":
                        stats["sliding_doors"] += 1
                    else:
                        stats["windows"] += 1

        # C. BUILD STRUCTURAL COLUMNS (RECT OR CYLINDRICAL)
        for col_spec in story.get("columns", []):
            cid = col_spec["id"]
            cx = col_spec["xCm"] / 100.0
            cy = col_spec["yCm"] / 100.0
            cw = col_spec["widthCm"] / 100.0
            cd = col_spec["depthCm"] / 100.0
            ch = col_spec["heightCm"] / 100.0
            rot_r = math.radians(float(col_spec.get("rotationDeg", 0)))
            mat_col = _resolve_material(col_spec["materialId"], tex_root, (0.64, 0.63, 0.61, 1.0), 0.68)

            bm_col = bmesh.new()
            if col_spec.get("shape") == "round":
                bmesh.ops.create_cone(
                    bm_col,
                    cap_ends=True,
                    cap_tris=False,
                    segments=32,
                    radius1=cw * 0.5,
                    radius2=cw * 0.5,
                    depth=ch,
                    matrix=Matrix.Translation((cx, cy, z_floor + ch * 0.5)),
                )
            else:
                tx_c, ty_c = math.cos(rot_r), math.sin(rot_r)
                nx_c, ny_c = -ty_c, tx_c
                _add_oriented_box(
                    bm_col, (cx, cy), (tx_c, ty_c), (nx_c, ny_c),
                    -cw * 0.5, cw * 0.5, -cd * 0.5, cd * 0.5,
                    z_floor, z_floor + ch, 0,
                )
            _finalize_mesh_object(
                f"MK_Column_{story_tag}_{cid}",
                bm_col,
                [mat_col],
                col_walls,
                "wall",
                story_idx,
                {"mk_column_id": cid, "mk_element": "structural_column"},
                bevel_mm=bevel_mm,
            )
            stats["columns"] += 1

        # D. BUILD ROOMS: TRIANGULATED FLOORS/CEILINGS (CONCAVE & VOID-SAFE), BASEBOARDS, PELMETS, DROPPED CEILINGS & SPOTS
        for room in story["rooms"]:
            r_id = room["id"]
            mat_floor = _resolve_material(room["floorMaterialId"], tex_root, (0.76, 0.67, 0.55, 1.0), 0.38)
            mat_ceil = _resolve_material(room["ceilingMaterialId"], tex_root, (0.95, 0.95, 0.94, 1.0), 0.72)

            if room.get("floorTrianglesCm"):
                _build_triangulated_slab_mesh(
                    f"MK_Floor_{story_tag}_{r_id}",
                    room["floorTrianglesCm"],
                    z_floor - 0.025,
                    z_floor,
                    mat_floor,
                    col_floors,
                    "floor",
                    story_idx,
                    {"mk_room_id": r_id, "mk_room_name": room["name"], "mk_floor_top_z": round(z_floor, 4)},
                )
                stats["floors"] += 1

            if room.get("ceilingTrianglesCm"):
                _build_triangulated_slab_mesh(
                    f"MK_CeilingMain_{story_tag}_{r_id}",
                    room["ceilingTrianglesCm"],
                    z_floor + ceil_h,
                    z_floor + ceil_h + 0.03,
                    mat_ceil,
                    col_ceilings,
                    "ceiling",
                    story_idx,
                    {"mk_room_id": r_id, "mk_room_name": room["name"]},
                )
                stats["ceilings"] += 1

            # Auto-broken room perimeter baseboards (classic chamfered OR flush shadow-gap)
            if room["baseboardRuns"]:
                bm_bb = bmesh.new()
                bb_style = room["baseboardRuns"][0].get("style", "classic")
                bb_mat_id = room["baseboardRuns"][0]["materialId"]
                mat_bb = _resolve_material(bb_mat_id, tex_root, (0.94, 0.93, 0.91, 1.0), 0.34)
                bb_mats = [mat_bb, mat_shadow_gap] if bb_style == "shadow_gap" else [mat_bb]
                for run in room["baseboardRuns"]:
                    sx, sy = run["startCm"][0] / 100.0, run["startCm"][1] / 100.0
                    ex, ey = run["endCm"][0] / 100.0, run["endCm"][1] / 100.0
                    seg_len = math.hypot(ex - sx, ey - sy)
                    if seg_len < 0.04:
                        continue
                    rtx, rty = (ex - sx) / seg_len, (ey - sy) / seg_len
                    rnx, rny = run["inwardNormal"]
                    bh = run["heightCm"] / 100.0
                    bt = run["thicknessCm"] / 100.0
                    # Micro end trim eliminates inner-corner Z-fighting
                    trim_end = min(0.002, seg_len * 0.05)
                    if bb_style == "shadow_gap":
                        _add_oriented_box(bm_bb, (sx, sy), (rtx, rty), (rnx, rny), trim_end, seg_len - trim_end, 0.0, bt * 0.65, z_floor, z_floor + bh - 0.014, 0)
                        _add_oriented_box(bm_bb, (sx, sy), (rtx, rty), (rnx, rny), trim_end, seg_len - trim_end, 0.0, bt * 0.35, z_floor + bh - 0.014, z_floor + bh, 1)
                    else:
                        _add_oriented_box(bm_bb, (sx, sy), (rtx, rty), (rnx, rny), trim_end, seg_len - trim_end, 0.0, bt, z_floor, z_floor + bh - 0.008, 0)
                        _add_oriented_box(bm_bb, (sx, sy), (rtx, rty), (rnx, rny), trim_end, seg_len - trim_end, 0.0, bt * 0.72, z_floor + bh - 0.008, z_floor + bh, 0)

                _finalize_mesh_object(
                    f"MK_Baseboard_{story_tag}_{r_id}",
                    bm_bb,
                    bb_mats,
                    col_baseboards,
                    "baseboard",
                    story_idx,
                    {"mk_room_id": r_id, "mk_baseboard_style": bb_style},
                )
                stats["baseboards"] += len(room["baseboardRuns"])

            # Hidden Curtain Pelmets (Gizli Perde Havuzu)
            for pi, pel in enumerate(room["curtainPelmets"]):
                sx, sy = pel["startCm"][0] / 100.0, pel["startCm"][1] / 100.0
                ex, ey = pel["endCm"][0] / 100.0, pel["endCm"][1] / 100.0
                seg_len = math.hypot(ex - sx, ey - sy)
                if seg_len < 0.30:
                    continue
                ptx, pty = (ex - sx) / seg_len, (ey - sy) / seg_len
                pnx, pny = pel["inwardNormal"]
                p_depth = pel["depthCm"] / 100.0

                if pel.get("addRails"):
                    bm_rail = bmesh.new()
                    for track_v in (min(0.06, p_depth * 0.34), min(0.13, p_depth * 0.72)):
                        _add_oriented_box(
                            bm_rail, (sx, sy), (ptx, pty), (pnx, pny),
                            0.03, seg_len - 0.03,
                            track_v - 0.009, track_v + 0.009,
                            z_floor + ceil_h - 0.014, z_floor + ceil_h, 0,
                        )
                    _finalize_mesh_object(
                        f"MK_CurtainRail_{story_tag}_{r_id}_{pi + 1}",
                        bm_rail,
                        [mat_rail],
                        col_ceilings,
                        "curtain_pelmet",
                        story_idx,
                        {"mk_room_id": r_id, "mk_element": "curtain_rail"},
                    )

                if pel.get("addCurtainLed"):
                    bm_pled = bmesh.new()
                    led_v = max(0.02, p_depth - 0.025)
                    _add_oriented_box(
                        bm_pled, (sx, sy), (ptx, pty), (pnx, pny),
                        0.06, seg_len - 0.06,
                        led_v - 0.008, led_v + 0.008,
                        z_floor + ceil_h - 0.022, z_floor + ceil_h - 0.010, 0,
                    )
                    _finalize_mesh_object(
                        f"MK_CurtainPelmetLED_{story_tag}_{r_id}_{pi + 1}",
                        bm_pled,
                        [mat_led],
                        col_ceilings,
                        "cove_led",
                        story_idx,
                        {"mk_room_id": r_id, "mk_led_kelvin": defaults["droppedCeiling"]["ledKelvin"]},
                    )
                    stats["led_strips"] += 1
                stats["pelmets"] += 1

            # Dropped Gypsum Ceiling Band + 3000K LED Cove + Recessed Downlights (Spotlar)
            dc = room.get("droppedCeiling")
            if dc is not None:
                outer_m = [(p[0] / 100.0, p[1] / 100.0) for p in dc["outerPolyCm"]]
                inner_m = [(p[0] / 100.0, p[1] / 100.0) for p in dc["innerPolyCm"]]
                drop_m = dc["dropCm"] / 100.0
                lip_m = dc["coveLipCm"] / 100.0
                z_band_bot = z_floor + ceil_h - drop_m
                z_band_top = z_floor + ceil_h

                _build_dropped_ceiling_band_mesh(
                    f"MK_DroppedCeiling_{story_tag}_{r_id}",
                    outer_m,
                    inner_m,
                    z_band_bot,
                    z_band_top,
                    lip_m,
                    0.048,
                    mat_ceil,
                    col_ceilings,
                    story_idx,
                    r_id,
                    bevel_mm=min(bevel_mm, 1.2),
                )
                stats["ceilings"] += 1

                if dc.get("ledEnabled"):
                    bm_led = bmesh.new()
                    n_in = len(inner_m)
                    for i in range(n_in):
                        j = (i + 1) % n_in
                        a, b = inner_m[i], inner_m[j]
                        seg_len = math.hypot(b[0] - a[0], b[1] - a[1])
                        if seg_len < 0.08:
                            continue
                        ltx, lty = (b[0] - a[0]) / seg_len, (b[1] - a[1]) / seg_len
                        lnx, lny = -lty, ltx
                        _add_oriented_box(
                            bm_led, a, (ltx, lty), (lnx, lny),
                            0.015, seg_len - 0.015,
                            0.008, 0.026,
                            z_band_bot + 0.022, z_band_bot + 0.036, 0,
                        )
                    _finalize_mesh_object(
                        f"MK_CoveLED_3000K_{story_tag}_{r_id}",
                        bm_led,
                        [mat_led],
                        col_ceilings,
                        "cove_led",
                        story_idx,
                        {"mk_room_id": r_id, "mk_led_kelvin": int(dc["ledKelvin"])},
                    )
                    stats["led_strips"] += 1

                # Recessed 3000K Architectural Spot Downlights along the dropped ceiling soffit
                spot_positions = dc.get("spotPositionsCm") or []
                if spot_positions:
                    bm_spots = bmesh.new()
                    spot_power = float(dc.get("spotPowerW", 9.0))
                    rgb = data["ledRgb"]
                    for sp_i, sp in enumerate(spot_positions):
                        spx, spy = sp[0] / 100.0, sp[1] / 100.0
                        bmesh.ops.create_cone(
                            bm_spots,
                            cap_ends=True,
                            cap_tris=False,
                            segments=16,
                            radius1=0.044,
                            radius2=0.044,
                            depth=0.008,
                            matrix=Matrix.Translation((spx, spy, z_band_bot - 0.002)),
                        )
                        sp_data = bpy.data.lights.new(name=f"MK_Spot_{story_tag}_{r_id}_{sp_i + 1}", type="SPOT")
                        sp_data.energy = spot_power
                        sp_data.color = (rgb[0], rgb[1], rgb[2])
                        sp_data.spot_size = math.radians(68.0)
                        sp_data.spot_blend = 0.45
                        sp_data.shadow_soft_size = 0.04
                        sp_obj = bpy.data.objects.new(f"MK_Spot_{story_tag}_{r_id}_{sp_i + 1}", sp_data)
                        sp_obj.location = Vector((spx, spy, z_band_bot - 0.015))
                        sp_obj.rotation_euler = (0.0, 0.0, 0.0)
                        _link_only_to(sp_obj, col_ceilings)
                        stats["spot_lights"] += 1
                    _finalize_mesh_object(
                        f"MK_SpotFixtures_{story_tag}_{r_id}",
                        bm_spots,
                        [mat_spot_trim],
                        col_ceilings,
                        "ceiling",
                        story_idx,
                        {"mk_room_id": r_id, "mk_element": "recessed_spot_trims"},
                    )

            all_rooms_report.append({
                "id": r_id,
                "story_index": story_idx,
                "name": room["name"],
                "area_m2": room["areaM2"],
                "center_xyz_m": [
                    round(room["centroidCm"][0] / 100.0, 3),
                    round(room["centroidCm"][1] / 100.0, 3),
                    round(z_floor, 3),
                ],
            })

        # E. EXTERIOR BALCONIES / TERRACES + GLASS OR METAL BALUSTRADES
        for balc in story.get("balconies", []):
            bid = balc["id"]
            step_m = balc["stepDownCm"] / 100.0
            mat_balc = _resolve_material(balc["floorMaterialId"], tex_root, (0.76, 0.74, 0.70, 1.0), 0.58)
            _build_triangulated_slab_mesh(
                f"MK_BalconySlab_{story_tag}_{bid}",
                balc["trianglesCm"],
                z_floor - slab_t,
                z_floor - step_m,
                mat_balc,
                col_floors,
                "floor",
                story_idx,
                {"mk_balcony_id": bid, "mk_element": "balcony_slab"},
                bevel_mm=bevel_mm,
            )

            r_style = balc.get("railingStyle", "glass")
            r_h = balc.get("railingHeightCm", 105) / 100.0
            z_base = z_floor - step_m
            bm_rframe = bmesh.new()
            bm_rglass = bmesh.new()
            for edge in balc.get("railingEdges", []):
                sx, sy = edge["startCm"][0] / 100.0, edge["startCm"][1] / 100.0
                ex, ey = edge["endCm"][0] / 100.0, edge["endCm"][1] / 100.0
                elen = math.hypot(ex - sx, ey - sy)
                if elen < 0.25:
                    continue
                etx, ety = (ex - sx) / elen, (ey - sy) / elen
                enx, eny = edge["outwardNormal"]
                if r_style == "parapet":
                    _add_oriented_box(bm_rframe, (sx, sy), (etx, ety), (enx, eny), 0.0, elen, -0.14, 0.0, z_base, z_base + r_h, 0)
                else:
                    # Base aluminum shoe + top slim handrail
                    _add_oriented_box(bm_rframe, (sx, sy), (etx, ety), (enx, eny), 0.0, elen, -0.055, -0.005, z_base, z_base + 0.075, 0)
                    _add_oriented_box(bm_rframe, (sx, sy), (etx, ety), (enx, eny), 0.0, elen, -0.048, -0.012, z_base + r_h - 0.036, z_base + r_h, 0)
                    if r_style == "glass":
                        _add_oriented_box(bm_rglass, (sx, sy), (etx, ety), (enx, eny), 0.02, elen - 0.02, -0.036, -0.024, z_base + 0.07, z_base + r_h - 0.034, 0)
                    else:
                        # Vertical anthracite pickets every 12 cm
                        p_count = max(2, int(elen / 0.12))
                        for pk in range(p_count + 1):
                            pu = (elen * pk) / p_count
                            _add_oriented_box(bm_rframe, (sx, sy), (etx, ety), (enx, eny), pu - 0.009, pu + 0.009, -0.04, -0.02, z_base + 0.07, z_base + r_h - 0.036, 0)

            _finalize_mesh_object(
                f"MK_BalconyRailing_{story_tag}_{bid}",
                bm_rframe,
                [mat_struct_concrete if r_style == "parapet" else mat_win_frame],
                col_floors,
                "railing",
                story_idx,
                {"mk_balcony_id": bid},
                bevel_mm=min(bevel_mm, 1.2),
            )
            if len(bm_rglass.verts) > 0:
                _finalize_mesh_object(
                    f"MK_BalconyGlass_{story_tag}_{bid}",
                    bm_rglass,
                    [mat_glass],
                    col_floors,
                    "window_glass",
                    story_idx,
                    {"mk_balcony_id": bid},
                )
            else:
                bm_rglass.free()
            stats["balconies"] += 1

        # F. PARAMETRIC STAIRCASES (STRAIGHT / L-SHAPED / U-SHAPED + GLASS/METAL BALUSTRADE)
        for st in story.get("stairs", []):
            stid = st["id"]
            mat_tread = _resolve_material(st["treadMaterialId"], tex_root, (0.58, 0.44, 0.31, 1.0), 0.36)
            bm_treads = bmesh.new()
            bm_stringer = bmesh.new()
            bm_sglass = bmesh.new()
            for step in st["steps"]:
                scx, scy = step["centerCm"][0] / 100.0, step["centerCm"][1] / 100.0
                stx, sty = step["tangent"]
                snx, sny = step["normal"]
                sw = step["widthCm"] / 100.0
                sd = step["treadDepthCm"] / 100.0
                z_top_s = z_floor + step["zTopCm"] / 100.0
                tread_t = 0.055 if not step["isLanding"] else 0.14
                # Floating timber/marble tread
                _add_oriented_box(
                    bm_treads, (scx, scy), (stx, sty), (snx, sny),
                    -sd * 0.5, sd * 0.5 + 0.02,
                    -sw * 0.5, sw * 0.5,
                    z_top_s - tread_t, z_top_s, 0,
                )
                # Central steel/concrete spine stringer beneath each step
                _add_oriented_box(
                    bm_stringer, (scx, scy), (stx, sty), (snx, sny),
                    -sd * 0.52, sd * 0.52,
                    -0.09, 0.09,
                    max(z_floor, z_top_s - tread_t - 0.18), z_top_s - tread_t, 0,
                )
                if st.get("railingStyle", "glass") != "none":
                    rail_v = sw * 0.5 - 0.025
                    if st.get("railingStyle") == "glass":
                        _add_oriented_box(
                            bm_sglass, (scx, scy), (stx, sty), (snx, sny),
                            -sd * 0.5, sd * 0.5,
                            rail_v - 0.006, rail_v + 0.006,
                            z_top_s, z_top_s + 0.96, 0,
                        )
                    _add_oriented_box(
                        bm_stringer, (scx, scy), (stx, sty), (snx, sny),
                        -sd * 0.5, sd * 0.5,
                        rail_v - 0.018, rail_v + 0.018,
                        z_top_s + 0.96, z_top_s + 1.00, 0,
                    )

            _finalize_mesh_object(
                f"MK_StairTreads_{story_tag}_{stid}",
                bm_treads,
                [mat_tread],
                col_stairs,
                "stair",
                story_idx,
                {"mk_stair_id": stid, "mk_step_count": st["stepCount"]},
                bevel_mm=min(bevel_mm, 1.5),
            )
            _finalize_mesh_object(
                f"MK_StairSpine_{story_tag}_{stid}",
                bm_stringer,
                [mat_win_frame],
                col_stairs,
                "stair",
                story_idx,
                {"mk_stair_id": stid},
            )
            if len(bm_sglass.verts) > 0:
                _finalize_mesh_object(
                    f"MK_StairGlass_{story_tag}_{stid}",
                    bm_sglass,
                    [mat_glass],
                    col_stairs,
                    "railing",
                    story_idx,
                    {"mk_stair_id": stid},
                )
            else:
                bm_sglass.free()
            stats["stairs"] += 1

        # G. TOP-STORY FLAT ARCHITECTURAL ROOF SLAB + PARAPET WALL + COPING (EXTERIOR COMPLETENESS!)
        if s_idx_arr == len(stories) - 1 and roof_cfg.get("enabled") and story.get("structuralSlabPolyCm"):
            z_roof = z_floor + ceil_h + slab_t
            p_h = roof_cfg["parapetHeightCm"] / 100.0
            p_t = roof_cfg["parapetThicknessCm"] / 100.0
            c_ov = roof_cfg["copingOverhangCm"] / 100.0
            mat_roof = _resolve_material(roof_cfg.get("roofMaterialId", "tr-pbr-brut-mimari-beton"), tex_root, (0.56, 0.56, 0.55, 1.0), 0.78)
            mat_coping = _resolve_material(roof_cfg.get("copingMaterialId", mats_cfg["sillId"]), tex_root, (0.89, 0.88, 0.85, 1.0), 0.24)
            mat_ext = _resolve_material(mats_cfg["exteriorWallId"], tex_root, (0.86, 0.84, 0.80, 1.0), 0.70)

            # Complete flat roof deck slab above top story
            if story.get("structuralSlabTrianglesCm"):
                _build_triangulated_slab_mesh(
                    f"MK_RoofDeck_{proj_name}",
                    story["structuralSlabTrianglesCm"],
                    z_floor + ceil_h + 0.03,
                    z_roof,
                    mat_roof,
                    col_ceilings,
                    "ceiling",
                    story_idx,
                    {"mk_element": "roof_deck"},
                )

            r_poly = [(p[0] / 100.0, p[1] / 100.0) for p in story["structuralSlabPolyCm"]]
            bm_para = bmesh.new()
            bm_cope = bmesh.new()
            rn = len(r_poly)
            for i in range(rn):
                a = r_poly[i]
                b = r_poly[(i + 1) % rn]
                elen = math.hypot(b[0] - a[0], b[1] - a[1])
                if elen < 0.15:
                    continue
                etx, ety = (b[0] - a[0]) / elen, (b[1] - a[1]) / elen
                # Inward normal for CCW outer footprint
                enx, eny = -ety, etx
                _add_oriented_box(bm_para, a, (etx, ety), (enx, eny), 0.0, elen, 0.0, p_t, z_roof, z_roof + p_h, 0)
                _add_oriented_box(bm_cope, a, (etx, ety), (enx, eny), -c_ov, elen + c_ov, -c_ov, p_t + c_ov, z_roof + p_h, z_roof + p_h + 0.055, 0)

            _finalize_mesh_object(
                f"MK_RoofParapet_{proj_name}",
                bm_para,
                [mat_ext],
                col_ceilings,
                "wall",
                story_idx,
                {"mk_element": "roof_parapet"},
                bevel_mm=bevel_mm,
            )
            _finalize_mesh_object(
                f"MK_RoofCoping_{proj_name}",
                bm_cope,
                [mat_coping],
                col_ceilings,
                "ceiling",
                story_idx,
                {"mk_element": "roof_coping"},
                bevel_mm=min(bevel_mm, 1.5),
            )
            stats["roof_parapet"] = 1

    # H. SMART 2-POINT ARCHITECTURAL CAMERAS (PER-ROOM INTERIOR + 3/4 EXTERIOR HERO)
    first_cam = None
    for cam_spec in data.get("cameras", []):
        cam_loc = Vector([v / 100.0 for v in cam_spec["locationCm"]])
        cam_tgt = Vector([v / 100.0 for v in cam_spec["targetCm"]])
        cam_data = bpy.data.cameras.new(name=cam_spec["id"])
        cam_data.lens = float(cam_spec.get("lensMm", 24.0))
        cam_data.sensor_width = 36.0
        cam_data.clip_start = 0.05
        cam_data.clip_end = 500.0
        cam_obj = bpy.data.objects.new(cam_spec["id"], cam_data)
        cam_obj.location = cam_loc
        if cam_spec.get("kind") == "exterior":
            direction = (cam_tgt - cam_loc).normalized()
            cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        else:
            # Strict level 90-deg X pitch for crisp 2-point architectural verticals
            horiz = Vector((cam_tgt.x - cam_loc.x, cam_tgt.y - cam_loc.y, 0.0))
            yaw = math.atan2(horiz.y, horiz.x) - math.pi / 2.0
            cam_obj.rotation_euler = (math.pi / 2.0, 0.0, yaw)
        cam_obj["mk_role"] = "camera"
        cam_obj["mk_camera_kind"] = cam_spec.get("kind", "interior")
        cam_obj["mk_floor_level"] = int(cam_spec.get("storyIndex", 0))
        _link_only_to(cam_obj, col_cameras)
        if first_cam is None:
            first_cam = cam_obj
        stats["cameras"] += 1

    if first_cam is not None:
        scene.camera = first_cam

    # I. BLENDER 5.3 AGX + MULTIPLE_SCATTERING SKY BASELINE
    if defaults.get("configureSunSky", True):
        _configure_physical_sky_world(scene)
    try:
        scene.view_settings.view_transform = "AgX"
    except Exception:
        pass

    report = {
        "schema_version": "2.0",
        "engine": "MimarKatalog Floorplan Shell Compiler v2.0",
        "blender_version": ".".join(str(x) for x in bpy.app.version),
        "project_name": proj_name,
        "collection": root_col_name,
        "stats": stats,
        "rooms": all_rooms_report,
    }
    print("${SHELL_BUILD_JSON_START}")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    print("${SHELL_BUILD_JSON_END}")
    return report


if __name__ == "__main__":
    build_architectural_shell()
`;
}
