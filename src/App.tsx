import { useEffect, useRef, useState } from 'react';
import { Crown, Globe, Handshake, Home, Shield } from 'lucide-react';
import { BattlePreviewModal } from './components/BattlePreviewModal';
import { DiplomacyPrasastiModal } from './components/DiplomacyPrasastiModal';
import { FactionSelectScreen } from './components/FactionSelectScreen';
import { MusyawarahModal } from './components/MusyawarahModal';
import { NodeInspector } from './components/NodeInspector';
import { QuestTracker } from './components/QuestTracker';
import { TopHud } from './components/TopHud';
import { VillageViewCanvas } from './components/VillageViewCanvas';
import { WorldMapCanvas } from './components/WorldMapCanvas';
import {
  advanceToNextSiegeWindow,
  buildBridge,
  buildMountainPass,
  castVote,
  chooseMandalaOutcome,
  claimQuestReward,
  clearSavedGameState,
  createInitialState,
  demolishVillageBuilding,
  destroyBridge,
  dispatchArmy,
  donateSupplyToFaction,
  findBestAttackSource,
  harvestAllVillage,
  harvestPlacedBuilding,
  loadSavedGameState,
  moveVillageBuilding,
  placeVillageBuilding,
  previewBattle,
  recruitTroops,
  respondUltimatum,
  saveGameState,
  sendDisasterRelief,
  sendSupplyConvoy,
  stabilizeNode,
  submitProposal,
  tickWorld,
  tradeMarketResource,
  upgradeFactionTier,
  upgradeNodeBuilding,
  upgradePlacedBuilding,
} from './game/engine';
import { FACTIONS_BY_ID } from './game/factions';
import {
  isSoundMuted,
  playBattle,
  playClick,
  playDisaster,
  playHarvest,
  playMarch,
  playQuestClaim,
  playRecruit,
  playUpgrade,
  playVote,
  setSoundMuted,
} from './game/sound';
import { GameState } from './game/types';

