import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  FileJson,
  Layers,
  RotateCcw,
  Ruler,
  Sparkles,
  Terminal,
} from 'lucide-react';
import {
  FLOORPLAN_PRESETS,
  compileFloorplanGeometry,
  findPbrMaterialById,
  generateBlender53ShellScript,
  generateFloorplanAiSystemPrompt,
  healFloorplanInput,
  parseFloorplanJson,
  type CompiledFloorplan,
  type CompiledStory,
  type FloorplanMaterialMap,
  type FloorplanSchemaInput,
} from '../lib/floorplanShellCompiler';
import { TURKISH_PBR_MATERIALS } from '../lib/pbrMaterialLibrary';

interface FloorplanShellCompilerPanelProps {
  origin: string;
}

type StudioTab = 'json' | 'blender-py' | 'ai-guide';

interface BlueprintLayerVisibility {
  baseboards: boolean;
  ceilingLed: boolean;
  curtainPelmet: boolean;
  doorSwings: boolean;
  spotsAndCameras: boolean;
  dimensions: boolean;
}

const FLOOR_PBR_OPTIONS = TURKISH_PBR_MATERIALS.filter(
  (m) =>
    m.category === 'Ahşap & Parke' ||
    m.category === 'Doğal Taş & Mermer' ||
    m.category === 'Seramik & Dış Cephe' ||
    m.category === 'Sıva & Mikrobeton',
);

const WALL_PBR_OPTIONS = TURKISH_PBR_MATERIALS.filter(
  (m) =>
    m.category === 'Sıva & Mikrobeton' ||
    m.category === 'Doğal Taş & Mermer' ||
    m.category === 'Seramik & Dış Cephe' ||
    m.category === 'Ahşap & Parke',
);

const FRAME_PBR_OPTIONS = TURKISH_PBR_MATERIALS.filter(
  (m) =>
    m.category === 'Metal & Armatür' ||
    m.category === 'Ahşap & Parke' ||
    m.category === 'Sıva & Mikrobeton',
);

const SILL_PBR_OPTIONS = TURKISH_PBR_MATERIALS.filter(
  (m) => m.category === 'Doğal Taş & Mermer' || m.category === 'Seramik & Dış Cephe',
);

