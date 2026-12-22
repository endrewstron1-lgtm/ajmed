import React, { useState } from 'react';
import { Trip, VehicleModel, Vehicle, Driver } from '../types';
import {
  FileSpreadsheet,
  ArrowRightLeft,
  Upload,
  CheckCircle2,
  AlertTriangle,
  FileCheck,
  Calculator,
  RefreshCw,
  FileText,
  Send,
  ExternalLink,
} from 'lucide-react';
import { SighraReportImporter, TripCreatePayload } from './SighraReportImporter';

interface LegacyImportCompareViewProps {
  trips: Trip[];
  models: VehicleModel[];
  vehicles?: Vehicle[];
  drivers?: Driver[];
  onCreateTrip?: (tripData: TripCreatePayload) => Promise<Trip>;
  onGoToTrips?: () => void;
}

export const LegacyImportCompareView: React.FC<LegacyImportCompareViewProps> = ({
  trips,
  models,
  vehicles = [],
  drivers = [],
  onCreateTrip,
  onGoToTrips,
}) => {
  const [activeTab, setActiveTab] = useState<'sighra' | 'compare' | 'import'>('sighra');

  // Estados do Comparador
  const [selectedTripId, setSelectedTripId] = useState<string>(trips[0]?.id || '');
  const [manualLegacyAvg, setManualLegacyAvg] = useState<number>(2.10);
  const [manualLegacyEfficiency, setManualLegacyEfficiency] = useState<number>(100.5);

  const selectedTrip = trips.find((t) => t.id === selectedTripId) || trips[0];

  // Cálculos do Comparativo
  const diffAverage = selectedTrip ? Number((selectedTrip.realizedAverage - manualLegacyAvg).toFixed(3)) : 0;
  const diffEfficiency = selectedTrip ? Number((selectedTrip.efficiencyResult100 - manualLegacyEfficiency).toFixed(2)) : 0;

  // Estados da Importação Legada
  const [csvContent, setCsvContent] = useState<string>(
    `placa;motorista;modelo;km_carregado;km_vazio;diesel;media_planilha
ABC-1234;João Carlos Silva;Volvo FH 540;996;874;885;2.11
BRA-2E19;Antônio Marcos Ribeiro;Volvo FH 540;980;820;860;2.09
CAR-3040;Sebastião Ferreira;Scania R450;1100;900;1010;1.98
ABC-1234;João Carlos Silva;Volvo FH 540;996;874;885;2.11`
  );
  const [importResults, setImportResults] = useState<any | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [launchedCsvRows, setLaunchedCsvRows] = useState<Record<number, Trip>>({});
  const [launchingCsvRowId, setLaunchingCsvRowId] = useState<number | null>(null);
  const [isLaunchingAllCsv, setIsLaunchingAllCsv] = useState(false);
  const [csvLaunchError, setCsvLaunchError] = useState<string | null>(null);

  const handleProcessCsv = async () => {
    setIsProcessing(true);
    setCsvLaunchError(null);
    setLaunchedCsvRows({});
    try {
      const lines = csvContent.trim().split('\n');
      const rows = lines.slice(1).map((line) => {
        const parts = line.split(';');
        return {
          placa: parts[0]?.trim(),
          motorista: parts[1]?.trim(),
          modelo: parts[2]?.trim(),
          kmCarregado: Number(parts[3] || 0),
          kmVazio: Number(parts[4] || 0),
          diesel: Number(parts[5] || 0),
          mediaPlanilha: Number(parts[6] || 0),
        };
      });

      const res = await fetch('/api/import-legacy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows }),
      });
      const data = await res.json();
      setImportResults(data);
    } catch (err) {
      console.error('Erro na importação legada:', err);
    } finally {
      setIsProcessing(false);
    }
  };

  const launchCsvRowToTrips = async (row: any) => {
    if (!onCreateTrip || !row?.isValid) return null;
    setCsvLaunchError(null);
    setLaunchingCsvRowId(row.id);
    try {
      const rawPlate = String(row.raw.placa || '').trim().toUpperCase();
      const normPlate = rawPlate.replace(/[^A-Z0-9]/gi, '');
      const matchedVehicle = vehicles.find(
        (v) => v.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase() === normPlate
      );
      const rawDriver = String(row.raw.motorista || '').trim();
      const matchedDriver = drivers.find(
        (d) => d.name.trim().toUpperCase() === rawDriver.toUpperCase()
      );
      const rawModel = String(row.raw.modelo || '').trim();
      const normModel = rawModel.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const matchedModel =
        models.find(
          (m) =>
            m.name.toUpperCase().replace(/[^A-Z0-9]/g, '').includes(normModel) ||
            normModel.includes(m.name.toUpperCase().replace(/[^A-Z0-9]/g, ''))
        ) || (matchedVehicle ? models.find((m) => m.id === matchedVehicle.modelId) : undefined);

      const created = await onCreateTrip({
        vehicleId: matchedVehicle?.id || `VEH-${normPlate || 'CSV'}`,
        vehiclePlate: rawPlate,
        vehicleModelId: matchedModel?.id || matchedVehicle?.modelId,
        vehicleModelName: matchedModel?.name || rawModel,
        driverId: matchedDriver?.id || `DRV-CSV-${row.id}`,
        driverName: matchedDriver?.name || rawDriver,
        operationalRegion: 'MATO GROSSO',
        kmLoaded: Number(row.raw.kmCarregado || 0),
        kmEmpty: Number(row.raw.kmVazio || 0),
        litersConsumed: Number(row.raw.diesel || 0),
        litersRefueled: Number(row.raw.diesel || 0),
        sourceSystem: 'IMPORTADO',
        odometerSource: 'IMPORTADO',
        status: 'FINALIZADA',
        notes: `Importado de planilha CSV (Linha ${row.id} | Média planilha: ${row.raw.mediaPlanilha || '-'})`,
      });

      setLaunchedCsvRows((prev) => ({ ...prev, [row.id]: created }));
      return created;
    } catch (err: any) {
      setCsvLaunchError(err.message || `Erro ao lançar linha ${row.id}`);
      return null;
    } finally {
      setLaunchingCsvRowId(null);
    }
  };

  const handleLaunchAllValidCsv = async () => {
    if (!onCreateTrip || !importResults?.rows) return;
    setIsLaunchingAllCsv(true);
    setCsvLaunchError(null);
    try {
      const validRows = importResults.rows.filter(
        (r: any) => r.isValid && !launchedCsvRows[r.id]
      );
      for (const r of validRows) {
        await launchCsvRowToTrips(r);
      }
    } finally {
      setIsLaunchingAllCsv(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner com Seletor */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-6 w-6 text-emerald-600" />
            <h2 className="text-lg font-bold text-slate-900">Transição das Planilhas Legadas & Validação</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Ferramentas para auditar e demonstrar a superioridade e precisão do novo motor de cálculo em relação às planilhas manuais.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 bg-slate-100 p-1 rounded-lg text-xs font-semibold">
          <button
            onClick={() => setActiveTab('sighra')}
            className={`px-4 py-2 rounded-md transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'sighra' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="h-4 w-4 text-blue-600" />
            <span>Importar PDF / Excel SIGhRA</span>
          </button>
          <button
            onClick={() => setActiveTab('compare')}
            className={`px-4 py-2 rounded-md transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'compare' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ArrowRightLeft className="h-4 w-4 text-emerald-600" />
            <span>Validar Novo Cálculo (Lado a Lado)</span>
          </button>
          <button
            onClick={() => setActiveTab('import')}
            className={`px-4 py-2 rounded-md transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'import' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Upload className="h-4 w-4 text-sky-600" />
            <span>Importador CSV</span>
          </button>
        </div>
      </div>

      {/* VIEW: IMPORTADOR DE PDF DE MACROS & EXCEL DE POSIÇÕES SIGHRA */}
      {activeTab === 'sighra' && (
        <SighraReportImporter
          models={models}
          vehicles={vehicles}
          drivers={drivers}
          onCreateTrip={onCreateTrip}
          onGoToTrips={onGoToTrips}
        />
      )}

      {/* VIEW: COMPARADOR LADO A LADO (Seção 28) */}
      {activeTab === 'compare' && (
        <div className="space-y-6">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 pb-4 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Selecione uma Viagem Real para Comparação</h3>
                <p className="text-xs text-slate-500">Compare o cálculo exato do novo motor contra os valores informados na planilha antiga</p>
              </div>

              <select
                value={selectedTripId}
                onChange={(e) => setSelectedTripId(e.target.value)}
                className="bg-slate-50 border border-slate-200 text-xs rounded-lg px-3 py-2 text-slate-800 font-medium"
              >
                {trips.slice(0, 20).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.tripCode} | {t.vehiclePlate} ({t.originCity} → {t.destinationCity})
                  </option>
                ))}
              </select>
            </div>

            {selectedTrip && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Lado Esquerdo: Planilha Legada */}
                <div className="bg-slate-50 p-5 rounded-xl border border-slate-200 space-y-4 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <span className="font-bold text-slate-700 uppercase tracking-wider text-[11px]">Sistema Antigo (Planilha Manual)</span>
                    <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-600 text-[10px] font-bold">MÉTODO ARITMÉTICO</span>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-slate-500 mb-1">Média Informada na Planilha (km/l):</label>
                      <input
                        type="number"
                        step="0.001"
                        value={manualLegacyAvg}
                        onChange={(e) => setManualLegacyAvg(Number(e.target.value))}
                        className="w-full bg-white border border-slate-300 rounded-lg p-2 font-mono font-bold text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-500 mb-1">Eficiência Informada na Planilha (%):</label>
                      <input
                        type="number"
                        step="0.01"
                        value={manualLegacyEfficiency}
                        onChange={(e) => setManualLegacyEfficiency(Number(e.target.value))}
                        className="w-full bg-white border border-slate-300 rounded-lg p-2 font-mono font-bold text-slate-900"
                      />
                    </div>

                    <div className="bg-white p-3 rounded-lg border border-slate-200 space-y-1.5 text-slate-600">
                      <div className="flex justify-between">
                        <span>Origem dos Dados:</span>
                        <span className="font-medium text-slate-800">Digitação em célula Excel</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Ponderação Carregado/Vazio:</span>
                        <span className="text-amber-700 font-medium">Não ponderada (Média Simples)</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Auditoria de Fórmulas:</span>
                        <span className="text-rose-600 font-medium">Inexistente (Risco de quebra)</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Lado Direito: Novo Sistema */}
                <div className="bg-emerald-50/50 p-5 rounded-xl border border-emerald-200 space-y-4 text-xs">
                  <div className="flex items-center justify-between border-b border-emerald-200 pb-2">
                    <span className="font-bold text-emerald-950 uppercase tracking-wider text-[11px]">Novo Sistema (Centralizado & Auditável)</span>
                    <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">MÉTODO HARMÔNICO PONDERADO</span>
                  </div>

                  <div className="space-y-2 text-slate-700">
                    <div className="flex justify-between py-1 border-b border-emerald-100">
                      <span>Média Realizada (Auditada):</span>
                      <span className="font-mono font-bold text-slate-900 text-sm">{selectedTrip.realizedAverage.toFixed(3)} km/l</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-emerald-100">
                      <span>Meta Esperada Ponderada:</span>
                      <span className="font-mono font-bold text-slate-900 text-sm">{selectedTrip.expectedAverage.toFixed(3)} km/l</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-emerald-100">
                      <span>Eficiência Oficial 100%:</span>
                      <span className="font-mono font-bold text-emerald-700 text-sm">{selectedTrip.efficiencyResult100.toFixed(1)}%</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-emerald-100">
                      <span>Economia Líquida de Diesel:</span>
                      <span className="font-mono font-bold text-emerald-700">{selectedTrip.dieselSavedLitres} L (R$ {selectedTrip.dieselSavedValue.toFixed(2)})</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-emerald-100">
                      <span>Bônus do Condutor:</span>
                      <span className="font-mono font-bold text-slate-900">R$ {selectedTrip.driverValueBonus?.toFixed(2) || '0.00'}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Box de Análise Técnica da Diferença */}
            <div className="mt-6 bg-slate-900 text-white p-5 rounded-xl border border-slate-800 text-xs">
              <h4 className="font-bold text-emerald-400 text-sm mb-2 flex items-center gap-2">
                <Calculator className="h-4 w-4" />
                Parecer de Auditoria da Transição de Fórmula
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                <div>
                  <span className="text-slate-400 block mb-1">Diferenças Detectadas:</span>
                  <div className="space-y-1 font-mono">
                    <div className="flex justify-between text-slate-300">
                      <span>Variação de Média:</span>
                      <span className={diffAverage >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                        {diffAverage >= 0 ? `+${diffAverage}` : diffAverage} km/l
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-300">
                      <span>Variação de Eficiência:</span>
                      <span className={diffEfficiency >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                        {diffEfficiency >= 0 ? `+${diffEfficiency}%` : `${diffEfficiency}%`}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="text-slate-300 leading-relaxed text-[11px] border-l border-slate-800 pl-4">
                  <p>
                    <strong>Por que ocorrem variações?</strong> A fórmula manual tradicional em Excel usava divisões simples
                    que distorciam viagens com retornos vazios longos. O novo sistema utiliza ponderação harmônica de consumo
                    exato de quilômetros vazios ({selectedTrip?.kmEmpty} km) e carregados ({selectedTrip?.kmLoaded} km),
                    assegurando justiça para a transportadora e para o motorista.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW: IMPORTADOR COM VALIDAÇÃO (Seção 27) */}
      {activeTab === 'import' && (
        <div className="space-y-6">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4 text-xs">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Importador Estruturado de Dados de Planilhas</h3>
              <p className="text-slate-500 mt-0.5">
                Cole o conteúdo em formato CSV com separador ponto e vírgula (;) para validação automática de duplicidades e inconsistências antes de gravar.
              </p>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Conteúdo CSV / Dados da Planilha:</label>
              <textarea
                rows={6}
                value={csvContent}
                onChange={(e) => setCsvContent(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg p-3 font-mono text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex justify-end">
              <button
                onClick={handleProcessCsv}
                disabled={isProcessing}
                className="px-5 py-2.5 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700 transition-colors flex items-center gap-2 shadow-xs disabled:opacity-50"
              >
                <FileCheck className="h-4 w-4" />
                <span>{isProcessing ? 'Validando Planilha...' : 'Validar Linhas da Planilha'}</span>
              </button>
            </div>

            {/* Resultado da Validação Pré-Importação */}
            {importResults && (
              <div className="mt-6 space-y-4 pt-4 border-t border-slate-200">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="grid grid-cols-3 gap-3 flex-1">
                    <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                      <span className="text-slate-500 block">Total de Linhas</span>
                      <span className="text-lg font-bold text-slate-900">{importResults.totalReceived}</span>
                    </div>
                    <div className="bg-emerald-50 p-3 rounded-lg border border-emerald-200">
                      <span className="text-emerald-800 block">Linhas Válidas</span>
                      <span className="text-lg font-bold text-emerald-800">{importResults.validCount}</span>
                    </div>
                    <div className="bg-rose-50 p-3 rounded-lg border border-rose-200">
                      <span className="text-rose-800 block">Erros / Duplicidades</span>
                      <span className="text-lg font-bold text-rose-800">{importResults.errorCount}</span>
                    </div>
                  </div>

                  {onCreateTrip && importResults.validCount > 0 && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleLaunchAllValidCsv}
                        disabled={isLaunchingAllCsv}
                        className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-2 shadow-xs disabled:opacity-50 cursor-pointer"
                      >
                        <Send className="h-4 w-4" />
                        <span>
                          {isLaunchingAllCsv
                            ? 'Lançando Válidas...'
                            : 'Lançar Válidas em Viagens & Operação'}
                        </span>
                      </button>
                      {Object.keys(launchedCsvRows).length > 0 && onGoToTrips && (
                        <button
                          type="button"
                          onClick={onGoToTrips}
                          className="px-3.5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>Abrir Viagens & Operação</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {csvLaunchError && (
                  <div className="bg-rose-50 border border-rose-200 text-rose-800 px-3 py-2 rounded-lg text-xs flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                    <span>{csvLaunchError}</span>
                  </div>
                )}

                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50 text-slate-500 border-b border-slate-200">
                        <th className="p-2.5">Linha</th>
                        <th className="p-2.5">Placa</th>
                        <th className="p-2.5">Motorista</th>
                        <th className="p-2.5">KM Carregado / Vazio</th>
                        <th className="p-2.5">Diesel</th>
                        <th className="p-2.5 text-center">Status</th>
                        <th className="p-2.5">Inconsistências Identificadas</th>
                        {onCreateTrip && <th className="p-2.5 text-right">Ação</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {importResults.rows?.map((row: any) => {
                        const launched = launchedCsvRows[row.id];
                        return (
                          <tr key={row.id} className={row.isValid ? 'hover:bg-slate-50' : 'bg-rose-50/40'}>
                            <td className="p-2.5 font-mono text-slate-500">{row.id}</td>
                            <td className="p-2.5 font-bold text-slate-900">{row.raw.placa}</td>
                            <td className="p-2.5 text-slate-800">{row.raw.motorista}</td>
                            <td className="p-2.5 font-mono text-slate-700">{row.raw.kmCarregado} / {row.raw.kmVazio} km</td>
                            <td className="p-2.5 font-mono text-slate-700">{row.raw.diesel} L</td>
                            <td className="p-2.5 text-center">
                              {row.isValid ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                  Válida
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                                  Inválida
                                </span>
                              )}
                            </td>
                            <td className="p-2.5 text-rose-700 font-medium text-[11px]">
                              {row.issues?.join(', ') || 'Nenhum erro encontrado.'}
                            </td>
                            {onCreateTrip && (
                              <td className="p-2.5 text-right whitespace-nowrap">
                                {launched ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    {launched.tripCode}
                                  </span>
                                ) : row.isValid ? (
                                  <button
                                    type="button"
                                    onClick={() => launchCsvRowToTrips(row)}
                                    disabled={launchingCsvRowId === row.id || isLaunchingAllCsv}
                                    className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                  >
                                    <Send className="h-3 w-3" />
                                    <span>{launchingCsvRowId === row.id ? 'Lançando...' : 'Lançar Viagem'}</span>
                                  </button>
                                ) : (
                                  <span className="text-[11px] text-slate-400">—</span>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
