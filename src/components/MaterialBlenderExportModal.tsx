import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Box,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Grid2x2,
  Image as ImageIcon,
  Layers,
  Plus,
  X,
} from 'lucide-react';
import {
  DEFAULT_PBR_TUNING,
  resolvePolyHavenMapUrls,
  type PbrMaterialAsset,
  type PbrResolution,
  type PbrTuningState,
} from '../lib/pbrMaterialLibrary';
import {
  buildProceduralExportMaps,
  buildProceduralMaterialReadme,
  canvasToPngBytes,
  getProceduralChannelPreviewUrls,
  getProceduralModalPreviewDataUrl,
} from '../lib/pbrProceduralCanvas';
import { buildZipArchive, utf8ToBytes } from '../lib/zipBuilder';
import {
  buildBlenderPbrPackageSpec,
  getPrimarySurfaceLabel,
} from '../lib/materialGalleryLogic';
import { ThreePbrMaterialViewport } from './ThreePbrMaterialViewport';

interface MaterialBlenderExportModalProps {
  material: PbrMaterialAsset;
  inBatch: boolean;
  onClose: () => void;
  onToggleBatch: (material: PbrMaterialAsset) => void;
  onOpenInShaderStudio?: (material: PbrMaterialAsset) => void;
  onToast: (message: string) => void;
}

type ModalPreviewMode = 'tiled-2x2' | 'single' | 'channels' | '3d';
type InspectChannelKey = 'diff' | 'nor_gl' | 'rough' | 'disp' | 'ao';

const CC0_RESOLUTIONS: PbrResolution[] = ['1k', '2k', '4k'];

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

