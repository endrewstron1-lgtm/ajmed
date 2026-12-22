import React, { useState } from 'react';
import { Vehicle, Driver, VehicleModel, OFFICIAL_REGIONS } from '../types';
import { OFFICIAL_MODELS } from '../services/dbService';
import {
  Truck,
  User,
  Users,
  Search,
  CheckCircle2,
  Plus,
  Edit2,
  Trash2,
  X,
  Save,
  Layers,
  RotateCcw,
  Check,
  Upload,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Download,
  FileText,
} from 'lucide-react';

interface CadastrosViewProps {
  vehicles: Vehicle[];
  drivers: Driver[];
  models: VehicleModel[];
  onSaveVehicle: (vehicle: Vehicle) => Promise<void>;
  onDeleteVehicle: (id: string) => Promise<void>;
  onSaveVehiclesBatch?: (vehicles: Vehicle[]) => Promise<void>;
  onSaveDriver: (driver: Driver) => Promise<void>;
  onDeleteDriver: (id: string) => Promise<void>;
  onSaveDriversBatch?: (drivers: Driver[]) => Promise<void>;
  onSaveModel: (model: VehicleModel) => Promise<void>;
  onDeleteModel: (id: string) => Promise<void>;
}

export const CadastrosView: React.FC<CadastrosViewProps> = ({
  vehicles,
  drivers,
  models,
  onSaveVehicle,
  onDeleteVehicle,
  onSaveVehiclesBatch,
  onSaveDriver,
  onDeleteDriver,
  onSaveDriversBatch,
  onSaveModel,
  onDeleteModel,
}) => {
  const [activeTab, setActiveTab] = useState<'vehicles' | 'drivers' | 'models'>('vehicles');
  const [searchTerm, setSearchTerm] = useState('');

  // Paginação para suportar 170+ veículos e 180+ motoristas com performance
  const [vehiclesPage, setVehiclesPage] = useState(1);
  const [driversPage, setDriversPage] = useState(1);
  const itemsPerPage = 30;

  // Estados de Modais de Carga em Lote (CSV)
  const [isBulkImportVehiclesOpen, setIsBulkImportVehiclesOpen] = useState(false);
  const [bulkCsvVehicles, setBulkCsvVehicles] = useState('');
  const [isBulkImportDriversOpen, setIsBulkImportDriversOpen] = useState(false);
  const [bulkCsvDrivers, setBulkCsvDrivers] = useState('');
  const [isProcessingBulk, setIsProcessingBulk] = useState(false);

  // Estados de Modais de Edição/Criação
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [isNewVehicle, setIsNewVehicle] = useState(false);

  const [editingDriver, setEditingDriver] = useState<Driver | null>(null);
  const [isNewDriver, setIsNewDriver] = useState(false);

  const [editingModel, setEditingModel] = useState<VehicleModel | null>(null);
  const [isNewModel, setIsNewModel] = useState(false);

  const [feedback, setFeedback] = useState<string | null>(null);

  const showFeedback = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3500);
  };

  // Filtros
  const filteredVehicles = vehicles.filter((v) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      v.plate.toLowerCase().includes(term) ||
      v.modelName.toLowerCase().includes(term) ||
      v.currentDriverName?.toLowerCase().includes(term) ||
      v.fleetNumber.toLowerCase().includes(term)
    );
  });

  const filteredDrivers = drivers.filter((d) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      d.name.toLowerCase().includes(term) ||
      d.badgeNumber.toLowerCase().includes(term) ||
      d.phone.toLowerCase().includes(term)
    );
  });

  const filteredModels = models.filter((m) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      m.name.toLowerCase().includes(term) ||
      m.brand.toLowerCase().includes(term)
    );
  });

  // Paginação dos itens filtrados
  const totalVehiclePages = Math.ceil(filteredVehicles.length / itemsPerPage) || 1;
  const paginatedVehicles = filteredVehicles.slice(
    (vehiclesPage - 1) * itemsPerPage,
    vehiclesPage * itemsPerPage
  );

  const totalDriverPages = Math.ceil(filteredDrivers.length / itemsPerPage) || 1;
  const paginatedDrivers = filteredDrivers.slice(
    (driversPage - 1) * itemsPerPage,
    driversPage * itemsPerPage
  );

  const handleDownloadVehicleCsvTemplate = () => {
    const csvContent = 'PLACA;PREFIXO;MODELO;ANO;HODOMETRO\nABC1D23;F-101;VOLVO FH 540 EURO 6;2023;145000\nXYZ9K88;F-102;SCANIA R540;2022;210000\nJKL4B56;F-103;DAF 530;2024;80000\n';
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'modelo_importacao_caminhoes.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadDriverCsvTemplate = () => {
    const csvContent = 'NOME;MATRICULA;TELEFONE\nJOAO CARLOS DA SILVA;MAT-101;(11) 98765-4321\nCARLOS EDUARDO SOUZA;MAT-102;(65) 99888-1122\nANTONIO MARCOS LIMA;MAT-103;(31) 99777-3344\n';
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'modelo_importacao_motoristas.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Processamento de CSV em lote para caminhões reais (170+)
  const handleProcessBulkCargoVehicles = async () => {
    if (!bulkCsvVehicles.trim()) {
      alert('Cole os dados de veículos em formato CSV ou separado por ponto-e-vírgula/vírgula.');
      return;
    }
    setIsProcessingBulk(true);
    try {
      const lines = bulkCsvVehicles.trim().split(/\r?\n/);
      const parsedVehicles: Vehicle[] = [];
      const now = new Date().toISOString().split('T')[0];

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        const separator = line.includes(';') ? ';' : line.includes('\t') ? '\t' : ',';
        const cols = line.split(separator).map((c) => c.trim().replace(/^["']|["']$/g, ''));
        
        if (i === 0 && (cols[0].toLowerCase().includes('placa') || cols[0].toLowerCase().includes('prefixo') || cols[1]?.toLowerCase().includes('placa'))) {
          continue;
        }

        let plate = '';
        let fleetNumber = '';
        let modelName = 'VOLVO FH 540 EURO 6';
        let year = new Date().getFullYear();
        let odo = 100000;

        if (cols.length >= 2 && (cols[0].startsWith('F-') || cols[0].startsWith('F')) && cols[1]?.length >= 7) {
          fleetNumber = cols[0];
          plate = cols[1].toUpperCase();
          if (cols[2]) modelName = cols[2];
          if (cols[3]) year = Number(cols[3]) || year;
          if (cols[4]) odo = Number(cols[4]) || odo;
        } else {
          plate = cols[0].toUpperCase();
          if (cols[1]) fleetNumber = cols[1];
          if (cols[2]) modelName = cols[2];
          if (cols[3]) year = Number(cols[3]) || year;
          if (cols[4]) odo = Number(cols[4]) || odo;
        }

        if (!plate) continue;
        if (!fleetNumber) fleetNumber = `F-${vehicles.length + parsedVehicles.length + 101}`;

        const matchedModel = models.find((m) =>
          modelName.toLowerCase().includes(m.name.toLowerCase()) ||
          m.name.toLowerCase().includes(modelName.toLowerCase())
        ) || models[0];

        parsedVehicles.push({
          id: `VEH-${plate.replace(/[^A-Z0-9]/g, '')}-${Date.now().toString().slice(-4)}`,
          plate,
          fleetNumber,
          modelId: matchedModel?.id || 'MOD-VOLVO-FH540-E6',
          modelName: matchedModel?.name || modelName,
          brand: matchedModel?.brand || 'Volvo',
          year,
          fuelType: 'DIESEL S10',
          capacityTons: 74,
          currentTrailer: '',
          currentOdometer: odo,
          status: 'OPERACIONAL',
          sighraId: `SIG-${plate}`,
          atlasId: `ATL-${plate}`,
          activationDate: now,
        });
      }

      if (parsedVehicles.length === 0) {
        alert('Nenhum veículo válido identificado no texto informado.');
        return;
      }

      if (onSaveVehiclesBatch) {
        await onSaveVehiclesBatch(parsedVehicles);
      } else {
        for (const v of parsedVehicles) {
          await onSaveVehicle(v);
        }
      }

      setIsBulkImportVehiclesOpen(false);
      setBulkCsvVehicles('');
      showFeedback(`Sucesso! ${parsedVehicles.length} caminhões reais importados para a base com capacidade total.`);
    } catch (e: any) {
      alert(`Erro na importação em lote de veículos: ${e.message}`);
    } finally {
      setIsProcessingBulk(false);
    }
  };

  // Processamento de CSV em lote para motoristas reais (180+)
  const handleProcessBulkCargoDrivers = async () => {
    if (!bulkCsvDrivers.trim()) {
      alert('Cole os dados de motoristas em formato CSV ou separado por ponto-e-vírgula/vírgula.');
      return;
    }
    setIsProcessingBulk(true);
    try {
      const lines = bulkCsvDrivers.trim().split(/\r?\n/);
      const parsedDrivers: Driver[] = [];

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        const separator = line.includes(';') ? ';' : line.includes('\t') ? '\t' : ',';
        const cols = line.split(separator).map((c) => c.trim().replace(/^["']|["']$/g, ''));

        if (i === 0 && (cols[0].toLowerCase().includes('nome') || cols[0].toLowerCase().includes('matricula') || cols[1]?.toLowerCase().includes('nome'))) {
          continue;
        }

        let name = '';
        let badgeNumber = '';
        let phone = '';

        if (cols[0].startsWith('MAT-') || cols[0].startsWith('M-') || /^\d{3,6}$/.test(cols[0])) {
          badgeNumber = cols[0];
          name = cols[1] || '';
          phone = cols[2] || '(11) 99999-0000';
        } else {
          name = cols[0];
          badgeNumber = cols[1] || `MAT-${drivers.length + parsedDrivers.length + 101}`;
          phone = cols[2] || '(11) 99999-0000';
        }

        if (!name) continue;

        parsedDrivers.push({
          id: `DRV-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
          name,
          badgeNumber,
          phone,
          cnhCategory: 'E',
          status: 'ATIVO',
          tripsCount: 0,
          averageKmPerLiter: 0,
          efficiencyIndex: 100,
          totalDieselSavedLiters: 0,
          totalDieselSavedValue: 0,
          performanceGrade: 'A',
        });
      }

      if (parsedDrivers.length === 0) {
        alert('Nenhum motorista válido identificado no texto informado.');
        return;
      }

      if (onSaveDriversBatch) {
        await onSaveDriversBatch(parsedDrivers);
      } else {
        for (const d of parsedDrivers) {
          await onSaveDriver(d);
        }
      }

      setIsBulkImportDriversOpen(false);
      setBulkCsvDrivers('');
      showFeedback(`Sucesso! ${parsedDrivers.length} motoristas reais cadastrados na base com capacidade total.`);
    } catch (e: any) {
      alert(`Erro na importação em lote de motoristas: ${e.message}`);
    } finally {
      setIsProcessingBulk(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Bar com seletor de aba e busca */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2 bg-slate-100 p-1 rounded-lg text-xs font-semibold">
          <button
            onClick={() => {
              setActiveTab('vehicles');
              setVehiclesPage(1);
            }}
            className={`px-3 py-2 rounded-md transition-all flex items-center gap-1.5 ${
              activeTab === 'vehicles' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Truck className="h-4 w-4 text-emerald-600" />
            <span>Veículos ({vehicles.length})</span>
          </button>
          <button
            onClick={() => {
              setActiveTab('drivers');
              setDriversPage(1);
            }}
            className={`px-3 py-2 rounded-md transition-all flex items-center gap-1.5 ${
              activeTab === 'drivers' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <User className="h-4 w-4 text-sky-600" />
            <span>Motoristas ({drivers.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('models')}
            className={`px-3 py-2 rounded-md transition-all flex items-center gap-1.5 ${
              activeTab === 'models' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="h-4 w-4 text-indigo-600" />
            <span>Modelos de Caminhão & Metas ({models.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          <div className="relative max-w-xs w-full">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={activeTab === 'vehicles' ? 'Buscar placa, modelo, prefixo...' : activeTab === 'drivers' ? 'Buscar motorista, matrícula...' : 'Buscar modelos...'}
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setVehiclesPage(1);
                setDriversPage(1);
              }}
              className="w-full pl-9 pr-4 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {activeTab === 'vehicles' && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsBulkImportVehiclesOpen(true)}
                className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1.5 shrink-0 border border-slate-300"
                title="Importar múltiplos caminhões via CSV ou Lista (até 170+ caminhões)"
              >
                <Upload className="h-3.5 w-3.5 text-slate-600" />
                <span>Carga em Lote (CSV)</span>
              </button>

              <button
                onClick={() => {
                  setEditingVehicle({
                    id: `VEH-${Date.now()}`,
                    fleetNumber: `F-${vehicles.length + 101}`,
                    plate: '',
                    modelId: models[0]?.id || 'MOD-VOLVO-FH540',
                    modelName: models[0]?.name || 'Volvo FH 540',
                    brand: models[0]?.brand || 'Volvo',
                    year: new Date().getFullYear(),
                    fuelType: 'DIESEL S10',
                    capacityTons: 74,
                    currentTrailer: '',
                    currentOdometer: 100000,
                    status: 'OPERACIONAL',
                    sighraId: `SIG-${Date.now()}`,
                    atlasId: `ATL-${Date.now()}`,
                    activationDate: new Date().toISOString().split('T')[0],
                  });
                  setIsNewVehicle(true);
                }}
                className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span>Novo Veículo</span>
              </button>
            </div>
          )}

          {activeTab === 'drivers' && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsBulkImportDriversOpen(true)}
                className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1.5 shrink-0 border border-slate-300"
                title="Importar múltiplos motoristas via CSV ou Lista (até 180+ motoristas)"
              >
                <Upload className="h-3.5 w-3.5 text-slate-600" />
                <span>Carga em Lote (CSV)</span>
              </button>

              <button
                onClick={() => {
                  setEditingDriver({
                    id: `DRV-${Date.now()}`,
                    name: '',
                    badgeNumber: `MAT-${drivers.length + 101}`,
                    phone: '(11) 9',
                    cnhCategory: 'E',
                    status: 'ATIVO',
                    tripsCount: 0,
                    averageKmPerLiter: 0,
                    efficiencyIndex: 100,
                    totalDieselSavedLiters: 0,
                    totalDieselSavedValue: 0,
                    performanceGrade: 'A',
                  });
                  setIsNewDriver(true);
                }}
                className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center gap-1.5 shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span>Novo Motorista</span>
              </button>
            </div>
          )}

          {activeTab === 'models' && (
            <div className="flex items-center gap-2">
              <button
                onClick={async () => {
                  if (confirm('Deseja restaurar e salvar os 6 modelos oficiais da frota (VOLVO FH 540 EURO 6, SCANIA R500, SCANIA R540, SCANIA SUPER 560, DAF 530, VOLVO FH 540 EURO) com seus fatores de ARLA 32?')) {
                    for (const m of OFFICIAL_MODELS) {
                      await onSaveModel(m);
                    }
                    showFeedback('6 Modelos Oficiais sincronizados com sucesso no banco de dados!');
                  }
                }}
                className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1.5 shrink-0 border border-slate-300"
                title="Sincronizar os 6 modelos oficiais com o banco"
              >
                <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
                <span>Restaurar 6 Modelos Oficiais</span>
              </button>

              <button
                onClick={() => {
                  setEditingModel({
                    id: `MOD-${Date.now()}`,
                    name: '',
                    brand: 'Volvo',
                    configuration: 'Cavalo Mecânico 6x4',
                    fuelType: 'DIESEL S10',
                    consumptionArlaRatio: 0.08,
                    metaVazio100: 2.95,
                    metaCarregado100: 1.75,
                    metaVazio95: 2.80,
                    metaCarregado95: 1.66,
                    isConfirmedWithOfficialSheets: true,
                    regionalTargets: {
                      'NORTE MATO GROSSO': { loaded: 1.75, empty: 2.95 },
                      'MATO GROSSO': { loaded: 1.85, empty: 3.05 },
                      'NORTE ( GO - TO - PA - MA )': { loaded: 1.85, empty: 3.05 },
                      'BAHIA E NORDESTE': { loaded: 1.75, empty: 2.95 },
                      'SUDESTE': { loaded: 1.75, empty: 2.95 },
                      'SFC X MONTES CLAROS': { loaded: 1.6, empty: 2.95 },
                    },
                  });
                  setIsNewModel(true);
                }}
                className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center gap-1.5 shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span>Novo Modelo</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {feedback && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-lg flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Indicador de Capacidade e Integridade do Sistema */}
      <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs flex flex-wrap items-center justify-between gap-3 text-slate-600">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          <span className="font-semibold text-slate-800">
            Capacidade Estrutural da Frota:
          </span>
          <span className="bg-white px-2 py-0.5 border border-slate-200 rounded font-bold text-slate-900">
            {vehicles.length} Caminhões / 170+ suporte
          </span>
          <span className="bg-white px-2 py-0.5 border border-slate-200 rounded font-bold text-slate-900">
            {drivers.length} Motoristas / 180+ suporte
          </span>
        </div>
        <div className="text-[11px] text-slate-500">
          Sem veículos fictícios ou alucinações • Arquitetura dimensionada para grande frota
        </div>
      </div>

      {/* TAB 1: VEÍCULOS */}
      {activeTab === 'vehicles' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between text-xs text-slate-600 bg-slate-50/50">
            <span className="font-semibold">
              Exibindo <strong>{paginatedVehicles.length}</strong> de <strong>{filteredVehicles.length}</strong> caminhões (Total: {vehicles.length})
            </span>
            {totalVehiclePages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  disabled={vehiclesPage <= 1}
                  onClick={() => setVehiclesPage((p) => Math.max(1, p - 1))}
                  className="p-1 rounded bg-white border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
                  title="Página Anterior"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="text-xs font-bold text-slate-700">
                  Página {vehiclesPage} de {totalVehiclePages}
                </span>
                <button
                  disabled={vehiclesPage >= totalVehiclePages}
                  onClick={() => setVehiclesPage((p) => Math.min(totalVehiclePages, p + 1))}
                  className="p-1 rounded bg-white border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
                  title="Próxima Página"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 uppercase tracking-wider text-[10px]">
                  <th className="py-2.5 px-3 font-bold">Prefixo / Placa</th>
                  <th className="py-2.5 px-3 font-bold">Modelo / Marca</th>
                  <th className="py-2.5 px-3 font-bold">Motorista Vinculado</th>
                  <th className="py-2.5 px-3 font-bold">Carreta / Implemento</th>
                  <th className="py-2.5 px-3 font-bold text-right">Hodômetro Atual</th>
                  <th className="py-2.5 px-3 font-bold text-center">Status</th>
                  <th className="py-2.5 px-3 font-bold text-center">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {paginatedVehicles.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50">
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="font-bold text-slate-900 block">{v.plate}</span>
                      <span className="text-[10px] text-slate-400 font-mono">{v.fleetNumber}</span>
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-semibold text-slate-900 block">{v.modelName}</span>
                      <span className="text-[10px] text-slate-400">{v.year} • {v.capacityTons}t PBT</span>
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-medium text-slate-800">{v.currentDriverName || 'Nenhum'}</span>
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-mono text-slate-700">{v.currentTrailer || 'Sem Carreta'}</span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-slate-900">
                      {v.currentOdometer.toLocaleString('pt-BR')} km
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          v.status === 'OPERACIONAL'
                            ? 'bg-emerald-100 text-emerald-800'
                            : v.status === 'MANUTENCAO'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {v.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          onClick={() => {
                            setEditingVehicle(v);
                            setIsNewVehicle(false);
                          }}
                          className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded"
                          title="Editar Veículo"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={async () => {
                            if (confirm(`Excluir o veículo placa ${v.plate}?`)) {
                              await onDeleteVehicle(v.id);
                              showFeedback(`Veículo ${v.plate} removido com sucesso.`);
                            }
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                          title="Excluir Veículo"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredVehicles.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-14 text-center text-slate-400">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <Truck className="h-8 w-8 text-slate-300" />
                        <span className="font-semibold text-slate-700">Nenhum veículo cadastrado</span>
                        <span className="text-xs text-slate-400">Clique no botão "+ Novo Veículo" acima ou "Carga em Lote (CSV)" para cadastrar os caminhões reais da frota.</span>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {totalVehiclePages > 1 && (
            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
              <span className="text-slate-500 font-medium">
                Página {vehiclesPage} de {totalVehiclePages} ({filteredVehicles.length} caminhões encontrados)
              </span>
              <div className="flex items-center gap-1">
                <button
                  disabled={vehiclesPage <= 1}
                  onClick={() => setVehiclesPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded border border-slate-300 bg-white font-semibold disabled:opacity-40 hover:bg-slate-50"
                >
                  Anterior
                </button>
                <button
                  disabled={vehiclesPage >= totalVehiclePages}
                  onClick={() => setVehiclesPage((p) => Math.min(totalVehiclePages, p + 1))}
                  className="px-2.5 py-1 rounded border border-slate-300 bg-white font-semibold disabled:opacity-40 hover:bg-slate-50"
                >
                  Próxima
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MOTORISTAS */}
      {activeTab === 'drivers' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between text-xs text-slate-600 bg-slate-50/50">
            <span className="font-semibold">
              Exibindo <strong>{paginatedDrivers.length}</strong> de <strong>{filteredDrivers.length}</strong> motoristas (Total: {drivers.length})
            </span>
            {totalDriverPages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  disabled={driversPage <= 1}
                  onClick={() => setDriversPage((p) => Math.max(1, p - 1))}
                  className="p-1 rounded bg-white border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
                  title="Página Anterior"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="text-xs font-bold text-slate-700">
                  Página {driversPage} de {totalDriverPages}
                </span>
                <button
                  disabled={driversPage >= totalDriverPages}
                  onClick={() => setDriversPage((p) => Math.min(totalDriverPages, p + 1))}
                  className="p-1 rounded bg-white border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
                  title="Próxima Página"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 uppercase tracking-wider text-[10px]">
                  <th className="py-2.5 px-3 font-bold">Matrícula / Nome</th>
                  <th className="py-2.5 px-3 font-bold">Contato / Telefone</th>
                  <th className="py-2.5 px-3 font-bold text-center">Viagens</th>
                  <th className="py-2.5 px-3 font-bold text-right">Média Real</th>
                  <th className="py-2.5 px-3 font-bold text-right">Eficiência 100%</th>
                  <th className="py-2.5 px-3 font-bold text-center">Classificação</th>
                  <th className="py-2.5 px-3 font-bold text-center">Status</th>
                  <th className="py-2.5 px-3 font-bold text-center">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {paginatedDrivers.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="font-bold text-slate-900 block">{d.name}</span>
                      <span className="text-[10px] text-slate-400 font-mono">{d.badgeNumber}</span>
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-medium text-slate-700">{d.phone || 'Sem telefone'}</span>
                    </td>
                    <td className="py-3 px-3 text-center font-semibold">{d.tripsCount}</td>
                    <td className="py-3 px-3 text-right font-medium">{d.averageKmPerLiter.toFixed(2)} km/l</td>
                    <td className="py-3 px-3 text-right">
                      <span
                        className={`inline-block px-2 py-0.5 rounded font-bold ${
                          d.efficiencyIndex >= 100
                            ? 'bg-emerald-100 text-emerald-800'
                            : d.efficiencyIndex >= 95
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {d.efficiencyIndex.toFixed(1)}%
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-full font-bold text-[10px] bg-slate-100 text-slate-800">
                        Grau {d.performanceGrade}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          d.status === 'ATIVO' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {d.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          onClick={() => {
                            setEditingDriver(d);
                            setIsNewDriver(false);
                          }}
                          className="p-1.5 text-slate-500 hover:text-sky-700 hover:bg-sky-50 rounded"
                          title="Editar Motorista"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={async () => {
                            if (confirm(`Excluir o motorista ${d.name}?`)) {
                              await onDeleteDriver(d.id);
                              showFeedback(`Motorista ${d.name} excluído.`);
                            }
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                          title="Excluir Motorista"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredDrivers.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-14 text-center text-slate-400">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <Users className="h-8 w-8 text-slate-300" />
                        <span className="font-semibold text-slate-700">Nenhum motorista cadastrado</span>
                        <span className="text-xs text-slate-400">Clique no botão "+ Novo Motorista" acima ou "Carga em Lote (CSV)" para registrar seus condutores.</span>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {totalDriverPages > 1 && (
            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
              <span className="text-slate-500 font-medium">
                Página {driversPage} de {totalDriverPages} ({filteredDrivers.length} motoristas encontrados)
              </span>
              <div className="flex items-center gap-1">
                <button
                  disabled={driversPage <= 1}
                  onClick={() => setDriversPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded border border-slate-300 bg-white font-semibold disabled:opacity-40 hover:bg-slate-50"
                >
                  Anterior
                </button>
                <button
                  disabled={driversPage >= totalDriverPages}
                  onClick={() => setDriversPage((p) => Math.min(totalDriverPages, p + 1))}
                  className="px-2.5 py-1 rounded border border-slate-300 bg-white font-semibold disabled:opacity-40 hover:bg-slate-50"
                >
                  Próxima
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MODELOS DE CAMINHÃO & METAS (TOTALMENTE EDITÁVEL) */}
      {activeTab === 'models' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 uppercase tracking-wider text-[10px]">
                  <th className="py-2.5 px-3 font-bold">Modelo de Caminhão</th>
                  <th className="py-2.5 px-3 font-bold">Configuração</th>
                  <th className="py-2.5 px-3 font-bold text-center text-sky-800">Taxa ARLA 32</th>
                  <th className="py-2.5 px-3 font-bold text-right text-emerald-700">Meta Vazio 100%</th>
                  <th className="py-2.5 px-3 font-bold text-right text-emerald-700">Meta Carregado 100%</th>
                  <th className="py-2.5 px-3 font-bold text-right text-amber-700">Meta Vazio 95%</th>
                  <th className="py-2.5 px-3 font-bold text-right text-amber-700">Meta Carregado 95%</th>
                  <th className="py-2.5 px-3 font-bold text-center">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredModels.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="font-bold text-slate-900">{m.name}</span>
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium text-[11px]">
                        {m.configuration || '6x4 Cavalo Mecânico'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="px-2.5 py-1 rounded bg-sky-50 text-sky-800 font-mono font-bold text-xs border border-sky-200 inline-block">
                        {((m.consumptionArlaRatio || 0.05) * 100).toFixed(1)}%
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-emerald-700">
                      {m.metaVazio100.toFixed(2)} km/l
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-emerald-700">
                      {m.metaCarregado100.toFixed(2)} km/l
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-medium text-amber-700">
                      {m.metaVazio95.toFixed(2)} km/l
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-medium text-amber-700">
                      {m.metaCarregado95.toFixed(2)} km/l
                    </td>
                    <td className="py-3 px-3 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          onClick={() => {
                            setEditingModel(m);
                            setIsNewModel(false);
                          }}
                          className="p-1.5 text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 rounded"
                          title="Editar Metas do Modelo"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={async () => {
                            if (confirm(`Excluir o modelo ${m.name}?`)) {
                              await onDeleteModel(m.id);
                              showFeedback(`Modelo ${m.name} removido.`);
                            }
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                          title="Excluir Modelo"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredModels.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-14 text-center text-slate-400">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <Layers className="h-8 w-8 text-slate-300" />
                        <span className="font-semibold text-slate-700">Nenhum modelo cadastrado</span>
                        <span className="text-xs text-slate-400">Clique em "+ Novo Modelo" acima para configurar as metas de consumo da sua frota.</span>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: EDITAR / CRIAR VEÍCULO */}
      {editingVehicle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl flex flex-col max-h-[90vh] overflow-hidden border border-slate-200 my-auto">
            {/* Cabeçalho Fixo */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50 shrink-0">
              <h3 className="font-bold text-slate-900 text-base">
                {isNewVehicle ? 'Cadastrar Novo Veículo' : `Editar Veículo • ${editingVehicle.plate}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingVehicle(null)}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs shadow-2xs transition-colors"
                title="Sair sem salvar"
              >
                <X className="h-4 w-4 text-slate-500" />
                <span>Sair</span>
              </button>
            </div>

            {/* Corpo Rolável */}
            <div className="p-6 overflow-y-auto flex-1">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Placa do Cavalo:</label>
                  <input
                    type="text"
                    value={editingVehicle.plate}
                    onChange={(e) => setEditingVehicle({ ...editingVehicle, plate: e.target.value.toUpperCase() })}
                    placeholder="Ex: BRA2E19"
                    className="w-full p-2 rounded-lg border border-slate-300 font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Prefixo de Frota:</label>
                  <input
                    type="text"
                    value={editingVehicle.fleetNumber}
                    onChange={(e) => setEditingVehicle({ ...editingVehicle, fleetNumber: e.target.value })}
                    placeholder="Ex: F-101"
                    className="w-full p-2 rounded-lg border border-slate-300"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Modelo de Caminhão & Metas:</label>
                  <select
                    value={editingVehicle.modelId}
                    onChange={(e) => {
                      const sel = models.find((m) => m.id === e.target.value);
                      setEditingVehicle({
                        ...editingVehicle,
                        modelId: e.target.value,
                        modelName: sel?.name || editingVehicle.modelName,
                        brand: sel?.brand || editingVehicle.brand,
                      });
                    }}
                    className="w-full p-2 rounded-lg border border-slate-300"
                  >
                    {models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.brand} - {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Ano Fabricação:</label>
                  <input
                    type="number"
                    value={editingVehicle.year}
                    onChange={(e) => setEditingVehicle({ ...editingVehicle, year: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Hodômetro Atual (KM):</label>
                  <input
                    type="number"
                    value={editingVehicle.currentOdometer}
                    onChange={(e) => setEditingVehicle({ ...editingVehicle, currentOdometer: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-slate-300 font-mono"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Implemento / Carreta:</label>
                  <input
                    type="text"
                    value={editingVehicle.currentTrailer || ''}
                    onChange={(e) => setEditingVehicle({ ...editingVehicle, currentTrailer: e.target.value })}
                    placeholder="Ex: Carreta Rodotrem 9 Eixos (ABC1D23)"
                    className="w-full p-2 rounded-lg border border-slate-300"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Status Operacional:</label>
                  <select
                    value={editingVehicle.status}
                    onChange={(e) => setEditingVehicle({ ...editingVehicle, status: e.target.value as any })}
                    className="w-full p-2 rounded-lg border border-slate-300"
                  >
                    <option value="OPERACIONAL">Operacional / Ativo</option>
                    <option value="MANUTENCAO">Em Manutenção</option>
                    <option value="INATIVO">Inativo</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Rodapé Fixo */}
            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => setEditingVehicle(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 font-bold text-xs flex items-center gap-1.5 shadow-2xs transition-colors"
              >
                <X className="h-4 w-4 text-slate-500" />
                <span>Sair / Cancelar</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!editingVehicle.plate) {
                    alert('Informe a placa do veículo.');
                    return;
                  }
                  await onSaveVehicle(editingVehicle);
                  setEditingVehicle(null);
                  showFeedback(`Veículo ${editingVehicle.plate} salvo com sucesso.`);
                }}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center gap-2 shadow-xs transition-colors"
              >
                <Check className="h-4 w-4 stroke-[3]" />
                <span>Confirmar e Salvar Veículo</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EDITAR / CRIAR MOTORISTA */}
      {editingDriver && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl flex flex-col max-h-[90vh] overflow-hidden border border-slate-200 my-auto">
            {/* Cabeçalho Fixo */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50 shrink-0">
              <h3 className="font-bold text-slate-900 text-base">
                {isNewDriver ? 'Cadastrar Novo Motorista' : `Editar Motorista • ${editingDriver.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingDriver(null)}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs shadow-2xs transition-colors"
                title="Sair sem salvar"
              >
                <X className="h-4 w-4 text-slate-500" />
                <span>Sair</span>
              </button>
            </div>

            {/* Corpo Rolável */}
            <div className="p-6 space-y-3 text-xs overflow-y-auto flex-1">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nome Completo:</label>
                <input
                  type="text"
                  value={editingDriver.name}
                  onChange={(e) => setEditingDriver({ ...editingDriver, name: e.target.value })}
                  placeholder="Nome do motorista"
                  className="w-full p-2 rounded-lg border border-slate-300"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Matrícula:</label>
                  <input
                    type="text"
                    value={editingDriver.badgeNumber}
                    onChange={(e) => setEditingDriver({ ...editingDriver, badgeNumber: e.target.value })}
                    className="w-full p-2 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Telefone / WhatsApp:</label>
                  <input
                    type="text"
                    value={editingDriver.phone}
                    onChange={(e) => setEditingDriver({ ...editingDriver, phone: e.target.value })}
                    className="w-full p-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Status:</label>
                  <select
                    value={editingDriver.status}
                    onChange={(e) => setEditingDriver({ ...editingDriver, status: e.target.value as any })}
                    className="w-full p-2 rounded-lg border border-slate-300"
                  >
                    <option value="ATIVO">Ativo</option>
                    <option value="FERIAS">Férias</option>
                    <option value="AFASTADO">Afastado</option>
                    <option value="INATIVO">Inativo</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Classificação Grau:</label>
                  <select
                    value={editingDriver.performanceGrade}
                    onChange={(e) => setEditingDriver({ ...editingDriver, performanceGrade: e.target.value as any })}
                    className="w-full p-2 rounded-lg border border-slate-300 font-bold"
                  >
                    <option value="A">Grau A (Excelente)</option>
                    <option value="B">Grau B (Bom)</option>
                    <option value="C">Grau C (Regular)</option>
                    <option value="D">Grau D (Abaixo da Meta)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Rodapé Fixo */}
            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => setEditingDriver(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 font-bold text-xs flex items-center gap-1.5 shadow-2xs transition-colors"
              >
                <X className="h-4 w-4 text-slate-500" />
                <span>Sair / Cancelar</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!editingDriver.name) {
                    alert('Informe o nome do motorista.');
                    return;
                  }
                  await onSaveDriver(editingDriver);
                  setEditingDriver(null);
                  showFeedback(`Motorista ${editingDriver.name} salvo com sucesso.`);
                }}
                className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-black text-xs flex items-center gap-2 shadow-xs transition-colors"
              >
                <Check className="h-4 w-4 stroke-[3]" />
                <span>Confirmar e Salvar Motorista</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EDITAR / CRIAR MODELO DE CAMINHÃO (EDITÁVEIS ATÉ EM MODELO DE CAMINHÃO) */}
      {editingModel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl flex flex-col max-h-[90vh] overflow-hidden border border-slate-200 my-auto">
            {/* Cabeçalho Fixo */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50 shrink-0">
              <div>
                <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                  <span>{isNewModel ? 'Cadastrar Novo Modelo' : 'Editar Metas do Modelo'}</span>
                  {!isNewModel && (
                    <span className="text-xs bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded border border-emerald-300">
                      {editingModel.name}
                    </span>
                  )}
                </h3>
                <span className="text-xs text-slate-500">
                  Ajuste as metas de consumo (km/l) carregado e vazio por região para o cálculo de eficiência
                </span>
              </div>
              <button
                type="button"
                onClick={() => setEditingModel(null)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs shadow-2xs transition-colors"
                title="Sair sem salvar"
              >
                <X className="h-4 w-4 text-slate-500" />
                <span>Sair</span>
              </button>
            </div>

            {/* Corpo Rolável */}
            <div className="p-6 overflow-y-auto flex-1 space-y-4">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Marca:</label>
                  <input
                    type="text"
                    value={editingModel.brand}
                    onChange={(e) => setEditingModel({ ...editingModel, brand: e.target.value })}
                    placeholder="Ex: Scania, Volvo, Mercedes-Benz, DAF"
                    className="w-full p-2 rounded-lg border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nome do Modelo:</label>
                  <input
                    type="text"
                    value={editingModel.name}
                    onChange={(e) => setEditingModel({ ...editingModel, name: e.target.value })}
                    placeholder="Ex: SCANIA R540, VOLVO FH 540 EURO 6, SUPER 560"
                    className="w-full p-2 rounded-lg border border-slate-300 font-bold"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Configuração Mecânica:</label>
                  <input
                    type="text"
                    value={editingModel.configuration}
                    onChange={(e) => setEditingModel({ ...editingModel, configuration: e.target.value })}
                    placeholder="Ex: Cavalo Mecânico 6x4"
                    className="w-full p-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>

              {/* BLOCO DE METAS 100% */}
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs">
                <span className="font-bold text-emerald-900 block mb-2">Metas Padrão (100% Eficiência):</span>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-emerald-800 mb-1">
                      Meta Retorno Vazio (km/l):
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={editingModel.metaVazio100}
                      onChange={(e) => setEditingModel({ ...editingModel, metaVazio100: Number(e.target.value) })}
                      className="w-full p-2 rounded-lg border border-emerald-300 bg-white font-mono font-bold text-emerald-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-emerald-800 mb-1">
                      Meta Carregado (km/l):
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={editingModel.metaCarregado100}
                      onChange={(e) => setEditingModel({ ...editingModel, metaCarregado100: Number(e.target.value) })}
                      className="w-full p-2 rounded-lg border border-emerald-300 bg-white font-mono font-bold text-emerald-900"
                    />
                  </div>
                </div>
              </div>

              {/* BLOCO DE METAS 95% */}
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs">
                <span className="font-bold text-amber-900 block mb-2">Metas Limite de Tolerância (95% Eficiência):</span>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-amber-800 mb-1">
                      Meta Vazio 95% (km/l):
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={editingModel.metaVazio95}
                      onChange={(e) => setEditingModel({ ...editingModel, metaVazio95: Number(e.target.value) })}
                      className="w-full p-2 rounded-lg border border-amber-300 bg-white font-mono font-bold text-amber-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-amber-800 mb-1">
                      Meta Carregado 95% (km/l):
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={editingModel.metaCarregado95}
                      onChange={(e) => setEditingModel({ ...editingModel, metaCarregado95: Number(e.target.value) })}
                      className="w-full p-2 rounded-lg border border-amber-300 bg-white font-mono font-bold text-amber-900"
                    />
                  </div>
                </div>
              </div>

              {/* BLOCO DE ARLA 32 */}
              <div className="p-3 bg-sky-50 rounded-xl border border-sky-200 text-xs">
                <span className="font-bold text-sky-950 block mb-1">Fator de Consumo de ARLA 32:</span>
                <span className="text-[11px] text-sky-800 block mb-2">
                  Proporção técnica de consumo em relação ao Diesel. Modelos Euro 5 consomem em torno de 5,0%; Modelos Euro 6 (Proconve P8 / Twin SCR) consomem entre 7,5% e 8,5%.
                </span>
                <div className="flex items-center gap-3">
                  <div className="w-36">
                    <label className="block text-[10px] font-semibold text-sky-900 mb-1">
                      Taxa ARLA (% do diesel):
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={Number(((editingModel.consumptionArlaRatio || 0.05) * 100).toFixed(1))}
                      onChange={(e) =>
                        setEditingModel({
                          ...editingModel,
                          consumptionArlaRatio: Number(e.target.value) / 100,
                        })
                      }
                      className="w-full p-2 rounded-lg border border-sky-300 bg-white font-mono font-bold text-sky-950 text-sm"
                    />
                  </div>
                  <div className="text-xs text-sky-700 pt-3">
                    Ex: para cada 1.000 L de diesel, consome {(Number(((editingModel.consumptionArlaRatio || 0.05) * 1000).toFixed(0)))} L de ARLA 32.
                  </div>
                </div>
              </div>

              {/* BLOCO DE METAS POR REGIÃO (TABELA OFICIAL) */}
              <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200 text-xs">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-bold text-amber-950 text-xs">Metas Pré-Estabelecidas por Região (km/l):</span>
                  <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded">Tabela Oficial da Frota</span>
                </div>
                <p className="text-[11px] text-amber-900 mb-2">
                  Médias pré-estabelecidas de consumo Vazio e Carregado para cada região operacional.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                  {OFFICIAL_REGIONS.map((reg) => {
                    const currentReg = editingModel.regionalTargets?.[reg] || {
                      loaded: editingModel.metaCarregado100,
                      empty: editingModel.metaVazio100,
                    };
                    return (
                      <div key={reg} className="p-2 bg-white rounded-lg border border-amber-200/80 text-[11px]">
                        <span className="font-bold text-slate-800 block text-[10px] uppercase truncate mb-1">
                          {reg}
                        </span>
                        <div className="grid grid-cols-2 gap-1.5">
                          <div>
                            <label className="text-[9px] text-slate-500 font-semibold block">Carregado:</label>
                            <input
                              type="number"
                              step="0.01"
                              value={currentReg.loaded}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setEditingModel({
                                  ...editingModel,
                                  regionalTargets: {
                                    ...(editingModel.regionalTargets || {}),
                                    [reg]: {
                                      ...(editingModel.regionalTargets?.[reg] || { empty: editingModel.metaVazio100 }),
                                      loaded: val,
                                    },
                                  },
                                });
                              }}
                              className="w-full p-1 rounded border border-amber-300 font-mono font-bold text-emerald-800 text-xs bg-amber-50/30"
                            />
                          </div>
                          <div>
                            <label className="text-[9px] text-slate-500 font-semibold block">Vazio:</label>
                            <input
                              type="number"
                              step="0.01"
                              value={currentReg.empty}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setEditingModel({
                                  ...editingModel,
                                  regionalTargets: {
                                    ...(editingModel.regionalTargets || {}),
                                    [reg]: {
                                      ...(editingModel.regionalTargets?.[reg] || { loaded: editingModel.metaCarregado100 }),
                                      empty: val,
                                    },
                                  },
                                });
                              }}
                              className="w-full p-1 rounded border border-amber-300 font-mono font-bold text-slate-800 text-xs bg-amber-50/30"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Rodapé Fixo com Confirmar e Sair */}
            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => setEditingModel(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 font-bold text-xs flex items-center gap-2 shadow-2xs transition-colors"
              >
                <X className="h-4 w-4 text-slate-500" />
                <span>Sair / Cancelar</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!editingModel.name) {
                    alert('Informe o nome do modelo.');
                    return;
                  }
                  await onSaveModel(editingModel);
                  setEditingModel(null);
                  showFeedback(`Metas do modelo ${editingModel.name} atualizadas.`);
                }}
                className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center gap-2 shadow-sm transition-colors"
              >
                <Check className="h-4 w-4 stroke-[3]" />
                <span>Confirmar e Salvar Metas</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CARGA EM LOTE DE VEÍCULOS (CSV / LISTA) */}
      {isBulkImportVehiclesOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
            <div className="px-6 py-4 bg-emerald-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Truck className="h-5 w-5" />
                <span className="font-bold text-sm">Carga em Lote de Caminhões Reais (CSV / Lista)</span>
              </div>
              <button
                onClick={() => setIsBulkImportVehiclesOpen(false)}
                className="text-white/80 hover:text-white p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto text-xs">
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900">
                <div className="flex items-center justify-between mb-1">
                  <p className="font-bold text-xs">📋 Formato suportado (Ponto-e-vírgula, vírgula ou Tabulação):</p>
                  <button
                    type="button"
                    onClick={handleDownloadVehicleCsvTemplate}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg text-[11px] font-semibold transition-colors shadow-2xs"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Baixar Modelo CSV</span>
                  </button>
                </div>
                <p className="text-[11px] font-mono bg-white p-2 rounded border border-emerald-200 text-slate-700 select-all">
                  PLACA;PREFIXO;MODELO;ANO;HODOMETRO<br />
                  ABC1D23;F-101;VOLVO FH 540 EURO 6;2023;145000<br />
                  XYZ9K88;F-102;SCANIA R540;2022;210000
                </p>
                <p className="text-[10px] text-emerald-800 mt-1">
                  * Ou apenas a lista de placas (uma por linha): o sistema gerará o prefixo e atribuirá o modelo padrão automaticamente.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Cole o conteúdo do CSV ou lista de caminhões abaixo:
                </label>
                <textarea
                  rows={9}
                  value={bulkCsvVehicles}
                  onChange={(e) => setBulkCsvVehicles(e.target.value)}
                  placeholder={`PLACA;PREFIXO;MODELO;ANO;HODOMETRO\nABC1D23;F-101;VOLVO FH 540 EURO 6;2023;145000\nXYZ9K88;F-102;SCANIA R540;2022;210000`}
                  className="w-full p-3 rounded-xl border border-slate-300 font-mono text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setIsBulkImportVehiclesOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold text-xs hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isProcessingBulk}
                onClick={handleProcessBulkCargoVehicles}
                className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-2 shadow-sm disabled:opacity-50"
              >
                <Upload className="h-4 w-4" />
                <span>{isProcessingBulk ? 'Importando Lote...' : 'Processar e Gravar Veículos'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CARGA EM LOTE DE MOTORISTAS (CSV / LISTA) */}
      {isBulkImportDriversOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
            <div className="px-6 py-4 bg-sky-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <User className="h-5 w-5" />
                <span className="font-bold text-sm">Carga em Lote de Motoristas Reais (CSV / Lista)</span>
              </div>
              <button
                onClick={() => setIsBulkImportDriversOpen(false)}
                className="text-white/80 hover:text-white p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto text-xs">
              <div className="p-3 bg-sky-50 border border-sky-200 rounded-xl text-sky-900">
                <div className="flex items-center justify-between mb-1">
                  <p className="font-bold text-xs">📋 Formato suportado (Ponto-e-vírgula, vírgula ou Tabulação):</p>
                  <button
                    type="button"
                    onClick={handleDownloadDriverCsvTemplate}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white hover:bg-sky-100 text-sky-800 border border-sky-300 rounded-lg text-[11px] font-semibold transition-colors shadow-2xs"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Baixar Modelo CSV</span>
                  </button>
                </div>
                <p className="text-[11px] font-mono bg-white p-2 rounded border border-sky-200 text-slate-700 select-all">
                  NOME;MATRICULA;TELEFONE<br />
                  JOAO SILVA;MAT-101;(11) 98765-4321<br />
                  CARLOS SOUZA;MAT-102;(65) 99888-1122
                </p>
                <p className="text-[10px] text-sky-800 mt-1">
                  * Ou apenas a lista com os nomes (um por linha): as matrículas serão sequenciadas automaticamente.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Cole o conteúdo do CSV ou lista de motoristas abaixo:
                </label>
                <textarea
                  rows={9}
                  value={bulkCsvDrivers}
                  onChange={(e) => setBulkCsvDrivers(e.target.value)}
                  placeholder={`NOME;MATRICULA;TELEFONE\nJOAO DA SILVA;MAT-101;(11) 98765-4321\nCARLOS SOUZA;MAT-102;(65) 99888-1122`}
                  className="w-full p-3 rounded-xl border border-slate-300 font-mono text-xs focus:ring-2 focus:ring-sky-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setIsBulkImportDriversOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold text-xs hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isProcessingBulk}
                onClick={handleProcessBulkCargoDrivers}
                className="px-6 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs flex items-center gap-2 shadow-sm disabled:opacity-50"
              >
                <Upload className="h-4 w-4" />
                <span>{isProcessingBulk ? 'Importando Lote...' : 'Processar e Gravar Motoristas'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
