import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import * as THREE from 'three';
import {
  Document,
  NodeIO,
  type Accessor,
  type Material as GltfMaterial,
  type Node as GltfNode,
  type Texture as GltfTexture,
} from '@gltf-transform/core';
import type { ArchitecturalAsset, MaterialFinish, PlacementType } from './catalogTypes';
import { buildArchitecturalAssetMesh } from '../three/assetMeshBuilder';
import { buildComposedRoomScene } from '../three/composedRoomBuilder';

// ============================================================================
// 1. REAL HEADLESS 2D SOFTWARE CANVAS RASTERIZER (Node.js only)
//    Captures real RGBA pixels for procedural wood, marble, travertine,
//    herringbone parquet, Persian rugs, Zellige tiles, and framed wall art
//    so exported .GLB files contain rich embedded PNG PBR textures instead
//    of flat white untextured placeholders.
// ============================================================================

interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

interface SoftwareGradient {
  __isSoftwareGradient: true;
  kind: 'linear' | 'radial';
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  r0: number;
  r1: number;
  stops: Array<{ offset: number; color: RgbaColor }>;
  addColorStop: (offset: number, colorStr: string) => void;
}

interface SoftwareCanvasElement {
  __isSoftwareCanvas: true;
  width: number;
  height: number;
  style: Record<string, string>;
  getPixels: () => { width: number; height: number; data: Uint8ClampedArray; dirty: boolean };
  getContext: () => Record<string, unknown>;
  toDataURL: () => string;
  addEventListener: () => void;
  removeEventListener: () => void;
}

const NAMED_CSS_COLORS: Record<string, RgbaColor> = {
  white: { r: 255, g: 255, b: 255, a: 1 },
  black: { r: 0, g: 0, b: 0, a: 1 },
  transparent: { r: 0, g: 0, b: 0, a: 0 },
  gray: { r: 128, g: 128, b: 128, a: 1 },
  grey: { r: 128, g: 128, b: 128, a: 1 },
  red: { r: 220, g: 50, b: 50, a: 1 },
  green: { r: 50, g: 160, b: 70, a: 1 },
  blue: { r: 50, g: 100, b: 210, a: 1 },
  beige: { r: 245, g: 245, b: 220, a: 1 },
  ivory: { r: 255, g: 255, b: 240, a: 1 },
};

function parseCssColor(raw: unknown): RgbaColor {
  if (typeof raw !== 'string') return { r: 200, g: 200, b: 200, a: 1 };
  const s = raw.trim().toLowerCase();
  if (s in NAMED_CSS_COLORS) return { ...NAMED_CSS_COLORS[s] };

  if (s.startsWith('#')) {
    const hex = s.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const r = parseInt(hex[0] + hex[0], 16) || 0;
      const g = parseInt(hex[1] + hex[1], 16) || 0;
      const b = parseInt(hex[2] + hex[2], 16) || 0;
      const a = hex.length === 4 ? (parseInt(hex[3] + hex[3], 16) || 255) / 255 : 1;
      return { r, g, b, a };
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16) || 0;
      const g = parseInt(hex.slice(2, 4), 16) || 0;
      const b = parseInt(hex.slice(4, 6), 16) || 0;
      const a = hex.length === 8 ? (parseInt(hex.slice(6, 8), 16) || 255) / 255 : 1;
      return { r, g, b, a };
    }
  }

  const rgbMatch = s.match(/^rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)(?:\s*,\s*([0-9.]+))?\s*\)$/);
  if (rgbMatch) {
    return {
      r: Math.max(0, Math.min(255, Math.round(Number(rgbMatch[1])))),
      g: Math.max(0, Math.min(255, Math.round(Number(rgbMatch[2])))),
      b: Math.max(0, Math.min(255, Math.round(Number(rgbMatch[3])))),
      a: rgbMatch[4] !== undefined ? Math.max(0, Math.min(1, Number(rgbMatch[4]))) : 1,
    };
  }

  return { r: 210, g: 205, b: 198, a: 1 };
}

function sampleGradient(grad: SoftwareGradient, x: number, y: number): RgbaColor {
  if (grad.stops.length === 0) return { r: 200, g: 200, b: 200, a: 1 };
  if (grad.stops.length === 1) return grad.stops[0].color;

  let t = 0;
  if (grad.kind === 'linear') {
    const dx = grad.x1 - grad.x0;
    const dy = grad.y1 - grad.y0;
    const len2 = dx * dx + dy * dy;
    t = len2 > 1e-6 ? ((x - grad.x0) * dx + (y - grad.y0) * dy) / len2 : 0;
  } else {
    const d = Math.hypot(x - grad.x0, y - grad.y0);
    const span = Math.max(1e-4, grad.r1 - grad.r0);
    t = (d - grad.r0) / span;
  }
  t = Math.max(0, Math.min(1, t));

  const stops = grad.stops;
  if (t <= stops[0].offset) return stops[0].color;
  if (t >= stops[stops.length - 1].offset) return stops[stops.length - 1].color;
  for (let i = 0; i < stops.length - 1; i += 1) {
    const s0 = stops[i];
    const s1 = stops[i + 1];
    if (t >= s0.offset && t <= s1.offset) {
      const f = (t - s0.offset) / Math.max(1e-6, s1.offset - s0.offset);
      return {
        r: Math.round(s0.color.r + (s1.color.r - s0.color.r) * f),
        g: Math.round(s0.color.g + (s1.color.g - s0.color.g) * f),
        b: Math.round(s0.color.b + (s1.color.b - s0.color.b) * f),
        a: s0.color.a + (s1.color.a - s0.color.a) * f,
      };
    }
  }
  return stops[stops.length - 1].color;
}

function isSoftwareGradient(v: unknown): v is SoftwareGradient {
  return Boolean(v && typeof v === 'object' && (v as SoftwareGradient).__isSoftwareGradient);
}

let shimRefCount = 0;
let shimInstalledByUs = false;

