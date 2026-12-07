import {
  ArmyComposition,
  BuildingType,
  IslandRegion,
  MapEdge,
  MapNode,
  NodeType,
  ResourcePool,
  TerrainType,
} from './types';

export const WORLD_WIDTH = 1800;
export const WORLD_HEIGHT = 1012;

export interface IslandPolygon {
  name: string;
  region: IslandRegion;
  points: [number, number][];
}

export const ISLAND_POLYGONS: IslandPolygon[] = [
  {
    name: 'Sumatra',
    region: 'Sumatra',
    points: [
      [75, 92],
      [135, 96],
      [205, 145],
      [285, 200],
      [355, 250],
      [395, 325],
      [440, 385],
      [462, 465],
      [458, 535],
      [412, 532],
      [368, 470],
      [315, 412],
      [255, 355],
      [205, 275],
      [148, 210],
      [92, 155],
    ],
  },
  {
    name: 'Jawa',
    region: 'Jawa',
    points: [
      [468, 540],
      [538, 532],
      [605, 546],
      [675, 538],
      [742, 548],
      [810, 554],
      [824, 595],
      [795, 632],
      [718, 628],
      [630, 626],
      [545, 616],
      [472, 592],
    ],
  },
  {
    name: 'Kalimantan',
    region: 'Kalimantan',
    points: [
      [568, 285],
      [632, 232],
      [720, 175],
      [818, 128],
      [898, 168],
      [882, 238],
      [865, 310],
      [862, 392],
      [812, 456],
      [738, 464],
      [655, 442],
      [598, 395],
      [565, 345],
    ],
  },
  {
    name: 'Bali',
    region: 'Bali & Nusa Tenggara',
    points: [
      [830, 598],
      [874, 598],
      [876, 632],
      [834, 632],
    ],
  },
  {
    name: 'Lombok',
    region: 'Bali & Nusa Tenggara',
    points: [
      [888, 606],
      [924, 606],
      [926, 638],
      [890, 638],
    ],
  },
  {
    name: 'Sumbawa',
    region: 'Bali & Nusa Tenggara',
    points: [
      [938, 602],
      [996, 602],
      [998, 636],
      [940, 636],
    ],
  },
  {
    name: 'Flores',
    region: 'Bali & Nusa Tenggara',
    points: [
      [1012, 604],
      [1092, 602],
      [1092, 632],
      [1014, 634],
    ],
  },
  {
    name: 'Timor',
    region: 'Bali & Nusa Tenggara',
    points: [
      [1096, 658],
      [1176, 636],
      [1186, 672],
      [1106, 692],
    ],
  },
  {
    name: 'Sulawesi',
    region: 'Sulawesi',
    points: [
      [944, 326],
      [982, 274],
      [1078, 260],
      [1160, 240],
      [1170, 278],
      [1068, 298],
      [1020, 348],
      [1078, 366],
      [1112, 394],
      [1046, 412],
      [1036, 456],
      [1094, 492],
      [1074, 526],
      [1030, 488],
      [1014, 525],
      [982, 528],
      [982, 466],
      [958, 535],
      [928, 532],
      [940, 445],
      [938, 376],
    ],
  },
  {
    name: 'Halmahera',
    region: 'Maluku & Papua',
    points: [
      [1215, 250],
      [1262, 248],
      [1270, 296],
      [1246, 355],
      [1212, 352],
      [1214, 294],
    ],
  },
  {
    name: 'Seram & Maluku Tengah',
    region: 'Maluku & Papua',
    points: [
      [1224, 434],
      [1318, 418],
      [1332, 454],
      [1236, 468],
    ],
  },
  {
    name: 'Papua',
    region: 'Maluku & Papua',
    points: [
      [1362, 304],
      [1426, 296],
      [1456, 348],
      [1525, 346],
      [1618, 378],
      [1695, 422],
      [1705, 578],
      [1625, 595],
      [1556, 525],
      [1495, 478],
      [1430, 455],
      [1404, 405],
      [1358, 358],
    ],
  },
];

interface SeedNode {
  id: string;
  name: string;
  region: IslandRegion;
  type: NodeType;
  x: number;
  y: number;
  ownerFactionId: string | null;
  isCapital?: boolean;
  prod: Partial<ResourcePool>;
}

