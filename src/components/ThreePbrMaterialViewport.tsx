import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RotateCcw, Sun, Sunset, Lightbulb, ChevronDown, ChevronUp } from 'lucide-react';
import {
  resolvePolyHavenMapUrls,
  type PbrMaterialAsset,
  type PbrTuningState,
} from '../lib/pbrMaterialLibrary';
import { createProceduralThreeTextures } from '../lib/pbrProceduralCanvas';

export type PbrPreviewMeshKind = 'sphere' | 'corner' | 'cloth' | 'slab';
export type PbrLightingPreset = 'daylight' | 'golden' | 'studio';

interface ThreePbrMaterialViewportProps {
  material: PbrMaterialAsset;
  tuning: PbrTuningState;
}

const MESH_OPTIONS: Array<{ id: PbrPreviewMeshKind; label: string }> = [
  { id: 'sphere', label: 'Shader Küre' },
  { id: 'corner', label: 'Duvar & Zemin' },
  { id: 'cloth', label: 'Kumaş Kıvrım' },
  { id: 'slab', label: 'Tezgah & Kolon' },
];

const LIGHT_OPTIONS: Array<{ id: PbrLightingPreset; label: string; icon: React.ReactNode }> = [
  { id: 'daylight', label: 'Gün Işığı', icon: <Sun className="w-3.5 h-3.5" aria-hidden="true" /> },
  { id: 'golden', label: 'Altın Saat', icon: <Sunset className="w-3.5 h-3.5" aria-hidden="true" /> },
  { id: 'studio', label: 'Stüdyo', icon: <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" /> },
];

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
  g.addColorStop(0, 'rgba(15, 17, 21, 0.34)');
  g.addColorStop(0.55, 'rgba(15, 17, 21, 0.12)');
  g.addColorStop(1, 'rgba(15, 17, 21, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds composite 3-6 part architectural preview rigs grounded at Y=0
 * so materials are inspected at authentic architectural scale & bevel angles.
 */
function buildPreviewGeometryGroup(
  kind: PbrPreviewMeshKind,
  heroMat: THREE.MeshPhysicalMaterial,
  plinthMat: THREE.MeshStandardMaterial,
  accentMetalMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const group = new THREE.Group();

  if (kind === 'sphere') {
    // Architectural Shader Ball: precision plinth + recessed core + chamfered collar + outer shader sphere
    const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.02, 0.14, 48), plinthMat);
    basePlinth.position.y = 0.07;
    basePlinth.receiveShadow = true;
    group.add(basePlinth);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.72, 0.16, 48), accentMetalMat);
    collar.position.y = 0.22;
    group.add(collar);

    const innerCore = new THREE.Mesh(new THREE.SphereGeometry(0.76, 40, 32), plinthMat);
    innerCore.position.y = 1.12;
    group.add(innerCore);

    const outerBall = new THREE.Mesh(
      new THREE.SphereGeometry(1.02, 64, 48, 0, Math.PI * 2, 0, Math.PI * 0.86),
      heroMat,
    );
    outerBall.position.y = 1.12;
    outerBall.rotation.x = 0.14;
    outerBall.castShadow = true;
    outerBall.receiveShadow = true;
    group.add(outerBall);

    const sampleRing = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.11, 24, 56), heroMat);
    sampleRing.position.y = 1.12;
    sampleRing.rotation.x = Math.PI * 0.42;
    sampleRing.castShadow = true;
    group.add(sampleRing);
  } else if (kind === 'corner') {
    // Architectural Room Corner: floor slab + back wall + side return wall + brushed metal skirting & top cap
    const floor = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.12, 2.5), heroMat);
    floor.position.set(0, 0.06, 0);
    floor.receiveShadow = true;
    group.add(floor);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.05, 0.14), heroMat);
    backWall.position.set(0, 1.12, -1.18);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    group.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.05, 2.36), heroMat);
    leftWall.position.set(-1.18, 1.12, 0.06);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    group.add(leftWall);

    // Subtle dark architectural shadow-gap skirting trim
    const skirtBack = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.08, 0.03), accentMetalMat);
    skirtBack.position.set(0.06, 0.16, -1.1);
    group.add(skirtBack);

    const skirtLeft = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 2.34), accentMetalMat);
    skirtLeft.position.set(-1.1, 0.16, 0.06);
    group.add(skirtLeft);

    // Neutral pedestal cube in corner to cast real scale shadows
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.54, 0.54), plinthMat);
    block.position.set(0.45, 0.39, 0.38);
    block.castShadow = true;
    block.receiveShadow = true;
    group.add(block);
  } else if (kind === 'cloth') {
    // Sculpted Organic Upholstery Cushion + Rounded Bolster on low walnut/matte plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.14, 1.5), plinthMat);
    plinth.position.y = 0.07;
    plinth.receiveShadow = true;
    group.add(plinth);

    const footOffsets: Array<[number, number]> = [
      [-0.92, -0.58],
      [0.92, -0.58],
      [-0.92, 0.58],
      [0.92, 0.58],
    ];
    for (const [fx, fz] of footOffsets) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.1, 16), accentMetalMat);
      foot.position.set(fx, 0.05, fz);
      group.add(foot);
    }

    // Soft sculpted cushion with subtle organic upholstery creases
    const cushionGeo = new THREE.SphereGeometry(1.0, 64, 48);
    const pos = cushionGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      // Flatten into tailored luxury sofa cushion proportions + gentle organic drape ripples
      const ripple = Math.sin(x * 5.2 + z * 3.1) * 0.032 + Math.cos(z * 6.0) * 0.02;
      x *= 1.05;
      y = y * 0.44 + ripple * (1 - Math.abs(y) * 0.4);
      z *= 0.72;
      pos.setXYZ(i, x, y, z);
    }
    cushionGeo.computeVertexNormals();
    const cushion = new THREE.Mesh(cushionGeo, heroMat);
    cushion.position.set(0, 0.58, 0.04);
    cushion.castShadow = true;
    cushion.receiveShadow = true;
    group.add(cushion);

    // Cylindrical bolster pillow resting on top-back
    const bolster = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 1.08, 16, 36), heroMat);
    bolster.rotation.z = Math.PI / 2;
    bolster.position.set(0, 1.04, -0.34);
    bolster.castShadow = true;
    bolster.receiveShadow = true;
    group.add(bolster);
  } else {
    // Architectural Countertop Slab + Fluted Column Monolith (ideal for marble, travertine, brushed metal)
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.14, 1.55), plinthMat);
    base.position.y = 0.07;
    base.receiveShadow = true;
    group.add(base);

    const slab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.28, 1.38), heroMat);
    slab.position.set(0, 0.92, 0);
    slab.castShadow = true;
    slab.receiveShadow = true;
    group.add(slab);

    const legLeft = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.64, 1.24), heroMat);
    legLeft.position.set(-0.88, 0.46, 0);
    legLeft.castShadow = true;
    legLeft.receiveShadow = true;
    group.add(legLeft);

    const legRight = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.64, 1.24), heroMat);
    legRight.position.set(0.88, 0.46, 0);
    legRight.castShadow = true;
    legRight.receiveShadow = true;
    group.add(legRight);

    const brassReveal = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.04, 1.26), accentMetalMat);
    brassReveal.position.set(0, 0.76, 0);
    group.add(brassReveal);

    const columnSample = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.74, 48), heroMat);
    columnSample.position.set(-0.32, 1.43, 0.04);
    columnSample.castShadow = true;
    columnSample.receiveShadow = true;
    group.add(columnSample);

    const sphereSample = new THREE.Mesh(new THREE.SphereGeometry(0.28, 40, 32), heroMat);
    sphereSample.position.set(0.46, 1.34, 0.08);
    sphereSample.castShadow = true;
    sphereSample.receiveShadow = true;
    group.add(sphereSample);
  }

  return group;
}

