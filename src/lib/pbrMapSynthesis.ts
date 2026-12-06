import { clampByte } from './pbrNoiseMath';

/**
 * Extracts single-channel 8-bit height buffer from RGBA ImageData buffer.
 */
export function extractGrayscaleHeightFromRgba(
  rgba: Uint8ClampedArray | Uint8Array,
  size: number,
): Uint8Array {
  const total = size * size;
  const gray = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    gray[i] = rgba[i * 4];
  }
  return gray;
}

/**
 * Computes a 100% torus-seamless Tangent-Space OpenGL Normal Map (NormalGL)
 * from an 8-bit periodic heightfield using a wrap-around 3x3 Sobel operator.
 *
 * OpenGL tangent-space convention (Blender Cycles/EEVEE, Three.js, D5 Render):
 *   +X = right (R: 128 -> 255)
 *   +Y = up    (G: 128 -> 255)
 *   +Z = out   (B: 128 -> 255; flat surface = (128, 128, 255))
 */
export function computePeriodicNormalGlRgba(
  heightGray: Uint8Array,
  size: number,
  strength: number,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4);
  const safeStrength = Math.max(0.05, strength);

  for (let y = 0; y < size; y++) {
    const ym = y === 0 ? size - 1 : y - 1;
    const yp = y === size - 1 ? 0 : y + 1;
    const rowM = ym * size;
    const row0 = y * size;
    const rowP = yp * size;

    for (let x = 0; x < size; x++) {
      const xm = x === 0 ? size - 1 : x - 1;
      const xp = x === size - 1 ? 0 : x + 1;

      const tl = heightGray[rowM + xm] / 255;
      const t = heightGray[rowM + x] / 255;
      const tr = heightGray[rowM + xp] / 255;
      const l = heightGray[row0 + xm] / 255;
      const r = heightGray[row0 + xp] / 255;
      const bl = heightGray[rowP + xm] / 255;
      const b = heightGray[rowP + x] / 255;
      const br = heightGray[rowP + xp] / 255;

      // Sobel gradients in image space (+x right, +y down)
      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      // OpenGL tangent-space normal:
      // - If height rises to the right (dX > 0), surface faces left (-X) -> nx = -dX * s
      // - If height rises downward (dY > 0, toward bottom), surface faces upward (+Y in OpenGL) -> ny = +dY * s
      const nx = -dX * safeStrength;
      const ny = dY * safeStrength;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);

      const idx = (row0 + x) * 4;
      out[idx] = clampByte(Math.round((nx * invLen * 0.5 + 0.5) * 255));
      out[idx + 1] = clampByte(Math.round((ny * invLen * 0.5 + 0.5) * 255));
      out[idx + 2] = clampByte(Math.round((nz * invLen * 0.5 + 0.5) * 255));
      out[idx + 3] = 255;
    }
  }

  return out;
}

/**
 * Computes a 100% torus-seamless Ambient Occlusion (AO) cavity map from an
 * 8-bit periodic heightfield using fast multi-radius periodic horizon sampling.
 *
 * Concave recesses (4V laminate bevels, tile grout joints, acoustic felt channels,
 * travertine pores, boiserie trim recesses) darken naturally while flat or raised
 * architectural surfaces remain clean white (255) so Diffuse colors never muddy.
 */
export function computePeriodicAoRgba(
  heightGray: Uint8Array,
  size: number,
  strength = 1.0,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4);
  const s = Math.max(0.1, Math.min(2.2, strength));

  // Scale sampling radii proportionally with resolution so 256px, 512px, 1K and 2K
  // produce consistent physical cavity softness across all resolutions.
  const r1 = Math.max(1, Math.round(size / 256));
  const r2 = Math.max(2, Math.round((size / 256) * 3));
  const r3 = Math.max(4, Math.round((size / 256) * 7));

  const wrap = (v: number) => {
    const m = v % size;
    return m < 0 ? m + size : m;
  };

  for (let y = 0; y < size; y++) {
    const row0 = y * size;
    const yM1 = wrap(y - r1) * size;
    const yP1 = wrap(y + r1) * size;
    const yM2 = wrap(y - r2) * size;
    const yP2 = wrap(y + r2) * size;
    const yM3 = wrap(y - r3) * size;
    const yP3 = wrap(y + r3) * size;

    for (let x = 0; x < size; x++) {
      const h0 = heightGray[row0 + x] / 255;

      const xM1 = wrap(x - r1);
      const xP1 = wrap(x + r1);
      const xM2 = wrap(x - r2);
      const xP2 = wrap(x + r2);
      const xM3 = wrap(x - r3);
      const xP3 = wrap(x + r3);

      // Ring 1 (fine micro-crevice / pore / 4V chamfer)
      const avg1 =
        (heightGray[row0 + xM1] +
          heightGray[row0 + xP1] +
          heightGray[yM1 + x] +
          heightGray[yP1 + x] +
          heightGray[yM1 + xM1] +
          heightGray[yM1 + xP1] +
          heightGray[yP1 + xM1] +
          heightGray[yP1 + xP1]) /
        (8 * 255);

      // Ring 2 (medium grout joint / wood slat channel)
      const avg2 =
        (heightGray[row0 + xM2] +
          heightGray[row0 + xP2] +
          heightGray[yM2 + x] +
          heightGray[yP2 + x] +
          heightGray[yM2 + xM2] +
          heightGray[yM2 + xP2] +
          heightGray[yP2 + xM2] +
          heightGray[yP2 + xP2]) /
        (8 * 255);

      // Ring 3 (broader relief recess / molding trough)
      const avg3 =
        (heightGray[row0 + xM3] +
          heightGray[row0 + xP3] +
          heightGray[yM3 + x] +
          heightGray[yP3 + x]) /
        (4 * 255);

      // Only positive occlusion (neighbor higher than center = concave cavity)
      const occ1 = Math.max(0, avg1 - h0);
      const occ2 = Math.max(0, avg2 - h0);
      const occ3 = Math.max(0, avg3 - h0);

      const totalOcc = (occ1 * 2.4 + occ2 * 1.85 + occ3 * 1.15) * s;
      // Smooth physical darkening curve clamped to keep shadow detail legible (>= 0.24)
      const ao = Math.max(0.24, Math.min(1.0, 1.0 - totalOcc * 0.95));
      const byteVal = clampByte(Math.round(ao * 255));

      const idx = (row0 + x) * 4;
      out[idx] = byteVal;
      out[idx + 1] = byteVal;
      out[idx + 2] = byteVal;
      out[idx + 3] = 255;
    }
  }

  return out;
}
