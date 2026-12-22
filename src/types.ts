export type DataSourceOrigin =
  | 'OFICIAL'
  | 'CALCULADO'
  | 'MANUAL'
  | 'IMPORTADO'
  | 'ESTIMADO'
  | 'TELEMETRIA'
  | 'ATLAS'
  | 'MOTORISTA';

export type TripStatus =
  | 'PLANEJADA'
  | 'AGUARDANDO_CARREGAMENTO'
  | 'CARREGADA'
  | 'EM_DESLOCAMENTO_CARREGADO'
  | 'AGUARDANDO_DESCARGA'
  | 'DESCARREGADA'
  | 'VAZIA'
  | 'EM_DESLOCAMENTO_VAZIO'
  | 'FINALIZADA'
  | 'CANCELADA'
  | 'EXCECAO';

export type UserRole =
  | 'ADMINISTRADOR'
  | 'GESTOR'
  | 'OPERACAO'
  | 'ANALISTA'
  | 'MOTORISTA'
  | 'SOMENTE_LEITURA';

export const OFFICIAL_REGIONS = [
  'NORTE MATO GROSSO',
  'MATO GROSSO',
  'NORTE ( GO - TO - PA - MA )',
  'BAHIA E NORDESTE',
  'SUDESTE',
  'SFC X MONTES CLAROS',
] as const;

export type OfficialRegion = typeof OFFICIAL_REGIONS[number];

export interface RegionalTarget {
  loaded: number; // km/l carregado
  empty: number;  // km/l vazio
}

export type RegionalTargetsMap = Record<string, RegionalTarget>;

export interface VehicleModel {
  id: string;
  name: string;
  brand: string;
  configuration: string; // Ex: '6x4 Cavalo Mecânico', '6x2'
  engineEuro?: string; // Mantido opcional por compatibilidade interna
  fuelType: string;
  metaVazio100: number; // Ex: 2.95 km/l
  metaCarregado100: number; // Ex: 1.6793 km/l
  metaVazio95: number; // Ex: 2.803 km/l
  metaCarregado95: number; // Ex: 1.59534 km/l
  consumptionArlaRatio: number; // Ex: 0.08 (8% do diesel)
  isConfirmedWithOfficialSheets: boolean;
  notes?: string;
  regionalTargets?: RegionalTargetsMap;
}

export interface Vehicle {
  id: string;
  plate: string;
  fleetNumber: string;
  modelId: string;
  modelName: string;
  brand: string;
  year: number;
  fuelType: string;
  capacityTons: number;
  currentDriverId?: string;
  currentDriverName?: string;
  currentTrailer?: string;
  sighraId: string;
  atlasId: string;
  status: 'OPERACIONAL' | 'MANUTENCAO' | 'INATIVO';
  currentOdometer: number;
  activationDate: string;
  notes?: string;
}

export interface Driver {
  id: string;
  name: string;
  badgeNumber: string; // Matrícula
  status: 'ATIVO' | 'FERIAS' | 'AFASTADO' | 'INATIVO';
  currentVehicleId?: string;
  currentVehiclePlate?: string;
  phone: string;
  cnhCategory: string;
  averageKmPerLiter: number;
  efficiencyIndex: number; // %
  totalDieselSavedLiters: number;
  totalDieselSavedValue: number; // R$
  tripsCount: number;
  performanceGrade: 'A' | 'B' | 'C' | 'D';
}

export interface MeasurementRecord {
  value: number;
  unit: string;
  source: DataSourceOrigin;
  timestamp: string;
  reliability: 'ALTA' | 'MEDIA' | 'BAIXA';
  notes?: string;
}

export interface TelemetryPoint {
  id: string;
  timestamp: string;
  latitude: number;
  longitude: number;
  city: string;
  state: string;
  odometer: number;
  speed: number;
  ignition: boolean;
  event: string;
  macro?: string;
  source: 'SIGHRA' | 'ATLAS' | 'GPS_SECUNDARIO';
}

export interface TripTimelineEvent {
  id: string;
  state: TripStatus;
  timestamp: string;
  odometer: number;
  location: string;
  actor: string;
  source: DataSourceOrigin;
  notes?: string;
}

