import React from 'react';
import {
  CheckCircle2,
  Compass,
  Droplets,
  Gem,
  MapPin,
  Mountain,
  RotateCcw,
  Route,
  Sprout,
  Trees,
  Wheat,
  X,
} from 'lucide-react';
import { CapitalDistanceInfo, getNodeDeposits } from '../game/engine';
import { FACTIONS_BY_ID } from '../game/factions';
import {
  DEPOSIT_META,
  DEPOSIT_ORDER,
  RESOURCE_ICON,
  RESOURCE_LABEL,
  TERRAIN_DEFS,
  getNodeProductionModLines,
  pctText,
} from '../game/terrain';
import { EdgeType, GameState, MapNode, NodeDepositType, ResourceType } from '../game/types';

function renderDepositIcon(type: NodeDepositType, size = 12) {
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

interface PlacementConfirmPanelProps {
  state: GameState;
  node: MapNode;
  distanceInfo: CapitalDistanceInfo | null;
  onConfirm: (nodeId: string) => void;
  onChooseOther: () => void;
}

const EDGE_TYPE_LABEL: Record<EdgeType, string> = {
  darat: 'Darat',
  sungai: 'Sungai',
  laut: 'Laut',
};

const NODE_TYPE_LABEL: Record<MapNode['type'], string> = {
  ibukota: 'Ibukota',
  pelabuhan: 'Pelabuhan',
  lumbung: 'Lumbung Padi',
  hutan: 'Hutan Kayu',
  tambang: 'Tambang',
  garam: 'Tambak Garam',
  rempah: 'Sentra Rempah',
  pasar: 'Pasar Niaga',
};

export const PlacementConfirmPanel: React.FC<PlacementConfirmPanelProps> = ({
  state,
  node,
  distanceInfo,
  onConfirm,
  onChooseOther,
}) => {
  const factionDef = FACTIONS_BY_ID[state.playerFactionId];
  const terrainDef = TERRAIN_DEFS[node.terrain];
  const prodEntries = (Object.entries(node.baseProduction) as [ResourceType, number][]).filter(
    ([, val]) => val > 0,
  );
  const prodModLines = getNodeProductionModLines(node);
  const nodeDeposits = getNodeDeposits(state, node.id);
  const depositTotals = DEPOSIT_ORDER.map((type) => {
    const matching = nodeDeposits.filter((d) => d.type === type && d.quantity > 0);
    return {
      type,
      count: matching.length,
      total: matching.reduce((sum, d) => sum + d.quantity, 0),
    };
  }).filter((item) => item.count > 0);

  const uniqueRouteTypes = distanceInfo
    ? Array.from(new Set(distanceInfo.routeTypes)).map((t) => EDGE_TYPE_LABEL[t])
    : [];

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
        borderColor: 'var(--border-gold-strong)',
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
          background: 'rgba(0,0,0,0.24)',
        }}
      >
        <div>
          <div style={{ fontSize: 10, color: 'var(--gold)', fontWeight: 700, textTransform: 'uppercase' }}>
            Calon Desa Awal • {node.region}
          </div>
          <h3 className="font-display" style={{ margin: '3px 0 0', fontSize: 18, color: 'var(--gold-bright)' }}>
            {node.name}
          </h3>
          <div style={{ fontSize: 11, color: 'var(--parchment-muted)', marginTop: 3 }}>
            Tipe Wilayah: <strong style={{ color: '#fff' }}>{NODE_TYPE_LABEL[node.type]}</strong>
          </div>
        </div>
        <button
          type="button"
          onClick={onChooseOther}
          className="btn-ghost"
          aria-label="Pilih lokasi lain"
          title="Pilih lokasi lain"
          style={{ padding: 5, borderRadius: 7 }}
        >
          <X size={15} aria-hidden="true" />
        </button>
      </div>

      {/* Body */}
      <div style={{ padding: 14, overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* Terrain Section */}
        <div
          style={{
            background: 'rgba(0,0,0,0.24)',
            border: `1px solid ${terrainDef.color}66`,
            borderRadius: 10,
            padding: 11,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--gold)' }}>
              <MapPin size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
              Terrain Wilayah
            </span>
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: 6,
                background: `${terrainDef.color}33`,
                border: `1px solid ${terrainDef.color}88`,
                color: '#f8fafc',
              }}
            >
              {terrainDef.icon} {terrainDef.name}
            </span>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--parchment)', lineHeight: 1.45 }}>
            {terrainDef.description}
          </div>
          {(node.riverside || node.coastal || node.mountainPass) && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 7, fontSize: 10.5 }}>
              {node.riverside && (
                <span
                  style={{
                    padding: '2px 7px',
                    borderRadius: 6,
                    background: 'rgba(56, 189, 248, 0.16)',
                    border: '1px solid rgba(56, 189, 248, 0.4)',
                    color: '#7dd3fc',
                  }}
                >
                  〰️ Tepi Sungai
                </span>
              )}
              {node.coastal && (
                <span
                  style={{
                    padding: '2px 7px',
                    borderRadius: 6,
                    background: 'rgba(59, 179, 195, 0.16)',
                    border: '1px solid rgba(59, 179, 195, 0.45)',
                    color: '#a5f3fc',
                  }}
                >
                  ⚓ Akses Pesisir
                </span>
              )}
              {node.mountainPass && (
                <span
                  style={{
                    padding: '2px 7px',
                    borderRadius: 6,
                    background: 'rgba(250, 204, 21, 0.16)',
                    border: '1px solid rgba(250, 204, 21, 0.45)',
                    color: '#fde68a',
                  }}
                >
                  ⛰️ Celah Gunung
                </span>
              )}
            </div>
          )}
          <ul
            style={{
              margin: '8px 0 0',
              paddingLeft: 16,
              fontSize: 10.5,
              color: 'var(--parchment-muted)',
              lineHeight: 1.45,
            }}
          >
            {terrainDef.rules.slice(0, 3).map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </div>

        {/* Base Production Section */}
        <div
          style={{
            background: 'rgba(0,0,0,0.24)',
            border: '1px solid rgba(212,168,83,0.22)',
            borderRadius: 10,
            padding: 11,
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--gold)', marginBottom: 8 }}>
            🌾 Produksi Dasar Node
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            {prodEntries.map(([res, val]) => (
              <div
                key={res}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '6px 8px',
                  borderRadius: 7,
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.07)',
                  fontSize: 11.5,
                }}
              >
                <span>
                  {RESOURCE_ICON[res]} {RESOURCE_LABEL[res]}
                </span>
                <strong style={{ color: '#86efac' }}>+{val}/j</strong>
              </div>
            ))}
          </div>
          {prodModLines.length > 0 && (
            <div
              style={{
                marginTop: 8,
                paddingTop: 7,
                borderTop: '1px solid rgba(255,255,255,0.08)',
                display: 'flex',
                flexDirection: 'column',
                gap: 3,
                fontSize: 10.5,
              }}
            >
              {prodModLines.map((line, idx) => (
                <div key={`${line.resource}-${idx}`} style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--parchment-muted)' }}>
                    {RESOURCE_ICON[line.resource]} {RESOURCE_LABEL[line.resource]} ({line.label})
                  </span>
                  <strong style={{ color: line.mult >= 1 ? '#86efac' : '#fca5a5' }}>
                    {pctText(line.mult)}
                  </strong>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Interior Resource Deposits Preview */}
        {depositTotals.length > 0 && (
          <div
            style={{
              background: 'rgba(0,0,0,0.24)',
              border: '1px solid rgba(212,168,83,0.22)',
              borderRadius: 10,
              padding: 11,
            }}
          >
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: 'var(--gold)',
                marginBottom: 7,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Gem size={12} aria-hidden="true" /> Deposit Interior ({nodeDeposits.length} titik)
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
              {depositTotals.map((item) => {
                const meta = DEPOSIT_META[item.type];
                return (
                  <div
                    key={item.type}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '5px 7px',
                      borderRadius: 7,
                      background: 'rgba(255,255,255,0.04)',
                      border: `1px solid ${meta.color}55`,
                      fontSize: 11,
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <span style={{ color: meta.accentColor, display: 'inline-flex' }}>
                        {renderDepositIcon(item.type, 12)}
                      </span>
                      {meta.shortName} ({item.count})
                    </span>
                    <strong style={{ color: meta.accentColor }}>{item.total}</strong>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Distance & Route to Faction Capital */}
        <div
          style={{
            background: 'rgba(0,0,0,0.24)',
            border: '1px solid rgba(212,168,83,0.22)',
            borderRadius: 10,
            padding: 11,
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--gold)', marginBottom: 7, display: 'flex', alignItems: 'center', gap: 5 }}>
            <Route size={13} /> Jarak & Jalur ke Ibukota Fraksi
          </div>
          {distanceInfo ? (
            <>
              <div style={{ fontSize: 12, color: '#fff', fontWeight: 600 }}>
                {factionDef?.crest} {distanceInfo.capitalName}
              </div>
              {distanceInfo.reachable ? (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 7, fontSize: 11 }}>
                    <div style={{ background: 'rgba(255,255,255,0.04)', padding: '6px 8px', borderRadius: 7 }}>
                      <div style={{ fontSize: 10, color: 'var(--parchment-muted)' }}>Jarak Jalur</div>
                      <strong style={{ color: 'var(--gold-bright)' }}>
                        {distanceInfo.hops} langkah ({distanceInfo.pathDistance} u)
                      </strong>
                    </div>
                    <div style={{ background: 'rgba(255,255,255,0.04)', padding: '6px 8px', borderRadius: 7 }}>
                      <div style={{ fontSize: 10, color: 'var(--parchment-muted)' }}>Tipe Rute</div>
                      <strong style={{ color: '#bae6fd' }}>
                        {uniqueRouteTypes.join(' / ')}
                      </strong>
                    </div>
                  </div>
                  <div
                    style={{
                      marginTop: 7,
                      padding: '6px 8px',
                      borderRadius: 7,
                      background: 'rgba(250, 204, 21, 0.08)',
                      border: '1px solid rgba(250, 204, 21, 0.25)',
                      fontSize: 10.5,
                      color: '#fef08a',
                      lineHeight: 1.45,
                    }}
                  >
                    <Compass size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: 4 }} />
                    {distanceInfo.pathNodeIds
                      .map((id) => state.nodes[id]?.name.split(' (')[0] ?? id)
                      .join(' → ')}
                  </div>
                </>
              ) : (
                <div style={{ fontSize: 11, color: '#fca5a5', marginTop: 4 }}>
                  Tidak ada jalur langsung ({distanceInfo.euclideanDistance} unit lurus)
                </div>
              )}
            </>
          ) : (
            <div style={{ fontSize: 11, color: 'var(--parchment-muted)' }}>Data ibukota tidak tersedia.</div>
          )}
        </div>
      </div>

      {/* Confirmation Action Footer */}
      <div
        style={{
          padding: 12,
          borderTop: '1px solid var(--border-gold)',
          background: 'rgba(0,0,0,0.28)',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <button
          onClick={() => onConfirm(node.id)}
          className="btn-gold"
          style={{
            width: '100%',
            padding: '10px 14px',
            borderRadius: 9,
            fontSize: 13,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 7,
          }}
        >
          <CheckCircle2 size={16} />
          Dirikan Desa di Sini
        </button>
        <button
          onClick={onChooseOther}
          className="btn-ghost"
          style={{
            width: '100%',
            padding: '8px 14px',
            borderRadius: 9,
            fontSize: 12,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
          }}
        >
          <RotateCcw size={14} />
          Pilih Lain
        </button>
      </div>
    </aside>
  );
};