function createSoftwareCanvasElement(): SoftwareCanvasElement {
  // Keep internal raster resolution capped at 256px for fast headless baking & compact GLB size
  let logicalW = 256;
  let logicalH = 256;
  const MAX_RASTER = 256;
  let bufW = 256;
  let bufH = 256;
  let pixels = new Uint8ClampedArray(bufW * bufH * 4);
  let dirty = false;

  const resizeBuffer = () => {
    const targetW = Math.max(1, Math.min(MAX_RASTER, Math.round(logicalW)));
    const targetH = Math.max(1, Math.min(MAX_RASTER, Math.round(logicalH)));
    bufW = targetW;
    bufH = targetH;
    pixels = new Uint8ClampedArray(bufW * bufH * 4);
    dirty = false;
  };

  interface DrawState {
    fillStyle: unknown;
    strokeStyle: unknown;
    lineWidth: number;
    globalAlpha: number;
    tx: number;
    ty: number;
    sx: number;
    sy: number;
  }

  const stateStack: DrawState[] = [];
  const state: DrawState = {
    fillStyle: '#FFFFFF',
    strokeStyle: '#000000',
    lineWidth: 1,
    globalAlpha: 1,
    tx: 0,
    ty: 0,
    sx: 1,
    sy: 1,
  };

  let currentSubPaths: Array<Array<[number, number]>> = [];
  let activeSubPath: Array<[number, number]> | null = null;

  const scaleX = () => bufW / Math.max(1, logicalW);
  const scaleY = () => bufH / Math.max(1, logicalH);

  const toBufPt = (x: number, y: number): [number, number] => [
    (x * state.sx + state.tx) * scaleX(),
    (y * state.sy + state.ty) * scaleY(),
  ];

  const blendPixel = (px: number, py: number, c: RgbaColor, alphaMul: number) => {
    const ix = px | 0;
    const iy = py | 0;
    if (ix < 0 || ix >= bufW || iy < 0 || iy >= bufH) return;
    const a = c.a * alphaMul;
    if (a <= 0.002) return;
    const idx = (iy * bufW + ix) * 4;
    if (a >= 0.996 || pixels[idx + 3] === 0) {
      pixels[idx] = c.r;
      pixels[idx + 1] = c.g;
      pixels[idx + 2] = c.b;
      pixels[idx + 3] = Math.round(Math.min(1, a) * 255);
    } else {
      const inv = 1 - a;
      pixels[idx] = Math.round(c.r * a + pixels[idx] * inv);
      pixels[idx + 1] = Math.round(c.g * a + pixels[idx + 1] * inv);
      pixels[idx + 2] = Math.round(c.b * a + pixels[idx + 2] * inv);
      pixels[idx + 3] = Math.min(255, Math.round(pixels[idx + 3] + (255 - pixels[idx + 3]) * a));
    }
  };

  const resolveStyleColor = (style: unknown, lx: number, ly: number): RgbaColor => {
    if (isSoftwareGradient(style)) {
      return sampleGradient(style, lx, ly);
    }
    return parseCssColor(style);
  };

  const drawSegment = (x0: number, y0: number, x1: number, y1: number, style: unknown, widthPx: number, alpha: number) => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy)));
    const radius = Math.max(0, Math.floor((widthPx - 1) / 2));
    const isGrad = isSoftwareGradient(style);
    const solid = isGrad ? null : parseCssColor(style);
    const invSx = 1 / scaleX();
    const invSy = 1 / scaleY();

    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      const bx = x0 + dx * t;
      const by = y0 + dy * t;
      const col = solid ?? sampleGradient(style as SoftwareGradient, bx * invSx, by * invSy);
      if (radius === 0) {
        blendPixel(bx, by, col, alpha);
      } else {
        for (let oy = -radius; oy <= radius; oy += 1) {
          for (let ox = -radius; ox <= radius; ox += 1) {
            if (ox * ox + oy * oy <= (radius + 0.4) * (radius + 0.4)) {
              blendPixel(bx + ox, by + oy, col, alpha);
            }
          }
        }
      }
    }
  };

  const fillPolygon = (pts: Array<[number, number]>, style: unknown, alpha: number) => {
    if (pts.length < 3) return;
    let minY = bufH;
    let maxY = 0;
    for (const [, y] of pts) {
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const yStart = Math.max(0, Math.floor(minY));
    const yEnd = Math.min(bufH - 1, Math.ceil(maxY));
    if (yStart > yEnd) return;

    const isGrad = isSoftwareGradient(style);
    const solid = isGrad ? null : parseCssColor(style);
    const invSx = 1 / scaleX();
    const invSy = 1 / scaleY();

    const intersections: number[] = [];
    for (let y = yStart; y <= yEnd; y += 1) {
      intersections.length = 0;
      const scanY = y + 0.5;
      for (let i = 0; i < pts.length; i += 1) {
        const [x0, y0] = pts[i];
        const [x1, y1] = pts[(i + 1) % pts.length];
        if ((y0 <= scanY && y1 > scanY) || (y1 <= scanY && y0 > scanY)) {
          const ix = x0 + ((scanY - y0) * (x1 - x0)) / (y1 - y0);
          intersections.push(ix);
        }
      }
      intersections.sort((a, b) => a - b);
      for (let k = 0; k + 1 < intersections.length; k += 2) {
        const xStart = Math.max(0, Math.floor(intersections[k]));
        const xEnd = Math.min(bufW - 1, Math.ceil(intersections[k + 1]));
        for (let x = xStart; x <= xEnd; x += 1) {
          const col = solid ?? sampleGradient(style as SoftwareGradient, x * invSx, y * invSy);
          blendPixel(x, y, col, alpha);
        }
      }
    }
  };

  const makeGradient = (
    kind: 'linear' | 'radial',
    x0: number,
    y0: number,
    r0: number,
    x1: number,
    y1: number,
    r1: number,
  ): SoftwareGradient => {
    const grad: SoftwareGradient = {
      __isSoftwareGradient: true,
      kind,
      x0,
      y0,
      x1,
      y1,
      r0,
      r1,
      stops: [],
      addColorStop(offset: number, colorStr: string) {
        grad.stops.push({ offset: Math.max(0, Math.min(1, offset)), color: parseCssColor(colorStr) });
        grad.stops.sort((a, b) => a.offset - b.offset);
      },
    };
    return grad;
  };

  const noop = () => {};

  const ctx2d: Record<string, unknown> = {
    get fillStyle() { return state.fillStyle; },
    set fillStyle(v: unknown) { state.fillStyle = v; },
    get strokeStyle() { return state.strokeStyle; },
    set strokeStyle(v: unknown) { state.strokeStyle = v; },
    get lineWidth() { return state.lineWidth; },
    set lineWidth(v: number) { state.lineWidth = Number.isFinite(v) ? v : 1; },
    get globalAlpha() { return state.globalAlpha; },
    set globalAlpha(v: number) { state.globalAlpha = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1; },
    globalCompositeOperation: 'source-over',
    font: '16px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    lineCap: 'butt',
    lineJoin: 'miter',
    shadowColor: 'rgba(0,0,0,0)',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    save: () => {
      stateStack.push({ ...state });
    },
    restore: () => {
      const prev = stateStack.pop();
      if (prev) Object.assign(state, prev);
    },
    translate: (x: number, y: number) => {
      state.tx += (Number(x) || 0) * state.sx;
      state.ty += (Number(y) || 0) * state.sy;
    },
    scale: (x: number, y: number) => {
      state.sx *= Number.isFinite(x) ? x : 1;
      state.sy *= Number.isFinite(y) ? y : 1;
    },
    rotate: noop,
    transform: noop,
    setTransform: noop,
    resetTransform: () => {
      state.tx = 0;
      state.ty = 0;
      state.sx = 1;
      state.sy = 1;
    },
    clearRect: (x: number, y: number, w: number, h: number) => {
      const [bx0, by0] = toBufPt(x, y);
      const [bx1, by1] = toBufPt(x + w, y + h);
      const x0 = Math.max(0, Math.floor(Math.min(bx0, bx1)));
      const x1 = Math.min(bufW - 1, Math.ceil(Math.max(bx0, bx1)));
      const y0 = Math.max(0, Math.floor(Math.min(by0, by1)));
      const y1 = Math.min(bufH - 1, Math.ceil(Math.max(by0, by1)));
      for (let py = y0; py <= y1; py += 1) {
        for (let px = x0; px <= x1; px += 1) {
          const idx = (py * bufW + px) * 4;
          pixels[idx] = 0;
          pixels[idx + 1] = 0;
          pixels[idx + 2] = 0;
          pixels[idx + 3] = 0;
        }
      }
    },
    fillRect: (x: number, y: number, w: number, h: number) => {
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h)) return;
      const [bx0, by0] = toBufPt(x, y);
      const [bx1, by1] = toBufPt(x + w, y + h);
      const x0 = Math.max(0, Math.floor(Math.min(bx0, bx1)));
      const x1 = Math.min(bufW - 1, Math.ceil(Math.max(bx0, bx1)));
      const y0 = Math.max(0, Math.floor(Math.min(by0, by1)));
      const y1 = Math.min(bufH - 1, Math.ceil(Math.max(by0, by1)));
      if (x0 > x1 || y0 > y1) return;
      dirty = true;
      const isGrad = isSoftwareGradient(state.fillStyle);
      const solid = isGrad ? null : parseCssColor(state.fillStyle);
      const invSx = 1 / scaleX();
      const invSy = 1 / scaleY();
      const alpha = state.globalAlpha;
      for (let py = y0; py <= y1; py += 1) {
        for (let px = x0; px <= x1; px += 1) {
          const col = solid ?? sampleGradient(state.fillStyle as SoftwareGradient, px * invSx, py * invSy);
          blendPixel(px, py, col, alpha);
        }
      }
    },
    strokeRect: (x: number, y: number, w: number, h: number) => {
      const [bx0, by0] = toBufPt(x, y);
      const [bx1, by1] = toBufPt(x + w, y + h);
      const lw = Math.max(1, state.lineWidth * scaleX());
      dirty = true;
      drawSegment(bx0, by0, bx1, by0, state.strokeStyle, lw, state.globalAlpha);
      drawSegment(bx1, by0, bx1, by1, state.strokeStyle, lw, state.globalAlpha);
      drawSegment(bx1, by1, bx0, by1, state.strokeStyle, lw, state.globalAlpha);
      drawSegment(bx0, by1, bx0, by0, state.strokeStyle, lw, state.globalAlpha);
    },
    beginPath: () => {
      currentSubPaths = [];
      activeSubPath = null;
    },
    closePath: () => {
      if (activeSubPath && activeSubPath.length > 2) {
        activeSubPath.push(activeSubPath[0]);
      }
    },
    moveTo: (x: number, y: number) => {
      activeSubPath = [toBufPt(x, y)];
      currentSubPaths.push(activeSubPath);
    },
    lineTo: (x: number, y: number) => {
      const pt = toBufPt(x, y);
      if (!activeSubPath) {
        activeSubPath = [pt];
        currentSubPaths.push(activeSubPath);
      } else {
        activeSubPath.push(pt);
      }
    },
    quadraticCurveTo: (cpx: number, cpy: number, x: number, y: number) => {
      const end = toBufPt(x, y);
      const cp = toBufPt(cpx, cpy);
      const start = activeSubPath && activeSubPath.length > 0 ? activeSubPath[activeSubPath.length - 1] : end;
      if (!activeSubPath) {
        activeSubPath = [start];
        currentSubPaths.push(activeSubPath);
      }
      const segs = 6;
      for (let i = 1; i <= segs; i += 1) {
        const t = i / segs;
        const mt = 1 - t;
        activeSubPath.push([
          mt * mt * start[0] + 2 * mt * t * cp[0] + t * t * end[0],
          mt * mt * start[1] + 2 * mt * t * cp[1] + t * t * end[1],
        ]);
      }
    },
    bezierCurveTo: (cp1x: number, cp1y: number, cp2x: number, cp2y: number, x: number, y: number) => {
      const end = toBufPt(x, y);
      const c1 = toBufPt(cp1x, cp1y);
      const c2 = toBufPt(cp2x, cp2y);
      const start = activeSubPath && activeSubPath.length > 0 ? activeSubPath[activeSubPath.length - 1] : end;
      if (!activeSubPath) {
        activeSubPath = [start];
        currentSubPaths.push(activeSubPath);
      }
      const segs = 8;
      for (let i = 1; i <= segs; i += 1) {
        const t = i / segs;
        const mt = 1 - t;
        activeSubPath.push([
          mt * mt * mt * start[0] + 3 * mt * mt * t * c1[0] + 3 * mt * t * t * c2[0] + t * t * t * end[0],
          mt * mt * mt * start[1] + 3 * mt * mt * t * c1[1] + 3 * mt * t * t * c2[1] + t * t * t * end[1],
        ]);
      }
    },
    rect: (x: number, y: number, w: number, h: number) => {
      const p0 = toBufPt(x, y);
      const p1 = toBufPt(x + w, y);
      const p2 = toBufPt(x + w, y + h);
      const p3 = toBufPt(x, y + h);
      activeSubPath = [p0, p1, p2, p3, p0];
      currentSubPaths.push(activeSubPath);
    },
    roundRect: (x: number, y: number, w: number, h: number) => {
      const p0 = toBufPt(x, y);
      const p1 = toBufPt(x + w, y);
      const p2 = toBufPt(x + w, y + h);
      const p3 = toBufPt(x, y + h);
      activeSubPath = [p0, p1, p2, p3, p0];
      currentSubPaths.push(activeSubPath);
    },
    arc: (cx: number, cy: number, r: number, startAngle: number, endAngle: number) => {
      const pts: Array<[number, number]> = [];
      const steps = 16;
      for (let i = 0; i <= steps; i += 1) {
        const a = startAngle + ((endAngle - startAngle) * i) / steps;
        pts.push(toBufPt(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
      }
      if (!activeSubPath) {
        activeSubPath = pts;
        currentSubPaths.push(activeSubPath);
      } else {
        activeSubPath.push(...pts);
      }
    },
    ellipse: (cx: number, cy: number, rx: number, ry: number, rot: number, startAngle: number, endAngle: number) => {
      const pts: Array<[number, number]> = [];
      const steps = 16;
      const cr = Math.cos(rot || 0);
      const sr = Math.sin(rot || 0);
      for (let i = 0; i <= steps; i += 1) {
        const a = startAngle + ((endAngle - startAngle) * i) / steps;
        const lx = Math.cos(a) * rx;
        const ly = Math.sin(a) * ry;
        pts.push(toBufPt(cx + lx * cr - ly * sr, cy + lx * sr + ly * cr));
      }
      if (!activeSubPath) {
        activeSubPath = pts;
        currentSubPaths.push(activeSubPath);
      } else {
        activeSubPath.push(...pts);
      }
    },
    fill: () => {
      dirty = true;
      for (const pts of currentSubPaths) {
        fillPolygon(pts, state.fillStyle, state.globalAlpha);
      }
    },
    stroke: () => {
      dirty = true;
      const lw = Math.max(1, state.lineWidth * scaleX());
      for (const pts of currentSubPaths) {
        for (let i = 0; i < pts.length - 1; i += 1) {
          drawSegment(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], state.strokeStyle, lw, state.globalAlpha);
        }
      }
    },
    clip: noop,
    setLineDash: noop,
    getLineDash: () => [],
    fillText: (text: string, x: number, y: number) => {
      // Paint subtle crisp badge bar for brand/panel labels so text decals aren't invisible
      if (!text) return;
      const [bx, by] = toBufPt(x, y);
      const col = resolveStyleColor(state.fillStyle, x, y);
      const span = Math.min(bufW * 0.6, Math.max(4, text.length * 3 * scaleX()));
      dirty = true;
      drawSegment(bx - span * 0.25, by, bx + span * 0.25, by, `rgb(${col.r},${col.g},${col.b})`, Math.max(1, 2 * scaleY()), state.globalAlpha * 0.7);
    },
    strokeText: noop,
    drawImage: noop,
    measureText: (text: string) => ({ width: (text?.length ?? 0) * 8 }),
    createLinearGradient: (x0: number, y0: number, x1: number, y1: number) =>
      makeGradient('linear', x0, y0, 0, x1, y1, 0),
    createRadialGradient: (x0: number, y0: number, r0: number, x1: number, y1: number, r1: number) =>
      makeGradient('radial', x0, y0, r0, x1, y1, r1),
    createConicGradient: (_s: number, x0: number, y0: number) =>
      makeGradient('radial', x0, y0, 0, x0, y0, 128),
    createPattern: () => null,
    createImageData: (w: number, h: number) => ({
      width: Math.max(1, Math.floor(w)),
      height: Math.max(1, Math.floor(h)),
      data: new Uint8ClampedArray(Math.max(1, Math.floor(w)) * Math.max(1, Math.floor(h)) * 4),
    }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      width: Math.max(1, Math.floor(w)),
      height: Math.max(1, Math.floor(h)),
      data: new Uint8ClampedArray(Math.max(1, Math.floor(w)) * Math.max(1, Math.floor(h)) * 4),
    }),
    putImageData: noop,
  };

  const ctxProxy = new Proxy(ctx2d, {
    get(target, prop) {
      if (prop in target) return Reflect.get(target, prop);
      return noop;
    },
    set(target, prop, val) {
      Reflect.set(target, prop, val);
      return true;
    },
  });

  const canvas: SoftwareCanvasElement = {
    __isSoftwareCanvas: true,
    get width() { return logicalW; },
    set width(v: number) {
      logicalW = Math.max(1, Number(v) || 256);
      resizeBuffer();
    },
    get height() { return logicalH; },
    set height(v: number) {
      logicalH = Math.max(1, Number(v) || 256);
      resizeBuffer();
    },
    style: {},
    getPixels: () => ({ width: bufW, height: bufH, data: pixels, dirty }),
    getContext: () => ctxProxy,
    toDataURL: () => 'data:image/png;base64,',
    addEventListener: noop,
    removeEventListener: noop,
  };

  return canvas;
}

