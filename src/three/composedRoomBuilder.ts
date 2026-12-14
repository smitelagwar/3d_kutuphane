import * as THREE from 'three';
import type {
  ArchitecturalAsset,
  ComposedRoomShellSpec,
  ComposedRoomSpec,
  KitchenCabinetRunSpec,
  KitchenIslandSpec,
  MaterialFinish,
  PatternVariant,
  RoomArtFrameSpec,
  RoomFloorMaterialKind,
} from '../lib/catalogTypes';
import { buildArchitecturalAssetMesh } from './assetMeshBuilder';
import { loadExternalArchitecturalModel } from './externalModelLoader';
import { createContactShadowTexture } from './proceduralTextures';

export interface ComposedRoomBuildOptions {
  isSoftwareGl: boolean;
  maxAnisotropy: number;
  wireframe: boolean;
  pattern: PatternVariant;
  /**
   * How to handle external GLB child assets:
   * - 'load' (default, browser): fetch & hydrate real external GLBs
   * - 'anchors' (headless GLB export): place named metric architectural volumes
   * - 'skip' (SDK shell-only export): omit external children so Three.js SDK hydrates real GLBs
   */
  externalMode?: 'load' | 'anchors' | 'skip';
  onProgress?: (loadedCount: number, totalCount: number) => void;
  onPartialUpdate?: () => void;
}

export interface BuiltComposedRoom {
  group: THREE.Group;
  dispose: () => void;
  applyTheme: (finish: MaterialFinish, wireframe: boolean) => void;
}

// Deterministic pseudo-random helper for organic stone veining & plaster grain
function seededHash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function drawOrganicBranchingVein(
  ctx: CanvasRenderingContext2D,
  bctx: CanvasRenderingContext2D | null,
  size: number,
  startX: number,
  startY: number,
  angleRad: number,
  length: number,
  strokeStyle: string,
  lineWidth: number,
  seed: number,
  isBumpDark: boolean,
) {
  const steps = 16;
  const segLen = length / steps;
  let cx = startX;
  let cy = startY;
  let dir = angleRad;

  ctx.save();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy);

  if (bctx) {
    bctx.save();
    bctx.strokeStyle = isBumpDark ? '#707070' : '#a8a8a8';
    bctx.lineWidth = Math.max(1, lineWidth * 0.7);
    bctx.beginPath();
    bctx.moveTo(cx, cy);
  }

  for (let s = 1; s <= steps; s++) {
    const jitter = (seededHash(seed * 37 + s * 13) - 0.5) * 0.55;
    dir += jitter * 0.42;
    cx += Math.cos(dir) * segLen;
    cy += Math.sin(dir) * segLen;
    ctx.lineTo(cx, cy);
    if (bctx) bctx.lineTo(cx, cy);

    // Subtle secondary hairline fissure fork
    if (s === 6 || s === 11) {
      const fDir = dir + (seededHash(seed * 91 + s) > 0.5 ? 0.52 : -0.48);
      const fLen = segLen * 3.4;
      const fx = cx + Math.cos(fDir) * fLen;
      const fy = cy + Math.sin(fDir) * fLen;
      ctx.moveTo(cx, cy);
      ctx.lineTo(fx, fy);
      ctx.moveTo(cx, cy);
    }
  }
  ctx.stroke();
  ctx.restore();
  if (bctx) {
    bctx.stroke();
    bctx.restore();
  }

  // Wrap-around ghost stroke for seamless tiling
  if (cx > size || cy > size || cx < 0 || cy < 0) {
    const ox = cx > size ? -size : cx < 0 ? size : 0;
    const oy = cy > size ? -size : cy < 0 ? size : 0;
    if (ox !== 0 || oy !== 0) {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth * 0.85;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(cx, cy);
      ctx.stroke();
      ctx.restore();
    }
  }
}

