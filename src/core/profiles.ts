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
  wakeTime?: string; // horário habitual de acordar, "HH:MM"
  dismissedCycle?: number; // sugestão de ciclo recusada (não mostrar de novo a mesma)
  schedule?: Schedule;
}

/** Agenda de turnos: horário de acordar por dia da semana (0 = domingo; '' = sem despertador) e exceções por data. */
export interface Schedule {
  weekly: string[];
  exceptions: { date: string; time: string }[]; // date "AAAA-MM-DD"; time '' = folga
}

export const CHRONOTYPE_LABEL: Record<Chronotype, string> = {
  matutino: 'Matutino',
  intermediario: 'Intermediário',
  noturno: 'Noturno',
};

// Horário de acordar sugerido no primeiro cálculo quando a pessoa não informou o seu.
export const CHRONOTYPE_WAKE: Record<Chronotype, string> = {
  matutino: '06:00',
  intermediario: '07:00',
  noturno: '08:00',
};

// Questionário simplificado (não é um instrumento validado). Resposta 0 = tendência matutina, 2 = noturna.
export const CHRONOTYPE_QUIZ = [
  { q: 'Sem compromissos, a que horas você acordaria?', a: ['Antes das 7h', 'Entre 7h e 9h', 'Depois das 9h'] },
  { q: 'Sem compromissos, a que horas iria dormir?', a: ['Antes das 22h30', 'Entre 22h30 e 0h30', 'Depois da 0h30'] },
  { q: 'Em que período você se sente mais disposto?', a: ['Manhã', 'Tarde', 'Noite'] },
  { q: 'Acordar às 7h para você é…', a: ['Fácil', 'Razoável', 'Muito difícil'] },
  { q: 'Para uma prova difícil, que horário escolheria?', a: ['8h', '13h', '19h'] },
];

/** Cronotipo pela média das respostas dadas (0 a 2). Sem respostas: undefined. */
export function chronotypeFromAnswers(answers: number[]): Chronotype | undefined {
  if (answers.length === 0) return undefined;
  const mean = answers.reduce((a, b) => a + b, 0) / answers.length;
  return mean <= 0.6 ? 'matutino' : mean >= 1.4 ? 'noturno' : 'intermediario';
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
