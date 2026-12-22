import {
  VehicleModel,
  Vehicle,
  Driver,
  Trip,
  EfficiencyRule,
  AuditRecord,
  FleetSummaryKPIs,
  TripStatus,
  FuelingRecord,
} from '../../src/types';
import {
  INITIAL_MODELS,
  INITIAL_DRIVERS,
  INITIAL_VEHICLES,
  INITIAL_RULES,
  INITIAL_AUDIT_LOGS,
  generateInitialTrips,
} from './initial-data';
import { calculateTripEfficiency } from '../engine/rules-engine';
import { validateTripTransition } from '../engine/state-machine';
import { detectTripAnomalies } from '../engine/anomaly-detector';

class FleetRepository {
  private models: Map<string, VehicleModel> = new Map();
  private vehicles: Map<string, Vehicle> = new Map();
  private drivers: Map<string, Driver> = new Map();
  private rules: Map<string, EfficiencyRule> = new Map();
  private trips: Map<string, Trip> = new Map();
  private fuelings: Map<string, FuelingRecord> = new Map();
  private auditLogs: AuditRecord[] = [];

  constructor() {
    this.resetToInitialData();
  }

  public resetToInitialData() {
    this.models.clear();
    this.vehicles.clear();
    this.drivers.clear();
    this.rules.clear();
    this.trips.clear();
    this.fuelings.clear();
    this.auditLogs = [];

    INITIAL_MODELS.forEach((m) => this.models.set(m.id, { ...m }));
    INITIAL_RULES.forEach((r) => this.rules.set(r.id, { ...r }));
    INITIAL_DRIVERS.forEach((d) => this.drivers.set(d.id, { ...d }));
    INITIAL_VEHICLES.forEach((v) => this.vehicles.set(v.id, { ...v }));
    generateInitialTrips().forEach((t) => this.trips.set(t.id, { ...t }));
    INITIAL_AUDIT_LOGS.forEach((a) => this.auditLogs.push({ ...a }));
  }

  public clearAllData(clearModels: boolean = false) {
    this.vehicles.clear();
    this.drivers.clear();
    this.trips.clear();
    this.fuelings.clear();
    this.auditLogs = [];
    if (clearModels) {
      this.models.clear();
    }
  }

  // --- MODELS ---
  public getModels(): VehicleModel[] {
    return Array.from(this.models.values());
  }

  public getModel(id: string): VehicleModel | undefined {
    return this.models.get(id);
  }

  public saveModel(model: VehicleModel, actor = 'Administrador'): VehicleModel {
    this.models.set(model.id, model);
    this.addAuditRecord({
      userId: 'USR-ACTOR',
      userName: actor,
      userRole: 'ADMINISTRADOR',
      entityType: 'MODEL',
      entityId: model.id,
      field: 'METAS_MODELO',
      oldValue: 'Anterior',
      newValue: JSON.stringify({ metaVazio100: model.metaVazio100, metaCarregado100: model.metaCarregado100 }),
      reason: 'Atualização das metas de modelo de veículo',
    });
    return model;
  }

  public deleteModel(id: string): boolean {
    return this.models.delete(id);
  }

  // --- VEHICLES ---
  public getVehicles(): Vehicle[] {
    return Array.from(this.vehicles.values());
  }

  public getVehicle(id: string): Vehicle | undefined {
    return this.vehicles.get(id);
  }

  public saveVehicle(vehicle: Vehicle, actor = 'Administrador'): Vehicle {
    const existing = this.vehicles.get(vehicle.id);
    this.vehicles.set(vehicle.id, vehicle);

    if (existing) {
      this.addAuditRecord({
        userId: 'USR-ACTOR',
        userName: actor,
        userRole: 'ADMINISTRADOR',
        entityType: 'VEHICLE',
        entityId: vehicle.id,
        field: 'CADASTRO_VEICULO',
        oldValue: `Hod: ${existing.currentOdometer}, Status: ${existing.status}`,
        newValue: `Hod: ${vehicle.currentOdometer}, Status: ${vehicle.status}`,
        reason: 'Atualização de cadastro/hodômetro do veículo',
      });
    }
    return vehicle;
  }

