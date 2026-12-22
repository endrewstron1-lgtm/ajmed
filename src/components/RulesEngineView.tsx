import React, { useState } from 'react';
import { VehicleModel, EfficiencyRule, OfficialRegion, OFFICIAL_REGIONS, Trip } from '../types';
import { OFFICIAL_VALIDATION_NOTICES } from '../../server/engine/rules-engine';
import { GeofencesManager } from './GeofencesManager';
import {
  Sliders,
  AlertCircle,
  Calculator,
  CheckCircle2,
  Save,
  Edit2,
  X,
  MapPin,
  Compass,
  Table,
  Layers,
  ArrowUpRight,
  TrendingUp,
  Check,
  Radio,
} from 'lucide-react';

interface RulesEngineViewProps {
  models: VehicleModel[];
  rules: EfficiencyRule[];
  trips?: Trip[];
  onUpdateModel: (model: VehicleModel) => Promise<void>;
  onUpdateRule: (rule: EfficiencyRule) => Promise<void>;
}

export const RulesEngineView: React.FC<RulesEngineViewProps> = ({
  models,
  rules,
  trips = [],
  onUpdateModel,
  onUpdateRule,
}) => {
  // Aba interna ativa: Metas de Consumo ou Geo-cercas de Retorno Vazio
  const [activeSubView, setActiveSubView] = useState<'METAS' | 'GEOFENCES'>('GEOFENCES');
  const currentRule = rules[0] || {
    id: 'RULE-DEFAULT',
    name: 'Regra Padrão AJ - MÉDIA',
    description: 'Motor de cálculo com proporção harmônica ponderada',
    modelId: 'ALL',
    modelName: 'Todos os Modelos',
    version: '1.2',
    validityStart: '2026-01-01',
    fuelType: 'DIESEL S10',
    operationType: 'RODOVIARIO_CARGA_PESADA',
    dieselPriceReference: 6.15,
    loadFactorCalculationMode: 'KM_PROPORTION',
    loadFactorEmptyWeight: 25.0,
    loadFactorLoadedWeight: 74.0,
    roundingDecimals: 4,
    metaVazio100: 2.7,
    metaCarregado100: 2.1,
    metaVazio95: 2.56,
    metaCarregado95: 1.99,
    driverBonusTarget95Pct: 75.0,
    driverBonusTarget100Pct: 150.0,
    driverLossPenaltyPct: 0.15,
    isActive: true,
    updatedBy: 'SISTEMA',
    updatedAt: new Date().toISOString(),
    isConfirmedWithOfficialSheets: true,
    validationNotice: 'Homologado',
  };

  // Estado de Edição das Regras Globais
  const [editingRule, setEditingRule] = useState<EfficiencyRule>(currentRule);
  const [isEditingRuleModal, setIsEditingRuleModal] = useState(false);

  // Estado de Edição de Modelo
  const [editingModel, setEditingModel] = useState<VehicleModel | null>(null);

  const [feedback, setFeedback] = useState<string | null>(null);

  const showFeedback = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3500);
  };

  // Região destacada para visualização na matriz
  const [selectedMatrixRegion, setSelectedMatrixRegion] = useState<OfficialRegion | 'TODAS'>('TODAS');

  // Simulador Interativo
  const [selectedModelId, setSelectedModelId] = useState<string>(models[0]?.id || '');
  const [simRegion, setSimRegion] = useState<OfficialRegion | 'PADRAO'>('MATO GROSSO');
  const [simKmLoaded, setSimKmLoaded] = useState<number>(996);
  const [simKmEmpty, setSimKmEmpty] = useState<number>(874);
  const [simLiters, setSimLiters] = useState<number>(885);
  const [simDieselPrice, setSimDieselPrice] = useState<number>(currentRule.dieselPriceReference || 6.15);

  const selectedModel = models.find((m) => m.id === selectedModelId) || models[0];

  // Metas do simulador (prioriza meta da região escolhida)
  const simMetaCarregado =
    simRegion !== 'PADRAO' && selectedModel?.regionalTargets?.[simRegion]?.loaded
      ? selectedModel.regionalTargets[simRegion].loaded
      : selectedModel?.metaCarregado100 || 1.70;

  const simMetaVazio =
    simRegion !== 'PADRAO' && selectedModel?.regionalTargets?.[simRegion]?.empty
      ? selectedModel.regionalTargets[simRegion].empty
      : selectedModel?.metaVazio100 || 2.95;

  // Cálculo ao vivo no simulador
  const simKmTotal = Number(simKmLoaded) + Number(simKmEmpty);
  const simLoadFactor = simKmTotal > 0 ? Number(simKmLoaded) / simKmTotal : 0;

  // Média esperada harmônica ponderada com a meta regional
  const loadedLitersEst = simMetaCarregado > 0 ? Number(simKmLoaded) / simMetaCarregado : 0;
  const emptyLitersEst = simMetaVazio > 0 ? Number(simKmEmpty) / simMetaVazio : 0;
  const totalLitersEst100 = loadedLitersEst + emptyLitersEst;
  const simExpectedAvg100 = totalLitersEst100 > 0 ? simKmTotal / totalLitersEst100 : 0;

  const simRealizedAvg = Number(simLiters) > 0 ? simKmTotal / Number(simLiters) : 0;
  const simEfficiency100 = simExpectedAvg100 > 0 ? (simRealizedAvg / simExpectedAvg100) * 100 : 0;
  const simSavedLiters = totalLitersEst100 - Number(simLiters);
  const simSavedValue = simSavedLiters * Number(simDieselPrice);
  const simDriverBonus =
    simEfficiency100 >= 100
      ? (simSavedValue > 0 ? currentRule.driverBonusTarget100Pct + simSavedValue * 0.15 : currentRule.driverBonusTarget100Pct)
      : (simEfficiency100 >= 95 ? currentRule.driverBonusTarget95Pct : 0);

  return (
    <div className="space-y-6">
      {/* Sub-navegação interna: Metas vs Geo-cercas */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-2 bg-slate-100 rounded-2xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveSubView('GEOFENCES')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all shadow-xs ${
              activeSubView === 'GEOFENCES'
                ? 'bg-emerald-600 text-white shadow-emerald-900/20'
                : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200/60'
            }`}
          >
            <Radio className="h-4 w-4 shrink-0" />
            <span>Geo-cercas de Rotas (Cerca Eletrônica)</span>
            <span
              className={`text-[10px] px-2 py-0.5 rounded-full font-black ml-1 ${
                activeSubView === 'GEOFENCES' ? 'bg-emerald-800 text-white' : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              Retorno Vazio Automático
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubView('METAS')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
              activeSubView === 'METAS'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200/60'
            }`}
          >
            <Sliders className="h-4 w-4 text-indigo-400 shrink-0" />
            <span>Metas & Matriz de Consumo (Motor de Cálculo)</span>
          </button>
        </div>

        <div className="hidden md:flex items-center gap-2 px-3 py-1 bg-white rounded-xl border border-slate-200 text-[11px] text-slate-500">
          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-ping"></span>
          <span className="font-semibold text-slate-700">Telemetria Integrada</span>
          <span className="text-slate-400">• Detecção Geográfica Ativa</span>
        </div>
      </div>

      {/* RENDERIZAÇÃO CONDICIONAL DA VISUALIZAÇÃO */}
      {activeSubView === 'GEOFENCES' ? (
        <GeofencesManager trips={trips} />
      ) : (
        <>
          {/* Top Banner com Botão de Configuração de Parâmetros do Motor */}
          <div className="bg-slate-900 rounded-xl p-5 border border-slate-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-white tracking-tight">Motor de Regras & Metas Operacionais</h2>
                <span className="text-xs bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 font-mono px-2 py-0.5 rounded">
                  v{currentRule.version || '1.2'}
                </span>
              </div>
              <p className="text-sm text-slate-400 mt-1">
                Parâmetros de precificação de diesel, tolerância de desvio e metas por modelo de caminhão.
              </p>
            </div>

            <button
              onClick={() => {
                setEditingRule({ ...currentRule });
                setIsEditingRuleModal(true);
              }}
              className="px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-2 shrink-0"
            >
              <Sliders className="h-4 w-4" />
              <span>Editar Parâmetros do Motor</span>
            </button>
          </div>

          {feedback && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-lg flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span>{feedback}</span>
            </div>
          )}

      {/* Cards com Parâmetros Atuais do Motor de Cálculo */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-xs font-medium text-slate-500 block">Preço Ref. Diesel</span>
          <span className="text-xl font-black text-slate-900 mt-1 font-mono block">
            R$ {Number(currentRule.dieselPriceReference || 6.15).toFixed(2)}
          </span>
          <span className="text-[11px] text-slate-500 mt-1 block">Por litro faturado</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-xs font-medium text-slate-500 block">Cálculo Fator Carga</span>
          <span className="text-base font-bold text-slate-900 mt-1 font-mono block">
            {currentRule.loadFactorCalculationMode}
          </span>
          <span className="text-[11px] text-slate-500 mt-1 block">Modo proporcional KM</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-xs font-medium text-slate-500 block">Bônus Meta 95%</span>
          <span className="text-xl font-black text-amber-700 mt-1 font-mono block">
            R$ {Number(currentRule.driverBonusTarget95Pct || 75).toFixed(2)}
          </span>
          <span className="text-[11px] text-slate-500 mt-1 block">Limite aceitável</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-xs font-medium text-slate-500 block">Bônus Meta 100%</span>
          <span className="text-xl font-black text-emerald-700 mt-1 font-mono block">
            R$ {Number(currentRule.driverBonusTarget100Pct || 150).toFixed(2)}
          </span>
          <span className="text-[11px] text-slate-500 mt-1 block">Atingimento pleno</span>
        </div>
      </div>

      {/* MATRIZ OFICIAL DE MÉDIAS POR REGIÃO E MODELO (TABELA DAS IMAGENS) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-amber-500/10 via-slate-50 to-white border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-amber-500/20 text-amber-900 rounded-lg">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <span>Matriz de Médias Pré-Estabelecidas por Região (km/l)</span>
                <span className="text-[10px] bg-amber-400 text-slate-900 font-extrabold px-2 py-0.5 rounded uppercase">
                  Oficial Frota
                </span>
              </h3>
              <p className="text-xs text-slate-500">
                Consumo padrão Vazio e Carregado por modelo de caminhão e região geográfica de tráfego
              </p>
            </div>
          </div>

          {/* Filtro Rápido de Região */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-bold text-slate-500 mr-1 flex items-center gap-1">
              <MapPin className="h-3 w-3 text-amber-600" />
              Filtrar Região:
            </span>
            <button
              onClick={() => setSelectedMatrixRegion('TODAS')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                selectedMatrixRegion === 'TODAS'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Todas (Ver Tudo)
            </button>
            {OFFICIAL_REGIONS.map((reg) => (
              <button
                key={reg}
                onClick={() => setSelectedMatrixRegion(reg)}
                className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase transition-colors truncate max-w-[130px] ${
                  selectedMatrixRegion === reg
                    ? 'bg-amber-500 text-slate-950 font-black shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
                title={reg}
              >
                {reg.replace('NORTE MATO GROSSO', 'NORTE MT').replace('MATO GROSSO', 'MT')}
              </button>
            ))}
          </div>
        </div>

        {/* 6 Cards representando as 6 tabelas de modelos */}
        <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 bg-slate-50/50">
          {models.map((m) => {
            const hasRegional = m.regionalTargets && Object.keys(m.regionalTargets).length > 0;
            return (
              <div
                key={m.id}
                className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden flex flex-col justify-between hover:border-amber-300 transition-all"
              >
                <div>
                  {/* Cabeçalho Amarelo Exato das Tabelas Oficiais */}
                  <div className="bg-amber-400 text-slate-950 px-3 py-2 text-center font-black tracking-wider text-xs uppercase flex items-center justify-between border-b border-amber-500">
                    <span className="truncate">{m.name}</span>
                    <button
                      onClick={() => setEditingModel(m)}
                      className="p-1 rounded bg-amber-500/40 hover:bg-amber-500 text-slate-900 transition-colors"
                      title="Editar metas deste modelo"
                    >
                      <Edit2 className="h-3 w-3" />
                    </button>
                  </div>

                  {/* Tabela de Regiões */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-[11px] text-left">
                      <thead>
                        <tr className="bg-slate-100 text-slate-600 border-b border-slate-200 font-bold text-[10px] uppercase">
                          <th className="py-1.5 px-3">Região</th>
                          <th className="py-1.5 px-2 text-right text-emerald-800">Carregado</th>
                          <th className="py-1.5 px-3 text-right text-slate-800">Vazio</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        {OFFICIAL_REGIONS.map((reg) => {
                          const isHighlighted = selectedMatrixRegion === reg;
                          const targets = m.regionalTargets?.[reg] || {
                            loaded: m.metaCarregado100,
                            empty: m.metaVazio100,
                          };

                          return (
                            <tr
                              key={reg}
                              className={`transition-colors ${
                                isHighlighted
                                  ? 'bg-amber-50 font-bold border-l-4 border-l-amber-500'
                                  : 'hover:bg-slate-50'
                              }`}
                            >
                              <td className="py-1.5 px-3 font-semibold text-slate-800 text-[10px] uppercase truncate max-w-[170px]">
                                {reg}
                              </td>
                              <td className="py-1.5 px-2 text-right font-mono font-bold text-emerald-700">
                                {targets.loaded.toFixed(2)}
                              </td>
                              <td className="py-1.5 px-3 text-right font-mono font-bold text-slate-800">
                                {targets.empty.toFixed(2)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Rodapé com Taxa ARLA */}
                <div className="px-3 py-2 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[10px]">
                  <span className="text-slate-500">Taxa ARLA 32:</span>
                  <span className="font-mono font-bold text-sky-800 bg-sky-50 px-2 py-0.5 rounded border border-sky-200">
                    {((m.consumptionArlaRatio || 0.05) * 100).toFixed(1)}% do diesel
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Grid de Modelos & Metas Globais (Norma Emissão Removida) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Configurações Gerais dos Modelos</h3>
            <p className="text-xs text-slate-500">Metas base de referência (100% e 95%) e taxa técnica de ARLA 32</p>
          </div>
          <span className="text-xs bg-slate-100 text-slate-700 px-2.5 py-1 rounded font-medium">
            {models.length} Modelos Configurados
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4 font-bold">Modelo de Caminhão</th>
                <th className="py-3 px-4 font-bold">Configuração</th>
                <th className="py-3 px-4 font-bold text-center text-sky-800">Taxa ARLA 32</th>
                <th className="py-3 px-4 font-bold text-right text-emerald-800">Meta Vazio 100%</th>
                <th className="py-3 px-4 font-bold text-right text-emerald-800">Meta Carregado 100%</th>
                <th className="py-3 px-4 font-bold text-right text-amber-800">Meta Vazio 95%</th>
                <th className="py-3 px-4 font-bold text-right text-amber-800">Meta Carregado 95%</th>
                <th className="py-3 px-4 font-bold text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {models.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-bold text-slate-900">
                    {m.name}
                  </td>
                  <td className="py-3 px-4 text-slate-600 text-[11px] font-medium">
                    {m.configuration || '6x4 Cavalo Mecânico'}
                  </td>
                  <td className="py-3 px-4 text-center">
                    <span className="px-2.5 py-1 rounded-md bg-sky-50 text-sky-800 font-mono font-bold text-xs border border-sky-200 inline-block">
                      {((m.consumptionArlaRatio || 0.05) * 100).toFixed(1)}%
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-emerald-800">
                    {m.metaVazio100.toFixed(2)} km/l
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-emerald-800">
                    {m.metaCarregado100.toFixed(2)} km/l
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-amber-800 font-semibold">
                    {m.metaVazio95.toFixed(2)} km/l
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-amber-800 font-semibold">
                    {m.metaCarregado95.toFixed(2)} km/l
                  </td>
                  <td className="py-3 px-4 text-center">
                    <button
                      onClick={() => setEditingModel(m)}
                      className="px-2.5 py-1 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center gap-1 mx-auto"
                    >
                      <Edit2 className="h-3 w-3" />
                      <span>Editar Metas</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Simulador Interativo do Motor Matemático */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6">
        <div className="flex items-center gap-2 mb-2">
          <Calculator className="h-5 w-5 text-emerald-600" />
          <h3 className="text-sm font-bold text-slate-900">Simulador do Motor de Cálculo de Eficiência</h3>
        </div>
        <p className="text-xs text-slate-500 mb-6">
          Teste com valores manuais para conferir o cálculo antes da aplicação nas viagens.
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Inputs do Simulador */}
          <div className="space-y-4 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Modelo de Caminhão:</label>
              <select
                value={selectedModelId}
                onChange={(e) => setSelectedModelId(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs font-bold text-slate-900"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Região Operacional da Viagem:</label>
              <select
                value={simRegion}
                onChange={(e) => setSimRegion(e.target.value as any)}
                className="w-full bg-white border border-amber-300 rounded-lg p-2 text-xs font-bold text-amber-900 bg-amber-50/20"
              >
                <option value="PADRAO">Média Geral Padrão do Modelo</option>
                {OFFICIAL_REGIONS.map((r) => (
                  <option key={r} value={r}>
                    {r} (Carregado: {selectedModel?.regionalTargets?.[r]?.loaded || selectedModel?.metaCarregado100} | Vazio: {selectedModel?.regionalTargets?.[r]?.empty || selectedModel?.metaVazio100})
                  </option>
                ))}
              </select>
              <div className="mt-1 text-[11px] text-slate-500 flex items-center justify-between">
                <span>Metas em vigor:</span>
                <span className="font-mono font-bold text-emerald-800">
                  {simMetaCarregado.toFixed(2)} km/l (Carregado) • {simMetaVazio.toFixed(2)} km/l (Vazio)
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">KM Carregado:</label>
                <input
                  type="number"
                  value={simKmLoaded}
                  onChange={(e) => setSimKmLoaded(Number(e.target.value))}
                  className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">KM Vazio:</label>
                <input
                  type="number"
                  value={simKmEmpty}
                  onChange={(e) => setSimKmEmpty(Number(e.target.value))}
                  className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Diesel Consumido (L):</label>
                <input
                  type="number"
                  value={simLiters}
                  onChange={(e) => setSimLiters(Number(e.target.value))}
                  className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Preço Diesel (R$/L):</label>
                <input
                  type="number"
                  step="0.01"
                  value={simDieselPrice}
                  onChange={(e) => setSimDieselPrice(Number(e.target.value))}
                  className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs font-mono"
                />
              </div>
            </div>
          </div>

          {/* Derivação Matemática Passo a Passo */}
          <div className="lg:col-span-2 space-y-3 bg-slate-900 text-white p-5 rounded-xl border border-slate-800 text-xs font-mono">
            <h4 className="font-bold text-emerald-400 text-sm border-b border-slate-800 pb-2 flex items-center justify-between">
              <span>Passo a Passo do Motor AJ - MÉDIA</span>
              <span className="text-[11px] text-slate-400 font-normal">Cálculo Ponderado Harmônico</span>
            </h4>

            <div className="space-y-2 pt-1 text-slate-300">
              <div className="flex justify-between">
                <span>1. KM Total:</span>
                <span className="text-white font-bold">{simKmTotal} km ({simKmLoaded} km carregado + {simKmEmpty} km vazio)</span>
              </div>
              <div className="flex justify-between">
                <span>2. Fator de Carga:</span>
                <span className="text-sky-400 font-bold">{(simLoadFactor * 100).toFixed(1)}% carregado</span>
              </div>
              <div className="flex justify-between">
                <span>3. Litros Esperados Carregado:</span>
                <span>{loadedLitersEst.toFixed(2)} L (Meta: {simMetaCarregado.toFixed(2)} km/l{simRegion !== 'PADRAO' ? ` - ${simRegion}` : ''})</span>
              </div>
              <div className="flex justify-between">
                <span>4. Litros Esperados Vazio:</span>
                <span>{emptyLitersEst.toFixed(2)} L (Meta: {simMetaVazio.toFixed(2)} km/l{simRegion !== 'PADRAO' ? ` - ${simRegion}` : ''})</span>
              </div>
              <div className="flex justify-between border-t border-slate-800 pt-1.5 text-amber-300 font-bold">
                <span>5. Média Esperada Ponderada:</span>
                <span>{simExpectedAvg100.toFixed(3)} km/l</span>
              </div>
              <div className="flex justify-between text-emerald-300 font-bold">
                <span>6. Média Realizada:</span>
                <span>{simRealizedAvg.toFixed(3)} km/l</span>
              </div>
              <div className="flex justify-between border-t border-slate-800 pt-1.5 text-base">
                <span>7. Eficiência Operacional:</span>
                <span className={`font-bold ${simEfficiency100 >= 100 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {simEfficiency100.toFixed(1)}%
                </span>
              </div>
              <div className="flex justify-between">
                <span>8. Economia de Diesel:</span>
                <span className={simSavedLiters >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                  {simSavedLiters.toFixed(1)} L (R$ {simSavedValue.toFixed(2)})
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-800 pt-1.5 text-amber-300">
                <span>9. Bônus do Condutor:</span>
                <span className="font-bold">R$ {simDriverBonus.toFixed(2)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  )}

      {/* MODAL: EDITAR PARÂMETROS DO MOTOR DE REGRAS */}
      {isEditingRuleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl flex flex-col max-h-[90vh] overflow-hidden border border-slate-200 my-auto">
            {/* Cabeçalho Fixo com Botão Sair */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50 shrink-0">
              <h3 className="font-bold text-slate-900 text-base">Editar Regras do Motor AJ - MÉDIA</h3>
              <button
                type="button"
                onClick={() => setIsEditingRuleModal(false)}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs shadow-2xs transition-colors"
                title="Sair sem salvar"
              >
                <X className="h-4 w-4 text-slate-500" />
                <span>Sair</span>
              </button>
            </div>

            {/* Corpo Rolável */}
            <div className="p-6 space-y-4 text-xs overflow-y-auto flex-1">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Preço de Referência do Diesel (R$/L):</label>
                <input
                  type="number"
                  step="0.01"
                  value={editingRule.dieselPriceReference}
                  onChange={(e) => setEditingRule({ ...editingRule, dieselPriceReference: Number(e.target.value) })}
                  className="w-full p-2.5 rounded-lg border border-slate-300 font-mono font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Modo de Cálculo do Fator de Carga:</label>
                <select
                  value={editingRule.loadFactorCalculationMode}
                  onChange={(e) => setEditingRule({ ...editingRule, loadFactorCalculationMode: e.target.value as any })}
                  className="w-full p-2.5 rounded-lg border border-slate-300 font-mono text-slate-900"
                >
                  <option value="KM_PROPORTION">Proporção por KM (Carregado vs Vazio)</option>
                  <option value="WEIGHT_FACTOR">Ponderado por Peso / Carga</option>
                  <option value="HYBRID">Híbrido (KM + Peso)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Bônus Meta 95% (R$):</label>
                  <input
                    type="number"
                    value={editingRule.driverBonusTarget95Pct}
                    onChange={(e) => setEditingRule({ ...editingRule, driverBonusTarget95Pct: Number(e.target.value) })}
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Bônus Meta 100% (R$):</label>
                  <input
                    type="number"
                    value={editingRule.driverBonusTarget100Pct}
                    onChange={(e) => setEditingRule({ ...editingRule, driverBonusTarget100Pct: Number(e.target.value) })}
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-mono text-slate-900"
                  />
                </div>
              </div>
            </div>

            {/* Rodapé Fixo com Sair e Confirmar */}
            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => setIsEditingRuleModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 font-bold text-xs flex items-center gap-1.5 shadow-2xs transition-colors"
              >
                <X className="h-4 w-4 text-slate-500" />
                <span>Sair / Cancelar</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onUpdateRule(editingRule);
                  setSimDieselPrice(editingRule.dieselPriceReference);
                  setIsEditingRuleModal(false);
                  showFeedback('Regras e parâmetros atualizados no motor.');
                }}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center gap-2 shadow-xs transition-colors"
              >
                <Check className="h-4 w-4 stroke-[3]" />
                <span>Confirmar e Salvar</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EDITAR METAS DO MODELO DE CAMINHÃO COM CONFIRMAR E SAIR FIXOS */}
      {editingModel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl flex flex-col max-h-[90vh] overflow-hidden border border-slate-200 my-auto">
            {/* CABEÇALHO FIXO COM SAIR */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50 shrink-0">
              <div>
                <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                  <span>Editar Metas de Consumo</span>
                  <span className="text-xs bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded border border-emerald-300">
                    {editingModel.name}
                  </span>
                </h3>
                <span className="text-xs text-slate-500">
                  Ajuste as metas de km/l para caminhão vazio e carregado por região
                </span>
              </div>
              <button
                type="button"
                onClick={() => setEditingModel(null)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs shadow-2xs transition-colors"
                title="Sair sem salvar"
              >
                <X className="h-4 w-4 text-slate-500" />
                <span>Sair</span>
              </button>
            </div>

            {/* CORPO ROLÁVEL */}
            <div className="p-6 space-y-4 text-xs overflow-y-auto flex-1">
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200">
                <span className="font-bold text-emerald-900 block mb-2">Metas 100% de Eficiência:</span>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-emerald-800 mb-1">
                      Meta Retorno Vazio (km/l):
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={editingModel.metaVazio100}
                      onChange={(e) => setEditingModel({ ...editingModel, metaVazio100: Number(e.target.value) })}
                      className="w-full p-2 rounded-lg border border-emerald-300 bg-white font-mono font-bold text-emerald-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-emerald-800 mb-1">
                      Meta Carregado (km/l):
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={editingModel.metaCarregado100}
                      onChange={(e) => setEditingModel({ ...editingModel, metaCarregado100: Number(e.target.value) })}
                      className="w-full p-2 rounded-lg border border-emerald-300 bg-white font-mono font-bold text-emerald-900"
                    />
                  </div>
                </div>
              </div>

              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200">
                <span className="font-bold text-amber-900 block mb-2">Metas 95% Limite Aceitável:</span>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-amber-800 mb-1">
                      Meta Vazio 95% (km/l):
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={editingModel.metaVazio95}
                      onChange={(e) => setEditingModel({ ...editingModel, metaVazio95: Number(e.target.value) })}
                      className="w-full p-2 rounded-lg border border-amber-300 bg-white font-mono font-bold text-amber-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-amber-800 mb-1">
                      Meta Carregado 95% (km/l):
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={editingModel.metaCarregado95}
                      onChange={(e) => setEditingModel({ ...editingModel, metaCarregado95: Number(e.target.value) })}
                      className="w-full p-2 rounded-lg border border-amber-300 bg-white font-mono font-bold text-amber-900"
                    />
                  </div>
                </div>
              </div>

              {/* BLOCO DE ARLA 32 */}
              <div className="p-3 bg-sky-50 rounded-xl border border-sky-200">
                <span className="font-bold text-sky-950 block mb-1">Fator Técnico de Consumo de ARLA 32:</span>
                <span className="text-[11px] text-sky-800 block mb-2">
                  Proporção de ARLA 32 sobre o diesel consumido. Euro 5 consome em média 5,0%; Euro 6 (Proconve P8 / Twin SCR) consome ~7,5% a 8,5%.
                </span>
                <div className="flex items-center gap-3">
                  <div className="w-36">
                    <label className="block text-[10px] font-semibold text-sky-900 mb-1">
                      Taxa ARLA (% do diesel):
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={Number(((editingModel.consumptionArlaRatio || 0.05) * 100).toFixed(1))}
                      onChange={(e) =>
                        setEditingModel({
                          ...editingModel,
                          consumptionArlaRatio: Number(e.target.value) / 100,
                        })
                      }
                      className="w-full p-2 rounded-lg border border-sky-300 bg-white font-mono font-bold text-sky-950 text-sm"
                    />
                  </div>
                  <div className="text-xs text-sky-700 pt-3">
                    Ex: para cada 1.000 L de diesel, consome {(Number(((editingModel.consumptionArlaRatio || 0.05) * 1000).toFixed(0)))} L de ARLA 32.
                  </div>
                </div>
              </div>

              {/* BLOCO DE METAS POR REGIÃO */}
              <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-bold text-amber-950 text-xs">Metas Pré-Estabelecidas por Região (km/l):</span>
                  <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded">Tabela Oficial da Frota</span>
                </div>
                <p className="text-[11px] text-amber-900 mb-2">
                  Médias pré-estabelecidas de consumo Vazio e Carregado para cada região operacional.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                  {OFFICIAL_REGIONS.map((reg) => {
                    const currentReg = editingModel.regionalTargets?.[reg] || {
                      loaded: editingModel.metaCarregado100,
                      empty: editingModel.metaVazio100,
                    };
                    return (
                      <div key={reg} className="p-2 bg-white rounded-lg border border-amber-200/80 text-[11px]">
                        <span className="font-bold text-slate-800 block text-[10px] uppercase truncate mb-1">
                          {reg}
                        </span>
                        <div className="grid grid-cols-2 gap-1.5">
                          <div>
                            <label className="text-[9px] text-slate-500 font-semibold block">Carregado:</label>
                            <input
                              type="number"
                              step="0.01"
                              value={currentReg.loaded}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setEditingModel({
                                  ...editingModel,
                                  regionalTargets: {
                                    ...(editingModel.regionalTargets || {}),
                                    [reg]: {
                                      ...(editingModel.regionalTargets?.[reg] || { empty: editingModel.metaVazio100 }),
                                      loaded: val,
                                    },
                                  },
                                });
                              }}
                              className="w-full p-1 rounded border border-amber-300 font-mono font-bold text-emerald-800 text-xs bg-amber-50/30"
                            />
                          </div>
                          <div>
                            <label className="text-[9px] text-slate-500 font-semibold block">Vazio:</label>
                            <input
                              type="number"
                              step="0.01"
                              value={currentReg.empty}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setEditingModel({
                                  ...editingModel,
                                  regionalTargets: {
                                    ...(editingModel.regionalTargets || {}),
                                    [reg]: {
                                      ...(editingModel.regionalTargets?.[reg] || { loaded: editingModel.metaCarregado100 }),
                                      empty: val,
                                    },
                                  },
                                });
                              }}
                              className="w-full p-1 rounded border border-amber-300 font-mono font-bold text-slate-800 text-xs bg-amber-50/30"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* RODAPÉ FIXO COM CONFIRMAR E SAIR */}
            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => setEditingModel(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 font-bold text-xs flex items-center gap-2 shadow-2xs transition-colors"
              >
                <X className="h-4 w-4 text-slate-500" />
                <span>Sair / Cancelar</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  await onUpdateModel(editingModel);
                  setEditingModel(null);
                  showFeedback(`Metas do modelo ${editingModel.name} atualizadas.`);
                }}
                className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center gap-2 shadow-sm transition-colors"
              >
                <Check className="h-4 w-4 stroke-[3]" />
                <span>Confirmar e Salvar Metas</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
