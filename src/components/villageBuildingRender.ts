import {
  VILLAGE_GRID_SIZE,
  VillageTileType,
  getVillageTileType,
  isVillageTileAdjacentToWater,
} from '../game/terrain';
import { NodeDepositType, NodeResourceDeposit, PlacedVillageBuilding } from '../game/types';

export type VillageBuildingRenderInput = Pick<
  PlacedVillageBuilding,
  'type' | 'gx' | 'gy' | 'size' | 'level'
>;

export interface WallNeighbors {
  /** Orthogonal neighbor at (gx, gy - 1) */
  up: boolean;
  /** Orthogonal neighbor at (gx, gy + 1) */
  down: boolean;
  /** Orthogonal neighbor at (gx - 1, gy) */
  left: boolean;
  /** Orthogonal neighbor at (gx + 1, gy) */
  right: boolean;
}

export interface DrawVillageBuildingOptions {
  tileRows?: readonly string[];
  gridCols?: number;
  gridRows?: number;
  wallNeighbors?: WallNeighbors;
}

export function getWallTileKey(gx: number, gy: number): string {
  return `${gx},${gy}`;
}

export function buildWallTileSet(
  buildings: readonly Pick<PlacedVillageBuilding, 'uid' | 'type' | 'gx' | 'gy'>[],
  ignoreUid?: string,
): Set<string> {
  const set = new Set<string>();
  for (const b of buildings) {
    if (b.type !== 'tembok') continue;
    if (ignoreUid && b.uid === ignoreUid) continue;
    set.add(getWallTileKey(b.gx, b.gy));
  }
  return set;
}

export function computeWallNeighbors(
  gx: number,
  gy: number,
  wallTiles: ReadonlySet<string>,
): WallNeighbors {
  return {
    up: wallTiles.has(getWallTileKey(gx, gy - 1)),
    down: wallTiles.has(getWallTileKey(gx, gy + 1)),
    left: wallTiles.has(getWallTileKey(gx - 1, gy)),
    right: wallTiles.has(getWallTileKey(gx + 1, gy)),
  };
}

export interface DepositClusterNeighbors {
  /** Connected to same-type deposit or matching terrain tile at (gx, gy - 1) -> -v */
  up: boolean;
  /** Connected to same-type deposit or matching terrain tile at (gx, gy + 1) -> +v */
  down: boolean;
  /** Connected to same-type deposit or matching terrain tile at (gx - 1, gy) -> -u */
  left: boolean;
  /** Connected to same-type deposit or matching terrain tile at (gx + 1, gy) -> +u */
  right: boolean;
  /** Direct adjacent deposit of the same resource type */
  sameDepositUp: boolean;
  sameDepositDown: boolean;
  sameDepositLeft: boolean;
  sameDepositRight: boolean;
  /** Diagonal cluster continuity flags */
  upLeft: boolean;
  upRight: boolean;
  downLeft: boolean;
  downRight: boolean;
  connectedCount: number;
  sameDepositCount: number;
}

export interface DrawResourceDepositOptions {
  isSelected?: boolean;
  isHovered?: boolean;
  /** Deterministic node seed signature for stable per-instance shape variants */
  nodeSeed?: string;
  /** Render-time neighbor links derived from current deposits & terrain grid */
  clusterNeighbors?: DepositClusterNeighbors;
}

export function getDepositTileKey(gx: number, gy: number): string {
  return `${gx},${gy}`;
}

export function buildDepositTileMap(
  deposits: readonly Pick<NodeResourceDeposit, 'type' | 'gx' | 'gy' | 'quantity'>[],
): Map<string, NodeDepositType> {
  const map = new Map<string, NodeDepositType>();
  for (const dep of deposits) {
    if (dep.quantity <= 0) continue;
    map.set(getDepositTileKey(dep.gx, dep.gy), dep.type);
  }
  return map;
}

export function isDepositMatchingTerrain(
  depositType: NodeDepositType,
  tileType: VillageTileType,
): boolean {
  switch (depositType) {
    case 'kayu':
      return tileType === 'H';
    case 'pangan':
      return tileType === 'T' || tileType === 'L';
    case 'batu':
      return tileType === 'B';
    case 'besi':
      return tileType === 'B';
    case 'garam':
      return tileType === 'S';
    case 'rempah':
      return tileType === 'H' || tileType === 'L';
  }
}

export function computeDepositClusterNeighbors(
  deposit: Pick<NodeResourceDeposit, 'type' | 'gx' | 'gy'>,
  depositTiles: ReadonlyMap<string, NodeDepositType>,
  tileRows?: readonly string[],
  gridCols = VILLAGE_GRID_SIZE,
  gridRows = VILLAGE_GRID_SIZE,
): DepositClusterNeighbors {
  const check = (nx: number, ny: number): { sameDeposit: boolean; connected: boolean } => {
    if (nx < 0 || ny < 0 || nx >= gridCols || ny >= gridRows) {
      return { sameDeposit: false, connected: false };
    }
    const sameDeposit = depositTiles.get(getDepositTileKey(nx, ny)) === deposit.type;
    if (sameDeposit) return { sameDeposit: true, connected: true };
    const tileType = getVillageTileType(nx, ny, tileRows);
    return {
      sameDeposit: false,
      connected: isDepositMatchingTerrain(deposit.type, tileType),
    };
  };

  const nUp = check(deposit.gx, deposit.gy - 1);
  const nDown = check(deposit.gx, deposit.gy + 1);
  const nLeft = check(deposit.gx - 1, deposit.gy);
  const nRight = check(deposit.gx + 1, deposit.gy);

  const upLeft = check(deposit.gx - 1, deposit.gy - 1).connected;
  const upRight = check(deposit.gx + 1, deposit.gy - 1).connected;
  const downLeft = check(deposit.gx - 1, deposit.gy + 1).connected;
  const downRight = check(deposit.gx + 1, deposit.gy + 1).connected;

  const connectedCount =
    (nUp.connected ? 1 : 0) +
    (nDown.connected ? 1 : 0) +
    (nLeft.connected ? 1 : 0) +
    (nRight.connected ? 1 : 0);
  const sameDepositCount =
    (nUp.sameDeposit ? 1 : 0) +
    (nDown.sameDeposit ? 1 : 0) +
    (nLeft.sameDeposit ? 1 : 0) +
    (nRight.sameDeposit ? 1 : 0);

  return {
    up: nUp.connected,
    down: nDown.connected,
    left: nLeft.connected,
    right: nRight.connected,
    sameDepositUp: nUp.sameDeposit,
    sameDepositDown: nDown.sameDeposit,
    sameDepositLeft: nLeft.sameDeposit,
    sameDepositRight: nRight.sameDeposit,
    upLeft,
    upRight,
    downLeft,
    downRight,
    connectedCount,
    sameDepositCount,
  };
}

interface Pt {
  x: number;
  y: number;
}

const OUTLINE = '#2a1c14';
const SHADOW_COLOR = 'rgba(12, 24, 18, 0.24)';

// Majapahit Terracotta & Nusantara Flat Palette (left = darker, right = lighter)
const PALETTE = {
  terraDark: '#8b301d',
  terraMid: '#a93d26',
  terraLight: '#c95338',
  terraBright: '#d9694b',

  creamDark: '#d2bc95',
  creamLight: '#efe1c2',
  creamTop: '#f5ead2',

  woodDark: '#7a4f2b',
  woodMid: '#9c683a',
  woodLight: '#bf854e',
  woodPale: '#e3be88',
  timberDark: '#4f3018',

  stoneDark: '#5b5853',
  stoneMid: '#77736d',
  stoneLight: '#98938b',
  stoneTop: '#b0aba2',

  goldDark: '#b8841e',
  goldMid: '#dfa72c',
  goldLight: '#f6cf55',
  goldHighlight: '#fff1a8',

  thatchDark: '#995721',
  thatchMid: '#b86c2c',
  thatchLight: '#d6853c',

  earthBase: '#c6aa7c',
  earthLight: '#d6be93',
  earthWet: '#735f3a',
  earthBund: '#9a7b4d',
};

interface IsoHelper {
  halfW: number;
  halfH: number;
  hs: number;
  pt: (u: number, v: number, z?: number) => Pt;
  poly: (pts: Pt[], fill: string, stroke?: string | null, lineWidth?: number) => void;
  box: (
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    z0: number,
    z1: number,
    leftColor: string,
    rightColor: string,
    topColor?: string | null,
    lineWidth?: number,
  ) => void;
  shadow: (rxScale?: number, ryScale?: number, yShift?: number) => void;
}

