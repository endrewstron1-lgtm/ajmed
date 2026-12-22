import React, { useState, useEffect } from 'react';
import {
  FleetSummaryKPIs,
  Trip,
  Driver,
  Vehicle,
  VehicleModel,
  EfficiencyRule,
  AuditRecord,
  IntegrationStatus,
  IntegrationLog,
  UserRole,
  TripStatus,
} from './types';
import { Header } from './components/Header';
import { DashboardView } from './components/DashboardView';
import { TripsView } from './components/TripsView';
import { TripDetailModal } from './components/TripDetailModal';
import { AuditAnomaliesView } from './components/AuditAnomaliesView';
import { RulesEngineView } from './components/RulesEngineView';
import { CadastrosView } from './components/CadastrosView';
import { IntegrationsView } from './components/IntegrationsView';
import { LegacyImportCompareView } from './components/LegacyImportCompareView';
import { DriverTabletView } from './components/DriverTabletView';
import { SighraMctView } from './components/SighraMctView';
import { FleetMapView } from './components/FleetMapView';
import { FleetAiChatView } from './components/FleetAiChatView';
import { RefreshCw } from 'lucide-react';
import { dbService } from './services/dbService';

export default function App() {
  const [currentRole, setCurrentRole] = useState<UserRole>('GESTOR');
  const [activeTab, setActiveTab] = useState<string>('map');
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState<boolean>(false);

  const [summary, setSummary] = useState<FleetSummaryKPIs | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [models, setModels] = useState<VehicleModel[]>([]);
  const [rules, setRules] = useState<EfficiencyRule[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditRecord[]>([]);
  const [integrationStatuses, setIntegrationStatuses] = useState<{
    sighra: IntegrationStatus;
    atlas: IntegrationStatus;
    maps: IntegrationStatus;
    fuel: IntegrationStatus;
    sankhya?: IntegrationStatus;
  } | null>(null);
  const [integrationLogs, setIntegrationLogs] = useState<IntegrationLog[]>([]);

  const [selectedTrip, setSelectedTrip] = useState<Trip | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Monitora limite de cota do Google Maps Platform
  useEffect(() => {
    const handleQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  // Carrega todos os dados da API inicial com persistência segura no Firebase Firestore
  const loadData = async () => {
    try {
      // 1. Carrega dados do Firestore (nuvem Google oficial)
      const [
        fsVehicles,
        fsDrivers,
        fsModels,
        fsTrips,
        fsAuditLogs,
      ] = await Promise.all([
        dbService.getVehicles(),
        dbService.getDrivers(),
        dbService.getModels(),
        dbService.getTrips(),
        dbService.getAuditLogs(),
      ]);

      // 2. Carrega dados do backend
      const [
        overviewRes,
        tripsRes,
        driversRes,
        vehiclesRes,
        modelsRes,
        rulesRes,
        auditRes,
        intStatusRes,
        intLogsRes,
      ] = await Promise.all([
        fetch('/api/overview').then((r) => r.json()),
        fetch('/api/trips').then((r) => r.json()),
        fetch('/api/drivers').then((r) => r.json()),
        fetch('/api/vehicles').then((r) => r.json()),
        fetch('/api/models').then((r) => r.json()),
        fetch('/api/rules').then((r) => r.json()),
        fetch('/api/audit').then((r) => r.json()),
        fetch('/api/integrations/status').then((r) => r.json()),
        fetch('/api/integrations/logs').then((r) => r.json()),
      ]);

      // Mescla dados do Firestore e do Backend garantindo presença dos cadastros operacionais
      const mergeById = <T extends { id: string }>(primary: T[], secondary: T[] = []) => {
        const map = new Map<string, T>();
        if (Array.isArray(secondary)) {
          secondary.forEach((item) => {
            if (item && item.id) map.set(item.id, item);
          });
        }
        if (Array.isArray(primary)) {
          primary.forEach((item) => {
            if (item && item.id) map.set(item.id, item);
          });
        }
        return Array.from(map.values());
      };

      const finalVehicles = mergeById(fsVehicles, vehiclesRes);
      const finalDrivers = mergeById(fsDrivers, driversRes);
      const finalModels = mergeById(fsModels, modelsRes);
      const finalTrips = mergeById(fsTrips, tripsRes);
      const finalAudit = mergeById(fsAuditLogs, auditRes);

      setSummary(overviewRes);
      setTrips(finalTrips);
      setDrivers(finalDrivers);
      setVehicles(finalVehicles);
      setModels(finalModels);
      setRules(rulesRes);
      setAuditLogs(finalAudit);
      setIntegrationStatuses(intStatusRes);
      setIntegrationLogs(intLogsRes);
    } catch (err) {
      console.error('Falha ao carregar dados:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Transição de Estado da Viagem
  const handleTransitionState = async (targetState: TripStatus, payload: any) => {
    if (!selectedTrip) return;
    const res = await fetch(`/api/trips/${selectedTrip.id}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetState,
        ...payload,
        actor: `${currentRole} - Operação`,
      }),
    });

    if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.error || 'Erro na transição');
    }

    const updated = await res.json();
    await dbService.saveTrip(updated);
    setSelectedTrip(updated);
    await loadData();
  };

  // Edição Manual com Auditoria
  const handleManualUpdate = async (updates: Partial<Trip>, reason: string) => {
    if (!selectedTrip) return;
    const res = await fetch(`/api/trips/${selectedTrip.id}/manual-update`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        updates,
        reason,
        actorName: `Usuário ${currentRole}`,
        actorRole: currentRole,
      }),
    });

    if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.error || 'Erro na edição');
    }

    const updated = await res.json();
    await dbService.saveTrip(updated);
    setSelectedTrip(updated);
    await loadData();
  };

  // Atualização de Modelo
  const handleUpdateModel = async (model: VehicleModel) => {
    await dbService.saveModel(model);
    await fetch(`/api/models/${model.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(model),
    });
    await loadData();
  };

  // CRUD de Modelos de Caminhão
  const handleSaveModel = async (model: VehicleModel) => {
    await dbService.saveModel(model);
    const isNew = !models.some((m) => m.id === model.id);
    const method = isNew ? 'POST' : 'PUT';
    const url = isNew ? '/api/models' : `/api/models/${model.id}`;
    await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(model),
    });
    await loadData();
  };

  const handleDeleteModel = async (id: string) => {
    await dbService.deleteModel(id);
    await fetch(`/api/models/${id}`, { method: 'DELETE' });
    await loadData();
  };

  // CRUD de Veículos
  const handleSaveVehicle = async (vehicle: Vehicle) => {
    await dbService.saveVehicle(vehicle);
    const isNew = !vehicles.some((v) => v.id === vehicle.id);
    const method = isNew ? 'POST' : 'PUT';
    const url = isNew ? '/api/vehicles' : `/api/vehicles/${vehicle.id}`;
    await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(vehicle),
    });
    await loadData();
  };

  const handleDeleteVehicle = async (id: string) => {
    await dbService.deleteVehicle(id);
    await fetch(`/api/vehicles/${id}`, { method: 'DELETE' });
    await loadData();
  };

  const handleSaveVehiclesBatch = async (batch: Vehicle[]) => {
    await dbService.saveVehiclesBatch(batch);
    await fetch('/api/vehicles/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vehicles: batch }),
    });
    await loadData();
  };

  // CRUD de Motoristas
  const handleSaveDriver = async (driver: Driver) => {
    await dbService.saveDriver(driver);
    const isNew = !drivers.some((d) => d.id === driver.id);
    const method = isNew ? 'POST' : 'PUT';
    const url = isNew ? '/api/drivers' : `/api/drivers/${driver.id}`;
    await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(driver),
    });
    await loadData();
  };

  const handleSaveDriversBatch = async (batch: Driver[]) => {
    await dbService.saveDriversBatch(batch);
    await fetch('/api/drivers/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ drivers: batch }),
    });
    await loadData();
  };

  const handleDeleteDriver = async (id: string) => {
    await dbService.deleteDriver(id);
    await fetch(`/api/drivers/${id}`, { method: 'DELETE' });
    await loadData();
  };

  // Criação de Nova Viagem com Metas Regionais e Motor de Regras
  const handleCreateTrip = async (
    tripData: Partial<Trip> & {
      customMetaCarregado100?: number;
      customMetaVazio100?: number;
    }
  ): Promise<Trip> => {
    const res = await fetch('/api/trips', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(tripData),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao criar viagem');
    }
    const newTrip: Trip = await res.json();
    await dbService.saveTrip(newTrip);
    await loadData();
    return newTrip;
  };

  // Limpar dados demonstrativos / Fictícios
  const handleClearAllFictitiousTrips = async () => {
    try {
      await dbService.purgeAllOperationalData();
    } catch (e) {
      console.warn('Erro ao purgar Firestore:', e);
    }
    await fetch('/api/clear-all', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clearModels: false }),
    });
    setSelectedTrip(null);
    await loadData();
  };

  // Atualização de Regra
  const handleUpdateRule = async (rule: EfficiencyRule) => {
    await fetch(`/api/rules/${rule.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(rule),
    });
    await loadData();
  };

  // Sincronização de Conectores
  const handleSyncService = async (service: string) => {
    await fetch('/api/integrations/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ service }),
    });
    await loadData();
  };

  const handleTestService = async (service: string): Promise<any> => {
    const res = await fetch('/api/integrations/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ service }),
    });
    const result = await res.json();
    await loadData();
    return result;
  };

  // Ação do Motorista no Tablet
  const handleDriverAction = async (action: string, odo: number, notes?: string) => {
    const activeTrip = trips.find((t) => t.status !== 'FINALIZADA' && t.status !== 'CANCELADA') || trips[0];
    if (!activeTrip) return;

    let nextStatus: TripStatus = activeTrip.status;
    if (action.includes('CARREGAMENTO')) nextStatus = 'CARREGADA';
    else if (action.includes('INICIAR VIAGEM CARREGADA')) nextStatus = 'EM_DESLOCAMENTO_CARREGADO';
    else if (action.includes('DESCARGA REALIZADA')) nextStatus = 'DESCARREGADA';
    else if (action.includes('INICIAR RETORNO VAZIO')) nextStatus = 'EM_DESLOCAMENTO_VAZIO';
    else if (action.includes('ENCERRAR VIAGEM')) nextStatus = 'FINALIZADA';

    const res = await fetch(`/api/trips/${activeTrip.id}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetState: nextStatus,
        odometer: odo,
        location: `${activeTrip.destinationCity} / ${activeTrip.destinationState}`,
        actor: `${activeTrip.driverName} (Tablet)`,
        notes: notes || action,
      }),
    });
    if (res.ok) {
      const updated = await res.json();
      await dbService.saveTrip(updated);
    }
    await loadData();
  };

  if (isLoading || !summary || !integrationStatuses) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center text-white gap-3">
        <div className="h-12 w-12 rounded-xl bg-emerald-600 flex items-center justify-center animate-bounce shadow-lg shadow-emerald-900/40">
          <RefreshCw className="h-6 w-6 animate-spin text-white" />
        </div>
        <span className="font-bold tracking-tight text-sm text-slate-300">
          Carregando Fleet Performance Intelligence...
        </span>
        <span className="text-xs text-slate-500">Inicializando telemetria e calculando médias da frota</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100/90 text-slate-900 flex flex-col font-sans">
      {/* Tier 2: In-App Quota Defense Banner conforme Google Maps Platform Skill */}
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <Header
        currentRole={currentRole}
        setCurrentRole={setCurrentRole}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        anomaliesCount={summary.anomaliesCount}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {activeTab === 'map' && (
          <FleetMapView
            trips={trips}
            vehicles={vehicles}
            drivers={drivers}
            selectedTripId={selectedTrip?.id}
            onSelectTrip={(t) => setSelectedTrip(t)}
          />
        )}

        {activeTab === 'dashboard' && (
          <DashboardView
            summary={summary}
            trips={trips}
            drivers={drivers}
            models={models}
            onSelectTrip={(t) => setSelectedTrip(t)}
          />
        )}

        {activeTab === 'trips' && (
          <TripsView
            trips={trips}
            drivers={drivers}
            vehicles={vehicles}
            models={models}
            onSelectTrip={(t) => setSelectedTrip(t)}
            onCreateTrip={handleCreateTrip}
          />
        )}

        {activeTab === 'anomalies' && (
          <AuditAnomaliesView
            auditLogs={auditLogs}
            trips={trips}
            onSelectTrip={(t) => setSelectedTrip(t)}
          />
        )}

        {activeTab === 'rules' && (
          <RulesEngineView
            models={models}
            rules={rules}
            trips={trips}
            onUpdateModel={handleUpdateModel}
            onUpdateRule={handleUpdateRule}
          />
        )}

        {activeTab === 'cadastros' && (
          <CadastrosView
            vehicles={vehicles}
            drivers={drivers}
            models={models}
            onSaveVehicle={handleSaveVehicle}
            onDeleteVehicle={handleDeleteVehicle}
            onSaveVehiclesBatch={handleSaveVehiclesBatch}
            onSaveDriver={handleSaveDriver}
            onDeleteDriver={handleDeleteDriver}
            onSaveDriversBatch={handleSaveDriversBatch}
            onSaveModel={handleSaveModel}
            onDeleteModel={handleDeleteModel}
          />
        )}

        {activeTab === 'integrations' && (
          <IntegrationsView
            statuses={integrationStatuses}
            logs={integrationLogs}
            onSync={handleSyncService}
            onTest={handleTestService}
          />
        )}

        {activeTab === 'legacy' && (
          <LegacyImportCompareView
            trips={trips}
            models={models}
            vehicles={vehicles}
            drivers={drivers}
            onCreateTrip={handleCreateTrip}
            onGoToTrips={() => setActiveTab('trips')}
          />
        )}

        {(activeTab === 'mct' || activeTab === 'tablet') && (
          <SighraMctView
            currentTrip={trips.find((t) => t.status !== 'FINALIZADA' && t.status !== 'CANCELADA') || trips[0]}
            trips={trips}
            vehicles={vehicles}
            drivers={drivers}
            onSelectTrip={(t) => setSelectedTrip(t)}
            onRefreshData={loadData}
          />
        )}

        {activeTab === 'ai' && <FleetAiChatView />}
      </main>

      {/* Modal de Detalhes da Viagem e Linha do Tempo */}
      {selectedTrip && (
        <TripDetailModal
          trip={selectedTrip}
          onClose={() => setSelectedTrip(null)}
          onTransitionState={handleTransitionState}
          onManualUpdate={handleManualUpdate}
          currentRole={currentRole}
        />
      )}

      <footer className="bg-slate-900 border-t border-slate-800 text-slate-400 text-xs py-4">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            <strong>AJ - MÉDIA</strong> • Sistema de Controle Operacional de Frotas e Médias © {new Date().getFullYear()}
          </span>
          <span className="font-mono text-slate-500">
            Conexão Ativa • Telemetria SIGhRA / Atlas
          </span>
        </div>
      </footer>
    </div>
  );
}
