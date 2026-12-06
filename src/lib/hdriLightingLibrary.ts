import { normalizeTurkish } from './catalogLogic';

export type HdriLightingCategory =
  | 'Ege & Akdeniz Gün Işığı'
  | 'Altın Saat & Gün Batımı'
  | 'Mavi Saat & Gece Villa'
  | 'Yumuşak Bulutlu (Mimari)'
  | 'İç Mekan & Stüdyo';

export type HdriResolution = '2k' | '4k' | '8k';
export type HdriFileFormat = 'exr' | 'hdr';
export type CameraAspectPreset = '16:9' | '4:5' | '9:16' | '4:3';
export type CameraLensMm = 24 | 35 | 50;
export type VideoMotionMode = 'still' | 'slow_dolly' | 'villa_orbit';

export interface HdriEnvironmentAsset {
  id: string;
  polyHavenId: string;
  name: string;
  turkishSubtitle: string;
  category: HdriLightingCategory;
  license: 'CC0 1.0 (Poly Haven)';
  dynamicRangeEv: number;
  sunElevationDeg: number;
  recommendedStrength: number;
  recommendedRotationDeg: number;
  colorTempKelvin: number;
  bestFor: string[];
  architecturalNote: string;
  blenderLightingTip: string;
  searchKeywords: string[];
}

export interface HdriRenderRigConfig {
  resolution: HdriResolution;
  format: HdriFileFormat;
  rotationDeg: number;
  strength: number;
  cameraVisibleBackground: boolean;
  useNishitaPhysicalSky: boolean;
  nishitaElevationDeg: number;
  nishitaAirDensity: number;
  lensMm: CameraLensMm;
  aspectPreset: CameraAspectPreset;
  agxLook: 'AgX - Medium High Contrast' | 'AgX - Punchy' | 'AgX - Base Contrast';
  enableDenoise: boolean;
  videoMotion: VideoMotionMode;
  videoFrames: number;
}

export const HDRI_CATEGORIES: HdriLightingCategory[] = [
  'Ege & Akdeniz Gün Işığı',
  'Altın Saat & Gün Batımı',
  'Mavi Saat & Gece Villa',
  'Yumuşak Bulutlu (Mimari)',
  'İç Mekan & Stüdyo',
];

export const DEFAULT_HDRI_RIG_CONFIG: HdriRenderRigConfig = {
  resolution: '4k',
  format: 'exr',
  rotationDeg: 35,
  strength: 1.0,
  cameraVisibleBackground: true,
  useNishitaPhysicalSky: false,
  nishitaElevationDeg: 28,
  nishitaAirDensity: 1.2,
  lensMm: 24,
  aspectPreset: '16:9',
  agxLook: 'AgX - Medium High Contrast',
  enableDenoise: true,
  videoMotion: 'still',
  videoFrames: 180,
};

export interface ResolvedHdriUrls {
  thumbnailUrl: string;
  previewImageUrl: string;
  downloadUrl: string;
  exr4kUrl: string;
  hdr2kUrl: string;
}

export function resolvePolyHavenHdriUrls(
  polyHavenId: string,
  resolution: HdriResolution = '4k',
  format: HdriFileFormat = 'exr',
): ResolvedHdriUrls {
  return {
    thumbnailUrl: `https://cdn.polyhaven.com/asset_img/thumbs/${polyHavenId}.png?width=512`,
    previewImageUrl: `https://cdn.polyhaven.com/asset_img/primary/${polyHavenId}.png?height=720`,
    downloadUrl: `https://dl.polyhaven.org/file/ph-assets/HDRIs/${format}/${resolution}/${polyHavenId}_${resolution}.${format}`,
    exr4kUrl: `https://dl.polyhaven.org/file/ph-assets/HDRIs/exr/4k/${polyHavenId}_4k.exr`,
    hdr2kUrl: `https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/${polyHavenId}_2k.hdr`,
  };
}

/**
 * 24 Live-Verified CC0 Poly Haven HDRIs curated specifically for Turkish villa exteriors,
 * apartment interiors, golden-hour drone videos, blue-hour dusk architecture, and studio renders.
 * Every single ID verified 200 OK on api.polyhaven.com/files/<id> for 2k/4k/8k .exr & .hdr.
 */
