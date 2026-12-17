import type { SleepState, SleepStateSource } from '../types';

// MOCK: no real, vem do relógio (sensor de movimento/frequência cardíaca) em tempo real.
export const mockSleepState: SleepStateSource = {
  isMock: true,
  subscribe(callback, demo = false) {
    let state: SleepState = 'deep';
    callback(state);
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      // MOCK: alterna ao acaso a cada 2 a 6 min (ou 3 a 6 s em demonstração).
      const delay = demo ? 3000 + Math.random() * 3000 : (2 + Math.random() * 4) * 60_000;
      timer = setTimeout(() => {
        state = Math.random() < 0.5 ? 'light' : 'deep';
        callback(state);
        next();
      }, delay);
    };
    next();
    return () => clearTimeout(timer);
  },
};
