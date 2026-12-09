import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpCircle,
  Award,
  Coins,
  Crown,
  Hammer,
  Hand,
  HandHeart,
  LocateFixed,
  MousePointer,
  PackageCheck,
  Shield,
  Trash2,
  Users,
  Wheat,
  X,
} from 'lucide-react';
import {
  UNIT_COSTS,
  VILLAGE_BUILDING_META,
  VILLAGE_GRID_COLS,
  VILLAGE_GRID_ROWS,
  computeVillageLayoutStats,
  getVillageBuildingTerrainInfo,
  getVillageHarvestBreakdown,
  getVillagePlacementIssue,
  totalTroops,
} from '../game/engine';
import { FACTIONS_BY_ID } from '../game/factions';
import {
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
  PlacedVillageBuilding,
  UnitType,
  VillageBuildingId,
} from '../game/types';

interface VillageViewCanvasProps {
  state: GameState;
  nodeId: string;
  onUpgradeBuilding: (uid: string) => void;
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

const VILLAGE_VW = 1200;
const VILLAGE_VH = 675;
const VILLAGE_CANVAS_BG = '#081e1a'; // matches --bg-emerald UI backdrop
const TERRAIN_CACHE_SCALE = 2;

// Isometric Diamond Grid geometry centered on sunlit central Nusantara meadow
const ORIGIN_X = 560;
const ORIGIN_Y = 122;
const TILE_W = 50;
const TILE_H = 25;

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
      const s = t.scale;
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

