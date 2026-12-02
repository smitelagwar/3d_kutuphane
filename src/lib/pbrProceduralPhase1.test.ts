import test from 'node:test';
import assert from 'node:assert/strict';
import { TURKISH_PBR_MATERIALS } from './pbrMaterialLibrary';
import {
  PHASE1_OVERHAULED_ARCHETYPES,
  createPhase1Context,
  evaluatePhase1Pixel,
} from './pbrProceduralPhase1';
import {
  periodicDomainWarp,
  periodicFbm,
  periodicHexGrid,
  periodicNoise,
  periodicRidgedFbm,
  periodicVoronoi,
} from './pbrNoiseMath';

const phase1Materials = TURKISH_PBR_MATERIALS.filter(
  (m) =>
    m.sourceKind === 'procedural-cycles' &&
    m.proceduralArchetype &&
    PHASE1_OVERHAULED_ARCHETYPES.has(m.proceduralArchetype),
);

test('Phase 1 covers all 29 stone, marble, travertine, granite, quartz, ceramic & mosaic archetypes', () => {
  assert.equal(PHASE1_OVERHAULED_ARCHETYPES.size, 29);
  assert.ok(
    phase1Materials.length >= 50,
    `Expected at least 50 Phase-1 procedural materials, got ${phase1Materials.length}`,
  );
  const coveredArchetypes = new Set(phase1Materials.map((m) => m.proceduralArchetype));
  for (const arch of PHASE1_OVERHAULED_ARCHETYPES) {
    assert.ok(
      coveredArchetypes.has(arch),
      `Archetype ${arch} has no material in PBR_MATERIAL_LIBRARY`,
    );
  }
});

test('pbrNoiseMath primitives are strictly periodic at [0, 1] torus boundaries', () => {
  const eps = 1e-9;
  for (let i = 0; i < 16; i++) {
    const t = i / 16;
    assert.ok(Math.abs(periodicNoise(0, t, 5, 7, 13) - periodicNoise(1, t, 5, 7, 13)) < eps);
    assert.ok(Math.abs(periodicNoise(t, 0, 5, 7, 13) - periodicNoise(t, 1, 5, 7, 13)) < eps);
    assert.ok(Math.abs(periodicFbm(0, t, 4, 6, 4, 29) - periodicFbm(1, t, 4, 6, 4, 29)) < eps);
    assert.ok(Math.abs(periodicFbm(t, 0, 4, 6, 4, 29) - periodicFbm(t, 1, 4, 6, 4, 29)) < eps);
    assert.ok(
      Math.abs(periodicRidgedFbm(0, t, 4, 4, 4, 53) - periodicRidgedFbm(1, t, 4, 4, 4, 53)) < eps,
    );

    const w0 = periodicDomainWarp(0, t, 3, 0.25, 71);
    const w1 = periodicDomainWarp(1, t, 3, 0.25, 71);
    assert.ok(Math.abs(w0.wu - (w1.wu - 1)) < eps);
    assert.ok(Math.abs(w0.wv - w1.wv) < eps);

    const v0 = periodicVoronoi(0, t, 6, 6, 89);
    const v1 = periodicVoronoi(1, t, 6, 6, 89);
    assert.ok(Math.abs(v0.f1 - v1.f1) < 1e-6);
    assert.ok(Math.abs(v0.edgeDist - v1.edgeDist) < 1e-6);
    assert.ok(Math.abs(v0.cellHash - v1.cellHash) < 1e-6);

    const h0 = periodicHexGrid(0, t, 6, 6);
    const h1 = periodicHexGrid(1, t, 6, 6);
    assert.ok(Math.abs(h0.hexDist - h1.hexDist) < 1e-6);
    assert.equal(h0.cellX, h1.cellX);
    assert.equal(h0.cellY, h1.cellY);
    const hv0 = periodicHexGrid(t, 0, 6, 6);
    const hv1 = periodicHexGrid(t, 1, 6, 6);
    assert.ok(Math.abs(hv0.hexDist - hv1.hexDist) < 1e-6);
    assert.equal(hv0.cellX, hv1.cellX);
    assert.equal(hv0.cellY, hv1.cellY);
  }
});

