import React, { useState, useEffect } from 'react';
import { VehicleModel, Vehicle, Driver, Trip } from '../types';
import {
  FileText,
  FileSpreadsheet,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Info,
  Calculator,
  Truck,
  Fuel,
  RefreshCw,
  ArrowRightLeft,
  Sparkles,
  Scale,
  Send,
  ExternalLink,
} from 'lucide-react';

interface ParsedTripLeg {
  id: string;
  legNumber: number;
  startTime: string;
  endTime: string;
  origin: string;
  destination: string;
  odometerStart: number;
  odometerEnd: number;
  km: number;
  status: 'CARREGADO' | 'VAZIO';
  login: string;
  closedByEndMacro: boolean;
  notes?: string;
}

interface SighraMacrosParseResult {
  header: {
    client: string;
    plate: string;
    fleet: string;
    period: string;
    totalPages: number;
  };
  summary: {
    totalEvents: number;
    validEvents: number;
    echoDuplicatesIgnored: number;
    initialOdometer: number;
    finalOdometer: number;
    totalKmFullPeriod: number;
    kmLoadedRaw: number;
    kmEmptyRaw: number;
    loadFactorRaw: number;
    closedTripCutoffDate: string | null;
    closedTripCutoffOdometer: number | null;
    closedPeriodTotalKm: number | null;
    openTailKm: number;
    loginsFound: string[];
  };
  anomalies: Array<{
    severity: 'ALTA' | 'MEDIA' | 'INFO';
    date: string;
    title: string;
    description: string;
  }>;
  legs: ParsedTripLeg[];
}

interface SighraPositionsParseResult {
  fileName: string;
  sheetName: string;
  totalRows: number;
  detectedColumns: string[];
  hasCanFuelColumn: boolean;
  summary: {
    periodStart: string | null;
    periodEnd: string | null;
    initialOdometer: number;
    finalOdometer: number;
    totalKm: number;
    maxSpeed: number;
    avgMovingSpeed: number;
    movingPointsCount: number;
    idleEngineOnCount: number;
    detectedFuelLiters: number | null;
    detectedArlaLiters: number | null;
  };
  dailyCheckpoints: Array<{
    date: string;
    minOdometer: number;
    maxOdometer: number;
    kmDay: number;
    maxSpeed: number;
    firstLocation: string;
    lastLocation: string;
  }>;
}

export type TripCreatePayload = Partial<Trip> & {
  customMetaCarregado100?: number;
  customMetaVazio100?: number;
};

interface SighraReportImporterProps {
  models: VehicleModel[];
  vehicles?: Vehicle[];
  drivers?: Driver[];
  onCreateTrip?: (tripData: TripCreatePayload) => Promise<Trip>;
  onGoToTrips?: () => void;
}