  if (tileType === 'S') {
    // Several darker sand dots
    const dotCount = 4 + Math.floor(tileSeedHash(gx, gy, 40) * 4);
    ctx.fillStyle = 'rgba(176, 140, 74, 0.58)';
    for (let i = 0; i < dotCount; i++) {
      const u = 0.18 + tileSeedHash(gx, gy, 41 + i * 3) * 0.64;
      const v = 0.18 + tileSeedHash(gx, gy, 42 + i * 3) * 0.64;
      const r = 0.9 + tileSeedHash(gx, gy, 43 + i * 3) * 0.7;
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
    ctx.lineWidth = 1.15;
    ctx.lineCap = 'round';
    const angles = bladeCount === 3 ? [-0.55, 0, 0.55] : [-0.42, 0.42];
    for (let i = 0; i < angles.length; i++) {
      const len = 4.2 + tileSeedHash(gx, gy, 54 + i) * 1.8;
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
  'pandai_besi',
  'pasar',
  'pelabuhan',
  'barak',
  'benteng',
  'tembok',
  'jalan',
];

const SPRITE_CELLS: Partial<
  Record<
    VillageBuildingId,
    { sx: number; sy: number; sw: number; sh: number; baseDrawSize: number; yOffset: number }
  >
> = {
  pendopo: { sx: 0.01, sy: 0.01, sw: 0.335, sh: 0.315, baseDrawSize: 112, yOffset: -18 },
  sawah: { sx: 0.355, sy: 0.01, sw: 0.315, sh: 0.315, baseDrawSize: 104, yOffset: -12 },
  lumbung: { sx: 0.68, sy: 0.01, sw: 0.315, sh: 0.315, baseDrawSize: 98, yOffset: -16 },
  jati: { sx: 0.01, sy: 0.33, sw: 0.335, sh: 0.315, baseDrawSize: 100, yOffset: -14 },
  pandai_besi: { sx: 0.355, sy: 0.325, sw: 0.315, sh: 0.32, baseDrawSize: 104, yOffset: -18 },
  pasar: { sx: 0.68, sy: 0.33, sw: 0.315, sh: 0.315, baseDrawSize: 102, yOffset: -14 },
  pelabuhan: { sx: 0.01, sy: 0.65, sw: 0.335, sh: 0.34, baseDrawSize: 114, yOffset: -14 },
  barak: { sx: 0.355, sy: 0.65, sw: 0.315, sh: 0.34, baseDrawSize: 104, yOffset: -14 },
  benteng: { sx: 0.68, sy: 0.65, sw: 0.315, sh: 0.34, baseDrawSize: 68, yOffset: -20 },
};

function sliceAndChromaKeyBuildings(
  sheet: HTMLImageElement,
): Partial<Record<VillageBuildingId, HTMLCanvasElement>> {
  const result: Partial<Record<VillageBuildingId, HTMLCanvasElement>> = {};
  const W = sheet.naturalWidth || sheet.width;
  const H = sheet.naturalHeight || sheet.height;
  if (!W || !H) return result;

  for (const id of Object.keys(SPRITE_CELLS) as VillageBuildingId[]) {
    const cell = SPRITE_CELLS[id];
    if (!cell) continue;
    const sx = Math.floor(cell.sx * W);
    const sy = Math.floor(cell.sy * H);
    const sw = Math.max(10, Math.floor(cell.sw * W));
    const sh = Math.max(10, Math.floor(cell.sh * H));

    const off = document.createElement('canvas');
    off.width = sw;
    off.height = sh;
    const octx = off.getContext('2d');
    if (!octx) continue;

    octx.drawImage(sheet, sx, sy, sw, sh, 0, 0, sw, sh);
    const imgData = octx.getImageData(0, 0, sw, sh);
    const d = imgData.data;

    const visited = new Uint8Array(sw * sh);
    const isBgPixel = (idx: number) => {
      const p = idx * 4;
      const r = d[p];
      const g = d[p + 1];
      const b = d[p + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      return minC >= 216 && maxC - minC <= 26;
    };

    const queue = new Int32Array(sw * sh);
    let qHead = 0;
    let qTail = 0;

    const pushSeed = (x: number, y: number) => {
      const idx = y * sw + x;
      if (!visited[idx] && isBgPixel(idx)) {
        visited[idx] = 1;
        queue[qTail++] = idx;
      }
    };

    for (let x = 0; x < sw; x++) {
      pushSeed(x, 0);
      pushSeed(x, sh - 1);
    }
    for (let y = 0; y < sh; y++) {
      pushSeed(0, y);
      pushSeed(sw - 1, y);
    }

    while (qHead < qTail) {
      const idx = queue[qHead++];
      d[idx * 4 + 3] = 0;
      const x = idx % sw;
      const y = (idx - x) / sw;
      if (x > 0) pushSeed(x - 1, y);
      if (x < sw - 1) pushSeed(x + 1, y);
      if (y > 0) pushSeed(x, y - 1);
      if (y < sh - 1) pushSeed(x, y + 1);
    }

    let minX = sw;
    let minY = sh;
    let maxX = 0;
    let maxY = 0;

    for (let y = 1; y < sh - 1; y++) {
      for (let x = 1; x < sw - 1; x++) {
        const idx = y * sw + x;
        const p = idx * 4;
        if (d[p + 3] === 0) continue;

        const avg = (d[p] + d[p + 1] + d[p + 2]) / 3;
        const adjacentTransparent =
          d[((y - 1) * sw + x) * 4 + 3] === 0 ||
          d[((y + 1) * sw + x) * 4 + 3] === 0 ||
          d[(y * sw + x - 1) * 4 + 3] === 0 ||
          d[(y * sw + x + 1) * 4 + 3] === 0;

        if (adjacentTransparent && avg > 195) {
          d[p + 3] = Math.round(d[p + 3] * 0.45);
        }

        if (d[p + 3] > 20) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    octx.putImageData(imgData, 0, 0);
    if (maxX > minX && maxY > minY) {
      const tw = maxX - minX + 1;
      const th = maxY - minY + 1;
      const trimmed = document.createElement('canvas');
      trimmed.width = tw;
      trimmed.height = th;
      trimmed.getContext('2d')?.drawImage(off, minX, minY, tw, th, 0, 0, tw, th);
      result[id] = trimmed;
    } else {
      result[id] = off;
    }
  }
  return result;
}

function drawIsoRoadTile(ctx: CanvasRenderingContext2D, gx: number, gy: number) {
  traceIsoDiamond(ctx, gx, gy, 1);
  ctx.fillStyle = '#c4a676';
  ctx.fill();
  ctx.strokeStyle = 'rgba(120, 82, 42, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const c = gridToScreen(gx + 0.5, gy + 0.5);
  ctx.fillStyle = 'rgba(148, 118, 78, 0.55)';
  ctx.beginPath();
  ctx.ellipse(c.sx - 6, c.sy - 1, 5, 2.6, 0.2, 0, Math.PI * 2);
  ctx.ellipse(c.sx + 5, c.sy + 2, 4.5, 2.2, -0.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawIsoWallSegment(
  ctx: CanvasRenderingContext2D,
  b: PlacedVillageBuilding,
  allPlaced: PlacedVillageBuilding[],
) {
  const c = gridToScreen(b.gx + 0.5, b.gy + 0.5);
  const h = 11 + b.level * 2.5;
  const stoneTop = b.level >= 3 ? '#cbd5e1' : '#a8a29e';
  const stoneLeft = b.level >= 3 ? '#94a3b8' : '#78716c';
  const stoneRight = b.level >= 3 ? '#64748b' : '#57534e';

  const hasNeighbor = (dx: number, dy: number) =>
    allPlaced.some((o) => o.type === 'tembok' && o.gx === b.gx + dx && o.gy === b.gy + dy);

  // Isometric wall pillar in tile center
  const w = 13;
  const d = 6.5;

  // Left shaded face
  ctx.fillStyle = stoneLeft;
  ctx.beginPath();
  ctx.moveTo(c.sx - w, c.sy);
  ctx.lineTo(c.sx, c.sy + d);
  ctx.lineTo(c.sx, c.sy + d - h);
  ctx.lineTo(c.sx - w, c.sy - h);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#292524';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Right shaded face
  ctx.fillStyle = stoneRight;
  ctx.beginPath();
  ctx.moveTo(c.sx, c.sy + d);
  ctx.lineTo(c.sx + w, c.sy);
  ctx.lineTo(c.sx + w, c.sy - h);
  ctx.lineTo(c.sx, c.sy + d - h);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Top battlement diamond
  ctx.fillStyle = stoneTop;
  ctx.beginPath();
  ctx.moveTo(c.sx, c.sy - d - h);
  ctx.lineTo(c.sx + w, c.sy - h);
  ctx.lineTo(c.sx, c.sy + d - h);
  ctx.lineTo(c.sx - w, c.sy - h);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Connecting timber/stone beam bridges toward adjacent wall segments
  ctx.strokeStyle = stoneTop;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  const links: [number, number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (const [dx, dy] of links) {
    if (hasNeighbor(dx, dy)) {
      const nb = gridToScreen(b.gx + 0.5 + dx * 0.45, b.gy + 0.5 + dy * 0.45);
      ctx.beginPath();
      ctx.moveTo(c.sx, c.sy - h * 0.55);
      ctx.lineTo(nb.sx, nb.sy - h * 0.55);
      ctx.stroke();
    }
  }
}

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
  const buildingSpritesRef = useRef<Partial<Record<VillageBuildingId, HTMLCanvasElement>>>({});

  const villageData = state.nodeVillages?.[nodeId];
  const placedBuildings = villageData?.placedBuildings ?? [];
  const tileRows = villageData?.tileRows;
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
  const [movingUid, setMovingUid] = useState<string | null>(null);
  const [hoverTile, setHoverTile] = useState<{ gx: number; gy: number } | null>(null);
  const [hoveredBuildingUid, setHoveredBuildingUid] = useState<string | null>(null);

  const [userZoom, setUserZoom] = useState(1);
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
    setToolMode('select');
    setMovingUid(null);
    setHoverTile(null);
    setHoveredBuildingUid(null);
    setUserZoom(1);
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
    movingUid,
    hoverTile,
    hoveredBuildingUid,
  });
  uiRef.current = { toolMode, buildType, selectedUid, movingUid, hoverTile, hoveredBuildingUid };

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
    keys.sort();
    return keys.join('|');
  }, [placedBuildings]);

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
    const sheet = new Image();
    sheet.src = '/assets/buildings-sheet.jpg';
    sheet.onload = () => {
      buildingSpritesRef.current = sliceAndChromaKeyBuildings(sheet);
    };
  }, []);

  useEffect(() => {
    let rafId = 0;

    const walkers = [
      { gx: 4, gy: 7, tx: 9, ty: 7, t: 0.2, speed: 0.14, shirt: '#fef08a' },
      { gx: 6, gy: 3, tx: 6, ty: 11, t: 0.65, speed: 0.11, shirt: '#93c5fd' },
      { gx: 3, gy: 5, tx: 10, ty: 9, t: 0.4, speed: 0.12, shirt: '#fca5a5' },
      { gx: 8, gy: 4, tx: 4, ty: 10, t: 0.85, speed: 0.13, shirt: '#86efac' },
    ];

    const birds = [
      { x: 180, y: 95, speed: 0.35, phase: 0 },
      { x: 162, y: 112, speed: 0.35, phase: 1.4 },
      { x: 640, y: 80, speed: 0.28, phase: 2.3 },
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
      const maxPanX = Math.max(0, (VILLAGE_VW * scale - rect.width) / 2);
      const maxPanY = Math.max(0, (VILLAGE_VH * scale - rect.height) / 2);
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
      const def = FACTIONS_BY_ID[s.playerFactionId];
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

      // 3. Placement / Move Ghost Footprint Preview (terrain-aware)
      if (ui.hoverTile && (ui.toolMode === 'build' || (ui.toolMode === 'move' && ui.movingUid))) {
        const movingObj =
          ui.toolMode === 'move'
            ? activePlaced.find((x) => x.uid === ui.movingUid)
            : undefined;
        const ghostType: VillageBuildingId = ui.toolMode === 'build' ? ui.buildType : movingObj?.type ?? 'tembok';
        const ghostSize: 1 | 2 =
          ui.toolMode === 'build' ? VILLAGE_BUILDING_META[ui.buildType].size : movingObj?.size ?? 1;
        const issue = getVillagePlacementIssue(
          activePlaced,
          ghostType,
          ui.hoverTile.gx,
          ui.hoverTile.gy,
          ghostSize,
          ui.toolMode === 'move' ? ui.movingUid ?? undefined : undefined,
          activeTileRows,
        );
        const canPlace = issue === null;
        traceIsoDiamond(ctx, ui.hoverTile.gx, ui.hoverTile.gy, ghostSize);
        ctx.fillStyle = canPlace ? 'rgba(34, 197, 94, 0.36)' : 'rgba(239, 68, 68, 0.46)';
        ctx.fill();
        ctx.strokeStyle = canPlace ? '#4ade80' : '#f87171';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        if (issue) {
          const gp = gridToScreen(ui.hoverTile.gx + ghostSize / 2, ui.hoverTile.gy + ghostSize / 2);
          ctx.save();
          ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
          const tw = ctx.measureText(issue).width;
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
          ctx.fillText(issue, gp.sx, gp.sy - 25);
          ctx.restore();
        }
      }

      // 4. WIB Day/Night ambient tint
      if (isNight) {
        ctx.fillStyle = 'rgba(10, 24, 48, 0.26)';
        ctx.fillRect(0, 0, VILLAGE_VW, VILLAGE_VH);
      } else if (s.hour >= 16 && s.hour < 19) {
        ctx.fillStyle = 'rgba(234, 88, 12, 0.08)';
        ctx.fillRect(0, 0, VILLAGE_VW, VILLAGE_VH);
      }

      // 6. Depth-sorted Isometric Buildings (Painter's Algorithm)
      const sorted = [...activePlaced].sort((a, b) => {
        if (a.type === 'jalan' && b.type !== 'jalan') return -1;
        if (b.type === 'jalan' && a.type !== 'jalan') return 1;
        return a.gx + a.gy + a.size - (b.gx + b.gy + b.size);
      });

      const bounce = Math.sin(now / 260) * 4;
      for (const b of sorted) {
        const isSel = ui.selectedUid === b.uid;
        const isHov = ui.hoveredBuildingUid === b.uid;
        const isBeingMoved = ui.movingUid === b.uid;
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

        if (b.type === 'jalan') {
          drawIsoRoadTile(ctx, b.gx, b.gy);
        } else if (b.type === 'tembok') {
          drawIsoWallSegment(ctx, b, activePlaced);
        } else {
          // Painted 2.5D Sprite Building centered on its 1x1 or 2x2 diamond
          const sprite = buildingSpritesRef.current[b.type];
          const cellCfg = SPRITE_CELLS[b.type];

          if (isNight) {
            const glow = ctx.createRadialGradient(center.sx, center.sy, 4, center.sx, center.sy, 54);
            glow.addColorStop(0, 'rgba(251, 191, 36, 0.34)');
            glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(center.sx, center.sy, 54, 0, Math.PI * 2);
            ctx.fill();
          }

          if (sprite && cellCfg) {
            // Subtle shadow under footprint
            ctx.fillStyle = 'rgba(8, 20, 14, 0.34)';
            ctx.beginPath();
            ctx.ellipse(center.sx + 2, center.sy + 4, 24 * b.size, 11 * b.size, 0, 0, Math.PI * 2);
            ctx.fill();

            const levelScale = 0.88 + (b.level - 1) * 0.06;
            const targetBox = cellCfg.baseDrawSize * levelScale;
            const aspect = sprite.width / Math.max(1, sprite.height);
            const drawW = aspect >= 1 ? targetBox : targetBox * aspect;
            const drawH = aspect >= 1 ? targetBox / aspect : targetBox;

            ctx.drawImage(
              sprite,
              center.sx - drawW / 2,
              center.sy + cellCfg.yOffset - drawH / 2,
              drawW,
              drawH,
            );

            if (b.type === 'pendopo' || b.type === 'barak') {
              const wave = Math.sin(now / 220) * 2.5;
              const fx = center.sx + 2;
              const fy = center.sy + cellCfg.yOffset - drawH * 0.45;
              ctx.fillStyle = def.color;
              ctx.beginPath();
              ctx.moveTo(fx, fy);
              ctx.lineTo(fx + 15, fy + 4 + wave);
              ctx.lineTo(fx, fy + 9);
              ctx.closePath();
              ctx.fill();
            }
          } else {
            ctx.font = '24px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(meta.icon, center.sx, center.sy);
          }

          // Label pill (always shown on Pendopo or selected/hovered)
          if (isSel || isHov || b.type === 'pendopo') {
            const label = `${meta.name.split(' ')[0]} Lv.${b.level}`;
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

          // Garrison count badge on Barak
          if (b.type === 'barak') {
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

          // Floating harvest bubble
          if (b.pendingHarvest >= 1 && meta.harvestResource) {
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
    const { vx, vy } = clientToVirtual(e.clientX, e.clientY);
    const { gx, gy } = screenToGrid(vx, vy);
    const inBounds = gx >= 0 && gy >= 0 && gx < VILLAGE_GRID_COLS && gy < VILLAGE_GRID_ROWS;
    setHoverTile(inBounds ? { gx, gy } : null);
    const hitB = inBounds ? findBuildingAtTile(gx, gy) : null;
    setHoveredBuildingUid(hitB ? hitB.uid : null);

    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 5) dragRef.current.moved = true;
    setPanOffset({ x: dragRef.current.panX + dx, y: dragRef.current.panY + dy });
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
        spawnFeedbackAtGrid(gx, gy, meta.size, `+ ${meta.name}`, '#86efac', true);
        if (res.uid) setSelectedUid(res.uid);
        // Stay in build mode for rapid walls & roads, otherwise return to select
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

    // Select mode
    const hitB = findBuildingAtTile(gx, gy);
    if (!hitB) return;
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
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    setUserZoom((z) => {
      const next = Math.max(1, Math.min(1.75, Math.round(z * factor * 100) / 100));
      if (next === 1) setPanOffset({ x: 0, y: 0 });
      return next;
    });
  };

  const totalPendingHarvest = Math.floor(
    placedBuildings.reduce((sum, b) => sum + b.pendingHarvest, 0),
  );
  const pendopoLevel =
    placedBuildings.find((b) => b.type === 'pendopo')?.level ?? 1;
  const selectedBuilding =
    placedBuildings.find((b) => b.uid === selectedUid) ?? null;
  const selectedMeta = selectedBuilding ? VILLAGE_BUILDING_META[selectedBuilding.type] : null;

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
                : hoveredBuildingUid
                  ? 'pointer'
                  : userZoom > 1
                    ? 'grab'
                    : 'default',
        }}
      />

      {/* Village Header Pill with CoC Layout Defense & Synergy Scores */}
      <div
        className="panel-surface"
        style={{
          position: 'absolute',
          top: 12,
          left: 14,
          padding: '8px 14px',
          borderRadius: 12,
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          zIndex: 18,
        }}
      >
        <span style={{ fontSize: 22 }}>{playerFactionDef.crest}</span>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--gold-bright)' }}>
              {villageDisplayName}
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
          <div style={{ fontSize: 11, color: 'var(--parchment-muted)' }}>
            Node: <strong style={{ color: '#e2e8f0' }}>{nodeDisplayName}</strong> • {playerFactionDef.name} • Jabatan:{' '}
            <strong style={{ color: '#86efac' }}>{state.playerVillage.role}</strong> • 🛡️ Base{' '}
            <strong style={{ color: '#93c5fd' }}>{layoutStats.baseDefenseScore}</strong> • ✨
            Sinergi <strong style={{ color: '#fde047' }}>+{layoutStats.adjacencyBonusPct}%</strong>
          </div>
        </div>
      </div>

      {/* Build Catalog Tray (visible in CoC Build mode) */}
      {toolMode === 'build' && (
        <div
          className="panel-surface"
          style={{
            position: 'absolute',
            bottom: 68,
            left: '50%',
            transform: 'translateX(-50%)',
            maxWidth: 'calc(100vw - 380px)',
            overflowX: 'auto',
            padding: '8px 10px',
            borderRadius: 12,
            display: 'flex',
            gap: 8,
            zIndex: 26,
          }}
        >
          {BUILD_CATALOG_ORDER.map((id) => {
            const meta = VILLAGE_BUILDING_META[id];
            const count = placedBuildings.filter((b) => b.type === id).length;
            const limit = meta.maxCount(pendopoLevel);
            const active = buildType === id;
            const costStr = Object.entries(meta.baseCost)
              .map(([k, v]) => `${v} ${k}`)
              .join(', ');
            return (
              <button
                key={id}
                disabled={count >= limit}
                onClick={() => setBuildType(id)}
                style={{
                  minWidth: 118,
                  padding: '6px 8px',
                  borderRadius: 9,
                  textAlign: 'left',
                  background: active ? 'rgba(212, 168, 83, 0.24)' : 'rgba(0,0,0,0.28)',
                  border: active ? '1px solid #fde047' : '1px solid rgba(255,255,255,0.12)',
                  color: 'var(--parchment)',
                  flexShrink: 0,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700 }}>
                  <span>
                    {meta.icon} {meta.name.split(' ')[0]}
                  </span>
                  <span style={{ fontSize: 10, color: count >= limit ? '#fca5a5' : '#86efac' }}>
                    {count}/{limit}
                  </span>
                </div>
                <div style={{ fontSize: 9.5, color: 'var(--parchment-muted)', marginTop: 2 }}>
                  {meta.size}×{meta.size} • {costStr}
                </div>
              </button>
            );
          })}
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

      {userZoom > 1 && (
        <button
          onClick={() => {
            setUserZoom(1);
            setPanOffset({ x: 0, y: 0 });
          }}
          className="btn-ghost"
          style={{
            position: 'absolute',
            bottom: 16,
            right: selectedBuilding ? 364 : 16,
            padding: '6px 10px',
            borderRadius: 8,
            fontSize: 11,
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            zIndex: 20,
          }}
        >
          <LocateFixed size={14} /> Reset Kamera
        </button>
      )}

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
                  {selectedBuilding.size}×{selectedBuilding.size} PETAK ({selectedBuilding.gx},{selectedBuilding.gy}) • LV.{selectedBuilding.level}/{selectedMeta.maxLevel}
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

            {/* Quick CoC Layout Controls (Move / Demolish) */}
            <div style={{ display: 'grid', gridTemplateColumns: selectedBuilding.type === 'pendopo' ? '1fr' : '1fr 1fr', gap: 8 }}>
              <button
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

            {/* Node Location Terrain Production Summary (shown on Pendopo) */}
            {selectedBuilding.type === 'pendopo' && targetNode && (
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
            )}

            {/* Upgrade Card */}
            {selectedBuilding.level < selectedMeta.maxLevel && (
              <div style={{ background: 'rgba(255,255,255,0.04)', padding: 12, borderRadius: 10, border: '1px solid rgba(212,168,83,0.2)' }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--gold-bright)', marginBottom: 4 }}>
                  Upgrade ke Lv.{selectedBuilding.level + 1}
                </div>
                <div style={{ fontSize: 11, color: 'var(--parchment-muted)', marginBottom: 8 }}>
                  Biaya:{' '}
                  {Object.entries(selectedMeta.baseCost)
                    .map(([k, v]) => {
                      const mult = 1 + selectedBuilding.level * 0.5;
                      const multShip =
                        selectedBuilding.type === 'pelabuhan' && k === 'kayu'
                          ? playerFactionDef.modifiers.shipCostMult
                          : 1;
                      return `${Math.round((v ?? 0) * mult * multShip)} ${k}`;
                    })
                    .join(', ')}
                </div>
                <button
                  onClick={() => {
                    spawnFeedbackAtGrid(
                      selectedBuilding.gx,
                      selectedBuilding.gy,
                      selectedBuilding.size,
                      `⬆ Lv.${selectedBuilding.level + 1}`,
                      '#86efac',
                      true,
                    );
                    onUpgradeBuilding(selectedBuilding.uid);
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
                  <ArrowUpCircle size={15} />
                  Upgrade (+25 Poin Kontribusi)
                </button>
              </div>
            )}

            {/* Special Panel for Pendopo */}
            {selectedBuilding.type === 'pendopo' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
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
            {selectedBuilding.type === 'pasar' && (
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
            {selectedBuilding.type === 'barak' && targetNode && (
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
    </div>
  );
};
