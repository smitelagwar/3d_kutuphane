import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { ArchitecturalAsset } from '../lib/catalogTypes';
import {
  DEFAULT_PERSISTENT_KNOWLEDGE_STORE,
  FEATURE_GROUP_LABELS_TR,
  KNOWLEDGE_SCOPE_LABELS_TR,
  KNOWLEDGE_STATUS_LABELS_TR,
  buildSystemKnowledgeSnapshot,
  renderSystemKnowledgeMarkdown,
  type KnowledgeEntryScope,
  type KnowledgeEntryStatus,
  type SystemFeatureCapability,
  type SystemKnowledgeSnapshot,
} from '../lib/systemKnowledgeRegistry';

interface SystemKnowledgeViewProps {
  assets: ArchitecturalAsset[];
  onToast?: (msg: string) => void;
}

type KnowledgeTab = 'inventory' | 'api-files' | 'changelog' | 'handoff';
type CapabilityGroupFilter = 'all' | SystemFeatureCapability['group'];
type StatusFilter = 'all' | KnowledgeEntryStatus;

const STATUS_TEXT_CLASS: Record<KnowledgeEntryStatus, string> = {
  active: 'text-emerald-700',
  updated: 'text-[#1D4ED8]',
  planned: 'text-[#52525B]',
  deprecated: 'text-amber-700',
  removed: 'text-red-700',
};

