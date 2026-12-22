import React, { useState } from 'react';
import { Trip, TripStatus, Driver, Vehicle, VehicleModel, OFFICIAL_REGIONS, OfficialRegion } from '../types';
import {
  Search,
  Filter,
  AlertTriangle,
  Eye,
  ArrowRight,
  TrendingUp,
  TrendingDown,
  Layers,
  Sparkles,
  MapPin,
  Plus,
  X,
  CheckCircle2,
  Calculator,
  Fuel,
  Compass,
} from 'lucide-react';

interface TripsViewProps {
  trips: Trip[];
  drivers: Driver[];
  vehicles: Vehicle[];
  models?: VehicleModel[];
  onSelectTrip: (trip: Trip) => void;
  onCreateTrip?: (tripData: Partial<Trip>) => Promise<Trip>;
}

export const TripsView: React.FC<TripsViewProps> = ({
  trips,
  drivers,
  vehicles,
  models = [],
  onSelectTrip,
  onCreateTrip,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('TODOS');
  const [driverFilter, setDriverFilter] = useState<string>('TODOS');
  const [regionFilter, setRegionFilter] = useState<string>('TODOS');
  const [onlyAnomalies, setOnlyAnomalies] = useState<boolean>(false);

  // Modal de Lançamento de Nova Viagem
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newVehicleId, setNewVehicleId] = useState(vehicles[0]?.id || '');
  const [newDriverId, setNewDriverId] = useState(drivers[0]?.id || '');
  const [newModelId, setNewModelId] = useState(models[0]?.id || '');
  const [newRegion, setNewRegion] = useState<OfficialRegion>('MATO GROSSO');
  const [newOriginCity, setNewOriginCity] = useState('Rondonópolis');
  const [newOriginState, setNewOriginState] = useState('MT');
  const [newDestCity, setNewDestCity] = useState('Santos');
  const [newDestState, setNewDestState] = useState('SP');
  const [newKmLoaded, setNewKmLoaded] = useState<number>(950);
  const [newKmEmpty, setNewKmEmpty] = useState<number>(850);
  const [newLiters, setNewLiters] = useState<number>(880);
  const [newArla, setNewArla] = useState<number>(44);
  const [newCargoWeight, setNewCargoWeight] = useState<number>(37);

  // Modelo selecionado no modal
  const selectedVehicle = vehicles.find((v) => v.id === newVehicleId) || vehicles[0];
  const selectedDriver = drivers.find((d) => d.id === newDriverId) || drivers[0];
  const effectiveModelId = newModelId || selectedVehicle?.modelId || models[0]?.id;
  const currentModel = models.find((m) => m.id === effectiveModelId) || models[0];

  // Metas do modelo na região escolhida
  const regTargets = currentModel?.regionalTargets?.[newRegion] || {
    loaded: currentModel?.metaCarregado100 || 1.95,
    empty: currentModel?.metaVazio100 || 3.05,
  };

  const previewKmTotal = Number(newKmLoaded) + Number(newKmEmpty);
  const previewLitersEst =
    (regTargets.loaded > 0 ? Number(newKmLoaded) / regTargets.loaded : 0) +
    (regTargets.empty > 0 ? Number(newKmEmpty) / regTargets.empty : 0);
  const previewExpAvg = previewLitersEst > 0 ? previewKmTotal / previewLitersEst : 0;
  const previewRealAvg = Number(newLiters) > 0 ? previewKmTotal / Number(newLiters) : 0;
  const previewSavedLiters = previewLitersEst - Number(newLiters);

  // Filtragem dos dados
  const filteredTrips = trips.filter((t) => {
    if (statusFilter !== 'TODOS' && t.status !== statusFilter) return false;
    if (driverFilter !== 'TODOS' && t.driverId !== driverFilter) return false;
    if (regionFilter !== 'TODOS' && (t.operationalRegion || 'MATO GROSSO') !== regionFilter) return false;
    if (onlyAnomalies && (!t.anomalies || t.anomalies.length === 0)) return false;
    if (searchTerm.trim() !== '') {
      const term = searchTerm.toLowerCase();
      const match =
        t.tripCode.toLowerCase().includes(term) ||
        t.vehiclePlate.toLowerCase().includes(term) ||
        t.driverName.toLowerCase().includes(term) ||
        t.originCity.toLowerCase().includes(term) ||
        t.destinationCity.toLowerCase().includes(term) ||
        (t.operationalRegion && t.operationalRegion.toLowerCase().includes(term));
      if (!match) return false;
    }
    return true;
  });

  const getSourceBadge = (source: string) => {
    switch (source) {
      case 'TELEMETRIA':
        return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">SIGhRA</span>;
      case 'ATLAS':
        return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-300">ATLAS GR</span>;
      case 'MOTORISTA':
        return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-300">TABLET CONDUTOR</span>;
      case 'MANUAL':
        return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">MANUAL AUDITADO</span>;
      case 'IMPORTADO':
        return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-sky-100 text-sky-800 border border-sky-300">PLANILHA / SIGhRA</span>;
      default:
        return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">OFICIAL</span>;
    }
  };

  const getStatusBadge = (status: TripStatus) => {
    switch (status) {
      case 'FINALIZADA':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-800">Finalizada</span>;
      case 'EM_DESLOCAMENTO_CARREGADO':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 animate-pulse">Rota Carregado</span>;
      case 'EM_DESLOCAMENTO_VAZIO':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">Retorno Vazio</span>;
      case 'AGUARDANDO_DESCARGA':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-100 text-sky-800">Aguard. Descarga</span>;
      case 'CARREGADA':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800">Carregada</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-700">{status}</span>;
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Bar de Filtros */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar por placa, motorista, rota ou código..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="TODOS">Todos os Status ({trips.length})</option>
            <option value="FINALIZADA">Finalizadas</option>
            <option value="EM_DESLOCAMENTO_CARREGADO">Em Rota Carregado</option>
            <option value="EM_DESLOCAMENTO_VAZIO">Em Rota Vazio</option>
            <option value="AGUARDANDO_DESCARGA">Aguardando Descarga</option>
            <option value="CARREGADA">Carregadas</option>
          </select>

          <select
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value)}
            className="px-3 py-2 rounded-lg bg-amber-50/60 border border-amber-300 text-xs font-semibold text-amber-900 focus:outline-none focus:ring-2 focus:ring-amber-500 hidden md:block"
          >
            <option value="TODOS">Todas as Regiões Operacionais</option>
            {OFFICIAL_REGIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <select
            value={driverFilter}
            onChange={(e) => setDriverFilter(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 hidden sm:block"
          >
            <option value="TODOS">Todos os Motoristas</option>
            {drivers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setOnlyAnomalies(!onlyAnomalies)}
            className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              onlyAnomalies
                ? 'bg-rose-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>Apenas Inconsistências</span>
          </button>

          {onCreateTrip && (
            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="px-3.5 py-2 rounded-lg text-xs font-bold bg-amber-500 hover:bg-amber-600 text-slate-950 flex items-center gap-1.5 shadow-xs transition-colors"
            >
              <Plus className="h-4 w-4 stroke-[3]" />
              <span>Lançar Nova Viagem</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabela de Viagens com Indicadores Completos */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between text-xs text-slate-600 bg-slate-50/50">
          <span className="font-semibold">
            Exibindo <strong>{filteredTrips.length}</strong> de {trips.length} viagens registradas
          </span>
          <span className="text-[11px] text-slate-400">
            Clique na linha para abrir a linha do tempo e realizar transições de estado
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 uppercase tracking-wider text-[10px]">
                <th className="py-2.5 px-3 font-bold">Viagem</th>
                <th className="py-2.5 px-3 font-bold">Veículo / Placa</th>
                <th className="py-2.5 px-3 font-bold">Motorista</th>
                <th className="py-2.5 px-3 font-bold">Rota (Origem → Destino)</th>
                <th className="py-2.5 px-3 font-bold text-right">KM Carreg.</th>
                <th className="py-2.5 px-3 font-bold text-right">KM Vazio</th>
                <th className="py-2.5 px-3 font-bold text-right">KM Total</th>
                <th className="py-2.5 px-3 font-bold text-right">Diesel (L)</th>
                <th className="py-2.5 px-3 font-bold text-right">Média Real</th>
                <th className="py-2.5 px-3 font-bold text-right">Meta Esp.</th>
                <th className="py-2.5 px-3 font-bold text-right">Efic. 100%</th>
                <th className="py-2.5 px-3 font-bold text-right">Econ. (L)</th>
                <th className="py-2.5 px-3 font-bold text-center">Status</th>
                <th className="py-2.5 px-3 font-bold text-center">Origem Dado</th>
                <th className="py-2.5 px-3 font-bold text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredTrips.map((trip) => {
                const hasAnomalies = trip.anomalies && trip.anomalies.length > 0;
                return (
                  <tr
                    key={trip.id}
                    onClick={() => onSelectTrip(trip)}
                    className={`hover:bg-slate-50/80 cursor-pointer transition-colors ${
                      hasAnomalies ? 'bg-rose-50/30' : ''
                    }`}
                  >
                    <td className="py-3 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                      {trip.tripCode}
                      {hasAnomalies && (
                        <span className="ml-1.5 inline-block text-rose-600" title="Possui anomalias">
                          ⚠️
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="font-bold text-slate-800">{trip.vehiclePlate}</span>
                      <span className="text-[10px] text-slate-400 block truncate max-w-[120px]">
                        {trip.vehicleModelName.split(' ')[0]} {trip.vehicleModelName.split(' ')[1]}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap font-medium text-slate-800">
                      {trip.driverName}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-1 text-[11px] font-medium text-slate-800">
                        <span>{trip.originCity}/{trip.originState}</span>
                        <ArrowRight className="h-3 w-3 text-slate-400" />
                        <span>{trip.destinationCity}/{trip.destinationState}</span>
                      </div>
                      <span className="inline-block mt-0.5 text-[9px] font-bold text-amber-900 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 uppercase">
                        {trip.operationalRegion || 'MATO GROSSO'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-medium text-emerald-800 whitespace-nowrap">
                      {trip.kmLoaded.toLocaleString('pt-BR')}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-medium text-slate-600 whitespace-nowrap">
                      {trip.kmEmpty.toLocaleString('pt-BR')}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                      {trip.kmTotal.toLocaleString('pt-BR')}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-slate-800 whitespace-nowrap">
                      {trip.litersConsumed.toLocaleString('pt-BR')}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                      {trip.realizedAverage.toFixed(3)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-slate-500 whitespace-nowrap">
                      {trip.expectedAverage.toFixed(3)}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded font-bold ${
                          trip.efficiencyResult100 >= 100
                            ? 'bg-emerald-100 text-emerald-800'
                            : trip.efficiencyResult100 >= 95
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {trip.efficiencyResult100.toFixed(1)}%
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          trip.dieselSavedLitres >= 0 ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {trip.dieselSavedLitres >= 0 ? `+${trip.dieselSavedLitres}` : trip.dieselSavedLitres}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      {getStatusBadge(trip.status)}
                    </td>
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      {getSourceBadge(trip.odometerSource)}
                    </td>
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectTrip(trip);
                        }}
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                        title="Ver Detalhes e Linha do Tempo"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filteredTrips.length === 0 && (
                <tr>
                  <td colSpan={13} className="py-14 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Layers className="h-8 w-8 text-slate-300" />
                      <span className="font-semibold text-slate-700">Nenhuma viagem registrada</span>
                      <span className="text-xs text-slate-400">Quando os motoristas iniciarem viagens pelo Tablet ou forem importadas, elas aparecerão aqui em tempo real.</span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL DE LANÇAMENTO DE NOVA VIAGEM COM METAS REGIONAIS */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden my-6 animate-in fade-in zoom-in-95 duration-150">
            {/* Cabeçalho */}
            <div className="bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-slate-950 px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-slate-950/10 rounded-lg">
                  <Compass className="h-5 w-5 text-slate-950" />
                </div>
                <div>
                  <h2 className="text-base font-black uppercase tracking-tight">
                    Lançar Nova Viagem Operacional
                  </h2>
                  <p className="text-xs text-slate-800 font-medium">
                    Vinculação automática com a Tabela Oficial de Metas Regionais
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-950/10 text-slate-900 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Formulário */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!onCreateTrip) return;
                setIsSubmitting(true);
                try {
                  const created = await onCreateTrip({
                    vehicleId: selectedVehicle?.id || 'VEH-01',
                    vehiclePlate: selectedVehicle?.plate || 'BRA-2E19',
                    vehicleModelId: currentModel?.id || 'MOD-VOLVO-FH540-E5',
                    vehicleModelName: currentModel?.name || 'VOLVO FH 540 EURO 5',
                    driverId: selectedDriver?.id || 'DRV-01',
                    driverName: selectedDriver?.name || 'Motorista Operacional',
                    operationalRegion: newRegion,
                    originCity: newOriginCity,
                    originState: newOriginState,
                    destinationCity: newDestCity,
                    destinationState: newDestState,
                    kmLoaded: Number(newKmLoaded),
                    kmEmpty: Number(newKmEmpty),
                    litersConsumed: Number(newLiters),
                    arlaConsumed: Number(newArla),
                    cargoWeightTons: Number(newCargoWeight),
                    status: 'FINALIZADA',
                  });
                  setIsCreateModalOpen(false);
                  onSelectTrip(created);
                } catch (err: any) {
                  alert(err.message || 'Erro ao lançar viagem');
                } finally {
                  setIsSubmitting(false);
                }
              }}
              className="p-6 space-y-4"
            >
              {/* Seleção de Veículo, Motorista e Modelo */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Caminhão / Placa:
                  </label>
                  <select
                    value={newVehicleId}
                    onChange={(e) => {
                      setNewVehicleId(e.target.value);
                      const v = vehicles.find((x) => x.id === e.target.value);
                      if (v?.modelId) setNewModelId(v.modelId);
                    }}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800"
                  >
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.plate} ({v.modelName})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Motorista:
                  </label>
                  <select
                    value={newDriverId}
                    onChange={(e) => setNewDriverId(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800"
                  >
                    {drivers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Modelo do Veículo:
                  </label>
                  <select
                    value={currentModel?.id || ''}
                    onChange={(e) => setNewModelId(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-bold text-slate-900"
                  >
                    {models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Região Operacional da Viagem */}
              <div className="p-3 bg-amber-50/80 rounded-xl border border-amber-200">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 text-amber-600" />
                    Região Operacional (Define as Metas de Consumo):
                  </label>
                  <span className="text-[10px] font-extrabold uppercase bg-amber-400 text-slate-950 px-2 py-0.5 rounded">
                    Tabela Oficial
                  </span>
                </div>
                <select
                  value={newRegion}
                  onChange={(e) => setNewRegion(e.target.value as OfficialRegion)}
                  className="w-full p-2.5 bg-white border border-amber-300 rounded-lg text-xs font-black text-amber-900 shadow-xs"
                >
                  {OFFICIAL_REGIONS.map((reg) => (
                    <option key={reg} value={reg}>
                      {reg}
                    </option>
                  ))}
                </select>
                <div className="mt-2 flex items-center justify-between text-xs text-amber-900 font-medium">
                  <span>Metas em vigor para {currentModel?.name}:</span>
                  <span className="font-mono font-bold bg-amber-100 px-2 py-0.5 rounded">
                    Carregado: {regTargets.loaded.toFixed(2)} km/l • Vazio: {regTargets.empty.toFixed(2)} km/l
                  </span>
                </div>
              </div>

              {/* Rota */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Origem (Cidade):</label>
                  <input
                    type="text"
                    value={newOriginCity}
                    onChange={(e) => setNewOriginCity(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">UF Origem:</label>
                  <input
                    type="text"
                    value={newOriginState}
                    onChange={(e) => setNewOriginState(e.target.value)}
                    maxLength={2}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Destino (Cidade):</label>
                  <input
                    type="text"
                    value={newDestCity}
                    onChange={(e) => setNewDestCity(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">UF Destino:</label>
                  <input
                    type="text"
                    value={newDestState}
                    onChange={(e) => setNewDestState(e.target.value)}
                    maxLength={2}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono uppercase"
                  />
                </div>
              </div>

              {/* Quilometragem e Abastecimento */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">KM Carregado:</label>
                  <input
                    type="number"
                    value={newKmLoaded}
                    onChange={(e) => setNewKmLoaded(Number(e.target.value))}
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-emerald-800"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">KM Vazio:</label>
                  <input
                    type="number"
                    value={newKmEmpty}
                    onChange={(e) => setNewKmEmpty(Number(e.target.value))}
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Diesel Consumido (L):</label>
                  <input
                    type="number"
                    value={newLiters}
                    onChange={(e) => setNewLiters(Number(e.target.value))}
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-amber-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">ARLA 32 Consumido (L):</label>
                  <input
                    type="number"
                    value={newArla}
                    onChange={(e) => setNewArla(Number(e.target.value))}
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-sky-800"
                  />
                </div>
              </div>

              {/* Card de Simulação ao Vivo */}
              <div className="p-3.5 bg-slate-900 rounded-xl text-white text-xs border border-slate-800 space-y-2">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="font-bold text-amber-400 flex items-center gap-1.5">
                    <Calculator className="h-4 w-4" />
                    Cálculo Prévia do Motor de Eficiência:
                  </span>
                  <span className="font-mono text-slate-400 text-[11px]">
                    Total: {previewKmTotal.toLocaleString('pt-BR')} km
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center pt-1">
                  <div className="p-2 bg-slate-800/80 rounded-lg">
                    <span className="text-[10px] text-slate-400 block">Média Esperada:</span>
                    <span className="text-sm font-black font-mono text-emerald-400">
                      {previewExpAvg.toFixed(2)} km/l
                    </span>
                  </div>
                  <div className="p-2 bg-slate-800/80 rounded-lg">
                    <span className="text-[10px] text-slate-400 block">Média Realizada:</span>
                    <span className="text-sm font-black font-mono text-white">
                      {previewRealAvg.toFixed(2)} km/l
                    </span>
                  </div>
                  <div className="p-2 bg-slate-800/80 rounded-lg">
                    <span className="text-[10px] text-slate-400 block">Saldo de Diesel:</span>
                    <span
                      className={`text-sm font-black font-mono ${
                        previewSavedLiters >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {previewSavedLiters >= 0 ? '+' : ''}
                      {previewSavedLiters.toFixed(1)} L
                    </span>
                  </div>
                </div>
              </div>

              {/* Ações */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-lg text-xs font-bold bg-amber-500 hover:bg-amber-600 text-slate-950 flex items-center gap-1.5 shadow-sm transition-colors disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4 stroke-[2.5]" />
                  <span>{isSubmitting ? 'Gravando...' : 'Gravar e Ver Detalhes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
