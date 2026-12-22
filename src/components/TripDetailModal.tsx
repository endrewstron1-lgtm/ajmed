import React, { useState, useEffect, useRef } from 'react';
import { Trip, TripStatus, UserRole, OFFICIAL_REGIONS } from '../types';
import {
  APIProvider,
  Map,
  AdvancedMarker,
  Pin,
  InfoWindow,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  X,
  Clock,
  MapPin,
  Truck,
  Fuel,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  ShieldCheck,
  Edit3,
  Calendar,
  Save,
  Navigation,
} from 'lucide-react';

interface TripDetailModalProps {
  trip: Trip | null;
  onClose: () => void;
  onTransitionState: (targetState: TripStatus, payload: any) => Promise<void>;
  onManualUpdate: (updates: Partial<Trip>, reason: string) => Promise<void>;
  currentRole: UserRole;
}

const LIFECYCLE_STEPS: { state: TripStatus; label: string }[] = [
  { state: 'PLANEJADA', label: 'Planejada' },
  { state: 'CARREGADA', label: 'Carregada' },
  { state: 'EM_DESLOCAMENTO_CARREGADO', label: 'Em Rota Carregado' },
  { state: 'AGUARDANDO_DESCARGA', label: 'Aguard. Descarga' },
  { state: 'DESCARREGADA', label: 'Descarregada' },
  { state: 'EM_DESLOCAMENTO_VAZIO', label: 'Em Rota Vazio' },
  { state: 'FINALIZADA', label: 'Finalizada' },
];

