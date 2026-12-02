import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PBR_TUNING,
  TURKISH_PBR_MATERIALS,
  generateBlenderPbrShaderScript,
} from './pbrMaterialLibrary';
import { PHASE1_OVERHAULED_ARCHETYPES } from './pbrProceduralPhase1';
import {
  PHASE2_OVERHAULED_ARCHETYPES,
  createPhase2Context,
  evaluatePhase2Pixel,
} from './pbrProceduralPhase2';

test('Phase 1 + Phase 2 engines are disjoint and cover 100% of all 86 procedural materials (52 archetypes)', () => {
  assert.equal(PHASE1_OVERHAULED_ARCHETYPES.size, 29);
  assert.equal(PHASE2_OVERHAULED_ARCHETYPES.size, 23);

  for (const arch of PHASE2_OVERHAULED_ARCHETYPES) {
    assert.ok(
      !PHASE1_OVERHAULED_ARCHETYPES.has(arch),
      `Archetype ${arch} should not exist in both Phase 1 and Phase 2`,
    );
  }

  const procMaterials = TURKISH_PBR_MATERIALS.filter((m) => m.sourceKind === 'procedural-cycles');
  assert.equal(procMaterials.length, 86);

  let phase1Count = 0;
  let phase2Count = 0;
  for (const mat of procMaterials) {
    const arch = mat.proceduralArchetype!;
    if (PHASE1_OVERHAULED_ARCHETYPES.has(arch)) {
      phase1Count += 1;
    } else if (PHASE2_OVERHAULED_ARCHETYPES.has(arch)) {
      phase2Count += 1;
    } else {
      assert.fail(`Uncovered procedural archetype ${arch} on material ${mat.id}`);
    }
  }

  assert.equal(phase1Count, 51);
  assert.equal(phase2Count, 35);
  assert.equal(phase1Count + phase2Count, 86);
});

test('all 35 Phase-2 procedural materials produce valid RGB/bump/rough, dynamic contrast, and exact torus periodicity', () => {
  const phase2Materials = TURKISH_PBR_MATERIALS.filter(
    (m) =>
      m.sourceKind === 'procedural-cycles' &&
      m.proceduralArchetype &&
      PHASE2_OVERHAULED_ARCHETYPES.has(m.proceduralArchetype),
  );
  assert.equal(phase2Materials.length, 35);

  const samplePoints = [0.0, 0.13, 0.27, 0.49, 0.63, 0.81, 0.96];

  for (const mat of phase2Materials) {
    const ctx = createPhase2Context(mat);
    let minLum = 255;
    let maxLum = 0;

    for (const v of samplePoints) {
      for (const u of samplePoints) {
        const s0 = evaluatePhase2Pixel(u, v, ctx);
        const sU = evaluatePhase2Pixel(u + 1, v, ctx);
        const sV = evaluatePhase2Pixel(u, v + 1, ctx);
        assert.ok(s0 && sU && sV, `Null sample on ${mat.id}`);

        for (const s of [s0, sU, sV]) {
          assert.ok(Number.isFinite(s.r) && s.r >= 0 && s.r <= 255, `Invalid R on ${mat.id}: ${s.r}`);
          assert.ok(Number.isFinite(s.g) && s.g >= 0 && s.g <= 255, `Invalid G on ${mat.id}: ${s.g}`);
          assert.ok(Number.isFinite(s.b) && s.b >= 0 && s.b <= 255, `Invalid B on ${mat.id}: ${s.b}`);
          assert.ok(Number.isFinite(s.bump) && s.bump >= 0 && s.bump <= 1, `Invalid bump on ${mat.id}`);
          assert.ok(Number.isFinite(s.rough) && s.rough >= 0 && s.rough <= 1, `Invalid rough on ${mat.id}`);
        }

        // Exact mathematical torus wrap: f(u,v) === f(u+1,v) and f(u,v) === f(u,v+1)
        assert.ok(Math.abs(s0.r - sU.r) < 1e-6, `Horizontal seam R on ${mat.id} at (${u},${v})`);
        assert.ok(Math.abs(s0.g - sU.g) < 1e-6, `Horizontal seam G on ${mat.id} at (${u},${v})`);
        assert.ok(Math.abs(s0.b - sU.b) < 1e-6, `Horizontal seam B on ${mat.id} at (${u},${v})`);
        assert.ok(Math.abs(s0.bump - sU.bump) < 1e-6, `Horizontal seam bump on ${mat.id}`);

        assert.ok(Math.abs(s0.r - sV.r) < 1e-6, `Vertical seam R on ${mat.id} at (${u},${v})`);
        assert.ok(Math.abs(s0.g - sV.g) < 1e-6, `Vertical seam G on ${mat.id} at (${u},${v})`);
        assert.ok(Math.abs(s0.b - sV.b) < 1e-6, `Vertical seam B on ${mat.id} at (${u},${v})`);
        assert.ok(Math.abs(s0.bump - sV.bump) < 1e-6, `Vertical seam bump on ${mat.id}`);

        const lum = 0.299 * s0.r + 0.587 * s0.g + 0.114 * s0.b;
        if (lum < minLum) minLum = lum;
        if (lum > maxLum) maxLum = lum;
      }
    }

    assert.ok(
      maxLum - minLum >= 5,
      `Phase-2 texture ${mat.id} (${mat.proceduralArchetype}) appears too flat: range ${(maxLum - minLum).toFixed(2)}`,
    );
  }
});

