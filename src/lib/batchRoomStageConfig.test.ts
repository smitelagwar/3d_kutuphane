import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { INITIAL_TURKISH_ASSETS } from './catalogData';
import {
  ROOM_STAGE_SPECS,
  computeTiltShiftOffsetY,
  selectRoomStageForAsset,
} from './batchRoomStageConfig';

test('every RoomStageSpec points to an existing high-res architectural room stage JPEG on disk', () => {
  for (const [id, spec] of Object.entries(ROOM_STAGE_SPECS)) {
    assert.equal(spec.id, id);
    assert.ok(spec.imageUrl.startsWith('/assets/room-stages/'));
    const diskPath = path.resolve(process.cwd(), 'public', spec.imageUrl.slice(1));
    assert.ok(fs.existsSync(diskPath), `Missing room stage file on disk: ${diskPath}`);
    assert.ok(fs.statSync(diskPath).size > 100_000, `Room stage file too small: ${diskPath}`);
  }
});

test('selectRoomStageForAsset maps every catalog asset to a valid calibrated architectural room stage', () => {
  for (const asset of INITIAL_TURKISH_ASSETS) {
    const plan = selectRoomStageForAsset(asset);
    assert.ok(plan.stage && ROOM_STAGE_SPECS[plan.stage.id], `Invalid stage for ${asset.id}`);
    assert.ok(plan.maxWidthFrac >= 0.3 && plan.maxWidthFrac <= 0.85);
    assert.ok(plan.maxHeightFrac >= 0.3 && plan.maxHeightFrac <= 0.85);
    assert.ok(plan.anchorNormY >= 0.5 && plan.anchorNormY <= 0.95);
  }

  // Spot-check key archetypes
  const extractor = INITIAL_TURKISH_ASSETS.find((a) => a.id === 'exp-sim-appliance_extractor_a01')!;
  assert.equal(selectRoomStageForAsset(extractor).stage.id, 'kitchen_counter_wall');
  assert.equal(selectRoomStageForAsset(extractor).mountMode, 'ceiling');

  const laundryTower = INITIAL_TURKISH_ASSETS.find((a) => a.id === 'laundry-uc-ds-r244-08')!;
  assert.equal(selectRoomStageForAsset(laundryTower).stage.id, 'laundry_room_modern');
  assert.equal(selectRoomStageForAsset(laundryTower).mountMode, 'floor');

  const ceilingFan = INITIAL_TURKISH_ASSETS.find((a) => a.id === 'exp-uc-ds-r141-01')!;
  assert.equal(selectRoomStageForAsset(ceilingFan).mountMode, 'ceiling');

  const soap = INITIAL_TURKISH_ASSETS.find((a) => a.id === 'bath-uc-ds-r232-06')!;
  assert.equal(selectRoomStageForAsset(soap).stage.id, 'banyo_vanity_counter');
  assert.equal(selectRoomStageForAsset(soap).mountMode, 'counter');
});

test('computeTiltShiftOffsetY shifts floor items downward to anchorNormY and clamps safely within frame bounds', () => {
  // Model currently occupies Y=[0.20, 0.70] and needs bottom at 0.85 (+0.15 down -> offsetY = -180px on 1200px height)
  const shiftDown = computeTiltShiftOffsetY({
    mountMode: 'floor',
    projectedTopNormY: 0.2,
    projectedBottomNormY: 0.7,
    anchorNormY: 0.85,
    wallCenterNormY: 0.48,
    ceilingTopNormY: 0.08,
    viewportHeightPx: 1200,
  });
  assert.equal(shiftDown, -180);

  // Ceiling light at Y=[0.30, 0.65] needs top at 0.08 (-0.22 up -> offsetY = +264px on 1200px height)
  const shiftCeiling = computeTiltShiftOffsetY({
    mountMode: 'ceiling',
    projectedTopNormY: 0.3,
    projectedBottomNormY: 0.65,
    anchorNormY: 0.85,
    wallCenterNormY: 0.48,
    ceilingTopNormY: 0.08,
    viewportHeightPx: 1200,
  });
  assert.equal(shiftCeiling, 264);

  // Extreme ceiling anchor flushes cleanly to top ceiling edge (0.0) without clipping above frame
  const clamped = computeTiltShiftOffsetY({
    mountMode: 'ceiling',
    projectedTopNormY: 0.1,
    projectedBottomNormY: 0.6,
    anchorNormY: 0.85,
    wallCenterNormY: 0.48,
    ceilingTopNormY: -0.2,
    viewportHeightPx: 1000,
  });
  assert.equal(clamped, 100); // max shift up is 0.10 -> +100px
});
