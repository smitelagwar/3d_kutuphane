import type { ArchitecturalAsset } from './catalogTypes';

export type RoomStageId =
  | 'banyo_tile_closeup'
  | 'banyo_vanity_counter'
  | 'banyo_toilet_wall'
  | 'banyo_spa_tub'
  | 'banyo_shower_zone'
  | 'banyo_floor_bathmat'
  | 'kitchen_counter_wall'
  | 'kitchen_cabinet_wall'
  | 'kitchen_open_floor'
  | 'laundry_room_modern'
  | 'salon_sofa_oak'
  | 'salon_coffee_table'
  | 'salon_tv_bookcase'
  | 'dining_room_oak'
  | 'bedroom_master'
  | 'bedroom_wardrobe'
  | 'entryway_foyer'
  | 'entryway_door_corridor'
  | 'kids_playroom'
  | 'exterior_villa_garden'
  | 'exterior_facade_wall'
  | 'study_desk_oak';

export type StageMountMode = 'floor' | 'counter' | 'wall' | 'ceiling';

export interface RoomStageSpec {
  id: RoomStageId;
  imageUrl: string;
  mountMode: StageMountMode;
  /** Normalized Y (0=top, 1=bottom) where the bottom of floor/counter items sits */
  anchorNormY: number;
  /** Normalized Y center for wall-mounted items */
  wallCenterNormY: number;
  /** Normalized Y top edge for ceiling-mounted items */
  ceilingTopNormY: number;
  /** Default horizontal target fill fraction (0..1) */
  maxWidthFrac: number;
  /** Default vertical target fill fraction (0..1) */
  maxHeightFrac: number;
  /** Default camera yaw in degrees (0 = straight front, positive = camera right looking left) */
  yawDeg: number;
  /** Default camera pitch in degrees (positive = slightly looking down) */
  pitchDeg: number;
  /** Key directional sunlight vector [x, y, z] matching the Corona backplate window */
  keyLightDir: [number, number, number];
  /** Warmth tint of the key light */
  keyLightHex: number;
  keyLightIntensity: number;
  /** Ground/counter bounce color for HemisphereLight */
  bounceHex: number;
  /** Shadow opacity for floor/counter shadow catcher */
  floorShadowOpacity: number;
  /** Whether to place a rear vertical wall shadow catcher right behind the asset */
  useWallShadow: boolean;
  wallShadowOpacity: number;
  /** Subtle contact AO shadow opacity beneath the asset footprint */
  contactAoOpacity: number;
}