export async function withHeadlessCanvasShim<T>(fn: () => Promise<T> | T): Promise<T> {
  if (typeof globalThis.document === 'undefined') {
    (globalThis as unknown as { document: unknown }).document = {
      createElement: (tag: string) => {
        if (tag.toLowerCase() === 'canvas') {
          return createSoftwareCanvasElement();
        }
        return { style: {}, appendChild: () => {}, removeChild: () => {} };
      },
      createElementNS: (_ns: string, tag: string) => {
        if (tag.toLowerCase() === 'canvas') {
          return createSoftwareCanvasElement();
        }
        return { style: {} };
      },
    };
    shimInstalledByUs = true;
  }
  shimRefCount += 1;
  try {
    return await fn();
  } finally {
    shimRefCount = Math.max(0, shimRefCount - 1);
    if (shimRefCount === 0 && shimInstalledByUs) {
      delete (globalThis as unknown as { document?: unknown }).document;
      shimInstalledByUs = false;
    }
  }
}

function isSoftwareCanvasElement(img: unknown): img is SoftwareCanvasElement {
  return Boolean(img && typeof img === 'object' && (img as SoftwareCanvasElement).__isSoftwareCanvas);
}

// Analyze painted pixels: returns either a uniform RGB color (if flat) or a flag that PNG baking is worthwhile
function inspectSoftwareCanvas(canvas: SoftwareCanvasElement): {
  hasPixels: boolean;
  isUniform: boolean;
  avgLinearRgb: [number, number, number];
  width: number;
  height: number;
  data: Uint8ClampedArray;
} {
  const { width, height, data, dirty } = canvas.getPixels();
  if (!dirty) {
    return { hasPixels: false, isUniform: true, avgLinearRgb: [0.78, 0.76, 0.73], width, height, data };
  }

  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let count = 0;
  let minR = 255;
  let maxR = 0;
  let minG = 255;
  let maxG = 0;
  let minB = 255;
  let maxB = 0;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 8) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    rSum += r;
    gSum += g;
    bSum += b;
    count += 1;
    if (r < minR) minR = r;
    if (r > maxR) maxR = r;
    if (g < minG) minG = g;
    if (g > maxG) maxG = g;
    if (b < minB) minB = b;
    if (b > maxB) maxB = b;
  }

  if (count === 0) {
    return { hasPixels: false, isUniform: true, avgLinearRgb: [0.78, 0.76, 0.73], width, height, data };
  }

  const avgCol = new THREE.Color().setRGB(
    rSum / count / 255,
    gSum / count / 255,
    bSum / count / 255,
    THREE.SRGBColorSpace,
  );
  const spread = Math.max(maxR - minR, maxG - minG, maxB - minB);

  return {
    hasPixels: true,
    isUniform: spread <= 3,
    avgLinearRgb: [avgCol.r, avgCol.g, avgCol.b],
    width,
    height,
    data,
  };
}

