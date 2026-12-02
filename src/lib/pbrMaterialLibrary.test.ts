import test from 'node:test';
import assert from 'node:assert/strict';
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
} from './pbrMaterialLibrary';

test('TURKISH_PBR_MATERIALS ships 206 unique materials (120 CC0 + 86 procedural) across all 6 architectural categories', () => {
  assert.equal(TURKISH_PBR_MATERIALS.length, 206);

  const ids = new Set<string>();
  const slugs = new Set<string>();
  const polyHavenIds = new Set<string>();
  const categorySet = new Set<string>();
  let cc0Count = 0;
  let procCount = 0;

  for (const m of TURKISH_PBR_MATERIALS) {
    assert.ok(!ids.has(m.id), `Duplicate ID: ${m.id}`);
    assert.ok(!slugs.has(m.slug), `Duplicate slug: ${m.slug}`);
    ids.add(m.id);
    slugs.add(m.slug);
    categorySet.add(m.category);

    assert.ok(m.tileSizeCm.width >= 5 && m.tileSizeCm.height >= 5, `Invalid tileSizeCm on ${m.id}`);
    assert.ok(m.roughness >= 0 && m.roughness <= 1, `Invalid roughness on ${m.id}`);
    assert.ok(m.metalness >= 0 && m.metalness <= 1, `Invalid metalness on ${m.id}`);
    assert.ok(/^#[0-9A-Fa-f]{6}$/.test(m.baseHex), `Invalid baseHex on ${m.id}`);
    assert.ok(m.roomUses.length > 0, `Empty roomUses on ${m.id}`);

    if (m.sourceKind === 'polyhaven-cc0') {
      assert.ok(m.polyHaven?.assetId, `Missing polyHaven ref on ${m.id}`);
      assert.ok(!polyHavenIds.has(m.polyHaven.assetId), `Duplicate Poly Haven assetId: ${m.polyHaven.assetId}`);
      polyHavenIds.add(m.polyHaven.assetId);
      cc0Count += 1;
    } else {
      assert.ok(m.proceduralArchetype, `Missing proceduralArchetype on ${m.id}`);
      procCount += 1;
    }
  }

  assert.equal(cc0Count, 120);
  assert.equal(procCount, 86);

  for (const cat of PBR_CATEGORIES) {
    assert.ok(categorySet.has(cat), `Category missing materials: ${cat}`);
  }
});

test('resolvePolyHavenMapUrls produces exact verified 1k/2k/4k URLs including special suffix overrides', () => {
  const marble = resolvePolyHavenMapUrls({ assetId: 'marble_01' }, '2k');
  assert.equal(
    marble.diffuseUrl,
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/marble_01/marble_01_diff_2k.jpg',
  );
  assert.equal(
    marble.normalGlUrl,
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/marble_01/marble_01_nor_gl_2k.jpg',
  );
  assert.equal(
    marble.roughnessUrl,
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/marble_01/marble_01_rough_2k.jpg',
  );
  assert.equal(
    marble.displacementUrl,
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/marble_01/marble_01_disp_2k.jpg',
  );

  const leather = resolvePolyHavenMapUrls({ assetId: 'brown_leather', diffKey: 'albedo' }, '1k');
  assert.equal(
    leather.diffuseUrl,
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brown_leather/brown_leather_albedo_1k.jpg',
  );

  const tiledFloor = resolvePolyHavenMapUrls(
    { assetId: 'tiled_floor_001', diffKey: 'diffuse', dispKey: 'displacement' },
    '4k',
  );
  assert.equal(
    tiledFloor.diffuseUrl,
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/tiled_floor_001/tiled_floor_001_diffuse_4k.jpg',
  );
  assert.equal(
    tiledFloor.displacementUrl,
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/tiled_floor_001/tiled_floor_001_displacement_4k.jpg',
  );
});

test('filterPbrMaterials handles Turkish diacritics, Wave 4 laminate/bathroom/cabinetry searches, and all 16 brand/quarry groups across 206 items', () => {
  const byElazig = filterPbrMaterials(TURKISH_PBR_MATERIALS, {
    query: 'elazig visne',
    category: 'Doğal Taş & Mermer',
    source: 'procedural-cycles',
  });
  assert.equal(byElazig.length, 1);
  assert.equal(byElazig[0].id, 'tr-w3-elazig-visne-mermer');

  const byLaminat = filterPbrMaterials(TURKISH_PBR_MATERIALS, {
    query: 'laminat parke',
    category: 'Tümü',
    source: 'all',
  });
  assert.ok(byLaminat.length >= 16, `Expected >=16 Turkish laminate parquets, got ${byLaminat.length}`);

  const byCamsanSilver = filterPbrMaterials(TURKISH_PBR_MATERIALS, {
    query: 'camsan silver',
    category: 'Ahşap & Parke',
    source: 'all',
  });
  assert.ok(byCamsanSilver.some((m) => m.id === 'tr-w4-camsan-silver-8mm-gri-mese'));

  const byBanyoMermeri = filterPbrMaterials(TURKISH_PBR_MATERIALS, {
    query: 'banyo mermeri',
    category: 'Doğal Taş & Mermer',
    source: 'all',
  });
  assert.ok(byBanyoMermeri.length >= 4, `Expected >=4 bathroom marbles, got ${byBanyoMermeri.length}`);

  const bySupramat = filterPbrMaterials(TURKISH_PBR_MATERIALS, {
    query: 'supramat',
    category: 'Tümü',
    source: 'all',
  });
  assert.ok(bySupramat.length >= 3);
  assert.ok(bySupramat.some((m) => m.id === 'tr-w4-agt-supramat-kasmir-dolap'));
  assert.ok(bySupramat.some((m) => m.id === 'tr-w4-agt-supramat-antrasit-gri-dolap'));
  assert.ok(bySupramat.some((m) => m.id === 'tr-w4-agt-supramat-adacayi-orman-yesili'));

  const byCitalama = filterPbrMaterials(TURKISH_PBR_MATERIALS, {
    query: 'duvar citalama',
    category: 'Tümü',
    source: 'all',
  });
  assert.ok(byCitalama.some((m) => m.id === 'tr-w4-duvar-citalama-cift-sira-poliuretan'));

  assert.equal(TURKISH_BRAND_QUARRY_GROUPS.length, 16);
  // Every Turkish brand/quarry filter group matches multiple real materials
  for (const group of TURKISH_BRAND_QUARRY_GROUPS) {
    if (group.id === 'all') continue;
    const matched = filterPbrMaterials(TURKISH_PBR_MATERIALS, {
      query: '',
      category: 'Tümü',
      source: 'all',
      brandGroupId: group.id,
    });
    assert.ok(matched.length >= 2, `Brand group ${group.id} matched too few materials: ${matched.length}`);
  }

  const cc0Only = filterPbrMaterials(TURKISH_PBR_MATERIALS, {
    query: '',
    category: 'Tümü',
    source: 'polyhaven-cc0',
  });
  assert.equal(cc0Only.length, 120);

  const procOnly = filterPbrMaterials(TURKISH_PBR_MATERIALS, {
    query: '',
    category: 'Tümü',
    source: 'procedural-cycles',
  });
  assert.equal(procOnly.length, 86);
});

test('generateBlenderPbrShaderScript outputs complete Blender 4.x scripts for CC0 and all 86 procedural archetypes', () => {
  const parquet = TURKISH_PBR_MATERIALS.find((m) => m.id === 'tr-pbr-baliksirti-mese-parke')!;
  const pyParquet = generateBlenderPbrShaderScript(parquet, {
    ...DEFAULT_PBR_TUNING,
    resolution: '4k',
    uvScale: 1.25,
    tintHex: '#E8C59B',
    tintStrength: 0.25,
    markAsAsset: true,
    assignToSelected: true,
  });
  assert.ok(pyParquet.includes('import bpy'));
  assert.ok(pyParquet.includes('ShaderNodeBsdfPrincipled'));
  assert.ok(pyParquet.includes('herringbone_parquet_diff_4k.jpg'));
  assert.ok(pyParquet.includes('mat.asset_mark()'));

  // Brand & commercial format header included for Wave 4 Turkish laminate
  const camsan = TURKISH_PBR_MATERIALS.find((m) => m.id === 'tr-w4-camsan-silver-8mm-gri-mese')!;
  const pyCamsan = generateBlenderPbrShaderScript(camsan, DEFAULT_PBR_TUNING);
  assert.ok(pyCamsan.includes('Çamsan Entegre'));
  assert.ok(pyCamsan.includes('19.25×120 cm'));
  assert.ok(pyCamsan.includes('ShaderNodeTexBrick'));

  // Bookmatch bathroom marble uses PINGPONG mirror symmetry in Blender
  const statuario = TURKISH_PBR_MATERIALS.find((m) => m.id === 'tr-w4-statuario-bookmatch-60x120-banyo')!;
  const pyStatuario = generateBlenderPbrShaderScript(statuario, DEFAULT_PBR_TUNING);
  assert.ok(pyStatuario.includes('PINGPONG'));

  // All 86 procedural archetypes emit clean Blender 4.x node graphs
  const smoothOptics = new Set([
    'smoked_mirror_bronze',
    'low_e_arch_glass',
    'led_warm_cove_3000k',
    'turkish_backlit_onyx',
  ]);
  const procMaterials = TURKISH_PBR_MATERIALS.filter((m) => m.sourceKind === 'procedural-cycles');
  assert.equal(procMaterials.length, 86);

  for (const pm of procMaterials) {
    const py = generateBlenderPbrShaderScript(pm, DEFAULT_PBR_TUNING);
    assert.ok(py.includes(`def build_mat_${pm.slug}`), `Missing builder fn for ${pm.id}`);
    assert.ok(py.includes('ShaderNodeBsdfPrincipled'), `Missing BSDF for ${pm.id}`);
    assert.ok(py.includes('mat.asset_mark()'), `Missing asset_mark for ${pm.id}`);

    if (!smoothOptics.has(pm.proceduralArchetype ?? '')) {
      assert.ok(py.includes('ShaderNodeBump'), `Missing Bump for ${pm.id}`);
    }
    if (pm.proceduralArchetype === 'turkish_backlit_onyx') {
      assert.ok(py.includes('Subsurface Weight'), 'Backlit onyx must configure Cycles Subsurface');
      assert.ok(py.includes('Emission Strength'), 'Backlit onyx must configure backlit glow');
    }
    if (pm.proceduralArchetype === 'pool_turquoise_water') {
      assert.ok(py.includes('ShaderNodeVolumeAbsorption'));
    }
    if (pm.proceduralArchetype === 'low_e_arch_glass') {
      assert.ok(py.includes('ShaderNodeLightPath'));
    }
  }
});

test('all 16 PRESET_TURKISH_PALETTES reference valid IDs and batch script exports cleanly', () => {
  const byId = new Map(TURKISH_PBR_MATERIALS.map((m) => [m.id, m]));
  assert.equal(PRESET_TURKISH_PALETTES.length, 16);

  for (const palette of PRESET_TURKISH_PALETTES) {
    assert.ok(palette.materialIds.length >= 4, `Palette too small: ${palette.id}`);
    const resolved = palette.materialIds.map((id) => {
      const m = byId.get(id);
      assert.ok(m, `Unknown material ID ${id} in palette ${palette.id}`);
      return m;
    });
    const batchPy = generateBatchPbrLibraryScript(resolved, '2k', true);
    for (const m of resolved) {
      assert.ok(batchPy.includes(`build_mat_${m.slug}(tex_root)`), `Missing batch call for ${m.slug}`);
    }
  }
});
