import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { NodeIO } from '@gltf-transform/core';
import { INITIAL_TURKISH_ASSETS as ARCHITECTURAL_CATALOG } from './catalogData';
import { TURKISH_PBR_MATERIALS } from './pbrMaterialLibrary';
import { TURKISH_ARCH_HDRIS as HDRI_LIGHTING_LIBRARY } from './hdriLightingLibrary';
import { FLOORPLAN_PRESETS, compileFloorplanGeometry } from './floorplanShellCompiler';
import { APARTMENT_PRESETS } from './apartmentPresets';
import { compileApartmentBuilding } from './apartmentCompiler';
import { generateLlmsTxt } from './catalogLogic';
import { buildAssetThreeJsMetadata } from './threeMetadata';
import {
  exportProceduralAssetToGlbBuffer,
  packGltfJsonWithResourcesToGlb,
} from './serverThreeGlbExporter';
import {
  blenderCmToThreeM,
  compileApartmentToThreeGlb,
  compileFloorplanToThreeGlb,
} from './threeArchitecturalGlb';
import {
  buildThreeHdriDescriptor,
  buildThreeMaterialDescriptor,
  generateSelectionThreeScenePayload,
  generateSingleAssetThreeSnippet,
  generateThreeJsAiMasterPrompt,
  generateThreeJsSdkModule,
  kelvinToHex,
} from './threeSdkGenerator';

const BASE_URL = 'http://localhost:3000';
const catalogById = new Map(ARCHITECTURAL_CATALOG.map((a) => [a.id, a]));
const nodeIo = new NodeIO();

async function assertValidGlb(
  buf: Buffer,
  label: string,
  minMeshes = 1,
): Promise<{ meshCount: number; primitiveCount: number; minY: number; maxY: number }> {
  assert.ok(Buffer.isBuffer(buf), `${label}: must return a Buffer`);
  assert.ok(buf.byteLength > 200, `${label}: GLB too small (${buf.byteLength} bytes)`);
  assert.equal(buf.toString('ascii', 0, 4), 'glTF', `${label}: invalid glTF magic header`);
  assert.equal(buf.readUInt32LE(4), 2, `${label}: expected glTF version 2`);
  assert.equal(buf.readUInt32LE(8), buf.byteLength, `${label}: header length mismatch`);

  const doc = await nodeIo.readBinary(new Uint8Array(buf));
  const meshes = doc.getRoot().listMeshes();
  assert.ok(
    meshes.length >= minMeshes,
    `${label}: expected at least ${minMeshes} meshes, got ${meshes.length}`,
  );

  let primitiveCount = 0;
  let minY = Infinity;
  let maxY = -Infinity;
  let totalVertices = 0;

  const visitNode = (node: ReturnType<ReturnType<typeof doc.getRoot>['listNodes']>[number], parentWorldY: number) => {
    const t = node.getTranslation();
    const s = node.getScale();
    const worldY = parentWorldY + t[1];
    const mesh = node.getMesh();
    if (mesh) {
      for (const prim of mesh.listPrimitives()) {
        primitiveCount += 1;
        const pos = prim.getAttribute('POSITION');
        assert.ok(pos, `${label}: primitive missing POSITION attribute`);
        const arr = pos.getArray();
        assert.ok(arr && arr.length >= 9, `${label}: primitive has too few vertices`);
        totalVertices += arr.length / 3;
        for (let i = 0; i < arr.length; i += 3) {
          const x = arr[i];
          const y = arr[i + 1];
          const z = arr[i + 2];
          assert.ok(
            Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z),
            `${label}: non-finite vertex coordinate detected`,
          );
          const wy = worldY + y * s[1];
          if (wy < minY) minY = wy;
          if (wy > maxY) maxY = wy;
        }
      }
    }
    for (const child of node.listChildren()) {
      visitNode(child, worldY);
    }
  };

  for (const scene of doc.getRoot().listScenes()) {
    for (const child of scene.listChildren()) {
      visitNode(child, 0);
    }
  }

  assert.ok(primitiveCount >= 1, `${label}: no primitives exported`);
  assert.ok(totalVertices >= 3, `${label}: no vertices exported`);

  return { meshCount: meshes.length, primitiveCount, minY, maxY };
}