const SEED_NODES: SeedNode[] = [
  // === SUMATRA ===
  {
    id: 'n_kutaraja',
    name: 'Kutaraja (Aceh)',
    region: 'Sumatra',
    type: 'ibukota',
    x: 100,
    y: 152,
    ownerFactionId: 'aceh',
    isCapital: true,
    prod: { beras: 48, kayu: 22, besi: 24, garam: 18, rempah: 20, emas: 22 },
  },
  {
    id: 'n_pasai',
    name: 'Pelabuhan Pasai',
    region: 'Sumatra',
    type: 'pelabuhan',
    x: 176,
    y: 222,
    ownerFactionId: null,
    prod: { beras: 18, garam: 24, rempah: 22, emas: 24 },
  },
  {
    id: 'n_deli',
    name: 'Hutan Lada Deli',
    region: 'Sumatra',
    type: 'rempah',
    x: 240,
    y: 304,
    ownerFactionId: null,
    prod: { kayu: 26, rempah: 32, beras: 18 },
  },
  {
    id: 'n_siak',
    name: 'Bandar Selat Siak',
    region: 'Sumatra',
    type: 'pelabuhan',
    x: 348,
    y: 382,
    ownerFactionId: null,
    prod: { kayu: 22, garam: 20, emas: 26 },
  },
  {
    id: 'n_pagaruyung',
    name: 'Pagaruyung',
    region: 'Sumatra',
    type: 'ibukota',
    x: 266,
    y: 416,
    ownerFactionId: 'pagaruyung',
    isCapital: true,
    prod: { beras: 46, kayu: 24, besi: 26, garam: 12, rempah: 16, emas: 32 },
  },
  {
    id: 'n_jambi',
    name: 'Lumbung Batanghari',
    region: 'Sumatra',
    type: 'lumbung',
    x: 378,
    y: 465,
    ownerFactionId: null,
    prod: { beras: 42, kayu: 24, emas: 14 },
  },
  {
    id: 'n_palembang',
    name: 'Palembang (Sriwijaya)',
    region: 'Sumatra',
    type: 'ibukota',
    x: 422,
    y: 526,
    ownerFactionId: 'sriwijaya',
    isCapital: true,
    prod: { beras: 44, kayu: 24, besi: 16, garam: 22, rempah: 18, emas: 30 },
  },
  {
    id: 'n_lampung',
    name: 'Pelabuhan Sunda Barat',
    region: 'Sumatra',
    type: 'garam',
    x: 440,
    y: 596,
    ownerFactionId: null,
    prod: { garam: 30, rempah: 24, beras: 16 },
  },

  // === JAWA ===
  {
    id: 'n_banten',
    name: 'Surosowan (Banten)',
    region: 'Jawa',
    type: 'ibukota',
    x: 492,
    y: 646,
    ownerFactionId: 'banten',
    isCapital: true,
    prod: { beras: 44, kayu: 20, besi: 16, garam: 22, rempah: 28, emas: 28 },
  },
  {
    id: 'n_sunda_kelapa',
    name: 'Sunda Kelapa',
    region: 'Jawa',
    type: 'pelabuhan',
    x: 548,
    y: 650,
    ownerFactionId: null,
    prod: { beras: 20, garam: 24, emas: 30 },
  },
  {
    id: 'n_pakuan',
    name: 'Pakuan (Pajajaran)',
    region: 'Jawa',
    type: 'ibukota',
    x: 542,
    y: 688,
    ownerFactionId: 'pajajaran',
    isCapital: true,
    prod: { beras: 48, kayu: 28, besi: 22, garam: 12, rempah: 18, emas: 18 },
  },
  {
    id: 'n_cirebon',
    name: 'Bandar Garam Cirebon',
    region: 'Jawa',
    type: 'garam',
    x: 604,
    y: 672,
    ownerFactionId: null,
    prod: { beras: 24, garam: 36, emas: 18 },
  },
  {
    id: 'n_demak',
    name: 'Demak Bintoro',
    region: 'Jawa',
    type: 'ibukota',
    x: 666,
    y: 682,
    ownerFactionId: 'demak',
    isCapital: true,
    prod: { beras: 48, kayu: 26, besi: 18, garam: 22, rempah: 14, emas: 22 },
  },
  {
    id: 'n_kotagede',
    name: 'Kotagede (Mataram)',
    region: 'Jawa',
    type: 'ibukota',
    x: 658,
    y: 718,
    ownerFactionId: 'mataram',
    isCapital: true,
    prod: { beras: 58, kayu: 24, besi: 22, garam: 12, rempah: 12, emas: 18 },
  },
  {
    id: 'n_tuban',
    name: 'Pelabuhan Tuban',
    region: 'Jawa',
    type: 'pelabuhan',
    x: 728,
    y: 696,
    ownerFactionId: null,
    prod: { beras: 24, kayu: 26, garam: 22, emas: 28 },
  },
  {
    id: 'n_trowulan',
    name: 'Trowulan (Majapahit)',
    region: 'Jawa',
    type: 'ibukota',
    x: 742,
    y: 734,
    ownerFactionId: 'majapahit',
    isCapital: true,
    prod: { beras: 64, kayu: 26, besi: 20, garam: 16, rempah: 14, emas: 24 },
  },
  {
    id: 'n_surabaya',
    name: 'Hujung Galuh',
    region: 'Jawa',
    type: 'pasar',
    x: 790,
    y: 708,
    ownerFactionId: null,
    prod: { beras: 26, garam: 22, emas: 32 },
  },
  {
    id: 'n_tumapel',
    name: 'Tumapel (Singasari)',
    region: 'Jawa',
    type: 'ibukota',
    x: 798,
    y: 744,
    ownerFactionId: 'singasari',
    isCapital: true,
    prod: { beras: 54, kayu: 24, besi: 26, garam: 14, rempah: 16, emas: 24 },
  },

  // === KALIMANTAN ===
  {
    id: 'n_sambas',
    name: 'Bandar Sambas',
    region: 'Kalimantan',
    type: 'pelabuhan',
    x: 622,
    y: 336,
    ownerFactionId: null,
    prod: { kayu: 28, besi: 20, emas: 24 },
  },
  {
    id: 'n_sukadana',
    name: 'Tambang Sukadana',
    region: 'Kalimantan',
    type: 'tambang',
    x: 656,
    y: 446,
    ownerFactionId: null,
    prod: { besi: 34, kayu: 24, emas: 22 },
  },
  {
    id: 'n_barito',
    name: 'Hutan Ulin Barito',
    region: 'Kalimantan',
    type: 'hutan',
    x: 782,
    y: 394,
    ownerFactionId: null,
    prod: { kayu: 46, beras: 20 },
  },
  {
    id: 'n_banjar',
    name: 'Banjarmasin (Banjar)',
    region: 'Kalimantan',
    type: 'ibukota',
    x: 818,
    y: 500,
    ownerFactionId: 'banjar',
    isCapital: true,
    prod: { beras: 44, kayu: 30, besi: 18, garam: 18, rempah: 24, emas: 24 },
  },
  {
    id: 'n_kutai',
    name: 'Muara Kaman (Kutai)',
    region: 'Kalimantan',
    type: 'ibukota',
    x: 916,
    y: 324,
    ownerFactionId: 'kutai',
    isCapital: true,
    prod: { beras: 42, kayu: 42, besi: 20, garam: 14, rempah: 14, emas: 28 },
  },
  {
    id: 'n_pasir',
    name: 'Selat Paser',
    region: 'Kalimantan',
    type: 'garam',
    x: 892,
    y: 416,
    ownerFactionId: null,
    prod: { kayu: 24, garam: 28, emas: 18 },
  },
  {
    id: 'n_tarakan',
    name: 'Pelabuhan Tarakan',
    region: 'Kalimantan',
    type: 'pelabuhan',
    x: 924,
    y: 204,
    ownerFactionId: null,
    prod: { kayu: 26, besi: 22, emas: 26 },
  },

  // === BALI & NUSA TENGGARA ===
  {
    id: 'n_gelgel',
    name: 'Gelgel (Bali)',
    region: 'Bali & Nusa Tenggara',
    type: 'ibukota',
    x: 852,
    y: 744,
    ownerFactionId: 'bali',
    isCapital: true,
    prod: { beras: 56, kayu: 20, besi: 16, garam: 22, rempah: 14, emas: 22 },
  },
  {
    id: 'n_lombok',
    name: 'Lumbung Selaparang',
    region: 'Bali & Nusa Tenggara',
    type: 'lumbung',
    x: 902,
    y: 748,
    ownerFactionId: null,
    prod: { beras: 44, garam: 22, rempah: 12 },
  },
  {
    id: 'n_bima',
    name: 'Bima (Sumbawa)',
    region: 'Bali & Nusa Tenggara',
    type: 'ibukota',
    x: 980,
    y: 754,
    ownerFactionId: 'bima',
    isCapital: true,
    prod: { beras: 44, kayu: 20, besi: 18, garam: 26, rempah: 16, emas: 24 },
  },
  {
    id: 'n_flores',
    name: 'Bandar Larantuka',
    region: 'Bali & Nusa Tenggara',
    type: 'pelabuhan',
    x: 1098,
    y: 754,
    ownerFactionId: null,
    prod: { garam: 24, rempah: 24, emas: 22 },
  },
  {
    id: 'n_timor',
    name: 'Cendana Kupang',
    region: 'Bali & Nusa Tenggara',
    type: 'hutan',
    x: 1196,
    y: 800,
    ownerFactionId: null,
    prod: { kayu: 38, rempah: 24, emas: 20 },
  },

  // === SULAWESI ===
  {
    id: 'n_palu',
    name: 'Teluk Donggala',
    region: 'Sulawesi',
    type: 'tambang',
    x: 1036,
    y: 364,
    ownerFactionId: null,
    prod: { besi: 32, kayu: 24, emas: 20 },
  },
  {
    id: 'n_manado',
    name: 'Minahasa',
    region: 'Sulawesi',
    type: 'rempah',
    x: 1196,
    y: 284,
    ownerFactionId: null,
    prod: { rempah: 28, beras: 24, kayu: 20 },
  },
  {
    id: 'n_luwu',
    name: 'Tambang Besi Luwu',
    region: 'Sulawesi',
    type: 'tambang',
    x: 1072,
    y: 455,
    ownerFactionId: null,
    prod: { besi: 40, beras: 20, emas: 16 },
  },
  {
    id: 'n_makassar',
    name: 'Somba Opu (Gowa-Tallo)',
    region: 'Sulawesi',
    type: 'ibukota',
    x: 1018,
    y: 566,
    ownerFactionId: 'gowa_tallo',
    isCapital: true,
    prod: { beras: 44, kayu: 24, besi: 18, garam: 24, rempah: 20, emas: 30 },
  },
  {
    id: 'n_bone',
    name: 'Watampone (Bone)',
    region: 'Sulawesi',
    type: 'ibukota',
    x: 1062,
    y: 536,
    ownerFactionId: 'bone',
    isCapital: true,
    prod: { beras: 50, kayu: 24, besi: 20, garam: 20, rempah: 14, emas: 22 },
  },
  {
    id: 'n_buton',
    name: 'Selat Buton',
    region: 'Sulawesi',
    type: 'pelabuhan',
    x: 1142,
    y: 556,
    ownerFactionId: null,
    prod: { garam: 26, kayu: 20, emas: 26 },
  },

  // === MALUKU & PAPUA ===
  {
    id: 'n_ternate',
    name: 'Gamlamo (Ternate)',
    region: 'Maluku & Papua',
    type: 'ibukota',
    x: 1328,
    y: 416,
    ownerFactionId: 'ternate',
    isCapital: true,
    prod: { beras: 38, kayu: 20, besi: 14, garam: 18, rempah: 46, emas: 30 },
  },
  {
    id: 'n_tidore',
    name: 'Soasio (Tidore)',
    region: 'Maluku & Papua',
    type: 'ibukota',
    x: 1336,
    y: 466,
    ownerFactionId: 'tidore',
    isCapital: true,
    prod: { beras: 38, kayu: 20, besi: 14, garam: 18, rempah: 44, emas: 28 },
  },
  {
    id: 'n_banda',
    name: 'Kepulauan Banda',
    region: 'Maluku & Papua',
    type: 'rempah',
    x: 1358,
    y: 606,
    ownerFactionId: null,
    prod: { rempah: 48, garam: 18, emas: 30 },
  },
  {
    id: 'n_ambon',
    name: 'Bandar Ambon',
    region: 'Maluku & Papua',
    type: 'pelabuhan',
    x: 1396,
    y: 566,
    ownerFactionId: null,
    prod: { rempah: 36, garam: 22, emas: 24 },
  },
  {
    id: 'n_raja_ampat',
    name: 'Waigeo (Raja Ampat)',
    region: 'Maluku & Papua',
    type: 'ibukota',
    x: 1476,
    y: 466,
    ownerFactionId: 'raja_ampat',
    isCapital: true,
    prod: { beras: 40, kayu: 32, besi: 16, garam: 24, rempah: 32, emas: 26 },
  },
  {
    id: 'n_fakfak',
    name: 'Pesisir Fakfak-Kaimana',
    region: 'Maluku & Papua',
    type: 'rempah',
    x: 1566,
    y: 566,
    ownerFactionId: null,
    prod: { kayu: 28, rempah: 34, garam: 20 },
  },
  {
    id: 'n_cenderawasih',
    name: 'Pegunungan Emas Papua',
    region: 'Maluku & Papua',
    type: 'tambang',
    x: 1692,
    y: 546,
    ownerFactionId: null,
    prod: { besi: 36, kayu: 30, emas: 38 },
  },
  {
    id: 'n_merauke',
    name: 'Lumbung Sagu Selatan',
    region: 'Maluku & Papua',
    type: 'lumbung',
    x: 1726,
    y: 668,
    ownerFactionId: null,
    prod: { beras: 46, kayu: 28, garam: 18 },
  },
];