export const ROOM_STAGE_SPECS: Record<RoomStageId, RoomStageSpec> = {
  banyo_tile_closeup: {
    id: 'banyo_tile_closeup',
    imageUrl: '/assets/room-stages/banyo_tile_closeup.jpg',
    mountMode: 'wall',
    anchorNormY: 0.82,
    wallCenterNormY: 0.48,
    ceilingTopNormY: 0.06,
    maxWidthFrac: 0.54,
    maxHeightFrac: 0.54,
    yawDeg: 14,
    pitchDeg: 5,
    keyLightDir: [-3.2, 4.2, 3.6],
    keyLightHex: 0xfff3e2,
    keyLightIntensity: 1.48,
    bounceHex: 0xd6c7b4,
    floorShadowOpacity: 0.0,
    useWallShadow: true,
    wallShadowOpacity: 0.3,
    contactAoOpacity: 0.0,
  },
  banyo_vanity_counter: {
    id: 'banyo_vanity_counter',
    imageUrl: '/assets/room-stages/banyo_vanity_counter.jpg',
    mountMode: 'counter',
    anchorNormY: 0.72,
    wallCenterNormY: 0.45,
    ceilingTopNormY: 0.08,
    maxWidthFrac: 0.5,
    maxHeightFrac: 0.48,
    yawDeg: 16,
    pitchDeg: 8,
    keyLightDir: [-3.4, 4.4, 3.2],
    keyLightHex: 0xfff5e8,
    keyLightIntensity: 1.45,
    bounceHex: 0xe2dbd0,
    floorShadowOpacity: 0.28,
    useWallShadow: false,
    wallShadowOpacity: 0.12,
    contactAoOpacity: 0.42,
  },
  banyo_toilet_wall: {
    id: 'banyo_toilet_wall',
    imageUrl: '/assets/room-stages/banyo_toilet_wall.jpg',
    mountMode: 'floor',
    anchorNormY: 0.91,
    wallCenterNormY: 0.46,
    ceilingTopNormY: 0.08,
    maxWidthFrac: 0.56,
    maxHeightFrac: 0.58,
    yawDeg: 14,
    pitchDeg: 6,
    keyLightDir: [-3.6, 4.2, 3.5],
    keyLightHex: 0xfff3e2,
    keyLightIntensity: 1.44,
    bounceHex: 0xd9ccb8,
    floorShadowOpacity: 0.28,
    useWallShadow: true,
    wallShadowOpacity: 0.16,
    contactAoOpacity: 0.44,
  },
  banyo_spa_tub: {
    id: 'banyo_spa_tub',
    imageUrl: '/assets/room-stages/banyo_spa_tub.jpg',
    mountMode: 'floor',
    anchorNormY: 0.85,
    wallCenterNormY: 0.48,
    ceilingTopNormY: 0.1,
    maxWidthFrac: 0.66,
    maxHeightFrac: 0.48,
    yawDeg: 18,
    pitchDeg: 8,
    keyLightDir: [-3.8, 4.5, 3.4],
    keyLightHex: 0xfff4e6,
    keyLightIntensity: 1.46,
    bounceHex: 0xd9cbb6,
    floorShadowOpacity: 0.3,
    useWallShadow: false,
    wallShadowOpacity: 0.1,
    contactAoOpacity: 0.46,
  },
  banyo_shower_zone: {
    id: 'banyo_shower_zone',
    imageUrl: '/assets/room-stages/banyo_shower_zone.jpg',
    mountMode: 'floor',
    anchorNormY: 0.87,
    wallCenterNormY: 0.46,
    ceilingTopNormY: 0.08,
    maxWidthFrac: 0.52,
    maxHeightFrac: 0.46,
    yawDeg: 15,
    pitchDeg: 8,
    keyLightDir: [-3.2, 4.6, 3.2],
    keyLightHex: 0xfff6ec,
    keyLightIntensity: 1.42,
    bounceHex: 0xc4beb5,
    floorShadowOpacity: 0.28,
    useWallShadow: false,
    wallShadowOpacity: 0.14,
    contactAoOpacity: 0.42,
  },
  banyo_floor_bathmat: {
    id: 'banyo_floor_bathmat',
    imageUrl: '/assets/room-stages/banyo_floor_bathmat.jpg',
    mountMode: 'floor',
    anchorNormY: 0.86,
    wallCenterNormY: 0.5,
    ceilingTopNormY: 0.1,
    maxWidthFrac: 0.6,
    maxHeightFrac: 0.42,
    yawDeg: 14,
    pitchDeg: 20,
    keyLightDir: [-3.4, 4.8, 3.2],
    keyLightHex: 0xfff3e2,
    keyLightIntensity: 1.42,
    bounceHex: 0xd5c8b5,
    floorShadowOpacity: 0.22,
    useWallShadow: false,
    wallShadowOpacity: 0.0,
    contactAoOpacity: 0.3,
  },
  kitchen_counter_wall: {
    id: 'kitchen_counter_wall',
    imageUrl: '/assets/room-stages/kitchen_counter_wall.jpg',
    mountMode: 'counter',
    anchorNormY: 0.58,
    wallCenterNormY: 0.42,
    ceilingTopNormY: 0.0,
    maxWidthFrac: 0.52,
    maxHeightFrac: 0.42,
    yawDeg: 14,
    pitchDeg: 8,
    keyLightDir: [-2.8, 4.6, 3.5],
    keyLightHex: 0xfff2de,
    keyLightIntensity: 1.44,
    bounceHex: 0xe3d8c8,
    floorShadowOpacity: 0.26,
    useWallShadow: false,
    wallShadowOpacity: 0.14,
    contactAoOpacity: 0.42,
  },
  kitchen_cabinet_wall: {
    id: 'kitchen_cabinet_wall',
    imageUrl: '/assets/room-stages/kitchen_cabinet_wall.jpg',
    mountMode: 'wall',
    anchorNormY: 0.9,
    wallCenterNormY: 0.44,
    ceilingTopNormY: 0.08,
    maxWidthFrac: 0.52,
    maxHeightFrac: 0.58,
    yawDeg: 12,
    pitchDeg: 5,
    keyLightDir: [-3.5, 4.2, 3.4],
    keyLightHex: 0xfff1dc,
    keyLightIntensity: 1.42,
    bounceHex: 0xd4c6b4,
    floorShadowOpacity: 0.0,
    useWallShadow: true,
    wallShadowOpacity: 0.2,
    contactAoOpacity: 0.0,
  },
  kitchen_open_floor: {
    id: 'kitchen_open_floor',
    imageUrl: '/assets/room-stages/kitchen_open_floor.jpg',
    mountMode: 'floor',
    anchorNormY: 0.87,
    wallCenterNormY: 0.48,
    ceilingTopNormY: 0.08,
    maxWidthFrac: 0.54,
    maxHeightFrac: 0.64,
    yawDeg: 14,
    pitchDeg: 5,
    keyLightDir: [-3.8, 4.2, 3.2],
    keyLightHex: 0xfff6ea,
    keyLightIntensity: 1.48,
    bounceHex: 0xd9cfc1,
    floorShadowOpacity: 0.28,
    useWallShadow: false,
    wallShadowOpacity: 0.12,
    contactAoOpacity: 0.46,
  },
  laundry_room_modern: {
    id: 'laundry_room_modern',
    imageUrl: '/assets/room-stages/laundry_room_modern.jpg',
    mountMode: 'floor',
    anchorNormY: 0.86,
    wallCenterNormY: 0.46,
    ceilingTopNormY: 0.08,
    maxWidthFrac: 0.54,
    maxHeightFrac: 0.62,
    yawDeg: 14,
    pitchDeg: 5,
    keyLightDir: [-3.8, 4.4, 3.2],
    keyLightHex: 0xfff6ea,
    keyLightIntensity: 1.38,
    bounceHex: 0xcfc9bf,
    floorShadowOpacity: 0.28,
    useWallShadow: false,
    wallShadowOpacity: 0.14,
    contactAoOpacity: 0.46,
  },
  salon_sofa_oak: {
    id: 'salon_sofa_oak',
    imageUrl: '/assets/room-stages/salon_sofa_oak.jpg',
    mountMode: 'floor',
    anchorNormY: 0.88,
    wallCenterNormY: 0.46,
    ceilingTopNormY: 0.08,
    maxWidthFrac: 0.64,
    maxHeightFrac: 0.52,
    yawDeg: 16,
    pitchDeg: 6,
    keyLightDir: [-3.8, 4.2, 3.4],
    keyLightHex: 0xfff3e0,
    keyLightIntensity: 1.46,
    bounceHex: 0xd2ba9a,
    floorShadowOpacity: 0.3,
    useWallShadow: false,
    wallShadowOpacity: 0.0,
    contactAoOpacity: 0.48,
  },
  salon_coffee_table: {
    id: 'salon_coffee_table',
    imageUrl: '/assets/room-stages/salon_coffee_table.jpg',
    mountMode: 'floor',
    anchorNormY: 0.86,
    wallCenterNormY: 0.46,
    ceilingTopNormY: 0.08,
    maxWidthFrac: 0.66,
    maxHeightFrac: 0.56,
    yawDeg: 18,
    pitchDeg: 8,
    keyLightDir: [-3.8, 4.4, 3.2],
    keyLightHex: 0xfff5e6,
    keyLightIntensity: 1.48,
    bounceHex: 0xd0b48d,
    floorShadowOpacity: 0.3,
    useWallShadow: false,
    wallShadowOpacity: 0.0,
    contactAoOpacity: 0.46,
  },
  salon_tv_bookcase: {
    id: 'salon_tv_bookcase',
    imageUrl: '/assets/room-stages/salon_tv_bookcase.jpg',
    mountMode: 'floor',
    anchorNormY: 0.89,
    wallCenterNormY: 0.46,
    ceilingTopNormY: 0.06,
    maxWidthFrac: 0.62,
    maxHeightFrac: 0.62,
    yawDeg: 12,
    pitchDeg: 5,
    keyLightDir: [-3.2, 4.5, 3.5],
    keyLightHex: 0xfff2df,
    keyLightIntensity: 1.42,
    bounceHex: 0xd2bfaa,
    floorShadowOpacity: 0.28,
    useWallShadow: false,
    wallShadowOpacity: 0.14,
    contactAoOpacity: 0.46,
  },
  dining_room_oak: {
    id: 'dining_room_oak',
    imageUrl: '/assets/room-stages/dining_room_oak.jpg',
    mountMode: 'floor',
    anchorNormY: 0.87,
    wallCenterNormY: 0.46,
    ceilingTopNormY: 0.08,
    maxWidthFrac: 0.64,
    maxHeightFrac: 0.54,
    yawDeg: 18,
    pitchDeg: 8,
    keyLightDir: [-3.8, 4.2, 3.3],
    keyLightHex: 0xfff3e0,
    keyLightIntensity: 1.48,
    bounceHex: 0xcfb28c,
    floorShadowOpacity: 0.3,
    useWallShadow: false,
    wallShadowOpacity: 0.0,
    contactAoOpacity: 0.48,
  },
  bedroom_master: {
    id: 'bedroom_master',
    imageUrl: '/assets/room-stages/bedroom_master.jpg',
    mountMode: 'floor',
    anchorNormY: 0.87,
    wallCenterNormY: 0.46,
    ceilingTopNormY: 0.08,
    maxWidthFrac: 0.62,
    maxHeightFrac: 0.56,
    yawDeg: 16,
    pitchDeg: 6,
    keyLightDir: [-3.6, 4.2, 3.4],
    keyLightHex: 0xfff2df,
    keyLightIntensity: 1.44,
    bounceHex: 0xd0bca3,
    floorShadowOpacity: 0.28,
    useWallShadow: false,
    wallShadowOpacity: 0.12,
    contactAoOpacity: 0.46,
  },
  bedroom_wardrobe: {
    id: 'bedroom_wardrobe',
    imageUrl: '/assets/room-stages/bedroom_wardrobe.jpg',
    mountMode: 'floor',
    anchorNormY: 0.88,
    wallCenterNormY: 0.46,
    ceilingTopNormY: 0.08,
    maxWidthFrac: 0.58,
    maxHeightFrac: 0.64,
    yawDeg: 14,
    pitchDeg: 5,
    keyLightDir: [-3.8, 4.4, 3.2],
    keyLightHex: 0xfff4e4,
    keyLightIntensity: 1.44,
    bounceHex: 0xd0b899,
    floorShadowOpacity: 0.3,
    useWallShadow: false,
    wallShadowOpacity: 0.14,
    contactAoOpacity: 0.48,
  },
  entryway_foyer: {
    id: 'entryway_foyer',
    imageUrl: '/assets/room-stages/entryway_foyer.jpg',
    mountMode: 'floor',
    anchorNormY: 0.87,
    wallCenterNormY: 0.48,
    ceilingTopNormY: 0.08,
    maxWidthFrac: 0.58,
    maxHeightFrac: 0.62,
    yawDeg: 14,
    pitchDeg: 5,
    keyLightDir: [-3.8, 4.3, 3.4],
    keyLightHex: 0xfff4e5,
    keyLightIntensity: 1.44,
    bounceHex: 0xd9cfc1,
    floorShadowOpacity: 0.28,
    useWallShadow: false,
    wallShadowOpacity: 0.14,
    contactAoOpacity: 0.46,
  },
  entryway_door_corridor: {
    id: 'entryway_door_corridor',
    imageUrl: '/assets/room-stages/entryway_door_corridor.jpg',
    mountMode: 'floor',
    anchorNormY: 0.86,
    wallCenterNormY: 0.48,
    ceilingTopNormY: 0.08,
    maxWidthFrac: 0.54,
    maxHeightFrac: 0.64,
    yawDeg: 8,
    pitchDeg: 4,
    keyLightDir: [-2.2, 4.6, 3.6],
    keyLightHex: 0xfff1dc,
    keyLightIntensity: 1.4,
    bounceHex: 0xdacbb6,
    floorShadowOpacity: 0.26,
    useWallShadow: true,
    wallShadowOpacity: 0.22,
    contactAoOpacity: 0.42,
  },
  kids_playroom: {
    id: 'kids_playroom',
    imageUrl: '/assets/room-stages/kids_playroom.jpg',
    mountMode: 'floor',
    anchorNormY: 0.87,
    wallCenterNormY: 0.47,
    ceilingTopNormY: 0.08,
    maxWidthFrac: 0.58,
    maxHeightFrac: 0.54,
    yawDeg: 16,
    pitchDeg: 7,
    keyLightDir: [-3.8, 4.2, 3.3],
    keyLightHex: 0xfff5e6,
    keyLightIntensity: 1.46,
    bounceHex: 0xd4be9f,
    floorShadowOpacity: 0.28,
    useWallShadow: false,
    wallShadowOpacity: 0.0,
    contactAoOpacity: 0.46,
  },
  exterior_villa_garden: {
    id: 'exterior_villa_garden',
    imageUrl: '/assets/room-stages/exterior_villa_garden.jpg',
    mountMode: 'floor',
    anchorNormY: 0.87,
    wallCenterNormY: 0.48,
    ceilingTopNormY: 0.08,
    maxWidthFrac: 0.68,
    maxHeightFrac: 0.66,
    yawDeg: 18,
    pitchDeg: 7,
    keyLightDir: [-4.2, 5.2, 3.0],
    keyLightHex: 0xfff5e4,
    keyLightIntensity: 1.5,
    bounceHex: 0xc2b99b,
    floorShadowOpacity: 0.32,
    useWallShadow: false,
    wallShadowOpacity: 0.0,
    contactAoOpacity: 0.44,
  },
  exterior_facade_wall: {
    id: 'exterior_facade_wall',
    imageUrl: '/assets/room-stages/exterior_facade_wall.jpg',
    mountMode: 'wall',
    anchorNormY: 0.85,
    wallCenterNormY: 0.47,
    ceilingTopNormY: 0.08,
    maxWidthFrac: 0.5,
    maxHeightFrac: 0.52,
    yawDeg: 14,
    pitchDeg: 5,
    keyLightDir: [-3.8, 4.8, 3.2],
    keyLightHex: 0xfff4e0,
    keyLightIntensity: 1.46,
    bounceHex: 0xd4c8b4,
    floorShadowOpacity: 0.0,
    useWallShadow: true,
    wallShadowOpacity: 0.3,
    contactAoOpacity: 0.0,
  },
  study_desk_oak: {
    id: 'study_desk_oak',
    imageUrl: '/assets/room-stages/study_desk_oak.jpg',
    mountMode: 'counter',
    anchorNormY: 0.78,
    wallCenterNormY: 0.45,
    ceilingTopNormY: 0.08,
    maxWidthFrac: 0.54,
    maxHeightFrac: 0.5,
    yawDeg: 16,
    pitchDeg: 10,
    keyLightDir: [-3.6, 4.4, 3.2],
    keyLightHex: 0xfff5e6,
    keyLightIntensity: 1.44,
    bounceHex: 0xc9a87c,
    floorShadowOpacity: 0.3,
    useWallShadow: false,
    wallShadowOpacity: 0.1,
    contactAoOpacity: 0.44,
  },
};

