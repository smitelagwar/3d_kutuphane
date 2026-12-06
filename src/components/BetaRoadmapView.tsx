import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Plus, Trash2 } from 'lucide-react';

interface BetaRoadmapViewProps {
  onToast?: (msg: string) => void;
  onOpenSpatialQa?: () => void;
  onOpenFloorplanCompiler?: () => void;
}

type IdeaCategoryId =
  | 'all'
  | 'structural-engine'
  | 'ai-qa-mcp'
  | 'realism-atmosphere'
  | 'video-production'
  | 'catalog-expansion';

interface RoadmapIdea {
  id: string;
  category: Exclude<IdeaCategoryId, 'all'>;
  priority: 'En Yüksek Etki' | 'Yüksek Etki' | 'Prodüksiyon' | 'Katalog';
  title: string;
  summary: string;
  details: string[];
}

interface CustomUserIdea {
  id: string;
  title: string;
  note: string;
  createdAt: string;
}

const STORAGE_KEY = 'mimarkatalog_beta_custom_ideas_v1';

const IDEA_CATEGORIES: Array<{ id: IdeaCategoryId; label: string }> = [
  { id: 'all', label: 'Tümü' },
  { id: 'structural-engine', label: '1. Parametrik Yapı Motoru' },
  { id: 'ai-qa-mcp', label: '2. AI Denetim & MCP' },
  { id: 'realism-atmosphere', label: '3. Gerçekçilik & Işık' },
  { id: 'video-production', label: '4. Görsel & Video Yayın' },
  { id: 'catalog-expansion', label: '5. Stratejik 3D Eksikler' },
];