function createFloorCanvasTexture(
  kind: RoomFloorMaterialKind,
  baseHex: string,
  maxAnisotropy: number,
  repeatX: number,
  repeatY: number,
): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const bc = document.createElement('canvas');
  bc.width = size;
  bc.height = size;
  const bctx = bc.getContext('2d')!;

  const baseCol = new THREE.Color(baseHex);
  const luma = baseCol.r * 0.299 + baseCol.g * 0.587 + baseCol.b * 0.114;
  const isDarkBase = luma < 0.34;
  const toRgb = (col: THREE.Color, delta = 0, warmShift = 0) => {
    const r = Math.min(255, Math.max(0, Math.round((col.r + delta + warmShift * 0.4) * 255)));
    const g = Math.min(255, Math.max(0, Math.round((col.g + delta) * 255)));
    const b = Math.min(255, Math.max(0, Math.round((col.b + delta - warmShift * 0.5) * 255)));
    return `rgb(${r},${g},${b})`;
  };

  ctx.fillStyle = toRgb(baseCol);
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#929292';
  bctx.fillRect(0, 0, size, size);

  if (kind === 'oak_herringbone') {
    // True Parisian Point de Hongrie (French Chevron) parquet — mathematically seamless on 512x512
    const cols = 8; // 64px wide chevron columns -> 4 full V-pairs across 512px
    const colW = size / cols; // 64
    const rowH = 32; // 16 rows per 512px
    const slantY = 48; // classic ~37 deg Parisian chevron angle

    for (let col = 0; col < cols; col++) {
      const x0 = col * colW;
      const x1 = x0 + colW;
      const slopesDown = col % 2 === 0;
      for (let row = -3; row < size / rowH + 3; row++) {
        const yBase = row * rowH;
        const wrapRow = ((row % (size / rowH)) + size / rowH) % (size / rowH);
        const hSeed = col * 73 + wrapRow * 29;
        const toneDelta = (seededHash(hSeed) - 0.5) * 0.085;
        const warmDelta = (seededHash(hSeed + 17) - 0.5) * 0.03;

        const yL0 = slopesDown ? yBase : yBase + slantY;
        const yR0 = slopesDown ? yBase + slantY : yBase;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x0, yL0);
        ctx.lineTo(x1, yR0);
        ctx.lineTo(x1, yR0 + rowH);
        ctx.lineTo(x0, yL0 + rowH);
        ctx.closePath();

        // Subtle directional sheen gradient per chevron plank
        const plankGrad = ctx.createLinearGradient(x0, yL0, x1, yR0 + rowH);
        plankGrad.addColorStop(0, toRgb(baseCol, toneDelta + 0.018, warmDelta));
        plankGrad.addColorStop(0.5, toRgb(baseCol, toneDelta, warmDelta));
        plankGrad.addColorStop(1, toRgb(baseCol, toneDelta - 0.022, warmDelta));
        ctx.fillStyle = plankGrad;
        ctx.fill();
        ctx.clip();

        // Natural fine wood grain fibers aligned strictly along the chevron plank angle
        for (let g = 0; g < 6; g++) {
          const frac = (g + 0.4 + seededHash(hSeed + g * 11) * 0.35) / 6;
          const gyL = yL0 + frac * rowH;
          const gyR = yR0 + frac * rowH;
          ctx.strokeStyle = toRgb(baseCol, toneDelta - 0.055 - (g % 2) * 0.02, warmDelta);
          ctx.lineWidth = g % 3 === 0 ? 1.4 : 0.85;
          ctx.beginPath();
          ctx.moveTo(x0 - 4, gyL);
          ctx.quadraticCurveTo(
            (x0 + x1) / 2,
            (gyL + gyR) / 2 + (seededHash(hSeed + g * 5) - 0.5) * 4.5,
            x1 + 4,
            gyR,
          );
          ctx.stroke();
        }
        ctx.restore();

        // Crisp V-groove micro-bevel seam
        ctx.strokeStyle = toRgb(baseCol, -0.14);
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(x0, yL0);
        ctx.lineTo(x1, yR0);
        ctx.lineTo(x1, yR0 + rowH);
        ctx.lineTo(x0, yL0 + rowH);
        ctx.closePath();
        ctx.stroke();

        bctx.strokeStyle = '#3c3c3c';
        bctx.lineWidth = 1.8;
        bctx.beginPath();
        bctx.moveTo(x0, yL0);
        bctx.lineTo(x1, yR0);
        bctx.lineTo(x1, yR0 + rowH);
        bctx.lineTo(x0, yL0 + rowH);
        bctx.closePath();
        bctx.stroke();
      }
    }
  } else if (kind === 'walnut_plank' || kind === 'light_oak_plank') {
    const planks = 6;
    const plankH = size / planks;
    for (let i = 0; i < planks; i++) {
      const y = i * plankH;
      const splitX = Math.round(((i * 197 + 73) % (size - 120)) + 60);
      const subPlanks: Array<[number, number, number]> = [
        [0, splitX, i * 31 + 3],
        [splitX, size, i * 31 + 19],
      ];
      for (const [xStart, xEnd, pSeed] of subPlanks) {
        const delta = (seededHash(pSeed) - 0.5) * 0.08;
        const warm = (seededHash(pSeed + 9) - 0.5) * 0.025;
        const grad = ctx.createLinearGradient(xStart, y, xStart, y + plankH);
        grad.addColorStop(0, toRgb(baseCol, delta + 0.015, warm));
        grad.addColorStop(0.85, toRgb(baseCol, delta - 0.01, warm));
        grad.addColorStop(1, toRgb(baseCol, delta - 0.04, warm));
        ctx.fillStyle = grad;
        ctx.fillRect(xStart, y, xEnd - xStart, plankH - 1.5);

        ctx.save();
        ctx.beginPath();
        ctx.rect(xStart, y, xEnd - xStart, plankH - 1.5);
        ctx.clip();
        for (let g = 0; g < 10; g++) {
          const gy = y + ((g + 0.35) * plankH) / 10;
          ctx.strokeStyle = toRgb(baseCol, delta - 0.045 - (g % 3) * 0.012, warm);
          ctx.lineWidth = g % 3 === 0 ? 1.4 : 0.8;
          ctx.beginPath();
          ctx.moveTo(xStart, gy);
          ctx.bezierCurveTo(
            xStart + (xEnd - xStart) * 0.33,
            gy + (seededHash(pSeed + g * 7) - 0.5) * 7,
            xStart + (xEnd - xStart) * 0.67,
            gy + (seededHash(pSeed + g * 13) - 0.5) * 7,
            xEnd,
            gy,
          );
          ctx.stroke();
        }
        ctx.restore();
      }
      // Subtle micro-bevel plank seams
      ctx.fillStyle = toRgb(baseCol, -0.15);
      ctx.fillRect(0, y + plankH - 1.8, size, 1.8);
      ctx.fillRect(splitX - 0.8, y, 1.6, plankH);

      bctx.fillStyle = '#383838';
      bctx.fillRect(0, y + plankH - 2, size, 2);
      bctx.fillRect(splitX - 1, y, 2, plankH);
    }
  } else if (kind === 'calacatta_marble' || kind === 'travertine_stone') {
    const tiles = 2;
    const step = size / tiles;
    // Large-format slab tone depth + mineral clouding
    for (let r = 0; r < tiles; r++) {
      for (let cIdx = 0; cIdx < tiles; cIdx++) {
        const delta = ((r * 3 + cIdx * 5) % 4 - 1.5) * 0.008;
        ctx.fillStyle = toRgb(baseCol, delta);
        ctx.fillRect(cIdx * step, r * step, step, step);
      }
    }
    for (let i = 0; i < 65; i++) {
      const cx = seededHash(i * 19 + 1) * size;
      const cy = seededHash(i * 23 + 7) * size;
      const rad = 36 + seededHash(i * 31) * 78;
      const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
      if (isDarkBase) {
        grad.addColorStop(0, i % 3 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(180,152,110,0.032)');
      } else {
        grad.addColorStop(0, i % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(128,116,100,0.055)');
      }
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    }

    if (kind === 'calacatta_marble') {
      // Organic diagonal branching marble veining (Nero Marquina or Calacatta Gold)
      const veinCount = isDarkBase ? 15 : 18;
      for (let v = 0; v < veinCount; v++) {
        const sx = seededHash(v * 41 + 3) * size;
        const sy = seededHash(v * 53 + 11) * size;
        const angle = (v % 3 === 0 ? 0.42 : 0.68) + (seededHash(v * 17) - 0.5) * 0.28;
        const len = 180 + seededHash(v * 29) * 240;
        const stroke = isDarkBase
          ? v % 4 === 0
            ? 'rgba(218, 190, 146, 0.30)'
            : 'rgba(238, 242, 246, 0.24)'
          : v % 4 === 0
            ? 'rgba(184, 158, 122, 0.28)'
            : 'rgba(124, 122, 118, 0.22)';
        const lw = v % 3 === 0 ? 2.4 : 1.05;
        drawOrganicBranchingVein(ctx, bctx, size, sx, sy, angle, len, stroke, lw, v + 5, !isDarkBase);
      }
    } else {
      // Honed Roman vein-cut Travertine: soft linear mineral strata + natural micro-pores
      for (let v = 0; v < 46; v++) {
        const sy = (v * (size / 46) + seededHash(v * 13) * 8) % size;
        ctx.strokeStyle =
          v % 3 === 0
            ? 'rgba(255, 250, 242, 0.28)'
            : v % 2 === 0
              ? 'rgba(150, 130, 105, 0.22)'
              : 'rgba(128, 110, 88, 0.14)';
        ctx.lineWidth = 1.6 + (v % 5) * 0.9;
        ctx.beginPath();
        ctx.moveTo(0, sy);
        ctx.bezierCurveTo(size * 0.33, sy + (v % 2 === 0 ? 4 : -4), size * 0.66, sy + (v % 2 === 0 ? -3 : 5), size, sy);
        ctx.stroke();
      }
      // Subtle travertine mineral pits
      for (let p = 0; p < 120; p++) {
        const px = seededHash(p * 67 + 2) * size;
        const py = seededHash(p * 79 + 5) * size;
        const pw = 3 + seededHash(p * 11) * 9;
        ctx.fillStyle = 'rgba(122, 104, 84, 0.14)';
        ctx.fillRect(px, py, pw, 1.5);
        bctx.fillStyle = '#686868';
        bctx.fillRect(px, py, pw, 1.5);
      }
    }

    // Ultra-refined rectified architectural slab grout seams
    ctx.strokeStyle = isDarkBase ? 'rgba(12, 14, 18, 0.32)' : 'rgba(118, 110, 98, 0.18)';
    ctx.lineWidth = 1.3;
    bctx.strokeStyle = '#5c5c5c';
    bctx.lineWidth = 2;
    for (let i = 0; i <= tiles; i++) {
      ctx.beginPath();
      ctx.moveTo(i * step, 0);
      ctx.lineTo(i * step, size);
      ctx.moveTo(0, i * step);
      ctx.lineTo(size, i * step);
      ctx.stroke();

      bctx.beginPath();
      bctx.moveTo(i * step, 0);
      bctx.lineTo(i * step, size);
      bctx.moveTo(0, i * step);
      bctx.lineTo(size, i * step);
      bctx.stroke();
    }
  } else if (kind === 'terrazzo_light') {
    // Organic Venetian Terrazzo with irregular angular marble chips
    const chips = ['#BFA992', '#8D7B68', '#D6C8B4', '#6E786E', '#C38D6B', '#EFE9DF', '#5A554E'];
    for (let i = 0; i < 460; i++) {
      const cx = seededHash(i * 37 + 3) * size;
      const cy = seededHash(i * 53 + 9) * size;
      const rad = 2.2 + seededHash(i * 17) * 7.2;
      const sides = 4 + (i % 3);
      ctx.fillStyle = chips[i % chips.length];
      ctx.beginPath();
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2 + seededHash(i * 11 + s) * 0.6;
        const r = rad * (0.62 + seededHash(i * 19 + s) * 0.5);
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
  } else if (kind === 'marble_checkerboard') {
    // Classic Parisian / Haussmann 45° diagonal checkerboard marble (Nero/Emerald/Cocoa + Creamy Carrara)
    const creamCol = new THREE.Color('#F2EEE6');
    const darkCol = isDarkBase ? baseCol.clone() : new THREE.Color('#25282D');
    const toColRgb = (cObj: THREE.Color, delta: number) => {
      const r = Math.min(255, Math.max(0, Math.round((cObj.r + delta) * 255)));
      const g = Math.min(255, Math.max(0, Math.round((cObj.g + delta) * 255)));
      const b = Math.min(255, Math.max(0, Math.round((cObj.b + delta) * 255)));
      return `rgb(${r},${g},${b})`;
    };

    // Seamless 2×2 diamond tiling across 512×512 canvas (each diamond spans half-tile = 256px)
    const step = size / 2;
    const half = step / 2;
    for (let gy = -1; gy <= 3; gy++) {
      for (let gx = -1; gx <= 3; gx++) {
        // Two interlocking diamond lattices ensure 100% seamless wrap across tile boundaries
        for (let sub = 0; sub < 2; sub++) {
          const cx = gx * step + (sub === 1 ? half : 0);
          const cy = gy * step + (sub === 1 ? half : 0);
          const isDarkDiamond = sub === 1;
          const seed = Math.abs(gx * 37 + gy * 71 + sub * 19 + 11);
          const tileDelta = (seededHash(seed) - 0.5) * 0.032;

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(cx, cy - half);
          ctx.lineTo(cx + half, cy);
          ctx.lineTo(cx, cy + half);
          ctx.lineTo(cx - half, cy);
          ctx.closePath();
          ctx.fillStyle = toColRgb(isDarkDiamond ? darkCol : creamCol, tileDelta);
          ctx.fill();
          ctx.clip();

          // Soft natural stone clouding inside each marble diamond
          for (let cl = 0; cl < 3; cl++) {
            const rx = cx + (seededHash(seed + cl * 13) - 0.5) * step * 0.7;
            const ry = cy + (seededHash(seed + cl * 29) - 0.5) * step * 0.7;
            const rad = 28 + seededHash(seed + cl * 7) * 48;
            const gr = ctx.createRadialGradient(rx, ry, 2, rx, ry, rad);
            gr.addColorStop(
              0,
              isDarkDiamond ? 'rgba(255,255,255,0.055)' : 'rgba(136,128,118,0.065)',
            );
            gr.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = gr;
            ctx.fillRect(rx - rad, ry - rad, rad * 2, rad * 2);
          }

          // Delicate clipped marble veining unique to each diamond
          for (let v = 0; v < 2; v++) {
            const vx0 = cx - half + seededHash(seed + v * 41) * step;
            const vy0 = cy - half + seededHash(seed + v * 53) * step;
            const ang = 0.55 + (seededHash(seed + v * 17) - 0.5) * 0.65;
            const vStroke = isDarkDiamond
              ? v === 0
                ? 'rgba(235, 232, 224, 0.24)'
                : 'rgba(196, 174, 138, 0.18)'
              : v === 0
                ? 'rgba(128, 124, 118, 0.20)'
                : 'rgba(176, 158, 132, 0.18)';
            ctx.strokeStyle = vStroke;
            ctx.lineWidth = v === 0 ? 1.5 : 0.9;
            ctx.beginPath();
            ctx.moveTo(vx0 - Math.cos(ang) * 90, vy0 - Math.sin(ang) * 90);
            ctx.quadraticCurveTo(
              vx0 + (seededHash(seed + v * 9) - 0.5) * 26,
              vy0 + (seededHash(seed + v * 15) - 0.5) * 26,
              vx0 + Math.cos(ang) * 90,
              vy0 + Math.sin(ang) * 90,
            );
            ctx.stroke();
          }
          ctx.restore();

          // Crisp rectified stone grout line & bump recess
          ctx.strokeStyle = 'rgba(110, 104, 96, 0.34)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(cx, cy - half);
          ctx.lineTo(cx + half, cy);
          ctx.lineTo(cx, cy + half);
          ctx.lineTo(cx - half, cy);
          ctx.closePath();
          ctx.stroke();

          bctx.strokeStyle = '#4e4e4e';
          bctx.lineWidth = 2.2;
          bctx.beginPath();
          bctx.moveTo(cx, cy - half);
          bctx.lineTo(cx + half, cy);
          bctx.lineTo(cx, cy + half);
          bctx.lineTo(cx - half, cy);
          bctx.closePath();
          bctx.stroke();
        }
      }
    }
  } else if (kind === 'terracotta_cotto') {
    // Handmade kiln-fired Mediterranean / Bodrum terracotta cotto square tiles (4×4 grid)
    const cells = 4;
    const step = size / cells;
    // Warm off-white lime mortar grout bed
    ctx.fillStyle = '#D9CFC0';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#525252';
    bctx.fillRect(0, 0, size, size);

    const grout = 4.5;
    for (let r = 0; r < cells; r++) {
      for (let colIdx = 0; colIdx < cells; colIdx++) {
        const seed = r * 53 + colIdx * 29 + 7;
        const x0 = colIdx * step + grout / 2;
        const y0 = r * step + grout / 2;
        const tw = step - grout;
        const th = step - grout;

        // Authentic kiln-fired variation per handmade tile
        const lumDelta = (seededHash(seed) - 0.5) * 0.11;
        const warmDelta = (seededHash(seed + 13) - 0.45) * 0.05;
        const tGrad = ctx.createLinearGradient(x0, y0, x0 + tw, y0 + th);
        tGrad.addColorStop(0, toRgb(baseCol, lumDelta + 0.025, warmDelta));
        tGrad.addColorStop(0.55, toRgb(baseCol, lumDelta, warmDelta));
        tGrad.addColorStop(1, toRgb(baseCol, lumDelta - 0.032, warmDelta * 0.8));

        ctx.fillStyle = tGrad;
        ctx.fillRect(x0, y0, tw, th);

        // Kiln blush & hand-troweled clay mineral patina
        ctx.save();
        ctx.beginPath();
        ctx.rect(x0, y0, tw, th);
        ctx.clip();
        for (let m = 0; m < 6; m++) {
          const mx = x0 + seededHash(seed + m * 17) * tw;
          const my = y0 + seededHash(seed + m * 31) * th;
          const rad = 16 + seededHash(seed + m * 11) * 32;
          const mGrad = ctx.createRadialGradient(mx, my, 2, mx, my, rad);
          mGrad.addColorStop(
            0,
            m % 2 === 0 ? 'rgba(244, 212, 182, 0.12)' : 'rgba(92, 42, 24, 0.11)',
          );
          mGrad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = mGrad;
          ctx.fillRect(mx - rad, my - rad, rad * 2, rad * 2);
        }
        // Subtle fine sandy clay speckles
        for (let s = 0; s < 14; s++) {
          const sx = x0 + seededHash(seed + s * 43) * tw;
          const sy = y0 + seededHash(seed + s * 61) * th;
          ctx.fillStyle = s % 2 === 0 ? 'rgba(248,236,220,0.14)' : 'rgba(68,32,18,0.14)';
          ctx.fillRect(sx, sy, 2, 2);
        }
        ctx.restore();

        // Soft bevelled handmade clay edge highlight
        ctx.strokeStyle = toRgb(baseCol, lumDelta - 0.06, warmDelta);
        ctx.lineWidth = 1.2;
        ctx.strokeRect(x0 + 0.6, y0 + 0.6, tw - 1.2, th - 1.2);

        bctx.fillStyle = '#9a9a9a';
        bctx.fillRect(x0 + 1, y0 + 1, tw - 2, th - 2);
      }
    }
  } else {
    // Hand-troweled Belgian microcement with layered warm/cool mineral depth
    for (let i = 0; i < 120; i++) {
      const cx = seededHash(i * 29 + 1) * size;
      const cy = seededHash(i * 43 + 5) * size;
      const rad = 32 + seededHash(i * 17) * 68;
      const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
      grad.addColorStop(0, i % 2 === 0 ? 'rgba(255,253,248,0.065)' : 'rgba(58,50,42,0.055)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));

  const bump = new THREE.CanvasTexture(bc);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(repeatX, repeatY);
  bump.anisotropy = Math.min(4, Math.max(1, maxAnisotropy));

  return { map, bump };
}

/**
 * Neutral white-centered limewash plaster texture with subtle baked-in architectural
 * corner/floor/ceiling ambient occlusion so wallMat.color tints any palette dynamically
 * while keeping rich tactile mineral plaster depth!
 */
function createLimewashWallTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const bc = document.createElement('canvas');
  bc.width = size;
  bc.height = size;
  const bctx = bc.getContext('2d')!;

  ctx.fillStyle = '#F7F6F4';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#8A8A8A';
  bctx.fillRect(0, 0, size, size);

  // Soft Venetian limewash broad trowel washes
  for (let i = 0; i < 110; i++) {
    const cx = seededHash(i * 47 + 3) * size;
    const cy = seededHash(i * 61 + 11) * size;
    const rx = 44 + seededHash(i * 19) * 86;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    const bright = i % 2 === 0;
    grad.addColorStop(0, bright ? 'rgba(255,255,255,0.08)' : 'rgba(130,124,116,0.055)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - rx, cy - rx, rx * 2, rx * 2);

    const bGrad = bctx.createRadialGradient(cx, cy, 2, cx, cy, rx * 0.7);
    bGrad.addColorStop(0, bright ? 'rgba(165,165,165,0.16)' : 'rgba(105,105,105,0.16)');
    bGrad.addColorStop(1, 'rgba(138,138,138,0)');
    bctx.fillStyle = bGrad;
    bctx.fillRect(cx - rx, cy - rx, rx * 2, rx * 2);
  }

  // Soft architectural Ambient Occlusion gradients (floor baseboard seam, ceiling cornice, vertical edges)
  const botAo = ctx.createLinearGradient(0, size, 0, size * 0.80);
  botAo.addColorStop(0, 'rgba(34, 28, 22, 0.20)');
  botAo.addColorStop(1, 'rgba(34, 28, 22, 0)');
  ctx.fillStyle = botAo;
  ctx.fillRect(0, size * 0.80, size, size * 0.20);

  const topAo = ctx.createLinearGradient(0, 0, 0, size * 0.14);
  topAo.addColorStop(0, 'rgba(34, 28, 22, 0.13)');
  topAo.addColorStop(1, 'rgba(34, 28, 22, 0)');
  ctx.fillStyle = topAo;
  ctx.fillRect(0, 0, size, size * 0.14);

  const leftAo = ctx.createLinearGradient(0, 0, size * 0.12, 0);
  leftAo.addColorStop(0, 'rgba(28, 22, 18, 0.14)');
  leftAo.addColorStop(1, 'rgba(28, 22, 18, 0)');
  ctx.fillStyle = leftAo;
  ctx.fillRect(0, 0, size * 0.12, size);

  const rightAo = ctx.createLinearGradient(size, 0, size * 0.90, 0);
  rightAo.addColorStop(0, 'rgba(28, 22, 18, 0.10)');
  rightAo.addColorStop(1, 'rgba(28, 22, 18, 0)');
  ctx.fillStyle = rightAo;
  ctx.fillRect(size * 0.90, 0, size * 0.10, size);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = Math.min(4, Math.max(1, maxAnisotropy));

  const bump = new THREE.CanvasTexture(bc);
  bump.wrapS = bump.wrapT = THREE.ClampToEdgeWrapping;
  bump.anisotropy = Math.min(4, Math.max(1, maxAnisotropy));

  return { map, bump };
}

function createWindowSkyTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, '#D4E6F8');
  grad.addColorStop(0.45, '#EDF4FC');
  grad.addColorStop(0.76, '#FFF7EA');
  grad.addColorStop(1, '#E6DFD2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);

  // Soft sunlit atmospheric cloud glow
  const sun = ctx.createRadialGradient(c.width * 0.68, c.height * 0.34, 8, c.width * 0.68, c.height * 0.34, 140);
  sun.addColorStop(0, 'rgba(255, 252, 240, 0.72)');
  sun.addColorStop(1, 'rgba(255, 252, 240, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, c.width, c.height);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCoveGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, 'rgba(255, 224, 168, 0.42)');
  grad.addColorStop(0.32, 'rgba(255, 218, 156, 0.18)');
  grad.addColorStop(1, 'rgba(255, 214, 150, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createZelligeTexture(baseHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const col = new THREE.Color(baseHex);
  const cols = 4;
  const rows = 8;
  const tw = size / cols;
  const th = size / rows;

  ctx.fillStyle = 'rgba(235, 230, 222, 0.9)';
  ctx.fillRect(0, 0, size, size);

  for (let r = 0; r < rows; r++) {
    for (let x = 0; x < cols; x++) {
      const shift = (r % 2) * (tw * 0.5);
      const px = (x * tw + shift) % size;
      const delta = (seededHash(r * 19 + x * 37) - 0.5) * 0.11;
      const rr = Math.min(255, Math.max(0, Math.round((col.r + delta) * 255)));
      const gg = Math.min(255, Math.max(0, Math.round((col.g + delta) * 255)));
      const bb = Math.min(255, Math.max(0, Math.round((col.b + delta) * 255)));
      const tGrad = ctx.createLinearGradient(px, r * th, px + tw, (r + 1) * th);
      tGrad.addColorStop(0, `rgb(${Math.min(255, rr + 14)},${Math.min(255, gg + 14)},${Math.min(255, bb + 14)})`);
      tGrad.addColorStop(0.5, `rgb(${rr},${gg},${bb})`);
      tGrad.addColorStop(1, `rgb(${Math.max(0, rr - 14)},${Math.max(0, gg - 14)},${Math.max(0, bb - 14)})`);
      ctx.fillStyle = tGrad;
      ctx.fillRect(px + 1, r * th + 1, tw - 2, th - 2);
      if (px + tw > size) {
        ctx.fillRect(0, r * th + 1, px + tw - size - 1, th - 2);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 3);
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  return tex;
}

function createArtCanvasTexture(
  palette: [string, string, string],
  variantSeed = 0,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 480;
  const ctx = c.getContext('2d')!;
  const w = c.width;
  const h = c.height;

  // Museum-grade warm cream passe-partout mat border
  ctx.fillStyle = '#F6F3EC';
  ctx.fillRect(0, 0, w, h);

  const pad = 28;
  const iw = w - pad * 2;
  const ih = h - pad * 2;

  // Subtle recessed mat bevel shadow
  ctx.strokeStyle = 'rgba(40, 34, 28, 0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(pad - 1, pad - 1, iw + 2, ih + 2);

  ctx.save();
  ctx.beginPath();
  ctx.rect(pad, pad, iw, ih);
  ctx.clip();

  // Raw textured linen/plaster artwork ground
  ctx.fillStyle = palette[0];
  ctx.fillRect(pad, pad, iw, ih);

  for (let i = 0; i < 42; i++) {
    const cx = pad + seededHash(i * 19 + variantSeed * 7) * iw;
    const cy = pad + seededHash(i * 31 + variantSeed * 13) * ih;
    const rad = 28 + seededHash(i * 11) * 72;
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(30,24,18,0.05)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }

  const variant = Math.abs(Math.round(variantSeed)) % 3;
  if (variant === 0) {
    // Organic sculpted Mediterranean plaster arch + warm brushstroke overlay
    ctx.fillStyle = palette[1];
    ctx.globalAlpha = 0.86;
    ctx.beginPath();
    ctx.moveTo(pad + iw * 0.14, pad + ih * 0.92);
    ctx.lineTo(pad + iw * 0.14, pad + ih * 0.44);
    ctx.bezierCurveTo(pad + iw * 0.14, pad + ih * 0.14, pad + iw * 0.72, pad + ih * 0.14, pad + iw * 0.72, pad + ih * 0.44);
    ctx.lineTo(pad + iw * 0.72, pad + ih * 0.92);
    ctx.closePath();
    ctx.fill();

    // Soft feathered secondary organic stone form
    ctx.fillStyle = palette[2];
    ctx.globalAlpha = 0.76;
    ctx.beginPath();
    ctx.ellipse(pad + iw * 0.64, pad + ih * 0.58, iw * 0.24, ih * 0.22, -0.25, 0, Math.PI * 2);
    ctx.fill();

    // Gallery fine textured dry-brush sweeping arc
    ctx.globalAlpha = 0.92;
    ctx.strokeStyle = palette[0];
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pad + iw * 0.08, pad + ih * 0.72);
    ctx.bezierCurveTo(pad + iw * 0.38, pad + ih * 0.48, pad + iw * 0.66, pad + ih * 0.84, pad + iw * 0.94, pad + ih * 0.52);
    ctx.stroke();
  } else if (variant === 1) {
    // Rothko-inspired quiet luxury feathered color-field blocks
    const topBand = ctx.createLinearGradient(0, pad + ih * 0.08, 0, pad + ih * 0.56);
    topBand.addColorStop(0, palette[1]);
    topBand.addColorStop(1, palette[1]);
    ctx.globalAlpha = 0.84;
    ctx.fillStyle = topBand;
    ctx.fillRect(pad + iw * 0.09, pad + ih * 0.09, iw * 0.82, ih * 0.44);

    ctx.globalAlpha = 0.82;
    ctx.fillStyle = palette[2];
    ctx.fillRect(pad + iw * 0.11, pad + ih * 0.58, iw * 0.78, ih * 0.32);

    // Subtle horizontal gold/sand horizon line
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = palette[0];
    ctx.fillRect(pad + iw * 0.06, pad + ih * 0.535, iw * 0.88, ih * 0.028);
  } else {
    // Expressive minimalist ink-wash & sculptural gallery curves
    ctx.globalAlpha = 0.82;
    ctx.fillStyle = palette[1];
    ctx.beginPath();
    ctx.arc(pad + iw * 0.48, pad + ih * 0.46, iw * 0.34, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 0.92;
    ctx.strokeStyle = palette[2];
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pad + iw * 0.18, pad + ih * 0.86);
    ctx.bezierCurveTo(pad + iw * 0.22, pad + ih * 0.32, pad + iw * 0.84, pad + ih * 0.68, pad + iw * 0.78, pad + ih * 0.14);
    ctx.stroke();

    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(pad + iw * 0.12, pad + ih * 0.26);
    ctx.quadraticCurveTo(pad + iw * 0.52, pad + ih * 0.48, pad + iw * 0.86, pad + ih * 0.82);
    ctx.stroke();
  }

  // Fine woven canvas micro-texture overlay
  ctx.globalAlpha = 0.05;
  ctx.strokeStyle = '#1E1A16';
  ctx.lineWidth = 1;
  for (let y = pad; y < pad + ih; y += 6) {
    ctx.beginPath();
    ctx.moveTo(pad, y);
    ctx.lineTo(pad + iw, y);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Authentic luxury Italian marble slab texture generator:
 * - 'calacatta_viola': Luminous creamy alabaster field laced with dramatic cabernet/plum breccia
 *   veining, soft dusty-rose mineral clouds, and subtle crystalline micro-fissures.
 * - 'verde_alpi': Deep alpine emerald-jade serpentine base laced with bold ivory-white and pale
 *   celadon branching mineral fractures.
 */
function createExoticMarbleTexture(
  variant: 'calacatta_viola' | 'verde_alpi',
  maxAnisotropy: number,
  repeatX = 2,
  repeatY = 1,
): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const bc = document.createElement('canvas');
  bc.width = size;
  bc.height = size;
  const bctx = bc.getContext('2d')!;

  const isViola = variant === 'calacatta_viola';
  ctx.fillStyle = isViola ? '#F3ECE7' : '#18372B';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#929292';
  bctx.fillRect(0, 0, size, size);

  // Soft mineral clouding & breccia patches
  for (let i = 0; i < 65; i++) {
    const cx = seededHash(i * 37 + 3) * size;
    const cy = seededHash(i * 53 + 11) * size;
    const rad = 34 + seededHash(i * 23) * 84;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    if (isViola) {
      grad.addColorStop(
        0,
        i % 3 === 0
          ? 'rgba(126, 62, 78, 0.14)'
          : i % 3 === 1
            ? 'rgba(255, 252, 248, 0.24)'
            : 'rgba(176, 146, 142, 0.12)',
      );
    } else {
      grad.addColorStop(
        0,
        i % 3 === 0
          ? 'rgba(46, 102, 78, 0.24)'
          : i % 3 === 1
            ? 'rgba(10, 26, 19, 0.28)'
            : 'rgba(196, 214, 202, 0.08)',
      );
    }
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }

  // Organic angular breccia mineral facets (authentic Italian Calacatta Viola & Verde Alpi stone structure)
  for (let b = 0; b < 24; b++) {
    const bx = seededHash(b * 61 + 5) * size;
    const by = seededHash(b * 73 + 9) * size;
    const rx = 28 + seededHash(b * 19) * 52;
    const ry = 16 + seededHash(b * 29) * 34;
    const rot = seededHash(b * 13) * Math.PI;
    const sides = 7 + (b % 3);
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(rot);
    ctx.beginPath();
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      const jitter = 0.72 + seededHash(b * 43 + s * 17) * 0.44;
      const px = Math.cos(a) * rx * jitter;
      const py = Math.sin(a) * ry * jitter;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = isViola
      ? b % 2 === 0
        ? 'rgba(250, 245, 240, 0.52)'
        : 'rgba(235, 224, 220, 0.38)'
      : b % 2 === 0
        ? 'rgba(24, 58, 45, 0.36)'
        : 'rgba(13, 36, 27, 0.42)';
    ctx.fill();
    ctx.strokeStyle = isViola ? 'rgba(96, 36, 54, 0.24)' : 'rgba(226, 234, 226, 0.22)';
    ctx.lineWidth = isViola ? 1.5 : 1.1;
    ctx.stroke();
    ctx.restore();
  }

  // Primary bold sweeping veins + delicate branching crystalline fractures
  const veinCount = isViola ? 28 : 28;
  for (let v = 0; v < veinCount; v++) {
    const sx = seededHash(v * 41 + 7) * size;
    const sy = seededHash(v * 67 + 13) * size;
    const angle = (v % 3 === 0 ? 0.38 : 0.72) + (seededHash(v * 17) - 0.5) * 0.42;
    const len = 185 + seededHash(v * 31) * 265;
    const stroke = isViola
      ? v % 4 === 0
        ? 'rgba(82, 26, 44, 0.62)'
        : v % 3 === 0
          ? 'rgba(116, 48, 66, 0.46)'
          : 'rgba(148, 108, 114, 0.30)'
      : v % 4 === 0
        ? 'rgba(242, 244, 238, 0.56)'
        : v % 3 === 0
          ? 'rgba(196, 214, 200, 0.42)'
          : 'rgba(128, 166, 146, 0.28)';
    const lw = v % 4 === 0 ? 3.8 : v % 2 === 0 ? 1.9 : 1.0;
    drawOrganicBranchingVein(ctx, bctx, size, sx, sy, angle, len, stroke, lw, v + 31, isViola);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));

  const bump = new THREE.CanvasTexture(bc);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(repeatX, repeatY);
  bump.anisotropy = Math.min(4, Math.max(1, maxAnisotropy));

  return { map, bump };
}

/**
 * Warm glowing architectural fireplace flame ribbon texture (amber/gold/ivory tongues)
 */
function createFireplaceFlameTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);

  // Warm ember bed glow along bottom
  const bedGrad = ctx.createLinearGradient(0, c.height, 0, c.height * 0.2);
  bedGrad.addColorStop(0, 'rgba(255, 118, 22, 0.95)');
  bedGrad.addColorStop(0.32, 'rgba(255, 178, 52, 0.65)');
  bedGrad.addColorStop(0.75, 'rgba(255, 206, 98, 0.14)');
  bedGrad.addColorStop(1, 'rgba(255, 206, 98, 0)');
  ctx.fillStyle = bedGrad;
  ctx.fillRect(0, 0, c.width, c.height);

  // Sculpted organic dancing flame tongues
  const tongues = 11;
  for (let i = 0; i < tongues; i++) {
    const cx = 42 + (i / (tongues - 1)) * (c.width - 84);
    const h = 88 + seededHash(i * 19 + 3) * 78;
    const w = 22 + seededHash(i * 27 + 7) * 18;
    const sway = (seededHash(i * 11) - 0.5) * 18;

    const grad = ctx.createRadialGradient(cx, c.height - 14, 4, cx + sway * 0.4, c.height - h * 0.55, h);
    grad.addColorStop(0, 'rgba(255, 250, 224, 0.96)');
    grad.addColorStop(0.32, 'rgba(255, 200, 74, 0.88)');
    grad.addColorStop(0.68, 'rgba(240, 108, 24, 0.55)');
    grad.addColorStop(1, 'rgba(210, 62, 10, 0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx - w, c.height);
    ctx.quadraticCurveTo(cx - w * 0.55, c.height - h * 0.55, cx + sway, c.height - h);
    ctx.quadraticCurveTo(cx + w * 0.55, c.height - h * 0.55, cx + w, c.height);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCountertopStoneTexture(
  baseHex: string,
  maxAnisotropy: number,
  exoticStone?: 'calacatta_viola' | 'verde_alpi',
): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  if (exoticStone) {
    return createExoticMarbleTexture(exoticStone, maxAnisotropy, 2, 1);
  }

  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const bc = document.createElement('canvas');
  bc.width = size;
  bc.height = size;
  const bctx = bc.getContext('2d')!;

  const col = new THREE.Color(baseHex);
  const luma = col.r * 0.299 + col.g * 0.587 + col.b * 0.114;
  const isDark = luma < 0.34;
  const isWarmTravertine = !isDark && col.r - col.b > 0.075;

  ctx.fillStyle = `#${col.getHexString()}`;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, size, size);

  // Soft mineral clouding
  for (let i = 0; i < 55; i++) {
    const cx = seededHash(i * 37 + 1) * size;
    const cy = seededHash(i * 59 + 7) * size;
    const rad = 38 + seededHash(i * 19) * 74;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    grad.addColorStop(
      0,
      isDark
        ? i % 2 === 0
          ? 'rgba(255,255,255,0.045)'
          : 'rgba(186,158,116,0.04)'
        : i % 2 === 0
          ? 'rgba(255,255,255,0.10)'
          : 'rgba(130,118,104,0.055)',
    );
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }

  if (isWarmTravertine) {
    for (let v = 0; v < 40; v++) {
      const sy = (v * (size / 40) + seededHash(v * 11) * 7) % size;
      ctx.strokeStyle =
        v % 2 === 0 ? 'rgba(154, 134, 108, 0.24)' : 'rgba(255, 250, 242, 0.28)';
      ctx.lineWidth = 1.8 + (v % 4);
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.bezierCurveTo(size * 0.35, sy + 4, size * 0.7, sy - 4, size, sy + 1);
      ctx.stroke();
      bctx.strokeStyle = '#767676';
      bctx.lineWidth = 1.4;
      bctx.stroke();
    }
  } else {
    const veinCount = isDark ? 16 : 20;
    for (let v = 0; v < veinCount; v++) {
      const sx = seededHash(v * 43 + 5) * size;
      const sy = seededHash(v * 67 + 9) * size;
      const angle = 0.45 + (seededHash(v * 23) - 0.5) * 0.35;
      const len = 170 + seededHash(v * 31) * 230;
      const stroke = isDark
        ? v % 4 === 0
          ? 'rgba(220, 192, 148, 0.32)'
          : 'rgba(240, 244, 248, 0.25)'
        : v % 4 === 0
          ? 'rgba(186, 160, 126, 0.28)'
          : 'rgba(128, 130, 136, 0.24)';
      drawOrganicBranchingVein(ctx, bctx, size, sx, sy, angle, len, stroke, v % 3 === 0 ? 2.5 : 1.15, v + 19, !isDark);
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 1);
  map.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));

  const bump = new THREE.CanvasTexture(bc);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(2, 1);
  bump.anisotropy = Math.min(4, Math.max(1, maxAnisotropy));

  return { map, bump };
}

function createCabinetVeneerTexture(
  baseHex: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const col = new THREE.Color(baseHex);
  const toRgb = (delta: number) => {
    const r = Math.min(255, Math.max(0, Math.round((col.r + delta) * 255)));
    const g = Math.min(255, Math.max(0, Math.round((col.g + delta) * 255)));
    const b = Math.min(255, Math.max(0, Math.round((col.b + delta) * 255)));
    return `rgb(${r},${g},${b})`;
  };

  ctx.fillStyle = toRgb(0);
  ctx.fillRect(0, 0, size, size);

  // Fine vertical Italian timber veneer grain
  for (let x = 0; x < size; x += 4) {
    const delta = (((x * 19 + 11) % 13) - 6) * 0.0055;
    ctx.fillStyle = toRgb(delta);
    ctx.fillRect(x, 0, 4, size);
  }
  ctx.strokeStyle = toRgb(-0.045);
  ctx.lineWidth = 1;
  for (let i = 0; i < 24; i++) {
    const gx = (i * 11 + 5) % size;
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.bezierCurveTo(gx + 3, size * 0.35, gx - 3, size * 0.7, gx, size);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  return tex;
}

interface ShellMaterialRefs {
  wallMat: THREE.MeshStandardMaterial;
  accentWallMat: THREE.MeshStandardMaterial;
  floorMat: THREE.MeshStandardMaterial;
  baseboardMat: THREE.MeshStandardMaterial;
  cabinetPrimaryMat: THREE.MeshStandardMaterial;
  cabinetWoodMat: THREE.MeshStandardMaterial;
  countertopMat: THREE.MeshStandardMaterial;
  hardwareMat: THREE.MeshStandardMaterial;
  ledMat: THREE.MeshStandardMaterial;
}

function buildKitchenRunGroup(
  run: KitchenCabinetRunSpec,
  shell: ComposedRoomShellSpec,
  mats: ShellMaterialRefs,
  registerGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  registerMat: <T extends THREE.Material>(m: T) => T,
): THREE.Group {
  const g = new THREE.Group();
  g.name = `KitchenRun_${run.wall}`;

  const halfW = shell.widthCm / 200;
  const halfD = shell.depthCm / 200;
  const totalLenM = (run.endCm - run.startCm) / 100;
  const centerAlongM = ((run.startCm + run.endCm) / 2) / 100;
  const depthM = (run.baseDepthCm ?? 62) / 100;
  const baseHM = (run.baseHeightCm ?? 88) / 100;
  const plinthH = 0.1;
  const counterThick = 0.036;
  const tallLeftM = (run.tallColumnLeftCm ?? 0) / 100;
  const tallRightM = (run.tallColumnRightCm ?? 0) / 100;
  const tallH = Math.min(2.38, shell.heightCm / 100 - 0.14);

  const localRun = new THREE.Group();

  // Dark recessed appliance niche liner & undermount sink interior materials
  const nicheLinerMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: '#191C22',
      roughness: 0.65,
      metalness: 0.15,
    }),
  );
  const sinkBasinMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: '#2B3038',
      roughness: 0.34,
      metalness: 0.68,
    }),
  );
  const sinkDrainMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: '#D8DFE8',
      roughness: 0.16,
      metalness: 0.94,
    }),
  );

  // Helper: Build a full-height tall cabinet section, carving true hollow framed niches
  // around any built-in appliance cutouts (ovens, microwaves, espresso machines, fridges)
  const buildTallSection = (
    secStartLocal: number,
    secWidth: number,
    frontMat: THREE.Material,
  ) => {
    const colCount = Math.max(1, Math.round(secWidth / 0.64));
    const colW = secWidth / colCount;
    const cheekT = 0.024;
    const backT = 0.03;

    for (let c = 0; c < colCount; c++) {
      const colStart = secStartLocal + c * colW;
      const colCenter = colStart + colW / 2;
      const colWorldStartCm = (colStart + centerAlongM) * 100;
      const colWorldEndCm = (colStart + colW + centerAlongM) * 100;

      const cutouts = (run.applianceCutouts ?? [])
        .filter((co) => co.centerCm >= colWorldStartCm - 4 && co.centerCm <= colWorldEndCm + 4)
        .sort((a, b) => a.bottomCm - b.bottomCm);

      const hasFloorCutout = cutouts.some((co) => co.bottomCm <= 12);

      // Recessed dark toe-kick plinth under every non-floor-cutout column
      if (!hasFloorCutout) {
        const kick = new THREE.Mesh(
          registerGeo(new THREE.BoxGeometry(colW - 0.008, plinthH, depthM - 0.07)),
          mats.hardwareMat,
        );
        kick.position.set(colCenter, plinthH / 2, (depthM - 0.07) / 2);
        localRun.add(kick);
      }

      if (cutouts.length === 0) {
        // Solid tall pantry/cabinet column with recessed seam & vertical pull
        const body = new THREE.Mesh(
          registerGeo(new THREE.BoxGeometry(colW - 0.008, tallH - plinthH, depthM)),
          frontMat,
        );
        body.position.set(colCenter, plinthH + (tallH - plinthH) / 2, depthM / 2);
        body.castShadow = true;
        body.receiveShadow = true;
        localRun.add(body);

        const pull = new THREE.Mesh(
          registerGeo(new THREE.BoxGeometry(0.014, 0.34, 0.024)),
          mats.hardwareMat,
        );
        pull.position.set(colStart + colW - 0.055, 1.18, depthM + 0.012);
        localRun.add(pull);
      } else {
        // Framed hollow appliance column: full-height left & right cheeks + rear backing panel
        const sideStartY = hasFloorCutout ? 0 : plinthH;
        const sideH = tallH - sideStartY;
        const cheekGeo = registerGeo(new THREE.BoxGeometry(cheekT, sideH, depthM));
        for (const sx of [-1, 1]) {
          const cheek = new THREE.Mesh(cheekGeo, frontMat);
          cheek.position.set(
            colCenter + sx * (colW / 2 - cheekT / 2 - 0.002),
            sideStartY + sideH / 2,
            depthM / 2,
          );
          cheek.castShadow = true;
          cheek.receiveShadow = true;
          localRun.add(cheek);
        }

        const rearPanel = new THREE.Mesh(
          registerGeo(new THREE.BoxGeometry(colW - cheekT * 2, sideH, backT)),
          nicheLinerMat,
        );
        rearPanel.position.set(colCenter, sideStartY + sideH / 2, backT / 2);
        localRun.add(rearPanel);

        // Fill solid cabinet boxes below, between, and above the appliance openings
        const innerW = colW - cheekT * 2 - 0.004;
        let cursorY = hasFloorCutout ? 0 : plinthH;

        for (const co of cutouts) {
          const botM = Math.max(cursorY, co.bottomCm / 100);
          const topM = Math.min(tallH, co.topCm / 100);

          if (botM - cursorY > 0.014) {
            const segH = botM - cursorY;
            const seg = new THREE.Mesh(
              registerGeo(new THREE.BoxGeometry(innerW, segH, depthM)),
              frontMat,
            );
            seg.position.set(colCenter, cursorY + segH / 2, depthM / 2);
            seg.castShadow = true;
            seg.receiveShadow = true;
            localRun.add(seg);

            // Add drawer handle on lower cabinet section (e.g. under eye-level oven)
            if (segH >= 0.32) {
              const drawPull = new THREE.Mesh(
                registerGeo(new THREE.BoxGeometry(0.16, 0.012, 0.022)),
                mats.hardwareMat,
              );
              drawPull.position.set(colCenter, botM - 0.065, depthM + 0.012);
              localRun.add(drawPull);
            }
          }

          // Subtle recessed shelf lip right under the opening
          if (botM > 0.04) {
            const shelf = new THREE.Mesh(
              registerGeo(new THREE.BoxGeometry(innerW, 0.016, depthM - 0.01)),
              frontMat,
            );
            shelf.position.set(colCenter, botM - 0.008, (depthM - 0.01) / 2);
            localRun.add(shelf);
          }

          cursorY = Math.max(cursorY, topM);
        }

        // Upper cabinet cupboard above the topmost appliance
        if (tallH - cursorY > 0.04) {
          const topSegH = tallH - cursorY;
          const upperBox = new THREE.Mesh(
            registerGeo(new THREE.BoxGeometry(innerW, topSegH, depthM)),
            frontMat,
          );
          upperBox.position.set(colCenter, cursorY + topSegH / 2, depthM / 2);
          upperBox.castShadow = true;
          upperBox.receiveShadow = true;
          localRun.add(upperBox);

          if (topSegH >= 0.25) {
            const topPull = new THREE.Mesh(
              registerGeo(new THREE.BoxGeometry(0.16, 0.012, 0.022)),
              mats.hardwareMat,
            );
            topPull.position.set(colCenter, cursorY + 0.06, depthM + 0.012);
            localRun.add(topPull);
          }
        }
      }

      // Crisp dark vertical shadow seam between adjacent tall columns
      if (c > 0) {
        const seam = new THREE.Mesh(
          registerGeo(new THREE.BoxGeometry(0.007, tallH - plinthH, 0.014)),
          mats.hardwareMat,
        );
        seam.position.set(colStart, plinthH + (tallH - plinthH) / 2, depthM - 0.001);
        localRun.add(seam);
      }
    }
  };

  // Left & Right tall appliance/pantry towers
  if (tallLeftM > 0.05) {
    buildTallSection(-totalLenM / 2, tallLeftM, mats.cabinetPrimaryMat);
  }
  if (tallRightM > 0.05) {
    buildTallSection(totalLenM / 2 - tallRightM, tallRightM, mats.cabinetPrimaryMat);
  }

  // Middle working base cabinet run
  const midStart = -totalLenM / 2 + tallLeftM;
  const midEnd = totalLenM / 2 - tallRightM;
  const midLen = Math.max(0.6, midEnd - midStart);
  const midCenter = (midStart + midEnd) / 2;
  const baseBodyH = baseHM - plinthH - counterThick;

  // Optionally carve out clean 60.5 cm bays for under-counter dishwashers / ovens
  const rawCutoutCentersCm: number[] = [];
  if (typeof run.dishwasherCenterCm === 'number') {
    rawCutoutCentersCm.push(run.dishwasherCenterCm);
  }
  if (run.underCounterCutoutsCm && run.underCounterCutoutsCm.length > 0) {
    rawCutoutCentersCm.push(...run.underCounterCutoutsCm);
  }
  const dwHalfW = 0.304;
  const cutoutIntervals = rawCutoutCentersCm
    .map((c) => c / 100 - centerAlongM)
    .filter((lc) => lc - dwHalfW >= midStart - 0.02 && lc + dwHalfW <= midEnd + 0.02)
    .sort((a, b) => a - b)
    .map((lc): [number, number] => [Math.max(midStart, lc - dwHalfW), Math.min(midEnd, lc + dwHalfW)]);

  const baseSegments: Array<[number, number]> = [];
  let segCursor = midStart;
  for (const [cStart, cEnd] of cutoutIntervals) {
    if (cStart - segCursor > 0.06) {
      baseSegments.push([segCursor, cStart]);
    }
    segCursor = Math.max(segCursor, cEnd);
  }
  if (midEnd - segCursor > 0.06) {
    baseSegments.push([segCursor, midEnd]);
  }
  if (baseSegments.length === 0) {
    baseSegments.push([midStart, midEnd]);
  }

  const handleGeo = registerGeo(new THREE.BoxGeometry(0.145, 0.009, 0.018));
  const doorH = baseBodyH - 0.028;
  const seamGeo = registerGeo(new THREE.BoxGeometry(0.006, doorH, 0.014));

  for (const [segStart, segEnd] of baseSegments) {
    const segLen = segEnd - segStart;
    const segMid = (segStart + segEnd) / 2;

    // Lower solid carcass stops 15 cm below countertop so undermount sink basin drops cleanly into hollow cavity
    const lowerH = Math.max(0.25, baseBodyH - 0.15);
    const baseBody = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(segLen, lowerH, depthM - 0.01)),
      mats.cabinetPrimaryMat,
    );
    baseBody.position.set(segMid, plinthH + lowerH / 2, depthM / 2);
    baseBody.castShadow = true;
    baseBody.receiveShadow = true;
    localRun.add(baseBody);

    // Full-height front cabinet door fascia covering the upper 15 cm cleanly (with 2.2cm recessed Gola shadow channel)
    const upperFrontH = baseBodyH - lowerH - 0.022;
    const frontFascia = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(segLen, upperFrontH, 0.032)),
      mats.cabinetPrimaryMat,
    );
    frontFascia.position.set(segMid, plinthH + lowerH + upperFrontH / 2, depthM - 0.021);
    frontFascia.castShadow = true;
    frontFascia.receiveShadow = true;
    localRun.add(frontFascia);

    // Continuous Italian Gola recessed horizontal shadow channel directly under the stone countertop
    const golaStrip = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(segLen - 0.004, 0.022, 0.028)),
      mats.hardwareMat,
    );
    golaStrip.position.set(segMid, baseHM - counterThick - 0.011, depthM - 0.022);
    localRun.add(golaStrip);

    // Side end panels closing the upper 15 cm at left/right edges of segment
    const endPanelGeo = registerGeo(new THREE.BoxGeometry(0.024, upperFrontH + 0.022, depthM - 0.01));
    for (const ex of [segStart + 0.012, segEnd - 0.012]) {
      const ep = new THREE.Mesh(endPanelGeo, mats.cabinetPrimaryMat);
      ep.position.set(ex, plinthH + lowerH + (upperFrontH + 0.022) / 2, depthM / 2);
      localRun.add(ep);
    }

    const plinth = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(segLen, plinthH, depthM - 0.08)),
      mats.hardwareMat,
    );
    plinth.position.set(segMid, plinthH / 2, (depthM - 0.08) / 2);
    localRun.add(plinth);

    const segDoors = Math.max(1, Math.round(segLen / 0.58));
    const doorW = segLen / segDoors;
    for (let i = 0; i < segDoors; i++) {
      const dx = segStart + (i + 0.5) * doorW;
      if (i > 0) {
        const seam = new THREE.Mesh(seamGeo, nicheLinerMat);
        seam.position.set(segStart + i * doorW, plinthH + doorH / 2 + 0.006, depthM - 0.002);
        localRun.add(seam);
      }
      const handle = new THREE.Mesh(handleGeo, mats.hardwareMat);
      handle.position.set(dx, baseHM - counterThick - 0.058, depthM + 0.01);
      localRun.add(handle);
    }
  }

  // Stone / Quartz Countertop slab (with true mitered cutout & deep recessed undermount sink basin)
  const counterD = depthM + 0.025;
  const counterY = baseHM - counterThick / 2;

  if (typeof run.sinkCenterCm === 'number') {
    const sinkLocalX = run.sinkCenterCm / 100 - centerAlongM;
    const sinkW = 0.54;
    const sinkD = 0.40;
    const sinkCenterZ = depthM * 0.53;
    const sinkLeft = Math.max(midStart + 0.04, sinkLocalX - sinkW / 2);
    const sinkRight = Math.min(midEnd - 0.04, sinkLocalX + sinkW / 2);
    const sinkBackZ = Math.max(0.05, sinkCenterZ - sinkD / 2);
    const sinkFrontZ = Math.min(counterD - 0.04, sinkCenterZ + sinkD / 2);

    const addCounterPiece = (x0: number, x1: number, z0: number, z1: number) => {
      const pw = x1 - x0;
      const pd = z1 - z0;
      if (pw <= 0.01 || pd <= 0.01) return;
      const piece = new THREE.Mesh(
        registerGeo(new THREE.BoxGeometry(pw, counterThick, pd)),
        mats.countertopMat,
      );
      piece.position.set((x0 + x1) / 2, counterY, (z0 + z1) / 2);
      piece.castShadow = true;
      piece.receiveShadow = true;
      localRun.add(piece);
    };

    // 4 clean countertop pieces framing the sink opening
    addCounterPiece(midStart - 0.005, sinkLeft, 0, counterD);
    addCounterPiece(sinkRight, midEnd + 0.005, 0, counterD);
    addCounterPiece(sinkLeft, sinkRight, 0, sinkBackZ);
    addCounterPiece(sinkLeft, sinkRight, sinkFrontZ, counterD);

    // True recessed undermount sink basin (16 cm deep brushed dark stainless/granite bowl + chrome drain)
    const basinW = sinkRight - sinkLeft;
    const basinD = sinkFrontZ - sinkBackZ;
    const basinCx = (sinkLeft + sinkRight) / 2;
    const basinCz = (sinkBackZ + sinkFrontZ) / 2;
    const basinDepth = 0.16;
    const wallT = 0.012;

    // Top thin metallic perimeter rim
    const rimT = 0.014;
    const rimH = 0.005;
    const rimTopY = baseHM + rimH / 2;
    const addRimBar = (rw: number, rd: number, rx: number, rz: number) => {
      const r = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(rw, rimH, rd)), mats.hardwareMat);
      r.position.set(rx, rimTopY, rz);
      localRun.add(r);
    };
    addRimBar(basinW + rimT * 2, rimT, basinCx, sinkBackZ - rimT / 2);
    addRimBar(basinW + rimT * 2, rimT, basinCx, sinkFrontZ + rimT / 2);
    addRimBar(rimT, basinD, sinkLeft - rimT / 2, basinCz);
    addRimBar(rimT, basinD, sinkRight + rimT / 2, basinCz);

    // Recessed basin interior walls & floor
    const floorY = baseHM - basinDepth;
    const basinFloor = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(basinW, 0.012, basinD)),
      sinkBasinMat,
    );
    basinFloor.position.set(basinCx, floorY, basinCz);
    basinFloor.receiveShadow = true;
    localRun.add(basinFloor);

    const wallY = baseHM - basinDepth / 2;
    const backWall = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(basinW, basinDepth, wallT)),
      sinkBasinMat,
    );
    backWall.position.set(basinCx, wallY, sinkBackZ + wallT / 2);
    localRun.add(backWall);

    const frontWall = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(basinW, basinDepth, wallT)),
      sinkBasinMat,
    );
    frontWall.position.set(basinCx, wallY, sinkFrontZ - wallT / 2);
    localRun.add(frontWall);

    const sideWallGeo = registerGeo(new THREE.BoxGeometry(wallT, basinDepth, basinD));
    for (const sx of [sinkLeft + wallT / 2, sinkRight - wallT / 2]) {
      const sw = new THREE.Mesh(sideWallGeo, sinkBasinMat);
      sw.position.set(sx, wallY, basinCz);
      localRun.add(sw);
    }

    // Gleaming chrome basket strainer drain disc in basin center
    const drain = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(0.044, 0.044, 0.006, 24)),
      sinkDrainMat,
    );
    drain.position.set(basinCx, floorY + 0.008, basinCz);
    localRun.add(drain);
  } else {
    const counter = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(midLen + 0.01, counterThick, counterD)),
      mats.countertopMat,
    );
    counter.position.set(midCenter, counterY, counterD / 2);
    counter.castShadow = true;
    counter.receiveShadow = true;
    localRun.add(counter);
  }

  // Backsplash slab
  if (run.hasBacksplash !== false) {
    const splashH = 0.62;
    const splash = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(midLen, splashH, 0.022)),
      mats.countertopMat,
    );
    splash.position.set(midCenter, baseHM + splashH / 2, 0.012);
    splash.receiveShadow = true;
    localRun.add(splash);
  }

  // Floating upper wall cabinets with crisp vertical door subdivisions + bottom-edge pulls + 3000K LED bar
  if (run.hasUpperCabinets !== false) {
    const upperBottom = baseHM + 0.6;
    const upperH = Math.max(0.65, tallH - upperBottom);
    const upperD = 0.36;
    const hoodLocal =
      typeof run.hoodCutoutCenterCm === 'number'
        ? run.hoodCutoutCenterCm / 100 - centerAlongM
        : null;
    const hoodHalfW = 0.34;
    const upperSegments: Array<[number, number]> =
      hoodLocal !== null &&
      hoodLocal - hoodHalfW >= midStart - 0.02 &&
      hoodLocal + hoodHalfW <= midEnd + 0.02
        ? ([
            [midStart, Math.max(midStart, hoodLocal - hoodHalfW)],
            [Math.min(midEnd, hoodLocal + hoodHalfW), midEnd],
          ].filter(([a, b]) => b - a > 0.08) as Array<[number, number]>)
        : [[midStart, midEnd]];

    const uSeamGeo = registerGeo(new THREE.BoxGeometry(0.007, upperH - 0.012, 0.012));

    for (const [uStart, uEnd] of upperSegments) {
      const uLen = uEnd - uStart;
      const uMid = (uStart + uEnd) / 2;
      const upper = new THREE.Mesh(
        registerGeo(new THREE.BoxGeometry(uLen, upperH, upperD)),
        mats.cabinetWoodMat,
      );
      upper.position.set(uMid, upperBottom + upperH / 2, upperD / 2);
      upper.castShadow = true;
      upper.receiveShadow = true;
      localRun.add(upper);

      // Subdivide upper cabinets into realistic doors with vertical shadow reveals & pulls
      const upperDoors = Math.max(1, Math.round(uLen / 0.58));
      const uDoorW = uLen / upperDoors;
      for (let i = 0; i < upperDoors; i++) {
        const ux = uStart + (i + 0.5) * uDoorW;
        if (i > 0) {
          const uSeam = new THREE.Mesh(uSeamGeo, mats.hardwareMat);
          uSeam.position.set(uStart + i * uDoorW, upperBottom + upperH / 2, upperD - 0.002);
          localRun.add(uSeam);
        }
        const uPull = new THREE.Mesh(handleGeo, mats.hardwareMat);
        uPull.position.set(ux, upperBottom + 0.055, upperD + 0.011);
        localRun.add(uPull);
      }

      if (run.hasUnderCabinetLed !== false && uLen > 0.16) {
        const ledBar = new THREE.Mesh(
          registerGeo(new THREE.BoxGeometry(uLen - 0.08, 0.012, 0.024)),
          mats.ledMat,
        );
        ledBar.position.set(uMid, upperBottom - 0.006, upperD * 0.42);
        localRun.add(ledBar);
      }
    }
  }

  if (run.wall === 'back') {
    localRun.position.set(centerAlongM, 0, -halfD + 0.01);
  } else {
    localRun.rotation.y = Math.PI / 2;
    localRun.position.set(-halfW + 0.01, 0, centerAlongM);
  }

  g.add(localRun);
  return g;
}

