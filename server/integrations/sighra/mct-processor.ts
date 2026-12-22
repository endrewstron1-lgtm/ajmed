import { SighraMctMessage, SighraMacroCode, SighraMctBufferStats, SighraTelemetryPulse, Trip } from '../../../src/types';
import { fleetRepository } from '../../data/repository';

export interface ProcessMctInput {
  messageId?: string;
  vehiclePlate: string;
  driverBadge?: string;
  macroCode: number;
  odometer: number;
  timestamp?: string;
  latitude?: number;
  longitude?: number;
  speed?: number;
  fuelLiters?: number;
  fuelUnitPrice?: number;
  fuelStationCode?: string;
  destinationCity?: string;
  cargoWeight?: number;
}

export class SighraMctProcessor {
  // Cache de idempotência em memória com limite para evitar memory leaks (máx 50.000 IDs)
  private processedMessageIds = new Set<string>();
  private messageHistory: SighraMctMessage[] = [];
  private lastVehicleOdometers = new Map<string, { odo: number; timestamp: number }>();

  private stats: SighraMctBufferStats = {
    totalReceived: 0,
    processedCount: 0,
    duplicatesBlocked: 0,
    anomaliesDetected: 0,
    lastPacketTimestamp: null,
    activeVehiclesTracked: 0,
  };

