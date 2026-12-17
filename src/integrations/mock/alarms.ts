import type { AlarmScheduler } from '../types';

const timers = new Map<string, ReturnType<typeof setTimeout>>();
const canNotify = () => typeof Notification !== 'undefined';

// MOCK: só funciona com o app aberto (temporizador da página + Notification). No real: alarme nativo via Capacitor,
// que toca com a tela bloqueada e o app fechado.
export const mockAlarms: AlarmScheduler = {
  isMock: true,
  schedule(alarm, onFire) {
    mockAlarms.cancel(alarm.id);
    const delay = alarm.at.getTime() - Date.now();
    if (delay < 0) return;
    // shortcut: setTimeout aceita no máximo ~24,8 dias; os lembretes daqui são sempre para as próximas 24 h.
    timers.set(
      alarm.id,
      setTimeout(() => {
        timers.delete(alarm.id);
        if (canNotify() && Notification.permission === 'granted') new Notification(alarm.title, { body: alarm.body });
        onFire();
      }, delay),
    );
  },
  cancel(id) {
    clearTimeout(timers.get(id));
    timers.delete(id);
  },
  hasPermission: () => canNotify() && Notification.permission === 'granted',
  async requestPermission() {
    return canNotify() && (await Notification.requestPermission()) === 'granted';
  },
};