export const MaterialBlenderExportModal: React.FC<MaterialBlenderExportModalProps> = ({
  material,
  inBatch,
  onClose,
  onToggleBatch,
  onOpenInShaderStudio,
  onToast,
}) => {
  const [previewMode, setPreviewMode] = useState<ModalPreviewMode>('tiled-2x2');
  const [resolution, setResolution] = useState<PbrResolution>('2k');
  const [markAsAsset, setMarkAsAsset] = useState(true);
  const [assignToSelected, setAssignToSelected] = useState(true);
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [exportingKey, setExportingKey] = useState<string | null>(null);
  const [previewImgFailed, setPreviewImgFailed] = useState(false);
  const [fourthSlotMode, setFourthSlotMode] = useState<'ao' | 'disp'>('ao');
  const [zoomedChannel, setZoomedChannel] = useState<InspectChannelKey | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const effectiveRes: PbrResolution =
    material.sourceKind === 'procedural-cycles' && resolution === '4k' ? '2k' : resolution;

  const pkgSpec = useMemo(
    () =>
      buildBlenderPbrPackageSpec(material, effectiveRes, {
        markAsAsset,
        assignToSelected,
      }),
    [material, effectiveRes, markAsAsset, assignToSelected],
  );

  const previewTuning: PbrTuningState = useMemo(
    () => ({
      ...DEFAULT_PBR_TUNING,
      resolution: effectiveRes,
      markAsAsset,
      assignToSelected,
    }),
    [effectiveRes, markAsAsset, assignToSelected],
  );

  const texturePreviewUrl = useMemo(() => {
    if (material.sourceKind === 'polyhaven-cc0' && material.polyHaven) {
      return resolvePolyHavenMapUrls(material.polyHaven, '1k').diffuseUrl;
    }
    return getProceduralModalPreviewDataUrl(material);
  }, [material]);

  const fallbackThumbUrl = useMemo(() => {
    if (material.sourceKind === 'polyhaven-cc0' && material.polyHaven) {
      return resolvePolyHavenMapUrls(material.polyHaven, '1k').thumbnailUrl;
    }
    return getProceduralModalPreviewDataUrl(material);
  }, [material]);

  const channelPreviewCards = useMemo(() => {
    if (previewMode !== 'channels') return [];
    if (material.sourceKind === 'polyhaven-cc0' && material.polyHaven) {
      const urls = resolvePolyHavenMapUrls(material.polyHaven, '1k');
      return [
        { key: 'diff' as const, title: 'Diffuse / Albedo', badge: 'sRGB', url: urls.diffuseUrl },
        { key: 'nor_gl' as const, title: 'NormalGL (OpenGL)', badge: 'Non-Color', url: urls.normalGlUrl },
        { key: 'rough' as const, title: 'Roughness', badge: 'Non-Color', url: urls.roughnessUrl },
        { key: 'disp' as const, title: 'Displacement', badge: 'Non-Color', url: urls.displacementUrl },
      ];
    }
    const maps = getProceduralChannelPreviewUrls(material);
    return [
      { key: 'diff' as const, title: 'Diffuse / Albedo', badge: 'sRGB', url: maps.diffuseUrl },
      { key: 'nor_gl' as const, title: 'NormalGL (OpenGL)', badge: 'Non-Color', url: maps.normalGlUrl },
      { key: 'rough' as const, title: 'Roughness', badge: 'Non-Color', url: maps.roughnessUrl },
      fourthSlotMode === 'ao'
        ? { key: 'ao' as const, title: 'Ambient Occlusion', badge: 'Non-Color', url: maps.aoUrl }
        : { key: 'disp' as const, title: 'Height / Disp.', badge: 'Non-Color', url: maps.heightUrl },
    ];
  }, [material, previewMode, fourthSlotMode]);

  const activeZoomCard = useMemo(
    () => (zoomedChannel ? channelPreviewCards.find((c) => c.key === zoomedChannel) ?? null : null),
    [zoomedChannel, channelPreviewCards],
  );

  const surfaceLabel = getPrimarySurfaceLabel(material);
  const proceduralPixelSize: 1024 | 2048 = effectiveRes === '1k' ? 1024 : 2048;

  const handleDownloadBlenderScript = () => {
    downloadTextFile(pkgSpec.scriptFilename, pkgSpec.blenderScript);
    onToast(`"${material.name}" Blender 5.3 PBR scripti indirildi.`);
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(pkgSpec.blenderScript);
      setCopied(true);
      onToast('Blender 5.3 Principled BSDF Python kodu kopyalandı.');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onToast('Pano erişimi engellendi; doğrudan .py dosyasını indirebilirsiniz.');
    }
  };

  const handleDownloadProceduralChannel = async (
    channel: InspectChannelKey,
    label: string,
  ) => {
    if (!pkgSpec.isProcedural || exportingKey) return;
    setExportingKey(channel);
    await new Promise((r) => window.setTimeout(r, 20));
    try {
      const maps = buildProceduralExportMaps(material, proceduralPixelSize, previewTuning);
      const canvasByChannel = {
        diff: maps.diffuseCanvas,
        nor_gl: maps.normalGlCanvas,
        rough: maps.roughnessCanvas,
        disp: maps.heightCanvas,
        ao: maps.aoCanvas,
      };
      const resLabel = proceduralPixelSize === 2048 ? '2k' : '1k';
      const bytes = await canvasToPngBytes(canvasByChannel[channel]);
      downloadBinaryFile(`${material.slug}_${channel}_${resLabel}.png`, bytes, 'image/png');
      onToast(`"${material.name}" ${label} (${resLabel.toUpperCase()} PNG) indirildi.`);
    } catch {
      onToast('Doku haritası üretilirken hata oluştu.');
    } finally {
      setExportingKey(null);
    }
  };

  const handleDownloadProceduralZip = async () => {
    if (!pkgSpec.isProcedural || exportingKey) return;
    setExportingKey('zip');
    await new Promise((r) => window.setTimeout(r, 25));
    try {
      const resLabel = proceduralPixelSize === 2048 ? '2k' : '1k';
      const maps = buildProceduralExportMaps(material, proceduralPixelSize, previewTuning);
      const [diffBytes, norBytes, roughBytes, dispBytes, aoBytes] = await Promise.all([
        canvasToPngBytes(maps.diffuseCanvas),
        canvasToPngBytes(maps.normalGlCanvas),
        canvasToPngBytes(maps.roughnessCanvas),
        canvasToPngBytes(maps.heightCanvas),
        canvasToPngBytes(maps.aoCanvas),
      ]);
      const readme = buildProceduralMaterialReadme(material, resLabel, previewTuning);
      const zipBytes = buildZipArchive([
        { filename: `${material.slug}_diff_${resLabel}.png`, data: diffBytes },
        { filename: `${material.slug}_nor_gl_${resLabel}.png`, data: norBytes },
        { filename: `${material.slug}_rough_${resLabel}.png`, data: roughBytes },
        { filename: `${material.slug}_disp_${resLabel}.png`, data: dispBytes },
        { filename: `${material.slug}_ao_${resLabel}.png`, data: aoBytes },
        {
          filename: pkgSpec.scriptFilename,
          data: utf8ToBytes(pkgSpec.blenderScript),
        },
        { filename: 'OKU_BENDEN.txt', data: utf8ToBytes(readme) },
      ]);
      downloadBinaryFile(pkgSpec.zipFilename, zipBytes, 'application/zip');
      onToast(`"${material.name}" 5'li PBR PNG (AO dahil) + Blender .py (.zip) indirildi.`);
    } catch {
      onToast('PBR .zip paketi oluşturulurken bir hata oluştu.');
    } finally {
      setExportingKey(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="gallery-pbr-modal-title"
        className="w-full max-w-[1060px] bg-white rounded-xl border border-[#E5E7EB] shadow-2xl overflow-hidden my-auto"
      >
        {/* Top Modal Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[#E5E7EB]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#52525B]">
              <span>{surfaceLabel}</span>
              {material.brandOrQuarry && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[#09090B]">{material.brandOrQuarry}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {material.commercialFormat ?? pkgSpec.tileDimensionLabel}
              </span>
            </div>
            <h2
              id="gallery-pbr-modal-title"
              className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#09090B] mt-0.5 leading-snug"
            >
              {material.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Pencereyi kapat"
            className="w-9 h-9 inline-flex items-center justify-center rounded-md text-[#52525B] hover:text-[#09090B] hover:bg-[#F4F4F5] transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Two-Column Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 max-h-[calc(90vh-76px)] overflow-y-auto">
          {/* LEFT: Seamless 2x2 Tile / Single / Live 3D Preview */}
          <div className="lg:col-span-6 p-5 bg-[#FAFAFA] border-b lg:border-b-0 lg:border-r border-[#E5E7EB] flex flex-col justify-between gap-4">
            <div className="space-y-3">
              {/* Preview Mode Segmented Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  role="group"
                  aria-label="Doku önizleme modu"
                  className="inline-flex items-center p-0.5 bg-white border border-[#E5E7EB] rounded-md"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewMode('tiled-2x2');
                      setZoomedChannel(null);
                    }}
                    aria-pressed={previewMode === 'tiled-2x2'}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                      previewMode === 'tiled-2x2'
                        ? 'bg-[#09090B] text-white'
                        : 'text-[#52525B] hover:text-[#09090B]'
                    }`}
                  >
                    <Grid2x2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>2×2</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewMode('single');
                      setZoomedChannel(null);
                    }}
                    aria-pressed={previewMode === 'single'}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                      previewMode === 'single'
                        ? 'bg-[#09090B] text-white'
                        : 'text-[#52525B] hover:text-[#09090B]'
                    }`}
                  >
                    <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Tekil</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewMode('channels');
                      setZoomedChannel(null);
                    }}
                    aria-pressed={previewMode === 'channels'}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                      previewMode === 'channels'
                        ? 'bg-[#09090B] text-white'
                        : 'text-[#52525B] hover:text-[#09090B]'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>PBR Kanallar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewMode('3d');
                      setZoomedChannel(null);
                    }}
                    aria-pressed={previewMode === '3d'}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                      previewMode === '3d'
                        ? 'bg-[#09090B] text-white'
                        : 'text-[#52525B] hover:text-[#09090B]'
                    }`}
                  >
                    <Box className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>3D PBR</span>
                  </button>
                </div>

                <span className="text-[11px] font-mono tabular-nums text-[#52525B] whitespace-nowrap">
                  {pkgSpec.tileDimensionLabel} · 1:1
                </span>
              </div>

              {/* Viewport Frame */}
              {previewMode === '3d' ? (
                <div className="min-h-[340px]">
                  <ThreePbrMaterialViewport material={material} tuning={previewTuning} />
                </div>
              ) : previewMode === 'channels' ? (
                <div
                  data-testid="pbr-channel-inspector"
                  className="aspect-square w-full rounded-lg border border-[#E5E7EB] bg-[#F4F4F5] p-2 flex flex-col gap-2"
                >
                  {activeZoomCard ? (
                    <div className="relative flex-1 rounded-md overflow-hidden border border-[#E5E7EB] bg-white">
                      <img
                        src={activeZoomCard.url}
                        alt={`${material.name} ${activeZoomCard.title} kanal haritası`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-[#09090B] bg-white/95 px-2 py-1 rounded border border-[#E5E7EB]">
                          {activeZoomCard.title} ·{' '}
                          <span className="font-mono text-[#52525B]">{activeZoomCard.badge}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setZoomedChannel(null)}
                          className="text-[11px] font-medium text-white bg-[#09090B]/90 hover:bg-[#09090B] px-2.5 py-1 rounded cursor-pointer"
                        >
                          4 Kanala Dön
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 grid-rows-2 gap-2 flex-1 min-h-0">
                      {channelPreviewCards.map((card, idx) => (
                        <div
                          key={card.key}
                          className="relative rounded-md overflow-hidden border border-[#E5E7EB] bg-white group"
                        >
                          <button
                            type="button"
                            onClick={() => setZoomedChannel(card.key)}
                            aria-label={`${card.title} haritasını büyüt`}
                            className="w-full h-full block cursor-zoom-in focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#2563EB]"
                          >
                            <img
                              src={card.url}
                              alt={`${material.name} ${card.title}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </button>

                          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent px-2 py-1.5 flex items-end justify-between gap-1">
                            <span className="text-[11px] font-medium text-white leading-tight truncate">
                              {card.title}
                            </span>
                            <span className="text-[10px] font-mono text-white/85 shrink-0">
                              {card.badge}
                            </span>
                          </div>

                          {pkgSpec.isProcedural && idx === 3 && (
                            <div className="absolute top-1.5 right-1.5 inline-flex bg-white/95 border border-[#E5E7EB] rounded p-0.5 text-[10px] font-mono">
                              <button
                                type="button"
                                onClick={() => setFourthSlotMode('ao')}
                                aria-pressed={fourthSlotMode === 'ao'}
                                className={`px-1.5 py-0.5 rounded cursor-pointer ${
                                  fourthSlotMode === 'ao'
                                    ? 'bg-[#09090B] text-white'
                                    : 'text-[#52525B] hover:text-[#09090B]'
                                }`}
                              >
                                AO
                              </button>
                              <button
                                type="button"
                                onClick={() => setFourthSlotMode('disp')}
                                aria-pressed={fourthSlotMode === 'disp'}
                                className={`px-1.5 py-0.5 rounded cursor-pointer ${
                                  fourthSlotMode === 'disp'
                                    ? 'bg-[#09090B] text-white'
                                    : 'text-[#52525B] hover:text-[#09090B]'
                                }`}
                              >
                                Height
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="relative aspect-square w-full rounded-lg overflow-hidden border border-[#E5E7EB] bg-[#F4F4F5]">
                  {previewImgFailed ? (
                    <div
                      className="w-full h-full flex items-center justify-center"
                      style={{
                        background: `radial-gradient(circle at 35% 30%, ${material.baseHex}, ${material.secondaryHex})`,
                      }}
                    >
                      <span className="text-xs font-medium text-white bg-black/45 px-3 py-1 rounded">
                        {material.name}
                      </span>
                    </div>
                  ) : previewMode === 'tiled-2x2' ? (
                    <div
                      aria-label={`${material.name} 2x2 dikişsiz döşeme önizlemesi`}
                      className="w-full h-full"
                      style={{
                        backgroundImage: `url("${texturePreviewUrl}")`,
                        backgroundRepeat: 'repeat',
                        backgroundSize: '50% 50%',
                      }}
                    >
                      {/* Hidden img for broken-url detection */}
                      <img
                        src={texturePreviewUrl}
                        alt=""
                        aria-hidden="true"
                        referrerPolicy="no-referrer"
                        onError={() => setPreviewImgFailed(true)}
                        className="sr-only"
                      />
                    </div>
                  ) : (
                    <img
                      src={fallbackThumbUrl}
                      alt={`${material.name} tekil PBR doku önizlemesi`}
                      referrerPolicy="no-referrer"
                      onError={() => setPreviewImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
              )}
            </div>

            {/* Physical Shader Specs */}
            <div className="grid grid-cols-4 gap-2 pt-3 border-t border-[#E5E7EB] text-center">
              <div>
                <div className="text-[11px] text-[#71717A]">Roughness</div>
                <div className="text-xs font-mono font-semibold text-[#09090B] tabular-nums">
                  {material.roughness.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#71717A]">Metallic</div>
                <div className="text-xs font-mono font-semibold text-[#09090B] tabular-nums">
                  {material.metalness.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#71717A]">IOR</div>
                <div className="text-xs font-mono font-semibold text-[#09090B] tabular-nums">
                  {material.ior.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#71717A]">Disp.</div>
                <div className="text-xs font-mono font-semibold text-[#09090B] tabular-nums">
                  {material.displacementScaleCm} cm
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT: Blender PBR Export Hub */}
          <div className="lg:col-span-6 p-5 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              {/* Architectural Description */}
              <div className="space-y-1.5">
                <p className="text-[13px] text-[#27272A] leading-relaxed">
                  {material.architecturalNote}
                </p>
                <div className="text-xs text-[#71717A]">
                  <span>Kullanım: {material.roomUses.join(' · ')}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{material.license}</span>
                </div>
              </div>

              {/* Resolution Selector */}
              <div className="flex items-center justify-between gap-3 py-3 border-y border-[#E5E7EB]">
                <div>
                  <div className="text-xs font-semibold text-[#09090B]">
                    Blender PBR Doku Çözünürlüğü
                  </div>
                  <div className="text-[11px] text-[#71717A]">
                    {pkgSpec.isProcedural
                      ? 'Dikişsiz 5 kanal PNG (AO dahil) + Principled BSDF .py'
                      : 'Poly Haven 4 kanal CC0 PBR haritaları + otomatik Blender .py'}
                  </div>
                </div>

                <div
                  role="group"
                  aria-label="Blender doku çözünürlüğü"
                  className="inline-flex items-center p-0.5 bg-[#F4F4F5] rounded-md shrink-0"
                >
                  {(pkgSpec.isProcedural ? (['1k', '2k'] as PbrResolution[]) : CC0_RESOLUTIONS).map(
                    (res) => (
                      <button
                        key={res}
                        type="button"
                        onClick={() => setResolution(res)}
                        aria-pressed={effectiveRes === res}
                        className={`px-3 py-1 text-xs font-mono font-medium rounded transition-colors cursor-pointer uppercase ${
                          effectiveRes === res
                            ? 'bg-white text-[#09090B] shadow-2xs'
                            : 'text-[#52525B] hover:text-[#09090B]'
                        }`}
                      >
                        {res}
                      </button>
                    ),
                  )}
                </div>
              </div>

              {/* Primary Blender Import Actions */}
              <div className="space-y-2.5">
                {pkgSpec.isProcedural ? (
                  <>
                    <button
                      type="button"
                      id="gallery-modal-zip-btn"
                      disabled={Boolean(exportingKey)}
                      onClick={handleDownloadProceduralZip}
                      className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 text-xs font-semibold text-white bg-[#09090B] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        {exportingKey === 'zip'
                          ? '5 Kanal PNG & Blender .py Hazırlanıyor…'
                          : `5’li PBR Doku Seti + Blender .py İndir (${effectiveRes.toUpperCase()} .zip)`}
                      </span>
                    </button>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        id="gallery-modal-py-btn"
                        onClick={handleDownloadBlenderScript}
                        className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-medium text-[#09090B] bg-white hover:bg-[#F4F4F5] border border-[#E5E7EB] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Blender .py İndir</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyScript}
                        className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-medium text-[#09090B] bg-white hover:bg-[#F4F4F5] border border-[#E5E7EB] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {copied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#16A34A]" aria-hidden="true" />
                            <span>Kopyalandı</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Kodu Kopyala</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleBatch(material)}
                        className={`col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                          inBatch
                            ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]'
                            : 'bg-white border-[#E5E7EB] text-[#09090B] hover:bg-[#F4F4F5]'
                        }`}
                      >
                        {inBatch ? (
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
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      id="gallery-modal-py-btn"
                      onClick={handleDownloadBlenderScript}
                      className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 text-xs font-semibold text-white bg-[#09090B] hover:bg-[#1D4ED8] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        Blender 5.3 PBR Malzeme (.py) İndir ({effectiveRes.toUpperCase()} CC0)
                      </span>
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={handleCopyScript}
                        className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-medium text-[#09090B] bg-white hover:bg-[#F4F4F5] border border-[#E5E7EB] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {copied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#16A34A]" aria-hidden="true" />
                            <span>Kopyalandı</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Kodu Kopyala</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleBatch(material)}
                        className={`inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                          inBatch
                            ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]'
                            : 'bg-white border-[#E5E7EB] text-[#09090B] hover:bg-[#F4F4F5]'
                        }`}
                      >
                        {inBatch ? (
                          <>
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Toplu Pakette</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Toplu Pakete Ekle</span>
                          </>
                        )}
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* 4-Channel PBR Map Table */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#09090B]">
                    Tekil PBR Kanal Haritaları ({effectiveRes.toUpperCase()})
                  </span>
                  <span className="text-[11px] text-[#71717A]">Principled BSDF uyumlu</span>
                </div>
                <div className="divide-y divide-[#F4F4F5] border border-[#E5E7EB] rounded-lg bg-white">
                  {pkgSpec.mapChannels.map((ch) => (
                    <div
                      key={ch.key}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-medium text-[#09090B] truncate">{ch.label}</span>
                        <span className="text-[11px] font-mono text-[#71717A] shrink-0">
                          {ch.colorSpace}
                        </span>
                      </div>

                      {pkgSpec.isProcedural ? (
                        <button
                          type="button"
                          disabled={Boolean(exportingKey)}
                          onClick={() => handleDownloadProceduralChannel(ch.key, ch.label)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Download className="w-3 h-3" aria-hidden="true" />
                          <span>{exportingKey === ch.key ? 'Üretiliyor…' : 'PNG İndir'}</span>
                        </button>
                      ) : (
                        <a
                          href={ch.externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline whitespace-nowrap shrink-0"
                        >
                          <span>JPG İndir</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Blender Import Checkboxes */}
              <div className="flex flex-wrap items-center gap-4 text-xs text-[#3F3F46]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={markAsAsset}
                    onChange={(e) => setMarkAsAsset(e.target.checked)}
                    className="accent-[#09090B]"
                  />
                  <span>Asset Browser’a işaretle</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={assignToSelected}
                    onChange={(e) => setAssignToSelected(e.target.checked)}
                    className="accent-[#09090B]"
                  />
                  <span>Seçili nesneye otomatik ata</span>
                </label>
              </div>

              {/* Concise Blender 5.3 Import Steps */}
              <div className="bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg p-3 text-[11px] text-[#52525B] space-y-1">
                <div className="font-semibold text-[#09090B]">Blender 5.3’e Nasıl Aktarılır?</div>
                <p className="leading-relaxed">
                  1. Blender’da <strong>Scripting</strong> sekmesini açıp indirilen{' '}
                  <span className="font-mono text-[#09090B]">.py</span> dosyasını çalıştırın (Run
                  Script). 2. Shader, 1:1 metrik UV ölçeği ({pkgSpec.tileDimensionLabel}) ve
                  Principled BSDF bağlantılarıyla otomatik kurulur.
                </p>
                <p className="leading-relaxed text-[#3F3F46]">
                  <strong className="font-medium text-[#09090B]">İpucu:</strong>{' '}
                  {material.blenderTip}
                </p>
              </div>
            </div>

            {/* Footer Controls: Code Disclosure + Open in Full 3D Shader Studio */}
            <div className="pt-3 border-t border-[#E5E7EB] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowCode((v) => !v)}
                  aria-expanded={showCode}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B] hover:text-[#09090B] cursor-pointer"
                >
                  <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {showCode ? 'Python kodunu gizle' : 'Blender Python kodunu incele'}
                  </span>
                </button>

                {onOpenInShaderStudio && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenInShaderStudio(material);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    <span>3D Shader Stüdyosunda Kalibre Et</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              {showCode && (
                <pre className="max-h-48 overflow-auto p-3 rounded-lg bg-[#09090B] text-[#E4E4E7] text-[11px] font-mono leading-relaxed">
                  {pkgSpec.blenderScript}
                </pre>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
