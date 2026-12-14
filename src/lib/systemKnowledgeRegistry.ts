/**
 * MimarKatalog — Living System Knowledge Base & AI Handoff Registry
 *
 * Dynamically combines REAL live metrics from the codebase (3D catalog, PBR shaders,
 * HDRI lighting rigs, Spatial QA engine, Blender 5.3 add-on, API routes) with the
 * persistent feature/change registry stored in `/SYSTEM_KNOWLEDGE_BASE.json`.
 *
 * Designed so BOTH human architects AND external AI agents (Claude, Gemini, Cursor,
 * ChatGPT, Blender MCP) immediately understand everything inside MimarKatalog and
 * know how to safely extend, update, or retire features in future iterations.
 */

import { INITIAL_TURKISH_ASSETS } from './catalogData.ts';
import { TURKISH_PBR_MATERIALS, PBR_CATEGORIES } from './pbrMaterialLibrary.ts';
import { TURKISH_ARCH_HDRIS, HDRI_CATEGORIES } from './hdriLightingLibrary.ts';
import { ISSUE_CODE_LABELS_TR } from './spatialQaValidator.ts';
import type { ArchitecturalAsset } from './catalogTypes.ts';

export type KnowledgeEntryStatus = 'active' | 'updated' | 'planned' | 'deprecated' | 'removed';

export type KnowledgeEntryScope =
  | 'ai-blender'
  | 'catalog-3d'
  | 'pbr-lighting'
  | 'spatial-qa'
  | 'api-mcp'
  | 'ui-ux'
  | 'architecture';

export interface KnowledgeLogEntry {
  id: string;
  date: string; // YYYY-MM-DD
  status: KnowledgeEntryStatus;
  scope: KnowledgeEntryScope;
  title: string;
  summary: string;
  aiNotes: string;
  affectedFiles: string[];
}

export interface PersistentKnowledgeStore {
  schemaVersion: string;
  lastUpdatedAt: string;
  maintenanceProtocolVersion: string;
  entries: KnowledgeLogEntry[];
}

export interface SystemFeatureCapability {
  id: string;
  group: 'core-app' | 'ai-blender' | 'spatial-qa' | 'pbr-hdri' | 'api-infra';
  title: string;
  audience: 'İnsan + AI' | 'Özellikle AI / MCP' | 'Blender 5.3';
  summary: string;
  details: string[];
  keyFiles: string[];
  endpoints: string[];
}

export interface ApiRouteDoc {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  purpose: string;
  aiUsage: string;
}

export interface CodebaseModuleDoc {
  path: string;
  role: string;
  editCaution: string;
}

export interface SystemKnowledgeSnapshot {
  schemaVersion: string;
  generatedAt: string;
  lastRegistryUpdate: string;
  project: {
    name: string;
    domain: string;
    locale: string;
    targetBlender: string;
    stack: string;
    units: string;
  };
  liveMetrics: {
    totalAssets: number;
    totalPbrMaterials: number;
    totalHdris: number;
    totalCategories: number;
    totalPbrCategories: number;
    totalHdriCategories: number;
    totalSpatialQaCodes: number;
    totalApiEndpoints: number;
    categoriesBreakdown: Array<{ category: string; count: number }>;
    sourceBreakdown: Array<{ source: string; count: number }>;
    placementBreakdown: Array<{ placement: string; count: number }>;
  };
  capabilities: SystemFeatureCapability[];
  apiRoutes: ApiRouteDoc[];
  spatialQaCodes: Array<{ code: string; labelTr: string }>;
  codebaseMap: CodebaseModuleDoc[];
  blender53Invariants: string[];
  aiMaintenanceContract: string[];
  registryEntries: KnowledgeLogEntry[];
}

export const KNOWLEDGE_STATUS_LABELS_TR: Record<KnowledgeEntryStatus, string> = {
  active: 'Aktif / Yayında',
  updated: 'Güncellendi',
  planned: 'Planlandı (Gelecek)',
  deprecated: 'Eskimeye Alındı',
  removed: 'Kaldırıldı',
};

export const KNOWLEDGE_SCOPE_LABELS_TR: Record<KnowledgeEntryScope, string> = {
  'ai-blender': 'AI & Blender 5.3',
  'catalog-3d': '3D Katalog & Modeller',
  'pbr-lighting': 'PBR & HDRI Işık',
  'spatial-qa': 'Spatial QA Denetçi',
  'api-mcp': 'API & MCP Köprüsü',
  'ui-ux': 'Arayüz & Navigasyon',
  architecture: 'Mimari & Altyapı',
};

export const FEATURE_GROUP_LABELS_TR: Record<SystemFeatureCapability['group'], string> = {
  'core-app': 'Ana Uygulama & 3D Katalog',
  'ai-blender': 'Yapay Zekâ & Blender 5.3 Köprüsü',
  'spatial-qa': 'Otomatik Mekânsal Denetçi (QA)',
  'pbr-hdri': 'PBR Malzeme, Doku & HDRI Işık',
  'api-infra': 'Sunucu, Proxy & Veri Akışı',
};

