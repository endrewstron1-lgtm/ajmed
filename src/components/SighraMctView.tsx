import React, { useState, useEffect } from 'react';
import { Trip, Vehicle, Driver, SighraMctMessage, SighraMctBufferStats } from '../types';
import {
  Radio,
  Wifi,
  WifiOff,
  Send,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Clock,
  Gauge,
  Truck,
  FileText,
  ShieldAlert,
  Server,
  Terminal,
  Activity,
  ChevronRight,
  Info,
  Trash2,
} from 'lucide-react';

interface SighraMctViewProps {
  currentTrip?: Trip;
  vehicles?: Vehicle[];
  drivers?: Driver[];
  trips?: Trip[];
  onSelectTrip?: (trip: Trip) => void;
  onRefreshData?: () => void;
}

export const SighraMctView: React.FC<SighraMctViewProps> = ({
  currentTrip,
  vehicles = [],
  drivers = [],
  trips = [],
  onSelectTrip,
  onRefreshData,
}) => {
  // Estado de seleção do veículo/placa inspecionado no terminal
  const [selectedPlate, setSelectedPlate] = useState<string>(
    currentTrip?.vehiclePlate || (vehicles.length > 0 ? vehicles[0].plate : 'AJM-1001')
  );

  const activeVehicle = vehicles.find((v) => v.plate.toUpperCase() === selectedPlate.toUpperCase());
  const activeDriver = drivers.find((d) => d.id === activeVehicle?.currentDriverId);

  // Hodômetro em tempo real do veículo
  const [currentOdo, setCurrentOdo] = useState<number>(
    activeVehicle?.currentOdometer || (currentTrip?.finalOdometer || currentTrip?.initialOdometer || 142580)
  );

  // Estado do Teclado MCT
  const [activeScreen, setActiveScreen] = useState<'HOME' | 'MENU_MACROS' | 'MACRO_FORM' | 'CONFIRMATION' | 'TERMINAL_LOG'>('HOME');
  const [selectedMacroCode, setSelectedMacroCode] = useState<number>(1);
  const [driverBadgeInput, setDriverBadgeInput] = useState<string>(activeDriver?.badgeNumber || '9482');
  const [cargoWeightInput, setCargoWeightInput] = useState<number>(48.5);
  const [destinationInput, setDestinationInput] = useState<string>('Paranaguá-PR');
  const [fuelLitersInput, setFuelLitersInput] = useState<number>(550);
  const [fuelPriceInput, setFuelPriceInput] = useState<string>('6.09');
  const [fuelStationCodeInput, setFuelStationCodeInput] = useState<string>('081234');

  // Display LCD
  const [lcdMessage, setLcdMessage] = useState<string>('SIGHRA MCT-400 v4.12\nSISTEMA PRONTO');
  const [lcdStatusSub, setLcdStatusSub] = useState<string>('TECLE [MACROS] P/ ENVIAR');

  // Monitor e Logs do Buffer
  const [bufferStats, setBufferStats] = useState<SighraMctBufferStats>({
    totalReceived: 0,
    processedCount: 0,
    duplicatesBlocked: 0,
    anomaliesDetected: 0,
    lastPacketTimestamp: null,
    activeVehiclesTracked: 0,
  });
  const [mctHistory, setMctHistory] = useState<SighraMctMessage[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ text: string; type: 'success' | 'warning' | 'error' } | null>(null);

  // Carrega status do MCT e histórico de mensagens
  useEffect(() => {
    loadMctData();
    const timer = setInterval(loadMctData, 5000);
    return () => clearInterval(timer);
  }, []);

  // Atualiza hodômetro quando muda de caminhão
  useEffect(() => {
    if (activeVehicle) {
      setCurrentOdo(activeVehicle.currentOdometer);
    }
  }, [selectedPlate, activeVehicle]);

  const loadMctData = async () => {
    try {
      const res = await fetch('/api/integrations/sighra/mct');
      if (res.ok) {
        const data = await res.json();
        if (data.stats) setBufferStats(data.stats);
        if (data.history) setMctHistory(data.history);
      }
    } catch (e) {
      // Falha silenciosa de polling
    }
  };

  const showNotification = (text: string, type: 'success' | 'warning' | 'error' = 'success') => {
    setFeedback({ text, type });
    setTimeout(() => setFeedback(null), 4500);
  };

  // Disparo da Macro selecionada no teclado MCT
  const handleSendMacro = async (macroCode: number) => {
    setIsLoading(true);
    setLcdMessage('TRANSMITINDO VIA SATÉLITE...\nAGUARDE RESPOSTA CCO');
    setLcdStatusSub('CONEXÃO SIGHRA ATIVA');

    try {
      const payload: any = {
        vehiclePlate: selectedPlate,
        macroCode,
        odometer: currentOdo,
        driverBadge: driverBadgeInput,
        timestamp: new Date().toISOString(),
      };

      if (macroCode === 1) {
        payload.cargoWeight = cargoWeightInput;
        payload.destinationCity = destinationInput;
      } else if (macroCode === 15) {
        payload.fuelLiters = fuelLitersInput;
        payload.fuelUnitPrice = parseFloat(fuelPriceInput.replace(',', '.'));
        payload.fuelStationCode = fuelStationCodeInput;
      }

      const res = await fetch('/api/integrations/sighra/simulate-mct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (data.success) {
        if (data.status === 'DUPLICADO_IGNORADO') {
          setLcdMessage(`AVISO MCT:\nMSG DUPLICADA DESCARTADA`);
          setLcdStatusSub('ACK RECEBIDO');
          showNotification('Pacote duplicado descartado pela chave de idempotência.', 'warning');
        } else if (data.status === 'ANOMALIA_DETECTADA') {
          setLcdMessage(`ALERTA TELEMETRIA:\n${data.mctRecord?.auditReason || 'ANOMALIA NO HODÔMETRO'}`);
          setLcdStatusSub('SINALIZADO AO CCO');
          showNotification(`Anomalia registrada: ${data.mctRecord?.auditReason}`, 'error');
        } else {
          setLcdMessage(`CCO RESPONDE:\nMACRO ${macroCode} CONFIRMADA!\nHOD: ${currentOdo} KM`);
          setLcdStatusSub('GRAVADO COM SUCESSO');
          showNotification(`Macro ${macroCode} processada com sucesso no caminhão ${selectedPlate}!`, 'success');
        }

        // Recarrega viagens e estatísticas
        loadMctData();
        if (onRefreshData) onRefreshData();
      } else {
        setLcdMessage(`ERRO TRANSMISSAO:\n${data.error || 'FALHA DE REDE'}`);
        setLcdStatusSub('TENTE NOVAMENTE');
        showNotification(data.error || 'Erro ao transmitir macro', 'error');
      }
    } catch (err: any) {
      setLcdMessage('ERRO CRITICO:\nSEM RESPOSTA DO MODEM');
      setLcdStatusSub('VERIFIQUE ANTENA GPRS');
      showNotification(`Falha de comunicação: ${err.message}`, 'error');
    } finally {
      setIsLoading(false);
      setActiveScreen('CONFIRMATION');
    }
  };

  // Simulação de lote (Batch) de 25 mensagens após perda de sinal
  const handleSimulateBatch = async () => {
    setIsLoading(true);
    showNotification('Simulando descarregamento de lote (25 pacotes em buffer)...', 'warning');
    try {
      const batch = [];
      const baseTime = Date.now() - 3600000; // 1 hora atrás
      for (let i = 0; i < 20; i++) {
        batch.push({
          vehiclePlate: selectedPlate,
          macroCode: 1,
          odometer: currentOdo - (20 - i) * 20,
          timestamp: new Date(baseTime + i * 180000).toISOString(),
          driverBadge: driverBadgeInput,
        });
      }
      // Inclui alguns duplicados de propósito para testar a desduplicação
      batch.push(batch[0]);
      batch.push(batch[1]);

      const res = await fetch('/api/webhooks/sighra', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(batch),
      });

      const data = await res.json();
      showNotification(`Lote processado: ${data.processed} aceitos, ${data.duplicatesIgnored} duplicados bloqueados!`, 'success');
      loadMctData();
      if (onRefreshData) onRefreshData();
    } catch (e: any) {
      showNotification(`Erro no lote: ${e.message}`, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  // Simulação de caminhão rodando sem macro (Alerta CCO)
  const handleTestNoMacroAlert = async () => {
    try {
      const res = await fetch('/api/integrations/sighra/telemetry-pulse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehiclePlate: selectedPlate,
          speed: 82,
          ignition: true,
          odometer: currentOdo + 15,
          timestamp: new Date().toISOString(),
        }),
      });
      const data = await res.json();
      if (data.movementWithoutTrip) {
        showNotification(data.reason, 'error');
      } else {
        showNotification('Veículo com viagem ativa correspondente. Telemetria regular.', 'success');
      }
    } catch (e: any) {
      showNotification(`Erro: ${e.message}`, 'error');
    }
  };

  const handleClearHistory = async () => {
    // Imediatamente zera o estado visual no cliente
    setMctHistory([]);
    setBufferStats({
      totalReceived: 0,
      processedCount: 0,
      duplicatesBlocked: 0,
      anomaliesDetected: 0,
      lastPacketTimestamp: null,
      activeVehiclesTracked: vehicles.length,
    });
    setLcdMessage('SIGHRA MCT-400 v4.12\nSISTEMA PRONTO');
    setLcdStatusSub('TECLE [MACROS] P/ ENVIAR');

    try {
      await fetch('/api/integrations/sighra/mct/history', { method: 'DELETE' });
      showNotification('Histórico de mensagens e dados de teste limpos com sucesso.', 'success');
      if (onRefreshData) onRefreshData();
    } catch (e: any) {
      showNotification('Erro ao limpar buffer no servidor.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Feedback */}
      {feedback && (
        <div
          className={`fixed top-20 right-6 z-50 px-4 py-3 rounded-xl shadow-lg border flex items-center gap-3 text-xs animate-in fade-in slide-in-from-top-2 max-w-md ${
            feedback.type === 'success'
              ? 'bg-white text-slate-900 border-emerald-300 shadow-emerald-50'
              : feedback.type === 'warning'
              ? 'bg-white text-slate-900 border-amber-300 shadow-amber-50'
              : 'bg-white text-slate-900 border-rose-300 shadow-rose-50'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          ) : feedback.type === 'warning' ? (
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
          ) : (
            <ShieldAlert className="h-4 w-4 text-rose-600 shrink-0" />
          )}
          <span className="font-semibold">{feedback.text}</span>
        </div>
      )}

      {/* Header Informativo da Cabine & Teclado MCT (EM TONS CLAROS) */}
      <div className="bg-white text-slate-900 p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
              <Radio className="h-4 w-4 animate-pulse" />
            </div>
            <h2 className="text-lg font-black tracking-tight text-slate-900">Terminal de Bordo & Teclado MCT SIGhRA</h2>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
              Hardware Oficial de Cabine
            </span>
          </div>
          <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
            Simulador e monitor em tempo real do microterminal alfanumérico que fica no painel do caminhão. 
            O motorista opera exclusivamente através de <strong>Macros numéricas (01, 02, 03, 15)</strong> transmitidas via satélite/GPRS.
          </p>
        </div>

        {/* Seletor de Caminhão Inspecionado (Tons Claros) */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
            <Truck className="h-4 w-4 text-slate-500" />
            <span className="text-xs text-slate-600 font-semibold">Cavalo Ativo:</span>
            <select
              value={selectedPlate}
              onChange={(e) => {
                setSelectedPlate(e.target.value);
                const matchingTrip = trips.find((t) => t.vehiclePlate.toUpperCase() === e.target.value.toUpperCase());
                if (matchingTrip && onSelectTrip) onSelectTrip(matchingTrip);
              }}
              className="bg-white text-slate-900 font-mono font-bold text-xs px-2.5 py-1 rounded border border-slate-300 focus:outline-hidden"
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.plate}>
                  {v.plate} ({v.modelName})
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={loadMctData}
            className="p-2 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-xl border border-slate-200 text-xs flex items-center gap-1.5 transition-colors"
            title="Atualizar dados do buffer"
          >
            <RefreshCw className="h-3.5 w-3.5 text-slate-600" />
          </button>
        </div>
      </div>

      {/* GRID PRINCIPAL: LADO ESQUERDO = TECLADO MCT REALISTA (TONS CLAROS) | LADO DIREITO = DIAGNÓSTICO DO BUFFER & WEBHOOK */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* COLUNA DO TECLADO MCT DA CABINE (EM TONS CLAROS) */}
        <div className="lg:col-span-6 xl:col-span-5 space-y-4">
          <div className="bg-slate-100 p-5 rounded-3xl border-2 border-slate-300 shadow-sm relative overflow-hidden">
            {/* Parafusos decorativos metálicos nos 4 cantos do gabinete */}
            <div className="absolute top-2.5 left-2.5 w-2.5 h-2.5 rounded-full bg-slate-300 border border-slate-400 shadow-xs"></div>
            <div className="absolute top-2.5 right-2.5 w-2.5 h-2.5 rounded-full bg-slate-300 border border-slate-400 shadow-xs"></div>
            <div className="absolute bottom-2.5 left-2.5 w-2.5 h-2.5 rounded-full bg-slate-300 border border-slate-400 shadow-xs"></div>
            <div className="absolute bottom-2.5 right-2.5 w-2.5 h-2.5 rounded-full bg-slate-300 border border-slate-400 shadow-xs"></div>

            {/* Cabeçalho do Hardware (Tons Claros) */}
            <div className="flex items-center justify-between mb-3 px-1">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-black tracking-widest text-slate-700 uppercase">SIGHRA TELEMETRIA</span>
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 font-mono font-bold">MCT-400</span>
              </div>
              <div className="flex items-center gap-2 text-[10px] font-mono font-bold text-emerald-700">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
                <span>GPRS ON</span>
              </div>
            </div>

            {/* TELA LCD ALFANUMÉRICA EM TONS CLAROS (Fundo LCD Positivo de Alta Nitidez) */}
            <div className="bg-[#eef3ee] border-2 border-slate-300 rounded-xl p-4 shadow-inner text-slate-900 font-mono select-none relative">
              {/* Barra de Status superior do LCD */}
              <div className="flex justify-between items-center text-[10px] text-slate-600 font-bold border-b border-slate-300 pb-1.5 mb-2.5">
                <span>PLACA: {selectedPlate}</span>
                <span>SAT: OK (14)</span>
                <span>CAN: {currentOdo} KM</span>
              </div>

              {/* Mensagem Principal no Display */}
              <div className="min-h-[72px] flex flex-col justify-center text-xs sm:text-sm font-bold tracking-wider leading-relaxed whitespace-pre-line text-slate-900">
                {lcdMessage}
              </div>

              {/* Linha inferior de instrução no LCD */}
              <div className="mt-2.5 pt-1.5 border-t border-slate-300 flex justify-between items-center text-[10px] text-slate-700 font-bold">
                <span>{lcdStatusSub}</span>
                <span className="animate-pulse">_</span>
              </div>
            </div>

            {/* ÁREA DE INTERAÇÃO / SELEÇÃO DE MACROS (EM TONS CLAROS) */}
            <div className="mt-4 p-3.5 bg-white rounded-xl border border-slate-200 shadow-xs space-y-3">
              {activeScreen === 'HOME' && (
                <div className="space-y-2">
                  <span className="text-[11px] font-bold text-slate-700 block uppercase tracking-wider">
                    Macros Disponíveis no Teclado:
                  </span>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <button
                      onClick={() => {
                        setSelectedMacroCode(1);
                        setActiveScreen('MACRO_FORM');
                        setLcdMessage('MACRO 01: INICIO CARREGADO\nINFORME DADOS DA CARGA');
                        setLcdStatusSub('DIGITE PESO E DESTINO');
                      }}
                      className="p-2.5 bg-emerald-50/50 hover:bg-emerald-50 text-left rounded-lg border border-emerald-200 text-slate-800 transition-colors"
                    >
                      <span className="font-bold text-emerald-800 block">[01] INÍCIO CARREGADO</span>
                      <span className="text-[10px] text-slate-500">Origem → Destino</span>
                    </button>

                    <button
                      onClick={() => {
                        setSelectedMacroCode(2);
                        setActiveScreen('MACRO_FORM');
                        setLcdMessage('MACRO 02: RETORNO VAZIO\nCONFIRMA DESLOCAMENTO?');
                        setLcdStatusSub('TECLE ENTER P/ ENVIAR');
                      }}
                      className="p-2.5 bg-amber-50/50 hover:bg-amber-50 text-left rounded-lg border border-amber-200 text-slate-800 transition-colors"
                    >
                      <span className="font-bold text-amber-800 block">[02] RETORNO VAZIO</span>
                      <span className="text-[10px] text-slate-500">Volta sem carga</span>
                    </button>

                    <button
                      onClick={() => {
                        setSelectedMacroCode(3);
                        setActiveScreen('MACRO_FORM');
                        setLcdMessage('MACRO 03: CHEGADA / DESCARGA\nCONFIRMAR FINALIZACAO?');
                        setLcdStatusSub('TECLE ENTER P/ ENVIAR');
                      }}
                      className="p-2.5 bg-blue-50/50 hover:bg-blue-50 text-left rounded-lg border border-blue-200 text-slate-800 transition-colors"
                    >
                      <span className="font-bold text-blue-800 block">[03] DESCARGA / FIM</span>
                      <span className="text-[10px] text-slate-500">Encerra viagem</span>
                    </button>

                    <button
                      onClick={() => {
                        setSelectedMacroCode(15);
                        setActiveScreen('MACRO_FORM');
                        setLcdMessage('MACRO 15: ABASTECIMENTO\nDIGITE LITROS E VALOR (R$/L)');
                        setLcdStatusSub('ENVIE FOTO NOTA NO ZAP');
                      }}
                      className="p-2.5 bg-orange-50/50 hover:bg-orange-50 text-left rounded-lg border border-orange-200 text-slate-800 transition-colors"
                    >
                      <span className="font-bold text-orange-800 block">[15] ABASTECIMENTO</span>
                      <span className="text-[10px] text-slate-500">Litros e Preço Diesel</span>
                    </button>
                  </div>
                </div>
              )}

              {/* FORMULÁRIO NUMÉRICO ESPECÍFICO DA MACRO (EM TONS CLAROS) */}
              {activeScreen === 'MACRO_FORM' && (
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <span className="font-bold text-emerald-800">
                      Preenchimento da Macro {selectedMacroCode}:
                    </span>
                    <button
                      onClick={() => {
                        setActiveScreen('HOME');
                        setLcdMessage('SIGHRA MCT-400 v4.12\nSISTEMA PRONTO');
                        setLcdStatusSub('TECLE [MACROS] P/ ENVIAR');
                      }}
                      className="text-[11px] font-semibold text-slate-500 hover:text-slate-900"
                    >
                      Voltar [ESC]
                    </button>
                  </div>

                  {/* Campos para Macro 01 */}
                  {selectedMacroCode === 1 && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] font-bold text-slate-600 block mb-1">Matrícula Motorista:</label>
                          <input
                            type="text"
                            value={driverBadgeInput}
                            onChange={(e) => setDriverBadgeInput(e.target.value)}
                            className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 font-mono text-slate-900 text-xs focus:ring-1 focus:ring-emerald-500"
                            placeholder="Ex: 9482"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-slate-600 block mb-1">Peso Carga (Ton):</label>
                          <input
                            type="number"
                            step="0.1"
                            value={cargoWeightInput}
                            onChange={(e) => setCargoWeightInput(Number(e.target.value))}
                            className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 font-mono text-slate-900 text-xs focus:ring-1 focus:ring-emerald-500"
                            placeholder="48.5"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-600 block mb-1">Destino da Viagem:</label>
                        <input
                          type="text"
                          value={destinationInput}
                          onChange={(e) => setDestinationInput(e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 font-mono text-slate-900 text-xs focus:ring-1 focus:ring-emerald-500"
                          placeholder="Paranaguá-PR"
                        />
                      </div>
                    </div>
                  )}

                  {/* Campos para Macro 15 (Abastecimento) */}
                  {selectedMacroCode === 15 && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] font-bold text-slate-600 block mb-1">Litros Diesel Abastecidos:</label>
                          <input
                            type="number"
                            value={fuelLitersInput}
                            onChange={(e) => setFuelLitersInput(Number(e.target.value))}
                            className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 font-mono text-slate-900 text-xs focus:ring-1 focus:ring-emerald-500"
                            placeholder="550"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-slate-600 block mb-1">Preço do Litro (R$/L):</label>
                          <input
                            type="text"
                            value={fuelPriceInput}
                            onChange={(e) => setFuelPriceInput(e.target.value)}
                            className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 font-mono text-emerald-800 font-bold text-xs focus:ring-1 focus:ring-emerald-500"
                            placeholder="6.09"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-600 block mb-1">Cód. Posto / CNPJ Posto:</label>
                        <input
                          type="text"
                          value={fuelStationCodeInput}
                          onChange={(e) => setFuelStationCodeInput(e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 font-mono text-slate-900 text-xs focus:ring-1 focus:ring-emerald-500"
                          placeholder="081234 (Posto Rondonópolis)"
                        />
                      </div>
                      <div className="p-2 rounded bg-amber-50 border border-amber-200 text-[10px] text-amber-900 flex items-start gap-1.5">
                        <Info className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <span>
                          <strong>Aviso Operacional:</strong> Como o teclado do SIGhRA não tem câmera, o motorista envia a foto do cupom/nota fiscal pelo WhatsApp da frota ou aguarda a importação automática do Sankhya (`TGFABAS`).
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Hodômetro CAN Atual */}
                  <div className="pt-2 flex justify-between items-center text-[11px] text-slate-600 border-t border-slate-200">
                    <span>Hodômetro CAN Vinculado:</span>
                    <span className="font-mono font-bold text-emerald-700">{currentOdo.toLocaleString('pt-BR')} KM</span>
                  </div>

                  {/* Botões de Ação do Formulário */}
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => setActiveScreen('HOME')}
                      className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg text-xs transition-colors"
                    >
                      Cancelar [ESC]
                    </button>
                    <button
                      onClick={() => handleSendMacro(selectedMacroCode)}
                      disabled={isLoading}
                      className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1.5 shadow-xs transition-colors"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>{isLoading ? 'Transmitindo...' : 'Transmitir [ENTER]'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* TELA DE CONFIRMAÇÃO */}
              {activeScreen === 'CONFIRMATION' && (
                <div className="text-center py-2 space-y-2">
                  <p className="text-xs text-slate-700">
                    Transmissão enviada aos servidores da SIGhRA e processada no motor de eficiência.
                  </p>
                  <button
                    onClick={() => {
                      setActiveScreen('HOME');
                      setLcdMessage('SIGHRA MCT-400 v4.12\nSISTEMA PRONTO');
                      setLcdStatusSub('TECLE [MACROS] P/ ENVIAR');
                    }}
                    className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-lg border border-slate-300"
                  >
                    Voltar à Tela Inicial
                  </button>
                </div>
              )}
            </div>

            {/* TECLADO FÍSICO EMBORRACHADO INFERIOR (TECLAS NUMÉRICAS EM TONS CLAROS) */}
            <div className="mt-4 pt-4 border-t border-slate-200 grid grid-cols-4 gap-2 text-xs font-mono font-bold">
              {['1', '2', '3', 'F1'].map((k) => (
                <button
                  key={k}
                  onClick={() => {
                    if (k === '1') {
                      setSelectedMacroCode(1);
                      setActiveScreen('MACRO_FORM');
                    } else if (k === '2') {
                      setSelectedMacroCode(2);
                      setActiveScreen('MACRO_FORM');
                    } else if (k === '3') {
                      setSelectedMacroCode(3);
                      setActiveScreen('MACRO_FORM');
                    }
                  }}
                  className="py-2.5 rounded-lg bg-white hover:bg-slate-100 active:bg-slate-200 border border-slate-300 text-slate-800 text-center shadow-xs transition-colors"
                >
                  {k}
                </button>
              ))}
              {['4', '5', '6', 'F2'].map((k) => (
                <button
                  key={k}
                  onClick={() => {
                    if (k === '5') {
                      setSelectedMacroCode(15);
                      setActiveScreen('MACRO_FORM');
                    }
                  }}
                  className="py-2.5 rounded-lg bg-white hover:bg-slate-100 active:bg-slate-200 border border-slate-300 text-slate-800 text-center shadow-xs transition-colors"
                >
                  {k}
                </button>
              ))}
              {['7', '8', '9', 'MACROS'].map((k) => (
                <button
                  key={k}
                  onClick={() => {
                    if (k === 'MACROS') setActiveScreen('HOME');
                  }}
                  className={`py-2.5 rounded-lg border text-center shadow-xs transition-colors ${
                    k === 'MACROS'
                      ? 'bg-amber-100 hover:bg-amber-200 border-amber-300 text-amber-900 font-sans text-[11px]'
                      : 'bg-white hover:bg-slate-100 active:bg-slate-200 border-slate-300 text-slate-800'
                  }`}
                >
                  {k}
                </button>
              ))}
              {['LIMPA', '0', 'ESC', 'ENTER'].map((k) => (
                <button
                  key={k}
                  onClick={() => {
                    if (k === 'ESC') setActiveScreen('HOME');
                    else if (k === 'ENTER' && activeScreen === 'MACRO_FORM') handleSendMacro(selectedMacroCode);
                  }}
                  className={`py-2.5 rounded-lg border text-center shadow-xs transition-colors ${
                    k === 'ENTER'
                      ? 'bg-emerald-600 hover:bg-emerald-700 border-emerald-600 text-white font-sans text-[11px]'
                      : k === 'ESC'
                      ? 'bg-rose-100 hover:bg-rose-200 border-rose-300 text-rose-800 font-sans text-[11px]'
                      : 'bg-slate-200 hover:bg-slate-300 border-slate-300 text-slate-800'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* COLUNA DE DIAGNÓSTICO DO WEBHOOK & RESILIÊNCIA ANTI-FALHAS (7 colunas) */}
        <div className="lg:col-span-6 xl:col-span-7 space-y-4">
          
          {/* CARDS DE MONITORAMENTO DE PACOTES E IDEMPOTÊNCIA */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Total Recebido</span>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="text-xl font-black font-mono text-slate-900">{bufferStats.totalReceived}</span>
                <span className="text-[10px] text-slate-400">pacotes</span>
              </div>
              <span className="text-[10px] text-emerald-600 font-semibold mt-0.5 block">Via Satélite / GPRS</span>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Processados</span>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="text-xl font-black font-mono text-emerald-700">{bufferStats.processedCount}</span>
                <span className="text-[10px] text-emerald-600">sucesso</span>
              </div>
              <span className="text-[10px] text-slate-500 font-semibold mt-0.5 block">Sem duplicidade</span>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Duplicados Bloqueados</span>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="text-xl font-black font-mono text-amber-700">{bufferStats.duplicatesBlocked}</span>
                <span className="text-[10px] text-amber-600">descartados</span>
              </div>
              <span className="text-[10px] text-amber-600 font-semibold mt-0.5 block">Anti-Retransmissão</span>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Anomalias no Hodômetro</span>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="text-xl font-black font-mono text-rose-700">{bufferStats.anomaliesDetected}</span>
                <span className="text-[10px] text-rose-600">barrados</span>
              </div>
              <span className="text-[10px] text-rose-600 font-semibold mt-0.5 block">Anti-Glitch CAN</span>
            </div>
          </div>

          {/* FERRAMENTAS DE RESILIÊNCIA E TESTE DE ESTRESSE EM MASSA */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-slate-700" />
                <h3 className="font-bold text-slate-900 text-xs sm:text-sm">
                  Simulação de Cenários Críticos de Telemetria
                </h3>
              </div>
              <span className="text-[10px] font-mono text-slate-500">POST /api/webhooks/sighra</span>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Testes automatizados para validar que a arquitetura suporta falhas comuns de campo sem perder dados:
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                onClick={handleSimulateBatch}
                disabled={isLoading}
                className="p-3 text-left rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-all group"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                    <Activity className="h-3.5 w-3.5 text-blue-600" />
                    Simular Descarregamento em Massa (Lote)
                  </span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-800">
                    25 Pacotes
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-normal">
                  Simula o caminhão saindo de área sem sinal (sombra no MT) e descarregando 25 mensagens com duplicidades.
                </p>
              </button>

              <button
                onClick={handleTestNoMacroAlert}
                className="p-3 text-left rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-all group"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                    <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
                    Testar "Caminhão Rodando sem Macro"
                  </span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-800">
                    Alerta CCO
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-normal">
                  Dispara pulso de GPS a 82 km/h para validar se o sistema detecta deslocamento sem viagem aberta no MCT.
                </p>
              </button>
            </div>
          </div>

          {/* HISTÓRICO AO VIVO DE PACOTES PROCESSADOS DO TECLADO MCT */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h4 className="font-bold text-slate-900 text-xs">Registro de Mensagens do Teclado MCT (Tempo Real)</h4>
                <span className="text-[11px] text-slate-500">Últimos pacotes recebidos pelo webhook</span>
              </div>
              <button
                onClick={handleClearHistory}
                className="px-3 py-1.5 bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200 hover:border-rose-300 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                title="Limpar histórico de mensagens e registros de testes"
              >
                <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                <span>Limpar Histórico e Dados</span>
              </button>
            </div>

            <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 uppercase tracking-wider text-[10px]">
                    <th className="py-2 px-3 font-bold">Horário</th>
                    <th className="py-2 px-3 font-bold">Placa</th>
                    <th className="py-2 px-3 font-bold">Macro</th>
                    <th className="py-2 px-3 font-bold">Hodômetro</th>
                    <th className="py-2 px-3 font-bold">Status</th>
                    <th className="py-2 px-3 font-bold">Detalhe Operacional</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700 font-mono">
                  {mctHistory.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-400 font-sans text-xs">
                        Nenhuma mensagem transmitida no buffer ainda. Use o teclado acima para testar o envio de Macros.
                      </td>
                    </tr>
                  ) : (
                    mctHistory.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 whitespace-nowrap text-slate-500 text-[11px]">
                          {new Date(m.timestamp).toLocaleTimeString('pt-BR')}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">{m.vehiclePlate}</td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 text-[10px] font-bold">
                            M{m.macroCode}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap text-slate-800">
                          {m.odometer.toLocaleString('pt-BR')} km
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold font-sans ${
                              m.status === 'PROCESSADO'
                                ? 'bg-emerald-100 text-emerald-800'
                                : m.status === 'DUPLICADO_IGNORADO'
                                ? 'bg-slate-100 text-slate-600'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {m.status === 'PROCESSADO'
                              ? 'OK'
                              : m.status === 'DUPLICADO_IGNORADO'
                              ? 'DUPLICADO'
                              : 'ANOMALIA'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-sans text-[11px] text-slate-600 max-w-[200px] truncate">
                          {m.auditReason ||
                            (m.macroCode === 1
                              ? `Carga: ${m.cargoWeight || 48}t → ${m.destinationCity || 'Destino'}`
                              : m.macroCode === 15
                              ? `Abastecido: ${m.fuelLiters}L @ R$ ${m.fuelUnitPrice?.toFixed(2)}/L`
                              : m.macroName)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};
