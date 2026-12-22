import * as XLSX from 'xlsx';

export interface ParsedMacroEvent {
  id: string;
  page: number;
  macroType: string;
  location: string;
  odometer: number;
  dateTimeStr: string;
  isoTimestamp: string;
  login: string | null;
  informe: string | null;
  loadStatus: 'CARREGADO' | 'VAZIO' | 'INDEFINIDO';
  isEchoDuplicate: boolean;
}

export interface ParsedTripLeg {
  id: string;
  legNumber: number;
  startTime: string;
  endTime: string;
  origin: string;
  destination: string;
  odometerStart: number;
  odometerEnd: number;
  km: number;
  status: 'CARREGADO' | 'VAZIO';
  login: string;
  closedByEndMacro: boolean;
  notes?: string;
}

export interface SighraMacrosParseResult {
  header: {
    client: string;
    plate: string;
    fleet: string;
    period: string;
    totalPages: number;
  };
  summary: {
    totalEvents: number;
    validEvents: number;
    echoDuplicatesIgnored: number;
    initialOdometer: number;
    finalOdometer: number;
    totalKmFullPeriod: number;
    kmLoadedRaw: number;
    kmEmptyRaw: number;
    loadFactorRaw: number;
    closedTripCutoffDate: string | null;
    closedTripCutoffOdometer: number | null;
    closedPeriodTotalKm: number | null;
    openTailKm: number;
    loginsFound: string[];
  };
  anomalies: Array<{
    severity: 'ALTA' | 'MEDIA' | 'INFO';
    date: string;
    title: string;
    description: string;
  }>;
  legs: ParsedTripLeg[];
  events: ParsedMacroEvent[];
}

export interface SighraPositionsParseResult {
  fileName: string;
  sheetName: string;
  totalRows: number;
  detectedColumns: string[];
  hasCanFuelColumn: boolean;
  summary: {
    periodStart: string | null;
    periodEnd: string | null;
    initialOdometer: number;
    finalOdometer: number;
    totalKm: number;
    maxSpeed: number;
    avgMovingSpeed: number;
    movingPointsCount: number;
    idleEngineOnCount: number;
    detectedFuelLiters: number | null;
    detectedArlaLiters: number | null;
  };
  dailyCheckpoints: Array<{
    date: string;
    minOdometer: number;
    maxOdometer: number;
    kmDay: number;
    maxSpeed: number;
    firstLocation: string;
    lastLocation: string;
  }>;
}

function parseBrNumber(raw: string): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/\s+/g, '').replace(/\./g, '').replace(',', '.');
  const val = Number(cleaned);
  return Number.isFinite(val) ? val : 0;
}

function parseBrDateToIso(dateStr: string, timeStr: string): string {
  const m = dateStr.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return '';
  const [, dd, mm, yyyy] = m;
  const hhmmss = /^\d{2}:\d{2}:\d{2}$/.test(timeStr) ? timeStr : '00:00:00';
  return `${yyyy}-${mm}-${dd}T${hhmmss}`;
}

