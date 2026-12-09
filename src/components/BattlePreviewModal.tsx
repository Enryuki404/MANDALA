import React from 'react';
import { Shield, Swords, X } from 'lucide-react';
import { BattlePreview, totalTroops } from '../game/engine';
import { FACTIONS_BY_ID } from '../game/factions';
import { TERRAIN_DEFS } from '../game/terrain';
import { GameState } from '../game/types';
import { ModalDialog } from './ModalDialog';

interface BattlePreviewModalProps {
  state: GameState;
  preview: BattlePreview;
  onConfirm: () => void;
  onCancel: () => void;
}

export const BattlePreviewModal: React.FC<BattlePreviewModalProps> = ({
  state,
  preview,
  onConfirm,
  onCancel,
}) => {
  const fromNode = state.nodes[preview.fromNodeId];
  const toNode = state.nodes[preview.toNodeId];
  if (!fromNode || !toNode) return null;

  const targetTerrain = TERRAIN_DEFS[toNode.terrain];
  const defFaction = toNode.ownerFactionId ? FACTIONS_BY_ID[toNode.ownerFactionId] : null;
  const attFaction = FACTIONS_BY_ID[state.playerFactionId];

  const oddsColor =
    preview.odds === 'Unggul' ? '#86efac' : preview.odds === 'Seimbang' ? '#fde047' : '#fca5a5';

  const blocked = Boolean(preview.blockedReason);

  return (
    <ModalDialog
      ariaLabelledBy="battle-preview-title"
      onClose={onCancel}
      zIndex={60}
      backdropBackground="rgba(2, 10, 8, 0.78)"
    >
      <div
        className="panel-surface"
        style={{
          width: 'min(640px, 96vw)',
          maxHeight: '90vh',
          overflowY: 'auto',
          borderRadius: 16,
          padding: 18,
          border: '1px solid var(--border-gold)',
          boxShadow: '0 24px 60px rgba(0,0,0,0.65)',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            paddingBottom: 12,
            borderBottom: '1px solid rgba(212,168,83,0.22)',
          }}
        >
          <div>
            <div style={{ fontSize: 10.5, color: 'var(--gold)', fontWeight: 700, textTransform: 'uppercase' }}>
              Pratinjau Pertempuran & Modifier Terrain
            </div>
            <h3
              id="battle-preview-title"
              className="font-display"
              style={{ margin: '3px 0 0', fontSize: 19, color: 'var(--gold-bright)' }}
            >
              {fromNode.name.split(' (')[0]} vs {toNode.name}
            </h3>
            <div style={{ fontSize: 11.5, color: 'var(--parchment-muted)', marginTop: 4, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <span>
                Medan tempur:{' '}
                <strong style={{ color: '#fff' }}>
                  {targetTerrain.icon} {targetTerrain.name}
                </strong>
              </span>
              {preview.route && (
                <span>
                  Estimasi tiba: <strong style={{ color: '#fde68a' }}>~{preview.etaHours} jam</strong> ({preview.route.segments.length} segmen)
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="btn-ghost"
            aria-label="Tutup pratinjau pertempuran"
            title="Tutup pratinjau pertempuran"
            style={{ padding: 6, borderRadius: 8 }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {/* Route blocked warning */}
        {blocked && (
          <div
            style={{
              marginTop: 12,
              padding: '10px 12px',
              borderRadius: 10,
              background: 'rgba(185, 28, 28, 0.25)',
              border: '1px solid #f87171',
              color: '#fecaca',
              fontSize: 12,
            }}
          >
            <strong>✖ Rute Terhalang Medan:</strong> {preview.blockedReason}
          </div>
        )}

        {/* Route segment notes */}
        {preview.route && preview.route.segments.length > 0 && (
          <div
            style={{
              marginTop: 12,
              padding: '8px 10px',
              borderRadius: 10,
              background: 'rgba(0,0,0,0.26)',
              fontSize: 11,
            }}
          >
            <div style={{ fontWeight: 700, color: 'var(--gold)', marginBottom: 4 }}>
              Rute & Kondisi Medan yang Dilewati:
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              {preview.route.segments.map((seg, i) => {
                const a = state.nodes[seg.from]?.name.split(' (')[0] ?? seg.from;
                const b = state.nodes[seg.to]?.name.split(' (')[0] ?? seg.to;
                return (
                  <div key={`${seg.edgeId}-${i}`} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <span>
                      {i + 1}. {a} → {b}{' '}
                      {seg.notes.length > 0 && (
                        <span style={{ color: 'var(--parchment-muted)' }}>({seg.notes.join(', ')})</span>
                      )}
                    </span>
                    <strong style={{ color: '#fde68a', whiteSpace: 'nowrap' }}>{seg.hours.toFixed(1)}j</strong>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Two-column Attacker vs Defender modifier comparison */}
        <div className="battle-compare-grid" style={{ marginTop: 14 }}>
          {/* Attacker */}
          <div
            style={{
              background: 'rgba(12, 34, 28, 0.72)',
              border: '1px solid rgba(245, 158, 11, 0.35)',
              borderRadius: 12,
              padding: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#fde68a', fontSize: 13 }}>
              <Swords size={15} /> Penyerang ({attFaction?.crest} {attFaction?.name})
            </div>
            <div style={{ fontSize: 11, color: 'var(--parchment-muted)', marginTop: 4 }}>
              Pasukan: <strong style={{ color: '#fff' }}>{preview.sendCount} org</strong> (Inf {preview.send.infanteri}, Pan{' '}
              {preview.send.pemanah}, Kav {preview.send.kavaleri}, Mer {preview.send.meriam}, Arm {preview.send.armada})
            </div>

            <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--gold)', textTransform: 'uppercase' }}>
                Modifier Terrain & Taktis
              </div>
              {preview.attackerLines.length === 0 ? (
                <div style={{ color: 'var(--parchment-muted)' }}>Tidak ada modifier khusus (0%)</div>
              ) : (
                preview.attackerLines.map((l, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      padding: '3px 6px',
                      borderRadius: 6,
                      background: l.terrain ? 'rgba(212, 168, 83, 0.14)' : 'rgba(255,255,255,0.03)',
                    }}
                  >
                    <span>
                      {l.terrain ? `${targetTerrain.icon} ` : ''}
                      {l.label}
                    </span>
                    <strong style={{ color: l.pct >= 0 ? '#86efac' : '#fca5a5' }}>
                      {l.pct >= 0 ? `+${l.pct}%` : `${l.pct}%`}
                    </strong>
                  </div>
                ))
              )}
            </div>

            <div
              style={{
                marginTop: 10,
                paddingTop: 8,
                borderTop: '1px solid rgba(255,255,255,0.1)',
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 12,
              }}
            >
              <span>Daya Tempur Efektif</span>
              <strong style={{ color: '#fde68a' }}>{preview.attPower}</strong>
            </div>
          </div>

          {/* Defender */}
          <div
            style={{
              background: 'rgba(12, 34, 28, 0.72)',
              border: '1px solid rgba(56, 189, 248, 0.32)',
              borderRadius: 12,
              padding: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#bae6fd', fontSize: 13 }}>
              <Shield size={15} /> Bertahan ({defFaction ? `${defFaction.crest} ${defFaction.name}` : 'Garnisun Netral'})
            </div>
            <div style={{ fontSize: 11, color: 'var(--parchment-muted)', marginTop: 4 }}>
              Garnisun: <strong style={{ color: '#fff' }}>{totalTroops(toNode.garrison)} org</strong> (Inf{' '}
              {toNode.garrison.infanteri}, Pan {toNode.garrison.pemanah}, Kav {toNode.garrison.kavaleri}, Mer{' '}
              {toNode.garrison.meriam}, Arm {toNode.garrison.armada})
            </div>

            <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--gold)', textTransform: 'uppercase' }}>
                Modifier Terrain & Benteng
              </div>
              {preview.defenderLines.length === 0 ? (
                <div style={{ color: 'var(--parchment-muted)' }}>Tidak ada modifier khusus (0%)</div>
              ) : (
                preview.defenderLines.map((l, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      padding: '3px 6px',
                      borderRadius: 6,
                      background: l.terrain ? 'rgba(56, 189, 248, 0.14)' : 'rgba(255,255,255,0.03)',
                    }}
                  >
                    <span>
                      {l.terrain ? `${targetTerrain.icon} ` : ''}
                      {l.label}
                    </span>
                    <strong style={{ color: l.pct >= 0 ? '#86efac' : '#fca5a5' }}>
                      {l.pct >= 0 ? `+${l.pct}%` : `${l.pct}%`}
                    </strong>
                  </div>
                ))
              )}
            </div>

            <div
              style={{
                marginTop: 10,
                paddingTop: 8,
                borderTop: '1px solid rgba(255,255,255,0.1)',
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 12,
              }}
            >
              <span>Daya Bertahan Efektif</span>
              <strong style={{ color: '#bae6fd' }}>{preview.defPower}</strong>
            </div>
          </div>
        </div>

        {/* Footer Odds & Actions */}
        <div
          style={{
            marginTop: 16,
            paddingTop: 12,
            borderTop: '1px solid rgba(212,168,83,0.22)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div style={{ fontSize: 13 }}>
            Perkiraan Hasil:{' '}
            <strong style={{ color: oddsColor, fontSize: 14 }}>{preview.odds.toUpperCase()}</strong>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={onCancel} className="btn-ghost" style={{ padding: '8px 16px', borderRadius: 9, fontSize: 12.5 }}>
              Batal
            </button>
            <button
              disabled={blocked || preview.sendCount < 10}
              onClick={onConfirm}
              className="btn-crimson"
              style={{ padding: '8px 18px', borderRadius: 9, fontSize: 12.5, fontWeight: 700 }}
            >
              ⚔️ Berangkatkan Pasukan
            </button>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
};
