import React from 'react';
import { Crosshair, Hammer, Home, PackageCheck, Shield, Swords, Truck, X } from 'lucide-react';
import {
  BUILDING_COSTS,
  UNIT_COSTS,
  findBestAttackSource,
  getFactionNodes,
  getRelation,
  previewBattle,
  totalTroops,
} from '../game/engine';
import { FACTIONS_BY_ID } from '../game/factions';
import { TERRAIN_DEFS } from '../game/terrain';
import { BuildingType, DisasterType, GameState, UnitType } from '../game/types';
import { TerrainPanel } from './TerrainPanel';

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
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--gold-bright)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Hammer size={13} /> Pembangunan Wilayah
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
                        border: '1px solid rgba(255,255,255,0.08)',
                        opacity: nonCoastalPort ? 0.6 : 1,
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 12, fontWeight: 600 }}>
                          {b.label} <span style={{ color: 'var(--gold)' }}>Lv.{lvl}</span>
                        </div>
                        <div style={{ fontSize: 10, color: nonCoastalPort ? '#fca5a5' : 'var(--parchment-muted)' }}>
                          {nonCoastalPort ? 'Hanya untuk wilayah pesisir' : lvl >= 5 ? 'Maksimal' : costStr}
                        </div>
                      </div>
                      <button
                        disabled={lvl >= 5 || nonCoastalPort}
                        onClick={() => onUpgradeBuilding(node.id, b.key)}
                        className="btn-ghost"
                        style={{ padding: '4px 9px', borderRadius: 6, fontSize: 11 }}
                      >
                        Upgrade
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
