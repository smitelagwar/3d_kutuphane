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

export interface ComposedRoomBuildOptions {
  isSoftwareGl: boolean;
  maxAnisotropy: number;
  wireframe: boolean;
  pattern: PatternVariant;
  onProgress?: (loadedCount: number, totalCount: number) => void;
  onPartialUpdate?: () => void;
}

export interface BuiltComposedRoom {
  group: THREE.Group;
  dispose: () => void;
  applyTheme: (finish: MaterialFinish, wireframe: boolean) => void;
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
  const toRgb = (col: THREE.Color, delta = 0) => {
    const r = Math.min(255, Math.max(0, Math.round((col.r + delta) * 255)));
    const g = Math.min(255, Math.max(0, Math.round((col.g + delta) * 255)));
    const b = Math.min(255, Math.max(0, Math.round((col.b + delta) * 255)));
    return `rgb(${r},${g},${b})`;
  };

  ctx.fillStyle = toRgb(baseCol);
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, size, size);

  if (kind === 'oak_herringbone') {
    const pw = 64;
    const ph = 128;
    for (let row = -2; row < 10; row++) {
      for (let col = -2; col < 10; col++) {
        const isVert = (row + col) % 2 === 0;
        const delta = (((row * 17 + col * 31) & 15) - 7) * 0.008;
        const x = col * pw;
        const y = row * pw;
        ctx.fillStyle = toRgb(baseCol, delta);
        if (isVert) {
          ctx.fillRect(x, y, pw - 2, ph - 2);
          ctx.strokeStyle = toRgb(baseCol, -0.09);
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x + 0.5, y + 0.5, pw - 2, ph - 2);
          bctx.strokeStyle = '#404040';
          bctx.lineWidth = 2;
          bctx.strokeRect(x, y, pw, ph);
        } else {
          ctx.fillRect(x, y, ph - 2, pw - 2);
          ctx.strokeStyle = toRgb(baseCol, -0.09);
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x + 0.5, y + 0.5, ph - 2, pw - 2);
          bctx.strokeStyle = '#404040';
          bctx.lineWidth = 2;
          bctx.strokeRect(x, y, ph, pw);
        }
      }
    }
  } else if (kind === 'walnut_plank' || kind === 'light_oak_plank') {
    const planks = 8;
    const plankH = size / planks;
    for (let i = 0; i < planks; i++) {
      const y = i * plankH;
      const delta = (((i * 23 + 7) % 11) - 5) * 0.011;
      ctx.fillStyle = toRgb(baseCol, delta);
      ctx.fillRect(0, y, size, plankH - 1.5);
      // Subtle longitudinal wood grain lines
      ctx.strokeStyle = toRgb(baseCol, delta - 0.04);
      ctx.lineWidth = 1;
      for (let g = 0; g < 6; g++) {
        const gy = y + ((g + 0.5) * plankH) / 6;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(size * 0.3, gy + 2, size * 0.7, gy - 2, size, gy);
        ctx.stroke();
      }
      // Joint seam
      const splitX = ((i * 193) % (size - 80)) + 40;
      ctx.fillStyle = toRgb(baseCol, -0.14);
      ctx.fillRect(0, y + plankH - 2, size, 2);
      ctx.fillRect(splitX, y, 2, plankH);

      bctx.fillStyle = '#383838';
      bctx.fillRect(0, y + plankH - 2, size, 2);
      bctx.fillRect(splitX, y, 2, plankH);
    }
  } else if (kind === 'calacatta_marble' || kind === 'travertine_stone') {
    const tiles = 2;
    const step = size / tiles;
    for (let r = 0; r < tiles; r++) {
      for (let cIdx = 0; cIdx < tiles; cIdx++) {
        const delta = ((r * 3 + cIdx * 5) % 4 - 1.5) * 0.012;
        ctx.fillStyle = toRgb(baseCol, delta);
        ctx.fillRect(cIdx * step, r * step, step, step);
      }
    }
    // Natural stone veins / travertine pores
    for (let v = 0; v < 28; v++) {
      const sy = (v * 39) % size;
      ctx.strokeStyle =
        kind === 'calacatta_marble'
          ? 'rgba(138, 134, 128, 0.24)'
          : 'rgba(148, 129, 104, 0.22)';
      ctx.lineWidth = kind === 'calacatta_marble' ? 1.5 + (v % 3) : 2.5 + (v % 4);
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.bezierCurveTo(
        size * 0.33,
        sy + (kind === 'calacatta_marble' ? (v % 2 === 0 ? 35 : -28) : 4),
        size * 0.66,
        sy + (kind === 'calacatta_marble' ? (v % 2 === 0 ? -24 : 32) : -4),
        size,
        sy + (kind === 'calacatta_marble' ? 18 : 0),
      );
      ctx.stroke();
    }
    // Crisp thin grout lines
    ctx.strokeStyle = 'rgba(110, 102, 92, 0.28)';
    ctx.lineWidth = 2;
    bctx.strokeStyle = '#505050';
    bctx.lineWidth = 3;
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
    const chips = ['#B8A793', '#8B7D6E', '#D1C4B2', '#6C736C', '#C49F78'];
    for (let i = 0; i < 420; i++) {
      const cx = (i * 97 + 13) % size;
      const cy = (i * 151 + 29) % size;
      const rad = 2 + (i % 6);
      ctx.fillStyle = chips[i % chips.length];
      ctx.beginPath();
      ctx.ellipse(cx, cy, rad, rad * 0.72, (i * 0.7) % Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // warm_microcement: subtle troweled mineral clouding
    for (let i = 0; i < 85; i++) {
      const cx = (i * 137) % size;
      const cy = (i * 199) % size;
      const rad = 28 + (i % 54);
      const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad);
      grad.addColorStop(0, i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(60,52,44,0.05)');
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

  for (let r = 0; r < rows; r++) {
    for (let x = 0; x < cols; x++) {
      const shift = (r % 2) * (tw * 0.5);
      const px = (x * tw + shift) % size;
      const delta = (((r * 13 + x * 29) % 9) - 4) * 0.015;
      const rr = Math.min(255, Math.max(0, Math.round((col.r + delta) * 255)));
      const gg = Math.min(255, Math.max(0, Math.round((col.g + delta) * 255)));
      const bb = Math.min(255, Math.max(0, Math.round((col.b + delta) * 255)));
      ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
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

function createArtCanvasTexture(palette: [string, string, string]): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = palette[0];
  ctx.fillRect(0, 0, c.width, c.height);

  // Minimalist architectural abstract arch + organic geometry
  ctx.fillStyle = palette[1];
  ctx.beginPath();
  ctx.arc(128, 155, 76, Math.PI, 0);
  ctx.lineTo(204, 275);
  ctx.lineTo(52, 275);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = palette[2];
  ctx.beginPath();
  ctx.arc(154, 140, 36, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = palette[2];
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(42, 240);
  ctx.quadraticCurveTo(128, 180, 214, 248);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCountertopStoneTexture(
  baseHex: string,
  maxAnisotropy: number,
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

  const col = new THREE.Color(baseHex);
  const luma = col.r * 0.299 + col.g * 0.587 + col.b * 0.114;
  const isDark = luma < 0.34;
  const isWarmTravertine = !isDark && col.r - col.b > 0.08;

  ctx.fillStyle = `#${col.getHexString()}`;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, size, size);

  // Soft mineral clouding
  for (let i = 0; i < 42; i++) {
    const cx = (i * 131 + 23) % size;
    const cy = (i * 193 + 47) % size;
    const rad = 44 + (i % 68);
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    grad.addColorStop(
      0,
      isDark
        ? i % 2 === 0
          ? 'rgba(255,255,255,0.045)'
          : 'rgba(180,152,112,0.04)'
        : i % 2 === 0
          ? 'rgba(255,255,255,0.09)'
          : 'rgba(130,118,104,0.055)',
    );
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }

  // Natural architectural stone veins
  const veinCount = isDark ? 18 : isWarmTravertine ? 32 : 22;
  for (let v = 0; v < veinCount; v++) {
    const sy = (v * (size / veinCount) + (v % 3) * 14) % size;
    if (isDark) {
      // Nero Marquina refined white & subtle warm gold diagonal veins
      ctx.strokeStyle =
        v % 4 === 0 ? 'rgba(214, 188, 146, 0.22)' : 'rgba(238, 240, 244, 0.20)';
      ctx.lineWidth = v % 3 === 0 ? 2.1 : 1.0;
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.bezierCurveTo(
        size * 0.28,
        sy + (v % 2 === 0 ? 52 : -44),
        size * 0.68,
        sy + (v % 2 === 0 ? -36 : 48),
        size,
        sy + (v % 2 === 0 ? 28 : -24),
      );
      ctx.stroke();
    } else if (isWarmTravertine) {
      // Horizontal travertine mineral bands
      ctx.strokeStyle =
        v % 2 === 0 ? 'rgba(154, 134, 108, 0.24)' : 'rgba(255, 250, 242, 0.26)';
      ctx.lineWidth = 2.0 + (v % 4);
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.bezierCurveTo(size * 0.35, sy + 5, size * 0.7, sy - 5, size, sy + 2);
      ctx.stroke();
      bctx.strokeStyle = '#767676';
      bctx.lineWidth = 1.6;
      bctx.stroke();
    } else {
      // Calacatta subtle grey-gold flowing marble veins
      ctx.strokeStyle =
        v % 5 === 0 ? 'rgba(182, 160, 128, 0.26)' : 'rgba(132, 136, 142, 0.24)';
      ctx.lineWidth = v % 3 === 0 ? 3.2 : 1.4;
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.bezierCurveTo(
        size * 0.32,
        sy + (v % 2 === 0 ? 44 : -38),
        size * 0.66,
        sy + (v % 2 === 0 ? -28 : 42),
        size,
        sy + (v % 2 === 0 ? 22 : -18),
      );
      ctx.stroke();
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

  // Optionally carve out a clean 60.5 cm bay for an under-counter dishwasher
  const dwLocalCenter =
    typeof run.dishwasherCenterCm === 'number'
      ? run.dishwasherCenterCm / 100 - centerAlongM
      : null;
  const dwHalfW = 0.304;

  const baseSegments: Array<[number, number]> =
    dwLocalCenter !== null &&
    dwLocalCenter - dwHalfW >= midStart - 0.02 &&
    dwLocalCenter + dwHalfW <= midEnd + 0.02
      ? [
          [midStart, Math.max(midStart, dwLocalCenter - dwHalfW)],
          [Math.min(midEnd, dwLocalCenter + dwHalfW), midEnd],
        ].filter(([a, b]) => b - a > 0.06) as Array<[number, number]>
      : [[midStart, midEnd]];

  const handleGeo = registerGeo(new THREE.BoxGeometry(0.14, 0.012, 0.022));
  const doorH = baseBodyH - 0.02;
  const seamGeo = registerGeo(new THREE.BoxGeometry(0.007, doorH, 0.014));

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

    // Full-height front cabinet door fascia covering the upper 15 cm cleanly
    const upperFrontH = baseBodyH - lowerH;
    const frontFascia = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(segLen, upperFrontH, 0.032)),
      mats.cabinetPrimaryMat,
    );
    frontFascia.position.set(segMid, plinthH + lowerH + upperFrontH / 2, depthM - 0.021);
    frontFascia.castShadow = true;
    frontFascia.receiveShadow = true;
    localRun.add(frontFascia);

    // Side end panels closing the upper 15 cm at left/right edges of segment
    const endPanelGeo = registerGeo(new THREE.BoxGeometry(0.024, upperFrontH, depthM - 0.01));
    for (const ex of [segStart + 0.012, segEnd - 0.012]) {
      const ep = new THREE.Mesh(endPanelGeo, mats.cabinetPrimaryMat);
      ep.position.set(ex, plinthH + lowerH + upperFrontH / 2, depthM / 2);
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
        const seam = new THREE.Mesh(seamGeo, mats.hardwareMat);
        seam.position.set(segStart + i * doorW, plinthH + doorH / 2 + 0.01, depthM - 0.002);
        localRun.add(seam);
      }
      const handle = new THREE.Mesh(handleGeo, mats.hardwareMat);
      handle.position.set(dx, baseHM - counterThick - 0.06, depthM + 0.012);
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
    const upper = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(midLen, upperH, upperD)),
      mats.cabinetWoodMat,
    );
    upper.position.set(midCenter, upperBottom + upperH / 2, upperD / 2);
    upper.castShadow = true;
    upper.receiveShadow = true;
    localRun.add(upper);

    // Subdivide upper cabinets into realistic doors with vertical shadow reveals & pulls
    const upperDoors = Math.max(2, Math.round(midLen / 0.58));
    const uDoorW = midLen / upperDoors;
    const uSeamGeo = registerGeo(new THREE.BoxGeometry(0.007, upperH - 0.012, 0.012));
    for (let i = 0; i < upperDoors; i++) {
      const ux = midStart + (i + 0.5) * uDoorW;
      if (i > 0) {
        const uSeam = new THREE.Mesh(uSeamGeo, mats.hardwareMat);
        uSeam.position.set(midStart + i * uDoorW, upperBottom + upperH / 2, upperD - 0.002);
        localRun.add(uSeam);
      }
      const uPull = new THREE.Mesh(handleGeo, mats.hardwareMat);
      uPull.position.set(ux, upperBottom + 0.055, upperD + 0.011);
      localRun.add(uPull);
    }

    if (run.hasUnderCabinetLed !== false) {
      const ledBar = new THREE.Mesh(
        registerGeo(new THREE.BoxGeometry(midLen - 0.08, 0.012, 0.024)),
        mats.ledMat,
      );
      ledBar.position.set(midCenter, upperBottom - 0.006, upperD * 0.42);
      localRun.add(ledBar);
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
): THREE.Group {
  const g = new THREE.Group();
  const w = frame.widthCm / 100;
  const h = frame.heightCm / 100;
  const halfW = shell.widthCm / 200;
  const halfD = shell.depthCm / 200;

  const backing = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(w, h, 0.026)), frameMat);
  g.add(backing);

  const tex = registerTex(createArtCanvasTexture(frame.palette));
  const artMat = registerMat(
    new THREE.MeshStandardMaterial({
      map: tex,
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.0,
    }),
  );
  const canvasMesh = new THREE.Mesh(registerGeo(new THREE.PlaneGeometry(w - 0.055, h - 0.055)), artMat);
  canvasMesh.position.z = 0.0145;
  g.add(canvasMesh);

  if (frame.wall === 'back') {
    g.position.set(frame.offsetCm / 100, frame.centerYCm / 100, -halfD + 0.015);
  } else {
    g.rotation.y = Math.PI / 2;
    g.position.set(-halfW + 0.015, frame.centerYCm / 100, frame.offsetCm / 100);
  }
  return g;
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
    shell.floorMaterial === 'terrazzo_light';

  const floorMat = registerMat(
    new THREE.MeshStandardMaterial({
      map: floorMap,
      bumpMap: floorBump,
      bumpScale: 0.004,
      color: 0xffffff,
      roughness: isStoneFloor ? 0.34 : 0.46,
      metalness: 0.02,
      wireframe,
    }),
  );

  const wallMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(activeWallHex),
      roughness: 0.84,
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

  const hasStoneWall =
    shell.backWallFeature === 'calacatta_slab' ||
    shell.backWallFeature === 'travertine_slab' ||
    shell.leftWallFeature === 'calacatta_slab' ||
    shell.leftWallFeature === 'travertine_slab';

  const stoneWallTextures =
    !zelligeTex && hasStoneWall
      ? createFloorCanvasTexture(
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
      roughness: zelligeTex ? 0.3 : stoneWallTextures ? 0.34 : 0.68,
      metalness: 0.02,
      wireframe,
    }),
  );

  // Harmonize baseboard & Parisian boiserie molding with deep color-drenched walls
  const wallColProbe = new THREE.Color(activeWallHex);
  const wallLuma = wallColProbe.r * 0.299 + wallColProbe.g * 0.587 + wallColProbe.b * 0.114;
  const trimCol =
    wallLuma < 0.48
      ? wallColProbe.clone().lerp(new THREE.Color('#F3EFE7'), 0.24)
      : new THREE.Color('#F3F0EA');

  const baseboardMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: trimCol,
      roughness: 0.42,
      metalness: 0.02,
      wireframe,
    }),
  );

  const cabinetPrimaryMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(activeAccentHex),
      roughness: 0.38,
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
    shell.backWallFeature === 'calacatta_slab'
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
    shell.leftWallFeature === 'travertine_slab' || shell.leftWallFeature === 'calacatta_slab'
      ? accentWallMat
      : wallMat;
  const leftWall = new THREE.Mesh(
    registerGeo(new THREE.BoxGeometry(wallT, hM, dM)),
    leftWallMat,
  );
  leftWall.position.set(-halfW - wallT / 2, hM / 2, 0);
  leftWall.receiveShadow = true;
  shellGroup.add(leftWall);

  // Baseboards (Süpürgelik 9 cm)
  const bbH = 0.09;
  const backBB = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(wM, bbH, 0.018)), baseboardMat);
  backBB.position.set(0, bbH / 2, -halfD + 0.009);
  shellGroup.add(backBB);

  const leftBB = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(0.018, bbH, dM)), baseboardMat);
  leftBB.position.set(-halfW + 0.009, bbH / 2, 0);
  shellGroup.add(leftBB);

  // Ceiling Cove LED Strip & Architectural Shadow Gap
  if (shell.ceilingCoveLed) {
    const coveBack = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(wM - 0.16, 0.032, 0.04)), ledMat);
    coveBack.position.set(0, hM - 0.08, -halfD + 0.025);
    shellGroup.add(coveBack);

    const coveLeft = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(0.04, 0.032, dM - 0.16)), ledMat);
    coveLeft.position.set(-halfW + 0.025, hM - 0.08, 0);
    shellGroup.add(coveLeft);
  }

  // 3. Wall Architectural Features (Haussmann Double-Tier Boiserie, Arched Alcove & Full Fluted Slats)
  const addWainscoting = (wall: 'back' | 'left', spanM: number) => {
    const panels = Math.max(3, Math.round(spanM / 1.12));
    const cellW = (spanM - 0.36) / panels;
    const panelW = cellW - 0.12;
    const upperH = 1.12;
    const upperY = 1.66;
    const lowerH = 0.54;
    const lowerY = 0.48;
    const trimT = 0.026;

    // Continuous architectural chair rail separating upper & lower boiserie tiers
    const chairRail = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(spanM - 0.04, 0.036, 0.024)),
      baseboardMat,
    );
    if (wall === 'back') {
      chairRail.position.set(0, 0.92, -halfD + 0.012);
    } else {
      chairRail.rotation.y = Math.PI / 2;
      chairRail.position.set(-halfW + 0.012, 0.92, 0);
    }
    shellGroup.add(chairRail);

    for (let i = 0; i < panels; i++) {
      const offset = -spanM / 2 + 0.18 + (i + 0.5) * cellW;
      const makeRectFrame = (fw: number, fh: number, yCenter: number) => {
        const grp = new THREE.Group();
        const top = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(fw, trimT, 0.018)), baseboardMat);
        top.position.y = fh / 2;
        const bot = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(fw, trimT, 0.018)), baseboardMat);
        bot.position.y = -fh / 2;
        const lft = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(trimT, fh, 0.018)), baseboardMat);
        lft.position.x = -fw / 2;
        const rgt = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(trimT, fh, 0.018)), baseboardMat);
        rgt.position.x = fw / 2;
        grp.add(top, bot, lft, rgt);
        if (wall === 'back') {
          grp.position.set(offset, yCenter, -halfD + 0.009);
        } else {
          grp.rotation.y = Math.PI / 2;
          grp.position.set(-halfW + 0.009, yCenter, offset);
        }
        return grp;
      };
      shellGroup.add(makeRectFrame(panelW, upperH, upperY));
      shellGroup.add(makeRectFrame(panelW, lowerH, lowerY));
    }
  };

  const addArchedAlcove = (wall: 'back' | 'left', spanM: number) => {
    // Mediterranean / Organic Modern arched niche with warm recessed interior & floating oak shelves
    const nicheCount = spanM >= 4.2 ? 2 : 1;
    const nicheW = Math.min(1.06, spanM * 0.24);
    const nicheStraightH = 1.62;
    const archR = nicheW / 2;
    const totalH = nicheStraightH + archR;
    const depth = 0.095;

    const innerBackMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(shell.accentWallColorHex).lerp(new THREE.Color('#2B221D'), 0.14),
        roughness: 0.86,
        metalness: 0.0,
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
        bevelThickness: 0.008,
        bevelSize: 0.006,
        bevelSegments: 2,
        curveSegments: 20,
      }),
    );

    const backShape = new THREE.Shape();
    backShape.moveTo(-archR, 0.08);
    backShape.lineTo(-archR, nicheStraightH);
    backShape.absarc(0, nicheStraightH, archR, Math.PI, 0, true);
    backShape.lineTo(archR, 0.08);
    backShape.closePath();
    const backGeo = registerGeo(new THREE.ShapeGeometry(backShape, 20));

    const offsets =
      nicheCount === 2 ? [-spanM * 0.31, spanM * 0.31] : [0];

    for (const off of offsets) {
      const nGrp = new THREE.Group();
      const surround = new THREE.Mesh(surroundGeo, wallMat);
      surround.castShadow = true;
      surround.receiveShadow = true;
      nGrp.add(surround);

      const innerBack = new THREE.Mesh(backGeo, innerBackMat);
      innerBack.position.z = 0.012;
      nGrp.add(innerBack);

      // 3 warm timber floating shelves + recessed warm LED top glow
      for (const sy of [0.82, 1.24, 1.62]) {
        const shelf = new THREE.Mesh(
          registerGeo(new THREE.BoxGeometry(nicheW - 0.02, 0.03, depth - 0.01)),
          cabinetWoodMat,
        );
        shelf.position.set(0, sy, depth * 0.52);
        shelf.castShadow = true;
        nGrp.add(shelf);
      }

      const topLed = new THREE.Mesh(
        registerGeo(new THREE.BoxGeometry(nicheW * 0.56, 0.016, 0.016)),
        ledMat,
      );
      topLed.position.set(0, totalH - 0.08, depth * 0.65);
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
    }

    if (bd.wall === 'back') {
      bdGroup.position.set(bd.centerCm / 100, 0, -halfD + 0.005);
    } else {
      bdGroup.rotation.y = Math.PI / 2;
      bdGroup.position.set(-halfW + 0.005, 0, bd.centerCm / 100);
    }
    shellGroup.add(bdGroup);
  }

  // 5. Daylight Architectural Window + Sheer Drapes
  if (shell.windowOnWall && shell.windowOnWall !== 'none') {
    const winW = (shell.windowWidthCm ?? 150) / 100;
    const winH = Math.min(2.05, hM - 0.55);
    const winCenterY = 0.42 + winH / 2;
    const winGrp = new THREE.Group();
    winGrp.name = 'DaylightWindow';

    const skyMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: '#F4F8FD',
        emissive: '#EBF4FF',
        emissiveIntensity: 0.85,
        roughness: 0.15,
        metalness: 0.05,
      }),
    );
    const glass = new THREE.Mesh(registerGeo(new THREE.PlaneGeometry(winW - 0.08, winH - 0.08)), skyMat);
    glass.position.z = 0.018;
    winGrp.add(glass);

    // Minimalist aluminum frame + center mullion
    const frameBars: Array<[number, number, number, number, number]> = [
      [winW, 0.055, 0.045, 0, winH / 2],
      [winW, 0.055, 0.045, 0, -winH / 2],
      [0.055, winH, 0.045, -winW / 2, 0],
      [0.055, winH, 0.045, winW / 2, 0],
      [0.036, winH - 0.08, 0.038, 0, 0],
    ];
    for (const [fw, fh, fd, fx, fy] of frameBars) {
      const bar = new THREE.Mesh(registerGeo(new THREE.BoxGeometry(fw, fh, fd)), hardwareMat);
      bar.position.set(fx, fy, 0.025);
      winGrp.add(bar);
    }

    // Soft pleated sheer linen drapes flanking the window
    const drapeMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: '#F5F2EC',
        roughness: 0.92,
        metalness: 0.0,
        transparent: true,
        opacity: 0.9,
      }),
    );
    const drapeH = hM - 0.12;
    for (const side of [-1, 1]) {
      for (let f = 0; f < 3; f++) {
        const fold = new THREE.Mesh(
          registerGeo(new THREE.CylinderGeometry(0.038, 0.042, drapeH, 10)),
          drapeMat,
        );
        fold.position.set(side * (winW / 2 + 0.06 + f * 0.052), drapeH / 2 - winCenterY + 0.04, 0.07);
        winGrp.add(fold);
      }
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

  // 7. Gallery Wall Art Frames
  if (shell.artFrames) {
    for (const frame of shell.artFrames) {
      shellGroup.add(buildWallArtFrame(frame, shell, cabinetWoodMat, registerGeo, registerMat, registerTex));
    }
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
    } catch {
      // Skip any failed procedural sub-asset without crashing room assembly
    }
    completed += 1;
  }

  options.onProgress?.(completed, total);
  options.onPartialUpdate?.();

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

  const applyTheme = (nextFinish: MaterialFinish, nextWireframe: boolean) => {
    const wallHex = nextFinish.partFinishes?.primary.hex || spec.shell.wallColorHex;
    const floorHex = nextFinish.partFinishes?.secondary.hex || spec.shell.floorTintHex;
    const accentHex = nextFinish.partFinishes?.accent.hex || spec.shell.cabinetPrimaryHex || spec.shell.accentWallColorHex;

    mats.wallMat.color.set(wallHex);
    mats.cabinetPrimaryMat.color.set(accentHex);
    const liveWallCol = new THREE.Color(wallHex);
    const liveLuma = liveWallCol.r * 0.299 + liveWallCol.g * 0.587 + liveWallCol.b * 0.114;
    mats.baseboardMat.color.copy(
      liveLuma < 0.48
        ? liveWallCol.clone().lerp(new THREE.Color('#F3EFE7'), 0.24)
        : new THREE.Color('#F3F0EA'),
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
    for (const d of subDisposers) {
      try {
        d();
      } catch {}
    }
  };

  return { group: root, dispose, applyTheme };
}
