'use client';

import { Droplets, Flame, FlaskConical, Fuel, Radio, Wallet } from 'lucide-react';
import { ExecutionMode } from '@/lib/executionMode';

export type TradeMode =
  | { kind: 'paper' }
  | { kind: 'unconnected' }
  | { kind: 'devnet'; address: string }
  | { kind: 'burner'; address: string }
  | { kind: 'blocked'; mode: 'devnet' | 'burner'; address: string; reason: 'gas' | 'musdc' };

export interface TradeModeInput {
  mode: ExecutionMode;
  address: string | null;
  sol: number;
  mUsdc: number;
}

export function deriveTradeMode({
  mode,
  address,
  sol,
  mUsdc,
}: TradeModeInput): TradeMode {
  if (mode === 'paper') return { kind: 'paper' };
  if (!address) return { kind: 'unconnected' };
  if (sol < 0.002) {
    return { kind: 'blocked', mode, address, reason: 'gas' };
  }
  if (mUsdc <= 0) {
    return { kind: 'blocked', mode, address, reason: 'musdc' };
  }
  if (mode === 'burner') {
    return { kind: 'burner', address };
  }
  return { kind: 'devnet', address };
}

const short = (a: string) => (a.length > 10 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a);

/**
 * Single status badge reflecting ONLY the active navbar ExecutionMode.
 */
export function TradeModeBadge({ mode, className = '' }: { mode: TradeMode; className?: string }) {
  const base =
    'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider';

  if (mode.kind === 'paper') {
    return (
      <span
        className={`${base} border-[#00F0FF]/50 bg-[#00F0FF]/10 text-[#00F0FF] ${className}`}
        title="Paper Wallet active: swaps are simulated in the browser, nothing is signed."
      >
        <FlaskConical className="h-3 w-3" /> Paper Wallet · Simulated
      </span>
    );
  }

  if (mode.kind === 'unconnected') {
    return (
      <span
        className={`${base} border-amber-400/50 bg-amber-400/10 text-amber-300 ${className}`}
        title="Devnet Wallet mode active — connect Phantom, Solflare, or WalletConnect in the navbar."
      >
        <Wallet className="h-3 w-3" /> Devnet Wallet · Connect to sign
      </span>
    );
  }

  if (mode.kind === 'devnet') {
    return (
      <span
        className={`${base} border-[#14F195]/50 bg-[#14F195]/10 text-[#14F195] ${className}`}
        title={`On-chain Solana Devnet signed by your wallet ${mode.address}`}
      >
        <Radio className="h-3 w-3" /> Devnet Wallet · {short(mode.address)}
      </span>
    );
  }

  if (mode.kind === 'burner') {
    return (
      <span
        className={`${base} border-amber-400/50 bg-amber-400/10 text-amber-300 ${className}`}
        title={`On-chain Solana Devnet signed by isolated local Burner keypair ${mode.address}`}
      >
        <Flame className="h-3 w-3" /> Burner Wallet · {short(mode.address)}
      </span>
    );
  }

  const isGas = mode.reason === 'gas';
  const modePrefix = mode.mode === 'burner' ? 'Burner' : 'Devnet';
  return (
    <span
      className={`${base} border-rose-400/50 bg-rose-500/10 text-rose-200 ${className}`}
      title={
        isGas
          ? `${modePrefix} wallet ${mode.address} needs Devnet SOL to pay gas.`
          : `${modePrefix} wallet ${mode.address} holds 0 mUSDC — claim from faucet.`
      }
    >
      {isGas ? <Fuel className="h-3 w-3" /> : <Droplets className="h-3 w-3" />}
      {modePrefix} · {isGas ? 'Needs SOL gas' : 'Needs mUSDC'}
    </span>
  );
}
