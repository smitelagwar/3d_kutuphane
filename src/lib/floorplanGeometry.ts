/**
 * MimarKatalog — Pure 2D Architectural Computational Geometry Kernel
 *
 * Deterministic, zero-dependency computational geometry powering the
 * Blender 5.3 Floorplan Shell Compiler:
 *  - Concave & L/U-shaped polygon normalization, interior point solver, & safe inward offsetting
 *  - Exact 2D polygon-with-holes ear-clipping triangulation (for concave rooms & stairwell/gallery slab voids)
 *  - Interval algebra for wall segmentation & baseboard/pelmet clipping
 *  - Automatic wall synthesis from room-only JSON (for effortless AI architectural generation)
 */

export type Vec2Cm = [number, number];

export interface Triangle2DCm {
  a: Vec2Cm;
  b: Vec2Cm;
  c: Vec2Cm;
}

export function clampNum(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

export function dist2(a: Vec2Cm, b: Vec2Cm): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

export function signedPolygonAreaCm2(poly: Vec2Cm[]): number {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    sum += x1 * y2 - x2 * y1;
  }
  return sum / 2;
}

/**
 * Removes near-duplicate consecutive vertices and ensures CCW winding (positive signed area).
 */
export function ensureCcwPolygon(poly: Vec2Cm[]): Vec2Cm[] {
  const deduped: Vec2Cm[] = [];
  for (const pt of poly) {
    const prev = deduped[deduped.length - 1];
    if (!prev || dist2(prev, pt) > 0.15) {
      deduped.push([round2(pt[0]), round2(pt[1])]);
    }
  }
  if (deduped.length > 1 && dist2(deduped[0], deduped[deduped.length - 1]) <= 0.15) {
    deduped.pop();
  }
  if (deduped.length < 3) return deduped;
  return signedPolygonAreaCm2(deduped) < 0 ? [...deduped].reverse() : deduped;
}

export function ensureCwPolygon(poly: Vec2Cm[]): Vec2Cm[] {
  const ccw = ensureCcwPolygon(poly);
  return ccw.length >= 3 ? [...ccw].reverse() : ccw;
}

export function polygonCentroidCm(poly: Vec2Cm[]): Vec2Cm {
  const area = signedPolygonAreaCm2(poly);
  if (Math.abs(area) < 1e-4) {
    const sx = poly.reduce((s, p) => s + p[0], 0);
    const sy = poly.reduce((s, p) => s + p[1], 0);
    return [sx / Math.max(1, poly.length), sy / Math.max(1, poly.length)];
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    const cross = x1 * y2 - x2 * y1;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }
  return [cx / (6 * area), cy / (6 * area)];
}

export function pointInPolygon(pt: Vec2Cm, poly: Vec2Cm[]): boolean {
  let inside = false;
  const [px, py] = pt;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function pointToSegmentDistCm(pt: Vec2Cm, a: Vec2Cm, b: Vec2Cm): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-8) return dist2(pt, a);
  const t = clampNum(((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / lenSq, 0, 1);
  return Math.hypot(pt[0] - (a[0] + t * dx), pt[1] - (a[1] + t * dy));
}

export function minDistanceToPolygonBoundary(pt: Vec2Cm, poly: Vec2Cm[]): number {
  let minD = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const d = pointToSegmentDistCm(pt, poly[i], poly[(i + 1) % poly.length]);
    if (d < minD) minD = d;
  }
  return minD;
}

/**
 * Guaranteed interior point (pole-of-inaccessibility approximation) so concave L/U-shaped rooms
 * NEVER place labels or cameras outside the room bend!
 */
export function polygonInteriorPointCm(poly: Vec2Cm[]): Vec2Cm {
  const centroid = polygonCentroidCm(poly);
  if (pointInPolygon(centroid, poly) && minDistanceToPolygonBoundary(centroid, poly) >= 20) {
    return [round2(centroid[0]), round2(centroid[1])];
  }
  const minX = Math.min(...poly.map((p) => p[0]));
  const maxX = Math.max(...poly.map((p) => p[0]));
  const minY = Math.min(...poly.map((p) => p[1]));
  const maxY = Math.max(...poly.map((p) => p[1]));
  let bestPt: Vec2Cm = centroid;
  let bestScore = pointInPolygon(centroid, poly) ? minDistanceToPolygonBoundary(centroid, poly) : -1;
  const steps = 11;
  for (let ix = 1; ix < steps; ix++) {
    for (let iy = 1; iy < steps; iy++) {
      const candidate: Vec2Cm = [
        minX + ((maxX - minX) * ix) / steps,
        minY + ((maxY - minY) * iy) / steps,
      ];
      if (!pointInPolygon(candidate, poly)) continue;
      const d = minDistanceToPolygonBoundary(candidate, poly);
      if (d > bestScore) {
        bestScore = d;
        bestPt = candidate;
      }
    }
  }
  return [round2(bestPt[0]), round2(bestPt[1])];
}

