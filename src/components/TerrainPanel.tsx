import React from 'react';
import { Hammer, ShieldAlert, Waves } from 'lucide-react';
import { TERRAIN_WORK_COSTS } from '../game/engine';
import {
  MOUNTAIN_PASS_MOVE,
  RESOURCE_ICON,
  RESOURCE_LABEL,
  TERRAIN_DEFS,
  getNodeProductionModLines,
  getSeason,
  pctText,
  seasonLabel,
} from '../game/terrain';
import { GameState, MapNode } from '../game/types';

interface TerrainPanelProps {
  state: GameState;
  node: MapNode;
  isPlayerOwned: boolean;
  onBuildBridge: (edgeId: string) => void;
  onDestroyBridge: (edgeId: string) => void;
  onBuildMountainPass: (nodeId: string) => void;
}

const pctColor = (mult: number, invert = false) => {
  if (mult === 0) return '#fca5a5';
  const good = invert ? mult < 1 : mult > 1;
  const bad = invert ? mult > 1 : mult < 1;
  if (good) return '#86efac';
  if (bad) return '#fca5a5';
  return '#e2e8f0';
};

export const TerrainPanel: React.FC<TerrainPanelProps> = ({
  state,
  node,
  isPlayerOwned,
  onBuildBridge,
  onDestroyBridge,
  onBuildMountainPass,
}) => {
  const def = TERRAIN_DEFS[node.terrain];
  const season = getSeason(state);
  const prodLines = getNodeProductionModLines(node);

  // Adjacent river crossings touching this node
  const riverEdges = state.edges.filter(
    (e) => e.riverCrossing && (e.from === node.id || e.to === node.id),
  );

  const playerTouchesEdge = (fromId: string, toId: string) =>
    state.nodes[fromId]?.ownerFactionId === state.playerFactionId ||
    state.nodes[toId]?.ownerFactionId === state.playerFactionId;

  const moveEntries: { label: string; mult: number; blockedText?: string }[] = [
    {
      label: 'Infanteri',
      mult: node.terrain === 'pegunungan' && node.mountainPass ? MOUNTAIN_PASS_MOVE : def.move.infanteri,
    },
    {
      label: 'Pemanah',
      mult: node.terrain === 'pegunungan' && node.mountainPass ? MOUNTAIN_PASS_MOVE : def.move.pemanah,
    },
    {
      label: 'Kavaleri',
      mult: node.terrain === 'pegunungan' && node.mountainPass ? MOUNTAIN_PASS_MOVE : def.move.kavaleri,
      blockedText: def.move.kavaleri === 0 ? 'Dilarang' : undefined,
    },
    {
      label: 'Meriam',
      mult: node.terrain === 'pegunungan' && node.mountainPass ? MOUNTAIN_PASS_MOVE : def.move.meriam,
      blockedText:
        node.terrain === 'pegunungan' && !node.mountainPass ? 'Butuh Jalan' : undefined,
    },
  ];

  const combatEntries: { label: string; mult: number }[] = [
    { label: 'Pertahanan', mult: def.defense },
    ...(def.attackerPenalty !== 1
      ? [{ label: 'Penyerang (Ambush)', mult: def.attackerPenalty }]
      : []),
    ...Object.entries(def.combatClass).map(([u, m]) => ({
      label: def.combatClassLabel[u as keyof typeof def.combatClassLabel] ?? u,
      mult: m ?? 1,
    })),
    ...Object.entries(def.recruitCost).map(([u, m]) => ({
      label: `Biaya Rekrut ${u}`,
      mult: m ?? 1,
    })),
  ];

  const hasSeasonalRisk =
    (node.terrain === 'savana' && season === 'kemarau') ||
    (node.riverside && season === 'hujan');

  return (
    <div
      style={{
        background: 'rgba(5, 20, 17, 0.72)',
        border: `1px solid ${def.color}66`,
        borderRadius: 11,
        padding: 10,
        fontSize: 11,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div
            style={{
              width: 30,
              height: 30,
              borderRadius: 8,
              background: `${def.color}33`,
              border: `1px solid ${def.color}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 16,
              flexShrink: 0,
            }}
          >
            {def.icon}
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 12.5, color: 'var(--gold-bright)' }}>
              Terrain: {def.name}
            </div>
            <div style={{ fontSize: 10, color: 'var(--parchment-muted)' }}>
              {seasonLabel(season)}
              {node.riverside ? ' • 〰️ Tepi Sungai' : ''}
              {node.coastal ? ' • ⚓ Pesisir' : ''}
              {node.mountainPass ? ' • ⛰️ Celah Gunung' : ''}
            </div>
          </div>
        </div>
      </div>

      <div style={{ fontSize: 10.5, color: 'var(--parchment)', lineHeight: 1.4 }}>
        {def.description}
      </div>

      {/* Movement modifiers */}
      <div style={{ background: 'rgba(0,0,0,0.24)', borderRadius: 8, padding: '6px 8px' }}>
        <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--gold)', marginBottom: 4 }}>
          Kecepatan Pergerakan
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '3px 10px' }}>
          {moveEntries.map((m) => (
            <div key={m.label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5 }}>
              <span style={{ color: 'var(--parchment-muted)' }}>{m.label}</span>
              <strong style={{ color: pctColor(m.mult) }}>
                {m.blockedText ?? (m.mult === 1 ? 'Normal (0%)' : pctText(m.mult))}
              </strong>
            </div>
          ))}
        </div>
      </div>

      {/* Combat & Defense modifiers */}
      <div style={{ background: 'rgba(0,0,0,0.24)', borderRadius: 8, padding: '6px 8px' }}>
        <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--gold)', marginBottom: 4 }}>
          Pertempuran & Pertahanan
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {combatEntries.map((c) => {
            const isCost = c.label.startsWith('Biaya Rekrut');
            return (
              <div key={c.label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5 }}>
                <span style={{ color: 'var(--parchment-muted)' }}>{c.label}</span>
                <strong style={{ color: pctColor(c.mult, isCost) }}>
                  {c.mult === 1 ? '0%' : pctText(c.mult)}
                </strong>
              </div>
            );
          })}
        </div>
      </div>

      {/* Production modifiers */}
      <div style={{ background: 'rgba(0,0,0,0.24)', borderRadius: 8, padding: '6px 8px' }}>
        <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--gold)', marginBottom: 4 }}>
          Modifier Produksi Wilayah
        </div>
        {prodLines.length === 0 ? (
          <div style={{ fontSize: 10.5, color: 'var(--parchment-muted)' }}>Normal (0%)</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {prodLines.map((p, idx) => (
              <div
                key={`${p.resource}-${idx}`}
                style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5 }}
              >
                <span style={{ color: 'var(--parchment-muted)' }}>
                  {RESOURCE_ICON[p.resource]} {RESOURCE_LABEL[p.resource]}{' '}
                  <span style={{ opacity: 0.75 }}>({p.label})</span>
                </span>
                <strong style={{ color: pctColor(p.mult) }}>{pctText(p.mult)}</strong>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Hazards & Warnings */}
      {(def.hazard || hasSeasonalRisk || (node.terrain === 'rawa' && (node.encampHours ?? 0) > 0)) && (
        <div
          style={{
            background: hasSeasonalRisk ? 'rgba(245, 158, 11, 0.14)' : 'rgba(255,255,255,0.04)',
            border: hasSeasonalRisk ? '1px solid rgba(245,158,11,0.45)' : '1px solid rgba(255,255,255,0.08)',
            borderRadius: 8,
            padding: '6px 8px',
            fontSize: 10.5,
            color: hasSeasonalRisk ? '#fde68a' : 'var(--parchment-muted)',
            display: 'flex',
            flexDirection: 'column',
            gap: 3,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 700 }}>
            <ShieldAlert size={12} /> Risiko Medan
          </div>
          {def.hazard && <div>• {def.hazard}</div>}
          {node.riverside && season === 'hujan' && (
            <div>• Musim Hujan: rawan banjir sungai (gerak 2.5x lebih lambat, Beras -30%).</div>
          )}
          {node.terrain === 'rawa' && (node.encampHours ?? 0) > 0 && (
            <div style={{ color: '#fca5a5' }}>
              • Pasukan asing berkemah {Math.floor(node.encampHours ?? 0)} jam
              {(node.encampHours ?? 0) > 24 ? ' — PENYAKIT RAWA AKTIF (-1.5%/jam)!' : ' (>24j kena penyakit)'}
            </div>
          )}
        </div>
      )}

      {/* Mountain Pass engineering action */}
      {isPlayerOwned && node.terrain === 'pegunungan' && !node.mountainPass && (
        <button
          onClick={() => onBuildMountainPass(node.id)}
          className="btn-gold"
          style={{
            padding: '7px 10px',
            borderRadius: 8,
            fontSize: 11,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
          }}
        >
          <Hammer size={13} />
          Buka Jalan Gunung ({TERRAIN_WORK_COSTS.mountainPass.kayu} Kayu, {TERRAIN_WORK_COSTS.mountainPass.besi}{' '}
          Besi, {TERRAIN_WORK_COSTS.mountainPass.emas} Emas)
        </button>
      )}

      {/* River crossings & Bridges */}
      {riverEdges.length > 0 && (
        <div style={{ background: 'rgba(14, 65, 95, 0.25)', borderRadius: 8, padding: '6px 8px' }}>
          <div
            style={{
              fontSize: 10,
              fontWeight: 700,
              color: '#7dd3fc',
              marginBottom: 5,
              display: 'flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <Waves size={12} /> Penyeberangan Sungai ({riverEdges.length})
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {riverEdges.map((edge) => {
              const otherId = edge.from === node.id ? edge.to : edge.from;
              const otherName = state.nodes[otherId]?.name.split(' (')[0] ?? otherId;
              const canEdit = playerTouchesEdge(edge.from, edge.to);
              return (
                <div
                  key={edge.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 10.5,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>↔ {otherName}</div>
                    <div style={{ fontSize: 9.5, color: edge.bridge ? '#86efac' : '#fde68a' }}>
                      {edge.bridge ? '🌉 Ada Jembatan (Normal)' : '〰️ Tanpa Jembatan (3x waktu, -30% serang)'}
                    </div>
                  </div>
                  {canEdit &&
                    (edge.bridge ? (
                      <button
                        onClick={() => onDestroyBridge(edge.id)}
                        className="btn-crimson"
                        style={{ padding: '4px 7px', borderRadius: 6, fontSize: 10, whiteSpace: 'nowrap' }}
                        title="Hancurkan jembatan (20 Emas)"
                      >
                        💥 Bongkar
                      </button>
                    ) : (
                      <button
                        onClick={() => onBuildBridge(edge.id)}
                        className="btn-gold"
                        style={{ padding: '4px 7px', borderRadius: 6, fontSize: 10, whiteSpace: 'nowrap' }}
                        title="Bangun jembatan (90 Kayu, 30 Besi, 50 Emas)"
                      >
                        🌉 Bangun
                      </button>
                    ))}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