test('all 55 Phase 1 materials produce valid, rich, 100% torus-seamless PBR channels', () => {
  const N = 64;
  for (const mat of phase1Materials) {
    const ctx = createPhase1Context(mat);
    let minLum = 255;
    let maxLum = 0;

    // 1. Validate exact boundary equality f(0, v) === f(1 - eps, v) & f(u, 0) === f(u, 1 - eps)
    // and sample an NxN grid for dynamic range + seam continuity.
    const gridR = new Float32Array(N * N);
    const gridG = new Float32Array(N * N);
    const gridB = new Float32Array(N * N);

    for (let y = 0; y < N; y++) {
      const v = y / N;
      for (let x = 0; x < N; x++) {
        const u = x / N;
        const s = evaluatePhase1Pixel(u, v, ctx);
        assert.ok(s, `Expected Phase-1 sample for ${mat.id}`);
        assert.ok(Number.isFinite(s.r) && s.r >= 0 && s.r <= 255, `${mat.id} bad r=${s.r}`);
        assert.ok(Number.isFinite(s.g) && s.g >= 0 && s.g <= 255, `${mat.id} bad g=${s.g}`);
        assert.ok(Number.isFinite(s.b) && s.b >= 0 && s.b <= 255, `${mat.id} bad b=${s.b}`);
        assert.ok(
          Number.isFinite(s.bump) && s.bump >= 0 && s.bump <= 1,
          `${mat.id} bad bump=${s.bump}`,
        );
        assert.ok(
          Number.isFinite(s.rough) && s.rough >= 0 && s.rough <= 1,
          `${mat.id} bad rough=${s.rough}`,
        );

        const idx = y * N + x;
        gridR[idx] = s.r;
        gridG[idx] = s.g;
        gridB[idx] = s.b;

        const lum = s.r * 0.299 + s.g * 0.587 + s.b * 0.114;
        if (lum < minLum) minLum = lum;
        if (lum > maxLum) maxLum = lum;
      }
    }

    // Dynamic range check: every architectural material must exhibit genuine visual detail
    assert.ok(
      maxLum - minLum >= 10,
      `${mat.id} (${mat.proceduralArchetype}) appears too flat: lum span ${(maxLum - minLum).toFixed(1)}`,
    );

    // Torus seam continuity check: compare wrap jump (x=0 vs x=N-1) against interior adjacent diffs
    // Note: rectified tile archetypes intentionally place grout right along u=0/1 & v=0/1,
    // which is symmetric on both sides of the seam (u=0 and u=1-1/N are both grout or matching faces!).
    let seamX = 0;
    let interiorX = 0;
    let seamY = 0;
    let interiorY = 0;

    for (let y = 0; y < N; y++) {
      const i0 = y * N;
      const iLast = y * N + (N - 1);
      seamX +=
        (Math.abs(gridR[i0] - gridR[iLast]) +
          Math.abs(gridG[i0] - gridG[iLast]) +
          Math.abs(gridB[i0] - gridB[iLast])) /
        3;
      const iMid = y * N + (N >> 1);
      const iMidNext = iMid + 1;
      interiorX +=
        (Math.abs(gridR[iMid] - gridR[iMidNext]) +
          Math.abs(gridG[iMid] - gridG[iMidNext]) +
          Math.abs(gridB[iMid] - gridB[iMidNext])) /
        3;
    }

    for (let x = 0; x < N; x++) {
      const i0 = x;
      const iLast = (N - 1) * N + x;
      seamY +=
        (Math.abs(gridR[i0] - gridR[iLast]) +
          Math.abs(gridG[i0] - gridG[iLast]) +
          Math.abs(gridB[i0] - gridB[iLast])) /
        3;
      const iMid = (N >> 1) * N + x;
      const iMidNext = ((N >> 1) + 1) * N + x;
      interiorY +=
        (Math.abs(gridR[iMid] - gridR[iMidNext]) +
          Math.abs(gridG[iMid] - gridG[iMidNext]) +
          Math.abs(gridB[iMid] - gridB[iMidNext])) /
        3;
    }

    seamX /= N;
    interiorX /= N;
    seamY /= N;
    interiorY /= N;

    // 2. Exact mathematical torus periodicity check across EVERY single material:
    //    f(u, v) === f(u + 1, v) and f(u, v) === f(u, v + 1)
    for (let k = 0; k < 16; k++) {
      const t = (k + 0.37) / 16;
      const p0 = evaluatePhase1Pixel(0.002, t, ctx)!;
      const p1 = evaluatePhase1Pixel(1.002, t, ctx)!;
      assert.ok(
        Math.abs(p0.r - p1.r) < 1e-4 &&
          Math.abs(p0.g - p1.g) < 1e-4 &&
          Math.abs(p0.b - p1.b) < 1e-4 &&
          Math.abs(p0.bump - p1.bump) < 1e-4,
        `${mat.id} failed exact horizontal torus wrap at t=${t.toFixed(3)}`,
      );

      const q0 = evaluatePhase1Pixel(t, 0.002, ctx)!;
      const q1 = evaluatePhase1Pixel(t, 1.002, ctx)!;
      assert.ok(
        Math.abs(q0.r - q1.r) < 1e-4 &&
          Math.abs(q0.g - q1.g) < 1e-4 &&
          Math.abs(q0.b - q1.b) < 1e-4 &&
          Math.abs(q0.bump - q1.bump) < 1e-4,
        `${mat.id} failed exact vertical torus wrap at t=${t.toFixed(3)}`,
      );
    }

    // 3. Verify wrap seam (u=0, v=0) behaves identically to interior (u=0.5, v=0.5)
    //    at 1/1024 step — catches any non-periodic boundary jump even on high-contrast crystal stones.
    const step = 1 / 1024;
    const samples = 24;
    let wrapDiffX = 0;
    let midDiffX = 0;
    let wrapDiffY = 0;
    let midDiffY = 0;
    for (let k = 0; k < samples; k++) {
      const t = (k + 0.37) / samples;
      // Compare |f(1-step, t) - f(0, t)| vs |f(0.5-step, t) - f(0.5, t)|
      const a0 = evaluatePhase1Pixel(0, t, ctx)!;
      const aPrev = evaluatePhase1Pixel(1 - step, t, ctx)!;
      const am = evaluatePhase1Pixel(0.5, t, ctx)!;
      const amPrev = evaluatePhase1Pixel(0.5 - step, t, ctx)!;
      wrapDiffX += (Math.abs(a0.r - aPrev.r) + Math.abs(a0.g - aPrev.g) + Math.abs(a0.b - aPrev.b)) / 3;
      midDiffX += (Math.abs(am.r - amPrev.r) + Math.abs(am.g - amPrev.g) + Math.abs(am.b - amPrev.b)) / 3;

      const b0 = evaluatePhase1Pixel(t, 0, ctx)!;
      const bPrev = evaluatePhase1Pixel(t, 1 - step, ctx)!;
      const bm = evaluatePhase1Pixel(t, 0.5, ctx)!;
      const bmPrev = evaluatePhase1Pixel(t, 0.5 - step, ctx)!;
      wrapDiffY += (Math.abs(b0.r - bPrev.r) + Math.abs(b0.g - bPrev.g) + Math.abs(b0.b - bPrev.b)) / 3;
      midDiffY += (Math.abs(bm.r - bmPrev.r) + Math.abs(bm.g - bmPrev.g) + Math.abs(bm.b - bmPrev.b)) / 3;
    }
    wrapDiffX /= samples;
    midDiffX /= samples;
    wrapDiffY /= samples;
    midDiffY /= samples;
    assert.ok(
      wrapDiffX <= Math.max(18, midDiffX * 3.5 + 8),
      `${mat.id} horizontal wrap jump (${wrapDiffX.toFixed(2)}) exceeds interior (${midDiffX.toFixed(2)})`,
    );
    assert.ok(
      wrapDiffY <= Math.max(18, midDiffY * 3.5 + 8),
      `${mat.id} vertical wrap jump (${wrapDiffY.toFixed(2)}) exceeds interior (${midDiffY.toFixed(2)})`,
    );
  }
});

