import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  Package,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  TURKISH_PBR_MATERIALS,
  generateBatchPbrLibraryScript,
  resolvePolyHavenMapUrls,
  type PbrMaterialAsset,
  type PbrSourceKind,
} from '../lib/pbrMaterialLibrary';
import { getProceduralSwatchDataUrl } from '../lib/pbrProceduralCanvas';
import {
  DEFAULT_GALLERY_FILTERS,
  GALLERY_SORT_OPTIONS,
  ROOM_FILTERS,
  SURFACE_COLLECTIONS,
  computeSurfaceCollectionCounts,
  filterMaterialGallery,
  getPrimarySurfaceLabel,
  type GallerySortMode,
  type MaterialGalleryFilterState,
  type RoomFilterId,
  type SurfaceCollectionId,
} from '../lib/materialGalleryLogic';
import { MaterialBlenderExportModal } from './MaterialBlenderExportModal';

interface MaterialGalleryViewProps {
  onToast: (message: string) => void;
  onOpenInShaderStudio?: (material: PbrMaterialAsset) => void;
}

function downloadPythonFile(filename: string, content: string) {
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

interface GallerySwatchCardProps {
  material: PbrMaterialAsset;
  inBatch: boolean;
  onInspect: (material: PbrMaterialAsset) => void;
  onToggleBatch: (material: PbrMaterialAsset) => void;
}

const GallerySwatchCard: React.FC<GallerySwatchCardProps> = ({
  material,
  inBatch,
  onInspect,
  onToggleBatch,
}) => {
  const cardRef = useRef<HTMLElement | null>(null);
  const [imgStage, setImgStage] = useState<'primary' | 'fallback' | 'failed'>('primary');
  const [isVisible, setIsVisible] = useState(material.sourceKind === 'polyhaven-cc0');

  useEffect(() => {
    if (isVisible || material.sourceKind === 'polyhaven-cc0') return;
    const node = cardRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '320px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [isVisible, material.sourceKind]);

  const { primarySrc, fallbackSrc } = useMemo(() => {
    if (material.sourceKind === 'polyhaven-cc0' && material.polyHaven) {
      const urls = resolvePolyHavenMapUrls(material.polyHaven, '1k');
      return { primarySrc: urls.diffuseUrl, fallbackSrc: urls.thumbnailUrl };
    }
    if (!isVisible) {
      return { primarySrc: '', fallbackSrc: '' };
    }
    const procUrl = getProceduralSwatchDataUrl(material);
    return { primarySrc: procUrl, fallbackSrc: '' };
  }, [material, isVisible]);

  const activeSrc = imgStage === 'primary' ? primarySrc : imgStage === 'fallback' ? fallbackSrc : '';

  const primarySurface = useMemo(() => getPrimarySurfaceLabel(material), [material]);
  const formatText =
    material.commercialFormat ??
    `${material.tileSizeCm.width}×${material.tileSizeCm.height} cm`;

  return (
    <article
      ref={cardRef}
      data-gallery-material-id={material.id}
      className="group bg-white border border-[#E5E7EB] hover:border-[#A1A1AA] rounded-lg overflow-hidden transition-colors flex flex-col"
    >
      {/* Square Texture Swatch Trigger */}
      <div className="relative aspect-square bg-[#F4F4F5] overflow-hidden">
        <button
          type="button"
          onClick={() => onInspect(material)}
          aria-label={`${material.name} dokusunu Blender PBR olarak aç`}
          className="w-full h-full block text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#2563EB]"
        >
          {imgStage === 'failed' || !activeSrc ? (
            <div
              className="w-full h-full flex items-center justify-center p-3"
              style={{
                background: `radial-gradient(circle at 35% 30%, ${material.baseHex}, ${material.secondaryHex})`,
              }}
            >
              <span className="text-xs font-medium text-white bg-black/45 px-2.5 py-1 rounded text-center">
                {primarySurface}
              </span>
            </div>
          ) : (
            <img
              src={activeSrc}
              alt={`${material.name} PBR yüzey dokusu`}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() =>
                setImgStage((prev) => (prev === 'primary' && fallbackSrc ? 'fallback' : 'failed'))
              }
              className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
            />
          )}

          {/* Subtle hover scrim CTA */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/75 via-black/30 to-transparent opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 flex items-end justify-between px-3 pb-2.5">
            <span className="text-[11px] font-medium text-white">Blender PBR Al</span>
            <span className="text-[10px] font-mono text-white/90 tabular-nums">
              {material.sourceKind === 'polyhaven-cc0' ? '4K CC0' : 'PNG + .py'}
            </span>
          </div>
        </button>

        {/* Top-right multi-select batch toggle */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleBatch(material);
          }}
          aria-label={
            inBatch
              ? `${material.name} malzemesini toplu Blender paketinden çıkar`
              : `${material.name} malzemesini toplu Blender paketine ekle`
          }
          aria-pressed={inBatch}
          className={`absolute top-2 right-2 w-7 h-7 rounded-md inline-flex items-center justify-center border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] ${
            inBatch
              ? 'bg-[#2563EB] border-[#1D4ED8] text-white shadow-xs'
              : 'bg-white/92 border-[#E5E7EB] text-[#09090B] hover:bg-[#09090B] hover:text-white hover:border-[#09090B]'
          }`}
        >
          {inBatch ? (
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Unboxed Editorial Card Metadata */}
      <div className="p-3 flex-1 flex flex-col justify-between gap-2">
        <div>
          <button
            type="button"
            onClick={() => onInspect(material)}
            className="w-full text-left text-[13px] font-semibold text-[#09090B] hover:text-[#2563EB] truncate block cursor-pointer"
            title={material.name}
          >
            {material.name}
          </button>
          <p className="text-[11px] text-[#71717A] truncate mt-0.5">
            <span>{material.brandOrQuarry ?? primarySurface}</span>
            <span aria-hidden="true"> · </span>
            <span className="font-mono tabular-nums">{formatText}</span>
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F4F4F5] text-[11px] text-[#52525B]">
          <div className="flex items-center gap-1 min-w-0">
            <span
              className="w-3 h-3 rounded-xs border border-black/15 shrink-0"
              style={{ backgroundColor: material.baseHex }}
              aria-hidden="true"
            />
            <span
              className="w-3 h-3 rounded-xs border border-black/15 shrink-0"
              style={{ backgroundColor: material.secondaryHex }}
              aria-hidden="true"
            />
            <span className="truncate ml-1 text-[#71717A]">
              {material.sourceKind === 'polyhaven-cc0' ? '4K CC0' : 'Prosedürel PNG'}
            </span>
          </div>
          <span className="font-mono tabular-nums text-[#3F3F46] shrink-0">
            R {material.roughness.toFixed(2)}
          </span>
        </div>
      </div>
    </article>
  );
};

export const MaterialGalleryView: React.FC<MaterialGalleryViewProps> = ({
  onToast,
  onOpenInShaderStudio,
}) => {
  const [filters, setFilters] = useState<MaterialGalleryFilterState>(DEFAULT_GALLERY_FILTERS);
  const [activeModalMaterial, setActiveModalMaterial] = useState<PbrMaterialAsset | null>(null);
  const [batchIds, setBatchIds] = useState<string[]>([]);

  const collectionCounts = useMemo(
    () => computeSurfaceCollectionCounts(TURKISH_PBR_MATERIALS),
    [],
  );

  const filteredMaterials = useMemo(
    () => filterMaterialGallery(TURKISH_PBR_MATERIALS, filters),
    [filters],
  );

  const activeCollectionMeta = useMemo(
    () =>
      SURFACE_COLLECTIONS.find((c) => c.id === filters.collection) ?? SURFACE_COLLECTIONS[0],
    [filters.collection],
  );

  const batchIdSet = useMemo(() => new Set(batchIds), [batchIds]);

  const batchMaterials = useMemo(() => {
    const byId = new Map(TURKISH_PBR_MATERIALS.map((m) => [m.id, m]));
    return batchIds
      .map((id) => byId.get(id))
      .filter((m): m is PbrMaterialAsset => Boolean(m));
  }, [batchIds]);

  const { cc0Count, proceduralCount } = useMemo(() => {
    let cc0 = 0;
    let proc = 0;
    for (const m of TURKISH_PBR_MATERIALS) {
      if (m.sourceKind === 'polyhaven-cc0') cc0 += 1;
      else proc += 1;
    }
    return { cc0Count: cc0, proceduralCount: proc };
  }, []);

  const hasActiveFilters =
    filters.collection !== 'all' ||
    filters.query.trim().length > 0 ||
    filters.room !== 'all' ||
    filters.source !== 'all' ||
    filters.sortBy !== 'featured';

  const handleToggleBatch = (mat: PbrMaterialAsset) => {
    const alreadyInBatch = batchIdSet.has(mat.id);
    setBatchIds((prev) =>
      alreadyInBatch ? prev.filter((id) => id !== mat.id) : [...prev, mat.id],
    );
    onToast(
      alreadyInBatch
        ? `"${mat.name}" toplu Blender paketinden çıkarıldı.`
        : `"${mat.name}" toplu Blender paketine eklendi.`,
    );
  };

  const handleDownloadBatchScript = () => {
    if (batchMaterials.length === 0) return;
    const script = generateBatchPbrLibraryScript(batchMaterials, '2k', true);
    downloadPythonFile(
      `mimarkatalog_galeri_pbr_${batchMaterials.length}_malzeme_2k.py`,
      script,
    );
    onToast(`${batchMaterials.length} dokulu Blender 4.x PBR paketi (.py) indirildi.`);
  };

  const handleSelectCollection = (id: SurfaceCollectionId) => {
    setFilters((prev) => ({ ...prev, collection: id }));
  };

  return (
    <section
      aria-label="Türk Mimarisi PBR Doku Galerisi"
      className="py-6 space-y-6"
    >
      {/* Editorial Header Band */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E5E7EB] pb-5">
        <div className="max-w-2xl">
          <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[#09090B] text-balance leading-tight">
            Türk Mimarisi PBR Doku Galerisi
          </h1>
          <p className="text-[14px] text-[#52525B] mt-1.5 leading-relaxed">
            Seramik, mermer ve laminat başta olmak üzere mimari yüzey dokularını tek ekranda
            inceleyin; herhangi bir dokuya tıklayarak Blender 4.x uyumlu PBR malzeme olarak indirin.
          </p>
        </div>

        <div className="text-xs font-mono tabular-nums text-[#52525B] whitespace-nowrap shrink-0">
          <span>{TURKISH_PBR_MATERIALS.length} Doku</span>
          <span aria-hidden="true"> · </span>
          <span>{cc0Count} 4K CC0</span>
          <span aria-hidden="true"> · </span>
          <span>{proceduralCount} Prosedürel PNG</span>
        </div>
      </div>

      {/* Primary Surface Collection Tabs */}
      <div className="space-y-3">
        <div
          role="tablist"
          aria-label="Türk mimarisi yüzey kategorileri"
          className="flex items-center gap-1.5 overflow-x-auto pb-1"
        >
          {SURFACE_COLLECTIONS.map((col) => {
            const active = filters.collection === col.id;
            return (
              <button
                key={col.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-surface-tab={col.id}
                onClick={() => handleSelectCollection(col.id)}
                className={`inline-flex items-center gap-2 h-9 px-3.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] ${
                  active
                    ? 'bg-[#09090B] text-white border-[#09090B]'
                    : 'bg-white text-[#3F3F46] border-[#E5E7EB] hover:border-[#A1A1AA] hover:text-[#09090B]'
                }`}
              >
                <span>{col.label}</span>
                <span
                  className={`font-mono tabular-nums text-[11px] ${
                    active ? 'text-white/75' : 'text-[#71717A]'
                  }`}
                >
                  {collectionCounts[col.id]}
                </span>
              </button>
            );
          })}
        </div>

        {/* Active Collection Context + Quick Search Examples */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#52525B]">
          <p className="leading-snug">{activeCollectionMeta.description}</p>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
            <span className="text-[#71717A]">Hızlı arama:</span>
            {activeCollectionMeta.exampleTerms.map((term, idx) => (
              <React.Fragment key={term}>
                {idx > 0 && (
                  <span aria-hidden="true" className="text-[#D4D4D8]">
                    ·
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, query: term }))}
                  className="text-[#2563EB] hover:underline cursor-pointer whitespace-nowrap"
                >
                  {term}
                </button>
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="bg-white border border-[#E5E7EB] rounded-lg p-3 flex flex-col lg:flex-row lg:items-center gap-3">
        {/* Search Input */}
        <div className="relative flex-1 min-w-0">
          <Search
            className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor="gallery-search-input" className="sr-only">
            Doku galerisinde ara
          </label>
          <input
            id="gallery-search-input"
            type="search"
            value={filters.query}
            onChange={(e) => setFilters((prev) => ({ ...prev, query: e.target.value }))}
            placeholder="Seramik, mermer, laminant, Çamsan, VitrA, traverten, bookmatch ara..."
            className="w-full h-9 pl-9 pr-3 text-xs bg-[#FAFAFA] border border-[#E5E7EB] focus:border-[#09090B] focus:bg-white rounded-md text-[#09090B] placeholder:text-[#71717A] outline-none transition-colors"
          />
        </div>

        {/* Refinement Selects */}
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
          <div className="hidden sm:inline-flex items-center gap-1.5 text-xs text-[#71717A] mr-1">
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
          </div>

          <label htmlFor="gallery-room-filter" className="sr-only">
            Mekan filtresi
          </label>
          <select
            id="gallery-room-filter"
            value={filters.room}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, room: e.target.value as RoomFilterId }))
            }
            className="h-9 px-2.5 text-xs bg-[#FAFAFA] border border-[#E5E7EB] rounded-md text-[#09090B] cursor-pointer focus:border-[#09090B] outline-none"
          >
            {ROOM_FILTERS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>

          <label htmlFor="gallery-source-filter" className="sr-only">
            Doku kaynağı filtresi
          </label>
          <select
            id="gallery-source-filter"
            value={filters.source}
            onChange={(e) =>
              setFilters((prev) => ({
                ...prev,
                source: e.target.value as PbrSourceKind | 'all',
              }))
            }
            className="h-9 px-2.5 text-xs bg-[#FAFAFA] border border-[#E5E7EB] rounded-md text-[#09090B] cursor-pointer focus:border-[#09090B] outline-none"
          >
            <option value="all">Tüm Kaynaklar</option>
            <option value="polyhaven-cc0">4K CC0 Tarama ({cc0Count})</option>
            <option value="procedural-cycles">Prosedürel + PNG ({proceduralCount})</option>
          </select>

          <label htmlFor="gallery-sort-select" className="sr-only">
            Sıralama
          </label>
          <select
            id="gallery-sort-select"
            value={filters.sortBy}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, sortBy: e.target.value as GallerySortMode }))
            }
            className="h-9 px-2.5 text-xs bg-[#FAFAFA] border border-[#E5E7EB] rounded-md text-[#09090B] cursor-pointer focus:border-[#09090B] outline-none"
          >
            {GALLERY_SORT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <div className="flex items-center justify-end sm:justify-start gap-2 sm:pl-2 sm:border-l sm:border-[#E5E7EB] text-xs font-mono tabular-nums text-[#52525B] whitespace-nowrap">
            <span data-testid="gallery-result-count">
              {filteredMaterials.length} / {TURKISH_PBR_MATERIALS.length} doku
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => setFilters(DEFAULT_GALLERY_FILTERS)}
                className="inline-flex items-center gap-1 font-sans text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>Sıfırla</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main High-Density Visual Texture Swatch Grid */}
      {filteredMaterials.length === 0 ? (
        <div className="bg-white border border-[#E5E7EB] rounded-lg py-16 px-6 text-center space-y-3">
          <p className="text-sm font-semibold text-[#09090B]">
            Aramanızla eşleşen yüzey dokusu bulunamadı.
          </p>
          <p className="text-xs text-[#71717A] max-w-md mx-auto">
            “seramik”, “mermer”, “laminant”, “traverten”, “Çamsan” veya “VitrA” gibi anahtar
            kelimelerle tekrar deneyin ya da filtreleri sıfırlayın.
          </p>
          <button
            type="button"
            onClick={() => setFilters(DEFAULT_GALLERY_FILTERS)}
            className="inline-flex items-center justify-center h-9 px-4 text-xs font-medium text-white bg-[#09090B] hover:bg-[#1D4ED8] rounded-md transition-colors cursor-pointer"
          >
            Tüm Dokuları Göster ({TURKISH_PBR_MATERIALS.length})
          </button>
        </div>
      ) : (
        <div
          data-testid="material-gallery-grid"
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4"
        >
          {filteredMaterials.map((mat) => (
            <GallerySwatchCard
              key={mat.id}
              material={mat}
              inBatch={batchIdSet.has(mat.id)}
              onInspect={(m) => setActiveModalMaterial(m)}
              onToggleBatch={handleToggleBatch}
            />
          ))}
        </div>
      )}

      {/* Floating Multi-Select Batch Blender Export Bar */}
      {batchMaterials.length > 0 && (
        <div
          role="region"
          aria-label="Toplu Blender PBR dışa aktarma çubuğu"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 bg-[#09090B] text-white rounded-lg shadow-xl border border-white/10 px-4 py-2.5 flex items-center gap-3 max-w-[calc(100vw-2rem)]"
        >
          <Package className="w-4 h-4 text-white/80 shrink-0" aria-hidden="true" />
          <span className="text-xs font-medium whitespace-nowrap tabular-nums">
            {batchMaterials.length} doku seçildi
          </span>
          <div className="hidden sm:flex items-center gap-1">
            {batchMaterials.slice(0, 5).map((m) => (
              <span
                key={m.id}
                title={m.name}
                className="w-4 h-4 rounded-xs border border-white/25"
                style={{ backgroundColor: m.baseHex }}
                aria-hidden="true"
              />
            ))}
          </div>
          <button
            type="button"
            onClick={handleDownloadBatchScript}
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Toplu Blender .py İndir</span>
          </button>
          <button
            type="button"
            onClick={() => setBatchIds([])}
            aria-label="Toplu seçimi temizle"
            className="w-7 h-7 inline-flex items-center justify-center rounded text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Click-to-Get Blender PBR Modal */}
      {activeModalMaterial && (
        <MaterialBlenderExportModal
          material={activeModalMaterial}
          inBatch={batchIdSet.has(activeModalMaterial.id)}
          onClose={() => setActiveModalMaterial(null)}
          onToggleBatch={handleToggleBatch}
          onOpenInShaderStudio={onOpenInShaderStudio}
          onToast={onToast}
        />
      )}
    </section>
  );
};