  public saveVehiclesBatch(vehiclesList: Vehicle[], actor = 'Administrador'): { saved: number } {
    let saved = 0;
    for (const v of vehiclesList) {
      if (!v.id) v.id = `VEH-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      this.vehicles.set(v.id, v);
      saved++;
    }
    this.addAuditRecord({
      userId: 'USR-ACTOR',
      userName: actor,
      userRole: 'ADMINISTRADOR',
      entityType: 'VEHICLE',
      entityId: 'BATCH',
      field: 'IMPORTACAO_LOTE_VEICULOS',
      oldValue: 'Lote',
      newValue: `${saved} veículos cadastrados/atualizados`,
      reason: 'Carga em massa de veículos da frota',
    });
    return { saved };
  }

  public deleteVehicle(id: string): boolean {
    return this.vehicles.delete(id);
  }

  // --- DRIVERS ---
  public getDrivers(): Driver[] {
    return Array.from(this.drivers.values());
  }

  public getDriver(id: string): Driver | undefined {
    return this.drivers.get(id);
  }

  public saveDriver(driver: Driver, actor = 'Administrador'): Driver {
    this.drivers.set(driver.id, driver);
    this.addAuditRecord({
      userId: 'USR-ACTOR',
      userName: actor,
      userRole: 'ADMINISTRADOR',
      entityType: 'DRIVER',
      entityId: driver.id,
      field: 'CADASTRO_MOTORISTA',
      oldValue: 'Cadastro',
      newValue: `${driver.name} (${driver.status})`,
      reason: 'Atualização de cadastro de motorista',
    });
    return driver;
  }

  public saveDriversBatch(driversList: Driver[], actor = 'Administrador'): { saved: number } {
    let saved = 0;
    for (const d of driversList) {
      if (!d.id) d.id = `DRV-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      this.drivers.set(d.id, d);
      saved++;
    }
    this.addAuditRecord({
      userId: 'USR-ACTOR',
      userName: actor,
      userRole: 'ADMINISTRADOR',
      entityType: 'DRIVER',
      entityId: 'BATCH',
      field: 'IMPORTACAO_LOTE_MOTORISTAS',
      oldValue: 'Lote',
      newValue: `${saved} motoristas cadastrados/atualizados`,
      reason: 'Carga em massa de motoristas da frota',
    });
    return { saved };
  }

  public deleteDriver(id: string): boolean {
    return this.drivers.delete(id);
  }

  public clearAllTrips(): void {
    this.trips.clear();
  }

  public deleteTrip(id: string): boolean {
    return this.trips.delete(id);
  }

  // --- RULES ---
  public getRules(): EfficiencyRule[] {
    return Array.from(this.rules.values());
  }

  public saveRule(rule: EfficiencyRule, actor = 'Administrador'): EfficiencyRule {
    this.rules.set(rule.id, rule);
    this.addAuditRecord({
      userId: 'USR-ACTOR',
      userName: actor,
      userRole: 'ADMINISTRADOR',
      entityType: 'RULE',
      entityId: rule.id,
      field: 'PARAMETROS_REGRA',
      oldValue: 'Versão anterior',
      newValue: `Versão ${rule.version} (Preço Diesel: R$ ${rule.dieselPriceReference})`,
      reason: 'Atualização de regra de eficiência no motor de cálculo',
    });
    return rule;
  }

  // --- TRIPS ---
  public getTrips(filters?: {
    status?: string;
    driverId?: string;
    vehicleId?: string;
    hasAnomalies?: boolean;
    loadStatus?: string;
    search?: string;
  }): Trip[] {
    let result = Array.from(this.trips.values());

    if (filters) {
      if (filters.status && filters.status !== 'TODOS') {
        result = result.filter((t) => t.status === filters.status);
      }
      if (filters.driverId && filters.driverId !== 'TODOS') {
        result = result.filter((t) => t.driverId === filters.driverId);
      }
      if (filters.vehicleId && filters.vehicleId !== 'TODOS') {
        result = result.filter((t) => t.vehicleId === filters.vehicleId);
      }
      if (filters.loadStatus && filters.loadStatus !== 'TODOS') {
        result = result.filter((t) => t.loadStatus === filters.loadStatus);
      }
      if (filters.hasAnomalies !== undefined) {
        result = result.filter((t) => (t.anomalies && t.anomalies.length > 0) === filters.hasAnomalies);
      }
      if (filters.search && filters.search.trim() !== '') {
        const term = filters.search.toLowerCase();
        result = result.filter(
          (t) =>
            t.tripCode.toLowerCase().includes(term) ||
            t.vehiclePlate.toLowerCase().includes(term) ||
            t.driverName.toLowerCase().includes(term) ||
            t.originCity.toLowerCase().includes(term) ||
            t.destinationCity.toLowerCase().includes(term)
        );
      }
    }

    return result.sort((a, b) => new Date(b.startDateTime).getTime() - new Date(a.startDateTime).getTime());
  }

