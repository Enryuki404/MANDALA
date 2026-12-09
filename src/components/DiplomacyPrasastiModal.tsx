import React, { useState } from 'react';
import { RefreshCw, ScrollText, ShieldAlert, Swords, X } from 'lucide-react';
import { CASUS_BELLI_LABELS, getFactionNodes, getRelation } from '../game/engine';
import { FACTIONS, FACTIONS_BY_ID } from '../game/factions';
import { GameState } from '../game/types';
import { ModalDialog } from './ModalDialog';

interface DiplomacyPrasastiModalProps {
  state: GameState;
  onClose: () => void;
  onRespondUltimatum: (warId: string, payTribute: boolean) => void;
  onRestartSeason: () => void;
}

export const DiplomacyPrasastiModal: React.FC<DiplomacyPrasastiModalProps> = ({
  state,
  onClose,
  onRespondUltimatum,
  onRestartSeason,
}) => {
  const [tab, setTab] = useState<'diplomasi' | 'prasasti'>('diplomasi');

  const activePlayerWars = state.wars.filter(
    (w) => w.attackerId === state.playerFactionId || w.defenderId === state.playerFactionId,
  );

  return (
    <ModalDialog ariaLabelledBy="diplomasi-modal-title" onClose={onClose} zIndex={50}>
      <div
        className="panel-surface"
        style={{
          width: '100%',
          maxWidth: 920,
          maxHeight: '88vh',
          borderRadius: 16,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '14px 18px',
            borderBottom: '1px solid var(--border-gold)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: 'rgba(0,0,0,0.22)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ScrollText size={20} color="var(--gold-bright)" />
            <div>
              <h2
                id="diplomasi-modal-title"
                className="font-display"
                style={{ margin: 0, fontSize: 19, color: 'var(--gold-bright)' }}
              >
                Diplomasi 18 Fraksi & Prasasti Publik
              </h2>
              <div style={{ fontSize: 11, color: 'var(--parchment-muted)' }}>
                Semua deklarasi perang, vassalage Mandala, dan peristiwa besar dicatat permanen di Prasasti.
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              onClick={onRestartSeason}
              className="btn-ghost"
              style={{
                padding: '5px 10px',
                borderRadius: 8,
                fontSize: 11,
                display: 'flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <RefreshCw size={13} /> Ganti Fraksi / Reset Season
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn-ghost"
              aria-label="Tutup Diplomasi & Prasasti"
              title="Tutup Diplomasi & Prasasti"
              style={{ padding: 6, borderRadius: 8 }}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 8, padding: '10px 18px 0', borderBottom: '1px solid rgba(212,168,83,0.18)' }}>
          <button
            onClick={() => setTab('diplomasi')}
            style={{
              padding: '8px 14px',
              border: 'none',
              borderBottom: tab === 'diplomasi' ? '2px solid var(--gold-bright)' : '2px solid transparent',
              background: 'transparent',
              color: tab === 'diplomasi' ? 'var(--gold-bright)' : 'var(--parchment-muted)',
              fontWeight: 700,
              fontSize: 13,
            }}
          >
            Peta Politik & Mandala ({FACTIONS.length - 1} Fraksi)
          </button>
          <button
            onClick={() => setTab('prasasti')}
            style={{
              padding: '8px 14px',
              border: 'none',
              borderBottom: tab === 'prasasti' ? '2px solid var(--gold-bright)' : '2px solid transparent',
              background: 'transparent',
              color: tab === 'prasasti' ? 'var(--gold-bright)' : 'var(--parchment-muted)',
              fontWeight: 700,
              fontSize: 13,
            }}
          >
            Prasasti Publik ({state.prasasti.length})
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: 18, overflowY: 'auto' }}>
          {tab === 'diplomasi' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Active Wars & Ultimatums */}
              {activePlayerWars.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#fca5a5', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Swords size={15} /> Perang & Ultimatum Aktif
                  </div>
                  {activePlayerWars.map((w) => {
                    const att = FACTIONS_BY_ID[w.attackerId];
                    const def = FACTIONS_BY_ID[w.defenderId];
                    const isDefender = w.defenderId === state.playerFactionId;
                    return (
                      <div
                        key={w.id}
                        style={{
                          padding: 12,
                          borderRadius: 10,
                          background: 'rgba(200, 75, 49, 0.16)',
                          border: '1px solid #ef4444',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: 10,
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 13 }}>
                            {att.crest} {att.name} ⚔️ {def.crest} {def.name}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--parchment-muted)', marginTop: 2 }}>
                            {CASUS_BELLI_LABELS[w.casusBelli]} •{' '}
                            {w.status === 'ultimatum'
                              ? `Ultimatum: ${w.ultimatumHoursLeft.toFixed(1)} jam tersisa`
                              : 'PERANG AKTIF'}
                          </div>
                        </div>

                        {w.status === 'ultimatum' && (
                          <div style={{ display: 'flex', gap: 8 }}>
                            {isDefender && (
                              <button
                                onClick={() => onRespondUltimatum(w.id, true)}
                                className="btn-gold"
                                style={{ padding: '6px 10px', borderRadius: 7, fontSize: 11 }}
                              >
                                Bayar Upeti Damai (120 Beras, 40 Rempah, 80 Emas)
                              </button>
                            )}
                            <button
                              onClick={() => onRespondUltimatum(w.id, false)}
                              className="btn-crimson"
                              style={{ padding: '6px 10px', borderRadius: 7, fontSize: 11 }}
                            >
                              Mulai Perang Sekarang
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 17 Factions Matrix */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(255px, 1fr))',
                  gap: 10,
                }}
              >
                {FACTIONS.filter((f) => f.id !== state.playerFactionId).map((f) => {
                  const nodeCount = getFactionNodes(state, f.id).length;
                  const rel = getRelation(state, state.playerFactionId, f.id);
                  const vassalPact = state.vassals[f.id];
                  const isMyVassal = vassalPact?.overlordFactionId === state.playerFactionId;

                  return (
                    <div
                      key={f.id}
                      style={{
                        padding: 12,
                        borderRadius: 10,
                        background: 'rgba(255,255,255,0.04)',
                        border:
                          rel === 'perang'
                            ? '1px solid #ef4444'
                            : isMyVassal
                              ? '1px solid #a855f7'
                              : '1px solid rgba(255,255,255,0.1)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ fontSize: 13 }}>
                          {f.crest} {f.name}
                        </strong>
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: 999,
                            background:
                              rel === 'perang'
                                ? 'rgba(239,68,68,0.25)'
                                : isMyVassal
                                  ? 'rgba(168,85,247,0.25)'
                                  : 'rgba(255,255,255,0.08)',
                            color:
                              rel === 'perang'
                                ? '#fca5a5'
                                : isMyVassal
                                  ? '#e9d5ff'
                                  : 'var(--parchment-muted)',
                          }}
                        >
                          {isMyVassal ? 'VASSAL MANDALA' : rel.toUpperCase()}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--parchment-muted)', marginTop: 4 }}>
                        {f.island} • {nodeCount} wilayah • {f.commander.name}
                      </div>
                      {vassalPact && !isMyVassal && (
                        <div style={{ fontSize: 10, color: '#d8b4fe', marginTop: 4 }}>
                          Vassal dari {FACTIONS_BY_ID[vassalPact.overlordFactionId]?.name}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {state.prasasti.map((entry) => (
                <div
                  key={entry.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'rgba(0,0,0,0.24)',
                    borderLeft: `3px solid ${
                      entry.category === 'perang'
                        ? '#ef4444'
                        : entry.category === 'bencana'
                          ? '#f97316'
                          : entry.category === 'vassal'
                            ? '#a855f7'
                            : entry.category === 'keajaiban'
                              ? '#eab308'
                              : '#22c55e'
                    }`,
                  }}
                >
                  <div style={{ fontSize: 10, color: 'var(--gold)', fontWeight: 700 }}>
                    Hari {entry.day} • {String(entry.hour).padStart(2, '0')}:
                    {String(entry.minute).padStart(2, '0')} WIB • {entry.category.toUpperCase()}
                  </div>
                  <div style={{ fontSize: 13, marginTop: 3 }}>{entry.text}</div>
                </div>
              ))}
              {state.prasasti.length === 0 && (
                <div style={{ color: 'var(--parchment-muted)', fontSize: 12 }}>
                  <ShieldAlert size={14} /> Belum ada catatan Prasasti.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </ModalDialog>
  );
};
