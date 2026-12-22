import { Trip, TripAnomaly } from '../../src/types';

export function detectTripAnomalies(trip: Partial<Trip>): TripAnomaly[] {
  const anomalies: TripAnomaly[] = [];
  const now = new Date().toISOString();

  // 1. Hodômetro final menor que inicial
  if (
    trip.initialOdometer !== undefined &&
    trip.finalOdometer !== undefined &&
    trip.finalOdometer < trip.initialOdometer
  ) {
    anomalies.push({
      id: `ANOM-${Date.now()}-1`,
      code: 'HODOMETRO_REGRESSIVO',
      severity: 'CRITICA',
      description: `Hodômetro final (${trip.finalOdometer} km) menor que hodômetro inicial (${trip.initialOdometer} km). Possível erro de leitura ou substituição de tacógrafo.`,
      detectedAt: now,
      resolved: false,
    });
  }

  // 2. Quilometragem negativa
  if ((trip.kmLoaded !== undefined && trip.kmLoaded < 0) || (trip.kmEmpty !== undefined && trip.kmEmpty < 0)) {
    anomalies.push({
      id: `ANOM-${Date.now()}-2`,
      code: 'KM_NEGATIVO',
      severity: 'CRITICA',
      description: `Quilometragem negativa identificada (Carregado: ${trip.kmLoaded} km, Vazio: ${trip.kmEmpty} km).`,
      detectedAt: now,
      resolved: false,
    });
  }

  // 3. Litros de combustível negativos
  if (trip.litersConsumed !== undefined && trip.litersConsumed < 0) {
    anomalies.push({
      id: `ANOM-${Date.now()}-3`,
      code: 'COMBUSTIVEL_NEGATIVO',
      severity: 'CRITICA',
      description: `Consumo de diesel informado com valor negativo (${trip.litersConsumed} L).`,
      detectedAt: now,
      resolved: false,
    });
  }

  // 4. Média impossível para veículos pesados (ex: < 0.6 km/l ou > 4.5 km/l)
  if (trip.realizedAverage !== undefined && trip.realizedAverage > 0 && trip.kmTotal && trip.kmTotal > 20) {
    if (trip.realizedAverage < 0.8) {
      anomalies.push({
        id: `ANOM-${Date.now()}-4`,
        code: 'MEDIA_EXTREMAMENTE_BAIXA',
        severity: 'CRITICA',
        description: `Média realizada de ${trip.realizedAverage.toFixed(2)} km/l é inverossímil (muito baixa). Suspeita de vazamento, desvio ou erro de abastecimento.`,
        detectedAt: now,
        resolved: false,
      });
    } else if (trip.realizedAverage > 4.5) {
      anomalies.push({
        id: `ANOM-${Date.now()}-5`,
        code: 'MEDIA_EXTREMAMENTE_ALTA',
        severity: 'CRITICA',
        description: `Média realizada de ${trip.realizedAverage.toFixed(2)} km/l excede a física de um cavalo mecânico pesado. Suspeita de abastecimento não registrado.`,
        detectedAt: now,
        resolved: false,
      });
    }
  }

  // 5. Viagem sem motorista vinculado
  if (!trip.driverId || trip.driverId.trim() === '') {
    anomalies.push({
      id: `ANOM-${Date.now()}-6`,
      code: 'SEM_MOTORISTA',
      severity: 'ALERTA',
      description: `Viagem em andamento sem condutor formalmente vinculado no CCO.`,
      detectedAt: now,
      resolved: false,
    });
  }

  // 6. Veículo sem modelo/configuração de metas
  if (!trip.vehicleModelId || trip.vehicleModelId.trim() === '') {
    anomalies.push({
      id: `ANOM-${Date.now()}-7`,
      code: 'SEM_MODELO_METAS',
      severity: 'ALERTA',
      description: `Veículo sem modelo associado na base. Cálculo de eficiência usando fallback genérico.`,
      detectedAt: now,
      resolved: false,
    });
  }

  // 7. Divergência entre GPS e Hodômetro
  if (trip.gpsDistanceKm && trip.kmTotal && trip.kmTotal > 50) {
    const diff = Math.abs(trip.gpsDistanceKm - trip.kmTotal);
    const diffPct = (diff / trip.kmTotal) * 100;
    if (diffPct > 18) {
      anomalies.push({
        id: `ANOM-${Date.now()}-8`,
        code: 'DIVERGENCIA_GPS_HODOMETRO',
        severity: 'ALERTA',
        description: `Divergência de ${diffPct.toFixed(1)}% entre hodômetro físico (${trip.kmTotal} km) e rastreamento GPS (${trip.gpsDistanceKm.toFixed(0)} km).`,
        detectedAt: now,
        resolved: false,
      });
    }
  }

  // 8. Viagem em estado carregado sem registro de carga
  if (
    (trip.status === 'CARREGADA' || trip.status === 'EM_DESLOCAMENTO_CARREGADO') &&
    (!trip.cargoWeightTons || trip.cargoWeightTons <= 0)
  ) {
    anomalies.push({
      id: `ANOM-${Date.now()}-9`,
      code: 'CARGA_NAO_INFORMADA',
      severity: 'ALERTA',
      description: `Status indicado como CARREGADO, porém peso da carga está zerado ou em branco.`,
      detectedAt: now,
      resolved: false,
    });
  }

  // 9. Anomalia de ARLA 32: Sub-consumo severo ou ausência de consumo
  if (trip.litersConsumed !== undefined && trip.litersConsumed > 80) {
    const arla = trip.arlaConsumed || 0;
    const arlaRatio = (arla / trip.litersConsumed) * 100;
    if (arla <= 0 || arlaRatio < 2.0) {
      anomalies.push({
        id: `ANOM-${Date.now()}-ARLA-SUB`,
        code: 'ARLA_SUB_CONSUMO',
        severity: 'CRITICA',
        description: `Consumo de ARLA 32 nulo ou muito abaixo do limite técnico (${arla} L para ${trip.litersConsumed} L de diesel = ${arlaRatio.toFixed(1)}%). Suspeita de emulador clandestino, bico SCR entupido ou falha de dosagem. Risco de multa ambiental e corte de potência do motor.`,
        detectedAt: now,
        resolved: false,
      });
    } else if (arlaRatio > 12.0) {
      anomalies.push({
        id: `ANOM-${Date.now()}-ARLA-SOBRE`,
        code: 'ARLA_SOBRE_CONSUMO',
        severity: 'ALERTA',
        description: `Consumo de ARLA 32 anormalmente elevado (${arla} L = ${arlaRatio.toFixed(1)}% do diesel). Suspeita de vazamento na linha de injeção catalítica SCR ou recalibração da dosadora.`,
        detectedAt: now,
        resolved: false,
      });
    }
  }

  return anomalies;
}
