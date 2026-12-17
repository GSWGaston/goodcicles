import { describe, expect, it } from 'vitest';
import {
  planFromSchedule,
  planFromWake,
  averageSleep,
  needsProfessionalHint,
  nightFromTimes,
  tagComparison,
  bedtimeOptions,
  caffeineCutoff,
  getNextBedtime,
  smartAlarmPhase,
  jetLagPlan,
  napOptions,
  nextOccurrence,
  regularityScore,
  sleepDebt,
  suggestCycleLength,
  wakeOptions,
  type SleepLog,
} from './cycles';
import type { CycleParams } from './cycles';
import { chronotypeFromAnswers } from './profiles';

const adult: CycleParams = { cycleMin: 90, latencyMin: 15, ageGroup: '18-64' };
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

let seq = 0;
/** Registro local: dorme em (dia, h, m) e dorme `durMin` minutos. */
function log(day: number, h: number, m: number, durMin: number, rating?: number): SleepLog {
  const start = new Date(2026, 0, day, h, m);
  const end = new Date(start.getTime() + durMin * 60_000);
  return { id: String(seq++), profileId: 'p', start: start.toISOString(), end: end.toISOString(), rating };
}

describe('bedtimeOptions / wakeOptions', () => {
  it('atravessa a meia-noite: acordar 06:00 → deitar na noite anterior', () => {
    const wake = new Date(2026, 0, 2, 6, 0);
    const opts = bedtimeOptions(wake, adult);
    expect(opts.map((o) => o.cycles)).toEqual([3, 4, 5, 6, 7]);
    const five = opts.find((o) => o.cycles === 5)!;
    expect(hhmm(five.bedtime)).toBe('22:15');
    expect(five.bedtime.getDate()).toBe(1);
    expect(five.sleepMin).toBe(450);
    // adulto 7–9 h: só 5 (7,5 h) e 6 (9 h) ciclos são recomendados
    expect(opts.filter((o) => o.recommended).map((o) => o.cycles)).toEqual([5, 6]);
  });

  it('usa ciclo e latência do perfil', () => {
    const p: CycleParams = { cycleMin: 100, latencyMin: 30, ageGroup: '18-64' };
    const wake = new Date(2026, 0, 2, 7, 0);
    const four = bedtimeOptions(wake, p).find((o) => o.cycles === 4)!;
    expect(hhmm(four.bedtime)).toBe('23:50'); // 7:00 - (400 + 30) min
    const bed = new Date(2026, 0, 1, 23, 0);
    const w5 = wakeOptions(bed, p).find((o) => o.cycles === 5)!;
    expect(hhmm(w5.wake)).toBe('07:50'); // 23:00 + 30 + 500 min
    expect(w5.wake.getDate()).toBe(2);
  });

  it('respeita os limites dos parâmetros', () => {
    const wake = new Date(2026, 0, 2, 6, 0);
    const high = bedtimeOptions(wake, { cycleMin: 500, latencyMin: 999, ageGroup: '18-64' });
    expect(high[0].sleepMin).toBe(3 * 110);
    expect(wake.getTime() - high[0].bedtime.getTime()).toBe((330 + 60) * 60_000);
    const low = bedtimeOptions(wake, { cycleMin: 10, latencyMin: -20, ageGroup: '18-64' });
    expect(low[0].sleepMin).toBe(3 * 70);
    expect(wake.getTime() - low[0].bedtime.getTime()).toBe(210 * 60_000);
    const nan = bedtimeOptions(wake, { cycleMin: NaN, latencyMin: NaN, ageGroup: '18-64' });
    expect(nan[0].sleepMin).toBe(270);
  });

  it('faixa de criança marca mais ciclos como recomendados', () => {
    const kid = bedtimeOptions(new Date(2026, 0, 2, 7, 0), { ...adult, ageGroup: '6-12' });
    expect(kid.filter((o) => o.recommended).map((o) => o.cycles)).toEqual([6, 7]); // 9 h e 10,5 h
  });
});

describe('sleepDebt', () => {
  const now = new Date(2026, 0, 10, 12, 0);
  it('sem dados é zero', () => {
    expect(sleepDebt([], adult, now)).toBe(0);
  });
  it('soma a falta em relação à média da faixa (8 h para adulto)', () => {
    const logs = [log(8, 23, 0, 6 * 60), log(9, 23, 0, 9 * 60), log(1, 23, 0, 60)]; // a última está fora dos 7 dias
    expect(sleepDebt(logs, adult, now)).toBe(120);
  });
});