  public getTrip(id: string): Trip | undefined {
    return this.trips.get(id);
  }

  public transitionTripState(
    tripId: string,
    targetState: TripStatus,
    payload: {
      odometer?: number;
      location?: string;
      actor: string;
      notes?: string;
      litersConsumed?: number;
      litersRefueled?: number;
    }
  ): { success: boolean; trip?: Trip; error?: string } {
    const trip = this.trips.get(tripId);
    if (!trip) {
      return { success: false, error: `Viagem '${tripId}' não encontrada.` };
    }

    const validation = validateTripTransition(trip.status, targetState, {
      currentOdometer: trip.finalOdometer || trip.initialOdometer,
      targetOdometer: payload.odometer,
      hasDriver: Boolean(trip.driverId),
      hasCargo: trip.cargoWeightTons > 0,
    });

    if (!validation.allowed) {
      return { success: false, error: validation.message };
    }

    const previousState = trip.status;
    trip.status = targetState;
    const now = new Date().toISOString();

    if (payload.odometer !== undefined) {
      if (targetState === 'EM_DESLOCAMENTO_CARREGADO') {
        // Atualiza KM carregado
        trip.finalOdometer = payload.odometer;
        trip.kmLoaded = Math.max(0, payload.odometer - trip.initialOdometer);
      } else if (targetState === 'EM_DESLOCAMENTO_VAZIO' || targetState === 'FINALIZADA') {
        // Atualiza KM vazio e total
        trip.finalOdometer = payload.odometer;
        const total = Math.max(0, payload.odometer - trip.initialOdometer);
        trip.kmTotal = total;
        trip.kmEmpty = Math.max(0, total - trip.kmLoaded);
      }
    }

    if (payload.litersConsumed !== undefined) {
      trip.litersConsumed = payload.litersConsumed;
    }
    if (payload.litersRefueled !== undefined) {
      trip.litersRefueled = payload.litersRefueled;
    }

    if (targetState === 'FINALIZADA') {
      trip.endDateTime = now;
    }

    // Recalcula indicadores com o motor de regras
    const model = this.models.get(trip.vehicleModelId) || INITIAL_MODELS[0];
    const rule = Array.from(this.rules.values()).find((r) => r.modelId === model.id) || INITIAL_RULES[0];
    const calc = calculateTripEfficiency({
      kmLoaded: trip.kmLoaded,
      kmEmpty: trip.kmEmpty,
      litersConsumed: trip.litersConsumed,
      model,
      operationalRegion: trip.operationalRegion,
      rule,
      cargoWeightTons: trip.cargoWeightTons,
      fuelPricePerLiter: trip.fuelPricePerLiter,
      arlaConsumed: trip.arlaConsumed,
    });

    trip.loadFactor = calc.loadFactor;
    trip.expectedAverage = calc.expectedAverage;
    trip.realizedAverage = calc.realizedAverage;
    trip.efficiencyResult100 = calc.efficiencyResult100;
    trip.efficiencyResult95 = calc.efficiencyResult95;
    trip.dieselSavedLitres = calc.dieselSavedLitres;
    trip.dieselSavedValue = calc.dieselSavedValue;
    trip.driverValueBonus = calc.driverValueBonus;

    // Adiciona evento na timeline
    trip.statusTimeline.push({
      id: `TL-EV-${Date.now()}`,
      state: targetState,
      timestamp: now,
      odometer: payload.odometer || trip.finalOdometer || trip.initialOdometer,
      location: payload.location || `${trip.destinationCity} / ${trip.destinationState}`,
      actor: payload.actor,
      source: 'MOTORISTA',
      notes: payload.notes,
    });

    // Detecta anomalias atualizadas
    trip.anomalies = detectTripAnomalies(trip);
    trip.updatedAt = now;

    this.trips.set(trip.id, trip);

    // Registra auditoria
    this.addAuditRecord({
      userId: 'USR-OPER',
      userName: payload.actor,
      userRole: 'OPERACAO',
      entityType: 'TRIP',
      entityId: trip.id,
      field: 'STATUS_TRANSIÇÃO',
      oldValue: previousState,
      newValue: targetState,
      reason: payload.notes || `Transição de estado via terminal/CCO para ${targetState}`,
    });

    return { success: true, trip };
  }

