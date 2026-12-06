import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileJson,
  ShieldCheck,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_SPATIAL_QA_CONFIG,
  ISSUE_CODE_LABELS_TR,
  SAMPLE_BROKEN_ROOM_QA_REPORT,
  generateAiRepairPromptFromReport,
  generateBlender53SpatialQaScript,
  generateBlenderAutoFixScriptFromReport,
  parseSpatialQaReportJson,
  type SpatialQaConfig,
  type SpatialQaIssueCode,
  type SpatialQaReport,
} from '../lib/spatialQaValidator';

interface SpatialQaPanelProps {
  origin: string;
}

type OutputTab = 'issues' | 'ai-prompt' | 'bpy-patch' | 'validator-code';
type SeverityFilter = 'all' | 'critical' | 'warning' | 'info';

export const SpatialQaPanel: React.FC<SpatialQaPanelProps> = ({ origin }) => {
  const [config, setConfig] = useState<SpatialQaConfig>(DEFAULT_SPATIAL_QA_CONFIG);
  const [rawJsonInput, setRawJsonInput] = useState('');
  const [activeReport, setActiveReport] = useState<SpatialQaReport | null>(null);
  const [parseError, setParseError] = useState('');
  const [outputTab, setOutputTab] = useState<OutputTab>('issues');
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const qaPythonScript = useMemo(() => generateBlender53SpatialQaScript(config), [config]);

  const endpointUrl = useMemo(() => {
    const params = new URLSearchParams({
      minPassageCm: String(config.minPassageCm),
      wallToleranceCm: String(config.wallToleranceCm),
      floorToleranceCm: String(config.floorToleranceCm),
      cameraClearanceCm: String(config.cameraClearanceCm),
      markers: config.includeVisualMarkers ? 'true' : 'false',
      autoFix: config.autoFixSafeIssues ? 'true' : 'false',
    });
    return `${origin}/api/v1/spatial-qa/blender-script?${params.toString()}`;
  }, [origin, config]);

  const mcpOneLiner = useMemo(
    () => `import urllib.request

# MimarKatalog — Blender 5.3 Spatial QA Validator (Tek Satır MCP / Scripting)
QA_URL = "${endpointUrl}"
req = urllib.request.Request(QA_URL, headers={"User-Agent": "MimarKatalog-Blender/5.3"})
code = urllib.request.urlopen(req, timeout=25).read().decode("utf-8")
ns = {"__name__": "mimarkatalog_spatial_qa_runtime"}
exec(compile(code, "<mimarkatalog:spatial_qa>", "exec"), ns)
report = ns["run_blender_spatial_qa"]()`,
    [endpointUrl],
  );

  const aiRepairPrompt = useMemo(
    () => (activeReport ? generateAiRepairPromptFromReport(activeReport) : ''),
    [activeReport],
  );

  const blenderFixPatch = useMemo(
    () => (activeReport ? generateBlenderAutoFixScriptFromReport(activeReport) : ''),
    [activeReport],
  );

  const filteredIssues = useMemo(() => {
    if (!activeReport) return [];
    if (severityFilter === 'all') return activeReport.issues;
    return activeReport.issues.filter((i) => i.severity === severityFilter);
  }, [activeReport, severityFilter]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleDownloadFile = (filename: string, content: string, mime = 'text/x-python;charset=utf-8') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleParseInput = (e: React.FormEvent) => {
    e.preventDefault();
    const { report, error } = parseSpatialQaReportJson(rawJsonInput);
    if (error || !report) {
      setParseError(error || 'Geçersiz JSON raporu.');
      setActiveReport(null);
      return;
    }
    setParseError('');
    setActiveReport(report);
    setSeverityFilter('all');
    setOutputTab('issues');
  };

  const handleLoadSample = () => {
    const serialized = JSON.stringify(SAMPLE_BROKEN_ROOM_QA_REPORT, null, 2);
    setRawJsonInput(serialized);
    setParseError('');
    setActiveReport(SAMPLE_BROKEN_ROOM_QA_REPORT);
    setSeverityFilter('all');
    setOutputTab('issues');
  };

  const handleClearReport = () => {
    setRawJsonInput('');
    setParseError('');
    setActiveReport(null);
  };

  return (
    <section
      id="spatial-qa-validator"
      aria-labelledby="spatial-qa-heading"
      className="scroll-mt-20 bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-6"
    >
      {/* Header & Primary Actions */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-5 border-b border-[#F0F2F5]">
        <div className="space-y-1.5 max-w-3xl">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#1E40AF]" aria-hidden="true" />
            <h2 id="spatial-qa-heading" className="text-base font-semibold text-[#111318]">
              Otomatik Mekânsal Denetçi (Spatial QA Validator · Blender 5.3)
            </h2>
          </div>
          <p className="text-xs text-[#525866] leading-relaxed">
            Blender 5.3 değerlendirilmiş sahne ağını (<code className="font-mono text-[#111318]">evaluated_get</code> + <code className="font-mono text-[#111318]">BVHTree</code> + kat-bazlı Z) tarar; çok katlı villa ve dairelerde duvar/tavan girişini, havada veya gömülü nesneleri, duvardan kopuk TV/dolapları, kapı açılım çakışmalarını, oda içi dar geçişleri, ters/100× ölçek hatalarını ve önü kapalı kameraları ölçüp çakışma-doğrulamalı JSON raporu üretir.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleDownloadFile('mimarkatalog_spatial_qa.py', qaPythonScript)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1E40AF] hover:bg-[#1E3A8A] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Denetçi Betiğini İndir (.py)</span>
          </button>
          <button
            type="button"
            onClick={() => handleCopy('qa-script', qaPythonScript)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#111318] bg-[#F1F3F6] hover:bg-[#E4E7EC] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            {copiedId === 'qa-script' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                <span>Kopyalandı</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Betiği Kopyala</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => handleCopy('qa-mcp', mcpOneLiner)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#111318] bg-[#F1F3F6] hover:bg-[#E4E7EC] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            {copiedId === 'qa-mcp' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                <span>MCP Komutu Kopyalandı</span>
              </>
            ) : (
              <>
                <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tek Satır MCP Kopyala</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Configurable Thresholds Bar */}
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="space-y-1">
            <label htmlFor="qa-min-passage" className="block text-xs font-medium text-[#111318]">
              Min. Geçiş (cm)
            </label>
            <input
              id="qa-min-passage"
              type="number"
              min={40}
              max={150}
              step={5}
              value={config.minPassageCm}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  minPassageCm: Math.max(40, Math.min(150, Number(e.target.value) || 70)),
                }))
              }
              className="w-full h-9 px-3 text-xs font-mono tabular-nums bg-[#F8F9FA] border border-[#D8DCE3] rounded-md text-[#111318] focus:outline-none focus:border-[#1E40AF] focus:bg-white"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="qa-wall-tol" className="block text-xs font-medium text-[#111318]">
              Duvar Toleransı (cm)
            </label>
            <input
              id="qa-wall-tol"
              type="number"
              min={0.5}
              max={10}
              step={0.5}
              value={config.wallToleranceCm}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  wallToleranceCm: Math.max(0.2, Math.min(10, Number(e.target.value) || 1.5)),
                }))
              }
              className="w-full h-9 px-3 text-xs font-mono tabular-nums bg-[#F8F9FA] border border-[#D8DCE3] rounded-md text-[#111318] focus:outline-none focus:border-[#1E40AF] focus:bg-white"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="qa-floor-tol" className="block text-xs font-medium text-[#111318]">
              Zemin Toleransı (cm)
            </label>
            <input
              id="qa-floor-tol"
              type="number"
              min={0.5}
              max={10}
              step={0.5}
              value={config.floorToleranceCm}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  floorToleranceCm: Math.max(0.2, Math.min(10, Number(e.target.value) || 1.5)),
                }))
              }
              className="w-full h-9 px-3 text-xs font-mono tabular-nums bg-[#F8F9FA] border border-[#D8DCE3] rounded-md text-[#111318] focus:outline-none focus:border-[#1E40AF] focus:bg-white"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="qa-cam-clear" className="block text-xs font-medium text-[#111318]">
              Kamera Ön Boşluk (cm)
            </label>
            <input
              id="qa-cam-clear"
              type="number"
              min={15}
              max={150}
              step={5}
              value={config.cameraClearanceCm}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  cameraClearanceCm: Math.max(15, Math.min(150, Number(e.target.value) || 45)),
                }))
              }
              className="w-full h-9 px-3 text-xs font-mono tabular-nums bg-[#F8F9FA] border border-[#D8DCE3] rounded-md text-[#111318] focus:outline-none focus:border-[#1E40AF] focus:bg-white"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-[#525866]">
          <div className="flex flex-wrap items-center gap-5">
            <label className="inline-flex items-center gap-2 cursor-pointer text-[#111318]">
              <input
                type="checkbox"
                checked={config.includeVisualMarkers}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, includeVisualMarkers: e.target.checked }))
                }
                className="rounded border-[#D8DCE3] accent-[#1E40AF]"
              />
              <span>3D Hata İşaretçisi (MimarKatalog_QA_Markers)</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer text-[#111318]">
              <input
                type="checkbox"
                checked={config.autoFixSafeIssues}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, autoFixSafeIssues: e.target.checked }))
                }
                className="rounded border-[#D8DCE3] accent-[#1E40AF]"
              />
              <span>Güvenli Zemin / Duvar / Kamera Oto-Düzeltme</span>
            </label>
          </div>
          <span className="font-mono text-[11px] text-[#525866] truncate max-w-full">
            GET /api/v1/spatial-qa/blender-script · N-Panel eklentisinde dahili mevcut
          </span>
        </div>
      </div>

      {/* 5 Core Checks Reference Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 py-4 border-y border-[#F0F2F5] text-xs">
        <div className="space-y-1">
          <p className="font-semibold text-[#111318]">1. Duvar, Tavan &amp; Askı</p>
          <p className="text-[#525866] leading-relaxed">
            Eksen-bağımsız 3D BVH ile duvar/tavan girişini ve duvardan kopuk asılı TV, ayna, üst dolapları gerçek cm ile ölçer.
          </p>
        </div>
        <div className="space-y-1">
          <p className="font-semibold text-[#111318]">2. Çok Katlı Z &amp; Sınır</p>
          <p className="text-[#525866] leading-relaxed">
            2+ katlı dubleks/apartmanlarda her katın döşemesine göre havada, gömülü, döşeme dışı veya 100×/negatif ölçekli objeleri bulur.
          </p>
        </div>
        <div className="space-y-1">
          <p className="font-semibold text-[#111318]">3. Kapı &amp; Baş Kurtarma</p>
          <p className="text-[#525866] leading-relaxed">
            Aynı kattaki 90° kapı taramasını ve yürüyüş yolunda 195 cm altı sarkan avizeleri (masa üstü sarkıtları bozmadan) denetler.
          </p>
        </div>
        <div className="space-y-1">
          <p className="font-semibold text-[#111318]">4. Oda İçi Geçiş (&lt; {config.minPassageCm} cm)</p>
          <p className="text-[#525866] leading-relaxed">
            Duvar arkası komşu odaları, L koltuk–sehpa ve masa altı sandalyeyi yanlış alarm vermeden ayırıp gerçek sıkışıklığı yakalar.
          </p>
        </div>
        <div className="space-y-1">
          <p className="font-semibold text-[#111318]">5. Kamera &amp; Güvenli Kaçış</p>
          <p className="text-[#525866] leading-relaxed">
            3×3 FOV ışın taraması, aktif kamera kontrolü ve arka duvardan dışarı çıkmadan çakışma-doğrulamalı kaçış koordinatı verir.
          </p>
        </div>
      </div>

      {/* Interactive JSON Report Inspector & Single-Turn AI Repair Generator */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileJson className="w-4 h-4 text-[#111318]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[#111318]">
              JSON Rapor İnceleyici & Tek-Tur AI Düzeltme Üreticisi
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleLoadSample}
              className="px-3 py-1.5 text-xs font-medium text-[#1E40AF] bg-[#EFF4FF] hover:bg-[#DBEAFE] rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              Örnek Hatalı Salon Raporunu Yükle
            </button>
            {activeReport && (
              <button
                type="button"
                onClick={handleClearReport}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#525866] hover:text-red-700 bg-[#F1F3F6] rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Temizle</span>
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleParseInput} className="space-y-2.5">
          <label htmlFor="spatial-qa-json-input" className="sr-only">
            Blender Spatial QA JSON Raporu
          </label>
          <textarea
            id="spatial-qa-json-input"
            rows={4}
            value={rawJsonInput}
            onChange={(e) => {
              setRawJsonInput(e.target.value);
              if (parseError) setParseError('');
            }}
            placeholder='Blender 5.3 konsol çıktısını (<<<MIMARKATALOG_SPATIAL_QA_JSON_START>>> dahil) veya mimarkatalog_spatial_qa_report.json içeriğini buraya yapıştırın...'
            className="w-full p-3 text-xs font-mono bg-[#F8F9FA] border border-[#D8DCE3] rounded-lg text-[#111318] placeholder:text-[#7B8190] focus:outline-none focus:border-[#1E40AF] focus:bg-white"
          />
          {parseError && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {parseError}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[#525866]">
              Raporu analiz ettiğinizde hem yapay zeka için tek-tur düzeltme promptu hem de doğrudan Blender 5.3 düzeltme yaması hazırlanır.
            </span>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#111318] hover:bg-[#1E40AF] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Raporu Analiz Et
            </button>
          </div>
        </form>

        {/* Tabs for Report Results or Validator Source Preview */}
        <div
          role="tablist"
          aria-label="Spatial QA çıktı görünümleri"
          className="flex items-center gap-1.5 overflow-x-auto pt-2 border-t border-[#F0F2F5]"
        >
          {(
            [
              {
                id: 'issues',
                label: activeReport
                  ? `Tespit Edilen Hatalar (${activeReport.summary.total_issues})`
                  : 'Tespit Edilen Hatalar',
              },
              { id: 'ai-prompt', label: 'AI Tek-Tur Düzeltme Promptu' },
              { id: 'bpy-patch', label: 'Blender 5.3 Düzeltme Yaması (.py)' },
              { id: 'validator-code', label: 'Denetçi Kodu Önizleme (.py)' },
            ] as Array<{ id: OutputTab; label: string }>
          ).map((tab) => {
            const active = outputTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setOutputTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap tabular-nums border ${
                  active
                    ? 'bg-[#111318] text-white border-[#111318]'
                    : 'bg-white text-[#525866] border-[#E4E7EC] hover:text-[#111318] hover:bg-[#F8F9FA]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab 1: Structured Issues List */}
        {outputTab === 'issues' && (
          <div className="space-y-4">
            {!activeReport ? (
              <div className="py-8 px-4 text-center border border-dashed border-[#D8DCE3] rounded-lg space-y-2">
                <p className="text-sm font-medium text-[#111318]">
                  Henüz bir Spatial QA raporu yüklenmedi
                </p>
                <p className="text-xs text-[#525866] max-w-lg mx-auto">
                  Blender 5.3 içinde denetçiyi çalıştırıp konsoldan dönen JSON raporunu yukarı yapıştırın veya sistemin nasıl çalıştığını hemen görmek için örnek hatalı salon raporunu yükleyin.
                </p>
              </div>
            ) : (
              <>
                {/* Metric Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-3 px-4 bg-[#F8F9FA] border border-[#E4E7EC] rounded-lg text-xs">
                  <div>
                    <p className="text-[#525866]">Denetim Sonucu</p>
                    <p
                      className={`mt-1 font-semibold inline-flex items-center gap-1.5 ${
                        activeReport.passed ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {activeReport.passed ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Geçti (Temiz)</span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Düzeltme Gerekli</span>
                        </>
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#525866]">Kritik Hata</p>
                    <p className="mt-1 font-mono font-semibold text-sm tabular-nums text-red-700">
                      {activeReport.summary.critical}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#525866]">Geçiş / Uyarı</p>
                    <p className="mt-1 font-mono font-semibold text-sm tabular-nums text-amber-700">
                      {activeReport.summary.warning}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#525866]">Taranan Sahne</p>
                    <p className="mt-1 font-mono font-semibold text-sm tabular-nums text-[#111318]">
                      {activeReport.scene_stats.entities_scanned} nesne · {activeReport.scene_stats.cameras} kamera
                    </p>
                  </div>
                </div>

                {/* Severity Filter Controls */}
                {activeReport.issues.length > 0 && (
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1 bg-[#F1F3F6] p-1 rounded-md">
                      {(
                        [
                          { id: 'all', label: `Tümü (${activeReport.summary.total_issues})` },
                          { id: 'critical', label: `Kritik (${activeReport.summary.critical})` },
                          { id: 'warning', label: `Uyarı (${activeReport.summary.warning})` },
                          { id: 'info', label: `Bilgi (${activeReport.summary.info})` },
                        ] as Array<{ id: SeverityFilter; label: string }>
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setSeverityFilter(f.id)}
                          className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                            severityFilter === f.id
                              ? 'bg-white text-[#111318] shadow-xs'
                              : 'text-[#525866] hover:text-[#111318]'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>

                    <span className="text-[11px] font-mono text-[#525866] tabular-nums">
                      Blender {activeReport.blender_version} · Eşik: {activeReport.config.min_passage_cm} cm geçiş / {activeReport.config.camera_clearance_cm} cm kamera
                    </span>
                  </div>
                )}

                {/* Issues Table / List */}
                {filteredIssues.length === 0 ? (
                  <p className="text-xs text-emerald-700 py-4">
                    Bu filtrede tespit edilen mekânsal hata yok.
                  </p>
                ) : (
                  <div className="divide-y divide-[#F0F2F5] border border-[#E4E7EC] rounded-lg">
                    {filteredIssues.map((issue) => {
                      const codeLabel =
                        ISSUE_CODE_LABELS_TR[issue.code as SpatialQaIssueCode] || issue.code;
                      const fix = issue.suggested_fix;
                      const deltaText = fix.target_location_xyz_m
                        ? `Hedef: [${fix.target_location_xyz_m.map((v) => v.toFixed(2)).join(', ')}] m`
                        : fix.delta_xyz_m
                          ? `Delta: [${fix.delta_xyz_m.map((v) => (v >= 0 ? `+${v.toFixed(3)}` : v.toFixed(3))).join(', ')}] m`
                          : 'Manuel inceleme';
                      return (
                        <div key={issue.id} className="p-4 space-y-1.5 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <span className="font-mono font-semibold text-[#525866] tabular-nums">
                                {issue.id}
                              </span>
                              <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                              <span
                                className={`font-semibold ${
                                  issue.severity === 'critical'
                                    ? 'text-red-700'
                                    : issue.severity === 'warning'
                                      ? 'text-amber-700'
                                      : 'text-[#1E40AF]'
                                }`}
                              >
                                {issue.severity === 'critical'
                                  ? 'Kritik'
                                  : issue.severity === 'warning'
                                    ? 'Uyarı'
                                    : 'Bilgi'}
                              </span>
                              <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                              <span className="font-semibold text-[#111318]">{codeLabel}</span>
                              <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                              <code className="font-mono text-[#111318]">{issue.object_name}</code>
                              {issue.related_object && (
                                <span className="text-[#525866]">
                                  ↔ <code className="font-mono text-[#111318]">{issue.related_object}</code>
                                </span>
                              )}
                            </div>

                            <span className="font-mono tabular-nums text-[#525866] whitespace-nowrap">
                              Ölçülen: <strong className="text-[#111318]">{issue.measured_cm.toFixed(1)} cm</strong> / Eşik: {issue.threshold_cm.toFixed(1)} cm
                            </span>
                          </div>

                          <p className="text-[#3F3F46] leading-relaxed">{issue.message_tr}</p>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11.5px] text-[#525866]">
                            <span className="min-w-0">
                              Öneri: {fix.instruction_tr}
                              {fix.fix_verified_clear === true && (
                                <span className="ml-2 text-emerald-700 font-medium">
                                  · Temiz alan doğrulandı
                                </span>
                              )}
                              {fix.fix_verified_clear === false && (
                                <span className="ml-2 text-amber-700 font-medium">
                                  · Dar oda: AI ek yerleşim revizyonu önerilir
                                </span>
                              )}
                            </span>
                            <code className="font-mono tabular-nums text-[#1E40AF] whitespace-nowrap">
                              {deltaText}
                            </code>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Tab 2: Single-Turn AI Repair Prompt */}
        {outputTab === 'ai-prompt' && (
          <div className="space-y-3">
            {!activeReport ? (
              <p className="text-xs text-[#525866] py-6 text-center border border-dashed border-[#D8DCE3] rounded-lg">
                Tek-tur AI düzeltme promptunu oluşturmak için önce bir QA JSON raporu yapıştırın veya örnek raporu yükleyin.
              </p>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-[#525866]">
                    Bu metni doğrudan Claude, Gemini, Cursor veya Blender MCP sohbetine yapıştırın — AI tüm koordinat hatalarını tek turda düzeltir.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleCopy('ai-prompt', aiRepairPrompt)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1E3A8A] rounded-md cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {copiedId === 'ai-prompt' ? (
                      <>
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Kopyalandı</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>AI Promptunu Kopyala</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="text-xs font-mono leading-relaxed bg-[#111318] text-[#E5E9F0] p-4 rounded-lg overflow-x-auto whitespace-pre-wrap">
                  <code>{aiRepairPrompt}</code>
                </pre>
              </>
            )}
          </div>
        )}

        {/* Tab 3: Direct Blender 5.3 Fix Patch (.py) */}
        {outputTab === 'bpy-patch' && (
          <div className="space-y-3">
            {!activeReport ? (
              <p className="text-xs text-[#525866] py-6 text-center border border-dashed border-[#D8DCE3] rounded-lg">
                Hazır Blender 5.3 düzeltme yamasını görmek için önce bir QA JSON raporu yükleyin.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-[#525866]">
                    Raporun <code className="font-mono">suggested_fix</code> vektörlerini birleştirerek doğrudan Blender 5.3 içinde çalıştırılabilir güvenli yama betiği üretir.
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopy('bpy-patch', blenderFixPatch)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111318] bg-[#F1F3F6] hover:bg-[#E4E7EC] rounded-md cursor-pointer whitespace-nowrap"
                    >
                      {copiedId === 'bpy-patch' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                          <span>Kopyalandı</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Yamayı Kopyala</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadFile('mimarkatalog_spatial_qa_fix.py', blenderFixPatch)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E40AF] hover:bg-[#1E3A8A] rounded-md cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Yamayı İndir (.py)</span>
                    </button>
                  </div>
                </div>
                <pre className="text-xs font-mono leading-relaxed bg-[#111318] text-[#E5E9F0] p-4 rounded-lg overflow-x-auto max-h-[360px]">
                  <code>{blenderFixPatch}</code>
                </pre>
              </>
            )}
          </div>
        )}

        {/* Tab 4: Validator Python Script Preview */}
        {outputTab === 'validator-code' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs text-[#525866]">
              <span>
                Standart Python 3.13 + Blender 5.3 <code className="font-mono">bpy</code> / <code className="font-mono">BVHTree</code> — sıfır harici paket.
              </span>
              <span className="font-mono tabular-nums">
                {qaPythonScript.split('\n').length} satır
              </span>
            </div>
            <pre className="text-xs font-mono leading-relaxed bg-[#111318] text-[#E5E9F0] p-4 rounded-lg overflow-x-auto max-h-[380px]">
              <code>{qaPythonScript}</code>
            </pre>
          </div>
        )}
      </div>
    </section>
  );
};
