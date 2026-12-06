/**
 * MimarKatalog — Blender 5.3 Native N-Panel Add-on Generator
 *
 * Generates a complete, zero-dependency Python 3.13 Blender add-on (.py)
 * that installs cleanly via Edit > Preferences > Add-ons > Install from Disk
 * (or runs directly from the Scripting workspace) in Blender 5.3 / 5.x and 4.2+.
 *
 * Strictly uses Blender 5.x-safe APIs:
 *  - No removed `world.use_nodes` or `action.fcurves`
 *  - Uses `MULTIPLE_SCATTERING` sky type when available
 *  - Turkish-UI-safe node lookups by `node.type`
 *  - Pure Python stdlib (`urllib.request`, `json`, `math`) — immune to Python 3.13 wheel ABI breaks
 */

export function generateBlender53AddonScript(
  baseUrl: string = 'http://localhost:3000',
): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const escapedBase = cleanBase.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

  return `# -*- coding: utf-8 -*-
# MimarKatalog — Blender 5.3 Mimari 3D Katalog & Sahne Koprusu Eklentisi
# Kurulum: Blender 5.3 > Edit > Preferences > Add-ons > Install from Disk...
#          veya Scripting sekmesinde yapistirip "Run Script" (Alt+P) calistirin.
# Python 3.13 uyumlu, sifir harici kutuphane (pure stdlib + bpy).

bl_info = {
    "name": "MimarKatalog — Mimari 3D Katalog & Sahne Koprusu",
    "author": "MimarKatalog",
    "version": (5, 3, 0),
    "blender": (4, 2, 0),
    "location": "View3D > N-Panel > MimarKatalog",
    "description": (
        "Blender 5.3 (Python 3.13) & 4.2+ uyumlu canli mimari 3D katalog arama, "
        "1:1 metrik GLB ice aktarma, web Sahne senkronizasyonu ve Cycles GPU/AgX mimari studiyo kurulumu."
    ),
    "category": "Import-Export",
}

import json
import math
import urllib.error
import urllib.parse
import urllib.request
import bpy
from mathutils import Vector

DEFAULT_SERVER_URL = "${escapedBase}"
USER_AGENT = "MimarKatalog-Blender/5.3"


# ---------------------------------------------------------------------------
# Blender 5.x / 4.2+ Guvenli Yardimcilar
# ---------------------------------------------------------------------------

def _http_get_text(url: str, timeout: int = 25) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8", errors="replace")


def _ensure_world_node_tree(world):
    """Blender 5.0+ world.use_nodes kaldirildi; 4.x ve 5.x uyumlu node_tree erisimi."""
    if bpy.app.version < (5, 0, 0) and hasattr(world, "use_nodes"):
        world.use_nodes = True
    return world.node_tree


def _ensure_object_mode():
    active = bpy.context.active_object
    if active is not None and active.mode != "OBJECT":
        try:
            bpy.ops.object.mode_set(mode="OBJECT")
        except Exception:
            pass


def _enable_best_cycles_gpu(scene) -> str:
    """Blender 5.3 Cycles GPU arka ucunu (OPTIX/CUDA/HIP/METAL/ONEAPI) otomatik etkinlestirir."""
    try:
        cycles_addon = bpy.context.preferences.addons.get("cycles")
        prefs = cycles_addon.preferences if cycles_addon else None
        if prefs is not None:
            for backend in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
                try:
                    prefs.compute_device_type = backend
                    prefs.get_devices()
                    gpu_devs = [d for d in prefs.devices if d.type == backend]
                    if gpu_devs:
                        for dev in prefs.devices:
                            dev.use = dev.type in (backend, "CPU")
                        scene.cycles.device = "GPU"
                        return backend
                except Exception:
                    continue
    except Exception:
        pass
    scene.cycles.device = "CPU"
    return "CPU"


def _set_first_valid_enum(obj, prop_name: str, candidates):
    """Enum degerini Blender surumune gore guvenle atar."""
    prop = obj.bl_rna.properties.get(prop_name)
    if prop is None:
        return None
    valid = {item.identifier for item in prop.enum_items}
    for cand in candidates:
        if cand in valid:
            setattr(obj, prop_name, cand)
            return cand
    return None


# ---------------------------------------------------------------------------
# Veri Yapilari (PropertyGroups)
# ---------------------------------------------------------------------------

class MimarKatalogResultItem(bpy.types.PropertyGroup):
    asset_id: bpy.props.StringProperty(name="ID", default="")
    name: bpy.props.StringProperty(name="Ad", default="")
    category: bpy.props.StringProperty(name="Kategori", default="")
    dimensions: bpy.props.StringProperty(name="Olcu", default="")
    source_type: bpy.props.StringProperty(name="Kaynak", default="")
    poly_count: bpy.props.StringProperty(name="Poligon", default="")


class MimarKatalogQaIssueItem(bpy.types.PropertyGroup):
    issue_id: bpy.props.StringProperty(name="ID", default="")
    code: bpy.props.StringProperty(name="Kod", default="")
    severity: bpy.props.StringProperty(name="Seviye", default="")
    object_name: bpy.props.StringProperty(name="Nesne", default="")
    message_tr: bpy.props.StringProperty(name="Aciklama", default="")


class MimarKatalogSettings(bpy.types.PropertyGroup):
    server_url: bpy.props.StringProperty(
        name="Sunucu URL",
        description="MimarKatalog web uygulamasi adresi (or. http://localhost:3000)",
        default=DEFAULT_SERVER_URL,
    )
    search_query: bpy.props.StringProperty(
        name="Arama",
        description="Model adi, oda, malzeme veya etiket ara (or. villa, koltuk, mutfak, avize)",
        default="",
    )
    category_filter: bpy.props.EnumProperty(
        name="Kategori",
        items=[
            ("ALL", "Tum Kategoriler", "Tum mimari kategorilerde ara"),
            ("Oda Tasarımları", "Oda Tasarimlari", "Komple kurgulanmis oda sahneleri"),
            ("Salon", "Salon", "Koltuk, sehpa, TV unitesi, hali"),
            ("Yatak Odası", "Yatak Odasi", "Yatak, gardirop, komodin"),
            ("Yemek & Mutfak", "Yemek & Mutfak", "Yemek masasi, sandalye, mutfak dolabi"),
            ("Mutfak Ankastre", "Mutfak Ankastre", "Firin, ocak, davlumbaz, buzdolabi"),
            ("Banyo", "Banyo", "Klozet, lavabo, kuvet, dusakabin, batarya"),
            ("Çamaşır Odası", "Camasir Odasi", "Camasir dolabi, kurutma, utu"),
            ("Antre & Giriş", "Antre & Giris", "Vestiyer, celik kapi, portmanto"),
            ("Mimari & Çalışma", "Mimari & Calisma", "Calisma masasi, kitaplik, kapi, pencere"),
            ("Çocuk & Oyun", "Cocuk & Oyun", "Cocuk odasi, Montessori, oyuncak"),
            ("Elektrik Tesisatı", "Elektrik Tesisati", "Priz, sigorta, kombi, klima"),
            ("Aydınlatma", "Aydinlatma", "Avize, sarkit, aplik, spot, lambader"),
            ("Dekor & Bitki", "Dekor & Bitki", "Vazo, tablo, ic mekan bitkisi"),
            ("Dış Cephe", "Dis Cephe", "Villa dis cephe, pergola, peyzaj"),
        ],
        default="ALL",
    )
    results: bpy.props.CollectionProperty(type=MimarKatalogResultItem)
    active_index: bpy.props.IntProperty(name="Secili Indeks", default=0)
    status_message: bpy.props.StringProperty(
        name="Durum",
        default="Hazir — Arama yapin veya Web Sahne listenizi cekin.",
    )
    sun_elevation_deg: bpy.props.FloatProperty(
        name="Gunes Yuksekligi",
        description="Fiziksel gokyuzu gunes acisi (derece)",
        default=32.0,
        min=2.0,
        max=85.0,
        subtype="NONE",
    )
    sun_rotation_deg: bpy.props.FloatProperty(
        name="Gunes Azimutu",
        description="Fiziksel gokyuzu gunes yonu (derece)",
        default=135.0,
        min=0.0,
        max=360.0,
    )
    camera_lens_mm: bpy.props.FloatProperty(
        name="Odak (mm)",
        description="2-nokta mimari kamera lensi (ic mekan 20-24mm, dis cephe 28-35mm)",
        default=24.0,
        min=14.0,
        max=85.0,
    )
    qa_min_passage_cm: bpy.props.FloatProperty(
        name="Min. Gecis (cm)",
        description="Minimum yuruyus gecis genisligi (varsayilan 70 cm)",
        default=70.0,
        min=40.0,
        max=150.0,
    )
    qa_camera_clearance_cm: bpy.props.FloatProperty(
        name="Kamera Bosluk (cm)",
        description="Kamera onunde gereken minimum acik mesafe",
        default=45.0,
        min=15.0,
        max=150.0,
    )
    qa_visual_markers: bpy.props.BoolProperty(
        name="3D Hata Isaretcisi",
        description="Hata noktalarina MimarKatalog_QA_Markers koleksiyonunda isaretci koyar",
        default=True,
    )
    qa_issues: bpy.props.CollectionProperty(type=MimarKatalogQaIssueItem)
    qa_active_index: bpy.props.IntProperty(name="Secili QA Hatasi", default=0)
    qa_summary: bpy.props.StringProperty(name="QA Ozeti", default="Henuz denetim calistirilmadi.")
    qa_last_json: bpy.props.StringProperty(name="Son QA JSON", default="")


# ---------------------------------------------------------------------------
# Operatorler
# ---------------------------------------------------------------------------

class MIMARKATALOG_OT_search(bpy.types.Operator):
    bl_idname = "mimarkatalog.search"
    bl_label = "Katalogda Ara"
    bl_description = "MimarKatalog API uzerinden canli 3D mimari model ara"

    def execute(self, context):
        st = context.scene.mimarkatalog
        base = st.server_url.strip().rstrip("/")
        if not base:
            self.report({"ERROR"}, "Sunucu URL bos olamaz.")
            return {"CANCELLED"}

        params = {"limit": "30"}
        if st.search_query.strip():
            params["q"] = st.search_query.strip()
        if st.category_filter != "ALL":
            params["category"] = st.category_filter

        url = f"{base}/api/v1/catalog?{urllib.parse.urlencode(params)}"
        try:
            raw = _http_get_text(url, timeout=15)
            payload = json.loads(raw)
        except Exception as err:
            st.status_message = f"Baglanti hatasi: {err}"
            self.report({"ERROR"}, f"MimarKatalog sunucusuna ulasilamadi: {err}")
            return {"CANCELLED"}

        items = payload.get("items", [])
        st.results.clear()
        for entry in items:
            row = st.results.add()
            row.asset_id = str(entry.get("id", ""))
            row.name = str(entry.get("name", "Isimsiz Model"))
            row.category = str(entry.get("category", ""))
            dims = entry.get("dimensionsCm") or {}
            w = dims.get("width", 0)
            d = dims.get("depth", 0)
            h = dims.get("height", 0)
            row.dimensions = f"{w}x{d}x{h} cm"
            row.source_type = "GLB" if entry.get("model3dUrl") else "CAD"
            row.poly_count = str(entry.get("polyEstimate", ""))

        st.active_index = 0
        matched = payload.get("matchedCount", payload.get("count", len(items)))
        total_cat = payload.get("totalCatalog", matched)
        st.status_message = f"{len(items)} / {matched} eslesme (Toplam {total_cat} model)."
        return {"FINISHED"}


class MIMARKATALOG_OT_import_asset(bpy.types.Operator):
    bl_idname = "mimarkatalog.import_asset"
    bl_label = "Secili Modeli 1:1 Ice Aktar"
    bl_description = "Secili modeli Blender 5.3 sahnesine 1:1 gercek metrik olcek ve Z=0 hizasiyla ekler"

    asset_id: bpy.props.StringProperty(default="")

    def execute(self, context):
        st = context.scene.mimarkatalog
        base = st.server_url.strip().rstrip("/")
        target_id = self.asset_id.strip()

        if not target_id:
            if not st.results or st.active_index < 0 or st.active_index >= len(st.results):
                self.report({"WARNING"}, "Once katalogdan bir model arayip secin.")
                return {"CANCELLED"}
            target_id = st.results[st.active_index].asset_id

        script_url = f"{base}/api/v1/catalog/{urllib.parse.quote(target_id)}/blender-script"
        try:
            code = _http_get_text(script_url, timeout=30)
            exec_globals = {"__name__": "__main__", "__file__": f"{target_id}.py"}
            exec(compile(code, f"<mimarkatalog:{target_id}>", "exec"), exec_globals)
        except Exception as err:
            st.status_message = f"Ice aktarma hatasi: {err}"
            self.report({"ERROR"}, f"Model ice aktarilamadi ({target_id}): {err}")
            return {"CANCELLED"}

        st.status_message = f"1:1 metrik olcekle eklendi: {target_id}"
        self.report({"INFO"}, f"MimarKatalog modeli sahneye eklendi: {target_id}")
        return {"FINISHED"}


class MIMARKATALOG_OT_sync_scene(bpy.types.Operator):
    bl_idname = "mimarkatalog.sync_scene"
    bl_label = "Web Sahne Listesini Cek"
    bl_description = "MimarKatalog web uygulamasinda secili olan tum Sahne modellerini tek tikla Blender 5.3'e aktarir"

    def execute(self, context):
        st = context.scene.mimarkatalog
        base = st.server_url.strip().rstrip("/")
        script_url = f"{base}/api/v1/selection/blender-script"
        try:
            code = _http_get_text(script_url, timeout=30)
            exec_globals = {"__name__": "__main__", "__file__": "mimarkatalog_scene.py"}
            exec(compile(code, "<mimarkatalog:scene>", "exec"), exec_globals)
        except urllib.error.HTTPError as http_err:
            if http_err.code == 400:
                st.status_message = "Web Sahne listeniz su an bos. Once web arayuzunden model ekleyin."
                self.report({"WARNING"}, st.status_message)
                return {"CANCELLED"}
            st.status_message = f"HTTP Hatasi {http_err.code}"
            self.report({"ERROR"}, f"Sahne senkronizasyon hatasi: HTTP {http_err.code}")
            return {"CANCELLED"}
        except Exception as err:
            st.status_message = f"Sahne hatasi: {err}"
            self.report({"ERROR"}, f"Web Sahne listesi cekilemedi: {err}")
            return {"CANCELLED"}

        st.status_message = "Web Sahne listesi Blender 5.3 sahnesine aktarildi."
        self.report({"INFO"}, st.status_message)
        return {"FINISHED"}


class MIMARKATALOG_OT_setup_arch_studio(bpy.types.Operator):
    bl_idname = "mimarkatalog.setup_arch_studio"
    bl_label = "Blender 5.3 Mimari Studiyo Kur"
    bl_description = "Cycles GPU, AgX, MULTIPLE_SCATTERING fiziksel gokyuzu ve 2-nokta mimari kamera kurar"

    def execute(self, context):
        _ensure_object_mode()
        scene = context.scene
        st = scene.mimarkatalog

        # 1. Metrik sistem
        scene.unit_settings.system = "METRIC"
        scene.unit_settings.scale_length = 1.0

        # 2. Cycles + GPU + OpenImageDenoise
        scene.render.engine = "CYCLES"
        backend = _enable_best_cycles_gpu(scene)
        scene.cycles.samples = 128
        scene.cycles.use_adaptive_sampling = True
        scene.cycles.adaptive_threshold = 0.015
        scene.cycles.use_denoising = True
        if hasattr(scene.cycles, "denoiser"):
            _set_first_valid_enum(scene.cycles, "denoiser", ("OPENIMAGEDENOISE",))

        # 3. AgX renk yonetimi
        try:
            scene.view_settings.view_transform = "AgX"
            scene.view_settings.look = "AgX - Medium High Contrast"
            scene.view_settings.exposure = 0.0
        except Exception:
            pass

        # 4. Blender 5.3 MULTIPLE_SCATTERING Fiziksel Gokyuzu
        world = scene.world
        if world is None:
            world = bpy.data.worlds.new("MimarKatalog_ArchWorld")
            scene.world = world
        nt = _ensure_world_node_tree(world)
        nt.nodes.clear()

        sky = nt.nodes.new("ShaderNodeTexSky")
        sky.location = (-360, 0)
        sky_mode = _set_first_valid_enum(
            sky, "sky_type", ("MULTIPLE_SCATTERING", "SINGLE_SCATTERING", "NISHITA")
        )
        if hasattr(sky, "sun_disc"):
            sky.sun_disc = True
        if hasattr(sky, "sun_elevation"):
            sky.sun_elevation = math.radians(st.sun_elevation_deg)
        if hasattr(sky, "sun_rotation"):
            sky.sun_rotation = math.radians(st.sun_rotation_deg)
        if hasattr(sky, "air_density"):
            sky.air_density = 1.15
        if hasattr(sky, "dust_density"):
            sky.dust_density = 1.25
        if hasattr(sky, "ozone_density"):
            sky.ozone_density = 1.4

        bg = nt.nodes.new("ShaderNodeBackground")
        bg.location = (-80, 0)
        bg.inputs["Strength"].default_value = 0.35

        out = nt.nodes.new("ShaderNodeOutputWorld")
        out.location = (180, 0)

        nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
        nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

        # 5. 2-Nokta Mimari Perspektif Kamera (Dikey cizgiler jilet gibi duz)
        cam_name = "MimarKatalog_ArchCam"
        cam_obj = bpy.data.objects.get(cam_name)
        if cam_obj is None or cam_obj.type != "CAMERA":
            cam_data = bpy.data.cameras.new(cam_name)
            cam_obj = bpy.data.objects.new(cam_name, cam_data)
            scene.collection.objects.link(cam_obj)
        cam_obj.data.lens = st.camera_lens_mm
        cam_obj.data.sensor_width = 36.0
        cam_obj.data.shift_y = 0.06
        cam_obj.data.clip_start = 0.05
        cam_obj.data.clip_end = 500.0
        cam_obj.location = (0.0, -5.5, 1.52)
        cam_obj.rotation_euler = (math.radians(90.0), 0.0, 0.0)
        scene.camera = cam_obj

        st.status_message = f"Studiyo hazir: Cycles ({backend}) + AgX + {sky_mode or 'Sky'} + {int(st.camera_lens_mm)}mm"
        self.report({"INFO"}, st.status_message)
        return {"FINISHED"}


class MIMARKATALOG_OT_snap_selected_floor(bpy.types.Operator):
    bl_idname = "mimarkatalog.snap_selected_floor"
    bl_label = "Secili Nesneyi Z=0 Zemine Oturt"
    bl_description = "Secili mesh veya hiyerarsiyi dunya koordinatinda tam Z=0.00m zeminine indirir"
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        _ensure_object_mode()
        selected = list(context.selected_objects)
        if not selected:
            self.report({"WARNING"}, "Once en az bir nesne secin.")
            return {"CANCELLED"}

        context.view_layer.update()
        # Kok nesneleri belirle (parent'i secili olan cocuklari cift kaydirma)
        sel_set = set(selected)
        roots = [o for o in selected if o.parent not in sel_set]
        moved = 0

        for root in roots:
            # Hiyerarsideki tum meshleri topla
            stack = [root]
            meshes = []
            while stack:
                cur = stack.pop()
                if cur.type == "MESH":
                    meshes.append(cur)
                stack.extend(cur.children)

            if not meshes:
                continue

            min_z = None
            for obj in meshes:
                for corner in obj.bound_box:
                    wz = (obj.matrix_world @ Vector(corner)).z
                    if min_z is None or wz < min_z:
                        min_z = wz

            if min_z is not None:
                root.location.z -= min_z
                moved += 1

        context.scene.mimarkatalog.status_message = f"{moved} nesne Z=0.00m zeminine oturtuldu."
        self.report({"INFO"}, context.scene.mimarkatalog.status_message)
        return {"FINISHED"}


class MIMARKATALOG_OT_run_spatial_qa(bpy.types.Operator):
    bl_idname = "mimarkatalog.run_spatial_qa"
    bl_label = "Sahneyi Denetle (Spatial QA)"
    bl_description = (
        "Duvara giren mobilya, havada kalan obje, kapi acilim engeli, 70 cm alti dar gecis "
        "ve onu kapanan kameralari denetleyip AI icin JSON raporu uretir"
    )
    bl_options = {"REGISTER", "UNDO"}

    auto_fix: bpy.props.BoolProperty(default=False)

    def execute(self, context):
        st = context.scene.mimarkatalog
        base = st.server_url.strip().rstrip("/")
        if not base:
            self.report({"ERROR"}, "Sunucu URL bos olamaz.")
            return {"CANCELLED"}

        params = {
            "minPassageCm": f"{st.qa_min_passage_cm:.1f}",
            "cameraClearanceCm": f"{st.qa_camera_clearance_cm:.1f}",
            "markers": "true" if st.qa_visual_markers else "false",
            "autoFix": "true" if self.auto_fix else "false",
        }
        qa_url = f"{base}/api/v1/spatial-qa/blender-script?{urllib.parse.urlencode(params)}"
        try:
            code = _http_get_text(qa_url, timeout=25)
            ns = {"__name__": "mimarkatalog_spatial_qa_runtime"}
            exec(compile(code, "<mimarkatalog:spatial_qa>", "exec"), ns)
            report = ns["run_blender_spatial_qa"]()
        except Exception as err:
            st.qa_summary = f"Denetim hatasi: {err}"
            self.report({"ERROR"}, f"Spatial QA calistirilamadi: {err}")
            return {"CANCELLED"}

        st.qa_issues.clear()
        for issue in report.get("issues", []):
            row = st.qa_issues.add()
            row.issue_id = str(issue.get("id", ""))
            row.code = str(issue.get("code", ""))
            row.severity = str(issue.get("severity", "warning"))
            row.object_name = str(issue.get("object_name", ""))
            row.message_tr = str(issue.get("message_tr", ""))
        st.qa_active_index = 0
        st.qa_last_json = json.dumps(report, ensure_ascii=False, indent=2)

        summ = report.get("summary", {})
        crit = summ.get("critical", 0)
        warn = summ.get("warning", 0)
        fixed = summ.get("auto_fixed_count", 0)
        if report.get("passed"):
            st.qa_summary = f"Gecti: 0 kritik, 0 uyari" + (f" ({fixed} oto-duzeltildi)" if fixed else "")
            self.report({"INFO"}, f"MimarKatalog Spatial QA: Sahne temiz ({st.qa_summary}).")
        else:
            st.qa_summary = f"{crit} kritik, {warn} uyari" + (f" ({fixed} oto-duzeltildi)" if fixed else "")
            self.report({"WARNING"}, f"MimarKatalog Spatial QA: {st.qa_summary}. JSON raporu hazir.")
        return {"FINISHED"}


class MIMARKATALOG_OT_select_qa_issue(bpy.types.Operator):
    bl_idname = "mimarkatalog.select_qa_issue"
    bl_label = "Hatali Nesneyi Sec"
    bl_description = "Secili Spatial QA hatasindaki 3D nesneyi sahnede secer ve vurgular"

    def execute(self, context):
        st = context.scene.mimarkatalog
        if not st.qa_issues or st.qa_active_index < 0 or st.qa_active_index >= len(st.qa_issues):
            self.report({"WARNING"}, "Secili bir QA hatasi yok.")
            return {"CANCELLED"}
        target_name = st.qa_issues[st.qa_active_index].object_name
        obj = bpy.data.objects.get(target_name)
        if obj is None:
            self.report({"WARNING"}, f"Nesne sahnede bulunamadi: {target_name}")
            return {"CANCELLED"}
        if obj.name not in context.view_layer.objects:
            self.report({"WARNING"}, f"Nesne aktif View Layer disinda veya gizli koleksiyonda: {target_name}")
            return {"CANCELLED"}
        _ensure_object_mode()
        for o in context.selected_objects:
            o.select_set(False)
        obj.select_set(True)
        context.view_layer.objects.active = obj
        self.report({"INFO"}, f"Secildi: {target_name}")
        return {"FINISHED"}


class MIMARKATALOG_OT_copy_qa_json(bpy.types.Operator):
    bl_idname = "mimarkatalog.copy_qa_json"
    bl_label = "AI JSON Raporunu Kopyala"
    bl_description = "Son Spatial QA JSON raporunu AI'a yapistirmak uzere panoya kopyalar"

    def execute(self, context):
        st = context.scene.mimarkatalog
        if not st.qa_last_json:
            self.report({"WARNING"}, "Once 'Sahneyi Denetle (Spatial QA)' calistirin.")
            return {"CANCELLED"}
        context.window_manager.clipboard = st.qa_last_json
        self.report({"INFO"}, "Spatial QA JSON raporu panoya kopyalandi.")
        return {"FINISHED"}


# ---------------------------------------------------------------------------
# UI Listesi ve N-Panel Arayuzu
# ---------------------------------------------------------------------------

class MIMARKATALOG_UL_results(bpy.types.UIList):
    def draw_item(
        self, context, layout, data, item, icon, active_data, active_propname, index
    ):
        if self.layout_type in {"DEFAULT", "COMPACT"}:
            row = layout.row(align=True)
            row.label(text=item.name, icon="MESH_CUBE" if item.source_type == "GLB" else "MOD_BUILD")
            sub = row.row(align=True)
            sub.alignment = "RIGHT"
            sub.label(text=item.dimensions)
        elif self.layout_type == "GRID":
            layout.alignment = "CENTER"
            layout.label(text="", icon="MESH_CUBE")


class MIMARKATALOG_PT_main(bpy.types.Panel):
    bl_label = "MimarKatalog 5.3"
    bl_idname = "MIMARKATALOG_PT_main"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "MimarKatalog"

    def draw(self, context):
        layout = self.layout
        st = context.scene.mimarkatalog

        # Sunucu baglantisi
        box_conn = layout.box()
        box_conn.label(text="Canli Katalog Baglantisi", icon="WORLD")
        box_conn.prop(st, "server_url", text="URL")

        # Arama & Kategori
        col = layout.column(align=True)
        row = col.row(align=True)
        row.prop(st, "search_query", text="", icon="VIEWZOOM")
        row.operator("mimarkatalog.search", text="Ara", icon="PLAY")
        col.prop(st, "category_filter", text="")

        # Sonuc listesi
        if len(st.results) > 0:
            layout.template_list(
                "MIMARKATALOG_UL_results",
                "",
                st,
                "results",
                st,
                "active_index",
                rows=6,
            )
            if 0 <= st.active_index < len(st.results):
                sel = st.results[st.active_index]
                info = layout.box()
                info.scale_y = 0.85
                info.label(text=f"{sel.category}  |  {sel.dimensions}", icon="INFO")
                op = layout.operator(
                    "mimarkatalog.import_asset",
                    text="Secili Modeli 1:1 Ice Aktar",
                    icon="IMPORT",
                )
                op.asset_id = sel.asset_id

        layout.separator()

        # Web Sahne listesi senkronizasyonu
        row_sync = layout.row(align=True)
        row_sync.scale_y = 1.25
        row_sync.operator(
            "mimarkatalog.sync_scene",
            text="Web Sahne Listesini Cek",
            icon="SCENE_DATA",
        )

        # Durum satiri
        if st.status_message:
            status_box = layout.box()
            status_box.scale_y = 0.8
            status_box.label(text=st.status_message, icon="CHECKMARK")


class MIMARKATALOG_PT_studio(bpy.types.Panel):
    bl_label = "Mimari Studiyo & Hizalama"
    bl_idname = "MIMARKATALOG_PT_studio"
    bl_parent_id = "MIMARKATALOG_PT_main"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "MimarKatalog"
    bl_options = {"DEFAULT_CLOSED"}

    def draw(self, context):
        layout = self.layout
        st = context.scene.mimarkatalog

        col = layout.column(align=True)
        col.prop(st, "sun_elevation_deg", slider=True)
        col.prop(st, "sun_rotation_deg", slider=True)
        col.prop(st, "camera_lens_mm", slider=True)

        row_setup = layout.row(align=True)
        row_setup.scale_y = 1.2
        row_setup.operator(
            "mimarkatalog.setup_arch_studio",
            text="Cycles GPU + AgX + Sky + 24mm",
            icon="LIGHT_SUN",
        )

        layout.separator()
        layout.operator(
            "mimarkatalog.snap_selected_floor",
            text="Secili Nesneyi Z=0 Zemine Oturt",
            icon="SNAP_ON",
        )


class MIMARKATALOG_UL_qa_issues(bpy.types.UIList):
    def draw_item(
        self, context, layout, data, item, icon, active_data, active_propname, index
    ):
        if self.layout_type in {"DEFAULT", "COMPACT"}:
            row = layout.row(align=True)
            ico = "ERROR" if item.severity == "critical" else ("INFO" if item.severity == "info" else "CANCEL")
            row.label(text=f"{item.code}: {item.object_name}", icon=ico)


class MIMARKATALOG_PT_spatial_qa(bpy.types.Panel):
    bl_label = "Mekansal Denetci (Spatial QA)"
    bl_idname = "MIMARKATALOG_PT_spatial_qa"
    bl_parent_id = "MIMARKATALOG_PT_main"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "MimarKatalog"

    def draw(self, context):
        layout = self.layout
        st = context.scene.mimarkatalog

        col = layout.column(align=True)
        col.prop(st, "qa_min_passage_cm", slider=True)
        col.prop(st, "qa_camera_clearance_cm", slider=True)
        col.prop(st, "qa_visual_markers")

        row_run = layout.row(align=True)
        row_run.scale_y = 1.2
        op_run = row_run.operator("mimarkatalog.run_spatial_qa", text="Sahneyi Denetle", icon="VIEWZOOM")
        op_run.auto_fix = False

        op_fix = row_run.operator("mimarkatalog.run_spatial_qa", text="Oto-Duzelt", icon="MOD_BUILD")
        op_fix.auto_fix = True

        sum_box = layout.box()
        sum_box.scale_y = 0.85
        qa_icon = "CHECKMARK" if "Gecti" in st.qa_summary else ("INFO" if "Henuz" in st.qa_summary else "ERROR")
        sum_box.label(text=st.qa_summary, icon=qa_icon)

        if len(st.qa_issues) > 0:
            layout.template_list(
                "MIMARKATALOG_UL_qa_issues",
                "",
                st,
                "qa_issues",
                st,
                "qa_active_index",
                rows=4,
            )
            if 0 <= st.qa_active_index < len(st.qa_issues):
                cur = st.qa_issues[st.qa_active_index]
                detail = layout.box()
                detail.scale_y = 0.8
                detail.label(text=cur.message_tr[:92])
            row_act = layout.row(align=True)
            row_act.operator("mimarkatalog.select_qa_issue", text="Nesneyi Sec", icon="RESTRICT_SELECT_OFF")
            row_act.operator("mimarkatalog.copy_qa_json", text="JSON Kopyala", icon="COPYDOWN")
        elif st.qa_last_json:
            layout.operator("mimarkatalog.copy_qa_json", text="Temiz JSON Raporunu Kopyala", icon="COPYDOWN")


# ---------------------------------------------------------------------------
# Kayit (Register / Unregister)
# ---------------------------------------------------------------------------

CLASSES = (
    MimarKatalogResultItem,
    MimarKatalogQaIssueItem,
    MimarKatalogSettings,
    MIMARKATALOG_OT_search,
    MIMARKATALOG_OT_import_asset,
    MIMARKATALOG_OT_sync_scene,
    MIMARKATALOG_OT_setup_arch_studio,
    MIMARKATALOG_OT_snap_selected_floor,
    MIMARKATALOG_OT_run_spatial_qa,
    MIMARKATALOG_OT_select_qa_issue,
    MIMARKATALOG_OT_copy_qa_json,
    MIMARKATALOG_UL_results,
    MIMARKATALOG_UL_qa_issues,
    MIMARKATALOG_PT_main,
    MIMARKATALOG_PT_studio,
    MIMARKATALOG_PT_spatial_qa,
)


def register():
    for cls in CLASSES:
        try:
            bpy.utils.register_class(cls)
        except ValueError:
            bpy.utils.unregister_class(cls)
            bpy.utils.register_class(cls)
    bpy.types.Scene.mimarkatalog = bpy.props.PointerProperty(type=MimarKatalogSettings)


def unregister():
    if hasattr(bpy.types.Scene, "mimarkatalog"):
        del bpy.types.Scene.mimarkatalog
    for cls in reversed(CLASSES):
        try:
            bpy.utils.unregister_class(cls)
        except RuntimeError:
            pass


if __name__ == "__main__":
    register()
    print("[MimarKatalog 5.3] N-Panel eklentisi aktif! 3D Viewport'ta 'N' tusuna basip 'MimarKatalog' sekmesini acin.")
`;
}
