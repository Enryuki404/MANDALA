import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpCircle,
  Award,
  Crown,
  HandHeart,
  PackageCheck,
  Shield,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { UNIT_COSTS, VILLAGE_BUILDING_META, totalTroops } from '../game/engine';
import { FACTIONS_BY_ID } from '../game/factions';
import { GameState, UnitType, VillageBuildingId } from '../game/types';

interface VillageViewCanvasProps {
  state: GameState;
  onUpgradeBuilding: (buildingId: VillageBuildingId) => void;
  onHarvestBuilding: (buildingId: VillageBuildingId) => void;
  onHarvestAll: () => void;
  onDonateSupply: () => void;
  onRecruitHome: (unit: UnitType, amount: number) => void;
  onOpenMusyawarah: () => void;
}

const VILLAGE_VW = 1200;
const VILLAGE_VH = 700;

interface PlotPos {
  id: VillageBuildingId;
  x: number;
  y: number;
}

const PLOTS: PlotPos[] = [
  { id: 'pendopo', x: 585, y: 295 },
  { id: 'benteng', x: 350, y: 185 },
  { id: 'barak', x: 785, y: 195 },
  { id: 'jati', x: 255, y: 315 },
  { id: 'pandai_besi', x: 425, y: 425 },
  { id: 'lumbung', x: 735, y: 390 },
  { id: 'sawah', x: 265, y: 505 },
  { id: 'pasar', x: 590, y: 495 },
  { id: 'pelabuhan', x: 935, y: 520 },
];

const UNIT_BUTTONS: { key: UnitType; label: string; batch: number }[] = [
  { key: 'infanteri', label: 'Infanteri (+10)', batch: 10 },
  { key: 'pemanah', label: 'Pemanah (+10)', batch: 10 },
  { key: 'kavaleri', label: 'Kavaleri (+5)', batch: 5 },
  { key: 'meriam', label: 'Meriam (+3)', batch: 3 },
  { key: 'armada', label: 'Kapal Jung (+5)', batch: 5 },
];

