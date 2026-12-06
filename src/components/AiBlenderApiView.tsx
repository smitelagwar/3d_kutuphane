import React, { useEffect, useMemo, useState } from 'react';
import { Blocks, Check, Copy, Download, Loader2, Sparkles, Terminal } from 'lucide-react';
import type { ArchitecturalAsset, SceneSelectionItem } from '../lib/catalogTypes';
import { generateBlender53AddonScript } from '../lib/blender53AddonGenerator';
import { FloorplanShellCompilerPanel } from './FloorplanShellCompilerPanel';
import { ApartmentBuilderPanel } from './ApartmentBuilderPanel';
import { SpatialQaPanel } from './SpatialQaPanel';

interface AiBlenderApiViewProps {
  assets: ArchitecturalAsset[];
  selection: SceneSelectionItem[];
  onAiSelectionApplied: (items: SceneSelectionItem[]) => void;
  onOpenSceneDrawer: () => void;
}

const EXAMPLE_BRIEFS = [
  'Bodrum modern taş villa 35 m² salon için bukle koltuk, traverten sehpa, salon halısı ve pirinç LED avize seç.',
  'Lüks apartman ebeveyn banyosu için kanalsız asma klozet ve mat siyah havlupan seç.',
  'Çeşme dubleks villa geniş oturma odası ve havuz başı teras için L köşe koltuk ve bioklimatik pergola seç.',
];

