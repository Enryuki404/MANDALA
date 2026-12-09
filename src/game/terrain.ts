import { GameState, MapNode, ResourceType, TerrainType, UnitType } from './types';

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
// DESAKU LOCAL TERRAIN TILES (14x14 isometric grid on village-bg.jpg)
// P = Padang rumput, H = Hutan tepi, A = Air/Sungai, T = Terasering Sawah, S = Pasir Pesisir
// =========================================================================

export type VillageTileType = 'P' | 'H' | 'A' | 'T' | 'S';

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
  H: {
    type: 'H',
    name: 'Tepi Hutan',
    icon: '🌴',
    color: '#2d7a46',
    rule: 'Penggergajian (+25% Kayu), Menara, Tembok, Jalan (Dermaga bila tepi air)',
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
    name: 'Terasering Subak',
    icon: '🌾',
    color: '#7FB069',
    rule: 'Khusus Sawah (+25% Beras)',
  },
  S: {
    type: 'S',
    name: 'Pasir Pesisir',
    icon: '🏖️',
    color: '#ecd29a',
    rule: 'Dermaga (+25% Garam), Pasar, Menara, Tembok & Jalan',
  },
};

// Rows = gy (0..13, top-right to bottom-left), Cols = gx (0..13, top-left to bottom-right)
// Synchronized with public/assets/village-bg.jpg:
// - Top-left forest edge: H
// - Upper-right & right river channel: A (river water) & S (riverbank/beach)
// - Bottom-right sandy beach: S
// - Bottom-left rice terraces: T
export const VILLAGE_TILE_ROWS: readonly string[] = [
  'HHHHSAAAASSSSA', // gy 0: top forest (0..3), river bank (4, 9..12), upper river & right bend (5..8, 13)
  'HHHHPPPPPPPPSA', // gy 1: top forest (0..3), meadow (4..11), right riverbank (12), river (13)
  'HHPPPPPPPPPPSA', // gy 2: top forest (0..1), meadow (2..11), right riverbank (12), river (13)
  'HPPPPPPPPPPPSA', // gy 3: top forest (0), meadow (1..11), right riverbank (12), river (13)
  'PPPPPPPPPPPPSS', // gy 4: meadow (0..11), right riverbank (12..13)
  'PPPPPPPPPPPPSS', // gy 5: meadow (0..11), right riverbank (12..13)
  'PPPPPPPPPPPPSS', // gy 6: meadow (0..11), right riverbank (12..13)
  'TPPPPPPPPPPPSS', // gy 7: terrace (0), meadow (1..11), right riverbank/beach (12..13)
  'TTPPPPPPPPPPSS', // gy 8: terrace (0..1), meadow (2..11), beach approach (12..13)
  'TTTPPPPPPPPPSS', // gy 9: terrace (0..2), meadow (3..11), beach edge (12..13)
  'TTTTPPPPPPPSSS', // gy 10: terrace (0..3), meadow (4..10), bottom-right beach (11..13)
  'TTTTPPPPPPPSSS', // gy 11: terrace (0..3), meadow (4..10), bottom-right beach (11..13)
  'TTTTPPPPPPPPSS', // gy 12: terrace (0..3), meadow (4..11), bottom-right beach (12..13)
  'TTTTPPPPPPPPPP', // gy 13: terrace (0..3), meadow (4..13)
];

const VILLAGE_GRID_SIZE = VILLAGE_TILE_ROWS.length;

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
  return row[gx] as VillageTileType;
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

// =========================================================================
// DETERMINISTIC PER-NODE VILLAGE TERRAIN GENERATOR (14x14)
// =========================================================================

export type VillageGeneratorNode = Pick<
  MapNode,
  'id' | 'terrain' | 'riverside' | 'coastal' | 'mountainPass'
>;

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

function distFromSide(gx: number, gy: number, side: number): number {
  switch (side & 3) {
    case 0:
      return gy;
    case 1:
      return VILLAGE_GRID_SIZE - 1 - gx;
    case 2:
      return VILLAGE_GRID_SIZE - 1 - gy;
    default:
      return gx;
  }
}

function isInCenterReserve(gx: number, gy: number, cx: number, cy: number): boolean {
  return gx >= cx - 1 && gx <= cx + 1 && gy >= cy - 1 && gy <= cy + 1;
}

