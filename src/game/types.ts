export type ResourceType = 'beras' | 'kayu' | 'besi' | 'garam' | 'rempah' | 'emas';

export type ResourcePool = Record<ResourceType, number>;

export type IslandRegion =
  | 'Sumatra'
  | 'Jawa'
  | 'Kalimantan'
  | 'Bali & Nusa Tenggara'
  | 'Sulawesi'
  | 'Maluku & Papua';

export type FactionTier = 'dusun' | 'desa' | 'kadipaten' | 'kerajaan';

export type VillageTier = 'desa' | 'kadipaten' | 'kerajaan';

export type NodeType =
  | 'ibukota'
  | 'pelabuhan'
  | 'lumbung'
  | 'hutan'
  | 'tambang'
  | 'garam'
  | 'rempah'
  | 'pasar';

export type EdgeType = 'darat' | 'sungai' | 'laut';

export type TerrainType =
  | 'savana'
  | 'hutan_hujan'
  | 'sawah'
  | 'pegunungan'
  | 'rawa'
  | 'pesisir';

export type SupplyStatus = 'aman' | 'terancam' | 'terputus';

export type BuildingType = 'sawah' | 'lumbung' | 'barak' | 'benteng' | 'pelabuhan';

export type UnitType = 'infanteri' | 'pemanah' | 'kavaleri' | 'meriam' | 'armada';

export type ArmyComposition = Record<UnitType, number>;

export interface CommanderDef {
  id: string;
  name: string;
  title: string;
  specialization: string;
  bonusSummary: string;
  combatBonus: number;
  seaBonus: number;
  siegeBonus: number;
  economyBonus: number;
}

export interface FactionModifiers {
  berasProd: number;
  kayuProd: number;
  besiProd: number;
  garamProd: number;
  rempahProd: number;
  emasProd: number;
  landCombat: number;
  seaSpeed: number;
  siegePower: number;
  defenseBonus: number;
  musyawarahBonus: number;
  vassalUpetiBonus: number;
  shipCostMult: number;
}

export interface FactionDef {
  id: string;
  name: string;
  island: IslandRegion;
  color: string;
  crest: string;
  capitalName: string;
  capitalNodeId: string;
  tagline: string;
  uniqueUnit: string;
  strengths: string;
  weaknesses: string;
  commander: CommanderDef;
  modifiers: FactionModifiers;
}

export interface MapNode {
  id: string;
  name: string;
  region: IslandRegion;
  type: NodeType;
  x: number;
  y: number;
  ownerFactionId: string | null;
  isCapital: boolean;
  originalFactionId: string | null;
  garrison: ArmyComposition;
  morale: number;
  buildings: Record<BuildingType, number>;
  baseProduction: Partial<ResourcePool>;
  supplyStatus: SupplyStatus;
  consolidationHoursLeft: number;
  besiegedByFactionId: string | null;
  siegeProgress: number;
  rebellionRisk: number;
  terrain: TerrainType;
  riverside: boolean;
  coastal: boolean;
  mountainPass: boolean;
  encampHours: number;
}

export interface MapEdge {
  id: string;
  from: string;
  to: string;
  type: EdgeType;
  distance: number;
  riverCrossing: boolean;
  bridge: boolean;
}

export interface MovingForce {
  id: string;
  kind: 'army' | 'convoy';
  factionId: string;
  commanderId: string | null;
  fromNodeId: string;
  toNodeId: string;
  path: string[];
  currentSegmentIndex: number;
  segmentProgress: number;
  troops: ArmyComposition;
  cargo: Partial<ResourcePool>;
  morale: number;
  supplyStatus: SupplyStatus;
  mission: 'attack' | 'reinforce' | 'convoy';
}

export type DiplomaticRelation = 'damai' | 'nap' | 'aliansi' | 'perang';

export type CasusBelli =
  | 'perebutan_pelabuhan'
  | 'balas_raid_supply'
  | 'ekspansi_mandala'
  | 'pembebasan_vassal';

export interface WarDeclaration {
  id: string;
  attackerId: string;
  defenderId: string;
  casusBelli: CasusBelli;
  status: 'ultimatum' | 'aktif';
  ultimatumHoursLeft: number;
  warExhaustionAttacker: number;
  warExhaustionDefender: number;
  startedDay: number;
}

export interface VassalPact {
  vassalFactionId: string;
  overlordFactionId: string;
  upetiRate: number;
  startedDay: number;
}

export type ProposalType =
  | 'declare_war'
  | 'gencatan_senjata'
  | 'pajak'
  | 'proyek_benteng'
  | 'candi_agung'
  | 'mosi_tidak_percaya';

export interface Proposal {
  id: string;
  factionId: string;
  proposerName: string;
  type: ProposalType;
  title: string;
  description: string;
  targetFactionId?: string;
  casusBelli?: CasusBelli;
  taxValue?: number;
  votesFor: number;
  votesAgainst: number;
  playerVoted: 'for' | 'against' | null;
  hoursLeft: number;
  status: 'voting' | 'lulus' | 'ditolak';
}

export type DisasterType =
  | 'gunung_meletus'
  | 'gempa_bumi'
  | 'tsunami'
  | 'badai_laut'
  | 'kemarau_panjang'
  | 'kebakaran_rumput'
  | 'banjir_sungai';

