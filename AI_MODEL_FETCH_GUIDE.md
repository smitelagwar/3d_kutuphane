# Yapay Zekâ (AI) İçin Hazır 3D Model, PBR, HDRI & Bina Çekme Rehberi (`AI_MODEL_FETCH_GUIDE.md`)

Bu rehber, **MimarKatalog** (`https://github.com/smitelagwar/3d_kutuphane`) sunucusundan **sıfır token israfıyla, tek satır kodla, 1:1 gerçek metrik ölçüde** 3D model (`.GLB`), komple oda, PBR malzeme, HDRI gökyüzü, kat planı kabuğu ve çok katlı apartman çekmek isteyen yapay zekâ ajanları ve frontend geliştiricileri için hazırlanmıştır.

> **Temel Garanti:** Katalogdaki **1.006/1.006 varlığın tamamı** (`tr-*`, `oda-*`, `ph-*`, `abo-*`, `hf-*`, `kh-*`, `bath-*`, `exp-*`, `laundry-*`) aynı tek tip uçtan doğrudan **`HTTP 200`**, **`Content-Type: model/gltf-binary`**, **`Access-Control-Allow-Origin: *`** ve **`Cross-Origin-Resource-Policy: cross-origin`** başlıklarıyla **tek dosya ikili `.GLB`** olarak gelir. Ek yönlendirme (302) yoktur, harici kırık doku bağlantısı yoktur.

---

## 1. İki Kullanım Yolu (Hangisini Seçmelisin?)

| Kullanım Senaryosu | Önerilen Yöntem | Neden? |
| :--- | :--- | :--- |
| **Next.js / Vite / TypeScript Projesine Entegrasyon** *(ör. `muhendislik-site`)* | `GET {BASE_URL}/api/v1/three/sdk.ts` dosyasını projeye `src/lib/mimarKatalogThree.ts` olarak kaydetmek | `tsc --strict --noEmit` ile %100 uyumludur; Webpack/Turbopack uzaktan ESM import kısıtlarına takılmaz; tam tip desteği verir. |
| **Saf Tarayıcı / Hızlı Prototip / Sandbox** | `import { createMimarKatalogThree } from '{BASE_URL}/api/v1/three/sdk.mjs'` | Kurulum gerektirmez; kendi `THREE` ve `GLTFLoader` örneğinizi enjekte ederek hemen çalışır. |
| **SDK Olmadan Ham `GLTFLoader` / `fetch`** | Doğrudan `GET {BASE_URL}/api/v1/catalog/{id}/model.glb` | Herhangi bir 3D motor (Three.js, Babylon.js, React Three Fiber, `<model-viewer>`) ile sıfır bağımlılıkla çalışır. |

---

## 2. Plug-and-Play Three.js SDK Kurulumu

SDK harici hiçbir paket içermez; çağıran projenin kendi `three` sürümünü kullanır.

```ts
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
// Not: three <= 0.179 için RGBELoader, three >= 0.180 için HDRLoader (ikisi de desteklenir!)
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createMimarKatalogThree } from './mimarKatalogThree'; // /api/v1/three/sdk.ts

const mk = createMimarKatalogThree({
  THREE,
  GLTFLoader,
  RGBELoader, // veya three >= 0.180 için HDRLoader
  RoomEnvironment,
  baseUrl: process.env.NEXT_PUBLIC_MIMARKATALOG_API_URL, // örn. https://mimarkatalog-api.onrender.com
});
```

---

## 3. Hazır 3D Model Çekme Senaryoları

### A. Tekil Model Yükleme (Tam ID veya Türkçe Serbest Arama)

SDK, gelen metin bir slug ID değilse (boşluk, Türkçe karakter veya `+` içeriyorsa) 404 oluşturmadan doğrudan Türkçe bulanık aramaya gider:

```ts
// 1. Kesin ID ile (önerilen — deterministik)
const chair = await mk.loadAsset('ph-sofa-03', {
  position: [0, 0, 0],
  rotationYDeg: 90,
});
scene.add(chair.group); // chair.object de aynı Group'a işaret eder!
console.log(chair.sizeMeters); // { width: 2.73, height: 1.02, depth: 1.05 }

// 2. Türkçe doğal dil aramasıyla (404 hatası üretmez!)
const sofa = await mk.loadAsset('köşe koltuk', {
  position: [2.4, 0, -1.5],
  rotationYDeg: 180,
});
scene.add(sofa.group);

// 3. Duvar tipi armatür (stüdyo arka duvarı temizlenmiş gerçek ölçü, otomatik duvar kotu)
const toilet = await mk.loadAsset('tr-banyo-asma-klozet', {
  position: [-1.2, 0.41, -2.0], // verilmezse recommendedMountHeightM (0.41m) kullanılır
});
scene.add(toilet.group);

// 4. Dokulu Türk halısı (gerçek PNG dokusu GLB içine gömülüdür)
const rug = await mk.loadAsset('tr-hali-anatolia-dokuma', {
  position: [0, 0.002, 0],
});
scene.add(rug.group);
```

### B. Komple Oda Tasarımı Çekme (`65` Hazır Oda — Mutfak, Salon, Yatak Odası, Banyo)

Komple odalar (`oda-*`) duvar/zemin/tavan/dolap kabuğunu gerçek PNG dokularıyla yükler ve içindeki harici PBR mobilyaları (`placements`) otomatik olarak doğru 1:1 koordinatlara yerleştirir:

```ts
const kitchen = await mk.loadAsset('oda-mutfak-kasmir-ada', {
  hydrateChildren: true, // varsayılan true: bar tabureleri, saksı, vazo vb. otomatik yüklenir
});
scene.add(kitchen.group);
```

### C. Katalog Arama, Kategori Ağacı & Hafif Sayfalama (`?compact=1`)

Kullanıcı arayüzünde (ör. model seçici paneli) tüm 1.006 ürünün ağır Blender metinlerini çekmeyin — **`compact: true`** ve **`offset` / `limit`** kullanın (~15 KB yanıt!):

```ts
// 1. Kategori ve alt grup ağacını çek (~3 KB)
const tree = await mk.getCategories();
// tree.categories -> [{ name: 'Banyo', count: 210, subCategories: [...] }, ...]

// 2. Sayfalanmış hafif arama (24 kart ≈ 15 KB)
const page1 = await mk.search('klozet', {
  category: 'Banyo',
  compact: true,
  limit: 24,
  offset: 0,
});

// Her öğede garanti edilen alanlar:
// item.id, item.name, item.category, item.subCategory, item.placement
// item.dimensionsCm -> { width, depth, height }
// item.previewImageUrl -> Mutlak HTTPS/HTTP görsel URL'si (CORS & CORP açık)
// item.model3dUrl / item.threeJs.glbUrl -> Mutlak .GLB URL'si
```

### D. 206 PBR Malzeme Yükleme (`MeshPhysicalMaterial`)

120 Poly Haven CC0 malzeme gerçek 2K/4K `map + normalMap + roughnessMap` indirir; 86 Türk prosedürel malzeme (Denizli Traverten, Calacatta Viola, Balıksırtı Meşe vb.) anında 512×512 seamless `CanvasTexture` + `bumpMap` üretir:

```ts
// Tam ID veya Türkçe arama ile
const travertenMat = await mk.loadMaterial('traverten', {
  repeat: [4, 4],
  resolution: '2k',
});
floorMesh.material = travertenMat;
```

### E. 24 HDRI Gökyüzü & Güneş Işıklandırması

Tek çağrıyla `ACESFilmicToneMapping`, `SRGBColorSpace`, `PMREMGenerator` ortam yansıması, yönlü güneş + hemisphere dolgu ışığı ve ağ hatasında otomatik `RoomEnvironment` yedeği kurar:

```ts
const lighting = await mk.applyHdri(scene, renderer, 'gün batımı', {
  applyBackground: true, // setBackground: true da kabul edilir
  addSunRig: true,
  exposure: 1.0,
});
// lighting.hdri.id -> 'hdri-venice-sunset'
```

