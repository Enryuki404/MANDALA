import { FACTIONS, FACTIONS_BY_ID } from './factions';
import {
  buildInitialNodes,
  buildMapEdges,
  createStarterHomeBuildings,
  createStarterHomeGarrison,
} from './mapData';
import {
  CLASSIC_VILLAGE_TILE_ROWS_14,
  DEPOSIT_META,
  FLOOD_TIME_MULT,
  LEGACY_VILLAGE_GRID_SIZE,
  RIVER_CROSSING_ATTACK_MULT,
  RIVER_CROSSING_TIME_MULT,
  SHIP_CAPACITY,
  TERRAIN_DEFS,
  VILLAGE_GRID_SIZE,
  VILLAGE_TILE_INFO,
  VILLAGE_TILE_ROWS,
  VillageTileType,
  expandLegacyTileRows,
  generateNodeDeposits,
  generateVillageTileRows,
  getDeterministicNodeInteriorPreview,
  getNodeProductionMultipliers,
  getSeason,
  getVillageTileType,
  isVillageTileAdjacentToWater,
  nodeEntryBlock,
  nodeMoveMultiplier,
  pctText,
} from './terrain';
import {
  ActiveConstruction,
  ActiveDisaster,
  ArmyComposition,
  BuildingType,
  CasusBelli,
  DiplomaticRelation,
  DisasterType,
  EdgeType,
  FactionState,
  FactionTier,
  GameNotification,
  GameState,
  IslandRegion,
  MapEdge,
  MapNode,
  MarketTradeType,
  MovingForce,
  NodeResourceDeposit,
  NodeVillageData,
  PlacedVillageBuilding,
  PlayerRoleInFaction,
  PlayerVillage,
  PrasastiEntry,
  Proposal,
  ProposalType,
  QuestItem,
  ResourcePool,
  ResourceType,
  UnitType,
  VillageBuildingId,
  VillageTier,
} from './types';

export const UNIT_COSTS: Record<UnitType, Partial<ResourcePool>> = {
  infanteri: { beras: 18, besi: 6, emas: 4 },
  pemanah: { beras: 16, kayu: 10, emas: 5 },
  kavaleri: { beras: 28, besi: 10, garam: 6, emas: 12 },
  meriam: { kayu: 22, besi: 28, emas: 24 },
  armada: { kayu: 35, besi: 10, garam: 10, emas: 18 },
};

export const UNIT_POWER: Record<UnitType, number> = {
  infanteri: 1.0,
  pemanah: 1.15,
  kavaleri: 1.65,
  meriam: 2.6,
  armada: 1.85,
};

export const VILLAGE_GRID_COLS = VILLAGE_GRID_SIZE;
export const VILLAGE_GRID_ROWS = VILLAGE_GRID_SIZE;

export const VILLAGE_TIER_ORDER: Record<VillageTier, number> = {
  desa: 1,
  kadipaten: 2,
  kerajaan: 3,
};

export const VILLAGE_TIER_LABELS: Record<VillageTier, string> = {
  desa: 'Desa',
  kadipaten: 'Kadipaten',
  kerajaan: 'Kerajaan',
};

export function normalizeVillageTier(tier: FactionTier | VillageTier | string | undefined): VillageTier {
  if (tier === 'kerajaan') return 'kerajaan';
  if (tier === 'kadipaten') return 'kadipaten';
  return 'desa';
}

export function deriveBalaiLevelFromTier(tier: FactionTier | VillageTier | string | undefined): number {
  if (tier === 'kerajaan') return 5;
  if (tier === 'kadipaten') return 3;
  return 1;
}

export function deriveTierFromBalaiLevel(balaiLevel: number): VillageTier {
  if (balaiLevel >= 5) return 'kerajaan';
  if (balaiLevel >= 3) return 'kadipaten';
  return 'desa';
}

export function getVillageBuilderSlotCount(tier: VillageTier): number {
  if (tier === 'kerajaan') return 4;
  if (tier === 'kadipaten') return 3;
  return 2;
}

export function getVillageBalaiLevel(village: NodeVillageData | undefined | null): number {
  if (!village) return 1;
  const balai = village.placedBuildings.find((b) => b.type === 'pendopo');
  if (balai && balai.level >= 1) return balai.level;
  return deriveBalaiLevelFromTier(village.tier);
}

export function getNodeBalaiLevel(state: GameState, nodeId: string): number {
  const village = state.nodeVillages?.[nodeId];
  if (village) return getVillageBalaiLevel(village);
  const node = state.nodes[nodeId];
  if (!node?.ownerFactionId) return 1;
  const ownerFaction = state.factions[node.ownerFactionId];
  return deriveBalaiLevelFromTier(ownerFaction?.tier);
}

export function formatBuildDuration(gameMinutes: number): string {
  const totalSec = Math.max(0, Math.ceil(gameMinutes * 60));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) {
    return mins > 0 ? `${hours}j ${mins}m` : `${hours}j`;
  }
  if (mins > 0) {
    return secs > 0 && mins < 10 ? `${mins}m ${secs}d` : `${mins}m`;
  }
  return `${secs}d`;
}

export const VILLAGE_BUILDING_META: Record<
  VillageBuildingId,
  {
    id: VillageBuildingId;
    name: string;
    icon: string;
    description: string;
    baseCost: Partial<ResourcePool>;
    harvestResource: ResourceType | null;
    harvestPerHourPerLevel: number;
    maxLevel: number;
    size: 1 | 2;
    unlockBalaiLevel: number;
    unlockTier: VillageTier;
    buildMinutes: number;
    maxCount: (balaiLvl: number) => number;
  }
> = {
  pendopo: {
    id: 'pendopo',
    name: 'Balai Agung',
    icon: '🏛️',
    description:
      'Kunci utama desamu. Level bangunan lain tidak boleh melebihi Balai Agung. Upgrade Balai untuk membuka bangunan baru, batas level, dan slot tukang.',
    baseCost: { kayu: 90, beras: 80, emas: 70 },
    harvestResource: null,
    harvestPerHourPerLevel: 0,
    maxLevel: 5,
    size: 2,
    unlockBalaiLevel: 1,
    unlockTier: 'desa',
    buildMinutes: 45,
    maxCount: () => 1,
  },
  sawah: {
    id: 'sawah',
    name: 'Sawah Terasering',
    icon: '🌾',
    description: 'Menghasilkan panen Beras berkala. Taruh dekat Lumbung untuk +15% hasil panen!',
    baseCost: { kayu: 50, emas: 30 },
    harvestResource: 'beras',
    harvestPerHourPerLevel: 26,
    maxLevel: 5,
    size: 2,
    unlockBalaiLevel: 1,
    unlockTier: 'desa',
    buildMinutes: 15,
    maxCount: (p) => Math.min(4, p + 1),
  },
  lumbung: {
    id: 'lumbung',
    name: 'Lumbung Padi',
    icon: '🏚️',
    description: 'Hub supply wilayah & memberi bonus panen ke Sawah di sekitarnya.',
    baseCost: { kayu: 75, beras: 40, emas: 40 },
    harvestResource: null,
    harvestPerHourPerLevel: 0,
    maxLevel: 5,
    size: 2,
    unlockBalaiLevel: 1,
    unlockTier: 'desa',
    buildMinutes: 15,
    maxCount: (p) => Math.min(3, Math.ceil(p / 2) + 1),
  },
  jati: {
    id: 'jati',
    name: 'Penggergajian Jati',
    icon: '🪵',
    description: 'Mengolah Kayu Jati untuk pembangunan tembok, desa, dan kapal.',
    baseCost: { beras: 45, emas: 35 },
    harvestResource: 'kayu',
    harvestPerHourPerLevel: 20,
    maxLevel: 5,
    size: 2,
    unlockBalaiLevel: 1,
    unlockTier: 'desa',
    buildMinutes: 15,
    maxCount: (p) => Math.min(3, Math.ceil(p / 2) + 1),
  },
  pasar: {
    id: 'pasar',
    name: 'Pasar Desa',
    icon: '⚖️',
    description: 'Menghasilkan Emas & Rempah serta membuka Perdagangan Pasar. Taruh dekat Balai/Dermaga (+15%).',
    baseCost: { kayu: 85, beras: 45, emas: 50 },
    harvestResource: 'emas',
    harvestPerHourPerLevel: 18,
    maxLevel: 5,
    size: 2,
    unlockBalaiLevel: 1,
    unlockTier: 'desa',
    buildMinutes: 20,
    maxCount: (p) => (p >= 3 ? 2 : 1),
  },
  pelabuhan: {
    id: 'pelabuhan',
    name: 'Dermaga Sungai & Garam',
    icon: '⛵',
    description: 'Memproduksi Garam pengawet bekal sekaligus menghubungkan desamu ke konvoi laut fraksi.',
    baseCost: { kayu: 95, emas: 60 },
    harvestResource: 'garam',
    harvestPerHourPerLevel: 14,
    maxLevel: 5,
    size: 2,
    unlockBalaiLevel: 1,
    unlockTier: 'desa',
    buildMinutes: 20,
    maxCount: (p) => (p >= 4 ? 2 : 1),
  },
  barak: {
    id: 'barak',
    name: 'Barak Laskar',
    icon: '⚔️',
    description: 'Melatih Infanteri, Pemanah, Kavaleri, Meriam, dan Kapal Jung.',
    baseCost: { kayu: 90, besi: 40, emas: 55 },
    harvestResource: null,
    harvestPerHourPerLevel: 0,
    maxLevel: 5,
    size: 2,
    unlockBalaiLevel: 1,
    unlockTier: 'desa',
    buildMinutes: 20,
    maxCount: (p) => (p >= 3 ? 2 : 1),
  },
  tembok: {
    id: 'tembok',
    name: 'Tembok Batu Desa',
    icon: '🧱',
    description: 'Tembok pertahanan 1×1 yang menyambung otomatis. Lindungi Balai & Lumbung ala CoC!',
    baseCost: { kayu: 18, besi: 6, emas: 8 },
    harvestResource: null,
    harvestPerHourPerLevel: 0,
    maxLevel: 5,
    size: 1,
    unlockBalaiLevel: 1,
    unlockTier: 'desa',
    buildMinutes: 8,
    maxCount: (p) => 8 + p * 8,
  },
  jalan: {
    id: 'jalan',
    name: 'Jalan Batu & Taman',
    icon: '🪨',
    description: 'Jalan setapak 1×1 untuk menata estetika tata kota Nusantara.',
    baseCost: { kayu: 8, emas: 5 },
    harvestResource: null,
    harvestPerHourPerLevel: 0,
    maxLevel: 1,
    size: 1,
    unlockBalaiLevel: 1,
    unlockTier: 'desa',
    buildMinutes: 5,
    maxCount: () => 40,
  },
  pandai_besi: {
    id: 'pandai_besi',
    name: 'Pandai Besi & Keris',
    icon: '⚒️',
    description: 'Menempa Besi & Belerang (terbuka di Balai Lv.2). Taruh dekat Barak untuk sinergi pasukan!',
    baseCost: { kayu: 80, emas: 55 },
    harvestResource: 'besi',
    harvestPerHourPerLevel: 14,
    maxLevel: 5,
    size: 2,
    unlockBalaiLevel: 2,
    unlockTier: 'desa',
    buildMinutes: 20,
    maxCount: (p) => (p >= 3 ? 2 : 1),
  },
  benteng: {
    id: 'benteng',
    name: 'Menara Jaga',
    icon: '🛡️',
    description: 'Menara pantau 1×1 dengan obor (terbuka di Balai Lv.2) yang memberi +16 Skor Pertahanan Base per level.',
    baseCost: { kayu: 85, besi: 45, emas: 55 },
    harvestResource: null,
    harvestPerHourPerLevel: 0,
    maxLevel: 5,
    size: 1,
    unlockBalaiLevel: 2,
    unlockTier: 'desa',
    buildMinutes: 15,
    maxCount: (p) => Math.min(6, p + 1),
  },
  kebun_rempah: {
    id: 'kebun_rempah',
    name: 'Kebun Rempah Nusantara',
    icon: '🌿',
    description: 'Perkebunan cengkeh & pala khusus Kadipaten (terbuka di Balai Lv.3). Taruh dekat Pasar untuk +10% sinergi!',
    baseCost: { kayu: 110, beras: 70, emas: 90 },
    harvestResource: 'rempah',
    harvestPerHourPerLevel: 16,
    maxLevel: 5,
    size: 2,
    unlockBalaiLevel: 3,
    unlockTier: 'kadipaten',
    buildMinutes: 25,
    maxCount: (p) => (p >= 5 ? 2 : 1),
  },
  balai_prajurit: {
    id: 'balai_prajurit',
    name: 'Ksatrian Adipati',
    icon: '🏯',
    description: 'Markas pasukan elit Kadipaten (terbuka di Balai Lv.4). Memberi +22 Pertahanan per level & +10% sinergi dekat Barak.',
    baseCost: { kayu: 130, besi: 85, emas: 110 },
    harvestResource: null,
    harvestPerHourPerLevel: 0,
    maxLevel: 5,
    size: 2,
    unlockBalaiLevel: 4,
    unlockTier: 'kadipaten',
    buildMinutes: 30,
    maxCount: () => 1,
  },
  candi: {
    id: 'candi',
    name: 'Candi Mandala',
    icon: '🛕',
    description: 'Monumen megah Kerajaan (terbuka di Balai Lv.5). Menghasilkan Emas melimpah & memberi +30 Pertahanan per level.',
    baseCost: { kayu: 180, besi: 110, rempah: 60, emas: 160 },
    harvestResource: 'emas',
    harvestPerHourPerLevel: 24,
    maxLevel: 5,
    size: 2,
    unlockBalaiLevel: 5,
    unlockTier: 'kerajaan',
    buildMinutes: 40,
    maxCount: () => 1,
  },
};

export function getBuildingBuildMinutes(type: VillageBuildingId, targetLevel: number): number {
  const meta = VILLAGE_BUILDING_META[type];
  if (type === 'pendopo') {
    const table: Record<number, number> = { 2: 45, 3: 75, 4: 110, 5: 150 };
    return table[targetLevel] ?? 45;
  }
  const lvl = Math.max(1, targetLevel);
  return Math.round(meta.buildMinutes * (1 + (lvl - 1) * 0.85));
}

export function getUnlockedBuildingsAtBalaiLevel(balaiLevel: number): VillageBuildingId[] {
  return (Object.keys(VILLAGE_BUILDING_META) as VillageBuildingId[]).filter(
    (id) => id !== 'pendopo' && VILLAGE_BUILDING_META[id].unlockBalaiLevel === balaiLevel,
  );
}

const WATERFRONT_VILLAGE_BUILDINGS: readonly VillageBuildingId[] = ['pelabuhan'];

export function villageHasWaterfront(tileRows?: readonly string[]): boolean {
  const size = VILLAGE_BUILDING_META.pelabuhan.size;
  for (let gy = 0; gy <= VILLAGE_GRID_ROWS - size; gy++) {
    for (let gx = 0; gx <= VILLAGE_GRID_COLS - size; gx++) {
      if (getVillagePlacementIssue([], 'pelabuhan', gx, gy, size, undefined, tileRows) === null) {
        return true;
      }
    }
  }
  return false;
}

export function getRequiredBuildingTypesForTier(
  tier: VillageTier,
  tileRows?: readonly string[],
): VillageBuildingId[] {
  const maxOrder = VILLAGE_TIER_ORDER[tier];
  const hasWater = villageHasWaterfront(tileRows);
  return (Object.keys(VILLAGE_BUILDING_META) as VillageBuildingId[]).filter((id) => {
    const meta = VILLAGE_BUILDING_META[id];
    if (VILLAGE_TIER_ORDER[meta.unlockTier] > maxOrder) return false;
    if (id === 'pelabuhan' && !hasWater) return false;
    return true;
  });
}

export interface VillageTierUpRequirementItem {
  type: VillageBuildingId;
  name: string;
  unlockBalaiLevel: number;
  status: 'built' | 'building' | 'missing';
}

export interface VillageTierUpStatus {
  currentTier: VillageTier;
  nextTier: VillageTier | null;
  requiredBalaiLevel: number;
  currentBalaiLevel: number;
  balaiReady: boolean;
  requirements: VillageTierUpRequirementItem[];
  missingTypes: VillageBuildingId[];
  buildingTypes: VillageBuildingId[];
  builtCount: number;
  totalCount: number;
  interiorFilled: boolean;
  unmetReasons: string[];
}

export function getVillageTierUpStatus(village: NodeVillageData): VillageTierUpStatus {
  const currentTier = normalizeVillageTier(village.tier);
  const nextTier: VillageTier | null =
    currentTier === 'desa' ? 'kadipaten' : currentTier === 'kadipaten' ? 'kerajaan' : null;
  const requiredBalaiLevel = currentTier === 'desa' ? 2 : currentTier === 'kadipaten' ? 4 : 5;
  const currentBalaiLevel = getVillageBalaiLevel(village);
  const balaiReady = currentBalaiLevel >= requiredBalaiLevel;

  const requiredTypes = getRequiredBuildingTypesForTier(currentTier, village.tileRows);
  const requirements: VillageTierUpRequirementItem[] = requiredTypes.map((type) => {
    const meta = VILLAGE_BUILDING_META[type];
    const hasCompleted = village.placedBuildings.some((b) => b.type === type && b.level >= 1);
    const isUnderConstruction =
      !hasCompleted &&
      village.activeConstructions.some((c) => c.buildingType === type && c.kind === 'build');
    return {
      type,
      name: meta.name,
      unlockBalaiLevel: meta.unlockBalaiLevel,
      status: hasCompleted ? 'built' : isUnderConstruction ? 'building' : 'missing',
    };
  });

  const missingTypes = requirements.filter((r) => r.status === 'missing').map((r) => r.type);
  const buildingTypes = requirements.filter((r) => r.status === 'building').map((r) => r.type);
  const builtCount = requirements.filter((r) => r.status === 'built').length;
  const totalCount = requirements.length;
  const interiorFilled = builtCount === totalCount;

  const unmetReasons: string[] = [];
  if (nextTier) {
    if (!balaiReady) {
      unmetReasons.push(
        `Balai Agung harus mencapai Lv.${requiredBalaiLevel} terlebih dahulu (saat ini Lv.${currentBalaiLevel}).`,
      );
    }
    if (missingTypes.length > 0) {
      const names = missingTypes.map((t) => VILLAGE_BUILDING_META[t].name).join(', ');
      unmetReasons.push(`Bangunan tier ${VILLAGE_TIER_LABELS[currentTier]} yang belum dibangun: ${names}.`);
    }
    if (buildingTypes.length > 0) {
      const names = buildingTypes.map((t) => VILLAGE_BUILDING_META[t].name).join(', ');
      unmetReasons.push(`Menunggu pembangunan selesai: ${names}.`);
    }
  }

  return {
    currentTier,
    nextTier,
    requiredBalaiLevel,
    currentBalaiLevel,
    balaiReady,
    requirements,
    missingTypes,
    buildingTypes,
    builtCount,
    totalCount,
    interiorFilled,
    unmetReasons,
  };
}

export function getUpgradeBuildingCost(
  state: GameState,
  bState: Pick<PlacedVillageBuilding, 'type' | 'level'>,
): Partial<ResourcePool> {
  const meta = VILLAGE_BUILDING_META[bState.type];
  const levelMult = 1 + bState.level * 0.5;
  const def = FACTIONS_BY_ID[state.playerFactionId];
  const cost: Partial<ResourcePool> = {};
  for (const [k, v] of Object.entries(meta.baseCost)) {
    if (!v) continue;
    let val = Math.round(v * levelMult);
    if (bState.type === 'pelabuhan' && k === 'kayu') {
      val = Math.round(val * def.modifiers.shipCostMult);
    }
    cost[k as keyof ResourcePool] = val;
  }
  return cost;
}

export interface BuildingUpgradeCheck {
  canUpgrade: boolean;
  reason?: string;
  blockedBy?:
    | 'max_level'
    | 'constructing'
    | 'balai_cap'
    | 'tier_interior'
    | 'builder_full'
    | 'resources';
  missingInterior?: VillageTierUpRequirementItem[];
  cost: Partial<ResourcePool>;
  durationMinutes: number;
  isTierUp: boolean;
  nextTier: VillageTier | null;
}

export function getBuildingUpgradeCheck(
  state: GameState,
  village: NodeVillageData,
  bState: PlacedVillageBuilding,
): BuildingUpgradeCheck {
  const meta = VILLAGE_BUILDING_META[bState.type];
  const nextLevel = bState.level + 1;
  const cost = getUpgradeBuildingCost(state, bState);
  const durationMinutes = getBuildingBuildMinutes(bState.type, nextLevel);
  const currentTier = normalizeVillageTier(village.tier);
  const nextTierForBalai =
    bState.type === 'pendopo' ? deriveTierFromBalaiLevel(nextLevel) : currentTier;
  const isTierUp =
    bState.type === 'pendopo' && VILLAGE_TIER_ORDER[nextTierForBalai] > VILLAGE_TIER_ORDER[currentTier];
  const nextTier = isTierUp ? nextTierForBalai : null;

  const activeEntry = village.activeConstructions.find((c) => c.buildingUid === bState.uid);
  if (activeEntry || bState.level <= 0) {
    return {
      canUpgrade: false,
      blockedBy: 'constructing',
      reason: 'Bangunan sedang dikerjakan tukang.',
      cost,
      durationMinutes,
      isTierUp,
      nextTier,
    };
  }

  if (bState.level >= meta.maxLevel) {
    return {
      canUpgrade: false,
      blockedBy: 'max_level',
      reason: `${meta.name} sudah mencapai level maksimal (Lv.${meta.maxLevel}).`,
      cost,
      durationMinutes,
      isTierUp: false,
      nextTier: null,
    };
  }

  const balaiLevel = getVillageBalaiLevel(village);
  if (bState.type !== 'pendopo' && nextLevel > balaiLevel) {
    return {
      canUpgrade: false,
      blockedBy: 'balai_cap',
      reason: `Level ${meta.name} tidak boleh melebihi Balai Agung (Lv.${balaiLevel}). Upgrade Balai Agung ke Lv.${nextLevel} terlebih dahulu.`,
      cost,
      durationMinutes,
      isTierUp: false,
      nextTier: null,
    };
  }

  if (isTierUp) {
    const tierStatus = getVillageTierUpStatus(village);
    if (!tierStatus.interiorFilled) {
      const unmetItems = tierStatus.requirements.filter((r) => r.status !== 'built');
      const unmetNames = unmetItems.map((r) => r.name).join(', ');
      return {
        canUpgrade: false,
        blockedBy: 'tier_interior',
        reason: `Syarat naik ke ${VILLAGE_TIER_LABELS[nextTierForBalai]} belum terpenuhi! Selesaikan pembangunan semua jenis bangunan ${VILLAGE_TIER_LABELS[currentTier]} dulu: ${unmetNames}.`,
        missingInterior: unmetItems,
        cost,
        durationMinutes,
        isTierUp,
        nextTier,
      };
    }
  }

  const maxSlots = getVillageBuilderSlotCount(currentTier);
  const usedSlots = village.activeConstructions.length;
  if (usedSlots >= maxSlots) {
    return {
      canUpgrade: false,
      blockedBy: 'builder_full',
      reason: `Semua slot tukang sedang sibuk (${usedSlots}/${maxSlots}). Tunggu pembangunan selesai atau naikkan tier desa.`,
      cost,
      durationMinutes,
      isTierUp,
      nextTier,
    };
  }

  const faction = state.factions[state.playerFactionId];
  if (!canAfford(faction.resources, cost)) {
    return {
      canUpgrade: false,
      blockedBy: 'resources',
      reason: 'Sumber daya belum mencukupi untuk upgrade bangunan ini.',
      cost,
      durationMinutes,
      isTierUp,
      nextTier,
    };
  }

  return {
    canUpgrade: true,
    cost,
    durationMinutes,
    isTierUp,
    nextTier,
  };
}

