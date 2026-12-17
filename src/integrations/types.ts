// Interfaces das integrações. O app só conhece estes tipos e getIntegrations() (index.ts).
// `isMock` = true faz a UI mostrar o selo "dados de exemplo" ou o aviso de limitação.

export type SleepStage = 'awake' | 'light' | 'deep' | 'rem';

export interface SleepSession {
  start: Date;
  end: Date;
  stages?: { stage: SleepStage; start: Date; end: Date }[];
}

/** Histórico de sono do relógio (Health Connect / Samsung Health). */
export interface SleepDataProvider {
  readonly isMock: boolean;
  getSleepSessions(from: Date, to: Date): Promise<SleepSession[]>;
}

export type SleepState = 'light' | 'deep';

/** Estado de sono em tempo real, para a janela inteligente do despertador. */
export interface SleepStateSource {
  readonly isMock: boolean;
  /** Avisa a cada mudança (e logo ao assinar). `demo` acelera o mock; a implementação real ignora. Devolve o cancelamento. */
  subscribe(callback: (state: SleepState) => void, demo?: boolean): () => void;
}

export interface AlarmRequest {
  id: string;
  at: Date;
  title: string;
  body: string;
}

/** Alarmes e lembretes. `isMock` = só funciona com o app aberto. */
export interface AlarmScheduler {
  readonly isMock: boolean;
  /** Agenda (substitui o de mesmo id). Horário no passado é ignorado. `onFire` roda se o app estiver aberto. */
  schedule(alarm: AlarmRequest, onFire: () => void): void;
  cancel(id: string): void;
  hasPermission(): boolean;
  requestPermission(): Promise<boolean>;
}

/** Dados publicados para o widget da tela inicial. */
export interface WidgetData {
  bedtime: Date;
  profileName: string;
}

export interface HomeWidget {
  readonly isMock: boolean;
  publish(data: WidgetData | null): void;
}

export interface Integrations {
  sleepData: SleepDataProvider;
  sleepState: SleepStateSource;
  alarms: AlarmScheduler;
  widget: HomeWidget;
}
