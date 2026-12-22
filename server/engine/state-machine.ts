import { TripStatus } from '../../src/types';

// Validação de transições permitidas na máquina de estados da viagem
// Conforme especificado na Seção 7 do caderno de encargos
export const ALLOWED_TRANSITIONS: Record<TripStatus, TripStatus[]> = {
  PLANEJADA: ['AGUARDANDO_CARREGAMENTO', 'CANCELADA'],
  AGUARDANDO_CARREGAMENTO: ['CARREGADA', 'CANCELADA', 'EXCECAO'],
  CARREGADA: ['EM_DESLOCAMENTO_CARREGADO', 'EXCECAO', 'CANCELADA'],
  EM_DESLOCAMENTO_CARREGADO: ['AGUARDANDO_DESCARGA', 'EXCECAO'],
  AGUARDANDO_DESCARGA: ['DESCARREGADA', 'EXCECAO'],
  DESCARREGADA: ['VAZIA', 'EXCECAO'],
  VAZIA: ['EM_DESLOCAMENTO_VAZIO', 'AGUARDANDO_CARREGAMENTO', 'EXCECAO'],
  EM_DESLOCAMENTO_VAZIO: ['FINALIZADA', 'AGUARDANDO_CARREGAMENTO', 'EXCECAO'],
  FINALIZADA: ['EXCECAO'], // Finalizada só reabre sob exceção com auditoria
  CANCELADA: [],
  EXCECAO: [
    'PLANEJADA',
    'AGUARDANDO_CARREGAMENTO',
    'CARREGADA',
    'EM_DESLOCAMENTO_CARREGADO',
    'AGUARDANDO_DESCARGA',
    'DESCARREGADA',
    'VAZIA',
    'EM_DESLOCAMENTO_VAZIO',
    'FINALIZADA'
  ],
};

export interface TransitionValidationResult {
  allowed: boolean;
  message?: string;
}

export function validateTripTransition(
  currentState: TripStatus,
  targetState: TripStatus,
  context?: {
    currentOdometer?: number;
    targetOdometer?: number;
    hasDriver?: boolean;
    hasCargo?: boolean;
  }
): TransitionValidationResult {
  if (currentState === targetState) {
    return { allowed: false, message: `A viagem já se encontra no estado '${currentState}'.` };
  }

  const allowedTargets = ALLOWED_TRANSITIONS[currentState] || [];
  if (!allowedTargets.includes(targetState)) {
    return {
      allowed: false,
      message: `Transição inválida: Não é permitido transitar de '${currentState}' diretamente para '${targetState}'. Siga o fluxo operacional padrão.`,
    };
  }

  // Validações contextuais adicionais
  if (context) {
    if (
      context.currentOdometer !== undefined &&
      context.targetOdometer !== undefined &&
      context.targetOdometer < context.currentOdometer
    ) {
      return {
        allowed: false,
        message: `Inconsistência de hodômetro: O hodômetro informado (${context.targetOdometer} km) é menor que o anterior (${context.currentOdometer} km).`,
      };
    }

    if (targetState === 'EM_DESLOCAMENTO_CARREGADO' && context.hasCargo === false) {
      return {
        allowed: false,
        message: `Não é possível iniciar deslocamento carregado sem peso ou registro de carga válido.`,
      };
    }
  }

  return { allowed: true };
}
