import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_TURKISH_ASSETS } from './catalogData.ts';
import { TURKISH_PBR_MATERIALS } from './pbrMaterialLibrary.ts';
import { TURKISH_ARCH_HDRIS } from './hdriLightingLibrary.ts';
import { ISSUE_CODE_LABELS_TR } from './spatialQaValidator.ts';
import {
  DEFAULT_PERSISTENT_KNOWLEDGE_STORE,
  buildSystemKnowledgeSnapshot,
  renderSystemKnowledgeMarkdown,
  sanitizeKnowledgeEntry,
} from './systemKnowledgeRegistry.ts';

test('buildSystemKnowledgeSnapshot dynamically computes exact live codebase inventory', () => {
  const snap = buildSystemKnowledgeSnapshot(
    INITIAL_TURKISH_ASSETS,
    DEFAULT_PERSISTENT_KNOWLEDGE_STORE,
  );

  assert.equal(snap.liveMetrics.totalAssets, INITIAL_TURKISH_ASSETS.length);
  assert.equal(snap.liveMetrics.totalPbrMaterials, TURKISH_PBR_MATERIALS.length);
  assert.equal(snap.liveMetrics.totalHdris, TURKISH_ARCH_HDRIS.length);
  assert.equal(snap.liveMetrics.totalSpatialQaCodes, Object.keys(ISSUE_CODE_LABELS_TR).length);
  assert.ok(snap.liveMetrics.totalCategories >= 14, 'Should cover all 14 main Turkish categories');
  assert.ok(snap.apiRoutes.some((r) => r.path === '/api/v1/system-registry'));
  assert.ok(snap.apiRoutes.some((r) => r.path === '/api/v1/spatial-qa/blender-script'));
  assert.ok(snap.capabilities.length >= 7);
  assert.ok(snap.blender53Invariants.length >= 5);
  assert.ok(snap.aiMaintenanceContract.length >= 5);
});

test('renderSystemKnowledgeMarkdown produces complete AI handoff briefing with live counts and update protocol', () => {
  const snap = buildSystemKnowledgeSnapshot(
    INITIAL_TURKISH_ASSETS,
    DEFAULT_PERSISTENT_KNOWLEDGE_STORE,
  );
  const md = renderSystemKnowledgeMarkdown(snap, 'https://example.mimarkatalog.app');

  assert.ok(md.includes('MimarKatalog — Canlı Sistem Hafızası & AI Devir Paketi'));
  assert.ok(md.includes(`${INITIAL_TURKISH_ASSETS.length} 3D Varlık`));
  assert.ok(md.includes(`${TURKISH_PBR_MATERIALS.length} PBR Shader`));
  assert.ok(md.includes(`${TURKISH_ARCH_HDRIS.length} HDRI Işık`));
  assert.ok(md.includes('/api/v1/system-registry.md'));
  assert.ok(md.includes('WALL_MOUNT_DETACHED'));
  assert.ok(md.includes('Zorunlu Güncelleme Protokolü'));
  assert.ok(md.includes('https://example.mimarkatalog.app'));
});

test('sanitizeKnowledgeEntry validates required fields and normalizes lifecycle status & scope', () => {
  assert.equal(sanitizeKnowledgeEntry({ title: 'ab', summary: 'too short title' }), null);
  assert.equal(sanitizeKnowledgeEntry({ title: 'Valid Title', summary: '1234' }), null);

  const valid = sanitizeKnowledgeEntry({
    title: '  Yeni Villa Havuz Modülü  ',
    summary: 'Sonsuzluk havuzu su shaderı ve teras modülü eklendi.',
    status: 'updated',
    scope: 'catalog-3d',
    aiNotes: 'Z=-1.40 kotu kullanılır.',
    affectedFiles: ['src/lib/turkishVillaExpansionAssets.ts', '  '],
  });

  assert.ok(valid);
  assert.equal(valid.title, 'Yeni Villa Havuz Modülü');
  assert.equal(valid.status, 'updated');
  assert.equal(valid.scope, 'catalog-3d');
  assert.deepEqual(valid.affectedFiles, ['src/lib/turkishVillaExpansionAssets.ts']);
  assert.match(valid.date, /^\d{4}-\d{2}-\d{2}$/);
});