export const SYSTEM_CAPABILITIES: SystemFeatureCapability[] = [
  {
    id: 'catalog-1006',
    group: 'core-app',
    title: 'Türkiye Mimari 3D Varlık Kataloğu & Hiyerarşik Kategori Ağacı',
    audience: 'İnsan + AI',
    summary:
      'Türkiye mimari ve iç mimari projelerinde fiilen kullanılan 1.000+ hazır 3D varlığı 14 ana kategori ve alt ürün gruplarında Türkçe arama, ölçü filtresi ve gerçek satış renk kombinasyonlarıyla sunar.',
    details: [
      '14 ana kategori: Oda Tasarımları, Çamaşır Odası, Banyo, Salon, Yatak Odası, Çocuk & Oyun, Yemek & Mutfak, Mutfak Ankastre, Antre & Giriş, Mimari & Çalışma, Elektrik Tesisatı, Aydınlatma, Dekor & Bitki, Dış Cephe.',
      'Her varlık 1:1 metrik santimetre (G×D×Y) ölçüsü, yerleşim tipi (floor / wall-mounted / ceiling / exterior-ground), Türkiye marka eşleşmesi ve çok parçalı renk kombinasyonu taşır.',
      'Hazır GLB (Hugging Face, Amazon Berkeley Objects, Poly Haven CC0, Khronos) + özel Türkiye mimari CAD/prosedürel varlıklar tek şemada birleştirilir.',
    ],
    keyFiles: [
      'src/lib/catalogData.ts',
      'src/lib/catalogLogic.ts',
      'src/lib/taxonomy.ts',
      'src/components/CatalogSection.tsx',
    ],
    endpoints: ['GET /api/v1/catalog', 'GET /api/v1/catalog/:id', 'POST /api/v1/catalog'],
  },
  {
    id: 'studio-3d-inspector',
    group: 'core-app',
    title: 'Canlı Three.js 3D Stüdyo, Çok Parçalı Kaplama & .GLB / .PY Dışa Aktarım',
    audience: 'İnsan + AI',
    summary:
      'Herhangi bir 3D modeli tarayıcıda canlı döndürme, RAL/HEX renk + PBR doku seçimi, 3 tonlu halı mikseri ve tek tıkla Blender 5.3 .PY / .GLB dışa aktarım ekranı.',
    details: [
      'Tek renk boyama yasağı: Cam, ayna, nevresim, abajur ve bitki yaprağı otomatik korunur; yalnız gövde/çerçeve/kumaş boyanır.',
      'Halılarda orijinal dokuma desenini koruyan 3 tonlu renk paleti ve Blender ColorRamp karşılığı üretilir.',
      'İncelenen ürünün altında aynı alt gruptaki benzer modeller otomatik listelenir; AI için İngilizce render promptu ve Türkçe Blender MCP promptu hazırdır.',
    ],
    keyFiles: [
      'src/components/StudioInspectorView.tsx',
      'src/components/ThreeAssetViewport.tsx',
      'src/lib/retailColorCombos.ts',
    ],
    endpoints: ['GET /api/v1/catalog/:id/blender-script'],
  },
  {
    id: 'composed-rooms',
    group: 'core-app',
    title: 'Komple Oda Tasarımları & Alt Parça Ayıklama (extracted_parts)',
    audience: 'İnsan + AI',
    summary:
      'Salon, mutfak, yatak odası, banyo, antre ve komple daire sahnelerini tek pakette sunar; Blender çıktısında her mobilya ayrı parça olarak yönetilebilir.',
    details: [
      'Oda tasarımları tek blok yerine alt mobilya envanteriyle (`extracted_parts`) dışa aktarılır; AI odadan tekil parça çekebilir veya tüm odayı 1:1 kurabilir.',
      'Kalibrasyonlu stüdyo oda renderları `?batchRender=1` modu ve `POST /api/v1/batch-render/save` ile `public/assets/room-renders/` altında saklanır.',
    ],
    keyFiles: [
      'src/lib/composedRoomsCatalog.ts',
      'src/lib/composedRoomFactory.ts',
      'src/components/BatchRoomRenderStudio.tsx',
    ],
    endpoints: ['POST /api/v1/batch-render/save'],
  },
  {
    id: 'blender-53-addon',
    group: 'ai-blender',
    title: 'Native Blender 5.3 N-Panel Eklentisi (mimarkatalog_blender53_addon.py)',
    audience: 'Blender 5.3',
    summary:
      'Blender 5.3 (Python 3.13) içinde doğrudan 3D Viewport yan panelinden (N-Panel → MimarKatalog) çalışan, sıfır harici paket gerektiren resmi eklenti.',
    details: [
      'Canlı katalog araması, 1:1 metrik aktarım, Web Sahne Listesini tek tıkla senkronize etme.',
      'Cycles GPU + AgX + Nishita Fiziksel Gökyüzü + 24mm 2-nokta mimari kamera kurulumu ve Z=0 zemine oturtma operatörü.',
      'Dahili Mekânsal Denetçi (Spatial QA) alt paneli: Sahneyi Denetle, Oto-Düzelt, Hatalı Nesneyi Seç (View Layer korumalı) ve AI JSON Raporunu Kopyala.',
    ],
    keyFiles: ['src/lib/blender53AddonGenerator.ts', 'src/lib/blender53Compatibility.test.ts'],
    endpoints: ['GET /api/v1/blender-addon'],
  },
  {
    id: 'ai-mcp-bridge',
    group: 'ai-blender',
    title: 'AI & Blender MCP Makine Okunabilir Köprüsü (llms.txt + Manifest + Canlı Sahne)',
    audience: 'Özellikle AI / MCP',
    summary:
      'Claude, Gemini, Cursor, ChatGPT veya Blender MCP ajanlarının kataloğu okuyup seçim yapması, toplu Blender sahne kodu alması ve proje kurallarını çekmesi için açık JSON/Metin protokolü.',
    details: [
      '`/llms.txt` ve `/api/v1/manifest.json` tüm uç noktaları, parametreleri ve MCP araç şemalarını makine okunabilir biçimde ilan eder.',
      '`/api/v1/selection` insan arayüzündeki Sahne Çekmecesi ile yapay zekâ arasında çift yönlü paylaşılır (`addedBy: "user" | "ai"`).',
      '`POST /api/v1/ai-select` serbest Türkçe mimari briften otomatik katalog seçimi yapar; `POST /api/v1/discover` Google Arama destekli Türkiye mobilya keşfi yapar.',
    ],
    keyFiles: ['src/components/AiBlenderApiView.tsx', 'src/lib/catalogLogic.ts', 'server.ts'],
    endpoints: [
      'GET /llms.txt',
      'GET /api/v1/manifest.json',
      'GET /api/v1/selection',
      'POST /api/v1/selection',
      'GET /api/v1/selection/blender-script',
      'POST /api/v1/ai-select',
      'POST /api/v1/discover',
    ],
  },
  {
    id: 'threejs-plug-and-play-engine',
    group: 'ai-blender',
    title: 'Three.js Plug-and-Play AI Motoru & Evrensel .GLB Servisi (1.006/1.006)',
    audience: 'Özellikle AI / MCP',
    summary:
      'Herhangi bir Three.js yapay zekâ ajanının sıfır token israfıyla ve tek satır kodla katalogdaki TÜM 1.006 modeli (119 Türk CAD ve 65 komple oda dâhil), 206 PBR malzemeyi, 24 HDRI gökyüzünü, Kat Planı kabuğunu ve Çok Katlı Apartman v2.0 binasını 1:1 metrik Y-up .GLB olarak sahnesine eklemesini sağlar.',
    details: [
      '`GET /api/v1/three/sdk.mjs` (ve `sdk.ts`): Sıfır harici bağımlılıklı tak-çalıştır ESM SDK; çağıranın kendi `{ THREE, GLTFLoader, HDRLoader/RGBELoader, RoomEnvironment }` örneğini kullanarak `loadAsset`, `loadSelection`, `loadMaterial`, `applyHdri`, `buildFloorplan`, `buildApartment` ve `clearCache` fonksiyonlarını sunar. Paylaşımlı önbellek korumalı `dispose()`, 404 üretmeyen Türkçe bulanık (fuzzy) arama ve hem `group` hem `object` dönüş takma adlarıyla çalışır.',
      '`GET /api/v1/catalog/:id/model.glb`: Katalogdaki 1.006/1.006 varlığın tamamı için (178 Amazon ABO CORS proxy, 130 Poly Haven tek-dosya binary `.glb` paketleyici, 507 HF, 7 Khronos + sunucuda gerçek PNG dokularla binary `.glb`’ye derlenen 119 Türk CAD ve 65 komple oda) doğrudan HTTP 200, `CORS=*`, stüdyo duvarı temizlenmiş, 1:1 metrik ve Y-up hizalı binary `.GLB` servisi.',
      '206 PBR malzeme (`GET /api/v1/materials/:id/three-material` — 120 Poly Haven CC0 harita + 86 Türk prosedürel CanvasTexture sentezi) ve 24 HDRI (`GET /api/v1/hdris/:id/three-lighting` — PMREM + ACES + güneş/hemisphere rig + RoomEnvironment fallback).',
      'Kat Planı Kabuğu (`POST /api/v1/floorplan/three-glb` — varsayılan `autoHeal=true` + `/presets/:id/model.glb`) ve Çok Katlı Türk Apartmanı v2.0 (`POST /api/v1/apartment/three-glb` & `/presets/:id/model.glb`) doğrudan Three.js Y-up binary `.glb` ve Y-up mobilya koordinat manifesti olarak üretilir.',
    ],
    keyFiles: [
      'src/lib/serverThreeGlbExporter.ts',
      'src/lib/threeArchitecturalGlb.ts',
      'src/lib/threeSdkGenerator.ts',
      'src/lib/threeMetadata.ts',
      'src/lib/threeJsIntegration.test.ts',
      'server.ts',
    ],
    endpoints: [
      'GET /api/v1/health',
      'GET /api/v1/categories',
      'GET /api/v1/docs/:name',
      'GET /api/v1/three/sdk.mjs',
      'GET /api/v1/three/sdk.ts',
      'GET /api/v1/three/ai-prompt',
      'GET /api/v1/catalog/:id/model.glb',
      'GET /api/v1/polyhaven/:id/model.glb',
      'GET /api/v1/catalog/:id/three-snippet',
      'GET /api/v1/selection/three-scene',
      'GET /api/v1/materials/:id/three-material',
      'GET /api/v1/hdris/:id/three-lighting',
      'POST /api/v1/floorplan/three-glb',
      'GET /api/v1/floorplan/presets/:id/model.glb',
      'POST /api/v1/apartment/three-glb',
      'GET /api/v1/apartment/presets/:id/model.glb',
    ],
  },
  {
    id: 'floorplan-shell-compiler',
    group: 'ai-blender',
    title: 'JSON Kat Planı → 3D Yapı Kabuğu Derleyicisi v2.0 (Çok Katlı · Zero-Boolean · Blender 5.3)',
    audience: 'Özellikle AI / MCP',
    summary:
      'Yapay zekâ ham bpy/Boolean kodu yerine temiz tek/çok katlı (`stories[]`) veya sadece oda listeli 1:1 cm JSON kat planı verir; derleyici otomatik duvar sentezi, AI Auto-Heal, oda-bazlı çift yüz duvar kaplaması, konkav/merdiven boşluklu döşeme, ışıklı niş, kolon, parametrik merdiven, balkon/teras, çatı parapeti, 3000K spot/LED, 2mm bevel ve akıllı 2-nokta kameralarla hatasız Blender 5.3 kabuğu kurar.',
    details: [
      'Çok katlı yapı (`stories[]` otomatik kat kotu istifleme) + sadece `rooms` verilse bile dış (20 cm), iç (10 cm) ve ıslak hacim (15 cm) duvarlarını otomatik üreten sentez motoru + AI Auto-Heal (`POST /api/v1/floorplan/heal` ve `?autoHeal=1`).',
      'Oda-bazlı duvar yüzü bölme (aynı kesintisiz duvarın banyo tarafı Traverten, yatak odası tarafı Kireç Boya), konkav L/U odalar ve merdiven boşluğu (`slabVoids`) için su geçirmez delikli ear-clipping BMesh döşeme üçgenlemesi.',
      'Işıklı duvar nişleri (`kind: "niche"` arka duvar plakalı + 3000K LED), kapı eşikleri, betonarme kolonlar, parametrik düz/L/U merdivenler (`autoCutUpperSlab` ile otomatik üst kat döşeme deliği), balkon/teras + cam korkuluk, çatı parapet + harpuşta, 3000K gömme tavan spotları ve klasik / gizli derz (`shadow_gap`) süpürgelik.',
      '1.8 mm mimari Bevel modifier, 1:1 dünya-metre UV + 206 PBR (fuzzy eşleştirme destekli), Blender 5.3 `MULTIPLE_SCATTERING` fiziksel güneş/gökyüzü ve her oda için 24 mm 2-nokta iç kamera + 35 mm dış cephe kamerası + Spatial QA v1.1 `mk_role` meta verileri.',
    ],
    keyFiles: [
      'src/lib/floorplanShellCompiler.ts',
      'src/lib/floorplanGeometry.ts',
      'src/lib/floorplanTypes.ts',
      'src/lib/floorplanPresets.ts',
      'src/lib/floorplanBlenderScript.ts',
      'src/components/FloorplanShellCompilerPanel.tsx',
      'src/lib/floorplanShellCompiler.test.ts',
    ],
    endpoints: [
      'GET /api/v1/floorplan/presets',
      'GET /api/v1/floorplan/presets/:id/blender-script',
      'POST /api/v1/floorplan/heal',
      'POST /api/v1/floorplan/validate',
      'POST /api/v1/floorplan/compile',
    ],
  },
  {
    id: 'apartment-building-generator',
    group: 'ai-blender',
    title: 'Çok Katlı Türk Apartmanı Üreticisi v2.0 (Tek Apartman · Kat Tekrarlı Parametrik Motor)',
    audience: 'Özellikle AI / MCP',
    summary:
      'Tek parsel Türk apartmanı için sıfır çakışmalı, ayrık/bitişik nizam uyumlu, döşeme boşluklu çekirdekli, geçilebilir iç kapılı, opsiyonel Çekme Teras Katlı ve AI mobilya yerleşim koordinatlı Blender 5.3 bina motoru.',
    details: [
      '3 dikey bina kurgusu (Bodrum+Dükkan+Normal, Bodrum+Normal, Yalnızca Normal Katlar), 4 parsel nizamı (Ayrık, İki Yandan Bitişik, Sol/Sağ Bitişik), özel parsel en/derinlik desteği ve opsiyonel 220 cm geri çekmeli Çekme Teras Katı (+ pergola & cam korkuluk).',
      '1/2/4 daire/kat × 2+1/3+1/4+1 sıfır çakışmalı kat planları, Zero-Boolean asansör/U-merdiven döşeme boşlukları, Blondel (2R+T) ergonomik merdiven hesabı, geçilebilir iç kapılar + çelik daire giriş kapıları ve örnek kat süpürgelik/perde havuzu/3000K LED asma tavanı.',
      'İdempotent temiz yeniden kurulum, tüm açık cephelerde taş/kompozit derz ritmi, eğimli bodrum otopark rampası + kuranglez ışıklıkları, 4 atmosfer ışık modu, 6 mimari kamera, opsiyonel 8 sn (240 kare) showcase video turu ve Spatial QA uyumlu `aiFurnishingManifest` oda koordinat haritası.',
    ],
    keyFiles: [
      'src/lib/apartmentTypes.ts',
      'src/lib/apartmentPresets.ts',
      'src/lib/apartmentCompiler.ts',
      'src/lib/apartmentBlenderScript.ts',
      'src/components/ApartmentBuilderPanel.tsx',
      'src/lib/apartmentCompiler.test.ts',
    ],
    endpoints: [
      'GET /api/v1/apartment/presets',
      'GET /api/v1/apartment/presets/:id/blender-script',
      'POST /api/v1/apartment/validate',
      'POST /api/v1/apartment/compile',
    ],
  },
  {
    id: 'spatial-qa-v11',
    group: 'spatial-qa',
    title: 'Otomatik Mekânsal Denetçi (Spatial QA Validator v1.1 · Blender 5.3)',
    audience: 'Özellikle AI / MCP',
    summary:
      'Yapay zekânın Blender 5.3 içinde kurduğu tek/çok katlı daire, apartman ve villalardaki mekânsal hataları matematiksel olarak tespit edip tek-tur düzeltme JSON raporu üretir.',
    details: [
      '15 hata sınıfı: duvar girişi, tavan girişi, havada/gömülü Z, duvardan kopuk TV/ayna/üst dolap, 90° kapı açılım çakışması, oda içi dar geçiş (<70 cm), mobilya çarpışması, alçak avize (<195 cm), döşeme dışı mobilya, negatif/100× ölçek hatası, duvar içi/önü kapalı/eksik aktif kamera.',
      'Çok katlı (kat-bazlı Z), komşu oda duvar bariyerli, yatak–duvar komodin şerit korumalı, L koltuk & masa altı sandalye 3D BVH doğrulamalı.',
      'Duvar-güvenli kamera kaçışı, çakışma-doğrulamalı kaydırma (`fix_verified_clear`), `matrix_world` parent korumalı taşıma ve `bpy.ops.ed.undo_push` geri alma desteği.',
      'Web arayüzünde JSON rapor yapıştırıcı, Tek-Tur AI Düzeltme Promptu üreticisi ve doğrudan çalıştırılabilir Blender 5.3 `.py` yama üreteci bulunur.',
    ],
    keyFiles: [
      'src/lib/spatialQaValidator.ts',
      'src/components/SpatialQaPanel.tsx',
      'src/lib/spatialQaValidator.test.ts',
    ],
    endpoints: [
      'GET /api/v1/spatial-qa/blender-script',
      'POST /api/v1/spatial-qa/repair-plan',
    ],
  },
  {
    id: 'pbr-hdri-library',
    group: 'pbr-hdri',
    title: 'Türkiye Mimari PBR Malzeme Kütüphanesi (206 Shader) & 24 HDRI Işık Stüdyosu',
    audience: 'İnsan + AI',
    summary:
      'Denizli traverten, Marmara/Afyon mermeri, Kütahya/VitrA seramik, ceviz/meşe parke, sıva/mikroçimento ve dış cephe taşları için 1:1 ölçekli Blender Cycles/EEVEE shaderları ile 24 HDRI gökyüzü/kamera paketi.',
    details: [
      'Poly Haven CC0 1K/2K/4K doku haritaları + prosedürel Cycles düğüm ağaçları (`ShaderNodeTexImage`, `Principled BSDF`, `Displacement`).',
      'Doku Galerisi görünümü ile tüm malzemeler büyük yüzey önizlemeli taranabilir ve tek tıkla Shader Stüdyosunda açılır.',
      '24 HDRI atmosferi (Gündüz, Altın Saat, Mavi Saat, Kapalı/Stüdyo) + 24/35/50mm 2-nokta kamera, 16:9 / 4:5 / 9:16 kadraj ve video dolly/orbit hareket betiği.',
    ],
    keyFiles: [
      'src/lib/pbrMaterialLibrary.ts',
      'src/lib/hdriLightingLibrary.ts',
      'src/components/MaterialGalleryView.tsx',
      'src/components/PbrMaterialLibraryView.tsx',
      'src/components/HdriLightingStudioView.tsx',
    ],
    endpoints: [
      'GET /api/v1/materials',
      'GET /api/v1/materials/:id/blender-script',
      'GET /api/v1/hdris',
      'GET /api/v1/hdris/:id/blender-script',
    ],
  },
  {
    id: 'glb-proxy-optimizer',
    group: 'api-infra',
    title: 'Otomatik GLB Boyut Optimizasyonu, Poly Haven URI Çözücü & Kalıcı Bilgi Dosyaları',
    audience: 'Özellikle AI / MCP',
    summary:
      'Ağır harici GLB modellerini sunucuda tek seferde sıkıştırıp önbelleğe alan akış hattı, Poly Haven 522+ CC0 canlı arama havuzu ve diske kalıcı MASTER.md / Sistem Hafızası API’leri.',
    details: [
      '4 MB altı GLB dosyaları sıfır bant genişliğiyle doğrudan CORS CDN’e 302 yönlendirilir; 4 MB üstü ağır dosyalar `glbBinaryOptimizer.ts` ile sıkıştırılıp diskte önbelleklenir.',
      'Poly Haven `.gltf` dosyalarındaki göreceli buffer/texture yolları otomatik mutlak `dl.polyhaven.org` URL’lerine çevrilir (sıfır 404).',
      '`MASTER.md` ve `SYSTEM_KNOWLEDGE_BASE.json` dosyaları proje kökünde kalıcı saklanır ve hem web arayüzünden hem REST API’den güncellenebilir.',
    ],
    keyFiles: [
      'server.ts',
      'src/lib/glbBinaryOptimizer.ts',
      'src/lib/systemKnowledgeRegistry.ts',
      'MASTER.md',
      'SYSTEM_KNOWLEDGE_BASE.json',
    ],
    endpoints: [
      'GET /api/v1/polyhaven/search',
      'GET /api/v1/polyhaven/:id/model.glb',
      'GET /api/v1/polyhaven/:id/model.gltf',
      'GET /api/v1/abo/glb/:dir/:filename',
      'GET /api/v1/hf/glb/:repo/:id',
      'GET /api/v1/khronos/glb/:model',
      'GET/PUT /api/v1/master-instructions',
      'GET/PUT /api/v1/system-registry',
      'GET /api/v1/system-registry.md',
    ],
  },
];

