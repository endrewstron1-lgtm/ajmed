import { VehicleModel, EfficiencyRule } from '../../src/types';

export interface CalculationInput {
  kmLoaded: number;
  kmEmpty: number;
  litersConsumed: number;
  model: VehicleModel;
  operationalRegion?: string;
  rule?: EfficiencyRule;
  cargoWeightTons?: number;
  fuelPricePerLiter?: number;
  arlaConsumed?: number;
  arlaPricePerLiter?: number;
  customMetaCarregado100?: number;
  customMetaVazio100?: number;
}

export interface CalculationOutput {
  kmTotal: number;
  loadFactor: number;
  metaCarregado100: number;
  metaVazio100: number;
  metaCarregado95: number;
  metaVazio95: number;
  expectedAverage: number;
  expectedAverage95: number;
  realizedAverage: number;
  efficiencyResult100: number;
  efficiencyResult95: number;
  dieselSavedLitres: number;
  dieselSavedLitres95: number;
  dieselSavedValue: number;
  driverValueBonus: number;
  expectedArlaLiters: number;
  realizedArlaRatio: number;
  arlaStatus: 'CONFORME' | 'SUB_CONSUMO' | 'SOBRE_CONSUMO';
  formulaDetails: {
    loadFactorFormula: string;
    expectedAverageFormula: string;
    efficiencyFormula: string;
    driverValueFormula: string;
    arlaFormula: string;
  };
  pendingConfirmationNotes: string[];
}

export const OFFICIAL_VALIDATION_NOTICES = [
  'Aguardando validação formal dos pesos exatos das planilhas para o Fator de Carga.',
  'Média Esperada ponderada configurada para os modelos oficiais: Volvo FH 540 Euro 6, Scania R500, Scania R540, Scania Super 560, DAF 530 e Volvo FH 540 Euro.',
  'O fator ARLA 32 foi calibrado: ~5% para Euro 5 e ~7,5% a 8,5% para Euro 6.',
];

/**
 * Motor de Cálculo Configurável para Eficiência e Consumo
 * Atende às Seções 10 a 18 do caderno de requisitos.
 */