export function App() {
  const [savedPreview, setSavedPreview] = useState<GameState | null>(() => loadSavedGameState());
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [viewMode, setViewMode] = useState<'village' | 'world'>('world');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [dispatchMode, setDispatchMode] = useState<'none' | 'army' | 'convoy'>('none');
  const [dispatchRatio, setDispatchRatio] = useState<number>(0.65);
  const [pendingBattle, setPendingBattle] = useState<{
    fromNodeId: string;
    toNodeId: string;
    ratio: number;
  } | null>(null);
  const [showSupplyOverlay, setShowSupplyOverlay] = useState<boolean>(true);
  const [openModal, setOpenModal] = useState<'none' | 'musyawarah' | 'diplomasi'>('none');
  const [muted, setMuted] = useState<boolean>(() => isSoundMuted());
  const [toast, setToast] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const prevDisasterCountRef = useRef<number>(0);
  const prevBattleCountRef = useRef<number>(0);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4200);
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
    if (!next) playClick();
  };

  const handleStartSeason = (factionId: string) => {
    playUpgrade();
    const initial = createInitialState(factionId);
    saveGameState(initial);
    setSavedPreview(initial);
    setGameState(initial);
    setViewMode('world');
    setSelectedNodeId(FACTIONS_BY_ID[factionId].capitalNodeId);
    setDispatchMode('none');
    setPendingBattle(null);
    setOpenModal('none');
  };

  const handleResumeSaved = () => {
    if (!savedPreview) return;
    playClick();
    setGameState(savedPreview);
    setViewMode('world');
    setSelectedNodeId(savedPreview.playerVillage.homeNodeId);
    setDispatchMode('none');
    setPendingBattle(null);
    setOpenModal('none');
  };

  const handleClearSaved = () => {
    clearSavedGameState();
    setSavedPreview(null);
  };

  // Auto-save every 4 seconds while playing
  const latestStateRef = useRef<GameState | null>(null);
  latestStateRef.current = gameState;
  useEffect(() => {
    if (!gameState) return;
    const id = window.setInterval(() => {
      if (latestStateRef.current) {
        saveGameState(latestStateRef.current);
      }
    }, 4000);
    return () => {
      window.clearInterval(id);
      if (latestStateRef.current) saveGameState(latestStateRef.current);
    };
  }, [Boolean(gameState)]);

  // Audio feedback for incoming disasters & battles
  useEffect(() => {
    if (!gameState) return;
    if (gameState.activeDisasters.length > prevDisasterCountRef.current) {
      playDisaster();
    }
    prevDisasterCountRef.current = gameState.activeDisasters.length;

    const latestFx = gameState.battleEffects[gameState.battleEffects.length - 1];
    if (gameState.battleEffects.length > prevBattleCountRef.current && latestFx) {
      playBattle(latestFx.victory);
    }
    prevBattleCountRef.current = gameState.battleEffects.length;
  }, [gameState?.activeDisasters.length, gameState?.battleEffects.length]);

  // Simulation loop driven by requestAnimationFrame
  useEffect(() => {
    if (!gameState || gameState.speed === 0) return;
    let lastTime = performance.now();
    let accRealSec = 0;
    let rafId = 0;

    const loop = (now: number) => {
      const dtSec = Math.min(0.25, (now - lastTime) / 1000);
      lastTime = now;
      accRealSec += dtSec;

      if (accRealSec >= 0.25) {
        const chunk = accRealSec;
        accRealSec = 0;
        setGameState((prev) => {
          if (!prev || prev.speed === 0) return prev;
          // At speed 60x: 1 real second = 1 in-game minute
          // At speed 360x: 1 real second = 6 in-game minutes
          const deltaGameMinutes = (chunk * prev.speed) / 60;
          return tickWorld(prev, deltaGameMinutes);
        });
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [Boolean(gameState), gameState?.speed]);

  if (!gameState) {
    return (
      <FactionSelectScreen
        savedGame={savedPreview}
        onResumeSaved={handleResumeSaved}
        onClearSaved={handleClearSaved}
        onStart={handleStartSeason}
      />
    );
  }

  const handleActionResult = (
    res: { state: GameState; error?: string },
    onSuccessSound?: () => void,
  ) => {
    setGameState(res.state);
    if (res.error) {
      showToast(res.error);
    } else {
      onSuccessSound?.();
      saveGameState(res.state);
    }
  };

  const handleDispatchTarget = (targetNodeId: string) => {
    if (!selectedNodeId) return;
    if (dispatchMode === 'army') {
      const targetNode = gameState.nodes[targetNodeId];
      if (targetNode && targetNode.ownerFactionId !== gameState.playerFactionId) {
        // Show pre-battle terrain modifier preview modal before attacking enemy/neutral
        setPendingBattle({ fromNodeId: selectedNodeId, toNodeId: targetNodeId, ratio: dispatchRatio });
      } else {
        handleActionResult(dispatchArmy(gameState, selectedNodeId, targetNodeId, dispatchRatio), playMarch);
      }
    } else if (dispatchMode === 'convoy') {
      handleActionResult(sendSupplyConvoy(gameState, selectedNodeId, targetNodeId), playMarch);
    }
    setDispatchMode('none');
  };

  const handleAttackFromNearest = (targetNodeId: string) => {
    const best = findBestAttackSource(gameState, targetNodeId, dispatchRatio);
    if (!best) {
      showToast('Tidak ada wilayah dengan cukup pasukan untuk dikirim.');
      return;
    }
    setPendingBattle({ fromNodeId: best.fromNodeId, toNodeId: targetNodeId, ratio: dispatchRatio });
  };

  const handleEnterVillage = () => {
    playClick();
    setDispatchMode('none');
    setViewMode('village');
  };

  const activeBattlePreview = pendingBattle
    ? previewBattle(gameState, pendingBattle.fromNodeId, pendingBattle.toNodeId, pendingBattle.ratio)
    : null;

  const latestNotif = gameState.notifications[0];

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <TopHud
        state={gameState}
        viewMode={viewMode}
        showSupplyOverlay={showSupplyOverlay}
        muted={muted}
        onToggleMute={handleToggleMute}
        onChangeSpeed={(speed) => setGameState((s) => (s ? { ...s, speed } : s))}
        onJumpToSiege={() => {
          playClick();
          setGameState((s) => (s ? advanceToNextSiegeWindow(s) : s));
          showToast('Waktu dipercepat ke Siege Window (19.00 WIB)!');
        }}
        onToggleSupply={() => setShowSupplyOverlay((v) => !v)}
        onOpenMusyawarah={() => {
          playClick();
          setOpenModal('musyawarah');
        }}
        onOpenDiplomacy={() => {
          playClick();
          setOpenModal('diplomasi');
        }}
        onUpgradeTier={() => handleActionResult(upgradeFactionTier(gameState), playUpgrade)}
        onFocusDisaster={(nid) => {
          setViewMode('world');
          setSelectedNodeId(nid);
        }}
      />

      <main style={{ position: 'relative', flex: 1, minHeight: 0 }}>
        {viewMode === 'village' ? (
          <VillageViewCanvas
            state={gameState}
            onUpgradeBuilding={(uid) =>
              handleActionResult(upgradePlacedBuilding(gameState, uid), playUpgrade)
            }
            onHarvestBuilding={(uid) => {
              playHarvest();
              setGameState((s) => (s ? harvestPlacedBuilding(s, uid) : s));
            }}
            onHarvestAll={() => {
              playHarvest();
              setGameState((s) => (s ? harvestAllVillage(s) : s));
            }}
            onPlaceBuilding={(type, gx, gy) => {
              const res = placeVillageBuilding(gameState, type, gx, gy);
              handleActionResult(res, playUpgrade);
              return { ok: !res.error, uid: res.uid };
            }}
            onMoveBuilding={(uid, gx, gy) => {
              const res = moveVillageBuilding(gameState, uid, gx, gy);
              handleActionResult(res, playClick);
              return !res.error;
            }}
            onDemolishBuilding={(uid) => {
              const res = demolishVillageBuilding(gameState, uid);
              handleActionResult(res, playClick);
              return !res.error;
            }}
            onDonateSupply={() =>
              handleActionResult(donateSupplyToFaction(gameState), playQuestClaim)
            }
            onTradeMarket={(t) =>
              handleActionResult(tradeMarketResource(gameState, t), playHarvest)
            }
            onRecruitHome={(u, amt) =>
              handleActionResult(
                recruitTroops(gameState, gameState.playerVillage.homeNodeId, u, amt),
                playRecruit,
              )
            }
            onOpenMusyawarah={() => setOpenModal('musyawarah')}
          />
        ) : (
          <WorldMapCanvas
            state={gameState}
            selectedNodeId={selectedNodeId}
            dispatchMode={dispatchMode}
            dispatchRatio={dispatchRatio}
            showSupplyOverlay={showSupplyOverlay}
            onSelectNode={(id) => {
              playClick();
              setSelectedNodeId(id);
            }}
            onEnterCity={handleEnterVillage}
            onDispatchTarget={handleDispatchTarget}
            onCancelDispatch={() => setDispatchMode('none')}
          />
        )}

        {/* Guided Chapter 1 Quest Tracker */}
        <QuestTracker
          quests={gameState.quests}
          onClaim={(qid) => handleActionResult(claimQuestReward(gameState, qid), playQuestClaim)}
          onNavigateTarget={(target) => {
            playClick();
            if (target === 'musyawarah') setOpenModal('musyawarah');
            else setViewMode(target);
          }}
        />

        {/* RoK-style Bottom-Left View Switcher */}
        <button
          onClick={() => {
            playClick();
            setDispatchMode('none');
            setViewMode((v) => (v === 'village' ? 'world' : 'village'));
          }}
          className="btn-gold"
          style={{
            position: 'absolute',
            bottom: 14,
            left: 14,
            padding: '10px 16px',
            borderRadius: 12,
            fontSize: 13,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
            zIndex: 28,
          }}
        >
          {viewMode === 'village' ? (
            <>
              <Globe size={17} />
              Peta Nusantara
            </>
          ) : (
            <>
              <Home size={17} />
              Desaku
            </>
          )}
        </button>

        {/* Latest chronicle notification pill */}
        {(toast || latestNotif) && (
          <div
            className="panel-surface"
            style={{
              position: 'absolute',
              top: viewMode === 'village' ? 76 : 12,
              left: viewMode === 'village' ? 14 : 440,
              maxWidth: viewMode === 'village' ? 420 : 380,
              padding: '8px 12px',
              borderRadius: 10,
              fontSize: 12,
              borderColor: toast
                ? '#f87171'
                : latestNotif?.tone === 'danger'
                  ? '#ef4444'
                  : latestNotif?.tone === 'success'
                    ? '#22c55e'
                    : 'var(--border-gold)',
              zIndex: 18,
            }}
          >
            {toast ? `⚠️ ${toast}` : `📜 [H${latestNotif.day} ${String(latestNotif.hour).padStart(2, '0')}:00] ${latestNotif.text}`}
          </div>
        )}

        {/* Selected Node Drawer (World Map only) */}
        {viewMode === 'world' && selectedNodeId && (
          <NodeInspector
            state={gameState}
            nodeId={selectedNodeId}
            dispatchRatio={dispatchRatio}
            onChangeDispatchRatio={setDispatchRatio}
            onClose={() => {
              setSelectedNodeId(null);
              setDispatchMode('none');
            }}
            onUpgradeBuilding={(nid, b) =>
              handleActionResult(upgradeNodeBuilding(gameState, nid, b), playUpgrade)
            }
            onRecruit={(nid, u, amt) =>
              handleActionResult(recruitTroops(gameState, nid, u, amt), playRecruit)
            }
            onStartDispatchArmy={() => setDispatchMode('army')}
            onStartDispatchConvoy={() => setDispatchMode('convoy')}
            onAttackSelectedFromNearest={handleAttackFromNearest}
            onStabilizeNode={(nid) =>
              handleActionResult(stabilizeNode(gameState, nid), playUpgrade)
            }
            onSendDisasterRelief={(nid) =>
              handleActionResult(sendDisasterRelief(gameState, nid), playQuestClaim)
            }
            onBuildBridge={(eid) => handleActionResult(buildBridge(gameState, eid), playUpgrade)}
            onDestroyBridge={(eid) => handleActionResult(destroyBridge(gameState, eid), playClick)}
            onBuildMountainPass={(nid) =>
              handleActionResult(buildMountainPass(gameState, nid), playUpgrade)
            }
            onOpenMusyawarah={() => setOpenModal('musyawarah')}
            onEnterCity={handleEnterVillage}
          />
        )}
      </main>

      {/* Pre-battle Terrain Modifier Preview Modal */}
      {activeBattlePreview && pendingBattle && (
        <BattlePreviewModal
          state={gameState}
          preview={activeBattlePreview}
          onCancel={() => setPendingBattle(null)}
          onConfirm={() => {
            handleActionResult(
              dispatchArmy(
                gameState,
                pendingBattle.fromNodeId,
                pendingBattle.toNodeId,
                pendingBattle.ratio,
              ),
              playMarch,
            );
            setPendingBattle(null);
          }}
        />
      )}

      {/* Modals */}
      {openModal === 'musyawarah' && (
        <MusyawarahModal
          state={gameState}
          onClose={() => setOpenModal('none')}
          onVote={(pid, ch) => {
            playVote();
            setGameState((s) => (s ? castVote(s, pid, ch) : s));
          }}
          onSubmitProposal={(payload) =>
            handleActionResult(submitProposal(gameState, payload), playVote)
          }
        />
      )}

      {openModal === 'diplomasi' && (
        <DiplomacyPrasastiModal
          state={gameState}
          onClose={() => setOpenModal('none')}
          onRespondUltimatum={(wid, pay) =>
            setGameState((s) => (s ? respondUltimatum(s, wid, pay) : s))
          }
          onRestartSeason={() => {
            saveGameState(gameState);
            setSavedPreview(gameState);
            setGameState(null);
          }}
        />
      )}

      {/* Mandala Choice Dialog when defeating a rival capital */}
      {gameState.pendingMandalaChoice && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(4, 15, 13, 0.85)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
            zIndex: 60,
          }}
        >
          <div className="panel-surface" style={{ maxWidth: 520, borderRadius: 16, padding: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--gold-bright)', marginBottom: 8 }}>
              <Handshake size={24} />
              <h2 className="font-display" style={{ margin: 0, fontSize: 22 }}>
                Keputusan Mandala: {FACTIONS_BY_ID[gameState.pendingMandalaChoice.defeatedFactionId]?.name}
              </h2>
            </div>
            <p style={{ fontSize: 13, color: 'var(--parchment)', lineHeight: 1.6 }}>
              Balai Ibukota <strong>{gameState.nodes[gameState.pendingMandalaChoice.capturedNodeId]?.name}</strong>{' '}
              berhasil ditaklukkan! Pilih cara menegakkan kekuasaan Mandala atas wilayah yang kalah:
            </p>
            <div style={{ display: 'grid', gap: 10, marginTop: 16 }}>
              <button
                onClick={() => setGameState((s) => (s ? chooseMandalaOutcome(s, 'vassal') : s))}
                className="btn-gold"
                style={{ padding: 12, borderRadius: 10, textAlign: 'left', display: 'flex', gap: 10, alignItems: 'center' }}
              >
                <Crown size={20} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>Jadikan Vassal Mandala (Direkomendasikan)</div>
                  <div style={{ fontSize: 11, opacity: 0.85 }}>
                    Lawan tetap bermain, membayar upeti Beras/Rempah/Emas berkala & membuka jalur supply bagi pasukanku!
                  </div>
                </div>
              </button>
              <button
                onClick={() => setGameState((s) => (s ? chooseMandalaOutcome(s, 'annex') : s))}
                className="btn-ghost"
                style={{ padding: 12, borderRadius: 10, textAlign: 'left', display: 'flex', gap: 10, alignItems: 'center' }}
              >
                <Shield size={20} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>Kuasai Langsung Wilayahnya</div>
                  <div style={{ fontSize: 11, color: 'var(--parchment-muted)' }}>
                    Ibukota masuk kendali langsung dengan masa Konsolidasi 72 jam & risiko pemberontakan lebih tinggi.
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Season Victory Modal */}
      {gameState.winnerFactionId && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(4, 15, 13, 0.88)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
            zIndex: 70,
          }}
        >
          <div className="panel-surface" style={{ maxWidth: 480, borderRadius: 16, padding: 28, textAlign: 'center' }}>
            <div style={{ fontSize: 42, marginBottom: 8 }}>
              {FACTIONS_BY_ID[gameState.winnerFactionId]?.crest}
            </div>
            <h2 className="font-display" style={{ margin: 0, fontSize: 26, color: 'var(--gold-bright)' }}>
              Hegemoni Nusantara Tercapai!
            </h2>
            <p style={{ fontSize: 14, color: 'var(--parchment)', lineHeight: 1.6 }}>
              <strong>{FACTIONS_BY_ID[gameState.winnerFactionId]?.name}</strong> menuntaskan pembangunan{' '}
              <strong>Candi Agung</strong> pada Hari {gameState.day} dan dinobatkan sebagai pemenang Season 1!
            </p>
            <button
              onClick={() => setGameState(null)}
              className="btn-gold"
              style={{ marginTop: 12, padding: '10px 20px', borderRadius: 10, fontSize: 14 }}
            >
              Mulai Season Baru / Pilih Fraksi Lain
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