export interface ActiveDisaster {
  id: string;
  type: DisasterType;
  name: string;
  nodeId: string;
  region: IslandRegion;
  hoursLeft: number;
  totalHours: number;
  severity: 1 | 2 | 3;
  summary: string;
  reliefApplied: boolean;
}

export interface PrasastiEntry {
  id: string;
  day: number;
  hour: number;
  minute: number;
  category: 'perang' | 'diplomasi' | 'vassal' | 'politik' | 'keajaiban' | 'bencana';
  text: string;
}

export interface PendingMandalaChoice {
  capturedNodeId: string;
  defeatedFactionId: string;
  victorFactionId: string;
}

export interface FactionState {
  id: string;
  tier: FactionTier;
  resources: ResourcePool;
  ratesPerHour: ResourcePool;
  taxRate: number;
  treasuryEmas: number;
  council: {
    adipati: string;
    senopati: string;
    syahbandar: string;
    bendahara: string;
  };
  candiAgungProgress: number;
  candiAgungActive: boolean;
  protectionHoursLeft: number;
  aiCooldownHours: number;
  contributionPoints: number;
}

export interface GameNotification {
  id: string;
  text: string;
  tone: 'info' | 'warn' | 'danger' | 'success';
  day: number;
  hour: number;
}

export type VillageBuildingId =
  | 'pendopo'
  | 'sawah'
  | 'lumbung'
  | 'jati'
  | 'pandai_besi'
  | 'pasar'
  | 'pelabuhan'
  | 'barak'
  | 'benteng'
  | 'tembok'
  | 'jalan'
  | 'kebun_rempah'
  | 'balai_prajurit'
  | 'candi';

export interface PlacedVillageBuilding {
  uid: string;
  type: VillageBuildingId;
  gx: number;
  gy: number;
  size: 1 | 2;
  level: number;
  pendingHarvest: number;
}

export interface ActiveConstruction {
  id: string;
  kind: 'build' | 'upgrade';
  buildingUid: string;
  buildingType: VillageBuildingId;
  targetLevel: number;
  remainingGameMinutes: number;
  totalGameMinutes: number;
}

export type PlayerRoleInFaction =
  | 'Kepala Dusun'
  | 'Kepala Desa'
  | 'Syahbandar'
  | 'Adipati';

export interface FellowVillager {
  id: string;
  name: string;
  villageName: string;
  role: string;
  contribution: number;
}

export type NodeDepositType = 'kayu' | 'pangan' | 'batu' | 'besi' | 'garam' | 'rempah';

export type InteriorTileChar = 'P' | 'H' | 'A' | 'T' | 'S' | 'L' | 'B';

export interface NodeResourceDeposit {
  id: string;
  type: NodeDepositType;
  gx: number;
  gy: number;
  quantity: number;
  maxQuantity: number;
  terrainTile: InteriorTileChar;
}

export interface NodeVillageData {
  nodeId: string;
  name: string;
  tier: VillageTier;
  tileRows: string[];
  deposits?: NodeResourceDeposit[];
  placedBuildings: PlacedVillageBuilding[];
  activeConstructions: ActiveConstruction[];
}

export interface PlayerVillage {
  name: string;
  homeNodeId: string;
  tier: FactionTier;
  role: PlayerRoleInFaction;
  placedBuildings: PlacedVillageBuilding[];
  baseDefenseScore: number;
  adjacencyBonusPct: number;
  fellowMembers: FellowVillager[];
  totalDonatedBeras: number;
}

export type MarketTradeType = 'sell_rempah' | 'buy_beras' | 'buy_kayu';

export interface QuestItem {
  id: string;
  title: string;
  description: string;
  targetView: 'village' | 'world' | 'musyawarah';
  completed: boolean;
  claimed: boolean;
  reward: Partial<ResourcePool>;
  rewardContribution: number;
}

export interface BattleEffect {
  id: string;
  nodeId: string;
  x: number;
  y: number;
  victory: boolean;
  createdAt: number;
}

export interface GameStats {
  harvests: number;
  upgrades: number;
  battlesWon: number;
  nodesCaptured: number;
  votesCast: number;
  recruits: number;
}

export interface GameState {
  playerFactionId: string;
  speed: 0 | 1 | 60 | 360;
  totalGameMinutes: number;
  day: number;
  hour: number;
  minute: number;
  muson: 'barat' | 'timur';
  musonDaysLeft: number;
  isSiegeWindow: boolean;
  nodes: Record<string, MapNode>;
  edges: MapEdge[];
  factions: Record<string, FactionState>;
  playerVillage: PlayerVillage;
  nodeVillages: Record<string, NodeVillageData>;
  movingForces: MovingForce[];
  relations: Record<string, DiplomaticRelation>;
  wars: WarDeclaration[];
  vassals: Record<string, VassalPact>;
  proposals: Proposal[];
  prasasti: PrasastiEntry[];
  pendingMandalaChoice: PendingMandalaChoice | null;
  winnerFactionId: string | null;
  activeDisasters: ActiveDisaster[];
  nextDisasterCooldownHours: number;
  quests: QuestItem[];
  battleEffects: BattleEffect[];
  stats: GameStats;
  notifications: GameNotification[];
}
