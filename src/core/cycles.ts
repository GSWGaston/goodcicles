// Núcleo de cálculo: funções puras. Sem localStorage, sem relógio, sem DOM: "agora" sempre chega por parâmetro.
import { CYCLE_LIMITS, LATENCY_LIMITS, SLEEP_HOURS_BY_AGE, type Profile, type Schedule } from './profiles';

const MIN_MS = 60_000;
const DAY_MS = 24 * 60 * MIN_MS;
const DAY_MIN = 24 * 60;
const CYCLE_COUNTS = [3, 4, 5, 6, 7];

export type CycleParams = Pick<Profile, 'cycleMin' | 'latencyMin' | 'ageGroup'>;

/** Uma noite registrada. start = quando adormeceu, end = quando acordou (ISO 8601). */
export interface SleepLog {
  id: string;
  profileId: string;
  start: string;
  end: string;
  rating?: number; // 1 a 5
  tags?: string[]; // marcadores do diário (café, treino…)
  sample?: boolean; // veio do SleepDataProvider de exemplo (mock)
}

/** Plano da noite escolhido na calculadora (ISO 8601). bedtime = hora de deitar. */
export interface Plan {
  bedtime: string;
  wake: string;
  cycles: number;
}

export interface BedtimeOption {
  cycles: number;
  bedtime: Date;
  sleepMin: number;
  recommended: boolean;
}

export interface WakeOption {
  cycles: number;
  wake: Date;
  sleepMin: number;
  recommended: boolean;
}

const clamp = (v: number, lo: number, hi: number, fallback: number) =>
  Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;

/** Aplica os limites (ciclo 70–110, latência 0–60) e resolve a faixa de horas da idade. */
export function normalizeParams(p: CycleParams) {
  return {
    cycleMin: clamp(p.cycleMin, CYCLE_LIMITS.min, CYCLE_LIMITS.max, CYCLE_LIMITS.default),
    latencyMin: clamp(p.latencyMin, LATENCY_LIMITS.min, LATENCY_LIMITS.max, LATENCY_LIMITS.default),
    range: SLEEP_HOURS_BY_AGE[p.ageGroup] ?? SLEEP_HOURS_BY_AGE['18-64'],
  };
}

const addMin = (d: Date, min: number) => new Date(d.getTime() + min * MIN_MS);

/**
 * Converte "HH:MM" na próxima ocorrência a partir de `now`. Com `graceMin`, aceita até esse tanto no passado
 * (ex.: "deitei às 23:00" digitado às 23:20 é hoje, não amanhã). Formato inválido: null.
 */
export function nextOccurrence(hhmm: string, now: Date, graceMin = 0): Date | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  const d = new Date(now);
  d.setHours(+m[1], +m[2], 0, 0);
  const grace = graceMin * MIN_MS;
  if (d.getTime() < now.getTime() - grace) d.setDate(d.getDate() + 1);
  else if (d.getTime() > now.getTime() + DAY_MS - grace) d.setDate(d.getDate() - 1);
  return d;
}

const inRange = (sleepMin: number, range: { min: number; max: number }) =>
  sleepMin >= range.min * 60 && sleepMin <= range.max * 60;

export function bedtimeOptions(wake: Date, profile: CycleParams): BedtimeOption[] {
  const { cycleMin, latencyMin, range } = normalizeParams(profile);
  return CYCLE_COUNTS.map((cycles) => {
    const sleepMin = cycles * cycleMin;
    return { cycles, bedtime: addMin(wake, -(sleepMin + latencyMin)), sleepMin, recommended: inRange(sleepMin, range) };
  });
}

export function wakeOptions(bedtime: Date, profile: CycleParams): WakeOption[] {
  const { cycleMin, latencyMin, range } = normalizeParams(profile);
  return CYCLE_COUNTS.map((cycles) => {
    const sleepMin = cycles * cycleMin;
    return { cycles, wake: addMin(bedtime, latencyMin + sleepMin), sleepMin, recommended: inRange(sleepMin, range) };
  });
}

