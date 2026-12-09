import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, ChevronRight, Crosshair, Flag, Globe, Layers, LocateFixed, X, ZoomIn, ZoomOut } from 'lucide-react';
import {
  CONVOY_TROOPS,
  RoutePlan,
  computeSendComposition,
  findShortestPath,
  isRoutePlan,
  planRoute,
  totalTroops,
} from '../game/engine';
import { FACTIONS_BY_ID } from '../game/factions';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../game/mapData';
import {
  RESOURCE_ICON,
  RIVER_INFO,
  TERRAIN_DEFS,
  TERRAIN_ORDER,
  getSeason,
  seasonLabel,
} from '../game/terrain';
import {
  BuildingType,
  DisasterType,
  GameState,
  IslandRegion,
  MapNode,
  ResourceType,
  SupplyStatus,
} from '../game/types';

export type MapLayerState =
  | { mode: 'nusantara'; factionId: null }
  | { mode: 'fraksi'; factionId: string };

const MIN_ZOOM = 0.42;
const MAX_ZOOM = 3.0;
const LAYER2_ENTER_ZOOM = 1.25;
const LAYER2_EXIT_ZOOM = 0.95;
const LAYER2_FIT_MIN_ZOOM = 1.1;
const LAYER2_FIT_MAX_ZOOM = 2.2;
const LAYER2_ENTER_MAX_DIST = 220;
const LAYER2_DIM_ALPHA = 0.22;
const LAYER_TRANSITION_MS = 600;
const LABEL_ZOOM_IMPORTANT = 0.9;
const LABEL_ZOOM_ALL = 1.6;

interface WorldMapCanvasProps {
  state: GameState;
  selectedNodeId: string | null;
  dispatchMode: 'none' | 'army' | 'convoy';
  dispatchRatio?: number;
  showSupplyOverlay: boolean;
  placementMode?: boolean;
  eligibleNodeIds?: Set<string>;
  placementFocusRegion?: IslandRegion | null;
  focusTerritoryTrigger?: number;
  mapLayer?: MapLayerState;
  onMapLayerChange?: (layer: MapLayerState) => void;
  focusFactionRequest?: { factionId: string; seq: number } | null;
  exitToNusantaraTrigger?: number;
  returnCityFocus?: { nodeId: string; factionId: string; seq: number } | null;
  onSelectNode: (nodeId: string) => void;
  onEnterCity: (nodeId: string) => void;
  onDispatchTarget: (targetNodeId: string) => void;
  onCancelDispatch: () => void;
}

const SUPPLY_COLORS: Record<SupplyStatus, string> = {
  aman: '#22c55e',
  terancam: '#eab308',
  terputus: '#ef4444',
};

const NODE_TYPE_GLYPH: Record<string, string> = {
  ibukota: '★',
  pelabuhan: '⚓',
  lumbung: '🌾',
  hutan: '🌲',
  tambang: '⛏',
  garam: '🧂',
  rempah: '🌿',
  pasar: '⚖',
};

const DISASTER_ICON: Record<DisasterType, string> = {
  gunung_meletus: '🌋',
  gempa_bumi: '💢',
  tsunami: '🌊',
  badai_laut: '⛈️',
  kemarau_panjang: '☀️',
  kebakaran_rumput: '🔥',
  banjir_sungai: '🌧️',
};

const BUILDING_SUMMARY_ICON: Record<BuildingType, string> = {
  benteng: '🏰',
  pelabuhan: '⚓',
  barak: '⚔',
  lumbung: '🏛',
  sawah: '🌾',
};

const BUILDING_PRIORITY: BuildingType[] = ['benteng', 'pelabuhan', 'barak', 'lumbung', 'sawah'];

function getPrimaryBuildingSummary(node: MapNode): { icon: string; level: number } {
  const b = node.buildings;
  let bestKey: BuildingType = 'sawah';
  let bestLevel = -1;
  const specialty: BuildingType | null =
    node.type === 'pelabuhan' ? 'pelabuhan' : node.type === 'lumbung' ? 'lumbung' : null;

  for (const key of BUILDING_PRIORITY) {
    const lvl = b[key] ?? 0;
    if (lvl > bestLevel || (lvl === bestLevel && key === specialty && lvl > 0)) {
      bestLevel = lvl;
      bestKey = key;
    }
  }

  return {
    icon: BUILDING_SUMMARY_ICON[bestKey],
    level: Math.max(0, bestLevel),
  };
}

const OVERLAY_CELL = 6;

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function chaikinClosed(pts: [number, number][], iterations: number): [number, number][] {
  let curr = pts;
  for (let it = 0; it < iterations; it++) {
    const n = curr.length;
    if (n < 3) break;
    const next: [number, number][] = new Array(n * 2);
    for (let i = 0; i < n; i++) {
      const p0 = curr[i];
      const p1 = curr[(i + 1) % n];
      next[i * 2] = [0.75 * p0[0] + 0.25 * p1[0], 0.75 * p0[1] + 0.25 * p1[1]];
      next[i * 2 + 1] = [0.25 * p0[0] + 0.75 * p1[0], 0.25 * p0[1] + 0.75 * p1[1]];
    }
    curr = next;
  }
  return curr;
}

function traceFactionBoundaryLoops(
  cellFaction: Int16Array,
  gw: number,
  gh: number,
  factionCount: number,
): [number, number][][][] {
  const stride = gw + 1;
  // Direction encoding: 0 = E (+1,0), 1 = S (0,+1), 2 = W (-1,0), 3 = N (0,-1)
  const dirOffsets = [1, stride, -1, -stride];
  const edgeMaps: Map<number, number[]>[] = Array.from(
    { length: factionCount },
    () => new Map<number, number[]>(),
  );

  const addEdge = (fIdx: number, fromKey: number, dir: number) => {
    const map = edgeMaps[fIdx];
    const list = map.get(fromKey);
    if (list) list.push(dir);
    else map.set(fromKey, [dir]);
  };

  for (let gy = 0; gy < gh; gy++) {
    const rowOff = gy * gw;
    const vRow = gy * stride;
    const vNextRow = vRow + stride;
    for (let gx = 0; gx < gw; gx++) {
      const f = cellFaction[rowOff + gx];
      if (f < 0) continue;

      if (gy === 0 || cellFaction[rowOff - gw + gx] !== f) {
        addEdge(f, vRow + gx, 0);
      }
      if (gx + 1 >= gw || cellFaction[rowOff + gx + 1] !== f) {
        addEdge(f, vRow + gx + 1, 1);
      }
      if (gy + 1 >= gh || cellFaction[rowOff + gw + gx] !== f) {
        addEdge(f, vNextRow + gx + 1, 2);
      }
      if (gx === 0 || cellFaction[rowOff + gx - 1] !== f) {
        addEdge(f, vNextRow + gx, 3);
      }
    }
  }

  const allLoops: [number, number][][][] = Array.from({ length: factionCount }, () => []);
  const maxSteps = (gw + 1) * (gh + 1) * 4;

  for (let f = 0; f < factionCount; f++) {
    const map = edgeMaps[f];
    while (map.size > 0) {
      const firstEntry = map.entries().next().value;
      if (!firstEntry) break;
      const startKey = firstEntry[0];
      const startDirs = firstEntry[1];
      let dir = startDirs.pop()!;
      if (startDirs.length === 0) map.delete(startKey);

      const rawLoop: [number, number][] = [];
      let currKey = startKey;
      let steps = 0;

      while (steps < maxSteps) {
        const vx = currKey % stride;
        const vy = (currKey - vx) / stride;
        rawLoop.push([vx * OVERLAY_CELL, vy * OVERLAY_CELL]);

        currKey = currKey + dirOffsets[dir];
        steps++;
        if (currKey === startKey) break;

        const nextDirs = map.get(currKey);
        if (!nextDirs || nextDirs.length === 0) break;

        let chosenIdx = 0;
        if (nextDirs.length > 1) {
          // Prefer right-turn at pinch vertices to keep loops non-intersecting
          const pref = [(dir + 1) & 3, dir, (dir + 3) & 3, (dir + 2) & 3];
          for (const pDir of pref) {
            const found = nextDirs.indexOf(pDir);
            if (found >= 0) {
              chosenIdx = found;
              break;
            }
          }
        }
        dir = nextDirs[chosenIdx];
        nextDirs.splice(chosenIdx, 1);
        if (nextDirs.length === 0) map.delete(currKey);
      }

      if (rawLoop.length >= 3) {
        allLoops[f].push(chaikinClosed(rawLoop, 2));
      }
    }
  }

  return allLoops;
}

interface FactionTerritoryPaths {
  activeFactions: string[];
  pathsByFaction: Path2D[];
}

function buildFactionTerritoryPaths(
  owner: Int16Array,
  gw: number,
  gh: number,
  nodeIds: string[],
  nodes: Record<string, MapNode>,
): FactionTerritoryPaths {
  const activeFactions: string[] = [];
  const factionToIdx = new Map<string, number>();
  const nodeToFactionIdx = new Int16Array(nodeIds.length);
  nodeToFactionIdx.fill(-1);

  for (let i = 0; i < nodeIds.length; i++) {
    const fid = nodes[nodeIds[i]]?.ownerFactionId ?? null;
    if (!fid) continue;
    let fIdx = factionToIdx.get(fid);
    if (fIdx === undefined) {
      fIdx = activeFactions.length;
      factionToIdx.set(fid, fIdx);
      activeFactions.push(fid);
    }
    nodeToFactionIdx[i] = fIdx;
  }

  if (activeFactions.length === 0) {
    return { activeFactions, pathsByFaction: [] };
  }

  const cellFaction = new Int16Array(gw * gh);
  cellFaction.fill(-1);
  for (let i = 0; i < owner.length; i++) {
    const nIdx = owner[i];
    if (nIdx >= 0 && nIdx < nodeToFactionIdx.length) {
      cellFaction[i] = nodeToFactionIdx[nIdx];
    }
  }

  const loopsByFaction = traceFactionBoundaryLoops(cellFaction, gw, gh, activeFactions.length);
  const pathsByFaction: Path2D[] = loopsByFaction.map((loops) => {
    const path = new Path2D();
    for (const loop of loops) {
      if (loop.length < 3) continue;
      path.moveTo(loop[0][0], loop[0][1]);
      for (let i = 1; i < loop.length; i++) {
        path.lineTo(loop[i][0], loop[i][1]);
      }
      path.closePath();
    }
    return path;
  });

  return { activeFactions, pathsByFaction };
}

function drawFactionBorderPass(
  bctx: CanvasRenderingContext2D,
  indices: number[],
  activeFactions: string[],
  pathsByFaction: Path2D[],
) {
  if (indices.length === 0) return;
  bctx.lineJoin = 'round';
  bctx.lineCap = 'round';

  // Pass 1: thin dark outer rim around every faction territory
  bctx.strokeStyle = 'rgba(5, 16, 13, 0.85)';
  bctx.lineWidth = 2.4;
  for (const f of indices) {
    bctx.stroke(pathsByFaction[f]);
  }

  // Pass 2: inner ~3px colored border clipped to each faction so adjacent rivals sit cleanly side-by-side
  for (const f of indices) {
    const fDef = FACTIONS_BY_ID[activeFactions[f]];
    if (!fDef) continue;
    const path = pathsByFaction[f];

    bctx.save();
    bctx.clip(path, 'evenodd');

    // Subtle dark inner edge for contrast against light terrain
    bctx.strokeStyle = 'rgba(5, 16, 13, 0.58)';
    bctx.lineWidth = 8.8;
    bctx.stroke(path);

    // Main ~3px faction-colored border band
    bctx.strokeStyle = fDef.color;
    bctx.lineWidth = 7.4;
    bctx.stroke(path);

    // Thin dark outer lip separating adjacent faction borders cleanly
    bctx.strokeStyle = 'rgba(5, 16, 13, 0.85)';
    bctx.lineWidth = 1.4;
    bctx.stroke(path);

    bctx.restore();
  }
}

