import { NextRequest, NextResponse } from 'next/server';
import { ComputeBudgetProgram, Connection, Keypair, PublicKey, Transaction } from '@solana/web3.js';
import {
  createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddressSync,
  getMint,
} from '@solana/spl-token';
import { CU, PmAmmClient, SwapDirection, randomU48 } from '@pm-amm/sdk';
import { swapAtaInstructions } from '@/lib/swapAtas';
import { RPC_ENDPOINTS } from '@/lib/constants';
import {
  PM_AMM_DEVNET_MUSDC_MINT,
  PM_AMM_PROGRAM_ID,
} from '@/lib/pmAmmHelpers';
import { clientIp, rateLimit, verifyToken } from '@/lib/demoSession';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const DIRECTIONS = new Set<SwapDirection>([
  'usdcToYes',
  'usdcToNo',
  'yesToUsdc',
  'noToUsdc',
  'yesToNo',
  'noToYes',
] as SwapDirection[]);

/** Hard ceilings so a stolen token cannot drain the demo wallet in one call. */
const MAX_SWAP_RAW = 500_000_000; // 500 mUSDC (6 decimals)
const MAX_DEPOSIT_RAW = 500_000_000;
const MAX_LP_USDC = 500;

type Body = {
  token?: string;
  action?: 'swap' | 'create' | 'lp' | 'claim';
  market?: string;
  direction?: string;
  amountIn?: number;
  minOut?: number;
  name?: string;
  durationSecs?: number;
  initialPriceBps?: number;
  depositUsdc?: number;
};

/**
 * Signs and sends ONE allow-listed pm-AMM instruction with the demo wallet.
 *
 * The key stays on the server. The client only ever receives a signature, so a
 * visitor with devtools cannot extract the funded key and drain it elsewhere.
 */