export const ThreePbrMaterialViewport: React.FC<ThreePbrMaterialViewportProps> = ({
  material,
  tuning,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [meshKind, setMeshKind] = useState<PbrPreviewMeshKind>(material.defaultPreviewMesh);
  const [lighting, setLighting] = useState<PbrLightingPreset>('daylight');
  const [dockOpen, setDockOpen] = useState(true);
  const [loadingMaps, setLoadingMaps] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  // Keep default preview mesh synced when switching material
  useEffect(() => {
    setMeshKind(material.defaultPreviewMesh);
  }, [material.id, material.defaultPreviewMesh]);

  // Refs to imperative Three.js handles (never tear down WebGLRenderer on prop changes!)
  const engineRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    heroMat: THREE.MeshPhysicalMaterial;
    plinthMat: THREE.MeshStandardMaterial;
    accentMetalMat: THREE.MeshStandardMaterial;
    keyLight: THREE.DirectionalLight;
    fillLight: THREE.HemisphereLight;
    rimLight: THREE.DirectionalLight;
    subjectAnchor: THREE.Group;
    isSoftwareGl: boolean;
    activeTextures: THREE.Texture[];
    requestRender: () => void;
    resetCamera: () => void;
    loadToken: number;
  } | null>(null);

  // 1. Mount WebGLRenderer + Scene + RoomEnvironment ONCE
  useEffect(() => {
    const mount = containerRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#F3F4F6');
    scene.fog = new THREE.Fog('#F3F4F6', 11, 24);

    // Mandatory Studio PMREM Environment Reflection (makes metals, marble, glass realistic!)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const width = Math.max(320, mount.clientWidth || 640);
    const height = Math.max(300, mount.clientHeight || 420);
    renderer.setSize(width, height, false);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 45);
    camera.position.set(3.45, 2.55, 3.85);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.58, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 1.85;
    controls.maxDistance = 8.2;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.update();

    // 3-Point Warm/Cool Architectural Lighting Rig
    const keyLight = new THREE.DirectionalLight('#FFF7EA', 2.45);
    keyLight.position.set(4.8, 6.6, 4.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -3;
    keyLight.shadow.camera.right = 3;
    keyLight.shadow.camera.top = 3;
    keyLight.shadow.camera.bottom = -3;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const fillLight = new THREE.HemisphereLight('#DCEBFF', '#D6CEC4', 0.92);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#EEF4FF', 1.15);
    rimLight.position.set(-4.2, 3.5, -3.5);
    scene.add(rimLight);

    // Ground Contact Shadow Plane (prevents floating look on every device)
    const contactTex = createContactShadowTexture();
    const contactPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 4.4),
      new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      }),
    );
    contactPlane.rotation.x = -Math.PI / 2;
    contactPlane.position.y = -0.005;
    scene.add(contactPlane);

    const heroMat = new THREE.MeshPhysicalMaterial({
      color: '#ECEAE5',
      roughness: 0.4,
      metalness: 0.0,
      envMapIntensity: 1.05,
    });

    const plinthMat = new THREE.MeshStandardMaterial({
      color: '#2E3036',
      roughness: 0.56,
      metalness: 0.14,
    });

    const accentMetalMat = new THREE.MeshStandardMaterial({
      color: '#4B4E54',
      roughness: 0.34,
      metalness: 0.85,
    });

    const subjectAnchor = new THREE.Group();
    scene.add(subjectAnchor);

    // On-demand coalesced rendering + software-WebGL afterDraw fence sync
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 65);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        controls.update();
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty && !disposed) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    const resetCamera = () => {
      camera.position.set(3.45, 2.55, 3.85);
      controls.target.set(0, 0.58, 0);
      controls.update();
      requestRender();
    };

    controls.addEventListener('change', requestRender);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || disposed) return;
      const w = Math.max(300, Math.floor(entry.contentRect.width));
      const h = Math.max(260, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      requestRender();
    });
    ro.observe(mount);

    engineRef.current = {
      renderer,
      scene,
      camera,
      controls,
      heroMat,
      plinthMat,
      accentMetalMat,
      keyLight,
      fillLight,
      rimLight,
      subjectAnchor,
      isSoftwareGl,
      activeTextures: [],
      requestRender,
      resetCamera,
      loadToken: 0,
    };

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.removeEventListener('change', requestRender);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      engineRef.current?.activeTextures.forEach((t) => t.dispose());
      contactTex.dispose();
      envTex.dispose();
      heroMat.dispose();
      plinthMat.dispose();
      accentMetalMat.dispose();
      renderer.dispose();
      engineRef.current = null;
    };
  }, []);

  // 2. Rebuild Preview Geometry when meshKind changes
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    while (eng.subjectAnchor.children.length > 0) {
      const child = eng.subjectAnchor.children[0];
      eng.subjectAnchor.remove(child);
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          (obj as THREE.Mesh).geometry.dispose();
        }
      });
    }
    const nextGroup = buildPreviewGeometryGroup(
      meshKind,
      eng.heroMat,
      eng.plinthMat,
      eng.accentMetalMat,
    );
    eng.subjectAnchor.add(nextGroup);
    eng.requestRender();
  }, [meshKind]);

  // 3. Apply Lighting Preset
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    if (lighting === 'daylight') {
      eng.scene.background = new THREE.Color('#F3F4F6');
      eng.scene.fog = new THREE.Fog('#F3F4F6', 11, 24);
      eng.keyLight.color.set('#FFF9F0');
      eng.keyLight.intensity = 2.25;
      eng.keyLight.position.set(4.5, 6.2, 4.0);
      eng.fillLight.color.set('#DCEBFF');
      eng.fillLight.groundColor.set('#D6CEC4');
      eng.fillLight.intensity = 0.95;
      eng.rimLight.color.set('#EEF4FF');
      eng.rimLight.intensity = 0.85;
      eng.renderer.toneMappingExposure = 1.08;
    } else if (lighting === 'golden') {
      eng.scene.background = new THREE.Color('#EFE9E1');
      eng.scene.fog = new THREE.Fog('#EFE9E1', 11, 24);
      eng.keyLight.color.set('#FFCA88');
      eng.keyLight.intensity = 2.65;
      eng.keyLight.position.set(5.8, 2.35, 3.2);
      eng.fillLight.color.set('#B9CBE6');
      eng.fillLight.groundColor.set('#8F765B');
      eng.fillLight.intensity = 0.72;
      eng.rimLight.color.set('#FFE0B8');
      eng.rimLight.intensity = 1.1;
      eng.renderer.toneMappingExposure = 1.04;
    } else {
      eng.scene.background = new THREE.Color('#EAECEF');
      eng.scene.fog = new THREE.Fog('#EAECEF', 11, 24);
      eng.keyLight.color.set('#FFFFFF');
      eng.keyLight.intensity = 1.95;
      eng.keyLight.position.set(2.8, 6.5, 4.4);
      eng.fillLight.color.set('#F5F7FA');
      eng.fillLight.groundColor.set('#C9CDD4');
      eng.fillLight.intensity = 1.15;
      eng.rimLight.color.set('#FFFFFF');
      eng.rimLight.intensity = 1.0;
      eng.renderer.toneMappingExposure = 1.06;
    }
    eng.requestRender();
  }, [lighting]);

  // 4. Load Material Textures (Real Poly Haven CC0 1K PBR Maps OR Procedural Synthesized Canvases)
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;

    const token = ++eng.loadToken;
    const mat = eng.heroMat;

    // Dispose prior material textures cleanly
    eng.activeTextures.forEach((t) => t.dispose());
    eng.activeTextures = [];
    mat.map = null;
    mat.normalMap = null;
    mat.bumpMap = null;
    mat.roughnessMap = null;
    mat.aoMap = null;
    mat.aoMapIntensity = 0;

    // Set base physical properties immediately for zero-flash responsiveness
    mat.color.set(material.baseHex);
    mat.metalness = material.metalness;
    mat.roughness = Math.min(1, Math.max(0.03, material.roughness * tuning.roughnessMultiplier));
    mat.ior = material.ior;
    mat.clearcoat = material.clearcoat ?? 0;
    mat.clearcoatRoughness = material.clearcoatRoughness ?? 0.1;
    mat.sheen = material.sheen ?? 0;
    mat.sheenRoughness = material.sheenRoughness ?? 0.5;
    mat.sheenColor.set(material.baseHex).offsetHSL(0, 0, 0.08);
    mat.anisotropy = material.anisotropy ?? 0;

    // Handle transmissive architectural glass cleanly on both GPU and Software WebGL
    if ((material.transmission ?? 0) > 0.2) {
      mat.transmission = eng.isSoftwareGl ? 0 : material.transmission ?? 0.85;
      mat.transparent = true;
      mat.opacity = eng.isSoftwareGl ? 0.55 : 1.0;
      mat.thickness = 0.25;
    } else {
      mat.transmission = 0;
      mat.transparent = false;
      mat.opacity = 1.0;
      mat.thickness = 0;
    }

    const baseRepeat = Math.max(1, Number((2.0 * tuning.uvScale).toFixed(2)));
    const maxAniso = eng.renderer.capabilities.getMaxAnisotropy();

    if (material.sourceKind === 'procedural-cycles') {
      setLoadingMaps(false);
      const { map, normalMap, roughnessMap, aoMap } = createProceduralThreeTextures(
        material,
        maxAniso,
        baseRepeat,
      );
      eng.activeTextures = [map, normalMap, roughnessMap, aoMap];
      mat.map = map;
      mat.normalMap = normalMap;
      const ns = Math.max(0.15, material.normalStrength * tuning.normalStrength);
      mat.normalScale.set(ns, ns);
      mat.roughnessMap = roughnessMap;
      mat.roughness = Math.min(1.5, Math.max(0.15, tuning.roughnessMultiplier));
      mat.aoMap = aoMap;
      mat.aoMapIntensity = 0.62;
      // Apply neutral white or user tint
      const tinted = new THREE.Color('#FFFFFF').lerp(
        new THREE.Color(tuning.tintHex),
        tuning.tintStrength,
      );
      mat.color.copy(tinted);
      mat.needsUpdate = true;
      eng.requestRender();
      return;
    }

    if (material.polyHaven) {
      setLoadingMaps(true);
      const urls = resolvePolyHavenMapUrls(material.polyHaven, '1k');
      const loader = new THREE.TextureLoader();
      loader.setCrossOrigin('anonymous');

      const loadTex = (url: string, isColor: boolean) =>
        new Promise<THREE.Texture | null>((resolve) => {
          loader.load(
            url,
            (tex) => {
              tex.wrapS = THREE.RepeatWrapping;
              tex.wrapT = THREE.RepeatWrapping;
              tex.repeat.set(baseRepeat, baseRepeat);
              tex.anisotropy = Math.min(8, maxAniso);
              tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
              tex.needsUpdate = true;
              resolve(tex);
            },
            undefined,
            () => resolve(null),
          );
        });

      Promise.all([
        loadTex(urls.diffuseUrl, true),
        loadTex(urls.normalGlUrl, false),
        loadTex(urls.roughnessUrl, false),
      ]).then(([diff, nor, rough]) => {
        if (!engineRef.current || engineRef.current.loadToken !== token) {
          diff?.dispose();
          nor?.dispose();
          rough?.dispose();
          return;
        }
        const loaded: THREE.Texture[] = [];
        if (diff) {
          mat.map = diff;
          loaded.push(diff);
          const tinted = new THREE.Color('#FFFFFF').lerp(
            new THREE.Color(tuning.tintHex),
            tuning.tintStrength,
          );
          mat.color.copy(tinted);
        }
        if (nor) {
          mat.normalMap = nor;
          const ns = material.normalStrength * tuning.normalStrength;
          mat.normalScale.set(ns, ns);
          loaded.push(nor);
        }
        if (rough) {
          mat.roughnessMap = rough;
          mat.roughness = Math.min(1.5, Math.max(0.15, tuning.roughnessMultiplier));
          loaded.push(rough);
        }
        engineRef.current.activeTextures = loaded;
        mat.needsUpdate = true;
        setLoadingMaps(false);
        engineRef.current.requestRender();
      });
    }
  }, [material.id]);

  // 5. Real-time parameter updates (UV scale, roughness, normal/bump, color tint) without re-fetching maps!
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    const mat = eng.heroMat;
    const repeat = Math.max(0.5, Number((2.0 * tuning.uvScale).toFixed(2)));
    for (const tex of eng.activeTextures) {
      tex.repeat.set(repeat, repeat);
      tex.needsUpdate = true;
    }
    if (mat.map) {
      const tinted = new THREE.Color('#FFFFFF').lerp(
        new THREE.Color(tuning.tintHex),
        tuning.tintStrength,
      );
      mat.color.copy(tinted);
    } else {
      const tinted = new THREE.Color(material.baseHex).lerp(
        new THREE.Color(tuning.tintHex),
        tuning.tintStrength,
      );
      mat.color.copy(tinted);
    }
    mat.roughness = mat.roughnessMap
      ? Math.min(1.5, Math.max(0.15, tuning.roughnessMultiplier))
      : Math.min(1, Math.max(0.03, material.roughness * tuning.roughnessMultiplier));
    const ns = material.normalStrength * tuning.normalStrength;
    mat.normalScale.set(ns, ns);
    mat.bumpScale = 0.032 * ns;
    eng.requestRender();
  }, [
    tuning.uvScale,
    tuning.roughnessMultiplier,
    tuning.normalStrength,
    tuning.tintHex,
    tuning.tintStrength,
    material.baseHex,
    material.roughness,
    material.normalStrength,
  ]);

  return (
    <div
      data-testid="pbr-3d-viewport"
      className="relative w-full h-[380px] sm:h-[440px] lg:h-[490px] bg-[#F3F4F6] rounded-lg border border-[#E5E7EB] overflow-hidden select-none"
    >
      {/* Dedicated isolated WebGL mount container */}
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Top-left minimal architectural specimen label */}
      <div className="pointer-events-none absolute top-3.5 left-4 z-10 flex flex-col gap-0.5">
        <span className="text-[11px] font-medium text-[#52525B] bg-white/90 px-2 py-0.5 rounded border border-[#E5E7EB] w-fit tabular-nums">
          {material.tileSizeCm.width}×{material.tileSizeCm.height} cm ·{' '}
          {material.sourceKind === 'polyhaven-cc0' ? 'Poly Haven CC0 PBR' : 'Cycles Prosedürel'}
        </span>
        {loadingMaps && (
          <span className="text-[11px] text-[#2563EB] bg-white/95 px-2 py-0.5 rounded border border-[#DBEAFE] w-fit">
            PBR haritaları yükleniyor…
          </span>
        )}
      </div>

      {/* Fallback message if WebGL context is lost */}
      {contextLost && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#F3F4F6] text-xs text-[#52525B]">
          WebGL önizleme bağlamı yenileniyor…
        </div>
      )}

      {/* Collapsible Unified Bottom Control Dock (Zero side-panel occlusion, no backdrop-filter over WebGL) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center max-w-[95%]">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          aria-expanded={dockOpen}
          className="mb-1 inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-medium text-[#3F3F46] bg-white/95 hover:bg-white border border-[#E5E7EB] rounded-md shadow-xs cursor-pointer transition-colors"
        >
          {dockOpen ? (
            <>
              <ChevronDown className="w-3 h-3" aria-hidden="true" />
              Kontrolleri Gizle
            </>
          ) : (
            <>
              <ChevronUp className="w-3 h-3" aria-hidden="true" />
              3D Önizleme Ayarları
            </>
          )}
        </button>

        {dockOpen && (
          <div className="flex flex-wrap items-center justify-center gap-2 px-2.5 py-1.5 bg-white/95 border border-[#E5E7EB] rounded-lg shadow-sm">
            {/* Preview Mesh Switcher */}
            <div role="group" aria-label="Önizleme geometrisi" className="flex items-center gap-1">
              {MESH_OPTIONS.map((opt) => {
                const active = meshKind === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMeshKind(opt.id)}
                    aria-pressed={active}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#09090B] text-white'
                        : 'text-[#52525B] hover:text-[#09090B] hover:bg-[#F4F4F5]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="hidden sm:block w-px h-4 bg-[#E5E7EB]" aria-hidden="true" />

            {/* Lighting Rig Switcher */}
            <div role="group" aria-label="Işık senaryosu" className="flex items-center gap-1">
              {LIGHT_OPTIONS.map((opt) => {
                const active = lighting === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLighting(opt.id)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#2563EB] text-white'
                        : 'text-[#52525B] hover:text-[#09090B] hover:bg-[#F4F4F5]'
                    }`}
                  >
                    {opt.icon}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="hidden sm:block w-px h-4 bg-[#E5E7EB]" aria-hidden="true" />

            {/* Reset Camera */}
            <button
              type="button"
              onClick={() => engineRef.current?.resetCamera()}
              aria-label="Kamerayı sıfırla"
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#52525B] hover:text-[#09090B] hover:bg-[#F4F4F5] rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Sıfırla</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