// ============================================================================
// 2. THREE.Object3D -> SPEC-COMPLIANT GLTF 2.0 BINARY .GLB SERIALIZER
// ============================================================================

export interface ThreeToGlbOptions {
  sceneName?: string;
  /** Center & ground the root object according to placement before serialization */
  groundingPlacement?: PlacementType;
  /** Skip contact-shadow transparent MeshBasicMaterial decals */
  skipContactShadowDecals?: boolean;
  /** Optional glTF root extras metadata (e.g. assetId, dimensionsCm, coordinateSystem) */
  extras?: Record<string, unknown>;
}

function sanitizeFloat32Array(src: ArrayLike<number>): Float32Array {
  const out = new Float32Array(src.length);
  for (let i = 0; i < src.length; i += 1) {
    const v = Number(src[i]);
    out[i] = Number.isFinite(v) ? v : 0;
  }
  return out;
}

function extractAttributeSlice(
  attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  itemSize: number,
  start?: number,
  count?: number,
): Float32Array {
  const from = start ?? 0;
  const total = count ?? attr.count;
  const out = new Float32Array(total * itemSize);
  for (let i = 0; i < total; i += 1) {
    const idx = from + i;
    const base = i * itemSize;
    if (itemSize >= 1) {
      const v = attr.getX(idx);
      out[base] = Number.isFinite(v) ? v : 0;
    }
    if (itemSize >= 2) {
      const v = attr.getY(idx);
      out[base + 1] = Number.isFinite(v) ? v : 0;
    }
    if (itemSize >= 3) {
      const v = attr.getZ(idx);
      out[base + 2] = Number.isFinite(v) ? v : 0;
    }
    if (itemSize >= 4) {
      const v = attr.getW(idx);
      out[base + 3] = Number.isFinite(v) ? v : 0;
    }
  }
  return out;
}

