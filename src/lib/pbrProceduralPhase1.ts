import type { PbrMaterialAsset, ProceduralArchetype } from './pbrMaterialLibrary';
import {
  clamp01,
  hash2,
  hexToRgb,
  lerp,
  materialSeed,
  mixRgb,
  periodicDomainWarp,
  periodicFbm,
  periodicHexGrid,
  periodicNoise,
  periodicRidgedFbm,
  periodicVoronoi,
  scaleRgb,
  smoothstep,
  type PbrSample,
  type RgbTuple,
} from './pbrNoiseMath';

/**
 * Phase 1 Overhauled Archetypes: ALL 28 Stone, Marble, Travertine, Onyx, Granite,
 * Engineered Quartz, Ceramic, Rectified Porcelain, Terrazzo, Çini, Zellige & Mosaic engines.
 *
 * Every single evaluator is:
 *  - 100% mathematically seamless on the [0,1)^2 torus
 *  - Uniquely seeded per material.id (zero cloned vein patterns between sibling products)
 *  - Physically calibrated in Albedo, Height/Bump, and PBR Roughness
 */
export const PHASE1_OVERHAULED_ARCHETYPES: ReadonlySet<ProceduralArchetype> = new Set([
  // Stone, Marble, Travertine, Onyx, Granite & Quartz (14)
  'calacatta_viola',
  'turkish_breccia_marble',
  'turkish_lightning_marble',
  'turkish_cloudy_marble',
  'afyon_sugar_marble',
  'emperador_dark_marble',
  'mugla_lilac_marble',
  'hamam_marmara_stripe',
  'vein_cut_travertine',
  'turkish_banded_travertine',
  'fluted_stone_panel',
  'turkish_backlit_onyx',
  'turkish_crystalline_granite',
  'engineered_quartz_slab',
  'marble_bookmatch_vein',
  // Ceramics, Rectified Porcelain, Terrazzo, Çini, Zellige & Mosaics (13)
  'porcelain_rectified_marble',
  'porcelain_rectified_stone',
  'porcelain_wood_plank_20x120',
  'zellige_tile',
  'ceramic_handcrafted_10x30',
  'ceramic_metro_beveled',
  'ceramic_kitkat_fluted',
  'ceramic_3d_fluted_wall',
  'ceramic_hexagon_tile',
  'turkish_iznik_cini',
  'turkish_alacati_karo',
  'porcelain_terrazzo_venetian',
  'pebble_mosaic_r11',
  'pool_mosaic_glass',
]);

export interface Phase1MaterialContext {
  arch: ProceduralArchetype;
  c1: RgbTuple;
  c2: RgbTuple;
  c3: RgbTuple;
  baseRough: number;
  seed: number;
  tileW: number;
  tileH: number;
  isDarkBase: boolean;
}

export function createPhase1Context(material: PbrMaterialAsset): Phase1MaterialContext {
  const c1 = hexToRgb(material.baseHex);
  const c2 = hexToRgb(material.secondaryHex);
  const c3 = hexToRgb(material.accentHex ?? material.secondaryHex);
  const lum1 = (c1[0] * 0.299 + c1[1] * 0.587 + c1[2] * 0.114) / 255;
  return {
    arch: material.proceduralArchetype ?? 'turkish_cloudy_marble',
    c1,
    c2,
    c3,
    baseRough: material.roughness,
    seed: materialSeed(material.id),
    tileW: material.tileSizeCm.width,
    tileH: material.tileSizeCm.height,
    isDarkBase: lum1 < 0.36,
  };
}

/** Shared high-realism organic marble veining evaluator (100% torus-seamless). */
function evalOrganicMarble(
  u: number,
  v: number,
  c1: RgbTuple,
  c2: RgbTuple,
  c3: RgbTuple,
  baseRough: number,
  seed: number,
  opts: {
    warpFreq: number;
    warpStrength: number;
    primaryFreq: number;
    veinPower: number;
    fineFreq: number;
    cloudStrength: number;
    veinDarken?: number;
  },
): PbrSample {
  const { wu, wv } = periodicDomainWarp(u, v, opts.warpFreq, opts.warpStrength, seed);

  // Subtle translucent mineral matrix clouding
  const bgCloud = periodicFbm(wu, wv, opts.warpFreq + 1, opts.warpFreq + 1, 4, seed + 17);
  const microGrain = periodicNoise(u, v, 48, 48, seed + 211);

  // Primary bold organic vein network (ridged multifractal, NOT sine grid)
  const ridge1 = periodicRidgedFbm(wu, wv, opts.primaryFreq, opts.primaryFreq, 5, seed + 41, 0.56);
  const primaryVein = Math.pow(smoothstep(0.42, 0.96, ridge1), opts.veinPower);
  const veinHalo = Math.pow(smoothstep(0.28, 0.88, ridge1), 1.9) * 0.48;

  // Delicate branching capillary micro-veins
  const ridge2 = periodicRidgedFbm(
    wu + 0.19,
    wv + 0.31,
    opts.fineFreq,
    opts.fineFreq,
    4,
    seed + 89,
    0.52,
  );
  const fineVein = Math.pow(smoothstep(0.56, 0.97, ridge2), opts.veinPower + 1.4) * 0.78;

  const baseTone = mixRgb(c1, c3, clamp01(bgCloud * opts.cloudStrength + veinHalo));
  const totalVein = clamp01(Math.max(primaryVein, fineVein));
  let col = mixRgb(baseTone, c2, totalVein * (opts.veinDarken ?? 0.92));

  // Subtle crystalline mineral micro-variation
  const crystal = (microGrain - 0.5) * 7.5;
  col = [col[0] + crystal, col[1] + crystal, col[2] + crystal];

  const bump = clamp01(0.56 - primaryVein * 0.16 - fineVein * 0.08 + (microGrain - 0.5) * 0.05);
  const rough = clamp01(baseRough + primaryVein * 0.11 + fineVein * 0.06 + (bgCloud - 0.5) * 0.04);

  return { r: col[0], g: col[1], b: col[2], bump, rough };
}

/**
 * Evaluates a single (u, v) pixel in [0,1)^2 for any Phase-1 overhauled archetype.
 * Guarantees strictly clamped RGB [0..255], bump [0..1], and roughness [0..1].
 * Returns null if the archetype belongs to Phase 2 (handled by pbrProceduralCanvas.ts).
 */
export function evaluatePhase1Pixel(
  u: number,
  v: number,
  ctx: Phase1MaterialContext,
): PbrSample | null {
  const uW = u - Math.floor(u);
  const vW = v - Math.floor(v);
  const s = evaluatePhase1PixelRaw(uW, vW, ctx);
  if (!s) return null;
  return {
    r: s.r < 0 ? 0 : s.r > 255 ? 255 : s.r,
    g: s.g < 0 ? 0 : s.g > 255 ? 255 : s.g,
    b: s.b < 0 ? 0 : s.b > 255 ? 255 : s.b,
    bump: s.bump < 0 ? 0 : s.bump > 1 ? 1 : s.bump,
    rough: s.rough < 0 ? 0 : s.rough > 1 ? 1 : s.rough,
  };
}