const RAW_EDGES: [string, string, 'darat' | 'sungai' | 'laut'][] = [
  // Sumatra land & river
  ['n_kutaraja', 'n_pasai', 'darat'],
  ['n_pasai', 'n_deli', 'darat'],
  ['n_deli', 'n_siak', 'darat'],
  ['n_deli', 'n_pagaruyung', 'darat'],
  ['n_pagaruyung', 'n_siak', 'sungai'],
  ['n_pagaruyung', 'n_jambi', 'darat'],
  ['n_siak', 'n_jambi', 'laut'],
  ['n_jambi', 'n_palembang', 'sungai'],
  ['n_palembang', 'n_lampung', 'darat'],

  // Sumatra <-> Kalimantan / Jawa sea
  ['n_pasai', 'n_siak', 'laut'],
  ['n_siak', 'n_sambas', 'laut'],
  ['n_palembang', 'n_sukadana', 'laut'],
  ['n_palembang', 'n_sunda_kelapa', 'laut'],
  ['n_lampung', 'n_banten', 'laut'],
  ['n_lampung', 'n_sunda_kelapa', 'laut'],

  // Jawa land & coast
  ['n_banten', 'n_sunda_kelapa', 'darat'],
  ['n_banten', 'n_pakuan', 'darat'],
  ['n_sunda_kelapa', 'n_pakuan', 'darat'],
  ['n_sunda_kelapa', 'n_cirebon', 'darat'],
  ['n_pakuan', 'n_cirebon', 'darat'],
  ['n_cirebon', 'n_demak', 'darat'],
  ['n_cirebon', 'n_kotagede', 'darat'],
  ['n_demak', 'n_kotagede', 'darat'],
  ['n_demak', 'n_tuban', 'darat'],
  ['n_kotagede', 'n_trowulan', 'darat'],
  ['n_tuban', 'n_trowulan', 'darat'],
  ['n_tuban', 'n_surabaya', 'darat'],
  ['n_trowulan', 'n_surabaya', 'darat'],
  ['n_trowulan', 'n_tumapel', 'darat'],
  ['n_surabaya', 'n_tumapel', 'darat'],

  // Jawa <-> Kalimantan / Bali
  ['n_sunda_kelapa', 'n_sukadana', 'laut'],
  ['n_cirebon', 'n_sambas', 'laut'],
  ['n_demak', 'n_banjar', 'laut'],
  ['n_tuban', 'n_banjar', 'laut'],
  ['n_surabaya', 'n_banjar', 'laut'],
  ['n_surabaya', 'n_gelgel', 'laut'],
  ['n_tumapel', 'n_gelgel', 'laut'],

  // Kalimantan land & river
  ['n_sambas', 'n_sukadana', 'darat'],
  ['n_sukadana', 'n_barito', 'darat'],
  ['n_barito', 'n_banjar', 'sungai'],
  ['n_barito', 'n_kutai', 'darat'],
  ['n_banjar', 'n_pasir', 'darat'],
  ['n_pasir', 'n_kutai', 'sungai'],
  ['n_kutai', 'n_tarakan', 'darat'],

  // Kalimantan <-> Sulawesi
  ['n_tarakan', 'n_manado', 'laut'],
  ['n_kutai', 'n_palu', 'laut'],
  ['n_pasir', 'n_palu', 'laut'],
  ['n_pasir', 'n_makassar', 'laut'],
  ['n_banjar', 'n_makassar', 'laut'],

  // Bali & Nusa Tenggara chain
  ['n_gelgel', 'n_lombok', 'laut'],
  ['n_lombok', 'n_bima', 'laut'],
  ['n_bima', 'n_flores', 'laut'],
  ['n_flores', 'n_timor', 'laut'],
  ['n_gelgel', 'n_makassar', 'laut'],
  ['n_bima', 'n_makassar', 'laut'],
  ['n_flores', 'n_buton', 'laut'],
  ['n_flores', 'n_banda', 'laut'],

  // Sulawesi
  ['n_manado', 'n_palu', 'darat'],
  ['n_palu', 'n_luwu', 'darat'],
  ['n_luwu', 'n_makassar', 'darat'],
  ['n_luwu', 'n_bone', 'darat'],
  ['n_makassar', 'n_bone', 'darat'],
  ['n_bone', 'n_buton', 'laut'],
  ['n_luwu', 'n_buton', 'darat'],

  // Sulawesi <-> Maluku
  ['n_manado', 'n_ternate', 'laut'],
  ['n_palu', 'n_ternate', 'laut'],
  ['n_buton', 'n_banda', 'laut'],
  ['n_buton', 'n_ambon', 'laut'],

  // Maluku & Papua
  ['n_ternate', 'n_tidore', 'laut'],
  ['n_tidore', 'n_banda', 'laut'],
  ['n_tidore', 'n_ambon', 'laut'],
  ['n_banda', 'n_ambon', 'laut'],
  ['n_ternate', 'n_raja_ampat', 'laut'],
  ['n_tidore', 'n_raja_ampat', 'laut'],
  ['n_ambon', 'n_fakfak', 'laut'],
  ['n_raja_ampat', 'n_fakfak', 'laut'],
  ['n_raja_ampat', 'n_cenderawasih', 'laut'],
  ['n_fakfak', 'n_cenderawasih', 'darat'],
  ['n_fakfak', 'n_merauke', 'darat'],
  ['n_cenderawasih', 'n_merauke', 'darat'],
];

