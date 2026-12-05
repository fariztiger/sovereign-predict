'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useWallet } from '@solana/wallet-adapter-react';
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Copy,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react';
import { HACKATHON_WALLET_NAME } from '@/lib/hackathonWalletAdapter';
import { REOWN_WALLET_NAME } from '@/lib/reownWalletAdapter';
import { isReownConfigured } from '@/lib/reownAppKit';
import { useExecutionMode } from '@/lib/executionMode';

interface WalletChooserProps {
  open: boolean;
  onClose: () => void;
}

type WalletId = 'reown' | 'mwa' | 'phantom' | 'solflare' | 'hackathon';

interface WalletOption {
  id: WalletId;
  label: string;
  hint: string;
  adapterName?: string;
  glyph: string;
}

const OPTIONS: WalletOption[] = [
  {
    id: 'reown',
    label: 'WalletConnect',
    hint: 'Phantom, Solflare, Trust, Backpack — connect, sign, come back',
    adapterName: REOWN_WALLET_NAME,
    glyph: '🔗',
  },
  {
    id: 'mwa',
    label: 'Wallet app on this phone',
    hint: 'Phantom / Solflare via Solana Mobile Wallet Adapter',
    adapterName: 'Mobile Wallet Adapter',
    glyph: '📲',
  },
  {
    id: 'phantom',
    label: 'Phantom',
    hint: 'Detected in this browser — connects and signs right here',
    adapterName: 'Phantom',
    glyph: '👻',
  },
  {
    id: 'solflare',
    label: 'Solflare',
    hint: 'Detected in this browser — connects and signs right here',
    adapterName: 'Solflare',
    glyph: '🔥',
  },
  {
    id: 'hackathon',
    label: 'Judge Demo Wallet',
    hint: 'Unlocked via judge passphrase · Devnet demo key',
    adapterName: HACKATHON_WALLET_NAME,
    glyph: '⚡',
  },
];