export const SighraReportImporter: React.FC<SighraReportImporterProps> = ({
  models,
  vehicles = [],
  drivers = [],
  onCreateTrip,
  onGoToTrips,
}) => {
  const [macrosData, setMacrosData] = useState<SighraMacrosParseResult | null>(null);
  const [editableLegs, setEditableLegs] = useState<ParsedTripLeg[]>([]);
  const [positionsData, setPositionsData] = useState<SighraPositionsParseResult | null>(null);

  const [isLoadingPdf, setIsLoadingPdf] = useState(false);
  const [isLoadingExcel, setIsLoadingExcel] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Parâmetros de cálculo
  const defaultScania540 =
    models.find((m) => m.name.toUpperCase().includes('R540')) ||
    models.find((m) => m.name.toUpperCase().includes('R 540')) ||
    models[0];

  const [selectedModelId, setSelectedModelId] = useState<string>(defaultScania540?.id || '');
  const [operationalRegion, setOperationalRegion] = useState<string>('SFC X MONTES CLAROS');
  const [metaCarregadoInput, setMetaCarregadoInput] = useState<number>(1.6);
  const [metaVazioInput, setMetaVazioInput] = useState<number>(3.1);
  const [kmLoadedInput, setKmLoadedInput] = useState<number>(1567);
  const [kmEmptyInput, setKmEmptyInput] = useState<number>(2929);
  const [dieselLiters, setDieselLiters] = useState<string>('2215');
  const [arlaLiters, setArlaLiters] = useState<string>('97.72');
  const [calcResult, setCalcResult] = useState<any | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);

  // Dados para lançamento direto em Viagens & Operação
  const [tripPlate, setTripPlate] = useState<string>('SCG-0E66');
  const [tripDriverName, setTripDriverName] = useState<string>('EDINALDO GALENO');
  const [tripOriginCity, setTripOriginCity] = useState<string>('São Francisco do Conde');
  const [tripOriginState, setTripOriginState] = useState<string>('BA');
  const [tripDestCity, setTripDestCity] = useState<string>('Montes Claros');
  const [tripDestState, setTripDestState] = useState<string>('MG');
  const [tripInitialOdo, setTripInitialOdo] = useState<string>('');
  const [tripFinalOdo, setTripFinalOdo] = useState<string>('');
  const [isLaunchingTrip, setIsLaunchingTrip] = useState<boolean>(false);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [launchedTrip, setLaunchedTrip] = useState<Trip | null>(null);

  const selectedModel = models.find((m) => m.id === selectedModelId) || models[0];
  const availableRegions = selectedModel?.regionalTargets ? Object.keys(selectedModel.regionalTargets) : [];

  // Atualiza metas ao trocar modelo ou região
  useEffect(() => {
    if (!selectedModel) return;
    if (operationalRegion && selectedModel.regionalTargets?.[operationalRegion]) {
      setMetaCarregadoInput(selectedModel.regionalTargets[operationalRegion].loaded);
      setMetaVazioInput(selectedModel.regionalTargets[operationalRegion].empty);
    } else {
      setMetaCarregadoInput(selectedModel.metaCarregado100);
      setMetaVazioInput(selectedModel.metaVazio100);
    }
  }, [selectedModelId, operationalRegion]);

  // Recalcula KMs a partir das pernas editáveis quando carregado um PDF
  const syncKmFromLegs = (legsList: ParsedTripLeg[]) => {
    const loaded = Number(legsList.filter((l) => l.status === 'CARREGADO').reduce((s, l) => s + l.km, 0).toFixed(2));
    const empty = Number(legsList.filter((l) => l.status === 'VAZIO').reduce((s, l) => s + l.km, 0).toFixed(2));
    setKmLoadedInput(loaded);
    setKmEmptyInput(empty);
  };

  const handleToggleLegStatus = (legId: string) => {
    const updated = editableLegs.map((l) =>
      l.id === legId ? { ...l, status: l.status === 'CARREGADO' ? ('VAZIO' as const) : ('CARREGADO' as const) } : l
    );
    setEditableLegs(updated);
    syncKmFromLegs(updated);
  };

  const applyMacrosMetadataToLaunchForm = (data: SighraMacrosParseResult) => {
    if (data.header?.plate) {
      setTripPlate(data.header.plate);
      const normPlate = data.header.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase();
      const matchedVehicle = vehicles.find(
        (v) => v.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase() === normPlate
      );
      if (matchedVehicle?.currentDriverName) {
        setTripDriverName(matchedVehicle.currentDriverName);
      }
      if (matchedVehicle?.modelId) {
        setSelectedModelId(matchedVehicle.modelId);
      }
    }
    if (data.summary?.initialOdometer) {
      setTripInitialOdo(String(Math.round(data.summary.initialOdometer)));
    }
    if (data.summary?.finalOdometer) {
      setTripFinalOdo(String(Math.round(data.summary.finalOdometer)));
    }
    if (data.legs && data.legs.length > 0) {
      const firstLoc = data.legs[0].origin || '';
      const lastLoc = data.legs[data.legs.length - 1].destination || '';
      const parseLoc = (raw: string) => {
        const match = raw.match(/^(.+?)\s*[-/]\s*([A-Z]{2})\b/i);
        if (match) return { city: match[1].trim(), state: match[2].toUpperCase() };
        return { city: raw.trim(), state: '' };
      };
      const orig = parseLoc(firstLoc);
      const dest = parseLoc(lastLoc);
      if (orig.city) setTripOriginCity(orig.city);
      if (orig.state) setTripOriginState(orig.state);
      if (dest.city) setTripDestCity(dest.city);
      if (dest.state) setTripDestState(dest.state);
    }
  };

  const handleUploadMacrosPdf = async (file: File) => {
    setErrorMsg(null);
    setLaunchedTrip(null);
    setIsLoadingPdf(true);
    try {
      const arrayBuf = await file.arrayBuffer();
      const res = await fetch('/api/import/sighra-macros-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: arrayBuf,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao ler PDF de Macros.');
      setMacrosData(data);
      setEditableLegs(data.legs || []);
      syncKmFromLegs(data.legs || []);
      applyMacrosMetadataToLaunchForm(data);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setIsLoadingPdf(false);
    }
  };

  const handleLoadSamplePdf = async () => {
    setErrorMsg(null);
    setLaunchedTrip(null);
    setIsLoadingPdf(true);
    try {
      const res = await fetch('/api/import/sighra-sample-pdf');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar PDF de exemplo.');
      setMacrosData(data);
      setEditableLegs(data.legs || []);
      syncKmFromLegs(data.legs || []);
      applyMacrosMetadataToLaunchForm(data);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setIsLoadingPdf(false);
    }
  };

  const handleUploadPositionsExcel = async (file: File) => {
    setErrorMsg(null);
    setLaunchedTrip(null);
    setIsLoadingExcel(true);
    try {
      const arrayBuf = await file.arrayBuffer();
      const res = await fetch('/api/import/sighra-positions-excel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'x-file-name': encodeURIComponent(file.name),
        },
        body: arrayBuf,
      });
      const data: SighraPositionsParseResult = await res.json();
      if (!res.ok) throw new Error((data as any).error || 'Erro ao ler Excel de Posições.');
      setPositionsData(data);
      if (data.summary.detectedFuelLiters && data.summary.detectedFuelLiters > 0) {
        setDieselLiters(String(data.summary.detectedFuelLiters));
      }
      if (data.summary.detectedArlaLiters && data.summary.detectedArlaLiters > 0) {
        setArlaLiters(String(data.summary.detectedArlaLiters));
      }
      if (!tripInitialOdo && data.summary.initialOdometer > 0) {
        setTripInitialOdo(String(Math.round(data.summary.initialOdometer)));
      }
      if (!tripFinalOdo && data.summary.finalOdometer > 0) {
        setTripFinalOdo(String(Math.round(data.summary.finalOdometer)));
      }
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setIsLoadingExcel(false);
    }
  };

  const runEfficiencyCalculation = async () => {
    setIsCalculating(true);
    try {
      const res = await fetch('/api/import/sighra-calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kmLoaded: kmLoadedInput,
          kmEmpty: kmEmptyInput,
          litersConsumed: Number(dieselLiters || 0),
          arlaConsumed: Number(arlaLiters || 0),
          modelId: selectedModelId,
          operationalRegion,
          customMetaCarregado100: metaCarregadoInput,
          customMetaVazio100: metaVazioInput,
        }),
      });
      const data = await res.json();
      if (res.ok) setCalcResult(data);
    } catch (err) {
      console.error('Erro ao calcular:', err);
    } finally {
      setIsCalculating(false);
    }
  };

  useEffect(() => {
    runEfficiencyCalculation();
  }, [kmLoadedInput, kmEmptyInput, dieselLiters, arlaLiters, selectedModelId, operationalRegion, metaCarregadoInput, metaVazioInput]);

  const kmTotalInput = Number((Number(kmLoadedInput || 0) + Number(kmEmptyInput || 0)).toFixed(2));
  const loadFactorPct = kmTotalInput > 0 ? ((Number(kmLoadedInput || 0) / kmTotalInput) * 100).toFixed(3) : '0.000';

  const handleLaunchTripToOperations = async () => {
    if (!onCreateTrip) return;
    setLaunchError(null);
    setLaunchedTrip(null);

    if (kmTotalInput <= 0) {
      setLaunchError('Informe KM Carregado ou KM Vazio maior que zero para lançar a viagem.');
      return;
    }
    if (!tripPlate.trim() || !tripDriverName.trim()) {
      setLaunchError('Informe a Placa do veículo e o Nome do motorista.');
      return;
    }

    setIsLaunchingTrip(true);
    try {
      const normPlate = tripPlate.replace(/[^A-Z0-9]/gi, '').toUpperCase();
      const matchedVehicle = vehicles.find(
        (v) => v.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase() === normPlate
      );
      const normDriver = tripDriverName.trim().toUpperCase();
      const matchedDriver = drivers.find((d) => d.name.trim().toUpperCase() === normDriver);

      const initialOdoNum = Number(tripInitialOdo) > 0 ? Number(tripInitialOdo) : 120000;
      const finalOdoNum =
        Number(tripFinalOdo) > 0 ? Number(tripFinalOdo) : Math.round(initialOdoNum + kmTotalInput);
      const dieselNum = Math.max(0, Number(dieselLiters || 0));
      const arlaNum = Math.max(0, Number(arlaLiters || 0));

      const created = await onCreateTrip({
        vehicleId: matchedVehicle?.id || `VEH-${normPlate || 'IMP'}`,
        vehiclePlate: tripPlate.trim().toUpperCase(),
        vehicleModelId: selectedModel?.id || matchedVehicle?.modelId,
        vehicleModelName: selectedModel?.name || matchedVehicle?.modelName,
        driverId: matchedDriver?.id || `DRV-${normDriver.replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'IMP'}`,
        driverName: matchedDriver?.name || tripDriverName.trim().toUpperCase(),
        operationalRegion: operationalRegion || 'SFC X MONTES CLAROS',
        originCity: tripOriginCity.trim() || 'São Francisco do Conde',
        originState: tripOriginState.trim().toUpperCase() || 'BA',
        destinationCity: tripDestCity.trim() || 'Montes Claros',
        destinationState: tripDestState.trim().toUpperCase() || 'MG',
        initialOdometer: initialOdoNum,
        finalOdometer: finalOdoNum,
        kmLoaded: Number(kmLoadedInput || 0),
        kmEmpty: Number(kmEmptyInput || 0),
        litersConsumed: dieselNum,
        litersRefueled: dieselNum,
        arlaConsumed: arlaNum,
        customMetaCarregado100: metaCarregadoInput,
        customMetaVazio100: metaVazioInput,
        sourceSystem: 'IMPORTADO',
        odometerSource: macrosData ? 'TELEMETRIA' : 'IMPORTADO',
        status: 'FINALIZADA',
        notes: macrosData
          ? `Importado de SIGhRA (${macrosData.header.plate} • Frota ${macrosData.header.fleet} • ${macrosData.header.period}) | Meta Carg ${metaCarregadoInput} / Vaz ${metaVazioInput}`
          : `Lançado via Importador de Planilhas | Meta Carg ${metaCarregadoInput} / Vaz ${metaVazioInput}`,
      });

      setLaunchedTrip(created);
    } catch (err: any) {
      setLaunchError(err.message || 'Não foi possível lançar a viagem em Viagens & Operação.');
    } finally {
      setIsLaunchingTrip(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho Explicativo */}
      <div className="bg-slate-900 text-white rounded-2xl p-5 border border-slate-800 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold">
                Leitor Nativo SIGhRA (Monitor v1.8.6.1)
              </span>
              <span className="text-xs text-slate-400">PDF de Macros + Excel de Posições (823+ págs)</span>
            </div>
            <h3 className="text-lg font-black text-white">
              Importador & Auditoria de Relatórios Reais do SIGhRA
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Extrai automaticamente placa, hodômetros, pernas carregado/vazio, anomalias de digitação do motorista e cruza com o Excel de posições e abastecimentos.
            </p>
          </div>

          <button
            onClick={handleLoadSamplePdf}
            disabled={isLoadingPdf}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all shadow-sm cursor-pointer disabled:opacity-50 shrink-0"
          >
            <Sparkles className="h-4 w-4" />
            <span>{isLoadingPdf ? 'Lendo 24 páginas...' : 'Testar com PDF Real SCG-0E66 (24 págs)'}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-xl text-xs flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Área de Upload Duplo */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Upload 1: PDF de Macros */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">1. Histórico de Macros (PDF)</h4>
                <p className="text-[11px] text-slate-500">Relatório Monitor SIGhRA com eventos e hodômetros</p>
              </div>
            </div>
            {macrosData && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                {macrosData.header.totalPages} págs lidas
              </span>
            )}
          </div>

          <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-blue-400 bg-slate-50/70 hover:bg-blue-50/30 rounded-xl p-4 cursor-pointer transition-colors text-center">
            <Upload className="h-5 w-5 text-slate-400 mb-1.5" />
            <span className="text-xs font-semibold text-slate-700">
              {isLoadingPdf ? 'Processando páginas do PDF...' : 'Clique para selecionar o PDF de Macros'}
            </span>
            <span className="text-[11px] text-slate-400 mt-0.5">Formato .pdf exportado do Monitor SIGhRA</span>
            <input
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleUploadMacrosPdf(file);
              }}
            />
          </label>
        </div>

        {/* Upload 2: Excel de Posições */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">2. Histórico de Posições (Excel / CSV)</h4>
                <p className="text-[11px] text-slate-500">Suporta planilhas gigantes (ex: 823 páginas exportadas)</p>
              </div>
            </div>
            {positionsData && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                {positionsData.totalRows.toLocaleString('pt-BR')} linhas
              </span>
            )}
          </div>

          <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-emerald-400 bg-slate-50/70 hover:bg-emerald-50/30 rounded-xl p-4 cursor-pointer transition-colors text-center">
            <Upload className="h-5 w-5 text-slate-400 mb-1.5" />
            <span className="text-xs font-semibold text-slate-700">
              {isLoadingExcel ? 'Lendo planilha de posições...' : 'Clique para enviar o Excel (.xlsx / .xls / .csv)'}
            </span>
            <span className="text-[11px] text-slate-400 mt-0.5">Valida hodômetro diário, marcha lenta e leitura CAN se houver</span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleUploadPositionsExcel(file);
              }}
            />
          </label>
        </div>
      </div>

      {/* Resumo do PDF de Macros Lido */}
      {macrosData && (
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">
                Cabeçalho Extraído do PDF SIGhRA
              </span>
              <h4 className="text-base font-black text-slate-900">
                Placa {macrosData.header.plate} • Frota {macrosData.header.fleet}
              </h4>
              <p className="text-xs text-slate-500">
                {macrosData.header.client} • Período: <strong>{macrosData.header.period}</strong>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-mono font-semibold">
                {macrosData.summary.validEvents} macros válidas ({macrosData.summary.echoDuplicatesIgnored} ecos filtrados)
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-800 font-mono font-semibold border border-blue-200">
                Logins: {macrosData.summary.loginsFound.join(' → ')}
              </span>
            </div>
          </div>

          {/* KPIs do Hodômetro */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
              <span className="text-slate-500 block text-[11px]">Hodômetro Inicial → Final</span>
              <span className="font-mono font-bold text-slate-900 text-sm">
                {macrosData.summary.initialOdometer.toLocaleString('pt-BR')} → {macrosData.summary.finalOdometer.toLocaleString('pt-BR')}
              </span>
            </div>
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
              <span className="text-slate-500 block text-[11px]">KM Total do Mês (01/10 a 30/10)</span>
              <span className="font-mono font-black text-slate-950 text-base">
                {macrosData.summary.totalKmFullPeriod.toLocaleString('pt-BR')} km
              </span>
            </div>
            <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200">
              <span className="text-emerald-800 block text-[11px]">Até Término de Viagem ({macrosData.summary.closedTripCutoffDate?.slice(0, 10) || '-'})</span>
              <span className="font-mono font-black text-emerald-900 text-base">
                {macrosData.summary.closedPeriodTotalKm?.toLocaleString('pt-BR') || '-'} km
              </span>
            </div>
            <div className="bg-amber-50 p-3 rounded-xl border border-amber-200">
              <span className="text-amber-800 block text-[11px]">Viagem em Aberto no Fim do Mês</span>
              <span className="font-mono font-black text-amber-900 text-base">
                +{macrosData.summary.openTailKm.toLocaleString('pt-BR')} km
              </span>
            </div>
          </div>

          {/* Anomalias Detectadas no PDF */}
          {macrosData.anomalies.length > 0 && (
            <div className="space-y-2">
              <h5 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Auditoria Automática das Macros ({macrosData.anomalies.length} achados)
              </h5>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {macrosData.anomalies.map((anom, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                      anom.severity === 'ALTA'
                        ? 'bg-rose-50 border-rose-200 text-rose-900'
                        : anom.severity === 'MEDIA'
                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                        : 'bg-sky-50 border-sky-200 text-sky-900'
                    }`}
                  >
                    {anom.severity === 'INFO' ? (
                      <Info className="h-4 w-4 shrink-0 mt-0.5 text-sky-600" />
                    ) : (
                      <AlertTriangle
                        className={`h-4 w-4 shrink-0 mt-0.5 ${
                          anom.severity === 'ALTA' ? 'text-rose-600' : 'text-amber-600'
                        }`}
                      />
                    )}
                    <div>
                      <div className="font-bold flex items-center gap-2">
                        <span>{anom.title}</span>
                        <span className="text-[10px] font-mono opacity-75">{anom.date}</span>
                      </div>
                      <p className="text-[11px] mt-0.5 opacity-90">{anom.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tabela de Pernas Extraídas (Editáveis caso motorista tenha clicado errado) */}
          <div className="space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h5 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Trechos Extraídos das Macros (Clique em Carregado/Vazio para corrigir erro de digitação)
              </h5>
              <button
                onClick={() => syncKmFromLegs(editableLegs)}
                className="text-[11px] font-semibold text-blue-700 hover:text-blue-900 underline cursor-pointer self-start"
              >
                Recarregar KMs das pernas abaixo
              </button>
            </div>
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <th className="p-2.5">#</th>
                    <th className="p-2.5">Período</th>
                    <th className="p-2.5">Origem → Destino</th>
                    <th className="p-2.5 text-right">Hodômetro</th>
                    <th className="p-2.5 text-right">Distância</th>
                    <th className="p-2.5 text-center">Situação (Corrigível)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {editableLegs.map((leg) => (
                    <tr key={leg.id} className="hover:bg-slate-50/70">
                      <td className="p-2.5 font-mono text-slate-500">
                        {leg.legNumber}
                        <span className="block text-[10px] text-slate-400">ID {leg.login}</span>
                      </td>
                      <td className="p-2.5 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        <div>{leg.startTime}</div>
                        <div className="text-slate-400">até {leg.endTime}</div>
                      </td>
                      <td className="p-2.5 text-slate-800">
                        <div className="font-semibold">{leg.origin}</div>
                        <div className="text-slate-500 text-[11px]">→ {leg.destination}</div>
                        {leg.notes && <span className="text-[10px] text-amber-700 font-medium">{leg.notes}</span>}
                      </td>
                      <td className="p-2.5 text-right font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {leg.odometerStart.toLocaleString('pt-BR')} → {leg.odometerEnd.toLocaleString('pt-BR')}
                      </td>
                      <td className="p-2.5 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                        {leg.km.toLocaleString('pt-BR')} km
                      </td>
                      <td className="p-2.5 text-center">
                        <button
                          onClick={() => handleToggleLegStatus(leg.id)}
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-all cursor-pointer inline-flex items-center gap-1 ${
                            leg.status === 'CARREGADO'
                              ? 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                              : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                          }`}
                          title="Clique para alternar entre Carregado e Vazio"
                        >
                          <ArrowRightLeft className="h-3 w-3" />
                          {leg.status}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Resumo do Excel de Posições Lido */}
      {positionsData && (
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">
                Planilha de Posições Processada ({positionsData.fileName})
              </span>
              <h4 className="text-base font-black text-slate-900">
                {positionsData.totalRows.toLocaleString('pt-BR')} registros GPS analisados (Aba: {positionsData.sheetName})
              </h4>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold border ${
                positionsData.hasCanFuelColumn
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {positionsData.hasCanFuelColumn
                ? 'Coluna de Combustível CAN detectada!'
                : 'Planilha GPS sem coluna de Litros Consumidos (requer Abastecimento)'}
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
              <span className="text-slate-500 block text-[11px]">KM Total (Posições GPS)</span>
              <span className="font-mono font-black text-slate-900 text-base">
                {positionsData.summary.totalKm.toLocaleString('pt-BR')} km
              </span>
            </div>
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
              <span className="text-slate-500 block text-[11px]">Velocidade Máx / Média</span>
              <span className="font-mono font-bold text-slate-900 text-sm">
                {positionsData.summary.maxSpeed} km/h • {positionsData.summary.avgMovingSpeed} km/h
              </span>
            </div>
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
              <span className="text-slate-500 block text-[11px]">Pontos Parado Ignição Ligada</span>
              <span className="font-mono font-bold text-amber-700 text-base">
                {positionsData.summary.idleEngineOnCount.toLocaleString('pt-BR')} pulsos
              </span>
            </div>
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
              <span className="text-slate-500 block text-[11px]">Colunas Detectadas</span>
              <span className="text-[11px] text-slate-700 line-clamp-2">
                {positionsData.detectedColumns.join(', ') || '-'}
              </span>
            </div>
          </div>

          {positionsData.dailyCheckpoints.length > 0 && (
            <details className="border border-slate-200 rounded-xl overflow-hidden">
              <summary className="bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-700 cursor-pointer hover:bg-slate-100">
                Ver resumo diário por hodômetro ({positionsData.dailyCheckpoints.length} dias no Excel)
              </summary>
              <div className="overflow-x-auto max-h-72 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="p-2">Data</th>
                      <th className="p-2 text-right">Odôm. Inicial</th>
                      <th className="p-2 text-right">Odôm. Final</th>
                      <th className="p-2 text-right">KM Dia</th>
                      <th className="p-2 text-right">Vel. Máx</th>
                      <th className="p-2">Última Localização</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {positionsData.dailyCheckpoints.map((d) => (
                      <tr key={d.date}>
                        <td className="p-2 font-mono">{d.date}</td>
                        <td className="p-2 text-right font-mono">{d.minOdometer.toLocaleString('pt-BR')}</td>
                        <td className="p-2 text-right font-mono">{d.maxOdometer.toLocaleString('pt-BR')}</td>
                        <td className="p-2 text-right font-mono font-bold text-emerald-700">{d.kmDay.toLocaleString('pt-BR')} km</td>
                        <td className="p-2 text-right font-mono">{d.maxSpeed} km/h</td>
                        <td className="p-2 text-slate-600 truncate max-w-xs">{d.lastLocation || d.firstLocation}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </div>
      )}

      {/* Motor de Cálculo & Validação com a Planilha (SCANIA R 540 / SCG-0E66) */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
              <Calculator className="h-5 w-5" />
            </div>
            <div>
              <h4 className="text-sm font-black text-slate-900">
                Fechamento de Média, Fator de Carga & Auditoria ARLA 32
              </h4>
              <p className="text-xs text-slate-500">
                Pré-carregado com os valores informados da sua planilha (4.496 km) ou sincronize com o PDF de Macros acima.
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              setMetaCarregadoInput(1.6);
              setMetaVazioInput(3.1);
              setKmLoadedInput(1567);
              setKmEmptyInput(2929);
              setArlaLiters('97.72');
              setDieselLiters('2215');
              setTripPlate('SCG-0E66');
              setTripDriverName('EDINALDO GALENO');
              setLaunchedTrip(null);
            }}
            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold border border-slate-200 cursor-pointer shrink-0"
          >
            Carregar Planilha Oficial (1.567 / 2.929 • 2.215 L • Meta 1,60 / 3,10)
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 lg:grid-cols-8 gap-3 text-xs">
          <div className="md:col-span-2">
            <label className="block text-slate-600 font-semibold mb-1">Modelo do Caminhão</label>
            <select
              value={selectedModelId}
              onChange={(e) => setSelectedModelId(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 font-semibold text-slate-900"
            >
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} (Carg: {m.metaCarregado100} | Vaz: {m.metaVazio100})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-600 font-semibold mb-1">Região Operacional</label>
            <select
              value={operationalRegion}
              onChange={(e) => setOperationalRegion(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 font-semibold text-slate-900"
            >
              <option value="">Padrão do Modelo</option>
              {availableRegions.map((reg) => (
                <option key={reg} value={reg}>
                  {reg}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-600 font-semibold mb-1">Meta Carreg. 100%</label>
            <input
              type="number"
              step="0.01"
              value={metaCarregadoInput}
              onChange={(e) => setMetaCarregadoInput(Number(e.target.value))}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 font-mono font-bold text-slate-900"
            />
          </div>

          <div>
            <label className="block text-slate-600 font-semibold mb-1">Meta Vazio 100%</label>
            <input
              type="number"
              step="0.01"
              value={metaVazioInput}
              onChange={(e) => setMetaVazioInput(Number(e.target.value))}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 font-mono font-bold text-slate-900"
            />
          </div>

          <div>
            <label className="block text-slate-600 font-semibold mb-1">KM Carregado</label>
            <input
              type="number"
              value={kmLoadedInput}
              onChange={(e) => setKmLoadedInput(Number(e.target.value))}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 font-mono font-bold text-blue-700"
            />
          </div>

          <div>
            <label className="block text-slate-600 font-semibold mb-1">KM Vazio</label>
            <input
              type="number"
              value={kmEmptyInput}
              onChange={(e) => setKmEmptyInput(Number(e.target.value))}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 font-mono font-bold text-amber-700"
            />
          </div>

          <div>
            <label className="block text-slate-600 font-semibold mb-1">Fator de Carga</label>
            <div className="bg-slate-900 text-emerald-400 rounded-xl p-2.5 font-mono font-black flex items-center justify-between">
              <span>{loadFactorPct}%</span>
              <Scale className="h-4 w-4 text-emerald-500" />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold text-slate-800 flex items-center gap-1.5">
                <Fuel className="h-4 w-4 text-emerald-600" />
                Diesel Abastecido / Consumido (Litros)
              </label>
              <button
                type="button"
                onClick={() => {
                  const arlaNum = Number(arlaLiters || 0);
                  if (arlaNum > 0) {
                    setDieselLiters((arlaNum / 0.04412).toFixed(2));
                  }
                }}
                className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
              >
                Estimar pelo ARLA (4,412%)
              </button>
            </div>
            <input
              type="number"
              step="0.01"
              placeholder="Informe os litros das notas de abastecimento (ex: 2215)"
              value={dieselLiters}
              onChange={(e) => setDieselLiters(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg p-2.5 font-mono font-bold text-slate-900"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Sem os litros abastecidos não existe Média Realizada — apenas a Meta Esperada pelo trajeto.
            </p>
          </div>

          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
            <label className="block font-bold text-slate-800 mb-1">ARLA 32 Consumido (Litros)</label>
            <input
              type="number"
              step="0.01"
              placeholder="Ex: 97.72"
              value={arlaLiters}
              onChange={(e) => setArlaLiters(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg p-2.5 font-mono font-bold text-slate-900"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Taxa esperada para {selectedModel?.name}:{' '}
              <strong>{((selectedModel?.consumptionArlaRatio || 0.05) * 100).toFixed(1)}%</strong> sobre o Diesel.
            </p>
          </div>
        </div>

        {/* Cartões de Resultado */}
        {calcResult?.calculation && (
          <div className="space-y-4 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-slate-900 text-white p-4 rounded-xl border border-slate-800">
                <span className="text-[11px] text-slate-400 block">Média Esperada Ponderada (100%)</span>
                <span className="text-2xl font-mono font-black text-emerald-400">
                  {calcResult.calculation.expectedAverage.toFixed(4)} km/l
                </span>
                <span className="text-[11px] text-slate-400 block mt-1">
                  KM Total: {kmTotalInput.toLocaleString('pt-BR')} km • Fator: {loadFactorPct}%
                </span>
              </div>

              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                <span className="text-[11px] text-slate-500 block">Média Realizada</span>
                <span className="text-2xl font-mono font-black text-slate-900">
                  {Number(dieselLiters) > 0
                    ? `${calcResult.calculation.realizedAverage.toFixed(4)} km/l`
                    : 'Aguardando Diesel'}
                </span>
                <span className="text-[11px] text-slate-500 block mt-1">
                  {Number(dieselLiters) > 0
                    ? `100%: ${calcResult.calculation.efficiencyResult100.toFixed(3)}% | 95%: ${calcResult.calculation.efficiencyResult95.toFixed(3)}%`
                    : 'Informe o abastecimento acima'}
                </span>
              </div>

              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                <span className="text-[11px] text-slate-500 block">Economia / Perda Diesel (100% vs 95%)</span>
                <span
                  className={`text-2xl font-mono font-black ${
                    calcResult.calculation.dieselSavedLitres >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {Number(dieselLiters) > 0
                    ? `${calcResult.calculation.dieselSavedLitres >= 0 ? '+' : ''}${calcResult.calculation.dieselSavedLitres} L`
                    : '--'}
                </span>
                <span className="text-[11px] text-slate-500 block mt-1">
                  {Number(dieselLiters) > 0
                    ? `Na faixa 95%: ${calcResult.calculation.dieselSavedLitres95 >= 0 ? '+' : ''}${calcResult.calculation.dieselSavedLitres95} L`
                    : 'Calculado após informar litros'}
                </span>
              </div>

              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                <span className="text-[11px] text-slate-500 block">Auditoria ARLA 32</span>
                <span className="text-2xl font-mono font-black text-slate-900">
                  {Number(dieselLiters) > 0 ? `${calcResult.calculation.realizedArlaRatio.toFixed(3)}%` : `${arlaLiters || 0} L`}
                </span>
                <span
                  className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full mt-1 ${
                    calcResult.calculation.arlaStatus === 'CONFORME'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {Number(dieselLiters) > 0 ? calcResult.calculation.arlaStatus : 'Aguardando Diesel'}
                </span>
              </div>
            </div>

            {/* Espelho Completo das Colunas da Planilha Oficial */}
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-center text-[11px]">
                <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-2">Meta Vazio 100%</th>
                    <th className="p-2">Meta Carg. 100%</th>
                    <th className="p-2 bg-emerald-50">Meta Vazio 95%</th>
                    <th className="p-2 bg-emerald-50">Meta Carg. 95%</th>
                    <th className="p-2">KM Total</th>
                    <th className="p-2">Fator Carga</th>
                    <th className="p-2">Média Esperada</th>
                    <th className="p-2">Média Realizada</th>
                    <th className="p-2">100% Efic. %</th>
                    <th className="p-2">100% Econ./Perda</th>
                    <th className="p-2 bg-emerald-50">95% Efic. %</th>
                    <th className="p-2 bg-emerald-50">95% Econ./Perda</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="font-mono font-bold text-slate-900 bg-white">
                    <td className="p-2.5">{calcResult.calculation.metaVazio100}</td>
                    <td className="p-2.5">{calcResult.calculation.metaCarregado100}</td>
                    <td className="p-2.5 bg-emerald-50/40">{calcResult.calculation.metaVazio95}</td>
                    <td className="p-2.5 bg-emerald-50/40">{calcResult.calculation.metaCarregado95}</td>
                    <td className="p-2.5">{kmTotalInput.toLocaleString('pt-BR')}</td>
                    <td className="p-2.5">{loadFactorPct}%</td>
                    <td className="p-2.5 text-slate-950">{calcResult.calculation.expectedAverage.toFixed(4)}</td>
                    <td className="p-2.5 text-blue-700">
                      {Number(dieselLiters) > 0 ? calcResult.calculation.realizedAverage.toFixed(4) : '--'}
                    </td>
                    <td className="p-2.5">
                      {Number(dieselLiters) > 0 ? `${calcResult.calculation.efficiencyResult100.toFixed(3)}%` : '--'}
                    </td>
                    <td className={`p-2.5 ${calcResult.calculation.dieselSavedLitres >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {Number(dieselLiters) > 0 ? `${calcResult.calculation.dieselSavedLitres} L` : '--'}
                    </td>
                    <td className="p-2.5 bg-emerald-50/40">
                      {Number(dieselLiters) > 0 ? `${calcResult.calculation.efficiencyResult95.toFixed(3)}%` : '--'}
                    </td>
                    <td className={`p-2.5 bg-emerald-50/40 ${calcResult.calculation.dieselSavedLitres95 >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {Number(dieselLiters) > 0 ? `${calcResult.calculation.dieselSavedLitres95} L` : '--'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            {/* Lançar Viagem Direto em Viagens & Operação */}
            {onCreateTrip && (
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
                  <div className="flex items-center gap-2">
                    <Truck className="h-4 w-4 text-emerald-700" />
                    <div>
                      <h5 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                        Identificação para Lançamento em Viagens & Operação
                      </h5>
                      <p className="text-[11px] text-slate-500">
                        Confira placa, motorista e rota calculados acima e grave diretamente na operação oficial.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleLaunchTripToOperations}
                    disabled={isLaunchingTrip || kmTotalInput <= 0}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <Send className="h-4 w-4" />
                    <span>
                      {isLaunchingTrip
                        ? 'Lançando em Viagens & Operação...'
                        : 'Lançar Viagem em Viagens & Operação'}
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Placa do Veículo</label>
                    <input
                      type="text"
                      list="sighra-vehicles-list"
                      value={tripPlate}
                      onChange={(e) => setTripPlate(e.target.value.toUpperCase())}
                      placeholder="Ex: SCG-0E66"
                      className="w-full bg-white border border-slate-300 rounded-lg p-2 font-mono font-bold text-slate-900"
                    />
                    <datalist id="sighra-vehicles-list">
                      {vehicles.map((v) => (
                        <option key={v.id} value={v.plate}>
                          {v.plate} - {v.modelName}
                        </option>
                      ))}
                    </datalist>
                  </div>

                  <div className="sm:col-span-2 lg:col-span-1">
                    <label className="block text-slate-600 font-semibold mb-1">Motorista</label>
                    <input
                      type="text"
                      list="sighra-drivers-list"
                      value={tripDriverName}
                      onChange={(e) => setTripDriverName(e.target.value)}
                      placeholder="Ex: EDINALDO GALENO"
                      className="w-full bg-white border border-slate-300 rounded-lg p-2 font-semibold text-slate-900"
                    />
                    <datalist id="sighra-drivers-list">
                      {drivers.map((d) => (
                        <option key={d.id} value={d.name} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Cidade Origem</label>
                    <div className="flex gap-1">
                      <input
                        type="text"
                        value={tripOriginCity}
                        onChange={(e) => setTripOriginCity(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-lg p-2 text-slate-900"
                      />
                      <input
                        type="text"
                        maxLength={2}
                        value={tripOriginState}
                        onChange={(e) => setTripOriginState(e.target.value.toUpperCase())}
                        className="w-11 bg-white border border-slate-300 rounded-lg p-2 text-center font-bold uppercase text-slate-900"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Cidade Destino</label>
                    <div className="flex gap-1">
                      <input
                        type="text"
                        value={tripDestCity}
                        onChange={(e) => setTripDestCity(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-lg p-2 text-slate-900"
                      />
                      <input
                        type="text"
                        maxLength={2}
                        value={tripDestState}
                        onChange={(e) => setTripDestState(e.target.value.toUpperCase())}
                        className="w-11 bg-white border border-slate-300 rounded-lg p-2 text-center font-bold uppercase text-slate-900"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Odôm. Inicial</label>
                    <input
                      type="number"
                      value={tripInitialOdo}
                      onChange={(e) => setTripInitialOdo(e.target.value)}
                      placeholder="Auto"
                      className="w-full bg-white border border-slate-300 rounded-lg p-2 font-mono text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Odôm. Final</label>
                    <input
                      type="number"
                      value={tripFinalOdo}
                      onChange={(e) => setTripFinalOdo(e.target.value)}
                      placeholder="Auto"
                      className="w-full bg-white border border-slate-300 rounded-lg p-2 font-mono text-slate-900"
                    />
                  </div>
                </div>

                {launchError && (
                  <div className="bg-rose-50 border border-rose-200 text-rose-800 px-3 py-2 rounded-xl text-xs flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                    <span>{launchError}</span>
                  </div>
                )}

                {launchedTrip && (
                  <div className="bg-emerald-50 border border-emerald-200 text-emerald-950 px-4 py-3 rounded-xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start sm:items-center gap-2.5">
                      <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                      <div>
                        <p className="font-bold text-emerald-950">
                          Viagem {launchedTrip.tripCode} lançada em Viagens & Operação!
                        </p>
                        <p className="text-[11px] text-emerald-800">
                          {launchedTrip.vehiclePlate} • {launchedTrip.driverName} • {launchedTrip.kmTotal.toLocaleString('pt-BR')} km • Média {launchedTrip.realizedAverage.toFixed(4)} km/l (Efic. 100%: {launchedTrip.efficiencyResult100.toFixed(2)}%)
                        </p>
                      </div>
                    </div>
                    {onGoToTrips && (
                      <button
                        type="button"
                        onClick={onGoToTrips}
                        className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <span>Ver em Viagens & Operação</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
