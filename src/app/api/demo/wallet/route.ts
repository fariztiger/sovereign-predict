import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Restricted Judge-only Devnet signing key endpoint.
 *
 * The key is necessarily delivered to an authorized browser because signing is
 * local. Access is ALWAYS passphrase-gated: if DEMO_WALLET_ACCESS_TOKEN is not
 * configured, or the supplied `?t=` token does not match, no secret or public
 * wallet address is returned. The UI hiding the wallet is not the security
 * boundary; this route is.
 */
export async function GET(req: NextRequest) {
  const requiredToken = (process.env.DEMO_WALLET_ACCESS_TOKEN || '').trim();
  const provided = req.nextUrl.searchParams.get('t') ?? req.headers.get('x-demo-token') ?? '';

  if (!requiredToken || provided !== requiredToken) {
    return NextResponse.json(
      { enabled: false, locked: true, publicKey: null, cluster: 'devnet' },
      { status: 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const secret = (process.env.DEMO_WALLET_SECRET_KEY || '').trim();
  const publicKey = (process.env.DEMO_WALLET_PUBLIC_KEY || '').trim() || null;
  if (!secret) {
    return NextResponse.json(
      { enabled: false, locked: true, publicKey: null, cluster: 'devnet' },
      { status: 404, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return NextResponse.json(
    { enabled: true, secretKey: secret, publicKey, cluster: 'devnet' },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