### F. Kat Planı Kabuğu (`Floorplan`) & Çok Katlı Türk Apartmanı v2.0

Hem hazır Türkçe preset isimleriyle hem de **özel JSON** ile doğrudan Y-up binary `.GLB` + oda koordinat manifesti üretir:

```ts
// 1. Hazır kat planı şablonu (exact ID veya Türkçe arama)
const fp = await mk.buildFloorplan('2+1 daire'); // -> Istanbul_Luks_2Plus1_Daire
scene.add(fp.group);
console.log(fp.rooms);   // Her odanın metre bazlı merkez/alan bilgisi
console.log(fp.cameras); // Hazır iç/dış mimari kamera pozisyonları

// 2. Özel JSON'dan anında 3D Kat Planı (yalnızca odalar verilse bile duvarları otomatik sentezler!)
const customFp = await mk.buildFloorplan({
  projectName: 'Ozel_Villa_Zemin',
  rooms: [
    { id: 'salon', name: 'Salon', type: 'living', rectCm: { x: 0, y: 0, width: 520, depth: 420 } },
    { id: 'mutfak', name: 'Mutfak', type: 'kitchen', rectCm: { x: 520, y: 0, width: 340, depth: 420 } },
  ],
});
scene.add(customFp.group);

// 3. Çok Katlı Türk Apartmanı (hazır şablon veya kısmi parametre JSON)
const apt = await mk.buildApartment('bağdat caddesi');
scene.add(apt.group);
console.log(apt.furnishingManifest); // Kat kat tüm daire odalarının Y-up dünya koordinatları

const customApt = await mk.buildApartment({
  normalFloors: 4,
  unitType: '2+1',
  hasGroundShops: true,
});
scene.add(customApt.group);
```

---

## 4. Ham HTTP / `GLTFLoader` Kullanımı (SDK Olmadan)

Herhangi bir motor veya betik doğrudan şu URL'leri çağırabilir:

```ts
// Tekil model binary .GLB (1.006/1.006)
const glbUrl = `${BASE_URL}/api/v1/catalog/tr-banyo-asma-klozet/model.glb`;

// Özel JSON'dan binary .GLB (POST — varsayılan autoHeal=true)
const resp = await fetch(`${BASE_URL}/api/v1/floorplan/three-glb`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    projectName: 'Hizli_Plan',
    rooms: [{ id: 'r1', name: 'Salon', rectCm: { x: 0, y: 0, width: 500, depth: 400 } }],
  }),
});
const glbArrayBuffer = await resp.arrayBuffer();
```

---

## 5. Bellek Yönetimi, Performans & Sık Yapılan Hatalar

1. **Aynı Modelden Birden Fazla Kopya Silme (`dispose`)**:
   - SDK, önbellekteki paylaşımlı geometri ve dokuları `__mkShared = true` olarak korur ve her kopyaya kendi materyal klonunu verir.
   - Bir kopyayı sahneden kaldırırken **`scene.remove(item.group); item.dispose();`** çağırmanız yeterlidir — sahnedeki diğer kopyalar bozulmaz.
   - Sayfa/bileşen tamamen kapanırken tüm GPU önbelleğini temizlemek için **`await mk.clearCache()`** çağırın.
2. **React 19 StrictMode Çift Mount Koruması**:
   - `useEffect` içinde asenkron `mk.loadAsset(...)` çağırırken mutlaka `let cancelled = false;` bayrağı kullanın; unmount olduktan sonra gelen sonucu sahneye eklemeyin ve `item.dispose()` ile temizleyin.
3. **Renk Uzayı ve Ton Eşleme**:
   - Renderer üzerinde `renderer.outputColorSpace = THREE.SRGBColorSpace` ve `renderer.toneMapping = THREE.ACESFilmicToneMapping` açık olmalıdır (`mk.applyHdri` bunu otomatik ayarlar).
4. **Düşük Güçlü / Yazılım WebGL Cihazları**:
   - `loadMaterial(..., { isSoftwareGl: true })` ve `applyHdri(..., { isSoftwareGl: true })` seçenekleri gölge haritasını ve anizotropiyi optimize eder.
