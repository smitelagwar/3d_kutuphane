import test from 'node:test';
import assert from 'node:assert/strict';
import { buildZipArchive, computeCrc32, utf8ToBytes } from './zipBuilder';

test('computeCrc32 matches IEEE 802.3 standard check value for "123456789"', () => {
  const bytes = utf8ToBytes('123456789');
  assert.equal(computeCrc32(bytes), 0xcbf43926);
});

test('buildZipArchive emits valid local headers, central directory, and EOCD for multi-file PBR packs', () => {
  const f1 = utf8ToBytes('PNG_DIFFUSE_BYTES');
  const f2 = utf8ToBytes('import bpy\nprint("MimarKatalog")');
  const archive = buildZipArchive([
    { filename: 'camsan_silver_diff_1k.png', data: f1 },
    { filename: 'mimarkatalog_camsan_silver_blender4.py', data: f2 },
  ]);

  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  // Starts with PK\x03\x04 local file header
  assert.equal(view.getUint32(0, true), 0x04034b50);
  // First entry CRC32 matches
  assert.equal(view.getUint32(14, true), computeCrc32(f1));
  assert.equal(view.getUint32(18, true), f1.length);

  // Ends with PK\x05\x06 EOCD record (22 bytes, 0 comment length)
  const eocdOffset = archive.length - 22;
  assert.equal(view.getUint32(eocdOffset, true), 0x06054b50);
  assert.equal(view.getUint16(eocdOffset + 8, true), 2); // total entries on disk
  assert.equal(view.getUint16(eocdOffset + 10, true), 2); // total entries

  // Central directory starts with PK\x01\x02
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  assert.equal(view.getUint32(cdOffset, true), 0x02014b50);
});