export const SYSTEM_API_ROUTES: ApiRouteDoc[] = [
  {
    method: 'GET',
    path: '/api/v1/system-registry',
    purpose: 'Tüm sistem yetenekleri, canlı adetler, dosya haritası ve değişiklik günlüğü (JSON)',
    aiUsage: 'Başka bir AI siteyi düzenlemeden veya kullanmadan önce ilk okuyacağı canlı sistem özeti',
  },
  {
    method: 'GET',
    path: '/api/v1/system-registry.md',
    purpose: 'Başka AI ajanları için tek parça Markdown devir paketi',
    aiUsage: 'LLM bağlam penceresine doğrudan kopyalanabilir veya URL ile çekilebilir mimari brifing',
  },
  {
    method: 'POST',
    path: '/api/v1/system-registry/entries',
    purpose: 'Bilgi havuzuna yeni özellik / güncelleme / kaldırma kaydı ekler (diske kalıcı)',
    aiUsage: 'Yeni geliştirme yapıldığında AI veya kullanıcı değişikliği anında kayıt altına alır',
  },
  {
    method: 'PUT',
    path: '/api/v1/system-registry/entries/:id',
    purpose: 'Mevcut kaydın durumunu (active / updated / planned / deprecated / removed) veya özetini günceller',
    aiUsage: 'Bir özellik güncellendiğinde veya kaldırıldığında canlı havuzu senkron tutar',
  },
  {
    method: 'DELETE',
    path: '/api/v1/system-registry/entries/:id',
    purpose: 'Hatalı veya gereksiz değişiklik kaydını havuzdan siler',
    aiUsage: 'Kayıt temizliği',
  },
  {
    method: 'GET',
    path: '/llms.txt',
    purpose: 'LLM / MCP keşif indeksi (düz metin)',
    aiUsage: 'Otonom ajanların sistem yeteneklerini ilk bakışta keşfetmesi',
  },
  {
    method: 'GET',
    path: '/api/v1/manifest.json',
    purpose: 'MCP araç tanımları ve tüm API uç noktaları',
    aiUsage: 'Tool-calling ajanlar için şema kaynağı',
  },
  {
    method: 'GET',
    path: '/api/v1/health',
    purpose: 'Canlı servis sağlık kontrolü, CORS/CORP durumu ve katalog/PBR/HDRI adet özeti',
    aiUsage: 'Harici sitelerin (ör. muhendislik-site.vercel.app) ve container sağlık denetimlerinin bağlantı doğrulaması',
  },
  {
    method: 'GET',
    path: '/api/v1/categories',
    purpose: '14 ana kategori, alt ürün grupları, yerleşim tipleri ve sağlayıcı dağılımı (~3 KB hafif ağaç)',
    aiUsage: '10 MB katalog çekmeden kategori/filtre menüsü kurma',
  },
  {
    method: 'GET',
    path: '/api/v1/docs/:name',
    purpose: 'Proje kökündeki Markdown rehberlerini (`readme`, `architecture`, `ai-model-fetch-guide`, `muhendislik-site-integration`, `master`) HTTP üzerinden `text/markdown` olarak sunar',
    aiUsage: 'Harici AI ajanlarının mimari ve entegrasyon belgelerini doğrudan URL ile çekmesi',
  },
  {
    method: 'GET',
    path: '/api/v1/catalog',
    purpose: '1.006 3D varlığı Türkçe arama, kategori, alt grup, yerleşim, kaynak ve genişlik ile filtreler (`?compact=1&limit=24&offset=0` ve mutlak `previewImageUrl` destekli)',
    aiUsage: 'Oda veya bina kurarken uygun 1:1 metrik varlık ID’si ve GLB URL’si bulma',
  },
  {
    method: 'GET',
    path: '/api/v1/three/sdk.mjs',
    purpose: 'Sıfır bağımlılıklı Three.js Plug-and-Play ESM SDK (`sdk.ts` TypeScript kopyası + `/api/v1/three/ai-prompt`)',
    aiUsage: 'Three.js yapay zekâ ajanının tek importla tüm 1.006 modeli, 206 PBR’yi, 24 HDRI’yi, kat planını ve apartmanı 1 satırda yüklemesi',
  },
  {
    method: 'GET',
    path: '/api/v1/catalog/:id/model.glb',
    purpose: 'Katalogdaki 1.006/1.006 varlık (Poly Haven tek-dosya GLB + ABO CORS proxy + gerçek PNG dokulu 119 Türk CAD ve 65 komple oda) için doğrudan HTTP 200, CORS=*, 1:1 metrik Y-up binary `.glb`',
    aiUsage: 'Herhangi bir modeli doğrudan `GLTFLoader` veya `mk.loadAsset()` ile sahneye ekleme (`?finish=&shellOnly=1`)',
  },
  {
    method: 'GET',
    path: '/api/v1/polyhaven/:id/model.glb',
    purpose: 'Poly Haven 3D modellerini tüm harici `.bin` ve dokularıyla birlikte tek-dosya self-contained binary `.glb` olarak disk önbellekli ve CORS=* servis eder',
    aiUsage: 'Three.js ve dış AI ajanları için kırık harici referanssız Poly Haven binary GLB indirme',
  },
  {
    method: 'GET',
    path: '/api/v1/catalog/:id/three-snippet',
    purpose: 'Tekil varlık için kopyala-yapıştır Three.js ESM kodu',
    aiUsage: 'Tek ürün entegrasyonu',
  },
  {
    method: 'GET',
    path: '/api/v1/selection/three-scene',
    purpose: 'Aktif sahne seçimini Three.js ESM kodu veya `?format=json` Y-up koordinat listesi olarak döndürür',
    aiUsage: 'Seçili tüm varlıkları tek çağrıyla Three.js sahnesine aktarma',
  },
  {
    method: 'GET',
    path: '/api/v1/materials/:id/three-material',
    purpose: '206 PBR malzeme için Three.js fiziksel parametreler, CC0 harita URL’leri ve prosedürel CanvasTexture tarifi',
    aiUsage: '`mk.loadMaterial()` veya doğrudan `MeshPhysicalMaterial` kurulumu',
  },
  {
    method: 'GET',
    path: '/api/v1/hdris/:id/three-lighting',
    purpose: '24 HDRI atmosferi için `.hdr`/`.exr` URL’leri, ACES pozlama ve güneş/hemisphere ışık rig koordinatları',
    aiUsage: '`mk.applyHdri(scene, renderer, id)` ile fotogerçekçi Three.js ışıklandırma',
  },
  {
    method: 'POST',
    path: '/api/v1/floorplan/three-glb',
    purpose: 'JSON kat planını doğrudan Y-up Three.js binary `.glb` yapı kabuğuna derler (+ `GET /api/v1/floorplan/presets/:id/model.glb` & `/three-scene`)',
    aiUsage: 'Three.js sahnesine sıfır-Boolean mimari oda/kat kabuğu ekleme',
  },
  {
    method: 'POST',
    path: '/api/v1/apartment/three-glb',
    purpose: 'Çok Katlı Türk Apartmanı v2.0 JSON’unu doğrudan Y-up Three.js binary `.glb` binasına derler (+ `GET /api/v1/apartment/presets/:id/model.glb` & `/three-scene`)',
    aiUsage: 'Three.js sahnesine komple çok katlı Türk apartmanı ve Y-up mobilya koordinat manifesti aktarma',
  },
  {
    method: 'GET',
    path: '/api/v1/catalog/:id/blender-script',
    purpose: 'Tek varlık için Blender 5.3 uyumlu 1:1 metrik bpy Python betiği',
    aiUsage: 'Seçilen renk (`?finish=`) ve doku (`?pattern=`) ile doğrudan Blender’a aktarım',
  },
  {
    method: 'GET',
    path: '/api/v1/selection',
    purpose: 'İnsan + AI ortak aktif sahne listesi ve yerleşim özeti',
    aiUsage: 'Kullanıcının seçtiği modelleri okuma',
  },
  {
    method: 'POST',
    path: '/api/v1/selection',
    purpose: 'Sahne listesine model ekle/çıkar/adet değiştir (`action: add | remove | setQuantity | clear`)',
    aiUsage: 'AI’ın seçtiği mobilyaları kullanıcının web arayüzüne anlık yansıtması',
  },
  {
    method: 'GET',
    path: '/api/v1/selection/blender-script',
    purpose: 'Sahne listesindeki tüm varlıkları tek seferde kuran toplu Blender 5.3 betiği',
    aiUsage: 'Tek komutla oda/kat eşyalarını Blender’a yerleştirme',
  },
  {
    method: 'GET',
    path: '/api/v1/blender-addon',
    purpose: 'Native Blender 5.3 N-Panel eklentisi (`mimarkatalog_blender53_addon.py`)',
    aiUsage: 'Kullanıcının Blender 5.3 içine tek sefer kuracağı eklenti',
  },
  {
    method: 'GET',
    path: '/api/v1/floorplan/presets',
    purpose: 'Hazır 4 Türk mimarisi JSON kat planı şablonu (Salon, 2+1 Daire, Bodrum Villa, Çeşme 2 Katlı Dubleks) ve v2.0 AI şema talimatı',
    aiUsage: 'AI’ın doğru v2.0 çok katlı/tek katlı JSON şemasını örnek alarak kat planı üretmesi',
  },
  {
    method: 'GET',
    path: '/api/v1/floorplan/presets/:id/blender-script',
    purpose: 'Seçilen hazır kat planını doğrudan çalıştırılabilir Blender 5.3 `.py` yapı kabuğuna çevirir',
    aiUsage: 'Tek satırla örnek dubleks villa/daire kabuğu kurma',
  },
  {
    method: 'POST',
    path: '/api/v1/floorplan/heal',
    purpose: 'Kusurlu AI JSON kat planındaki köşe kaymalarını (<=3.5 cm), hatalı açıklıkları ve tahmin edilen PBR isimlerini otomatik onarır',
    aiUsage: 'AI çıktısındaki küçük geometri/malzeme hatalarını tek çağrıda temizleyip geçerli plana çevirme',
  },
  {
    method: 'POST',
    path: '/api/v1/floorplan/validate',
    purpose: 'AI JSON kat planını (tek/çok katlı veya sadece oda listeli) geometri hataları, kat/oda metrajı ve açılım kurallarına göre doğrular (`?autoHeal=1` destekli)',
    aiUsage: 'Derleme öncesi çakışan kapı/pencere, merdiven boşluğu veya duvar taşmasını yakalama',
  },
  {
    method: 'POST',
    path: '/api/v1/floorplan/compile',
    purpose: 'JSON kat planını v2.0 sıfır-Boolean Blender 5.3 3D yapı kabuğu betiğine (çok katlı, niş/kolon/merdiven/balkon/çatı, 3000K spot+LED, 1:1 UV + 206 PBR + 2-nokta kameralar) derler',
    aiUsage: 'AI ham bpy duvar yazmak yerine `?format=python&autoHeal=1` ile kusursuz yapı kabuğu üretir',
  },
  {
    method: 'GET',
    path: '/api/v1/apartment/presets',
    purpose: 'Hazır 5 tekil Türk apartmanı konfigürasyonu (Bodrum+Dükkan+Normal, Bodrum+Normal, Normal Katlar · 2+1/3+1/4+1) ve AI şema talimatı',
    aiUsage: 'AI’ın doğru parametrik apartman JSON şemasını okuyup tek apartman binası kurması',
  },
  {
    method: 'GET',
    path: '/api/v1/apartment/presets/:id/blender-script',
    purpose: 'Seçilen hazır Türk apartmanını doğrudan çalıştırılabilir Blender 5.3 `.py` betiği olarak indirir',
    aiUsage: 'Tek tıkla eksiksiz Türk apartmanı dış cephe & iç bölme kurulumu',
  },
  {
    method: 'POST',
    path: '/api/v1/apartment/validate',
    purpose: 'Apartman JSON parametrelerini doğrular; kat kotlarını, toplam brüt/net alanı, daire/dükkan adetlerini ve cephe oranlarını döndürür',
    aiUsage: 'Derleme öncesi kat yüksekliği, bodrum ve metraj doğrulaması',
  },
  {
    method: 'POST',
    path: '/api/v1/apartment/compile',
    purpose: 'Tek apartman konfigürasyonunu Zero-Boolean Blender 5.3 bina betiğine (bodrum, dükkan/lobi, çekirdek, çıkma, balkon, klima cepleri, cephe derz ritmi, saçak, parapetli çatı + 4 kamera) derler',
    aiUsage: 'AI `?format=python` ile sıfırdan komple Türk apartmanı üretir',
  },
  {
    method: 'GET',
    path: '/api/v1/spatial-qa/blender-script',
    purpose: 'Blender 5.3 Mekânsal Denetçi betiği (`mimarkatalog_spatial_qa.py`)',
    aiUsage: 'AI sahne kurduktan sonra çalıştırıp JSON hata raporu alır (`?minPassageCm=70&autoFix=false`)',
  },
  {
    method: 'POST',
    path: '/api/v1/spatial-qa/repair-plan',
    purpose: 'Spatial QA JSON raporundan Tek-Tur AI Düzeltme Promptu + Blender 5.3 `.py` yaması üretir',
    aiUsage: 'Hatalı sahneyi tek turda onarma döngüsü',
  },
  {
    method: 'GET',
    path: '/api/v1/materials',
    purpose: '206 Türkiye PBR shader listesi, marka grupları ve hazır renk paletleri',
    aiUsage: 'Duvar, zemin, cephe ve mobilya malzemesi seçimi',
  },
  {
    method: 'GET',
    path: '/api/v1/materials/:id/blender-script',
    purpose: 'Seçilen PBR malzeme için Blender 5.3 düğüm ağacı betiği (`?res=2k&uvScale=1`)',
    aiUsage: 'Malzemeyi 1:1 gerçek metrik UV ölçeğiyle doğrudan sahneye yükleme',
  },
  {
    method: 'GET',
    path: '/api/v1/hdris',
    purpose: '24 mimari HDRI gökyüzü ve atmosfer listesi',
    aiUsage: 'Gündüz / altın saat / mavi saat atmosfer seçimi',
  },
  {
    method: 'GET',
    path: '/api/v1/hdris/:id/blender-script',
    purpose: 'HDRI + Cycles + AgX + 2-nokta kamera + video dolly/orbit kurulum betiği',
    aiUsage: 'Render veya Reels/YouTube kamera hareketi kurma',
  },
  {
    method: 'GET',
    path: '/api/v1/polyhaven/search',
    purpose: 'Poly Haven 522+ CC0 3D model havuzunda Türkçe/İngilizce canlı arama',
    aiUsage: 'Katalogda olmayan ekstra dekor/mobilya bulma',
  },
  {
    method: 'POST',
    path: '/api/v1/ai-select',
    purpose: 'Mimari briften Gemini destekli otomatik katalog seçimi',
    aiUsage: 'Hızlı ilk mobilya listesi çıkarma (GEMINI_API_KEY gerekir)',
  },
  {
    method: 'POST',
    path: '/api/v1/discover',
    purpose: 'Google Arama destekli Türkiye pazarı yeni 3D varlık keşfi',
    aiUsage: 'Kataloğa yeni Türkiye markası/modeli ekleme',
  },
  {
    method: 'GET',
    path: '/api/v1/master-instructions',
    purpose: 'Proje anayasası (`MASTER.md`) okuma/yazma (`PUT` ile güncellenir)',
    aiUsage: 'Projenin estetik ve Türkiye standartlarını okuma',
  },
];