function isContactShadowDecal(mat: THREE.Material | THREE.Material[]): boolean {
  const first = Array.isArray(mat) ? mat[0] : mat;
  if (!first) return false;
  return (
    first instanceof THREE.MeshBasicMaterial &&
    first.transparent === true &&
    first.depthWrite === false
  );
}

interface PendingTextureBake {
  gMat: GltfMaterial;
  threeTex: THREE.Texture;
  canvas: SoftwareCanvasElement;
}

function convertThreeMaterial(
  doc: Document,
  mat: THREE.Material | undefined,
  cache: Map<THREE.Material, GltfMaterial>,
  pendingBakes: PendingTextureBake[],
): GltfMaterial {
  if (mat && cache.has(mat)) {
    return cache.get(mat)!;
  }

  const gMat = doc.createMaterial(mat?.name || 'MimarKatalog_PBR');
  let r = 0.78;
  let g = 0.76;
  let b = 0.73;
  let alpha = 1.0;
  let roughness = 0.62;
  let metalness = 0.04;
  let doubleSided = false;

  if (mat) {
    doubleSided = mat.side === THREE.DoubleSide;
    alpha = THREE.MathUtils.clamp(mat.opacity ?? 1.0, 0, 1);

    const anyMat = mat as THREE.MeshStandardMaterial & {
      transmission?: number;
      clearcoat?: number;
      clearcoatRoughness?: number;
    };

    if (anyMat.color && anyMat.color instanceof THREE.Color) {
      r = THREE.MathUtils.clamp(anyMat.color.r, 0, 1);
      g = THREE.MathUtils.clamp(anyMat.color.g, 0, 1);
      b = THREE.MathUtils.clamp(anyMat.color.b, 0, 1);
    }

    // Check if material carries a software-rasterized procedural CanvasTexture map!
    if (anyMat.map && isSoftwareCanvasElement(anyMat.map.image)) {
      const stats = inspectSoftwareCanvas(anyMat.map.image);
      if (stats.hasPixels) {
        if (stats.isUniform) {
          // Flat color painted on canvas -> bake directly into baseColorFactor (multiplied by tint)
          r = THREE.MathUtils.clamp(r * stats.avgLinearRgb[0], 0, 1);
          g = THREE.MathUtils.clamp(g * stats.avgLinearRgb[1], 0, 1);
          b = THREE.MathUtils.clamp(b * stats.avgLinearRgb[2], 0, 1);
        } else {
          // Real multi-tone pattern (wood grain, herringbone, marble, travertine, Persian rug, framed art!)
          pendingBakes.push({
            gMat,
            threeTex: anyMat.map,
            canvas: anyMat.map.image,
          });
        }
      }
    }

    if (typeof anyMat.roughness === 'number' && Number.isFinite(anyMat.roughness)) {
      roughness = THREE.MathUtils.clamp(anyMat.roughness, 0.04, 1.0);
    } else if (mat instanceof THREE.MeshBasicMaterial) {
      roughness = 0.9;
    }

    if (typeof anyMat.metalness === 'number' && Number.isFinite(anyMat.metalness)) {
      metalness = THREE.MathUtils.clamp(anyMat.metalness, 0.0, 1.0);
    }

    if (anyMat.emissive && anyMat.emissive instanceof THREE.Color) {
      const intensity =
        typeof anyMat.emissiveIntensity === 'number' && Number.isFinite(anyMat.emissiveIntensity)
          ? anyMat.emissiveIntensity
          : 1.0;
      if (intensity > 0 && (anyMat.emissive.r > 0 || anyMat.emissive.g > 0 || anyMat.emissive.b > 0)) {
        gMat.setEmissiveFactor([
          THREE.MathUtils.clamp(anyMat.emissive.r * intensity, 0, 1),
          THREE.MathUtils.clamp(anyMat.emissive.g * intensity, 0, 1),
          THREE.MathUtils.clamp(anyMat.emissive.b * intensity, 0, 1),
        ]);
      }
    }

    if (typeof anyMat.transmission === 'number' && anyMat.transmission > 0.25 && alpha > 0.85) {
      alpha = THREE.MathUtils.clamp(1 - anyMat.transmission * 0.65, 0.22, 0.55);
      gMat.setAlphaMode('BLEND');
    } else if (mat.transparent || alpha < 0.995) {
      gMat.setAlphaMode('BLEND');
    } else {
      gMat.setAlphaMode('OPAQUE');
    }

    if (typeof anyMat.clearcoat === 'number' && anyMat.clearcoat > 0.05) {
      gMat.setExtras({
        clearcoat: anyMat.clearcoat,
        clearcoatRoughness: anyMat.clearcoatRoughness ?? 0.1,
      });
    }

    cache.set(mat, gMat);
  }

  gMat.setBaseColorFactor([r, g, b, alpha]);
  gMat.setRoughnessFactor(roughness);
  gMat.setMetallicFactor(metalness);
  gMat.setDoubleSided(doubleSided);

  return gMat;
}