  public updateTripManual(
    tripId: string,
    updates: Partial<Trip>,
    actor: { name: string; role: any; reason: string }
  ): { success: boolean; trip?: Trip; error?: string } {
    const trip = this.trips.get(tripId);
    if (!trip) return { success: false, error: 'Viagem não encontrada.' };

    const oldSnapshot = JSON.stringify(trip);

    // Aplica alterações
    Object.assign(trip, updates);
    trip.updatedAt = new Date().toISOString();

    // Recalcula médias
    const model = this.models.get(trip.vehicleModelId) || INITIAL_MODELS[0];
    const calc = calculateTripEfficiency({
      kmLoaded: trip.kmLoaded,
      kmEmpty: trip.kmEmpty,
      litersConsumed: trip.litersConsumed,
      model,
      operationalRegion: trip.operationalRegion,
      cargoWeightTons: trip.cargoWeightTons,
      fuelPricePerLiter: trip.fuelPricePerLiter,
      arlaConsumed: trip.arlaConsumed,
    });
    trip.loadFactor = calc.loadFactor;
    trip.expectedAverage = calc.expectedAverage;
    trip.realizedAverage = calc.realizedAverage;
    trip.efficiencyResult100 = calc.efficiencyResult100;
    trip.efficiencyResult95 = calc.efficiencyResult95;
    trip.dieselSavedLitres = calc.dieselSavedLitres;
    trip.dieselSavedValue = calc.dieselSavedValue;
    trip.driverValueBonus = calc.driverValueBonus;

    trip.anomalies = detectTripAnomalies(trip);
    this.trips.set(trip.id, trip);

    // Auditoria obrigatória
    this.addAuditRecord({
      userId: 'USR-MANUAL',
      userName: actor.name,
      userRole: actor.role || 'OPERACAO',
      entityType: 'TRIP',
      entityId: trip.id,
      field: 'EDICAO_MANUAL_DADOS',
      oldValue: oldSnapshot.slice(0, 200),
      newValue: JSON.stringify(updates).slice(0, 200),
      reason: actor.reason || 'Correção manual com justificativa registrada',
    });

    return { success: true, trip };
  }

