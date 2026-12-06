import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Package,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_PBR_TUNING,
  PBR_CATEGORIES,
  PRESET_TURKISH_PALETTES,
  TURKISH_BRAND_QUARRY_GROUPS,
  TURKISH_PBR_MATERIALS,
  filterPbrMaterials,
  generateBatchPbrLibraryScript,
  generateBlenderPbrShaderScript,
  resolvePolyHavenMapUrls,
  type ArchitecturalMaterialPalette,
  type PbrFilterState,
  type PbrMaterialAsset,
  type PbrResolution,
  type PbrSourceKind,
  type PbrTuningState,
} from '../lib/pbrMaterialLibrary';
import {
  buildProceduralExportMaps,
  buildProceduralMaterialReadme,
  canvasToPngBytes,
  getProceduralSwatchDataUrl,
} from '../lib/pbrProceduralCanvas';
import { buildZipArchive, utf8ToBytes } from '../lib/zipBuilder';
import { TURKISH_ARCH_HDRIS } from '../lib/hdriLightingLibrary';
import { ThreePbrMaterialViewport } from './ThreePbrMaterialViewport';
import { HdriLightingStudioView } from './HdriLightingStudioView';

interface PbrMaterialLibraryViewProps {
  onToast: (message: string) => void;
  initialTab?: 'pbr' | 'hdri';
  initialMaterialId?: string;
}

const TINT_PRESETS: Array<{ label: string; hex: string }> = [
  { label: 'Nötr', hex: '#FFFFFF' },
  { label: 'Kaşmir', hex: '#EAE0D2' },
  { label: 'Bal Meşe', hex: '#E4C295' },
  { label: 'Sıcak Kum', hex: '#D8C5AF' },
  { label: 'Adaçayı', hex: '#C6D1C3' },
  { label: 'Füme Gri', hex: '#9EA4AD' },
];

const RESOLUTIONS: PbrResolution[] = ['1k', '2k', '4k'];