/** Dominant terrain per daerah, following real Nusantara geography (not random). */
const NODE_TERRAIN: Record<
  string,
  { terrain: TerrainType; riverside?: boolean; mountainPass?: boolean }
> = {
  // Sumatra
  n_kutaraja: { terrain: 'pesisir' },
  n_pasai: { terrain: 'sawah' },
  n_deli: { terrain: 'hutan_hujan' },
  n_siak: { terrain: 'rawa', riverside: true },
  n_pagaruyung: { terrain: 'pegunungan' },
  n_jambi: { terrain: 'sawah', riverside: true },
  n_palembang: { terrain: 'rawa', riverside: true },
  n_lampung: { terrain: 'pesisir' },
  // Jawa
  n_banten: { terrain: 'pesisir' },
  n_sunda_kelapa: { terrain: 'pesisir', riverside: true },
  n_pakuan: { terrain: 'pegunungan', mountainPass: true },
  n_cirebon: { terrain: 'pesisir' },
  n_demak: { terrain: 'sawah' },
  n_kotagede: { terrain: 'sawah' },
  n_tuban: { terrain: 'pesisir' },
  n_trowulan: { terrain: 'sawah', riverside: true },
  n_surabaya: { terrain: 'pesisir', riverside: true },
  n_tumapel: { terrain: 'savana' },
  // Kalimantan
  n_sambas: { terrain: 'pesisir', riverside: true },
  n_sukadana: { terrain: 'hutan_hujan' },
  n_barito: { terrain: 'hutan_hujan', riverside: true },
  n_banjar: { terrain: 'rawa', riverside: true },
  n_kutai: { terrain: 'hutan_hujan', riverside: true },
  n_pasir: { terrain: 'pesisir' },
  n_tarakan: { terrain: 'pesisir' },
  // Bali & Nusa Tenggara
  n_gelgel: { terrain: 'sawah' },
  n_lombok: { terrain: 'savana' },
  n_bima: { terrain: 'savana' },
  n_flores: { terrain: 'savana' },
  n_timor: { terrain: 'savana' },
  // Sulawesi
  n_palu: { terrain: 'hutan_hujan' },
  n_manado: { terrain: 'pegunungan', mountainPass: true },
  n_luwu: { terrain: 'pegunungan' },
  n_makassar: { terrain: 'pesisir' },
  n_bone: { terrain: 'sawah' },
  n_buton: { terrain: 'pesisir' },
  // Maluku & Papua
  n_ternate: { terrain: 'pegunungan' },
  n_tidore: { terrain: 'pegunungan' },
  n_banda: { terrain: 'pesisir' },
  n_ambon: { terrain: 'pesisir' },
  n_raja_ampat: { terrain: 'pesisir' },
  n_fakfak: { terrain: 'hutan_hujan' },
  n_cenderawasih: { terrain: 'pegunungan' },
  n_merauke: { terrain: 'rawa', riverside: true },
};