const ROADMAP_IDEAS: RoadmapIdea[] = [
  // 1. Parametrik Yapı Motoru
  {
    id: 'floorplan-compiler',
    category: 'structural-engine',
    priority: 'En Yüksek Etki',
    title: 'JSON Kat Planı → 3D Yapı Kabuğu Derleyicisi',
    summary:
      'Yapay zeka ham bpy koduyla duvar/pencere çizerken ölçü ve boşluk hatası yapar. Bunun yerine AI yalnızca temiz bir JSON kat planı verir; sistem Blender 5.3’te tüm mimari kabuğu hatasız kurar.',
    details: [
      'Gerçek duvar kalınlıkları (10 / 20 cm), temiz kapı ve pencere boşlukları, denizlik ve pervazlar.',
      'Otomatik süpürgelik, gizli perde havuzu, asma tavan bandı ve 3000K gizli LED kanalı.',
      '1:1 metrik UV uygulaması sayesinde 206 PBR duvar/zemin shaderı sıfır bozulmayla oturur.',
    ],
  },
  {
    id: 'multi-story-apartment',
    category: 'structural-engine',
    priority: 'En Yüksek Etki',
    title: 'Çok Katlı Türk Apartmanı Üreticisi (Tek Apartman Motoru)',
    summary:
      'Tek odadan çıkıp komple tek parsel Türk apartmanı üretmek için bodrum + normal, bodrum + dükkan + normal veya yalnızca normal katlı parametrik bina motoru.',
    details: [
      'Bodrum otopark/sığınak, yüksek tavanlı cadde dükkanları veya subasmanlı zemin lobi + tekrarlı normal katlar (2+1, 3+1, 4+1).',
      'Merdiven kovası, asansör çekirdeği, kapalı çıkma, açık & Fransız balkonlar ve cam-alüminyum korkuluklar.',
      'Parapetli çatı + kule, cephe kompozit/taş derz ritmi, bina giriş saçağı ve gizli klima dış ünite cepleri.',
    ],
  },
  {
    id: 'villa-land-pool-complex',
    category: 'structural-engine',
    priority: 'En Yüksek Etki',
    title: 'Villa + Arsa + Sonsuzluk Havuzu Kompleksi',
    summary:
      'Dış cephe villa görselleri ve drone videoları için binayı tek başına boşlukta bırakmayan tam parsel kurgusu.',
    details: [
      'Tek katlı, dubleks veya tripleks villa kütlesi + teras, veranda ve bioklimatik pergola.',
      'Sonsuzluk havuzu (su shaderı, basamaklar, taşma ızgarası, su altı spotları) ve bahçe duvarı.',
      'Garaj/otopark yolu, yürüyüş taşları ve cam yansımalarının boşluğa bakmaması için çevresel ufuk silüeti.',
    ],
  },
  {
    id: 'parametric-arch-elements',
    category: 'structural-engine',
    priority: 'Yüksek Etki',
    title: 'Ölçüye Göre Parametrik Merdiven, Mutfak & Doğrama',
    summary:
      'Hazır GLB mobilyalar her duvar ve kat yüksekliğine tam oturmaz; mimari sabit elemanları cm ölçüsüne göre üreten akıllı modüller.',
    details: [
      'Kat yüksekliğine göre rıht/basamak hesaplayan düz, L, U ve konsol cam korkuluklu merdivenler.',
      'Duvar boyuna göre alt-üst-boy dolap, tezgah ve evye/ocak boşluğu açan parametrik mutfak hattı.',
      'Giyinme odası/gardırop ve geniş açıklıklı alüminyum sürme cam cephe (Hebeschiebe) üreticisi.',
    ],
  },
  {
    id: 'vision-sketch-to-3d',
    category: 'structural-engine',
    priority: 'Yüksek Etki',
    title: '2D Kat Planı / Kroki / Referans Fotoğraf → 3D Plan (Vision AI)',
    summary:
      'El çizimi kroki, 2D mimari kat planı veya Pinterest referans fotoğrafını yükleyip doğrudan Blender 5.3 sahnesine çevirme.',
    details: [
      'Görselden oda sınırlarını, kapı/pencere açıklıklarını ve malzeme renk paletini otomatik okuma.',
      'Yapısal JSON plan + seçili MimarKatalog mobilya/PBR eşleştirmesi üretme.',
      'Tek tıkla Blender 5.3 N-Panel eklentisine gönderip düzenlenebilir 3D sahneye dönüştürme.',
    ],
  },

  // 2. AI Kalite Kontrol & MCP
  {
    id: 'spatial-qa-validator',
    category: 'ai-qa-mcp',
    priority: 'En Yüksek Etki',
    title: 'Otomatik Çarpışma, Havada Kalma & Kapı Açılım Denetçisi (Spatial QA)',
    summary:
      'Yapay zekanın sahneyi "kör" kurmasından kaynaklanan iç içe geçme ve hatalı yerleşimleri Blender 5.3 içinde otomatik yakalayan denetim sistemi.',
    details: [
      'Duvara giren mobilyaları, Z=0 zeminden havada kalan objeleri ve birbirine değen eşyaları tespit eder.',
      'Kapı kanadı açılım dairesini engelleyen nesneleri ve 70 cm altına düşen dar yürüyüş yollarını raporlar.',
      'Kameranın duvar/dolap içinde kalıp kalmadığını kontrol edip JSON hata raporuyla AI’ın tek turda düzeltmesini sağlar.',
    ],
  },
  {
    id: 'ai-visual-feedback-loop',
    category: 'ai-qa-mcp',
    priority: 'En Yüksek Etki',
    title: 'AI Görsel Geri Bildirim Döngüsü (Self-Critique Render)',
    summary:
      'Yapay zekanın kendi kurduğu evi/villayı gözüyle görüp oran, ışık ve kompozisyon revizesi yapabilmesini sağlayan hızlı önizleme köprüsü.',
    details: [
      'Tek komutla üstten ortografik kat planı kesiti + 4 köşeden düşük sample hızlı önizleme karesi üretir.',
      'AI bu görselleri inceleyip boş kalan duvarları, karanlık köşeleri veya orantısız mobilyaları revize eder.',
    ],
  },
  {
    id: 'relational-placement-dsl',
    category: 'ai-qa-mcp',
    priority: 'Yüksek Etki',
    title: 'İlişkisel Yerleşim Kuralları (Koordinat Tahmini Yerine Mimari Komut)',
    summary:
      'AI’a ham X/Y/Z koordinatı tahmin ettirmek yerine mimari ilişkilere dayalı hatasız yerleşim fonksiyonları.',
    details: [
      '“Koltuğu kuzey duvarına 15 cm boşlukla ortala”, “TV ünitesini koltuğun tam karşısına koy”.',
      '“Yemek masasının etrafına 6 sandalyeyi simetrik diz”, “Avizeyi orta sehpanın üstüne 215 cm kota as”.',
      'Otomatik duvar yüzeyi hizası ve oda sınırı içinde kalma garantisi.',
    ],
  },
  {
    id: 'native-mcp-server',
    category: 'ai-qa-mcp',
    priority: 'Yüksek Etki',
    title: 'Gerçek MCP Sunucusu (mimarkatalog-mcp)',
    summary:
      'Claude Desktop, Cursor, Antigravity ve Blender MCP ile kopyala-yapıştır olmadan doğrudan konuşan standart araç seti.',
    details: [
      'Doğrudan çağrılabilir araçlar: search_catalog, build_floorplan, place_relative, apply_palette, audit_scene, render_pack.',
      'Tek komutla uçtan uca brif → plan → mobilya → ışık → denetim → render zinciri.',
    ],
  },

  // 3. Fotogerçekçilik & Atmosfer
  {
    id: 'auto-arch-lighting',
    category: 'realism-atmosphere',
    priority: 'En Yüksek Etki',
    title: 'Otomatik Mimari Işık Mühendisi (Portal + IES + Mavi Saat)',
    summary:
      'İç mekanların karanlık/gürültülü veya dış cephelerin düz/yapay çıkmasını engelleyen fiziksel mimari ışık otomasyonu.',
    details: [
      'Tüm pencere boşluklarına otomatik Cycles Portal Light yerleştirme.',
      'Tavan spotlarına gerçek IES ışık profilleri; asma tavan, tezgah altı ve ayna arkasına 3000K gizli LED.',
      'Dış cephe Mavi Saat (Blue Hour) modu: akşam gökyüzünde villa/apartman pencerelerinden dışarı sıcak iç mekan ışığı sızdırma.',
    ],
  },
  {
    id: 'lived-in-staging',
    category: 'realism-atmosphere',
    priority: 'Yüksek Etki',
    title: 'Yaşanmışlık / Styling (Set Dressing) Katmanı',
    summary:
      'AI’ın kurduğu steril ve boş görünen odaları tek tıkla dergi fotoğrafı doğallığına taşıyan dekor katmanı.',
    details: [
      'Koltuk üstüne kırlent/şal, orta sehpaya kitap+seramik vazo+tepsi kümeleri.',
      'Mutfak tezgahına kahve makinesi/kesme tahtası/meyve kasesi; banyoya katlı havlu ve sabunluk.',
      'Pencerelere doğal kumaş kırışıklıklı tül + fon perde yerleşimi.',
    ],
  },
  {
    id: 'turkish-regional-presets',
    category: 'realism-atmosphere',
    priority: 'Yüksek Etki',
    title: 'Türkiye Bölgelerine Özel Hazır Mimari Reçeteler',
    summary:
      'Tek seçimle tüm bina kabuğu, PBR malzemeler, aydınlatma ve peyzajı uyumlu bir bölgesel dile kilitleyen tasarım reçeteleri.',
    details: [
      'Bodrum / Alaçatı Taş Villa: beyaz kireç sıva, doğal taş, traverten, iroko ahşap, zeytin & begonvil.',
      'İstanbul Lüks Rezidans: büyük ebat porselen, ceviz duvar çıtası, füme ayna, siyah alüminyum, gizli LED.',
      'Sapanca / Karadeniz Orman Villası: koyu ahşap cephe, antrasit kenet çatı, şömine, geniş cam cephe.',
      'Gerçekçi Türk 3+1 Müteahhit Dairesi: kombi, petek, priz, diafon, çelik kapı, ankastre ve çamaşır dolabı otomatik yerleşimi.',
    ],
  },
  {
    id: 'geonodes-landscape',
    category: 'realism-atmosphere',
    priority: 'Yüksek Etki',
    title: 'Blender 5.3 Geometry Nodes Peyzaj & Çevre Üreticisi',
    summary:
      'Dış mekan ve villa bahçelerinde plastik CG hissini tamamen kıran prosedürel peyzaj ve çevre dokusu.',
    details: [
      'Kamera mesafesine göre yoğunluk ayarlayan (performans dostu) çim, çakıl ve çalı dağılımı.',
      'Havuz kenarı ıslak taş roughness geçişi, asfalt yol, kaldırım ve bordür modülleri.',
      'Dış cephe birleşim noktalarında hafif Ambient Occlusion hava aşınması (weathering).',
    ],
  },

  // 4. Görsel & Video Yayın Prodüksiyonu
  {
    id: 'multicam-render-queue',
    category: 'video-production',
    priority: 'Prodüksiyon',
    title: 'Tek Tıkla Çoklu 2-Nokta Kamera & Toplu Render Kuyruğu',
    summary:
      'Biten bir villa veya dairede 8–12 profesyonel yayın açısını otomatik yerleştirip sırayla render alan kuyruk.',
    details: [
      'Dış cephe kahraman açı (gündüz + mavi saat), drone kuş bakışı, salon geniş + detay makro, mutfak, yatak ve banyo.',
      'Tüm kameralarda otomatik 2-nokta mimari perspektif (dikey çizgiler tamamen düz, Shift-Lens ayarlı).',
      'Otomatik klasörleme ve dosya isimlendirmeyle tek seferde müşteri/sosyal medya paketi.',
    ],
  },
  {
    id: 'cinematic-video-director',
    category: 'video-production',
    priority: 'Prodüksiyon',
    title: 'Sinematik Mimari Video Yönetmeni (4K YouTube & 9:16 Reels)',
    summary:
      'Yayınlamaya hazır akıcı mimari tur, güneş geçişi ve sosyal medya video kurgularını otomatik üreten kamera yönetmeni.',
    details: [
      'Giriş kapısından salona, oradan terasa ve havuza süzülen spline kamera yolları (Blender 5.3 Slotted Actions ile yumuşak hızlanma).',
      'Güneş & Gün Batımı Timelapse: 8 saniyede öğle güneşinden mavi saate geçip iç/dış ışıkların otomatik yandığı Reels şablonu.',
      'Clay → Full PBR veya Boş Kabuk → Döşenmiş Oda geçiş videosu otomasyonu.',
    ],
  },
  {
    id: 'compositor-53-grade',
    category: 'video-production',
    priority: 'Prodüksiyon',
    title: 'Blender 5.3 Compositor Post-Prodüksiyon Şablonu',
    summary:
      'Photoshop veya dış renk düzenleme gerekmeden doğrudan yayına hazır mimari görsel çıkaran Blender 5.x uyumlu düğüm grubu.',
    details: [
      'Blender 5.x yeni Compositor Node Group mimarisine tam uyumlu hafif Glare (bloom), ince lens vinyeti ve renk dengesi.',
      'Sosyal medya (4:5, 9:16) ve 4K (16:9) için keskinlik ve AgX kontrast uyumu.',
    ],
  },
  {
    id: 'auto-bom-presentation',
    category: 'video-production',
    priority: 'Prodüksiyon',
    title: 'Otomatik Metraj & Marka/Malzeme Listesi (Müşteri Sunumu)',
    summary:
      'AI’ın oluşturduğu daire veya villadaki tüm ölçü, mobilya ve malzeme bilgilerini düzenli sunum tablosuna dönüştürme.',
    details: [
      'Oda bazlı net m² hesabı, duvar/zemin yüzey alanları ve kullanılan PBR kaplama listesi.',
      'Katalogdan yerleştirilen tüm mobilya, ankastre ve vitrifiyelerin adetli marka/ölçü dökümü.',
    ],
  },

  // 5. Katalog & Eksik Stratejik Parçalar
  {
    id: 'exterior-site-assets',
    category: 'catalog-expansion',
    priority: 'Katalog',
    title: 'Dış Cephe, Havuz, Site Elemanları & Modern Araçlar',
    summary:
      'Komple apartman ve villa dış cephelerinde gerçekçilik ve ölçek algısını anında ikiye katlayan stratejik dış mekan modelleri.',
    details: [
      'Park etmiş 3–4 modern otomobil (villa garajı ve apartman önü ölçeği için kritik).',
      'Cam/alüminyum balkon korkuluk modülleri, otomatik garaj kapısı, bahçe aydınlatma babaları.',
      'Dış mekan barbekü/mutfak, havuz şezlongu, şemsiye ve dış mekan duşu.',
    ],
  },
  {
    id: 'mediterranean-turkish-flora',
    category: 'catalog-expansion',
    priority: 'Katalog',
    title: 'Akdeniz & Türkiye Peyzaj Bitki Paketi',
    summary:
      'Bodrum, Çeşme, Antalya ve İstanbul projelerinde yerel coğrafyayı gerçekçi yansıtan yüksek detaylı bitki havuzu.',
    details: [
      'Zeytin ağacı, servi, palmiye, zakkum, begonvil ve saksılı büyük teras bitkileri.',
      'Blender 5.3 Cycles için yarı saydam (Translucent) yaprak shader kurulumu.',
    ],
  },
  {
    id: 'soft-textiles-art',
    category: 'catalog-expansion',
    priority: 'Katalog',
    title: 'İç Mekan Tekstil, Perde & Duvar Sanatı Setleri',
    summary:
      'İç mekan renderlarını “3D model” görünümünden çıkarıp gerçek yaşanmış fotoğraf hissine taşıyan yumuşak yüzeyler.',
    details: [
      'Doğal kumaş kıvrımlı tül + fon perde setleri (farklı pencere enlerine ölçeklenebilir).',
      'Kırlent, yatak örtüsü/şal kombinleri, büyük çerçeveli modern tablolar ve dekoratif kitap/obje kümeleri.',
    ],
  },
];