describe('regularityScore', () => {
  it('horários idênticos dão 100', () => {
    const logs = Array.from({ length: 7 }, (_, i) => log(i + 1, 23, 0, 450));
    expect(regularityScore(logs)).toBe(100);
  });
  it('horários idênticos ao redor da meia-noite também dão 100', () => {
    const logs = Array.from({ length: 7 }, (_, i) => log(i + 1, i % 2 ? 23 : 0, i % 2 ? 59 : 0, 450));
    expect(regularityScore(logs)).toBeGreaterThan(95);
  });
  it('horários muito dispersos dão 0', () => {
    const logs = Array.from({ length: 6 }, (_, i) => log(i + 1, i * 4, 0, 420));
    expect(regularityScore(logs)).toBe(0);
  });
  it('sem dados suficientes devolve null', () => {
    expect(regularityScore([log(1, 23, 0, 450)])).toBeNull();
  });
});

describe('suggestCycleLength', () => {
  it('devolve null com poucos registros', () => {
    const logs = Array.from({ length: 9 }, (_, i) => log(i + 1, 23, 0, 500, 5));
    expect(suggestCycleLength(logs, adult)).toBeNull();
  });
  it('encontra o ciclo que alinha com as noites bem avaliadas', () => {
    // noites de 400/500/600 min (múltiplos de 100) com nota alta; outras durações com nota baixa
    const good = [400, 500, 600, 400, 500, 600].map((d, i) => log(i + 1, 23, 0, d, 5));
    const bad = [450, 360, 540, 420, 480, 330].map((d, i) => log(i + 10, 23, 0, d, 2));
    expect(suggestCycleLength([...good, ...bad], adult)).toBe(100);
  });
});

describe('outros', () => {
  it('cafeína: 8 h antes por padrão', () => {
    expect(hhmm(caffeineCutoff(new Date(2026, 0, 1, 23, 0)))).toBe('15:00');
    expect(hhmm(caffeineCutoff(new Date(2026, 0, 1, 23, 0), 6))).toBe('17:00');
  });
  it('cochilos somam o tempo para pegar no sono', () => {
    const [quick, full] = napOptions(new Date(2026, 0, 1, 14, 0));
    expect(hhmm(quick.wake)).toBe('14:35');
    expect(hhmm(full.wake)).toBe('15:45');
  });
  it('jet lag: 3 h para o leste em passos de 1 h', () => {
    const usual = new Date(2026, 0, 1, 23, 0);
    const plan = jetLagPlan(-3, 0, usual);
    expect(plan.map((d) => d.shiftMin)).toEqual([-60, -120, -180]);
    expect(plan[2].bedtime.getTime()).toBe(usual.getTime() + (2 * 1440 - 180) * 60_000);
    expect(jetLagPlan(-3, -3, usual)).toEqual([]);
    expect(jetLagPlan(-3, 9, usual)).toHaveLength(12); // 12 h: não dá a volta
    expect(jetLagPlan(-3, 10, usual)[0].shiftMin).toBe(60); // 13 h a leste = 11 h a oeste
  });
});

describe('nextOccurrence', () => {
  const now = new Date(2026, 0, 1, 23, 20);
  it('acordar: sempre no futuro', () => {
    const d = nextOccurrence('06:00', now)!;
    expect([d.getDate(), hhmm(d)]).toEqual([2, '06:00']);
    expect(nextOccurrence('23:00', now)!.getDate()).toBe(2);
  });
  it('deitar com tolerância: horário recém-passado é hoje', () => {
    expect(nextOccurrence('23:00', now, 60)!.getDate()).toBe(1);
    const afterMidnight = new Date(2026, 0, 2, 0, 30);
    expect(nextOccurrence('23:50', afterMidnight, 60)!.getDate()).toBe(1);
  });
  it('formato inválido dá null', () => {
    expect(nextOccurrence('', now)).toBeNull();
    expect(nextOccurrence('25:00', now)).toBeNull();
  });
});

describe('chronotypeFromAnswers', () => {
  it('classifica pela média e aceita respostas parciais', () => {
    expect(chronotypeFromAnswers([0, 0, 1, 0, 0])).toBe('matutino');
    expect(chronotypeFromAnswers([2, 2, 1])).toBe('noturno');
    expect(chronotypeFromAnswers([1, 0, 2])).toBe('intermediario');
    expect(chronotypeFromAnswers([])).toBeUndefined();
  });
});

describe('getNextBedtime', () => {
  const plan = { bedtime: new Date(2025, 5, 1, 23, 15).toISOString(), wake: '', cycles: 5 };
  it('hoje, se ainda não passou', () => {
    const r = getNextBedtime(plan, new Date(2026, 0, 1, 21, 0))!;
    expect([r.bedtime.getDate(), hhmm(r.bedtime), r.minutesUntil]).toEqual([1, '23:15', 135]);
  });
  it('amanhã, se já passou', () => {
    const r = getNextBedtime(plan, new Date(2026, 0, 1, 23, 30))!;
    expect([r.bedtime.getDate(), r.minutesUntil]).toEqual([2, 1425]);
  });
  it('plano no futuro vale como está (agenda que pula dias)', () => {
    const future = { ...plan, bedtime: new Date(2026, 0, 3, 22, 0).toISOString() };
    const r = getNextBedtime(future, new Date(2026, 0, 1, 10, 0))!;
    expect([r.bedtime.getDate(), hhmm(r.bedtime)]).toEqual([3, '22:00']);
  });
  it('sem plano ou plano inválido dá null', () => {
    expect(getNextBedtime(undefined, new Date())).toBeNull();
    expect(getNextBedtime({ ...plan, bedtime: 'x' }, new Date())).toBeNull();
  });
});