function normalizeColName(str: string): string {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export async function parseSighraMacrosPdf(buffer: Buffer): Promise<SighraMacrosParseResult> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const data = new Uint8Array(buffer);
  const doc = await pdfjs.getDocument({ data, useSystemFonts: true }).promise;

  let client = '';
  let plate = '';
  let fleet = '';
  let period = '';

  const allRawEvents: ParsedMacroEvent[] = [];

  for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
    const page = await doc.getPage(pageNum);
    const tc = await page.getTextContent();

    interface TextItem {
      x: number;
      y: number;
      str: string;
    }

    const items: TextItem[] = (tc.items as any[])
      .filter((it) => it && typeof it.str === 'string' && it.str.trim().length > 0)
      .map((it) => ({
        x: Math.round(it.transform[4]),
        y: Math.round(it.transform[5]),
        str: it.str.trim(),
      }));

    // Extrai cabeçalho da página 1
    if (pageNum === 1) {
      const headerItems = items.filter((i) => i.y >= 498 && i.y <= 530).sort((a, b) => b.y - a.y || a.x - b.x);
      const periodLine = headerItems
        .filter((i) => Math.abs(i.y - 521) <= 4)
        .sort((a, b) => a.x - b.x)
        .map((i) => i.str)
        .join(' ');
      const pm = periodLine.match(/(\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}\s*-\s*\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2})/);
      if (pm) period = pm[1];

      const infoItems = headerItems.filter((i) => i.y >= 498 && i.y <= 512).sort((a, b) => a.x - b.x);
      const infoLine = infoItems.map((i) => i.str).join(' ');
      const cm = infoLine.match(/Cliente:\s*(.+?)\s+Placa:/i);
      const plm = infoLine.match(/Placa:\s*([A-Z0-9-]+)/i);
      const fm = infoLine.match(/Frota:\s*(.+)$/i);
      if (cm) client = cm[1].trim();
      if (plm) plate = plm[1].trim();
      if (fm) fleet = fm[1].trim();
    }

    // Identifica as linhas âncora de cada Macro (coluna Macro x entre 36 e 49, y abaixo do cabeçalho da tabela)
    const tableItems = items.filter((i) => i.y < 482 && i.y > 45);
    const anchorGroupsMap = new Map<number, TextItem[]>();

    for (const it of tableItems) {
      if (it.x >= 36 && it.x <= 49) {
        // Agrupa palavras da mesma linha y (±2px)
        const existingY = Array.from(anchorGroupsMap.keys()).find((k) => Math.abs(k - it.y) <= 2);
        const keyY = existingY ?? it.y;
        const arr = anchorGroupsMap.get(keyY) || [];
        arr.push(it);
        anchorGroupsMap.set(keyY, arr);
      }
    }

    // Ordena âncoras de cima para baixo (y decrescente)
    const anchorYs = Array.from(anchorGroupsMap.keys()).sort((a, b) => b - a);

    // Filtra âncoras que realmente possuem um hodômetro ou data na mesma faixa y (±4px)
    const validAnchors: Array<{ y: number; macroTitle: string }> = [];
    for (const y of anchorYs) {
      const hasOdoOrDate = tableItems.some(
        (it) => Math.abs(it.y - y) <= 4 && it.x >= 390 && it.x <= 520
      );
      if (!hasOdoOrDate) continue;
      const macroTitle = tableItems
        .filter((it) => Math.abs(it.y - y) <= 3 && it.x >= 36 && it.x < 185)
        .sort((a, b) => a.x - b.x)
        .map((it) => it.str)
        .join(' ')
        .trim();
      if (macroTitle) {
        validAnchors.push({ y, macroTitle });
      }
    }

    for (let idx = 0; idx < validAnchors.length; idx++) {
      const curr = validAnchors[idx];
      const nextY = idx + 1 < validAnchors.length ? validAnchors[idx + 1].y : 45;

      // Localização (mesma linha y ±3, x entre 185 e 390)
      const location = tableItems
        .filter((it) => Math.abs(it.y - curr.y) <= 3 && it.x >= 185 && it.x < 395)
        .sort((a, b) => a.x - b.x)
        .map((it) => it.str)
        .join(' ')
        .trim();

      // Hodômetro (mesma linha y ±3, x entre 395 e 455)
      const odoStr = tableItems
        .filter((it) => Math.abs(it.y - curr.y) <= 3 && it.x >= 395 && it.x < 456)
        .map((it) => it.str)
        .join('')
        .trim();
      const odometer = parseBrNumber(odoStr);

      // Data da Macro (x entre 456 e 532, y entre curr.y + 4 e curr.y - 12)
      const dateTokens = tableItems
        .filter((it) => it.y <= curr.y + 5 && it.y >= curr.y - 12 && it.x >= 456 && it.x < 532)
        .sort((a, b) => b.y - a.y || a.x - b.x)
        .map((it) => it.str);
      const datePart = dateTokens.find((t) => /^\d{2}\/\d{2}\/\d{4}$/.test(t)) || '';
      const timePart = dateTokens.find((t) => /^\d{2}:\d{2}:\d{2}$/.test(t)) || '00:00:00';
      const dateTimeStr = datePart ? `${datePart} ${timePart}` : '';
      const isoTimestamp = datePart ? parseBrDateToIso(datePart, timePart) : '';

      // Corpo da macro abaixo da linha âncora (y < curr.y - 4 && y > nextY + 3, x < 185)
      const bodyText = tableItems
        .filter((it) => it.y < curr.y - 4 && it.y > nextY + 3 && it.x >= 45 && it.x < 185)
        .sort((a, b) => b.y - a.y || a.x - b.x)
        .map((it) => it.str)
        .join(' ');

      const loginMatch = bodyText.match(/LOGIN:\s*\[\s*([^\]]+?)\s*\]/i);
      const login = loginMatch ? loginMatch[1].trim() : null;

      const informeMatch = bodyText.match(/INFORME:\s*\[\s*([^\]]+?)\s*\]/i);
      const informe = informeMatch ? informeMatch[1].trim().toUpperCase() : null;

      let loadStatus: 'CARREGADO' | 'VAZIO' | 'INDEFINIDO' = 'INDEFINIDO';
      if (informe === '1') loadStatus = 'CARREGADO';
      else if (informe === '2') loadStatus = 'VAZIO';

      const isEchoDuplicate = login === 'LLLLLL';

      allRawEvents.push({
        id: `MAC-${pageNum}-${idx + 1}`,
        page: pageNum,
        macroType: curr.macroTitle.toUpperCase(),
        location,
        odometer,
        dateTimeStr,
        isoTimestamp,
        login,
        informe,
        loadStatus,
        isEchoDuplicate,
      });
    }
  }

  // Filtra ecos duplicados (LOGIN:[LLLLLL]) mantendo ordem cronológica real
  const validEvents = allRawEvents.filter((e) => !e.isEchoDuplicate && e.odometer > 0);
  const echoDuplicatesIgnored = allRawEvents.filter((e) => e.isEchoDuplicate).length;

  const anomalies: SighraMacrosParseResult['anomalies'] = [];
  const loginsSet = new Set<string>();
  let lastLogin: string | null = null;

  for (const ev of validEvents) {
    if (ev.login && ev.login !== 'LLLLLL') {
      loginsSet.add(ev.login);
      if (lastLogin && lastLogin !== ev.login) {
        anomalies.push({
          severity: 'INFO',
          date: ev.dateTimeStr,
          title: `Troca de Login de Motorista (${lastLogin} → ${ev.login})`,
          description: `O condutor foi alterado no teclado MCT em ${ev.location} (Hodômetro ${ev.odometer.toLocaleString('pt-BR')} km).`,
        });
      }
      lastLogin = ev.login;
    }

    if (ev.macroType.includes('INICIO DE VIAGEM') && ev.informe && ev.informe !== '1' && ev.informe !== '2') {
      anomalies.push({
        severity: 'ALTA',
        date: ev.dateTimeStr,
        title: `Preenchimento Inválido na Macro (${ev.macroType})`,
        description: `Motorista informou "INFORME:[${ev.informe}]" em vez de 1 (Carregado) ou 2 (Vazio) em ${ev.location}. O sistema preservou o status anterior da perna.`,
      });
    }
  }

  // Constrói pernas (Carregado vs Vazio) a partir da sequência de macros
  const legs: ParsedTripLeg[] = [];
  let currentStatus: 'CARREGADO' | 'VAZIO' = 'CARREGADO';
  let currentLegStart: ParsedMacroEvent | null = null;
  let lastValidEvent: ParsedMacroEvent | null = null;
  let activeDriverLogin = validEvents.find((e) => e.login)?.login || 'Não informado';
  let legCounter = 1;

  for (let i = 0; i < validEvents.length; i++) {
    const ev = validEvents[i];
    if (ev.login) activeDriverLogin = ev.login;

    if (lastValidEvent && ev.odometer < lastValidEvent.odometer - 1.5) {
      anomalies.push({
        severity: 'ALTA',
        date: ev.dateTimeStr,
        title: 'Regressão de Hodômetro entre Macros',
        description: `Hodômetro caiu de ${lastValidEvent.odometer.toLocaleString('pt-BR')} km para ${ev.odometer.toLocaleString('pt-BR')} km (${ev.macroType} em ${ev.location}).`,
      });
    }

    if (!currentLegStart) {
      currentLegStart = ev;
      if (ev.loadStatus !== 'INDEFINIDO') currentStatus = ev.loadStatus;
      lastValidEvent = ev;
      continue;
    }

    // Detecta erro clássico: trocou para VAZIO antes de chegar em PATIO DESCARGA
    if (
      ev.macroType.includes('INICIO DE VIAGEM') &&
      ev.loadStatus === 'VAZIO' &&
      currentStatus === 'CARREGADO'
    ) {
      const nextArrival = validEvents
        .slice(i + 1, i + 5)
        .find((nxt) => nxt.location.toUpperCase().includes('PATIO DESCARGA'));
      if (nextArrival) {
        anomalies.push({
          severity: 'MEDIA',
          date: ev.dateTimeStr,
          title: 'Possível Macro 2-VAZIO enviada antes da Descarga',
          description: `Motorista marcou 2-VAZIO em ${ev.location} (${ev.odometer.toLocaleString('pt-BR')} km), mas as macros seguintes indicam chegada em "${nextArrival.location}" (${nextArrival.odometer.toLocaleString('pt-BR')} km).`,
        });
      }
    }

    const isEndTrip = ev.macroType.includes('TERMINO DE VIAGEM') || ev.macroType.includes('CARGA/DESCARGA');
    const isMajorArrival =
      ev.macroType.includes('CHEGADA NO CLIENTE') &&
      ev.odometer - currentLegStart.odometer > 50;
    const isStatusSwitch =
      ev.macroType.includes('INICIO DE VIAGEM') &&
      ev.loadStatus !== 'INDEFINIDO' &&
      ev.loadStatus !== currentStatus;

    if (isEndTrip || isMajorArrival || isStatusSwitch) {
      const kmDelta = Number(Math.max(0, ev.odometer - currentLegStart.odometer).toFixed(2));
      if (kmDelta > 0.5) {
        legs.push({
          id: `LEG-${legCounter}`,
          legNumber: legCounter++,
          startTime: currentLegStart.dateTimeStr,
          endTime: ev.dateTimeStr,
          origin: currentLegStart.location,
          destination: ev.location,
          odometerStart: currentLegStart.odometer,
          odometerEnd: ev.odometer,
          km: kmDelta,
          status: currentStatus,
          login: activeDriverLogin,
          closedByEndMacro: isEndTrip,
        });
      } else if (isEndTrip && legs.length > 0 && Math.abs(ev.odometer - legs[legs.length - 1].odometerEnd) <= 2) {
        legs[legs.length - 1].closedByEndMacro = true;
        legs[legs.length - 1].endTime = ev.dateTimeStr;
      }
      currentLegStart = ev;
      if (ev.loadStatus !== 'INDEFINIDO') {
        currentStatus = ev.loadStatus;
      }
    }

    lastValidEvent = ev;
  }

  // Fecha perna final em aberto até o último evento do mês
  if (currentLegStart && lastValidEvent && lastValidEvent.odometer > currentLegStart.odometer) {
    const kmDelta = Number((lastValidEvent.odometer - currentLegStart.odometer).toFixed(2));
    if (kmDelta > 0.5) {
      legs.push({
        id: `LEG-${legCounter}`,
        legNumber: legCounter++,
        startTime: currentLegStart.dateTimeStr,
        endTime: lastValidEvent.dateTimeStr,
        origin: currentLegStart.location,
        destination: lastValidEvent.location,
        odometerStart: currentLegStart.odometer,
        odometerEnd: lastValidEvent.odometer,
        km: kmDelta,
        status: currentStatus,
        login: activeDriverLogin,
        closedByEndMacro: false,
        notes: 'Viagem ainda em aberto ao final do período (sem macro Término de Viagem).',
      });
    }
  }

  if (echoDuplicatesIgnored > 0) {
    anomalies.push({
      severity: 'INFO',
      date: validEvents[0]?.dateTimeStr || '-',
      title: `${echoDuplicatesIgnored} Macro(s) Duplicada(s) Filtrada(s)`,
      description: 'Registros de eco com LOGIN:[LLLLLL] / SENHA:[SSSSS] foram ignorados automaticamente para manter a integridade dos hodômetros.',
    });
  }

  const initialOdometer = validEvents[0]?.odometer || 0;
  const finalOdometer = validEvents[validEvents.length - 1]?.odometer || 0;
  const totalKmFullPeriod = Number(Math.max(0, finalOdometer - initialOdometer).toFixed(2));

  const kmLoadedRaw = Number(
    legs.filter((l) => l.status === 'CARREGADO').reduce((acc, l) => acc + l.km, 0).toFixed(2)
  );
  const kmEmptyRaw = Number(
    legs.filter((l) => l.status === 'VAZIO').reduce((acc, l) => acc + l.km, 0).toFixed(2)
  );
  const totalLegsKm = kmLoadedRaw + kmEmptyRaw;
  const loadFactorRaw = totalLegsKm > 0 ? Number(((kmLoadedRaw / totalLegsKm) * 100).toFixed(3)) : 0;

  // Último TÉRMINO DE VIAGEM explícito (explicando diferença de corte de fechamento vs fim do mês)
  const lastClosedTripEvent = [...validEvents]
    .reverse()
    .find((e) => e.macroType.includes('TERMINO DE VIAGEM'));

  const closedTripCutoffDate = lastClosedTripEvent ? lastClosedTripEvent.dateTimeStr : null;
  const closedTripCutoffOdometer = lastClosedTripEvent ? lastClosedTripEvent.odometer : null;
  const closedPeriodTotalKm =
    closedTripCutoffOdometer && initialOdometer > 0
      ? Number((closedTripCutoffOdometer - initialOdometer).toFixed(2))
      : null;
  const openTailKm =
    closedTripCutoffOdometer && finalOdometer > closedTripCutoffOdometer
      ? Number((finalOdometer - closedTripCutoffOdometer).toFixed(2))
      : 0;

  return {
    header: {
      client,
      plate,
      fleet,
      period,
      totalPages: doc.numPages,
    },
    summary: {
      totalEvents: allRawEvents.length,
      validEvents: validEvents.length,
      echoDuplicatesIgnored,
      initialOdometer,
      finalOdometer,
      totalKmFullPeriod,
      kmLoadedRaw,
      kmEmptyRaw,
      loadFactorRaw,
      closedTripCutoffDate,
      closedTripCutoffOdometer,
      closedPeriodTotalKm,
      openTailKm,
      loginsFound: Array.from(loginsSet),
    },
    anomalies,
    legs,
    events: validEvents,
  };
}

