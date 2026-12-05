# Sovereign Protocol (`sovereignpredict`)

Consumer-first, institutional-grade Solana **Discovery → Execution** terminal built for the Solana Perps & Prediction Markets Hackathon.

## What’s New for the Solana Perps & Prediction Markets Hackathon

This hackathon build adds a strict, globally exclusive execution mode in the top navigation:

- **Devnet (default for a new browser):** your own Phantom, Solflare, or WalletConnect wallet signs real Solana Devnet transactions.
- **Burner:** an isolated local browser keypair, separate from any Judge wallet; fund with Devnet SOL and mUSDC.
- **Paper:** simulated off-chain execution. LMSR binaries and Mindshare Perps are paper-only; they never masquerade as on-chain fills.
- **Judge wallet:** hidden from public wallet choices until explicitly unlocked with an authorized `?judge=<passphrase>` URL or the discreet Judge Passphrase control inside Connect Wallet. The app does not auto-connect wallets. Never use a mainnet-funded key as a Judge demo key.

The `$PREDICT` pm-AMM arena is the on-chain prediction-market wedge: discover pools, inspect quotes, create markets, swap, provide liquidity, claim winnings, and inspect transaction receipts on Devnet. An on-chain execution error does not silently create an LMSR paper fill.

### Why `$PREDICT` pm-AMM vs CLOB / LMSR

The pm-AMM offers always-available pool execution without waiting for a matching counterparty, uniform LVR-aware pricing, time-decaying effective liquidity (`L_eff = L_0√(T−t)`), zero-fee YES↔NO flips, and a 50% creator fee split. CLOBs can be thin for long-tail questions; LMSR is useful for simulation and deterministic quoting but is not a substitute for this on-chain pool execution. Product UI estimates are labeled as modeled values; only Solscan/on-chain data is realized traction.

### Single-Mode Architecture

`ExecutionModeProvider` is the source of truth for the active mode. The navbar toggle switches exactly one of `devnet`, `burner`, and `paper`; balances, signer choice, funding controls, and simulated panels follow that selection. Devnet is the initial mode. The local Burner uses `sp-local-burner-v2`; the hidden Judge key uses a separate session-scoped store and is never a Burner fallback. See [`HACKATHON_GAP_AUDIT.md`](./HACKATHON_GAP_AUDIT.md) for the full hackathon/codebase gap audit and remaining submission risks.

### Built During the Hackathon (new work)

- Global exclusive execution-mode architecture, default Devnet mode, and mode-aware navbar wallet/balance/faucet UI.
- Publicly hidden Judge wallet with explicit passphrase/URL unlock and isolated Burner keypair storage.
- Removed silent Devnet-to-Paper binary fills; on-chain orders validate the active wallet’s mUSDC and sign the selected pm-AMM pool swap.
- Added non-blocking raw transaction submission and background confirmation for LP deposits and claims.
- Added live pool/TVL presentation and a pm-AMM rationale strip; modeled yield is explicitly not represented as realized fees.
- Gated off-chain Mindshare Perps and LMSR demo flows to Paper mode.

## Live Data & Architecture

- **Live Feeds & Enrichments:**
  - `GET /api/pumpfun/live`: DexScreener Solana boosted & active Pump.fun pair snapshot with automatic sandbox fallback.
  - `wss://pumpportal.fun/api/data`: Real-time Pump.fun token launch & graduation WebSocket stream (`PumpPortal WS` toggle).
  - `GET /api/pumpfun/enrich`: RugCheck risk summary + Solana RPC `getTokenLargestAccounts` / `getTokenSupply` + optional Solscan Pro v2 (`SOLSCAN_API_KEY`) holder & creator enrichment.
  - `GET /api/polymarket`: Polymarket Gamma API (`gamma-api.polymarket.com`) active 24h-volume markets with 1-click `Trade Arb` into LMSR binary markets.
  - `POST /api/rpc`: Hardened Solana Mainnet/Devnet JSON-RPC proxy + `POST /api/pm-amm/faucet` Devnet mUSDC faucet proxy.
