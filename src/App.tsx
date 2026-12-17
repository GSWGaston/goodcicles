import { useEffect, useState } from 'react';
import BedtimeWidgetCard from './components/BedtimeWidgetCard';
import { caffeineCutoff, getNextBedtime, type SleepLog } from './core/cycles';
import { newId, type Profile } from './core/profiles';
import { fmtTime } from './format';
import { getIntegrations } from './integrations';
import Acompanhamento from './screens/Acompanhamento';
import Acordar from './screens/Acordar';
import Ajustes from './screens/Ajustes';
import AntesDeDormir from './screens/AntesDeDormir';
import Calculadora from './screens/Calculadora';
import Onboarding from './screens/Onboarding';
import { clearState, defaultState, loadState, saveState, type AppState, type Settings } from './storage';
import { useNow } from './useNow';

const TABS = [
  { id: 'calc', label: 'Calcular' },
  { id: 'dormir', label: 'Dormir' },
  { id: 'acordar', label: 'Acordar' },
  { id: 'historico', label: 'Histórico' },
  { id: 'ajustes', label: 'Ajustes' },
] as const;
type Tab = (typeof TABS)[number]['id'];

const { alarms, widget } = getIntegrations();

export default function App() {
  const [state, setState] = useState<AppState>(loadState);
  const [saved, setSaved] = useState(true);
  const [tab, setTab] = useState<Tab>('calc');
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => setSaved(saveState(state)), [state]);
  useEffect(() => {
    document.documentElement.dataset.theme = state.settings.theme;
  }, [state.settings.theme]);

  const profile = state.profiles.find((p) => p.id === state.activeProfileId)!;
  const plan = state.plans[profile.id];
  const { settings } = state;

  // Lembretes de deitar e de cafeína para o próximo horário do plano, e dados do widget.
  // shortcut: depois que um lembrete dispara, o da noite seguinte só é agendado quando o app reabre ou o plano muda.
  useEffect(() => {
    const next = getNextBedtime(plan, new Date());
    widget.publish(next ? { bedtime: next.bedtime, profileName: profile.name } : null);
    if (!next) return;
    if (settings.reminderOn) {
      alarms.schedule(
        {
          id: 'bedtime',
          at: new Date(next.bedtime.getTime() - settings.reminderLeadMin * 60_000),
          title: 'Hora de ir para a cama',
          body: `Deite às ${fmtTime(next.bedtime)}.`,
        },
        () => setToast(`Hora de ir para a cama: deite às ${fmtTime(next.bedtime)}.`),
      );
    }
    if (settings.caffeineReminder) {
      alarms.schedule(
        { id: 'caffeine', at: caffeineCutoff(next.bedtime, settings.caffeineHours), title: 'Último café', body: 'A partir de agora, evite cafeína.' },
        () => setToast('Último café: a partir de agora, evite cafeína.'),
      );
    }
    return () => {
      alarms.cancel('bedtime');
      alarms.cancel('caffeine');
    };
  }, [plan, profile.name, settings.reminderOn, settings.reminderLeadMin, settings.caffeineReminder, settings.caffeineHours]);

  const patchProfile = (patch: Partial<Profile>) =>
    setState((s) => ({
      ...s,
      profiles: s.profiles.map((p) => (p.id === s.activeProfileId ? { ...p, ...patch } : p)),
    }));
  const setLogs = (fn: (all: SleepLog[]) => SleepLog[]) => setState((s) => ({ ...s, logs: fn(s.logs) }));
  const patchSettings = (patch: Partial<Settings>) => setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }));

  const banners = (
    <>
      {!saved && (
        <p role="alert" className="alert">
          Não foi possível salvar neste aparelho (modo privado ou armazenamento cheio). Suas mudanças podem se perder.
        </p>
      )}
      {toast && (
        <div role="alert" className="toast">
          <span>{toast}</span>
          <button className="secondary" onClick={() => setToast(null)}>
            OK
          </button>
        </div>
      )}
    </>
  );

  if (!state.onboarded) {
    return (
      <>
        {banners}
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
        {banners}
        {tab === 'calc' && (
          <Calculadora
            key={profile.id}
            profile={profile}
            plan={plan}
            caffeineHours={settings.caffeineHours}
            onPlan={(p) => setState((s) => ({ ...s, plans: { ...s.plans, [s.activeProfileId]: p } }))}
          />
        )}
        {tab === 'dormir' && <AntesDeDormir plan={plan} settings={settings} patchSettings={patchSettings} />}
        {tab === 'acordar' && (
          <Acordar
            key={profile.id}
            plan={plan}
            profile={profile}
            settings={settings}
            onRate={({ start, end, rating }) =>
              setLogs((all) => [
                ...all,
                { id: newId(), profileId: profile.id, start: start.toISOString(), end: end.toISOString(), rating },
              ])
            }
          />
        )}
        {tab === 'historico' && (
          <Acompanhamento
            profile={profile}
            logs={state.logs.filter((l) => l.profileId === profile.id)}
            patchProfile={patchProfile}
            setLogs={setLogs}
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

/** Rota /widget: versão compacta, modelo do futuro widget nativo. */
export function WidgetPage() {
  const now = useNow();
  const state = loadState();
  document.documentElement.dataset.theme = state.settings.theme;
  return (
    <main className="widget-page">
      <BedtimeWidgetCard plan={state.plans[state.activeProfileId]} now={now} compact />
    </main>
  );
}
