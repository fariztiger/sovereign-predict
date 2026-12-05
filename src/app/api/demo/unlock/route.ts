import { NextRequest, NextResponse } from 'next/server';
import {
  demoSigningAvailable,
  clientIp,
  issueToken,
  passphraseMatches,
  rateLimit,
} from '@/lib/demoSession';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Passphrase check for the Hackathon demo wallet.
 *
 * POST only — a passphrase must never travel in a URL (it lands in logs and
 * browser history). Returns a short-lived token, never the key itself.
 */
export async function POST(req: NextRequest) {
  if (!demoSigningAvailable()) {
    return NextResponse.json(
      { ok: false, reason: 'Demo wallet is not configured on this deployment.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const ip = clientIp(req);
  if (!rateLimit(`unlock:${ip}`, 5, 60_000) || !rateLimit(`unlock-hour:${ip}`, 20, 3_600_000)) {
    return NextResponse.json(
      { ok: false, reason: 'Too many attempts. Wait a minute and try again.' },
      { status: 429, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let passphrase = '';
  try {
    const body = (await req.json()) as { passphrase?: unknown };
    passphrase = typeof body.passphrase === 'string' ? body.passphrase : '';
  } catch {
    passphrase = '';
  }

  if (!passphrase || !passphraseMatches(passphrase)) {
    return NextResponse.json(
      { ok: false, reason: 'Wrong passphrase.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const { token, expiresAt } = issueToken();
  return NextResponse.json(
    { ok: true, token, expiresAt, signing: 'server' },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