/** Land edges that cross a river (bridge = already bridged at season start). */
const RIVER_CROSSINGS: [string, string, boolean][] = [
  ['n_deli', 'n_siak', false],
  ['n_pagaruyung', 'n_jambi', false],
  ['n_palembang', 'n_lampung', false],
  ['n_banten', 'n_sunda_kelapa', true],
  ['n_sunda_kelapa', 'n_cirebon', false],
  ['n_demak', 'n_tuban', false],
  ['n_tuban', 'n_trowulan', false],
  ['n_kotagede', 'n_trowulan', false],
  ['n_trowulan', 'n_tumapel', false],
  ['n_sukadana', 'n_barito', false],
  ['n_barito', 'n_kutai', false],
  ['n_banjar', 'n_pasir', false],
  ['n_luwu', 'n_makassar', false],
  ['n_fakfak', 'n_merauke', false],
  ['n_cenderawasih', 'n_merauke', false],
];

const COASTAL_NODE_IDS = new Set<string>(
  RAW_EDGES.filter((e) => e[2] === 'laut').flatMap((e) => [e[0], e[1]]),
);

export function createStarterHomeGarrison(): ArmyComposition {
  return { infanteri: 160, pemanah: 80, kavaleri: 35, meriam: 10, armada: 25 };
}