function countTiles(grid: VillageTileType[][], types: readonly VillageTileType[]): number {
  let total = 0;
  for (let gy = 0; gy < VILLAGE_GRID_SIZE; gy++) {
    for (let gx = 0; gx < VILLAGE_GRID_SIZE; gx++) {
      if (types.includes(grid[gy][gx])) total++;
    }
  }
  return total;
}

function getLandComponents(grid: VillageTileType[][]): [number, number][][] {
  const visited: boolean[][] = Array.from({ length: VILLAGE_GRID_SIZE }, () =>
    Array(VILLAGE_GRID_SIZE).fill(false),
  );
  const components: [number, number][][] = [];
  const dirs: readonly [number, number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  for (let gy = 0; gy < VILLAGE_GRID_SIZE; gy++) {
    for (let gx = 0; gx < VILLAGE_GRID_SIZE; gx++) {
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
          if (
            nx >= 0 &&
            ny >= 0 &&
            nx < VILLAGE_GRID_SIZE &&
            ny < VILLAGE_GRID_SIZE &&
            !visited[ny][nx] &&
            grid[ny][nx] !== 'A'
          ) {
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
function ensureLandConnectivity(grid: VillageTileType[][], bridgeTile: VillageTileType = 'P'): void {
  const dirs: readonly [number, number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  for (let guard = 0; guard < 32; guard++) {
    const comps = getLandComponents(grid);
    if (comps.length <= 1) return;

    comps.sort((a, b) => b.length - a.length);
    const mainSet = new Set<string>(comps[0].map(([x, y]) => `${x},${y}`));
    const targetSet = new Set<string>(comps[1].map(([x, y]) => `${x},${y}`));

    // Shortest path from main component to the next component through water tiles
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
        if (nx < 0 || ny < 0 || nx >= VILLAGE_GRID_SIZE || ny >= VILLAGE_GRID_SIZE) continue;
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
    while (trace) {
      if (!mainSet.has(trace) && !targetSet.has(trace)) {
        const [tx, ty] = trace.split(',').map(Number);
        if (grid[ty][tx] === 'A') {
          grid[ty][tx] = bridgeTile;
        }
      }
      trace = parent.get(trace) ?? null;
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
    preferredSide?: number;
    bendIntoSide?: number;
    shortStream?: boolean;
  },
): void {
  const n = VILLAGE_GRID_SIZE;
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

  // Keep the main channel offset away from the central Pendopo 3x3 reserve
  const baseLane = sideBias === 0 ? 1 + Math.floor(rng() * 3) : n - 2 - Math.floor(rng() * 3);
  const slope = (rng() - 0.5) * 0.45;
  const waveFreq = 0.35 + rng() * 0.25;
  const wavePhase = rng() * Math.PI * 2;
  const waveAmp = 0.9 + rng() * 0.9;

  // Choose where the natural land detour gap sits so the river feels continuous yet passable
  const startStep = options.shortStream ? 2 + Math.floor(rng() * 2) : 0;
  const endStep = options.shortStream
    ? n - 2 - Math.floor(rng() * 2)
    : options.bendIntoSide !== undefined
      ? n - 1
      : n - 2; // leave 1-tile detour at far end so land connects naturally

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

    // Nudge around central Pendopo reserve if the bend gets too close
    if (isInCenterReserve(gx, gy, cx, cy)) {
      coord = sideBias === 0 ? Math.max(0, (horizontal ? cy : cx) - 2) : Math.min(n - 1, (horizontal ? cy : cx) + 2);
    }

    const fx = horizontal ? step : coord;
    const fy = horizontal ? coord : step;
    riverCells.push([fx, fy]);

    // Connect diagonal steps with a 4-way elbow tile so the river channel looks continuous
    if (prevCoord !== null && Math.abs(coord - prevCoord) >= 1) {
      const midStep = step;
      const mx = horizontal ? midStep : prevCoord;
      const my = horizontal ? prevCoord : midStep;
      if (!isInCenterReserve(mx, my, cx, cy)) {
        riverCells.push([mx, my]);
      }
    }
    prevCoord = coord;
  }

  for (const [rx, ry] of riverCells) {
    if (!isInCenterReserve(rx, ry, cx, cy)) {
      grid[ry][rx] = 'A';
    }
  }

  if (options.addThinSand) {
    const dirs: readonly [number, number][] = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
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
}

function applyThinCoastSand(
  grid: VillageTileType[][],
  seed: number,
  side: number,
  cx: number,
  cy: number,
): void {
  const n = VILLAGE_GRID_SIZE;
  for (let gy = 0; gy < n; gy++) {
    for (let gx = 0; gx < n; gx++) {
      if (isInCenterReserve(gx, gy, cx, cy)) continue;
      if (grid[gy][gx] === 'A') continue;
      const d = distFromSide(gx, gy, side);
      if (d === 0 && hash2D(seed, gx, gy, 303) < 0.88) {
        grid[gy][gx] = 'S';
      } else if (d === 1 && hash2D(seed, gx, gy, 304) < 0.22) {
        grid[gy][gx] = 'S';
      }
    }
  }
}

function applyCenterPendopoClearing(grid: VillageTileType[][], cx: number, cy: number): void {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const gx = cx + dx;
      const gy = cy + dy;
      if (gx >= 0 && gy >= 0 && gx < VILLAGE_GRID_SIZE && gy < VILLAGE_GRID_SIZE) {
        grid[gy][gx] = 'P';
      }
    }
  }
}

function ensureMinBuildableTiles(grid: VillageTileType[][], minCount: number): void {
  let buildable = countTiles(grid, ['P', 'T']);
  if (buildable >= minCount) return;

  const candidates: { gx: number; gy: number; priority: number; dist: number }[] = [];
  for (let gy = 0; gy < VILLAGE_GRID_SIZE; gy++) {
    for (let gx = 0; gx < VILLAGE_GRID_SIZE; gx++) {
      const t = grid[gy][gx];
      if (t === 'P' || t === 'T') continue;
      const priority = t === 'H' ? 0 : t === 'S' ? 1 : 2;
      const dist = Math.hypot(gx - 6.5, gy - 6.5);
      candidates.push({ gx, gy, priority, dist });
    }
  }
  candidates.sort((a, b) => a.priority - b.priority || a.dist - b.dist || a.gy - b.gy || a.gx - b.gx);

  for (const c of candidates) {
    if (buildable >= minCount) break;
    grid[c.gy][c.gx] = 'P';
    buildable++;
  }
}

function generateClassicVariant(seed: number): VillageTileType[][] {
  const n = VILLAGE_GRID_SIZE;
  const flipX = (seed & 1) !== 0;
  const flipY = (seed & 2) !== 0;
  const transpose = (seed & 4) !== 0;
  const grid: VillageTileType[][] = Array.from({ length: n }, () => Array<VillageTileType>(n).fill('P'));

  for (let gy = 0; gy < n; gy++) {
    for (let gx = 0; gx < n; gx++) {
      let sx = flipX ? n - 1 - gx : gx;
      let sy = flipY ? n - 1 - gy : gy;
      if (transpose) {
        const tmp = sx;
        sx = sy;
        sy = tmp;
      }
      grid[gy][gx] = VILLAGE_TILE_ROWS[sy][sx] as VillageTileType;
    }
  }
  return grid;
}

/**
 * Generates a deterministic 14x14 village terrain layout tailored to a world node's
 * geography (terrain, riverside, coastal, mountainPass) seeded purely from `node.id`.
 *
 * Guarantees for every node:
 * - Exactly 14 rows of 14 valid tile chars (P/H/A/T/S)
 * - At least 55 buildable tiles (P or T)
 * - Single 4-connected land component (water A never splits land without a detour)
 * - A central cluster of P tiles around the middle for initial Pendopo placement
 */
export function generateVillageTileRows(node: VillageGeneratorNode): string[] {
  const n = VILLAGE_GRID_SIZE;
  const totalCells = n * n;
  const seed = hashStringSeed(node.id);
  const rng = createSeededRng(seed);

  // Pick a deterministic central anchor near the middle of the 14x14 grid (5..7)
  const cx = 5 + Math.floor(rng() * 3);
  const cy = 5 + Math.floor(rng() * 3);

  const grid: VillageTileType[][] = Array.from({ length: n }, () =>
    Array<VillageTileType>(n).fill('P'),
  );

  const primarySide = Math.floor(rng() * 4);
  const terrain = node.terrain;

  if (terrain === 'pesisir') {
    // Sea water along one chosen side, wide sandy beach along the shore, meadow inland, light forest opposite
    const seaSide = primarySide;
    const oppSide = (seaSide + 2) & 3;
    for (let gy = 0; gy < n; gy++) {
      for (let gx = 0; gx < n; gx++) {
        const d = distFromSide(gx, gy, seaSide);
        const wave = smoothNoise2D(seed, gx, gy, 3.2, 101);
        const seaDepth = 1.9 + wave * 1.45;
        const sandDepth = seaDepth + 1.35 + smoothNoise2D(seed, gx, gy, 2.8, 102) * 1.15;
        if (d < seaDepth) {
          grid[gy][gx] = 'A';
        } else if (d < sandDepth) {
          grid[gy][gx] = 'S';
        } else {
          const dOpp = distFromSide(gx, gy, oppSide);
          if (dOpp <= 2 && smoothNoise2D(seed, gx, gy, 2.5, 103) > 0.56) {
            grid[gy][gx] = 'H';
          } else {
            grid[gy][gx] = 'P';
          }
        }
      }
    }

    if (node.riverside) {
      const riverSide = (seaSide + (rng() < 0.5 ? 1 : 3)) & 3;
      carveRiver(grid, seed, rng, cx, cy, {
        addThinSand: true,
        preferredSide: riverSide,
        bendIntoSide: seaSide,
      });
    }
  } else if (terrain === 'hutan_hujan') {
    // Dominant forest 40-55% including interior pockets, small meadow clearings, A only if riverside, S only if coastal
    const pocketCount = 3 + Math.floor(rng() * 2);
    const pockets: { x: number; y: number }[] = [];
    for (let i = 0; i < pocketCount; i++) {
      const px = 2 + Math.floor(rng() * (n - 4));
      const py = 2 + Math.floor(rng() * (n - 4));
      if (Math.hypot(px - cx, py - cy) >= 2.5) {
        pockets.push({ x: px, y: py });
      }
    }
    const clearingCount = 2 + Math.floor(rng() * 2);
    const clearings: { x: number; y: number }[] = [{ x: cx, y: cy }];
    for (let i = 0; i < clearingCount; i++) {
      clearings.push({
        x: 2 + Math.floor(rng() * (n - 4)),
        y: 2 + Math.floor(rng() * (n - 4)),
      });
    }

    const targetForest = Math.round(totalCells * (0.44 + rng() * 0.08)); // 44% - 52%
    const scored: { gx: number; gy: number; score: number }[] = [];
    for (let gy = 0; gy < n; gy++) {
      for (let gx = 0; gx < n; gx++) {
        if (isInCenterReserve(gx, gy, cx, cy)) continue;
        const edgeDist = Math.min(gx, gy, n - 1 - gx, n - 1 - gy);
        const edgeBonus = Math.max(0, 2.5 - edgeDist) * 0.16;
        const noise = smoothNoise2D(seed, gx, gy, 2.6, 201);
        let pocketBonus = 0;
        for (const p of pockets) {
          const d = Math.hypot(gx - p.x, gy - p.y);
          if (d < 3.0) pocketBonus = Math.max(pocketBonus, (3.0 - d) * 0.22);
        }
        let clearingPenalty = 0;
        for (const cl of clearings) {
          const d = Math.hypot(gx - cl.x, gy - cl.y);
          if (d < 2.6) clearingPenalty = Math.max(clearingPenalty, (2.6 - d) * 0.28);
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

    // Occasional very small terrace patch (0-5 tiles) at clearing edge
    if (rng() < 0.45) {
      const tx = cx + (rng() < 0.5 ? -2 : 2);
      const ty = cy + (rng() < 0.5 ? -2 : 2);
      for (let dy = 0; dy <= 1; dy++) {
        for (let dx = 0; dx <= 1; dx++) {
          const gx = Math.max(1, Math.min(n - 2, tx + dx));
          const gy = Math.max(1, Math.min(n - 2, ty + dy));
          if (!isInCenterReserve(gx, gy, cx, cy) && grid[gy][gx] === 'P') {
            grid[gy][gx] = 'T';
          }
        }
      }
    }

    if (node.riverside) {
      // Rainforest: S only when coastal
      carveRiver(grid, seed, rng, cx, cy, { addThinSand: false });
    }
    if (node.coastal) {
      applyThinCoastSand(grid, seed, primarySide, cx, cy);
    }

    // Keep H within 40-55% if river/coast overwrote forest edge
    let hCount = countTiles(grid, ['H']);
    const minForest = Math.ceil(totalCells * 0.4);
    if (hCount < minForest) {
      for (const item of scored) {
        if (hCount >= minForest) break;
        if (grid[item.gy][item.gx] === 'P' && countTiles(grid, ['P', 'T']) > 62) {
          grid[item.gy][item.gx] = 'H';
          hCount++;
        }
      }
    }
  } else if (terrain === 'savana') {
    // Very open dry meadow P, max ~8% small H clumps, no T, 0-3 tile waterhole (or river if riverside), S only if coastal
    const maxForest = Math.floor(totalCells * 0.08); // 15 tiles max
    const clumpCount = 2 + Math.floor(rng() * 3); // 2-4 small clumps
    let placedH = 0;
    for (let i = 0; i < clumpCount && placedH < maxForest; i++) {
      const bx = 1 + Math.floor(rng() * (n - 2));
      const by = 1 + Math.floor(rng() * (n - 2));
      if (isInCenterReserve(bx, by, cx, cy)) continue;
      const clumpSize = 2 + Math.floor(rng() * 3); // 2-4 tiles
      const offsets: readonly [number, number][] = [
        [0, 0],
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ];
      for (let k = 0; k < clumpSize && placedH < maxForest; k++) {
        const [ox, oy] = offsets[(k + i) % offsets.length];
        const gx = bx + ox;
        const gy = by + oy;
        if (
          gx >= 0 &&
          gy >= 0 &&
          gx < n &&
          gy < n &&
          !isInCenterReserve(gx, gy, cx, cy) &&
          grid[gy][gx] === 'P'
        ) {
          grid[gy][gx] = 'H';
          placedH++;
        }
      }
    }

    if (node.riverside) {
      carveRiver(grid, seed, rng, cx, cy, { addThinSand: false });
    } else if (rng() < 0.78) {
      // Small 1-3 tile savanna watering hole
      const poolSize = 1 + Math.floor(rng() * 3);
      let wx = rng() < 0.5 ? 2 + Math.floor(rng() * 3) : n - 3 - Math.floor(rng() * 3);
      let wy = rng() < 0.5 ? 2 + Math.floor(rng() * 3) : n - 3 - Math.floor(rng() * 3);
      if (isInCenterReserve(wx, wy, cx, cy)) {
        wx = 2;
        wy = 11;
      }
      const poolOffsets: readonly [number, number][] = [
        [0, 0],
        [1, 0],
        [0, 1],
      ];
      for (let i = 0; i < poolSize; i++) {
        const gx = wx + poolOffsets[i][0];
        const gy = wy + poolOffsets[i][1];
        if (gx >= 0 && gy >= 0 && gx < n && gy < n && !isInCenterReserve(gx, gy, cx, cy)) {
          grid[gy][gx] = 'A';
        }
      }
    }

    if (node.coastal) {
      applyThinCoastSand(grid, seed, primarySide, cx, cy);
    }
  } else if (terrain === 'pegunungan' || node.mountainPass) {
    // Terraced slopes T on two opposing sides, H along upper ridge, P central valley, small A only if riverside, no S
    const valleyHalfWidth = node.mountainPass ? 2.6 : 2.15;
    const valleySlope = (rng() - 0.5) * 0.28;
    const valleyWavePhase = rng() * Math.PI * 2;
    const leftExtra = rng() < 0.5 ? 0.35 : -0.35;

    for (let gy = 0; gy < n; gy++) {
      const valleyCenter =
        cx +
        (gy - cy) * valleySlope +
        Math.sin(gy * 0.45 + valleyWavePhase) * 0.85;
      for (let gx = 0; gx < n; gx++) {
        const dx = gx - valleyCenter;
        const localWidth =
          valleyHalfWidth +
          (dx < 0 ? leftExtra : -leftExtra) +
          (smoothNoise2D(seed, gx, gy, 2.8, 401) - 0.5) * 0.9;

        const isUpperRidge = gy <= 1 || (gy === 2 && smoothNoise2D(seed, gx, gy, 2.4, 402) > 0.44);

        if (isUpperRidge) {
          // For mountainPass, keep a passable valley opening straight through the upper ridge
          if (node.mountainPass && Math.abs(dx) <= 1.65) {
            grid[gy][gx] = 'P';
          } else {
            grid[gy][gx] = 'H';
          }
        } else if (Math.abs(dx) <= localWidth) {
          grid[gy][gx] = 'P';
        } else {
          grid[gy][gx] = 'T';
        }
      }
    }

    if (node.riverside) {
      carveRiver(grid, seed, rng, cx, cy, {
        addThinSand: false,
        shortStream: true,
      });
    }
  } else if (terrain === 'rawa') {
    // Scattered water pockets & marsh channels (25-40% A), mangrove H on edges, connected P dry islands, no T, S only thin if coastal
    for (let gy = 0; gy < n; gy++) {
      for (let gx = 0; gx < n; gx++) {
        const edgeDist = Math.min(gx, gy, n - 1 - gx, n - 1 - gy);
        const mangroveNoise = smoothNoise2D(seed, gx, gy, 2.5, 501);
        if (edgeDist === 0 && mangroveNoise > 0.25) {
          grid[gy][gx] = 'H';
        } else if (edgeDist === 1 && mangroveNoise > 0.62) {
          grid[gy][gx] = 'H';
        }
      }
    }

    const targetWater = Math.round(totalCells * (0.29 + rng() * 0.08)); // 29% - 37%
    const waterCandidates: { gx: number; gy: number; score: number }[] = [];
    const pocketCount = 4 + Math.floor(rng() * 3);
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
        // Keep central spokes partly clear to encourage connected dry islands
        const onSpoke =
          (Math.abs(gx - cx) <= 1 && Math.abs(gy - cy) <= 3) ||
          (Math.abs(gy - cy) <= 1 && Math.abs(gx - cx) <= 3);
        const noise = smoothNoise2D(seed, gx, gy, 2.2, 502);
        let pocketBoost = 0;
        for (const p of pockets) {
          const d = Math.hypot(gx - p.x, gy - p.y);
          if (d < 2.8) pocketBoost = Math.max(pocketBoost, (2.8 - d) * 0.26);
        }
        const edgePenalty = grid[gy][gx] === 'H' ? 0.35 : 0;
        const spokePenalty = onSpoke ? 0.28 : 0;
        waterCandidates.push({
          gx,
          gy,
          score: noise + pocketBoost - edgePenalty - spokePenalty,
        });
      }
    }
    waterCandidates.sort((a, b) => b.score - a.score || a.gy - b.gy || a.gx - b.gx);

    for (let i = 0; i < Math.min(targetWater, waterCandidates.length); i++) {
      const c = waterCandidates[i];
      grid[c.gy][c.gx] = 'A';
    }

    if (node.riverside) {
      carveRiver(grid, seed, rng, cx, cy, { addThinSand: false, shortStream: true });
    }
    if (node.coastal) {
      applyThinCoastSand(grid, seed, primarySide, cx, cy);
    }

    // Re-connect dry islands and then top up A safely if needed to stay within 25-40%
    applyCenterPendopoClearing(grid, cx, cy);
    ensureLandConnectivity(grid, 'P');

    const minSwampWater = Math.ceil(totalCells * 0.25); // 49 tiles
    const maxSwampWater = Math.floor(totalCells * 0.4); // 78 tiles
    let waterNow = countTiles(grid, ['A']);

    if (waterNow > maxSwampWater) {
      // Trim excess water farthest from pockets (preferring tiles near center) back to P
      for (let i = waterCandidates.length - 1; i >= 0 && waterNow > maxSwampWater; i--) {
        const c = waterCandidates[i];
        if (grid[c.gy][c.gx] === 'A') {
          grid[c.gy][c.gx] = 'P';
          waterNow--;
        }
      }
    } else if (waterNow < minSwampWater) {
      for (const c of waterCandidates) {
        if (waterNow >= minSwampWater) break;
        if (grid[c.gy][c.gx] === 'A' || isInCenterReserve(c.gx, c.gy, cx, cy)) continue;
        if (countTiles(grid, ['P', 'T']) <= 62 && grid[c.gy][c.gx] === 'P') continue;
        const prev = grid[c.gy][c.gx];
        grid[c.gy][c.gx] = 'A';
        if (getLandComponents(grid).length > 1) {
          grid[c.gy][c.gx] = prev;
        } else {
          waterNow++;
        }
      }
    }
  } else if (terrain === 'sawah') {
    // Terraces T dominant (>=40%), sufficient P, H along edges, A follows riverside, S follows coastal
    const forestSideA = primarySide;
    const forestSideB = (primarySide + 1) & 3;
    for (let gy = 0; gy < n; gy++) {
      for (let gx = 0; gx < n; gx++) {
        if (isInCenterReserve(gx, gy, cx, cy)) continue;
        const dA = distFromSide(gx, gy, forestSideA);
        const dB = distFromSide(gx, gy, forestSideB);
        const nVal = smoothNoise2D(seed, gx, gy, 2.8, 601);
        if ((dA === 0 && nVal > 0.28) || (dA === 1 && nVal > 0.68) || (dB === 0 && nVal > 0.52)) {
          grid[gy][gx] = 'H';
        }
      }
    }

    const targetTerrace = Math.round(totalCells * (0.43 + rng() * 0.08)); // 43% - 51%
    const terraceCandidates: { gx: number; gy: number; score: number }[] = [];
    for (let gy = 0; gy < n; gy++) {
      for (let gx = 0; gx < n; gx++) {
        if (isInCenterReserve(gx, gy, cx, cy) || grid[gy][gx] === 'H') continue;
        const distCenter = Math.hypot(gx - cx, gy - cy);
        // Prefer broad coherent terrace bands around the central meadow
        const noise = smoothNoise2D(seed, gx, gy, 3.4, 602);
        const ringBonus = distCenter >= 2.2 ? 0.35 : -0.45;
        terraceCandidates.push({ gx, gy, score: noise + ringBonus });
      }
    }
    terraceCandidates.sort((a, b) => b.score - a.score || a.gy - b.gy || a.gx - b.gx);
    for (let i = 0; i < Math.min(targetTerrace, terraceCandidates.length); i++) {
      const c = terraceCandidates[i];
      grid[c.gy][c.gx] = 'T';
    }

    if (node.riverside) {
      carveRiver(grid, seed, rng, cx, cy, { addThinSand: false });
    }
    if (node.coastal) {
      const coastSide = (forestSideA + 2) & 3;
      applyThinCoastSand(grid, seed, coastSide, cx, cy);
    }

    // Ensure T remains >= 40% even if river/coast carved through terraces
    let tCount = countTiles(grid, ['T']);
    const minTerrace = Math.ceil(totalCells * 0.4); // 79 tiles
    if (tCount < minTerrace) {
      for (const c of terraceCandidates) {
        if (tCount >= minTerrace) break;
        if (grid[c.gy][c.gx] === 'P' && !isInCenterReserve(c.gx, c.gy, cx, cy)) {
          grid[c.gy][c.gx] = 'T';
          tCount++;
        }
      }
    }
  } else {
    // Fallback for any unrecognized terrain category: deterministically transformed classic layout
    const variant = generateClassicVariant(seed);
    for (let gy = 0; gy < n; gy++) {
      for (let gx = 0; gx < n; gx++) {
        grid[gy][gx] = variant[gy][gx];
      }
    }
    if (node.riverside && countTiles(grid, ['A']) === 0) {
      carveRiver(grid, seed, rng, cx, cy, { addThinSand: !node.coastal });
    }
    if (node.coastal && countTiles(grid, ['S']) === 0) {
      applyThinCoastSand(grid, seed, primarySide, cx, cy);
    }
  }

  // Final hard guarantees for EVERY generated node:
  // 1. Reasonable central cluster of P tiles for initial Pendopo placement
  applyCenterPendopoClearing(grid, cx, cy);
  // 2. Water A never splits the grid into disconnected land masses
  ensureLandConnectivity(grid, 'P');
  // 3. At least 55 buildable tiles (P or T)
  ensureMinBuildableTiles(grid, 55);

  return grid.map((row) => row.join(''));
}