export function calculateTripEfficiency(input: CalculationInput): CalculationOutput {
  const kmLoaded = Math.max(0, input.kmLoaded || 0);
  const kmEmpty = Math.max(0, input.kmEmpty || 0);
  const kmTotal = kmLoaded + kmEmpty;
  const litersConsumed = Math.max(0, input.litersConsumed || 0);
  const fuelPrice = input.fuelPricePerLiter || input.rule?.dieselPriceReference || 6.15;

  let metaVazio100 = input.rule?.metaVazio100 || input.model.metaVazio100 || 2.95;
  let metaCarregado100 = input.rule?.metaCarregado100 || input.model.metaCarregado100 || 1.70;
  let regionalNotice = '';

  // Se a viagem possui região operacional definida, usa as metas específicas da região
  if (input.operationalRegion && input.model?.regionalTargets && input.model.regionalTargets[input.operationalRegion]) {
    const reg = input.model.regionalTargets[input.operationalRegion];
    metaCarregado100 = reg.loaded;
    metaVazio100 = reg.empty;
    regionalNotice = ` [Região: ${input.operationalRegion} | Meta Carregado: ${metaCarregado100} km/l | Vazio: ${metaVazio100} km/l]`;
  }

  // Override manual explícito (quando o gestor ajusta na tela de auditoria/importação)
  if (input.customMetaCarregado100 && input.customMetaCarregado100 > 0) {
    metaCarregado100 = input.customMetaCarregado100;
  }
  if (input.customMetaVazio100 && input.customMetaVazio100 > 0) {
    metaVazio100 = input.customMetaVazio100;
  }

  const metaVazio95 = Number((metaVazio100 * 0.95).toFixed(4));
  const metaCarregado95 = Number((metaCarregado100 * 0.95).toFixed(4));

  // 1. Fator de Carga (Proporção carregado vs total, configurável)
  // Pode ser proporcional à quilometragem ou ponderado por peso
  let loadFactor = 0;
  let loadFactorFormula = 'KM_Carregado / KM_Total';
  if (kmTotal > 0) {
    loadFactor = Number((kmLoaded / kmTotal).toFixed(4));
  } else {
    loadFactor = 0;
  }

  // 2. Média Esperada (Ponderação harmônica da meta carregado e meta vazio pela distância percorrida)
  // Fórmula padrão das transportadoras de cargas granel/líquido/seca:
  // Litros Esperados = (KM_Carregado / Meta_Carregado) + (KM_Vazio / Meta_Vazio)
  // Média Esperada = KM_Total / Litros Esperados
  let expectedAverage = 0;
  let expectedLiters100 = 0;
  let expectedAverageFormula =
    'KM_Total / ((KM_Carregado / Meta_Carregado_100%) + (KM_Vazio / Meta_Vazio_100%))' + regionalNotice;

  if (kmTotal > 0 && metaCarregado100 > 0 && metaVazio100 > 0) {
    const litersIfLoaded = kmLoaded / metaCarregado100;
    const litersIfEmpty = kmEmpty / metaVazio100;
    expectedLiters100 = litersIfLoaded + litersIfEmpty;
    expectedAverage = expectedLiters100 > 0 ? Number((kmTotal / expectedLiters100).toFixed(4)) : 0;
  }

  // 3. Média Realizada (KM Total / Litros Consumidos)
  let realizedAverage = 0;
  if (kmTotal > 0 && litersConsumed > 0) {
    realizedAverage = Number((kmTotal / litersConsumed).toFixed(4));
  }

  // 4. Resultado de Eficiência 100%
  // (Média Realizada / Média Esperada 100%) * 100
  let efficiencyResult100 = 0;
  if (expectedAverage > 0 && realizedAverage > 0) {
    efficiencyResult100 = Number(((realizedAverage / expectedAverage) * 100).toFixed(3));
  }

  // 5. Resultado de Eficiência 95%
  // Ponderação para a meta de 95%
  let expectedLiters95 = 0;
  let expectedAverage95 = 0;
  let efficiencyResult95 = 0;
  if (kmTotal > 0 && metaCarregado95 > 0 && metaVazio95 > 0) {
    const l95Loaded = kmLoaded / metaCarregado95;
    const l95Empty = kmEmpty / metaVazio95;
    expectedLiters95 = l95Loaded + l95Empty;
    expectedAverage95 = expectedLiters95 > 0 ? Number((kmTotal / expectedLiters95).toFixed(4)) : 0;
    if (expectedAverage95 > 0 && realizedAverage > 0) {
      efficiencyResult95 = Number(((realizedAverage / expectedAverage95) * 100).toFixed(3));
    }
  }

  // 6. Economia ou Perda de Diesel (100% e 95%)
  // Litros Economizados = Litros Esperados - Litros Consumidos
  let dieselSavedLitres = 0;
  let dieselSavedLitres95 = 0;
  let dieselSavedValue = 0;
  if (expectedLiters100 > 0 && litersConsumed > 0) {
    dieselSavedLitres = Number((expectedLiters100 - litersConsumed).toFixed(2));
    dieselSavedValue = Number((dieselSavedLitres * fuelPrice).toFixed(2));
  }
  if (expectedLiters95 > 0 && litersConsumed > 0) {
    dieselSavedLitres95 = Number((expectedLiters95 - litersConsumed).toFixed(2));
  }

  // 7. Valor do Condutor (Módulo configurável de premiação / desconto)
  let driverValueBonus = 0;
  const base100Bonus = input.rule?.driverBonusTarget100Pct || 150;
  const base95Bonus = input.rule?.driverBonusTarget95Pct || 75;

  if (efficiencyResult100 >= 100) {
    const economyShare = dieselSavedValue > 0 ? dieselSavedValue * 0.15 : 0;
    driverValueBonus = Number((base100Bonus + economyShare).toFixed(2));
  } else if (efficiencyResult95 >= 100) {
    driverValueBonus = base95Bonus;
  } else if (efficiencyResult95 < 90 && dieselSavedValue < 0) {
    const penaltyPct = (input.rule?.driverLossPenaltyPct || 0.05);
    driverValueBonus = Number((dieselSavedValue * penaltyPct).toFixed(2)); // valor negativo
  }

  // 8. Fator e Consumo de ARLA 32
  const arlaTargetRatio = input.model?.consumptionArlaRatio || 0.05;
  const expectedArlaLiters = Number((litersConsumed * arlaTargetRatio).toFixed(2));
  const arlaConsumed = input.arlaConsumed || 0;
  const realizedArlaRatio = litersConsumed > 0 ? Number(((arlaConsumed / litersConsumed) * 100).toFixed(3)) : 0;

  let arlaStatus: 'CONFORME' | 'SUB_CONSUMO' | 'SOBRE_CONSUMO' = 'CONFORME';
  if (litersConsumed > 60) {
    if (realizedArlaRatio < (arlaTargetRatio * 100 * 0.45) || arlaConsumed <= 0) {
      arlaStatus = 'SUB_CONSUMO';
    } else if (realizedArlaRatio > (arlaTargetRatio * 100 * 1.55)) {
      arlaStatus = 'SOBRE_CONSUMO';
    }
  }

  return {
    kmTotal,
    loadFactor,
    metaCarregado100,
    metaVazio100,
    metaCarregado95,
    metaVazio95,
    expectedAverage,
    expectedAverage95,
    realizedAverage,
    efficiencyResult100,
    efficiencyResult95,
    dieselSavedLitres,
    dieselSavedLitres95,
    dieselSavedValue,
    driverValueBonus,
    expectedArlaLiters,
    realizedArlaRatio,
    arlaStatus,
    formulaDetails: {
      loadFactorFormula,
      expectedAverageFormula,
      efficiencyFormula: '(Média Realizada / Média Esperada) * 100',
      driverValueFormula: 'Faixa Eficiência 100% (+R$150 + 15% econ) | Faixa 95% (+R$75) | Abaixo de 90% (penalização)',
      arlaFormula: `Litros Esperados ARLA 32 = Diesel Consumido * ${(arlaTargetRatio * 100).toFixed(1)}% (Taxa do Modelo ${input.model?.name || ''})`,
    },
    pendingConfirmationNotes: OFFICIAL_VALIDATION_NOTICES,
  };
}