export const AiBlenderApiView: React.FC<AiBlenderApiViewProps> = ({
  assets,
  selection,
  onAiSelectionApplied,
  onOpenSceneDrawer,
}) => {
  const [brief, setBrief] = useState('');
  const [validationError, setValidationError] = useState('');
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState('');
  const [aiRationale, setAiRationale] = useState('');
  const [manifestJson, setManifestJson] = useState<string>('');
  const [copiedTarget, setCopiedTarget] = useState<string | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

  useEffect(() => {
    fetch('/api/v1/manifest.json')
      .then((r) => r.json())
      .then((data) => setManifestJson(JSON.stringify(data, null, 2)))
      .catch(() => setManifestJson(''));
  }, [assets.length, selection.length]);

  const addonPython = useMemo(() => generateBlender53AddonScript(origin), [origin]);

  const blenderBridgePython = `import urllib.request

# MimarKatalog — Blender 5.3 / MCP Sahne Çekici (Python 3.13)
# Seçili Türkiye 3D varlıklarını 1:1 metrik ölçekle sahneye kurar.
SCRIPT_URL = "${origin}/api/v1/selection/blender-script"
req = urllib.request.Request(SCRIPT_URL, headers={"User-Agent": "MimarKatalog-Blender/5.3"})
code = urllib.request.urlopen(req, timeout=25).read().decode("utf-8")
exec(code, {"__name__": "__main__"})
`;

  const handleDownloadAddon = () => {
    const blob = new Blob([addonPython], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mimarkatalog_blender53_addon.py';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(id);
      setTimeout(() => setCopiedTarget(null), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleAiSelect = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = brief.trim();
    if (clean.length < 4) {
      setValidationError('Lütfen en az 4 karakterli bir mimari mekan veya proje açıklaması girin.');
      return;
    }

    setValidationError('');
    setApiError('');
    setAiRationale('');
    setLoading(true);
    try {
      const res = await fetch('/api/v1/ai-select', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brief: clean, applyToSelection: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        setApiError(data.error || 'Yapay zeka sahne seçimi tamamlanamadı.');
        return;
      }
      setAiRationale(data.rationale || 'Seçimler Blender sahne listesine eklendi.');
      if (Array.isArray(data.sceneSelection)) {
        onAiSelectionApplied(data.sceneSelection);
      }
    } catch {
      setApiError('Sunucuya ulaşılamadı. Lütfen tekrar deneyin.');
    } finally {
      setLoading(false);
    }
  };

  const endpoints = [
    {
      method: 'GET',
      path: `${origin}/api/v1/blender-addon`,
      desc: 'Blender 5.3 (Python 3.13) N-Panel eklentisi (.py) — canlı arama, 1:1 GLB içe aktarma, Cycles/AgX ve dahili Spatial QA.',
    },
    {
      method: 'POST',
      path: `${origin}/api/v1/floorplan/compile`,
      desc: 'v2.0: Tek/çok katlı (`stories[]`) veya sadece oda listeli JSON kat planını sıfır-Boolean Blender 5.3 yapı kabuğuna (niş, kolon, merdiven, balkon, çatı, 3000K spot+LED, 1:1 UV & 2-nokta kameralar) derler (?format=python&autoHeal=1).',
    },
    {
      method: 'POST',
      path: `${origin}/api/v1/floorplan/heal`,
      desc: 'Kusurlu AI JSON kat planındaki köşe sapmalarını, hatalı açıklıkları ve tahmin edilen PBR isimlerini otomatik onarır.',
    },
    {
      method: 'GET',
      path: `${origin}/api/v1/floorplan/presets`,
      desc: 'Hazır 4 Türk mimarisi JSON kat planı şablonunu (Salon, 2+1 Daire, Bodrum Villa, Çeşme 2 Katlı Dubleks) ve v2.0 AI şema talimatını döndürür.',
    },
    {
      method: 'POST',
      path: `${origin}/api/v1/apartment/compile`,
      desc: 'Tek apartman stiline göre Bodrum+Dükkan+Normal, Bodrum+Normal veya Normal Katlar kurgusunda komple Türk apartmanı Blender 5.3 betiği üretir (?format=python).',
    },
    {
      method: 'GET',
      path: `${origin}/api/v1/apartment/presets`,
      desc: 'Hazır 5 tekil Türk apartmanı şablonunu (2+1, 3+1, 4+1) ve parametrik AI JSON şema talimatını döndürür.',
    },
    {
      method: 'GET',
      path: `${origin}/api/v1/spatial-qa/blender-script`,
      desc: 'Blender 5.3 Otomatik Mekânsal Denetçi (.py) — duvar girişi, havada kalma, kapı açılımı, <70 cm geçiş ve kamera kontrolü.',
    },
    {
      method: 'POST',
      path: `${origin}/api/v1/spatial-qa/repair-plan`,
      desc: 'Blender Spatial QA JSON raporunu alır; tek-tur AI düzeltme promptu ve hazır bpy yama betiği döndürür.',
    },
    {
      method: 'GET',
      path: `${origin}/api/v1/catalog`,
      desc: 'Tüm Türkiye 3D varlıklarını JSON olarak listeler (?q=, ?category=, ?placement= destekler).',
    },
    {
      method: 'GET',
      path: `${origin}/llms.txt`,
      desc: 'Yapay zeka ajanları (Claude, Gemini, Cursor, Blender MCP) için düz metin keşif indeksi.',
    },
    {
      method: 'POST',
      path: `${origin}/api/v1/selection`,
      desc: 'Harici yapay zekanın sahneye varlık eklemesi/çıkarması için canlı seçim uç noktası.',
    },
    {
      method: 'GET',
      path: `${origin}/api/v1/selection/blender-script`,
      desc: 'Seçili tüm mobilya ve vitrifiyeleri Blender 5.3 içine 1:1 metrik kuran Python (bpy) betiği.',
    },
  ];

  return (
    <section aria-labelledby="api-heading" className="py-10 space-y-10">
      <div className="max-w-3xl">
        <h1
          id="api-heading"
          className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#111318]"
        >
          Blender 5.3 Eklentisi, Yapay Zeka & MCP Entegrasyonu
        </h1>
        <p className="text-sm text-[#525866] mt-2 leading-relaxed">
          Tüm Python betikleri ve yerel N-Panel eklentisi Blender 5.3 (Python 3.13, Slotted Actions, MULTIPLE_SCATTERING fiziksel gökyüzü, 1:1 metrik otomatik ölçekleme) ve 4.2+ sürümleriyle tam uyumlu olarak üretilir.
        </p>
      </div>

      {/* Section 0: Native Blender 5.3 N-Panel Add-on */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2">
              <Blocks className="w-4 h-4 text-[#1E40AF]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[#111318]">
                MimarKatalog — Blender 5.3 N-Panel Eklentisi (.py)
              </h2>
            </div>
            <p className="text-xs text-[#525866] leading-relaxed">
              Blender 5.3 içinde doğrudan <code className="font-mono text-[#111318]">View3D &gt; N-Panel &gt; MimarKatalog</code> sekmesini açar. Sıfır harici kütüphane (pure Python 3.13 stdlib) ile tarayıcıdan dosya indirmeden canlı model arayın, 1:1 metrik GLB çekin, Web Sahne listenizi senkronize edin ve tek tıkla Cycles GPU + AgX + 24mm 2-nokta kamera kurun.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadAddon}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#1E40AF] hover:bg-[#1E3A8A] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Blender 5.3 Eklentisini İndir (.py)</span>
            </button>
            <button
              type="button"
              onClick={() => handleCopy('addon', addonPython)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-[#111318] bg-[#F1F3F6] hover:bg-[#E4E7EC] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              {copiedTarget === 'addon' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                  <span>Kopyalandı</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Kodu Kopyala</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-[#F0F2F5] text-xs">
          <div className="space-y-1">
            <p className="font-semibold text-[#111318]">1. Tek Dosya Kurulum</p>
            <p className="text-[#525866] leading-relaxed">
              Blender 5.3 &gt; <strong className="text-[#111318]">Edit &gt; Preferences &gt; Add-ons &gt; Install from Disk</strong> ile <code className="font-mono text-[#111318]">mimarkatalog_blender53_addon.py</code> dosyasını seçip etkinleştirin.
            </p>
          </div>
          <div className="space-y-1">
            <p className="font-semibold text-[#111318]">2. Canlı Arama & 1:1 Zemin Hizalama</p>
            <p className="text-[#525866] leading-relaxed">
              3D Viewport’ta <strong className="text-[#111318]">N</strong> tuşuna basın. Seçtiğiniz her GLB modeli otomatik 1:1 santimetre sınır kutusuna ölçeklenir ve Z=0 zemine veya duvar/tavan kotuna oturur.
            </p>
          </div>
          <div className="space-y-1">
            <p className="font-semibold text-[#111318]">3. Tek Tık Mimari Stüdyo</p>
            <p className="text-[#525866] leading-relaxed">
              Cycles GPU (OptiX/CUDA/HIP/Metal), AgX renk yönetimi, Blender 5.3 <code className="font-mono text-[#111318]">MULTIPLE_SCATTERING</code> fiziksel gökyüzü ve 24mm 2-nokta Shift-Lens kamerayı anında kurar.
            </p>
          </div>
        </div>
      </div>

      {/* Section 0.4: JSON Floor Plan -> 3D Architectural Shell Compiler */}
      <FloorplanShellCompilerPanel origin={origin} />

      {/* Section 0.45: Single Turkish Apartment Building Generator */}
      <ApartmentBuilderPanel origin={origin} />

      {/* Section 0.5: Blender 5.3 Spatial QA Validator */}
      <SpatialQaPanel origin={origin} />

      {/* Section 1: Natural Language Turkish AI Scene Selector */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-6">
        <div className="flex items-center gap-2 mb-2">
          <Sparkles className="w-4 h-4 text-[#1E40AF]" aria-hidden="true" />
          <h2 className="text-base font-semibold text-[#111318]">
            Doğal Dil ile AI Sahne Seçici
          </h2>
        </div>
        <p className="text-xs text-[#525866] mb-4">
          Projenizi Türkçe tarif edin; yapay zeka katalogdan uygun mobilya, vitrifiye, kaplama ve adetleri seçerek canlı Blender Sahne Listesine eklesin.
        </p>

        <form onSubmit={handleAiSelect} noValidate className="space-y-3">
          <label htmlFor="ai-brief-input" className="sr-only">
            Mimari sahne brifi
          </label>
          <textarea
            id="ai-brief-input"
            rows={3}
            value={brief}
            onChange={(e) => {
              setBrief(e.target.value);
              if (validationError) setValidationError('');
            }}
            placeholder="Örn: Bodrum'da modern taş villa 35 m² salon ve ebeveyn banyosu için bukle koltuk, traverten sehpa, salon halısı, asma klozet ve siyah havlupan seç..."
            className="w-full p-3.5 text-sm bg-[#F8F9FA] border border-[#D8DCE3] rounded-lg text-[#111318] placeholder:text-[#7B8190] focus:outline-none focus:border-[#1E40AF] focus:bg-white"
          />

          {validationError && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {validationError}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {EXAMPLE_BRIEFS.map((sample, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setBrief(sample)}
                  className="px-2.5 py-1.5 text-xs text-[#525866] bg-[#F1F3F6] hover:bg-[#E4E7EC] hover:text-[#111318] rounded-md transition-colors cursor-pointer text-left"
                >
                  Örnek {i + 1}: {sample.slice(0, 42)}...
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1E40AF] hover:bg-[#1E3A8A] disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>AI Varlıkları Seçiyor...</span>
                </>
              ) : (
                <span>AI ile Sahneye Seç</span>
              )}
            </button>
          </div>
        </form>

        {apiError && (
          <div role="alert" className="mt-4 p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
            {apiError}
          </div>
        )}

        {aiRationale && (
          <div className="mt-4 p-4 bg-[#EFF4FF] border border-[#BFDBFE] rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#1E40AF]">AI Seçim Gerekçesi</p>
              <p className="text-sm text-[#111318] mt-1">{aiRationale}</p>
            </div>
            <button
              type="button"
              onClick={onOpenSceneDrawer}
              className="px-3.5 py-2 text-xs font-medium text-white bg-[#111318] hover:bg-[#1E40AF] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sahne Listesini Aç ({selection.reduce((s, i) => s + i.quantity, 0)})
            </button>
          </div>
        )}
      </div>

      {/* Section 2: Blender Python Direct Loader & Live API Endpoints */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-[#111318]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[#111318]">
                Blender 5.3 Tek Satır Sahne Çekici
              </h2>
            </div>
            <button
              type="button"
              onClick={() => handleCopy('bridge', blenderBridgePython)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111318] bg-[#F1F3F6] hover:bg-[#E4E7EC] rounded-lg cursor-pointer"
            >
              {copiedTarget === 'bridge' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                  <span>Kopyalandı</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Kopyala</span>
                </>
              )}
            </button>
          </div>
          <p className="text-xs text-[#525866] mb-4">
            Bu Python kodunu Blender Scripting sekmesinde veya Blender MCP <code className="font-mono">execute_blender_code</code> aracında çalıştırarak seçtiğiniz tüm varlıkları anında 3D sahneye kurun.
          </p>
          <pre className="text-xs font-mono leading-relaxed bg-[#111318] text-[#E5E9F0] p-4 rounded-lg overflow-x-auto flex-1">
            <code>{blenderBridgePython}</code>
          </pre>
        </div>

        <div className="bg-white border border-[#E4E7EC] rounded-xl p-6">
          <h2 className="text-base font-semibold text-[#111318] mb-4">
            Canlı AI & MCP API Uç Noktaları
          </h2>
          <div className="divide-y divide-[#F0F2F5]">
            {endpoints.map((ep) => (
              <div key={ep.path} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[11px] font-mono font-semibold text-[#1E40AF] shrink-0">
                      {ep.method}
                    </span>
                    <code className="text-xs font-mono text-[#111318] truncate">{ep.path}</code>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(ep.path, ep.path)}
                    aria-label={`${ep.path} adresini kopyala`}
                    className="p-1.5 text-[#525866] hover:text-[#111318] cursor-pointer shrink-0"
                  >
                    {copiedTarget === ep.path ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
                <p className="text-xs text-[#525866] mt-1">{ep.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Section 3: Live MCP Manifest JSON Preview */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E4E7EC] flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#111318]">
              Canlı AI / MCP Manifest Şeması (/api/v1/manifest.json)
            </h2>
            <p className="text-xs text-[#525866] mt-0.5 tabular-nums">
              Toplam {assets.length} mimari varlık · {selection.reduce((s, i) => s + i.quantity, 0)} aktif sahne öğesi
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleCopy('manifest', manifestJson)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111318] bg-[#F1F3F6] hover:bg-[#E4E7EC] rounded-lg cursor-pointer"
          >
            {copiedTarget === 'manifest' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                <span>Kopyalandı</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Manifest Kopyala</span>
              </>
            )}
          </button>
        </div>
        <pre className="text-xs font-mono leading-relaxed bg-[#111318] text-[#E5E9F0] p-5 overflow-x-auto max-h-[340px]">
          <code>{manifestJson || 'Manifest yükleniyor...'}</code>
        </pre>
      </div>
    </section>
  );
};
