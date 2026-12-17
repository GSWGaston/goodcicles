import { useEffect, useRef, useState } from 'react';
import { nextOccurrence, smartAlarmPhase, type Plan } from '../core/cycles';
import type { Chronotype, Profile } from '../core/profiles';
import { fmtTime } from '../format';
import { getIntegrations, type SleepState } from '../integrations';
import type { Settings } from '../storage';
import { useNow } from '../useNow';

interface Props {
  plan: Plan | undefined;
  profile: Profile;
  settings: Settings;
  /** Registra a noite: start = quando adormeceu, end = quando acordou. */
  onRate: (log: { start: Date; end: Date; rating: number }) => void;
}

interface Armed {
  target: number;
  windowMs: number;
  armedAt: number;
  demo: boolean;
}

const { alarms, sleepState } = getIntegrations();

const RATINGS = ['muito cansado', 'cansado', 'normal', 'bem', 'muito bem'];
const SUN_TIP =
  'Abra a cortina ou saia ao ar livre por 10 a 15 minutos logo cedo: a luz da manhã ajuda a acertar o relógio biológico.';
const SUN_TIP_EXTRA: Record<Chronotype, string> = {
  matutino: 'Se quiser dormir um pouco mais tarde, aproveite também a luz do fim da tarde.',
  intermediario: '',
  noturno: 'Para quem tende a dormir tarde, a luz cedo ajuda a adiantar o sono.',
};

