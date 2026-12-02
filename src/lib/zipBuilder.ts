/**
 * Pure TypeScript zero-dependency ZIP archive builder (STORE / method 0)
 * with IEEE 802.3 CRC-32 checksums for client-side PBR texture pack downloads
 * (Diffuse + NormalGL + Roughness + Height PNGs + Blender .py shader).
 */

export interface ZipEntryInput {
  filename: string;
  data: Uint8Array;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function encodeUtf8(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

function writeUint16LE(view: DataView, offset: number, value: number) {
  view.setUint16(offset, value & 0xffff, true);
}

function writeUint32LE(view: DataView, offset: number, value: number) {
  view.setUint32(offset, value >>> 0, true);
}

/**
 * Packs an array of files into a standards-compliant uncompressed ZIP archive.
 * PNG images are already deflate-compressed, so STORE (method 0) is fast,
 * lossless, and produces optimal archive sizes in the browser.
 */
export function buildZipArchive(entries: ZipEntryInput[]): Uint8Array {
  const prepared = entries.map((entry) => {
    const nameBytes = encodeUtf8(entry.filename);
    const crc = computeCrc32(entry.data);
    return {
      nameBytes,
      data: entry.data,
      crc,
      size: entry.data.length,
      localHeaderOffset: 0,
    };
  });

  // Compute exact byte sizes
  let localSectionSize = 0;
  let centralDirSize = 0;
  for (const item of prepared) {
    item.localHeaderOffset = localSectionSize;
    localSectionSize += 30 + item.nameBytes.length + item.size;
    centralDirSize += 46 + item.nameBytes.length;
  }

  const eocdSize = 22;
  const totalSize = localSectionSize + centralDirSize + eocdSize;
  const output = new Uint8Array(totalSize);
  const view = new DataView(output.buffer);

  // Fixed DOS timestamp (2026-01-01 00:00:00) for deterministic archives
  const dosTime = 0x0000;
  const dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1;

  // 1. Local file headers + file data
  let offset = 0;
  for (const item of prepared) {
    writeUint32LE(view, offset, 0x04034b50); // PK\x03\x04
    writeUint16LE(view, offset + 4, 20); // Version needed: 2.0
    writeUint16LE(view, offset + 6, 0x0800); // UTF-8 filename flag
    writeUint16LE(view, offset + 8, 0); // Method 0: STORE
    writeUint16LE(view, offset + 10, dosTime);
    writeUint16LE(view, offset + 12, dosDate);
    writeUint32LE(view, offset + 14, item.crc);
    writeUint32LE(view, offset + 18, item.size);
    writeUint32LE(view, offset + 22, item.size);
    writeUint16LE(view, offset + 26, item.nameBytes.length);
    writeUint16LE(view, offset + 28, 0); // Extra field length
    offset += 30;

    output.set(item.nameBytes, offset);
    offset += item.nameBytes.length;

    output.set(item.data, offset);
    offset += item.size;
  }

  // 2. Central directory records
  const centralDirOffset = offset;
  for (const item of prepared) {
    writeUint32LE(view, offset, 0x02014b50); // PK\x01\x02
    writeUint16LE(view, offset + 4, 20); // Version made by
    writeUint16LE(view, offset + 6, 20); // Version needed
    writeUint16LE(view, offset + 8, 0x0800); // UTF-8 flag
    writeUint16LE(view, offset + 10, 0); // Method 0: STORE
    writeUint16LE(view, offset + 12, dosTime);
    writeUint16LE(view, offset + 14, dosDate);
    writeUint32LE(view, offset + 16, item.crc);
    writeUint32LE(view, offset + 20, item.size);
    writeUint32LE(view, offset + 24, item.size);
    writeUint16LE(view, offset + 28, item.nameBytes.length);
    writeUint16LE(view, offset + 30, 0); // Extra field length
    writeUint16LE(view, offset + 32, 0); // File comment length
    writeUint16LE(view, offset + 34, 0); // Disk number start
    writeUint16LE(view, offset + 36, 0); // Internal attributes
    writeUint32LE(view, offset + 38, 0); // External attributes
    writeUint32LE(view, offset + 42, item.localHeaderOffset);
    offset += 46;

    output.set(item.nameBytes, offset);
    offset += item.nameBytes.length;
  }

  // 3. End of Central Directory (EOCD)
  writeUint32LE(view, offset, 0x06054b50); // PK\x05\x06
  writeUint16LE(view, offset + 4, 0); // Disk number
  writeUint16LE(view, offset + 6, 0); // Disk with central dir
  writeUint16LE(view, offset + 8, prepared.length);
  writeUint16LE(view, offset + 10, prepared.length);
  writeUint32LE(view, offset + 12, centralDirSize);
  writeUint32LE(view, offset + 16, centralDirOffset);
  writeUint16LE(view, offset + 20, 0); // Comment length

  return output;
}

export function utf8ToBytes(text: string): Uint8Array {
  return encodeUtf8(text);
}