export const BetaRoadmapView: React.FC<BetaRoadmapViewProps> = ({
  onToast,
  onOpenSpatialQa,
  onOpenFloorplanCompiler,
}) => {
  const [activeCategory, setActiveCategory] = useState<IdeaCategoryId>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [customIdeas, setCustomIdeas] = useState<CustomUserIdea[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [newTitle, setNewTitle] = useState('');
  const [newNote, setNewNote] = useState('');

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(customIdeas));
    } catch {
      // Storage unavailable
    }
  }, [customIdeas]);

  const visibleIdeas = useMemo(
    () =>
      activeCategory === 'all'
        ? ROADMAP_IDEAS
        : ROADMAP_IDEAS.filter((item) => item.category === activeCategory),
    [activeCategory],
  );

  const countByCategory = useMemo(() => {
    const map = new Map<IdeaCategoryId, number>();
    map.set('all', ROADMAP_IDEAS.length);
    for (const idea of ROADMAP_IDEAS) {
      map.set(idea.category, (map.get(idea.category) ?? 0) + 1);
    }
    return map;
  }, []);

  const handleCopyText = async (id: string, text: string, toastText: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      onToast?.(toastText);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      onToast?.('Pano erişimi engellendi.');
    }
  };

  const handleCopyAllMarkdown = () => {
    const lines: string[] = [
      '# MimarKatalog (Beta) — AI Mimari Üretim & Blender 5.3 Yol Haritası',
      '',
    ];
    for (const cat of IDEA_CATEGORIES.filter((c) => c.id !== 'all')) {
      const group = ROADMAP_IDEAS.filter((i) => i.category === cat.id);
      lines.push(`## ${cat.label}`);
      for (const idea of group) {
        lines.push(`- **${idea.title}** (${idea.priority}): ${idea.summary}`);
        for (const d of idea.details) {
          lines.push(`  - ${d}`);
        }
      }
      lines.push('');
    }
    if (customIdeas.length > 0) {
      lines.push('## Kişisel Beta Notlarım');
      for (const c of customIdeas) {
        lines.push(`- **${c.title}**${c.note ? `: ${c.note}` : ''}`);
      }
    }
    handleCopyText(
      'copy-all',
      lines.join('\n'),
      'Tüm beta önerileri ve notlarınız Markdown olarak kopyalandı.',
    );
  };

  const handleAddCustomIdea = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    const item: CustomUserIdea = {
      id: `user-${Date.now().toString(36)}`,
      title,
      note: newNote.trim(),
      createdAt: new Date().toLocaleDateString('tr-TR'),
    };
    setCustomIdeas((prev) => [item, ...prev]);
    setNewTitle('');
    setNewNote('');
    onToast?.('Kişisel beta fikriniz kaydedildi.');
  };

  const handleDeleteCustomIdea = (id: string) => {
    setCustomIdeas((prev) => prev.filter((item) => item.id !== id));
    onToast?.('Not kaldırıldı.');
  };

  return (
    <section
      aria-labelledby="beta-roadmap-heading"
      className="py-8 max-w-[1200px] mx-auto space-y-8"
    >
      {/* Editorial Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E5E7EB] pb-5">
        <div className="max-w-3xl space-y-1.5">
          <p className="text-[11px] font-mono uppercase tracking-wider text-[#2563EB] font-semibold">
            Beta Sürüm · AI Mimari Üretim & Blender 5.3 Fikir Havuzu
          </p>
          <h1
            id="beta-roadmap-heading"
            className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[#09090B] leading-tight"
          >
            Tamamen Yapay Zeka ile Ev, Daire, Apartman & Villa Üretimi İçin Öneriler
          </h1>
          <p className="text-[13.5px] text-[#52525B] leading-relaxed">
            Bu 3D katalog ve Blender 5.3 altyapısı şu an beta aşamasında geliştiriliyor. Yapay zekanın
            sıfırdan bina, daire ve villa üretip yayın kalitesinde fotoğraf/video çıkarabilmesi için
            planlanan tüm mimari motor, denetim, ışıklandırma ve katalog fikirleri burada kayıtlıdır.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <span className="text-xs font-mono tabular-nums text-[#52525B] whitespace-nowrap">
            5 Başlık · {ROADMAP_IDEAS.length} Öneri
            {customIdeas.length > 0 ? ` · ${customIdeas.length} Not` : ''}
          </span>
          <button
            type="button"
            onClick={handleCopyAllMarkdown}
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-[#09090B] bg-white hover:bg-[#F4F4F5] border border-[#E5E7EB] rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            {copiedId === 'copy-all' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                <span>Kopyalandı</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tümünü Kopyala</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div
        role="tablist"
        aria-label="Beta fikir kategorileri"
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
      >
        {IDEA_CATEGORIES.map((cat) => {
          const isActive = activeCategory === cat.id;
          const count = countByCategory.get(cat.id) ?? 0;
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveCategory(cat.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap tabular-nums border ${
                isActive
                  ? 'bg-[#09090B] text-white border-[#09090B]'
                  : 'bg-white text-[#52525B] border-[#E5E7EB] hover:text-[#09090B] hover:bg-[#F4F4F5]'
              }`}
            >
              {cat.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Structured Recommendations Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {visibleIdeas.map((idea, index) => {
          const catLabel =
            IDEA_CATEGORIES.find((c) => c.id === idea.category)?.label ?? idea.category;
          const promptPayload = `${idea.title} — ${idea.summary}\n${idea.details
            .map((d) => `- ${d}`)
            .join('\n')}`;
          return (
            <article
              key={idea.id}
              className="bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-[#D4D4D8] transition-colors"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#71717A]">
                  <span className="truncate">{catLabel}</span>
                  <span
                    className={`shrink-0 font-semibold ${
                      idea.priority === 'En Yüksek Etki'
                        ? 'text-[#1D4ED8]'
                        : idea.priority === 'Yüksek Etki'
                          ? 'text-[#09090B]'
                          : 'text-[#52525B]'
                    }`}
                  >
                    {idea.priority}
                  </span>
                </div>

                <h2 className="text-[15px] font-semibold text-[#09090B] leading-snug">
                  <span className="font-mono text-xs text-[#71717A] mr-1.5 tabular-nums">
                    {String(index + 1).padStart(2, '0')}.
                  </span>
                  {idea.title}
                </h2>

                <p className="text-[13px] text-[#3F3F46] leading-relaxed">{idea.summary}</p>

                <ul className="space-y-1.5 pt-1 pl-4 list-disc text-[12.5px] text-[#52525B] leading-relaxed">
                  {idea.details.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </div>

              <div className="pt-3 border-t border-[#F4F4F5] flex items-center justify-between gap-2">
                {idea.id === 'spatial-qa-validator' ||
                idea.id === 'floorplan-compiler' ||
                idea.id === 'multi-story-apartment' ? (
                  <span className="text-[11px] font-semibold text-emerald-700">
                    Durum: Yayında · Blender 5.3 &amp; AI/MCP Hazır
                  </span>
                ) : (
                  <span className="text-[11px] text-[#71717A]">Durum: Beta Fikir Havuzunda</span>
                )}
                <div className="flex items-center gap-3">
                  {idea.id === 'floorplan-compiler' && onOpenFloorplanCompiler && (
                    <button
                      type="button"
                      onClick={onOpenFloorplanCompiler}
                      className="text-xs font-semibold text-[#1E40AF] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Derleyiciyi Aç →
                    </button>
                  )}
                  {idea.id === 'multi-story-apartment' && onOpenFloorplanCompiler && (
                    <button
                      type="button"
                      onClick={onOpenFloorplanCompiler}
                      className="text-xs font-semibold text-[#1E40AF] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Apartman Motorunu Aç →
                    </button>
                  )}
                  {idea.id === 'spatial-qa-validator' && onOpenSpatialQa && (
                    <button
                      type="button"
                      onClick={onOpenSpatialQa}
                      className="text-xs font-semibold text-[#1E40AF] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Denetçiyi Aç →
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(
                        idea.id,
                        promptPayload,
                        `"${idea.title}" önerisi kopyalandı.`,
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    {copiedId === idea.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                        <span className="text-emerald-700">Kopyalandı</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Öneriyi Kopyala</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Personal Beta Notes Section (saved in browser localStorage) */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-[#09090B]">
            Kendi Beta Fikir & Notlarını Ekle
          </h2>
          <p className="text-xs text-[#52525B] mt-1">
            Aklınıza gelen yeni villa, apartman, dış cephe veya Blender 5.3 otomasyon fikirlerini
            buraya not alabilirsiniz (tarayıcınızda kalıcı olarak saklanır).
          </p>
        </div>

        <form onSubmit={handleAddCustomIdea} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4">
            <label htmlFor="beta-note-title" className="sr-only">
              Fikir başlığı
            </label>
            <input
              id="beta-note-title"
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Örn: Dış cephe gece bahçe aydınlatma paketi..."
              className="w-full h-9 px-3 text-xs bg-[#FAFAFA] border border-[#D4D4D8] rounded-md text-[#09090B] placeholder:text-[#71717A] focus:outline-none focus:border-[#2563EB] focus:bg-white"
            />
          </div>
          <div className="md:col-span-6">
            <label htmlFor="beta-note-body" className="sr-only">
              Kısa açıklama
            </label>
            <input
              id="beta-note-body"
              type="text"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder="Kısa detay veya Blender / AI beklentisi (isteğe bağlı)..."
              className="w-full h-9 px-3 text-xs bg-[#FAFAFA] border border-[#D4D4D8] rounded-md text-[#09090B] placeholder:text-[#71717A] focus:outline-none focus:border-[#2563EB] focus:bg-white"
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={!newTitle.trim()}
              className="w-full h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-medium text-white bg-[#09090B] hover:bg-[#1D4ED8] disabled:opacity-40 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Fikir Ekle</span>
            </button>
          </div>
        </form>

        {customIdeas.length > 0 && (
          <div className="divide-y divide-[#F4F4F5] border-t border-[#E5E7EB] pt-2">
            {customIdeas.map((item) => (
              <div
                key={item.id}
                className="py-3 flex items-start justify-between gap-4 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="font-semibold text-[#09090B]">{item.title}</div>
                  {item.note && (
                    <p className="text-[#52525B] leading-relaxed">{item.note}</p>
                  )}
                  <span className="text-[11px] font-mono text-[#71717A]">{item.createdAt}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteCustomIdea(item.id)}
                  aria-label={`${item.title} notunu sil`}
                  className="p-1.5 text-[#71717A] hover:text-red-600 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
