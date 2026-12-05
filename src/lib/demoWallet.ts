'use client';

import { Keypair } from '@solana/web3.js';
import bs58 from 'bs58';

/**
 * Hidden Judge / Hackathon Demo Wallet Loader
 *
 * CRITICAL ISOLATION POLICY:
 *  1. NEVER shares localStorage keys with `pmAmmBurner.ts` (`sp-local-burner-v2`).
 *  2. NEVER auto-fetches `/api/demo/wallet` on page mount for public visitors.
 *  3. ONLY loads when either:
 *     - `?judge=<passphrase>` is present in the URL, OR
 *     - the user explicitly unlocks it via the hidden Judge Passphrase input in `WalletChooser`.
 *  4. Stored ONLY in `sessionStorage` for the current tab, and purged any time it is locked.
 */
const JUDGE_TOKEN_SESSION_KEY = 'sp-judge-token-v2';
const JUDGE_SECRET_SESSION_KEY = 'sp-judge-secret-v2';

/** Purge legacy shared keys from earlier iterations so Hackathon Wallet can never leak into Burner mode. */
const LEGACY_SHARED_KEYS = [
  'sp-hackathon-wallet-secret-v1',
  'sp-demo-source-v1',
  // Older builds wrote the shared Judge key under the Burner cache key.
  'tsp-pmamm-devnet-burner-v1',
];

function purgeLegacyLeak() {
  if (typeof window === 'undefined') return;
  for (const key of LEGACY_SHARED_KEYS) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
  }
  // If old `tsp-pmamm-devnet-burner-v1` belonged to the server key, isolate burner to v2 anyway.
}

function decodeSecret(raw: string): Keypair | null {
  const value = raw.trim();
  if (!value) return null;
  try {
    if (value.startsWith('[')) {
      const arr = JSON.parse(value) as number[];
      if (Array.isArray(arr) && arr.length === 64) {
        return Keypair.fromSecretKey(Uint8Array.from(arr));
      }
      return null;
    }
    const bytes = bs58.decode(value);
    if (bytes.length === 64) return Keypair.fromSecretKey(bytes);
    return null;
  } catch {
    return null;
  }
}

/** Checks URL `?judge=` or active tab `sessionStorage` without making a network request. */
export function getJudgeSessionToken(): string {
  if (typeof window === 'undefined') return '';
  purgeLegacyLeak();
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('judge')?.trim();
    if (fromUrl) {
      window.sessionStorage.setItem(JUDGE_TOKEN_SESSION_KEY, fromUrl);
      return fromUrl;
    }
    return window.sessionStorage.getItem(JUDGE_TOKEN_SESSION_KEY) ?? '';
  } catch {
    return '';
  }
}

export function hasUnlockedJudgeSession(): boolean {
  if (typeof window === 'undefined') return false;
  purgeLegacyLeak();
  try {
    if (new URLSearchParams(window.location.search).get('judge')?.trim()) return true;
    return Boolean(
      window.sessionStorage.getItem(JUDGE_SECRET_SESSION_KEY) ||
        window.sessionStorage.getItem(JUDGE_TOKEN_SESSION_KEY)
    );
  } catch {
    return false;
  }
}

/** Explicitly unlock the Hackathon Demo Wallet with a passphrase verified by `/api/demo/wallet`. */
export async function unlockDemoWallet(password: string): Promise<Keypair | null> {
  const pw = password.trim();
  if (!pw) return null;
  purgeLegacyLeak();
  try {
    const res = await fetch(`/api/demo/wallet?t=${encodeURIComponent(pw)}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { enabled?: boolean; secretKey?: string };
    if (!data.enabled || !data.secretKey) return null;
    const kp = decodeSecret(data.secretKey);
    if (!kp) return null;
    try {
      window.sessionStorage.setItem(JUDGE_TOKEN_SESSION_KEY, pw);
      window.sessionStorage.setItem(JUDGE_SECRET_SESSION_KEY, bs58.encode(kp.secretKey));
    } catch {
      // private browsing — still returns keypair in memory
    }
    return kp;
  } catch {
    return null;
  }
}

/** Lock and forget the Judge session in this tab. */
export function lockDemoWallet(): void {
  if (typeof window === 'undefined') return;
  purgeLegacyLeak();
  try {
    window.sessionStorage.removeItem(JUDGE_TOKEN_SESSION_KEY);
    window.sessionStorage.removeItem(JUDGE_SECRET_SESSION_KEY);
  } catch {
    // ignore
  }
}

/**
 * Loads the Judge keypair ONLY if the session has already been unlocked via
 * `?judge=<token>` or `unlockDemoWallet(...)`. Never falls back to generating
 * or reading a burner keypair!
 */
export async function loadJudgeKeypairIfUnlocked(): Promise<Keypair | null> {
  if (typeof window === 'undefined') return null;
  purgeLegacyLeak();

  try {
    const cached = window.sessionStorage.getItem(JUDGE_SECRET_SESSION_KEY);
    if (cached) {
      const kp = decodeSecret(cached);
      if (kp) return kp;
    }
  } catch {
    // ignore
  }

  const token = getJudgeSessionToken();
  if (!token) return null;

  return unlockDemoWallet(token);
}
