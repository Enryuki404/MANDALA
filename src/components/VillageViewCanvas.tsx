import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpCircle,
  Award,
  Coins,
  Crown,
  HandHeart,
  LocateFixed,
  PackageCheck,
  Shield,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { UNIT_COSTS, VILLAGE_BUILDING_META, totalTroops } from '../game/engine';
import { FACTIONS_BY_ID } from '../game/factions';
import { GameState, MarketTradeType, UnitType, VillageBuildingId } from '../game/types';

interface VillageViewCanvasProps {
  state: GameState;
  onUpgradeBuilding: (buildingId: VillageBuildingId) => void;
  onHarvestBuilding: (buildingId: VillageBuildingId) => void;
  onHarvestAll: () => void;
  onDonateSupply: () => void;
  onTradeMarket: (tradeType: MarketTradeType) => void;
  onRecruitHome: (unit: UnitType, amount: number) => void;
  onOpenMusyawarah: () => void;
}

const VILLAGE_VW = 1200;
const VILLAGE_VH = 675;

interface PlotPos {
  id: VillageBuildingId;
  x: number;
  y: number;
}

// Carefully aligned with the painted meadows, terraces, woods, and sandy cove in /assets/village-bg.jpg
const PLOTS: PlotPos[] = [
  { id: 'pendopo', x: 545, y: 210 },
  { id: 'benteng', x: 340, y: 170 },
  { id: 'barak', x: 375, y: 295 },
  { id: 'jati', x: 235, y: 340 },
  { id: 'pandai_besi', x: 505, y: 335 },
  { id: 'lumbung', x: 705, y: 290 },
  { id: 'sawah', x: 265, y: 495 },
  { id: 'pasar', x: 555, y: 445 },
  { id: 'pelabuhan', x: 735, y: 520 },
];

const UNIT_BUTTONS: { key: UnitType; label: string; batch: number }[] = [
  { key: 'infanteri', label: 'Infanteri (+10)', batch: 10 },
  { key: 'pemanah', label: 'Pemanah (+10)', batch: 10 },
  { key: 'kavaleri', label: 'Kavaleri (+5)', batch: 5 },
  { key: 'meriam', label: 'Meriam (+3)', batch: 3 },
  { key: 'armada', label: 'Kapal Jung (+5)', batch: 5 },
];

const SPRITE_CELLS: Record<
  VillageBuildingId,
  { sx: number; sy: number; sw: number; sh: number; baseDrawSize: number; yOffset: number }
