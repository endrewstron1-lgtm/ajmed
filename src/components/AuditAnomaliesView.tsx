import React, { useState } from 'react';
import { AuditRecord, Trip } from '../types';
import { ShieldCheck, AlertTriangle, Clock, Search, UserCheck, AlertOctagon, CheckCircle2 } from 'lucide-react';

interface AuditAnomaliesViewProps {
  auditLogs: AuditRecord[];
  trips: Trip[];
  onSelectTrip: (trip: Trip) => void;
}

export const AuditAnomaliesView: React.FC<AuditAnomaliesViewProps> = ({
  auditLogs,
  trips,
  onSelectTrip,
}) => {
  const [activeTab, setActiveTab] = useState<'anomalies' | 'audit'>('anomalies');
  const [searchTerm, setSearchTerm] = useState('');

  // Coleta todas as anomalias das viagens
  const anomalousTrips = trips.filter((t) => t.anomalies && t.anomalies.length > 0);

  const filteredLogs = auditLogs.filter((log) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      log.userName.toLowerCase().includes(term) ||
      log.field.toLowerCase().includes(term) ||
      log.reason.toLowerCase().includes(term) ||
      log.entityId.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-emerald-600" />
            <h2 className="text-lg font-bold text-slate-900">Auditoria & Inconsistências Operacionais</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Rastreabilidade ponta a ponta de todas as alterações manuais e detecção automática de anomalias na frota.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-lg text-xs font-semibold">
          <button
            onClick={() => setActiveTab('anomalies')}
            className={`px-3 py-1.5 rounded-md transition-all flex items-center gap-1.5 ${
              activeTab === 'anomalies'
                ? 'bg-white text-slate-900 shadow-xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            <span>Inconsistências Detectadas ({anomalousTrips.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('audit')}
            className={`px-3 py-1.5 rounded-md transition-all flex items-center gap-1.5 ${
              activeTab === 'audit'
                ? 'bg-white text-slate-900 shadow-xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="h-4 w-4 text-sky-500" />
            <span>Trilha de Auditoria ({auditLogs.length})</span>
          </button>
        </div>
      </div>

      {/* VIEW: ANOMALIAS ATIVAS */}
      {activeTab === 'anomalies' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-4">
              <span className="text-xs font-bold text-rose-800 uppercase tracking-wider block">Críticas</span>
              <span className="text-2xl font-black text-rose-900 mt-1 block">
                {anomalousTrips.filter((t) => t.anomalies?.some((a) => a.severity === 'CRITICA')).length}
              </span>
              <span className="text-[11px] text-rose-700 mt-1 block">Hodômetro regressivo ou média implausível</span>
            </div>
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
              <span className="text-xs font-bold text-amber-800 uppercase tracking-wider block">Alertas de Operação</span>
              <span className="text-2xl font-black text-amber-900 mt-1 block">
                {anomalousTrips.filter((t) => t.anomalies?.some((a) => a.severity === 'ALERTA')).length}
              </span>
              <span className="text-[11px] text-amber-700 mt-1 block">Divergência entre GPS e Hodômetro</span>
            </div>
            <div className="bg-sky-50 border border-sky-200 rounded-xl p-4">
              <span className="text-xs font-bold text-sky-800 uppercase tracking-wider block">Informativas</span>
              <span className="text-2xl font-black text-sky-900 mt-1 block">
                {anomalousTrips.filter((t) => t.anomalies?.some((a) => a.severity === 'INFO')).length}
              </span>
              <span className="text-[11px] text-sky-700 mt-1 block">Abastecimento fora de rota autorizada</span>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-100 font-bold text-xs text-slate-800 bg-slate-50">
              Viagens com Inconsistências Pendentes de Tratamento
            </div>
            <div className="divide-y divide-slate-100">
              {anomalousTrips.length === 0 ? (
                <div className="p-8 text-center text-slate-400 text-xs flex flex-col items-center gap-2">
                  <CheckCircle2 className="h-8 w-8 text-emerald-500" />
                  <span>Nenhuma anomalia detectada no momento. Toda a frota está operando conforme parâmetros.</span>
                </div>
              ) : (
                anomalousTrips.map((trip) => (
                  <div
                    key={trip.id}
                    onClick={() => onSelectTrip(trip)}
                    className="p-4 hover:bg-slate-50 cursor-pointer transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-xs text-slate-900">{trip.tripCode}</span>
                        <span className="text-xs font-bold text-slate-700 px-2 py-0.5 rounded bg-slate-100">
                          {trip.vehiclePlate}
                        </span>
                        <span className="text-xs text-slate-600">{trip.driverName}</span>
                      </div>
                      <p className="text-xs text-slate-500">
                        {trip.originCity}/{trip.originState} → {trip.destinationCity}/{trip.destinationState} • {trip.vehicleModelName}
                      </p>
                      <div className="pt-2 space-y-1">
                        {trip.anomalies?.map((anom) => (
                          <div
                            key={anom.id}
                            className={`text-xs px-2.5 py-1 rounded-md flex items-center gap-2 ${
                              anom.severity === 'CRITICA'
                                ? 'bg-rose-100 text-rose-800 font-medium'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            <AlertOctagon className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              <strong>[{anom.code}]</strong>: {anom.description}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="inline-block px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 shadow-xs">
                        Analisar & Corrigir
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* VIEW: TRILHA DE AUDITORIA COMPLETA */}
      {activeTab === 'audit' && (
        <div className="space-y-4">
          <div className="bg-white p-3 rounded-xl border border-slate-200 flex items-center gap-2">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Pesquisar por usuário, motivo, campo ou ID da entidade..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full text-xs text-slate-800 focus:outline-none bg-transparent"
            />
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 uppercase tracking-wider text-[10px]">
                    <th className="py-2.5 px-3 font-bold">Data / Hora</th>
                    <th className="py-2.5 px-3 font-bold">Usuário / Perfil</th>
                    <th className="py-2.5 px-3 font-bold">Entidade / ID</th>
                    <th className="py-2.5 px-3 font-bold">Campo Alterado</th>
                    <th className="py-2.5 px-3 font-bold">Valor Anterior</th>
                    <th className="py-2.5 px-3 font-bold">Valor Novo</th>
                    <th className="py-2.5 px-3 font-bold">Justificativa Registrada</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="py-3 px-3 whitespace-nowrap font-mono text-slate-500">
                        {new Date(log.timestamp).toLocaleString('pt-BR')}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-bold text-slate-900 block">{log.userName}</span>
                        <span className="text-[10px] text-slate-400">{log.userRole}</span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-bold text-slate-700">
                          {log.entityType}
                        </span>
                        <span className="font-mono text-slate-600 block text-[11px] mt-0.5">{log.entityId}</span>
                      </td>
                      <td className="py-3 px-3 font-mono font-medium text-slate-800 whitespace-nowrap">
                        {log.field}
                      </td>
                      <td className="py-3 px-3 text-slate-500 font-mono max-w-[120px] truncate">
                        {log.oldValue}
                      </td>
                      <td className="py-3 px-3 font-bold text-slate-900 font-mono max-w-[120px] truncate">
                        {log.newValue}
                      </td>
                      <td className="py-3 px-3 text-slate-700 italic max-w-xs">
                        "{log.reason}"
                      </td>
                    </tr>
                  ))}
                  {filteredLogs.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        Nenhum registro de auditoria no histórico.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
