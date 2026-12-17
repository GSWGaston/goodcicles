import { useState } from 'react';
import { CHRONOTYPE_LABEL, CHRONOTYPE_QUIZ, LATENCY_LIMITS, chronotypeFromAnswers, type Profile } from '../core/profiles';

interface Props {
  profile: Profile;
  onDone: (patch: Partial<Profile>) => void;
}

export default function Onboarding({ profile, onDone }: Props) {
  const [name, setName] = useState(profile.name);
  const [wakeTime, setWakeTime] = useState(profile.wakeTime ?? '');
  const [latency, setLatency] = useState(profile.latencyMin);
  const [answers, setAnswers] = useState<(number | undefined)[]>([]);

  const chronotype = chronotypeFromAnswers(answers.filter((a) => a !== undefined));

  return (
    <main>
      <h1>Bem-vindo ao Ciclos</h1>
      <p className="muted">Algumas perguntas para ajustar os cálculos. Tudo é opcional e pode ser mudado depois nos Ajustes.</p>

      <label className="field">
        Nome do perfil
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="field">
        Horário habitual de acordar
        <input type="time" value={wakeTime} onChange={(e) => setWakeTime(e.target.value)} />
      </label>
      <label className="field">
        <span>
          Tempo para pegar no sono: <strong>{latency} min</strong>
        </span>
        <input
          type="range"
          min={LATENCY_LIMITS.min}
          max={LATENCY_LIMITS.max}
          step={5}
          value={latency}
          onChange={(e) => setLatency(Number(e.target.value))}
        />
      </label>

      <h2>Você é mais da manhã ou da noite?</h2>
      {CHRONOTYPE_QUIZ.map((item, qi) => (
        <fieldset key={qi}>
          <legend>{item.q}</legend>
          {item.a.map((label, ai) => (
            <label key={ai} className="choice">
              <input
                type="radio"
                name={`q${qi}`}
                checked={answers[qi] === ai}
                onChange={() => setAnswers((prev) => Object.assign([...prev], { [qi]: ai }))}
              />
              {label}
            </label>
          ))}
        </fieldset>
      ))}
      {chronotype && (
        <p>
          Seu cronotipo parece: <strong>{CHRONOTYPE_LABEL[chronotype]}</strong>
        </p>
      )}

      <div className="row">
        <button
          onClick={() => onDone({ name: name.trim() || profile.name, wakeTime: wakeTime || undefined, latencyMin: latency, chronotype })}
        >
          Começar
        </button>
        <button className="secondary" onClick={() => onDone({})}>
          Pular
        </button>
      </div>
    </main>
  );
}