> = {
  pendopo: { sx: 0.01, sy: 0.01, sw: 0.335, sh: 0.315, baseDrawSize: 132, yOffset: -8 },
  sawah: { sx: 0.355, sy: 0.01, sw: 0.315, sh: 0.315, baseDrawSize: 118, yOffset: -4 },
  lumbung: { sx: 0.68, sy: 0.01, sw: 0.315, sh: 0.315, baseDrawSize: 112, yOffset: -6 },
  jati: { sx: 0.01, sy: 0.33, sw: 0.335, sh: 0.315, baseDrawSize: 112, yOffset: -4 },
  pandai_besi: { sx: 0.355, sy: 0.325, sw: 0.315, sh: 0.32, baseDrawSize: 118, yOffset: -8 },
  pasar: { sx: 0.68, sy: 0.33, sw: 0.315, sh: 0.315, baseDrawSize: 114, yOffset: -4 },
  pelabuhan: { sx: 0.01, sy: 0.65, sw: 0.335, sh: 0.34, baseDrawSize: 132, yOffset: -6 },
  barak: { sx: 0.355, sy: 0.65, sw: 0.315, sh: 0.34, baseDrawSize: 118, yOffset: -4 },
  benteng: { sx: 0.68, sy: 0.65, sw: 0.315, sh: 0.34, baseDrawSize: 118, yOffset: -12 },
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

    // Flood-fill outer neutral white/near-white background without touching interior white sails/sacks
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

    // Soften 1px fringe bordering transparent background & compute tight bounds
    let minX = sw;
    let minY = sh;
    let maxX = 0;
    let maxY = 0;

    for (let y = 1; y < sh - 1; y++) {
      for (let x = 1; x < sw - 1; x++) {
        const idx = y * sw + x;
        const p = idx * 4;
        if (d[p + 3] === 0) continue;

        const r = d[p];
        const g = d[p + 1];
        const b = d[p + 2];
        const avg = (r + g + b) / 3;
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

function drawJogloRoof(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  baseColor: string,
  highlightColor: string,
  trimColor: string,
) {
  ctx.fillStyle = baseColor;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.lineTo(x - w * 0.22, y - h * 0.65);
  ctx.lineTo(x + w * 0.22, y - h * 0.65);
  ctx.lineTo(x + w / 2, y);
  ctx.closePath();
  ctx.fill();

  // Sunlit left slope highlight
  ctx.fillStyle = highlightColor;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.lineTo(x - w * 0.22, y - h * 0.65);
  ctx.lineTo(x, y - h * 0.65);
  ctx.lineTo(x - w * 0.05, y);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = trimColor;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(x - w / 2, y - 1, w, 2);

  // Upper steep pyramid cap
  ctx.fillStyle = baseColor;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.25, y - h * 0.65);
  ctx.lineTo(x, y - h - 6);
  ctx.lineTo(x + w * 0.25, y - h * 0.65);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = trimColor;
  ctx.stroke();
}

function drawNusantaraBuilding(
  ctx: CanvasRenderingContext2D,
  id: VillageBuildingId,
  x: number,
  y: number,
  level: number,
  factionColor: string,
  now: number,
  isNight: boolean,
) {
  // Ground ambient shadow
  ctx.fillStyle = 'rgba(8, 20, 14, 0.36)';
  ctx.beginPath();
  ctx.ellipse(x + 4, y + 20, 44 + level * 3, 18 + level * 1.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Warm torch/lantern glow at night or dusk
  if (level > 0 && isNight) {
    const glow = ctx.createRadialGradient(x, y, 4, x, y, 64);
    glow.addColorStop(0, 'rgba(251, 191, 36, 0.36)');
    glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 64, 0, Math.PI * 2);
    ctx.fill();
  }

  if (level === 0) {
    // Staked construction plot with blueprint & timber
    ctx.strokeStyle = '#d4a853';
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 28, y - 14, 56, 34);
    ctx.setLineDash([]);

    // Corner stakes
    ctx.fillStyle = '#78350f';
    for (const [sx, sy] of [
      [-28, -14],
      [28, -14],
      [-28, 20],
      [28, 20],
    ]) {
      ctx.fillRect(x + sx - 2, y + sy - 5, 4, 9);
    }
    ctx.fillStyle = '#fef3c7';
    ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('+ Bangun', x, y + 7);
    return;
  }

  const trim = level >= 4 ? '#fde047' : '#d4a853';
  const roofDark = level >= 3 ? '#9a3412' : '#7c2d12';
  const roofLight = level >= 3 ? '#c2410c' : '#9a3412';

  if (id === 'pendopo') {
    // Stone Umpak stepped plinth
    const pw = 66 + level * 6;
    ctx.fillStyle = '#64748b';
    ctx.fillRect(x - pw / 2, y + 10, pw, 12);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(x - pw / 2 + 6, y + 4, pw - 12, 8);

    // Carved teak pillars & warm lit interior
    ctx.fillStyle = isNight ? '#f59e0b' : '#451a03';
    ctx.fillRect(x - pw * 0.34, y - 16, pw * 0.68, 22);
    ctx.fillStyle = '#78350f';
    for (const px of [-0.36, -0.12, 0.12, 0.36]) {
      ctx.fillRect(x + pw * px - 2, y - 18, 4, 24);
    }

    drawJogloRoof(ctx, x, y - 15, pw + 16, 26 + level * 3, roofDark, roofLight, trim);

    // Royal pinnacle spire + waving faction banner
    ctx.fillStyle = '#fde047';
    ctx.fillRect(x - 2, y - 50 - level * 3, 4, 10);
    const wave = Math.sin(now / 220) * 3;
    ctx.fillStyle = factionColor;
    ctx.beginPath();
    ctx.moveTo(x + 2, y - 52 - level * 3);
    ctx.lineTo(x + 20, y - 47 - level * 3 + wave);
    ctx.lineTo(x + 2, y - 41 - level * 3);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'sawah') {
    // Water irrigation channels & bamboo waterwheel + thatched field hut
    ctx.fillStyle = '#57534e';
    ctx.fillRect(x - 36, y + 6, 72, 10);

    // Thatched gubuk sawah on stone stilts
    ctx.fillStyle = '#78350f';
    ctx.fillRect(x - 16, y - 12, 4, 20);
    ctx.fillRect(x + 12, y - 12, 4, 20);
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(x - 14, y - 10, 28, 12);
    ctx.fillStyle = '#a16207';
    ctx.beginPath();
    ctx.moveTo(x - 24, y - 8);
    ctx.lineTo(x, y - 26 - level * 2);
    ctx.lineTo(x + 24, y - 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = trim;
    ctx.stroke();

    // Spinning bamboo kincir air wheel
    ctx.save();
    ctx.translate(x + 26, y + 2);
    ctx.rotate(now / 650);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(-11, 0);
      ctx.lineTo(11, 0);
      ctx.stroke();
    }
    ctx.restore();
  } else if (id === 'lumbung') {
    // Traditional stilted flared Nusantara Lumbung granary
    const lw = 44 + level * 4;
    ctx.fillStyle = '#78350f';
    ctx.fillRect(x - lw * 0.35, y + 4, 5, 16);
    ctx.fillRect(x + lw * 0.35 - 5, y + 4, 5, 16);
    // Timber granary body
    ctx.fillStyle = '#b45309';
    ctx.fillRect(x - lw * 0.38, y - 12, lw * 0.76, 18);
    ctx.strokeStyle = '#451a03';
    ctx.strokeRect(x - lw * 0.38, y - 12, lw * 0.76, 18);

    // Iconic tall flared lumbung roof
    ctx.fillStyle = '#854d0e';
    ctx.beginPath();
    ctx.moveTo(x - lw * 0.52, y - 10);
    ctx.quadraticCurveTo(x - lw * 0.2, y - 26, x, y - 38 - level * 3);
    ctx.quadraticCurveTo(x + lw * 0.2, y - 26, x + lw * 0.52, y - 10);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = trim;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Rice sacks outside
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(x - 18, y + 16, 5, 0, Math.PI * 2);
    ctx.arc(x - 10, y + 17, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'jati') {
    // Timber sawmill shed & stacked teak logs
    ctx.fillStyle = '#78350f';
    ctx.fillRect(x - 28, y - 12, 34, 24);
    drawJogloRoof(ctx, x - 11, y - 10, 44, 18, '#713f12', '#a16207', trim);

    // Stacked teak logs with light ring ends
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 3 - row; col++) {
        const lx = x + 16 + col * 9 + row * 4;
        const ly = y + 12 - row * 8;
        ctx.fillStyle = '#7c2d12';
        ctx.fillRect(lx, ly - 4, 14, 7);
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(lx, ly, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (id === 'pandai_besi') {
    // Stone hearth forge + glowing embers + chimney + rising smoke
    ctx.fillStyle = '#475569';
    ctx.fillRect(x - 24, y - 10, 48, 24);
    ctx.fillStyle = '#334155';
    ctx.fillRect(x + 8, y - 28, 12, 22);
    drawJogloRoof(ctx, x - 4, y - 8, 52, 18, '#3f3f46', '#52525b', '#cbd5e1');

    // Glowing furnace arch
    const flicker = 0.7 + Math.sin(now / 90) * 0.25;
    ctx.fillStyle = `rgba(249, 115, 22, ${flicker})`;
    ctx.beginPath();
    ctx.arc(x - 8, y + 10, 8, Math.PI, 0);
    ctx.fill();

    // Smoke puffs
    for (let s = 0; s < 3; s++) {
      const t = ((now / 45 + s * 11) % 32);
      ctx.fillStyle = `rgba(226, 232, 240, ${Math.max(0, 0.45 - t / 70)})`;
      ctx.beginPath();
      ctx.arc(x + 14 + s * 2, y - 30 - t, 4 + t * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (id === 'pasar') {
    // Two colorful Nusantara spice market pavilions
    const stalls = [
      { dx: -16, dy: 2, awning: '#dc2626' },
      { dx: 16, dy: 6, awning: '#d97706' },
    ];
    for (const st of stalls) {
      ctx.fillStyle = '#78350f';
      ctx.fillRect(x + st.dx - 13, y + st.dy - 10, 26, 18);
      ctx.fillStyle = st.awning;
      ctx.beginPath();
      ctx.moveTo(x + st.dx - 17, y + st.dy - 8);
      ctx.lineTo(x + st.dx, y + st.dy - 22 - level * 1.5);
      ctx.lineTo(x + st.dx + 17, y + st.dy - 8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    // Spice baskets
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(x - 2, y + 16, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#16a34a';
    ctx.beginPath();
    ctx.arc(x + 6, y + 17, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'pelabuhan') {
    // Timber pier extending toward the turquoise bay + moored Pinisi/Jung sailboat
    ctx.fillStyle = '#78350f';
    ctx.fillRect(x - 24, y - 2, 64, 14);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(x - 24, y - 2, 64, 4);
    for (let px = -20; px <= 34; px += 18) {
      ctx.fillStyle = '#451a03';
      ctx.fillRect(x + px, y + 10, 4, 10);
    }
    // Harbor master warehouse on shore
    ctx.fillStyle = '#e7d5b5';
    ctx.fillRect(x - 32, y - 16, 26, 16);
    drawJogloRoof(ctx, x - 19, y - 15, 34, 15, roofDark, roofLight, trim);

    // Moored Nusantara sailboat gently bobbing
    const bob = Math.sin(now / 420) * 3.5;
    ctx.save();
    ctx.translate(x + 48, y + 16 + bob);
    ctx.fillStyle = '#5c2d12';
    ctx.beginPath();
    ctx.moveTo(-24, 0);
    ctx.lineTo(24, 0);
    ctx.lineTo(15, 10);
    ctx.lineTo(-15, 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = factionColor;
    ctx.beginPath();
    ctx.moveTo(-2, -32);
    ctx.lineTo(20, -4);
    ctx.lineTo(-2, -4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  } else if (id === 'barak') {
    // Training pavilion + palisade courtyard + faction shields
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 3;
    ctx.strokeRect(x - 30, y - 6, 60, 24);
    ctx.fillStyle = '#d6b88d';
    ctx.fillRect(x - 22, y - 14, 44, 20);
    drawJogloRoof(ctx, x, y - 13, 54, 22 + level * 2, '#991b1b', '#b91c1c', trim);
    // Shield emblem
    ctx.fillStyle = factionColor;
    ctx.beginPath();
    ctx.arc(x, y - 2, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  } else if (id === 'benteng') {
    // Stone & timber fortified watchtower with palisade wings
    ctx.fillStyle = '#64748b';
    ctx.fillRect(x - 34, y + 2, 68, 16);
    ctx.fillStyle = level >= 3 ? '#94a3b8' : '#78716c';
    ctx.fillRect(x - 16, y - 24 - level * 2, 32, 36 + level * 2);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x - 16, y - 24 - level * 2, 32, 36 + level * 2);

    // Watchtower timber roof
    drawJogloRoof(ctx, x, y - 23 - level * 2, 42, 18, roofDark, roofLight, trim);

    // Brazier flame on tower
    const fGlow = 0.75 + Math.sin(now / 110) * 0.25;
    ctx.fillStyle = `rgba(251, 146, 60, ${fGlow})`;
    ctx.beginPath();
    ctx.arc(x + 22, y - 2, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

export const VillageViewCanvas: React.FC<VillageViewCanvasProps> = ({
  state,
  onUpgradeBuilding,
  onHarvestBuilding,
  onHarvestAll,
  onDonateSupply,
  onTradeMarket,
  onRecruitHome,
  onOpenMusyawarah,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImgRef = useRef<HTMLImageElement | null>(null);
  const bgLoadedRef = useRef<boolean>(false);
  const buildingSpritesRef = useRef<Partial<Record<VillageBuildingId, HTMLCanvasElement>>>({});

  const [selectedBuildingId, setSelectedBuildingId] = useState<VillageBuildingId | null>('pendopo');
  const [hoveredId, setHoveredId] = useState<VillageBuildingId | null>(null);
  const [userZoom, setUserZoom] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });

  const zoomRef = useRef(userZoom);
  zoomRef.current = userZoom;
  const panRef = useRef(panOffset);
  panRef.current = panOffset;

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

  const spawnFeedbackAt = (plotId: VillageBuildingId, text: string, color = '#fef08a', withSparkles = false) => {
    const plot = PLOTS.find((p) => p.id === plotId);
    if (!plot) return;
    const now = performance.now();
    floatPopupsRef.current.push({ x: plot.x, y: plot.y - 32, text, color, born: now });
    if (withSparkles) {
      for (let i = 0; i < 16; i++) {
        const ang = (Math.PI * 2 * i) / 16 + Math.random() * 0.3;
        const spd = 0.5 + Math.random() * 1.4;
        sparklesRef.current.push({
          x: plot.x,
          y: plot.y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 0.6,
          born: now,
          size: 2.5 + Math.random() * 2.5,
        });
      }
    }
  };

  const stateRef = useRef(state);
  stateRef.current = state;
  const selRef = useRef(selectedBuildingId);
  selRef.current = selectedBuildingId;
  const hovRef = useRef(hoveredId);
  hovRef.current = hoveredId;

  const transformRef = useRef({ scale: 1, offsetX: 0, offsetY: 0 });

  // Preload painterly Nusantara terrain & 2.5D building sprites
  useEffect(() => {
    const bg = new Image();
    bg.src = '/assets/village-bg.jpg';
    bg.onload = () => {
      bgImgRef.current = bg;
      bgLoadedRef.current = true;
    };

    const sheet = new Image();
    sheet.src = '/assets/buildings-sheet.jpg';
    sheet.onload = () => {
      buildingSpritesRef.current = sliceAndChromaKeyBuildings(sheet);
    };
  }, []);

  useEffect(() => {
    let rafId = 0;

    // Animated tiny villagers walking along footpaths between plots
    const walkers = [
      { from: 0, to: 7, t: 0.2, speed: 0.14, shirt: '#fef08a' },
      { from: 6, to: 5, t: 0.65, speed: 0.11, shirt: '#93c5fd' },
      { from: 3, to: 4, t: 0.4, speed: 0.12, shirt: '#fca5a5' },
      { from: 7, to: 8, t: 0.85, speed: 0.13, shirt: '#86efac' },
      { from: 0, to: 2, t: 0.1, speed: 0.16, shirt: '#fdba74' },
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

      // Full-bleed cover scaling + user zoom & clamped pan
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
      const def = FACTIONS_BY_ID[s.playerFactionId];
      const homeDisaster = s.activeDisasters.find((d) => d.nodeId === s.playerVillage.homeNodeId);
      const isNight = s.hour >= 19 || s.hour < 6;

      ctx.save();
      ctx.scale(dpr, dpr);

      ctx.translate(offsetX, offsetY);
      ctx.scale(scale, scale);

      // 1. Paint lush Nusantara terrain backdrop (image or graceful emerald fallback)
      if (bgLoadedRef.current && bgImgRef.current) {
        ctx.drawImage(bgImgRef.current, 0, 0, VILLAGE_VW, VILLAGE_VH);
      } else {
        const groundGrad = ctx.createLinearGradient(0, 0, VILLAGE_VW, VILLAGE_VH);
        groundGrad.addColorStop(0, '#1d5c40');
        groundGrad.addColorStop(1, '#256c47');
        ctx.fillStyle = groundGrad;
        ctx.fillRect(0, 0, VILLAGE_VW, VILLAGE_VH);
      }

      // 2. Subtle animated river & cove wave sparkles
      ctx.save();
      for (let i = 0; i < 6; i++) {
        const phase = (now / 900 + i * 0.7) % 1;
        const wx = 820 + i * 38;
        const wy = 510 + (i % 3) * 36;
        ctx.strokeStyle = `rgba(224, 242, 254, ${0.42 * (1 - phase)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(wx, wy, 6 + phase * 14, 0.2, Math.PI - 0.2);
        ctx.stroke();
      }
      ctx.restore();

      // 3. Animated villagers walking along village footpaths
      for (const w of walkers) {
        w.t = (w.t + 0.0022 * w.speed * 10) % 1;
        const pa = PLOTS[w.from];
        const pb = PLOTS[w.to];
        const ping = w.t <= 0.5 ? w.t * 2 : (1 - w.t) * 2;
        const vx = pa.x + (pb.x - pa.x) * ping;
        const vy = pa.y + 18 + (pb.y - pa.y) * ping;

        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(vx, vy + 5, 4, 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = w.shirt;
        ctx.beginPath();
        ctx.arc(vx, vy, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(vx, vy - 4.2, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4. WIB Day/Night ambient tint (applied gently BEFORE bright UI bubbles/badges)
      if (isNight) {
        ctx.fillStyle = 'rgba(10, 24, 48, 0.28)';
        ctx.fillRect(0, 0, VILLAGE_VW, VILLAGE_VH);
      } else if (s.hour >= 16 && s.hour < 19) {
        ctx.fillStyle = 'rgba(234, 88, 12, 0.09)';
        ctx.fillRect(0, 0, VILLAGE_VW, VILLAGE_VH);
      }

      // 5. Render the 9 Village Building Plots in Realistic 2.5D Isometric Architecture
      const bounce = Math.sin(now / 260) * 4;
      for (const plot of PLOTS) {
        const bState = s.playerVillage.buildings[plot.id];
        const meta = VILLAGE_BUILDING_META[plot.id];
        const lvl = bState.level;
        const isSel = selRef.current === plot.id;
        const isHov = hovRef.current === plot.id;

        ctx.save();

        // Subtle selection/hover ring beneath building
        if (isSel || isHov) {
          ctx.beginPath();
          ctx.ellipse(plot.x, plot.y + 18, 52, 24, 0, 0, Math.PI * 2);
          ctx.strokeStyle = isSel ? '#fde047' : 'rgba(253, 224, 71, 0.7)';
          ctx.lineWidth = isSel ? 3 : 2;
          ctx.stroke();
          ctx.fillStyle = 'rgba(253, 224, 71, 0.12)';
          ctx.fill();
        }

        const sprite = buildingSpritesRef.current[plot.id];
        if (lvl > 0 && sprite) {
          // Ground contact shadow + optional night lantern halo + crisp painted 2.5D sprite
          ctx.fillStyle = 'rgba(8, 20, 14, 0.36)';
          ctx.beginPath();
          ctx.ellipse(plot.x + 3, plot.y + 20, 44 + lvl * 3, 17 + lvl * 1.4, 0, 0, Math.PI * 2);
          ctx.fill();

          if (isNight) {
            const glow = ctx.createRadialGradient(plot.x, plot.y, 4, plot.x, plot.y, 64);
            glow.addColorStop(0, 'rgba(251, 191, 36, 0.34)');
            glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(plot.x, plot.y, 64, 0, Math.PI * 2);
            ctx.fill();
          }

          const cellCfg = SPRITE_CELLS[plot.id];
          const levelScale = 0.84 + (lvl - 1) * 0.07;
          const targetBox = cellCfg.baseDrawSize * levelScale;
          const aspect = sprite.width / Math.max(1, sprite.height);
          const drawW = aspect >= 1 ? targetBox : targetBox * aspect;
          const drawH = aspect >= 1 ? targetBox / aspect : targetBox;

          ctx.drawImage(
            sprite,
            plot.x - drawW / 2,
            plot.y + cellCfg.yOffset - drawH / 2,
            drawW,
            drawH,
          );

          // Royal faction flag waving atop Pendopo & Barak
          if (plot.id === 'pendopo' || plot.id === 'barak') {
            const wave = Math.sin(now / 220) * 2.5;
            const fx = plot.x + 2;
            const fy = plot.y + cellCfg.yOffset - drawH * 0.45;
            ctx.fillStyle = def.color;
            ctx.beginPath();
            ctx.moveTo(fx, fy);
            ctx.lineTo(fx + 16, fy + 4 + wave);
            ctx.lineTo(fx, fy + 9);
            ctx.closePath();
            ctx.fill();
          }
        } else {
          drawNusantaraBuilding(ctx, plot.id, plot.x, plot.y, lvl, def.color, now, isNight);
        }

        // Clean Rounded Label Pill below plot
        const label = `${meta.name.split(' ')[0]} Lv.${lvl}`;
        ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = 'rgba(8, 25, 21, 0.88)';
        ctx.beginPath();
        ctx.roundRect(plot.x - tw / 2 - 8, plot.y + 28, tw + 16, 18, 99);
        ctx.fill();
        ctx.strokeStyle = isSel ? '#fde047' : lvl > 0 ? 'rgba(212, 168, 83, 0.55)' : 'rgba(255,255,255,0.25)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = lvl > 0 ? '#fef3c7' : '#cbd5e1';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, plot.x, plot.y + 37);

        // Floating Harvest Bubble when ready
        if (bState.pendingHarvest >= 1 && meta.harvestResource) {
          const amt = Math.floor(bState.pendingHarvest);
          const bx = plot.x;
          const by = plot.y - 44 + bounce;
          ctx.save();
          ctx.shadowColor = 'rgba(0,0,0,0.4)';
          ctx.shadowBlur = 8;
          ctx.fillStyle = '#fef3c7';
          ctx.strokeStyle = '#b45309';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(bx - 30, by - 13, 60, 24, 12);
          ctx.fill();
          ctx.stroke();
          ctx.restore();

          ctx.fillStyle = '#451a03';
          ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`${meta.icon} +${amt}`, bx, by - 1);
        }

        // Garrison count badge on Barak Laskar
        if (plot.id === 'barak' && lvl > 0) {
          const home = s.nodes[s.playerVillage.homeNodeId];
          if (home) {
            const troopsCount = totalTroops(home.garrison);
            ctx.fillStyle = 'rgba(153, 27, 27, 0.92)';
            ctx.beginPath();
            ctx.roundRect(plot.x - 28, plot.y - 44, 56, 17, 99);
            ctx.fill();
            ctx.strokeStyle = '#fde68a';
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.fillStyle = '#fff';
            ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`⚔ ${troopsCount}`, plot.x, plot.y - 35.5);
          }
        }

        ctx.restore();
      }

      // 5b. Golden Sparkle Particles & Floating Feedback Text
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

      // 6. Flying tropical birds & soft sunlight vignette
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

      // Disaster atmospheric tint over village if home node hit
      if (homeDisaster) {
        ctx.fillStyle = 'rgba(234, 88, 12, 0.16)';
        ctx.fillRect(0, 0, VILLAGE_VW, VILLAGE_VH);
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const hitTestPlot = (clientX: number, clientY: number): PlotPos | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const { scale, offsetX, offsetY } = transformRef.current;
    const vx = (clientX - rect.left - offsetX) / scale;
    const vy = (clientY - rect.top - offsetY) / scale;

    for (const p of PLOTS) {
      if (Math.hypot(p.x - vx, p.y - vy) <= 56) return p;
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
    const hit = hitTestPlot(e.clientX, e.clientY);
    setHoveredId(hit ? hit.id : null);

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

    const hit = hitTestPlot(e.clientX, e.clientY);
    if (!hit) return;
    const bState = state.playerVillage.buildings[hit.id];
    const meta = VILLAGE_BUILDING_META[hit.id];
    if (bState && bState.pendingHarvest >= 1 && meta.harvestResource) {
      spawnFeedbackAt(hit.id, `+${Math.floor(bState.pendingHarvest)} ${meta.icon}`, '#fde047', true);
      onHarvestBuilding(hit.id);
    }
    setSelectedBuildingId(hit.id);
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
    Object.values(state.playerVillage.buildings).reduce((sum, b) => sum + b.pendingHarvest, 0),
  );
  const selectedMeta = selectedBuildingId ? VILLAGE_BUILDING_META[selectedBuildingId] : null;
  const selectedState = selectedBuildingId ? state.playerVillage.buildings[selectedBuildingId] : null;
  const playerFactionDef = FACTIONS_BY_ID[state.playerFactionId];
  const playerFactionState = state.factions[state.playerFactionId];
  const homeNode = state.nodes[state.playerVillage.homeNodeId];
  const homeDisaster = state.activeDisasters.find((d) => d.nodeId === state.playerVillage.homeNodeId);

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
      style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', userSelect: 'none' }}
    >
      <canvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onWheel={handleWheel}
        onMouseLeave={() => {
          dragRef.current.active = false;
          setHoveredId(null);
        }}
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          cursor: hoveredId ? 'pointer' : userZoom > 1 ? 'grab' : 'default',
        }}
      />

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
            right: selectedBuildingId ? 364 : 16,
            padding: '6px 10px',
            borderRadius: 8,
            fontSize: 11,
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            zIndex: 20,
          }}
        >
          <LocateFixed size={14} /> Reset Kamera ({Math.round(userZoom * 100)}%)
        </button>
      )}

      {/* Village Header Pill (Top-Left) */}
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
          <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--gold-bright)' }}>
            {state.playerVillage.name}
          </div>
          <div style={{ fontSize: 11, color: 'var(--parchment-muted)' }}>
            Anggota Fraksi <strong>{playerFactionDef.name}</strong> • Jabatan:{' '}
            <strong style={{ color: '#86efac' }}>{state.playerVillage.role}</strong>
          </div>
        </div>
      </div>

      {/* Harvest All Button (Bottom-Center) */}
      {totalPendingHarvest >= 5 && (
        <button
          onClick={() => {
            for (const p of PLOTS) {
              const bs = state.playerVillage.buildings[p.id];
              const m = VILLAGE_BUILDING_META[p.id];
              if (bs.pendingHarvest >= 1 && m.harvestResource) {
                spawnFeedbackAt(p.id, `+${Math.floor(bs.pendingHarvest)} ${m.icon}`, '#fde047', true);
              }
            }
            onHarvestAll();
          }}
          className="btn-gold pulse-gold"
          style={{
            position: 'absolute',
            bottom: 18,
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '10px 20px',
            borderRadius: 999,
            fontSize: 13,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
            zIndex: 20,
          }}
        >
          <Sparkles size={16} />
          Panen Semua Hasil Desa (+{totalPendingHarvest})
        </button>
      )}

      {/* Disaster Banner in Village View */}
      {homeDisaster && (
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
          🌋 <strong>{homeDisaster.name}</strong> sedang melanda wilayah fraksimu! Buka Peta Nusantara untuk kirim Bantuan Darurat.
        </div>
      )}

      {/* Selected Building Inspector Drawer */}
      {selectedBuildingId && selectedMeta && selectedState && (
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
                  BANGUNAN DESA • LV.{selectedState.level}/{selectedMeta.maxLevel}
                </div>
                <h3 className="font-display" style={{ margin: 0, fontSize: 17, color: 'var(--gold-bright)' }}>
                  {selectedMeta.name}
                </h3>
              </div>
            </div>
            <button onClick={() => setSelectedBuildingId(null)} className="btn-ghost" style={{ padding: 5, borderRadius: 7 }}>
              <X size={15} />
            </button>
          </div>

          <div style={{ padding: 14, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--parchment)', lineHeight: 1.5 }}>
              {selectedMeta.description}
            </p>

            {/* Production & Harvest Info */}
            {selectedMeta.harvestResource && (
              <div
                style={{
                  background: 'rgba(0,0,0,0.24)',
                  padding: 10,
                  borderRadius: 10,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <div style={{ fontSize: 11, color: 'var(--parchment-muted)' }}>
                    Siap Dipanen ({selectedMeta.harvestResource.toUpperCase()})
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: '#fde68a' }}>
                    {Math.floor(selectedState.pendingHarvest)}{' '}
                    <span style={{ fontSize: 11, color: '#86efac' }}>
                      (+{selectedState.level * selectedMeta.harvestPerHourPerLevel}/jam)
                    </span>
                  </div>
                </div>
                <button
                  disabled={selectedState.pendingHarvest < 1}
                  onClick={() => onHarvestBuilding(selectedBuildingId)}
                  className="btn-gold"
                  style={{ padding: '6px 12px', borderRadius: 8, fontSize: 12 }}
                >
                  Panen
                </button>
              </div>
            )}

            {/* Upgrade Card */}
            <div style={{ background: 'rgba(255,255,255,0.04)', padding: 12, borderRadius: 10, border: '1px solid rgba(212,168,83,0.2)' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--gold-bright)', marginBottom: 4 }}>
                {selectedState.level === 0
                  ? 'Bangun Sekarang (Lv.1)'
                  : selectedState.level >= selectedMeta.maxLevel
                    ? 'Bangunan Sudah Maksimal'
                    : `Upgrade ke Lv.${selectedState.level + 1}`}
              </div>
              {selectedState.level < selectedMeta.maxLevel && (
                <>
                  <div style={{ fontSize: 11, color: 'var(--parchment-muted)', marginBottom: 8 }}>
                    Biaya:{' '}
                    {Object.entries(selectedMeta.baseCost)
                      .map(([k, v]) => {
                        const mult = 1 + selectedState.level * 0.5;
                        const multShip =
                          selectedBuildingId === 'pelabuhan' && k === 'kayu'
                            ? playerFactionDef.modifiers.shipCostMult
                            : 1;
                        return `${Math.round((v ?? 0) * mult * multShip)} ${k}`;
                      })
                      .join(', ')}
                  </div>
                  <button
                    onClick={() => {
                      spawnFeedbackAt(selectedBuildingId, `⬆ ${selectedMeta.name} Lv.${selectedState.level + 1}`, '#86efac', true);
                      onUpgradeBuilding(selectedBuildingId);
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
                    {selectedState.level === 0 ? 'Dirikan Bangunan' : 'Upgrade (+25 Poin Kontribusi)'}
                  </button>
                </>
              )}
            </div>

            {/* Special Panel for Pendopo: Faction Membership & Contribution Rank */}
            {selectedBuildingId === 'pendopo' && (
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
                      spawnFeedbackAt('pendopo', '+65 Poin Kontribusi!', '#86efac', true);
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

            {/* Special Panel for Pasar Desa: Direct Resource Market Trading */}
            {selectedBuildingId === 'pasar' && selectedState.level >= 1 && (
              <div style={{ background: 'rgba(212, 168, 83, 0.1)', border: '1px solid var(--border-gold)', borderRadius: 10, padding: 12 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--gold-bright)', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Coins size={14} /> Perdagangan Pasar Nusantara (Lv.{selectedState.level})
                </div>
                <div style={{ display: 'grid', gap: 6 }}>
                  <button
                    onClick={() => {
                      spawnFeedbackAt('pasar', `+${75 + (selectedState.level - 1) * 10} 🪙`, '#fde047', true);
                      onTradeMarket('sell_rempah');
                    }}
                    className="btn-gold"
                    style={{ padding: '7px 10px', borderRadius: 7, fontSize: 11, textAlign: 'left' }}
                  >
                    🌿 Jual 30 Rempah → +{75 + (selectedState.level - 1) * 10} Emas
                  </button>
                  <button
                    onClick={() => {
                      spawnFeedbackAt('pasar', `+${120 + (selectedState.level - 1) * 15} 🌾`, '#86efac', false);
                      onTradeMarket('buy_beras');
                    }}
                    className="btn-ghost"
                    style={{ padding: '7px 10px', borderRadius: 7, fontSize: 11, textAlign: 'left' }}
                  >
                    🪙 Tukar 50 Emas → +{120 + (selectedState.level - 1) * 15} Beras
                  </button>
                  <button
                    onClick={() => {
                      spawnFeedbackAt('pasar', `+${100 + (selectedState.level - 1) * 15} 🪵`, '#fcd34d', false);
                      onTradeMarket('buy_kayu');
                    }}
                    className="btn-ghost"
                    style={{ padding: '7px 10px', borderRadius: 7, fontSize: 11, textAlign: 'left' }}
                  >
                    🪙 Tukar 50 Emas → +{100 + (selectedState.level - 1) * 15} Kayu Jati
                  </button>
                </div>
              </div>
            )}

            {/* Special Panel for Barak: Direct Troop Training */}
            {selectedBuildingId === 'barak' && homeNode && (
              <div style={{ background: 'rgba(0,0,0,0.24)', borderRadius: 10, padding: 12 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--gold)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Shield size={14} /> Garnisun Siap Tempur ({totalTroops(homeNode.garrison)} org)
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
