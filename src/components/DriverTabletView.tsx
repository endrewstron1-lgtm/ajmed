import React, { useState } from 'react';
import { Trip, TripStatus, Vehicle, Driver } from '../types';
import {
  Truck,
  MapPin,
  Clock,
  Gauge,
  CheckCircle2,
  AlertTriangle,
  Wifi,
  WifiOff,
  Send,
  Navigation,
  Fuel,
  Sun,
  Moon,
  Maximize2,
  Minimize2,
  ChevronRight,
  ShieldAlert,
} from 'lucide-react';

interface DriverTabletViewProps {
  currentTrip: Trip | undefined;
  trips?: Trip[];
  vehicles?: Vehicle[];
  drivers?: Driver[];
  onDriverAction: (action: string, odo: number, notes?: string) => Promise<void>;
  onSelectTrip?: (trip: Trip) => void;
}

// Formatação amigável das etapas para cabine (evita enums crus com underscore e proporções distorcidas)
export function formatTripStatus(status: TripStatus | string | undefined): { label: string; color: string } {
  if (!status) return { label: 'Disponível', color: 'text-slate-300 bg-slate-800' };

  switch (status) {
    case 'PLANEJADA':
      return { label: 'Viagem Planejada', color: 'text-sky-300 bg-sky-950/70 border-sky-600/40' };
    case 'CARREGANDO':
      return { label: 'Em Carregamento', color: 'text-amber-300 bg-amber-950/70 border-amber-600/40' };
    case 'CARREGADA':
      return { label: 'Carga Pronta', color: 'text-emerald-300 bg-emerald-950/70 border-emerald-600/40' };
    case 'EM_DESLOCAMENTO_CARREGADO':
      return { label: 'Em Viagem Carregada', color: 'text-emerald-300 bg-emerald-950/80 border-emerald-500/50' };
    case 'AGUARDANDO_DESCARGA':
      return { label: 'Fila de Descarga', color: 'text-amber-300 bg-amber-950/70 border-amber-500/40' };
    case 'DESCARREGANDO':
      return { label: 'Descarregando Carga', color: 'text-indigo-300 bg-indigo-950/70 border-indigo-500/40' };
    case 'DESCARREGADA':
      return { label: 'Descarga Concluída', color: 'text-blue-300 bg-blue-950/70 border-blue-500/40' };
    case 'EM_DESLOCAMENTO_VAZIO':
      return { label: 'Em Retorno Vazio', color: 'text-amber-300 bg-amber-950/80 border-amber-500/50' };
    case 'FINALIZADA':
      return { label: 'Viagem Finalizada', color: 'text-slate-300 bg-slate-800 border-slate-700' };
    case 'CANCELADA':
      return { label: 'Cancelada', color: 'text-rose-300 bg-rose-950/70 border-rose-600/40' };
    default:
      return { label: String(status).replace(/_/g, ' '), color: 'text-slate-300 bg-slate-800' };
  }
}

