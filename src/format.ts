/** "06:00" — também serve de valor para <input type="time">. */
export const fmtTime = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

export function fmtDuration(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (!h) return `${m} min`;
  if (h >= 48) return `${Math.floor(h / 24)} dias e ${h % 24} h`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** "qua., 14/01" */
export const fmtDate = (d: Date) => d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });

export { dateKey as toDateInput } from './core/cycles';