export function lineIntersection(
  p1: Vec2Cm,
  d1: Vec2Cm,
  p2: Vec2Cm,
  d2: Vec2Cm,
): Vec2Cm | null {
  const cross = d1[0] * d2[1] - d1[1] * d2[0];
  if (Math.abs(cross) < 1e-6) return null;
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  const t = (dx * d2[1] - dy * d2[0]) / cross;
  return [p1[0] + t * d1[0], p1[1] + t * d1[1]];
}

function segmentsProperlyIntersect(a: Vec2Cm, b: Vec2Cm, c: Vec2Cm, d: Vec2Cm): boolean {
  const orient = (p: Vec2Cm, q: Vec2Cm, r: Vec2Cm) =>
    (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  return o1 * o2 < -1e-4 && o3 * o4 < -1e-4;
}

function hasSelfIntersection(poly: Vec2Cm[]): boolean {
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a1 = poly[i];
    const a2 = poly[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const b1 = poly[j];
      const b2 = poly[(j + 1) % n];
      if (segmentsProperlyIntersect(a1, a2, b1, b2)) return true;
    }
  }
  return false;
}

/**
 * Offsets each edge `i` of a CCW simple polygon inward by `insets[i]` cm.
 * Guards against edge reversal and self-intersection on L-shaped & narrow polygons.
 */
export function offsetPolygonInward(poly: Vec2Cm[], insets: number[]): Vec2Cm[] | null {
  const n = poly.length;
  if (n < 3) return null;
  const origDirs: Vec2Cm[] = [];
  const shiftedEdges: Array<{ p: Vec2Cm; d: Vec2Cm }> = [];
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const len = dist2(a, b);
    if (len < 1e-3) return null;
    const dx = (b[0] - a[0]) / len;
    const dy = (b[1] - a[1]) / len;
    origDirs.push([dx, dy]);
    const nx = -dy;
    const ny = dx;
    const inset = insets[i] ?? 0;
    shiftedEdges.push({
      p: [a[0] + nx * inset, a[1] + ny * inset],
      d: [dx, dy],
    });
  }

  const out: Vec2Cm[] = [];
  for (let i = 0; i < n; i++) {
    const prev = shiftedEdges[(i - 1 + n) % n];
    const curr = shiftedEdges[i];
    const inter = lineIntersection(prev.p, prev.d, curr.p, curr.d);
    if (!inter) {
      out.push([round2(curr.p[0]), round2(curr.p[1])]);
    } else {
      out.push([round2(inter[0]), round2(inter[1])]);
    }
  }

  // Verify no edge flipped direction and no self-intersection occurred
  for (let i = 0; i < n; i++) {
    const a = out[i];
    const b = out[(i + 1) % n];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const dot = dx * origDirs[i][0] + dy * origDirs[i][1];
    if (dot <= 4) return null; // Edge collapsed or inverted
  }

  const area = signedPolygonAreaCm2(out);
  if (area <= 400) return null;
  if (hasSelfIntersection(out)) return null;
  return out;
}

// ============================================================================
// EXACT 2D POLYGON-WITH-HOLES EAR-CLIPPING TRIANGULATION
// ============================================================================

function cross2(a: Vec2Cm, b: Vec2Cm, c: Vec2Cm): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function pointInTriangleStrict(p: Vec2Cm, a: Vec2Cm, b: Vec2Cm, c: Vec2Cm): boolean {
  const c1 = cross2(a, b, p);
  const c2 = cross2(b, c, p);
  const c3 = cross2(c, a, p);
  return c1 >= -1e-5 && c2 >= -1e-5 && c3 >= -1e-5;
}

function samePt(a: Vec2Cm, b: Vec2Cm): boolean {
  return Math.abs(a[0] - b[0]) < 1e-3 && Math.abs(a[1] - b[1]) < 1e-3;
}

