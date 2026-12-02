/**
 * Phase 2 Overhaul: 100% torus-seamless architectural PBR procedural texture
 * synthesis for ALL remaining 23 archetypes (35 Turkish architectural materials):
 *
 * - Laminate & Parquet (3 archetypes, 12 materials):
 *   laminate_plank_4v (Çamsan, AGT, VarioClic, Floorpan, TerraClick),
 *   laminate_herringbone_macar (Vario, Krono/Kronotex), laminate_chevron_45 (Peli/Logoclic)
 * - Wood Slats & Wall Systems (6 archetypes, 9 materials):
 *   fluted_walnut_slat, exterior_wpc_slat, supramat_cabinet_panel,
 *   boiserie_wall_molding, boiserie_satin_lacquer, exterior_fugali_cladding
 * - Fabrics (2 archetypes, 2 materials):
 *   boucle_fabric, velvet_emerald_sheen
 * - Architectural Metals (6 archetypes, 6 materials):
 *   brushed_brass, satin_bronze, brushed_inox, gunmetal_pvd,
 *   powder_coat_black, corten_villa_steel
 * - Glass, Water, Clay & Lighting (6 archetypes, 6 materials):
 *   fluted_glass, smoked_mirror_bronze, low_e_arch_glass,
 *   pool_turquoise_water, terracotta_breeze_block, led_warm_cove_3000k
 *
 * Every function is pure, deterministic, seeded per material.id so sibling brands
 * never clone wood knots/grain, and guarantees exact torus periodicity:
 *   f(u, v) === f(u + 1, v) && f(u, v) === f(u, v + 1).
 */

import type { PbrMaterialAsset, ProceduralArchetype } from './pbrMaterialLibrary';
import {
  type PbrSample,
  type RgbTuple,
  clamp01,
  hash2,
  hexToRgb,
  lerp,
  materialSeed,
  mixRgb,
  periodicDomainWarp,
  periodicFbm,
  periodicNoise,
  periodicRidgedFbm,
  periodicVoronoi,
  scaleRgb,
  smoothstep,
} from './pbrNoiseMath';

export const PHASE2_OVERHAULED_ARCHETYPES: ReadonlySet<ProceduralArchetype> = new Set([
  // Laminate & Parquet (3)
  'laminate_plank_4v',
  'laminate_herringbone_macar',
  'laminate_chevron_45',
  // Wood Slats, Cabinetry, Boiserie & Facade (6)
  'fluted_walnut_slat',
  'exterior_wpc_slat',
  'supramat_cabinet_panel',
  'boiserie_wall_molding',
  'boiserie_satin_lacquer',
  'exterior_fugali_cladding',
  // Fabrics (2)
  'boucle_fabric',
  'velvet_emerald_sheen',
  // Architectural Metals (6)
  'brushed_brass',
  'satin_bronze',
  'brushed_inox',
  'gunmetal_pvd',
  'powder_coat_black',
  'corten_villa_steel',
  // Glass, Water, Terracotta & Lighting (6)
  'fluted_glass',
  'smoked_mirror_bronze',
  'low_e_arch_glass',
  'pool_turquoise_water',
  'terracotta_breeze_block',
  'led_warm_cove_3000k',
]);

export interface Phase2MaterialContext {
  arch: ProceduralArchetype;
  seed: number;
  c1: RgbTuple;
  c2: RgbTuple;
  c3: RgbTuple;
  baseRough: number;
  id: string;
}

export function createPhase2Context(material: PbrMaterialAsset): Phase2MaterialContext {
  return {
    arch: material.proceduralArchetype ?? 'brushed_brass',
    seed: materialSeed(material.id),
    c1: hexToRgb(material.baseHex),
    c2: hexToRgb(material.secondaryHex),
    c3: hexToRgb(material.accentHex ?? material.secondaryHex),
    baseRough: material.roughness,
    id: material.id,
  };
}

/**
 * Shared high-craftsmanship architectural oak / walnut wood grain evaluator
 * inside local plank coordinates (lx in [0, 1), ly in [0, 1)).
 * Produces authentic cathedral growth rings (early-wood vs thin crisp late-wood),
 * deflected-grain organic knots, open oak vessel pores, and subtle medullary rays.
 */
function evaluatePlankWoodGrain(
  lx: number,
  ly: number,
  pSeed: number,
  pRand: number,
  allowKnot: boolean,
  ringScale = 1.0,
): {
  grainMix: number;
  lateWood: number;
  pores: number;
  rays: number;
  knotCore: number;
  fiberRelief: number;
} {
  // Subtle organic plank-specific bow & phase so every board is unique
  const archCenter = 0.15 + hash2(pSeed, 11, pSeed + 3) * 0.7;
  const phase = hash2(pSeed, 23, pSeed + 7);
  const ringFreq = (3.4 + hash2(pSeed, 37, pSeed + 13) * 2.2) * ringScale;
  const archBow = 0.55 + hash2(pSeed, 53, pSeed + 19) * 0.65;

  // Optional organic knot with deflected growth rings around it
  let knotDeflect = 0;
  let knotCore = 0;
  if (allowKnot) {
    const kx = 0.16 + hash2(pSeed, 71, pSeed + 29) * 0.68;
    const ky = 0.24 + hash2(pSeed, 83, pSeed + 31) * 0.52;
    const dx = (lx - kx) * 5.0;
    const dy = (ly - ky) * 1.15;
    const kdSq = dx * dx + dy * dy;
    const kd = Math.sqrt(kdSq);
    if (kd < 0.55) {
      const signY = dy >= 0 ? 1 : -1;
      knotDeflect = Math.exp(-kdSq * 11.0) * 1.15 * signY;
      knotCore = smoothstep(0.145, 0.025, kd);
    }
  }

  // Smooth organic flow along plank length (lx) with gentle warp
  const flowWarp = (periodicFbm(lx, ly, 2, 4, 3, pSeed + 101) - 0.5) * 0.72;
  const fineWarp = (periodicNoise(lx, ly, 4, 16, pSeed + 137) - 0.5) * 0.16;

  // Cathedral parabolic arch along lx
  const archWave = Math.sin((lx + phase) * Math.PI * 2) * archBow;
  const ringCoord = (ly - archCenter) * ringFreq + archWave + flowWarp * 2.6 + fineWarp + knotDeflect;

  // Asymmetric early-wood (wide light) vs late-wood (narrow dark annual ring)
  const rawSin = 0.5 + 0.5 * Math.sin(ringCoord * Math.PI * 2);
  const lateWood = Math.pow(rawSin, 2.8);
  const softRings = 0.5 + 0.5 * Math.sin(ringCoord * Math.PI * 2 + 0.6);

  // Longitudinal wood fibers & crisp dark open oak/walnut vessel pores
  const fibers = periodicFbm(lx, ly, 2, 24, 3, pSeed + 173);
  const poreNoise = periodicNoise(lx, ly, 6, 84, pSeed + 211);
  const pores = smoothstep(0.73, 0.91, poreNoise);

  // Delicate transverse medullary rays (characteristically catches light on quarter-sawn oak)
  const rayNoise = periodicNoise(lx, ly, 22, 6, pSeed + 251);
  const rays = smoothstep(0.77, 0.93, rayNoise);

  const grainMix = clamp01(softRings * 0.38 + (1 - lateWood) * 0.24 + fibers * 0.38 - pores * 0.18);
  const fiberRelief = clamp01(0.54 + (fibers - 0.5) * 0.28 - lateWood * 0.12 - pores * 0.22 - knotCore * 0.24);

  return { grainMix, lateWood, pores, rays, knotCore, fiberRelief };
}

