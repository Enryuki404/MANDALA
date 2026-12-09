import React from 'react';
import {
  ChevronsRight,
  Coins,
  Crown,
  Droplets,
  FastForward,
  Flame,
  Hammer,
  Landmark,
  Leaf,
  Pause,
  Play,
  Radio,
  ScrollText,
  ShieldAlert,
  SkipForward,
  Swords,
  Trees,
  Volume2,
  VolumeX,
  Wheat,
  Wind,
} from 'lucide-react';
import { TIER_REQUIREMENTS, getFactionTierUpStatus } from '../game/engine';
import { FACTIONS_BY_ID } from '../game/factions';
import { getSeason, seasonLabel } from '../game/terrain';
import { GameState, ResourceType } from '../game/types';

interface TopHudProps {
  state: GameState;
  viewMode: 'village' | 'world';
  showSupplyOverlay: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onChangeSpeed: (speed: 0 | 1 | 60 | 360) => void;
  onJumpToSiege: () => void;
  onToggleSupply: () => void;
  onOpenMusyawarah: () => void;
  onOpenDiplomacy: () => void;
  onUpgradeTier: () => void;
  onFocusDisaster: (nodeId: string) => void;
}

const RES_META: {
  key: ResourceType;
  label: string;
  Icon: React.FC<{ size?: number; color?: string; 'aria-hidden'?: boolean }>;
  color: string;
}[] = [
  { key: 'beras', label: 'Beras', Icon: Wheat, color: '#fde047' },
  { key: 'kayu', label: 'Jati', Icon: Trees, color: '#86efac' },
  { key: 'besi', label: 'Besi', Icon: Hammer, color: '#cbd5e1' },
  { key: 'garam', label: 'Garam', Icon: Droplets, color: '#bae6fd' },
  { key: 'rempah', label: 'Rempah', Icon: Leaf, color: '#4ade80' },
  { key: 'emas', label: 'Emas', Icon: Coins, color: '#f2cf7e' },
];

