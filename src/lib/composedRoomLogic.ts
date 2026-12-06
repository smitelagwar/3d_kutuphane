import type {
  ArchitecturalAsset,
  ComposedRoomPlacement,
  ComposedRoomSpec,
  MaterialFinish,
  PatternVariant,
} from './catalogTypes';

export interface PlacementFootprintBox {
  assetId: string;
  roleLabel: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
}

export interface RoomValidationIssue {
  roomId: string;
  severity: 'error' | 'warning';
  code: 'MISSING_ASSET' | 'OUT_OF_BOUNDS' | 'NEGATIVE_Y' | 'OVERLAP';
  message: string;
}

export interface RoomValidationResult {
  valid: boolean;
  issues: RoomValidationIssue[];
  resolvedCount: number;
  totalPlacements: number;
}

/**
 * Computes the world-space axis-aligned bounding box (in cm, room-centered XZ, floor Y=0)
 * of a placed catalog asset, accounting for Y rotation and optional scale override.
 */
export function computePlacementWorldBox(
  placement: ComposedRoomPlacement,
  catalogAsset: ArchitecturalAsset,
): PlacementFootprintBox {
  const scale = placement.scaleOverride ?? 1;
  const w = catalogAsset.dimensionsCm.width * scale;
  const d = catalogAsset.dimensionsCm.depth * scale;
  const h = catalogAsset.dimensionsCm.height * scale;

  const rad = (placement.rotYDeg * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));

  const rotW = w * cos + d * sin;
  const rotD = w * sin + d * cos;

  return {
    assetId: placement.assetId,
    roleLabel: placement.roleLabel,
    minX: placement.xCm - rotW / 2,
    maxX: placement.xCm + rotW / 2,
    minZ: placement.zCm - rotD / 2,
    maxZ: placement.zCm + rotD / 2,
    minY: placement.yCm,
    maxY: placement.yCm + h,
  };
}

/**
 * Checks whether two placed furniture items overlap significantly in 3D space.
 * Uses a small architectural contact margin (default 8 cm) so items pushed flush against
 * adjacent pieces (e.g. nightstand next to bed, chairs tucked near dining table) never false-positive.
 */
export function boxesOverlap3D(
  a: PlacementFootprintBox,
  b: PlacementFootprintBox,
  marginCm = 8,
): boolean {
  const overlapX = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
  const overlapZ = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
  const overlapY = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
  return overlapX > marginCm && overlapZ > marginCm && overlapY > marginCm;
}

/**
 * Validates a composed room spec against the full catalog asset map:
 * - Every referenced assetId must exist in the catalog.
 * - Every placement must stay inside the room's architectural footprint (with wall-mount tolerance).
 * - Floor elevations must be non-negative (no sinking below floor slab).
 * - Non-overlapping primary floor furniture must not collide with each other.
 */