function renderFactionTerritoryCanvases(
  territoryPaths: FactionTerritoryPaths,
  focusFactionId: string | null,
): { fillCanvas: HTMLCanvasElement; borderCanvas: HTMLCanvasElement } | null {
  const fillCanvas = document.createElement('canvas');
  fillCanvas.width = WORLD_WIDTH;
  fillCanvas.height = WORLD_HEIGHT;
  const fctx = fillCanvas.getContext('2d');

  const borderCanvas = document.createElement('canvas');
  borderCanvas.width = WORLD_WIDTH;
  borderCanvas.height = WORLD_HEIGHT;
  const bctx = borderCanvas.getContext('2d');

  if (!fctx || !bctx) return null;

  const { activeFactions, pathsByFaction } = territoryPaths;
  if (activeFactions.length === 0) {
    return { fillCanvas, borderCanvas };
  }

  if (!focusFactionId) {
    // Layer 1 (Nusantara) & Placement mode: draw all factions equally
    fctx.globalAlpha = 0.2;
    for (let f = 0; f < activeFactions.length; f++) {
      const fDef = FACTIONS_BY_ID[activeFactions[f]];
      if (!fDef) continue;
      fctx.fillStyle = fDef.color;
      fctx.fill(pathsByFaction[f], 'evenodd');
    }

    const allIndices = activeFactions.map((_, idx) => idx);
    drawFactionBorderPass(bctx, allIndices, activeFactions, pathsByFaction);
    return { fillCanvas, borderCanvas };
  }

  // Layer 2 (Fraksi): dim other factions strongly (alpha ~0.22), draw active faction clearly on top
  const otherIndices: number[] = [];
  const activeIndices: number[] = [];
  for (let f = 0; f < activeFactions.length; f++) {
    if (activeFactions[f] === focusFactionId) activeIndices.push(f);
    else otherIndices.push(f);
  }

  fctx.globalAlpha = 0.2 * LAYER2_DIM_ALPHA;
  for (const f of otherIndices) {
    const fDef = FACTIONS_BY_ID[activeFactions[f]];
    if (!fDef) continue;
    fctx.fillStyle = fDef.color;
    fctx.fill(pathsByFaction[f], 'evenodd');
  }
  fctx.globalAlpha = 0.22;
  for (const f of activeIndices) {
    const fDef = FACTIONS_BY_ID[activeFactions[f]];
    if (!fDef) continue;
    fctx.fillStyle = fDef.color;
    fctx.fill(pathsByFaction[f], 'evenodd');
  }

  if (otherIndices.length > 0) {
    const tempBorder = document.createElement('canvas');
    tempBorder.width = WORLD_WIDTH;
    tempBorder.height = WORLD_HEIGHT;
    const tctx = tempBorder.getContext('2d');
    if (tctx) {
      drawFactionBorderPass(tctx, otherIndices, activeFactions, pathsByFaction);
      bctx.save();
      bctx.globalAlpha = LAYER2_DIM_ALPHA;
      bctx.drawImage(tempBorder, 0, 0);
      bctx.restore();
    }
  }
  drawFactionBorderPass(bctx, activeIndices, activeFactions, pathsByFaction);

  return { fillCanvas, borderCanvas };
}