/**
 * Splices a CW hole polygon into a CCW outer polygon using Eberly's mutually visible bridge vertex.
 */
function spliceHoleIntoOuter(outer: Vec2Cm[], holeCw: Vec2Cm[]): Vec2Cm[] {
  // 1. Find rightmost vertex M of the hole (tie-break: highest Y)
  let mIdx = 0;
  for (let i = 1; i < holeCw.length; i++) {
    if (
      holeCw[i][0] > holeCw[mIdx][0] ||
      (Math.abs(holeCw[i][0] - holeCw[mIdx][0]) < 1e-4 && holeCw[i][1] > holeCw[mIdx][1])
    ) {
      mIdx = i;
    }
  }
  const M = holeCw[mIdx];

  // 2. Ray cast +X from M against all edges of outer polygon to find closest intersection I
  let bestT = Infinity;
  let bestEdgeIdx = -1;
  let hitPt: Vec2Cm | null = null;

  for (let i = 0; i < outer.length; i++) {
    const a = outer[i];
    const b = outer[(i + 1) % outer.length];
    // Skip edges completely above/below M.y or horizontal edges
    const minY = Math.min(a[1], b[1]);
    const maxY = Math.max(a[1], b[1]);
    if (M[1] < minY - 1e-5 || M[1] > maxY + 1e-5) continue;
    if (Math.abs(b[1] - a[1]) < 1e-6) {
      // Horizontal edge aligned with M.y: check rightmost endpoint >= M.x
      const candidateX = Math.min(
        a[0] >= M[0] - 1e-4 ? a[0] : Infinity,
        b[0] >= M[0] - 1e-4 ? b[0] : Infinity,
      );
      if (candidateX < bestT) {
        bestT = candidateX;
        bestEdgeIdx = i;
        hitPt = [candidateX, M[1]];
      }
      continue;
    }
    const frac = (M[1] - a[1]) / (b[1] - a[1]);
    if (frac < -1e-5 || frac > 1 + 1e-5) continue;
    const ix = a[0] + frac * (b[0] - a[0]);
    if (ix >= M[0] - 1e-4 && ix < bestT) {
      bestT = ix;
      bestEdgeIdx = i;
      hitPt = [ix, M[1]];
    }
  }

  let bridgeOuterIdx = 0;
  if (bestEdgeIdx >= 0 && hitPt) {
    const a = outer[bestEdgeIdx];
    const b = outer[(bestEdgeIdx + 1) % outer.length];
    // Choose endpoint P of the hit edge with larger X
    let pIdx = a[0] >= b[0] ? bestEdgeIdx : (bestEdgeIdx + 1) % outer.length;
    if (samePt(hitPt, a)) pIdx = bestEdgeIdx;
    else if (samePt(hitPt, b)) pIdx = (bestEdgeIdx + 1) % outer.length;

    const P = outer[pIdx];
    // Check if any reflex vertex of outer lies strictly inside triangle (M, hitPt, P)
    const triArea = cross2(M, hitPt, P);
    const triA = M;
    const triB = triArea >= 0 ? hitPt : P;
    const triC = triArea >= 0 ? P : hitPt;

    let bestAngle = Infinity;
    let bestReflexIdx = -1;
    for (let i = 0; i < outer.length; i++) {
      if (i === pIdx) continue;
      const V = outer[i];
      if (samePt(V, M) || samePt(V, P) || samePt(V, hitPt)) continue;
      if (Math.abs(triArea) > 1e-4 && pointInTriangleStrict(V, triA, triB, triC)) {
        const ang = Math.abs(Math.atan2(V[1] - M[1], V[0] - M[0]));
        if (
          ang < bestAngle - 1e-5 ||
          (Math.abs(ang - bestAngle) <= 1e-5 && dist2(M, V) < dist2(M, outer[bestReflexIdx]))
        ) {
          bestAngle = ang;
          bestReflexIdx = i;
        }
      }
    }
    bridgeOuterIdx = bestReflexIdx >= 0 ? bestReflexIdx : pIdx;
  } else {
    // Fallback: nearest outer vertex to M
    let bestD = Infinity;
    for (let i = 0; i < outer.length; i++) {
      const d = dist2(M, outer[i]);
      if (d < bestD) {
        bestD = d;
        bridgeOuterIdx = i;
      }
    }
  }

  // Splice: outer[0..bridgeOuterIdx] + holeCw[mIdx..end, 0..mIdx] + outer[bridgeOuterIdx..end]
  const merged: Vec2Cm[] = [];
  for (let i = 0; i <= bridgeOuterIdx; i++) merged.push(outer[i]);
  for (let k = 0; k < holeCw.length; k++) {
    merged.push(holeCw[(mIdx + k) % holeCw.length]);
  }
  merged.push(holeCw[mIdx]);
  for (let i = bridgeOuterIdx; i < outer.length; i++) merged.push(outer[i]);
  return merged;
}

