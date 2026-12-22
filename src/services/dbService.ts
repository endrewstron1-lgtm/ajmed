import {
  db,
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  deleteDoc,
  query,
  orderBy,
  testFirebaseConnection,
  writeBatch,
} from '../lib/firebase';
import {
  Vehicle,
  Driver,
  VehicleModel,
  Trip,
  AuditRecord,
  EfficiencyRule,
  RouteGeofence,
  FuelingRecord,
} from '../types';

export interface IntegrationSettings {
  sighra: {
    enabled: boolean;
    apiUrl: string;
    apiKey: string;
    clientId: string;
    status: 'ONLINE' | 'OFFLINE';
  };
  atlas: {
    enabled: boolean;
    apiUrl: string;
    token: string;
    status: 'ONLINE' | 'OFFLINE';
  };
  sankhya: {
    enabled: boolean;
    baseUrl: string;
    token: string;
    username: string;
    codEmp?: string;
    status: 'ONLINE' | 'OFFLINE';
    // Gestão de Abastecimento e Custo de Combustível (Sankhya TGFABAS / TGFCAB)
    importFuelings: boolean;
    fuelingTable: string; // Ex: 'TGFABAS' (padrão de frotas) ou 'TGFCAB' (movimentações)
    fuelPriceField: string; // Ex: 'VLRUNIT' (preço por litro)
    fuelVolumeField: string; // Ex: 'QTDABAST' (litros abastecidos)
    fuelTotalValueField: string; // Ex: 'VLRTOTAL' (valor total pago)
    fuelStationField: string; // Ex: 'CODPARC' (posto parceiro/fornecedor)
    fuelOdometerField: string; // Ex: 'HODOMETRO' (odômetro no abastecimento)
    autoReconcileTrips: boolean;
  };
  firebase: {
    status: 'ONLINE';
    projectId: string;
    databaseId: string;
    lastSync: string;
  };
}

