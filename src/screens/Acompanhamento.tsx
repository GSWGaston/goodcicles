import { useState } from 'react';
import {
  averageSleep,
  needsProfessionalHint,
  nightFromTimes,
  regularityScore,
  sleepDebt,
  sleepMinutes,
  suggestCycleLength,
  tagComparison,
  type SleepLog,
} from '../core/cycles';
import { newId, type Profile } from '../core/profiles';
import { fmtDate, fmtDuration, fmtTime, toDateInput } from '../format';
import { getIntegrations } from '../integrations';

interface Props {
  profile: Profile;
  logs: SleepLog[]; // só do perfil ativo
  patchProfile: (patch: Partial<Profile>) => void;
  setLogs: (fn: (all: SleepLog[]) => SleepLog[]) => void; // atua sobre os registros de todos os perfis
}

const TAGS = [
  { id: 'cafe', label: 'café' },
  { id: 'treino', label: 'treino' },
  { id: 'alcool', label: 'álcool' },
  { id: 'estresse', label: 'estresse' },
];

const { sleepData } = getIntegrations();
const fmtRating = (n: number) => n.toFixed(1).replace('.', ',');

export default function Acompanhamento({ profile, logs, patchProfile, setLogs }: Props) {
  const now = new Date();
  const [date, setDate] = useState(() => toDateInput(now));
  const [sleepAt, setSleepAt] = useState('23:00');
  const [wakeAt, setWakeAt] = useState(profile.wakeTime ?? '07:00');
  const [rating, setRating] = useState('');
  const [message, setMessage] = useState('');

  const debt = sleepDebt(logs, profile, now);
  const regularity = regularityScore(logs);
  const avg = averageSleep(logs, now);
  const hasSamples = logs.some((l) => l.sample);
  const suggestion = suggestCycleLength(logs, profile);
  const showSuggestion = suggestion !== null && suggestion !== profile.cycleMin && suggestion !== profile.dismissedCycle;
  const comparisons = TAGS.map((t) => ({ ...t, cmp: tagComparison(logs, t.id) })).filter((t) => t.cmp);
  const sorted = [...logs].sort((a, b) => Date.parse(b.end) - Date.parse(a.end));

  const update = (id: string, patch: Partial<SleepLog>) =>
    setLogs((all) => all.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  function addNight() {
    const night = nightFromTimes(date, sleepAt, wakeAt);
    if (!night) {
      setMessage('Confira a data e os horários (no máximo 18 h de sono).');
      return;
    }
    const log: SleepLog = {
      id: newId(),
      profileId: profile.id,
      start: night.start.toISOString(),
      end: night.end.toISOString(),
      rating: rating ? Number(rating) : undefined,
    };
    setLogs((all) => [...all, log]);
    setRating('');
    setMessage('Noite registrada.');
  }

  async function importNights() {
    const sessions = await sleepData.getSleepSessions(new Date(now.getTime() - 14 * 86_400_000), now);
    const existing = new Set(logs.map((l) => l.start));
    const added: SleepLog[] = sessions
      .filter((s) => !existing.has(s.start.toISOString()))
      .map((s) => ({
        id: newId(),
        profileId: profile.id,
        start: s.start.toISOString(),
        end: s.end.toISOString(),
        sample: sleepData.isMock || undefined,
      }));
    setLogs((all) => [...all, ...added]);
    setMessage(added.length ? `${added.length} noites importadas.` : 'Nenhuma noite nova para importar.');
  }

  return (
    <section aria-labelledby="acomp-title">
      <h1 id="acomp-title">Acompanhamento</h1>

      {needsProfessionalHint(logs, profile, now) && (
        <div className="note">
          Seus registros mostram várias noites curtas ou ruins nas últimas duas semanas. Se isso continuar, pode valer
          a pena conversar com um profissional de saúde.
        </div>
      )}

      <div className="stats">
        <div className="stat">
          <span className="muted small">Dívida de sono (7 dias)</span>
          <strong>{logs.length ? fmtDuration(debt) : '—'}</strong>
        </div>
        <div className="stat">
          <span className="muted small">Regularidade</span>
          <strong>{regularity ?? '—'}</strong>
          {regularity !== null && <span className="muted small">de 100</span>}
        </div>
        <div className="stat">
          <span className="muted small">Média por noite</span>
          <strong>{avg ? fmtDuration(avg) : '—'}</strong>
        </div>
      </div>
      {hasSamples && <span className="mock-badge">inclui dados de exemplo</span>}
      <p className="muted small">
        Dormir o suficiente e em horários regulares pesa mais na saúde do que acertar o fim do ciclo.
      </p>

      {showSuggestion && (
        <div className="card">
          <p>
            Suas noites mais bem avaliadas combinam com ciclos de <strong>{suggestion} min</strong> (hoje:{' '}
            {profile.cycleMin} min). Quer usar {suggestion} min?
          </p>
          <div className="row">
            <button onClick={() => patchProfile({ cycleMin: suggestion! })}>Usar {suggestion} min</button>
            <button className="secondary" onClick={() => patchProfile({ dismissedCycle: suggestion! })}>
              Não, obrigado
            </button>
          </div>
        </div>
      )}

      {comparisons.length > 0 && (
        <div className="card">
          {comparisons.map(({ id, label, cmp }) => (
            <p key={id}>
              Nas noites com <strong>{label}</strong>, sua nota média foi {fmtRating(cmp!.withAvg)}; sem, foi{' '}
              {fmtRating(cmp!.withoutAvg)}.
            </p>
          ))}
          <p className="muted small">Isso mostra uma relação nos seus registros, não prova que uma coisa causa a outra.</p>
        </div>
      )}

      <h2>Registrar noite</h2>
      <div className="row">
        <label className="field">
          Acordou em
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="field">
          Nota
          <select value={rating} onChange={(e) => setRating(e.target.value)}>
            <option value="">Sem nota</option>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="row">
        <label className="field">
          Adormeceu às
          <input type="time" value={sleepAt} onChange={(e) => setSleepAt(e.target.value)} />
        </label>
        <label className="field">
          Acordou às
          <input type="time" value={wakeAt} onChange={(e) => setWakeAt(e.target.value)} />
        </label>
      </div>
      <div className="row">
        <button onClick={addNight}>Registrar</button>
        <button className="secondary" onClick={importNights}>
          {sleepData.isMock ? 'Importar noites de exemplo' : 'Importar do relógio'}
        </button>
      </div>
      <p role="status" className="muted small">
        {message}
      </p>

      <h2>Noites</h2>
      {sorted.length === 0 && <p className="muted">Nenhuma noite registrada ainda.</p>}
      <ul className="nights">
        {sorted.map((l) => {
          const start = new Date(l.start);
          const end = new Date(l.end);
          return (
            <li key={l.id} className="card">
              <p>
                <strong>{fmtDate(end)}</strong> · {fmtTime(start)} → {fmtTime(end)} · {fmtDuration(Math.max(0, sleepMinutes(l)))}{' '}
                {l.sample && <span className="mock-badge">dados de exemplo</span>}
              </p>
              <div className="row tags">
                <label className="inline">
                  Nota
                  <select
                    value={l.rating ?? ''}
                    onChange={(e) => update(l.id, { rating: e.target.value ? Number(e.target.value) : undefined })}
                  >
                    <option value="">—</option>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
                {TAGS.map((t) => {
                  const on = l.tags?.includes(t.id) ?? false;
                  return (
                    <button
                      key={t.id}
                      className="chip"
                      aria-pressed={on}
                      onClick={() =>
                        update(l.id, { tags: on ? l.tags!.filter((x) => x !== t.id) : [...(l.tags ?? []), t.id] })
                      }
                    >
                      {t.label}
                    </button>
                  );
                })}
                <button
                  className="chip danger"
                  aria-label={`Apagar a noite de ${fmtDate(end)}`}
                  onClick={() => confirm('Apagar este registro?') && setLogs((all) => all.filter((x) => x.id !== l.id))}
                >
                  Apagar
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {hasSamples && (
        <button
          className="secondary"
          onClick={() => setLogs((all) => all.filter((l) => !(l.sample && l.profileId === profile.id)))}
        >
          Remover noites de exemplo
        </button>
      )}
    </section>
  );
}