export const TopHud: React.FC<TopHudProps> = React.memo(({
  state,
  viewMode,
  showSupplyOverlay,
  muted,
  onToggleMute,
  onChangeSpeed,
  onJumpToSiege,
  onToggleSupply,
  onOpenMusyawarah,
  onOpenDiplomacy,
  onUpgradeTier,
  onFocusDisaster,
}) => {
  const faction = state.factions[state.playerFactionId];
  const def = FACTIONS_BY_ID[state.playerFactionId];
  const tierInfo = TIER_REQUIREMENTS[faction.tier];
  const tierUpStatus = getFactionTierUpStatus(state);
  const activeVotingCount = state.proposals.filter(
    (p) => p.factionId === state.playerFactionId && p.status === 'voting',
  ).length;
  const activeWarsCount = state.wars.filter(
    (w) => w.attackerId === state.playerFactionId || w.defenderId === state.playerFactionId,
  ).length;

  const hh = String(state.hour).padStart(2, '0');
  const mm = String(state.minute).padStart(2, '0');

  return (
    <header
      className="panel-surface"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        padding: '8px 14px',
        borderLeft: 'none',
        borderRight: 'none',
        borderTop: 'none',
        zIndex: 30,
      }}
    >
      {/* Row 1: Faction identity, World clock, Speed & Modals */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        {/* Faction + Tier */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: 9,
              background: def.color,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 18,
              border: '1px solid #fde68a',
            }}
          >
            {def.crest}
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--gold-bright)' }}>
              {def.name}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11 }}>
              <span style={{ color: 'var(--parchment-muted)' }}>
                Tier: <strong style={{ color: '#fff' }}>{tierInfo.label}</strong>
              </span>
              {tierInfo.next && (
                <button
                  type="button"
                  onClick={onUpgradeTier}
                  className={tierUpStatus.canUpgrade ? 'btn-gold pulse-gold' : 'btn-ghost'}
                  style={{ padding: '2px 8px', borderRadius: 6, fontSize: 10 }}
                  title={
                    tierUpStatus.canUpgrade
                      ? `Siap naik ke ${TIER_REQUIREMENTS[tierInfo.next].label}!`
                      : `Lihat syarat naik ke ${TIER_REQUIREMENTS[tierInfo.next].label}`
                  }
                >
                  Naik → {TIER_REQUIREMENTS[tierInfo.next].label}
                </button>
              )}
              {faction.candiAgungActive && (
                <span style={{ color: '#fde047', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Landmark size={12} aria-hidden="true" /> Candi Agung {Math.floor(faction.candiAgungProgress)}%
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Clock, Muson, Siege Window */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <div
            style={{
              padding: '4px 10px',
              borderRadius: 8,
              background: 'rgba(0,0,0,0.28)',
              border: '1px solid var(--border-gold)',
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            Hari {state.day}/30 • {hh}:{mm} WIB
          </div>

          <div
            style={{
              padding: '4px 10px',
              borderRadius: 8,
              background: state.isSiegeWindow ? 'rgba(200, 75, 49, 0.28)' : 'rgba(255,255,255,0.06)',
              border: state.isSiegeWindow ? '1px solid #f87171' : '1px solid rgba(255,255,255,0.16)',
              fontSize: 11,
              fontWeight: 700,
              color: state.isSiegeWindow ? '#fca5a5' : 'var(--parchment-muted)',
              display: 'flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <ShieldAlert size={13} />
            {state.isSiegeWindow
              ? 'SIEGE WINDOW AKTIF (19-22 WIB)'
              : 'Di Luar Siege Window (19-22 WIB)'}
          </div>

          <div
            style={{
              padding: '4px 10px',
              borderRadius: 8,
              background: 'rgba(14, 165, 233, 0.14)',
              border: '1px solid rgba(56, 189, 248, 0.35)',
              fontSize: 11,
              color: '#bae6fd',
              display: 'flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <Wind size={13} />
            Muson {state.muson === 'barat' ? 'Barat' : 'Timur'} • {seasonLabel(getSeason(state))} ({state.musonDaysLeft}h)
          </div>

          {state.activeDisasters.length > 0 && (
            <button
              type="button"
              onClick={() => onFocusDisaster(state.activeDisasters[0].nodeId)}
              style={{
                padding: '4px 10px',
                borderRadius: 8,
                background: 'rgba(249, 115, 22, 0.24)',
                border: '1px solid #fb923c',
                fontSize: 11,
                fontWeight: 700,
                color: '#fed7aa',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
              }}
              aria-label={`Fokus ke ${state.activeDisasters.length} bencana aktif`}
              title="Klik untuk melihat wilayah terdampak bencana"
            >
              <Flame size={13} aria-hidden="true" /> {state.activeDisasters.length} Bencana Aktif
            </button>
          )}
        </div>

        {/* Speed Controls + Main Modals */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
          <div
            role="group"
            aria-label="Kecepatan simulasi"
            style={{
              display: 'flex',
              background: 'rgba(0,0,0,0.28)',
              borderRadius: 8,
              padding: 2,
              border: '1px solid rgba(212,168,83,0.25)',
            }}
          >
            {(
              [
                { s: 0, label: '', ariaLabel: 'Jeda simulasi', icon: <Pause size={12} aria-hidden="true" /> },
                { s: 1, label: '1x', ariaLabel: 'Kecepatan normal 1x', icon: <Play size={12} aria-hidden="true" /> },
                { s: 60, label: '60x', ariaLabel: 'Kecepatan cepat 60x', icon: <FastForward size={12} aria-hidden="true" /> },
                { s: 360, label: '360x', ariaLabel: 'Kecepatan sangat cepat 360x', icon: <ChevronsRight size={13} aria-hidden="true" /> },
              ] as const
            ).map((btn) => {
              const active = state.speed === btn.s;
              return (
                <button
                  key={btn.s}
                  type="button"
                  aria-label={btn.ariaLabel}
                  aria-pressed={active}
                  title={btn.ariaLabel}
                  onClick={() => onChangeSpeed(btn.s)}
                  style={{
                    padding: '4px 8px',
                    borderRadius: 6,
                    border: 'none',
                    background: active ? 'var(--gold)' : 'transparent',
                    color: active ? '#141108' : 'var(--parchment)',
                    fontSize: 11,
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 3,
                  }}
                >
                  {btn.icon}
                  {btn.label}
                </button>
              );
            })}
          </div>

          {!state.isSiegeWindow && (
            <button
              type="button"
              onClick={onJumpToSiege}
              className="btn-ghost"
              style={{
                padding: '5px 9px',
                borderRadius: 8,
                fontSize: 11,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
              }}
              title="Percepat waktu ke Siege Window (19.00 WIB)"
            >
              <SkipForward size={13} aria-hidden="true" /> 19:00 Siege
            </button>
          )}

          {viewMode === 'world' && (
            <button
              type="button"
              onClick={onToggleSupply}
              aria-pressed={showSupplyOverlay}
              className="btn-ghost"
              style={{
                padding: '5px 9px',
                borderRadius: 8,
                fontSize: 11,
                borderColor: showSupplyOverlay ? '#22c55e' : undefined,
                color: showSupplyOverlay ? '#86efac' : undefined,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <Radio size={13} aria-hidden="true" color={showSupplyOverlay ? '#22c55e' : undefined} />
              {showSupplyOverlay ? 'Supply ON' : 'Supply OFF'}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenMusyawarah}
            className="btn-gold"
            style={{
              padding: '5px 11px',
              borderRadius: 8,
              fontSize: 11,
              display: 'flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <Landmark size={14} aria-hidden="true" />
            Balai Musyawarah {activeVotingCount > 0 ? `(${activeVotingCount})` : ''}
          </button>

          <button
            type="button"
            onClick={onOpenDiplomacy}
            className="btn-ghost"
            style={{
              padding: '5px 11px',
              borderRadius: 8,
              fontSize: 11,
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              borderColor: activeWarsCount > 0 ? '#f87171' : undefined,
            }}
          >
            <ScrollText size={14} aria-hidden="true" />
            Diplomasi & Prasasti
            {activeWarsCount > 0 && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, color: '#fca5a5', fontWeight: 700 }}>
                <Swords size={12} aria-hidden="true" /> {activeWarsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="btn-ghost"
            aria-label={muted ? 'Nyalakan suara gamelan' : 'Bisukan suara'}
            aria-pressed={muted}
            title={muted ? 'Nyalakan suara gamelan' : 'Bisukan suara'}
            style={{ padding: '5px 8px', borderRadius: 8, display: 'flex', alignItems: 'center' }}
          >
            {muted ? <VolumeX size={14} color="#fca5a5" aria-hidden="true" /> : <Volume2 size={14} color="#86efac" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Row 2: 6 Resource Bar */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 10,
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingTop: 4,
          borderTop: '1px solid rgba(212,168,83,0.16)',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          {RES_META.map((r) => {
            const val = Math.floor(faction.resources[r.key]);
            const rate = faction.ratesPerHour[r.key];
            const isLow = r.key === 'beras' && val < 80;
            return (
              <div
                key={r.key}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '3px 10px',
                  borderRadius: 8,
                  background: isLow ? 'rgba(239, 68, 68, 0.2)' : 'rgba(0, 0, 0, 0.25)',
                  border: isLow ? '1px solid #ef4444' : '1px solid rgba(255,255,255,0.08)',
                  fontSize: 12,
                }}
              >
                <r.Icon size={13} color={r.color} aria-hidden={true} />
                <span style={{ color: 'var(--parchment-muted)' }}>{r.label}:</span>
                <strong style={{ color: '#fff' }}>{val}</strong>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    color: rate >= 0 ? '#86efac' : '#fca5a5',
                  }}
                >
                  {rate >= 0 ? `+${rate}` : rate}/j
                </span>
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: 'var(--parchment-muted)' }}>
          <Crown size={13} color="var(--gold)" />
          <span>Jabatan: <strong style={{ color: '#86efac' }}>{state.playerVillage.role}</strong></span>
          <span>•</span>
          <span>Pajak: <strong style={{ color: '#fff' }}>{faction.taxRate}%</strong></span>
          <span>•</span>
          <span>Kontribusi: <strong style={{ color: 'var(--gold-bright)' }}>{faction.contributionPoints}</strong></span>
        </div>
      </div>
    </header>
  );
});