/** Minutos dormidos no registro (NaN ou <= 0 se o registro for inválido). */
export const sleepMinutes = (log: SleepLog) => (Date.parse(log.end) - Date.parse(log.start)) / MIN_MS;

/**
 * Dívida de sono em minutos: soma de max(0, necessidade - dormido) por dia nos últimos `days` dias até `now`.
 * Necessidade = média da faixa do perfil. Registros que terminam no mesmo dia são somados (sono dividido).
 * Dias sem registro não contam (não dá para saber se a pessoa dormiu ou só não anotou).
 */
export function sleepDebt(logs: SleepLog[], profile: CycleParams, now: Date, days = 7): number {
  const { range } = normalizeParams(profile);
  const needMin = ((range.min + range.max) / 2) * 60;
  let debt = 0;
  for (const { min } of sleepPerDay(logs, now, days)) debt += Math.max(0, needMin - min);
  return Math.round(debt);
}

/** Média de minutos dormidos por dia com registro, nos últimos `days` dias. Sem dados: null. */
export function averageSleep(logs: SleepLog[], now: Date, days = 7): number | null {
  const perDay = sleepPerDay(logs, now, days);
  return perDay.length ? Math.round(perDay.reduce((sum, d) => sum + d.min, 0) / perDay.length) : null;
}

/** Agrupa por dia em que acordou (soma sono dividido) e guarda a pior nota do dia. */
function sleepPerDay(logs: SleepLog[], now: Date, days: number) {
  const from = now.getTime() - days * DAY_MS;
  const perDay = new Map<string, { min: number; worstRating?: number }>();
  for (const log of logs) {
    const end = Date.parse(log.end);
    const min = sleepMinutes(log);
    if (!(end > from && end <= now.getTime()) || !(min > 0)) continue;
    const key = new Date(end).toDateString();
    const day = perDay.get(key) ?? { min: 0 };
    day.min += min;
    if (log.rating != null) day.worstRating = Math.min(day.worstRating ?? 5, log.rating);
    perDay.set(key, day);
  }
  return [...perDay.values()];
}

/**
 * true quando o padrão recente é muito ruim: em 7 ou mais dos últimos 14 dias, dormiu 1 h a menos que o mínimo
 * da faixa ou deu nota 1–2. Serve só para uma sugestão neutra de procurar um profissional, nunca um diagnóstico.
 */
export function needsProfessionalHint(logs: SleepLog[], profile: CycleParams, now: Date): boolean {
  const { range } = normalizeParams(profile);
  const poor = sleepPerDay(logs, now, 14).filter((d) => d.min < range.min * 60 - 60 || (d.worstRating ?? 5) <= 2);
  return poor.length >= 7;
}

/** Nota média das noites com e sem um marcador. Só compara com >= 5 noites avaliadas de cada lado; senão null. */
export function tagComparison(logs: SleepLog[], tag: string) {
  const rated = logs.filter((l) => typeof l.rating === 'number');
  const withTag = rated.filter((l) => l.tags?.includes(tag));
  const without = rated.filter((l) => !l.tags?.includes(tag));
  if (withTag.length < 5 || without.length < 5) return null;
  const avg = (ls: SleepLog[]) => ls.reduce((sum, l) => sum + l.rating!, 0) / ls.length;
  return { withAvg: avg(withTag), withoutAvg: avg(without), nWith: withTag.length, nWithout: without.length };
}

/**
 * Entrada manual: data em que acordou ("AAAA-MM-DD") e horários "HH:MM". Se o horário de dormir for igual ou
 * depois do de acordar, foi na véspera. Devolve null se algo for inválido ou passar de 18 h (provável erro).
 */
export function nightFromTimes(wakeDate: string, sleepAt: string, wakeAt: string): { start: Date; end: Date } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(wakeDate);
  const noon = m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : null;
  const end = noon && nextOccurrence(wakeAt, noon, 12 * 60);
  const start = end && nextOccurrence(sleepAt, end, 24 * 60);
  if (!end || !start) return null;
  if (start.getTime() >= end.getTime()) start.setDate(start.getDate() - 1);
  return end.getTime() - start.getTime() <= 18 * 60 * MIN_MS ? { start, end } : null;
}

