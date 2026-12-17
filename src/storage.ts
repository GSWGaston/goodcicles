// Único ponto de acesso ao localStorage. Pode falhar (modo privado, cota cheia) ou vir vazio/corrompido.
import type { Plan, SleepLog } from './core/cycles';
import { newProfile, type Profile } from './core/profiles';

const KEY = 'ciclos:v1';

export interface Settings {
  caffeineHours: number;
  theme: 'dark' | 'light';
}

export interface AppState {
  onboarded: boolean;
  profiles: Profile[];
  activeProfileId: string;
  logs: SleepLog[];
  plans: Record<string, Plan>; // plano da noite por perfil
  settings: Settings;
}

export function defaultState(): AppState {
  const p = newProfile();
  return {
    onboarded: false,
    profiles: [p],
    activeProfileId: p.id,
    logs: [],
    plans: {},
    settings: { caffeineHours: 8, theme: 'dark' },
  };
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultState();
    const data = JSON.parse(raw) as Partial<AppState> | null;
    if (!data || !Array.isArray(data.profiles) || data.profiles.length === 0) return defaultState();
    const activeProfileId = data.profiles.some((p) => p.id === data.activeProfileId)
      ? data.activeProfileId!
      : data.profiles[0].id;
    const defaults = defaultState();
    return {
      onboarded: data.onboarded === true,
      profiles: data.profiles,
      activeProfileId,
      logs: Array.isArray(data.logs) ? data.logs : [],
      plans: data.plans && typeof data.plans === 'object' ? data.plans : {},
      settings: { ...defaults.settings, ...data.settings },
    };
  } catch {
    return defaultState();
  }
}

/** Devolve false se não conseguiu gravar (a UI deve avisar). */
export function saveState(state: AppState): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearState(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nada a fazer: se não dá para acessar, também não há o que apagar
  }
}