test('All 1,006 catalog assets emit complete Three.js metadata & universal GLB URLs', () => {
  assert.ok(ARCHITECTURAL_CATALOG.length >= 1000, `Expected >= 1000 catalog assets, got ${ARCHITECTURAL_CATALOG.length}`);
  const seenIds = new Set<string>();
  for (const asset of ARCHITECTURAL_CATALOG) {
    assert.ok(!seenIds.has(asset.id), `Duplicate asset id: ${asset.id}`);
    seenIds.add(asset.id);
    const meta = buildAssetThreeJsMetadata(asset, BASE_URL);
    assert.equal(meta.glbUrl, `${BASE_URL}/api/v1/catalog/${asset.id}/model.glb`);
    assert.equal(meta.sdkImportUrl, `${BASE_URL}/api/v1/three/sdk.mjs`);
    assert.ok(meta.targetSizeMeters.width > 0, `${asset.id}: width must be > 0`);
    assert.ok(meta.targetSizeMeters.height > 0, `${asset.id}: height must be > 0`);
    assert.ok(meta.targetSizeMeters.depth > 0, `${asset.id}: depth must be > 0`);
    assert.ok(meta.pivot.length > 5, `${asset.id}: pivot description missing`);
    assert.ok(meta.oneLineSdkCall.includes(asset.id), `${asset.id}: oneLineSdkCall missing asset id`);
    if (asset.archetype === 'composed_room' && asset.composedRoom) {
      assert.equal(meta.isComposedRoom, true);
      assert.equal(meta.shellGlbUrl, `${BASE_URL}/api/v1/catalog/${asset.id}/model.glb?shellOnly=1`);
    }
  }
});

test('ALL procedural TR CAD & composed_room assets (100% coverage) export valid glTF 2.0 binary GLBs', async () => {
  const proceduralAssets = ARCHITECTURAL_CATALOG.filter(
    (a) => !a.modelSource?.gltfUrl || a.archetype === 'composed_room',
  );
  assert.ok(
    proceduralAssets.length >= 180,
    `Expected >= 180 procedural/composed assets, got ${proceduralAssets.length}`,
  );

  let trCadCount = 0;
  let composedCount = 0;

  for (const asset of proceduralAssets) {
    const glb = await exportProceduralAssetToGlbBuffer(asset, catalogById, {
      bypassCache: true,
    });
    await assertValidGlb(glb, `asset:${asset.id}`, 1);

    if (asset.archetype === 'composed_room' && asset.composedRoom) {
      composedCount += 1;
      // Verify shellOnly=1 mode also exports a clean architectural shell GLB
      const shellGlb = await exportProceduralAssetToGlbBuffer(asset, catalogById, {
        shellOnly: true,
        bypassCache: true,
      });
      await assertValidGlb(shellGlb, `asset:${asset.id}:shellOnly`, 1);
    } else {
      trCadCount += 1;
    }
  }

  assert.ok(trCadCount >= 115, `Expected >= 115 TR CAD assets exported, got ${trCadCount}`);
  assert.ok(composedCount >= 60, `Expected >= 60 composed rooms exported, got ${composedCount}`);
});

test('Blender Z-up cm -> Three.js Y-up meters coordinate transform preserves right-handedness', () => {
  assert.deepEqual(blenderCmToThreeM(100, 0, 0), [1, 0, 0]);
  assert.deepEqual(blenderCmToThreeM(0, 200, 0), [0, 0, -2]);
  assert.deepEqual(blenderCmToThreeM(0, 0, 300), [0, 3, 0]);
  assert.deepEqual(blenderCmToThreeM(450, 320, 285), [4.5, 2.85, -3.2]);
});