/**
 * Grounds a procedural single-asset Three.js group cleanly onto its architectural pivot:
 * - floor / exterior-ground: centered on X/Z, bottom flush at Y=0
 * - wall-mounted: centered on X, bottom at Y=0, back flush at Z=0
 * - ceiling: centered on X/Z, top flush at Y=0
 */
export function applyArchitecturalPivotGrounding(
  group: THREE.Object3D,
  placement: PlacementType,
): THREE.Group {
  const wrapper = new THREE.Group();
  wrapper.name = group.name || 'MimarKatalogAsset';
  wrapper.add(group);
  wrapper.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(wrapper);
  if (!Number.isFinite(box.min.x) || !Number.isFinite(box.max.y)) {
    return wrapper;
  }

  const center = new THREE.Vector3();
  box.getCenter(center);

  if (placement === 'ceiling') {
    group.position.x -= center.x;
    group.position.y -= box.max.y;
    group.position.z -= center.z;
  } else if (placement === 'wall-mounted') {
    group.position.x -= center.x;
    group.position.y -= box.min.y;
    group.position.z -= box.min.z;
  } else {
    group.position.x -= center.x;
    group.position.y -= box.min.y;
    group.position.z -= center.z;
  }

  wrapper.updateMatrixWorld(true);
  return wrapper;
}

export async function threeObjectToGlbBuffer(
  sourceRoot: THREE.Object3D,
  options: ThreeToGlbOptions = {},
): Promise<Buffer> {
  const root = options.groundingPlacement
    ? applyArchitecturalPivotGrounding(sourceRoot, options.groundingPlacement)
    : sourceRoot;

  root.updateMatrixWorld(true);

  const doc = new Document();
  const buffer = doc.createBuffer('MimarKatalogBuffer');
  const scene = doc.createScene(options.sceneName || root.name || 'MimarKatalogScene');
  if (options.extras) {
    scene.setExtras({
      generator: 'MimarKatalog Three.js GLB Engine v2.0',
      units: 'meters',
      upAxis: 'Y',
      ...options.extras,
    });
  }

  const materialCache = new Map<THREE.Material, GltfMaterial>();
  const pendingBakes: PendingTextureBake[] = [];
  const skipDecals = options.skipContactShadowDecals ?? true;

  const visitObject = (obj: THREE.Object3D, parentNode: GltfNode | null) => {
    if (!obj.visible) return;
    if (obj instanceof THREE.Light || obj instanceof THREE.Camera) return;
    if (obj instanceof THREE.Mesh && skipDecals && isContactShadowDecal(obj.material)) {
      return;
    }

    const node = doc.createNode(obj.name || undefined);
    node.setTranslation([
      Number.isFinite(obj.position.x) ? obj.position.x : 0,
      Number.isFinite(obj.position.y) ? obj.position.y : 0,
      Number.isFinite(obj.position.z) ? obj.position.z : 0,
    ]);
    node.setRotation([
      Number.isFinite(obj.quaternion.x) ? obj.quaternion.x : 0,
      Number.isFinite(obj.quaternion.y) ? obj.quaternion.y : 0,
      Number.isFinite(obj.quaternion.z) ? obj.quaternion.z : 0,
      Number.isFinite(obj.quaternion.w) ? obj.quaternion.w : 1,
    ]);
    node.setScale([
      Number.isFinite(obj.scale.x) ? obj.scale.x : 1,
      Number.isFinite(obj.scale.y) ? obj.scale.y : 1,
      Number.isFinite(obj.scale.z) ? obj.scale.z : 1,
    ]);

    if (obj.userData && Object.keys(obj.userData).length > 0) {
      const safeExtras: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(obj.userData)) {
        if (
          typeof v === 'string' ||
          typeof v === 'number' ||
          typeof v === 'boolean' ||
          (v !== null && typeof v === 'object' && !Array.isArray(v))
        ) {
          try {
            JSON.stringify(v);
            safeExtras[k] = v;
          } catch {
            // Skip non-serializable userData values
          }
        }
      }
      if (Object.keys(safeExtras).length > 0) {
        node.setExtras(safeExtras);
      }
    }

    if (obj instanceof THREE.Mesh && obj.geometry) {
      const rawGeo = obj.geometry;
      const posAttr = rawGeo.getAttribute('position');
      if (posAttr && posAttr.count > 0) {
        const geo = rawGeo.getAttribute('normal') ? rawGeo : rawGeo.clone();
        if (!geo.getAttribute('normal')) {
          geo.computeVertexNormals();
        }

        const normAttr = geo.getAttribute('normal');
        const uvAttr = geo.getAttribute('uv');
        const idxAttr = geo.getIndex();
        const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
        const gltfMesh = doc.createMesh(obj.name || 'Mesh');

        let sharedPosAcc: Accessor | null = null;
        let sharedNormAcc: Accessor | null = null;
        let sharedUvAcc: Accessor | null = null;
        if (idxAttr) {
          sharedPosAcc = doc
            .createAccessor()
            .setType('VEC3')
            .setArray(
              posAttr instanceof THREE.BufferAttribute && posAttr.array instanceof Float32Array
                ? sanitizeFloat32Array(posAttr.array)
                : extractAttributeSlice(posAttr, 3),
            )
            .setBuffer(buffer);
          if (normAttr) {
            sharedNormAcc = doc
              .createAccessor()
              .setType('VEC3')
              .setArray(
                normAttr instanceof THREE.BufferAttribute && normAttr.array instanceof Float32Array
                  ? sanitizeFloat32Array(normAttr.array)
                  : extractAttributeSlice(normAttr, 3),
              )
              .setBuffer(buffer);
          }
          if (uvAttr) {
            sharedUvAcc = doc
              .createAccessor()
              .setType('VEC2')
              .setArray(
                uvAttr instanceof THREE.BufferAttribute && uvAttr.array instanceof Float32Array
                  ? sanitizeFloat32Array(uvAttr.array)
                  : extractAttributeSlice(uvAttr, 2),
              )
              .setBuffer(buffer);
          }
        }

        const buildPrimitiveFromRange = (
          start: number,
          count: number,
          materialIndex: number,
        ) => {
          if (count <= 0) return;
          const prim = doc.createPrimitive();
          const chosenMat = materials[materialIndex] ?? materials[0];
          prim.setMaterial(convertThreeMaterial(doc, chosenMat, materialCache, pendingBakes));

          if (idxAttr) {
            const end = Math.min(idxAttr.count, start + count);
            const sliceLen = Math.max(0, end - start);
            if (sliceLen < 3) return;

            const useUint32 = posAttr.count > 65535;
            const indexArray = useUint32 ? new Uint32Array(sliceLen) : new Uint16Array(sliceLen);
            for (let i = 0; i < sliceLen; i += 1) {
              indexArray[i] = idxAttr.getX(start + i);
            }
            const indexAcc = doc
              .createAccessor()
              .setType('SCALAR')
              .setArray(indexArray)
              .setBuffer(buffer);
            prim.setIndices(indexAcc);
            prim.setAttribute('POSITION', sharedPosAcc!);
            if (sharedNormAcc) prim.setAttribute('NORMAL', sharedNormAcc);
            if (sharedUvAcc) prim.setAttribute('TEXCOORD_0', sharedUvAcc);
          } else {
            const end = Math.min(posAttr.count, start + count);
            const sliceLen = Math.max(0, end - start);
            if (sliceLen < 3) return;

            const posAcc = doc
              .createAccessor()
              .setType('VEC3')
              .setArray(extractAttributeSlice(posAttr, 3, start, sliceLen))
              .setBuffer(buffer);
            prim.setAttribute('POSITION', posAcc);

            if (normAttr) {
              const normAcc = doc
                .createAccessor()
                .setType('VEC3')
                .setArray(extractAttributeSlice(normAttr, 3, start, sliceLen))
                .setBuffer(buffer);
              prim.setAttribute('NORMAL', normAcc);
            }
            if (uvAttr) {
              const uvAcc = doc
                .createAccessor()
                .setType('VEC2')
                .setArray(extractAttributeSlice(uvAttr, 2, start, sliceLen))
                .setBuffer(buffer);
              prim.setAttribute('TEXCOORD_0', uvAcc);
            }
          }

          gltfMesh.addPrimitive(prim);
        };

        const groups = geo.groups && geo.groups.length > 0 ? geo.groups : null;
        if (groups) {
          for (const grp of groups) {
            buildPrimitiveFromRange(grp.start, grp.count, grp.materialIndex ?? 0);
          }
        } else {
          const totalCount = idxAttr ? idxAttr.count : posAttr.count;
          buildPrimitiveFromRange(0, totalCount, 0);
        }

        if (gltfMesh.listPrimitives().length > 0) {
          node.setMesh(gltfMesh);
        }

        if (geo !== rawGeo) {
          geo.dispose();
        }
      }
    }

    if (parentNode) {
      parentNode.addChild(node);
    } else {
      scene.addChild(node);
    }

    for (const child of obj.children) {
      visitObject(child, node);
    }
  };

  visitObject(root, null);

  // Bake software-rasterized procedural CanvasTextures into real embedded PNG textures inside the .GLB
  if (pendingBakes.length > 0) {
    const texCache = new Map<SoftwareCanvasElement, GltfTexture>();
    for (const job of pendingBakes) {
      let gTex = texCache.get(job.canvas);
      if (!gTex) {
        try {
          const { width, height, data } = job.canvas.getPixels();
          const pngBuf = await sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), {
            raw: { width, height, channels: 4 },
          })
            .png({ compressionLevel: 6, palette: false })
            .toBuffer();
          gTex = doc
            .createTexture(job.threeTex.name || 'MK_ProceduralTex')
            .setMimeType('image/png')
            .setImage(new Uint8Array(pngBuf));
          texCache.set(job.canvas, gTex);
        } catch {
          // Graceful fallback: keep baseColorFactor if sharp fails
        }
      }
      if (gTex) {
        job.gMat.setBaseColorTexture(gTex);
      }
    }
  }

  const io = new NodeIO();
  const glbBytes = await io.writeBinary(doc);
  return Buffer.from(glbBytes.buffer, glbBytes.byteOffset, glbBytes.byteLength);
}