function evaluatePhase1PixelRaw(
  u: number,
  v: number,
  ctx: Phase1MaterialContext,
): PbrSample | null {
  const { arch, c1, c2, c3, baseRough, seed, tileW, tileH, isDarkBase } = ctx;

  if (!PHASE1_OVERHAULED_ARCHETYPES.has(arch)) {
    return null;
  }

  // =========================================================================
  // 1. CALACATTA VIOLA — Sweeping Burgundy Mineral Rivers + Organic Ivory Clasts
  // =========================================================================
  if (arch === 'calacatta_viola') {
    const { wu, wv } = periodicDomainWarp(u, v, 3, 0.28, seed);
    // Diagonal geological flow (strictly integer-periodic on torus!)
    const diagU = wu + wv;
    const diagV = wv - wu;
    const shearRiver = periodicRidgedFbm(diagU, diagV, 2, 3, 4, seed + 19, 0.56);
    const branchVein = periodicRidgedFbm(wu + 0.19, wv + 0.37, 4, 4, 4, seed + 61, 0.54);
    const clastZone = periodicFbm(wu, wv, 3, 3, 3, seed + 101);
    const vor = periodicVoronoi(wu * 2, wv * 2, 4, 4, seed + 137, 0.9);

    // Organic rounded ivory boulders framed by variable-width wine-burgundy mineral rivers
    const riverBand = Math.pow(smoothstep(0.36, 0.92, shearRiver), 2.1);
    const brecciaNet =
      (1.0 - smoothstep(0.02, 0.22, vor.edgeDist + (clastZone - 0.5) * 0.16)) *
      smoothstep(0.32, 0.68, clastZone) *
      0.85;
    const fineCrack = Math.pow(smoothstep(0.56, 0.96, branchVein), 3.6) * 0.72;
    const softHalo = Math.pow(smoothstep(0.22, 0.82, shearRiver), 1.5) * 0.42;

    const clastInternal = periodicFbm(wu, wv, 6, 6, 3, seed + 167);
    const clastCol = mixRgb(c1, c3, clamp01(clastInternal * 0.28 + softHalo * 0.55));
    const veinMix = clamp01(Math.max(riverBand * 0.95, brecciaNet, fineCrack));
    const veinCore = mixRgb(c3, c2, smoothstep(0.25, 0.82, veinMix));
    const col = mixRgb(clastCol, scaleRgb(veinCore, 0.92), veinMix);

    const micro = periodicNoise(u, v, 48, 48, seed + 211);
    return {
      r: col[0] + (micro - 0.5) * 5,
      g: col[1] + (micro - 0.5) * 5,
      b: col[2] + (micro - 0.5) * 5,
      bump: clamp01(0.58 - veinMix * 0.2 + (clastInternal - 0.5) * 0.06),
      rough: clamp01(baseRough + veinMix * 0.15 + (micro - 0.5) * 0.03),
    };
  }

  // =========================================================================
  // 2. TURKISH BRECCIA MARBLE (Elazığ Vişne, Afyon Violet, Uşak Yeşil)
  //    Authentic diagonal shear calcite veins + mineral clouds + masked breccia
  //    (Zero uniform Voronoi honeycomb cells!)
  // =========================================================================
  if (arch === 'turkish_breccia_marble') {
    const { wu, wv } = periodicDomainWarp(u, v, 3, 0.32, seed);
    // Diagonal shear coordinates (u+v, v-u are exact integer torus transforms!)
    const diagU = wu + wv;
    const diagV = wv - wu;

    // Dramatic sweeping primary calcite veins that pinch and swell organically
    const ridgeMain = periodicRidgedFbm(diagU, diagV, 2, 3, 4, seed + 23, 0.57);
    const ridgeFork = periodicRidgedFbm(wu + 0.21, wv + 0.37, 5, 5, 4, seed + 71, 0.54);
    const swellMask = periodicFbm(wu, wv, 3, 3, 3, seed + 113);
    const cloudDepth = periodicFbm(diagU, diagV, 3, 6, 4, seed + 157);
    const innerGrain = periodicFbm(u, v, 12, 12, 3, seed + 193);

    // Variable-thickness main calcite rivers + feathery secondary fractures + mineral halo
    const mainWidth = lerp(0.58, 0.42, swellMask);
    const primaryVein = Math.pow(smoothstep(mainWidth, 0.96, ridgeMain), 2.5);
    const secondaryVein = Math.pow(smoothstep(0.62, 0.97, ridgeFork), 3.6) * 0.78;
    const wispyCloud = Math.pow(smoothstep(0.32, 0.85, ridgeMain), 1.9) * 0.48;

    // Subtle localized breccia shadow/highlight pockets (NOT uniform outlines!)
    const pocketShade = 0.84 + cloudDepth * 0.34;
    const rockBase = mixRgb(
      scaleRgb(c1, pocketShade),
      c3,
      clamp01(innerGrain * 0.26 + wispyCloud * 0.72),
    );

    const veinStrength = clamp01(Math.max(primaryVein * 0.96, secondaryVein));
    const calciteCol = mixRgb(c3, c2, smoothstep(0.2, 0.78, veinStrength));
    const col = mixRgb(rockBase, calciteCol, veinStrength);

    const micro = periodicNoise(u, v, 56, 56, seed + 227);
    return {
      r: col[0] + (micro - 0.5) * 6,
      g: col[1] + (micro - 0.5) * 6,
      b: col[2] + (micro - 0.5) * 6,
      bump: clamp01(0.56 - veinStrength * 0.16 + (innerGrain - 0.5) * 0.08),
      rough: clamp01(baseRough + veinStrength * 0.12 + (cloudDepth - 0.5) * 0.05),
    };
  }

  // =========================================================================
  // 3. TURKISH LIGHTNING MARBLE (Toros Siyahı, Kaplan Postu)
  //    Iconic sweeping high-contrast diagonal lightning veins + forked capillaries
  // =========================================================================
  if (arch === 'turkish_lightning_marble') {
    const { wu, wv } = periodicDomainWarp(u, v, 3, 0.3, seed);
    const diagU = wu + wv;
    const diagV = wv - wu;

    const ridgeMain = periodicRidgedFbm(diagU, diagV, 2, 3, 4, seed + 37, 0.58);
    const ridgeFork = periodicRidgedFbm(wu + 0.29, wv + 0.13, 5, 5, 4, seed + 83, 0.55);
    const mineralCloud = periodicFbm(diagU, diagV, 3, 5, 3, seed + 131);

    // Bold, unmistakable diagonal calcite lightning bolts + sharp forked secondary cracks
    const bolt1 = Math.pow(smoothstep(0.46, 0.94, ridgeMain), 2.7);
    const bolt2 = Math.pow(smoothstep(0.56, 0.96, ridgeFork), 3.6) * 0.78;
    const smokyHalo = Math.pow(smoothstep(0.28, 0.84, ridgeMain), 2.0) * 0.38;

    const matrix = mixRgb(c1, c3, clamp01(mineralCloud * 0.24 + smokyHalo));
    const boltMix = clamp01(Math.max(bolt1, bolt2));
    const boltColor = mixRgb(c3, c2, smoothstep(0.18, 0.72, boltMix));
    const col = mixRgb(matrix, boltColor, boltMix * 0.96);

    const micro = periodicNoise(u, v, 56, 56, seed + 233);
    return {
      r: col[0] + (micro - 0.5) * 5,
      g: col[1] + (micro - 0.5) * 5,
      b: col[2] + (micro - 0.5) * 5,
      bump: clamp01(0.55 - boltMix * 0.16 + (mineralCloud - 0.5) * 0.05),
      rough: clamp01(baseRough + boltMix * 0.12 + (micro - 0.5) * 0.03),
    };
  }

  // =========================================================================
  // 4. TURKISH CLOUDY MARBLE (Burdur Bej, Tundra Grey, Muğla Beyaz, Bilecik)
  //    Pure flowing sedimentary marble clouds + delicate organic stylolite veins
  //    (Zero Voronoi cell polygons!)
  // =========================================================================
  if (arch === 'turkish_cloudy_marble') {
    const { wu, wv } = periodicDomainWarp(u, v, 3, 0.28, seed);
    const diagU = wu + wv;
    const diagV = wv - wu;

    const cloudMacro = periodicFbm(wu, wv, 3, 3, 4, seed + 29);
    const cloudFlow = periodicFbm(diagU, diagV, 4, 7, 4, seed + 67);
    const cloudFine = periodicFbm(wu + 0.17, wv + 0.43, 10, 10, 3, seed + 109);
    const stylolite = periodicRidgedFbm(diagU + 0.11, diagV + 0.23, 3, 5, 4, seed + 151, 0.55);
    const fineVeinNoise = periodicRidgedFbm(wu + 0.31, wv + 0.13, 6, 6, 3, seed + 197, 0.52);

    const primaryVein = Math.pow(smoothstep(0.54, 0.96, stylolite), 3.4) * 0.72;
    const capillary = Math.pow(smoothstep(0.64, 0.97, fineVeinNoise), 4.4) * 0.46;
    const veinMix = clamp01(Math.max(primaryVein, capillary));

    const cloudField = smoothstep(0.26, 0.8, cloudMacro * 0.5 + cloudFlow * 0.35 + cloudFine * 0.15);
    const matrix = mixRgb(c1, c3, clamp01(cloudField * 0.74));
    const col = mixRgb(matrix, c2, veinMix * 0.85);

    const micro = periodicNoise(u, v, 64, 64, seed + 241);
    return {
      r: col[0] + (micro - 0.5) * 6,
      g: col[1] + (micro - 0.5) * 6,
      b: col[2] + (micro - 0.5) * 6,
      bump: clamp01(0.54 - veinMix * 0.12 + (cloudFine - 0.5) * 0.07),
      rough: clamp01(baseRough + (cloudFine - 0.5) * 0.08 + veinMix * 0.07),
    };
  }

  // =========================================================================
  // 5. AFYON SUGAR, EMPERADOR DARK, MUĞLA LILAC
  // =========================================================================
  if (arch === 'afyon_sugar_marble') {
    const base = evalOrganicMarble(u, v, c1, c2, c3, baseRough, seed, {
      warpFreq: 3,
      warpStrength: 0.26,
      primaryFreq: 3,
      veinPower: 4.0,
      fineFreq: 6,
      cloudStrength: 0.32,
      veinDarken: 0.72,
    });
    const sugar = periodicNoise(u, v, 48, 48, seed + 199);
    const glint = (sugar - 0.5) * 10;
    return {
      r: base.r + glint,
      g: base.g + glint,
      b: base.b + glint,
      bump: clamp01(base.bump + (sugar - 0.5) * 0.05),
      rough: clamp01(base.rough + (sugar - 0.5) * 0.05),
    };
  }

  if (arch === 'emperador_dark_marble') {
    const { wu, wv } = periodicDomainWarp(u, v, 3, 0.3, seed);
    const diagU = wu + wv;
    const diagV = wv - wu;
    const webMain = periodicRidgedFbm(diagU, diagV, 4, 5, 4, seed + 47, 0.58);
    const webFine = periodicRidgedFbm(wu + 0.19, wv + 0.37, 8, 8, 4, seed + 93, 0.54);
    const cloud = periodicFbm(wu, wv, 4, 4, 4, seed + 127);

    // Classic Emperador spider-web calcite veining over rich espresso-chocolate marble clouds
    const vein1 = Math.pow(smoothstep(0.5, 0.95, webMain), 3.0);
    const vein2 = Math.pow(smoothstep(0.58, 0.97, webFine), 3.8) * 0.68;
    const calcite = clamp01(Math.max(vein1 * 0.9, vein2));

    const brownBase = mixRgb(scaleRgb(c1, 0.84 + cloud * 0.34), c3, cloud * 0.42);
    const col = mixRgb(brownBase, c2, calcite * 0.86);

    const micro = periodicNoise(u, v, 56, 56, seed + 251);
    return {
      r: col[0] + (micro - 0.5) * 5,
      g: col[1] + (micro - 0.5) * 5,
      b: col[2] + (micro - 0.5) * 5,
      bump: clamp01(0.56 - calcite * 0.16 + (cloud - 0.5) * 0.06),
      rough: clamp01(baseRough + calcite * 0.13 + (micro - 0.5) * 0.04),
    };
  }

  if (arch === 'mugla_lilac_marble') {
    return evalOrganicMarble(u, v, c1, c2, c3, baseRough, seed, {
      warpFreq: 3,
      warpStrength: 0.3,
      primaryFreq: 3,
      veinPower: 3.0,
      fineFreq: 6,
      cloudStrength: 0.24,
      veinDarken: 0.95,
    });
  }

  // =========================================================================
  // 6. HAMAM MARMARA STRIPE — Parallel Banded Marmara Dolomite
  // =========================================================================
  if (arch === 'hamam_marmara_stripe') {
    const shear = (periodicFbm(u, v, 2, 4, 4, seed + 17) - 0.5) * 0.085;
    const fineWobble = (periodicFbm(u, v, 6, 8, 3, seed + 53) - 0.5) * 0.025;
    const uWarped = u + shear + fineWobble;

    const bandA = 0.5 + 0.5 * Math.sin(uWarped * Math.PI * 12);
    const bandB = 0.5 + 0.5 * Math.sin(uWarped * Math.PI * 24 + 1.4);
    const strataGrain = periodicFbm(u, v, 16, 4, 4, seed + 97);

    const t = clamp01(bandA * 0.58 + bandB * 0.22 + strataGrain * 0.2);
    const col = mixRgb(c2, c1, smoothstep(0.14, 0.86, t));
    const micro = periodicNoise(u, v, 48, 48, seed + 181);

    return {
      r: col[0] + (micro - 0.5) * 5,
      g: col[1] + (micro - 0.5) * 5,
      b: col[2] + (micro - 0.5) * 5,
      bump: clamp01(0.52 + (t - 0.5) * 0.12 + (micro - 0.5) * 0.04),
      rough: clamp01(baseRough + (1 - t) * 0.08),
    };
  }

  // =========================================================================
  // 7. VEIN-CUT & BANDED TRAVERTINE — Flowing Sedimentary Strata + Tapered Pores
  // =========================================================================
  if (arch === 'vein_cut_travertine' || arch === 'turkish_banded_travertine') {
    const isBanded = arch === 'turkish_banded_travertine';
    const warpV = (periodicFbm(u, v, 3, 2, 4, seed + 11) - 0.5) * (isBanded ? 0.075 : 0.1);
    const warpU = (periodicFbm(u + 0.31, v + 0.19, 2, 6, 3, seed + 29) - 0.5) * 0.06;
    const uW = u + warpU;
    const vW = v + warpV;

    // Multi-scale strictly periodic horizontal mineral bedding layers
    const bed1 = 0.5 + 0.5 * Math.sin(vW * Math.PI * (isBanded ? 10 : 12));
    const bed2 = 0.5 + 0.5 * Math.sin(vW * Math.PI * 22 + 1.7);
    const strataMacro = periodicFbm(uW, vW, 2, 12, 4, seed + 47);
    const strataFine = periodicFbm(uW, vW, 4, 28, 3, seed + 79);

    // Tapered elongated horizontal travertine cavities nestled strictly along bedding seams
    const fissureField = periodicFbm(uW, vW, 4, 24, 3, seed + 113);
    const fissureDetail = periodicFbm(uW + 0.17, vW + 0.07, 8, 36, 3, seed + 157);
    const poreBand = smoothstep(0.28, 0.72, bed2);
    const isPore = clamp01(
      smoothstep(0.3, 0.15, fissureField) * smoothstep(0.48, 0.24, fissureDetail) * (0.45 + 0.55 * poreBand),
    );

    const tone = clamp01(bed1 * 0.34 + bed2 * 0.14 + strataMacro * 0.34 + strataFine * 0.18);
    let col = mixRgb(c2, c1, smoothstep(0.14, 0.86, tone));
    col = mixRgb(col, c3, smoothstep(0.58, 0.92, tone) * 0.52);
    // Warm mineral-shadowed travertine cavities (organic, never blocky!)
    col = mixRgb(col, scaleRgb(c2, 0.62), isPore * 0.74);

    const fineGrain = periodicNoise(u, v, 48, 48, seed + 223);
    return {
      r: col[0] + (fineGrain - 0.5) * 6,
      g: col[1] + (fineGrain - 0.5) * 6,
      b: col[2] + (fineGrain - 0.5) * 6,
      bump: clamp01(0.62 - isPore * 0.48 + (strataFine - 0.5) * 0.12 + (fineGrain - 0.5) * 0.04),
      rough: clamp01(baseRough + isPore * 0.3 + (1 - tone) * 0.06),
    };
  }

  // =========================================================================
  // 8. FLUTED STONE PANEL — Deeply Carved 3D Half-Round Travertine Flutes
  // =========================================================================
  if (arch === 'fluted_stone_panel') {
    const flutes = 12;
    const lx = (u * flutes) % 1;
    // Physically accurate circular-arc flute cross-section
    const dx = lx * 2 - 1;
    const fluteArc = Math.sqrt(Math.max(0, 1 - dx * dx));
    const grooveShadow = smoothstep(0.0, 0.14, fluteArc);
    const valleyAo = 0.64 + 0.36 * Math.pow(fluteArc, 0.55);

    // Continuous natural travertine strata carved underneath the flutes
    const warpV = (periodicFbm(u, v, 3, 3, 3, seed + 23) - 0.5) * 0.07;
    const strata = periodicFbm(u, v + warpV, 4, 20, 4, seed + 61);
    const poreField = periodicFbm(u, v + warpV, 10, 40, 3, seed + 103);
    const isPore = smoothstep(0.28, 0.15, poreField) * 0.72;

    let col = mixRgb(c2, c3, clamp01(strata * 0.8 + 0.1));
    col = mixRgb(col, scaleRgb(c2, 0.58), isPore * 0.65);
    col = scaleRgb(col, valleyAo * (0.82 + 0.18 * grooveShadow));

    return {
      r: col[0],
      g: col[1],
      b: col[2],
      bump: clamp01(0.08 + fluteArc * 0.84 - isPore * 0.18),
      rough: clamp01(baseRough + (1 - fluteArc) * 0.14 + isPore * 0.24),
    };
  }

  // =========================================================================
  // 9. TURKISH BACKLIT ONYX — Translucent Layered Amber/Honey Mineral Ribbons
  // =========================================================================
  if (arch === 'turkish_backlit_onyx') {
    const { wu, wv } = periodicDomainWarp(u, v, 3, 0.26, seed);
    // Integer-periodic diagonal bands (4π u + 4π v) => 100% seamless!
    const bandA = 0.5 + 0.5 * Math.sin((wu * 2 + wv * 2) * Math.PI * 2);
    const bandB = 0.5 + 0.5 * Math.sin((wu * 4 + wv * 4) * Math.PI * 2 + 1.2);
    const mineral = periodicFbm(wu, wv, 6, 6, 4, seed + 73);
    const crystalVein = Math.pow(periodicRidgedFbm(wu, wv, 5, 5, 4, seed + 113), 4.0);

    const t = clamp01(bandA * 0.52 + bandB * 0.2 + mineral * 0.28);
    let col = mixRgb(c3, c1, smoothstep(0.15, 0.85, t));
    col = mixRgb(col, c2, Math.pow(t, 1.8) * 0.68 + crystalVein * 0.55);

    return {
      r: col[0],
      g: col[1],
      b: col[2],
      bump: clamp01(0.52 + (t - 0.5) * 0.12 - crystalVein * 0.08),
      rough: clamp01(baseRough + (1 - t) * 0.06),
    };
  }

  // =========================================================================
  // 10. TURKISH CRYSTALLINE GRANITE & ANDEZIT — Fine Multi-Mineral Volcanic Matrix
  // =========================================================================
  if (arch === 'turkish_crystalline_granite') {
    // Organic volcanic stone matrix + fine salt-and-pepper feldspar/quartz/biotite crystals
    const cloud = periodicFbm(u, v, 6, 6, 3, seed + 137);
    const stoneGrain = periodicFbm(u, v, 24, 24, 3, seed + 193);
    const cMed = periodicVoronoi(u, v, 56, 56, seed + 19, 0.92);
    const cFine = periodicVoronoi(u + 0.13, v + 0.29, 108, 108, seed + 71, 0.94);

    // Subtle volcanic body with natural warm/cool mineral drift
    let col: RgbTuple = mixRgb(c1, c3, clamp01(0.28 + cloud * 0.38 + (stoneGrain - 0.5) * 0.24));
    let crystalRough = baseRough + (stoneGrain - 0.5) * 0.12;
    let crystalHeight = 0.52 + (stoneGrain - 0.5) * 0.22;

    // Fine dark biotite mica flecks (small crisp crystals, never coarse blobs)
    const isBiotite = cFine.cellHash < 0.16 && cFine.f1 < 0.56;
    // Fine bright crystalline quartz / plagioclase phenocrysts
    const isQuartz = cMed.cellHash > 0.8 && cMed.f1 < 0.54;
    // Secondary subtle mid-dark hornblende grain
    const isHornblende = cMed.cellHash < 0.12 && cMed.f1 < 0.48;

    if (isBiotite) {
      col = mixRgb(col, scaleRgb(c2, 0.74), 0.72);
      crystalRough = Math.max(0.24, baseRough - 0.1);
      crystalHeight -= 0.08;
    } else if (isHornblende) {
      col = mixRgb(col, c2, 0.55);
      crystalHeight -= 0.05;
    } else if (isQuartz) {
      col = mixRgb(col, scaleRgb(c3, 1.12), 0.62);
      crystalRough = Math.max(0.26, baseRough - 0.08);
      crystalHeight += 0.1;
    }

    const microPore = periodicNoise(u, v, 128, 128, seed + 241);
    col = scaleRgb(col, 0.95 + microPore * 0.1);

    return {
      r: col[0],
      g: col[1],
      b: col[2],
      bump: clamp01(crystalHeight + (microPore - 0.5) * 0.14),
      rough: clamp01(crystalRough + (microPore - 0.5) * 0.08),
    };
  }

  // =========================================================================
  // 11. ENGINEERED QUARTZ SLAB (Çimstone / Belenco)
  //     Clean fine-aggregate quartz matrix + delicate flowing Calacatta veins
  // =========================================================================
  if (arch === 'engineered_quartz_slab') {
    const base = evalOrganicMarble(u, v, c1, c2, c3, baseRough, seed, {
      warpFreq: 3,
      warpStrength: 0.22,
      primaryFreq: 3,
      veinPower: 4.8,
      fineFreq: 6,
      cloudStrength: 0.18,
      veinDarken: 0.68,
    });
    // Ultra-fine engineered quartz crystal sparkle
    const qSparkle = periodicVoronoi(u, v, 72, 72, seed + 257, 0.9);
    const fleck = qSparkle.cellHash > 0.88 ? 8 : qSparkle.cellHash < 0.08 ? -6 : 0;
    return {
      r: base.r + fleck,
      g: base.g + fleck,
      b: base.b + fleck,
      bump: clamp01(0.52 + (base.bump - 0.52) * 0.35),
      rough: clamp01(baseRough + (qSparkle.cellHash > 0.9 ? -0.02 : 0.01)),
    };
  }

  // =========================================================================
  // 12. MARBLE BOOKMATCH VEIN (Statuario / Calacatta Gold / Verde Guatemala)
  //     True mirror-symmetric butterfly bookmatch + organic feathered veins
  // =========================================================================
  if (arch === 'marble_bookmatch_vein') {
    // True mirror symmetry across centerline u=0.5 AND periodic at u=0/1 & v=0/1!
    const mu = Math.abs(u * 2 - 1); // 1 at u=0, 0 at u=0.5, 1 at u=1 (periodic!)
    const seamDist = Math.min(Math.abs(u - 0.5), u, 1 - u);
    const seam = 1.0 - smoothstep(0.0015, 0.0045, seamDist);

    // Domain warp evaluated in mirrored (mu, v) with strictly integer frequencies!
    const { wu, wv } = periodicDomainWarp(mu * 0.5, v, 3, 0.24, seed);
    const ridge1 = periodicRidgedFbm(wu, wv, 3, 3, 5, seed + 43, 0.56);
    const ridge2 = periodicRidgedFbm(wu + 0.23, wv + 0.17, 6, 6, 4, seed + 97, 0.52);
    const bgCloud = periodicFbm(wu, wv, 4, 4, 4, seed + 149);

    const veinPrimary = Math.pow(smoothstep(0.48, 0.96, ridge1), 3.4);
    const veinHalo = Math.pow(smoothstep(0.28, 0.86, ridge1), 1.8) * 0.46;
    const fineVein = Math.pow(smoothstep(0.58, 0.97, ridge2), 4.6) * 0.78;

    const matrix = mixRgb(c1, c3, clamp01(veinHalo + bgCloud * 0.24));
    const totalVein = clamp01(Math.max(veinPrimary, fineVein));
    // Warm gold/accent mineral fringe on primary veins
    const veinCol = mixRgb(c3, c2, smoothstep(0.22, 0.78, totalVein));
    let col = mixRgb(matrix, veinCol, totalVein * 0.94);

    if (seam > 0.01) {
      const groutCol: RgbTuple = isDarkBase ? [48, 52, 50] : [188, 186, 180];
      col = mixRgb(col, groutCol, seam * 0.75);
    }

    const micro = periodicNoise(mu, v, 48, 48, seed + 229);
    return {
      r: col[0] + (micro - 0.5) * 4,
      g: col[1] + (micro - 0.5) * 4,
      b: col[2] + (micro - 0.5) * 4,
      bump: clamp01(0.58 - totalVein * 0.12 - seam * 0.34),
      rough: clamp01(baseRough + totalVein * 0.09 + seam * 0.58),
    };
  }

  // =========================================================================
  // 13. PORCELAIN RECTIFIED MARBLE & STONE (VitrA, Kalesinterflex, Bien, NG, Qua)
  //     Crisp 1.5mm rectified grout + independent 8-face per-tile UV variation!
  // =========================================================================
  if (arch === 'porcelain_rectified_marble' || arch === 'porcelain_rectified_stone') {
    const isMarble = arch === 'porcelain_rectified_marble';
    // Realistic slab proportions (e.g. 60x120 -> 2 cols x 2 rows; 120x280 -> 2 cols x 1 row)
    const isTallSlab = tileH >= 200 || tileH > tileW * 1.6;
    const cols = 2;
    const rows = isTallSlab ? 1 : 2;

    const sx = u * cols;
    const sy = v * rows;
    const tx = Math.floor(sx) % cols;
    const ty = Math.floor(sy) % rows;
    const lx = sx - Math.floor(sx);
    const ly = sy - Math.floor(sy);

    // Ultra-clean 1.5mm rectified grout joint + micro-beveled ceramic edge
    const gxDist = Math.min(lx, 1 - lx) / cols;
    const gyDist = Math.min(ly, 1 - ly) / rows;
    const edgeDist = Math.min(gxDist, gyDist);
    const groutMask = 1.0 - smoothstep(0.0022, 0.0048, edgeDist);
    const edgeBevel = smoothstep(0.0045, 0.011, edgeDist);

    // Independent per-tile "Multi-Face" UV offset + mirror flip so adjacent tiles NEVER repeat!
    const tileRandA = hash2(tx + seed * 3, ty + 11, seed + 17);
    const tileRandB = hash2(tx + 7, ty + seed * 5, seed + 53);
    const flipX = tileRandA > 0.5;
    const flipY = tileRandB > 0.5;
    const fu = (flipX ? 1 - lx : lx) * 0.5 + tileRandA * 0.5;
    const fv = (flipY ? 1 - ly : ly) * 0.5 + tileRandB * 0.5;
    // Slight realistic kiln batch shade variation (±2.5%)
    const batchTone = 0.975 + tileRandA * 0.05;

    let sample: PbrSample;
    if (isMarble) {
      sample = evalOrganicMarble(fu, fv, c1, c2, c3, baseRough, seed + tx * 31 + ty * 67, {
        warpFreq: 3,
        warpStrength: 0.26,
        primaryFreq: 3,
        veinPower: 3.6,
        fineFreq: 6,
        cloudStrength: 0.34,
        veinDarken: 0.9,
      });
    } else {
      // Architectural rectified stone / concrete porcelain (R10/R11 micro-grain)
      const { wu, wv } = periodicDomainWarp(fu, fv, 3, 0.18, seed + tx * 29 + ty * 59);
      const cloud = periodicFbm(wu, wv, 5, 5, 4, seed + 83);
      const strata = periodicFbm(wu, wv, 4, 12, 4, seed + 127);
      const flecks = periodicVoronoi(fu, fv, 36, 36, seed + 179, 0.9);
      const t = clamp01(cloud * 0.58 + strata * 0.42);

      let col = mixRgb(c2, c1, smoothstep(0.15, 0.85, t));
      col = mixRgb(col, c3, smoothstep(0.62, 0.92, t) * 0.5);
      const speck = (flecks.cellHash - 0.5) * 11;
      sample = {
        r: col[0] + speck,
        g: col[1] + speck,
        b: col[2] + speck,
        bump: clamp01(0.56 + (strata - 0.5) * 0.18 + (flecks.cellHash - 0.5) * 0.1),
        rough: clamp01(baseRough + (strata - 0.5) * 0.12 + (flecks.cellHash - 0.5) * 0.08),
      };
    }

    // Tone-matched rectified cementitious grout (darker for dark tiles, warm grey for light tiles)
    const groutCol: RgbTuple = isDarkBase
      ? [c1[0] * 0.65, c1[1] * 0.65, c1[2] * 0.65]
      : [186, 183, 177];
    const bevelShade = 0.92 + 0.08 * edgeBevel;

    const faceCol: RgbTuple = [
      sample.r * batchTone * bevelShade,
      sample.g * batchTone * bevelShade,
      sample.b * batchTone * bevelShade,
    ];
    const finalCol = mixRgb(faceCol, groutCol, groutMask);

    return {
      r: finalCol[0],
      g: finalCol[1],
      b: finalCol[2],
      bump: clamp01(lerp(sample.bump * (0.76 + 0.24 * edgeBevel), 0.12, groutMask)),
      rough: clamp01(lerp(sample.rough, 0.89, groutMask)),
    };
  }

  // =========================================================================
  // 14. PORCELAIN WOOD PLANK 20×120 — Realistic Staggered Wood-Look Porcelain
  // =========================================================================
  if (arch === 'porcelain_wood_plank_20x120') {
    const rows = 6;
    const cols = 2;
    const sy = v * rows;
    const row = Math.floor(sy) % rows;
    const ly = sy - Math.floor(sy);

    // 1/3 running stagger (matches real Turkish 20x120 tile installation!)
    const stagger = ((row % 3) / 3) * cols;
    const sx = ((u * cols + stagger) % cols + cols) % cols;
    const colIdx = Math.floor(sx);
    const lx = sx - colIdx;

    const gxDist = Math.min(lx, 1 - lx) / cols;
    const gyDist = Math.min(ly, 1 - ly) / rows;
    const edgeDist = Math.min(gxDist, gyDist);
    const groutMask = 1.0 - smoothstep(0.0025, 0.0055, edgeDist);
    const edgeBevel = smoothstep(0.005, 0.012, edgeDist);

    const pRand = hash2(colIdx * 7 + row * 13, row + seed, seed + 29);
    const pWarm = (hash2(colIdx + 3, row * 5, seed + 61) - 0.5) * 0.14;

    // Cathedral wood grain rings + longitudinal fibers (strictly periodic in u/v!)
    const pu = lx + pRand * 1.7;
    const pv = ly + row * 0.37;
    const warp = periodicFbm(pu * 0.5, pv * 0.5, 4, 4, 3, seed + 89) * 0.38;
    const rings =
      0.5 + 0.5 * Math.sin((pv * 3.8 + warp * 4.8 + Math.sin(pu * Math.PI * 2) * 0.55) * Math.PI);
    const fibers = periodicFbm(pu * 0.5, pv, 4, 24, 3, seed + 131);
    const micro = periodicNoise(u, v, 16, 96, seed + 173);

    // Subtle natural wood knot on select planks
    const kCx = 0.22 + hash2(colIdx, row, seed + 197) * 0.56;
    const kCy = 0.28 + hash2(row, colIdx, seed + 211) * 0.44;
    const kDist = Math.hypot((lx - kCx) * 3.4, ly - kCy);
    const knot = pRand > 0.56 && kDist < 0.16 ? Math.pow(1 - kDist / 0.16, 2.2) : 0;

    const grainT = clamp01(rings * 0.48 + fibers * 0.4 + micro * 0.12);
    const plankTone = (0.9 + pRand * 0.18) * (0.94 + 0.06 * edgeBevel);
    let woodCol = mixRgb(c2, mixRgb(c1, c3, 0.48 + pWarm), grainT);
    woodCol = scaleRgb(woodCol, plankTone * (1 - knot * 0.36));

    const groutCol: RgbTuple = [c2[0] * 0.62, c2[1] * 0.62, c2[2] * 0.62];
    const finalCol = mixRgb(woodCol, groutCol, groutMask);

    return {
      r: finalCol[0],
      g: finalCol[1],
      b: finalCol[2],
      bump: clamp01(lerp(0.56 + (fibers - 0.5) * 0.22 - knot * 0.14, 0.12, groutMask)),
      rough: clamp01(lerp(baseRough + (1 - fibers) * 0.14, 0.88, groutMask)),
    };
  }

  // =========================================================================
  // 15. ZELLIGE TILE — Handmade Kiln-Fired Glazed Moroccan/Turkish Tiles
  // =========================================================================
  if (arch === 'zellige_tile') {
    const tiles = 5;
    // Slight organic hand-cut edge wobble (100% periodic!)
    const wobbleU = (periodicFbm(u, v, 10, 10, 2, seed + 13) - 0.5) * 0.012;
    const wobbleV = (periodicFbm(u + 0.21, v + 0.37, 10, 10, 2, seed + 41) - 0.5) * 0.012;
    const su = (((u + wobbleU) % 1) + 1) % 1 * tiles;
    const sv = (((v + wobbleV) % 1) + 1) % 1 * tiles;
    const gx = Math.floor(su);
    const gy = Math.floor(sv);
    const lx = su - gx;
    const ly = sv - gy;

    const edgeDist = Math.min(lx, 1 - lx, ly, 1 - ly);
    const groutMask = 1.0 - smoothstep(0.016, 0.032, edgeDist);

    const tRand = hash2(gx, gy, seed + 79);
    const tRand2 = hash2(gx + 11, gy + 23, seed + 107);
    // Organic hand-pressed ceramic undulation & pooling kiln glaze
    const wave = periodicFbm(u + tRand * 0.4, v + tRand2 * 0.4, 8, 8, 3, seed + 149);
    const edgePool = 1.0 - smoothstep(0.03, 0.16, edgeDist);

    let col = mixRgb(c2, c3, clamp01(tRand * 0.58 + wave * 0.42));
    // Richer darker glaze pooling at handmade edges + glossy highlight undulation
    col = mixRgb(col, scaleRgb(c2, 0.72), edgePool * 0.35);
    col = scaleRgb(col, 0.94 + wave * 0.14);

    const groutCol: RgbTuple = [204, 199, 190];
    const finalCol = mixRgb(col, groutCol, groutMask);

    return {
      r: finalCol[0],
      g: finalCol[1],
      b: finalCol[2],
      bump: clamp01(
        lerp(0.56 + (wave - 0.5) * 0.36 + (tRand2 - 0.5) * 0.14 - edgePool * 0.12, 0.12, groutMask),
      ),
      rough: clamp01(lerp(baseRough + (wave - 0.5) * 0.08 + edgePool * 0.06, 0.92, groutMask)),
    };
  }

  // =========================================================================
  // 16. CERAMIC HANDCRAFTED 10×30 (Ege Seramik Verano Artisan Backsplash)
  // =========================================================================
  if (arch === 'ceramic_handcrafted_10x30') {
    const rows = 6;
    const cols = 2;
    const wobbleU = (periodicFbm(u, v, 8, 12, 2, seed + 17) - 0.5) * 0.008;
    const wobbleV = (periodicFbm(u + 0.19, v + 0.41, 8, 12, 2, seed + 47) - 0.5) * 0.008;
    const sv = (((v + wobbleV) % 1) + 1) % 1 * rows;
    const rowIdx = Math.floor(sv);
    const ly = sv - rowIdx;

    const uBase = (((u + wobbleU + (rowIdx % 2 === 1 ? 0.5 / cols : 0)) % 1) + 1) % 1;
    const su = uBase * cols;
    const colIdx = Math.floor(su);
    const lx = su - colIdx;

    const edgeDist = Math.min(Math.min(lx, 1 - lx) / cols, Math.min(ly, 1 - ly) / rows);
    const groutMask = 1.0 - smoothstep(0.004, 0.008, edgeDist);
    const edgePool = 1.0 - smoothstep(0.008, 0.026, edgeDist);

    const tileRand = hash2(colIdx + rowIdx * 5, rowIdx + 11, seed + 83);
    const glazeWave = periodicFbm(u + tileRand * 0.3, v + tileRand * 0.2, 6, 12, 3, seed + 127);

    let col = mixRgb(c2, c3, clamp01(tileRand * 0.45 + glazeWave * 0.55));
    col = mixRgb(col, scaleRgb(c2, 0.84), edgePool * 0.32);

    const groutCol: RgbTuple = [196, 192, 184];
    const finalCol = mixRgb(col, groutCol, groutMask);

    return {
      r: finalCol[0],
      g: finalCol[1],
      b: finalCol[2],
      bump: clamp01(lerp(0.58 + (glazeWave - 0.5) * 0.34 - edgePool * 0.14, 0.12, groutMask)),
      rough: clamp01(lerp(baseRough + (glazeWave - 0.5) * 0.06, 0.91, groutMask)),
    };
  }

  // =========================================================================
  // 17. CERAMIC METRO BEVELED — Precision Chamfered Subway Tile (7.5×30 / 10×20)
  // =========================================================================
  if (arch === 'ceramic_metro_beveled') {
    const rows = 8;
    const cols = 3;
    const sv = v * rows;
    const row = Math.floor(sv) % rows;
    const ly = sv - Math.floor(sv);

    const shiftedU = ((u * cols + (row % 2) * 0.5) % cols + cols) % cols;
    const colIdx = Math.floor(shiftedU);
    const lx = shiftedU - colIdx;

    // Equal physical width grout on X and Y
    const gxDist = Math.min(lx, 1 - lx) / cols;
    const gyDist = Math.min(ly, 1 - ly) / rows;
    const edgeDist = Math.min(gxDist, gyDist);
    const groutMask = 1.0 - smoothstep(0.0035, 0.0068, edgeDist);

    // True 4-sided 45° chamfered bevel geometry (top-lit, bottom-shaded, flat glossy center)
    const bevelWidth = 0.022;
    const bevelH = clamp01((edgeDist - 0.006) / bevelWidth);
    const isTopBevel = gyDist < gxDist && ly < 0.5 && bevelH < 1;
    const isBottomBevel = gyDist < gxDist && ly >= 0.5 && bevelH < 1;
    const isLeftBevel = gxDist <= gyDist && lx < 0.5 && bevelH < 1;
    const isRightBevel = gxDist <= gyDist && lx >= 0.5 && bevelH < 1;

    const bevelLight = isTopBevel
      ? 1.08
      : isLeftBevel
        ? 1.04
        : isBottomBevel
          ? 0.87
          : isRightBevel
            ? 0.92
            : 1.0;

    const rnd = (hash2(colIdx, row, seed + 67) - 0.5) * 0.06;
    const glaze = periodicFbm(u, v, 12, 12, 2, seed + 109);
    const tileCol = scaleRgb(mixRgb(c1, c3, clamp01(0.28 + rnd + (glaze - 0.5) * 0.08)), bevelLight);
    const finalCol = mixRgb(tileCol, c2, groutMask);

    return {
      r: finalCol[0],
      g: finalCol[1],
      b: finalCol[2],
      bump: clamp01(lerp(0.24 + bevelH * 0.7, 0.1, groutMask)),
      rough: clamp01(lerp(baseRough + (1 - bevelH) * 0.05, 0.88, groutMask)),
    };
  }

  // =========================================================================
  // 18. CERAMIC KIT-KAT FLUTED — Glazed Finger Mosaic (12 Sticks × 2 Rows)
  // =========================================================================
  if (arch === 'ceramic_kitkat_fluted') {
    const sticks = 12;
    const rows = 2;
    const sx = u * sticks;
    const sy = v * rows;
    const gx = Math.floor(sx) % sticks;
    const gy = Math.floor(sy) % rows;
    const lx = sx - Math.floor(sx);
    const ly = sy - Math.floor(sy);

    const gxDist = Math.min(lx, 1 - lx) / sticks;
    const gyDist = Math.min(ly, 1 - ly) / rows;
    const groutMask = 1.0 - smoothstep(0.0055, 0.0095, Math.min(gxDist, gyDist));

    // Smooth pillowed ceramic finger profile
    const nx = clamp01((lx - 0.09) / 0.82);
    const dx = nx * 2 - 1;
    const domeX = Math.sqrt(Math.max(0, 1 - dx * dx));
    const endRound = smoothstep(0.012, 0.055, Math.min(ly, 1 - ly));
    const dome = domeX * endRound;

    const rnd = hash2(gx, gy, seed + 73);
    const glaze = periodicFbm(u + rnd * 0.2, v, 12, 6, 2, seed + 113);
    const specularBand = Math.pow(dome, 3.0) * 0.2;
    const stickShade = 0.84 + dome * 0.22;

    const stickCol = scaleRgb(mixRgb(c1, c3, clamp01(rnd * 0.35 + glaze * 0.15 + specularBand)), stickShade);
    const finalCol = mixRgb(stickCol, c2, groutMask);

    return {
      r: finalCol[0],
      g: finalCol[1],
      b: finalCol[2],
      bump: clamp01(lerp(0.2 + dome * 0.76, 0.1, groutMask)),
      rough: clamp01(lerp(baseRough + (1 - dome) * 0.09, 0.9, groutMask)),
    };
  }

  // =========================================================================
  // 19. CERAMIC 3D FLUTED WALL (VitrA / Kalebodur 30×90 Architectural Relief)
  // =========================================================================
  if (arch === 'ceramic_3d_fluted_wall') {
    const flutes = 18;
    const rows = 3;
    const ly = (v * rows) % 1;
    const hGrout = 1.0 - smoothstep(0.006, 0.012, Math.min(ly, 1 - ly));

    // Precision architectural ribbed crest + concave valley profile
    const phase = (u * flutes) % 1;
    const wave = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
    const sharpCrest = Math.pow(wave, 0.78);
    const microMatte = periodicNoise(u, v, 64, 64, seed + 139);

    const reliefShade = 0.83 + sharpCrest * 0.22;
    const tileCol = scaleRgb(mixRgb(c2, c3, sharpCrest * 0.65 + 0.22), reliefShade);
    const finalCol = mixRgb(tileCol, scaleRgb(c2, 0.82), hGrout);

    return {
      r: finalCol[0] + (microMatte - 0.5) * 4,
      g: finalCol[1] + (microMatte - 0.5) * 4,
      b: finalCol[2] + (microMatte - 0.5) * 4,
      bump: clamp01(lerp(0.14 + sharpCrest * 0.82, 0.1, hGrout)),
      rough: clamp01(lerp(baseRough + (1 - sharpCrest) * 0.1, 0.88, hGrout)),
    };
  }

  // =========================================================================
  // 20. CERAMIC HEXAGON TILE — 100% Mathematically Seamless Periodic Hex Grid!
  // =========================================================================
  if (arch === 'ceramic_hexagon_tile') {
    const hex = periodicHexGrid(u, v, 6, 6);
    const groutMask = smoothstep(0.915, 0.955, hex.hexDist);
    const edgeBevel = 1.0 - smoothstep(0.84, 0.92, hex.hexDist);

    // Independent per-hexagon marble/stone face variation
    const rndA = hash2(hex.cellX, hex.cellY, seed + 31);
    const rndB = hash2(hex.cellX + 13, hex.cellY + 7, seed + 79);
    const fu = (u + rndA * 0.6) % 1;
    const fv = (v + rndB * 0.6) % 1;

    const marble = evalOrganicMarble(fu, fv, c1, c3, mixRgb(c1, c3, 0.5), baseRough, seed, {
      warpFreq: 3,
      warpStrength: 0.2,
      primaryFreq: 4,
      veinPower: 3.8,
      fineFreq: 8,
      cloudStrength: 0.32,
      veinDarken: 0.68,
    });

    const batchTone = 0.95 + rndA * 0.09;
    const rimShade = 0.93 + 0.07 * edgeBevel;
    const faceCol: RgbTuple = [
      marble.r * batchTone * rimShade,
      marble.g * batchTone * rimShade,
      marble.b * batchTone * rimShade,
    ];
    const finalCol = mixRgb(faceCol, c2, groutMask);

    return {
      r: finalCol[0],
      g: finalCol[1],
      b: finalCol[2],
      bump: clamp01(lerp(0.56 + edgeBevel * 0.14, 0.12, groutMask)),
      rough: clamp01(lerp(marble.rough, 0.9, groutMask)),
    };
  }

  // =========================================================================
  // 21. TURKISH İZNİK ÇİNİ & ALAÇATI KARO — Authentic Ottoman 8-Point Geometry
  // =========================================================================
  if (arch === 'turkish_iznik_cini' || arch === 'turkish_alacati_karo') {
    const isIznik = arch === 'turkish_iznik_cini';
    const tiles = 3;
    const sx = u * tiles;
    const sy = v * tiles;
    const gx = Math.floor(sx) % tiles;
    const gy = Math.floor(sy) % tiles;
    const lx = sx - Math.floor(sx);
    const ly = sy - Math.floor(sy);

    const edgeDist = Math.min(lx, 1 - lx, ly, 1 - ly);
    const groutMask = 1.0 - smoothstep(0.012, 0.022, edgeDist);

    // Centered coordinates in [-1, 1] with 8-fold dihedral symmetry
    const cx = lx * 2 - 1;
    const cy = ly * 2 - 1;
    const ax = Math.abs(cx);
    const ay = Math.abs(cy);
    const rCenter = Math.hypot(ax, ay);
    const angle = Math.atan2(ay, ax);

    // 8-pointed Ottoman Seljuk Star (Rub el Hizb: overlapping square + 45° rotated square)
    const sqA = Math.max(ax, ay);
    const sqB = (ax + ay) * 0.70710678;
    const star8 = Math.min(sqA, sqB);

    // Delicate 8-petal floral rosette inside the center star
    const petalRadius = 0.24 + 0.08 * Math.cos(angle * 8);
    const innerPetal = rCenter < petalRadius;
    const innerRing = Math.abs(rCenter - 0.36) < 0.024;
    const starFill = star8 < 0.62 && star8 > 0.38;
    const starOutline = Math.abs(star8 - 0.62) < 0.026 || Math.abs(star8 - 0.38) < 0.022;

    // Corner quarter-medallions that seamlessly unite into full rosettes across 4 adjacent tiles!
    const rCorner = Math.hypot(1 - ax, 1 - ay);
    const cornerAngle = Math.atan2(1 - ay, 1 - ax);
    const cornerPetal = rCorner < 0.34 + 0.06 * Math.cos(cornerAngle * 8);
    const cornerRing = Math.abs(rCorner - 0.42) < 0.022;
    const frameLine = (ax > 0.89 && ax < 0.935) || (ay > 0.89 && ay < 0.935);

    const coralRed: RgbTuple = [184, 52, 44];
    const deepCobalt: RgbTuple = isIznik ? [22, 56, 118] : c2;

    let col: RgbTuple = c1;
    let relief = 0.58;

    if (innerPetal) {
      col = isIznik ? coralRed : c2;
      relief = 0.68;
    } else if (starOutline || innerRing || frameLine || cornerRing) {
      col = deepCobalt;
      relief = 0.64;
    } else if (starFill) {
      col = isIznik ? c3 : mixRgb(c1, c2, 0.55);
      relief = 0.62;
    } else if (cornerPetal) {
      col = isIznik ? c2 : c3;
      relief = 0.65;
    }

    // Authentic surface craft: fine glaze craquelure on İznik çini vs matte pigment grain on Alaçatı karo
    const tileTint = 0.97 + hash2(gx, gy, seed + 59) * 0.06;
    col = scaleRgb(col, tileTint);
    if (isIznik) {
      const craq = periodicVoronoi(u, v, 24, 24, seed + 131, 0.88);
      const crackle = 1.0 - smoothstep(0.0, 0.032, craq.edgeDist);
      col = scaleRgb(col, 1.0 - crackle * 0.08);
      relief -= crackle * 0.04;
    } else {
      const cement = periodicFbm(u, v, 28, 28, 3, seed + 149);
      col = [
        col[0] + (cement - 0.5) * 12,
        col[1] + (cement - 0.5) * 12,
        col[2] + (cement - 0.5) * 12,
      ];
      relief += (cement - 0.5) * 0.08;
    }

    const groutCol: RgbTuple = [184, 179, 170];
    const finalCol = mixRgb(col, groutCol, groutMask);

    return {
      r: finalCol[0],
      g: finalCol[1],
      b: finalCol[2],
      bump: clamp01(lerp(relief, 0.12, groutMask)),
      rough: clamp01(lerp(baseRough + (isIznik ? 0 : 0.04), 0.9, groutMask)),
    };
  }

  // =========================================================================
  // 22. PORCELAIN TERRAZZO VENETIAN — True Angular Multi-Scale Voronoi Marble Chips!
  // =========================================================================
  if (arch === 'porcelain_terrazzo_venetian') {
    const cols = 2;
    const rows = 2;
    const gxDist = Math.min((u * cols) % 1, 1 - ((u * cols) % 1)) / cols;
    const gyDist = Math.min((v * rows) % 1, 1 - ((v * rows) % 1)) / rows;
    const groutMask = 1.0 - smoothstep(0.0022, 0.0046, Math.min(gxDist, gyDist));

    // Slight domain jitter gives angular broken-marble polygon shapes instead of perfect dots
    const { wu, wv } = periodicDomainWarp(u, v, 10, 0.035, seed + 19);

    // 3 overlapping scales of periodic Voronoi aggregate fragments (ZERO sliced chips!)
    const vLarge = periodicVoronoi(wu, wv, 10, 10, seed + 37, 0.88);
    const vMed = periodicVoronoi(wu + 0.19, wv + 0.31, 18, 18, seed + 83, 0.9);
    const vSmall = periodicVoronoi(u + 0.07, v + 0.13, 34, 34, seed + 131, 0.9);

    // Cementitious terrazzo binder matrix
    const binderGrain = periodicFbm(u, v, 24, 24, 3, seed + 167);
    let col: RgbTuple = [
      c1[0] + (binderGrain - 0.5) * 14,
      c1[1] + (binderGrain - 0.5) * 14,
      c1[2] + (binderGrain - 0.5) * 14,
    ];
    let rough = baseRough + 0.14;
    let bump = 0.52 + (binderGrain - 0.5) * 0.06;

    const pickChipColor = (h1: number, h2: number): RgbTuple => {
      if (h1 < 0.28) return scaleRgb(c2, 0.88 + h2 * 0.24);
      if (h1 < 0.56) return scaleRgb(c3, 0.88 + h2 * 0.24);
      if (h1 < 0.78) return [242 - h2 * 14, 237 - h2 * 14, 228 - h2 * 14];
      return [112 + h2 * 36, 106 + h2 * 32, 98 + h2 * 30];
    };

    // Apply small -> medium -> large angular marble fragments (edgeDist > threshold creates sharp shards)
    if (vSmall.edgeDist > 0.22 && vSmall.cellHash2 > 0.38) {
      col = pickChipColor(vSmall.cellHash, vSmall.cellHash2);
      rough = baseRough * 0.72;
      bump = 0.58;
    }
    if (vMed.edgeDist > 0.24 && vMed.cellHash2 > 0.44) {
      col = pickChipColor(vMed.cellHash, vMed.cellHash2);
      rough = baseRough * 0.65;
      bump = 0.61;
    }
    if (vLarge.edgeDist > 0.26 && vLarge.cellHash2 > 0.54) {
      const chipBase = pickChipColor(vLarge.cellHash, vLarge.cellHash2);
      const chipVein = periodicNoise(u, v, 32, 32, seed + 223);
      col = scaleRgb(chipBase, 0.94 + chipVein * 0.12);
      rough = baseRough * 0.58;
      bump = 0.64;
    }

    const groutCol: RgbTuple = [178, 173, 165];
    const finalCol = mixRgb(col, groutCol, groutMask);

    return {
      r: finalCol[0],
      g: finalCol[1],
      b: finalCol[2],
      bump: clamp01(lerp(bump, 0.14, groutMask)),
      rough: clamp01(lerp(rough, 0.89, groutMask)),
    };
  }

  // =========================================================================
  // 23. PEBBLE MOSAIC R11 — Natural River Stones Embedded in Anti-Slip Mortar
  // =========================================================================
  if (arch === 'pebble_mosaic_r11') {
    const { wu, wv } = periodicDomainWarp(u, v, 6, 0.045, seed + 23);
    const vor = periodicVoronoi(wu, wv, 9, 9, seed + 61, 0.82);

    const mortarMask = 1.0 - smoothstep(0.06, 0.14, vor.edgeDist);
    const dome = smoothstep(0.08, 0.36, vor.edgeDist);
    const stoneProfile = Math.sqrt(dome);

    const stoneGrain = periodicFbm(u, v, 16, 16, 3, seed + 109);
    const mortarGrain = periodicNoise(u, v, 72, 72, seed + 157);

    // Rich natural river pebble palette variation (warm beige, grey, travertine, charcoal)
    const stoneBase = mixRgb(c2, c3, clamp01(vor.cellHash * 0.76 + stoneGrain * 0.24));
    const pebbleCol = scaleRgb(stoneBase, 0.82 + 0.22 * stoneProfile);
    const mortarCol: RgbTuple = [
      c2[0] * 0.78 + (mortarGrain - 0.5) * 14,
      c2[1] * 0.78 + (mortarGrain - 0.5) * 14,
      c2[2] * 0.78 + (mortarGrain - 0.5) * 14,
    ];

    const finalCol = mixRgb(pebbleCol, mortarCol, mortarMask);
    return {
      r: finalCol[0],
      g: finalCol[1],
      b: finalCol[2],
      bump: clamp01(lerp(0.28 + stoneProfile * 0.66, 0.12 + mortarGrain * 0.06, mortarMask)),
      rough: clamp01(lerp(baseRough + (1 - stoneProfile) * 0.16, 0.94, mortarMask)),
    };
  }

  // =========================================================================
  // 24. POOL MOSAIC GLASS — 2.5×2.5cm Shimmering Vitreous Pool Tiles
  // =========================================================================
  if (arch === 'pool_mosaic_glass') {
    const tiles = 10;
    const sx = u * tiles;
    const sy = v * tiles;
    const gx = Math.floor(sx) % tiles;
    const gy = Math.floor(sy) % tiles;
    const lx = sx - Math.floor(sx);
    const ly = sy - Math.floor(sy);

    const edgeDist = Math.min(lx, 1 - lx, ly, 1 - ly);
    const groutMask = 1.0 - smoothstep(0.055, 0.088, edgeDist);
    const glassBevel = smoothstep(0.08, 0.2, edgeDist);

    const rnd = hash2(gx, gy, seed + 177);
    const rnd2 = hash2(gx + 5, gy + 13, seed + 211);
    const depthShimmer = periodicFbm(u + rnd * 0.3, v + rnd2 * 0.3, 12, 12, 2, seed + 241);

    // Vitreous translucent sheen (brighter inner glass depth + top-left bevel glint)
    const rimGlint = lx < 0.22 || ly < 0.22 ? 1.1 : lx > 0.78 || ly > 0.78 ? 0.9 : 1.0;
    let glassCol = mixRgb(c2, c3, clamp01(rnd * 0.78 + depthShimmer * 0.22));
    glassCol = scaleRgb(glassCol, rimGlint);

    const groutCol: RgbTuple = [226, 236, 240];
    const finalCol = mixRgb(glassCol, groutCol, groutMask);

    return {
      r: finalCol[0],
      g: finalCol[1],
      b: finalCol[2],
      bump: clamp01(lerp(0.45 + glassBevel * 0.42, 0.15, groutMask)),
      rough: clamp01(lerp(baseRough + rnd2 * 0.04, 0.86, groutMask)),
    };
  }

  return null;
}
