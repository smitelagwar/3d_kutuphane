import React, { Component, Suspense, lazy, useEffect, useMemo, useState, type ReactNode } from 'react';
import { INITIAL_TURKISH_ASSETS } from './lib/catalogData';
import { filterAssets } from './lib/catalogLogic';
import type {
  ArchitecturalAsset,
  AssetCategory,
  CatalogFilterState,
  MaterialFinish,
  SceneSelectionItem,
} from './lib/catalogTypes';
import { Header, type AppView } from './components/Header';
import { CatalogSection } from './components/CatalogSection';

const MaterialGalleryView = lazy(() =>
  import('./components/MaterialGalleryView').then((m) => ({ default: m.MaterialGalleryView })),
);
const PbrMaterialLibraryView = lazy(() =>
  import('./components/PbrMaterialLibraryView').then((m) => ({
    default: m.PbrMaterialLibraryView,
  })),
);
const StudioInspectorView = lazy(() =>
  import('./components/StudioInspectorView').then((m) => ({ default: m.StudioInspectorView })),
);
const TurkishDiscoveryView = lazy(() =>
  import('./components/TurkishDiscoveryView').then((m) => ({ default: m.TurkishDiscoveryView })),
);
const AiBlenderApiView = lazy(() =>
  import('./components/AiBlenderApiView').then((m) => ({ default: m.AiBlenderApiView })),
);
const MasterInstructionsView = lazy(() =>
  import('./components/MasterInstructionsView').then((m) => ({
    default: m.MasterInstructionsView,
  })),
);
const BetaRoadmapView = lazy(() =>
  import('./components/BetaRoadmapView').then((m) => ({ default: m.BetaRoadmapView })),
);
const SystemKnowledgeView = lazy(() =>
  import('./components/SystemKnowledgeView').then((m) => ({ default: m.SystemKnowledgeView })),
);
const SceneDrawer = lazy(() =>
  import('./components/SceneDrawer').then((m) => ({ default: m.SceneDrawer })),
);
const BatchRoomRenderStudio = lazy(() =>
  import('./components/BatchRoomRenderStudio').then((m) => ({ default: m.BatchRoomRenderStudio })),
);

function ViewLoadingFallback() {
  return (
    <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-[#71717A]">
      <div className="w-5 h-5 rounded-full border-2 border-[#E4E4E7] border-t-[#18181B] animate-spin" />
      <span>Modül yükleniyor...</span>
    </div>
  );
}

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Beklenmeyen bir arayüz hatası oluştu.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FAFAFA] text-[#09090B] p-6">
          <div className="max-w-md w-full bg-white border border-[#E4E4E7] rounded-xl p-6 shadow-sm space-y-3">
            <h1 className="text-base font-semibold">MimarKatalog yüklenirken hata oluştu</h1>
            <p className="text-xs text-[#52525B] break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-3.5 py-2 rounded-lg bg-[#09090B] text-white text-xs font-medium hover:bg-[#27272A] cursor-pointer"
            >
              Sayfayı Yenile
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const isBatchRenderMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('batchRender') === '1';
  if (isBatchRenderMode) {
    return (
      <AppErrorBoundary>
        <Suspense fallback={<ViewLoadingFallback />}>
          <BatchRoomRenderStudio />
        </Suspense>
      </AppErrorBoundary>
    );
  }
  return (
    <AppErrorBoundary>
      <MainCatalogApp />
    </AppErrorBoundary>
  );
}

