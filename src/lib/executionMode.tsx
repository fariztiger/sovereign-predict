'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Connection, Keypair, PublicKey } from '@solana/web3.js';
import { useWallet } from '@solana/wallet-adapter-react';
import {
  BurnerBalances,
  fetchBurnerBalances,
  getOrCreateBurnerKeypair,
  resetBurnerKeypair,
} from '@/lib/pmAmmBurner';
import {
  hasUnlockedJudgeSession,
  loadJudgeKeypairIfUnlocked,
  lockDemoWallet,
  unlockDemoWallet,
} from '@/lib/demoWallet';

/**
 * Single Global Execution Mode
 *
 * Strictly ONE active mode at any time across the entire terminal:
 *  - `devnet` (DEFAULT): user's own connected wallet (Phantom / Solflare / WalletConnect),
 *    or hidden Judge wallet ONLY when explicitly unlocked via `?judge=` or secret passphrase.
 *  - `burner`: isolated throwaway browser `Keypair` (`sp-local-burner-v2`) — never touches
 *    the Hackathon demo key.
 *  - `paper`: 100% simulated off-chain execution with virtual paper cash (`$2,500`).
 */
export type ExecutionMode = 'devnet' | 'burner' | 'paper';

const MODE_STORAGE_KEY = 'sp-execution-mode-v1';

export interface ExecutionModeContextValue {
  mode: ExecutionMode;
  setMode: (next: ExecutionMode) => void;

  /** Local throwaway burner keypair (used ONLY when mode === 'burner'). */
  burnerKeypair: Keypair | null;
  regenerateBurner: () => Keypair;

  /** Hidden Judge/Hackathon wallet state (never loaded or shown unless unlocked). */
  judgeUnlocked: boolean;
  judgeKeypair: Keypair | null;
  unlockJudge: (passphrase: string) => Promise<boolean>;
  lockJudge: () => void;

  /** Active on-chain public key for `devnet` or `burner` (`null` in `paper` or unconnected `devnet`). */
  activeOnChainPubkey: PublicKey | null;
  /** Human label for who is signing on-chain right now. */
  activeSignerLabel: string;
  /** On-chain Devnet SOL + mUSDC balances for `activeOnChainPubkey`. */
  onChainBalances: BurnerBalances;
  balancesLoading: boolean;
  refreshOnChainBalances: () => Promise<void>;

  /** Shared Devnet RPC connection (proxied via /api/rpc?cluster=devnet). */
  devnetConnection: Connection;
}

const ExecutionModeContext = createContext<ExecutionModeContextValue | null>(null);

