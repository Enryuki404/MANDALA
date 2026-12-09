import React, { useMemo, useState } from 'react';
import { Compass, Crown, PlayCircle, Shield, Swords, Trash2, Wind } from 'lucide-react';
import { FACTIONS, FACTIONS_BY_ID } from '../game/factions';
import { FactionDef, GameState, IslandRegion } from '../game/types';

interface FactionSelectScreenProps {
  savedGame: GameState | null;
  onResumeSaved: () => void;
  onClearSaved: () => void;
  onStart: (factionId: string) => void;
}

const REGIONS: ('Semua' | IslandRegion)[] = [
  'Semua',
  'Sumatra',
  'Jawa',
  'Kalimantan',
  'Bali & Nusa Tenggara',
  'Sulawesi',
  'Maluku & Papua',
];

export const FactionSelectScreen: React.FC<FactionSelectScreenProps> = ({
  savedGame,
  onResumeSaved,
  onClearSaved,
  onStart,
}) => {
  const savedFaction = savedGame ? FACTIONS_BY_ID[savedGame.playerFactionId] : null;
  const [regionFilter, setRegionFilter] = useState<'Semua' | IslandRegion>('Semua');
  const [selectedId, setSelectedId] = useState<string>('singasari');
  const [confirmClear, setConfirmClear] = useState<boolean>(false);

  const filtered = useMemo(
    () =>
      regionFilter === 'Semua'
        ? FACTIONS
        : FACTIONS.filter((f) => f.island === regionFilter),
    [regionFilter],
  );

  const selected: FactionDef =
    FACTIONS.find((f) => f.id === selectedId) ?? FACTIONS[0];

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        overflowY: 'auto',
        background:
          'radial-gradient(circle at top center, #14493f 0%, #09231e 55%, #051412 100%)',
        padding: '28px 24px 40px',
      }}
    >
      <div style={{ maxWidth: 1240, margin: '0 auto' }}>
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '4px 14px',
              borderRadius: 999,
              border: '1px solid var(--border-gold)',
              background: 'rgba(212, 168, 83, 0.1)',
              color: 'var(--gold-bright)',
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: '0.08em',
              marginBottom: 10,
            }}
          >
            SEASON 1 • 18 FRAKSI NUSANTARA
          </div>
          <h1
            className="font-display"
            style={{ fontSize: 42, margin: 0, color: 'var(--gold-bright)', letterSpacing: '0.1em' }}
          >
            MANDALA
          </h1>
          <p style={{ margin: '8px auto 0', maxWidth: 720, color: 'var(--parchment-muted)', fontSize: 14, lineHeight: 1.6 }}>
            Persistent MMORTS Nusantara 24 Jam — Bangun desa nelayan menjadi kadipaten, menangkan
            voting di Balai Musyawarah, jaga jalur supply, dan taklukkan Nusantara lewat sistem
            Mandala & Angin Muson.
          </p>
        </div>

        {/* Resume Saved Season Banner */}
        {savedGame && savedFaction && (
          <div
            className="panel-surface"
            style={{
              borderRadius: 14,
              padding: '14px 18px',
              marginBottom: 20,
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              borderColor: 'var(--gold)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ fontSize: 28 }}>{savedFaction.crest}</span>
              <div>
                <div style={{ fontSize: 11, color: '#86efac', fontWeight: 700 }}>
                  PROGRES TERSIMPAN DITEMUKAN
                </div>
                <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--gold-bright)' }}>
                  {savedGame.playerVillage.name} ({savedFaction.name})
                </div>
                <div style={{ fontSize: 12, color: 'var(--parchment-muted)' }}>
                  Hari {savedGame.day} • {String(savedGame.hour).padStart(2, '0')}:
                  {String(savedGame.minute).padStart(2, '0')} WIB • Jabatan:{' '}
                  <strong>{savedGame.playerVillage.role}</strong>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={onResumeSaved}
                className="btn-gold pulse-gold"
                style={{
                  padding: '10px 18px',
                  borderRadius: 10,
                  fontSize: 13,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <PlayCircle size={16} aria-hidden="true" /> Lanjutkan Permainan
              </button>
              {confirmClear ? (
                <div
                  role="group"
                  aria-label="Konfirmasi hapus progres tersimpan"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 8px',
                    borderRadius: 10,
                    background: 'rgba(185, 28, 28, 0.22)',
                    border: '1px solid #f87171',
                  }}
                >
                  <span style={{ fontSize: 11.5, color: '#fecaca', fontWeight: 600 }}>
                    Hapus progres?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmClear(false);
                      onClearSaved();
                    }}
                    className="btn-crimson"
                    style={{ padding: '5px 10px', borderRadius: 7, fontSize: 11.5 }}
                  >
                    Ya, Hapus
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="btn-ghost"
                    style={{ padding: '5px 9px', borderRadius: 7, fontSize: 11.5 }}
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="btn-ghost"
                  aria-label="Hapus progres tersimpan"
                  title="Hapus progres tersimpan"
                  style={{ padding: '10px 12px', borderRadius: 10 }}
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Region Filter Tabs */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 8,
            justifyContent: 'center',
            marginBottom: 20,
          }}
        >
          {REGIONS.map((reg) => {
            const active = regionFilter === reg;
            return (
              <button
                key={reg}
                onClick={() => setRegionFilter(reg)}
                style={{
                  padding: '7px 14px',
                  borderRadius: 999,
                  fontSize: 12,
                  fontWeight: 600,
                  border: active ? '1px solid var(--gold-bright)' : '1px solid rgba(212,168,83,0.28)',
                  background: active ? 'rgba(212,168,83,0.22)' : 'rgba(12,45,39,0.7)',
                  color: active ? 'var(--gold-bright)' : 'var(--parchment)',
                }}
              >
                {reg}
              </button>
            );
          })}
        </div>

        {/* Main split grid */}
        <div className="faction-split-grid">
          {/* Factions Cards */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
              gap: 12,
            }}
          >
            {filtered.map((f) => {
              const isSelected = f.id === selected.id;
              return (
                <button
                  key={f.id}
                  onClick={() => setSelectedId(f.id)}
                  style={{
                    textAlign: 'left',
                    padding: 14,
                    borderRadius: 12,
                    border: isSelected
                      ? `2px solid ${f.color}`
                      : '1px solid rgba(212, 168, 83, 0.24)',
                    background: isSelected
                      ? 'linear-gradient(180deg, rgba(25, 76, 65, 0.96), rgba(13, 44, 38, 0.98))'
                      : 'rgba(12, 42, 36, 0.85)',
                    boxShadow: isSelected ? `0 0 0 1px ${f.color}, 0 8px 20px rgba(0,0,0,0.4)` : 'none',
                    color: 'var(--parchment)',
                    transition: 'transform 0.12s ease',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <span style={{ fontSize: 22 }}>{f.crest}</span>
                    <span
                      style={{
                        fontSize: 10,
                        padding: '2px 8px',
                        borderRadius: 999,
                        background: 'rgba(0,0,0,0.3)',
                        color: 'var(--parchment-muted)',
                      }}
                    >
                      {f.island}
                    </span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 15, color: isSelected ? 'var(--gold-bright)' : '#fff' }}>
                    {f.name}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--parchment-muted)', marginTop: 2 }}>
                    Ibukota: {f.capitalName}
                  </div>
                  <div style={{ fontSize: 11, color: '#9ee6cf', marginTop: 6 }}>
                    Panglima: {f.commander.name}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Faction Detail */}
          <div
            className="panel-surface"
            style={{ borderRadius: 16, padding: 22, position: 'sticky', top: 20 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 14 }}>
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 14,
                  background: selected.color,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 30,
                  border: '2px solid #fde68a',
                }}
              >
                {selected.crest}
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--gold)', fontWeight: 700, letterSpacing: '0.08em' }}>
                  {selected.island.toUpperCase()} • {selected.capitalName.toUpperCase()}
                </div>
                <h2 className="font-display" style={{ margin: 0, fontSize: 24, color: 'var(--gold-bright)' }}>
                  {selected.name}
                </h2>
              </div>
            </div>

            <p style={{ fontSize: 13, lineHeight: 1.55, color: 'var(--parchment)', marginTop: 0 }}>
              {selected.tagline}
            </p>

            <div
              style={{
                background: 'rgba(0,0,0,0.24)',
                borderRadius: 10,
                padding: 12,
                border: '1px solid rgba(212,168,83,0.2)',
                marginBottom: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--gold-bright)' }}>
                <Crown size={14} /> Commander: {selected.commander.name}
              </div>
              <div style={{ fontSize: 11, color: 'var(--parchment-muted)', marginTop: 2 }}>
                {selected.commander.title} — {selected.commander.specialization}
              </div>
              <div style={{ fontSize: 12, color: '#86efac', marginTop: 4 }}>
                {selected.commander.bonusSummary}
              </div>
            </div>

            <div style={{ display: 'grid', gap: 8, fontSize: 12, marginBottom: 18 }}>
              <div style={{ display: 'flex', gap: 8 }}>
                <Swords size={15} color="#f59e0b" style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <strong>Unit Khas:</strong> {selected.uniqueUnit}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <Shield size={15} color="#22c55e" style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <strong>Keunggulan:</strong> {selected.strengths}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <Wind size={15} color="#f87171" style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <strong>Tantangan:</strong> {selected.weaknesses}
                </div>
              </div>
            </div>

            <button
              onClick={() => onStart(selected.id)}
              className="btn-gold"
              style={{
                width: '100%',
                padding: '13px 18px',
                borderRadius: 10,
                fontSize: 15,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              <Compass size={18} />
              Mulai Season 1 sebagai {selected.name}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
