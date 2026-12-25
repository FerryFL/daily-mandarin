"use client";

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedCtx || sharedCtx.state === "closed") {
      sharedCtx = new AudioCtx();
    }
    if (sharedCtx.state === "suspended") {
      sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

/**
 * Percussive marimba/glockenspiel hit helper (gives that signature snappy,
 * bubbly Duolingo-style chime instead of a flat synth beep).
 */
function playMarimbaHit(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  startTime: number,
  duration: number,
  volume: number
) {
  // Warm woody fundamental (sine)
  const body = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  body.type = "sine";
  body.frequency.setValueAtTime(freq, startTime);

  bodyGain.gain.setValueAtTime(0.0001, startTime);
  bodyGain.gain.linearRampToValueAtTime(volume, startTime + 0.008);
  bodyGain.gain.exponentialRampToValueAtTime(volume * 0.35, startTime + 0.08);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  body.connect(bodyGain);
  bodyGain.connect(dest);
  body.start(startTime);
  body.stop(startTime + duration + 0.02);

  // Crisp bright 2nd harmonic (bell chime shimmer)
  const chime = ctx.createOscillator();
  const chimeGain = ctx.createGain();
  chime.type = "triangle";
  chime.frequency.setValueAtTime(freq * 2, startTime);

  chimeGain.gain.setValueAtTime(0.0001, startTime);
  chimeGain.gain.linearRampToValueAtTime(volume * 0.38, startTime + 0.005);
  chimeGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.65);

  chime.connect(chimeGain);
  chimeGain.connect(dest);
  chime.start(startTime);
  chime.stop(startTime + duration + 0.02);

  // Subtle 3rd harmonic sparkle on the attack
  const sparkle = ctx.createOscillator();
  const sparkleGain = ctx.createGain();
  sparkle.type = "sine";
  sparkle.frequency.setValueAtTime(freq * 3, startTime);

  sparkleGain.gain.setValueAtTime(0.0001, startTime);
  sparkleGain.gain.linearRampToValueAtTime(volume * 0.14, startTime + 0.004);
  sparkleGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.09);

  sparkle.connect(sparkleGain);
  sparkleGain.connect(dest);
  sparkle.start(startTime);
  sparkle.stop(startTime + 0.11);
}

/**
 * Duolingo-inspired bubbly "ba-DING!" chime for correct answers.
 */
export function playCorrectSfx() {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.55, ctx.currentTime);
    master.connect(ctx.destination);

    const now = ctx.currentTime + 0.005;

    // Quick upbeat major leap: E5 -> G#5 -> B5 -> E6 sparkling bell!
    playMarimbaHit(ctx, master, 659.25, now, 0.14, 0.32); // E5
    playMarimbaHit(ctx, master, 830.61, now + 0.065, 0.16, 0.34); // G#5
    playMarimbaHit(ctx, master, 987.77, now + 0.13, 0.36, 0.42); // B5
    playMarimbaHit(ctx, master, 1318.51, now + 0.135, 0.42, 0.24); // E6 bright top shimmer
  } catch {
    // ignore
  }
}

/**
 * Same warm marimba/glockenspiel instrument as correct SFX,
 * played with a gentle descending minor motif (D5 -> Bb4 -> G4) for wrong answers.
 */
export function playWrongSfx() {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.55, ctx.currentTime);
    master.connect(ctx.destination);

    const now = ctx.currentTime + 0.005;

    // Descending marimba notes: D5 -> Bb4 -> G4
    playMarimbaHit(ctx, master, 587.33, now, 0.15, 0.34); // D5
    playMarimbaHit(ctx, master, 466.16, now + 0.085, 0.17, 0.36); // Bb4
    playMarimbaHit(ctx, master, 392.0, now + 0.17, 0.38, 0.42); // G4
  } catch {
    // ignore
  }
}

/**
 * Joyful acoustic marimba + glockenspiel victory fanfare when passing a stage
 * (matches the same warm percussive instrument used for correct/wrong/fail SFX).
 */
export function playStageSuccessSfx() {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.55, ctx.currentTime);
    master.connect(ctx.destination);

    const now = ctx.currentTime + 0.015;

    // 1. Bouncy ascending marimba run: C5 -> E5 -> G5 -> B5
    playMarimbaHit(ctx, master, 523.25, now, 0.16, 0.3); // C5
    playMarimbaHit(ctx, master, 659.25, now + 0.09, 0.16, 0.32); // E5
    playMarimbaHit(ctx, master, 783.99, now + 0.18, 0.18, 0.35); // G5
    playMarimbaHit(ctx, master, 987.77, now + 0.27, 0.2, 0.34); // B5

    // 2. Warm rolled C-major marimba chord landing (staggered like a mallet roll)
    playMarimbaHit(ctx, master, 523.25, now + 0.38, 0.65, 0.28); // C5 warm root
    playMarimbaHit(ctx, master, 659.25, now + 0.405, 0.62, 0.24); // E5
    playMarimbaHit(ctx, master, 783.99, now + 0.43, 0.6, 0.26); // G5
    playMarimbaHit(ctx, master, 1046.5, now + 0.455, 0.85, 0.42); // C6 bright top

    // 3. Playful glockenspiel victory sparkle on top
    playMarimbaHit(ctx, master, 1318.51, now + 0.64, 0.55, 0.2); // E6
    playMarimbaHit(ctx, master, 1567.98, now + 0.76, 0.75, 0.22); // G6
  } catch {
    // ignore
  }
}

/**
 * Gentle, sympathetic descending game-over / try-again jingle (E5 -> D5 -> C5 -> A4)
 * when a stage fails (out of hearts or below 60% accuracy).
 */
export function playStageFailSfx() {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.42, ctx.currentTime);
    master.connect(ctx.destination);

    const now = ctx.currentTime + 0.02;

    // 1. Descending marimba motif: E5 -> D5 -> C5 -> A4
    playMarimbaHit(ctx, master, 659.25, now, 0.22, 0.32); // E5
    playMarimbaHit(ctx, master, 587.33, now + 0.18, 0.22, 0.32); // D5
    playMarimbaHit(ctx, master, 523.25, now + 0.36, 0.24, 0.34); // C5
    playMarimbaHit(ctx, master, 440.0, now + 0.55, 0.65, 0.38); // A4

    // 2. Soft warm Am resolving pad underneath the final note
    const padStart = now + 0.55;
    const padDur = 0.9;
    const chord = [
      { freq: 220.0, vol: 0.22, type: "sine" as OscillatorType }, // A3
      { freq: 261.63, vol: 0.18, type: "triangle" as OscillatorType }, // C4
      { freq: 329.63, vol: 0.16, type: "triangle" as OscillatorType }, // E4
    ];

    for (const note of chord) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = note.type;
      osc.frequency.setValueAtTime(note.freq, padStart);

      gain.gain.setValueAtTime(0.0001, padStart);
      gain.gain.linearRampToValueAtTime(note.vol, padStart + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, padStart + padDur);

      osc.connect(gain);
      gain.connect(master);
      osc.start(padStart);
      osc.stop(padStart + padDur + 0.04);
    }
  } catch {
    // ignore
  }
}