export const WorldMapCanvas: React.FC<WorldMapCanvasProps> = ({
  state,
  selectedNodeId,
  dispatchMode,
  dispatchRatio = 0.65,
  showSupplyOverlay,
  placementMode = false,
  eligibleNodeIds,
  placementFocusRegion = null,
  focusTerritoryTrigger = 0,
  mapLayer: mapLayerProp,
  onMapLayerChange,
  focusFactionRequest = null,
  exitToNusantaraTrigger = 0,
  returnCityFocus = null,
  onSelectNode,
  onEnterCity,
  onDispatchTarget,
  onCancelDispatch,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mapImgRef = useRef<HTMLImageElement | null>(null);
  const mapLoadedRef = useRef<boolean>(false);
  const terrainOverlayRef = useRef<HTMLCanvasElement | null>(null);
  const factionPathsRef = useRef<FactionTerritoryPaths | null>(null);
  const factionFillRef = useRef<HTMLCanvasElement | null>(null);
  const factionBorderRef = useRef<HTMLCanvasElement | null>(null);
  const cellOwnerRef = useRef<Int16Array | null>(null);
  const cellGridDimsRef = useRef<{ gw: number; gh: number }>({ gw: 0, gh: 0 });
  const nodeIdsRef = useRef<string[]>([]);

  const [showTerrainOverlay, setShowTerrainOverlay] = useState(true);
  const [showFactionOverlay, setShowFactionOverlay] = useState(true);
  const [gridReady, setGridReady] = useState(false);
  const [showLegend, setShowLegend] = useState(false);

  // Layer state: Layer 1 ('nusantara') vs Layer 2 ('fraksi' + active factionId)
  const [internalLayer, setInternalLayer] = useState<MapLayerState>(
    mapLayerProp ?? { mode: 'nusantara', factionId: null },
  );
  const currentLayer: MapLayerState = mapLayerProp ?? internalLayer;
  const layerRef = useRef<MapLayerState>(currentLayer);
  const prevMapLayerPropRef = useRef<MapLayerState | undefined>(mapLayerProp);
  if (
    mapLayerProp &&
    (prevMapLayerPropRef.current?.mode !== mapLayerProp.mode ||
      prevMapLayerPropRef.current?.factionId !== mapLayerProp.factionId)
  ) {
    prevMapLayerPropRef.current = mapLayerProp;
    layerRef.current = mapLayerProp;
  }

  const commitLayerState = useCallback(
    (next: MapLayerState) => {
      layerRef.current = next;
      setInternalLayer(next);
      onMapLayerChange?.(next);
    },
    [onMapLayerChange],
  );

  const activeLayer2FactionId =
    !placementMode && currentLayer.mode === 'fraksi' ? currentLayer.factionId : null;

  useEffect(() => {
    const img = new Image();
    img.src = '/assets/nusantara-map.jpg';
    img.onload = () => {
      mapImgRef.current = img;
      mapLoadedRef.current = true;

      // Build coastline-clipped terrain territory overlay & land-click lookup grid
      try {
        const gw = Math.ceil(WORLD_WIDTH / OVERLAY_CELL);
        const gh = Math.ceil(WORLD_HEIGHT / OVERLAY_CELL);
        const sampleCanvas = document.createElement('canvas');
        sampleCanvas.width = gw;
        sampleCanvas.height = gh;
        const sctx = sampleCanvas.getContext('2d');
        if (!sctx) return;
        sctx.drawImage(img, 0, 0, gw, gh);
        const srcData = sctx.getImageData(0, 0, gw, gh).data;

        const nodesArr = Object.values(stateRef.current.nodes);
        nodeIdsRef.current = nodesArr.map((n) => n.id);
        const owner = new Int16Array(gw * gh);
        owner.fill(-1);

        const maxDistSq = 150 * 150;
        for (let gy = 0; gy < gh; gy++) {
          const wy = gy * OVERLAY_CELL + OVERLAY_CELL * 0.5;
          for (let gx = 0; gx < gw; gx++) {
            const wx = gx * OVERLAY_CELL + OVERLAY_CELL * 0.5;
            if (wx < 24 || wx > WORLD_WIDTH - 24 || wy < 24 || wy > WORLD_HEIGHT - 24) continue;
            if (wy > 825 && wx > 1150) continue; // exclude Australia corner
            const pIdx = (gy * gw + gx) * 4;
            const r = srcData[pIdx];
            const g = srcData[pIdx + 1];
            const b = srcData[pIdx + 2];
            const isLand = b < g * 0.78 && r > g * 0.42 && r + g + b > 70;
            if (!isLand) continue;

            let bestIdx = -1;
            let bestDistSq = maxDistSq;
            for (let i = 0; i < nodesArr.length; i++) {
              const dx = nodesArr[i].x - wx;
              const dy = nodesArr[i].y - wy;
              const dSq = dx * dx + dy * dy;
              if (dSq < bestDistSq) {
                bestDistSq = dSq;
                bestIdx = i;
              }
            }
            owner[gy * gw + gx] = bestIdx;
          }
        }

        const outCanvas = document.createElement('canvas');
        outCanvas.width = gw;
        outCanvas.height = gh;
        const octx = outCanvas.getContext('2d');
        if (!octx) return;
        const outImg = octx.createImageData(gw, gh);
        const out = outImg.data;
        const palette = nodesArr.map((n) => hexToRgb(TERRAIN_DEFS[n.terrain].color));

        for (let gy = 0; gy < gh; gy++) {
          for (let gx = 0; gx < gw; gx++) {
            const idx = gy * gw + gx;
            const o = owner[idx];
            if (o < 0) continue;
            const isBorder =
              (gx + 1 < gw && owner[idx + 1] !== o) ||
              (gy + 1 < gh && owner[idx + gw] !== o);
            const [r, g, b] = palette[o];
            const pIdx = idx * 4;
            if (isBorder) {
              out[pIdx] = Math.min(255, r + 35);
              out[pIdx + 1] = Math.min(255, g + 35);
              out[pIdx + 2] = Math.min(255, b + 35);
              out[pIdx + 3] = 128;
            } else {
              out[pIdx] = r;
              out[pIdx + 1] = g;
              out[pIdx + 2] = b;
              out[pIdx + 3] = 76;
            }
          }
        }
        octx.putImageData(outImg, 0, 0);
        terrainOverlayRef.current = outCanvas;
        cellOwnerRef.current = owner;
        cellGridDimsRef.current = { gw, gh };
        setGridReady(true);
      } catch {
        // ignore tainted canvas if any
      }
    };
  }, []);

  const [camera, setCamera] = useState({ x: 0, y: 0, zoom: 0.72 });
  const cameraRef = useRef(camera);
  cameraRef.current = camera;

  const stateRef = useRef(state);
  stateRef.current = state;

  // Rebuild cached faction territory paths when node ownership changes
  const ownershipSignature = useMemo(() => {
    const ids = Object.keys(state.nodes).sort();
    return ids.map((id) => `${id}:${state.nodes[id].ownerFactionId ?? ''}`).join('|');
  }, [state.nodes]);

  useEffect(() => {
    if (!gridReady) return;
    const owner = cellOwnerRef.current;
    const { gw, gh } = cellGridDimsRef.current;
    if (!owner || gw === 0 || gh === 0) return;

    factionPathsRef.current = buildFactionTerritoryPaths(
      owner,
      gw,
      gh,
      nodeIdsRef.current,
      stateRef.current.nodes,
    );
  }, [gridReady, ownershipSignature]);

  // Render faction territory fill & border canvases for current layer (Layer 1 vs Layer 2 dimmed rivals)
  useEffect(() => {
    if (!gridReady || !factionPathsRef.current) return;
    const built = renderFactionTerritoryCanvases(factionPathsRef.current, activeLayer2FactionId);
    if (built) {
      factionFillRef.current = built.fillCanvas;
      factionBorderRef.current = built.borderCanvas;
    }
  }, [gridReady, ownershipSignature, activeLayer2FactionId]);

  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const hoveredRef = useRef<string | null>(null);
  hoveredRef.current = hoveredNodeId;

  const previewRoute: ReturnType<typeof planRoute> | null = useMemo(() => {
    if (
      placementMode ||
      dispatchMode === 'none' ||
      !selectedNodeId ||
      !hoveredNodeId ||
      selectedNodeId === hoveredNodeId
    ) {
      return null;
    }
    const src = state.nodes[selectedNodeId];
    if (!src) return null;
    const troops = dispatchMode === 'army' ? computeSendComposition(src, dispatchRatio) : CONVOY_TROOPS;
    return planRoute(state, selectedNodeId, hoveredNodeId, troops, state.playerFactionId);
  }, [placementMode, dispatchMode, selectedNodeId, hoveredNodeId, state, dispatchRatio]);

  const placementCapitalPath: string[] | null = useMemo(() => {
    if (!placementMode || !selectedNodeId) return null;
    const capId = FACTIONS_BY_ID[state.playerFactionId]?.capitalNodeId;
    if (!capId) return null;
    const shortest = findShortestPath(state, selectedNodeId, capId);
    return shortest ? shortest.path : null;
  }, [placementMode, selectedNodeId, state]);

  const propsRef = useRef({
    selectedNodeId,
    dispatchMode,
    showSupplyOverlay,
    showTerrainOverlay,
    showFactionOverlay,
    previewRoute,
    placementMode,
    eligibleNodeIds,
    placementFocusRegion,
    placementCapitalPath,
  });
  propsRef.current = {
    selectedNodeId,
    dispatchMode,
    showSupplyOverlay,
    showTerrainOverlay,
    showFactionOverlay,
    previewRoute,
    placementMode,
    eligibleNodeIds,
    placementFocusRegion,
    placementCapitalPath,
  };

  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    camX: number;
    camY: number;
  }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    camX: 0,
    camY: 0,
  });

  const touchRef = useRef<{
    mode: 'none' | 'pan' | 'pinch';
    startX: number;
    startY: number;
    camX: number;
    camY: number;
    moved: boolean;
    pinchLastDist: number;
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    camX: 0,
    camY: 0,
    moved: false,
    pinchLastDist: 0,
  });

  const camAnimRafRef = useRef<number | null>(null);
  const isLayerTransitionAnimRef = useRef<boolean>(false);

  const cancelCameraAnim = useCallback(() => {
    if (camAnimRafRef.current !== null) {
      cancelAnimationFrame(camAnimRafRef.current);
      camAnimRafRef.current = null;
    }
    isLayerTransitionAnimRef.current = false;
  }, []);

  useEffect(() => () => cancelCameraAnim(), [cancelCameraAnim]);

  // Eased camera animator used by the centralized camera/layer controller
  const animateCameraTo = useCallback(
    (
      target: { x: number; y: number; zoom: number },
      durationMs = LAYER_TRANSITION_MS,
      isLayerTransition = false,
    ) => {
      cancelCameraAnim();
      const clampedTarget = {
        ...target,
        zoom: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, target.zoom)),
      };
      if (durationMs <= 0) {
        cameraRef.current = clampedTarget;
        setCamera(clampedTarget);
        return;
      }

      isLayerTransitionAnimRef.current = isLayerTransition;
      const start = { ...cameraRef.current };
      const startTime = performance.now();

      const step = (now: number) => {
        const rawT = Math.min(1, (now - startTime) / durationMs);
        // Smooth cubic ease-out
        const eased = 1 - Math.pow(1 - rawT, 3);
        const next = {
          x: start.x + (clampedTarget.x - start.x) * eased,
          y: start.y + (clampedTarget.y - start.y) * eased,
          zoom: start.zoom + (clampedTarget.zoom - start.zoom) * eased,
        };
        cameraRef.current = next;
        setCamera(next);

        if (rawT < 1) {
          camAnimRafRef.current = requestAnimationFrame(step);
        } else {
          camAnimRafRef.current = null;
          isLayerTransitionAnimRef.current = false;
        }
      };

      camAnimRafRef.current = requestAnimationFrame(step);
    },
    [cancelCameraAnim],
  );

  const computeFitCamera = useCallback(
    (
      targetNodes: MapNode[],
      padWorld = 135,
      minSpanW = 360,
      minSpanH = 260,
      reserveRightPx = 0,
      minZoomOverride = MIN_ZOOM,
      maxZoomOverride = MAX_ZOOM,
    ): { x: number; y: number; zoom: number } | null => {
      const el = containerRef.current;
      if (!el || targetNodes.length === 0) return null;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;

      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const n of targetNodes) {
        if (n.x < minX) minX = n.x;
        if (n.x > maxX) maxX = n.x;
        if (n.y < minY) minY = n.y;
        if (n.y > maxY) maxY = n.y;
      }

      const cx = (minX + maxX) * 0.5;
      const cy = (minY + maxY) * 0.5;
      const boxW = Math.max(maxX - minX + padWorld * 2, minSpanW);
      const boxH = Math.max(maxY - minY + padWorld * 2, minSpanH);
      const effectiveRight = rect.width > 900 ? reserveRightPx : 0;
      const usableW = Math.max(200, rect.width - effectiveRight - 80);
      const usableH = Math.max(200, rect.height - 96);
      const rawZoom = Math.min(usableW / boxW, usableH / boxH);
      const zoom = Math.max(minZoomOverride, Math.min(maxZoomOverride, rawZoom));

      return {
        x: (rect.width - effectiveRight) * 0.5 - cx * zoom,
        y: rect.height * 0.5 - cy * zoom,
        zoom,
      };
    },
    [],
  );

  const computeFullMapCamera = useCallback((): { x: number; y: number; zoom: number } | null => {
    const el = containerRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const zoom = Math.min((rect.width - 40) / WORLD_WIDTH, (rect.height - 40) / WORLD_HEIGHT);
    const clampedZoom = Math.max(MIN_ZOOM, Math.min(1.1, zoom));
    return {
      x: (rect.width - WORLD_WIDTH * clampedZoom) / 2,
      y: (rect.height - WORLD_HEIGHT * clampedZoom) / 2,
      zoom: clampedZoom,
    };
  }, []);

  const computeNodeFocusCamera = useCallback(
    (node: MapNode, zoom = 1.65, reserveRightPx = 0): { x: number; y: number; zoom: number } | null => {
      const el = containerRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const clampedZoom = Math.max(LAYER2_FIT_MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
      const effectiveRight = rect.width > 900 ? reserveRightPx : 0;
      return {
        x: (rect.width - effectiveRight) * 0.5 - node.x * clampedZoom,
        y: rect.height * 0.5 - node.y * clampedZoom,
        zoom: clampedZoom,
      };
    },
    [],
  );

  const findNearestFactionToScreenCenter = useCallback(
    (cam: { x: number; y: number; zoom: number }): string | null => {
      const el = containerRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;

      const centerWx = (rect.width * 0.5 - cam.x) / cam.zoom;
      const centerWy = (rect.height * 0.5 - cam.y) / cam.zoom;

      let bestFactionId: string | null = null;
      let bestDist = LAYER2_ENTER_MAX_DIST;
      for (const node of Object.values(stateRef.current.nodes)) {
        if (!node.ownerFactionId) continue;
        const d = Math.hypot(node.x - centerWx, node.y - centerWy);
        if (d <= bestDist) {
          bestDist = d;
          bestFactionId = node.ownerFactionId;
        }
      }
      return bestFactionId;
    },
    [],
  );

  const enterFactionLayer = useCallback(
    (factionId: string, durationMs = LAYER_TRANSITION_MS, focusNodeId?: string) => {
      if (propsRef.current.placementMode) return;
      const s = stateRef.current;
      const factionNodes = Object.values(s.nodes).filter((n) => n.ownerFactionId === factionId);
      if (factionNodes.length === 0) return;

      commitLayerState({ mode: 'fraksi', factionId });
      if (hoveredRef.current) {
        const hNode = s.nodes[hoveredRef.current];
        if (!hNode || hNode.ownerFactionId !== factionId) {
          setHoveredNodeId(null);
        }
      }

      const reserveRight = propsRef.current.selectedNodeId ? 344 : 0;
      const focusNode = focusNodeId ? s.nodes[focusNodeId] : undefined;
      const target = focusNode
        ? computeNodeFocusCamera(focusNode, 1.65, reserveRight)
        : computeFitCamera(
            factionNodes,
            135,
            360,
            260,
            reserveRight,
            LAYER2_FIT_MIN_ZOOM,
            LAYER2_FIT_MAX_ZOOM,
          );
      if (!target) return;
      animateCameraTo(target, durationMs, true);
    },
    [commitLayerState, computeFitCamera, computeNodeFocusCamera, animateCameraTo],
  );

  const exitToNusantaraLayer = useCallback(
    (durationMs = LAYER_TRANSITION_MS) => {
      if (!propsRef.current.placementMode) {
        commitLayerState({ mode: 'nusantara', factionId: null });
      }
      const target = computeFullMapCamera();
      if (!target) return;
      animateCameraTo(target, durationMs, true);
    },
    [commitLayerState, computeFullMapCamera, animateCameraTo],
  );

  // Centralized camera & 3-layer transition controller: ALL zoom paths (wheel, pinch, +/-, camera animations) pass through here
  const applyCameraWithLayerControl = useCallback(
    (
      proposed: { x: number; y: number; zoom: number },
      options?: {
        durationMs?: number;
        anchor?: { sx: number; sy: number; fromCam: { x: number; y: number; zoom: number } };
        bypassLayerCheck?: boolean;
      },
    ) => {
      const durationMs = options?.durationMs ?? 0;
      const clamped = {
        x: proposed.x,
        y: proposed.y,
        zoom: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, proposed.zoom)),
      };

      const applyFinal = (cam: { x: number; y: number; zoom: number }) => {
        if (durationMs > 0) {
          animateCameraTo(cam, durationMs, false);
        } else {
          cameraRef.current = cam;
          setCamera(cam);
        }
      };

      if (propsRef.current.placementMode || options?.bypassLayerCheck) {
        applyFinal(clamped);
        return;
      }

      const layer = layerRef.current;

      // Layer 1 -> Layer 2 hysteresis entry threshold (> 1.25)
      if (layer.mode === 'nusantara' && clamped.zoom > LAYER2_ENTER_ZOOM) {
        const targetFactionId = findNearestFactionToScreenCenter(clamped);
        if (targetFactionId) {
          enterFactionLayer(targetFactionId, LAYER_TRANSITION_MS);
          return;
        }
        // No factioned node close enough to screen center: stay in Layer 1 and cap zoom at 1.25
        if (options?.anchor) {
          const { sx, sy, fromCam } = options.anchor;
          const scale = LAYER2_ENTER_ZOOM / fromCam.zoom;
          applyFinal({
            zoom: LAYER2_ENTER_ZOOM,
            x: sx - (sx - fromCam.x) * scale,
            y: sy - (sy - fromCam.y) * scale,
          });
        } else {
          applyFinal({ ...clamped, zoom: LAYER2_ENTER_ZOOM });
        }
        return;
      }

      // Layer 2 -> Layer 1 hysteresis exit threshold (< 0.95)
      if (layer.mode === 'fraksi' && clamped.zoom < LAYER2_EXIT_ZOOM) {
        exitToNusantaraLayer(LAYER_TRANSITION_MS);
        return;
      }

      applyFinal(clamped);
    },
    [enterFactionLayer, exitToNusantaraLayer, findNearestFactionToScreenCenter, animateCameraTo],
  );

  // Unified zoom entry point for wheel, pinch, and +/- buttons
  const zoomAtScreenPoint = useCallback(
    (targetZoom: number, sx: number, sy: number) => {
      if (isLayerTransitionAnimRef.current) return;
      cancelCameraAnim();
      const prev = cameraRef.current;
      const clampedZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, targetZoom));
      const scale = clampedZoom / prev.zoom;
      const proposed = {
        zoom: clampedZoom,
        x: sx - (sx - prev.x) * scale,
        y: sy - (sy - prev.y) * scale,
      };
      applyCameraWithLayerControl(proposed, {
        anchor: { sx, sy, fromCam: prev },
      });
    },
    [applyCameraWithLayerControl, cancelCameraAnim],
  );

  const focusPlayerTerritory = useCallback(
    (durationMs = LAYER_TRANSITION_MS) => {
      if (!propsRef.current.placementMode) {
        enterFactionLayer(stateRef.current.playerFactionId, durationMs);
        return;
      }
      const s = stateRef.current;
      const owned = Object.values(s.nodes).filter((n) => n.ownerFactionId === s.playerFactionId);
      if (owned.length === 0) return;
      const reserveRight = propsRef.current.selectedNodeId ? 344 : 0;
      const target = computeFitCamera(owned, 135, 360, 260, reserveRight);
      if (!target) return;
      applyCameraWithLayerControl(target, { durationMs, bypassLayerCheck: true });
    },
    [applyCameraWithLayerControl, computeFitCamera, enterFactionLayer],
  );

  const focusRegion = useCallback(
    (region: IslandRegion, durationMs = LAYER_TRANSITION_MS) => {
      const s = stateRef.current;
      const regionNodes = Object.values(s.nodes).filter((n) => n.region === region);
      if (regionNodes.length === 0) return;
      const target = computeFitCamera(regionNodes, 120, 380, 280, 0);
      if (!target) return;
      applyCameraWithLayerControl(target, { durationMs, bypassLayerCheck: true });
    },
    [applyCameraWithLayerControl, computeFitCamera],
  );

  // Fit player's home region (placement mode), returned city (Layer 3 -> Layer 2), or Nusantara overview on mount
  const initializedRef = useRef(false);
  useEffect(() => {
    if (initializedRef.current) return;
    const el = containerRef.current;
    if (!el) return;

    if (placementMode && placementFocusRegion) {
      focusRegion(placementFocusRegion, 0);
      prevPlacementKeyRef.current = `${state.playerFactionId}:${placementFocusRegion}`;
      initializedRef.current = true;
      return;
    }

    const initialLayer = layerRef.current;
    if (initialLayer.mode === 'fraksi' && initialLayer.factionId) {
      const reserveRight = selectedNodeId ? 344 : 0;
      const cityNode =
        returnCityFocus && returnCityFocus.factionId === initialLayer.factionId
          ? state.nodes[returnCityFocus.nodeId]
          : undefined;
      if (cityNode) {
        const startCam = computeNodeFocusCamera(cityNode, 2.0, reserveRight);
        const endCam = computeNodeFocusCamera(cityNode, 1.65, reserveRight);
        if (startCam && endCam) {
          cameraRef.current = startCam;
          setCamera(startCam);
          animateCameraTo(endCam, 450, true);
          initializedRef.current = true;
          return;
        }
      }
      const factionNodes = Object.values(state.nodes).filter(
        (n) => n.ownerFactionId === initialLayer.factionId,
      );
      const target = computeFitCamera(
        factionNodes,
        135,
        360,
        260,
        reserveRight,
        LAYER2_FIT_MIN_ZOOM,
        LAYER2_FIT_MAX_ZOOM,
      );
      if (target) {
        animateCameraTo(target, 0, true);
        initializedRef.current = true;
        return;
      }
    }

    const fullMapTarget = computeFullMapCamera();
    if (fullMapTarget) {
      animateCameraTo(fullMapTarget, 0, true);
    }
    initializedRef.current = true;
  }, [
    state.playerFactionId,
    state.nodes,
    placementMode,
    placementFocusRegion,
    selectedNodeId,
    returnCityFocus,
    focusRegion,
    computeFitCamera,
    computeNodeFocusCamera,
    computeFullMapCamera,
    animateCameraTo,
  ]);

  // Auto-focus home region whenever entering placement mode or switching placement faction
  const prevPlacementKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!placementMode || !placementFocusRegion) {
      prevPlacementKeyRef.current = null;
      return;
    }
    const key = `${state.playerFactionId}:${placementFocusRegion}`;
    if (prevPlacementKeyRef.current === key) return;
    prevPlacementKeyRef.current = key;
    focusRegion(placementFocusRegion, LAYER_TRANSITION_MS);
  }, [placementMode, placementFocusRegion, state.playerFactionId, focusRegion]);

  // Programmatic territory focus trigger (used after confirming starting village placement)
  const prevFocusTriggerRef = useRef<number>(focusTerritoryTrigger);
  useEffect(() => {
    if (focusTerritoryTrigger === prevFocusTriggerRef.current) return;
    prevFocusTriggerRef.current = focusTerritoryTrigger;
    if (focusTerritoryTrigger > 0) {
      focusPlayerTerritory(LAYER_TRANSITION_MS);
    }
  }, [focusTerritoryTrigger, focusPlayerTerritory]);

  // External faction focus request (e.g. "Lihat Wilayah Fraksi" from NodeInspector)
  const prevFocusFactionSeqRef = useRef<number>(focusFactionRequest?.seq ?? 0);
  useEffect(() => {
    if (!focusFactionRequest || focusFactionRequest.seq === prevFocusFactionSeqRef.current) return;
    prevFocusFactionSeqRef.current = focusFactionRequest.seq;
    if (!placementMode) {
      enterFactionLayer(focusFactionRequest.factionId, LAYER_TRANSITION_MS);
    }
  }, [focusFactionRequest, placementMode, enterFactionLayer]);

  // External exit to Nusantara request (e.g. starting army dispatch from Layer 2)
  const prevExitTriggerRef = useRef<number>(exitToNusantaraTrigger);
  useEffect(() => {
    if (exitToNusantaraTrigger === prevExitTriggerRef.current) return;
    prevExitTriggerRef.current = exitToNusantaraTrigger;
    if (exitToNusantaraTrigger > 0 && !placementMode && layerRef.current.mode === 'fraksi') {
      exitToNusantaraLayer(LAYER_TRANSITION_MS);
    }
  }, [exitToNusantaraTrigger, placementMode, exitToNusantaraLayer]);

  // Safety fallback: if active Layer 2 faction loses all nodes, smoothly return to Layer 1
  useEffect(() => {
    if (placementMode) return;
    if (currentLayer.mode !== 'fraksi' || !currentLayer.factionId) return;
    const stillHasNodes = Object.values(state.nodes).some(
      (n) => n.ownerFactionId === currentLayer.factionId,
    );
    if (!stillHasNodes) {
      exitToNusantaraLayer(LAYER_TRANSITION_MS);
    }
  }, [
    placementMode,
    currentLayer.mode,
    currentLayer.factionId,
    ownershipSignature,
    state.nodes,
    exitToNusantaraLayer,
  ]);

  const resetOverview = () => {
    if (!placementMode) {
      exitToNusantaraLayer(LAYER_TRANSITION_MS);
      return;
    }
    const target = computeFullMapCamera();
    if (!target) return;
    applyCameraWithLayerControl(target, { durationMs: 0, bypassLayerCheck: true });
  };

  // Animation & Render loop
  useEffect(() => {
    let rafId = 0;

    // Seed persistent monsoon wind streaks
    const windParticles = Array.from({ length: 48 }, (_, i) => ({
      x: (i * 173) % WORLD_WIDTH,
      y: 70 + ((i * 97) % (WORLD_HEIGHT - 140)),
      len: 28 + (i % 4) * 14,
      speed: 0.45 + (i % 5) * 0.14,
    }));

    const render = (now: number) => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.floor(rect.width * dpr));
      const targetH = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const s = stateRef.current;
      const cam = cameraRef.current;
      const {
        selectedNodeId: selId,
        dispatchMode: dispMode,
        showSupplyOverlay: showSupply,
        showTerrainOverlay: showTerrain,
        showFactionOverlay: showFaction,
        previewRoute: routePrev,
        placementMode: isPlacement,
        eligibleNodeIds: eligibleIds,
        placementFocusRegion: focusReg,
        placementCapitalPath: capPath,
      } = propsRef.current;
      const hovId = hoveredRef.current;
      const activeLayer = layerRef.current;
      const isLayer2 = !isPlacement && activeLayer.mode === 'fraksi' && Boolean(activeLayer.factionId);
      const layer2FactionId = isLayer2 ? activeLayer.factionId : null;

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Ocean backdrop (rich antique turquoise-to-abyssal navy)
      const oceanGrad = ctx.createRadialGradient(
        rect.width * 0.5,
        rect.height * 0.45,
        80,
        rect.width * 0.5,
        rect.height * 0.5,
        Math.max(rect.width, rect.height) * 0.85,
      );
      oceanGrad.addColorStop(0, '#0f4742');
      oceanGrad.addColorStop(0.55, '#09302c');
      oceanGrad.addColorStop(1, '#041715');
      ctx.fillStyle = oceanGrad;
      ctx.fillRect(0, 0, rect.width, rect.height);

      // Transform to World Coordinates
      ctx.translate(cam.x, cam.y);
      ctx.scale(cam.zoom, cam.zoom);

      // 2. Painted Nusantara Archipelago Map + Faction Territory Fill + Terrain Overlay + Faction Borders
      if (mapLoadedRef.current && mapImgRef.current) {
        ctx.drawImage(mapImgRef.current, 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
        if (showFaction && factionFillRef.current) {
          ctx.drawImage(factionFillRef.current, 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
        }
        if (showTerrain && terrainOverlayRef.current) {
          ctx.drawImage(terrainOverlayRef.current, 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
        }
        if (showFaction && factionBorderRef.current) {
          ctx.drawImage(factionBorderRef.current, 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
        }
      } else {
        ctx.fillStyle = '#072a25';
        ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
      }

      // 3. Ornate Antique Compass Rose (bottom-left ocean, open water area)
      ctx.save();
      ctx.translate(185, 860);
      ctx.strokeStyle = 'rgba(212, 168, 83, 0.38)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 52, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 44, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 4);
        const longArm = i % 2 === 0 ? 48 : 30;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(212, 168, 83, 0.38)' : 'rgba(212, 168, 83, 0.18)';
        ctx.beginPath();
        ctx.moveTo(0, -longArm);
        ctx.lineTo(7, 0);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(139, 92, 42, 0.38)';
        ctx.beginPath();
        ctx.moveTo(0, -longArm);
        ctx.lineTo(-7, 0);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(242, 207, 126, 0.6)';
      ctx.font = '700 11px Cinzel, serif';
      ctx.textAlign = 'center';
      ctx.fillText('U', 0, -58);
      ctx.fillText('S', 0, 67);
      ctx.fillText('T', 62, 4);
      ctx.fillText('B', -62, 4);
      ctx.restore();

      // 4. Animated Angin Muson streaks across the sea
      const windDir = s.muson === 'barat' ? 1 : -1;
      ctx.strokeStyle = s.muson === 'barat' ? 'rgba(125, 211, 252, 0.24)' : 'rgba(253, 224, 71, 0.24)';
      ctx.lineWidth = 1.6;
      for (const p of windParticles) {
        p.x += windDir * p.speed * 1.4;
        if (p.x > WORLD_WIDTH + 60) p.x = -60;
        if (p.x < -60) p.x = WORLD_WIDTH + 60;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + windDir * p.len, p.y + windDir * 3);
        ctx.stroke();
      }

      // Subtle archipelago water labels
      ctx.fillStyle = 'rgba(244, 234, 213, 0.22)';
      ctx.font = '700 17px Cinzel, serif';
      ctx.textAlign = 'center';
      ctx.fillText('LAUT JAWA', 650, 575);
      ctx.fillText('SELAT MAKASSAR', 965, 445);
      ctx.fillText('LAUT BANDA', 1320, 680);
      ctx.fillText('SELAT MALAKA', 250, 175);
      ctx.fillText('SAMUDRA HINDIA', 290, 770);

      // 5. Edges (Darat / Sungai / Laut + Supply overlay)
      for (const edge of s.edges) {
        const a = s.nodes[edge.from];
        const b = s.nodes[edge.to];
        if (!a || !b) continue;

        ctx.save();
        let edgeAlphaMult = 1;
        if (isPlacement && focusReg && a.region !== focusReg && b.region !== focusReg) {
          edgeAlphaMult = 0.35;
        } else if (isLayer2 && layer2FactionId) {
          const aIn = a.ownerFactionId === layer2FactionId;
          const bIn = b.ownerFactionId === layer2FactionId;
          if (aIn && bIn) {
            edgeAlphaMult = 1;
          } else if (aIn || bIn) {
            edgeAlphaMult = 0.28;
          } else {
            edgeAlphaMult = 0.16;
          }
        }
        ctx.globalAlpha = edgeAlphaMult;

        const sameFaction =
          a.ownerFactionId !== null &&
          b.ownerFactionId !== null &&
          a.ownerFactionId === b.ownerFactionId;

        if (!isPlacement && showSupply && sameFaction) {
          const worstStatus: SupplyStatus =
            a.supplyStatus === 'terputus' || b.supplyStatus === 'terputus'
              ? 'terputus'
              : a.supplyStatus === 'terancam' || b.supplyStatus === 'terancam'
                ? 'terancam'
                : 'aman';
          ctx.strokeStyle = SUPPLY_COLORS[worstStatus];
          ctx.lineWidth = 3.2;
          ctx.globalAlpha = 0.85 * edgeAlphaMult;
          if (edge.type === 'laut') ctx.setLineDash([8, 5]);
        } else {
          if (edge.type === 'darat') {
            ctx.strokeStyle = 'rgba(218, 179, 118, 0.45)';
            ctx.lineWidth = 2.2;
          } else if (edge.type === 'sungai') {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
            ctx.lineWidth = 2.5;
          } else {
            ctx.strokeStyle = 'rgba(212, 168, 83, 0.34)';
            ctx.lineWidth = 1.6;
            ctx.setLineDash([7, 6]);
          }
        }

        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        // River crossing / bridge badge at midpoint
        if (edge.riverCrossing) {
          const mx = (a.x + b.x) * 0.5;
          const my = (a.y + b.y) * 0.5;
          ctx.setLineDash([]);
          ctx.globalAlpha = edgeAlphaMult;
          ctx.fillStyle = edge.bridge ? 'rgba(16, 85, 58, 0.92)' : 'rgba(14, 65, 95, 0.92)';
          ctx.strokeStyle = edge.bridge ? '#86efac' : '#38bdf8';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(mx, my, 8.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.font = '10px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(edge.bridge ? '🌉' : '〰', mx, my + 0.5);
        }
        ctx.restore();
      }

      // 5b. Placement Mode: Highlight path from selected candidate node to faction capital
      if (isPlacement && capPath && capPath.length >= 2) {
        ctx.save();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 3.6;
        ctx.setLineDash([9, 5]);
        ctx.shadowColor = 'rgba(250, 204, 21, 0.75)';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        for (let i = 0; i < capPath.length; i++) {
          const pn = s.nodes[capPath[i]];
          if (!pn) continue;
          if (i === 0) ctx.moveTo(pn.x, pn.y);
          else ctx.lineTo(pn.x, pn.y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // 6. Terrain-aware Dispatch Route Preview
      if (dispMode !== 'none' && selId && hovId && selId !== hovId) {
        const src = s.nodes[selId];
        const dst = s.nodes[hovId];
        if (src && dst) {
          ctx.save();
          if (routePrev && isRoutePlan(routePrev)) {
            const plan: RoutePlan = routePrev;
            for (const seg of plan.segments) {
              const sa = s.nodes[seg.from];
              const sb = s.nodes[seg.to];
              if (!sa || !sb) continue;
              const segColor =
                seg.speedFactor >= 1.1 ? '#22c55e' : seg.speedFactor >= 0.7 ? '#f59e0b' : '#ef4444';
              ctx.strokeStyle = segColor;
              ctx.lineWidth = 4.2;
              ctx.setLineDash([10, 5]);
              ctx.beginPath();
              ctx.moveTo(sa.x, sa.y);
              ctx.lineTo(sb.x, sb.y);
              ctx.stroke();
            }
            ctx.setLineDash([]);
            const etaText = `⏱ ~${plan.totalHours.toFixed(1)} jam`;
            ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
            const tw = ctx.measureText(etaText).width;
            ctx.fillStyle = 'rgba(7, 25, 22, 0.94)';
            ctx.strokeStyle = '#f2cf7e';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.roundRect(dst.x - tw / 2 - 8, dst.y - 36, tw + 16, 20, 8);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#f2cf7e';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(etaText, dst.x, dst.y - 26);
          } else {
            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = 3;
            ctx.setLineDash([7, 7]);
            ctx.beginPath();
            ctx.moveTo(src.x, src.y);
            ctx.lineTo(dst.x, dst.y);
            ctx.stroke();
            ctx.setLineDash([]);
            const blkText = '✖ Terhalang Medan';
            ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
            const tw = ctx.measureText(blkText).width;
            ctx.fillStyle = 'rgba(127, 29, 29, 0.94)';
            ctx.strokeStyle = '#fca5a5';
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.roundRect(dst.x - tw / 2 - 8, dst.y - 36, tw + 16, 20, 8);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#fecaca';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(blkText, dst.x, dst.y - 26);
          }
          ctx.restore();
        }
      }

      // 7. Nodes (in Layer 2 draw dimmed non-active nodes first, then active faction nodes enlarged & detailed on top)
      const pulse = (Math.sin(now / 260) + 1) * 0.5;
      const playerCapId = FACTIONS_BY_ID[s.playerFactionId]?.capitalNodeId;
      const allNodes = Object.values(s.nodes);
      const orderedNodes = isLayer2 && layer2FactionId
        ? [
            ...allNodes.filter((n) => n.ownerFactionId !== layer2FactionId),
            ...allNodes.filter((n) => n.ownerFactionId === layer2FactionId),
          ]
        : allNodes;

      for (const node of orderedNodes) {
        const ownerDef = node.ownerFactionId ? FACTIONS_BY_ID[node.ownerFactionId] : undefined;
        const isEligiblePlacement = isPlacement && Boolean(eligibleIds?.has(node.id));
        const isDimmedPlacement = isPlacement && !isEligiblePlacement;
        const isActiveLayer2Node = isLayer2 && node.ownerFactionId === layer2FactionId;
        const isDimmedLayer2Node = isLayer2 && !isActiveLayer2Node;
        const isSelected =
          node.id === selId && (!isPlacement || isEligiblePlacement) && !isDimmedLayer2Node;
        const isHovered =
          node.id === hovId && (!isPlacement || isEligiblePlacement) && !isDimmedLayer2Node;
        const isPlayerNode = node.ownerFactionId === s.playerFactionId;
        const r = isActiveLayer2Node
          ? node.isCapital
            ? 19
            : 14.5
          : node.isCapital
            ? 15
            : 11;

        ctx.save();
        const baseAlpha = isDimmedPlacement ? 0.36 : isDimmedLayer2Node ? LAYER2_DIM_ALPHA : 1;
        ctx.globalAlpha = baseAlpha;

        // Supply status outer halo
        if (!isPlacement && showSupply && node.ownerFactionId) {
          ctx.beginPath();
          ctx.arc(node.x, node.y, r + 6, 0, Math.PI * 2);
          ctx.strokeStyle = SUPPLY_COLORS[node.supplyStatus];
          ctx.lineWidth = isPlayerNode || isActiveLayer2Node ? 3 : 2;
          ctx.globalAlpha = baseAlpha * (isPlayerNode || isActiveLayer2Node ? 0.92 : 0.6);
          ctx.stroke();
          ctx.globalAlpha = baseAlpha;
        }

        // Placement Phase: Pulsing golden ring around eligible starting nodes
        if (isEligiblePlacement) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(node.x, node.y, r + 7 + pulse * 6, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(250, 204, 21, ${0.32 + pulse * 0.48})`;
          ctx.lineWidth = 4.2;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(node.x, node.y, r + 4 + pulse * 2.5, 0, Math.PI * 2);
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2.4;
          ctx.shadowColor = 'rgba(250, 204, 21, 0.85)';
          ctx.shadowBlur = 10 + pulse * 6;
          ctx.stroke();
          ctx.restore();
        }

        // Active Siege pulse ring
        if (node.besiegedByFactionId) {
          ctx.beginPath();
          ctx.arc(node.x, node.y, r + 8 + pulse * 5, 0, Math.PI * 2);
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }

        // Active RNG Disaster pulse ring
        const nodeDisaster = s.activeDisasters.find((d) => d.nodeId === node.id);
        if (nodeDisaster) {
          ctx.beginPath();
          ctx.arc(node.x, node.y, r + 11 + pulse * 6, 0, Math.PI * 2);
          ctx.strokeStyle = nodeDisaster.severity === 3 ? '#f97316' : '#fb923c';
          ctx.lineWidth = 2.8;
          ctx.setLineDash([4, 3]);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Dispatch target highlight
        if (!isPlacement && !isDimmedLayer2Node && dispMode !== 'none' && selId !== node.id) {
          const validTarget = dispMode === 'army' || node.ownerFactionId === s.playerFactionId;
          if (validTarget) {
            ctx.beginPath();
            ctx.arc(node.x, node.y, r + 9 + pulse * 3, 0, Math.PI * 2);
            ctx.strokeStyle = dispMode === 'army' ? 'rgba(249,115,22,0.75)' : 'rgba(34,197,94,0.75)';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
        }

        // Selection ring
        if (isSelected || isHovered) {
          ctx.beginPath();
          ctx.arc(node.x, node.y, r + 5, 0, Math.PI * 2);
          ctx.strokeStyle = isSelected ? '#f2cf7e' : 'rgba(242, 207, 126, 0.65)';
          ctx.lineWidth = isSelected ? 3.2 : 2;
          ctx.stroke();
        }

        // Node circle fill with metallic bevel & drop shadow
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
        ctx.shadowBlur = isActiveLayer2Node ? 11 : 8;
        ctx.shadowOffsetY = 3;
        ctx.beginPath();
        ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
        const nodeGrad = ctx.createRadialGradient(
          node.x - r * 0.3,
          node.y - r * 0.35,
          2,
          node.x,
          node.y,
          r,
        );
        if (ownerDef) {
          nodeGrad.addColorStop(0, '#ffffff44');
          nodeGrad.addColorStop(0.35, ownerDef.color);
          nodeGrad.addColorStop(1, '#091512');
          ctx.fillStyle = ownerDef.color;
          ctx.fill();
          ctx.fillStyle = nodeGrad;
          ctx.fill();
        } else {
          ctx.fillStyle = isEligiblePlacement ? '#64748b' : '#475569';
          ctx.fill();
        }
        ctx.restore();

        ctx.beginPath();
        ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
        ctx.lineWidth = node.isCapital
          ? isActiveLayer2Node
            ? 3.2
            : 2.8
          : isEligiblePlacement || isActiveLayer2Node
            ? 2.4
            : 1.8;
        ctx.strokeStyle = node.isCapital || isEligiblePlacement ? '#fde68a' : '#e2e8f0';
        ctx.stroke();

        // Consolidation progress arc
        if (node.consolidationHoursLeft > 0) {
          const pct = Math.max(0.05, node.consolidationHoursLeft / 72);
          ctx.beginPath();
          ctx.arc(node.x, node.y, r + 3.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }

        // Node glyph / crest
        ctx.fillStyle = '#ffffff';
        ctx.font = isActiveLayer2Node
          ? node.isCapital
            ? '700 16px sans-serif'
            : '700 13px sans-serif'
          : node.isCapital
            ? '700 13px sans-serif'
            : '700 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          ownerDef && node.isCapital ? ownerDef.crest : NODE_TYPE_GLYPH[node.type] ?? '•',
          node.x,
          node.y + 0.5,
        );

        // Node Label (always shown for active faction nodes in Layer 2; tiered by zoom in Layer 1)
        const isCapitalNode = node.isCapital || node.type === 'ibukota';
        const isImportantNode = node.type === 'pelabuhan' || node.type === 'lumbung';
        const showNodeLabel =
          isEligiblePlacement ||
          (isPlacement && node.id === playerCapId) ||
          isActiveLayer2Node ||
          (!isPlacement &&
            (isCapitalNode ||
              isSelected ||
              isHovered ||
              (cam.zoom >= LABEL_ZOOM_IMPORTANT && isImportantNode) ||
              cam.zoom >= LABEL_ZOOM_ALL));

        if (showNodeLabel) {
          const baseLabel = node.name.split(' (')[0];
          const label = isPlacement && node.id === playerCapId ? `${baseLabel} (Ibukota)` : baseLabel;
          ctx.font =
            node.isCapital || isEligiblePlacement || isActiveLayer2Node
              ? '700 11px "Plus Jakarta Sans", sans-serif'
              : '600 10px "Plus Jakarta Sans", sans-serif';
          const tw = ctx.measureText(label).width;
          ctx.fillStyle = 'rgba(7, 25, 22, 0.88)';
          ctx.beginPath();
          ctx.roundRect(node.x - tw / 2 - 6, node.y + r + 3, tw + 12, 15, 6);
          ctx.fill();
          ctx.strokeStyle =
            node.isCapital || isEligiblePlacement
              ? 'rgba(242, 207, 126, 0.65)'
              : isActiveLayer2Node
                ? 'rgba(242, 207, 126, 0.4)'
                : 'rgba(255,255,255,0.16)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = node.isCapital || isEligiblePlacement ? '#f2cf7e' : '#f4ead5';
          ctx.fillText(label, node.x, node.y + r + 10.5);

          // Layer 2 active faction detail summary: total garrison + main building icon & level
          if (isActiveLayer2Node) {
            const garrisonTotal = totalTroops(node.garrison);
            const mainBuilding = getPrimaryBuildingSummary(node);
            const summaryText = `🛡 ${garrisonTotal} • ${mainBuilding.icon} Lv.${mainBuilding.level}`;
            ctx.font = '600 9px "Plus Jakarta Sans", sans-serif';
            const sw = ctx.measureText(summaryText).width;
            const summaryY = node.y + r + 20;
            ctx.fillStyle = 'rgba(7, 25, 22, 0.86)';
            ctx.beginPath();
            ctx.roundRect(node.x - sw / 2 - 5, summaryY, sw + 10, 14, 5);
            ctx.fill();
            ctx.strokeStyle = 'rgba(212, 168, 83, 0.42)';
            ctx.lineWidth = 0.9;
            ctx.stroke();
            ctx.fillStyle = '#e2e8f0';
            ctx.fillText(summaryText, node.x, summaryY + 7);
          }
        }

        // Player Vassal badge
        if (node.ownerFactionId && s.vassals[node.ownerFactionId]?.overlordFactionId === s.playerFactionId) {
          ctx.fillStyle = '#a855f7';
          ctx.font = '700 9px sans-serif';
          ctx.fillText('VASSAL', node.x, node.y - r - 6);
        }

        // Terrain mini-badge (top-left of node)
        const tDef = TERRAIN_DEFS[node.terrain];
        if (tDef && (showTerrain || isSelected || isHovered || cam.zoom >= 0.7)) {
          ctx.fillStyle = 'rgba(7, 25, 22, 0.88)';
          ctx.strokeStyle = tDef.color;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(node.x - r - 2, node.y - r + 1, 7.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.font = '9px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(tDef.icon, node.x - r - 2, node.y - r + 1.5);
        }

        // Riverside subtle dot (bottom-right of node)
        if (node.riverside) {
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(node.x + r - 1, node.y + r - 1, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // Disaster floating hazard icon
        if (nodeDisaster) {
          ctx.font = '14px sans-serif';
          ctx.fillText(DISASTER_ICON[nodeDisaster.type], node.x + r + 8, node.y - r - 4);
        }

        ctx.restore();
      }

      // 8. Moving Armies & Convoys (Ship silhouettes on sea routes, marching banners on land)
      for (const force of s.movingForces) {
        const currId = force.path[force.currentSegmentIndex];
        const nextId = force.path[force.currentSegmentIndex + 1];
        const a = s.nodes[currId];
        const b = s.nodes[nextId];
        if (!a || !b) continue;

        const segEdge = s.edges.find(
          (e) => (e.from === currId && e.to === nextId) || (e.to === currId && e.from === nextId),
        );
        const isSea = segEdge?.type === 'laut' || segEdge?.type === 'sungai';
        const fx = a.x + (b.x - a.x) * force.segmentProgress;
        const fy = a.y + (b.y - a.y) * force.segmentProgress;
        const fDef = FACTIONS_BY_ID[force.factionId];
        const dir = b.x >= a.x ? 1 : -1;

        ctx.save();
        if (
          isLayer2 &&
          layer2FactionId &&
          force.factionId !== layer2FactionId &&
          s.nodes[force.toNodeId]?.ownerFactionId !== layer2FactionId
        ) {
          ctx.globalAlpha = LAYER2_DIM_ALPHA;
        }
        if (isSea) {
          // Drawn Nusantara Jung/Pinisi sailboat silhouette
          ctx.save();
          ctx.translate(fx, fy);
          ctx.scale(dir, 1);
          ctx.fillStyle = '#5c2d12';
          ctx.beginPath();
          ctx.moveTo(-13, 2);
          ctx.lineTo(13, 2);
          ctx.lineTo(8, 8);
          ctx.lineTo(-9, 8);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = SUPPLY_COLORS[force.supplyStatus];
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.fillStyle = force.kind === 'convoy' ? '#fef3c7' : fDef?.color ?? '#f97316';
          ctx.beginPath();
          ctx.moveTo(-1, -13);
          ctx.lineTo(10, 1);
          ctx.lineTo(-1, 1);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else {
          // Shield / marching column emblem
          ctx.beginPath();
          ctx.arc(fx, fy, 10, 0, Math.PI * 2);
          ctx.fillStyle = force.kind === 'convoy' ? '#15803d' : fDef?.color ?? '#f97316';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = SUPPLY_COLORS[force.supplyStatus];
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.font = '11px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(force.kind === 'convoy' ? '📦' : '⚔', fx, fy + 0.5);
        }

        const countLabel = force.kind === 'convoy' ? 'Konvoi' : `${totalTroops(force.troops)}`;
        ctx.font = '700 9px sans-serif';
        ctx.fillStyle = 'rgba(0,0,0,0.8)';
        ctx.beginPath();
        ctx.roundRect(fx - 18, fy - 24, 36, 13, 4);
        ctx.fill();
        ctx.fillStyle = '#fef3c7';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(countLabel, fx, fy - 17.5);
        ctx.restore();
      }

      // 9. Battle Clash Shockwave Effects
      const nowMs = Date.now();
      for (const fx of s.battleEffects) {
        const ageSec = (nowMs - fx.createdAt) / 1000;
        if (ageSec < 0 || ageSec > 6) continue;
        const ringR = 16 + (ageSec % 1.4) * 26;
        const alpha = Math.max(0, 1 - ageSec / 6);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = fx.victory ? '#22c55e' : '#ef4444';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, ringR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.font = '700 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = fx.victory ? '#86efac' : '#fca5a5';
        ctx.fillText(fx.victory ? '⚔ MENANG!' : '🛡 TERPATAHKAN', fx.x, fx.y - 26 - ageSec * 3);
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const screenToWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { wx: 0, wy: 0 };
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const cam = cameraRef.current;
    return {
      wx: (sx - cam.x) / cam.zoom,
      wy: (sy - cam.y) / cam.zoom,
    };
  };

  const findNodeAt = (wx: number, wy: number): MapNode | null => {
    if (placementMode) {
      let bestEligible: MapNode | null = null;
      let bestEligibleDist = 26;
      for (const node of Object.values(state.nodes)) {
        const d = Math.hypot(node.x - wx, node.y - wy);
        if (eligibleNodeIds?.has(node.id)) {
          if (d < bestEligibleDist) {
            bestEligibleDist = d;
            bestEligible = node;
          }
        }
      }
      if (bestEligible) return bestEligible;

      // Block clicking directly on any non-eligible node
      for (const node of Object.values(state.nodes)) {
        if (!eligibleNodeIds?.has(node.id) && Math.hypot(node.x - wx, node.y - wy) < 18) {
          return null;
        }
      }

      // Optional land-cell fallback strictly limited to eligible nodes
      const owner = cellOwnerRef.current;
      const { gw, gh } = cellGridDimsRef.current;
      if (owner && gw > 0 && gh > 0) {
        const gx = Math.floor(wx / OVERLAY_CELL);
        const gy = Math.floor(wy / OVERLAY_CELL);
        if (gx >= 0 && gx < gw && gy >= 0 && gy < gh) {
          const idx = owner[gy * gw + gx];
          if (idx >= 0) {
            const nid = nodeIdsRef.current[idx];
            if (nid && eligibleNodeIds?.has(nid) && state.nodes[nid]) {
              return state.nodes[nid];
            }
          }
        }
      }
      return null;
    }

    const activeLayer = layerRef.current;
    const isLayer2 = !placementMode && activeLayer.mode === 'fraksi' && Boolean(activeLayer.factionId);
    const layer2FactionId = isLayer2 ? activeLayer.factionId : null;

    let best: MapNode | null = null;
    let bestDist = isLayer2 ? 26 : 22;
    for (const node of Object.values(state.nodes)) {
      if (isLayer2 && node.ownerFactionId !== layer2FactionId) continue;
      const d = Math.hypot(node.x - wx, node.y - wy);
      if (d < bestDist) {
        bestDist = d;
        best = node;
      }
    }
    if (best) return best;

    // Fallback: click anywhere on land territory to select its region (blocked for dimmed factions in Layer 2)
    const owner = cellOwnerRef.current;
    const { gw, gh } = cellGridDimsRef.current;
    if (owner && gw > 0 && gh > 0) {
      const gx = Math.floor(wx / OVERLAY_CELL);
      const gy = Math.floor(wy / OVERLAY_CELL);
      if (gx >= 0 && gx < gw && gy >= 0 && gy < gh) {
        const idx = owner[gy * gw + gx];
        if (idx >= 0) {
          const nid = nodeIdsRef.current[idx];
          const landNode = nid ? state.nodes[nid] : undefined;
          if (landNode && (!isLayer2 || landNode.ownerFactionId === layer2FactionId)) {
            return landNode;
          }
        }
      }
    }
    return null;
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    cancelCameraAnim();
    const cam = cameraRef.current;
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      camX: cam.x,
      camY: cam.y,
    };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    const { wx, wy } = screenToWorld(e.clientX, e.clientY);
    const hit = findNodeAt(wx, wy);
    setHoveredNodeId(hit ? hit.id : null);

    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 5) dragRef.current.moved = true;
    setCamera((prev) => ({
      ...prev,
      x: dragRef.current.camX + dx,
      y: dragRef.current.camY + dy,
    }));
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    if (wasMoved) return;

    const { wx, wy } = screenToWorld(e.clientX, e.clientY);
    const hit = findNodeAt(wx, wy);

    if (placementMode) {
      if (hit && eligibleNodeIds?.has(hit.id)) {
        onSelectNode(hit.id);
      }
      return;
    }

    if (dispatchMode !== 'none') {
      if (hit && hit.id !== selectedNodeId) {
        onDispatchTarget(hit.id);
      } else {
        onCancelDispatch();
      }
      return;
    }

    if (hit) {
      onSelectNode(hit.id);
    }
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    if (placementMode || dispatchMode !== 'none') return;
    const { wx, wy } = screenToWorld(e.clientX, e.clientY);
    const hit = findNodeAt(wx, wy);
    if (!hit) return;

    if (hit.ownerFactionId === state.playerFactionId) {
      onEnterCity(hit.id);
    } else {
      onSelectNode(hit.id);
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    zoomAtScreenPoint(cameraRef.current.zoom * factor, mx, my);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      touchRef.current = {
        mode: 'pinch',
        startX: 0,
        startY: 0,
        camX: cameraRef.current.x,
        camY: cameraRef.current.y,
        moved: true,
        pinchLastDist: dist,
      };
      return;
    }
    if (e.touches.length === 1) {
      cancelCameraAnim();
      const t0 = e.touches[0];
      const cam = cameraRef.current;
      touchRef.current = {
        mode: 'pan',
        startX: t0.clientX,
        startY: t0.clientY,
        camX: cam.x,
        camY: cam.y,
        moved: false,
        pinchLastDist: 0,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (e.touches.length >= 2) {
      e.preventDefault();
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      if (touchRef.current.mode !== 'pinch') {
        touchRef.current.mode = 'pinch';
        touchRef.current.pinchLastDist = dist;
        return;
      }
      if (touchRef.current.pinchLastDist > 0 && dist > 0) {
        const rect = canvas.getBoundingClientRect();
        const midX = (t0.clientX + t1.clientX) * 0.5 - rect.left;
        const midY = (t0.clientY + t1.clientY) * 0.5 - rect.top;
        const factor = dist / touchRef.current.pinchLastDist;
        touchRef.current.pinchLastDist = dist;
        zoomAtScreenPoint(cameraRef.current.zoom * factor, midX, midY);
      }
      return;
    }

    if (touchRef.current.mode === 'pan' && e.touches.length === 1) {
      const t0 = e.touches[0];
      const dx = t0.clientX - touchRef.current.startX;
      const dy = t0.clientY - touchRef.current.startY;
      if (Math.hypot(dx, dy) > 5) touchRef.current.moved = true;
      setCamera((prev) => ({
        ...prev,
        x: touchRef.current.camX + dx,
        y: touchRef.current.camY + dy,
      }));
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length === 0) {
      touchRef.current.mode = 'none';
      touchRef.current.pinchLastDist = 0;
    } else if (e.touches.length === 1) {
      const t0 = e.touches[0];
      const cam = cameraRef.current;
      touchRef.current = {
        mode: 'pan',
        startX: t0.clientX,
        startY: t0.clientY,
        camX: cam.x,
        camY: cam.y,
        moved: true,
        pinchLastDist: 0,
      };
    }
  };

  const handleZoomButton = (factor: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    zoomAtScreenPoint(cameraRef.current.zoom * factor, rect.width * 0.5, rect.height * 0.5);
  };

  const activeLayer2FactionDef = activeLayer2FactionId
    ? FACTIONS_BY_ID[activeLayer2FactionId] ?? null
    : null;

  const hoveredNode = hoveredNodeId ? state.nodes[hoveredNodeId] : null;
  const hoveredFaction = hoveredNode?.ownerFactionId
    ? FACTIONS_BY_ID[hoveredNode.ownerFactionId]
    : null;
  const playerForces = state.movingForces.filter((f) => f.factionId === state.playerFactionId);
  const hasPlayerNodes = useMemo(
    () => Object.values(state.nodes).some((n) => n.ownerFactionId === state.playerFactionId),
    [state.nodes, state.playerFactionId],
  );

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
        onDoubleClick={handleDoubleClick}
        onMouseLeave={() => {
          dragRef.current.active = false;
          setHoveredNodeId(null);
        }}
        onWheel={handleWheel}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          touchAction: 'none',
          cursor: dispatchMode !== 'none' ? 'crosshair' : hoveredNodeId ? 'pointer' : 'grab',
        }}
      />

      {/* Top-left Breadcrumb + Terrain Layer & Collapsible Terrain Legend Controls */}
      <div
        style={{
          position: 'absolute',
          top: 12,
          left: 14,
          zIndex: 28,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          gap: 8,
        }}
      >
        {!placementMode && (
          <nav
            aria-label="Navigasi Layer Peta"
            className="panel-surface"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '5px 10px',
              borderRadius: 9,
              fontSize: 11.5,
              maxWidth: 410,
              boxShadow: '0 6px 18px rgba(0,0,0,0.4)',
            }}
          >
            {activeLayer2FactionDef ? (
              <>
                <button
                  onClick={() => exitToNusantaraLayer(LAYER_TRANSITION_MS)}
                  title="Kembali ke Peta Nusantara (Layer 1)"
                  style={{
                    background: 'transparent',
                    border: 'none',
                    padding: '1px 4px',
                    borderRadius: 5,
                    cursor: 'pointer',
                    color: 'var(--parchment-muted)',
                    fontSize: 11.5,
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                  }}
                >
                  <Globe size={13} />
                  Nusantara
                </button>
                <ChevronRight size={13} style={{ color: 'var(--parchment-muted)', flexShrink: 0 }} />
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontWeight: 700,
                    color: 'var(--gold-bright)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 99,
                      background: activeLayer2FactionDef.color,
                      boxShadow: `0 0 6px ${activeLayer2FactionDef.color}`,
                      display: 'inline-block',
                      flexShrink: 0,
                    }}
                  />
                  <span>{activeLayer2FactionDef.crest}</span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {activeLayer2FactionDef.name}
                  </span>
                </span>
              </>
            ) : (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  fontWeight: 700,
                  color: 'var(--gold-bright)',
                  padding: '1px 2px',
                }}
              >
                <Globe size={13} />
                Nusantara
              </span>
            )}
          </nav>
        )}
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            onClick={() => setShowTerrainOverlay((v) => !v)}
            className="btn-ghost"
            style={{
              padding: '6px 10px',
              borderRadius: 8,
              fontSize: 11,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              borderColor: showTerrainOverlay ? 'var(--gold-bright)' : undefined,
              color: showTerrainOverlay ? 'var(--gold-bright)' : undefined,
            }}
          >
            <Layers size={14} />
            Lapisan Terrain {showTerrainOverlay ? 'ON' : 'OFF'}
          </button>
          <button
            onClick={() => setShowFactionOverlay((v) => !v)}
            className="btn-ghost"
            style={{
              padding: '6px 10px',
              borderRadius: 8,
              fontSize: 11,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              borderColor: showFactionOverlay ? 'var(--gold-bright)' : undefined,
              color: showFactionOverlay ? 'var(--gold-bright)' : undefined,
            }}
          >
            <Flag size={14} />
            Wilayah Fraksi {showFactionOverlay ? 'ON' : 'OFF'}
          </button>
          <button
            onClick={() => setShowLegend((v) => !v)}
            className="btn-ghost"
            style={{
              padding: '6px 10px',
              borderRadius: 8,
              fontSize: 11,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              borderColor: showLegend ? 'var(--gold-bright)' : undefined,
              color: showLegend ? 'var(--gold-bright)' : undefined,
            }}
          >
            <BookOpen size={14} />
            Legenda Terrain
          </button>
        </div>

        {showLegend && (
          <div
            className="panel-surface"
            style={{
              width: 310,
              maxHeight: '48vh',
              overflowY: 'auto',
              padding: '10px 12px',
              borderRadius: 12,
              fontSize: 11,
              boxShadow: '0 12px 28px rgba(0,0,0,0.5)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 8,
                paddingBottom: 6,
                borderBottom: '1px solid rgba(212,168,83,0.22)',
              }}
            >
              <div>
                <div className="font-cinzel" style={{ fontSize: 13, fontWeight: 700, color: 'var(--gold-bright)' }}>
                  Legenda Terrain Nusantara
                </div>
                <div style={{ fontSize: 10, color: 'var(--parchment-muted)' }}>
                  Musim aktif: {seasonLabel(getSeason(state))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowLegend(false)}
                className="btn-ghost"
                style={{ padding: 4, borderRadius: 6 }}
                aria-label="Tutup legenda terrain"
                title="Tutup legenda terrain"
              >
                <X size={13} aria-hidden="true" />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {TERRAIN_ORDER.map((tid) => {
                const td = TERRAIN_DEFS[tid];
                return (
                  <div
                    key={tid}
                    style={{
                      padding: '6px 8px',
                      borderRadius: 8,
                      background: 'rgba(6, 22, 19, 0.72)',
                      border: `1px solid ${td.color}55`,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                      <span
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: 3,
                          background: td.color,
                          display: 'inline-block',
                          flexShrink: 0,
                        }}
                      />
                      <span>{td.icon}</span>
                      <span style={{ color: 'var(--gold-bright)' }}>{td.name}</span>
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--parchment-muted)', marginTop: 2, lineHeight: 1.35 }}>
                      {td.rules.join(' • ')}
                    </div>
                  </div>
                );
              })}

              {/* 7th terrain feature: Sungai */}
              <div
                style={{
                  padding: '6px 8px',
                  borderRadius: 8,
                  background: 'rgba(6, 22, 19, 0.72)',
                  border: `1px solid ${RIVER_INFO.color}66`,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 3,
                      background: RIVER_INFO.color,
                      display: 'inline-block',
                      flexShrink: 0,
                    }}
                  />
                  <span>{RIVER_INFO.icon}</span>
                  <span style={{ color: '#7dd3fc' }}>{RIVER_INFO.name}</span>
                </div>
                <div style={{ fontSize: 10, color: 'var(--parchment-muted)', marginTop: 2, lineHeight: 1.35 }}>
                  {RIVER_INFO.rules.join(' • ')}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Dispatch mode banner with terrain-calculated ETA / block reason */}
      {dispatchMode !== 'none' && selectedNodeId && (
        <div
          style={{
            position: 'absolute',
            top: 14,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 20,
            padding: '8px 16px',
            borderRadius: 14,
            background:
              previewRoute && !isRoutePlan(previewRoute)
                ? 'rgba(127, 29, 29, 0.95)'
                : dispatchMode === 'army'
                  ? 'rgba(154, 52, 18, 0.94)'
                  : 'rgba(20, 83, 45, 0.94)',
            border: '1px solid #f2cf7e',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
            maxWidth: 640,
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 600 }}>
            <div>
              {dispatchMode === 'army'
                ? `⚔️ Pilih wilayah tujuan dari ${state.nodes[selectedNodeId]?.name.split(' (')[0]}`
                : `📦 Pilih wilayah milikmu tujuan konvoi logistik`}
            </div>
            {previewRoute && isRoutePlan(previewRoute) && hoveredNode && (
              <div style={{ fontSize: 11, color: '#fde68a', marginTop: 2 }}>
                → {hoveredNode.name.split(' (')[0]} • Estimasi{' '}
                <strong>{previewRoute.totalHours.toFixed(1)} jam</strong>
                {previewRoute.segments[0]?.notes.length
                  ? ` (${previewRoute.segments.flatMap((sg) => sg.notes).slice(0, 2).join(', ')})`
                  : ''}
              </div>
            )}
            {previewRoute && !isRoutePlan(previewRoute) && (
              <div style={{ fontSize: 11, color: '#fecaca', marginTop: 2 }}>
                ✖ {previewRoute.blockedReason}
              </div>
            )}
          </div>
          <button
            onClick={onCancelDispatch}
            className="btn-ghost"
            style={{ padding: '3px 10px', borderRadius: 999, fontSize: 12, flexShrink: 0 }}
          >
            Batal
          </button>
        </div>
      )}

      {/* Map legend */}
      <div
        className="panel-surface"
        style={{
          position: 'absolute',
          bottom: 14,
          left: placementMode ? 14 : 160,
          padding: '6px 10px',
          borderRadius: 10,
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          fontSize: 11,
          zIndex: 15,
        }}
      >
        {placementMode ? (
          <>
            <span style={{ display: 'flex', alignItems: 'center', gap: 5, color: 'var(--gold-bright)', fontWeight: 600 }}>
              <span
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: 99,
                  background: '#fde047',
                  boxShadow: '0 0 8px #facc15',
                  display: 'inline-block',
                }}
              />
              Node Layak (Klik untuk memilih)
            </span>
            <span style={{ color: 'var(--parchment-muted)' }}>|</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 5, color: 'var(--parchment-muted)' }}>
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 99,
                  background: 'rgba(148,163,184,0.45)',
                  display: 'inline-block',
                }}
              />
              Tidak Tersedia
            </span>
          </>
        ) : (
          <>
            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ width: 8, height: 8, borderRadius: 99, background: '#22c55e', display: 'inline-block' }} />
              Aman
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ width: 8, height: 8, borderRadius: 99, background: '#eab308', display: 'inline-block' }} />
              Terancam
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ width: 8, height: 8, borderRadius: 99, background: '#ef4444', display: 'inline-block' }} />
              Terputus
            </span>
            <span style={{ color: 'var(--parchment-muted)' }}>|</span>
            <span style={{ color: 'var(--gold-bright)' }}>
              {state.muson === 'barat' ? '💨 Muson Barat (+35% →T)' : '💨 Muson Timur (+35% ←B)'}
            </span>
          </>
        )}
      </div>

      {/* Hover quick card */}
      {hoveredNode && (
        <div
          className="panel-surface"
          style={{
            position: 'absolute',
            bottom: 58,
            left: placementMode ? 14 : 196,
            padding: '8px 12px',
            borderRadius: 10,
            fontSize: 12,
            zIndex: 15,
            minWidth: 245,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span style={{ fontWeight: 700, color: 'var(--gold-bright)' }}>{hoveredNode.name}</span>
            <span
              style={{
                fontSize: 10,
                padding: '1px 6px',
                borderRadius: 6,
                background: `${TERRAIN_DEFS[hoveredNode.terrain].color}33`,
                border: `1px solid ${TERRAIN_DEFS[hoveredNode.terrain].color}88`,
                color: '#f8fafc',
                whiteSpace: 'nowrap',
              }}
            >
              {TERRAIN_DEFS[hoveredNode.terrain].icon} {TERRAIN_DEFS[hoveredNode.terrain].name}
            </span>
          </div>
          {placementMode ? (
            <>
              <div style={{ color: 'var(--parchment-muted)', fontSize: 11, marginTop: 4 }}>
                Produksi:{' '}
                {(Object.entries(hoveredNode.baseProduction) as [ResourceType, number][])
                  .filter(([, v]) => v > 0)
                  .map(([k, v]) => `${RESOURCE_ICON[k]} ${v}`)
                  .join(' • ')}
              </div>
              <div style={{ marginTop: 4, fontSize: 10.5, color: '#fde047', fontWeight: 600 }}>
                ✨ Klik untuk meninjau & dirikan desa awal
              </div>
            </>
          ) : (
            <>
              <div style={{ color: 'var(--parchment-muted)', fontSize: 11, marginTop: 3 }}>
                {hoveredFaction ? `${hoveredFaction.crest} ${hoveredFaction.name}` : 'Wilayah Netral'} •{' '}
                Garnisun {totalTroops(hoveredNode.garrison)} • Supply{' '}
                <strong style={{ color: SUPPLY_COLORS[hoveredNode.supplyStatus] }}>
                  {hoveredNode.supplyStatus.toUpperCase()}
                </strong>
              </div>
              {(hoveredNode.riverside || hoveredNode.coastal || hoveredNode.mountainPass) && (
                <div style={{ display: 'flex', gap: 6, marginTop: 4, fontSize: 10, color: '#7dd3fc' }}>
                  {hoveredNode.riverside && <span>〰️ Tepi Sungai</span>}
                  {hoveredNode.coastal && <span>⚓ Pesisir</span>}
                  {hoveredNode.mountainPass && <span style={{ color: '#fde68a' }}>⛰️ Celah Gunung</span>}
                </div>
              )}
              {hoveredNode.ownerFactionId === state.playerFactionId && (
                <div style={{ marginTop: 4, fontSize: 10.5, color: 'var(--gold-bright)', fontWeight: 600 }}>
                  {hoveredNode.id === state.playerVillage.homeNodeId
                    ? '🏠 Klik 2x untuk masuk Desaku'
                    : '🏘️ Klik 2x untuk masuk kota'}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Active Marches HUD */}
      {playerForces.length > 0 && (
        <div
          className="panel-surface map-shift-control"
          style={{
            position: 'absolute',
            bottom: 58,
            right: 16,
            width: 240,
            padding: '8px 10px',
            borderRadius: 10,
            fontSize: 11,
            zIndex: 15,
            transform: selectedNodeId ? 'translateX(-340px)' : 'translateX(0)',
            transition: 'transform 0.15s ease',
          }}
        >
          <div style={{ fontWeight: 700, color: 'var(--gold-bright)', marginBottom: 6 }}>
            ⚔️ Ekspedisi Aktif ({playerForces.length})
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {playerForces.slice(0, 3).map((pf) => {
              const totalSegs = Math.max(1, pf.path.length - 1);
              const pct = Math.min(
                100,
                Math.round(((pf.currentSegmentIndex + pf.segmentProgress) / totalSegs) * 100),
              );
              const dst = state.nodes[pf.toNodeId]?.name.split(' (')[0] ?? pf.toNodeId;
              return (
                <div key={pf.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10 }}>
                    <span>
                      {pf.kind === 'convoy' ? '📦 Konvoi' : `⚔ ${totalTroops(pf.troops)}`} → {dst}
                    </span>
                    <span style={{ color: '#86efac' }}>{pct}%</span>
                  </div>
                  <div style={{ height: 4, borderRadius: 99, background: 'rgba(255,255,255,0.12)', marginTop: 2, overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${pct}%`,
                        height: '100%',
                        background: pf.kind === 'convoy' ? '#22c55e' : '#f59e0b',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Zoom buttons */}
      <div
        className="map-shift-control"
        style={{
          position: 'absolute',
          bottom: 14,
          right: 16,
          display: 'flex',
          gap: 6,
          zIndex: 15,
          transform: selectedNodeId ? 'translateX(-340px)' : 'translateX(0)',
          transition: 'transform 0.15s ease',
        }}
      >
        <button
          type="button"
          onClick={() => handleZoomButton(1.15)}
          className="btn-ghost"
          aria-label="Perbesar peta"
          title="Perbesar peta"
          style={{ padding: 8, borderRadius: 8 }}
        >
          <ZoomIn size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => handleZoomButton(0.85)}
          className="btn-ghost"
          aria-label="Perkecil peta"
          title="Perkecil peta"
          style={{ padding: 8, borderRadius: 8 }}
        >
          <ZoomOut size={16} aria-hidden="true" />
        </button>
        <button
          onClick={() => focusPlayerTerritory(LAYER_TRANSITION_MS)}
          disabled={!hasPlayerNodes}
          className="btn-ghost"
          title={
            hasPlayerNodes
              ? placementMode
                ? 'Fokus kamera ke seluruh wilayah fraksimu'
                : 'Masuk Layer 2 wilayah fraksimu'
              : 'Fraksimu belum memiliki wilayah'
          }
          style={{
            padding: '6px 10px',
            borderRadius: 8,
            fontSize: 11,
            display: 'flex',
            alignItems: 'center',
            gap: 5,
          }}
        >
          <Crosshair size={15} />
          Fokus Wilayah
        </button>
        <button
          onClick={resetOverview}
          className="btn-ghost"
          title="Lihat Seluruh Nusantara"
          style={{ padding: '6px 10px', borderRadius: 8, fontSize: 11, display: 'flex', alignItems: 'center', gap: 5 }}
        >
          <LocateFixed size={15} />
          Seluruh Nusantara
        </button>
      </div>
    </div>
  );
};