// 6 Modelos Oficiais da Frota AJ com parametrização técnica por Região Operacional e ARLA 32
export const OFFICIAL_MODELS: VehicleModel[] = [
  {
    id: 'MOD-VOLVO-FH540-E6',
    name: 'VOLVO FH 540 EURO 6',
    brand: 'Volvo',
    configuration: 'Cavalo Mecânico 6x4',
    fuelType: 'Diesel S10',
    metaVazio100: 2.95,
    metaCarregado100: 1.75,
    metaVazio95: 2.803,
    metaCarregado95: 1.6625,
    consumptionArlaRatio: 0.08, // 8.0% do consumo de diesel
    isConfirmedWithOfficialSheets: true,
    notes: 'Volvo Euro 6. Metas calibradas por região operacional da frota.',
    regionalTargets: {
      'NORTE MATO GROSSO': { loaded: 1.75, empty: 2.95 },
      'MATO GROSSO': { loaded: 1.85, empty: 3.05 },
      'NORTE ( GO - TO - PA - MA )': { loaded: 1.85, empty: 3.05 },
      'BAHIA E NORDESTE': { loaded: 1.75, empty: 2.95 },
      'SUDESTE': { loaded: 1.75, empty: 2.95 },
      'SFC X MONTES CLAROS': { loaded: 1.6, empty: 2.95 },
    },
  },
  {
    id: 'MOD-SCANIA-R500',
    name: 'SCANIA R500',
    brand: 'Scania',
    configuration: 'Cavalo Mecânico 6x2 / 6x4',
    fuelType: 'Diesel S10',
    metaVazio100: 2.90,
    metaCarregado100: 1.70,
    metaVazio95: 2.755,
    metaCarregado95: 1.615,
    consumptionArlaRatio: 0.05, // 5.0% do diesel
    isConfirmedWithOfficialSheets: true,
    notes: 'Scania R500. Metas calibradas por região operacional da frota.',
    regionalTargets: {
      'NORTE MATO GROSSO': { loaded: 1.7, empty: 2.9 },
      'MATO GROSSO': { loaded: 1.8, empty: 2.9 },
      'NORTE ( GO - TO - PA - MA )': { loaded: 1.8, empty: 2.9 },
      'BAHIA E NORDESTE': { loaded: 1.7, empty: 2.8 },
      'SUDESTE': { loaded: 1.7, empty: 2.8 },
      'SFC X MONTES CLAROS': { loaded: 1.55, empty: 2.8 },
    },
  },
  {
    id: 'MOD-SCANIA-R540',
    name: 'SCANIA R540',
    brand: 'Scania',
    configuration: 'Cavalo Mecânico 6x4',
    fuelType: 'Diesel S10',
    metaVazio100: 3.10,
    metaCarregado100: 1.75,
    metaVazio95: 2.945,
    metaCarregado95: 1.6625,
    consumptionArlaRatio: 0.075, // 7.5% do diesel
    isConfirmedWithOfficialSheets: true,
    notes: 'Scania R540. Metas calibradas por região operacional da frota.',
    regionalTargets: {
      'NORTE MATO GROSSO': { loaded: 1.75, empty: 3.1 },
      'MATO GROSSO': { loaded: 1.85, empty: 3.2 },
      'NORTE ( GO - TO - PA - MA )': { loaded: 1.85, empty: 3.2 },
      'BAHIA E NORDESTE': { loaded: 1.75, empty: 3.1 },
      'SUDESTE': { loaded: 1.75, empty: 3.1 },
      'SFC X MONTES CLAROS': { loaded: 1.6, empty: 3.1 },
    },
  },
  {
    id: 'MOD-SCANIA-SUPER-560',
    name: 'SCANIA SUPER 560',
    brand: 'Scania',
    configuration: 'Cavalo Mecânico 6x4',
    fuelType: 'Diesel S10',
    metaVazio100: 3.35,
    metaCarregado100: 1.90,
    metaVazio95: 3.1825,
    metaCarregado95: 1.805,
    consumptionArlaRatio: 0.085, // 8.5% do diesel
    isConfirmedWithOfficialSheets: true,
    notes: 'Scania Super 560. Metas calibradas por região operacional da frota.',
    regionalTargets: {
      'NORTE MATO GROSSO': { loaded: 1.9, empty: 3.35 },
      'MATO GROSSO': { loaded: 2.0, empty: 3.45 },
      'NORTE ( GO - TO - PA - MA )': { loaded: 2.0, empty: 3.45 },
      'BAHIA E NORDESTE': { loaded: 1.9, empty: 3.35 },
      'SUDESTE': { loaded: 1.9, empty: 3.35 },
      'SFC X MONTES CLAROS': { loaded: 1.7, empty: 3.35 },
    },
  },
  {
    id: 'MOD-DAF-530',
    name: 'DAF 530',
    brand: 'DAF',
    configuration: 'Cavalo Mecânico 6x4',
    fuelType: 'Diesel S10',
    metaVazio100: 2.95,
    metaCarregado100: 1.65,
    metaVazio95: 2.8025,
    metaCarregado95: 1.5675,
    consumptionArlaRatio: 0.078, // 7.8% do diesel
    isConfirmedWithOfficialSheets: true,
    notes: 'DAF 530. Metas calibradas por região operacional da frota.',
    regionalTargets: {
      'NORTE MATO GROSSO': { loaded: 1.65, empty: 2.95 },
      'MATO GROSSO': { loaded: 1.75, empty: 3.05 },
      'NORTE ( GO - TO - PA - MA )': { loaded: 1.75, empty: 3.05 },
      'BAHIA E NORDESTE': { loaded: 1.65, empty: 2.95 },
      'SUDESTE': { loaded: 1.65, empty: 2.95 },
      'SFC X MONTES CLAROS': { loaded: 1.5, empty: 2.95 },
    },
  },
  {
    id: 'MOD-VOLVO-FH540-EURO',
    name: 'VOLVO FH 540 EURO',
    brand: 'Volvo',
    configuration: 'Cavalo Mecânico 6x4',
    fuelType: 'Diesel S10',
    metaVazio100: 2.90,
    metaCarregado100: 1.70,
    metaVazio95: 2.755,
    metaCarregado95: 1.615,
    consumptionArlaRatio: 0.05, // 5.0% do diesel
    isConfirmedWithOfficialSheets: true,
    notes: 'Volvo Euro 5. Metas calibradas por região operacional da frota.',
    regionalTargets: {
      'NORTE MATO GROSSO': { loaded: 1.7, empty: 2.9 },
      'MATO GROSSO': { loaded: 1.8, empty: 2.9 },
      'NORTE ( GO - TO - PA - MA )': { loaded: 1.8, empty: 2.9 },
      'BAHIA E NORDESTE': { loaded: 1.7, empty: 2.8 },
      'SUDESTE': { loaded: 1.7, empty: 2.8 },
      'SFC X MONTES CLAROS': { loaded: 1.55, empty: 2.8 },
    },
  },
];