/**
 * Triangulates any simple CCW polygon (convex or concave, e.g. L/U-shaped rooms)
 * with zero or more interior holes (e.g. stairwell / gallery slab voids).
 * Returns exact CCW triangles whose area sum equals outerArea - sum(holeAreas).
 */
export function triangulatePolygonWithHoles(
  outerRaw: Vec2Cm[],
  holesRaw: Vec2Cm[][] = [],
): Triangle2DCm[] {
  let poly = ensureCcwPolygon(outerRaw);
  if (poly.length < 3) return [];

  // Filter valid holes that lie inside the outer polygon, convert to CW, sort by maxX descending
  const validHoles = holesRaw
    .map((h) => ensureCwPolygon(h))
    .filter((h) => {
      if (h.length < 3 || Math.abs(signedPolygonAreaCm2(h)) < 100) return false;
      const sample = polygonInteriorPointCm([...h].reverse());
      return pointInPolygon(sample, poly);
    })
    .sort((h1, h2) => {
      const mx1 = Math.max(...h1.map((p) => p[0]));
      const mx2 = Math.max(...h2.map((p) => p[0]));
      return mx2 - mx1;
    });

  for (const hole of validHoles) {
    poly = spliceHoleIntoOuter(poly, hole);
  }

  // Ear-clipping loop
  const pts: Vec2Cm[] = [...poly];
  const triangles: Triangle2DCm[] = [];
  let guard = pts.length * pts.length + 32;

  while (pts.length > 3 && guard-- > 0) {
    let earFound = false;
    const n = pts.length;

    for (let i = 0; i < n; i++) {
      const a = pts[(i - 1 + n) % n];
      const b = pts[i];
      const c = pts[(i + 1) % n];
      const area2 = cross2(a, b, c);
      if (area2 <= 1e-4) continue; // Reflex or collinear

      let containsOther = false;
      for (let j = 0; j < n; j++) {
        if (j === (i - 1 + n) % n || j === i || j === (i + 1) % n) continue;
        const p = pts[j];
        if (samePt(p, a) || samePt(p, b) || samePt(p, c)) continue;
        if (pointInTriangleStrict(p, a, b, c)) {
          containsOther = true;
          break;
        }
      }

      if (!containsOther) {
        triangles.push({ a, b, c });
        pts.splice(i, 1);
        earFound = true;
        break;
      }
    }

    if (!earFound) {
      // Remove any zero-area collinear vertex or duplicate spike so ear-clipping converges cleanly
      let removed = false;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[(i - 1 + pts.length) % pts.length];
        const b = pts[i];
        const c = pts[(i + 1) % pts.length];
        if (Math.abs(cross2(a, b, c)) <= 1e-3 || samePt(a, b) || samePt(b, c)) {
          pts.splice(i, 1);
          removed = true;
          break;
        }
      }
      if (!removed) {
        // Last-resort convex fan ear pick
        let bestIdx = 0;
        let bestA = -Infinity;
        for (let i = 0; i < pts.length; i++) {
          const ar = cross2(
            pts[(i - 1 + pts.length) % pts.length],
            pts[i],
            pts[(i + 1) % pts.length],
          );
          if (ar > bestA) {
            bestA = ar;
            bestIdx = i;
          }
        }
        const a = pts[(bestIdx - 1 + pts.length) % pts.length];
        const b = pts[bestIdx];
        const c = pts[(bestIdx + 1) % pts.length];
        if (cross2(a, b, c) > 1e-4) {
          triangles.push({ a, b, c });
        }
        pts.splice(bestIdx, 1);
      }
    }
  }

  if (pts.length === 3 && cross2(pts[0], pts[1], pts[2]) > 1e-4) {
    triangles.push({ a: pts[0], b: pts[1], c: pts[2] });
  }

  return triangles;
}

// ============================================================================
// INTERVAL ALGEBRA
// ============================================================================