export interface TripAnomaly {
  id: string;
  code: string;
  severity: 'CRITICA' | 'ALERTA' | 'INFO';
  description: string;
  detectedAt: string;
  resolved: boolean;
  resolvedBy?: string;
  resolvedAt?: string;
  resolutionNotes?: string;
}

export interface Trip {
  id: string;
  tripCode: string; // Ex: 'VIAG-2026-0842'
  vehicleId: string;
  vehiclePlate: string;
  vehicleModelId: string;
  vehicleModelName: string;
  driverId: string;
  driverName: string;
  trailerPlate?: string;
  tripType: 'TRANSFERENCIA' | 'DEDICADA' | 'SPOT';
  loadStatus: 'CARREGADO' | 'VAZIO';
  
  originCity: string;
  originState: string;
  destinationCity: string;
  destinationState: string;
  routeName: string;
  operationalRegion?: string;
  plannedDistanceKm: number;

  startDateTime: string;
  endDateTime?: string;

  initialOdometer: number;
  finalOdometer?: number;

  kmLoaded: number;
  kmEmpty: number;
  kmTotal: number;

  odometerSource: DataSourceOrigin;
  gpsDistanceKm?: number;
  gpsReliability?: number;

  litersConsumed: number;
  litersRefueled: number;
  fuelPricePerLiter: number;
  arlaConsumed: number;

  cargoType: string;
  cargoWeightTons: number;
  loadFactor: number; // Fator de carga calculado (0.00 a 1.00)

  // Metas e cálculos
  expectedAverage: number; // Média esperada (km/l)
  realizedAverage: number; // Média realizada (km/l)
  efficiencyResult100: number; // % Eficiência 100%
  efficiencyResult95: number; // % Eficiência 95%
  dieselSavedLitres: number; // Positivo = Economia, Negativo = Perda
  dieselSavedValue: number; // Valor R$ economia/perda
  driverValueBonus: number; // Valor do condutor R$

  status: TripStatus;
  statusTimeline: TripTimelineEvent[];
  telemetryEvents?: TelemetryPoint[];
  anomalies: TripAnomaly[];
  
  sourceSystem: DataSourceOrigin;
  notes?: string;
  
  // Comparação com planilha antiga
  legacyBenchmark?: {
    legacyRealizedAvg: number;
    legacyExpectedAvg: number;
    legacyEfficiencyPct: number;
    differencePct: number;
    formulaDifferenceNotes: string;
  };

  updatedAt: string;
}

export interface EfficiencyRule {
  id: string;
  name: string;
  description: string;
  modelId: string;
  modelName: string;
  version: string;
  validityStart: string;
  validityEnd?: string;
  fuelType: string;
  operationType: string;
  
  // Parâmetros configuráveis
  dieselPriceReference: number; // R$
  loadFactorCalculationMode: 'KM_PROPORTION' | 'WEIGHT_FACTOR' | 'HYBRID';
  loadFactorEmptyWeight: number; // Peso vazio para fórmula
  loadFactorLoadedWeight: number; // Peso carregado
  roundingDecimals: number;

  metaVazio100: number;
  metaCarregado100: number;
  metaVazio95: number;
  metaCarregado95: number;

  driverBonusTarget95Pct: number; // Bônus R$ atingimento 95%
  driverBonusTarget100Pct: number; // Bônus R$ atingimento 100%
  driverLossPenaltyPct: number; // % Desconto sobre perda de diesel

  isActive: boolean;
  updatedBy: string;
  updatedAt: string;
  isConfirmedWithOfficialSheets: boolean;
  validationNotice: string;
}

export interface AuditRecord {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  entityType: 'TRIP' | 'VEHICLE' | 'DRIVER' | 'RULE' | 'MODEL' | 'INTEGRATION';
  entityId: string;
  field: string;
  oldValue: string;
  newValue: string;
  reason: string;
}

export type IntegrationServiceName = 'SIGHRA' | 'ATLAS' | 'MAPS' | 'FUEL' | 'SANKHYA' | 'FIREBASE';

