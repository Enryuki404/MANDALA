import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Compass,
  Crown,
  Globe,
  Handshake,
  Home,
  ScrollText,
  Shield,
  X,
  XCircle,
} from 'lucide-react';
import { BattlePreviewModal } from './components/BattlePreviewModal';
import { DiplomacyPrasastiModal } from './components/DiplomacyPrasastiModal';
import { FactionSelectScreen } from './components/FactionSelectScreen';
import { ModalDialog } from './components/ModalDialog';
import { MusyawarahModal } from './components/MusyawarahModal';
import { NodeInspector } from './components/NodeInspector';
import { PlacementConfirmPanel } from './components/PlacementConfirmPanel';
import { QuestTracker } from './components/QuestTracker';
import { TopHud } from './components/TopHud';
import { VillageViewCanvas } from './components/VillageViewCanvas';
import { MapLayerState, WorldMapCanvas } from './components/WorldMapCanvas';
import {
  TIER_REQUIREMENTS,
  VILLAGE_TIER_LABELS,
  advanceToNextSiegeWindow,
  buildBridge,
  buildMountainPass,
  castVote,
  chooseMandalaOutcome,
  claimQuestReward,
  clearSavedGameState,
  createInitialState,
  createPlacementPreviewState,
  demolishVillageBuilding,
  destroyBridge,
  dispatchArmy,
  donateSupplyToFaction,
  findBestAttackSource,
  findNearestEligibleStartingNode,
  getDistanceToFactionCapital,
  getEligibleStartingNodes,
  getFactionHomeRegion,
  getFactionTierUpStatus,
  getOrCreateNodeVillage,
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
  const [placementState, setPlacementState] = useState<GameState | null>(null);
  const [placementSelectedNodeId, setPlacementSelectedNodeId] = useState<string | null>(null);
  const [focusTerritoryTrigger, setFocusTerritoryTrigger] = useState<number>(0);
  const [mapLayer, setMapLayer] = useState<MapLayerState>({ mode: 'nusantara', factionId: null });
  const [focusFactionRequest, setFocusFactionRequest] = useState<{
    factionId: string;
    seq: number;
  } | null>(null);
  const [exitToNusantaraTrigger, setExitToNusantaraTrigger] = useState<number>(0);
  const [returnCityFocus, setReturnCityFocus] = useState<{
    nodeId: string;
    factionId: string;
    seq: number;
  } | null>(null);
  const [viewMode, setViewMode] = useState<'village' | 'world'>('world');
  const [activeVillageNodeId, setActiveVillageNodeId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [dispatchMode, setDispatchMode] = useState<'none' | 'army' | 'convoy'>('none');
  const [dispatchRatio, setDispatchRatio] = useState<number>(0.65);
  const [pendingBattle, setPendingBattle] = useState<{
    fromNodeId: string;
    toNodeId: string;
    ratio: number;
  } | null>(null);
  const [showSupplyOverlay, setShowSupplyOverlay] = useState<boolean>(true);
  const [openModal, setOpenModal] = useState<'none' | 'musyawarah' | 'diplomasi' | 'tier_up'>('none');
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

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      setSoundMuted(next);
      if (!next) playClick();
      return next;
    });
  }, []);

  const handleChangeSpeed = useCallback((speed: 0 | 1 | 60 | 360) => {
    setGameState((s) => (s ? { ...s, speed } : s));
  }, []);

  const handleToggleSupply = useCallback(() => {
    setShowSupplyOverlay((v) => !v);
  }, []);

  const handleOpenMusyawarah = useCallback(() => {
    playClick();
    setOpenModal('musyawarah');
  }, []);

  const handleOpenDiplomacy = useCallback(() => {
    playClick();
    setOpenModal('diplomasi');
  }, []);

  // New game enters placement phase first (no ticks yet)
  const handleStartSeason = (factionId: string) => {
    playClick();
    const preview = createPlacementPreviewState(factionId);
    setGameState(null);
    setPlacementState(preview);
    setPlacementSelectedNodeId(null);
    setMapLayer({ mode: 'nusantara', factionId: null });
    setFocusFactionRequest(null);
    setReturnCityFocus(null);
    setViewMode('world');
    setActiveVillageNodeId(null);
    setSelectedNodeId(null);
    setDispatchMode('none');
    setPendingBattle(null);
    setOpenModal('none');
  };

  const handleConfirmStartingNode = (nodeId: string) => {
    if (!placementState) return;
    playUpgrade();
    const initial = createInitialState(placementState.playerFactionId, nodeId);
    saveGameState(initial);
    setSavedPreview(initial);
    setPlacementState(null);
    setPlacementSelectedNodeId(null);
    setGameState(initial);
    setReturnCityFocus(null);
    setViewMode('world');
    setActiveVillageNodeId(initial.playerVillage.homeNodeId);
    setSelectedNodeId(initial.playerVillage.homeNodeId);
    setDispatchMode('none');
    setPendingBattle(null);
    setOpenModal('none');
    setFocusTerritoryTrigger((n) => n + 1);
  };

  const handleAutoPickStartingNode = () => {
    if (!placementState) return;
    const nearest = findNearestEligibleStartingNode(placementState, placementState.playerFactionId);
    if (!nearest) {
      showToast('Tidak ada wilayah netral yang layak di region asal fraksi ini.');
      return;
    }
    handleConfirmStartingNode(nearest.id);
  };

  const handleCancelPlacement = () => {
    playClick();
    setPlacementState(null);
    setPlacementSelectedNodeId(null);
  };

  const handleResumeSaved = () => {
    if (!savedPreview) return;
    playClick();
    setPlacementState(null);
    setPlacementSelectedNodeId(null);
    setGameState(savedPreview);
    setMapLayer({ mode: 'nusantara', factionId: null });
    setFocusFactionRequest(null);
    setReturnCityFocus(null);
    setViewMode('world');
    setActiveVillageNodeId(savedPreview.playerVillage.homeNodeId);
    setSelectedNodeId(savedPreview.playerVillage.homeNodeId);
    setDispatchMode('none');
    setPendingBattle(null);
    setOpenModal('none');
  };

  const handleClearSaved = () => {
    clearSavedGameState();
    setSavedPreview(null);
  };

  const placementHomeRegion = useMemo(
    () =>
      placementState
        ? getFactionHomeRegion(placementState.nodes, placementState.playerFactionId)
        : null,
    [placementState],
  );

  const eligibleStartingNodes = useMemo(
    () =>
      placementState
        ? getEligibleStartingNodes(placementState.nodes, placementState.playerFactionId)
        : [],
    [placementState],
  );

  const eligibleNodeIds = useMemo(
    () => new Set(eligibleStartingNodes.map((n) => n.id)),
    [eligibleStartingNodes],
  );

  const placementSelectedNode =
    placementState && placementSelectedNodeId
      ? placementState.nodes[placementSelectedNodeId] ?? null
      : null;

  const placementDistanceInfo = useMemo(
    () =>
      placementState && placementSelectedNodeId
        ? getDistanceToFactionCapital(
            placementState,
            placementState.playerFactionId,
            placementSelectedNodeId,
          )
        : null,
    [placementState, placementSelectedNodeId],
  );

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

  // Exit Layer 3 (VillageViewCanvas) -> return to Layer 2 of player faction centered on the city node just left
  const exitVillageToWorld = (stateSnapshot: GameState | null, nodeIdOverride?: string) => {
    setDispatchMode('none');
    if (!stateSnapshot) {
      setViewMode('world');
      return;
    }
    const leftNodeId = nodeIdOverride ?? activeVillageNodeId ?? stateSnapshot.playerVillage.homeNodeId;
    const hasPlayerOwnedNodes = Object.values(stateSnapshot.nodes).some(
      (n) => n.ownerFactionId === stateSnapshot.playerFactionId,
    );
    if (hasPlayerOwnedNodes) {
      if (
        selectedNodeId &&
        stateSnapshot.nodes[selectedNodeId]?.ownerFactionId !== stateSnapshot.playerFactionId
      ) {
        setSelectedNodeId(null);
      }
      setMapLayer({ mode: 'fraksi', factionId: stateSnapshot.playerFactionId });
      setReturnCityFocus((prev) => ({
        nodeId: leftNodeId,
        factionId: stateSnapshot.playerFactionId,
        seq: (prev?.seq ?? 0) + 1,
      }));
    } else {
      setMapLayer({ mode: 'nusantara', factionId: null });
      setReturnCityFocus(null);
    }
    setViewMode('world');
  };

  // If the currently viewed village node stops being owned by the player, return to world map
  useEffect(() => {
    if (!gameState || viewMode !== 'village' || !activeVillageNodeId) return;
    const node = gameState.nodes[activeVillageNodeId];
    if (!node || node.ownerFactionId !== gameState.playerFactionId) {
      exitVillageToWorld(gameState, activeVillageNodeId);
      showToast('Wilayah yang sedang dibuka tidak lagi berada di bawah kendali fraksimu.');
    }
  }, [gameState, viewMode, activeVillageNodeId]);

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

  const isPlacementPhase = Boolean(placementState);
  const activeState = placementState ?? gameState;

  if (!activeState) {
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
    if (!gameState || !selectedNodeId) return;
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
    if (!gameState) return;
    const best = findBestAttackSource(gameState, targetNodeId, dispatchRatio);
    if (!best) {
      showToast('Tidak ada wilayah dengan cukup pasukan untuk dikirim.');
      return;
    }
    setPendingBattle({ fromNodeId: best.fromNodeId, toNodeId: targetNodeId, ratio: dispatchRatio });
  };

  const handleEnterVillage = (targetNodeId?: string) => {
    if (isPlacementPhase || !gameState) return;
    const nodeId = targetNodeId ?? gameState.playerVillage.homeNodeId;
    const { state: nextState, village } = getOrCreateNodeVillage(gameState, nodeId);
    if (!village) {
      showToast('Hanya wilayah milik fraksimu yang bisa dimasuki.');
      return;
    }
    playClick();
    if (nextState !== gameState) {
      setGameState(nextState);
      saveGameState(nextState);
    }
    setActiveVillageNodeId(nodeId);
    setDispatchMode('none');
    setViewMode('village');
  };

  const activeBattlePreview =
    gameState && pendingBattle
      ? previewBattle(gameState, pendingBattle.fromNodeId, pendingBattle.toNodeId, pendingBattle.ratio)
      : null;

  const latestNotif = gameState?.notifications[0];
  const placementFactionDef = placementState
    ? FACTIONS_BY_ID[placementState.playerFactionId]
    : null;

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {isPlacementPhase && placementFactionDef ? (
        <header
          className="panel-surface"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '10px 16px',
            borderLeft: 'none',
            borderRight: 'none',
            borderTop: 'none',
            zIndex: 30,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                background: placementFactionDef.color,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 20,
                border: '1.5px solid #fde68a',
              }}
            >
              {placementFactionDef.crest}
            </div>
            <div>
              <div style={{ fontSize: 10, color: 'var(--gold)', fontWeight: 700, letterSpacing: '0.08em' }}>
                FASE PENEMPATAN DESA AWAL • {placementHomeRegion?.toUpperCase()}
              </div>
              <div className="font-display" style={{ fontSize: 16, fontWeight: 700, color: 'var(--gold-bright)' }}>
                Pilih Lokasi Desa untuk {placementFactionDef.name}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--parchment-muted)' }}>
                Klik salah satu dari <strong style={{ color: '#fde047' }}>{eligibleStartingNodes.length} wilayah netral bercincin emas</strong> di region {placementHomeRegion} untuk meninjau & mendirikan desamu.
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              onClick={handleAutoPickStartingNode}
              disabled={eligibleStartingNodes.length === 0}
              className="btn-gold"
              title="Otomatis pilih wilayah layak terdekat dengan ibukota fraksi"
              style={{
                padding: '8px 14px',
                borderRadius: 9,
                fontSize: 12.5,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Compass size={15} aria-hidden="true" />
              Pilih Otomatis
            </button>
            <button
              onClick={handleCancelPlacement}
              className="btn-ghost"
              style={{
                padding: '8px 12px',
                borderRadius: 9,
                fontSize: 12,
                display: 'flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <ArrowLeft size={14} />
              Ganti Fraksi
            </button>
          </div>
        </header>
      ) : (
        gameState && (
          <TopHud
            state={gameState}
            viewMode={viewMode}
            showSupplyOverlay={showSupplyOverlay}
            muted={muted}
            onToggleMute={handleToggleMute}
            onChangeSpeed={handleChangeSpeed}
            onJumpToSiege={() => {
              playClick();
              setGameState((s) => (s ? advanceToNextSiegeWindow(s) : s));
              showToast('Waktu dipercepat ke Siege Window (19.00 WIB)!');
            }}
            onToggleSupply={handleToggleSupply}
            onOpenMusyawarah={handleOpenMusyawarah}
            onOpenDiplomacy={handleOpenDiplomacy}
            onUpgradeTier={() => {
              playClick();
              setOpenModal('tier_up');
            }}
            onFocusDisaster={(nid) => {
              const targetNode = gameState.nodes[nid];
              if (targetNode && targetNode.ownerFactionId === gameState.playerFactionId) {
                setMapLayer({ mode: 'fraksi', factionId: gameState.playerFactionId });
                setReturnCityFocus((prev) => ({
                  nodeId: nid,
                  factionId: gameState.playerFactionId,
                  seq: (prev?.seq ?? 0) + 1,
                }));
                if (viewMode === 'world') {
                  setFocusFactionRequest((prev) => ({
                    factionId: gameState.playerFactionId,
                    seq: (prev?.seq ?? 0) + 1,
                  }));
                }
              } else {
                setMapLayer({ mode: 'nusantara', factionId: null });
                setReturnCityFocus(null);
                if (viewMode === 'world' && mapLayer.mode === 'fraksi') {
                  setExitToNusantaraTrigger((n) => n + 1);
                }
              }
              setViewMode('world');
              setSelectedNodeId(nid);
            }}
          />
        )
      )}

      <main style={{ position: 'relative', flex: 1, minHeight: 0 }}>
        {!isPlacementPhase && gameState && viewMode === 'village' ? (() => {
          const currentVillageNodeId = activeVillageNodeId ?? gameState.playerVillage.homeNodeId;
          return (
            <VillageViewCanvas
              state={gameState}
              nodeId={currentVillageNodeId}
              onUpgradeBuilding={(uid) => {
                const res = upgradePlacedBuilding(gameState, uid, currentVillageNodeId);
                handleActionResult(res, playUpgrade);
                return !res.error;
              }}
              onHarvestBuilding={(uid) => {
                playHarvest();
                setGameState((s) => (s ? harvestPlacedBuilding(s, uid, currentVillageNodeId) : s));
              }}
              onHarvestAll={() => {
                playHarvest();
                setGameState((s) => (s ? harvestAllVillage(s, currentVillageNodeId) : s));
              }}
              onPlaceBuilding={(type, gx, gy) => {
                const res = placeVillageBuilding(gameState, type, gx, gy, currentVillageNodeId);
                handleActionResult(res, playUpgrade);
                return { ok: !res.error, uid: res.uid };
              }}
              onMoveBuilding={(uid, gx, gy) => {
                const res = moveVillageBuilding(gameState, uid, gx, gy, currentVillageNodeId);
                handleActionResult(res, playClick);
                return !res.error;
              }}
              onDemolishBuilding={(uid) => {
                const res = demolishVillageBuilding(gameState, uid, currentVillageNodeId);
                handleActionResult(res, playClick);
                return !res.error;
              }}
              onDonateSupply={() =>
                handleActionResult(donateSupplyToFaction(gameState), playQuestClaim)
              }
              onTradeMarket={(t) =>
                handleActionResult(tradeMarketResource(gameState, t, currentVillageNodeId), playHarvest)
              }
              onRecruitHome={(u, amt) =>
                handleActionResult(
                  recruitTroops(gameState, currentVillageNodeId, u, amt),
                  playRecruit,
                )
              }
              onOpenMusyawarah={() => setOpenModal('musyawarah')}
            />
          );
        })() : (
          <WorldMapCanvas
            state={activeState}
            selectedNodeId={isPlacementPhase ? placementSelectedNodeId : selectedNodeId}
            dispatchMode={isPlacementPhase ? 'none' : dispatchMode}
            dispatchRatio={dispatchRatio}
            showSupplyOverlay={isPlacementPhase ? false : showSupplyOverlay}
            placementMode={isPlacementPhase}
            eligibleNodeIds={isPlacementPhase ? eligibleNodeIds : undefined}
            placementFocusRegion={isPlacementPhase ? placementHomeRegion : null}
            focusTerritoryTrigger={focusTerritoryTrigger}
            mapLayer={isPlacementPhase ? undefined : mapLayer}
            onMapLayerChange={isPlacementPhase ? undefined : setMapLayer}
            focusFactionRequest={isPlacementPhase ? null : focusFactionRequest}
            exitToNusantaraTrigger={isPlacementPhase ? 0 : exitToNusantaraTrigger}
            returnCityFocus={isPlacementPhase ? null : returnCityFocus}
            onSelectNode={(id) => {
              playClick();
              if (isPlacementPhase) {
                setPlacementSelectedNodeId(id);
              } else {
                setSelectedNodeId(id);
              }
            }}
            onEnterCity={handleEnterVillage}
            onDispatchTarget={handleDispatchTarget}
            onCancelDispatch={() => setDispatchMode('none')}
          />
        )}

        {/* Placement Confirmation Panel */}
        {isPlacementPhase && placementState && placementSelectedNode && (
          <PlacementConfirmPanel
            state={placementState}
            node={placementSelectedNode}
            distanceInfo={placementDistanceInfo}
            onConfirm={(nid) => handleConfirmStartingNode(nid)}
            onChooseOther={() => {
              playClick();
              setPlacementSelectedNodeId(null);
            }}
          />
        )}

        {/* Guided Chapter 1 Quest Tracker (active gameplay only) */}
        {!isPlacementPhase && gameState && (
          <QuestTracker
            quests={gameState.quests}
            onClaim={(qid) => handleActionResult(claimQuestReward(gameState, qid), playQuestClaim)}
            onNavigateTarget={(target) => {
              if (target === 'musyawarah') {
                playClick();
                setOpenModal('musyawarah');
              } else if (target === 'village') {
                handleEnterVillage(gameState.playerVillage.homeNodeId);
              } else {
                playClick();
                if (viewMode === 'village') {
                  exitVillageToWorld(gameState);
                } else {
                  setViewMode(target);
                }
              }
            }}
          />
        )}

        {/* RoK-style Bottom-Left View Switcher (active gameplay only) */}
        {!isPlacementPhase && gameState && (
          <button
            onClick={() => {
              if (viewMode === 'village') {
                playClick();
                exitVillageToWorld(gameState);
              } else {
                handleEnterVillage(gameState.playerVillage.homeNodeId);
              }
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
        )}

        {/* Latest chronicle notification pill */}
        {(toast || (!isPlacementPhase && latestNotif)) && (
          <div
            role={toast ? 'alert' : 'status'}
            aria-live={toast ? 'assertive' : 'polite'}
            className={`panel-surface world-toast-pill ${viewMode === 'village' ? 'world-toast-pill--village' : ''}`}
            style={{
              padding: '8px 12px',
              borderRadius: 10,
              fontSize: 12,
              display: 'flex',
              alignItems: 'center',
              gap: 7,
              borderColor: toast
                ? '#f87171'
                : latestNotif?.tone === 'danger'
                  ? '#ef4444'
                  : latestNotif?.tone === 'success'
                    ? '#22c55e'
                    : 'var(--border-gold)',
            }}
          >
            {toast ? (
              <>
                <AlertTriangle size={14} color="#fca5a5" style={{ flexShrink: 0 }} aria-hidden="true" />
                <span>{toast}</span>
              </>
            ) : latestNotif ? (
              <>
                <ScrollText size={14} color="var(--gold-bright)" style={{ flexShrink: 0 }} aria-hidden="true" />
                <span>
                  [H{latestNotif.day} {String(latestNotif.hour).padStart(2, '0')}:00] {latestNotif.text}
                </span>
              </>
            ) : null}
          </div>
        )}

        {/* Selected Node Drawer (World Map, active gameplay only) */}
        {!isPlacementPhase && gameState && viewMode === 'world' && selectedNodeId && (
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
            onStartDispatchArmy={() => {
              setDispatchMode('army');
              if (mapLayer.mode === 'fraksi') {
                setExitToNusantaraTrigger((n) => n + 1);
              }
            }}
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
            onViewFactionTerritory={(fid) => {
              playClick();
              setDispatchMode('none');
              setFocusFactionRequest((prev) => ({ factionId: fid, seq: (prev?.seq ?? 0) + 1 }));
            }}
          />
        )}
      </main>

      {/* Pre-battle Terrain Modifier Preview Modal */}
      {!isPlacementPhase && gameState && activeBattlePreview && pendingBattle && (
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
      {!isPlacementPhase && gameState && openModal === 'musyawarah' && (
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

      {!isPlacementPhase && gameState && openModal === 'diplomasi' && (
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

      {/* Tier-Up Requirements Modal (shows interior-filled & faction tier requirements in Indonesian) */}
      {!isPlacementPhase && gameState && openModal === 'tier_up' && (() => {
        const tierStatus = getFactionTierUpStatus(gameState);
        const faction = gameState.factions[gameState.playerFactionId];
        const nextLabel = tierStatus.nextTier ? TIER_REQUIREMENTS[tierStatus.nextTier].label : null;
        return (
          <ModalDialog
            ariaLabelledBy="tier-up-modal-title"
            onClose={() => setOpenModal('none')}
            zIndex={55}
            backdropBackground="rgba(4, 15, 13, 0.82)"
          >
            <div
              className="panel-surface"
              style={{
                maxWidth: 540,
                width: '100%',
                borderRadius: 16,
                padding: 22,
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
                maxHeight: '88vh',
                overflowY: 'auto',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Crown size={22} color="var(--gold-bright)" aria-hidden="true" />
                  <div>
                    <div style={{ fontSize: 10.5, color: 'var(--gold)', fontWeight: 700 }}>
                      KENAIKAN TINGKAT PEMERINTAHAN
                    </div>
                    <h2 id="tier-up-modal-title" className="font-display" style={{ margin: 0, fontSize: 20, color: 'var(--gold-bright)' }}>
                      {nextLabel
                        ? `${TIER_REQUIREMENTS[tierStatus.currentTier].label} → ${nextLabel}`
                        : 'Tingkat Tertinggi Tercapai'}
                    </h2>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenModal('none')}
                  className="btn-ghost"
                  aria-label="Tutup dialog naik tier"
                  style={{ padding: 5, borderRadius: 7 }}
                >
                  <X size={15} aria-hidden="true" />
                </button>
              </div>

              {tierStatus.nextTier ? (
                <>
                  {/* 1. Territory count */}
                  <div
                    style={{
                      background: 'rgba(0,0,0,0.26)',
                      borderRadius: 10,
                      padding: 12,
                      border: tierStatus.nodesReady
                        ? '1px solid rgba(34, 197, 94, 0.4)'
                        : '1px solid rgba(248, 113, 113, 0.4)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: 12.5,
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                      {tierStatus.nodesReady ? (
                        <CheckCircle2 size={15} color="#86efac" aria-hidden="true" />
                      ) : (
                        <XCircle size={15} color="#fca5a5" aria-hidden="true" />
                      )}
                      Wilayah Dikuasai Fraksi
                    </span>
                    <strong style={{ color: tierStatus.nodesReady ? '#86efac' : '#fca5a5' }}>
                      {tierStatus.ownedNodes} / {tierStatus.minNodes} wilayah
                    </strong>
                  </div>

                  {/* 2. Home village interior filled requirement */}
                  {tierStatus.interiorRequired && tierStatus.homeVillageStatus && (
                    <div
                      style={{
                        background: 'rgba(0,0,0,0.26)',
                        borderRadius: 10,
                        padding: 12,
                        border: tierStatus.interiorReady
                          ? '1px solid rgba(34, 197, 94, 0.4)'
                          : '1px solid rgba(248, 113, 113, 0.45)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontWeight: 700 }}>
                          {tierStatus.interiorReady ? (
                            <CheckCircle2 size={15} color="#86efac" aria-hidden="true" />
                          ) : (
                            <XCircle size={15} color="#fca5a5" aria-hidden="true" />
                          )}
                          Interior Desa Utama Terisi Penuh (Tier {VILLAGE_TIER_LABELS[tierStatus.homeVillageStatus.currentTier]})
                        </span>
                        <strong style={{ color: tierStatus.interiorReady ? '#86efac' : '#fde68a' }}>
                          {tierStatus.homeVillageStatus.builtCount}/{tierStatus.homeVillageStatus.totalCount}
                        </strong>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--parchment-muted)', lineHeight: 1.45 }}>
                        Setiap jenis bangunan yang tersedia pada tier saat ini wajib sudah selesai dibangun minimal 1 kali di desa utamamu ({gameState.playerVillage.name}).
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 5 }}>
                        {tierStatus.homeVillageStatus.requirements.map((item) => {
                          const isBuilt = item.status === 'built';
                          const isBuilding = item.status === 'building';
                          return (
                            <div
                              key={item.type}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 5,
                                padding: '5px 7px',
                                borderRadius: 7,
                                fontSize: 11,
                                background: isBuilt
                                  ? 'rgba(34, 197, 94, 0.12)'
                                  : isBuilding
                                    ? 'rgba(245, 158, 11, 0.14)'
                                    : 'rgba(239, 68, 68, 0.12)',
                                color: isBuilt ? '#bbf7d0' : isBuilding ? '#fde68a' : '#fecaca',
                              }}
                            >
                              {isBuilt ? (
                                <CheckCircle2 size={12} style={{ flexShrink: 0 }} aria-hidden="true" />
                              ) : isBuilding ? (
                                <Clock size={12} style={{ flexShrink: 0 }} aria-hidden="true" />
                              ) : (
                                <XCircle size={12} style={{ flexShrink: 0 }} aria-hidden="true" />
                              )}
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {item.name}
                                {!isBuilt && !isBuilding && item.unlockBalaiLevel > tierStatus.homeVillageStatus!.currentBalaiLevel
                                  ? ` (Balai Lv.${item.unlockBalaiLevel})`
                                  : isBuilding
                                    ? ' (Dibangun)'
                                    : ''}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                      {!tierStatus.interiorReady && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenModal('none');
                            handleEnterVillage(gameState.playerVillage.homeNodeId);
                          }}
                          className="btn-ghost"
                          style={{
                            padding: '6px 10px',
                            borderRadius: 8,
                            fontSize: 11.5,
                            alignSelf: 'flex-start',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                          }}
                        >
                          <Home size={13} aria-hidden="true" /> Masuk Desa untuk Melengkapi Bangunan
                        </button>
                      )}
                    </div>
                  )}

                  {/* 3. Resources */}
                  <div
                    style={{
                      background: 'rgba(0,0,0,0.26)',
                      borderRadius: 10,
                      padding: 12,
                      border: tierStatus.resourcesReady
                        ? '1px solid rgba(34, 197, 94, 0.4)'
                        : '1px solid rgba(248, 113, 113, 0.4)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 700 }}>
                      {tierStatus.resourcesReady ? (
                        <CheckCircle2 size={15} color="#86efac" aria-hidden="true" />
                      ) : (
                        <XCircle size={15} color="#fca5a5" aria-hidden="true" />
                      )}
                      Biaya Sumber Daya
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, fontSize: 11.5 }}>
                      {Object.entries(tierStatus.cost).map(([k, v]) => {
                        if (!v) return null;
                        const have = Math.floor(faction.resources[k as keyof typeof faction.resources] ?? 0);
                        const ok = have >= v;
                        return (
                          <span
                            key={k}
                            style={{
                              padding: '3px 8px',
                              borderRadius: 6,
                              background: ok ? 'rgba(34,197,94,0.12)' : 'rgba(239,68,68,0.16)',
                              color: ok ? '#bbf7d0' : '#fecaca',
                            }}
                          >
                            {k}: <strong>{have}</strong>/{v}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  {/* Summary of unmet requirements */}
                  {tierStatus.unmetReasons.length > 0 && (
                    <div
                      style={{
                        background: 'rgba(127, 29, 29, 0.3)',
                        border: '1px solid rgba(248, 113, 113, 0.5)',
                        borderRadius: 9,
                        padding: '8px 10px',
                        fontSize: 11.5,
                        color: '#fecaca',
                        lineHeight: 1.5,
                      }}
                    >
                      <div style={{ fontWeight: 700, marginBottom: 3 }}>Syarat yang belum terpenuhi:</div>
                      {tierStatus.unmetReasons.map((reason, idx) => (
                        <div key={idx}>• {reason}</div>
                      ))}
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
                    <button
                      type="button"
                      onClick={() => setOpenModal('none')}
                      className="btn-ghost"
                      style={{ padding: '8px 14px', borderRadius: 9, fontSize: 12.5 }}
                    >
                      Tutup
                    </button>
                    <button
                      type="button"
                      disabled={!tierStatus.canUpgrade}
                      onClick={() => {
                        const res = upgradeFactionTier(gameState);
                        handleActionResult(res, playUpgrade);
                        if (!res.error) setOpenModal('none');
                      }}
                      className="btn-gold"
                      style={{ padding: '8px 16px', borderRadius: 9, fontSize: 12.5 }}
                    >
                      Sahkan Naik ke {nextLabel}
                    </button>
                  </div>
                </>
              ) : (
                <p style={{ margin: 0, fontSize: 13, color: '#86efac' }}>
                  Fraksimu sudah mencapai tingkat tertinggi Kerajaan / Kesultanan!
                </p>
              )}
            </div>
          </ModalDialog>
        );
      })()}

      {/* Mandala Choice Dialog when defeating a rival capital */}
      {!isPlacementPhase && gameState?.pendingMandalaChoice && (
        <ModalDialog
          ariaLabelledBy="mandala-choice-title"
          dismissible={false}
          zIndex={60}
          backdropBackground="rgba(4, 15, 13, 0.85)"
        >
          <div className="panel-surface" style={{ maxWidth: 520, width: '100%', borderRadius: 16, padding: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--gold-bright)', marginBottom: 8 }}>
              <Handshake size={24} aria-hidden="true" />
              <h2 id="mandala-choice-title" className="font-display" style={{ margin: 0, fontSize: 22 }}>
                Keputusan Mandala: {FACTIONS_BY_ID[gameState.pendingMandalaChoice.defeatedFactionId]?.name}
              </h2>
            </div>
            <p style={{ fontSize: 13, color: 'var(--parchment)', lineHeight: 1.6 }}>
              Balai Ibukota <strong>{gameState.nodes[gameState.pendingMandalaChoice.capturedNodeId]?.name}</strong>{' '}
              berhasil ditaklukkan! Pilih cara menegakkan kekuasaan Mandala atas wilayah yang kalah:
            </p>
            <div style={{ display: 'grid', gap: 10, marginTop: 16 }}>
              <button
                type="button"
                onClick={() => setGameState((s) => (s ? chooseMandalaOutcome(s, 'vassal') : s))}
                className="btn-gold"
                style={{ padding: 12, borderRadius: 10, textAlign: 'left', display: 'flex', gap: 10, alignItems: 'center' }}
              >
                <Crown size={20} aria-hidden="true" />
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>Jadikan Vassal Mandala (Direkomendasikan)</div>
                  <div style={{ fontSize: 11, opacity: 0.85 }}>
                    Lawan tetap bermain, membayar upeti Beras/Rempah/Emas berkala & membuka jalur supply bagi pasukanku!
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setGameState((s) => (s ? chooseMandalaOutcome(s, 'annex') : s))}
                className="btn-ghost"
                style={{ padding: 12, borderRadius: 10, textAlign: 'left', display: 'flex', gap: 10, alignItems: 'center' }}
              >
                <Shield size={20} aria-hidden="true" />
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>Kuasai Langsung Wilayahnya</div>
                  <div style={{ fontSize: 11, color: 'var(--parchment-muted)' }}>
                    Ibukota masuk kendali langsung dengan masa Konsolidasi 72 jam & risiko pemberontakan lebih tinggi.
                  </div>
                </div>
              </button>
            </div>
          </div>
        </ModalDialog>
      )}

      {/* Season Victory Modal */}
      {!isPlacementPhase && gameState?.winnerFactionId && (
        <ModalDialog
          ariaLabelledBy="season-victory-title"
          onClose={() => setGameState(null)}
          zIndex={70}
          backdropBackground="rgba(4, 15, 13, 0.88)"
        >
          <div className="panel-surface" style={{ maxWidth: 480, width: '100%', borderRadius: 16, padding: 28, textAlign: 'center' }}>
            <div style={{ fontSize: 42, marginBottom: 8 }} aria-hidden="true">
              {FACTIONS_BY_ID[gameState.winnerFactionId]?.crest}
            </div>
            <h2 id="season-victory-title" className="font-display" style={{ margin: 0, fontSize: 26, color: 'var(--gold-bright)' }}>
              Hegemoni Nusantara Tercapai!
            </h2>
            <p style={{ fontSize: 14, color: 'var(--parchment)', lineHeight: 1.6 }}>
              <strong>{FACTIONS_BY_ID[gameState.winnerFactionId]?.name}</strong> menuntaskan pembangunan{' '}
              <strong>Candi Agung</strong> pada Hari {gameState.day} dan dinobatkan sebagai pemenang Season 1!
            </p>
            <button
              type="button"
              onClick={() => setGameState(null)}
              className="btn-gold"
              style={{ marginTop: 12, padding: '10px 20px', borderRadius: 10, fontSize: 14 }}
            >
              Mulai Season Baru / Pilih Fraksi Lain
            </button>
          </div>
        </ModalDialog>
      )}
    </div>
  );
}

export default App;
