import React from 'react';
import {
  Crosshair,
  Droplets,
  Gem,
  Hammer,
  Home,
  Landmark,
  Lock,
  Mountain,
  PackageCheck,
  Shield,
  Sprout,
  Swords,
  Trees,
  Truck,
  Wheat,
  Wrench,
  X,
} from 'lucide-react';
import {
  BUILDING_COSTS,
  UNIT_COSTS,
  VILLAGE_GRID_COLS,
  VILLAGE_GRID_ROWS,
  VILLAGE_TIER_LABELS,
  findBestAttackSource,
  getFactionNodes,
  getNodeBalaiLevel,
  getNodeDeposits,
  getRelation,
  getVillageBuilderSlotCount,
  normalizeVillageTier,
  previewBattle,
  totalTroops,
} from '../game/engine';
import { FACTIONS_BY_ID } from '../game/factions';
import { DEPOSIT_META, DEPOSIT_ORDER, TERRAIN_DEFS, VILLAGE_TILE_INFO } from '../game/terrain';
import { BuildingType, DisasterType, GameState, NodeDepositType, UnitType } from '../game/types';
import { TerrainPanel } from './TerrainPanel';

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

const DISASTER_ICONS: Record<DisasterType, string> = {
  gunung_meletus: '🌋',
  gempa_bumi: '💢',
  tsunami: '🌊',
  badai_laut: '⛈️',
  kemarau_panjang: '☀️',
  kebakaran_rumput: '🔥',
  banjir_sungai: '🌧️',
};

interface NodeInspectorProps {
  state: GameState;
  nodeId: string;
  dispatchRatio: number;
  onChangeDispatchRatio: (ratio: number) => void;
  onClose: () => void;
  onUpgradeBuilding: (nodeId: string, b: BuildingType) => void;
  onRecruit: (nodeId: string, unit: UnitType, amount: number) => void;
  onStartDispatchArmy: () => void;
  onStartDispatchConvoy: () => void;
  onAttackSelectedFromNearest: (targetNodeId: string) => void;
  onStabilizeNode: (nodeId: string) => void;
  onSendDisasterRelief: (nodeId: string) => void;
  onBuildBridge: (edgeId: string) => void;
  onDestroyBridge: (edgeId: string) => void;
  onBuildMountainPass: (nodeId: string) => void;
  onOpenMusyawarah: () => void;
  onEnterCity: (nodeId: string) => void;
  onViewFactionTerritory?: (factionId: string) => void;
}

const BUILDING_LABELS: { key: BuildingType; label: string; desc: string }[] = [
  { key: 'sawah', label: 'Sawah & Ladang', desc: '+22% produksi Beras per level' },
  { key: 'lumbung', label: 'Lumbung Supply', desc: 'Menjadi hub suplai wilayah (Jalur Hijau)' },
  { key: 'barak', label: 'Pendopo Latih', desc: 'Pusat pelatihan pasukan' },
  { key: 'benteng', label: 'Benteng / Baluarti', desc: '+25% daya tahan garnisun per level' },
  { key: 'pelabuhan', label: 'Pelabuhan', desc: '+18% Garam/Emas & jadi hub suplai laut' },
];

const UNIT_LABELS: { key: UnitType; label: string }[] = [
  { key: 'infanteri', label: 'Infanteri (+10)' },
  { key: 'pemanah', label: 'Pemanah (+10)' },
  { key: 'kavaleri', label: 'Kavaleri (+5)' },
  { key: 'meriam', label: 'Meriam (+3)' },
  { key: 'armada', label: 'Kapal Jung (+5)' },
];

