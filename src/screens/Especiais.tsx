import { useState } from 'react';
import { jetLagPlan, planFromSchedule } from '../core/cycles';
import type { Profile, Schedule } from '../core/profiles';
import { fmtDate, fmtTime, toDateInput } from '../format';

interface Props {
  profile: Profile;
  patchProfile: (patch: Partial<Profile>) => void;
}

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
// shortcut: só fusos inteiros (sem Índia +5:30, Nepal etc.); trocar por lista IANA se aparecer demanda.
const OFFSETS = Array.from({ length: 27 }, (_, i) => i - 12);
const pad = (n: number) => String(n).padStart(2, '0');

/** Horário e data de um instante num fuso dado em horas em relação ao UTC. */
function atOffset(d: Date, offsetH: number) {
  const t = new Date(d.getTime() + offsetH * 3_600_000);
  return { time: `${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}`, date: `${pad(t.getUTCDate())}/${pad(t.getUTCMonth() + 1)}` };
}

export default function Especiais({ profile, patchProfile }: Props) {
  const schedule: Schedule = profile.schedule ?? { weekly: Array(7).fill(''), exceptions: [] };
  const setSchedule = (s: Schedule) => patchProfile({ schedule: s });
  const next = planFromSchedule(profile.schedule, profile, new Date());

  const [exDate, setExDate] = useState(() => toDateInput(new Date()));
  const [exTime, setExTime] = useState('');

  const localOffset = -new Date().getTimezoneOffset() / 60;
  const [from, setFrom] = useState(Number.isInteger(localOffset) ? localOffset : -3);
  const [to, setTo] = useState(1);
  const [tripDate, setTripDate] = useState(() => toDateInput(new Date()));
  const [usual, setUsual] = useState('23:00');
  const [step, setStep] = useState(60);

  const [y, m, d] = tripDate.split('-').map(Number);
  const [hh, mm] = usual.split(':').map(Number);
  const usualAbs = new Date(Date.UTC(y, m - 1, d, hh, mm) - from * 3_600_000);
  const trip = Number.isNaN(usualAbs.getTime()) ? [] : jetLagPlan(from, to, usualAbs, step);

  return (
    <section aria-labelledby="especiais-title">
      <h1 id="especiais-title">Situações especiais</h1>

      <h2>Turnos variáveis</h2>
      <p className="muted small">
        Horário de acordar de {profile.name} em cada dia (vazio = sem despertador). Com a agenda, o plano da noite vem
        dela, a menos que você escolha outro na calculadora para a próxima noite.
      </p>
      {WEEK_ORDER.map((i) => (
        <label key={i} className="field inline-field">
          <span>{WEEKDAYS[i]}</span>
          <input
            type="time"
            value={schedule.weekly[i]}
            onChange={(e) => setSchedule({ ...schedule, weekly: schedule.weekly.map((t, j) => (j === i ? e.target.value : t)) })}
          />
        </label>
      ))}

      <h3>Exceções</h3>
      <ul className="plain">
        {[...schedule.exceptions]
          .sort((a, b) => a.date.localeCompare(b.date))
          .map((ex) => (
            <li key={ex.date} className="row">
              <span className="grow">
                {fmtDate(new Date(ex.date + 'T12:00'))}: {ex.time ? `acordar às ${ex.time}` : 'folga'}
              </span>
              <button
                className="chip danger"
                aria-label={`Remover exceção de ${ex.date}`}
                onClick={() => setSchedule({ ...schedule, exceptions: schedule.exceptions.filter((e) => e.date !== ex.date) })}
              >
                ×
              </button>
            </li>
          ))}
      </ul>
      <div className="row">
        <label className="field">
          Data
          <input type="date" value={exDate} onChange={(e) => setExDate(e.target.value)} />
        </label>
        <label className="field">
          Acordar às (vazio = folga)
          <input type="time" value={exTime} onChange={(e) => setExTime(e.target.value)} />
        </label>
      </div>
      <button
        className="secondary"
        disabled={!exDate}
        onClick={() =>
          setSchedule({
            ...schedule,
            exceptions: [...schedule.exceptions.filter((e) => e.date !== exDate), { date: exDate, time: exTime }],
          })
        }
      >
        Adicionar exceção
      </button>

      {next ? (
        <div className="card">
          Pela agenda: deitar <strong>{fmtDate(new Date(next.bedtime))} às {fmtTime(new Date(next.bedtime))}</strong>,
          acordar às <strong>{fmtTime(new Date(next.wake))}</strong>.
        </div>
      ) : (
        <p className="muted small">Sem agenda definida para os próximos dias.</p>
      )}
      {profile.schedule && (
        <button className="chip danger" onClick={() => patchProfile({ schedule: undefined })}>
          Apagar agenda
        </button>
      )}

      <h2>Viagem e fuso horário</h2>
      <p className="muted small">
        Ajuste aos poucos, de preferência começando alguns dias antes da viagem. Indo para o leste, deite mais cedo;
        para o oeste, mais tarde. Luz da manhã no destino ajuda.
      </p>
      <div className="row">
        <label className="field">
          Fuso de origem
          <select value={from} onChange={(e) => setFrom(Number(e.target.value))}>
            {OFFSETS.map((o) => (
              <option key={o} value={o}>
                UTC{o >= 0 ? '+' : '−'}
                {Math.abs(o)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Fuso de destino
          <select value={to} onChange={(e) => setTo(Number(e.target.value))}>
            {OFFSETS.map((o) => (
              <option key={o} value={o}>
                UTC{o >= 0 ? '+' : '−'}
                {Math.abs(o)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="row">
        <label className="field">
          Começar na noite de
          <input type="date" value={tripDate} onChange={(e) => setTripDate(e.target.value)} />
        </label>
        <label className="field">
          Costuma deitar às
          <input type="time" value={usual} onChange={(e) => setUsual(e.target.value)} />
        </label>
      </div>
      <label className="field">
        Passo por dia
        <select value={step} onChange={(e) => setStep(Number(e.target.value))}>
          <option value={30}>30 min</option>
          <option value={60}>1 h</option>
          <option value={90}>1 h 30 min</option>
        </select>
      </label>

      {trip.length === 0 ? (
        <p className="muted">Mesmo fuso: nada a ajustar.</p>
      ) : (
        <table className="trip">
          <caption className="sr-only">Plano gradual de horário de deitar</caption>
          <thead>
            <tr>
              <th scope="col">Noite</th>
              <th scope="col">Deitar (origem)</th>
              <th scope="col">No destino</th>
            </tr>
          </thead>
          <tbody>
            {trip.map((day) => {
              const o = atOffset(day.bedtime, from);
              return (
                <tr key={day.day}>
                  <td>
                    {day.day}. {o.date}
                  </td>
                  <td>{o.time}</td>
                  <td>{atOffset(day.bedtime, to).time}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
