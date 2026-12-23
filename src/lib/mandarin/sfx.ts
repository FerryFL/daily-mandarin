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
 * Duolingo-inspired punchy, clear "BOOP-BWOMP!" descending tone for wrong answers
 * (tuned for strong clarity on both phone and laptop speakers).
 */
export function playWrongSfx() {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.75, ctx.currentTime);
    master.connect(ctx.destination);

    const now = ctx.currentTime + 0.005;

    const playPunchyDrop = (
      startFreq: number,
      endFreq: number,
      startOffset: number,
      duration: number,
      vol: number
    ) => {
      const t0 = now + startOffset;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1900, t0);
      filter.frequency.exponentialRampToValueAtTime(650, t0 + duration);
      filter.Q.setValueAtTime(2.0, t0);

      // Rich mid-range body (square + triangle) so it's loud & clear on small speakers
      const oscMain = ctx.createOscillator();
      const oscSub = ctx.createOscillator();
      const gain = ctx.createGain();

      oscMain.type = "triangle";
      oscSub.type = "sawtooth";

      oscMain.frequency.setValueAtTime(startFreq, t0);
      oscMain.frequency.exponentialRampToValueAtTime(endFreq, t0 + duration);

      oscSub.frequency.setValueAtTime(startFreq * 0.5, t0);
      oscSub.frequency.exponentialRampToValueAtTime(endFreq * 0.5, t0 + duration);

      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.45, t0);

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(vol * 0.65, t0 + duration * 0.45);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

      oscMain.connect(filter);
      oscSub.connect(subGain);
      subGain.connect(filter);
      filter.connect(gain);
      gain.connect(master);

      oscMain.start(t0);
      oscSub.start(t0);
      oscMain.stop(t0 + duration + 0.02);
      oscSub.stop(t0 + duration + 0.02);
    };

    // Punchy 2-beat Duolingo-style drop: F4 -> Eb4, then D4 -> B3
    playPunchyDrop(392.0, 349.23, 0.0, 0.14, 0.46); // G4 -> F4 crisp first hit
    playPunchyDrop(329.63, 246.94, 0.135, 0.32, 0.52); // E4 -> B3 satisfying low drop
  } catch {
    // ignore
  }
}
