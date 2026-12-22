import React, { useState, useEffect, useRef } from 'react';
import {
  APIProvider,
  Map,
  AdvancedMarker,
  Pin,
  InfoWindow,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Trip, Vehicle, Driver } from '../types';
import {
  Truck,
  Navigation,
  Fuel,
  TrendingUp,
  MapPin,
  Clock,
  Award,
  Play,
  RotateCcw,
  CheckCircle2,
  Layers,
  Compass,
  Zap,
  Info,
  Radio,
  Minimize2,
  Maximize2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface FleetMapViewProps {
  trips: Trip[];
  vehicles: Vehicle[];
  drivers: Driver[];
  selectedTripId?: string;
  onSelectTrip?: (trip: Trip) => void;
}

// Coordenadas georreferenciadas dos pontos chave da rota
interface RoutePoint {
  id: string;
  name: string;
  role: 'ORIGIN' | 'WAYPOINT' | 'DESTINATION' | 'TRANSIT';
  leg: 'LOADED' | 'EMPTY' | 'BOTH';
  lat: number;
  lng: number;
  city: string;
  state: string;
  odometer: number;
  event: string;
  macro?: string;
  details: string;
}

const ROUTE_POINTS: RoutePoint[] = [
  {
    id: 'P1-SFC',
    name: 'Refinaria Mataripe (RLAM)',
    role: 'ORIGIN',
    leg: 'LOADED',
    lat: -12.6178,
    lng: -38.6797,
    city: 'São Francisco do Conde',
    state: 'BA',
    odometer: 147200,
    event: 'Carregamento Realizado',
    macro: 'Macro 01 & 02 - Carregamento e Saída',
    details: 'Carga de 45.000 L de Diesel S10 Vibra. Tanque selado e lacrado.',
  },
  {
    id: 'P2-FSA',
    name: 'Entroncamento BR-116 Sul',
    role: 'TRANSIT',
    leg: 'LOADED',
    lat: -12.2536,
    lng: -38.9664,
    city: 'Feira de Santana',
    state: 'BA',
    odometer: 147285,
    event: 'Tráfego Normal',
    details: 'Velocidade de cruzeiro: 68 km/h. Faixa econômica Verde.',
  },
  {
    id: 'P3-JEQ',
    name: 'Serra do Mutum (BR-116)',
    role: 'TRANSIT',
    leg: 'LOADED',
    lat: -13.8572,
    lng: -40.0841,
    city: 'Jequié',
    state: 'BA',
    odometer: 147450,
    event: 'Trecho Serra - Condução Econômica',
    details: 'Uso de freio motor retarder. Controle de aceleração Scania Opticruise.',
  },
  {
    id: 'P4-VDC',
    name: 'Posto Sul da Bahia (BR-116)',
    role: 'TRANSIT',
    leg: 'LOADED',
    lat: -14.8617,
    lng: -40.8444,
    city: 'Vitória da Conquista',
    state: 'BA',
    odometer: 147620,
    event: 'Pausa Obrigatória / Telemetria OK',
    details: 'Descanso do motorista e checagem de pneus e sensores SIGhRA.',
  },
  {
    id: 'P5-SAL',
    name: 'BR-251 Trecho Salinas',
    role: 'TRANSIT',
    leg: 'LOADED',
    lat: -15.5252,
    lng: -42.2965,
    city: 'Salinas',
    state: 'MG',
    odometer: 147890,
    event: 'Trânsito Rodoviário Norte de Minas',
    details: 'Consumo do trecho carregado mantido em 1.58 km/l.',
  },
  {
    id: 'P6-MOC',
    name: 'Terminal Distribuição VIBRA',
    role: 'WAYPOINT',
    leg: 'BOTH',
    lat: -16.7282,
    lng: -43.8644,
    city: 'Montes Claros',
    state: 'MG',
    odometer: 148110,
    event: 'Descarga Realizada',
    macro: 'Macro 04 - Descarga Concluída na Vibra',
    details: 'Fim do trecho carregado (910 km). Média apurada: 1.602 km/l (Meta: 1.55 km/l).',
  },
  {
    id: 'P7-CUR',
    name: 'Trevo BR-135 x BR-040',
    role: 'TRANSIT',
    leg: 'EMPTY',
    lat: -18.7564,
    lng: -44.4287,
    city: 'Curvelo',
    state: 'MG',
    odometer: 148340,
    event: 'Retorno Vazio em Andamento',
    macro: 'Macro 05 - Deslocamento Vazio',
    details: 'Deslocamento vazio com tanque lavado. Média do vazio em 2.91 km/l.',
  },
  {
    id: 'P8-BET',
    name: 'Pátio & Terminal REGAP',
    role: 'DESTINATION',
    leg: 'EMPTY',
    lat: -19.9678,
    lng: -44.1986,
    city: 'Betim',
    state: 'MG',
    odometer: 148550,
    event: 'Chegada e Encerramento de Viagem',
    macro: 'Macro 06 - Encerramento Betim',
    details: 'Viagem concluída com 1.350 km totais. Bônus de 100% atingido com sucesso!',
  },
];

// Caminho detalhado trecho carregado (São Francisco do Conde -> Montes Claros)
const LOADED_PATH = [
  { lat: -12.6178, lng: -38.6797 }, // São Francisco do Conde
  { lat: -12.4333, lng: -38.8333 }, // Santo Amaro
  { lat: -12.2536, lng: -38.9664 }, // Feira de Santana
  { lat: -12.7500, lng: -39.4667 }, // Milagres
  { lat: -13.4333, lng: -39.8833 }, // Jaguaquara
  { lat: -13.8572, lng: -40.0841 }, // Jequié
  { lat: -14.4667, lng: -40.4833 }, // Poções
  { lat: -14.8617, lng: -40.8444 }, // Vitória da Conquista
  { lat: -15.3744, lng: -41.2417 }, // Cândido Sales
  { lat: -15.6833, lng: -41.6500 }, // Pedra Azul (MG)
  { lat: -15.5252, lng: -42.2965 }, // Salinas
  { lat: -16.0761, lng: -43.4889 }, // Francisco Sá
  { lat: -16.7282, lng: -43.8644 }, // Montes Claros (VIBRA)
];

// Caminho detalhado trecho vazio (Montes Claros -> Betim)
const EMPTY_PATH = [
  { lat: -16.7282, lng: -43.8644 }, // Montes Claros
  { lat: -17.1078, lng: -43.8142 }, // Bocaiúva
  { lat: -17.5833, lng: -43.9167 }, // Engenheiro Navarro
  { lat: -18.2333, lng: -44.2500 }, // Corinto
  { lat: -18.7564, lng: -44.4287 }, // Curvelo
  { lat: -19.1667, lng: -44.3833 }, // Paraopeba
  { lat: -19.4608, lng: -44.2464 }, // Sete Lagoas
  { lat: -19.8167, lng: -44.1500 }, // Contagem
  { lat: -19.9678, lng: -44.1986 }, // Betim (Pátio Terminal)
];

// Componente para desenhar Polyline nativa com Google Maps
function PolylineOverlay({
  path,
  strokeColor,
  strokeWeight = 5,
  strokeOpacity = 0.85,
}: {
  path: Array<{ lat: number; lng: number }>;
  strokeColor: string;
  strokeWeight?: number;
  strokeOpacity?: number;
}) {
  const map = useMap();
  const polylineRef = useRef<google.maps.Polyline | null>(null);

  useEffect(() => {
    if (!map || !window.google?.maps || path.length < 2) return;

    if (!polylineRef.current) {
      polylineRef.current = new window.google.maps.Polyline({
        path,
        strokeColor,
        strokeOpacity,
        strokeWeight,
        map,
      });
    } else {
      polylineRef.current.setPath(path);
      polylineRef.current.setOptions({
        strokeColor,
        strokeOpacity,
        strokeWeight,
      });
    }

    return () => {
      if (polylineRef.current) {
        polylineRef.current.setMap(null);
        polylineRef.current = null;
      }
    };
  }, [map, path, strokeColor, strokeWeight, strokeOpacity]);

  return null;
}

// Componente interno do mapa com controle de câmera e rotas
function MapInner({
  selectedPoint,
  setSelectedPoint,
  truckIndex,
  isSimulating,
}: {
  selectedPoint: RoutePoint | null;
  setSelectedPoint: (p: RoutePoint | null) => void;
  truckIndex: number;
  isSimulating: boolean;
}) {
  const map = useMap();
  const currentTruckPoint = ROUTE_POINTS[truckIndex];

  // Ajusta visão inicial para englobar toda a rota
  useEffect(() => {
    if (!map || !window.google?.maps) return;
    const bounds = new window.google.maps.LatLngBounds();
    ROUTE_POINTS.forEach((p) => bounds.extend({ lat: p.lat, lng: p.lng }));
    map.fitBounds(bounds, { top: 60, right: 60, bottom: 60, left: 60 });
  }, [map]);

  return (
    <>
      {/* Trecho Carregado: Azul / Esmeralda (São Francisco do Conde -> Montes Claros) */}
      <PolylineOverlay path={LOADED_PATH} strokeColor="#2563eb" strokeWeight={6} strokeOpacity={0.9} />

      {/* Trecho Vazio: Âmbar / Laranja (Montes Claros -> Betim) */}
      <PolylineOverlay path={EMPTY_PATH} strokeColor="#f59e0b" strokeWeight={6} strokeOpacity={0.9} />

      {/* Marcadores dos Pontos Chave da Rota */}
      {ROUTE_POINTS.map((point) => {
        const isSelected = selectedPoint?.id === point.id;
        const isCurrentTruckPos = currentTruckPoint.id === point.id;

        // Cores de pin conforme papel
        let pinBg = '#3b82f6';
        let glyphText = 'P';
        if (point.role === 'ORIGIN') {
          pinBg = '#16a34a'; // Verde origem
          glyphText = 'O';
        } else if (point.role === 'WAYPOINT') {
          pinBg = '#dc2626'; // Vermelho Vibra descarga
          glyphText = 'V';
        } else if (point.role === 'DESTINATION') {
          pinBg = '#7c3aed'; // Roxo Betim final
          glyphText = 'B';
        }

        return (
          <AdvancedMarker
            key={point.id}
            position={{ lat: point.lat, lng: point.lng }}
            onClick={() => setSelectedPoint(point)}
            title={`${point.name} (${point.city}/${point.state})`}
          >
            <Pin
              background={pinBg}
              borderColor="#ffffff"
              glyphColor="#ffffff"
              glyphText={glyphText}
              scale={isSelected || isCurrentTruckPos ? 1.3 : 1.0}
            />
          </AdvancedMarker>
        );
      })}

      {/* Marcador Dinâmico do Caminhão SCANIA R500 (Adoilson Santos) */}
      {currentTruckPoint && (
        <AdvancedMarker
          position={{ lat: currentTruckPoint.lat, lng: currentTruckPoint.lng }}
          zIndex={999}
          onClick={() => setSelectedPoint(currentTruckPoint)}
        >
          <div className="relative cursor-pointer group flex flex-col items-center">
            {/* Efeito de pulso de sinal telemetria */}
            <span className="absolute -top-1 -right-1 flex h-4 w-4">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-4 w-4 bg-emerald-500 border-2 border-white"></span>
            </span>

            {/* Ícone de caminhão com badge Scania */}
            <div className="h-12 w-12 rounded-2xl bg-slate-950 border-2 border-emerald-400 shadow-xl flex items-center justify-center text-white transition-transform group-hover:scale-110">
              <Truck className="h-6 w-6 text-emerald-400" />
            </div>

            {/* Etiqueta Flutuante do Veículo */}
            <div className="mt-1 px-2.5 py-1 rounded-lg bg-slate-900/90 text-white text-[11px] font-bold shadow-md border border-slate-700 whitespace-nowrap flex items-center gap-1.5 backdrop-blur-xs">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse"></span>
              <span>SCANIA R500 • BRA-5R00</span>
            </div>
          </div>
        </AdvancedMarker>
      )}

      {/* Janela de Informações ao Clicar em um Ponto */}
      {selectedPoint && (
        <InfoWindow
          position={{ lat: selectedPoint.lat, lng: selectedPoint.lng }}
          onCloseClick={() => setSelectedPoint(null)}
        >
          <div className="p-2 max-w-xs text-slate-900">
            <div className="flex items-center gap-2 mb-1">
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider text-white ${
                  selectedPoint.leg === 'LOADED'
                    ? 'bg-blue-600'
                    : selectedPoint.leg === 'EMPTY'
                    ? 'bg-amber-600'
                    : 'bg-emerald-600'
                }`}
              >
                {selectedPoint.role === 'ORIGIN'
                  ? 'Origem Carregamento'
                  : selectedPoint.role === 'WAYPOINT'
                  ? 'Ponto de Descarga'
                  : selectedPoint.role === 'DESTINATION'
                  ? 'Destino Final Vazio'
                  : 'Ponto de Rota'}
              </span>
              <span className="text-xs font-semibold text-slate-500">
                {selectedPoint.city} - {selectedPoint.state}
              </span>
            </div>

            <h4 className="font-bold text-sm text-slate-900 leading-snug">{selectedPoint.name}</h4>
            <p className="text-xs text-slate-600 mt-1">{selectedPoint.details}</p>

            <div className="mt-2 pt-2 border-t border-slate-200 grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-slate-400 block text-[10px]">Odômetro</span>
                <span className="font-mono font-bold text-slate-800">
                  {selectedPoint.odometer.toLocaleString('pt-BR')} km
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Evento</span>
                <span className="font-semibold text-slate-700 truncate block">
                  {selectedPoint.event}
                </span>
              </div>
            </div>

            {selectedPoint.macro && (
              <div className="mt-2 bg-emerald-50 text-emerald-800 text-[11px] p-1.5 rounded-md border border-emerald-200 font-mono">
                📟 {selectedPoint.macro}
              </div>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export const FleetMapView: React.FC<FleetMapViewProps> = ({
  trips,
  vehicles,
  drivers,
  selectedTripId,
  onSelectTrip,
}) => {
  const [selectedPoint, setSelectedPoint] = useState<RoutePoint | null>(null);
  const [truckIndex, setTruckIndex] = useState<number>(ROUTE_POINTS.length - 1);
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [mapType, setMapType] = useState<string>('roadmap');

  // Painel Flutuante HUD com Telemetria (por padrão MINIMIZADO conforme solicitação)
  const [isHudMinimized, setIsHudMinimized] = useState<boolean>(true);

  // Recupera chave de API da variável de ambiente Vite
  const apiKey =
    (import.meta as any).env?.VITE_GOOGLE_MAPS_API_KEY ||
    'AIzaSyDlo_c-Zvwb7aWsiINeJfq7wu6RBoue1Ko';

  // Viagem modelo de Adoilson
  const adoilsonTrip =
    trips.find(
      (t) =>
        t.driverName.toUpperCase().includes('ADOILSON') ||
        t.id === 'TRIP-SFC-MOC-BETIM-001'
    ) || trips[0];

  // Simulação de movimento do caminhão ao longo da rota
  useEffect(() => {
    let interval: any = null;
    if (isSimulating) {
      interval = setInterval(() => {
        setTruckIndex((prev) => {
          if (prev >= ROUTE_POINTS.length - 1) {
            setIsSimulating(false);
            return prev;
          }
          return prev + 1;
        });
      }, 2500);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isSimulating]);

  const handleStartSimulation = () => {
    setTruckIndex(0);
    setIsSimulating(true);
    setSelectedPoint(ROUTE_POINTS[0]);
  };

  const handleResetSimulation = () => {
    setIsSimulating(false);
    setTruckIndex(ROUTE_POINTS.length - 1);
    setSelectedPoint(ROUTE_POINTS[ROUTE_POINTS.length - 1]);
  };

  return (
    <div className="space-y-4">
      {/* Banner Superior com Controles e Indicadores Operacionais */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold border border-emerald-200">
                <Radio className="h-3.5 w-3.5 animate-pulse text-emerald-600" />
                Google Maps Platform • Telemetria Ativa
              </span>
              <span className="text-xs text-slate-500 font-mono">Rota RLAM SFC x Vibra Montes Claros x Betim</span>
            </div>
            <h2 className="text-xl font-black text-slate-950 flex items-center gap-2">
              Rastreamento & Rota no Google Maps
            </h2>
            <p className="text-xs text-slate-500">
              Visualização com separação de trechos carregado (910 km) e vazio (440 km), hodômetros e macros do SIGhRA.
            </p>
          </div>

          {/* Controles da Simulação e Visualização */}
          <div className="flex flex-wrap items-center gap-2">
            {!isSimulating ? (
              <button
                onClick={handleStartSimulation}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-all hover:shadow-md cursor-pointer"
              >
                <Play className="h-4 w-4" />
                Simular Trajeto Telemetria
              </button>
            ) : (
              <button
                onClick={() => setIsSimulating(false)}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
              >
                <Clock className="h-4 w-4 animate-spin" />
                Pausar Simulação ({truckIndex + 1}/{ROUTE_POINTS.length})
              </button>
            )}

            <button
              onClick={handleResetSimulation}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold border border-slate-200 transition-all cursor-pointer"
              title="Resetar posição para o destino final Betim"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Resetar
            </button>

            {/* Alternador de Tipo de Mapa */}
            <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-medium">
              <button
                onClick={() => setMapType('roadmap')}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  mapType === 'roadmap'
                    ? 'bg-white text-slate-900 shadow-2xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Vetor
              </button>
              <button
                onClick={() => setMapType('hybrid')}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  mapType === 'hybrid'
                    ? 'bg-white text-slate-900 shadow-2xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Satélite
              </button>
              <button
                onClick={() => setMapType('terrain')}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  mapType === 'terrain'
                    ? 'bg-white text-slate-900 shadow-2xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Relevo
              </button>
            </div>
          </div>
        </div>

        {/* Legenda Visual Rápida */}
        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex items-center gap-1.5 text-slate-700 font-medium">
              <span className="h-3 w-8 rounded-full bg-blue-600 inline-block"></span>
              <strong>Trecho Carregado:</strong> RLAM (SFC) → Vibra Montes Claros (910 km • Meta 1.55 km/l)
            </span>
            <span className="flex items-center gap-1.5 text-slate-700 font-medium">
              <span className="h-3 w-8 rounded-full bg-amber-500 inline-block"></span>
              <strong>Trecho Vazio:</strong> Montes Claros → Betim (440 km • Meta 2.80 km/l)
            </span>
          </div>

          <div className="flex items-center gap-3 text-slate-500">
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-600 inline-block"></span>
              Origem (RLAM)
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-red-600 inline-block"></span>
              Descarga (Vibra)
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-purple-600 inline-block"></span>
              Destino Vazio (Betim)
            </span>
          </div>
        </div>
      </div>

      {/* Container Principal do Mapa Google Maps */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm relative">
        <div className="w-full h-[620px] relative">
          <APIProvider apiKey={apiKey} libraries={['marker', 'routes']}>
            <Map
              mapId="DEMO_MAP_ID"
              mapTypeId={mapType}
              defaultCenter={{ lat: -16.0, lng: -41.5 }}
              defaultZoom={6}
              gestureHandling="greedy"
              disableDefaultUI={false}
              // Mandatory attribution parameter conforme governance skill
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              className="w-full h-full"
            >
              <MapInner
                selectedPoint={selectedPoint}
                setSelectedPoint={setSelectedPoint}
                truckIndex={truckIndex}
                isSimulating={isSimulating}
              />
            </Map>
          </APIProvider>

          {/* Cartão Flutuante HUD com Telemetria do Caminhão Scania R500 (Minimizável e Minimizada por Padrão) */}
          {isHudMinimized ? (
            <div className="absolute top-4 left-4 z-10 bg-slate-950/90 hover:bg-slate-950 text-white rounded-2xl p-2.5 px-4 border border-slate-800 shadow-2xl backdrop-blur-md flex items-center gap-3 transition-all">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-xl bg-emerald-600/30 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                  <Truck className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse"></span>
                    <span className="text-xs font-black text-white tracking-wide">SCANIA R500 • BRA-5R00</span>
                    <span className="text-[10px] text-emerald-300 font-mono font-bold bg-emerald-950/80 px-1.5 py-0.5 rounded border border-emerald-800/80">
                      1.875 km/l
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400 block truncate max-w-[220px]">
                    {ROUTE_POINTS[truckIndex].city}/{ROUTE_POINTS[truckIndex].state} • {ROUTE_POINTS[truckIndex].leg === 'LOADED' ? 'Carregado' : 'Vazio'}
                  </span>
                </div>
              </div>

              <button
                onClick={() => setIsHudMinimized(false)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all shadow-xs cursor-pointer ml-1"
                title="Expandir painel de telemetria da rota"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span>Expandir</span>
              </button>
            </div>
          ) : (
            <div className="absolute top-4 left-4 z-10 max-w-sm w-full bg-slate-950/95 text-white rounded-2xl p-4 border border-slate-800 shadow-2xl backdrop-blur-md transition-all">
              <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3 mb-3">
                <div>
                  <span className="text-[10px] font-bold tracking-wider text-emerald-400 uppercase flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping"></span>
                    Telemetria SIGhRA em Tempo Real
                  </span>
                  <h3 className="text-base font-black text-white mt-0.5">
                    SCANIA R500 • {ROUTE_POINTS[truckIndex].city}/{ROUTE_POINTS[truckIndex].state}
                  </h3>
                  <span className="text-xs text-slate-400">Motorista: ADOILSON SANTOS (Placa BRA-5R00)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="h-8 w-8 rounded-xl bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                    <Truck className="h-4 w-4" />
                  </div>
                  <button
                    onClick={() => setIsHudMinimized(true)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white text-xs font-semibold border border-slate-700 transition-all cursor-pointer"
                    title="Minimizar esta tela de telemetria"
                  >
                    <Minimize2 className="h-3.5 w-3.5" />
                    <span>Minimizar</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-slate-900/80 p-2.5 rounded-xl border border-slate-800">
                  <span className="text-slate-400 block text-[10px]">Odômetro Atual</span>
                  <span className="text-sm font-mono font-black text-white">
                    {ROUTE_POINTS[truckIndex].odometer.toLocaleString('pt-BR')} km
                  </span>
                </div>

                <div className="bg-slate-900/80 p-2.5 rounded-xl border border-slate-800">
                  <span className="text-slate-400 block text-[10px]">Status da Perna</span>
                  <span
                    className={`text-xs font-bold ${
                      ROUTE_POINTS[truckIndex].leg === 'LOADED'
                        ? 'text-blue-400'
                        : 'text-amber-400'
                    }`}
                  >
                    {ROUTE_POINTS[truckIndex].leg === 'LOADED' ? 'Carregado (910 km)' : 'Vazio (440 km)'}
                  </span>
                </div>

                <div className="bg-slate-900/80 p-2.5 rounded-xl border border-slate-800">
                  <span className="text-slate-400 block text-[10px]">Média Realizada</span>
                  <span className="text-sm font-black text-emerald-400">
                    1.875 km/l <span className="text-[10px] text-slate-400">vs 1.776</span>
                  </span>
                </div>

                <div className="bg-slate-900/80 p-2.5 rounded-xl border border-slate-800">
                  <span className="text-slate-400 block text-[10px]">Eficiência Operacional</span>
                  <span className="text-sm font-black text-emerald-400">105.57% (100% Meta)</span>
                </div>
              </div>

              <div className="mt-3 bg-emerald-950/60 border border-emerald-800/60 rounded-xl p-2.5 text-xs text-emerald-200 flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-medium">
                  <Award className="h-4 w-4 text-emerald-400" />
                  Bônus Atingido Adoilson:
                </span>
                <span className="font-mono font-black text-emerald-300 text-sm">R$ 150,00</span>
              </div>

              {/* Ponto Atual e Macro MCT */}
              <div className="mt-2.5 text-[11px] text-slate-300 bg-slate-900 p-2 rounded-xl border border-slate-800">
                <strong className="text-white block font-semibold mb-0.5">
                  📍 {ROUTE_POINTS[truckIndex].name}
                </strong>
                <span>{ROUTE_POINTS[truckIndex].details}</span>
                {ROUTE_POINTS[truckIndex].macro && (
                  <span className="mt-1 block text-emerald-400 font-mono text-[10px]">
                    {ROUTE_POINTS[truckIndex].macro}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Cards de Métricas e Comparativo da Viagem Simulada */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Trecho Carregado */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200">
              Trecho Carregado
            </span>
            <MapPin className="h-4 w-4 text-blue-600" />
          </div>
          <p className="text-xs text-slate-500">São Francisco do Conde → Vibra MOC</p>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl font-black text-slate-900 font-mono">910 km</span>
            <span className="text-xs font-semibold text-slate-600">67.4% da rota</span>
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Meta: 1.55 km/l</span>
            <span className="font-bold text-emerald-600">Realizado: 1.60 km/l</span>
          </div>
        </div>

        {/* Trecho Vazio */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200">
              Trecho Vazio
            </span>
            <Navigation className="h-4 w-4 text-amber-600" />
          </div>
          <p className="text-xs text-slate-500">Montes Claros → Pátio Betim</p>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl font-black text-slate-900 font-mono">440 km</span>
            <span className="text-xs font-semibold text-slate-600">32.6% da rota</span>
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Meta: 2.80 km/l</span>
            <span className="font-bold text-emerald-600">Realizado: 2.89 km/l</span>
          </div>
        </div>

        {/* Economia de Combustível */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
              Economia de Diesel
            </span>
            <Fuel className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="text-xs text-slate-500">Litros poupados pelo motorista</p>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl font-black text-emerald-600 font-mono">+40.35 L</span>
            <span className="text-xs font-bold text-emerald-700">+R$ 248,15</span>
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Consumido: 720 L</span>
            <span className="font-medium text-slate-700">Esperado: 760.35 L</span>
          </div>
        </div>

        {/* Premiação do Motorista */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-purple-700 bg-purple-50 px-2.5 py-1 rounded-lg border border-purple-200">
              Premiação Adoilson
            </span>
            <Award className="h-4 w-4 text-purple-600" />
          </div>
          <p className="text-xs text-slate-500">Atingimento 105.57% da Meta</p>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl font-black text-purple-700 font-mono">R$ 150,00</span>
            <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
              100% Meta
            </span>
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">ARLA 32: 36.0 L</span>
            <span className="font-medium text-emerald-700">Conforme (5.0%)</span>
          </div>
        </div>
      </div>
    </div>
  );
};
