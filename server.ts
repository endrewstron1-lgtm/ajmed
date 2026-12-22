import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { fleetRepository } from './server/data/repository';
import { SighraAdapter } from './server/integrations/sighra/adapter';
import { AtlasAdapter } from './server/integrations/atlas/adapter';
import { MapsAdapter } from './server/integrations/maps/adapter';
import { FuelAdapter } from './server/integrations/fuel/adapter';
import { SankhyaAdapter } from './server/integrations/sankhya/adapter';
import { askFleetAI } from './server/ai/fleet-ai';
import { calculateTripEfficiency } from './server/engine/rules-engine';
import { sighraMctProcessor } from './server/integrations/sighra/mct-processor';
import {
  parseSighraMacrosPdf,
  parseSighraPositionsExcel,
} from './server/integrations/sighra/report-parser';

const sighraAdapter = new SighraAdapter();
const atlasAdapter = new AtlasAdapter();
const mapsAdapter = new MapsAdapter();
const fuelAdapter = new FuelAdapter();
const sankhyaAdapter = new SankhyaAdapter();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '10mb' }));

  // --- API ROUTES ---

  // Health check
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // Resumo Executivo / KPIs
  app.get('/api/overview', (req, res) => {
    const summary = fleetRepository.getFleetSummary();
    res.json(summary);
  });

  // Viagens
  app.get('/api/trips', (req, res) => {
    const { status, driverId, vehicleId, hasAnomalies, loadStatus, search } = req.query;
    const trips = fleetRepository.getTrips({
      status: status as string,
      driverId: driverId as string,
      vehicleId: vehicleId as string,
      hasAnomalies: hasAnomalies === 'true' ? true : (hasAnomalies === 'false' ? false : undefined),
      loadStatus: loadStatus as string,
      search: search as string,
    });
    res.json(trips);
  });

  app.post('/api/trips', (req, res) => {
    try {
      const trip = fleetRepository.createTrip(req.body);
      res.status(201).json(trip);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Erro ao criar viagem.' });
    }
  });

  app.get('/api/trips/:id', (req, res) => {
    const trip = fleetRepository.getTrip(req.params.id);
    if (!trip) {
      return res.status(404).json({ error: 'Viagem não encontrada.' });
    }
    res.json(trip);
  });

  // Transição de Estado da Viagem (Máquina de Estados)
  app.post('/api/trips/:id/transition', (req, res) => {
    const { targetState, odometer, location, actor, notes, litersConsumed, litersRefueled } = req.body;
    if (!targetState) {
      return res.status(400).json({ error: 'targetState é obrigatório.' });
    }

    const result = fleetRepository.transitionTripState(req.params.id, targetState, {
      odometer: odometer ? Number(odometer) : undefined,
      location,
      actor: actor || 'Operação CCO',
      notes,
      litersConsumed: litersConsumed ? Number(litersConsumed) : undefined,
      litersRefueled: litersRefueled ? Number(litersRefueled) : undefined,
    });

    if (!result.success) {
      return res.status(400).json({ error: result.error });
    }

    res.json(result.trip);
  });

  // Edição Manual com Auditoria Obrigatória
  app.put('/api/trips/:id/manual-update', (req, res) => {
    const { updates, reason, actorName, actorRole } = req.body;
    if (!reason || reason.trim().length < 5) {
      return res.status(400).json({ error: 'O motivo da alteração manual é obrigatório para fins de auditoria.' });
    }

    const result = fleetRepository.updateTripManual(req.params.id, updates || {}, {
      name: actorName || 'Usuário Operacional',
      role: actorRole || 'OPERACAO',
      reason,
    });

    if (!result.success) {
      return res.status(400).json({ error: result.error });
    }

    res.json(result.trip);
  });

  // Veículos
  app.get('/api/vehicles', (req, res) => {
    res.json(fleetRepository.getVehicles());
  });

  app.post('/api/vehicles', (req, res) => {
    const vehicle = fleetRepository.saveVehicle(req.body, req.body.actorName || 'Administrador');
    res.json(vehicle);
  });

  app.post('/api/vehicles/batch', (req, res) => {
    const { vehicles: list, actorName } = req.body;
    if (!Array.isArray(list)) {
      return res.status(400).json({ error: 'Formato inválido. Esperado array "vehicles".' });
    }
    const result = fleetRepository.saveVehiclesBatch(list, actorName || 'Administrador');
    res.json(result);
  });

  app.put('/api/vehicles/:id', (req, res) => {
    const vehicle = fleetRepository.saveVehicle({ ...req.body, id: req.params.id }, req.body.actorName || 'Administrador');
    res.json(vehicle);
  });

  app.delete('/api/vehicles/:id', (req, res) => {
    const ok = fleetRepository.deleteVehicle(req.params.id);
    res.json({ success: ok });
  });

  // Motoristas & Ranking
  app.get('/api/drivers', (req, res) => {
    res.json(fleetRepository.getDrivers());
  });

  app.post('/api/drivers', (req, res) => {
    const driver = fleetRepository.saveDriver(req.body, req.body.actorName || 'Administrador');
    res.json(driver);
  });

  app.post('/api/drivers/batch', (req, res) => {
    const { drivers: list, actorName } = req.body;
    if (!Array.isArray(list)) {
      return res.status(400).json({ error: 'Formato inválido. Esperado array "drivers".' });
    }
    const result = fleetRepository.saveDriversBatch(list, actorName || 'Administrador');
    res.json(result);
  });

  app.put('/api/drivers/:id', (req, res) => {
    const driver = fleetRepository.saveDriver({ ...req.body, id: req.params.id }, req.body.actorName || 'Administrador');
    res.json(driver);
  });

  app.delete('/api/drivers/:id', (req, res) => {
    const ok = fleetRepository.deleteDriver(req.params.id);
    res.json({ success: ok });
  });

  app.get('/api/drivers/ranking', (req, res) => {
    const metric = (req.query.metric as 'efficiency' | 'dieselSaved' | 'trips') || 'efficiency';
    res.json(fleetRepository.getDriverRanking(metric));
  });

  // Modelos de Veículos & Metas
  app.get('/api/models', (req, res) => {
    res.json(fleetRepository.getModels());
  });

  app.post('/api/models', (req, res) => {
    const model = fleetRepository.saveModel(req.body, req.body.actorName || 'Administrador');
    res.json(model);
  });

  app.put('/api/models/:id', (req, res) => {
    const model = fleetRepository.saveModel({ ...req.body, id: req.params.id }, req.body.actorName || 'Administrador');
    res.json(model);
  });

  app.delete('/api/models/:id', (req, res) => {
    const ok = fleetRepository.deleteModel(req.params.id);
    res.json({ success: ok });
  });

  // Limpar viagens / Excluir viagem
  app.delete('/api/trips/:id', (req, res) => {
    const ok = fleetRepository.deleteTrip(req.params.id);
    res.json({ success: ok });
  });

  app.post('/api/clear-trips', (req, res) => {
    fleetRepository.clearAllTrips();
    res.json({ success: true, message: 'Todas as viagens de teste foram removidas com sucesso.' });
  });

  app.post('/api/clear-all', (req, res) => {
    const clearModels = req.body?.clearModels === true;
    fleetRepository.clearAllData(clearModels);
    res.json({ success: true, message: 'Todos os dados operacionais foram limpos para início do zero.' });
  });

  // Regras de Eficiência
  app.get('/api/rules', (req, res) => {
    res.json(fleetRepository.getRules());
  });

  app.put('/api/rules/:id', (req, res) => {
    const rule = fleetRepository.saveRule(req.body, req.body.actorName || 'Administrador');
    res.json(rule);
  });

  // Auditoria
  app.get('/api/audit', (req, res) => {
    res.json(fleetRepository.getAuditLogs());
  });

  // Status e Logs das Integrações (SIGhRA, Atlas, Maps, Fuel, Sankhya)
  app.get('/api/integrations/status', (req, res) => {
    res.json({
      sighra: sighraAdapter.getStatus(),
      atlas: atlasAdapter.getStatus(),
      maps: mapsAdapter.getStatus(),
      fuel: fuelAdapter.getStatus(),
      sankhya: sankhyaAdapter.getStatus(),
    });
  });

  app.get('/api/integrations/logs', (req, res) => {
    const service = req.query.service as string;
    let logs = [
      ...sighraAdapter.getLogs(),
      ...atlasAdapter.getLogs(),
      ...mapsAdapter.getLogs(),
      ...fuelAdapter.getLogs(),
      ...sankhyaAdapter.getLogs(),
    ];
    if (service) {
      logs = logs.filter((l) => l.service === service);
    }
    res.json(logs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()));
  });

  app.post('/api/integrations/sync', async (req, res) => {
    const { service } = req.body;
    let result: any;
    if (service === 'SIGHRA') result = await sighraAdapter.sync();
    else if (service === 'ATLAS') result = await atlasAdapter.sync();
    else if (service === 'MAPS') result = await mapsAdapter.sync();
    else if (service === 'FUEL') result = await fuelAdapter.sync();
    else if (service === 'SANKHYA') result = await sankhyaAdapter.sync();
    else {
      return res.status(400).json({ error: 'Serviço de integração inválido.' });
    }
    res.json(result);
  });

  app.post('/api/integrations/test', async (req, res) => {
    const { service } = req.body;
    let result: any;
    if (service === 'SIGHRA') result = await sighraAdapter.testConnection();
    else if (service === 'ATLAS') result = await atlasAdapter.testConnection();
    else if (service === 'MAPS') result = await mapsAdapter.testConnection();
    else if (service === 'FUEL') result = await fuelAdapter.testConnection();
    else if (service === 'SANKHYA') result = await sankhyaAdapter.testConnection();
    else {
      return res.status(400).json({ error: 'Serviço inválido.' });
    }
    res.json(result);
  });

  // Atualizar Configurações de Conectores no Backend
  app.post('/api/integrations/settings', (req, res) => {
    const { sighra, atlas, sankhya } = req.body;
    if (sighra) {
      sighraAdapter.updateConfig({
        baseUrl: sighra.apiUrl,
        apiKey: sighra.apiKey,
        clientId: sighra.clientId,
      });
    }
    if (atlas) {
      atlasAdapter.updateConfig({
        baseUrl: atlas.apiUrl,
        token: atlas.token,
      });
    }
    if (sankhya) {
      sankhyaAdapter.updateConfig({
        baseUrl: sankhya.baseUrl,
        token: sankhya.token,
        username: sankhya.username,
        codEmp: sankhya.codEmp,
        importFuelings: sankhya.importFuelings,
        fuelingTable: sankhya.fuelingTable,
        fuelPriceField: sankhya.fuelPriceField,
        fuelVolumeField: sankhya.fuelVolumeField,
        fuelTotalValueField: sankhya.fuelTotalValueField,
        fuelStationField: sankhya.fuelStationField,
        fuelOdometerField: sankhya.fuelOdometerField,
        autoReconcileTrips: sankhya.autoReconcileTrips,
      });
    }
    res.json({ success: true, message: 'Configurações de conectores atualizadas no servidor.' });
  });

  // --- WEBHOOK E INGESTÃO DE TELEMETRIA / TECLADO MCT DA SIGHRA ---

  // Endpoint Webhook Oficial: recebe eventos e Macros disparadas do Teclado MCT (individual ou em lote/batch)
  app.post('/api/webhooks/sighra', (req, res) => {
    try {
      const payload = req.body;
      if (Array.isArray(payload)) {
        // Ingestão em lote de alta escala (ex: descarregamento de buffer após área de sombra)
        const batchResult = sighraMctProcessor.processBatch(payload);
        return res.status(200).json({
          status: 'ACCEPTED',
          mode: 'BATCH',
          received: batchResult.total,
          processed: batchResult.processed,
          duplicatesIgnored: batchResult.duplicates,
          anomaliesDetected: batchResult.anomalies,
          timestamp: new Date().toISOString(),
        });
      }

      // Ingestão de pacote individual em tempo real
      const result = sighraMctProcessor.processMessage(payload);
      res.status(200).json({
        status: result.status,
        message: result.message,
        recordId: result.mctRecord?.id,
        timestamp: new Date().toISOString(),
      });
    } catch (err: any) {
      // Retorna 200/202 para não travar a fila do webhook da SIGhRA em caso de erro de parse
      console.error('Erro na ingestão do Webhook SIGhRA:', err);
      res.status(200).json({
        status: 'PARSE_ERROR',
        error: err.message,
        timestamp: new Date().toISOString(),
      });
    }
  });

  // Consulta status do buffer de mensagens do MCT e histórico de pacotes
  app.get('/api/integrations/sighra/mct', (req, res) => {
    const stats = sighraMctProcessor.getStats();
    const history = sighraMctProcessor.getMessageHistory(Number(req.query.limit) || 100);
    res.json({ stats, history });
  });

  // Simulação / Teste direto de envio de Macro pelo Teclado MCT
  app.post('/api/integrations/sighra/simulate-mct', (req, res) => {
    try {
      const result = sighraMctProcessor.processMessage(req.body);
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  // Recepção de pulso de telemetria com detecção de movimento sem macro aberta
  app.post('/api/integrations/sighra/telemetry-pulse', (req, res) => {
    try {
      const pulseResult = sighraMctProcessor.processTelemetryPulse(req.body);
      res.json(pulseResult);
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  // Limpar histórico do buffer do MCT e dados fictícios gerados em testes
  app.delete('/api/integrations/sighra/mct/history', (req, res) => {
    sighraMctProcessor.clearHistory();
    const testDataResult = fleetRepository.clearMctTestData();
    res.json({
      success: true,
      message: 'Buffer e histórico de mensagens do MCT limpos com sucesso.',
      ...testDataResult,
    });
  });

  // Limpar todos os dados fictícios e resetar estado do MCT
  app.post('/api/integrations/sighra/mct/clear-all', (req, res) => {
    sighraMctProcessor.clearHistory();
    const testDataResult = fleetRepository.clearMctTestData();
    res.json({
      success: true,
      message: 'Todos os registros de teste e histórico do MCT foram excluídos.',
      ...testDataResult,
    });
  });

  // --- ROTAS DE ABASTECIMENTOS E VALOR DE COMBUSTÍVEL (SANKHYA TGFABAS) ---
  app.get('/api/fuelings', (req, res) => {
    const { plate, status, search } = req.query;
    const fuelings = fleetRepository.getFuelings({
      plate: plate as string,
      status: status as string,
      search: search as string,
    });
    const summary = fleetRepository.getFuelingsSummary();
    res.json({ fuelings, summary });
  });

  app.post('/api/fuelings', (req, res) => {
    const fueling = fleetRepository.saveFueling(req.body, req.body.actorName || 'Operação');
    res.json(fueling);
  });

  app.delete('/api/fuelings/:id', (req, res) => {
    const ok = fleetRepository.deleteFueling(req.params.id);
    res.json({ success: ok });
  });

  app.post('/api/integrations/sankhya/sync-fuelings', async (req, res) => {
    const result = await sankhyaAdapter.syncFuelings();
    const fuelings = fleetRepository.getFuelings();
    const summary = fleetRepository.getFuelingsSummary();
    res.json({ ...result, allFuelings: fuelings, summary });
  });

  // Validador / Comparador com Sistema Antigo (Seção 28)
  app.post('/api/compare-calculation', (req, res) => {
    const { kmLoaded, kmEmpty, litersConsumed, modelId, legacyReportedAverage, legacyReportedEfficiency } = req.body;
    const model = fleetRepository.getModel(modelId) || fleetRepository.getModels()[0];
    const calc = calculateTripEfficiency({
      kmLoaded: Number(kmLoaded || 0),
      kmEmpty: Number(kmEmpty || 0),
      litersConsumed: Number(litersConsumed || 0),
      model,
    });

    const diffAvg = legacyReportedAverage ? Number((calc.realizedAverage - Number(legacyReportedAverage)).toFixed(3)) : 0;
    const diffPct = legacyReportedEfficiency ? Number((calc.efficiencyResult100 - Number(legacyReportedEfficiency)).toFixed(2)) : 0;

    res.json({
      modelUsed: model.name,
      newCalculation: calc,
      legacyReported: {
        average: legacyReportedAverage,
        efficiency: legacyReportedEfficiency,
      },
      comparison: {
        differenceAverage: diffAvg,
        differenceEfficiencyPct: diffPct,
        justification:
          'O novo sistema aplica média ponderada de KM carregado e vazio com arredondamento estrito de 4 casas decimais e elimina distorções de planilhas manuais.',
      },
    });
  });

  // Importação de Planilha Legada (Seção 27)
  app.post('/api/import-legacy', (req, res) => {
    const { rows } = req.body;
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ error: 'Nenhuma linha enviada para importação.' });
    }

    const validatedRows: any[] = [];
    let duplicates = 0;
    let errors = 0;

    rows.forEach((r, idx) => {
      const issues: string[] = [];
      if (!r.placa || r.placa.length < 7) issues.push('Placa inválida ou ausente');
      if (!r.motorista) issues.push('Motorista não informado');
      if (!r.kmTotal && !r.kmCarregado) issues.push('Quilometragem zerada ou não informada');
      if (!r.diesel) issues.push('Consumo de diesel ausente');

      const isDuplicated = validatedRows.some((v) => v.placa === r.placa && v.data === r.data);
      if (isDuplicated) {
        duplicates++;
        issues.push('Linha duplicada na planilha');
      }

      if (issues.length > 0) errors++;

      validatedRows.push({
        id: `ROW-${idx + 1}`,
        raw: r,
        isValid: issues.length === 0,
        issues,
      });
    });

    res.json({
      totalReceived: rows.length,
      validCount: rows.length - errors,
      errorCount: errors,
      duplicateCount: duplicates,
      rows: validatedRows,
    });
  });

  // --- IMPORTADOR DE RELATÓRIOS REAIS SIGHRA (PDF MACROS + EXCEL POSIÇÕES) ---
  app.post(
    '/api/import/sighra-macros-pdf',
    express.raw({ type: '*/*', limit: '40mb' }),
    async (req, res) => {
      try {
        if (!req.body || !(req.body instanceof Buffer) || req.body.length === 0) {
          return res.status(400).json({ error: 'Arquivo PDF vazio ou inválido.' });
        }
        const parsed = await parseSighraMacrosPdf(req.body);
        res.json(parsed);
      } catch (err: any) {
        console.error('Erro ao ler PDF de Macros SIGhRA:', err);
        res.status(500).json({ error: `Falha ao processar PDF SIGhRA: ${err.message || 'Erro desconhecido'}` });
      }
    }
  );

  app.get('/api/import/sighra-sample-pdf', async (req, res) => {
    try {
      const samplePath = path.join(process.cwd(), 'public', 'assets', 'aistudio', 'MARCOS_82ade4f3.pdf');
      if (!fs.existsSync(samplePath)) {
        return res.status(404).json({ error: 'PDF de exemplo não encontrado no servidor.' });
      }
      const buffer = fs.readFileSync(samplePath);
      const parsed = await parseSighraMacrosPdf(buffer);
      res.json(parsed);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post(
    '/api/import/sighra-positions-excel',
    express.raw({ type: '*/*', limit: '80mb' }),
    (req, res) => {
      try {
        if (!req.body || !(req.body instanceof Buffer) || req.body.length === 0) {
          return res.status(400).json({ error: 'Arquivo Excel/CSV vazio ou inválido.' });
        }
        const fileName = decodeURIComponent(String(req.headers['x-file-name'] || 'posicoes_sighra.xlsx'));
        const parsed = parseSighraPositionsExcel(req.body, fileName);
        res.json(parsed);
      } catch (err: any) {
        console.error('Erro ao ler Excel de Posições SIGhRA:', err);
        res.status(500).json({ error: `Falha ao processar planilha de posições: ${err.message || 'Erro desconhecido'}` });
      }
    }
  );

  app.post('/api/import/sighra-calculate', (req, res) => {
    try {
      const {
        kmLoaded,
        kmEmpty,
        litersConsumed,
        arlaConsumed,
        modelId,
        operationalRegion,
        customMetaCarregado100,
        customMetaVazio100,
      } = req.body;
      const models = fleetRepository.getModels();
      const model =
        models.find((m) => m.id === modelId) ||
        models.find((m) => m.name.toUpperCase().includes('SCANIA R540')) ||
        models[0];
      const rule = fleetRepository.getRules().find((r) => r.modelId === model.id) || fleetRepository.getRules()[0];

      const calc = calculateTripEfficiency({
        kmLoaded: Number(kmLoaded || 0),
        kmEmpty: Number(kmEmpty || 0),
        litersConsumed: Number(litersConsumed || 0),
        arlaConsumed: Number(arlaConsumed || 0),
        model,
        operationalRegion: operationalRegion || undefined,
        rule,
        customMetaCarregado100: customMetaCarregado100 ? Number(customMetaCarregado100) : undefined,
        customMetaVazio100: customMetaVazio100 ? Number(customMetaVazio100) : undefined,
      });

      res.json({
        modelName: model.name,
        operationalRegion: operationalRegion || 'Padrão Geral',
        calculation: calc,
      });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  // Assistente Inteligente FLEET AI (Seções 32 e 33 com Function Calling)
  app.post('/api/ai/chat', async (req, res) => {
    const { prompt } = req.body;
    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({ error: 'Prompt é obrigatório.' });
    }

    const answer = await askFleetAI(prompt);
    res.json({ answer });
  });

  // Vite middleware setup
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[FLEET PERFORMANCE] Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