export interface AssetStagePlan {
  stage: RoomStageSpec;
  mountMode: StageMountMode;
  yawDeg: number;
  pitchDeg: number;
  maxWidthFrac: number;
  maxHeightFrac: number;
  anchorNormY: number;
}

function normText(asset: ArchitecturalAsset): string {
  return `${asset.name} ${asset.subCategory || ''} ${asset.slug} ${(asset.searchKeywords || []).join(' ')}`.toLowerCase();
}

/**
 * Deterministically assigns the ideal Corona room stage backplate and calibrated camera framing
 * for any of the 1,006 catalog assets based on category, placement, and real metric dimensions.
 */
export function selectRoomStageForAsset(asset: ArchitecturalAsset): AssetStagePlan {
  const txt = normText(asset);
  const { width, depth, height } = asset.dimensionsCm;
  const maxDim = Math.max(width, depth, height);

  let stageId: RoomStageId = 'salon_sofa_oak';
  let mountModeOverride: StageMountMode | null = null;
  let yawOverride: number | null = null;
  let pitchOverride: number | null = null;
  let maxHeightOverride: number | null = null;
  let maxWidthOverride: number | null = null;
  let anchorOverride: number | null = null;

  const nameLowerAll = asset.name.toLowerCase();

  if (asset.placement === 'ceiling') {
    stageId =
      asset.category === 'Mutfak Ankastre'
        ? 'kitchen_counter_wall'
        : asset.category === 'Yemek & Mutfak'
          ? 'dining_room_oak'
          : 'salon_tv_bookcase';
    mountModeOverride = 'ceiling';
    const isRecessedSpot = /gömme|gomme|downlight|kardan|alçıpan|alcipan/.test(nameLowerAll) && maxDim <= 35;
    yawOverride = 16;
    pitchOverride = asset.category === 'Mutfak Ankastre' ? 6 : isRecessedSpot ? -16 : -10;
    maxWidthOverride = isRecessedSpot ? 0.36 : 0.6;
    maxHeightOverride = isRecessedSpot ? 0.32 : 0.44;
  } else if (asset.category === 'Banyo') {
    if (/paspas|halı|hali/.test(nameLowerAll)) {
      stageId = 'banyo_floor_bathmat';
      pitchOverride = 22;
      yawOverride = 14;
      maxWidthOverride = 0.58;
      maxHeightOverride = 0.4;
    } else if (/süzgeç|suzgec|gider/.test(nameLowerAll)) {
      stageId = 'banyo_shower_zone';
      mountModeOverride = 'floor';
      pitchOverride = 22;
      yawOverride = 14;
      maxWidthOverride = 0.54;
      maxHeightOverride = 0.36;
    } else if (/küvet|kuvet|jakuzi/.test(nameLowerAll)) {
      stageId = 'banyo_spa_tub';
      yawOverride = 20;
      pitchOverride = 10;
      maxWidthOverride = 0.68;
      maxHeightOverride = 0.48;
    } else if (
      /fırçalık|fircalik|çöp kova|cop kova|çamaşır|camasir|sepet|baskül|baskul|tartı|tarti/.test(nameLowerAll) &&
      !/diş|dis/.test(nameLowerAll) &&
      asset.placement !== 'wall-mounted'
    ) {
      stageId = 'banyo_toilet_wall';
      mountModeOverride = 'floor';
      yawOverride = 14;
      pitchOverride = height <= 10 ? 22 : 6;
      maxWidthOverride = height <= 10 ? 0.46 : 0.52;
      maxHeightOverride = height <= 10 ? 0.34 : 0.54;
    } else if (/ayaklı|ayakli|stand|merdiven/.test(nameLowerAll) && !/ayna/.test(nameLowerAll)) {
      stageId = 'banyo_toilet_wall';
      mountModeOverride = 'floor';
      yawOverride = 16;
      pitchOverride = 6;
      maxHeightOverride = 0.62;
    } else if (
      /katlı|katlanmış|katlanmis|diş fırçalık|dis fircalik|pamukluk|kavanoz|şişe|sise|sabunluk/.test(
        nameLowerAll,
      ) &&
      asset.placement !== 'wall-mounted' &&
      height <= 36
    ) {
      stageId = 'banyo_vanity_counter';
      mountModeOverride = 'counter';
      yawOverride = 16;
      pitchOverride = height <= 16 ? 14 : 9;
      maxWidthOverride = maxDim <= 24 ? 0.4 : 0.52;
      maxHeightOverride = maxDim <= 24 ? 0.42 : 0.44;
    } else if (
      /masaüstü|masaustu|ayaklı|ayakli/.test(nameLowerAll) &&
      /ayna/.test(nameLowerAll) &&
      asset.placement !== 'wall-mounted' &&
      height <= 50
    ) {
      stageId = 'banyo_vanity_counter';
      mountModeOverride = 'counter';
      yawOverride = 14;
      pitchOverride = 7;
      maxWidthOverride = 0.46;
      maxHeightOverride = 0.48;
    } else if (
      /aplik/.test(nameLowerAll) ||
      (asset.placement === 'wall-mounted' &&
        !/duşakabin|dusakabin|duş seti|dus seti|duş başlığı|dus basligi|tepe duş|tepe dus/.test(nameLowerAll))
    ) {
      stageId = maxDim <= 95 ? 'banyo_tile_closeup' : 'banyo_toilet_wall';
      mountModeOverride = 'wall';
      yawOverride = /ayna|panel|kumanda|niş|nis/.test(nameLowerAll) ? 6 : 14;
      pitchOverride = 4;
      maxWidthOverride = 0.52;
      maxHeightOverride = 0.54;
    } else if (
      /lavabo batarya|musluk/.test(txt) &&
      !/duş|dus/.test(nameLowerAll) &&
      !/dolab|dolap/.test(txt) &&
      height <= 42
    ) {
      stageId = 'banyo_vanity_counter';
      mountModeOverride = 'counter';
      yawOverride = 16;
      pitchOverride = height <= 18 ? 14 : 8;
      maxWidthOverride = maxDim <= 24 ? 0.36 : 0.52;
      maxHeightOverride = maxDim <= 24 ? 0.44 : 0.42;
    } else if (/duş|dus|duşakabin|dusakabin/.test(nameLowerAll)) {
      stageId = 'banyo_shower_zone';
      if (height <= 20) {
        pitchOverride = 20;
        maxWidthOverride = 0.54;
        maxHeightOverride = 0.34;
      }
    } else if (
      /çanak|canak|tezgah üstü|tezgah altı|tezgah ustu|tezgah alti/.test(txt) &&
      /lavabo/.test(txt) &&
      asset.id !== 'bath-uc-ds-r208-05'
    ) {
      stageId = 'banyo_vanity_counter';
      mountModeOverride = 'counter';
      yawOverride = 16;
      pitchOverride = 14;
      maxWidthOverride = 0.52;
      maxHeightOverride = 0.4;
    } else if (
      /batarya|lavabo/.test(nameLowerAll) &&
      !/dolab|dolap/.test(nameLowerAll) &&
      height <= 42
    ) {
      stageId = 'banyo_vanity_counter';
      mountModeOverride = 'counter';
      yawOverride = 16;
      pitchOverride = height <= 18 ? 14 : 8;
      maxWidthOverride = maxDim <= 24 ? 0.36 : 0.52;
      maxHeightOverride = maxDim <= 24 ? 0.44 : 0.42;
    } else if (/ayna|havlupan|havluluk|kağıt|kagit|askı|aski|rezervuar|kumanda/.test(nameLowerAll)) {
      stageId = maxDim <= 90 ? 'banyo_tile_closeup' : 'banyo_toilet_wall';
      mountModeOverride = 'wall';
      yawOverride = /ayna|panel|kumanda/.test(nameLowerAll) ? 6 : 14;
      pitchOverride = 4;
      maxWidthOverride = 0.52;
      maxHeightOverride = 0.56;
    } else if (/alaturka|hela/.test(txt)) {
      stageId = 'banyo_shower_zone';
      pitchOverride = 22;
      yawOverride = 14;
      maxWidthOverride = 0.52;
      maxHeightOverride = 0.38;
    } else {
      stageId = 'banyo_toilet_wall';
      yawOverride = 14;
      pitchOverride = 6;
    }
  } else if (asset.category === 'Çamaşır Odası') {
    if (height <= 32 && /deterjan|şişe|sise/.test(txt)) {
      stageId = 'banyo_vanity_counter';
      mountModeOverride = 'counter';
      yawOverride = 14;
      pitchOverride = 8;
      maxWidthOverride = 0.42;
      maxHeightOverride = 0.44;
    } else if (height <= 32 && /ütü|utu/.test(nameLowerAll)) {
      stageId = 'study_desk_oak';
      mountModeOverride = 'counter';
      anchorOverride = 0.78;
      yawOverride = 16;
      pitchOverride = 10;
      maxWidthOverride = 0.5;
      maxHeightOverride = 0.44;
    } else {
      stageId = 'laundry_room_modern';
      if (asset.placement === 'wall-mounted') {
        mountModeOverride = 'wall';
        yawOverride = 10;
        pitchOverride = 4;
        maxHeightOverride = 0.56;
      } else if (height <= 55) {
        yawOverride = 16;
        pitchOverride = 12;
        maxWidthOverride = 0.48;
        maxHeightOverride = 0.38;
      } else {
        yawOverride = 12;
        pitchOverride = 5;
        maxHeightOverride = 0.62;
      }
    }
  } else if (asset.category === 'Mutfak Ankastre') {
    if (/3'lü|3’lü|uclu|üçlü|ankastre set/.test(nameLowerAll) && height >= 140) {
      stageId = 'kitchen_open_floor';
      mountModeOverride = 'floor';
      yawOverride = 14;
      pitchOverride = 5;
      maxWidthOverride = 0.52;
      maxHeightOverride = 0.72;
    } else if (/asansörlü|asansorlu|downdraft|tezgah içi|tezgah ici/.test(nameLowerAll)) {
      stageId = 'kitchen_counter_wall';
      mountModeOverride = 'counter';
      yawOverride = 14;
      pitchOverride = height <= 25 ? 16 : 8;
      maxWidthOverride = 0.54;
      maxHeightOverride = 0.44;
    } else if (/davlumbaz|aspiratör|aspirator/.test(txt)) {
      stageId = 'kitchen_counter_wall';
      if (/dolap altı|dolap alti|dolap içi|dolap ici|gömme|gomme|sürgülü|surgulu|düz kutu|duz kutu|t-tipi/.test(txt)) {
        // Slim under-cabinet / flat-box range hoods mount directly below the upper kitchen cabinet line
        mountModeOverride = 'wall';
        yawOverride = 12;
        pitchOverride = 10;
        maxWidthOverride = 0.56;
        maxHeightOverride = 0.36;
      } else {
        // Chimney hood rises cleanly from ceiling over open travertine backsplash & Calacatta counter
        mountModeOverride = 'ceiling';
        yawOverride = 12;
        pitchOverride = 5;
        maxWidthOverride = 0.46;
        maxHeightOverride = 0.5;
      }
    } else if (/ocak|mikrodalga|kahve|evye|batarya/.test(txt) && height <= 50) {
      stageId = 'kitchen_counter_wall';
      mountModeOverride = 'counter';
      yawOverride = 14;
      pitchOverride = height <= 16 ? 18 : 8;
      maxWidthOverride = 0.52;
      maxHeightOverride = 0.4;
    } else if (/fırın|firin/.test(txt) && asset.placement === 'wall-mounted') {
      stageId = 'kitchen_counter_wall';
      mountModeOverride = 'counter';
      anchorOverride = 0.62;
      yawOverride = 12;
      pitchOverride = 6;
      maxWidthOverride = 0.46;
      maxHeightOverride = 0.48;
    } else {
      stageId = 'kitchen_open_floor';
      yawOverride = 14;
      pitchOverride = 5;
      maxHeightOverride = 0.64;
    }
  } else if (asset.category === 'Elektrik Tesisatı') {
    stageId = 'entryway_door_corridor';
    mountModeOverride = 'wall';
    yawOverride = 8;
    pitchOverride = 4;
    maxWidthOverride = maxDim <= 20 ? 0.38 : 0.48;
    maxHeightOverride = maxDim <= 20 ? 0.44 : 0.52;
  } else if (asset.category === 'Antre & Giriş') {
    if (asset.placement === 'wall-mounted' || /duvar ray|duvar askı|duvar aski/.test(txt)) {
      stageId = 'entryway_door_corridor';
      mountModeOverride = 'wall';
      yawOverride = 8;
      pitchOverride = 4;
      maxWidthOverride = 0.54;
      maxHeightOverride = 0.4;
    } else if (/kapı|kapi|çelik|celik/.test(txt)) {
      stageId = 'entryway_door_corridor';
      yawOverride = 8;
      pitchOverride = 4;
      maxHeightOverride = 0.68;
    } else {
      stageId = 'entryway_foyer';
      yawOverride = 14;
      pitchOverride = 5;
      maxHeightOverride = height >= 140 ? 0.64 : 0.5;
    }
  } else if (asset.category === 'Mimari & Çalışma') {
    if (
      /kombi|radyatör|radyator|termostat|diafon|sayaç|sayac|vana|klima|termosifon|kollektör|kollektor|yangın dolab|yangin dolab/.test(
        nameLowerAll,
      )
    ) {
      stageId = 'laundry_room_modern';
      mountModeOverride = 'wall';
      yawOverride = 10;
      pitchOverride = 4;
      maxWidthOverride = 0.56;
      maxHeightOverride = 0.58;
    } else if (/perde|jaluzi|stor/.test(nameLowerAll)) {
      stageId = 'salon_tv_bookcase';
      mountModeOverride = 'ceiling';
      yawOverride = 8;
      pitchOverride = 4;
      maxWidthOverride = 0.64;
      maxHeightOverride = 0.72;
    } else if (/pencere|vasistas/.test(nameLowerAll)) {
      stageId = 'salon_tv_bookcase';
      mountModeOverride = 'wall';
      yawOverride = 8;
      pitchOverride = 4;
      maxWidthOverride = 0.62;
      maxHeightOverride = 0.62;
    } else if (/kapı|kapi|asansör|asansor/.test(nameLowerAll)) {
      stageId = 'entryway_door_corridor';
      yawOverride = 10;
      pitchOverride = 4;
      maxHeightOverride = 0.68;
    } else if (/merdiven/.test(nameLowerAll)) {
      stageId = 'salon_coffee_table';
      yawOverride = 22;
      pitchOverride = 8;
      maxWidthOverride = 0.7;
      maxHeightOverride = 0.62;
    } else if (
      height <= 65 &&
      (/masaüstü|masaustu|saat|kalem|kitap|defter|laptop|monitör|monitor|klavye|fare|mouse|tablet|kulaklık|kulaklik|yazıcı|yazici|konsol|gamepad|zımba|zimba|gözlük|gozluk|küre|kure|çanta|canta|kırtasiye|kirtasiye/.test(
        nameLowerAll,
      ) ||
        !/çalışma masası|calisma masasi|bilgisayar masası|ofis masası|yemek masası|öğrenci masası|ogrenci masasi|koltuk|sandalye|tabure|keson|dolap|sıra|sira/.test(
          nameLowerAll,
        ))
    ) {
      stageId = 'study_desk_oak';
      mountModeOverride = 'counter';
      anchorOverride = 0.78;
      yawOverride = 16;
      pitchOverride = height <= 8 ? 22 : height <= 18 ? 14 : 9;
      maxWidthOverride = width >= height * 3 ? 0.64 : 0.54;
      maxHeightOverride = height <= 8 ? 0.36 : 0.5;
    } else {
      stageId = 'dining_room_oak';
      yawOverride = 18;
      pitchOverride = 8;
    }
  } else if (asset.category === 'Aydınlatma') {
    if (asset.placement === 'wall-mounted' || /aplik|duvar/.test(txt)) {
      stageId = 'salon_tv_bookcase';
      mountModeOverride = 'wall';
      yawOverride = 12;
      pitchOverride = 4;
      maxWidthOverride = 0.44;
      maxHeightOverride = 0.46;
    } else if (height <= 90 && /abajur|masa lamba|çalışma lamba|calisma lamba/.test(txt)) {
      stageId = 'study_desk_oak';
      mountModeOverride = 'counter';
      anchorOverride = 0.78;
      yawOverride = 14;
      pitchOverride = 8;
      maxWidthOverride = 0.5;
      maxHeightOverride = 0.54;
    } else if (height <= 70) {
      stageId = 'study_desk_oak';
      mountModeOverride = 'counter';
      anchorOverride = 0.78;
      yawOverride = 14;
      pitchOverride = 8;
      maxHeightOverride = 0.5;
    } else {
      stageId = 'salon_sofa_oak';
      yawOverride = 16;
      pitchOverride = 6;
      maxHeightOverride = 0.66;
    }
  } else if (asset.category === 'Dekor & Bitki') {
    const nameLower = asset.name.toLowerCase();
    if (/ayna/.test(nameLower)) {
      stageId = 'entryway_foyer';
      mountModeOverride = height >= 160 ? 'floor' : 'wall';
      yawOverride = 8;
      pitchOverride = 4;
      maxHeightOverride = 0.66;
    } else if (/duvar tablo|duvar çerçeve|duvar cerceve|duvar saat/.test(nameLower)) {
      stageId = 'salon_tv_bookcase';
      mountModeOverride = 'wall';
      yawOverride = 8;
      pitchOverride = 4;
      maxWidthOverride = 0.56;
      maxHeightOverride = 0.56;
    } else if (/kırlent|kirlent|yastık|yastik/.test(nameLower)) {
      stageId = 'salon_sofa_oak';
      mountModeOverride = 'floor';
      yawOverride = 16;
      pitchOverride = 14;
      maxWidthOverride = 0.58;
      maxHeightOverride = 0.42;
    } else if (asset.id === 'kh-cam-samdan-fener') {
      stageId = 'salon_tv_bookcase';
      mountModeOverride = 'ceiling';
      yawOverride = 16;
      pitchOverride = -6;
      maxWidthOverride = 0.42;
      maxHeightOverride = 0.62;
    } else if (
      height <= 55 &&
      !/saksı bitki|saksi bitki|ağac|agac|eğrelti|egrelti|antoryum|kalatya|bitki/.test(nameLower)
    ) {
      const needsWarmOakContrast =
        /çay|cay|kahve|porselen|heykel|at heykel|vazo|seramik|şamdan|samdan|fener/.test(nameLower);
      stageId = needsWarmOakContrast ? 'study_desk_oak' : 'banyo_vanity_counter';
      mountModeOverride = 'counter';
      anchorOverride = needsWarmOakContrast ? 0.78 : 0.72;
      yawOverride = 16;
      const isWideLowSet = width >= height * 3 && height <= 20;
      pitchOverride = isWideLowSet ? 18 : height <= 16 ? 16 : 9;
      maxWidthOverride = isWideLowSet ? 0.66 : 0.48;
      maxHeightOverride = 0.46;
    } else if (height <= 45) {
      stageId = 'study_desk_oak';
      mountModeOverride = 'counter';
      anchorOverride = 0.78;
      yawOverride = 16;
      pitchOverride = 9;
      maxWidthOverride = 0.44;
      maxHeightOverride = 0.46;
    } else {
      stageId = 'salon_sofa_oak';
      yawOverride = 16;
      pitchOverride = 7;
    }
  } else if (asset.category === 'Yemek & Mutfak') {
    stageId = 'dining_room_oak';
    yawOverride = 18;
    pitchOverride = 8;
  } else if (asset.category === 'Yatak Odası') {
    stageId = /gardırop|gardirop|dolap/.test(txt) ? 'bedroom_wardrobe' : 'bedroom_master';
    yawOverride = 14;
    pitchOverride = 6;
  } else if (asset.category === 'Çocuk & Oyun') {
    if (/satranç|satranc/.test(nameLowerAll)) {
      stageId = 'study_desk_oak';
      mountModeOverride = 'counter';
      anchorOverride = 0.79;
      yawOverride = 18;
      pitchOverride = 20;
      maxWidthOverride = 0.62;
      maxHeightOverride = 0.4;
    } else if (asset.id === 'ph-rubber-duck-toy') {
      stageId = 'banyo_vanity_counter';
      mountModeOverride = 'counter';
      anchorOverride = 0.73;
      yawOverride = 18;
      pitchOverride = 12;
      maxWidthOverride = 0.34;
      maxHeightOverride = 0.36;
    } else {
      stageId = 'kids_playroom';
      yawOverride = 16;
      const isFlatMatOrRug = /halı|hali|mat|pist|ray/.test(txt) && height <= 18;
      pitchOverride = isFlatMatOrRug ? 16 : height <= 18 ? 11 : 8;
      if (isFlatMatOrRug) {
        maxWidthOverride = 0.6;
        maxHeightOverride = 0.3;
        anchorOverride = 0.93;
      } else if (height <= 22) {
        maxWidthOverride = 0.5;
        maxHeightOverride = 0.44;
        anchorOverride = 0.87;
      }
    }
  } else if (asset.category === 'Dış Cephe') {
    if (
      asset.placement === 'wall-mounted' ||
      asset.id === 'ph-villa-street-lamp-02' ||
      /klima dış|klima dis|doğalgaz servis|dogalgaz servis|igdaş|igdas|duvar fener|aplik/.test(nameLowerAll)
    ) {
      stageId = 'exterior_facade_wall';
      mountModeOverride = 'wall';
      yawOverride = 14;
      pitchOverride = 5;
      maxWidthOverride = 0.5;
      maxHeightOverride = 0.52;
    } else if (/fener/.test(nameLowerAll) && height <= 55) {
      stageId = 'exterior_villa_garden';
      mountModeOverride = 'floor';
      anchorOverride = 0.87;
      yawOverride = 16;
      pitchOverride = 8;
      maxWidthOverride = 0.42;
      maxHeightOverride = 0.5;
    } else if (/çim|cim/.test(nameLowerAll) && height <= 80) {
      stageId = 'exterior_villa_garden';
      mountModeOverride = 'floor';
      anchorOverride = 0.9;
      yawOverride = 14;
      pitchOverride = 22;
      maxWidthOverride = 0.84;
      maxHeightOverride = 0.46;
    } else if (/çalı|cali|peyzaj çalı|peyzaj cali/.test(nameLowerAll) && height <= 120) {
      stageId = 'exterior_villa_garden';
      mountModeOverride = 'floor';
      anchorOverride = 0.88;
      yawOverride = 16;
      pitchOverride = 14;
      maxWidthOverride = 0.78;
      maxHeightOverride = 0.52;
    } else {
      stageId = 'exterior_villa_garden';
      mountModeOverride = 'floor';
      anchorOverride = 0.87;
      yawOverride = 18;
      pitchOverride = 7;
      maxWidthOverride = 0.72;
      maxHeightOverride = 0.68;
    }
  } else {
    // Salon & fallback
    if (asset.placement === 'wall-mounted' || /duvara monte|yüzer|yuzer/.test(txt)) {
      stageId = 'salon_tv_bookcase';
      mountModeOverride = 'wall';
      yawOverride = 10;
      pitchOverride = 4;
      maxWidthOverride = 0.58;
      maxHeightOverride = 0.52;
    } else if (/kitaplık|kitaplik|tv|ünite|unite|konsol|dresuar/.test(txt)) {
      stageId = 'salon_tv_bookcase';
      yawOverride = 12;
      pitchOverride = 5;
    } else if (/sehpa/.test(txt)) {
      stageId = 'salon_coffee_table';
      yawOverride = 18;
      pitchOverride = 10;
      maxWidthOverride = 0.58;
      maxHeightOverride = 0.44;
    } else {
      stageId = 'salon_sofa_oak';
      yawOverride = 16;
      pitchOverride = 6;
    }
  }

  const stage = ROOM_STAGE_SPECS[stageId];
  return {
    stage,
    mountMode: mountModeOverride ?? stage.mountMode,
    yawDeg: yawOverride ?? stage.yawDeg,
    pitchDeg: pitchOverride ?? stage.pitchDeg,
    maxWidthFrac: maxWidthOverride ?? stage.maxWidthFrac,
    maxHeightFrac: maxHeightOverride ?? stage.maxHeightFrac,
    anchorNormY: anchorOverride ?? stage.anchorNormY,
  };
}

