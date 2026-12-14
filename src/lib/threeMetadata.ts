import type { ArchitecturalAsset } from './catalogTypes';

/**
 * Pure browser- and Node-safe helper that builds the unified Three.js metadata block
 * included on every catalog asset API response so Three.js AI agents never have to
 * guess GLB URLs, metric dimensions, or pivot grounding rules.
 */
export function buildAssetThreeJsMetadata(
  asset: ArchitecturalAsset,
  baseUrl: string,
) {
  const cleanBase = baseUrl.replace(/\/$/, '');
  const isComposedRoom = asset.archetype === 'composed_room' && Boolean(asset.composedRoom);
  const wM = Number((asset.dimensionsCm.width / 100).toFixed(4));
  const hM = Number((asset.dimensionsCm.height / 100).toFixed(4));
  const dM = Number((asset.dimensionsCm.depth / 100).toFixed(4));
  const mountHeightM =
    asset.dimensionsCm.mountHeight !== undefined
      ? Number((asset.dimensionsCm.mountHeight / 100).toFixed(4))
      : asset.placement === 'wall-mounted'
        ? 1.1
        : 0;

  return {
    glbUrl: `${cleanBase}/api/v1/catalog/${asset.id}/model.glb`,
    shellGlbUrl: isComposedRoom
      ? `${cleanBase}/api/v1/catalog/${asset.id}/model.glb?shellOnly=1`
      : undefined,
    snippetUrl: `${cleanBase}/api/v1/catalog/${asset.id}/three-snippet`,
    sdkImportUrl: `${cleanBase}/api/v1/three/sdk.mjs`,
    targetSizeMeters: { width: wM, height: hM, depth: dM },
    placement: asset.placement,
    pivot:
      asset.placement === 'ceiling'
        ? 'top-center (y=0 at ceiling plane)'
        : asset.placement === 'wall-mounted'
          ? 'back-bottom-center (z=0 flush wall, y=0 bottom)'
          : 'bottom-center (y=0 flush floor)',
    recommendedMountHeightM: mountHeightM,
    frontRotationYDeg: asset.modelSource?.frontRotationYDeg ?? 0,
    isComposedRoom,
    oneLineSdkCall: `const { group } = await mk.loadAsset('${asset.id}', { position: [0, ${mountHeightM}, 0] }); scene.add(group);`,
  };
}