- **`src/config/terms.ts` & `/glossary`:** Single source of truth for native trading terms (`Harvest`, `Ember Guard`, `Cooldown`, `Afterburn`, `Principal Pull`, `Burnout`, `Shock`, `Shock Test`, `Mindshare Score`, `Organic Co-Buy`, `Cabal Cluster`, `Alpha Confluence`, `Gate`, `Pillar`, `Lag`, `OG Pass`) with interactive hover tooltips.
- **`src/lib/exitEngine.ts` & `src/components/ExitPlanPanel.tsx`:** Collapsible Exit Plan inside `Place Order` (`Safe` / `Balanced` / `Aggressive`), `Harvest` clamped at `100`, `Ember Guard` with `< 3.5 pt` Shock gap warning, `Cooldown` entry lock, `Afterburn` peak trail, `Principal Pull` (`50%` at `2x`), live `Burnout` strip, **Shock Test** (`-3.5 / +3.5 / -7.0`) simulator, and Oracle Keeper trigger loop.
- **`src/lib/smartAlerts.ts` & `src/components/SmartAlertDrawer.tsx`:** Built-in & custom `[metric] [operator] [value] for [duration]` rules, per-alert cooldowns, Web Audio chime, and Telegram push (`POST /api/alerts/notify`).
- **`src/lib/screener/clusterDetector.ts` & `src/components/SmartMoneyPanel.tsx`:** Co-Buy & Cabal Cluster Detector (`0–100` score excluding CEX hot wallets) + Tracked Alpha Wallets + Helius webhook feed (`/api/webhooks/alpha`).
- **`src/components/PmAmmArena.tsx`:** On-chain Solana Devnet `$PREDICT pm-AMM` (`@pm-amm/sdk`) with global-mode signing, an isolated browser Burner, mUSDC faucet, and live pool quotes.
- **`src/lib/ogPass.ts` & `/api/og-pass`:** Sovereign OG Pass utility access (unlocked by default so all pro tools work out of the box, with optional on-chain Metaplex Core check).
- **`src/lib/opportunityScanner.ts` & `OpportunityRadar`:** one cross-engine ranking — Attention Alpha (5/5 Gates + organic co-buy), Prediction Arb (spread **net of 2 % fees + slippage**), and pm-AMM LP (`fee yield − expected LVR` → `+EV YIELD` badge). Rescan is live; every card is 1-click loadable.
- **`src/lib/riskCopilot.ts` & `OrderTicketCard`:** pre-trade guardrail (Gate fails, Cabal ≥ 65, 5x liquidation proximity), 1 % / 2 % / 5 % **Safe Size** auto-sizer from the stop distance, "Apply guard" and a max-loss-vs-target **payoff bar** on every ticket.
- **`src/lib/binaryGuard.ts`:** automatic binary take-profit / stop-loss (default +20¢ / −10¢) evaluated on every odds tick, logged to the Oracle Keeper.
- **Mobile UX:** `MobileBottomNav` (Discover / Markets / pm-AMM / Portfolio) + a floating live-PnL ticket pill, and `MobileTradeSheet` (slide-up ticket) so no execution control is ever off-screen. Dense tables become thumb-friendly cards below `md`.
- **`src/lib/pmAmmStore.ts`:** shared pm-AMM ledger + pool snapshot so the arena, ticket, radar and portfolio stay in sync. The main ticket now binds to the pool **selected in the arena**, never blindly `markets[0]`.
- **`PmAmmPaperDesk`:** shown only when the user explicitly selects global Paper mode. The Paper desk uses simulated receipts and never claims Devnet settlement.

## 60-Second Judge Demo Script