function pitchDegClamp(v: number): number {
  return Math.max(-20, Math.min(35, v));
}

/**
 * Computes the vertical lens-shift pixel offset (`viewOffsetY`) for `PerspectiveCamera.setViewOffset`
 * so the projected model lands cleanly on the target floor, countertop, wall-center, or ceiling anchor.
 *
 * In Three.js `setViewOffset(w, h, 0, offsetY, w, h)`:
 * Moving the sub-window DOWN (`offsetY > 0`) shifts the rendered subject UP on screen;
 * moving the sub-window UP (`offsetY < 0`) shifts the rendered subject DOWN on screen.
 */
export function computeTiltShiftOffsetY(params: {
  mountMode: StageMountMode;
  projectedTopNormY: number;
  projectedBottomNormY: number;
  anchorNormY: number;
  wallCenterNormY: number;
  ceilingTopNormY: number;
  viewportHeightPx: number;
}): number {
  const {
    mountMode,
    projectedTopNormY,
    projectedBottomNormY,
    anchorNormY,
    wallCenterNormY,
    ceilingTopNormY,
    viewportHeightPx,
  } = params;

  let desiredDeltaNormY = 0;
  if (mountMode === 'floor' || mountMode === 'counter') {
    desiredDeltaNormY = anchorNormY - projectedBottomNormY;
  } else if (mountMode === 'ceiling') {
    desiredDeltaNormY = ceilingTopNormY - projectedTopNormY;
  } else {
    const currentCenter = (projectedTopNormY + projectedBottomNormY) / 2;
    desiredDeltaNormY = wallCenterNormY - currentCenter;
  }

  // Clamp shift so floor/wall items keep 4% padding, while ceiling fixtures/chimneys can flush-mount at top edge
  const minTopMargin = mountMode === 'ceiling' ? 0.0 : 0.04;
  const clampedDelta = Math.max(
    minTopMargin - projectedTopNormY,
    Math.min(0.96 - projectedBottomNormY, desiredDeltaNormY),
  );

  // Negative of desired screen delta moves the view window in the opposite direction
  return Math.round(-clampedDelta * viewportHeightPx);
}
