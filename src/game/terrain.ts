import {
  GameState,
  InteriorTileChar,
  MapNode,
  NodeDepositType,
  NodeResourceDeposit,
  NodeType,
  ResourceType,
  TerrainType,
  UnitType,
  VillageBuildingId,
} from './types';

export type LandUnitClass = 'infanteri' | 'pemanah' | 'kavaleri' | 'meriam';

export interface TerrainDef {
  id: TerrainType;
  name: string;
  icon: string;
  color: string;
  description: string;
  /** Movement speed multiplier per land unit class (1 = normal). 0 = cannot enter. */
  move: Record<LandUnitClass, number>;
  /** Combat power multiplier per unit class for BOTH sides fighting on this tile. */
  combatClass: Partial<Record<UnitType, number>>;
  combatClassLabel: Partial<Record<UnitType, string>>;
  /** Defender global multiplier on this tile. */
  defense: number;
  /** Attacker global multiplier when attacking INTO this tile (e.g. ambush). */
  attackerPenalty: number;
  attackerPenaltyLabel?: string;
  production: Partial<Record<ResourceType, number>>;
  /** Recruit cost multiplier per unit class on this tile. */
  recruitCost: Partial<Record<UnitType, number>>;
  rules: string[];
  hazard?: string;
}

export const TERRAIN_DEFS: Record<TerrainType, TerrainDef> = {
  savana: {
    id: 'savana',
    name: 'Savana',
    icon: '🐎',
    color: '#d6a845',
    description: 'Padang rumput terbuka Nusa Tenggara & Jawa Timur. Surga kavaleri, tapi sulit dipertahankan.',
    move: { infanteri: 1, pemanah: 1, kavaleri: 1.3, meriam: 1 },
    combatClass: { kavaleri: 1.2, pemanah: 1.15 },
    combatClassLabel: {
      kavaleri: 'Kavaleri di padang savana',
      pemanah: 'Pemanah — jarak pandang jauh',
    },
    defense: 0.8,
    attackerPenalty: 1,
    production: { beras: 0.75, kayu: 0.75 },
    recruitCost: { kavaleri: 0.75 },
    rules: [
      'Kavaleri +30% kecepatan & +20% serangan',
      'Pemanah +15% (jarak pandang jauh)',
      'Pertahanan -20% (area terbuka)',
      'Biaya rekrut Kavaleri -25% (kuda melimpah)',
    ],
    hazard: 'Kebakaran rumput saat Musim Kemarau (Muson Timur)',
  },
  hutan_hujan: {
    id: 'hutan_hujan',
    name: 'Hutan Hujan',
    icon: '🌳',
    color: '#1f7a4a',
    description: 'Rimba lebat Kalimantan, Sumatra & Papua. Lambat dilalui, mematikan bagi penyerbu.',
    move: { infanteri: 0.6, pemanah: 0.6, kavaleri: 0.4, meriam: 0.6 },
    combatClass: {},
    combatClassLabel: {},
    defense: 1.3,
    attackerPenalty: 0.75,
    attackerPenaltyLabel: 'Disergap di Hutan Hujan (serangan pertama)',
    production: { kayu: 1.5, beras: 0.75 },
    recruitCost: {},
    rules: [
      'Semua pasukan -40% kecepatan, kavaleri -60%',
      'Pertahanan +30%',
      'Penyerang disergap: serangan -25%',
      'Pasukan tanpa supply terkena penyakit (-2%/jam)',
    ],
    hazard: 'Penyakit hutan bila jalur supply terputus',
  },
  sawah: {
    id: 'sawah',
    name: 'Sawah & Dataran Subur',
    icon: '🌾',
    color: '#8fc94a',
    description: 'Dataran subur Jawa Tengah, Bali & dataran Sumatra. Lumbung peradaban Nusantara.',
    move: { infanteri: 1, pemanah: 1, kavaleri: 1, meriam: 1 },
    combatClass: {},
    combatClassLabel: {},
    defense: 0.9,
    attackerPenalty: 1,
    production: { beras: 1.5 },
    recruitCost: {},
    rules: ['Beras +50%', 'Pergerakan normal', 'Pertahanan -10%', 'Lokasi terbaik mendirikan desa baru'],
  },
  pegunungan: {
    id: 'pegunungan',
    name: 'Pegunungan Vulkanik',
    icon: '🌋',
    color: '#8a6a52',
    description: 'Punggung vulkanik Jawa, Sumatra & Sulawesi. Benteng alam kaya besi & belerang.',
    move: { infanteri: 0.5, pemanah: 0.5, kavaleri: 0.5, meriam: 0.5 },
    combatClass: {},
    combatClassLabel: {},
    defense: 1.4,
    attackerPenalty: 1,
    production: { besi: 1.5, beras: 0.5 },
    recruitCost: {},
    rules: [
      'Pergerakan -50% (hanya -10% lewat Celah Gunung)',
      'Pertahanan +40%',
      'Besi & Belerang +50%, Beras -50%',
      'Meriam tidak bisa lewat tanpa Celah/Jalan Gunung',
    ],
  },
  rawa: {
    id: 'rawa',
    name: 'Rawa',
    icon: '🐊',
    color: '#5b7a5a',
    description: 'Rawa gambut pesisir timur Sumatra, Kalimantan selatan & Papua selatan.',
    move: { infanteri: 0.4, pemanah: 0.4, kavaleri: 0, meriam: 0.4 },
    combatClass: { infanteri: 1.2, pemanah: 1.2 },
    combatClassLabel: {
      infanteri: 'Infanteri ringan di rawa',
      pemanah: 'Unit sumpit & pemanah di rawa',
    },
    defense: 1,
    attackerPenalty: 1,
    production: {},
    recruitCost: {},
    rules: [
      'Pergerakan -60%',
      'Kavaleri & gajah tidak bisa masuk',
      'Infanteri ringan & sumpit +20% serangan',
      'Penyakit bila berkemah > 24 jam (-1.5%/jam)',
    ],
    hazard: 'Penyakit rawa bagi garnisun pendatang > 1 hari',
  },
  pesisir: {
    id: 'pesisir',
    name: 'Pesisir & Laut',
    icon: '⚓',
    color: '#3bb3c3',
    description: 'Bandar & pantai Nusantara. Gerbang armada jung dan perahu.',
    move: { infanteri: 1, pemanah: 1, kavaleri: 1, meriam: 1 },
    combatClass: {},
    combatClassLabel: {},
    defense: 1,
    attackerPenalty: 1,
    production: { garam: 1.25 },
    recruitCost: {},
    rules: [
      'Di laut hanya armada Jung/perahu yang bisa bergerak (1 kapal angkut 10 pasukan)',
      'Kecepatan laut mengikuti Angin Muson',
      'Bisa membangun Pelabuhan & menerima supply lewat laut',
      'Garam +25% (tambak garam)',
    ],
  },
};

export const TERRAIN_ORDER: TerrainType[] = [
  'savana',
  'hutan_hujan',
  'sawah',
  'pegunungan',
  'rawa',
  'pesisir',
];

export const RIVER_INFO = {
  name: 'Sungai',
  icon: '🏞️',
  color: '#38bdf8',
  rules: [
    'Menyeberang tanpa jembatan/dermaga: waktu 3x & serangan -30%',
    'Jalur supply lewat sungai berkapasitas 2x jalur darat',
    'Desa tepi sungai: Beras +25% & Dagang (Emas) +25%',
    'Jembatan bisa dibangun & dihancurkan',
    'Banjir musiman (Musim Hujan) menunda pergerakan 2.5x',
  ],
};

export const MOUNTAIN_PASS_MOVE = 0.9;
export const RIVER_CROSSING_TIME_MULT = 3;
export const RIVER_CROSSING_ATTACK_MULT = 0.7;
export const FLOOD_TIME_MULT = 2.5;
export const SHIP_CAPACITY = 10;
export const RIVERSIDE_BERAS = 1.25;
export const RIVERSIDE_EMAS = 1.25;

export type Season = 'hujan' | 'kemarau';

export function getSeason(state: Pick<GameState, 'muson'>): Season {
  return state.muson === 'barat' ? 'hujan' : 'kemarau';
}

export function seasonLabel(season: Season): string {
  return season === 'hujan' ? 'Musim Hujan' : 'Musim Kemarau';
}

export function pctText(mult: number): string {
  const pct = Math.round((mult - 1) * 100);
  return pct > 0 ? `+${pct}%` : `${pct}%`;
}

/** Movement multiplier of a node for an army composition (slowest land class present). */
export function nodeMoveMultiplier(
  node: Pick<MapNode, 'terrain' | 'mountainPass'>,
  troops: Partial<Record<UnitType, number>>,
): number {
  const def = TERRAIN_DEFS[node.terrain];
  const classes: LandUnitClass[] = ['infanteri', 'pemanah', 'kavaleri', 'meriam'];
  let mult = Infinity;
  for (const c of classes) {
    if ((troops[c] ?? 0) <= 0) continue;
    let m = def.move[c];
    if (node.terrain === 'pegunungan' && node.mountainPass) m = MOUNTAIN_PASS_MOVE;
    mult = Math.min(mult, m);
  }
  if (mult === Infinity) {
    // fleet-only or empty column: use infantry pace
    mult = node.terrain === 'pegunungan' && node.mountainPass ? MOUNTAIN_PASS_MOVE : def.move.infanteri;
  }
  return mult;
}