// ============================================================================
// 3. SPEC-COMPLIANT GLTF 2.0 JSON + EXTERNAL RESOURCES -> SINGLE BINARY .GLB
//    Used to pack all 130 Poly Haven .gltf models (+ .bin + PBR textures) into
//    100% self-contained single-file binary .GLB files with ZERO extension loss!
// ============================================================================

export async function packGltfJsonWithResourcesToGlb(
  gltfDocRaw: Record<string, unknown>,
  fetchResourceBytes: (uri: string) => Promise<{ bytes: Buffer; mimeType?: string }>,
): Promise<Buffer> {
  const gltf = JSON.parse(JSON.stringify(gltfDocRaw)) as {
    buffers?: Array<{ uri?: string; byteLength?: number }>;
    bufferViews?: Array<{
      buffer: number;
      byteOffset?: number;
      byteLength: number;
      byteStride?: number;
      target?: number;
      name?: string;
    }>;
    images?: Array<{
      uri?: string;
      mimeType?: string;
      bufferView?: number;
      name?: string;
    }>;
    [k: string]: unknown;
  };

  const buffers = gltf.buffers ?? [];
  const bufferViews = gltf.bufferViews ?? [];
  const images = gltf.images ?? [];

  // Download all external .bin buffers and images concurrently
  const [downloadedBins, downloadedImages] = await Promise.all([
    Promise.all(
      buffers.map(async (b) => {
        if (!b.uri) return Buffer.alloc(0);
        const { bytes } = await fetchResourceBytes(b.uri);
        return bytes;
      }),
    ),
    Promise.all(
      images.map(async (img) => {
        if (!img.uri) return null;
        return fetchResourceBytes(img.uri);
      }),
    ),
  ]);

  const chunks: Buffer[] = [];
  let cursor = 0;

  const appendPadded = (data: Buffer): { byteOffset: number; byteLength: number } => {
    const byteOffset = cursor;
    chunks.push(data);
    cursor += data.byteLength;
    const pad = (4 - (cursor % 4)) % 4;
    if (pad > 0) {
      chunks.push(Buffer.alloc(pad, 0));
      cursor += pad;
    }
    return { byteOffset, byteLength: data.byteLength };
  };

  // Place original binary buffers sequentially and remap bufferView offsets to buffer 0
  const bufferBaseOffsets: number[] = [];
  for (const bin of downloadedBins) {
    const { byteOffset } = appendPadded(bin);
    bufferBaseOffsets.push(byteOffset);
  }

  for (const bv of bufferViews) {
    const base = bufferBaseOffsets[bv.buffer] ?? 0;
    bv.buffer = 0;
    bv.byteOffset = base + (bv.byteOffset ?? 0);
  }

  // Embed every image into buffer 0 via a new bufferView and remove external URI
  for (let i = 0; i < images.length; i += 1) {
    const img = images[i];
    const downloaded = downloadedImages[i];
    if (!downloaded) continue;
    const { byteOffset, byteLength } = appendPadded(downloaded.bytes);
    const bvIndex = bufferViews.length;
    bufferViews.push({
      buffer: 0,
      byteOffset,
      byteLength,
    });
    const uriLower = (img.uri || '').toLowerCase();
    const detectedMime =
      img.mimeType ||
      downloaded.mimeType ||
      (uriLower.endsWith('.png')
        ? 'image/png'
        : uriLower.endsWith('.webp')
          ? 'image/webp'
          : 'image/jpeg');
    delete img.uri;
    img.mimeType = detectedMime;
    img.bufferView = bvIndex;
  }

  gltf.buffers = [{ byteLength: cursor }];
  gltf.bufferViews = bufferViews;
  if (images.length > 0) gltf.images = images;

  const binChunkData = Buffer.concat(chunks);
  const rawJsonBuf = Buffer.from(JSON.stringify(gltf), 'utf8');
  const jsonPad = (4 - (rawJsonBuf.byteLength % 4)) % 4;
  const jsonChunkData =
    jsonPad > 0 ? Buffer.concat([rawJsonBuf, Buffer.alloc(jsonPad, 0x20)]) : rawJsonBuf;

  const binPad = (4 - (binChunkData.byteLength % 4)) % 4;
  const binChunkPadded =
    binPad > 0 ? Buffer.concat([binChunkData, Buffer.alloc(binPad, 0x00)]) : binChunkData;

  const totalLength = 12 + 8 + jsonChunkData.byteLength + 8 + binChunkPadded.byteLength;
  const out = Buffer.alloc(totalLength);

  // GLB Header (12 bytes)
  out.write('glTF', 0, 4, 'ascii');
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(totalLength, 8);

  // JSON Chunk (8-byte header + data)
  let pos = 12;
  out.writeUInt32LE(jsonChunkData.byteLength, pos);
  out.writeUInt32LE(0x4e4f534a, pos + 4); // 'JSON'
  jsonChunkData.copy(out, pos + 8);
  pos += 8 + jsonChunkData.byteLength;

  // BIN Chunk (8-byte header + data)
  out.writeUInt32LE(binChunkPadded.byteLength, pos);
  out.writeUInt32LE(0x004e4942, pos + 4); // 'BIN\0'
  binChunkPadded.copy(out, pos + 8);

  return out;
}