export function WalletChooser({ open, onClose }: WalletChooserProps) {
  const { wallets, publicKey, connected, connecting, select, connect, disconnect, wallet } =
    useWallet();
  const { judgeUnlocked, judgeKeypair, unlockJudge, lockJudge, setMode } = useExecutionMode();

  const [busy, setBusy] = useState<WalletId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [mounted, setMounted] = useState(false);

  // Hidden Judge Passphrase disclosure
  const [judgeDrawerOpen, setJudgeDrawerOpen] = useState(false);
  const [judgePassInput, setJudgePassInput] = useState('');
  const [judgeUnlocking, setJudgeUnlocking] = useState(false);

  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const connectedRef = useRef(false);
  const walletRef = useRef(wallet);
  const attemptedRef = useRef(false);
  const connectingRef = useRef(false);

  useEffect(() => {
    connectedRef.current = connected;
    connectingRef.current = connecting;
    walletRef.current = wallet;
  }, [connected, connecting, wallet]);

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const isMobile = useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    return /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent);
  }, []);

  const readiness = useMemo(() => {
    const map = new Map<string, string>();
    for (const entry of wallets) map.set(entry.adapter.name, entry.readyState);
    return map;
  }, [wallets]);

  const clearTimer = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (connected && open && attemptedRef.current) {
      clearTimer();
      setBusy(null);
      setError(null);
      attemptedRef.current = false;
      const t = setTimeout(onClose, 300);
      return () => clearTimeout(t);
    }
  }, [connected, open, onClose, clearTimer]);

  useEffect(() => {
    if (!open) {
      clearTimer();
      setBusy(null);
      setError(null);
      attemptedRef.current = false;
      setJudgeDrawerOpen(false);
      setJudgePassInput('');
    }
  }, [open, clearTimer]);

  if (!open) return null;

  const handleSelect = (option: WalletOption) => {
    setError(null);
    attemptedRef.current = true;

    if (option.id === 'reown' && option.adapterName) {
      select(option.adapterName as never);
      setTimeout(onClose, 350);
      setTimeout(() => {
        if (
          walletRef.current?.adapter.name === REOWN_WALLET_NAME &&
          !connectedRef.current &&
          !connectingRef.current
        ) {
          void connect().catch(() => undefined);
        }
      }, 1200);
      return;
    }

    if (!option.adapterName) return;

    setBusy(option.id);
    select(option.adapterName as never);
    setTimeout(() => {
      const name = option.adapterName;
      if (
        !connectedRef.current &&
        !connectingRef.current &&
        walletRef.current?.adapter.name === name
      ) {
        void connect().catch(() => undefined);
      }
    }, 1200);
    clearTimer();
    timeoutRef.current = setTimeout(() => {
      setBusy(null);
      setError(`${option.label} did not respond. Try WalletConnect or switch to Burner Mode in the navbar.`);
    }, 9000);
  };

  const handleJudgeUnlock = async () => {
    if (!judgePassInput.trim()) return;
    setJudgeUnlocking(true);
    setError(null);
    const ok = await unlockJudge(judgePassInput.trim());
    setJudgeUnlocking(false);
    if (!ok) {
      setError('Invalid judge passphrase. Connect your own wallet or switch to Burner/Paper mode.');
      return;
    }
    // Select & connect HackathonWalletAdapter seamlessly now that it is unlocked
    attemptedRef.current = true;
    select(HACKATHON_WALLET_NAME as never);
    setTimeout(() => {
      void connect().catch(() => undefined);
      onClose();
    }, 250);
  };

  // Hackathon Wallet is COMPLETELY HIDDEN unless judgeUnlocked is true!
  const visible = OPTIONS.filter((o) => {
    if (o.id === 'hackathon') return judgeUnlocked;
    if (o.id === 'reown') return isReownConfigured();
    if (o.id === 'mwa') return readiness.has('Mobile Wallet Adapter');
    return readiness.get(o.adapterName ?? '') === 'Installed';
  });

  if (!mounted) return null;

  const activeAddress =
    connected && publicKey
      ? publicKey.toBase58()
      : judgeUnlocked && judgeKeypair
        ? judgeKeypair.publicKey.toBase58()
        : null;

  const sheet = (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Connect Devnet Wallet"
    >
      <div
        role="presentation"
        onClick={onClose}
        className="absolute inset-0 bg-black/75 backdrop-blur-sm"
      />

      <div className="sp-sheet relative max-h-[88vh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-3xl border border-white/10 bg-[#0B0A16] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#14F195]/35 bg-[#14F195]/10 px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wider text-[#14F195]">
              Devnet Wallet Mode
            </div>
            <h2 className="mt-1.5 text-sm font-bold text-white">Connect your Solana wallet</h2>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
              {isMobile
                ? 'Use WalletConnect to sign from any mobile wallet app and return here.'
                : 'Connect Phantom, Solflare, or scan with WalletConnect to sign on Solana Devnet.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close wallet chooser"
            className="rounded-lg border border-white/15 p-1.5 text-slate-300 active:scale-95"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {activeAddress && (
          <div className="mb-3 rounded-xl border border-[#14F195]/35 bg-[#14F195]/10 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#14F195]">
                  <Check className="h-3 w-3" />{' '}
                  {connected
                    ? `${wallet?.adapter.name ?? 'Wallet'} connected`
                    : 'Judge Demo Wallet unlocked'}
                </div>
                <div className="truncate font-mono text-[11px] text-slate-200">{activeAddress}</div>
              </div>
              <div className="flex shrink-0 gap-1">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(activeAddress);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1400);
                    } catch {
                      // clipboard blocked
                    }
                  }}
                  className="rounded-lg border border-white/15 p-1.5 text-slate-200 active:scale-95"
                  aria-label="Copy wallet address"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-[#14F195]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (judgeUnlocked) lockJudge();
                    void disconnect();
                    onClose();
                  }}
                  className="rounded-lg border border-rose-400/30 px-2 py-1.5 text-[10px] font-semibold text-rose-200 active:scale-95"
                >
                  Disconnect
                </button>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="mb-3 flex items-start gap-1.5 rounded-xl border border-amber-400/35 bg-amber-400/10 p-2.5 text-[10.5px] leading-snug text-amber-100">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-1.5">
          {visible.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs text-slate-300">
              No browser wallet extension detected in this tab. Install Phantom or Solflare, or
              switch the navbar toggle to{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('burner');
                  onClose();
                }}
                className="font-bold text-amber-300 underline"
              >
                Burner Wallet
              </button>{' '}
              or{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('paper');
                  onClose();
                }}
                className="font-bold text-[#00F0FF] underline"
              >
                Paper Wallet
              </button>
              .
            </div>
          ) : (
            visible.map((option) => {
              const state = option.adapterName ? readiness.get(option.adapterName) : undefined;
              const installed = state === 'Installed';
              const isActive = connected && wallet?.adapter.name === option.adapterName;
              return (
                <div
                  key={option.id}
                  className={`rounded-xl border ${
                    option.id === 'hackathon'
                      ? 'border-[#00F0FF]/45 bg-[#00F0FF]/10'
                      : 'border-white/10 bg-white/[0.03]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelect(option)}
                    disabled={busy !== null && busy !== option.id}
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition active:scale-[0.99] disabled:opacity-50"
                  >
                    <span className="text-lg leading-none" aria-hidden="true">
                      {option.glyph}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-[12.5px] font-bold text-white">
                        {option.label}
                        {installed && (
                          <span className="rounded-full bg-[#14F195]/15 px-1.5 text-[9px] font-semibold text-[#14F195]">
                            detected
                          </span>
                        )}
                        {option.id === 'hackathon' && (
                          <span className="rounded-full bg-[#00F0FF]/15 px-1.5 text-[9px] font-semibold text-[#00F0FF]">
                            unlocked
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 block truncate text-[10.5px] text-slate-400">
                        {option.hint}
                      </span>
                    </span>
                    <span className="shrink-0 text-slate-400">
                      {busy === option.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : isActive ? (
                        <Check className="h-4 w-4 text-[#14F195]" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </span>
                  </button>
                </div>
              );
            })
          )}
        </div>

        <p className="mt-3 flex items-start gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] p-2 text-[10px] leading-snug text-slate-400">
          <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-[#14F195]" />
          <span>
            Switch your wallet network to <strong>Solana Devnet</strong> when signing pm-AMM pools.
            Want zero wallet setup? Use the navbar mode switcher to pick{' '}
            <strong className="text-amber-300">Burner</strong> or{' '}
            <strong className="text-[#00F0FF]">Paper</strong>.
          </span>
        </p>

        {/* Subtle hidden Judge Passphrase disclosure at the very bottom */}
        {!judgeUnlocked && (
          <div className="mt-2.5 border-t border-white/5 pt-2">
            {!judgeDrawerOpen ? (
              <button
                type="button"
                onClick={() => setJudgeDrawerOpen(true)}
                className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-500 transition hover:text-slate-300"
              >
                <KeyRound className="h-3 w-3" />
                Have a hackathon judge access code?
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Lock className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-500" />
                  <input
                    type="password"
                    autoComplete="off"
                    value={judgePassInput}
                    onChange={(e) => setJudgePassInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleJudgeUnlock();
                    }}
                    placeholder="Enter judge passphrase…"
                    className="w-full rounded-lg border border-white/15 bg-black/50 py-1.5 pl-7 pr-2 font-mono text-[11px] text-white placeholder:text-slate-500 focus:border-[#00F0FF]/60 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleJudgeUnlock()}
                  disabled={judgeUnlocking || !judgePassInput.trim()}
                  className="rounded-lg bg-[#00F0FF]/20 px-2.5 py-1.5 font-mono text-[10px] font-bold text-[#00F0FF] disabled:opacity-50"
                >
                  {judgeUnlocking ? '…' : 'Unlock'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return createPortal(sheet, document.body);
}

const short = (value: string) => `${value.slice(0, 4)}…${value.slice(-4)}`;
export { short as shortenAddress };
