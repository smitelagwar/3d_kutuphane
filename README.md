# MimarKatalog — Çift Motorlu (Three.js + Blender 5.3) Türkiye Mimari 3D Kütüphanesi

> **GitHub Deposu:** `https://github.com/smitelagwar/3d_kutuphane`  
> **Hedef Entegrasyon Sitesi:** `https://muhendislik-site.vercel.app/` (`https://github.com/smitelagwar/muhendislik-site`)

MimarKatalog, dış cephe ve iç mekân mimari projeleri için **yapay zekâ ajanlarının sıfır token israfıyla, doğrudan tam kalitede veri çekebilmesi** üzere geliştirilmiş tam yığın (Express + Vite + React + Three.js + Blender 5.3) 3D varlık, PBR malzeme, HDRI ışıklandırma ve parametrik yapı derleyicisi platformudur.

---

## Canlı Envanter Özeti

| Modül | Adet / Kapsam | Three.js Çıktısı | Blender 5.3 Çıktısı |
| :--- | :--- | :--- | :--- |
| **3D Mimari & Mobilya Kataloğu** | **1.006 varlık** (119 Türk CAD, 65 Komple Oda, 178 Amazon ABO, 130 Poly Haven, 507 HF, 7 Khronos) | **%100 Doğrudan HTTP 200 Binary `.GLB`** (`CORS=*`, `CORP=cross-origin`, 1:1 metrik Y-up) | Python `.py` içe aktarma & kurulum betiği |
| **PBR Malzeme & Shader Kütüphanesi** | **206 malzeme** (120 Poly Haven CC0 2K/4K + 86 Türk prosedürel taş/ahşap/sıva/metal) | JSON PBR tarifi + CC0 harita URL'leri + 512×512 prosedürel `CanvasTexture` | Cycles / EEVEE Principled BSDF `.py` |
| **HDRI Gökyüzü & Işık Stüdyosu** | **24 HDRI** (Ege/Akdeniz gün ışığı, altın saat, mavi saat, iç mekân stüdyo) | `.hdr` (2K/4K) + PMREM + ACES Filmic + Güneş/Hemisphere rig | Cycles / AgX `.exr` + kamera/video rig `.py` |
| **JSON Kat Planı → 3D Kabuk Derleyici v2.0** | 4 hazır Türk şablonu + serbest JSON (`autoHeal` varsayılan açık) | Doğrudan Y-up binary `.GLB` + oda/kamera JSON manifesti | Zero-Boolean Blender 5.3 `.py` betiği |
| **Çok Katlı Türk Apartmanı Üreticisi v2.0** | 5 hazır Türk apartman şablonu + serbest parametre JSON | Doğrudan Y-up binary `.GLB` + Y-up mobilya yerleştirme manifesti | Idempotent Blender 5.3 `.py` betiği |

---

## Yapay Zekâ ve Geliştiriciler İçin Dokümantasyon Haritası

Sistemi anlamak veya başka bir projeye entegre etmek için aşağıdaki Markdown dosyalarını sırasıyla okuyun (aynı dosyalar çalışan sunucuda `/api/v1/docs/:ad` üzerinden de servis edilir):

1. **[`ARCHITECTURE.md`](./ARCHITECTURE.md)** *(HTTP: `/api/v1/docs/architecture`)*  
   Neyin nerede olduğu, tüm klasör/dosya haritası, 5 model sağlayıcısının `.GLB`'ye nasıl dönüştürüldüğü, koordinat sistemi (Blender Z-up cm → Three.js Y-up metre) ve tam REST API tablosu.
2. **[`AI_MODEL_FETCH_GUIDE.md`](./AI_MODEL_FETCH_GUIDE.md)** *(HTTP: `/api/v1/docs/ai-model-fetch-guide`)*  
   Yapay zekânın hazır 3D modelleri, komple odaları, PBR malzemeleri, HDRI ışıkları, kat planlarını ve apartmanları tek satırda nasıl çekeceği; SDK kullanımı (`sdk.mjs` & strict-TypeScript `sdk.ts`), hafif sayfalama (`?compact=1`), bellek yönetimi (`dispose` / `clearCache`) ve sık yapılan hatalar.
3. **[`MUHENDISLIK_SITE_INTEGRATION.md`](./MUHENDISLIK_SITE_INTEGRATION.md)** *(HTTP: `/api/v1/docs/muhendislik-site-integration`)*  
   **`https://muhendislik-site.vercel.app/`** (`Next.js 16.4.6` + `React 19` + `TypeScript strict` + `three@0.172.0` + `@mlightcad/*` CAD) için birebir hazırlanmış uçtan uca entegrasyon rehberi, canlı sunucu yayınlama adımları ve yapay zekâya verilecek hazır devir prompt'u.
4. **[`MASTER.md`](./MASTER.md)** *(HTTP: `/api/v1/master-instructions`)*  
   Projenin kalıcı mimari tasarım kuralları, Türk yapı standartları ve ürün kalite ilkeleri.
5. **[`SYSTEM_KNOWLEDGE_BASE.json`](./SYSTEM_KNOWLEDGE_BASE.json)** *(HTTP: `/api/v1/system-registry` ve `/api/v1/system-registry.md`)*  
   Sürekli güncellenen canlı Sistem Hafızası ve sürüm değişiklik günlüğü.

---

## Hızlı Başlangıç (Lokal Geliştirme & Canlı Yayın)

### 1. Lokal Çalıştırma (Port 3000)

```bash
npm install
npm run dev
```

Sunucu açıldığında kontrol edin:
- Sağlık kontrolü: `GET http://localhost:3000/api/v1/health`
- Kategori ağacı: `GET http://localhost:3000/api/v1/categories`
- Hafif katalog araması: `GET http://localhost:3000/api/v1/catalog?compact=1&limit=24&q=koltuk`
- Strict-TypeScript Three.js SDK: `GET http://localhost:3000/api/v1/three/sdk.ts`
- ESM Three.js SDK: `GET http://localhost:3000/api/v1/three/sdk.mjs`

### 2. Production Build & Docker ile Yayınlama (Railway / Render / Cloud Run / Fly.io)

> **Önemli:** `https://muhendislik-site.vercel.app/` gibi harici bir HTTPS üretim sitesi, AI Studio geliştirme önizleme URL'sine (`ais-dev-*`) anonim olarak erişemez. Canlı entegrasyon için bu depoyu (`https://github.com/smitelagwar/3d_kutuphane`) **Railway**, **Render**, **Google Cloud Run** veya **Fly.io** üzerine aşağıdaki `Dockerfile` (veya `npm run build && NODE_ENV=production npx tsx server.ts`) ile yayınlayıp elde ettiğiniz HTTPS adresini `NEXT_PUBLIC_MIMARKATALOG_API_URL` olarak ayarlayın.

```bash
# Docker ile lokal üretim testi
docker build -t mimarkatalog .
docker run -p 3000:3000 -e PORT=3000 mimarkatalog
```

### 3. Doğrulama & Test Komutları

```bash
# TypeScript tip kontrolü
npm run lint

# Üretim derlemesi (dist/)
npm run build

# Tüm 37 birim & entegrasyon testi (Three.js GLB, Kat Planı, Apartman, Spatial QA, Blender 5.3, Sistem Hafızası)
npx --yes tsx --test \
  src/lib/threeJsIntegration.test.ts \
  src/lib/apartmentCompiler.test.ts \
  src/lib/floorplanShellCompiler.test.ts \
  src/lib/systemKnowledgeRegistry.test.ts \
  src/lib/blender53Compatibility.test.ts \
  src/lib/spatialQaValidator.test.ts
```