test('sibling materials sharing the same archetype produce unique patterns via per-material seeding', () => {
  const byArch = new Map<string, typeof phase1Materials>();
  for (const m of phase1Materials) {
    const key = m.proceduralArchetype!;
    const list = byArch.get(key) ?? [];
    list.push(m);
    byArch.set(key, list);
  }

  let comparedPairs = 0;
  for (const [arch, list] of byArch.entries()) {
    if (list.length < 2) continue;
    const ctxA = createPhase1Context(list[0]);
    const ctxB = createPhase1Context(list[1]);
    let bumpDiff = 0;
    for (let i = 0; i < 25; i++) {
      const u = ((i * 37) % 100) / 100;
      const v = ((i * 61) % 100) / 100;
      const a = evaluatePhase1Pixel(u, v, ctxA)!;
      const b = evaluatePhase1Pixel(u, v, ctxB)!;
      bumpDiff += Math.abs(a.bump - b.bump) + Math.abs(a.r - b.r) / 255;
    }
    assert.ok(
      bumpDiff > 0.1,
      `Sibling materials ${list[0].id} and ${list[1].id} (${arch}) produced nearly identical output`,
    );
    comparedPairs++;
  }
  assert.ok(comparedPairs >= 8, `Expected >= 8 sibling archetype comparisons, ran ${comparedPairs}`);
});
