/** Sounds are synthesised, so there are no audio files to load. */
import { prefs } from './store';
import { LOCALE } from './i18n';
import type { Lang } from './types';

let ctx: AudioContext | null = null;

function audio() {
  if (!prefs.get().sound || typeof AudioContext === 'undefined') return null;
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(ac: AudioContext, out: AudioNode, freq: number, start: number, length: number, level: number, type: OscillatorType = 'sine') {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(level, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(gain).connect(out);
  osc.start(start);
  osc.stop(start + length + 0.05);
}

/** A temple bell: inharmonic partials with long decays. */
export function ringBell(strength = 1) {
  const ac = audio();
  if (!ac) return;
  const master = ac.createGain();
  master.gain.value = 0.14 * strength;
  master.connect(ac.destination);
  const base = 520;
  const partials = [
    [0.5, 0.9, 4],
    [1, 0.8, 3],
    [1.19, 0.45, 2.2],
    [1.5, 0.3, 1.7],
    [2, 0.35, 1.4],
    [2.74, 0.18, 1],
    [3.76, 0.1, 0.6],
  ];
  for (const [ratio, level, decay] of partials) tone(ac, master, base * ratio, ac.currentTime, decay, level);
}

export function chime(good: boolean) {
  const ac = audio();
  if (!ac) return;
  const master = ac.createGain();
  master.gain.value = 0.12;
  master.connect(ac.destination);
  const t = ac.currentTime;
  if (good) {
    tone(ac, master, 660, t, 0.5, 0.8);
    tone(ac, master, 990, t + 0.12, 0.7, 0.8);
  } else {
    tone(ac, master, 180, t, 0.35, 0.7, 'square');
    tone(ac, master, 140, t + 0.18, 0.45, 0.7, 'square');
  }
}

export function speak(text: string, lang: Lang) {
  const synth = window.speechSynthesis;
  if (!synth) return;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = LOCALE[lang];
  const voices = synth.getVoices();
  const voice = voices.find((v) => v.lang === u.lang) ?? voices.find((v) => v.lang.startsWith(lang));
  if (voice) u.voice = voice;
  u.rate = 0.95;
  synth.speak(u);
}

export const stopSpeaking = () => window.speechSynthesis?.cancel();
