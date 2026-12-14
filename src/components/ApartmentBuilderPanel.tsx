import React, { useMemo, useRef, useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  FileCode2,
  Layers,
  SlidersHorizontal,
  Terminal,
} from 'lucide-react';
import {
  APARTMENT_FACADE_PALETTES,
  APARTMENT_LIGHTING_MOOD_LABELS,
  APARTMENT_PARCEL_ORDER_LABELS,
  APARTMENT_VERTICAL_CONFIG_LABELS,
  type ApartmentBuildingInput,
  type ApartmentFacadeStyleId,
  type ApartmentLightingMood,
  type ApartmentParcelOrder,
  type ApartmentRailingStyle,
  type ApartmentUnitType,
  type ApartmentUnitsPerFloor,
  type ApartmentVerticalConfig,
  type CompiledApartmentBuilding,
} from '../lib/apartmentTypes';
import { APARTMENT_PRESETS } from '../lib/apartmentPresets';
import {
  compileApartmentBuilding,
  generateApartmentAiSystemPrompt,
  parseApartmentJson,
} from '../lib/apartmentCompiler';
import { generateBlender53ApartmentScript } from '../lib/apartmentBlenderScript';

interface ApartmentBuilderPanelProps {
  origin: string;
}

type BlueprintMode = 'elevation' | 'plan';
type RightStudioTab = 'controls' | 'json' | 'python' | 'levels';

const ROOM_FILL_COLORS: Record<string, string> = {
  living: '#F4F1EA',
  kitchen: '#EEF3F7',
  master_bedroom: '#F5EFEF',
  bedroom: '#F2F4F8',
  bathroom: '#E6F1F5',
  hall: '#F7F7F5',
  shop: '#FEF3C7',
  lobby: '#EFEBE2',
  parking: '#E5E7EB',
};

function formatCotM(cm: number): string {
  const m = cm / 100;
  if (Math.abs(m) < 0.005) return '±0.00';
  return `${m > 0 ? '+' : ''}${m.toFixed(2)}`;
}

function splitRoomLabelLines(label: string, maxCharsPerLine: number): string[] {
  const trimmed = label.trim();
  if (trimmed.length <= maxCharsPerLine) return [trimmed];
  const words = trimmed.split(/\s+/);
  if (words.length <= 1) return [trimmed];

  // Find split point that balances line lengths best across 2 lines
  let bestSplit = 1;
  let bestMaxLen = Infinity;
  for (let i = 1; i < words.length; i++) {
    const l1 = words.slice(0, i).join(' ');
    const l2 = words.slice(i).join(' ');
    const worst = Math.max(l1.length, l2.length);
    if (worst < bestMaxLen) {
      bestMaxLen = worst;
      bestSplit = i;
    }
  }
  return [words.slice(0, bestSplit).join(' '), words.slice(bestSplit).join(' ')];
}

