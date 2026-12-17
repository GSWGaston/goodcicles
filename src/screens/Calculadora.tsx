import { useState } from 'react';
import { bedtimeOptions, caffeineCutoff, napOptions, nextOccurrence, wakeOptions, type Plan } from '../core/cycles';
import BedtimeWidgetCard from '../components/BedtimeWidgetCard';
import { CHRONOTYPE_WAKE, type Profile } from '../core/profiles';
import { fmtDuration, fmtTime } from '../format';
import { useNow } from '../useNow';

interface Props {
  profile: Profile;
  plan: Plan | undefined;
  caffeineHours: number;
  onPlan: (plan: Plan) => void;
}

export default function Calculadora({ profile, plan, caffeineHours, onPlan }: Props) {
  const [mode, setMode] = useState<'wake' | 'bed'>('wake');
  const [wakeStr, setWakeStr] = useState(profile.wakeTime ?? CHRONOTYPE_WAKE[profile.chronotype ?? 'intermediario']);
  const [bedStr, setBedStr] = useState(() => fmtTime(new Date()));
  const [showNap, setShowNap] = useState(false);

  const now = useNow();
  const wake = nextOccurrence(wakeStr, now);
  const bed = nextOccurrence(bedStr, now, 60);

  const options =
    mode === 'wake'
      ? wake
        ? bedtimeOptions(wake, profile).map((o) => ({ ...o, time: o.bedtime, plan: { bedtime: o.bedtime, wake } }))
        : []
      : bed
        ? wakeOptions(bed, profile).map((o) => ({ ...o, time: o.wake, plan: { bedtime: bed, wake: o.wake } }))
        : [];

  return (
    <section aria-labelledby="calc-title">
      <h1 id="calc-title">Calculadora</h1>
      <BedtimeWidgetCard plan={plan} now={now} />
      <button className="secondary" aria-expanded={showNap} onClick={() => setShowNap(!showNap)}>
        Cochilo agora
      </button>
      {showNap && (
        <ul className="options">
          {napOptions(now, profile.latencyMin, profile.cycleMin).map((n) => (
            <li key={n.napMin} className="card">
              <strong>{n.label}</strong> ({n.napMin} min): acorde às <strong>{fmtTime(n.wake)}</strong>
            </li>
          ))}
        </ul>
      )}

      <div className="segmented" role="group" aria-label="Modo de cálculo">
        <button aria-pressed={mode === 'wake'} onClick={() => setMode('wake')}>
          Preciso acordar às…
        </button>
        <button aria-pressed={mode === 'bed'} onClick={() => setMode('bed')}>
          Vou deitar…
        </button>
      </div>

      {mode === 'wake' ? (
        <label className="field">
          Horário de acordar
          <input type="time" value={wakeStr} onChange={(e) => setWakeStr(e.target.value)} />
        </label>
      ) : (
        <div className="row">
          <label className="field">
            Horário de deitar
            <input type="time" value={bedStr} onChange={(e) => setBedStr(e.target.value)} />
          </label>
          <button className="secondary" onClick={() => setBedStr(fmtTime(new Date()))}>
            Agora
          </button>
        </div>
      )}

      <p className="muted">
        {mode === 'wake' ? 'Deite em um destes horários:' : 'Acorde em um destes horários:'} toque para definir como
        plano da noite.
      </p>

      <ul className="options">
        {options.map((o) => {
          const selected = plan?.bedtime === o.plan.bedtime.toISOString() && plan?.wake === o.plan.wake.toISOString();
          return (
            <li key={o.cycles}>
              <button
                className={'option' + (o.recommended ? ' recommended' : '')}
                aria-pressed={selected}
                onClick={() =>
                  onPlan({ bedtime: o.plan.bedtime.toISOString(), wake: o.plan.wake.toISOString(), cycles: o.cycles })
                }
              >
                <span className="time">{fmtTime(o.time)}</span>
                <span className="detail">
                  {o.cycles} ciclos · {fmtDuration(o.sleepMin)} de sono
                </span>
                {o.recommended && <span className="badge">recomendado</span>}
                {selected && <span className="badge chosen">plano da noite</span>}
              </button>
            </li>
          );
        })}
      </ul>

      {plan && (
        <div className="card">
          <p>
            Plano: deitar às <strong>{fmtTime(new Date(plan.bedtime))}</strong>, acordar às{' '}
            <strong>{fmtTime(new Date(plan.wake))}</strong>.
          </p>
          <p>
            Cafeína até <strong>{fmtTime(caffeineCutoff(new Date(plan.bedtime), caffeineHours))}</strong>.
          </p>
        </div>
      )}

      <p className="muted small">
        Já inclui {profile.latencyMin} min para pegar no sono e ciclos de {profile.cycleMin} min. Dormir o suficiente e
        em horários regulares importa mais do que acertar o ciclo.
      </p>
    </section>
  );
}
