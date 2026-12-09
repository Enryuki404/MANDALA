import React, { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Compass, Gift, Scroll } from 'lucide-react';
import { QuestItem } from '../game/types';

interface QuestTrackerProps {
  quests: QuestItem[];
  onClaim: (questId: string) => void;
  onNavigateTarget: (target: QuestItem['targetView']) => void;
}

export const QuestTracker: React.FC<QuestTrackerProps> = React.memo(({
  quests,
  onClaim,
  onNavigateTarget,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  const claimedCount = quests.filter((q) => q.claimed).length;
  const claimable = quests.find((q) => q.completed && !q.claimed);
  const current = claimable ?? quests.find((q) => !q.claimed);

  if (!current && claimedCount === quests.length) {
    return (
      <div
        className="panel-surface"
        style={{
          position: 'absolute',
          bottom: 70,
          left: 14,
          padding: '7px 12px',
          borderRadius: 10,
          fontSize: 11,
          zIndex: 22,
          color: '#86efac',
          display: 'flex',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <CheckCircle2 size={14} /> Semua Misi Babak 1 Tuntas!
      </div>
    );
  }

  if (!current) return null;

  const rewardText = [
    ...Object.entries(current.reward).map(([k, v]) => `+${v} ${k}`),
    `+${current.rewardContribution} Kontribusi`,
  ].join(', ');

  return (
    <div
      className="panel-surface"
      style={{
        position: 'absolute',
        bottom: 68,
        left: 14,
        width: collapsed ? 210 : 284,
        borderRadius: 12,
        padding: '9px 12px',
        zIndex: 22,
        borderColor: current.completed ? '#fde047' : 'var(--border-gold)',
      }}
    >
      <button
        type="button"
        aria-expanded={!collapsed}
        onClick={() => setCollapsed((c) => !c)}
        style={{
          width: '100%',
          background: 'transparent',
          border: 'none',
          padding: 0,
          color: 'inherit',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          cursor: 'pointer',
          borderRadius: 6,
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: 'var(--gold-bright)' }}>
          <Scroll size={13} aria-hidden="true" />
          Misi ({claimedCount}/{quests.length})
        </span>
        {collapsed ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
      </button>

      {!collapsed && (
        <div style={{ marginTop: 7 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#fff' }}>{current.title}</div>
          <div style={{ fontSize: 11, color: 'var(--parchment-muted)', marginTop: 2, lineHeight: 1.4 }}>
            {current.description}
          </div>
          <div style={{ fontSize: 10, color: '#86efac', marginTop: 5 }}>
            Hadiah: {rewardText}
          </div>

          <div style={{ marginTop: 8 }}>
            {current.completed ? (
              <button
                onClick={() => onClaim(current.id)}
                className="btn-gold pulse-gold"
                style={{
                  width: '100%',
                  padding: '6px 10px',
                  borderRadius: 8,
                  fontSize: 11,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                }}
              >
                <Gift size={13} /> Klaim Hadiah Misi!
              </button>
            ) : (
              <button
                onClick={() => onNavigateTarget(current.targetView)}
                className="btn-ghost"
                style={{
                  width: '100%',
                  padding: '5px 10px',
                  borderRadius: 8,
                  fontSize: 11,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                }}
              >
                <Compass size={13} />
                {current.targetView === 'village'
                  ? 'Kerjakan di Desaku'
                  : current.targetView === 'musyawarah'
                    ? 'Buka Balai Musyawarah'
                    : 'Buka Peta Nusantara'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
});
