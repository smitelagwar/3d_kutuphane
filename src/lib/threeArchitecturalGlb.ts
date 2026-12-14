import * as THREE from 'three';
import { TURKISH_PBR_MATERIALS, type PbrMaterialAsset } from './pbrMaterialLibrary';
import type {
  CompiledFloorplan,
  CompiledStory,
  CompiledWall,
  Triangle2DCm,
  Vec2Cm,
} from './floorplanTypes';
import type {
  ApartmentFacadeWindowSpec,
  ApartmentRectCm,
  CompiledApartmentBuilding,
} from './apartmentTypes';
import { threeObjectToGlbBuffer } from './serverThreeGlbExporter';

// ============================================================================
// COORDINATE CONVERSION (Blender Z-up cm -> Three.js Y-up meters)
//   x_three =  x_cm / 100
//   y_three =  z_cm / 100
//   z_three = -y_cm / 100
// Right-handedness preserved (pure -90deg rotation around X axis).
// ============================================================================

export function blenderCmToThreeM(xCm: number, yCm: number, zCm: number): [number, number, number] {
  return [
    Number((xCm / 100).toFixed(4)),
    Number((zCm / 100).toFixed(4)),
    Number((-yCm / 100).toFixed(4)),
  ];
}

export function blenderMetersToThreeM(xM: number, yM: number, zM: number): [number, number, number] {
  return [
    Number(xM.toFixed(4)),
    Number(zM.toFixed(4)),
    Number((-yM).toFixed(4)),
  ];
}

// ============================================================================
// MATERIAL REGISTRY HELPER (resolves real MimarKatalog PBR definitions)
// ============================================================================

const pbrById = new Map<string, PbrMaterialAsset>(
  TURKISH_PBR_MATERIALS.map((m) => [m.id, m]),
);

class ArchMaterialBank {
  private readonly cache = new Map<string, THREE.MeshStandardMaterial>();
  private readonly disposables: THREE.Material[] = [];