const minuteOfDay = (d: Date) => d.getHours() * 60 + d.getMinutes();

/** Desvio padrão circular, em minutos, de horários do dia (23:50 e 00:10 ficam a 20 min, não a 23 h). */
function circularSdMin(minutes: number[]): number {
  let s = 0;
  let c = 0;
  for (const m of minutes) {
    const a = (m / DAY_MIN) * 2 * Math.PI;
    s += Math.sin(a);
    c += Math.cos(a);
  }
  const r = Math.min(1, Math.hypot(s, c) / minutes.length);
  return Math.sqrt(-2 * Math.log(r)) * (DAY_MIN / (2 * Math.PI));
}

/**
 * Regularidade de 0 a 100, com os 14 registros mais recentes.
 * Fórmula: para o horário de dormir e o de acordar, dp = desvio padrão circular em minutos;
 * nota = 100 * max(0, 1 - dp / 120) (cai linearmente até 0 em 120 min). Resultado = média das duas notas.
 * Menos de 2 registros válidos: null (sem dado suficiente).
 */
export function regularityScore(logs: SleepLog[]): number | null {
  const recent = logs
    .filter((l) => sleepMinutes(l) > 0)
    .sort((a, b) => Date.parse(a.end) - Date.parse(b.end))
    .slice(-14);
  if (recent.length < 2) return null;
  const score = (sd: number) => 100 * Math.max(0, 1 - sd / 120);
  const bed = circularSdMin(recent.map((l) => minuteOfDay(new Date(l.start))));
  const wake = circularSdMin(recent.map((l) => minuteOfDay(new Date(l.end))));
  return Math.round((score(bed) + score(wake)) / 2);
}

/**
 * Sugere a duração de ciclo que melhor explica as noites bem avaliadas, ou null.
 * Precisa de >= 10 registros com nota. Para cada candidato (70 a 110, passo 5), "alinhados" são os registros
 * cuja duração fica a até 10 min de um múltiplo do candidato; vence a maior nota média com >= 3 alinhados.
 * Empate: fica o candidato mais perto do ciclo atual do perfil.
 * shortcut: heurística só com duração e nota; trocar pelos estágios reais (sono leve/profundo) quando o SleepDataProvider real existir.
 */
export function suggestCycleLength(logs: SleepLog[], profile: CycleParams): number | null {
  const current = normalizeParams(profile).cycleMin;
  const rated = logs.filter((l) => typeof l.rating === 'number' && sleepMinutes(l) > 0);
  if (rated.length < 10) return null;
  let best: { cycle: number; avg: number } | null = null;
  for (let cycle = CYCLE_LIMITS.min; cycle <= CYCLE_LIMITS.max; cycle += 5) {
    const aligned = rated.filter((l) => {
      const d = sleepMinutes(l);
      return Math.abs(d - Math.max(1, Math.round(d / cycle)) * cycle) <= 10;
    });
    if (aligned.length < 3) continue;
    const avg = aligned.reduce((sum, l) => sum + l.rating!, 0) / aligned.length;
    if (!best || avg > best.avg || (avg === best.avg && Math.abs(cycle - current) < Math.abs(best.cycle - current))) {
      best = { cycle, avg };
    }
  }
  return best?.cycle ?? null;
}

export const caffeineCutoff = (bedtime: Date, hours = 8) => addMin(bedtime, -hours * 60);

export interface NapOption {
  napMin: number;
  label: string;
  wake: Date;
}

export function napOptions(now: Date, latencyMin = LATENCY_LIMITS.default, cycleMin = CYCLE_LIMITS.default): NapOption[] {
  const { cycleMin: cycle, latencyMin: latency } = normalizeParams({ cycleMin, latencyMin, ageGroup: '18-64' });
  return [
    { napMin: 20, label: 'Energia rápida', wake: addMin(now, latency + 20) },
    { napMin: cycle, label: 'Ciclo completo', wake: addMin(now, latency + cycle) },
  ];
}