/** Why a composition cannot enter this node (null when allowed). */
export function nodeEntryBlock(
  node: Pick<MapNode, 'terrain' | 'mountainPass' | 'name'>,
  troops: Partial<Record<UnitType, number>>,
): string | null {
  if (node.terrain === 'rawa' && (troops.kavaleri ?? 0) > 0) {
    return `Kavaleri & gajah tidak bisa masuk Rawa (${node.name.split(' (')[0]})`;
  }
  if (node.terrain === 'pegunungan' && !node.mountainPass && (troops.meriam ?? 0) > 0) {
    return `Meriam butuh Celah/Jalan Gunung untuk masuk ${node.name.split(' (')[0]}`;
  }
  return null;
}

export interface ProductionModLine {
  resource: ResourceType;
  mult: number;
  label: string;
}

export function getNodeProductionModLines(node: Pick<MapNode, 'terrain' | 'riverside'>): ProductionModLine[] {
  const def = TERRAIN_DEFS[node.terrain];
  const lines: ProductionModLine[] = [];
  for (const [res, mult] of Object.entries(def.production)) {
    if (mult !== undefined && mult !== 1) {
      lines.push({ resource: res as ResourceType, mult, label: def.name });
    }
  }
  if (node.riverside) {
    lines.push({ resource: 'beras', mult: RIVERSIDE_BERAS, label: 'Tepi Sungai' });
    lines.push({ resource: 'emas', mult: RIVERSIDE_EMAS, label: 'Dagang Tepi Sungai' });
  }
  return lines;
}

export function getNodeProductionMultipliers(
  node: Pick<MapNode, 'terrain' | 'riverside'>,
): Record<ResourceType, number> {
  const out: Record<ResourceType, number> = {
    beras: 1,
    kayu: 1,
    besi: 1,
    garam: 1,
    rempah: 1,
    emas: 1,
  };
  for (const line of getNodeProductionModLines(node)) {
    out[line.resource] *= line.mult;
  }
  return out;
}

export const RESOURCE_LABEL: Record<ResourceType, string> = {
  beras: 'Beras',
  kayu: 'Kayu Jati',
  besi: 'Besi',
  garam: 'Garam',
  rempah: 'Rempah',
  emas: 'Emas',
};

export const RESOURCE_ICON: Record<ResourceType, string> = {
  beras: '🌾',
  kayu: '🪵',
  besi: '⚒️',
  garam: '🧂',
  rempah: '🌿',
  emas: '🪙',
};

// =========================================================================
// DESAKU LOCAL TERRAIN TILES (18x18 isometric grid = 324 tiles, ~1.65x of 14x14)
// P = Padang desa, L = Ladang subur, T = Sawah terasering, H = Hutan rimba,
// A = Sungai & air, B = Bukit & dataran tinggi, S = Pasir pesisir
// =========================================================================

export type VillageTileType = InteriorTileChar;

export const LEGACY_VILLAGE_GRID_SIZE = 14;
export const VILLAGE_GRID_SIZE = 18;
export const LEGACY_GRID_OFFSET = Math.floor((VILLAGE_GRID_SIZE - LEGACY_VILLAGE_GRID_SIZE) / 2); // 2
export const MIN_BUILDABLE_TILES = 115; // >2x previous 55-tile guarantee

export interface VillageTileInfo {
  type: VillageTileType;
  name: string;
  icon: string;
  color: string;
  rule: string;
}

export const VILLAGE_TILE_INFO: Record<VillageTileType, VillageTileInfo> = {
  P: {
    type: 'P',
    name: 'Padang Desa',
    icon: '🌿',
    color: '#6fb353',
    rule: 'Semua bangunan darat (Dermaga bila bersebelahan air)',
  },
  L: {
    type: 'L',
    name: 'Ladang Subur',
    icon: '🌱',
    color: '#9db84d',
    rule: 'Semua bangunan darat; Sawah (+15% Beras) & Kebun Rempah (+20% Rempah)',
  },
  H: {
    type: 'H',
    name: 'Hutan Rimba',
    icon: '🌴',
    color: '#2d7a46',
    rule: 'Penggergajian (+25% Kayu), Kebun Rempah (+25% Rempah), Menara, Tembok, Jalan',
  },
  A: {
    type: 'A',
    name: 'Sungai & Air',
    icon: '🌊',
    color: '#38bdf8',
    rule: 'Tidak dapat dibangun di atas air',
  },
  T: {
    type: 'T',
    name: 'Sawah Terasering',
    icon: '🌾',
    color: '#7FB069',
    rule: 'Khusus Sawah (+25% Beras)',
  },
  B: {
    type: 'B',
    name: 'Bukit & Dataran Tinggi',
    icon: '⛰️',
    color: '#8f7d63',
    rule: 'Pandai Besi (+25% Besi), Menara Jaga, Ksatrian, Candi, Tembok & Jalan',
  },
  S: {
    type: 'S',
    name: 'Pasir Pesisir',
    icon: '🏖️',
    color: '#ecd29a',
    rule: 'Dermaga (+25% Garam), Pasar, Menara, Tembok & Jalan',
  },
};

export interface DepositMeta {
  type: NodeDepositType;
  name: string;
  shortName: string;
  terrainSource: string;
  color: string;
  accentColor: string;
  unitLabel: string;
  bonusBuildings: readonly VillageBuildingId[];
  bonusDescription: string;
}

export const DEPOSIT_META: Record<NodeDepositType, DepositMeta> = {
  kayu: {
    type: 'kayu',
    name: 'Deposit Kayu Rimba',
    shortName: 'Kayu',
    terrainSource: 'Hutan',
    color: '#15803d',
    accentColor: '#86efac',
    unitLabel: 'kayu',
    bonusBuildings: ['jati'],
    bonusDescription: 'Penggergajian Jati dekat deposit ini mendapat +15% hasil Kayu.',
  },
  pangan: {
    type: 'pangan',
    name: 'Deposit Pangan Subur',
    shortName: 'Pangan',
    terrainSource: 'Sawah & Ladang Tepi Sungai',
    color: '#ca8a04',
    accentColor: '#fde047',
    unitLabel: 'pangan',
    bonusBuildings: ['sawah', 'lumbung'],
    bonusDescription: 'Sawah dekat deposit ini mendapat +15% hasil Beras.',
  },
  batu: {
    type: 'batu',
    name: 'Deposit Batu Bukit',
    shortName: 'Batu',
    terrainSource: 'Bukit / Dataran Tinggi',
    color: '#64748b',
    accentColor: '#cbd5e1',
    unitLabel: 'batu',
    bonusBuildings: ['pandai_besi', 'benteng', 'tembok', 'candi'],
    bonusDescription: 'Pandai Besi & Candi dekat batu bukit mendapat +15% hasil.',
  },
  besi: {
    type: 'besi',
    name: 'Deposit Bijih Besi',
    shortName: 'Besi',
    terrainSource: 'Bukit Vulkanik',
    color: '#c2410c',
    accentColor: '#fdba74',
    unitLabel: 'besi',
    bonusBuildings: ['pandai_besi'],
    bonusDescription: 'Pandai Besi dekat bijih besi mendapat +15% hasil Besi.',
  },
  garam: {
    type: 'garam',
    name: 'Deposit Tambak Garam',
    shortName: 'Garam',
    terrainSource: 'Pasir Pesisir',
    color: '#0284c7',
    accentColor: '#bae6fd',
    unitLabel: 'garam',
    bonusBuildings: ['pelabuhan'],
    bonusDescription: 'Dermaga dekat tambak garam mendapat +15% hasil Garam.',
  },
  rempah: {
    type: 'rempah',
    name: 'Deposit Rumpun Rempah',
    shortName: 'Rempah',
    terrainSource: 'Hutan & Ladang',
    color: '#059669',
    accentColor: '#6ee7b7',
    unitLabel: 'rempah',
    bonusBuildings: ['kebun_rempah', 'pasar'],
    bonusDescription: 'Kebun Rempah & Pasar dekat rumpun ini mendapat +15% hasil.',
  },
};

export const DEPOSIT_ORDER: readonly NodeDepositType[] = [
  'kayu',
  'pangan',
  'batu',
  'besi',
  'garam',
  'rempah',
];

const VALID_TILE_CHARS = new Set<string>(['P', 'L', 'H', 'A', 'T', 'B', 'S']);

// Preserved legacy 14x14 classic layout (used only when migrating pre-Paket-Terrain saves lacking tileRows)
export const CLASSIC_VILLAGE_TILE_ROWS_14: readonly string[] = [
  'HHHHSAAAASSSSA',
  'HHHHPPPPPPPPSA',
  'HHPPPPPPPPPPSA',
  'HPPPPPPPPPPPSA',
  'PPPPPPPPPPPPSS',
  'PPPPPPPPPPPPSS',
  'PPPPPPPPPPPPSS',
  'TPPPPPPPPPPPSS',
  'TTPPPPPPPPPPSS',
  'TTTPPPPPPPPPSS',
  'TTTTPPPPPPPSSS',
  'TTTTPPPPPPPSSS',
  'TTTTPPPPPPPPSS',
  'TTTTPPPPPPPPPP',
];