export function ExecutionModeProvider({ children }: { children: React.ReactNode }) {
  const wallet = useWallet();

  // Default is ALWAYS 'devnet' (Own Wallet) per architecture policy.
  const [mode, setModeState] = useState<ExecutionMode>('devnet');
  const [burnerKeypair, setBurnerKeypair] = useState<Keypair | null>(null);
  const [judgeUnlocked, setJudgeUnlocked] = useState(false);
  const [judgeKeypair, setJudgeKeypair] = useState<Keypair | null>(null);
  const [onChainBalances, setOnChainBalances] = useState<BurnerBalances>({
    sol: 0,
    mUsdc: 0,
  });
  const [balancesLoading, setBalancesLoading] = useState(false);

  const devnetConnection = useMemo(() => {
    const endpoint =
      typeof window !== 'undefined'
        ? `${window.location.origin}/api/rpc?cluster=devnet`
        : 'https://api.devnet.solana.com';
    return new Connection(endpoint, 'confirmed');
  }, []);

  // Hydrate persisted mode & local burner on client mount.
  // Never fetches `/api/demo/wallet` unless `?judge=` or session token is already present!
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(MODE_STORAGE_KEY);
      if (saved === 'devnet' || saved === 'burner' || saved === 'paper') {
        setModeState(saved);
      }
    } catch {
      // ignore storage restrictions
    }

    setBurnerKeypair(getOrCreateBurnerKeypair());

    if (hasUnlockedJudgeSession()) {
      void loadJudgeKeypairIfUnlocked().then((kp) => {
        if (kp) {
          setJudgeKeypair(kp);
          setJudgeUnlocked(true);
        }
      });
    }
  }, []);

  const setMode = useCallback((next: ExecutionMode) => {
    setModeState(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(MODE_STORAGE_KEY, next);
      } catch {
        // ignore
      }
    }
  }, []);

  const regenerateBurner = useCallback((): Keypair => {
    const fresh = resetBurnerKeypair();
    setBurnerKeypair(fresh);
    return fresh;
  }, []);

  const unlockJudge = useCallback(
    async (passphrase: string): Promise<boolean> => {
      const kp = await unlockDemoWallet(passphrase);
      if (!kp) return false;
      setJudgeKeypair(kp);
      setJudgeUnlocked(true);
      // Automatically ensure we are in Devnet mode so the unlocked judge wallet is ready
      setMode('devnet');
      return true;
    },
    [setMode]
  );

  const lockJudge = useCallback(() => {
    lockDemoWallet();
    setJudgeKeypair(null);
    setJudgeUnlocked(false);
    if (wallet.wallet?.adapter.name === 'Hackathon Wallet') {
      void wallet.disconnect().catch(() => undefined);
    }
  }, [wallet]);

  const activeOnChainPubkey: PublicKey | null = useMemo(() => {
    if (mode === 'paper') return null;
    if (mode === 'burner') return burnerKeypair?.publicKey ?? null;
    // mode === 'devnet'
    if (wallet.connected && wallet.publicKey) {
      return wallet.publicKey;
    }
    if (judgeUnlocked && judgeKeypair) {
      return judgeKeypair.publicKey;
    }
    return null;
  }, [mode, burnerKeypair, wallet.connected, wallet.publicKey, judgeUnlocked, judgeKeypair]);

  const activeSignerLabel = useMemo(() => {
    if (mode === 'paper') return 'Paper Simulator (Off-chain)';
    if (mode === 'burner') return 'Local Burner Keypair (Devnet)';
    if (wallet.connected && wallet.publicKey) {
      return `${wallet.wallet?.adapter.name ?? 'Connected Wallet'} (Devnet)`;
    }
    if (judgeUnlocked && judgeKeypair) {
      return 'Judge Demo Wallet (Devnet)';
    }
    return 'No Wallet Connected';
  }, [mode, wallet.connected, wallet.publicKey, wallet.wallet, judgeUnlocked, judgeKeypair]);

  const refreshOnChainBalances = useCallback(async () => {
    if (!activeOnChainPubkey) {
      setOnChainBalances({ sol: 0, mUsdc: 0 });
      return;
    }
    setBalancesLoading(true);
    try {
      const next = await fetchBurnerBalances(devnetConnection, activeOnChainPubkey);
      setOnChainBalances(next);
    } catch {
      // keep last known balances if RPC transiently fails
    } finally {
      setBalancesLoading(false);
    }
  }, [activeOnChainPubkey, devnetConnection]);

  useEffect(() => {
    void refreshOnChainBalances();
    if (!activeOnChainPubkey) return;
    const id = window.setInterval(() => void refreshOnChainBalances(), 30_000);
    return () => window.clearInterval(id);
  }, [activeOnChainPubkey, refreshOnChainBalances]);

  const value = useMemo<ExecutionModeContextValue>(
    () => ({
      mode,
      setMode,
      burnerKeypair,
      regenerateBurner,
      judgeUnlocked,
      judgeKeypair,
      unlockJudge,
      lockJudge,
      activeOnChainPubkey,
      activeSignerLabel,
      onChainBalances,
      balancesLoading,
      refreshOnChainBalances,
      devnetConnection,
    }),
    [
      mode,
      setMode,
      burnerKeypair,
      regenerateBurner,
      judgeUnlocked,
      judgeKeypair,
      unlockJudge,
      lockJudge,
      activeOnChainPubkey,
      activeSignerLabel,
      onChainBalances,
      balancesLoading,
      refreshOnChainBalances,
      devnetConnection,
    ]
  );

  return (
    <ExecutionModeContext.Provider value={value}>{children}</ExecutionModeContext.Provider>
  );
}

export function useExecutionMode(): ExecutionModeContextValue {
  const ctx = useContext(ExecutionModeContext);
  if (!ctx) {
    throw new Error('useExecutionMode must be used inside <ExecutionModeProvider>');
  }
  return ctx;
}
