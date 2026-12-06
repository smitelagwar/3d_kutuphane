import {
  DEFAULT_PBR_TUNING,
  TURKISH_PBR_MATERIALS,
  buildBlenderHelpersSnippet,
  buildSingleMaterialFunctionCode,
  type PbrMaterialAsset,
} from './pbrMaterialLibrary.ts';
import {
  APARTMENT_BUILD_JSON_END,
  APARTMENT_BUILD_JSON_START,
  type CompiledApartmentBuilding,
} from './apartmentTypes.ts';

const PBR_BY_ID = new Map<string, PbrMaterialAsset>(
  TURKISH_PBR_MATERIALS.map((m) => [m.id, m]),
);

export function generateBlender53ApartmentScript(compiled: CompiledApartmentBuilding): string {
  const pbrTuning = {
    ...DEFAULT_PBR_TUNING,
    resolution: compiled.config.pbrResolution,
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

  const payload = {
    projectName: compiled.projectName,
    config: compiled.config,
    palette: compiled.palette,
    levels: compiled.levels,
    core: compiled.core,
    typicalSlabPiecesCm: compiled.typicalSlabPiecesCm,
    groundSlabPiecesCm: compiled.groundSlabPiecesCm,
    slabCutoutRectsCm: compiled.slabCutoutRectsCm,
    columns: compiled.columns,
    typicalRooms: compiled.typicalRooms,
    typicalInteriorWalls: compiled.typicalInteriorWalls,
    groundRooms: compiled.groundRooms,
    balconies: compiled.balconies,
    acPockets: compiled.acPockets,
    typicalWindows: compiled.typicalWindows,
    groundOpenings: compiled.groundOpenings,
    basementOpenings: compiled.basementOpenings,
    parkingRamp: compiled.parkingRamp,
    canopy: compiled.canopy,
    roof: compiled.roof,
    cameras: compiled.cameras,
    aiFurnishingManifest: compiled.aiFurnishingManifest,
    spatialIntegrity: compiled.spatialIntegrity,
    metrics: compiled.metrics,
  };
  const payloadJsonLiteral = JSON.stringify(payload);

  return `# ==============================================================================
# MimarKatalog — Çok Katlı Türk Apartmanı Üreticisi v2.0 (Blender 5.3 · Python 3.13)
# Uyumluluk : Blender 5.0–5.3+ (4.2+ Geriye Uyumlu · Zero-Boolean · 1:1 Metrik)
# Proje     : ${compiled.projectName}
# Kurgu     : ${compiled.config.buildingConfiguration} · Nizam: ${compiled.config.parcelOrder} · Işık: ${compiled.config.lightingMood}
# Daireler  : ${compiled.metrics.totalUnits} Daire (${compiled.config.unitType}) · ${compiled.metrics.totalShops} Dükkan · ${compiled.metrics.grossBuildingAreaM2} m² Brüt · ${compiled.metrics.aboveGroundHeightM} m Yükseklik
# Özellikler: İdempotent temiz yeniden kurulum, asansör+merdiven döşeme boşlukları,
#             geçilebilir iç bölme kapıları + çelik daire kapıları, örnek kat süpürgelik/perde havuzu/LED,
#             4 cephe derz kaplama (sağır yan duvar uyumlu), eğimli bodrum otopark rampası + kuranglez,
#             opsiyonel Çekme Teras Katı, 6 mimari kamera + opsiyonel 8 sn video kamera turu.
# ==============================================================================
import json
import math
import os
import tempfile
import urllib.request
import bpy
import bmesh
from mathutils import Matrix, Vector

APT_SPEC = json.loads(r'''${payloadJsonLiteral}''')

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


def _purge_collection_tree(col_name):
    """Idempotent cleanup: removes previous apartment build cleanly so AI iterations never create duplicate Z-fighting."""
    root = bpy.data.collections.get(col_name)
    if root is None:
        return

    def _collect_recursive(col, objs, cols):
        for o in list(col.objects):
            objs.append(o)
        for ch in list(col.children):
            _collect_recursive(ch, objs, cols)
            cols.append(ch)

    objs_to_rm = []
    cols_to_rm = []
    _collect_recursive(root, objs_to_rm, cols_to_rm)
    for o in objs_to_rm:
        data = getattr(o, "data", None)
        try:
            bpy.data.objects.remove(o, do_unlink=True)
        except Exception:
            pass
        if data is not None and getattr(data, "users", 1) == 0:
            try:
                if isinstance(data, bpy.types.Mesh):
                    bpy.data.meshes.remove(data)
                elif isinstance(data, bpy.types.Camera):
                    bpy.data.cameras.remove(data)
                elif isinstance(data, bpy.types.Light):
                    bpy.data.lights.remove(data)
            except Exception:
                pass
    for c in cols_to_rm:
        try:
            bpy.data.collections.remove(c)
        except Exception:
            pass
    try:
        bpy.data.collections.remove(root)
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
    elif parent is not None and col.name not in [c.name for c in parent.children]:
        parent.children.link(col)
    return col


def _link_obj(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


def _set_role(obj, role, story_idx=0):
    obj["mk_role"] = role
    obj["mk_story"] = int(story_idx)
    obj["mk_generated_by"] = "mimarkatalog_apartment_builder_v2"
    return obj


def _new_mat(name):
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name=name)
        if bpy.app.version < (5, 0, 0):
            mat.use_nodes = True
    return mat


def _get_pbr_material(mat_id):
    if mat_id in _MATERIAL_CACHE:
        return _MATERIAL_CACHE[mat_id]
    builder = PBR_BUILDERS.get(mat_id)
    if builder is not None:
        try:
            mat = builder()
            if mat is not None:
                _MATERIAL_CACHE[mat_id] = mat
                return mat
        except Exception as exc:
            print(f"[MimarKatalog] PBR uyarısı ({mat_id}): {exc}")
    mat = _new_mat(f"MK_Apt_Fallback_{mat_id}")
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.78, 0.76, 0.72, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.65
    _MATERIAL_CACHE[mat_id] = mat
    return mat


def _get_arch_glass_material(smoked=False):
    key = "__arch_glass_smoked__" if smoked else "__arch_glass_clear__"
    if key in _MATERIAL_CACHE:
        return _MATERIAL_CACHE[key]
    mat = _new_mat("MK_Apt_LowE_Smoked_Glass" if smoked else "MK_Apt_LowE_Glass")
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (0.26, 0.32, 0.36, 1.0) if smoked else (0.86, 0.93, 0.96, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.03
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = 1.52
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = 0.78 if smoked else 0.90
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = 0.42 if smoked else 0.24
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    _MATERIAL_CACHE[key] = mat
    return mat


def _get_emissive_material(name, rgb=(1.0, 0.72, 0.42), strength=14.0):
    key = f"__emit_{name}_{strength}__"
    if key in _MATERIAL_CACHE:
        return _MATERIAL_CACHE[key]
    mat = _new_mat(name)
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Color"].default_value = (rgb[0], rgb[1], rgb[2], 1.0)
    emit.inputs["Strength"].default_value = float(strength)
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    _MATERIAL_CACHE[key] = mat
    return mat


def _get_simple_pbr(name, rgba=(0.15, 0.16, 0.18, 1.0), rough=0.45, metal=0.0):
    if name in _MATERIAL_CACHE:
        return _MATERIAL_CACHE[name]
    mat = _new_mat(name)
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = rough
        if "Metallic" in bsdf.inputs:
            bsdf.inputs["Metallic"].default_value = metal
    _MATERIAL_CACHE[name] = mat
    return mat


def _apply_world_box_uv(bm, uv_scale=1.0):
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * uv_scale, co.y * uv_scale
            elif ax >= ay:
                u, v = co.y * uv_scale, co.z * uv_scale
            else:
                u, v = co.x * uv_scale, co.z * uv_scale
            loop[uv_layer].uv = (u, v)


def _add_box_to_bm(bm, x0, y0, z0, x1, y1, z1, mat_idx=0):
    if x1 - x0 < 1e-4 or y1 - y0 < 1e-4 or z1 - z0 < 1e-4:
        return
    v0 = bm.verts.new((x0, y0, z0))
    v1 = bm.verts.new((x1, y0, z0))
    v2 = bm.verts.new((x1, y1, z0))
    v3 = bm.verts.new((x0, y1, z0))
    v4 = bm.verts.new((x0, y0, z1))
    v5 = bm.verts.new((x1, y0, z1))
    v6 = bm.verts.new((x1, y1, z1))
    v7 = bm.verts.new((x0, y1, z1))
    faces = [
        (v0, v3, v2, v1),
        (v4, v5, v6, v7),
        (v0, v1, v5, v4),
        (v2, v3, v7, v6),
        (v1, v2, v6, v5),
        (v3, v0, v4, v7),
    ]
    for verts in faces:
        try:
            f = bm.faces.new(verts)
            f.material_index = mat_idx
        except ValueError:
            pass


def _add_sloped_ramp_prism(bm, p0, p1, p2, p3, thickness=0.22, mat_idx=0):
    """Creates a clean inclined concrete ramp slab between top-quad (p0,p1,p2,p3) and bottom offset."""
    t_verts = [bm.verts.new(p) for p in (p0, p1, p2, p3)]
    b_verts = [bm.verts.new((p[0], p[1], p[2] - thickness)) for p in (p0, p1, p2, p3)]
    faces = [
        (t_verts[0], t_verts[1], t_verts[2], t_verts[3]),
        (b_verts[3], b_verts[2], b_verts[1], b_verts[0]),
        (b_verts[0], b_verts[1], t_verts[1], t_verts[0]),
        (b_verts[1], b_verts[2], t_verts[2], t_verts[1]),
        (b_verts[2], b_verts[3], t_verts[3], t_verts[2]),
        (b_verts[3], b_verts[0], t_verts[0], t_verts[3]),
    ]
    for verts in faces:
        try:
            f = bm.faces.new(verts)
            f.material_index = mat_idx
        except ValueError:
            pass


def _finalize_bm_object(bm, name, col, materials, role="architecture", story_idx=0, bevel_mm=0.0):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    _apply_world_box_uv(bm, uv_scale=1.0)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for m in materials:
        mesh.materials.append(m)
    obj = bpy.data.objects.new(name, mesh)
    _link_obj(obj, col)
    _set_role(obj, role, story_idx)
    if bevel_mm > 0.05:
        mod = obj.modifiers.new(name="MK_ArchBevel", type="BEVEL")
        mod.width = bevel_mm / 1000.0
        mod.segments = 2
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(32.0)
        mod.harden_normals = False
    return obj


def _cm(v):
    return float(v) / 100.0


def _build_segmented_wall_boxes(bm, facade, span_start, span_end, fixed_coord, thickness, z0, z1, openings, mat_idx=0):
    """Zero-Boolean architectural facade wall builder: creates exact pier, spandrel & lintel boxes around openings."""
    wall_h = z1 - z0
    if wall_h <= 0.01 or span_end - span_start <= 0.01:
        return

    clean_ops = []
    for op in openings:
        a = max(span_start + 0.04, op["a"])
        b = min(span_end - 0.04, op["b"])
        oz0 = max(z0, z0 + op["sill"])
        oz1 = min(z1 - 0.04, oz0 + op["h"])
        if b - a > 0.15 and oz1 - oz0 > 0.15:
            clean_ops.append((a, b, oz0, oz1))
    clean_ops.sort(key=lambda t: t[0])

    def _emit_segment(u0, u1, sz0, sz1):
        if u1 - u0 < 0.005 or sz1 - sz0 < 0.005:
            return
        if facade == "front":
            _add_box_to_bm(bm, u0, fixed_coord, sz0, u1, fixed_coord + thickness, sz1, mat_idx)
        elif facade == "back":
            _add_box_to_bm(bm, u0, fixed_coord - thickness, sz0, u1, fixed_coord, sz1, mat_idx)
        elif facade == "left":
            _add_box_to_bm(bm, fixed_coord, u0, sz0, fixed_coord + thickness, u1, sz1, mat_idx)
        elif facade == "right":
            _add_box_to_bm(bm, fixed_coord - thickness, u0, sz0, fixed_coord, u1, sz1, mat_idx)

    cursor = span_start
    for (a, b, oz0, oz1) in clean_ops:
        if a > cursor + 0.005:
            _emit_segment(cursor, a, z0, z1)
        if oz0 > z0 + 0.005:
            _emit_segment(a, b, z0, oz0)
        if z1 > oz1 + 0.005:
            _emit_segment(a, b, oz1, z1)
        cursor = max(cursor, b)
    if cursor < span_end - 0.005:
        _emit_segment(cursor, span_end, z0, z1)


def _add_window_assembly(bm_frame, bm_glass, bm_sill, facade, u0, u1, fixed_coord, wall_t, z0, z1, panes=2, is_door=False, has_french_rail=False, bm_rail=None, bm_rail_glass=None):
    w = u1 - u0
    h = z1 - z0
    if w < 0.2 or h < 0.2:
        return
    fw = 0.055
    fd = min(wall_t * 0.65, 0.12)

    def _box(bm, a0, a1, d0, d1, hz0, hz1, midx=0):
        if facade == "front":
            _add_box_to_bm(bm, a0, fixed_coord + d0, hz0, a1, fixed_coord + d1, hz1, midx)
        elif facade == "back":
            _add_box_to_bm(bm, a0, fixed_coord - d1, hz0, a1, fixed_coord - d0, hz1, midx)
        elif facade == "left":
            _add_box_to_bm(bm, fixed_coord + d0, a0, hz0, fixed_coord + d1, a1, hz1, midx)
        elif facade == "right":
            _add_box_to_bm(bm, fixed_coord - d1, a0, hz0, fixed_coord - d0, a1, hz1, midx)

    inset = 0.06
    _box(bm_frame, u0, u0 + fw, inset, inset + fd, z0, z1)
    _box(bm_frame, u1 - fw, u1, inset, inset + fd, z0, z1)
    _box(bm_frame, u0 + fw, u1 - fw, inset, inset + fd, z1 - fw, z1)
    _box(bm_frame, u0 + fw, u1 - fw, inset, inset + fd, z0, z0 + fw)

    # Recessed upper shutter/box header profile
    _box(bm_frame, u0 + 0.01, u1 - 0.01, 0.01, inset + 0.02, z1 - 0.06, z1)

    panes = max(1, int(panes))
    for i in range(1, panes):
        mx = u0 + (w * i) / panes
        _box(bm_frame, mx - 0.022, mx + 0.022, inset + 0.01, inset + fd - 0.01, z0 + fw, z1 - fw)

    g_mid = inset + fd * 0.5
    _box(bm_glass, u0 + fw, u1 - fw, g_mid - 0.012, g_mid + 0.012, z0 + fw, z1 - fw)

    if not is_door and bm_sill is not None:
        _box(bm_sill, u0 - 0.03, u1 + 0.03, -0.045, wall_t + 0.02, z0 - 0.032, z0)

    if has_french_rail and bm_rail is not None and bm_rail_glass is not None:
        rail_h = 1.05
        _box(bm_rail, u0 - 0.02, u1 + 0.02, -0.09, -0.04, z0 + rail_h - 0.045, z0 + rail_h)
        _box(bm_rail, u0 - 0.02, u0 + 0.03, -0.09, -0.04, z0, z0 + rail_h)
        _box(bm_rail, u1 - 0.03, u1 + 0.02, -0.09, -0.04, z0, z0 + rail_h)
        _box(bm_rail_glass, u0 + 0.03, u1 - 0.03, -0.072, -0.056, z0 + 0.04, z0 + rail_h - 0.045)


def _add_ac_louver_pocket(bm_frame, bm_unit, facade, u0, u1, fixed_coord, z_sill, h, depth, louvers=9):
    """Recessed architectural AC outdoor unit pocket with powder-coated aluminum louvers hiding the condenser unit."""
    def _box(bm, a0, a1, d0, d1, hz0, hz1):
        if facade == "front":
            _add_box_to_bm(bm, a0, fixed_coord + d0, hz0, a1, fixed_coord + d1, hz1)
        elif facade == "back":
            _add_box_to_bm(bm, a0, fixed_coord - d1, hz0, a1, fixed_coord - d0, hz1)
        elif facade == "left":
            _add_box_to_bm(bm, fixed_coord + d0, a0, hz0, fixed_coord + d1, a1, hz1)
        elif facade == "right":
            _add_box_to_bm(bm, fixed_coord - d1, a0, hz0, fixed_coord - d0, a1, hz1)

    ft = 0.045
    _box(bm_frame, u0, u0 + ft, -0.02, depth, z_sill, z_sill + h)
    _box(bm_frame, u1 - ft, u1, -0.02, depth, z_sill, z_sill + h)
    _box(bm_frame, u0, u1, -0.02, depth, z_sill, z_sill + ft)
    _box(bm_frame, u0, u1, -0.02, depth, z_sill + h - ft, z_sill + h)
    _box(bm_frame, u0, u1, depth - 0.04, depth, z_sill, z_sill + h)
    _box(bm_unit, u0 + 0.10, u1 - 0.10, 0.14, depth - 0.08, z_sill + 0.08, z_sill + h * 0.72)

    count = max(5, int(louvers))
    step = (h - 2 * ft) / count
    for i in range(count):
        lz = z_sill + ft + (i + 0.35) * step
        _box(bm_frame, u0 + ft, u1 - ft, -0.015, 0.055, lz, lz + 0.024)


def _add_facade_cladding_panels(bm_clad, facade, span_a, span_b, fixed_c, z0, z1, slab_t, panel_mod, cut_intervals):
    """Applies stone/composite panel joint rhythm with 1.5 cm shadow reveals across any exposed facade."""
    joint = 0.015
    u_cur = span_a + 0.02
    while u_cur < span_b - 0.05:
        u_nxt = min(span_b - 0.02, u_cur + panel_mod)
        p0, p1 = u_cur + joint * 0.5, u_nxt - joint * 0.5
        if p1 - p0 > 0.22:
            overlaps = any(not (p1 <= ca or p0 >= cb) for (ca, cb) in cut_intervals)
            pz0 = z1 - 0.42 if overlaps else z0 + 0.05
            pz1 = z1 - slab_t - 0.03
            if pz1 > pz0 + 0.06:
                if facade == "front":
                    _add_box_to_bm(bm_clad, p0, fixed_c - 0.030, pz0, p1, fixed_c, pz1, 0)
                elif facade == "back":
                    _add_box_to_bm(bm_clad, p0, fixed_c, pz0, p1, fixed_c + 0.030, pz1, 0)
                elif facade == "left":
                    _add_box_to_bm(bm_clad, fixed_c - 0.030, p0, pz0, fixed_c, p1, pz1, 0)
                elif facade == "right":
                    _add_box_to_bm(bm_clad, fixed_c, p0, pz0, fixed_c + 0.030, p1, pz1, 0)
        u_cur = u_nxt


def _build_interior_partition_with_doors(bm_int, bm_doors, w_spec, z0, z_top):
    """Builds segmented interior partition walls with passable door openings, frames & armored/wood door panels."""
    x1, y1 = _cm(w_spec["x1Cm"]), _cm(w_spec["y1Cm"])
    x2, y2 = _cm(w_spec["x2Cm"]), _cm(w_spec["y2Cm"])
    t = _cm(w_spec.get("thicknessCm", 12)) * 0.5
    doors = sorted(w_spec.get("doors", []), key=lambda d: d["offsetCm"])
    is_vertical = abs(x2 - x1) < 0.02

    if is_vertical:
        y_start, y_end = min(y1, y2), max(y1, y2)
        cursor = y_start
        for d in doors:
            da = max(y_start + 0.06, y_start + _cm(d["offsetCm"]))
            db = min(y_end - 0.06, da + _cm(d["widthCm"]))
            dh = min(z_top - z0 - 0.08, _cm(d["heightCm"]))
            if db - da < 0.5:
                continue
            if da > cursor + 0.02:
                _add_box_to_bm(bm_int, x1 - t, cursor, z0, x1 + t, da, z_top, 1)
            # Lintel above doorway
            _add_box_to_bm(bm_int, x1 - t, da, z0 + dh, x1 + t, db, z_top, 1)
            # Door jambs & header casing
            m_idx = 1 if d["kind"] == "entry_armored" else 0
            _add_box_to_bm(bm_doors, x1 - t - 0.015, da, z0, x1 + t + 0.015, da + 0.045, z0 + dh, m_idx)
            _add_box_to_bm(bm_doors, x1 - t - 0.015, db - 0.045, z0, x1 + t + 0.015, db, z0 + dh, m_idx)
            _add_box_to_bm(bm_doors, x1 - t - 0.015, da, z0 + dh - 0.045, x1 + t + 0.015, db, z0 + dh + 0.02, m_idx)
            # Closed armored entry door OR slightly ajar interior wooden leaf for spatial depth
            if d["kind"] == "entry_armored":
                _add_box_to_bm(bm_doors, x1 - 0.03, da + 0.045, z0 + 0.01, x1 + 0.03, db - 0.045, z0 + dh - 0.045, 1)
            else:
                _add_box_to_bm(bm_doors, x1 - 0.02, da + 0.045, z0 + 0.01, x1 + 0.42, da + 0.085, z0 + dh - 0.045, 0)
            cursor = max(cursor, db)
        if cursor < y_end - 0.02:
            _add_box_to_bm(bm_int, x1 - t, cursor, z0, x1 + t, y_end, z_top, 1)
    else:
        x_start, x_end = min(x1, x2), max(x1, x2)
        cursor = x_start
        for d in doors:
            da = max(x_start + 0.06, x_start + _cm(d["offsetCm"]))
            db = min(x_end - 0.06, da + _cm(d["widthCm"]))
            dh = min(z_top - z0 - 0.08, _cm(d["heightCm"]))
            if db - da < 0.5:
                continue
            if da > cursor + 0.02:
                _add_box_to_bm(bm_int, cursor, y1 - t, z0, da, y1 + t, z_top, 1)
            _add_box_to_bm(bm_int, da, y1 - t, z0 + dh, db, y1 + t, z_top, 1)
            m_idx = 1 if d["kind"] == "entry_armored" else 0
            _add_box_to_bm(bm_doors, da, y1 - t - 0.015, z0, da + 0.045, y1 + t + 0.015, z0 + dh, m_idx)
            _add_box_to_bm(bm_doors, db - 0.045, y1 - t - 0.015, z0, db, y1 + t + 0.015, z0 + dh, m_idx)
            _add_box_to_bm(bm_doors, da, y1 - t - 0.015, z0 + dh - 0.045, db, y1 + t + 0.015, z0 + dh + 0.02, m_idx)
            if d["kind"] == "entry_armored":
                _add_box_to_bm(bm_doors, da + 0.045, y1 - 0.03, z0 + 0.01, db - 0.045, y1 + 0.03, z0 + dh - 0.045, 1)
            else:
                _add_box_to_bm(bm_doors, da + 0.045, y1 - 0.02, z0 + 0.01, da + 0.085, y1 + 0.42, z0 + dh - 0.045, 0)
            cursor = max(cursor, db)
        if cursor < x_end - 0.02:
            _add_box_to_bm(bm_int, cursor, y1 - t, z0, x_end, y1 + t, z_top, 1)


def _setup_render_and_sky(cfg):
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    mood = cfg.get("lightingMood", "daylight_istanbul")
    if cfg.get("twilightInteriorGlow") and mood == "daylight_istanbul":
        mood = "twilight_blue_hour"

    try:
        scene.render.engine = "CYCLES"
        scene.cycles.use_denoising = True
        scene.cycles.samples = 96
        scene.cycles.max_bounces = 8
    except Exception:
        pass
    try:
        scene.view_settings.view_transform = "AgX"
        scene.view_settings.look = "AgX - Medium High Contrast"
        exp_map = {
            "daylight_istanbul": 0.0,
            "golden_hour": -0.15,
            "twilight_blue_hour": -0.45,
            "overcast_studio": 0.12,
        }
        scene.view_settings.exposure = exp_map.get(mood, 0.0)
    except Exception:
        pass

    world = scene.world
    if world is None:
        world = bpy.data.worlds.new("MK_Apartment_World")
        scene.world = world
    if bpy.app.version < (5, 0, 0):
        world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    sky = nt.nodes.new("ShaderNodeTexSky")
    try:
        sky.sky_type = "MULTIPLE_SCATTERING"
    except Exception:
        try:
            sky.sky_type = "NISHITA"
        except Exception:
            pass

    if mood == "twilight_blue_hour":
        if hasattr(sky, "sun_elevation"):
            sky.sun_elevation = math.radians(5.5)
        if hasattr(sky, "sun_rotation"):
            sky.sun_rotation = math.radians(130.0)
        bg.inputs["Strength"].default_value = 0.22
    elif mood == "golden_hour":
        if hasattr(sky, "sun_elevation"):
            sky.sun_elevation = math.radians(14.0)
        if hasattr(sky, "sun_rotation"):
            sky.sun_rotation = math.radians(118.0)
        bg.inputs["Strength"].default_value = 0.58
    elif mood == "overcast_studio":
        if hasattr(sky, "sun_elevation"):
            sky.sun_elevation = math.radians(42.0)
        if hasattr(sky, "sun_disc"):
            sky.sun_disc = False
        bg.inputs["Strength"].default_value = 0.65
    else:
        if hasattr(sky, "sun_elevation"):
            sky.sun_elevation = math.radians(34.0)
        if hasattr(sky, "sun_rotation"):
            sky.sun_rotation = math.radians(142.0)
        bg.inputs["Strength"].default_value = 0.72

    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def _create_two_point_camera(cam_spec, col):
    cam_data = bpy.data.cameras.new(cam_spec["id"])
    cam_data.lens = float(cam_spec.get("lensMm", 28))
    cam_data.sensor_width = 36.0
    cam_data.shift_y = float(cam_spec.get("shiftY", 0.1))
    cam_data.clip_start = 0.1
    cam_data.clip_end = 500.0
    cam_obj = bpy.data.objects.new(cam_spec["id"], cam_data)
    _link_obj(cam_obj, col)
    loc = Vector((_cm(cam_spec["locationCm"][0]), _cm(cam_spec["locationCm"][1]), _cm(cam_spec["locationCm"][2])))
    tgt = Vector((_cm(cam_spec["targetCm"][0]), _cm(cam_spec["targetCm"][1]), _cm(cam_spec["targetCm"][2])))
    cam_obj.location = loc
    if cam_spec["id"] == "Cam_04_Drone_Kusbakisi":
        direction = tgt - loc
    else:
        # Strict 2-point vertical perspective for architectural exterior & interior shots
        direction = Vector((tgt.x - loc.x, tgt.y - loc.y, 0.0))
    if direction.length < 1e-4:
        direction = Vector((0.0, 1.0, 0.0))
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    _set_role(cam_obj, "camera", 0)
    return cam_obj


def _create_architectural_video_flyby(W, D, above_h, col_cam):
    """Creates a smooth 240-frame (8s @ 30fps) architectural showcase camera orbit with TRACK_TO empty."""
    scene = bpy.context.scene
    scene.frame_start = 1
    scene.frame_end = 240
    try:
        scene.render.fps = 30
    except Exception:
        pass

    tgt = bpy.data.objects.new("Target_Video_Mimari_Tur", None)
    tgt.empty_display_type = "PLAIN_AXES"
    tgt.location = (W * 0.5, D * 0.2, above_h * 0.44)
    _link_obj(tgt, col_cam)
    _set_role(tgt, "camera_target", 0)

    cam_data = bpy.data.cameras.new("Cam_Video_Mimari_Tur")
    cam_data.lens = 28.0
    cam_data.sensor_width = 36.0
    cam_data.shift_y = 0.06
    cam_data.clip_start = 0.1
    cam_data.clip_end = 500.0
    cam_obj = bpy.data.objects.new("Cam_Video_Mimari_Tur", cam_data)
    _link_obj(cam_obj, col_cam)
    _set_role(cam_obj, "video_camera", 0)

    trk = cam_obj.constraints.new(type="TRACK_TO")
    trk.target = tgt
    trk.track_axis = "TRACK_NEGATIVE_Z"
    trk.up_axis = "UP_Y"

    dist = max(W, above_h) * 1.48
    waypoints = [
        (1, (-W * 0.45, -dist * 0.72, 1.85)),
        (60, (-W * 0.35, -dist * 0.96, above_h * 0.28)),
        (120, (W * 0.50, -dist * 1.12, above_h * 0.42)),
        (180, (W * 1.32, -dist * 0.92, above_h * 0.58)),
        (240, (W * 1.18, -dist * 0.78, above_h * 0.85)),
    ]
    for frame, pos in waypoints:
        cam_obj.location = pos
        cam_obj.keyframe_insert(data_path="location", frame=frame)
    return cam_obj


def build_apartment_building():
    _ensure_object_mode()
    cfg = APT_SPEC["config"]
    pal = APT_SPEC["palette"]
    levels = APT_SPEC["levels"]
    core = APT_SPEC["core"]
    columns = APT_SPEC["columns"]
    metrics = APT_SPEC["metrics"]
    canopy = APT_SPEC["canopy"]
    roof = APT_SPEC["roof"]
    ramp = APT_SPEC["parkingRamp"]
    exposed_facades = set(metrics.get("exposedFacades", ["front", "back", "left", "right"]))

    W = _cm(metrics["footprintWidthCm"])
    D = _cm(metrics["footprintDepthCm"])
    cant = _cm(cfg["cantileverDepthCm"])
    slab_t = _cm(cfg["slabThicknessCm"])
    ext_t = 0.22
    bevel_mm = float(cfg.get("microBevelMm", 2.0))
    is_twilight = cfg.get("lightingMood") == "twilight_blue_hour" or bool(cfg.get("twilightInteriorGlow"))

    root_col_name = f"MK_Apartman_{APT_SPEC['projectName']}"
    _purge_collection_tree(root_col_name)

    root_col = _get_or_create_collection(root_col_name)
    col_site = _get_or_create_collection("00_Arsa_ve_Cevre", root_col)
    col_base = _get_or_create_collection("01_Bodrum_Katlar", root_col)
    col_ground = _get_or_create_collection("02_Zemin_Kat", root_col)
    col_core = _get_or_create_collection("03_Cekirdek_Merdiven_Asansor", root_col)
    col_normal = _get_or_create_collection("04_Normal_Katlar", root_col)
    col_roof = _get_or_create_collection("05_Cati_Parapet_ve_Kule", root_col)
    col_cam = _get_or_create_collection("06_Kamera_ve_Isik", root_col)

    # Resolve embedded PBR materials
    mat_primary = _get_pbr_material(pal["primaryWallId"])
    mat_cladding = _get_pbr_material(pal["claddingStoneOrPanelId"])
    mat_accent = _get_pbr_material(pal["accentCompositeId"])
    mat_frame = _get_pbr_material(pal["windowFrameId"])
    mat_soffit = _get_pbr_material(pal["canopySoffitId"])
    mat_lobby = _get_pbr_material(pal["lobbyMarbleId"])
    mat_apt_floor = _get_pbr_material(pal["apartmentFloorId"])
    mat_int_wall = _get_pbr_material(pal["interiorWallId"])
    mat_bal_floor = _get_pbr_material(pal["balconyFloorId"])
    mat_roof = _get_pbr_material(pal["roofSlabId"])
    mat_coping = _get_pbr_material(pal["copingId"])
    mat_concrete = _get_pbr_material(pal["basementConcreteId"])
    mat_inox = _get_pbr_material("tr-proc-fircali-inox-celik")
    mat_sill = _get_pbr_material("tr-pbr-marmara-beyaz-mermer")
    mat_glass = _get_arch_glass_material(smoked=False)
    mat_rail_glass = _get_arch_glass_material(smoked=(cfg.get("railingStyle") == "smoked_glass_black"))
    mat_led_3000k = _get_emissive_material("MK_Apt_LED_3000K", (1.0, 0.72, 0.40), 16.0 if is_twilight else 9.0)
    mat_twilight = _get_emissive_material("MK_Apt_InteriorGlow_2800K", (1.0, 0.68, 0.34), 6.0 if is_twilight else 2.2)
    mat_asphalt = _get_simple_pbr("MK_Apt_Asphalt", (0.09, 0.095, 0.105, 1.0), 0.78, 0.0)
    mat_ac_unit = _get_simple_pbr("MK_Apt_AC_Condenser", (0.76, 0.77, 0.79, 1.0), 0.35, 0.25)
    mat_greenery = _get_simple_pbr("MK_Apt_Planter_Shrub", (0.12, 0.28, 0.11, 1.0), 0.72, 0.0)
    mat_brass = _get_simple_pbr("MK_Apt_Brass_Plaque", (0.78, 0.60, 0.28, 1.0), 0.24, 0.92)
    mat_int_door = _get_simple_pbr("MK_Apt_Interior_Door_Lacquer", (0.88, 0.86, 0.82, 1.0), 0.32, 0.0)

    created_objects = 0

    # ------------------------------------------------------------------
    # 1. SITE SIDEWALK, CURBSTONE, STREET, PLANTERS & SUBASMAN
    # ------------------------------------------------------------------
    bm_site = bmesh.new()
    side_pad = 0.0 if "left" not in exposed_facades else 4.0
    right_pad = 0.0 if "right" not in exposed_facades else 4.5
    _add_box_to_bm(bm_site, -side_pad, -4.4, -0.18, W + right_pad, D + 3.5, 0.0, 0)
    # Granite street curbstone (bordür)
    _add_box_to_bm(bm_site, -14.0, -4.58, -0.18, W + 14.0, -4.40, 0.03, 2)
    # Asphalt street in front of sidewalk
    _add_box_to_bm(bm_site, -14.0, -14.5, -0.26, W + 14.0, -4.58, -0.10, 1)

    # Architectural concrete planter boxes with greenery flanking the street front
    for px in (0.6, W - 2.4):
        if canopy["enabled"] and not (px + 1.8 < _cm(canopy["xCm"]) - 0.2 or px > _cm(canopy["xCm"] + canopy["widthCm"]) + 0.2):
            continue
        _add_box_to_bm(bm_site, px, -3.65, 0.0, px + 1.8, -2.95, 0.48, 2)
        _add_box_to_bm(bm_site, px + 0.14, -3.52, 0.46, px + 1.66, -3.08, 1.05, 3)

    _finalize_bm_object(bm_site, "Arsa_Kaldirim_Peyzaj_ve_Cadde", col_site, [mat_bal_floor, mat_asphalt, mat_concrete, mat_greenery], "site_ground", 0, 0.0)
    created_objects += 1

    subasman_h = _cm(cfg["subasmanHeightCm"])
    if subasman_h > 0.02:
        bm_sub = bmesh.new()
        _add_box_to_bm(bm_sub, -0.02, -0.02, 0.0, W + 0.02, D + 0.02, subasman_h, 0)
        step_count = max(2, int(round(subasman_h / 0.16)))
        step_h = subasman_h / step_count
        step_d = 0.32
        sx0 = _cm(canopy["xCm"]) + 0.25
        sx1 = _cm(canopy["xCm"] + canopy["widthCm"]) - 0.25
        for s in range(step_count):
            sy0 = -(step_count - s) * step_d
            _add_box_to_bm(bm_sub, sx0, sy0, 0.0, sx1, 0.0, (s + 1) * step_h, 1)
        _finalize_bm_object(bm_sub, "Subasman_ve_Giris_Basamaklari", col_site, [mat_cladding, mat_lobby], "subasman", 0, bevel_mm)
        created_objects += 1

    # ------------------------------------------------------------------
    # 2. BASEMENT LEVELS + SLOPED PARKING RAMP + KURANGLEZ LIGHT WELLS
    # ------------------------------------------------------------------
    basement_levels = [lv for lv in levels if lv["role"] == "basement"]
    for lv in basement_levels:
        z0 = _cm(lv["elevationCm"])
        z1 = z0 + _cm(lv["floorToFloorHeightCm"])
        bm_b = bmesh.new()
        _add_box_to_bm(bm_b, 0.0, 0.0, z0 - slab_t, W, D, z0, 0)
        rt = 0.30
        front_b_ops = []
        right_b_ops = []
        if lv["index"] == -1 and ramp.get("enabled"):
            if ramp["facade"] == "front":
                front_b_ops.append({"a": _cm(ramp["xCm"]), "b": _cm(ramp["xCm"] + ramp["widthCm"]), "sill": 0.0, "h": _cm(ramp["doorHeightCm"])})
            else:
                right_b_ops.append({"a": _cm(ramp["yCm"]), "b": _cm(ramp["yCm"] + ramp["widthCm"]), "sill": 0.0, "h": _cm(ramp["doorHeightCm"])})
        _build_segmented_wall_boxes(bm_b, "front", 0.0, W, 0.0, rt, z0, z1, front_b_ops, 0)
        _add_box_to_bm(bm_b, 0.0, D - rt, z0, W, D, z1, 0)
        _add_box_to_bm(bm_b, 0.0, rt, z0, rt, D - rt, z1, 0)
        _build_segmented_wall_boxes(bm_b, "right", rt, D - rt, W, rt, z0, z1, right_b_ops, 0)
        for c in columns:
            cx, cy = _cm(c["xCm"]), _cm(c["yCm"])
            cw, cd = _cm(c["widthCm"]) * 0.5, _cm(c["depthCm"]) * 0.5
            _add_box_to_bm(bm_b, cx - cw, cy - cd, z0, cx + cw, cy + cd, z1, 0)
        _finalize_bm_object(bm_b, f"Bodrum_{lv['id']}_Kaba_Yapi", col_base, [mat_concrete], "basement_shell", lv["index"], 0.0)
        created_objects += 1

    # Real inclined concrete underground parking ramp + sectional ribbed garage door
    if basement_levels and ramp.get("enabled"):
        bm_ramp = bmesh.new()
        rw = _cm(ramp["widthCm"])
        rlen = _cm(ramp["runLengthCm"])
        bz = _cm(ramp["bottomElevationCm"])
        dh = _cm(ramp["doorHeightCm"])
        if ramp["facade"] == "right":
            ry0 = _cm(ramp["yCm"])
            ry1 = ry0 + rw
            # Inclined ramp descending from street (W+rlen, Z=0) down to basement threshold (W, Z=bz)
            _add_sloped_ramp_prism(
                bm_ramp,
                (W, ry0, bz),
                (W + rlen, ry0, 0.0),
                (W + rlen, ry1, 0.0),
                (W, ry1, bz),
                thickness=0.22,
                mat_idx=0,
            )
            # Retaining concrete curbs flanking ramp
            _add_box_to_bm(bm_ramp, W, ry0 - 0.20, bz, W + rlen, ry0, 0.35, 0)
            _add_box_to_bm(bm_ramp, W, ry1, bz, W + rlen, ry1 + 0.20, 0.35, 0)
            # Sectional ribbed garage door recessed inside B1 opening
            _add_box_to_bm(bm_ramp, W - 0.26, ry0 + 0.08, bz, W - 0.14, ry1 - 0.08, bz + dh, 1)
        else:
            rx0 = _cm(ramp["xCm"])
            rx1 = rx0 + rw
            _add_sloped_ramp_prism(
                bm_ramp,
                (rx0, 0.0, bz),
                (rx1, 0.0, bz),
                (rx1, -rlen, 0.0),
                (rx0, -rlen, 0.0),
                thickness=0.22,
                mat_idx=0,
            )
            _add_box_to_bm(bm_ramp, rx0 - 0.20, -rlen, bz, rx0, 0.0, 0.35, 0)
            _add_box_to_bm(bm_ramp, rx1, -rlen, bz, rx1 + 0.20, 0.0, 0.35, 0)
            _add_box_to_bm(bm_ramp, rx0 + 0.08, 0.14, bz, rx1 - 0.08, 0.26, bz + dh, 1)
        _finalize_bm_object(bm_ramp, "Bodrum_Egimli_Otopark_Rampasi_ve_Kapi", col_base, [mat_concrete, mat_accent], "garage_portal", -1, bevel_mm)
        created_objects += 1

    # Kuranglez basement light wells (recessed concrete pit + galvanized grate + basement window)
    kuranglez_ops = [o for o in APT_SPEC.get("basementOpenings", []) if o["kind"] == "kuranglez"]
    if basement_levels and kuranglez_ops:
        bm_kur = bmesh.new()
        for ko in kuranglez_ops:
            kx0 = _cm(ko["xCm"])
            kx1 = kx0 + _cm(ko["widthCm"])
            kh = _cm(ko["heightCm"])
            # Concrete pit walls extending 75 cm out from front wall
            _add_box_to_bm(bm_kur, kx0 - 0.12, -0.78, -0.85, kx1 + 0.12, -0.68, 0.04, 0)
            _add_box_to_bm(bm_kur, kx0 - 0.12, -0.68, -0.85, kx0, 0.0, 0.04, 0)
            _add_box_to_bm(bm_kur, kx1, -0.68, -0.85, kx1 + 0.12, 0.0, 0.04, 0)
            # Galvanized steel drainage grate bars at sidewalk level
            bar_count = 8
            for bi in range(bar_count):
                by = -0.66 + (bi + 0.5) * (0.64 / bar_count)
                _add_box_to_bm(bm_kur, kx0, by - 0.012, -0.01, kx1, by + 0.012, 0.025, 1)
            # Recessed basement glazing panel
            _add_box_to_bm(bm_kur, kx0 + 0.04, -0.04, 0.04, kx1 - 0.04, 0.04, 0.04 + kh, 2)
        _finalize_bm_object(bm_kur, "Bodrum_Kuranglez_Isikliklari", col_base, [mat_concrete, mat_inox, mat_glass], "kuranglez", -1, 0.8)
        created_objects += 1

    # ------------------------------------------------------------------
    # 3. GROUND FLOOR (ZEMİN KAT — DÜKKAN VEYA LOBİ + GİRİŞ SAÇAĞI)
    # ------------------------------------------------------------------
    ground_lv = next(lv for lv in levels if lv["role"] in ("ground_shop", "ground_lobby"))
    gz0 = _cm(ground_lv["elevationCm"])
    gz1 = gz0 + _cm(ground_lv["floorToFloorHeightCm"])
    g_openings = APT_SPEC["groundOpenings"]

    bm_g_wall = bmesh.new()
    bm_g_frame = bmesh.new()
    bm_g_glass = bmesh.new()
    bm_g_sill = bmesh.new()

    # Ground floor Zero-Boolean structural slab (carved around elevator & stairwell voids!)
    for sp in APT_SPEC["groundSlabPiecesCm"]:
        _add_box_to_bm(bm_g_wall, _cm(sp["xCm"]), _cm(sp["yCm"]), gz0 - slab_t, _cm(sp["xCm"] + sp["widthCm"]), _cm(sp["yCm"] + sp["depthCm"]), gz0, 0)

    front_g_ops = [
        {"a": _cm(o["xCm"]), "b": _cm(o["xCm"] + o["widthCm"]), "sill": _cm(o["sillCm"]), "h": _cm(o["heightCm"])}
        for o in g_openings if o["facade"] == "front"
    ]
    _build_segmented_wall_boxes(bm_g_wall, "front", 0.0, W, 0.0, ext_t, gz0, gz1, front_g_ops, 1)
    _add_box_to_bm(bm_g_wall, 0.0, D - ext_t, gz0, W, D, gz1, 0)
    _add_box_to_bm(bm_g_wall, 0.0, ext_t, gz0, ext_t, D - ext_t, gz1, 0)
    _add_box_to_bm(bm_g_wall, W - ext_t, ext_t, gz0, W, D - ext_t, gz1, 0)

    for c in columns:
        cx, cy = _cm(c["xCm"]), _cm(c["yCm"])
        cw, cd = _cm(c["widthCm"]) * 0.5, _cm(c["depthCm"]) * 0.5
        _add_box_to_bm(bm_g_wall, cx - cw, cy - cd, gz0, cx + cw, cy + cd, gz1, 0)

    for o in g_openings:
        u0, u1 = _cm(o["xCm"]), _cm(o["xCm"] + o["widthCm"])
        oz0 = gz0 + _cm(o["sillCm"])
        oz1 = oz0 + _cm(o["heightCm"])
        is_door = o["kind"] in ("shopfront", "lobby_portal")
        _add_window_assembly(bm_g_frame, bm_g_glass, bm_g_sill, o["facade"], u0, u1, 0.0, ext_t, oz0, oz1, o.get("panes", 3), is_door=is_door)

    if ground_lv["role"] == "ground_shop":
        _add_box_to_bm(bm_g_frame, -0.04, -0.10, gz1 - 0.72, W + 0.04, 0.02, gz1 - 0.06, 0)

    _finalize_bm_object(bm_g_wall, "Zemin_Kat_Duvar_ve_Kolonlar", col_ground, [mat_primary, mat_cladding], "ground_shell", 0, bevel_mm)
    _finalize_bm_object(bm_g_frame, "Zemin_Kat_Dograma_ve_Vitrin", col_ground, [mat_frame], "window_frame", 0, 1.0)
    _finalize_bm_object(bm_g_glass, "Zemin_Kat_Camlar", col_ground, [mat_glass], "window_glass", 0, 0.0)
    if len(bm_g_sill.verts) > 0:
        _finalize_bm_object(bm_g_sill, "Zemin_Kat_Denizlik", col_ground, [mat_sill], "sill", 0, 1.0)
    else:
        bm_g_sill.free()
    created_objects += 3

    # Ground marble lobby & shop floors + warm backlit shop ceiling strip
    bm_g_int = bmesh.new()
    for r in APT_SPEC["groundRooms"]:
        rx0, ry0 = _cm(r["xCm"]), _cm(r["yCm"])
        rx1, ry1 = rx0 + _cm(r["widthCm"]), ry0 + _cm(r["depthCm"])
        mat_idx = 0 if r["kind"] == "lobby" else 1
        _add_box_to_bm(bm_g_int, rx0, ry0, gz0, rx1, ry1, gz0 + 0.025, mat_idx)
        if r["kind"] == "shop":
            _add_box_to_bm(bm_g_int, rx0 + 0.6, ry0 + 0.8, gz1 - slab_t - 0.08, rx1 - 0.6, ry0 + 1.4, gz1 - slab_t - 0.03, 2)
    _finalize_bm_object(bm_g_int, "Zemin_Kat_Zemin_ve_Vitrin_Isik", col_ground, [mat_lobby, mat_bal_floor, mat_twilight], "floor", 0, 0.0)
    created_objects += 1

    # Cantilevered Entrance Canopy + 3000K LEDs + Brushed Brass Street Number Plaque
    if canopy["enabled"]:
        cx0 = _cm(canopy["xCm"])
        cx1 = cx0 + _cm(canopy["widthCm"])
        proj = _cm(canopy["projectionCm"])
        cth = _cm(canopy["thicknessCm"])
        cz = _cm(canopy["elevationCm"])
        bm_can = bmesh.new()
        _add_box_to_bm(bm_can, cx0, -proj, cz, cx1, 0.08, cz + cth, 0)
        _add_box_to_bm(bm_can, cx0 + 0.10, -proj + 0.10, cz - 0.02, cx1 - 0.10, -0.02, cz + 0.005, 1)
        _add_box_to_bm(bm_can, cx0 + 0.25, -proj * 0.55, cz - 0.032, cx1 - 0.25, -proj * 0.55 + 0.06, cz - 0.015, 2)
        _add_box_to_bm(bm_can, cx0, -0.45, gz0, cx0 + 0.18, 0.08, cz + cth, 0)
        _add_box_to_bm(bm_can, cx1 - 0.18, -0.45, gz0, cx1, 0.08, cz + cth, 0)
        # Architectural brass building number plaque beside entry blade
        _add_box_to_bm(bm_can, cx0 - 0.38, -0.04, gz0 + 1.68, cx0 - 0.08, 0.01, gz0 + 1.98, 3)
        _finalize_bm_object(bm_can, "Bina_Giris_Sacagi_ve_Portal", col_ground, [mat_accent, mat_soffit, mat_led_3000k, mat_brass], "entrance_canopy", 0, bevel_mm)
        created_objects += 1

        lt_data = bpy.data.lights.new("Isik_Giris_Sacagi_3000K", type="AREA")
        lt_data.shape = "RECTANGLE"
        lt_data.size = max(1.0, (cx1 - cx0) * 0.72)
        lt_data.size_y = 0.28
        lt_data.energy = 110.0 if is_twilight else 38.0
        lt_data.color = (1.0, 0.78, 0.54)
        lt_obj = bpy.data.objects.new("Isik_Giris_Sacagi_3000K", lt_data)
        lt_obj.location = ((cx0 + cx1) * 0.5, -proj * 0.52, cz - 0.06)
        _link_obj(lt_obj, col_cam)
        _set_role(lt_obj, "light", 0)

    # ------------------------------------------------------------------
    # 4. CENTRAL CORE: ELEVATOR SHAFT + U-STAIRWELL (ALL FLOORS)
    # ------------------------------------------------------------------
    lowest_z = _cm(levels[0]["elevationCm"])
    roof_z = _cm(roof["slabElevationCm"])
    core_top_z = roof_z + (_cm(roof["penthouseHeightCm"]) if roof["hasPenthouseCore"] else 0.0)

    el = core["elevatorShaftRectCm"]
    ex0, ey0 = _cm(el["xCm"]), _cm(el["yCm"])
    ex1, ey1 = ex0 + _cm(el["widthCm"]), ey0 + _cm(el["depthCm"])
    wt = 0.20

    bm_core = bmesh.new()
    bm_elev_doors = bmesh.new()
    # Continuous concrete elevator shaft (back, left, right) — FRONT side opens cleanly onto front Landing Hall!
    _add_box_to_bm(bm_core, ex0, ey1 - wt, lowest_z, ex1, ey1, core_top_z, 0)
    _add_box_to_bm(bm_core, ex0, ey0, lowest_z, ex0 + wt, ey1 - wt, core_top_z, 0)
    _add_box_to_bm(bm_core, ex1 - wt, ey0, lowest_z, ex1, ey1 - wt, core_top_z, 0)
    for lv in levels:
        lz0 = _cm(lv["elevationCm"])
        lz1 = lz0 + _cm(lv["floorToFloorHeightCm"])
        door_x0 = (ex0 + ex1) * 0.5 - 0.45
        door_x1 = door_x0 + 0.90
        _add_box_to_bm(bm_core, ex0 + wt, ey0, lz0, door_x0, ey0 + wt, lz1, 0)
        _add_box_to_bm(bm_core, door_x1, ey0, lz0, ex1 - wt, ey0 + wt, lz1, 0)
        _add_box_to_bm(bm_core, door_x0, ey0, lz0 + 2.15, door_x1, ey0 + wt, lz1, 0)
        _add_box_to_bm(bm_elev_doors, door_x0, ey0 - 0.02, lz0, door_x1, ey0 + 0.08, lz0 + 2.15, 0)

    # Ergonomic Blondel U-shaped dual-flight concrete staircase on every floor
    st = core["stairwellRectCm"]
    stx0, sty0 = _cm(st["xCm"]), _cm(st["yCm"])
    stx1, sty1 = stx0 + _cm(st["widthCm"]), sty0 + _cm(st["depthCm"])
    flight_w = max(0.95, (stx1 - stx0 - 0.16) * 0.5)
    land_d = 0.95
    run_d = max(1.1, (sty1 - sty0) - land_d)
    steps_per_floor = int(core["stepsPerFloor"])
    half_steps = max(6, steps_per_floor // 2)

    for lv in levels:
        lz0 = _cm(lv["elevationCm"])
        fh = _cm(lv["floorToFloorHeightCm"])
        rh = fh / (half_steps * 2)
        td = run_d / half_steps
        for s in range(half_steps):
            sy0 = sty0 + s * td
            sy1 = sy0 + td + 0.02
            sz1 = lz0 + (s + 1) * rh
            _add_box_to_bm(bm_core, stx0, sy0, max(lz0, sz1 - 0.20), stx0 + flight_w, sy1, sz1, 1)
        mid_z = lz0 + half_steps * rh
        _add_box_to_bm(bm_core, stx0, sty0 + run_d, mid_z - 0.16, stx1, sty1, mid_z, 1)
        for s in range(half_steps):
            sy1 = sty0 + run_d - s * td
            sy0 = sy1 - td - 0.02
            sz1 = mid_z + (s + 1) * rh
            _add_box_to_bm(bm_core, stx1 - flight_w, sy0, max(mid_z - 0.16, sz1 - 0.20), stx1, sy1, sz1, 1)
        mid_x = (stx0 + stx1) * 0.5
        _add_box_to_bm(bm_elev_doors, mid_x - 0.02, sty0 + 0.08, lz0, mid_x + 0.02, sty0 + 0.12, lz0 + fh, 0)
        _add_box_to_bm(bm_elev_doors, mid_x - 0.02, sty0 + run_d - 0.08, lz0, mid_x + 0.02, sty0 + run_d - 0.04, lz0 + fh, 0)

    _finalize_bm_object(bm_core, "Cekirdek_Asansor_ve_Merdiven", col_core, [mat_concrete, mat_lobby], "core", 0, 1.0)
    _finalize_bm_object(bm_elev_doors, "Asansor_Kapilari_ve_Korkuluk", col_core, [mat_inox], "elevator_doors", 0, 1.0)
    created_objects += 2

    # ------------------------------------------------------------------
    # 5. REPEATING NORMAL RESIDENTIAL FLOORS (+ OPTIONAL ÇEKME TERAS KATI)
    # ------------------------------------------------------------------
    normal_levels = [lv for lv in levels if lv["role"] == "normal"]
    base_front_y = -cant
    typ_windows = APT_SPEC["typicalWindows"]
    typ_balconies = APT_SPEC["balconies"]
    typ_ac_pockets = APT_SPEC["acPockets"]
    typ_rooms = APT_SPEC["typicalRooms"]
    typ_int_walls = APT_SPEC["typicalInteriorWalls"]
    typ_slab_pieces = APT_SPEC["typicalSlabPiecesCm"]
    panel_mod = _cm(cfg["facadePanelModuleCm"])
    showcase_idx = int(cfg.get("showcaseFloorIndex", 1))

    for lv in normal_levels:
        f_col = _get_or_create_collection(f"Kat_{lv['index']:02d}", col_normal)
        z0 = _cm(lv["elevationCm"])
        fh = _cm(lv["floorToFloorHeightCm"])
        z1 = z0 + fh
        is_setback = bool(lv.get("isSetbackFloor", False))
        setback_m = _cm(lv.get("setbackDepthCm", 0))
        front_y = base_front_y + setback_m

        bm_wall = bmesh.new()
        bm_clad = bmesh.new()
        bm_frame = bmesh.new()
        bm_glass = bmesh.new()
        bm_sill = bmesh.new()
        bm_bal_slab = bmesh.new()
        bm_rail = bmesh.new()
        bm_rail_glass = bmesh.new()
        bm_ac_unit = bmesh.new()
        bm_bal_led = bmesh.new()

        # Zero-Boolean floor structural slab with exact elevator & stairwell cutouts!
        for sp in typ_slab_pieces:
            _add_box_to_bm(bm_wall, _cm(sp["xCm"]), _cm(sp["yCm"]), z0 - slab_t, _cm(sp["xCm"] + sp["widthCm"]), _cm(sp["yCm"] + sp["depthCm"]), z0, 0)

        # Cantilever underside soffit on 1st normal floor
        if lv["index"] == 1 and cant > 0.05:
            _add_box_to_bm(bm_clad, 0.02, base_front_y + 0.02, z0 - slab_t - 0.03, W - 0.02, 0.0, z0 - slab_t, 1)

        # Horizontal floor-slab cornice band (kat silmesi) ONLY on exposed facades (zero protrusion on blind party walls!)
        if cfg.get("hasFacadeJointRhythm"):
            _add_box_to_bm(bm_clad, -0.02, front_y - 0.05, z0 - slab_t - 0.02, W + 0.02, front_y + 0.02, z0 + 0.04, 1)
            _add_box_to_bm(bm_clad, -0.02, D - 0.02, z0 - slab_t - 0.02, W + 0.02, D + 0.05, z0 + 0.04, 1)
            if "left" in exposed_facades:
                _add_box_to_bm(bm_clad, -0.05, front_y - 0.02, z0 - slab_t - 0.02, 0.02, D + 0.02, z0 + 0.04, 1)
            if "right" in exposed_facades:
                _add_box_to_bm(bm_clad, W - 0.02, front_y - 0.02, z0 - slab_t - 0.02, W + 0.05, D + 0.02, z0 + 0.04, 1)

        # Segmented exterior walls around windows & AC pockets + 4-sided architectural cladding panels!
        for side_name, span_a, span_b, fixed_c in [
            ("front", 0.0, W, front_y),
            ("back", 0.0, W, D),
            ("left", front_y + ext_t, D - ext_t, 0.0),
            ("right", front_y + ext_t, D - ext_t, W),
        ]:
            side_ops = []
            cut_intervals = []
            for w in typ_windows:
                if w["facade"] == side_name:
                    u0 = _cm(w["xCm"]) if side_name in ("front", "back") else _cm(w["yCm"])
                    u1 = u0 + _cm(w["widthCm"])
                    if side_name in ("left", "right") and u0 < front_y + ext_t + 0.15:
                        continue
                    side_ops.append({"a": u0, "b": u1, "sill": _cm(w["sillCm"]), "h": _cm(w["heightCm"])})
                    cut_intervals.append((u0 - 0.04, u1 + 0.04))
            for ac in typ_ac_pockets:
                if ac["facade"] == side_name:
                    u0 = _cm(ac["xCm"]) if side_name in ("front", "back") else _cm(ac["yCm"])
                    u1 = u0 + _cm(ac["widthCm"])
                    if side_name in ("left", "right") and u0 < front_y + ext_t + 0.15:
                        continue
                    side_ops.append({"a": u0, "b": u1, "sill": _cm(ac["sillCm"]), "h": _cm(ac["heightCm"])})
                    cut_intervals.append((u0 - 0.04, u1 + 0.04))

            _build_segmented_wall_boxes(bm_wall, side_name, span_a, span_b, fixed_c, ext_t, z0, z1, side_ops, 0)
            if cfg.get("hasFacadeJointRhythm") and side_name in exposed_facades:
                _add_facade_cladding_panels(bm_clad, side_name, span_a, span_b, fixed_c, z0, z1, slab_t, panel_mod, cut_intervals)

        # Windows, sliders, French doors & stairwell curtain glazing
        for w in typ_windows:
            side = w["facade"]
            u0 = _cm(w["xCm"]) if side in ("front", "back") else _cm(w["yCm"])
            u1 = u0 + _cm(w["widthCm"])
            if side in ("left", "right") and u0 < front_y + ext_t + 0.15:
                continue
            fixed_c = front_y if side == "front" else (D if side == "back" else (0.0 if side == "left" else W))
            oz0 = z0 + _cm(w["sillCm"])
            oz1 = min(z1 - 0.06, oz0 + _cm(w["heightCm"]))
            is_door = w["kind"] in ("balcony_slider", "french_door", "stairwell_glass")
            _add_window_assembly(
                bm_frame,
                bm_glass,
                bm_sill,
                side,
                u0,
                u1,
                fixed_c,
                ext_t,
                oz0,
                oz1,
                panes=w.get("panes", 2),
                is_door=is_door,
                has_french_rail=(False if is_setback and side == "front" else bool(w.get("hasFrenchGuardrail", False))),
                bm_rail=bm_rail,
                bm_rail_glass=bm_rail_glass,
            )

        # Setback Top Floor (Çekme Kat) Panoramic Front Terrace + Glass Railing + Pergola!
        if is_setback and setback_m > 0.5:
            _add_box_to_bm(bm_bal_slab, 0.04, base_front_y + 0.04, z0, W - 0.04, front_y, z0 + 0.03, 0)
            # Full-width laminated glass terrace balustrade along front edge
            tr_h = 1.08
            _add_box_to_bm(bm_rail, 0.02, base_front_y + 0.02, z0 + tr_h - 0.05, W - 0.02, base_front_y + 0.08, z0 + tr_h, 0)
            _add_box_to_bm(bm_rail_glass, 0.08, base_front_y + 0.04, z0 + 0.04, W - 0.08, base_front_y + 0.06, z0 + tr_h - 0.05, 0)
            # Architectural terrace pergola frame & wooden shade louvers
            pg_z = z1 - 0.16
            _add_box_to_bm(bm_rail, 0.20, base_front_y + 0.12, z0, 0.34, base_front_y + 0.26, pg_z, 0)
            _add_box_to_bm(bm_rail, W - 0.34, base_front_y + 0.12, z0, W - 0.20, base_front_y + 0.26, pg_z, 0)
            _add_box_to_bm(bm_rail, 0.20, base_front_y + 0.12, pg_z, W - 0.20, base_front_y + 0.26, pg_z + 0.14, 0)
            slat_x = 0.45
            while slat_x < W - 0.45:
                _add_box_to_bm(bm_clad, slat_x, base_front_y + 0.22, pg_z + 0.02, slat_x + 0.08, front_y + 0.02, pg_z + 0.12, 1)
                slat_x += 0.38
        else:
            # Open balconies (Front & Back — complete 3-sided glass/metal railings + 3000K soffit downlights!)
            for bal in typ_balconies:
                if bal["kind"] != "open_balcony":
                    continue
                bx0, by0 = _cm(bal["xCm"]), _cm(bal["yCm"])
                bx1, by1 = bx0 + _cm(bal["widthCm"]), by0 + _cm(bal["depthCm"])
                rh = _cm(bal["railingHeightCm"])
                _add_box_to_bm(bm_bal_slab, bx0, by0, z0 - slab_t, bx1, by1, z0 - 0.02, 0)
                # Recessed warm 3000K architectural soffit downlights under balcony slab
                for dl_t in (0.28, 0.72):
                    dlx = bx0 + (bx1 - bx0) * dl_t
                    dly = (by0 + by1) * 0.5
                    _add_box_to_bm(bm_bal_led, dlx - 0.06, dly - 0.06, z0 - slab_t - 0.015, dlx + 0.06, dly + 0.06, z0 - slab_t + 0.005, 0)
                rt = 0.05
                if bal["facade"] == "front":
                    _add_box_to_bm(bm_rail, bx0 - 0.02, by0 - 0.02, z0 - slab_t, bx1 + 0.02, by0 + 0.02, z0, 0)
                    _add_box_to_bm(bm_rail, bx0, by0, z0 + rh - 0.045, bx1, by0 + rt, z0 + rh, 0)
                    _add_box_to_bm(bm_rail, bx0, by0, z0 + rh - 0.045, bx0 + rt, by1, z0 + rh, 0)
                    _add_box_to_bm(bm_rail, bx1 - rt, by0, z0 + rh - 0.045, bx1, by1, z0 + rh, 0)
                    for px in (bx0, (bx0 + bx1) * 0.5 - 0.02, bx1 - rt):
                        _add_box_to_bm(bm_rail, px, by0, z0, px + rt, by0 + rt, z0 + rh, 0)
                    if cfg.get("railingStyle") == "vertical_metal":
                        b_cur = bx0 + 0.14
                        while b_cur < bx1 - 0.10:
                            _add_box_to_bm(bm_rail, b_cur, by0 + 0.015, z0, b_cur + 0.022, by0 + 0.037, z0 + rh - 0.04, 0)
                            b_cur += 0.13
                    else:
                        _add_box_to_bm(bm_rail_glass, bx0 + rt, by0 + 0.018, z0 + 0.03, bx1 - rt, by0 + 0.034, z0 + rh - 0.045, 0)
                        _add_box_to_bm(bm_rail_glass, bx0 + 0.018, by0 + rt, z0 + 0.03, bx0 + 0.034, by1, z0 + rh - 0.045, 0)
                        _add_box_to_bm(bm_rail_glass, bx1 - 0.034, by0 + rt, z0 + 0.03, bx1 - 0.018, by1, z0 + rh - 0.045, 0)
                elif bal["facade"] == "back":
                    _add_box_to_bm(bm_rail, bx0 - 0.02, by1 - 0.02, z0 - slab_t, bx1 + 0.02, by1 + 0.02, z0, 0)
                    _add_box_to_bm(bm_rail, bx0, by1 - rt, z0 + rh - 0.045, bx1, by1, z0 + rh, 0)
                    _add_box_to_bm(bm_rail, bx0, by0, z0 + rh - 0.045, bx0 + rt, by1, z0 + rh, 0)
                    _add_box_to_bm(bm_rail, bx1 - rt, by0, z0 + rh - 0.045, bx1, by1, z0 + rh, 0)
                    for px in (bx0, (bx0 + bx1) * 0.5 - 0.02, bx1 - rt):
                        _add_box_to_bm(bm_rail, px, by1 - rt, z0, px + rt, by1, z0 + rh, 0)
                    if cfg.get("railingStyle") == "vertical_metal":
                        b_cur = bx0 + 0.14
                        while b_cur < bx1 - 0.10:
                            _add_box_to_bm(bm_rail, b_cur, by1 - 0.037, z0, b_cur + 0.022, by1 - 0.015, z0 + rh - 0.04, 0)
                            b_cur += 0.13
                    else:
                        _add_box_to_bm(bm_rail_glass, bx0 + rt, by1 - 0.034, z0 + 0.03, bx1 - rt, by1 - 0.018, z0 + rh - 0.045, 0)
                        _add_box_to_bm(bm_rail_glass, bx0 + 0.018, by0, z0 + 0.03, bx0 + 0.034, by1 - rt, z0 + rh - 0.045, 0)
                        _add_box_to_bm(bm_rail_glass, bx1 - 0.034, by0, z0 + 0.03, bx1 - 0.018, by1 - rt, z0 + rh - 0.045, 0)

        # Concealed louvered AC outdoor unit pockets
        for ac in typ_ac_pockets:
            side = ac["facade"]
            u0 = _cm(ac["xCm"]) if side in ("front", "back") else _cm(ac["yCm"])
            u1 = u0 + _cm(ac["widthCm"])
            if side in ("left", "right") and u0 < front_y + ext_t + 0.15:
                continue
            fixed_c = front_y if side == "front" else (D if side == "back" else (0.0 if side == "left" else W))
            _add_ac_louver_pocket(
                bm_rail,
                bm_ac_unit,
                side,
                u0,
                u1,
                fixed_c,
                z0 + _cm(ac["sillCm"]),
                _cm(ac["heightCm"]),
                _cm(ac["depthCm"]),
                louvers=ac.get("louverCount", 9),
            )

        for c in columns:
            cx, cy = _cm(c["xCm"]), _cm(c["yCm"])
            if cy < front_y + 0.25:
                continue
            cw, cd = _cm(c["widthCm"]) * 0.5, _cm(c["depthCm"]) * 0.5
            _add_box_to_bm(bm_wall, cx - cw, cy - cd, z0, cx + cw, cy + cd, z1 - slab_t, 0)

        _finalize_bm_object(bm_wall, f"Kat_{lv['index']:02d}_Dis_Duvar_ve_Doseme", f_col, [mat_primary], "exterior_wall", lv["index"], bevel_mm)
        if len(bm_clad.verts) > 0:
            _finalize_bm_object(bm_clad, f"Kat_{lv['index']:02d}_Cephe_Derz_Kaplama", f_col, [mat_cladding, mat_accent], "facade_cladding", lv["index"], 1.5)
        else:
            bm_clad.free()
        _finalize_bm_object(bm_frame, f"Kat_{lv['index']:02d}_Pencere_Dograma", f_col, [mat_frame], "window_frame", lv["index"], 0.8)
        _finalize_bm_object(bm_glass, f"Kat_{lv['index']:02d}_Camlar", f_col, [mat_glass], "window_glass", lv["index"], 0.0)
        if len(bm_sill.verts) > 0:
            _finalize_bm_object(bm_sill, f"Kat_{lv['index']:02d}_Denizlikler", f_col, [mat_sill], "sill", lv["index"], 1.0)
        else:
            bm_sill.free()
        if len(bm_bal_slab.verts) > 0:
            _finalize_bm_object(bm_bal_slab, f"Kat_{lv['index']:02d}_Balkon_Doseme", f_col, [mat_bal_floor], "balcony_slab", lv["index"], 1.5)
        else:
            bm_bal_slab.free()
        if len(bm_rail.verts) > 0:
            _finalize_bm_object(bm_rail, f"Kat_{lv['index']:02d}_Korkuluk_ve_Klima_Panjur", f_col, [mat_frame], "railing_metal", lv["index"], 0.8)
        else:
            bm_rail.free()
        if len(bm_rail_glass.verts) > 0:
            _finalize_bm_object(bm_rail_glass, f"Kat_{lv['index']:02d}_Korkuluk_Cam", f_col, [mat_rail_glass], "railing_glass", lv["index"], 0.0)
        else:
            bm_rail_glass.free()
        if len(bm_ac_unit.verts) > 0:
            _finalize_bm_object(bm_ac_unit, f"Kat_{lv['index']:02d}_Klima_Dis_Uniteler", f_col, [mat_ac_unit], "ac_unit", lv["index"], 1.0)
        else:
            bm_ac_unit.free()
        if len(bm_bal_led.verts) > 0:
            _finalize_bm_object(bm_bal_led, f"Kat_{lv['index']:02d}_Balkon_Spot_LED", f_col, [mat_led_3000k], "light_fixture", lv["index"], 0.0)
        else:
            bm_bal_led.free()
        created_objects += 6

        # Full interior room partitions WITH passable doorways + armored steel entry doors + showcase trim!
        if cfg.get("buildInteriorPartitions"):
            bm_int = bmesh.new()
            bm_doors = bmesh.new()
            z_ceil = z1 - slab_t
            for r in typ_rooms:
                rx0 = _cm(r["xCm"])
                ry0 = max(front_y + ext_t, _cm(r["yCm"]))
                rx1 = rx0 + _cm(r["widthCm"])
                ry1 = _cm(r["yCm"] + r["depthCm"])
                if ry1 - ry0 < 0.5:
                    continue
                f_idx = 2 if r["kind"] == "bathroom" else 0
                _add_box_to_bm(bm_int, rx0, ry0, z0, rx1, ry1, z0 + 0.02, f_idx)
                # Showcase floor receives architectural baseboards (süpürgelik), curtain pelmets & recessed 3000K ceiling coves!
                if lv["index"] == showcase_idx:
                    # 9 cm high baseboards along room perimeter
                    _add_box_to_bm(bm_int, rx0, ry0, z0 + 0.02, rx1, ry0 + 0.018, z0 + 0.11, 1)
                    _add_box_to_bm(bm_int, rx0, ry1 - 0.018, z0 + 0.02, rx1, ry1, z0 + 0.11, 1)
                    if r["kind"] in ("living", "master_bedroom"):
                        # Dropped plasterboard ceiling cove (asma tavan bandı + gizli perde havuzu + 3000K LED)
                        _add_box_to_bm(bm_int, rx0 + 0.02, ry0 + 0.22, z_ceil - 0.14, rx1 - 0.02, ry0 + 0.52, z_ceil, 1)
                        _add_box_to_bm(bm_int, rx0 + 0.30, ry0 + 0.52, z_ceil - 0.12, rx1 - 0.30, ry0 + 0.56, z_ceil - 0.09, 3)

            for iw in typ_int_walls:
                if is_setback and _cm(iw["y1Cm"]) < front_y + ext_t and _cm(iw["y2Cm"]) < front_y + ext_t:
                    continue
                _build_interior_partition_with_doors(bm_int, bm_doors, iw, z0, z_ceil)

            _finalize_bm_object(bm_int, f"Kat_{lv['index']:02d}_Ic_Bolme_ve_Parkeler", f_col, [mat_apt_floor, mat_int_wall, mat_lobby, mat_led_3000k], "interior_partitions", lv["index"], 0.0)
            if len(bm_doors.verts) > 0:
                _finalize_bm_object(bm_doors, f"Kat_{lv['index']:02d}_Ic_ve_Celik_Kapilar", f_col, [mat_int_door, mat_accent], "door", lv["index"], 0.8)
            else:
                bm_doors.free()
            created_objects += 2

        if is_twilight:
            bm_glow = bmesh.new()
            _add_box_to_bm(bm_glow, 0.8, front_y + 1.2, z1 - slab_t - 0.08, W - 0.8, front_y + 2.4, z1 - slab_t - 0.04, 0)
            _finalize_bm_object(bm_glow, f"Kat_{lv['index']:02d}_Aksam_Ic_Isik", f_col, [mat_twilight], "twilight_glow", lv["index"], 0.0)

    # ------------------------------------------------------------------
    # 6. PARAPET FLAT ROOF, COPING & ELEVATOR PENTHOUSE TOWER
    # ------------------------------------------------------------------
    bm_roof = bmesh.new()
    pt_t = _cm(roof["parapetThicknessCm"])
    par_h = _cm(roof["parapetHeightCm"])
    cop_o = _cm(roof["copingOverhangCm"])
    roof_front_y = base_front_y + (_cm(normal_levels[-1].get("setbackDepthCm", 0)) if normal_levels else 0.0)

    if roof["hasPenthouseCore"]:
        # Preserve stairwell & elevator shaft cutouts into roof penthouse tower!
        for sp in typ_slab_pieces:
            sy0 = max(roof_front_y, _cm(sp["yCm"]))
            sy1 = _cm(sp["yCm"] + sp["depthCm"])
            if sy1 > sy0 + 0.02:
                _add_box_to_bm(bm_roof, _cm(sp["xCm"]), sy0, roof_z - slab_t, _cm(sp["xCm"] + sp["widthCm"]), sy1, roof_z, 0)
    else:
        _add_box_to_bm(bm_roof, 0.0, roof_front_y, roof_z - slab_t, W, D, roof_z, 0)

    # Perimeter parapet walls + coping cap (harpuşta)
    _add_box_to_bm(bm_roof, 0.0, roof_front_y, roof_z, W, roof_front_y + pt_t, roof_z + par_h, 1)
    _add_box_to_bm(bm_roof, 0.0, D - pt_t, roof_z, W, D, roof_z + par_h, 1)
    _add_box_to_bm(bm_roof, 0.0, roof_front_y + pt_t, roof_z, pt_t, D - pt_t, roof_z + par_h, 1)
    _add_box_to_bm(bm_roof, W - pt_t, roof_front_y + pt_t, roof_z, W, D - pt_t, roof_z + par_h, 1)

    cz0, cz1 = roof_z + par_h, roof_z + par_h + 0.065
    left_cop = cop_o if "left" in exposed_facades else 0.0
    right_cop = cop_o if "right" in exposed_facades else 0.0
    _add_box_to_bm(bm_roof, -left_cop, roof_front_y - cop_o, cz0, W + right_cop, roof_front_y + pt_t + cop_o, cz1, 2)
    _add_box_to_bm(bm_roof, -left_cop, D - pt_t - cop_o, cz0, W + right_cop, D + cop_o, cz1, 2)
    _add_box_to_bm(bm_roof, -left_cop, roof_front_y + pt_t, cz0, pt_t + cop_o, D - pt_t, cz1, 2)
    _add_box_to_bm(bm_roof, W - pt_t - cop_o, roof_front_y + pt_t, cz0, W + right_cop, D - pt_t, cz1, 2)

    if roof["hasPenthouseCore"]:
        ph = roof["penthouseRectCm"]
        px0, py0 = _cm(ph["xCm"]), _cm(ph["yCm"])
        px1, py1 = px0 + _cm(ph["widthCm"]), py0 + _cm(ph["depthCm"])
        ph_z1 = roof_z + _cm(roof["penthouseHeightCm"])
        _add_box_to_bm(bm_roof, px0, py0, roof_z, px1, py1, ph_z1, 1)
        _add_box_to_bm(bm_roof, px0 - 0.08, py0 - 0.08, ph_z1, px1 + 0.08, py1 + 0.08, ph_z1 + 0.12, 2)

    ms = roof["mechanicalScreenRectCm"]
    mx0, my0 = _cm(ms["xCm"]), _cm(ms["yCm"])
    mx1, my1 = mx0 + _cm(ms["widthCm"]), my0 + _cm(ms["depthCm"])
    _add_box_to_bm(bm_roof, mx0, my0, roof_z, mx1, my0 + 0.06, roof_z + 1.35, 2)
    _add_box_to_bm(bm_roof, mx0, my1 - 0.06, roof_z, mx1, my1, roof_z + 1.35, 2)
    _add_box_to_bm(bm_roof, mx0, my0, roof_z, mx0 + 0.06, my1, roof_z + 1.35, 2)
    _add_box_to_bm(bm_roof, mx1 - 0.06, my0, roof_z, mx1, my1, roof_z + 1.35, 2)

    _finalize_bm_object(bm_roof, "Cati_Parapet_Harpusta_ve_Kule", col_roof, [mat_roof, mat_primary, mat_coping], "roof_parapet", cfg["normalFloors"] + 1, bevel_mm)
    created_objects += 1

    # ------------------------------------------------------------------
    # 7. RENDER ENGINE, SKY, 6 ARCHITECTURAL CAMERAS & OPTIONAL 8S VIDEO FLYBY
    # ------------------------------------------------------------------
    _setup_render_and_sky(cfg)
    cams = []
    for cs in APT_SPEC["cameras"]:
        cams.append(_create_two_point_camera(cs, col_cam))
    if cams:
        bpy.context.scene.camera = cams[0]

    video_cam_name = None
    if cfg.get("includeVideoCameraPath"):
        vcam = _create_architectural_video_flyby(W, D, float(metrics["aboveGroundHeightM"]), col_cam)
        video_cam_name = vcam.name

    report = {
        "ok": True,
        "schemaVersion": "2.0",
        "projectName": APT_SPEC["projectName"],
        "buildingConfiguration": cfg["buildingConfiguration"],
        "parcelOrder": cfg["parcelOrder"],
        "lightingMood": cfg["lightingMood"],
        "totalFloors": metrics["totalFloorCount"],
        "totalUnits": metrics["totalUnits"],
        "totalShops": metrics["totalShops"],
        "aboveGroundHeightM": metrics["aboveGroundHeightM"],
        "grossAreaM2": metrics["grossBuildingAreaM2"],
        "createdObjects": created_objects,
        "cameras": [c.name for c in cams],
        "videoCamera": video_cam_name,
        "spatialIntegrity": APT_SPEC["spatialIntegrity"],
        "spatialQaCompatible": True,
        "aiFurnishingManifest": APT_SPEC["aiFurnishingManifest"],
    }
    print("${APARTMENT_BUILD_JSON_START}")
    print(json.dumps(report, ensure_ascii=False))
    print("${APARTMENT_BUILD_JSON_END}")
    return report


if __name__ == "__main__":
    build_apartment_building()
`;
}
