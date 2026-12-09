import React, { useState } from 'react';
import { Check, Landmark, ThumbsDown, ThumbsUp, X } from 'lucide-react';
import { CASUS_BELLI_LABELS } from '../game/engine';
import { FACTIONS, FACTIONS_BY_ID } from '../game/factions';
import { CasusBelli, GameState, ProposalType } from '../game/types';
import { ModalDialog } from './ModalDialog';

interface MusyawarahModalProps {
  state: GameState;
  onClose: () => void;
  onVote: (proposalId: string, choice: 'for' | 'against') => void;
  onSubmitProposal: (payload: {
    type: ProposalType;
    targetFactionId?: string;
    casusBelli?: CasusBelli;
    taxValue?: number;
  }) => void;
}

export const MusyawarahModal: React.FC<MusyawarahModalProps> = ({
  state,
  onClose,
  onVote,
  onSubmitProposal,
}) => {
  const faction = state.factions[state.playerFactionId];
  const def = FACTIONS_BY_ID[state.playerFactionId];

  const otherFactions = FACTIONS.filter((f) => f.id !== state.playerFactionId);
  const [proposalType, setProposalType] = useState<ProposalType>('declare_war');
  const [targetFactionId, setTargetFactionId] = useState<string>(otherFactions[0]?.id ?? 'majapahit');
  const [casusBelli, setCasusBelli] = useState<CasusBelli>('perebutan_pelabuhan');
  const [taxValue, setTaxValue] = useState<number>(faction.taxRate);

  const playerProposals = state.proposals.filter((p) => p.factionId === state.playerFactionId);

  return (
    <ModalDialog ariaLabelledBy="musyawarah-modal-title" onClose={onClose} zIndex={50}>
      <div
        className="panel-surface"
        style={{
          width: '100%',
          maxWidth: 880,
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
            <Landmark size={20} color="var(--gold-bright)" />
            <div>
              <h2
                id="musyawarah-modal-title"
                className="font-display"
                style={{ margin: 0, fontSize: 19, color: 'var(--gold-bright)' }}
              >
                Balai Musyawarah {def.name}
              </h2>
              <div style={{ fontSize: 11, color: 'var(--parchment-muted)' }}>
                Politik diatur sistem: tidak ada perang sepihak atau pemimpin tiran menarik kas sendirian.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-ghost"
            aria-label="Tutup Balai Musyawarah"
            title="Tutup Balai Musyawarah"
            style={{ padding: 6, borderRadius: 8 }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {/* Content */}
        <div
          className="musyawarah-grid"
          style={{
            padding: 18,
            overflowY: 'auto',
          }}
        >
          {/* Left: Council & New Proposal Form */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ background: 'rgba(0,0,0,0.24)', padding: 12, borderRadius: 12 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--gold)', marginBottom: 8 }}>
                Dewan Pejabat Wilayah
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 12 }}>
                <div>
                  <span style={{ color: 'var(--parchment-muted)', fontSize: 10 }}>Adipati / Pemimpin</span>
                  <div style={{ fontWeight: 600 }}>{faction.council.adipati}</div>
                </div>
                <div>
                  <span style={{ color: 'var(--parchment-muted)', fontSize: 10 }}>Senopati (Perang)</span>
                  <div style={{ fontWeight: 600 }}>{faction.council.senopati}</div>
                </div>
                <div>
                  <span style={{ color: 'var(--parchment-muted)', fontSize: 10 }}>Syahbandar (Logistik)</span>
                  <div style={{ fontWeight: 600 }}>{faction.council.syahbandar}</div>
                </div>
                <div>
                  <span style={{ color: 'var(--parchment-muted)', fontSize: 10 }}>Bendahara (Kas)</span>
                  <div style={{ fontWeight: 600 }}>{faction.council.bendahara}</div>
                </div>
              </div>
            </div>

            {/* Submit Proposal */}
            <div style={{ background: 'rgba(0,0,0,0.24)', padding: 14, borderRadius: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--gold-bright)', marginBottom: 10 }}>
                Ajukan Proposal Musyawarah
              </div>

              <label style={{ display: 'block', fontSize: 11, color: 'var(--parchment-muted)', marginBottom: 4 }}>
                Jenis Keputusan
              </label>
              <select
                value={proposalType}
                onChange={(e) => setProposalType(e.target.value as ProposalType)}
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  borderRadius: 8,
                  background: '#09231e',
                  color: '#fff',
                  border: '1px solid var(--border-gold)',
                  marginBottom: 10,
                }}
              >
                <option value="declare_war">Declare War Resmi (Wajib Casus Belli)</option>
                <option value="gencatan_senjata">Ajukan Gencatan Senjata</option>
                <option value="pajak">Atur Pajak Wilayah (0–10%)</option>
                <option value="proyek_benteng">Proyek Bersama: Perkuat Jalur Supply</option>
                <option value="candi_agung">Endgame: Bangun Candi Agung (Tier Kerajaan)</option>
              </select>

              {(proposalType === 'declare_war' || proposalType === 'gencatan_senjata') && (
                <>
                  <label style={{ display: 'block', fontSize: 11, color: 'var(--parchment-muted)', marginBottom: 4 }}>
                    Fraksi Tujuan
                  </label>
                  <select
                    value={targetFactionId}
                    onChange={(e) => setTargetFactionId(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: 8,
                      background: '#09231e',
                      color: '#fff',
                      border: '1px solid var(--border-gold)',
                      marginBottom: 10,
                    }}
                  >
                    {otherFactions.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.crest} {f.name} ({f.island})
                      </option>
                    ))}
                  </select>
                </>
              )}

              {proposalType === 'declare_war' && (
                <>
                  <label style={{ display: 'block', fontSize: 11, color: 'var(--parchment-muted)', marginBottom: 4 }}>
                    Casus Belli (Alasan Perang Resmi)
                  </label>
                  <select
                    value={casusBelli}
                    onChange={(e) => setCasusBelli(e.target.value as CasusBelli)}
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: 8,
                      background: '#09231e',
                      color: '#fff',
                      border: '1px solid var(--border-gold)',
                      marginBottom: 12,
                    }}
                  >
                    {(Object.keys(CASUS_BELLI_LABELS) as CasusBelli[]).map((cb) => (
                      <option key={cb} value={cb}>
                        {CASUS_BELLI_LABELS[cb]}
                      </option>
                    ))}
                  </select>
                </>
              )}

              {proposalType === 'pajak' && (
                <div style={{ marginBottom: 12 }}>
                  <label style={{ display: 'block', fontSize: 11, color: 'var(--parchment-muted)', marginBottom: 4 }}>
                    Tarif Pajak: <strong>{taxValue}%</strong> (Maks 10%)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    value={taxValue}
                    onChange={(e) => setTaxValue(Number(e.target.value))}
                    style={{ width: '100%' }}
                  />
                </div>
              )}

              <button
                onClick={() =>
                  onSubmitProposal({
                    type: proposalType,
                    targetFactionId,
                    casusBelli,
                    taxValue,
                  })
                }
                className="btn-gold"
                style={{ width: '100%', padding: '9px 12px', borderRadius: 9, fontSize: 13 }}
              >
                Ajukan ke Voting Dewan
              </button>
            </div>
          </div>

          {/* Right: Active & Recent Proposals */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--gold-bright)' }}>
              Agenda Voting ({playerProposals.length})
            </div>

            {playerProposals.length === 0 ? (
              <div style={{ padding: 20, borderRadius: 12, background: 'rgba(0,0,0,0.2)', fontSize: 12, color: 'var(--parchment-muted)' }}>
                Belum ada proposal aktif. Ajukan proposal perang, pajak, atau proyek bersama di sebelah kiri.
              </div>
            ) : (
              playerProposals.map((p) => {
                const total = Math.max(1, p.votesFor + p.votesAgainst);
                const pctFor = Math.round((p.votesFor / total) * 100);
                return (
                  <div
                    key={p.id}
                    style={{
                      padding: 12,
                      borderRadius: 12,
                      background: 'rgba(255,255,255,0.04)',
                      border:
                        p.status === 'voting'
                          ? '1px solid var(--border-gold)'
                          : p.status === 'lulus'
                            ? '1px solid rgba(34, 197, 94, 0.5)'
                            : '1px solid rgba(239, 68, 68, 0.4)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <strong style={{ fontSize: 13, color: '#fff' }}>{p.title}</strong>
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: 999,
                          background:
                            p.status === 'voting'
                              ? 'rgba(212, 168, 83, 0.2)'
                              : p.status === 'lulus'
                                ? 'rgba(34, 197, 94, 0.22)'
                                : 'rgba(239, 68, 68, 0.22)',
                          color:
                            p.status === 'voting'
                              ? 'var(--gold-bright)'
                              : p.status === 'lulus'
                                ? '#86efac'
                                : '#fca5a5',
                        }}
                      >
                        {p.status === 'voting'
                          ? `VOTING (${Math.ceil(p.hoursLeft)}j)`
                          : p.status.toUpperCase()}
                      </span>
                    </div>

                    <p style={{ fontSize: 11, color: 'var(--parchment-muted)', margin: '6px 0 8px' }}>
                      {p.description}
                    </p>

                    {/* Vote Progress Bar */}
                    <div style={{ height: 6, borderRadius: 999, background: 'rgba(239,68,68,0.4)', overflow: 'hidden', marginBottom: 6 }}>
                      <div style={{ width: `${pctFor}%`, height: '100%', background: '#22c55e' }} />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--parchment-muted)' }}>
                      <span>Setuju: {p.votesFor}</span>
                      <span>Tolak: {p.votesAgainst}</span>
                    </div>

                    {p.status === 'voting' && p.playerVoted === null && (
                      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                        <button
                          onClick={() => onVote(p.id, 'for')}
                          className="btn-gold"
                          style={{
                            flex: 1,
                            padding: '6px 10px',
                            borderRadius: 7,
                            fontSize: 12,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 5,
                          }}
                        >
                          <ThumbsUp size={13} /> Setuju & Sahkan
                        </button>
                        <button
                          onClick={() => onVote(p.id, 'against')}
                          className="btn-ghost"
                          style={{
                            flex: 1,
                            padding: '6px 10px',
                            borderRadius: 7,
                            fontSize: 12,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 5,
                          }}
                        >
                          <ThumbsDown size={13} /> Tolak
                        </button>
                      </div>
                    )}

                    {p.playerVoted !== null && p.status === 'voting' && (
                      <div style={{ marginTop: 8, fontSize: 11, color: '#86efac', display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Check size={13} /> Suaramu sudah tercatat.
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </ModalDialog>
  );
};