export const DriverTabletView: React.FC<DriverTabletViewProps> = ({
  currentTrip,
  trips = [],
  vehicles = [],
  drivers = [],
  onDriverAction,
  onSelectTrip,
}) => {
  const [currentOdometer, setCurrentOdometer] = useState<number>(
    currentTrip ? (currentTrip.finalOdometer || currentTrip.initialOdometer) : 182430
  );
  const [reportNote, setReportNote] = useState<string>('');
  const [isReporting, setIsReporting] = useState<boolean>(false);
  const [isRefueling, setIsRefueling] = useState<boolean>(false);
  const [refuelLiters, setRefuelLiters] = useState<number>(250);
  const [refuelStation, setRefuelStation] = useState<string>('Posto RodoRede Graal');
  const [isOffline, setIsOffline] = useState<boolean>(false);
  const [isNightMode, setIsNightMode] = useState<boolean>(true);
  const [isBezelMaximized, setIsBezelMaximized] = useState<boolean>(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const statusInfo = formatTripStatus(currentTrip?.status);

  const handleActionClick = async (action: string) => {
    try {
      await onDriverAction(action, currentOdometer, reportNote);
      setFeedbackMessage(`Etapa confirmada: ${action}`);
      setReportNote('');
      setIsReporting(false);
      setIsRefueling(false);
      setTimeout(() => setFeedbackMessage(null), 4000);
    } catch (err: any) {
      setFeedbackMessage(`Aviso: ${err.message}`);
    }
  };

  const handleRefuelSubmit = async () => {
    try {
      await onDriverAction(`ABASTECIMENTO: ${refuelLiters}L no ${refuelStation}`, currentOdometer, `Abastecido ${refuelLiters} litros`);
      setFeedbackMessage(`Abastecimento de ${refuelLiters}L registrado com sucesso.`);
      setIsRefueling(false);
      setTimeout(() => setFeedbackMessage(null), 4000);
    } catch (err: any) {
      setFeedbackMessage(`Erro: ${err.message}`);
    }
  };

  return (
    <div className="space-y-4">
      {/* Barra de Controles de Apresentação do Tablet */}
      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-800">Tablet dos Caminhões (Cabine)</span>
          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold text-[11px]">
            Interface Touch Veicular
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Seletor de Viagem Ativa */}
          {trips.length > 0 && onSelectTrip && (
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">Caminhão:</span>
              <select
                value={currentTrip?.id || ''}
                onChange={(e) => {
                  const t = trips.find((item) => item.id === e.target.value);
                  if (t) {
                    onSelectTrip(t);
                    setCurrentOdometer(t.finalOdometer || t.initialOdometer);
                  }
                }}
                className="bg-slate-50 border border-slate-300 rounded-md px-2 py-1 text-xs font-semibold text-slate-800"
              >
                {trips.slice(0, 15).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.vehiclePlate} • {t.driverName.split(' ')[0]} ({t.originCity} → {t.destinationCity})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Alternador Modo Noturno / Dia da Cabine */}
          <button
            onClick={() => setIsNightMode(!isNightMode)}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium"
            title="Alterna contraste para direção noturna"
          >
            {isNightMode ? <Sun className="h-3.5 w-3.5 text-amber-500" /> : <Moon className="h-3.5 w-3.5 text-slate-600" />}
            <span>{isNightMode ? 'Modo Dia' : 'Modo Noturno'}</span>
          </button>

          {/* Maximizar tela */}
          <button
            onClick={() => setIsBezelMaximized(!isBezelMaximized)}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-800 text-white hover:bg-slate-700 font-medium"
          >
            {isBezelMaximized ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span>{isBezelMaximized ? 'Janela Normal' : 'Tela Cheia do Tablet'}</span>
          </button>
        </div>
      </div>

      {/* MOLDURA FÍSICA DO TABLET DE CABINE (Estilo Tablet Robusto de Transporte) */}
      <div
        className={`mx-auto transition-all ${
          isBezelMaximized ? 'w-full' : 'max-w-4xl'
        } p-3 sm:p-5 rounded-3xl bg-slate-950 border-8 sm:border-[12px] border-slate-900 shadow-2xl`}
      >
        {/* Câmera frontal e sensor do tablet físico */}
        <div className="flex justify-center items-center pb-2.5">
          <div className="h-2 w-12 bg-slate-800 rounded-full flex items-center justify-center gap-2">
            <div className="h-1.5 w-1.5 rounded-full bg-slate-900"></div>
            <div className="h-1 w-1 rounded-full bg-slate-700"></div>
          </div>
        </div>

        {/* TELA INTERNA DO TABLET */}
        <div
          className={`rounded-2xl p-4 sm:p-6 transition-colors ${
            isNightMode ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-900'
          }`}
        >
          {/* Barra Superior do Sistema Operacional do Tablet */}
          <div
            className={`flex items-center justify-between pb-3 border-b text-xs ${
              isNightMode ? 'border-slate-800 text-slate-400' : 'border-slate-300 text-slate-600'
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500"></span>
              <span className="font-bold tracking-wide">AJ - MÉDIA • TABLET DE CABINE</span>
              <span className="opacity-40">•</span>
              <span className="font-mono font-medium">{currentTrip?.driverName || 'Motorista Titular'}</span>
            </div>

            <div className="flex items-center gap-3 font-mono text-[11px]">
              <button
                onClick={() => setIsOffline(!isOffline)}
                className={`flex items-center gap-1 px-2 py-0.5 rounded ${
                  isOffline
                    ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                    : 'text-emerald-400 font-bold'
                }`}
              >
                {isOffline ? <WifiOff className="h-3.5 w-3.5" /> : <Wifi className="h-3.5 w-3.5" />}
                <span>{isOffline ? 'OFFLINE' : '4G / GPS OK'}</span>
              </button>
              <span>{new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
            </div>
          </div>

          {/* Mensagem de confirmação */}
          {feedbackMessage && (
            <div className="mt-3 p-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{feedbackMessage}</span>
            </div>
          )}

          {/* BLOCO PRINCIPAL DA VIAGEM EM CURSO */}
          {currentTrip ? (
            <div className="py-4 space-y-5">
              {/* GRID COM INFORMAÇÕES PROPORCIONAIS E SEM CORTES DE TEXTO (Ajustado conforme imagem) */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {/* 1. Placa & Prefixo */}
                <div
                  className={`p-3 rounded-xl border text-center flex flex-col justify-center ${
                    isNightMode ? 'bg-slate-800/80 border-slate-700' : 'bg-white border-slate-200'
                  }`}
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                    Caminhão
                  </span>
                  <span className="text-base sm:text-lg font-black font-mono tracking-tight block">
                    {currentTrip.vehiclePlate}
                  </span>
                  <span className="text-[11px] text-slate-400 truncate mt-0.5">
                    {currentTrip.vehicleModelName}
                  </span>
                </div>

                {/* 2. Origem */}
                <div
                  className={`p-3 rounded-xl border text-center flex flex-col justify-center ${
                    isNightMode ? 'bg-slate-800/80 border-slate-700' : 'bg-white border-slate-200'
                  }`}
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                    Origem
                  </span>
                  <span className="text-sm sm:text-base font-bold truncate block">
                    {currentTrip.originCity}
                  </span>
                  <span className="text-[11px] text-slate-400">{currentTrip.originState}</span>
                </div>

                {/* 3. Destino */}
                <div
                  className={`p-3 rounded-xl border text-center flex flex-col justify-center ${
                    isNightMode ? 'bg-slate-800/80 border-slate-700' : 'bg-white border-slate-200'
                  }`}
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                    Destino
                  </span>
                  <span className="text-sm sm:text-base font-bold truncate block">
                    {currentTrip.destinationCity}
                  </span>
                  <span className="text-[11px] text-slate-400">{currentTrip.destinationState}</span>
                </div>

                {/* 4. ESTADO ATUAL (CORRIGIDO: proporcional, sem corte, texto quebrado limpo e legível) */}
                <div
                  className={`p-3 rounded-xl border text-center flex flex-col justify-between items-center ${
                    isNightMode ? 'bg-slate-800/80 border-slate-700' : 'bg-white border-slate-200'
                  }`}
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Estado Atual
                  </span>
                  <div
                    className={`w-full px-2 py-1.5 rounded-lg border text-xs sm:text-sm font-bold tracking-normal leading-tight text-center ${statusInfo.color}`}
                  >
                    {statusInfo.label}
                  </div>
                </div>
              </div>

              {/* CONFERÊNCIA DE HODÔMETRO DE CABINE COM BOTÕES GRANDES */}
              <div
                className={`p-4 rounded-xl border flex flex-col sm:flex-row items-center justify-between gap-4 ${
                  isNightMode ? 'bg-slate-800/50 border-slate-700' : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <div className="h-11 w-11 rounded-xl bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
                    <Gauge className="h-6 w-6" />
                  </div>
                  <div>
                    <span className="text-xs font-bold block">Hodômetro Atual de Painel:</span>
                    <span className="text-[11px] text-slate-400">
                      KM Anterior gravado: {currentTrip.initialOdometer} km
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                  <button
                    onClick={() => setCurrentOdometer((prev) => Math.max(0, prev - 10))}
                    className="h-11 w-11 rounded-lg bg-slate-700 hover:bg-slate-600 text-white font-bold text-base flex items-center justify-center active:scale-95"
                  >
                    -10
                  </button>
                  <input
                    type="number"
                    value={currentOdometer}
                    onChange={(e) => setCurrentOdometer(Number(e.target.value))}
                    className="h-11 w-36 sm:w-44 px-3 rounded-lg border-2 border-emerald-500 bg-slate-950 font-mono font-black text-xl text-emerald-400 text-right focus:outline-none"
                  />
                  <span className="font-bold text-xs text-slate-400">KM</span>
                  <button
                    onClick={() => setCurrentOdometer((prev) => prev + 10)}
                    className="h-11 w-11 rounded-lg bg-slate-700 hover:bg-slate-600 text-white font-bold text-base flex items-center justify-center active:scale-95"
                  >
                    +10
                  </button>
                </div>
              </div>

              {/* BOTÕES DE ACIONAMENTO DE ETAPAS (Grandes, para toque seguro na cabine) */}
              <div className="space-y-2.5">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
                  Ações Operacionais da Viagem:
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    onClick={() => handleActionClick('Confirmar Carregamento')}
                    className="p-4 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-98 border border-slate-700 font-bold text-sm text-left flex items-center justify-between text-white"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-lg bg-slate-700 flex items-center justify-center text-emerald-400 font-bold text-sm">
                        1
                      </div>
                      <span>Confirmar Carregamento</span>
                    </div>
                    <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                  </button>

                  <button
                    onClick={() => handleActionClick('Iniciar Viagem Carregada')}
                    className="p-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-98 font-bold text-sm text-left flex items-center justify-between text-white shadow-lg shadow-emerald-950/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-lg bg-emerald-700 flex items-center justify-center text-white font-bold text-sm">
                        2
                      </div>
                      <span>Iniciar Viagem Carregada</span>
                    </div>
                    <Navigation className="h-5 w-5 text-white" />
                  </button>

                  <button
                    onClick={() => handleActionClick('Cheguei para Descarga')}
                    className="p-4 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-98 border border-slate-700 font-bold text-sm text-left flex items-center justify-between text-white"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-lg bg-slate-700 flex items-center justify-center text-sky-400 font-bold text-sm">
                        3
                      </div>
                      <span>Cheguei para Descarga</span>
                    </div>
                    <MapPin className="h-5 w-5 text-sky-400" />
                  </button>

                  <button
                    onClick={() => handleActionClick('Descarga Realizada')}
                    className="p-4 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-98 border border-slate-700 font-bold text-sm text-left flex items-center justify-between text-white"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-lg bg-slate-700 flex items-center justify-center text-indigo-400 font-bold text-sm">
                        4
                      </div>
                      <span>Descarga Realizada</span>
                    </div>
                    <CheckCircle2 className="h-5 w-5 text-indigo-400" />
                  </button>

                  <button
                    onClick={() => handleActionClick('Iniciar Retorno Vazio')}
                    className="p-4 rounded-xl bg-amber-600 hover:bg-amber-500 active:scale-98 font-bold text-sm text-left flex items-center justify-between text-white"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-lg bg-amber-700 flex items-center justify-center text-white font-bold text-sm">
                        5
                      </div>
                      <span>Iniciar Retorno Vazio</span>
                    </div>
                    <Truck className="h-5 w-5 text-white" />
                  </button>

                  <button
                    onClick={() => handleActionClick('Encerrar Viagem Completa')}
                    className="p-4 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-98 border border-slate-700 font-bold text-sm text-left flex items-center justify-between text-white"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-lg bg-slate-700 flex items-center justify-center text-emerald-400 font-bold text-sm">
                        6
                      </div>
                      <span>Encerrar Viagem Completa</span>
                    </div>
                    <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                  </button>
                </div>
              </div>

              {/* SEÇÃO INFERIOR: ABASTECIMENTO E OCORRÊNCIAS */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                {/* Botão / Painel de Abastecimento */}
                <div
                  className={`p-3.5 rounded-xl border ${
                    isNightMode ? 'bg-slate-800/60 border-slate-700' : 'bg-white border-slate-200'
                  }`}
                >
                  {!isRefueling ? (
                    <button
                      onClick={() => setIsRefueling(true)}
                      className="w-full py-2.5 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center justify-center gap-2"
                    >
                      <Fuel className="h-4 w-4" />
                      <span>Lançar Abastecimento de Diesel</span>
                    </button>
                  ) : (
                    <div className="space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-indigo-400">Novo Abastecimento:</span>
                        <button
                          onClick={() => setIsRefueling(false)}
                          className="text-slate-400 hover:text-white"
                        >
                          Fechar
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-0.5">Litros:</label>
                          <input
                            type="number"
                            value={refuelLiters}
                            onChange={(e) => setRefuelLiters(Number(e.target.value))}
                            className="w-full p-2 rounded bg-slate-900 border border-slate-700 font-mono font-bold text-white text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-0.5">Posto / Local:</label>
                          <input
                            type="text"
                            value={refuelStation}
                            onChange={(e) => setRefuelStation(e.target.value)}
                            className="w-full p-2 rounded bg-slate-900 border border-slate-700 text-white text-xs"
                          />
                        </div>
                      </div>
                      <button
                        onClick={handleRefuelSubmit}
                        className="w-full py-2 rounded bg-indigo-600 text-white font-bold hover:bg-indigo-500"
                      >
                        Confirmar Abastecimento
                      </button>
                    </div>
                  )}
                </div>

                {/* Botão / Painel de Ocorrência */}
                <div
                  className={`p-3.5 rounded-xl border ${
                    isNightMode ? 'bg-slate-800/60 border-slate-700' : 'bg-white border-slate-200'
                  }`}
                >
                  {!isReporting ? (
                    <button
                      onClick={() => setIsReporting(true)}
                      className="w-full py-2.5 px-3 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs flex items-center justify-center gap-2"
                    >
                      <AlertTriangle className="h-4 w-4" />
                      <span>Reportar Ocorrência em Rota</span>
                    </button>
                  ) : (
                    <div className="space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-amber-400">Ocorrência Operacional:</span>
                        <button
                          onClick={() => setIsReporting(false)}
                          className="text-slate-400 hover:text-white"
                        >
                          Fechar
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={reportNote}
                        onChange={(e) => setReportNote(e.target.value)}
                        placeholder="Ex: Pneu furado, espera na portaria, desvio autorizado..."
                        className="w-full p-2 rounded bg-slate-900 border border-slate-700 text-white text-xs"
                      />
                      <button
                        onClick={() => handleActionClick(`Ocorrência: ${reportNote}`)}
                        className="w-full py-2 rounded bg-amber-600 text-white font-bold hover:bg-amber-500"
                      >
                        Enviar para Central AJ - MÉDIA
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-slate-500 text-xs">
              Nenhuma viagem atribuída no momento. Selecione ou crie uma viagem nos cadastros.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
