/**
 * Optional synthesized sound for the arcade playtest.
 * No sound starts until unlock() is called during a player gesture.
 */
type Cue = 'hit' | 'miss' | 'wave' | 'win' | 'loss';

const MOTIFS: Record<Cue, readonly number[]> = {
  hit: [494, 659],
  miss: [165],
  wave: [294, 370, 494],
  win: [392, 494, 587, 784],
  loss: [262, 220, 165],
};

interface Sound {
  unlock(): Promise<void>;
  setEnabled(on: boolean): void;
  setPaused(on: boolean): void;
  cue(kind: Cue): void;
}

function makeSurf(context: AudioContext, destination: AudioNode): void {
  const buffer = context.createBuffer(1, Math.round(context.sampleRate * 4), context.sampleRate);
  const samples = buffer.getChannelData(0);
  // A short crossfade at the loop boundary makes the generated surf seamless.
  let noise = 0;
  for (let i = 0; i < samples.length; i += 1) {
    noise = 0.94 * noise + 0.06 * (Math.random() * 2 - 1);
    samples[i] = 2 * noise;
  }
  const crossfade = Math.round(context.sampleRate * 0.08);
  for (let i = 0; i < crossfade; i += 1) {
    const blend = i / crossfade;
    samples[i] = (samples[0] ?? 0) * (1 - blend) + (samples[i] ?? 0) * blend;
    const end = samples.length - 1 - i;
    samples[end] = (samples[0] ?? 0) * (1 - blend) + (samples[end] ?? 0) * blend;
  }
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const surge = context.createGain();
  const tide = context.createOscillator();
  const amplitude = context.createGain();
  source.buffer = buffer;
  source.loop = true;
  filter.type = 'lowpass';
  filter.frequency.value = 640;
  filter.Q.value = 0.3;
  surge.gain.value = 0.38;
  tide.frequency.value = 0.17;
  amplitude.gain.value = 0.14;
  source.connect(filter).connect(surge).connect(destination);
  tide.connect(amplitude).connect(surge.gain);
  source.start();
  tide.start();
}

export function createSound(): Sound {
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let enabled = true;
  let paused = false;
  const pending = new Set<OscillatorNode>();

  function silenceCues(): void {
    for (const voice of pending) {
      try { voice.stop(); } catch { /* already finished */ }
    }
    pending.clear();
  }

  function refresh(): void {
    if (!context || !master) return;
    const now = context.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(enabled && !paused ? 0.32 : 0, now, 0.026);
    if (!enabled || paused) silenceCues();
  }

  async function unlock(): Promise<void> {
    if (typeof window === 'undefined' || !enabled || paused) return;
    try {
      if (!context || context.state === 'closed') {
        const Constructor = window.AudioContext
          ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Constructor) return;
        const candidate = new Constructor();
        try {
          const bus = candidate.createGain();
          bus.gain.value = 0;
          bus.connect(candidate.destination);
          makeSurf(candidate, bus);
          context = candidate;
          master = bus;
        } catch (error) {
          void candidate.close().catch(() => {});
          throw error;
        }
      }
      if (context.state !== 'running') await context.resume();
      refresh();
    } catch { /* Sound failure must never prevent play. */ }
  }

  function cue(kind: Cue): void {
    const c = context;
    const bus = master;
    if (!c || !bus || c.state !== 'running' || !enabled || paused) return;
    if (pending.size >= 12) return;
    const interval = kind === 'hit' ? 0.045 : 0.095;
    const duration = kind === 'hit' ? 0.15 : 0.27;
    const peak = kind === 'miss' ? 0.055 : 0.13;
    MOTIFS[kind].forEach((freq, index) => {
      const at = c.currentTime + index * interval;
      const voice = c.createOscillator();
      const envelope = c.createGain();
      voice.type = kind === 'hit' || kind === 'miss' ? 'sine' : 'triangle';
      voice.frequency.value = freq;
      envelope.gain.setValueAtTime(0.001, at);
      envelope.gain.exponentialRampToValueAtTime(peak, at + 0.014);
      envelope.gain.exponentialRampToValueAtTime(0.001, at + duration);
      voice.connect(envelope).connect(bus);
      voice.onended = () => {
        pending.delete(voice);
        voice.disconnect();
        envelope.disconnect();
      };
      pending.add(voice);
      voice.start(at);
      voice.stop(at + duration + 0.01);
    });
  }

  return {
    unlock,
    setEnabled(on) { enabled = on; refresh(); },
    setPaused(on) { paused = on; refresh(); },
    cue,
  };
}
