import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { INITIAL_TURKISH_ASSETS } from '../lib/catalogData';
import { resolveFinish, resolvePattern } from '../lib/catalogLogic';
import type { ArchitecturalAsset } from '../lib/catalogTypes';
import { VERIFIED_ROOM_RENDER_IDS } from '../lib/roomRenderManifest';
import {
  computeTiltShiftOffsetY,
  selectRoomStageForAsset,
} from '../lib/batchRoomStageConfig';
import { buildArchitecturalAssetMesh, type BuiltAssetModel } from '../three/assetMeshBuilder';
import { buildComposedRoomScene, type BuiltComposedRoom } from '../three/composedRoomBuilder';
import { loadExternalArchitecturalModel } from '../three/externalModelLoader';
import { createContactShadowTexture } from '../three/proceduralTextures';

const RENDER_W = 1200;
const RENDER_H = 900;

interface RenderItemResult {
  id: string;
  name: string;
  stageId: string;
  ok: boolean;
  bytes?: number;
  error?: string;
}

declare global {
  interface Window {
    __batchStudioReady?: boolean;
    __renderBatchAssets?: (ids: string[]) => Promise<RenderItemResult[]>;
  }
}

function isExternalProvider(provider?: string): boolean {
  return provider === 'polyhaven' || provider === 'khronos' || provider === 'abo' || provider === 'hf';
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Stage image load failed: ${url}`));
    img.src = url;
  });
}

function projectBoundsScreenExtent(
  box: THREE.Box3,
  camera: THREE.PerspectiveCamera,
): { minX: number; maxX: number; minY: number; maxY: number } {
  const xs = [box.min.x, box.max.x];
  const ys = [box.min.y, box.max.y];
  const zs = [box.min.z, box.max.z];
  const v = new THREE.Vector3();

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const x of xs) {
    for (const y of ys) {
      for (const z of zs) {
        v.set(x, y, z).project(camera);
        const sx = (v.x + 1) * 0.5;
        const sy = (1 - v.y) * 0.5;
        if (sx < minX) minX = sx;
        if (sx > maxX) maxX = sx;
        if (sy < minY) minY = sy;
        if (sy > maxY) maxY = sy;
      }
    }
  }

  return { minX, maxX, minY, maxY };
}

const CANONICAL_YAW_OVERRIDES_DEG: Record<string, number> = {
  'exp-sim-sofa_soft_b01': -90,
  'exp-sim-sofa_soft_b03': 180,
  'exp-uc-ds-r002-01': -90,
  'exp-uc-ds-r002-03': -90,
  'exp-uc-ds-r002-05': -90,
  'exp-uc-ds-r003-05': 180,
  'exp-uc-ds-r006-05': 0,
  'exp-uc-ds-r006-06': 0,
  'exp-uc-ds-r793-04': 0,
  'bath-uc-ds-r230-04': -45,
  'bath-uc-ds-r230-05': 0,
  'bath-uc-ds-r230-06': 0,
  'bath-uc-ds-r230-07': 0,
  'bath-uc-ds-r230-08': 0,
  'hf-obj-russian-doll-d21f7dee': 180,
  'bath-sim-mirror-bathroom-a01': 180,
  'bath-uc-ds-r238-10': 0,
  'bath-sim-fixture-trashbin-wallmounted-a01': -90,
  'bath-uc-ds-r255-03': 180,
  'bath-uc-ds-r787-01': 0,
  'exp-uc-ds-r793-05': 0,
  'laundry-uc-ds-r247-10': 180,
  'abo-b07hkgy4f2': 0,
  'ph-alarm-clock-01': 0,
  'hf-obj-leather-backpack-1c16f76c': 180,
};

const CANONICAL_EULER_OVERRIDES_DEG: Record<string, [number, number, number]> = {
  'hf-obj-teddy-bear-f7f6c575': [0, -90, -90],
  'bath-uc-ds-r234-07': [90, 0, 0],
  'bath-uc-ds-r234-09': [90, 0, 0],
  'bath-uc-ds-r242-03': [90, 0, 0],
  'bath-uc-ds-r785-10': [90, 0, 0],
  'hf-obj-low-poly-pencils-8905e50d': [0, 0, 90],
};

function alignCanonicalFrontOrientation(group: THREE.Object3D, asset: ArchitecturalAsset): void {
  // Procedural Turkish CAD models are already authored in canonical +Z front orientation
  if (!isExternalProvider(asset.modelSource?.provider)) return;

  const eulerDeg = CANONICAL_EULER_OVERRIDES_DEG[asset.id];
  if (eulerDeg) {
    group.rotation.set(
      THREE.MathUtils.degToRad(eulerDeg[0]),
      THREE.MathUtils.degToRad(eulerDeg[1]),
      THREE.MathUtils.degToRad(eulerDeg[2]),
      'XYZ',
    );
    group.updateMatrixWorld(true);
    return;
  }

  group.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(group);
  if (rawBox.isEmpty()) return;
  const rawSize = rawBox.getSize(new THREE.Vector3());

  // 1. Align wide horizontal axis with X when catalog specifies width > depth (e.g. sofas, tubs, TV units, tables)
  const expectedWide = asset.dimensionsCm.width > asset.dimensionsCm.depth * 1.15;
  const expectedDeep = asset.dimensionsCm.depth > asset.dimensionsCm.width * 1.15;
  if (expectedWide && rawSize.z > rawSize.x * 1.12) {
    group.rotation.y += Math.PI / 2;
    group.updateMatrixWorld(true);
  } else if (expectedDeep && rawSize.x > rawSize.z * 1.12) {
    group.rotation.y += Math.PI / 2;
    group.updateMatrixWorld(true);
  }

  // Explicit verified yaw override takes precedence over heuristic flips
  const overrideDeg = CANONICAL_YAW_OVERRIDES_DEG[asset.id];
  if (typeof overrideDeg === 'number') {
    group.rotation.y += THREE.MathUtils.degToRad(overrideDeg);
    group.updateMatrixWorld(true);
    return;
  }

  const lowerName = `${asset.name} ${asset.subCategory || ''}`.toLowerCase();

  // 2. For cabinets / vanities / fridges / appliances, front face has handles/doors/drawers (higher vertex complexity than flat back panel)
  if (/dolap|dolab|buzdolab|fırın|firin|bulaşık|bulasik|çamaşır|camasir|konsol|komodin|şifonyer|sifonyer/.test(lowerName)) {
    const b = new THREE.Box3().setFromObject(group);
    const s = b.getSize(new THREE.Vector3());
    const frontCut = b.max.z - s.z * 0.22;
    const backCut = b.min.z + s.z * 0.22;
    let frontVerts = 0;
    let backVerts = 0;
    const v = new THREE.Vector3();

    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const pos = mesh.geometry?.attributes?.position;
        if (!pos) return;
        const step = Math.max(1, Math.floor(pos.count / 300));
        for (let i = 0; i < pos.count; i += step) {
          v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
          if (v.z >= frontCut) frontVerts += 1;
          else if (v.z <= backCut) backVerts += 1;
        }
      }
    });

    if (backVerts > frontVerts * 1.35 && backVerts > 15) {
      group.rotation.y += Math.PI;
      group.updateMatrixWorld(true);
    }
    return;
  }

  // 3. For seating / headboards / toilets / sinks with rear backrest mass, align upper-half centroid to -Z (back)
  if (/koltuk|kanepe|berjer|sandalye|klozet|yatak|küvet|davlumbaz|puf|tabure/.test(lowerName)) {
    const sampleUpperCentroid = () => {
      const b = new THREE.Box3().setFromObject(group);
      const s = b.getSize(new THREE.Vector3());
      const midY = b.min.y + s.y * 0.56;
      const cx = (b.min.x + b.max.x) * 0.5;
      const cz = (b.min.z + b.max.z) * 0.5;
      let sumX = 0;
      let sumZ = 0;
      let count = 0;
      const v = new THREE.Vector3();

      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          const pos = mesh.geometry?.attributes?.position;
          if (!pos) return;
          const step = Math.max(1, Math.floor(pos.count / 240));
          for (let i = 0; i < pos.count; i += step) {
            v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
            if (v.y >= midY) {
              sumX += v.x - cx;
              sumZ += v.z - cz;
              count += 1;
            }
          }
        }
      });

      return {
        count,
        meshSquareness: Math.max(s.x, s.z) / Math.max(0.01, Math.min(s.x, s.z)),
        nx: count > 0 ? sumX / count / Math.max(s.x * 0.5, 0.01) : 0,
        nz: count > 0 ? sumZ / count / Math.max(s.z * 0.5, 0.01) : 0,
      };
    };

    const c1 = sampleUpperCentroid();
    // For near-square meshes (armchairs, dining chairs, toilets) whose backrest lies along ±X, rotate ±90° so backrest moves to -Z
    if (
      c1.count > 10 &&
      c1.meshSquareness < 1.28 &&
      Math.abs(c1.nx) > Math.abs(c1.nz) * 1.2 &&
      Math.abs(c1.nx) > 0.05
    ) {
      group.rotation.y += c1.nx < 0 ? -Math.PI / 2 : Math.PI / 2;
      group.updateMatrixWorld(true);
    }

    const c2 = sampleUpperCentroid();
    if (c2.count > 10 && c2.nz > 0.05) {
      group.rotation.y += Math.PI;
      group.updateMatrixWorld(true);
    }
  }
}

export const BatchRoomRenderStudio: React.FC = () => {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<string>('3D Mimari Render Motoru hazırlanıyor...');
  const [progress, setProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const [results, setResults] = useState<RenderItemResult[]>([]);
  const [running, setRunning] = useState(false);

  const engineRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    hemiLight: THREE.HemisphereLight;
    keyLight: THREE.DirectionalLight;
    fillLight: THREE.DirectionalLight;
    floorCatcher: THREE.Mesh;
    wallCatcher: THREE.Mesh;
    contactAo: THREE.Mesh;
    shadowLayerCanvas: HTMLCanvasElement;
    stageCache: Map<string, HTMLImageElement>;
    dispose: () => void;
  } | null>(null);

  useEffect(() => {
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(RENDER_W, RENDER_H, false);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.86;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.62;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(34, RENDER_W / RENDER_H, 0.01, 100);

    const hemiLight = new THREE.HemisphereLight(0xfffaf2, 0xc3b29a, 0.62);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff0d8, 1.65);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.bias = -0.00035;
    keyLight.shadow.normalBias = 0.016;
    keyLight.shadow.radius = 4.0;
    scene.add(keyLight);
    scene.add(keyLight.target);

    const fillLight = new THREE.DirectionalLight(0xeae2d6, 0.24);
    fillLight.position.set(3.5, 2.2, 2.8);
    scene.add(fillLight);

    const floorGeo = new THREE.PlaneGeometry(30, 30);
    const floorMat = new THREE.ShadowMaterial({ opacity: 0.3, color: 0x261e16 });
    const floorCatcher = new THREE.Mesh(floorGeo, floorMat);
    floorCatcher.rotation.x = -Math.PI / 2;
    floorCatcher.position.y = -0.001;
    floorCatcher.receiveShadow = true;
    scene.add(floorCatcher);

    // Wall catcher sits strictly above y = 0 (never bleeds shadow onto floor tiles!)
    const wallGeo = new THREE.PlaneGeometry(30, 15);
    wallGeo.translate(0, 7.5, 0);
    const wallMat = new THREE.ShadowMaterial({ opacity: 0.24, color: 0x292119 });
    const wallCatcher = new THREE.Mesh(wallGeo, wallMat);
    wallCatcher.receiveShadow = true;
    wallCatcher.visible = false;
    scene.add(wallCatcher);

    const contactTex = createContactShadowTexture();
    const contactGeo = new THREE.PlaneGeometry(1, 1);
    const contactMat = new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.46,
      color: 0x221b14,
    });
    const contactAo = new THREE.Mesh(contactGeo, contactMat);
    contactAo.rotation.x = -Math.PI / 2;
    contactAo.position.y = 0.0015;
    scene.add(contactAo);

    const shadowLayerCanvas = document.createElement('canvas');
    shadowLayerCanvas.width = RENDER_W;
    shadowLayerCanvas.height = RENDER_H;

    const stageCache = new Map<string, HTMLImageElement>();

    engineRef.current = {
      renderer,
      scene,
      camera,
      hemiLight,
      keyLight,
      fillLight,
      floorCatcher,
      wallCatcher,
      contactAo,
      shadowLayerCanvas,
      stageCache,
      dispose: () => {
        envTex.dispose();
        floorGeo.dispose();
        floorMat.dispose();
        wallGeo.dispose();
        wallMat.dispose();
        contactGeo.dispose();
        contactMat.dispose();
        contactTex.dispose();
        renderer.dispose();
      },
    };

    const catalogById = new Map(INITIAL_TURKISH_ASSETS.map((a) => [a.id, a]));

    const renderComposedRoomAsset = async (asset: ArchitecturalAsset): Promise<RenderItemResult> => {
      const eng = engineRef.current;
      const spec = asset.composedRoom;
      if (!eng || !spec) {
        return { id: asset.id, name: asset.name, stageId: 'composed_room', ok: false, error: 'Missing room spec' };
      }

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 110000);
      let builtRoom: BuiltComposedRoom | null = null;
      const tempGroup = new THREE.Group();
      const tempDisposers: Array<() => void> = [];

      const origFov = eng.camera.fov;
      const origExposure = eng.renderer.toneMappingExposure;
      const origEnvIntensity = eng.scene.environmentIntensity;
      const origHemiIntensity = eng.hemiLight.intensity;
      const origFillIntensity = eng.fillLight.intensity;

      try {
        const finish = resolveFinish(asset, asset.defaultFinishId);
        const pattern = resolvePattern(asset, asset.defaultPatternId);

        builtRoom = await buildComposedRoomScene(
          asset,
          catalogById,
          finish,
          {
            isSoftwareGl: false,
            maxAnisotropy: 4,
            wireframe: false,
            pattern,
          },
          controller.signal,
        );
        window.clearTimeout(timeoutId);

        const { shell } = spec;
        const wM = shell.widthCm / 100;
        const dM = shell.depthCm / 100;
        const hM = shell.heightCm / 100;
        const halfW = wM / 2;
        const halfD = dM / 2;

        // Enable crisp shadows on every room mesh
        builtRoom.group.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
          }
        });

        // Add architectural matte plaster ceiling, right-wall enclosure & warm cove lighting so zero white void shows
        const ceilGeo = new THREE.PlaneGeometry(wM + 1.2, dM + 1.2);
        const ceilMat = new THREE.MeshStandardMaterial({
          color: '#F3F0E9',
          roughness: 0.92,
          metalness: 0.0,
        });
        const ceilMesh = new THREE.Mesh(ceilGeo, ceilMat);
        ceilMesh.rotation.x = Math.PI / 2;
        ceilMesh.position.set(0, hM + 0.004, 0);
        ceilMesh.receiveShadow = true;
        tempGroup.add(ceilMesh);
        tempDisposers.push(() => {
          ceilGeo.dispose();
          ceilMat.dispose();
        });

        // Subtle right-side enclosing wall matching room wall color (prevents cutaway void on right edge)
        const rightWallGeo = new THREE.PlaneGeometry(dM + 1.0, hM + 0.2);
        const rightWallMat = new THREE.MeshStandardMaterial({
          color: finish.partFinishes?.primary.hex || shell.wallColorHex || '#EFECE6',
          roughness: 0.88,
          metalness: 0.0,
        });
        const rightWall = new THREE.Mesh(rightWallGeo, rightWallMat);
        rightWall.rotation.y = -Math.PI / 2;
        rightWall.position.set(halfW + 0.04, hM / 2, 0);
        rightWall.receiveShadow = true;
        tempGroup.add(rightWall);
        tempDisposers.push(() => {
          rightWallGeo.dispose();
          rightWallMat.dispose();
        });

        // Subtle front floor extension skirt so foreground camera bottom never exposes white void
        const skirtGeo = new THREE.PlaneGeometry(wM + 2.4, dM + 2.4);
        const skirtMat = new THREE.MeshStandardMaterial({
          color: shell.floorTintHex || '#C9B193',
          roughness: 0.72,
          metalness: 0.02,
        });
        const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
        skirtMesh.rotation.x = -Math.PI / 2;
        skirtMesh.position.set(0, -0.015, 0);
        skirtMesh.receiveShadow = true;
        tempGroup.add(skirtMesh);
        tempDisposers.push(() => {
          skirtGeo.dispose();
          skirtMat.dispose();
        });

        // Warm recessed ceiling cove glow strip along back & left architectural crown
        const coveMat = new THREE.MeshBasicMaterial({ color: '#FFEBD0' });
        const coveBackGeo = new THREE.BoxGeometry(wM - 0.16, 0.025, 0.03);
        const coveBack = new THREE.Mesh(coveBackGeo, coveMat);
        coveBack.position.set(0, hM - 0.02, -halfD + 0.04);
        const coveLeftGeo = new THREE.BoxGeometry(0.03, 0.025, dM - 0.16);
        const coveLeft = new THREE.Mesh(coveLeftGeo, coveMat);
        coveLeft.position.set(-halfW + 0.04, hM - 0.02, 0);
        tempGroup.add(coveBack, coveLeft);
        tempDisposers.push(() => {
          coveBackGeo.dispose();
          coveLeftGeo.dispose();
          coveMat.dispose();
        });

        // Interior warm pendant/ceiling point light + secondary fill
        const roomPoint = new THREE.PointLight(0xffe5c4, 1.45, Math.max(wM, dM) * 3.2, 1.45);
        roomPoint.position.set(0.1, hM - 0.55, 0.1);
        tempGroup.add(roomPoint);

        const bouncePoint = new THREE.PointLight(0xfff5e8, 0.7, Math.max(wM, dM) * 3.0, 1.6);
        bouncePoint.position.set(halfW * 0.45, hM * 0.48, halfD * 0.55);
        tempGroup.add(bouncePoint);

        eng.scene.add(builtRoom.group);
        eng.scene.add(tempGroup);

        // Hide standalone stage shadow catchers
        eng.floorCatcher.visible = false;
        eng.wallCatcher.visible = false;
        eng.contactAo.visible = false;

        // Warm Corona daylight streaming diagonally across the room
        eng.renderer.setClearColor(0xf2efe9, 1);
        eng.renderer.toneMappingExposure = 0.96;
        eng.scene.environmentIntensity = 0.68;
        eng.hemiLight.groundColor.set(shell.floorTintHex || '#C9B193');
        eng.hemiLight.intensity = 0.74;
        eng.fillLight.intensity = 0.32;

        eng.keyLight.color.setHex(0xfff1dc);
        eng.keyLight.intensity = 1.62;
        eng.keyLight.position.set(halfW * 1.15, hM * 1.38, halfD * 1.15);
        eng.keyLight.target.position.set(-halfW * 0.25, hM * 0.25, -halfD * 0.25);
        eng.keyLight.target.updateMatrixWorld();

        const shadowSpan = Math.max(wM, dM) * 0.95;
        eng.keyLight.shadow.camera.left = -shadowSpan;
        eng.keyLight.shadow.camera.right = shadowSpan;
        eng.keyLight.shadow.camera.top = shadowSpan;
        eng.keyLight.shadow.camera.bottom = -shadowSpan;
        eng.keyLight.shadow.camera.near = 0.3;
        eng.keyLight.shadow.camera.far = Math.max(wM, dM) * 4.5;
        eng.keyLight.shadow.camera.updateProjectionMatrix();

        // Eye-level architectural 24mm wide-angle interior camera tucked cleanly inside front-right corner
        eng.camera.clearViewOffset();
        eng.camera.fov = 48;
        eng.camera.near = 0.08;
        eng.camera.far = 45;
        const camX = halfW * 0.88;
        const camY = Math.min(hM * 0.58, 1.62);
        const camZ = halfD * 0.9;
        eng.camera.position.set(camX, camY, camZ);
        eng.camera.lookAt(-halfW * 0.22, hM * 0.42, -halfD * 0.24);
        eng.camera.updateMatrixWorld(true);
        eng.camera.updateProjectionMatrix();

        eng.renderer.render(eng.scene, eng.camera);

        // Composite onto 1200x900 2D canvas with subtle Corona filmic polish & warm highlight bloom
        const outCanvas = previewCanvasRef.current || document.createElement('canvas');
        outCanvas.width = RENDER_W;
        outCanvas.height = RENDER_H;
        const ctx = outCanvas.getContext('2d');
        if (!ctx) throw new Error('2D canvas unavailable');

        ctx.clearRect(0, 0, RENDER_W, RENDER_H);
        ctx.save();
        ctx.filter = 'contrast(1.04) saturate(1.05)';
        ctx.drawImage(eng.renderer.domElement, 0, 0, RENDER_W, RENDER_H);
        ctx.restore();

        // Soft warm natural light bloom pass
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.075;
        ctx.filter = 'blur(12px) brightness(1.08)';
        ctx.drawImage(eng.renderer.domElement, 0, 0, RENDER_W, RENDER_H);
        ctx.restore();

        // Ultra-subtle architectural lens vignette
        const vig = ctx.createRadialGradient(
          RENDER_W * 0.5,
          RENDER_H * 0.48,
          RENDER_W * 0.34,
          RENDER_W * 0.5,
          RENDER_H * 0.5,
          RENDER_W * 0.72,
        );
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, 'rgba(22,18,14,0.11)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, RENDER_W, RENDER_H);

        const dataUrl = outCanvas.toDataURL('image/jpeg', 0.95);
        const saveRes = await fetch('/api/v1/batch-render/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ assetId: asset.id, dataUrl }),
        });
        if (!saveRes.ok) {
          const errText = await saveRes.text().catch(() => saveRes.statusText);
          throw new Error(`Save failed (${saveRes.status}): ${errText}`);
        }
        const saved = (await saveRes.json()) as { bytes?: number };

        return {
          id: asset.id,
          name: asset.name,
          stageId: 'composed_room',
          ok: true,
          bytes: saved.bytes,
        };
      } catch (err) {
        window.clearTimeout(timeoutId);
        return {
          id: asset.id,
          name: asset.name,
          stageId: 'composed_room',
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        };
      } finally {
        eng.scene.remove(tempGroup);
        for (const d of tempDisposers) d();
        if (builtRoom) {
          eng.scene.remove(builtRoom.group);
          builtRoom.dispose();
        }
        eng.renderer.setClearColor(0x000000, 0);
        eng.camera.fov = origFov;
        eng.renderer.toneMappingExposure = origExposure;
        eng.scene.environmentIntensity = origEnvIntensity;
        eng.hemiLight.intensity = origHemiIntensity;
        eng.fillLight.intensity = origFillIntensity;
        eng.camera.updateProjectionMatrix();
      }
    };

    const renderSingleAsset = async (asset: ArchitecturalAsset): Promise<RenderItemResult> => {
      if (asset.composedRoom) {
        return renderComposedRoomAsset(asset);
      }
      const eng = engineRef.current;
      if (!eng) {
        return { id: asset.id, name: asset.name, stageId: 'none', ok: false, error: 'Engine not initialized' };
      }

      const plan = selectRoomStageForAsset(asset);
      const { stage } = plan;

      let built: BuiltAssetModel | null = null;
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 95000);

      try {
        // Load Corona room stage backplate (cached)
        let stageImg = eng.stageCache.get(stage.imageUrl);
        if (!stageImg) {
          stageImg = await loadImage(stage.imageUrl);
          eng.stageCache.set(stage.imageUrl, stageImg);
        }

        const finish = resolveFinish(asset, asset.defaultFinishId);
        const pattern = resolvePattern(asset, asset.defaultPatternId);

        if (isExternalProvider(asset.modelSource?.provider)) {
          built = await loadExternalArchitecturalModel(
            asset,
            finish,
            pattern,
            {
              isSoftwareGl: false,
              maxAnisotropy: 4,
              wireframe: false,
            },
            controller.signal,
          );
        } else {
          built = buildArchitecturalAssetMesh(asset, finish, {
            isSoftwareGl: false,
            maxAnisotropy: 4,
            wireframe: false,
            pattern,
          });
        }

        window.clearTimeout(timeoutId);

        const group = built.group;
        alignCanonicalFrontOrientation(group, asset);

        const meshMaterials: Array<{ mat: THREE.Material; origColorWrite: boolean }> = [];
        group.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const m of mats) {
              if (m) {
                meshMaterials.push({ mat: m, origColorWrite: m.colorWrite });
              }
            }
          }
        });

        // Normalize position: center X/Z at 0, place bottom flush at y=0
        const rawBox = new THREE.Box3().setFromObject(group);
        if (rawBox.isEmpty()) {
          throw new Error('Empty 3D bounding box');
        }
        const rawCenter = rawBox.getCenter(new THREE.Vector3());
        group.position.x -= rawCenter.x;
        group.position.z -= rawCenter.z;
        group.position.y -= rawBox.min.y;
        group.updateMatrixWorld(true);

        const box = new THREE.Box3().setFromObject(group);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const radius = Math.max(size.length() * 0.5, 0.08);

        eng.scene.add(group);

        // Configure stage-matched lighting
        eng.hemiLight.groundColor.setHex(stage.bounceHex);
        eng.keyLight.color.setHex(stage.keyLightHex);
        eng.keyLight.intensity = stage.keyLightIntensity * 1.05;

        const keyDir = new THREE.Vector3(...stage.keyLightDir).normalize();
        eng.keyLight.position.copy(center).addScaledVector(keyDir, radius * 5.0);
        eng.keyLight.target.position.copy(center);
        eng.keyLight.target.updateMatrixWorld();

        const shadowSpan = Math.max(radius * 2.2, 0.35);
        eng.keyLight.shadow.camera.left = -shadowSpan;
        eng.keyLight.shadow.camera.right = shadowSpan;
        eng.keyLight.shadow.camera.top = shadowSpan;
        eng.keyLight.shadow.camera.bottom = -shadowSpan;
        eng.keyLight.shadow.camera.near = Math.max(0.05, radius * 0.4);
        eng.keyLight.shadow.camera.far = radius * 14;
        eng.keyLight.shadow.camera.updateProjectionMatrix();

        // Configure shadow catchers & contact AO
        const floorMatLocal = eng.floorCatcher.material as THREE.ShadowMaterial;
        const wallMatLocal = eng.wallCatcher.material as THREE.ShadowMaterial;
        const contactMatLocal = eng.contactAo.material as THREE.MeshBasicMaterial;

        const isGrounded = plan.mountMode === 'floor' || plan.mountMode === 'counter';
        const showFloorShadow = isGrounded && stage.floorShadowOpacity > 0.01;
        const showWallShadow = plan.mountMode === 'wall' || (stage.useWallShadow && !isGrounded);
        const showContactAo = isGrounded && stage.contactAoOpacity > 0.01;

        floorMatLocal.opacity = stage.floorShadowOpacity;
        wallMatLocal.opacity =
          plan.mountMode === 'wall' ? Math.max(0.24, stage.wallShadowOpacity) : stage.wallShadowOpacity;
        eng.wallCatcher.position.set(0, 0, box.min.z - Math.max(0.008, radius * 0.02));

        eng.contactAo.scale.set(
          Math.max(size.x * 1.28, 0.08),
          Math.max(size.z * 1.28, 0.08),
          1,
        );
        eng.contactAo.position.set(0, 0.0015, 0);
        contactMatLocal.opacity = stage.contactAoOpacity;

        // Place camera at calibrated architectural yaw & pitch
        const yawRad = THREE.MathUtils.degToRad(plan.yawDeg);
        const pitchRad = THREE.MathUtils.degToRad(plan.pitchDeg);
        const camDir = new THREE.Vector3(
          Math.sin(yawRad) * Math.cos(pitchRad),
          Math.sin(pitchRad),
          Math.cos(yawRad) * Math.cos(pitchRad),
        ).normalize();

        // Solve exact projected bounding fit in 3 fast iterations
        let dist = radius * 3.8;
        eng.camera.clearViewOffset();
        eng.camera.near = Math.max(0.01, radius * 0.05);
        eng.camera.far = Math.max(40, radius * 28);

        for (let iter = 0; iter < 3; iter++) {
          eng.camera.position.copy(center).addScaledVector(camDir, dist);
          eng.camera.lookAt(center);
          eng.camera.updateMatrixWorld(true);
          eng.camera.updateProjectionMatrix();

          const ext = projectBoundsScreenExtent(box, eng.camera);
          const curW = Math.max(0.02, ext.maxX - ext.minX);
          const curH = Math.max(0.02, ext.maxY - ext.minY);
          const scaleW = curW / plan.maxWidthFrac;
          const scaleH = curH / plan.maxHeightFrac;
          const ratio = Math.max(scaleW, scaleH);
          dist *= ratio;
        }

        // Final position + architectural vertical tilt-shift so floor/counter/wall/ceiling anchors align
        eng.camera.position.copy(center).addScaledVector(camDir, dist);
        eng.camera.lookAt(center);
        eng.camera.clearViewOffset();
        eng.camera.updateMatrixWorld(true);
        eng.camera.updateProjectionMatrix();

        const finalExt = projectBoundsScreenExtent(box, eng.camera);
        const offsetY = computeTiltShiftOffsetY({
          mountMode: plan.mountMode,
          projectedTopNormY: finalExt.minY,
          projectedBottomNormY: finalExt.maxY,
          anchorNormY: plan.anchorNormY,
          wallCenterNormY: stage.wallCenterNormY,
          ceilingTopNormY: stage.ceilingTopNormY,
          viewportHeightPx: RENDER_H,
        });

        eng.camera.setViewOffset(RENDER_W, RENDER_H, 0, offsetY, RENDER_W, RENDER_H);
        eng.camera.updateProjectionMatrix();

        // Composite onto 1200x900 2D canvas over untouched Corona room stage
        const outCanvas = previewCanvasRef.current || document.createElement('canvas');
        outCanvas.width = RENDER_W;
        outCanvas.height = RENDER_H;
        const ctx = outCanvas.getContext('2d');
        if (!ctx) throw new Error('2D canvas unavailable');

        // Draw untouched Corona room stage backplate (cover-fit)
        const imgAspect = stageImg.naturalWidth / Math.max(1, stageImg.naturalHeight);
        const dstAspect = RENDER_W / RENDER_H;
        let sx = 0;
        let sy = 0;
        let sw = stageImg.naturalWidth;
        let sh = stageImg.naturalHeight;
        if (imgAspect > dstAspect) {
          sw = stageImg.naturalHeight * dstAspect;
          sx = (stageImg.naturalWidth - sw) * 0.5;
        } else {
          sh = stageImg.naturalWidth / dstAspect;
          sy = (stageImg.naturalHeight - sh) * 0.5;
        }
        ctx.clearRect(0, 0, RENDER_W, RENDER_H);
        ctx.drawImage(stageImg, sx, sy, sw, sh, 0, 0, RENDER_W, RENDER_H);

        // PASS 1A: Real 3D directional shadow-catcher rendered alone & softened with Gaussian penumbra blur
        if (showFloorShadow || showWallShadow) {
          for (const entry of meshMaterials) {
            entry.mat.colorWrite = false;
          }
          eng.floorCatcher.visible = showFloorShadow;
          eng.wallCatcher.visible = showWallShadow;
          eng.contactAo.visible = false;
          eng.renderer.render(eng.scene, eng.camera);

          const sCtx = eng.shadowLayerCanvas.getContext('2d');
          if (sCtx) {
            sCtx.clearRect(0, 0, RENDER_W, RENDER_H);
            sCtx.drawImage(eng.renderer.domElement, 0, 0, RENDER_W, RENDER_H);

            ctx.save();
            ctx.filter = plan.mountMode === 'wall' ? 'blur(12px)' : 'blur(14px)';
            ctx.globalAlpha = 0.85;
            ctx.drawImage(eng.shadowLayerCanvas, 0, 0, RENDER_W, RENDER_H);
            ctx.restore();
          }

          for (const entry of meshMaterials) {
            entry.mat.colorWrite = entry.origColorWrite;
          }
        }

        // PASS 1B: Tight soft contact AO right under the footprint
        if (showContactAo) {
          group.visible = false;
          eng.floorCatcher.visible = false;
          eng.wallCatcher.visible = false;
          eng.contactAo.visible = true;
          eng.renderer.render(eng.scene, eng.camera);

          ctx.save();
          ctx.filter = 'blur(6px)';
          ctx.drawImage(eng.renderer.domElement, 0, 0, RENDER_W, RENDER_H);
          ctx.restore();

          group.visible = true;
        }

        // PASS 2: Crisp 3D subject render (with full PBR IBL + self-shadows)
        eng.floorCatcher.visible = false;
        eng.wallCatcher.visible = false;
        eng.contactAo.visible = false;
        eng.renderer.render(eng.scene, eng.camera);
        ctx.drawImage(eng.renderer.domElement, 0, 0, RENDER_W, RENDER_H);

        const dataUrl = outCanvas.toDataURL('image/jpeg', 0.97);

        const saveRes = await fetch('/api/v1/batch-render/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ assetId: asset.id, dataUrl }),
        });

        if (!saveRes.ok) {
          const errText = await saveRes.text().catch(() => saveRes.statusText);
          throw new Error(`Save failed (${saveRes.status}): ${errText}`);
        }
        const saved = (await saveRes.json()) as { bytes?: number };

        return {
          id: asset.id,
          name: asset.name,
          stageId: stage.id,
          ok: true,
          bytes: saved.bytes,
        };
      } catch (err) {
        window.clearTimeout(timeoutId);
        return {
          id: asset.id,
          name: asset.name,
          stageId: stage.id,
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        };
      } finally {
        if (built) {
          eng.scene.remove(built.group);
          built.dispose();
        }
      }
    };

    const runBatch = async (ids: string[]): Promise<RenderItemResult[]> => {
      setRunning(true);
      setProgress({ done: 0, total: ids.length });
      const assetMap = new Map(INITIAL_TURKISH_ASSETS.map((a) => [a.id, a]));
      const out: RenderItemResult[] = [];

      for (let i = 0; i < ids.length; i++) {
        const asset = assetMap.get(ids[i]);
        if (!asset) {
          out.push({ id: ids[i], name: ids[i], stageId: 'none', ok: false, error: 'Asset not found' });
          continue;
        }
        setStatus(`Render ediliyor (${i + 1}/${ids.length}): ${asset.name}`);
        const res = await renderSingleAsset(asset);
        out.push(res);
        setProgress({ done: i + 1, total: ids.length });
        setResults([...out]);
      }

      setRunning(false);
      setStatus(`Tamamlandı: ${out.filter((r) => r.ok).length}/${ids.length} başarılı`);
      return out;
    };

    window.__renderBatchAssets = runBatch;
    window.__batchStudioReady = true;
    setStatus('Hazır — 40’lı toplu 3D oda render motoru aktif.');

    return () => {
      window.__batchStudioReady = false;
      delete window.__renderBatchAssets;
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleRenderNext40 = async () => {
    if (running || !window.__renderBatchAssets) return;
    const unrendered = INITIAL_TURKISH_ASSETS.filter((a) => !VERIFIED_ROOM_RENDER_IDS.has(a.id))
      .slice(0, 40)
      .map((a) => a.id);
    await window.__renderBatchAssets(unrendered);
  };

  return (
    <div className="min-h-screen bg-[#F5F4F1] text-[#171717] p-6">
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-black/10 pb-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">
              MimarKatalog — 40&apos;lı Toplu 3D Oda Render Stüdyosu
            </h1>
            <p className="text-sm text-neutral-600 mt-1">{status}</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={running}
              onClick={handleRenderNext40}
              className="px-4 py-2 rounded-lg bg-neutral-900 text-white text-sm font-medium disabled:opacity-50 hover:bg-neutral-800"
            >
              {running
                ? `İşleniyor (${progress.done}/${progress.total})...`
                : 'Sıradaki 40 Modeli Render Et'}
            </button>
            <a
              href="/"
              className="px-3 py-2 rounded-lg border border-black/15 text-sm font-medium hover:bg-black/5"
            >
              Kataloğa Dön
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-xl border border-black/10 p-3 shadow-xs">
            <canvas
              ref={previewCanvasRef}
              width={RENDER_W}
              height={RENDER_H}
              className="w-full aspect-4/3 rounded-lg bg-neutral-100 block"
            />
          </div>
          <div className="bg-white rounded-xl border border-black/10 p-4 max-h-[540px] overflow-y-auto">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-3">
              Render Günlüğü ({results.filter((r) => r.ok).length}/{results.length})
            </h2>
            <ul className="space-y-2 text-xs">
              {results.map((r) => (
                <li
                  key={r.id}
                  className="flex items-start justify-between gap-2 border-b border-black/5 pb-1.5"
                >
                  <span className="truncate font-medium" title={r.name}>
                    {r.name}
                  </span>
                  <span className={r.ok ? 'text-emerald-700 shrink-0' : 'text-red-600 shrink-0'}>
                    {r.ok ? `${Math.round((r.bytes || 0) / 1024)} KB` : 'Hata'}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
