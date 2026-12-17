import { useEffect, useState } from 'react';
import { caffeineCutoff, getNextBedtime, type Plan } from '../core/cycles';
import { fmtTime } from '../format';
import { getIntegrations } from '../integrations';
import type { RoutineStep, Settings } from '../storage';
import { useNow } from '../useNow';

interface Props {
  plan: Plan | undefined;
  settings: Settings;
  patchSettings: (patch: Partial<Settings>) => void;
}

const { alarms } = getIntegrations();

export default function AntesDeDormir({ plan, settings, patchSettings }: Props) {
  const now = useNow(1000);
  const next = getNextBedtime(plan, now);
  const [canNotify, setCanNotify] = useState(alarms.hasPermission);
  const { routine } = settings;
  const setRoutine = (r: RoutineStep[]) => patchSettings({ routine: r });

  // Rotina em andamento: passo atual e quando ele termina.
  const [run, setRun] = useState<{ i: number; endsAt: number } | null>(null);
  const startStep = (i: number) =>
    setRun(i < routine.length ? { i, endsAt: Date.now() + routine[i].min * 60_000 } : null);
  useEffect(() => {
    if (run && now.getTime() >= run.endsAt) startStep(run.i + 1);
  }, [now]);

  return (
    <section aria-labelledby="dormir-title">
      <h1 id="dormir-title">Antes de dormir</h1>
      {alarms.isMock && <p className="note">Lembretes só funcionam com o app aberto.</p>}

      <h2>Lembrete de ir para a cama</h2>
      {next ? (
        <p>
          Deitar às <strong>{fmtTime(next.bedtime)}</strong>
          {settings.reminderOn &&
            `, lembrete às ${fmtTime(new Date(next.bedtime.getTime() - settings.reminderLeadMin * 60_000))}`}
          .
        </p>
      ) : (
        <p className="muted">Escolha um plano na calculadora para receber o lembrete.</p>
      )}
      <label className="choice">
        <input type="checkbox" checked={settings.reminderOn} onChange={(e) => patchSettings({ reminderOn: e.target.checked })} />
        Lembrar {settings.reminderLeadMin} min antes (mude em Ajustes)
      </label>
      {!canNotify && (
        <button className="secondary" onClick={async () => setCanNotify(await alarms.requestPermission())}>
          Permitir notificações
        </button>
      )}

      <h2>Cafeína</h2>
      {next && (
        <p>
          Último café às <strong>{fmtTime(caffeineCutoff(next.bedtime, settings.caffeineHours))}</strong> (
          {settings.caffeineHours} h antes de deitar).
        </p>
      )}
      <label className="choice">
        <input
          type="checkbox"
          checked={settings.caffeineReminder}
          onChange={(e) => patchSettings({ caffeineReminder: e.target.checked })}
        />
        Avisar no horário limite da cafeína
      </label>

      <h2>Rotina de desaceleração</h2>
      {run ? (
        <div className="card" aria-live="polite">
          <p>
            Passo {run.i + 1} de {routine.length}: <strong>{routine[run.i].text}</strong>
          </p>
          <p className="big-time">{fmtCountdown(run.endsAt - now.getTime())}</p>
          <div className="row">
            <button onClick={() => startStep(run.i + 1)}>Próximo</button>
            <button className="secondary" onClick={() => setRun(null)}>
              Parar
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="muted small">Passo e duração em minutos:</p>
          <ul className="routine">
            {routine.map((step, i) => (
              <li key={i} className="row">
                <label className="field grow">
                  <span className="sr-only">Passo {i + 1}</span>
                  <input
                    value={step.text}
                    onChange={(e) => setRoutine(routine.map((s, j) => (j === i ? { ...s, text: e.target.value } : s)))}
                  />
                </label>
                <label className="field minutes">
                  <span className="sr-only">Minutos do passo {i + 1}</span>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={step.min}
                    onChange={(e) => {
                      const min = Math.min(60, Math.max(1, Math.round(Number(e.target.value)) || 1));
                      setRoutine(routine.map((s, j) => (j === i ? { ...s, min } : s)));
                    }}
                  />
                </label>
                <button
                  className="secondary"
                  aria-label={`Remover ${step.text}`}
                  onClick={() => setRoutine(routine.filter((_, j) => j !== i))}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          <div className="row">
            <button className="secondary" onClick={() => setRoutine([...routine, { text: 'Novo passo', min: 5 }])}>
              Adicionar passo
            </button>
            {routine.length > 0 && <button onClick={() => startStep(0)}>Começar rotina</button>}
          </div>
        </>
      )}

      <h2>Respiração guiada</h2>
      <Breathing />
    </section>
  );
}

function fmtCountdown(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// Inspirar 4 s, expirar 6 s: expiração mais longa ajuda a desacelerar.
function Breathing() {
  const [on, setOn] = useState(false);
  const [phase, setPhase] = useState<'in' | 'out'>('in');
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => setPhase((p) => (p === 'in' ? 'out' : 'in')), phase === 'in' ? 4000 : 6000);
    return () => clearTimeout(t);
  }, [on, phase]);

  return (
    <div className="breathing">
      <div className={'breath-circle' + (on ? ' ' + phase : '')} aria-hidden="true" />
      <p aria-live="polite" className="breath-label">
        {on ? (phase === 'in' ? 'Inspire…' : 'Expire…') : ''}
      </p>
      <button
        className="secondary"
        onClick={() => {
          setPhase('in');
          setOn(!on);
        }}
      >
        {on ? 'Parar' : 'Começar respiração'}
      </button>
    </div>
  );
}