test('ALL Floorplan presets compile to valid Three.js Y-up binary GLBs & scene descriptors', async () => {
  assert.ok(FLOORPLAN_PRESETS.length >= 4, `Expected >= 4 floorplan presets, got ${FLOORPLAN_PRESETS.length}`);
  for (const preset of FLOORPLAN_PRESETS) {
    const compiled = compileFloorplanGeometry(preset.plan);
    const { glbBuffer, sceneDescriptor } = await compileFloorplanToThreeGlb(compiled);
    const stats = await assertValidGlb(glbBuffer, `floorplan:${preset.id}`, 5);
    assert.ok(stats.maxY > 2.0, `floorplan:${preset.id}: expected positive Y height > 2m, got ${stats.maxY}`);
    assert.equal(sceneDescriptor.coordinateSystem, 'world_meters_y_up');
    assert.ok(sceneDescriptor.stories.length >= 1, `floorplan:${preset.id}: expected >= 1 story`);
    const allRooms = sceneDescriptor.stories.flatMap((s) => s.rooms);
    assert.ok(allRooms.length >= 1, `floorplan:${preset.id}: expected >= 1 room`);
    assert.ok(sceneDescriptor.cameras.length >= 1, `floorplan:${preset.id}: expected >= 1 camera`);
    for (const room of allRooms) {
      assert.equal(room.centerM.length, 3);
      assert.ok(room.areaM2 > 0);
    }
  }
});

test('ALL Multi-Story Apartment presets compile to valid Three.js Y-up binary GLBs & Y-up furnishing manifests', async () => {
  assert.ok(APARTMENT_PRESETS.length >= 5, `Expected >= 5 apartment presets, got ${APARTMENT_PRESETS.length}`);
  for (const preset of APARTMENT_PRESETS) {
    const compiled = compileApartmentBuilding(preset.input);
    const { glbBuffer, sceneDescriptor } = await compileApartmentToThreeGlb(compiled);
    const stats = await assertValidGlb(glbBuffer, `apartment:${preset.id}`, 20);
    assert.ok(stats.maxY > 8.0, `apartment:${preset.id}: expected multi-story height > 8m, got ${stats.maxY}`);
    assert.equal(sceneDescriptor.coordinateSystem, 'world_meters_y_up');
    assert.ok(sceneDescriptor.metrics.totalFloorCount >= 2, `apartment:${preset.id}: expected >= 2 floors`);
    const allManifestRooms = Object.values(sceneDescriptor.aiFurnishingManifestThreeJs.roomsByFloor).flat();
    assert.ok(
      allManifestRooms.length >= 4,
      `apartment:${preset.id}: expected >= 4 furnishable rooms in manifest, got ${allManifestRooms.length}`,
    );
    assert.ok(
      sceneDescriptor.cameras.length >= 2,
      `apartment:${preset.id}: expected >= 2 cameras`,
    );
  }
});

