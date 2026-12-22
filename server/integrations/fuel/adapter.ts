import { BaseIntegrationAdapter, AdapterConfig } from '../base-adapter';

export class FuelAdapter extends BaseIntegrationAdapter {
  constructor(config: AdapterConfig = {}) {
    super('FUEL', {
      timeoutMs: 4000,
      ...config,
    });
  }

  protected hasCredentials(): boolean {
    return true; // Sistema interno de abastecimento / bombas internas / cartões combustível
  }

  protected getDisplayName(): string {
    return 'Módulo de Abastecimentos & CT-e';
  }

  protected getAuthMethod(): string {
    return 'Integrador Interno / Repositório Central';
  }

  public async testConnection(): Promise<{ success: boolean; message: string }> {
    return { success: true, message: 'Canal de dados de abastecimento conectado.' };
  }

  public async sync(): Promise<{ success: boolean; syncedCount: number; message: string }> {
    const start = Date.now();
    this.lastSyncAt = new Date().toISOString();
    const simulatedCount = 18;
    this.syncedRecordsCount += simulatedCount;
    this.log('SYNC_FUEL', 'SUCCESS', `${simulatedCount} abastecimentos de diesel e Arla sincronizados com as viagens.`, null, Date.now() - start);
    return { success: true, syncedCount: simulatedCount, message: 'Dados de combustível atualizados com sucesso.' };
  }
}