export const CODEBASE_MODULE_MAP: CodebaseModuleDoc[] = [
  {
    path: 'server.ts',
    role: 'Express + Vite middleware sunucusu (Port 3000), tüm `/api/v1/*` uç noktaları, GLB optimizer proxy, `MASTER.md` ve `SYSTEM_KNOWLEDGE_BASE.json` disk kalıcılığı.',
    editCaution: 'Vite middleware’i `vite.config.ts` içine değil her zaman `server.ts` içinde tutulmalıdır.',
  },
  {
    path: 'src/App.tsx & src/components/Header.tsx',
    role: 'Ana görünüm yönlendiricisi (`catalog`, `gallery`, `materials`, `studio`, `discover`, `api`, `instructions`, `roadmap`, `knowledge`) ve üst gezinme çubuğu.',
    editCaution: 'Yeni üst sekme eklerken `AppView`, `NAV_ITEMS` ve `?view=` query parametresini senkron güncelleyin.',
  },
  {
    path: 'src/lib/catalogData.ts & src/lib/*Assets.ts',
    role: '1.006 3D varlığın birleştirildiği ana katalog veri kaynakları (banyo, çamaşır, salon, mutfak ankastre, antre, elektrik/MEP, villa, oda tasarımları).',
    editCaution: 'Her yeni varlık 1:1 santimetre ölçüsü, geçerli `AssetCategory`, çok parçalı kaplama ve doğrulanmış GLB/procedural kaynak içermelidir.',
  },
  {
    path: 'src/lib/catalogLogic.ts',
    role: 'Türkçe normalizasyon, katalog filtreleme, Blender 5.3 tekil/toplu Python `bpy` kod üretimi ve `/llms.txt` üreticisi.',
    editCaution: 'Üretilen tüm Python betikleri `blender53Compatibility.test.ts` içinde Python 3 AST ve kaldırılmış 4.x API testinden geçmelidir.',
  },
  {
    path: 'src/lib/floorplanShellCompiler.ts, floorplanGeometry.ts, floorplanTypes.ts, floorplanPresets.ts, floorplanBlenderScript.ts & FloorplanShellCompilerPanel.tsx',
    role: 'JSON Kat Planı → 3D Yapı Kabuğu Derleyicisi v2.0 (çok katlı `stories[]`, sadece-oda duvar sentezi, AI Auto-Heal, oda-bazlı çift yüz duvar bölme, delikli ear-clipping döşeme, niş/kolon/merdiven/balkon/çatı, 3000K spot+LED, 2mm bevel, 2-nokta kameralar ve etkileşimli 2D CAD SVG stüdyosu).',
    editCaution: 'Geometri motorundaki her değişiklik `npx --yes tsx --test src/lib/floorplanShellCompiler.test.ts src/lib/blender53Compatibility.test.ts` testlerinden geçmelidir.',
  },
  {
    path: 'src/lib/apartmentTypes.ts, apartmentPresets.ts, apartmentCompiler.ts, apartmentBlenderScript.ts & ApartmentBuilderPanel.tsx',
    role: 'Çok Katlı Türk Apartmanı Üreticisi (tek apartman: bodrum+dükkan+normal, bodrum+normal, normal katlar; 2+1/3+1/4+1 daire tipleri, çekirdek, çıkma, açık/Fransız balkon, gizli klima cepleri, taş/kompozit cephe derz ritmi, giriş saçağı, parapetli çatı + kule ve etkileşimli 2D ön görünüş + kat planı SVG stüdyosu).',
    editCaution: 'Üretilen tüm apartman Blender betikleri `npx --yes tsx --test src/lib/apartmentCompiler.test.ts` ile Python 3 AST ve Blender 5.3 denetiminden geçmelidir.',
  },
  {
    path: 'src/lib/spatialQaValidator.ts & src/components/SpatialQaPanel.tsx',
    role: 'Blender 5.3 Otomatik Mekânsal Denetçi (v1.1), 15 hata sınıfı, JSON rapor ayrıştırıcı, Tek-Tur AI promptu ve `matrix_world` yama üreticisi.',
    editCaution: 'Python motorundaki her değişiklik `npx --yes tsx --test src/lib/spatialQaValidator.test.ts` ile çok katlı + yanlış-alarm testlerinden geçmelidir.',
  },
  {
    path: 'src/lib/blender53AddonGenerator.ts',
    role: 'Blender 5.3 N-Panel eklenti üreticisi (canlı katalog, sahne senkronizasyonu, Cycles/AgX stüdyo ve dahili Spatial QA paneli).',
    editCaution: 'Kategori listesi ve API JSON anahtarları `server.ts` ile birebir uyumlu kalmalıdır.',
  },
  {
    path: 'src/lib/pbrMaterialLibrary*.ts & src/lib/hdriLightingLibrary.ts',
    role: '206 Türkiye PBR shader tanımı, prosedürel canvas/Cycles düğüm üreticisi ve 24 HDRI gökyüzü + kamera hareket betiği.',
    editCaution: 'Shader düğümlerinde Blender 5.3 Principled BSDF girdi adları (`Coat Weight`, `Specular IOR Level`, `Emission Strength`) korunmalıdır.',
  },
  {
    path: 'src/lib/serverThreeGlbExporter.ts, threeArchitecturalGlb.ts, threeSdkGenerator.ts & threeMetadata.ts',
    role: 'Three.js çift motorlu sunucu `.glb` ihracatçısı (119 Türk CAD + 65 komple oda + Kat Planı + Apartman v2.0 Y-up `.glb`), 206 PBR & 24 HDRI Three.js tarifleri ve sıfır bağımlılıklı `sdk.mjs` üreticisi.',
    editCaution: 'Tarayıcı bileşenleri Node-only `serverThreeGlbExporter.ts` yerine yalnızca saf `threeMetadata.ts` ve `threeSdkGenerator.ts` dosyalarını import etmelidir; değişiklikler `threeJsIntegration.test.ts` ile doğrulanmalıdır.',
  },
  {
    path: 'README.md, ARCHITECTURE.md, AI_MODEL_FETCH_GUIDE.md, MUHENDISLIK_SITE_INTEGRATION.md & Dockerfile',
    role: 'Harici site entegrasyonu ve dış yapay zekâ ajanları için eksiksiz Markdown dokümantasyon seti (sistem haritası, sıfır-token model çekme rehberi, `muhendislik-site.vercel.app` Next.js 16 + `three@0.172` entegrasyon planı ve Cloud Run/Railway/Render production Docker yapılandırması).',
    editCaution: 'Yeni API ucu veya ortam değişkeni eklendiğinde bu rehberler `/api/v1/docs/:name` çıktısıyla birlikte güncel tutulmalıdır.',
  },
  {
    path: 'src/lib/systemKnowledgeRegistry.ts & SYSTEM_KNOWLEDGE_BASE.json',
    role: 'Sürekli güncellenen Sistem Hafızası veri modeli, canlı sayaç hesaplayıcı, Markdown devir paketi üreticisi ve kalıcı değişiklik günlüğü.',
    editCaution: 'Projeye özellik eklendiğinde, değiştirildiğinde veya kaldırıldığında bu iki dosya mutlaka güncellenmelidir.',
  },
];

