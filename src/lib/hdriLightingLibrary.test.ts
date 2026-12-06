import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_HDRI_RIG_CONFIG,
  HDRI_CATEGORIES,
  TURKISH_ARCH_HDRIS,
  filterHdriAssets,
  generateBlenderHdriLightingScript,
  resolvePolyHavenHdriUrls,
} from './hdriLightingLibrary';

test('TURKISH_ARCH_HDRIS ships 24 unique CC0 HDRIs across all 5 architectural lighting categories', () => {
  assert.equal(TURKISH_ARCH_HDRIS.length, 24);

  const ids = new Set<string>();
  const phIds = new Set<string>();
  const cats = new Set<string>();

  for (const h of TURKISH_ARCH_HDRIS) {
    assert.ok(!ids.has(h.id), `Duplicate HDRI id: ${h.id}`);
    assert.ok(!phIds.has(h.polyHavenId), `Duplicate Poly Haven HDRI id: ${h.polyHavenId}`);
    ids.add(h.id);
    phIds.add(h.polyHavenId);
    cats.add(h.category);

    assert.ok(h.dynamicRangeEv >= 6 && h.dynamicRangeEv <= 30, `Invalid EV on ${h.id}`);
    assert.ok(h.colorTempKelvin >= 2500 && h.colorTempKelvin <= 10000, `Invalid Kelvin on ${h.id}`);
    assert.ok(h.bestFor.length >= 2, `Empty bestFor on ${h.id}`);
  }

  for (const cat of HDRI_CATEGORIES) {
    assert.ok(cats.has(cat), `Category missing HDRIs: ${cat}`);
  }
});

test('resolvePolyHavenHdriUrls produces exact verified Poly Haven EXR/HDR & CDN preview URLs', () => {
  const urls = resolvePolyHavenHdriUrls('venice_sunset', '4k', 'exr');
  assert.equal(
    urls.downloadUrl,
    'https://dl.polyhaven.org/file/ph-assets/HDRIs/exr/4k/venice_sunset_4k.exr',
  );
  assert.equal(
    urls.thumbnailUrl,
    'https://cdn.polyhaven.com/asset_img/thumbs/venice_sunset.png?width=512',
  );
  assert.equal(
    urls.previewImageUrl,
    'https://cdn.polyhaven.com/asset_img/primary/venice_sunset.png?height=720',
  );
});

test('filterHdriAssets handles Turkish diacritics and category filtering cleanly', () => {
  const golden = filterHdriAssets(TURKISH_ARCH_HDRIS, 'altin saat', 'Tümü');
  assert.ok(golden.some((h) => h.id === 'hdri-venice-sunset'));

  const blueHour = filterHdriAssets(TURKISH_ARCH_HDRIS, 'blue hour', 'Mavi Saat & Gece Villa');
  assert.equal(blueHour.length, 1);
  assert.equal(blueHour[0].id, 'hdri-kloppenheim-07-puresky');

  const nightCategory = filterHdriAssets(TURKISH_ARCH_HDRIS, '', 'Mavi Saat & Gece Villa');
  assert.equal(nightCategory.length, 4);

  const studioAll = filterHdriAssets(TURKISH_ARCH_HDRIS, '', 'İç Mekan & Stüdyo');
  assert.equal(studioAll.length, 5);
});

test('generateBlenderHdriLightingScript supports CC0 HDRI, Nishita Physical Sky, Shift-Lens & Video Motion modes', () => {
  const sunset = TURKISH_ARCH_HDRIS.find((h) => h.id === 'hdri-venice-sunset')!;

  // 1. CC0 HDRI + Villa Orbit 9:16 Reels Video
  const orbitPy = generateBlenderHdriLightingScript(sunset, {
    ...DEFAULT_HDRI_RIG_CONFIG,
    resolution: '4k',
    format: 'exr',
    aspectPreset: '9:16',
    lensMm: 24,
    videoMotion: 'villa_orbit',
    cameraVisibleBackground: false,
  });
  assert.ok(orbitPy.includes('ShaderNodeTexEnvironment'));
  assert.ok(orbitPy.includes('venice_sunset_4k.exr'));
  assert.ok(orbitPy.includes('ShaderNodeLightPath'));
  assert.ok(orbitPy.includes('scene.render.resolution_x = 1080'));
  assert.ok(orbitPy.includes('scene.render.resolution_y = 1920'));
  assert.ok(orbitPy.includes('scene.view_settings.view_transform = "AgX"'));
  assert.ok(orbitPy.includes('MimarKatalog_Orbit_Pivot'));
  assert.ok(orbitPy.includes('cam_data.shift_y'));

  // 2. Physical Nishita Sky + Slow Dolly 16:9 4K Video
  const nishitaPy = generateBlenderHdriLightingScript(sunset, {
    ...DEFAULT_HDRI_RIG_CONFIG,
    useNishitaPhysicalSky: true,
    nishitaElevationDeg: 26,
    aspectPreset: '16:9',
    lensMm: 35,
    videoMotion: 'slow_dolly',
  });
  assert.ok(nishitaPy.includes('ShaderNodeTexSky'));
  assert.ok(nishitaPy.includes('sky.sky_type = "MULTIPLE_SCATTERING"'));
  assert.ok(nishitaPy.includes('sky.sky_type = "NISHITA"'));
  assert.ok(nishitaPy.includes('_ensure_world_node_tree'));
  assert.ok(nishitaPy.includes('_enable_best_cycles_gpu'));
  assert.ok(nishitaPy.includes('channelbags'));
  assert.ok(nishitaPy.includes('scene.render.resolution_x = 3840'));
  assert.ok(nishitaPy.includes('scene.render.resolution_y = 2160'));
  assert.ok(nishitaPy.includes('kp.interpolation = "BEZIER"'));
});