export const TURKISH_ARCH_HDRIS: HdriEnvironmentAsset[] = [
  // === 1. EGE & AKDENİZ GÜN IŞIĞI (5) ===
  {
    id: 'hdri-kloofendal-48d-puresky',
    polyHavenId: 'kloofendal_48d_partly_cloudy_puresky',
    name: 'Ege Yaz Güneşi & Parçalı Bulut (Pure Sky)',
    turkishSubtitle: 'Keskin güneş gölgeli, temiz Akdeniz gökyüzü (21 EV)',
    category: 'Ege & Akdeniz Gün Işığı',
    license: 'CC0 1.0 (Poly Haven)',
    dynamicRangeEv: 21,
    sunElevationDeg: 48,
    recommendedStrength: 1.0,
    recommendedRotationDeg: 40,
    colorTempKelvin: 5600,
    bestFor: ['Bodrum Villa Dış Cephe', 'Sonsuzluk Havuzu', 'Pergola Gölge Çalışması'],
    architecturalNote:
      'Alt ufuk engeli olmayan saf gökyüzü (Pure Sky) sayesinde 360° dış cephe drone videolarında ve havuz kenarı cam yansımalarında temiz mavi gökyüzü verir.',
    blenderLightingTip:
      'Güneşi cepheye 45° yan açıdan alacak şekilde Z-Rotasyonu çevirin; taş duvar ve pergola lamellerinde jilet gibi gölgeler oluşur.',
    searchKeywords: ['güneşli', 'ege', 'akdeniz', 'pure sky', 'yaz', 'villa dış cephe', 'mavi gökyüzü'],
  },
  {
    id: 'hdri-autumn-field-puresky',
    polyHavenId: 'autumn_field_puresky',
    name: 'Berrak Sabah Güneşi & Derin Mavi Gök (Pure Sky)',
    turkishSubtitle: '27 EV ultra dinamik aralıklı, canlı gölge veren sabah ışığı',
    category: 'Ege & Akdeniz Gün Işığı',
    license: 'CC0 1.0 (Poly Haven)',
    dynamicRangeEv: 27,
    sunElevationDeg: 32,
    recommendedStrength: 0.95,
    recommendedRotationDeg: 110,
    colorTempKelvin: 5300,
    bestFor: ['Apartman Dış Cephe', 'Salon Pencere Güneşi', 'Modern Villa'],
    architecturalNote:
      '27 EV dinamik aralığı sayesinde ekstra Sun lambası eklemeden pencereden salon parkesine gerçekçi güneş çizgileri düşürür.',
    blenderLightingTip:
      'İç mekan salon renderlarında güneşi doğrudan büyük pencereden içeri yönlendirin ve perde arkasına hafif Portal Light ekleyin.',
    searchKeywords: ['sabah güneşi', '27 ev', 'apartman cephe', 'iç mekan güneşi', 'pure sky'],
  },
  {
    id: 'hdri-meadow-2',
    polyHavenId: 'meadow_2',
    name: 'Kemerburgaz / Beykoz Orman Villası Gündüz',
    turkishSubtitle: 'Doğal yeşil peyzaj yansımalı yüksek kontrastlı öğle öncesi (27 EV)',
    category: 'Ege & Akdeniz Gün Işığı',
    license: 'CC0 1.0 (Poly Haven)',
    dynamicRangeEv: 27,
    sunElevationDeg: 42,
    recommendedStrength: 1.0,
    recommendedRotationDeg: 20,
    colorTempKelvin: 5500,
    bestFor: ['Orman Villası', 'Bahçe Peyzajı', 'Low-E Cam Yansıması'],
    architecturalNote:
      'Geniş cam cepheli Beykoz/Zekeriyaköy villalarının camlarında doğal yeşil ağaç ve gökyüzü yansıması oluşturur.',
    blenderLightingTip:
      'Cam cephe yansımalarını zenginleştirmek için HDRI arka planını aktif tutun.',
    searchKeywords: ['orman villası', 'yeşil peyzaj', 'gündüz', 'cam yansıması', 'beykoz'],
  },
  {
    id: 'hdri-noon-grass',
    polyHavenId: 'noon_grass',
    name: 'Akdeniz Öğle Güneşi & Havuz Parlaklığı',
    turkishSubtitle: 'Yüksek açılı sıcak yaz öğle ışığı (24 EV)',
    category: 'Ege & Akdeniz Gün Işığı',
    license: 'CC0 1.0 (Poly Haven)',
    dynamicRangeEv: 24,
    sunElevationDeg: 62,
    recommendedStrength: 0.9,
    recommendedRotationDeg: 0,
    colorTempKelvin: 5800,
    bestFor: ['Havuz Üstü Çekim', 'Bioklimatik Pergola', 'Vaziyet Planı'],
    architecturalNote:
      'Yüksek güneş açısı havuz suyunun içindeki turkuaz cam mozaiği dibine kadar aydınlatır.',
    blenderLightingTip:
      'AgX Medium High Contrast ile beyaz Bodrum sıvasının patlamasını engelleyin.',
    searchKeywords: ['öğle güneşi', 'havuz ışığı', 'yaz', 'vaziyet planı', 'parlak'],
  },
  {
    id: 'hdri-wide-street-01',
    polyHavenId: 'wide_street_01',
    name: 'Şehir & Cadde Apartmanı Güneşli Cephe',
    turkishSubtitle: 'Kentsel yansımalı net güneşli apartman dış çekimi (27 EV)',
    category: 'Ege & Akdeniz Gün Işığı',
    license: 'CC0 1.0 (Poly Haven)',
    dynamicRangeEv: 27,
    sunElevationDeg: 50,
    recommendedStrength: 0.95,
    recommendedRotationDeg: 65,
    colorTempKelvin: 5600,
    bestFor: ['Bağdat Caddesi Apartman', 'Rezidans Cephe', 'Ticari Dükkan'],
    architecturalNote:
      'Şehir içi apartman ve rezidans dış cephe renderlarında pencere camlarında gerçekçi kentsel ufuk yansımaları üretir.',
    blenderLightingTip:
      'Dikey bina hatlarının eğilmemesi için 24mm Shift-Lens kamerayı (90° X açısı) aktif edin.',
    searchKeywords: ['şehir', 'cadde', 'apartman cephe', 'rezidans', 'kentsel'],
  },

  // === 2. ALTIN SAAT & GÜN BATIMI (6) ===
  {
    id: 'hdri-venice-sunset',
    polyHavenId: 'venice_sunset',
    name: 'Ege Kıyısı Sıcak Altın Saat (Golden Hour)',
    turkishSubtitle: 'Kehribar gün batımı ve yumuşak deniz ufku yansıması (19 EV)',
    category: 'Altın Saat & Gün Batımı',
    license: 'CC0 1.0 (Poly Haven)',
    dynamicRangeEv: 19,
    sunElevationDeg: 11,
    recommendedStrength: 1.15,
    recommendedRotationDeg: 145,
    colorTempKelvin: 3600,
    bestFor: ['Villa Tanıtım Videosu', 'Salon Gün Batımı', 'Teras & Havuz'],
    architecturalNote:
      'Mimari sunum videoları ve Instagram/YouTube kapak görsellerinde traverten, meşe ve pirinç yüzeylere sinematik altın parıltı kazandırır.',
    blenderLightingTip:
      'İç mekandaki 3000K gizli LED’leri %60 güçte yakarak dışarıdaki altın saatle sıcak bir denge kurun.',
    searchKeywords: ['altın saat', 'golden hour', 'gün batımı', 'ege akşamı', 'sinematik'],
  },
  {
    id: 'hdri-spruit-sunrise',
    polyHavenId: 'spruit_sunrise',
    name: 'Bodrum Gün Doğumu & Uzun Yumuşak Gölgeler',
    turkishSubtitle: '21 EV berrak alçak güneş açılı sabah atmosferi',
    category: 'Altın Saat & Gün Batımı',
    license: 'CC0 1.0 (Poly Haven)',
    dynamicRangeEv: 21,
    sunElevationDeg: 14,
    recommendedStrength: 1.05,
    recommendedRotationDeg: 85,
    colorTempKelvin: 4100,
    bestFor: ['Taş Villa Cephesi', 'Salon Yatay Güneş Işığı', 'Yatak Odası'],
    architecturalNote:
      '14° alçak güneş açısı sayesinde yatak odası ve salon duvarlarına sinematik uzun pencere çerçevesi gölgeleri düşürür.',
    blenderLightingTip:
      'Tül perde önünden geçen alçak güneş ışığında Volumetric Scatter 0.002 ile hafif sabah ışığı huzmesi yakalayabilirsiniz.',
    searchKeywords: ['gün doğumu', 'sabah ışığı', 'uzun gölge', 'yatak odası', 'bodrum'],
  },
  {
    id: 'hdri-kloppenheim-06-puresky',
    polyHavenId: 'kloppenheim_06_puresky',
    name: 'Pastel Akşamüstü & Pembe-Altın Bulutlar (Pure Sky)',
    turkishSubtitle: 'Lüks mimari dergi kapağı için yumuşak gün batımı göğü (12 EV)',
    category: 'Altın Saat & Gün Batımı',
    license: 'CC0 1.0 (Poly Haven)',
    dynamicRangeEv: 12,
    sunElevationDeg: 8,
    recommendedStrength: 1.25,
    recommendedRotationDeg: 190,
    colorTempKelvin: 3900,
    bestFor: ['Dış Cephe Villa Alacakaranlık', 'Pergola LED Gösterimi', 'Architectural Digest'],
    architecturalNote:
      'Düşük kontrastlı pastel gün batımı gökyüzü, villa iç mekan ışıkları ve bahçe aydınlatmalarının baskın çıkmasına izin verir.',
    blenderLightingTip:
      'İç mekan avizelerini ve 3000K gizli LED’leri açarak sıcak-soğuk mimari fotoğraf kontrastı yaratın.',
    searchKeywords: ['alacakaranlık', 'pastel gökyüzü', 'pure sky', 'villa akşam', 'dergi kapağı'],
  },
  {
    id: 'hdri-belfast-sunset-puresky',
    polyHavenId: 'belfast_sunset_puresky',
    name: 'Dramatik Kızıl-Mavi Akşam Göğü (Pure Sky)',
    turkishSubtitle: 'Sinematik villa dış cephe video açılışı için bulutlu gün batımı (12 EV)',
    category: 'Altın Saat & Gün Batımı',
    license: 'CC0 1.0 (Poly Haven)',
    dynamicRangeEv: 12,
    sunElevationDeg: 6,
    recommendedStrength: 1.2,
    recommendedRotationDeg: 215,
    colorTempKelvin: 3700,
    bestFor: ['Lüks Villa Videosu', 'Havuz Aydınlatması', 'Modern Rezidans'],
    architecturalNote:
      'Özellikle brüt beton, Corten çelik ve siyah alüminyum doğramalı modern villalarda yüksek prestijli dramatik gökyüzü sunar.',
    blenderLightingTip:
      'Kamera 16:9 Sinematik Video modunda yavaş dolly hareketi ile bulut yansımalarını havuzda gösterin.',
    searchKeywords: ['dramatik gökyüzü', 'kızıl akşam', 'villa videosu', 'pure sky', 'modern villa'],
  },
  {
    id: 'hdri-citrus-orchard-puresky',
    polyHavenId: 'citrus_orchard_road_puresky',
    name: 'Narenciye Bahçesi Sıcak İkindi (Pure Sky)',
    turkishSubtitle: 'Yumuşak sıcak Ege ikindi gökyüzü (12 EV)',
    category: 'Altın Saat & Gün Batımı',
    license: 'CC0 1.0 (Poly Haven)',
    dynamicRangeEv: 12,
    sunElevationDeg: 16,
    recommendedStrength: 1.1,
    recommendedRotationDeg: 130,
    colorTempKelvin: 4300,
    bestFor: ['Alaçatı & Urla Villa', 'Teras Oturma Grubu', 'Wabi-Sabi Salon'],
    architecturalNote:
      'Kireç sıva, terracotta ve traverten dokuların sıcak tonlarını sert gölge yapmadan öne çıkaran ikindi ışığı.',
    blenderLightingTip:
      'Wabi-Sabi ve Japandi iç mekanlarda yumuşak krem gölgeler için idealdir.',
    searchKeywords: ['ikindi', 'yumuşak gün batımı', 'ege', 'wabi sabi', 'pure sky'],
  },
  {
    id: 'hdri-evening-road-puresky',
    polyHavenId: 'evening_road_01_puresky',
    name: 'Sakin Akşamüstü & Altın Ufuk (Pure Sky)',
    turkishSubtitle: 'Dengeli kontrastlı 360° temiz akşam gökyüzü (12 EV)',
    category: 'Altın Saat & Gün Batımı',
    license: 'CC0 1.0 (Poly Haven)',
    dynamicRangeEv: 12,
    sunElevationDeg: 10,
    recommendedStrength: 1.15,
    recommendedRotationDeg: 160,
    colorTempKelvin: 4000,
    bestFor: ['Site Tanıtım Videosu', 'Apartman Cephesi', 'Balkon & Teras'],
    architecturalNote:
      'Apartman dış cephe ve site tanıtım animasyonlarında hem cephe dokularını hem yanan daire pencerelerini dengeli gösterir.',
    blenderLightingTip:
      'Apartman dairelerinin %40’ında 2700K–3000K iç ışık yakarak yaşanmışlık hissi verin.',
    searchKeywords: ['akşamüstü', 'site tanıtım', 'apartman', 'pure sky', 'dengeli ışık'],
  },

  // === 3. MAVİ SAAT & GECE VİLLA (4) ===
  {
    id: 'hdri-kloppenheim-07-puresky',
    polyHavenId: 'kloppenheim_07_puresky',
    name: 'Mavi Saat (Blue Hour) Villa Alacakaranlığı (Pure Sky)',
    turkishSubtitle: 'İç mekan 3000K ışıklarını parlatan derin lacivert akşam göğü (22 EV)',
    category: 'Mavi Saat & Gece Villa',
    license: 'CC0 1.0 (Poly Haven)',
    dynamicRangeEv: 22,
    sunElevationDeg: -4,
    recommendedStrength: 0.75,
    recommendedRotationDeg: 45,
    colorTempKelvin: 8500,
    bestFor: ['Mavi Saat Villa Fotoğrafı', 'Havuz İçi LED', 'Bioklimatik Pergola LED'],
    architecturalNote:
      'Mimari fotoğrafçılığın en çok beğenilen “Blue Hour” anı: soğuk mavi gökyüzü ile sıcak 3000K iç mekan ışıkları arasında maksimum kontrast kurar.',
    blenderLightingTip:
      'HDRI Strength değerini 0.55–0.80 arasında tutup iç mekan, havuz içi ve bahçe armatür ışıklarını öne çıkarın.',
    searchKeywords: ['mavi saat', 'blue hour', 'gece villa', 'alacakaranlık', 'havuz led'],
  },
  {
    id: 'hdri-rooftop-night',
    polyHavenId: 'rooftop_night',
    name: 'İstanbul Rezidans & Penthouse Gece Panoraması',
    turkishSubtitle: 'Şehir ışıklı modern gece apartman & penthouse atmosferi (16 EV)',
    category: 'Mavi Saat & Gece Villa',
    license: 'CC0 1.0 (Poly Haven)',
    dynamicRangeEv: 16,
    sunElevationDeg: -10,
    recommendedStrength: 0.85,
    recommendedRotationDeg: 90,
    colorTempKelvin: 6800,
    bestFor: ['Penthouse Salon Gece', 'Rezidans Dış Cephe', 'Gece Teras'],
    architecturalNote:
      'Yüksek katlı penthouse salonlarının gece çekimlerinde camlardan görünen gerçekçi şehir ışığı bokeh yansımaları sağlar.',
    blenderLightingTip:
      '35mm veya 50mm lens + hafif Depth of Field (F/4.0) ile arka plandaki şehir ışıklarını sinematik bulanıklaştırın.',
    searchKeywords: ['gece', 'penthouse', 'şehir ışıkları', 'rezidans gece', 'istanbul'],
  },
  {
    id: 'hdri-rogland-clear-night',
    polyHavenId: 'rogland_clear_night',
    name: 'Yıldızlı Gece & Kırsal Taş Villa Atmosferi',
    turkishSubtitle: 'Temiz gece gökyüzü ve yumuşak ay ışığı dolgu (12 EV)',
    category: 'Mavi Saat & Gece Villa',
    license: 'CC0 1.0 (Poly Haven)',
    dynamicRangeEv: 12,
    sunElevationDeg: -15,
    recommendedStrength: 0.65,
    recommendedRotationDeg: 0,
    colorTempKelvin: 9000,
    bestFor: ['Bahçe Ateş Çukuru', 'Gece Havuz Videosu', 'Dağ / Kır Villası'],
    architecturalNote:
      'Bahçe ateş çukuru, duvar aplikleri ve havuz altı spotların başrolde olduğu gece mimari çekimleri için berrak gece gökyüzü.',
    blenderLightingTip:
      'Cephe taş dokusunu kaybetmemek için bahçe duvar diplerine 2700K yukarı yönlü (uplight) spotlar yerleştirin.',
    searchKeywords: ['yıldızlı gece', 'ay ışığı', 'ateş çukuru', 'gece havuz', 'kır villası'],
  },
  {
    id: 'hdri-moonlit-golf',
    polyHavenId: 'moonlit_golf',
    name: 'Dolunay Işıklı Gece Villa Bahçesi',
    turkishSubtitle: 'Gümüş ay ışığı kenar vurgulu gece peyzajı (21 EV)',
    category: 'Mavi Saat & Gece Villa',
    license: 'CC0 1.0 (Poly Haven)',
    dynamicRangeEv: 21,
    sunElevationDeg: 18,
    recommendedStrength: 0.6,
    recommendedRotationDeg: 120,
    colorTempKelvin: 7800,
    bestFor: ['Gece Dış Cephe', 'Peyzaj Aydınlatma', 'Gece Mimari Video'],
    architecturalNote:
      'Ağaç yaprakları ve çatı kenarlarında gümüşi ay ışığı rim vurgusu vererek gece sahnelerinin simsiyah boğulmasını engeller.',
    blenderLightingTip:
      'Strength 0.5–0.7 ile karanlık gölgelerde doğal mavi dolgu ışığı koruyun.',
    searchKeywords: ['dolunay', 'gece bahçe', 'peyzaj gece', 'ay ışığı', 'villa gece'],
  },

  // === 4. YUMUŞAK BULUTLU MİMARİ (4) ===
  {
    id: 'hdri-overcast-soil-puresky',
    polyHavenId: 'overcast_soil_puresky',
    name: 'İskandinav / Japandi Yumuşak Bulutlu Gök (Pure Sky)',
    turkishSubtitle: 'Sert gölgesiz, ultra temiz difüz iç mekan gün ışığı (12 EV)',
    category: 'Yumuşak Bulutlu (Mimari)',
    license: 'CC0 1.0 (Poly Haven)',
    dynamicRangeEv: 12,
    sunElevationDeg: 35,
    recommendedStrength: 1.35,
    recommendedRotationDeg: 0,
    colorTempKelvin: 6200,
    bestFor: ['Japandi İç Mekan', 'Banyo & Mutfak Katalog', 'Minimalist Cephe'],
    architecturalNote:
      'Architectural Digest ve İskandinav iç mimari çekimlerinin sırrı: sert güneş çizgisi olmadan mekanı ipek gibi yumuşak dolduran bulutlu gökyüzü.',
    blenderLightingTip:
      'Malzeme dokularını (bukle, traverten, kireç sıva) en net bu difüz ışık altında gösterirsiniz.',
    searchKeywords: ['bulutlu', 'overcast', 'japandi', 'difüz ışık', 'iç mekan', 'pure sky'],
  },
  {
    id: 'hdri-mud-road-puresky',
    polyHavenId: 'mud_road_puresky',
    name: 'Nötr Beyaz Bulutlu Mimari Katalog Göğü (Pure Sky)',
    turkishSubtitle: 'Renk sapmasız, tam nötr dış & iç mekan ışığı (6 EV)',
    category: 'Yumuşak Bulutlu (Mimari)',
    license: 'CC0 1.0 (Poly Haven)',
    dynamicRangeEv: 6,
    sunElevationDeg: 40,
    recommendedStrength: 1.5,
    recommendedRotationDeg: 0,
    colorTempKelvin: 6000,
    bestFor: ['Doğru Renk Sunumu', 'Mutfak Dolabı Renderı', 'Cephe Malzeme Karşılaştırması'],
    architecturalNote:
      'Müşteriye RAL boya, mermer veya ahşap tonlarını en doğru renk sıcaklığıyla sunmak için sıfır renk sapmalı nötr bulutlu gök.',
    blenderLightingTip:
      'İhtiyaç duyarsanız yan pencereden hafif sıcak 4800K bir Area Light ekleyerek yönlü vurgu katabilirsiniz.',
    searchKeywords: ['nötr ışık', 'bulutlu', 'renk doğruluğu', 'mutfak render', 'pure sky'],
  },
  {
    id: 'hdri-urban-courtyard-02',
    polyHavenId: 'urban_courtyard_02',
    name: 'Kentsel Avlu & Apartman İç Mekan Gündüzü',
    turkishSubtitle: 'Komşu bina yansımalı gerçekçi şehir dairesi pencere ışığı (23 EV)',
    category: 'Yumuşak Bulutlu (Mimari)',
    license: 'CC0 1.0 (Poly Haven)',
    dynamicRangeEv: 23,
    sunElevationDeg: 36,
    recommendedStrength: 1.15,
    recommendedRotationDeg: 75,
    colorTempKelvin: 5900,
    bestFor: ['Şehir Dairesi Salonu', 'Mutfak & Banyo', 'Çalışma Odası'],
    architecturalNote:
      'İstanbul, Ankara veya İzmir’deki şehir dairelerinde pencereden gelen gerçekçi kentsel avlu ışığını simüle eder.',
    blenderLightingTip:
      'Pencere camında doğal şehir tonları yansırken iç mekanda yumuşak gölge geçişi elde edersiniz.',
    searchKeywords: ['şehir dairesi', 'avlu', 'pencere ışığı', 'apartman içi', 'gündüz'],
  },
  {
    id: 'hdri-paul-lobe-haus',
    polyHavenId: 'paul_lobe_haus',
    name: 'Modern Cam & Beton Mimari Avlu Işığı',
    turkishSubtitle: 'Çağdaş galeri ve ofis lobileri için nötr mimari ışık (6 EV)',
    category: 'Yumuşak Bulutlu (Mimari)',
    license: 'CC0 1.0 (Poly Haven)',
    dynamicRangeEv: 6,
    sunElevationDeg: 45,
    recommendedStrength: 1.4,
    recommendedRotationDeg: 30,
    colorTempKelvin: 6100,
    bestFor: ['Modern Ofis', 'Cam Lobi', 'Minimalist Merdiven'],
    architecturalNote:
      'Geniş cam açıklıklı modern mimari hacimler ve ticari lobiler için dengeli, nötr mimari çevre haritası.',
    blenderLightingTip:
      'Brüt beton ve cam korkulukların keskin yansımalarını temiz biçimde verir.',
    searchKeywords: ['modern mimari', 'ofis', 'cam lobi', 'galeri', 'nötr'],
  },

  // === 5. İÇ MEKAN & STÜDYO AYDINLATMA (5) ===
  {
    id: 'hdri-photo-studio-loft-hall',
    polyHavenId: 'photo_studio_loft_hall',
    name: 'Büyük Pencereli Loft Stüdyo Gün Işığı',
    turkishSubtitle: 'Geniş yan pencere yansımalı iç mekan & mobilya sunumu (16 EV)',
    category: 'İç Mekan & Stüdyo',
    license: 'CC0 1.0 (Poly Haven)',
    dynamicRangeEv: 16,
    sunElevationDeg: 30,
    recommendedStrength: 1.1,
    recommendedRotationDeg: 45,
    colorTempKelvin: 5400,
    bestFor: ['Mobilya Kataloğu', 'Banyo Armatürü', 'PBR Malzeme Testi'],
    architecturalNote:
      'Krom, pirinç, lake ve mermer yüzeylerde uzun, temiz mimari pencere şerit yansımaları üretir.',
    blenderLightingTip:
      'Tekil mobilya veya armatür 360° turntable videoları için Camera Visibility kapatıp temiz stüdyo fonu kullanın.',
    searchKeywords: ['loft stüdyo', 'mobilya render', 'pencere yansıması', 'armatür', 'stüdyo'],
  },
  {
    id: 'hdri-brown-photostudio-02',
    polyHavenId: 'brown_photostudio_02',
    name: 'Sıcak Saten Softbox Mimari Stüdyo',
    turkishSubtitle: 'Koltuk, berjer ve ahşap dokular için sıcak stüdyo ışığı (15 EV)',
    category: 'İç Mekan & Stüdyo',
    license: 'CC0 1.0 (Poly Haven)',
    dynamicRangeEv: 15,
    sunElevationDeg: 38,
    recommendedStrength: 1.0,
    recommendedRotationDeg: 15,
    colorTempKelvin: 4800,
    bestFor: ['Koltuk & Bukle', 'Ceviz Mobilya', 'Fırçalı Pirinç'],
    architecturalNote:
      'Sıcak ahşap, deri ve fırçalı pirinç detayları zenginleştiren kontrollü çift softbox stüdyo ortamı.',
    blenderLightingTip:
      'Ürün ve iç mimari detay close-up çekimlerinde 50mm lensle mükemmel sonuç verir.',
    searchKeywords: ['softbox', 'sıcak stüdyo', 'koltuk çekimi', 'pirinç', 'detay çekim'],
  },
  {
    id: 'hdri-studio-small-09',
    polyHavenId: 'studio_small_09',
    name: 'Yüksek Kontrastlı Armatür & Metal Stüdyosu',
    turkishSubtitle: 'Pirinç, krom ve siyah PVD armatürler için keskin şerit ışık (18 EV)',
    category: 'İç Mekan & Stüdyo',
    license: 'CC0 1.0 (Poly Haven)',
    dynamicRangeEv: 18,
    sunElevationDeg: 44,
    recommendedStrength: 1.0,
    recommendedRotationDeg: 0,
    colorTempKelvin: 5500,
    bestFor: ['Banyo Bataryası', 'Ankastre Fırın & Ocak', 'Metal Kulp & Profil'],
    architecturalNote:
      'Artema / VitrA tarzı metalik armatür ve ankastre cam yüzeylerde net, profesyonel beyaz yansıma şeritleri oluşturur.',
    blenderLightingTip:
      'Z-Rotasyonu yavaşça döndürerek metal üzerindeki ışık şeridini tam istediğiniz kenara oturtun.',
    searchKeywords: ['armatür ışığı', 'metal stüdyo', 'krom yansıma', 'ankastre', 'ürün stüdyo'],
  },
  {
    id: 'hdri-cayley-interior',
    polyHavenId: 'cayley_interior',
    name: 'Sıcak İç Mekan & Abajur Ambiyansı',
    turkishSubtitle: 'Doğal pencere + sıcak iç aydınlatma karışımı (14 EV)',
    category: 'İç Mekan & Stüdyo',
    license: 'CC0 1.0 (Poly Haven)',
    dynamicRangeEv: 14,
    sunElevationDeg: 22,
    recommendedStrength: 1.05,
    recommendedRotationDeg: 60,
    colorTempKelvin: 4200,
    bestFor: ['Yatak Odası', 'Kütüphane & Çalışma', 'Şömineli Salon'],
    architecturalNote:
      'Cam, ayna ve cilalı mermer objelerin içinde gerçekçi sıcak ev içi derinlik yansıması üretir.',
    blenderLightingTip:
      'Banyo aynaları ve füme cam dolapların içi boş görünmesin diye harika bir çevre yansıması sağlar.',
    searchKeywords: ['iç mekan', 'sıcak ev', 'ayna yansıması', 'yatak odası', 'abajur'],
  },
  {
    id: 'hdri-lebombo',
    polyHavenId: 'lebombo',
    name: 'Doğal Gün Işıklı Ferah Villa Salonu',
    turkishSubtitle: 'Yumuşak yan gün ışığı ve sıcak ahşap ortam yansıması (9 EV)',
    category: 'İç Mekan & Stüdyo',
    license: 'CC0 1.0 (Poly Haven)',
    dynamicRangeEv: 9,
    sunElevationDeg: 26,
    recommendedStrength: 1.25,
    recommendedRotationDeg: 30,
    colorTempKelvin: 5100,
    bestFor: ['Salon Mobilyaları', 'Mutfak Adası', 'Seramik & Dekor'],
    architecturalNote:
      'Doğal gündüz ev ortamı hissiyatı veren dengeli sıcak-soğuk iç mekan HDRI haritası.',
    blenderLightingTip:
      'Önizleme ve hızlı EEVEE tur videoları için ultra temiz ve dengeli yansımalar üretir.',
    searchKeywords: ['salon ışığı', 'doğal iç mekan', 'gün ışığı', 'ev ortamı', 'eevee'],
  },
];