// 18x18 classic fallback (wraps CLASSIC_VILLAGE_TILE_ROWS_14 at offset +2 with hills, forest, river & ladang)
export const VILLAGE_TILE_ROWS: readonly string[] = [
  'BHHHHHSAAAAASSSSAA',
  'BHHHHHSAAAAASSSSAA',
  'HHHHHHHSAAAASSSSAA',
  'HHHHHHPPPPPPPPSAAA',
  'HHHHPPPPPPPPPPSAAA',
  'HHHPPPPPPPPPPPSASS',
  'LLPPPPPPPPPPPPSSSS',
  'LLPPPPPPPPPPPPSSSS',
  'LLPPPPPPPPPPPPSSSS',
  'TTTPPPPPPPPPPPSSSS',
  'TTTTPPPPPPPPPPSSSS',
  'TTTTTPPPPPPPPPSSSS',
  'TTTTTTPPPPPPPSSSSS',
  'TTTTTTPPPPPPPSSSSS',
  'TTTTTTPPPPPPPPSSSS',
  'TTTTTTPPPPPPPPPPBB',
  'TTTTLLLLPPPPPPBBBB',
  'TTLLLLLLPPPPPPBBBB',
];

function resolveVillageRows(rows?: readonly string[]): readonly string[] {
  return rows && rows.length > 0 ? rows : VILLAGE_TILE_ROWS;
}

export function getVillageTileType(
  gx: number,
  gy: number,
  rows?: readonly string[],
): VillageTileType {
  const activeRows = resolveVillageRows(rows);
  if (gy < 0 || gy >= activeRows.length) return 'A';
  const row = activeRows[gy];
  if (gx < 0 || gx >= row.length) return 'A';
  const ch = row[gx];
  return VALID_TILE_CHARS.has(ch) ? (ch as VillageTileType) : 'P';
}

/** True when an in-bounds village tile has at least one 4-way cardinal neighbor of type 'A' (Sungai & Air). */
export function isVillageTileAdjacentToWater(
  gx: number,
  gy: number,
  rows?: readonly string[],
): boolean {
  const activeRows = resolveVillageRows(rows);
  const dirs: readonly [number, number][] = [
    [gx - 1, gy],
    [gx + 1, gy],
    [gx, gy - 1],
    [gx, gy + 1],
  ];
  for (const [nx, ny] of dirs) {
    if (ny < 0 || ny >= activeRows.length) continue;
    const row = activeRows[ny];
    if (nx < 0 || nx >= row.length) continue;
    if (row[nx] === 'A') return true;
  }
  return false;
}

export function minDistanceToTileType(
  gx: number,
  gy: number,
  target: VillageTileType,
  rows: readonly string[],
  maxRadius = 4,
): number {
  let best = Infinity;
  const h = rows.length;
  for (let dy = -maxRadius; dy <= maxRadius; dy++) {
    const ny = gy + dy;
    if (ny < 0 || ny >= h) continue;
    const row = rows[ny];
    const w = row.length;
    for (let dx = -maxRadius; dx <= maxRadius; dx++) {
      const nx = gx + dx;
      if (nx < 0 || nx >= w) continue;
      if (row[nx] === target) {
        const d = Math.abs(dx) + Math.abs(dy);
        if (d < best) best = d;
      }
    }
  }
  return best;
}

// =========================================================================
// DETERMINISTIC PER-NODE VILLAGE TERRAIN GENERATOR (18x18)
// =========================================================================

export type VillageGeneratorNode = Pick<
  MapNode,
  'id' | 'terrain' | 'riverside' | 'coastal' | 'mountainPass'
> & {
  type?: NodeType;
};