  public createTrip(
    tripData: Partial<Trip> & {
      customMetaCarregado100?: number;
      customMetaVazio100?: number;
    }
  ): Trip {
    const { customMetaCarregado100, customMetaVazio100, ...cleanTripData } = tripData;
    const id = cleanTripData.id || `TRIP-${Date.now().toString().slice(-5)}`;
    const now = new Date().toISOString();

    const normalizeModelKey = (val: string) => val.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const requestedModelName = cleanTripData.vehicleModelName ? normalizeModelKey(cleanTripData.vehicleModelName) : '';
    const model =
      this.models.get(cleanTripData.vehicleModelId || '') ||
      (requestedModelName
        ? Array.from(this.models.values()).find((m) => normalizeModelKey(m.name).includes(requestedModelName) || requestedModelName.includes(normalizeModelKey(m.name)))
        : undefined) ||
      Array.from(this.models.values())[0] ||
      INITIAL_MODELS[0];

    const kmLoaded = Math.max(0, Number(cleanTripData.kmLoaded || 0));
    const kmEmpty = Math.max(0, Number(cleanTripData.kmEmpty || 0));
    const kmTotal = Number((kmLoaded + kmEmpty).toFixed(2));
    const litersConsumed = Math.max(0, Number(cleanTripData.litersConsumed || 0));
    const fuelPricePerLiter = Number(cleanTripData.fuelPricePerLiter || 6.15);
    const arlaConsumed = Math.max(0, Number(cleanTripData.arlaConsumed || 0));
    const operationalRegion = cleanTripData.operationalRegion || 'MATO GROSSO';

    const calc = calculateTripEfficiency({
      kmLoaded,
      kmEmpty,
      litersConsumed,
      model,
      operationalRegion,
      cargoWeightTons: Number(cleanTripData.cargoWeightTons || 37),
      fuelPricePerLiter,
      arlaConsumed,
      customMetaCarregado100:
        customMetaCarregado100 && Number(customMetaCarregado100) > 0 ? Number(customMetaCarregado100) : undefined,
      customMetaVazio100:
        customMetaVazio100 && Number(customMetaVazio100) > 0 ? Number(customMetaVazio100) : undefined,
    });

    const sourceSystem = cleanTripData.sourceSystem || 'MANUAL';
    const initialOdo = Number(cleanTripData.initialOdometer || 120000);
    const finalOdo = Number(cleanTripData.finalOdometer || Math.round(initialOdo + kmTotal));

    const newTrip: Trip = {
      id,
      tripCode: cleanTripData.tripCode || `VIAG-${Date.now().toString().slice(-4)}`,
      vehicleId: cleanTripData.vehicleId || 'VEH-01',
      vehiclePlate: cleanTripData.vehiclePlate || 'BRA-2E19',
      vehicleModelId: model.id,
      vehicleModelName: model.name,
      driverId: cleanTripData.driverId || 'DRV-01',
      driverName: cleanTripData.driverName || 'Motorista Operacional',
      operationalRegion,
      tripType: 'TRANSFERENCIA',
      loadStatus: kmLoaded >= kmEmpty ? 'CARREGADO' : 'VAZIO',
      originCity: cleanTripData.originCity || 'Rondonópolis',
      originState: cleanTripData.originState || 'MT',
      destinationCity: cleanTripData.destinationCity || 'Santos',
      destinationState: cleanTripData.destinationState || 'SP',
      routeName: `${cleanTripData.originCity || 'Rondonópolis'} → ${cleanTripData.destinationCity || 'Santos'}`,
      plannedDistanceKm: kmTotal,
      startDateTime: cleanTripData.startDateTime || now,
      endDateTime: now,
      cargoType: cleanTripData.cargoType || 'Combustível / Carga Geral',
      cargoWeightTons: Number(cleanTripData.cargoWeightTons || 37),
      initialOdometer: initialOdo,
      finalOdometer: finalOdo,
      odometerSource: cleanTripData.odometerSource || 'TELEMETRIA',
      status: cleanTripData.status || 'FINALIZADA',
      kmLoaded,
      kmEmpty,
      kmTotal,
      loadFactor: calc.loadFactor,
      litersConsumed,
      litersRefueled: Number(cleanTripData.litersRefueled || litersConsumed),
      arlaConsumed,
      fuelPricePerLiter,
      realizedAverage: calc.realizedAverage,
      expectedAverage: calc.expectedAverage,
      efficiencyResult100: calc.efficiencyResult100,
      efficiencyResult95: calc.efficiencyResult95,
      dieselSavedLitres: calc.dieselSavedLitres,
      dieselSavedValue: calc.dieselSavedValue,
      driverValueBonus: calc.driverValueBonus,
      sourceSystem,
      statusTimeline: [
        {
          id: `TL-${Date.now()}`,
          state: cleanTripData.status || 'FINALIZADA',
          timestamp: now,
          odometer: finalOdo,
          location: `${cleanTripData.destinationCity || 'Santos'} / ${cleanTripData.destinationState || 'SP'}`,
          actor: sourceSystem === 'IMPORTADO' ? 'Importação Planilha / SIGhRA' : 'Operação Central',
          source: sourceSystem,
          notes: cleanTripData.notes || 'Lançamento de viagem registrada no sistema',
        },
      ],
      anomalies: [],
      ...cleanTripData,
      updatedAt: now,
    };

    newTrip.anomalies = detectTripAnomalies(newTrip);
    this.trips.set(newTrip.id, newTrip);

    this.addAuditRecord({
      userId: 'USR-OPER',
      userName: sourceSystem === 'IMPORTADO' ? 'Importação SIGhRA / Planilha' : 'Central de Operações',
      userRole: 'OPERACAO',
      entityType: 'TRIP',
      entityId: newTrip.id,
      field: 'CRIACAO_NOVA_VIAGEM',
      oldValue: 'N/A',
      newValue: `Viagem ${newTrip.tripCode} (${newTrip.vehiclePlate}) | Região: ${newTrip.operationalRegion} | Modelo: ${newTrip.vehicleModelName}`,
      reason: sourceSystem === 'IMPORTADO' ? 'Lançamento direto via Importar & Comparar Planilhas' : 'Lançamento de nova viagem operacional',
    });

    return newTrip;
  }