function downloadTextFile(filename: string, content: string) {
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

function downloadBinaryFile(filename: string, bytes: Uint8Array, mimeType: string) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

interface MaterialSwatchThumbProps {
  material: PbrMaterialAsset;
}

const MaterialSwatchThumb: React.FC<MaterialSwatchThumbProps> = ({ material }) => {
  const [imgFailed, setImgFailed] = useState(false);

  const src = useMemo(() => {
    if (material.sourceKind === 'polyhaven-cc0' && material.polyHaven) {
      return resolvePolyHavenMapUrls(material.polyHaven, '1k').thumbnailUrl;
    }
    return getProceduralSwatchDataUrl(material);
  }, [material]);

  if (imgFailed || !src) {
    return (
      <div
        className="w-full h-full flex items-center justify-center"
        style={{
          background: `radial-gradient(circle at 35% 30%, ${material.baseHex}, ${material.secondaryHex})`,
        }}
      >
        <span className="text-[11px] font-medium text-white/90 bg-black/35 px-2 py-0.5 rounded">
          {material.category}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`${material.name} PBR doku önizlemesi`}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
    />
  );
};

export const PbrMaterialLibraryView: React.FC<PbrMaterialLibraryViewProps> = ({
  onToast,
  initialTab = 'pbr',
  initialMaterialId,
}) => {
  const [workspaceMode, setWorkspaceMode] = useState<'pbr' | 'hdri'>(initialTab);
  const [filters, setFilters] = useState<PbrFilterState>({
    query: '',
    category: 'Tümü',
    source: 'all',
    brandGroupId: 'all',
  });
  const [activeMaterialId, setActiveMaterialId] = useState<string>(
    initialMaterialId && TURKISH_PBR_MATERIALS.some((m) => m.id === initialMaterialId)
      ? initialMaterialId
      : TURKISH_PBR_MATERIALS[0].id,
  );

  useEffect(() => {
    if (
      initialMaterialId &&
      TURKISH_PBR_MATERIALS.some((m) => m.id === initialMaterialId)
    ) {
      setWorkspaceMode('pbr');
      setActiveMaterialId(initialMaterialId);
    }
  }, [initialMaterialId]);
  const [tuning, setTuning] = useState<PbrTuningState>(DEFAULT_PBR_TUNING);
  const [packIds, setPackIds] = useState<string[]>([
    'tr-proc-denizli-damarli-traverten',
    'tr-pbr-baliksirti-mese-parke',
    'tr-pbr-kasmir-kirec-boya',
    'tr-proc-fircali-pirinc',
  ]);
  const [showCodePreview, setShowCodePreview] = useState(false);
  const [copiedSingle, setCopiedSingle] = useState(false);
  const [proceduralExportRes, setProceduralExportRes] = useState<1024 | 2048>(1024);
  const [exportingTextures, setExportingTextures] = useState<string | null>(null);

  const activeMaterial = useMemo(
    () => TURKISH_PBR_MATERIALS.find((m) => m.id === activeMaterialId) ?? TURKISH_PBR_MATERIALS[0],
    [activeMaterialId],
  );

  const filteredMaterials = useMemo(
    () => filterPbrMaterials(TURKISH_PBR_MATERIALS, filters),
    [filters],
  );

  const { categoryCounts, polyHavenCount, proceduralCount } = useMemo(() => {
    const map = new Map<string, number>();
    let ph = 0;
    let proc = 0;
    for (const m of TURKISH_PBR_MATERIALS) {
      map.set(m.category, (map.get(m.category) ?? 0) + 1);
      if (m.sourceKind === 'polyhaven-cc0') ph += 1;
      else proc += 1;
    }
    return { categoryCounts: map, polyHavenCount: ph, proceduralCount: proc };
  }, []);

  const packMaterials = useMemo(() => {
    const byId = new Map(TURKISH_PBR_MATERIALS.map((m) => [m.id, m]));
    return packIds.map((id) => byId.get(id)).filter((m): m is PbrMaterialAsset => Boolean(m));
  }, [packIds]);

  const packIdSet = useMemo(() => new Set(packIds), [packIds]);

  const generatedSingleScript = useMemo(
    () => generateBlenderPbrShaderScript(activeMaterial, tuning),
    [activeMaterial, tuning],
  );

  const polyHavenUrls = useMemo(() => {
    if (activeMaterial.sourceKind !== 'polyhaven-cc0' || !activeMaterial.polyHaven) return null;
    return resolvePolyHavenMapUrls(activeMaterial.polyHaven, tuning.resolution);
  }, [activeMaterial, tuning.resolution]);

  const handleSelectMaterial = (mat: PbrMaterialAsset) => {
    setActiveMaterialId(mat.id);
    setTuning((prev) => ({
      ...prev,
      uvScale: 1.0,
      roughnessMultiplier: 1.0,
      normalStrength: 1.0,
      tintHex: '#FFFFFF',
      tintStrength: 0.0,
    }));
  };

  const applyFilterUpdate = (patch: Partial<PbrFilterState>) => {
    const nextFilters: PbrFilterState = { ...filters, ...patch };
    setFilters(nextFilters);
    const nextList = filterPbrMaterials(TURKISH_PBR_MATERIALS, nextFilters);
    if (nextList.length > 0 && !nextList.some((m) => m.id === activeMaterialId)) {
      handleSelectMaterial(nextList[0]);
    }
  };

  const handleTogglePack = (mat: PbrMaterialAsset) => {
    setPackIds((prev) => {
      if (prev.includes(mat.id)) {
        onToast(`"${mat.name}" malzeme paketinden çıkarıldı.`);
        return prev.filter((id) => id !== mat.id);
      }
      onToast(`"${mat.name}" Blender malzeme paketine eklendi.`);
      return [...prev, mat.id];
    });
  };

  const handleApplyPalette = (palette: ArchitecturalMaterialPalette) => {
    setPackIds(palette.materialIds);
    setActiveMaterialId(palette.materialIds[0]);
    onToast(`"${palette.name}" (${palette.materialIds.length} malzeme) pakete yüklendi.`);
  };

  const handleDownloadSinglePy = () => {
    const filename = `mimarkatalog_pbr_${activeMaterial.slug}_${tuning.resolution}.py`;
    downloadTextFile(filename, generatedSingleScript);
    onToast(`"${activeMaterial.name}" Blender shader scripti indirildi.`);
  };

  const handleCopySinglePy = async () => {
    try {
      await navigator.clipboard.writeText(generatedSingleScript);
      setCopiedSingle(true);
      onToast('Blender 5.3 Principled BSDF kodu panoya kopyalandı.');
      window.setTimeout(() => setCopiedSingle(false), 1800);
    } catch {
      onToast('Pano erişimi engellendi; doğrudan .py dosyasını indirebilirsiniz.');
    }
  };

  const handleDownloadBatchPack = () => {
    if (packMaterials.length === 0) return;
    const script = generateBatchPbrLibraryScript(
      packMaterials,
      tuning.resolution,
      tuning.markAsAsset,
    );
    downloadTextFile(
      `mimarkatalog_pbr_paket_${packMaterials.length}_malzeme_${tuning.resolution}.py`,
      script,
    );
    onToast(`${packMaterials.length} malzemeli Blender Asset Browser paketi indirildi.`);
  };

  const handleDownloadProceduralMap = async (
    channel: 'diff' | 'nor_gl' | 'rough' | 'disp' | 'ao',
    label: string,
  ) => {
    if (activeMaterial.sourceKind !== 'procedural-cycles' || exportingTextures) return;
    setExportingTextures(channel);
    await new Promise((r) => window.setTimeout(r, 20));
    try {
      const maps = buildProceduralExportMaps(activeMaterial, proceduralExportRes, tuning);
      const canvasMap = {
        diff: maps.diffuseCanvas,
        nor_gl: maps.normalGlCanvas,
        rough: maps.roughnessCanvas,
        disp: maps.heightCanvas,
        ao: maps.aoCanvas,
      };
      const resLabel = proceduralExportRes === 2048 ? '2k' : '1k';
      const bytes = await canvasToPngBytes(canvasMap[channel]);
      downloadBinaryFile(
        `${activeMaterial.slug}_${channel}_${resLabel}.png`,
        bytes,
        'image/png',
      );
      onToast(`"${activeMaterial.name}" ${label} (${resLabel.toUpperCase()} PNG) indirildi.`);
    } catch {
      onToast('Doku haritası oluşturulurken bir hata oluştu.');
    } finally {
      setExportingTextures(null);
    }
  };

  const handleDownloadProceduralZip = async () => {
    if (activeMaterial.sourceKind !== 'procedural-cycles' || exportingTextures) return;
    setExportingTextures('zip');
    await new Promise((r) => window.setTimeout(r, 25));
    try {
      const resLabel = proceduralExportRes === 2048 ? '2k' : '1k';
      const maps = buildProceduralExportMaps(activeMaterial, proceduralExportRes, tuning);
      const [diffBytes, norBytes, roughBytes, dispBytes, aoBytes] = await Promise.all([
        canvasToPngBytes(maps.diffuseCanvas),
        canvasToPngBytes(maps.normalGlCanvas),
        canvasToPngBytes(maps.roughnessCanvas),
        canvasToPngBytes(maps.heightCanvas),
        canvasToPngBytes(maps.aoCanvas),
      ]);
      const readme = buildProceduralMaterialReadme(activeMaterial, resLabel, tuning);
      const zipBytes = buildZipArchive([
        { filename: `${activeMaterial.slug}_diff_${resLabel}.png`, data: diffBytes },
        { filename: `${activeMaterial.slug}_nor_gl_${resLabel}.png`, data: norBytes },
        { filename: `${activeMaterial.slug}_rough_${resLabel}.png`, data: roughBytes },
        { filename: `${activeMaterial.slug}_disp_${resLabel}.png`, data: dispBytes },
        { filename: `${activeMaterial.slug}_ao_${resLabel}.png`, data: aoBytes },
        {
          filename: `mimarkatalog_${activeMaterial.slug}_blender53.py`,
          data: utf8ToBytes(generatedSingleScript),
        },
        { filename: 'OKU_BENDEN.txt', data: utf8ToBytes(readme) },
      ]);
      downloadBinaryFile(
        `mimarkatalog_${activeMaterial.slug}_${resLabel}_pbr.zip`,
        zipBytes,
        'application/zip',
      );
      onToast(
        `"${activeMaterial.name}" 5'li dikişsiz PBR doku (AO dahil) + Blender scripti (.zip) indirildi.`,
      );
    } catch {
      onToast('PBR doku paketi (.zip) oluşturulurken bir hata oluştu.');
    } finally {
      setExportingTextures(null);
    }
  };

  const effectiveTileW = Math.round(activeMaterial.tileSizeCm.width / tuning.uvScale);
  const effectiveTileH = Math.round(activeMaterial.tileSizeCm.height / tuning.uvScale);

  return (
    <section aria-label="Türk Mimarisi PBR Malzeme ve HDRI Işık Stüdyosu" className="py-5 space-y-5">
      {/* Top Segmented Studio Mode Bar: PBR Shaders (86) vs HDRI & Mimari Işık (24) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-3.5">
        <div
          role="tablist"
          aria-label="PBR ve Işık Stüdyosu Sekmeleri"
          className="inline-flex items-center p-0.5 bg-[#F4F4F5] rounded-md border border-[#E5E7EB]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={workspaceMode === 'pbr'}
            onClick={() => setWorkspaceMode('pbr')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
              workspaceMode === 'pbr'
                ? 'bg-white text-[#09090B] shadow-2xs'
                : 'text-[#52525B] hover:text-[#09090B]'
            }`}
          >
            PBR Malzeme & Shader ({TURKISH_PBR_MATERIALS.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={workspaceMode === 'hdri'}
            onClick={() => setWorkspaceMode('hdri')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
              workspaceMode === 'hdri'
                ? 'bg-white text-[#09090B] shadow-2xs'
                : 'text-[#52525B] hover:text-[#09090B]'
            }`}
          >
            HDRI & Mimari Işık ({TURKISH_ARCH_HDRIS.length})
          </button>
        </div>

        <span className="text-[11px] font-mono tabular-nums text-[#71717A] whitespace-nowrap">
          {TURKISH_PBR_MATERIALS.length} PBR · {PRESET_TURKISH_PALETTES.length} Palet ·{' '}
          {TURKISH_ARCH_HDRIS.length} HDRI · Blender 5.3 Cycles/EEVEE
        </span>
      </div>

      {workspaceMode === 'hdri' ? (
        <HdriLightingStudioView onToast={onToast} />
      ) : (
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* LEFT SIDEBAR: Category Tree, Source Filter, Curated Turkish Palettes & Batch Pack */}
        <aside className="w-full lg:w-[248px] shrink-0 space-y-6">
          {/* Categories */}
          <div>
            <h2 className="text-[12px] font-semibold text-[#09090B] mb-2 px-2">
              Malzeme Kategorileri
            </h2>
            <nav aria-label="PBR malzeme kategorileri" className="space-y-0.5">
              <button
                type="button"
                onClick={() => applyFilterUpdate({ category: 'Tümü' })}
                aria-pressed={filters.category === 'Tümü'}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 text-[13px] rounded-md transition-colors cursor-pointer ${
                  filters.category === 'Tümü'
                    ? 'bg-[#09090B] text-white font-medium'
                    : 'text-[#3F3F46] hover:bg-[#F4F4F5] hover:text-[#09090B]'
                }`}
              >
                <span className="truncate">Tüm Malzemeler</span>
                <span className="text-[11px] font-mono tabular-nums opacity-75">
                  {TURKISH_PBR_MATERIALS.length}
                </span>
              </button>

              {PBR_CATEGORIES.map((cat) => {
                const active = filters.category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => applyFilterUpdate({ category: cat })}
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

          {/* Source Filter */}
          <div>
            <p className="text-[12px] font-semibold text-[#09090B] mb-2 px-2">Shader Altyapısı</p>
            <div role="group" aria-label="Shader kaynak filtresi" className="grid grid-cols-1 gap-1">
              {(
                [
                  { id: 'all', label: `Tümü (${TURKISH_PBR_MATERIALS.length})` },
                  { id: 'polyhaven-cc0', label: `Poly Haven CC0 Tarama (${polyHavenCount})` },
                  { id: 'procedural-cycles', label: `Cycles Prosedürel (${proceduralCount})` },
                ] as Array<{ id: PbrSourceKind | 'all'; label: string }>
              ).map((opt) => {
                const active = filters.source === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFilters((prev) => ({ ...prev, source: opt.id }))}
                    aria-pressed={active}
                    className={`w-full text-left px-2.5 py-1.5 text-xs rounded-md transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#2563EB] text-white font-medium'
                        : 'text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#09090B]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="h-px bg-[#E5E7EB]" />

          {/* Curated Architectural Project Palettes */}
          <div>
            <p className="text-[12px] font-semibold text-[#09090B] mb-2 px-2">
              Hazır Villa & Daire Paletleri
            </p>
            <div className="space-y-2">
              {PRESET_TURKISH_PALETTES.map((palette) => {
                const swatches = palette.materialIds
                  .map((id) => TURKISH_PBR_MATERIALS.find((m) => m.id === id)?.baseHex)
                  .filter(Boolean) as string[];
                return (
                  <button
                    key={palette.id}
                    type="button"
                    onClick={() => handleApplyPalette(palette)}
                    className="w-full text-left p-2.5 bg-white hover:bg-[#F4F4F5] border border-[#E5E7EB] rounded-lg transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-semibold text-[#09090B] leading-snug">
                        {palette.name}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#71717A] leading-snug mb-2">
                      {palette.subtitle}
                    </p>
                    <div className="flex items-center gap-1.5">
                      {swatches.map((hex, i) => (
                        <span
                          key={`${palette.id}-${i}`}
                          className="w-4 h-4 rounded-sm border border-black/15"
                          style={{ backgroundColor: hex }}
                          aria-hidden="true"
                        />
                      ))}
                      <span className="ml-auto text-[10px] font-mono tabular-nums text-[#52525B]">
                        {palette.materialIds.length} PBR
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="h-px bg-[#E5E7EB]" />

          {/* Batch Blender Asset Browser Pack */}
          <div className="bg-white border border-[#E5E7EB] rounded-lg p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#09090B]">
                <Package className="w-3.5 h-3.5" aria-hidden="true" />
                Blender Paketi
              </span>
              <span className="text-[11px] font-mono tabular-nums text-[#52525B]">
                {packMaterials.length} seçili
              </span>
            </div>

            {packMaterials.length === 0 ? (
              <p className="text-[11px] text-[#71717A] py-2">
                Toplu Blender kütüphanesi oluşturmak için kartlardan malzeme ekleyin.
              </p>
            ) : (
              <ul className="space-y-1.5 mb-3 max-h-48 overflow-y-auto pr-0.5">
                {packMaterials.map((m) => (
                  <li
                    key={m.id}
                    className="flex items-center justify-between gap-2 text-[11px] text-[#27272A]"
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectMaterial(m)}
                      className="flex items-center gap-1.5 min-w-0 text-left hover:text-[#2563EB] cursor-pointer"
                    >
                      <span
                        className="w-3 h-3 rounded-xs shrink-0 border border-black/15"
                        style={{ backgroundColor: m.baseHex }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{m.name}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTogglePack(m)}
                      aria-label={`${m.name} malzemesini paketten çıkar`}
                      className="text-[#71717A] hover:text-[#DC2626] p-0.5 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <button
              type="button"
              disabled={packMaterials.length === 0}
              onClick={handleDownloadBatchPack}
              className="w-full inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-medium text-white bg-[#09090B] hover:bg-[#1D4ED8] disabled:opacity-40 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Toplu Blender .py İndir</span>
            </button>
          </div>
        </aside>

        {/* MAIN WORKSPACE: Live 3D PBR Shader Inspector + 4-Column Material Catalog Grid */}
        <div className="flex-1 min-w-0 space-y-8">
          {/* Header Row */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#E5E7EB] pb-4">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#09090B] text-balance">
                Türk Mimarisi PBR Malzeme & Shader Kütüphanesi
              </h1>
              <p className="text-[13px] text-[#52525B] mt-1">
                1:1 metrik ölçekli CC0 Poly Haven dokuları ve Blender 5.3 Cycles/EEVEE prosedürel
                Principled BSDF shader’ları — Asset Browser etiketli tek tık dışa aktarım.
              </p>
            </div>
            <div className="text-xs text-[#52525B] font-mono tabular-nums whitespace-nowrap shrink-0">
              {polyHavenCount} CC0 Tarama · {proceduralCount} Prosedürel · Blender 5.3
            </div>
          </div>

          {/* LIVE 3D SHADER INSPECTOR + PARAMETER TUNER */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
            {/* Left 7 Cols: Interactive Three.js 3D Shader Viewport */}
            <div className="xl:col-span-7 flex flex-col">
              <ThreePbrMaterialViewport material={activeMaterial} tuning={tuning} />
            </div>

            {/* Right 5 Cols: Material Specification, Live PBR Controls & Blender Exporter */}
            <div className="xl:col-span-5 bg-white border border-[#E5E7EB] rounded-lg p-5 flex flex-col justify-between gap-4">
              <div className="space-y-4">
                {/* Title & Unboxed Metadata */}
                <div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#52525B] mb-1">
                    <span>{activeMaterial.category}</span>
                    {activeMaterial.brandOrQuarry && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-[#09090B]">
                          {activeMaterial.brandOrQuarry}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {activeMaterial.commercialFormat ??
                        `${activeMaterial.tileSizeCm.width}×${activeMaterial.tileSizeCm.height} cm`}
                    </span>
                  </div>
                  <h2 className="text-lg font-bold tracking-tight text-[#09090B] leading-snug">
                    {activeMaterial.name}
                  </h2>
                  {(activeMaterial.seriesName || activeMaterial.surfaceFinish) && (
                    <div className="text-[11px] text-[#71717A] mt-0.5">
                      {[activeMaterial.seriesName, activeMaterial.surfaceFinish]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  )}
                  <p className="text-xs text-[#52525B] mt-1.5 leading-relaxed">
                    {activeMaterial.architecturalNote}
                  </p>
                </div>

                {/* Physical Channel Specs */}
                <div className="grid grid-cols-4 gap-2 py-2.5 border-y border-[#E5E7EB] text-center">
                  <div>
                    <div className="text-[11px] text-[#71717A]">Roughness</div>
                    <div className="text-xs font-mono font-semibold text-[#09090B] tabular-nums">
                      {Math.min(1, activeMaterial.roughness * tuning.roughnessMultiplier).toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#71717A]">Metallic</div>
                    <div className="text-xs font-mono font-semibold text-[#09090B] tabular-nums">
                      {activeMaterial.metalness.toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#71717A]">IOR</div>
                    <div className="text-xs font-mono font-semibold text-[#09090B] tabular-nums">
                      {activeMaterial.ior.toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#71717A]">Ölçek</div>
                    <div className="text-xs font-mono font-semibold text-[#09090B] tabular-nums">
                      {effectiveTileW}×{effectiveTileH}
                    </div>
                  </div>
                </div>

                {/* Live PBR Parameter Sliders */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#09090B]">
                      Canlı Shader Kalibrasyonu
                    </span>
                    <button
                      type="button"
                      onClick={() => setTuning(DEFAULT_PBR_TUNING)}
                      className="inline-flex items-center gap-1 text-[11px] text-[#52525B] hover:text-[#09090B] cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      Varsayılan
                    </button>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <label htmlFor="pbr-uv-scale" className="text-[#3F3F46]">
                        UV Tekrar Ölçeği
                      </label>
                      <span className="font-mono tabular-nums text-[#09090B]">
                        {tuning.uvScale.toFixed(2)}x ({effectiveTileW} cm)
                      </span>
                    </div>
                    <input
                      id="pbr-uv-scale"
                      type="range"
                      min={0.5}
                      max={3.0}
                      step={0.05}
                      value={tuning.uvScale}
                      onChange={(e) =>
                        setTuning((prev) => ({ ...prev, uvScale: Number(e.target.value) }))
                      }
                      className="w-full accent-[#09090B] cursor-pointer"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <label htmlFor="pbr-roughness" className="text-[#3F3F46]">
                          Pürüzlülük
                        </label>
                        <span className="font-mono tabular-nums text-[#09090B]">
                          {tuning.roughnessMultiplier.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        id="pbr-roughness"
                        type="range"
                        min={0.4}
                        max={1.6}
                        step={0.05}
                        value={tuning.roughnessMultiplier}
                        onChange={(e) =>
                          setTuning((prev) => ({
                            ...prev,
                            roughnessMultiplier: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-[#09090B] cursor-pointer"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <label htmlFor="pbr-normal" className="text-[#3F3F46]">
                          Kabartma / Normal
                        </label>
                        <span className="font-mono tabular-nums text-[#09090B]">
                          {tuning.normalStrength.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        id="pbr-normal"
                        type="range"
                        min={0.0}
                        max={2.0}
                        step={0.05}
                        value={tuning.normalStrength}
                        onChange={(e) =>
                          setTuning((prev) => ({
                            ...prev,
                            normalStrength: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-[#09090B] cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Color Warmth / Architectural Tint */}
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-[#3F3F46]">Mimari Tonlama</span>
                      <span className="font-mono tabular-nums text-[#52525B]">
                        {tuning.tintStrength === 0
                          ? 'Orijinal'
                          : `%${Math.round(tuning.tintStrength * 100)}`}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {TINT_PRESETS.map((tp) => {
                        const selected =
                          tuning.tintHex === tp.hex &&
                          (tp.hex === '#FFFFFF' ? tuning.tintStrength === 0 : tuning.tintStrength > 0);
                        return (
                          <button
                            key={tp.label}
                            type="button"
                            onClick={() =>
                              setTuning((prev) => ({
                                ...prev,
                                tintHex: tp.hex,
                                tintStrength: tp.hex === '#FFFFFF' ? 0 : Math.max(0.28, prev.tintStrength),
                              }))
                            }
                            aria-label={`Tonlama: ${tp.label}`}
                            aria-pressed={selected}
                            className={`inline-flex items-center justify-center gap-1.5 px-2 py-1 text-[11px] rounded border transition-colors cursor-pointer whitespace-nowrap ${
                              selected
                                ? 'border-[#09090B] bg-[#F4F4F5] text-[#09090B] font-medium'
                                : 'border-[#E5E7EB] text-[#52525B] hover:border-[#A1A1AA]'
                            }`}
                          >
                            <span
                              className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                              style={{ backgroundColor: tp.hex }}
                              aria-hidden="true"
                            />
                            <span>{tp.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Resolution + Direct PBR Texture Maps (CC0 scans OR Procedural Seamless PNG Bake) */}
                  {polyHavenUrls ? (
                    <div className="pt-1 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-[#3F3F46]">Blender Doku Çözünürlüğü</span>
                        <div
                          role="group"
                          aria-label="Doku çözünürlüğü"
                          className="inline-flex items-center p-0.5 bg-[#F4F4F5] rounded-md"
                        >
                          {RESOLUTIONS.map((res) => (
                            <button
                              key={res}
                              type="button"
                              onClick={() => setTuning((prev) => ({ ...prev, resolution: res }))}
                              aria-pressed={tuning.resolution === res}
                              className={`px-2.5 py-0.5 text-[11px] font-mono font-medium rounded transition-colors cursor-pointer uppercase ${
                                tuning.resolution === res
                                  ? 'bg-white text-[#09090B] shadow-2xs'
                                  : 'text-[#52525B] hover:text-[#09090B]'
                              }`}
                            >
                              {res}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#52525B]">
                        <span className="text-[#71717A]">
                          Ham Haritalar ({tuning.resolution.toUpperCase()}):
                        </span>
                        <a
                          href={polyHavenUrls.diffuseUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 text-[#2563EB] hover:underline"
                        >
                          Diffuse <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                        </a>
                        <a
                          href={polyHavenUrls.normalGlUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 text-[#2563EB] hover:underline"
                        >
                          NormalGL <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                        </a>
                        <a
                          href={polyHavenUrls.roughnessUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 text-[#2563EB] hover:underline"
                        >
                          Roughness <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                        </a>
                        <a
                          href={polyHavenUrls.displacementUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 text-[#2563EB] hover:underline"
                        >
                          Displacement <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                        </a>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-1 space-y-2 border-t border-[#F4F4F5]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-[#3F3F46]">
                          Dikişsiz PBR Doku Çıktısı (PNG)
                        </span>
                        <div
                          role="group"
                          aria-label="Prosedürel PNG doku çözünürlüğü"
                          className="inline-flex items-center p-0.5 bg-[#F4F4F5] rounded-md"
                        >
                          {([1024, 2048] as const).map((sz) => (
                            <button
                              key={sz}
                              type="button"
                              onClick={() => setProceduralExportRes(sz)}
                              aria-pressed={proceduralExportRes === sz}
                              className={`px-2.5 py-0.5 text-[11px] font-mono font-medium rounded transition-colors cursor-pointer ${
                                proceduralExportRes === sz
                                  ? 'bg-white text-[#09090B] shadow-2xs'
                                  : 'text-[#52525B] hover:text-[#09090B]'
                              }`}
                            >
                              {sz === 2048 ? '2K' : '1K'}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#52525B]">
                        <span className="text-[#71717A]">Tekil PNG:</span>
                        <button
                          type="button"
                          disabled={Boolean(exportingTextures)}
                          onClick={() => handleDownloadProceduralMap('diff', 'Diffuse')}
                          className="text-[#2563EB] hover:underline disabled:opacity-50 cursor-pointer"
                        >
                          Diffuse
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(exportingTextures)}
                          onClick={() => handleDownloadProceduralMap('nor_gl', 'NormalGL')}
                          className="text-[#2563EB] hover:underline disabled:opacity-50 cursor-pointer"
                        >
                          NormalGL
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(exportingTextures)}
                          onClick={() => handleDownloadProceduralMap('rough', 'Roughness')}
                          className="text-[#2563EB] hover:underline disabled:opacity-50 cursor-pointer"
                        >
                          Roughness
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(exportingTextures)}
                          onClick={() => handleDownloadProceduralMap('disp', 'Height')}
                          className="text-[#2563EB] hover:underline disabled:opacity-50 cursor-pointer"
                        >
                          Height
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(exportingTextures)}
                          onClick={() => handleDownloadProceduralMap('ao', 'Ambient Occlusion')}
                          className="text-[#2563EB] hover:underline disabled:opacity-50 cursor-pointer"
                        >
                          AO
                        </button>
                        <button
                          type="button"
                          id="pbr-download-zip-btn"
                          disabled={Boolean(exportingTextures)}
                          onClick={handleDownloadProceduralZip}
                          className="ml-auto inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-[#09090B] bg-[#F4F4F5] hover:bg-[#E4E4E7] border border-[#E5E7EB] rounded transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          <Download className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>
                            {exportingTextures === 'zip'
                              ? 'Hazırlanıyor…'
                              : `5’li PBR Set (.zip)`}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Blender Export Flags */}
                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#3F3F46]">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tuning.markAsAsset}
                        onChange={(e) =>
                          setTuning((prev) => ({ ...prev, markAsAsset: e.target.checked }))
                        }
                        className="accent-[#09090B]"
                      />
                      <span>Asset Browser işaretle</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tuning.assignToSelected}
                        onChange={(e) =>
                          setTuning((prev) => ({ ...prev, assignToSelected: e.target.checked }))
                        }
                        className="accent-[#09090B]"
                      />
                      <span>Seçili nesneye ata</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Action Row + Tip */}
              <div className="space-y-2.5 pt-2 border-t border-[#E5E7EB]">
                <p className="text-[11px] text-[#52525B] leading-snug">
                  <strong className="font-medium text-[#09090B]">Blender İpucu:</strong>{' '}
                  {activeMaterial.blenderTip}
                </p>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadSinglePy}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 px-4 text-xs font-medium text-white bg-[#09090B] hover:bg-[#1D4ED8] rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Blender .py Shader İndir</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopySinglePy}
                    className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-medium text-[#09090B] bg-white hover:bg-[#F4F4F5] border border-[#E5E7EB] rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {copiedSingle ? (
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

                  <button
                    type="button"
                    onClick={() => handleTogglePack(activeMaterial)}
                    className={`inline-flex items-center justify-center gap-1 h-9 px-3 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                      packIdSet.has(activeMaterial.id)
                        ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]'
                        : 'bg-white border-[#E5E7EB] text-[#09090B] hover:bg-[#F4F4F5]'
                    }`}
                  >
                    {packIdSet.has(activeMaterial.id) ? (
                      <>
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Pakette</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Pakete Ekle</span>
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
                    {showCodePreview ? 'Blender Python kodunu gizle' : 'Blender Python düğüm kodunu incele'}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Expandable Python Node Graph Code Preview */}
          {showCodePreview && (
            <div className="bg-[#09090B] text-[#E4E4E7] rounded-lg border border-[#27272A] overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2 border-b border-[#27272A] text-xs">
                <span className="font-mono text-[#A1A1AA]">
                  mimarkatalog_pbr_{activeMaterial.slug}_{tuning.resolution}.py
                </span>
                <button
                  type="button"
                  onClick={handleCopySinglePy}
                  className="text-xs text-white hover:text-[#93C5FD] cursor-pointer"
                >
                  Kopyala
                </button>
              </div>
              <pre className="p-4 text-[11px] font-mono leading-relaxed overflow-x-auto max-h-80">
                <code>{generatedSingleScript}</code>
              </pre>
            </div>
          )}

          {/* SEARCH BAR & 4-COLUMN PBR SWATCH CATALOG */}
          <div className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
                <div className="relative flex-1 max-w-md">
                  <Search
                    className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <label htmlFor="pbr-search-input" className="sr-only">
                    PBR malzeme ara
                  </label>
                  <input
                    id="pbr-search-input"
                    type="search"
                    value={filters.query}
                    onChange={(e) => setFilters((prev) => ({ ...prev, query: e.target.value }))}
                    placeholder="Ara: Çamsan Silver, AGT, VarioClic, banyo mermeri, VitrA 60x120, Supramat, duvar çıtalama..."
                    className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-[#E5E7EB] rounded-md text-[#09090B] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#09090B]"
                  />
                </div>

                <div className="sm:w-[235px]">
                  <label htmlFor="pbr-brand-filter" className="sr-only">
                    Marka veya mermer ocağı filtresi
                  </label>
                  <select
                    id="pbr-brand-filter"
                    value={filters.brandGroupId ?? 'all'}
                    onChange={(e) => applyFilterUpdate({ brandGroupId: e.target.value })}
                    className="w-full h-9 px-2.5 text-xs bg-white border border-[#E5E7EB] rounded-md text-[#09090B] focus:outline-none focus:border-[#09090B] cursor-pointer"
                  >
                    {TURKISH_BRAND_QUARRY_GROUPS.map((grp) => (
                      <option key={grp.id} value={grp.id}>
                        {grp.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-3 text-xs text-[#52525B] font-mono tabular-nums shrink-0">
                {(filters.category !== 'Tümü' ||
                  filters.source !== 'all' ||
                  (filters.brandGroupId && filters.brandGroupId !== 'all') ||
                  filters.query.trim().length > 0) && (
                  <button
                    type="button"
                    onClick={() =>
                      setFilters({
                        query: '',
                        category: 'Tümü',
                        source: 'all',
                        brandGroupId: 'all',
                      })
                    }
                    className="font-sans text-xs text-[#2563EB] hover:underline cursor-pointer"
                  >
                    Filtreyi temizle
                  </button>
                )}
                <span>
                  {filteredMaterials.length} / {TURKISH_PBR_MATERIALS.length} malzeme
                </span>
              </div>
            </div>

            {filteredMaterials.length === 0 ? (
              <div className="bg-white border border-[#E5E7EB] rounded-lg p-10 text-center">
                <p className="text-sm font-medium text-[#09090B]">
                  Aramanızla eşleşen PBR malzeme bulunamadı.
                </p>
                <p className="text-xs text-[#71717A] mt-1">
                  Farklı bir Türkçe anahtar kelime deneyin veya tüm markaları/kategorileri görüntüleyin.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setFilters({
                      query: '',
                      category: 'Tümü',
                      source: 'all',
                      brandGroupId: 'all',
                    })
                  }
                  className="mt-3 px-3.5 py-1.5 text-xs font-medium text-white bg-[#09090B] rounded-md cursor-pointer"
                >
                  Tüm Malzemeleri Göster
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {filteredMaterials.map((mat) => {
                  const isActive = mat.id === activeMaterial.id;
                  const inPack = packIdSet.has(mat.id);
                  return (
                    <article
                      key={mat.id}
                      data-material-id={mat.id}
                      className={`group bg-white rounded-lg border transition-colors overflow-hidden flex flex-col ${
                        isActive
                          ? 'border-[#09090B] ring-1 ring-[#09090B]'
                          : 'border-[#E5E7EB] hover:border-[#A1A1AA]'
                      }`}
                    >
                      <div className="relative aspect-[4/3] bg-[#F4F4F5] overflow-hidden">
                        <button
                          type="button"
                          onClick={() => handleSelectMaterial(mat)}
                          aria-label={`${mat.name} shaderını 3D incele`}
                          className="w-full h-full block cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
                        >
                          <MaterialSwatchThumb material={mat} />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleTogglePack(mat)}
                          aria-label={
                            inPack
                              ? `${mat.name} malzemesini paketten çıkar`
                              : `${mat.name} malzemesini Blender paketine ekle`
                          }
                          className={`absolute top-2.5 right-2.5 w-7 h-7 rounded-md inline-flex items-center justify-center border transition-colors cursor-pointer ${
                            inPack
                              ? 'bg-[#09090B] text-white border-[#09090B]'
                              : 'bg-white/95 text-[#09090B] border-[#E5E7EB] hover:bg-[#09090B] hover:text-white'
                          }`}
                        >
                          {inPack ? (
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>

                      <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                        <div>
                          <button
                            type="button"
                            onClick={() => handleSelectMaterial(mat)}
                            className="text-left text-[13px] font-semibold text-[#09090B] hover:text-[#2563EB] leading-snug line-clamp-1 cursor-pointer"
                          >
                            {mat.name}
                          </button>
                          <p className="text-[11px] text-[#71717A] line-clamp-1 mt-0.5">
                            {mat.turkishSubtitle}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F4F4F5] text-[11px] text-[#52525B]">
                          <span className="truncate">
                            {mat.brandOrQuarry
                              ? mat.brandOrQuarry
                              : mat.sourceKind === 'polyhaven-cc0'
                                ? 'CC0 4K PBR'
                                : 'Cycles Prosedürel'}
                          </span>
                          <span className="font-mono tabular-nums shrink-0 text-[#71717A]">
                            {mat.commercialFormat
                              ? mat.commercialFormat.split('/')[0].trim()
                              : `${mat.tileSizeCm.width}×${mat.tileSizeCm.height} cm`}
                          </span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
      )}
    </section>
  );
};