// ============================================================================
// 4. PROCEDURAL & COMPOSED ROOM SERVER GLB CACHE + EXPORTER
// ============================================================================

const PROCEDURAL_GLB_CACHE_DIR = path.join(os.tmpdir(), 'mimarkatalog-three-glb-cache-v2');
const inFlightExports = new Map<string, Promise<Buffer>>();

async function ensureProceduralCacheDir() {
  await fs.mkdir(PROCEDURAL_GLB_CACHE_DIR, { recursive: true });
}

export interface ProceduralGlbExportOptions {
  finishId?: string;
  /** For composed_room assets: if true, omit external GLB placeholders so Three.js SDK hydrates real child GLBs */
  shellOnly?: boolean;
  /** Bypass disk cache (useful for tests) */
  bypassCache?: boolean;
}

export async function exportProceduralAssetToGlbBuffer(
  asset: ArchitecturalAsset,
  catalogById: ReadonlyMap<string, ArchitecturalAsset>,
  options: ProceduralGlbExportOptions = {},
): Promise<Buffer> {
  const finish: MaterialFinish =
    asset.finishes.find((f) => f.id === options.finishId) ??
    asset.finishes.find((f) => f.id === asset.defaultFinishId) ??
    asset.finishes[0];
  const pattern =
    asset.patterns.find((p) => p.id === asset.defaultPatternId) ?? asset.patterns[0];

  const isComposedRoom = asset.archetype === 'composed_room' && Boolean(asset.composedRoom);
  const modeKey = isComposedRoom ? (options.shellOnly ? 'shell' : 'full') : 'cad';
  const safeKey = `${asset.id}_${finish?.id ?? 'default'}_${modeKey}`.replace(/[^a-zA-Z0-9._-]/g, '_');
  const cachePath = path.join(PROCEDURAL_GLB_CACHE_DIR, `${safeKey}.glb`);

  if (!options.bypassCache) {
    try {
      return await fs.readFile(cachePath);
    } catch {
      // Cache miss — build below
    }

    const existingJob = inFlightExports.get(safeKey);
    if (existingJob) {
      return existingJob;
    }
  }

  const buildPromise = (async () => {
    const glbBuffer = await withHeadlessCanvasShim(async () => {
      if (isComposedRoom) {
        const built = await buildComposedRoomScene(asset, catalogById, finish, {
          isSoftwareGl: true,
          maxAnisotropy: 1,
          wireframe: false,
          pattern,
          externalMode: options.shellOnly ? 'skip' : 'anchors',
        });
        try {
          return await threeObjectToGlbBuffer(built.group, {
            sceneName: `MimarKatalog_Room_${asset.slug}`,
            skipContactShadowDecals: true,
            extras: {
              assetId: asset.id,
              name: asset.name,
              archetype: asset.archetype,
              dimensionsCm: asset.dimensionsCm,
              placement: asset.placement,
              composedRoom: true,
              shellOnly: Boolean(options.shellOnly),
              childCount: asset.composedRoom?.placements.length ?? 0,
            },
          });
        } finally {
          built.dispose();
        }
      }

      // CRITICAL: inRoomContext: true strips isolated studio demo backdrop walls behind wall-mounted
      // toilets, mirrors, vanities, and shower cabins so Three.js AI scenes get ONLY the exact 1:1 fixture!
      const built = buildArchitecturalAssetMesh(asset, finish, {
        isSoftwareGl: true,
        maxAnisotropy: 1,
        wireframe: false,
        pattern,
        inRoomContext: true,
      });
      try {
        return await threeObjectToGlbBuffer(built.group, {
          sceneName: `MimarKatalog_${asset.slug}`,
          groundingPlacement: asset.placement,
          skipContactShadowDecals: true,
          extras: {
            assetId: asset.id,
            name: asset.name,
            archetype: asset.archetype,
            dimensionsCm: asset.dimensionsCm,
            placement: asset.placement,
            finishId: finish?.id ?? asset.defaultFinishId,
          },
        });
      } finally {
        built.dispose();
      }
    });

    if (!options.bypassCache) {
      try {
        await ensureProceduralCacheDir();
        const tmpPath = `${cachePath}.${Date.now()}.tmp`;
        await fs.writeFile(tmpPath, glbBuffer);
        await fs.rename(tmpPath, cachePath);
      } catch {
        // Non-fatal cache write failure
      }
    }

    return glbBuffer;
  })();

  if (!options.bypassCache) {
    inFlightExports.set(safeKey, buildPromise);
    try {
      return await buildPromise;
    } finally {
      inFlightExports.delete(safeKey);
    }
  }

  return buildPromise;
}

export { buildAssetThreeJsMetadata } from './threeMetadata';