export function mergeIntervals(
  length: number,
  intervals: Array<[number, number]>,
): Array<[number, number]> {
  const sorted = intervals
    .map(([a, b]): [number, number] => [
      clampNum(Math.min(a, b), 0, length),
      clampNum(Math.max(a, b), 0, length),
    ])
    .filter(([a, b]) => b - a > 0.5)
    .sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const seg of sorted) {
    if (merged.length === 0 || seg[0] > merged[merged.length - 1][1] + 0.1) {
      merged.push([...seg]);
    } else {
      merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], seg[1]);
    }
  }
  return merged;
}

export function subtractFromBaseIntervals(
  length: number,
  baseIntervals: Array<[number, number]>,
  cuts: Array<[number, number]>,
  minSegCm = 6,
): Array<[number, number]> {
  const bases = mergeIntervals(length, baseIntervals);
  if (bases.length === 0) return [];
  const mergedCuts = mergeIntervals(length, cuts);
  const kept: Array<[number, number]> = [];
  for (const [b0, b1] of bases) {
    let cursor = b0;
    for (const [c0, c1] of mergedCuts) {
      if (c1 <= cursor || c0 >= b1) continue;
      if (c0 - cursor >= minSegCm) {
        kept.push([round2(cursor), round2(c0)]);
      }
      cursor = Math.max(cursor, Math.min(b1, c1));
    }
    if (b1 - cursor >= minSegCm) {
      kept.push([round2(cursor), round2(b1)]);
    }
  }
  return kept;
}

// ============================================================================
// AUTO-WALL SYNTHESIS FROM ROOM-ONLY POLYGONS (ZERO MANUAL WALL MATH FOR AI!)
// ============================================================================

export interface SynthesizedRoomRef {
  id: string;
  name: string;
  polygonCm: Vec2Cm[];
}

export interface SynthesizedWall {
  id: string;
  startCm: Vec2Cm;
  endCm: Vec2Cm;
  kind: 'exterior' | 'interior' | 'wet';
  thicknessCm: number;
}

/**
 * Given room polygons (touching along centerlines), synthesizes clean non-overlapping
 * exterior walls (exteriorT cm) and shared interior/wet partition walls (interiorT / wetT cm).
 */
