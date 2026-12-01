# Funded Accounts: rules, stages, plans, forecast, scorecard — Implementation Plan

**Goal:** see the spec. **Spec:** `docs/superpowers/specs/2026-11-30-funded-accounts-rules-and-plans-design.md`
**Execution:** native (inline), shipped to main stage by stage. Checks per stage: `npx tsc --noEmit -p tsconfig.app.json`,
`npx vitest run`, `npm run build`, `npx eslint src` (baseline 26 problems).

## Global constraints
- Accounts without `rules` behave exactly as before (Apex calculations), except live-session trades now count.
- No SQL. New fields are optional JSONB.
- Simulator and Prop Firm EV pages are not changed, except an optional starting-state parameter in the engine
  that leaves existing results identical (existing tests must still pass unchanged).
- Component files export components only (react-refresh lint rule); helpers live in `.ts` files.

## Stage 1 — firm rules, stages, fees, payouts, copy size, live-session fix
1. `src/utils/apex-payout.ts`: `computeCurrentCycle(account, trades, liveSessionIds = new Set())` counts trades with
   no session or a live session id; P&L per account via `accountTradePL`. Callers (`useApexPayoutStatus`,
   `LiveTradingSessionPage`) pass live session ids. `useApexPayoutStatus` only handles accounts without `rules`.
   Test: a live-session trade counts, a backtest-session trade doesn't.
2. `src/types/apex-account.ts`: optional fields from the spec; `FeeEntry {id, date, kind, amount}`,
   `PayoutEntry {id, date, gross}`. `src/types/trade.ts`: `accountPL?: Record<string, number>`.
3. `src/utils/funded-tracker.ts`: `accountTradePL(trade, account)`, `accountTrades(account, trades, liveIds)`,
   `trackAccount(account, trades, liveIds): TrackedAccount` — replays days through `SimAccount` with the stage's rules,
   withdraws payouts on their dates, and returns balance/floor/room/locked/touchedFloor, eval progress
   (profit, target, days, best day %, passed-ready reasons) or funded cycle (qualifying days, cycle profit, payout
   goal, target balance, available payout, ready reasons), fees and payout totals. Tests: EOD floor example, a payout
   lowers the balance and starts a new cycle, eval pass readiness with best-day rule, copy size and override.
4. `src/components/funded/`: `FirmAccountForm` (firm picker, label, stage, opening balance/floor, copy size, rule
   editor reuse `SetupEditor`), `FirmAccountCard`, `FirmAccountDetail` (fees log, payout log, Passed → Funded,
   mark blown/completed). `ApexAccountsPage`: "Add Account" opens the firm form (legacy form stays for editing old
   accounts, with a "Switch to firm rules" button).
5. `TradeForm`: when 2+ accounts are ticked, optional exact $ per account.

## Stage 2 — plan on the account
- `AccountPlan {strategy, evalPlan, qualify, odds}` copied from the simulator's saved inputs (`rorSim.inputs` in
  localStorage, falling back to defaults). Picker in the form; card shows "Plan says next: risk $X to make $Y"
  using the same plan-selection rules as `runFunded` (exported helper).

## Stage 3 — forecast
- Engine: optional start state for `runEval` / `runFunded` (balance, floor, high, locked, payouts taken, cycle
  days/profit/best/wins, eval best day and days). Default = today's behaviour; existing tests unchanged plus a test
  that a fresh start state gives identical results to no start state for the same seed.
- `src/utils/funded-forecast.ts`: `forecastAccount(tracked, plan, odds, runs, seed)`. Odds from live trades
  (`tradesToDays` + `edgeStats`), all live trades or this account's only.

## Stage 4 — scorecard
- `src/utils/funded-scorecard.ts`: group rule-based accounts by plan; real rates with Wilson ranges; prediction via
  `summarize()` with the account's rules, plan and live odds. `FundedScorecard` component on the page.
