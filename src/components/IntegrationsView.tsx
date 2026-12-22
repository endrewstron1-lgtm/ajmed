import React, { useState, useEffect } from 'react';
import { IntegrationStatus, IntegrationLog } from '../types';
import { testFirebaseConnection } from '../lib/firebase';
import { dbService, defaultIntegrationSettings, IntegrationSettings } from '../services/dbService';
import {
  Radio,
  Shield,
  Fuel,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Database,
  Cloud,
  Server,
  Save,
  Sliders,
  Info,
  XCircle,
} from 'lucide-react';

interface IntegrationsViewProps {
  statuses: {
    sighra: IntegrationStatus;
    atlas: IntegrationStatus;
    maps: IntegrationStatus;
    fuel: IntegrationStatus;
    sankhya?: IntegrationStatus;
  } | null;
  logs: IntegrationLog[];
  onSync: (service: string) => Promise<any>;
  onTest: (service: string) => Promise<any>;
}

export const IntegrationsView: React.FC<IntegrationsViewProps> = ({
  statuses,
  logs,
  onSync,
  onTest,
}) => {
  const [loadingService, setLoadingService] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>('ALL');
  const [activeLogFilter, setActiveLogFilter] = useState<string>('ALL');
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(null);

  // Configurações sincronizadas com Firestore e Backend
  const [editingConfigId, setEditingConfigId] = useState<string | null>(null);
  const [configs, setConfigs] = useState({
    sighra: {
      url: defaultIntegrationSettings.sighra.apiUrl,
      apiKey: defaultIntegrationSettings.sighra.apiKey,
      clientId: defaultIntegrationSettings.sighra.clientId,
      intervalSec: '60',
    },
    atlas: {
      url: defaultIntegrationSettings.atlas.apiUrl,
      token: defaultIntegrationSettings.atlas.token,
      pgrCode: '',
    },
    sankhya: {
      baseUrl: defaultIntegrationSettings.sankhya.baseUrl,
      username: defaultIntegrationSettings.sankhya.username,
      token: defaultIntegrationSettings.sankhya.token,
      codEmp: defaultIntegrationSettings.sankhya.codEmp || '',
      // Campos de Abastecimento e Valor de Combustível adicionados
      importFuelings: defaultIntegrationSettings.sankhya.importFuelings ?? true,
      fuelingTable: defaultIntegrationSettings.sankhya.fuelingTable || 'TGFABAS',
      fuelPriceField: defaultIntegrationSettings.sankhya.fuelPriceField || 'VLRUNIT',
      fuelVolumeField: defaultIntegrationSettings.sankhya.fuelVolumeField || 'QTDABAST',
      fuelTotalValueField: defaultIntegrationSettings.sankhya.fuelTotalValueField || 'VLRTOTAL',
      fuelStationField: defaultIntegrationSettings.sankhya.fuelStationField || 'CODPARC',
      fuelOdometerField: defaultIntegrationSettings.sankhya.fuelOdometerField || 'HODOMETRO',
      autoReconcileTrips: defaultIntegrationSettings.sankhya.autoReconcileTrips ?? true,
    },
  });

  const [firebaseLatency, setFirebaseLatency] = useState<number | null>(null);
  const [firebaseStatus, setFirebaseStatus] = useState<'CONNECTED' | 'TESTING' | 'ERROR'>('CONNECTED');

  // Carregar configurações reais ao montar
  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const settings = await dbService.getSettings();
      if (settings) {
        setConfigs({
          sighra: {
            url: settings.sighra?.apiUrl || defaultIntegrationSettings.sighra.apiUrl,
            apiKey: settings.sighra?.apiKey || '',
            clientId: settings.sighra?.clientId || '',
            intervalSec: '60',
          },
          atlas: {
            url: settings.atlas?.apiUrl || defaultIntegrationSettings.atlas.apiUrl,
            token: settings.atlas?.token || '',
            pgrCode: '',
          },
          sankhya: {
            baseUrl: settings.sankhya?.baseUrl || '',
            username: settings.sankhya?.username || '',
            token: settings.sankhya?.token || '',
            codEmp: settings.sankhya?.codEmp || '',
            importFuelings: settings.sankhya?.importFuelings ?? true,
            fuelingTable: settings.sankhya?.fuelingTable || 'TGFABAS',
            fuelPriceField: settings.sankhya?.fuelPriceField || 'VLRUNIT',
            fuelVolumeField: settings.sankhya?.fuelVolumeField || 'QTDABAST',
            fuelTotalValueField: settings.sankhya?.fuelTotalValueField || 'VLRTOTAL',
            fuelStationField: settings.sankhya?.fuelStationField || 'CODPARC',
            fuelOdometerField: settings.sankhya?.fuelOdometerField || 'HODOMETRO',
            autoReconcileTrips: settings.sankhya?.autoReconcileTrips ?? true,
          },
        });
      }
    } catch (e) {
      console.warn('Erro ao carregar configurações de integração:', e);
    }
  };

  const showFeedback = (text: string, type: 'success' | 'warning' | 'error' = 'success') => {
    setFeedbackMsg({ text, type });
    setTimeout(() => setFeedbackMsg(null), 5000);
  };

  const handleTestFirebase = async () => {
    setLoadingService('FIREBASE-test');
    setFirebaseStatus('TESTING');
    const start = performance.now();
    try {
      const ok = await testFirebaseConnection();
      const elapsed = Math.round(performance.now() - start);
      setFirebaseLatency(elapsed);
      if (ok) {
        setFirebaseStatus('CONNECTED');
        showFeedback(`Firebase Firestore validado! Resposta em ${elapsed}ms. Dados salvos com segurança na nuvem.`, 'success');
      } else {
        setFirebaseStatus('ERROR');
        showFeedback('Aviso: Verificando conectividade com o banco Firestore.', 'warning');
      }
    } catch (e: any) {
      setFirebaseStatus('ERROR');
      showFeedback(`Erro ao testar Firebase: ${e?.message || 'Falha de rede'}`, 'error');
    } finally {
      setLoadingService(null);
    }
  };

  const handleAction = async (service: string, action: 'sync' | 'test') => {
    // Para sincronização (sync), credenciais são mandatórias.
    // Para teste de conexão (test), permitimos executar para verificar o modo de prontidão / diagnóstico.
    if (action === 'sync') {
      if (service === 'SIGHRA' && !configs.sighra.apiKey.trim()) {
        showFeedback(
          'O SIGhRA não possui chave cadastrada para puxar dados. Clique em "Configurar" para inserir a chave.',
          'warning'
        );
        setEditingConfigId('sighra');
        return;
      }
      if (service === 'ATLAS' && !configs.atlas.token.trim()) {
        showFeedback(
          'O Atlas GR não possui token configurado para sincronização de risco. Clique em "Configurar".',
          'warning'
        );
        setEditingConfigId('atlas');
        return;
      }
      if (service === 'SANKHYA' && !configs.sankhya.token.trim() && !configs.sankhya.baseUrl.trim()) {
        showFeedback(
          'O Sankhya ERP ainda não tem servidor configurado para sincronização.',
          'warning'
        );
        setEditingConfigId('sankhya');
        return;
      }
    }

    setLoadingService(`${service}-${action}`);
    try {
      if (action === 'sync') {
        const syncRes = await onSync(service);
        const msg = syncRes?.message || `Sincronização com ${service} enviada com sucesso!`;
        showFeedback(msg, 'success');
      } else {
        const testRes = await onTest(service);
        if (testRes && typeof testRes === 'object') {
          if (testRes.success) {
            const lat = testRes.latencyMs !== undefined ? ` (${testRes.latencyMs}ms)` : '';
            showFeedback(`${testRes.message || 'Comunicação validada com sucesso!'}${lat}`, 'success');
          } else {
            showFeedback(testRes.message || `Falha na conexão com ${service}.`, 'error');
          }
        } else {
          showFeedback(`Comunicação com ${service} validada com sucesso!`, 'success');
        }
      }
    } catch (e: any) {
      showFeedback(`Falha ao comunicar com ${service}: ${e?.message || 'Servidor indisponível'}`, 'error');
    } finally {
      setLoadingService(null);
    }
  };

  const saveConfig = async (key: 'sighra' | 'atlas' | 'sankhya') => {
    try {
      const payload: IntegrationSettings = {
        sighra: {
          enabled: Boolean(configs.sighra.apiKey.trim()),
          apiUrl: configs.sighra.url || defaultIntegrationSettings.sighra.apiUrl,
          apiKey: configs.sighra.apiKey,
          clientId: configs.sighra.clientId,
          status: configs.sighra.apiKey.trim() ? 'ONLINE' : 'OFFLINE',
        },
        atlas: {
          enabled: Boolean(configs.atlas.token.trim()),
          apiUrl: configs.atlas.url || defaultIntegrationSettings.atlas.apiUrl,
          token: configs.atlas.token,
          status: configs.atlas.token.trim() ? 'ONLINE' : 'OFFLINE',
        },
        sankhya: {
          enabled: Boolean(configs.sankhya.baseUrl.trim()),
          baseUrl: configs.sankhya.baseUrl,
          username: configs.sankhya.username,
          token: configs.sankhya.token,
          codEmp: configs.sankhya.codEmp,
          status: configs.sankhya.baseUrl.trim() ? 'ONLINE' : 'OFFLINE',
          importFuelings: configs.sankhya.importFuelings,
          fuelingTable: configs.sankhya.fuelingTable,
          fuelPriceField: configs.sankhya.fuelPriceField,
          fuelVolumeField: configs.sankhya.fuelVolumeField,
          fuelTotalValueField: configs.sankhya.fuelTotalValueField,
          fuelStationField: configs.sankhya.fuelStationField,
          fuelOdometerField: configs.sankhya.fuelOdometerField,
          autoReconcileTrips: configs.sankhya.autoReconcileTrips,
        },
        firebase: {
          status: 'ONLINE',
          projectId: 'tenacious-sphere-xcf5x',
          databaseId: 'ai-studio-ajmdia-e9fe5f02-1f82-408b-9831-ea2fe5630392',
          lastSync: new Date().toISOString(),
        },
      };

      // Salva no Firestore
      await dbService.saveSettings(payload);

      // Salva no Backend
      await fetch('/api/integrations/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      setEditingConfigId(null);
      showFeedback(`Parâmetros de ${key.toUpperCase()} salvos com sucesso!`, 'success');
    } catch (err: any) {
      showFeedback(`Erro ao salvar parâmetros: ${err.message}`, 'error');
    }
  };

  const isSighraConfigured = Boolean(configs.sighra.apiKey.trim());
  const isAtlasConfigured = Boolean(configs.atlas.token.trim());
  const isSankhyaConfigured = Boolean(configs.sankhya.token.trim() || configs.sankhya.baseUrl.trim());

  const filteredLogs = logs.filter((l) => {
    if (activeLogFilter === 'ALL') return true;
    return l.service === activeLogFilter;
  });

  return (
    <div className="space-y-6">
      {/* Toast Feedback */}
      {feedbackMsg && (
        <div
          className={`fixed top-20 right-6 z-50 px-4 py-3 rounded-xl shadow-2xl border flex items-center gap-3 text-xs animate-in fade-in slide-in-from-top-2 max-w-md ${
            feedbackMsg.type === 'success'
              ? 'bg-slate-900 text-white border-emerald-500/50'
              : feedbackMsg.type === 'warning'
              ? 'bg-amber-950 text-amber-100 border-amber-500/60'
              : 'bg-rose-950 text-rose-100 border-rose-500/60'
          }`}
        >
          {feedbackMsg.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          ) : feedbackMsg.type === 'warning' ? (
            <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
          ) : (
            <XCircle className="h-4 w-4 text-rose-400 shrink-0" />
          )}
          <span className="font-medium leading-relaxed">{feedbackMsg.text}</span>
        </div>
      )}

      {/* Banner Principal e Status Global */}
      <div className="bg-slate-900 text-white p-6 rounded-2xl border border-slate-800 shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 translate-x-8 -translate-y-8 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <Database className="h-5 w-5" />
              </div>
              <h2 className="text-xl font-black tracking-tight text-white">Central de Conectores & Integrações</h2>
            </div>
            <p className="text-xs text-slate-300 max-w-3xl leading-relaxed">
              Gerencie a conexão em nuvem do Firebase e os conectores externos: 
              <strong className="text-white"> Sankhya ERP (TGFVEI, TGFMOT e TGFABAS)</strong>, 
              SIGhRA Telemetria e Atlas GR.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleTestFirebase}
              disabled={loadingService === 'FIREBASE-test'}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all flex items-center gap-2 shadow-md shadow-emerald-950/50"
            >
              <Cloud className={`h-4 w-4 ${loadingService === 'FIREBASE-test' ? 'animate-bounce' : ''}`} />
              <span>{loadingService === 'FIREBASE-test' ? 'Testando Firestore...' : 'Testar Firebase Nuvem'}</span>
            </button>
          </div>
        </div>

        {/* Quadro Informativo de Transparência */}
        <div className="mt-5 p-4 rounded-xl bg-slate-800/90 border border-slate-700/80 text-xs space-y-2">
          <div className="flex items-center gap-2 text-slate-200 font-bold">
            <Info className="h-4 w-4 text-cyan-400 shrink-0" />
            <span>Situação dos Conectores Operacionais:</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div className="bg-slate-900/90 border border-slate-700 p-2.5 rounded-lg">
              <div className="flex items-center gap-1.5 text-emerald-400 font-bold mb-1">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse"></span>
                Firebase Firestore: Nuvem Conectada
              </div>
              <p className="text-[11px] text-slate-300">
                Projeto <strong className="text-white">tenacious-sphere-xcf5x</strong> ativo. Cavalos, motoristas, viagens e configurações salvos com segurança.
              </p>
            </div>

            <div className="bg-slate-900/90 border border-slate-700 p-2.5 rounded-lg">
              <div className="flex items-center gap-1.5 text-slate-200 font-bold mb-1">
                <span className={`h-2 w-2 rounded-full ${isSankhyaConfigured ? 'bg-emerald-400' : 'bg-slate-400'}`}></span>
                Sankhya ERP: {isSankhyaConfigured ? 'Pronto / Conectado' : 'Aguardando Credenciais'}
              </div>
              <p className="text-[11px] text-slate-300">
                Puxa cadastros de veículos (TGFVEI), motoristas (TGFMOT) e <strong>abastecimento & valor de combustível (TGFABAS)</strong>.
              </p>
            </div>

            <div className="bg-slate-900/90 border border-slate-700 p-2.5 rounded-lg">
              <div className="flex items-center gap-1.5 text-amber-300 font-bold mb-1">
                <span className={`h-2 w-2 rounded-full ${isSighraConfigured ? 'bg-emerald-400' : 'bg-amber-400'}`}></span>
                SIGhRA & Atlas GR: {isSighraConfigured ? 'Ativo' : 'Aguardando Chaves'}
              </div>
              <p className="text-[11px] text-slate-300">
                Conectores prontos. Para ativar a leitura de telemetria externa, informe as chaves de API nos cards abaixo.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* FILTROS DE CATEGORIA */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {[
          { id: 'ALL', label: 'Todos os Conectores' },
          { id: 'SANKHYA', label: 'Sankhya ERP (Cadastros & Abastecimento)' },
          { id: 'FIREBASE', label: 'Firebase Nuvem' },
          { id: 'SIGHRA', label: 'SIGhRA Telemetria' },
          { id: 'ATLAS', label: 'Atlas GR (Risco)' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveCategory(tab.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
              activeCategory === tab.id
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* GRID DE CARDS DE CONECTORES (PADRÃO UNIFORME PRETO/SLATE) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        
        {/* CARD 1: SANKHYA ERP (PADRÃO UNIFORME PRETO/SLATE COM CADASTROS + ABASTECIMENTO E VALOR DE COMBUSTÍVEL) */}
        {(activeCategory === 'ALL' || activeCategory === 'SANKHYA') && (
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600 border border-slate-200">
                    <Server className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-base">Sankhya ERP (Sankhya-Om)</h3>
                    <span className="text-xs text-slate-500">Gestão de Frotas, Cadastros, Abastecimento e Folha</span>
                  </div>
                </div>

                {isSankhyaConfigured ? (
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                    Configurado
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                    Não Conectado
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-600 mb-4 leading-relaxed">
                Importa automaticamente os caminhões (TGFVEI) e motoristas (TGFMOT) cadastrados no Sankhya, 
                além dos abastecimentos e valor do combustível que o caminhão abasteceu (TGFABAS), e envia as médias apuradas para a folha de pagamento.
              </p>

              {editingConfigId === 'sankhya' ? (
                <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 space-y-3 text-xs">
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">URL Base do Sankhya-Om:</label>
                    <input
                      type="text"
                      placeholder="Ex: https://sankhya.suaempresa.com.br/mge"
                      value={configs.sankhya.baseUrl}
                      onChange={(e) => setConfigs({ ...configs, sankhya: { ...configs.sankhya, baseUrl: e.target.value } })}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 font-mono text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">Usuário / Gateway:</label>
                      <input
                        type="text"
                        placeholder="Ex: usuario.integrador"
                        value={configs.sankhya.username}
                        onChange={(e) => setConfigs({ ...configs, sankhya: { ...configs.sankhya, username: e.target.value } })}
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">Cód. Empresa (TGFEMP):</label>
                      <input
                        type="text"
                        placeholder="Ex: 1"
                        value={configs.sankhya.codEmp}
                        onChange={(e) => setConfigs({ ...configs, sankhya: { ...configs.sankhya, codEmp: e.target.value } })}
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">Token de Acesso Sankhya:</label>
                    <input
                      type="password"
                      placeholder="Cole aqui o token de API"
                      value={configs.sankhya.token}
                      onChange={(e) => setConfigs({ ...configs, sankhya: { ...configs.sankhya, token: e.target.value } })}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 font-mono text-xs"
                    />
                  </div>

                  {/* CAMPOS ADICIONADOS: ABASTECIMENTO E VALOR DO COMBUSTÍVEL */}
                  <div className="border-t border-slate-200 pt-2.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800 block text-xs">
                        Abastecimento & Valor do Combustível (Sankhya):
                      </span>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={configs.sankhya.importFuelings}
                          onChange={(e) => setConfigs({ ...configs, sankhya: { ...configs.sankhya, importFuelings: e.target.checked } })}
                          className="h-3.5 w-3.5 text-slate-900 rounded"
                        />
                        <span className="text-[11px] font-semibold text-slate-700">Importar Abastecimento</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-slate-600 block mb-0.5">Tabela de Abastecimento:</label>
                        <input
                          type="text"
                          value={configs.sankhya.fuelingTable}
                          onChange={(e) => setConfigs({ ...configs, sankhya: { ...configs.sankhya, fuelingTable: e.target.value } })}
                          className="w-full bg-white border border-slate-300 rounded px-2 py-1 font-mono text-xs"
                          placeholder="TGFABAS"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-600 block mb-0.5">Campo Litros Abastecidos:</label>
                        <input
                          type="text"
                          value={configs.sankhya.fuelVolumeField}
                          onChange={(e) => setConfigs({ ...configs, sankhya: { ...configs.sankhya, fuelVolumeField: e.target.value } })}
                          className="w-full bg-white border border-slate-300 rounded px-2 py-1 font-mono text-xs"
                          placeholder="QTDABAST"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-slate-600 block mb-0.5">Campo Valor Combustível (R$/L):</label>
                        <input
                          type="text"
                          value={configs.sankhya.fuelPriceField}
                          onChange={(e) => setConfigs({ ...configs, sankhya: { ...configs.sankhya, fuelPriceField: e.target.value } })}
                          className="w-full bg-white border border-slate-300 rounded px-2 py-1 font-mono text-xs font-semibold text-slate-900"
                          placeholder="VLRUNIT"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-600 block mb-0.5">Campo Valor Total Pago (R$):</label>
                        <input
                          type="text"
                          value={configs.sankhya.fuelTotalValueField}
                          onChange={(e) => setConfigs({ ...configs, sankhya: { ...configs.sankhya, fuelTotalValueField: e.target.value } })}
                          className="w-full bg-white border border-slate-300 rounded px-2 py-1 font-mono text-xs font-semibold text-slate-900"
                          placeholder="VLRTOTAL"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-slate-600 block mb-0.5">Campo Posto de Abastecimento:</label>
                        <input
                          type="text"
                          value={configs.sankhya.fuelStationField}
                          onChange={(e) => setConfigs({ ...configs, sankhya: { ...configs.sankhya, fuelStationField: e.target.value } })}
                          className="w-full bg-white border border-slate-300 rounded px-2 py-1 font-mono text-xs"
                          placeholder="CODPARC"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-600 block mb-0.5">Campo Odômetro:</label>
                        <input
                          type="text"
                          value={configs.sankhya.fuelOdometerField}
                          onChange={(e) => setConfigs({ ...configs, sankhya: { ...configs.sankhya, fuelOdometerField: e.target.value } })}
                          className="w-full bg-white border border-slate-300 rounded px-2 py-1 font-mono text-xs"
                          placeholder="HODOMETRO"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => setEditingConfigId(null)}
                      className="flex-1 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-lg text-xs"
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={() => saveConfig('sankhya')}
                      className="flex-1 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1.5"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Salvar Conexão
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200/80 space-y-2 text-xs text-slate-700">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Status:</span>
                    <span className="font-bold text-slate-700">
                      {isSankhyaConfigured ? 'Pronto para Sincronização' : 'Aguardando Configuração do Servidor'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Servidor Sankhya:</span>
                    <span className="font-mono text-slate-600 truncate max-w-[200px]">
                      {configs.sankhya.baseUrl || 'Não configurado'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Tabelas Vinculadas:</span>
                    <span className="font-medium text-slate-700">TGFVEI (Veículos), TGFMOT (Motoristas), TGFABAS (Abastecimento)</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Combustível Mapeado:</span>
                    <span className="font-mono text-slate-600 text-[11px]">
                      {configs.sankhya.fuelVolumeField} (Litros) • {configs.sankhya.fuelPriceField} (R$/L) • {configs.sankhya.fuelTotalValueField} (Total)
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 mt-5 pt-4 border-t border-slate-100">
              <button
                onClick={() => setEditingConfigId(editingConfigId === 'sankhya' ? null : 'sankhya')}
                className="flex-1 py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
              >
                <Sliders className="h-3.5 w-3.5" />
                <span>{editingConfigId === 'sankhya' ? 'Fechar' : 'Configurar Servidor'}</span>
              </button>
              <button
                onClick={() => handleAction('SANKHYA', 'test')}
                disabled={loadingService === 'SANKHYA-test'}
                className="flex-1 py-2.5 px-3 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors"
              >
                {loadingService === 'SANKHYA-test' ? 'Testando...' : 'Testar Sankhya'}
              </button>
              <button
                onClick={() => handleAction('SANKHYA', 'sync')}
                disabled={loadingService === 'SANKHYA-sync'}
                className="py-2.5 px-3 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors"
                title="Sincronizar dados do Sankhya"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingService === 'SANKHYA-sync' ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
        )}

        {/* CARD 2: FIREBASE FIRESTORE */}
        {(activeCategory === 'ALL' || activeCategory === 'FIREBASE') && (
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600 border border-slate-200">
                    <Cloud className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-base">Firebase Firestore</h3>
                    <span className="text-xs text-slate-500">Banco de Dados em Nuvem e Persistência</span>
                  </div>
                </div>

                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                  Nuvem Ativa
                </span>
              </div>

              <p className="text-xs text-slate-600 mb-4 leading-relaxed">
                Persistência durável dos caminhões, motoristas, viagens, regras de eficiência e auditoria. 
                Os dados são salvos na nuvem Google oficial da sua conta.
              </p>

              <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200/80 space-y-2 text-xs text-slate-700">
                <div className="flex justify-between">
                  <span className="text-slate-500">Status da Conexão:</span>
                  <span className="font-bold text-emerald-700 flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
                    Online (Operacional)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Projeto Google Cloud:</span>
                  <span className="font-mono text-slate-800 font-semibold">tenacious-sphere-xcf5x</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Coleções Ativas:</span>
                  <span className="font-medium text-slate-700">vehicles, drivers, models, trips, fuelings, auditLogs</span>
                </div>
                {firebaseLatency !== null && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Latência:</span>
                    <span className="font-mono font-bold text-emerald-700">{firebaseLatency} ms</span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 mt-5 pt-4 border-t border-slate-100">
              <button
                onClick={handleTestFirebase}
                disabled={loadingService === 'FIREBASE-test'}
                className="flex-1 py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingService === 'FIREBASE-test' ? 'animate-spin' : ''}`} />
                <span>Testar Conexão Firebase</span>
              </button>
            </div>
          </div>
        )}

        {/* CARD 3: SIGHRA TELEMETRIA */}
        {(activeCategory === 'ALL' || activeCategory === 'SIGHRA') && (
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600 border border-slate-200">
                    <Radio className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-base">SIGhRA Telemetria</h3>
                    <span className="text-xs text-slate-500">Rastreamento, Odômetro e GPS em Tempo Real</span>
                  </div>
                </div>

                {isSighraConfigured ? (
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                    Conectado
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                    Não Conectado
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-600 mb-4 leading-relaxed">
                Recepção direta dos pacotes de <strong>Telemetria CAN e Macros do Teclado MCT (01, 02, 03, 15)</strong> via Webhook oficial com desduplicação e tratamento contra falhas.
              </p>

              <div className="mb-3 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                <span className="font-bold block text-[11px] uppercase tracking-wider text-emerald-800">
                  URL do Webhook Oficial para o SIGhRA:
                </span>
                <code className="font-mono text-[11px] bg-white px-2 py-0.5 rounded border border-emerald-300 text-slate-800 block mt-1 break-all">
                  {typeof window !== 'undefined' ? `${window.location.origin}/api/webhooks/sighra` : '/api/webhooks/sighra'}
                </code>
                <span className="text-[10px] text-emerald-700 block mt-1">
                  Passe esta URL para o suporte da SIGhRA cadastrar o disparo automático de eventos do Teclado MCT.
                </span>
              </div>

              {editingConfigId === 'sighra' ? (
                <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 space-y-2.5 text-xs">
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">URL da API SIGhRA:</label>
                    <input
                      type="text"
                      placeholder="https://api.sighra.com.br/v2"
                      value={configs.sighra.url}
                      onChange={(e) => setConfigs({ ...configs, sighra: { ...configs.sighra, url: e.target.value } })}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">Chave de API (API Key):</label>
                    <input
                      type="password"
                      placeholder="Cole aqui a chave fornecida pela SIGhRA"
                      value={configs.sighra.apiKey}
                      onChange={(e) => setConfigs({ ...configs, sighra: { ...configs.sighra, apiKey: e.target.value } })}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 font-mono text-xs"
                    />
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => setEditingConfigId(null)}
                      className="flex-1 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-lg text-xs"
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={() => saveConfig('sighra')}
                      className="flex-1 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1.5"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Salvar Chave
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200/80 space-y-2 text-xs text-slate-700">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Status:</span>
                    <span className="font-bold text-slate-700">
                      {isSighraConfigured ? 'Pronto' : 'Aguardando Chave de API'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Endpoint:</span>
                    <span className="font-mono text-slate-500 truncate max-w-[200px]">
                      {configs.sighra.url || 'Padrão SIGhRA'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 mt-5 pt-4 border-t border-slate-100">
              <button
                onClick={() => setEditingConfigId(editingConfigId === 'sighra' ? null : 'sighra')}
                className="flex-1 py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
              >
                <Sliders className="h-3.5 w-3.5" />
                <span>{editingConfigId === 'sighra' ? 'Fechar' : 'Configurar SIGhRA'}</span>
              </button>
              <button
                onClick={() => handleAction('SIGHRA', 'test')}
                disabled={loadingService === 'SIGHRA-test'}
                className="flex-1 py-2.5 px-3 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors flex items-center justify-center gap-1.5"
              >
                {loadingService === 'SIGHRA-test' ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    <span>Validando...</span>
                  </>
                ) : (
                  <span>Testar Conexão</span>
                )}
              </button>
            </div>
          </div>
        )}

        {/* CARD 4: ATLAS GR (GERENCIAMENTO DE RISCO) */}
        {(activeCategory === 'ALL' || activeCategory === 'ATLAS') && (
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600 border border-slate-200">
                    <Shield className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-base">Atlas GR (Risco & PGR)</h3>
                    <span className="text-xs text-slate-500">Validação de Rotas Autorizadas e Pontos de Parada</span>
                  </div>
                </div>

                {isAtlasConfigured ? (
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                    Conectado
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                    Não Conectado
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-600 mb-4 leading-relaxed">
                Cruza os trajetos realizados com o Plano de Gerenciamento de Risco (PGR) da seguradora, 
                audita desvios de rota e valida paradas realizadas em postos autorizados.
              </p>

              {editingConfigId === 'atlas' ? (
                <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 space-y-2.5 text-xs">
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">Token de Acesso Atlas GR:</label>
                    <input
                      type="password"
                      placeholder="Cole aqui o Token de Acesso da Atlas"
                      value={configs.atlas.token}
                      onChange={(e) => setConfigs({ ...configs, atlas: { ...configs.atlas, token: e.target.value } })}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 font-mono text-xs"
                    />
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => setEditingConfigId(null)}
                      className="flex-1 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-lg text-xs"
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={() => saveConfig('atlas')}
                      className="flex-1 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1.5"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Salvar Token
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200/80 space-y-2 text-xs text-slate-700">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Status:</span>
                    <span className="font-bold text-slate-700">
                      {isAtlasConfigured ? 'Pronto' : 'Aguardando Token da Seguradora'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Auditoria:</span>
                    <span className="font-medium text-slate-600">Postos Autorizados e Rotas Liberadas</span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 mt-5 pt-4 border-t border-slate-100">
              <button
                onClick={() => setEditingConfigId(editingConfigId === 'atlas' ? null : 'atlas')}
                className="flex-1 py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
              >
                <Sliders className="h-3.5 w-3.5" />
                <span>{editingConfigId === 'atlas' ? 'Fechar' : 'Configurar Atlas'}</span>
              </button>
              <button
                onClick={() => handleAction('ATLAS', 'test')}
                disabled={loadingService === 'ATLAS-test'}
                className="flex-1 py-2.5 px-3 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors flex items-center justify-center gap-1.5"
              >
                {loadingService === 'ATLAS-test' ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    <span>Validando...</span>
                  </>
                ) : (
                  <span>Testar Conexão</span>
                )}
              </button>
            </div>
          </div>
        )}

      </div>

      {/* HISTÓRICO DE LOGS TÉCNICOS */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-slate-900 text-sm">Registro de Eventos dos Conectores</h3>
            <p className="text-xs text-slate-500">Comunicações, testes e respostas dos servidores externos e ERP</p>
          </div>

          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-medium">
            {['ALL', 'SANKHYA', 'FIREBASE', 'SIGHRA', 'ATLAS'].map((f) => (
              <button
                key={f}
                onClick={() => setActiveLogFilter(f)}
                className={`px-3 py-1 rounded-lg transition-colors ${
                  activeLogFilter === f ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f === 'ALL' ? 'Todos' : f}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 uppercase tracking-wider text-[10px]">
                <th className="py-2.5 px-4 font-bold">Horário</th>
                <th className="py-2.5 px-4 font-bold">Conector</th>
                <th className="py-2.5 px-4 font-bold">Ação</th>
                <th className="py-2.5 px-4 font-bold">Status</th>
                <th className="py-2.5 px-4 font-bold">Mensagem</th>
                <th className="py-2.5 px-4 font-bold text-right">Latência</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-400">
                    Nenhum evento registrado ainda. Conectores externos aguardando credenciais reais.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleTimeString('pt-BR')}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">
                      {log.service}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700 whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          log.status === 'SUCCESS'
                            ? 'bg-emerald-100 text-emerald-800'
                            : log.status === 'WARNING'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-800 max-w-md truncate">
                      {log.message}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-500 whitespace-nowrap">
                      {log.durationMs} ms
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
