"use client";
/** Tiny synthesized sound effects (no audio files) + phone haptics. */
let ctx: AudioContext | null = null;
let muted: boolean | null = null;

export const isMuted = () => {
  if (muted === null) { try { muted = localStorage.getItem("jt-mute") === "1"; } catch { muted = false; } }
  return muted;
};
export const setMuted = (m: boolean) => { muted = m; try { localStorage.setItem("jt-mute", m ? "1" : "0"); } catch {} };

function ac(): AudioContext | null {
  if (typeof window === "undefined" || isMuted()) return null;
  try {
    if (!ctx) ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  } catch { return null; }
}

function tone(freq: number, dur: number, type: OscillatorType = "sine", vol = 0.2, when = 0, slide?: number) {
  const a = ac(); if (!a) return;
  const t = a.currentTime + when, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur: number, vol = 0.25, freq = 2400, when = 0) {
  const a = ac(); if (!a) return;
  const t = a.currentTime + when, len = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = buf; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = 1.2; g.gain.value = vol;
  s.connect(f).connect(g).connect(a.destination); s.start(t);
}
export const buzz = (ms: number | number[]) => { try { if (!isMuted()) navigator.vibrate?.(ms); } catch {} };

export const sfx = {
  /** glass marble landing: pitch drops on softer bounces */
  clack(strength = 1) { noise(0.06, 0.18 * strength, 3200); tone(1800 + Math.random() * 400, 0.09, "triangle", 0.08 * strength); },
  tap() { tone(660, 0.05, "square", 0.05); },
  card() { noise(0.09, 0.15, 1800); },
  dice() { for (let i = 0; i < 5; i++) noise(0.04, 0.16, 2000 + i * 300, i * 0.07); },
  coin() { tone(1320, 0.08, "triangle", 0.12); tone(1980, 0.18, "triangle", 0.1, 0.07); },
  whoosh() { noise(0.25, 0.12, 900); },
  bad() { tone(220, 0.25, "sawtooth", 0.08, 0, 110); buzz([60, 40, 90]); },
  turn() { tone(880, 0.08, "sine", 0.08); tone(1320, 0.12, "sine", 0.07, 0.08); buzz(30); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, "triangle", 0.14, i * 0.11)); buzz([40, 60, 40, 60, 120]); },
  lose() { [392, 330, 262].forEach((f, i) => tone(f, 0.3, "sine", 0.1, i * 0.14)); },
};

/** 3D quality: "auto" picks Lite on weaker phones. */
export type Quality = "auto" | "full" | "lite";
export const getQuality = (): Quality => { try { return (localStorage.getItem("jt-q") as Quality) || "auto"; } catch { return "auto"; } };
export const setQuality = (q: Quality) => { try { localStorage.setItem("jt-q", q); } catch {} };
export function isLite(): boolean {
  const q = getQuality();
  if (q !== "auto") return q === "lite";
  if (typeof navigator === "undefined") return false;
  const mem = (navigator as any).deviceMemory as number | undefined;
  return (mem !== undefined && mem <= 3) || (navigator.hardwareConcurrency ?? 8) <= 4;
}
export function hasWebGL(): boolean {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; }
}