export const BLENDER_53_INVARIANTS: string[] = [
  'Hedef sürüm: Blender 5.3 (Python 3.13, 4.2+ geriye uyumlu). Kaldırılmış Blender 4.x API’leri kesinlikle kullanılmaz (`mesh.use_auto_smooth`, `mat.use_nodes = True`, `cycles.use_denoising`, `eevee.use_ssr`, doğrudan `action.fcurves`).',
  'Animasyon & Video: Blender 5.x Slotted Actions mimarisi kullanılır (`bpy_extras.anim_utils` / güvenli kanal erişimi).',
  'Ölçü & Eksen: Tüm 3D varlıklar, odalar ve shaderlar %100 1:1 metrik (`meters`, `Z-up`), zemin kotu Z=0.0 m (üst katlar kendi döşeme kotunda) kuralına uyar.',
  'Geometri & Dönüşüm Güvenliği: Modifier / Geometry Nodes etkisini görmek için `obj.evaluated_get(depsgraph)` kullanılır; dünya taşımasında `matrix_parent_inverse` bozmamak için `obj.matrix_world` kopyalanarak güncellenir ve `bpy.ops.ed.undo_push(...)` eklenir.',
  'Malzeme & Gerçekçilik: Tek renk boyama yasaktır; cam/ayna/nevresim/yaprak korunur, halılarda 3 tonlu `ColorRamp` kullanılır, Cycles + AgX varsayılan renk yönetimidir.',
  'Test & Derleme Kapısı: Her kod değişikliğinden sonra `npx --yes tsx --test src/lib/spatialQaValidator.test.ts src/lib/blender53Compatibility.test.ts src/lib/systemKnowledgeRegistry.test.ts`, `npm run lint` ve `npm run build` sıfır hata ile geçmelidir.',
];