export function parseSighraPositionsExcel(buffer: Buffer, fileName: string): SighraPositionsParseResult {
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  const sheetName = workbook.SheetNames.find((name) => {
    const ws = workbook.Sheets[name];
    return ws && ws['!ref'];
  }) || workbook.SheetNames[0];

  const worksheet = workbook.Sheets[sheetName];
  const rawMatrix = XLSX.utils.sheet_to_json<any[]>(worksheet, { header: 1, defval: '' });

  // Localiza linha de cabeçalho nas primeiras 25 linhas
  let headerRowIdx = 0;
  for (let r = 0; r < Math.min(25, rawMatrix.length); r++) {
    const row = rawMatrix[r] || [];
    const normJoined = row.map((c) => normalizeColName(String(c))).join(' | ');
    if (
      (normJoined.includes('data') || normJoined.includes('hora')) &&
      (normJoined.includes('hodometro') ||
        normJoined.includes('odometro') ||
        normJoined.includes('velocidade') ||
        normJoined.includes('referencia') ||
        normJoined.includes('local') ||
        normJoined.includes('ignicao'))
    ) {
      headerRowIdx = r;
      break;
    }
  }

  const headerRow = (rawMatrix[headerRowIdx] || []).map((c) => String(c || '').trim());
  const normHeaders = headerRow.map(normalizeColName);

  const findColIdx = (patterns: string[]) =>
    normHeaders.findIndex((h) => patterns.some((p) => h.includes(p)));

  const dateCol = findColIdx(['data/hora', 'data hora', 'data posicao', 'data gps', 'data']);
  const odoCol = findColIdx(['hodometro', 'odometro', 'km acumulado', 'km total']);
  const locCol = findColIdx(['referencia', 'localizacao', 'endereco', 'municipio', 'cidade', 'local']);
  const speedCol = findColIdx(['velocidade', 'vel']);
  const ignCol = findColIdx(['ignicao', 'motor']);
  const fuelCol = findColIdx(['diesel', 'combustivel', 'consumo', 'litros consumidos']);
  const arlaCol = findColIdx(['arla']);

  let initialOdometer = 0;
  let finalOdometer = 0;
  let maxSpeed = 0;
  let movingSpeedSum = 0;
  let movingPointsCount = 0;
  let idleEngineOnCount = 0;
  let periodStart: string | null = null;
  let periodEnd: string | null = null;
  let totalFuelAcc = 0;
  let hasFuelValues = false;
  let totalArlaAcc = 0;
  let hasArlaValues = false;

  const dailyMap = new Map<
    string,
    {
      minOdo: number;
      maxOdo: number;
      maxSpeed: number;
      firstLoc: string;
      lastLoc: string;
    }
  >();

  let validDataRows = 0;

  for (let r = headerRowIdx + 1; r < rawMatrix.length; r++) {
    const row = rawMatrix[r];
    if (!row || row.length === 0) continue;

    // Extrai Data
    let dateLabel = '';
    let dayKey = '';
    if (dateCol >= 0 && row[dateCol] !== undefined && row[dateCol] !== '') {
      const rawDate = row[dateCol];
      if (rawDate instanceof Date && !isNaN(rawDate.getTime())) {
        dateLabel = rawDate.toLocaleString('pt-BR');
        dayKey = rawDate.toLocaleDateString('pt-BR');
      } else {
        dateLabel = String(rawDate).trim();
        const dm = dateLabel.match(/(\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2})/);
        dayKey = dm ? dm[1] : dateLabel.slice(0, 10);
      }
    }

    // Extrai Hodômetro
    let odo = 0;
    if (odoCol >= 0 && row[odoCol] !== undefined && row[odoCol] !== '') {
      const v = row[odoCol];
      odo = typeof v === 'number' ? v : parseBrNumber(String(v));
    }

    if (!dateLabel && odo <= 0) continue;
    validDataRows++;

    if (!periodStart && dateLabel) periodStart = dateLabel;
    if (dateLabel) periodEnd = dateLabel;

    if (odo > 0) {
      if (initialOdometer === 0 || odo < initialOdometer) initialOdometer = odo;
      if (odo > finalOdometer) finalOdometer = odo;
    }

    // Velocidade & Ignição
    let speed = 0;
    if (speedCol >= 0 && row[speedCol] !== undefined && row[speedCol] !== '') {
      const sv = row[speedCol];
      speed = typeof sv === 'number' ? sv : parseBrNumber(String(sv));
    }
    if (speed > maxSpeed && speed < 200) maxSpeed = speed;
    if (speed > 0 && speed < 200) {
      movingSpeedSum += speed;
      movingPointsCount++;
    }

    if (ignCol >= 0 && row[ignCol] !== undefined) {
      const ignVal = normalizeColName(String(row[ignCol]));
      const ignOn = ignVal === '1' || ignVal.includes('ligad') || ignVal === 'sim' || ignVal === 'on' || ignVal === 'true';
      if (ignOn && speed === 0) idleEngineOnCount++;
    }

    // Combustível CAN se existir na planilha
    if (fuelCol >= 0 && row[fuelCol] !== undefined && row[fuelCol] !== '') {
      const fv = typeof row[fuelCol] === 'number' ? row[fuelCol] : parseBrNumber(String(row[fuelCol]));
      if (fv > 0) {
        hasFuelValues = true;
        if (fv > totalFuelAcc) totalFuelAcc = fv; // Geralmente hodômetro/consumo CAN acumulado ou por linha
      }
    }
    if (arlaCol >= 0 && row[arlaCol] !== undefined && row[arlaCol] !== '') {
      const av = typeof row[arlaCol] === 'number' ? row[arlaCol] : parseBrNumber(String(row[arlaCol]));
      if (av > 0) {
        hasArlaValues = true;
        if (av > totalArlaAcc) totalArlaAcc = av;
      }
    }

    const loc = locCol >= 0 ? String(row[locCol] || '').trim() : '';

    if (dayKey && odo > 0) {
      const prev = dailyMap.get(dayKey);
      if (!prev) {
        dailyMap.set(dayKey, {
          minOdo: odo,
          maxOdo: odo,
          maxSpeed: speed,
          firstLoc: loc,
          lastLoc: loc,
        });
      } else {
        if (odo < prev.minOdo) prev.minOdo = odo;
        if (odo > prev.maxOdo) {
          prev.maxOdo = odo;
          if (loc) prev.lastLoc = loc;
        }
        if (speed > prev.maxSpeed && speed < 200) prev.maxSpeed = speed;
      }
    }
  }

  const dailyCheckpoints = Array.from(dailyMap.entries()).map(([date, info]) => ({
    date,
    minOdometer: Number(info.minOdo.toFixed(2)),
    maxOdometer: Number(info.maxOdo.toFixed(2)),
    kmDay: Number(Math.max(0, info.maxOdo - info.minOdo).toFixed(2)),
    maxSpeed: Number(info.maxSpeed.toFixed(1)),
    firstLocation: info.firstLoc,
    lastLocation: info.lastLoc,
  }));

  return {
    fileName,
    sheetName,
    totalRows: validDataRows,
    detectedColumns: headerRow.filter(Boolean),
    hasCanFuelColumn: hasFuelValues,
    summary: {
      periodStart,
      periodEnd,
      initialOdometer: Number(initialOdometer.toFixed(2)),
      finalOdometer: Number(finalOdometer.toFixed(2)),
      totalKm: Number(Math.max(0, finalOdometer - initialOdometer).toFixed(2)),
      maxSpeed: Number(maxSpeed.toFixed(1)),
      avgMovingSpeed: movingPointsCount > 0 ? Number((movingSpeedSum / movingPointsCount).toFixed(1)) : 0,
      movingPointsCount,
      idleEngineOnCount,
      detectedFuelLiters: hasFuelValues ? Number(totalFuelAcc.toFixed(2)) : null,
      detectedArlaLiters: hasArlaValues ? Number(totalArlaAcc.toFixed(2)) : null,
    },
    dailyCheckpoints,
  };
}
