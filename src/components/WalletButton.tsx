'use client';

import { useState } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { Flame, FlaskConical, Wallet } from 'lucide-react';
import { useExecutionMode } from '@/lib/executionMode';
import { WalletChooser } from './WalletChooser';

const short = (value: string) => `${value.slice(0, 4)}…${value.slice(-4)}`;

/**
 * Mode-Aware Wallet Button.
 *
 * - `devnet`: shows connected wallet (or Judge wallet if unlocked) or "Connect" button -> opens WalletChooser.
 * - `burner`: shows active isolated local Burner address -> opens Deposit/Faucet modal (`onOpenFaucet`).
 * - `paper`: hidden (Paper mode needs no wallet, and balance button already sits next to ModeSwitcher).
 */
export function WalletButton({ onOpenFaucet }: { onOpenFaucet?: () => void }) {
  const { connected, connecting, publicKey, wallet } = useWallet();
  const { mode, burnerKeypair, judgeUnlocked, judgeKeypair } = useExecutionMode();
  const [open, setOpen] = useState(false);

  if (mode === 'paper') return null;

  if (mode === 'burner') {
    const burnerAddr = burnerKeypair?.publicKey.toBase58() ?? '';
    return (
      <button
        type="button"
        onClick={onOpenFaucet}
        aria-label={burnerAddr ? `Burner wallet ${burnerAddr}` : 'Burner wallet'}
        title="Isolated local browser Burner keypair — click to fund SOL / mUSDC or generate a new burner"
        className="inline-flex h-9 max-w-[132px] items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-400/10 px-2.5 text-[11px] font-semibold text-amber-200 transition hover:border-amber-400 active:scale-95"
      >
        <Flame className="h-3.5 w-3.5 shrink-0 text-amber-400" />
        <span className="truncate font-mono text-[11px]">
          {burnerAddr ? short(burnerAddr) : 'Burner'}
        </span>
      </button>
    );
  }

  // mode === 'devnet'
  const effectivePubkey =
    connected && publicKey
      ? publicKey.toBase58()
      : judgeUnlocked && judgeKeypair
        ? judgeKeypair.publicKey.toBase58()
        : null;
  const isJudge =
    wallet?.adapter.name === 'Hackathon Wallet' ||
    (!connected && Boolean(judgeUnlocked && judgeKeypair));

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={effectivePubkey ? `Wallet ${effectivePubkey}` : 'Connect a wallet'}
        className="inline-flex h-9 max-w-[132px] items-center gap-1.5 rounded-xl border border-[#14F195]/45 bg-gradient-to-br from-[#14F195]/15 to-[#00F0FF]/15 px-2.5 text-[11px] font-semibold text-white transition hover:border-[#14F195] active:scale-95"
      >
        {effectivePubkey ? (
          <>
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                isJudge ? 'bg-[#00F0FF]' : 'bg-[#14F195]'
              }`}
            />
            <span className="truncate font-mono text-[11px]">{short(effectivePubkey)}</span>
          </>
        ) : (
          <>
            {connecting ? (
              <span className="h-3.5 w-3.5 animate-spin rounded-full border border-white/40 border-t-white" />
            ) : (
              <Wallet className="h-3.5 w-3.5 text-[#14F195]" />
            )}
            <span className="whitespace-nowrap">{connecting ? 'Connecting' : 'Connect'}</span>
          </>
        )}
      </button>

      <WalletChooser open={open} onClose={() => setOpen(false)} />
    </>
  );
}
