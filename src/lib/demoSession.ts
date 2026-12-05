/**
 * Server-only session tokens for the demo wallet.
 *
 * The demo secret never leaves the server. A correct passphrase mints a short
 * signed token; the token authorises a narrow set of devnet instructions via
 * /api/demo/tx. Nothing here is importable from a client component.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

const TTL_SECONDS = 45 * 60;

function key(): string {
  return (process.env.DEMO_WALLET_ACCESS_TOKEN || '').trim();
}

export function demoSigningAvailable(): boolean {
  return Boolean(key() && (process.env.DEMO_WALLET_SECRET_KEY || '').trim());
}

export function passphraseMatches(input: string): boolean {
  const expected = key();
  if (!expected) return false;
  const a = Buffer.from(input);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function sign(payload: string): string {
  return createHmac('sha256', key()).update(payload).digest('hex');
}

export function issueToken(): { token: string; expiresAt: number } {
  const exp = Math.floor(Date.now() / 1000) + TTL_SECONDS;
  const payload = `demo.${exp}`;
  return { token: `${payload}.${sign(payload)}`, expiresAt: exp * 1000 };
}

export function verifyToken(token: string | null | undefined): boolean {
  if (!token || !key()) return false;
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'demo') return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp * 1000 < Date.now()) return false;
  const payload = `${parts[0]}.${parts[1]}`;
  const expected = sign(payload);
  const given = parts[2];
  if (given.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

/** Small in-memory limiter — good enough for one devnet demo instance. */
const hits = new Map<string, number[]>();

export function rateLimit(id: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(id) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(id, recent);
    return false;
  }
  recent.push(now);
  hits.set(id, recent);
  return true;
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  return (fwd ? fwd.split(',')[0] : req.headers.get('x-real-ip') || 'unknown').trim();
}