export const VillageViewCanvas: React.FC<VillageViewCanvasProps> = ({
  state,
  onUpgradeBuilding,
  onHarvestBuilding,
  onHarvestAll,
  onDonateSupply,
  onRecruitHome,
  onOpenMusyawarah,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [selectedBuildingId, setSelectedBuildingId] = useState<VillageBuildingId | null>('pendopo');
  const [hoveredId, setHoveredId] = useState<VillageBuildingId | null>(null);

  const stateRef = useRef(state);
  stateRef.current = state;
  const selRef = useRef(selectedBuildingId);
  selRef.current = selectedBuildingId;
  const hovRef = useRef(hoveredId);
  hovRef.current = hoveredId;

  const transformRef = useRef({ scale: 1, offsetX: 0, offsetY: 0 });

  useEffect(() => {
    let rafId = 0;

    // Animated tiny villagers walking between village buildings
    const walkers = [
      { from: 0, to: 7, t: 0.2, speed: 0.14, shirt: '#fef08a' },
      { from: 6, to: 5, t: 0.65, speed: 0.11, shirt: '#93c5fd' },
      { from: 3, to: 4, t: 0.4, speed: 0.12, shirt: '#fca5a5' },
      { from: 7, to: 8, t: 0.85, speed: 0.13, shirt: '#86efac' },
      { from: 0, to: 2, t: 0.1, speed: 0.16, shirt: '#fdba74' },
    ];

    const trees: [number, number, number][] = [
      [110, 120, 18],
      [155, 165, 16],
      [95, 245, 20],
      [135, 360, 17],
      [215, 130, 19],
      [485, 125, 16],
      [675, 118, 18],
      [940, 135, 19],
      [1045, 195, 21],
      [995, 295, 17],
      [120, 610, 18],
      [420, 620, 16],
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

      // Cover/contain hybrid so full village fits nicely with generous green surroundings
      const scale = Math.min(rect.width / VILLAGE_VW, rect.height / VILLAGE_VH);
      const offsetX = (rect.width - VILLAGE_VW * scale) / 2;
      const offsetY = (rect.height - VILLAGE_VH * scale) / 2;
      transformRef.current = { scale, offsetX, offsetY };

      const s = stateRef.current;
      const def = FACTIONS_BY_ID[s.playerFactionId];
      const homeDisaster = s.activeDisasters.find((d) => d.nodeId === s.playerVillage.homeNodeId);

      ctx.save();
      ctx.scale(dpr, dpr);

      // Outer backdrop matching emerald lawn
      ctx.fillStyle = '#0d3629';
      ctx.fillRect(0, 0, rect.width, rect.height);

      ctx.translate(offsetX, offsetY);
      ctx.scale(scale, scale);

      // 1. Lush Village Ground
      const groundGrad = ctx.createLinearGradient(0, 0, VILLAGE_VW, VILLAGE_VH);
      groundGrad.addColorStop(0, '#1d5c40');
      groundGrad.addColorStop(0.55, '#256c47');
      groundGrad.addColorStop(1, '#2b6a48');
      ctx.fillStyle = groundGrad;
      ctx.fillRect(0, 0, VILLAGE_VW, VILLAGE_VH);

      // Soft hill contours
      ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
      ctx.beginPath();
      ctx.ellipse(320, 140, 290, 120, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(620, 290, 240, 130, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2. Coastal Sea (Bottom-Right) & Winding River
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(810, 700);
      ctx.quadraticCurveTo(905, 575, 1020, 495);
      ctx.quadraticCurveTo(1110, 445, 1200, 430);
      ctx.lineTo(1200, 700);
      ctx.closePath();
      const seaGrad = ctx.createLinearGradient(850, 450, 1200, 700);
      seaGrad.addColorStop(0, '#0e7490');
      seaGrad.addColorStop(1, '#083344');
      ctx.fillStyle = seaGrad;
      ctx.fill();

      // Sandy shoreline
      ctx.strokeStyle = '#d6b87c';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(810, 700);
      ctx.quadraticCurveTo(905, 575, 1020, 495);
      ctx.quadraticCurveTo(1110, 445, 1200, 430);
      ctx.stroke();

      // Winding River feeding into the bay
      ctx.strokeStyle = '#0ea5e9';
      ctx.lineWidth = 28;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(760, 0);
      ctx.quadraticCurveTo(690, 165, 835, 310);
      ctx.quadraticCurveTo(940, 415, 920, 560);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(186, 230, 253, 0.4)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(760, 0);
      ctx.quadraticCurveTo(690, 165, 835, 310);
      ctx.quadraticCurveTo(940, 415, 920, 560);
      ctx.stroke();
      ctx.restore();

      // 3. Terraced Rice Paddies background behind Sawah
      ctx.save();
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#4d7c0f' : '#65a30d';
        ctx.strokeStyle = '#a3e635';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(145 + i * 10, 468 + i * 24, 215 - i * 18, 20, 8);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();

      // 4. Dirt Footpaths connecting village plots
      ctx.save();
      ctx.strokeStyle = '#b08956';
      ctx.lineWidth = 16;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const pathPairs: [number, number][] = [
        [0, 1],
        [0, 2],
        [0, 3],
        [0, 4],
        [0, 5],
        [0, 7],
        [3, 6],
        [4, 6],
        [4, 7],
        [5, 7],
        [7, 8],
      ];
      for (const [ia, ib] of pathPairs) {
        const a = PLOTS[ia];
        const b = PLOTS[ib];
        ctx.beginPath();
        ctx.moveTo(a.x, a.y + 18);
        ctx.lineTo(b.x, b.y + 18);
        ctx.stroke();
      }
      ctx.restore();

      // Wooden bridge where path crosses river (approx 835, 360)
      ctx.fillStyle = '#78350f';
      ctx.fillRect(808, 330, 52, 18);
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2;
      ctx.strokeRect(808, 330, 52, 18);

      // Bobbing Nusantara Perahu near Pelabuhan
      const bob = Math.sin(now / 450) * 4;
      ctx.save();
      ctx.translate(1045, 580 + bob);
      ctx.fillStyle = '#7c2d12';
      ctx.beginPath();
      ctx.moveTo(-28, 0);
      ctx.lineTo(28, 0);
      ctx.lineTo(18, 12);
      ctx.lineTo(-18, 12);
      ctx.closePath();
      ctx.fill();
      // Sail in faction color
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.moveTo(0, -34);
      ctx.lineTo(22, -6);
      ctx.lineTo(0, -6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 5. Perimeter trees
      for (const [tx, ty, tr] of trees) {
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.ellipse(tx + 3, ty + tr * 0.7, tr * 0.9, tr * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#14532d';
        ctx.beginPath();
        ctx.arc(tx, ty, tr, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#166534';
        ctx.beginPath();
        ctx.arc(tx - 4, ty - 4, tr * 0.72, 0, Math.PI * 2);
        ctx.fill();
      }

      // 6. Animated tiny villagers walking along paths
      for (const w of walkers) {
        w.t = (w.t + 0.0025 * w.speed * 10) % 1;
        const pa = PLOTS[w.from];
        const pb = PLOTS[w.to];
        const ping = w.t <= 0.5 ? w.t * 2 : (1 - w.t) * 2;
        const vx = pa.x + (pb.x - pa.x) * ping;
        const vy = pa.y + 18 + (pb.y - pa.y) * ping;

        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath();
        ctx.ellipse(vx, vy + 5, 4, 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = w.shirt;
        ctx.beginPath();
        ctx.arc(vx, vy, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(vx, vy - 4.5, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // 7. Render the 9 Village Building Plots
      const bounce = Math.sin(now / 260) * 4;
      for (const plot of PLOTS) {
        const bState = s.playerVillage.buildings[plot.id];
        const meta = VILLAGE_BUILDING_META[plot.id];
        const lvl = bState.level;
        const isSel = selRef.current === plot.id;
        const isHov = hovRef.current === plot.id;

        ctx.save();

        // Plot ground pad
        ctx.beginPath();
        ctx.ellipse(plot.x, plot.y + 22, 56, 28, 0, 0, Math.PI * 2);
        ctx.fillStyle = lvl === 0 ? 'rgba(120, 95, 58, 0.5)' : 'rgba(20, 42, 33, 0.55)';
        ctx.fill();
        if (isSel || isHov) {
          ctx.strokeStyle = isSel ? '#f2cf7e' : 'rgba(242, 207, 126, 0.65)';
          ctx.lineWidth = isSel ? 3.5 : 2;
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(212, 168, 83, 0.35)';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }

        if (lvl === 0) {
          // Unbuilt staked construction plot
          ctx.strokeStyle = '#d4a853';
          ctx.setLineDash([5, 4]);
          ctx.lineWidth = 2;
          ctx.strokeRect(plot.x - 28, plot.y - 16, 56, 36);
          ctx.setLineDash([]);
          ctx.fillStyle = '#fde68a';
          ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`+ Bangun`, plot.x, plot.y + 5);
        } else {
          // Architectural Nusantara building scaled by level
          const w = 52 + lvl * 6;
          const h = 28 + lvl * 4;
          const roofColor =
            lvl >= 4 ? '#b45309' : lvl >= 2 ? '#9a3412' : '#78350f';
          const trimColor = lvl >= 4 ? '#fde047' : '#d4a853';

          // Walls
          ctx.fillStyle = lvl >= 3 ? '#f3e3c3' : '#d6b88d';
          ctx.fillRect(plot.x - w / 2, plot.y - h / 2 + 8, w, h - 6);
          ctx.strokeStyle = '#451a03';
          ctx.lineWidth = 1.8;
          ctx.strokeRect(plot.x - w / 2, plot.y - h / 2 + 8, w, h - 6);

          // Nusantara Joglo / Tiered Roof
          ctx.fillStyle = roofColor;
          ctx.beginPath();
          ctx.moveTo(plot.x - w / 2 - 10, plot.y - h / 2 + 12);
          ctx.lineTo(plot.x, plot.y - h / 2 - 16 - lvl * 3);
          ctx.lineTo(plot.x + w / 2 + 10, plot.y - h / 2 + 12);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = trimColor;
          ctx.lineWidth = 2;
          ctx.stroke();

          // Second royal tier roof for Pendopo or Lv.3+
          if (plot.id === 'pendopo' || lvl >= 3) {
            ctx.fillStyle = def.color;
            ctx.beginPath();
            ctx.moveTo(plot.x - 18, plot.y - h / 2 - 4);
            ctx.lineTo(plot.x, plot.y - h / 2 - 24 - lvl * 3);
            ctx.lineTo(plot.x + 18, plot.y - h / 2 - 4);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#fef08a';
            ctx.lineWidth = 1.6;
            ctx.stroke();
          }

          // Forge smoke if Pandai Besi is active
          if (plot.id === 'pandai_besi') {
            const smokeY = (now / 40) % 24;
            ctx.fillStyle = `rgba(226, 232, 240, ${0.45 - smokeY / 60})`;
            ctx.beginPath();
            ctx.arc(plot.x + 16, plot.y - 26 - smokeY, 5 + smokeY * 0.18, 0, Math.PI * 2);
            ctx.fill();
          }

          // Building icon on facade
          ctx.font = '18px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(meta.icon, plot.x, plot.y + 8);
        }

        // Building Title + Level Pill
        const label = `${meta.name.split(' ')[0]} Lv.${lvl}`;
        ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = 'rgba(7, 25, 22, 0.88)';
        ctx.beginPath();
        ctx.roundRect(plot.x - tw / 2 - 8, plot.y + 32, tw + 16, 18, 99);
        ctx.fill();
        ctx.strokeStyle = lvl > 0 ? 'rgba(212, 168, 83, 0.5)' : 'rgba(255,255,255,0.2)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = lvl > 0 ? '#fef3c7' : '#cbd5e1';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, plot.x, plot.y + 41);

        // Floating Harvest Bubble when ready
        if (bState.pendingHarvest >= 1 && meta.harvestResource) {
          const amt = Math.floor(bState.pendingHarvest);
          const bx = plot.x;
          const by = plot.y - 42 + bounce;
          ctx.fillStyle = '#fef3c7';
          ctx.strokeStyle = '#b45309';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(bx - 30, by - 13, 60, 24, 12);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#451a03';
          ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
          ctx.fillText(`${meta.icon} +${amt}`, bx, by - 1);
        }

        ctx.restore();
      }

      // Disaster atmospheric tint over village if home node hit
      if (homeDisaster) {
        ctx.fillStyle = 'rgba(234, 88, 12, 0.14)';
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
      if (Math.hypot(p.x - vx, p.y - vy) <= 58) return p;
    }
    return null;
  };

  const handleCanvasClick = (e: React.MouseEvent) => {
    const hit = hitTestPlot(e.clientX, e.clientY);
    if (!hit) return;
    const bState = state.playerVillage.buildings[hit.id];
    if (bState && bState.pendingHarvest >= 1) {
      onHarvestBuilding(hit.id);
    }
    setSelectedBuildingId(hit.id);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    const hit = hitTestPlot(e.clientX, e.clientY);
    setHoveredId(hit ? hit.id : null);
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
        onClick={handleCanvasClick}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoveredId(null)}
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          cursor: hoveredId ? 'pointer' : 'default',
        }}
      />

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
          onClick={onHarvestAll}
          className="btn-gold"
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
          className="panel-surface"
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
                    onClick={() => onUpgradeBuilding(selectedBuildingId)}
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
                    onClick={onDonateSupply}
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