function hashStringSeed(input: string): number {
  let h = 2166136261 >>> 0; // FNV-1a 32-bit offset basis
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(seed: number, x: number, y: number, salt = 0): number {
  let h =
    (seed ^
      Math.imul(x + 17, 374761393) ^
      Math.imul(y + 31, 668265263) ^
      Math.imul(salt + 13, 1442695041)) >>>
    0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

function smoothNoise2D(seed: number, x: number, y: number, scale: number, salt: number): number {
  const sx = x / scale;
  const sy = y / scale;
  const x0 = Math.floor(sx);
  const y0 = Math.floor(sy);
  const fx = sx - x0;
  const fy = sy - y0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const n00 = hash2D(seed, x0, y0, salt);
  const n10 = hash2D(seed, x0 + 1, y0, salt);
  const n01 = hash2D(seed, x0, y0 + 1, salt);
  const n11 = hash2D(seed, x0 + 1, y0 + 1, salt);
  const nx0 = n00 * (1 - ux) + n10 * ux;
  const nx1 = n01 * (1 - ux) + n11 * ux;
  return nx0 * (1 - uy) + nx1 * uy;
}

/** Two-octave fractal smooth noise for organic terrain variance. */
function fbmNoise2D(seed: number, x: number, y: number, scale: number, salt: number): number {
  const coarse = smoothNoise2D(seed, x, y, scale, salt);
  const fine = smoothNoise2D(seed, x + 13, y + 7, scale * 0.5, salt + 37);
  return coarse * 0.68 + fine * 0.32;
}

function distFromSide(gx: number, gy: number, side: number, n = VILLAGE_GRID_SIZE): number {
  switch (side & 3) {
    case 0:
      return gy;
    case 1:
      return n - 1 - gx;
    case 2:
      return n - 1 - gy;
    default:
      return gx;
  }
}

function isInCenterReserve(gx: number, gy: number, cx: number, cy: number): boolean {
  return gx >= cx - 1 && gx <= cx + 2 && gy >= cy - 1 && gy <= cy + 2;
}

function countTiles(grid: VillageTileType[][], types: readonly VillageTileType[]): number {
  const n = grid.length;
  let total = 0;
  for (let gy = 0; gy < n; gy++) {
    for (let gx = 0; gx < n; gx++) {
      if (types.includes(grid[gy][gx])) total++;
    }
  }
  return total;
}

function getLandComponents(grid: VillageTileType[][]): [number, number][][] {
  const n = grid.length;
  const visited: boolean[][] = Array.from({ length: n }, () => Array(n).fill(false));
  const components: [number, number][][] = [];
  const dirs: readonly [number, number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  for (let gy = 0; gy < n; gy++) {
    for (let gx = 0; gx < n; gx++) {
      if (visited[gy][gx] || grid[gy][gx] === 'A') continue;
      const comp: [number, number][] = [];
      const queue: [number, number][] = [[gx, gy]];
      visited[gy][gx] = true;
      let head = 0;
      while (head < queue.length) {
        const [x, y] = queue[head++];
        comp.push([x, y]);
        for (const [dx, dy] of dirs) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < n && ny < n && !visited[ny][nx] && grid[ny][nx] !== 'A') {
            visited[ny][nx] = true;
            queue.push([nx, ny]);
          }
        }
      }
      components.push(comp);
    }
  }
  return components;
}

/**
 * Ensures all non-'A' tiles form a single 4-connected land mass so water never splits
 * the grid into disconnected islands without a land detour.
 */
function ensureLandConnectivity(
  grid: VillageTileType[][],
  bridgeTile: VillageTileType = 'P',
  protectedTiles?: ReadonlySet<string>,
): void {
  const n = grid.length;
  const dirs: readonly [number, number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  for (let guard = 0; guard < 40; guard++) {
    const comps = getLandComponents(grid);
    if (comps.length <= 1) return;

    comps.sort((a, b) => b.length - a.length);
    const mainSet = new Set<string>(comps[0].map(([x, y]) => `${x},${y}`));
    const targetSet = new Set<string>(comps[1].map(([x, y]) => `${x},${y}`));

    const parent = new Map<string, string | null>();
    const queue: [number, number][] = [];
    for (const [x, y] of comps[0]) {
      const key = `${x},${y}`;
      parent.set(key, null);
      queue.push([x, y]);
    }

    let foundKey: string | null = null;
    let head = 0;
    while (head < queue.length && !foundKey) {
      const [x, y] = queue[head++];
      const curKey = `${x},${y}`;
      for (const [dx, dy] of dirs) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
        const nk = `${nx},${ny}`;
        if (parent.has(nk)) continue;
        parent.set(nk, curKey);
        if (targetSet.has(nk)) {
          foundKey = nk;
          break;
        }
        queue.push([nx, ny]);
      }
    }

    if (!foundKey) return;
    let trace: string | null = foundKey;
    let bridgedAny = false;
    while (trace) {
      if (!mainSet.has(trace) && !targetSet.has(trace)) {
        const [tx, ty] = trace.split(',').map(Number);
        if (grid[ty][tx] === 'A' && !protectedTiles?.has(trace)) {
          grid[ty][tx] = bridgeTile;
          bridgedAny = true;
        }
      }
      trace = parent.get(trace) ?? null;
    }
    if (!bridgedAny) {
      // Fallback: allow bridging even if protectedTiles blocked every cell
      trace = foundKey;
      while (trace) {
        if (!mainSet.has(trace) && !targetSet.has(trace)) {
          const [tx, ty] = trace.split(',').map(Number);
          if (grid[ty][tx] === 'A') grid[ty][tx] = bridgeTile;
        }
        trace = parent.get(trace) ?? null;
      }
    }
  }
}

function carveRiver(
  grid: VillageTileType[][],
  seed: number,
  rng: () => number,
  cx: number,
  cy: number,
  options: {
    addThinSand: boolean;
    addFertileBanks?: boolean;
    preferredSide?: number;
    bendIntoSide?: number;
    shortStream?: boolean;
    wideChannel?: boolean;
  },
): [number, number][] {
  const n = grid.length;
  const horizontal =
    options.preferredSide !== undefined
      ? (options.preferredSide & 1) === 1
      : rng() < 0.5;
  const sideBias =
    options.preferredSide !== undefined
      ? options.preferredSide === 0 || options.preferredSide === 3
        ? 0
        : 1
      : rng() < 0.5
        ? 0
        : 1;

  const baseLane = sideBias === 0 ? 2 + Math.floor(rng() * 3) : n - 3 - Math.floor(rng() * 3);
  const slope = (rng() - 0.5) * 0.42;
  const waveFreq = 0.28 + rng() * 0.24;
  const wavePhase = rng() * Math.PI * 2;
  const waveAmp = 1.1 + rng() * 1.15;

  const startStep = options.shortStream ? 2 + Math.floor(rng() * 3) : 0;
  const endStep = options.shortStream
    ? n - 3 - Math.floor(rng() * 3)
    : options.bendIntoSide !== undefined
      ? n - 1
      : n - 2;

  const riverCells: [number, number][] = [];
  let prevCoord: number | null = null;

  for (let step = startStep; step <= endStep; step++) {
    const raw =
      baseLane +
      (step - n / 2) * slope +
      Math.sin(step * waveFreq + wavePhase) * waveAmp;
    let coord = Math.max(0, Math.min(n - 1, Math.round(raw)));

    const gx = horizontal ? step : coord;
    const gy = horizontal ? coord : step;

    if (isInCenterReserve(gx, gy, cx, cy)) {
      coord =
        sideBias === 0
          ? Math.max(0, (horizontal ? cy : cx) - 2)
          : Math.min(n - 1, (horizontal ? cy : cx) + 3);
    }

    const fx = horizontal ? step : coord;
    const fy = horizontal ? coord : step;
    riverCells.push([fx, fy]);

    if (prevCoord !== null && Math.abs(coord - prevCoord) >= 1) {
      const mx = horizontal ? step : prevCoord;
      const my = horizontal ? prevCoord : step;
      if (!isInCenterReserve(mx, my, cx, cy)) {
        riverCells.push([mx, my]);
      }
    }
    if (options.wideChannel && hash2D(seed, fx, fy, 88) < 0.32) {
      const wx = horizontal ? fx : Math.min(n - 1, fx + (sideBias === 0 ? -1 : 1));
      const wy = horizontal ? Math.min(n - 1, fy + (sideBias === 0 ? -1 : 1)) : fy;
      if (wx >= 0 && wy >= 0 && !isInCenterReserve(wx, wy, cx, cy)) {
        riverCells.push([wx, wy]);
      }
    }
    prevCoord = coord;
  }

  for (const [rx, ry] of riverCells) {
    if (!isInCenterReserve(rx, ry, cx, cy)) {
      grid[ry][rx] = 'A';
    }
  }

  const dirs: readonly [number, number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  if (options.addThinSand) {
    for (const [rx, ry] of riverCells) {
      for (const [dx, dy] of dirs) {
        const nx = rx + dx;
        const ny = ry + dy;
        if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
        if (grid[ny][nx] === 'A' || isInCenterReserve(nx, ny, cx, cy)) continue;
        if (hash2D(seed, nx, ny, 77) < 0.34) {
          grid[ny][nx] = 'S';
        }
      }
    }
  }

  if (options.addFertileBanks) {
    for (const [rx, ry] of riverCells) {
      for (const [dx, dy] of dirs) {
        const nx = rx + dx;
        const ny = ry + dy;
        if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
        if (grid[ny][nx] !== 'P' || isInCenterReserve(nx, ny, cx, cy)) continue;
        const h = hash2D(seed, nx, ny, 93);
        if (h < 0.38) {
          grid[ny][nx] = 'T';
        } else if (h < 0.68) {
          grid[ny][nx] = 'L';
        }
      }
    }
  }

  return riverCells;
}

function applyThinCoastSand(
  grid: VillageTileType[][],
  seed: number,
  side: number,
  cx: number,
  cy: number,
): void {
  const n = grid.length;
  for (let gy = 0; gy < n; gy++) {
    for (let gx = 0; gx < n; gx++) {
      if (isInCenterReserve(gx, gy, cx, cy)) continue;
      if (grid[gy][gx] === 'A') continue;
      const d = distFromSide(gx, gy, side, n);
      if (d === 0 && hash2D(seed, gx, gy, 303) < 0.88) {
        grid[gy][gx] = 'S';
      } else if (d === 1 && hash2D(seed, gx, gy, 304) < 0.32) {
        grid[gy][gx] = 'S';
      }
    }
  }
}

function paintHillCluster(
  grid: VillageTileType[][],
  seed: number,
  rng: () => number,
  cx: number,
  cy: number,
  targetCount: number,
  preferredSide: number,
  salt: number,
): void {
  const n = grid.length;
  if (targetCount <= 0) return;

  const ridgeAnchors: { x: number; y: number }[] = [];
  const anchorCount = 2 + Math.floor(rng() * 2);
  for (let i = 0; i < anchorCount; i++) {
    let ax = 1 + Math.floor(rng() * (n - 2));
    let ay = 1 + Math.floor(rng() * (n - 2));
    if (preferredSide === 0) ay = Math.floor(rng() * 4);
    else if (preferredSide === 1) ax = n - 1 - Math.floor(rng() * 4);
    else if (preferredSide === 2) ay = n - 1 - Math.floor(rng() * 4);
    else if (preferredSide === 3) ax = Math.floor(rng() * 4);
    if (!isInCenterReserve(ax, ay, cx, cy)) {
      ridgeAnchors.push({ x: ax, y: ay });
    }
  }

  const scored: { gx: number; gy: number; score: number }[] = [];
  for (let gy = 0; gy < n; gy++) {
    for (let gx = 0; gx < n; gx++) {
      if (isInCenterReserve(gx, gy, cx, cy)) continue;
      if (grid[gy][gx] === 'A' || grid[gy][gx] === 'S') continue;
      const dSide = distFromSide(gx, gy, preferredSide, n);
      const sideScore = Math.max(0, 4.5 - dSide) * 0.14;
      const noise = fbmNoise2D(seed, gx, gy, 3.2, salt);
      let anchorBoost = 0;
      for (const a of ridgeAnchors) {
        const d = Math.hypot(gx - a.x, gy - a.y);
        if (d < 4.2) anchorBoost = Math.max(anchorBoost, (4.2 - d) * 0.2);
      }
      const centerDist = Math.hypot(gx - (cx + 0.5), gy - (cy + 0.5));
      const centerPenalty = centerDist < 3.5 ? (3.5 - centerDist) * 0.25 : 0;
      scored.push({
        gx,
        gy,
        score: noise + sideScore + anchorBoost - centerPenalty,
      });
    }
  }
  scored.sort((a, b) => b.score - a.score || a.gy - b.gy || a.gx - b.gx);

  let placed = 0;
  for (const item of scored) {
    if (placed >= targetCount) break;
    if (grid[item.gy][item.gx] !== 'B') {
      grid[item.gy][item.gx] = 'B';
      placed++;
    }
  }
}

function paintLadangPatches(
  grid: VillageTileType[][],
  seed: number,
  rng: () => number,
  cx: number,
  cy: number,
  targetCount: number,
  salt: number,
): void {
  const n = grid.length;
  if (targetCount <= 0) return;

  const patchCount = 2 + Math.floor(rng() * 3);
  const patches: { x: number; y: number }[] = [];
  for (let i = 0; i < patchCount; i++) {
    const px = 2 + Math.floor(rng() * (n - 4));
    const py = 2 + Math.floor(rng() * (n - 4));
    patches.push({ x: px, y: py });
  }

  const scored: { gx: number; gy: number; score: number }[] = [];
  for (let gy = 0; gy < n; gy++) {
    for (let gx = 0; gx < n; gx++) {
      if (isInCenterReserve(gx, gy, cx, cy)) continue;
      if (grid[gy][gx] !== 'P') continue;
      const noise = fbmNoise2D(seed, gx, gy, 3.6, salt);
      let patchBoost = 0;
      for (const p of patches) {
        const d = Math.hypot(gx - p.x, gy - p.y);
        if (d < 4.0) patchBoost = Math.max(patchBoost, (4.0 - d) * 0.19);
      }
      scored.push({ gx, gy, score: noise + patchBoost });
    }
  }
  scored.sort((a, b) => b.score - a.score || a.gy - b.gy || a.gx - b.gx);

  let placed = 0;
  for (const item of scored) {
    if (placed >= targetCount) break;
    grid[item.gy][item.gx] = 'L';
    placed++;
  }
}

function paintForestGroves(
  grid: VillageTileType[][],
  seed: number,
  rng: () => number,
  cx: number,
  cy: number,
  targetCount: number,
  preferredSide: number,
  salt: number,
): void {
  const n = grid.length;
  if (targetCount <= 0) return;

  const groveCount = 2 + Math.floor(rng() * 2);
  const groves: { x: number; y: number }[] = [];
  for (let i = 0; i < groveCount; i++) {
    const gx = 1 + Math.floor(rng() * (n - 2));
    const gy = 1 + Math.floor(rng() * (n - 2));
    if (Math.hypot(gx - cx, gy - cy) >= 3.2) {
      groves.push({ x: gx, y: gy });
    }
  }

  const scored: { gx: number; gy: number; score: number }[] = [];
  for (let gy = 0; gy < n; gy++) {
    for (let gx = 0; gx < n; gx++) {
      if (isInCenterReserve(gx, gy, cx, cy)) continue;
      if (grid[gy][gx] === 'A' || grid[gy][gx] === 'S' || grid[gy][gx] === 'B') continue;
      const dSide = distFromSide(gx, gy, preferredSide, n);
      const sideBonus = Math.max(0, 3.5 - dSide) * 0.14;
      const noise = fbmNoise2D(seed, gx, gy, 3.0, salt);
      let groveBoost = 0;
      for (const g of groves) {
        const d = Math.hypot(gx - g.x, gy - g.y);
        if (d < 3.6) groveBoost = Math.max(groveBoost, (3.6 - d) * 0.21);
      }
      scored.push({ gx, gy, score: noise + sideBonus + groveBoost });
    }
  }
  scored.sort((a, b) => b.score - a.score || a.gy - b.gy || a.gx - b.gx);

  let placed = 0;
  for (const item of scored) {
    if (placed >= targetCount) break;
    if (grid[item.gy][item.gx] !== 'H') {
      grid[item.gy][item.gx] = 'H';
      placed++;
    }
  }
}

function applyCenterPendopoClearing(grid: VillageTileType[][], cx: number, cy: number): void {
  const n = grid.length;
  for (let dy = -1; dy <= 2; dy++) {
    for (let dx = -1; dx <= 2; dx++) {
      const gx = cx + dx;
      const gy = cy + dy;
      if (gx >= 0 && gy >= 0 && gx < n && gy < n) {
        grid[gy][gx] = 'P';
      }
    }
  }
}

function ensureMinBuildableTiles(
  grid: VillageTileType[][],
  minTotalBuildable: number,
  minGeneralLand = 80,
  protectedTiles?: ReadonlySet<string>,
): void {
  const n = grid.length;
  const center = (n - 1) / 2;

  let totalBuildable = countTiles(grid, ['P', 'L', 'T']);
  if (totalBuildable < minTotalBuildable) {
    const candidates: { gx: number; gy: number; priority: number; dist: number }[] = [];
    for (let gy = 0; gy < n; gy++) {
      for (let gx = 0; gx < n; gx++) {
        if (protectedTiles?.has(`${gx},${gy}`)) continue;
        const t = grid[gy][gx];
        if (t === 'P' || t === 'L' || t === 'T') continue;
        const priority = t === 'H' ? 0 : t === 'B' ? 1 : t === 'S' ? 2 : 3;
        const dist = Math.hypot(gx - center, gy - center);
        candidates.push({ gx, gy, priority, dist });
      }
    }
    candidates.sort((a, b) => a.priority - b.priority || a.dist - b.dist || a.gy - b.gy || a.gx - b.gx);
    for (const c of candidates) {
      if (totalBuildable >= minTotalBuildable) break;
      grid[c.gy][c.gx] = 'P';
      totalBuildable++;
    }
  }

  let generalLand = countTiles(grid, ['P', 'L']);
  if (generalLand < minGeneralLand) {
    const candidates: { gx: number; gy: number; priority: number; dist: number }[] = [];
    for (let gy = 0; gy < n; gy++) {
      for (let gx = 0; gx < n; gx++) {
        if (protectedTiles?.has(`${gx},${gy}`)) continue;
        const t = grid[gy][gx];
        if (t === 'P' || t === 'L') continue;
        const priority = t === 'T' ? 0 : t === 'H' ? 1 : t === 'B' ? 2 : t === 'S' ? 3 : 4;
        const dist = Math.hypot(gx - center, gy - center);
        candidates.push({ gx, gy, priority, dist });
      }
    }
    candidates.sort((a, b) => a.priority - b.priority || a.dist - b.dist || a.gy - b.gy || a.gx - b.gx);
    for (const c of candidates) {
      if (generalLand >= minGeneralLand) break;
      grid[c.gy][c.gx] = 'P';
      generalLand++;
    }
  }
}

/**
 * Generates a deterministic 18x18 (324-tile) village terrain layout tailored to a world node's
 * geography (terrain, riverside, coastal, mountainPass, type) seeded from `node.id`.
 *
 * Rich terrain mix per node:
 * - Padang desa (P), Ladang subur (L), Sawah terasering (T), Hutan rimba (H),
 *   Sungai & air (A), Bukit & dataran tinggi (B), Pasir pesisir (S).
 *
 * Guarantees for every node:
 * - Exactly 18 rows of 18 valid tile chars
 * - At least MIN_BUILDABLE_TILES (115) buildable tiles (P/L/T) and >= 80 general land (P/L)
 * - Single 4-connected land component (water A never splits land without a detour)
 * - A central 4x4 clearing of P tiles around the middle for Balai Agung & starter core
 */
export function generateVillageTileRows(node: VillageGeneratorNode): string[] {
  const n = VILLAGE_GRID_SIZE;
  const totalCells = n * n;
  const seed = hashStringSeed(
    `${node.id}::${node.terrain}::${node.riverside ? 1 : 0}${node.coastal ? 1 : 0}${node.mountainPass ? 1 : 0}::${node.type ?? ''}`,
  );
  const rng = createSeededRng(seed);

  // Deterministic central anchor near the middle of the 18x18 grid (7..9)
  const cx = 7 + Math.floor(rng() * 3);
  const cy = 7 + Math.floor(rng() * 3);

  const grid: VillageTileType[][] = Array.from({ length: n }, () =>
    Array<VillageTileType>(n).fill('P'),
  );

  const primarySide = Math.floor(rng() * 4);
  const secondarySide = (primarySide + 1 + Math.floor(rng() * 2)) & 3;
  const hillSide = (primarySide + 2) & 3;
  const terrain = node.terrain;
  const nodeType = node.type;

  const extraHill = nodeType === 'tambang' ? 0.06 : 0;
  const extraForest = nodeType === 'hutan' ? 0.06 : 0;
  const extraFarm = nodeType === 'lumbung' ? 0.06 : 0;

  if (terrain === 'pesisir') {
    const seaSide = primarySide;
    const oppSide = (seaSide + 2) & 3;
    for (let gy = 0; gy < n; gy++) {
      for (let gx = 0; gx < n; gx++) {
        const d = distFromSide(gx, gy, seaSide, n);
        const wave = fbmNoise2D(seed, gx, gy, 3.8, 101);
        const seaDepth = 2.0 + wave * 1.75;
        const sandDepth = seaDepth + 1.55 + fbmNoise2D(seed, gx, gy, 3.2, 102) * 1.35;
        if (d < seaDepth) {
          grid[gy][gx] = 'A';
        } else if (d < sandDepth) {
          grid[gy][gx] = 'S';
        } else {
          grid[gy][gx] = 'P';
        }
      }
    }

    // Coastal hills & upland headland + forest grove opposite the bay
    paintHillCluster(
      grid,
      seed,
      rng,
      cx,
      cy,
      Math.round(totalCells * (0.06 + extraHill + rng() * 0.05)),
      oppSide,
      115,
    );
    paintForestGroves(
      grid,
      seed,
      rng,
      cx,
      cy,
      Math.round(totalCells * (0.09 + extraForest + rng() * 0.05)),
      (seaSide + 1) & 3,
      121,
    );

    if (node.riverside || rng() < 0.58) {
      const riverSide = (seaSide + (rng() < 0.5 ? 1 : 3)) & 3;
      carveRiver(grid, seed, rng, cx, cy, {
        addThinSand: true,
        addFertileBanks: true,
        preferredSide: riverSide,
        bendIntoSide: seaSide,
        shortStream: !node.riverside,
      });
    }

    // Inland ladang & sawah patches
    paintLadangPatches(
      grid,
      seed,
      rng,
      cx,
      cy,
      Math.round(totalCells * (0.11 + extraFarm + rng() * 0.06)),
      131,
    );
  } else if (terrain === 'hutan_hujan') {
    // Dominant lush rainforest (34-44%) with organic clearings, ladang, rocky hill ridge & stream
    const pocketCount = 3 + Math.floor(rng() * 3);
    const pockets: { x: number; y: number }[] = [];
    for (let i = 0; i < pocketCount; i++) {
      const px = 2 + Math.floor(rng() * (n - 4));
      const py = 2 + Math.floor(rng() * (n - 4));
      if (Math.hypot(px - cx, py - cy) >= 3.2) {
        pockets.push({ x: px, y: py });
      }
    }
    const clearingCount = 3 + Math.floor(rng() * 2);
    const clearings: { x: number; y: number }[] = [{ x: cx, y: cy }];
    for (let i = 0; i < clearingCount; i++) {
      clearings.push({
        x: 2 + Math.floor(rng() * (n - 4)),
        y: 2 + Math.floor(rng() * (n - 4)),
      });
    }

    const targetForest = Math.round(totalCells * (0.35 + extraForest + rng() * 0.08));
    const scored: { gx: number; gy: number; score: number }[] = [];
    for (let gy = 0; gy < n; gy++) {
      for (let gx = 0; gx < n; gx++) {
        if (isInCenterReserve(gx, gy, cx, cy)) continue;
        const edgeDist = Math.min(gx, gy, n - 1 - gx, n - 1 - gy);
        const edgeBonus = Math.max(0, 3.0 - edgeDist) * 0.14;
        const noise = fbmNoise2D(seed, gx, gy, 3.1, 201);
        let pocketBonus = 0;
        for (const p of pockets) {
          const d = Math.hypot(gx - p.x, gy - p.y);
          if (d < 3.6) pocketBonus = Math.max(pocketBonus, (3.6 - d) * 0.2);
        }
        let clearingPenalty = 0;
        for (const cl of clearings) {
          const d = Math.hypot(gx - cl.x, gy - cl.y);
          if (d < 3.0) clearingPenalty = Math.max(clearingPenalty, (3.0 - d) * 0.26);
        }
        scored.push({
          gx,
          gy,
          score: noise + edgeBonus + pocketBonus - clearingPenalty,
        });
      }
    }
    scored.sort((a, b) => b.score - a.score || a.gy - b.gy || a.gx - b.gx);
    for (let i = 0; i < Math.min(targetForest, scored.length); i++) {
      grid[scored[i].gy][scored[i].gx] = 'H';
    }

    // Forest hill ridge / rocky escarpment (6-11%)
    paintHillCluster(
      grid,
      seed,
      rng,
      cx,
      cy,
      Math.round(totalCells * (0.06 + extraHill + rng() * 0.05)),
      hillSide,
      219,
    );

    if (node.riverside || rng() < 0.62) {
      carveRiver(grid, seed, rng, cx, cy, {
        addThinSand: false,
        addFertileBanks: true,
        shortStream: !node.riverside,
      });
    }
    if (node.coastal) {
      applyThinCoastSand(grid, seed, primarySide, cx, cy);
    }

    // Ladang tepi hutan & small sawah clearing patches
    paintLadangPatches(
      grid,
      seed,
      rng,
      cx,
      cy,
      Math.round(totalCells * (0.1 + extraFarm + rng() * 0.05)),
      227,
    );
    if (countTiles(grid, ['T']) < 8) {
      const tx = cx + (rng() < 0.5 ? -3 : 3);
      const ty = cy + (rng() < 0.5 ? -3 : 3);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const gx = Math.max(1, Math.min(n - 2, tx + dx));
          const gy = Math.max(1, Math.min(n - 2, ty + dy));
          if (!isInCenterReserve(gx, gy, cx, cy) && (grid[gy][gx] === 'P' || grid[gy][gx] === 'L')) {
            grid[gy][gx] = 'T';
          }
        }
      }
    }
  } else if (terrain === 'savana') {
    // Open savanna plains (P) & dry ladang (L), rocky mesas/bukit (B), light forest clumps (H), oasis/river (A)
    paintHillCluster(
      grid,
      seed,
      rng,
      cx,
      cy,
      Math.round(totalCells * (0.11 + extraHill + rng() * 0.06)),
      hillSide,
      311,
    );

    paintForestGroves(
      grid,
      seed,
      rng,
      cx,
      cy,
      Math.round(totalCells * (0.07 + extraForest + rng() * 0.05)),
      secondarySide,
      317,
    );

    if (node.riverside) {
      carveRiver(grid, seed, rng, cx, cy, {
        addThinSand: false,
        addFertileBanks: true,
      });
    } else {
      // Savanna oasis / spring stream (3-7 tiles) with fertile sawah/ladang rim
      const poolSize = 3 + Math.floor(rng() * 4);
      let wx = rng() < 0.5 ? 3 + Math.floor(rng() * 3) : n - 4 - Math.floor(rng() * 3);
      let wy = rng() < 0.5 ? 3 + Math.floor(rng() * 3) : n - 4 - Math.floor(rng() * 3);
      if (isInCenterReserve(wx, wy, cx, cy)) {
        wx = 3;
        wy = n - 4;
      }
      const poolOffsets: readonly [number, number][] = [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
        [-1, 0],
        [0, -1],
      ];
      for (let i = 0; i < Math.min(poolSize, poolOffsets.length); i++) {
        const gx = wx + poolOffsets[i][0];
        const gy = wy + poolOffsets[i][1];
        if (gx >= 0 && gy >= 0 && gx < n && gy < n && !isInCenterReserve(gx, gy, cx, cy)) {
          grid[gy][gx] = 'A';
        }
      }
      // Small sawah oasis rim
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const gx = wx + dx;
          const gy = wy + dy;
          if (
            gx >= 0 &&
            gy >= 0 &&
            gx < n &&
            gy < n &&
            grid[gy][gx] === 'P' &&
            !isInCenterReserve(gx, gy, cx, cy) &&
            hash2D(seed, gx, gy, 329) < 0.45
          ) {
            grid[gy][gx] = 'T';
          }
        }
      }
    }

    paintLadangPatches(
      grid,
      seed,
      rng,
      cx,
      cy,
      Math.round(totalCells * (0.17 + extraFarm + rng() * 0.07)),
      337,
    );

    if (node.coastal) {
      applyThinCoastSand(grid, seed, primarySide, cx, cy);
    }
  } else if (terrain === 'pegunungan' || node.mountainPass) {
    // Dramatic highland ridges (B), mountain forests (H), terraced slopes (T) & ladang (L), central valley (P)
    const valleyHalfWidth = node.mountainPass ? 3.2 : 2.65;
    const valleySlope = (rng() - 0.5) * 0.3;
    const valleyWavePhase = rng() * Math.PI * 2;
    const rotateAxis = rng() < 0.4;

    for (let gy = 0; gy < n; gy++) {
      for (let gx = 0; gx < n; gx++) {
        const along = rotateAxis ? gx : gy;
        const across = rotateAxis ? gy : gx;
        const cAlong = rotateAxis ? cx : cy;
        const cAcross = rotateAxis ? cy : cx;

        const valleyCenter =
          cAcross +
          (along - cAlong) * valleySlope +
          Math.sin(along * 0.36 + valleyWavePhase) * 1.15;
        const distValley = Math.abs(across - valleyCenter);
        const ridgeNoise = fbmNoise2D(seed, gx, gy, 3.0, 401);
        const localWidth = valleyHalfWidth + (ridgeNoise - 0.5) * 1.25;

        const isUpperRidge = along <= 1 || (along === 2 && ridgeNoise > 0.46);

        if (isUpperRidge) {
          if (node.mountainPass && distValley <= 2.0) {
            grid[gy][gx] = 'P';
          } else {
            grid[gy][gx] = ridgeNoise > 0.42 ? 'B' : 'H';
          }
        } else if (distValley <= localWidth) {
          grid[gy][gx] = ridgeNoise > 0.68 ? 'L' : 'P';
        } else if (distValley <= localWidth + 2.3) {
          grid[gy][gx] = ridgeNoise > 0.36 ? 'T' : 'L';
        } else {
          grid[gy][gx] = ridgeNoise > 0.38 ? 'B' : 'H';
        }
      }
    }

    if (node.riverside || rng() < 0.55) {
      carveRiver(grid, seed, rng, cx, cy, {
        addThinSand: false,
        addFertileBanks: true,
        shortStream: !node.riverside,
      });
    }
    if (node.coastal) {
      applyThinCoastSand(grid, seed, primarySide, cx, cy);
    }
  } else if (terrain === 'rawa') {
    // Marsh waterways (20-30% A), mangrove forest fringes (H), dry padang/ladang/sawah islands, dry hillocks (B)
    for (let gy = 0; gy < n; gy++) {
      for (let gx = 0; gx < n; gx++) {
        const edgeDist = Math.min(gx, gy, n - 1 - gx, n - 1 - gy);
        const mangroveNoise = fbmNoise2D(seed, gx, gy, 2.8, 501);
        if (edgeDist === 0 && mangroveNoise > 0.24) {
          grid[gy][gx] = 'H';
        } else if (edgeDist === 1 && mangroveNoise > 0.54) {
          grid[gy][gx] = 'H';
        } else if (edgeDist === 2 && mangroveNoise > 0.72) {
          grid[gy][gx] = 'H';
        }
      }
    }

    const targetWater = Math.round(totalCells * (0.23 + rng() * 0.07));
    const waterCandidates: { gx: number; gy: number; score: number }[] = [];
    const pocketCount = 5 + Math.floor(rng() * 3);
    const pockets: { x: number; y: number }[] = [];
    for (let i = 0; i < pocketCount; i++) {
      const px = 1 + Math.floor(rng() * (n - 2));
      const py = 1 + Math.floor(rng() * (n - 2));
      if (!isInCenterReserve(px, py, cx, cy)) {
        pockets.push({ x: px, y: py });
      }
    }

    for (let gy = 0; gy < n; gy++) {
      for (let gx = 0; gx < n; gx++) {
        if (isInCenterReserve(gx, gy, cx, cy)) continue;
        const onSpoke =
          (Math.abs(gx - cx) <= 1 && Math.abs(gy - cy) <= 4) ||
          (Math.abs(gy - cy) <= 1 && Math.abs(gx - cx) <= 4);
        const noise = fbmNoise2D(seed, gx, gy, 2.6, 502);
        let pocketBoost = 0;
        for (const p of pockets) {
          const d = Math.hypot(gx - p.x, gy - p.y);
          if (d < 3.2) pocketBoost = Math.max(pocketBoost, (3.2 - d) * 0.24);
        }
        const edgePenalty = grid[gy][gx] === 'H' ? 0.32 : 0;
        const spokePenalty = onSpoke ? 0.3 : 0;
        waterCandidates.push({
          gx,
          gy,
          score: noise + pocketBoost - edgePenalty - spokePenalty,
        });
      }
    }
    waterCandidates.sort((a, b) => b.score - a.score || a.gy - b.gy || a.gx - b.gx);
    for (let i = 0; i < Math.min(targetWater, waterCandidates.length); i++) {
      grid[waterCandidates[i].gy][waterCandidates[i].gx] = 'A';
    }

    if (node.riverside) {
      carveRiver(grid, seed, rng, cx, cy, {
        addThinSand: false,
        addFertileBanks: true,
        shortStream: true,
      });
    }
    if (node.coastal) {
      applyThinCoastSand(grid, seed, primarySide, cx, cy);
    }

    // Dry elevated hillocks (B) + tidal ladang (L) & sawah (T)
    paintHillCluster(
      grid,
      seed,
      rng,
      cx,
      cy,
      Math.round(totalCells * (0.04 + extraHill + rng() * 0.04)),
      hillSide,
      519,
    );
    paintLadangPatches(
      grid,
      seed,
      rng,
      cx,
      cy,
      Math.round(totalCells * (0.1 + extraFarm + rng() * 0.05)),
      523,
    );

    applyCenterPendopoClearing(grid, cx, cy);
    ensureLandConnectivity(grid, 'P');
  } else {
    // 'sawah' (and default fertile heartland): rich mix of Sawah (T), Ladang (L), Hutan (H), Bukit (B), & Sungai (A)
    const forestSideA = primarySide;
    const forestSideB = (primarySide + 1) & 3;
    for (let gy = 0; gy < n; gy++) {
      for (let gx = 0; gx < n; gx++) {
        if (isInCenterReserve(gx, gy, cx, cy)) continue;
        const dA = distFromSide(gx, gy, forestSideA, n);
        const dB = distFromSide(gx, gy, forestSideB, n);
        const nVal = fbmNoise2D(seed, gx, gy, 3.1, 601);
        if ((dA <= 1 && nVal > 0.34) || (dA === 2 && nVal > 0.68) || (dB === 0 && nVal > 0.48)) {
          grid[gy][gx] = 'H';
        }
      }
    }

    // Low rolling highland hill (B) on a far flank (5-10%)
    paintHillCluster(
      grid,
      seed,
      rng,
      cx,
      cy,
      Math.round(totalCells * (0.06 + extraHill + rng() * 0.05)),
      hillSide,
      613,
    );

    // Broad terraced Sawah bands (25-34%) + Ladang clearings (15-22%)
    const targetTerrace = Math.round(totalCells * (0.26 + extraFarm + rng() * 0.07));
    const terraceCandidates: { gx: number; gy: number; score: number }[] = [];
    for (let gy = 0; gy < n; gy++) {
      for (let gx = 0; gx < n; gx++) {
        if (isInCenterReserve(gx, gy, cx, cy) || grid[gy][gx] === 'H' || grid[gy][gx] === 'B') continue;
        const distCenter = Math.hypot(gx - (cx + 0.5), gy - (cy + 0.5));
        const noise = fbmNoise2D(seed, gx, gy, 3.8, 602);
        const ringBonus = distCenter >= 2.8 ? 0.34 : -0.45;
        terraceCandidates.push({ gx, gy, score: noise + ringBonus });
      }
    }
    terraceCandidates.sort((a, b) => b.score - a.score || a.gy - b.gy || a.gx - b.gx);
    for (let i = 0; i < Math.min(targetTerrace, terraceCandidates.length); i++) {
      grid[terraceCandidates[i].gy][terraceCandidates[i].gx] = 'T';
    }

    if (node.riverside || rng() < 0.72) {
      carveRiver(grid, seed, rng, cx, cy, {
        addThinSand: false,
        addFertileBanks: true,
        shortStream: !node.riverside,
      });
    }
    if (node.coastal) {
      const coastSide = (forestSideA + 2) & 3;
      applyThinCoastSand(grid, seed, coastSide, cx, cy);
    }

    paintLadangPatches(
      grid,
      seed,
      rng,
      cx,
      cy,
      Math.round(totalCells * (0.15 + rng() * 0.06)),
      629,
    );
  }

  // Ensure every node gets at least minimal variance of hills (B), forest (H), and ladang/sawah (L/T)
  if (countTiles(grid, ['B']) < 6) {
    paintHillCluster(grid, seed, rng, cx, cy, 8, hillSide, 701);
  }
  if (countTiles(grid, ['H']) < 8) {
    paintForestGroves(grid, seed, rng, cx, cy, 10, secondarySide, 709);
  }
  if (countTiles(grid, ['L']) < 8) {
    paintLadangPatches(grid, seed, rng, cx, cy, 12, 719);
  }

  // Final hard guarantees for EVERY generated node:
  applyCenterPendopoClearing(grid, cx, cy);
  ensureLandConnectivity(grid, 'P');
  ensureMinBuildableTiles(grid, MIN_BUILDABLE_TILES, 82);

  return grid.map((row) => row.join(''));
}