// Configuração real de integrações: Sighra e Atlas começam desconectados (OFFLINE) até o cliente configurar
export const defaultIntegrationSettings: IntegrationSettings = {
  sighra: {
    enabled: false,
    apiUrl: 'https://api.sighra.com.br/v2/telemetria',
    apiKey: '',
    clientId: '',
    status: 'OFFLINE',
  },
  atlas: {
    enabled: false,
    apiUrl: 'https://connect.atlasgr.com.br/api',
    token: '',
    status: 'OFFLINE',
  },
  sankhya: {
    enabled: false,
    baseUrl: '',
    token: '',
    username: '',
    codEmp: '',
    status: 'OFFLINE',
    importFuelings: true,
    fuelingTable: 'TGFABAS',
    fuelPriceField: 'VLRUNIT',
    fuelVolumeField: 'QTDABAST',
    fuelTotalValueField: 'VLRTOTAL',
    fuelStationField: 'CODPARC',
    fuelOdometerField: 'HODOMETRO',
    autoReconcileTrips: true,
  },
  firebase: {
    status: 'ONLINE',
    projectId: 'tenacious-sphere-xcf5x',
    databaseId: 'ai-studio-ajmdia-e9fe5f02-1f82-408b-9831-ea2fe5630392',
    lastSync: new Date().toISOString(),
  },
};

