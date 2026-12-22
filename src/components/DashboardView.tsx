import React, { useState } from 'react';
import { FleetSummaryKPIs, Trip, Driver, VehicleModel } from '../types';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  Legend,
} from 'recharts';
import {
  TrendingUp,
  Fuel,
  Gauge,
  CheckCircle2,
  DollarSign,
  AlertTriangle,
  Award,
  ArrowUpRight,
  ArrowDownRight,
  Filter,
} from 'lucide-react';

interface DashboardViewProps {
  summary: FleetSummaryKPIs;
  trips: Trip[];
  drivers: Driver[];
  models: VehicleModel[];
  onSelectTrip: (trip: Trip) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  summary,
  trips,
  drivers,
  models,
  onSelectTrip,
}) => {
  const [rankingMetric, setRankingMetric] = useState<'efficiency' | 'dieselSaved' | 'trips'>('efficiency');

  // Dados reais para Gráfico: KM Carregado x Vazio
  const kmData = [
    { name: 'KM Carregado', value: summary.totalKmLoaded, color: '#10b981' },
    { name: 'KM Vazio', value: summary.totalKmEmpty, color: '#64748b' },
  ];

  // Dados reais para Gráfico: Média por Modelo cadastrado
  const modelAverages = models.map((m) => {
    const modelTrips = trips.filter((t) => t.vehicleModelId === m.id);
    const avg =
      modelTrips.length > 0
        ? Number(
            (
              modelTrips.reduce((acc, t) => acc + (t.realizedAverage || 0), 0) / modelTrips.length
            ).toFixed(3)
          )
        : m.metaCarregado100;
    return {
      name: m.brand,
      fullName: m.name,
      realizada: avg,
      meta100: Number(((m.metaCarregado100 + m.metaVazio100) / 2).toFixed(2)),
      meta95: Number(((m.metaCarregado95 + m.metaVazio95) / 2).toFixed(2)),
    };
  });

  // Dados reais para Gráfico: Eficiência dos Motoristas
  const driverPerformanceData = [...drivers]
    .sort((a, b) => b.efficiencyIndex - a.efficiencyIndex)
    .slice(0, 8)
    .map((d) => ({
      name: d.name.split(' ')[0],
      fullName: d.name,
      eficiencia: d.efficiencyIndex,
      media: d.averageKmPerLiter,
      economiaLitros: d.totalDieselSavedLiters,
    }));

  // Histórico de viagens reais para evolução
  const realTripsTimeline = trips
    .filter((t) => t.realizedAverage > 0)
    .slice(-10)
    .map((t, idx) => ({
      indice: `V-${idx + 1}`,
      placa: t.vehiclePlate,
      mediaRealizada: t.realizedAverage,
      metaEsperada: t.expectedAverage,
      eficiencia: t.efficiencyResult100,
    }));

  // Ranking ordenado
  const sortedDrivers = [...drivers].sort((a, b) => {
    if (rankingMetric === 'dieselSaved') return b.totalDieselSavedLiters - a.totalDieselSavedLiters;
    if (rankingMetric === 'trips') return b.tripsCount - a.tripsCount;
    return b.efficiencyIndex - a.efficiencyIndex;
  });

  return (
    <div className="space-y-6">
      {/* Top Banner de Desempenho em Tons Claros */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-black text-slate-900 tracking-tight">Painel Operacional de Eficiência</h2>
            <span className="text-xs bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold px-2 py-0.5 rounded-full">
              AJ - MÉDIA
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Métricas calculadas por telemetria e quilometragem carregada/vazia.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="bg-emerald-50/70 px-4 py-2.5 rounded-xl border border-emerald-200 text-right">
            <span className="text-[10px] text-emerald-800 uppercase tracking-wider font-bold block">Economia Líquida de Diesel</span>
            <span className="text-base sm:text-lg font-black text-emerald-700 flex items-center justify-end gap-1">
              R$ {summary.netDieselSavedValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>

          <div className="bg-sky-50/70 px-4 py-2.5 rounded-xl border border-sky-200 text-right">
            <span className="text-[10px] text-sky-800 uppercase tracking-wider font-bold block">Eficiência Geral 100%</span>
            <span className="text-base sm:text-lg font-black text-sky-700">
              {summary.overallEfficiency100.toFixed(1)}%
            </span>
          </div>
        </div>
      </div>

      {/* Grid de Cards Principais (Média da Frota removida como solicitado) */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {/* Card 1: KM Total */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-xs font-medium text-slate-500 block">KM Total Rodado</span>
          <span className="text-xl font-bold text-slate-900 mt-1 block">
            {summary.totalKm.toLocaleString('pt-BR')} km
          </span>
          <div className="flex items-center justify-between text-[11px] text-slate-500 mt-2 pt-2 border-t border-slate-100">
            <span>Carregado: {summary.totalKmLoaded.toLocaleString('pt-BR')}</span>
            <span>Vazio: {summary.totalKmEmpty.toLocaleString('pt-BR')}</span>
          </div>
        </div>

        {/* Card 2: Proporção Carregado / Vazio */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-xs font-medium text-slate-500 block">% Carregado vs Vazio</span>
          <div className="flex items-baseline gap-1 mt-1">
            <span className="text-xl font-bold text-emerald-700">{summary.pctLoaded}%</span>
            <span className="text-xs text-slate-500">/ {summary.pctEmpty}% vazio</span>
          </div>
          <div className="w-full bg-slate-200 h-1.5 rounded-full mt-3 overflow-hidden flex">
            <div className="bg-emerald-500 h-full" style={{ width: `${summary.pctLoaded}%` }}></div>
            <div className="bg-slate-400 h-full" style={{ width: `${summary.pctEmpty}%` }}></div>
          </div>
        </div>

        {/* Card 3: Diesel Consumido */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-xs font-medium text-slate-500 block">Consumo de Diesel</span>
          <span className="text-xl font-bold text-slate-900 mt-1 block">
            {summary.totalLitersConsumed.toLocaleString('pt-BR')} L
          </span>
          <span className="text-[11px] text-slate-500 mt-2 block">
            Abastecido: {summary.totalLitersRefueled.toLocaleString('pt-BR')} L
          </span>
        </div>

        {/* Card 4: Total de Viagens Operadas (SUBSTITUI MÉDIA DE FROTA CONFORME PEDIDO) */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-xs font-medium text-slate-500 block">Viagens Operadas</span>
          <div className="flex items-baseline gap-1 mt-1">
            <span className="text-xl font-bold text-slate-900">{trips.length}</span>
            <span className="text-xs text-slate-500">registros</span>
          </div>
          <span className="text-[11px] text-emerald-600 font-medium mt-2 flex items-center gap-1">
            <CheckCircle2 className="h-3 w-3" />
            {trips.filter((t) => t.status === 'FINALIZADA').length} concluídas • {trips.filter((t) => t.status !== 'FINALIZADA' && t.status !== 'CANCELADA').length} ativas
          </span>
        </div>

        {/* Card 5: Litros Economizados */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-xs font-medium text-slate-500 block">Diesel Economizado</span>
          <span className={`text-xl font-bold mt-1 block ${summary.netDieselSavedLitres >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
            {summary.netDieselSavedLitres >= 0 ? `+${summary.netDieselSavedLitres.toLocaleString('pt-BR')}` : summary.netDieselSavedLitres.toLocaleString('pt-BR')} L
          </span>
          <span className="text-[11px] text-slate-500 mt-2 block">
            Bônus Motoristas: R$ {summary.driverTotalBonusValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </span>
        </div>
      </div>

      {/* Seção Gráfica */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Gráfico 1: Eficiência por Motoristas */}
        <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Eficiência Operacional por Motorista (%)</h3>
              <p className="text-xs text-slate-500">Comparativo contra a meta de 100% ponderada por modelo de caminhão</p>
            </div>
            <span className="text-xs font-medium bg-slate-100 text-slate-600 px-2.5 py-1 rounded-md">
              Meta 100% = Linha 100.0%
            </span>
          </div>
          {driverPerformanceData.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={driverPerformanceData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis domain={[80, 115]} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    formatter={(val: any) => [`${val}%`, 'Índice de Eficiência']}
                    labelFormatter={(label) => `Motorista: ${label}`}
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '8px', color: '#fff', fontSize: '12px' }}
                  />
                  <Bar dataKey="eficiencia" fill="#10b981" radius={[4, 4, 0, 0]}>
                    {driverPerformanceData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.eficiencia >= 100 ? '#10b981' : entry.eficiencia >= 95 ? '#3b82f6' : '#ef4444'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center text-slate-400 text-xs">
              Nenhum motorista com viagens finalizadas para exibição.
            </div>
          )}
          <div className="flex items-center justify-center gap-6 mt-3 text-xs text-slate-600">
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-emerald-500"></span> Eficiência ≥ 100% (Superou Meta)</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-blue-500"></span> Eficiência 95% - 99.9% (Faixa Aceitável)</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-rose-500"></span> Abaixo de 95% (Atenção / Desvio)</span>
          </div>
        </div>

        {/* Gráfico 2: Proporção KM Carregado x Vazio */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div>
            <h3 className="font-bold text-slate-900 text-sm">Fator de Deslocamento</h3>
            <p className="text-xs text-slate-500">Quilometragem Carregada vs Retorno Vazio</p>
          </div>
          {summary.totalKm > 0 ? (
            <div className="h-52 w-full my-2">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={kmData}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={80}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    <Cell fill="#10b981" />
                    <Cell fill="#94a3b8" />
                  </Pie>
                  <Tooltip
                    formatter={(val: any) => [`${Number(val).toLocaleString('pt-BR')} km`, 'Distância']}
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '8px', color: '#fff', fontSize: '12px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-52 flex flex-col items-center justify-center text-slate-400 text-xs text-center p-4">
              <span>Nenhum KM rodado registrado.</span>
              <span className="text-[11px] text-slate-400 mt-1">Os dados aparecerão quando viagens reais forem iniciadas.</span>
            </div>
          )}
          <div className="space-y-2 pt-2 border-t border-slate-100 text-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-slate-600">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500"></span>
                KM Carregado (Faturamento)
              </span>
              <span className="font-bold text-slate-900">{summary.pctLoaded}% ({summary.totalKmLoaded.toLocaleString('pt-BR')} km)</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-slate-600">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-400"></span>
                KM Vazio (Custo Operacional)
              </span>
              <span className="font-bold text-slate-900">{summary.pctEmpty}% ({summary.totalKmEmpty.toLocaleString('pt-BR')} km)</span>
            </div>
          </div>
        </div>
      </div>

      {/* Seção Gráfica 2: Médias por Modelo & Histórico Real */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Gráfico 3: Média por Modelo de Veículo */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Metas e Médias por Modelo de Caminhão (km/l)</h3>
              <p className="text-xs text-slate-500">Comparação das metas cadastradas por veículo</p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={modelAverages} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis domain={[1.0, 3.5]} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  formatter={(val: any) => [`${val} km/l`]}
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '8px', color: '#fff', fontSize: '12px' }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                <Bar dataKey="realizada" name="Média Realizada" fill="#0284c7" radius={[4, 4, 0, 0]} />
                <Bar dataKey="meta100" name="Meta 100% Padrão" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="meta95" name="Meta 95% Limite" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Gráfico 4: Amostragem das Últimas Viagens Reais */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Desempenho das Últimas Viagens (km/l)</h3>
              <p className="text-xs text-slate-500">Histórico real de consumo viagem a viagem</p>
            </div>
          </div>
          {realTripsTimeline.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={realTripsTimeline} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="indice" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis domain={[1.5, 3.0]} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    formatter={(val: any, name: any) => [`${val} km/l`, name]}
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '8px', color: '#fff', fontSize: '12px' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                  <Line type="monotone" dataKey="mediaRealizada" name="Média Real" stroke="#10b981" strokeWidth={2.5} dot={{ r: 4 }} />
                  <Line type="monotone" dataKey="metaEsperada" name="Meta Esperada" stroke="#64748b" strokeWidth={2} strokeDasharray="5 5" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center text-slate-400 text-xs">
              Nenhuma viagem com dados de hodômetro e abastecimento registrada ainda.
            </div>
          )}
        </div>
      </div>

      {/* Tabela de Ranking dos Condutores */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-slate-900 text-base">Classificação & Eficiência dos Motoristas</h3>
            <p className="text-xs text-slate-500">Desempenho individual ponderado contra as metas dos modelos conduzidos</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-medium">Ordenar por:</span>
            <select
              value={rankingMetric}
              onChange={(e) => setRankingMetric(e.target.value as any)}
              className="bg-slate-50 border border-slate-200 text-xs rounded-lg px-3 py-1.5 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="efficiency">Índice de Eficiência (%)</option>
              <option value="dieselSaved">Economia de Diesel (Litros)</option>
              <option value="trips">Total de Viagens</option>
            </select>
          </div>
        </div>

        {/* Tabela do Ranking */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 px-3 font-semibold w-12 text-center">Pos.</th>
                <th className="py-2.5 px-3 font-semibold">Motorista</th>
                <th className="py-2.5 px-3 font-semibold">Matrícula</th>
                <th className="py-2.5 px-3 font-semibold text-center">Viagens</th>
                <th className="py-2.5 px-3 font-semibold text-right">Média Real</th>
                <th className="py-2.5 px-3 font-semibold text-right">Eficiência 100%</th>
                <th className="py-2.5 px-3 font-semibold text-right">Diesel Salvo / Perdido</th>
                <th className="py-2.5 px-3 font-semibold text-right">Valor Financeiro</th>
                <th className="py-2.5 px-3 font-semibold text-center">Classificação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {sortedDrivers.slice(0, 10).map((d, index) => {
                return (
                  <tr key={d.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-3 text-center font-bold">
                      {index === 0 && <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">1º</span>}
                      {index === 1 && <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-200 text-slate-700 text-xs font-bold">2º</span>}
                      {index === 2 && <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-600/20 text-amber-900 text-xs font-bold">3º</span>}
                      {index > 2 && <span className="text-slate-400">{index + 1}º</span>}
                    </td>
                    <td className="py-3 px-3 font-semibold text-slate-900">{d.name}</td>
                    <td className="py-3 px-3 text-slate-500 font-mono">{d.badgeNumber}</td>
                    <td className="py-3 px-3 text-center">{d.tripsCount}</td>
                    <td className="py-3 px-3 text-right font-medium">{d.averageKmPerLiter.toFixed(2)} km/l</td>
                    <td className="py-3 px-3 text-right">
                      <span className={`inline-block px-2 py-0.5 rounded font-bold ${
                        d.efficiencyIndex >= 100 ? 'bg-emerald-100 text-emerald-800' : d.efficiencyIndex >= 95 ? 'bg-blue-100 text-blue-800' : 'bg-rose-100 text-rose-800'
                      }`}>
                        {d.efficiencyIndex.toFixed(1)}%
                      </span>
                    </td>
                    <td className={`py-3 px-3 text-right font-medium ${d.totalDieselSavedLiters >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                      {d.totalDieselSavedLiters >= 0 ? `+${d.totalDieselSavedLiters.toLocaleString('pt-BR')} L` : `${d.totalDieselSavedLiters.toLocaleString('pt-BR')} L`}
                    </td>
                    <td className={`py-3 px-3 text-right font-bold ${d.totalDieselSavedValue >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                      {d.totalDieselSavedValue >= 0 ? `+R$ ${d.totalDieselSavedValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : `-R$ ${Math.abs(d.totalDieselSavedValue).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                        d.performanceGrade === 'A' ? 'bg-emerald-600 text-white' : d.performanceGrade === 'B' ? 'bg-blue-600 text-white' : d.performanceGrade === 'C' ? 'bg-amber-500 text-white' : 'bg-rose-600 text-white'
                      }`}>
                        Grau {d.performanceGrade}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {sortedDrivers.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    Nenhum motorista cadastrado para exibição do ranking.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