export const FloorplanShellCompilerPanel: React.FC<FloorplanShellCompilerPanelProps> = ({
  origin,
}) => {
  const [selectedPresetId, setSelectedPresetId] = useState<string>(FLOORPLAN_PRESETS[0].id);
  const [rawJson, setRawJson] = useState<string>(() =>
    JSON.stringify(FLOORPLAN_PRESETS[0].plan, null, 2),
  );
  const [activeTab, setActiveTab] = useState<StudioTab>('json');
  const [activeStoryIdx, setActiveStoryIdx] = useState<number>(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [healFeedback, setHealFeedback] = useState<{ fixes: string[]; clean: boolean } | null>(null);
  const [layers, setLayers] = useState<BlueprintLayerVisibility>({
    baseboards: true,
    ceilingLed: true,
    curtainPelmet: true,
    doorSwings: true,
    spotsAndCameras: true,
    dimensions: true,
  });

  const svgRef = useRef<SVGSVGElement | null>(null);

  const parsedResult = useMemo(() => parseFloorplanJson(rawJson), [rawJson]);

  const compiled: CompiledFloorplan | null = useMemo(() => {
    if (!parsedResult.plan) return null;
    return compileFloorplanGeometry(parsedResult.plan);
  }, [parsedResult.plan]);

  const safeStoryIdx =
    compiled && compiled.stories.length > 0
      ? Math.min(activeStoryIdx, compiled.stories.length - 1)
      : 0;
  const activeStory: CompiledStory | null =
    compiled && compiled.stories.length > 0 ? compiled.stories[safeStoryIdx] : null;

  const blenderScript = useMemo(() => {
    if (!compiled || !compiled.valid) return '';
    return generateBlender53ShellScript(compiled);
  }, [compiled]);

  const aiSystemPrompt = useMemo(() => generateFloorplanAiSystemPrompt(origin), [origin]);

  const mcpRunnerSnippet = useMemo(() => {
    const presetSlug = selectedPresetId || FLOORPLAN_PRESETS[0].id;
    return `import json, urllib.request

# MimarKatalog v2.0 — JSON Kat Planı -> Blender 5.3 Yapı Kabuğu (Tek Satır MCP / Scripting)
# Seçenek A: Hazır şablonu doğrudan kur (tek/çok katlı)
URL = "${origin}/api/v1/floorplan/presets/${presetSlug}/blender-script"
req = urllib.request.Request(URL, headers={"User-Agent": "MimarKatalog-Blender/5.3"})
code = urllib.request.urlopen(req, timeout=30).read().decode("utf-8")
exec(compile(code, "<mimarkatalog:shell_compiler_v2>", "exec"), {"__name__": "__main__"})

# Seçenek B: AI'ın ürettiği özel JSON planı Auto-Heal ile derle (?format=python&autoHeal=1)
# body = json.dumps(my_ai_floorplan_dict).encode("utf-8")
# req = urllib.request.Request("${origin}/api/v1/floorplan/compile?format=python&autoHeal=1", data=body, headers={"Content-Type": "application/json"})
# exec(compile(urllib.request.urlopen(req, timeout=30).read().decode("utf-8"), "<mk:shell>", "exec"), {"__name__": "__main__"})`;
  }, [origin, selectedPresetId]);

  const applyPlanMutation = (mutator: (plan: FloorplanSchemaInput) => FloorplanSchemaInput) => {
    if (!parsedResult.plan) return;
    const cloned = JSON.parse(JSON.stringify(parsedResult.plan)) as FloorplanSchemaInput;
    const next = mutator(cloned);
    setHealFeedback(null);
    setRawJson(JSON.stringify(next, null, 2));
  };

  const handleSelectPreset = (presetId: string) => {
    const found = FLOORPLAN_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setSelectedPresetId(found.id);
    setActiveStoryIdx(0);
    setHealFeedback(null);
    setRawJson(JSON.stringify(found.plan, null, 2));
  };

  const handleResetPreset = () => {
    handleSelectPreset(selectedPresetId);
  };

  const handleFormatJson = () => {
    if (!parsedResult.plan) return;
    setRawJson(JSON.stringify(parsedResult.plan, null, 2));
  };

  const handleAutoHeal = () => {
    if (!parsedResult.plan) return;
    const res = healFloorplanInput(parsedResult.plan);
    setRawJson(JSON.stringify(res.healedPlan, null, 2));
    setHealFeedback({ fixes: res.fixesApplied, clean: !res.hadChanges });
  };

  const handleCopy = async (id: string, text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleDownloadPython = () => {
    if (!compiled || !blenderScript) return;
    const filename = `mimarkatalog_shell_${compiled.projectName.toLowerCase()}.py`;
    const blob = new Blob([blenderScript], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadSvg = () => {
    if (!svgRef.current || !compiled || !activeStory) return;
    const serializer = new XMLSerializer();
    const rawSvg = serializer.serializeToString(svgRef.current);
    const svgWithXmlns = rawSvg.includes('xmlns=')
      ? rawSvg
      : rawSvg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    const filename = `mimarkatalog_cad_${compiled.projectName.toLowerCase()}_k${activeStory.storyIndex}.svg`;
    const blob = new Blob([svgWithXmlns], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const [downloadingGlb, setDownloadingGlb] = useState(false);

  const handleDownloadThreeGlb = async () => {
    if (!compiled?.valid || !parsedResult.plan) return;
    setDownloadingGlb(true);
    try {
      const resp = await fetch('/api/v1/floorplan/three-glb?autoHeal=1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsedResult.plan),
      });
      if (!resp.ok) return;
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mimarkatalog_shell_${compiled.projectName.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}.glb`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setDownloadingGlb(false);
    }
  };

  const updateDefaultMaterial = (key: keyof FloorplanMaterialMap, value: string) => {
    applyPlanMutation((plan) => {
      plan.defaults = plan.defaults ?? {};
      plan.defaults.materials = { ...(plan.defaults.materials ?? {}), [key]: value };
      const applyToRooms = (rooms?: FloorplanSchemaInput['rooms']) =>
        rooms?.map((r) => {
          const isWet = /banyo|wc|tuvalet|duş/i.test(r.name);
          if (key === 'floorId' && !isWet) return { ...r, floorMaterialId: value };
          if (key === 'interiorWallId' && !isWet) return { ...r, wallMaterialId: value };
          return r;
        });

      if (key === 'floorId' || key === 'interiorWallId') {
        if (plan.stories && plan.stories.length > 0) {
          plan.stories = plan.stories.map((st) => ({
            ...st,
            rooms: applyToRooms(st.rooms) ?? st.rooms,
          }));
        } else if (plan.rooms) {
          plan.rooms = applyToRooms(plan.rooms);
        }
      } else if (key === 'baseboardId') {
        plan.defaults.baseboard = { ...(plan.defaults.baseboard ?? {}), materialId: value };
      }
      return plan;
    });
  };

  const errorCount =
    (parsedResult.error ? 1 : 0) +
    (compiled ? compiled.diagnostics.filter((d) => d.severity === 'error').length : 0);
  const warningCount = compiled
    ? compiled.diagnostics.filter((d) => d.severity === 'warning').length
    : 0;

  return (
    <section
      id="floorplan-shell-compiler"
      aria-labelledby="floorplan-compiler-heading"
      className="scroll-mt-20 bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-6"
    >
      {/* Header & Primary Actions */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-5 border-b border-[#F0F2F5]">
        <div className="space-y-1.5 max-w-3xl">
          <div className="flex items-center gap-2">
            <Ruler className="w-4 h-4 text-[#1E40AF]" aria-hidden="true" />
            <h2 id="floorplan-compiler-heading" className="text-base font-semibold text-[#111318]">
              JSON Kat Planı → 3D Yapı Kabuğu Derleyicisi v2.0 (Blender 5.3)
            </h2>
          </div>
          <p className="text-xs text-[#525866] leading-relaxed">
            Yapay zekâ ham <code className="font-mono text-[#111318]">bpy</code> / Boolean kodu yerine tek/çok katlı (<code className="font-mono text-[#111318]">stories[]</code>) veya yalnızca oda listeli 1:1 cm JSON kat planı verir; derleyici AI Auto-Heal, oda-bazlı çift yüz duvar kaplaması, konkav/merdiven boşluklu döşeme, ışıklı niş, kolon, parametrik merdiven, balkon, çatı parapeti, 3000K spot + gizli LED, 1.8 mm mimari bevel ve oda-bazlı 2-nokta kameralarla hatasız Blender 5.3 kabuğu kurar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={!compiled?.valid}
            onClick={handleDownloadPython}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1E40AF] hover:bg-[#1E3A8A] disabled:opacity-45 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Blender 5.3 Betiğini İndir (.py)</span>
          </button>
          <button
            type="button"
            disabled={!compiled?.valid || downloadingGlb}
            onClick={handleDownloadThreeGlb}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#111318] hover:bg-[#272B36] disabled:opacity-45 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{downloadingGlb ? 'Hazırlanıyor...' : 'Three.js .GLB İndir'}</span>
          </button>
          <button
            type="button"
            disabled={!compiled?.valid}
            onClick={handleDownloadSvg}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#111318] bg-[#F1F3F6] hover:bg-[#E4E7EC] disabled:opacity-45 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>2D CAD (.svg)</span>
          </button>
          <button
            type="button"
            disabled={!compiled?.valid}
            onClick={() => handleCopy('shell-py', blenderScript)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#111318] bg-[#F1F3F6] hover:bg-[#E4E7EC] disabled:opacity-45 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            {copiedId === 'shell-py' ? (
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
            onClick={() => handleCopy('shell-ai-prompt', aiSystemPrompt)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#111318] bg-[#F1F3F6] hover:bg-[#E4E7EC] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            {copiedId === 'shell-ai-prompt' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                <span>AI Talimatı Kopyalandı</span>
              </>
            ) : (
              <>
                <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>AI Şema Talimatı</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Preset Selector Strip */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Hazır mimari kat planı şablonları"
          className="flex flex-wrap items-center gap-1.5"
        >
          {FLOORPLAN_PRESETS.map((preset) => {
            const active = selectedPresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                  active
                    ? 'bg-[#09090B] text-white border-[#09090B]'
                    : 'bg-[#FAFAFA] text-[#3F3F46] border-[#E4E7EC] hover:bg-[#F1F3F6] hover:text-[#111318]'
                }`}
              >
                {preset.label} · {preset.areaBadge}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-[#525866]">
          {errorCount === 0 && compiled?.valid ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Derlemeye Hazır · {compiled.stories.length > 1 ? `${compiled.stories.length} Kat` : 'Zero-Boolean BMesh'}
              {warningCount > 0 ? ` (${warningCount} uyarı)` : ''}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-red-700 font-semibold">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {errorCount} Geometri / JSON Hatası
            </span>
          )}
        </div>
      </div>

      {/* Flat Architectural Bill-of-Quantities (Metraj) Strip */}
      {compiled && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-[#E4E7EC] border border-[#E4E7EC] rounded-lg bg-[#FAFAFA]">
          <div className="px-3.5 py-2.5">
            <div className="text-[11px] text-[#525866]">Net İç Alan</div>
            <div className="text-sm font-semibold font-mono tabular-nums text-[#111318] mt-0.5">
              {compiled.metrics.totalFloorAreaM2.toFixed(1)} m²
            </div>
            <div className="text-[11px] text-[#71717A] tabular-nums">
              {compiled.metrics.storyCount > 1
                ? `${compiled.metrics.storyCount} kat · ${compiled.metrics.roomCount} oda`
                : `${compiled.metrics.roomCount} oda · H=${compiled.ceilingHeightCm} cm`}
            </div>
          </div>
          <div className="px-3.5 py-2.5">
            <div className="text-[11px] text-[#525866]">Duvar &amp; Taşıyıcı</div>
            <div className="text-sm font-semibold font-mono tabular-nums text-[#111318] mt-0.5">
              {compiled.metrics.wallCount} duvar · {compiled.metrics.solidSegmentCount} blok
            </div>
            <div className="text-[11px] text-[#71717A] tabular-nums">
              {compiled.metrics.columnCount > 0 || compiled.metrics.balconyCount > 0
                ? `${compiled.metrics.columnCount} kolon · ${compiled.metrics.balconyCount} teras`
                : `${compiled.metrics.totalWallAreaM2} m² duvar yüzeyi`}
            </div>
          </div>
          <div className="px-3.5 py-2.5">
            <div className="text-[11px] text-[#525866]">Kapı, Pencere &amp; Niş</div>
            <div className="text-sm font-semibold font-mono tabular-nums text-[#111318] mt-0.5">
              {compiled.metrics.doorCount + compiled.metrics.slidingDoorCount} kapı ·{' '}
              {compiled.metrics.windowCount} penc.
            </div>
            <div className="text-[11px] text-[#71717A] tabular-nums">
              {compiled.metrics.nicheCount > 0
                ? `${compiled.metrics.nicheCount} ışıklı niş · eşik+pervaz`
                : 'Eşik + pervaz + portal'}
            </div>
          </div>
          <div className="px-3.5 py-2.5">
            <div className="text-[11px] text-[#525866]">Süpürgelik &amp; Perde</div>
            <div className="text-sm font-semibold font-mono tabular-nums text-[#111318] mt-0.5">
              {compiled.metrics.baseboardTotalLengthM.toFixed(1)} m
            </div>
            <div className="text-[11px] text-[#71717A] tabular-nums">
              Perde: {compiled.metrics.curtainPelmetTotalLengthM.toFixed(1)} m ·{' '}
              {compiled.defaults.baseboard.style === 'shadow_gap' ? 'gizli derz' : 'klasik'}
            </div>
          </div>
          <div className="px-3.5 py-2.5">
            <div className="text-[11px] text-[#525866]">Aydınlatma (3000K)</div>
            <div className="text-sm font-semibold font-mono tabular-nums text-[#111318] mt-0.5">
              {compiled.metrics.coveLedTotalLengthM.toFixed(1)} m LED
            </div>
            <div className="text-[11px] text-[#71717A] tabular-nums">
              {compiled.metrics.spotLightCount} tavan spotu · {compiled.defaults.droppedCeiling.dropCm} cm düşüm
            </div>
          </div>
          <div className="px-3.5 py-2.5">
            <div className="text-[11px] text-[#525866]">Kamera &amp; Merdiven</div>
            <div className="text-sm font-semibold font-mono tabular-nums text-[#111318] mt-0.5">
              {compiled.metrics.cameraCount} kamera
              {compiled.metrics.stairCount > 0 ? ` · ${compiled.metrics.stairCount} merd.` : ''}
            </div>
            <div className="text-[11px] text-[#71717A] tabular-nums">
              {compiled.defaults.microBevelMm > 0
                ? `${compiled.defaults.microBevelMm} mm bevel · `
                : ''}
              {compiled.defaults.roof.enabled ? 'çatı parapetli' : '2-nokta 24mm'}
            </div>
          </div>
        </div>
      )}

      {/* Main 2-Column Architectural CAD Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Interactive 2D CAD Blueprint Preview */}
        <div className="lg:col-span-7 flex flex-col border border-[#E4E7EC] rounded-xl overflow-hidden bg-[#FAFAFA]">
          <div className="px-4 py-2.5 bg-white border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#111318]">
                <Layers className="w-3.5 h-3.5 text-[#1E40AF]" aria-hidden="true" />
                <span>2D Mimari Kat Planı (1:1 cm)</span>
              </div>

              {/* Multi-Story Floor Switcher */}
              {compiled && compiled.stories.length > 1 && (
                <div
                  role="tablist"
                  aria-label="Kat seçici"
                  className="inline-flex items-center rounded-md border border-[#E4E7EC] bg-[#F8FAFC] p-0.5"
                >
                  {compiled.stories.map((st, idx) => {
                    const isCurrent = idx === safeStoryIdx;
                    return (
                      <button
                        key={`story-tab-${st.storyIndex}`}
                        type="button"
                        role="tab"
                        aria-selected={isCurrent}
                        onClick={() => setActiveStoryIdx(idx)}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                          isCurrent
                            ? 'bg-[#1E40AF] text-white'
                            : 'text-[#525866] hover:text-[#111318]'
                        }`}
                      >
                        {st.name} ({st.floorElevationCm === 0 ? '±0' : `+${st.floorElevationCm}`})
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  ['baseboards', 'Süpürgelik'],
                  ['ceilingLed', 'Tavan LED'],
                  ['curtainPelmet', 'Perde'],
                  ['doorSwings', 'Kapı'],
                  ['spotsAndCameras', 'Spot & Kamera'],
                  ['dimensions', 'Ölçü'],
                ] as Array<[keyof BlueprintLayerVisibility, string]>
              ).map(([key, label]) => {
                const on = layers[key];
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setLayers((prev) => ({ ...prev, [key]: !prev[key] }))}
                    className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
                      on
                        ? 'bg-[#111318] text-white border-[#111318]'
                        : 'bg-white text-[#525866] border-[#E4E7EC] hover:text-[#111318]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex-1 min-h-[450px] flex items-center justify-center p-3 bg-[#F8FAFC]">
            {compiled && activeStory ? (
              <FloorplanBlueprintSvg
                ref={svgRef}
                projectName={compiled.projectName}
                story={activeStory}
                boundsCm={compiled.metrics.boundsCm}
                layers={layers}
              />
            ) : (
              <div className="text-center space-y-2 max-w-sm">
                <AlertTriangle className="w-6 h-6 text-red-600 mx-auto" aria-hidden="true" />
                <p className="text-xs font-medium text-[#111318]">
                  Kat planı JSON ayrıştırılamadığı için 2D CAD önizlemesi bekletiliyor.
                </p>
                <p className="text-[11px] text-[#525866]">{parsedResult.error}</p>
              </div>
            )}
          </div>

          {/* Architectural Legend Footer */}
          <div className="px-4 py-2 bg-white border-t border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#525866]">
            <div className="flex flex-wrap items-center gap-2.5">
              <span>Dış/İç Duvar &amp; Kolon: Koyu Gri</span>
              <span aria-hidden="true">·</span>
              <span>Pencere &amp; Teras Korkuluk: Mavi</span>
              <span aria-hidden="true">·</span>
              <span>3000K LED / Niş / Spot: Kehribar</span>
              <span aria-hidden="true">·</span>
              <span>Merdiven Boşluğu: Kırmızı Çapraz</span>
            </div>
            {compiled && activeStory && (
              <span className="font-mono tabular-nums text-[#111318]">
                {compiled.metrics.boundsCm.width} × {compiled.metrics.boundsCm.depth} cm · Kot{' '}
                {activeStory.floorElevationCm >= 0
                  ? `+${activeStory.floorElevationCm}`
                  : activeStory.floorElevationCm}{' '}
                cm
              </span>
            )}
          </div>
        </div>

        {/* Right: JSON / Parameters / Blender 5.3 Code / AI Guide */}
        <div className="lg:col-span-5 lg:max-h-[650px] flex flex-col border border-[#E4E7EC] rounded-xl overflow-hidden bg-white">
          {/* Tab Strip */}
          <div
            role="tablist"
            aria-label="Kat planı derleyici sekmeleri"
            className="flex items-center border-b border-[#E4E7EC] bg-[#FAFAFA] px-2 pt-2 gap-1"
          >
            {(
              [
                ['json', 'JSON & Detaylar', FileJson],
                ['blender-py', 'Blender 5.3 (.py)', Code2],
                ['ai-guide', 'AI Şema & Metraj', Terminal],
              ] as Array<[StudioTab, string, React.ElementType]>
            ).map(([id, label, Icon]) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-t-md border-t border-x transition-colors cursor-pointer whitespace-nowrap -mb-px ${
                    active
                      ? 'bg-white text-[#111318] border-[#E4E7EC]'
                      : 'bg-transparent text-[#525866] border-transparent hover:text-[#111318]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Tab 1: JSON Editor + Architectural Controls + 206 PBR Material Bindings */}
          {activeTab === 'json' && (
            <div className="p-4 flex-1 flex flex-col gap-3.5 overflow-y-auto">
              {/* Quick Architectural Controls */}
              {compiled && (
                <div className="space-y-3 pb-3 border-b border-[#F0F2F5]">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label
                        htmlFor="fp-ceiling-h"
                        className="block text-[11px] font-medium text-[#525866] mb-1"
                      >
                        Tavan (cm)
                      </label>
                      <input
                        id="fp-ceiling-h"
                        type="number"
                        min={220}
                        max={500}
                        step={5}
                        value={activeStory?.ceilingHeightCm ?? compiled.ceilingHeightCm}
                        onChange={(e) => {
                          const v = Math.max(220, Math.min(500, Number(e.target.value) || 290));
                          applyPlanMutation((p) => {
                            if (p.stories && p.stories.length > 0) {
                              const idx = Math.min(safeStoryIdx, p.stories.length - 1);
                              p.stories = p.stories.map((st, i) =>
                                i === idx ? { ...st, ceilingHeightCm: v } : st,
                              );
                              return p;
                            }
                            return { ...p, ceilingHeightCm: v };
                          });
                        }}
                        className="w-full h-8 px-2 text-xs font-mono tabular-nums bg-[#FAFAFA] border border-[#D4D4D8] rounded-md text-[#111318]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="fp-ext-wall"
                        className="block text-[11px] font-medium text-[#525866] mb-1"
                      >
                        Dış Duvar (cm)
                      </label>
                      <input
                        id="fp-ext-wall"
                        type="number"
                        min={15}
                        max={45}
                        step={5}
                        value={compiled.defaults.exteriorWallThicknessCm}
                        onChange={(e) => {
                          const v = Math.max(15, Math.min(45, Number(e.target.value) || 20));
                          applyPlanMutation((p) => {
                            const updateWalls = (ws?: FloorplanSchemaInput['walls']) =>
                              ws?.map((w) => (w.kind === 'exterior' ? { ...w, thicknessCm: v } : w));
                            p.defaults = { ...(p.defaults ?? {}), exteriorWallThicknessCm: v };
                            if (p.stories && p.stories.length > 0) {
                              p.stories = p.stories.map((st) => ({
                                ...st,
                                walls: updateWalls(st.walls),
                              }));
                            } else if (p.walls) {
                              p.walls = updateWalls(p.walls);
                            }
                            return p;
                          });
                        }}
                        className="w-full h-8 px-2 text-xs font-mono tabular-nums bg-[#FAFAFA] border border-[#D4D4D8] rounded-md text-[#111318]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="fp-int-wall"
                        className="block text-[11px] font-medium text-[#525866] mb-1"
                      >
                        İç Duvar (cm)
                      </label>
                      <input
                        id="fp-int-wall"
                        type="number"
                        min={8}
                        max={25}
                        step={2}
                        value={compiled.defaults.interiorWallThicknessCm}
                        onChange={(e) => {
                          const v = Math.max(8, Math.min(25, Number(e.target.value) || 10));
                          applyPlanMutation((p) => {
                            const updateWalls = (ws?: FloorplanSchemaInput['walls']) =>
                              ws?.map((w) => (w.kind === 'interior' ? { ...w, thicknessCm: v } : w));
                            p.defaults = { ...(p.defaults ?? {}), interiorWallThicknessCm: v };
                            if (p.stories && p.stories.length > 0) {
                              p.stories = p.stories.map((st) => ({
                                ...st,
                                walls: updateWalls(st.walls),
                              }));
                            } else if (p.walls) {
                              p.walls = updateWalls(p.walls);
                            }
                            return p;
                          });
                        }}
                        className="w-full h-8 px-2 text-xs font-mono tabular-nums bg-[#FAFAFA] border border-[#D4D4D8] rounded-md text-[#111318]"
                      />
                    </div>
                  </div>

                  {/* Architectural Shell Detail Switches */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1.5 text-[11px] text-[#111318]">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={compiled.defaults.baseboard.enabled}
                        onChange={(e) =>
                          applyPlanMutation((p) => ({
                            ...p,
                            defaults: {
                              ...(p.defaults ?? {}),
                              baseboard: {
                                ...(p.defaults?.baseboard ?? {}),
                                enabled: e.target.checked,
                              },
                            },
                          }))
                        }
                        className="rounded border-[#D4D4D8]"
                      />
                      <span>Oto Süpürgelik</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={compiled.defaults.curtainPelmet.enabled}
                        onChange={(e) =>
                          applyPlanMutation((p) => ({
                            ...p,
                            defaults: {
                              ...(p.defaults ?? {}),
                              curtainPelmet: {
                                ...(p.defaults?.curtainPelmet ?? {}),
                                enabled: e.target.checked,
                              },
                            },
                          }))
                        }
                        className="rounded border-[#D4D4D8]"
                      />
                      <span>Gizli Perde</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={compiled.defaults.droppedCeiling.enabled}
                        onChange={(e) =>
                          applyPlanMutation((p) => ({
                            ...p,
                            defaults: {
                              ...(p.defaults ?? {}),
                              droppedCeiling: {
                                ...(p.defaults?.droppedCeiling ?? {}),
                                enabled: e.target.checked,
                              },
                            },
                          }))
                        }
                        className="rounded border-[#D4D4D8]"
                      />
                      <span>Asma Tavan LED</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={compiled.defaults.droppedCeiling.spotLightsEnabled}
                        onChange={(e) =>
                          applyPlanMutation((p) => ({
                            ...p,
                            defaults: {
                              ...(p.defaults ?? {}),
                              droppedCeiling: {
                                ...(p.defaults?.droppedCeiling ?? {}),
                                spotLightsEnabled: e.target.checked,
                              },
                            },
                          }))
                        }
                        className="rounded border-[#D4D4D8]"
                      />
                      <span>3000K Spotlar</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={compiled.defaults.microBevelMm > 0}
                        onChange={(e) =>
                          applyPlanMutation((p) => ({
                            ...p,
                            defaults: {
                              ...(p.defaults ?? {}),
                              microBevelMm: e.target.checked ? 1.8 : 0,
                            },
                          }))
                        }
                        className="rounded border-[#D4D4D8]"
                      />
                      <span>1.8 mm Bevel</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={compiled.defaults.roof.enabled}
                        onChange={(e) =>
                          applyPlanMutation((p) => ({
                            ...p,
                            defaults: {
                              ...(p.defaults ?? {}),
                              roof: { ...(p.defaults?.roof ?? {}), enabled: e.target.checked },
                            },
                          }))
                        }
                        className="rounded border-[#D4D4D8]"
                      />
                      <span>Çatı Parapeti</span>
                    </label>
                  </div>

                  {/* Baseboard Style + 206 PBR Material Bindings */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                    <div>
                      <label
                        htmlFor="fp-mat-floor"
                        className="block text-[11px] font-medium text-[#525866] mb-1"
                      >
                        Zemin PBR (1:1 UV)
                      </label>
                      <select
                        id="fp-mat-floor"
                        value={compiled.defaults.materials.floorId}
                        onChange={(e) => updateDefaultMaterial('floorId', e.target.value)}
                        className="w-full h-8 px-2 text-xs bg-[#FAFAFA] border border-[#D4D4D8] rounded-md text-[#111318]"
                      >
                        {FLOOR_PBR_OPTIONS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.tileSizeCm.width}×{m.tileSizeCm.height} cm)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="fp-mat-int-wall"
                        className="block text-[11px] font-medium text-[#525866] mb-1"
                      >
                        İç Duvar PBR (1:1 UV)
                      </label>
                      <select
                        id="fp-mat-int-wall"
                        value={compiled.defaults.materials.interiorWallId}
                        onChange={(e) => updateDefaultMaterial('interiorWallId', e.target.value)}
                        className="w-full h-8 px-2 text-xs bg-[#FAFAFA] border border-[#D4D4D8] rounded-md text-[#111318]"
                      >
                        {WALL_PBR_OPTIONS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.tileSizeCm.width}×{m.tileSizeCm.height} cm)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="fp-mat-ext-wall"
                        className="block text-[11px] font-medium text-[#525866] mb-1"
                      >
                        Dış Cephe &amp; Süpürgelik Stili
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          id="fp-mat-ext-wall"
                          aria-label="Dış cephe PBR malzemesi"
                          value={compiled.defaults.materials.exteriorWallId}
                          onChange={(e) => updateDefaultMaterial('exteriorWallId', e.target.value)}
                          className="w-full h-8 px-1.5 text-[11px] bg-[#FAFAFA] border border-[#D4D4D8] rounded-md text-[#111318]"
                        >
                          {WALL_PBR_OPTIONS.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                        <select
                          id="fp-bb-style"
                          aria-label="Süpürgelik profili"
                          value={compiled.defaults.baseboard.style}
                          onChange={(e) =>
                            applyPlanMutation((p) => ({
                              ...p,
                              defaults: {
                                ...(p.defaults ?? {}),
                                baseboard: {
                                  ...(p.defaults?.baseboard ?? {}),
                                  style: e.target.value as 'classic' | 'shadow_gap',
                                },
                              },
                            }))
                          }
                          className="w-full h-8 px-1.5 text-[11px] bg-[#FAFAFA] border border-[#D4D4D8] rounded-md text-[#111318]"
                        >
                          <option value="classic">Klasik Süpürg.</option>
                          <option value="shadow_gap">Gizli Derz (Shadow)</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label
                        htmlFor="fp-mat-sill"
                        className="block text-[11px] font-medium text-[#525866] mb-1"
                      >
                        Denizlik &amp; Doğrama PBR
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          id="fp-mat-sill"
                          aria-label="Denizlik PBR malzemesi"
                          value={compiled.defaults.materials.sillId}
                          onChange={(e) => updateDefaultMaterial('sillId', e.target.value)}
                          className="w-full h-8 px-1.5 text-[11px] bg-[#FAFAFA] border border-[#D4D4D8] rounded-md text-[#111318]"
                        >
                          {SILL_PBR_OPTIONS.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                        <select
                          id="fp-mat-winframe"
                          aria-label="Pencere doğrama PBR malzemesi"
                          value={compiled.defaults.materials.windowFrameId}
                          onChange={(e) => updateDefaultMaterial('windowFrameId', e.target.value)}
                          className="w-full h-8 px-1.5 text-[11px] bg-[#FAFAFA] border border-[#D4D4D8] rounded-md text-[#111318]"
                        >
                          {FRAME_PBR_OPTIONS.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* AI Auto-Heal Feedback Banner */}
              {healFeedback && (
                <div
                  role="status"
                  className="p-2.5 rounded-lg border border-emerald-200 bg-emerald-50 text-[11px] text-emerald-900 space-y-1"
                >
                  <div className="font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                    <span>
                      {healFeedback.clean
                        ? 'AI Auto-Heal: Plan zaten temiz — otomatik onarım gerekmedi.'
                        : `AI Auto-Heal: ${healFeedback.fixes.length} adet sapma/hata otomatik onarıldı.`}
                    </span>
                  </div>
                  {healFeedback.fixes.length > 0 && (
                    <ul className="list-disc pl-4 space-y-0.5 text-emerald-800">
                      {healFeedback.fixes.slice(0, 5).map((fix, i) => (
                        <li key={i}>{fix}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Validation Diagnostics */}
              {(parsedResult.error || (compiled && compiled.diagnostics.length > 0)) && (
                <div
                  role="alert"
                  className="p-3 rounded-lg border border-red-200 bg-red-50 space-y-1.5 text-xs"
                >
                  {parsedResult.error && (
                    <p className="font-medium text-red-800">{parsedResult.error}</p>
                  )}
                  {compiled?.diagnostics.map((d, i) => (
                    <p
                      key={`${d.code}-${i}`}
                      className={
                        d.severity === 'error'
                          ? 'text-red-800 font-medium'
                          : d.severity === 'warning'
                            ? 'text-amber-800'
                            : 'text-[#1E40AF]'
                      }
                    >
                      [{d.severity === 'error' ? 'HATA' : d.severity === 'warning' ? 'UYARI' : 'BİLGİ'} · {d.code}] {d.messageTr}
                    </p>
                  ))}
                  {parsedResult.plan && (
                    <button
                      type="button"
                      onClick={handleAutoHeal}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-white bg-[#1E40AF] hover:bg-[#1E3A8A] rounded cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" aria-hidden="true" />
                      <span>AI Auto-Heal ile Otomatik Onar</span>
                    </button>
                  )}
                </div>
              )}

              {/* Live JSON Editor */}
              <div className="flex-1 flex flex-col min-h-[195px]">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="floorplan-json-editor"
                    className="text-xs font-semibold text-[#111318]"
                  >
                    Kat Planı JSON Girdisi (cm)
                  </label>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleAutoHeal}
                      disabled={!parsedResult.plan}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 disabled:opacity-40 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" aria-hidden="true" />
                      <span>Otomatik Onar</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleFormatJson}
                      disabled={!parsedResult.plan}
                      className="text-[11px] font-medium text-[#1E40AF] hover:underline disabled:opacity-40 cursor-pointer"
                    >
                      Biçimlendir
                    </button>
                    <button
                      type="button"
                      onClick={handleResetPreset}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#525866] hover:text-[#111318] cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      <span>Sıfırla</span>
                    </button>
                  </div>
                </div>
                <textarea
                  id="floorplan-json-editor"
                  spellCheck={false}
                  value={rawJson}
                  onChange={(e) => {
                    setHealFeedback(null);
                    setRawJson(e.target.value);
                  }}
                  className="flex-1 min-h-[195px] w-full p-3 text-[11px] font-mono leading-relaxed bg-[#111318] text-[#E5E9F0] rounded-lg border border-[#27272A] focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>
          )}

          {/* Tab 2: Compiled Blender 5.3 Python Script + 1-Line MCP Runner */}
          {activeTab === 'blender-py' && (
            <div className="p-4 flex-1 flex flex-col gap-3 overflow-y-auto">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#111318]">
                    Tek Satır Blender 5.3 / MCP Çalıştırıcı (v2.0)
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy('shell-mcp', mcpRunnerSnippet)}
                    className="text-[11px] font-medium text-[#1E40AF] hover:underline cursor-pointer"
                  >
                    {copiedId === 'shell-mcp' ? 'Kopyalandı' : 'MCP Kodunu Kopyala'}
                  </button>
                </div>
                <pre className="text-[11px] font-mono leading-relaxed bg-[#111318] text-[#E5E9F0] p-3 rounded-lg overflow-x-auto">
                  <code>{mcpRunnerSnippet}</code>
                </pre>
              </div>

              <div className="flex-1 flex flex-col min-h-[240px]">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-xs font-semibold text-[#111318] tabular-nums">
                    Derlenmiş Blender 5.3 Kabuk Betiği ({blenderScript.split('\n').length} satır)
                  </span>
                  <button
                    type="button"
                    disabled={!compiled?.valid}
                    onClick={() => handleCopy('shell-py-tab', blenderScript)}
                    className="text-[11px] font-medium text-[#1E40AF] hover:underline disabled:opacity-40 cursor-pointer"
                  >
                    {copiedId === 'shell-py-tab' ? 'Kopyalandı' : 'Tüm Kodu Kopyala'}
                  </button>
                </div>
                {compiled?.valid ? (
                  <pre className="flex-1 max-h-[360px] text-[11px] font-mono leading-relaxed bg-[#111318] text-[#E5E9F0] p-3 rounded-lg overflow-auto">
                    <code>{blenderScript}</code>
                  </pre>
                ) : (
                  <div className="p-4 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">
                    Python betiği üretmek için önce JSON Kat Planı sekmesindeki geometri hatalarını düzeltin veya Otomatik Onar’ı kullanın.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tab 3: AI Schema Prompt + Room Metraj + Embedded PBR Shaders */}
          {activeTab === 'ai-guide' && (
            <div className="p-4 flex-1 flex flex-col gap-4 overflow-y-auto text-xs">
              {compiled && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-[#111318]">
                    Kat &amp; Oda Bazlı Metraj Dökümü ({compiled.metrics.storyCount} Kat · {compiled.metrics.roomCount} Oda)
                  </h3>
                  <div className="border border-[#E4E7EC] rounded-lg overflow-hidden">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-[#FAFAFA] border-b border-[#E4E7EC] text-[#525866]">
                          <th className="py-2 px-2.5 font-medium">Oda</th>
                          <th className="py-2 px-2 text-right font-medium">Alan</th>
                          <th className="py-2 px-2 text-right font-medium">Süpürg.</th>
                          <th className="py-2 px-2 text-right font-medium">Perde</th>
                          <th className="py-2 px-2.5 text-right font-medium">3000K LED</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0F2F5] font-mono tabular-nums">
                        {compiled.stories.flatMap((st) =>
                          st.rooms.map((r) => {
                            const bbM =
                              r.baseboardRuns.reduce((s, b) => s + b.lengthCm, 0) / 100;
                            const pelM =
                              r.curtainPelmets.reduce((s, p) => s + p.lengthCm, 0) / 100;
                            const ledM = r.droppedCeiling?.ledEnabled
                              ? r.droppedCeiling.ledPerimeterCm / 100
                              : 0;
                            return (
                              <tr key={`${st.storyIndex}-${r.id}`}>
                                <td className="py-2 px-2.5 font-sans font-medium text-[#111318]">
                                  {compiled.stories.length > 1 ? `K${st.storyIndex} · ` : ''}
                                  {r.name}
                                </td>
                                <td className="py-2 px-2 text-right text-[#111318]">
                                  {r.areaM2.toFixed(1)} m²
                                </td>
                                <td className="py-2 px-2 text-right text-[#525866]">
                                  {bbM.toFixed(1)} m
                                </td>
                                <td className="py-2 px-2 text-right text-[#525866]">
                                  {pelM > 0 ? `${pelM.toFixed(1)} m` : '—'}
                                </td>
                                <td className="py-2 px-2.5 text-right text-[#111318]">
                                  {ledM > 0 ? `${ledM.toFixed(1)} m` : '—'}
                                </td>
                              </tr>
                            );
                          }),
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {compiled && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-semibold text-[#111318]">
                    Betiğe Gömülen 1:1 Metrik PBR Shaderlar ({compiled.metrics.referencedMaterialIds.length})
                  </h3>
                  <div className="divide-y divide-[#F0F2F5] border border-[#E4E7EC] rounded-lg px-3">
                    {compiled.metrics.referencedMaterialIds.map((id) => {
                      const mat = findPbrMaterialById(id);
                      return (
                        <div
                          key={id}
                          className="py-1.5 flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="font-medium text-[#111318] truncate">
                            {mat ? mat.name : id}
                          </span>
                          <span className="font-mono tabular-nums text-[#525866] shrink-0">
                            {mat
                              ? `${mat.tileSizeCm.width}×${mat.tileSizeCm.height} cm`
                              : 'Fallback'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-[#111318]">
                    Harici AI Ajanı İçin v2.0 Sistem Talimatı
                  </h3>
                  <button
                    type="button"
                    onClick={() => handleCopy('shell-ai-guide', aiSystemPrompt)}
                    className="text-[11px] font-medium text-[#1E40AF] hover:underline cursor-pointer"
                  >
                    {copiedId === 'shell-ai-guide' ? 'Kopyalandı' : 'Promptu Kopyala'}
                  </button>
                </div>
                <pre className="max-h-[190px] text-[11px] font-mono leading-relaxed bg-[#111318] text-[#E5E9F0] p-3 rounded-lg overflow-auto whitespace-pre-wrap">
                  <code>{aiSystemPrompt}</code>
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

// ============================================================================
// INTERACTIVE 2D ARCHITECTURAL CAD BLUEPRINT RENDERER v2.0 (1:1 CM GEOMETRY)
// ============================================================================

const FloorplanBlueprintSvg = React.forwardRef<
  SVGSVGElement,
  {
    projectName: string;
    story: CompiledStory;
    boundsCm: { minX: number; minY: number; maxX: number; maxY: number; width: number; depth: number };
    layers: BlueprintLayerVisibility;
  }
>(({ projectName, story, boundsCm, layers }, ref) => {
  const b = boundsCm;
  const pad = 95;
  const vbWidth = Math.max(200, b.width + pad * 2);
  const vbHeight = Math.max(200, b.depth + pad * 2);

  // Flip Y so architectural North (+Y) points UP in SVG space
  const sx = (xCm: number) => xCm - b.minX + pad;
  const sy = (yCm: number) => b.maxY - yCm + pad;

  const polyPoints = (pts: Array<[number, number]>) =>
    pts.map(([x, y]) => `${sx(x).toFixed(1)},${sy(y).toFixed(1)}`).join(' ');

  // Generate 100 cm metric grid lines
  const gridX: number[] = [];
  const startGX = Math.floor(b.minX / 100) * 100;
  for (let gx = startGX; gx <= b.maxX + 100; gx += 100) gridX.push(gx);

  const gridY: number[] = [];
  const startGY = Math.floor(b.minY / 100) * 100;
  for (let gy = startGY; gy <= b.maxY + 100; gy += 100) gridY.push(gy);

  const labelFontSize = Math.max(14, Math.min(23, b.width * 0.017));
  const areaFontSize = Math.max(12, Math.min(18, b.width * 0.014));

  return (
    <svg
      ref={ref}
      role="img"
      aria-label={`${projectName} — ${story.name} 2D mimari kat planı önizlemesi`}
      viewBox={`0 0 ${vbWidth} ${vbHeight}`}
      className="w-full h-full max-h-[540px] select-none"
    >
      {/* Subtle 1m Metric Architectural Grid */}
      <g stroke="#E2E8F0" strokeWidth={1.2}>
        {gridX.map((gx) => (
          <line key={`gx-${gx}`} x1={sx(gx)} y1={0} x2={sx(gx)} y2={vbHeight} />
        ))}
        {gridY.map((gy) => (
          <line key={`gy-${gy}`} x1={0} y1={sy(gy)} x2={vbWidth} y2={sy(gy)} />
        ))}
      </g>

      {/* Exterior Balconies / Terraces & Railings */}
      <g>
        {story.balconies.map((bal) => {
          const mat = findPbrMaterialById(bal.floorMaterialId);
          const fillHex = mat?.baseHex ?? '#D8D3C8';
          const cx =
            bal.polygonCm.reduce((s, p) => s + p[0], 0) / Math.max(1, bal.polygonCm.length);
          const cy =
            bal.polygonCm.reduce((s, p) => s + p[1], 0) / Math.max(1, bal.polygonCm.length);
          return (
            <g key={`bal-${bal.id}`}>
              <polygon
                points={polyPoints(bal.polygonCm)}
                fill={fillHex}
                fillOpacity={0.22}
                stroke="#94A3B8"
                strokeWidth={1.5}
                strokeDasharray="6 4"
              />
              {bal.railingEdges.map((edge, ri) => (
                <line
                  key={`rail-${bal.id}-${ri}`}
                  x1={sx(edge.startCm[0])}
                  y1={sy(edge.startCm[1])}
                  x2={sx(edge.endCm[0])}
                  y2={sy(edge.endCm[1])}
                  stroke={bal.railingStyle === 'parapet' ? '#334155' : '#0284C7'}
                  strokeWidth={bal.railingStyle === 'parapet' ? 7 : 3.5}
                  strokeLinecap="round"
                />
              ))}
              <text
                x={sx(cx)}
                y={sy(cy) - 4}
                textAnchor="middle"
                fill="#334155"
                fontSize={labelFontSize * 0.85}
                fontWeight={600}
                fontFamily="system-ui, sans-serif"
              >
                {bal.name}
              </text>
              <text
                x={sx(cx)}
                y={sy(cy) + 15}
                textAnchor="middle"
                fill="#64748B"
                fontSize={areaFontSize * 0.9}
                fontFamily="ui-monospace, monospace"
              >
                {bal.areaM2.toFixed(1)} m²
              </text>
            </g>
          );
        })}
      </g>

      {/* Room Floor Polygons tinted softly by assigned MimarKatalog PBR baseHex */}
      <g>
        {story.rooms.map((room) => {
          const floorMat = findPbrMaterialById(room.floorMaterialId);
          const fillHex = floorMat?.baseHex ?? '#ECE8E0';
          return (
            <polygon
              key={room.id}
              points={polyPoints(room.polygonCm)}
              fill={fillHex}
              fillOpacity={0.28}
              stroke="#CBD5E1"
              strokeWidth={1.5}
            />
          );
        })}
      </g>

      {/* Stairwell & Gallery Slab Voids (Architectural X-Cutout) */}
      <g>
        {story.slabVoids.map((v) => {
          const pts = v.polygonCm;
          const xs = pts.map((p) => p[0]);
          const ys = pts.map((p) => p[1]);
          const minX = Math.min(...xs);
          const maxX = Math.max(...xs);
          const minY = Math.min(...ys);
          const maxY = Math.max(...ys);
          const cx = (minX + maxX) / 2;
          const cy = (minY + maxY) / 2;
          return (
            <g key={`void-${v.id}`}>
              <polygon
                points={polyPoints(pts)}
                fill="#FFF1F2"
                fillOpacity={0.75}
                stroke="#E11D48"
                strokeWidth={2}
                strokeDasharray="7 5"
              />
              <line
                x1={sx(minX)}
                y1={sy(minY)}
                x2={sx(maxX)}
                y2={sy(maxY)}
                stroke="#FB7185"
                strokeWidth={1.5}
                strokeDasharray="5 4"
              />
              <line
                x1={sx(maxX)}
                y1={sy(minY)}
                x2={sx(minX)}
                y2={sy(maxY)}
                stroke="#FB7185"
                strokeWidth={1.5}
                strokeDasharray="5 4"
              />
              <text
                x={sx(cx)}
                y={sy(cy) + 4}
                textAnchor="middle"
                fill="#BE123C"
                fontSize={areaFontSize * 0.85}
                fontWeight={700}
                fontFamily="ui-monospace, monospace"
              >
                MERDİVEN BOŞLUĞU
              </text>
            </g>
          );
        })}
      </g>

      {/* Parametric Staircase Treads & UP Direction Arrow */}
      <g>
        {story.stairs.map((stair) => (
          <g key={`stair-${stair.id}`}>
            {stair.steps.map((step) => {
              const cx = step.centerCm[0];
              const cy = step.centerCm[1];
              const [dx, dy] = step.tangent;
              const [px, py] = step.normal;
              const hl = step.treadDepthCm / 2;
              const hw = step.widthCm / 2;
              const corners: Array<[number, number]> = [
                [cx - dx * hl - px * hw, cy - dy * hl - py * hw],
                [cx + dx * hl - px * hw, cy + dy * hl - py * hw],
                [cx + dx * hl + px * hw, cy + dy * hl + py * hw],
                [cx - dx * hl + px * hw, cy - dy * hl + py * hw],
              ];
              return (
                <polygon
                  key={`tr-${stair.id}-${step.index}`}
                  points={polyPoints(corners)}
                  fill="#FDE68A"
                  fillOpacity={0.55}
                  stroke="#92400E"
                  strokeWidth={1.4}
                />
              );
            })}
            {stair.steps.length >= 2 && (() => {
              const first = stair.steps[0].centerCm;
              const last = stair.steps[stair.steps.length - 1].centerCm;
              return (
                <g>
                  <line
                    x1={sx(first[0])}
                    y1={sy(first[1])}
                    x2={sx(last[0])}
                    y2={sy(last[1])}
                    stroke="#78350F"
                    strokeWidth={2.2}
                    strokeDasharray="6 4"
                  />
                  <circle cx={sx(last[0])} cy={sy(last[1])} r={5.5} fill="#78350F" />
                </g>
              );
            })()}
          </g>
        ))}
      </g>

      {/* Hidden Curtain Pelmet Zones (18–20 cm pocket along window walls) */}
      {layers.curtainPelmet && (
        <g>
          {story.rooms.flatMap((room) =>
            room.curtainPelmets.map((pel, idx) => {
              const p0 = pel.startCm;
              const p1 = pel.endCm;
              const p2: [number, number] = [
                p1[0] + pel.inwardNormal[0] * pel.depthCm,
                p1[1] + pel.inwardNormal[1] * pel.depthCm,
              ];
              const p3: [number, number] = [
                p0[0] + pel.inwardNormal[0] * pel.depthCm,
                p0[1] + pel.inwardNormal[1] * pel.depthCm,
              ];
              return (
                <polygon
                  key={`pel-${room.id}-${idx}`}
                  points={polyPoints([p0, p1, p2, p3])}
                  fill="#0EA5E9"
                  fillOpacity={0.14}
                  stroke="#0284C7"
                  strokeWidth={1.5}
                  strokeDasharray="6 4"
                />
              );
            }),
          )}
        </g>
      )}

      {/* Dropped Ceiling Band & 3000K Cove LED Perimeter */}
      {layers.ceilingLed && (
        <g>
          {story.rooms.map((room) => {
            if (!room.droppedCeiling) return null;
            return (
              <g key={`dc-${room.id}`}>
                <polygon
                  points={polyPoints(room.droppedCeiling.outerPolyCm)}
                  fill="none"
                  stroke="#94A3B8"
                  strokeWidth={1.4}
                  strokeDasharray="8 6"
                />
                <polygon
                  points={polyPoints(room.droppedCeiling.innerPolyCm)}
                  fill="none"
                  stroke="#D97706"
                  strokeWidth={2.4}
                  strokeDasharray="10 5"
                />
              </g>
            );
          })}
        </g>
      )}

      {/* Recessed 3000K Ceiling Spotlights & Auto-Placed 2-Point Interior Cameras */}
      {layers.spotsAndCameras && (
        <g>
          {story.rooms.flatMap((room) =>
            (room.droppedCeiling?.spotPositionsCm ?? []).map((sp, idx) => (
              <g key={`sp-${room.id}-${idx}`}>
                <circle
                  cx={sx(sp[0])}
                  cy={sy(sp[1])}
                  r={7}
                  fill="#FEF3C7"
                  stroke="#D97706"
                  strokeWidth={1.8}
                />
                <circle cx={sx(sp[0])} cy={sy(sp[1])} r={2.5} fill="#B45309" />
              </g>
            )),
          )}
          {story.cameras.map((cam) => {
            const p0: [number, number] = [cam.locationCm[0], cam.locationCm[1]];
            const dx = cam.targetCm[0] - p0[0];
            const dy = cam.targetCm[1] - p0[1];
            const len = Math.hypot(dx, dy) || 1;
            const ux = dx / len;
            const uy = dy / len;
            const px = -uy;
            const py = ux;
            const coneLen = 68;
            const coneHalfW = 34;
            const p1: [number, number] = [
              p0[0] + ux * coneLen + px * coneHalfW,
              p0[1] + uy * coneLen + py * coneHalfW,
            ];
            const p2: [number, number] = [
              p0[0] + ux * coneLen - px * coneHalfW,
              p0[1] + uy * coneLen - py * coneHalfW,
            ];
            return (
              <g key={`cam-${cam.id}`}>
                <polygon
                  points={polyPoints([p0, p1, p2])}
                  fill="#2563EB"
                  fillOpacity={0.14}
                  stroke="#2563EB"
                  strokeWidth={1.2}
                  strokeDasharray="4 3"
                />
                <circle
                  cx={sx(p0[0])}
                  cy={sy(p0[1])}
                  r={7.5}
                  fill="#1E40AF"
                  stroke="#FFFFFF"
                  strokeWidth={2}
                />
              </g>
            );
          })}
        </g>
      )}

      {/* Automatic Baseboards (clipped strictly to walls & broken at door casings) */}
      {layers.baseboards && (
        <g stroke="#2563EB" strokeWidth={3.2} strokeLinecap="butt">
          {story.rooms.flatMap((room) =>
            room.baseboardRuns.map((run, i) => {
              const off = 3.5;
              return (
                <line
                  key={`bb-${room.id}-${i}`}
                  x1={sx(run.startCm[0] + run.inwardNormal[0] * off)}
                  y1={sy(run.startCm[1] + run.inwardNormal[1] * off)}
                  x2={sx(run.endCm[0] + run.inwardNormal[0] * off)}
                  y2={sy(run.endCm[1] + run.inwardNormal[1] * off)}
                />
              );
            }),
          )}
        </g>
      )}

      {/* Watertight Zero-Boolean Wall Pier Solids, Windows, Doors & Recessed Niches */}
      <g>
        {story.walls.map((wall) => {
          const [ox, oy] = wall.originalStartCm;
          const [tx, ty] = wall.tangent;
          const [nx, ny] = wall.normal;
          const ht = wall.thicknessCm / 2;
          const fill = wall.kind === 'exterior' ? '#18181B' : '#3F3F46';

          return (
            <g key={wall.id}>
              {wall.solidBoxes
                .filter((box) => box.role === 'pier' || box.role === 'niche_back')
                .map((box, bi) => {
                  const corners: Array<[number, number]> = [
                    [ox + tx * box.u0Cm + nx * box.v0Cm, oy + ty * box.u0Cm + ny * box.v0Cm],
                    [ox + tx * box.u1Cm + nx * box.v0Cm, oy + ty * box.u1Cm + ny * box.v0Cm],
                    [ox + tx * box.u1Cm + nx * box.v1Cm, oy + ty * box.u1Cm + ny * box.v1Cm],
                    [ox + tx * box.u0Cm + nx * box.v1Cm, oy + ty * box.u0Cm + ny * box.v1Cm],
                  ];
                  return (
                    <polygon
                      key={`${wall.id}-solid-${bi}`}
                      points={polyPoints(corners)}
                      fill={fill}
                      stroke="#09090B"
                      strokeWidth={1}
                    />
                  );
                })}

              {/* Openings: Windows, Sliding Doors, Doors & Illuminated Recessed Niches */}
              {wall.openings.map((op) => {
                const u0 = op.offsetCm;
                const u1 = op.offsetCm + op.widthCm;

                if (op.kind === 'niche') {
                  const faceSign = op.nicheInwardSign;
                  const recessDepth = Math.min(op.recessDepthCm, Math.max(4, wall.thicknessCm - 5));
                  const outerN = faceSign * ht;
                  const innerN = faceSign * (ht - recessDepth);
                  const corners: Array<[number, number]> = [
                    [ox + tx * u0 + nx * innerN, oy + ty * u0 + ny * innerN],
                    [ox + tx * u1 + nx * innerN, oy + ty * u1 + ny * innerN],
                    [ox + tx * u1 + nx * outerN, oy + ty * u1 + ny * outerN],
                    [ox + tx * u0 + nx * outerN, oy + ty * u0 + ny * outerN],
                  ];
                  return (
                    <polygon
                      key={op.id}
                      points={polyPoints(corners)}
                      fill="#FEF3C7"
                      stroke="#D97706"
                      strokeWidth={2}
                    />
                  );
                }

                if (op.kind === 'window' || op.kind === 'sliding_door') {
                  const sillIn = wall.inwardSign * (ht + 4);
                  const sillOut = -wall.inwardSign * (ht + 4);
                  const sillCorners: Array<[number, number]> = [
                    [ox + tx * (u0 - 3) + nx * sillOut, oy + ty * (u0 - 3) + ny * sillOut],
                    [ox + tx * (u1 + 3) + nx * sillOut, oy + ty * (u1 + 3) + ny * sillOut],
                    [ox + tx * (u1 + 3) + nx * sillIn, oy + ty * (u1 + 3) + ny * sillIn],
                    [ox + tx * (u0 - 3) + nx * sillIn, oy + ty * (u0 - 3) + ny * sillIn],
                  ];
                  const glassA: [number, number] = [ox + tx * u0, oy + ty * u0];
                  const glassB: [number, number] = [ox + tx * u1, oy + ty * u1];
                  return (
                    <g key={op.id}>
                      {op.kind === 'window' && (
                        <polygon
                          points={polyPoints(sillCorners)}
                          fill="#E0F2FE"
                          stroke="#0284C7"
                          strokeWidth={1.6}
                        />
                      )}
                      <line
                        x1={sx(glassA[0])}
                        y1={sy(glassA[1])}
                        x2={sx(glassB[0])}
                        y2={sy(glassB[1])}
                        stroke={op.kind === 'sliding_door' ? '#1D4ED8' : '#0284C7'}
                        strokeWidth={op.kind === 'sliding_door' ? 7 : 5}
                      />
                      <line
                        x1={sx(glassA[0])}
                        y1={sy(glassA[1])}
                        x2={sx(glassB[0])}
                        y2={sy(glassB[1])}
                        stroke="#FFFFFF"
                        strokeWidth={1.8}
                      />
                    </g>
                  );
                }

                if (op.kind === 'door' && layers.doorSwings) {
                  const leafW = Math.max(30, op.widthCm - 10);
                  const [hx, hy] = op.hingeWorldCm;
                  const dirU = op.hingeSide === 'left' ? 1 : -1;
                  const closedTip: [number, number] = [
                    hx + tx * dirU * leafW,
                    hy + ty * dirU * leafW,
                  ];
                  const openTip: [number, number] = [
                    hx + op.swingNormal[0] * leafW,
                    hy + op.swingNormal[1] * leafW,
                  ];
                  const v1x = sx(closedTip[0]) - sx(hx);
                  const v1y = sy(closedTip[1]) - sy(hy);
                  const v2x = sx(openTip[0]) - sx(hx);
                  const v2y = sy(openTip[1]) - sy(hy);
                  const crossSvg = v1x * v2y - v1y * v2x;
                  const sweepFlag = crossSvg > 0 ? 1 : 0;

                  return (
                    <g key={op.id}>
                      <path
                        d={`M ${sx(closedTip[0]).toFixed(1)} ${sy(closedTip[1]).toFixed(1)} A ${leafW.toFixed(1)} ${leafW.toFixed(1)} 0 0 ${sweepFlag} ${sx(openTip[0]).toFixed(1)} ${sy(openTip[1]).toFixed(1)}`}
                        fill="none"
                        stroke="#64748B"
                        strokeWidth={1.6}
                        strokeDasharray="5 4"
                      />
                      <line
                        x1={sx(hx)}
                        y1={sy(hy)}
                        x2={sx(openTip[0])}
                        y2={sy(openTip[1])}
                        stroke="#92400E"
                        strokeWidth={4.2}
                        strokeLinecap="round"
                      />
                    </g>
                  );
                }

                return null;
              })}
            </g>
          );
        })}
      </g>

      {/* Reinforced Concrete Structural Columns */}
      <g>
        {story.columns.map((col) =>
          col.shape === 'round' ? (
            <circle
              key={`col-${col.id}`}
              cx={sx(col.xCm)}
              cy={sy(col.yCm)}
              r={col.widthCm / 2}
              fill="#09090B"
              stroke="#FFFFFF"
              strokeWidth={2}
            />
          ) : (
            <rect
              key={`col-${col.id}`}
              x={sx(col.xCm - col.widthCm / 2)}
              y={sy(col.yCm + col.depthCm / 2)}
              width={col.widthCm}
              height={col.depthCm}
              fill="#09090B"
              stroke="#FFFFFF"
              strokeWidth={1.8}
            />
          ),
        )}
      </g>

      {/* Room Labels & Net m² */}
      <g>
        {story.rooms.map((room) => (
          <g key={`lbl-${room.id}`}>
            <text
              x={sx(room.centroidCm[0])}
              y={sy(room.centroidCm[1]) - 6}
              textAnchor="middle"
              fill="#09090B"
              fontSize={labelFontSize}
              fontWeight={600}
              fontFamily="system-ui, sans-serif"
            >
              {room.name}
            </text>
            <text
              x={sx(room.centroidCm[0])}
              y={sy(room.centroidCm[1]) + 16}
              textAnchor="middle"
              fill="#525866"
              fontSize={areaFontSize}
              fontFamily="ui-monospace, monospace"
            >
              {room.areaM2.toFixed(1)} m²
            </text>
          </g>
        ))}
      </g>

      {/* Overall Architectural Exterior Dimensions */}
      {layers.dimensions && (
        <g stroke="#475569" strokeWidth={1.4} fill="#334155" fontFamily="ui-monospace, monospace">
          <line
            x1={sx(b.minX)}
            y1={sy(b.minY) + 42}
            x2={sx(b.maxX)}
            y2={sy(b.minY) + 42}
          />
          <line x1={sx(b.minX)} y1={sy(b.minY) + 32} x2={sx(b.minX)} y2={sy(b.minY) + 52} />
          <line x1={sx(b.maxX)} y1={sy(b.minY) + 32} x2={sx(b.maxX)} y2={sy(b.minY) + 52} />
          <text
            x={(sx(b.minX) + sx(b.maxX)) / 2}
            y={sy(b.minY) + 64}
            textAnchor="middle"
            stroke="none"
            fontSize={areaFontSize}
          >
            {b.width} cm
          </text>

          <line
            x1={sx(b.minX) - 42}
            y1={sy(b.minY)}
            x2={sx(b.minX) - 42}
            y2={sy(b.maxY)}
          />
          <line x1={sx(b.minX) - 52} y1={sy(b.minY)} x2={sx(b.minX) - 32} y2={sy(b.minY)} />
          <line x1={sx(b.minX) - 52} y1={sy(b.maxY)} x2={sx(b.minX) - 32} y2={sy(b.maxY)} />
          <text
            x={sx(b.minX) - 56}
            y={(sy(b.minY) + sy(b.maxY)) / 2}
            textAnchor="middle"
            stroke="none"
            fontSize={areaFontSize}
            transform={`rotate(-90 ${sx(b.minX) - 56} ${(sy(b.minY) + sy(b.maxY)) / 2})`}
          >
            {b.depth} cm
          </text>
        </g>
      )}
    </svg>
  );
});
FloorplanBlueprintSvg.displayName = 'FloorplanBlueprintSvg';