export const NodeInspector: React.FC<NodeInspectorProps> = ({
  state,
  nodeId,
  dispatchRatio,
  onChangeDispatchRatio,
  onClose,
  onUpgradeBuilding,
  onRecruit,
  onStartDispatchArmy,
  onStartDispatchConvoy,
  onAttackSelectedFromNearest,
  onStabilizeNode,
  onSendDisasterRelief,
  onBuildBridge,
  onDestroyBridge,
  onBuildMountainPass,
  onOpenMusyawarah,
  onEnterCity,
  onViewFactionTerritory,
}) => {
  const node = state.nodes[nodeId];
  if (!node) return null;

  const activeDisaster = state.activeDisasters.find((d) => d.nodeId === nodeId);

  const isPlayerOwned = node.ownerFactionId === state.playerFactionId;
  const ownerDef = node.ownerFactionId ? FACTIONS_BY_ID[node.ownerFactionId] : null;
  const rel = node.ownerFactionId
    ? getRelation(state, state.playerFactionId, node.ownerFactionId)
    : 'damai';
  const playerNodes = getFactionNodes(state, state.playerFactionId);
  const nodeVillage = state.nodeVillages?.[node.id];
  const nodeBalaiLevel = getNodeBalaiLevel(state, node.id);
  const nodeVillageTier = normalizeVillageTier(nodeVillage?.tier);
  const nodeBuilderMax = getVillageBuilderSlotCount(nodeVillageTier);
  const nodeBuilderUsed = nodeVillage?.activeConstructions?.length ?? 0;
  const nodeBuilderFree = Math.max(0, nodeBuilderMax - nodeBuilderUsed);
  const nodeDeposits = getNodeDeposits(state, node.id);
  const depositTotals = DEPOSIT_ORDER.map((type) => {
    const matching = nodeDeposits.filter((d) => d.type === type && d.quantity > 0);
    return {
      type,
      count: matching.length,
      total: matching.reduce((sum, d) => sum + d.quantity, 0),
    };
  }).filter((item) => item.count > 0);

  let tacticalPreview: ReturnType<typeof previewBattle> = null;
  if (!isPlayerOwned) {
    const best = findBestAttackSource(state, node.id, dispatchRatio);
    if (best) {
      tacticalPreview = previewBattle(state, best.fromNodeId, node.id, dispatchRatio);
    }
  }

  const supplyColor =
    node.supplyStatus === 'aman'
      ? '#22c55e'
      : node.supplyStatus === 'terancam'
        ? '#eab308'
        : '#ef4444';

  return (
    <aside
      className="panel-surface drawer-panel"
      style={{
        position: 'absolute',
        top: 12,
        right: 12,
        bottom: 12,
        width: 332,
        borderRadius: 14,
        display: 'flex',
        flexDirection: 'column',
        zIndex: 25,
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: '12px 14px',
          borderBottom: '1px solid var(--border-gold)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          background: 'rgba(0,0,0,0.2)',
        }}
      >
        <div>
          <div style={{ fontSize: 10, color: 'var(--gold)', fontWeight: 700, textTransform: 'uppercase' }}>
            {node.region} • {node.isCapital ? 'IBUKOTA' : node.type.toUpperCase()}
          </div>
          <h3 className="font-display" style={{ margin: '2px 0 0', fontSize: 17, color: 'var(--gold-bright)' }}>
            {node.name}
          </h3>
          <div style={{ fontSize: 11, color: 'var(--parchment-muted)', marginTop: 3 }}>
            Penguasa:{' '}
            <strong style={{ color: ownerDef ? ownerDef.color : '#cbd5e1' }}>
              {ownerDef ? `${ownerDef.crest} ${ownerDef.name}` : 'Wilayah Netral'}
            </strong>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="btn-ghost"
          aria-label="Tutup panel wilayah"
          title="Tutup panel wilayah"
          style={{ padding: 5, borderRadius: 7 }}
        >
          <X size={15} aria-hidden="true" />
        </button>
      </div>

      {/* Body */}
      <div style={{ padding: 14, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {isPlayerOwned && (
          <button
            onClick={() => onEnterCity(node.id)}
            className="btn-gold"
            style={{
              width: '100%',
              padding: '9px 12px',
              borderRadius: 9,
              fontSize: 13,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 7,
              flexShrink: 0,
            }}
          >
            <Home size={15} />
            Masuk Kota
          </button>
        )}

        {node.ownerFactionId && ownerDef && onViewFactionTerritory && (
          <button
            onClick={() => onViewFactionTerritory(node.ownerFactionId!)}
            className="btn-ghost"
            style={{
              width: '100%',
              padding: '8px 12px',
              borderRadius: 9,
              fontSize: 12.5,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 7,
              flexShrink: 0,
              borderColor: `${ownerDef.color}88`,
            }}
          >
            <Crosshair size={14} style={{ color: ownerDef.color }} />
            Lihat Wilayah Fraksi
          </button>
        )}

        {/* Terrain Info Panel (mandatory UI) */}
        <TerrainPanel
          state={state}
          node={node}
          isPlayerOwned={isPlayerOwned}
          onBuildBridge={onBuildBridge}
          onDestroyBridge={onDestroyBridge}
          onBuildMountainPass={onBuildMountainPass}
        />

        {/* Interior Resource Deposits List */}
        {nodeDeposits.length > 0 && (
          <div
            style={{
              background: 'rgba(5, 20, 17, 0.72)',
              border: '1px solid rgba(212, 168, 83, 0.32)',
              borderRadius: 11,
              padding: 10,
              fontSize: 11,
              display: 'flex',
              flexDirection: 'column',
              gap: 7,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span
                style={{
                  fontWeight: 700,
                  color: 'var(--gold-bright)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <Gem size={13} aria-hidden="true" />
                Deposit Sumber Daya Interior
              </span>
              <span style={{ fontSize: 10, color: 'var(--parchment-muted)' }}>
                {nodeDeposits.length} titik • {VILLAGE_GRID_COLS}×{VILLAGE_GRID_ROWS}
              </span>
            </div>

            {/* Grouped summary totals */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
              {depositTotals.map((item) => {
                const meta = DEPOSIT_META[item.type];
                return (
                  <div
                    key={item.type}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '5px 7px',
                      borderRadius: 7,
                      background: 'rgba(0,0,0,0.28)',
                      border: `1px solid ${meta.color}55`,
                    }}
                  >
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        color: 'var(--parchment)',
                        fontSize: 10.5,
                      }}
                    >
                      <span style={{ color: meta.accentColor, display: 'inline-flex' }}>
                        {renderDepositIcon(item.type, 12)}
                      </span>
                      <span>
                        {meta.shortName}{' '}
                        <span style={{ color: 'var(--parchment-muted)', fontSize: 9.5 }}>
                          ({item.count})
                        </span>
                      </span>
                    </span>
                    <strong style={{ color: meta.accentColor, fontSize: 10.5 }}>{item.total}</strong>
                  </div>
                );
              })}
            </div>

            {/* Individual deposit locations & source terrain */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 3,
                paddingTop: 5,
                borderTop: '1px solid rgba(255,255,255,0.08)',
              }}
            >
              {nodeDeposits.map((dep) => {
                const meta = DEPOSIT_META[dep.type];
                const tileInfo = VILLAGE_TILE_INFO[dep.terrainTile];
                return (
                  <div
                    key={dep.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: 10,
                    }}
                  >
                    <span
                      style={{
                        color: 'var(--parchment-muted)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                      }}
                    >
                      <span style={{ color: meta.accentColor, display: 'inline-flex' }}>
                        {renderDepositIcon(dep.type, 11)}
                      </span>
                      <span>
                        {meta.shortName} • {tileInfo.name} ({dep.gx},{dep.gy})
                      </span>
                    </span>
                    <strong style={{ color: meta.accentColor }}>
                      {dep.quantity} {meta.unitLabel}
                    </strong>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Status summary */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 8,
            fontSize: 12,
          }}
        >
          <div style={{ background: 'rgba(0,0,0,0.24)', padding: 9, borderRadius: 8 }}>
            <div style={{ fontSize: 10, color: 'var(--parchment-muted)' }}>Jalur Supply</div>
            <div style={{ fontWeight: 700, color: supplyColor, marginTop: 2 }}>
              ● {node.supplyStatus.toUpperCase()}
            </div>
          </div>
          <div style={{ background: 'rgba(0,0,0,0.24)', padding: 9, borderRadius: 8 }}>
            <div style={{ fontSize: 10, color: 'var(--parchment-muted)' }}>Moral & Garnisun</div>
            <div style={{ fontWeight: 700, color: '#fff', marginTop: 2 }}>
              {Math.round(node.morale)}% • {totalTroops(node.garrison)} org
            </div>
          </div>
        </div>

        {/* Active Disaster Alert */}
        {activeDisaster && (
          <div
            style={{
              background: 'rgba(249, 115, 22, 0.18)',
              border: '1px solid #fb923c',
              borderRadius: 10,
              padding: 10,
              fontSize: 12,
            }}
          >
            <div style={{ fontWeight: 700, color: '#fed7aa' }}>
              {DISASTER_ICONS[activeDisaster.type]} {activeDisaster.name} (Sisa {Math.ceil(activeDisaster.hoursLeft)} jam)
            </div>
            <div style={{ fontSize: 11, color: 'var(--parchment)', margin: '4px 0 8px', lineHeight: 1.45 }}>
              {activeDisaster.summary}
            </div>
            {isPlayerOwned && (
              <button
                disabled={activeDisaster.reliefApplied}
                onClick={() => onSendDisasterRelief(node.id)}
                className="btn-gold"
                style={{ width: '100%', padding: '6px 10px', borderRadius: 7, fontSize: 11 }}
              >
                {activeDisaster.reliefApplied
                  ? 'Bantuan Darurat Sudah Dikirim'
                  : 'Kirim Bantuan Darurat (60 Beras, 40 Kayu)'}
              </button>
            )}
          </div>
        )}

        {/* Consolidation alert */}
        {isPlayerOwned && node.consolidationHoursLeft > 0 && (
          <div
            style={{
              background: 'rgba(245, 158, 11, 0.16)',
              border: '1px solid #f59e0b',
              borderRadius: 10,
              padding: 10,
              fontSize: 12,
            }}
          >
            <div style={{ fontWeight: 700, color: '#fde68a' }}>
              ⏳ Konsolidasi Wilayah ({Math.ceil(node.consolidationHoursLeft)} jam tersisa)
            </div>
            <div style={{ fontSize: 11, color: 'var(--parchment-muted)', margin: '4px 0 8px' }}>
              Produksi berkurang 35% sampai wilayah stabil. Kirim beras untuk mempercepat konsolidasi.
            </div>
            <button
              onClick={() => onStabilizeNode(node.id)}
              className="btn-gold"
              style={{ width: '100%', padding: '6px 10px', borderRadius: 7, fontSize: 11 }}
            >
              Stabilkan Wilayah (100 Beras, 45 Emas)
            </button>
          </div>
        )}

        {/* Garrison Breakdown */}
        <div style={{ background: 'rgba(0,0,0,0.22)', padding: 10, borderRadius: 10 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--gold)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
            <Shield size={13} /> Komposisi Garnisun
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, fontSize: 11 }}>
            <div>Infanteri: <strong>{node.garrison.infanteri}</strong></div>
            <div>Pemanah: <strong>{node.garrison.pemanah}</strong></div>
            <div>Kavaleri: <strong>{node.garrison.kavaleri}</strong></div>
            <div>Meriam: <strong>{node.garrison.meriam}</strong></div>
            <div>Armada: <strong>{node.garrison.armada}</strong></div>
          </div>
        </div>

        {/* Action buttons for player vs enemy/neutral */}
        {isPlayerOwned ? (
          <>
            <div style={{ background: 'rgba(0,0,0,0.2)', padding: 8, borderRadius: 9 }}>
              <div style={{ fontSize: 10, color: 'var(--parchment-muted)', marginBottom: 5 }}>
                Porsi Pasukan Diberangkatkan: <strong style={{ color: 'var(--gold-bright)' }}>{Math.round(dispatchRatio * 100)}%</strong>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
                {[0.25, 0.5, 0.75, 1].map((r) => (
                  <button
                    key={r}
                    onClick={() => onChangeDispatchRatio(r)}
                    className={dispatchRatio === r ? 'btn-gold' : 'btn-ghost'}
                    style={{ padding: '4px 0', borderRadius: 6, fontSize: 11 }}
                  >
                    {Math.round(r * 100)}%
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button
                onClick={onStartDispatchArmy}
                className="btn-gold"
                style={{
                  padding: '8px 10px',
                  borderRadius: 8,
                  fontSize: 12,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                }}
              >
                <Swords size={14} /> Kirim Pasukan
              </button>
              <button
                onClick={onStartDispatchConvoy}
                className="btn-ghost"
                style={{
                  padding: '8px 10px',
                  borderRadius: 8,
                  fontSize: 12,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                }}
              >
                <Truck size={14} /> Kirim Konvoi
              </button>
            </div>

            {/* Buildings */}
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--gold-bright)', marginBottom: 6, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Hammer size={13} /> Pembangunan Wilayah
                </span>
                <span style={{ fontSize: 10, color: '#fde68a', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Landmark size={11} aria-hidden="true" /> Balai Lv.{nodeBalaiLevel}
                </span>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: 10.5,
                  padding: '5px 8px',
                  borderRadius: 7,
                  marginBottom: 6,
                  background: 'rgba(212, 168, 83, 0.1)',
                  border: '1px solid rgba(212, 168, 83, 0.25)',
                  color: 'var(--parchment-muted)',
                }}
              >
                <span>
                  Tier <strong style={{ color: '#fff' }}>{VILLAGE_TIER_LABELS[nodeVillageTier]}</strong> • Maks. Lv.{nodeBalaiLevel}
                </span>
                <span
                  style={{
                    color: nodeBuilderFree > 0 ? '#86efac' : '#fca5a5',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <Wrench size={11} aria-hidden="true" />
                  Tukang {nodeBuilderFree}/{nodeBuilderMax}
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {BUILDING_LABELS.map((b) => {
                  const lvl = node.buildings[b.key];
                  const base = BUILDING_COSTS[b.key];
                  const mult = 1 + lvl * 0.45;
                  const costStr = Object.entries(base)
                    .map(([k, v]) => `${Math.round((v ?? 0) * mult)} ${k}`)
                    .join(', ');
                  const nonCoastalPort = b.key === 'pelabuhan' && !node.coastal;
                  const cappedByBalai = lvl < 5 && lvl >= nodeBalaiLevel;
                  const disabled = lvl >= 5 || nonCoastalPort || cappedByBalai;
                  return (
                    <div
                      key={b.key}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '7px 9px',
                        borderRadius: 8,
                        background: 'rgba(255,255,255,0.04)',
                        border: cappedByBalai
                          ? '1px solid rgba(251, 191, 36, 0.3)'
                          : '1px solid rgba(255,255,255,0.08)',
                        opacity: nonCoastalPort ? 0.6 : 1,
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 12, fontWeight: 600 }}>
                          {b.label} <span style={{ color: 'var(--gold)' }}>Lv.{lvl}</span>
                        </div>
                        <div
                          style={{
                            fontSize: 10,
                            color: nonCoastalPort
                              ? '#fca5a5'
                              : cappedByBalai
                                ? '#fde68a'
                                : 'var(--parchment-muted)',
                          }}
                        >
                          {nonCoastalPort
                            ? 'Hanya untuk wilayah pesisir'
                            : lvl >= 5
                              ? 'Maksimal'
                              : cappedByBalai
                                ? `Dibatasi Balai Lv.${nodeBalaiLevel} — Upgrade Balai di dalam kota`
                                : costStr}
                        </div>
                      </div>
                      <button
                        disabled={disabled}
                        title={
                          cappedByBalai
                            ? `Upgrade Balai Agung ke Lv.${lvl + 1} di dalam kota terlebih dahulu`
                            : undefined
                        }
                        onClick={() => onUpgradeBuilding(node.id, b.key)}
                        className="btn-ghost"
                        style={{
                          padding: '4px 9px',
                          borderRadius: 6,
                          fontSize: 11,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        {cappedByBalai ? (
                          <>
                            <Lock size={11} aria-hidden="true" /> Balai Lv.{lvl + 1}
                          </>
                        ) : (
                          'Upgrade'
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Recruit */}
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--gold-bright)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                <PackageCheck size={13} /> Rekrut Pasukan & Kapal
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {UNIT_LABELS.map((u) => {
                  const batch = u.key === 'meriam' ? 3 : u.key === 'kavaleri' || u.key === 'armada' ? 5 : 10;
                  const unitCost = UNIT_COSTS[u.key];
                  const tMult = TERRAIN_DEFS[node.terrain].recruitCost[u.key] ?? 1;
                  const costStr = Object.entries(unitCost)
                    .map(([k, v]) => `${Math.round((v ?? 0) * batch * tMult)} ${k}`)
                    .join(', ');
                  return (
                    <div
                      key={u.key}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '6px 9px',
                        borderRadius: 8,
                        background: 'rgba(255,255,255,0.04)',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 12, fontWeight: 600 }}>
                          {u.label}
                          {tMult < 1 && (
                            <span style={{ color: '#86efac', fontSize: 10, marginLeft: 5 }}>
                              ({Math.round((tMult - 1) * 100)}% Savana)
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 10, color: 'var(--parchment-muted)' }}>{costStr}</div>
                      </div>
                      <button
                        onClick={() => onRecruit(node.id, u.key, batch)}
                        className="btn-gold"
                        style={{ padding: '4px 10px', borderRadius: 6, fontSize: 11 }}
                      >
                        Latih
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 12, color: 'var(--parchment-muted)', lineHeight: 1.5 }}>
              {node.ownerFactionId === null
                ? 'Wilayah netral ini kaya sumber daya dan bisa langsung direbut untuk memperluas jaringan supply.'
                : rel === 'perang'
                  ? `Kamu sedang dalam status PERANG resmi dengan ${ownerDef?.name}. ${
                      node.isCapital && !state.isSiegeWindow
                        ? 'Catatan: di luar Siege Window (19.00–22.00 WIB), serangan hanya melemahkan garnisun & membakar supply.'
                        : 'Wilayah siap diserang!'
                    }`
                  : `Status dengan ${ownerDef?.name}: ${rel.toUpperCase()}. Untuk merebut wilayahnya, sahkan Declare War di Balai Musyawarah terlebih dahulu.`}
            </div>

            {tacticalPreview && (node.ownerFactionId === null || rel === 'perang') && (
              <div
                style={{
                  background: 'rgba(0,0,0,0.28)',
                  border: '1px solid rgba(212,168,83,0.28)',
                  borderRadius: 9,
                  padding: 10,
                  fontSize: 11,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span>Porsi Serangan:</span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    {[0.25, 0.5, 0.75, 1].map((r) => (
                      <button
                        key={r}
                        onClick={() => onChangeDispatchRatio(r)}
                        className={dispatchRatio === r ? 'btn-gold' : 'btn-ghost'}
                        style={{ padding: '2px 7px', borderRadius: 5, fontSize: 10 }}
                      >
                        {Math.round(r * 100)}%
                      </button>
                    ))}
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>
                    Perkiraan:{' '}
                    <strong
                      style={{
                        color:
                          tacticalPreview.odds === 'Unggul'
                            ? '#86efac'
                            : tacticalPreview.odds === 'Seimbang'
                              ? '#fde047'
                              : '#fca5a5',
                      }}
                    >
                      {tacticalPreview.odds.toUpperCase()}
                    </strong>
                  </span>
                  <span style={{ color: 'var(--parchment-muted)' }}>
                    {tacticalPreview.sendCount} org •{' '}
                    {Number.isFinite(tacticalPreview.etaHours) ? `~${tacticalPreview.etaHours}j` : 'Terhalang'}
                  </span>
                </div>
                {tacticalPreview.blockedReason && (
                  <div style={{ marginTop: 5, fontSize: 10.5, color: '#fca5a5' }}>
                    ✖ {tacticalPreview.blockedReason}
                  </div>
                )}
                {(tacticalPreview.attackerLines.some((l) => l.terrain) ||
                  tacticalPreview.defenderLines.some((l) => l.terrain)) && (
                  <div
                    style={{
                      marginTop: 6,
                      paddingTop: 6,
                      borderTop: '1px solid rgba(255,255,255,0.08)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 2,
                      fontSize: 10,
                    }}
                  >
                    {tacticalPreview.attackerLines
                      .filter((l) => l.terrain)
                      .map((l, i) => (
                        <div key={`att-${i}`} style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: '#fde68a' }}>Penyerang: {l.label}</span>
                          <strong style={{ color: l.pct >= 0 ? '#86efac' : '#fca5a5' }}>
                            {l.pct >= 0 ? `+${l.pct}%` : `${l.pct}%`}
                          </strong>
                        </div>
                      ))}
                    {tacticalPreview.defenderLines
                      .filter((l) => l.terrain)
                      .map((l, i) => (
                        <div key={`def-${i}`} style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: '#bae6fd' }}>Bertahan: {l.label}</span>
                          <strong style={{ color: l.pct >= 0 ? '#86efac' : '#fca5a5' }}>
                            {l.pct >= 0 ? `+${l.pct}%` : `${l.pct}%`}
                          </strong>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            )}

            {node.ownerFactionId === null || rel === 'perang' ? (
              <button
                disabled={playerNodes.length === 0}
                onClick={() => onAttackSelectedFromNearest(node.id)}
                className="btn-crimson"
                style={{ padding: '10px 12px', borderRadius: 9, fontSize: 13 }}
              >
                ⚔️ Serang dari Wilayah Terdekat
              </button>
            ) : (
              <button
                onClick={onOpenMusyawarah}
                className="btn-gold"
                style={{ padding: '10px 12px', borderRadius: 9, fontSize: 13 }}
              >
                🏛 Ajukan Declare War di Balai
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