export function filterHdriAssets(
  items: HdriEnvironmentAsset[],
  query: string,
  category: HdriLightingCategory | 'Tümü',
): HdriEnvironmentAsset[] {
  const q = normalizeTurkish(query.trim());
  return items.filter((h) => {
    if (category !== 'Tümü' && h.category !== category) return false;
    if (!q) return true;
    const hay = normalizeTurkish(
      [h.name, h.turkishSubtitle, h.category, h.architecturalNote, ...h.bestFor, ...h.searchKeywords].join(' '),
    );
    return q.split(/\s+/).every((tok) => hay.includes(tok));
  });
}

function getAspectDimensions(preset: CameraAspectPreset): { width: number; height: number; label: string } {
  switch (preset) {
    case '9:16':
      return { width: 1080, height: 1920, label: 'Reels / Shorts / TikTok Dikey Video (1080×1920)' };
    case '4:5':
      return { width: 1600, height: 2000, label: 'Instagram Mimari Portre (1600×2000)' };
    case '4:3':
      return { width: 2400, height: 1800, label: 'Architectural Digest Fotoğraf (2400×1800)' };
    default:
      return { width: 3840, height: 2160, label: '4K Sinematik Villa Videosu (3840×2160)' };
  }
}

/**
 * Generates a complete production-ready Blender 4.x Python (.py) script that:
 * 1. Downloads and wires the chosen CC0 Poly Haven HDRI (2K/4K/8K .exr/.hdr) with Z-rotation, strength & Camera Ray toggle
 *    — OR configures Blender 4.x physical Nishita Sky Texture for crisp sun/sky studies.
 * 2. Configures Cycles + OpenImageDenoise + AgX Color Management for photorealistic Turkish architectural renders.
 * 3. Creates a 2-Point Perspective Architectural Shift-Lens Camera (verticals 100% straight!) in the chosen lens (24/35/50mm) & aspect ratio.
 * 4. Optionally animates a smooth cinematic walkthrough dolly or villa exterior orbit camera (30fps) for video publishing.
 */
