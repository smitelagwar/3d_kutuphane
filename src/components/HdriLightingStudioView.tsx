import React, { useMemo, useState } from 'react';
import {
  Camera,
  Check,
  Code2,
  Compass,
  Copy,
  Download,
  ExternalLink,
  Film,
  RotateCcw,
  Search,
  Sun,
} from 'lucide-react';
import {
  DEFAULT_HDRI_RIG_CONFIG,
  HDRI_CATEGORIES,
  TURKISH_ARCH_HDRIS,
  filterHdriAssets,
  generateBlenderHdriLightingScript,
  resolvePolyHavenHdriUrls,
  type CameraAspectPreset,
  type CameraLensMm,
  type HdriEnvironmentAsset,
  type HdriFileFormat,
  type HdriLightingCategory,
  type HdriRenderRigConfig,
  type HdriResolution,
  type VideoMotionMode,
} from '../lib/hdriLightingLibrary';

interface HdriLightingStudioViewProps {
  onToast: (message: string) => void;
}

const ASPECT_PRESETS: Array<{ id: CameraAspectPreset; label: string; resLabel: string }> = [
  { id: '16:9', label: '16:9', resLabel: '3840×2160 4K' },
  { id: '4:5', label: '4:5', resLabel: '1600×2000 IG' },
  { id: '9:16', label: '9:16', resLabel: '1080×1920 Reels' },
  { id: '4:3', label: '4:3', resLabel: '2400×1800 Dergi' },
];

const LENS_OPTIONS: CameraLensMm[] = [24, 35, 50];

const MOTION_OPTIONS: Array<{ id: VideoMotionMode; label: string }> = [
  { id: 'still', label: 'Sabit Fotoğraf' },
  { id: 'slow_dolly', label: 'Yavaş Dolly' },
  { id: 'villa_orbit', label: 'Villa Yörünge Turu' },
];

const RESOLUTION_OPTIONS: HdriResolution[] = ['2k', '4k', '8k'];
const FORMAT_OPTIONS: HdriFileFormat[] = ['exr', 'hdr'];

const AGX_LOOKS: Array<{
  id: HdriRenderRigConfig['agxLook'];
  shortLabel: string;
}> = [
  { id: 'AgX - Medium High Contrast', shortLabel: 'Medium High' },
  { id: 'AgX - Punchy', shortLabel: 'Punchy' },
  { id: 'AgX - Base Contrast', shortLabel: 'Base' },
];

interface PublishPreset {
  id: string;
  name: string;
  subtitle: string;
  hdriId: string;
  patch: Partial<HdriRenderRigConfig>;
}

const PUBLISH_PRESETS: PublishPreset[] = [
  {
    id: 'preset-4k-villa-orbit',
    name: '4K Villa Dış Cephe Videosu',
    subtitle: 'Altın saat + 16:9 + 24mm + 180 kare yörünge',
    hdriId: 'hdri-venice-sunset',
    patch: {
      useNishitaPhysicalSky: false,
      aspectPreset: '16:9',
      lensMm: 24,
      videoMotion: 'villa_orbit',
      rotationDeg: 145,
      strength: 1.15,
    },
  },
  {
    id: 'preset-reels-walkthrough',
    name: 'Reels / Shorts 9:16 İç Mekan Tur',
    subtitle: 'Yumuşak bulutlu + 9:16 dikey + 24mm dolly',
    hdriId: 'hdri-overcast-soil-puresky',
    patch: {
      useNishitaPhysicalSky: false,
      aspectPreset: '9:16',
      lensMm: 24,
      videoMotion: 'slow_dolly',
      rotationDeg: 25,
      strength: 1.35,
    },
  },
  {
    id: 'preset-ig-blue-hour',
    name: 'Mavi Saat (Blue Hour) Villa Portre',
    subtitle: 'Alacakaranlık + 4:5 Instagram + 35mm sabit',
    hdriId: 'hdri-kloppenheim-07-puresky',
    patch: {
      useNishitaPhysicalSky: false,
      aspectPreset: '4:5',
      lensMm: 35,
      videoMotion: 'still',
      rotationDeg: 45,
      strength: 0.75,
    },
  },
  {
    id: 'preset-nishita-bodrum',
    name: 'Bodrum Güneş Etüdü (Nishita Gök)',
    subtitle: 'Fiziksel güneş + 4:3 dergi + keskin gölge',
    hdriId: 'hdri-kloofendal-48d-puresky',
    patch: {
      useNishitaPhysicalSky: true,
      nishitaElevationDeg: 34,
      nishitaAirDensity: 1.15,
      aspectPreset: '4:3',
      lensMm: 24,
      videoMotion: 'still',
      rotationDeg: 52,
      strength: 1.0,
    },
  },
];

function downloadPyFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/x-python;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const HdriThumbImage: React.FC<{ hdri: HdriEnvironmentAsset }> = ({ hdri }) => {
  const [failed, setFailed] = useState(false);
  const urls = useMemo(() => resolvePolyHavenHdriUrls(hdri.polyHavenId, '2k', 'hdr'), [hdri.polyHavenId]);

  if (failed) {
    return (
      <div
        className="w-full h-full flex items-center justify-center text-[11px] font-medium text-white/90"
        style={{
          background:
            hdri.colorTempKelvin > 6500
              ? 'linear-gradient(180deg, #0F172A 0%, #1E3A8A 65%, #1E293B 100%)'
              : hdri.colorTempKelvin < 4500
                ? 'linear-gradient(180deg, #3B2848 0%, #C26A3E 62%, #2B2420 100%)'
                : 'linear-gradient(180deg, #3B82F6 0%, #93C5FD 62%, #64748B 100%)',
        }}
      >
        <span>{hdri.colorTempKelvin}K · {hdri.dynamicRangeEv} EV</span>
      </div>
    );
  }

  return (
    <img
      src={urls.thumbnailUrl}
      alt={`${hdri.name} 360° HDRI panorama önizlemesi`}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
    />
  );
};

export const HdriLightingStudioView: React.FC<HdriLightingStudioViewProps> = ({ onToast }) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<HdriLightingCategory | 'Tümü'>('Tümü');
  const [activeHdriId, setActiveHdriId] = useState<string>(TURKISH_ARCH_HDRIS[0].id);
  const [config, setConfig] = useState<HdriRenderRigConfig>({
    ...DEFAULT_HDRI_RIG_CONFIG,
    rotationDeg: TURKISH_ARCH_HDRIS[0].recommendedRotationDeg,
    strength: TURKISH_ARCH_HDRIS[0].recommendedStrength,
  });
  const [showCodePreview, setShowCodePreview] = useState(false);
  const [copied, setCopied] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const activeHdri = useMemo(
    () => TURKISH_ARCH_HDRIS.find((h) => h.id === activeHdriId) ?? TURKISH_ARCH_HDRIS[0],
    [activeHdriId],
  );

  const filteredHdris = useMemo(
    () => filterHdriAssets(TURKISH_ARCH_HDRIS, query, category),
    [query, category],
  );

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const h of TURKISH_ARCH_HDRIS) {
      map.set(h.category, (map.get(h.category) ?? 0) + 1);
    }
    return map;
  }, []);

  const activeUrls = useMemo(
    () => resolvePolyHavenHdriUrls(activeHdri.polyHavenId, config.resolution, config.format),
    [activeHdri.polyHavenId, config.resolution, config.format],
  );

  const generatedScript = useMemo(
    () => generateBlenderHdriLightingScript(activeHdri, config),
    [activeHdri, config],
  );

  const activeAspectInfo = useMemo(
    () => ASPECT_PRESETS.find((p) => p.id === config.aspectPreset) ?? ASPECT_PRESETS[0],
    [config.aspectPreset],
  );

  const handleSelectHdri = (hdri: HdriEnvironmentAsset) => {
    setActiveHdriId(hdri.id);
    setHeroImgFailed(false);
    setConfig((prev) => ({
      ...prev,
      useNishitaPhysicalSky: false,
      rotationDeg: hdri.recommendedRotationDeg,
      strength: hdri.recommendedStrength,
    }));
  };

  const handleSelectCategory = (nextCategory: HdriLightingCategory | 'Tümü') => {
    setCategory(nextCategory);
    if (nextCategory !== 'Tümü' && activeHdri.category !== nextCategory) {
      const firstInCategory = TURKISH_ARCH_HDRIS.find((h) => h.category === nextCategory);
      if (firstInCategory) {
        handleSelectHdri(firstInCategory);
      }
    }
  };

  const handleApplyPublishPreset = (preset: PublishPreset) => {
    setCategory('Tümü');
    setActiveHdriId(preset.hdriId);
    setHeroImgFailed(false);
    setConfig((prev) => ({
      ...prev,
      ...preset.patch,
    }));
    onToast(`"${preset.name}" stüdyo ayarı yüklendi.`);
  };

  const handleDownloadPy = () => {
    const modeTag = config.useNishitaPhysicalSky ? 'nishita_sky' : activeHdri.polyHavenId;
    downloadPyFile(
      `mimarkatalog_isik_${modeTag}_${config.aspectPreset.replace(':', 'x')}.py`,
      generatedScript,
    );
    onToast('Blender 5.3 HDRI, AgX ve Shift-Lens kamera scripti indirildi.');
  };

  const handleCopyPy = async () => {
    try {
      await navigator.clipboard.writeText(generatedScript);
      setCopied(true);
      onToast('Blender 5.3 ışık & kamera Python kodu panoya kopyalandı.');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onToast('Pano erişimi engellendi; doğrudan .py dosyasını indirebilirsiniz.');
    }
  };

  // Compute aspect-ratio viewfinder box dimensions inside the preview stage
  const viewfinderClass =
    config.aspectPreset === '9:16'
      ? 'w-[140px] h-[248px]'
      : config.aspectPreset === '4:5'
        ? 'w-[196px] h-[245px]'
        : config.aspectPreset === '4:3'
          ? 'w-[288px] h-[216px]'
          : 'w-[340px] h-[192px]';

  // Visual horizontal panorama shift representing Z-rotation
  const panPercent = Math.round(((config.rotationDeg % 360) / 360) * 100);

  return (
    <div className="flex flex-col lg:flex-row gap-6 items-start">
      {/* LEFT SIDEBAR: Lighting Categories & Ready Publish Presets */}
      <aside className="w-full lg:w-[248px] shrink-0 space-y-6">
        <div>
          <h2 className="text-[12px] font-semibold text-[#09090B] mb-2 px-2">
            Mimari Işık Atmosferleri
          </h2>
          <nav aria-label="HDRI ışık kategorileri" className="space-y-0.5">
            <button
              type="button"
              onClick={() => handleSelectCategory('Tümü')}
              aria-pressed={category === 'Tümü'}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 text-[13px] rounded-md transition-colors cursor-pointer ${
                category === 'Tümü'
                  ? 'bg-[#09090B] text-white font-medium'
                  : 'text-[#3F3F46] hover:bg-[#F4F4F5] hover:text-[#09090B]'
              }`}
            >
              <span className="truncate">Tüm HDRI Gökyüzleri</span>
              <span className="text-[11px] font-mono tabular-nums opacity-75">
                {TURKISH_ARCH_HDRIS.length}
              </span>
            </button>

            {HDRI_CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleSelectCategory(cat)}
                  aria-pressed={active}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 text-[13px] rounded-md transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#09090B] text-white font-medium'
                      : 'text-[#3F3F46] hover:bg-[#F4F4F5] hover:text-[#09090B]'
                  }`}
                >
                  <span className="truncate">{cat}</span>
                  <span className="text-[11px] font-mono tabular-nums opacity-75">
                    {categoryCounts.get(cat) ?? 0}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="h-px bg-[#E5E7EB]" />

        {/* Ready Video / Social / Editorial Presets */}
        <div>
          <p className="text-[12px] font-semibold text-[#09090B] mb-2 px-2">
            Hazır Yayın & Video Şablonları
          </p>
          <div className="space-y-2">
            {PUBLISH_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleApplyPublishPreset(preset)}
                className="w-full text-left p-2.5 bg-white hover:bg-[#F4F4F5] border border-[#E5E7EB] rounded-lg transition-colors cursor-pointer"
              >
                <div className="text-xs font-semibold text-[#09090B] leading-snug">
                  {preset.name}
                </div>
                <p className="text-[11px] text-[#71717A] leading-snug mt-0.5">
                  {preset.subtitle}
                </p>
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* MAIN WORKSPACE: Panorama + Camera Viewfinder Stage & 24-HDRI Gallery */}
      <div className="flex-1 min-w-0 space-y-8">
        {/* Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-[#E5E7EB] pb-4">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#09090B] text-balance">
              HDRI Gökyüzü, Mimari Işık & Video Kamera Stüdyosu
            </h1>
            <p className="text-[13px] text-[#52525B] mt-1">
              Villa dış cephe, iç mekan fotoğraf ve 4K/Reels tur videoları için 24 canlı CC0
              HDRI, Çoklu Saçılımlı (Multiple Scattering) fiziksel gökyüzü, AgX ve 2-Nokta
              Perspektif Shift-Lens Blender 5.3 rigi.
            </p>
          </div>
          <div className="text-xs text-[#52525B] font-mono tabular-nums whitespace-nowrap shrink-0 sm:mt-1.5">
            24 CC0 HDRI · Blender 5.3 · AgX · Shift-Lens
          </div>
        </div>

        {/* 12-COLUMN LIVE LIGHTING & CAMERA INSPECTOR */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
          {/* Left 7 Cols: Equirectangular Panorama + Sun Compass + Camera Viewfinder */}
          <div className="xl:col-span-7 flex flex-col bg-[#09090B] rounded-lg border border-[#27272A] overflow-hidden">
            {/* Stage Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-white/10 text-xs text-white/90">
              <div className="inline-flex items-center gap-2 min-w-0">
                <Sun className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" aria-hidden="true" />
                <span className="font-medium truncate">
                  {config.useNishitaPhysicalSky
                    ? `Nishita Fiziksel Gökyüzü (${config.nishitaElevationDeg}° Güneş)`
                    : activeHdri.name}
                </span>
              </div>
              <div className="inline-flex items-center gap-3 font-mono text-[11px] text-white/75 tabular-nums whitespace-nowrap">
                <span>{activeHdri.dynamicRangeEv} EV</span>
                <span>{activeHdri.colorTempKelvin}K</span>
                <span>Z: {config.rotationDeg}°</span>
              </div>
            </div>

            {/* Interactive Panorama & Viewfinder Canvas */}
            <div className="relative flex-1 min-h-[340px] sm:min-h-[390px] overflow-hidden flex items-center justify-center select-none">
              {config.useNishitaPhysicalSky ? (
                <div
                  className="absolute inset-0 transition-all duration-300"
                  style={{
                    background:
                      config.nishitaElevationDeg < 12
                        ? 'linear-gradient(180deg, #1E293B 0%, #6D3B47 45%, #F59E0B 78%, #27272A 100%)'
                        : config.nishitaElevationDeg < 28
                          ? 'linear-gradient(180deg, #1D4ED8 0%, #60A5FA 52%, #FDE68A 80%, #3F3F46 100%)'
                          : 'linear-gradient(180deg, #0369A1 0%, #38BDF8 55%, #E0F2FE 78%, #52525B 100%)',
                  }}
                />
              ) : !heroImgFailed ? (
                <img
                  src={activeUrls.previewImageUrl}
                  alt={`${activeHdri.name} 360 derece equirectangular panorama`}
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="absolute inset-0 w-full h-full object-cover transition-[object-position,filter] duration-200"
                  style={{
                    objectPosition: `${panPercent}% 50%`,
                    filter: `brightness(${Math.min(1.45, Math.max(0.55, config.strength))})`,
                  }}
                />
              ) : (
                <div
                  className="absolute inset-0"
                  style={{
                    background: 'linear-gradient(180deg, #1E3A8A 0%, #60A5FA 65%, #334155 100%)',
                  }}
                />
              )}

              {/* Subtle edge vignette for legibility */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-black/35 pointer-events-none" />

              {/* Aspect-Ratio Shift-Lens Camera Viewfinder Overlay */}
              <div
                className={`relative z-10 border border-white/80 rounded-xs transition-all duration-200 pointer-events-none ${viewfinderClass}`}
              >
                {/* Rule of thirds hairlines */}
                <div className="absolute inset-x-0 top-1/3 h-px bg-white/25" />
                <div className="absolute inset-x-0 top-2/3 h-px bg-white/25" />
                <div className="absolute inset-y-0 left-1/3 w-px bg-white/25" />
                <div className="absolute inset-y-0 left-2/3 w-px bg-white/25" />

                {/* Top-left viewfinder readout */}
                <div className="absolute top-2 left-2.5 text-[10px] font-mono text-white/95 bg-black/55 px-1.5 py-0.5 rounded-xs tabular-nums">
                  {config.lensMm}mm · {config.aspectPreset} · 2-Nokta Shift
                </div>

                {/* Bottom-right motion readout */}
                <div className="absolute bottom-2 right-2.5 text-[10px] font-mono text-white/95 bg-black/55 px-1.5 py-0.5 rounded-xs tabular-nums">
                  {config.videoMotion === 'still'
                    ? 'STILL · 256 SPP'
                    : `${config.videoMotion === 'slow_dolly' ? 'DOLLY' : 'ORBIT'} · ${config.videoFrames}f @ 30fps`}
                </div>
              </div>

              {/* Sun Azimuth Compass Dial (Top Right) */}
              <div
                aria-label={`Güneş yönü pusulası ${config.rotationDeg} derece`}
                className="absolute top-3.5 right-3.5 z-10 w-16 h-16 rounded-full bg-black/60 border border-white/25 flex items-center justify-center"
              >
                <Compass className="w-4 h-4 text-white/40" aria-hidden="true" />
                <div
                  className="absolute inset-1.5 transition-transform duration-150"
                  style={{ transform: `rotate(${config.rotationDeg}deg)` }}
                >
                  <span className="block w-2.5 h-2.5 rounded-full bg-[#FBBF24] mx-auto shadow-sm" />
                </div>
                <span className="absolute -bottom-5 text-[10px] font-mono text-white/85 tabular-nums">
                  {config.rotationDeg}°
                </span>
              </div>

              {/* Bottom Stage Readout Bar */}
              <div className="absolute bottom-3 inset-x-4 z-10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/90">
                <span className="font-mono tabular-nums">{activeAspectInfo.resLabel}</span>
                <span className="text-white/75 truncate">
                  İdeal Kullanım: {activeHdri.bestFor.join(' · ')}
                </span>
              </div>
            </div>
          </div>

          {/* Right 5 Cols: Lighting, Camera & Video Configurator */}
          <div className="xl:col-span-5 bg-white border border-[#E5E7EB] rounded-lg p-5 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              {/* Sky Source Segmented Switch */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-semibold text-[#09090B]">
                    Işık & Gökyüzü Altyapısı
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setConfig({
                        ...DEFAULT_HDRI_RIG_CONFIG,
                        rotationDeg: activeHdri.recommendedRotationDeg,
                        strength: activeHdri.recommendedStrength,
                      })
                    }
                    className="inline-flex items-center gap-1 text-[11px] text-[#52525B] hover:text-[#09090B] cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    Varsayılan
                  </button>
                </div>

                <div
                  role="group"
                  aria-label="Gökyüzü ışık modu"
                  className="grid grid-cols-2 p-0.5 bg-[#F4F4F5] rounded-md"
                >
                  <button
                    type="button"
                    onClick={() => setConfig((p) => ({ ...p, useNishitaPhysicalSky: false }))}
                    aria-pressed={!config.useNishitaPhysicalSky}
                    className={`py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                      !config.useNishitaPhysicalSky
                        ? 'bg-white text-[#09090B] shadow-2xs'
                        : 'text-[#52525B] hover:text-[#09090B]'
                    }`}
                  >
                    CC0 HDRI 360°
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfig((p) => ({ ...p, useNishitaPhysicalSky: true }))}
                    aria-pressed={config.useNishitaPhysicalSky}
                    className={`py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                      config.useNishitaPhysicalSky
                        ? 'bg-white text-[#09090B] shadow-2xs'
                        : 'text-[#52525B] hover:text-[#09090B]'
                    }`}
                  >
                    Nishita Fiziksel Gök
                  </button>
                </div>

                <p className="text-xs text-[#52525B] mt-2 leading-relaxed">
                  {activeHdri.architecturalNote}
                </p>
              </div>

              {/* Sun Rotation & Strength Sliders */}
              <div className="grid grid-cols-2 gap-3 pt-1 border-t border-[#E5E7EB]">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <label htmlFor="hdri-rotation" className="text-[#3F3F46]">
                      Güneş Yönü (Z)
                    </label>
                    <span className="font-mono tabular-nums text-[#09090B]">
                      {config.rotationDeg}°
                    </span>
                  </div>
                  <input
                    id="hdri-rotation"
                    type="range"
                    min={0}
                    max={360}
                    step={5}
                    value={config.rotationDeg}
                    onChange={(e) =>
                      setConfig((p) => ({ ...p, rotationDeg: Number(e.target.value) }))
                    }
                    className="w-full accent-[#09090B] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <label htmlFor="hdri-strength" className="text-[#3F3F46]">
                      Işık Şiddeti
                    </label>
                    <span className="font-mono tabular-nums text-[#09090B]">
                      {config.strength.toFixed(2)}
                    </span>
                  </div>
                  <input
                    id="hdri-strength"
                    type="range"
                    min={0.3}
                    max={2.4}
                    step={0.05}
                    value={config.strength}
                    onChange={(e) =>
                      setConfig((p) => ({ ...p, strength: Number(e.target.value) }))
                    }
                    className="w-full accent-[#09090B] cursor-pointer"
                  />
                </div>
              </div>

              {/* Conditional Nishita vs HDRI File Settings */}
              {config.useNishitaPhysicalSky ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <label htmlFor="nishita-elev" className="text-[#3F3F46]">
                        Güneş Yüksekliği
                      </label>
                      <span className="font-mono tabular-nums text-[#09090B]">
                        {config.nishitaElevationDeg}°
                      </span>
                    </div>
                    <input
                      id="nishita-elev"
                      type="range"
                      min={2}
                      max={75}
                      step={1}
                      value={config.nishitaElevationDeg}
                      onChange={(e) =>
                        setConfig((p) => ({ ...p, nishitaElevationDeg: Number(e.target.value) }))
                      }
                      className="w-full accent-[#09090B] cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <label htmlFor="nishita-air" className="text-[#3F3F46]">
                        Hava Yoğunluğu
                      </label>
                      <span className="font-mono tabular-nums text-[#09090B]">
                        {config.nishitaAirDensity.toFixed(1)}
                      </span>
                    </div>
                    <input
                      id="nishita-air"
                      type="range"
                      min={0.5}
                      max={3.0}
                      step={0.1}
                      value={config.nishitaAirDensity}
                      onChange={(e) =>
                        setConfig((p) => ({ ...p, nishitaAirDensity: Number(e.target.value) }))
                      }
                      className="w-full accent-[#09090B] cursor-pointer"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[#3F3F46]">HDRI Dosya Çözünürlüğü</span>
                    <div className="flex items-center gap-1.5">
                      <div className="inline-flex p-0.5 bg-[#F4F4F5] rounded-md">
                        {RESOLUTION_OPTIONS.map((res) => (
                          <button
                            key={res}
                            type="button"
                            onClick={() => setConfig((p) => ({ ...p, resolution: res }))}
                            aria-pressed={config.resolution === res}
                            className={`px-2 py-0.5 text-[11px] font-mono uppercase rounded cursor-pointer ${
                              config.resolution === res
                                ? 'bg-white text-[#09090B] font-medium shadow-2xs'
                                : 'text-[#52525B]'
                            }`}
                          >
                            {res}
                          </button>
                        ))}
                      </div>
                      <div className="inline-flex p-0.5 bg-[#F4F4F5] rounded-md">
                        {FORMAT_OPTIONS.map((fmt) => (
                          <button
                            key={fmt}
                            type="button"
                            onClick={() => setConfig((p) => ({ ...p, format: fmt }))}
                            aria-pressed={config.format === fmt}
                            className={`px-2 py-0.5 text-[11px] font-mono uppercase rounded cursor-pointer ${
                              config.format === fmt
                                ? 'bg-white text-[#09090B] font-medium shadow-2xs'
                                : 'text-[#52525B]'
                            }`}
                          >
                            {fmt}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#52525B]">
                    <span className="text-[#71717A]">Doğrudan HDRI İndir:</span>
                    <a
                      href={activeUrls.exr4kUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 text-[#2563EB] hover:underline"
                    >
                      4K .EXR <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                    </a>
                    <a
                      href={activeUrls.hdr2kUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 text-[#2563EB] hover:underline"
                    >
                      2K .HDR <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              )}

              {/* Architectural Camera & Video Section */}
              <div className="space-y-2.5 pt-2 border-t border-[#E5E7EB]">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#09090B]">
                    <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                    Kadraj & 2-Nokta Shift-Lens
                  </span>
                  <div className="inline-flex p-0.5 bg-[#F4F4F5] rounded-md">
                    {LENS_OPTIONS.map((mm) => (
                      <button
                        key={mm}
                        type="button"
                        onClick={() => setConfig((p) => ({ ...p, lensMm: mm }))}
                        aria-pressed={config.lensMm === mm}
                        className={`px-2 py-0.5 text-[11px] font-mono rounded cursor-pointer ${
                          config.lensMm === mm
                            ? 'bg-white text-[#09090B] font-medium shadow-2xs'
                            : 'text-[#52525B]'
                        }`}
                      >
                        {mm}mm
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {ASPECT_PRESETS.map((ap) => {
                    const active = config.aspectPreset === ap.id;
                    return (
                      <button
                        key={ap.id}
                        type="button"
                        onClick={() => setConfig((p) => ({ ...p, aspectPreset: ap.id }))}
                        aria-pressed={active}
                        className={`py-1.5 px-2 text-center rounded border transition-colors cursor-pointer ${
                          active
                            ? 'border-[#09090B] bg-[#09090B] text-white'
                            : 'border-[#E5E7EB] text-[#3F3F46] hover:border-[#A1A1AA]'
                        }`}
                      >
                        <div className="text-xs font-mono font-semibold">{ap.label}</div>
                      </button>
                    );
                  })}
                </div>

                {/* Video Camera Motion */}
                <div>
                  <span className="inline-flex items-center gap-1.5 text-xs text-[#3F3F46] mb-1.5">
                    <Film className="w-3.5 h-3.5" aria-hidden="true" />
                    Yayın & Video Kamera Hareketi (30 fps)
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {MOTION_OPTIONS.map((mo) => {
                      const active = config.videoMotion === mo.id;
                      return (
                        <button
                          key={mo.id}
                          type="button"
                          onClick={() => setConfig((p) => ({ ...p, videoMotion: mo.id }))}
                          aria-pressed={active}
                          className={`py-1.5 px-2 text-[11px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]'
                              : 'border-[#E5E7EB] text-[#52525B] hover:border-[#A1A1AA]'
                          }`}
                        >
                          {mo.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* AgX Color Look + Checkboxes */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-xs text-[#3F3F46]">AgX Renk</span>
                  <div className="inline-flex p-0.5 bg-[#F4F4F5] rounded-md">
                    {AGX_LOOKS.map((lk) => (
                      <button
                        key={lk.id}
                        type="button"
                        onClick={() => setConfig((p) => ({ ...p, agxLook: lk.id }))}
                        aria-pressed={config.agxLook === lk.id}
                        className={`px-2 py-0.5 text-[11px] rounded cursor-pointer whitespace-nowrap ${
                          config.agxLook === lk.id
                            ? 'bg-white text-[#09090B] font-medium shadow-2xs'
                            : 'text-[#52525B]'
                        }`}
                      >
                        {lk.shortLabel}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs text-[#3F3F46]">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.cameraVisibleBackground}
                      onChange={(e) =>
                        setConfig((p) => ({ ...p, cameraVisibleBackground: e.target.checked }))
                      }
                      className="accent-[#09090B]"
                    />
                    <span>Kamerada gökyüzünü göster</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.enableDenoise}
                      onChange={(e) =>
                        setConfig((p) => ({ ...p, enableDenoise: e.target.checked }))
                      }
                      className="accent-[#09090B]"
                    />
                    <span>OpenImageDenoise</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Footer Tip & Export Buttons */}
            <div className="space-y-2.5 pt-2 border-t border-[#E5E7EB]">
              <p className="text-[11px] text-[#52525B] leading-snug">
                <strong className="font-medium text-[#09090B]">Işık İpucu:</strong>{' '}
                {activeHdri.blenderLightingTip}
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPy}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 px-4 text-xs font-medium text-white bg-[#09090B] hover:bg-[#1D4ED8] rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Blender .py Işık & Kamera İndir</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyPy}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-medium text-[#09090B] bg-white hover:bg-[#F4F4F5] border border-[#E5E7EB] rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#16A34A]" aria-hidden="true" />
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

              <button
                type="button"
                onClick={() => setShowCodePreview((v) => !v)}
                aria-expanded={showCodePreview}
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#52525B] hover:text-[#09090B] cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {showCodePreview
                    ? 'Blender ışık & kamera kodunu gizle'
                    : 'Blender Python ışık & kamera kodunu incele'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Expandable Python Code Preview */}
        {showCodePreview && (
          <div className="bg-[#09090B] text-[#E4E4E7] rounded-lg border border-[#27272A] overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2 border-b border-[#27272A] text-xs">
              <span className="font-mono text-[#A1A1AA]">
                mimarkatalog_isik_{config.useNishitaPhysicalSky ? 'nishita_sky' : activeHdri.polyHavenId}.py
              </span>
              <button
                type="button"
                onClick={handleCopyPy}
                className="text-xs text-white hover:text-[#93C5FD] cursor-pointer"
              >
                Kopyala
              </button>
            </div>
            <pre className="p-4 text-[11px] font-mono leading-relaxed overflow-x-auto max-h-80">
              <code>{generatedScript}</code>
            </pre>
          </div>
        )}

        {/* SEARCHABLE 4-COLUMN 24-HDRI GALLERY */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search
                className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor="hdri-search-input" className="sr-only">
                HDRI gökyüzü ara
              </label>
              <input
                id="hdri-search-input"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ara: altın saat, mavi saat, bulutlu, bodrum, penthouse, stüdyo..."
                className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-[#E5E7EB] rounded-md text-[#09090B] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#09090B]"
              />
            </div>

            <div className="flex items-center gap-3 text-xs text-[#52525B] font-mono tabular-nums">
              {(category !== 'Tümü' || query) && (
                <button
                  type="button"
                  onClick={() => {
                    setCategory('Tümü');
                    setQuery('');
                  }}
                  className="font-sans text-xs text-[#2563EB] hover:underline cursor-pointer"
                >
                  Filtreyi temizle
                </button>
              )}
              <span>
                {filteredHdris.length} / {TURKISH_ARCH_HDRIS.length} HDRI
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredHdris.map((hdri) => {
              const isActive = hdri.id === activeHdri.id && !config.useNishitaPhysicalSky;
              return (
                <article
                  key={hdri.id}
                  className={`group bg-white rounded-lg border transition-colors overflow-hidden flex flex-col ${
                    isActive
                      ? 'border-[#09090B] ring-1 ring-[#09090B]'
                      : 'border-[#E5E7EB] hover:border-[#A1A1AA]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectHdri(hdri)}
                    aria-label={`${hdri.name} HDRI atmosferini seç`}
                    className="relative aspect-[16/9] bg-[#18181B] overflow-hidden block w-full cursor-pointer"
                  >
                    <HdriThumbImage hdri={hdri} />
                  </button>

                  <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <button
                        type="button"
                        onClick={() => handleSelectHdri(hdri)}
                        className="text-left text-[13px] font-semibold text-[#09090B] hover:text-[#2563EB] leading-snug line-clamp-1 cursor-pointer"
                      >
                        {hdri.name}
                      </button>
                      <p className="text-[11px] text-[#71717A] line-clamp-1 mt-0.5">
                        {hdri.turkishSubtitle}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F4F4F5] text-[11px] text-[#52525B]">
                      <span className="truncate">{hdri.category}</span>
                      <span className="font-mono tabular-nums shrink-0 text-[#71717A]">
                        {hdri.dynamicRangeEv} EV · {hdri.colorTempKelvin}K
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