export interface FuelingRecord {
  id: string;
  sankhyaNroUnico?: number | string;
  vehiclePlate: string;
  fleetNumber?: string;
  vehicleModelName?: string;
  driverName: string;
  driverBadge?: string;
  dateTime: string; // ISO string
  fuelType: 'DIESEL_S10' | 'DIESEL_COMUM' | 'ARLA_32';
  liters: number;
  unitPrice: number; // Valor R$/litro do combustível abastecido
  totalValue: number; // Valor total pago em R$
  odometer: number; // Odômetro no momento do abastecimento
  gasStationName: string; // Posto parceiro / fornecedor no Sankhya
  gasStationCnpj?: string;
  gasStationCity?: string;
  gasStationState?: string;
  invoiceNumber?: string; // Nota Fiscal / Cupom / Requisição
  tripCode?: string;
  status: 'CONCILIADO' | 'PENDENTE' | 'DIVERGENTE';
  sankhyaTable?: string;
  createdAt: string;
  updatedAt: string;
}

export interface IntegrationLog {
  id: string;
  timestamp: string;
  service: IntegrationServiceName;
  action: string;
  status: 'SUCCESS' | 'WARNING' | 'ERROR';
  message: string;
  payloadSummary?: string;
  durationMs: number;
}

export interface IntegrationStatus {
  service: IntegrationServiceName;
  name: string;
  status: 'CONNECTED' | 'DISCONNECTED' | 'MOCK_MODE';
  lastSyncAt: string | null;
  recordsSyncedCount: number;
  errorCount: number;
  hasCredentialsConfigured: boolean;
  endpointUrl: string;
  authMethod: string;
  notes: string;
}

export interface FleetSummaryKPIs {
  totalKm: number;
  totalKmLoaded: number;
  totalKmEmpty: number;
  pctLoaded: number;
  pctEmpty: number;
  totalLitersConsumed: number;
  totalLitersRefueled: number;
  fleetRealizedAverage: number;
  fleetExpectedAverage: number;
  overallEfficiency100: number;
  overallEfficiency95: number;
  netDieselSavedLitres: number;
  netDieselSavedValue: number;
  driverTotalBonusValue: number;
  activeTripsCount: number;
  anomaliesCount: number;
}

export interface RouteGeofence {
  id: string;
  name: string;
  routeName: string;
  originCity: string;
  originState: string;
  destinationCity: string;
  destinationState: string;
  targetTerminalName: string;
  centerLatitude: number;
  centerLongitude: number;
  radiusMeters: number;
  minStayMinutesForDischarge: number;
  autoTriggerEmptyReturn: boolean;
  speedThresholdKmH: number;
  requireCteCheck: boolean;
  active: boolean;
  notes?: string;
  updatedAt: string;
}

// --- DEFINIÇÕES ESPECÍFICAS DO TECLADO / MCT DA SIGHRA ---

export type SighraMacroCode = 1 | 2 | 3 | 4 | 15 | 99;

export interface SighraMctMessage {
  id: string;
  messageId: string; // Chave de idempotência única da mensagem
  vehiclePlate: string;
  driverBadge?: string;
  driverName?: string;
  macroCode: SighraMacroCode;
  macroName: string;
  timestamp: string; // Data/Hora no relógio do caminhão (Event-Time)
  receivedAt: string; // Data/Hora em que a mensagem chegou na API (Ingestion-Time)
  odometer: number; // Hodômetro CAN transmitido
  latitude?: number;
  longitude?: number;
  speed?: number;
  // Campos específicos da Macro 15 (Abastecimento)
  fuelLiters?: number;
  fuelUnitPrice?: number; // em R$
  fuelStationCode?: string;
  // Campos específicos da Macro 01 (Carregado)
  destinationCity?: string;
  cargoWeight?: number;
  // Status de processamento e auditoria anti-falhas
  status: 'PROCESSADO' | 'DUPLICADO_IGNORADO' | 'ANOMALIA_DETECTADA' | 'REJEITADO';
  auditReason?: string;
  rawPayload?: string;
}

export interface SighraTelemetryPulse {
  packetId: string;
  vehiclePlate: string;
  timestamp: string;
  odometer: number;
  speed: number;
  ignition: boolean;
  rpm?: number;
  latitude: number;
  longitude: number;
  movementWithoutActiveTrip?: boolean; // Alerta: caminhão rodando sem macro no MCT
}

export interface SighraMctBufferStats {
  totalReceived: number;
  processedCount: number;
  duplicatesBlocked: number;
  anomaliesDetected: number;
  lastPacketTimestamp: string | null;
  activeVehiclesTracked: number;
}