  // --- AUDIT ---
  public getAuditLogs(): AuditRecord[] {
    return [...this.auditLogs].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }

  public addAuditRecord(record: Omit<AuditRecord, 'id' | 'timestamp'>) {
    const entry: AuditRecord = {
      id: `AUD-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      timestamp: new Date().toISOString(),
      ...record,
    };
    this.auditLogs.unshift(entry);
    if (this.auditLogs.length > 500) this.auditLogs.pop();
  }

  // --- KPIS E RESUMO DA FROTA ---
  public getFleetSummary(): FleetSummaryKPIs {
    const allTrips = Array.from(this.trips.values());
    let totalKmLoaded = 0;
    let totalKmEmpty = 0;
    let totalLitersConsumed = 0;
    let totalLitersRefueled = 0;
    let sumExpectedAvg = 0;
    let sumRealizedAvg = 0;
    let sumEfficiency100 = 0;
    let sumEfficiency95 = 0;
    let netDieselSavedLitres = 0;
    let netDieselSavedValue = 0;
    let driverTotalBonusValue = 0;
    let activeTripsCount = 0;
    let anomaliesCount = 0;

    let validAvgCount = 0;

    allTrips.forEach((t) => {
      totalKmLoaded += t.kmLoaded || 0;
      totalKmEmpty += t.kmEmpty || 0;
      totalLitersConsumed += t.litersConsumed || 0;
      totalLitersRefueled += t.litersRefueled || 0;
      netDieselSavedLitres += t.dieselSavedLitres || 0;
      netDieselSavedValue += t.dieselSavedValue || 0;
      driverTotalBonusValue += t.driverValueBonus || 0;

      if (t.status !== 'FINALIZADA' && t.status !== 'CANCELADA') {
        activeTripsCount++;
      }

      if (t.anomalies && t.anomalies.length > 0) {
        anomaliesCount += t.anomalies.length;
      }

      if (t.realizedAverage > 0 && t.expectedAverage > 0) {
        sumRealizedAvg += t.realizedAverage;
        sumExpectedAvg += t.expectedAverage;
        sumEfficiency100 += t.efficiencyResult100;
        sumEfficiency95 += t.efficiencyResult95;
        validAvgCount++;
      }
    });

    const totalKm = totalKmLoaded + totalKmEmpty;
    const pctLoaded = totalKm > 0 ? Number(((totalKmLoaded / totalKm) * 100).toFixed(1)) : 0;
    const pctEmpty = totalKm > 0 ? Number(((totalKmEmpty / totalKm) * 100).toFixed(1)) : 0;

    return {
      totalKm,
      totalKmLoaded,
      totalKmEmpty,
      pctLoaded,
      pctEmpty,
      totalLitersConsumed,
      totalLitersRefueled,
      fleetRealizedAverage: validAvgCount > 0 ? Number((sumRealizedAvg / validAvgCount).toFixed(3)) : 0,
      fleetExpectedAverage: validAvgCount > 0 ? Number((sumExpectedAvg / validAvgCount).toFixed(3)) : 0,
      overallEfficiency100: validAvgCount > 0 ? Number((sumEfficiency100 / validAvgCount).toFixed(1)) : 0,
      overallEfficiency95: validAvgCount > 0 ? Number((sumEfficiency95 / validAvgCount).toFixed(1)) : 0,
      netDieselSavedLitres: Number(netDieselSavedLitres.toFixed(1)),
      netDieselSavedValue: Number(netDieselSavedValue.toFixed(2)),
      driverTotalBonusValue: Number(driverTotalBonusValue.toFixed(2)),
      activeTripsCount,
      anomaliesCount,
    };
  }

  // --- RANKING ---
  public getDriverRanking(sortBy: 'efficiency' | 'dieselSaved' | 'trips' = 'efficiency') {
    const drivers = this.getDrivers();
    return drivers
      .sort((a, b) => {
        if (sortBy === 'dieselSaved') return b.totalDieselSavedLiters - a.totalDieselSavedLiters;
        if (sortBy === 'trips') return b.tripsCount - a.tripsCount;
        return b.efficiencyIndex - a.efficiencyIndex;
      })
      .map((d, index) => ({
        rank: index + 1,
        ...d,
      }));
  }
  // --- FUELINGS & COMBUSTÍVEL (SANKHYA TGFABAS) ---
  public getFuelings(filters?: { plate?: string; status?: string; search?: string }): FuelingRecord[] {
    let list = Array.from(this.fuelings.values());
    if (filters) {
      if (filters.plate) {
        list = list.filter((f) => f.vehiclePlate.toLowerCase() === filters.plate!.toLowerCase());
      }
      if (filters.status) {
        list = list.filter((f) => f.status === filters.status);
      }
      if (filters.search) {
        const q = filters.search.toLowerCase();
        list = list.filter(
          (f) =>
            f.vehiclePlate.toLowerCase().includes(q) ||
            f.driverName.toLowerCase().includes(q) ||
            f.gasStationName.toLowerCase().includes(q) ||
            (f.invoiceNumber && f.invoiceNumber.toLowerCase().includes(q))
        );
      }
    }
    return list.sort((a, b) => new Date(b.dateTime).getTime() - new Date(a.dateTime).getTime());
  }

  public getFueling(id: string): FuelingRecord | undefined {
    return this.fuelings.get(id);
  }

  public saveFueling(fueling: FuelingRecord, actor = 'Sankhya ERP'): FuelingRecord {
    const isNew = !this.fuelings.has(fueling.id);
    const enriched: FuelingRecord = {
      ...fueling,
      updatedAt: new Date().toISOString(),
    };
    this.fuelings.set(fueling.id, enriched);

    this.addAuditRecord({
      userId: 'USR-SANKHYA',
      userName: actor,
      userRole: 'GESTOR',
      entityType: 'TRIP',
      entityId: fueling.id,
      field: 'ABASTECIMENTO_COMBUSTIVEL',
      oldValue: isNew ? 'Novo' : 'Atualizado',
      newValue: `${fueling.liters}L de ${fueling.fuelType} a R$ ${fueling.unitPrice.toFixed(2)}/L no posto ${fueling.gasStationName}. Total R$ ${fueling.totalValue.toFixed(2)}`,
      reason: `Sincronização com Sankhya TGFABAS para o caminhão placa ${fueling.vehiclePlate}`,
    });

    return enriched;
  }

  public deleteFueling(id: string): boolean {
    return this.fuelings.delete(id);
  }

  public clearMctTestData(): { deletedTrips: number; deletedFuelings: number } {
    let deletedTrips = 0;
    let deletedFuelings = 0;

    // Limpa abastecimentos de teste criados por simulação de MCT
    for (const [id, f] of this.fuelings.entries()) {
      if (id.startsWith('FUEL-MCT-') || f.invoiceNumber === 'DIGITADO_MCT') {
        this.fuelings.delete(id);
        deletedFuelings++;
      }
    }

    // Limpa viagens de teste geradas via Macro MCT ou simulações recentes
    for (const [id, t] of this.trips.entries()) {
      if (
        id.startsWith('TRP-MCT-') ||
        t.tripCode.startsWith('VIAGEM-MCT-') ||
        (t.notes && t.notes.includes('Teclado MCT da SIGhRA'))
      ) {
        this.trips.delete(id);
        deletedTrips++;
      }
    }

    return { deletedTrips, deletedFuelings };
  }

  public getFuelingsSummary() {
    const list = Array.from(this.fuelings.values());
    const count = list.length;
    let totalLiters = 0;
    let totalValue = 0;

    for (const f of list) {
      totalLiters += f.liters;
      totalValue += f.totalValue;
    }

    const averagePricePerLiter = totalLiters > 0 ? Number((totalValue / totalLiters).toFixed(2)) : 0;

    return {
      count,
      totalLiters: Number(totalLiters.toFixed(1)),
      totalValue: Number(totalValue.toFixed(2)),
      averagePricePerLiter,
    };
  }
}

export const fleetRepository = new FleetRepository();