test('ALL 206 PBR materials generate complete Three.js material descriptors', () => {
  assert.ok(TURKISH_PBR_MATERIALS.length >= 200, `Expected >= 200 PBR materials, got ${TURKISH_PBR_MATERIALS.length}`);
  let polyHavenCount = 0;
  let proceduralCount = 0;

  for (const mat of TURKISH_PBR_MATERIALS) {
    const desc = buildThreeMaterialDescriptor(mat, BASE_URL, '2k');
    assert.equal(desc.id, mat.id);
    assert.ok(desc.tileSizeMeters.width > 0 && desc.tileSizeMeters.height > 0);
    assert.match(desc.threeParams.color, /^#[0-9a-fA-F]{6}$/);
    assert.ok(desc.oneLineSdkCall.includes(mat.id));
    if (mat.sourceKind === 'polyhaven-cc0') {
      polyHavenCount += 1;
      assert.ok(desc.maps.diffuseUrl?.startsWith('https://'), `${mat.id}: missing diffuseUrl`);
      assert.ok(desc.maps.normalGlUrl?.startsWith('https://'), `${mat.id}: missing normalGlUrl`);
      assert.ok(desc.maps.roughnessUrl?.startsWith('https://'), `${mat.id}: missing roughnessUrl`);
    } else {
      proceduralCount += 1;
      assert.ok(desc.proceduralCanvasRecipe !== null, `${mat.id}: missing proceduralCanvasRecipe`);
      assert.ok(desc.proceduralCanvasRecipe.patternFamily.length > 0);
    }
  }

  assert.ok(polyHavenCount >= 110, `Expected >= 110 Poly Haven materials, got ${polyHavenCount}`);
  assert.ok(proceduralCount >= 80, `Expected >= 80 procedural Turkish materials, got ${proceduralCount}`);
});

test('ALL 24 HDRIs generate complete Three.js lighting & sun rig descriptors', () => {
  assert.ok(HDRI_LIGHTING_LIBRARY.length >= 24, `Expected >= 24 HDRIs, got ${HDRI_LIGHTING_LIBRARY.length}`);
  assert.match(kelvinToHex(3200), /^#[0-9a-fA-F]{6}$/);
  assert.match(kelvinToHex(6500), /^#[0-9a-fA-F]{6}$/);

  for (const hdri of HDRI_LIGHTING_LIBRARY) {
    const desc = buildThreeHdriDescriptor(hdri, BASE_URL, '2k');
    assert.equal(desc.id, hdri.id);
    assert.ok(desc.hdrUrl.startsWith('https://') && desc.hdrUrl.endsWith('.hdr'));
    assert.ok(desc.exrUrl.startsWith('https://') && desc.exrUrl.endsWith('.exr'));
    assert.match(desc.sunRig.colorHex, /^#[0-9a-fA-F]{6}$/);
    assert.equal(desc.sunRig.positionM.length, 3);
    assert.ok(desc.sunRig.positionM.every((v) => Number.isFinite(v)));
    assert.ok(desc.oneLineSdkCall.includes(hdri.id));
  }
});

test('Generated Three.js Plug-and-Play SDK (.mjs & .ts) parses as valid ESM and exports createMimarKatalogThree', async () => {
  const mjsSource = generateThreeJsSdkModule(BASE_URL, 'mjs');
  const tsSource = generateThreeJsSdkModule(BASE_URL, 'ts');

  assert.ok(mjsSource.includes('export function createMimarKatalogThree'));
  assert.ok(mjsSource.includes('loadAsset'));
  assert.ok(mjsSource.includes('loadMaterial'));
  assert.ok(mjsSource.includes('applyHdri'));
  assert.ok(mjsSource.includes('buildFloorplan'));
  assert.ok(mjsSource.includes('buildApartment'));
  assert.ok(tsSource.includes('export function createMimarKatalogThree'));
  assert.ok(tsSource.includes('export interface MimarKatalogThreeConfig'));
  assert.ok(tsSource.includes('export interface MimarKatalogSearchFilters'));
  assert.ok(mjsSource.includes('health'));
  assert.ok(mjsSource.includes('getCategories'));
  assert.ok(mjsSource.includes('compact'));
  assert.ok(tsSource.includes('eslint-disable'));

  // Compile generated sdk.ts under TypeScript --strict (mirrors Next.js strict: true projects)
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mk-sdk-strict-'));
  const tmpTsFile = path.join(tmpDir, 'mimarkatalog-sdk.ts');
  try {
    fs.writeFileSync(tmpTsFile, tsSource, 'utf8');
    const tscBin = path.resolve(process.cwd(), 'node_modules/.bin/tsc');
    execFileSync(
      tscBin,
      [
        '--ignoreConfig',
        '--strict',
        '--noEmit',
        '--target',
        'ES2022',
        '--module',
        'ESNext',
        '--moduleResolution',
        'bundler',
        '--lib',
        'ES2022,DOM',
        tmpTsFile,
      ],
      { stdio: 'pipe' },
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // Dynamically import the generated ESM source via data URL to guarantee 0 syntax errors
  const dataUrl = `data:text/javascript;base64,${Buffer.from(mjsSource, 'utf8').toString('base64')}`;
  const mod = await import(dataUrl);
  assert.equal(typeof mod.createMimarKatalogThree, 'function');
  assert.equal(typeof mod.default, 'function');

  // Verify helper snippet, selection payload, master prompt & llms.txt
  const sample = ARCHITECTURAL_CATALOG[0];
  const snippet = generateSingleAssetThreeSnippet(sample, BASE_URL);
  assert.ok(snippet.includes(`/api/v1/three/sdk.mjs`) && snippet.includes(sample.id));

  const selPayload = generateSelectionThreeScenePayload(
    [{ asset: sample, finishId: sample.defaultFinishId, quantity: 1, addedBy: 'user' }],
    BASE_URL,
  );
  assert.equal(selPayload.count, 1);
  assert.equal(selPayload.coordinateSystem, 'world_meters_y_up');
  assert.ok(selPayload.items[0].glbUrl.includes(`/api/v1/catalog/${sample.id}/model.glb`));

  const masterPrompt = generateThreeJsAiMasterPrompt(BASE_URL);
  assert.ok(masterPrompt.includes('/api/v1/three/sdk.mjs'));

  const llmsTxt = generateLlmsTxt(BASE_URL, ARCHITECTURAL_CATALOG);
  assert.ok(llmsTxt.includes('/api/v1/three/sdk.mjs'));
  assert.ok(llmsTxt.includes('/model.glb'));
  assert.ok(mjsSource.includes('__mkShared'), 'SDK must protect shared template geometries on instance dispose');
  assert.ok(mjsSource.includes('clearCache'), 'SDK must expose clearCache');
});

test('Hardening audit: wall-mounted fixtures have NO fake studio backdrop wall & procedural rugs/rooms embed REAL PNG textures', async () => {
  // 1. Wall-hung toilet must match real 37x56x42 cm fixture (NOT 102x128 cm studio backdrop wall!)
  const wcAsset = catalogById.get('tr-banyo-asma-klozet');
  assert.ok(wcAsset, 'tr-banyo-asma-klozet must exist');
  const wcGlb = await exportProceduralAssetToGlbBuffer(wcAsset, catalogById, { bypassCache: true });
  const wcStats = await assertValidGlb(wcGlb, 'wc-no-backdrop', 1);
  assert.ok(
    wcStats.maxY - wcStats.minY < 0.75,
    `tr-banyo-asma-klozet height should be < 0.75m without fake studio wall, got ${(wcStats.maxY - wcStats.minY).toFixed(3)}m`,
  );

  // 2. Woven rug must embed a REAL PNG pattern texture inside the .GLB (NOT flat white!)
  const rugAsset = catalogById.get('tr-hali-anatolia-dokuma');
  assert.ok(rugAsset, 'tr-hali-anatolia-dokuma must exist');
  const rugGlb = await exportProceduralAssetToGlbBuffer(rugAsset, catalogById, { bypassCache: true });
  const rugDoc = await nodeIo.readBinary(new Uint8Array(rugGlb));
  assert.ok(
    rugDoc.getRoot().listTextures().length >= 1,
    'Woven rug GLB must embed at least 1 real PNG CanvasTexture',
  );

  // 3. Composed room must embed real PNG floor/wall/art textures inside the .GLB
  const roomAsset = catalogById.get('oda-mutfak-kasmir-ada');
  assert.ok(roomAsset, 'oda-mutfak-kasmir-ada must exist');
  const roomGlb = await exportProceduralAssetToGlbBuffer(roomAsset, catalogById, {
    shellOnly: true,
    bypassCache: true,
  });
  const roomDoc = await nodeIo.readBinary(new Uint8Array(roomGlb));
  assert.ok(
    roomDoc.getRoot().listTextures().length >= 1,
    'Composed room GLB must embed real PNG procedural textures',
  );

  // 4. Poly Haven glTF+bin+image -> self-contained binary GLB packer round-trip
  const tinyPositions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const binBytes = Buffer.from(tinyPositions.buffer);
  const tinyPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
    'base64',
  );
  const syntheticGltf = {
    asset: { version: '2.0' },
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
    textures: [{ source: 0 }],
    images: [{ uri: 'albedo.png' }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] },
    ],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: binBytes.byteLength }],
    buffers: [{ uri: 'geo.bin', byteLength: binBytes.byteLength }],
  };
  const packed = await packGltfJsonWithResourcesToGlb(syntheticGltf, async (uri) => {
    if (uri === 'geo.bin') return { bytes: binBytes };
    return { bytes: tinyPng, mimeType: 'image/png' };
  });
  const packedDoc = await nodeIo.readBinary(new Uint8Array(packed));
  assert.equal(packedDoc.getRoot().listMeshes().length, 1);
  assert.equal(packedDoc.getRoot().listTextures().length, 1);
});
