import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  Award,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  Droplets,
  Gem,
  Hammer,
  Hand,
  HandHeart,
  Landmark,
  LocateFixed,
  Lock,
  Mountain,
  MousePointer,
  PackageCheck,
  Shield,
  Sparkles,
  Sprout,
  Trash2,
  Trees,
  Users,
  Wheat,
  Wrench,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  UNIT_COSTS,
  VILLAGE_BUILDING_META,
  VILLAGE_GRID_COLS,
  VILLAGE_GRID_ROWS,
  VILLAGE_TIER_LABELS,
  VILLAGE_TIER_ORDER,
  computeVillageLayoutStats,
  formatBuildDuration,
  getBuildingUpgradeCheck,
  getNodeDeposits,
  getUnlockedBuildingsAtBalaiLevel,
  getVillageBalaiLevel,
  getVillageBuilderSlotCount,
  getVillageBuildingTerrainInfo,
  getVillageHarvestBreakdown,
  getVillagePlacementIssue,
  getVillageTierUpStatus,
  normalizeVillageTier,
  totalTroops,
  villageHasWaterfront,
} from '../game/engine';
import { FACTIONS_BY_ID } from '../game/factions';
import {
  DEPOSIT_META,
  RESOURCE_ICON,
  RESOURCE_LABEL,
  TERRAIN_DEFS,
  VILLAGE_TILE_INFO,
  getNodeProductionModLines,
  getVillageTileType,
  pctText,
} from '../game/terrain';
import {
  GameState,
  MarketTradeType,
  NodeDepositType,
  NodeResourceDeposit,
  PlacedVillageBuilding,
  UnitType,
  VillageBuildingId,
} from '../game/types';
import {
  buildDepositTileMap,
  buildWallTileSet,
  computeDepositClusterNeighbors,
  computeWallNeighbors,
  drawConstructionScaffold,
  drawResourceDeposit,
  drawVillageBuilding,
  getWallTileKey,
} from './villageBuildingRender';

interface VillageViewCanvasProps {
  state: GameState;
  nodeId: string;
  onUpgradeBuilding: (uid: string) => boolean;
  onHarvestBuilding: (uid: string) => void;
  onHarvestAll: () => void;
  onPlaceBuilding: (type: VillageBuildingId, gx: number, gy: number) => { ok: boolean; uid?: string };
  onMoveBuilding: (uid: string, gx: number, gy: number) => boolean;
  onDemolishBuilding: (uid: string) => boolean;
  onDonateSupply: () => void;
  onTradeMarket: (tradeType: MarketTradeType) => void;
  onRecruitHome: (unit: UnitType, amount: number) => void;
  onOpenMusyawarah: () => void;
}

const VILLAGE_VW = 1440;
const VILLAGE_VH = 810;
const VILLAGE_CANVAS_BG = '#081e1a'; // matches --bg-emerald UI backdrop
const TERRAIN_CACHE_SCALE = 2;

// Enlarged 18x18 Isometric Diamond Grid geometry & expanded camera zoom range
const ORIGIN_X = 720;
const ORIGIN_Y = 99;
const TILE_W = 68;
const TILE_H = 34;
const TILE_SCALE = TILE_W / 50;

const MIN_USER_ZOOM = 0.85;
const DEFAULT_USER_ZOOM = 1.35;
const MAX_USER_ZOOM = 2.6;

function renderDepositIcon(type: NodeDepositType, size = 13) {
  switch (type) {
    case 'kayu':
      return <Trees size={size} aria-hidden="true" />;
    case 'pangan':
      return <Wheat size={size} aria-hidden="true" />;
    case 'batu':
      return <Mountain size={size} aria-hidden="true" />;
    case 'besi':
      return <Gem size={size} aria-hidden="true" />;
    case 'garam':
      return <Droplets size={size} aria-hidden="true" />;
    case 'rempah':
      return <Sprout size={size} aria-hidden="true" />;
  }
}

function gridToScreen(gx: number, gy: number): { sx: number; sy: number } {
  return {
    sx: ORIGIN_X + (gx - gy) * (TILE_W / 2),
    sy: ORIGIN_Y + (gx + gy) * (TILE_H / 2),
  };
}

function screenToGrid(sx: number, sy: number): { gx: number; gy: number } {
  const dx = sx - ORIGIN_X;
  const dy = sy - ORIGIN_Y;
  const gx = Math.floor((dx / (TILE_W / 2) + dy / (TILE_H / 2)) / 2);
  const gy = Math.floor((dy / (TILE_H / 2) - dx / (TILE_W / 2)) / 2);
  return { gx, gy };
}

function traceIsoDiamond(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  size: number,
) {
  const top = gridToScreen(gx, gy);
  const right = gridToScreen(gx + size, gy);
  const bottom = gridToScreen(gx + size, gy + size);
  const left = gridToScreen(gx, gy + size);
  ctx.beginPath();
  ctx.moveTo(top.sx, top.sy);
  ctx.lineTo(right.sx, right.sy);
  ctx.lineTo(bottom.sx, bottom.sy);
  ctx.lineTo(left.sx, left.sy);
  ctx.closePath();
}