/**
 * Migrates a legacy smaller tileRows grid (e.g. 14x14) into the enlarged 18x18 grid.
 * Preserves the entire old interior verbatim centered at (offset, offset) so all existing
 * buildings keep 100% valid terrain footprints and waterfront adjacency, while filling the
 * new outer border ring with deterministic node terrain.
 */
export function expandLegacyTileRows(
  oldRows: readonly string[],
  node?: VillageGeneratorNode,
): { tileRows: string[]; offset: number } {
  const oldH = oldRows.length;
  const oldW = oldRows[0]?.length ?? 0;
  if (oldH === VILLAGE_GRID_SIZE && oldW === VILLAGE_GRID_SIZE) {
    return { tileRows: [...oldRows], offset: 0 };
  }

  const offset = Math.max(0, Math.floor((VILLAGE_GRID_SIZE - oldH) / 2));
  const bgRows = node ? generateVillageTileRows(node) : [...VILLAGE_TILE_ROWS];
  const grid: VillageTileType[][] = bgRows.map((row) =>
    row.split('').map((ch) => (VALID_TILE_CHARS.has(ch) ? (ch as VillageTileType) : 'P')),
  );

  const innerProtected = new Set<string>();
  for (let y = 0; y < oldH; y++) {
    const row = oldRows[y] ?? '';
    for (let x = 0; x < row.length; x++) {
      const gx = x + offset;
      const gy = y + offset;
      if (gx >= 0 && gy >= 0 && gx < VILLAGE_GRID_SIZE && gy < VILLAGE_GRID_SIZE) {
        const ch = row[x];
        grid[gy][gx] = VALID_TILE_CHARS.has(ch) ? (ch as VillageTileType) : 'P';
        innerProtected.add(`${gx},${gy}`);
      }
    }
  }

  ensureLandConnectivity(grid, 'P', innerProtected);
  ensureMinBuildableTiles(grid, MIN_BUILDABLE_TILES, 78, innerProtected);

  return {
    tileRows: grid.map((r) => r.join('')),
    offset,
  };
}

