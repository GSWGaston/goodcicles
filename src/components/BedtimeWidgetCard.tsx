import { getNextBedtime, type Plan } from '../core/cycles';
import { fmtDuration, fmtTime } from '../format';

interface Props {
  plan: Plan | undefined;
  now: Date;
  compact?: boolean;
}

/** Modelo do futuro widget nativo: só depende de getNextBedtime(plan, now). */
export default function BedtimeWidgetCard({ plan, now, compact = false }: Props) {
  const next = getNextBedtime(plan, now);
  return (
    <div className={'widget' + (compact ? ' compact' : '')} role="status">
      {next ? (
        <>
          <span className="widget-title">
            Deite às <strong>{fmtTime(next.bedtime)}</strong>
          </span>
          <span className="muted">faltam {fmtDuration(next.minutesUntil)}</span>
        </>
      ) : (
        <span className="muted">Escolha um plano na calculadora</span>
      )}
    </div>
  );
}