export function getVillagePlacementIssue(
  placed: PlacedVillageBuilding[],
  type: VillageBuildingId,
  gx: number,
  gy: number,
  size: 1 | 2,
  ignoreUid?: string,
  tileRows?: readonly string[],
): string | null {
  if (gx < 0 || gy < 0 || gx + size > VILLAGE_GRID_COLS || gy + size > VILLAGE_GRID_ROWS) {
    return 'Di luar batas wilayah desa.';
  }
  for (const b of placed) {
    if (ignoreUid && b.uid === ignoreUid) continue;
    const overlapX = gx < b.gx + b.size && gx + size > b.gx;
    const overlapY = gy < b.gy + b.size && gy + size > b.gy;
    if (overlapX && overlapY) {
      return 'Petak bertumpukan dengan bangunan lain.';
    }
  }

  const requiresWaterfront = WATERFRONT_VILLAGE_BUILDINGS.includes(type);
  let satisfiesWaterfront = false;
  for (let dx = 0; dx < size; dx++) {
    for (let dy = 0; dy < size; dy++) {
      const cx = gx + dx;
      const cy = gy + dy;
      const tile = getVillageTileType(cx, cy, tileRows);
      if (tile === 'A') {
        return 'Tidak dapat membangun di atas sungai / air.';
      }
      if (tile === 'T' && type !== 'sawah') {
        return 'Sawah Terasering hanya boleh untuk Sawah (+25% Beras).';
      }
      if (
        tile === 'H' &&
        !requiresWaterfront &&
        !['jati', 'kebun_rempah', 'benteng', 'tembok', 'jalan'].includes(type)
      ) {
        return 'Hutan Rimba hanya untuk Penggergajian, Kebun Rempah, Menara, Tembok, atau Jalan.';
      }
      if (
        tile === 'B' &&
        !['pandai_besi', 'benteng', 'balai_prajurit', 'candi', 'tembok', 'jalan'].includes(type)
      ) {
        return 'Bukit & Dataran Tinggi hanya untuk Pandai Besi (+25% Besi), Menara, Ksatrian, Candi, Tembok, atau Jalan.';
      }
      if (tile === 'S' && !requiresWaterfront && !['pasar', 'benteng', 'tembok', 'jalan'].includes(type)) {
        return 'Pasir Pesisir hanya untuk Dermaga, Pasar, Menara, Tembok, atau Jalan.';
      }
      if (requiresWaterfront) {
        if (tile === 'S') {
          satisfiesWaterfront = true;
        } else if ((tile === 'P' || tile === 'L' || tile === 'H') && isVillageTileAdjacentToWater(cx, cy, tileRows)) {
          satisfiesWaterfront = true;
        }
      }
    }
  }

  if (requiresWaterfront && !satisfiesWaterfront) {
    return 'Dermaga harus berada di tepi sungai/pantai.';
  }
  return null;
}

export function canPlaceOnVillageGrid(
  placed: PlacedVillageBuilding[],
  gx: number,
  gy: number,
  size: 1 | 2,
  ignoreUid?: string,
  type?: VillageBuildingId,
  tileRows?: readonly string[],
): boolean {
  if (type) {
    return getVillagePlacementIssue(placed, type, gx, gy, size, ignoreUid, tileRows) === null;
  }
  if (gx < 0 || gy < 0 || gx + size > VILLAGE_GRID_COLS || gy + size > VILLAGE_GRID_ROWS) {
    return false;
  }
  for (const b of placed) {
    if (ignoreUid && b.uid === ignoreUid) continue;
    const overlapX = gx < b.gx + b.size && gx + size > b.gx;
    const overlapY = gy < b.gy + b.size && gy + size > b.gy;
    if (overlapX && overlapY) return false;
  }
  return true;
}

export interface VillageBuildingTerrainInfo {
  tileType: VillageTileType;
  name: string;
  icon: string;
  color: string;
  bonusMult: number;
  bonusLabel: string | null;
}

export function getVillageBuildingTerrainInfo(
  bState: Pick<PlacedVillageBuilding, 'type' | 'gx' | 'gy' | 'size'>,
  tileRows?: readonly string[],
): VillageBuildingTerrainInfo {
  let hasT = false;
  let hasL = false;
  let hasH = false;
  let hasB = false;
  let hasS = false;
  let touchesWater = false;

  for (let dx = 0; dx < bState.size; dx++) {
    for (let dy = 0; dy < bState.size; dy++) {
      const cx = bState.gx + dx;
      const cy = bState.gy + dy;
      const t = getVillageTileType(cx, cy, tileRows);
      if (t === 'T') hasT = true;
      if (t === 'L') hasL = true;
      if (t === 'H') hasH = true;
      if (t === 'B') hasB = true;
      if (t === 'S') hasS = true;
      if (isVillageTileAdjacentToWater(cx, cy, tileRows)) touchesWater = true;
    }
  }

  if (WATERFRONT_VILLAGE_BUILDINGS.includes(bState.type)) {
    if (hasS && touchesWater) {
      return {
        tileType: 'S',
        name: 'Pesisir & Sungai',
        icon: '🏖️',
        color: VILLAGE_TILE_INFO.S.color,
        bonusMult: 1.25,
        bonusLabel: 'Pesisir & Sungai (+25%)',
      };
    }
    if (hasS) {
      return {
        tileType: 'S',
        name: VILLAGE_TILE_INFO.S.name,
        icon: VILLAGE_TILE_INFO.S.icon,
        color: VILLAGE_TILE_INFO.S.color,
        bonusMult: 1.25,
        bonusLabel: `${VILLAGE_TILE_INFO.S.name} (+25%)`,
      };
    }
    if (touchesWater) {
      return {
        tileType: 'A',
        name: 'Tepi Sungai',
        icon: VILLAGE_TILE_INFO.A.icon,
        color: VILLAGE_TILE_INFO.A.color,
        bonusMult: 1.25,
        bonusLabel: 'Tepi Sungai (+25%)',
      };
    }
  }

  if (hasT) {
    const info = VILLAGE_TILE_INFO.T;
    const hasBonus = bState.type === 'sawah';
    return {
      tileType: 'T',
      name: info.name,
      icon: info.icon,
      color: info.color,
      bonusMult: hasBonus ? 1.25 : 1,
      bonusLabel: hasBonus ? 'Sawah Terasering (+25%)' : null,
    };
  }
  if (hasB) {
    const info = VILLAGE_TILE_INFO.B;
    const hasBonus = bState.type === 'pandai_besi';
    return {
      tileType: 'B',
      name: info.name,
      icon: info.icon,
      color: info.color,
      bonusMult: hasBonus ? 1.25 : 1,
      bonusLabel: hasBonus ? 'Bukit Berbatu (+25%)' : null,
    };
  }
  if (hasH) {
    const info = VILLAGE_TILE_INFO.H;
    const hasBonus = bState.type === 'jati' || bState.type === 'kebun_rempah';
    return {
      tileType: 'H',
      name: info.name,
      icon: info.icon,
      color: info.color,
      bonusMult: hasBonus ? 1.25 : 1,
      bonusLabel: hasBonus ? 'Hutan Rimba (+25%)' : null,
    };
  }
  if (hasL) {
    const info = VILLAGE_TILE_INFO.L;
    const bonusMult =
      bState.type === 'kebun_rempah' ? 1.2 : bState.type === 'sawah' ? 1.15 : 1;
    const bonusLabel =
      bState.type === 'kebun_rempah'
        ? 'Ladang Subur (+20%)'
        : bState.type === 'sawah'
          ? 'Ladang Subur (+15%)'
          : null;
    return {
      tileType: 'L',
      name: info.name,
      icon: info.icon,
      color: info.color,
      bonusMult,
      bonusLabel,
    };
  }
  if (hasS) {
    const info = VILLAGE_TILE_INFO.S;
    return {
      tileType: 'S',
      name: info.name,
      icon: info.icon,
      color: info.color,
      bonusMult: 1,
      bonusLabel: null,
    };
  }
  const info = VILLAGE_TILE_INFO.P;
  return {
    tileType: 'P',
    name: info.name,
    icon: info.icon,
    color: info.color,
    bonusMult: 1,
    bonusLabel: null,
  };
}

export function getNodeDeposits(state: GameState, nodeId: string): NodeResourceDeposit[] {
  const nv = state.nodeVillages?.[nodeId];
  if (nv && Array.isArray(nv.deposits) && nv.deposits.length > 0) {
    return nv.deposits;
  }
  const node = state.nodes[nodeId];
  if (!node) return [];
  return getDeterministicNodeInteriorPreview(node).deposits;
}

export function findMatchingDepositNearBuilding(
  bState: Pick<PlacedVillageBuilding, 'type' | 'gx' | 'gy' | 'size'>,
  deposits?: readonly NodeResourceDeposit[],
): NodeResourceDeposit | null {
  if (!deposits || deposits.length === 0) return null;
  const bCx = bState.gx + bState.size / 2;
  const bCy = bState.gy + bState.size / 2;
  for (const dep of deposits) {
    if (dep.quantity <= 0) continue;
    const meta = DEPOSIT_META[dep.type];
    if (!meta || !meta.bonusBuildings.includes(bState.type)) continue;
    const dist = Math.hypot(dep.gx + 0.5 - bCx, dep.gy + 0.5 - bCy);
    if (dist <= 2.65) return dep;
  }
  return null;
}

export interface VillageHarvestBreakdown {
  basePerHour: number;
  homeTerrainMult: number;
  homeTerrainName: string;
  homeTerrainIcon: string;
  localTileType: VillageTileType;
  localTileName: string;
  localTileIcon: string;
  localTileColor: string;
  tileBonusMult: number;
  tileBonusLabel: string | null;
  depositBonusMult: number;
  depositBonusLabel: string | null;
  synergyMult: number;
  perHour: number;
}

export function getVillageHarvestBreakdown(
  state: GameState,
  bState: PlacedVillageBuilding,
  nodeId?: string,
): VillageHarvestBreakdown {
  const meta = VILLAGE_BUILDING_META[bState.type];
  const targetNodeId = nodeId ?? state.playerVillage.homeNodeId;
  const targetNode = state.nodes[targetNodeId];
  const targetDef = targetNode ? TERRAIN_DEFS[targetNode.terrain] : TERRAIN_DEFS.sawah;
  const basePerHour = bState.level > 0 && meta.harvestResource ? meta.harvestPerHourPerLevel * bState.level : 0;

  let homeTerrainMult = 1;
  if (targetNode && meta.harvestResource) {
    const mults = getNodeProductionMultipliers(targetNode);
    homeTerrainMult = mults[meta.harvestResource] ?? 1;
  }

  const targetVillage = state.nodeVillages?.[targetNodeId];
  const localTerrain = getVillageBuildingTerrainInfo(bState, targetVillage?.tileRows);
  const tileBonusMult = localTerrain.bonusMult;
  const tileBonusLabel = localTerrain.bonusLabel;

  const nearDeposit = findMatchingDepositNearBuilding(bState, targetVillage?.deposits);
  const depositBonusMult = nearDeposit ? 1.15 : 1;
  const depositBonusLabel = nearDeposit
    ? `${DEPOSIT_META[nearDeposit.type].shortName} (+15%)`
    : null;

  const adjacencyBonusPct = targetVillage
    ? computeVillageLayoutStats(targetVillage.placedBuildings).adjacencyBonusPct
    : state.playerVillage.adjacencyBonusPct;
  const synergyMult = 1 + adjacencyBonusPct / 100;
  const perHour =
    Math.round(basePerHour * homeTerrainMult * tileBonusMult * depositBonusMult * synergyMult * 10) / 10;

  return {
    basePerHour,
    homeTerrainMult,
    homeTerrainName: targetDef.name,
    homeTerrainIcon: targetDef.icon,
    localTileType: localTerrain.tileType,
    localTileName: localTerrain.name,
    localTileIcon: localTerrain.icon,
    localTileColor: localTerrain.color,
    tileBonusMult,
    tileBonusLabel,
    depositBonusMult,
    depositBonusLabel,
    synergyMult,
    perHour,
  };
}

function centerDist(a: PlacedVillageBuilding, b: PlacedVillageBuilding): number {
  const ax = a.gx + a.size / 2;
  const ay = a.gy + a.size / 2;
  const bx = b.gx + b.size / 2;
  const by = b.gy + b.size / 2;
  return Math.hypot(ax - bx, ay - by);
}

export function computeVillageLayoutStats(placed: PlacedVillageBuilding[]): {
  baseDefenseScore: number;
  adjacencyBonusPct: number;
} {
  let defense = 0;
  let adjBonus = 0;

  const built = placed.filter((b) => b.level >= 1);
  const pendopo = built.find((b) => b.type === 'pendopo');
  const lumbungs = built.filter((b) => b.type === 'lumbung');
  const markets = built.filter((b) => b.type === 'pasar');
  const ports = built.filter((b) => b.type === 'pelabuhan');
  const sawahs = built.filter((b) => b.type === 'sawah');
  const baraks = built.filter((b) => b.type === 'barak');
  const smiths = built.filter((b) => b.type === 'pandai_besi');
  const spiceGardens = built.filter((b) => b.type === 'kebun_rempah');
  const ksatrians = built.filter((b) => b.type === 'balai_prajurit');
  const candis = built.filter((b) => b.type === 'candi');

  for (const b of built) {
    if (b.type === 'tembok') {
      const protectsCore =
        (pendopo && centerDist(b, pendopo) <= 3.6) ||
        lumbungs.some((l) => centerDist(b, l) <= 3.2);
      defense += Math.round(5 * b.level * (protectsCore ? 1.3 : 1));
    } else if (b.type === 'benteng') {
      defense += 16 * b.level;
    } else if (b.type === 'balai_prajurit') {
      defense += 22 * b.level;
    } else if (b.type === 'candi') {
      defense += 30 * b.level;
    }
  }

  for (const s of sawahs) {
    if (lumbungs.some((l) => centerDist(s, l) <= 4.2)) adjBonus += 15;
  }
  for (const m of markets) {
    if ((pendopo && centerDist(m, pendopo) <= 4.2) || ports.some((p) => centerDist(m, p) <= 4.2)) {
      adjBonus += 15;
    }
  }
  for (const br of baraks) {
    if (smiths.some((sm) => centerDist(br, sm) <= 4.2)) adjBonus += 10;
    if (ksatrians.some((ks) => centerDist(br, ks) <= 4.2)) adjBonus += 10;
  }
  for (const sp of spiceGardens) {
    if (markets.some((m) => centerDist(sp, m) <= 4.2)) adjBonus += 10;
  }
  for (const c of candis) {
    if (pendopo && centerDist(c, pendopo) <= 4.8) adjBonus += 10;
  }

  return {
    baseDefenseScore: defense,
    adjacencyBonusPct: Math.min(60, adjBonus),
  };
}

function findValidPendopoPosition(tileRows?: readonly string[]): { gx: number; gy: number } {
  const size = VILLAGE_BUILDING_META.pendopo.size;
  const centerGx = Math.floor((VILLAGE_GRID_COLS - size) / 2);
  const centerGy = Math.floor((VILLAGE_GRID_ROWS - size) / 2);

  const candidates: { gx: number; gy: number; dist: number; manhattan: number }[] = [];
  for (let gy = 0; gy <= VILLAGE_GRID_ROWS - size; gy++) {
    for (let gx = 0; gx <= VILLAGE_GRID_COLS - size; gx++) {
      candidates.push({
        gx,
        gy,
        dist: Math.hypot(gx - centerGx, gy - centerGy),
        manhattan: Math.abs(gx - centerGx) + Math.abs(gy - centerGy),
      });
    }
  }
  candidates.sort((a, b) => a.dist - b.dist || a.manhattan - b.manhattan || a.gy - b.gy || a.gx - b.gx);

  const isAllGrass = (gx: number, gy: number): boolean => {
    for (let dx = 0; dx < size; dx++) {
      for (let dy = 0; dy < size; dy++) {
        if (getVillageTileType(gx + dx, gy + dy, tileRows) !== 'P') return false;
      }
    }
    return true;
  };

  for (const c of candidates) {
    if (
      isAllGrass(c.gx, c.gy) &&
      getVillagePlacementIssue([], 'pendopo', c.gx, c.gy, size, undefined, tileRows) === null
    ) {
      return { gx: c.gx, gy: c.gy };
    }
  }
  for (const c of candidates) {
    if (getVillagePlacementIssue([], 'pendopo', c.gx, c.gy, size, undefined, tileRows) === null) {
      return { gx: c.gx, gy: c.gy };
    }
  }
  return { gx: centerGx, gy: centerGy };
}

function hasValidTileRows(rows: unknown): rows is string[] {
  return (
    Array.isArray(rows) &&
    rows.length === VILLAGE_GRID_ROWS &&
    rows.every((r) => typeof r === 'string' && r.length === VILLAGE_GRID_COLS)
  );
}

function isLegacyTileRows(rows: unknown): rows is string[] {
  return (
    Array.isArray(rows) &&
    rows.length >= 8 &&
    rows.length < VILLAGE_GRID_ROWS &&
    rows.every((r) => typeof r === 'string' && r.length === rows.length)
  );
}

function collectOccupiedTiles(placed: readonly PlacedVillageBuilding[]): Set<string> {
  const occupied = new Set<string>();
  for (const b of placed) {
    for (let dx = 0; dx < b.size; dx++) {
      for (let dy = 0; dy < b.size; dy++) {
        occupied.add(`${b.gx + dx},${b.gy + dy}`);
      }
    }
  }
  return occupied;
}