function buildKitchenIslandGroup(
  island: KitchenIslandSpec,
  mats: ShellMaterialRefs,
  registerGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'KitchenWaterfallIsland';

  const w = island.widthCm / 100;
  const d = island.depthCm / 100;
  const h = (island.heightCm ?? 90) / 100;
  const plinthH = 0.09;
  const topThick = 0.045;
  const hasOverhang = island.overhangSide === 'front';
  const bodyD = hasOverhang ? d - 0.28 : d - 0.04;
  const bodyZOffset = hasOverhang ? -0.13 : 0;

  // Recessed base plinth
  const plinth = new THREE.Mesh(
    registerGeo(new THREE.BoxGeometry(w - 0.14, plinthH, bodyD - 0.08)),
    mats.hardwareMat,
  );
  plinth.position.set(0, plinthH / 2, bodyZOffset);
  g.add(plinth);

  // Main island cabinetry core
  const coreH = h - plinthH - topThick;
  const core = new THREE.Mesh(
    registerGeo(new THREE.BoxGeometry(w - 0.08, coreH, bodyD)),
    mats.cabinetPrimaryMat,
  );
  core.position.set(0, plinthH + coreH / 2, bodyZOffset);
  core.castShadow = true;
  core.receiveShadow = true;
  g.add(core);

  // Fluted oak slats along the front apron (Pinterest signature detail)
  if (island.flutedFront) {
    const slatCount = Math.min(34, Math.max(12, Math.floor((w - 0.12) / 0.06)));
    const slatGeo = registerGeo(new THREE.BoxGeometry(0.026, coreH - 0.02, 0.02));
    const frontZ = bodyZOffset + bodyD / 2 + 0.008;
    const span = w - 0.14;
    for (let i = 0; i < slatCount; i++) {
      const sx = -span / 2 + (i / Math.max(1, slatCount - 1)) * span;
      const slat = new THREE.Mesh(slatGeo, mats.cabinetWoodMat);
      slat.position.set(sx, plinthH + coreH / 2, frontZ);
      g.add(slat);
    }
  }

  // Top marble/quartz slab
  const topSlab = new THREE.Mesh(
    registerGeo(new THREE.BoxGeometry(w, topThick, d)),
    mats.countertopMat,
  );
  topSlab.position.set(0, h - topThick / 2, 0);
  topSlab.castShadow = true;
  topSlab.receiveShadow = true;
  g.add(topSlab);

  // Waterfall side marble slabs
  if (island.waterfallSides) {
    const sideGeo = registerGeo(new THREE.BoxGeometry(topThick, h - topThick, d));
    const leftSide = new THREE.Mesh(sideGeo, mats.countertopMat);
    leftSide.position.set(-w / 2 + topThick / 2, (h - topThick) / 2, 0);
    leftSide.castShadow = true;
    leftSide.receiveShadow = true;
    g.add(leftSide);

    const rightSide = new THREE.Mesh(sideGeo, mats.countertopMat);
    rightSide.position.set(w / 2 - topThick / 2, (h - topThick) / 2, 0);
    rightSide.castShadow = true;
    rightSide.receiveShadow = true;
    g.add(rightSide);
  }

  // Subtle warm recessed toe-kick LED wash along island front plinth (Pinterest luxury signature)
  const islandLed = new THREE.Mesh(
    registerGeo(new THREE.BoxGeometry(w - 0.24, 0.012, 0.016)),
    mats.ledMat,
  );
  islandLed.position.set(0, plinthH - 0.008, bodyZOffset + (bodyD - 0.08) / 2 + 0.004);
  g.add(islandLed);

  g.position.set(island.centerXCm / 100, 0, island.centerZCm / 100);
  return g;
}