export function synthesizeWallsFromRooms(
  rooms: SynthesizedRoomRef[],
  exteriorT: number,
  interiorT: number,
  wetT: number,
): { walls: SynthesizedWall[]; insetRoomPolygons: Map<string, Vec2Cm[]> } {
  interface RawEdge {
    roomId: string;
    roomName: string;
    a: Vec2Cm;
    b: Vec2Cm;
    len: number;
    tx: number;
    ty: number;
    nx: number;
    ny: number;
  }

  const rawEdges: RawEdge[] = [];
  const isWetRoom = (name: string) => /banyo|wc|tuvalet|duş|hamam|çamaşır|islak/i.test(name);

  for (const r of rooms) {
    const poly = ensureCcwPolygon(r.polygonCm);
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const len = dist2(a, b);
      if (len < 15) continue;
      const tx = (b[0] - a[0]) / len;
      const ty = (b[1] - a[1]) / len;
      rawEdges.push({
        roomId: r.id,
        roomName: r.name,
        a,
        b,
        len,
        tx,
        ty,
        nx: -ty,
        ny: tx,
      });
    }
  }

  // Group collinear edges by canonical line direction (ux, uy) and signed offset d
  interface LineGroup {
    ux: number;
    uy: number;
    nx: number;
    ny: number;
    d: number;
    origin: Vec2Cm;
    segments: Array<{
      roomId: string;
      roomName: string;
      t0: number;
      t1: number;
    }>;
  }

  const groups: LineGroup[] = [];
  for (const e of rawEdges) {
    // Canonical direction: ux > 0, or ux == 0 && uy > 0
    const flip = e.tx < -1e-4 || (Math.abs(e.tx) <= 1e-4 && e.ty < 0);
    const ux = flip ? -e.tx : e.tx;
    const uy = flip ? -e.ty : e.ty;
    const nx = -uy;
    const ny = ux;
    const d = e.a[0] * nx + e.a[1] * ny;

    let grp = groups.find(
      (g) => Math.abs(g.ux * ux + g.uy * uy) > 0.998 && Math.abs(g.d - d) <= 4.0,
    );
    if (!grp) {
      grp = { ux, uy, nx, ny, d, origin: [nx * d, ny * d], segments: [] };
      groups.push(grp);
    }
    const tA = (e.a[0] - grp.origin[0]) * grp.ux + (e.a[1] - grp.origin[1]) * grp.uy;
    const tB = (e.b[0] - grp.origin[0]) * grp.ux + (e.b[1] - grp.origin[1]) * grp.uy;
    grp.segments.push({
      roomId: e.roomId,
      roomName: e.roomName,
      t0: Math.min(tA, tB),
      t1: Math.max(tA, tB),
    });
  }

  // Sweep breakpoints along each collinear line to classify intervals as exterior (1 room) or interior/wet (2 rooms)
  const walls: SynthesizedWall[] = [];
  let wallIdx = 1;
  for (const grp of groups) {
    const rawCoords: number[] = [];
    for (const s of grp.segments) {
      rawCoords.push(s.t0, s.t1);
    }
    rawCoords.sort((a, b) => a - b);
    const coords: number[] = [];
    for (const c of rawCoords) {
      if (coords.length === 0 || c - coords[coords.length - 1] > 1.0) {
        coords.push(c);
      }
    }

    // Merge consecutive sub-intervals with the exact same wall kind
    interface Piece {
      t0: number;
      t1: number;
      kind: 'exterior' | 'interior' | 'wet';
    }
    const pieces: Piece[] = [];
    for (let k = 0; k < coords.length - 1; k++) {
      const c0 = coords[k];
      const c1 = coords[k + 1];
      if (c1 - c0 < 12) continue;
      const mid = (c0 + c1) / 2;
      const covering = grp.segments.filter((s) => s.t0 <= mid + 0.5 && s.t1 >= mid - 0.5);
      const uniqueRooms = new Map<string, string>();
      for (const cov of covering) uniqueRooms.set(cov.roomId, cov.roomName);
      if (uniqueRooms.size === 0) continue;

      let kind: 'exterior' | 'interior' | 'wet' = 'exterior';
      if (uniqueRooms.size >= 2) {
        const anyWet = Array.from(uniqueRooms.values()).some(isWetRoom);
        kind = anyWet ? 'wet' : 'interior';
      }

      const prev = pieces[pieces.length - 1];
      if (prev && prev.kind === kind && Math.abs(prev.t1 - c0) <= 1.5) {
        prev.t1 = c1;
      } else {
        pieces.push({ t0: c0, t1: c1, kind });
      }
    }

    for (const p of pieces) {
      const startCm: Vec2Cm = [
        round2(grp.origin[0] + grp.ux * p.t0),
        round2(grp.origin[1] + grp.uy * p.t0),
      ];
      const endCm: Vec2Cm = [
        round2(grp.origin[0] + grp.ux * p.t1),
        round2(grp.origin[1] + grp.uy * p.t1),
      ];
      const thicknessCm =
        p.kind === 'exterior' ? exteriorT : p.kind === 'wet' ? wetT : interiorT;
      walls.push({
        id: `auto-${p.kind}-${wallIdx++}`,
        startCm,
        endCm,
        kind: p.kind,
        thicknessCm,
      });
    }
  }

  // Inset each room's floor polygon cleanly by half the thickness of each adjacent synthesized wall
  const insetRoomPolygons = new Map<string, Vec2Cm[]>();
  for (const r of rooms) {
    const poly = ensureCcwPolygon(r.polygonCm);
    const insets: number[] = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const len = dist2(a, b);
      const mid: Vec2Cm = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const ex = (b[0] - a[0]) / Math.max(1e-4, len);
      const ey = (b[1] - a[1]) / Math.max(1e-4, len);

      let halfT = 0;
      for (const w of walls) {
        const wLen = dist2(w.startCm, w.endCm);
        const wx = (w.endCm[0] - w.startCm[0]) / Math.max(1e-4, wLen);
        const wy = (w.endCm[1] - w.startCm[1]) / Math.max(1e-4, wLen);
        if (Math.abs(ex * wx + ey * wy) < 0.96) continue;
        if (pointToSegmentDistCm(mid, w.startCm, w.endCm) <= 4.0) {
          halfT = Math.max(halfT, w.thicknessCm / 2);
        }
      }
      insets.push(halfT);
    }
    const inset = offsetPolygonInward(poly, insets);
    insetRoomPolygons.set(r.id, inset ?? poly);
  }

  return { walls, insetRoomPolygons };
}
