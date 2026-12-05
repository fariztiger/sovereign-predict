/**
 * Paper-mode switch, shared by every desk.
 *
 * The app has two economies: a simulated one (the $2,500 paper balance on the
 * LMSR / binary / perps desks) and real devnet mUSDC. They must never be
 * presented as the same thing, so the mode lives in one place and every desk
 * reads it instead of keeping a private copy.
 */
const KEY = 'sp-paper-mode';
const EVENT = 'sp:paper-mode';

export function loadPaperMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function savePaperMode(on: boolean) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    // storage blocked — the in-memory state still drives this session
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: on }));
}

export function subscribePaperMode(cb: (on: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => cb(Boolean((e as CustomEvent<boolean>).detail));
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}