function findBestPlacementForStarter(
  placed: PlacedVillageBuilding[],
  type: VillageBuildingId,
  tileRows: readonly string[],
  anchorGx: number,
  anchorGy: number,
  preferredTiles: readonly VillageTileType[] = [],
  minDist = 0,
): { gx: number; gy: number } | null {
  const size = VILLAGE_BUILDING_META[type].size;
  const candidates: { gx: number; gy: number; prefHits: number; dist: number }[] = [];

  for (let gy = 0; gy <= VILLAGE_GRID_ROWS - size; gy++) {
    for (let gx = 0; gx <= VILLAGE_GRID_COLS - size; gx++) {
      if (getVillagePlacementIssue(placed, type, gx, gy, size, undefined, tileRows) !== null) {
        continue;
      }
      const dist = Math.hypot(gx + size / 2 - anchorGx, gy + size / 2 - anchorGy);
      if (dist < minDist) continue;
      let prefHits = 0;
      if (preferredTiles.length > 0) {
        for (let dx = 0; dx < size; dx++) {
          for (let dy = 0; dy < size; dy++) {
            if (preferredTiles.includes(getVillageTileType(gx + dx, gy + dy, tileRows))) {
              prefHits++;
            }
          }
        }
      }
      candidates.push({ gx, gy, prefHits, dist });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.prefHits - a.prefHits || a.dist - b.dist || a.gy - b.gy || a.gx - b.gx);
  return { gx: candidates[0].gx, gy: candidates[0].gy };
}

function buildStarterPlacedBuildings(tileRows: readonly string[]): PlacedVillageBuilding[] {
  const placed: PlacedVillageBuilding[] = [];
  const pendopoPos = findValidPendopoPosition(tileRows);
  const pCx = pendopoPos.gx + 1;
  const pCy = pendopoPos.gy + 1;

  placed.push({
    uid: 'vb_pendopo',
    type: 'pendopo',
    gx: pendopoPos.gx,
    gy: pendopoPos.gy,
    size: 2,
    level: 1,
    pendingHarvest: 0,
  });

  const sawahPos = findBestPlacementForStarter(placed, 'sawah', tileRows, pCx - 3, pCy + 2, ['T', 'L']);
  if (sawahPos) {
    placed.push({
      uid: 'vb_sawah_1',
      type: 'sawah',
      gx: sawahPos.gx,
      gy: sawahPos.gy,
      size: 2,
      level: 1,
      pendingHarvest: 24,
    });
  }

  const lumbungAnchorX = sawahPos ? (sawahPos.gx + 1 + pCx) / 2 : pCx + 2.5;
  const lumbungAnchorY = sawahPos ? (sawahPos.gy + 1 + pCy) / 2 : pCy - 1;
  const lumbungPos = findBestPlacementForStarter(placed, 'lumbung', tileRows, lumbungAnchorX, lumbungAnchorY, ['P']);
  if (lumbungPos) {
    placed.push({
      uid: 'vb_lumbung_1',
      type: 'lumbung',
      gx: lumbungPos.gx,
      gy: lumbungPos.gy,
      size: 2,
      level: 1,
      pendingHarvest: 0,
    });
  }

  const jatiPos = findBestPlacementForStarter(placed, 'jati', tileRows, pCx - 3, pCy - 3, ['H']);
  if (jatiPos) {
    placed.push({
      uid: 'vb_jati_1',
      type: 'jati',
      gx: jatiPos.gx,
      gy: jatiPos.gy,
      size: 2,
      level: 1,
      pendingHarvest: 16,
    });
  }

  const barakPos = findBestPlacementForStarter(placed, 'barak', tileRows, pCx + 2.5, pCy + 2, ['P']);
  if (barakPos) {
    placed.push({
      uid: 'vb_barak_1',
      type: 'barak',
      gx: barakPos.gx,
      gy: barakPos.gy,
      size: 2,
      level: 1,
      pendingHarvest: 0,
    });
  }

  const portPos = findBestPlacementForStarter(placed, 'pelabuhan', tileRows, pCx + 4, pCy + 2, ['S']);
  if (portPos) {
    placed.push({
      uid: 'vb_pelabuhan_1',
      type: 'pelabuhan',
      gx: portPos.gx,
      gy: portPos.gy,
      size: 2,
      level: 1,
      pendingHarvest: 12,
    });
  }

  // Starter defensive wall line north of Balai Agung
  const wallCoords: [number, number][] = [
    [pendopoPos.gx - 1, pendopoPos.gy - 1],
    [pendopoPos.gx, pendopoPos.gy - 1],
    [pendopoPos.gx + 1, pendopoPos.gy - 1],
    [pendopoPos.gx + 2, pendopoPos.gy - 1],
  ];
  let wallIdx = 1;
  for (const [wx, wy] of wallCoords) {
    if (getVillagePlacementIssue(placed, 'tembok', wx, wy, 1, undefined, tileRows) === null) {
      placed.push({
        uid: `vb_wall_${wallIdx++}`,
        type: 'tembok',
        gx: wx,
        gy: wy,
        size: 1,
        level: 1,
        pendingHarvest: 0,
      });
    }
  }

  // Starter stone road tiles south of Balai Agung
  const roadCoords: [number, number][] = [
    [pendopoPos.gx, pendopoPos.gy + 2],
    [pendopoPos.gx + 1, pendopoPos.gy + 2],
    [pendopoPos.gx + 1, pendopoPos.gy + 3],
  ];
  let roadIdx = 1;
  for (const [rx, ry] of roadCoords) {
    if (getVillagePlacementIssue(placed, 'jalan', rx, ry, 1, undefined, tileRows) === null) {
      placed.push({
        uid: `vb_road_${roadIdx++}`,
        type: 'jalan',
        gx: rx,
        gy: ry,
        size: 1,
        level: 1,
        pendingHarvest: 0,
      });
    }
  }

  return placed;
}

function hasValidDeposits(raw: unknown): raw is NodeResourceDeposit[] {
  return (
    Array.isArray(raw) &&
    raw.length > 0 &&
    raw.every(
      (d) =>
        d &&
        typeof d === 'object' &&
        typeof (d as NodeResourceDeposit).id === 'string' &&
        typeof (d as NodeResourceDeposit).type === 'string' &&
        (d as NodeResourceDeposit).type in DEPOSIT_META &&
        typeof (d as NodeResourceDeposit).gx === 'number' &&
        typeof (d as NodeResourceDeposit).gy === 'number' &&
        (d as NodeResourceDeposit).gx >= 0 &&
        (d as NodeResourceDeposit).gy >= 0 &&
        (d as NodeResourceDeposit).gx < VILLAGE_GRID_COLS &&
        (d as NodeResourceDeposit).gy < VILLAGE_GRID_ROWS &&
        typeof (d as NodeResourceDeposit).quantity === 'number',
    )
  );
}

function isValidVillageTier(v: unknown): v is VillageTier {
  return v === 'desa' || v === 'kadipaten' || v === 'kerajaan';
}

function sanitizeActiveConstructions(
  rawList: unknown,
  placed: PlacedVillageBuilding[],
): { list: ActiveConstruction[]; changed: boolean } {
  if (!Array.isArray(rawList)) {
    return { list: [], changed: true };
  }
  const uids = new Set(placed.map((b) => b.uid));
  const clean: ActiveConstruction[] = [];
  let changed = false;
  for (const item of rawList) {
    if (
      !item ||
      typeof item !== 'object' ||
      typeof (item as ActiveConstruction).id !== 'string' ||
      typeof (item as ActiveConstruction).buildingUid !== 'string' ||
      !uids.has((item as ActiveConstruction).buildingUid) ||
      !((item as ActiveConstruction).buildingType in VILLAGE_BUILDING_META) ||
      typeof (item as ActiveConstruction).remainingGameMinutes !== 'number' ||
      !Number.isFinite((item as ActiveConstruction).remainingGameMinutes) ||
      typeof (item as ActiveConstruction).totalGameMinutes !== 'number' ||
      !Number.isFinite((item as ActiveConstruction).totalGameMinutes)
    ) {
      changed = true;
      continue;
    }
    const c = item as ActiveConstruction;
    clean.push({
      id: c.id,
      kind: c.kind === 'upgrade' ? 'upgrade' : 'build',
      buildingUid: c.buildingUid,
      buildingType: c.buildingType,
      targetLevel: Math.max(1, Math.min(5, Math.round(c.targetLevel || 1))),
      remainingGameMinutes: Math.max(0, c.remainingGameMinutes),
      totalGameMinutes: Math.max(1, c.totalGameMinutes),
    });
  }
  return { list: clean, changed };
}

function normalizeVillageEntry(
  entry: Partial<NodeVillageData> & { nodeId: string; name: string; placedBuildings: PlacedVillageBuilding[] },
  fallbackTier: VillageTier,
  node?: MapNode,
): { village: NodeVillageData; changed: boolean } {
  let changed = false;
  let tileRows: string[];
  let coordOffset = 0;

  if (hasValidTileRows(entry.tileRows)) {
    tileRows = entry.tileRows;
  } else if (isLegacyTileRows(entry.tileRows)) {
    const expanded = expandLegacyTileRows(entry.tileRows, node);
    tileRows = expanded.tileRows;
    coordOffset = expanded.offset;
    changed = true;
  } else {
    // Pre-terrain save lacking tileRows: embed classic 14x14 inside 18x18 & shift legacy buildings
    const expanded = expandLegacyTileRows(CLASSIC_VILLAGE_TILE_ROWS_14, node);
    tileRows = expanded.tileRows;
    const allFitLegacy = entry.placedBuildings.every(
      (b) =>
        b.gx >= 0 &&
        b.gy >= 0 &&
        b.gx + b.size <= LEGACY_VILLAGE_GRID_SIZE &&
        b.gy + b.size <= LEGACY_VILLAGE_GRID_SIZE,
    );
    coordOffset = allFitLegacy ? expanded.offset : 0;
    changed = true;
  }

  let placed = entry.placedBuildings.map((b) => ({
    ...b,
    gx: Math.max(0, Math.min(VILLAGE_GRID_COLS - b.size, b.gx + coordOffset)),
    gy: Math.max(0, Math.min(VILLAGE_GRID_ROWS - b.size, b.gy + coordOffset)),
  }));
  const existingPendopo = placed.find((b) => b.type === 'pendopo');

  // Derive tier cleanly for old saves lacking entry.tier
  let tier: VillageTier;
  if (isValidVillageTier(entry.tier)) {
    tier = entry.tier;
  } else {
    changed = true;
    const fromPendopo = existingPendopo ? deriveTierFromBalaiLevel(existingPendopo.level) : 'desa';
    tier =
      VILLAGE_TIER_ORDER[fallbackTier] >= VILLAGE_TIER_ORDER[fromPendopo]
        ? fallbackTier
        : fromPendopo;
  }

  // Ensure Balai (pendopo) exists and its level is at least the level derived from village tier
  const minBalaiForTier = deriveBalaiLevelFromTier(tier);
  if (!existingPendopo) {
    changed = true;
    const pos = findValidPendopoPosition(tileRows);
    placed = [
      {
        uid: `vb_pendopo_${entry.nodeId}`,
        type: 'pendopo',
        gx: pos.gx,
        gy: pos.gy,
        size: VILLAGE_BUILDING_META.pendopo.size,
        level: minBalaiForTier,
        pendingHarvest: 0,
      },
      ...placed,
    ];
  } else if (existingPendopo.level < minBalaiForTier) {
    changed = true;
    placed = placed.map((b) =>
      b.uid === existingPendopo.uid ? { ...b, level: minBalaiForTier } : b,
    );
  } else {
    const derivedFromBalai = deriveTierFromBalaiLevel(existingPendopo.level);
    if (VILLAGE_TIER_ORDER[derivedFromBalai] > VILLAGE_TIER_ORDER[tier]) {
      changed = true;
      tier = derivedFromBalai;
    }
  }

  // Old saves without activeConstructions default to empty (all builder slots free)
  const { list: activeConstructions, changed: consChanged } = sanitizeActiveConstructions(
    entry.activeConstructions,
    placed,
  );
  if (consChanged) changed = true;

  let deposits: NodeResourceDeposit[];
  if (coordOffset === 0 && hasValidDeposits(entry.deposits)) {
    deposits = entry.deposits;
  } else {
    changed = true;
    const genNode = node ?? {
      id: entry.nodeId,
      terrain: 'sawah' as const,
      riverside: true,
      coastal: false,
      mountainPass: false,
    };
    deposits = generateNodeDeposits(genNode, tileRows, collectOccupiedTiles(placed));
  }

  return {
    village: {
      nodeId: entry.nodeId,
      name: entry.name,
      tier,
      tileRows,
      deposits,
      placedBuildings: placed,
      activeConstructions,
    },
    changed,
  };
}

export function migrateNodeVillages(state: GameState): GameState {
  const homeNodeId = state.playerVillage.homeNodeId;
  const existing =
    state.nodeVillages && typeof state.nodeVillages === 'object' ? state.nodeVillages : {};

  let changed = state.nodeVillages !== existing;
  const migrated: Record<string, NodeVillageData> = {};

  const playerFactionTier = state.factions?.[state.playerFactionId]?.tier;
  const homeFallbackTier: VillageTier = (() => {
    const fromPv = normalizeVillageTier(state.playerVillage.tier);
    const fromFac = normalizeVillageTier(playerFactionTier);
    return VILLAGE_TIER_ORDER[fromPv] >= VILLAGE_TIER_ORDER[fromFac] ? fromPv : fromFac;
  })();

  // Preserve layout on every existing entry, expanding 14x14 saves cleanly into centered 18x18
  for (const [nid, entry] of Object.entries(existing)) {
    if (!entry || !Array.isArray(entry.placedBuildings)) continue;
    const fallbackTier: VillageTier = nid === homeNodeId ? homeFallbackTier : 'desa';
    const res = normalizeVillageEntry(entry, fallbackTier, state.nodes?.[nid]);
    if (res.changed) changed = true;
    migrated[nid] = res.village;
  }

  if (!migrated[homeNodeId]) {
    changed = true;
    const legacyPlaced = Array.isArray(state.playerVillage.placedBuildings)
      ? state.playerVillage.placedBuildings.map((b) => ({ ...b }))
      : [];

    const res = normalizeVillageEntry(
      {
        nodeId: homeNodeId,
        name: state.playerVillage.name,
        tileRows: [...CLASSIC_VILLAGE_TILE_ROWS_14],
        placedBuildings: legacyPlaced,
      },
      homeFallbackTier,
      state.nodes?.[homeNodeId],
    );
    migrated[homeNodeId] = res.village;
  }

  const homeVillage = migrated[homeNodeId];
  const syncedPlayerTier = homeVillage ? homeVillage.tier : normalizeVillageTier(state.playerVillage.tier);
  if (state.playerVillage.tier !== syncedPlayerTier) {
    changed = true;
  }

  if (!changed) {
    return state;
  }

  const homeLayout = homeVillage
    ? computeVillageLayoutStats(homeVillage.placedBuildings)
    : {
        baseDefenseScore: state.playerVillage.baseDefenseScore,
        adjacencyBonusPct: state.playerVillage.adjacencyBonusPct,
      };

  return {
    ...state,
    playerVillage: {
      ...state.playerVillage,
      tier: syncedPlayerTier,
      placedBuildings: homeVillage ? homeVillage.placedBuildings.map((b) => ({ ...b })) : state.playerVillage.placedBuildings,
      baseDefenseScore: homeLayout.baseDefenseScore,
      adjacencyBonusPct: homeLayout.adjacencyBonusPct,
    },
    nodeVillages: migrated,
  };
}

export function getOrCreateNodeVillage(
  state: GameState,
  nodeId: string,
): { state: GameState; village: NodeVillageData | null } {
  const node = state.nodes[nodeId];
  if (!node || node.ownerFactionId !== state.playerFactionId) {
    return { state, village: null };
  }

  const rawExisting = state.nodeVillages?.[nodeId];
  const needsMigration =
    !state.nodeVillages ||
    (nodeId === state.playerVillage.homeNodeId && !rawExisting) ||
    (Boolean(rawExisting) &&
      (!hasValidTileRows(rawExisting?.tileRows) ||
        !isValidVillageTier(rawExisting?.tier) ||
        !Array.isArray(rawExisting?.activeConstructions) ||
        !hasValidDeposits(rawExisting?.deposits)));
  const baseState = needsMigration ? migrateNodeVillages(state) : state;

  const existing = baseState.nodeVillages[nodeId];
  if (existing) {
    return { state: baseState, village: existing };
  }

  const tileRows = generateVillageTileRows(node);
  const pos = findValidPendopoPosition(tileRows);
  const initialPlaced: PlacedVillageBuilding[] = [
    {
      uid: `vb_pendopo_${nodeId}`,
      type: 'pendopo',
      gx: pos.gx,
      gy: pos.gy,
      size: VILLAGE_BUILDING_META.pendopo.size,
      level: 1,
      pendingHarvest: 0,
    },
  ];
  const deposits = generateNodeDeposits(node, tileRows, collectOccupiedTiles(initialPlaced));
  const newVillage: NodeVillageData = {
    nodeId,
    name: node.name,
    tier: 'desa',
    tileRows,
    deposits,
    placedBuildings: initialPlaced,
    activeConstructions: [],
  };

  return {
    state: {
      ...baseState,
      nodeVillages: {
        ...baseState.nodeVillages,
        [nodeId]: newVillage,
      },
    },
    village: newVillage,
  };
}

export const BUILDING_COSTS: Record<BuildingType, Partial<ResourcePool>> = {
  sawah: { kayu: 60, emas: 35 },
  lumbung: { kayu: 80, beras: 40, emas: 45 },
  barak: { kayu: 90, besi: 45, emas: 60 },
  benteng: { kayu: 120, besi: 70, emas: 80 },
  pelabuhan: { kayu: 130, garam: 25, emas: 90 },
};

export const TIER_REQUIREMENTS: Record<
  FactionTier,
  { next: FactionTier | null; label: string; minNodes: number; cost: Partial<ResourcePool> }
> = {
  dusun: {
    next: 'desa',
    label: 'Dusun',
    minNodes: 1,
    cost: { beras: 160, kayu: 120, emas: 80 },
  },
  desa: {
    next: 'kadipaten',
    label: 'Desa',
    minNodes: 2,
    cost: { beras: 350, kayu: 240, besi: 100, emas: 180 },
  },
  kadipaten: {
    next: 'kerajaan',
    label: 'Kadipaten',
    minNodes: 4,
    cost: { beras: 650, kayu: 420, besi: 220, rempah: 120, emas: 360 },
  },
  kerajaan: {
    next: null,
    label: 'Kerajaan / Kesultanan',
    minNodes: 4,
    cost: {},
  },
};

export const CASUS_BELLI_LABELS: Record<CasusBelli, string> = {
  perebutan_pelabuhan: 'Perebutan Pelabuhan Strategis',
  balas_raid_supply: 'Pembalasan Sabotase Jalur Supply',
  ekspansi_mandala: 'Penegakan Cakrawala Mandala',
  pembebasan_vassal: 'Pembebasan Wilayah Vassal',
};

let uidCounter = 1;
function nextId(prefix: string): string {
  uidCounter += 1;
  return `${prefix}_${uidCounter}_${Math.floor(Math.random() * 9999)}`;
}

export function relationKey(a: string, b: string): string {
  return a < b ? `${a}__${b}` : `${b}__${a}`;
}

export function getRelation(state: GameState, a: string, b: string): DiplomaticRelation {
  if (a === b) return 'aliansi';
  return state.relations[relationKey(a, b)] ?? 'damai';
}

export function setRelation(state: GameState, a: string, b: string, rel: DiplomaticRelation): void {
  if (a === b) return;
  state.relations[relationKey(a, b)] = rel;
}

export function totalTroops(comp: ArmyComposition): number {
  return comp.infanteri + comp.pemanah + comp.kavaleri + comp.meriam + comp.armada;
}

export function computeArmyPower(
  comp: ArmyComposition,
  factionId: string | null,
  includeNavalBonus: boolean,
): number {
  const f = factionId ? FACTIONS_BY_ID[factionId] : undefined;
  const landMult = f ? f.modifiers.landCombat : 1;
  const siegeMult = f ? f.modifiers.siegePower : 1;
  const seaMult = f && includeNavalBonus ? f.modifiers.seaSpeed : 1;

  return (
    comp.infanteri * UNIT_POWER.infanteri * landMult +
    comp.pemanah * UNIT_POWER.pemanah * landMult +
    comp.kavaleri * UNIT_POWER.kavaleri * landMult +
    comp.meriam * UNIT_POWER.meriam * siegeMult +
    comp.armada * UNIT_POWER.armada * seaMult
  );
}

export function canAfford(pool: ResourcePool, cost: Partial<ResourcePool>): boolean {
  for (const [k, v] of Object.entries(cost)) {
    if (v && (pool[k as keyof ResourcePool] ?? 0) < v) return false;
  }
  return true;
}

export function spendResources(pool: ResourcePool, cost: Partial<ResourcePool>): void {
  for (const [k, v] of Object.entries(cost)) {
    if (v) pool[k as keyof ResourcePool] = Math.max(0, pool[k as keyof ResourcePool] - v);
  }
}

export function addResources(pool: ResourcePool, gain: Partial<ResourcePool>): void {
  for (const [k, v] of Object.entries(gain)) {
    if (v) pool[k as keyof ResourcePool] += v;
  }
}

export function getFactionNodes(state: GameState, factionId: string): MapNode[] {
  return Object.values(state.nodes).filter((n) => n.ownerFactionId === factionId);
}

function emptyPool(fill = 0): ResourcePool {
  return { beras: fill, kayu: fill, besi: fill, garam: fill, rempah: fill, emas: fill };
}

function addNotification(
  state: GameState,
  text: string,
  tone: GameNotification['tone'] = 'info',
): void {
  const item: GameNotification = {
    id: nextId('notif'),
    text,
    tone,
    day: state.day,
    hour: state.hour,
  };
  state.notifications = [item, ...state.notifications].slice(0, 14);
}

function addPrasasti(
  state: GameState,
  category: PrasastiEntry['category'],
  text: string,
): void {
  const entry: PrasastiEntry = {
    id: nextId('prasasti'),
    day: state.day,
    hour: state.hour,
    minute: state.minute,
    category,
    text,
  };
  state.prasasti = [entry, ...state.prasasti].slice(0, 80);
}

export interface CapitalDistanceInfo {
  capitalNodeId: string;
  capitalName: string;
  hops: number;
  pathDistance: number;
  euclideanDistance: number;
  pathNodeIds: string[];
  routeTypes: EdgeType[];
  reachable: boolean;
}

export function getFactionHomeRegion(
  nodes: Record<string, MapNode>,
  factionId: string,
): IslandRegion | null {
  const def = FACTIONS_BY_ID[factionId];
  if (!def) return null;
  const cap = nodes[def.capitalNodeId];
  return cap ? cap.region : def.island;
}

export function isEligibleStartingNode(
  nodes: Record<string, MapNode>,
  factionId: string,
  nodeId: string,
): boolean {
  const node = nodes[nodeId];
  if (!node) return false;
  const homeRegion = getFactionHomeRegion(nodes, factionId);
  if (!homeRegion) return false;
  const isAnyFactionCapital = node.isCapital || FACTIONS.some((f) => f.capitalNodeId === node.id);
  return node.region === homeRegion && node.ownerFactionId === null && !isAnyFactionCapital;
}

export function getEligibleStartingNodes(
  nodes: Record<string, MapNode>,
  factionId: string,
): MapNode[] {
  return Object.values(nodes).filter((n) => isEligibleStartingNode(nodes, factionId, n.id));
}

export function getDistanceToFactionCapital(
  state: Pick<GameState, 'nodes' | 'edges'>,
  factionId: string,
  nodeId: string,
): CapitalDistanceInfo | null {
  const def = FACTIONS_BY_ID[factionId];
  if (!def) return null;
  const node = state.nodes[nodeId];
  const cap = state.nodes[def.capitalNodeId];
  if (!node || !cap) return null;

  const euclideanDistance = Math.round(Math.hypot(node.x - cap.x, node.y - cap.y));
  const shortest = findShortestPath(state, nodeId, cap.id);
  if (!shortest) {
    return {
      capitalNodeId: cap.id,
      capitalName: cap.name,
      hops: Infinity,
      pathDistance: Infinity,
      euclideanDistance,
      pathNodeIds: [nodeId],
      routeTypes: [],
      reachable: false,
    };
  }

  const pathDistance = shortest.edges.reduce((sum, e) => sum + e.distance, 0);
  return {
    capitalNodeId: cap.id,
    capitalName: cap.name,
    hops: shortest.edges.length,
    pathDistance,
    euclideanDistance,
    pathNodeIds: shortest.path,
    routeTypes: shortest.edges.map((e) => e.type),
    reachable: true,
  };
}

export function findNearestEligibleStartingNode(
  state: Pick<GameState, 'nodes' | 'edges'>,
  factionId: string,
): MapNode | null {
  const candidates = getEligibleStartingNodes(state.nodes, factionId);
  if (candidates.length === 0) return null;

  let bestNode: MapNode = candidates[0];
  let bestScore = Infinity;
  let bestHops = Infinity;
  let bestEuclid = Infinity;

  for (const node of candidates) {
    const info = getDistanceToFactionCapital(state, factionId, node.id);
    const score = info && info.reachable ? info.pathDistance : Infinity;
    const hops = info && info.reachable ? info.hops : Infinity;
    const euclid = info ? info.euclideanDistance : Infinity;

    if (
      score < bestScore ||
      (score === bestScore && hops < bestHops) ||
      (score === bestScore && hops === bestHops && euclid < bestEuclid)
    ) {
      bestNode = node;
      bestScore = score;
      bestHops = hops;
      bestEuclid = euclid;
    }
  }
  return bestNode;
}

export function initializePlayerHomeNode(node: MapNode, factionId: string): MapNode {
  return {
    ...node,
    ownerFactionId: factionId,
    originalFactionId: factionId,
    garrison: createStarterHomeGarrison(),
    morale: 95,
    buildings: createStarterHomeBuildings(node.coastal),
    supplyStatus: 'aman',
  };
}

export function createPlacementPreviewState(playerFactionId: string): GameState {
  const preview = createInitialState(playerFactionId);
  return {
    ...preview,
    speed: 0,
  };
}

export function createInitialState(playerFactionId: string, startingNodeId?: string): GameState {
  const nodes = buildInitialNodes();
  const edges = buildMapEdges(nodes);
  const factions: Record<string, FactionState> = {};

  for (const def of FACTIONS) {
    const isPlayer = def.id === playerFactionId;
    factions[def.id] = {
      id: def.id,
      tier: isPlayer ? 'desa' : 'desa',
      resources: {
        beras: isPlayer ? 420 : 380,
        kayu: isPlayer ? 320 : 280,
        besi: isPlayer ? 160 : 140,
        garam: isPlayer ? 140 : 120,
        rempah: isPlayer ? 110 : 100,
        emas: isPlayer ? 260 : 220,
      },
      ratesPerHour: emptyPool(0),
      taxRate: 5,
      treasuryEmas: 250,
      council: {
        adipati: isPlayer ? `Ki Wira (${def.capitalName})` : def.commander.name,
        senopati: def.commander.name,
        syahbandar: `Syahbandar ${def.capitalName}`,
        bendahara: `Bendahara ${def.capitalName}`,
      },
      candiAgungProgress: 0,
      candiAgungActive: false,
      protectionHoursLeft: 0,
      aiCooldownHours: 2 + Math.random() * 5,
      contributionPoints: 120,
    };
  }

  const playerDef = FACTIONS_BY_ID[playerFactionId];
  let resolvedHomeNodeId = playerDef.capitalNodeId;
  if (startingNodeId && nodes[startingNodeId]) {
    if (isEligibleStartingNode(nodes, playerFactionId, startingNodeId)) {
      resolvedHomeNodeId = startingNodeId;
      nodes[resolvedHomeNodeId] = initializePlayerHomeNode(nodes[resolvedHomeNodeId], playerFactionId);
    } else if (nodes[startingNodeId].ownerFactionId === playerFactionId) {
      resolvedHomeNodeId = startingNodeId;
    }
  }
  const homeNode = nodes[resolvedHomeNodeId];
  const homeShortName = homeNode ? homeNode.name.split(' (')[0] : playerDef.capitalName;

  const homeTileRows = homeNode ? generateVillageTileRows(homeNode) : [...VILLAGE_TILE_ROWS];
  const starterPlaced: PlacedVillageBuilding[] = buildStarterPlacedBuildings(homeTileRows);
  const homeDeposits = homeNode
    ? generateNodeDeposits(homeNode, homeTileRows, collectOccupiedTiles(starterPlaced))
    : [];
  const initialLayoutStats = computeVillageLayoutStats(starterPlaced);

  const playerVillage: PlayerVillage = {
    name:
      resolvedHomeNodeId !== playerDef.capitalNodeId
        ? `Desa ${homeShortName}`
        : `Desa ${playerDef.capitalName} Baru`,
    homeNodeId: resolvedHomeNodeId,
    tier: 'desa',
    role: 'Kepala Dusun',
    placedBuildings: starterPlaced,
    baseDefenseScore: initialLayoutStats.baseDefenseScore,
    adjacencyBonusPct: initialLayoutStats.adjacencyBonusPct,
    fellowMembers: [
      {
        id: 'fm_1',
        name: `Ki Wira ${playerDef.capitalName}`,
        villageName: `Kadipaten ${playerDef.capitalName} Tengah`,
        role: 'Adipati Fraksi',
        contribution: 495,
      },
      {
        id: 'fm_2',
        name: playerDef.commander.name,
        villageName: `Ksatrian ${playerDef.capitalName}`,
        role: 'Senopati Perang',
        contribution: 380,
      },
      {
        id: 'fm_3',
        name: 'Nyai Rara Dagang',
        villageName: 'Desa Muara Bandar',
        role: 'Syahbandar Logistik',
        contribution: 260,
      },
      {
        id: 'fm_4',
        name: 'Kakang Sura',
        villageName: 'Dusun Pesisir Timur',
        role: 'Kepala Desa',
        contribution: 165,
      },
    ],
    totalDonatedBeras: 0,
  };

  const initialQuests: QuestItem[] = [
    {
      id: 'q_harvest',
      title: 'Panen Perdana Nusantara',
      description: 'Klik gelembung panen di Sawah atau tekan Panen Semua di Desaku.',
      targetView: 'village',
      completed: false,
      claimed: false,
      reward: { beras: 80, emas: 40 },
      rewardContribution: 20,
    },
    {
      id: 'q_build_craft',
      title: 'Bangun Ekonomi Desa',
      description: 'Dirikan Pandai Besi atau Pasar Desa (Lv.1) di Desaku.',
      targetView: 'village',
      completed: false,
      claimed: false,
      reward: { kayu: 90, besi: 45, emas: 50 },
      rewardContribution: 30,
    },
    {
      id: 'q_pendopo2',
      title: 'Perkuat Balai Agung',
      description: 'Upgrade Balai Agung ke Lv.2 untuk membuka Pandai Besi, Menara Jaga, & batas Lv.2.',
      targetView: 'village',
      completed: false,
      claimed: false,
      reward: { beras: 120, emas: 80 },
      rewardContribution: 40,
    },
    {
      id: 'q_donate',
      title: 'Bakti Logistik Fraksi',
      description: 'Kirim sumbangan supply ke fraksimu lewat panel Balai Agung.',
      targetView: 'village',
      completed: false,
      claimed: false,
      reward: { rempah: 40, emas: 90 },
      rewardContribution: 45,
    },
    {
      id: 'q_recruit',
      title: 'Latih Laskar Desa',
      description: 'Rekrut pasukan atau kapal di Barak Laskar (atau wilayahmu).',
      targetView: 'village',
      completed: false,
      claimed: false,
      reward: { beras: 90, besi: 50 },
      rewardContribution: 25,
    },
    {
      id: 'q_vote',
      title: 'Suara Musyawarah',
      description: 'Buka Balai Musyawarah dan berikan suaramu dalam voting dewan.',
      targetView: 'musyawarah',
      completed: false,
      claimed: false,
      reward: { emas: 100, garam: 40 },
      rewardContribution: 35,
    },
    {
      id: 'q_expand',
      title: 'Ekspansi Wilayah Pertama',
      description: 'Buka Peta Nusantara lalu rebut minimal 1 wilayah netral atau lawan.',
      targetView: 'world',
      completed: false,
      claimed: false,
      reward: { beras: 180, kayu: 120, emas: 140 },
      rewardContribution: 80,
    },
  ];

  const nodeVillages: Record<string, NodeVillageData> = {
    [resolvedHomeNodeId]: {
      nodeId: resolvedHomeNodeId,
      name: playerVillage.name,
      tier: 'desa',
      tileRows: homeTileRows,
      deposits: homeDeposits,
      placedBuildings: starterPlaced.map((b) => ({ ...b })),
      activeConstructions: [],
    },
  };

  const state: GameState = {
    playerFactionId,
    speed: 60,
    totalGameMinutes: 8 * 60, // Hari 1, 08:00 WIB
    day: 1,
    hour: 8,
    minute: 0,
    muson: 'barat',
    musonDaysLeft: 7,
    isSiegeWindow: false,
    nodes,
    edges,
    factions,
    playerVillage,
    nodeVillages,
    movingForces: [],
    relations: {},
    wars: [],
    vassals: {},
    proposals: [],
    prasasti: [],
    pendingMandalaChoice: null,
    winnerFactionId: null,
    activeDisasters: [],
    nextDisasterCooldownHours: 10 + Math.random() * 12,
    quests: initialQuests,
    battleEffects: [],
    stats: {
      harvests: 0,
      upgrades: 0,
      battlesWon: 0,
      nodesCaptured: 0,
      votesCast: 0,
      recruits: 0,
    },
    notifications: [],
  };

  addPrasasti(
    state,
    'politik',
    `Season 1 dimulai! Desamu berdiri di ${homeShortName} di bawah panji ${playerDef.name} (${playerDef.capitalName}). Angin Muson Barat berhembus selama 7 hari.`,
  );

  // Seed one initial friendly proposal in player's Balai Musyawarah so voting can be tried right away
  state.proposals.push({
    id: nextId('prop'),
    factionId: playerFactionId,
    proposerName: `Syahbandar ${playerDef.capitalName}`,
    type: 'proyek_benteng',
    title: `Perkuat Lumbung & Pertahanan ${playerDef.capitalName}`,
    description:
      'Dewan mengusulkan pengalokasian kas bersama (100 Emas) untuk meningkatkan moral garnisun dan kesiapan jalur supply awal.',
    votesFor: 4,
    votesAgainst: 1,
    playerVoted: null,
    hoursLeft: 3,
    status: 'voting',
  });

  recomputeSupplyAndRates(state);
  addNotification(
    state,
    `Desamu berdiri di ${homeShortName} di bawah panji ${playerDef.name}! Periksa jalur supply dan perluas wilayah sekitar.`,
    'success',
  );

  return migrateNodeVillages(state);
}

function buildAdjacency(edges: MapEdge[]): Record<string, { to: string; edge: MapEdge }[]> {
  const adj: Record<string, { to: string; edge: MapEdge }[]> = {};
  for (const e of edges) {
    if (!adj[e.from]) adj[e.from] = [];
    if (!adj[e.to]) adj[e.to] = [];
    adj[e.from].push({ to: e.to, edge: e });
    adj[e.to].push({ to: e.from, edge: e });
  }
  return adj;
}

export function findShortestPath(
  state: Pick<GameState, 'edges'>,
  startId: string,
  endId: string,
): { path: string[]; edges: MapEdge[] } | null {
  if (startId === endId) return { path: [startId], edges: [] };
  const adj = buildAdjacency(state.edges);

  const dist: Record<string, number> = { [startId]: 0 };
  const prev: Record<string, { nodeId: string; edge: MapEdge } | null> = { [startId]: null };
  const visited = new Set<string>();
  const queue = [startId];

  while (queue.length > 0) {
    queue.sort((a, b) => (dist[a] ?? Infinity) - (dist[b] ?? Infinity));
    const curr = queue.shift()!;
    if (curr === endId) break;
    if (visited.has(curr)) continue;
    visited.add(curr);

    for (const next of adj[curr] ?? []) {
      if (visited.has(next.to)) continue;
      const alt = (dist[curr] ?? Infinity) + next.edge.distance;
      if (alt < (dist[next.to] ?? Infinity)) {
        dist[next.to] = alt;
        prev[next.to] = { nodeId: curr, edge: next.edge };
        queue.push(next.to);
      }
    }
  }

  if (!prev[endId]) return null;

  const path: string[] = [];
  const edges: MapEdge[] = [];
  let cursor: string | null = endId;
  while (cursor) {
    path.unshift(cursor);
    const p: { nodeId: string; edge: MapEdge } | null = prev[cursor] ?? null;
    if (p) edges.unshift(p.edge);
    cursor = p ? p.nodeId : null;
  }
  return { path, edges };
}

function getSupplyGroupFactions(state: GameState, factionId: string): Set<string> {
  const allowed = new Set<string>([factionId]);
  // Vassals open supply lines for their overlord, and overlord supplies vassal
  for (const pact of Object.values(state.vassals)) {
    if (pact.overlordFactionId === factionId) allowed.add(pact.vassalFactionId);
    if (pact.vassalFactionId === factionId) allowed.add(pact.overlordFactionId);
  }
  return allowed;
}

export function recomputeSupplyAndRates(state: GameState): void {
  const adj = buildAdjacency(state.edges);

  // 1. Determine supply status per owned node via BFS from hubs
  for (const node of Object.values(state.nodes)) {
    if (!node.ownerFactionId) {
      node.supplyStatus = 'terputus';
      continue;
    }

    const owner = node.ownerFactionId;
    const allowedFactions = getSupplyGroupFactions(state, owner);
    const allNodes = Object.values(state.nodes);

    // Hubs: capitals OR nodes with lumbung >= 1 / pelabuhan >= 1 owned by allowed factions
    const hubs = allNodes.filter(
      (n) =>
        n.ownerFactionId &&
        allowedFactions.has(n.ownerFactionId) &&
        (n.isCapital || n.buildings.lumbung >= 1 || n.buildings.pelabuhan >= 1),
    );

    // Weighted supply search: river routes carry 2x capacity (hop cost 0.5),
    // sea routes only work port-to-port (both ends need Pelabuhan).
    const hopDist: Record<string, number> = {};
    const q: string[] = [];
    for (const h of hubs) {
      hopDist[h.id] = 0;
      q.push(h.id);
    }

    while (q.length > 0) {
      q.sort((x, y) => hopDist[x] - hopDist[y]);
      const curr = q.shift()!;
      for (const next of adj[curr] ?? []) {
        const targetNode = state.nodes[next.to];
        if (!targetNode.ownerFactionId || !allowedFactions.has(targetNode.ownerFactionId)) continue;
        if (next.edge.type === 'laut') {
          const fromNode = state.nodes[curr];
          if (fromNode.buildings.pelabuhan < 1 || targetNode.buildings.pelabuhan < 1) continue;
        }
        const w = next.edge.type === 'sungai' ? 0.5 : 1;
        const nd = hopDist[curr] + w;
        if (hopDist[next.to] === undefined || nd < hopDist[next.to]) {
          hopDist[next.to] = nd;
          q.push(next.to);
        }
      }
    }

    const d = hopDist[node.id];
    const hasEnemyNeighbor = (adj[node.id] ?? []).some((nb) => {
      const nbOwner = state.nodes[nb.to].ownerFactionId;
      return nbOwner !== null && nbOwner !== owner && getRelation(state, owner, nbOwner) === 'perang';
    });

    const activeDisaster = state.activeDisasters.find((d) => d.nodeId === node.id);

    if (d === undefined || activeDisaster?.severity === 3) {
      node.supplyStatus = 'terputus';
    } else if (d >= 3 || hasEnemyNeighbor || node.besiegedByFactionId !== null || activeDisaster) {
      node.supplyStatus = 'terancam';
    } else {
      node.supplyStatus = 'aman';
    }
  }

  // 2. Supply status for moving forces
  for (const force of state.movingForces) {
    const currentNodeId = force.path[force.currentSegmentIndex] ?? force.fromNodeId;
    const currentNode = state.nodes[currentNodeId];
    const originNode = state.nodes[force.fromNodeId];
    const allowed = getSupplyGroupFactions(state, force.factionId);

    if (currentNode?.ownerFactionId && allowed.has(currentNode.ownerFactionId)) {
      force.supplyStatus = currentNode.supplyStatus;
    } else if (originNode?.ownerFactionId && allowed.has(originNode.ownerFactionId)) {
      force.supplyStatus = originNode.supplyStatus === 'terputus' ? 'terputus' : 'terancam';
    } else {
      force.supplyStatus = 'terputus';
    }
  }

  // 3. Recompute ratesPerHour for every faction
  for (const faction of Object.values(state.factions)) {
    const def = FACTIONS_BY_ID[faction.id];
    const rates = emptyPool(0);
    const owned = getFactionNodes(state, faction.id);

    for (const node of owned) {
      const supplyMult =
        node.supplyStatus === 'aman' ? 1 : node.supplyStatus === 'terancam' ? 0.78 : 0.45;
      const consolMult = node.consolidationHoursLeft > 0 ? 0.65 : 1;
      const disaster = state.activeDisasters.find((d) => d.nodeId === node.id);
      const allDisasterMult =
        disaster && (disaster.type === 'gempa_bumi' || disaster.type === 'tsunami')
          ? 0.6
          : disaster?.type === 'kebakaran_rumput'
            ? 0.65
            : disaster?.type === 'badai_laut'
              ? 0.75
              : 1;
      const berasDisasterMult =
        disaster && (disaster.type === 'kemarau_panjang' || disaster.type === 'gunung_meletus')
          ? 0.45
          : disaster?.type === 'banjir_sungai'
            ? 0.7
            : 1;
      const mult = supplyMult * consolMult * allDisasterMult;
      const tMult = getNodeProductionMultipliers(node);

      const sawahBonus = 1 + node.buildings.sawah * 0.22;
      const portBonus = 1 + node.buildings.pelabuhan * 0.18;

      rates.beras +=
        (node.baseProduction.beras ?? 0) *
        sawahBonus *
        def.modifiers.berasProd *
        mult *
        berasDisasterMult *
        tMult.beras;
      rates.kayu += (node.baseProduction.kayu ?? 0) * def.modifiers.kayuProd * mult * tMult.kayu;
      rates.besi += (node.baseProduction.besi ?? 0) * def.modifiers.besiProd * mult * tMult.besi;
      rates.garam +=
        (node.baseProduction.garam ?? 0) * portBonus * def.modifiers.garamProd * mult * tMult.garam;
      rates.rempah +=
        (node.baseProduction.rempah ?? 0) * def.modifiers.rempahProd * mult * tMult.rempah;
      rates.emas +=
        ((node.baseProduction.emas ?? 0) * portBonus + (node.isCapital ? faction.taxRate * 2 : 0)) *
        def.modifiers.emasProd *
        mult *
        tMult.emas;

      // Troop upkeep in beras
      const count = totalTroops(node.garrison);
      rates.beras -= count * 0.08;
    }

    // Moving army upkeep
    for (const force of state.movingForces) {
      if (force.factionId !== faction.id) continue;
      const count = totalTroops(force.troops);
      rates.beras -= count * 0.11;
      rates.garam -= count * 0.04;
    }

    // Vassal upeti flow
    const asVassal = state.vassals[faction.id];
    if (asVassal) {
      const r = asVassal.upetiRate;
      rates.beras *= 1 - r;
      rates.rempah *= 1 - r;
      rates.emas *= 1 - r;
    }

    for (const pact of Object.values(state.vassals)) {
      if (pact.overlordFactionId === faction.id) {
        const vassalNodes = getFactionNodes(state, pact.vassalFactionId);
        const vassalEmas = vassalNodes.length * 10 * def.modifiers.vassalUpetiBonus;
        const vassalBeras = vassalNodes.length * 14 * def.modifiers.vassalUpetiBonus;
        const vassalRempah = vassalNodes.length * 8 * def.modifiers.vassalUpetiBonus;
        rates.emas += vassalEmas;
        rates.beras += vassalBeras;
        rates.rempah += vassalRempah;
      }
    }

    faction.ratesPerHour = {
      beras: Math.round(rates.beras * 10) / 10,
      kayu: Math.round(rates.kayu * 10) / 10,
      besi: Math.round(rates.besi * 10) / 10,
      garam: Math.round(rates.garam * 10) / 10,
      rempah: Math.round(rates.rempah * 10) / 10,
      emas: Math.round(rates.emas * 10) / 10,
    };
  }
}

function seaMusonFactor(state: GameState, fromNode: MapNode, toNode: MapNode): number {
  const dx = toNode.x - fromNode.x;
  if (state.muson === 'barat') return dx >= 0 ? 1.35 : 0.75;
  return dx <= 0 ? 1.35 : 0.75;
}

function isNodeFlooded(state: GameState, nodeId: string): boolean {
  return state.activeDisasters.some((d) => d.type === 'banjir_sungai' && d.nodeId === nodeId);
}

export interface EdgeTravel {
  hours: number;
  blocked?: string;
  notes: string[];
  /** 1 = baseline speed for this edge type, <1 slower, >1 faster. */
  speedFactor: number;
}

export function riverCrossingPenaltyApplies(state: GameState, edge: MapEdge): boolean {
  if (!edge.riverCrossing || edge.bridge) return false;
  const a = state.nodes[edge.from];
  const b = state.nodes[edge.to];
  return (a?.buildings.pelabuhan ?? 0) < 1 && (b?.buildings.pelabuhan ?? 0) < 1;
}

/** Travel time of one edge for a given army composition, fully terrain-aware. */
export function edgeTravelHours(
  state: GameState,
  edge: MapEdge,
  fromId: string,
  troops: ArmyComposition,
  factionId: string,
): EdgeTravel {
  const def = FACTIONS_BY_ID[factionId];
  const toId = edge.from === fromId ? edge.to : edge.from;
  const a = state.nodes[fromId];
  const b = state.nodes[toId];
  const notes: string[] = [];
  if (!a || !b) return { hours: Infinity, blocked: 'Jalur tidak dikenal', notes, speedFactor: 0 };

  const entryBlock = nodeEntryBlock(b, troops);
  if (entryBlock) return { hours: Infinity, blocked: entryBlock, notes, speedFactor: 0 };

  const landCount = troops.infanteri + troops.pemanah + troops.kavaleri + troops.meriam;

  if (edge.type === 'laut') {
    if (troops.armada <= 0) {
      return {
        hours: Infinity,
        blocked: 'Laut hanya bisa dilalui armada Jung/perahu — butuh Kapal Jung',
        notes,
        speedFactor: 0,
      };
    }
    const needShips = Math.ceil(landCount / SHIP_CAPACITY);
    if (troops.armada < needShips) {
      return {
        hours: Infinity,
        blocked: `Kapasitas kapal kurang: butuh ${needShips} Kapal Jung (tersedia ${troops.armada})`,
        notes,
        speedFactor: 0,
      };
    }
    const muson = seaMusonFactor(state, a, b);
    const seaDisaster = state.activeDisasters.some(
      (d) =>
        (d.type === 'tsunami' || d.type === 'badai_laut') &&
        (d.nodeId === edge.from || d.nodeId === edge.to),
    );
    const speed = 105 * (def ? def.modifiers.seaSpeed : 1) * muson * (seaDisaster ? 0.5 : 1);
    notes.push(muson > 1 ? 'Angin Muson mendorong +35%' : 'Melawan Angin Muson -25%');
    if (seaDisaster) notes.push('Badai/tsunami -50%');
    const hours = edge.distance / speed;
    return { hours, notes, speedFactor: speed / 105 };
  }

  if (edge.type === 'sungai') {
    const flooded = isNodeFlooded(state, a.id) || isNodeFlooded(state, b.id);
    const speed = 115 * (def ? Math.max(1, def.modifiers.seaSpeed * 0.95) : 1);
    let hours = edge.distance / speed;
    notes.push('Perahu sungai (supply 2x)');
    if (flooded) {
      hours *= FLOOD_TIME_MULT;
      notes.push(`Banjir musiman x${FLOOD_TIME_MULT}`);
    }
    return { hours, notes, speedFactor: edge.distance / 115 / hours };
  }

  // darat: half the distance in each tile's terrain
  const landMult = def && def.modifiers.landCombat > 1.1 ? 1.1 : 1;
  const mA = nodeMoveMultiplier(a, troops);
  const mB = nodeMoveMultiplier(b, troops);
  let hours = edge.distance / 2 / (95 * landMult * mA) + edge.distance / 2 / (95 * landMult * mB);
  const tA = TERRAIN_DEFS[a.terrain];
  const tB = TERRAIN_DEFS[b.terrain];
  if (mA !== 1) notes.push(`${tA.icon} ${tA.name}${a.terrain === 'pegunungan' && a.mountainPass ? ' (celah)' : ''} ${pctText(mA)}`);
  if (mB !== 1 && (b.terrain !== a.terrain || mB !== mA)) {
    notes.push(`${tB.icon} ${tB.name}${b.terrain === 'pegunungan' && b.mountainPass ? ' (celah)' : ''} ${pctText(mB)}`);
  }
  if (edge.riverCrossing) {
    if (riverCrossingPenaltyApplies(state, edge)) {
      hours *= RIVER_CROSSING_TIME_MULT;
      notes.push(`Menyeberang sungai tanpa jembatan x${RIVER_CROSSING_TIME_MULT}`);
    } else {
      notes.push(edge.bridge ? 'Lewat jembatan 🌉' : 'Menyeberang via dermaga');
    }
    if (isNodeFlooded(state, a.id) || isNodeFlooded(state, b.id)) {
      hours *= FLOOD_TIME_MULT;
      notes.push(`Banjir musiman x${FLOOD_TIME_MULT}`);
    }
  }
  return { hours, notes, speedFactor: edge.distance / 95 / hours };
}

export interface RouteSegment {
  from: string;
  to: string;
  edgeId: string;
  type: MapEdge['type'];
  hours: number;
  speedFactor: number;
  notes: string[];
}

export interface RoutePlan {
  path: string[];
  segments: RouteSegment[];
  totalHours: number;
}

/** Fastest route (by terrain-aware travel time) for a given army composition. */
export function planRoute(
  state: GameState,
  fromId: string,
  toId: string,
  troops: ArmyComposition,
  factionId: string,
): RoutePlan | { blockedReason: string } {
  if (fromId === toId) return { blockedReason: 'Tujuan harus berbeda.' };
  const adj = buildAdjacency(state.edges);
  const dist: Record<string, number> = { [fromId]: 0 };
  const prev: Record<string, { nodeId: string; edge: MapEdge; travel: EdgeTravel } | null> = {
    [fromId]: null,
  };
  const visited = new Set<string>();
  const queue: string[] = [fromId];
  const blockedIntoTarget: string[] = [];
  const blockedAny: string[] = [];

  while (queue.length > 0) {
    queue.sort((x, y) => (dist[x] ?? Infinity) - (dist[y] ?? Infinity));
    const curr = queue.shift()!;
    if (visited.has(curr)) continue;
    visited.add(curr);
    if (curr === toId) break;

    for (const next of adj[curr] ?? []) {
      if (visited.has(next.to)) continue;
      const travel = edgeTravelHours(state, next.edge, curr, troops, factionId);
      if (travel.blocked) {
        if (next.to === toId) blockedIntoTarget.push(travel.blocked);
        else blockedAny.push(travel.blocked);
        continue;
      }
      const alt = (dist[curr] ?? Infinity) + travel.hours;
      if (alt < (dist[next.to] ?? Infinity)) {
        dist[next.to] = alt;
        prev[next.to] = { nodeId: curr, edge: next.edge, travel };
        queue.push(next.to);
      }
    }
  }

  if (!prev[toId]) {
    return {
      blockedReason:
        blockedIntoTarget[0] ?? blockedAny[0] ?? 'Tidak ada jalur menuju wilayah tujuan.',
    };
  }

  const path: string[] = [];
  const segments: RouteSegment[] = [];
  let cursor: string | null = toId;
  while (cursor) {
    path.unshift(cursor);
    const p: { nodeId: string; edge: MapEdge; travel: EdgeTravel } | null = prev[cursor] ?? null;
    if (p) {
      segments.unshift({
        from: p.nodeId,
        to: cursor,
        edgeId: p.edge.id,
        type: p.edge.type,
        hours: p.travel.hours,
        speedFactor: p.travel.speedFactor,
        notes: p.travel.notes,
      });
    }
    cursor = p ? p.nodeId : null;
  }
  return {
    path,
    segments,
    totalHours: segments.reduce((s, seg) => s + seg.hours, 0),
  };
}

export function isRoutePlan(r: RoutePlan | { blockedReason: string }): r is RoutePlan {
  return (r as RoutePlan).path !== undefined;
}

export interface BattleModLine {
  side: 'attacker' | 'defender';
  label: string;
  pct: number;
  terrain: boolean;
}

export interface BattleTerrainContext {
  attClass: Record<UnitType, number>;
  defClass: Record<UnitType, number>;
  attGlobal: number;
  defGlobal: number;
  lines: BattleModLine[];
}

/** Terrain modifiers for both sides of a battle on targetNode (last edge = the approach). */
export function getBattleTerrainContext(
  state: GameState,
  targetNode: MapNode,
  lastEdge: MapEdge | null,
  attackerTroops: ArmyComposition,
  defenderTroops: ArmyComposition,
): BattleTerrainContext {
  const ones = (): Record<UnitType, number> => ({
    infanteri: 1,
    pemanah: 1,
    kavaleri: 1,
    meriam: 1,
    armada: 1,
  });
  const ctx: BattleTerrainContext = {
    attClass: ones(),
    defClass: ones(),
    attGlobal: 1,
    defGlobal: 1,
    lines: [],
  };
  const t = TERRAIN_DEFS[targetNode.terrain];

  for (const [cls, mult] of Object.entries(t.combatClass) as [UnitType, number][]) {
    ctx.attClass[cls] = mult;
    ctx.defClass[cls] = mult;
    const label = `${t.icon} ${t.combatClassLabel[cls] ?? cls}`;
    if ((attackerTroops[cls] ?? 0) > 0) {
      ctx.lines.push({ side: 'attacker', label, pct: Math.round((mult - 1) * 100), terrain: true });
    }
    if ((defenderTroops[cls] ?? 0) > 0) {
      ctx.lines.push({ side: 'defender', label, pct: Math.round((mult - 1) * 100), terrain: true });
    }
  }

  if (t.defense !== 1) {
    ctx.defGlobal *= t.defense;
    ctx.lines.push({
      side: 'defender',
      label: `${t.icon} Pertahanan medan ${t.name}`,
      pct: Math.round((t.defense - 1) * 100),
      terrain: true,
    });
  }

  if (t.attackerPenalty !== 1) {
    ctx.attGlobal *= t.attackerPenalty;
    ctx.lines.push({
      side: 'attacker',
      label: `${t.icon} ${t.attackerPenaltyLabel ?? t.name}`,
      pct: Math.round((t.attackerPenalty - 1) * 100),
      terrain: true,
    });
  }

  if (lastEdge && riverCrossingPenaltyApplies(state, lastEdge)) {
    ctx.attGlobal *= RIVER_CROSSING_ATTACK_MULT;
    ctx.lines.push({
      side: 'attacker',
      label: '🏞️ Menyeberang sungai tanpa jembatan',
      pct: Math.round((RIVER_CROSSING_ATTACK_MULT - 1) * 100),
      terrain: true,
    });
  }

  return ctx;
}

export function computeArmyPowerTerrain(
  comp: ArmyComposition,
  factionId: string | null,
  classMult: Record<UnitType, number>,
): number {
  const f = factionId ? FACTIONS_BY_ID[factionId] : undefined;
  const landMult = f ? f.modifiers.landCombat : 1;
  const siegeMult = f ? f.modifiers.siegePower : 1;
  const seaMult = f ? f.modifiers.seaSpeed : 1;
  return (
    comp.infanteri * UNIT_POWER.infanteri * landMult * classMult.infanteri +
    comp.pemanah * UNIT_POWER.pemanah * landMult * classMult.pemanah +
    comp.kavaleri * UNIT_POWER.kavaleri * landMult * classMult.kavaleri +
    comp.meriam * UNIT_POWER.meriam * siegeMult * classMult.meriam +
    comp.armada * UNIT_POWER.armada * seaMult * classMult.armada
  );
}

function findEdgeBetween(state: GameState, a: string, b: string): MapEdge | null {
  return (
    state.edges.find((e) => (e.from === a && e.to === b) || (e.from === b && e.to === a)) ?? null
  );
}

function applyAttrition(comp: ArmyComposition, ratio: number): void {
  comp.infanteri = Math.max(0, Math.floor(comp.infanteri * (1 - ratio)));
  comp.pemanah = Math.max(0, Math.floor(comp.pemanah * (1 - ratio)));
  comp.kavaleri = Math.max(0, Math.floor(comp.kavaleri * (1 - ratio)));
  comp.meriam = Math.max(0, Math.floor(comp.meriam * (1 - ratio)));
  comp.armada = Math.max(0, Math.floor(comp.armada * (1 - ratio)));
}

function resolveArrival(state: GameState, force: MovingForce): void {
  const target = state.nodes[force.toNodeId];
  if (!target) return;

  const isPlayerInvolved =
    force.factionId === state.playerFactionId || target.ownerFactionId === state.playerFactionId;
  const attackerDef = FACTIONS_BY_ID[force.factionId];

  // 1. Supply Convoy arrival
  if (force.kind === 'convoy') {
    if (target.ownerFactionId === force.factionId) {
      addResources(state.factions[force.factionId].resources, force.cargo);
      target.morale = Math.min(100, target.morale + 14);
      target.rebellionRisk = Math.max(0, target.rebellionRisk - 20);
      if (isPlayerInvolved) {
        addNotification(state, `Konvoi perbekalan tiba selamat di ${target.name}. Moral & stabilitas pulih!`, 'success');
      }
    }
    return;
  }

  // 2. Reinforce friendly node
  if (target.ownerFactionId === force.factionId || force.mission === 'reinforce') {
    if (target.ownerFactionId === force.factionId) {
      target.garrison.infanteri += force.troops.infanteri;
      target.garrison.pemanah += force.troops.pemanah;
      target.garrison.kavaleri += force.troops.kavaleri;
      target.garrison.meriam += force.troops.meriam;
      target.garrison.armada += force.troops.armada;
      target.morale = Math.min(100, Math.round((target.morale + force.morale) / 2));
      if (isPlayerInvolved) {
        addNotification(state, `Bala bantuan tiba di ${target.name}.`, 'info');
      }
    }
    return;
  }

  // 3. Attack neutral or enemy node
  const defenderId = target.ownerFactionId;
  const defenderDef = defenderId ? FACTIONS_BY_ID[defenderId] : undefined;

  // Check peaceful status before battle unless neutral
  if (defenderId && getRelation(state, force.factionId, defenderId) !== 'perang') {
    // Check if an active war exists
    const war = state.wars.find(
      (w) =>
        w.status === 'aktif' &&
        ((w.attackerId === force.factionId && w.defenderId === defenderId) ||
          (w.defenderId === force.factionId && w.attackerId === defenderId)),
    );
    if (!war) {
      // Return or peacefully turn back if truce/peace was signed mid-march
      const home = state.nodes[force.fromNodeId];
      if (home && home.ownerFactionId === force.factionId) {
        home.garrison.infanteri += force.troops.infanteri;
        home.garrison.pemanah += force.troops.pemanah;
        home.garrison.kavaleri += force.troops.kavaleri;
        home.garrison.meriam += force.troops.meriam;
        home.garrison.armada += force.troops.armada;
      }
      return;
    }
  }

  const lastEdge =
    force.path.length >= 2
      ? findEdgeBetween(state, force.path[force.path.length - 2], force.path[force.path.length - 1])
      : null;
  const terrainCtx = getBattleTerrainContext(state, target, lastEdge, force.troops, target.garrison);

  let attPower = computeArmyPowerTerrain(force.troops, force.factionId, terrainCtx.attClass);
  attPower *= terrainCtx.attGlobal;
  if (force.supplyStatus === 'terancam') attPower *= 0.85;
  if (force.supplyStatus === 'terputus') attPower *= 0.6;
  attPower *= Math.max(0.4, force.morale / 100);
  if (force.commanderId && attackerDef) {
    attPower *= 1 + attackerDef.commander.combatBonus;
  }

  let defPower = computeArmyPowerTerrain(target.garrison, defenderId, terrainCtx.defClass);
  defPower *= terrainCtx.defGlobal;
  const fortBonus = 1 + target.buildings.benteng * 0.25 + (target.isCapital ? 0.2 : 0);
  const defMod = defenderDef ? defenderDef.modifiers.defenseBonus : 1;
  const defSupplyMult =
    target.supplyStatus === 'aman' ? 1 : target.supplyStatus === 'terancam' ? 0.8 : 0.55;
  defPower *= fortBonus * defMod * defSupplyMult * Math.max(0.45, target.morale / 100);

  if (attPower > defPower) {
    const lossRatio = Math.min(0.65, (defPower / Math.max(1, attPower)) * 0.65);

    // Capital fall rule: ONLY during Siege Window (19.00-22.00 WIB)!
    if (target.isCapital && defenderId !== null && !state.isSiegeWindow) {
      applyAttrition(target.garrison, 0.45);
      target.morale = Math.max(20, target.morale - 22);
      target.besiegedByFactionId = force.factionId;
      target.siegeProgress = Math.min(95, target.siegeProgress + 40);
      applyAttrition(force.troops, lossRatio * 0.5);

      // Surviving attackers hold siege or withdraw back to origin with loot
      const home = state.nodes[force.fromNodeId];
      if (home && home.ownerFactionId === force.factionId) {
        home.garrison.infanteri += force.troops.infanteri;
        home.garrison.pemanah += force.troops.pemanah;
        home.garrison.kavaleri += force.troops.kavaleri;
        home.garrison.meriam += force.troops.meriam;
        home.garrison.armada += force.troops.armada;
      }

      addResources(state.factions[force.factionId].resources, { beras: 45, emas: 30 });
      if (isPlayerInvolved) {
        addNotification(
          state,
          `Raid di ${target.name} berhasil melemahkan garnisun! Balai Ibukota hanya bisa direbut saat Siege Window (19.00–22.00 WIB).`,
          'warn',
        );
      }
      return;
    }

    // Node captured!
    applyAttrition(force.troops, lossRatio);
    const oldOwnerId = target.ownerFactionId;
    target.ownerFactionId = force.factionId;
    target.garrison = {
      infanteri: Math.max(15, force.troops.infanteri),
      pemanah: force.troops.pemanah,
      kavaleri: force.troops.kavaleri,
      meriam: force.troops.meriam,
      armada: force.troops.armada,
    };
    target.morale = 70;
    target.besiegedByFactionId = null;
    target.siegeProgress = 0;
    target.consolidationHoursLeft = 72;
    target.rebellionRisk = 45;

    state.factions[force.factionId].contributionPoints += target.isCapital ? 120 : 45;
    if (force.factionId === state.playerFactionId) {
      state.stats.battlesWon += 1;
      state.stats.nodesCaptured += 1;
    }
    state.battleEffects = [
      ...state.battleEffects.slice(-7),
      {
        id: nextId('fx'),
        nodeId: target.id,
        x: target.x,
        y: target.y,
        victory: true,
        createdAt: Date.now(),
      },
    ];

    if (oldOwnerId && target.isCapital) {
      const oldFactionNodes = getFactionNodes(state, oldOwnerId);
      // If player captured an AI capital, offer Mandala Vassal choice!
      if (force.factionId === state.playerFactionId) {
        state.pendingMandalaChoice = {
          capturedNodeId: target.id,
          defeatedFactionId: oldOwnerId,
          victorFactionId: force.factionId,
        };
      } else if (oldFactionNodes.length === 0) {
        // AI converts defeated rival into Mandala vassal rather than erasing them
        target.ownerFactionId = oldOwnerId;
        target.isCapital = true;
        target.garrison = { infanteri: 40, pemanah: 20, kavaleri: 5, meriam: 0, armada: 10 };
        state.vassals[oldOwnerId] = {
          vassalFactionId: oldOwnerId,
          overlordFactionId: force.factionId,
          upetiRate: 0.15,
          startedDay: state.day,
        };
        setRelation(state, force.factionId, oldOwnerId, 'damai');
        addPrasasti(
          state,
          'vassal',
          `${defenderDef?.name ?? oldOwnerId} tunduk ke dalam lingkar Mandala ${attackerDef.name} dan membayar upeti berkala.`,
        );
      }
    }

    if (oldOwnerId && oldOwnerId !== force.factionId) {
      const war = state.wars.find(
        (w) =>
          w.status === 'aktif' &&
          ((w.attackerId === force.factionId && w.defenderId === oldOwnerId) ||
            (w.defenderId === force.factionId && w.attackerId === oldOwnerId)),
      );
      if (war) {
        if (war.defenderId === oldOwnerId) war.warExhaustionDefender = Math.min(100, war.warExhaustionDefender + 25);
        else war.warExhaustionAttacker = Math.min(100, war.warExhaustionAttacker + 25);
      }
    }

    addPrasasti(
      state,
      'perang',
      `${attackerDef.name} merebut ${target.name}${oldOwnerId && defenderDef ? ` dari ${defenderDef.name}` : ' (wilayah netral)'}.`,
    );

    if (isPlayerInvolved) {
      addNotification(
        state,
        `${attackerDef.name} merebut ${target.name}! Masa Konsolidasi 72 jam dimulai.`,
        force.factionId === state.playerFactionId ? 'success' : 'danger',
      );
    }
  } else {
    // Defender wins
    const lossRatio = Math.min(0.7, (attPower / Math.max(1, defPower)) * 0.6);
    applyAttrition(target.garrison, lossRatio);
    target.morale = Math.max(35, target.morale - 8);
    state.battleEffects = [
      ...state.battleEffects.slice(-7),
      {
        id: nextId('fx'),
        nodeId: target.id,
        x: target.x,
        y: target.y,
        victory: false,
        createdAt: Date.now(),
      },
    ];
    if (isPlayerInvolved) {
      addNotification(
        state,
        `Serangan ${attackerDef.name} ke ${target.name} berhasil dipatahkan pertahanan garnisun!`,
        target.ownerFactionId === state.playerFactionId ? 'success' : 'warn',
      );
    }
  }
}

function resolveProposal(state: GameState, prop: Proposal): void {
  const f = state.factions[prop.factionId];
  const def = FACTIONS_BY_ID[prop.factionId];
  if (!f || !def) {
    prop.status = 'ditolak';
    return;
  }

  const passed = prop.votesFor > prop.votesAgainst;
  prop.status = passed ? 'lulus' : 'ditolak';

  if (!passed) {
    addPrasasti(state, 'politik', `Balai Musyawarah ${def.name} menolak usulan "${prop.title}".`);
    if (prop.factionId === state.playerFactionId) {
      addNotification(state, `Voting ditolak: ${prop.title}`, 'warn');
    }
    return;
  }

  if (prop.type === 'declare_war' && prop.targetFactionId) {
    const targetId = prop.targetFactionId;
    const targetDef = FACTIONS_BY_ID[targetId];
    const existing = state.wars.find(
      (w) =>
        (w.attackerId === prop.factionId && w.defenderId === targetId) ||
        (w.defenderId === prop.factionId && w.attackerId === targetId),
    );
    if (!existing && targetDef) {
      state.wars.push({
        id: nextId('war'),
        attackerId: prop.factionId,
        defenderId: targetId,
        casusBelli: prop.casusBelli ?? 'ekspansi_mandala',
        status: 'ultimatum',
        ultimatumHoursLeft: 3,
        warExhaustionAttacker: 0,
        warExhaustionDefender: 0,
        startedDay: state.day,
      });
      addPrasasti(
        state,
        'perang',
        `Balai ${def.name} mengesahkan Ultimatum Perang (3 jam) terhadap ${targetDef.name} (${CASUS_BELLI_LABELS[prop.casusBelli ?? 'ekspansi_mandala']}).`,
      );
      if (prop.factionId === state.playerFactionId || targetId === state.playerFactionId) {
        addNotification(
          state,
          `Ultimatum Perang 3 jam: ${def.name} → ${targetDef.name}!`,
          'danger',
        );
      }
    }
  } else if (prop.type === 'gencatan_senjata' && prop.targetFactionId) {
    const targetId = prop.targetFactionId;
    state.wars = state.wars.filter(
      (w) =>
        !(
          (w.attackerId === prop.factionId && w.defenderId === targetId) ||
          (w.defenderId === prop.factionId && w.attackerId === targetId)
        ),
    );
    setRelation(state, prop.factionId, targetId, 'damai');
    const targetDef = FACTIONS_BY_ID[targetId];
    addPrasasti(state, 'diplomasi', `${def.name} dan ${targetDef?.name ?? targetId} menyepakati gencatan senjata.`);
  } else if (prop.type === 'pajak' && prop.taxValue !== undefined) {
    f.taxRate = Math.max(0, Math.min(10, prop.taxValue));
    addPrasasti(state, 'politik', `Balai ${def.name} menetapkan pajak wilayah sebesar ${f.taxRate}%.`);
  } else if (prop.type === 'proyek_benteng') {
    for (const node of getFactionNodes(state, prop.factionId)) {
      node.morale = Math.min(100, node.morale + 12);
      node.rebellionRisk = Math.max(0, node.rebellionRisk - 15);
    }
    addPrasasti(state, 'politik', `Proyek perbatasan ${def.name} selesai: moral & kesiapan jalur supply meningkat.`);
  } else if (prop.type === 'candi_agung') {
    f.candiAgungActive = true;
    addPrasasti(
      state,
      'keajaiban',
      `${def.name} memulai pembangunan Candi Agung Hegemoni Nusantara!`,
    );
    addNotification(state, `${def.name} mulai membangun Candi Agung!`, 'warn');
  }

  if (prop.factionId === state.playerFactionId) {
    addNotification(state, `Musyawarah disahkan: ${prop.title}`, 'success');
  }
}

function runAiStep(state: GameState, deltaHours: number): void {
  for (const f of Object.values(state.factions)) {
    if (f.id === state.playerFactionId) continue;
    f.aiCooldownHours -= deltaHours;
    if (f.aiCooldownHours > 0) continue;
    f.aiCooldownHours = 6 + Math.random() * 10;

    const myNodes = getFactionNodes(state, f.id);
    if (myNodes.length === 0) continue;

    // 1. Upgrade sawah / lumbung occasionally
    const cap = myNodes.find((n) => n.isCapital) ?? myNodes[0];
    if (f.resources.kayu >= 90 && f.resources.emas >= 60 && cap.buildings.sawah < 4) {
      spendResources(f.resources, BUILDING_COSTS.sawah);
      cap.buildings.sawah += 1;
    }

    // 2. Recruit a few garrison troops
    if (f.resources.beras >= 160 && f.resources.emas >= 70 && totalTroops(cap.garrison) < 420) {
      cap.garrison.infanteri += 8;
      cap.garrison.pemanah += 4;
      spendResources(f.resources, { beras: 100, kayu: 35, emas: 45 });
    }

    // 3. Occasionally expand to adjacent neutral node if strong enough (terrain-aware)
    const adj = buildAdjacency(state.edges);
    if (totalTroops(cap.garrison) >= 140 && state.movingForces.filter((m) => m.factionId === f.id).length < 2) {
      let launched = false;
      for (const n of myNodes) {
        if (launched) break;
        if (totalTroops(n.garrison) < 95) continue;
        for (const nb of adj[n.id] ?? []) {
          const targetNode = state.nodes[nb.to];
          if (targetNode.ownerFactionId !== null) continue;
          const sendTroops: ArmyComposition = {
            infanteri: Math.floor(n.garrison.infanteri * 0.55),
            pemanah: Math.floor(n.garrison.pemanah * 0.5),
            kavaleri: targetNode.terrain === 'rawa' ? 0 : Math.floor(n.garrison.kavaleri * 0.5),
            meriam: 0,
            armada: Math.floor(n.garrison.armada * 0.5),
          };
          if (nb.edge.type === 'laut') {
            const cap10 = sendTroops.armada * SHIP_CAPACITY;
            const land = sendTroops.infanteri + sendTroops.pemanah + sendTroops.kavaleri;
            if (land > cap10 && land > 0) {
              const k = cap10 / land;
              sendTroops.infanteri = Math.floor(sendTroops.infanteri * k);
              sendTroops.pemanah = Math.floor(sendTroops.pemanah * k);
              sendTroops.kavaleri = Math.floor(sendTroops.kavaleri * k);
            }
          }
          if (totalTroops(sendTroops) < 25) continue;
          const travel = edgeTravelHours(state, nb.edge, n.id, sendTroops, f.id);
          if (travel.blocked) continue;

          n.garrison.infanteri -= sendTroops.infanteri;
          n.garrison.pemanah -= sendTroops.pemanah;
          n.garrison.kavaleri -= sendTroops.kavaleri;
          n.garrison.armada -= sendTroops.armada;
          state.movingForces.push({
            id: nextId('force'),
            kind: 'army',
            factionId: f.id,
            commanderId: FACTIONS_BY_ID[f.id].commander.id,
            fromNodeId: n.id,
            toNodeId: nb.to,
            path: [n.id, nb.to],
            currentSegmentIndex: 0,
            segmentProgress: 0,
            troops: sendTroops,
            cargo: {},
            morale: n.morale,
            supplyStatus: n.supplyStatus,
            mission: 'attack',
          });
          launched = true;
          break;
        }
      }
    }

    // 3b. Build a harbour on cut-off coastal holdings so sea supply can reach them
    const cutOffCoast = myNodes.find(
      (n) => n.coastal && n.buildings.pelabuhan < 1 && n.supplyStatus === 'terputus',
    );
    if (cutOffCoast && canAfford(f.resources, BUILDING_COSTS.pelabuhan)) {
      spendResources(f.resources, BUILDING_COSTS.pelabuhan);
      cutOffCoast.buildings.pelabuhan = 1;
    }

    // 4. Advance AI tier automatically when ready
    const req = TIER_REQUIREMENTS[f.tier];
    if (req.next && myNodes.length >= req.minNodes && canAfford(f.resources, req.cost)) {
      spendResources(f.resources, req.cost);
      f.tier = req.next;
    }
  }
}

function spawnSeasonalHazard(
  state: GameState,
  type: 'kebakaran_rumput' | 'banjir_sungai',
  target: MapNode,
): void {
  const severity: 1 | 2 | 3 = Math.random() < 0.15 ? 3 : Math.random() < 0.5 ? 2 : 1;
  const place = target.name.split(' (')[0];
  let name: string;
  let hours: number;
  let summary: string;
  if (type === 'kebakaran_rumput') {
    name = `Kebakaran Padang Savana ${place}`;
    hours = Math.round(8 + Math.random() * 6);
    summary =
      'Musim Kemarau membakar rumput savana: produksi -35%, garnisun -6%, moral -10 selama api menyala.';
    applyAttrition(target.garrison, 0.06);
    target.morale = Math.max(25, target.morale - 10);
  } else {
    name = `Banjir Musiman ${place}`;
    hours = Math.round(10 + Math.random() * 8);
    summary = `Sungai meluap di Musim Hujan: penyeberangan & perahu sungai x${FLOOD_TIME_MULT} lebih lama, Beras -30%.`;
  }
  state.activeDisasters.push({
    id: nextId('disaster'),
    type,
    name,
    nodeId: target.id,
    region: target.region,
    hoursLeft: hours,
    totalHours: hours,
    severity,
    summary,
    reliefApplied: false,
  });
  const ownerName = target.ownerFactionId ? FACTIONS_BY_ID[target.ownerFactionId]?.name : 'Wilayah Netral';
  addPrasasti(state, 'bencana', `${name} melanda ${target.name} (${ownerName}) selama ~${hours} jam.`);
  if (target.ownerFactionId === state.playerFactionId) {
    addNotification(state, `BENCANA MUSIMAN: ${name}!`, 'danger');
  }
}

function spawnRandomDisaster(state: GameState): void {
  const allNodes = Object.values(state.nodes);
  const occupiedIds = new Set(state.activeDisasters.map((d) => d.nodeId));
  const seaEdgeNodeIds = new Set<string>();
  for (const e of state.edges) {
    if (e.type === 'laut') {
      seaEdgeNodeIds.add(e.from);
      seaEdgeNodeIds.add(e.to);
    }
  }

  const types: DisasterType[] = [
    'gunung_meletus',
    'gempa_bumi',
    'tsunami',
    'badai_laut',
    'kemarau_panjang',
  ];
  const chosenType = types[Math.floor(Math.random() * types.length)];

  const ringOfFireRegions = new Set([
    'Sumatra',
    'Jawa',
    'Bali & Nusa Tenggara',
    'Sulawesi',
    'Maluku & Papua',
  ]);

  let candidates = allNodes.filter((n) => !occupiedIds.has(n.id));
  if (chosenType === 'gunung_meletus') {
    const ring = candidates.filter((n) => ringOfFireRegions.has(n.region));
    if (ring.length > 0) candidates = ring;
  } else if (chosenType === 'tsunami') {
    const coastal = candidates.filter(
      (n) => n.type === 'pelabuhan' || n.type === 'garam' || seaEdgeNodeIds.has(n.id),
    );
    if (coastal.length > 0) candidates = coastal;
  } else if (chosenType === 'badai_laut') {
    const seaNodes = candidates.filter((n) => seaEdgeNodeIds.has(n.id));
    if (seaNodes.length > 0) candidates = seaNodes;
  } else if (chosenType === 'kemarau_panjang') {
    const cropNodes = candidates.filter((n) => n.type === 'lumbung' || n.isCapital);
    if (cropNodes.length > 0) candidates = cropNodes;
  }

  if (candidates.length === 0) return;
  const target = candidates[Math.floor(Math.random() * candidates.length)];
  const severity: 1 | 2 | 3 = Math.random() < 0.2 ? 3 : Math.random() < 0.55 ? 2 : 1;

  let name = '';
  let hours = 18;
  let summary = '';

  if (chosenType === 'gunung_meletus') {
    name = `Erupsi Gunung Berapi ${target.name.split(' (')[0]}`;
    hours = Math.round(18 + Math.random() * 12);
    summary =
      'Abu vulkanik menurukan produksi Beras (-55%) & moral, namun endapan vulkanik memberi +40 Besi/Belerang setelah usai.';
    applyAttrition(target.garrison, severity === 3 ? 0.15 : 0.1);
    target.morale = Math.max(25, target.morale - 18);
  } else if (chosenType === 'gempa_bumi') {
    name = `Gempa Tektonik ${target.name.split(' (')[0]}`;
    hours = Math.round(12 + Math.random() * 12);
    summary =
      'Guncangan merusak logistik (-40% produksi), menaikkan risiko gejolak, dan berisiko meretakkan Benteng.';
    target.morale = Math.max(25, target.morale - 15);
    target.rebellionRisk = Math.min(100, target.rebellionRisk + 15);
    if (target.buildings.benteng > 0 && Math.random() < 0.45) {
      target.buildings.benteng -= 1;
    }
  } else if (chosenType === 'tsunami') {
    name = `Gelombang Pasang & Tsunami ${target.name.split(' (')[0]}`;
    hours = Math.round(12 + Math.random() * 6);
    summary =
      'Menghantam pesisir (-40% produksi), merusak 20–25% Armada di pelabuhan, & memperlambat jalur laut 50%.';
    target.garrison.armada = Math.max(0, Math.floor(target.garrison.armada * (severity === 3 ? 0.75 : 0.8)));
    target.morale = Math.max(25, target.morale - 14);
  } else if (chosenType === 'badai_laut') {
    name = `Badai Siklon Perairan ${target.name.split(' (')[0]}`;
    hours = Math.round(10 + Math.random() * 10);
    summary = 'Ombak tinggi menghambat jalur laut terkait (-50% kecepatan pelayaran) & dagang (-25%).';
  } else {
    name = `Kemarau Panjang ${target.name.split(' (')[0]}`;
    hours = Math.round(24 + Math.random() * 12);
    summary = 'Kekeringan memangkas panen Beras (-55%) dan mengancam jalur supply wilayah.';
  }

  const disaster: ActiveDisaster = {
    id: nextId('disaster'),
    type: chosenType,
    name,
    nodeId: target.id,
    region: target.region,
    hoursLeft: hours,
    totalHours: hours,
    severity,
    summary,
    reliefApplied: false,
  };
  state.activeDisasters.push(disaster);

  const ownerName = target.ownerFactionId ? FACTIONS_BY_ID[target.ownerFactionId]?.name : 'Wilayah Netral';
  addPrasasti(state, 'bencana', `${name} melanda ${target.name} (${ownerName}) selama ~${hours} jam.`);
  addNotification(
    state,
    `BENCANA: ${name} melanda ${target.name}!${target.ownerFactionId === state.playerFactionId ? ' Segera kirim bantuan darurat!' : ''}`,
    'danger',
  );
}

export function syncQuests(state: GameState): void {
  const placed =
    state.nodeVillages?.[state.playerVillage.homeNodeId]?.placedBuildings ??
    state.playerVillage.placedBuildings;
  const pendopo = placed.find((x) => x.type === 'pendopo');
  const hasCraft = placed.some((x) => (x.type === 'pandai_besi' || x.type === 'pasar') && x.level >= 1);
  const ownedCount = getFactionNodes(state, state.playerFactionId).length;
  state.quests = state.quests.map((q) => {
    if (q.completed) return q;
    let done = false;
    if (q.id === 'q_harvest') done = state.stats.harvests >= 1;
    else if (q.id === 'q_build_craft') done = hasCraft;
    else if (q.id === 'q_pendopo2') done = (pendopo?.level ?? 1) >= 2;
    else if (q.id === 'q_donate') done = state.playerVillage.totalDonatedBeras >= 100;
    else if (q.id === 'q_recruit') done = state.stats.recruits >= 1;
    else if (q.id === 'q_vote') done = state.stats.votesCast >= 1;
    else if (q.id === 'q_expand')
      done = state.stats.nodesCaptured >= 1 || ownedCount >= 2;
    return done ? { ...q, completed: true } : q;
  });
}

export function tickWorld(rawState: GameState, deltaGameMinutes: number): GameState {
  if (deltaGameMinutes <= 0 || rawState.winnerFactionId) return rawState;

  const nowMs = Date.now();
  const clonedNodeVillages: Record<string, NodeVillageData> = {};
  for (const [nid, nv] of Object.entries(rawState.nodeVillages ?? {})) {
    clonedNodeVillages[nid] = {
      ...nv,
      tier: normalizeVillageTier(nv.tier),
      tileRows: hasValidTileRows(nv.tileRows) ? [...nv.tileRows] : [...VILLAGE_TILE_ROWS],
      deposits: Array.isArray(nv.deposits) ? nv.deposits.map((d) => ({ ...d })) : undefined,
      placedBuildings: nv.placedBuildings.map((b) => ({ ...b })),
      activeConstructions: Array.isArray(nv.activeConstructions)
        ? nv.activeConstructions.map((c) => ({ ...c }))
        : [],
    };
  }
  const state: GameState = {
    ...rawState,
    nodes: { ...rawState.nodes },
    factions: { ...rawState.factions },
    playerVillage: {
      ...rawState.playerVillage,
      placedBuildings: rawState.playerVillage.placedBuildings.map((b) => ({ ...b })),
    },
    nodeVillages: clonedNodeVillages,
    movingForces: rawState.movingForces.map((m) => ({
      ...m,
      troops: { ...m.troops },
      cargo: { ...m.cargo },
    })),
    wars: rawState.wars.map((w) => ({ ...w })),
    vassals: { ...rawState.vassals },
    proposals: rawState.proposals.map((p) => ({ ...p })),
    relations: { ...rawState.relations },
    activeDisasters: rawState.activeDisasters.map((d) => ({ ...d })),
    quests: rawState.quests.map((q) => ({ ...q })),
    battleEffects: rawState.battleEffects.filter((fx) => nowMs - fx.createdAt < 7000),
    stats: { ...rawState.stats },
  };

  for (const id of Object.keys(state.nodes)) {
    state.nodes[id] = {
      ...state.nodes[id],
      garrison: { ...state.nodes[id].garrison },
      buildings: { ...state.nodes[id].buildings },
    };
  }
  for (const id of Object.keys(state.factions)) {
    state.factions[id] = {
      ...state.factions[id],
      resources: { ...state.factions[id].resources },
      ratesPerHour: { ...state.factions[id].ratesPerHour },
    };
  }

  const prevDay = state.day;
  const deltaHours = deltaGameMinutes / 60;
  state.totalGameMinutes += deltaGameMinutes;

  const totalHours = Math.floor(state.totalGameMinutes / 60);
  state.day = Math.floor(totalHours / 24) + 1;
  state.hour = totalHours % 24;
  state.minute = Math.floor(state.totalGameMinutes) % 60;
  state.isSiegeWindow = state.hour >= 19 && state.hour < 22;

  // Check day transition & Angin Muson flip (every 7 days)
  if (state.day > prevDay) {
    const dayDiff = state.day - prevDay;
    state.musonDaysLeft -= dayDiff;
    if (state.musonDaysLeft <= 0) {
      state.muson = state.muson === 'barat' ? 'timur' : 'barat';
      state.musonDaysLeft = 7;
      addPrasasti(
        state,
        'diplomasi',
        `Angin Muson berganti menjadi Muson ${state.muson === 'barat' ? 'Barat (armada ke timur lebih cepat)' : 'Timur (armada ke barat lebih cepat)'}!`,
      );
      addNotification(
        state,
        `Angin Muson berbalik ke Muson ${state.muson === 'barat' ? 'Barat' : 'Timur'}!`,
        'info',
      );
    }
  }

  // Update rates & supply periodically
  recomputeSupplyAndRates(state);

  // Apply resource production & consumption
  for (const faction of Object.values(state.factions)) {
    const r = faction.ratesPerHour;
    faction.resources.beras = Math.max(0, faction.resources.beras + r.beras * deltaHours);
    faction.resources.kayu = Math.max(0, faction.resources.kayu + r.kayu * deltaHours);
    faction.resources.besi = Math.max(0, faction.resources.besi + r.besi * deltaHours);
    faction.resources.garam = Math.max(0, faction.resources.garam + r.garam * deltaHours);
    faction.resources.rempah = Math.max(0, faction.resources.rempah + r.rempah * deltaHours);
    faction.resources.emas = Math.max(0, faction.resources.emas + r.emas * deltaHours);

    if (faction.candiAgungActive) {
      faction.candiAgungProgress = Math.min(100, faction.candiAgungProgress + deltaHours * 1.4);
      if (faction.candiAgungProgress >= 100 && !state.winnerFactionId) {
        state.winnerFactionId = faction.id;
        addPrasasti(
          state,
          'keajaiban',
          `${FACTIONS_BY_ID[faction.id].name} menuntaskan Candi Agung dan dinobatkan sebagai Hegemoni Nusantara Season 1!`,
        );
      }
    }
  }

  // Node consolidation, supply attrition & rebellion check
  for (const node of Object.values(state.nodes)) {
    if (!node.ownerFactionId) continue;
    const owner = state.factions[node.ownerFactionId];

    if (node.consolidationHoursLeft > 0) {
      node.consolidationHoursLeft = Math.max(0, node.consolidationHoursLeft - deltaHours);
    }

    if (node.supplyStatus === 'terputus') {
      node.morale = Math.max(15, node.morale - 3.2 * deltaHours);
      if (node.morale < 45 && totalTroops(node.garrison) > 25) {
        applyAttrition(node.garrison, Math.min(0.2, 0.04 * deltaHours));
      }
      // Hutan Hujan: unsupplied troops catch jungle disease
      if (node.terrain === 'hutan_hujan' && totalTroops(node.garrison) > 10) {
        applyAttrition(node.garrison, Math.min(0.2, 0.02 * deltaHours));
      }
    } else if (owner.resources.beras <= 0) {
      node.morale = Math.max(10, node.morale - 4 * deltaHours);
      applyAttrition(node.garrison, Math.min(0.25, 0.05 * deltaHours));
    } else {
      node.morale = Math.min(100, node.morale + 1.2 * deltaHours);
    }

    // Rawa: foreign garrisons camping > 24 game hours fall sick
    const foreignCamp =
      node.terrain === 'rawa' &&
      node.ownerFactionId !== node.originalFactionId &&
      totalTroops(node.garrison) > 0;
    if (foreignCamp) {
      node.encampHours = (node.encampHours ?? 0) + deltaHours;
      if (node.encampHours > 24 && totalTroops(node.garrison) > 10) {
        applyAttrition(node.garrison, Math.min(0.2, 0.015 * deltaHours));
        node.morale = Math.max(15, node.morale - 1 * deltaHours);
      }
    } else {
      node.encampHours = 0;
    }
  }

  // Seasonal terrain hazards: grass fires (Kemarau) on Savana, floods (Hujan) on riversides
  const season = getSeason(state);
  const seasonalActive = state.activeDisasters.filter(
    (d) => d.type === 'kebakaran_rumput' || d.type === 'banjir_sungai',
  ).length;
  if (seasonalActive < 2) {
    const hazardType = season === 'kemarau' ? 'kebakaran_rumput' : 'banjir_sungai';
    const ratePerHour = season === 'kemarau' ? 0.006 : 0.005;
    const candidates = Object.values(state.nodes).filter(
      (n) =>
        (season === 'kemarau' ? n.terrain === 'savana' : n.riverside) &&
        !state.activeDisasters.some((d) => d.nodeId === n.id),
    );
    for (const n of candidates) {
      if (Math.random() < ratePerHour * deltaHours) {
        spawnSeasonalHazard(state, hazardType, n);
        break;
      }
    }
  }

  // Move armies & convoys (time-based, terrain-aware per segment)
  const completedIds = new Set<string>();
  for (const force of state.movingForces) {
    if (force.currentSegmentIndex >= force.path.length - 1) {
      completedIds.add(force.id);
      continue;
    }

    const currId = force.path[force.currentSegmentIndex];
    const nextIdNode = force.path[force.currentSegmentIndex + 1];
    const edge = state.edges.find(
      (e) => (e.from === currId && e.to === nextIdNode) || (e.to === currId && e.from === nextIdNode),
    );
    if (!edge) {
      completedIds.add(force.id);
      continue;
    }

    const travel = edgeTravelHours(state, edge, currId, force.troops, force.factionId);
    const segHours = Number.isFinite(travel.hours) ? Math.max(0.05, travel.hours) : 9999;
    force.segmentProgress += deltaHours / segHours;

    if (force.supplyStatus === 'terputus') {
      force.morale = Math.max(25, force.morale - 3 * deltaHours);
      const here = state.nodes[currId];
      if (here?.terrain === 'hutan_hujan') {
        applyAttrition(force.troops, Math.min(0.2, 0.02 * deltaHours));
      }
    }

    while (force.segmentProgress >= 1 && force.currentSegmentIndex < force.path.length - 1) {
      force.segmentProgress -= 1;
      force.currentSegmentIndex += 1;
    }

    if (force.currentSegmentIndex >= force.path.length - 1) {
      completedIds.add(force.id);
    }
  }

  const remainingForces: MovingForce[] = [];
  for (const force of state.movingForces) {
    if (completedIds.has(force.id)) {
      resolveArrival(state, force);
    } else {
      remainingForces.push(force);
    }
  }
  state.movingForces = remainingForces;

  // Ultimatums & wars
  for (const war of state.wars) {
    if (war.status === 'ultimatum') {
      war.ultimatumHoursLeft = Math.max(0, war.ultimatumHoursLeft - deltaHours);
      if (war.ultimatumHoursLeft <= 0) {
        war.status = 'aktif';
        setRelation(state, war.attackerId, war.defenderId, 'perang');
        const att = FACTIONS_BY_ID[war.attackerId];
        const def = FACTIONS_BY_ID[war.defenderId];
        addPrasasti(
          state,
          'perang',
          `Ultimatum berakhir! Perang resmi pecah antara ${att.name} dan ${def.name}.`,
        );
        if (war.attackerId === state.playerFactionId || war.defenderId === state.playerFactionId) {
          addNotification(state, `PERANG RESMI: ${att.name} vs ${def.name}!`, 'danger');
        }
      }
    }
  }

  // Proposals voting countdown
  for (const prop of state.proposals) {
    if (prop.status !== 'voting') continue;
    prop.hoursLeft = Math.max(0, prop.hoursLeft - deltaHours);
    if (prop.hoursLeft <= 0) {
      resolveProposal(state, prop);
    }
  }

  // Lightweight AI step
  runAiStep(state, deltaHours);

  // Tick real-time builder construction & upgrade queues across all player villages
  const homeNodeId = state.playerVillage.homeNodeId;
  const playerFaction = state.factions[state.playerFactionId];
  const playerDef = FACTIONS_BY_ID[state.playerFactionId];

  for (const [nid, nv] of Object.entries(state.nodeVillages)) {
    if (!nv.activeConstructions || nv.activeConstructions.length === 0) continue;

    const stillBuilding: ActiveConstruction[] = [];
    let villageChanged = false;

    for (const c of nv.activeConstructions) {
      c.remainingGameMinutes = Math.max(0, c.remainingGameMinutes - deltaGameMinutes);
      if (c.remainingGameMinutes > 0) {
        stillBuilding.push(c);
        continue;
      }

      // Construction or upgrade finished!
      villageChanged = true;
      const target = nv.placedBuildings.find((b) => b.uid === c.buildingUid);
      const meta = VILLAGE_BUILDING_META[c.buildingType];
      if (!target || !meta) continue;

      target.level = c.targetLevel;
      state.stats.upgrades += 1;

      if (c.kind === 'build') {
        const contrib = c.buildingType === 'jalan' ? 2 : c.buildingType === 'tembok' ? 5 : 20;
        if (playerFaction) playerFaction.contributionPoints += contrib;
        addNotification(
          state,
          `${meta.icon} Pembangunan ${meta.name} di ${nv.name} selesai! (Lv.1)`,
          'success',
        );
      } else {
        if (playerFaction) playerFaction.contributionPoints += 25;
        let extraMsg = '';
        if (c.buildingType === 'pendopo') {
          const prevTier = normalizeVillageTier(nv.tier);
          const derivedTier = deriveTierFromBalaiLevel(target.level);
          if (VILLAGE_TIER_ORDER[derivedTier] > VILLAGE_TIER_ORDER[prevTier]) {
            nv.tier = derivedTier;
            const newSlots = getVillageBuilderSlotCount(derivedTier);
            extraMsg += ` Naik ke tier ${VILLAGE_TIER_LABELS[derivedTier]} (+slot tukang → ${newSlots})!`;
            if (nid === homeNodeId && playerDef) {
              const shortPlace = state.nodes[homeNodeId]?.name.split(' (')[0] ?? playerDef.capitalName;
              nv.name =
                derivedTier === 'kerajaan'
                  ? `Kerajaan ${shortPlace} Agung`
                  : derivedTier === 'kadipaten'
                    ? `Kadipaten ${shortPlace} Raya`
                    : nv.name;
              state.playerVillage.tier = derivedTier;
              state.playerVillage.name = nv.name;
            }
          }
          const unlocked = getUnlockedBuildingsAtBalaiLevel(target.level);
          if (unlocked.length > 0) {
            const unlockNames = unlocked.map((id) => VILLAGE_BUILDING_META[id].name).join(', ');
            extraMsg += ` Membuka: ${unlockNames}.`;
          }
          extraMsg += ` Batas level bangunan kini Lv.${target.level}.`;
        }
        addNotification(
          state,
          `${meta.icon} ${meta.name} di ${nv.name} selesai ditingkatkan ke Lv.${target.level}!${extraMsg}`,
          'success',
        );
      }
    }

    nv.activeConstructions = stillBuilding;

    if (villageChanged && nid === homeNodeId) {
      const statsLayout = computeVillageLayoutStats(nv.placedBuildings);
      state.playerVillage.placedBuildings = nv.placedBuildings.map((b) => ({ ...b }));
      state.playerVillage.baseDefenseScore = statsLayout.baseDefenseScore;
      state.playerVillage.adjacencyBonusPct = statsLayout.adjacencyBonusPct;
      syncHomeMacroFromVillage(state, nv.placedBuildings);
    }
  }

  // Player home village harvest buildup & role rank sync (layout synergy x home terrain x local tile)
  // Note: non-home node interiors do not affect world production in this phase.
  const homeVillage = state.nodeVillages[homeNodeId];
  if (homeVillage) {
    for (const bState of homeVillage.placedBuildings) {
      const meta = VILLAGE_BUILDING_META[bState.type];
      if (bState.level > 0 && meta.harvestResource) {
        const cap = bState.level * 120;
        const gain = getVillageHarvestBreakdown(state, bState, homeNodeId).perHour * deltaHours;
        bState.pendingHarvest = Math.min(cap, bState.pendingHarvest + gain);
      }
    }
  }
  const pts = state.factions[state.playerFactionId].contributionPoints;
  const computedRole: PlayerRoleInFaction =
    pts >= 500
      ? 'Adipati'
      : pts >= 350
        ? 'Syahbandar'
        : pts >= 200
          ? 'Kepala Desa'
          : 'Kepala Dusun';
  state.playerVillage.role = computedRole;
  if (computedRole === 'Adipati') {
    state.factions[state.playerFactionId].council.adipati = 'Kamu (Adipati)';
  }

  // RNG Disasters tick & spawn
  const remainingDisasters: ActiveDisaster[] = [];
  for (const d of state.activeDisasters) {
    d.hoursLeft = Math.max(0, d.hoursLeft - deltaHours);
    if (d.hoursLeft <= 0) {
      const node = state.nodes[d.nodeId];
      if (d.type === 'gunung_meletus' && node?.ownerFactionId && state.factions[node.ownerFactionId]) {
        state.factions[node.ownerFactionId].resources.besi += 40;
        if (node.ownerFactionId === state.playerFactionId) {
          addNotification(
            state,
            `Erupsi di ${node.name} mereda! Endapan vulkanik menghasilkan +40 Besi/Belerang.`,
            'success',
          );
        }
      }
    } else {
      remainingDisasters.push(d);
    }
  }
  state.activeDisasters = remainingDisasters;

  state.nextDisasterCooldownHours -= deltaHours;
  if (state.nextDisasterCooldownHours <= 0) {
    if (state.activeDisasters.length < 3) {
      spawnRandomDisaster(state);
    }
    state.nextDisasterCooldownHours = 18 + Math.random() * 20;
  }

  recomputeSupplyAndRates(state);
  syncQuests(state);
  return state;
}

// =========================================================================
// PLAYER ACTIONS
// =========================================================================

export function upgradeNodeBuilding(
  rawState: GameState,
  nodeId: string,
  building: BuildingType,
): { state: GameState; error?: string } {
  const node = rawState.nodes[nodeId];
  if (!node || node.ownerFactionId !== rawState.playerFactionId) {
    return { state: rawState, error: 'Wilayah ini bukan milikmu.' };
  }
  if (node.buildings[building] >= 5) {
    return { state: rawState, error: 'Level bangunan sudah maksimal (Lv. 5).' };
  }
  if (building === 'pelabuhan' && !node.coastal) {
    return {
      state: rawState,
      error: `${node.name} bukan wilayah pesisir — Pelabuhan hanya bisa dibangun di daerah yang punya jalur laut.`,
    };
  }

  const balaiLevel = getNodeBalaiLevel(rawState, nodeId);
  const nextLevel = node.buildings[building] + 1;
  if (nextLevel > balaiLevel) {
    return {
      state: rawState,
      error: `Level ${building.toUpperCase()} di ${node.name} tidak boleh melebihi Balai Agung (Lv.${balaiLevel}). Masuk ke kota dan upgrade Balai Agung ke Lv.${nextLevel} terlebih dahulu.`,
    };
  }

  const baseCost = BUILDING_COSTS[building];
  const levelMult = 1 + node.buildings[building] * 0.45;
  const def = FACTIONS_BY_ID[rawState.playerFactionId];
  const cost: Partial<ResourcePool> = {};
  for (const [k, v] of Object.entries(baseCost)) {
    if (!v) continue;
    let val = Math.round(v * levelMult);
    if (building === 'pelabuhan' && k === 'kayu') {
      val = Math.round(val * def.modifiers.shipCostMult);
    }
    cost[k as keyof ResourcePool] = val;
  }

  const faction = rawState.factions[rawState.playerFactionId];
  if (!canAfford(faction.resources, cost)) {
    return { state: rawState, error: 'Sumber daya belum mencukupi.' };
  }

  const state = {
    ...rawState,
    nodes: {
      ...rawState.nodes,
      [nodeId]: {
        ...node,
        buildings: { ...node.buildings, [building]: node.buildings[building] + 1 },
      },
    },
    factions: {
      ...rawState.factions,
      [rawState.playerFactionId]: {
        ...faction,
        resources: { ...faction.resources },
        contributionPoints: faction.contributionPoints + 15,
      },
    },
  };
  spendResources(state.factions[rawState.playerFactionId].resources, cost);
  recomputeSupplyAndRates(state);
  addNotification(state, `${building.toUpperCase()} di ${node.name} naik ke Lv. ${node.buildings[building] + 1}!`, 'success');
  return { state };
}

export function recruitTroops(
  rawState: GameState,
  nodeId: string,
  unitType: UnitType,
  amount: number,
): { state: GameState; error?: string } {
  const node = rawState.nodes[nodeId];
  if (!node || node.ownerFactionId !== rawState.playerFactionId) {
    return { state: rawState, error: 'Wilayah ini bukan milikmu.' };
  }

  const def = FACTIONS_BY_ID[rawState.playerFactionId];
  const unitCost = UNIT_COSTS[unitType];
  const terrainCostMult = TERRAIN_DEFS[node.terrain].recruitCost[unitType] ?? 1;
  const totalCost: Partial<ResourcePool> = {};
  for (const [k, v] of Object.entries(unitCost)) {
    if (!v) continue;
    let c = v * amount * terrainCostMult;
    if (unitType === 'armada' && k === 'kayu') {
      c = c * def.modifiers.shipCostMult;
    }
    totalCost[k as keyof ResourcePool] = Math.round(c);
  }

  const faction = rawState.factions[rawState.playerFactionId];
  if (!canAfford(faction.resources, totalCost)) {
    return { state: rawState, error: 'Resource tidak cukup untuk melatih pasukan ini.' };
  }

  const state = {
    ...rawState,
    nodes: {
      ...rawState.nodes,
      [nodeId]: {
        ...node,
        garrison: {
          ...node.garrison,
          [unitType]: node.garrison[unitType] + amount,
        },
      },
    },
    factions: {
      ...rawState.factions,
      [rawState.playerFactionId]: {
        ...faction,
        resources: { ...faction.resources },
        contributionPoints: faction.contributionPoints + amount,
      },
    },
    stats: {
      ...rawState.stats,
      recruits: rawState.stats.recruits + 1,
    },
  };
  spendResources(state.factions[rawState.playerFactionId].resources, totalCost);
  recomputeSupplyAndRates(state);
  syncQuests(state);
  addNotification(state, `+${amount} ${unitType} direkrut di ${node.name}.`, 'success');
  return { state };
}

export function dispatchArmy(
  rawState: GameState,
  fromNodeId: string,
  toNodeId: string,
  ratio = 0.65,
): { state: GameState; error?: string } {
  if (fromNodeId === toNodeId) return { state: rawState, error: 'Tujuan harus berbeda.' };
  const fromNode = rawState.nodes[fromNodeId];
  const toNode = rawState.nodes[toNodeId];
  if (!fromNode || !toNode || fromNode.ownerFactionId !== rawState.playerFactionId) {
    return { state: rawState, error: 'Pilih wilayah milikmu sebagai titik berangkat.' };
  }

  // Check if target is a peaceful faction (require Declare War first)
  if (
    toNode.ownerFactionId &&
    toNode.ownerFactionId !== rawState.playerFactionId &&
    getRelation(rawState, rawState.playerFactionId, toNode.ownerFactionId) !== 'perang'
  ) {
    const enemyName = FACTIONS_BY_ID[toNode.ownerFactionId]?.name ?? toNode.ownerFactionId;
    return {
      state: rawState,
      error: `Belum dalam status Perang dengan ${enemyName}! Ajukan & sahkan Declare War di Balai Musyawarah dulu.`,
    };
  }

  const send = computeSendComposition(fromNode, ratio);

  if (totalTroops(send) < 10) {
    return { state: rawState, error: 'Garnisun terlalu sedikit untuk diberangkatkan.' };
  }

  const route = planRoute(rawState, fromNodeId, toNodeId, send, rawState.playerFactionId);
  if (!isRoutePlan(route)) {
    return { state: rawState, error: `Rute terhalang medan: ${route.blockedReason}` };
  }

  const isFriendly = toNode.ownerFactionId === rawState.playerFactionId;
  const state = {
    ...rawState,
    nodes: {
      ...rawState.nodes,
      [fromNodeId]: {
        ...fromNode,
        garrison: {
          infanteri: fromNode.garrison.infanteri - send.infanteri,
          pemanah: fromNode.garrison.pemanah - send.pemanah,
          kavaleri: fromNode.garrison.kavaleri - send.kavaleri,
          meriam: fromNode.garrison.meriam - send.meriam,
          armada: fromNode.garrison.armada - send.armada,
        },
      },
    },
    movingForces: [
      ...rawState.movingForces,
      {
        id: nextId('army'),
        kind: 'army' as const,
        factionId: rawState.playerFactionId,
        commanderId: FACTIONS_BY_ID[rawState.playerFactionId].commander.id,
        fromNodeId,
        toNodeId,
        path: route.path,
        currentSegmentIndex: 0,
        segmentProgress: 0,
        troops: send,
        cargo: {},
        morale: fromNode.morale,
        supplyStatus: fromNode.supplyStatus,
        mission: (isFriendly ? 'reinforce' : 'attack') as 'reinforce' | 'attack',
      },
    ],
  };

  recomputeSupplyAndRates(state);
  addNotification(
    state,
    `${totalTroops(send)} pasukan berangkat dari ${fromNode.name} menuju ${toNode.name} (ETA ~${route.totalHours.toFixed(1)} jam).`,
    'info',
  );
  return { state };
}

export const CONVOY_TROOPS: ArmyComposition = {
  infanteri: 12,
  pemanah: 6,
  kavaleri: 0,
  meriam: 0,
  armada: 4,
};

/** Share of a route's distance that travels by river (for 2x river supply capacity). */
export function riverShareOfRoute(state: GameState, route: RoutePlan): number {
  let total = 0;
  let river = 0;
  for (const seg of route.segments) {
    const e = state.edges.find((x) => x.id === seg.edgeId);
    if (!e) continue;
    total += e.distance;
    if (e.type === 'sungai') river += e.distance;
  }
  return total > 0 ? river / total : 0;
}

export function sendSupplyConvoy(
  rawState: GameState,
  fromNodeId: string,
  toNodeId: string,
): { state: GameState; error?: string } {
  if (fromNodeId === toNodeId) return { state: rawState, error: 'Pilih wilayah tujuan berbeda.' };
  const fromNode = rawState.nodes[fromNodeId];
  const toNode = rawState.nodes[toNodeId];
  if (!fromNode || !toNode || toNode.ownerFactionId !== rawState.playerFactionId) {
    return { state: rawState, error: 'Konvoi hanya bisa dikirim ke wilayah milikmu.' };
  }

  const faction = rawState.factions[rawState.playerFactionId];
  const cost = { beras: 80, garam: 20 };
  if (!canAfford(faction.resources, cost)) {
    return { state: rawState, error: 'Butuh 80 Beras & 20 Garam untuk mengirim konvoi.' };
  }

  const route = planRoute(rawState, fromNodeId, toNodeId, CONVOY_TROOPS, rawState.playerFactionId);
  if (!isRoutePlan(route)) {
    return { state: rawState, error: `Rute konvoi terhalang: ${route.blockedReason}` };
  }
  const riverShare = riverShareOfRoute(rawState, route);
  const cargoMult = riverShare >= 0.5 ? 2 : 1;

  const state = {
    ...rawState,
    factions: {
      ...rawState.factions,
      [rawState.playerFactionId]: {
        ...faction,
        resources: { ...faction.resources },
        contributionPoints: faction.contributionPoints + 25,
      },
    },
    movingForces: [
      ...rawState.movingForces,
      {
        id: nextId('convoy'),
        kind: 'convoy' as const,
        factionId: rawState.playerFactionId,
        commanderId: null,
        fromNodeId,
        toNodeId,
        path: route.path,
        currentSegmentIndex: 0,
        segmentProgress: 0,
        troops: { ...CONVOY_TROOPS },
        cargo: { beras: 80 * cargoMult, garam: 20 * cargoMult },
        morale: 95,
        supplyStatus: fromNode.supplyStatus,
        mission: 'convoy' as const,
      },
    ],
  };
  spendResources(state.factions[rawState.playerFactionId].resources, cost);
  addNotification(
    state,
    cargoMult > 1
      ? `Konvoi lewat jalur sungai menuju ${toNode.name}: muatan 2x (${80 * cargoMult} Beras, ${20 * cargoMult} Garam), ETA ~${route.totalHours.toFixed(1)} jam.`
      : `Konvoi logistik dikirim menuju ${toNode.name} (ETA ~${route.totalHours.toFixed(1)} jam, +25 poin kontribusi).`,
    'success',
  );
  return { state };
}

export function stabilizeNode(
  rawState: GameState,
  nodeId: string,
): { state: GameState; error?: string } {
  const node = rawState.nodes[nodeId];
  if (!node || node.ownerFactionId !== rawState.playerFactionId) {
    return { state: rawState, error: 'Bukan wilayah milikmu.' };
  }
  const faction = rawState.factions[rawState.playerFactionId];
  const cost = { beras: 100, emas: 45 };
  if (!canAfford(faction.resources, cost)) {
    return { state: rawState, error: 'Butuh 100 Beras & 45 Emas untuk stabilisasi konsolidasi.' };
  }

  const state = {
    ...rawState,
    nodes: {
      ...rawState.nodes,
      [nodeId]: {
        ...node,
        consolidationHoursLeft: Math.max(0, node.consolidationHoursLeft - 24),
        rebellionRisk: Math.max(0, node.rebellionRisk - 25),
        morale: Math.min(100, node.morale + 15),
      },
    },
    factions: {
      ...rawState.factions,
      [rawState.playerFactionId]: {
        ...faction,
        resources: { ...faction.resources },
        contributionPoints: faction.contributionPoints + 20,
      },
    },
  };
  spendResources(state.factions[rawState.playerFactionId].resources, cost);
  addNotification(state, `Konsolidasi di ${node.name} dipercepat (-24 jam & moral pulih)!`, 'success');
  return { state };
}

export interface FactionTierUpStatus {
  currentTier: FactionTier;
  nextTier: FactionTier | null;
  ownedNodes: number;
  minNodes: number;
  nodesReady: boolean;
  cost: Partial<ResourcePool>;
  resourcesReady: boolean;
  homeVillageStatus: VillageTierUpStatus | null;
  interiorRequired: boolean;
  interiorReady: boolean;
  canUpgrade: boolean;
  unmetReasons: string[];
}

export function getFactionTierUpStatus(state: GameState): FactionTierUpStatus {
  const f = state.factions[state.playerFactionId];
  const req = TIER_REQUIREMENTS[f.tier];
  const owned = getFactionNodes(state, f.id);
  const nodesReady = owned.length >= req.minNodes;
  const resourcesReady = canAfford(f.resources, req.cost);

  const homeVillage = state.nodeVillages?.[state.playerVillage.homeNodeId];
  const interiorRequired = req.next === 'kadipaten' || req.next === 'kerajaan';

  let homeVillageStatus: VillageTierUpStatus | null = null;
  let interiorReady = true;

  if (homeVillage && interiorRequired) {
    const targetRequiredTier: VillageTier = req.next === 'kadipaten' ? 'desa' : 'kadipaten';
    // Check interior completion for the tier being graduated from (even if home village already advanced)
    const syntheticCheckVillage: NodeVillageData = {
      ...homeVillage,
      tier:
        VILLAGE_TIER_ORDER[normalizeVillageTier(homeVillage.tier)] >
        VILLAGE_TIER_ORDER[targetRequiredTier]
          ? targetRequiredTier
          : normalizeVillageTier(homeVillage.tier),
    };
    homeVillageStatus = getVillageTierUpStatus(syntheticCheckVillage);
    interiorReady = homeVillageStatus.interiorFilled;
  }

  const unmetReasons: string[] = [];
  if (!req.next) {
    unmetReasons.push('Sudah mencapai tier tertinggi Kerajaan / Kesultanan.');
  } else {
    if (!nodesReady) {
      unmetReasons.push(
        `Butuh minimal ${req.minNodes} wilayah dikuasai (saat ini ${owned.length}/${req.minNodes}).`,
      );
    }
    if (interiorRequired && homeVillageStatus && !interiorReady) {
      const missingNames = homeVillageStatus.requirements
        .filter((r) => r.status !== 'built')
        .map((r) => r.name)
        .join(', ');
      unmetReasons.push(
        `Interior desa utama belum lengkap (${homeVillageStatus.builtCount}/${homeVillageStatus.totalCount}): belum selesai dibangun → ${missingNames}.`,
      );
    }
    if (!resourcesReady) {
      unmetReasons.push('Sumber daya fraksi belum mencukupi untuk naik tier.');
    }
  }

  return {
    currentTier: f.tier,
    nextTier: req.next,
    ownedNodes: owned.length,
    minNodes: req.minNodes,
    nodesReady,
    cost: req.cost,
    resourcesReady,
    homeVillageStatus,
    interiorRequired,
    interiorReady,
    canUpgrade: Boolean(req.next) && nodesReady && interiorReady && resourcesReady,
    unmetReasons,
  };
}

export function upgradeFactionTier(rawState: GameState): { state: GameState; error?: string } {
  const f = rawState.factions[rawState.playerFactionId];
  const req = TIER_REQUIREMENTS[f.tier];
  if (!req.next) return { state: rawState, error: 'Sudah mencapai tier tertinggi Kerajaan.' };

  const status = getFactionTierUpStatus(rawState);
  if (!status.canUpgrade) {
    return {
      state: rawState,
      error: status.unmetReasons[0] ?? 'Syarat naik tier belum terpenuhi.',
    };
  }

  const nextTier = req.next;
  const state = {
    ...rawState,
    factions: {
      ...rawState.factions,
      [f.id]: {
        ...f,
        tier: nextTier,
        resources: { ...f.resources },
        contributionPoints: f.contributionPoints + 60,
      },
    },
    prasasti: [...rawState.prasasti],
    notifications: [...rawState.notifications],
  };
  spendResources(state.factions[f.id].resources, req.cost);
  addPrasasti(
    state,
    'politik',
    `${FACTIONS_BY_ID[f.id].name} resmi naik tingkat menjadi ${TIER_REQUIREMENTS[nextTier].label}!`,
  );
  addNotification(state, `Naik Tier! Kini berstatus ${TIER_REQUIREMENTS[nextTier].label}.`, 'success');
  return { state };
}

export function submitProposal(
  rawState: GameState,
  payload: {
    type: ProposalType;
    targetFactionId?: string;
    casusBelli?: CasusBelli;
    taxValue?: number;
  },
): { state: GameState; error?: string } {
  const f = rawState.factions[rawState.playerFactionId];
  const def = FACTIONS_BY_ID[f.id];

  let title = '';
  let description = '';

  if (payload.type === 'declare_war') {
    if (!payload.targetFactionId) return { state: rawState, error: 'Pilih fraksi sasaran.' };
    const targetDef = FACTIONS_BY_ID[payload.targetFactionId];
    title = `Declare War: ${targetDef.name}`;
    description = `Pengesahan perang resmi dengan alasan ${CASUS_BELLI_LABELS[payload.casusBelli ?? 'ekspansi_mandala']}. Setelah lolos voting, lawan mendapat Ultimatum 3 jam.`;
  } else if (payload.type === 'gencatan_senjata') {
    if (!payload.targetFactionId) return { state: rawState, error: 'Pilih fraksi.' };
    const targetDef = FACTIONS_BY_ID[payload.targetFactionId];
    title = `Gencatan Senjata: ${targetDef.name}`;
    description = `Mengakhiri perang secara resmi dan mencatat kesepakatan damai di Prasasti.`;
  } else if (payload.type === 'pajak') {
    title = `Penyesuaian Pajak Wilayah (${payload.taxValue ?? 5}%)`;
    description = `Menetapkan tarif pajak wilayah antara 0% sampai 10% untuk kas bersama.`;
  } else if (payload.type === 'proyek_benteng') {
    title = 'Proyek Bersama: Perkuat Jalur Supply';
    description = 'Menstabilkan moral garnisun dan menjaga kesiapan logistik seluruh wilayah.';
  } else if (payload.type === 'candi_agung') {
    if (f.tier !== 'kerajaan') {
      return { state: rawState, error: 'Harus mencapai tier Kerajaan / Kesultanan dulu!' };
    }
    title = 'Mulai Proyek Endgame: Candi Agung';
    description = 'Membangun monumen Hegemoni Nusantara. Jika selesai, fraksimu memenangkan season!';
  }

  const prop: Proposal = {
    id: nextId('prop'),
    factionId: f.id,
    proposerName: f.council.adipati,
    type: payload.type,
    title,
    description,
    targetFactionId: payload.targetFactionId,
    casusBelli: payload.casusBelli,
    taxValue: payload.taxValue,
    votesFor: 6,
    votesAgainst: 2,
    playerVoted: 'for',
    hoursLeft: 2,
    status: 'voting',
  };

  const state: GameState = {
    ...rawState,
    proposals: [prop, ...rawState.proposals],
  };
  addNotification(state, `Proposal diajukan ke Balai Musyawarah ${def.name} (voting 2 jam).`, 'info');
  return { state };
}

export function castVote(
  rawState: GameState,
  proposalId: string,
  choice: 'for' | 'against',
): GameState {
  const state: GameState = {
    ...rawState,
    proposals: rawState.proposals.map((p) => ({ ...p })),
    wars: rawState.wars.map((w) => ({ ...w })),
    factions: { ...rawState.factions },
    nodes: { ...rawState.nodes },
    relations: { ...rawState.relations },
    prasasti: [...rawState.prasasti],
    notifications: [...rawState.notifications],
    stats: { ...rawState.stats, votesCast: rawState.stats.votesCast + 1 },
  };

  const prop = state.proposals.find((p) => p.id === proposalId);
  if (!prop || prop.status !== 'voting' || prop.playerVoted !== null) return rawState;

  prop.playerVoted = choice;
  if (choice === 'for') prop.votesFor += 5;
  else prop.votesAgainst += 5;

  // Instant finalize in solo playtest so players see immediate feedback
  resolveProposal(state, prop);
  syncQuests(state);
  return state;
}

export function respondUltimatum(
  rawState: GameState,
  warId: string,
  payTribute: boolean,
): GameState {
  const war = rawState.wars.find((w) => w.id === warId);
  if (!war) return rawState;

  const state = tickWorld(rawState, 0.001);
  if (payTribute) {
    const defFaction = state.factions[war.defenderId];
    const attFaction = state.factions[war.attackerId];
    const tribute = { beras: 120, rempah: 40, emas: 80 };
    spendResources(defFaction.resources, tribute);
    addResources(attFaction.resources, tribute);
    state.wars = state.wars.filter((w) => w.id !== warId);
    setRelation(state, war.attackerId, war.defenderId, 'nap');
    addPrasasti(
      state,
      'diplomasi',
      `${FACTIONS_BY_ID[war.defenderId].name} membayar upeti damai kepada ${FACTIONS_BY_ID[war.attackerId].name} selama Ultimatum.`,
    );
  } else {
    const w = state.wars.find((x) => x.id === warId);
    if (w) {
      w.status = 'aktif';
      w.ultimatumHoursLeft = 0;
      setRelation(state, w.attackerId, w.defenderId, 'perang');
      addPrasasti(
        state,
        'perang',
        `${FACTIONS_BY_ID[w.defenderId].name} menolak ultimatum! Perang resmi dimulai melawan ${FACTIONS_BY_ID[w.attackerId].name}.`,
      );
    }
  }
  return state;
}

export function chooseMandalaOutcome(
  rawState: GameState,
  mode: 'vassal' | 'annex',
): GameState {
  const choice = rawState.pendingMandalaChoice;
  if (!choice) return rawState;

  const state = {
    ...rawState,
    nodes: { ...rawState.nodes },
    vassals: { ...rawState.vassals },
    relations: { ...rawState.relations },
    wars: rawState.wars.filter(
      (w) =>
        !(
          (w.attackerId === choice.victorFactionId && w.defenderId === choice.defeatedFactionId) ||
          (w.defenderId === choice.victorFactionId && w.attackerId === choice.defeatedFactionId)
        ),
    ),
    pendingMandalaChoice: null,
    prasasti: [...rawState.prasasti],
    notifications: [...rawState.notifications],
  };

  const capNode = { ...state.nodes[choice.capturedNodeId] };
  const defeatedDef = FACTIONS_BY_ID[choice.defeatedFactionId];
  const victorDef = FACTIONS_BY_ID[choice.victorFactionId];

  if (mode === 'vassal') {
    // Return capital to defeated faction as Mandala vassal paying upeti
    capNode.ownerFactionId = choice.defeatedFactionId;
    capNode.consolidationHoursLeft = 24;
    capNode.garrison = { infanteri: 60, pemanah: 25, kavaleri: 10, meriam: 0, armada: 10 };
    state.nodes[capNode.id] = capNode;

    state.vassals[choice.defeatedFactionId] = {
      vassalFactionId: choice.defeatedFactionId,
      overlordFactionId: choice.victorFactionId,
      upetiRate: 0.15,
      startedDay: state.day,
    };
    setRelation(state, choice.victorFactionId, choice.defeatedFactionId, 'damai');
    addPrasasti(
      state,
      'vassal',
      `${defeatedDef.name} masuk ke lingkaran Mandala ${victorDef.name} sebagai Vassal! Membayar upeti berkala dan membuka jalur supply.`,
    );
    addNotification(
      state,
      `${defeatedDef.name} resmi menjadi Vassal Mandala! Jalur supply kini terhubung & upeti mengalir.`,
      'success',
    );
  } else {
    addPrasasti(
      state,
      'perang',
      `${victorDef.name} mengambil alih penuh ibukota ${capNode.name} milik ${defeatedDef.name}.`,
    );
    addNotification(state, `${capNode.name} dikuasai langsung (Konsolidasi 72 jam aktif).`, 'warn');
  }

  recomputeSupplyAndRates(state);
  syncQuests(state);
  return state;
}

export function advanceToNextSiegeWindow(rawState: GameState): GameState {
  let minutesToAdvance = 0;
  const currentTotalMinOfDay = rawState.hour * 60 + rawState.minute;
  const siegeStart = 19 * 60;
  if (currentTotalMinOfDay < siegeStart) {
    minutesToAdvance = siegeStart - currentTotalMinOfDay;
  } else {
    minutesToAdvance = 24 * 60 - currentTotalMinOfDay + siegeStart;
  }
  return tickWorld(rawState, Math.max(15, minutesToAdvance));
}

export function sendDisasterRelief(
  rawState: GameState,
  nodeId: string,
): { state: GameState; error?: string } {
  const node = rawState.nodes[nodeId];
  if (!node || node.ownerFactionId !== rawState.playerFactionId) {
    return { state: rawState, error: 'Bantuan darurat hanya untuk wilayah milikmu.' };
  }
  const idx = rawState.activeDisasters.findIndex((d) => d.nodeId === nodeId);
  if (idx === -1) {
    return { state: rawState, error: 'Tidak ada bencana aktif di wilayah ini.' };
  }
  const disaster = rawState.activeDisasters[idx];
  if (disaster.reliefApplied) {
    return { state: rawState, error: 'Bantuan darurat sudah dikirim ke wilayah ini.' };
  }

  const faction = rawState.factions[rawState.playerFactionId];
  const cost = { beras: 60, kayu: 40 };
  if (!canAfford(faction.resources, cost)) {
    return { state: rawState, error: 'Butuh 60 Beras & 40 Kayu Jati untuk bantuan darurat.' };
  }

  const updatedDisasters = rawState.activeDisasters.map((d, i) =>
    i === idx ? { ...d, hoursLeft: Math.max(1, d.hoursLeft * 0.5), reliefApplied: true } : d,
  );

  const state: GameState = {
    ...rawState,
    activeDisasters: updatedDisasters,
    nodes: {
      ...rawState.nodes,
      [nodeId]: {
        ...node,
        morale: Math.min(100, node.morale + 15),
        rebellionRisk: Math.max(0, node.rebellionRisk - 15),
      },
    },
    factions: {
      ...rawState.factions,
      [rawState.playerFactionId]: {
        ...faction,
        resources: { ...faction.resources },
        contributionPoints: faction.contributionPoints + 30,
      },
    },
  };
  spendResources(state.factions[rawState.playerFactionId].resources, cost);
  recomputeSupplyAndRates(state);
  addNotification(
    state,
    `Bantuan darurat tiba di ${node.name}! Durasi bencana dipangkas 50% (+30 poin kontribusi).`,
    'success',
  );
  return { state };
}

function syncHomeMacroFromVillage(
  state: GameState,
  placed: PlacedVillageBuilding[],
): void {
  const homeNode = state.nodes[state.playerVillage.homeNodeId];
  if (!homeNode || homeNode.ownerFactionId !== state.playerFactionId) return;

  const maxLvl = (t: VillageBuildingId) =>
    placed.reduce((mx, b) => (b.type === t ? Math.max(mx, b.level) : mx), 0);
  const homeDefenseScore = computeVillageLayoutStats(placed).baseDefenseScore;

  state.nodes[homeNode.id] = {
    ...homeNode,
    buildings: {
      sawah: Math.min(5, Math.max(homeNode.buildings.sawah, maxLvl('sawah'))),
      lumbung: Math.min(5, Math.max(homeNode.buildings.lumbung, maxLvl('lumbung'))),
      barak: Math.min(5, Math.max(homeNode.buildings.barak, maxLvl('barak'))),
      benteng: Math.min(
        5,
        Math.max(
          homeNode.buildings.benteng,
          maxLvl('benteng') + (homeDefenseScore >= 40 ? 1 : 0),
        ),
      ),
      pelabuhan: Math.min(5, Math.max(homeNode.buildings.pelabuhan, maxLvl('pelabuhan'))),
    },
  };
}

export function placeVillageBuilding(
  rawState: GameState,
  type: VillageBuildingId,
  gx: number,
  gy: number,
  nodeId?: string,
): { state: GameState; uid?: string; error?: string } {
  const meta = VILLAGE_BUILDING_META[type];
  if (!meta) return { state: rawState, error: 'Jenis bangunan tidak dikenal.' };

  const targetNodeId = nodeId ?? rawState.playerVillage.homeNodeId;
  const isHomeNode = targetNodeId === rawState.playerVillage.homeNodeId;
  const { state: baseState, village } = getOrCreateNodeVillage(rawState, targetNodeId);
  if (!village) {
    return { state: rawState, error: 'Wilayah ini bukan milik fraksimu.' };
  }

  const placed = village.placedBuildings;
  const balaiLvl = getVillageBalaiLevel(village);
  const currentTier = normalizeVillageTier(village.tier);

  if (
    meta.unlockBalaiLevel > balaiLvl ||
    VILLAGE_TIER_ORDER[meta.unlockTier] > VILLAGE_TIER_ORDER[currentTier]
  ) {
    return {
      state: rawState,
      error: `${meta.name} masih terkunci! Upgrade Balai Agung ke Lv.${meta.unlockBalaiLevel} (Tier ${VILLAGE_TIER_LABELS[meta.unlockTier]}) terlebih dahulu.`,
    };
  }

  const maxSlots = getVillageBuilderSlotCount(currentTier);
  const usedSlots = village.activeConstructions.length;
  if (usedSlots >= maxSlots) {
    return {
      state: rawState,
      error: `Semua slot tukang sedang sibuk (${usedSlots}/${maxSlots}). Tunggu salah satu pembangunan selesai atau naikkan tier desa untuk menambah tukang.`,
    };
  }

  const currentCount = placed.filter((b) => b.type === type).length;
  const limit = meta.maxCount(balaiLvl);
  if (currentCount >= limit) {
    return {
      state: rawState,
      error: `Batas ${meta.name} saat ini ${limit} unit. Upgrade Balai Agung untuk menambah batas bangunan!`,
    };
  }

  const issue = getVillagePlacementIssue(placed, type, gx, gy, meta.size, undefined, village.tileRows);
  if (issue) {
    return { state: rawState, error: issue };
  }

  const faction = baseState.factions[baseState.playerFactionId];
  const def = FACTIONS_BY_ID[baseState.playerFactionId];
  const cost: Partial<ResourcePool> = {};
  for (const [k, v] of Object.entries(meta.baseCost)) {
    if (!v) continue;
    cost[k as keyof ResourcePool] =
      type === 'pelabuhan' && k === 'kayu' ? Math.round(v * def.modifiers.shipCostMult) : v;
  }

  if (!canAfford(faction.resources, cost)) {
    return { state: rawState, error: `Resource belum cukup untuk membangun ${meta.name}.` };
  }

  const uid = nextId(`vb_${type}`);
  const buildDuration = getBuildingBuildMinutes(type, 1);
  const newPlaced: PlacedVillageBuilding[] = [
    ...placed.map((b) => ({ ...b })),
    { uid, type, gx, gy, size: meta.size, level: 0, pendingHarvest: 0 },
  ];
  const newConstruction: ActiveConstruction = {
    id: nextId('cons'),
    kind: 'build',
    buildingUid: uid,
    buildingType: type,
    targetLevel: 1,
    remainingGameMinutes: buildDuration,
    totalGameMinutes: buildDuration,
  };
  const newConstructions = [...village.activeConstructions.map((c) => ({ ...c })), newConstruction];

  const state: GameState = {
    ...baseState,
    nodes: { ...baseState.nodes },
    playerVillage: isHomeNode
      ? {
          ...baseState.playerVillage,
          placedBuildings: newPlaced.map((b) => ({ ...b })),
        }
      : baseState.playerVillage,
    nodeVillages: {
      ...baseState.nodeVillages,
      [targetNodeId]: {
        ...village,
        placedBuildings: newPlaced,
        activeConstructions: newConstructions,
      },
    },
    factions: {
      ...baseState.factions,
      [baseState.playerFactionId]: {
        ...faction,
        resources: { ...faction.resources },
      },
    },
  };

  spendResources(state.factions[baseState.playerFactionId].resources, cost);
  addNotification(
    state,
    `🔨 Pembangunan ${meta.name} dimulai (${formatBuildDuration(buildDuration)}). Slot tukang: ${newConstructions.length}/${maxSlots}.`,
    'info',
  );
  return { state, uid };
}

export function moveVillageBuilding(
  rawState: GameState,
  uid: string,
  gx: number,
  gy: number,
  nodeId?: string,
): { state: GameState; error?: string } {
  const targetNodeId = nodeId ?? rawState.playerVillage.homeNodeId;
  const isHomeNode = targetNodeId === rawState.playerVillage.homeNodeId;
  const { state: baseState, village } = getOrCreateNodeVillage(rawState, targetNodeId);
  if (!village) {
    return { state: rawState, error: 'Wilayah ini bukan milik fraksimu.' };
  }

  const placed = village.placedBuildings;
  const target = placed.find((b) => b.uid === uid);
  if (!target) return { state: rawState, error: 'Bangunan tidak ditemukan.' };
  if (village.activeConstructions.some((c) => c.buildingUid === uid)) {
    return { state: rawState, error: 'Bangunan yang sedang dikerjakan tukang tidak dapat dipindahkan.' };
  }

  const moveIssue = getVillagePlacementIssue(placed, target.type, gx, gy, target.size, uid, village.tileRows);
  if (moveIssue) {
    return { state: rawState, error: moveIssue };
  }

  const newPlaced = placed.map((b) => (b.uid === uid ? { ...b, gx, gy } : { ...b }));
  const statsLayout = computeVillageLayoutStats(newPlaced);

  const state: GameState = {
    ...baseState,
    nodes: isHomeNode ? { ...baseState.nodes } : baseState.nodes,
    playerVillage: isHomeNode
      ? {
          ...baseState.playerVillage,
          placedBuildings: newPlaced.map((b) => ({ ...b })),
          baseDefenseScore: statsLayout.baseDefenseScore,
          adjacencyBonusPct: statsLayout.adjacencyBonusPct,
        }
      : baseState.playerVillage,
    nodeVillages: {
      ...baseState.nodeVillages,
      [targetNodeId]: {
        ...village,
        placedBuildings: newPlaced,
      },
    },
  };
  if (isHomeNode) {
    syncHomeMacroFromVillage(state, newPlaced);
    recomputeSupplyAndRates(state);
  }
  addNotification(
    state,
    `${VILLAGE_BUILDING_META[target.type].name} dipindahkan! (Pertahanan: ${statsLayout.baseDefenseScore}, Sinergi: +${statsLayout.adjacencyBonusPct}%)`,
    'info',
  );
  return { state };
}

export function demolishVillageBuilding(
  rawState: GameState,
  uid: string,
  nodeId?: string,
): { state: GameState; error?: string } {
  const targetNodeId = nodeId ?? rawState.playerVillage.homeNodeId;
  const isHomeNode = targetNodeId === rawState.playerVillage.homeNodeId;
  const { state: baseState, village } = getOrCreateNodeVillage(rawState, targetNodeId);
  if (!village) {
    return { state: rawState, error: 'Wilayah ini bukan milik fraksimu.' };
  }

  const placed = village.placedBuildings;
  const target = placed.find((b) => b.uid === uid);
  if (!target) return { state: rawState, error: 'Bangunan tidak ditemukan.' };
  if (target.type === 'pendopo') {
    return { state: rawState, error: 'Balai Agung tidak dapat dibongkar.' };
  }
  if (village.activeConstructions.some((c) => c.buildingUid === uid)) {
    return { state: rawState, error: 'Bangunan yang sedang dikerjakan tukang tidak dapat dibongkar.' };
  }

  const meta = VILLAGE_BUILDING_META[target.type];
  const refund: Partial<ResourcePool> = {};
  for (const [k, v] of Object.entries(meta.baseCost)) {
    if (v) refund[k as keyof ResourcePool] = Math.round(v * 0.5);
  }

  const newPlaced = placed.filter((b) => b.uid !== uid).map((b) => ({ ...b }));
  const statsLayout = computeVillageLayoutStats(newPlaced);
  const faction = baseState.factions[baseState.playerFactionId];
  const newRes = { ...faction.resources };
  addResources(newRes, refund);

  const state: GameState = {
    ...baseState,
    playerVillage: isHomeNode
      ? {
          ...baseState.playerVillage,
          placedBuildings: newPlaced.map((b) => ({ ...b })),
          baseDefenseScore: statsLayout.baseDefenseScore,
          adjacencyBonusPct: statsLayout.adjacencyBonusPct,
        }
      : baseState.playerVillage,
    nodeVillages: {
      ...baseState.nodeVillages,
      [targetNodeId]: {
        ...village,
        placedBuildings: newPlaced,
      },
    },
    factions: {
      ...baseState.factions,
      [baseState.playerFactionId]: {
        ...faction,
        resources: newRes,
      },
    },
  };
  if (isHomeNode) {
    recomputeSupplyAndRates(state);
  }
  addNotification(state, `${meta.name} dibongkar (50% bahan dikembalikan).`, 'info');
  return { state };
}

export function upgradePlacedBuilding(
  rawState: GameState,
  uid: string,
  nodeId?: string,
): { state: GameState; error?: string } {
  const targetNodeId = nodeId ?? rawState.playerVillage.homeNodeId;
  const { state: baseState, village } = getOrCreateNodeVillage(rawState, targetNodeId);
  if (!village) {
    return { state: rawState, error: 'Wilayah ini bukan milik fraksimu.' };
  }

  const placed = village.placedBuildings;
  const bState = placed.find((b) => b.uid === uid);
  if (!bState) return { state: rawState, error: 'Bangunan tidak ditemukan.' };
  const meta = VILLAGE_BUILDING_META[bState.type];

  const check = getBuildingUpgradeCheck(baseState, village, bState);
  if (!check.canUpgrade) {
    return { state: rawState, error: check.reason ?? 'Upgrade tidak dapat dimulai.' };
  }

  const faction = baseState.factions[baseState.playerFactionId];
  const newLevel = bState.level + 1;
  const currentTier = normalizeVillageTier(village.tier);
  const maxSlots = getVillageBuilderSlotCount(currentTier);

  const newConstruction: ActiveConstruction = {
    id: nextId('cons'),
    kind: 'upgrade',
    buildingUid: uid,
    buildingType: bState.type,
    targetLevel: newLevel,
    remainingGameMinutes: check.durationMinutes,
    totalGameMinutes: check.durationMinutes,
  };
  const newConstructions = [...village.activeConstructions.map((c) => ({ ...c })), newConstruction];

  const state: GameState = {
    ...baseState,
    nodeVillages: {
      ...baseState.nodeVillages,
      [targetNodeId]: {
        ...village,
        activeConstructions: newConstructions,
      },
    },
    factions: {
      ...baseState.factions,
      [baseState.playerFactionId]: {
        ...faction,
        resources: { ...faction.resources },
      },
    },
  };

  spendResources(state.factions[baseState.playerFactionId].resources, check.cost);
  const tierSuffix =
    check.isTierUp && check.nextTier ? ` → Tier ${VILLAGE_TIER_LABELS[check.nextTier]}` : '';
  addNotification(
    state,
    `🔨 Peningkatan ${meta.name} ke Lv.${newLevel}${tierSuffix} dimulai (${formatBuildDuration(check.durationMinutes)}). Slot tukang: ${newConstructions.length}/${maxSlots}.`,
    'info',
  );
  return { state };
}

export function harvestPlacedBuilding(
  rawState: GameState,
  uid: string,
  nodeId?: string,
): GameState {
  const targetNodeId = nodeId ?? rawState.playerVillage.homeNodeId;
  const village = rawState.nodeVillages?.[targetNodeId];
  if (!village) return rawState;

  const bState = village.placedBuildings.find((b) => b.uid === uid);
  if (!bState) return rawState;
  const meta = VILLAGE_BUILDING_META[bState.type];
  if (!meta.harvestResource || bState.pendingHarvest < 1) return rawState;

  const amount = Math.floor(bState.pendingHarvest);
  const faction = rawState.factions[rawState.playerFactionId];
  const newResources = { ...faction.resources };
  newResources[meta.harvestResource] += amount;
  if (bState.type === 'pasar') {
    newResources.rempah += Math.floor(amount * 0.35);
  }

  const nextState: GameState = {
    ...rawState,
    nodeVillages: {
      ...rawState.nodeVillages,
      [targetNodeId]: {
        ...village,
        placedBuildings: village.placedBuildings.map((b) =>
          b.uid === uid ? { ...b, pendingHarvest: b.pendingHarvest - amount } : { ...b },
        ),
      },
    },
    factions: {
      ...rawState.factions,
      [rawState.playerFactionId]: {
        ...faction,
        resources: newResources,
      },
    },
    stats: {
      ...rawState.stats,
      harvests: rawState.stats.harvests + 1,
    },
  };
  syncQuests(nextState);
  return nextState;
}

export function harvestAllVillage(rawState: GameState, nodeId?: string): GameState {
  const targetNodeId = nodeId ?? rawState.playerVillage.homeNodeId;
  const village = rawState.nodeVillages?.[targetNodeId];
  if (!village) return rawState;

  let state = rawState;
  for (const b of village.placedBuildings) {
    state = harvestPlacedBuilding(state, b.uid, targetNodeId);
  }
  syncQuests(state);
  addNotification(state, 'Semua hasil panen & produksi desa telah disimpan ke lumbung!', 'success');
  return state;
}

export function donateSupplyToFaction(rawState: GameState): { state: GameState; error?: string } {
  const faction = rawState.factions[rawState.playerFactionId];
  const cost = { beras: 100, kayu: 40 };
  if (!canAfford(faction.resources, cost)) {
    return { state: rawState, error: 'Butuh 100 Beras & 40 Kayu Jati untuk menyumbang supply ke fraksi.' };
  }

  const homeNode = rawState.nodes[rawState.playerVillage.homeNodeId];
  const updatedNodes = { ...rawState.nodes };
  if (homeNode && homeNode.ownerFactionId === rawState.playerFactionId) {
    updatedNodes[homeNode.id] = {
      ...homeNode,
      morale: Math.min(100, homeNode.morale + 10),
    };
  }

  const newPts = faction.contributionPoints + 65;
  const nextRole: PlayerRoleInFaction =
    newPts >= 500
      ? 'Adipati'
      : newPts >= 350
        ? 'Syahbandar'
        : newPts >= 200
          ? 'Kepala Desa'
          : 'Kepala Dusun';

  const state: GameState = {
    ...rawState,
    nodes: updatedNodes,
    playerVillage: {
      ...rawState.playerVillage,
      role: nextRole,
      totalDonatedBeras: rawState.playerVillage.totalDonatedBeras + 100,
    },
    factions: {
      ...rawState.factions,
      [rawState.playerFactionId]: {
        ...faction,
        resources: { ...faction.resources },
        contributionPoints: newPts,
        council: {
          ...faction.council,
          adipati: nextRole === 'Adipati' ? 'Kamu (Adipati)' : faction.council.adipati,
        },
      },
    },
  };

  spendResources(state.factions[rawState.playerFactionId].resources, cost);
  recomputeSupplyAndRates(state);
  syncQuests(state);
  addNotification(
    state,
    `Konvoi supply dari desamu diterima fraksi! +65 Poin Kontribusi (Jabatan: ${nextRole}).`,
    'success',
  );
  return { state };
}

export function claimQuestReward(
  rawState: GameState,
  questId: string,
): { state: GameState; error?: string } {
  const q = rawState.quests.find((item) => item.id === questId);
  if (!q) return { state: rawState, error: 'Misi tidak ditemukan.' };
  if (!q.completed) return { state: rawState, error: 'Misi belum selesai.' };
  if (q.claimed) return { state: rawState, error: 'Hadiah misi sudah diklaim.' };

  const faction = rawState.factions[rawState.playerFactionId];
  const newResources = { ...faction.resources };
  addResources(newResources, q.reward);

  const newPts = faction.contributionPoints + q.rewardContribution;
  const nextRole: PlayerRoleInFaction =
    newPts >= 500
      ? 'Adipati'
      : newPts >= 350
        ? 'Syahbandar'
        : newPts >= 200
          ? 'Kepala Desa'
          : 'Kepala Dusun';

  const state: GameState = {
    ...rawState,
    quests: rawState.quests.map((item) =>
      item.id === questId ? { ...item, claimed: true } : item,
    ),
    playerVillage: {
      ...rawState.playerVillage,
      role: nextRole,
    },
    factions: {
      ...rawState.factions,
      [rawState.playerFactionId]: {
        ...faction,
        resources: newResources,
        contributionPoints: newPts,
      },
    },
  };
  recomputeSupplyAndRates(state);
  addNotification(state, `Hadiah Misi "${q.title}" diklaim! (+${q.rewardContribution} Kontribusi)`, 'success');
  return { state };
}

export function tradeMarketResource(
  rawState: GameState,
  tradeType: MarketTradeType,
  nodeId?: string,
): { state: GameState; error?: string } {
  const targetNodeId = nodeId ?? rawState.playerVillage.homeNodeId;
  const placed = rawState.nodeVillages?.[targetNodeId]?.placedBuildings ?? [];
  const pasarLvl = placed.reduce(
    (mx, b) => (b.type === 'pasar' ? Math.max(mx, b.level) : mx),
    0,
  );
  if (pasarLvl < 1) {
    return { state: rawState, error: 'Bangun Pasar Desa (Lv.1) terlebih dahulu untuk berdagang.' };
  }

  const faction = rawState.factions[rawState.playerFactionId];
  const newRes = { ...faction.resources };
  let msg = '';

  if (tradeType === 'sell_rempah') {
    if (newRes.rempah < 30) return { state: rawState, error: 'Butuh minimal 30 Rempah.' };
    newRes.rempah -= 30;
    const goldGain = 75 + (pasarLvl - 1) * 10;
    newRes.emas += goldGain;
    msg = `30 Rempah terjual di Pasar Desa → +${goldGain} Emas.`;
  } else if (tradeType === 'buy_beras') {
    if (newRes.emas < 50) return { state: rawState, error: 'Butuh 50 Emas untuk membeli Beras.' };
    newRes.emas -= 50;
    const riceGain = 120 + (pasarLvl - 1) * 15;
    newRes.beras += riceGain;
    msg = `Membeli ${riceGain} Beras seharga 50 Emas.`;
  } else {
    if (newRes.emas < 50) return { state: rawState, error: 'Butuh 50 Emas untuk membeli Kayu Jati.' };
    newRes.emas -= 50;
    const woodGain = 100 + (pasarLvl - 1) * 15;
    newRes.kayu += woodGain;
    msg = `Membeli ${woodGain} Kayu Jati seharga 50 Emas.`;
  }

  const state: GameState = {
    ...rawState,
    factions: {
      ...rawState.factions,
      [rawState.playerFactionId]: {
        ...faction,
        resources: newRes,
      },
    },
  };
  addNotification(state, msg, 'success');
  return { state };
}

export function computeSendComposition(node: MapNode, ratio: number): ArmyComposition {
  return {
    infanteri: Math.floor(node.garrison.infanteri * ratio),
    pemanah: Math.floor(node.garrison.pemanah * ratio),
    kavaleri: Math.floor(node.garrison.kavaleri * ratio),
    meriam: Math.floor(node.garrison.meriam * ratio),
    armada: Math.floor(node.garrison.armada * ratio),
  };
}

export type BattleOdds = 'Unggul' | 'Seimbang' | 'Berisiko';

export interface BattlePreview {
  fromNodeId: string;
  toNodeId: string;
  send: ArmyComposition;
  sendCount: number;
  route: RoutePlan | null;
  blockedReason?: string;
  attackerLines: BattleModLine[];
  defenderLines: BattleModLine[];
  attPower: number;
  defPower: number;
  odds: BattleOdds;
  etaHours: number;
}

/** Full pre-battle preview: route/ETA + every modifier (terrain & non-terrain) for both sides. */
export function previewBattle(
  state: GameState,
  fromNodeId: string,
  toNodeId: string,
  ratio: number,
): BattlePreview | null {
  const fromNode = state.nodes[fromNodeId];
  const toNode = state.nodes[toNodeId];
  if (!fromNode || !toNode) return null;

  const send = computeSendComposition(fromNode, ratio);
  const routeRes = planRoute(state, fromNodeId, toNodeId, send, state.playerFactionId);
  const route = isRoutePlan(routeRes) ? routeRes : null;
  const lastEdge =
    route && route.path.length >= 2
      ? findEdgeBetween(state, route.path[route.path.length - 2], route.path[route.path.length - 1])
      : null;

  const ctx = getBattleTerrainContext(state, toNode, lastEdge, send, toNode.garrison);
  const attackerLines = ctx.lines.filter((l) => l.side === 'attacker');
  const defenderLines = ctx.lines.filter((l) => l.side === 'defender');

  let attPower = computeArmyPowerTerrain(send, state.playerFactionId, ctx.attClass) * ctx.attGlobal;
  if (fromNode.supplyStatus === 'terancam') {
    attPower *= 0.85;
    attackerLines.push({ side: 'attacker', label: 'Supply terancam', pct: -15, terrain: false });
  } else if (fromNode.supplyStatus === 'terputus') {
    attPower *= 0.6;
    attackerLines.push({ side: 'attacker', label: 'Supply terputus', pct: -40, terrain: false });
  }
  const moraleMult = Math.max(0.4, fromNode.morale / 100);
  attPower *= moraleMult;
  if (moraleMult < 1) {
    attackerLines.push({
      side: 'attacker',
      label: `Moral ${Math.round(fromNode.morale)}%`,
      pct: Math.round((moraleMult - 1) * 100),
      terrain: false,
    });
  }
  const attDef = FACTIONS_BY_ID[state.playerFactionId];
  if (attDef) {
    attPower *= 1 + attDef.commander.combatBonus;
    attackerLines.push({
      side: 'attacker',
      label: `Panglima ${attDef.commander.name}`,
      pct: Math.round(attDef.commander.combatBonus * 100),
      terrain: false,
    });
  }

  const defenderDef = toNode.ownerFactionId ? FACTIONS_BY_ID[toNode.ownerFactionId] : undefined;
  let defPower = computeArmyPowerTerrain(toNode.garrison, toNode.ownerFactionId, ctx.defClass) * ctx.defGlobal;
  if (toNode.buildings.benteng > 0) {
    defenderLines.push({
      side: 'defender',
      label: `Benteng Lv.${toNode.buildings.benteng}`,
      pct: toNode.buildings.benteng * 25,
      terrain: false,
    });
  }
  if (toNode.isCapital) {
    defenderLines.push({ side: 'defender', label: 'Balai Ibukota', pct: 20, terrain: false });
  }
  const fortBonus = 1 + toNode.buildings.benteng * 0.25 + (toNode.isCapital ? 0.2 : 0);
  const defMod = defenderDef ? defenderDef.modifiers.defenseBonus : 1;
  if (defMod !== 1) {
    defenderLines.push({
      side: 'defender',
      label: `Doktrin ${defenderDef?.name}`,
      pct: Math.round((defMod - 1) * 100),
      terrain: false,
    });
  }
  const defSupplyMult =
    toNode.supplyStatus === 'aman' ? 1 : toNode.supplyStatus === 'terancam' ? 0.8 : 0.55;
  if (toNode.ownerFactionId && defSupplyMult < 1) {
    defenderLines.push({
      side: 'defender',
      label: `Supply ${toNode.supplyStatus}`,
      pct: Math.round((defSupplyMult - 1) * 100),
      terrain: false,
    });
  }
  defPower *= fortBonus * defMod * (toNode.ownerFactionId ? defSupplyMult : 1) * Math.max(0.45, toNode.morale / 100);

  const ratioPow = attPower / Math.max(1, defPower);
  const odds: BattleOdds = ratioPow >= 1.25 ? 'Unggul' : ratioPow >= 0.85 ? 'Seimbang' : 'Berisiko';

  return {
    fromNodeId,
    toNodeId,
    send,
    sendCount: totalTroops(send),
    route,
    blockedReason: isRoutePlan(routeRes) ? undefined : routeRes.blockedReason,
    attackerLines,
    defenderLines,
    attPower: Math.round(attPower),
    defPower: Math.round(defPower),
    odds,
    etaHours: route ? Math.round(route.totalHours * 10) / 10 : Infinity,
  };
}

/** Pick the owned node with the fastest passable route to a target. */
export function findBestAttackSource(
  state: GameState,
  targetNodeId: string,
  ratio: number,
): { fromNodeId: string; hours: number } | null {
  const owned = getFactionNodes(state, state.playerFactionId).filter(
    (n) => n.id !== targetNodeId && totalTroops(n.garrison) >= 15,
  );
  let best: { fromNodeId: string; hours: number } | null = null;
  for (const n of owned) {
    const send = computeSendComposition(n, ratio);
    if (totalTroops(send) < 10) continue;
    const r = planRoute(state, n.id, targetNodeId, send, state.playerFactionId);
    if (isRoutePlan(r) && (!best || r.totalHours < best.hours)) {
      best = { fromNodeId: n.id, hours: r.totalHours };
    }
  }
  if (!best && owned.length > 0) {
    // fall back to the closest node even if blocked, so the preview can explain why
    return { fromNodeId: owned[0].id, hours: Infinity };
  }
  return best;
}

const BRIDGE_COST: Partial<ResourcePool> = { kayu: 90, besi: 30, emas: 50 };
const BRIDGE_DESTROY_COST: Partial<ResourcePool> = { emas: 20 };
const MOUNTAIN_PASS_COST: Partial<ResourcePool> = { kayu: 120, besi: 60, emas: 90 };
export const TERRAIN_WORK_COSTS = {
  bridge: BRIDGE_COST,
  destroyBridge: BRIDGE_DESTROY_COST,
  mountainPass: MOUNTAIN_PASS_COST,
};

function playerTouchesEdge(state: GameState, edge: MapEdge): boolean {
  return (
    state.nodes[edge.from]?.ownerFactionId === state.playerFactionId ||
    state.nodes[edge.to]?.ownerFactionId === state.playerFactionId
  );
}

export function buildBridge(rawState: GameState, edgeId: string): { state: GameState; error?: string } {
  const edge = rawState.edges.find((e) => e.id === edgeId);
  if (!edge || !edge.riverCrossing) return { state: rawState, error: 'Tidak ada penyeberangan sungai di jalur ini.' };
  if (edge.bridge) return { state: rawState, error: 'Jembatan sudah berdiri.' };
  if (!playerTouchesEdge(rawState, edge)) {
    return { state: rawState, error: 'Jembatan hanya bisa dibangun dari wilayah milikmu.' };
  }
  const faction = rawState.factions[rawState.playerFactionId];
  if (!canAfford(faction.resources, BRIDGE_COST)) {
    return { state: rawState, error: 'Butuh 90 Kayu, 30 Besi & 50 Emas untuk membangun jembatan.' };
  }
  const state: GameState = {
    ...rawState,
    edges: rawState.edges.map((e) => (e.id === edgeId ? { ...e, bridge: true } : e)),
    factions: {
      ...rawState.factions,
      [rawState.playerFactionId]: {
        ...faction,
        resources: { ...faction.resources },
        contributionPoints: faction.contributionPoints + 20,
      },
    },
  };
  spendResources(state.factions[rawState.playerFactionId].resources, BRIDGE_COST);
  const a = state.nodes[edge.from].name.split(' (')[0];
  const b = state.nodes[edge.to].name.split(' (')[0];
  addPrasasti(state, 'politik', `Jembatan baru berdiri di sungai antara ${a} dan ${b}.`);
  addNotification(state, `🌉 Jembatan ${a} ↔ ${b} selesai! Penyeberangan normal & tanpa penalti serangan.`, 'success');
  return { state };
}

export function destroyBridge(rawState: GameState, edgeId: string): { state: GameState; error?: string } {
  const edge = rawState.edges.find((e) => e.id === edgeId);
  if (!edge || !edge.bridge) return { state: rawState, error: 'Tidak ada jembatan di jalur ini.' };
  if (!playerTouchesEdge(rawState, edge)) {
    return { state: rawState, error: 'Pasukanmu harus menguasai salah satu tepi sungai.' };
  }
  const faction = rawState.factions[rawState.playerFactionId];
  if (!canAfford(faction.resources, BRIDGE_DESTROY_COST)) {
    return { state: rawState, error: 'Butuh 20 Emas untuk membongkar jembatan.' };
  }
  const state: GameState = {
    ...rawState,
    edges: rawState.edges.map((e) => (e.id === edgeId ? { ...e, bridge: false } : e)),
    factions: {
      ...rawState.factions,
      [rawState.playerFactionId]: { ...faction, resources: { ...faction.resources } },
    },
  };
  spendResources(state.factions[rawState.playerFactionId].resources, BRIDGE_DESTROY_COST);
  const a = state.nodes[edge.from].name.split(' (')[0];
  const b = state.nodes[edge.to].name.split(' (')[0];
  addPrasasti(state, 'perang', `Jembatan antara ${a} dan ${b} dihancurkan untuk menahan musuh.`);
  addNotification(state, `💥 Jembatan ${a} ↔ ${b} dihancurkan: musuh kini menyeberang 3x lebih lama & -30% serangan.`, 'warn');
  return { state };
}

export function buildMountainPass(rawState: GameState, nodeId: string): { state: GameState; error?: string } {
  const node = rawState.nodes[nodeId];
  if (!node || node.ownerFactionId !== rawState.playerFactionId) {
    return { state: rawState, error: 'Wilayah ini bukan milikmu.' };
  }
  if (node.terrain !== 'pegunungan') return { state: rawState, error: 'Celah gunung hanya untuk Pegunungan.' };
  if (node.mountainPass) return { state: rawState, error: 'Celah/Jalan Gunung sudah ada.' };
  const faction = rawState.factions[rawState.playerFactionId];
  if (!canAfford(faction.resources, MOUNTAIN_PASS_COST)) {
    return { state: rawState, error: 'Butuh 120 Kayu, 60 Besi & 90 Emas untuk membuka Jalan Gunung.' };
  }
  const state: GameState = {
    ...rawState,
    nodes: { ...rawState.nodes, [nodeId]: { ...node, mountainPass: true } },
    factions: {
      ...rawState.factions,
      [rawState.playerFactionId]: {
        ...faction,
        resources: { ...faction.resources },
        contributionPoints: faction.contributionPoints + 25,
      },
    },
  };
  spendResources(state.factions[rawState.playerFactionId].resources, MOUNTAIN_PASS_COST);
  addNotification(
    state,
    `⛰️ Jalan Gunung di ${node.name} dibuka: pergerakan hanya -10% & meriam kini bisa lewat.`,
    'success',
  );
  return { state };
}

const SAVE_STORAGE_KEY = 'mandala_save_v3';

export function saveGameState(state: GameState): void {
  try {
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage limits
  }
}

export function loadSavedGameState(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GameState>;
    const anyNode = parsed?.nodes ? Object.values(parsed.nodes)[0] : undefined;
    const hasLegacyPlaced = Array.isArray(parsed?.playerVillage?.placedBuildings);
    const hasNodeVillages = Boolean(parsed?.nodeVillages && typeof parsed.nodeVillages === 'object');
    if (
      !parsed ||
      typeof parsed.playerFactionId !== 'string' ||
      !parsed.nodes ||
      !anyNode ||
      typeof anyNode.terrain !== 'string' ||
      !Array.isArray(parsed.edges) ||
      !parsed.factions ||
      !parsed.playerVillage ||
      (!hasLegacyPlaced && !hasNodeVillages) ||
      !Array.isArray(parsed.quests) ||
      !parsed.stats
    ) {
      return null;
    }
    return migrateNodeVillages(parsed as GameState);
  } catch {
    return null;
  }
}

export function clearSavedGameState(): void {
  try {
    localStorage.removeItem(SAVE_STORAGE_KEY);
  } catch {
    // ignore
  }
}