export function validateComposedRoom(
  roomId: string,
  spec: ComposedRoomSpec,
  catalogById: ReadonlyMap<string, ArchitecturalAsset>,
): RoomValidationResult {
  const issues: RoomValidationIssue[] = [];
  const halfW = spec.shell.widthCm / 2;
  const halfD = spec.shell.depthCm / 2;
  const wallToleranceCm = 14;

  const solidFloorBoxes: PlacementFootprintBox[] = [];
  let resolvedCount = 0;

  for (const placement of spec.placements) {
    const subAsset = catalogById.get(placement.assetId);
    if (!subAsset) {
      issues.push({
        roomId,
        severity: 'error',
        code: 'MISSING_ASSET',
        message: `Placement '${placement.roleLabel}' references unknown assetId '${placement.assetId}'`,
      });
      continue;
    }

    resolvedCount += 1;

    if (placement.yCm < -0.5) {
      issues.push({
        roomId,
        severity: 'error',
        code: 'NEGATIVE_Y',
        message: `Placement '${placement.roleLabel}' (${placement.assetId}) has negative yCm=${placement.yCm}`,
      });
    }

    const box = computePlacementWorldBox(placement, subAsset);
    if (
      box.minX < -halfW - wallToleranceCm ||
      box.maxX > halfW + wallToleranceCm ||
      box.minZ < -halfD - wallToleranceCm ||
      box.maxZ > halfD + wallToleranceCm
    ) {
      issues.push({
        roomId,
        severity: 'error',
        code: 'OUT_OF_BOUNDS',
        message: `Placement '${placement.roleLabel}' (${placement.assetId}) exceeds room bounds [${-halfW}..${halfW}] x [${-halfD}..${halfD}]: X=[${Math.round(box.minX)}..${Math.round(box.maxX)}], Z=[${Math.round(box.minZ)}..${Math.round(box.maxZ)}]`,
      });
    }

    const isRugOrOverlay =
      placement.allowOverlap === true ||
      subAsset.placement === 'ceiling' ||
      subAsset.placement === 'wall-mounted' ||
      subAsset.archetype === 'modern_rug' ||
      subAsset.dimensionsCm.height <= 4;

    if (!isRugOrOverlay) {
      solidFloorBoxes.push(box);
    }
  }

  for (let i = 0; i < solidFloorBoxes.length; i += 1) {
    for (let j = i + 1; j < solidFloorBoxes.length; j += 1) {
      if (boxesOverlap3D(solidFloorBoxes[i], solidFloorBoxes[j], 10)) {
        issues.push({
          roomId,
          severity: 'error',
          code: 'OVERLAP',
          message: `Collision between '${solidFloorBoxes[i].roleLabel}' (${solidFloorBoxes[i].assetId}) and '${solidFloorBoxes[j].roleLabel}' (${solidFloorBoxes[j].assetId})`,
        });
      }
    }
  }

  return {
    valid: issues.length === 0,
    issues,
    resolvedCount,
    totalPlacements: spec.placements.length,
  };
}

/**
 * Resolves the unique Bill of Materials (BOM) entries for a composed room,
 * grouping repeated items (e.g. 4x dining chair, 3x bar stool) with exact quantities.
 */
export interface ComposedRoomBomItem {
  assetId: string;
  asset: ArchitecturalAsset;
  roleLabels: string[];
  quantity: number;
}

export function buildComposedRoomBom(
  spec: ComposedRoomSpec,
  catalogById: ReadonlyMap<string, ArchitecturalAsset>,
): ComposedRoomBomItem[] {
  const byId = new Map<string, ComposedRoomBomItem>();
  for (const placement of spec.placements) {
    const subAsset = catalogById.get(placement.assetId);
    if (!subAsset) continue;
    const existing = byId.get(placement.assetId);
    if (existing) {
      existing.quantity += 1;
      if (!existing.roleLabels.includes(placement.roleLabel)) {
        existing.roleLabels.push(placement.roleLabel);
      }
    } else {
      byId.set(placement.assetId, {
        assetId: placement.assetId,
        asset: subAsset,
        roleLabels: [placement.roleLabel],
        quantity: 1,
      });
    }
  }
  return Array.from(byId.values());
}

function hexToLinearRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const toLin = (c: number) => Number((c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4).toFixed(4));
  return [toLin(r || 0.5), toLin(g || 0.5), toLin(b || 0.5)];
}

/**
 * Generates a runnable Blender 4.x Python (bpy) script for a curated Composed Room:
 * 1) Builds the architectural room shell (floor, back & left cutaway walls, baseboards, island/cabinetry) in metric Z-up.
 * 2) Downloads and imports every real catalog GLB/CAD sub-asset at its exact architectural coordinate & rotation.
 */