export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  if (!rateLimit(`tx:${ip}`, 10, 60_000) || !rateLimit(`tx-hour:${ip}`, 60, 3_600_000)) {
    return NextResponse.json(
      { ok: false, error: 'Too many demo transactions from this address. Wait a minute.' },
      { status: 429 }
    );
  }

  const secret = (process.env.DEMO_WALLET_SECRET_KEY || '').trim();
  if (!secret) {
    return NextResponse.json({ ok: false, error: 'Demo wallet not configured.' }, { status: 503 });
  }

  let body: Body = {};
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ ok: false, error: 'Malformed request.' }, { status: 400 });
  }

  if (!verifyToken(body.token)) {
    return NextResponse.json(
      { ok: false, error: 'Session expired. Unlock the Hackathon wallet again.' },
      { status: 401 }
    );
  }

  // Devnet only, by construction: this route never reads a mainnet endpoint.
  const rpc = process.env.SOLANA_DEVNET_RPC_URL || RPC_ENDPOINTS.devnet[0];
  const connection = new Connection(rpc, 'confirmed');
  const signer = Keypair.fromSecretKey(
    Uint8Array.from(JSON.parse(secret) as number[])
  );
  const readClient = PmAmmClient.readOnly(connection, PM_AMM_PROGRAM_ID, PM_AMM_DEVNET_MUSDC_MINT);

  try {
    if (body.action === 'swap') {
      if (!body.market) throw new Error('market is required');
      const direction = body.direction as SwapDirection;
      if (!DIRECTIONS.has(direction)) throw new Error('unsupported direction');
      const market = new PublicKey(body.market);
      const account = await readClient.fetchMarket(market);
      if (!account) throw new Error('Market not found on devnet.');
      const amountIn = Math.trunc(Number(body.amountIn));
      const minOut = Math.trunc(Number(body.minOut) || 0);
      if (!Number.isFinite(amountIn) || amountIn <= 0 || amountIn > MAX_SWAP_RAW) {
        throw new Error('Amount outside the demo limit.');
      }
      const ix = await readClient.ix.swap({
        signer: signer.publicKey,
        market,
        direction,
        amountIn,
        minOutput: minOut,
        creatorAuthority: account.authority,
      });
      const tx = new Transaction().add(
        ComputeBudgetProgram.setComputeUnitLimit({ units: CU.HEAVY }),
        ...swapAtaInstructions({
          signer: signer.publicKey,
          creator: account.authority,
          collateralMint: PM_AMM_DEVNET_MUSDC_MINT,
          yesMint: account.yesMint,
          noMint: account.noMint,
        }),
        ix
      );
      const signature = await send(connection, tx, signer);
      return NextResponse.json({ ok: true, signature });
    }

    if (body.action === 'create') {
      const name = (body.name ?? '').trim().slice(0, 62);
      if (!name) throw new Error('Market question is required.');
      const depositUsdc = Math.min(MAX_LP_USDC, Math.max(10, Number(body.depositUsdc) || 50));
      const marketId = randomU48();
      const marketPda = readClient.marketPda(marketId);
      const mintInfo = await getMint(connection, PM_AMM_DEVNET_MUSDC_MINT);
      const durationSecs = Math.max(360, Number(body.durationSecs) || 86_400);
      const initialPriceBps = Math.min(9900, Math.max(100, Number(body.initialPriceBps) || 5000));
      const tx = new Transaction().add(
        ComputeBudgetProgram.setComputeUnitLimit({ units: CU.HEAVY }),
        await readClient.ix.initializeMarket({
          authority: signer.publicKey,
          marketId,
          endTs: Math.floor(Date.now() / 1000) + durationSecs,
          name,
          initialPriceBps,
          collateralMint: PM_AMM_DEVNET_MUSDC_MINT,
        }),
        createAssociatedTokenAccountIdempotentInstruction(
          signer.publicKey,
          getAssociatedTokenAddressSync(PM_AMM_DEVNET_MUSDC_MINT, signer.publicKey),
          signer.publicKey,
          PM_AMM_DEVNET_MUSDC_MINT
        ),
        await readClient.ix.depositLiquidity({
          signer: signer.publicKey,
          market: marketPda,
          amount: Math.round(depositUsdc * 10 ** mintInfo.decimals),
          collateralMint: PM_AMM_DEVNET_MUSDC_MINT,
        })
      );
      const signature = await send(connection, tx, signer);
      return NextResponse.json({ ok: true, signature, marketId, marketPda: marketPda.toBase58() });
    }

    if (body.action === 'lp') {
      if (!body.market) throw new Error('market is required');
      const market = new PublicKey(body.market);
      const amount = Math.min(MAX_LP_USDC, Math.max(1, Number(body.amountIn) || 0));
      const mintInfo = await getMint(connection, PM_AMM_DEVNET_MUSDC_MINT);
      const tx = new Transaction().add(
        ComputeBudgetProgram.setComputeUnitLimit({ units: CU.HEAVY }),
        await readClient.ix.depositLiquidity({
          signer: signer.publicKey,
          market,
          amount: Math.round(amount * 10 ** mintInfo.decimals),
          collateralMint: PM_AMM_DEVNET_MUSDC_MINT,
        })
      );
      const signature = await send(connection, tx, signer);
      return NextResponse.json({ ok: true, signature });
    }

    if (body.action === 'claim') {
      if (!body.market) throw new Error('market is required');
      const market = new PublicKey(body.market);
      const ix = await readClient.ix.claimWinnings({
        signer: signer.publicKey,
        market,
        collateralMint: PM_AMM_DEVNET_MUSDC_MINT,
      });
      const tx = new Transaction().add(
        ComputeBudgetProgram.setComputeUnitLimit({ units: CU.HEAVY }),
        ...swapAtaInstructions({
          signer: signer.publicKey,
          creator: signer.publicKey,
          collateralMint: PM_AMM_DEVNET_MUSDC_MINT,
          yesMint: (await yesNoMints(readClient, market)).yes,
          noMint: (await yesNoMints(readClient, market)).no,
        }),
        ix
      );
      const signature = await send(connection, tx, signer);
      return NextResponse.json({ ok: true, signature });
    }

    return NextResponse.json({ ok: false, error: 'Unsupported action.' }, { status: 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Transaction failed';
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}

async function send(connection: Connection, tx: Transaction, signer: Keypair) {
  tx.feePayer = signer.publicKey;
  tx.recentBlockhash = (await connection.getLatestBlockhash('confirmed')).blockhash;
  tx.sign(signer);
  return connection.sendRawTransaction(tx.serialize(), { maxRetries: 3 });
}

async function yesNoMints(
  client: PmAmmClient,
  market: PublicKey
): Promise<{ yes: PublicKey; no: PublicKey }> {
  const account = await client.fetchMarket(market);
  if (!account) throw new Error('Market not found on devnet.');
  return { yes: account.yesMint, no: account.noMint };
}