export const TripDetailModal: React.FC<TripDetailModalProps> = ({
  trip,
  onClose,
  onTransitionState,
  onManualUpdate,
  currentRole,
}) => {
  if (!trip) return null;

  const [activeTab, setActiveTab] = useState<'details' | 'timeline' | 'map' | 'transition' | 'manualEdit'>('details');
  const [selectedMapEvent, setSelectedMapEvent] = useState<any | null>(null);
  const [targetState, setTargetState] = useState<TripStatus>('FINALIZADA');
  const [newOdometer, setNewOdometer] = useState<string>(String(trip.finalOdometer || trip.initialOdometer + 100));
  const [newLocation, setNewLocation] = useState<string>(trip.destinationCity);
  const [transitionNotes, setTransitionNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Estados para Edição Manual com Justificativa
  const [editKmLoaded, setEditKmLoaded] = useState<number>(trip.kmLoaded);
  const [editKmEmpty, setEditKmEmpty] = useState<number>(trip.kmEmpty);
  const [editLiters, setEditLiters] = useState<number>(trip.litersConsumed);
  const [editArla, setEditArla] = useState<number>(trip.arlaConsumed || 0);
  const [editOperationalRegion, setEditOperationalRegion] = useState<string>(trip.operationalRegion || 'MATO GROSSO');
  const [editReason, setEditReason] = useState<string>('');

  const handleTransitionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setIsSubmitting(true);
    try {
      await onTransitionState(targetState, {
        odometer: Number(newOdometer),
        location: newLocation,
        actor: `Usuário (${currentRole})`,
        notes: transitionNotes,
      });
      setActiveTab('timeline');
    } catch (err: any) {
      setActionError(err.message || 'Falha na transição de estado');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editReason || editReason.trim().length < 5) {
      setActionError('O motivo da alteração é obrigatório para manter o registro na auditoria.');
      return;
    }
    setActionError(null);
    setIsSubmitting(true);
    try {
      await onManualUpdate(
        {
          kmLoaded: Number(editKmLoaded),
          kmEmpty: Number(editKmEmpty),
          kmTotal: Number(editKmLoaded) + Number(editKmEmpty),
          litersConsumed: Number(editLiters),
          arlaConsumed: Number(editArla),
          operationalRegion: editOperationalRegion as any,
        },
        editReason
      );
      setActiveTab('details');
    } catch (err: any) {
      setActionError(err.message || 'Falha ao salvar edição manual');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getStepIndex = (state: TripStatus) => {
    const idx = LIFECYCLE_STEPS.findIndex((s) => s.state === state);
    return idx !== -1 ? idx : 0;
  };

  const currentStepIndex = getStepIndex(trip.status);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Header */}
        <div className="bg-slate-900 px-6 py-4 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-emerald-600 flex items-center justify-center text-white font-bold">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-lg">{trip.tripCode}</span>
                <span className="text-xs bg-slate-800 px-2 py-0.5 rounded text-slate-300 font-mono">
                  {trip.vehiclePlate}
                </span>
                <span className="text-xs bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded font-medium">
                  {trip.status}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {trip.originCity}/{trip.originState} → {trip.destinationCity}/{trip.destinationState} • {trip.driverName}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Lifecycle Stepper Bar */}
        <div className="bg-slate-50 px-6 py-3 border-b border-slate-200 overflow-x-auto">
          <div className="flex items-center justify-between min-w-[600px] gap-2">
            {LIFECYCLE_STEPS.map((step, idx) => {
              const isDone = idx <= currentStepIndex;
              const isCurrent = idx === currentStepIndex;
              return (
                <div key={step.state} className="flex items-center gap-1.5 flex-1">
                  <div
                    className={`h-6 w-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                      isCurrent
                        ? 'bg-emerald-600 text-white ring-2 ring-emerald-300'
                        : isDone
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-200 text-slate-500'
                    }`}
                  >
                    {idx + 1}
                  </div>
                  <span
                    className={`text-[11px] font-medium truncate ${
                      isCurrent ? 'text-emerald-800 font-bold' : isDone ? 'text-slate-800' : 'text-slate-400'
                    }`}
                  >
                    {step.label}
                  </span>
                  {idx < LIFECYCLE_STEPS.length - 1 && (
                    <ChevronRight className="h-3 w-3 text-slate-300 shrink-0" />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Modal Navigation Tabs */}
        <div className="flex border-b border-slate-200 px-6 text-xs font-semibold text-slate-600 bg-white">
          <button
            onClick={() => setActiveTab('details')}
            className={`py-3 px-4 border-b-2 transition-colors ${
              activeTab === 'details' ? 'border-emerald-600 text-emerald-800' : 'border-transparent hover:text-slate-900'
            }`}
          >
            Dados & Indicadores Oficiais
          </button>
          <button
            onClick={() => setActiveTab('timeline')}
            className={`py-3 px-4 border-b-2 transition-colors ${
              activeTab === 'timeline' ? 'border-emerald-600 text-emerald-800' : 'border-transparent hover:text-slate-900'
            }`}
          >
            Linha do Tempo ({trip.statusTimeline?.length || 0} eventos)
          </button>
          <button
            onClick={() => setActiveTab('map')}
            className={`py-3 px-4 border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'map' ? 'border-emerald-600 text-emerald-800 font-bold' : 'border-transparent hover:text-slate-900'
            }`}
          >
            <Navigation className="h-3.5 w-3.5 text-emerald-600" />
            Rastreamento Google Maps
          </button>
          <button
            onClick={() => setActiveTab('transition')}
            className={`py-3 px-4 border-b-2 transition-colors ${
              activeTab === 'transition' ? 'border-emerald-600 text-emerald-800' : 'border-transparent hover:text-slate-900'
            }`}
          >
            Avançar Estado Operacional
          </button>
          {currentRole !== 'MOTORISTA' && currentRole !== 'SOMENTE_LEITURA' && (
            <button
              onClick={() => setActiveTab('manualEdit')}
              className={`py-3 px-4 border-b-2 transition-colors ${
                activeTab === 'manualEdit' ? 'border-emerald-600 text-emerald-800' : 'border-transparent hover:text-slate-900'
              }`}
            >
              Edição Manual Auditada
            </button>
          )}
        </div>

        {/* Modal Body */}
        <div className="p-6 max-h-[60vh] overflow-y-auto">
          {actionError && (
            <div className="mb-4 bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-xl text-xs flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
              <span>{actionError}</span>
            </div>
          )}

          {/* TAB: DETAILS */}
          {activeTab === 'details' && (
            <div className="space-y-6">
              {/* Alerta de Anomalia se houver */}
              {trip.anomalies && trip.anomalies.length > 0 && (
                <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 text-amber-900 text-xs">
                  <span className="font-bold flex items-center gap-1.5 text-amber-800 mb-2">
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                    Inconsistências Detectadas pelo Sistema
                  </span>
                  <div className="space-y-1.5 pl-5 list-disc">
                    {trip.anomalies.map((anom) => (
                      <div key={anom.id} className="text-slate-800">
                        <strong className="text-rose-700">[{anom.severity}]</strong> {anom.description}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Grid de Métricas Principais */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <span className="text-[11px] text-slate-500 block">KM Carregado</span>
                  <span className="text-base font-bold text-slate-900 mt-0.5 block">{trip.kmLoaded} km</span>
                  <span className="text-[10px] text-slate-400">Hodômetro verificado</span>
                </div>
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <span className="text-[11px] text-slate-500 block">KM Vazio</span>
                  <span className="text-base font-bold text-slate-900 mt-0.5 block">{trip.kmEmpty} km</span>
                  <span className="text-[10px] text-slate-400">Retorno descarregado</span>
                </div>
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <span className="text-[11px] text-slate-500 block">KM Total</span>
                  <span className="text-base font-bold text-slate-900 mt-0.5 block">{trip.kmTotal} km</span>
                  <span className="text-[10px] text-slate-400">Soma contínua da viagem</span>
                </div>
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <span className="text-[11px] text-slate-500 block">Consumo Diesel</span>
                  <span className="text-base font-bold text-slate-900 mt-0.5 block">{trip.litersConsumed} L</span>
                  <span className="text-[10px] text-slate-400">Arla: {trip.arlaConsumed || 0} L</span>
                </div>
              </div>

              {/* Box de Eficiência & Médias */}
              <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-4">
                <h4 className="text-xs font-bold text-emerald-950 uppercase tracking-wider mb-3">
                  Resultado do Motor de Cálculo de Eficiência
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                  <div>
                    <span className="text-slate-500 block">Média Realizada</span>
                    <span className="text-lg font-bold text-slate-900">{trip.realizedAverage.toFixed(3)} km/l</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Média Esperada (Ponderada)</span>
                    <span className="text-lg font-bold text-slate-700">{trip.expectedAverage.toFixed(3)} km/l</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Eficiência (Meta 100%)</span>
                    <span className="text-lg font-bold text-emerald-700">{trip.efficiencyResult100.toFixed(1)}%</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Economia de Combustível</span>
                    <span className={`text-lg font-bold ${trip.dieselSavedLitres >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                      {trip.dieselSavedLitres >= 0 ? `+${trip.dieselSavedLitres} L` : `${trip.dieselSavedLitres} L`}
                    </span>
                    <span className="text-[10px] text-slate-500 block">
                      {trip.dieselSavedValue >= 0 ? `R$ +${trip.dieselSavedValue.toFixed(2)}` : `R$ ${trip.dieselSavedValue.toFixed(2)}`}
                    </span>
                  </div>
                </div>
              </div>

              {/* Informações Cadastrais e Rastreamento */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="border border-slate-200 rounded-xl p-4 space-y-2">
                  <h5 className="font-bold text-slate-900 text-xs">Dados Operacionais</h5>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">Modelo:</span>
                    <span className="font-medium text-slate-800">{trip.vehicleModelName}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">Região Operacional:</span>
                    <span className="font-bold text-amber-900 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 uppercase text-[10px]">
                      {trip.operationalRegion || 'MATO GROSSO'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">Hodômetro Inicial:</span>
                    <span className="font-medium font-mono text-slate-800">{trip.initialOdometer} km</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">Hodômetro Final:</span>
                    <span className="font-medium font-mono text-slate-800">{trip.finalOdometer || 'Em andamento'}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">Tipo de Carga / Peso:</span>
                    <span className="font-medium text-slate-800">{trip.cargoType} ({trip.cargoWeightTons} t)</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-500">Origem do Hodômetro:</span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 font-semibold text-slate-700">{trip.odometerSource}</span>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl p-4 space-y-2">
                  <h5 className="font-bold text-slate-900 text-xs">Conformidade e Legado</h5>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">Bônus Calculado:</span>
                    <span className="font-bold text-emerald-700">R$ {trip.driverValueBonus?.toFixed(2) || '0.00'}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">Distância GPS (SIGhRA):</span>
                    <span className="font-medium text-slate-800">{trip.gpsDistanceKm || trip.kmTotal} km ({trip.gpsReliability || 100}% confiabilidade)</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">Sistema Origem:</span>
                    <span className="font-medium text-slate-800">{trip.sourceSystem}</span>
                  </div>
                  {trip.legacyBenchmark && (
                    <div className="pt-2 text-[11px] text-slate-600 bg-slate-50 p-2 rounded">
                      <span className="font-semibold block text-slate-800">Comparativo Planilha Legada:</span>
                      Média antiga: {trip.legacyBenchmark.legacyRealizedAvg} km/l (Dif: {trip.legacyBenchmark.differencePct}%)
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB: TIMELINE */}
          {activeTab === 'timeline' && (
            <div className="space-y-4">
              <p className="text-xs text-slate-500">
                Linha do tempo oficial com registro cronológico de estados, hodômetros e geolocalização.
              </p>
              <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
                {trip.statusTimeline?.map((item, idx) => (
                  <div key={item.id || idx} className="relative">
                    <div className="absolute -left-6 top-1 h-5 w-5 rounded-full bg-emerald-500 border-4 border-white shadow-xs"></div>
                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-slate-900">{item.state}</span>
                        <span className="text-[11px] text-slate-500 font-mono">
                          {new Date(item.timestamp).toLocaleString('pt-BR')}
                        </span>
                      </div>
                      <div className="text-slate-600 space-y-0.5">
                        <div className="flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-slate-400" />
                          <span>{item.location || 'Localização não registrada'}</span>
                        </div>
                        {item.odometer && (
                          <div className="flex items-center gap-1 font-mono text-[11px] text-slate-700">
                            <span>Hodômetro: <strong>{item.odometer} km</strong></span>
                          </div>
                        )}
                        <div className="text-[10px] text-slate-400 pt-1">
                          Registrado por: <strong>{item.actor}</strong> ({item.source})
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB: GOOGLE MAPS */}
          {activeTab === 'map' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
                <div>
                  <span className="font-bold text-slate-900 block">
                    Trajeto Georreferenciado • Google Maps Platform
                  </span>
                  <span className="text-slate-500">
                    Origem: {trip.originCity}/{trip.originState} → Destino: {trip.destinationCity}/{trip.destinationState}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold text-[11px]">
                    Carregado: {trip.kmLoaded} km
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[11px]">
                    Vazio: {trip.kmEmpty} km
                  </span>
                </div>
              </div>

              <div className="w-full h-80 rounded-2xl overflow-hidden border border-slate-300 relative shadow-inner">
                <APIProvider apiKey={(import.meta as any).env?.VITE_GOOGLE_MAPS_API_KEY || 'AIzaSyDlo_c-Zvwb7aWsiINeJfq7wu6RBoue1Ko'} libraries={['marker']}>
                  <Map
                    mapId="DEMO_MAP_ID"
                    defaultCenter={
                      trip.telemetryEvents && trip.telemetryEvents.length > 0
                        ? { lat: trip.telemetryEvents[Math.floor(trip.telemetryEvents.length / 2)].latitude, lng: trip.telemetryEvents[Math.floor(trip.telemetryEvents.length / 2)].longitude }
                        : { lat: -16.7282, lng: -43.8644 }
                    }
                    defaultZoom={6}
                    gestureHandling="greedy"
                    internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                    className="w-full h-full"
                  >
                    {trip.telemetryEvents?.map((tel, idx) => (
                      <AdvancedMarker
                        key={tel.id || idx}
                        position={{ lat: tel.latitude, lng: tel.longitude }}
                        onClick={() => setSelectedMapEvent(tel)}
                        title={`${tel.city}/${tel.state}: ${tel.event}`}
                      >
                        <Pin
                          background={idx === 0 ? '#16a34a' : idx === (trip.telemetryEvents?.length || 1) - 1 ? '#7c3aed' : '#2563eb'}
                          borderColor="#ffffff"
                          glyphColor="#ffffff"
                          glyphText={String(idx + 1)}
                        />
                      </AdvancedMarker>
                    ))}

                    {selectedMapEvent && (
                      <InfoWindow
                        position={{ lat: selectedMapEvent.latitude, lng: selectedMapEvent.longitude }}
                        onCloseClick={() => setSelectedMapEvent(null)}
                      >
                        <div className="p-1.5 max-w-xs text-xs text-slate-900">
                          <strong className="block font-bold">{selectedMapEvent.city} - {selectedMapEvent.state}</strong>
                          <span className="text-slate-600 block">{selectedMapEvent.event}</span>
                          <span className="font-mono text-emerald-700 font-semibold block mt-1">
                            Hodômetro: {selectedMapEvent.odometer} km
                          </span>
                          {selectedMapEvent.macro && (
                            <span className="text-[10px] text-slate-500 font-mono block">
                              {selectedMapEvent.macro}
                            </span>
                          )}
                        </div>
                      </InfoWindow>
                    )}
                  </Map>
                </APIProvider>
              </div>

              {/* Tabela Resumo dos Pontos de Rota */}
              {trip.telemetryEvents && trip.telemetryEvents.length > 0 && (
                <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
                  <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 font-bold text-slate-700">
                    Pontos de Telemetria e Registro SIGhRA ({trip.telemetryEvents.length} posições)
                  </div>
                  <div className="divide-y divide-slate-100 max-h-40 overflow-y-auto">
                    {trip.telemetryEvents.map((pt, i) => (
                      <div
                        key={pt.id || i}
                        onClick={() => setSelectedMapEvent(pt)}
                        className="px-3 py-2 flex items-center justify-between hover:bg-slate-50 cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-2">
                          <span className="h-5 w-5 rounded-full bg-slate-200 text-slate-700 font-mono text-[10px] flex items-center justify-center font-bold">
                            {i + 1}
                          </span>
                          <div>
                            <strong className="text-slate-900">{pt.city}/{pt.state}</strong>
                            <span className="text-slate-500 text-[11px] block">{pt.event}</span>
                          </div>
                        </div>
                        <div className="text-right font-mono text-[11px]">
                          <span className="text-slate-800 font-bold">{pt.odometer} km</span>
                          <span className="text-slate-400 block text-[10px]">{new Date(pt.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB: TRANSITION STATE */}
          {activeTab === 'transition' && (
            <form onSubmit={handleTransitionSubmit} className="space-y-4 text-xs">
              <div className="bg-blue-50 border border-blue-200 p-3 rounded-xl text-blue-900">
                <span className="font-bold block mb-1">Avanço de Ciclo de Vida da Viagem</span>
                A transição executa as validações da Máquina de Estados (ex: não permite hodômetro menor que o anterior nem pulo de estados não permitidos).
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Próximo Estado Desejado:</label>
                <select
                  value={targetState}
                  onChange={(e) => setTargetState(e.target.value as TripStatus)}
                  className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-xs text-slate-800 focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="AGUARDANDO_CARREGAMENTO">AGUARDANDO_CARREGAMENTO</option>
                  <option value="CARREGADA">CARREGADA</option>
                  <option value="EM_DESLOCAMENTO_CARREGADO">EM_DESLOCAMENTO_CARREGADO</option>
                  <option value="AGUARDANDO_DESCARGA">AGUARDANDO_DESCARGA</option>
                  <option value="DESCARREGADA">DESCARREGADA</option>
                  <option value="VAZIA">VAZIA</option>
                  <option value="EM_DESLOCAMENTO_VAZIO">EM_DESLOCAMENTO_VAZIO</option>
                  <option value="FINALIZADA">FINALIZADA</option>
                  <option value="CANCELADA">CANCELADA</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Novo Hodômetro Registrado (km):</label>
                  <input
                    type="number"
                    value={newOdometer}
                    onChange={(e) => setNewOdometer(e.target.value)}
                    required
                    className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs font-mono"
                  />
                  <span className="text-[10px] text-slate-400">Anterior: {trip.finalOdometer || trip.initialOdometer} km</span>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Localização Atual / Ponto:</label>
                  <input
                    type="text"
                    value={newLocation}
                    onChange={(e) => setNewLocation(e.target.value)}
                    required
                    className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Observações da Transição:</label>
                <textarea
                  rows={2}
                  value={transitionNotes}
                  onChange={(e) => setTransitionNotes(e.target.value)}
                  placeholder="Ex: Chegada no terminal validada via telemetria e macro do motorista..."
                  className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-medium hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700 shadow-sm disabled:opacity-50"
                >
                  {isSubmitting ? 'Validando...' : 'Confirmar Transição'}
                </button>
              </div>
            </form>
          )}

          {/* TAB: MANUAL EDIT AUDITED */}
          {activeTab === 'manualEdit' && (
            <form onSubmit={handleManualSubmit} className="space-y-4 text-xs">
              <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl text-amber-900">
                <span className="font-bold flex items-center gap-1 mb-1">
                  <ShieldCheck className="h-4 w-4 text-amber-600" />
                  Auditoria Obrigatória de Edição Manual (Seção 25)
                </span>
                Qualquer intervenção manual será gravada no log de auditoria com seu perfil, carimbo de data/hora e justificativa.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Região Operacional (Metas Regionais):</label>
                  <select
                    value={editOperationalRegion}
                    onChange={(e) => setEditOperationalRegion(e.target.value)}
                    className="w-full bg-white border border-amber-300 rounded-lg p-2 text-xs font-bold text-amber-900"
                  >
                    {OFFICIAL_REGIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ARLA 32 Consumido (L):</label>
                  <input
                    type="number"
                    value={editArla}
                    onChange={(e) => setEditArla(Number(e.target.value))}
                    className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">KM Carregado:</label>
                  <input
                    type="number"
                    value={editKmLoaded}
                    onChange={(e) => setEditKmLoaded(Number(e.target.value))}
                    className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">KM Vazio:</label>
                  <input
                    type="number"
                    value={editKmEmpty}
                    onChange={(e) => setEditKmEmpty(Number(e.target.value))}
                    className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Diesel Consumido (L):</label>
                  <input
                    type="number"
                    value={editLiters}
                    onChange={(e) => setEditLiters(Number(e.target.value))}
                    className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Motivo da Alteração <span className="text-rose-600">* (Obrigatório para Auditoria)</span>:
                </label>
                <textarea
                  rows={3}
                  required
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="Explique detalhadamente o motivo da correção (ex: CT-e complementar confirmou descarga em outro ponto, divergência de cupom fiscal)..."
                  className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-xs text-slate-800 focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-medium hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700 shadow-sm flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  {isSubmitting ? 'Salvando...' : 'Salvar com Auditoria'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