export const AI_MAINTENANCE_CONTRACT: string[] = [
  '1. Önce Oku: Bu repoyu başka bir yapay zekâ ortamında düzenlemeden önce `/api/v1/system-registry.md` (veya bu sayfadaki AI Devir Paketi) ile `MASTER.md` dosyasını bağlama ekle.',
  '2. Yeni Özellik Eklediğinde: Özelliği koda ekledikten sonra `SYSTEM_KNOWLEDGE_BASE.json` içine `status: "active"` kaydı ekle (veya `POST /api/v1/system-registry/entries` çağır); yeni bir ana modül/API eklendiyse `src/lib/systemKnowledgeRegistry.ts` içindeki `SYSTEM_CAPABILITIES` ve `SYSTEM_API_ROUTES` listelerini güncelle.',
  '3. Mevcut Özelliği Güncellediğinde: İlgili kaydı `status: "updated"` olarak işaretle ve değişen dosya/parametre/davranışı `aiNotes` alanında açıkça belirt.',
  '4. Özellik Çıkardığında veya Değiştirdiğinde: Eski kaydı sessizce silmek yerine `status: "deprecated"` veya `status: "removed"` olarak işaretle ve yerine ne geldiğini yaz ki sonraki AI eski yolu aramasın.',
  '5. Dürüst Doğrulama: Bir özelliğe "Aktif / Yayında" etiketi yalnızca gerçek kod, API ve testler geçtikten sonra verilir; henüz kodlanmamış fikirler `Beta Fikirler` veya `status: "planned"` altında tutulur.',
];