describe('smartAlarmPhase', () => {
  const target = new Date(2026, 0, 2, 6, 0);
  it('espera, janela e toque', () => {
    expect(smartAlarmPhase(new Date(2026, 0, 2, 5, 29), target, 30)).toBe('wait');
    expect(smartAlarmPhase(new Date(2026, 0, 2, 5, 30), target, 30)).toBe('window');
    expect(smartAlarmPhase(target, target, 30)).toBe('ring');
  });
});

describe('acompanhamento', () => {
  const now = new Date(2026, 0, 20, 12, 0);

  it('média de sono soma o sono dividido no mesmo dia', () => {
    expect(averageSleep([], now)).toBeNull();
    const logs = [log(18, 23, 0, 360), log(19, 13, 0, 60), log(19, 23, 0, 480)];
    // dia 19: 6 h + soneca de 1 h = 7 h; dia 20: 8 h
    expect(averageSleep(logs, now)).toBe(450);
  });

  it('sugestão de profissional só com muitos dias ruins', () => {
    const bad = Array.from({ length: 7 }, (_, i) => log(i + 6, 23, 0, 300)); // 5 h, adulto precisa de 7
    expect(needsProfessionalHint(bad, adult, now)).toBe(true);
    expect(needsProfessionalHint(bad.slice(1), adult, now)).toBe(false);
    const lowRating = Array.from({ length: 7 }, (_, i) => log(i + 6, 23, 0, 480, 2));
    expect(needsProfessionalHint(lowRating, adult, now)).toBe(true);
  });

  it('comparação de marcadores exige 5 noites de cada lado', () => {
    const withTag = Array.from({ length: 5 }, (_, i) => ({ ...log(i + 1, 23, 0, 450, 2), tags: ['treino'] }));
    const without = Array.from({ length: 5 }, (_, i) => log(i + 10, 23, 0, 450, 4));
    expect(tagComparison([...withTag, ...without], 'treino')).toEqual({ withAvg: 2, withoutAvg: 4, nWith: 5, nWithout: 5 });
    expect(tagComparison([...withTag, ...without.slice(1)], 'treino')).toBeNull();
  });

  it('entrada manual atravessa a meia-noite e rejeita horários absurdos', () => {
    const n = nightFromTimes('2026-01-10', '23:30', '06:45')!;
    expect([n.start.getDate(), hhmm(n.start), n.end.getDate(), hhmm(n.end)]).toEqual([9, '23:30', 10, '06:45']);
    const after = nightFromTimes('2026-01-10', '00:30', '07:00')!;
    expect(after.start.getDate()).toBe(10);
    expect(nightFromTimes('2026-01-10', '07:00', '07:00')).toBeNull();
    expect(nightFromTimes('2026-01-10', '08:00', '07:00')).toBeNull(); // 23 h
    expect(nightFromTimes('', '23:00', '07:00')).toBeNull();
  });
});

describe('agenda de turnos', () => {
  it('plano escolhe a duração mais perto da necessidade do perfil', () => {
    const wake = new Date(2026, 0, 2, 6, 0);
    expect(planFromWake(wake, adult).cycles).toBe(5); // 7,5 h, perto de 8 h
    expect(planFromWake(wake, { ...adult, ageGroup: '6-12' }).cycles).toBe(7); // 10,5 h
  });

  // 2026-01-01 é quinta-feira (getDay = 4)
  const weekly = ['', '06:00', '06:00', '06:00', '06:00', '14:00', ''];
  it('usa o próximo dia com despertador e respeita exceções', () => {
    const thuNight = new Date(2026, 0, 1, 20, 0);
    const p = planFromSchedule({ weekly, exceptions: [] }, adult, thuNight)!;
    expect([new Date(p.wake).getDate(), hhmm(new Date(p.wake))]).toEqual([2, '14:00']); // sexta 14h
    const folga = planFromSchedule({ weekly, exceptions: [{ date: '2026-01-02', time: '' }] }, adult, thuNight)!;
    expect(new Date(folga.wake).getDate()).toBe(5); // pula sexta (folga) e o fim de semana
    const extra = planFromSchedule({ weekly, exceptions: [{ date: '2026-01-02', time: '05:00' }] }, adult, thuNight)!;
    expect(hhmm(new Date(extra.wake))).toBe('05:00');
  });
  it('sem agenda ou agenda vazia dá null', () => {
    expect(planFromSchedule(undefined, adult, new Date())).toBeNull();
    expect(planFromSchedule({ weekly: Array(7).fill(''), exceptions: [] }, adult, new Date())).toBeNull();
  });
});