export const dbService = {
  // Test connection
  async testConnection(): Promise<boolean> {
    return testFirebaseConnection();
  },

  // --- VEHICLES ---
  async getVehicles(): Promise<Vehicle[]> {
    try {
      const snap = await getDocs(collection(db, 'vehicles'));
      if (snap.empty) return [];
      return snap.docs.map((d) => d.data() as Vehicle);
    } catch (e) {
      console.warn('Firestore getVehicles error, using fallback:', e);
      return [];
    }
  },

  async saveVehicle(vehicle: Vehicle): Promise<void> {
    try {
      await setDoc(doc(db, 'vehicles', vehicle.id), {
        ...vehicle,
        updatedAt: new Date().toISOString(),
      });
    } catch (e) {
      console.error('Firestore saveVehicle error:', e);
    }
  },

  async deleteVehicle(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'vehicles', id));
    } catch (e) {
      console.error('Firestore deleteVehicle error:', e);
    }
  },

  async saveVehiclesBatch(vehicles: Vehicle[]): Promise<void> {
    try {
      // Firestore writeBatch suporta até 500 operações por commit
      const chunkSize = 400;
      for (let i = 0; i < vehicles.length; i += chunkSize) {
        const chunk = vehicles.slice(i, i + chunkSize);
        const batch = writeBatch(db);
        for (const v of chunk) {
          const ref = doc(db, 'vehicles', v.id);
          batch.set(ref, { ...v, updatedAt: new Date().toISOString() });
        }
        await batch.commit();
      }
    } catch (e) {
      console.error('Firestore saveVehiclesBatch error:', e);
    }
  },

  // --- DRIVERS ---
  async getDrivers(): Promise<Driver[]> {
    try {
      const snap = await getDocs(collection(db, 'drivers'));
      if (snap.empty) return [];
      return snap.docs.map((d) => d.data() as Driver);
    } catch (e) {
      console.warn('Firestore getDrivers error:', e);
      return [];
    }
  },

  async saveDriver(driver: Driver): Promise<void> {
    try {
      await setDoc(doc(db, 'drivers', driver.id), {
        ...driver,
        updatedAt: new Date().toISOString(),
      });
    } catch (e) {
      console.error('Firestore saveDriver error:', e);
    }
  },

  async saveDriversBatch(drivers: Driver[]): Promise<void> {
    try {
      const chunkSize = 400;
      for (let i = 0; i < drivers.length; i += chunkSize) {
        const chunk = drivers.slice(i, i + chunkSize);
        const batch = writeBatch(db);
        for (const d of chunk) {
          const ref = doc(db, 'drivers', d.id);
          batch.set(ref, { ...d, updatedAt: new Date().toISOString() });
        }
        await batch.commit();
      }
    } catch (e) {
      console.error('Firestore saveDriversBatch error:', e);
    }
  },

  async deleteDriver(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'drivers', id));
    } catch (e) {
      console.error('Firestore deleteDriver error:', e);
    }
  },

  // --- MODELS ---
  async getModels(): Promise<VehicleModel[]> {
    try {
      const snap = await getDocs(collection(db, 'models'));
      if (snap.empty) {
        // Se ainda não houver na nuvem, inicializa com os 6 modelos oficiais
        await this.syncOfficialModels();
        return OFFICIAL_MODELS;
      }
      const list = snap.docs.map((d) => d.data() as VehicleModel);
      // Se a lista na nuvem contém modelos legados obsoletos ou sem targets regionais, atualiza
      const hasVolvoEuro6 = list.some((m) => m.name.toUpperCase().includes('FH 540 EURO 6') || m.name === 'VOLVO FH 540 EURO 6');
      const hasScaniaSuper = list.some((m) => m.name.toUpperCase().includes('SUPER 560'));
      const hasRegionalTargets = list.some((m) => m.regionalTargets && Object.keys(m.regionalTargets).length > 0);
      if (!hasVolvoEuro6 || !hasScaniaSuper || !hasRegionalTargets) {
        await this.syncOfficialModels();
        return OFFICIAL_MODELS;
      }
      return list;
    } catch (e) {
      console.warn('Firestore getModels error, using fallback:', e);
      return OFFICIAL_MODELS;
    }
  },

  async syncOfficialModels(): Promise<VehicleModel[]> {
    try {
      for (const m of OFFICIAL_MODELS) {
        await setDoc(doc(db, 'models', m.id), {
          ...m,
          updatedAt: new Date().toISOString(),
        });
      }
      return OFFICIAL_MODELS;
    } catch (e) {
      console.error('Erro ao sincronizar modelos oficiais no Firestore:', e);
      return OFFICIAL_MODELS;
    }
  },

  async saveModel(model: VehicleModel): Promise<void> {
    try {
      await setDoc(doc(db, 'models', model.id), {
        ...model,
        updatedAt: new Date().toISOString(),
      });
    } catch (e) {
      console.error('Firestore saveModel error:', e);
    }
  },

  async deleteModel(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'models', id));
    } catch (e) {
      console.error('Firestore deleteModel error:', e);
    }
  },

  // --- TRIPS ---
  async getTrips(): Promise<Trip[]> {
    try {
      const snap = await getDocs(collection(db, 'trips'));
      if (snap.empty) return [];
      return snap.docs.map((d) => d.data() as Trip);
    } catch (e) {
      console.warn('Firestore getTrips error:', e);
      return [];
    }
  },

  async saveTrip(trip: Trip): Promise<void> {
    try {
      await setDoc(doc(db, 'trips', trip.id), {
        ...trip,
        updatedAt: new Date().toISOString(),
      });
    } catch (e) {
      console.error('Firestore saveTrip error:', e);
    }
  },

  async deleteTrip(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'trips', id));
    } catch (e) {
      console.error('Firestore deleteTrip error:', e);
    }
  },

  // --- AUDIT LOGS ---
  async getAuditLogs(): Promise<AuditRecord[]> {
    try {
      const snap = await getDocs(collection(db, 'auditLogs'));
      if (snap.empty) return [];
      return snap.docs.map((d) => d.data() as AuditRecord);
    } catch (e) {
      console.warn('Firestore getAuditLogs error:', e);
      return [];
    }
  },

  async saveAuditLog(log: AuditRecord): Promise<void> {
    try {
      await setDoc(doc(db, 'auditLogs', log.id), log);
    } catch (e) {
      console.error('Firestore saveAuditLog error:', e);
    }
  },

  // --- INTEGRATION SETTINGS ---
  async getSettings(): Promise<IntegrationSettings> {
    try {
      const snap = await getDoc(doc(db, 'settings', 'integrations'));
      if (snap.exists()) {
        const data = snap.data() as IntegrationSettings;
        // Merge com os novos campos de abastecimento se não existirem
        const merged: IntegrationSettings = {
          ...defaultIntegrationSettings,
          ...data,
          sankhya: {
            ...defaultIntegrationSettings.sankhya,
            ...(data.sankhya || {}),
          },
        };
        try {
          localStorage.setItem('aj_integration_settings', JSON.stringify(merged));
        } catch {
          // ignore
        }
        return merged;
      }
      // Save defaults if not exist
      await setDoc(doc(db, 'settings', 'integrations'), defaultIntegrationSettings);
      return defaultIntegrationSettings;
    } catch (e) {
      console.warn('Firestore getSettings error, returning local fallback or defaults:', e);
      try {
        const local = localStorage.getItem('aj_integration_settings');
        if (local) {
          const parsed = JSON.parse(local);
          return {
            ...defaultIntegrationSettings,
            ...parsed,
            sankhya: {
              ...defaultIntegrationSettings.sankhya,
              ...(parsed.sankhya || {}),
            },
          };
        }
      } catch {
        // ignore
      }
      return defaultIntegrationSettings;
    }
  },

  async saveSettings(settings: IntegrationSettings): Promise<void> {
    const enriched = {
      ...settings,
      firebase: {
        ...settings.firebase,
        lastSync: new Date().toISOString(),
      },
    };
    try {
      await setDoc(doc(db, 'settings', 'integrations'), enriched);
    } catch (e) {
      console.error('Firestore saveSettings error:', e);
    }
    try {
      localStorage.setItem('aj_integration_settings', JSON.stringify(enriched));
    } catch {
      // ignore
    }
  },

  // --- ABASTECIMENTOS & VALOR DO COMBUSTÍVEL (SANKHYA TGFABAS / GESTÃO DE FROTAS) ---
  async getFuelings(): Promise<FuelingRecord[]> {
    try {
      const snap = await getDocs(collection(db, 'fuelings'));
      if (snap.empty) {
        const local = localStorage.getItem('aj_fuelings');
        return local ? JSON.parse(local) : [];
      }
      const list = snap.docs.map((d) => d.data() as FuelingRecord);
      list.sort((a, b) => new Date(b.dateTime).getTime() - new Date(a.dateTime).getTime());
      try {
        localStorage.setItem('aj_fuelings', JSON.stringify(list));
      } catch {
        // ignore
      }
      return list;
    } catch (e) {
      console.warn('Firestore getFuelings error, using local fallback:', e);
      try {
        const local = localStorage.getItem('aj_fuelings');
        return local ? JSON.parse(local) : [];
      } catch {
        return [];
      }
    }
  },

  async saveFueling(fueling: FuelingRecord): Promise<void> {
    try {
      await setDoc(doc(db, 'fuelings', fueling.id), {
        ...fueling,
        updatedAt: new Date().toISOString(),
      });
    } catch (e) {
      console.error('Firestore saveFueling error:', e);
    }
    try {
      const local = localStorage.getItem('aj_fuelings');
      let current: FuelingRecord[] = local ? JSON.parse(local) : [];
      const idx = current.findIndex((f) => f.id === fueling.id);
      if (idx >= 0) {
        current[idx] = fueling;
      } else {
        current = [fueling, ...current];
      }
      localStorage.setItem('aj_fuelings', JSON.stringify(current));
    } catch {
      // ignore
    }
  },

  async deleteFueling(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'fuelings', id));
    } catch (e) {
      console.error('Firestore deleteFueling error:', e);
    }
    try {
      const local = localStorage.getItem('aj_fuelings');
      if (local) {
        const current = JSON.parse(local) as FuelingRecord[];
        const updated = current.filter((f) => f.id !== id);
        localStorage.setItem('aj_fuelings', JSON.stringify(updated));
      }
    } catch {
      // ignore
    }
  },

  // --- ROUTE GEOFENCES (CERCA ELETRÔNICA / RETORNO VAZIO) ---
  async getGeofences(): Promise<RouteGeofence[]> {
    try {
      const snap = await getDocs(collection(db, 'geofences'));
      if (snap.empty) {
        return [];
      }
      const list = snap.docs.map((d) => d.data() as RouteGeofence);
      // Remove automaticamente qualquer dado fictício legado se existir
      const realList = list.filter(
        (g) =>
          !g.id.startsWith('GEO-SANTOS-') &&
          !g.id.startsWith('GEO-PARANAGUA-') &&
          !g.id.startsWith('GEO-MIRITITUBA-') &&
          !g.id.startsWith('GEO-BARCARENA-') &&
          !g.id.startsWith('GEO-RIOVERDE-')
      );
      return realList;
    } catch (e) {
      console.warn('Firestore getGeofences error, using local fallback:', e);
      const local = localStorage.getItem('aj_geofences');
      if (local) {
        try {
          const parsed = JSON.parse(local) as RouteGeofence[];
          return parsed.filter(
            (g) =>
              !g.id.startsWith('GEO-SANTOS-') &&
              !g.id.startsWith('GEO-PARANAGUA-') &&
              !g.id.startsWith('GEO-MIRITITUBA-') &&
              !g.id.startsWith('GEO-BARCARENA-') &&
              !g.id.startsWith('GEO-RIOVERDE-')
          );
        } catch {
          // ignore
        }
      }
      return [];
    }
  },

  async saveGeofence(geofence: RouteGeofence): Promise<void> {
    try {
      await setDoc(doc(db, 'geofences', geofence.id), {
        ...geofence,
        updatedAt: new Date().toISOString(),
      });
    } catch (e) {
      console.error('Firestore saveGeofence error:', e);
    }
    try {
      const local = localStorage.getItem('aj_geofences');
      let current: RouteGeofence[] = local ? JSON.parse(local) : [];
      const idx = current.findIndex((g) => g.id === geofence.id);
      if (idx >= 0) {
        current[idx] = geofence;
      } else {
        current = [geofence, ...current];
      }
      localStorage.setItem('aj_geofences', JSON.stringify(current));
    } catch {
      // ignore
    }
  },

  async deleteGeofence(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'geofences', id));
    } catch (e) {
      console.error('Firestore deleteGeofence error:', e);
    }
    try {
      const local = localStorage.getItem('aj_geofences');
      if (local) {
        const current = JSON.parse(local) as RouteGeofence[];
        const updated = current.filter((g) => g.id !== id);
        localStorage.setItem('aj_geofences', JSON.stringify(updated));
      }
    } catch {
      // ignore
    }
  },

  async purgeExampleGeofences(): Promise<void> {
    const exampleIds = [
      'GEO-SANTOS-TIPLAM',
      'GEO-PARANAGUA-ROCHA',
      'GEO-MIRITITUBA-ETC',
      'GEO-BARCARENA-VILADOCONDE',
      'GEO-RIOVERDE-TERMINAL',
    ];
    for (const id of exampleIds) {
      try {
        await deleteDoc(doc(db, 'geofences', id));
      } catch (e) {
        console.warn(`Erro ao purgar ${id}:`, e);
      }
    }
    try {
      localStorage.removeItem('aj_geofences');
    } catch {
      // ignore
    }
  },

  async purgeAllOperationalData(): Promise<void> {
    const collectionsToPurge = ['vehicles', 'drivers', 'trips', 'audit_logs'];
    for (const colName of collectionsToPurge) {
      try {
        const snap = await getDocs(collection(db, colName));
        if (!snap.empty) {
          const batch = writeBatch(db);
          snap.docs.forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
      } catch (e) {
        console.warn(`Erro ao limpar coleção Firestore ${colName}:`, e);
      }
    }
    try {
      localStorage.removeItem('aj_vehicles');
      localStorage.removeItem('aj_drivers');
      localStorage.removeItem('aj_trips');
      localStorage.removeItem('aj_audit_logs');
      localStorage.removeItem('aj_geofences');
    } catch {
      // ignore
    }
  },
};

