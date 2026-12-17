// Único lugar que escolhe as implementações. Para trocar por integrações reais, mude só este arquivo.
import { mockAlarms } from './mock/alarms';
import { mockSleepData } from './mock/sleepData';
import { mockSleepState } from './mock/sleepState';
import { mockWidget } from './mock/widget';
import type { Integrations } from './types';

// MOCK: hoje todas as integrações são falsas; no app nativo (Capacitor) entram os módulos reais.
const integrations: Integrations = {
  sleepData: mockSleepData,
  sleepState: mockSleepState,
  alarms: mockAlarms,
  widget: mockWidget,
};

export const getIntegrations = () => integrations;
export type * from './types';
