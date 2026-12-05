# Solana Perps & Prediction Markets Hackathon — Gap Audit

**Audit date:** 2026-12-05  
**Submission deadline:** 2026-12-08 at 4:00pm ET (official hackathon page)  
**Repository:** Sovereign Predict · `arena/a151f2de-sovereign-predict`  
**Scope:** hackathon fit, execution-mode architecture, wallet safety, on-chain pm-AMM integration, demo clarity, and submission readiness.

## Executive summary

Sovereign Predict has a credible product wedge: a Solana-native prediction-market terminal with live Devnet `$PREDICT pm-AMM` pools, market creation, swaps, liquidity, and claim flows. Its strongest hackathon fit is the Spark/pm-AMM bounty, provided the team can show verifiable on-chain use and plainly separate new hackathon work from the pre-existing product.

The principal product bug was execution ambiguity: the UI mixed Paper LMSR, a shared prefilled Judge key, a local burner, and connected wallets. In particular, some on-chain order failures silently created simulated fills. The refactor establishes one global mode (`Devnet`, `Burner`, or `Paper`), makes Devnet the fresh-user default, isolates the Judge key behind explicit unlock, and removes the automatic paper-fill fallback from on-chain binary execution.

**Important remaining submission risk:** the UI can report live pool count and indexed TVL, but it does not yet provide a durable public analytics proof page for unique traders, on-chain volume, realized fees, or daily LVR/fee yield. Modeled estimates are now labeled as estimates; do not present them as realized traction. Gather and link real chain data before submission.

## Hackathon criteria fit

### Main track — product, execution, and Solana rationale

- **Product/problem:** bring prediction-market discovery, pool analytics, and trading into one terminal. The user-facing problem and target trader should be stated explicitly in the submission narrative.
- **End-to-end demo:** the pm-AMM arena supports live Devnet pool discovery, selection, quote preview, trading, liquidity, market creation, claims, and shareable transaction receipts. The demo should be performed in Devnet or explicitly marked Paper.
- **Why Solana:** atomic swaps/market creation, low-fee fast settlement, wallet interoperability, and public verifiability are a stronger fit for the on-chain pm-AMM than the off-chain Mindshare Perps simulator.
- **Quality of execution:** single-mode UX, explicit signer ownership, no silent paper fallback, and mode-specific balances now clarify what is signed and what is simulated.
- **New work clarity:** the repository history is squashed; the README now documents the hackathon additions rather than relying on git history to communicate novelty.

### Sponsor bounty — `$PREDICT` pm-AMM / Spark

- **Core product integration:** the pm-AMM is a first-class arena, not only a linked mock. Swaps, LP deposits, claims, and pool creation route through `@pm-amm/sdk` and Solana Devnet.
- **Traction:** current live pool count and indexed TVL are shown from fetched on-chain markets. Per-pool fee/LVR figures are modeled estimates. **Missing:** a public, durable source of unique traders, swaps, volume, realized protocol/creator/LP fees, and time-series history.
- **Why pm-AMM:** the UI and README explain uniform LVR pricing, effective-liquidity decay `L_eff = L_0√(T−t)`, 0% YES↔NO flip fee, and the 50% creator fee split. Confirm exact current program fee and formula against the deployed program before final submission.
- **Depth of integration:** transaction construction includes heavy compute budget and the idempotent swap ATA setup; LP/claim flows are sent as raw transactions with background confirmation.
- **Product today:** live Devnet demo is the evidence; avoid describing paper paths as on-chain or using simulated receipts as traction.

## Findings and implementation status

