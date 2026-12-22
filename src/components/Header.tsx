import React from 'react';
import { UserRole } from '../types';
import { Truck, ShieldCheck, Activity, Wifi, Database } from 'lucide-react';

interface HeaderProps {
  currentRole: UserRole;
  setCurrentRole: (role: UserRole) => void;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  anomaliesCount: number;
}

export const Header: React.FC<HeaderProps> = ({
  currentRole,
  setCurrentRole,
  activeTab,
  setActiveTab,
  anomaliesCount,
}) => {
  const tabs = [
    { id: 'mct', label: '📟 Teclado MCT SIGhRA (Cabine)' },
    { id: 'map', label: '🗺️ Google Maps Frota & Rotas' },
    { id: 'dashboard', label: 'Dashboard Executivo' },
    { id: 'trips', label: 'Viagens & Operação' },
    { id: 'anomalies', label: 'Inconsistências & Auditoria', badge: anomaliesCount },
    { id: 'rules', label: 'Motor de Regras & Metas' },
    { id: 'cadastros', label: 'Cadastros' },
    { id: 'integrations', label: 'Conectores (SIGhRA / Atlas / Firebase)' },
    { id: 'legacy', label: 'Importar & Comparar Planilhas' },
    { id: 'ai', label: 'Fleet AI' },
  ];

  return (
    <header className="bg-white border-b border-slate-200 text-slate-900 sticky top-0 z-40 shadow-xs">
      {/* Top Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-emerald-600 flex items-center justify-center text-white shadow-xs">
              <Truck className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-black text-xl tracking-tight text-slate-950">AJ - MÉDIA</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold border border-emerald-200">
                  Operacional
                </span>
              </div>
              <p className="text-xs text-slate-500">Controle de consumo, carregado/vazio e telemetria</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {/* Status dos Conectores */}
            <div
              onClick={() => setActiveTab('integrations')}
              className="flex items-center gap-2 bg-slate-50 hover:bg-slate-100 cursor-pointer px-3 py-1.5 rounded-xl border border-slate-200 text-xs transition-colors shadow-2xs"
              title="Clique para abrir a Central de Conectores (Firebase, SIGhRA, Atlas e Sankhya)"
            >
              <span className="flex items-center gap-1.5 text-emerald-800 font-semibold bg-emerald-100/70 px-2 py-0.5 rounded-lg border border-emerald-200">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
                <span className="hidden sm:inline">Firebase:</span> Conectado (Nuvem)
              </span>
              <span className="hidden md:inline text-slate-300">|</span>
              <span className="hidden md:flex items-center gap-1.5 text-slate-600" title="SIGhRA: Aguardando inserção das suas credenciais reais">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500"></span>
                SIGhRA: <span className="text-amber-800 font-bold text-[10px]">Pendente</span>
              </span>
              <span className="hidden md:inline text-slate-300">|</span>
              <span className="hidden md:flex items-center gap-1.5 text-slate-600" title="Atlas GR: Aguardando inserção das suas credenciais reais">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500"></span>
                Atlas GR: <span className="text-amber-800 font-bold text-[10px]">Pendente</span>
              </span>
            </div>

            {/* Seletor de Perfil / Papel */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 font-medium hidden sm:inline">Perfil:</span>
              <select
                value={currentRole}
                onChange={(e) => setCurrentRole(e.target.value as UserRole)}
                className="bg-white text-slate-800 text-xs font-semibold rounded-lg px-2.5 py-1.5 border border-slate-300 shadow-2xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="ADMINISTRADOR">Administrador (Total)</option>
                <option value="GESTOR">Gestor de Frota</option>
                <option value="OPERACAO">Operação / CCO</option>
                <option value="ANALISTA">Analista de Desempenho</option>
                <option value="MOTORISTA">Motorista (Tablet)</option>
                <option value="SOMENTE_LEITURA">Somente Leitura</option>
              </select>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="flex space-x-1 overflow-x-auto py-2 scrollbar-none">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
                }`}
              >
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span
                    className={`ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      isActive ? 'bg-white text-emerald-700' : 'bg-rose-500 text-white'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
};