test('Phase-2 continuous surfaces wrap seamlessly across u=0/1 and v=0/1 without jump discontinuities', () => {
  const continuousIds = [
    'tr-w4-camsan-silver-8mm-gri-mese',
    'tr-w4-vario-dogal-macar-baliksirti',
    'tr-w4-peli-logoclic-chevron-45-fransiz',
    'tr-proc-krem-bukle',
    'tr-proc-velvet-emerald-sheen',
    'tr-proc-fircali-pirinc',
    'tr-proc-saten-antik-bronz',
    'tr-proc-fircali-inox-celik',
    'tr-proc-gunmetal-antrasit-metal',
    'tr-proc-corten-villa-steel',
    'tr-proc-smoked-mirror-bronze',
    'tr-proc-low-e-arch-glass',
    'tr-proc-pool-turquoise-water',
    'tr-proc-led-warm-cove-3000k',
  ];

  const eps = 1 / 256;
  for (const id of continuousIds) {
    const mat = TURKISH_PBR_MATERIALS.find((m) => m.id === id);
    assert.ok(mat, `Material missing: ${id}`);
    const ctx = createPhase2Context(mat);

    let wrapDiffU = 0;
    let innerDiffU = 0;
    let wrapDiffV = 0;
    let innerDiffV = 0;
    const samples = 24;

    for (let i = 0; i < samples; i++) {
      const t = (i + 0.5) / samples;
      // Horizontal wrap u=1-eps vs u=0 vs interior step u=0.5-eps vs u=0.5
      const wL = evaluatePhase2Pixel(1 - eps, t, ctx)!;
      const wR = evaluatePhase2Pixel(0, t, ctx)!;
      const iL = evaluatePhase2Pixel(0.5 - eps, t, ctx)!;
      const iR = evaluatePhase2Pixel(0.5, t, ctx)!;
      wrapDiffU += Math.abs(wL.r - wR.r) + Math.abs(wL.g - wR.g) + Math.abs(wL.b - wR.b);
      innerDiffU += Math.abs(iL.r - iR.r) + Math.abs(iL.g - iR.g) + Math.abs(iL.b - iR.b);

      // Vertical wrap v=1-eps vs v=0 vs interior step v=0.5-eps vs v=0.5
      const vT = evaluatePhase2Pixel(t, 1 - eps, ctx)!;
      const vB = evaluatePhase2Pixel(t, 0, ctx)!;
      const ivT = evaluatePhase2Pixel(t, 0.5 - eps, ctx)!;
      const ivB = evaluatePhase2Pixel(t, 0.5, ctx)!;
      wrapDiffV += Math.abs(vT.r - vB.r) + Math.abs(vT.g - vB.g) + Math.abs(vT.b - vB.b);
      innerDiffV += Math.abs(ivT.r - ivB.r) + Math.abs(ivT.g - ivB.g) + Math.abs(ivT.b - ivB.b);
    }

    const avgWrapU = wrapDiffU / (samples * 3);
    const avgInnerU = innerDiffU / (samples * 3);
    const avgWrapV = wrapDiffV / (samples * 3);
    const avgInnerV = innerDiffV / (samples * 3);

    // Wrap jump should be close to interior pixel-to-pixel step (never a hard seam cliff)
    assert.ok(
      avgWrapU <= Math.max(12, avgInnerU * 3.2),
      `Horizontal wrap discontinuity on ${id}: wrap=${avgWrapU.toFixed(2)} vs inner=${avgInnerU.toFixed(2)}`,
    );
    assert.ok(
      avgWrapV <= Math.max(14, avgInnerV * 3.2),
      `Vertical wrap discontinuity on ${id}: wrap=${avgWrapV.toFixed(2)} vs inner=${avgInnerV.toFixed(2)}`,
    );
  }
});

test('sibling Phase-2 brands produce distinct textures (unique per-material seeding)', () => {
  const laminateBrands = TURKISH_PBR_MATERIALS.filter(
    (m) => m.proceduralArchetype === 'laminate_plank_4v',
  );
  assert.equal(laminateBrands.length, 9);

  const signatures = new Set<string>();
  for (const mat of laminateBrands) {
    const ctx = createPhase2Context(mat);
    const s1 = evaluatePhase2Pixel(0.31, 0.42, ctx)!;
    const s2 = evaluatePhase2Pixel(0.73, 0.19, ctx)!;
    const sig = `${Math.round(s1.r)}-${Math.round(s1.g)}-${Math.round(s2.r)}-${Math.round(s2.bump * 100)}`;
    signatures.add(sig);
  }
  assert.equal(signatures.size, 9, 'Every Turkish laminate brand must render a distinct wood pattern');
});

test('Blender 4.x procedural scripts include local 1K/2K baked PNG auto-wiring + procedural fallback', () => {
  const camsan = TURKISH_PBR_MATERIALS.find((m) => m.id === 'tr-w4-camsan-silver-8mm-gri-mese')!;
  const py = generateBlenderPbrShaderScript(camsan, DEFAULT_PBR_TUNING);
  assert.ok(py.includes('def _find_local_pbr_maps'));
  assert.ok(py.includes('def _wire_local_pbr_maps'));
  assert.ok(py.includes(`_find_local_pbr_maps("${camsan.slug}"`));
  assert.ok(py.includes('ShaderNodeNormalMap'));
  assert.ok(py.includes('ShaderNodeTexBrick'));
});
