# MimarKatalog Sistem Mimarisi ve Dosya Haritası (`ARCHITECTURE.md`)

Bu doküman, `https://github.com/smitelagwar/3d_kutuphane` deposundaki **her modülün tam yerini**, **arka planda nasıl çalıştığını**, **5 farklı 3D kaynak sağlayıcısının tek tip `.GLB` akışına nasıl birleştirildiğini** ve **tüm HTTP API uç noktalarını** açıklar.

---

## 1. Üst Düzey Sistem Mimarisi

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ Harici İstemciler:                                                           │
│  • muhendislik-site.vercel.app (Next.js 16 + React 19 + three@0.172.0)       │
│  • Otonom AI Ajanları / MCP İstemcileri                                      │
│  • Blender 5.3 N-Panel Eklentisi / Python Betikleri                          │
└───────────────────────────────┬──────────────────────────────────────────────┘
                                │ HTTPS (CORS: * | CORP: cross-origin)
                                ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│ Express Full-Stack Sunucu (server.ts — Port 3000 / process.env.PORT)         │
│                                                                              │
│  1. Katalog & Keşif API       (/api/v1/health, /categories, /catalog, /docs) │
│  2. Evrensel .GLB Motoru      (/api/v1/catalog/:id/model.glb — 1.006/1.006)  │
│     ├─ Procedural (184):      Three.js mesh builder + 2B Yazılım Rasterizer  │
│     │                         + sharp PNG gömme + @gltf-transform/core .GLB  │
│     ├─ Poly Haven (130):      .gltf + .bin + dokular → tek dosya binary .GLB │
│     ├─ Amazon ABO (178):      S3 CORS proxy + >4MB meshopt + disk önbellek   │
│     ├─ HuggingFace (507):     CORS proxy + >4MB meshopt + disk önbellek      │
│     └─ Khronos (7):           CORS proxy + disk önbellek                     │
│  3. Three.js Plug-and-Play    (/api/v1/three/sdk.mjs, /sdk.ts, /ai-prompt)   │
│  4. PBR & HDRI Stüdyosu       (/api/v1/materials/*, /api/v1/hdris/*)         │
│  5. Kat Planı & Apartman v2.0 (/api/v1/floorplan/*, /api/v1/apartment/*)     │
│  6. Statik Önizleme Görselleri (/assets/room-renders/*, /assets/cutouts/*)   │
│  7. Vite SPA / Production dist/ (MimarKatalog Web Arayüzü)                   │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Klasör ve Dosya Haritası ("Neyin Nerede Olduğu")

### Kök Dizin (`/`)

| Dosya | Görev |
| :--- | :--- |
| `server.ts` | Tek giriş noktalı Express sunucusu: tüm `/api/v1/*` uçları, CORS/CORP ara katmanı, `.GLB` proxy/paketleyici/disk önbelleği, `/assets` statik servisi ve dev/prod frontend sunumu. |
| `package.json` | Bağımlılıklar (`express`, `three`, `@gltf-transform/core`, `sharp`, `meshoptimizer`, `vite`, `react`) ve script'ler. |
| `Dockerfile` | Railway, Render, Cloud Run ve Fly.io için hazır Node 22 üretim konteyner tanımı. |
| `README.md` | Proje giriş rehberi ve doküman indeksi. |
| `ARCHITECTURE.md` | Bu dosya — sistem mimarisi, dosya haritası ve API referansı. |
| `AI_MODEL_FETCH_GUIDE.md` | Yapay zekânın hazır 3D modelleri sıfır hata ve sıfır token israfıyla çekme rehberi. |
| `MUHENDISLIK_SITE_INTEGRATION.md` | `muhendislik-site.vercel.app` için özel Next.js + Three.js entegrasyon planı. |
| `MASTER.md` | Kalıcı Türk mimari tasarım ilkeleri ve ürün standartları. |
| `SYSTEM_KNOWLEDGE_BASE.json` | Canlı Sistem Hafızası kayıt deposu (UI ve API üzerinden kalıcı okunur/yazılır). |

### Çekirdek Kütüphane (`src/lib/`)

| Dosya Grubu | Dosyalar | Açıklama |
| :--- | :--- | :--- |
| **Three.js Evrensel Motor** | `serverThreeGlbExporter.ts`, `threeArchitecturalGlb.ts`, `threeSdkGenerator.ts`, `threeMetadata.ts`, `glbBinaryOptimizer.ts` | Node tarafında prosedürel/komple oda `.GLB` üretimi (2B yazılım canvas + `sharp` PNG gömme), Poly Haven `.gltf` → binary `.glb` paketleyici, Kat Planı & Apartman → Y-up `.GLB` derleyici ve sıfır bağımlılıklı ESM/strict-TS SDK üreticisi. |
| **1.006 Varlık Katalog Verisi** | `catalogData.ts`, `catalogTypes.ts`, `catalogLogic.ts`, `taxonomy.ts`, `turkishMarketRegistry.ts`, `retailColorCombos.ts`, `roomRenderManifest.ts` | Ana 1.006 ürün kataloğu, Türkçe arama/filtreleme motoru (`normalizeTurkish`), marka/seri eşleştirmeleri, renk kombinasyonları ve statik önizleme görsel haritası. |
| **Kategori Veri Paketleri** | `aboCatalogAssets.ts`, `bathroomCatalogAssets.ts`, `laundryCatalogAssets.ts`, `expandedInteriorAssets.ts`, `readyMadeHomeStudyToysAssets.ts`, `turkishElectricalLightingAssets.ts`, `turkishEntrywayAssets.ts`, `turkishGapAssets.ts`, `turkishHomeStudyToysAssets.ts`, `turkishKitchenBuiltInAssets.ts`, `turkishMepAssets.ts`, `turkishVillaExpansionAssets.ts`, `composedRoomsCatalog.ts`, `composedRoomsWave2.ts`, `composedRoomsWave3.ts`, `composedRoomFactory.ts`, `composedRoomLogic.ts` | 1.006 varlığı oluşturan tüm alt katalog tanımları (Amazon ABO, banyo, çamaşır, ankastre mutfak, elektrik/aydınlatma, antre, MEP tesisat, villa dış cephe ve 65 komple oda tasarımı). |
| **206 PBR & 24 HDRI** | `pbrMaterialLibrary.ts` (+ `Wave2/3/4`), `pbrProceduralCanvas.ts`, `pbrMapSynthesis.ts`, `pbrNoiseMath.ts`, `hdriLightingLibrary.ts` | 120 Poly Haven CC0 2K/4K + 86 Türk prosedürel PBR malzeme ve 24 HDRI atmosfer + güneş/kamera kurulumları. |
| **Kat Planı Derleyici v2.0** | `floorplanTypes.ts`, `floorplanPresets.ts`, `floorplanGeometry.ts`, `floorplanShellCompiler.ts`, `floorplanBlenderScript.ts` | Çok katlı, L/T köşe birleştirmeli, Zero-Boolean kapı/pencere/niş kesimli, odadan duvar sentezleyen ve hatalı AI JSON'unu otomatik onaran (`autoHeal`) yapı kabuğu motoru. |
| **Çok Katlı Apartman v2.0** | `apartmentTypes.ts`, `apartmentPresets.ts`, `apartmentCompiler.ts`, `apartmentBlenderScript.ts` | Ayrık/Bitişik nizam, 1/2/4 daire sıfır çakışmalı plan, bodrum otopark rampası, dükkan, çekme teras katı, 6 kamera ve AI mobilya yerleştirme manifesti. |
| **Blender 5.3 & QA & Hafıza** | `blender53AddonGenerator.ts`, `spatialQaValidator.ts`, `systemKnowledgeRegistry.ts` | Blender 5.3 N-Panel eklentisi, mekânsal çarpışma/havada kalma QA doğrulayıcısı ve canlı Sistem Hafızası derleyicisi. |
| **Otomatik Testler** | `threeJsIntegration.test.ts`, `apartmentCompiler.test.ts`, `floorplanShellCompiler.test.ts`, `spatialQaValidator.test.ts`, `systemKnowledgeRegistry.test.ts`, `blender53Compatibility.test.ts` + diğer birim testler | 37+ uçtan uca doğrulama testi (`npx tsx --test`). |

### 3D Geometri İnşa Motorları (`src/three/`)

| Dosya | Görev |
| :--- | :--- |
| `assetMeshBuilder.ts` | Prosedürel Türk CAD modellerini (`tr-*`) gerçek cm ölçülerinde Three.js sahnesi olarak oluşturur (`inRoomContext: true` ile dışa aktarımda sahte stüdyo duvarını temizler). |
| `composedRoomBuilder.ts` | 65 komple oda tasarımının (`oda-*`) duvar, zemin, tavan, dolap ve gömme mobilyalarını kurar; harici çocuk mobilyalar (`placements`) istemci SDK'da otomatik hidrate edilir. |
| `turkishArchitecturalBuilder.ts`, `turkishElectricalLightingBuilder.ts`, `turkishEntrywayBuilder.ts`, `turkishHomeStudyToysBuilder.ts`, `turkishKitchenBuiltInBuilder.ts`, `turkishMepBuilder.ts`, `laundryCabinetBuilder.ts` | Kategori bazlı yüksek detaylı CAD geometri üreticileri (kombi, radyatör, alaturka taş, Geberit panel, ankastre fırın/ocak/davlumbaz, çelik kapı, çamaşır dolapları vb.). |
| `proceduralTextures.ts` | Halı dokusu, balıksırtı parke, Calacatta mermer, traverten, oluklu ahşap, fayans ve tablo dokularını çizer (sunucu tarafında `serverThreeGlbExporter.ts` 2B yazılım rasterizer ile bunu gerçek PNG'ye çevirip `.GLB` içine gömer). |
| `externalModelLoader.ts`, `glbExporter.ts`, `glbExportOptimization.ts` | Web arayüzü içi 3D önizleme yükleyicisi ve istemci `.GLB` dışa aktarma yardımcıları. |

### Statik Önizleme Görselleri (`public/assets/`)

- `public/assets/room-renders/{id}.jpg` — Stüdyo/oda önizleme kart görselleri (HTTP `/assets/room-renders/{id}.jpg`, `CORS=*`, `CORP=cross-origin`).
- `public/assets/cutouts/{id}.png` — Şeffaf arka planlı yalın ürün kesit görselleri (HTTP `/assets/cutouts/{id}.png`).

---

## 3. Koordinat Sistemi ve Ölçek Standardı (Kritik!)

MimarKatalog iki motor arasında **sağ-el (right-handed)** ve **1:1 gerçek metrik** dönüşüm garantisi verir:

| Özellik | Blender 5.3 Motoru | Three.js Motoru (`.GLB` & SDK) |
| :--- | :--- | :--- |
| **Yukarı Eksen (Up)** | `+Z` | `+Y` |
| **Birim** | `cm` (JSON) / `metre` (Blender sahnesi) | **`metre`** (`1.0 birim = 100 cm`) |
| **Dönüşüm Formülü** | `(x_cm, y_cm, z_cm)` | `X = x_cm / 100`, `Y = z_cm / 100`, `Z = -y_cm / 100` |
| **Zemin Pivotu (`floor`)** | Taban `Z = 0` | Taban **`Y = 0`**, yatay merkez `(X=0, Z=0)` |
| **Duvar Pivotu (`wall-mounted`)** | Arka yüzey `Y = 0` | Arka yüzey **`Z = 0`**, alt yüzey `Y = 0` (SDK varsayılan montaj kotunu `recommendedMountHeightM` olarak uygular) |
| **Tavan Pivotu (`ceiling`)** | Tepe `Z = 0` | Tepe **`Y = 0`** (tavan yüksekliğine göre yerleştirilir) |

---

## 4. Tüm HTTP API Uç Noktaları Referansı

Tüm `/api/*`, `/assets/*` ve `/llms.txt` uçları şu başlıklarla yanıt verir:
- `Access-Control-Allow-Origin: *`
- `Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS`
- `Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With`
- `Cross-Origin-Resource-Policy: cross-origin`

### Keşif, Sağlık & Dokümantasyon
| Yöntem | Uç Nokta | Açıklama |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Canlı servis durumu, toplam varlık/PBR/HDRI adetleri ve temel uç URL'leri. |
| `GET` | `/api/v1/categories` | Tüm kategori, alt grup, yerleşim ve kaynak dağılımı (~3 KB hafif ağaç). |
| `GET` | `/api/v1/docs/:name` | Kök Markdown dokümanlarını sunar (`readme`, `architecture`, `ai-model-fetch-guide`, `muhendislik-site-integration`, `master`). |
| `GET` | `/api/v1/system-registry` / `.md` | Canlı Sistem Hafızası (JSON veya Markdown devir paketi). |
| `GET` | `/llms.txt` | Makine-okunur LLM/MCP keşif özeti. |
| `GET` | `/api/v1/manifest.json` | MCP araç tanımları ve tam API şeması. |

### 3D Katalog & Evrensel Binary `.GLB` Servisi
| Yöntem | Uç Nokta | Açıklama |
| :--- | :--- | :--- |
| `GET` | `/api/v1/catalog` | 1.006 varlıkta arama/filtreleme. Parametreler: `q`, `category`, `subCategory`, `placement`, `source`, `maxWidthCm`, `limit`, `offset`, `compact=1`. |
| `GET` | `/api/v1/catalog/:id` | Tekil ürünün tam detayı, mutlak görsel URL'leri (`previewImageUrl`) ve `threeJs` meta verisi. |
| `GET` | `/api/v1/catalog/:id/model.glb` | **1.006/1.006 varlık için garantili doğrudan HTTP 200 binary `.GLB`**. Opsiyonel: `?finish={finishId}&shellOnly=1`. |
| `GET` | `/api/v1/catalog/:id/three-snippet` | Tekil model için kopyala-yapıştır Three.js ESM kod örneği. |
| `GET` | `/api/v1/catalog/:id/blender-script` | Tekil model için Blender 5.3 `.py` betiği. |
| `GET` | `/api/v1/polyhaven/:id/model.glb` | Herhangi bir Poly Haven modelini tüm `.bin` ve dokularıyla tek parça binary `.GLB` olarak paketler (disk önbellekli). |

### Three.js Plug-and-Play SDK
| Yöntem | Uç Nokta | Açıklama |
| :--- | :--- | :--- |
| `GET` | `/api/v1/three/sdk.mjs` | Sıfır bağımlılıklı saf ESM JavaScript SDK. |
| `GET` | `/api/v1/three/sdk.ts` | **`tsc --strict --noEmit` uyumlu** TypeScript SDK (Next.js / Vite projelerine doğrudan kopyalanabilir). |
| `GET` | `/api/v1/three/ai-prompt` | Three.js yapay zekâ ajanları için kısa sistem talimatı. |
| `GET` | `/api/v1/selection/three-scene` | Aktif sahne listesinin Three.js kodu veya `?format=json` Y-up koordinat manifesti. |

### PBR Malzemeler & HDRI Işıklandırma
| Yöntem | Uç Nokta | Açıklama |
| :--- | :--- | :--- |
| `GET` | `/api/v1/materials` | 206 PBR malzeme araması (`?q=&category=&source=&brand=`). |
| `GET` | `/api/v1/materials/:id/three-material` | Three.js `MeshPhysicalMaterial` parametreleri, 1K/2K/4K CC0 harita URL'leri veya prosedürel canvas tarifi (`?resolution=2k`). |
| `GET` | `/api/v1/hdris` | 24 HDRI gökyüzü araması (`?q=&category=`). |
| `GET` | `/api/v1/hdris/:id/three-lighting` | Three.js `.hdr` URL'si, ACES pozlama ve güneş/hemisphere ışık rigi (`?resolution=2k`). |

### Kat Planı Kabuğu & Çok Katlı Türk Apartmanı v2.0
| Yöntem | Uç Nokta | Açıklama |
| :--- | :--- | :--- |
| `GET` | `/api/v1/floorplan/presets` | 4 hazır Türk kat planı şablonu listesi. |
| `GET` | `/api/v1/floorplan/presets/:id/model.glb` | Hazır kat planı şablonunun Y-up binary `.GLB` dosyası. |
| `GET` | `/api/v1/floorplan/presets/:id/three-scene` | Şablonun Y-up oda merkezleri, kat kotları ve kamera açıları. |
| `POST` | `/api/v1/floorplan/three-glb` | Özel JSON kat planını (yalnızca `rooms` verilse bile varsayılan `autoHeal=true` ile) Y-up binary `.GLB`'ye derler. |
| `POST` | `/api/v1/floorplan/three-scene` | Özel JSON kat planının Y-up oda/kamera manifestini döndürür. |
| `GET` | `/api/v1/apartment/presets` | 5 hazır Çok Katlı Türk Apartmanı şablonu listesi. |
| `GET` | `/api/v1/apartment/presets/:id/model.glb` | Hazır apartman şablonunun Y-up binary `.GLB` dosyası. |
| `GET` | `/api/v1/apartment/presets/:id/three-scene` | Apartmanın Y-up daire/oda mobilya yerleştirme manifesti (`aiFurnishingManifestThreeJs`). |
| `POST` | `/api/v1/apartment/three-glb` | Özel/kısmi apartman JSON'unu (`{ normalFloors: 4, unitType: "2+1" }` gibi) Y-up binary `.GLB`'ye derler. |
| `POST` | `/api/v1/apartment/three-scene` | Özel apartman JSON'unun Y-up mobilya ve kamera manifestini döndürür. |
