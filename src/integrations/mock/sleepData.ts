import type { SleepDataProvider, SleepSession, SleepStage } from '../types';

const MIN = 60_000;

// Gerador pseudoaleatório (mulberry32) com semente fixa: importar duas vezes dá as mesmas noites (evita duplicatas).
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

// MOCK: no real, lê as sessões de sono do Health Connect / Samsung Health Data SDK.
export const mockSleepData: SleepDataProvider = {
  isMock: true,
  async getSleepSessions(from, to) {
    const sessions: SleepSession[] = [];
    for (let i = 1; i <= 14; i++) {
      // MOCK: ~14 noites plausíveis, deitando por volta das 23h (±1h) e dormindo de 6 a 8,5 h.
      const day = new Date(to);
      day.setDate(day.getDate() - i);
      const rand = seeded(day.getFullYear() * 400 + day.getMonth() * 31 + day.getDate());
      const start = new Date(day);
      start.setHours(22, 0, 0, 0);
      start.setTime(start.getTime() + Math.round(rand() * 120) * MIN);
      const end = new Date(start.getTime() + Math.round(360 + rand() * 150) * MIN);
      if (end < from || end > to) continue;
      sessions.push({ start, end, stages: fakeStages(start, end, rand) });
    }
    return sessions.reverse();
  },
};

// MOCK: estágios aproximados em ciclos de ~90 min (mais sono profundo no começo, mais REM no fim).
function fakeStages(start: Date, end: Date, rand: () => number) {
  const stages: { stage: SleepStage; start: Date; end: Date }[] = [];
  let t = start.getTime();
  for (let cycle = 0; t < end.getTime(); cycle++) {
    const len = 80 + rand() * 20;
    const deep = Math.max(5, 30 - cycle * 6);
    const rem = 10 + cycle * 5;
    const parts: [SleepStage, number][] = [['light', len - deep - rem - 3], ['deep', deep], ['rem', rem], ['awake', 3]];
    for (const [stage, min] of parts) {
      const s = t;
      t = Math.min(end.getTime(), t + Math.max(1, min) * MIN);
      if (t > s) stages.push({ stage, start: new Date(s), end: new Date(t) });
    }
  }
  return stages;
}