function MainCatalogApp() {
  const searchParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const initialStudioParam = searchParams?.get('studio') ?? null;
  const initialViewParam = searchParams?.get('view') ?? null;
  const matchedInitialAsset = initialStudioParam
    ? INITIAL_TURKISH_ASSETS.find((a) => a.id === initialStudioParam)
    : undefined;

  const [activeView, setActiveView] = useState<AppView>(
    matchedInitialAsset
      ? 'studio'
      : initialViewParam === 'gallery'
        ? 'gallery'
        : initialViewParam === 'materials' || initialViewParam === 'hdri'
          ? 'materials'
          : initialViewParam === 'api'
            ? 'api'
            : initialViewParam === 'roadmap'
              ? 'roadmap'
              : initialViewParam === 'knowledge'
                ? 'knowledge'
                : 'catalog',
  );
  const [assets, setAssets] = useState<ArchitecturalAsset[]>(INITIAL_TURKISH_ASSETS);
  const [libraryCounts, setLibraryCounts] = useState({ pbr: 206, hdri: 24 });
  const [selection, setSelection] = useState<SceneSelectionItem[]>([]);
  const [activeStudioAssetId, setActiveStudioAssetId] = useState<string>(
    matchedInitialAsset ? matchedInitialAsset.id : INITIAL_TURKISH_ASSETS[0].id,
  );
  const [activePbrMaterialId, setActivePbrMaterialId] = useState<string | undefined>(undefined);
  const [studioInitialFinishId, setStudioInitialFinishId] = useState<string | undefined>(undefined);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [discoveryPrefill, setDiscoveryPrefill] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  const [filters, setFilters] = useState<CatalogFilterState>({
    query: '',
    category: 'Tümü',
    subCategory: 'Tümü',
    productGroup: 'all',
    placement: 'all',
    source: 'all',
    sortBy: 'featured',
  });

  // Sync live catalog delta & AI/Blender selection from Express API (lightweight <1 KB delta)
  useEffect(() => {
    fetch('/api/v1/catalog/sync')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (data: {
          pbrCount?: number;
          hdriCount?: number;
          addedAssets?: ArchitecturalAsset[];
          roomRenderOverrides?: Record<string, string>;
        } | null) => {
          if (!data) return;
          if (typeof data.pbrCount === 'number' && typeof data.hdriCount === 'number') {
            setLibraryCounts({ pbr: data.pbrCount, hdri: data.hdriCount });
          }
          const added = Array.isArray(data.addedAssets) ? data.addedAssets : [];
          const overrides = data.roomRenderOverrides ?? {};
          const hasOverrides = Object.keys(overrides).length > 0;
          if (added.length > 0 || hasOverrides) {
            setAssets((prev) => {
              const existingIds = new Set(prev.map((a) => a.id));
              const nextAdded = added.filter((a) => !existingIds.has(a.id));
              const merged = [...nextAdded, ...prev];
              return hasOverrides
                ? merged.map((a) =>
                    overrides[a.id] ? { ...a, roomRenderUrl: overrides[a.id] } : a,
                  )
                : merged;
            });
          }
        },
      )
      .catch(() => {});

    fetch('/api/v1/selection')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.items)) {
          setSelection(data.items);
        }
      })
      .catch(() => {});
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? '' : prev));
    }, 2400);
  };

  const filteredAssets = useMemo(() => filterAssets(assets, filters), [assets, filters]);

  const activeStudioAsset = useMemo(
    () => assets.find((a) => a.id === activeStudioAssetId) ?? assets[0],
    [assets, activeStudioAssetId],
  );

  const selectedIds = useMemo(
    () => new Set(selection.map((item) => item.asset.id)),
    [selection],
  );

  const existingAssetIds = useMemo(() => new Set(assets.map((a) => a.id)), [assets]);

  const totalSelectionCount = useMemo(
    () => selection.reduce((sum, item) => sum + item.quantity, 0),
    [selection],
  );

  const handleAddToScene = async (
    asset: ArchitecturalAsset,
    finishId?: string,
    customFinish?: MaterialFinish,
  ) => {
    const resolvedFinishId = customFinish?.id || finishId || asset.defaultFinishId;

    setSelection((prev) => {
      const idx = prev.findIndex(
        (item) => item.asset.id === asset.id && item.finishId === resolvedFinishId,
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          customFinish: customFinish ?? next[idx].customFinish,
          quantity: Math.min(10, next[idx].quantity + 1),
        };
        return next;
      }
      return [
        ...prev,
        {
          asset,
          finishId: resolvedFinishId,
          customFinish,
          quantity: 1,
          addedBy: 'user',
        },
      ];
    });
    showToast(`"${asset.name}" sahneye eklendi.`);

    try {
      const res = await fetch('/api/v1/selection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add',
          assetId: asset.id,
          finishId: resolvedFinishId,
          customFinish,
          addedBy: 'user',
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.items)) {
          setSelection(data.items);
        }
      }
    } catch {}
  };

  const handleRemoveFromScene = async (assetId: string, finishId: string) => {
    setSelection((prev) =>
      prev.filter((item) => !(item.asset.id === assetId && item.finishId === finishId)),
    );
    try {
      await fetch('/api/v1/selection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'remove', assetId, finishId }),
      });
    } catch {}
  };

  const handleUpdateQuantity = async (
    assetId: string,
    finishId: string,
    quantity: number,
  ) => {
    if (quantity <= 0) {
      handleRemoveFromScene(assetId, finishId);
      return;
    }
    const clamped = Math.min(10, quantity);
    setSelection((prev) =>
      prev.map((item) =>
        item.asset.id === assetId && item.finishId === finishId
          ? { ...item, quantity: clamped }
          : item,
      ),
    );
    try {
      await fetch('/api/v1/selection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'setQuantity',
          assetId,
          finishId,
          quantity: clamped,
        }),
      });
    } catch {}
  };

  const handleClearScene = async () => {
    setSelection([]);
    try {
      await fetch('/api/v1/selection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'clear' }),
      });
    } catch {}
  };

  const handleInspectAsset = (asset: ArchitecturalAsset, finishId?: string) => {
    if (!existingAssetIds.has(asset.id)) {
      setAssets((prev) => [asset, ...prev]);
      fetch('/api/v1/catalog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ asset }),
      }).catch(() => {});
    }
    setActiveStudioAssetId(asset.id);
    setStudioInitialFinishId(finishId);
    setActiveView('studio');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddDiscoveredToCatalog = async (asset: ArchitecturalAsset) => {
    setAssets((prev) => (prev.some((a) => a.id === asset.id) ? prev : [asset, ...prev]));
    try {
      await fetch('/api/v1/catalog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ asset }),
      });
    } catch {}
    showToast(`"${asset.name}" kataloğa eklendi.`);
  };

  const handleBackToCatalog = (category?: AssetCategory | 'Tümü', productGroup?: string) => {
    if (category !== undefined || productGroup !== undefined) {
      setFilters((prev) => ({
        ...prev,
        query: '',
        category: category ?? prev.category,
        subCategory: 'Tümü',
        productGroup: productGroup ?? 'all',
      }));
    }
    setActiveView('catalog');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#09090B]">
      <Header
        activeView={activeView}
        onNavigate={(view) => {
          setActiveView(view);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        selectionCount={totalSelectionCount}
        onOpenSceneDrawer={() => setDrawerOpen(true)}
      />

      <main className="flex-1 w-full max-w-[1680px] mx-auto px-4 sm:px-5">
        {activeView === 'catalog' && (
          <CatalogSection
            assets={filteredAssets}
            allAssets={assets}
            totalCount={assets.length}
            filters={filters}
            selectedIds={selectedIds}
            onFilterChange={(next) => setFilters((prev) => ({ ...prev, ...next }))}
            onInspectAsset={handleInspectAsset}
            onAddToScene={(asset) => handleAddToScene(asset)}
            onOpenDiscoveryWithQuery={(q) => {
              setDiscoveryPrefill(q);
              setActiveView('discover');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        <Suspense fallback={<ViewLoadingFallback />}>
          {activeView === 'gallery' && (
            <MaterialGalleryView
              onToast={showToast}
              onOpenInShaderStudio={(material) => {
                setActivePbrMaterialId(material.id);
                setActiveView('materials');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}

          {activeView === 'materials' && (
            <PbrMaterialLibraryView
              onToast={showToast}
              initialTab={initialViewParam === 'hdri' ? 'hdri' : 'pbr'}
              initialMaterialId={activePbrMaterialId}
            />
          )}

          {activeView === 'studio' && (
            <StudioInspectorView
              assets={assets}
              activeAsset={activeStudioAsset}
              initialFinishId={studioInitialFinishId}
              onSelectAsset={(asset, finishId) => {
                setActiveStudioAssetId(asset.id);
                setStudioInitialFinishId(finishId);
              }}
              onAddToScene={(asset, finishId, customFinish) =>
                handleAddToScene(asset, finishId, customFinish)
              }
              onBackToCatalog={handleBackToCatalog}
              selectedIds={selectedIds}
            />
          )}

          {activeView === 'discover' && (
            <TurkishDiscoveryView
              initialQuery={discoveryPrefill}
              existingAssetIds={existingAssetIds}
              onAddDiscoveredToCatalog={handleAddDiscoveredToCatalog}
              onInspectAsset={handleInspectAsset}
            />
          )}

          {activeView === 'api' && (
            <AiBlenderApiView
              assets={assets}
              selection={selection}
              onAiSelectionApplied={(items) => {
                setSelection(items);
                showToast('AI seçimleri sahneye aktarıldı.');
              }}
              onOpenSceneDrawer={() => setDrawerOpen(true)}
            />
          )}

          {activeView === 'instructions' && (
            <MasterInstructionsView onSavedToast={(msg) => showToast(msg)} />
          )}

          {activeView === 'roadmap' && (
            <BetaRoadmapView
              onToast={(msg) => showToast(msg)}
              onOpenFloorplanCompiler={() => {
                setActiveView('api');
                window.setTimeout(() => {
                  document
                    .getElementById('floorplan-shell-compiler')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 150);
              }}
              onOpenSpatialQa={() => {
                setActiveView('api');
                window.setTimeout(() => {
                  document
                    .getElementById('spatial-qa-validator')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 150);
              }}
            />
          )}

          {activeView === 'knowledge' && (
            <SystemKnowledgeView assets={assets} onToast={(msg) => showToast(msg)} />
          )}
        </Suspense>
      </main>

      {/* Ultra-slim Minimal Footer */}
      <footer className="mt-8 border-t border-[#E5E7EB] bg-white">
        <div className="max-w-[1680px] mx-auto px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#71717A]">
          <span className="font-mono tabular-nums">
            MimarKatalog · {assets.length} 3D Varlık · {libraryCounts.pbr} PBR Shader ·{' '}
            {libraryCounts.hdri} HDRI · 1:1 Metrik Blender
          </span>
          <div className="flex items-center gap-4">
            <a href="/api/v1/catalog" target="_blank" rel="noopener noreferrer" className="hover:text-[#09090B]">
              Catalog JSON
            </a>
            <a href="/api/v1/materials" target="_blank" rel="noopener noreferrer" className="hover:text-[#09090B]">
              PBR Materials JSON
            </a>
            <a href="/api/v1/hdris" target="_blank" rel="noopener noreferrer" className="hover:text-[#09090B]">
              HDRI JSON
            </a>
            <a href="/llms.txt" target="_blank" rel="noopener noreferrer" className="hover:text-[#09090B]">
              llms.txt
            </a>
            <a href="/api/v1/manifest.json" target="_blank" rel="noopener noreferrer" className="hover:text-[#09090B]">
              MCP Manifest
            </a>
            <a href="/api/v1/master-instructions" target="_blank" rel="noopener noreferrer" className="hover:text-[#09090B]">
              MASTER.md API
            </a>
            <a href="/api/v1/system-registry.md" target="_blank" rel="noopener noreferrer" className="hover:text-[#09090B]">
              Sistem Hafızası (.md)
            </a>
          </div>
        </div>
      </footer>

      {drawerOpen && (
        <Suspense fallback={null}>
          <SceneDrawer
            open={drawerOpen}
            items={selection}
            onClose={() => setDrawerOpen(false)}
            onRemoveItem={handleRemoveFromScene}
            onUpdateQuantity={handleUpdateQuantity}
            onClearAll={handleClearScene}
          />
        </Suspense>
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-40 bg-[#09090B] text-white text-xs font-medium px-3.5 py-2.5 rounded-md shadow-lg border border-white/10"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
