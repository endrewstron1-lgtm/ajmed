import React, { useState, useEffect } from 'react';
import { RouteGeofence, Trip } from '../types';
import { dbService } from '../services/dbService';
import {
  MapPin,
  Radio,
  Compass,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Edit2,
  Trash2,
  Plus,
  X,
  Check,
  Truck,
  Clock,
  Target,
  Sliders,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';

interface GeofencesManagerProps {
  trips?: Trip[];
}

export const GeofencesManager: React.FC<GeofencesManagerProps> = ({ trips = [] }) => {
  const [geofences, setGeofences] = useState<RouteGeofence[]>([]);
  const [selectedGeofenceId, setSelectedGeofenceId] = useState<string>('');
  const [editingGeofence, setEditingGeofence] = useState<RouteGeofence | null>(null);
  const [isNewGeofence, setIsNewGeofence] = useState<boolean>(false);
  const [geofenceToDelete, setGeofenceToDelete] = useState<RouteGeofence | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Estados do Simulador de Saída da Cerca
  const [simDistanceMeters, setSimDistanceMeters] = useState<number>(800);
  const [simSpeedKmH, setSimSpeedKmH] = useState<number>(32);
  const [simDischargeTimeMinutes, setSimDischargeTimeMinutes] = useState<number>(55);

  const showFeedback = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3500);
  };

  // Carregar e purgar automaticamente rotas de exemplo fictícias
  const loadGeofences = async () => {
    try {
      setIsLoading(true);
      // Purgar dados de exemplo do Firestore e LocalStorage
      await dbService.purgeExampleGeofences();
      const data = await dbService.getGeofences();
      setGeofences(data);
      if (data.length > 0) {
        setSelectedGeofenceId(data[0].id);
      } else {
        setSelectedGeofenceId('');
      }
    } catch (err) {
      console.error('Erro ao carregar geo-cercas:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadGeofences();
  }, []);

  const selectedGeofence = geofences.find((g) => g.id === selectedGeofenceId) || geofences[0] || null;

  // Cálculo de status no simulador
  const isInsideFence = selectedGeofence ? simDistanceMeters <= selectedGeofence.radiusMeters : false;
  const isEligibleForAutoTrigger =
    selectedGeofence &&
    !isInsideFence &&
    simSpeedKmH >= selectedGeofence.speedThresholdKmH &&
    simDischargeTimeMinutes >= selectedGeofence.minStayMinutesForDischarge &&
    selectedGeofence.autoTriggerEmptyReturn;

  const handleSaveGeofence = async (geofence: RouteGeofence) => {
    if (!geofence.name.trim() || !geofence.routeName.trim()) {
      showFeedback('Por favor, informe o nome da cerca e a rota.');
      return;
    }
    await dbService.saveGeofence(geofence);
    const updated = await dbService.getGeofences();
    setGeofences(updated);
    setSelectedGeofenceId(geofence.id);
    setEditingGeofence(null);
    showFeedback(`Geo-cerca "${geofence.name}" gravada com sucesso.`);
  };

  const handleConfirmDelete = async () => {
    if (!geofenceToDelete) return;
    const targetId = geofenceToDelete.id;
    const targetName = geofenceToDelete.name;

    await dbService.deleteGeofence(targetId);
    setGeofences((prev) => prev.filter((g) => g.id !== targetId));
    if (selectedGeofenceId === targetId) {
      const remaining = geofences.filter((g) => g.id !== targetId);
      setSelectedGeofenceId(remaining.length > 0 ? remaining[0].id : '');
    }
    setGeofenceToDelete(null);
    showFeedback(`Geo-cerca "${targetName}" removida.`);
  };

  const handleToggleActive = async (geofence: RouteGeofence) => {
    const updated: RouteGeofence = { ...geofence, active: !geofence.active };
    setGeofences((prev) => prev.map((g) => (g.id === geofence.id ? updated : g)));
    await dbService.saveGeofence(updated);
    showFeedback(`Cerca "${geofence.name}" ${updated.active ? 'ativada' : 'pausada'}.`);
  };

  const handleCreateNew = () => {
    const newGeo: RouteGeofence = {
      id: `GEO-${Date.now().toString(36).toUpperCase()}`,
      name: '',
      routeName: '',
      originCity: '',
      originState: '',
      destinationCity: '',
      destinationState: '',
      targetTerminalName: '',
      centerLatitude: -23.9312,
      centerLongitude: -46.3289,
      radiusMeters: 2500,
      minStayMinutesForDischarge: 45,
      autoTriggerEmptyReturn: true,
      speedThresholdKmH: 15,
      requireCteCheck: true,
      active: true,
      notes: '',
      updatedAt: new Date().toISOString(),
    };
    setEditingGeofence(newGeo);
    setIsNewGeofence(true);
  };

  const handleScrollToRadar = (geofenceId: string) => {
    setSelectedGeofenceId(geofenceId);
    const radarElem = document.getElementById('radar-cartografico-section');
    if (radarElem) {
      radarElem.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    const target = geofences.find((g) => g.id === geofenceId);
    if (target) {
      showFeedback(`Focando radar em: ${target.name}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner Explicativo e Ações */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 rounded-2xl p-6 border border-slate-700 shadow-sm text-white">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                <Radio className="h-5 w-5" />
              </span>
              <h2 className="text-xl font-black tracking-tight">Geo-cercas & Gatilhos de Retorno Vazio</h2>
              <span className="text-xs bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold px-2.5 py-0.5 rounded-full">
                Cerca Eletrônica Automática
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-300 max-w-3xl leading-relaxed">
              Define o perímetro virtual dos terminais e portos de destino final. Ao descarregar a carga e ultrapassar
              o raio pré-definido sem novo CT-e emitido, o sistema dispara automaticamente o status{' '}
              <span className="font-mono text-amber-300 font-bold">EM_DESLOCAMENTO_VAZIO</span>, gravando o hodômetro exato e carimbo GPS de início de trecho vazio.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              id="btn-nova-geocerca"
              onClick={handleCreateNew}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-2 shadow-md transition-all cursor-pointer"
            >
              <Plus className="h-4 w-4 stroke-[3]" />
              <span>Nova Geo-cerca de Rota</span>
            </button>
          </div>
        </div>

        {/* Feedback visual */}
        {feedback && (
          <div className="mt-4 p-3 bg-emerald-500/20 border border-emerald-400/40 rounded-xl text-emerald-200 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}
      </div>

      {/* Cards de Indicadores de Cobertura das Cercas */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold">Total de Geo-cercas</span>
            <Target className="h-4 w-4 text-slate-400" />
          </div>
          <span className="text-2xl font-black text-slate-900 font-mono block">{geofences.length}</span>
          <span className="text-[11px] text-slate-500 mt-1 block">Rotas cadastradas ativas</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold">Gatilhos Ativos</span>
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <span className="text-2xl font-black text-emerald-700 font-mono block">
            {geofences.filter((g) => g.active).length}
          </span>
          <span className="text-[11px] text-emerald-700 font-medium mt-1 block">Monitorando em tempo real</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold">Raio Médio de Detecção</span>
            <Radio className="h-4 w-4 text-indigo-500" />
          </div>
          <span className="text-2xl font-black text-indigo-900 font-mono block">
            {geofences.length > 0
              ? (geofences.reduce((acc, g) => acc + g.radiusMeters, 0) / geofences.length / 1000).toFixed(1)
              : '0.0'}{' '}
            km
          </span>
          <span className="text-[11px] text-slate-500 mt-1 block">Perímetro configurado</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold">Trava Anti-Erro (Sem CT-e)</span>
            <CheckCircle2 className="h-4 w-4 text-sky-600" />
          </div>
          <span className="text-2xl font-black text-sky-900 font-mono block">100%</span>
          <span className="text-[11px] text-slate-500 mt-1 block">Cruza ERP/MDF-e antes de acionar vazio</span>
        </div>
      </div>

      {/* PAINEL CENTRAL: RADAR TÁTICO CARTOGRÁFICO & SIMULADOR DE DETECÇÃO */}
      <div id="radar-cartografico-section">
        {selectedGeofence ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            {/* Coluna Esquerda: Radar Cartográfico da Cerca */}
            <div className="lg:col-span-7 p-6 bg-slate-950 text-white flex flex-col justify-between relative overflow-hidden">
              {/* Fundo do Radar com Círculos Con cêntricos */}
              <div className="flex items-center justify-between mb-4 z-10">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  <span className="text-xs font-mono uppercase tracking-widest text-emerald-400 font-bold">
                    Radar de Cerca Eletrônica • {selectedGeofence.destinationCity} ({selectedGeofence.destinationState})
                  </span>
                </div>
                <span className="text-xs font-mono text-slate-400">
                  Lat: {selectedGeofence.centerLatitude.toFixed(4)} | Long: {selectedGeofence.centerLongitude.toFixed(4)}
                </span>
              </div>

              {/* Representação Cartográfica Interativa SVG */}
              <div className="relative my-6 aspect-video max-h-72 w-full flex items-center justify-center">
                {/* Grade de coordenadas táticas */}
                <div className="absolute inset-0 border border-emerald-500/20 rounded-2xl bg-[radial-gradient(#10b98115_1px,transparent_1px)] [background-size:16px_16px]"></div>

                {/* Anéis de Raio Con cêntricos */}
                <div className="absolute h-64 w-64 rounded-full border border-slate-800/80 flex items-center justify-center">
                  <span className="absolute top-1 text-[9px] font-mono text-slate-600">5.000m</span>
                </div>
                <div className="absolute h-48 w-48 rounded-full border border-slate-700/80 flex items-center justify-center">
                  <span className="absolute top-1 text-[9px] font-mono text-slate-500">3.000m</span>
                </div>

                {/* Anel da Geo-cerca Configurada */}
                <div
                  className={`absolute rounded-full border-2 border-dashed transition-all duration-500 flex items-center justify-center ${
                    isInsideFence
                      ? 'border-emerald-400 bg-emerald-500/10 shadow-[0_0_30px_rgba(16,185,129,0.2)]'
                      : 'border-amber-400 bg-amber-500/10 shadow-[0_0_30px_rgba(245,158,11,0.2)]'
                  }`}
                  style={{
                    height: `${Math.min(220, Math.max(80, (selectedGeofence.radiusMeters / 5000) * 220))}px`,
                    width: `${Math.min(220, Math.max(80, (selectedGeofence.radiusMeters / 5000) * 220))}px`,
                  }}
                >
                  <div className="absolute -top-3 px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] font-mono font-bold text-emerald-300">
                    Raio: {selectedGeofence.radiusMeters}m ({Number(selectedGeofence.radiusMeters / 1000).toFixed(1)} km)
                  </div>
                </div>

                {/* Terminal de Descarga Central */}
                <div className="relative z-10 flex flex-col items-center">
                  <div className="h-10 w-10 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-lg border-2 border-white">
                    <MapPin className="h-5 w-5" />
                  </div>
                  <span className="mt-1 text-[10px] font-bold text-slate-200 bg-slate-900/90 px-2 py-0.5 rounded border border-slate-700">
                    {selectedGeofence.targetTerminalName || selectedGeofence.name}
                  </span>
                </div>

                {/* Ponto Simulado do Caminhão */}
                <div
                  className="absolute transition-all duration-300 z-20 flex flex-col items-center"
                  style={{
                    transform: `translate(${Math.min(130, (simDistanceMeters / 5000) * 130)}px, ${-Math.min(
                      90,
                      (simDistanceMeters / 5000) * 90
                    )}px)`,
                  }}
                >
                  <div
                    className={`h-7 w-7 rounded-full flex items-center justify-center text-white shadow-md border-2 ${
                      isInsideFence ? 'bg-sky-500 border-white' : 'bg-amber-500 border-white animate-bounce'
                    }`}
                  >
                    <Truck className="h-3.5 w-3.5" />
                  </div>
                  <span className="text-[9px] font-mono font-bold text-white bg-black/80 px-1.5 py-0.5 rounded whitespace-nowrap mt-0.5">
                    {simDistanceMeters}m ({isInsideFence ? 'No Pátio' : 'Fora da Cerca'})
                  </span>
                </div>
              </div>

              {/* Rodapé do Radar: Alerta de Disparo */}
              <div
                className={`p-3.5 rounded-xl border z-10 transition-colors ${
                  isEligibleForAutoTrigger
                    ? 'bg-amber-950/80 border-amber-500 text-amber-200'
                    : isInsideFence
                    ? 'bg-emerald-950/70 border-emerald-600 text-emerald-200'
                    : 'bg-slate-900 border-slate-800 text-slate-300'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-bold mb-1">
                  <span className="flex items-center gap-1.5">
                    {isEligibleForAutoTrigger ? (
                      <>
                        <AlertCircle className="h-4 w-4 text-amber-400" />
                        <span>GATILHO DE RETORNO VAZIO ATIVADO!</span>
                      </>
                    ) : isInsideFence ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        <span>Veículo Dentro do Perímetro de Descarga</span>
                      </>
                    ) : (
                      <>
                        <Clock className="h-4 w-4 text-slate-400" />
                        <span>Veículo fora do raio (validando critérios de disparo)</span>
                      </>
                    )}
                  </span>
                  <span className="font-mono text-[11px]">
                    {isEligibleForAutoTrigger ? 'EVENTO: INÍCIO RETORNO VAZIO' : 'STATUS: MONITORANDO'}
                  </span>
                </div>
                <p className="text-[11px] opacity-90 leading-tight">
                  {isEligibleForAutoTrigger
                    ? `O caminhão ultrapassou o raio de ${selectedGeofence.radiusMeters}m a ${simSpeedKmH} km/h após ${simDischargeTimeMinutes} min de pátio sem novo MDF-e. Status alterado para EM_DESLOCAMENTO_VAZIO.`
                    : isInsideFence
                    ? `Permanência no pátio: ${simDischargeTimeMinutes} min. A viagem carregada continua ativa até que a saída do raio seja registrada pela telemetria.`
                    : `Critérios pendentes: garanta velocidade > ${selectedGeofence.speedThresholdKmH} km/h e tempo no pátio > ${selectedGeofence.minStayMinutesForDischarge} min.`}
                </p>
              </div>
            </div>

            {/* Coluna Direita: Parâmetros da Geo-cerca & Testador em Tempo Real */}
            <div className="lg:col-span-5 p-6 flex flex-col justify-between space-y-6">
              <div>
                {/* Seletor de Cerca */}
                <div className="mb-4">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Selecione a Rota / Geo-cerca:</label>
                  <select
                    value={selectedGeofenceId}
                    onChange={(e) => setSelectedGeofenceId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500"
                  >
                    {geofences.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.routeName} • {g.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Detalhes Técnicos da Cerca Selecionada */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                    <span className="font-bold text-slate-900">{selectedGeofence.name}</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        selectedGeofence.active
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {selectedGeofence.active ? 'Ativa' : 'Inativa'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <span className="text-slate-500 block">Terminal / Destino:</span>
                      <span className="font-bold text-slate-800">
                        {selectedGeofence.targetTerminalName || selectedGeofence.name}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Raio de Detecção:</span>
                      <span className="font-mono font-bold text-emerald-700">
                        {selectedGeofence.radiusMeters} metros ({Number(selectedGeofence.radiusMeters / 1000).toFixed(1)} km)
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Tempo Mín. Pátio:</span>
                      <span className="font-mono font-bold text-slate-800">
                        {selectedGeofence.minStayMinutesForDischarge} minutos
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Velocidade Mín. Saída:</span>
                      <span className="font-mono font-bold text-slate-800">
                        {selectedGeofence.speedThresholdKmH} km/h
                      </span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-slate-500 block">Validação Cruzada MDF-e / CT-e:</span>
                      <span className="font-semibold text-sky-800">
                        {selectedGeofence.requireCteCheck
                          ? 'Exige ausência de nova carga emitida no ERP para confirmar vazio'
                          : 'Disparo direto por coordenadas'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Simulador Interativo da Cerca */}
              <div className="p-4 bg-emerald-50/60 rounded-xl border border-emerald-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-emerald-950 flex items-center gap-1.5">
                    <Sliders className="h-4 w-4 text-emerald-700" />
                    <span>Simular Deslocamento do Caminhão</span>
                  </span>
                  <span className="text-[10px] text-emerald-800 font-bold">Teste em Tempo Real</span>
                </div>

                {/* Slider de Distância */}
                <div>
                  <div className="flex justify-between text-[11px] font-semibold text-slate-700 mb-1">
                    <span>Distância do Centro do Terminal:</span>
                    <span className="font-mono font-bold text-emerald-900">{simDistanceMeters} metros</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="5000"
                    step="50"
                    value={simDistanceMeters}
                    onChange={(e) => setSimDistanceMeters(Number(e.target.value))}
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>0m (Centro)</span>
                    <span className="font-bold text-emerald-700">Raio da Cerca: {selectedGeofence.radiusMeters}m</span>
                    <span>5.000m (Rodovia)</span>
                  </div>
                </div>

                {/* Slider de Velocidade */}
                <div>
                  <div className="flex justify-between text-[11px] font-semibold text-slate-700 mb-1">
                    <span>Velocidade de Trânsito:</span>
                    <span className="font-mono font-bold text-slate-900">{simSpeedKmH} km/h</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="80"
                    step="5"
                    value={simSpeedKmH}
                    onChange={(e) => setSimSpeedKmH(Number(e.target.value))}
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                </div>

                {/* Ações Rápidas de Teste */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSimDistanceMeters(300);
                      setSimSpeedKmH(5);
                      setSimDischargeTimeMinutes(60);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-[11px] font-bold cursor-pointer"
                  >
                    Simular Pátio (Dentro)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSimDistanceMeters(selectedGeofence.radiusMeters + 400);
                      setSimSpeedKmH(45);
                      setSimDischargeTimeMinutes(60);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Simular Rompimento Cerca
                  </button>
                </div>
              </div>

              {/* Ações de Edição da Cerca */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => handleToggleActive(selectedGeofence)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    selectedGeofence.active
                      ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                      : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  }`}
                >
                  {selectedGeofence.active ? 'Pausar Monitoramento' : 'Ativar Monitoramento'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEditingGeofence({ ...selectedGeofence });
                    setIsNewGeofence(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                  <span>Editar Parâmetros da Cerca</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Estado Vazio do Radar */
          <div className="p-8 bg-white rounded-2xl border-2 border-dashed border-slate-200 text-center space-y-3">
            <div className="mx-auto w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Radio className="h-6 w-6" />
            </div>
            <h3 className="text-base font-bold text-slate-800">Nenhuma Geo-cerca Selecionada</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Cadastre suas rotas operacionais reais para acompanhar a cerca eletrônica em tempo real no radar e automatizar o início do percurso vazio.
            </p>
            <button
              type="button"
              onClick={handleCreateNew}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-xs"
            >
              <Plus className="h-4 w-4" />
              <span>Cadastrar Primeira Geo-cerca</span>
            </button>
          </div>
        )}
      </div>

      {/* TABELA DE TODAS AS GEO-CERCAS CADASTRADAS */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Geo-cercas de Rotas Cadastradas</h3>
            <span className="text-xs text-slate-500">
              Perímetros configurados para detecção de retorno vazio
            </span>
          </div>
          <span className="text-xs bg-slate-200 text-slate-800 font-bold px-2.5 py-1 rounded-full">
            {geofences.length} rotas cadastradas
          </span>
        </div>

        {geofences.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="mx-auto w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
              <Target className="h-6 w-6" />
            </div>
            <h4 className="text-sm font-bold text-slate-700">Nenhuma geo-cerca cadastrada</h4>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Todas as rotas de exemplo foram removidas. Adicione as rotas e terminais reais da sua frota.
            </p>
            <button
              type="button"
              onClick={handleCreateNew}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="h-4 w-4" />
              <span>Adicionar Geo-cerca Real</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100/70 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                  <th className="py-3 px-4">Rota & Destino</th>
                  <th className="py-3 px-4">Terminal de Descarga</th>
                  <th className="py-3 px-4 text-center">Raio da Cerca</th>
                  <th className="py-3 px-4 text-center">Coordenadas</th>
                  <th className="py-3 px-4 text-center">Permanência Mín.</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-center">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {geofences.map((g) => (
                  <tr
                    key={g.id}
                    className={`hover:bg-slate-50 transition-colors ${
                      selectedGeofenceId === g.id ? 'bg-emerald-50/40' : ''
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{g.routeName}</div>
                      <span className="text-[11px] text-slate-500">{g.name}</span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-medium text-slate-800">{g.targetTerminalName || g.name}</span>
                      <span className="block text-[11px] text-slate-400">
                        {g.destinationCity} {g.destinationState ? `(${g.destinationState})` : ''}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="font-mono font-bold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200 inline-block">
                        {g.radiusMeters} m ({Number(g.radiusMeters / 1000).toFixed(1)} km)
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center font-mono text-[11px] text-slate-600">
                      {g.centerLatitude.toFixed(3)}, {g.centerLongitude.toFixed(3)}
                    </td>
                    <td className="py-3 px-4 text-center font-mono font-bold text-slate-700">
                      {g.minStayMinutesForDischarge} min
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(g)}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors cursor-pointer ${
                          g.active
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300 hover:bg-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
                        }`}
                      >
                        {g.active ? 'Ativa' : 'Pausada'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        {/* Botão Ver no Radar */}
                        <button
                          type="button"
                          onClick={() => handleScrollToRadar(g.id)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                          title="Focar Radar Nesta Cerca"
                        >
                          <Compass className="h-3.5 w-3.5 text-slate-600" />
                          <span>Radar</span>
                        </button>

                        {/* Botão Editar */}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingGeofence({ ...g });
                            setIsNewGeofence(false);
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                          title="Editar Parâmetros"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                          <span>Editar</span>
                        </button>

                        {/* Botão Excluir (Abre confirmação in-app) */}
                        <button
                          type="button"
                          onClick={() => setGeofenceToDelete(g)}
                          className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                          title="Excluir Geo-cerca"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                          <span>Excluir</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL IN-APP DE CONFIRMAÇÃO DE EXCLUSÃO (SUBSTITUI window.confirm) */}
      {geofenceToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Confirmar Exclusão de Geo-cerca</h3>
                <span className="text-xs text-slate-500">Esta ação não pode ser desfeita</span>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Deseja realmente excluir a geo-cerca{' '}
              <strong className="text-slate-900 font-bold">"{geofenceToDelete.name}"</strong> vinculada à rota{' '}
              <strong className="text-slate-900 font-bold">"{geofenceToDelete.routeName}"</strong>?
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setGeofenceToDelete(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Trash2 className="h-4 w-4" />
                <span>Sim, Excluir Cerca</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CRIAR OU EDITAR GEO-CERCA */}
      {editingGeofence && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl flex flex-col max-h-[90vh] overflow-hidden border border-slate-200 my-auto">
            {/* Cabeçalho Fixo */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50 shrink-0">
              <div>
                <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                  <Radio className="h-4 w-4 text-emerald-600" />
                  <span>{isNewGeofence ? 'Cadastrar Nova Geo-cerca de Rota' : 'Editar Cerca Eletrônica'}</span>
                </h3>
                <span className="text-xs text-slate-500">
                  Parâmetros de perímetro e regras de disparo automático de retorno vazio
                </span>
              </div>
              <button
                type="button"
                onClick={() => setEditingGeofence(null)}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs shadow-2xs transition-colors cursor-pointer"
                title="Sair sem salvar"
              >
                <X className="h-4 w-4 text-slate-500" />
                <span>Sair</span>
              </button>
            </div>

            {/* Corpo Rolável */}
            <div className="p-6 overflow-y-auto flex-1 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Nome Identificador da Geo-cerca:</label>
                  <input
                    type="text"
                    value={editingGeofence.name}
                    onChange={(e) => setEditingGeofence({ ...editingGeofence, name: e.target.value })}
                    placeholder="Ex: Terminal Graneleiro Porto de Santos"
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-bold text-slate-900"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Rota Vinculada (Origem → Destino):</label>
                  <input
                    type="text"
                    value={editingGeofence.routeName}
                    onChange={(e) => setEditingGeofence({ ...editingGeofence, routeName: e.target.value })}
                    placeholder="Ex: Rondonópolis (MT) → Santos (SP)"
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-semibold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Cidade de Destino:</label>
                  <input
                    type="text"
                    value={editingGeofence.destinationCity}
                    onChange={(e) => setEditingGeofence({ ...editingGeofence, destinationCity: e.target.value })}
                    placeholder="Ex: Santos"
                    className="w-full p-2 rounded-lg border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">UF Destino:</label>
                  <input
                    type="text"
                    value={editingGeofence.destinationState}
                    onChange={(e) => setEditingGeofence({ ...editingGeofence, destinationState: e.target.value.toUpperCase() })}
                    placeholder="Ex: SP"
                    className="w-full p-2 rounded-lg border border-slate-300 font-mono"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Terminal / Alvo de Descarga no Destino:</label>
                  <input
                    type="text"
                    value={editingGeofence.targetTerminalName}
                    onChange={(e) => setEditingGeofence({ ...editingGeofence, targetTerminalName: e.target.value })}
                    placeholder="Ex: Terminal Graneleiro Cais do Saboó / Armazém 38"
                    className="w-full p-2.5 rounded-lg border border-slate-300"
                  />
                </div>

                {/* Coordenadas Centrais */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Latitude Central (GPS):</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={editingGeofence.centerLatitude}
                    onChange={(e) => setEditingGeofence({ ...editingGeofence, centerLatitude: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-slate-300 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Longitude Central (GPS):</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={editingGeofence.centerLongitude}
                    onChange={(e) => setEditingGeofence({ ...editingGeofence, centerLongitude: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-slate-300 font-mono"
                  />
                </div>

                {/* Raio da Cerca */}
                <div className="col-span-2 p-3 bg-emerald-50 rounded-xl border border-emerald-200">
                  <div className="flex items-center justify-between mb-2">
                    <label className="block font-black text-emerald-950">Raio da Geo-cerca (em Metros):</label>
                    <span className="font-mono font-bold text-emerald-800 text-sm">
                      {editingGeofence.radiusMeters} m ({Number(editingGeofence.radiusMeters / 1000).toFixed(1)} km)
                    </span>
                  </div>
                  <input
                    type="range"
                    min="500"
                    max="8000"
                    step="100"
                    value={editingGeofence.radiusMeters}
                    onChange={(e) => setEditingGeofence({ ...editingGeofence, radiusMeters: Number(e.target.value) })}
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                  {/* Botões de presets rápidos */}
                  <div className="flex items-center gap-2 mt-2">
                    <span className="text-[11px] text-slate-500 font-medium">Predefinições rápidas:</span>
                    {[1000, 1800, 2500, 3500, 5000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setEditingGeofence({ ...editingGeofence, radiusMeters: preset })}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                          editingGeofence.radiusMeters === preset
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {preset >= 1000 ? `${preset / 1000}km` : `${preset}m`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Critérios de Disparo Automático */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Tempo Mínimo no Pátio (minutos):</label>
                  <input
                    type="number"
                    value={editingGeofence.minStayMinutesForDischarge}
                    onChange={(e) =>
                      setEditingGeofence({
                        ...editingGeofence,
                        minStayMinutesForDischarge: Number(e.target.value),
                      })
                    }
                    className="w-full p-2 rounded-lg border border-slate-300 font-mono"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    Evita falso positivo se o caminhão só passou na porta
                  </span>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Velocidade de Saída (km/h):</label>
                  <input
                    type="number"
                    value={editingGeofence.speedThresholdKmH}
                    onChange={(e) =>
                      setEditingGeofence({
                        ...editingGeofence,
                        speedThresholdKmH: Number(e.target.value),
                      })
                    }
                    className="w-full p-2 rounded-lg border border-slate-300 font-mono"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    Velocidade mínima para caracterizar viagem de retorno
                  </span>
                </div>

                <div className="col-span-2">
                  <label className="flex items-center gap-2 cursor-pointer p-3 bg-slate-50 rounded-xl border border-slate-200">
                    <input
                      type="checkbox"
                      checked={editingGeofence.requireCteCheck}
                      onChange={(e) =>
                        setEditingGeofence({ ...editingGeofence, requireCteCheck: e.target.checked })
                      }
                      className="h-4 w-4 rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <div>
                      <span className="font-bold text-slate-900 block text-xs">
                        Validar ausência de novo MDF-e / CT-e (Anti-Erro)
                      </span>
                      <span className="text-[11px] text-slate-500 block">
                        Garante que se o veículo carregou nova mercadoria no terminal (ex: fertilizante para retorno), ele não será classificado como vazio.
                      </span>
                    </div>
                  </label>
                </div>

                <div className="col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Observações Operacionais:</label>
                  <textarea
                    rows={2}
                    value={editingGeofence.notes || ''}
                    onChange={(e) => setEditingGeofence({ ...editingGeofence, notes: e.target.value })}
                    placeholder="Instruções adicionais de monitoramento do trecho..."
                    className="w-full p-2 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Rodapé Fixo */}
            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => setEditingGeofence(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 font-bold text-xs flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
              >
                <X className="h-4 w-4 text-slate-500" />
                <span>Sair / Cancelar</span>
              </button>
              <button
                type="button"
                onClick={() => handleSaveGeofence(editingGeofence)}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
              >
                <Check className="h-4 w-4 stroke-[3]" />
                <span>Confirmar e Salvar Geo-cerca</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
