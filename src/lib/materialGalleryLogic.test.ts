import test from 'node:test';
import assert from 'node:assert/strict';
import { TURKISH_PBR_MATERIALS } from './pbrMaterialLibrary';
import {
  DEFAULT_GALLERY_FILTERS,
  SURFACE_COLLECTIONS,
  buildBlenderPbrPackageSpec,
  computeSurfaceCollectionCounts,
  expandTurkishSurfaceQuery,
  filterMaterialGallery,
  getMaterialSurfaceCollections,
  getPrimarySurfaceLabel,
} from './materialGalleryLogic';

test('SURFACE_COLLECTIONS covers seramik, mermer, and laminant with rich Turkish texture counts', () => {
  const counts = computeSurfaceCollectionCounts(TURKISH_PBR_MATERIALS);
  assert.equal(counts.all, TURKISH_PBR_MATERIALS.length);
  assert.ok(counts.seramik >= 35, `Expected >= 35 seramik textures, got ${counts.seramik}`);
  assert.ok(counts.mermer >= 40, `Expected >= 40 mermer textures, got ${counts.mermer}`);
  assert.ok(counts.laminant >= 20, `Expected >= 20 laminant/parke textures, got ${counts.laminant}`);
  assert.ok(counts['duvar-dolap'] >= 20, `Expected >= 20 duvar-dolap textures, got ${counts['duvar-dolap']}`);
  assert.ok(counts['cephe-cati'] >= 15, `Expected >= 15 cephe-cati textures, got ${counts['cephe-cati']}`);
  assert.ok(counts['kumas-metal'] >= 20, `Expected >= 20 kumas-metal textures, got ${counts['kumas-metal']}`);
  assert.equal(SURFACE_COLLECTIONS.length, 7);

  // Every material must be classified into at least 1 surface collection
  for (const mat of TURKISH_PBR_MATERIALS) {
    const groups = getMaterialSurfaceCollections(mat);
    assert.ok(groups.length >= 1, `Material ${mat.id} has no surface collection`);
    assert.ok(getPrimarySurfaceLabel(mat).length > 0);
  }
});

test('expandTurkishSurfaceQuery handles colloquial Turkish spellings like "laminant" -> "laminat"', () => {
  assert.deepEqual(expandTurkishSurfaceQuery('laminant parke'), ['laminat', 'parke']);
  assert.deepEqual(expandTurkishSurfaceQuery('Çamsan Silver'), ['camsan', 'silver']);
  assert.deepEqual(expandTurkishSurfaceQuery(''), []);
});

test('filterMaterialGallery returns accurate sets for seramik, mermer, laminant, room, and sort modes', () => {
  const laminantQueryResults = filterMaterialGallery(TURKISH_PBR_MATERIALS, {
    ...DEFAULT_GALLERY_FILTERS,
    query: 'laminant',
  });
  assert.ok(
    laminantQueryResults.length >= 12,
    `Expected >= 12 results when searching "laminant", got ${laminantQueryResults.length}`,
  );
  assert.ok(
    laminantQueryResults.some((m) => m.id === 'tr-w4-camsan-silver-8mm-gri-mese'),
    'Çamsan Silver must appear when searching "laminant"',
  );

  const seramikBathroom = filterMaterialGallery(TURKISH_PBR_MATERIALS, {
    ...DEFAULT_GALLERY_FILTERS,
    collection: 'seramik',
    room: 'banyo',
  });
  assert.ok(seramikBathroom.length >= 15, `Expected >= 15 bathroom ceramics, got ${seramikBathroom.length}`);

  const mermerGlossy = filterMaterialGallery(TURKISH_PBR_MATERIALS, {
    ...DEFAULT_GALLERY_FILTERS,
    collection: 'mermer',
    sortBy: 'glossy-first',
  });
  assert.ok(mermerGlossy.length >= 40);
  assert.ok(
    mermerGlossy[0].roughness <= mermerGlossy[mermerGlossy.length - 1].roughness,
    'glossy-first sort must order lowest roughness first',
  );

  const laminantTab = filterMaterialGallery(TURKISH_PBR_MATERIALS, {
    ...DEFAULT_GALLERY_FILTERS,
    collection: 'laminant',
  });
  assert.ok(laminantTab.length >= 20, `Expected >= 20 laminate/parquet floors, got ${laminantTab.length}`);
  assert.ok(
    !laminantTab.some((m) => m.id === 'tr-proc-fluted-walnut-slat' || m.id === 'tr-pbr-dogal-mese-kaplama'),
    'Wall slats and furniture veneers must not leak into Laminat & Parke',
  );
  assert.ok(
    laminantTab[0].id.startsWith('tr-w4-'),
    'Featured Turkish laminate brands should lead the Laminat & Parke collection',
  );

  const matteSorted = filterMaterialGallery(TURKISH_PBR_MATERIALS, {
    ...DEFAULT_GALLERY_FILTERS,
    collection: 'laminant',
    sortBy: 'matte-first',
  });
  assert.ok(
    matteSorted[0].roughness >= matteSorted[matteSorted.length - 1].roughness,
    'matte-first sort must order highest roughness first',
  );
});

test('buildBlenderPbrPackageSpec emits valid Blender 4.x .py script and 4 PBR channels for both CC0 and procedural materials', () => {
  const cc0Mat = TURKISH_PBR_MATERIALS.find((m) => m.sourceKind === 'polyhaven-cc0');
  const procMat = TURKISH_PBR_MATERIALS.find((m) => m.id === 'tr-w4-camsan-silver-8mm-gri-mese');
  assert.ok(cc0Mat && procMat);

  const cc0Spec = buildBlenderPbrPackageSpec(cc0Mat, '2k', {
    markAsAsset: true,
    assignToSelected: true,
  });
  assert.equal(cc0Spec.isProcedural, false);
  assert.equal(cc0Spec.mapChannels.length, 4);
  assert.ok(cc0Spec.mapChannels.every((c) => Boolean(c.externalUrl?.startsWith('https://dl.polyhaven.org/'))));
  assert.ok(cc0Spec.blenderScript.includes('ShaderNodeBsdfPrincipled'));
  assert.ok(cc0Spec.scriptFilename.endsWith('_2k.py'));

  const procSpec = buildBlenderPbrPackageSpec(procMat, '2k', {
    markAsAsset: true,
    assignToSelected: false,
  });
  assert.equal(procSpec.isProcedural, true);
  assert.equal(procSpec.mapChannels.length, 5);
  assert.ok(procSpec.mapChannels.some((c) => c.key === 'ao'));
  assert.ok(procSpec.blenderScript.includes('import bpy'));
  assert.ok(procSpec.blenderScript.includes('_ao_'));
  assert.ok(procSpec.zipFilename.endsWith('_2k_pbr.zip'));
});
