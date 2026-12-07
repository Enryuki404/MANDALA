// Procedural Nusantara Gamelan-inspired Web Audio SFX (zero external files needed)

let audioCtx: AudioContext | null = null;
const MUTE_KEY = 'mandala_muted';

export function isSoundMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // ignore storage quota errors
  }
}

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined' || isSoundMuted()) return null;
  if (!audioCtx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctor) audioCtx = new Ctor();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'triangle',
  volume = 0.12,
  delay = 0,
  freqEnd?: number,
): void {
  const ctx = getCtx();
  if (!ctx) return;

  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (freqEnd !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), start + duration);
  }

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

// Pelog-like Nusantara pentatonic notes (Hz)
export function playHarvest(): void {
  playTone(587.3, 0.14, 'triangle', 0.1, 0);
  playTone(784.0, 0.2, 'sine', 0.11, 0.06);
}

export function playUpgrade(): void {
  playTone(261.6, 0.22, 'triangle', 0.12, 0);
  playTone(392.0, 0.22, 'triangle', 0.11, 0.08);
  playTone(523.3, 0.34, 'sine', 0.12, 0.16);
}

export function playRecruit(): void {
  playTone(130, 0.14, 'sine', 0.16, 0, 72);
  playTone(155, 0.16, 'triangle', 0.13, 0.09, 85);
}

export function playMarch(): void {
  playTone(110, 0.18, 'sine', 0.16, 0, 65);
  playTone(329.6, 0.24, 'sawtooth', 0.06, 0.06);
  playTone(440.0, 0.28, 'triangle', 0.08, 0.15);
}

export function playBattle(victory: boolean): void {
  if (victory) {
    playTone(392.0, 0.18, 'triangle', 0.12, 0);
    playTone(493.9, 0.18, 'triangle', 0.12, 0.09);
    playTone(587.3, 0.34, 'sine', 0.14, 0.18);
  } else {
    playTone(196, 0.22, 'sawtooth', 0.08, 0, 110);
    playTone(146, 0.28, 'triangle', 0.1, 0.12, 82);
  }
}

export function playQuestClaim(): void {
  playTone(523.3, 0.14, 'sine', 0.11, 0);
  playTone(659.3, 0.14, 'sine', 0.11, 0.07);
  playTone(784.0, 0.16, 'sine', 0.11, 0.14);
  playTone(1046.5, 0.34, 'triangle', 0.13, 0.22);
}

export function playVote(): void {
  playTone(440, 0.28, 'sine', 0.12, 0);
  playTone(880, 0.32, 'sine', 0.06, 0.04);
}

export function playDisaster(): void {
  playTone(92, 0.5, 'sawtooth', 0.11, 0, 46);
  playTone(125, 0.42, 'triangle', 0.1, 0.12, 58);
}

export function playClick(): void {
  playTone(660, 0.06, 'sine', 0.05, 0);
}
