import { GoogleGenAI, Type, FunctionDeclaration } from '@google/genai';
import { fleetRepository } from '../data/repository';

let aiClient: GoogleGenAI | null = null;

function getGenAI(): GoogleGenAI {
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY || '',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

// Declarações das funções (Function Calling) para o Gemini consultar os dados reais
const getFleetSummaryDeclaration: FunctionDeclaration = {
  name: 'getFleetSummary',
  description: 'Retorna os indicadores gerais da frota: KM total, KM carregado, KM vazio, litros consumidos, média da frota, eficiência e economia/perda líquida de diesel.',
  parameters: {
    type: Type.OBJECT,
    properties: {},
  },
};

const getDriverPerformanceDeclaration: FunctionDeclaration = {
  name: 'getDriverPerformance',
  description: 'Consulta o histórico, média realizada, eficiência e litros de diesel economizados ou perdidos de um motorista específico ou o ranking dos motoristas.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      driverName: {
        type: Type.STRING,
        description: 'Nome ou matrícula do motorista (opcional se quiser ranking geral).',
      },
      rankingMetric: {
        type: Type.STRING,
        description: 'Métrica de ordenação: "efficiency", "dieselSaved", ou "trips".',
      },
    },
  },
};

const getVehiclePerformanceDeclaration: FunctionDeclaration = {
  name: 'getVehiclePerformance',
  description: 'Consulta indicadores de desempenho, hodômetro e viagens de um veículo pela placa.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      plate: {
        type: Type.STRING,
        description: 'Placa do veículo, ex: "ABC-1234".',
      },
    },
  },
};

const getAnomaliesDeclaration: FunctionDeclaration = {
  name: 'getAnomalies',
  description: 'Retorna a lista de viagens com inconsistências e anomalias operacionais detectadas (ex: hodômetro regressivo, divergência GPS, consumo anormal).',
  parameters: {
    type: Type.OBJECT,
    properties: {},
  },
};

const getEfficiencyRulesDeclaration: FunctionDeclaration = {
  name: 'getEfficiencyRules',
  description: 'Retorna as regras de eficiência configuradas por modelo de caminhão, incluindo metas de 100% e 95% para vazio e carregado.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      modelName: {
        type: Type.STRING,
        description: 'Nome do modelo (ex: Volvo FH 540).',
      },
    },
  },
};

// Execução local das chamadas de função
function executeFunctionCall(name: string, args: any): any {
  switch (name) {
    case 'getFleetSummary':
      return fleetRepository.getFleetSummary();
    case 'getDriverPerformance': {
      if (args?.driverName) {
        const term = args.driverName.toLowerCase();
        const drivers = fleetRepository.getDrivers().filter((d) => d.name.toLowerCase().includes(term) || d.badgeNumber.toLowerCase().includes(term));
        return drivers.length > 0 ? drivers : { message: `Motorista "${args.driverName}" não encontrado na base de dados.` };
      }
      return fleetRepository.getDriverRanking(args?.rankingMetric || 'efficiency').slice(0, 10);
    }
    case 'getVehiclePerformance': {
      if (args?.plate) {
        const plateTerm = args.plate.toUpperCase().trim();
        const veh = fleetRepository.getVehicles().find((v) => v.plate.toUpperCase().includes(plateTerm));
        if (!veh) return { message: `Veículo de placa "${args.plate}" não encontrado.` };
        const trips = fleetRepository.getTrips({ vehicleId: veh.id });
        return {
          vehicle: veh,
          tripsSummary: {
            totalTrips: trips.length,
            averageRealized: (trips.reduce((acc, t) => acc + (t.realizedAverage || 0), 0) / (trips.length || 1)).toFixed(3),
            totalKm: trips.reduce((acc, t) => acc + (t.kmTotal || 0), 0),
          },
        };
      }
      return fleetRepository.getVehicles().slice(0, 10);
    }
    case 'getAnomalies': {
      const anomalousTrips = fleetRepository.getTrips({ hasAnomalies: true });
      return anomalousTrips.map((t) => ({
        tripCode: t.tripCode,
        vehiclePlate: t.vehiclePlate,
        driverName: t.driverName,
        anomalies: t.anomalies,
      }));
    }
    case 'getEfficiencyRules': {
      const rules = fleetRepository.getRules();
      const models = fleetRepository.getModels();
      return { rules, models };
    }
    default:
      return { error: `Função ${name} não suportada.` };
  }
}

export async function askFleetAI(userPrompt: string): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return 'O assistente Fleet AI requer a chave GEMINI_API_KEY configurada no servidor. Por favor, adicione a chave no painel de configurações.';
  }

  try {
    const ai = getGenAI();

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: userPrompt,
      config: {
        systemInstruction: `Você é o FLEET AI, o assistente inteligente de gestão operacional e telemetria da transportadora.
Suas respostas devem ser estritamente profissionais, analíticas, transparentes e baseadas APENAS em dados reais consultados via Function Calling.
NUNCA invente dados, médias ou placas fictícias não retornadas pelas funções.
Quando os dados forem insuficientes ou não constarem no banco, declare explicitamente: "Não há dados suficientes registrados para esta consulta."
Ao falar de médias e eficiências, distinga sempre:
- KM Carregado vs KM Vazio
- Meta 100% vs Meta 95%
- Economia ou Perda de Diesel em Litros e em Reais (R$)
- Indique se as regras do modelo estão formalmente confirmadas com a transportadora.`,
        tools: [
          {
            functionDeclarations: [
              getFleetSummaryDeclaration,
              getDriverPerformanceDeclaration,
              getVehiclePerformanceDeclaration,
              getAnomaliesDeclaration,
              getEfficiencyRulesDeclaration,
            ],
          },
        ],
      },
    });

    const functionCalls = response.functionCalls;
    if (functionCalls && functionCalls.length > 0) {
      // Executa a primeira chamada de ferramenta
      const call = functionCalls[0];
      const functionResult = executeFunctionCall(call.name, call.args);

      // Envia o resultado de volta para o modelo para a síntese final
      const followUp = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: [
          { role: 'user', parts: [{ text: userPrompt }] },
          {
            role: 'model',
            parts: [
              {
                functionCall: {
                  name: call.name,
                  args: call.args,
                },
              },
            ],
          },
          {
            role: 'user',
            parts: [
              {
                functionResponse: {
                  name: call.name,
                  response: { result: functionResult },
                },
              },
            ],
          },
        ],
      });

      return followUp.text || 'Consulta concluída com sucesso.';
    }

    return response.text || 'Nenhuma informação retornada.';
  } catch (error: any) {
    console.error('Erro na chamada Fleet AI:', error);
    return `Falha ao processar solicitação com o Fleet AI: ${error.message || 'Erro desconhecido'}.`;
  }
}
