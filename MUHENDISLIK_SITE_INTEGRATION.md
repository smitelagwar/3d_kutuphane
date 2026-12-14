# `muhendislik-site.vercel.app` İçin MimarKatalog 3D Kütüphane Entegrasyon Rehberi

> **Kaynak 3D Kütüphane Deposu:** `https://github.com/smitelagwar/3d_kutuphane`  
> **Hedef Mühendislik Sitesi:** `https://muhendislik-site.vercel.app/` (`https://github.com/smitelagwar/muhendislik-site`)

Bu doküman, **`muhendislik-site`** deposunun gerçek teknik yığını incelenerek doğrudan oraya sıfır sürtünmeyle entegre edilecek şekilde hazırlanmıştır.

---

## 1. Hedef Proje Teknik Profili (`muhendislik-site`)

Entegrasyon sırasında uyumsuzluk çıkmaması için `muhendislik-site` deposunun doğrulanmış yığını:

- **Framework:** `Next.js 16.4.6` (`next dev --webpack`, App Router) + `React 19.2.3`
- **TypeScript:** `typescript@^5`, **`"strict": true`** (`tsconfig.next.json`)
- **Mevcut 3D / CAD Paketleri:**
  - `three@0.172.0` ve `@types/three@0.172.0` (**zaten kurulu! Ek 3D paketi gerekmez.**)
  - `@mlightcad/cad-simple-viewer`, `@mlightcad/libredwg-web`, `@node-projects/acad-ts` (mevcut 2B DWG/DXF CAD motoru)
- **Kritik Sürüm Notu (`three@0.172.0`):**
  - `three@0.172.0` sürümünde HDR yükleyicinin adı **`RGBELoader`**'dır (`three/examples/jsm/loaders/RGBELoader.js`). (`HDRLoader` yalnızca `three >= 0.180` ile geldi; MimarKatalog SDK her ikisini de otomatik destekler.)

---

## 2. Ön Koşul: 3D Kütüphane Sunucusunu Canlıya Alma (Önemli!)

`muhendislik-site.vercel.app` internet üzerinden herkese açık HTTPS ile çalıştığı için, **`3d_kutuphane` sunucusunun herkese açık bir HTTPS adresinde çalışması gerekir**.

> **Dikkat:** Google AI Studio geliştirme önizleme adresi (`https://ais-dev-*.run.app`) oturum korumalıdır; Vercel'deki canlı site oradan anonim veri çekemez.

### Önerilen Ücretsiz/Hızlı Yayınlama (2 Dakika)

`https://github.com/smitelagwar/3d_kutuphane` deposunu aşağıdaki platformlardan birine bağlayın (kök dizindeki `Dockerfile` otomatik algılanır):