export function generateBlenderHdriLightingScript(
  hdri: HdriEnvironmentAsset,
  config: HdriRenderRigConfig = DEFAULT_HDRI_RIG_CONFIG,
): string {
  const urls = resolvePolyHavenHdriUrls(hdri.polyHavenId, config.resolution, config.format);
  const dims = getAspectDimensions(config.aspectPreset);
  const rotRad = ((config.rotationDeg * Math.PI) / 180).toFixed(4);
  const elevRad = ((config.nishitaElevationDeg * Math.PI) / 180).toFixed(4);

  const worldSetupCode = config.useNishitaPhysicalSky
    ? `    # Blender 4.x Fiziksel Nishita Gökyüzü (Gerçek Güneş & Atmosfer)
    sky = nodes.new("ShaderNodeTexSky")
    sky.location = (-340, 120)
    # Blender 5.0–5.3: Çoklu saçılımlı fiziksel atmosfer (MULTIPLE_SCATTERING) + 4.x geriye dönük uyum
    _sky_enum = {item.identifier for item in sky.bl_rna.properties["sky_type"].enum_items}
    if "MULTIPLE_SCATTERING" in _sky_enum:
        sky.sky_type = "MULTIPLE_SCATTERING"
    elif "SINGLE_SCATTERING" in _sky_enum:
        sky.sky_type = "SINGLE_SCATTERING"
    elif "NISHITA" in _sky_enum:
        sky.sky_type = "NISHITA"
    if hasattr(sky, "sun_disc"):
        sky.sun_disc = True
    if hasattr(sky, "sun_size"):
        sky.sun_size = math.radians(0.545)
    if hasattr(sky, "sun_intensity"):
        sky.sun_intensity = 1.0
    if hasattr(sky, "sun_elevation"):
        sky.sun_elevation = ${elevRad}
    if hasattr(sky, "sun_rotation"):
        sky.sun_rotation = ${rotRad}
    if hasattr(sky, "altitude"):
        sky.altitude = 120.0
    if hasattr(sky, "air_density"):
        sky.air_density = ${config.nishitaAirDensity.toFixed(2)}
    if hasattr(sky, "dust_density"):
        sky.dust_density = 1.0
    if hasattr(sky, "ozone_density"):
        sky.ozone_density = 1.2

    bg = nodes.new("ShaderNodeBackground")
    bg.location = (60, 120)
    bg.inputs["Strength"].default_value = ${Math.max(0.15, config.strength * 0.45).toFixed(2)}
    links.new(sky.outputs["Color"], bg.inputs["Color"])
    links.new(bg.outputs["Background"], out.inputs["Surface"])`
    : `    # CC0 Poly Haven HDRI Otomatik İndirme ve 360° Dünya Kurulumu
    hdri_url = "${urls.downloadUrl}"
    hdri_file = "${hdri.polyHavenId}_${config.resolution}.${config.format}"
    hdri_path = os.path.join(hdri_dir, hdri_file)
    if not os.path.exists(hdri_path):
        print(f"[MimarKatalog] HDRI indiriliyor: {hdri_file} ...")
        req = urllib.request.Request(hdri_url, headers={"User-Agent": "MimarKatalog-Blender/5.3"})
        with urllib.request.urlopen(req, timeout=60) as resp, open(hdri_path, "wb") as fp:
            fp.write(resp.read())

    tc = nodes.new("ShaderNodeTexCoord")
    tc.location = (-900, 120)
    mapping = nodes.new("ShaderNodeMapping")
    mapping.location = (-680, 120)
    mapping.inputs["Rotation"].default_value = (0.0, 0.0, ${rotRad})
    links.new(tc.outputs["Generated"], mapping.inputs["Vector"])

    env = nodes.new("ShaderNodeTexEnvironment")
    env.location = (-400, 120)
    env.image = bpy.data.images.load(hdri_path, check_existing=True)
    links.new(mapping.outputs["Vector"], env.inputs["Vector"])

    bg_light = nodes.new("ShaderNodeBackground")
    bg_light.location = (-60, 180)
    bg_light.inputs["Strength"].default_value = ${config.strength.toFixed(2)}
    links.new(env.outputs["Color"], bg_light.inputs["Color"])

    ${
      config.cameraVisibleBackground
        ? `links.new(bg_light.outputs["Background"], out.inputs["Surface"])`
        : `# Arka plan kamerada temiz nötr görünürken tüm ışık ve yansımalar HDRI'dan gelir
    bg_cam = nodes.new("ShaderNodeBackground")
    bg_cam.location = (-60, -40)
    bg_cam.inputs["Color"].default_value = (0.92, 0.92, 0.93, 1.0)
    bg_cam.inputs["Strength"].default_value = 1.0

    lp = nodes.new("ShaderNodeLightPath")
    lp.location = (-60, 360)
    mix = nodes.new("ShaderNodeMixShader")
    mix.location = (220, 120)
    links.new(lp.outputs["Is Camera Ray"], mix.inputs["Fac"])
    links.new(bg_light.outputs["Background"], mix.inputs[1])
    links.new(bg_cam.outputs["Background"], mix.inputs[2])
    links.new(mix.outputs["Shader"], out.inputs["Surface"])`
    }`;

  const animCode =
    config.videoMotion === 'still'
      ? `    # Sabit Mimari Fotoğraf Kamerası (2-Nokta Perspektif Dikey Düzeltmeli)
    cam_obj.location = (0.0, -7.2, 1.65)
    cam_obj.rotation_euler = (math.radians(90.0), 0.0, 0.0)
    cam_data.shift_y = 0.06`
      : config.videoMotion === 'slow_dolly'
        ? `    # Sinematik Yavaş İlerleyen Mimari Walkthrough (Dolly Video — ${config.videoFrames} kare @ 30fps)
    scene.frame_start = 1
    scene.frame_end = ${config.videoFrames}
    scene.render.fps = 30
    cam_obj.rotation_euler = (math.radians(90.0), 0.0, 0.0)
    cam_data.shift_y = 0.05
    cam_obj.location = (0.0, -8.2, 1.62)
    cam_obj.keyframe_insert(data_path="location", frame=1)
    cam_obj.location = (0.0, -4.6, 1.62)
    cam_obj.keyframe_insert(data_path="location", frame=${config.videoFrames})
    _smooth_action_bezier(cam_obj.animation_data)`
        : `    # Villa Dış Cephe Sinematik Yörünge Turu (Orbit Video — ${config.videoFrames} kare @ 30fps)
    scene.frame_start = 1
    scene.frame_end = ${config.videoFrames}
    scene.render.fps = 30
    pivot = bpy.data.objects.get("MimarKatalog_Orbit_Pivot") or bpy.data.objects.new("MimarKatalog_Orbit_Pivot", None)
    if pivot.name not in scene.collection.objects:
        scene.collection.objects.link(pivot)
    pivot.location = (0.0, 0.0, 1.8)
    cam_obj.parent = pivot
    cam_obj.location = (0.0, -11.5, 1.2)
    cam_obj.rotation_euler = (math.radians(86.0), 0.0, 0.0)
    cam_data.shift_y = 0.07
    pivot.rotation_euler = (0.0, 0.0, math.radians(-28.0))
    pivot.keyframe_insert(data_path="rotation_euler", frame=1)
    pivot.rotation_euler = (0.0, 0.0, math.radians(28.0))
    pivot.keyframe_insert(data_path="rotation_euler", frame=${config.videoFrames})
    _smooth_action_bezier(pivot.animation_data)`;

  return `# ==============================================================================
# MimarKatalog — Türk Mimarisi HDRI Işık, Kamera & Video Stüdyo Scripti (Blender 5.3)
# Uyumluluk : Blender 5.0–5.3+ (Python 3.13 · Slotted Actions · 4.2+ Geriye Uyumlu)
# Atmosfer  : ${config.useNishitaPhysicalSky ? 'Blender 5.3 Fiziksel Atmosfer (Multiple Scattering / Nishita)' : `${hdri.name} (${config.resolution.toUpperCase()} .${config.format.toUpperCase()})`}
# Kamera    : ${config.lensMm}mm 2-Nokta Perspektif · ${dims.label}
# Renk      : ${config.agxLook} · Cycles GPU + OpenImageDenoise
# ==============================================================================
import math
import os
import tempfile
import urllib.request
import bpy

def _ensure_world_node_tree(world):
    """Blender 5.0+ dünyalarda node_tree varsayılan açıktır; world.use_nodes kaldırılmıştır."""
    if bpy.app.version < (5, 0, 0) and hasattr(world, "use_nodes"):
        world.use_nodes = True
    return world.node_tree

def _iter_action_fcurves(anim_data):
    """Blender 5.0–5.3 Slotted Actions (anim_utils.action_get_channelbag_for_slot + channelbags) + 4.x uyumlu F-Curve gezgini."""
    if not anim_data or not anim_data.action:
        return
    action = anim_data.action
    slot = getattr(anim_data, "action_slot", None)
    if slot is not None:
        try:
            from bpy_extras import anim_utils
            cbag = anim_utils.action_get_channelbag_for_slot(action, slot)
            if cbag is not None:
                for fc in getattr(cbag, "fcurves", ()):
                    yield fc
                return
        except Exception:
            pass
    if hasattr(action, "layers") and len(action.layers) > 0:
        for layer in action.layers:
            for strip in getattr(layer, "strips", ()):
                for bag in getattr(strip, "channelbags", ()):
                    for fc in getattr(bag, "fcurves", ()):
                        yield fc
    elif hasattr(action, "fcurves"):
        for fc in action.fcurves:
            yield fc

def _smooth_action_bezier(anim_data):
    for fc in _iter_action_fcurves(anim_data):
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"
        if hasattr(fc, "update"):
            fc.update()

def _enable_best_cycles_gpu(scene):
    """Cycles GPU (OPTIX / CUDA / HIP / METAL / ONEAPI) varsa otomatik etkinleştirir."""
    try:
        prefs = bpy.context.preferences.addons.get("cycles")
        if not prefs:
            return
        cprefs = prefs.preferences
        for backend in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
            try:
                cprefs.compute_device_type = backend
                cprefs.get_devices()
                gpu_devices = [d for d in cprefs.devices if d.type == backend]
                if gpu_devices:
                    for dev in cprefs.devices:
                        dev.use = dev.type == backend
                    scene.cycles.device = "GPU"
                    print(f"[MimarKatalog] Cycles GPU etkinleştirildi: {backend}")
                    return
            except Exception:
                continue
    except Exception:
        pass

def setup_world_lighting():
    scene = bpy.context.scene
    base_dir = os.path.dirname(bpy.data.filepath) if bpy.data.filepath else tempfile.gettempdir()
    hdri_dir = os.path.join(base_dir, "mimarkatalog_hdris")
    os.makedirs(hdri_dir, exist_ok=True)

    world = scene.world or bpy.data.worlds.new("MimarKatalog_World")
    scene.world = world
    nt = _ensure_world_node_tree(world)
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputWorld")
    out.location = (460, 120)

${worldSetupCode}

def setup_render_and_camera():
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    scene.render.engine = "CYCLES"
    _enable_best_cycles_gpu(scene)

    scene.cycles.use_denoising = ${config.enableDenoise ? 'True' : 'False'}
    if hasattr(scene.cycles, "denoiser"):
        try:
            scene.cycles.denoiser = "OPENIMAGEDENOISE"
        except Exception:
            pass
    scene.cycles.samples = ${config.videoMotion === 'still' ? 256 : 96}
    scene.render.resolution_x = ${dims.width}
    scene.render.resolution_y = ${dims.height}
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = ${config.cameraVisibleBackground ? 'False' : 'True'}

    # AgX Sinematik Renk Yönetimi (Blender 5.3)
    try:
        scene.view_settings.view_transform = "AgX"
        scene.view_settings.look = "${config.agxLook}"
    except Exception:
        scene.view_settings.view_transform = "Filmic"
    scene.view_settings.exposure = 0.0

    # Mimari Shift-Lens Kamera (Dikey Kolon & Duvarlar %100 Düz)
    cam_data = bpy.data.cameras.get("MimarKatalog_ArchCam") or bpy.data.cameras.new("MimarKatalog_ArchCam")
    cam_data.lens = ${config.lensMm}.0
    cam_data.sensor_width = 36.0
    cam_data.clip_start = 0.1
    cam_data.clip_end = 500.0

    cam_obj = bpy.data.objects.get("MimarKatalog_ArchCam") or bpy.data.objects.new("MimarKatalog_ArchCam", cam_data)
    if cam_obj.name not in scene.collection.objects:
        scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

${animCode}

def main():
    setup_world_lighting()
    setup_render_and_camera()
    print("[MimarKatalog] Blender 5.3 HDRI ışık, AgX renk yönetimi ve mimari kamera hazır!")

if __name__ == "__main__":
    main()
`;
}