function buildWallArtFrame(
  frame: RoomArtFrameSpec,
  shell: ComposedRoomShellSpec,
  frameMat: THREE.Material,
  registerGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  registerMat: <T extends THREE.Material>(m: T) => T,
  registerTex: <T extends THREE.Texture>(t: T) => T,
  variantSeed = 0,
): THREE.Group {
  const g = new THREE.Group();
  const w = frame.widthCm / 100;
  const h = frame.heightCm / 100;
  const halfW = shell.widthCm / 200;
  const halfD = shell.depthCm / 200;
  const rim = 0.024;
  const depth = 0.032;

  // Recessed gallery backing + 4 true 3D raised perimeter frame bars
  const backing = new THREE.Mesh(
    registerGeo(new THREE.BoxGeometry(w - rim * 0.8, h - rim * 0.8, 0.014)),
    frameMat,
  );
  backing.position.z = 0.007;
  backing.castShadow = true;
  g.add(backing);

  const topBar = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(w, rim, depth)), frameMat);
  topBar.position.set(0, h / 2 - rim / 2, depth / 2);
  const botBar = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(w, rim, depth)), frameMat);
  botBar.position.set(0, -h / 2 + rim / 2, depth / 2);
  const leftBar = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(rim, h - rim * 2, depth)), frameMat);
  leftBar.position.set(-w / 2 + rim / 2, 0, depth / 2);
  const rightBar = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(rim, h - rim * 2, depth)), frameMat);
  rightBar.position.set(w / 2 - rim / 2, 0, depth / 2);
  for (const bar of [topBar, botBar, leftBar, rightBar]) {
    bar.castShadow = true;
    bar.receiveShadow = true;
    g.add(bar);
  }

  const tex = registerTex(createArtCanvasTexture(frame.palette, variantSeed));
  const artMat = registerMat(
    new THREE.MeshStandardMaterial({
      map: tex,
      color: 0xffffff,
      roughness: 0.62,
      metalness: 0.02,
    }),
  );
  const canvasMesh = new THREE.Mesh(
    registerGeo(new THREE.PlaneGeometry(w - rim * 2, h - rim * 2)),
    artMat,
  );
  canvasMesh.position.z = 0.016;
  g.add(canvasMesh);

  if (frame.wall === 'back') {
    g.position.set(frame.offsetCm / 100, frame.centerYCm / 100, -halfD + 0.006);
  } else {
    g.rotation.y = Math.PI / 2;
    g.position.set(-halfW + 0.006, frame.centerYCm / 100, frame.offsetCm / 100);
  }
  return g;
}

/**
 * Generates a realistic softly pleated floor-to-ceiling Belgian linen curtain mesh
 * with smooth sinusoidal drapery folds and subtle hem flare.
 */
