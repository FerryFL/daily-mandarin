"use client";

import React, { useEffect, useMemo } from "react";
import { playStageSuccessSfx } from "@/lib/mandarin/sfx";

const COLORS = [
  "#FF5A5F", // coral
  "#FBBF24", // gold
  "#34D399", // emerald
  "#38BDF8", // sky
  "#A78BFA", // violet
  "#FB923C", // orange
  "#F472B6", // pink
];

/**
 * [BACKUP] Previous ~2.5s celebratory synth fanfare with layered warm synth + bell harmonics
 * (ascending triumphant melody resolving into a sparkling Cmaj9 chord).
 * Kept as backup in case we want to switch back from playStageSuccessSfx().
 */
export function playLuxuryFanfareSynthBackup() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.28, ctx.currentTime);
    master.connect(ctx.destination);

    const now = ctx.currentTime + 0.03;

    const playTone = (
      freq: number,
      startOffset: number,
      duration: number,
      volume: number,
      type: OscillatorType = "triangle",
      detune = 0
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      if (detune !== 0) osc.detune.setValueAtTime(detune, now + startOffset);

      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.linearRampToValueAtTime(volume, now + startOffset + 0.025);
      gain.gain.exponentialRampToValueAtTime(
        Math.max(0.0001, volume * 0.45),
        now + startOffset + duration * 0.45
      );
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + startOffset + duration
      );

      osc.connect(gain);
      gain.connect(master);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.05);
    };

    // 1. Ascending heroic fanfare arpeggio: G4 -> C5 -> E5 -> G5 -> B5 -> C6
    const melody = [
      { freq: 392.0, t: 0.0, dur: 0.28, vol: 0.26 },
      { freq: 523.25, t: 0.11, dur: 0.3, vol: 0.3 },
      { freq: 659.25, t: 0.22, dur: 0.32, vol: 0.32 },
      { freq: 783.99, t: 0.34, dur: 0.35, vol: 0.34 },
      { freq: 987.77, t: 0.48, dur: 0.35, vol: 0.28 },
    ];

    for (const n of melody) {
      playTone(n.freq, n.t, n.dur, n.vol, "triangle");
      // Shimmering bell overtone
      playTone(n.freq * 2, n.t, n.dur * 0.75, n.vol * 0.25, "sine");
    }

    // 2. Grand sustained Cmaj9 finale chord (0.62s -> 2.45s)
    const finaleStart = 0.62;
    const finaleDur = 1.85;
    const chord = [
      { freq: 261.63, vol: 0.24, type: "sine" as OscillatorType }, // C4 warm bass
      { freq: 523.25, vol: 0.22, type: "triangle" as OscillatorType }, // C5
      { freq: 659.25, vol: 0.2, type: "triangle" as OscillatorType }, // E5
      { freq: 783.99, vol: 0.2, type: "triangle" as OscillatorType }, // G5
      { freq: 1046.5, vol: 0.28, type: "triangle" as OscillatorType }, // C6 lead
      { freq: 1174.66, vol: 0.14, type: "sine" as OscillatorType }, // D6 major-9 sparkle
    ];

    for (const note of chord) {
      playTone(note.freq, finaleStart, finaleDur, note.vol, note.type, -4);
      playTone(note.freq, finaleStart, finaleDur, note.vol * 0.65, "sine", 5);
    }

    // 3. Sparkling high chimes on top of the sustained chord
    playTone(1567.98, 0.85, 0.75, 0.12, "sine"); // G6
    playTone(2093.0, 1.05, 0.95, 0.11, "sine"); // C7
  } catch {
    // ignore if browser blocks autoplay audio
  }
}

export function CelebrationSplash() {
  const pieces = useMemo(() => {
    return Array.from({ length: 56 }).map((_, i) => {
      const left = ((i * 23 + 5) % 96) + 2;
      const delay = ((i * 19) % 14) * 0.08;
      const dur = 2.4 + ((i * 11) % 14) * 0.15;
      const drift = (i % 2 === 0 ? 1 : -1) * (30 + ((i * 17) % 85));
      const rot = (i % 2 === 0 ? 1 : -1) * (420 + ((i * 53) % 480));
      const size = i % 3 === 0 ? 12 : i % 3 === 1 ? 8 : 10;
      const isCircle = i % 4 === 0;
      const isRibbon = i % 5 === 0;
      const color = COLORS[i % COLORS.length];
      return {
        id: i,
        left,
        delay,
        dur,
        drift,
        rot,
        size,
        isCircle,
        isRibbon,
        color,
      };
    });
  }, []);

  useEffect(() => {
    playStageSuccessSfx();
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[70] overflow-hidden"
    >
      {pieces.map((p) => (
        <span
          key={p.id}
          className="animate-dm-confetti absolute top-0"
          style={
            {
              left: `${p.left}%`,
              width: p.isRibbon ? `${Math.round(p.size * 0.55)}px` : `${p.size}px`,
              height: p.isCircle
                ? `${p.size}px`
                : p.isRibbon
                ? `${Math.round(p.size * 2.2)}px`
                : `${Math.round(p.size * 1.45)}px`,
              borderRadius: p.isCircle ? "9999px" : "3px",
              backgroundColor: p.color,
              "--delay": `${p.delay}s`,
              "--dur": `${p.dur}s`,
              "--drift": `${p.drift}px`,
              "--rot": `${p.rot}deg`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
