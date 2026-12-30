/**
 * A random value this browser keeps. In the demo, the server uses it to give each visitor a pilgrim
 * of their own and to keep what they type away from other visitors. It identifies nothing else.
 */
const KEY = 'ttdsq.device';
let held = '';

export function deviceKey(): string {
  if (held) return held;
  try {
    held = localStorage.getItem(KEY) ?? '';
  } catch {
    /* storage blocked: a new one for this visit */
  }
  if (!held) {
    held = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
    try {
      localStorage.setItem(KEY, held);
    } catch {
      /* private mode */
    }
  }
  return held;
}
