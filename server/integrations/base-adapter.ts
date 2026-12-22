import { IntegrationLog, IntegrationStatus, IntegrationServiceName } from '../../src/types';

export interface AdapterConfig {
  baseUrl?: string;
  apiKey?: string;
  clientId?: string;
  username?: string;
  token?: string;
  codEmp?: string;
  timeoutMs?: number;
  maxRetries?: number;
  [key: string]: any;
}

export abstract class BaseIntegrationAdapter {
  protected serviceName: IntegrationServiceName;
  protected config: AdapterConfig;
  protected logs: IntegrationLog[] = [];
  protected lastSyncAt: string | null = null;
  protected syncedRecordsCount = 0;
  protected errorCount = 0;
  protected cache: Map<string, { data: any; expiresAt: number }> = new Map();

  constructor(serviceName: IntegrationServiceName, config: AdapterConfig = {}) {
    this.serviceName = serviceName;
    this.config = {
      timeoutMs: config.timeoutMs || 5000,
      maxRetries: config.maxRetries || 2,
      ...config,
    };
  }

  public updateConfig(newConfig: Partial<AdapterConfig>) {
    this.config = {
      ...this.config,
      ...newConfig,
    };
  }

  public abstract testConnection(): Promise<{ success: boolean; message: string }>;
  public abstract sync(): Promise<{ success: boolean; syncedCount: number; message: string }>;

  public getStatus(): IntegrationStatus {
    const isMock = !this.hasCredentials();
    return {
      service: this.serviceName,
      name: this.getDisplayName(),
      status: isMock ? 'MOCK_MODE' : 'CONNECTED',
      lastSyncAt: this.lastSyncAt,
      recordsSyncedCount: this.syncedRecordsCount,
      errorCount: this.errorCount,
      hasCredentialsConfigured: this.hasCredentials(),
      endpointUrl: this.config.baseUrl || 'Não configurado (utilizando Mock Adapter)',
      authMethod: this.getAuthMethod(),
      notes: isMock
        ? 'Operando com Mock Adapter e dados de demonstração. Conector pronto para receber credenciais reais via variáveis de ambiente.'
        : 'Conector operacional e autenticado.',
    };
  }

  public getLogs(): IntegrationLog[] {
    return [...this.logs].slice(-50);
  }

  protected log(action: string, status: 'SUCCESS' | 'WARNING' | 'ERROR', message: string, payload?: any, durationMs = 0) {
    const entry: IntegrationLog = {
      id: `LOG-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      timestamp: new Date().toISOString(),
      service: this.serviceName,
      action,
      status,
      message,
      payloadSummary: payload ? JSON.stringify(payload).slice(0, 180) : undefined,
      durationMs,
    };
    this.logs.unshift(entry);
    if (this.logs.length > 100) this.logs.pop();
  }

  protected abstract hasCredentials(): boolean;
  protected abstract getDisplayName(): string;
  protected abstract getAuthMethod(): string;
}