/**
 * Evaluates a single Phase-2 procedural PBR pixel at UV (u, v).
 * Strictly wraps (u, v) to [0, 1) and clamps RGB to [0, 255], bump/rough to [0, 1].
 */
export function evaluatePhase2Pixel(
  u: number,
  v: number,
  ctx: Phase2MaterialContext,
): PbrSample | null {
  const uW = u - Math.floor(u);
  const vW = v - Math.floor(v);
  const sample = evaluatePhase2PixelCore(uW, vW, ctx);
  if (!sample) return null;
  return {
    r: sample.r < 0 ? 0 : sample.r > 255 ? 255 : sample.r,
    g: sample.g < 0 ? 0 : sample.g > 255 ? 255 : sample.g,
    b: sample.b < 0 ? 0 : sample.b > 255 ? 255 : sample.b,
    bump: clamp01(sample.bump),
    rough: clamp01(sample.rough),
  };
}

const PLANK_STAGGER = [0.17, 0.53, 0.84, 0.31, 0.69, 0.06];

function evaluatePhase2PixelCore(
  u: number,
  v: number,
  ctx: Phase2MaterialContext,
): PbrSample | null {
  const { arch, seed, c1, c2, c3, baseRough } = ctx;

  // ============================================================================
  // 1. LAMINATE PLANK 4V (9 Turkish brands: Çamsan, AGT, VarioClic, Floorpan, TerraClick)
  // ============================================================================
  if (arch === 'laminate_plank_4v') {
    const rows = 6;
    const ry = v * rows;
    const rowIdx = Math.floor(ry) % rows;
    const ly = ry - Math.floor(ry);

    // Deterministic per-material stagger offset so sibling brands have distinct joints
    const staggerShift = (seed % 19) * 0.047;
    const stagger = (PLANK_STAGGER[rowIdx] + staggerShift) % 1;
    const uShifted = (u + stagger) % 1;
    const lx = uShifted;

    // 4V chamfered bevel micro-grooves (long edge + crisp butt-joint)
    const bevelY = Math.min(ly, 1 - ly);
    const bevelX = Math.min(lx, 1 - lx);
    const grooveY = bevelY < 0.038 ? 1 - bevelY / 0.038 : 0;
    const grooveX = bevelX < 0.01 ? 1 - bevelX / 0.01 : 0;
    const groove = Math.max(grooveY, grooveX);

    // Subtle raking catchlight along the upper chamfer edge of each plank
    const bevelCatchlight =
      (ly > 0.032 && ly < 0.062 ? (1 - Math.abs(ly - 0.047) / 0.015) * 0.045 : 0) +
      (lx > 0.008 && lx < 0.022 ? (1 - Math.abs(lx - 0.015) / 0.007) * 0.035 : 0);

    const pSeed = seed + rowIdx * 97 + 17;
    const pRand = hash2(rowIdx * 13 + seed, rowIdx + 5, seed + 41);
    const pWarm = (hash2(rowIdx * 7 + 3, seed, seed + 89) - 0.5) * 0.22;
    const hasKnot = pRand > 0.44;

    const wood = evaluatePlankWoodGrain(lx, ly, pSeed, pRand, hasKnot, 1.0);

    // Rich 3-stop natural wood palette (heartwood c2 -> body c1 -> sapwood highlight c3)
    const plankBody = mixRgb(c1, c3, clamp01(0.38 + pWarm));
    let col = mixRgb(c2, plankBody, wood.grainMix);
    // Crisp dark late-wood ring lines & open oak pores
    col = mixRgb(col, scaleRgb(c2, 0.74), wood.lateWood * 0.28 + wood.pores * 0.34);
    // Warm medullary ray glint
    col = mixRgb(col, scaleRgb(c3, 1.08), wood.rays * 0.14);
    // Organic pinched dark heartwood knot with subtle ring contrast
    col = mixRgb(col, scaleRgb(c2, 0.52), wood.knotCore * 0.72);
    // Authentic board-to-board tonal variation + subtle bevel catchlight
    const plankTone = 0.91 + pRand * 0.18 + bevelCatchlight;
    col = scaleRgb(col, plankTone);
    // Deep recessed 4V chamfer shadow groove
    const grooveDark = scaleRgb(c2, 0.38);
    col = mixRgb(col, grooveDark, smoothstep(0.05, 0.95, groove) * 0.86);

    const bump = clamp01(wood.fiberRelief - groove * 0.56);
    const rough = clamp01(
      baseRough +
        (pRand - 0.5) * 0.05 +
        wood.pores * 0.16 +
        wood.lateWood * 0.06 -
        wood.rays * 0.04 +
        groove * 0.36,
    );
    return { r: col[0], g: col[1], b: col[2], bump, rough };
  }

  // ============================================================================
  // 2. LAMINATE HERRINGBONE MACAR (4:1 interlocking 16x16 torus-seamless lattice)
  // ============================================================================
  if (arch === 'laminate_herringbone_macar') {
    const L = 4;
    const period = L * 2; // 8
    const S = period * 2; // 16
    const sx = u * S;
    const sy = v * S;
    const ix = Math.floor(sx);
    const iy = Math.floor(sy);
    const fx = sx - ix;
    const fy = sy - iy;
    const d = (((ix - iy) % period) + period) % period;
    const isHorizontal = d < L;

    let plankIdX: number;
    let plankIdY: number;
    let pu: number;
    let pv: number;
    if (isHorizontal) {
      plankIdX = (((ix - d) % S) + S) % S;
      plankIdY = ((iy % S) + S) % S;
      pu = (d + fx) / L;
      pv = fy;
    } else {
      const step = period - 1 - d;
      plankIdX = ((ix % S) + S) % S;
      plankIdY = (((iy - step) % S) + S) % S;
      pu = (step + fy) / L;
      pv = fx;
    }

    const edgeU = Math.min(pu, 1 - pu);
    const edgeV = Math.min(pv, 1 - pv);
    const groove = Math.max(
      edgeU < 0.018 ? 1 - edgeU / 0.018 : 0,
      edgeV < 0.06 ? 1 - edgeV / 0.06 : 0,
    );

    const pSeed = seed + plankIdX * 43 + plankIdY * 79 + (isHorizontal ? 13 : 0);
    const pRand = hash2(plankIdX * 7 + (isHorizontal ? 1 : 0), plankIdY * 11, seed + 61);
    const pWarm = (hash2(plankIdX + 5, plankIdY + 9, seed + 109) - 0.5) * 0.2;
    const hasKnot = pRand > 0.72;

    const wood = evaluatePlankWoodGrain(pu, pv, pSeed, pRand, hasKnot, 0.85);

    // Authentic herringbone chatoyancy (perpendicular oak fibers reflect studio light differently)
    const dirSheen = isHorizontal ? 1.045 : 0.945;
    const plankBody = mixRgb(c1, c3, clamp01(0.45 + pWarm));
    let col = mixRgb(c2, plankBody, wood.grainMix);
    col = mixRgb(col, scaleRgb(c2, 0.74), wood.lateWood * 0.25 + wood.pores * 0.3);
    col = mixRgb(col, scaleRgb(c3, 1.08), wood.rays * 0.12);
    col = mixRgb(col, scaleRgb(c2, 0.54), wood.knotCore * 0.65);
    col = scaleRgb(col, (0.89 + pRand * 0.21) * dirSheen);
    col = mixRgb(col, scaleRgb(c2, 0.36), smoothstep(0.05, 0.95, groove) * 0.86);

    const bump = clamp01(wood.fiberRelief - groove * 0.55);
    const rough = clamp01(
      baseRough + (isHorizontal ? -0.032 : 0.032) + wood.pores * 0.14 + groove * 0.35,
    );
    return { r: col[0], g: col[1], b: col[2], bump, rough };
  }

  // ============================================================================
  // 3. LAMINATE CHEVRON 45° (Fransız Balıksırtı — 100% wrapped 4-col × 8-row lattice)
  // ============================================================================
  if (arch === 'laminate_chevron_45') {
    const cols = 4;
    const rows = 8;
    const gx = u * cols;
    const colIdx = ((Math.floor(gx) % cols) + cols) % cols;
    const lx = gx - Math.floor(gx);
    const isRight = (colIdx & 1) === 1;
    const slant = isRight ? 1 - lx : lx;
    const ySlanted = v * rows + slant * 2.0;
    const rowIdx = ((Math.floor(ySlanted) % rows) + rows) % rows;
    const ly = ySlanted - Math.floor(ySlanted);

    const miterEdge = Math.min(lx, 1 - lx);
    const plankEdge = Math.min(ly, 1 - ly);
    const groove = Math.max(
      miterEdge < 0.024 ? 1 - miterEdge / 0.024 : 0,
      plankEdge < 0.052 ? 1 - plankEdge / 0.052 : 0,
    );

    const pSeed = seed + colIdx * 53 + rowIdx * 97 + (isRight ? 19 : 0);
    const pRand = hash2(colIdx * 13 + seed, rowIdx * 17, seed + 87);
    const pWarm = (hash2(colIdx + 3, rowIdx + 7, seed + 131) - 0.5) * 0.18;
    const hasKnot = pRand > 0.76;

    const wood = evaluatePlankWoodGrain(slant, ly, pSeed, pRand, hasKnot, 0.88);

    const wingSheen = isRight ? 1.048 : 0.942;
    const plankBody = mixRgb(c1, c3, clamp01(0.42 + pWarm));
    let col = mixRgb(c2, plankBody, wood.grainMix);
    col = mixRgb(col, scaleRgb(c2, 0.74), wood.lateWood * 0.24 + wood.pores * 0.28);
    col = mixRgb(col, scaleRgb(c3, 1.08), wood.rays * 0.12);
    col = mixRgb(col, scaleRgb(c2, 0.54), wood.knotCore * 0.65);
    col = scaleRgb(col, (0.90 + pRand * 0.19) * wingSheen);
    col = mixRgb(col, scaleRgb(c2, 0.38), smoothstep(0.05, 0.95, groove) * 0.86);

    const bump = clamp01(wood.fiberRelief - groove * 0.54);
    const rough = clamp01(
      baseRough + (isRight ? -0.028 : 0.028) + wood.pores * 0.14 + groove * 0.34,
    );
    return { r: col[0], g: col[1], b: col[2], bump, rough };
  }

  // ============================================================================
  // 4. FLUTED WALNUT / OAK ACOUSTIC SLAT WALL PANEL (2 materials)
  // ============================================================================
  if (arch === 'fluted_walnut_slat') {
    const slats = 8;
    const ux = u * slats;
    const slatIdx = Math.floor(ux) % slats;
    const lx = ux - Math.floor(ux);
    const slatFrac = 0.66;

    if (lx > slatFrac) {
      // Recessed black/anthracite PET acoustic felt with realistic fibrous weave + contact AO
      const gapT = (lx - slatFrac) / (1 - slatFrac);
      const feltDist = Math.min(gapT, 1 - gapT);
      const contactAo = 0.62 + 0.38 * smoothstep(0.0, 0.35, feltDist);
      const vorFelt = periodicVoronoi(u, v, 36, 36, seed + 17, 0.9);
      const fineFiber = periodicFbm(u, v, 48, 48, 2, seed + 53);
      const feltMix = clamp01((1 - vorFelt.f1) * 0.45 + fineFiber * 0.55);
      const col = scaleRgb(mixRgb(scaleRgb(c2, 0.72), scaleRgb(c2, 1.24), feltMix), contactAo);
      return {
        r: col[0],
        g: col[1],
        b: col[2],
        bump: 0.06 + feltMix * 0.09,
        rough: 0.94,
      };
    }

    // Individual vertical wooden batten (unique vertical walnut/oak grain per slat!)
    const sx = lx / slatFrac; // 0..1 across batten width
    const sSeed = seed + slatIdx * 67 + 23;
    const sRand = hash2(slatIdx, seed, seed + 11);

    // Swap axes (v along length, sx across width) for authentic vertical wood grain
    const wood = evaluatePlankWoodGrain(v, sx, sSeed, sRand, false, 0.92);

    // True 3D chamfered rectangular profile: sunlit left chamfer + shaded right wall
    const leftBevel = smoothstep(0.0, 0.09, sx);
    const rightBevel = smoothstep(1.0, 0.91, sx);
    const bevelProfile = Math.min(leftBevel, rightBevel);
    const leftCatchlight = sx > 0.03 && sx < 0.14 ? (1 - Math.abs(sx - 0.085) / 0.055) * 0.10 : 0;
    const rightShadow = sx > 0.84 ? (sx - 0.84) / 0.16 * 0.26 : 0;

    let col = mixRgb(scaleRgb(c1, 0.72), c3, wood.grainMix);
    col = mixRgb(col, scaleRgb(c1, 0.52), wood.lateWood * 0.32 + wood.pores * 0.28);
    col = scaleRgb(col, (0.93 + sRand * 0.14) * (1 + leftCatchlight - rightShadow));

    const bump = clamp01(0.45 + bevelProfile * 0.44 + (wood.fiberRelief - 0.5) * 0.16);
    const rough = clamp01(baseRough + (sRand - 0.5) * 0.05 + wood.pores * 0.12);
    return { r: col[0], g: col[1], b: col[2], bump, rough };
  }

  // ============================================================================
  // 5. EXTERIOR WPC COMPOSITE WOOD SLAT CLADDING
  // ============================================================================
  if (arch === 'exterior_wpc_slat') {
    const slats = 10;
    const ux = u * slats;
    const slatIdx = Math.floor(ux) % slats;
    const lx = ux - Math.floor(ux);
    const slatFrac = 0.72;

    if (lx > slatFrac) {
      // Dark ventilated aluminum shadow-gap sub-frame with contact AO
      const gapT = (lx - slatFrac) / (1 - slatFrac);
      const dist = Math.min(gapT, 1 - gapT);
      const ao = 0.56 + 0.44 * smoothstep(0.0, 0.38, dist);
      const micro = periodicNoise(u, v, 32, 32, seed + 71);
      const col = scaleRgb(mixRgb(scaleRgb(c2, 0.76), scaleRgb(c2, 1.15), micro), ao);
      return { r: col[0], g: col[1], b: col[2], bump: 0.05, rough: 0.88 };
    }

    const sx = lx / slatFrac;
    const sRand = hash2(slatIdx * 11, seed, seed + 29);
    // Co-extruded WPC: crisp vertical extruded striations + brushed wood-polymer texture
    const brushed = periodicFbm(u, v, 40, 4, 3, seed + 43 + slatIdx * 17);
    const fineStrip = periodicNoise(sx, v, 16, 48, seed + 83 + slatIdx * 13);
    const grain = clamp01(brushed * 0.65 + fineStrip * 0.35);

    const leftBevel = smoothstep(0.0, 0.1, sx);
    const rightBevel = smoothstep(1.0, 0.9, sx);
    const profile = Math.min(leftBevel, rightBevel);
    const leftHighlight = sx > 0.04 && sx < 0.15 ? 0.09 : 0;
    const rightShade = sx > 0.84 ? ((sx - 0.84) / 0.16) * 0.25 : 0;

    let col = mixRgb(scaleRgb(c1, 0.78), c3, grain);
    col = scaleRgb(col, (0.94 + sRand * 0.11) * (1 + leftHighlight - rightShade));

    return {
      r: col[0],
      g: col[1],
      b: col[2],
      bump: clamp01(0.42 + profile * 0.46 + (grain - 0.5) * 0.16),
      rough: clamp01(baseRough + (grain - 0.5) * 0.12),
    };
  }

  // ============================================================================
  // 6. SUPRAMAT CABINET PANEL (3 AGT Supramat colors: Kaşmir, Antrasit, Adaçayı)
  // ============================================================================
  if (arch === 'supramat_cabinet_panel') {
    const cols = 2;
    const ux = u * cols;
    const colIdx = Math.floor(ux) % cols;
    const lx = ux - Math.floor(ux);
    const ly = v;

    // Crisp 3mm modular kitchen/wardrobe door reveal gap
    const dX = Math.min(lx, 1 - lx);
    const dY = Math.min(ly, 1 - ly);
    const inReveal = dX < 0.011 || dY < 0.008;

    if (inReveal) {
      const gapCol = scaleRgb(c2, 0.38);
      return { r: gapCol[0], g: gapCol[1], b: gapCol[2], bump: 0.06, rough: 0.86 };
    }

    // Subtle 1.5mm CNC micro-bevel catchlight around door perimeter
    const topLeftLit =
      (lx < 0.028 ? (1 - (lx - 0.011) / 0.017) * 0.055 : 0) +
      (ly < 0.022 ? (1 - (ly - 0.008) / 0.014) * 0.05 : 0);
    const botRightShade =
      (lx > 0.972 ? ((lx - 0.972) / 0.017) * 0.08 : 0) +
      (ly > 0.978 ? ((ly - 0.978) / 0.014) * 0.075 : 0);

    // Silky anti-fingerprint matte acrylic lacquer micro-texture + soft studio luster sheen
    const sheenWave = 0.5 + 0.5 * Math.sin((u + v) * Math.PI * 2 + (seed % 7) * 0.7);
    const micro = periodicFbm(u, v, 24, 24, 3, seed + 31);
    const ultraFine = periodicNoise(u, v, 96, 96, seed + 67);
    const panelVar = colIdx === 0 ? 1.008 : 0.992;

    let col = mixRgb(c1, c3, micro * 0.16 + sheenWave * 0.08);
    col = mixRgb(col, c2, ultraFine * 0.05);
    col = scaleRgb(col, panelVar * (1 + topLeftLit - botRightShade));

    const edgeBevel = smoothstep(0.011, 0.026, dX) * smoothstep(0.008, 0.022, dY);
    const bump = clamp01(0.44 + edgeBevel * 0.14 + (micro - 0.5) * 0.03 + (ultraFine - 0.5) * 0.02);
    const rough = clamp01(baseRough + (micro - 0.5) * 0.045 - sheenWave * 0.02);
    return { r: col[0], g: col[1], b: col[2], bump, rough };
  }

  // ============================================================================
  // 7. BOISERIE WALL MOLDING (Double-nested classical polyurethane wall frame)
  // ============================================================================
  if (arch === 'boiserie_wall_molding') {
    const cols = 2;
    const lx = (u * cols) % 1;
    const ly = v;

    // Classical stepped ogee profile for outer frame + delicate inner bead frame
    const distRect = (x: number, y: number, x0: number, x1: number, y0: number, y1: number) => {
      const dx = Math.max(x0 - x, 0, x - x1);
      const dy = Math.max(y0 - y, 0, y - y1);
      const outside = Math.hypot(dx, dy);
      const inside = Math.min(x - x0, x1 - x, y - y0, y1 - y);
      return outside > 0 ? outside : -inside;
    };

    // Signed distance to outer frame centerline and inner frame centerline
    const sOuter = Math.abs(distRect(lx, ly, 0.105, 0.895, 0.08, 0.92));
    const sInner = Math.abs(distRect(lx, ly, 0.195, 0.805, 0.16, 0.84));

    // Stepped double-ridge ogee molding profile
    const outerProfile =
      sOuter < 0.036
        ? Math.cos((sOuter / 0.036) * Math.PI * 0.5) *
          (0.76 + 0.24 * Math.cos((sOuter / 0.036) * Math.PI * 3.0))
        : 0;
    const innerProfile =
      sInner < 0.021
        ? Math.cos((sInner / 0.021) * Math.PI * 0.5) *
          (0.8 + 0.2 * Math.cos((sInner / 0.021) * Math.PI * 2.0))
        : 0;
    const mold = Math.max(outerProfile, innerProfile);

    // Subtle matte paint roller stipple across plaster wall
    const roller = periodicFbm(u, v, 28, 28, 3, seed + 19);
    const fineStipple = periodicNoise(u, v, 96, 96, seed + 53);
    const paintTex = roller * 0.65 + fineStipple * 0.35;

    // Directional shadow & top-left highlight around moldings
    const outerShadow =
      lx > 0.13 && lx < 0.165 && ly > 0.09 && ly < 0.91
        ? 0.93
        : ly > 0.105 && ly < 0.135 && lx > 0.1 && lx < 0.9
          ? 0.935
          : lx > 0.92 && lx < 0.955 && ly > 0.08 && ly < 0.92
            ? 0.94
            : ly > 0.94 && ly < 0.968 && lx > 0.1 && lx < 0.9
              ? 0.945
              : 1.0;

    const isLit =
      (sOuter < 0.036 && (lx < 0.12 || ly < 0.095)) ||
      (sInner < 0.021 && (lx < 0.21 || ly < 0.175));
    const isShaded =
      (sOuter < 0.036 && (lx > 0.88 || ly > 0.905)) ||
      (sInner < 0.021 && (lx > 0.79 || ly > 0.825));

    const moldShade = mold > 0.05 ? (isLit ? 1.055 : isShaded ? 0.915 : 1.015) : outerShadow;

    let col = mixRgb(c1, c3, paintTex * 0.18 + mold * 0.16);
    col = mixRgb(col, c2, (1 - mold) * (1 - paintTex) * 0.08);
    col = scaleRgb(col, moldShade);

    const bump = clamp01(0.36 + mold * 0.58 + (paintTex - 0.5) * 0.06);
    const rough = clamp01(baseRough - mold * 0.09 + (paintTex - 0.5) * 0.04);
    return { r: col[0], g: col[1], b: col[2], bump, rough };
  }

  // ============================================================================
  // 8. BOISERIE SATIN LACQUER (Sprayed ultra-smooth architectural satin lacquer)
  // ============================================================================
  if (arch === 'boiserie_satin_lacquer') {
    const sheenSweep = 0.5 + 0.5 * Math.sin((u + v) * Math.PI * 2 + 0.8);
    const softBand = Math.pow(sheenSweep, 1.8);
    const cloud = periodicFbm(u, v, 5, 5, 3, seed + 13);
    const orangePeel = periodicFbm(u, v, 44, 44, 2, seed + 47);
    const fineSpray = periodicNoise(u, v, 128, 128, seed + 97);

    // Subtle satin-lacquer studio reflection sweep across sprayed eggshell surface
    let col = mixRgb(c2, c1, clamp01(0.32 + cloud * 0.34 + sheenSweep * 0.24));
    col = mixRgb(col, c3, clamp01(softBand * 0.36 + orangePeel * 0.14));
    const bump = clamp01(0.48 + (orangePeel - 0.5) * 0.065 + (fineSpray - 0.5) * 0.03);
    const rough = clamp01(baseRough + (orangePeel - 0.5) * 0.05 - softBand * 0.035);
    return { r: col[0], g: col[1], b: col[2], bump, rough };
  }

  // ============================================================================
  // 9. EXTERIOR FUGALI CLADDING (40cm V-grooved Turkish mineral silicone plaster)
  // ============================================================================
  if (arch === 'exterior_fugali_cladding') {
    const bands = 4;
    const by = v * bands;
    const bandIdx = Math.floor(by) % bands;
    const ly = by - Math.floor(by);

    // 45° architectural V-fuga channel: shaded top bevel, dark apex, sunlit bottom bevel
    const dEdge = Math.min(ly, 1 - ly);
    const fugaWidth = 0.052;
    const fuga = dEdge < fugaWidth ? 1 - dEdge / fugaWidth : 0;
    const isTopBevel = ly > 1 - fugaWidth;
    const isBotBevel = ly < fugaWidth;

    // Authentic 2mm mineral quartz grenli exterior silicone plaster
    const vorGrain = periodicVoronoi(u, v, 48, 48, seed + 37, 0.88);
    const mineral = periodicFbm(u, v, 24, 24, 3, seed + 71);
    const fineSand = periodicNoise(u, v, 128, 128, seed + 113);
    const weather = periodicFbm(u, v, 4, 4, 2, seed + 157);
    const plasterTex = clamp01((1 - vorGrain.f1) * 0.36 + mineral * 0.38 + fineSand * 0.26);

    const bandTone = 0.985 + hash2(bandIdx, seed, seed + 23) * 0.03;
    let col = mixRgb(c2, c1, 0.45 + plasterTex * 0.35 + weather * 0.12);
    col = mixRgb(col, c3, smoothstep(0.62, 0.92, plasterTex) * 0.28);
    col = scaleRgb(col, bandTone);

    // Realistic V-groove shading: top slope darkened, bottom slope catches sunlight
    if (fuga > 0) {
      const grooveCol = scaleRgb(c2, 0.56);
      if (isTopBevel) {
        col = mixRgb(col, grooveCol, fuga * 0.88);
      } else if (isBotBevel) {
        const litEdge = scaleRgb(c3, 1.05);
        col = mixRgb(col, litEdge, (1 - fuga) * 0.22);
        col = mixRgb(col, grooveCol, Math.pow(fuga, 1.4) * 0.72);
      }
    }

    const bump = clamp01(0.58 + (plasterTex - 0.5) * 0.32 - fuga * 0.52);
    const rough = clamp01(baseRough + (plasterTex - 0.5) * 0.1 + fuga * 0.08);
    return { r: col[0], g: col[1], b: col[2], bump, rough };
  }

  // ============================================================================
  // 10. BOUCLÉ FABRIC (Soft woven wool warp/weft + dense fuzzy teddy-yarn curls)
  // ============================================================================
  if (arch === 'boucle_fabric') {
    const warp = periodicDomainWarp(u, v, 8, 0.022, seed + 11);
    // Fine interlaced linen/wool base weave (28 strands/tile, alternating over-under)
    const strands = 28;
    const gx = warp.wu * strands;
    const gy = warp.wv * strands;
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    const fx = gx - ix;
    const fy = gy - iy;
    const isWarpTop = ((ix + iy) & 1) === 0;
    const warpYarn = Math.sin(fx * Math.PI) * (0.72 + 0.28 * Math.sin(fy * Math.PI));
    const weftYarn = Math.sin(fy * Math.PI) * (0.72 + 0.28 * Math.sin(fx * Math.PI));
    const weaveH = isWarpTop ? Math.max(warpYarn, weftYarn * 0.65) : Math.max(weftYarn, warpYarn * 0.65);

    // Dense soft curly bouclé yarn nubs/slubs (high-frequency rounded wool tufts, ZERO polygonal cracks!)
    const slubA = periodicVoronoi(warp.wu, warp.wv, 42, 42, seed + 31, 0.94);
    const slubB = periodicVoronoi(warp.wu + 0.19, warp.wv + 0.37, 68, 68, seed + 73, 0.9);
    const tuftA = smoothstep(0.66, 0.08, slubA.f1) * (0.45 + 0.55 * slubA.cellHash);
    const tuftB = smoothstep(0.62, 0.1, slubB.f1) * (0.4 + 0.6 * slubB.cellHash);
    const woolFuzz = periodicFbm(u, v, 48, 48, 3, seed + 109);
    const fineWool = periodicNoise(u, v, 128, 128, seed + 163);
    const macroCloud = periodicFbm(u, v, 6, 6, 2, seed + 197);

    const loopHeight = clamp01(
      weaveH * 0.34 + tuftA * 0.34 + tuftB * 0.2 + woolFuzz * 0.18 + (fineWool - 0.5) * 0.08,
    );

    // Soft creamy warm bouclé tonal layering (warm oat shadows -> cream body -> bright ivory wool tips)
    let col = mixRgb(c2, c1, clamp01(0.2 + loopHeight * 0.78));
    col = mixRgb(col, c3, Math.pow(loopHeight, 2.0) * 0.44 + macroCloud * 0.08);
    // Gentle soft depth inside yarn interstices (never dark stone cracks!)
    col = scaleRgb(col, 0.88 + loopHeight * 0.15);

    const bump = clamp01(loopHeight * 0.85 + fineWool * 0.15);
    const rough = clamp01(0.86 + (1 - loopHeight) * 0.12);
    return { r: col[0], g: col[1], b: col[2], bump, rough };
  }

  // ============================================================================
  // 11. VELVET EMERALD SHEEN (Organic crushed-velvet nap + silk pile micro-fibers)
  // ============================================================================
  if (arch === 'velvet_emerald_sheen') {
    const warp = periodicDomainWarp(u, v, 3, 0.14, seed + 17);
    const crush = periodicFbm(warp.wu, warp.wv, 4, 4, 3, seed + 53);
    const directionWave =
      0.5 + 0.5 * Math.sin((warp.wu * 2 + warp.wv) * Math.PI * 2 + crush * 2.2);
    const sheenField = clamp01(crush * 0.58 + directionWave * 0.42);
    const silkPile = periodicFbm(u, v, 32, 96, 2, seed + 97);

    // Deep lush emerald troughs -> velvety mid-tone -> luminous grazing silver-emerald sheen
    let col = mixRgb(c2, c1, smoothstep(0.18, 0.76, sheenField));
    col = mixRgb(col, c3, Math.pow(sheenField, 2.6) * 0.58 + silkPile * 0.08);
    const bump = clamp01(0.42 + silkPile * 0.28 + (sheenField - 0.5) * 0.14);
    const rough = clamp01(baseRough - Math.pow(sheenField, 2) * 0.16 + (silkPile - 0.5) * 0.06);
    return { r: col[0], g: col[1], b: col[2], bump, rough };
  }

  // ============================================================================
  // 12–15. ANISOTROPIC ARCHITECTURAL METALS (Brass, Satin Bronze, Inox, Gunmetal PVD)
  // ============================================================================
  if (
    arch === 'brushed_brass' ||
    arch === 'satin_bronze' ||
    arch === 'brushed_inox' ||
    arch === 'gunmetal_pvd'
  ) {
    // 100% strictly integer periodic anisotropic hairline brushing (ZERO horizontal seams!)
    const longBrush = periodicFbm(u, v, 2, 64, 3, seed + 19);
    const fineHairline = periodicNoise(u, v, 4, 160, seed + 61);
    const microScratch = periodicNoise(u, v, 1, 96, seed + 107);
    const anisotropicBand =
      0.5 + 0.5 * Math.sin((u + v) * Math.PI * 2 + (longBrush - 0.5) * 0.55);

    if (arch === 'satin_bronze') {
      // Aged satin bronze: brushed metal + warm organic patina clouding
      const patina = periodicFbm(u, v, 4, 4, 3, seed + 149);
      const brushMix = clamp01(longBrush * 0.45 + fineHairline * 0.35 + microScratch * 0.2);
      let col = mixRgb(c2, c1, 0.32 + brushMix * 0.48 + patina * 0.2);
      col = mixRgb(col, c3, Math.pow(anisotropicBand, 2.2) * 0.32 + brushMix * 0.12);
      return {
        r: col[0],
        g: col[1],
        b: col[2],
        bump: clamp01(0.44 + (brushMix - 0.5) * 0.22 + (patina - 0.5) * 0.08),
        rough: clamp01(baseRough + (brushMix - 0.5) * 0.12 + (patina - 0.5) * 0.08),
      };
    }

    if (arch === 'brushed_inox') {
      // Crisp 304 stainless steel: high-contrast fine horizontal hairline strokes
      const brushMix = clamp01(longBrush * 0.42 + fineHairline * 0.38 + microScratch * 0.2);
      let col = mixRgb(c2, c1, 0.28 + brushMix * 0.58);
      col = mixRgb(col, c3, Math.pow(anisotropicBand, 2.0) * 0.38 + smoothstep(0.68, 0.92, fineHairline) * 0.22);
      return {
        r: col[0],
        g: col[1],
        b: col[2],
        bump: clamp01(0.44 + (brushMix - 0.5) * 0.28),
        rough: clamp01(baseRough + (brushMix - 0.5) * 0.14 - anisotropicBand * 0.04),
      };
    }

    if (arch === 'gunmetal_pvd') {
      // Sleek dark titanium PVD: ultra-fine tight brushing + cool dark sheen
      const tightBrush = periodicNoise(u, v, 4, 192, seed + 89);
      const brushMix = clamp01(longBrush * 0.45 + tightBrush * 0.4 + microScratch * 0.15);
      let col = mixRgb(c2, c1, 0.34 + brushMix * 0.48);
      col = mixRgb(col, c3, Math.pow(anisotropicBand, 2.4) * 0.34);
      return {
        r: col[0],
        g: col[1],
        b: col[2],
        bump: clamp01(0.46 + (brushMix - 0.5) * 0.18),
        rough: clamp01(baseRough + (brushMix - 0.5) * 0.1),
      };
    }

    // brushed_brass: warm architectural brushed champagne/gold brass
    const brushMix = clamp01(longBrush * 0.46 + fineHairline * 0.34 + microScratch * 0.2);
    let col = mixRgb(c2, c1, 0.3 + brushMix * 0.52);
    col = mixRgb(col, c3, Math.pow(anisotropicBand, 2.0) * 0.36 + smoothstep(0.7, 0.94, fineHairline) * 0.14);
    return {
      r: col[0],
      g: col[1],
      b: col[2],
      bump: clamp01(0.44 + (brushMix - 0.5) * 0.24),
      rough: clamp01(baseRough + (brushMix - 0.5) * 0.12 - anisotropicBand * 0.03),
    };
  }

  // ============================================================================
  // 16. POWDER COAT BLACK RAL 9005 (Fine electrostatic pütürlü aluminum finish)
  // ============================================================================
  if (arch === 'powder_coat_black') {
    const vorPeel = periodicVoronoi(u, v, 48, 48, seed + 29, 0.9);
    const fineStipple = periodicFbm(u, v, 40, 40, 2, seed + 71);
    const microSpark = periodicNoise(u, v, 128, 128, seed + 131);
    const pebble = clamp01((1 - vorPeel.f1) * 0.48 + fineStipple * 0.34 + microSpark * 0.18);

    let col = mixRgb(c2, c1, pebble * 0.85);
    col = mixRgb(col, c3, smoothstep(0.68, 0.92, pebble) * 0.48);
    return {
      r: col[0],
      g: col[1],
      b: col[2],
      bump: clamp01(0.38 + pebble * 0.34),
      rough: clamp01(baseRough + (pebble - 0.5) * 0.14),
    };
  }

  // ============================================================================
  // 17. CORTEN VILLA STEEL (Vertical rainwater rust drips + mill-scale oxide patina)
  // ============================================================================
  if (arch === 'corten_villa_steel') {
    const warp = periodicDomainWarp(u, v, 4, 0.09, seed + 13);
    // Vertical rainwater rust drip streaks (stretched along v -> high freqX, low freqY!)
    const dripStreaks = periodicFbm(warp.wu, warp.wv, 10, 2, 4, seed + 47);
    const oxideBlooms = periodicFbm(u, v, 4, 4, 3, seed + 89);
    const pittedRust = periodicRidgedFbm(u, v, 16, 16, 3, seed + 137);
    const fineGrit = periodicNoise(u, v, 96, 96, seed + 191);

    const rustLevel = clamp01(oxideBlooms * 0.46 + dripStreaks * 0.42 + pittedRust * 0.12);
    // Dark residual mill-scale (c2) -> rich burnt Corten body (c1) -> bright orange-sienna rust blooms (c3)
    let col = mixRgb(c2, c1, smoothstep(0.18, 0.64, rustLevel));
    col = mixRgb(col, c3, smoothstep(0.52, 0.88, rustLevel) * 0.88);
    // Dark iron-oxide pitting pockets
    col = mixRgb(col, scaleRgb(c2, 0.72), smoothstep(0.68, 0.92, pittedRust) * 0.35);

    const bump = clamp01(0.3 + rustLevel * 0.38 + pittedRust * 0.22 + (fineGrit - 0.5) * 0.12);
    const rough = clamp01(baseRough - 0.16 + rustLevel * 0.28 + fineGrit * 0.06);
    return { r: col[0], g: col[1], b: col[2], bump, rough };
  }

  // ============================================================================
  // 18. FLUTED GLASS (16 optical concave/convex reeded architectural glass flutes)
  // ============================================================================
  if (arch === 'fluted_glass') {
    const flutes = 16;
    const fx = (u * flutes) % 1;
    // Cylindrical convex reed profile: sin(pi * fx) with crisp refractive trough edge
    const archH = Math.sin(fx * Math.PI);
    const fresnelRim = Math.pow(Math.abs(fx - 0.5) * 2, 2.4);
    const refractGlint = Math.exp(-Math.pow((fx - 0.3) * 6.5, 2));
    const frosted = periodicFbm(u, v, 24, 16, 2, seed + 41);

    // Cool translucent sea-glass interior + bright optical specular rib + dark groove edge
    let col = mixRgb(c2, c1, archH * 0.72 + 0.18);
    col = mixRgb(col, c3, refractGlint * 0.58 + fresnelRim * 0.22);
    col = scaleRgb(col, 0.78 + archH * 0.26);
    col = mixRgb(col, c3, frosted * 0.06);

    const bump = clamp01(0.08 + archH * 0.86 + (frosted - 0.5) * 0.04);
    const rough = clamp01(baseRough + (1 - archH) * 0.08 + (frosted - 0.5) * 0.03);
    return { r: col[0], g: col[1], b: col[2], bump, rough };
  }

  // ============================================================================
  // 19. SMOKED MIRROR BRONZE (100% seamless integer-period diagonal optical sweep)
  // ============================================================================
  if (arch === 'smoked_mirror_bronze') {
    const diag1 = 0.5 + 0.5 * Math.sin((u + v) * Math.PI * 2 + 0.4);
    const diag2 = 0.5 + 0.5 * Math.sin((u * 2 + v) * Math.PI * 2 + 1.9);
    const studioStrip = Math.pow(diag1, 3.6) * 0.48 + Math.pow(diag2, 6.0) * 0.22;
    const polishMicro = periodicNoise(u, v, 32, 32, seed + 17) * 0.015;

    let col = mixRgb(c2, c1, 0.42 + diag1 * 0.22);
    col = mixRgb(col, c3, clamp01(studioStrip + polishMicro));
    return { r: col[0], g: col[1], b: col[2], bump: 0.5 + polishMicro, rough: 0.035 };
  }

  // ============================================================================
  // 20. LOW-E ARCH GLASS (Architectural solar-control sky reflection sweep)
  // ============================================================================
  if (arch === 'low_e_arch_glass') {
    const skySweep = 0.5 + 0.5 * Math.sin((u + v) * Math.PI * 2 + 1.1);
    const skyGlint = 0.5 + 0.5 * Math.sin((u + v * 2) * Math.PI * 2 + 2.5);
    const reflection = Math.pow(skySweep, 2.4) * 0.42 + Math.pow(skyGlint, 5.0) * 0.24;
    const micro = periodicNoise(u, v, 24, 24, seed + 31) * 0.015;

    let col = mixRgb(c2, c1, 0.46 + skySweep * 0.24);
    col = mixRgb(col, c3, clamp01(reflection + micro));
    return { r: col[0], g: col[1], b: col[2], bump: 0.5 + micro, rough: 0.025 };
  }

  // ============================================================================
  // 21. POOL TURQUOISE WATER (Dual domain-warped Voronoi sunlight caustic webs!)
  // ============================================================================
  if (arch === 'pool_turquoise_water') {
    const warp = periodicDomainWarp(u, v, 3, 0.08, seed + 19);
    const vorA = periodicVoronoi(warp.wu, warp.wv, 6, 6, seed + 43, 0.88);
    const vorB = periodicVoronoi(warp.wu + 0.31, warp.wv + 0.47, 10, 10, seed + 89, 0.85);

    // Bright crisp sunlit caustic webs along Voronoi cell ridges (low edgeDist = bright ridge!)
    const causticA = Math.pow(1 - smoothstep(0.0, 0.24, vorA.edgeDist), 2.3);
    const causticB = Math.pow(1 - smoothstep(0.0, 0.22, vorB.edgeDist), 2.5);
    const caustic = clamp01(causticA * 0.72 + causticB * 0.52);

    // Smooth surface water swells for physical Cycles/EEVEE ripple bump
    const swell = periodicFbm(warp.wu, warp.wv, 4, 4, 3, seed + 127);
    const ripple = periodicFbm(u, v, 12, 12, 2, seed + 173);

    let col = mixRgb(c2, c1, clamp01(0.32 + swell * 0.58));
    col = mixRgb(col, c3, caustic * 0.85);
    // Sparkling peak highlight where both caustic webs intersect
    const sparkle = causticA * causticB;
    col = mixRgb(col, [235, 252, 255], sparkle * 0.65);

    const bump = clamp01(0.28 + swell * 0.44 + ripple * 0.24);
    return { r: col[0], g: col[1], b: col[2], bump, rough: 0.03 };
  }

  // ============================================================================
  // 22. TERRACOTTA BREEZE BLOCK / KILN CLAY TILE (Running-bond handcrafted clay)
  // ============================================================================
  if (arch === 'terracotta_breeze_block') {
    const cols = 4;
    const rows = 4; // even -> 0.5 running bond wraps seamlessly across v=0/1!
    const ry = v * rows;
    const rowIdx = Math.floor(ry) % rows;
    const ly = ry - Math.floor(ry);
    const ux = (u * cols + (rowIdx & 1) * 0.5) % cols;
    const colIdx = Math.floor(ux) % cols;
    const lx = ux - Math.floor(ux);

    // Organic hand-cut edge jitter
    const edgeJitter = (periodicNoise(u, v, 24, 24, seed + 11) - 0.5) * 0.012;
    const dEdge = Math.min(lx, 1 - lx, ly, 1 - ly) + edgeJitter;

    if (dEdge < 0.038) {
      // Sandy warm Mediterranean lime mortar
      const sand = periodicFbm(u, v, 48, 48, 2, seed + 37);
      const mortarBase: RgbTuple = [176, 162, 144];
      const col = scaleRgb(mortarBase, 0.86 + sand * 0.24);
      return { r: col[0], g: col[1], b: col[2], bump: 0.12 + sand * 0.08, rough: 0.93 };
    }

    const tileRand = hash2(colIdx * 11 + seed, rowIdx * 17, seed + 59);
    const kilnEdge = smoothstep(0.24, 0.04, dEdge);
    const clayBody = periodicFbm(u, v, 14, 14, 3, seed + 97);
    const grogSpeck = smoothstep(0.76, 0.93, periodicNoise(u, v, 96, 96, seed + 139));
    const bevel = smoothstep(0.038, 0.095, dEdge);

    let col = mixRgb(c2, c1, 0.35 + tileRand * 0.45 + (clayBody - 0.5) * 0.25);
    col = mixRgb(col, c3, smoothstep(0.45, 0.85, clayBody) * 0.35);
    // Warm kiln-fired edge scorching + mineral clay grog specks
    col = mixRgb(col, scaleRgb(c2, 0.72), kilnEdge * 0.26 + grogSpeck * 0.28);

    const bump = clamp01(0.32 + bevel * 0.4 + clayBody * 0.22 - grogSpeck * 0.14);
    const rough = clamp01(baseRough + (clayBody - 0.5) * 0.14 + grogSpeck * 0.08);
    return { r: col[0], g: col[1], b: col[2], bump, rough };
  }

  // ============================================================================
  // 23. LED WARM COVE 3000K (Linear opal-diffused architectural warm cove light)
  // ============================================================================
  if (arch === 'led_warm_cove_3000k') {
    const centerDist = Math.abs(v - 0.5) * 2; // 0 at center, 1 at v=0 & v=1 (symmetric -> seamless!)
    const coreGlow = Math.exp(-centerDist * centerDist * 4.8);
    const softHalo = Math.pow(Math.max(0, 1 - centerDist), 1.35);
    const diffuserMicro = periodicNoise(u, v, 48, 48, seed + 23);

    // Warm 3000K amber-gold cove edge -> rich warm white -> luminous opal LED core
    let col = mixRgb(c2, c1, softHalo);
    col = mixRgb(col, c3, clamp01(coreGlow * 0.92 + (diffuserMicro - 0.5) * 0.03));
    return {
      r: col[0],
      g: col[1],
      b: col[2],
      bump: 0.48 + coreGlow * 0.08 + (diffuserMicro - 0.5) * 0.03,
      rough: clamp01(0.14 + (1 - coreGlow) * 0.16),
    };
  }

  return null;
}