export interface JetLagDay {
  day: number;
  /** Deslocamento em relação ao horário habitual: negativo = mais cedo, positivo = mais tarde (no relógio de origem). */
  shiftMin: number;
  bedtime: Date;
}

/**
 * Plano gradual para o fuso de destino. Dia 1 é a noite de `usualBedtime`; cada dia anda `stepMin` até alinhar.
 * Vai para o leste (destino adiantado): deita mais cedo. Vai para o oeste: mais tarde. Usa o caminho mais curto (até 12 h).
 */
export function jetLagPlan(fromOffsetH: number, toOffsetH: number, usualBedtime: Date, stepMin = 60): JetLagDay[] {
  let diff = Math.round((toOffsetH - fromOffsetH) * 60);
  diff = ((diff % DAY_MIN) + DAY_MIN) % DAY_MIN;
  if (diff > DAY_MIN / 2) diff -= DAY_MIN;
  const step = Math.max(15, stepMin);
  const days = Math.ceil(Math.abs(diff) / step);
  return Array.from({ length: days }, (_, i) => {
    const shiftMin = -Math.sign(diff) * Math.min((i + 1) * step, Math.abs(diff));
    return { day: i + 1, shiftMin, bedtime: addMin(usualBedtime, i * DAY_MIN + shiftMin) };
  });
}

/**
 * Próximo horário de deitar do plano e quantos minutos faltam. Plano no futuro vale como está; plano que já
 * passou se repete toda noite no mesmo horário (se o de hoje já passou, devolve o de amanhã). Sem plano: null.
 */
export function getNextBedtime(plan: Plan | null | undefined, now: Date): { bedtime: Date; minutesUntil: number } | null {
  const planned = plan ? new Date(plan.bedtime) : null;
  if (!planned || Number.isNaN(planned.getTime())) return null;
  const bedtime = new Date(now);
  bedtime.setHours(planned.getHours(), planned.getMinutes(), 0, 0);
  if (planned.getTime() >= now.getTime()) bedtime.setTime(planned.getTime());
  else if (bedtime.getTime() < now.getTime()) bedtime.setDate(bedtime.getDate() + 1);
  return { bedtime, minutesUntil: Math.ceil((bedtime.getTime() - now.getTime()) / MIN_MS) };
}

/**
 * Despertador inteligente: 'wait' antes da janela, 'window' dentro dela (toca no primeiro sono leve),
 * 'ring' a partir do horário-alvo. A janela termina no horário-alvo.
 */
export function smartAlarmPhase(now: Date, target: Date, windowMin: number): 'wait' | 'window' | 'ring' {
  if (now.getTime() >= target.getTime()) return 'ring';
  return now.getTime() >= target.getTime() - windowMin * MIN_MS ? 'window' : 'wait';
}

/** "AAAA-MM-DD" no fuso local. */
export const dateKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Plano para um horário de acordar: a opção de ciclos cuja duração fica mais perto da necessidade do perfil. */
export function planFromWake(wake: Date, profile: CycleParams): Plan {
  const { range } = normalizeParams(profile);
  const needMin = ((range.min + range.max) / 2) * 60;
  const best = bedtimeOptions(wake, profile).reduce((a, b) =>
    Math.abs(b.sleepMin - needMin) < Math.abs(a.sleepMin - needMin) ? b : a,
  );
  return { bedtime: best.bedtime.toISOString(), wake: wake.toISOString(), cycles: best.cycles };
}

/** Plano da próxima noite segundo a agenda: o primeiro horário de acordar depois de `now` (até 8 dias). */
export function planFromSchedule(schedule: Schedule | undefined, profile: CycleParams, now: Date): Plan | null {
  if (!schedule) return null;
  for (let i = 0; i <= 8; i++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 12);
    const exception = schedule.exceptions.find((e) => e.date === dateKey(day));
    const time = exception ? exception.time : schedule.weekly[day.getDay()];
    const wake = time ? nextOccurrence(time, day, 12 * 60) : null; // tolerância de 12 h = mesmo dia de `day`
    if (wake && wake.getTime() > now.getTime()) return planFromWake(wake, profile);
  }
  return null;
}
