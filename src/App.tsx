import { useEffect, useState } from 'react';
import BedtimeWidgetCard from './components/BedtimeWidgetCard';
import { caffeineCutoff, getNextBedtime, planFromSchedule, type SleepLog } from './core/cycles';
import { newId, type Profile } from './core/profiles';
import { fmtTime } from './format';
import { getIntegrations } from './integrations';
import Acompanhamento from './screens/Acompanhamento';
import Acordar from './screens/Acordar';
import Ajustes from './screens/Ajustes';
import AntesDeDormir from './screens/AntesDeDormir';
import Especiais from './screens/Especiais';
import Familia from './screens/Familia';
import Calculadora from './screens/Calculadora';
import Onboarding from './screens/Onboarding';
import { clearState, defaultState, loadState, saveState, type AppState, type Settings } from './storage';
import { useNow } from './useNow';

const TABS = [
  { id: 'calc', label: 'Calcular' },
  { id: 'dormir', label: 'Dormir' },
  { id: 'acordar', label: 'Acordar' },
  { id: 'historico', label: 'Histórico' },
  { id: 'mais', label: 'Mais' },
] as const;
const MORE = [
  { id: 'familia', label: 'Família' },
  { id: 'especiais', label: 'Situações especiais' },
  { id: 'ajustes', label: 'Ajustes' },
] as const;
type Tab = (typeof TABS)[number]['id'] | (typeof MORE)[number]['id'];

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
  const now = useNow(60_000);
  const plan = activePlan(state, now);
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
  }, [plan?.bedtime, profile.name, settings.reminderOn, settings.reminderLeadMin, settings.caffeineReminder, settings.caffeineHours]);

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
        {state.profiles.length > 1 && (
          <label className="inline profile-switch">
            Perfil
            <select
              aria-label="Perfil ativo"
              value={profile.id}
              onChange={(e) => setState((s) => ({ ...s, activeProfileId: e.target.value }))}
            >
              {state.profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {tab === 'mais' && (
          <nav aria-label="Mais opções" className="more">
            {MORE.map((m) => (
              <button key={m.id} className="secondary" onClick={() => setTab(m.id)}>
                {m.label}
              </button>
            ))}
          </nav>
        )}
        {tab === 'familia' && (
          <Familia
            profiles={state.profiles}
            activeProfileId={profile.id}
            onSwitch={(id) => setState((s) => ({ ...s, activeProfileId: id }))}
            onAdd={(p) => setState((s) => ({ ...s, profiles: [...s.profiles, p], activeProfileId: p.id }))}
            onRemove={(id) =>
              setState((s) => {
                const profiles = s.profiles.filter((p) => p.id !== id);
                const { [id]: _removed, ...plans } = s.plans;
                return {
                  ...s,
                  profiles,
                  plans,
                  logs: s.logs.filter((l) => l.profileId !== id),
                  activeProfileId: s.activeProfileId === id ? profiles[0].id : s.activeProfileId,
                };
              })
            }
            onEdit={() => setTab('ajustes')}
          />
        )}
        {tab === 'especiais' && <Especiais profile={profile} patchProfile={patchProfile} />}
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
          <button
            key={t.id}
            aria-current={tab === t.id || (t.id === 'mais' && MORE.some((m) => m.id === tab)) ? 'page' : undefined}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>
    </>
  );
}

/** Plano da noite: o escolhido na calculadora vale enquanto o despertador dele não passou; senão, o da agenda. */
function activePlan(state: AppState, now: Date) {
  const profile = state.profiles.find((p) => p.id === state.activeProfileId)!;
  const manual = state.plans[profile.id];
  if (manual && Date.parse(manual.wake) > now.getTime()) return manual;
  return planFromSchedule(profile.schedule, profile, now) ?? manual;
}

/** Rota /widget: versão compacta, modelo do futuro widget nativo. */
export function WidgetPage() {
  const now = useNow();
  const state = loadState();
  document.documentElement.dataset.theme = state.settings.theme;
  return (
    <main className="widget-page">
      <BedtimeWidgetCard plan={activePlan(state, now)} now={now} compact />
    </main>
  );
}