export const ApartmentBuilderPanel: React.FC<ApartmentBuilderPanelProps> = ({ origin }) => {
  const [selectedPresetId, setSelectedPresetId] = useState<string>(APARTMENT_PRESETS[0].id);
  const [inputState, setInputState] = useState<ApartmentBuildingInput>(APARTMENT_PRESETS[0].input);
  const [jsonText, setJsonText] = useState<string>(() =>
    JSON.stringify(APARTMENT_PRESETS[0].input, null, 2),
  );
  const [jsonParseError, setJsonParseError] = useState<string | null>(null);
  const [blueprintMode, setBlueprintMode] = useState<BlueprintMode>('elevation');
  const [rightTab, setRightTab] = useState<RightStudioTab>('controls');
  const [showJointRhythm, setShowJointRhythm] = useState(true);
  const [showBalconiesAc, setShowBalconiesAc] = useState(true);
  const [showDimensions, setShowDimensions] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const compiled: CompiledApartmentBuilding = useMemo(
    () => compileApartmentBuilding(inputState),
    [inputState],
  );

  const blenderScript = useMemo(() => generateBlender53ApartmentScript(compiled), [compiled]);
  const aiSystemPrompt = useMemo(() => generateApartmentAiSystemPrompt(origin), [origin]);

  const applyInputUpdate = (updater: (prev: ApartmentBuildingInput) => ApartmentBuildingInput) => {
    setInputState((prev) => {
      const next = updater(prev);
      setJsonText(JSON.stringify(next, null, 2));
      setJsonParseError(null);
      return next;
    });
  };

  const handleSelectPreset = (presetId: string) => {
    const found = APARTMENT_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setSelectedPresetId(found.id);
    setInputState(found.input);
    setJsonText(JSON.stringify(found.input, null, 2));
    setJsonParseError(null);
  };

  const handleVerticalConfigChange = (cfg: ApartmentVerticalConfig) => {
    applyInputUpdate((prev) => ({
      ...prev,
      buildingConfiguration: cfg,
      basementFloors: cfg === 'normal_only' ? 0 : Math.max(1, prev.basementFloors || 1),
      includeParkingRamp: cfg === 'normal_only' ? false : prev.includeParkingRamp ?? true,
      groundFloorMode: cfg === 'basement_shop_normal' ? 'commercial_shops' : 'lobby_apartments',
      groundFloorHeightCm: cfg === 'basement_shop_normal' ? 430 : 320,
      subasmanHeightCm: cfg === 'basement_shop_normal' ? 0 : 80,
      shopCount: cfg === 'basement_shop_normal' ? Math.max(1, prev.shopCount || 2) : 0,
    }));
  };

  const handleJsonChange = (raw: string) => {
    setJsonText(raw);
    const parsed = parseApartmentJson(raw);
    if (parsed.error || !parsed.input) {
      setJsonParseError(parsed.error || 'Geçersiz JSON.');
      return;
    }
    setJsonParseError(null);
    setInputState(parsed.input);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleDownloadPython = () => {
    const blob = new Blob([blenderScript], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mimarkatalog_apartman_${compiled.projectName.toLowerCase()}.py`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadSvg = () => {
    const el = svgRef.current;
    if (!el) return;
    const serialized = new XMLSerializer().serializeToString(el);
    const blob = new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${serialized}`], {
      type: 'image/svg+xml;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mimarkatalog_apartman_${compiled.projectName.toLowerCase()}_${blueprintMode}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // =========================================================================
  // 2D ELEVATION SVG GEOMETRY (TRUE 1:100 ARCHITECTURAL PROPORTION)
  // =========================================================================
  const elevSvg = useMemo(() => {
    const W = compiled.metrics.footprintWidthCm;
    const minZ = compiled.levels[0]?.elevationCm ?? 0;
    const maxZ =
      compiled.roof.slabElevationCm +
      compiled.roof.parapetHeightCm +
      (compiled.roof.hasPenthouseCore ? compiled.roof.penthouseHeightCm : 0);

    const padLeft = 300;
    const padRight = 140;
    const padTop = 140;
    const padBottom = 160;
    const vbW = W + padLeft + padRight;
    const vbH = maxZ - minZ + padTop + padBottom;
    const toX = (xCm: number) => padLeft + xCm;
    const toY = (zCm: number) => padTop + (maxZ - zCm);

    return { W, minZ, maxZ, vbW, vbH, toX, toY };
  }, [compiled]);

  // =========================================================================
  // 2D TYPICAL FLOOR PLAN SVG GEOMETRY (TRUE 1:100 ARCHITECTURAL PROPORTION)
  // =========================================================================
  const planSvg = useMemo(() => {
    const W = compiled.metrics.footprintWidthCm;
    const D = compiled.metrics.footprintDepthCm;
    const cant = compiled.config.cantileverDepthCm;
    const balExtra = compiled.config.hasOpenBalconies ? compiled.config.balconyDepthCm : 0;
    const minY = -cant - balExtra - 60;
    const maxY = D + (compiled.config.unitsPerFloor === 4 && compiled.config.hasOpenBalconies ? balExtra : 0) + 60;

    const padX = 180;
    const padY = 140;
    const vbW = W + padX * 2;
    const vbH = maxY - minY + padY * 2;
    const toX = (xCm: number) => padX + xCm;
    // Place Front Street Facade (Y = -cant) cleanly at the BOTTOM of the plan (classic Turkish CAD convention!)
    const toY = (yCm: number) => padY + (maxY - yCm);

    return { W, D, cant, minY, maxY, vbW, vbH, toX, toY };
  }, [compiled]);

  const { cfg, metrics, palette } = {
    cfg: compiled.config,
    metrics: compiled.metrics,
    palette: compiled.palette,
  };

  const [downloadingGlb, setDownloadingGlb] = useState(false);

  const handleDownloadThreeGlb = async () => {
    setDownloadingGlb(true);
    try {
      const resp = await fetch('/api/v1/apartment/three-glb', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cfg),
      });
      if (!resp.ok) return;
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mimarkatalog_apartman_${compiled.projectName.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}.glb`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setDownloadingGlb(false);
    }
  };

  return (
    <section
      id="apartment-building-generator"
      aria-labelledby="apartment-builder-heading"
      className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-5"
    >
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="space-y-1.5 max-w-3xl">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#1E40AF] shrink-0" aria-hidden="true" />
            <h2
              id="apartment-builder-heading"
              className="text-base font-semibold text-[#111318] tracking-tight"
            >
              Çok Katlı Türk Apartmanı Üreticisi (Tek Apartman · Blender 5.3)
            </h2>
          </div>
          <p className="text-xs text-[#525866] leading-relaxed">
            Bodrum + Dükkan + Normal Katlar, Bodrum + Normal Katlar veya Yalnızca Normal Katlar kurgusunda Ayrık veya Bitişik Nizam tek parsel Türk apartmanı üretir. Sıfır çakışmalı 2+1 / 3+1 / 4+1 kat planları, Zero-Boolean asansör + Blondel U-merdiven döşeme boşlukları, geçilebilir iç/çelik kapılar, örnek kat süpürgelik/perde havuzu/LED, opsiyonel Çekme Teras Katı + pergola, eğimli otopark rampası + kuranglez, 4 cephe derz kaplama, 4 ışık atmosferi, 6 mimari kamera + 8 sn video turu ve AI mobilya koordinat manifestini tek betikte kurar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadPython}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#1E40AF] hover:bg-[#1E3A8A] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Blender 5.3 Betiğini İndir (.py)</span>
          </button>
          <button
            type="button"
            disabled={downloadingGlb}
            onClick={handleDownloadThreeGlb}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-white bg-[#111318] hover:bg-[#272B36] disabled:opacity-45 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{downloadingGlb ? 'Hazırlanıyor...' : 'Three.js .GLB İndir'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadSvg}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium text-[#111318] bg-[#F1F3F6] hover:bg-[#E4E7EC] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>2D Çizim (.svg)</span>
          </button>
          <button
            type="button"
            onClick={() => handleCopy('apt-py', blenderScript)}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium text-[#111318] bg-[#F1F3F6] hover:bg-[#E4E7EC] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            {copiedId === 'apt-py' ? (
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
            onClick={() => handleCopy('apt-ai', aiSystemPrompt)}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium text-[#111318] bg-[#F1F3F6] hover:bg-[#E4E7EC] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            {copiedId === 'apt-ai' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                <span>Şema Kopyalandı</span>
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

      {/* 5 Turkish Single-Apartment Presets + Clean Inline Status */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          {APARTMENT_PRESETS.map((preset) => {
            const active = selectedPresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#111318] text-white border-[#111318]'
                    : 'bg-white text-[#525866] border-[#E4E7EC] hover:text-[#111318] hover:border-[#CBD5E1]'
                }`}
                title={preset.subtitleTr}
              >
                {preset.labelTr} · {preset.configBadgeTr}
              </button>
            );
          })}
        </div>

        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 tabular-nums whitespace-nowrap">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            {compiled.spatialIntegrity.allChecksPassed ? 'Sıfır Çakışma' : 'Denetim Uyarısı'} ·{' '}
            {metrics.totalFloorCount} Kat · {metrics.totalUnits} Daire
          </span>
        </div>
      </div>

      {/* 6-Cell Architectural Metraj Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border border-[#E4E7EC] rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-[#E4E7EC] bg-[#FAFBFD]">
        <div className="p-3.5">
          <p className="text-[11px] text-[#64748B]">Bina Yüksekliği</p>
          <p className="text-sm font-semibold text-[#111318] font-mono tabular-nums mt-0.5">
            {metrics.aboveGroundHeightM.toFixed(2)} m
          </p>
          <p className="text-[11px] text-[#64748B] tabular-nums mt-0.5">
            {metrics.totalFloorCount} kat ·{' '}
            {metrics.belowGroundDepthM > 0 ? `-${metrics.belowGroundDepthM.toFixed(1)}m bodrum` : 'bodrumsuz'}
          </p>
        </div>

        <div className="p-3.5">
          <p className="text-[11px] text-[#64748B]">Toplam Brüt Alan</p>
          <p className="text-sm font-semibold text-[#111318] font-mono tabular-nums mt-0.5">
            {metrics.grossBuildingAreaM2.toLocaleString('tr-TR')} m²
          </p>
          <p className="text-[11px] text-[#64748B] tabular-nums mt-0.5">
            Taban {(metrics.footprintWidthCm / 100).toFixed(1)}×{(metrics.footprintDepthCm / 100).toFixed(1)} m
          </p>
        </div>

        <div className="p-3.5">
          <p className="text-[11px] text-[#64748B]">Konut Daireleri</p>
          <p className="text-sm font-semibold text-[#111318] font-mono tabular-nums mt-0.5">
            {metrics.totalUnits} × {cfg.unitType}
          </p>
          <p className="text-[11px] text-[#64748B] tabular-nums mt-0.5">
            Net ~{metrics.typicalUnitNetAreaM2} m² · {cfg.unitsPerFloor}/kat
          </p>
        </div>

        <div className="p-3.5">
          <p className="text-[11px] text-[#64748B]">Zemin &amp; Bodrum</p>
          <p className="text-sm font-semibold text-[#111318] font-mono tabular-nums mt-0.5">
            {metrics.hasGroundShops
              ? `${metrics.totalShops} Dükkan`
              : cfg.groundFloorMode === 'lobby_only'
              ? 'Tam Lobi'
              : 'Lobi + Daire'}
          </p>
          <p className="text-[11px] text-[#64748B] tabular-nums mt-0.5">
            {metrics.hasGroundShops
              ? `${metrics.groundShopAreaM2} m² · ${metrics.basementFloorCount} bodrum`
              : `${metrics.basementFloorCount} bodrum · +${cfg.subasmanHeightCm} cm sub.`}
          </p>
        </div>

        <div className="p-3.5">
          <p className="text-[11px] text-[#64748B]">Balkon &amp; Klima</p>
          <p className="text-sm font-semibold text-[#111318] font-mono tabular-nums mt-0.5">
            {metrics.openBalconyCount} balkon · {metrics.frenchBalconyCount} Fr.
          </p>
          <p className="text-[11px] text-[#64748B] tabular-nums mt-0.5">
            {metrics.acPocketCount} gizli klima cebi
          </p>
        </div>

        <div className="p-3.5">
          <p className="text-[11px] text-[#64748B]">Çekirdek &amp; Kameralar</p>
          <p className="text-sm font-semibold text-[#111318] font-mono tabular-nums mt-0.5">
            {compiled.cameras.length} Kamera{cfg.includeVideoCameraPath ? ' + 8sn' : ''}
          </p>
          <p className="text-[11px] text-[#64748B] tabular-nums mt-0.5">
            %{metrics.facadeGlazingRatioPct} cam · {metrics.interiorDoorCountPerFloor} kapı/kat
          </p>
        </div>
      </div>

      {/* Main 2-Column Architectural Studio Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: 2D Architectural Elevation / Typical Floor Plan SVG */}
        <div className="xl:col-span-7 border border-[#E4E7EC] rounded-xl overflow-hidden bg-[#FCFDFF]">
          <div className="px-4 py-3 border-b border-[#E4E7EC] bg-white flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 bg-[#F1F3F6] rounded-lg">
              <button
                type="button"
                onClick={() => setBlueprintMode('elevation')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  blueprintMode === 'elevation'
                    ? 'bg-white text-[#111318] shadow-xs'
                    : 'text-[#525866] hover:text-[#111318]'
                }`}
              >
                Ön Cephe Görünüşü (1:100)
              </button>
              <button
                type="button"
                onClick={() => setBlueprintMode('plan')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  blueprintMode === 'plan'
                    ? 'bg-white text-[#111318] shadow-xs'
                    : 'text-[#525866] hover:text-[#111318]'
                }`}
              >
                Tipik Kat Planı (1:100)
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowJointRhythm((v) => !v)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  showJointRhythm
                    ? 'bg-[#111318] text-white'
                    : 'bg-[#F1F3F6] text-[#525866] hover:text-[#111318]'
                }`}
              >
                Derz Ritmi
              </button>
              <button
                type="button"
                onClick={() => setShowBalconiesAc((v) => !v)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  showBalconiesAc
                    ? 'bg-[#111318] text-white'
                    : 'bg-[#F1F3F6] text-[#525866] hover:text-[#111318]'
                }`}
              >
                Balkon &amp; Klima
              </button>
              <button
                type="button"
                onClick={() => setShowDimensions((v) => !v)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  showDimensions
                    ? 'bg-[#111318] text-white'
                    : 'bg-[#F1F3F6] text-[#525866] hover:text-[#111318]'
                }`}
              >
                Kot &amp; Ölçü
              </button>
            </div>
          </div>

          <div className="p-3 bg-[#F8FAFC] flex items-center justify-center min-h-[450px]">
            {blueprintMode === 'elevation' ? (
              <svg
                ref={svgRef}
                viewBox={`0 0 ${elevSvg.vbW} ${elevSvg.vbH}`}
                className="w-full max-h-[470px] h-auto select-none"
                role="img"
                aria-label={`${compiled.projectName} ön cephe mimari görünüşü`}
              >
                <defs>
                  <pattern
                    id="aptSoilHatch"
                    width="36"
                    height="36"
                    patternUnits="userSpaceOnUse"
                    patternTransform="rotate(45)"
                  >
                    <line x1="0" y1="0" x2="0" y2="36" stroke="#CBD5E1" strokeWidth="4" />
                  </pattern>
                  <linearGradient id="aptSkyBg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#EFF6FF" />
                    <stop offset="100%" stopColor="#FFFFFF" />
                  </linearGradient>
                </defs>

                {/* Sky Backdrop above ±0.00 */}
                <rect
                  x={0}
                  y={0}
                  width={elevSvg.vbW}
                  height={elevSvg.toY(0)}
                  fill="url(#aptSkyBg)"
                />

                {/* Underground Soil Hatch below ±0.00 */}
                {elevSvg.minZ < 0 && (
                  <rect
                    x={0}
                    y={elevSvg.toY(0)}
                    width={elevSvg.vbW}
                    height={elevSvg.vbH - elevSvg.toY(0)}
                    fill="url(#aptSoilHatch)"
                    opacity={0.45}
                  />
                )}

                {/* Street Ground Datum Line ±0.00 */}
                <line
                  x1={40}
                  y1={elevSvg.toY(0)}
                  x2={elevSvg.vbW - 40}
                  y2={elevSvg.toY(0)}
                  stroke="#0F172A"
                  strokeWidth="8"
                />

                {/* Basement Stories (below ±0.00) */}
                {compiled.levels
                  .filter((l) => l.role === 'basement')
                  .map((lv) => {
                    const yTop = elevSvg.toY(lv.elevationCm + lv.floorToFloorHeightCm);
                    const h = lv.floorToFloorHeightCm;
                    return (
                      <g key={lv.id}>
                        <rect
                          x={elevSvg.toX(0)}
                          y={yTop}
                          width={elevSvg.W}
                          height={h}
                          fill="#E2E8F0"
                          stroke="#475569"
                          strokeWidth="6"
                          strokeDasharray="18 10"
                        />
                        <text
                          x={elevSvg.toX(elevSvg.W / 2)}
                          y={yTop + h / 2 + 12}
                          textAnchor="middle"
                          fontSize="42"
                          fontFamily="monospace"
                          fontWeight="600"
                          fill="#334155"
                        >
                          {lv.nameTr}
                        </text>
                      </g>
                    );
                  })}

                {/* Subasman Plinth (when > 0) */}
                {cfg.subasmanHeightCm > 0 && (
                  <rect
                    x={elevSvg.toX(0)}
                    y={elevSvg.toY(cfg.subasmanHeightCm)}
                    width={elevSvg.W}
                    height={cfg.subasmanHeightCm}
                    fill={palette.swatchHex[1]}
                    opacity={0.85}
                    stroke="#0F172A"
                    strokeWidth="5"
                  />
                )}

                {/* Ground Floor (Shops or Lobby + Ground Apartments) */}
                {(() => {
                  const glv = compiled.levels.find(
                    (l) => l.role === 'ground_shop' || l.role === 'ground_lobby',
                  );
                  if (!glv) return null;
                  const yTop = elevSvg.toY(glv.elevationCm + glv.floorToFloorHeightCm);
                  const h = glv.floorToFloorHeightCm;
                  return (
                    <g>
                      <rect
                        x={elevSvg.toX(0)}
                        y={yTop}
                        width={elevSvg.W}
                        height={h}
                        fill={palette.swatchHex[0]}
                        stroke="#1E293B"
                        strokeWidth="6"
                      />
                      {/* Commercial Signage Fascia Band */}
                      {glv.role === 'ground_shop' && (
                        <g>
                          <rect
                            x={elevSvg.toX(-10)}
                            y={yTop + 8}
                            width={elevSvg.W + 20}
                            height={64}
                            fill={palette.swatchHex[1]}
                          />
                          <text
                            x={elevSvg.toX(elevSvg.W / 2)}
                            y={yTop + 48}
                            textAnchor="middle"
                            fontSize="26"
                            fontFamily="sans-serif"
                            fontWeight="600"
                            fill="#F8FAFC"
                          >
                            CADDE DÜKKAN VİTRİN &amp; TABELA ALINLIĞI
                          </text>
                        </g>
                      )}
                      {/* Ground Openings (Shopfronts, Lobby Portal, Ground Windows) */}
                      {compiled.groundOpenings
                        .filter((o) => o.facade === 'front')
                        .map((op) => {
                          const ox = elevSvg.toX(op.xCm);
                          const oy = elevSvg.toY(glv.elevationCm + op.sillCm + op.heightCm);
                          return (
                            <g key={op.id}>
                              <rect
                                x={ox}
                                y={oy}
                                width={op.widthCm}
                                height={op.heightCm}
                                fill={op.kind === 'shopfront' ? '#DBEAFE' : '#BFDBFE'}
                                stroke={palette.swatchHex[1]}
                                strokeWidth="7"
                              />
                              {Array.from({ length: Math.max(1, op.panes - 1) }).map((_, pi) => {
                                const mx = ox + ((pi + 1) * op.widthCm) / op.panes;
                                return (
                                  <line
                                    key={pi}
                                    x1={mx}
                                    y1={oy}
                                    x2={mx}
                                    y2={oy + op.heightCm}
                                    stroke={palette.swatchHex[1]}
                                    strokeWidth="4"
                                  />
                                );
                              })}
                              {op.kind === 'shopfront' && (
                                <text
                                  x={ox + op.widthCm / 2}
                                  y={oy + op.heightCm / 2 + 10}
                                  textAnchor="middle"
                                  fontSize="28"
                                  fontFamily="sans-serif"
                                  fontWeight="600"
                                  fill="#1E3A8A"
                                >
                                  DÜKKAN VİTRİN
                                </text>
                              )}
                            </g>
                          );
                        })}
                      {/* Cantilevered Entrance Canopy + 3000K Warm LED */}
                      {compiled.canopy.enabled && (() => {
                        const canopyH = Math.max(compiled.canopy.thicknessCm + 14, 38);
                        const canopyY = elevSvg.toY(compiled.canopy.elevationCm + canopyH);
                        return (
                          <g>
                            <rect
                              x={elevSvg.toX(compiled.canopy.xCm)}
                              y={canopyY}
                              width={compiled.canopy.widthCm}
                              height={canopyH}
                              fill={palette.swatchHex[1]}
                              stroke="#0F172A"
                              strokeWidth="4"
                            />
                            <line
                              x1={elevSvg.toX(compiled.canopy.xCm + 22)}
                              y1={canopyY + canopyH + 4}
                              x2={elevSvg.toX(compiled.canopy.xCm + compiled.canopy.widthCm - 22)}
                              y2={canopyY + canopyH + 4}
                              stroke="#F59E0B"
                              strokeWidth="7"
                            />
                            <text
                              x={elevSvg.toX(compiled.canopy.xCm + compiled.canopy.widthCm / 2)}
                              y={canopyY + canopyH / 2 + 7}
                              textAnchor="middle"
                              fontSize="20"
                              fontFamily="sans-serif"
                              fontWeight="600"
                              fill="#FFFFFF"
                            >
                              GİRİŞ SAÇAĞI · 3000K LED
                            </text>
                          </g>
                        );
                      })()}
                    </g>
                  );
                })()}

                {/* Repeating Normal Residential Floors (+ Çekme Teras Katı) */}
                {compiled.levels
                  .filter((l) => l.role === 'normal')
                  .map((lv) => {
                    const yTop = elevSvg.toY(lv.elevationCm + lv.floorToFloorHeightCm);
                    const yBot = elevSvg.toY(lv.elevationCm);
                    const h = lv.floorToFloorHeightCm;
                    return (
                      <g key={lv.id}>
                        {/* Primary Wall Surface */}
                        <rect
                          x={elevSvg.toX(lv.isSetbackFloor ? 45 : 0)}
                          y={yTop}
                          width={lv.isSetbackFloor ? elevSvg.W - 90 : elevSvg.W}
                          height={h}
                          fill={palette.swatchHex[0]}
                          opacity={lv.isSetbackFloor ? 0.92 : 1}
                          stroke="#1E293B"
                          strokeWidth="6"
                        />
                        {/* Çekme Kat Front Terrace Balustrade + Pergola Beam */}
                        {lv.isSetbackFloor && (
                          <g>
                            <rect
                              x={elevSvg.toX(0)}
                              y={yBot - 108}
                              width={elevSvg.W}
                              height={108}
                              fill="#38BDF8"
                              fillOpacity={0.28}
                              stroke="#0F172A"
                              strokeWidth="5"
                            />
                            <rect
                              x={elevSvg.toX(18)}
                              y={yTop + 14}
                              width={elevSvg.W - 36}
                              height={18}
                              fill={palette.swatchHex[1]}
                            />
                          </g>
                        )}

                        {/* Facade Stone/Composite Joint Rhythm */}
                        {showJointRhythm && cfg.hasFacadeJointRhythm && (
                          <g opacity={0.48}>
                            {/* Horizontal floor cornice band */}
                            <rect
                              x={elevSvg.toX(-12)}
                              y={yBot - 18}
                              width={elevSvg.W + 24}
                              height={24}
                              fill={palette.swatchHex[1]}
                            />
                            {/* Vertical stone/composite panel joint lines */}
                            {Array.from({
                              length: Math.floor(elevSvg.W / cfg.facadePanelModuleCm),
                            }).map((_, ji) => {
                              const jx = elevSvg.toX((ji + 1) * cfg.facadePanelModuleCm);
                              return (
                                <line
                                  key={ji}
                                  x1={jx}
                                  y1={yTop + 12}
                                  x2={jx}
                                  y2={yBot - 20}
                                  stroke="#475569"
                                  strokeWidth="2.5"
                                  strokeDasharray="10 6"
                                />
                              );
                            })}
                          </g>
                        )}

                        {/* Front Facade Windows, Sliders, French Doors & Stairwell Vertical Glass */}
                        {compiled.typicalWindows
                          .filter((w) => w.facade === 'front')
                          .map((win) => {
                            const wx = elevSvg.toX(win.xCm);
                            const wy = elevSvg.toY(lv.elevationCm + win.sillCm + win.heightCm);
                            const isStair = win.kind === 'stairwell_glass';
                            return (
                              <g key={`${lv.id}_${win.id}`}>
                                <rect
                                  x={wx}
                                  y={wy}
                                  width={win.widthCm}
                                  height={win.heightCm}
                                  fill={
                                    isStair
                                      ? '#93C5FD'
                                      : cfg.twilightInteriorGlow
                                      ? '#FDE68A'
                                      : '#DBEAFE'
                                  }
                                  stroke={palette.swatchHex[1]}
                                  strokeWidth="6"
                                />
                                {Array.from({ length: Math.max(1, win.panes - 1) }).map((_, pi) => {
                                  const mx = wx + ((pi + 1) * win.widthCm) / win.panes;
                                  return (
                                    <line
                                      key={pi}
                                      x1={mx}
                                      y1={wy}
                                      x2={mx}
                                      y2={wy + win.heightCm}
                                      stroke={palette.swatchHex[1]}
                                      strokeWidth="4"
                                    />
                                  );
                                })}
                                {/* French Balcony Flush Glass Guardrail */}
                                {showBalconiesAc && win.hasFrenchGuardrail && (
                                  <rect
                                    x={wx - 4}
                                    y={elevSvg.toY(lv.elevationCm + 105)}
                                    width={win.widthCm + 8}
                                    height={105}
                                    fill="#38BDF8"
                                    fillOpacity={0.28}
                                    stroke="#0F172A"
                                    strokeWidth="5"
                                  />
                                )}
                              </g>
                            );
                          })}

                        {/* Open Balconies with Glass-Aluminum Railing */}
                        {showBalconiesAc &&
                          compiled.balconies
                            .filter((b) => b.kind === 'open_balcony' && b.facade === 'front')
                            .map((bal) => {
                              const bx = elevSvg.toX(bal.xCm);
                              const railTopY = elevSvg.toY(lv.elevationCm + bal.railingHeightCm);
                              return (
                                <g key={`${lv.id}_${bal.id}`}>
                                  {/* Balcony Slab Edge */}
                                  <rect
                                    x={bx - 8}
                                    y={yBot - 6}
                                    width={bal.widthCm + 16}
                                    height={26}
                                    fill={palette.swatchHex[1]}
                                  />
                                  {/* Glass Railing Panel */}
                                  <rect
                                    x={bx}
                                    y={railTopY}
                                    width={bal.widthCm}
                                    height={bal.railingHeightCm}
                                    fill={
                                      cfg.railingStyle === 'smoked_glass_black'
                                        ? '#334155'
                                        : '#38BDF8'
                                    }
                                    fillOpacity={
                                      cfg.railingStyle === 'vertical_metal' ? 0.08 : 0.34
                                    }
                                    stroke="#0F172A"
                                    strokeWidth="6"
                                  />
                                  {/* Top Aluminum Handrail */}
                                  <line
                                    x1={bx - 4}
                                    y1={railTopY}
                                    x2={bx + bal.widthCm + 4}
                                    y2={railTopY}
                                    stroke="#0F172A"
                                    strokeWidth="9"
                                  />
                                </g>
                              );
                            })}

                        {/* Concealed AC Louver Pockets on Front Facade */}
                        {showBalconiesAc &&
                          compiled.acPockets
                            .filter((ac) => ac.facade === 'front')
                            .map((ac) => {
                              const ax = elevSvg.toX(ac.xCm);
                              const ay = elevSvg.toY(lv.elevationCm + ac.sillCm + ac.heightCm);
                              return (
                                <g key={`${lv.id}_${ac.id}`}>
                                  <rect
                                    x={ax}
                                    y={ay}
                                    width={ac.widthCm}
                                    height={ac.heightCm}
                                    fill="#334155"
                                    stroke="#0F172A"
                                    strokeWidth="5"
                                  />
                                  {Array.from({ length: 6 }).map((_, li) => {
                                    const ly = ay + ((li + 1) * ac.heightCm) / 7;
                                    return (
                                      <line
                                        key={li}
                                        x1={ax + 8}
                                        y1={ly}
                                        x2={ax + ac.widthCm - 8}
                                        y2={ly}
                                        stroke="#CBD5E1"
                                        strokeWidth="4"
                                      />
                                    );
                                  })}
                                </g>
                              );
                            })}
                      </g>
                    );
                  })}

                {/* Flat Roof Parapet, Coping & Elevator Penthouse Core */}
                <g>
                  {compiled.roof.hasPenthouseCore && (
                    <g>
                      <rect
                        x={elevSvg.toX(compiled.roof.penthouseRectCm.xCm)}
                        y={elevSvg.toY(
                          compiled.roof.slabElevationCm + compiled.roof.penthouseHeightCm,
                        )}
                        width={compiled.roof.penthouseRectCm.widthCm}
                        height={compiled.roof.penthouseHeightCm}
                        fill={palette.swatchHex[0]}
                        stroke="#1E293B"
                        strokeWidth="6"
                      />
                      <rect
                        x={elevSvg.toX(compiled.roof.penthouseRectCm.xCm - 12)}
                        y={elevSvg.toY(
                          compiled.roof.slabElevationCm + compiled.roof.penthouseHeightCm + 14,
                        )}
                        width={compiled.roof.penthouseRectCm.widthCm + 24}
                        height={18}
                        fill={palette.swatchHex[1]}
                      />
                      <text
                        x={elevSvg.toX(
                          compiled.roof.penthouseRectCm.xCm +
                            compiled.roof.penthouseRectCm.widthCm / 2,
                        )}
                        y={elevSvg.toY(
                          compiled.roof.slabElevationCm + compiled.roof.penthouseHeightCm * 0.55,
                        )}
                        textAnchor="middle"
                        fontSize="28"
                        fontFamily="sans-serif"
                        fontWeight="600"
                        fill="#334155"
                      >
                        ASANSÖR KULESİ
                      </text>
                    </g>
                  )}
                  {/* Parapet Wall */}
                  <rect
                    x={elevSvg.toX(0)}
                    y={elevSvg.toY(compiled.roof.slabElevationCm + compiled.roof.parapetHeightCm)}
                    width={elevSvg.W}
                    height={compiled.roof.parapetHeightCm}
                    fill={palette.swatchHex[0]}
                    stroke="#1E293B"
                    strokeWidth="6"
                  />
                  {/* Coping Cap (Harpuşta) */}
                  <rect
                    x={elevSvg.toX(-16)}
                    y={elevSvg.toY(
                      compiled.roof.slabElevationCm + compiled.roof.parapetHeightCm + 12,
                    )}
                    width={elevSvg.W + 32}
                    height={16}
                    fill={palette.swatchHex[1]}
                  />
                </g>

                {/* Left-Side Elevation Cot Markers & Width Dimension */}
                {showDimensions && (
                  <g fontFamily="monospace" fontSize="32" fill="#334155">
                    {[
                      ...compiled.levels.map((l) => ({
                        z: l.elevationCm,
                        label: `${l.code} ${formatCotM(l.elevationCm)}`,
                      })),
                      {
                        z: compiled.roof.slabElevationCm,
                        label: `ÇATI ${formatCotM(compiled.roof.slabElevationCm)}`,
                      },
                      {
                        z: compiled.roof.slabElevationCm + compiled.roof.parapetHeightCm,
                        label: `PAR. ${formatCotM(compiled.roof.slabElevationCm + compiled.roof.parapetHeightCm)}`,
                      },
                    ].map((cot, idx) => (
                      <g key={idx}>
                        <line
                          x1={50}
                          y1={elevSvg.toY(cot.z)}
                          x2={elevSvg.toX(-20)}
                          y2={elevSvg.toY(cot.z)}
                          stroke="#94A3B8"
                          strokeWidth="3"
                          strokeDasharray="8 6"
                        />
                        <text x={45} y={elevSvg.toY(cot.z) - 8} fontWeight="600">
                          {cot.label}
                        </text>
                      </g>
                    ))}
                    {/* Overall Width Dimension Bar */}
                    <line
                      x1={elevSvg.toX(0)}
                      y1={elevSvg.vbH - 60}
                      x2={elevSvg.toX(elevSvg.W)}
                      y2={elevSvg.vbH - 60}
                      stroke="#1E40AF"
                      strokeWidth="5"
                    />
                    <text
                      x={elevSvg.toX(elevSvg.W / 2)}
                      y={elevSvg.vbH - 76}
                      textAnchor="middle"
                      fontSize="38"
                      fontWeight="700"
                      fill="#1E40AF"
                    >
                      ÖN CEPHE GENİŞLİĞİ: {(elevSvg.W / 100).toFixed(2)} m
                      {cfg.cantileverDepthCm > 0 ? ` · KAPALI ÇIKMA +${cfg.cantileverDepthCm} cm` : ''}
                    </text>
                  </g>
                )}
              </svg>
            ) : (
              /* 2D TYPICAL FLOOR PLAN SVG */
              <svg
                ref={svgRef}
                viewBox={`0 0 ${planSvg.vbW} ${planSvg.vbH}`}
                className="w-full max-h-[470px] h-auto select-none"
                role="img"
                aria-label={`${compiled.projectName} tipik normal kat planı`}
              >
                {/* Outer Upper-Floor Building Envelope */}
                <rect
                  x={planSvg.toX(0)}
                  y={planSvg.toY(planSvg.D)}
                  width={planSvg.W}
                  height={planSvg.D + planSvg.cant}
                  fill="#FFFFFF"
                  stroke="#0F172A"
                  strokeWidth="16"
                />

                {/* Ground Footprint Dashed Line (showing Closed Cantilever / Kapalı Çıkma overhang) */}
                {planSvg.cant > 0 && (
                  <g>
                    <line
                      x1={planSvg.toX(0)}
                      y1={planSvg.toY(0)}
                      x2={planSvg.toX(planSvg.W)}
                      y2={planSvg.toY(0)}
                      stroke="#2563EB"
                      strokeWidth="5"
                      strokeDasharray="18 12"
                    />
                    <text
                      x={planSvg.toX(planSvg.W - 25)}
                      y={planSvg.toY(-planSvg.cant / 2) + 8}
                      textAnchor="end"
                      fontSize="24"
                      fontFamily="monospace"
                      fontWeight="600"
                      fill="#2563EB"
                    >
                      KAPALI ÇIKMA (+{planSvg.cant} cm)
                    </text>
                  </g>
                )}

                {/* Interior Apartment Rooms */}
                {compiled.typicalRooms.map((room) => {
                  const cx = planSvg.toX(room.xCm + room.widthCm / 2);
                  const cy = planSvg.toY(room.yCm + room.depthCm / 2);
                  const maxCharsPerLine = room.widthCm < 230 ? 11 : room.widthCm < 310 ? 14 : 22;
                  const lines = splitRoomLabelLines(room.nameTr, maxCharsPerLine);
                  const longestLine = Math.max(...lines.map((l) => l.length), 6);
                  const widthFitSize = (room.widthCm - 28) / (longestLine * 0.62);
                  const heightFitSize = (room.depthCm - 28) / (lines.length * 1.35 + 1.25);
                  const titleFontSize = Math.max(
                    15,
                    Math.min(28, Math.floor(Math.min(widthFitSize, heightFitSize))),
                  );
                  const areaFontSize = Math.max(13, Math.min(22, Math.floor(titleFontSize * 0.8)));
                  const lineHeight = titleFontSize * 1.18;
                  const totalBlockH = lines.length * lineHeight + areaFontSize * 1.1;
                  const firstLineY = cy - totalBlockH / 2 + titleFontSize * 0.82;
                  const areaY = firstLineY + (lines.length - 1) * lineHeight + areaFontSize * 1.28;

                  return (
                    <g key={room.id}>
                      <rect
                        x={planSvg.toX(room.xCm)}
                        y={planSvg.toY(room.yCm + room.depthCm)}
                        width={room.widthCm}
                        height={room.depthCm}
                        fill={ROOM_FILL_COLORS[room.kind] || '#F8FAFC'}
                        stroke="#475569"
                        strokeWidth="7"
                      />
                      <text
                        x={cx}
                        y={firstLineY}
                        textAnchor="middle"
                        fontSize={titleFontSize}
                        fontFamily="sans-serif"
                        fontWeight="600"
                        fill="#0F172A"
                      >
                        {lines.map((line, li) => (
                          <tspan key={li} x={cx} dy={li === 0 ? 0 : lineHeight}>
                            {line}
                          </tspan>
                        ))}
                      </text>
                      <text
                        x={cx}
                        y={areaY}
                        textAnchor="middle"
                        fontSize={areaFontSize}
                        fontFamily="monospace"
                        fill="#64748B"
                      >
                        {room.areaM2} m²
                      </text>
                    </g>
                  );
                })}

                {/* Central Core: Elevator Shaft + U-Stairwell + Landing Hall */}
                <g>
                  <rect
                    x={planSvg.toX(compiled.core.xCm)}
                    y={planSvg.toY(compiled.core.yCm + compiled.core.depthCm)}
                    width={compiled.core.widthCm}
                    height={compiled.core.depthCm}
                    fill="#F1F5F9"
                    stroke="#0F172A"
                    strokeWidth="12"
                  />
                  {/* Elevator Shaft */}
                  {(() => {
                    const el = compiled.core.elevatorShaftRectCm;
                    const x0 = planSvg.toX(el.xCm);
                    const y0 = planSvg.toY(el.yCm + el.depthCm);
                    return (
                      <g>
                        <rect
                          x={x0}
                          y={y0}
                          width={el.widthCm}
                          height={el.depthCm}
                          fill="#E2E8F0"
                          stroke="#0F172A"
                          strokeWidth="8"
                        />
                        <line
                          x1={x0}
                          y1={y0}
                          x2={x0 + el.widthCm}
                          y2={y0 + el.depthCm}
                          stroke="#64748B"
                          strokeWidth="4"
                        />
                        <line
                          x1={x0 + el.widthCm}
                          y1={y0}
                          x2={x0}
                          y2={y0 + el.depthCm}
                          stroke="#64748B"
                          strokeWidth="4"
                        />
                        <text
                          x={x0 + el.widthCm / 2}
                          y={y0 + el.depthCm / 2 + 8}
                          textAnchor="middle"
                          fontSize="26"
                          fontFamily="monospace"
                          fontWeight="700"
                          fill="#0F172A"
                        >
                          ASANSÖR
                        </text>
                      </g>
                    );
                  })()}
                  {/* U-Stairwell Steps */}
                  {(() => {
                    const st = compiled.core.stairwellRectCm;
                    const x0 = planSvg.toX(st.xCm);
                    const y0 = planSvg.toY(st.yCm + st.depthCm);
                    const halfW = st.widthCm / 2;
                    return (
                      <g>
                        <rect
                          x={x0}
                          y={y0}
                          width={st.widthCm}
                          height={st.depthCm}
                          fill="#FFFBEB"
                          stroke="#B45309"
                          strokeWidth="7"
                        />
                        {Array.from({ length: 7 }).map((_, si) => {
                          const sy = y0 + 80 + si * ((st.depthCm - 95) / 7);
                          return (
                            <g key={si}>
                              <line
                                x1={x0}
                                y1={sy}
                                x2={x0 + halfW - 10}
                                y2={sy}
                                stroke="#B45309"
                                strokeWidth="3.5"
                              />
                              <line
                                x1={x0 + halfW + 10}
                                y1={sy}
                                x2={x0 + st.widthCm}
                                y2={sy}
                                stroke="#B45309"
                                strokeWidth="3.5"
                              />
                            </g>
                          );
                        })}
                        <text
                          x={x0 + st.widthCm / 2}
                          y={y0 + 50}
                          textAnchor="middle"
                          fontSize="24"
                          fontFamily="monospace"
                          fontWeight="700"
                          fill="#92400E"
                        >
                          U-MERDİVEN
                        </text>
                      </g>
                    );
                  })()}
                  {/* Front Landing Hall / Entrance Foyer inside Core */}
                  {(() => {
                    const lh = compiled.core.landingHallRectCm;
                    const x0 = planSvg.toX(lh.xCm);
                    const y0 = planSvg.toY(lh.yCm + lh.depthCm);
                    return (
                      <g>
                        <rect
                          x={x0}
                          y={y0}
                          width={lh.widthCm}
                          height={lh.depthCm}
                          fill="#FFFFFF"
                          stroke="#64748B"
                          strokeWidth="5"
                          strokeDasharray="10 6"
                        />
                        <text
                          x={x0 + lh.widthCm / 2}
                          y={y0 + lh.depthCm / 2 + 8}
                          textAnchor="middle"
                          fontSize="22"
                          fontFamily="monospace"
                          fontWeight="600"
                          fill="#475569"
                        >
                          KAT HOLÜ
                        </text>
                      </g>
                    );
                  })()}
                </g>

                {/* Interior Passable Doorways & Armored Entry Doors */}
                {compiled.typicalInteriorWalls.flatMap((iw) => {
                  const isVert = Math.abs(iw.x2Cm - iw.x1Cm) < 2;
                  const startPos = isVert ? Math.min(iw.y1Cm, iw.y2Cm) : Math.min(iw.x1Cm, iw.x2Cm);
                  return iw.doors.map((d) => {
                    const isArmored = d.kind === 'entry_armored';
                    const strokeColor = isArmored ? '#1E40AF' : '#B45309';
                    if (isVert) {
                      const dy0 = startPos + d.offsetCm;
                      const dy1 = dy0 + d.widthCm;
                      return (
                        <line
                          key={d.id}
                          x1={planSvg.toX(iw.x1Cm)}
                          y1={planSvg.toY(dy0)}
                          x2={planSvg.toX(iw.x1Cm)}
                          y2={planSvg.toY(dy1)}
                          stroke={strokeColor}
                          strokeWidth={isArmored ? '18' : '13'}
                        />
                      );
                    }
                    const dx0 = startPos + d.offsetCm;
                    const dx1 = dx0 + d.widthCm;
                    return (
                      <line
                        key={d.id}
                        x1={planSvg.toX(dx0)}
                        y1={planSvg.toY(iw.y1Cm)}
                        x2={planSvg.toX(dx1)}
                        y2={planSvg.toY(iw.y1Cm)}
                        stroke={strokeColor}
                        strokeWidth={isArmored ? '18' : '13'}
                      />
                    );
                  });
                })}

                {/* Blind Party Wall Indicators for Bitişik Nizam */}
                {metrics.blindPartyWalls.includes('left') && (
                  <g>
                    <line
                      x1={planSvg.toX(-16)}
                      y1={planSvg.toY(planSvg.D)}
                      x2={planSvg.toX(-16)}
                      y2={planSvg.toY(-planSvg.cant)}
                      stroke="#DC2626"
                      strokeWidth="12"
                      strokeDasharray="24 12"
                    />
                    <text
                      x={planSvg.toX(-52)}
                      y={planSvg.toY(planSvg.D * 0.45)}
                      textAnchor="middle"
                      fontSize="24"
                      fontFamily="monospace"
                      fontWeight="700"
                      fill="#DC2626"
                      transform={`rotate(-90 ${planSvg.toX(-52)} ${planSvg.toY(planSvg.D * 0.45)})`}
                    >
                      SAĞIR CEPHE (BİTİŞİK)
                    </text>
                  </g>
                )}
                {metrics.blindPartyWalls.includes('right') && (
                  <g>
                    <line
                      x1={planSvg.toX(planSvg.W + 16)}
                      y1={planSvg.toY(planSvg.D)}
                      x2={planSvg.toX(planSvg.W + 16)}
                      y2={planSvg.toY(-planSvg.cant)}
                      stroke="#DC2626"
                      strokeWidth="12"
                      strokeDasharray="24 12"
                    />
                    <text
                      x={planSvg.toX(planSvg.W + 64)}
                      y={planSvg.toY(planSvg.D * 0.45)}
                      textAnchor="middle"
                      fontSize="24"
                      fontFamily="monospace"
                      fontWeight="700"
                      fill="#DC2626"
                      transform={`rotate(90 ${planSvg.toX(planSvg.W + 64)} ${planSvg.toY(planSvg.D * 0.45)})`}
                    >
                      SAĞIR CEPHE (BİTİŞİK)
                    </text>
                  </g>
                )}

                {/* Open & French Balconies */}
                {showBalconiesAc &&
                  compiled.balconies.map((bal) => (
                    <g key={bal.id}>
                      <rect
                        x={planSvg.toX(bal.xCm)}
                        y={planSvg.toY(bal.yCm + bal.depthCm)}
                        width={bal.widthCm}
                        height={bal.depthCm}
                        fill={bal.kind === 'open_balcony' ? '#E0F2FE' : '#BAE6FD'}
                        stroke="#0284C7"
                        strokeWidth={bal.kind === 'open_balcony' ? '8' : '5'}
                      />
                      {bal.kind === 'open_balcony' && (
                        <text
                          x={planSvg.toX(bal.xCm + bal.widthCm / 2)}
                          y={planSvg.toY(bal.yCm + bal.depthCm / 2) + 8}
                          textAnchor="middle"
                          fontSize={Math.max(16, Math.min(24, Math.floor((bal.widthCm - 24) / 11)))}
                          fontFamily="sans-serif"
                          fontWeight="600"
                          fill="#0369A1"
                        >
                          BALKON ({((bal.widthCm * bal.depthCm) / 10000).toFixed(1)} m²)
                        </text>
                      )}
                    </g>
                  ))}

                {/* Concealed AC Louver Pockets */}
                {showBalconiesAc &&
                  compiled.acPockets.map((ac) => {
                    const isHorizontal = ac.facade === 'front' || ac.facade === 'back';
                    const rw = isHorizontal ? ac.widthCm : ac.depthCm;
                    const rd = isHorizontal ? ac.depthCm : ac.widthCm;
                    const rx =
                      ac.facade === 'right' ? ac.xCm - ac.depthCm : ac.xCm;
                    return (
                      <g key={ac.id}>
                        <rect
                          x={planSvg.toX(rx)}
                          y={planSvg.toY(ac.yCm + rd)}
                          width={rw}
                          height={rd}
                          fill="#334155"
                          stroke="#0F172A"
                          strokeWidth="4"
                        />
                        <text
                          x={planSvg.toX(rx + rw / 2)}
                          y={planSvg.toY(ac.yCm + rd / 2) + 6}
                          textAnchor="middle"
                          fontSize="18"
                          fontFamily="monospace"
                          fontWeight="700"
                          fill="#F8FAFC"
                        >
                          AC
                        </text>
                      </g>
                    );
                  })}

                {/* Reinforced Concrete Column Grid */}
                {compiled.columns.map((col) => (
                  <rect
                    key={col.id}
                    x={planSvg.toX(col.xCm - col.widthCm / 2)}
                    y={planSvg.toY(col.yCm + col.depthCm / 2)}
                    width={col.widthCm}
                    height={col.depthCm}
                    fill="#0F172A"
                  />
                ))}

                {/* Overall Plan Dimension Lines */}
                {showDimensions && (
                  <g fontFamily="monospace" fontSize="34" fontWeight="700" fill="#1E40AF">
                    <text x={planSvg.toX(planSvg.W / 2)} y={planSvg.vbH - 35} textAnchor="middle">
                      ÖN CEPHE (CADDE) · GENİŞLİK {(planSvg.W / 100).toFixed(2)} m · DERİNLİK{' '}
                      {((planSvg.D + planSvg.cant) / 100).toFixed(2)} m
                    </text>
                  </g>
                )}
              </svg>
            )}
          </div>
        </div>

        {/* Right: Parametric Controls / JSON / Blender 5.3 (.py) / Levels & AI Schema */}
        <div className="xl:col-span-5 border border-[#E4E7EC] rounded-xl overflow-hidden bg-white">
          <div className="px-3 pt-2.5 border-b border-[#E4E7EC] flex items-center gap-1 overflow-x-auto">
            {(
              [
                { id: 'controls', label: 'Bina Kurgusu', icon: SlidersHorizontal },
                { id: 'json', label: 'JSON', icon: Code2 },
                { id: 'python', label: 'Blender 5.3 (.py)', icon: FileCode2 },
                { id: 'levels', label: 'Katlar & Kamera', icon: Layers },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = rightTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRightTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-[#1E40AF] text-[#111318]'
                      : 'border-transparent text-[#64748B] hover:text-[#111318]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="p-4 space-y-4 max-h-[560px] overflow-y-auto">
            {rightTab === 'controls' && (
              <>
                {/* 1. Single-Apartment Vertical Building Configuration */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#111318]">
                    Tek Apartman Dikey Kurgusu
                  </label>
                  <div className="grid grid-cols-1 gap-1.5">
                    {(
                      ['basement_shop_normal', 'basement_normal', 'normal_only'] as ApartmentVerticalConfig[]
                    ).map((mode) => {
                      const info = APARTMENT_VERTICAL_CONFIG_LABELS[mode];
                      const active = cfg.buildingConfiguration === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => handleVerticalConfigChange(mode)}
                          className={`text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#EFF4FF] border-[#1E40AF] text-[#111318]'
                              : 'bg-white border-[#E4E7EC] text-[#525866] hover:border-[#CBD5E1]'
                          }`}
                        >
                          <p className="text-xs font-semibold text-[#111318]">{info.labelTr}</p>
                          <p className="text-[11px] text-[#64748B] mt-0.5 leading-snug">
                            {info.descTr}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Unit Type & Units Per Floor */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-[#111318]">Daire Tipi</span>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-[#F1F3F6] rounded-lg">
                      {(['2+1', '3+1', '4+1'] as ApartmentUnitType[]).map((ut) => (
                        <button
                          key={ut}
                          type="button"
                          onClick={() => applyInputUpdate((p) => ({ ...p, unitType: ut }))}
                          className={`py-1.5 text-xs font-mono font-semibold rounded-md transition-colors cursor-pointer ${
                            cfg.unitType === ut
                              ? 'bg-white text-[#111318] shadow-xs'
                              : 'text-[#525866] hover:text-[#111318]'
                          }`}
                        >
                          {ut}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-[#111318]">Kat Başına Daire</span>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-[#F1F3F6] rounded-lg">
                      {([1, 2, 4] as ApartmentUnitsPerFloor[]).map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => applyInputUpdate((p) => ({ ...p, unitsPerFloor: cnt }))}
                          className={`py-1.5 text-xs font-mono font-semibold rounded-md transition-colors cursor-pointer ${
                            cfg.unitsPerFloor === cnt
                              ? 'bg-white text-[#111318] shadow-xs'
                              : 'text-[#525866] hover:text-[#111318]'
                          }`}
                        >
                          {cnt} Daire
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 3. Numeric Architectural Dimensions */}
                <div className="grid grid-cols-3 gap-2.5">
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#525866] block">Normal Kat</span>
                    <input
                      type="number"
                      min={1}
                      max={14}
                      value={cfg.normalFloors}
                      onChange={(e) =>
                        applyInputUpdate((p) => ({
                          ...p,
                          normalFloors: Number(e.target.value) || 1,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-[#F8F9FA] border border-[#D8DCE3] rounded-md text-[#111318]"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="text-[11px] text-[#525866] block">
                      {cfg.buildingConfiguration === 'normal_only' ? 'Bodrum (Yok)' : 'Bodrum Kat'}
                    </span>
                    <input
                      type="number"
                      min={cfg.buildingConfiguration === 'normal_only' ? 0 : 1}
                      max={2}
                      disabled={cfg.buildingConfiguration === 'normal_only'}
                      value={cfg.basementFloors}
                      onChange={(e) =>
                        applyInputUpdate((p) => ({
                          ...p,
                          basementFloors: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-[#F8F9FA] border border-[#D8DCE3] rounded-md text-[#111318] disabled:opacity-50"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="text-[11px] text-[#525866] block">Kat Yük. (cm)</span>
                    <input
                      type="number"
                      min={275}
                      max={360}
                      step={5}
                      value={cfg.normalFloorHeightCm}
                      onChange={(e) =>
                        applyInputUpdate((p) => ({
                          ...p,
                          normalFloorHeightCm: Number(e.target.value) || 300,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-[#F8F9FA] border border-[#D8DCE3] rounded-md text-[#111318]"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="text-[11px] text-[#525866] block">
                      {metrics.hasGroundShops ? 'Dükkan Yük. (cm)' : 'Zemin Yük. (cm)'}
                    </span>
                    <input
                      type="number"
                      min={280}
                      max={560}
                      step={10}
                      value={cfg.groundFloorHeightCm}
                      onChange={(e) =>
                        applyInputUpdate((p) => ({
                          ...p,
                          groundFloorHeightCm: Number(e.target.value) || 320,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-[#F8F9FA] border border-[#D8DCE3] rounded-md text-[#111318]"
                    />
                  </label>

                  {metrics.hasGroundShops ? (
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#525866] block">Dükkan Adedi</span>
                      <input
                        type="number"
                        min={1}
                        max={4}
                        value={cfg.shopCount}
                        onChange={(e) =>
                          applyInputUpdate((p) => ({
                            ...p,
                            shopCount: Number(e.target.value) || 1,
                          }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-[#F8F9FA] border border-[#D8DCE3] rounded-md text-[#111318]"
                      />
                    </label>
                  ) : (
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#525866] block">Subasman (cm)</span>
                      <input
                        type="number"
                        min={0}
                        max={140}
                        step={10}
                        value={cfg.subasmanHeightCm}
                        onChange={(e) =>
                          applyInputUpdate((p) => ({
                            ...p,
                            subasmanHeightCm: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-[#F8F9FA] border border-[#D8DCE3] rounded-md text-[#111318]"
                      />
                    </label>
                  )}

                  <label className="space-y-1">
                    <span className="text-[11px] text-[#525866] block">Çıkma (cm)</span>
                    <input
                      type="number"
                      min={0}
                      max={160}
                      step={10}
                      value={cfg.cantileverDepthCm}
                      onChange={(e) =>
                        applyInputUpdate((p) => ({
                          ...p,
                          cantileverDepthCm: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-[#F8F9FA] border border-[#D8DCE3] rounded-md text-[#111318]"
                    />
                  </label>
                </div>

                {/* 4. Parcel Order, Lighting Mood, Facade Architectural Style & Railing */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <span className="text-[11px] font-medium text-[#525866] block">
                      Parsel Nizamı (Ayrık / Bitişik)
                    </span>
                    <select
                      value={cfg.parcelOrder}
                      onChange={(e) =>
                        applyInputUpdate((p) => ({
                          ...p,
                          parcelOrder: e.target.value as ApartmentParcelOrder,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-[#F8F9FA] border border-[#D8DCE3] rounded-md text-[#111318]"
                    >
                      {(Object.keys(APARTMENT_PARCEL_ORDER_LABELS) as ApartmentParcelOrder[]).map(
                        (po) => (
                          <option key={po} value={po}>
                            {APARTMENT_PARCEL_ORDER_LABELS[po].labelTr}
                          </option>
                        ),
                      )}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-[11px] font-medium text-[#525866] block">
                      Işık &amp; Atmosfer Modu
                    </span>
                    <select
                      value={cfg.lightingMood}
                      onChange={(e) => {
                        const mood = e.target.value as ApartmentLightingMood;
                        applyInputUpdate((p) => ({
                          ...p,
                          lightingMood: mood,
                          twilightInteriorGlow: mood === 'twilight_blue_hour',
                        }));
                      }}
                      className="w-full px-2.5 py-1.5 text-xs bg-[#F8F9FA] border border-[#D8DCE3] rounded-md text-[#111318]"
                    >
                      {(Object.keys(APARTMENT_LIGHTING_MOOD_LABELS) as ApartmentLightingMood[]).map(
                        (lm) => (
                          <option key={lm} value={lm}>
                            {APARTMENT_LIGHTING_MOOD_LABELS[lm].labelTr}
                          </option>
                        ),
                      )}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-[11px] font-medium text-[#525866] block">
                      Cephe Kompozit / Taş Stili
                    </span>
                    <select
                      value={cfg.facadeStyle}
                      onChange={(e) =>
                        applyInputUpdate((p) => ({
                          ...p,
                          facadeStyle: e.target.value as ApartmentFacadeStyleId,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-[#F8F9FA] border border-[#D8DCE3] rounded-md text-[#111318]"
                    >
                      {Object.values(APARTMENT_FACADE_PALETTES).map((pal) => (
                        <option key={pal.styleId} value={pal.styleId}>
                          {pal.labelTr}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-[11px] font-medium text-[#525866] block">
                      Balkon Korkuluk Tipi
                    </span>
                    <select
                      value={cfg.railingStyle}
                      onChange={(e) =>
                        applyInputUpdate((p) => ({
                          ...p,
                          railingStyle: e.target.value as ApartmentRailingStyle,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-[#F8F9FA] border border-[#D8DCE3] rounded-md text-[#111318]"
                    >
                      <option value="glass_aluminum">Şeffaf Lamine Cam + Alüminyum</option>
                      <option value="smoked_glass_black">Füme Cam + Mat Siyah Profil</option>
                      <option value="vertical_metal">Dikey Metal Korkuluk (Loft)</option>
                    </select>
                  </label>
                </div>

                {/* 5. Architectural Feature Toggles */}
                <div className="grid grid-cols-2 gap-2 pt-1 text-xs text-[#111318]">
                  {(
                    [
                      { key: 'hasOpenBalconies', label: 'Açık Balkonlar' },
                      { key: 'hasFrenchBalconies', label: 'Fransız Balkonlar' },
                      { key: 'hasAcPockets', label: 'Gizli Klima Cepleri' },
                      { key: 'hasEntranceCanopy', label: 'Bina Giriş Saçağı' },
                      { key: 'hasFacadeJointRhythm', label: '4 Cephe Derz Ritmi' },
                      { key: 'hasRoofPenthouseCore', label: 'Asansör Çatı Kulesi' },
                      { key: 'hasSetbackTopFloor', label: 'Çekme Teras Katı' },
                      { key: 'includeVideoCameraPath', label: '8sn Video Kamera Turu' },
                      { key: 'buildInteriorPartitions', label: 'İç Oda & Kapılar' },
                      { key: 'includeParkingRamp', label: 'Bodrum Otopark Rampası' },
                    ] as const
                  ).map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center gap-2 cursor-pointer select-none"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(cfg[item.key])}
                        disabled={
                          item.key === 'includeParkingRamp' &&
                          cfg.buildingConfiguration === 'normal_only'
                        }
                        onChange={(e) =>
                          applyInputUpdate((p) => ({ ...p, [item.key]: e.target.checked }))
                        }
                        className="rounded border-[#CBD5E1] text-[#1E40AF] disabled:opacity-40"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>

                {(compiled.autoHealed.length > 0 || compiled.diagnostics.length > 0) && (
                  <div className="p-2.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg space-y-1 text-[11px] text-[#92400E]">
                    {compiled.autoHealed.map((msg, i) => (
                      <p key={`h-${i}`}>• {msg}</p>
                    ))}
                    {compiled.diagnostics.map((d, i) => (
                      <p key={`d-${i}`}>• {d.messageTr}</p>
                    ))}
                  </div>
                )}
              </>
            )}

            {rightTab === 'json' && (
              <div className="space-y-2">
                <p className="text-xs text-[#525866]">
                  Yapay zekâdan gelen apartman JSON gövdesini buraya yapıştırabilirsiniz; 2D görünüş, kat planı ve Blender 5.3 betiği anlık güncellenir.
                </p>
                {jsonParseError && (
                  <p role="alert" className="text-xs font-medium text-red-700">
                    {jsonParseError}
                  </p>
                )}
                <textarea
                  value={jsonText}
                  onChange={(e) => handleJsonChange(e.target.value)}
                  rows={18}
                  spellCheck={false}
                  aria-label="Apartman JSON yapılandırması"
                  className="w-full p-3 text-xs font-mono bg-[#111318] text-[#E5E9F0] rounded-lg border border-[#334155] focus:outline-none focus:border-[#3B82F6]"
                />
              </div>
            )}

            {rightTab === 'python' && (
              <div className="space-y-3">
                <p className="text-xs text-[#525866]">
                  Blender 5.3 Scripting sekmesinde veya MCP <code className="font-mono text-[#111318]">execute_blender_code</code> içinde sıfır eklentiyle doğrudan çalışır ({blenderScript.length.toLocaleString('tr-TR')} bayt).
                </p>
                <pre className="text-[11px] font-mono leading-relaxed bg-[#111318] text-[#E5E9F0] p-3.5 rounded-lg overflow-x-auto max-h-[430px]">
                  <code>{blenderScript.slice(0, 6500)}\n# ... (toplam {blenderScript.split('\n').length} satır — İndir veya Kopyala ile tam betiği alın)</code>
                </pre>
              </div>
            )}

            {rightTab === 'levels' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-xs font-semibold text-[#111318] mb-2">
                    Kat Kotları &amp; Metraj Tablosu
                  </h3>
                  <div className="border border-[#E4E7EC] rounded-lg overflow-hidden">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-[#F8F9FA] text-[#525866] border-b border-[#E4E7EC]">
                        <tr>
                          <th className="py-2 px-2.5 font-medium">Kat</th>
                          <th className="py-2 px-2.5 font-medium text-right">Kot</th>
                          <th className="py-2 px-2.5 font-medium text-right">Yük.</th>
                          <th className="py-2 px-2.5 font-medium text-right">Brüt m²</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0F2F5] font-mono tabular-nums">
                        {[...compiled.levels].reverse().map((lv) => (
                          <tr key={lv.id}>
                            <td className="py-1.5 px-2.5 font-sans text-[#111318]">{lv.nameTr}</td>
                            <td className="py-1.5 px-2.5 text-right text-[#525866]">
                              {formatCotM(lv.elevationCm)} m
                            </td>
                            <td className="py-1.5 px-2.5 text-right text-[#525866]">
                              {(lv.floorToFloorHeightCm / 100).toFixed(2)} m
                            </td>
                            <td className="py-1.5 px-2.5 text-right text-[#111318] font-semibold">
                              {lv.grossAreaM2}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="p-3 bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#111318]">
                      Mekânsal Bütünlük &amp; Blondel Merdiven Denetimi
                    </span>
                    <span className="text-[11px] font-mono font-semibold text-emerald-700">
                      {compiled.spatialIntegrity.allChecksPassed ? 'GEÇTİ (0 Hata)' : 'UYARI'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#525866] font-mono tabular-nums">
                    Oda Çakışması: {compiled.spatialIntegrity.roomOverlapCount} · Çekirdek:{' '}
                    {compiled.spatialIntegrity.coreCollisionCount} · Sağır Cephe İhlali:{' '}
                    {compiled.spatialIntegrity.partyWallViolations} · Blondel 2R+T:{' '}
                    {compiled.spatialIntegrity.blondelSumCm} cm
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        'apt-furnish',
                        JSON.stringify(compiled.aiFurnishingManifest, null, 2),
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-[#111318] bg-white border border-[#D8DCE3] hover:bg-[#F1F3F6] rounded-md transition-colors cursor-pointer"
                  >
                    {copiedId === 'apt-furnish' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                        <span>AI Oda Koordinat Manifesti Kopyalandı</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>AI Mobilya Yerleşim Koordinatlarını Kopyala (JSON)</span>
                      </>
                    )}
                  </button>
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-[#111318] mb-2">
                    Otomatik 2-Nokta Mimari Kameralar ({compiled.cameras.length} Adet
                    {cfg.includeVideoCameraPath ? ' + 8sn Video Turu' : ''})
                  </h3>
                  <ul className="divide-y divide-[#F0F2F5] border border-[#E4E7EC] rounded-lg text-xs">
                    {compiled.cameras.map((cam) => (
                      <li key={cam.id} className="px-3 py-2 flex items-center justify-between gap-2">
                        <span className="text-[#111318] font-medium">{cam.labelTr}</span>
                        <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                          {cam.lensMm}mm · shiftY {cam.shiftY}
                        </span>
                      </li>
                    ))}
                    {cfg.includeVideoCameraPath && (
                      <li className="px-3 py-2 flex items-center justify-between gap-2 bg-[#EFF4FF]/60">
                        <span className="text-[#1E40AF] font-medium">
                          Cam_Video_Mimari_Tur (8sn · 240 Kare · 30fps)
                        </span>
                        <span className="font-mono text-[11px] text-[#1E40AF] tabular-nums">
                          28mm · TRACK_TO
                        </span>
                      </li>
                    )}
                  </ul>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
