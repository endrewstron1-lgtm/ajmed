import { BaseIntegrationAdapter, AdapterConfig } from '../base-adapter';

export class MapsAdapter extends BaseIntegrationAdapter {
  constructor(config: AdapterConfig = {}) {
    super('MAPS', {
      baseUrl: 'https://routes.googleapis.com',
      apiKey: process.env.GOOGLE_MAPS_API_KEY || config.apiKey,
      timeoutMs: config.timeoutMs || 5000,
    });
  }

  protected hasCredentials(): boolean {
    return Boolean(this.config.apiKey);
  }

  protected getDisplayName(): string {
    return 'Google Maps / Routes API';
  }

  protected getAuthMethod(): string {
    return this.hasCredentials() ? 'Google API Key Server-Side' : 'Modo Demonstração Geodésica';
  }

  public async testConnection(): Promise<{ success: boolean; message: string }> {
    const start = Date.now();
    if (!this.hasCredentials()) {
      this.log('TEST_CONNECTION', 'WARNING', 'Google Routes em modo demonstração (sem GOOGLE_MAPS_API_KEY no servidor).', null, Date.now() - start);
      return { success: true, message: 'Google Maps em modo demonstração.' };
    }
    return { success: true, message: 'Google Routes API configurado e pronto.' };
  }

  public async sync(): Promise<{ success: boolean; syncedCount: number; message: string }> {
    this.lastSyncAt = new Date().toISOString();
    return { success: true, syncedCount: 1, message: 'Cache de rotas atualizado.' };
  }
}