export const DEFAULT_PERSISTENT_KNOWLEDGE_STORE: PersistentKnowledgeStore = {
  schemaVersion: '1.0',
  lastUpdatedAt: '2026-12-14T12:15:00Z',
  maintenanceProtocolVersion: '1.0',
  entries: [
    {
      id: 'kb-external-site-integration-docs',
      date: '2026-12-14',
      status: 'active',
      scope: 'architecture',
      title: 'Harici Site Entegrasyonu (muhendislik-site.vercel.app), Strict-TS SDK & Markdown Rehber Seti',
      summary:
        'Harici Next.js 16 / React 19 / TypeScript strict / WASM CAD sitelerine sorunsuz bağlanmak için `/api`, `/assets` ve `/llms.txt` üzerinde `CORS=*` + `Cross-Origin-Resource-Policy: cross-origin` eklendi, `getBaseUrl()` gelen `Host`/`x-forwarded-host` önceliğine geçirildi, `/api/v1/catalog` mutlak `previewImageUrl` + `?compact=1&offset=` sayfalaması kazandı, `sdk.ts` `tsc --strict` 0 hata ile derlenecek biçimde tam tiplendirildi ve `/api/v1/health`, `/api/v1/categories`, `/api/v1/docs/:name` uçları ile 4 kök Markdown rehberi + `Dockerfile` eklendi.',
      aiNotes:
        'Harici `muhendislik-site` reposundaki AI ajanı doğrudan `MUHENDISLIK_SITE_INTEGRATION.md` ve `AI_MODEL_FETCH_GUIDE.md` belgelerini okuyup `GET /api/v1/three/sdk.ts` + `NEXT_PUBLIC_MIMARKATALOG_API_URL` ile entegrasyonu tek seferde kurmalıdır.',
      affectedFiles: [
        'server.ts',
        'src/lib/threeSdkGenerator.ts',
        'src/lib/threeJsIntegration.test.ts',
        'README.md',
        'ARCHITECTURE.md',
        'AI_MODEL_FETCH_GUIDE.md',
        'MUHENDISLIK_SITE_INTEGRATION.md',
        'Dockerfile',
        '.env.example',
      ],
    },
    {
      id: 'kb-threejs-dual-engine',
      date: '2026-12-14',
      status: 'updated',
      scope: 'api-mcp',
      title: 'Three.js Plug-and-Play AI SDK & 1.006/1.006 Evrensel .GLB Motoru (Sertleştirilmiş v1.1)',
      summary:
        'MimarKatalog Blender 5.3 + Three.js çift motorlu çalışır ve tüm 5 sağlayıcıda (178 ABO CORS proxy, 130 Poly Haven tek-dosya binary GLB paketleyici, 507 HF, 7 Khronos, 184 gerçek PNG dokulu & stüdyo duvarından arındırılmış Türk CAD/Komple Oda) doğrudan HTTP 200, CORS=* ve geçerli glTF 2.0 binary `.glb` garanti eder; SDK paylaşımlı önbellek korumalı `dispose()`, `clearCache()`, sıfır-404 Türkçe bulanık arama ve varsayılan `autoHeal` ile sertleştirilmiştir.',
      aiNotes:
        'Three.js yapay zekâ ajanları önce `GET /api/v1/three/sdk.mjs` (veya `/api/v1/three/ai-prompt`) kullanmalı; doğrudan binary GLB için `GET /api/v1/catalog/:id/model.glb`, `GET /api/v1/polyhaven/:id/model.glb`, `POST /api/v1/floorplan/three-glb` ve `POST /api/v1/apartment/three-glb` uçları 100% CORS=* ile hazırdır.',
      affectedFiles: [
        'src/lib/serverThreeGlbExporter.ts',
        'src/lib/threeArchitecturalGlb.ts',
        'src/lib/threeSdkGenerator.ts',
        'src/lib/threeMetadata.ts',
        'src/lib/threeJsIntegration.test.ts',
        'server.ts',
      ],
    },
    {
      id: 'kb-living-registry',
      date: '2026-12-05',
      status: 'active',
      scope: 'architecture',
      title: 'Sürekli Güncellenen Sistem Hafızası & AI Devir Paketi',
      summary:
        'Üst menüde "Beta Fikirler" yanında canlı envanter, API/dosya haritası, Blender 5.3 kuralları ve kalıcı değişiklik günlüğü eklendi.',
      aiNotes:
        'Başka AI oturumuna geçerken `/api/v1/system-registry.md` veya `/api/v1/system-registry` okunmalı; her yeni özellik/güncelleme/kaldırma bu havuza kaydedilmelidir.',
      affectedFiles: [
        'src/lib/systemKnowledgeRegistry.ts',
        'src/components/SystemKnowledgeView.tsx',
        'SYSTEM_KNOWLEDGE_BASE.json',
        'server.ts',
      ],
    },
    {
      id: 'kb-spatial-qa-v11',
      date: '2026-12-05',
      status: 'updated',
      scope: 'spatial-qa',
      title: 'Otomatik Mekânsal Denetçi v1.1 (Çok Katlı & 15 Hata Sınıfı)',
      summary:
        'Kat-bazlı Z, eksen-bağımsız 3D BVH, duvar bariyerli & komodin-şerit korumalı dar geçiş, 6 yeni AI hata sınıfı ve duvar-güvenli kamera kaçışı tamamlandı.',
      aiNotes:
        'Blender 5.3 içinde `run_blender_spatial_qa()` çağrılır; JSON çıktısı `POST /api/v1/spatial-qa/repair-plan` ile tek-tur onarım promptuna ve `matrix_world` yamasına çevrilir.',
      affectedFiles: [
        'src/lib/spatialQaValidator.ts',
        'src/components/SpatialQaPanel.tsx',
        'src/lib/blender53AddonGenerator.ts',
        'src/lib/spatialQaValidator.test.ts',
      ],
    },
    {
      id: 'kb-blender-53-compat',
      date: '2026-12-05',
      status: 'active',
      scope: 'ai-blender',
      title: 'Blender 5.3 (Python 3.13) %100 Uyumluluk & N-Panel Eklentisi',
      summary:
        '1.006 katalog varlığı, 206 PBR shader, 24 HDRI, toplu sahne betiği ve N-Panel eklentisi Python 3 AST ve kaldırılmış 4.x API denetiminden geçirildi.',
      aiNotes:
        'Eski `use_auto_smooth`, `use_nodes`, `use_ssr` gibi 4.x özellikleri kaldırıldı; tüm testler `blender53Compatibility.test.ts` ile kilitli.',
      affectedFiles: [
        'src/lib/blender53AddonGenerator.ts',
        'src/lib/catalogLogic.ts',
        'src/lib/pbrMaterialLibrary.ts',
        'src/lib/hdriLightingLibrary.ts',
        'src/lib/blender53Compatibility.test.ts',
      ],
    },
    {
      id: 'kb-beta-roadmap',
      date: '2026-12-05',
      status: 'active',
      scope: 'ui-ux',
      title: 'Beta Fikirler (AI Mimari Üretim Yol Haritası)',
      summary:
        'Tamamen AI ile ev, daire, apartman ve villa üretimi için 5 kategoride 20 beta yol haritası önerisi ve kişisel not alanı eklendi.',
      aiNotes:
        'Henüz kodlanmamış fikirler `BetaRoadmapView.tsx` içinde durur; kodlanıp yayına alınanlar (ör. Spatial QA) hem orada "Yayında" işaretlenir hem buraya aktarılır.',
      affectedFiles: ['src/components/BetaRoadmapView.tsx', 'src/components/Header.tsx'],
    },
    {
      id: 'kb-catalog-pbr-hdri',
      date: '2026-12-04',
      status: 'active',
      scope: 'catalog-3d',
      title: '1.006 3D Varlık, 206 Türkiye PBR Shader & 24 HDRI Stüdyosu',
      summary:
        'Türkiye pazarı marka/ölçü doğrulamalı 3D katalog, oda tasarımları, çok parçalı satış renk kombinasyonları, 3 tonlu halılar, Doku Galerisi ve GLB optimizer proxy aktif.',
      aiNotes:
        'Tüm adetler canlı hesaplanır; büyük (>4 MB) harici GLB dosyaları `server.ts` üzerinden otomatik optimize edilir.',
      affectedFiles: [
        'src/lib/catalogData.ts',
        'src/lib/pbrMaterialLibrary.ts',
        'src/lib/hdriLightingLibrary.ts',
        'src/lib/glbBinaryOptimizer.ts',
      ],
    },
    {
      id: 'kb-planned-floorplan-compiler',
      date: '2026-12-05',
      status: 'active',
      scope: 'ai-blender',
      title: 'JSON Kat Planı → 3D Yapı Kabuğu Derleyicisi (Zero-Boolean · Blender 5.3)',
      summary:
        'AI’ın ham bpy duvar kodu yerine 1:1 cm JSON kat planı verip 10/20/25 cm duvarlar, sıfır-Boolean kapı/pencere boşlukları, pervaz/denizlik, otomatik süpürgelik, gizli perde havuzu, asma tavan + 3000K LED ve 1:1 metrik UV’li 206 PBR kabuk üretmesi yayına alındı.',
      aiNotes:
        'AI ajanları ham bpy duvar çizmemeli; POST /api/v1/floorplan/compile?format=python çağrısı ile yapı kabuğunu kurup ardından Spatial QA ile mobilya yerleşimini doğrulamalıdır.',
      affectedFiles: [
        'src/lib/floorplanShellCompiler.ts',
        'src/components/FloorplanShellCompilerPanel.tsx',
        'src/lib/floorplanShellCompiler.test.ts',
        'server.ts',
      ],
    },
    {
      id: 'kb-planned-self-critique-render',
      date: '2026-12-05',
      status: 'planned',
      scope: 'ai-blender',
      title: 'AI Görsel Geri Bildirim Döngüsü (Self-Critique Render)',
      summary:
        'Spatial QA geometri denetimini tamamlayan görsel estetik/ışık kontrolü için düşük sample çoklu kamera önizleme köprüsü.',
      aiNotes:
        'Geometri dışındaki malzeme/ışık/kompozisyon hatalarını yakalamak için Spatial QA’nın tamamlayıcısı olarak planlandı.',
      affectedFiles: ['src/components/BetaRoadmapView.tsx'],
    },
  ],
};

