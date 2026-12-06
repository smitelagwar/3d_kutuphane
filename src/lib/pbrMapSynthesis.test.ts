import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePeriodicAoRgba,
  computePeriodicNormalGlRgba,
} from './pbrMapSynthesis';
import { TURKISH_PBR_MATERIALS } from './pbrMaterialLibrary';
import { createPhase1Context, evaluatePhase1Pixel } from './pbrProceduralPhase1';
import { createPhase2Context, evaluatePhase2Pixel } from './pbrProceduralPhase2';
import { clampByte } from './pbrNoiseMath';

test('flat heightfield produces exact OpenGL neutral normal (128, 128, 255) and clean white AO (255)', () => {
  const size = 32;
  const flat = new Uint8Array(size * size).fill(140);

  const nor = computePeriodicNormalGlRgba(flat, size, 3.0);
  const ao = computePeriodicAoRgba(flat, size, 1.2);

  for (let i = 0; i < size * size; i++) {
    const idx = i * 4;
    assert.equal(nor[idx], 128, 'flat R must be 128');
    assert.equal(nor[idx + 1], 128, 'flat G must be 128');
    assert.equal(nor[idx + 2], 255, 'flat B must be 255');
    assert.equal(nor[idx + 3], 255, 'flat A must be 255');

    assert.equal(ao[idx], 255, 'flat AO must be 255 (no false darkening)');
    assert.equal(ao[idx + 1], 255);
    assert.equal(ao[idx + 2], 255);
  }
});

test('recessed horizontal & vertical grooves yield unit-length OpenGL normals (+X right, +Y up) and cavity-darkened AO', () => {
  const size = 64;
  const h = new Uint8Array(size * size).fill(210);
  // Carve a vertical groove along x = 31..32 and a horizontal groove along y = 15..16
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (x === 31 || x === 32 || y === 15 || y === 16) {
        h[y * size + x] = 30;
      }
    }
  }

  const nor = computePeriodicNormalGlRgba(h, size, 2.5);
  const ao = computePeriodicAoRgba(h, size, 1.2);

  // Every encoded normal vector must be normalized (|N| ≈ 1.0) and face +Z
  for (let i = 0; i < size * size; i++) {
    const idx = i * 4;
    const nx = (nor[idx] / 255) * 2 - 1;
    const ny = (nor[idx + 1] / 255) * 2 - 1;
    const nz = (nor[idx + 2] / 255) * 2 - 1;
    const len = Math.hypot(nx, ny, nz);
    assert.ok(Math.abs(len - 1.0) < 0.04, `Normal at pixel ${i} not unit length: ${len}`);
    assert.ok(nz > 0, `Normal Z must face outward (+Z), got ${nz}`);
  }

  // Left wall of vertical groove (x=30, y=40): height drops to the right -> faces +X (R > 128)
  const leftWallIdx = (40 * size + 30) * 4;
  assert.ok(nor[leftWallIdx] > 160, `Left groove wall should tilt +X (R>160), got ${nor[leftWallIdx]}`);
  // Right wall of vertical groove (x=33, y=40): height rises to the right -> faces -X (R < 128)
  const rightWallIdx = (40 * size + 33) * 4;
  assert.ok(nor[rightWallIdx] < 96, `Right groove wall should tilt -X (R<96), got ${nor[rightWallIdx]}`);

  // Bottom wall of horizontal groove (y=17, x=50): height rises downward (into surface) -> OpenGL +Y up (G > 128)
  const bottomWallIdx = (17 * size + 50) * 4;
  assert.ok(
    nor[bottomWallIdx + 1] > 160,
    `Bottom groove wall should tilt OpenGL +Y (G>160), got ${nor[bottomWallIdx + 1]}`,
  );
  // Top wall of horizontal groove (y=14, x=50): height drops downward -> OpenGL -Y down (G < 128)
  const topWallIdx = (14 * size + 50) * 4;
  assert.ok(
    nor[topWallIdx + 1] < 96,
    `Top groove wall should tilt OpenGL -Y (G<96), got ${nor[topWallIdx + 1]}`,
  );

  // AO inside the groove must be significantly darker than on the flat raised surface
  const grooveCenterAo = ao[(40 * size + 31) * 4];
  const flatSurfaceAo = ao[(48 * size + 10) * 4];
  assert.equal(flatSurfaceAo, 255);
  assert.ok(
    grooveCenterAo < 180,
    `Expected concave groove AO < 180, got ${grooveCenterAo}`,
  );
});

test('real Phase 1 & Phase 2 procedural heightfields wrap seamlessly across tile borders in NormalGL and AO', () => {
  const size = 64;
  const targets = [
    TURKISH_PBR_MATERIALS.find((m) => m.id === 'tr-proc-denizli-damarli-traverten'),
    TURKISH_PBR_MATERIALS.find((m) => m.id === 'tr-w4-camsan-silver-8mm-gri-mese'),
  ];

  for (const mat of targets) {
    assert.ok(mat, 'Expected target procedural material');
    const h = new Uint8Array(size * size);
    const isPhase1 = mat.id === 'tr-proc-denizli-damarli-traverten';
    const ctx1 = isPhase1 ? createPhase1Context(mat) : null;
    const ctx2 = !isPhase1 ? createPhase2Context(mat) : null;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const s = ctx1
          ? evaluatePhase1Pixel(x / size, y / size, ctx1)
          : evaluatePhase2Pixel(x / size, y / size, ctx2!);
        assert.ok(s, `Expected pixel sample for ${mat.id}`);
        h[y * size + x] = clampByte(s.bump * 255);
      }
    }

    const nor = computePeriodicNormalGlRgba(h, size, 3.2);
    const ao = computePeriodicAoRgba(h, size, 1.15);

    // Verify dynamic range (real relief detail present in both NormalGL and AO)
    let minAo = 255;
    let maxAo = 0;
    let normalDeviation = 0;
    for (let i = 0; i < size * size; i++) {
      const idx = i * 4;
      if (ao[idx] < minAo) minAo = ao[idx];
      if (ao[idx] > maxAo) maxAo = ao[idx];
      normalDeviation += Math.abs(nor[idx] - 128) + Math.abs(nor[idx + 1] - 128);
    }
    assert.ok(
      normalDeviation / (size * size) > 3,
      `${mat.id}: NormalGL map should show genuine surface slope relief`,
    );
    assert.ok(
      maxAo - minAo >= 10,
      `${mat.id}: AO map should capture cavity occlusion contrast (got ${maxAo - minAo})`,
    );

    // Check periodic seam continuity: wrap-around border delta should be comparable to interior neighbor delta
    let seamDiff = 0;
    let interiorDiff = 0;
    for (let y = 0; y < size; y++) {
      const leftIdx = (y * size + 0) * 4;
      const rightIdx = (y * size + (size - 1)) * 4;
      const midA = (y * size + 31) * 4;
      const midB = (y * size + 32) * 4;
      seamDiff +=
        Math.abs(nor[leftIdx] - nor[rightIdx]) +
        Math.abs(nor[leftIdx + 1] - nor[rightIdx + 1]) +
        Math.abs(ao[leftIdx] - ao[rightIdx]);
      interiorDiff +=
        Math.abs(nor[midA] - nor[midB]) +
        Math.abs(nor[midA + 1] - nor[midB + 1]) +
        Math.abs(ao[midA] - ao[midB]);
    }
    assert.ok(
      seamDiff <= Math.max(interiorDiff * 2.5, 45 * size),
      `${mat.id}: NormalGL/AO seam discontinuity detected (seam=${seamDiff}, interior=${interiorDiff})`,
    );
  }
});