export const SystemKnowledgeView: React.FC<SystemKnowledgeViewProps> = ({
  assets,
  onToast,
}) => {
  const initialSnapshot = useMemo(
    () => buildSystemKnowledgeSnapshot(assets, DEFAULT_PERSISTENT_KNOWLEDGE_STORE),
    [assets],
  );

  const [snapshot, setSnapshot] = useState<SystemKnowledgeSnapshot>(initialSnapshot);
  const [activeTab, setActiveTab] = useState<KnowledgeTab>('inventory');
  const [groupFilter, setGroupFilter] = useState<CapabilityGroupFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  // Add-entry form state (persists to workspace /SYSTEM_KNOWLEDGE_BASE.json)
  const [formTitle, setFormTitle] = useState('');
  const [formStatus, setFormStatus] = useState<KnowledgeEntryStatus>('active');
  const [formScope, setFormScope] = useState<KnowledgeEntryScope>('ai-blender');
  const [formSummary, setFormSummary] = useState('');
  const [formAiNotes, setFormAiNotes] = useState('');
  const [formFiles, setFormFiles] = useState('');
  const [formError, setFormError] = useState('');
  const [savingEntry, setSavingEntry] = useState(false);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

  useEffect(() => {
    let cancelled = false;
    setIsSyncing(true);
    fetch('/api/v1/system-registry')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: SystemKnowledgeSnapshot | null) => {
        if (!cancelled && data && data.liveMetrics && Array.isArray(data.registryEntries)) {
          setSnapshot(data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsSyncing(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handoffMarkdown = useMemo(
    () => renderSystemKnowledgeMarkdown(snapshot, origin),
    [snapshot, origin],
  );

  const handoffJson = useMemo(() => JSON.stringify(snapshot, null, 2), [snapshot]);

  const normalizedSearch = searchQuery.trim().toLocaleLowerCase('tr-TR');

  const filteredCapabilities = useMemo(() => {
    return snapshot.capabilities.filter((cap) => {
      if (groupFilter !== 'all' && cap.group !== groupFilter) return false;
      if (!normalizedSearch) return true;
      const hay = [
        cap.title,
        cap.summary,
        cap.audience,
        ...cap.details,
        ...cap.keyFiles,
        ...cap.endpoints,
      ]
        .join(' ')
        .toLocaleLowerCase('tr-TR');
      return hay.includes(normalizedSearch);
    });
  }, [snapshot.capabilities, groupFilter, normalizedSearch]);

  const filteredEntries = useMemo(() => {
    return snapshot.registryEntries.filter((entry) => {
      if (statusFilter !== 'all' && entry.status !== statusFilter) return false;
      if (!normalizedSearch) return true;
      const hay = [
        entry.title,
        entry.summary,
        entry.aiNotes,
        entry.date,
        KNOWLEDGE_STATUS_LABELS_TR[entry.status],
        KNOWLEDGE_SCOPE_LABELS_TR[entry.scope],
        ...entry.affectedFiles,
      ]
        .join(' ')
        .toLocaleLowerCase('tr-TR');
      return hay.includes(normalizedSearch);
    });
  }, [snapshot.registryEntries, statusFilter, normalizedSearch]);

  const handleCopy = async (id: string, text: string, toastMsg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      onToast?.(toastMsg);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      onToast?.('Pano erişimi engellendi.');
    }
  };

  const handleDownload = (filename: string, content: string, mime: string) => {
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

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = formTitle.trim();
    const summary = formSummary.trim();
    if (title.length < 3) {
      setFormError('Başlık en az 3 karakter olmalıdır.');
      return;
    }
    if (summary.length < 5) {
      setFormError('Kısa özet en az 5 karakter olmalıdır.');
      return;
    }
    setFormError('');
    setSavingEntry(true);
    try {
      const affectedFiles = formFiles
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch('/api/v1/system-registry/entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          status: formStatus,
          scope: formScope,
          summary,
          aiNotes: formAiNotes.trim(),
          affectedFiles,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data?.error || 'Kayıt eklenemedi.');
        return;
      }
      if (data?.snapshot) {
        setSnapshot(data.snapshot);
      }
      setFormTitle('');
      setFormSummary('');
      setFormAiNotes('');
      setFormFiles('');
      onToast?.('Bilgi havuzu kaydı diske (SYSTEM_KNOWLEDGE_BASE.json) eklendi.');
    } catch {
      setFormError('Sunucu bağlantısı kurulamadı.');
    } finally {
      setSavingEntry(false);
    }
  };

  const handleUpdateEntryStatus = async (id: string, nextStatus: KnowledgeEntryStatus) => {
    try {
      const res = await fetch(`/api/v1/system-registry/entries/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (res.ok && data?.snapshot) {
        setSnapshot(data.snapshot);
        onToast?.(`Kayıt durumu "${KNOWLEDGE_STATUS_LABELS_TR[nextStatus]}" olarak güncellendi.`);
      }
    } catch {
      onToast?.('Durum güncellenemedi.');
    }
  };

  const handleDeleteEntry = async (id: string, title: string) => {
    try {
      const res = await fetch(`/api/v1/system-registry/entries/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (res.ok && data?.snapshot) {
        setSnapshot(data.snapshot);
        onToast?.(`"${title}" kaydı havuzdan kaldırıldı.`);
      }
    } catch {
      onToast?.('Kayıt silinemedi.');
    }
  };

  const m = snapshot.liveMetrics;

  return (
    <section
      aria-labelledby="system-knowledge-heading"
      className="py-8 max-w-[1200px] mx-auto space-y-6"
    >
      {/* Editorial Header & Single Primary Action */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#E5E7EB] pb-5">
        <div className="max-w-3xl space-y-1.5">
          <p className="text-xs font-mono text-[#1D4ED8] font-medium">
            Canlı Sistem Hafızası · AI Devir &amp; Sürekli Güncellenen Bilgi Havuzu
          </p>
          <h1
            id="system-knowledge-heading"
            className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[#09090B] leading-tight text-balance"
          >
            MimarKatalog Sistem Envanteri ve Yapay Zekâ Bilgi Havuzu
          </h1>
          <p className="text-[13.5px] text-[#52525B] leading-relaxed">
            Bu sayfa hem bu siteyi başka bir yapay zekâda düzenlerken hem de Blender 5.3 / MCP
            ajanları projeyi kullanırken sistemde neler olduğunu tek seferde görmesi için canlı
            tutulan bilgi havuzudur. Tüm sayılar kod tabanından anlık okunur; eklenen, güncellenen
            veya kaldırılan özellikler kalıcı olarak{' '}
            <code className="font-mono text-[#09090B]">SYSTEM_KNOWLEDGE_BASE.json</code> dosyasına
            işlenir.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              handleCopy(
                'handoff-md',
                handoffMarkdown,
                'Tüm AI Devir Paketi Markdown olarak panoya kopyalandı.',
              )
            }
            className="inline-flex items-center gap-2 h-9 px-4 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            {copiedId === 'handoff-md' ? (
              <>
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>AI Devir Paketi Kopyalandı</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>AI Devir Paketi Kopyala (.md)</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() =>
              handleDownload(
                'mimarkatalog-system-knowledge.md',
                handoffMarkdown,
                'text/markdown;charset=utf-8',
              )
            }
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-[#09090B] bg-white hover:bg-[#F4F4F5] border border-[#E5E7EB] rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>.md İndir</span>
          </button>
          <button
            type="button"
            onClick={() =>
              handleDownload(
                'mimarkatalog-system-knowledge.json',
                handoffJson,
                'application/json;charset=utf-8',
              )
            }
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-[#09090B] bg-white hover:bg-[#F4F4F5] border border-[#E5E7EB] rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>JSON İndir</span>
          </button>
        </div>
      </div>

      {/* Live Inventory Metric Strip (Single Flat Row, Tabular Figures) */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl px-5 py-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <div>
          <p className="text-[11px] text-[#71717A]">3D Varlık</p>
          <p className="mt-0.5 text-lg font-mono font-semibold tabular-nums text-[#09090B]">
            {m.totalAssets}
          </p>
          <p className="text-[11px] text-[#52525B] tabular-nums">{m.totalCategories} kategori</p>
        </div>
        <div>
          <p className="text-[11px] text-[#71717A]">PBR Shader</p>
          <p className="mt-0.5 text-lg font-mono font-semibold tabular-nums text-[#09090B]">
            {m.totalPbrMaterials}
          </p>
          <p className="text-[11px] text-[#52525B] tabular-nums">{m.totalPbrCategories} yüzey grubu</p>
        </div>
        <div>
          <p className="text-[11px] text-[#71717A]">HDRI Işık</p>
          <p className="mt-0.5 text-lg font-mono font-semibold tabular-nums text-[#09090B]">
            {m.totalHdris}
          </p>
          <p className="text-[11px] text-[#52525B] tabular-nums">{m.totalHdriCategories} atmosfer</p>
        </div>
        <div>
          <p className="text-[11px] text-[#71717A]">Spatial QA</p>
          <p className="mt-0.5 text-lg font-mono font-semibold tabular-nums text-[#09090B]">
            {m.totalSpatialQaCodes}
          </p>
          <p className="text-[11px] text-[#52525B]">hata denetim sınıfı</p>
        </div>
        <div>
          <p className="text-[11px] text-[#71717A]">REST / MCP API</p>
          <p className="mt-0.5 text-lg font-mono font-semibold tabular-nums text-[#09090B]">
            {m.totalApiEndpoints}
          </p>
          <p className="text-[11px] text-[#52525B]">canlı uç nokta</p>
        </div>
        <div>
          <p className="text-[11px] text-[#71717A]">Havuz Kaydı</p>
          <p className="mt-0.5 text-lg font-mono font-semibold tabular-nums text-[#09090B]">
            {snapshot.registryEntries.length}
          </p>
          <p className="text-[11px] text-[#52525B] truncate">
            {isSyncing ? 'Eşitleniyor...' : 'Diske kalıcı kayıt'}
          </p>
        </div>
      </div>

      {/* Primary Section Tabs + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Sistem hafızası bölümleri"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0"
        >
          {(
            [
              {
                id: 'inventory',
                label: `Özellik & AI Envanteri (${snapshot.capabilities.length})`,
              },
              {
                id: 'api-files',
                label: `API & Dosya Haritası (${snapshot.apiRoutes.length})`,
              },
              {
                id: 'changelog',
                label: `Canlı Bilgi Havuzu (${snapshot.registryEntries.length})`,
              },
              { id: 'handoff', label: 'AI Devir Paketi (.md)' },
            ] as Array<{ id: KnowledgeTab; label: string }>
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap tabular-nums border ${
                  active
                    ? 'bg-[#09090B] text-white border-[#09090B]'
                    : 'bg-white text-[#52525B] border-[#E5E7EB] hover:text-[#09090B] hover:bg-[#F4F4F5]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {(activeTab === 'inventory' || activeTab === 'changelog') && (
          <div className="relative w-full md:w-72 shrink-0">
            <Search
              className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="knowledge-search" className="sr-only">
              Bilgi havuzunda ara
            </label>
            <input
              id="knowledge-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Özellik, API, dosya veya not ara..."
              className="w-full h-8 pl-8 pr-3 text-xs bg-white border border-[#D4D4D8] rounded-md text-[#09090B] placeholder:text-[#71717A] focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
        )}
      </div>

      {/* TAB 1: Active Features & AI Capabilities Inventory */}
      {activeTab === 'inventory' && (
        <div className="space-y-6">
          {/* Group Filter Buttons */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { id: 'all', label: 'Tüm Modüller' },
                { id: 'core-app', label: FEATURE_GROUP_LABELS_TR['core-app'] },
                { id: 'ai-blender', label: FEATURE_GROUP_LABELS_TR['ai-blender'] },
                { id: 'spatial-qa', label: FEATURE_GROUP_LABELS_TR['spatial-qa'] },
                { id: 'pbr-hdri', label: FEATURE_GROUP_LABELS_TR['pbr-hdri'] },
                { id: 'api-infra', label: FEATURE_GROUP_LABELS_TR['api-infra'] },
              ] as Array<{ id: CapabilityGroupFilter; label: string }>
            ).map((grp) => (
              <button
                key={grp.id}
                type="button"
                onClick={() => setGroupFilter(grp.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  groupFilter === grp.id
                    ? 'bg-[#E5E7EB] text-[#09090B]'
                    : 'text-[#52525B] hover:text-[#09090B] hover:bg-[#F4F4F5]'
                }`}
              >
                {grp.label}
              </button>
            ))}
          </div>

          {filteredCapabilities.length === 0 ? (
            <div className="bg-white border border-dashed border-[#D4D4D8] rounded-xl py-8 px-4 text-center text-xs text-[#52525B]">
              Aramanızla eşleşen sistem modülü bulunamadı.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filteredCapabilities.map((cap, idx) => (
                <article
                  key={cap.id}
                  className="bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#71717A]">
                      <span>{FEATURE_GROUP_LABELS_TR[cap.group]}</span>
                      <span className="font-mono font-medium text-[#1D4ED8] shrink-0">
                        {cap.audience}
                      </span>
                    </div>

                    <h2 className="text-[15px] font-semibold text-[#09090B] leading-snug">
                      <span className="font-mono text-xs text-[#71717A] mr-1.5 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      {cap.title}
                    </h2>

                    <p className="text-[13px] text-[#3F3F46] leading-relaxed">{cap.summary}</p>

                    <ul className="space-y-1.5 pl-4 list-disc text-[12.5px] text-[#52525B] leading-relaxed">
                      {cap.details.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-3 border-t border-[#F4F4F5] space-y-1.5 text-[11px] font-mono text-[#52525B]">
                    <div className="truncate" title={cap.keyFiles.join(', ')}>
                      <span className="text-[#71717A]">Dosyalar: </span>
                      {cap.keyFiles.join(' · ')}
                    </div>
                    {cap.endpoints.length > 0 && (
                      <div className="truncate text-[#1D4ED8]" title={cap.endpoints.join(', ')}>
                        <span className="text-[#71717A]">API: </span>
                        {cap.endpoints.join(' · ')}
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* Blender 5.3 Invariants & Live Category Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-semibold text-[#09090B]">
                Kırılmaz Blender 5.3 &amp; Proje Kuralları (Başka AI Düzenlerken Bozmayacağı İlkeler)
              </h2>
              <ul className="space-y-2 pl-4 list-disc text-xs text-[#3F3F46] leading-relaxed">
                {snapshot.blender53Invariants.map((rule, i) => (
                  <li key={i}>{rule}</li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-semibold text-[#09090B]">
                Canlı 3D Katalog Dağılımı ({m.totalAssets} Varlık)
              </h2>
              <div className="divide-y divide-[#F4F4F5] text-xs">
                {m.categoriesBreakdown.map((row) => (
                  <div key={row.category} className="py-1.5 flex items-center justify-between gap-2">
                    <span className="text-[#3F3F46]">{row.category}</span>
                    <span className="font-mono tabular-nums font-medium text-[#09090B]">
                      {row.count}
                    </span>
                  </div>
                ))}
              </div>
              <div className="pt-2 border-t border-[#E5E7EB] text-[11px] font-mono text-[#52525B]">
                Kaynaklar:{' '}
                {m.sourceBreakdown.map((s) => `${s.source} (${s.count})`).join(' · ')}
              </div>
            </div>
          </div>

          {/* 15 Spatial QA Codes Quick Reference */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#09090B]">
                Otomatik Mekânsal Denetçi — Desteklenen {snapshot.spatialQaCodes.length} Hata Kodu
              </h2>
              <span className="text-[11px] font-mono text-[#52525B]">
                GET /api/v1/spatial-qa/blender-script · POST /api/v1/spatial-qa/repair-plan
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2 text-xs">
              {snapshot.spatialQaCodes.map((item) => (
                <div
                  key={item.code}
                  className="py-1.5 border-b border-[#F4F4F5] flex items-center justify-between gap-2"
                >
                  <code className="font-mono text-[11px] text-[#1D4ED8]">{item.code}</code>
                  <span className="text-[#3F3F46] text-right">{item.labelTr}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: API Endpoints & Codebase Architecture Map */}
      {activeTab === 'api-files' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#09090B]">
                Tüm Canlı REST / MCP Uç Noktaları ({snapshot.apiRoutes.length})
              </h2>
              <span className="text-[11px] font-mono text-[#52525B]">
                CORS: * · Port 3000 · server.ts
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#FAFAFA] text-[11px] font-semibold text-[#52525B]">
                    <th className="py-2.5 px-4 w-20">Metot</th>
                    <th className="py-2.5 px-4">Yol</th>
                    <th className="py-2.5 px-4">Amaç</th>
                    <th className="py-2.5 px-4">Yapay Zekâ Kullanımı</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F4F4F5]">
                  {snapshot.apiRoutes.map((r) => (
                    <tr key={`${r.method}-${r.path}`} className="hover:bg-[#FAFAFA]">
                      <td className="py-2.5 px-4 font-mono font-semibold text-[#09090B]">
                        {r.method}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[#1D4ED8] whitespace-nowrap">
                        {r.path}
                      </td>
                      <td className="py-2.5 px-4 text-[#3F3F46]">{r.purpose}</td>
                      <td className="py-2.5 px-4 text-[#52525B]">{r.aiUsage}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5E7EB]">
              <h2 className="text-sm font-semibold text-[#09090B]">
                Kod Mimarisi &amp; Dosya Haritası (Başka AI Düzenleme Rehberi)
              </h2>
            </div>
            <div className="divide-y divide-[#F4F4F5]">
              {snapshot.codebaseMap.map((mod) => (
                <div key={mod.path} className="px-5 py-3.5 space-y-1 text-xs">
                  <code className="font-mono font-semibold text-[#09090B]">{mod.path}</code>
                  <p className="text-[#3F3F46] leading-relaxed">{mod.role}</p>
                  <p className="text-[#71717A]">Dikkat: {mod.editCaution}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Living Change Log & Persistent Feature Lifecycle Pool */}
      {activeTab === 'changelog' && (
        <div className="space-y-6">
          {/* Persistent Add Form */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-[#09090B]">
                Bilgi Havuzuna Yeni Özellik, Güncelleme veya Kaldırma Kaydı Ekle
              </h2>
              <p className="text-xs text-[#52525B] mt-1">
                Buraya eklediğiniz her kayıt proje kökündeki{' '}
                <code className="font-mono text-[#09090B]">SYSTEM_KNOWLEDGE_BASE.json</code>{' '}
                dosyasına kaydedilir ve <code className="font-mono">/api/v1/system-registry.md</code>{' '}
                çıktısına anında yansır.
              </p>
            </div>

            <form onSubmit={handleAddEntry} className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-6 space-y-1">
                  <label htmlFor="kb-title" className="block text-xs font-medium text-[#09090B]">
                    Özellik / Değişiklik Başlığı
                  </label>
                  <input
                    id="kb-title"
                    type="text"
                    value={formTitle}
                    onChange={(e) => {
                      setFormTitle(e.target.value);
                      if (formError) setFormError('');
                    }}
                    placeholder="Örn: JSON Kat Planı → 3D Kabuk Derleyicisi eklendi"
                    className="w-full h-9 px-3 text-xs bg-[#FAFAFA] border border-[#D4D4D8] rounded-md text-[#09090B] placeholder:text-[#71717A] focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                  />
                </div>

                <div className="md:col-span-3 space-y-1">
                  <label htmlFor="kb-status" className="block text-xs font-medium text-[#09090B]">
                    Yaşam Döngüsü Durumu
                  </label>
                  <select
                    id="kb-status"
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as KnowledgeEntryStatus)}
                    className="w-full h-9 px-2.5 text-xs bg-[#FAFAFA] border border-[#D4D4D8] rounded-md text-[#09090B] focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                  >
                    {(Object.keys(KNOWLEDGE_STATUS_LABELS_TR) as KnowledgeEntryStatus[]).map(
                      (st) => (
                        <option key={st} value={st}>
                          {KNOWLEDGE_STATUS_LABELS_TR[st]}
                        </option>
                      ),
                    )}
                  </select>
                </div>

                <div className="md:col-span-3 space-y-1">
                  <label htmlFor="kb-scope" className="block text-xs font-medium text-[#09090B]">
                    Sistem Kapsamı
                  </label>
                  <select
                    id="kb-scope"
                    value={formScope}
                    onChange={(e) => setFormScope(e.target.value as KnowledgeEntryScope)}
                    className="w-full h-9 px-2.5 text-xs bg-[#FAFAFA] border border-[#D4D4D8] rounded-md text-[#09090B] focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                  >
                    {(Object.keys(KNOWLEDGE_SCOPE_LABELS_TR) as KnowledgeEntryScope[]).map(
                      (sc) => (
                        <option key={sc} value={sc}>
                          {KNOWLEDGE_SCOPE_LABELS_TR[sc]}
                        </option>
                      ),
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-6 space-y-1">
                  <label htmlFor="kb-summary" className="block text-xs font-medium text-[#09090B]">
                    Ne Eklendi / Güncellendi / Çıkarıldı?
                  </label>
                  <input
                    id="kb-summary"
                    type="text"
                    value={formSummary}
                    onChange={(e) => {
                      setFormSummary(e.target.value);
                      if (formError) setFormError('');
                    }}
                    placeholder="Özelliğin amacı ve davranışını tek-iki cümlede net yazın..."
                    className="w-full h-9 px-3 text-xs bg-[#FAFAFA] border border-[#D4D4D8] rounded-md text-[#09090B] placeholder:text-[#71717A] focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                  />
                </div>
                <div className="md:col-span-6 space-y-1">
                  <label htmlFor="kb-ainotes" className="block text-xs font-medium text-[#09090B]">
                    Yapay Zekâ Notu (Başka AI neye dikkat etmeli?)
                  </label>
                  <input
                    id="kb-ainotes"
                    type="text"
                    value={formAiNotes}
                    onChange={(e) => setFormAiNotes(e.target.value)}
                    placeholder="Örn: Eski /api/v1/old-route kaldırıldı, yerine /api/v1/new-route kullan..."
                    className="w-full h-9 px-3 text-xs bg-[#FAFAFA] border border-[#D4D4D8] rounded-md text-[#09090B] placeholder:text-[#71717A] focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="flex-1 space-y-1">
                  <label htmlFor="kb-files" className="block text-xs font-medium text-[#09090B]">
                    İlgili Dosyalar (virgülle ayırın, isteğe bağlı)
                  </label>
                  <input
                    id="kb-files"
                    type="text"
                    value={formFiles}
                    onChange={(e) => setFormFiles(e.target.value)}
                    placeholder="Örn: server.ts, src/lib/floorplanCompiler.ts"
                    className="w-full h-9 px-3 text-xs font-mono bg-[#FAFAFA] border border-[#D4D4D8] rounded-md text-[#09090B] placeholder:text-[#71717A] focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingEntry}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-[#09090B] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{savingEntry ? 'Kaydediliyor...' : 'Havuza Kaydet'}</span>
                </button>
              </div>

              {formError && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {formError}
                </p>
              )}
            </form>
          </div>

          {/* Status Filter Strip */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {(
                [
                  { id: 'all', label: `Tümü (${snapshot.registryEntries.length})` },
                  ...(Object.keys(KNOWLEDGE_STATUS_LABELS_TR) as KnowledgeEntryStatus[]).map(
                    (st) => ({
                      id: st,
                      label: `${KNOWLEDGE_STATUS_LABELS_TR[st]} (${
                        snapshot.registryEntries.filter((e) => e.status === st).length
                      })`,
                    }),
                  ),
                ] as Array<{ id: StatusFilter; label: string }>
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                    statusFilter === f.id
                      ? 'bg-[#E5E7EB] text-[#09090B]'
                      : 'text-[#52525B] hover:text-[#09090B] hover:bg-[#F4F4F5]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] font-mono text-[#71717A] tabular-nums">
              Son kayıt: {snapshot.lastRegistryUpdate.slice(0, 10)}
            </span>
          </div>

          {/* Registry Entries List */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl divide-y divide-[#F4F4F5]">
            {filteredEntries.length === 0 ? (
              <p className="py-8 px-4 text-center text-xs text-[#52525B]">
                Bu filtrede henüz bilgi havuzu kaydı yok.
              </p>
            ) : (
              filteredEntries.map((entry) => (
                <div key={entry.id} className="p-4 sm:p-5 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="font-mono tabular-nums text-[#71717A]">{entry.date}</span>
                      <span aria-hidden="true" className="text-[#D4D4D8]">
                        ·
                      </span>
                      <span className={`font-semibold ${STATUS_TEXT_CLASS[entry.status]}`}>
                        {KNOWLEDGE_STATUS_LABELS_TR[entry.status]}
                      </span>
                      <span aria-hidden="true" className="text-[#D4D4D8]">
                        ·
                      </span>
                      <span className="text-[#52525B]">{KNOWLEDGE_SCOPE_LABELS_TR[entry.scope]}</span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <label htmlFor={`status-${entry.id}`} className="sr-only">
                        {entry.title} durumunu değiştir
                      </label>
                      <select
                        id={`status-${entry.id}`}
                        value={entry.status}
                        onChange={(e) =>
                          handleUpdateEntryStatus(entry.id, e.target.value as KnowledgeEntryStatus)
                        }
                        className="h-7 px-2 text-[11px] bg-[#FAFAFA] border border-[#E5E7EB] rounded text-[#3F3F46] cursor-pointer focus:outline-none focus:border-[#1D4ED8]"
                      >
                        {(Object.keys(KNOWLEDGE_STATUS_LABELS_TR) as KnowledgeEntryStatus[]).map(
                          (st) => (
                            <option key={st} value={st}>
                              {KNOWLEDGE_STATUS_LABELS_TR[st]}
                            </option>
                          ),
                        )}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleDeleteEntry(entry.id, entry.title)}
                        aria-label={`${entry.title} kaydını sil`}
                        className="p-1.5 text-[#71717A] hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <h3 className="text-sm font-semibold text-[#09090B]">{entry.title}</h3>
                  <p className="text-[#3F3F46] leading-relaxed">{entry.summary}</p>
                  {entry.aiNotes && (
                    <p className="text-[#52525B] leading-relaxed">
                      <strong className="font-semibold text-[#09090B]">AI Notu:</strong>{' '}
                      {entry.aiNotes}
                    </p>
                  )}
                  {entry.affectedFiles.length > 0 && (
                    <p className="font-mono text-[11px] text-[#71717A]">
                      Dosyalar: {entry.affectedFiles.join(' · ')}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Mandatory AI Maintenance Contract */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-2.5">
            <h2 className="text-sm font-semibold text-[#09090B]">
              Başka Yapay Zekâlar İçin Zorunlu Güncelleme Protokolü
            </h2>
            <p className="text-xs text-[#52525B]">
              Bu siteyi gelecekte Claude, Gemini, Cursor veya başka bir AI ajanı ile düzenlediğinizde
              aşağıdaki protokol bilgi havuzunun her zaman güncel kalmasını sağlar:
            </p>
            <ul className="space-y-1.5 pl-4 list-disc text-xs text-[#3F3F46] leading-relaxed">
              {snapshot.aiMaintenanceContract.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* TAB 4: Full AI Handoff Markdown Preview & Live Machine Endpoints */}
      {activeTab === 'handoff' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h2 className="text-sm font-semibold text-[#09090B]">
                  Canlı AI Devir Paketi (Markdown)
                </h2>
                <p className="text-xs text-[#52525B]">
                  Bu metni doğrudan başka bir AI sohbetinin ilk mesajına yapıştırın veya aşağıdaki
                  canlı URL’leri verin — sistemdeki tüm özellikleri, dosyaları ve kuralları anında
                  öğrenir.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
                <a
                  href="/api/v1/system-registry.md"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#1D4ED8] hover:underline"
                >
                  <span>/api/v1/system-registry.md</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
                <a
                  href="/api/v1/system-registry"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#1D4ED8] hover:underline"
                >
                  <span>/api/v1/system-registry</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              </div>
            </div>

            <pre className="text-xs font-mono leading-relaxed bg-[#111318] text-[#E5E9F0] p-4 rounded-lg overflow-x-auto max-h-[540px] whitespace-pre-wrap">
              <code>{handoffMarkdown}</code>
            </pre>
          </div>
        </div>
      )}
    </section>
  );
};
