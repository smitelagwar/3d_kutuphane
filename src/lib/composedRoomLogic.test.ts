import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_TURKISH_ASSETS } from './catalogData';
import { COMPOSED_ROOM_ASSETS } from './composedRoomsCatalog';
import {
  buildComposedRoomBlenderScript,
  buildComposedRoomBom,
  validateComposedRoom,
} from './composedRoomLogic';
import { classifyAssetGroup } from './taxonomy';
import { generateBlenderPythonScript } from './catalogLogic';

test('all 65 curated Pinterest & Architectural Digest composed room sets exist, reference only valid catalog assets, stay in bounds, and have zero furniture collisions', () => {
  assert.equal(COMPOSED_ROOM_ASSETS.length, 65, 'Expected 65 curated composed rooms');

  const catalogById = new Map(INITIAL_TURKISH_ASSETS.map((a) => [a.id, a]));
  const allErrors: string[] = [];

  for (const room of COMPOSED_ROOM_ASSETS) {
    assert.ok(room.composedRoom, `Room ${room.id} must define composedRoom spec`);
    assert.equal(room.category, 'Oda Tasarımları');
    assert.equal(room.archetype, 'composed_room');
    assert.ok(room.finishes.length >= 5, `Room ${room.id} must offer >=5 curated architectural palettes`);

    const result = validateComposedRoom(room.id, room.composedRoom, catalogById);
    if (!result.valid) {
      for (const issue of result.issues) {
        allErrors.push(`[${issue.roomId}] ${issue.code}: ${issue.message}`);
      }
    }
    assert.ok(
      result.resolvedCount >= 6,
      `Room ${room.id} must contain at least 6 real catalog models, got ${result.resolvedCount}`,
    );
  }

  assert.deepEqual(allErrors, [], `Composed room layout validation failed:\n${allErrors.join('\n')}`);
});

test('composed room taxonomy covers Mutfak (16), Salon (16), Yatak (15), Banyo (9), and Özel Alan (9)', () => {
  const counts = new Map<string, number>();
  for (const room of COMPOSED_ROOM_ASSETS) {
    const grp = classifyAssetGroup(room);
    counts.set(grp.id, (counts.get(grp.id) ?? 0) + 1);
  }

  assert.equal(counts.get('oda-mutfak'), 16);
  assert.equal(counts.get('oda-salon'), 16);
  assert.equal(counts.get('oda-yatak'), 15);
  assert.equal(counts.get('oda-banyo'), 9);
  assert.equal(counts.get('oda-ozel'), 9);
});

test('buildComposedRoomBom groups repeated chairs/stools cleanly and Blender script includes all placed sub-assets', () => {
  const catalogById = new Map(INITIAL_TURKISH_ASSETS.map((a) => [a.id, a]));
  const kitchen = COMPOSED_ROOM_ASSETS.find((r) => r.id === 'oda-mutfak-kasmir-ada')!;
  assert.ok(kitchen && kitchen.composedRoom);

  const bom = buildComposedRoomBom(kitchen.composedRoom, catalogById);
  const stoolEntry = bom.find((b) => b.assetId === 'abo-b075yp3c53');
  assert.ok(stoolEntry, 'Kitchen island BOM must include bar stools');
  assert.equal(stoolEntry.quantity, 3, '3 island bar stools should group to quantity 3');

  const script = generateBlenderPythonScript(
    kitchen,
    kitchen.defaultFinishId,
    { x: 0, y: 0, z: 0 },
    'http://localhost:3000',
    undefined,
    undefined,
    catalogById,
  );
  assert.ok(script.includes('Kompoze Oda Tasarımı Oluşturucu'));
  assert.ok(script.includes('Kitchen_Island'));
  assert.ok(script.includes('abo-b075yp3c53'));
  assert.ok(script.includes('tr-bosch-serie8-ankastre-firin'));

  const directScript = buildComposedRoomBlenderScript(
    kitchen,
    kitchen.finishes[0],
    kitchen.patterns[0],
    { x: 0, y: 0, z: 0 },
    'http://localhost:3000',
    catalogById,
  );
  assert.equal(script, directScript);
});