function tileSeedHash(gx: number, gy: number, salt = 0): number {
  let h =
    Math.imul(gx + 1, 374761393) ^
    Math.imul(gy + 1, 668265263) ^
    Math.imul(salt + 1, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295;
}

function adjustHexBrightness(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  const r = Math.max(0, Math.min(255, Math.round(((num >> 16) & 255) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(((num >> 8) & 255) * factor)));
  const b = Math.max(0, Math.min(255, Math.round((num & 255) * factor)));
  return `rgb(${r}, ${g}, ${b})`;
}

function drawTileDecoration(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  tileRows?: readonly string[],
) {
  const tileType = getVillageTileType(gx, gy, tileRows);

  if (tileType === 'H') {
    // 1-3 simple miniature trees (darker green triangle/circle canopy over short trunk)
    const treeCount = 1 + Math.floor(tileSeedHash(gx, gy, 10) * 3);
    const slots: [number, number][] = [
      [0.32, 0.34],
      [0.68, 0.36],
      [0.5, 0.68],
    ];
    const startSlot = Math.floor(tileSeedHash(gx, gy, 11) * slots.length);
    const trees: { u: number; v: number; isRound: boolean; scale: number }[] = [];
    for (let i = 0; i < treeCount; i++) {
      const [su, sv] = slots[(startSlot + i) % slots.length];
      const ju = (tileSeedHash(gx, gy, 12 + i * 3) - 0.5) * 0.14;
      const jv = (tileSeedHash(gx, gy, 13 + i * 3) - 0.5) * 0.14;
      const isRound = tileSeedHash(gx, gy, 14 + i * 3) > 0.58;
      const scale = 0.85 + tileSeedHash(gx, gy, 15 + i * 3) * 0.3;
      trees.push({ u: su + ju, v: sv + jv, isRound, scale });
    }
    trees.sort((a, b) => a.u + a.v - (b.u + b.v));

    for (const t of trees) {
      const pos = gridToScreen(gx + t.u, gy + t.v);
      const s = t.scale * TILE_SCALE;
      ctx.fillStyle = 'rgba(12, 42, 24, 0.26)';
      ctx.beginPath();
      ctx.ellipse(pos.sx, pos.sy + 0.5, 4.2 * s, 2.0 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#5c4028';
      ctx.fillRect(pos.sx - 1.0 * s, pos.sy - 3.6 * s, 2.0 * s, 4.0 * s);

      ctx.fillStyle = t.isRound ? '#1c5a33' : '#184e2c';
      if (t.isRound) {
        ctx.beginPath();
        ctx.arc(pos.sx, pos.sy - 7.0 * s, 4.6 * s, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(pos.sx, pos.sy - 13.5 * s);
        ctx.lineTo(pos.sx + 4.8 * s, pos.sy - 3.2 * s);
        ctx.lineTo(pos.sx - 4.8 * s, pos.sy - 3.2 * s);
        ctx.closePath();
        ctx.fill();
      }
    }
    return;
  }

  if (tileType === 'A') {
    // 1-2 thin lighter-blue wave lines
    const waveCount = tileSeedHash(gx, gy, 20) > 0.42 ? 2 : 1;
    const c = gridToScreen(gx + 0.5, gy + 0.5);
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.62)';
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    for (let i = 0; i < waveCount; i++) {
      const ox = (tileSeedHash(gx, gy, 21 + i * 2) - 0.5) * 10;
      const oy =
        waveCount === 1
          ? (tileSeedHash(gx, gy, 22) - 0.5) * 4
          : (i === 0 ? -3.2 : 3.2) + (tileSeedHash(gx, gy, 22 + i * 2) - 0.5) * 2;
      const halfLen = 5.5 + tileSeedHash(gx, gy, 25 + i) * 2.5;
      const wx = c.sx + ox;
      const wy = c.sy + oy;
      ctx.beginPath();
      ctx.moveTo(wx - halfLen, wy);
      ctx.quadraticCurveTo(wx - halfLen * 0.5, wy - 1.5, wx, wy);
      ctx.quadraticCurveTo(wx + halfLen * 0.5, wy + 1.5, wx + halfLen, wy);
      ctx.stroke();
    }
    return;
  }

  if (tileType === 'T') {
    // 2-3 thin darker-green horizontal contour lines following the diamond shape
    const lineCount = tileSeedHash(gx, gy, 30) > 0.45 ? 3 : 2;
    const c = gridToScreen(gx + 0.5, gy + 0.5);
    const hw = TILE_W / 2;
    const hh = TILE_H / 2;
    const offsets = lineCount === 3 ? [-0.46, 0, 0.46] : [-0.3, 0.3];
    ctx.strokeStyle = 'rgba(66, 107, 49, 0.54)';
    ctx.lineWidth = 1.15;
    ctx.lineCap = 'round';
    for (let i = 0; i < offsets.length; i++) {
      const jitter = (tileSeedHash(gx, gy, 31 + i) - 0.5) * 0.08;
      const t = offsets[i] + jitter;
      const y = c.sy + t * hh;
      const halfSpan = hw * (1 - Math.abs(t)) * 0.8;
      ctx.beginPath();
      ctx.moveTo(c.sx - halfSpan, y);
      ctx.lineTo(c.sx + halfSpan, y);
      ctx.stroke();
    }
    return;
  }

  if (tileType === 'L') {
    // Ladang Subur: flat plowed soil strips + small golden-olive crop shoots
    const c = gridToScreen(gx + 0.5, gy + 0.5);
    const hw = TILE_W / 2;
    const hh = TILE_H / 2;
    ctx.strokeStyle = 'rgba(110, 92, 38, 0.42)';
    ctx.lineWidth = 1.25 * TILE_SCALE;
    ctx.lineCap = 'round';
    const bands = [-0.36, 0.02, 0.38];
    for (let i = 0; i < bands.length; i++) {
      const t = bands[i];
      const y = c.sy + t * hh;
      const halfSpan = hw * (1 - Math.abs(t)) * 0.72;
      ctx.beginPath();
      ctx.moveTo(c.sx - halfSpan, y);
      ctx.lineTo(c.sx + halfSpan, y);
      ctx.stroke();
    }
    if (tileSeedHash(gx, gy, 60) < 0.72) {
      const shootCount = 2 + Math.floor(tileSeedHash(gx, gy, 61) * 2);
      ctx.fillStyle = 'rgba(190, 224, 78, 0.8)';
      for (let i = 0; i < shootCount; i++) {
        const u = 0.24 + tileSeedHash(gx, gy, 62 + i * 2) * 0.52;
        const v = 0.24 + tileSeedHash(gx, gy, 63 + i * 2) * 0.52;
        const p = gridToScreen(gx + u, gy + v);
        ctx.beginPath();
        ctx.arc(p.sx, p.sy - 1.2 * TILE_SCALE, 1.8 * TILE_SCALE, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return;
  }

  if (tileType === 'B') {
    // Bukit & Dataran Tinggi: 1-2 flat faceted limestone outcrops
    const rockCount = tileSeedHash(gx, gy, 70) > 0.42 ? 2 : 1;
    const spots: [number, number][] = [
      [0.36, 0.42],
      [0.64, 0.6],
    ];
    for (let i = 0; i < rockCount; i++) {
      const [su, sv] = spots[i];
      const ju = (tileSeedHash(gx, gy, 71 + i * 3) - 0.5) * 0.14;
      const jv = (tileSeedHash(gx, gy, 72 + i * 3) - 0.5) * 0.14;
      const s = (0.82 + tileSeedHash(gx, gy, 73 + i * 3) * 0.36) * TILE_SCALE;
      const p = gridToScreen(gx + su + ju, gy + sv + jv);
      const lift = 3.6 * TILE_SCALE;
      const by = p.sy - lift;
      // Left shaded facet
      ctx.fillStyle = '#5c5346';
      ctx.beginPath();
      ctx.moveTo(p.sx - 4.4 * s, by + 1.0 * s);
      ctx.lineTo(p.sx - 0.5 * s, by - 4.6 * s);
      ctx.lineTo(p.sx + 0.5 * s, by + 2.2 * s);
      ctx.closePath();
      ctx.fill();
      // Right lit facet
      ctx.fillStyle = '#a89f91';
      ctx.beginPath();
      ctx.moveTo(p.sx - 0.5 * s, by - 4.6 * s);
      ctx.lineTo(p.sx + 4.4 * s, by + 0.8 * s);
      ctx.lineTo(p.sx + 0.5 * s, by + 2.2 * s);
      ctx.closePath();
      ctx.fill();
    }
    return;
  }

  if (tileType === 'S') {
    // Several darker sand dots
    const dotCount = 4 + Math.floor(tileSeedHash(gx, gy, 40) * 4);
    ctx.fillStyle = 'rgba(176, 140, 74, 0.58)';
    for (let i = 0; i < dotCount; i++) {
      const u = 0.18 + tileSeedHash(gx, gy, 41 + i * 3) * 0.64;
      const v = 0.18 + tileSeedHash(gx, gy, 42 + i * 3) * 0.64;
      const r = (0.9 + tileSeedHash(gx, gy, 43 + i * 3) * 0.7) * TILE_SCALE;
      const p = gridToScreen(gx + u, gy + v);
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  // P (Padang): occasional small grass tuft (2-3 short darker green blades) on a subset of tiles
  if (tileSeedHash(gx, gy, 50) < 0.42) {
    const u = 0.28 + tileSeedHash(gx, gy, 51) * 0.44;
    const v = 0.28 + tileSeedHash(gx, gy, 52) * 0.44;
    const p = gridToScreen(gx + u, gy + v);
    const bladeCount = tileSeedHash(gx, gy, 53) > 0.45 ? 3 : 2;
    ctx.strokeStyle = 'rgba(58, 112, 41, 0.72)';
    ctx.lineWidth = 1.15 * TILE_SCALE;
    ctx.lineCap = 'round';
    const angles = bladeCount === 3 ? [-0.55, 0, 0.55] : [-0.42, 0.42];
    for (let i = 0; i < angles.length; i++) {
      const len = (4.2 + tileSeedHash(gx, gy, 54 + i) * 1.8) * TILE_SCALE;
      const dx = Math.sin(angles[i]) * len;
      const dy = -Math.cos(angles[i]) * len;
      ctx.beginPath();
      ctx.moveTo(p.sx, p.sy);
      ctx.lineTo(p.sx + dx, p.sy + dy);
      ctx.stroke();
    }
  }
}

function renderStaticVillageTerrain(
  targetCanvas: HTMLCanvasElement,
  occupiedTiles: Set<string>,
  tileRows?: readonly string[],
) {
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
  ctx.scale(TERRAIN_CACHE_SCALE, TERRAIN_CACHE_SCALE);

  // Pass 1: Solid flat isometric diamond tiles from VILLAGE_TILE_INFO + ±5% deterministic brightness variation
  ctx.save();
  traceIsoDiamond(ctx, 0, 0, VILLAGE_GRID_COLS);
  ctx.clip();
  ctx.lineWidth = 1.0;
  ctx.lineJoin = 'round';
  for (let gy = 0; gy < VILLAGE_GRID_ROWS; gy++) {
    for (let gx = 0; gx < VILLAGE_GRID_COLS; gx++) {
      const tileType = getVillageTileType(gx, gy, tileRows);
      const baseColor = VILLAGE_TILE_INFO[tileType].color;
      const brightnessDelta = (tileSeedHash(gx, gy, 0) * 2 - 1) * 0.05;
      const tileColor = adjustHexBrightness(baseColor, 1 + brightnessDelta);
      traceIsoDiamond(ctx, gx, gy, 1);
      ctx.fillStyle = tileColor;
      ctx.fill();
      // Match-color hairline stroke seals anti-aliasing seams between adjacent diamonds without visible grid lines
      ctx.strokeStyle = tileColor;
      ctx.stroke();
    }
  }
  ctx.restore();

  // Pass 1b: Subtle flat isometric plateau lift for Bukit ('B') tiles (Polytopia-style stepped elevation)
  const hillLift = 3.8 * TILE_SCALE;
  for (let gy = 0; gy < VILLAGE_GRID_ROWS; gy++) {
    for (let gx = 0; gx < VILLAGE_GRID_COLS; gx++) {
      if (getVillageTileType(gx, gy, tileRows) !== 'B') continue;
      const top = gridToScreen(gx, gy);
      const right = gridToScreen(gx + 1, gy);
      const bottom = gridToScreen(gx + 1, gy + 1);
      const left = gridToScreen(gx, gy + 1);
      const brightnessDelta = (tileSeedHash(gx, gy, 0) * 2 - 1) * 0.05;
      const topFill = adjustHexBrightness('#9f8d72', 1 + brightnessDelta);

      // Left bevel face (visible if southern/left neighbor is lower)
      ctx.fillStyle = '#6c5d47';
      ctx.beginPath();
      ctx.moveTo(left.sx, left.sy - hillLift);
      ctx.lineTo(bottom.sx, bottom.sy - hillLift);
      ctx.lineTo(bottom.sx, bottom.sy);
      ctx.lineTo(left.sx, left.sy);
      ctx.closePath();
      ctx.fill();

      // Right bevel face
      ctx.fillStyle = '#7e6d55';
      ctx.beginPath();
      ctx.moveTo(bottom.sx, bottom.sy - hillLift);
      ctx.lineTo(right.sx, right.sy - hillLift);
      ctx.lineTo(right.sx, right.sy);
      ctx.lineTo(bottom.sx, bottom.sy);
      ctx.closePath();
      ctx.fill();

      // Elevated flat plateau top diamond
      ctx.fillStyle = topFill;
      ctx.strokeStyle = 'rgba(72, 60, 44, 0.35)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(top.sx, top.sy - hillLift);
      ctx.lineTo(right.sx, right.sy - hillLift);
      ctx.lineTo(bottom.sx, bottom.sy - hillLift);
      ctx.lineTo(left.sx, left.sy - hillLift);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Pass 2: Simple light-blue shoreline stroke on water ('A') diamond edges facing land tiles
  ctx.save();
  ctx.strokeStyle = '#bae6fd';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  for (let gy = 0; gy < VILLAGE_GRID_ROWS; gy++) {
    for (let gx = 0; gx < VILLAGE_GRID_COLS; gx++) {
      if (getVillageTileType(gx, gy, tileRows) !== 'A') continue;

      const top = gridToScreen(gx, gy);
      const right = gridToScreen(gx + 1, gy);
      const bottom = gridToScreen(gx + 1, gy + 1);
      const left = gridToScreen(gx, gy + 1);

      const edges: [number, number, { sx: number; sy: number }, { sx: number; sy: number }][] = [
        [gx, gy - 1, top, right],
        [gx + 1, gy, right, bottom],
        [gx, gy + 1, bottom, left],
        [gx - 1, gy, left, top],
      ];

      for (const [nx, ny, p1, p2] of edges) {
        if (nx < 0 || ny < 0 || nx >= VILLAGE_GRID_COLS || ny >= VILLAGE_GRID_ROWS) continue;
        if (getVillageTileType(nx, ny, tileRows) === 'A') continue;
        ctx.beginPath();
        ctx.moveTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
        ctx.stroke();
      }
    }
  }
  ctx.restore();

  // Pass 3: Deterministic procedural micro-decorations (skipped on tiles occupied by buildings)
  for (let gy = 0; gy < VILLAGE_GRID_ROWS; gy++) {
    for (let gx = 0; gx < VILLAGE_GRID_COLS; gx++) {
      if (occupiedTiles.has(`${gx},${gy}`)) continue;
      drawTileDecoration(ctx, gx, gy, tileRows);
    }
  }

  ctx.restore();
}

const UNIT_BUTTONS: { key: UnitType; label: string; batch: number }[] = [
  { key: 'infanteri', label: 'Infanteri (+10)', batch: 10 },
  { key: 'pemanah', label: 'Pemanah (+10)', batch: 10 },
  { key: 'kavaleri', label: 'Kavaleri (+5)', batch: 5 },
  { key: 'meriam', label: 'Meriam (+3)', batch: 3 },
  { key: 'armada', label: 'Kapal Jung (+5)', batch: 5 },
];

const BUILD_CATALOG_ORDER: VillageBuildingId[] = [
  'sawah',
  'lumbung',
  'jati',
  'pasar',
  'pelabuhan',
  'barak',
  'tembok',
  'jalan',
  'pandai_besi',
  'benteng',
  'kebun_rempah',
  'balai_prajurit',
  'candi',
];

export const VillageViewCanvas: React.FC<VillageViewCanvasProps> = ({
  state,
  nodeId,
  onUpgradeBuilding,
  onHarvestBuilding,
  onHarvestAll,
  onPlaceBuilding,
  onMoveBuilding,
  onDemolishBuilding,
  onDonateSupply,
  onTradeMarket,
  onRecruitHome,
  onOpenMusyawarah,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const terrainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const terrainCacheMapRef = useRef<Map<string, { key: string; canvas: HTMLCanvasElement }>>(new Map());

  const villageData = state.nodeVillages?.[nodeId];
  const placedBuildings = villageData?.placedBuildings ?? [];
  const tileRows = villageData?.tileRows;
  const nodeDeposits = useMemo(() => getNodeDeposits(state, nodeId), [state, nodeId]);
  const isHomeNode = nodeId === state.playerVillage.homeNodeId;
  const targetNode = state.nodes[nodeId];
  const targetDisaster = state.activeDisasters.find((d) => d.nodeId === nodeId);
  const layoutStats = useMemo(
    () => computeVillageLayoutStats(placedBuildings),
    [placedBuildings],
  );

  const [toolMode, setToolMode] = useState<'select' | 'build' | 'move'>('select');
  const [buildType, setBuildType] = useState<VillageBuildingId>('tembok');
  const [selectedUid, setSelectedUid] = useState<string | null>(
    () => placedBuildings.find((b) => b.type === 'pendopo')?.uid ?? null,
  );
  const [selectedDepositId, setSelectedDepositId] = useState<string | null>(null);
  const [movingUid, setMovingUid] = useState<string | null>(null);
  const [hoverTile, setHoverTile] = useState<{ gx: number; gy: number } | null>(null);
  const [hoveredBuildingUid, setHoveredBuildingUid] = useState<string | null>(null);
  const [hoveredDepositId, setHoveredDepositId] = useState<string | null>(null);
  const [depositHoverPos, setDepositHoverPos] = useState<{ x: number; y: number } | null>(null);

  const [userZoom, setUserZoom] = useState(DEFAULT_USER_ZOOM);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });

  const nodeIdRef = useRef(nodeId);
  nodeIdRef.current = nodeId;
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const pendopo = stateRef.current.nodeVillages?.[nodeId]?.placedBuildings.find(
      (b) => b.type === 'pendopo',
    );
    setSelectedUid(pendopo?.uid ?? null);
    setSelectedDepositId(null);
    setToolMode('select');
    setMovingUid(null);
    setHoverTile(null);
    setHoveredBuildingUid(null);
    setHoveredDepositId(null);
    setDepositHoverPos(null);
    setUserZoom(DEFAULT_USER_ZOOM);
    setPanOffset({ x: 0, y: 0 });
  }, [nodeId]);

  const zoomRef = useRef(userZoom);
  zoomRef.current = userZoom;
  const panRef = useRef(panOffset);
  panRef.current = panOffset;

  const uiRef = useRef({
    toolMode,
    buildType,
    selectedUid,
    selectedDepositId,
    movingUid,
    hoverTile,
    hoveredBuildingUid,
    hoveredDepositId,
  });
  uiRef.current = {
    toolMode,
    buildType,
    selectedUid,
    selectedDepositId,
    movingUid,
    hoverTile,
    hoveredBuildingUid,
    hoveredDepositId,
  };

  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    panX: number;
    panY: number;
  }>({ active: false, moved: false, startX: 0, startY: 0, panX: 0, panY: 0 });

  const floatPopupsRef = useRef<
    { x: number; y: number; text: string; color: string; born: number }[]
  >([]);
  const sparklesRef = useRef<
    { x: number; y: number; vx: number; vy: number; born: number; size: number }[]
  >([]);

  const spawnFeedbackAtGrid = (
    gx: number,
    gy: number,
    size: number,
    text: string,
    color = '#fef08a',
    withSparkles = false,
  ) => {
    const pos = gridToScreen(gx + size / 2, gy + size / 2);
    const now = performance.now();
    floatPopupsRef.current.push({ x: pos.sx, y: pos.sy - 36, text, color, born: now });
    if (withSparkles) {
      for (let i = 0; i < 16; i++) {
        const ang = (Math.PI * 2 * i) / 16 + Math.random() * 0.3;
        const spd = 0.5 + Math.random() * 1.4;
        sparklesRef.current.push({
          x: pos.sx,
          y: pos.sy - 8,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 0.6,
          born: now,
          size: 2.5 + Math.random() * 2.5,
        });
      }
    }
  };

  const transformRef = useRef({ scale: 1, offsetX: 0, offsetY: 0 });

  const occupiedTilesKey = useMemo(() => {
    const keys: string[] = [];
    for (const b of placedBuildings) {
      for (let dx = 0; dx < b.size; dx++) {
        for (let dy = 0; dy < b.size; dy++) {
          keys.push(`${b.gx + dx},${b.gy + dy}`);
        }
      }
    }
    for (const dep of nodeDeposits) {
      keys.push(`${dep.gx},${dep.gy}`);
    }
    keys.sort();
    return keys.join('|');
  }, [placedBuildings, nodeDeposits]);

  const tileRowsKey = useMemo(() => (tileRows ? tileRows.join('/') : 'classic'), [tileRows]);
  const terrainCacheKey = `${nodeId}::${tileRowsKey}::${occupiedTilesKey}`;

  useEffect(() => {
    const cacheMap = terrainCacheMapRef.current;
    const cached = cacheMap.get(nodeId);
    if (cached && cached.key === terrainCacheKey) {
      terrainCanvasRef.current = cached.canvas;
      return;
    }

    const occupied = new Set<string>(occupiedTilesKey ? occupiedTilesKey.split('|') : []);
    let off = cached?.canvas;
    if (!off) {
      off = document.createElement('canvas');
      off.width = VILLAGE_VW * TERRAIN_CACHE_SCALE;
      off.height = VILLAGE_VH * TERRAIN_CACHE_SCALE;
    }
    renderStaticVillageTerrain(off, occupied, tileRows);
    cacheMap.set(nodeId, { key: terrainCacheKey, canvas: off });
    terrainCanvasRef.current = off;
  }, [nodeId, occupiedTilesKey, terrainCacheKey, tileRows]);

  useEffect(() => {
    let rafId = 0;

    const walkers = [
      { gx: 5, gy: 9, tx: 12, ty: 9, t: 0.2, speed: 0.13, shirt: '#fef08a' },
      { gx: 8, gy: 5, tx: 8, ty: 13, t: 0.65, speed: 0.11, shirt: '#93c5fd' },
      { gx: 5, gy: 7, tx: 13, ty: 11, t: 0.4, speed: 0.12, shirt: '#fca5a5' },
      { gx: 11, gy: 6, tx: 6, ty: 12, t: 0.85, speed: 0.13, shirt: '#86efac' },
    ];

    const birds = [
      { x: 180, y: 95, speed: 0.35, phase: 0 },
      { x: 162, y: 112, speed: 0.35, phase: 1.4 },
      { x: 740, y: 80, speed: 0.28, phase: 2.3 },
    ];

    const render = (now: number) => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = Math.max(1, Math.floor(rect.width * dpr));
      const ch = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const baseScale = Math.max(rect.width / VILLAGE_VW, rect.height / VILLAGE_VH);
      const scale = baseScale * zoomRef.current;
      const maxPanX = Math.max(180, (VILLAGE_VW * scale - rect.width) / 2 + 160);
      const maxPanY = Math.max(140, (VILLAGE_VH * scale - rect.height) / 2 + 120);
      const clampedPanX = Math.max(-maxPanX, Math.min(maxPanX, panRef.current.x));
      const clampedPanY = Math.max(-maxPanY, Math.min(maxPanY, panRef.current.y));
      const offsetX = (rect.width - VILLAGE_VW * scale) / 2 + clampedPanX;
      const offsetY = (rect.height - VILLAGE_VH * scale) / 2 + clampedPanY;
      transformRef.current = { scale, offsetX, offsetY };

      const s = stateRef.current;
      const activeNodeId = nodeIdRef.current;
      const activeVillage = s.nodeVillages?.[activeNodeId];
      const activePlaced = activeVillage?.placedBuildings ?? [];
      const activeTileRows = activeVillage?.tileRows;
      const activeDeposits = getNodeDeposits(s, activeNodeId);
      const activeDisaster = s.activeDisasters.find((d) => d.nodeId === activeNodeId);
      const isNight = s.hour >= 19 || s.hour < 6;
      const ui = uiRef.current;

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Solid dark green UI-matched backdrop outside the 14x14 diamond
      ctx.fillStyle = VILLAGE_CANVAS_BG;
      ctx.fillRect(0, 0, rect.width, rect.height);

      ctx.translate(offsetX, offsetY);
      ctx.scale(scale, scale);

      // 1b. Cached Static Flat Isometric Terrain (tiles, shorelines, procedural decorations)
      if (terrainCanvasRef.current) {
        ctx.drawImage(terrainCanvasRef.current, 0, 0, VILLAGE_VW, VILLAGE_VH);
      }

      // 2. Clean Isometric Placement Grid Overlay (ONLY shown in Build or active Move mode)
      const movingObjForGrid =
        ui.toolMode === 'move' && ui.movingUid
          ? activePlaced.find((x) => x.uid === ui.movingUid)
          : undefined;
      const showPlacementGrid = ui.toolMode === 'build' || Boolean(movingObjForGrid);

      if (showPlacementGrid) {
        ctx.save();
        const activeType: VillageBuildingId =
          ui.toolMode === 'build' ? ui.buildType : movingObjForGrid!.type;
        const activeSize: 1 | 2 =
          ui.toolMode === 'build'
            ? VILLAGE_BUILDING_META[ui.buildType].size
            : movingObjForGrid!.size;
        const ignoreUid = ui.toolMode === 'move' ? ui.movingUid ?? undefined : undefined;

        const validTiles: boolean[][] = Array.from({ length: VILLAGE_GRID_ROWS }, () =>
          Array(VILLAGE_GRID_COLS).fill(false),
        );
        for (let py = 0; py <= VILLAGE_GRID_ROWS - activeSize; py++) {
          for (let px = 0; px <= VILLAGE_GRID_COLS - activeSize; px++) {
            const issue = getVillagePlacementIssue(
              activePlaced,
              activeType,
              px,
              py,
              activeSize,
              ignoreUid,
              activeTileRows,
            );
            if (issue === null) {
              for (let dy = 0; dy < activeSize; dy++) {
                for (let dx = 0; dx < activeSize; dx++) {
                  validTiles[py + dy][px + dx] = true;
                }
              }
            }
          }
        }

        // Valid tiles = soft semi-transparent green, invalid tiles = semi-transparent red
        for (let gy = 0; gy < VILLAGE_GRID_ROWS; gy++) {
          for (let gx = 0; gx < VILLAGE_GRID_COLS; gx++) {
            traceIsoDiamond(ctx, gx, gy, 1);
            ctx.fillStyle = validTiles[gy][gx]
              ? 'rgba(74, 222, 128, 0.24)'
              : 'rgba(239, 68, 68, 0.28)';
            ctx.fill();
          }
        }

        // Grid lines & outer diamond border
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
        ctx.lineWidth = 0.8;
        for (let i = 0; i <= VILLAGE_GRID_COLS; i++) {
          const a = gridToScreen(i, 0);
          const b = gridToScreen(i, VILLAGE_GRID_ROWS);
          ctx.beginPath();
          ctx.moveTo(a.sx, a.sy);
          ctx.lineTo(b.sx, b.sy);
          ctx.stroke();

          const c = gridToScreen(0, i);
          const d = gridToScreen(VILLAGE_GRID_COLS, i);
          ctx.beginPath();
          ctx.moveTo(c.sx, c.sy);
          ctx.lineTo(d.sx, d.sy);
          ctx.stroke();
        }

        traceIsoDiamond(ctx, 0, 0, VILLAGE_GRID_COLS);
        ctx.strokeStyle = 'rgba(242, 207, 126, 0.5)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }

      // 3. Placement / Move Ghost Footprint Preview (terrain-aware ground highlight; building sprite depth-sorted in Step 6)
      interface GhostPreviewInfo {
        gx: number;
        gy: number;
        type: VillageBuildingId;
        size: 1 | 2;
        level: number;
        issue: string | null;
        canPlace: boolean;
        ignoreUid?: string;
      }

      let ghostPreview: GhostPreviewInfo | null = null;
      if (ui.hoverTile && (ui.toolMode === 'build' || (ui.toolMode === 'move' && ui.movingUid))) {
        const movingObj =
          ui.toolMode === 'move'
            ? activePlaced.find((x) => x.uid === ui.movingUid)
            : undefined;
        const ghostType: VillageBuildingId = ui.toolMode === 'build' ? ui.buildType : movingObj?.type ?? 'tembok';
        const ghostSize: 1 | 2 =
          ui.toolMode === 'build' ? VILLAGE_BUILDING_META[ui.buildType].size : movingObj?.size ?? 1;
        const ignoreUid = ui.toolMode === 'move' ? ui.movingUid ?? undefined : undefined;
        const issue = getVillagePlacementIssue(
          activePlaced,
          ghostType,
          ui.hoverTile.gx,
          ui.hoverTile.gy,
          ghostSize,
          ignoreUid,
          activeTileRows,
        );
        const canPlace = issue === null;
        traceIsoDiamond(ctx, ui.hoverTile.gx, ui.hoverTile.gy, ghostSize);
        ctx.fillStyle = canPlace ? 'rgba(34, 197, 94, 0.36)' : 'rgba(239, 68, 68, 0.46)';
        ctx.fill();
        ctx.strokeStyle = canPlace ? '#4ade80' : '#f87171';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        ghostPreview = {
          gx: ui.hoverTile.gx,
          gy: ui.hoverTile.gy,
          type: ghostType,
          size: ghostSize,
          level: ui.toolMode === 'move' ? movingObj?.level ?? 1 : 1,
          issue,
          canPlace,
          ignoreUid,
        };
      }

      // 4. WIB Day/Night ambient tint
      if (isNight) {
        ctx.fillStyle = 'rgba(10, 24, 48, 0.26)';
        ctx.fillRect(0, 0, VILLAGE_VW, VILLAGE_VH);
      } else if (s.hour >= 16 && s.hour < 19) {
        ctx.fillStyle = 'rgba(234, 88, 12, 0.08)';
        ctx.fillRect(0, 0, VILLAGE_VW, VILLAGE_VH);
      }

      // 6. Depth-sorted Isometric Buildings, Ghost Preview & Resource Deposits (Painter's Algorithm)
      const buildingOccupiedSet = new Set<string>();
      for (const b of activePlaced) {
        for (let dx = 0; dx < b.size; dx++) {
          for (let dy = 0; dy < b.size; dy++) {
            buildingOccupiedSet.add(`${b.gx + dx},${b.gy + dy}`);
          }
        }
      }

      // Derive orthogonal wall links purely at render time from current placed buildings
      const moveIgnoreUid = ui.toolMode === 'move' && ui.movingUid ? ui.movingUid : undefined;
      const placedWallTiles = buildWallTileSet(activePlaced, moveIgnoreUid);
      const wallTilesForExisting =
        ghostPreview && ghostPreview.type === 'tembok' && ghostPreview.canPlace
          ? new Set([...placedWallTiles, getWallTileKey(ghostPreview.gx, ghostPreview.gy)])
          : placedWallTiles;

      const visibleDeposits = activeDeposits.filter(
        (d) => d.quantity > 0 && !buildingOccupiedSet.has(`${d.gx},${d.gy}`),
      );
      const depositTileMap = buildDepositTileMap(visibleDeposits);
      const activeNodeForSeed = s.nodes[activeNodeId];
      const depositNodeSeed = activeNodeForSeed
        ? `${activeNodeForSeed.id}::${activeNodeForSeed.terrain}::${activeNodeForSeed.type ?? ''}::${activeNodeForSeed.riverside ? 1 : 0}${activeNodeForSeed.coastal ? 1 : 0}`
        : activeNodeId;

      type RenderEntity =
        | { kind: 'building'; depth: number; b: PlacedVillageBuilding }
        | { kind: 'deposit'; depth: number; d: NodeResourceDeposit }
        | { kind: 'ghost'; depth: number; g: GhostPreviewInfo };

      const renderEntities: RenderEntity[] = [
        ...activePlaced.map((b) => ({
          kind: 'building' as const,
          depth: b.type === 'jalan' ? -1000 + b.gx + b.gy : b.gx + b.gy + b.size,
          b,
        })),
        ...visibleDeposits.map((d) => ({
          kind: 'deposit' as const,
          depth: d.gx + d.gy + 0.95,
          d,
        })),
        ...(ghostPreview
          ? [
              {
                kind: 'ghost' as const,
                depth:
                  ghostPreview.type === 'jalan'
                    ? -1000 + ghostPreview.gx + ghostPreview.gy + 0.01
                    : ghostPreview.gx + ghostPreview.gy + ghostPreview.size + 0.01,
                g: ghostPreview,
              },
            ]
          : []),
      ].sort((a, b) => a.depth - b.depth);

      const activeConstructions = activeVillage?.activeConstructions ?? [];
      const constructionByUid = new Map(activeConstructions.map((c) => [c.buildingUid, c]));

      const bounce = Math.sin(now / 260) * 4;
      for (const entity of renderEntities) {
        if (entity.kind === 'ghost') {
          const g = entity.g;
          const gp = gridToScreen(g.gx + g.size / 2, g.gy + g.size / 2);
          ctx.save();
          ctx.globalAlpha = g.canPlace ? 0.62 : 0.42;
          drawVillageBuilding(
            ctx,
            {
              type: g.type,
              gx: g.gx,
              gy: g.gy,
              size: g.size,
              level: g.level,
            },
            gp.sx,
            gp.sy,
            TILE_W,
            TILE_H,
            {
              tileRows: activeTileRows,
              gridCols: VILLAGE_GRID_COLS,
              gridRows: VILLAGE_GRID_ROWS,
              wallNeighbors:
                g.type === 'tembok'
                  ? computeWallNeighbors(g.gx, g.gy, placedWallTiles)
                  : undefined,
            },
          );
          ctx.restore();
          continue;
        }

        if (entity.kind === 'deposit') {
          const dep = entity.d;
          const isDepSel = ui.selectedDepositId === dep.id;
          const isDepHov = ui.hoveredDepositId === dep.id;
          const center = gridToScreen(dep.gx + 0.5, dep.gy + 0.5);
          const hillLiftOffset =
            getVillageTileType(dep.gx, dep.gy, activeTileRows) === 'B' ? 3.8 * TILE_SCALE : 0;
          const dyCenter = center.sy - hillLiftOffset;
          const clusterNeighbors = computeDepositClusterNeighbors(
            dep,
            depositTileMap,
            activeTileRows,
            VILLAGE_GRID_COLS,
            VILLAGE_GRID_ROWS,
          );

          drawResourceDeposit(ctx, dep, center.sx, dyCenter, TILE_W, TILE_H, {
            isSelected: isDepSel,
            isHovered: isDepHov,
            nodeSeed: depositNodeSeed,
            clusterNeighbors,
          });
          continue;
        }

        const b = entity.b;
        const isSel = ui.selectedUid === b.uid;
        const isHov = ui.hoveredBuildingUid === b.uid;
        const isBeingMoved = ui.movingUid === b.uid;
        const activeCons = constructionByUid.get(b.uid);
        const isInitialBuild = b.level <= 0 || activeCons?.kind === 'build';
        const meta = VILLAGE_BUILDING_META[b.type];
        const center = gridToScreen(b.gx + b.size / 2, b.gy + b.size / 2);

        ctx.save();
        if (isBeingMoved) ctx.globalAlpha = 0.42;

        // Highlight footprint base when selected or hovered
        if (isSel || isHov || ui.toolMode === 'move') {
          traceIsoDiamond(ctx, b.gx, b.gy, b.size);
          ctx.fillStyle = isSel
            ? 'rgba(253, 224, 71, 0.26)'
            : ui.toolMode === 'move'
              ? 'rgba(56, 189, 248, 0.18)'
              : 'rgba(253, 224, 71, 0.14)';
          ctx.fill();
          ctx.strokeStyle = isSel ? '#fde047' : ui.toolMode === 'move' ? '#38bdf8' : 'rgba(253,224,71,0.6)';
          ctx.lineWidth = isSel ? 2.4 : 1.5;
          ctx.stroke();
        }

        if (isNight && !isInitialBuild && b.type !== 'jalan' && b.type !== 'tembok' && b.type !== 'sawah') {
          const glow = ctx.createRadialGradient(center.sx, center.sy, 4, center.sx, center.sy, 54);
          glow.addColorStop(0, 'rgba(251, 191, 36, 0.34)');
          glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(center.sx, center.sy, 54, 0, Math.PI * 2);
          ctx.fill();
        }

        // Flat Polytopia-style isometric polygon building (translucent while initially being built)
        const wallNeighbors =
          b.type === 'tembok' && !isBeingMoved
            ? computeWallNeighbors(b.gx, b.gy, wallTilesForExisting)
            : undefined;

        if (isInitialBuild) {
          ctx.save();
          ctx.globalAlpha = 0.48;
          drawVillageBuilding(ctx, { ...b, level: 1 }, center.sx, center.sy, TILE_W, TILE_H, {
            tileRows: activeTileRows,
            gridCols: VILLAGE_GRID_COLS,
            gridRows: VILLAGE_GRID_ROWS,
            wallNeighbors,
          });
          ctx.restore();
        } else {
          drawVillageBuilding(ctx, b, center.sx, center.sy, TILE_W, TILE_H, {
            tileRows: activeTileRows,
            gridCols: VILLAGE_GRID_COLS,
            gridRows: VILLAGE_GRID_ROWS,
            wallNeighbors,
          });
        }

        // Flat isometric timber scaffolding + live timer progress bar during construction/upgrade
        if (activeCons) {
          drawConstructionScaffold(
            ctx,
            center.sx,
            center.sy,
            TILE_W,
            TILE_H,
            b.size,
            activeCons.kind === 'build',
          );

          const progress = Math.max(
            0,
            Math.min(1, 1 - activeCons.remainingGameMinutes / Math.max(1, activeCons.totalGameMinutes)),
          );
          const barW = b.size === 2 ? 58 : 44;
          const barH = 5;
          const barX = center.sx - barW / 2;
          const barY = center.sy - (b.size === 2 ? 42 : 30);

          const timerText = `${activeCons.kind === 'build' ? '🔨' : '⬆ Lv.' + activeCons.targetLevel} ${formatBuildDuration(activeCons.remainingGameMinutes)}`;
          ctx.font = '700 9.5px "Plus Jakarta Sans", sans-serif';
          const tw = ctx.measureText(timerText).width;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.roundRect(center.sx - tw / 2 - 6, barY - 17, tw + 12, 14, 7);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fde68a';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(timerText, center.sx, barY - 10);

          ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
          ctx.beginPath();
          ctx.roundRect(barX, barY, barW, barH, 3);
          ctx.fill();
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.roundRect(barX + 0.5, barY + 0.5, Math.max(2, (barW - 1) * progress), barH - 1, 2.5);
          ctx.fill();
        }

        if (b.type !== 'jalan' && b.type !== 'tembok') {
          // Label pill (always shown on Balai or selected/hovered)
          if (isSel || isHov || b.type === 'pendopo') {
            const shortName = b.type === 'pendopo' ? 'Balai' : meta.name.split(' ')[0];
            const label = isInitialBuild ? `${shortName} (Dibangun)` : `${shortName} Lv.${b.level}`;
            ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
            const tw = ctx.measureText(label).width;
            ctx.fillStyle = 'rgba(8, 25, 21, 0.9)';
            ctx.beginPath();
            ctx.roundRect(center.sx - tw / 2 - 7, center.sy + 14, tw + 14, 16, 99);
            ctx.fill();
            ctx.strokeStyle = isSel ? '#fde047' : 'rgba(212, 168, 83, 0.55)';
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.fillStyle = '#fef3c7';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, center.sx, center.sy + 22);
          }

          // Garrison count badge on Barak (when completed)
          if (b.type === 'barak' && b.level >= 1 && !activeCons) {
            const activeNode = s.nodes[activeNodeId];
            if (activeNode) {
              const troopsCount = totalTroops(activeNode.garrison);
              ctx.fillStyle = 'rgba(153, 27, 27, 0.92)';
              ctx.beginPath();
              ctx.roundRect(center.sx - 25, center.sy - 54, 50, 16, 99);
              ctx.fill();
              ctx.strokeStyle = '#fde68a';
              ctx.lineWidth = 1;
              ctx.stroke();
              ctx.fillStyle = '#fff';
              ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(`⚔ ${troopsCount}`, center.sx, center.sy - 46);
            }
          }

          // Floating harvest bubble (hidden while under construction)
          if (!activeCons && b.level >= 1 && b.pendingHarvest >= 1 && meta.harvestResource) {
            const amt = Math.floor(b.pendingHarvest);
            const bx = center.sx;
            const by = center.sy - 48 + bounce;
            ctx.save();
            ctx.shadowColor = 'rgba(0,0,0,0.45)';
            ctx.shadowBlur = 8;
            ctx.fillStyle = '#fef3c7';
            ctx.strokeStyle = '#b45309';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(bx - 28, by - 12, 56, 22, 11);
            ctx.fill();
            ctx.stroke();
            ctx.restore();

            ctx.fillStyle = '#451a03';
            ctx.font = '800 10px "Plus Jakarta Sans", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`${meta.icon} +${amt}`, bx, by - 1);
          }
        }

        ctx.restore();
      }

      if (ghostPreview?.issue) {
        const gp = gridToScreen(
          ghostPreview.gx + ghostPreview.size / 2,
          ghostPreview.gy + ghostPreview.size / 2,
        );
        ctx.save();
        ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
        const tw = ctx.measureText(ghostPreview.issue).width;
        ctx.fillStyle = 'rgba(127, 29, 29, 0.94)';
        ctx.strokeStyle = '#fca5a5';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(gp.sx - tw / 2 - 8, gp.sy - 34, tw + 16, 18, 7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fecaca';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ghostPreview.issue, gp.sx, gp.sy - 25);
        ctx.restore();
      }

      // 7. Tiny villagers walking along the village grid
      for (const w of walkers) {
        w.t = (w.t + 0.0022 * w.speed * 10) % 1;
        const ping = w.t <= 0.5 ? w.t * 2 : (1 - w.t) * 2;
        const p = gridToScreen(w.gx + (w.tx - w.gx) * ping, w.gy + (w.ty - w.gy) * ping);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(p.sx, p.sy + 4, 3.8, 1.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = w.shirt;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, 3.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(p.sx, p.sy - 4, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }

      // 8. Golden Sparkle Particles & Floating Popups
      sparklesRef.current = sparklesRef.current.filter((sp) => now - sp.born < 900);
      for (const sp of sparklesRef.current) {
        const age = (now - sp.born) / 900;
        sp.x += sp.vx;
        sp.y += sp.vy;
        ctx.fillStyle = `rgba(253, 224, 71, ${1 - age})`;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * (1 - age * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }

      floatPopupsRef.current = floatPopupsRef.current.filter((fp) => now - fp.born < 1300);
      for (const fp of floatPopupsRef.current) {
        const age = (now - fp.born) / 1300;
        const py = fp.y - age * 36;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - age);
        ctx.font = '800 14px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
        ctx.lineWidth = 3;
        ctx.strokeText(fp.text, fp.x, py);
        ctx.fillStyle = fp.color;
        ctx.fillText(fp.text, fp.x, py);
        ctx.restore();
      }

      // 9. Birds
      ctx.strokeStyle = isNight ? 'rgba(203, 213, 225, 0.3)' : 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 1.5;
      for (const b of birds) {
        b.x = (b.x + b.speed) % (VILLAGE_VW + 80);
        const flap = Math.sin(now / 180 + b.phase) * 3;
        ctx.beginPath();
        ctx.moveTo(b.x - 6, b.y + flap);
        ctx.quadraticCurveTo(b.x - 2, b.y - 3, b.x, b.y);
        ctx.quadraticCurveTo(b.x + 2, b.y - 3, b.x + 6, b.y + flap);
        ctx.stroke();
      }

      if (activeDisaster) {
        ctx.fillStyle = 'rgba(234, 88, 12, 0.16)';
        ctx.fillRect(0, 0, VILLAGE_VW, VILLAGE_VH);
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const clientToVirtual = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { vx: 0, vy: 0 };
    const rect = canvas.getBoundingClientRect();
    const { scale, offsetX, offsetY } = transformRef.current;
    return {
      vx: (clientX - rect.left - offsetX) / scale,
      vy: (clientY - rect.top - offsetY) / scale,
    };
  };

  const findBuildingAtTile = (gx: number, gy: number): PlacedVillageBuilding | null => {
    // Check non-road buildings first so walls/buildings above roads win selection
    const candidates = [...placedBuildings].sort((a, b) =>
      a.type === 'jalan' && b.type !== 'jalan' ? 1 : -1,
    );
    for (const b of candidates) {
      if (gx >= b.gx && gx < b.gx + b.size && gy >= b.gy && gy < b.gy + b.size) {
        return b;
      }
    }
    return null;
  };

  const findDepositAtTile = (gx: number, gy: number): NodeResourceDeposit | null => {
    for (const d of nodeDeposits) {
      if (d.quantity > 0 && d.gx === gx && d.gy === gy) return d;
    }
    return null;
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      panX: panOffset.x,
      panY: panOffset.y,
    };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 5) dragRef.current.moved = true;
      setPanOffset({ x: dragRef.current.panX + dx, y: dragRef.current.panY + dy });
      if (dragRef.current.moved) {
        setHoveredDepositId(null);
        setDepositHoverPos((prev) => (prev ? null : prev));
        return;
      }
    }

    const { vx, vy } = clientToVirtual(e.clientX, e.clientY);
    const { gx, gy } = screenToGrid(vx, vy);
    const inBounds = gx >= 0 && gy >= 0 && gx < VILLAGE_GRID_COLS && gy < VILLAGE_GRID_ROWS;
    setHoverTile(inBounds ? { gx, gy } : null);
    const hitB = inBounds ? findBuildingAtTile(gx, gy) : null;
    setHoveredBuildingUid(hitB ? hitB.uid : null);
    const hitD = inBounds && !hitB ? findDepositAtTile(gx, gy) : null;
    setHoveredDepositId(hitD ? hitD.id : null);

    if (hitD && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setDepositHoverPos({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });
    } else {
      setDepositHoverPos((prev) => (prev ? null : prev));
    }
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    if (wasMoved) return;

    const { vx, vy } = clientToVirtual(e.clientX, e.clientY);
    const { gx, gy } = screenToGrid(vx, vy);
    const inBounds = gx >= 0 && gy >= 0 && gx < VILLAGE_GRID_COLS && gy < VILLAGE_GRID_ROWS;
    if (!inBounds) return;

    if (toolMode === 'build') {
      const meta = VILLAGE_BUILDING_META[buildType];
      const res = onPlaceBuilding(buildType, gx, gy);
      if (res.ok) {
        spawnFeedbackAtGrid(
          gx,
          gy,
          meta.size,
          `🔨 ${meta.name} (${formatBuildDuration(meta.buildMinutes)})`,
          '#fde047',
          true,
        );
        if (res.uid) {
          setSelectedUid(res.uid);
          setSelectedDepositId(null);
        }
        // Stay in build mode for rapid walls & roads if another builder slot is free
        if (buildType !== 'tembok' && buildType !== 'jalan') {
          setToolMode('select');
        }
      }
      return;
    }

    if (toolMode === 'move') {
      if (!movingUid) {
        const hitB = findBuildingAtTile(gx, gy);
        if (hitB) {
          setMovingUid(hitB.uid);
          setSelectedUid(hitB.uid);
          setSelectedDepositId(null);
        }
      } else {
        const movedB = placedBuildings.find((b) => b.uid === movingUid);
        const ok = onMoveBuilding(movingUid, gx, gy);
        if (ok && movedB) {
          spawnFeedbackAtGrid(gx, gy, movedB.size, 'Dipindahkan!', '#93c5fd', true);
          setMovingUid(null);
          setToolMode('select');
        }
      }
      return;
    }

    // Select mode: check building first, then resource deposit
    const hitB = findBuildingAtTile(gx, gy);
    if (hitB) {
      const meta = VILLAGE_BUILDING_META[hitB.type];
      if (hitB.pendingHarvest >= 1 && meta.harvestResource) {
        spawnFeedbackAtGrid(
          hitB.gx,
          hitB.gy,
          hitB.size,
          `+${Math.floor(hitB.pendingHarvest)} ${meta.icon}`,
          '#fde047',
          true,
        );
        onHarvestBuilding(hitB.uid);
      }
      setSelectedUid(hitB.uid);
      setSelectedDepositId(null);
      return;
    }

    const hitD = findDepositAtTile(gx, gy);
    if (hitD) {
      setSelectedDepositId(hitD.id);
      setSelectedUid(null);
    }
  };

  const clampZoom = (val: number) =>
    Math.max(MIN_USER_ZOOM, Math.min(MAX_USER_ZOOM, Math.round(val * 100) / 100));

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setUserZoom((z) => clampZoom(z * factor));
  };

  const totalPendingHarvest = Math.floor(
    placedBuildings.reduce((sum, b) => sum + b.pendingHarvest, 0),
  );
  const balaiBuilding = placedBuildings.find((b) => b.type === 'pendopo') ?? null;
  const balaiLevel = getVillageBalaiLevel(villageData);
  const villageTier = normalizeVillageTier(villageData?.tier);
  const activeConstructions = villageData?.activeConstructions ?? [];
  const maxBuilderSlots = getVillageBuilderSlotCount(villageTier);
  const usedBuilderSlots = activeConstructions.length;
  const freeBuilderSlots = Math.max(0, maxBuilderSlots - usedBuilderSlots);
  const hasWaterfront = useMemo(() => villageHasWaterfront(tileRows), [tileRows]);
  const tierUpStatus = useMemo(
    () => (villageData ? getVillageTierUpStatus(villageData) : null),
    [villageData],
  );

  const selectedBuilding =
    placedBuildings.find((b) => b.uid === selectedUid) ?? null;
  const selectedDeposit =
    nodeDeposits.find((d) => d.id === selectedDepositId) ?? null;
  const hoveredDeposit =
    hoveredDepositId
      ? nodeDeposits.find((d) => d.id === hoveredDepositId && d.quantity > 0) ?? null
      : null;
  const hasRightDrawer = Boolean(selectedBuilding || selectedDeposit);
  const selectedMeta = selectedBuilding ? VILLAGE_BUILDING_META[selectedBuilding.type] : null;
  const selectedConstruction = selectedBuilding
    ? activeConstructions.find((c) => c.buildingUid === selectedBuilding.uid) ?? null
    : null;
  const selectedUpgradeCheck =
    selectedBuilding && villageData
      ? getBuildingUpgradeCheck(state, villageData, selectedBuilding)
      : null;

  const playerFactionDef = FACTIONS_BY_ID[state.playerFactionId];
  const playerFactionState = state.factions[state.playerFactionId];
  const villageDisplayName = villageData?.name ?? targetNode?.name ?? state.playerVillage.name;
  const nodeDisplayName = targetNode?.name ?? nodeId;

  const rankedMembers = [
    ...state.playerVillage.fellowMembers,
    {
      id: 'player_self',
      name: 'Kamu (Desamu)',
      villageName: state.playerVillage.name,
      role: state.playerVillage.role,
      contribution: playerFactionState.contributionPoints,
    },
  ].sort((a, b) => b.contribution - a.contribution);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        userSelect: 'none',
      }}
    >
      <canvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onWheel={handleWheel}
        onMouseLeave={() => {
          dragRef.current.active = false;
          setHoverTile(null);
          setHoveredBuildingUid(null);
          setHoveredDepositId(null);
          setDepositHoverPos(null);
        }}
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          cursor:
            toolMode === 'build'
              ? 'crosshair'
              : toolMode === 'move'
                ? 'move'
                : hoveredBuildingUid || hoveredDepositId
                  ? 'pointer'
                  : 'grab',
        }}
      />

      {/* Age of Empires style hover tooltip for resource deposits (quantities hidden until hover) */}
      {hoveredDeposit && depositHoverPos && (() => {
        const dMeta = DEPOSIT_META[hoveredDeposit.type];
        const tileInfo = VILLAGE_TILE_INFO[hoveredDeposit.terrainTile];
        const containerW = containerRef.current?.clientWidth ?? 1280;
        const containerH = containerRef.current?.clientHeight ?? 720;
        const tooltipW = 216;
        const tooltipH = 78;
        const rightLimit = hasRightDrawer ? containerW - 364 : containerW - 14;
        const canPlaceRight = depositHoverPos.x + 18 + tooltipW <= rightLimit;
        const left = Math.max(
          12,
          Math.min(
            Math.max(12, rightLimit - tooltipW),
            canPlaceRight ? depositHoverPos.x + 18 : depositHoverPos.x - tooltipW - 16,
          ),
        );
        const top = Math.max(
          12,
          Math.min(containerH - tooltipH - 12, depositHoverPos.y - 22),
        );
        const fillPct = Math.max(
          0,
          Math.min(100, (hoveredDeposit.quantity / Math.max(1, hoveredDeposit.maxQuantity)) * 100),
        );
        const qtyText =
          hoveredDeposit.quantity < hoveredDeposit.maxQuantity
            ? `${hoveredDeposit.quantity} / ${hoveredDeposit.maxQuantity} ${dMeta.unitLabel}`
            : `${hoveredDeposit.quantity} ${dMeta.unitLabel}`;

        return (
          <div
            role="tooltip"
            style={{
              position: 'absolute',
              left,
              top,
              width: tooltipW,
              pointerEvents: 'none',
              zIndex: 35,
              borderRadius: 10,
              padding: '8px 10px',
              background:
                'linear-gradient(180deg, rgba(13, 38, 33, 0.97) 0%, rgba(7, 21, 18, 0.98) 100%)',
              border: '1px solid var(--border-gold-strong)',
              boxShadow: '0 10px 26px rgba(0, 0, 0, 0.58), inset 0 1px 0 rgba(242, 207, 126, 0.18)',
              display: 'flex',
              flexDirection: 'column',
              gap: 5,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 6,
                  background: `${dMeta.color}38`,
                  border: `1px solid ${dMeta.accentColor}aa`,
                  color: dMeta.accentColor,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {renderDepositIcon(hoveredDeposit.type, 13)}
              </span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: 'var(--gold-bright)',
                    lineHeight: 1.2,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {dMeta.name}
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    gap: 6,
                    marginTop: 2,
                  }}
                >
                  <span style={{ fontSize: 10, color: 'var(--parchment-muted)' }}>Cadangan</span>
                  <strong style={{ fontSize: 11.5, color: dMeta.accentColor }}>{qtyText}</strong>
                </div>
              </div>
            </div>
            <div
              style={{
                height: 3.5,
                borderRadius: 99,
                background: 'rgba(255, 255, 255, 0.1)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${fillPct}%`,
                  height: '100%',
                  borderRadius: 99,
                  background: dMeta.accentColor,
                }}
              />
            </div>
            <div
              style={{
                fontSize: 9.5,
                color: 'var(--parchment-muted)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span>{tileInfo.name}</span>
              <span style={{ color: 'rgba(242, 207, 126, 0.85)' }}>Klik untuk detail</span>
            </div>
          </div>
        );
      })()}

      {/* Village Header Pill with Balai Level, Tier, Builder Slots, Defense & Synergy */}
      <div
        style={{
          position: 'absolute',
          top: 12,
          left: 14,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          zIndex: 18,
          maxWidth: 'calc(100vw - 390px)',
        }}
      >
        <div
          className="panel-surface"
          style={{
            padding: '8px 14px',
            borderRadius: 12,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: 22 }}>{playerFactionDef.crest}</span>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--gold-bright)' }}>
                {villageDisplayName}
              </span>
              <button
                type="button"
                onClick={() => balaiBuilding && setSelectedUid(balaiBuilding.uid)}
                title="Klik untuk membuka Balai Agung & syarat naik tier"
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  padding: '2px 7px',
                  borderRadius: 6,
                  background: 'rgba(212, 168, 83, 0.2)',
                  border: '1px solid rgba(212, 168, 83, 0.65)',
                  color: '#fde68a',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <Landmark size={11} aria-hidden="true" />
                {VILLAGE_TIER_LABELS[villageTier]} • Balai Lv.{balaiLevel}
              </button>
              <span
                title={
                  freeBuilderSlots > 0
                    ? `${freeBuilderSlots} dari ${maxBuilderSlots} slot tukang tersedia`
                    : `Semua slot tukang sedang sibuk (${usedBuilderSlots}/${maxBuilderSlots})`
                }
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  padding: '2px 7px',
                  borderRadius: 6,
                  background:
                    freeBuilderSlots > 0
                      ? 'rgba(34, 197, 94, 0.18)'
                      : 'rgba(239, 68, 68, 0.22)',
                  border:
                    freeBuilderSlots > 0
                      ? '1px solid rgba(34, 197, 94, 0.55)'
                      : '1px solid rgba(248, 113, 113, 0.65)',
                  color: freeBuilderSlots > 0 ? '#86efac' : '#fecaca',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <Wrench size={11} aria-hidden="true" />
                Tukang: {freeBuilderSlots}/{maxBuilderSlots} Tersedia
              </span>
              {!isHomeNode && (
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    padding: '2px 7px',
                    borderRadius: 6,
                    background: 'rgba(56, 189, 248, 0.18)',
                    border: '1px solid rgba(56, 189, 248, 0.55)',
                    color: '#bae6fd',
                  }}
                >
                  Bukan Desa Utama
                </span>
              )}
              {targetNode && (
                <span
                  style={{
                    fontSize: 10,
                    padding: '2px 7px',
                    borderRadius: 6,
                    background: `${TERRAIN_DEFS[targetNode.terrain].color}33`,
                    border: `1px solid ${TERRAIN_DEFS[targetNode.terrain].color}88`,
                    color: '#f8fafc',
                  }}
                >
                  {TERRAIN_DEFS[targetNode.terrain].icon} {TERRAIN_DEFS[targetNode.terrain].name}
                  {targetNode.riverside ? ' • 〰️ Tepi Sungai' : ''}
                </span>
              )}
            </div>
            <div style={{ fontSize: 11, color: 'var(--parchment-muted)', marginTop: 2 }}>
              Node: <strong style={{ color: '#e2e8f0' }}>{nodeDisplayName}</strong> • {playerFactionDef.name} • Jabatan:{' '}
              <strong style={{ color: '#86efac' }}>{state.playerVillage.role}</strong> • 🛡️ Base{' '}
              <strong style={{ color: '#93c5fd' }}>{layoutStats.baseDefenseScore}</strong> • ✨
              Sinergi <strong style={{ color: '#fde047' }}>+{layoutStats.adjacencyBonusPct}%</strong>
            </div>
          </div>
        </div>

        {/* Active Builder Queue Strip */}
        {activeConstructions.length > 0 && (
          <div
            className="panel-surface"
            style={{
              padding: '7px 10px',
              borderRadius: 10,
              display: 'flex',
              flexDirection: 'column',
              gap: 5,
              maxWidth: 340,
              borderColor: 'rgba(251, 191, 36, 0.5)',
            }}
          >
            <div
              style={{
                fontSize: 10,
                fontWeight: 700,
                color: '#fde68a',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Hammer size={11} aria-hidden="true" />
                Pekerjaan Tukang ({usedBuilderSlots}/{maxBuilderSlots} Slot Aktif)
              </span>
              {state.speed === 0 && <span style={{ color: '#fca5a5' }}>Jeda</span>}
            </div>
            {activeConstructions.map((c) => {
              const m = VILLAGE_BUILDING_META[c.buildingType];
              const pct = Math.max(
                0,
                Math.min(100, Math.round((1 - c.remainingGameMinutes / Math.max(1, c.totalGameMinutes)) * 100)),
              );
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedUid(c.buildingUid)}
                  style={{
                    background: 'rgba(0,0,0,0.28)',
                    border: '1px solid rgba(251, 191, 36, 0.25)',
                    borderRadius: 7,
                    padding: '5px 8px',
                    textAlign: 'left',
                    color: 'var(--parchment)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11 }}>
                    <span style={{ fontWeight: 600 }}>
                      {m.icon} {m.name} {c.kind === 'build' ? '(Baru)' : `→ Lv.${c.targetLevel}`}
                    </span>
                    <span style={{ color: '#fde047', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      <Clock size={10} aria-hidden="true" />
                      {formatBuildDuration(c.remainingGameMinutes)}
                    </span>
                  </div>
                  <div style={{ height: 4, background: 'rgba(255,255,255,0.1)', borderRadius: 99, overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${pct}%`,
                        height: '100%',
                        background: 'linear-gradient(90deg, #f59e0b, #fde047)',
                        transition: 'width 0.25s linear',
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Build Catalog Tray (visible in CoC Build mode) */}
      {toolMode === 'build' && (
        <div
          style={{
            position: 'absolute',
            bottom: 68,
            left: '50%',
            transform: 'translateX(-50%)',
            maxWidth: 'calc(100vw - 380px)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 6,
            zIndex: 26,
          }}
        >
          {freeBuilderSlots === 0 && (
            <div
              className="panel-surface"
              style={{
                padding: '5px 12px',
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 600,
                color: '#fecaca',
                borderColor: '#f87171',
                background: 'rgba(127, 29, 29, 0.92)',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <AlertTriangle size={13} aria-hidden="true" />
              Semua slot tukang sedang sibuk ({usedBuilderSlots}/{maxBuilderSlots}). Tunggu pembangunan selesai atau naikkan tier desa.
            </div>
          )}

          <div
            className="panel-surface"
            style={{
              width: '100%',
              overflowX: 'auto',
              padding: '8px 10px',
              borderRadius: 12,
              display: 'flex',
              gap: 8,
            }}
          >
            {BUILD_CATALOG_ORDER.map((id) => {
              const meta = VILLAGE_BUILDING_META[id];
              const count = placedBuildings.filter((b) => b.type === id).length;
              const limit = meta.maxCount(balaiLevel);
              const isLockedByBalai =
                meta.unlockBalaiLevel > balaiLevel ||
                VILLAGE_TIER_ORDER[meta.unlockTier] > VILLAGE_TIER_ORDER[villageTier];
              const isInlandBlocked = id === 'pelabuhan' && !hasWaterfront;
              const isMaxed = count >= limit;
              const disabled = isLockedByBalai || isInlandBlocked || isMaxed;
              const active = buildType === id && !disabled;
              const costStr = Object.entries(meta.baseCost)
                .map(([k, v]) => `${v} ${k}`)
                .join(', ');
              const lockHint = isLockedByBalai
                ? `Terkunci — Upgrade Balai Agung ke Lv.${meta.unlockBalaiLevel} (${VILLAGE_TIER_LABELS[meta.unlockTier]})`
                : isInlandBlocked
                  ? 'Wilayah daratan ini tidak memiliki tepi sungai/pesisir untuk Dermaga'
                  : isMaxed
                    ? `Batas ${meta.name} (${limit}) tercapai — Upgrade Balai Agung untuk menambah batas`
                    : `${meta.name} (${meta.size}×${meta.size}) • Durasi ${formatBuildDuration(meta.buildMinutes)}`;

              return (
                <button
                  key={id}
                  type="button"
                  disabled={disabled}
                  title={lockHint}
                  onClick={() => setBuildType(id)}
                  style={{
                    minWidth: 132,
                    padding: '6px 8px',
                    borderRadius: 9,
                    textAlign: 'left',
                    background: active ? 'rgba(212, 168, 83, 0.24)' : 'rgba(0,0,0,0.32)',
                    border: active
                      ? '1px solid #fde047'
                      : isLockedByBalai
                        ? '1px solid rgba(251, 191, 36, 0.24)'
                        : '1px solid rgba(255,255,255,0.12)',
                    color: 'var(--parchment)',
                    flexShrink: 0,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, fontWeight: 700, gap: 4 }}>
                    <span style={{ whiteSpace: 'nowrap' }}>
                      {meta.icon} {meta.name.split(' ')[0]}
                    </span>
                    {isLockedByBalai ? (
                      <span
                        style={{
                          fontSize: 9.5,
                          color: '#fcd34d',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 2,
                        }}
                      >
                        <Lock size={9} aria-hidden="true" /> Lv.{meta.unlockBalaiLevel}
                      </span>
                    ) : isInlandBlocked ? (
                      <span style={{ fontSize: 9.5, color: '#fca5a5' }}>Butuh Air</span>
                    ) : (
                      <span style={{ fontSize: 10, color: isMaxed ? '#fca5a5' : '#86efac' }}>
                        {count}/{limit}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 9.5, color: 'var(--parchment-muted)', marginTop: 2 }}>
                    {isLockedByBalai
                      ? `Butuh Balai Lv.${meta.unlockBalaiLevel} (${VILLAGE_TIER_LABELS[meta.unlockTier]})`
                      : `${meta.size}×${meta.size} • ${formatBuildDuration(meta.buildMinutes)}`}
                  </div>
                  {!isLockedByBalai && (
                    <div style={{ fontSize: 9, color: 'rgba(200,190,167,0.85)', marginTop: 1 }}>
                      {costStr}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Move Instruction Banner */}
      {toolMode === 'move' && (
        <div
          className="panel-surface"
          style={{
            position: 'absolute',
            bottom: 68,
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '7px 14px',
            borderRadius: 999,
            fontSize: 12,
            borderColor: '#38bdf8',
            color: '#bae6fd',
            zIndex: 26,
          }}
        >
          {movingUid
            ? '✋ Klik petak hijau di grid untuk menaruh bangunan di posisi baru'
            : '✋ Klik bangunan mana saja di grid untuk memindahkannya'}
        </div>
      )}

      {/* CoC Creative Control Bar (Bottom-Center) */}
      <div
        className="panel-surface"
        style={{
          position: 'absolute',
          bottom: 14,
          left: '50%',
          transform: 'translateX(-50%)',
          padding: '5px 8px',
          borderRadius: 999,
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          zIndex: 26,
        }}
      >
        <button
          onClick={() => {
            setToolMode('select');
            setMovingUid(null);
          }}
          className={toolMode === 'select' ? 'btn-gold' : 'btn-ghost'}
          style={{
            padding: '7px 12px',
            borderRadius: 999,
            fontSize: 12,
            display: 'flex',
            alignItems: 'center',
            gap: 5,
          }}
        >
          <MousePointer size={14} /> Pilih
        </button>
        <button
          onClick={() => {
            setToolMode('build');
            setMovingUid(null);
          }}
          className={toolMode === 'build' ? 'btn-gold' : 'btn-ghost'}
          style={{
            padding: '7px 12px',
            borderRadius: 999,
            fontSize: 12,
            display: 'flex',
            alignItems: 'center',
            gap: 5,
          }}
        >
          <Hammer size={14} /> Bangun
        </button>
        <button
          onClick={() => {
            setToolMode('move');
            setMovingUid(null);
          }}
          className={toolMode === 'move' ? 'btn-gold' : 'btn-ghost'}
          style={{
            padding: '7px 12px',
            borderRadius: 999,
            fontSize: 12,
            display: 'flex',
            alignItems: 'center',
            gap: 5,
          }}
        >
          <Hand size={14} /> Tata Desa
        </button>

        {totalPendingHarvest >= 5 && (
          <button
            onClick={() => {
              for (const b of placedBuildings) {
                const m = VILLAGE_BUILDING_META[b.type];
                if (b.pendingHarvest >= 1 && m.harvestResource) {
                  spawnFeedbackAtGrid(
                    b.gx,
                    b.gy,
                    b.size,
                    `+${Math.floor(b.pendingHarvest)} ${m.icon}`,
                    '#fde047',
                    true,
                  );
                }
              }
              onHarvestAll();
            }}
            className="btn-gold pulse-gold"
            style={{
              padding: '7px 14px',
              borderRadius: 999,
              fontSize: 12,
              display: 'flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <Wheat size={14} aria-hidden="true" /> Panen (+{totalPendingHarvest})
          </button>
        )}
      </div>

      {/* Enlarged Interior Camera Zoom Controls */}
      <div
        className="panel-surface"
        style={{
          position: 'absolute',
          bottom: 16,
          right: hasRightDrawer ? 364 : 16,
          padding: '4px 6px',
          borderRadius: 10,
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          zIndex: 20,
        }}
      >
        <button
          type="button"
          onClick={() => setUserZoom((z) => clampZoom(z - 0.2))}
          disabled={userZoom <= MIN_USER_ZOOM}
          className="btn-ghost"
          aria-label="Perkecil kamera"
          title="Perkecil tampilan"
          style={{ padding: '4px 6px', borderRadius: 6, display: 'inline-flex', alignItems: 'center' }}
        >
          <ZoomOut size={14} aria-hidden="true" />
        </button>
        <span
          style={{
            minWidth: 42,
            textAlign: 'center',
            fontSize: 11,
            fontWeight: 700,
            color: 'var(--gold-bright)',
          }}
        >
          {Math.round(userZoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setUserZoom((z) => clampZoom(z + 0.2))}
          disabled={userZoom >= MAX_USER_ZOOM}
          className="btn-ghost"
          aria-label="Perbesar kamera"
          title="Perbesar tampilan"
          style={{ padding: '4px 6px', borderRadius: 6, display: 'inline-flex', alignItems: 'center' }}
        >
          <ZoomIn size={14} aria-hidden="true" />
        </button>
        {(userZoom !== DEFAULT_USER_ZOOM || panOffset.x !== 0 || panOffset.y !== 0) && (
          <button
            type="button"
            onClick={() => {
              setUserZoom(DEFAULT_USER_ZOOM);
              setPanOffset({ x: 0, y: 0 });
            }}
            className="btn-ghost"
            title="Kembalikan posisi & zoom bawaan"
            style={{
              padding: '4px 8px',
              borderRadius: 6,
              fontSize: 11,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <LocateFixed size={13} aria-hidden="true" /> Reset
          </button>
        )}
      </div>

      {/* Disaster Banner */}
      {targetDisaster && (
        <div
          style={{
            position: 'absolute',
            top: 72,
            left: 14,
            background: 'rgba(154, 52, 18, 0.94)',
            border: '1px solid #fb923c',
            borderRadius: 10,
            padding: '8px 12px',
            fontSize: 12,
            color: '#ffedd5',
            zIndex: 18,
            maxWidth: 360,
          }}
        >
          🌋 <strong>{targetDisaster.name}</strong> melanda wilayah ini! Buka Peta Nusantara untuk kirim Bantuan Darurat.
        </div>
      )}

      {/* Selected Building Inspector Drawer */}
      {selectedBuilding && selectedMeta && (
        <aside
          className="panel-surface drawer-panel"
          style={{
            position: 'absolute',
            top: 12,
            right: 12,
            bottom: 12,
            width: 342,
            borderRadius: 14,
            display: 'flex',
            flexDirection: 'column',
            zIndex: 25,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              padding: '12px 14px',
              borderBottom: '1px solid var(--border-gold)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'rgba(0,0,0,0.22)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 26 }}>{selectedMeta.icon}</span>
              <div>
                <div style={{ fontSize: 10, color: 'var(--gold)', fontWeight: 700 }}>
                  {selectedBuilding.size}×{selectedBuilding.size} PETAK ({selectedBuilding.gx},{selectedBuilding.gy}) •{' '}
                  {selectedBuilding.level <= 0
                    ? 'SEDANG DIBANGUN'
                    : `LV.${selectedBuilding.level}/${selectedMeta.maxLevel}`}
                </div>
                <h3 className="font-display" style={{ margin: 0, fontSize: 17, color: 'var(--gold-bright)' }}>
                  {selectedMeta.name}
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedUid(null)}
              className="btn-ghost"
              aria-label="Tutup panel bangunan"
              title="Tutup panel bangunan"
              style={{ padding: 5, borderRadius: 7 }}
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>

          <div style={{ padding: 14, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--parchment)', lineHeight: 1.5 }}>
              {selectedMeta.description}
            </p>

            {/* Active Construction Progress Card */}
            {selectedConstruction && (() => {
              const pct = Math.max(
                0,
                Math.min(
                  100,
                  Math.round(
                    (1 - selectedConstruction.remainingGameMinutes / Math.max(1, selectedConstruction.totalGameMinutes)) * 100,
                  ),
                ),
              );
              return (
                <div
                  style={{
                    background: 'rgba(245, 158, 11, 0.16)',
                    border: '1px solid rgba(251, 191, 36, 0.6)',
                    borderRadius: 10,
                    padding: 10,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                    <span style={{ fontWeight: 700, color: '#fde68a', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <Hammer size={13} aria-hidden="true" />
                      {selectedConstruction.kind === 'build'
                        ? 'Sedang Dibangun (Lv.1)'
                        : `Sedang Upgrade → Lv.${selectedConstruction.targetLevel}`}
                    </span>
                    <span style={{ fontWeight: 700, color: '#fef08a', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Clock size={12} aria-hidden="true" />
                      {formatBuildDuration(selectedConstruction.remainingGameMinutes)}
                    </span>
                  </div>
                  <div style={{ height: 6, background: 'rgba(0,0,0,0.35)', borderRadius: 99, overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${pct}%`,
                        height: '100%',
                        background: 'linear-gradient(90deg, #f59e0b, #fde047)',
                        transition: 'width 0.25s linear',
                      }}
                    />
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--parchment-muted)' }}>
                    Menggunakan 1 slot tukang ({usedBuilderSlots}/{maxBuilderSlots} aktif). Progres: {pct}%.
                  </div>
                </div>
              );
            })()}

            {/* Quick CoC Layout Controls (Move / Demolish) */}
            <div style={{ display: 'grid', gridTemplateColumns: selectedBuilding.type === 'pendopo' ? '1fr' : '1fr 1fr', gap: 8 }}>
              <button
                disabled={Boolean(selectedConstruction)}
                title={selectedConstruction ? 'Tunggu pembangunan selesai untuk memindahkan' : 'Pindahkan lokasi bangunan'}
                onClick={() => {
                  setToolMode('move');
                  setMovingUid(selectedBuilding.uid);
                }}
                className="btn-ghost"
                style={{ padding: '7px 10px', borderRadius: 8, fontSize: 11, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
              >
                <Hand size={13} /> Pindah Lokasi
              </button>
              {selectedBuilding.type !== 'pendopo' && (
                <button
                  disabled={Boolean(selectedConstruction)}
                  title={selectedConstruction ? 'Tunggu pembangunan selesai untuk membongkar' : 'Bongkar dan kembalikan 50% bahan'}
                  onClick={() => {
                    const ok = onDemolishBuilding(selectedBuilding.uid);
                    if (ok) setSelectedUid(null);
                  }}
                  className="btn-crimson"
                  style={{ padding: '7px 10px', borderRadius: 8, fontSize: 11, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
                >
                  <Trash2 size={13} /> Bongkar (+50%)
                </button>
              )}
            </div>

            {/* Production & Harvest Info (with node terrain + local tile breakdown) */}
            {selectedMeta.harvestResource && (() => {
              const bd = getVillageHarvestBreakdown(state, selectedBuilding, nodeId);
              return (
                <div
                  style={{
                    background: 'rgba(0,0,0,0.24)',
                    padding: 10,
                    borderRadius: 10,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontSize: 11, color: 'var(--parchment-muted)' }}>
                        Siap Dipanen ({selectedMeta.harvestResource.toUpperCase()})
                      </div>
                      <div style={{ fontSize: 16, fontWeight: 700, color: '#fde68a' }}>
                        {Math.floor(selectedBuilding.pendingHarvest)}{' '}
                        <span style={{ fontSize: 11, color: '#86efac' }}>
                          (+{bd.perHour}/jam)
                        </span>
                      </div>
                    </div>
                    <button
                      disabled={selectedBuilding.pendingHarvest < 1}
                      onClick={() => {
                        spawnFeedbackAtGrid(
                          selectedBuilding.gx,
                          selectedBuilding.gy,
                          selectedBuilding.size,
                          `+${Math.floor(selectedBuilding.pendingHarvest)} ${selectedMeta.icon}`,
                          '#fde047',
                          true,
                        );
                        onHarvestBuilding(selectedBuilding.uid);
                      }}
                      className="btn-gold"
                      style={{ padding: '6px 12px', borderRadius: 8, fontSize: 12 }}
                    >
                      Panen
                    </button>
                  </div>

                  {/* Terrain & tile modifier breakdown */}
                  <div
                    style={{
                      paddingTop: 6,
                      borderTop: '1px solid rgba(255,255,255,0.08)',
                      fontSize: 10.5,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 2,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--parchment-muted)' }}>
                      <span>Dasar (Lv.{selectedBuilding.level})</span>
                      <span>+{bd.basePerHour}/jam</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--parchment-muted)' }}>
                        Terrain Lokasi ({bd.localTileIcon} {bd.localTileName})
                      </span>
                      <strong
                        style={{
                          color: bd.tileBonusMult > 1 ? '#86efac' : '#e2e8f0',
                        }}
                      >
                        {bd.tileBonusMult === 1 ? '0%' : pctText(bd.tileBonusMult)}
                      </strong>
                    </div>
                    {bd.homeTerrainMult !== 1 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: 'var(--parchment-muted)' }}>
                          Wilayah Desa ({bd.homeTerrainIcon} {bd.homeTerrainName})
                        </span>
                        <strong
                          style={{
                            color: bd.homeTerrainMult > 1 ? '#86efac' : '#fca5a5',
                          }}
                        >
                          {pctText(bd.homeTerrainMult)}
                        </strong>
                      </div>
                    )}
                    {bd.depositBonusMult > 1 && bd.depositBonusLabel && (
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: 'var(--parchment-muted)' }}>
                          Deposit Terdekat ({bd.depositBonusLabel})
                        </span>
                        <strong style={{ color: '#86efac' }}>{pctText(bd.depositBonusMult)}</strong>
                      </div>
                    )}
                    {layoutStats.adjacencyBonusPct > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: 'var(--parchment-muted)' }}>Sinergi Tata Desa</span>
                        <strong style={{ color: '#fde047' }}>+{layoutStats.adjacencyBonusPct}%</strong>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Actual local tile terrain badge for non-harvest buildings */}
            {!selectedMeta.harvestResource && (() => {
              const localTerrain = getVillageBuildingTerrainInfo(selectedBuilding, tileRows);
              return (
                <div
                  style={{
                    background: 'rgba(0,0,0,0.22)',
                    padding: '7px 10px',
                    borderRadius: 9,
                    fontSize: 11,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <span style={{ color: 'var(--parchment-muted)' }}>
                    Terrain Lokasi ({localTerrain.icon} {localTerrain.name})
                  </span>
                  <strong style={{ color: localTerrain.bonusMult > 1 ? '#86efac' : '#e2e8f0' }}>
                    {localTerrain.bonusMult === 1 ? '0%' : pctText(localTerrain.bonusMult)}
                  </strong>
                </div>
              );
            })()}

            {/* Node Location Terrain Production Summary & Interior Deposits (shown on Pendopo) */}
            {selectedBuilding.type === 'pendopo' && targetNode && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div
                  style={{
                    background: 'rgba(5, 20, 17, 0.72)',
                    border: `1px solid ${TERRAIN_DEFS[targetNode.terrain].color}66`,
                    borderRadius: 10,
                    padding: 10,
                    fontSize: 11,
                  }}
                >
                  <div style={{ fontWeight: 700, color: 'var(--gold-bright)', marginBottom: 4 }}>
                    {TERRAIN_DEFS[targetNode.terrain].icon} Bonus/Penalti Terrain Desa ({TERRAIN_DEFS[targetNode.terrain].name})
                  </div>
                  {getNodeProductionModLines(targetNode).length === 0 ? (
                    <div style={{ color: 'var(--parchment-muted)', fontSize: 10.5 }}>
                      Produksi normal (0%) di lokasi ini.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      {getNodeProductionModLines(targetNode).map((m, i) => (
                        <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5 }}>
                          <span style={{ color: 'var(--parchment-muted)' }}>
                            {RESOURCE_ICON[m.resource]} {RESOURCE_LABEL[m.resource]} ({m.label})
                          </span>
                          <strong style={{ color: m.mult > 1 ? '#86efac' : '#fca5a5' }}>{pctText(m.mult)}</strong>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Interior Resource Deposits List */}
                <div
                  style={{
                    background: 'rgba(0,0,0,0.26)',
                    border: '1px solid rgba(212,168,83,0.26)',
                    borderRadius: 10,
                    padding: 10,
                    fontSize: 11,
                  }}
                >
                  <div
                    style={{
                      fontWeight: 700,
                      color: 'var(--gold-bright)',
                      marginBottom: 6,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <Gem size={12} aria-hidden="true" /> Deposit Sumber Daya Interior
                    </span>
                    <span style={{ fontSize: 10, color: 'var(--parchment-muted)', fontWeight: 600 }}>
                      {nodeDeposits.length} titik • Grid {VILLAGE_GRID_COLS}×{VILLAGE_GRID_ROWS}
                    </span>
                  </div>
                  {nodeDeposits.length === 0 ? (
                    <div style={{ color: 'var(--parchment-muted)', fontSize: 10.5 }}>
                      Belum ada deposit terdeteksi di wilayah ini.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {nodeDeposits.map((dep) => {
                        const dMeta = DEPOSIT_META[dep.type];
                        const tileInfo = VILLAGE_TILE_INFO[dep.terrainTile];
                        return (
                          <button
                            key={dep.id}
                            type="button"
                            onClick={() => {
                              setSelectedDepositId(dep.id);
                              setSelectedUid(null);
                            }}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              padding: '5px 8px',
                              borderRadius: 7,
                              background: 'rgba(255,255,255,0.04)',
                              border: `1px solid ${dMeta.color}55`,
                              color: 'var(--parchment)',
                              textAlign: 'left',
                              fontSize: 10.5,
                            }}
                          >
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              <span style={{ color: dMeta.accentColor, display: 'inline-flex' }}>
                                {renderDepositIcon(dep.type, 13)}
                              </span>
                              <span>
                                <strong style={{ color: '#fff' }}>{dMeta.shortName}</strong>{' '}
                                <span style={{ color: 'var(--parchment-muted)', fontSize: 9.5 }}>
                                  ({tileInfo.name} • {dep.gx},{dep.gy})
                                </span>
                              </span>
                            </span>
                            <strong style={{ color: dMeta.accentColor }}>
                              {dep.quantity} {dMeta.unitLabel}
                            </strong>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Upgrade Card (with Balai Master Key cap, Tier-Up interior gate, & Builder slots) */}
            {selectedBuilding.level > 0 && selectedBuilding.level < selectedMeta.maxLevel && selectedUpgradeCheck && (() => {
              const nextLvl = selectedBuilding.level + 1;
              const check = selectedUpgradeCheck;
              const costStr = Object.entries(check.cost)
                .map(([k, v]) => `${v} ${k}`)
                .join(', ');
              const balaiUnlocksNext =
                selectedBuilding.type === 'pendopo' ? getUnlockedBuildingsAtBalaiLevel(nextLvl) : [];
              const nextSlotCount =
                check.isTierUp && check.nextTier ? getVillageBuilderSlotCount(check.nextTier) : null;

              return (
                <div
                  style={{
                    background: 'rgba(255,255,255,0.04)',
                    padding: 12,
                    borderRadius: 10,
                    border:
                      check.blockedBy === 'balai_cap' || check.blockedBy === 'tier_interior'
                        ? '1px solid rgba(251, 191, 36, 0.45)'
                        : check.blockedBy === 'builder_full'
                          ? '1px solid rgba(248, 113, 113, 0.5)'
                          : '1px solid rgba(212,168,83,0.24)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--gold-bright)' }}>
                      {check.isTierUp && check.nextTier
                        ? `Naik Tier ke ${VILLAGE_TIER_LABELS[check.nextTier]} (Balai Lv.${nextLvl})`
                        : `Upgrade ke Lv.${nextLvl}`}
                    </div>
                    <span
                      style={{
                        fontSize: 10.5,
                        color: '#fde68a',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        fontWeight: 600,
                      }}
                    >
                      <Clock size={11} aria-hidden="true" />
                      {formatBuildDuration(check.durationMinutes)}
                    </span>
                  </div>

                  <div style={{ fontSize: 11, color: 'var(--parchment-muted)' }}>
                    Biaya: <strong style={{ color: 'var(--parchment)' }}>{costStr}</strong>
                  </div>

                  {/* Preview of what upgrading Balai Agung unlocks */}
                  {selectedBuilding.type === 'pendopo' && (
                    <div
                      style={{
                        fontSize: 10.5,
                        color: '#bbf7d0',
                        background: 'rgba(16, 185, 129, 0.12)',
                        border: '1px solid rgba(16, 185, 129, 0.3)',
                        borderRadius: 8,
                        padding: '6px 8px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 3,
                      }}
                    >
                      <div style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Sparkles size={11} aria-hidden="true" /> Hadiah Balai Lv.{nextLvl}:
                      </div>
                      <div>• Batas level semua bangunan naik ke <strong>Lv.{nextLvl}</strong></div>
                      {balaiUnlocksNext.length > 0 && (
                        <div>
                          • Membuka bangunan baru:{' '}
                          <strong>
                            {balaiUnlocksNext.map((id) => VILLAGE_BUILDING_META[id].name).join(', ')}
                          </strong>
                        </div>
                      )}
                      {nextSlotCount && (
                        <div>
                          • Slot Tukang bertambah menjadi <strong>{nextSlotCount} slot</strong>!
                        </div>
                      )}
                    </div>
                  )}

                  {/* Blocked reason banners in clear Indonesian */}
                  {!check.canUpgrade && check.reason && check.blockedBy !== 'constructing' && (
                    <div
                      style={{
                        fontSize: 11,
                        lineHeight: 1.45,
                        padding: '7px 9px',
                        borderRadius: 8,
                        background:
                          check.blockedBy === 'builder_full' || check.blockedBy === 'tier_interior'
                            ? 'rgba(185, 28, 28, 0.22)'
                            : 'rgba(245, 158, 11, 0.16)',
                        border:
                          check.blockedBy === 'builder_full' || check.blockedBy === 'tier_interior'
                            ? '1px solid rgba(248, 113, 113, 0.55)'
                            : '1px solid rgba(251, 191, 36, 0.55)',
                        color:
                          check.blockedBy === 'builder_full' || check.blockedBy === 'tier_interior'
                            ? '#fecaca'
                            : '#fde68a',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
                        {check.blockedBy === 'balai_cap' ? (
                          <Lock size={13} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                        ) : (
                          <AlertTriangle size={13} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                        )}
                        <span>{check.reason}</span>
                      </div>
                      {check.blockedBy === 'balai_cap' && balaiBuilding && (
                        <button
                          type="button"
                          onClick={() => setSelectedUid(balaiBuilding.uid)}
                          className="btn-ghost"
                          style={{
                            padding: '4px 8px',
                            borderRadius: 6,
                            fontSize: 10.5,
                            alignSelf: 'flex-start',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          <Landmark size={11} aria-hidden="true" /> Buka Balai Agung (Lv.{balaiLevel})
                        </button>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={!check.canUpgrade}
                    title={check.reason ?? 'Mulai proses peningkatan'}
                    onClick={() => {
                      const ok = onUpgradeBuilding(selectedBuilding.uid);
                      if (ok) {
                        spawnFeedbackAtGrid(
                          selectedBuilding.gx,
                          selectedBuilding.gy,
                          selectedBuilding.size,
                          `🔨 Lv.${nextLvl} (${formatBuildDuration(check.durationMinutes)})`,
                          '#fde047',
                          true,
                        );
                      }
                    }}
                    className="btn-gold"
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: 8,
                      fontSize: 12,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                    }}
                  >
                    {check.blockedBy === 'balai_cap' ? (
                      <>
                        <Lock size={14} aria-hidden="true" />
                        Butuh Balai Agung Lv.{nextLvl}
                      </>
                    ) : check.blockedBy === 'tier_interior' ? (
                      <>
                        <Lock size={14} aria-hidden="true" />
                        Lengkapi Bangunan {VILLAGE_TIER_LABELS[villageTier]} Dulu
                      </>
                    ) : check.blockedBy === 'builder_full' ? (
                      <>
                        <Wrench size={14} aria-hidden="true" />
                        Slot Tukang Penuh ({usedBuilderSlots}/{maxBuilderSlots})
                      </>
                    ) : check.isTierUp && check.nextTier ? (
                      <>
                        <ArrowUpCircle size={15} aria-hidden="true" />
                        Naik Tier → {VILLAGE_TIER_LABELS[check.nextTier]} (+25 Poin)
                      </>
                    ) : (
                      <>
                        <ArrowUpCircle size={15} aria-hidden="true" />
                        Upgrade ke Lv.{nextLvl} (+25 Poin)
                      </>
                    )}
                  </button>
                </div>
              );
            })()}

            {/* Special Panel for Balai Agung (Tier-Up Interior Checklist + Supply + Council) */}
            {selectedBuilding.type === 'pendopo' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {/* Village Tier-Up & Interior Completion Checklist */}
                {tierUpStatus && (
                  <div
                    style={{
                      background: 'rgba(0,0,0,0.28)',
                      border: tierUpStatus.interiorFilled
                        ? '1px solid rgba(34, 197, 94, 0.45)'
                        : '1px solid rgba(212, 168, 83, 0.35)',
                      borderRadius: 10,
                      padding: 12,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--gold-bright)', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Crown size={14} aria-hidden="true" />
                        {tierUpStatus.nextTier
                          ? `Syarat Naik Tier: ${VILLAGE_TIER_LABELS[tierUpStatus.currentTier]} → ${VILLAGE_TIER_LABELS[tierUpStatus.nextTier]}`
                          : `Tier Tertinggi: ${VILLAGE_TIER_LABELS[tierUpStatus.currentTier]}`}
                      </div>
                      <span
                        style={{
                          fontSize: 10.5,
                          fontWeight: 700,
                          color: tierUpStatus.interiorFilled ? '#86efac' : '#fde68a',
                        }}
                      >
                        {tierUpStatus.builtCount}/{tierUpStatus.totalCount}
                      </span>
                    </div>

                    <div style={{ fontSize: 10.5, color: 'var(--parchment-muted)', lineHeight: 1.45 }}>
                      Slot Tukang saat ini: <strong style={{ color: '#fff' }}>{maxBuilderSlots}</strong> (Desa: 2 • Kadipaten: 3 • Kerajaan: 4).
                      {tierUpStatus.nextTier && (
                        <>
                          {' '}Untuk naik ke <strong>{VILLAGE_TIER_LABELS[tierUpStatus.nextTier]}</strong>, Balai harus Lv.{tierUpStatus.requiredBalaiLevel} dan setiap jenis bangunan tier{' '}
                          {VILLAGE_TIER_LABELS[tierUpStatus.currentTier]} wajib dibangun minimal 1 kali.
                        </>
                      )}
                    </div>

                    {tierUpStatus.nextTier && (
                      <>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
                          {tierUpStatus.requirements.map((item) => {
                            const isBuilt = item.status === 'built';
                            const isBuilding = item.status === 'building';
                            return (
                              <div
                                key={item.type}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 5,
                                  padding: '4px 6px',
                                  borderRadius: 6,
                                  fontSize: 10.5,
                                  background: isBuilt
                                    ? 'rgba(34, 197, 94, 0.12)'
                                    : isBuilding
                                      ? 'rgba(245, 158, 11, 0.14)'
                                      : 'rgba(239, 68, 68, 0.12)',
                                  border: isBuilt
                                    ? '1px solid rgba(34, 197, 94, 0.3)'
                                    : isBuilding
                                      ? '1px solid rgba(251, 191, 36, 0.35)'
                                      : '1px solid rgba(248, 113, 113, 0.3)',
                                  color: isBuilt ? '#bbf7d0' : isBuilding ? '#fde68a' : '#fecaca',
                                }}
                              >
                                {isBuilt ? (
                                  <CheckCircle2 size={12} style={{ flexShrink: 0 }} aria-hidden="true" />
                                ) : isBuilding ? (
                                  <Clock size={12} style={{ flexShrink: 0 }} aria-hidden="true" />
                                ) : (
                                  <XCircle size={12} style={{ flexShrink: 0 }} aria-hidden="true" />
                                )}
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {item.name}
                                  {!isBuilt && !isBuilding && item.unlockBalaiLevel > balaiLevel
                                    ? ` (Lv.${item.unlockBalaiLevel})`
                                    : ''}
                                </span>
                              </div>
                            );
                          })}
                        </div>

                        {tierUpStatus.unmetReasons.length > 0 ? (
                          <div
                            style={{
                              fontSize: 10.5,
                              color: '#fecaca',
                              background: 'rgba(127, 29, 29, 0.28)',
                              borderRadius: 7,
                              padding: '6px 8px',
                              lineHeight: 1.45,
                            }}
                          >
                            {tierUpStatus.unmetReasons.map((r, i) => (
                              <div key={i}>• {r}</div>
                            ))}
                          </div>
                        ) : (
                          <div
                            style={{
                              fontSize: 10.5,
                              color: '#86efac',
                              fontWeight: 600,
                              display: 'flex',
                              alignItems: 'center',
                              gap: 5,
                            }}
                          >
                            <CheckCircle2 size={13} aria-hidden="true" />
                            Semua syarat interior terpenuhi! Upgrade Balai di atas untuk naik ke {VILLAGE_TIER_LABELS[tierUpStatus.nextTier]}.
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                <div
                  style={{
                    background: 'rgba(16, 185, 129, 0.12)',
                    border: '1px solid rgba(16, 185, 129, 0.38)',
                    borderRadius: 10,
                    padding: 12,
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#86efac', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <HandHeart size={15} /> Sumbang Supply ke Fraksi {playerFactionDef.name}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--parchment-muted)', margin: '4px 0 8px' }}>
                    Naikkan kontribusi untuk promosi jabatan: 200 (Kepala Desa) → 350 (Syahbandar) → 500 (Adipati).
                  </div>
                  <button
                    onClick={() => {
                      spawnFeedbackAtGrid(
                        selectedBuilding.gx,
                        selectedBuilding.gy,
                        selectedBuilding.size,
                        '+65 Kontribusi!',
                        '#86efac',
                        true,
                      );
                      onDonateSupply();
                    }}
                    className="btn-gold"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 8, fontSize: 12 }}
                  >
                    Kirim Supply (100 Beras, 40 Kayu) → +65 Poin
                  </button>
                </div>

                <div style={{ background: 'rgba(0,0,0,0.24)', borderRadius: 10, padding: 12 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--gold)', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Users size={14} /> Anggota Fraksi {playerFactionDef.name}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {rankedMembers.map((m, idx) => {
                      const isSelf = m.id === 'player_self';
                      return (
                        <div
                          key={m.id}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '6px 8px',
                            borderRadius: 7,
                            background: isSelf ? 'rgba(212,168,83,0.18)' : 'rgba(255,255,255,0.04)',
                            border: isSelf ? '1px solid var(--border-gold)' : 'none',
                            fontSize: 11,
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 700, color: isSelf ? 'var(--gold-bright)' : '#fff' }}>
                              #{idx + 1} {m.name}
                            </div>
                            <div style={{ fontSize: 10, color: 'var(--parchment-muted)' }}>
                              {m.villageName} • {m.role}
                            </div>
                          </div>
                          <div style={{ fontWeight: 700, color: '#86efac', display: 'flex', alignItems: 'center', gap: 3 }}>
                            {idx === 0 && <Crown size={12} color="#fde047" />}
                            {m.contribution}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <button
                    onClick={onOpenMusyawarah}
                    className="btn-ghost"
                    style={{ width: '100%', marginTop: 10, padding: '7px 10px', borderRadius: 8, fontSize: 11, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
                  >
                    <Award size={13} /> Ikut Voting di Balai Musyawarah Fraksi
                  </button>
                </div>
              </div>
            )}

            {/* Special Panel for Pasar Desa */}
            {selectedBuilding.type === 'pasar' && selectedBuilding.level >= 1 && (
              <div style={{ background: 'rgba(212, 168, 83, 0.1)', border: '1px solid var(--border-gold)', borderRadius: 10, padding: 12 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--gold-bright)', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Coins size={14} /> Perdagangan Pasar Nusantara (Lv.{selectedBuilding.level})
                </div>
                <div style={{ display: 'grid', gap: 6 }}>
                  <button
                    onClick={() => {
                      spawnFeedbackAtGrid(selectedBuilding.gx, selectedBuilding.gy, selectedBuilding.size, `+${75 + (selectedBuilding.level - 1) * 10} 🪙`, '#fde047', true);
                      onTradeMarket('sell_rempah');
                    }}
                    className="btn-gold"
                    style={{ padding: '7px 10px', borderRadius: 7, fontSize: 11, textAlign: 'left' }}
                  >
                    🌿 Jual 30 Rempah → +{75 + (selectedBuilding.level - 1) * 10} Emas
                  </button>
                  <button
                    onClick={() => {
                      spawnFeedbackAtGrid(selectedBuilding.gx, selectedBuilding.gy, selectedBuilding.size, `+${120 + (selectedBuilding.level - 1) * 15} 🌾`, '#86efac', false);
                      onTradeMarket('buy_beras');
                    }}
                    className="btn-ghost"
                    style={{ padding: '7px 10px', borderRadius: 7, fontSize: 11, textAlign: 'left' }}
                  >
                    🪙 Tukar 50 Emas → +{120 + (selectedBuilding.level - 1) * 15} Beras
                  </button>
                  <button
                    onClick={() => {
                      spawnFeedbackAtGrid(selectedBuilding.gx, selectedBuilding.gy, selectedBuilding.size, `+${100 + (selectedBuilding.level - 1) * 15} 🪵`, '#fcd34d', false);
                      onTradeMarket('buy_kayu');
                    }}
                    className="btn-ghost"
                    style={{ padding: '7px 10px', borderRadius: 7, fontSize: 11, textAlign: 'left' }}
                  >
                    🪙 Tukar 50 Emas → +{100 + (selectedBuilding.level - 1) * 15} Kayu Jati
                  </button>
                </div>
              </div>
            )}

            {/* Special Panel for Barak */}
            {selectedBuilding.type === 'barak' && selectedBuilding.level >= 1 && targetNode && (
              <div style={{ background: 'rgba(0,0,0,0.24)', borderRadius: 10, padding: 12 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--gold)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Shield size={14} /> Garnisun Siap Tempur ({totalTroops(targetNode.garrison)} org)
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {UNIT_BUTTONS.map((u) => {
                    const unitCost = UNIT_COSTS[u.key];
                    const costStr = Object.entries(unitCost)
                      .map(([k, v]) => `${(v ?? 0) * u.batch} ${k}`)
                      .join(', ');
                    return (
                      <div
                        key={u.key}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '6px 8px',
                          borderRadius: 7,
                          background: 'rgba(255,255,255,0.04)',
                        }}
                      >
                        <div>
                          <div style={{ fontSize: 12, fontWeight: 600 }}>{u.label}</div>
                          <div style={{ fontSize: 10, color: 'var(--parchment-muted)' }}>{costStr}</div>
                        </div>
                        <button
                          onClick={() => onRecruitHome(u.key, u.batch)}
                          className="btn-gold"
                          style={{ padding: '4px 10px', borderRadius: 6, fontSize: 11, display: 'flex', alignItems: 'center', gap: 4 }}
                        >
                          <PackageCheck size={12} /> Latih
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </aside>
      )}
      {/* Selected Resource Deposit Inspector Drawer */}
      {!selectedBuilding && selectedDeposit && (() => {
        const dMeta = DEPOSIT_META[selectedDeposit.type];
        const tileInfo = VILLAGE_TILE_INFO[selectedDeposit.terrainTile];
        const recommendedNames = dMeta.bonusBuildings
          .map((bid) => VILLAGE_BUILDING_META[bid].name)
          .join(', ');
        return (
          <aside
            className="panel-surface drawer-panel"
            style={{
              position: 'absolute',
              top: 12,
              right: 12,
              bottom: 12,
              width: 342,
              borderRadius: 14,
              display: 'flex',
              flexDirection: 'column',
              zIndex: 25,
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '12px 14px',
                borderBottom: '1px solid var(--border-gold)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                background: 'rgba(0,0,0,0.22)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 9,
                    background: `${dMeta.color}33`,
                    border: `1px solid ${dMeta.accentColor}`,
                    color: dMeta.accentColor,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {renderDepositIcon(selectedDeposit.type, 18)}
                </div>
                <div>
                  <div style={{ fontSize: 10, color: 'var(--gold)', fontWeight: 700 }}>
                    DEPOSIT SUMBER DAYA • PETAK ({selectedDeposit.gx},{selectedDeposit.gy})
                  </div>
                  <h3 className="font-display" style={{ margin: 0, fontSize: 17, color: 'var(--gold-bright)' }}>
                    {dMeta.name}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDepositId(null)}
                className="btn-ghost"
                aria-label="Tutup panel deposit"
                title="Tutup panel deposit"
                style={{ padding: 5, borderRadius: 7 }}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>

            <div style={{ padding: 14, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div
                style={{
                  background: 'rgba(0,0,0,0.28)',
                  border: `1px solid ${dMeta.color}66`,
                  borderRadius: 10,
                  padding: 12,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 11, color: 'var(--parchment-muted)' }}>Cadangan Tersedia</span>
                  <strong style={{ fontSize: 16, color: dMeta.accentColor }}>
                    {selectedDeposit.quantity} / {selectedDeposit.maxQuantity} {dMeta.unitLabel}
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11 }}>
                  <span style={{ color: 'var(--parchment-muted)' }}>Terrain Sumber</span>
                  <strong style={{ color: '#fff' }}>
                    {tileInfo.name} ({dMeta.terrainSource})
                  </strong>
                </div>
                <div style={{ fontSize: 11, color: '#bbf7d0', lineHeight: 1.45, paddingTop: 6, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                  {dMeta.bonusDescription}
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--parchment-muted)' }}>
                  Bangunan cocok di sekitar: <strong style={{ color: '#fde68a' }}>{recommendedNames}</strong>
                </div>
              </div>

              <div
                style={{
                  background: 'rgba(0,0,0,0.22)',
                  borderRadius: 10,
                  padding: 10,
                  fontSize: 11,
                }}
              >
                <div style={{ fontWeight: 700, color: 'var(--gold)', marginBottom: 6 }}>
                  Semua Deposit di Wilayah Ini ({nodeDeposits.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {nodeDeposits.map((dep) => {
                    const m = DEPOSIT_META[dep.type];
                    const active = dep.id === selectedDeposit.id;
                    return (
                      <button
                        key={dep.id}
                        type="button"
                        onClick={() => setSelectedDepositId(dep.id)}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '5px 8px',
                          borderRadius: 7,
                          background: active ? 'rgba(212, 168, 83, 0.2)' : 'rgba(255,255,255,0.04)',
                          border: active ? '1px solid #fde047' : '1px solid rgba(255,255,255,0.08)',
                          color: 'var(--parchment)',
                          fontSize: 10.5,
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ color: m.accentColor, display: 'inline-flex' }}>
                            {renderDepositIcon(dep.type, 12)}
                          </span>
                          <span>
                            {m.shortName} ({dep.gx},{dep.gy})
                          </span>
                        </span>
                        <strong style={{ color: m.accentColor }}>
                          {dep.quantity} {m.unitLabel}
                        </strong>
                      </button>
                    );
                  })}
                </div>
              </div>

              {balaiBuilding && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedUid(balaiBuilding.uid);
                    setSelectedDepositId(null);
                  }}
                  className="btn-ghost"
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    borderRadius: 8,
                    fontSize: 11.5,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                  }}
                >
                  <Landmark size={13} aria-hidden="true" /> Kembali ke Balai Agung
                </button>
              )}
            </div>
          </aside>
        );
      })()}
    </div>
  );
};