  getByPbrId(
    materialId: string | undefined,
    fallbackHex: string,
    fallbackRoughness = 0.65,
    fallbackMetalness = 0.04,
  ): THREE.MeshStandardMaterial {
    const key = materialId ? `pbr:${materialId}` : `hex:${fallbackHex}:${fallbackRoughness}:${fallbackMetalness}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    const pbr = materialId ? pbrById.get(materialId) : undefined;
    const mat = new THREE.MeshStandardMaterial({
      name: pbr ? `MK_${pbr.slug}` : `MK_${key}`,
      color: new THREE.Color(pbr?.baseHex ?? fallbackHex),
      roughness: THREE.MathUtils.clamp(pbr?.roughness ?? fallbackRoughness, 0.06, 0.98),
      metalness: THREE.MathUtils.clamp(pbr?.metalness ?? fallbackMetalness, 0, 1),
    });
    if (pbr && pbr.transmission && pbr.transmission > 0.25) {
      mat.transparent = true;
      mat.opacity = THREE.MathUtils.clamp(1 - pbr.transmission * 0.65, 0.22, 0.55);
      mat.side = THREE.DoubleSide;
    }
    this.cache.set(key, mat);
    this.disposables.push(mat);
    return mat;
  }

  getSpecial(
    key: string,
    params: THREE.MeshStandardMaterialParameters,
  ): THREE.MeshStandardMaterial {
    const existing = this.cache.get(`sp:${key}`);
    if (existing) return existing;
    const mat = new THREE.MeshStandardMaterial({ name: `MK_${key}`, ...params });
    this.cache.set(`sp:${key}`, mat);
    this.disposables.push(mat);
    return mat;
  }

  dispose() {
    for (const m of this.disposables) m.dispose();
    this.disposables.length = 0;
    this.cache.clear();
  }
}

// ============================================================================
// GEOMETRY PRIMITIVE HELPERS
// ============================================================================

function createAxisAlignedBoxCm(
  x0Cm: number,
  y0Cm: number,
  x1Cm: number,
  y1Cm: number,
  z0Cm: number,
  z1Cm: number,
  mat: THREE.Material,
  name: string,
  geos: THREE.BufferGeometry[],
): THREE.Mesh | null {
  const minX = Math.min(x0Cm, x1Cm) / 100;
  const maxX = Math.max(x0Cm, x1Cm) / 100;
  const minY = Math.min(z0Cm, z1Cm) / 100;
  const maxY = Math.max(z0Cm, z1Cm) / 100;
  const minZ = -Math.max(y0Cm, y1Cm) / 100;
  const maxZ = -Math.min(y0Cm, y1Cm) / 100;

  const w = maxX - minX;
  const h = maxY - minY;
  const d = maxZ - minZ;
  if (w < 0.002 || h < 0.002 || d < 0.002) return null;

  const geo = new THREE.BoxGeometry(w, h, d);
  geos.push(geo);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.position.set((minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createRectSlabCm(
  rect: ApartmentRectCm,
  zBottomCm: number,
  zTopCm: number,
  mat: THREE.Material,
  name: string,
  geos: THREE.BufferGeometry[],
): THREE.Mesh | null {
  return createAxisAlignedBoxCm(
    rect.xCm,
    rect.yCm,
    rect.xCm + rect.widthCm,
    rect.yCm + rect.depthCm,
    zBottomCm,
    zTopCm,
    mat,
    name,
    geos,
  );
}

/**
 * Creates a horizontal triangulated surface mesh from Blender 2D cm triangles.
 * Preserves outward +Y normal (floor) or downward -Y normal (ceiling) cleanly.
 */
function createTriangulatedPlaneCm(
  trianglesCm: Triangle2DCm[],
  zCm: number,
  facing: 'up' | 'down',
  mat: THREE.Material,
  name: string,
  geos: THREE.BufferGeometry[],
): THREE.Mesh | null {
  if (!trianglesCm || trianglesCm.length === 0) return null;
  const positions = new Float32Array(trianglesCm.length * 9);
  const normals = new Float32Array(trianglesCm.length * 9);
  const uvs = new Float32Array(trianglesCm.length * 6);
  const y = zCm / 100;
  const ny = facing === 'up' ? 1 : -1;

  for (let i = 0; i < trianglesCm.length; i += 1) {
    const { a, b, c } = trianglesCm[i];
    // Ensure triangle signed area in Blender XY is positive (CCW) before emitting
    const signed2 = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const ordered: [Vec2Cm, Vec2Cm, Vec2Cm] =
      facing === 'up'
        ? signed2 >= 0
          ? [a, b, c]
          : [a, c, b]
        : signed2 >= 0
          ? [a, c, b]
          : [a, b, c];

    for (let k = 0; k < 3; k += 1) {
      const pt = ordered[k];
      const pi = i * 9 + k * 3;
      const ui = i * 6 + k * 2;
      positions[pi] = pt[0] / 100;
      positions[pi + 1] = y;
      positions[pi + 2] = -pt[1] / 100;
      normals[pi] = 0;
      normals[pi + 1] = ny;
      normals[pi + 2] = 0;
      uvs[ui] = pt[0] / 100;
      uvs[ui + 1] = pt[1] / 100;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geos.push(geo);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.receiveShadow = true;
  mesh.castShadow = facing === 'up';
  return mesh;
}

/**
 * Places a local box defined in wall-space (u along tangent, v along normal, z vertical)
 * into Three.js Y-up world coordinates with guaranteed right-handed outward normals.
 */
function createOrientedWallBoxCm(
  originCm: Vec2Cm,
  tangent: Vec2Cm,
  normal: Vec2Cm,
  u0Cm: number,
  u1Cm: number,
  v0Cm: number,
  v1Cm: number,
  z0Cm: number,
  z1Cm: number,
  mat: THREE.Material,
  name: string,
  geos: THREE.BufferGeometry[],
): THREE.Mesh | null {
  const lenU = Math.abs(u1Cm - u0Cm) / 100;
  const thickV = Math.abs(v1Cm - v0Cm) / 100;
  const heightZ = Math.abs(z1Cm - z0Cm) / 100;
  if (lenU < 0.002 || thickV < 0.002 || heightZ < 0.002) return null;

  const uMid = (u0Cm + u1Cm) / 2;
  const vMid = (v0Cm + v1Cm) / 2;
  const zMid = (z0Cm + z1Cm) / 2;

  const wxCm = originCm[0] + tangent[0] * uMid + normal[0] * vMid;
  const wyCm = originCm[1] + tangent[1] * uMid + normal[1] * vMid;

  const uAxis = new THREE.Vector3(tangent[0], 0, -tangent[1]).normalize();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const vAxis = new THREE.Vector3(normal[0], 0, -normal[1]).normalize();
  // Guarantee right-handed orthonormal basis (det = +1) so BoxGeometry faces are never inverted
  const cross = new THREE.Vector3().crossVectors(uAxis, yAxis);
  if (cross.dot(vAxis) < 0) {
    vAxis.negate();
  }

  const rotMat = new THREE.Matrix4().makeBasis(uAxis, yAxis, vAxis);
  const quat = new THREE.Quaternion().setFromRotationMatrix(rotMat);

  const geo = new THREE.BoxGeometry(lenU, heightZ, thickV);
  geos.push(geo);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.position.set(wxCm / 100, zMid / 100, -wyCm / 100);
  mesh.quaternion.copy(quat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createOrientedRunCm(
  startCm: Vec2Cm,
  endCm: Vec2Cm,
  inwardNormal: Vec2Cm,
  thicknessCm: number,
  z0Cm: number,
  z1Cm: number,
  mat: THREE.Material,
  name: string,
  geos: THREE.BufferGeometry[],
): THREE.Mesh | null {
  const dx = endCm[0] - startCm[0];
  const dy = endCm[1] - startCm[1];
  const len = Math.hypot(dx, dy);
  if (len < 1) return null;
  const tangent: Vec2Cm = [dx / len, dy / len];
  return createOrientedWallBoxCm(
    startCm,
    tangent,
    inwardNormal,
    0,
    len,
    0,
    thicknessCm,
    z0Cm,
    z1Cm,
    mat,
    name,
    geos,
  );
}

// ============================================================================
// 1. FLOORPLAN SHELL COMPILER -> THREE.JS GROUP & GLB
// ============================================================================

export interface FloorplanThreeSceneDescriptor {
  coordinateSystem: 'world_meters_y_up';
  projectName: string;
  valid: boolean;
  metrics: CompiledFloorplan['metrics'];
  stories: Array<{
    storyIndex: number;
    name: string;
    floorElevationM: number;
    ceilingHeightM: number;
    rooms: Array<{
      id: string;
      name: string;
      areaM2: number;
      centerM: [number, number, number];
      boundsM: {
        minX: number;
        maxX: number;
        minZ: number;
        maxZ: number;
        floorY: number;
        ceilingY: number;
      };
      floorMaterialId: string;
      wallMaterialId: string;
    }>;
  }>;
  cameras: Array<{
    id: string;
    label: string;
    kind: 'interior' | 'exterior';
    positionM: [number, number, number];
    targetM: [number, number, number];
    fovDeg: number;
  }>;
  referencedMaterialIds: string[];
}

function lensMmToVerticalFovDeg(lensMm: number): number {
  // Standard 36x24mm full-frame sensor -> vertical FOV = 2 * atan(24 / (2 * lensMm))
  const fovRad = 2 * Math.atan(12 / Math.max(12, lensMm));
  return Number(THREE.MathUtils.radToDeg(fovRad).toFixed(1));
}

export function buildFloorplanThreeSceneDescriptor(
  compiled: CompiledFloorplan,
): FloorplanThreeSceneDescriptor {
  return {
    coordinateSystem: 'world_meters_y_up',
    projectName: compiled.projectName,
    valid: compiled.valid,
    metrics: compiled.metrics,
    stories: compiled.stories.map((story) => ({
      storyIndex: story.storyIndex,
      name: story.name,
      floorElevationM: Number((story.floorElevationCm / 100).toFixed(4)),
      ceilingHeightM: Number((story.ceilingHeightCm / 100).toFixed(4)),
      rooms: story.rooms.map((room) => ({
        id: room.id,
        name: room.name,
        areaM2: room.areaM2,
        centerM: blenderCmToThreeM(
          room.centroidCm[0],
          room.centroidCm[1],
          story.floorElevationCm,
        ),
        boundsM: {
          minX: Number((room.boundsCm.minX / 100).toFixed(4)),
          maxX: Number((room.boundsCm.maxX / 100).toFixed(4)),
          minZ: Number((-room.boundsCm.maxY / 100).toFixed(4)),
          maxZ: Number((-room.boundsCm.minY / 100).toFixed(4)),
          floorY: Number((story.floorElevationCm / 100).toFixed(4)),
          ceilingY: Number(((story.floorElevationCm + story.ceilingHeightCm) / 100).toFixed(4)),
        },
        floorMaterialId: room.floorMaterialId,
        wallMaterialId: room.wallMaterialId,
      })),
    })),
    cameras: compiled.cameras.map((cam) => ({
      id: cam.id,
      label: cam.label,
      kind: cam.kind,
      positionM: blenderCmToThreeM(cam.locationCm[0], cam.locationCm[1], cam.locationCm[2]),
      targetM: blenderCmToThreeM(cam.targetCm[0], cam.targetCm[1], cam.targetCm[2]),
      fovDeg: lensMmToVerticalFovDeg(cam.lensMm),
    })),
    referencedMaterialIds: compiled.metrics.referencedMaterialIds,
  };
}

export function buildFloorplanThreeGroup(compiled: CompiledFloorplan): {
  group: THREE.Group;
  dispose: () => void;
} {
  const root = new THREE.Group();
  root.name = `Floorplan_${compiled.projectName.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  const geos: THREE.BufferGeometry[] = [];
  const mats = new ArchMaterialBank();

  const glassMat = mats.getSpecial('Arch_LowE_Glass', {
    color: '#B8D4E3',
    roughness: 0.08,
    metalness: 0.08,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
  });
  const coveLedMat = mats.getSpecial('Arch_CoveLED_3000K', {
    color: '#FFF3DA',
    emissive: '#FFD699',
    emissiveIntensity: 1.0,
    roughness: 0.2,
  });
  const brassHardwareMat = mats.getSpecial('Arch_Brass_Handle', {
    color: '#C4A267',
    roughness: 0.24,
    metalness: 0.9,
  });
  const metalRailMat = mats.getSpecial('Arch_Metal_Rail', {
    color: '#25282D',
    roughness: 0.36,
    metalness: 0.78,
  });
  const slabConcreteMat = mats.getByPbrId('tr-pbr-brut-mimari-beton', '#B4B0A8', 0.85, 0.02);

  const buildStory = (story: CompiledStory) => {
    const storyGroup = new THREE.Group();
    storyGroup.name = `Story_${story.storyIndex}_${story.name.replace(/\s+/g, '_')}`;
    const zBase = story.floorElevationCm;
    const zCeil = zBase + story.ceilingHeightCm;

    // 1. Structural floor slab underside + rooms floor & ceiling
    if (story.structuralSlabTrianglesCm.length > 0) {
      const slabUnder = createTriangulatedPlaneCm(
        story.structuralSlabTrianglesCm,
        zBase - story.slabThicknessCm,
        'down',
        slabConcreteMat,
        `Story_${story.storyIndex}_StructuralSlabBottom`,
        geos,
      );
      if (slabUnder) storyGroup.add(slabUnder);
    }

    for (const room of story.rooms) {
      const roomGroup = new THREE.Group();
      roomGroup.name = `Room_${room.id}`;

      const floorMat = mats.getByPbrId(room.floorMaterialId, '#C9A882', 0.48, 0.02);
      const floorMesh = createTriangulatedPlaneCm(
        room.floorTrianglesCm,
        zBase,
        'up',
        floorMat,
        `Floor_${room.id}`,
        geos,
      );
      if (floorMesh) roomGroup.add(floorMesh);

      const ceilMat = mats.getByPbrId(room.ceilingMaterialId, '#F3F1EC', 0.9, 0.0);
      const ceilMesh = createTriangulatedPlaneCm(
        room.ceilingTrianglesCm,
        zCeil,
        'down',
        ceilMat,
        `Ceiling_${room.id}`,
        geos,
      );
      if (ceilMesh) roomGroup.add(ceilMesh);

      // Baseboards
      for (const bb of room.baseboardRuns) {
        const bbMat = mats.getByPbrId(bb.materialId, '#EFECE6', 0.42, 0.02);
        const bbMesh = createOrientedRunCm(
          bb.startCm,
          bb.endCm,
          bb.inwardNormal,
          bb.thicknessCm,
          zBase,
          zBase + bb.heightCm,
          bbMat,
          `Baseboard_${room.id}_${bb.edgeIndex}`,
          geos,
        );
        if (bbMesh) roomGroup.add(bbMesh);
      }

      // Curtain pelmets
      for (const cp of room.curtainPelmets) {
        const cpMesh = createOrientedRunCm(
          cp.startCm,
          cp.endCm,
          cp.inwardNormal,
          cp.depthCm,
          zCeil - cp.heightCm,
          zCeil,
          ceilMat,
          `CurtainPelmet_${room.id}_${cp.edgeIndex}`,
          geos,
        );
        if (cpMesh) roomGroup.add(cpMesh);
      }

      // Dropped ceiling perimeter band & cove LED
      if (room.droppedCeiling && room.droppedCeiling.outerPolyCm.length >= 3) {
        const dc = room.droppedCeiling;
        const poly = dc.outerPolyCm;
        const inner = dc.innerPolyCm;
        const bandW = compiled.defaults.droppedCeiling.bandWidthCm;
        for (let ei = 0; ei < poly.length; ei += 1) {
          const p0 = poly[ei];
          const p1 = poly[(ei + 1) % poly.length];
          const dx = p1[0] - p0[0];
          const dy = p1[1] - p0[1];
          const len = Math.hypot(dx, dy);
          if (len < 10) continue;
          const inward: Vec2Cm = [-dy / len, dx / len];
          const dropMesh = createOrientedRunCm(
            p0,
            p1,
            inward,
            bandW,
            zCeil - dc.dropCm,
            zCeil,
            ceilMat,
            `DroppedCeiling_${room.id}_${ei}`,
            geos,
          );
          if (dropMesh) roomGroup.add(dropMesh);

          if (dc.ledEnabled && inner.length === poly.length) {
            const q0 = inner[ei];
            const q1 = inner[(ei + 1) % inner.length];
            const ledMesh = createOrientedRunCm(
              q0,
              q1,
              inward,
              2.2,
              zCeil - dc.dropCm + 1.5,
              zCeil - dc.dropCm + 3.5,
              coveLedMat,
              `CoveLED_${room.id}_${ei}`,
              geos,
            );
            if (ledMesh) roomGroup.add(ledMesh);
          }
        }
      }

      storyGroup.add(roomGroup);
    }

    // 2. Zero-Boolean Walls + Doors + Windows + Niches
    const addWall = (wall: CompiledWall) => {
      const wallGroup = new THREE.Group();
      wallGroup.name = `Wall_${wall.id}`;

      const wallMat = mats.getByPbrId(
        wall.kind === 'exterior' ? wall.outerMaterialId : wall.innerMaterialId,
        wall.kind === 'exterior' ? '#DFDAD0' : '#ECE9E2',
        0.82,
        0.02,
      );

      for (let bi = 0; bi < wall.solidBoxes.length; bi += 1) {
        const box = wall.solidBoxes[bi];
        const segMat =
          box.role === 'niche_back'
            ? mats.getByPbrId(box.posSideMaterialId, '#D8CFC2', 0.65, 0.02)
            : wallMat;
        const mesh = createOrientedWallBoxCm(
          wall.trimmedStartCm,
          wall.tangent,
          wall.normal,
          box.u0Cm,
          box.u1Cm,
          box.v0Cm,
          box.v1Cm,
          zBase + box.z0Cm,
          zBase + box.z1Cm,
          segMat,
          `Wall_${wall.id}_${box.role}_${bi}`,
          geos,
        );
        if (mesh) wallGroup.add(mesh);
      }

      const halfT = wall.thicknessCm / 2;
      const frameMatDoor = mats.getByPbrId(compiled.defaults.materials.doorFrameId, '#F1EEE8', 0.42, 0.02);
      const leafMatDoor = mats.getByPbrId(compiled.defaults.materials.doorLeafId, '#7A583E', 0.48, 0.04);
      const frameMatWin = mats.getByPbrId(compiled.defaults.materials.windowFrameId, '#23262B', 0.34, 0.65);
      const sillMat = mats.getByPbrId(compiled.defaults.materials.sillId, '#E9E6E0', 0.25, 0.02);

      for (const op of wall.openings) {
        const u0 = wall.startExtensionCm + op.offsetCm;
        const u1 = u0 + op.widthCm;
        const z0 = zBase + op.sillCm;
        const z1 = z0 + op.heightCm;

        if (op.kind === 'door') {
          const fw = compiled.defaults.doorTrim.frameWidthCm;
          const lt = compiled.defaults.doorTrim.leafThicknessCm;
          // Jambs + header
          const jL = createOrientedWallBoxCm(wall.trimmedStartCm, wall.tangent, wall.normal, u0, u0 + fw, -halfT - 1, halfT + 1, z0, z1, frameMatDoor, `DoorFrameL_${op.id}`, geos);
          const jR = createOrientedWallBoxCm(wall.trimmedStartCm, wall.tangent, wall.normal, u1 - fw, u1, -halfT - 1, halfT + 1, z0, z1, frameMatDoor, `DoorFrameR_${op.id}`, geos);
          const hdr = createOrientedWallBoxCm(wall.trimmedStartCm, wall.tangent, wall.normal, u0, u1, -halfT - 1, halfT + 1, z1 - fw, z1, frameMatDoor, `DoorFrameTop_${op.id}`, geos);
          const leaf = createOrientedWallBoxCm(wall.trimmedStartCm, wall.tangent, wall.normal, u0 + fw, u1 - fw, -lt / 2, lt / 2, z0 + 0.5, z1 - fw, leafMatDoor, `DoorLeaf_${op.id}`, geos);
          const handleU = op.hingeSide === 'left' ? u1 - fw - 7 : u0 + fw + 7;
          const handle = createOrientedWallBoxCm(wall.trimmedStartCm, wall.tangent, wall.normal, handleU - 5, handleU + 5, -lt / 2 - 4, lt / 2 + 4, z0 + 102, z0 + 106, brassHardwareMat, `DoorHandle_${op.id}`, geos);
          for (const m of [jL, jR, hdr, leaf, handle]) if (m) wallGroup.add(m);
        } else if (op.kind === 'window' || op.kind === 'sliding_door') {
          const fw = compiled.defaults.windowTrim.frameWidthCm;
          const panes = Math.max(1, op.panes);
          const jL = createOrientedWallBoxCm(wall.trimmedStartCm, wall.tangent, wall.normal, u0, u0 + fw, -4.5, 4.5, z0, z1, frameMatWin, `WinFrameL_${op.id}`, geos);
          const jR = createOrientedWallBoxCm(wall.trimmedStartCm, wall.tangent, wall.normal, u1 - fw, u1, -4.5, 4.5, z0, z1, frameMatWin, `WinFrameR_${op.id}`, geos);
          const top = createOrientedWallBoxCm(wall.trimmedStartCm, wall.tangent, wall.normal, u0, u1, -4.5, 4.5, z1 - fw, z1, frameMatWin, `WinFrameTop_${op.id}`, geos);
          const bot = createOrientedWallBoxCm(wall.trimmedStartCm, wall.tangent, wall.normal, u0, u1, -4.5, 4.5, z0, z0 + fw, frameMatWin, `WinFrameBot_${op.id}`, geos);
          const glass = createOrientedWallBoxCm(wall.trimmedStartCm, wall.tangent, wall.normal, u0 + fw, u1 - fw, -1.2, 1.2, z0 + fw, z1 - fw, glassMat, `WinGlass_${op.id}`, geos);
          for (const m of [jL, jR, top, bot, glass]) if (m) wallGroup.add(m);

          for (let p = 1; p < panes; p += 1) {
            const mu = u0 + ((u1 - u0) * p) / panes;
            const mullion = createOrientedWallBoxCm(wall.trimmedStartCm, wall.tangent, wall.normal, mu - 2, mu + 2, -4.2, 4.2, z0 + fw, z1 - fw, frameMatWin, `WinMullion_${op.id}_${p}`, geos);
            if (mullion) wallGroup.add(mullion);
          }

          if (op.kind === 'window') {
            const sill = createOrientedWallBoxCm(
              wall.trimmedStartCm,
              wall.tangent,
              wall.normal,
              u0 - 3,
              u1 + 3,
              -halfT - 4,
              halfT + 4,
              z0 - 3,
              z0,
              sillMat,
              `WinSill_${op.id}`,
              geos,
            );
            if (sill) wallGroup.add(sill);
          }
        } else if (op.kind === 'niche' && op.ledEnabled) {
          const led = createOrientedWallBoxCm(
            wall.trimmedStartCm,
            wall.tangent,
            wall.normal,
            u0 + 2,
            u1 - 2,
            -2,
            2,
            z1 - 2,
            z1,
            coveLedMat,
            `NicheLED_${op.id}`,
            geos,
          );
          if (led) wallGroup.add(led);
        }
      }

      storyGroup.add(wallGroup);
    };

    for (const wall of story.walls) addWall(wall);

    // 3. Structural Columns
    for (const col of story.columns) {
      const colMat = mats.getByPbrId(col.materialId, '#BEB9B1', 0.8, 0.02);
      const hM = col.heightCm / 100;
      const geo =
        col.shape === 'round'
          ? new THREE.CylinderGeometry(col.widthCm / 200, col.widthCm / 200, hM, 24)
          : new THREE.BoxGeometry(col.widthCm / 100, hM, col.depthCm / 100);
      geos.push(geo);
      const mesh = new THREE.Mesh(geo, colMat);
      mesh.name = `Column_${col.id}`;
      mesh.position.set(col.xCm / 100, (zBase + col.heightCm / 2) / 100, -col.yCm / 100);
      mesh.rotation.y = THREE.MathUtils.degToRad(col.rotationDeg);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      storyGroup.add(mesh);
    }

    // 4. Balconies & Railings
    for (const bal of story.balconies) {
      const balMat = mats.getByPbrId(bal.floorMaterialId, '#C5BDB2', 0.72, 0.02);
      const balZ = zBase - bal.stepDownCm;
      const floor = createTriangulatedPlaneCm(bal.trianglesCm, balZ, 'up', balMat, `BalconyFloor_${bal.id}`, geos);
      if (floor) storyGroup.add(floor);
      const under = createTriangulatedPlaneCm(bal.trianglesCm, balZ - 16, 'down', slabConcreteMat, `BalconyUnder_${bal.id}`, geos);
      if (under) storyGroup.add(under);

      for (let ri = 0; ri < bal.railingEdges.length; ri += 1) {
        const edge = bal.railingEdges[ri];
        const railMat = bal.railingStyle === 'glass' ? glassMat : bal.railingStyle === 'parapet' ? slabConcreteMat : metalRailMat;
        const railThick = bal.railingStyle === 'parapet' ? 14 : 2.5;
        const rail = createOrientedRunCm(
          edge.startCm,
          edge.endCm,
          edge.outwardNormal,
          railThick,
          balZ,
          balZ + bal.railingHeightCm,
          railMat,
          `BalconyRail_${bal.id}_${ri}`,
          geos,
        );
        if (rail) storyGroup.add(rail);
        if (bal.railingStyle === 'glass') {
          const cap = createOrientedRunCm(
            edge.startCm,
            edge.endCm,
            edge.outwardNormal,
            4.5,
            balZ + bal.railingHeightCm - 3,
            balZ + bal.railingHeightCm + 1.5,
            metalRailMat,
            `BalconyCap_${bal.id}_${ri}`,
            geos,
          );
          if (cap) storyGroup.add(cap);
        }
      }
    }

    // 5. Stairs
    for (const stair of story.stairs) {
      const treadMat = mats.getByPbrId(stair.treadMaterialId, '#B68F66', 0.48, 0.02);
      for (const step of stair.steps) {
        const stepMesh = createOrientedWallBoxCm(
          step.centerCm,
          step.tangent,
          step.normal,
          -step.treadDepthCm / 2,
          step.treadDepthCm / 2,
          -step.widthCm / 2,
          step.widthCm / 2,
          zBase + step.zTopCm - step.riserHeightCm,
          zBase + step.zTopCm,
          treadMat,
          `Stair_${stair.id}_Step_${step.index}`,
          geos,
        );
        if (stepMesh) storyGroup.add(stepMesh);
      }
    }

    root.add(storyGroup);
  };

  for (const story of compiled.stories) {
    buildStory(story);
  }

  // 6. Roof parapet on top story
  if (compiled.defaults.roof.enabled && compiled.stories.length > 0) {
    const topStory = compiled.stories[compiled.stories.length - 1];
    const roofZ = topStory.floorElevationCm + topStory.ceilingHeightCm + topStory.slabThicknessCm;
    const parapetH = compiled.defaults.roof.parapetHeightCm;
    const parapetT = compiled.defaults.roof.parapetThicknessCm;
    const b = compiled.metrics.boundsCm;
    const roofMat = mats.getByPbrId(compiled.defaults.roof.roofMaterialId, '#ABA69E', 0.88, 0.02);
    const copingMat = mats.getByPbrId(compiled.defaults.roof.copingMaterialId, '#E5E1D9', 0.35, 0.02);

    const roofSlab = createAxisAlignedBoxCm(b.minX, b.minY, b.maxX, b.maxY, roofZ - topStory.slabThicknessCm, roofZ, roofMat, 'RoofSlab', geos);
    const pSouth = createAxisAlignedBoxCm(b.minX, b.minY, b.maxX, b.minY + parapetT, roofZ, roofZ + parapetH, roofMat, 'Parapet_South', geos);
    const pNorth = createAxisAlignedBoxCm(b.minX, b.maxY - parapetT, b.maxX, b.maxY, roofZ, roofZ + parapetH, roofMat, 'Parapet_North', geos);
    const pWest = createAxisAlignedBoxCm(b.minX, b.minY + parapetT, b.minX + parapetT, b.maxY - parapetT, roofZ, roofZ + parapetH, roofMat, 'Parapet_West', geos);
    const pEast = createAxisAlignedBoxCm(b.maxX - parapetT, b.minY + parapetT, b.maxX, b.maxY - parapetT, roofZ, roofZ + parapetH, roofMat, 'Parapet_East', geos);
    const cSouth = createAxisAlignedBoxCm(b.minX - 3, b.minY - 3, b.maxX + 3, b.minY + parapetT + 3, roofZ + parapetH, roofZ + parapetH + 5, copingMat, 'Coping_South', geos);
    const cNorth = createAxisAlignedBoxCm(b.minX - 3, b.maxY - parapetT - 3, b.maxX + 3, b.maxY + 3, roofZ + parapetH, roofZ + parapetH + 5, copingMat, 'Coping_North', geos);
    for (const m of [roofSlab, pSouth, pNorth, pWest, pEast, cSouth, cNorth]) {
      if (m) root.add(m);
    }
  }

  return {
    group: root,
    dispose: () => {
      for (const g of geos) g.dispose();
      mats.dispose();
    },
  };
}

export async function compileFloorplanToThreeGlb(compiled: CompiledFloorplan): Promise<{
  glbBuffer: Buffer;
  sceneDescriptor: FloorplanThreeSceneDescriptor;
}> {
  const { group, dispose } = buildFloorplanThreeGroup(compiled);
  const sceneDescriptor = buildFloorplanThreeSceneDescriptor(compiled);
  try {
    const glbBuffer = await threeObjectToGlbBuffer(group, {
      sceneName: `Floorplan_${compiled.projectName}`,
      skipContactShadowDecals: true,
      extras: {
        kind: 'floorplan_shell',
        projectName: compiled.projectName,
        storyCount: compiled.metrics.storyCount,
        roomCount: compiled.metrics.roomCount,
        totalFloorAreaM2: compiled.metrics.totalFloorAreaM2,
      },
    });
    return { glbBuffer, sceneDescriptor };
  } finally {
    dispose();
  }
}

// ============================================================================
// 2. MULTI-STORY TURKISH APARTMENT v2.0 -> THREE.JS GROUP & GLB
// ============================================================================

export interface ApartmentThreeRoomAnchor {
  roomId: string;
  floorCode: string;
  storyIndex: number;
  unitIndex: number;
  unitLabel: string;
  nameTr: string;
  kind: string;
  xMinM: number;
  xMaxM: number;
  yFloorM: number;
  yCeilingM: number;
  zMinM: number;
  zMaxM: number;
  widthM: number;
  depthM: number;
  clearHeightM: number;
  areaM2: number;
  centerM: [number, number, number];
}

export interface ApartmentThreeSceneDescriptor {
  coordinateSystem: 'world_meters_y_up';
  projectName: string;
  valid: boolean;
  metrics: CompiledApartmentBuilding['metrics'];
  spatialIntegrity: CompiledApartmentBuilding['spatialIntegrity'];
  cameras: Array<{
    id: string;
    labelTr: string;
    positionM: [number, number, number];
    targetM: [number, number, number];
    fovDeg: number;
    isInterior: boolean;
  }>;
  aiFurnishingManifestThreeJs: {
    coordinateSystem: 'world_meters_y_up';
    showcaseFloorIndex: number;
    recommendedCatalogQueries: Record<string, string>;
    roomsByFloor: Record<string, ApartmentThreeRoomAnchor[]>;
  };
  referencedMaterialIds: string[];
}

export function buildApartmentThreeSceneDescriptor(
  compiled: CompiledApartmentBuilding,
): ApartmentThreeSceneDescriptor {
  const roomsByFloor: Record<string, ApartmentThreeRoomAnchor[]> = {};
  for (const [floorCode, rooms] of Object.entries(compiled.aiFurnishingManifest.roomsByFloor)) {
    roomsByFloor[floorCode] = rooms.map((r) => ({
      roomId: r.roomId,
      floorCode: r.floorCode,
      storyIndex: r.storyIndex,
      unitIndex: r.unitIndex,
      unitLabel: r.unitLabel,
      nameTr: r.nameTr,
      kind: r.kind,
      xMinM: r.xMinM,
      xMaxM: r.xMaxM,
      yFloorM: r.zFloorM,
      yCeilingM: r.zCeilingM,
      zMinM: Number((-r.yMaxM).toFixed(4)),
      zMaxM: Number((-r.yMinM).toFixed(4)),
      widthM: r.widthM,
      depthM: r.depthM,
      clearHeightM: r.clearHeightM,
      areaM2: r.areaM2,
      centerM: blenderMetersToThreeM(r.centerM[0], r.centerM[1], r.centerM[2]),
    }));
  }

  return {
    coordinateSystem: 'world_meters_y_up',
    projectName: compiled.projectName,
    valid: compiled.valid,
    metrics: compiled.metrics,
    spatialIntegrity: compiled.spatialIntegrity,
    cameras: compiled.cameras.map((cam) => ({
      id: cam.id,
      labelTr: cam.labelTr,
      positionM: blenderCmToThreeM(cam.locationCm[0], cam.locationCm[1], cam.locationCm[2]),
      targetM: blenderCmToThreeM(cam.targetCm[0], cam.targetCm[1], cam.targetCm[2]),
      fovDeg: lensMmToVerticalFovDeg(cam.lensMm),
      isInterior: Boolean(cam.isInterior),
    })),
    aiFurnishingManifestThreeJs: {
      coordinateSystem: 'world_meters_y_up',
      showcaseFloorIndex: compiled.aiFurnishingManifest.showcaseFloorIndex,
      recommendedCatalogQueries: compiled.aiFurnishingManifest.recommendedCatalogQueries,
      roomsByFloor,
    },
    referencedMaterialIds: compiled.metrics.referencedMaterialIds,
  };
}

/**
 * Splits a straight 1D exterior facade wall segment around punched windows/doors (Zero-Boolean!)
 * and emits solid piers, spandrels, lintels, plus frames, mullions, glazing, and French guardrails.
 */
function buildApartmentFacadeWall(
  group: THREE.Group,
  facade: 'front' | 'back' | 'left' | 'right',
  wallStartCm: number,
  wallEndCm: number,
  wallFixedCoordCm: number,
  thicknessCm: number,
  zBottomCm: number,
  zTopCm: number,
  openings: ApartmentFacadeWindowSpec[],
  wallMat: THREE.Material,
  frameMat: THREE.Material,
  glassMat: THREE.Material,
  railMat: THREE.Material,
  geos: THREE.BufferGeometry[],
  prefix: string,
) {
  const isHorizontal = facade === 'front' || facade === 'back';
  const emitBox = (u0: number, u1: number, z0: number, z1: number, mat: THREE.Material, name: string, tOverride?: number) => {
    const t = tOverride ?? thicknessCm;
    const halfT = t / 2;
    const m = isHorizontal
      ? createAxisAlignedBoxCm(u0, wallFixedCoordCm - halfT, u1, wallFixedCoordCm + halfT, z0, z1, mat, name, geos)
      : createAxisAlignedBoxCm(wallFixedCoordCm - halfT, u0, wallFixedCoordCm + halfT, u1, z0, z1, mat, name, geos);
    if (m) group.add(m);
  };

  // Filter & sort openings along the wall span
  const sorted = openings
    .map((op) => {
      const u0 = isHorizontal ? op.xCm : op.yCm;
      const u1 = u0 + op.widthCm;
      return { op, u0: Math.max(wallStartCm + 5, u0), u1: Math.min(wallEndCm - 5, u1) };
    })
    .filter((item) => item.u1 - item.u0 >= 15)
    .sort((a, b) => a.u0 - b.u0);

  let cursor = wallStartCm;
  let idx = 0;

  for (const item of sorted) {
    const { op, u0, u1 } = item;
    if (u0 > cursor + 1) {
      emitBox(cursor, u0, zBottomCm, zTopCm, wallMat, `${prefix}_Pier_${idx}`);
    }

    const oz0 = Math.max(zBottomCm, zBottomCm + op.sillCm);
    const oz1 = Math.min(zTopCm - 5, oz0 + op.heightCm);

    // Spandrel below opening
    if (oz0 > zBottomCm + 1) {
      emitBox(u0, u1, zBottomCm, oz0, wallMat, `${prefix}_Spandrel_${idx}`);
    }
    // Lintel above opening
    if (zTopCm > oz1 + 1) {
      emitBox(u0, u1, oz1, zTopCm, wallMat, `${prefix}_Lintel_${idx}`);
    }

    // Window / door / shopfront frame & glass
    const fw = op.kind === 'shopfront' || op.kind === 'lobby_portal' ? 7 : 5.5;
    emitBox(u0, u0 + fw, oz0, oz1, frameMat, `${prefix}_FrameL_${idx}`, 9);
    emitBox(u1 - fw, u1, oz0, oz1, frameMat, `${prefix}_FrameR_${idx}`, 9);
    emitBox(u0, u1, oz1 - fw, oz1, frameMat, `${prefix}_FrameTop_${idx}`, 9);
    emitBox(u0, u1, oz0, oz0 + fw, frameMat, `${prefix}_FrameBot_${idx}`, 9);
    emitBox(u0 + fw, u1 - fw, oz0 + fw, oz1 - fw, glassMat, `${prefix}_Glass_${idx}`, 2.4);

    const panes = Math.max(1, op.panes);
    for (let p = 1; p < panes; p += 1) {
      const mu = u0 + ((u1 - u0) * p) / panes;
      emitBox(mu - 2.2, mu + 2.2, oz0 + fw, oz1 - fw, frameMat, `${prefix}_Mullion_${idx}_${p}`, 8);
    }

    // French balcony guardrail
    if (op.hasFrenchGuardrail) {
      const outShift = facade === 'front' || facade === 'left' ? -thicknessCm / 2 - 4 : thicknessCm / 2 + 4;
      const gFixed = wallFixedCoordCm + outShift;
      const grGlass = isHorizontal
        ? createAxisAlignedBoxCm(u0, gFixed - 1.2, u1, gFixed + 1.2, oz0, oz0 + 100, glassMat, `${prefix}_FrenchGlass_${idx}`, geos)
        : createAxisAlignedBoxCm(gFixed - 1.2, u0, gFixed + 1.2, u1, oz0, oz0 + 100, glassMat, `${prefix}_FrenchGlass_${idx}`, geos);
      const grCap = isHorizontal
        ? createAxisAlignedBoxCm(u0, gFixed - 2.2, u1, gFixed + 2.2, oz0 + 99, oz0 + 103, railMat, `${prefix}_FrenchCap_${idx}`, geos)
        : createAxisAlignedBoxCm(gFixed - 2.2, u0, gFixed + 2.2, u1, oz0 + 99, oz0 + 103, railMat, `${prefix}_FrenchCap_${idx}`, geos);
      if (grGlass) group.add(grGlass);
      if (grCap) group.add(grCap);
    }

    cursor = Math.max(cursor, u1);
    idx += 1;
  }

  if (wallEndCm > cursor + 1) {
    emitBox(cursor, wallEndCm, zBottomCm, zTopCm, wallMat, `${prefix}_PierEnd`);
  }
}

export function buildApartmentThreeGroup(compiled: CompiledApartmentBuilding): {
  group: THREE.Group;
  dispose: () => void;
} {
  const root = new THREE.Group();
  root.name = `Apartment_${compiled.projectName.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  const geos: THREE.BufferGeometry[] = [];
  const mats = new ArchMaterialBank();
  const pal = compiled.palette;
  const cfg = compiled.config;

  const primaryWallMat = mats.getByPbrId(pal.primaryWallId, pal.swatchHex[0], 0.82, 0.02);
  const claddingMat = mats.getByPbrId(pal.claddingStoneOrPanelId, pal.swatchHex[0], 0.68, 0.04);
  const accentMat = mats.getByPbrId(pal.accentCompositeId, pal.swatchHex[1], 0.36, 0.65);
  const windowFrameMat = mats.getByPbrId(pal.windowFrameId, '#1F2329', 0.32, 0.72);
  const canopyWoodMat = mats.getByPbrId(pal.canopySoffitId, pal.swatchHex[2], 0.48, 0.04);
  const lobbyFloorMat = mats.getByPbrId(pal.lobbyMarbleId, '#E7E4DF', 0.24, 0.02);
  const aptFloorMat = mats.getByPbrId(pal.apartmentFloorId, '#C5A27B', 0.48, 0.02);
  const interiorWallMat = mats.getByPbrId(pal.interiorWallId, '#F1EEE8', 0.88, 0.01);
  const balconyFloorMat = mats.getByPbrId(pal.balconyFloorId, '#C6BEB2', 0.74, 0.02);
  const roofMat = mats.getByPbrId(pal.roofSlabId, '#ABA69E', 0.88, 0.02);
  const copingMat = mats.getByPbrId(pal.copingId, '#2A2E36', 0.35, 0.72);
  const basementMat = mats.getByPbrId(pal.basementConcreteId, '#8F8D88', 0.9, 0.02);
  const steelDoorMat = mats.getSpecial('Apt_ArmoredDoor', { color: '#3E2E23', roughness: 0.42, metalness: 0.25 });
  const woodDoorMat = mats.getSpecial('Apt_InteriorDoor', { color: '#B6916A', roughness: 0.46, metalness: 0.04 });
  const glassMat = mats.getSpecial('Apt_LowE_Glass', {
    color: cfg.railingStyle === 'smoked_glass_black' ? '#586978' : '#AED0E3',
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: cfg.railingStyle === 'smoked_glass_black' ? 0.46 : 0.34,
    side: THREE.DoubleSide,
  });
  const railMetalMat = mats.getSpecial('Apt_RailMetal', {
    color: cfg.railingStyle === 'glass_aluminum' ? '#B9C0C8' : '#23262C',
    roughness: 0.3,
    metalness: 0.82,
  });
  const ledMat = mats.getSpecial('Apt_WarmLED_3000K', {
    color: '#FFF4DC',
    emissive: '#FFD692',
    emissiveIntensity: 1.0,
    roughness: 0.2,
  });

  const baseW = compiled.metrics.footprintWidthCm;
  const baseD = compiled.metrics.footprintDepthCm;
  const extT = 24;
  const exposed = new Set(compiled.metrics.exposedFacades);

  for (const level of compiled.levels) {
    const lvlGroup = new THREE.Group();
    lvlGroup.name = `Level_${level.code.replace(/[^a-zA-Z0-9_-]/g, '_')}`;

    const zFloor = level.elevationCm;
    const zSlabBottom = zFloor - level.slabThicknessCm;
    const zClearTop = zFloor + level.clearHeightCm;
    const zNextFloor = zFloor + level.floorToFloorHeightCm;

    const frontY = level.isSetbackFloor
      ? level.setbackDepthCm
      : level.hasCantilever
        ? -cfg.cantileverDepthCm
        : 0;
    const backY = baseD;

    // 1. Floor slabs (Zero-Boolean pieces around elevator & stairwell voids)
    const slabPieces = level.role === 'normal' ? compiled.typicalSlabPiecesCm : compiled.groundSlabPiecesCm;
    const floorMat =
      level.role === 'basement'
        ? basementMat
        : level.role === 'normal'
          ? aptFloorMat
          : lobbyFloorMat;

    for (let si = 0; si < slabPieces.length; si += 1) {
      const pc = slabPieces[si];
      // Clip setback top floor slab cleanly to setback frontY
      const y0 = level.isSetbackFloor ? Math.max(frontY, pc.yCm) : pc.yCm;
      const y1 = pc.yCm + pc.depthCm;
      if (y1 <= y0 + 2) continue;
      const mesh = createAxisAlignedBoxCm(
        pc.xCm,
        y0,
        pc.xCm + pc.widthCm,
        y1,
        zSlabBottom,
        zFloor,
        floorMat,
        `Slab_${level.code}_${si}`,
        geos,
      );
      if (mesh) lvlGroup.add(mesh);
    }

    // Cantilever front apron slab
    if (level.hasCantilever && !level.isSetbackFloor && cfg.cantileverDepthCm > 0) {
      const cantSlab = createAxisAlignedBoxCm(
        0,
        -cfg.cantileverDepthCm,
        baseW,
        0,
        zSlabBottom,
        zFloor,
        floorMat,
        `CantileverSlab_${level.code}`,
        geos,
      );
      if (cantSlab) lvlGroup.add(cantSlab);
    }

    // 2. Structural columns
    for (const col of compiled.columns) {
      if (level.isSetbackFloor && col.yCm < frontY) continue;
      const colMesh = createAxisAlignedBoxCm(
        col.xCm - col.widthCm / 2,
        col.yCm - col.depthCm / 2,
        col.xCm + col.widthCm / 2,
        col.yCm + col.depthCm / 2,
        zFloor,
        zClearTop,
        level.role === 'basement' ? basementMat : interiorWallMat,
        `Col_${level.code}_${col.id}`,
        geos,
      );
      if (colMesh) lvlGroup.add(colMesh);
    }

    // 3. Exterior 4-facade walls with punched openings
    const levelOpenings =
      level.role === 'basement'
        ? compiled.basementOpenings
        : level.role === 'normal'
          ? compiled.typicalWindows
          : compiled.groundOpenings;

    const wallMat = level.role === 'basement' ? basementMat : primaryWallMat;
    const byFacade = (f: 'front' | 'back' | 'left' | 'right') =>
      levelOpenings.filter((o) => o.facade === f);

    buildApartmentFacadeWall(lvlGroup, 'front', 0, baseW, frontY + extT / 2, extT, zFloor, zClearTop, byFacade('front'), wallMat, windowFrameMat, glassMat, railMetalMat, geos, `${level.code}_Front`);
    buildApartmentFacadeWall(lvlGroup, 'back', 0, baseW, backY - extT / 2, extT, zFloor, zClearTop, byFacade('back'), wallMat, windowFrameMat, glassMat, railMetalMat, geos, `${level.code}_Back`);
    buildApartmentFacadeWall(lvlGroup, 'left', frontY + extT, backY - extT, extT / 2, extT, zFloor, zClearTop, exposed.has('left') ? byFacade('left') : [], wallMat, windowFrameMat, glassMat, railMetalMat, geos, `${level.code}_Left`);
    buildApartmentFacadeWall(lvlGroup, 'right', frontY + extT, backY - extT, baseW - extT / 2, extT, zFloor, zClearTop, exposed.has('right') ? byFacade('right') : [], wallMat, windowFrameMat, glassMat, railMetalMat, geos, `${level.code}_Right`);

    // 4. Facade horizontal cornice & stone/composite joint rhythm bands
    if (cfg.hasFacadeJointRhythm && level.role !== 'basement') {
      const bandH = 22;
      const frontBand = createAxisAlignedBoxCm(-3, frontY - 3.5, baseW + 3, frontY + 1, zClearTop - 2, zClearTop + bandH, accentMat, `FacadeBandFront_${level.code}`, geos);
      const backBand = createAxisAlignedBoxCm(-3, backY - 1, baseW + 3, backY + 3.5, zClearTop - 2, zClearTop + bandH, claddingMat, `FacadeBandBack_${level.code}`, geos);
      if (frontBand) lvlGroup.add(frontBand);
      if (backBand) lvlGroup.add(backBand);
      if (exposed.has('left')) {
        const lBand = createAxisAlignedBoxCm(-3.5, frontY, 1, backY, zClearTop - 2, zClearTop + bandH, claddingMat, `FacadeBandLeft_${level.code}`, geos);
        if (lBand) lvlGroup.add(lBand);
      }
      if (exposed.has('right')) {
        const rBand = createAxisAlignedBoxCm(baseW - 1, frontY, baseW + 3.5, backY, zClearTop - 2, zClearTop + bandH, claddingMat, `FacadeBandRight_${level.code}`, geos);
        if (rBand) lvlGroup.add(rBand);
      }
    }

    // 5. Elevator shaft walls & U-stair flights
    const elv = compiled.core.elevatorShaftRectCm;
    const elvL = createAxisAlignedBoxCm(elv.xCm, elv.yCm, elv.xCm + 18, elv.yCm + elv.depthCm, zFloor, zClearTop, basementMat, `ElevL_${level.code}`, geos);
    const elvR = createAxisAlignedBoxCm(elv.xCm + elv.widthCm - 18, elv.yCm, elv.xCm + elv.widthCm, elv.yCm + elv.depthCm, zFloor, zClearTop, basementMat, `ElevR_${level.code}`, geos);
    const elvB = createAxisAlignedBoxCm(elv.xCm, elv.yCm + elv.depthCm - 18, elv.xCm + elv.widthCm, elv.yCm + elv.depthCm, zFloor, zClearTop, basementMat, `ElevBack_${level.code}`, geos);
    for (const m of [elvL, elvR, elvB]) if (m) lvlGroup.add(m);

    // U-staircase treads & half landing inside stairwellRectCm
    const st = compiled.core.stairwellRectCm;
    const halfSteps = Math.max(4, Math.floor(compiled.core.stepsPerFloor / 2));
    const flightW = Math.max(85, st.widthCm / 2 - 8);
    const midZ = zFloor + level.floorToFloorHeightCm / 2;
    const landingDepth = Math.min(115, st.depthCm * 0.3);
    const runDepth = Math.max(120, st.depthCm - landingDepth);
    const stepD = runDepth / halfSteps;
    const riserH = level.floorToFloorHeightCm / (halfSteps * 2);

    const midLanding = createAxisAlignedBoxCm(st.xCm, st.yCm + runDepth, st.xCm + st.widthCm, st.yCm + st.depthCm, midZ - 14, midZ, lobbyFloorMat, `StairLanding_${level.code}`, geos);
    if (midLanding) lvlGroup.add(midLanding);

    for (let s = 0; s < halfSteps; s += 1) {
      const f1 = createAxisAlignedBoxCm(
        st.xCm,
        st.yCm + s * stepD,
        st.xCm + flightW,
        st.yCm + (s + 1) * stepD,
        zFloor + s * riserH,
        zFloor + (s + 1) * riserH,
        lobbyFloorMat,
        `StairF1_${level.code}_${s}`,
        geos,
      );
      const f2 = createAxisAlignedBoxCm(
        st.xCm + st.widthCm - flightW,
        st.yCm + runDepth - (s + 1) * stepD,
        st.xCm + st.widthCm,
        st.yCm + runDepth - s * stepD,
        midZ + s * riserH,
        midZ + (s + 1) * riserH,
        lobbyFloorMat,
        `StairF2_${level.code}_${s}`,
        geos,
      );
      if (f1) lvlGroup.add(f1);
      if (f2) lvlGroup.add(f2);
    }

    // 6. Normal floor balconies, AC pockets, and interior partitions
    if (level.role === 'normal') {
      if (!level.isSetbackFloor) {
        for (const bal of compiled.balconies) {
          if (bal.kind !== 'open_balcony') continue;
          const bSlab = createRectSlabCm(bal, zFloor - 16, zFloor - 2, balconyFloorMat, `BalconySlab_${level.code}_${bal.id}`, geos);
          if (bSlab) lvlGroup.add(bSlab);

          const rH = bal.railingHeightCm;
          const isFront = bal.facade === 'front';
          const railY = isFront ? bal.yCm + 3 : bal.yCm + bal.depthCm - 3;
          const frontRail = createAxisAlignedBoxCm(bal.xCm, railY - 1.5, bal.xCm + bal.widthCm, railY + 1.5, zFloor - 2, zFloor - 2 + rH, cfg.railingStyle === 'vertical_metal' ? railMetalMat : glassMat, `BalRailFront_${level.code}_${bal.id}`, geos);
          const leftRail = createAxisAlignedBoxCm(bal.xCm, bal.yCm, bal.xCm + 3, bal.yCm + bal.depthCm, zFloor - 2, zFloor - 2 + rH, cfg.railingStyle === 'vertical_metal' ? railMetalMat : glassMat, `BalRailLeft_${level.code}_${bal.id}`, geos);
          const rightRail = createAxisAlignedBoxCm(bal.xCm + bal.widthCm - 3, bal.yCm, bal.xCm + bal.widthCm, bal.yCm + bal.depthCm, zFloor - 2, zFloor - 2 + rH, cfg.railingStyle === 'vertical_metal' ? railMetalMat : glassMat, `BalRailRight_${level.code}_${bal.id}`, geos);
          const cap = createAxisAlignedBoxCm(bal.xCm, railY - 2.5, bal.xCm + bal.widthCm, railY + 2.5, zFloor - 2 + rH, zFloor - 2 + rH + 4, railMetalMat, `BalCap_${level.code}_${bal.id}`, geos);
          for (const m of [frontRail, leftRail, rightRail, cap]) if (m) lvlGroup.add(m);
        }

        // AC outdoor louvered pockets
        for (const ac of compiled.acPockets) {
          const acZ0 = zFloor + ac.sillCm;
          const acZ1 = acZ0 + ac.heightCm;
          const pocketFrame = createRectSlabCm(ac, acZ0, acZ0 + 6, accentMat, `AcBase_${level.code}_${ac.id}`, geos);
          if (pocketFrame) lvlGroup.add(pocketFrame);
          const louvers = Math.min(8, Math.max(4, ac.louverCount));
          for (let li = 0; li < louvers; li += 1) {
            const lz = acZ0 + 8 + ((acZ1 - acZ0 - 12) * li) / louvers;
            const slat = createAxisAlignedBoxCm(ac.xCm, ac.yCm, ac.xCm + ac.widthCm, ac.yCm + ac.depthCm, lz, lz + 3.5, accentMat, `AcLouver_${level.code}_${ac.id}_${li}`, geos);
            if (slat) lvlGroup.add(slat);
          }
        }
      }

      // Interior partition walls & doors
      if (cfg.buildInteriorPartitions) {
        for (const iw of compiled.typicalInteriorWalls) {
          const dx = iw.x2Cm - iw.x1Cm;
          const dy = iw.y2Cm - iw.y1Cm;
          const len = Math.hypot(dx, dy);
          if (len < 10) continue;
          // Skip front segments that fall outside setback floor
          if (level.isSetbackFloor && Math.max(iw.y1Cm, iw.y2Cm) <= frontY + 10) continue;

          const tangent: Vec2Cm = [dx / len, dy / len];
          const normal: Vec2Cm = [-tangent[1], tangent[0]];
          const origin: Vec2Cm = [iw.x1Cm, iw.y1Cm];
          const halfT = iw.thicknessCm / 2;
          const sortedDoors = [...iw.doors].sort((a, b) => a.offsetCm - b.offsetCm);

          let cursor = 0;
          for (let di = 0; di < sortedDoors.length; di += 1) {
            const d = sortedDoors[di];
            const u0 = Math.max(0, d.offsetCm);
            const u1 = Math.min(len, d.offsetCm + d.widthCm);
            if (u0 > cursor + 2) {
              const seg = createOrientedWallBoxCm(origin, tangent, normal, cursor, u0, -halfT, halfT, zFloor, zClearTop, interiorWallMat, `IntWall_${level.code}_${iw.id}_${di}`, geos);
              if (seg) lvlGroup.add(seg);
            }
            // Door header
            const hdr = createOrientedWallBoxCm(origin, tangent, normal, u0, u1, -halfT, halfT, zFloor + d.heightCm, zClearTop, interiorWallMat, `IntWallHdr_${level.code}_${iw.id}_${di}`, geos);
            const leaf = createOrientedWallBoxCm(
              origin,
              tangent,
              normal,
              u0 + 4,
              u1 - 4,
              -2.2,
              2.2,
              zFloor + 0.5,
              zFloor + d.heightCm - 4,
              d.kind === 'entry_armored' ? steelDoorMat : woodDoorMat,
              `IntDoor_${level.code}_${d.id}`,
              geos,
            );
            if (hdr) lvlGroup.add(hdr);
            if (leaf) lvlGroup.add(leaf);
            cursor = Math.max(cursor, u1);
          }

          if (len > cursor + 2) {
            const tail = createOrientedWallBoxCm(origin, tangent, normal, cursor, len, -halfT, halfT, zFloor, zClearTop, interiorWallMat, `IntWallEnd_${level.code}_${iw.id}`, geos);
            if (tail) lvlGroup.add(tail);
          }
        }
      }
    }

    // Ceiling soffit closing each level cleanly
    const topCeilingClose = createAxisAlignedBoxCm(
      0,
      frontY,
      baseW,
      backY,
      zClearTop,
      zNextFloor - level.slabThicknessCm,
      interiorWallMat,
      `LevelCap_${level.code}`,
      geos,
    );
    if (topCeilingClose) lvlGroup.add(topCeilingClose);

    root.add(lvlGroup);
  }

  // 7. Entrance Cantilever Canopy + LEDs
  if (compiled.canopy.enabled) {
    const c = compiled.canopy;
    const canopyGroup = new THREE.Group();
    canopyGroup.name = 'EntranceCanopy';
    const body = createAxisAlignedBoxCm(
      c.xCm,
      c.yCm - c.projectionCm,
      c.xCm + c.widthCm,
      c.yCm + 10,
      c.elevationCm,
      c.elevationCm + c.thicknessCm,
      accentMat,
      'CanopyBody',
      geos,
    );
    const soffit = createAxisAlignedBoxCm(
      c.xCm + 8,
      c.yCm - c.projectionCm + 8,
      c.xCm + c.widthCm - 8,
      c.yCm,
      c.elevationCm - 2,
      c.elevationCm + 0.5,
      canopyWoodMat,
      'CanopyWoodSoffit',
      geos,
    );
    const ledStrip = createAxisAlignedBoxCm(
      c.xCm + 18,
      c.yCm - c.projectionCm + 18,
      c.xCm + c.widthCm - 18,
      c.yCm - c.projectionCm + 24,
      c.elevationCm - 2.6,
      c.elevationCm - 1.5,
      ledMat,
      'CanopyLED',
      geos,
    );
    for (const m of [body, soffit, ledStrip]) if (m) canopyGroup.add(m);
    root.add(canopyGroup);
  }

  // 8. Underground Sloped Parking Ramp
  if (compiled.parkingRamp.enabled) {
    const r = compiled.parkingRamp;
    const rampGroup = new THREE.Group();
    rampGroup.name = 'BasementParkingRamp';
    const rampLenM = r.runLengthCm / 100;
    const dropM = Math.abs(r.bottomElevationCm) / 100;
    const slopeLenM = Math.hypot(rampLenM, dropM);
    const slopeAngle = Math.atan2(dropM, rampLenM);
    const geo = new THREE.BoxGeometry(r.widthCm / 100, 0.22, slopeLenM);
    geos.push(geo);
    const rampMesh = new THREE.Mesh(geo, basementMat);
    rampMesh.name = 'ParkingRampSlab';
    const cxM = (r.xCm + r.widthCm / 2) / 100;
    const cyM = r.bottomElevationCm / 200;
    const czM = -(r.yCm - r.runLengthCm / 2) / 100;
    rampMesh.position.set(cxM, cyM, czM);
    rampMesh.rotation.x = r.facade === 'front' ? -slopeAngle : slopeAngle;
    rampGroup.add(rampMesh);
    root.add(rampGroup);
  }

  // 9. Roof Slab, Parapets, Penthouse Core, Mechanical Screen & Setback Terrace
  const rf = compiled.roof;
  const roofGroup = new THREE.Group();
  roofGroup.name = 'RoofAndPenthouse';
  const topLevel = compiled.levels[compiled.levels.length - 1];
  const roofFrontY = topLevel?.isSetbackFloor
    ? topLevel.setbackDepthCm
    : topLevel?.hasCantilever
      ? -cfg.cantileverDepthCm
      : 0;
  const roofSlab = createAxisAlignedBoxCm(0, roofFrontY, baseW, baseD, rf.slabElevationCm - 18, rf.slabElevationCm, roofMat, 'MainRoofSlab', geos);
  const pF = createAxisAlignedBoxCm(0, roofFrontY, baseW, roofFrontY + rf.parapetThicknessCm, rf.slabElevationCm, rf.slabElevationCm + rf.parapetHeightCm, primaryWallMat, 'RoofParapetFront', geos);
  const pB = createAxisAlignedBoxCm(0, baseD - rf.parapetThicknessCm, baseW, baseD, rf.slabElevationCm, rf.slabElevationCm + rf.parapetHeightCm, primaryWallMat, 'RoofParapetBack', geos);
  const pL = createAxisAlignedBoxCm(0, roofFrontY, rf.parapetThicknessCm, baseD, rf.slabElevationCm, rf.slabElevationCm + rf.parapetHeightCm, primaryWallMat, 'RoofParapetLeft', geos);
  const pR = createAxisAlignedBoxCm(baseW - rf.parapetThicknessCm, roofFrontY, baseW, baseD, rf.slabElevationCm, rf.slabElevationCm + rf.parapetHeightCm, primaryWallMat, 'RoofParapetRight', geos);
  const cpF = createAxisAlignedBoxCm(-3, roofFrontY - 3, baseW + 3, roofFrontY + rf.parapetThicknessCm + 3, rf.slabElevationCm + rf.parapetHeightCm, rf.slabElevationCm + rf.parapetHeightCm + 6, copingMat, 'RoofCopingFront', geos);
  const cpB = createAxisAlignedBoxCm(-3, baseD - rf.parapetThicknessCm - 3, baseW + 3, baseD + 3, rf.slabElevationCm + rf.parapetHeightCm, rf.slabElevationCm + rf.parapetHeightCm + 6, copingMat, 'RoofCopingBack', geos);
  for (const m of [roofSlab, pF, pB, pL, pR, cpF, cpB]) if (m) roofGroup.add(m);

  if (rf.hasPenthouseCore) {
    const ph = createRectSlabCm(rf.penthouseRectCm, rf.slabElevationCm, rf.slabElevationCm + rf.penthouseHeightCm, accentMat, 'ElevatorPenthouseCore', geos);
    const ms = createRectSlabCm(rf.mechanicalScreenRectCm, rf.slabElevationCm, rf.slabElevationCm + 145, accentMat, 'RoofMechanicalScreen', geos);
    if (ph) roofGroup.add(ph);
    if (ms) roofGroup.add(ms);
  }

  if (rf.setbackTerraceRectCm && topLevel) {
    const st = rf.setbackTerraceRectCm;
    const tZ = topLevel.elevationCm;
    const tSlab = createRectSlabCm(st, tZ - 18, tZ, balconyFloorMat, 'SetbackTerraceSlab', geos);
    const tRail = createAxisAlignedBoxCm(st.xCm, st.yCm, st.xCm + st.widthCm, st.yCm + 4, tZ, tZ + 110, glassMat, 'SetbackTerraceGlassRail', geos);
    const tCap = createAxisAlignedBoxCm(st.xCm, st.yCm - 1, st.xCm + st.widthCm, st.yCm + 5, tZ + 110, tZ + 114, railMetalMat, 'SetbackTerraceRailCap', geos);
    // Pergola beams over setback terrace
    const pergZ = tZ + topLevel.clearHeightCm;
    const pBeamF = createAxisAlignedBoxCm(st.xCm + 15, st.yCm + 25, st.xCm + st.widthCm - 15, st.yCm + 40, pergZ - 16, pergZ, accentMat, 'TerracePergolaBeam', geos);
    for (const m of [tSlab, tRail, tCap, pBeamF]) if (m) roofGroup.add(m);
    const postCount = 4;
    for (let pi = 0; pi < postCount; pi += 1) {
      const px = st.xCm + 25 + ((st.widthCm - 50) * pi) / (postCount - 1);
      const post = createAxisAlignedBoxCm(px - 6, st.yCm + 26, px + 6, st.yCm + 38, tZ, pergZ, accentMat, `TerracePergolaPost_${pi}`, geos);
      if (post) roofGroup.add(post);
    }
  }

  root.add(roofGroup);

  return {
    group: root,
    dispose: () => {
      for (const g of geos) g.dispose();
      mats.dispose();
    },
  };
}

export async function compileApartmentToThreeGlb(compiled: CompiledApartmentBuilding): Promise<{
  glbBuffer: Buffer;
  sceneDescriptor: ApartmentThreeSceneDescriptor;
}> {
  const { group, dispose } = buildApartmentThreeGroup(compiled);
  const sceneDescriptor = buildApartmentThreeSceneDescriptor(compiled);
  try {
    const glbBuffer = await threeObjectToGlbBuffer(group, {
      sceneName: `Apartment_${compiled.projectName}`,
      skipContactShadowDecals: true,
      extras: {
        kind: 'turkish_apartment_building',
        projectName: compiled.projectName,
        totalFloorCount: compiled.metrics.totalFloorCount,
        totalUnits: compiled.metrics.totalUnits,
        aboveGroundHeightM: compiled.metrics.aboveGroundHeightM,
      },
    });
    return { glbBuffer, sceneDescriptor };
  } finally {
    dispose();
  }
}