export function buildComposedRoomBlenderScript(
  roomAsset: ArchitecturalAsset,
  finish: MaterialFinish,
  pattern: PatternVariant,
  origin: { x: number; y: number; z: number },
  baseUrl: string,
  catalogById?: ReadonlyMap<string, ArchitecturalAsset>,
): string {
  const spec = roomAsset.composedRoom;
  if (!spec) return '';

  const pyName = (roomAsset.slug || roomAsset.id).replace(/[^a-zA-Z0-9_]/g, '_');
  const wM = Number((spec.shell.widthCm / 100).toFixed(3));
  const dM = Number((spec.shell.depthCm / 100).toFixed(3));
  const hM = Number((spec.shell.heightCm / 100).toFixed(3));

  const wallHex = finish.partFinishes?.primary.hex || spec.shell.wallColorHex;
  const floorHex = finish.partFinishes?.secondary.hex || spec.shell.floorTintHex;
  const accentHex = finish.partFinishes?.accent.hex || spec.shell.cabinetPrimaryHex || spec.shell.accentWallColorHex;
  const [wr, wg, wb] = hexToLinearRgbTuple(wallHex);
  const [fr, fg, fb] = hexToLinearRgbTuple(floorHex);
  const [ar, ag, ab] = hexToLinearRgbTuple(accentHex);

  const cleanBase = baseUrl.replace(/\/$/, '');
  const placementLines = spec.placements
    .map((p, idx) => {
      const sub = catalogById?.get(p.assetId);
      const gltfUrl = sub?.modelSource?.gltfUrl
        ? sub.modelSource.gltfUrl.startsWith('http')
          ? sub.modelSource.gltfUrl
          : `${cleanBase}${sub.modelSource.gltfUrl}`
        : `${cleanBase}/api/v1/catalog/${p.assetId}/blender-script`;
      // Convert Three.js Y-up (x, y, z) to Blender Z-up (x, -z, y)
      const bx = Number((p.xCm / 100).toFixed(3));
      const by = Number((-p.zCm / 100).toFixed(3));
      const bz = Number((p.yCm / 100).toFixed(3));
      const rz = Number(p.rotYDeg.toFixed(1));
      const isGlb = Boolean(sub?.modelSource?.gltfUrl);
      const finishKey = p.finishId ?? sub?.defaultFinishId ?? '';
      const dims = sub?.dimensionsCm ?? { width: 100, depth: 60, height: 80 };
      const tw = Number((dims.width / 100).toFixed(3));
      const td = Number((dims.depth / 100).toFixed(3));
      const th = Number((dims.height / 100).toFixed(3));
      const placementMode = sub?.placement ?? 'floor';
      return `    {"idx": ${idx + 1}, "id": ${JSON.stringify(p.assetId)}, "role": ${JSON.stringify(p.roleLabel)}, "finish_id": ${JSON.stringify(finishKey)}, "loc": (${bx}, ${by}, ${bz}), "rot_z_deg": ${rz}, "target_m": (${tw}, ${td}, ${th}), "placement": ${JSON.stringify(placementMode)}, "is_glb": ${isGlb ? 'True' : 'False'}, "url": ${JSON.stringify(gltfUrl)}},`;
    })
    .join('\n');

  const islandBlock = spec.shell.kitchenIsland
    ? `
    # Şelale Mutfak Adası (${spec.shell.kitchenIsland.widthCm}x${spec.shell.kitchenIsland.depthCm} cm)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(${Number((spec.shell.kitchenIsland.centerXCm / 100).toFixed(3))}, ${Number((-spec.shell.kitchenIsland.centerZCm / 100).toFixed(3))}, ${Number(((spec.shell.kitchenIsland.heightCm ?? 90) / 200).toFixed(3))}))
    island = bpy.context.active_object
    island.name = "${pyName}_Kitchen_Island"
    island.scale = (${Number((spec.shell.kitchenIsland.widthCm / 100).toFixed(3))}, ${Number((spec.shell.kitchenIsland.depthCm / 100).toFixed(3))}, ${Number(((spec.shell.kitchenIsland.heightCm ?? 90) / 100).toFixed(3))})
    _link_shell(island, mat_accent)`
    : '';

  const safeRoomDocName = roomAsset.name.replace(/"""/g, "'''");
  const safeRoomDocBrand = roomAsset.brandStyle.replace(/"""/g, "'''");

  return `"""
MimarKatalog — Blender 5.3 Hazır Kompoze Oda Tasarımı Oluşturucu (4.2+ Uyumlu)
Oda: ${safeRoomDocName} (${safeRoomDocBrand})
Stil: ${spec.designStyle} | Ölçü: ${spec.shell.widthCm}x${spec.shell.depthCm}x${spec.shell.heightCm} cm
Tema: ${finish.label} (${wallHex} / ${floorHex} / ${accentHex}) | Doku: ${pattern.label}
İçerdiği Hazır Katalog Modeli: ${spec.placements.length} parça
"""
import bpy
import math
import os
import tempfile
import urllib.request
from mathutils import Matrix, Vector

def _ensure_object_mode():
    active = bpy.context.active_object
    if active is not None and active.mode != "OBJECT":
        try:
            bpy.ops.object.mode_set(mode="OBJECT")
        except Exception:
            pass

def _ensure_mat_nodes(mat):
    if bpy.app.version < (5, 0, 0) and hasattr(mat, "use_nodes"):
        mat.use_nodes = True
    return getattr(mat, "node_tree", None)

def _apply_scale_to_mesh(obj):
    if obj.type != "MESH" or obj.data is None:
        return
    sx, sy, sz = obj.scale
    if abs(sx - 1.0) > 1e-6 or abs(sy - 1.0) > 1e-6 or abs(sz - 1.0) > 1e-6:
        obj.data.transform(Matrix.Diagonal((sx, sy, sz, 1.0)))
        obj.scale = (1.0, 1.0, 1.0)
        obj.data.update()

def make_mat(name, rgba, rough=0.55, metal=0.0):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    nt = _ensure_mat_nodes(mat)
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None) if nt else None
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = metal
    return mat

def _normalize_imported_to_metric(imported_objs, anchor, target_m, placement):
    meshes = [o for o in imported_objs if o.type == "MESH" and o.data and len(o.data.vertices) > 0]
    if not meshes:
        return
    bpy.context.view_layer.update()
    xs, ys, zs = [], [], []
    for m in meshes:
        for corner in m.bound_box:
            wc = m.matrix_world @ Vector(corner)
            xs.append(wc.x)
            ys.append(wc.y)
            zs.append(wc.z)
    cur_x = max(xs) - min(xs)
    cur_y = max(ys) - min(ys)
    cur_z = max(zs) - min(zs)
    cur_max = max(cur_x, cur_y, cur_z, 1e-4)
    tgt_max = max(target_m[0], target_m[1], target_m[2], 0.05)
    scale_fac = tgt_max / cur_max
    if abs(scale_fac - 1.0) > 0.08:
        anchor.scale = (scale_fac, scale_fac, scale_fac)
        bpy.context.view_layer.update()
    # Dünya koordinatında (root origin dahil) Z=0 zemin / duvar / tavan kotuna tam hizala
    target_world = anchor.matrix_world.translation.copy()
    xs, ys, zs = [], [], []
    for m in meshes:
        for corner in m.bound_box:
            wc = m.matrix_world @ Vector(corner)
            xs.append(wc.x)
            ys.append(wc.y)
            zs.append(wc.z)
    cx = (min(xs) + max(xs)) * 0.5
    cy = (min(ys) + max(ys)) * 0.5
    ref_z = max(zs) if placement == "ceiling" else ((min(zs) + max(zs)) * 0.5 if placement == "wall-mounted" else min(zs))
    anchor.location.x += (target_world.x - cx)
    anchor.location.y += (target_world.y - cy)
    anchor.location.z += (target_world.z - ref_z)

def build_${pyName}(origin=(${origin.x}, ${origin.y}, ${origin.z})):
    _ensure_object_mode()
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0

    col_name = "MimarKatalog_${pyName}"
    col = bpy.data.collections.get(col_name) or bpy.data.collections.new(col_name)
    if col.name not in scene.collection.children:
        scene.collection.children.link(col)

    root = bpy.data.objects.new("${pyName}_RoomRoot", None)
    root.empty_display_type = "PLAIN_AXES"
    root.location = origin
    col.objects.link(root)

    mat_wall = make_mat("${pyName}_Wall", (${wr}, ${wg}, ${wb}, 1.0), 0.78, 0.0)
    mat_floor = make_mat("${pyName}_Floor", (${fr}, ${fg}, ${fb}, 1.0), 0.48, 0.02)
    mat_accent = make_mat("${pyName}_Accent", (${ar}, ${ag}, ${ab}, 1.0), 0.42, 0.05)

    def _link_shell(obj, mat):
        _apply_scale_to_mesh(obj)
        obj.data.materials.append(mat)
        for _c in list(obj.users_collection):
            _c.objects.unlink(obj)
        col.objects.link(obj)
        obj.parent = root

    # Mimari Döşeme & İki Kesit Duvar (${wM}m x ${dM}m x ${hM}m — Uygulanmış 1:1 Metrik UV)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, -0.06))
    floor_obj = bpy.context.active_object
    floor_obj.name = "${pyName}_FloorSlab"
    floor_obj.scale = (${wM}, ${dM}, 0.12)
    _link_shell(floor_obj, mat_floor)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, ${Number((dM / 2 + 0.06).toFixed(3))}, ${Number((hM / 2).toFixed(3))}))
    back_wall = bpy.context.active_object
    back_wall.name = "${pyName}_BackWall"
    back_wall.scale = (${Number((wM + 0.12).toFixed(3))}, 0.12, ${hM})
    _link_shell(back_wall, mat_wall)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(${Number((-wM / 2 - 0.06).toFixed(3))}, 0.0, ${Number((hM / 2).toFixed(3))}))
    left_wall = bpy.context.active_object
    left_wall.name = "${pyName}_LeftWall"
    left_wall.scale = (0.12, ${dM}, ${hM})
    _link_shell(left_wall, mat_wall)
${islandBlock}

    # Hazır Katalog Mobilya & Ankastre Yerleşim Listesi (${spec.placements.length} parça)
    placements = [
${placementLines}
    ]

    for item in placements:
        if item["is_glb"]:
            ext = ".gltf" if item["url"].lower().endswith(".gltf") else ".glb"
            tmp_glb = os.path.join(tempfile.gettempdir(), f"mk_{item['id']}{ext}")
            try:
                if not os.path.exists(tmp_glb):
                    req = urllib.request.Request(item["url"], headers={"User-Agent": "MimarKatalog-Blender/5.3"})
                    with urllib.request.urlopen(req, timeout=60) as resp, open(tmp_glb, "wb") as fp:
                        fp.write(resp.read())
                before = set(bpy.data.objects)
                bpy.ops.import_scene.gltf(filepath=tmp_glb)
                imported = [o for o in bpy.data.objects if o not in before]
                anchor = bpy.data.objects.new(f"{item['idx']:02d}_{item['id']}", None)
                anchor.location = item["loc"]
                anchor.rotation_euler = (0.0, 0.0, math.radians(item["rot_z_deg"]))
                anchor.parent = root
                col.objects.link(anchor)
                for obj in imported:
                    for _c in list(obj.users_collection):
                        _c.objects.unlink(obj)
                    col.objects.link(obj)
                    if obj.parent is None:
                        obj.parent = anchor
                _normalize_imported_to_metric(imported, anchor, item["target_m"], item["placement"])
            except Exception as exc:
                print(f"Uyarı ({item['id']}): {exc}")
        else:
            anchor = bpy.data.objects.new(f"{item['idx']:02d}_{item['id']}_CAD", None)
            anchor.location = item["loc"]
            anchor.rotation_euler = (0.0, 0.0, math.radians(item["rot_z_deg"]))
            anchor.parent = root
            col.objects.link(anchor)

    # 24mm 2-Nokta Perspektif Mimari İç Mekan Kamerası (Numpad 0 ile anında önizle)
    cam_data = bpy.data.cameras.get("${pyName}_Cam") or bpy.data.cameras.new("${pyName}_Cam")
    cam_data.lens = 24.0
    cam_data.sensor_width = 36.0
    cam_data.shift_y = 0.04
    cam_obj = bpy.data.objects.get("${pyName}_Cam") or bpy.data.objects.new("${pyName}_Cam", cam_data)
    if cam_obj.name not in col.objects:
        col.objects.link(cam_obj)
    cam_obj.parent = root
    cam_obj.location = (${Number((wM * 0.44).toFixed(3))}, ${Number((-dM * 0.46).toFixed(3))}, ${Number(Math.min(hM * 0.56, 1.55).toFixed(3))})
    _aim = Vector((${Number((-wM * 0.1).toFixed(3))}, ${Number((dM * 0.12).toFixed(3))}, ${Number((hM * 0.4).toFixed(3))})) - cam_obj.location
    cam_obj.rotation_euler = _aim.to_track_quat("-Z", "Y").to_euler()
    cam_obj.rotation_euler.x = math.radians(90.0)
    cam_obj.rotation_euler.y = 0.0
    scene.camera = cam_obj

    print("MimarKatalog: '${roomAsset.name}' (${spec.placements.length} hazır model) Blender 5.3 sahnesine 1:1 metrik ölçekle kuruldu.")
    return root

if __name__ == "__main__":
    build_${pyName}()
`;
}