- **Google Cloud Run** *(önerilen — ücretsiz katman, otomatik HTTPS, hızlı GLB önbelleği)*
- **Railway** veya **Render** *(GitHub'dan `Dockerfile` ile tek tık yayın)*
- **Lokal Geliştirme Testi İçin:** `3d_kutuphane` → `http://localhost:3000`, `muhendislik-site` → `http://localhost:3001`

Yayınladıktan sonra sağlık kontrolünü doğrulayın:

```bash
curl https://<MIMARKATALOG_CANLI_ALAN_ADINIZ>/api/v1/health
# Beklenen: { "status": "ok", "cors": "*", "corp": "cross-origin", "counts": { "assets": 1006, ... } }
```

### `muhendislik-site` Ortam Değişkeni (`.env.local` & Vercel Environment Variables)

```env
# MimarKatalog 3D Kütüphane API Adresi (sonunda "/" olmadan)
NEXT_PUBLIC_MIMARKATALOG_API_URL=https://<MIMARKATALOG_CANLI_ALAN_ADINIZ>
```

---

## 3. Adım Adım Next.js 16 Entegrasyon Planı

### Adım 1 — Strict-TypeScript Three.js SDK'sını Projeye Alma

Next.js Webpack/Turbopack uzaktan `import('https://...')` çağrılarını engeller. Bunun yerine MimarKatalog sunucusunun ürettiği **`tsc --strict --noEmit` doğrulamalı** tek dosya SDK'yı projeye kaydedin:

```bash
curl -sS "$NEXT_PUBLIC_MIMARKATALOG_API_URL/api/v1/three/sdk.ts" \
  -o src/lib/mimarKatalogThree.ts
```

> **Kontrol:** Bu dosya sıfır harici bağımlılığa sahiptir ve `muhendislik-site`'ın `"strict": true` derlemesinden sıfır hatayla geçer.

### Adım 2 — `next.config.ts` Görsel Alan Adı İzni (İsteğe Bağlı `next/image` İçin)

MimarKatalog önizleme görselleri (`previewImageUrl`) standart `<img>` etiketiyle doğrudan çalışır (`CORS=*` ve `CORP=cross-origin` açıktır). Eğer Next.js `<Image />` bileşeni kullanılacaksa `next.config.ts` içindeki `images.remotePatterns` listesine MimarKatalog sunucu alan adını ve Poly Haven CDN'ini (`cdn.polyhaven.com`) ekleyin.

### Adım 3 — İstemci Fabrika Yardımcısını Oluşturma (`src/lib/mimarKatalogClient.ts`)

```ts
'use client';

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createMimarKatalogThree } from './mimarKatalogThree';

export const MIMARKATALOG_BASE_URL = (
  process.env.NEXT_PUBLIC_MIMARKATALOG_API_URL || 'http://localhost:3000'
).replace(/\/$/, '');

let singletonClient: ReturnType<typeof createMimarKatalogThree> | null = null;

export function getMimarKatalogClient() {
  if (!singletonClient) {
    singletonClient = createMimarKatalogThree({
      THREE,
      GLTFLoader,
      RGBELoader, // muhendislik-site uses three@0.172.0
      RoomEnvironment,
      baseUrl: MIMARKATALOG_BASE_URL,
    });
  }
  return singletonClient;
}
```

### Adım 4 — Hafif Katalog Seçici API Kullanımı (UI Performansı)

Katalog paneli açıldığında **asla 1.006 tam kaydı birden indirmeyin**. Önce kategori ağacını (`~3 KB`), ardından `compact=1` ile sayfalı sonuçları (`~15 KB`) çekin:

```ts
const mk = getMimarKatalogClient();

// 1. Sol filtre ağacı (~3 KB)
const { categories, totalCatalog } = await mk.getCategories();

// 2. Arama + sayfalama (24 kart ≈ 15 KB)
const { items, matchedCount } = await mk.search(searchQuery, {
  category: selectedCategory === 'Tümü' ? undefined : selectedCategory,
  compact: true,
  limit: 24,
  offset: page * 24,
});
```

### Adım 5 — `'use client'` Three.js 3D Görüntüleyici & React 19 StrictMode Koruması

```tsx
'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { getMimarKatalogClient } from '@/lib/mimarKatalogClient';

export function MimarKatalog3DViewport({ assetId }: { assetId: string }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let cancelled = false;
    let rafId = 0;
    let loadedAsset: { group: THREE.Group; dispose: () => void } | null = null;
    let hdriRig: { dispose: () => void } | null = null;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#ece8e0');

    const camera = new THREE.PerspectiveCamera(42, el.clientWidth / el.clientHeight, 0.05, 250);
    camera.position.set(3.2, 2.4, 4.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;

    const mk = getMimarKatalogClient();

    (async () => {
      try {
        hdriRig = await mk.applyHdri(scene, renderer, 'hdri-kloofendal-48d-puresky', {
          applyBackground: false,
          addSunRig: true,
        });
        if (cancelled) {
          hdriRig.dispose();
          return;
        }

        loadedAsset = await mk.loadAsset(assetId);
        if (cancelled) {
          loadedAsset.dispose();
          return;
        }
        scene.add(loadedAsset.group);

        // Otomatik kamera kadrajı
        const box = new THREE.Box3().setFromObject(loadedAsset.group);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const radius = Math.max(size.length() * 0.65, 0.8);
        controls.target.copy(center);
        camera.position.set(center.x + radius, center.y + radius * 0.65, center.z + radius * 1.2);
        controls.update();
      } catch (err) {
        console.error('MimarKatalog 3D yükleme hatası:', err);
      }
    })();

    const onResize = () => {
      if (!el) return;
      camera.aspect = el.clientWidth / Math.max(1, el.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(el.clientWidth, el.clientHeight);
    };
    window.addEventListener('resize', onResize);

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      if (loadedAsset) {
        scene.remove(loadedAsset.group);
        loadedAsset.dispose();
      }
      if (hdriRig) hdriRig.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [assetId]);

  return <div ref={containerRef} className="h-[520px] w-full rounded-xl overflow-hidden" />;
}
```

### Adım 6 — `muhendislik-site` İçi DWG/DXF & Mühendislik Araçlarıyla Köprü Senaryoları

MimarKatalog'un mevcut uçları `muhendislik-site`'taki mühendislik iş akışlarıyla doğrudan birleşebilir:
1. **3D Mimari Katalog & İnceleme Sayfası** (`/3d-kutuphane` veya araçlar altında): 1.006 ürün, 65 komple oda, 206 PBR malzeme ve 24 HDRI'yi siteden ayrılmadan 3B inceleme ve `.GLB` indirme.
2. **Parametrik Kat Planı & Çok Katlı Türk Apartmanı 3D Önizleyici**: Kullanıcının girdiği kat sayısı, daire tipi (`2+1`, `3+1`, `4+1`), ayrık/bitişik nizam ve dükkan/bodrum parametrelerini `mk.buildApartment({...})` ile anında 3B binaya çevirme.
3. **2B CAD / Plan → 3B Yapı Kabuğu Dönüştürme**: `muhendislik-site`'taki oda dikdörtgenlerini/poligonlarını `cm` cinsinden `mk.buildFloorplan({ projectName, rooms })` çağrısına vererek sıfır çakışmalı 3B kabuk üretme.

---

## 4. `muhendislik-site` Yapay Zekâ Ajanına Kopyala-Yapıştır Devir Prompt'u

Aşağıdaki metni `muhendislik-site` deposunda çalışan yapay zekâya doğrudan verebilirsiniz:

```text
MimarKatalog 3D kütüphanemi (https://github.com/smitelagwar/3d_kutuphane) bu Next.js 16 (muhendislik-site) projeme entegre et.

Önce şu dokümanları oku:
1. https://raw.githubusercontent.com/smitelagwar/3d_kutuphane/main/MUHENDISLIK_SITE_INTEGRATION.md
2. https://raw.githubusercontent.com/smitelagwar/3d_kutuphane/main/AI_MODEL_FETCH_GUIDE.md
3. https://raw.githubusercontent.com/smitelagwar/3d_kutuphane/main/ARCHITECTURE.md

Kurallar:
- Bu projede three@0.172.0 zaten kurulu; ek 3D kütüphane kurma ve HDR yükleyici olarak RGBELoader kullan.
- API taban adresini NEXT_PUBLIC_MIMARKATALOG_API_URL ortam değişkeninden al (fallback: http://localhost:3000).
- Strict TypeScript SDK'yı (/api/v1/three/sdk.ts) src/lib/mimarKatalogThree.ts içine al ve src/lib/mimarKatalogClient.ts singleton istemcisini oluştur.
- Katalog listelemede mutlaka /api/v1/categories ve /api/v1/catalog?compact=1&limit=24&offset=... kullan; asla tüm 1.006 kaydı tek seferde çekme.
- 3D görüntüleyici bileşenini 'use client' olarak yaz, React 19 StrictMode unmount iptal bayrağını (cancelled) ve dispose() temizliğini eksiksiz uygula.
- İş bitince next build / tsc --noEmit ve canlı tarayıcı 3D render testiyle (sıfır konsol/CORS hatası) doğrula.
```
