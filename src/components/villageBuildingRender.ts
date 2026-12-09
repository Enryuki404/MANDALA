import { getVillageTileType, isVillageTileAdjacentToWater } from '../game/terrain';
import { PlacedVillageBuilding } from '../game/types';

export type VillageBuildingRenderInput = Pick<
  PlacedVillageBuilding,
  'type' | 'gx' | 'gy' | 'size' | 'level'
>;

export interface DrawVillageBuildingOptions {
  tileRows?: readonly string[];
  gridCols?: number;
  gridRows?: number;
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
  gridCols = 14,
  gridRows = 14,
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
    options?.gridCols ?? 14,
    options?.gridRows ?? 14,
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
// 10. TEMBOK: Low brick wall along tile's long axis, crenellated top, NO roof
// =========================================================================
function drawTembok(iso: IsoHelper) {
  const { halfW, halfH, hs, poly } = iso;
  iso.shadow(0.86, 0.42, 2.0);

  // Coordinates along tile's horizontal long axis (s in [-1, 1] -> x) and short axis (t in [-1, 1] -> y)
  const origin = iso.pt(0, 0, 0);
  const wPt = (s: number, t: number, z = 0): Pt => ({
    x: origin.x + s * halfW,
    y: origin.y + t * halfH - z,
  });

  const zWall = 9.5 * hs;
  const sL = -0.88;
  const sR = 0.88;
  const tBack = -0.24;
  const tFrontSide = 0.20;
  const tFrontMid = 0.30;

  // Left-front wall facet (darker Majapahit terracotta brick)
  poly(
    [wPt(sL, 0, 0), wPt(0, tFrontMid, 0), wPt(0, tFrontMid, zWall), wPt(sL, 0, zWall)],
    PALETTE.terraDark,
    OUTLINE,
    1.0,
  );
  // Right-front wall facet (lighter Majapahit terracotta brick)
  poly(
    [wPt(0, tFrontMid, 0), wPt(sR, 0, 0), wPt(sR, 0, zWall), wPt(0, tFrontMid, zWall)],
    PALETTE.terraLight,
    OUTLINE,
    1.0,
  );
  // Flat walkway top (no roof)
  poly(
    [
      wPt(sL, 0, zWall),
      wPt(-0.62, tBack, zWall),
      wPt(0.62, tBack, zWall),
      wPt(sR, 0, zWall),
      wPt(0.62, tFrontSide, zWall),
      wPt(0, tFrontMid, zWall),
      wPt(-0.62, tFrontSide, zWall),
    ],
    PALETTE.terraBright,
    OUTLINE,
    0.95,
  );

  // Subtle horizontal brick course line on front facets
  poly(
    [
      wPt(sL * 0.94, 0.02, zWall * 0.45),
      wPt(0, tFrontMid, zWall * 0.45),
      wPt(0, tFrontMid, zWall * 0.56),
      wPt(sL * 0.94, 0.02, zWall * 0.56),
    ],
    '#6e2214',
    null,
  );
  poly(
    [
      wPt(0, tFrontMid, zWall * 0.45),
      wPt(sR * 0.94, 0.02, zWall * 0.45),
      wPt(sR * 0.94, 0.02, zWall * 0.56),
      wPt(0, tFrontMid, zWall * 0.56),
    ],
    PALETTE.terraMid,
    null,
  );

  // Crenellations / merlons (gerigi) along the top edge
  const merlonH = 3.4;
  const slots: [number, number][] = [
    [-0.80, -0.50],
    [-0.32, -0.04],
    [0.04, 0.32],
    [0.50, 0.80],
  ];
  for (const [a, b] of slots) {
    const isRight = (a + b) / 2 >= 0;
    const tFrontA = tFrontMid * (1 - Math.abs(a) * 0.65);
    const tFrontB = tFrontMid * (1 - Math.abs(b) * 0.65);
    const tBackM = tBack * 0.45;
    // Front face of merlon
    poly(
      [
        wPt(a, tFrontA, zWall),
        wPt(b, tFrontB, zWall),
        wPt(b, tFrontB, zWall + merlonH),
        wPt(a, tFrontA, zWall + merlonH),
      ],
      isRight ? PALETTE.terraLight : PALETTE.terraDark,
      OUTLINE,
      0.85,
    );
    // Top face of merlon
    poly(
      [
        wPt(a, tBackM, zWall + merlonH),
        wPt(b, tBackM, zWall + merlonH),
        wPt(b, tFrontB, zWall + merlonH),
        wPt(a, tFrontA, zWall + merlonH),
      ],
      PALETTE.terraBright,
      OUTLINE,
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
  const iso = createIsoHelper(
    ctx,
    centerX,
    centerY,
    tileW,
    tileH,
    building.size,
    building.level,
  );

  ctx.save();
  switch (building.type) {
    case 'pendopo':
      drawPendopo(ctx, iso);
      break;
    case 'sawah':
      drawSawah(ctx, iso, building.level);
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
      drawTembok(iso);
      break;
    case 'jalan':
      drawJalan(iso);
      break;
  }
  ctx.restore();
}
