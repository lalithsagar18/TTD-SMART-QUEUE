/** Asks the server's AI helper (Claude). Null when it is off, busy or unreachable, and the app's own answer stands. */
import { api } from './api';
import { TYPES, waitNow } from './sim';
import { db, prefs, session } from './store';

export interface Turn {
  who: 'me' | 'bot';
  text: string;
}

let off = false; // the server has no key for it, so there is no point asking again

export async function askAI(text: string, history: Turn[]): Promise<string | null> {
  const me = session.get();
  if (off || !me || !navigator.onLine) return null;
  const now = Date.now();
  const settings = db.get().settings;
  try {
    const reply = await api<{ answer: string | null; reason: string }>(
      'POST',
      '/helper',
      {
        text: text.slice(0, 300),
        lang: me.role === 'admin' ? 'en' : prefs.get().lang,
        history: history.filter((turn) => turn.text).slice(-6).map((turn) => ({ who: turn.who, text: turn.text.slice(0, 800) })),
        waits: Object.fromEntries(TYPES.map((type) => [type, waitNow(type, now, settings)])),
      },
      me.token,
    );
    off = reply.reason === 'off';
    return reply.answer;
  } catch {
    return null;
  }
}
