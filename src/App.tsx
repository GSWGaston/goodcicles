import { useEffect, useState } from 'react';
import type { Profile } from './core/profiles';
import Ajustes from './screens/Ajustes';
import Calculadora from './screens/Calculadora';
import Onboarding from './screens/Onboarding';
import { clearState, defaultState, loadState, saveState, type AppState, type Settings } from './storage';

const TABS = [
  { id: 'calc', label: 'Calcular' },
  { id: 'ajustes', label: 'Ajustes' },
] as const;
type Tab = (typeof TABS)[number]['id'];

export default function App() {
  const [state, setState] = useState<AppState>(loadState);
  const [saved, setSaved] = useState(true);
  const [tab, setTab] = useState<Tab>('calc');

  useEffect(() => setSaved(saveState(state)), [state]);
  useEffect(() => {
    document.documentElement.dataset.theme = state.settings.theme;
  }, [state.settings.theme]);

  const profile = state.profiles.find((p) => p.id === state.activeProfileId)!;

  const patchProfile = (patch: Partial<Profile>) =>
    setState((s) => ({
      ...s,
      profiles: s.profiles.map((p) => (p.id === s.activeProfileId ? { ...p, ...patch } : p)),
    }));
  const patchSettings = (patch: Partial<Settings>) => setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }));

  const warning = !saved && (
    <p role="alert" className="alert">
      Não foi possível salvar neste aparelho (modo privado ou armazenamento cheio). Suas mudanças podem se perder.
    </p>
  );

  if (!state.onboarded) {
    return (
      <>
        {warning}
        <Onboarding
          profile={profile}
          onDone={(patch) => {
            patchProfile(patch);
            setState((s) => ({ ...s, onboarded: true }));
          }}
        />
      </>
    );
  }

  return (
    <>
      <main>
        {warning}
        {tab === 'calc' && (
          <Calculadora
            key={profile.id}
            profile={profile}
            plan={state.plans[profile.id]}
            caffeineHours={state.settings.caffeineHours}
            onPlan={(plan) => setState((s) => ({ ...s, plans: { ...s.plans, [s.activeProfileId]: plan } }))}
          />
        )}
        {tab === 'ajustes' && (
          <Ajustes
            state={state}
            profile={profile}
            patchProfile={patchProfile}
            patchSettings={patchSettings}
            onErase={() => {
              clearState();
              setState(defaultState());
              setTab('calc');
            }}
          />
        )}
      </main>
      <nav className="tabs" aria-label="Seções">
        {TABS.map((t) => (
          <button key={t.id} aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>
    </>
  );
}