  /**
   * Processa uma mensagem individual enviada pelo Teclado/MCT da SIGhRA
   */
  public processMessage(input: ProcessMctInput): {
    success: boolean;
    status: SighraMctMessage['status'];
    message: string;
    mctRecord?: SighraMctMessage;
  } {
    this.stats.totalReceived++;
    const nowIso = new Date().toISOString();
    const eventTime = input.timestamp || nowIso;
    this.stats.lastPacketTimestamp = eventTime;

    // 1. GERAÇÃO DE CHAVE DE IDEMPOTÊNCIA
    // Se o SIGhRA não enviar um messageId explícito, geramos um hash estável do pacote
    const messageKey =
      input.messageId ||
      `MCT-${input.vehiclePlate}-${input.macroCode}-${input.odometer}-${Math.floor(new Date(eventTime).getTime() / 60000)}`;

    if (this.processedMessageIds.has(messageKey)) {
      this.stats.duplicatesBlocked++;
      const dupRecord: SighraMctMessage = {
        id: `DUP-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
        messageId: messageKey,
        vehiclePlate: input.vehiclePlate,
        driverBadge: input.driverBadge,
        macroCode: input.macroCode as SighraMacroCode,
        macroName: this.getMacroName(input.macroCode),
        timestamp: eventTime,
        receivedAt: nowIso,
        odometer: input.odometer,
        status: 'DUPLICADO_IGNORADO',
        auditReason: 'Pacote idêntico já processado anteriormente. Retransmissão satelital/GPRS descartada.',
      };
      this.addToHistory(dupRecord);
      return {
        success: true,
        status: 'DUPLICADO_IGNORADO',
        message: 'Pacote duplicado descartado sem alteração de estado.',
        mctRecord: dupRecord,
      };
    }

    // Marca como processado na chave de idempotência
    this.processedMessageIds.add(messageKey);
    if (this.processedMessageIds.size > 50000) {
      // Limpeza de cache antigo para proteção de memória
      const iter = this.processedMessageIds.values();
      for (let i = 0; i < 5000; i++) {
        const item = iter.next().value;
        if (item) this.processedMessageIds.delete(item);
      }
    }

    // 2. VALIDAÇÃO SANITÁRIA DO HODÔMETRO (ANTI-GLITCH BARRAMENTO CAN)
    const plate = (input.vehiclePlate || '').trim().toUpperCase();
    const odo = Number(input.odometer) || 0;
    const lastVehicleInfo = this.lastVehicleOdometers.get(plate);

    let isAnomaly = false;
    let anomalyReason: string | undefined;

    if (odo <= 0) {
      isAnomaly = true;
      anomalyReason = `Hodômetro zerado ou inválido (${odo} km) recebido no Teclado MCT.`;
    } else if (lastVehicleInfo && odo < lastVehicleInfo.odo) {
      isAnomaly = true;
      anomalyReason = `Hodômetro regressivo detectado no SIGhRA: recebido ${odo} km, mas o veículo já registrou ${lastVehicleInfo.odo} km.`;
    } else if (lastVehicleInfo) {
      const timeDiffHours = (new Date(eventTime).getTime() - lastVehicleInfo.timestamp) / (1000 * 60 * 60);
      const kmDiff = odo - lastVehicleInfo.odo;
      if (timeDiffHours > 0 && kmDiff / timeDiffHours > 160) {
        isAnomaly = true;
        anomalyReason = `Salto inverossímil de hodômetro no SIGhRA: ${kmDiff} km em ${timeDiffHours.toFixed(1)}h (velocidade média > 160 km/h).`;
      }
    }

    if (isAnomaly) {
      this.stats.anomaliesDetected++;
    } else if (odo > 0) {
      this.lastVehicleOdometers.set(plate, { odo, timestamp: new Date(eventTime).getTime() });
      this.stats.activeVehiclesTracked = this.lastVehicleOdometers.size;
    }

    // 3. PARSER DOS DADOS DO MCT
    const macroCode = Number(input.macroCode) as SighraMacroCode;
    const macroName = this.getMacroName(macroCode);

    // Sanitização de preço do diesel (centavos para reais caso necessário)
    let sanitizedPrice = input.fuelUnitPrice ? Number(input.fuelUnitPrice) : undefined;
    if (sanitizedPrice && sanitizedPrice > 50) {
      sanitizedPrice = Number((sanitizedPrice / 100).toFixed(2));
    }

    const mctRecord: SighraMctMessage = {
      id: `MCT-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      messageId: messageKey,
      vehiclePlate: plate,
      driverBadge: input.driverBadge,
      macroCode,
      macroName,
      timestamp: eventTime,
      receivedAt: nowIso,
      odometer: odo,
      latitude: input.latitude,
      longitude: input.longitude,
      speed: input.speed,
      fuelLiters: input.fuelLiters ? Number(input.fuelLiters) : undefined,
      fuelUnitPrice: sanitizedPrice,
      fuelStationCode: input.fuelStationCode,
      destinationCity: input.destinationCity,
      cargoWeight: input.cargoWeight ? Number(input.cargoWeight) : undefined,
      status: isAnomaly ? 'ANOMALIA_DETECTADA' : 'PROCESSADO',
      auditReason: anomalyReason,
    };

    // 4. ATUALIZAÇÃO DO CADASTRO DO VEÍCULO
    const vehicles = fleetRepository.getVehicles();
    const vehicle = vehicles.find((v) => v.plate.toUpperCase() === plate);
    if (vehicle && !isAnomaly && odo > vehicle.currentOdometer) {
      vehicle.currentOdometer = odo;
      fleetRepository.saveVehicle(vehicle, 'SIGhRA MCT Telemetria');
    }

    // 5. LOCALIZA MOTORISTA PELA MATRÍCULA SE FORNECIDA
    const drivers = fleetRepository.getDrivers();
    const driver = input.driverBadge
      ? drivers.find((d) => d.badgeNumber === input.driverBadge)
      : vehicle?.currentDriverId
      ? drivers.find((d) => d.id === vehicle.currentDriverId)
      : undefined;

    // 6. EXECUÇÃO OPERACIONAL DA MACRO NO MOTOR DE VIAGENS
    try {
      this.executeMacroBusinessLogic(mctRecord, vehicle, driver, isAnomaly);
    } catch (err: any) {
      mctRecord.status = 'ANOMALIA_DETECTADA';
      mctRecord.auditReason = `Falha na aplicação de regra de negócio da Macro: ${err.message}`;
    }

    this.stats.processedCount++;
    this.addToHistory(mctRecord);

    return {
      success: true,
      status: mctRecord.status,
      message: `Macro ${macroCode} (${macroName}) da placa ${plate} processada com sucesso.`,
      mctRecord,
    };
  }

  /**
   * Aplica a lógica operacional no repositório de viagens conforme a Macro apertada no MCT
   */
  private executeMacroBusinessLogic(
    record: SighraMctMessage,
    vehicle: any,
    driver: any,
    isAnomaly: boolean
  ) {
    const activeTrips = fleetRepository.getTrips();
    // Procura viagem em andamento para esta placa
    const currentTrip = activeTrips.find(
      (t) =>
        t.vehiclePlate.toUpperCase() === record.vehiclePlate &&
        ['PLANEJADA', 'AGUARDANDO_CARREGAMENTO', 'CARREGADA', 'EM_DESLOCAMENTO_CARREGADO', 'AGUARDANDO_DESCARGA', 'DESCARREGADA', 'EM_DESLOCAMENTO_VAZIO'].includes(t.status)
    );

    switch (record.macroCode) {
      case 1: {
        // MACRO 01: INÍCIO VIAGEM CARREGADO
        if (currentTrip) {
          fleetRepository.transitionTripState(currentTrip.id, 'EM_DESLOCAMENTO_CARREGADO', {
            odometer: record.odometer,
            location: record.destinationCity || currentTrip.destinationCity,
            actor: `Motorista via Teclado MCT (${driver?.name || 'Cabine'})`,
            notes: `Início de viagem carregada apontada no Teclado MCT da SIGhRA. Carga: ${record.cargoWeight || currentTrip.cargoWeightTons || 'Soja Granel'} ton.`,
          });
        } else {
          // Cria viagem automaticamente a partir do acionamento no teclado
          fleetRepository.createTrip({
            vehicleId: vehicle?.id || `VEH-${record.vehiclePlate}`,
            vehiclePlate: record.vehiclePlate,
            driverId: driver?.id || 'DRV-DESCONHECIDO',
            driverName: driver?.name || (record.driverBadge ? `Matrícula ${record.driverBadge}` : 'Motorista Bordo'),
            initialOdometer: record.odometer,
            originCity: 'Rondonópolis',
            originState: 'MT',
            destinationCity: record.destinationCity || 'Paranaguá',
            destinationState: 'PR',
            cargoType: 'GRANEL_SOLIDO',
            cargoWeightTons: record.cargoWeight || 48,
            operationalRegion: 'MATO GROSSO',
          });
        }
        break;
      }

      case 2: {
        // MACRO 02: INÍCIO RETORNO VAZIO
        if (currentTrip) {
          fleetRepository.transitionTripState(currentTrip.id, 'EM_DESLOCAMENTO_VAZIO', {
            odometer: record.odometer,
            location: currentTrip.destinationCity || 'Porto / Terminal',
            actor: `Motorista via Teclado MCT (${driver?.name || 'Cabine'})`,
            notes: 'Início de retorno vazio apontado no Teclado MCT da SIGhRA.',
          });
        }
        break;
      }

      case 3: {
        // MACRO 03: CHEGADA / DESCARGA
        if (currentTrip) {
          fleetRepository.transitionTripState(currentTrip.id, 'DESCARREGADA', {
            odometer: record.odometer,
            location: currentTrip.destinationCity,
            actor: `Motorista via Teclado MCT (${driver?.name || 'Cabine'})`,
            notes: 'Confirmação de chegada no destino / descarga via Teclado MCT da SIGhRA.',
          });
        }
        break;
      }

      case 15: {
        // MACRO 15: REGISTRO DE ABASTECIMENTO
        const liters = record.fuelLiters || 0;
        const unitPrice = record.fuelUnitPrice || 6.09;
        const totalValue = Number((liters * unitPrice).toFixed(2));

        if (liters > 0) {
          const nowStr = new Date().toISOString();
          // Registra no repositório de abastecimentos
          fleetRepository.saveFueling({
            id: `FUEL-MCT-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
            vehiclePlate: record.vehiclePlate,
            driverName: driver?.name || (record.driverBadge ? `Matrícula ${record.driverBadge}` : 'Condutor da Cabine'),
            dateTime: record.timestamp,
            fuelType: 'DIESEL_S10',
            liters,
            unitPrice,
            totalValue,
            odometer: record.odometer,
            gasStationName: record.fuelStationCode ? `Posto Credenciado SIGhRA (${record.fuelStationCode})` : 'Posto em Rota',
            gasStationCity: 'Em Trânsito',
            gasStationState: 'BR',
            invoiceNumber: 'DIGITADO_MCT',
            status: 'CONCILIADO',
            sankhyaTable: 'TGFABAS',
            createdAt: nowStr,
            updatedAt: nowStr,
          }, 'SIGhRA MCT Macro 15');

          // Se houver viagem aberta, soma o abastecimento na viagem
          if (currentTrip) {
            currentTrip.litersRefueled = (currentTrip.litersRefueled || 0) + liters;
          }
        }
        break;
      }

      case 99: {
        // MACRO 99: IDENTIFICAÇÃO / TROCA DE MOTORISTA
        if (driver && vehicle) {
          vehicle.currentDriverId = driver.id;
          vehicle.currentDriverName = driver.name;
          fleetRepository.saveVehicle(vehicle, 'MCT Macro 99 (Troca de Condutor)');
        }
        break;
      }

      default:
        break;
    }
  }

  /**
   * Processamento de lote em massa (Batch Ingestion) de alta vazão
   * Permite receber centenas de pacotes enviados em lote pelo SIGhRA após perda de sinal
   */
  public processBatch(items: ProcessMctInput[]): {
    total: number;
    processed: number;
    duplicates: number;
    anomalies: number;
    results: any[];
  } {
    // 1. Ordenação cronológica por tempo do evento veicular (Event-Time)
    const sorted = [...items].sort((a, b) => {
      const ta = new Date(a.timestamp || 0).getTime();
      const tb = new Date(b.timestamp || 0).getTime();
      return ta - tb;
    });

    const results = [];
    let processed = 0;
    let duplicates = 0;
    let anomalies = 0;

    for (const item of sorted) {
      const res = this.processMessage(item);
      results.push(res);
      if (res.status === 'PROCESSADO') processed++;
      else if (res.status === 'DUPLICADO_IGNORADO') duplicates++;
      else if (res.status === 'ANOMALIA_DETECTADA') anomalies++;
    }

    return {
      total: items.length,
      processed,
      duplicates,
      anomalies,
      results,
    };
  }

  /**
   * Verifica pulsos de telemetria para detectar se o caminhão está rodando sem Macro apontada
   */
  public processTelemetryPulse(pulse: SighraTelemetryPulse): {
    movementWithoutTrip: boolean;
    reason?: string;
  } {
    const plate = (pulse.vehiclePlate || '').trim().toUpperCase();
    const speed = Number(pulse.speed) || 0;
    const ign = Boolean(pulse.ignition);

    const activeTrips = fleetRepository.getTrips();
    const hasActiveTrip = activeTrips.some(
      (t) =>
        t.vehiclePlate.toUpperCase() === plate &&
        ['EM_DESLOCAMENTO_CARREGADO', 'EM_DESLOCAMENTO_VAZIO'].includes(t.status)
    );

    if (ign && speed > 15 && !hasActiveTrip) {
      pulse.movementWithoutActiveTrip = true;
      return {
        movementWithoutTrip: true,
        reason: `ALERTA DE DESLOCAMENTO SEM MACRO: Veículo ${plate} trafegando a ${speed} km/h sem viagem aberta no Teclado MCT.`,
      };
    }

    return { movementWithoutTrip: false };
  }

  public getStats(): SighraMctBufferStats {
    return { ...this.stats };
  }

  public getMessageHistory(limit = 100): SighraMctMessage[] {
    return this.messageHistory.slice(0, limit);
  }

  public clearHistory(): void {
    this.messageHistory = [];
    this.processedMessageIds.clear();
    this.stats = {
      totalReceived: 0,
      processedCount: 0,
      duplicatesBlocked: 0,
      anomaliesDetected: 0,
      lastPacketTimestamp: null,
      activeVehiclesTracked: this.lastVehicleOdometers.size,
    };
  }

  private addToHistory(msg: SighraMctMessage) {
    this.messageHistory.unshift(msg);
    if (this.messageHistory.length > 500) {
      this.messageHistory.pop();
    }
  }

  private getMacroName(code: number): string {
    switch (code) {
      case 1:
        return 'MACRO 01: Início Viagem Carregado';
      case 2:
        return 'MACRO 02: Início Deslocamento Vazio';
      case 3:
        return 'MACRO 03: Chegada / Descarga';
      case 4:
        return 'MACRO 04: Parada Refeição / Descanso';
      case 15:
        return 'MACRO 15: Registro de Abastecimento';
      case 99:
        return 'MACRO 99: Identificação do Condutor';
      default:
        return `MACRO ${code}: Mensagem Operacional`;
    }
  }
}

export const sighraMctProcessor = new SighraMctProcessor();