// =========================================================================
// DETERMINISTIC PER-NODE INTERIOR RESOURCE DEPOSITS
// =========================================================================

function pickDepositSpot(
  candidates: { gx: number; gy: number; score: number }[],
  usedSpots: { gx: number; gy: number }[],
  minDist: number,
): { gx: number; gy: number } | null {
  for (const c of candidates) {
    const tooClose = usedSpots.some(
      (u) => Math.max(Math.abs(u.gx - c.gx), Math.abs(u.gy - c.gy)) < minDist,
    );
    if (!tooClose) return { gx: c.gx, gy: c.gy };
  }
  return null;
}

/**
 * Deterministically spawns resource deposits tied to interior terrain tiles:
 * - kayu from H (Hutan)
 * - pangan from T/L (Sawah / Ladang, prioritizing proximity to Sungai A)
 * - batu from B (Bukit / Dataran Tinggi)
 * - besi from B (in pegunungan / tambang or rare mineral veins)
 * - garam from S (Pasir Pesisir near A)
 * - rempah from H/L (in rempah / hutan_hujan nodes)
 */
export function generateNodeDeposits(
  node: VillageGeneratorNode,
  tileRows: readonly string[],
  occupiedTiles?: ReadonlySet<string>,
): NodeResourceDeposit[] {
  const n = tileRows.length;
  const seed = hashStringSeed(
    `dep::${node.id}::${node.terrain}::${node.type ?? ''}::${node.riverside ? 1 : 0}${node.coastal ? 1 : 0}`,
  );
  const rng = createSeededRng(seed);
  const center = (n - 1) / 2;

  const isReserved = (gx: number, gy: number): boolean => {
    if (occupiedTiles?.has(`${gx},${gy}`)) return true;
    // Keep very center 2x2 Balai spot clear so Balai Agung doesn't spawn directly on top of a deposit
    return Math.abs(gx - center) < 1.6 && Math.abs(gy - center) < 1.6;
  };

  const candidatesByType: Record<NodeDepositType, { gx: number; gy: number; score: number; tile: VillageTileType }[]> = {
    kayu: [],
    pangan: [],
    batu: [],
    besi: [],
    garam: [],
    rempah: [],
  };

  for (let gy = 0; gy < n; gy++) {
    for (let gx = 0; gx < n; gx++) {
      if (isReserved(gx, gy)) continue;
      const tile = getVillageTileType(gx, gy, tileRows);
      const jitter = hash2D(seed, gx, gy, 901) * 0.45;

      if (tile === 'H') {
        const edgePref = Math.min(gx, gy, n - 1 - gx, n - 1 - gy) <= 3 ? 0.2 : 0;
        candidatesByType.kayu.push({ gx, gy, score: 1.0 + edgePref + jitter, tile });
        if (node.type === 'rempah' || node.terrain === 'hutan_hujan') {
          candidatesByType.rempah.push({ gx, gy, score: 0.95 + jitter, tile });
        }
      } else if (tile === 'T' || tile === 'L') {
        const waterDist = minDistanceToTileType(gx, gy, 'A', tileRows, 4);
        const riverBonus = waterDist <= 1 ? 0.9 : waterDist <= 2 ? 0.55 : waterDist <= 3 ? 0.25 : 0;
        const tileBonus = tile === 'T' ? 0.25 : 0.15;
        candidatesByType.pangan.push({
          gx,
          gy,
          score: 0.8 + riverBonus + tileBonus + jitter,
          tile,
        });
        if (node.type === 'rempah' && tile === 'L') {
          candidatesByType.rempah.push({ gx, gy, score: 0.9 + jitter, tile });
        }
      } else if (tile === 'B') {
        const hillNeighbors =
          (getVillageTileType(gx + 1, gy, tileRows) === 'B' ? 1 : 0) +
          (getVillageTileType(gx - 1, gy, tileRows) === 'B' ? 1 : 0) +
          (getVillageTileType(gx, gy + 1, tileRows) === 'B' ? 1 : 0) +
          (getVillageTileType(gx, gy - 1, tileRows) === 'B' ? 1 : 0);
        candidatesByType.batu.push({ gx, gy, score: 0.9 + hillNeighbors * 0.12 + jitter, tile });
        if (node.terrain === 'pegunungan' || node.type === 'tambang' || hash2D(seed, gx, gy, 913) > 0.65) {
          candidatesByType.besi.push({ gx, gy, score: 0.85 + hillNeighbors * 0.14 + jitter, tile });
        }
      } else if (tile === 'S') {
        const nearWater = isVillageTileAdjacentToWater(gx, gy, tileRows);
        if (nearWater || node.terrain === 'pesisir' || node.coastal || node.type === 'garam') {
          candidatesByType.garam.push({
            gx,
            gy,
            score: (nearWater ? 1.1 : 0.65) + jitter,
            tile,
          });
        }
      }
    }
  }

  for (const key of DEPOSIT_ORDER) {
    candidatesByType[key].sort((a, b) => b.score - a.score || a.gy - b.gy || a.gx - b.gx);
  }

  // Decide target quota per deposit type based on node terrain & type
  const quotas: Record<NodeDepositType, number> = {
    kayu: node.terrain === 'hutan_hujan' || node.type === 'hutan' ? 3 : 2,
    pangan:
      node.terrain === 'sawah' || node.type === 'lumbung' || node.riverside
        ? 3
        : 2,
    batu: node.terrain === 'pegunungan' || node.type === 'tambang' ? 3 : 2,
    besi:
      node.terrain === 'pegunungan' || node.type === 'tambang'
        ? 2
        : rng() < 0.38
          ? 1
          : 0,
    garam:
      node.type === 'garam'
        ? 2
        : node.terrain === 'pesisir' || node.coastal
          ? 1
          : 0,
    rempah:
      node.type === 'rempah'
        ? 2
        : node.terrain === 'hutan_hujan' && rng() < 0.55
          ? 1
          : 0,
  };

  const deposits: NodeResourceDeposit[] = [];
  const usedSpots: { gx: number; gy: number }[] = [];

  const computeQuantity = (type: NodeDepositType, gx: number, gy: number): number => {
    const roll = hash2D(seed, gx, gy, 955);
    let baseMin = 160;
    let baseMax = 340;
    if (type === 'kayu') {
      baseMin = node.terrain === 'hutan_hujan' || node.type === 'hutan' ? 240 : 160;
      baseMax = node.terrain === 'hutan_hujan' || node.type === 'hutan' ? 440 : 320;
    } else if (type === 'pangan') {
      const nearRiver = minDistanceToTileType(gx, gy, 'A', tileRows, 2) <= 2;
      baseMin = node.terrain === 'sawah' || node.type === 'lumbung' || nearRiver ? 240 : 170;
      baseMax = node.terrain === 'sawah' || node.type === 'lumbung' || nearRiver ? 480 : 340;
    } else if (type === 'batu') {
      baseMin = node.terrain === 'pegunungan' || node.type === 'tambang' ? 220 : 150;
      baseMax = node.terrain === 'pegunungan' || node.type === 'tambang' ? 420 : 300;
    } else if (type === 'besi') {
      baseMin = node.terrain === 'pegunungan' || node.type === 'tambang' ? 180 : 110;
      baseMax = node.terrain === 'pegunungan' || node.type === 'tambang' ? 340 : 220;
    } else if (type === 'garam') {
      baseMin = node.type === 'garam' ? 200 : 130;
      baseMax = node.type === 'garam' ? 380 : 260;
    } else if (type === 'rempah') {
      baseMin = node.type === 'rempah' ? 180 : 110;
      baseMax = node.type === 'rempah' ? 340 : 220;
    }
    const raw = baseMin + roll * (baseMax - baseMin);
    return Math.round(raw / 10) * 10;
  };

  // Round-robin placement so every eligible resource type gets representation before secondaries
  const maxRounds = 3;
  for (let round = 0; round < maxRounds; round++) {
    for (const depType of DEPOSIT_ORDER) {
      const currentOfType = deposits.filter((d) => d.type === depType).length;
      if (currentOfType >= quotas[depType]) continue;
      if (deposits.length >= 11) break;

      const list = candidatesByType[depType];
      const chosen = pickDepositSpot(list, usedSpots, 3) ?? pickDepositSpot(list, usedSpots, 2);
      if (!chosen) continue;

      const tile = getVillageTileType(chosen.gx, chosen.gy, tileRows);
      const qty = computeQuantity(depType, chosen.gx, chosen.gy);
      usedSpots.push(chosen);
      deposits.push({
        id: `dep_${node.id}_${depType}_${deposits.length + 1}`,
        type: depType,
        gx: chosen.gx,
        gy: chosen.gy,
        quantity: qty,
        maxQuantity: qty,
        terrainTile: tile,
      });
    }
  }

  return deposits;
}

const interiorPreviewCache = new Map<
  string,
  { tileRows: string[]; deposits: NodeResourceDeposit[] }
>();

/**
 * Returns deterministic interior tileRows and resource deposits for any world node
 * (cached per node signature so World Map inspector panels stay fast).
 */
export function getDeterministicNodeInteriorPreview(
  node: VillageGeneratorNode,
): { tileRows: string[]; deposits: NodeResourceDeposit[] } {
  const key = `${node.id}|${node.terrain}|${node.riverside ? 1 : 0}|${node.coastal ? 1 : 0}|${node.mountainPass ? 1 : 0}|${node.type ?? ''}`;
  const cached = interiorPreviewCache.get(key);
  if (cached) return cached;

  const tileRows = generateVillageTileRows(node);
  const deposits = generateNodeDeposits(node, tileRows);
  const result = { tileRows, deposits };
  interiorPreviewCache.set(key, result);
  return result;
}