1. **Land** on the terminal and select **Paper** in the navbar for the simulated Mindshare/LMSR demo. The *Best Setups Right Now* radar is the first card: three ranked setups (Attention Alpha, Prediction Arb, +EV pm-AMM liquidity) with Conviction / Safety scores.
2. Tap the **Paper Demo** bar's **step 1** (or any radar card) — the best Gate-passing signal loads into the ticket. On a phone the ticket slides up; on desktop it is the sticky right rail.
3. Tap **1 % risk** under *Safe size*. Amount, max loss and the red/green **payoff bar** update from the stop distance.
4. Open **Exit Plan → Shock Test** to see −3.5 / +3.5 / −7.0 outcomes before committing.
5. Hit **Long mindshare · guard armed**. The Oracle Keeper starts watching; the pill/Portfolio shows live PnL.
6. Switch to **Portfolio**: all three engines (Mindshare perps, LMSR binaries with auto take-profit/stop-loss, pm-AMM Devnet receipts) on one full-width dashboard, plus the keeper log.
7. Select **Devnet** in the navbar, open **pm-AMM**, choose a live pool, then create or trade and verify the transaction on Solscan. Choose **Paper** explicitly only for the simulated demo path.
8. Try **Smart-Money Radar → Hedge $TOKEN** on a Cabal cluster: it arms a **SHORT at 2x with a Safe exit plan**, instead of nudging you long.

> Paper balances are simulated; on-chain demo transactions use Devnet assets only. Do not connect a mainnet wallet for this demo.

## Plain-English Onboarding

Native fire terms now carry a plain-English translation everywhere
(`Harvest · Take Profit`, `Ember Guard · Stop Loss`, `Burnout · Liquidation`, …)
via `src/config/terms.ts → plain` and the tap-friendly `TermBadge`. The old
hover-only tooltips are now tap-to-open with viewport-safe placement on phones.

## Standalone Repo & Vercel Deployment Guide

1. **Install & Build Locally:**
   ```bash
   npm install   # .npmrc sets legacy-peer-deps=true for you
   npm run build
   npm run start
   ```
2. **Environment Variables:**
   - Set `SOLANA_RPC_URL`, `SOLANA_DEVNET_RPC_URL` (Helius recommended), `SOLSCAN_API_KEY` (optional Solscan Pro v2 token holder & alpha wallet enrichment), and optionally `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `HELIUS_WEBHOOK_SECRET`, `NEXT_PUBLIC_SITE_URL` in Vercel.
   - `NEXT_PUBLIC_SITE_URL` is baked into Blink action URLs, the OG image and receipt links. Set it to the exact production origin (for example `https://tsp-sp.vercel.app` or the active deployment domain) and redeploy.
3. **`vercel.json` — manual deploys only:**
   - `"git": { "deploymentEnabled": false }` — this repo **never** auto-builds on push, on purpose. A day of small fixes cannot burn the Hobby plan's daily build quota.
   - Ship with `vercel --prod` (or the Vercel dashboard **Deploy** button). Never re-enable `deploymentEnabled` without a reason.
   - Production domain: set `NEXT_PUBLIC_SITE_URL` to the active deployment domain; fallback is **https://tsp-sp.vercel.app**.
   - Set `SOLANA_DEVNET_RPC_URL` (Helius recommended) so the pm-AMM arena and Blink actions resolve pools reliably in production.
4. **Judge wallet (optional, restricted demo path):**
   - `DEMO_WALLET_SECRET_KEY`, `DEMO_WALLET_PUBLIC_KEY`, and `DEMO_WALLET_ACCESS_TOKEN` are for a **Devnet-only** wallet. The API returns no key unless the required access token is configured and matched. Never use a mainnet key.
   - The adapter is not auto-connected and is omitted from the public chooser until an authorized `?judge=<passphrase>` URL or explicit hidden passphrase unlock succeeds.
   - The key is held in the active tab’s session storage after unlock; it is isolated from the local Burner key and is never the default signer. The server returns the key to an authorized browser, so keep the passphrase private and do not treat this demo mechanism as production custody.
5. **Wallet providers:** WalletConnect via Reown AppKit, Phantom, Solflare, and the hidden Judge adapter are available through the wallet chooser. Wallet selection is used only in Devnet mode; Burner and Paper execution are separate modes.
   Requires `NEXT_PUBLIC_REOWN_PROJECT_ID`; if absent, WalletConnect is hidden.
6. **Lint Note:**
   - Type-checking is verified via `npx tsc --noEmit`. ESLint (`next lint`) is not pre-configured with an `.eslintrc.json` file; `npm run build` compiles and validates TypeScript cleanly.
