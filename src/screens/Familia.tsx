import { useState } from 'react';
import { SLEEP_HOURS_BY_AGE, newProfile, type AgeGroup, type Profile } from '../core/profiles';

interface Props {
  profiles: Profile[];
  activeProfileId: string;
  onSwitch: (id: string) => void;
  onAdd: (profile: Profile) => void;
  onRemove: (id: string) => void;
  onEdit: () => void; // abre os Ajustes do perfil ativo
}

export default function Familia({ profiles, activeProfileId, onSwitch, onAdd, onRemove, onEdit }: Props) {
  const [name, setName] = useState('');
  const [ageGroup, setAgeGroup] = useState<AgeGroup>('6-12');

  return (
    <section aria-labelledby="familia-title">
      <h1 id="familia-title">Família</h1>
      <p className="muted small">
        Cada perfil tem sua faixa de horas recomendadas, ciclo e tempo para pegar no sono. Perfis de crianças e
        adolescentes são usados por um adulto neste aparelho: não existe conta própria para eles.
      </p>

      <ul className="nights">
        {profiles.map((p) => {
          const range = SLEEP_HOURS_BY_AGE[p.ageGroup];
          const active = p.id === activeProfileId;
          return (
            <li key={p.id} className="card">
              <p>
                <strong>{p.name}</strong> {active && <span className="badge">ativo</span>}
              </p>
              <p className="muted small">
                {range.label} · {range.min} a {range.max} h por dia · ciclo de {p.cycleMin} min · {p.latencyMin} min
                para pegar no sono
              </p>
              <div className="row">
                {active ? (
                  <button className="secondary" onClick={onEdit}>
                    Editar
                  </button>
                ) : (
                  <button className="secondary" onClick={() => onSwitch(p.id)}>
                    Usar este perfil
                  </button>
                )}
                {profiles.length > 1 && (
                  <button
                    className="chip danger"
                    onClick={() =>
                      confirm(`Remover o perfil "${p.name}" e todas as noites registradas dele?`) && onRemove(p.id)
                    }
                  >
                    Remover
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <h2>Adicionar perfil</h2>
      <label className="field">
        Nome
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Júlia" />
      </label>
      <label className="field">
        Faixa etária
        <select value={ageGroup} onChange={(e) => setAgeGroup(e.target.value as AgeGroup)}>
          {Object.entries(SLEEP_HOURS_BY_AGE).map(([id, r]) => (
            <option key={id} value={id}>
              {r.label} ({r.min} a {r.max} h)
            </option>
          ))}
        </select>
      </label>
      <button
        disabled={!name.trim()}
        onClick={() => {
          onAdd(newProfile(name.trim(), ageGroup));
          setName('');
        }}
      >
        Adicionar
      </button>
    </section>
  );
}
