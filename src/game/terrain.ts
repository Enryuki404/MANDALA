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
    color: '#eab308',
    rule: 'Dermaga (+25% Garam), Pasar, Menara, Tembok & Jalan',
  },
};

// Rows = gy (0..13, top-right to bottom-left), Cols = gx (0..13, top-left to bottom-right)
// Synchronized with public/assets/village-bg.jpg:
// - Top-left forest edge: H
// - Upper-right & right river channel: A (river water) & S (riverbank/beach)
// - Bottom-right sandy beach: S
// - Bottom-left rice terraces: T
const VILLAGE_TILE_ROWS: readonly string[] = [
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

export function getVillageTileType(gx: number, gy: number): VillageTileType {
  if (gy < 0 || gy >= VILLAGE_TILE_ROWS.length) return 'A';
  const row = VILLAGE_TILE_ROWS[gy];
  if (gx < 0 || gx >= row.length) return 'A';
  return row[gx] as VillageTileType;
}

/** True when an in-bounds village tile has at least one 4-way cardinal neighbor of type 'A' (Sungai & Air). */
export function isVillageTileAdjacentToWater(gx: number, gy: number): boolean {
  const dirs: readonly [number, number][] = [
    [gx - 1, gy],
    [gx + 1, gy],
    [gx, gy - 1],
    [gx, gy + 1],
  ];
  for (const [nx, ny] of dirs) {
    if (ny < 0 || ny >= VILLAGE_TILE_ROWS.length) continue;
    const row = VILLAGE_TILE_ROWS[ny];
    if (nx < 0 || nx >= row.length) continue;
    if (row[nx] === 'A') return true;
  }
  return false;
}

