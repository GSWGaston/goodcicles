import {
  CHRONOTYPE_LABEL,
  CYCLE_LIMITS,
  LATENCY_LIMITS,
  SLEEP_HOURS_BY_AGE,
  type AgeGroup,
  type Chronotype,
  type Profile,
} from '../core/profiles';
import type { AppState, Settings } from '../storage';

interface Props {
  state: AppState;
  profile: Profile;
  patchProfile: (patch: Partial<Profile>) => void;
  patchSettings: (patch: Partial<Settings>) => void;
  onErase: () => void;
}

export default function Ajustes({ state, profile, patchProfile, patchSettings, onErase }: Props) {
  const { settings } = state;

  function exportData() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'ciclos-dados.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000); // revogar na hora cancela o download em alguns navegadores
  }

  return (
    <section aria-labelledby="ajustes-title">
      <h1 id="ajustes-title">Ajustes</h1>

      <h2>Perfil</h2>
      <label className="field">
        Nome
        <input value={profile.name} onChange={(e) => patchProfile({ name: e.target.value })} />
      </label>
      <label className="field">
        Faixa etária
        <select value={profile.ageGroup} onChange={(e) => patchProfile({ ageGroup: e.target.value as AgeGroup })}>
          {Object.entries(SLEEP_HOURS_BY_AGE).map(([id, r]) => (
            <option key={id} value={id}>
              {r.label} ({r.min} a {r.max} h)
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        Horário habitual de acordar
        <input type="time" value={profile.wakeTime ?? ''} onChange={(e) => patchProfile({ wakeTime: e.target.value || undefined })} />
      </label>
      <label className="field">
        Cronotipo
        <select
          value={profile.chronotype ?? ''}
          onChange={(e) => patchProfile({ chronotype: (e.target.value || undefined) as Chronotype | undefined })}
        >
          <option value="">Não informado</option>
          {Object.entries(CHRONOTYPE_LABEL).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span>
          Duração do ciclo: <strong>{profile.cycleMin} min</strong>
        </span>
        <input
          type="range"
          min={CYCLE_LIMITS.min}
          max={CYCLE_LIMITS.max}
          step={5}
          value={profile.cycleMin}
          onChange={(e) => patchProfile({ cycleMin: Number(e.target.value) })}
        />
        <span className="muted small">
          A maioria das pessoas tem ciclos de cerca de 90 min, mas varia de 70 a 110. Ajuste se costuma acordar
          cansado mesmo dormindo o suficiente.
        </span>
      </label>
      <label className="field">
        <span>
          Tempo para pegar no sono: <strong>{profile.latencyMin} min</strong>
        </span>
        <input
          type="range"
          min={LATENCY_LIMITS.min}
          max={LATENCY_LIMITS.max}
          step={5}
          value={profile.latencyMin}
          onChange={(e) => patchProfile({ latencyMin: Number(e.target.value) })}
        />
        <span className="muted small">Quanto tempo você costuma levar entre deitar e adormecer.</span>
      </label>

      <h2>Lembretes e despertador</h2>
      <label className="field">
        <span>
          Lembrete de deitar: <strong>{settings.reminderLeadMin} min</strong> antes
        </span>
        <input
          type="range"
          min={0}
          max={120}
          step={5}
          value={settings.reminderLeadMin}
          onChange={(e) => patchSettings({ reminderLeadMin: Number(e.target.value) })}
        />
      </label>
      <label className="field">
        <span>
          Janela inteligente do despertador: <strong>{settings.alarmWindowMin} min</strong>
        </span>
        <input
          type="range"
          min={10}
          max={60}
          step={5}
          value={settings.alarmWindowMin}
          onChange={(e) => patchSettings({ alarmWindowMin: Number(e.target.value) })}
        />
      </label>

      <h2>Geral</h2>
      <label className="field">
        <span>
          Cafeína até <strong>{settings.caffeineHours} h</strong> antes de deitar
        </span>
        <input
          type="range"
          min={4}
          max={12}
          value={settings.caffeineHours}
          onChange={(e) => patchSettings({ caffeineHours: Number(e.target.value) })}
        />
      </label>
      <div className="segmented" role="group" aria-label="Tema">
        <button aria-pressed={settings.theme === 'dark'} onClick={() => patchSettings({ theme: 'dark' })}>
          Escuro
        </button>
        <button aria-pressed={settings.theme === 'light'} onClick={() => patchSettings({ theme: 'light' })}>
          Claro
        </button>
      </div>

      <h2>Dados</h2>
      <p className="muted small">Tudo fica só neste aparelho. Nada é enviado para servidores.</p>
      <div className="row">
        <button className="secondary" onClick={exportData}>
          Exportar (JSON)
        </button>
        <button
          className="danger"
          onClick={() => confirm('Apagar todos os dados deste aparelho? Não dá para desfazer.') && onErase()}
        >
          Apagar tudo
        </button>
      </div>

      <h2>Sobre o sono</h2>
      <div className="card small">
        <p>
          Dormimos em ciclos de cerca de 90 minutos (de 70 a 110, conforme a pessoa). Acordar no fim de um ciclo pode
          ajudar a se sentir menos grogue, mas esse efeito é modesto.
        </p>
        <p>
          O que mais pesa na saúde é dormir o total de horas que você precisa e manter horários regulares, inclusive
          nos fins de semana.
        </p>
        <p>
          Este app não é uma ferramenta médica e não faz diagnósticos. Se você dorme mal com frequência, converse com
          um profissional de saúde.
        </p>
      </div>
    </section>
  );
}