function createIsoHelper(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  tileW: number,
  tileH: number,
  size: 1 | 2,
  level: number,
): IsoHelper {
  const halfW = (tileW * size) / 2;
  const halfH = (tileH * size) / 2;
  const hs = 1 + (Math.max(1, level) - 1) * 0.15;

  const pt = (u: number, v: number, z = 0): Pt => ({
    x: cx + ((u - v) * halfW) / 2,
    y: cy + ((u + v) * halfH) / 2 - z,
  });

  const poly = (
    pts: Pt[],
    fill: string,
    stroke: string | null = OUTLINE,
    lineWidth = 1.05,
  ) => {
    if (pts.length < 3) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke && lineWidth > 0) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
  };

  const box = (
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    z0: number,
    z1: number,
    leftColor: string,
    rightColor: string,
    topColor: string | null = null,
    lineWidth = 1.05,
  ) => {
    const a0 = Math.min(u0, u1);
    const a1 = Math.max(u0, u1);
    const b0 = Math.min(v0, v1);
    const b1 = Math.max(v0, v1);

    // Left visible wall (v = b1, facing viewer-left -> darker)
    poly(
      [pt(a0, b1, z0), pt(a1, b1, z0), pt(a1, b1, z1), pt(a0, b1, z1)],
      leftColor,
      OUTLINE,
      lineWidth,
    );
    // Right visible wall (u = a1, facing viewer-right -> lighter)
    poly(
      [pt(a1, b1, z0), pt(a1, b0, z0), pt(a1, b0, z1), pt(a1, b1, z1)],
      rightColor,
      OUTLINE,
      lineWidth,
    );
    // Top face
    if (topColor) {
      poly(
        [pt(a0, b0, z1), pt(a1, b0, z1), pt(a1, b1, z1), pt(a0, b1, z1)],
        topColor,
        OUTLINE,
        lineWidth,
      );
    }
  };

  const shadow = (rxScale = 0.78, ryScale = 0.72, yShift = 2) => {
    ctx.save();
    ctx.fillStyle = SHADOW_COLOR;
    ctx.beginPath();
    ctx.ellipse(cx, cy + yShift, halfW * rxScale, halfH * ryScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  return { halfW, halfH, hs, pt, poly, box, shadow };
}

function drawTruncatedPyramid(
  iso: IsoHelper,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  tu0: number,
  tu1: number,
  tv0: number,
  tv1: number,
  z0: number,
  z1: number,
  backLeftColor: string,
  backRightColor: string,
  frontLeftColor: string,
  frontRightColor: string,
  topColor: string | null,
) {
  const { pt, poly } = iso;
  // Back-left slope (u = u0)
  poly(
    [pt(u0, v0, z0), pt(u0, v1, z0), pt(tu0, tv1, z1), pt(tu0, tv0, z1)],
    backLeftColor,
  );
  // Back-right slope (v = v0)
  poly(
    [pt(u0, v0, z0), pt(u1, v0, z0), pt(tu1, tv0, z1), pt(tu0, tv0, z1)],
    backRightColor,
  );
  // Front-left slope (v = v1, darker)
  poly(
    [pt(u0, v1, z0), pt(u1, v1, z0), pt(tu1, tv1, z1), pt(tu0, tv1, z1)],
    frontLeftColor,
  );
  // Front-right slope (u = u1, lighter)
  poly(
    [pt(u1, v1, z0), pt(u1, v0, z0), pt(tu1, tv0, z1), pt(tu1, tv1, z1)],
    frontRightColor,
  );
  if (topColor) {
    poly(
      [pt(tu0, tv0, z1), pt(tu1, tv0, z1), pt(tu1, tv1, z1), pt(tu0, tv1, z1)],
      topColor,
    );
  }
}

function drawPointedPyramid(
  iso: IsoHelper,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  z0: number,
  zApex: number,
  backLeftColor: string,
  backRightColor: string,
  frontLeftColor: string,
  frontRightColor: string,
) {
  const { pt, poly } = iso;
  const au = (u0 + u1) / 2;
  const av = (v0 + v1) / 2;
  const apex = pt(au, av, zApex);

  poly([pt(u0, v0, z0), pt(u0, v1, z0), apex], backLeftColor);
  poly([pt(u0, v0, z0), pt(u1, v0, z0), apex], backRightColor);
  poly([pt(u0, v1, z0), pt(u1, v1, z0), apex], frontLeftColor);
  poly([pt(u1, v1, z0), pt(u1, v0, z0), apex], frontRightColor);
}

// =========================================================================
// 1. PENDOPO: Wide two-tier pyramid roof + gold crown accent
// =========================================================================
function drawPendopo(ctx: CanvasRenderingContext2D, iso: IsoHelper) {
  const { pt, poly, box, hs } = iso;
  iso.shadow(0.86, 0.78, 2.5);

  // Stepped Majapahit terracotta brick plinth (batur)
  const zPlinth = 4.2;
  box(-0.84, 0.84, -0.84, 0.84, 0, zPlinth, PALETTE.terraDark, PALETTE.terraMid, '#c69e6e');

  // Open-column pavilion body
  const zWallTop = zPlinth + 11.5 * hs;
  box(-0.62, 0.62, -0.62, 0.62, zPlinth, zWallTop, PALETTE.creamDark, PALETTE.creamLight, null);

  // Dark teak pillars & recessed doorway bays on both front walls
  const pillars = [-0.56, -0.18, 0.18, 0.56];
  // Recessed inner shade panels
  poly(
    [
      pt(-0.48, 0.625, zPlinth + 0.6),
      pt(0.48, 0.625, zPlinth + 0.6),
      pt(0.48, 0.625, zWallTop - 1.4),
      pt(-0.48, 0.625, zWallTop - 1.4),
    ],
    '#5e3b24',
    null,
  );
  poly(
    [
      pt(0.625, 0.48, zPlinth + 0.6),
      pt(0.625, -0.48, zPlinth + 0.6),
      pt(0.625, -0.48, zWallTop - 1.4),
      pt(0.625, 0.48, zWallTop - 1.4),
    ],
    '#7c4f31',
    null,
  );

  for (const p of pillars) {
    poly(
      [
        pt(p - 0.045, 0.63, zPlinth),
        pt(p + 0.045, 0.63, zPlinth),
        pt(p + 0.045, 0.63, zWallTop),
        pt(p - 0.045, 0.63, zWallTop),
      ],
      PALETTE.timberDark,
      null,
    );
    poly(
      [
        pt(0.63, p - 0.045, zPlinth),
        pt(0.63, p + 0.045, zPlinth),
        pt(0.63, p + 0.045, zWallTop),
        pt(0.63, p - 0.045, zWallTop),
      ],
      PALETTE.woodDark,
      null,
    );
  }

  // Tier 1: Wide lower pyramidal roof
  const zTier1Base = zWallTop - 1.2;
  const zTier1Top = zWallTop + 10.5 * hs;
  drawTruncatedPyramid(
    iso,
    -0.92,
    0.92,
    -0.92,
    0.92,
    -0.46,
    0.46,
    -0.46,
    0.46,
    zTier1Base,
    zTier1Top,
    '#7a2817',
    '#943420',
    PALETTE.terraDark,
    PALETTE.terraLight,
    PALETTE.terraMid,
  );

  // Subtle gold eave trim along Tier 1 front eaves
  ctx.save();
  ctx.strokeStyle = PALETTE.goldMid;
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  const eLeft = pt(-0.92, 0.92, zTier1Base);
  const eFront = pt(0.92, 0.92, zTier1Base);
  const eRight = pt(0.92, -0.92, zTier1Base);
  ctx.beginPath();
  ctx.moveTo(eLeft.x, eLeft.y);
  ctx.lineTo(eFront.x, eFront.y);
  ctx.lineTo(eRight.x, eRight.y);
  ctx.stroke();
  ctx.restore();

  // Golden clerestory collar between Tier 1 & Tier 2
  const zCollarTop = zTier1Top + 3.6 * hs;
  box(
    -0.42,
    0.42,
    -0.42,
    0.42,
    zTier1Top - 0.5,
    zCollarTop,
    PALETTE.goldDark,
    PALETTE.goldMid,
    null,
    0.9,
  );

  // Tier 2: Upper pointed pyramidal Joglo roof
  const zTier2Base = zCollarTop - 0.8;
  const zApex = zCollarTop + 15.5 * hs;
  drawPointedPyramid(
    iso,
    -0.58,
    0.58,
    -0.58,
    0.58,
    zTier2Base,
    zApex,
    '#742616',
    '#92331f',
    PALETTE.terraDark,
    PALETTE.terraBright,
  );

  // Golden hip ribs on upper pyramid
  const apex = pt(0, 0, zApex);
  const t2L = pt(-0.58, 0.58, zTier2Base);
  const t2F = pt(0.58, 0.58, zTier2Base);
  const t2R = pt(0.58, -0.58, zTier2Base);
  ctx.save();
  ctx.strokeStyle = PALETTE.goldLight;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(t2L.x, t2L.y);
  ctx.lineTo(apex.x, apex.y);
  ctx.lineTo(t2R.x, t2R.y);
  ctx.moveTo(t2F.x, t2F.y);
  ctx.lineTo(apex.x, apex.y);
  ctx.stroke();
  ctx.restore();

  // Gold crown finial (mustaka) at apex
  const finH = 7.5 * Math.min(1.4, hs);
  const finW = 3.8;
  poly(
    [
      { x: apex.x, y: apex.y - finH },
      { x: apex.x + finW, y: apex.y - finH * 0.42 },
      { x: apex.x, y: apex.y + 1.2 },
      { x: apex.x - finW, y: apex.y - finH * 0.42 },
    ],
    PALETTE.goldLight,
    OUTLINE,
    0.95,
  );
  poly(
    [
      { x: apex.x, y: apex.y - finH },
      { x: apex.x + finW * 0.55, y: apex.y - finH * 0.44 },
      { x: apex.x, y: apex.y - finH * 0.15 },
    ],
    PALETTE.goldHighlight,
    null,
  );
}

// =========================================================================
// 2. SAWAH: Completely flat field — earth plot, parallel crop rows & light-green clumps
// =========================================================================
function drawSawah(ctx: CanvasRenderingContext2D, iso: IsoHelper, level: number) {
  const { pt, poly } = iso;

  // Outer raised mud bund (flat polygon)
  poly(
    [pt(-0.92, -0.92), pt(0.92, -0.92), pt(0.92, 0.92), pt(-0.92, 0.92)],
    PALETTE.earthBund,
    OUTLINE,
    1.0,
  );

  // Inner flooded soil plot
  poly(
    [pt(-0.80, -0.80), pt(0.80, -0.80), pt(0.80, 0.80), pt(-0.80, 0.80)],
    PALETTE.earthWet,
    '#5e4b2c',
    0.85,
  );

  // Subtle flat water channel strip along back-right edge (irrigation subak)
  poly(
    [pt(-0.78, -0.78), pt(0.78, -0.78), pt(0.78, -0.58), pt(-0.78, -0.58)],
    '#5ea9a8',
    null,
  );

  // Center mud divider bund splitting into two neat terraced paddies
  poly(
    [pt(-0.08, -0.80), pt(0.08, -0.80), pt(0.08, 0.80), pt(-0.08, 0.80)],
    PALETTE.earthBund,
    null,
  );

  // Parallel planting rows along u axis
  const rowVs = [-0.46, -0.22, 0.02, 0.26, 0.50, 0.70];
  ctx.save();
  ctx.strokeStyle = '#4e3f23';
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'round';
  for (const rv of rowVs) {
    // Left half furrow
    const l1 = pt(-0.74, rv);
    const l2 = pt(-0.14, rv);
    ctx.beginPath();
    ctx.moveTo(l1.x, l1.y);
    ctx.lineTo(l2.x, l2.y);
    ctx.stroke();
    // Right half furrow
    const r1 = pt(0.14, rv);
    const r2 = pt(0.74, rv);
    ctx.beginPath();
    ctx.moveTo(r1.x, r1.y);
    ctx.lineTo(r2.x, r2.y);
    ctx.stroke();
  }
  ctx.restore();

  // Parallel young-rice green crop bands & crisp flat rice clumps (rumpun hijau muda)
  const clumpUs = [-0.64, -0.44, -0.24, 0.24, 0.44, 0.64];
  const clumpColorMain = '#84cc16';
  const clumpColorLight = '#bef264';
  const clumpColorRipe = '#eab308';

  for (let ri = 0; ri < rowVs.length; ri++) {
    const rv = rowVs[ri];
    for (let ci = 0; ci < clumpUs.length; ci++) {
      const cu = clumpUs[ci];
      const base = pt(cu, rv, 0);
      const isRipeAccent = level >= 3 && (ri + ci) % 4 === 0;
      const bladeFill = isRipeAccent ? clumpColorRipe : ri % 2 === 0 ? clumpColorLight : clumpColorMain;

      // Small flat 3-blade fan polygon (clump)
      poly(
        [
          { x: base.x - 3.6, y: base.y - 1.2 },
          { x: base.x - 1.4, y: base.y - 4.4 },
          { x: base.x, y: base.y - 2.6 },
          { x: base.x + 1.4, y: base.y - 4.6 },
          { x: base.x + 3.6, y: base.y - 1.2 },
          { x: base.x, y: base.y + 0.6 },
        ],
        bladeFill,
        '#365314',
        0.65,
      );
    }
  }
}

// =========================================================================
// 3. LUMBUNG: Raised stilt house (4 stilts) + box body + tall curved saddle roof
// =========================================================================
function drawLumbung(ctx: CanvasRenderingContext2D, iso: IsoHelper) {
  const { pt, poly, box, hs } = iso;
  iso.shadow(0.76, 0.68, 2.5);

  // Subtle dirt yard pad
  poly(
    [pt(-0.74, -0.74), pt(0.74, -0.74), pt(0.74, 0.74), pt(-0.74, 0.74)],
    '#b89c72',
    'rgba(79, 48, 24, 0.35)',
    0.8,
  );

  // Four stilts (drawn back-to-front)
  const zStilt = 9.5 * hs;
  const stiltCoords: [number, number][] = [
    [-0.44, -0.44], // back
    [0.44, -0.44],  // right
    [-0.44, 0.44],  // left
    [0.44, 0.44],   // front
  ];
  const stiltR = 0.08;
  for (const [su, sv] of stiltCoords) {
    box(
      su - stiltR,
      su + stiltR,
      sv - stiltR,
      sv + stiltR,
      0,
      zStilt,
      PALETTE.timberDark,
      PALETTE.woodDark,
      null,
      0.95,
    );
  }

  // Timber floor platform frame resting on stilts
  const zFloorTop = zStilt + 2.2;
  box(
    -0.56,
    0.56,
    -0.56,
    0.56,
    zStilt - 0.5,
    zFloorTop,
    PALETTE.woodDark,
    PALETTE.woodMid,
    PALETTE.woodLight,
    1.0,
  );

  // Raised granary box body
  const zBodyTop = zFloorTop + 11.5 * hs;
  box(
    -0.48,
    0.48,
    -0.48,
    0.48,
    zFloorTop,
    zBodyTop,
    PALETTE.creamDark,
    PALETTE.creamLight,
    null,
    1.05,
  );

  // Horizontal bamboo-plank accent lines on left wall & small granary door on right wall
  ctx.save();
  ctx.strokeStyle = 'rgba(79, 48, 24, 0.45)';
  ctx.lineWidth = 0.9;
  for (const frac of [0.33, 0.66]) {
    const zLine = zFloorTop + (zBodyTop - zFloorTop) * frac;
    const p1 = pt(-0.48, 0.48, zLine);
    const p2 = pt(0.48, 0.48, zLine);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
  }
  ctx.restore();

  // Granary hatch door on right face
  poly(
    [
      pt(0.485, -0.18, zFloorTop + 1.5),
      pt(0.485, 0.18, zFloorTop + 1.5),
      pt(0.485, 0.18, zFloorTop + 8.0 * hs),
      pt(0.485, -0.18, zFloorTop + 8.0 * hs),
    ],
    PALETTE.woodDark,
    OUTLINE,
    0.9,
  );

  // Tall curved saddle roof (atap pelana tinggi melengkung)
  // Ridge along u-axis (-0.72..+0.72), upswept tips at (-0.82, 0) & (+0.82, 0)
  // Cross-section curve sampled in 4 flat poly segments per side (arch/lumbung silhouette)
  const zEave = zBodyTop - 1.5;
  const zPeak = zBodyTop + 23.0 * hs;
  const zTipBoost = 3.2 * hs;

  // Profile points from ridge (t=0) down to eave (t=1)
  // v widens smoothly while z drops in a tall convex/bell arch
  const profile: { v: number; zFrac: number }[] = [
    { v: 0.0, zFrac: 1.0 },
    { v: 0.22, zFrac: 0.72 },
    { v: 0.48, zFrac: 0.36 },
    { v: 0.74, zFrac: 0.0 },
  ];

  const ridgeU0 = -0.78;
  const ridgeU1 = 0.78;
  const eaveU0 = -0.60;
  const eaveU1 = 0.60;

  const sampleRoofPt = (uSide: 'back' | 'front', vSign: -1 | 1, idx: number): Pt => {
    const p = profile[idx];
    const t = idx / (profile.length - 1);
    const uVal =
      uSide === 'back'
        ? ridgeU0 + (eaveU0 - ridgeU0) * t
        : ridgeU1 + (eaveU1 - ridgeU1) * t;
    const zVal = zEave + (zPeak - zEave) * p.zFrac + (idx === 0 ? zTipBoost : 0);
    return pt(uVal, vSign * p.v, zVal);
  };

  // Back slope (v < 0) - darker thatch
  for (let i = 0; i < profile.length - 1; i++) {
    poly(
      [
        sampleRoofPt('back', -1, i),
        sampleRoofPt('front', -1, i),
        sampleRoofPt('front', -1, i + 1),
        sampleRoofPt('back', -1, i + 1),
      ],
      i === 0 ? '#7d4418' : '#8c4e1d',
      OUTLINE,
      0.9,
    );
  }

  // Front-left curved slope (v > 0) - faceted warm golden-brown thatch
  const frontShades = [PALETTE.thatchLight, PALETTE.thatchMid, PALETTE.thatchDark];
  for (let i = 0; i < profile.length - 1; i++) {
    poly(
      [
        sampleRoofPt('back', 1, i),
        sampleRoofPt('front', 1, i),
        sampleRoofPt('front', 1, i + 1),
        sampleRoofPt('back', 1, i + 1),
      ],
      frontShades[i],
      OUTLINE,
      0.95,
    );
  }

  // Curved high gable end facing viewer-right (u = front)
  const gablePts: Pt[] = [];
  for (let i = profile.length - 1; i >= 0; i--) {
    gablePts.push(sampleRoofPt('front', -1, i));
  }
  for (let i = 1; i < profile.length; i++) {
    gablePts.push(sampleRoofPt('front', 1, i));
  }
  poly(gablePts, PALETTE.woodMid, OUTLINE, 1.05);

  // Decorative warm gold-terracotta ridge beam along curved crest
  const r0 = sampleRoofPt('back', 1, 0);
  const rMid = pt(0, 0, zPeak);
  const r1 = sampleRoofPt('front', 1, 0);
  ctx.save();
  ctx.strokeStyle = PALETTE.terraLight;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(r0.x, r0.y);
  ctx.lineTo(rMid.x, rMid.y);
  ctx.lineTo(r1.x, r1.y);
  ctx.stroke();
  ctx.restore();
}

// =========================================================================
// 4. JATI (Penggergajian): Long timber block + stacked cylindrical logs beside it
// =========================================================================
function drawIsoLog(
  ctx: CanvasRenderingContext2D,
  iso: IsoHelper,
  u0: number,
  u1: number,
  vCenter: number,
  zCenter: number,
  radius: number,
) {
  const { pt, poly } = iso;
  const pBack = pt(u0, vCenter, zCenter);
  const pFront = pt(u1, vCenter, zCenter);

  // Cylinder bark body (2 flat tone bands: lit top, shaded bottom)
  poly(
    [
      { x: pBack.x, y: pBack.y - radius },
      { x: pFront.x, y: pFront.y - radius },
      { x: pFront.x, y: pFront.y + radius * 0.1 },
      { x: pBack.x, y: pBack.y + radius * 0.1 },
    ],
    PALETTE.woodMid,
    OUTLINE,
    0.85,
  );
  poly(
    [
      { x: pBack.x, y: pBack.y + radius * 0.1 },
      { x: pFront.x, y: pFront.y + radius * 0.1 },
      { x: pFront.x, y: pFront.y + radius },
      { x: pBack.x, y: pBack.y + radius },
    ],
    PALETTE.timberDark,
    OUTLINE,
    0.85,
  );

  // Circular cut wood end facing viewer-right
  ctx.save();
  ctx.fillStyle = PALETTE.woodPale;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.ellipse(pFront.x, pFront.y, radius * 0.85, radius, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner heartwood ring dot
  ctx.fillStyle = PALETTE.woodLight;
  ctx.beginPath();
  ctx.ellipse(pFront.x, pFront.y, radius * 0.36, radius * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawIsoLogOriented(
  ctx: CanvasRenderingContext2D,
  iso: IsoHelper,
  axis: 'u' | 'v',
  a0: number,
  a1: number,
  crossCenter: number,
  zCenter: number,
  radius: number,
) {
  const start = Math.min(a0, a1);
  const end = Math.max(a0, a1);
  if (axis === 'u') {
    drawIsoLog(ctx, iso, start, end, crossCenter, zCenter, radius);
    return;
  }

  const { pt, poly } = iso;
  const pBack = pt(crossCenter, start, zCenter);
  const pFront = pt(crossCenter, end, zCenter);

  // Cylinder bark body running along v-axis (NE -> SW)
  poly(
    [
      { x: pBack.x, y: pBack.y - radius },
      { x: pFront.x, y: pFront.y - radius },
      { x: pFront.x, y: pFront.y + radius * 0.1 },
      { x: pBack.x, y: pBack.y + radius * 0.1 },
    ],
    PALETTE.woodMid,
    OUTLINE,
    0.85,
  );
  poly(
    [
      { x: pBack.x, y: pBack.y + radius * 0.1 },
      { x: pFront.x, y: pFront.y + radius * 0.1 },
      { x: pFront.x, y: pFront.y + radius },
      { x: pBack.x, y: pBack.y + radius },
    ],
    PALETTE.timberDark,
    OUTLINE,
    0.85,
  );

  // Circular cut wood end facing viewer-left (+v, slightly shaded vs +u)
  ctx.save();
  ctx.fillStyle = '#d8b47c';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.ellipse(pFront.x, pFront.y, radius * 0.85, radius, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = PALETTE.woodMid;
  ctx.beginPath();
  ctx.ellipse(pFront.x, pFront.y, radius * 0.36, radius * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawJati(ctx: CanvasRenderingContext2D, iso: IsoHelper) {
  const { pt, poly, box, hs } = iso;
  iso.shadow(0.84, 0.76, 2.5);

  // Timber yard sawdust base
  poly(
    [pt(-0.86, -0.86), pt(0.86, -0.86), pt(0.86, 0.86), pt(-0.86, 0.86)],
    '#c9ae7e',
    'rgba(79, 48, 24, 0.35)',
    0.8,
  );

  // Long sawmill timber block occupying back-left half
  const zWall = 12.5 * hs;
  box(
    -0.76,
    0.72,
    -0.74,
    0.04,
    0,
    zWall,
    PALETTE.woodDark,
    PALETTE.woodLight,
    null,
    1.05,
  );

  // Open saw-bay cutout on left-front wall with metallic saw blade accent
  poly(
    [
      pt(-0.42, 0.045, 1.0),
      pt(0.32, 0.045, 1.0),
      pt(0.32, 0.045, zWall * 0.72),
      pt(-0.42, 0.045, zWall * 0.72),
    ],
    '#3b2313',
    OUTLINE,
    0.8,
  );
  const sawCenter = pt(-0.06, 0.05, zWall * 0.34);
  ctx.save();
  ctx.fillStyle = '#cbd5e1';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(sawCenter.x, sawCenter.y, 4.2, Math.PI, Math.PI * 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Slanted shed/gable terracotta-brown roof on sawmill block
  const zBackRidge = zWall + 8.0 * hs;
  const zFrontEave = zWall - 1.0;
  // Roof main slope facing front-left
  poly(
    [
      pt(-0.82, -0.78, zBackRidge),
      pt(0.78, -0.78, zBackRidge),
      pt(0.78, 0.14, zFrontEave),
      pt(-0.82, 0.14, zFrontEave),
    ],
    PALETTE.terraMid,
    OUTLINE,
    1.05,
  );
  // Roof triangular right gable cap
  poly(
    [
      pt(0.72, -0.74, zWall),
      pt(0.72, 0.04, zWall),
      pt(0.72, -0.74, zBackRidge),
    ],
    PALETTE.woodMid,
    OUTLINE,
    0.95,
  );
  // Bright edge highlight strip along top ridge
  poly(
    [
      pt(-0.82, -0.78, zBackRidge),
      pt(0.78, -0.78, zBackRidge),
      pt(0.78, -0.62, zBackRidge - 1.5),
      pt(-0.82, -0.62, zBackRidge - 1.5),
    ],
    PALETTE.terraLight,
    OUTLINE,
    0.85,
  );

  // Stacked cylindrical logs beside the sawmill (pyramid 3 + 2 + 1)
  const logR = 3.4;
  const uStart = -0.56;
  const uEnd = 0.56;
  // Bottom row (3 logs, back-to-front in v)
  drawIsoLog(ctx, iso, uStart, uEnd, 0.30, logR, logR);
  drawIsoLog(ctx, iso, uStart, uEnd, 0.52, logR, logR);
  drawIsoLog(ctx, iso, uStart, uEnd, 0.74, logR, logR);
  // Middle row (2 logs)
  drawIsoLog(ctx, iso, uStart, uEnd, 0.41, logR * 2.55, logR);
  drawIsoLog(ctx, iso, uStart, uEnd, 0.63, logR * 2.55, logR);
  // Top log (1 log)
  drawIsoLog(ctx, iso, uStart, uEnd, 0.52, logR * 4.1, logR);
}

// =========================================================================
// 5. PANDAI_BESI: Low stone block + chimney with small glowing orange tip
// =========================================================================
function drawPandaiBesi(iso: IsoHelper) {
  const { pt, poly, box, hs } = iso;
  iso.shadow(0.84, 0.75, 2.5);

  // Dark basalt/ash smithy pad
  poly(
    [pt(-0.84, -0.84), pt(0.84, -0.84), pt(0.84, 0.84), pt(-0.84, 0.84)],
    '#6e6a64',
    OUTLINE,
    0.9,
  );

  // Tall brick/stone chimney at back-left corner (drawn before front roof if needed, or after)
  const zBlockTop = 10.5 * hs;
  const zRoofTop = zBlockTop + 5.5 * hs;
  const zChimneyTop = 27.0 * hs;

  // Low sturdy stone forge block
  box(
    -0.68,
    0.66,
    -0.56,
    0.64,
    0,
    zBlockTop,
    PALETTE.stoneDark,
    PALETTE.stoneLight,
    null,
    1.05,
  );

  // Glowing forge mouth opening on front-right wall
  poly(
    [
      pt(0.665, -0.22, 1.0),
      pt(0.665, 0.28, 1.0),
      pt(0.665, 0.22, zBlockTop * 0.68),
      pt(0.665, -0.16, zBlockTop * 0.68),
    ],
    '#ea580c',
    OUTLINE,
    0.9,
  );
  poly(
    [
      pt(0.67, -0.10, 1.6),
      pt(0.67, 0.16, 1.6),
      pt(0.67, 0.10, zBlockTop * 0.45),
      pt(0.67, -0.06, zBlockTop * 0.45),
    ],
    '#fde047',
    null,
  );

  // Low sloped terracotta-slate roof on stone block
  drawTruncatedPyramid(
    iso,
    -0.74,
    0.72,
    -0.62,
    0.70,
    -0.46,
    0.44,
    -0.36,
    0.40,
    zBlockTop - 0.6,
    zRoofTop,
    '#5e291d',
    '#783424',
    PALETTE.terraDark,
    PALETTE.terraMid,
    '#6b6761',
  );

  // Brick/stone chimney rising above roof
  box(
    -0.56,
    -0.14,
    -0.46,
    -0.04,
    zRoofTop - 2,
    zChimneyTop,
    PALETTE.terraDark,
    PALETTE.terraLight,
    null,
    1.05,
  );
  // Chimney stone rim collar
  box(
    -0.62,
    -0.08,
    -0.52,
    0.02,
    zChimneyTop - 2.6,
    zChimneyTop + 0.8,
    PALETTE.stoneDark,
    PALETTE.stoneLight,
    '#3b2316',
    1.0,
  );

  // Small glowing orange fire tip at chimney mouth
  const chTop = pt(-0.35, -0.25, zChimneyTop + 0.8);
  // Glowing ember bed inside chimney top
  poly(
    [
      pt(-0.52, -0.42, zChimneyTop + 0.8),
      pt(-0.18, -0.42, zChimneyTop + 0.8),
      pt(-0.18, -0.08, zChimneyTop + 0.8),
      pt(-0.52, -0.08, zChimneyTop + 0.8),
    ],
    '#f97316',
    null,
  );
  // Small crisp polygonal flame tongues
  poly(
    [
      { x: chTop.x - 4.2, y: chTop.y + 0.5 },
      { x: chTop.x - 1.4, y: chTop.y - 7.8 },
      { x: chTop.x + 1.0, y: chTop.y - 4.2 },
      { x: chTop.x + 3.2, y: chTop.y - 6.6 },
      { x: chTop.x + 4.2, y: chTop.y + 0.5 },
    ],
    '#f97316',
    '#9a3412',
    0.8,
  );
  poly(
    [
      { x: chTop.x - 2.2, y: chTop.y + 0.2 },
      { x: chTop.x - 0.5, y: chTop.y - 4.6 },
      { x: chTop.x + 1.2, y: chTop.y - 2.8 },
      { x: chTop.x + 2.2, y: chTop.y + 0.2 },
    ],
    '#fde047',
    null,
  );

  // Small dark iron anvil in front yard corner
  box(0.28, 0.56, 0.66, 0.84, 0, 3.6, '#334155', '#475569', '#94a3b8', 0.85);
}

// =========================================================================
// 6. PASAR: Three small stalls with triangular tent roofs in 3 distinct colors
// =========================================================================
function drawMarketStall(
  ctx: CanvasRenderingContext2D,
  iso: IsoHelper,
  cu: number,
  cv: number,
  tentLeft: string,
  tentRight: string,
  tentBack: string,
  goodsColor: string,
) {
  const { pt, poly, box, hs } = iso;
  const r = 0.30;
  const zCounter = 5.5 * hs;
  const zEave = 10.5 * hs;
  const zPeak = 19.5 * hs;

  // Wooden counter box
  box(
    cu - r,
    cu + r,
    cv - r,
    cv + r,
    0,
    zCounter,
    PALETTE.woodDark,
    PALETTE.creamLight,
    goodsColor,
    0.9,
  );

  // Four thin wooden tent poles
  ctx.save();
  ctx.strokeStyle = PALETTE.timberDark;
  ctx.lineWidth = 1.4;
  const corners: [number, number][] = [
    [cu - r, cv - r],
    [cu + r, cv - r],
    [cu - r, cv + r],
    [cu + r, cv + r],
  ];
  for (const [pu, pv] of corners) {
    const p0 = pt(pu, pv, zCounter);
    const p1 = pt(pu, pv, zEave);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
  }
  ctx.restore();

  // Triangular pyramid tent awning
  const tr = r + 0.08;
  drawPointedPyramid(
    iso,
    cu - tr,
    cu + tr,
    cv - tr,
    cv + tr,
    zEave - 0.8,
    zPeak,
    tentBack,
    tentBack,
    tentLeft,
    tentRight,
  );

  // Small finial dot on tent peak
  const apex = pt(cu, cv, zPeak);
  poly(
    [
      { x: apex.x, y: apex.y - 2.4 },
      { x: apex.x + 1.8, y: apex.y - 0.6 },
      { x: apex.x, y: apex.y + 0.8 },
      { x: apex.x - 1.8, y: apex.y - 0.6 },
    ],
    PALETTE.goldLight,
    OUTLINE,
    0.7,
  );
}

function drawPasar(ctx: CanvasRenderingContext2D, iso: IsoHelper) {
  const { pt, poly } = iso;
  iso.shadow(0.86, 0.78, 2.5);

  // Warm terracotta-rimmed market plaza stone pad
  poly(
    [pt(-0.88, -0.88), pt(0.88, -0.88), pt(0.88, 0.88), pt(-0.88, 0.88)],
    PALETTE.terraMid,
    OUTLINE,
    1.0,
  );
  poly(
    [pt(-0.78, -0.78), pt(0.78, -0.78), pt(0.78, 0.78), pt(-0.78, 0.78)],
    PALETTE.earthLight,
    '#9a7b4d',
    0.85,
  );

  // Three distinct stalls sorted back-to-front by (cu + cv)
  // 1. Back-top stall: Vermilion Red (u=-0.38, v=-0.38 -> sum -0.76)
  drawMarketStall(ctx, iso, -0.38, -0.38, '#b91c1c', '#ef4444', '#991b1b', '#fca5a5');
  // 2. Right stall: Cerulean Blue (u=+0.40, v=-0.26 -> sum +0.14)
  drawMarketStall(ctx, iso, 0.40, -0.26, '#0369a1', '#0ea5e9', '#075985', '#bae6fd');
  // 3. Front-left stall: Saffron Gold (u=-0.16, v=+0.42 -> sum +0.26)
  drawMarketStall(ctx, iso, -0.16, 0.42, '#b45309', '#f59e0b', '#92400e', '#fef08a');
}

// =========================================================================
// 7. PELABUHAN: Wooden plank pier protruding toward nearest adjacent water tile + 2 mooring posts
// =========================================================================
function findNearestWaterDirection(
  gx: number,
  gy: number,
  size: 1 | 2,
  tileRows?: readonly string[],
  gridCols = VILLAGE_GRID_SIZE,
  gridRows = VILLAGE_GRID_SIZE,
): { du: number; dv: number } | null {
  let anyAdjacent = false;
  for (let dx = 0; dx < size && !anyAdjacent; dx++) {
    for (let dy = 0; dy < size && !anyAdjacent; dy++) {
      if (isVillageTileAdjacentToWater(gx + dx, gy + dy, tileRows)) {
        anyAdjacent = true;
      }
    }
  }
  if (!anyAdjacent) return null;

  const isInBoundsWater = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= gridCols || y >= gridRows) return false;
    return getVillageTileType(x, y, tileRows) === 'A';
  };

  const sides = [
    { du: 1, dv: 0, score: 0 },
    { du: 0, dv: -1, score: 0 },
    { du: 0, dv: 1, score: 0 },
    { du: -1, dv: 0, score: 0 },
  ];

  for (let i = 0; i < size; i++) {
    if (isInBoundsWater(gx + size, gy + i)) sides[0].score++;
    if (isInBoundsWater(gx + i, gy - 1)) sides[1].score++;
    if (isInBoundsWater(gx + i, gy + size)) sides[2].score++;
    if (isInBoundsWater(gx - 1, gy + i)) sides[3].score++;
  }

  let best: { du: number; dv: number; score: number } | null = null;
  for (const s of sides) {
    if (s.score > 0 && (!best || s.score > best.score)) {
      best = s;
    }
  }
  return best ? { du: best.du, dv: best.dv } : null;
}

function drawMooringPost(iso: IsoHelper, u: number, v: number, zBase: number, height: number) {
  const { box } = iso;
  const r = 0.085;
  box(u - r, u + r, v - r, v + r, zBase, zBase + height, PALETTE.timberDark, PALETTE.woodDark, PALETTE.woodMid, 0.9);
  // Rope band around mooring post
  box(
    u - r * 1.25,
    u + r * 1.25,
    v - r * 1.25,
    v + r * 1.25,
    zBase + height * 0.35,
    zBase + height * 0.62,
    '#c8b38a',
    '#efe1c2',
    null,
    0.75,
  );
}

function drawPelabuhan(
  iso: IsoHelper,
  building: VillageBuildingRenderInput,
  options?: DrawVillageBuildingOptions,
) {
  const { pt, poly, box, hs } = iso;
  const waterDir = findNearestWaterDirection(
    building.gx,
    building.gy,
    building.size,
    options?.tileRows,
    options?.gridCols ?? VILLAGE_GRID_SIZE,
    options?.gridRows ?? VILLAGE_GRID_SIZE,
  );

  iso.shadow(0.84, 0.74, 2.5);

  const zDeck0 = 2.0;
  const zDeck1 = 4.6;
  const postH = 7.8 * Math.min(1.45, hs);

  if (!waterDir) {
    // No adjacent water: keep the entire wooden pier deck inside the building tile footprint
    // Support pilings
    for (const [pu, pv] of [
      [-0.74, 0.74],
      [0.0, 0.74],
      [0.74, 0.74],
      [0.74, 0.0],
      [0.74, -0.74],
    ]) {
      box(pu - 0.06, pu + 0.06, pv - 0.06, pv + 0.06, -1, zDeck0, PALETTE.timberDark, PALETTE.woodDark, null, 0.8);
    }

    // Main wooden pier base inside tile
    box(-0.84, 0.84, -0.84, 0.84, zDeck0, zDeck1, PALETTE.woodDark, PALETTE.woodMid, PALETTE.woodLight, 1.0);

    // Individual polygonal planks across the deck
    const plankCount = 7;
    const step = 1.64 / plankCount;
    for (let i = 0; i < plankCount; i++) {
      const uA = -0.82 + i * step + 0.02;
      const uB = -0.82 + (i + 1) * step - 0.02;
      poly(
        [pt(uA, -0.80, zDeck1), pt(uB, -0.80, zDeck1), pt(uB, 0.80, zDeck1), pt(uA, 0.80, zDeck1)],
        i % 2 === 0 ? '#c49258' : '#b27f46',
        OUTLINE,
        0.75,
      );
    }

    // Compact harbour shed at back-left of dock
    const zShedWall = zDeck1 + 9.5 * hs;
    const zShedPeak = zShedWall + 7.5 * hs;
    box(-0.72, 0.06, -0.72, -0.02, zDeck1, zShedWall, PALETTE.creamDark, PALETTE.creamLight, null, 1.0);
    drawPointedPyramid(
      iso,
      -0.78,
      0.12,
      -0.78,
      0.04,
      zShedWall - 0.8,
      zShedPeak,
      '#1e4e5f',
      '#286275',
      PALETTE.terraDark,
      PALETTE.terraLight,
    );

    // Two mooring bollards on outer front edges
    drawMooringPost(iso, 0.66, 0.12, zDeck1, postH);
    drawMooringPost(iso, 0.12, 0.66, zDeck1, postH);
    return;
  }

  // Oriented dock extending toward waterDir (du, dv)
  const { du, dv } = waterDir;
  const su = -dv;
  const sv = du;

  const toUV = (f: number, s: number): [number, number] => [f * du + s * su, f * dv + s * sv];

  const drawOrientedBox = (
    f0: number,
    f1: number,
    s0: number,
    s1: number,
    z0: number,
    z1: number,
    leftC: string,
    rightC: string,
    topC: string | null,
    lw = 1.0,
  ) => {
    const c1 = toUV(f0, s0);
    const c2 = toUV(f1, s0);
    const c3 = toUV(f1, s1);
    const c4 = toUV(f0, s1);
    const u0 = Math.min(c1[0], c2[0], c3[0], c4[0]);
    const u1 = Math.max(c1[0], c2[0], c3[0], c4[0]);
    const v0 = Math.min(c1[1], c2[1], c3[1], c4[1]);
    const v1 = Math.max(c1[1], c2[1], c3[1], c4[1]);
    box(u0, u1, v0, v1, z0, z1, leftC, rightC, topC, lw);
  };

  const protrudeUV = (2 / building.size) * 0.62;
  const pierEnd = 1.0 + protrudeUV;

  const drawPierSection = () => {
    // Wooden support pilings extending into water
    const pilingFs = [0.42, 0.96, pierEnd - 0.14];
    for (const pf of pilingFs) {
      for (const ps of [-0.46, 0.46]) {
        const [pu, pv] = toUV(pf, ps);
        box(pu - 0.06, pu + 0.06, pv - 0.06, pv + 0.06, -2.5, zDeck0, PALETTE.timberDark, PALETTE.woodDark, null, 0.8);
      }
    }

    // Protruding pier substructure box
    drawOrientedBox(0.06, pierEnd, -0.54, 0.54, zDeck0, zDeck1, PALETTE.woodDark, PALETTE.woodMid, PALETTE.woodLight, 1.0);

    // Individual polygonal planks along the pier
    const plankCount = 7;
    const fStart = 0.08;
    const fStep = (pierEnd - fStart) / plankCount;
    for (let i = 0; i < plankCount; i++) {
      const fa = fStart + i * fStep + 0.02;
      const fb = fStart + (i + 1) * fStep - 0.02;
      const p1 = toUV(fa, -0.52);
      const p2 = toUV(fb, -0.52);
      const p3 = toUV(fb, 0.52);
      const p4 = toUV(fa, 0.52);
      poly(
        [pt(p1[0], p1[1], zDeck1), pt(p2[0], p2[1], zDeck1), pt(p3[0], p3[1], zDeck1), pt(p4[0], p4[1], zDeck1)],
        i % 2 === 0 ? '#c8965c' : '#b37f45',
        OUTLINE,
        0.78,
      );
    }

    // Two mooring bollards near outer pier tip
    const m1 = toUV(pierEnd - 0.16, -0.42);
    const m2 = toUV(pierEnd - 0.16, 0.42);
    if (m1[0] + m1[1] < m2[0] + m2[1]) {
      drawMooringPost(iso, m1[0], m1[1], zDeck1, postH);
      drawMooringPost(iso, m2[0], m2[1], zDeck1, postH);
    } else {
      drawMooringPost(iso, m2[0], m2[1], zDeck1, postH);
      drawMooringPost(iso, m1[0], m1[1], zDeck1, postH);
    }
  };

  const drawLandwardWharf = () => {
    // Landward wooden quay platform
    drawOrientedBox(-0.84, 0.14, -0.82, 0.82, 0, zDeck1, PALETTE.woodDark, PALETTE.woodMid, '#ba884e', 1.0);

    // Wharf planks
    const quayPlanks = 4;
    const qStep = 0.94 / quayPlanks;
    for (let i = 0; i < quayPlanks; i++) {
      const fa = -0.82 + i * qStep + 0.02;
      const fb = -0.82 + (i + 1) * qStep - 0.02;
      const p1 = toUV(fa, -0.80);
      const p2 = toUV(fb, -0.80);
      const p3 = toUV(fb, 0.80);
      const p4 = toUV(fa, 0.80);
      poly(
        [pt(p1[0], p1[1], zDeck1), pt(p2[0], p2[1], zDeck1), pt(p3[0], p3[1], zDeck1), pt(p4[0], p4[1], zDeck1)],
        i % 2 === 0 ? '#bd8b50' : '#ab793f',
        OUTLINE,
        0.72,
      );
    }

    // Small harbour warehouse & salt-cargo crate on landward wharf
    const zShedWall = zDeck1 + 9.2 * hs;
    const zShedPeak = zShedWall + 7.2 * hs;
    const sc1 = toUV(-0.74, -0.68);
    const sc2 = toUV(-0.04, 0.22);
    const su0 = Math.min(sc1[0], sc2[0]);
    const su1 = Math.max(sc1[0], sc2[0]);
    const sv0 = Math.min(sc1[1], sc2[1]);
    const sv1 = Math.max(sc1[1], sc2[1]);

    box(su0, su1, sv0, sv1, zDeck1, zShedWall, PALETTE.creamDark, PALETTE.creamLight, null, 1.0);
    drawPointedPyramid(
      iso,
      su0 - 0.06,
      su1 + 0.06,
      sv0 - 0.06,
      sv1 + 0.06,
      zShedWall - 0.8,
      zShedPeak,
      '#1e4e5f',
      '#286275',
      '#1d6378',
      '#2e8299',
    );

    // Goods crate beside shed
    drawOrientedBox(-0.62, -0.22, 0.34, 0.72, zDeck1, zDeck1 + 4.8, PALETTE.terraDark, PALETTE.terraLight, PALETTE.earthLight, 0.85);
  };

  // Painter order: if water is behind (du + dv < 0), draw pier first then landward wharf
  if (du + dv < 0) {
    drawPierSection();
    drawLandwardWharf();
  } else {
    drawLandwardWharf();
    drawPierSection();
  }
}

// =========================================================================
// 8. BARAK: Long gable-roofed block + small watchtower at one end
// =========================================================================
function drawBarak(iso: IsoHelper) {
  const { pt, poly, box, hs } = iso;
  iso.shadow(0.86, 0.76, 2.5);

  // Drill courtyard base
  poly(
    [pt(-0.86, -0.86), pt(0.86, -0.86), pt(0.86, 0.86), pt(-0.86, 0.86)],
    '#b8a07a',
    'rgba(79, 48, 24, 0.35)',
    0.8,
  );

  // Small watchtower at back-left end (u ∈ [-0.78, -0.26], v ∈ [-0.72, -0.20])
  // Drawn BEFORE the long hall so the hall connects cleanly in front
  const zTowerShaft = 22.0 * hs;
  const zTowerTop = zTowerShaft + 3.2;
  box(
    -0.76,
    -0.26,
    -0.72,
    -0.22,
    0,
    zTowerShaft,
    PALETTE.stoneDark,
    PALETTE.stoneLight,
    null,
    1.0,
  );
  // Watchtower overhanging timber deck
  box(
    -0.82,
    -0.20,
    -0.78,
    -0.16,
    zTowerShaft - 1,
    zTowerTop,
    PALETTE.woodDark,
    PALETTE.woodLight,
    PALETTE.stoneTop,
    0.95,
  );
  // Watchtower pointed terracotta cap
  const zTowerApex = zTowerTop + 8.5 * hs;
  drawPointedPyramid(
    iso,
    -0.84,
    -0.18,
    -0.80,
    -0.14,
    zTowerTop - 0.5,
    zTowerApex,
    '#6e1f19',
    '#87271f',
    '#992820',
    '#c43b2f',
  );
  // Small crimson pennant on watchtower
  const tApex = pt(-0.51, -0.47, zTowerApex);
  poly(
    [
      { x: tApex.x, y: tApex.y - 7.5 },
      { x: tApex.x + 8.5, y: tApex.y - 5.2 },
      { x: tApex.x, y: tApex.y - 2.6 },
    ],
    '#dc2626',
    OUTLINE,
    0.75,
  );

  // Long barracks hall (u ∈ [-0.66, 0.76], v ∈ [-0.16, 0.58])
  const zHallWall = 11.5 * hs;
  box(
    -0.66,
    0.76,
    -0.16,
    0.58,
    0,
    zHallWall,
    PALETTE.creamDark,
    PALETTE.creamLight,
    null,
    1.05,
  );

  // Crimson military door & shield accents on hall walls
  poly(
    [
      pt(0.765, 0.04, 0),
      pt(0.765, 0.38, 0),
      pt(0.765, 0.38, zHallWall * 0.65),
      pt(0.765, 0.04, zHallWall * 0.65),
    ],
    PALETTE.timberDark,
    OUTLINE,
    0.85,
  );
  for (const su of [-0.36, 0.04, 0.44]) {
    const sh = pt(su, 0.585, zHallWall * 0.48);
    poly(
      [
        { x: sh.x, y: sh.y - 3.2 },
        { x: sh.x + 2.4, y: sh.y - 1.2 },
        { x: sh.x, y: sh.y + 3.0 },
        { x: sh.x - 2.4, y: sh.y - 1.2 },
      ],
      '#b91c1c',
      OUTLINE,
      0.7,
    );
  }

  // Gable roof (atap pelana) along u axis
  const zGablePeak = zHallWall + 10.5 * hs;
  const vMid = 0.21;
  // Back slope (v from -0.22 to vMid)
  poly(
    [
      pt(-0.72, -0.22, zHallWall - 1.0),
      pt(0.82, -0.22, zHallWall - 1.0),
      pt(0.82, vMid, zGablePeak),
      pt(-0.72, vMid, zGablePeak),
    ],
    '#7c221b',
    OUTLINE,
    0.95,
  );
  // Front-left slope (v from vMid to 0.64)
  poly(
    [
      pt(-0.72, vMid, zGablePeak),
      pt(0.82, vMid, zGablePeak),
      pt(0.82, 0.64, zHallWall - 1.0),
      pt(-0.72, 0.64, zHallWall - 1.0),
    ],
    '#a33025',
    OUTLINE,
    1.05,
  );
  // Right gable triangle end (u = 0.76)
  poly(
    [
      pt(0.76, -0.16, zHallWall),
      pt(0.76, 0.58, zHallWall),
      pt(0.76, vMid, zGablePeak),
    ],
    '#c84637',
    OUTLINE,
    1.0,
  );
}

// =========================================================================
// 9. BENTENG: Sturdy stone tower with crenellated parapet & arched doorway
// =========================================================================
function drawBenteng(ctx: CanvasRenderingContext2D, iso: IsoHelper) {
  const { pt, poly, box, hs } = iso;
  iso.shadow(0.82, 0.76, 2.0);

  // Heavy base plinth
  const zPlinth = 3.6;
  box(-0.76, 0.76, -0.76, 0.76, 0, zPlinth, PALETTE.stoneDark, PALETTE.stoneMid, PALETTE.stoneLight, 1.0);

  // Main sturdy stone shaft
  const zShaftTop = zPlinth + 21.0 * hs;
  box(-0.62, 0.62, -0.62, 0.62, zPlinth, zShaftTop, PALETTE.stoneDark, PALETTE.stoneLight, null, 1.05);

  // Majapahit terracotta masonry band near top of shaft
  const zBand0 = zShaftTop - 4.2;
  const zBand1 = zShaftTop - 1.4;
  poly(
    [pt(-0.625, 0.625, zBand0), pt(0.625, 0.625, zBand0), pt(0.625, 0.625, zBand1), pt(-0.625, 0.625, zBand1)],
    PALETTE.terraDark,
    null,
  );
  poly(
    [pt(0.625, 0.625, zBand0), pt(0.625, -0.625, zBand0), pt(0.625, -0.625, zBand1), pt(0.625, 0.625, zBand1)],
    PALETTE.terraLight,
    null,
  );

  // Arched doorway (pintu lengkung) on right front face
  const dBottom0 = pt(0.628, 0.24, zPlinth);
  const dBottom1 = pt(0.628, -0.24, zPlinth);
  const dSpring0 = pt(0.628, 0.24, zPlinth + 6.2 * hs);
  const dSpring1 = pt(0.628, -0.24, zPlinth + 6.2 * hs);
  const dArchPeak = pt(0.628, 0, zPlinth + 9.8 * hs);
  ctx.save();
  ctx.fillStyle = '#261912';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 0.95;
  ctx.beginPath();
  ctx.moveTo(dBottom0.x, dBottom0.y);
  ctx.lineTo(dSpring0.x, dSpring0.y);
  ctx.quadraticCurveTo(dArchPeak.x, dArchPeak.y, dSpring1.x, dSpring1.y);
  ctx.lineTo(dBottom1.x, dBottom1.y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Arrow-slit embrasure on left shaded face
  poly(
    [
      pt(-0.08, 0.628, zPlinth + 9.5 * hs),
      pt(0.08, 0.628, zPlinth + 9.5 * hs),
      pt(0.08, 0.628, zPlinth + 14.5 * hs),
      pt(-0.08, 0.628, zPlinth + 14.5 * hs),
    ],
    '#261912',
    null,
  );

  // Overhanging parapet crown slab
  const zParapet = zShaftTop + 3.0;
  box(-0.74, 0.74, -0.74, 0.74, zShaftTop - 0.5, zParapet, PALETTE.stoneMid, PALETTE.stoneLight, PALETTE.stoneTop, 1.0);

  // Crenellated merlons (gerigi di atas) drawn back-to-front
  const merlonH = 4.2;
  const merlons: [number, number, number, number][] = [
    [-0.74, -0.34, -0.74, -0.34], // back corner
    [0.34, 0.74, -0.74, -0.34],   // right-back corner
    [-0.74, -0.34, 0.34, 0.74],   // left-front corner
    [-0.18, 0.18, 0.42, 0.74],    // front-left mid merlon
    [0.42, 0.74, -0.18, 0.18],    // front-right mid merlon
    [0.34, 0.74, 0.34, 0.74],     // front corner
  ];
  for (const [mu0, mu1, mv0, mv1] of merlons) {
    box(mu0, mu1, mv0, mv1, zParapet, zParapet + merlonH, PALETTE.stoneDark, PALETTE.stoneLight, PALETTE.stoneTop, 0.9);
  }
}

// =========================================================================
// 10. TEMBOK: Auto-linking low terracotta brick wall, crenellated top, NO roof
// Supports all 16 4-neighbor masks: isolated, end cap, straight, corner, T, cross
// =========================================================================
function drawTembok(
  ctx: CanvasRenderingContext2D,
  iso: IsoHelper,
  neighbors?: WallNeighbors,
) {
  const { pt, poly, box, hs } = iso;
  const up = Boolean(neighbors?.up);       // (gx, gy - 1) -> -v direction
  const down = Boolean(neighbors?.down);   // (gx, gy + 1) -> +v direction
  const left = Boolean(neighbors?.left);   // (gx - 1, gy) -> -u direction
  const right = Boolean(neighbors?.right); // (gx + 1, gy) -> +u direction
  const count = (up ? 1 : 0) + (down ? 1 : 0) + (left ? 1 : 0) + (right ? 1 : 0);

  const zWall = 9.5 * hs;
  const merlonH = 3.4;

  // Arm half-thickness w = 0.32 ensures 25 * w <= zWall so front neighbors cleanly cover seam caps
  const w = 0.32;
  const isolatedHalf = 0.44;
  const endCapHalf = 0.40;
  // Tiny back-seam overlap seals subpixel anti-aliasing cracks between adjacent tiles
  const eBack = 1.015;
  const eFront = 1.0;

  const uMin = count === 0 ? isolatedHalf : count === 1 && right ? endCapHalf : w;
  const uMax = count === 0 ? isolatedHalf : count === 1 && left ? endCapHalf : w;
  const vMin = count === 0 ? isolatedHalf : count === 1 && down ? endCapHalf : w;
  const vMax = count === 0 ? isolatedHalf : count === 1 && up ? endCapHalf : w;

  // Build unified clockwise 2D footprint loop around [-uMin, uMax] x [-vMin, vMax] + connected arms
  interface FootprintEdge {
    a: [number, number];
    b: [number, number];
    isSeam: boolean;
  }
  const edges: FootprintEdge[] = [];

  // -v side: (-uMin, -vMin) -> (+uMax, -vMin)
  if (up) {
    edges.push(
      { a: [-w, -w], b: [-w, -eBack], isSeam: false },
      { a: [-w, -eBack], b: [w, -eBack], isSeam: true },
      { a: [w, -eBack], b: [w, -w], isSeam: false },
    );
  } else {
    edges.push({ a: [-uMin, -vMin], b: [uMax, -vMin], isSeam: false });
  }

  // +u side: (+uMax, -vMin) -> (+uMax, +vMax)
  if (right) {
    edges.push(
      { a: [w, -w], b: [eFront, -w], isSeam: false },
      { a: [eFront, -w], b: [eFront, w], isSeam: true },
      { a: [eFront, w], b: [w, w], isSeam: false },
    );
  } else {
    edges.push({ a: [uMax, -vMin], b: [uMax, vMax], isSeam: false });
  }

  // +v side: (+uMax, +vMax) -> (-uMin, +vMax)
  if (down) {
    edges.push(
      { a: [w, w], b: [w, eFront], isSeam: false },
      { a: [w, eFront], b: [-w, eFront], isSeam: true },
      { a: [-w, eFront], b: [-w, w], isSeam: false },
    );
  } else {
    edges.push({ a: [uMax, vMax], b: [-uMin, vMax], isSeam: false });
  }

  // -u side: (-uMin, +vMax) -> (-uMin, -vMin)
  if (left) {
    edges.push(
      { a: [-w, w], b: [-eBack, w], isSeam: false },
      { a: [-eBack, w], b: [-eBack, -w], isSeam: true },
      { a: [-eBack, -w], b: [-w, -w], isSeam: false },
    );
  } else {
    edges.push({ a: [-uMin, vMax], b: [-uMin, -vMin], isSeam: false });
  }

  const footprintVerts = edges.map((e) => e.a);

  // 1. Ground shadow conforming to wall shape
  if (count === 0) {
    iso.shadow(0.56, 0.50, 2.0);
  } else {
    const shadowPts = footprintVerts.map(([u, v]) => {
      const p = pt(u, v, 0);
      return { x: p.x, y: p.y + 2.4 };
    });
    poly(shadowPts, SHADOW_COLOR, null);
  }

  const strokeSeg = (p1: Pt, p2: Pt, lineWidth = 1.0) => {
    ctx.save();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
    ctx.restore();
  };

  // Left-facing shaded vertical wall facet (+v normal, darker Majapahit terracotta brick)
  const drawLeftFace = (
    u0: number,
    u1: number,
    v: number,
    strokeStartVert: boolean,
    strokeEndVert: boolean,
  ) => {
    poly(
      [pt(u0, v, 0), pt(u1, v, 0), pt(u1, v, zWall), pt(u0, v, zWall)],
      PALETTE.terraDark,
      null,
    );
    poly(
      [
        pt(u0, v, zWall * 0.45),
        pt(u1, v, zWall * 0.45),
        pt(u1, v, zWall * 0.56),
        pt(u0, v, zWall * 0.56),
      ],
      '#6e2214',
      null,
    );
    strokeSeg(pt(u0, v, 0), pt(u1, v, 0), 1.0);
    if (strokeStartVert) strokeSeg(pt(u0, v, 0), pt(u0, v, zWall), 1.0);
    if (strokeEndVert) strokeSeg(pt(u1, v, 0), pt(u1, v, zWall), 1.0);
  };

  // Right-facing lit vertical wall facet (+u normal, lighter Majapahit terracotta brick)
  const drawRightFace = (
    v0: number,
    v1: number,
    u: number,
    strokeStartVert: boolean,
    strokeEndVert: boolean,
  ) => {
    poly(
      [pt(u, v0, 0), pt(u, v1, 0), pt(u, v1, zWall), pt(u, v0, zWall)],
      PALETTE.terraLight,
      null,
    );
    poly(
      [
        pt(u, v0, zWall * 0.45),
        pt(u, v1, zWall * 0.45),
        pt(u, v1, zWall * 0.56),
        pt(u, v0, zWall * 0.56),
      ],
      PALETTE.terraMid,
      null,
    );
    strokeSeg(pt(u, v0, 0), pt(u, v1, 0), 1.0);
    if (strokeStartVert) strokeSeg(pt(u, v0, 0), pt(u, v0, zWall), 1.0);
    if (strokeEndVert) strokeSeg(pt(u, v1, 0), pt(u, v1, zWall), 1.0);
  };

  // 2. Visible vertical faces drawn strictly back-to-front (back arms first, then front faces)
  if (left && down) {
    drawLeftFace(-eBack, -w, w, false, false);
  }
  if (up && right) {
    drawRightFace(-eBack, -w, w, false, false);
  }

  if (!down) {
    drawLeftFace(left ? -eBack : -uMin, right ? eFront : uMax, vMax, !left, !right);
  }
  if (!right) {
    drawRightFace(up ? -eBack : -vMin, down ? eFront : vMax, uMax, !up, !down);
  }

  if (right && down) {
    drawLeftFace(w, eFront, w, true, false);
    drawRightFace(w, eFront, w, true, false);
  }

  // Unstroked seam cap fills keep arms watertight (covered by equal/taller front neighbor, solid step if taller)
  if (right) {
    poly(
      [pt(eFront, -w, 0), pt(eFront, w, 0), pt(eFront, w, zWall), pt(eFront, -w, zWall)],
      PALETTE.terraLight,
      null,
    );
  }
  if (down) {
    poly(
      [pt(-w, eFront, 0), pt(w, eFront, 0), pt(w, eFront, zWall), pt(-w, eFront, zWall)],
      PALETTE.terraDark,
      null,
    );
  }

  // 3. Single unified flat walkway top (no roof, zero internal seam lines)
  poly(
    footprintVerts.map(([u, v]) => pt(u, v, zWall)),
    PALETTE.terraBright,
    null,
  );

  // Stroke only exterior top edges (skip connected seams)
  ctx.save();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 0.95;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const edge of edges) {
    if (edge.isSeam) continue;
    const p1 = pt(edge.a[0], edge.a[1], zWall);
    const p2 = pt(edge.b[0], edge.b[1], zWall);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
  }
  ctx.restore();

  // 4. Crenellations / merlons (gerigi) along the parapet top, sorted back-to-front
  const merlons: { u0: number; u1: number; v0: number; v1: number; h: number }[] = [];

  if (count === 0) {
    // Isolated bastion: 4 corner merlons
    const mOut = isolatedHalf - 0.04;
    const mIn = 0.09;
    merlons.push(
      { u0: -mOut, u1: -mIn, v0: -mOut, v1: -mIn, h: merlonH },
      { u0: mIn, u1: mOut, v0: -mOut, v1: -mIn, h: merlonH },
      { u0: -mOut, u1: -mIn, v0: mIn, v1: mOut, h: merlonH },
      { u0: mIn, u1: mOut, v0: mIn, v1: mOut, h: merlonH },
    );
  } else {
    const armCross = 0.25;
    const armStart = 0.46;
    const armEnd = 0.84;

    if (up) {
      merlons.push({ u0: -armCross, u1: armCross, v0: -armEnd, v1: -armStart, h: merlonH });
    }
    if (down) {
      merlons.push({ u0: -armCross, u1: armCross, v0: armStart, v1: armEnd, h: merlonH });
    }
    if (left) {
      merlons.push({ u0: -armEnd, u1: -armStart, v0: -armCross, v1: armCross, h: merlonH });
    }
    if (right) {
      merlons.push({ u0: armStart, u1: armEnd, v0: -armCross, v1: armCross, h: merlonH });
    }

    const isStraightU = left && right && !up && !down;
    const isStraightV = up && down && !left && !right;

    if (isStraightU) {
      merlons.push({ u0: -0.19, u1: 0.19, v0: -armCross, v1: armCross, h: merlonH });
    } else if (isStraightV) {
      merlons.push({ u0: -armCross, u1: armCross, v0: -0.19, v1: 0.19, h: merlonH });
    } else if (count === 1) {
      const shiftU = left ? 0.05 : right ? -0.05 : 0;
      const shiftV = up ? 0.05 : down ? -0.05 : 0;
      merlons.push({
        u0: -0.25 + shiftU,
        u1: 0.25 + shiftU,
        v0: -0.25 + shiftV,
        v1: 0.25 + shiftV,
        h: merlonH + 0.7,
      });
    } else {
      // Corner, T-junction, or cross hub merlon
      merlons.push({
        u0: -0.26,
        u1: 0.26,
        v0: -0.26,
        v1: 0.26,
        h: merlonH + 0.9,
      });
    }
  }

  merlons.sort((a, b) => a.u0 + a.u1 + a.v0 + a.v1 - (b.u0 + b.u1 + b.v0 + b.v1));

  for (const m of merlons) {
    box(
      m.u0,
      m.u1,
      m.v0,
      m.v1,
      zWall,
      zWall + m.h,
      PALETTE.terraDark,
      PALETTE.terraLight,
      PALETTE.terraBright,
      0.8,
    );
  }
}

// =========================================================================
// 11. JALAN: Flat ground diamond, compacted earth with small stone edging, NO height
// =========================================================================
function drawJalan(iso: IsoHelper) {
  const { pt, poly } = iso;

  // Compacted earth tile diamond
  poly(
    [pt(-0.96, -0.96), pt(0.96, -0.96), pt(0.96, 0.96), pt(-0.96, 0.96)],
    PALETTE.earthBase,
    'rgba(107, 78, 44, 0.55)',
    0.9,
  );

  // Lighter worn center path diamond
  poly(
    [pt(-0.70, -0.70), pt(0.70, -0.70), pt(0.70, 0.70), pt(-0.70, 0.70)],
    PALETTE.earthLight,
    null,
  );

  // Small curb/edging stones along all 4 tile edges
  const curbOffsets = [-0.52, 0.0, 0.52];
  const drawCurbStone = (u0: number, u1: number, v0: number, v1: number, shade: string) => {
    poly([pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1)], shade, OUTLINE, 0.65);
  };

  for (let i = 0; i < curbOffsets.length; i++) {
    const c = curbOffsets[i];
    const stoneShade = i % 2 === 0 ? PALETTE.stoneLight : PALETTE.stoneMid;
    // Top-right edge (v = -0.88)
    drawCurbStone(c - 0.16, c + 0.16, -0.92, -0.76, stoneShade);
    // Bottom-left edge (v = +0.88)
    drawCurbStone(c - 0.16, c + 0.16, 0.76, 0.92, stoneShade);
    // Top-left edge (u = -0.88)
    drawCurbStone(-0.92, -0.76, c - 0.16, c + 0.16, PALETTE.stoneMid);
    // Bottom-right edge (u = +0.88)
    drawCurbStone(0.76, 0.92, c - 0.16, c + 0.16, PALETTE.stoneLight);
  }

  // Two subtle flat center stepping stones
  poly(
    [pt(-0.34, -0.18), pt(-0.04, -0.26), pt(0.04, 0.06), pt(-0.26, 0.14)],
    '#b7ab98',
    'rgba(91, 88, 83, 0.5)',
    0.65,
  );
  poly(
    [pt(0.08, 0.04), pt(0.36, -0.04), pt(0.42, 0.24), pt(0.14, 0.30)],
    '#aba08d',
    'rgba(91, 88, 83, 0.5)',
    0.65,
  );
}

// =========================================================================
// 12. KEBUN_REMPAH: Raised spice terrace + lush clove bushes + drying pavilion
// =========================================================================
function drawKebunRempah(ctx: CanvasRenderingContext2D, iso: IsoHelper) {
  const { pt, poly, box, hs } = iso;
  iso.shadow(0.84, 0.76, 2.5);

  // Raised spice soil bed with timber edging
  poly(
    [pt(-0.9, -0.9), pt(0.9, -0.9), pt(0.9, 0.9), pt(-0.9, 0.9)],
    PALETTE.woodDark,
    OUTLINE,
    1.0,
  );
  poly(
    [pt(-0.8, -0.8), pt(0.8, -0.8), pt(0.8, 0.8), pt(-0.8, 0.8)],
    '#6f5032',
    '#4b341e',
    0.8,
  );

  // Back-left spice drying pavilion (open stilts + sloped thatch roof)
  const zPost = 9.5 * hs;
  const posts: [number, number][] = [
    [-0.72, -0.72],
    [0.08, -0.72],
    [-0.72, -0.02],
    [0.08, -0.02],
  ];
  for (const [pu, pv] of posts) {
    box(pu - 0.05, pu + 0.05, pv - 0.05, pv + 0.05, 0, zPost, PALETTE.timberDark, PALETTE.woodDark, null, 0.8);
  }
  // Golden spice drying rack tray under roof
  box(-0.62, 0.0, -0.62, -0.1, 2.8, 4.4, PALETTE.woodMid, PALETTE.woodLight, '#d97706', 0.8);
  drawTruncatedPyramid(
    iso,
    -0.8,
    0.18,
    -0.8,
    0.08,
    -0.46,
    -0.14,
    -0.48,
    -0.22,
    zPost - 0.6,
    zPost + 7.5 * hs,
    '#7a4218',
    '#8f4f1d',
    PALETTE.thatchDark,
    PALETTE.thatchLight,
    PALETTE.thatchMid,
  );

  // Lush clove/nutmeg spice bushes on front & right beds
  const bushes: [number, number][] = [
    [0.48, -0.45],
    [0.5, 0.1],
    [0.45, 0.54],
    [-0.08, 0.48],
    [-0.56, 0.46],
  ];
  for (let i = 0; i < bushes.length; i++) {
    const [bu, bv] = bushes[i];
    const p = pt(bu, bv, 2);
    // Clump leaves (flat isometric diamond/hex polygon)
    poly(
      [
        { x: p.x, y: p.y - 8.5 * Math.min(1.25, hs) },
        { x: p.x + 6.5, y: p.y - 3.2 },
        { x: p.x + 4.8, y: p.y + 2.4 },
        { x: p.x - 4.8, y: p.y + 2.4 },
        { x: p.x - 6.5, y: p.y - 3.2 },
      ],
      i % 2 === 0 ? '#15803d' : '#166534',
      OUTLINE,
      0.85,
    );
    // Bright spice buds (crimson/amber dots)
    ctx.fillStyle = i % 2 === 0 ? '#f59e0b' : '#ef4444';
    ctx.beginPath();
    ctx.arc(p.x - 1.8, p.y - 3.6, 1.4, 0, Math.PI * 2);
    ctx.arc(p.x + 2.0, p.y - 2.2, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

// =========================================================================
// 13. BALAI_PRAJURIT (Ksatrian Adipati): Stone war hall + twin corner turrets + banners
// =========================================================================
function drawBalaiPrajurit(ctx: CanvasRenderingContext2D, iso: IsoHelper) {
  const { pt, poly, box, hs } = iso;
  iso.shadow(0.86, 0.78, 2.5);

  // Stone courtyard plinth
  const zPlinth = 3.6;
  box(-0.86, 0.86, -0.86, 0.86, 0, zPlinth, PALETTE.stoneDark, PALETTE.stoneMid, PALETTE.stoneTop);

  // Central fortified hall body
  const zHallTop = zPlinth + 13.0 * hs;
  box(-0.62, 0.62, -0.58, 0.58, zPlinth, zHallTop, PALETTE.stoneDark, PALETTE.stoneLight, null);

  // Dark arched war-hall gate on front-right wall
  poly(
    [
      pt(0.625, -0.22, zPlinth),
      pt(0.625, 0.22, zPlinth),
      pt(0.625, 0.22, zPlinth + 8.5 * hs),
      pt(0.625, 0, zPlinth + 10.5 * hs),
      pt(0.625, -0.22, zPlinth + 8.5 * hs),
    ],
    '#331b12',
    OUTLINE,
    0.9,
  );

  // Stepped terracotta roof over central hall
  drawTruncatedPyramid(
    iso,
    -0.76,
    0.76,
    -0.72,
    0.72,
    -0.36,
    0.36,
    -0.32,
    0.32,
    zHallTop - 1.0,
    zHallTop + 10.5 * hs,
    '#742616',
    '#92331f',
    PALETTE.terraDark,
    PALETTE.terraLight,
    PALETTE.terraMid,
  );

  // Twin front bastion turrets with battlements & crimson war pennants
  const turrets: [number, number][] = [
    [-0.64, 0.56],
    [0.56, -0.64],
  ];
  const zTurretTop = zPlinth + 17.5 * hs;
  for (const [tu, tv] of turrets) {
    box(
      tu - 0.18,
      tu + 0.18,
      tv - 0.18,
      tv + 0.18,
      zPlinth,
      zTurretTop,
      PALETTE.stoneDark,
      PALETTE.stoneLight,
      PALETTE.stoneTop,
      0.95,
    );
    // Gold cap trim + flag pole
    const basePole = pt(tu, tv, zTurretTop);
    const topPole = pt(tu, tv, zTurretTop + 11.0);
    ctx.save();
    ctx.strokeStyle = PALETTE.timberDark;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(basePole.x, basePole.y);
    ctx.lineTo(topPole.x, topPole.y);
    ctx.stroke();
    ctx.restore();

    // Crimson & gold war pennant
    poly(
      [
        topPole,
        { x: topPole.x + 8.5, y: topPole.y + 2.5 },
        { x: topPole.x, y: topPole.y + 5.5 },
      ],
      '#dc2626',
      OUTLINE,
      0.8,
    );
  }
}

// =========================================================================
// 14. CANDI (Candi Mandala): Monumental stepped Nusantara stone & gold temple
// =========================================================================
function drawCandi(ctx: CanvasRenderingContext2D, iso: IsoHelper) {
  const { pt, poly, box, hs } = iso;
  iso.shadow(0.88, 0.8, 3);

  // Base stepped terrace (Kaki Candi)
  const z1 = 5.0 * hs;
  box(-0.88, 0.88, -0.88, 0.88, 0, z1, '#4c4944', '#6b6760', '#8b867d');

  // Front stone staircase projecting on viewer-right side
  box(0.84, 0.98, -0.22, 0.22, 0, z1 * 0.85, PALETTE.stoneDark, PALETTE.stoneLight, PALETTE.stoneTop, 0.85);

  // Temple body (Tubuh Candi) with Majapahit terracotta relief band
  const z2 = z1 + 11.5 * hs;
  box(-0.64, 0.64, -0.64, 0.64, z1, z2, PALETTE.stoneDark, PALETTE.stoneLight, PALETTE.stoneTop);
  // Terracotta cornice band
  box(-0.68, 0.68, -0.68, 0.68, z2 - 2.2, z2 + 0.8, PALETTE.terraDark, PALETTE.terraLight, PALETTE.stoneTop, 0.85);

  // Dark carved sanctum doorway niche on front-right face
  poly(
    [
      pt(0.645, -0.18, z1 + 0.5),
      pt(0.645, 0.18, z1 + 0.5),
      pt(0.645, 0.18, z1 + 8.0 * hs),
      pt(0.645, -0.18, z1 + 8.0 * hs),
    ],
    '#271c15',
    OUTLINE,
    0.85,
  );

  // Stepped Atap Candi (3 ascending pyramidal tiers)
  const z3 = z2 + 6.5 * hs;
  box(-0.5, 0.5, -0.5, 0.5, z2 + 0.8, z3, '#534f49', '#77726a', '#989289', 0.9);

  const z4 = z3 + 6.0 * hs;
  box(-0.34, 0.34, -0.34, 0.34, z3, z4, PALETTE.terraDark, PALETTE.terraLight, PALETTE.goldMid, 0.9);

  const z5 = z4 + 5.5 * hs;
  drawPointedPyramid(
    iso,
    -0.24,
    0.24,
    -0.24,
    0.24,
    z4,
    z5,
    '#534f49',
    '#6b6760',
    PALETTE.stoneDark,
    PALETTE.stoneLight,
  );

  // Gleaming golden Ratna / Mustaka finial crown
  const apex = pt(0, 0, z5);
  const finH = 9.0 * Math.min(1.35, hs);
  poly(
    [
      { x: apex.x, y: apex.y - finH },
      { x: apex.x + 4.0, y: apex.y - finH * 0.45 },
      { x: apex.x, y: apex.y + 1.0 },
      { x: apex.x - 4.0, y: apex.y - finH * 0.45 },
    ],
    PALETTE.goldLight,
    OUTLINE,
    0.95,
  );
  // Subtle golden aura ring at finial
  ctx.save();
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(apex.x, apex.y - finH * 0.5, 5.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// =========================================================================
// CONSTRUCTION SCAFFOLDING OVERLAY (for active builds & upgrades)
// =========================================================================
export function drawConstructionScaffold(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  tileW: number,
  tileH: number,
  size: 1 | 2,
  isInitialBuild: boolean,
): void {
  const scale = tileW / 50;
  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.scale(scale, scale);

  const iso = createIsoHelper(ctx, 0, 0, 50, (tileH / tileW) * 50, size, 1);
  const { pt, poly } = iso;
  const h = size === 2 ? 22 : 15;

  if (isInitialBuild) {
    // Compacted earth construction site base
    poly(
      [pt(-0.88, -0.88), pt(0.88, -0.88), pt(0.88, 0.88), pt(-0.88, 0.88)],
      'rgba(180, 146, 98, 0.85)',
      '#78542a',
      1.1,
    );
  }

  // Four corner bamboo/timber scaffolding poles
  const corners: [number, number][] = [
    [-0.78, -0.78],
    [0.78, -0.78],
    [0.78, 0.78],
    [-0.78, 0.78],
  ];

  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 2.0;
  ctx.lineCap = 'round';
  for (const [cu, cv] of corners) {
    const b = pt(cu, cv, 0);
    const t = pt(cu, cv, h);
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(t.x, t.y);
    ctx.stroke();
  }

  // Horizontal cross-beams & X-bracing on front two faces
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 1.4;
  const beamHeights = [h * 0.45, h * 0.88];
  for (const bz of beamHeights) {
    const pL = pt(-0.78, 0.78, bz);
    const pF = pt(0.78, 0.78, bz);
    const pR = pt(0.78, -0.78, bz);
    ctx.beginPath();
    ctx.moveTo(pL.x, pL.y);
    ctx.lineTo(pF.x, pF.y);
    ctx.lineTo(pR.x, pR.y);
    ctx.stroke();
  }

  // Diagonal bracing on front faces
  ctx.strokeStyle = 'rgba(217, 119, 6, 0.78)';
  ctx.lineWidth = 1.1;
  const fL0 = pt(-0.78, 0.78, 0);
  const fF1 = pt(0.78, 0.78, h * 0.85);
  const fF0 = pt(0.78, 0.78, 0);
  const fR1 = pt(0.78, -0.78, h * 0.85);
  ctx.beginPath();
  ctx.moveTo(fL0.x, fL0.y);
  ctx.lineTo(fF1.x, fF1.y);
  ctx.moveTo(fF0.x, fF0.y);
  ctx.lineTo(fR1.x, fR1.y);
  ctx.stroke();

  ctx.restore();
}

// =========================================================================
// FLAT ISOMETRIC RESOURCE DEPOSIT RENDERER (CLUSTERED + SEEDED VARIANTS)
// =========================================================================

interface DepositVariant {
  silhouette: 0 | 1 | 2 | 3;
  rotation: 0 | 1 | 2 | 3;
  mirror: boolean;
  scale: number;
  heightScale: number;
  offsetU: number;
  offsetV: number;
  r0: number;
  r1: number;
  r2: number;
  r3: number;
}

const DEFAULT_DEPOSIT_NEIGHBORS: DepositClusterNeighbors = {
  up: false,
  down: false,
  left: false,
  right: false,
  sameDepositUp: false,
  sameDepositDown: false,
  sameDepositLeft: false,
  sameDepositRight: false,
  upLeft: false,
  upRight: false,
  downLeft: false,
  downRight: false,
  connectedCount: 0,
  sameDepositCount: 0,
};

function hashDepositSeedString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function depositHashFloat(baseSeed: number, gx: number, gy: number, salt: number): number {
  let h =
    (baseSeed ^
      Math.imul(gx + 17, 374761393) ^
      Math.imul(gy + 31, 668265263) ^
      Math.imul(salt + 1, 1442695041)) >>>
    0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

function computeDepositVariant(
  nodeSeed: string,
  gx: number,
  gy: number,
  type: NodeDepositType,
): DepositVariant {
  const baseSeed = hashDepositSeedString(`${nodeSeed}::${type}`);
  const silhouette = (Math.floor(depositHashFloat(baseSeed, gx, gy, 1) * 4) % 4) as 0 | 1 | 2 | 3;
  const rotation = (Math.floor(depositHashFloat(baseSeed, gx, gy, 2) * 4) % 4) as 0 | 1 | 2 | 3;
  const mirror = depositHashFloat(baseSeed, gx, gy, 3) >= 0.5;
  const scale = 0.9 + depositHashFloat(baseSeed, gx, gy, 4) * 0.2;
  const heightScale = 0.91 + depositHashFloat(baseSeed, gx, gy, 5) * 0.21;
  const offsetU = (depositHashFloat(baseSeed, gx, gy, 6) - 0.5) * 0.12;
  const offsetV = (depositHashFloat(baseSeed, gx, gy, 7) - 0.5) * 0.12;
  return {
    silhouette,
    rotation,
    mirror,
    scale,
    heightScale,
    offsetU,
    offsetV,
    r0: depositHashFloat(baseSeed, gx, gy, 11),
    r1: depositHashFloat(baseSeed, gx, gy, 12),
    r2: depositHashFloat(baseSeed, gx, gy, 13),
    r3: depositHashFloat(baseSeed, gx, gy, 14),
  };
}

interface DepositTransform {
  mapPt: (u: number, v: number) => [number, number];
  mapBox: (u0: number, u1: number, v0: number, v1: number) => [number, number, number, number];
  axisRotated: boolean;
  hs: number;
  scale: number;
}

function createDepositTransform(
  variant: DepositVariant,
  neighbors: DepositClusterNeighbors,
): DepositTransform {
  const offU = neighbors.left || neighbors.right ? variant.offsetU * 0.35 : variant.offsetU;
  const offV = neighbors.up || neighbors.down ? variant.offsetV * 0.35 : variant.offsetV;
  const sc = variant.scale;

  const mapPt = (u: number, v: number): [number, number] => {
    const lu = (variant.mirror ? -u : u) * sc;
    const lv = v * sc;
    let ru: number;
    let rv: number;
    switch (variant.rotation) {
      case 1:
        ru = -lv;
        rv = lu;
        break;
      case 2:
        ru = -lu;
        rv = -lv;
        break;
      case 3:
        ru = lv;
        rv = -lu;
        break;
      default:
        ru = lu;
        rv = lv;
        break;
    }
    return [
      Math.max(-0.92, Math.min(0.92, ru + offU)),
      Math.max(-0.92, Math.min(0.92, rv + offV)),
    ];
  };

  const mapBox = (
    u0: number,
    u1: number,
    v0: number,
    v1: number,
  ): [number, number, number, number] => {
    const [a0, b0] = mapPt(u0, v0);
    const [a1, b1] = mapPt(u1, v1);
    return [Math.min(a0, a1), Math.max(a0, a1), Math.min(b0, b1), Math.max(b0, b1)];
  };

  return {
    mapPt,
    mapBox,
    axisRotated: variant.rotation % 2 === 1,
    hs: variant.heightScale,
    scale: sc,
  };
}

interface ClusterPatchEdge {
  a: [number, number];
  b: [number, number];
  isSeam: boolean;
}

/**
 * Draws an isometric ground patch that extends seamlessly to ±1.015 on connected sides
 * (omitting interior seam outlines) and pulls inward with organic chamfers on exposed sides.
 */
function drawClusterBasePatch(
  ctx: CanvasRenderingContext2D,
  iso: IsoHelper,
  sides: { up: boolean; down: boolean; left: boolean; right: boolean },
  inset: number,
  chamfer: number,
  fill: string,
  stroke: string | null,
  lineWidth = 0.85,
  z = 0,
) {
  const { pt, poly } = iso;
  const reach = 1.015;
  const uMin = sides.left ? -reach : -inset;
  const uMax = sides.right ? reach : inset;
  const vMin = sides.up ? -reach : -inset;
  const vMax = sides.down ? reach : inset;
  const ch = Math.min(chamfer, inset * 0.35);

  const chTL = !sides.up && !sides.left ? ch : 0;
  const chTR = !sides.up && !sides.right ? ch : 0;
  const chBR = !sides.down && !sides.right ? ch : 0;
  const chBL = !sides.down && !sides.left ? ch : 0;

  const edges: ClusterPatchEdge[] = [];
  const pushEdge = (a: [number, number], b: [number, number], isSeam: boolean) => {
    if (Math.abs(a[0] - b[0]) < 1e-4 && Math.abs(a[1] - b[1]) < 1e-4) return;
    edges.push({ a, b, isSeam });
  };

  // Top (-v) edge
  pushEdge([uMin + chTL, vMin], [uMax - chTR, vMin], sides.up);
  // Top-right corner bevel
  if (chTR > 0) pushEdge([uMax - chTR, vMin], [uMax, vMin + chTR], false);
  // Right (+u) edge
  pushEdge([uMax, vMin + chTR], [uMax, vMax - chBR], sides.right);
  // Bottom-right corner bevel
  if (chBR > 0) pushEdge([uMax, vMax - chBR], [uMax - chBR, vMax], false);
  // Bottom (+v) edge
  pushEdge([uMax - chBR, vMax], [uMin + chBL, vMax], sides.down);
  // Bottom-left corner bevel
  if (chBL > 0) pushEdge([uMin + chBL, vMax], [uMin, vMax - chBL], false);
  // Left (-u) edge
  pushEdge([uMin, vMax - chBL], [uMin, vMin + chTL], sides.left);
  // Top-left corner bevel
  if (chTL > 0) pushEdge([uMin, vMin + chTL], [uMin + chTL, vMin], false);

  const pts = edges.map((e) => pt(e.a[0], e.a[1], z));
  poly(pts, fill, null);

  if (stroke && lineWidth > 0) {
    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const e of edges) {
      if (e.isSeam) continue;
      const p1 = pt(e.a[0], e.a[1], z);
      const p2 = pt(e.b[0], e.b[1], z);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
    ctx.restore();
  }
}

interface DepositDrawItem {
  depth: number;
  draw: () => void;
}

function drawDepositTeakTree(
  iso: IsoHelper,
  u: number,
  v: number,
  height: number,
  canopyW: number,
  tiered = false,
) {
  const { pt, poly, box } = iso;
  const trunkHalf = Math.max(0.06, Math.min(0.11, canopyW * 0.011));
  const trunkH = height * 0.34;
  box(
    u - trunkHalf,
    u + trunkHalf,
    v - trunkHalf,
    v + trunkHalf,
    0,
    trunkH,
    PALETTE.timberDark,
    PALETTE.woodDark,
    null,
    0.72,
  );
  const tBase = pt(u, v, 0);

  // Lower tier crown
  const lowerTop = tiered ? height * 0.78 : height;
  const lowerBase = trunkH * 0.72;
  poly(
    [
      { x: tBase.x, y: tBase.y - lowerTop },
      { x: tBase.x + canopyW, y: tBase.y - lowerBase - 2.2 },
      { x: tBase.x, y: tBase.y - lowerBase },
      { x: tBase.x - canopyW, y: tBase.y - lowerBase - 2.2 },
    ],
    '#14532d',
    OUTLINE,
    0.82,
  );
  poly(
    [
      { x: tBase.x, y: tBase.y - lowerTop },
      { x: tBase.x + canopyW, y: tBase.y - lowerBase - 2.2 },
      { x: tBase.x, y: tBase.y - lowerBase },
    ],
    '#22c55e',
    OUTLINE,
    0.72,
  );

  if (tiered) {
    const upperW = canopyW * 0.72;
    const upperBase = height * 0.48;
    poly(
      [
        { x: tBase.x, y: tBase.y - height },
        { x: tBase.x + upperW, y: tBase.y - upperBase - 1.6 },
        { x: tBase.x, y: tBase.y - upperBase },
        { x: tBase.x - upperW, y: tBase.y - upperBase - 1.6 },
      ],
      '#166534',
      OUTLINE,
      0.8,
    );
    poly(
      [
        { x: tBase.x, y: tBase.y - height },
        { x: tBase.x + upperW, y: tBase.y - upperBase - 1.6 },
        { x: tBase.x, y: tBase.y - upperBase },
      ],
      '#4ade80',
      OUTLINE,
      0.7,
    );
  }
}

function drawDepositStump(ctx: CanvasRenderingContext2D, iso: IsoHelper, u: number, v: number, r = 3.1, h = 3.4) {
  const { pt, poly } = iso;
  const b = pt(u, v, 0);
  poly(
    [
      { x: b.x - r, y: b.y },
      { x: b.x, y: b.y + r * 0.45 },
      { x: b.x, y: b.y - h + r * 0.45 },
      { x: b.x - r, y: b.y - h },
    ],
    PALETTE.timberDark,
    OUTLINE,
    0.75,
  );
  poly(
    [
      { x: b.x, y: b.y + r * 0.45 },
      { x: b.x + r, y: b.y },
      { x: b.x + r, y: b.y - h },
      { x: b.x, y: b.y - h + r * 0.45 },
    ],
    PALETTE.woodMid,
    OUTLINE,
    0.75,
  );
  ctx.save();
  ctx.fillStyle = PALETTE.woodPale;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 0.78;
  ctx.beginPath();
  ctx.ellipse(b.x, b.y - h, r, r * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.woodLight;
  ctx.beginPath();
  ctx.ellipse(b.x, b.y - h, r * 0.44, r * 0.21, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawDepositRiceSheaf(
  iso: IsoHelper,
  u: number,
  v: number,
  hScale = 1,
  wScale = 1,
) {
  const { pt, poly } = iso;
  const b = pt(u, v, 0);
  const w = 4.2 * wScale;
  const h = 12.2 * hScale;
  // Shaded left half
  poly(
    [
      { x: b.x - w, y: b.y + 0.4 },
      { x: b.x - w * 0.62, y: b.y - h * 0.43 },
      { x: b.x - w * 1.04, y: b.y - h * 0.85 },
      { x: b.x, y: b.y - h },
      { x: b.x, y: b.y + 0.7 },
    ],
    '#ca8a04',
    OUTLINE,
    0.78,
  );
  // Lit right half
  poly(
    [
      { x: b.x, y: b.y + 0.7 },
      { x: b.x, y: b.y - h },
      { x: b.x + w * 1.04, y: b.y - h * 0.85 },
      { x: b.x + w * 0.62, y: b.y - h * 0.43 },
      { x: b.x + w, y: b.y + 0.4 },
    ],
    '#facc15',
    OUTLINE,
    0.78,
  );
  // Waist tie band
  poly(
    [
      { x: b.x - w * 0.68, y: b.y - h * 0.36 },
      { x: b.x + w * 0.68, y: b.y - h * 0.36 },
      { x: b.x + w * 0.64, y: b.y - h * 0.49 },
      { x: b.x - w * 0.64, y: b.y - h * 0.49 },
    ],
    '#b45309',
    null,
  );
}

function drawDepositHarvestBasket(iso: IsoHelper, u: number, v: number, hScale = 1) {
  const { pt, poly } = iso;
  const b = pt(u, v, 0);
  const rx = 4.4 * hScale;
  const h = 5.4 * hScale;
  // Left shaded weave
  poly(
    [
      { x: b.x - rx * 0.8, y: b.y },
      { x: b.x, y: b.y + rx * 0.42 },
      { x: b.x, y: b.y - h + rx * 0.45 },
      { x: b.x - rx, y: b.y - h },
    ],
    PALETTE.thatchDark,
    OUTLINE,
    0.78,
  );
  // Right lit weave
  poly(
    [
      { x: b.x, y: b.y + rx * 0.42 },
      { x: b.x + rx * 0.8, y: b.y },
      { x: b.x + rx, y: b.y - h },
      { x: b.x, y: b.y - h + rx * 0.45 },
    ],
    PALETTE.thatchLight,
    OUTLINE,
    0.78,
  );
  // Heaped golden rice grain mound on top
  poly(
    [
      { x: b.x - rx * 0.92, y: b.y - h },
      { x: b.x, y: b.y - h - 3.6 * hScale },
      { x: b.x + rx * 0.92, y: b.y - h },
      { x: b.x, y: b.y - h + rx * 0.42 },
    ],
    '#facc15',
    OUTLINE,
    0.72,
  );
}

interface RockPalette {
  backLeft: string;
  backRight: string;
  frontLeft: string;
  frontRight: string;
  top: string;
}

const STONE_PRIMARY_PALETTE: RockPalette = {
  backLeft: '#475569',
  backRight: '#64748b',
  frontLeft: '#64748b',
  frontRight: '#94a3b8',
  top: '#cbd5e1',
};

const STONE_SECONDARY_PALETTE: RockPalette = {
  backLeft: '#57534e',
  backRight: '#78716c',
  frontLeft: '#5f5b55',
  frontRight: '#a8a29e',
  top: '#d6d3d1',
};

const IRON_ROCK_PALETTE: RockPalette = {
  backLeft: '#292524',
  backRight: '#44403c',
  frontLeft: '#3f3f46',
  frontRight: '#52525b',
  top: '#71717a',
};

const IRON_ROCK_DARK_PALETTE: RockPalette = {
  backLeft: '#1c1917',
  backRight: '#363230',
  frontLeft: '#333136',
  frontRight: '#4a474f',
  top: '#64626b',
};

function drawFacetedRock(
  iso: IsoHelper,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  z0: number,
  z1: number,
  palette: RockPalette,
  taper = 0.24,
  leanU = 0.03,
  leanV = -0.02,
) {
  const a0 = Math.min(u0, u1);
  const a1 = Math.max(u0, u1);
  const b0 = Math.min(v0, v1);
  const b1 = Math.max(v0, v1);
  const du = (a1 - a0) * taper;
  const dv = (b1 - b0) * taper;
  drawTruncatedPyramid(
    iso,
    a0,
    a1,
    b0,
    b1,
    a0 + du + leanU,
    a1 - du + leanU,
    b0 + dv + leanV,
    b1 - dv + leanV,
    z0,
    z1,
    palette.backLeft,
    palette.backRight,
    palette.frontLeft,
    palette.frontRight,
    palette.top,
  );
}

function drawDepositSpiceBush(
  ctx: CanvasRenderingContext2D,
  iso: IsoHelper,
  u: number,
  v: number,
  r: number,
  h: number,
  seedOffset: number,
) {
  const { pt, poly } = iso;
  const base = pt(u, v, 0.8);
  const cx = base.x;
  const cy = base.y - h * 0.48;
  const rx = r * 1.1;
  const ry = r * 0.78;

  // Faceted hexagonal emerald bush body (shaded left + lit right + bright crown)
  poly(
    [
      { x: cx - rx, y: cy + ry * 0.28 },
      { x: cx - rx * 0.62, y: cy - ry * 0.78 },
      { x: cx, y: cy - ry * 1.05 },
      { x: cx, y: cy + ry * 0.74 },
      { x: cx - rx * 0.7, y: cy + ry * 0.68 },
    ],
    '#065f46',
    OUTLINE,
    0.82,
  );
  poly(
    [
      { x: cx, y: cy + ry * 0.74 },
      { x: cx, y: cy - ry * 1.05 },
      { x: cx + rx * 0.68, y: cy - ry * 0.76 },
      { x: cx + rx, y: cy + ry * 0.24 },
      { x: cx + rx * 0.68, y: cy + ry * 0.66 },
    ],
    '#10b981',
    OUTLINE,
    0.82,
  );
  // Upper crown facet highlight
  poly(
    [
      { x: cx - rx * 0.44, y: cy - ry * 0.36 },
      { x: cx, y: cy - ry * 0.96 },
      { x: cx + rx * 0.56, y: cy - ry * 0.42 },
      { x: cx + rx * 0.08, y: cy - ry * 0.04 },
    ],
    '#34d399',
    null,
  );

  // Crimson clove & golden nutmeg blossom diamonds
  const dots: [number, number, string][] = [
    [-rx * 0.42, -ry * 0.08 + seedOffset * 1.2, '#f43f5e'],
    [rx * 0.38, -ry * 0.26 - seedOffset * 1.0, '#facc15'],
    [rx * 0.04, -ry * 0.62, '#fb7185'],
    [rx * 0.46, ry * 0.18, '#f59e0b'],
  ];
  for (const [dx, dy, col] of dots) {
    const px = cx + dx;
    const py = cy + dy;
    const d = Math.max(1.2, r * 0.25);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(px, py - d);
    ctx.lineTo(px + d, py);
    ctx.lineTo(px, py + d);
    ctx.lineTo(px - d, py);
    ctx.closePath();
    ctx.fill();
  }
}

export function drawResourceDeposit(
  ctx: CanvasRenderingContext2D,
  deposit: Pick<NodeResourceDeposit, 'type' | 'quantity'> &
    Partial<Pick<NodeResourceDeposit, 'gx' | 'gy'>>,
  centerX: number,
  centerY: number,
  tileW: number,
  tileH: number,
  options?: DrawResourceDepositOptions,
): void {
  const scale = tileW / 50;
  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.scale(scale, scale);

  const iso = createIsoHelper(ctx, 0, 0, 50, (tileH / tileW) * 50, 1, 1);
  const { pt, poly, box } = iso;

  const gx = deposit.gx ?? 0;
  const gy = deposit.gy ?? 0;
  const neighbors = options?.clusterNeighbors ?? DEFAULT_DEPOSIT_NEIGHBORS;
  const variant = computeDepositVariant(options?.nodeSeed ?? 'mandala-node', gx, gy, deposit.type);
  const tx = createDepositTransform(variant, neighbors);
  const drawQueue: DepositDrawItem[] = [];

  const drawHoverOrSelectRing = () => {
    if (!options?.isSelected && !options?.isHovered) return;
    poly(
      [pt(-0.92, -0.92), pt(0.92, -0.92), pt(0.92, 0.92), pt(-0.92, 0.92)],
      options.isSelected ? 'rgba(253, 224, 71, 0.26)' : 'rgba(253, 224, 71, 0.15)',
      options.isSelected ? '#fde047' : 'rgba(253, 224, 71, 0.78)',
      options.isSelected ? 1.7 : 1.2,
    );
  };

  // Subtle shadow only on isolated or edge-exposed deposits so interior cluster tiles merge cleanly
  const drawSoftShadow = (rx = 0.66, ry = 0.56) => {
    if (neighbors.connectedCount >= 4) return;
    const shrink = 1 - neighbors.connectedCount * 0.06;
    iso.shadow(rx * shrink, ry * shrink, 1.4);
  };

  switch (deposit.type) {
    case 'kayu': {
      // 1. Seam-free connected deep forest floor / moss patch
      drawClusterBasePatch(
        ctx,
        iso,
        neighbors,
        0.78,
        0.18,
        'rgba(27, 74, 41, 0.74)',
        neighbors.connectedCount >= 4 ? null : 'rgba(20, 53, 30, 0.72)',
        0.78,
      );
      drawHoverOrSelectRing();
      drawSoftShadow(0.68, 0.56);

      const logAxis: 'u' | 'v' = tx.axisRotated ? 'v' : 'u';
      const pushLog = (
        a0: number,
        a1: number,
        cross: number,
        zCenter: number,
        radius: number,
      ) => {
        const [uMid, vMid] = tx.mapPt((a0 + a1) / 2, cross);
        const span = Math.abs(a1 - a0) * 0.5 * tx.scale;
        const clampedSpan = Math.min(0.46, span);
        const cPos = logAxis === 'u' ? vMid : uMid;
        const mPos = logAxis === 'u' ? uMid : vMid;
        drawQueue.push({
          depth: uMid + vMid + zCenter * 0.14,
          draw: () =>
            drawIsoLogOriented(
              ctx,
              iso,
              logAxis,
              mPos - clampedSpan,
              mPos + clampedSpan,
              cPos,
              zCenter,
              radius * (0.94 + (tx.scale - 0.9) * 0.4),
            ),
        });
      };

      const pushTree = (u: number, v: number, h: number, w: number, tiered = false) => {
        const [tu, tv] = tx.mapPt(u, v);
        drawQueue.push({
          depth: tu + tv,
          draw: () => drawDepositTeakTree(iso, tu, tv, h * tx.hs, w * tx.scale, tiered),
        });
      };

      const pushStump = (u: number, v: number, r = 3.0, h = 3.2) => {
        const [su, sv] = tx.mapPt(u, v);
        drawQueue.push({
          depth: su + sv,
          draw: () => drawDepositStump(ctx, iso, su, sv, r * tx.scale, h * tx.hs),
        });
      };

      // 2. Four distinct seeded timber silhouettes
      if (variant.silhouette === 0) {
        // Stacked cut log pyramid + tall tiered teak tree behind
        pushLog(-0.56, 0.44, 0.42, 2.2, 2.45);
        pushLog(-0.5, 0.48, 0.14, 2.2, 2.35);
        pushLog(-0.44, 0.42, 0.28, 5.1, 2.25);
        pushTree(-0.24, -0.34, 22.5, 8.4, true);
      } else if (variant.silhouette === 1) {
        // Twin staggered teak grove + cut stump + 2 felled logs
        pushTree(-0.34, -0.34, 21.5, 7.8, true);
        pushTree(0.32, -0.26, 16.5, 6.4, false);
        pushStump(-0.32, 0.34, 3.1, 3.3);
        pushLog(-0.08, 0.62, 0.36, 2.1, 2.25);
        pushLog(-0.04, 0.56, 0.12, 2.1, 2.15);
      } else if (variant.silhouette === 2) {
        // Wide lumber yard log pile (4 logs) + slender young teak
        pushLog(-0.58, 0.52, 0.46, 2.1, 2.3);
        pushLog(-0.58, 0.52, 0.18, 2.1, 2.3);
        pushLog(-0.54, 0.48, -0.08, 2.1, 2.2);
        pushLog(-0.48, 0.44, 0.31, 4.9, 2.15);
        pushTree(-0.34, -0.44, 18.0, 6.8, false);
      } else {
        // Dense 3-tree compact timber stand + small 2-log bundle
        pushTree(-0.36, -0.38, 20.5, 7.2, true);
        pushTree(0.28, -0.32, 17.5, 6.5, false);
        pushTree(-0.42, 0.22, 14.5, 5.6, false);
        pushLog(-0.1, 0.54, 0.42, 2.0, 2.15);
        pushLog(-0.06, 0.48, 0.2, 2.0, 2.05);
      }

      // 3. Render-time cluster edge blending (trees/saplings/logs bridging toward forest or kayu neighbors)
      const kayuEdges: {
        active: boolean;
        sameDep: boolean;
        u: number;
        v: number;
        h: number;
      }[] = [
        { active: neighbors.up, sameDep: neighbors.sameDepositUp, u: -0.18 + variant.r0 * 0.36, v: -0.82, h: 12.5 },
        { active: neighbors.down, sameDep: neighbors.sameDepositDown, u: -0.18 + variant.r1 * 0.36, v: 0.82, h: 11.5 },
        { active: neighbors.left, sameDep: neighbors.sameDepositLeft, u: -0.82, v: -0.18 + variant.r2 * 0.36, h: 12.0 },
        { active: neighbors.right, sameDep: neighbors.sameDepositRight, u: 0.82, v: -0.18 + variant.r3 * 0.36, h: 11.5 },
      ];
      for (const edge of kayuEdges) {
        if (!edge.active) continue;
        drawQueue.push({
          depth: edge.u + edge.v,
          draw: () => {
            if (edge.sameDep) {
              drawDepositTeakTree(iso, edge.u, edge.v, edge.h * 1.15, 5.4, false);
            } else {
              // Low edge sapling blending into surrounding Hutan tiles
              drawDepositTeakTree(iso, edge.u, edge.v, edge.h * 0.88, 4.4, false);
            }
          },
        });
      }
      break;
    }

    case 'pangan': {
      // 1. Connected terraced paddy / fertile field base (unconnected edges have warm earth bund rim)
      drawClusterBasePatch(
        ctx,
        iso,
        neighbors,
        0.8,
        0.14,
        '#8b6e35',
        neighbors.connectedCount >= 4 ? null : '#5c461f',
        0.82,
      );
      drawClusterBasePatch(
        ctx,
        iso,
        neighbors,
        0.67,
        0.1,
        '#6aa818',
        null,
        0,
      );

      // Subtle crop furrow lines aligned with rotation, extending across connected seams
      ctx.save();
      ctx.strokeStyle = 'rgba(71, 117, 18, 0.56)';
      ctx.lineWidth = 1.0;
      ctx.lineCap = 'round';
      const furrowSteps = [-0.42, -0.14, 0.14, 0.42];
      for (const f of furrowSteps) {
        const p1 = tx.axisRotated
          ? pt(f, neighbors.up ? -0.96 : -0.62, 0.2)
          : pt(neighbors.left ? -0.96 : -0.62, f, 0.2);
        const p2 = tx.axisRotated
          ? pt(f, neighbors.down ? 0.96 : 0.62, 0.2)
          : pt(neighbors.right ? 0.96 : 0.62, f, 0.2);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
      ctx.restore();

      drawHoverOrSelectRing();

      const pushSheaf = (u: number, v: number, hSc = 1, wSc = 1) => {
        const [su, sv] = tx.mapPt(u, v);
        drawQueue.push({
          depth: su + sv,
          draw: () => drawDepositRiceSheaf(iso, su, sv, hSc * tx.hs, wSc * tx.scale),
        });
      };

      const pushBasket = (u: number, v: number, hSc = 1) => {
        const [bu, bv] = tx.mapPt(u, v);
        drawQueue.push({
          depth: bu + bv,
          draw: () => drawDepositHarvestBasket(iso, bu, bv, hSc * tx.scale),
        });
      };

      // 2. Four distinct seeded harvest / crop store silhouettes
      if (variant.silhouette === 0) {
        // Classic trio of bound golden rice sheaves
        pushSheaf(-0.34, -0.24, 1.04, 1.0);
        pushSheaf(0.32, -0.18, 0.94, 0.96);
        pushSheaf(0.02, 0.32, 1.0, 1.02);
      } else if (variant.silhouette === 1) {
        // Dense sheaves + two woven harvest baskets overflowing with golden grain
        pushSheaf(-0.34, -0.32, 1.02, 0.96);
        pushSheaf(0.24, -0.34, 0.92, 0.92);
        pushBasket(-0.22, 0.3, 1.05);
        pushBasket(0.32, 0.24, 0.92);
      } else if (variant.silhouette === 2) {
        // Miniature thatched harvest store / drying rick + 2 flanking sheaves
        const [u0, u1, v0, v1] = tx.mapBox(-0.44, 0.24, -0.44, 0.14);
        const midU = (u0 + u1) / 2;
        const midV = (v0 + v1) / 2;
        const rackH = 10.5 * tx.hs;
        drawQueue.push({
          depth: midU + midV,
          draw: () => {
            // Short stilt base
            box(u0 + 0.06, u1 - 0.06, v0 + 0.06, v1 - 0.06, 0, 3.0, PALETTE.woodDark, PALETTE.woodMid, null, 0.72);
            // Sloped golden thatch roof over stored grain
            drawTruncatedPyramid(
              iso,
              u0,
              u1,
              v0,
              v1,
              u0 + (u1 - u0) * 0.24,
              u1 - (u1 - u0) * 0.24,
              v0 + (v1 - v0) * 0.24,
              v1 - (v1 - v0) * 0.24,
              2.8,
              rackH,
              PALETTE.thatchDark,
              PALETTE.thatchMid,
              PALETTE.thatchDark,
              PALETTE.thatchLight,
              '#eab308',
            );
          },
        });
        pushSheaf(0.42, 0.3, 0.88, 0.9);
        pushSheaf(-0.24, 0.42, 0.84, 0.88);
      } else {
        // Lush 4-cluster harvest patch of varied rice sheaves
        pushSheaf(-0.38, -0.34, 0.94, 0.9);
        pushSheaf(0.34, -0.3, 1.04, 0.95);
        pushSheaf(-0.24, 0.28, 0.88, 0.88);
        pushSheaf(0.36, 0.34, 0.96, 0.92);
      }

      // 3. Cluster edge blending: golden crop tufts extending toward adjacent T/L tiles or pangan deposits
      const panganEdges: { active: boolean; sameDep: boolean; u: number; v: number }[] = [
        { active: neighbors.up, sameDep: neighbors.sameDepositUp, u: -0.15 + variant.r0 * 0.3, v: -0.82 },
        { active: neighbors.down, sameDep: neighbors.sameDepositDown, u: -0.15 + variant.r1 * 0.3, v: 0.82 },
        { active: neighbors.left, sameDep: neighbors.sameDepositLeft, u: -0.82, v: -0.15 + variant.r2 * 0.3 },
        { active: neighbors.right, sameDep: neighbors.sameDepositRight, u: 0.82, v: -0.15 + variant.r3 * 0.3 },
      ];
      for (const edge of panganEdges) {
        if (!edge.active) continue;
        drawQueue.push({
          depth: edge.u + edge.v,
          draw: () =>
            drawDepositRiceSheaf(
              iso,
              edge.u,
              edge.v,
              edge.sameDep ? 0.72 : 0.54,
              edge.sameDep ? 0.78 : 0.64,
            ),
        });
      }
      break;
    }

    case 'batu': {
      // 1. Seam-free connected rocky talus / highland quarry apron
      drawClusterBasePatch(
        ctx,
        iso,
        neighbors,
        0.8,
        0.18,
        'rgba(126, 118, 108, 0.78)',
        neighbors.connectedCount >= 4 ? null : 'rgba(71, 65, 58, 0.72)',
        0.8,
      );
      drawHoverOrSelectRing();
      drawSoftShadow(0.7, 0.58);

      const pushRock = (
        u0: number,
        u1: number,
        v0: number,
        v1: number,
        h: number,
        palette: RockPalette,
        taper = 0.24,
      ) => {
        const [ru0, ru1, rv0, rv1] = tx.mapBox(u0, u1, v0, v1);
        drawQueue.push({
          depth: (ru0 + ru1) / 2 + (rv0 + rv1) / 2,
          draw: () =>
            drawFacetedRock(iso, ru0, ru1, rv0, rv1, 0, h * tx.hs, palette, taper),
        });
      };

      // 2. Four distinct seeded limestone/andesite rock-pile silhouettes
      if (variant.silhouette === 0) {
        // Main commanding boulder + stepped shoulder rock + low scree wedge
        pushRock(-0.68, 0.22, -0.58, 0.34, 13.8, STONE_PRIMARY_PALETTE, 0.28);
        pushRock(0.02, 0.72, -0.06, 0.64, 8.6, STONE_SECONDARY_PALETTE, 0.24);
        pushRock(-0.54, -0.06, 0.28, 0.68, 4.6, STONE_SECONDARY_PALETTE, 0.2);
      } else if (variant.silhouette === 1) {
        // Triangular 3-boulder quarry massif
        pushRock(-0.56, 0.32, -0.64, 0.14, 14.2, STONE_PRIMARY_PALETTE, 0.3);
        pushRock(-0.66, -0.02, 0.04, 0.64, 9.0, STONE_SECONDARY_PALETTE, 0.24);
        pushRock(0.06, 0.7, -0.14, 0.52, 10.2, STONE_PRIMARY_PALETTE, 0.26);
      } else if (variant.silhouette === 2) {
        // Wide flat-topped limestone shelf + 2 angular fractured quarry blocks
        pushRock(-0.66, 0.44, -0.52, 0.24, 10.6, STONE_PRIMARY_PALETTE, 0.18);
        pushRock(-0.34, 0.26, 0.16, 0.68, 6.4, STONE_SECONDARY_PALETTE, 0.22);
        pushRock(0.28, 0.72, -0.12, 0.36, 7.6, STONE_SECONDARY_PALETTE, 0.25);
      } else {
        // Twin angular limestone crags + low central rock saddle
        pushRock(-0.66, -0.02, -0.54, 0.22, 13.2, STONE_PRIMARY_PALETTE, 0.32);
        pushRock(0.0, 0.66, -0.22, 0.54, 11.4, STONE_SECONDARY_PALETTE, 0.3);
        pushRock(-0.36, 0.28, 0.14, 0.66, 5.4, STONE_PRIMARY_PALETTE, 0.22);
      }

      // 3. Cluster edge blending: stepped rock buttresses / scree spurs toward adjacent B tiles or batu deposits
      const j0 = (variant.r0 - 0.5) * 0.22;
      const j1 = (variant.r1 - 0.5) * 0.22;
      const j2 = (variant.r2 - 0.5) * 0.22;
      const j3 = (variant.r3 - 0.5) * 0.22;
      const batuEdges: {
        active: boolean;
        sameDep: boolean;
        u0: number;
        u1: number;
        v0: number;
        v1: number;
        hFactor: number;
      }[] = [
        { active: neighbors.up, sameDep: neighbors.sameDepositUp, u0: -0.32 + j0, u1: 0.32 + j0, v0: -0.98, v1: -0.54, hFactor: 0.9 + variant.r0 * 0.22 },
        { active: neighbors.down, sameDep: neighbors.sameDepositDown, u0: -0.32 + j1, u1: 0.32 + j1, v0: 0.54, v1: 0.98, hFactor: 0.9 + variant.r1 * 0.22 },
        { active: neighbors.left, sameDep: neighbors.sameDepositLeft, u0: -0.98, u1: -0.54, v0: -0.32 + j2, v1: 0.32 + j2, hFactor: 0.9 + variant.r2 * 0.22 },
        { active: neighbors.right, sameDep: neighbors.sameDepositRight, u0: 0.54, u1: 0.98, v0: -0.32 + j3, v1: 0.32 + j3, hFactor: 0.9 + variant.r3 * 0.22 },
      ];
      for (const edge of batuEdges) {
        if (!edge.active) continue;
        const h = (edge.sameDep ? 6.6 : 3.9) * edge.hFactor;
        drawQueue.push({
          depth: (edge.u0 + edge.u1) / 2 + (edge.v0 + edge.v1) / 2,
          draw: () =>
            drawFacetedRock(
              iso,
              edge.u0,
              edge.u1,
              edge.v0,
              edge.v1,
              0,
              h,
              edge.sameDep ? STONE_PRIMARY_PALETTE : STONE_SECONDARY_PALETTE,
              0.22,
            ),
        });
      }
      break;
    }

    case 'besi': {
      // 1. Seam-free connected dark volcanic basalt / mineral scree apron
      drawClusterBasePatch(
        ctx,
        iso,
        neighbors,
        0.8,
        0.18,
        'rgba(78, 72, 68, 0.82)',
        neighbors.connectedCount >= 4 ? null : 'rgba(41, 37, 36, 0.78)',
        0.82,
      );
      drawHoverOrSelectRing();
      drawSoftShadow(0.7, 0.58);

      const pushIronRock = (
        u0: number,
        u1: number,
        v0: number,
        v1: number,
        h: number,
        dark = false,
        taper = 0.28,
      ) => {
        const [ru0, ru1, rv0, rv1] = tx.mapBox(u0, u1, v0, v1);
        drawQueue.push({
          depth: (ru0 + ru1) / 2 + (rv0 + rv1) / 2,
          draw: () =>
            drawFacetedRock(
              iso,
              ru0,
              ru1,
              rv0,
              rv1,
              0,
              h * tx.hs,
              dark ? IRON_ROCK_DARK_PALETTE : IRON_ROCK_PALETTE,
              taper,
            ),
        });
      };

      const pushOre = (
        u0: number,
        u1: number,
        v0: number,
        v1: number,
        z0: number,
        z1: number,
        bright = false,
      ) => {
        const [ru0, ru1, rv0, rv1] = tx.mapBox(u0, u1, v0, v1);
        drawQueue.push({
          depth: (ru0 + ru1) / 2 + (rv0 + rv1) / 2 + 0.12 + z0 * 0.12,
          draw: () =>
            box(
              ru0,
              ru1,
              rv0,
              rv1,
              z0 * tx.hs,
              z1 * tx.hs,
              '#9a3412',
              bright ? '#f97316' : '#ea580c',
              bright ? '#fed7aa' : '#fdba74',
              0.82,
            ),
        });
      };

      // 2. Four distinct seeded volcanic iron-ore rock-pile silhouettes
      if (variant.silhouette === 0) {
        // Tall dark volcanic spire + 2 glowing iron-ore chunks
        pushIronRock(-0.64, 0.42, -0.58, 0.44, 14.2, false, 0.3);
        pushOre(-0.46, -0.04, 0.14, 0.58, 0, 7.2, false);
        pushOre(0.16, 0.56, -0.34, 0.08, 0, 6.4, true);
      } else if (variant.silhouette === 1) {
        // Stepped iron quarry mound + gleaming surface ore seam + nuggets
        pushIronRock(-0.66, 0.28, -0.58, 0.32, 12.6, false, 0.24);
        pushIronRock(-0.08, 0.68, -0.06, 0.62, 8.2, true, 0.26);
        pushOre(-0.22, 0.28, -0.22, 0.24, 6.2, 11.4, true);
        pushOre(-0.56, -0.2, 0.24, 0.6, 0, 5.4, false);
      } else if (variant.silhouette === 2) {
        // Twin volcanic basalt crags cradling a bright central ore crystal cluster
        pushIronRock(-0.66, -0.04, -0.56, 0.18, 13.0, true, 0.3);
        pushIronRock(0.02, 0.66, -0.24, 0.52, 11.2, false, 0.28);
        pushOre(-0.24, 0.24, -0.14, 0.34, 0, 8.8, true);
        pushOre(-0.18, 0.18, 0.26, 0.62, 0, 5.2, false);
      } else {
        // Broad layered basalt ridge + 3 stepping iron-ore outcrops
        pushIronRock(-0.64, 0.48, -0.52, 0.18, 11.4, false, 0.22);
        pushOre(-0.48, -0.1, 0.08, 0.48, 0, 6.8, false);
        pushOre(0.02, 0.38, 0.16, 0.56, 0, 6.0, true);
        pushOre(0.24, 0.62, -0.38, -0.02, 0, 5.6, false);
      }

      // 3. Cluster edge blending: volcanic basalt spurs (plus iron ore flecks when linking same-type deposits)
      const bj0 = (variant.r0 - 0.5) * 0.22;
      const bj1 = (variant.r1 - 0.5) * 0.22;
      const bj2 = (variant.r2 - 0.5) * 0.22;
      const bj3 = (variant.r3 - 0.5) * 0.22;
      const besiEdges: {
        active: boolean;
        sameDep: boolean;
        u0: number;
        u1: number;
        v0: number;
        v1: number;
        hFactor: number;
      }[] = [
        { active: neighbors.up, sameDep: neighbors.sameDepositUp, u0: -0.3 + bj0, u1: 0.3 + bj0, v0: -0.98, v1: -0.56, hFactor: 0.9 + variant.r0 * 0.22 },
        { active: neighbors.down, sameDep: neighbors.sameDepositDown, u0: -0.3 + bj1, u1: 0.3 + bj1, v0: 0.56, v1: 0.98, hFactor: 0.9 + variant.r1 * 0.22 },
        { active: neighbors.left, sameDep: neighbors.sameDepositLeft, u0: -0.98, u1: -0.56, v0: -0.3 + bj2, v1: 0.3 + bj2, hFactor: 0.9 + variant.r2 * 0.22 },
        { active: neighbors.right, sameDep: neighbors.sameDepositRight, u0: 0.56, u1: 0.98, v0: -0.3 + bj3, v1: 0.3 + bj3, hFactor: 0.9 + variant.r3 * 0.22 },
      ];
      for (const edge of besiEdges) {
        if (!edge.active) continue;
        drawQueue.push({
          depth: (edge.u0 + edge.u1) / 2 + (edge.v0 + edge.v1) / 2,
          draw: () => {
            drawFacetedRock(
              iso,
              edge.u0,
              edge.u1,
              edge.v0,
              edge.v1,
              0,
              (edge.sameDep ? 6.4 : 3.8) * edge.hFactor,
              IRON_ROCK_DARK_PALETTE,
              0.24,
            );
            if (edge.sameDep) {
              const cu = (edge.u0 + edge.u1) / 2;
              const cv = (edge.v0 + edge.v1) / 2;
              box(cu - 0.13, cu + 0.13, cv - 0.13, cv + 0.13, 2.2, 5.8, '#9a3412', '#f97316', '#fed7aa', 0.72);
            }
          },
        });
      }
      break;
    }

    case 'garam': {
      // 1. Connected coastal sand-and-salt apron; inner brine basin merges seamlessly across adjacent garam deposits
      drawClusterBasePatch(
        ctx,
        iso,
        neighbors,
        0.82,
        0.14,
        '#dfc696',
        neighbors.connectedCount >= 4 ? null : '#8c7244',
        0.85,
      );
      const brineSides = {
        up: neighbors.sameDepositUp,
        down: neighbors.sameDepositDown,
        left: neighbors.sameDepositLeft,
        right: neighbors.sameDepositRight,
      };
      drawClusterBasePatch(
        ctx,
        iso,
        brineSides,
        0.68,
        0.08,
        '#7dd3fc',
        '#38bdf8',
        0.72,
      );

      // Pale salt-crust shimmer rim on connected coastal sand edges
      if (neighbors.connectedCount > neighbors.sameDepositCount) {
        ctx.save();
        ctx.fillStyle = 'rgba(248, 250, 252, 0.58)';
        const crustSpots: [boolean, number, number][] = [
          [neighbors.up && !neighbors.sameDepositUp, 0, -0.84],
          [neighbors.down && !neighbors.sameDepositDown, 0, 0.84],
          [neighbors.left && !neighbors.sameDepositLeft, -0.84, 0],
          [neighbors.right && !neighbors.sameDepositRight, 0.84, 0],
        ];
        for (const [show, cu, cv] of crustSpots) {
          if (!show) continue;
          const p = pt(cu, cv, 0.2);
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, 4.6, 2.2, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      drawHoverOrSelectRing();

      const pushSaltCone = (u0: number, u1: number, v0: number, v1: number, zApex: number) => {
        const [ru0, ru1, rv0, rv1] = tx.mapBox(u0, u1, v0, v1);
        drawQueue.push({
          depth: (ru0 + ru1) / 2 + (rv0 + rv1) / 2,
          draw: () =>
            drawPointedPyramid(
              iso,
              ru0,
              ru1,
              rv0,
              rv1,
              0.5,
              zApex * tx.hs,
              '#cbd5e1',
              '#e2e8f0',
              '#e0f2fe',
              '#ffffff',
            ),
        });
      };

      // 2. Four distinct seeded coastal salt pan & crystalline mound silhouettes
      if (variant.silhouette === 0) {
        // Twin classic white crystalline salt pyramids
        pushSaltCone(-0.54, 0.14, -0.48, 0.2, 10.2);
        pushSaltCone(0.04, 0.58, 0.04, 0.58, 7.6);
      } else if (variant.silhouette === 1) {
        // Trio of stepped crystalline salt mounds
        pushSaltCone(-0.56, -0.02, -0.52, 0.02, 8.8);
        pushSaltCone(0.04, 0.56, -0.48, 0.04, 7.2);
        pushSaltCone(-0.24, 0.36, 0.06, 0.62, 9.6);
      } else if (variant.silhouette === 2) {
        // Terraced evaporation pan with low timber divider slat + broad central salt mound
        const [du0, du1, dv0, dv1] = tx.mapBox(-0.62, 0.62, -0.06, 0.06);
        drawQueue.push({
          depth: (du0 + du1) / 2 + (dv0 + dv1) / 2 - 0.1,
          draw: () =>
            box(du0, du1, dv0, dv1, 0.4, 2.0, PALETTE.woodDark, PALETTE.woodMid, PALETTE.woodLight, 0.65),
        });
        pushSaltCone(-0.46, 0.24, -0.56, -0.08, 9.2);
        pushSaltCone(-0.14, 0.48, 0.1, 0.58, 7.4);
      } else {
        // Commanding central crystal peak flanked by 2 small crystal piles
        pushSaltCone(-0.36, 0.36, -0.36, 0.36, 11.4);
        pushSaltCone(-0.62, -0.24, 0.18, 0.56, 5.4);
        pushSaltCone(0.24, 0.6, -0.56, -0.2, 5.2);
      }

      // 3. Bridging salt crystals across shared edges with adjacent garam deposits
      const garamBridges: [boolean, number, number, number, number][] = [
        [neighbors.sameDepositUp, -0.2, 0.2, -0.96, -0.62],
        [neighbors.sameDepositDown, -0.2, 0.2, 0.62, 0.96],
        [neighbors.sameDepositLeft, -0.96, -0.62, -0.2, 0.2],
        [neighbors.sameDepositRight, 0.62, 0.96, -0.2, 0.2],
      ];
      for (const [show, u0, u1, v0, v1] of garamBridges) {
        if (!show) continue;
        drawQueue.push({
          depth: (u0 + u1) / 2 + (v0 + v1) / 2,
          draw: () =>
            drawPointedPyramid(
              iso,
              u0,
              u1,
              v0,
              v1,
              0.5,
              5.4,
              '#cbd5e1',
              '#e2e8f0',
              '#e0f2fe',
              '#ffffff',
            ),
        });
      }
      break;
    }

    case 'rempah': {
      // 1. Seam-free connected rich tropical spice-grove humus patch
      drawClusterBasePatch(
        ctx,
        iso,
        neighbors,
        0.78,
        0.18,
        'rgba(24, 82, 50, 0.72)',
        neighbors.connectedCount >= 4 ? null : 'rgba(15, 56, 34, 0.7)',
        0.78,
      );
      drawHoverOrSelectRing();
      drawSoftShadow(0.66, 0.56);

      const pushBush = (u: number, v: number, r: number, h: number, seedOff: number) => {
        const [bu, bv] = tx.mapPt(u, v);
        drawQueue.push({
          depth: bu + bv,
          draw: () => drawDepositSpiceBush(ctx, iso, bu, bv, r * tx.scale, h * tx.hs, seedOff),
        });
      };

      // 2. Four distinct seeded Nusantara clove & nutmeg spice-grove silhouettes
      if (variant.silhouette === 0) {
        // Asymmetrical trio of lush flowering clove & nutmeg bushes
        pushBush(-0.28, -0.24, 6.2, 7.6, variant.r0 - 0.5);
        pushBush(0.3, -0.14, 5.4, 6.8, variant.r1 - 0.5);
        pushBush(0.02, 0.32, 5.8, 7.2, variant.r2 - 0.5);
      } else if (variant.silhouette === 1) {
        // Slender nutmeg sapling + 2 broad flowering spice shrubs
        const [su, sv] = tx.mapPt(-0.18, -0.28);
        drawQueue.push({
          depth: su + sv,
          draw: () => {
            box(su - 0.07, su + 0.07, sv - 0.07, sv + 0.07, 0, 6.5 * tx.hs, PALETTE.timberDark, PALETTE.woodDark, null, 0.7);
            drawDepositSpiceBush(ctx, iso, su, sv, 6.4 * tx.scale, 15.0 * tx.hs, variant.r0 - 0.5);
          },
        });
        pushBush(0.34, 0.16, 5.4, 6.5, variant.r1 - 0.5);
        pushBush(-0.26, 0.34, 5.1, 6.2, variant.r2 - 0.5);
      } else if (variant.silhouette === 2) {
        // Broad central flowering spice mound + 3 compact satellite shrubs
        pushBush(0.0, -0.04, 6.8, 8.6, variant.r0 - 0.5);
        pushBush(-0.44, -0.28, 4.3, 5.2, variant.r1 - 0.5);
        pushBush(0.44, -0.2, 4.2, 5.0, variant.r2 - 0.5);
        pushBush(0.1, 0.44, 4.6, 5.6, variant.r3 - 0.5);
      } else {
        // Twin parallel spice garden hedgerows + small harvest spice basket
        pushBush(-0.36, -0.24, 5.3, 6.6, variant.r0 - 0.5);
        pushBush(0.08, -0.34, 5.1, 6.4, variant.r1 - 0.5);
        pushBush(-0.14, 0.28, 5.4, 6.8, variant.r2 - 0.5);
        const [bu, bv] = tx.mapPt(0.38, 0.26);
        drawQueue.push({
          depth: bu + bv,
          draw: () => drawDepositHarvestBasket(iso, bu, bv, 0.84 * tx.scale),
        });
      }

      // 3. Cluster edge blending: low spice shoots & bridging hedge bushes toward adjacent H/L tiles or rempah deposits
      const rempahEdges: { active: boolean; sameDep: boolean; u: number; v: number }[] = [
        { active: neighbors.up, sameDep: neighbors.sameDepositUp, u: -0.16 + variant.r0 * 0.32, v: -0.82 },
        { active: neighbors.down, sameDep: neighbors.sameDepositDown, u: -0.16 + variant.r1 * 0.32, v: 0.82 },
        { active: neighbors.left, sameDep: neighbors.sameDepositLeft, u: -0.82, v: -0.16 + variant.r2 * 0.32 },
        { active: neighbors.right, sameDep: neighbors.sameDepositRight, u: 0.82, v: -0.16 + variant.r3 * 0.32 },
      ];
      for (const edge of rempahEdges) {
        if (!edge.active) continue;
        drawQueue.push({
          depth: edge.u + edge.v,
          draw: () =>
            drawDepositSpiceBush(
              ctx,
              iso,
              edge.u,
              edge.v,
              edge.sameDep ? 4.8 : 3.6,
              edge.sameDep ? 5.8 : 4.2,
              0.1,
            ),
        });
      }
      break;
    }
  }

  // Painter's algorithm back-to-front draw of all variant + cluster-bridging sub-elements
  drawQueue.sort((a, b) => a.depth - b.depth);
  for (const item of drawQueue) {
    item.draw();
  }

  ctx.restore();
}

// =========================================================================
// PUBLIC ENTRY POINT
// =========================================================================
export function drawVillageBuilding(
  ctx: CanvasRenderingContext2D,
  building: VillageBuildingRenderInput,
  centerX: number,
  centerY: number,
  tileW: number,
  tileH: number,
  options?: DrawVillageBuildingOptions,
): void {
  const scale = tileW / 50;
  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.scale(scale, scale);

  const iso = createIsoHelper(
    ctx,
    0,
    0,
    50,
    (tileH / tileW) * 50,
    building.size,
    Math.max(1, building.level),
  );

  switch (building.type) {
    case 'pendopo':
      drawPendopo(ctx, iso);
      break;
    case 'sawah':
      drawSawah(ctx, iso, Math.max(1, building.level));
      break;
    case 'lumbung':
      drawLumbung(ctx, iso);
      break;
    case 'jati':
      drawJati(ctx, iso);
      break;
    case 'pandai_besi':
      drawPandaiBesi(iso);
      break;
    case 'pasar':
      drawPasar(ctx, iso);
      break;
    case 'pelabuhan':
      drawPelabuhan(iso, building, options);
      break;
    case 'barak':
      drawBarak(iso);
      break;
    case 'benteng':
      drawBenteng(ctx, iso);
      break;
    case 'tembok':
      drawTembok(ctx, iso, options?.wallNeighbors);
      break;
    case 'jalan':
      drawJalan(iso);
      break;
    case 'kebun_rempah':
      drawKebunRempah(ctx, iso);
      break;
    case 'balai_prajurit':
      drawBalaiPrajurit(ctx, iso);
      break;
    case 'candi':
      drawCandi(ctx, iso);
      break;
  }
  ctx.restore();
}
