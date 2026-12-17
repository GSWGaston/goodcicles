export type AgeGroup = '3-5' | '6-12' | '13-17' | '18-64' | '65+';

// Horas de sono recomendadas por dia, por faixa etária (consenso de especialistas). Edite só aqui.
export const SLEEP_HOURS_BY_AGE: Record<AgeGroup, { label: string; min: number; max: number }> = {
  '3-5': { label: '3 a 5 anos', min: 10, max: 13 },
  '6-12': { label: '6 a 12 anos', min: 9, max: 12 },
  '13-17': { label: '13 a 17 anos', min: 8, max: 10 },
  '18-64': { label: '18 a 64 anos', min: 7, max: 9 },
  '65+': { label: '65 anos ou mais', min: 7, max: 8 },
};

export const CYCLE_LIMITS = { min: 70, max: 110, default: 90 };
export const LATENCY_LIMITS = { min: 0, max: 60, default: 15 };

export type Chronotype = 'matutino' | 'intermediario' | 'noturno';

export interface Profile {
  id: string;
  name: string;
  ageGroup: AgeGroup;
  cycleMin: number;
  latencyMin: number;
  chronotype?: Chronotype;
}

// Não usa crypto.randomUUID porque ele exige contexto seguro (falha ao testar no celular via IP da rede).
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function newProfile(name = 'Eu', ageGroup: AgeGroup = '18-64'): Profile {
  return {
    id: newId(),
    name,
    ageGroup,
    cycleMin: CYCLE_LIMITS.default,
    latencyMin: LATENCY_LIMITS.default,
  };
}