export function sanitizeKnowledgeEntry(raw: Partial<KnowledgeLogEntry>): KnowledgeLogEntry | null {
  const title = String(raw.title || '').trim().slice(0, 140);
  const summary = String(raw.summary || '').trim().slice(0, 500);
  if (title.length < 3 || summary.length < 5) return null;

  const validStatuses: KnowledgeEntryStatus[] = [
    'active',
    'updated',
    'planned',
    'deprecated',
    'removed',
  ];
  const validScopes: KnowledgeEntryScope[] = [
    'ai-blender',
    'catalog-3d',
    'pbr-lighting',
    'spatial-qa',
    'api-mcp',
    'ui-ux',
    'architecture',
  ];

  const status: KnowledgeEntryStatus = validStatuses.includes(raw.status as KnowledgeEntryStatus)
    ? (raw.status as KnowledgeEntryStatus)
    : 'active';
  const scope: KnowledgeEntryScope = validScopes.includes(raw.scope as KnowledgeEntryScope)
    ? (raw.scope as KnowledgeEntryScope)
    : 'architecture';

  const dateRaw = String(raw.date || '').trim();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw)
    ? dateRaw
    : new Date().toISOString().slice(0, 10);

  const idRaw = String(raw.id || '').trim();
  const id = /^[a-zA-Z0-9_-]{3,80}$/.test(idRaw)
    ? idRaw
    : `kb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const affectedFiles = Array.isArray(raw.affectedFiles)
    ? raw.affectedFiles
        .map((f) => String(f).trim())
        .filter(Boolean)
        .slice(0, 12)
    : [];

  return {
    id,
    date,
    status,
    scope,
    title,
    summary,
    aiNotes: String(raw.aiNotes || '').trim().slice(0, 500),
    affectedFiles,
  };
}

export function buildSystemKnowledgeSnapshot(
  assets: ArchitecturalAsset[] = INITIAL_TURKISH_ASSETS,
  store: PersistentKnowledgeStore = DEFAULT_PERSISTENT_KNOWLEDGE_STORE,
): SystemKnowledgeSnapshot {
  const catMap = new Map<string, number>();
  const srcMap = new Map<string, number>();
  const placeMap = new Map<string, number>();

  for (const a of assets) {
    catMap.set(a.category, (catMap.get(a.category) ?? 0) + 1);
    const provider = a.modelSource?.provider || 'procedural';
    srcMap.set(provider, (srcMap.get(provider) ?? 0) + 1);
    placeMap.set(a.placement, (placeMap.get(a.placement) ?? 0) + 1);
  }

  const categoriesBreakdown = Array.from(catMap.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  const sourceBreakdown = Array.from(srcMap.entries())
    .map(([source, count]) => ({ source, count }))
    .sort((a, b) => b.count - a.count);

  const placementBreakdown = Array.from(placeMap.entries())
    .map(([placement, count]) => ({ placement, count }))
    .sort((a, b) => b.count - a.count);

  const spatialQaCodes = Object.entries(ISSUE_CODE_LABELS_TR).map(([code, labelTr]) => ({
    code,
    labelTr,
  }));

  return {
    schemaVersion: store.schemaVersion || '1.0',
    generatedAt: new Date().toISOString(),
    lastRegistryUpdate: store.lastUpdatedAt,
    project: {
      name: 'MimarKatalog',
      domain: 'Türkiye Mimari & İç Mimari 3D Varlık, PBR, HDRI ve Blender 5.3 AI Üretim Platformu',
      locale: 'tr-TR',
      targetBlender: 'Blender 5.3 (Python 3.13 · 4.2+ uyumlu)',
      stack: 'React 19 + TypeScript + Tailwind CSS v4 + Three.js + Express (tsx server.ts)',
      units: '1:1 Metrik (cm UI / metre Z-up Blender)',
    },
    liveMetrics: {
      totalAssets: assets.length,
      totalPbrMaterials: TURKISH_PBR_MATERIALS.length,
      totalHdris: TURKISH_ARCH_HDRIS.length,
      totalCategories: categoriesBreakdown.length,
      totalPbrCategories: PBR_CATEGORIES.length,
      totalHdriCategories: HDRI_CATEGORIES.length,
      totalSpatialQaCodes: spatialQaCodes.length,
      totalApiEndpoints: SYSTEM_API_ROUTES.length,
      categoriesBreakdown,
      sourceBreakdown,
      placementBreakdown,
    },
    capabilities: SYSTEM_CAPABILITIES,
    apiRoutes: SYSTEM_API_ROUTES,
    spatialQaCodes,
    codebaseMap: CODEBASE_MODULE_MAP,
    blender53Invariants: BLENDER_53_INVARIANTS,
    aiMaintenanceContract: AI_MAINTENANCE_CONTRACT,
    registryEntries: store.entries,
  };
}

export function renderSystemKnowledgeMarkdown(
  snapshot: SystemKnowledgeSnapshot,
  baseUrl?: string,
): string {
  const originLine = baseUrl ? `- **Canlı Sunucu Kökü:** ${baseUrl}` : '';
  const m = snapshot.liveMetrics;
  const lines: string[] = [
    `# ${snapshot.project.name} — Canlı Sistem Hafızası & AI Devir Paketi`,
    '',
    `> Bu belge başka bir yapay zekâ (Claude, Gemini, Cursor, ChatGPT veya Blender MCP) bu projeyi **kullanırken** veya **kodunu düzenlerken** sistemdeki tüm aktif yetenekleri, API uç noktalarını, dosya yapısını, Blender 5.3 kurallarını ve gelecekte eklenecek/çıkarılacak özellik geçmişini eksiksiz bilmesi için otomatik üretilir.`,
    '',
    '## 1. Sistem Kimliği & Canlı Envanter',
    `- **Proje:** ${snapshot.project.name} — ${snapshot.project.domain}`,
    `- **Hedef Blender:** ${snapshot.project.targetBlender}`,
    `- **Teknoloji Yığını:** ${snapshot.project.stack}`,
    `- **Ölçü Sistemi:** ${snapshot.project.units}`,
    ...(originLine ? [originLine] : []),
    `- **Canlı Sayılar:** ${m.totalAssets} 3D Varlık (${m.totalCategories} kategori) · ${m.totalPbrMaterials} PBR Shader (${m.totalPbrCategories} grup) · ${m.totalHdris} HDRI Işık (${m.totalHdriCategories} grup) · ${m.totalSpatialQaCodes} Spatial QA Kodu · ${m.totalApiEndpoints} API Uç Noktası`,
    `- **Kategori Dağılımı:** ${m.categoriesBreakdown.map((c) => `${c.category} (${c.count})`).join(', ')}`,
    `- **Kaynak Dağılımı:** ${m.sourceBreakdown.map((s) => `${s.source}: ${s.count}`).join(', ')}`,
    '',
    '## 2. Aktif Sistem Özellikleri & AI Altyapısı',
  ];

  for (const cap of snapshot.capabilities) {
    lines.push(`### ${cap.title} [${cap.audience}]`);
    lines.push(cap.summary);
    for (const d of cap.details) {
      lines.push(`- ${d}`);
    }
    lines.push(`- **Dosyalar:** ${cap.keyFiles.map((f) => `\`${f}\``).join(', ')}`);
    if (cap.endpoints.length > 0) {
      lines.push(`- **API:** ${cap.endpoints.map((e) => `\`${e}\``).join(', ')}`);
    }
    lines.push('');
  }

  lines.push('## 3. REST API & MCP Uç Noktaları');
  lines.push('| Metot | Yol | Amaç | AI Kullanımı |');
  lines.push('| :--- | :--- | :--- | :--- |');
  for (const route of snapshot.apiRoutes) {
    lines.push(`| \`${route.method}\` | \`${route.path}\` | ${route.purpose} | ${route.aiUsage} |`);
  }
  lines.push('');

  lines.push('## 4. Spatial QA Validator Hata Kodları (15 Sınıf)');
  lines.push(
    snapshot.spatialQaCodes.map((c) => `- \`${c.code}\`: ${c.labelTr}`).join('\n'),
  );
  lines.push('');

  lines.push('## 5. Kod Mimarisi & Dosya Haritası');
  for (const mod of snapshot.codebaseMap) {
    lines.push(`- **\`${mod.path}\`**: ${mod.role} *(Dikkat: ${mod.editCaution})*`);
  }
  lines.push('');

  lines.push('## 6. Kırılmaz Blender 5.3 & Proje Kuralları (Invariants)');
  for (const rule of snapshot.blender53Invariants) {
    lines.push(`- ${rule}`);
  }
  lines.push('');

  lines.push('## 7. Canlı Özellik Yaşam Döngüsü & Değişiklik Günlüğü');
  for (const entry of snapshot.registryEntries) {
    const statusLabel = KNOWLEDGE_STATUS_LABELS_TR[entry.status];
    const scopeLabel = KNOWLEDGE_SCOPE_LABELS_TR[entry.scope];
    lines.push(`- **[${entry.date} · ${statusLabel} · ${scopeLabel}] ${entry.title}** — ${entry.summary}`);
    if (entry.aiNotes) {
      lines.push(`  - *AI Notu:* ${entry.aiNotes}`);
    }
    if (entry.affectedFiles.length > 0) {
      lines.push(`  - *Dosyalar:* ${entry.affectedFiles.map((f) => `\`${f}\``).join(', ')}`);
    }
  }
  lines.push('');

  lines.push('## 8. Başka AI İçin Zorunlu Güncelleme Protokolü');
  for (const step of snapshot.aiMaintenanceContract) {
    lines.push(`- ${step}`);
  }
  lines.push('');

  return lines.join('\n');
}
