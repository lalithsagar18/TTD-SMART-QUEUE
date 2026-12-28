/** Thin wrapper over the browser's speech recognition (Chrome, Edge, Safari). */
import { LOCALE } from './i18n';
import type { Lang } from './types';

interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
  start(): void;
  abort(): void;
}

const Ctor = (): (new () => Recognition) | undefined => {
  const w = window as unknown as Record<string, new () => Recognition>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

export const canListen = () => !!Ctor();

export function listen(
  lang: Lang,
  on: { text: (value: string, final: boolean) => void; error: (code: string) => void; end: () => void },
) {
  const C = Ctor();
  if (!C) {
    on.error('unsupported');
    on.end();
    return () => {};
  }
  const rec = new C();
  rec.lang = LOCALE[lang];
  rec.interimResults = true;
  rec.continuous = false;
  rec.onresult = (e) => {
    const results = Array.from(e.results);
    on.text(results.map((r) => r[0].transcript).join(' '), results[results.length - 1].isFinal);
  };
  rec.onerror = (e) => on.error(e.error);
  rec.onend = () => on.end();
  try {
    rec.start();
  } catch {
    on.error('unsupported');
    on.end();
  }
  return () => rec.abort();
}