| Priority | Finding | Status |
|---|---|---|
| P0 | Multiple independent mode controls allowed Devnet, Burner, and Paper UI/state to overlap. | **Fixed:** global execution context plus navbar 3-way exclusive segmented toggle, default `devnet`. |
| P0 | Public UI exposed a prefilled Hackathon wallet and legacy resolver paths could reuse its key as a burner. | **Fixed:** Judge wallet is hidden until explicit passphrase / `?judge=` unlock; `DEMO_WALLET_ACCESS_TOKEN` is mandatory and the API fails closed if unset/mismatched; new isolated Burner storage key; legacy shared keys purged; wallet auto-connect disabled. |
| P0 | On-chain binary swap failures could fall back to paper LMSR and report a fill that was not on-chain. | **Fixed:** Paper executes LMSR only; Devnet/Burner validate active mUSDC/SOL, sign a selected pm-AMM swap, and report failure without a paper fill. Confirmation runs in the background. |
| P1 | Arena duplicated paper/signer toggles and offered Hackathon/Burner/adapter controls in its header. | **Fixed:** arena consumes global mode; signer is derived from active mode; wallet choice remains in the navbar chooser; Paper desk is rendered only in Paper mode. |
| P1 | Portfolio and funding panels could display stale or unrelated wallet details. | **Fixed:** panel visibility and wallet address now follow the active mode; Paper hides on-chain wallet panels. |
| P1 | Mindshare Perps and Quick Start are off-chain simulations but could be used while Devnet/Burner was active. | **Mitigated:** Perps execution is Paper-only; Quick Start labels and disables simulated steps outside Paper, with an explicit switch action. |
| P1 | LP deposit and claim used blocking SDK send/confirmation path. | **Fixed:** those actions build `CU.HEAVY` transactions, send raw, and confirm asynchronously. |
| P1 | Site fallback could make Blink/share links use a mismatched Vercel domain. | **Fixed:** default now uses `https://tsp-sp.vercel.app`; continue setting `NEXT_PUBLIC_SITE_URL` per production deployment. |
| P1 | `actions.json` advertises a mainnet chain ID while the pm-AMM Action defaults to Devnet. | **Fixed:** `actions.json` advertises both Devnet and Mainnet, matching the pm-AMM Action’s Devnet default/optional Mainnet and the crowdfunding Action’s Mainnet route; per-action headers remain cluster-specific. |
| P1 | Traction display is not a public evidence/analytics page and does not establish unique users, volume, or realized fees. | **Open:** add/index aggregate analytics and link the source of truth; label all estimates. |
| P2 | Mindshare Perps and LMSR prediction markets are simulated, not Solana contracts. | **Disclosed / gated:** execution is Paper-only. Avoid implying these modules settle on-chain in copy/screenshots. |
| P2 | Automated test coverage is thin; there are no dedicated regression tests for mode isolation or signing behavior. | **Open:** add unit/integration tests (especially judge/burner isolation and failed-swap no-fallback). |
| P1 | Dependency audit during install reported 72 advisories (13 low, 19 moderate, 39 high, 1 critical). | **Open:** review `npm audit` output; prioritize production-path issues and upgrade safely without forcing breaking majors. |
| P2 | README previously described the Judge wallet as a one-tap public option and Paper desk as an automatic RPC fallback. | **Fixed:** updated documentation distinguishes hidden Judge access, explicit Paper mode, and on-chain execution. |

## Architecture now in place

- `src/lib/executionMode.tsx`: global `'devnet' | 'burner' | 'paper'` state, selected wallet/keypair, active address, balance refresh, and explicit Judge unlock state.
- `src/lib/demoWallet.ts`: session-scoped Judge-only loader; it never fetches the demo key until an authorized URL token or explicit passphrase unlock is supplied.
- `src/lib/pmAmmBurner.ts`: isolated browser Burner keypair (`sp-local-burner-v2`), with no Judge fallback.
- `HeaderBar` / `ModeSwitcher`: one 3-option segmented toggle; mode-appropriate balance and wallet/faucet actions only.
- `WalletChooser`: regular wallet options plus a discreet Judge passphrase disclosure at the bottom; the Judge option is absent until unlocked.
- `TradingTerminal`: Paper LMSR or Devnet/Burner pm-AMM path; no silent simulated fallback on a chain error.
- `PmAmmArena`: active global signer, Paper desk only in Paper mode, and raw LP/claim transactions with background confirmation.

## Submission-ready checklist

1. Capture a short demo with the navbar clearly showing **Devnet** and a real Solscan-confirmed pool swap/market creation. Do not include a private Judge passphrase in a recording or public URL.
2. Provide a public repo, demo link, and a “built during hackathon” changelog (README included).
3. Add real on-chain traction totals: unique wallets, trade count, volume, realized fees and creator share, with a queryable source/refresh timestamp.
4. Reconcile Blink Action chain metadata with the endpoint cluster; test in a Solana Actions-compatible client.
5. State that Mindshare Perps and LMSR remain paper simulations; make `$PREDICT` pm-AMM the explicit on-chain wedge.
6. Confirm final UI behavior on desktop and mobile, and re-run TypeScript plus production build after the final UI edits.