export default function Acordar({ plan, profile, settings, onRate }: Props) {
  const [targetStr, setTargetStr] = useState(
    plan ? fmtTime(new Date(plan.wake)) : (profile.wakeTime ?? '07:00'),
  );
  const [stage, setStage] = useState<'idle' | 'armed' | 'ringing' | 'rate' | 'done'>('idle');
  const [armed, setArmed] = useState<Armed | null>(null);
  const [state, setState] = useState<SleepState | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const stopTone = useRef<(() => void) | null>(null);
  const wakeLock = useRef<WakeLockSentinel | null>(null);
  const now = useNow(1000);

  function ring() {
    if (stopTone.current) return; // já tocando (o agendador e a janela podem disparar juntos)
    alarms.cancel('wake');
    stopTone.current = audio.current ? startTone(audio.current) : () => {};
    setStage('ringing');
  }

  async function arm(demo: boolean) {
    const target = demo ? Date.now() + 90_000 : nextOccurrence(targetStr, new Date())?.getTime();
    if (!target) return;
    // O áudio precisa ser liberado por um toque do usuário; criamos aqui para poder tocar depois.
    audio.current ??= new AudioContext();
    void audio.current.resume();
    setArmed({ target, windowMs: demo ? 60_000 : settings.alarmWindowMin * 60_000, armedAt: Date.now(), demo });
    setStage('armed');
    alarms.schedule({ id: 'wake', at: new Date(target), title: 'Hora de acordar', body: 'Bom dia!' }, ring);
    try {
      wakeLock.current = (await navigator.wakeLock?.request('screen')) ?? null;
    } catch {
      // sem suporte ou negado: o aviso "mantenha o app aberto" já cobre
    }
  }

  function stopAll(next: typeof stage) {
    alarms.cancel('wake');
    stopTone.current?.();
    stopTone.current = null;
    void wakeLock.current?.release();
    wakeLock.current = null;
    setState(null);
    setStage(next);
  }

  useEffect(() => {
    if (stage !== 'armed' || !armed) return;
    return sleepState.subscribe(setState, armed.demo);
  }, [stage, armed]);

  useEffect(() => {
    if (stage !== 'armed' || !armed) return;
    const phase = smartAlarmPhase(now, new Date(armed.target), armed.windowMs / 60_000);
    if (phase === 'ring' || (phase === 'window' && state === 'light')) ring();
  }, [now, state]);

  // Ao sair da tela (ex.: apagar dados), não deixar alarme ou som órfãos.
  useEffect(
    () => () => {
      alarms.cancel('wake');
      stopTone.current?.();
      void wakeLock.current?.release();
    },
    [],
  );

  if (armed && (stage === 'armed' || stage === 'ringing')) {
    const start = armed.target - armed.windowMs;
    const p = stage === 'ringing' ? 1 : Math.min(1, Math.max(0, (now.getTime() - start) / armed.windowMs));
    return (
      <div
        className="dawn"
        style={{
          background: `color-mix(in srgb, #f6c27e ${Math.round(p * 100)}%, #05060f)`,
          color: p > 0.55 ? '#1b1d3a' : '#e8e9f5',
        }}
      >
        <p className="dawn-time">{fmtTime(new Date(armed.target))}</p>
        {stage === 'ringing' ? (
          <>
            <p role="alert">Bom dia!</p>
            <button className="big" onClick={() => stopAll('rate')}>
              Desligar
            </button>
          </>
        ) : (
          <>
            <p>
              Janela inteligente a partir de {fmtTime(new Date(start))}
              {armed.demo && ' (demonstração)'}.
            </p>
            {state && (
              <p>
                Agora: {state === 'light' ? 'sono leve' : 'sono profundo'}{' '}
                {sleepState.isMock && <span className="mock-badge">dados de exemplo</span>}
              </p>
            )}
            {alarms.isMock && <p className="note">Mantenha o app aberto e o aparelho carregando.</p>}
            <button className="secondary" onClick={() => stopAll('idle')}>
              Cancelar despertador
            </button>
          </>
        )}
      </div>
    );
  }

  if (stage === 'rate' && armed) {
    return (
      <section aria-labelledby="rate-title">
        <h1 id="rate-title">Como você acordou?</h1>
        <div className="ratings" role="group" aria-label="Nota de 1 a 5">
          {RATINGS.map((label, i) => (
            <button
              key={i}
              className="secondary"
              aria-label={`${i + 1}: ${label}`}
              onClick={() => {
                if (!armed.demo) {
                  onRate({ start: new Date(armed.armedAt + profile.latencyMin * 60_000), end: new Date(), rating: i + 1 });
                }
                setStage('done');
              }}
            >
              <span className="rating-num">{i + 1}</span>
              <span className="small">{label}</span>
            </button>
          ))}
        </div>
        {armed.demo && <p className="muted small">Demonstração: a nota não será salva.</p>}
        <button className="secondary" onClick={() => setStage('done')}>
          Pular
        </button>
      </section>
    );
  }

  return (
    <section aria-labelledby="acordar-title">
      <h1 id="acordar-title">Acordar</h1>
      {stage === 'done' && (
        <div className="card">
          <p>
            <strong>Dica de luz:</strong> {SUN_TIP} {SUN_TIP_EXTRA[profile.chronotype ?? 'intermediario']}
          </p>
        </div>
      )}
      <label className="field">
        Horário-alvo
        <input type="time" value={targetStr} onChange={(e) => setTargetStr(e.target.value)} />
      </label>
      <p className="muted small">
        Toca no primeiro sono leve dos {settings.alarmWindowMin} min antes do horário-alvo; se não houver, toca no
        horário. O som começa baixo e vai aumentando, e a tela clareia aos poucos. Janela ajustável em Ajustes.
      </p>
      {alarms.isMock && (
        <p className="note">Por enquanto o despertador só funciona com o app aberto: deixe-o na tela e o aparelho carregando.</p>
      )}
      <div className="row">
        <button onClick={() => arm(false)}>Ativar despertador</button>
        <button className="secondary" onClick={() => arm(true)}>
          Testar (demonstração de 90 s)
        </button>
      </div>
    </section>
  );
}

/** Tom gerado com Web Audio: pulsos suaves com volume subindo por 60 s. Devolve a função que para. */
function startTone(ctx: AudioContext): () => void {
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.frequency.value = 523; // dó
  const pulse = ctx.createGain(); // modulado por um LFO para soar como "bip" suave, não um apito contínuo
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 1.5;
  const lfoDepth = ctx.createGain();
  lfoDepth.gain.value = 0.5;
  pulse.gain.value = 0.5;
  lfo.connect(lfoDepth).connect(pulse.gain);
  const volume = ctx.createGain();
  volume.gain.setValueAtTime(0.001, t);
  volume.gain.exponentialRampToValueAtTime(0.7, t + 60);
  osc.connect(pulse).connect(volume).connect(ctx.destination);
  osc.start();
  lfo.start();
  return () => {
    osc.stop();
    lfo.stop();
    volume.disconnect();
  };
}