export function createStarterHomeBuildings(coastal: boolean): Record<BuildingType, number> {
  return { sawah: 2, lumbung: 2, barak: 1, benteng: 1, pelabuhan: coastal ? 1 : 0 };
}

export function buildInitialNodes(): Record<string, MapNode> {
  const nodes: Record<string, MapNode> = {};
  for (const s of SEED_NODES) {
    const isCap = Boolean(s.isCapital);
    const tInfo = NODE_TERRAIN[s.id] ?? { terrain: 'sawah' as TerrainType };
    const coastal = COASTAL_NODE_IDS.has(s.id);
    nodes[s.id] = {
      id: s.id,
      name: s.name,
      region: s.region,
      type: s.type,
      x: s.x,
      y: s.y,
      ownerFactionId: s.ownerFactionId,
      isCapital: isCap,
      originalFactionId: s.ownerFactionId,
      garrison: isCap
        ? createStarterHomeGarrison()
        : { infanteri: 55, pemanah: 25, kavaleri: 10, meriam: 0, armada: 8 },
      morale: 95,
      buildings: isCap
        ? createStarterHomeBuildings(coastal)
        : {
            sawah: s.type === 'lumbung' ? 2 : 1,
            lumbung: s.type === 'lumbung' ? 1 : 0,
            barak: 0,
            benteng: 0,
            pelabuhan: coastal && (s.type === 'pelabuhan' || s.type === 'garam') ? 1 : 0,
          },
      baseProduction: s.prod,
      supplyStatus: s.ownerFactionId ? 'aman' : 'terputus',
      consolidationHoursLeft: 0,
      besiegedByFactionId: null,
      siegeProgress: 0,
      rebellionRisk: 0,
      terrain: tInfo.terrain,
      riverside: Boolean(tInfo.riverside),
      coastal,
      mountainPass: Boolean(tInfo.mountainPass),
      encampHours: 0,
    };
  }
  return nodes;
}

export function buildMapEdges(nodes: Record<string, MapNode>): MapEdge[] {
  return RAW_EDGES.map(([from, to, type], idx) => {
    const a = nodes[from];
    const b = nodes[to];
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const dist = Math.max(40, Math.round(Math.hypot(dx, dy)));
    const crossing =
      type === 'darat'
        ? RIVER_CROSSINGS.find(
            ([x, y]) => (x === from && y === to) || (x === to && y === from),
          )
        : undefined;
    return {
      id: `e_${idx}_${from}_${to}`,
      from,
      to,
      type,
      distance: dist,
      riverCrossing: Boolean(crossing),
      bridge: crossing ? crossing[2] : false,
    };
  });
}
