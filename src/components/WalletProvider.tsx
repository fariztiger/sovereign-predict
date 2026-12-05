'use client';

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { ConnectionProvider, WalletProvider } from '@solana/wallet-adapter-react';
import { WalletModalProvider } from '@solana/wallet-adapter-react-ui';
import { PhantomWalletAdapter, SolflareWalletAdapter } from '@solana/wallet-adapter-wallets';
import { HackathonWalletAdapter } from '@/lib/hackathonWalletAdapter';
import { ReownWalletAdapter } from '@/lib/reownWalletAdapter';
import { ExecutionModeProvider } from '@/lib/executionMode';
import { ClusterMode, RPC_ENDPOINTS } from '@/lib/constants';
import '@solana/wallet-adapter-react-ui/styles.css';

interface ClusterContextValue {
  cluster: ClusterMode;
  setCluster: (mode: ClusterMode) => void;
  endpoint: string;
}

const ClusterContext = createContext<ClusterContextValue>({
  cluster: 'devnet',
  setCluster: () => {},
  endpoint: RPC_ENDPOINTS.devnet[0],
});

export function useCluster() {
  return useContext(ClusterContext);
}

export function SolanaWalletProvider({ children }: { children: React.ReactNode }) {
  // Default to Solana Devnet so wallet-adapter matches our on-chain pm-AMM program!
  const [cluster, setCluster] = useState<ClusterMode>('devnet');
  const [origin, setOrigin] = useState<string>('');

  useEffect(() => {
    setOrigin(window.location.origin);
    // Purge any stale walletName == "Hackathon Wallet" saved from older builds
    // if the current session has NOT explicitly unlocked a judge passphrase.
    try {
      const savedWallet = window.localStorage.getItem('walletName');
      const hasJudge =
        Boolean(new URLSearchParams(window.location.search).get('judge')) ||
        Boolean(window.sessionStorage.getItem('sp-judge-token-v2'));
      if (savedWallet && savedWallet.includes('Hackathon Wallet') && !hasJudge) {
        window.localStorage.removeItem('walletName');
      }
    } catch {
      // ignore
    }
  }, []);

  const endpoint = useMemo(() => {
    if (origin) {
      return `${origin}/api/rpc?cluster=${cluster}`;
    }
    return RPC_ENDPOINTS[cluster][0];
  }, [cluster, origin]);

  const wallets = useMemo(
    () => [
      // WalletConnect via Reown AppKit: reaches any mobile/desktop wallet app.
      new ReownWalletAdapter(),
      // Injected-provider wallets.
      new PhantomWalletAdapter(),
      new SolflareWalletAdapter(),
      // Hidden Judge adapter — only connects if unlocked via passphrase / ?judge=
      new HackathonWalletAdapter(),
    ],
    []
  );

  const clusterCtx = useMemo(
    () => ({ cluster, setCluster, endpoint }),
    [cluster, endpoint]
  );

  return (
    <ClusterContext.Provider value={clusterCtx}>
      <ConnectionProvider endpoint={endpoint}>
        <WalletProvider wallets={wallets} autoConnect={false}>
          <WalletModalProvider>
            <ExecutionModeProvider>{children}</ExecutionModeProvider>
          </WalletModalProvider>
        </WalletProvider>
      </ConnectionProvider>
    </ClusterContext.Provider>
  );
}