function createPleatedCurtainGeometry(
  widthM: number,
  heightM: number,
  folds = 6,
  amplitudeM = 0.032,
): THREE.BufferGeometry {
  const segX = folds * 6;
  const segY = 8;
  const geo = new THREE.PlaneGeometry(widthM, heightM, segX, segY);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = (x + widthM / 2) / widthM; // 0..1 across width
    const v = (heightM / 2 - y) / heightM; // 0 at top -> 1 at bottom hem
    const wave = Math.sin(u * folds * Math.PI * 2) * amplitudeM * (0.72 + 0.38 * v);
    const flare = (u - 0.5) * v * 0.035;
    pos.setX(i, x + flare);
    pos.setZ(i, wave);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildArchitecturalRoomShell(
  spec: ComposedRoomSpec,
  finish: MaterialFinish,
  maxAnisotropy: number,
  wireframe: boolean,
): {
  shellGroup: THREE.Group;
  mats: ShellMaterialRefs;
  disposeShell: () => void;
} {
  const shell = spec.shell;
  const geos: THREE.BufferGeometry[] = [];
  const matList: THREE.Material[] = [];
  const texList: THREE.Texture[] = [];

  const registerGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const registerMat = <T extends THREE.Material>(m: T): T => {
    matList.push(m);
    return m;
  };
  const registerTex = <T extends THREE.Texture>(t: T): T => {
    texList.push(t);
    return t;
  };

  const wM = shell.widthCm / 100;
  const dM = shell.depthCm / 100;
  const hM = shell.heightCm / 100;
  const halfW = wM / 2;
  const halfD = dM / 2;
  const wallT = 0.12;
  const slabT = 0.12;

  const activeWallHex = finish.partFinishes?.primary.hex || shell.wallColorHex;
  const activeFloorHex = finish.partFinishes?.secondary.hex || shell.floorTintHex;
  const activeAccentHex = finish.partFinishes?.accent.hex || shell.cabinetPrimaryHex || shell.accentWallColorHex;

  const { map: floorMap, bump: floorBump } = createFloorCanvasTexture(
    shell.floorMaterial,
    activeFloorHex,
    maxAnisotropy,
    Math.max(2, Math.round(wM / 1.4)),
    Math.max(2, Math.round(dM / 1.4)),
  );
  registerTex(floorMap);
  registerTex(floorBump);

  const isStoneFloor =
    shell.floorMaterial === 'calacatta_marble' ||
    shell.floorMaterial === 'travertine_stone' ||
    shell.floorMaterial === 'terrazzo_light' ||
    shell.floorMaterial === 'marble_checkerboard';
  const isTerracottaFloor = shell.floorMaterial === 'terracotta_cotto';

  const floorMat = registerMat(
    new THREE.MeshStandardMaterial({
      map: floorMap,
      bumpMap: floorBump,
      bumpScale: isTerracottaFloor ? 0.0065 : 0.0045,
      color: 0xffffff,
      roughness: isStoneFloor ? 0.22 : isTerracottaFloor ? 0.56 : 0.40,
      metalness: 0.02,
      wireframe,
    }),
  );

  // Tactile Venetian limewash plaster + subtle baked corner/floor Ambient Occlusion
  const limewash = createLimewashWallTexture(maxAnisotropy);
  registerTex(limewash.map);
  registerTex(limewash.bump);

  const wallMat = registerMat(
    new THREE.MeshStandardMaterial({
      map: limewash.map,
      bumpMap: limewash.bump,
      bumpScale: 0.0022,
      color: new THREE.Color(activeWallHex),
      roughness: 0.86,
      metalness: 0.0,
      wireframe,
    }),
  );

  const zelligeBaseHex =
    shell.kitchenRuns && shell.kitchenRuns.length > 0
      ? shell.accentWallColorHex
      : activeAccentHex;
  const zelligeTex =
    shell.backWallFeature === 'zellige_tile'
      ? registerTex(createZelligeTexture(zelligeBaseHex, maxAnisotropy))
      : null;

  const exoticStoneKind: 'calacatta_viola' | 'verde_alpi' | undefined =
    shell.backWallFeature === 'calacatta_viola_slab' || shell.leftWallFeature === 'calacatta_viola_slab'
      ? 'calacatta_viola'
      : shell.backWallFeature === 'verde_alpi_slab' || shell.leftWallFeature === 'verde_alpi_slab'
        ? 'verde_alpi'
        : undefined;

  const hasStoneWall =
    shell.backWallFeature === 'calacatta_slab' ||
    shell.backWallFeature === 'calacatta_viola_slab' ||
    shell.backWallFeature === 'verde_alpi_slab' ||
    shell.backWallFeature === 'travertine_slab' ||
    shell.leftWallFeature === 'calacatta_slab' ||
    shell.leftWallFeature === 'calacatta_viola_slab' ||
    shell.leftWallFeature === 'verde_alpi_slab' ||
    shell.leftWallFeature === 'travertine_slab';

  const stoneWallTextures =
    !zelligeTex && hasStoneWall
      ? exoticStoneKind
        ? createExoticMarbleTexture(exoticStoneKind, maxAnisotropy, 2, 1.5)
        : createFloorCanvasTexture(
            shell.backWallFeature === 'calacatta_slab' || shell.leftWallFeature === 'calacatta_slab'
              ? 'calacatta_marble'
              : 'travertine_stone',
            shell.accentWallColorHex,
            maxAnisotropy,
            2,
            2,
          )
      : null;

  if (stoneWallTextures) {
    registerTex(stoneWallTextures.map);
    registerTex(stoneWallTextures.bump);
  }

  const accentWallMat = registerMat(
    new THREE.MeshStandardMaterial({
      map: zelligeTex ?? stoneWallTextures?.map ?? null,
      bumpMap: stoneWallTextures?.bump ?? null,
      bumpScale: stoneWallTextures ? 0.003 : 0,
      color: zelligeTex || stoneWallTextures ? 0xffffff : new THREE.Color(shell.accentWallColorHex),
      roughness: zelligeTex ? 0.22 : stoneWallTextures ? 0.22 : 0.68,
      metalness: 0.03,
      wireframe,
    }),
  );

  // True Parisian color-drenched tone-on-tone molding on deep walls, soft warm alabaster on light walls
  const wallColProbe = new THREE.Color(activeWallHex);
  const wallLuma = wallColProbe.r * 0.299 + wallColProbe.g * 0.587 + wallColProbe.b * 0.114;
  const trimCol =
    wallLuma < 0.54
      ? wallColProbe.clone().lerp(new THREE.Color('#FAF6EE'), 0.11)
      : new THREE.Color('#F5F2EB');

  const baseboardMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: trimCol,
      roughness: 0.34,
      metalness: 0.03,
      wireframe,
    }),
  );

  const cabinetPrimaryMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(activeAccentHex),
      roughness: 0.36,
      metalness: 0.04,
      wireframe,
    }),
  );

  const cabinetWoodTex = registerTex(
    createCabinetVeneerTexture(shell.cabinetWoodHex || activeFloorHex, maxAnisotropy),
  );
  const cabinetWoodMat = registerMat(
    new THREE.MeshStandardMaterial({
      map: cabinetWoodTex,
      color: 0xffffff,
      roughness: 0.46,
      metalness: 0.02,
      wireframe,
    }),
  );

  const counterStone = createCountertopStoneTexture(
    shell.countertopHex || '#F3F0EA',
    maxAnisotropy,
    exoticStoneKind,
  );
  registerTex(counterStone.map);
  registerTex(counterStone.bump);

  const countertopMat = registerMat(
    new THREE.MeshStandardMaterial({
      map: counterStone.map,
      bumpMap: counterStone.bump,
      bumpScale: 0.0022,
      color: 0xffffff,
      roughness: 0.2,
      metalness: 0.04,
      wireframe,
    }),
  );

  const hardwareMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(shell.hardwareHex || '#262930'),
      roughness: 0.28,
      metalness: 0.78,
      wireframe,
    }),
  );

  const ledMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#FFF5DF'),
      emissive: new THREE.Color('#FFE0A6'),
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.0,
    }),
  );

  const shellEdgeMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#E3DED6'),
      roughness: 0.85,
      metalness: 0.0,
      wireframe,
    }),
  );

  const mats: ShellMaterialRefs = {
    wallMat,
    accentWallMat,
    floorMat,
    baseboardMat,
    cabinetPrimaryMat,
    cabinetWoodMat,
    countertopMat,
    hardwareMat,
    ledMat,
  };

  const shellGroup = new THREE.Group();
  shellGroup.name = 'ArchitecturalRoomShell';

  // 1. Finished Floor Slab + Architectural Outer Plinth
  const floorBase = new THREE.Mesh(
    registerGeo(new THREE.BoxGeometry(wM + wallT, slabT, dM + wallT)),
    shellEdgeMat,
  );
  floorBase.position.set(-wallT / 2, -slabT / 2, -wallT / 2);
  floorBase.receiveShadow = true;
  shellGroup.add(floorBase);

  const floorTop = new THREE.Mesh(
    registerGeo(new THREE.PlaneGeometry(wM, dM)),
    floorMat,
  );
  floorTop.rotation.x = -Math.PI / 2;
  floorTop.position.set(0, 0.001, 0);
  floorTop.receiveShadow = true;
  shellGroup.add(floorTop);

  // 2. Back & Left Cutaway Architectural Walls
  const backWallMat =
    shell.backWallFeature === 'zellige_tile' ||
    shell.backWallFeature === 'travertine_slab' ||
    shell.backWallFeature === 'calacatta_slab' ||
    shell.backWallFeature === 'calacatta_viola_slab' ||
    shell.backWallFeature === 'verde_alpi_slab'
      ? accentWallMat
      : wallMat;
  const backWall = new THREE.Mesh(
    registerGeo(new THREE.BoxGeometry(wM + wallT, hM, wallT)),
    backWallMat,
  );
  backWall.position.set(-wallT / 2, hM / 2, -halfD - wallT / 2);
  backWall.receiveShadow = true;
  shellGroup.add(backWall);

  const leftWallMat =
    shell.leftWallFeature === 'travertine_slab' ||
    shell.leftWallFeature === 'calacatta_slab' ||
    shell.leftWallFeature === 'calacatta_viola_slab' ||
    shell.leftWallFeature === 'verde_alpi_slab'
      ? accentWallMat
      : wallMat;
  const leftWall = new THREE.Mesh(
    registerGeo(new THREE.BoxGeometry(wallT, hM, dM)),
    leftWallMat,
  );
  leftWall.position.set(-halfW - wallT / 2, hM / 2, 0);
  leftWall.receiveShadow = true;
  shellGroup.add(leftWall);

  // Architectural Stepped Baseboards (Süpürgelik 10 cm + üst pah profili)
  const bbH = 0.095;
  const backBB = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(wM, bbH, 0.018)), baseboardMat);
  backBB.position.set(0, bbH / 2, -halfD + 0.009);
  shellGroup.add(backBB);
  const backBBLip = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(wM, 0.014, 0.024)), baseboardMat);
  backBBLip.position.set(0, bbH + 0.004, -halfD + 0.011);
  shellGroup.add(backBBLip);

  const leftBB = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(0.018, bbH, dM)), baseboardMat);
  leftBB.position.set(-halfW + 0.009, bbH / 2, 0);
  shellGroup.add(leftBB);
  const leftBBLip = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(0.024, 0.014, dM)), baseboardMat);
  leftBBLip.position.set(-halfW + 0.011, bbH + 0.004, 0);
  shellGroup.add(leftBBLip);

  // Architectural Stepped Ceiling Crown Cornice (Kartonpiyer) + Recessed Gypsum LED Cove Soffit
  const crownBack = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(wM, 0.055, 0.042)), baseboardMat);
  crownBack.position.set(0, hM - 0.028, -halfD + 0.021);
  shellGroup.add(crownBack);
  const crownLeft = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(0.042, 0.055, dM)), baseboardMat);
  crownLeft.position.set(-halfW + 0.021, hM - 0.028, 0);
  shellGroup.add(crownLeft);

  if (shell.ceilingCoveLed) {
    // True recessed gypsum cove baffle concealing warm 2700K LED strip + soft grazing wall light wash
    const coveGlowTex = registerTex(createCoveGlowTexture());
    const coveGlowMat = registerMat(
      new THREE.MeshBasicMaterial({
        map: coveGlowTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0.72,
      }),
    );

    const baffleBack = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(wM - 0.06, 0.044, 0.075)), wallMat);
    baffleBack.position.set(0, hM - 0.068, -halfD + 0.065);
    shellGroup.add(baffleBack);
    const coveBack = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(wM - 0.14, 0.016, 0.024)), ledMat);
    coveBack.position.set(0, hM - 0.074, -halfD + 0.024);
    shellGroup.add(coveBack);
    const washBack = new THREE.Mesh(registerGeo(new THREE.PlaneGeometry(wM - 0.12, 0.36)), coveGlowMat);
    washBack.position.set(0, hM - 0.25, -halfD + 0.004);
    shellGroup.add(washBack);

    const baffleLeft = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(0.075, 0.044, dM - 0.06)), wallMat);
    baffleLeft.position.set(-halfW + 0.065, hM - 0.068, 0);
    shellGroup.add(baffleLeft);
    const coveLeft = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(0.024, 0.016, dM - 0.14)), ledMat);
    coveLeft.position.set(-halfW + 0.024, hM - 0.074, 0);
    shellGroup.add(coveLeft);
    const washLeft = new THREE.Mesh(registerGeo(new THREE.PlaneGeometry(dM - 0.12, 0.36)), coveGlowMat);
    washLeft.rotation.y = Math.PI / 2;
    washLeft.position.set(-halfW + 0.004, hM - 0.25, 0);
    shellGroup.add(washLeft);
  }

  // Exposed Mediterranean / Bodrum Villa Solid Oak Timber Ceiling Beams
  if (shell.ceilingBeams) {
    const beamH = 0.145;
    const beamW = 0.125;
    const beamY = hM - beamH / 2 - 0.01;
    // Perimeter wall ledger timber beams along back & left walls
    const backLedger = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(wM - 0.02, beamH, 0.09)),
      cabinetWoodMat,
    );
    backLedger.position.set(0, beamY, -halfD + 0.045);
    backLedger.castShadow = true;
    shellGroup.add(backLedger);

    const leftLedger = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(0.09, beamH, dM - 0.02)),
      cabinetWoodMat,
    );
    leftLedger.position.set(-halfW + 0.045, beamY, 0);
    leftLedger.castShadow = true;
    shellGroup.add(leftLedger);

    // Transverse exposed oak rafters spanning cleanly from back wall toward front cutaway edge
    const beamCount = Math.max(4, Math.min(6, Math.round(wM / 0.92)));
    const rafterSpanZ = dM * 0.62;
    const rafterGeo = registerGeo(new THREE.BoxGeometry(beamW, beamH, rafterSpanZ));
    for (let i = 0; i < beamCount; i++) {
      const bx = -halfW + 0.42 + (i / Math.max(1, beamCount - 1)) * (wM - 0.84);
      const rafter = new THREE.Mesh(rafterGeo, cabinetWoodMat);
      rafter.position.set(bx, beamY, -halfD + rafterSpanZ / 2 + 0.04);
      rafter.castShadow = true;
      rafter.receiveShadow = true;
      shellGroup.add(rafter);
    }
  }

  // 3. Wall Architectural Features (Stepped Double-Profile Haussmann Boiserie, Arched Alcove & Full Fluted Slats)
  const addWainscoting = (wall: 'back' | 'left', spanM: number) => {
    const panels = Math.max(3, Math.round(spanM / 1.12));
    const cellW = (spanM - 0.36) / panels;
    const panelW = cellW - 0.12;
    const upperH = 1.18;
    const upperY = 1.66;
    const lowerH = 0.54;
    const lowerY = 0.48;
    const outerTrimT = 0.030;
    const innerTrimT = 0.014;

    // Stepped architectural chair rail separating upper & lower boiserie tiers
    const chairRailGrp = new THREE.Group();
    const crMain = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(spanM - 0.04, 0.034, 0.024)),
      baseboardMat,
    );
    const crLip = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(spanM - 0.04, 0.014, 0.032)),
      baseboardMat,
    );
    crLip.position.y = 0.016;
    chairRailGrp.add(crMain, crLip);
    if (wall === 'back') {
      chairRailGrp.position.set(0, 0.90, -halfD + 0.012);
    } else {
      chairRailGrp.rotation.y = Math.PI / 2;
      chairRailGrp.position.set(-halfW + 0.012, 0.90, 0);
    }
    shellGroup.add(chairRailGrp);

    for (let i = 0; i < panels; i++) {
      const offset = -spanM / 2 + 0.18 + (i + 0.5) * cellW;
      const makeDoubleBoiserieFrame = (fw: number, fh: number, yCenter: number) => {
        const grp = new THREE.Group();
        const addRectRing = (rw: number, rh: number, tt: number, td: number) => {
          const top = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(rw, tt, td)), baseboardMat);
          top.position.set(0, rh / 2, td / 2);
          const bot = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(rw, tt, td)), baseboardMat);
          bot.position.set(0, -rh / 2, td / 2);
          const lft = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(tt, rh, td)), baseboardMat);
          lft.position.set(-rw / 2, 0, td / 2);
          const rgt = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(tt, rh, td)), baseboardMat);
          rgt.position.set(rw / 2, 0, td / 2);
          for (const m of [top, bot, lft, rgt]) {
            m.castShadow = true;
            m.receiveShadow = true;
            grp.add(m);
          }
        };
        // Outer Haussmann stepped molding + delicate recessed inner bead molding
        addRectRing(fw, fh, outerTrimT, 0.020);
        if (fw > 0.36 && fh > 0.32) {
          addRectRing(fw - 0.10, fh - 0.10, innerTrimT, 0.012);
        }
        if (wall === 'back') {
          grp.position.set(offset, yCenter, -halfD + 0.002);
        } else {
          grp.rotation.y = Math.PI / 2;
          grp.position.set(-halfW + 0.002, yCenter, offset);
        }
        return grp;
      };
      shellGroup.add(makeDoubleBoiserieFrame(panelW, upperH, upperY));
      shellGroup.add(makeDoubleBoiserieFrame(panelW, lowerH, lowerY));
    }
  };

  const addArchedAlcove = (wall: 'back' | 'left', spanM: number) => {
    // Mediterranean / Organic Modern arched niche with warm shadowed recess, floating oak shelves & ceramic decor
    const nicheCount = wall === 'back' && spanM >= 4.6 ? 2 : 1;
    const nicheW = Math.min(1.12, spanM * 0.27);
    const nicheStraightH = 1.62;
    const archR = nicheW / 2;
    const totalH = nicheStraightH + archR;
    const depth = 0.125;

    const innerBackMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(shell.accentWallColorHex).lerp(new THREE.Color('#241A15'), 0.26),
        roughness: 0.9,
        metalness: 0.0,
        wireframe,
      }),
    );
    const ceramicDecorMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: '#EDE5D7',
        roughness: 0.66,
        metalness: 0.02,
        wireframe,
      }),
    );
    const terracottaDecorMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: '#9F6248',
        roughness: 0.76,
        metalness: 0.02,
        wireframe,
      }),
    );

    const frameShape = new THREE.Shape();
    const outerPad = 0.1;
    const ox = archR + outerPad;
    frameShape.moveTo(-ox, 0);
    frameShape.lineTo(ox, 0);
    frameShape.lineTo(ox, totalH + outerPad);
    frameShape.lineTo(-ox, totalH + outerPad);
    frameShape.closePath();

    const holePath = new THREE.Path();
    holePath.moveTo(-archR, 0.08);
    holePath.lineTo(-archR, nicheStraightH);
    holePath.absarc(0, nicheStraightH, archR, Math.PI, 0, true);
    holePath.lineTo(archR, 0.08);
    holePath.closePath();
    frameShape.holes.push(holePath);

    const surroundGeo = registerGeo(
      new THREE.ExtrudeGeometry(frameShape, {
        depth,
        bevelEnabled: true,
        bevelThickness: 0.01,
        bevelSize: 0.008,
        bevelSegments: 2,
        curveSegments: 24,
      }),
    );

    const backShape = new THREE.Shape();
    backShape.moveTo(-archR, 0.08);
    backShape.lineTo(-archR, nicheStraightH);
    backShape.absarc(0, nicheStraightH, archR, Math.PI, 0, true);
    backShape.lineTo(archR, 0.08);
    backShape.closePath();
    const backGeo = registerGeo(new THREE.ShapeGeometry(backShape, 24));

    const offsets =
      nicheCount === 2 ? [-spanM * 0.3, spanM * 0.3] : [0];

    for (const off of offsets) {
      const nGrp = new THREE.Group();
      const surround = new THREE.Mesh(surroundGeo, wallMat);
      surround.castShadow = true;
      surround.receiveShadow = true;
      nGrp.add(surround);

      const innerBack = new THREE.Mesh(backGeo, innerBackMat);
      innerBack.position.z = 0.012;
      innerBack.receiveShadow = true;
      nGrp.add(innerBack);

      // 3 warm timber floating shelves + recessed warm LED under-glow + subtle ceramic styling
      const shelfYs = [0.84, 1.24, 1.62];
      for (let si = 0; si < shelfYs.length; si++) {
        const sy = shelfYs[si];
        const shelf = new THREE.Mesh(
          registerGeo(new THREE.BoxGeometry(nicheW - 0.02, 0.032, depth - 0.015)),
          cabinetWoodMat,
        );
        shelf.position.set(0, sy, depth * 0.52);
        shelf.castShadow = true;
        shelf.receiveShadow = true;
        nGrp.add(shelf);

        // Curated minimal stoneware objects nestled inside the upper shelves
        if (si === 1) {
          const vessel = new THREE.Mesh(
            registerGeo(new THREE.CylinderGeometry(0.036, 0.046, 0.14, 16)),
            ceramicDecorMat,
          );
          vessel.position.set(-nicheW * 0.22, sy + 0.086, depth * 0.52);
          nGrp.add(vessel);
          const bowl = new THREE.Mesh(
            registerGeo(new THREE.SphereGeometry(0.052, 16, 12)),
            terracottaDecorMat,
          );
          bowl.scale.set(1.1, 0.65, 1.1);
          bowl.position.set(nicheW * 0.2, sy + 0.048, depth * 0.54);
          nGrp.add(bowl);
        } else if (si === 2) {
          const urn = new THREE.Mesh(
            registerGeo(new THREE.SphereGeometry(0.056, 16, 12)),
            ceramicDecorMat,
          );
          urn.scale.set(0.95, 1.25, 0.95);
          urn.position.set(0.06, sy + 0.082, depth * 0.52);
          nGrp.add(urn);
        }
      }

      const topLed = new THREE.Mesh(
        registerGeo(new THREE.BoxGeometry(nicheW * 0.58, 0.016, 0.016)),
        ledMat,
      );
      topLed.position.set(0, totalH - 0.075, depth * 0.62);
      nGrp.add(topLed);

      if (wall === 'back') {
        nGrp.position.set(off, 0.09, -halfD + 0.002);
      } else {
        nGrp.rotation.y = Math.PI / 2;
        nGrp.position.set(-halfW + 0.002, 0.09, off);
      }
      shellGroup.add(nGrp);
    }
  };

  const addFullFlutedWall = (wall: 'back' | 'left', spanM: number) => {
    const slatCount = Math.min(44, Math.max(20, Math.floor((spanM - 0.2) / 0.09)));
    const slatH = hM - 0.14;
    const slatGeo = registerGeo(new THREE.BoxGeometry(0.034, slatH, 0.024));
    const feltGeo = registerGeo(new THREE.BoxGeometry(spanM - 0.08, slatH, 0.01));
    const grp = new THREE.Group();
    const felt = new THREE.Mesh(feltGeo, hardwareMat);
    felt.position.set(0, 0.09 + slatH / 2, 0.006);
    grp.add(felt);

    for (let i = 0; i < slatCount; i++) {
      const sx = -(spanM - 0.18) / 2 + (i / Math.max(1, slatCount - 1)) * (spanM - 0.18);
      const slat = new THREE.Mesh(slatGeo, cabinetWoodMat);
      slat.position.set(sx, 0.09 + slatH / 2, 0.022);
      grp.add(slat);
    }
    if (wall === 'back') {
      grp.position.set(0, 0, -halfD + 0.004);
    } else {
      grp.rotation.y = Math.PI / 2;
      grp.position.set(-halfW + 0.004, 0, 0);
    }
    shellGroup.add(grp);
  };

  if (shell.backWallFeature === 'wainscoting_frames') addWainscoting('back', wM);
  if (shell.leftWallFeature === 'wainscoting_frames') addWainscoting('left', dM);
  if (shell.backWallFeature === 'arched_alcove') addArchedAlcove('back', wM);
  if (shell.leftWallFeature === 'arched_alcove') addArchedAlcove('left', dM);
  if (shell.backWallFeature === 'fluted_wood_slats') addFullFlutedWall('back', wM);
  if (shell.leftWallFeature === 'fluted_wood_slats') addFullFlutedWall('left', dM);

  // 4. Built-In Feature Backdrops (Fluted Wood Slats / Travertine TV Wall / Upholstered Hotel Headboard)
  if (shell.builtInBackdrop) {
    const bd = shell.builtInBackdrop;
    const bw = bd.widthCm / 100;
    const bh = bd.heightCm / 100;
    const bdGroup = new THREE.Group();
    bdGroup.name = `BuiltInBackdrop_${bd.style}`;

    if (bd.style === 'fluted_slat_wall') {
      const felt = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(bw, bh, 0.016)), hardwareMat);
      felt.position.set(0, bh / 2, 0.008);
      bdGroup.add(felt);

      const slatCount = Math.min(36, Math.max(14, Math.floor(bw / 0.075)));
      const slatGeo = registerGeo(new THREE.BoxGeometry(0.032, bh - 0.04, 0.026));
      for (let i = 0; i < slatCount; i++) {
        const sx = -bw / 2 + 0.04 + (i / Math.max(1, slatCount - 1)) * (bw - 0.08);
        const slat = new THREE.Mesh(slatGeo, cabinetWoodMat);
        slat.position.set(sx, bh / 2, 0.026);
        bdGroup.add(slat);
      }
      // Subtle vertical warm LED edge wash
      const ledL = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(0.014, bh - 0.12, 0.014)), ledMat);
      ledL.position.set(-bw / 2 - 0.01, bh / 2, 0.015);
      const ledR = ledL.clone();
      ledR.position.x = bw / 2 + 0.01;
      bdGroup.add(ledL, ledR);
    } else if (bd.style === 'travertine_tv_wall') {
      const slab = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(bw * 0.72, bh, 0.05)), accentWallMat);
      slab.position.set(0, bh / 2, 0.025);
      slab.receiveShadow = true;
      bdGroup.add(slab);

      // Flanking vertical fluted wood strips
      const flankW = bw * 0.13;
      const slatGeo = registerGeo(new THREE.BoxGeometry(0.026, bh - 0.04, 0.032));
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const sx = side * (bw * 0.36 + 0.04 + i * (flankW / 4));
          const slat = new THREE.Mesh(slatGeo, cabinetWoodMat);
          slat.position.set(sx, bh / 2, 0.024);
          bdGroup.add(slat);
        }
      }

      // Ultra-slim 65" OLED architectural TV mounted cleanly on the travertine slab
      const tvMat = registerMat(
        new THREE.MeshStandardMaterial({ color: '#14171D', roughness: 0.16, metalness: 0.45 }),
      );
      const tv = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(1.48, 0.84, 0.032)), tvMat);
      tv.position.set(0, 1.56, 0.068);
      bdGroup.add(tv);

      // Warm backlit halo strips behind slab
      const halo = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(bw * 0.74, 0.02, 0.014)), ledMat);
      halo.position.set(0, bh - 0.04, 0.012);
      bdGroup.add(halo);
    } else if (bd.style === 'upholstered_headboard') {
      const panelCount = 6;
      const pw = bw / panelCount;
      const panelMat = registerMat(
        new THREE.MeshStandardMaterial({ color: new THREE.Color(activeAccentHex), roughness: 0.88, metalness: 0.0 }),
      );
      const panelGeo = registerGeo(new THREE.BoxGeometry(pw - 0.012, bh, 0.065));
      for (let i = 0; i < panelCount; i++) {
        const px = -bw / 2 + (i + 0.5) * pw;
        const p = new THREE.Mesh(panelGeo, panelMat);
        p.position.set(px, bh / 2 + 0.08, 0.035);
        bdGroup.add(p);
      }
      const topLed = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(bw - 0.06, 0.018, 0.016)), ledMat);
      topLed.position.set(0, bh + 0.095, 0.02);
      bdGroup.add(topLed);
    } else if (bd.style === 'wood_arch_headboard') {
      // Sculpted Pinterest architectural arch headboard with warm backlit halo & fluted flanking trim
      const archW = Math.min(bw * 0.78, 2.3);
      const archR = archW / 2;
      const straightH = Math.max(0.75, bh - archR);

      const archShape = new THREE.Shape();
      archShape.moveTo(-archR, 0.09);
      archShape.lineTo(-archR, straightH);
      archShape.absarc(0, straightH, archR, Math.PI, 0, true);
      archShape.lineTo(archR, 0.09);
      archShape.closePath();

      const archGeo = registerGeo(
        new THREE.ExtrudeGeometry(archShape, {
          depth: 0.048,
          bevelEnabled: true,
          bevelThickness: 0.008,
          bevelSize: 0.008,
          bevelSegments: 2,
          curveSegments: 28,
        }),
      );
      const archMesh = new THREE.Mesh(archGeo, cabinetWoodMat);
      archMesh.position.z = 0.012;
      archMesh.castShadow = true;
      archMesh.receiveShadow = true;
      bdGroup.add(archMesh);

      // Subtle inner recessed upholstered/plaster arch inset for depth
      const innerR = archR - 0.11;
      const innerShape = new THREE.Shape();
      innerShape.moveTo(-innerR, 0.18);
      innerShape.lineTo(-innerR, straightH);
      innerShape.absarc(0, straightH, innerR, Math.PI, 0, true);
      innerShape.lineTo(innerR, 0.18);
      innerShape.closePath();
      const innerMat = registerMat(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(activeAccentHex),
          roughness: 0.85,
          metalness: 0.0,
        }),
      );
      const innerArch = new THREE.Mesh(
        registerGeo(new THREE.ExtrudeGeometry(innerShape, { depth: 0.02, bevelEnabled: false, curveSegments: 24 })),
        innerMat,
      );
      innerArch.position.z = 0.056;
      bdGroup.add(innerArch);

      // Warm LED arch crown halo behind headboard
      const haloRing = new THREE.Mesh(
        registerGeo(new THREE.TorusGeometry(archR + 0.02, 0.012, 8, 28, Math.PI)),
        ledMat,
      );
      haloRing.position.set(0, straightH, 0.01);
      bdGroup.add(haloRing);

      // Flanking vertical fluted accent pilasters
      const flankOffset = archR + 0.12;
      const slatGeo = registerGeo(new THREE.BoxGeometry(0.028, Math.min(bh * 0.82, 1.95), 0.026));
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const sx = side * (flankOffset + i * 0.068);
          if (Math.abs(sx) <= bw / 2) {
            const slat = new THREE.Mesh(slatGeo, cabinetWoodMat);
            slat.position.set(sx, 0.09 + Math.min(bh * 0.82, 1.95) / 2, 0.022);
            bdGroup.add(slat);
          }
        }
      }
    } else if (bd.style === 'marble_monolith_fireplace') {
      // Sculptural Architectural Digest Monumental Marble Monolith Fireplace
      const fpStone = createExoticMarbleTexture('calacatta_viola', maxAnisotropy, 1.4, 1.8);
      registerTex(fpStone.map);
      registerTex(fpStone.bump);
      const monolithMat = stoneWallTextures
        ? accentWallMat
        : registerMat(
            new THREE.MeshStandardMaterial({
              map: fpStone.map,
              bumpMap: fpStone.bump,
              bumpScale: 0.0028,
              color: 0xffffff,
              roughness: 0.22,
              metalness: 0.04,
              wireframe,
            }),
          );

      const breastW = Math.min(bw * 0.68, 1.72);
      const breastD = 0.28;
      const hearthW = Math.min(bw, 2.28);
      const hearthH = 0.21;
      const hearthD = 0.42;

      // 1. Wide architectural marble hearth plinth + recessed floor-grazing warm LED
      const hearth = new THREE.Mesh(
        registerGeo(new THREE.BoxGeometry(hearthW, hearthH, hearthD)),
        monolithMat,
      );
      hearth.position.set(0, hearthH / 2, hearthD / 2);
      hearth.castShadow = true;
      hearth.receiveShadow = true;
      bdGroup.add(hearth);

      const hearthLed = new THREE.Mesh(
        registerGeo(new THREE.BoxGeometry(hearthW - 0.14, 0.014, 0.018)),
        ledMat,
      );
      hearthLed.position.set(0, 0.015, hearthD + 0.006);
      bdGroup.add(hearthLed);

      // 2. Chimney surround legs + upper monolith chimney breast framing recessed firebox
      const fireboxW = Math.min(breastW * 0.62, 0.98);
      const fireboxH = 0.46;
      const fireboxBottomY = hearthH + 0.08;
      const fireboxTopY = fireboxBottomY + fireboxH;
      const pierW = (breastW - fireboxW) / 2;

      // Lower sill apron between hearth and firebox
      const sillApron = new THREE.Mesh(
        registerGeo(new THREE.BoxGeometry(breastW, 0.08, breastD)),
        monolithMat,
      );
      sillApron.position.set(0, hearthH + 0.04, breastD / 2);
      sillApron.castShadow = true;
      bdGroup.add(sillApron);

      // Left & right marble jamb piers
      for (const side of [-1, 1]) {
        const pier = new THREE.Mesh(
          registerGeo(new THREE.BoxGeometry(pierW, fireboxH, breastD)),
          monolithMat,
        );
        pier.position.set(side * (fireboxW / 2 + pierW / 2), fireboxBottomY + fireboxH / 2, breastD / 2);
        pier.castShadow = true;
        pier.receiveShadow = true;
        bdGroup.add(pier);
      }

      // Stepped architectural mantel cornice ledge
      const mantelH = 0.075;
      const mantel = new THREE.Mesh(
        registerGeo(new THREE.BoxGeometry(breastW + 0.14, mantelH, breastD + 0.09)),
        monolithMat,
      );
      mantel.position.set(0, fireboxTopY + mantelH / 2, (breastD + 0.09) / 2);
      mantel.castShadow = true;
      mantel.receiveShadow = true;
      bdGroup.add(mantel);

      // Upper monumental marble chimney breast rising to ceiling
      const upperStartY = fireboxTopY + mantelH;
      const upperH = Math.max(0.4, bh - upperStartY);
      const upperBreast = new THREE.Mesh(
        registerGeo(new THREE.BoxGeometry(breastW, upperH, breastD)),
        monolithMat,
      );
      upperBreast.position.set(0, upperStartY + upperH / 2, breastD / 2);
      upperBreast.castShadow = true;
      upperBreast.receiveShadow = true;
      bdGroup.add(upperBreast);

      // 3. Recessed matte obsidian firebox chamber + brushed brass bezel + glowing amber flames
      const fireboxMat = registerMat(
        new THREE.MeshStandardMaterial({ color: '#151416', roughness: 0.78, metalness: 0.18 }),
      );
      const chamberBack = new THREE.Mesh(
        registerGeo(new THREE.BoxGeometry(fireboxW + 0.02, fireboxH + 0.02, 0.04)),
        fireboxMat,
      );
      chamberBack.position.set(0, fireboxBottomY + fireboxH / 2, 0.03);
      bdGroup.add(chamberBack);

      const brassBezelMat = registerMat(
        new THREE.MeshStandardMaterial({
          color: shell.hardwareHex || '#C9A25B',
          roughness: 0.24,
          metalness: 0.88,
        }),
      );
      const bezelTop = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(fireboxW + 0.03, 0.02, 0.025)), brassBezelMat);
      bezelTop.position.set(0, fireboxTopY - 0.008, breastD - 0.01);
      const bezelBot = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(fireboxW + 0.03, 0.02, 0.025)), brassBezelMat);
      bezelBot.position.set(0, fireboxBottomY + 0.008, breastD - 0.01);
      const bezelL = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(0.02, fireboxH, 0.025)), brassBezelMat);
      bezelL.position.set(-fireboxW / 2 + 0.008, fireboxBottomY + fireboxH / 2, breastD - 0.01);
      const bezelR = bezelL.clone();
      bezelR.position.x = fireboxW / 2 - 0.008;
      bdGroup.add(bezelTop, bezelBot, bezelL, bezelR);

      // Sculptural charred oak logs & glowing ember bar inside firebox
      const emberMat = registerMat(
        new THREE.MeshStandardMaterial({
          color: '#FF9A3C',
          emissive: '#FF6A14',
          emissiveIntensity: 2.2,
          roughness: 0.4,
        }),
      );
      const emberBed = new THREE.Mesh(
        registerGeo(new THREE.BoxGeometry(fireboxW * 0.78, 0.028, 0.12)),
        emberMat,
      );
      emberBed.position.set(0, fireboxBottomY + 0.035, 0.14);
      bdGroup.add(emberBed);

      const logMat = registerMat(
        new THREE.MeshStandardMaterial({ color: '#29211D', roughness: 0.92, metalness: 0.0 }),
      );
      for (let li = 0; li < 3; li++) {
        const log = new THREE.Mesh(
          registerGeo(new THREE.CylinderGeometry(0.024, 0.028, 0.26, 10)),
          logMat,
        );
        log.rotation.z = Math.PI / 2 + (li - 1) * 0.18;
        log.rotation.y = (li - 1) * 0.28;
        log.position.set((li - 1) * 0.22, fireboxBottomY + 0.068, 0.15);
        bdGroup.add(log);
      }

      // Luminous flame ribbon plane
      const flameTex = registerTex(createFireplaceFlameTexture());
      const flameMat = registerMat(
        new THREE.MeshBasicMaterial({
          map: flameTex,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        }),
      );
      const flamePlane = new THREE.Mesh(
        registerGeo(new THREE.PlaneGeometry(fireboxW * 0.78, fireboxH * 0.74)),
        flameMat,
      );
      flamePlane.position.set(0, fireboxBottomY + fireboxH * 0.42, 0.17);
      bdGroup.add(flamePlane);

      // 4. Sculptural brass-framed architectural mirror & stoneware vessels resting cleanly on mantel
      const mantelTopY = fireboxTopY + mantelH;
      const mirrorW = Math.min(breastW * 0.56, 0.94);
      const mirrorH = 1.06;
      const mirrorFrame = new THREE.Mesh(
        registerGeo(new THREE.BoxGeometry(mirrorW, mirrorH, 0.028)),
        brassBezelMat,
      );
      mirrorFrame.position.set(0, mantelTopY + mirrorH / 2 + 0.06, breastD + 0.016);
      bdGroup.add(mirrorFrame);

      const mirrorGlassMat = registerMat(
        new THREE.MeshStandardMaterial({
          color: '#DCD8D2',
          roughness: 0.08,
          metalness: 0.86,
        }),
      );
      const mirrorGlass = new THREE.Mesh(
        registerGeo(new THREE.BoxGeometry(mirrorW - 0.044, mirrorH - 0.044, 0.014)),
        mirrorGlassMat,
      );
      mirrorGlass.position.set(0, mantelTopY + mirrorH / 2 + 0.06, breastD + 0.026);
      bdGroup.add(mirrorGlass);

      // Curated stoneware vases flanking mirror on mantel ledge
      const vesselMat = registerMat(
        new THREE.MeshStandardMaterial({ color: '#EAE2D6', roughness: 0.65, metalness: 0.02 }),
      );
      const vLeft = new THREE.Mesh(
        registerGeo(new THREE.CylinderGeometry(0.036, 0.052, 0.22, 16)),
        vesselMat,
      );
      vLeft.position.set(-breastW * 0.36, mantelTopY + 0.11, breastD * 0.88);
      const vRight = new THREE.Mesh(
        registerGeo(new THREE.SphereGeometry(0.068, 16, 12)),
        brassBezelMat,
      );
      vRight.scale.set(0.95, 1.25, 0.95);
      vRight.position.set(breastW * 0.36, mantelTopY + 0.085, breastD * 0.88);
      bdGroup.add(vLeft, vRight);

      // 5. Concealed vertical 2700K architectural LED wall-wash strips behind chimney edges
      const sideLedGeo = registerGeo(new THREE.BoxGeometry(0.016, bh - 0.14, 0.016));
      const sideLedL = new THREE.Mesh(sideLedGeo, ledMat);
      sideLedL.position.set(-breastW / 2 - 0.012, bh / 2, 0.018);
      const sideLedR = sideLedL.clone();
      sideLedR.position.x = breastW / 2 + 0.012;
      bdGroup.add(sideLedL, sideLedR);
    }

    if (bd.wall === 'back') {
      bdGroup.position.set(bd.centerCm / 100, 0, -halfD + 0.005);
    } else {
      bdGroup.rotation.y = Math.PI / 2;
      bdGroup.position.set(-halfW + 0.005, 0, bd.centerCm / 100);
    }
    shellGroup.add(bdGroup);
  }

  // 5. Daylight Architectural Window + Sculpted Pleated Belgian Linen Drapes
  if (shell.windowOnWall && shell.windowOnWall !== 'none') {
    const winW = (shell.windowWidthCm ?? 150) / 100;
    const winH = Math.min(2.12, hM - 0.52);
    const winCenterY = 0.40 + winH / 2;
    const winGrp = new THREE.Group();
    winGrp.name = 'DaylightWindow';

    const skyTex = registerTex(createWindowSkyTexture());
    const skyMat = registerMat(
      new THREE.MeshStandardMaterial({
        map: skyTex,
        color: '#FFFFFF',
        emissiveMap: skyTex,
        emissive: '#FFFDF8',
        emissiveIntensity: 0.92,
        roughness: 0.14,
        metalness: 0.04,
      }),
    );
    const glass = new THREE.Mesh(registerGeo(new THREE.PlaneGeometry(winW - 0.06, winH - 0.06)), skyMat);
    glass.position.z = 0.018;
    winGrp.add(glass);

    // Slim architectural black/bronze steel-look window frame + mullions + sill ledge
    const frameBars: Array<[number, number, number, number, number]> = [
      [winW, 0.048, 0.045, 0, winH / 2],
      [winW + 0.08, 0.036, 0.10, 0, -winH / 2],
      [0.048, winH, 0.045, -winW / 2, 0],
      [0.048, winH, 0.045, winW / 2, 0],
      [0.028, winH - 0.06, 0.036, 0, 0],
      [winW - 0.06, 0.024, 0.032, 0, winH * 0.22],
    ];
    for (const [fw, fh, fd, fx, fy] of frameBars) {
      const bar = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(fw, fh, fd)), hardwareMat);
      bar.position.set(fx, fy, 0.026);
      bar.castShadow = true;
      winGrp.add(bar);
    }

    // Recessed ceiling curtain track pelmet (gizli perde kornişi)
    const pelmetW = winW + 0.68;
    const pelmet = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(pelmetW, 0.065, 0.12)),
      baseboardMat,
    );
    pelmet.position.set(0, hM - 0.045 - winCenterY, 0.062);
    winGrp.add(pelmet);

    // Translucent soft-pleated sheer voile + heavy Belgian linen blackout side panels
    const sheerMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: '#FAF7F0',
        roughness: 0.94,
        metalness: 0.0,
        transparent: true,
        opacity: 0.44,
        side: THREE.DoubleSide,
      }),
    );
    const linenDrapeMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: '#EDE7DC',
        roughness: 0.90,
        metalness: 0.0,
        side: THREE.DoubleSide,
      }),
    );
    const drapeH = hM - 0.09;
    const drapeY = drapeH / 2 - winCenterY + 0.015;

    // Sheer pleated curtain softly filtering across the window
    const sheerGeo = registerGeo(createPleatedCurtainGeometry(winW + 0.12, drapeH, 10, 0.018));
    const sheerMesh = new THREE.Mesh(sheerGeo, sheerMat);
    sheerMesh.position.set(0, drapeY, 0.064);
    winGrp.add(sheerMesh);

    // Heavy tailored linen side panels flanking left & right
    const panelW = 0.34;
    const sideDrapeGeo = registerGeo(createPleatedCurtainGeometry(panelW, drapeH, 4, 0.032));
    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(sideDrapeGeo, linenDrapeMat);
      panel.position.set(side * (winW / 2 + panelW * 0.36), drapeY, 0.095);
      panel.castShadow = true;
      panel.receiveShadow = true;
      winGrp.add(panel);
    }

    const offsetM = (shell.windowCenterCm ?? 0) / 100;
    if (shell.windowOnWall === 'left') {
      winGrp.rotation.y = Math.PI / 2;
      winGrp.position.set(-halfW + 0.008, winCenterY, offsetM);
    } else {
      winGrp.position.set(offsetM, winCenterY, -halfD + 0.008);
    }
    shellGroup.add(winGrp);
  }

  // 6. Kitchen Cabinetry Runs & Waterfall Island
  if (shell.kitchenRuns) {
    for (const run of shell.kitchenRuns) {
      shellGroup.add(buildKitchenRunGroup(run, shell, mats, registerGeo, registerMat));
    }
  }
  if (shell.kitchenIsland) {
    shellGroup.add(buildKitchenIslandGroup(shell.kitchenIsland, mats, registerGeo));
  }

  // 7. Gallery Wall Art Frames (distinct curated composition per frame)
  if (shell.artFrames) {
    shell.artFrames.forEach((frame, idx) => {
      shellGroup.add(
        buildWallArtFrame(
          frame,
          shell,
          cabinetWoodMat,
          registerGeo,
          registerMat,
          registerTex,
          idx + Math.round(frame.offsetCm / 37),
        ),
      );
    });
  }

  const disposeShell = () => {
    for (const g of geos) g.dispose();
    for (const m of matList) m.dispose();
    for (const t of texList) t.dispose();
  };

  return { shellGroup, mats, disposeShell };
}

/**
 * Builds a complete live 3D Composed Room Scene:
 * - Constructs the architectural cutaway room shell synchronously so the viewport displays immediately.
 * - Populates every placed real catalog sub-asset (both procedural Turkish CAD models and real PBR .GLB models)
 *   at exact architectural coordinates, grounded cleanly on the floor or counter.
 */
export async function buildComposedRoomScene(
  roomAsset: ArchitecturalAsset,
  catalogById: ReadonlyMap<string, ArchitecturalAsset>,
  finish: MaterialFinish,
  options: ComposedRoomBuildOptions,
  signal?: AbortSignal,
): Promise<BuiltComposedRoom> {
  const spec = roomAsset.composedRoom;
  if (!spec) {
    throw new Error(`Asset '${roomAsset.id}' has no composedRoom specification.`);
  }

  const root = new THREE.Group();
  root.name = `ComposedRoom_${roomAsset.slug}`;

  const { shellGroup, mats, disposeShell } = buildArchitecturalRoomShell(
    spec,
    finish,
    options.maxAnisotropy,
    options.wireframe,
  );
  root.add(shellGroup);

  const subDisposers: Array<() => void> = [];
  const total = spec.placements.length;
  let completed = 0;

  const furnitureGroup = new THREE.Group();
  furnitureGroup.name = 'PlacedCatalogModels';
  root.add(furnitureGroup);

  // Automatic Architectural Grounding (Contact Shadows) & Context-Aware Pinterest Styling Layer
  const stylingGroup = new THREE.Group();
  stylingGroup.name = 'CuratedDesignerStyling';
  root.add(stylingGroup);

  const styleGeos: THREE.BufferGeometry[] = [];
  const styleMats: THREE.Material[] = [];
  const styleTexs: THREE.Texture[] = [];
  const regStyleGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    styleGeos.push(g);
    return g;
  };
  const regStyleMat = <T extends THREE.Material>(m: T): T => {
    styleMats.push(m);
    return m;
  };

  const contactTex = createContactShadowTexture();
  styleTexs.push(contactTex);
  const contactShadowMat = regStyleMat(
    new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.34,
    }),
  );
  const contactPlaneGeo = regStyleGeo(new THREE.PlaneGeometry(1, 1));

  // Shared luxury styling PBR materials harmonized with the room's palette
  const ceramicCreamMat = regStyleMat(
    new THREE.MeshStandardMaterial({ color: '#EAE3D6', roughness: 0.62, metalness: 0.02 }),
  );
  const ceramicClayMat = regStyleMat(
    new THREE.MeshStandardMaterial({ color: '#A56A50', roughness: 0.72, metalness: 0.02 }),
  );
  const linenShadeMat = regStyleMat(
    new THREE.MeshStandardMaterial({
      color: '#FAF3E6',
      emissive: '#FFDCA6',
      emissiveIntensity: 0.58,
      roughness: 0.88,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );
  const warmBulbMat = regStyleMat(
    new THREE.MeshStandardMaterial({
      color: '#FFF6E3',
      emissive: '#FFE0A3',
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
  );
  const bookCoverLightMat = regStyleMat(
    new THREE.MeshStandardMaterial({ color: '#EFE9DD', roughness: 0.78, metalness: 0.02 }),
  );
  const bookCoverDarkMat = regStyleMat(
    new THREE.MeshStandardMaterial({ color: '#2F2C29', roughness: 0.68, metalness: 0.04 }),
  );
  const bookPagesMat = regStyleMat(
    new THREE.MeshStandardMaterial({ color: '#F8F5EE', roughness: 0.9, metalness: 0.0 }),
  );
  const towelMat = regStyleMat(
    new THREE.MeshStandardMaterial({ color: '#F6F3EC', roughness: 0.94, metalness: 0.0 }),
  );
  const amberGlassMat = regStyleMat(
    new THREE.MeshStandardMaterial({
      color: '#8E5A2B',
      roughness: 0.16,
      metalness: 0.08,
      transparent: true,
      opacity: 0.84,
    }),
  );
  const frostedSconceMat = regStyleMat(
    new THREE.MeshStandardMaterial({
      color: '#FFF8EB',
      emissive: '#FFE0A8',
      emissiveIntensity: 1.18,
      roughness: 0.34,
      metalness: 0.02,
    }),
  );
  // Palette-harmonized boutique textile material for bed runners & decorative throw pillows
  const bedThrowColor = new THREE.Color(spec.shell.accentWallColorHex || spec.shell.wallColorHex);
  const throwLuma =
    0.2126 * bedThrowColor.r + 0.7152 * bedThrowColor.g + 0.0722 * bedThrowColor.b;
  if (throwLuma > 0.74) {
    bedThrowColor.lerp(new THREE.Color('#9F8A75'), 0.62);
  } else {
    bedThrowColor.lerp(new THREE.Color('#EDE5D8'), 0.14);
  }
  const bedThrowMat = regStyleMat(
    new THREE.MeshStandardMaterial({
      color: bedThrowColor,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  const bedAccentPillowMat = regStyleMat(
    new THREE.MeshStandardMaterial({
      color: bedThrowColor.clone().lerp(new THREE.Color('#EFE7DA'), 0.34),
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  const oliveStemMat = regStyleMat(
    new THREE.MeshStandardMaterial({ color: '#5A4738', roughness: 0.85, metalness: 0.0 }),
  );
  const oliveLeafMat = regStyleMat(
    new THREE.MeshStandardMaterial({ color: '#5B6E4E', roughness: 0.78, metalness: 0.0 }),
  );
  const oliveLeafLightMat = regStyleMat(
    new THREE.MeshStandardMaterial({ color: '#738764', roughness: 0.78, metalness: 0.0 }),
  );

  const buildOliveBranches = (scale = 1) => {
    const grp = new THREE.Group();
    const stemSpecs = [
      { rx: 0.24, rz: 0.22, h: 0.34, x: -0.01, z: 0.01 },
      { rx: -0.18, rz: -0.26, h: 0.39, x: 0.012, z: -0.008 },
      { rx: 0.12, rz: -0.14, h: 0.29, x: 0.002, z: 0.014 },
    ];
    const leafGeo = regStyleGeo(new THREE.SphereGeometry(0.022 * scale, 8, 6));
    for (let si = 0; si < stemSpecs.length; si++) {
      const st = stemSpecs[si];
      const pivot = new THREE.Group();
      pivot.position.set(st.x * scale, 0, st.z * scale);
      pivot.rotation.set(st.rx, si * 1.15, st.rz);
      const stem = new THREE.Mesh(
        regStyleGeo(new THREE.CylinderGeometry(0.003 * scale, 0.005 * scale, st.h * scale, 6)),
        oliveStemMat,
      );
      stem.position.y = (st.h * scale) / 2;
      pivot.add(stem);
      for (let li = 0; li < 6; li++) {
        const t = 0.42 + (li / 5) * 0.56;
        const side = li % 2 === 0 ? 1 : -1;
        const leaf = new THREE.Mesh(leafGeo, li % 3 === 0 ? oliveLeafLightMat : oliveLeafMat);
        leaf.scale.set(1.6, 0.35, 0.78);
        leaf.position.set(side * 0.024 * scale, st.h * t * scale, (li % 3 - 1) * 0.012 * scale);
        leaf.rotation.set(0.3 * side, side * 0.5, side * 0.45);
        pivot.add(leaf);
      }
      grp.add(pivot);
    }
    return grp;
  };

  // Subtle warm 2700K interior architectural fill light (non-shadow-casting for high FPS)
  const roomWarmLight = new THREE.PointLight(0xffe4bc, 0.72, 10, 1.45);
  roomWarmLight.position.set(0.15, Math.min(2.35, spec.shell.heightCm / 100 - 0.55), 0.25);
  stylingGroup.add(roomWarmLight);

  const styledKeys = new Set<string>();
  const addFurnitureGroundingAndStyling = (
    holder: THREE.Group,
    placement: (typeof spec.placements)[number],
    subAsset: ArchitecturalAsset,
  ) => {
    holder.updateMatrixWorld(true);
    const wBox = new THREE.Box3().setFromObject(holder);
    if (!Number.isFinite(wBox.min.x) || !Number.isFinite(wBox.max.y)) return;

    const wSize = new THREE.Vector3();
    const wCenter = new THREE.Vector3();
    wBox.getSize(wSize);
    wBox.getCenter(wCenter);

    const roleLc = placement.roleLabel.toLocaleLowerCase('tr-TR');
    const isRug =
      roleLc.includes('halı') ||
      roleLc.includes('hali') ||
      roleLc.includes('paspas') ||
      roleLc.includes('kilim') ||
      wSize.y < 0.07;
    const isDoor = roleLc.includes('kapı') || roleLc.includes('kapi');

    // 1. Soft floor-contact Ambient Occlusion shadow under every floor-standing piece
    if (placement.yCm <= 2 && !isRug && !isDoor && wSize.x > 0.2 && wSize.z > 0.2) {
      const sh = new THREE.Mesh(contactPlaneGeo, contactShadowMat);
      sh.rotation.x = -Math.PI / 2;
      sh.scale.set(wSize.x * 1.18, wSize.z * 1.18, 1);
      sh.position.set(wCenter.x, 0.0022, wCenter.z);
      stylingGroup.add(sh);
    }

    const styleKey = `${placement.assetId}_${Math.round(placement.xCm)}_${Math.round(placement.zCm)}`;
    if (styledKeys.has(styleKey)) return;

    // 2. Sculpted ceramic & linen designer bedside lamp on nightstands (komodin)
    if (
      (roleLc.includes('komodin') || roleLc.includes('nightstand')) &&
      wBox.max.y >= 0.34 &&
      wBox.max.y <= 0.74
    ) {
      styledKeys.add(styleKey);
      const lamp = new THREE.Group();
      const baseFoot = new THREE.Mesh(
        regStyleGeo(new THREE.CylinderGeometry(0.068, 0.074, 0.016, 20)),
        mats.hardwareMat,
      );
      baseFoot.position.y = 0.008;
      const urn = new THREE.Mesh(
        regStyleGeo(new THREE.SphereGeometry(0.082, 20, 14)),
        ceramicCreamMat,
      );
      urn.scale.set(1, 1.28, 1);
      urn.position.y = 0.115;
      const neck = new THREE.Mesh(
        regStyleGeo(new THREE.CylinderGeometry(0.014, 0.018, 0.055, 14)),
        mats.hardwareMat,
      );
      neck.position.y = 0.235;
      const shade = new THREE.Mesh(
        regStyleGeo(new THREE.CylinderGeometry(0.095, 0.135, 0.175, 24, 1, true)),
        linenShadeMat,
      );
      shade.position.y = 0.32;
      const bulb = new THREE.Mesh(
        regStyleGeo(new THREE.SphereGeometry(0.032, 12, 10)),
        warmBulbMat,
      );
      bulb.position.y = 0.30;
      lamp.add(baseFoot, urn, neck, shade, bulb);
      lamp.position.set(wCenter.x, wBox.max.y, wCenter.z - 0.02);
      stylingGroup.add(lamp);
      return;
    }

    // 3. Curated Pinterest Coffee Table Vignette (stacked architectural books + sculptural ceramic bowl)
    if (
      (roleLc.includes('orta sehpa') || roleLc.includes('coffee')) &&
      wBox.max.y >= 0.25 &&
      wBox.max.y <= 0.56 &&
      Math.max(wSize.x, wSize.z) >= 0.64
    ) {
      styledKeys.add(styleKey);
      const vig = new THREE.Group();
      const book1 = new THREE.Mesh(
        regStyleGeo(new THREE.BoxGeometry(0.28, 0.024, 0.21)),
        bookCoverDarkMat,
      );
      book1.position.set(-0.11, 0.012, 0.03);
      book1.rotation.y = 0.12;
      const book2 = new THREE.Mesh(
        regStyleGeo(new THREE.BoxGeometry(0.24, 0.022, 0.18)),
        bookCoverLightMat,
      );
      book2.position.set(-0.10, 0.035, 0.025);
      book2.rotation.y = -0.08;
      // Sculptural matte ceramic bowl sitting atop books
      const bowl = new THREE.Mesh(
        regStyleGeo(new THREE.CylinderGeometry(0.075, 0.048, 0.046, 20)),
        ceramicClayMat,
      );
      bowl.position.set(-0.10, 0.068, 0.025);
      // Organic travertine bud vase beside the books
      const budVase = new THREE.Mesh(
        regStyleGeo(new THREE.SphereGeometry(0.056, 18, 14)),
        ceramicCreamMat,
      );
      budVase.scale.set(1, 1.38, 1);
      budVase.position.set(0.16, 0.072, -0.05);
      const vaseNeck = new THREE.Mesh(
        regStyleGeo(new THREE.CylinderGeometry(0.022, 0.030, 0.042, 16)),
        ceramicCreamMat,
      );
      vaseNeck.position.set(0.16, 0.155, -0.05);
      vig.add(book1, book2, bowl, budVase, vaseNeck);
      vig.position.set(wCenter.x, wBox.max.y, wCenter.z);
      stylingGroup.add(vig);
      return;
    }

    // 4. Dresser / Console Brass Tray + Amber Perfume Flacons & Art Book
    if (
      (roleLc.includes('şifonyer') || roleLc.includes('sifonyer') || roleLc.includes('konsol') || roleLc.includes('dresser')) &&
      !roleLc.includes('dresuar') &&
      wBox.max.y >= 0.65 &&
      wBox.max.y <= 1.04
    ) {
      styledKeys.add(styleKey);
      const trayGrp = new THREE.Group();
      const tray = new THREE.Mesh(
        regStyleGeo(new THREE.CylinderGeometry(0.115, 0.11, 0.012, 24)),
        mats.hardwareMat,
      );
      tray.position.y = 0.006;
      const flacon1 = new THREE.Mesh(
        regStyleGeo(new THREE.CylinderGeometry(0.024, 0.026, 0.085, 16)),
        amberGlassMat,
      );
      flacon1.position.set(-0.03, 0.052, 0.01);
      const cap1 = new THREE.Mesh(
        regStyleGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.022, 12)),
        mats.hardwareMat,
      );
      cap1.position.set(-0.03, 0.104, 0.01);
      const flacon2 = new THREE.Mesh(
        regStyleGeo(new THREE.BoxGeometry(0.042, 0.068, 0.028)),
        ceramicCreamMat,
      );
      flacon2.position.set(0.038, 0.044, -0.02);
      const cap2 = new THREE.Mesh(
        regStyleGeo(new THREE.SphereGeometry(0.012, 12, 10)),
        mats.hardwareMat,
      );
      cap2.position.set(0.038, 0.086, -0.02);
      trayGrp.add(tray, flacon1, cap1, flacon2, cap2);

      // Place cleanly slightly off-center along the long axis of the dresser
      const isAlongZ = wSize.z > wSize.x;
      trayGrp.position.set(
        wCenter.x + (isAlongZ ? 0 : 0.22),
        wBox.max.y,
        wCenter.z + (isAlongZ ? 0.22 : 0),
      );
      stylingGroup.add(trayGrp);
      return;
    }

    // 5. Bathroom Architectural Vanity Wall Sconces flanking the Mirror + Spa Soap & Rolled Towels
    if (spec.roomType === 'banyo') {
      if (roleLc.includes('ayna') && Math.abs(placement.rotYDeg % 180) < 20) {
        styledKeys.add(styleKey);
        const sconceOffset = Math.max(0.46, wSize.x * 0.5 + 0.11);
        for (const side of [-1, 1]) {
          const sconce = new THREE.Group();
          const plate = new THREE.Mesh(
            regStyleGeo(new THREE.BoxGeometry(0.042, 0.11, 0.016)),
            mats.hardwareMat,
          );
          const arm = new THREE.Mesh(
            regStyleGeo(new THREE.BoxGeometry(0.022, 0.022, 0.055)),
            mats.hardwareMat,
          );
          arm.position.z = 0.03;
          const tube = new THREE.Mesh(
            regStyleGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.34, 16)),
            frostedSconceMat,
          );
          tube.position.z = 0.062;
          const capT = new THREE.Mesh(
            regStyleGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.016, 16)),
            mats.hardwareMat,
          );
          capT.position.set(0, 0.174, 0.062);
          const capB = capT.clone();
          capB.position.y = -0.174;
          sconce.add(plate, arm, tube, capT, capB);
          sconce.position.set(wCenter.x + side * sconceOffset, wCenter.y, -spec.shell.depthCm / 200 + 0.01);
          stylingGroup.add(sconce);
        }
        return;
      }

      if (
        (roleLc.includes('lavabo') || roleLc.includes('dolab')) &&
        wSize.x >= 0.85 &&
        wBox.max.y >= 0.72 &&
        wBox.max.y <= 1.05
      ) {
        styledKeys.add(styleKey);
        const spaGrp = new THREE.Group();
        const bottle = new THREE.Mesh(
          regStyleGeo(new THREE.CylinderGeometry(0.032, 0.034, 0.12, 16)),
          amberGlassMat,
        );
        bottle.position.set(0, 0.06, 0);
        const pump = new THREE.Mesh(
          regStyleGeo(new THREE.CylinderGeometry(0.008, 0.012, 0.036, 12)),
          mats.hardwareMat,
        );
        pump.position.set(0, 0.138, 0);
        // Rolled spa towels stacked neatly beside the dispenser
        const rollGeo = regStyleGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.16, 16));
        const r1 = new THREE.Mesh(rollGeo, towelMat);
        r1.rotation.z = Math.PI / 2;
        r1.position.set(0.11, 0.032, 0.02);
        const r2 = new THREE.Mesh(rollGeo, towelMat);
        r2.rotation.z = Math.PI / 2;
        r2.position.set(0.11, 0.088, 0.02);
        spaGrp.add(bottle, pump, r1, r2);
        spaGrp.position.set(wBox.min.x + 0.14, wBox.max.y - 0.03, wCenter.z + 0.06);
        stylingGroup.add(spaGrp);
        return;
      }
    }

    // 5b. Sculptural Olive / Eucalyptus Greenery Sprigs sprouting out of tall ceramic vases
    if (roleLc.includes('vazo') && wBox.max.y >= 0.85 && wSize.y >= 0.18) {
      styledKeys.add(styleKey);
      const sprigs = buildOliveBranches(0.95);
      sprigs.position.set(wCenter.x, wBox.max.y - 0.04, wCenter.z);
      stylingGroup.add(sprigs);
      return;
    }

    // 5c. Five-Star Boutique Hotel Bed Runner Throw + Color-Matched Decorative Cushions
    if (
      (roleLc.includes('karyola') || roleLc.includes('yatak')) &&
      wSize.x >= 1.32 &&
      wSize.z >= 1.75 &&
      Math.abs(placement.rotYDeg % 180) < 20
    ) {
      styledKeys.add(styleKey);
      // Raycast straight down onto the duvet foot-third to get the exact millimeter-accurate top Y
      let mattressTopY = 0.56;
      const bedRay = new THREE.Raycaster(
        new THREE.Vector3(wCenter.x, wBox.max.y + 0.25, wCenter.z + wSize.z * 0.18),
        new THREE.Vector3(0, -1, 0),
      );
      const bedHits = bedRay.intersectObject(holder, true);
      if (bedHits.length > 0 && bedHits[0].point.y > 0.32 && bedHits[0].point.y < 0.84) {
        mattressTopY = bedHits[0].point.y;
      }

      const bedDress = new THREE.Group();
      const runnerW = wSize.x * 0.94;
      const runnerD = Math.min(0.62, wSize.z * 0.28);
      const runnerZ = wBox.max.z - runnerD * 0.5 - 0.16;

      // Top folded throw blanket + subtle side drapes flush atop duvet
      const topThrow = new THREE.Mesh(
        regStyleGeo(new THREE.BoxGeometry(runnerW, 0.032, runnerD)),
        bedThrowMat,
      );
      topThrow.position.set(wCenter.x, mattressTopY + 0.018, runnerZ);
      topThrow.castShadow = true;
      topThrow.receiveShadow = true;
      bedDress.add(topThrow);

      // Soft side drape panels hugging mattress edges
      const sideDrapeGeo = regStyleGeo(new THREE.BoxGeometry(0.026, 0.24, runnerD));
      for (const side of [-1, 1]) {
        const drape = new THREE.Mesh(sideDrapeGeo, bedThrowMat);
        drape.position.set(
          wCenter.x + side * (runnerW * 0.5 - 0.008),
          mattressTopY - 0.09,
          runnerZ,
        );
        bedDress.add(drape);
      }

      // Pair of plush color-matched decorative cushions + central lumbar pillow near headboard
      const pillowZ = wBox.min.z + 0.56;
      const cushionGeo = regStyleGeo(new THREE.SphereGeometry(0.22, 16, 12));
      for (const side of [-1, 1]) {
        const cush = new THREE.Mesh(cushionGeo, bedThrowMat);
        cush.scale.set(1.08, 0.92, 0.42);
        cush.position.set(wCenter.x + side * 0.34, mattressTopY + 0.13, pillowZ);
        cush.rotation.x = -0.26;
        cush.castShadow = true;
        bedDress.add(cush);
      }
      const lumbar = new THREE.Mesh(
        regStyleGeo(new THREE.SphereGeometry(0.18, 16, 12)),
        bedAccentPillowMat,
      );
      lumbar.scale.set(1.55, 0.62, 0.42);
      lumbar.position.set(wCenter.x, mattressTopY + 0.095, pillowZ + 0.11);
      lumbar.rotation.x = -0.2;
      lumbar.castShadow = true;
      bedDress.add(lumbar);

      stylingGroup.add(bedDress);
      return;
    }

    // 5d. Dining Table Editorial Centerpiece (when no vase is explicitly placed on the table)
    if (
      (roleLc.includes('yemek masası') || roleLc.includes('mutfak masası') || roleLc.includes('aile masası')) &&
      wBox.max.y >= 0.62 &&
      wBox.max.y <= 0.98
    ) {
      const hasVaseOnTable = spec.placements.some((p) => {
        if (!p.roleLabel.toLocaleLowerCase('tr-TR').includes('vazo')) return false;
        const dx = p.xCm / 100 - wCenter.x;
        const dz = p.zCm / 100 - wCenter.z;
        return Math.hypot(dx, dz) < 0.55;
      });
      if (!hasVaseOnTable) {
        styledKeys.add(styleKey);
        const centerGrp = new THREE.Group();
        const bowl = new THREE.Mesh(
          regStyleGeo(new THREE.CylinderGeometry(0.135, 0.085, 0.075, 22)),
          ceramicCreamMat,
        );
        bowl.position.y = 0.038;
        const vase = new THREE.Mesh(
          regStyleGeo(new THREE.SphereGeometry(0.075, 18, 14)),
          ceramicClayMat,
        );
        vase.scale.set(0.95, 1.42, 0.95);
        vase.position.set(0.14, 0.095, -0.05);
        const sprigs = buildOliveBranches(0.85);
        sprigs.position.set(0.14, 0.175, -0.05);
        centerGrp.add(bowl, vase, sprigs);
        centerGrp.position.set(wCenter.x, wBox.max.y, wCenter.z);
        stylingGroup.add(centerGrp);
      }
    }
  };

  // 6. Kitchen Waterfall Island Curated Chef Board & Stoneware Bowl (collision-safe check)
  if (spec.shell.kitchenIsland) {
    const isl = spec.shell.kitchenIsland;
    const islW = isl.widthCm / 100;
    const islY = (isl.heightCm ?? 90) / 100;
    const candidateX = isl.centerXCm / 100 - islW * 0.33;
    const candidateZ = isl.centerZCm / 100 + 0.04;
    const occupiedOnIsland = spec.placements.some((p) => {
      if (p.yCm < 70 || p.yCm > 110) return false;
      const dx = p.xCm / 100 - candidateX;
      const dz = p.zCm / 100 - candidateZ;
      return Math.hypot(dx, dz) < 0.56;
    });
    if (!occupiedOnIsland && islW >= 1.8) {
      const chefGrp = new THREE.Group();
      const board = new THREE.Mesh(
        regStyleGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.018, 24)),
        mats.cabinetWoodMat,
      );
      board.position.y = 0.009;
      const bowl = new THREE.Mesh(
        regStyleGeo(new THREE.CylinderGeometry(0.105, 0.068, 0.064, 22)),
        ceramicCreamMat,
      );
      bowl.position.set(0.01, 0.05, -0.01);
      const book = new THREE.Mesh(
        regStyleGeo(new THREE.BoxGeometry(0.24, 0.02, 0.18)),
        bookPagesMat,
      );
      book.position.set(-0.08, 0.01, 0.16);
      book.rotation.y = 0.2;
      chefGrp.add(board, bowl, book);
      chefGrp.position.set(candidateX, islY, candidateZ);
      stylingGroup.add(chefGrp);
    }
  }

  // Place procedural Turkish CAD models immediately (zero network latency!)
  const externalJobs: Array<{ placement: (typeof spec.placements)[number]; subAsset: ArchitecturalAsset }> = [];

  for (const placement of spec.placements) {
    const subAsset = catalogById.get(placement.assetId);
    if (!subAsset) {
      completed += 1;
      continue;
    }

    const isExternal =
      subAsset.modelSource?.provider === 'polyhaven' ||
      subAsset.modelSource?.provider === 'khronos' ||
      subAsset.modelSource?.provider === 'abo' ||
      subAsset.modelSource?.provider === 'hf';

    if (isExternal) {
      externalJobs.push({ placement, subAsset });
      continue;
    }

    try {
      const targetFinishId = placement.finishId ?? subAsset.defaultFinishId;
      const subFinish =
        subAsset.finishes.find((f) => f.id === targetFinishId) ??
        subAsset.finishes.find((f) => f.id === subAsset.defaultFinishId) ??
        subAsset.finishes[0];
      const built = buildArchitecturalAssetMesh(subAsset, subFinish, {
        isSoftwareGl: options.isSoftwareGl,
        maxAnisotropy: options.maxAnisotropy,
        wireframe: options.wireframe,
        inRoomContext: true,
      });
      subDisposers.push(built.dispose);

      const holder = new THREE.Group();
      holder.name = `${placement.assetId}_${placement.roleLabel}`;
      holder.add(built.group);

      const scale = placement.scaleOverride ?? 1;
      if (scale !== 1) holder.scale.setScalar(scale);
      holder.rotation.y = THREE.MathUtils.degToRad(placement.rotYDeg);

      // Auto-recess built-in hobs so under-counter chassis hides inside the stone slab
      // and auto-snap ceiling-mounted fixtures so canopies/chimneys touch the ceiling cleanly
      const BUILTIN_HOB_RECESS_M: Record<string, number> = {
        tr_downdraft_induction_hob: 0.168,
        tr_wok_gas_hob_75: 0.044,
        tr_gas_glass_hob_60: 0.042,
        tr_induction_hob_60: 0.040,
      };
      const CEILING_SNAP_ARCHETYPES = new Set<string>([
        'tr_tiered_ring_chandelier',
        'tr_linear_globe_chandelier',
        'tr_magnetic_track_light',
        'tr_island_t_hood_90',
      ]);

      holder.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(holder);
      let yOffset = Number.isFinite(box.min.y) ? placement.yCm / 100 - box.min.y : placement.yCm / 100;
      const hobRecess = BUILTIN_HOB_RECESS_M[subAsset.archetype];
      if (typeof hobRecess === 'number') {
        yOffset -= hobRecess;
      } else if (
        CEILING_SNAP_ARCHETYPES.has(subAsset.archetype) &&
        placement.yCm >= 120 &&
        Number.isFinite(box.max.y)
      ) {
        yOffset = spec.shell.heightCm / 100 - box.max.y;
      }
      holder.position.set(placement.xCm / 100, yOffset, placement.zCm / 100);
      furnitureGroup.add(holder);
      addFurnitureGroundingAndStyling(holder, placement, subAsset);
    } catch {
      // Skip any failed procedural sub-asset without crashing room assembly
    }
    completed += 1;
  }

  options.onProgress?.(completed, total);
  options.onPartialUpdate?.();

  const externalMode = options.externalMode ?? 'load';

  if (externalMode === 'anchors') {
    for (const job of externalJobs) {
      const { placement, subAsset } = job;
      const targetFinishId = placement.finishId ?? subAsset.defaultFinishId;
      const subFinish =
        subAsset.finishes.find((f) => f.id === targetFinishId) ??
        subAsset.finishes.find((f) => f.id === subAsset.defaultFinishId) ??
        subAsset.finishes[0];
      const w = Math.max(0.08, (subAsset.dimensionsCm.width / 100) * (placement.scaleOverride ?? 1));
      const h = Math.max(0.04, (subAsset.dimensionsCm.height / 100) * (placement.scaleOverride ?? 1));
      const d = Math.max(0.08, (subAsset.dimensionsCm.depth / 100) * (placement.scaleOverride ?? 1));
      const anchorGroup = new THREE.Group();
      anchorGroup.name = `ExternalSlot__${placement.assetId}`;
      anchorGroup.userData = {
        externalAssetId: placement.assetId,
        roleLabel: placement.roleLabel,
        finishId: subFinish?.id ?? subAsset.defaultFinishId,
        dimensionsCm: subAsset.dimensionsCm,
      };
      const boxMesh = new THREE.Mesh(
        regStyleGeo(new THREE.BoxGeometry(w, h, d)),
        regStyleMat(
          new THREE.MeshStandardMaterial({
            color: subFinish?.primaryHex ?? '#D8D1C7',
            roughness: Math.min(0.95, Math.max(0.15, subFinish?.roughness ?? 0.65)),
            metalness: Math.min(1, Math.max(0, subFinish?.metalness ?? 0.05)),
          }),
        ),
      );
      boxMesh.name = `${placement.assetId}_Volume`;
      boxMesh.position.y = h / 2;
      anchorGroup.add(boxMesh);
      anchorGroup.rotation.y = THREE.MathUtils.degToRad(placement.rotYDeg);
      anchorGroup.position.set(placement.xCm / 100, placement.yCm / 100, placement.zCm / 100);
      furnitureGroup.add(anchorGroup);
      completed += 1;
    }
    options.onProgress?.(completed, total);
    options.onPartialUpdate?.();
  } else if (externalMode === 'skip') {
    completed = total;
    options.onProgress?.(completed, total);
    options.onPartialUpdate?.();
  } else {
    // Deduplicate & load external GLB assets with bounded concurrency (4 at a time)
    const runJob = async (job: { placement: (typeof spec.placements)[number]; subAsset: ArchitecturalAsset }) => {
      if (signal?.aborted) return;
      const { placement, subAsset } = job;
      try {
        const targetFinishId = placement.finishId ?? subAsset.defaultFinishId;
        const subFinish =
          subAsset.finishes.find((f) => f.id === targetFinishId) ??
          subAsset.finishes.find((f) => f.id === subAsset.defaultFinishId) ??
          subAsset.finishes[0];
        const subPattern =
          subAsset.patterns.find((p) => p.id === subAsset.defaultPatternId) ?? subAsset.patterns[0];

        const built = await loadExternalArchitecturalModel(
          subAsset,
          subFinish,
          subPattern,
          {
            isSoftwareGl: options.isSoftwareGl,
            maxAnisotropy: options.maxAnisotropy,
            wireframe: options.wireframe,
          },
          signal,
        );

        if (signal?.aborted) {
          built.dispose();
          return;
        }

        subDisposers.push(built.dispose);

        const holder = new THREE.Group();
        holder.name = `${placement.assetId}_${placement.roleLabel}`;
        holder.add(built.group);

        const scale = placement.scaleOverride ?? 1;
        if (scale !== 1) holder.scale.setScalar(scale);
        holder.rotation.y = THREE.MathUtils.degToRad(placement.rotYDeg);

        holder.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(holder);
        const yOffset = Number.isFinite(box.min.y) ? placement.yCm / 100 - box.min.y : placement.yCm / 100;
        holder.position.set(placement.xCm / 100, yOffset, placement.zCm / 100);
        furnitureGroup.add(holder);
        addFurnitureGroundingAndStyling(holder, placement, subAsset);
      } catch {
        // Graceful resilience: if one CDN asset is slow/offline, keep the rest of the room crisp
      } finally {
        completed += 1;
        if (!signal?.aborted) {
          options.onProgress?.(completed, total);
          options.onPartialUpdate?.();
        }
      }
    };

    const concurrency = 4;
    for (let i = 0; i < externalJobs.length; i += concurrency) {
      if (signal?.aborted) break;
      await Promise.all(externalJobs.slice(i, i + concurrency).map(runJob));
    }
  }

  const applyTheme = (nextFinish: MaterialFinish, nextWireframe: boolean) => {
    const wallHex = nextFinish.partFinishes?.primary.hex || spec.shell.wallColorHex;
    const floorHex = nextFinish.partFinishes?.secondary.hex || spec.shell.floorTintHex;
    const accentHex = nextFinish.partFinishes?.accent.hex || spec.shell.cabinetPrimaryHex || spec.shell.accentWallColorHex;

    mats.wallMat.color.set(wallHex);
    mats.cabinetPrimaryMat.color.set(accentHex);
    const liveWallCol = new THREE.Color(wallHex);
    const liveLuma = liveWallCol.r * 0.299 + liveWallCol.g * 0.587 + liveWallCol.b * 0.114;
    mats.baseboardMat.color.copy(
      liveLuma < 0.54
        ? liveWallCol.clone().lerp(new THREE.Color('#FAF6EE'), 0.11)
        : new THREE.Color('#F5F2EB'),
    );
    if (!mats.accentWallMat.map) {
      mats.accentWallMat.color.set(accentHex);
    }
    // Tint floor subtly relative to base texture without darkening pure white textures into mud
    const baseFloorCol = new THREE.Color(spec.shell.floorTintHex);
    const nextFloorCol = new THREE.Color(floorHex);
    const tintR = Math.min(1.25, Math.max(0.65, nextFloorCol.r / Math.max(0.15, baseFloorCol.r)));
    const tintG = Math.min(1.25, Math.max(0.65, nextFloorCol.g / Math.max(0.15, baseFloorCol.g)));
    const tintB = Math.min(1.25, Math.max(0.65, nextFloorCol.b / Math.max(0.15, baseFloorCol.b)));
    mats.floorMat.color.setRGB(tintR, tintG, tintB);

    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of list) {
          if (m instanceof THREE.MeshStandardMaterial) {
            m.wireframe = nextWireframe;
          }
        }
      }
    });
  };

  const dispose = () => {
    disposeShell();
    for (const g of styleGeos) g.dispose();
    for (const m of styleMats) m.dispose();
    for (const t of styleTexs) t.dispose();
    for (const d of subDisposers) {
      try {
        d();
      } catch {}
    }
  };

  return { group: root, dispose, applyTheme };
}
