# Funded Accounts: firm rules, stages, plans, live forecast and scorecard

Approved by the user in chat on 2026-11-30 (answers: forecast + scorecard = both; track evaluations and funded;
copy trading later with different sizes; live trades are logged inside Live Trading sessions).

## Goal
Track real prop firm accounts with the same rules and strategies as the Risk of Ruin & EV Simulator, so the
user sees each account's live state, a forecast from where it stands, and how real results compare with the
simulator's predictions.

## Requirements
1. **Add account from a firm preset.** Dropdown of every Prop Firm EV firm (with the user's saved edits,
   `settings.propFirmOverrides`) plus simulator setups saved in `settings.rorSetups`. Picking one copies the rules
   (`SimSetup`) onto the account. Rules stay editable per account.
2. **Stage.** Evaluation or Funded. "Passed → Funded" records the pass date; funded tracking starts the day after.
3. **Fees.** Log of fees paid (evaluation, reset, activation, other) with date and amount.
4. **Payout log.** Date + gross amount per payout; kept share = gross × split. Replaces the plain number boxes
   for rule-based accounts.
5. **Plan.** A copy of a simulator strategy (A–F, including the user's custom edits from the simulator) plus the
   evaluation plan and qualifying trade. Changing the simulator later does not change the account's copy.
6. **Copy size.** Account multiplier on the logged $ result, default 1×. Optional per-trade exact $ per account,
   shown in the trade form when more than one account is ticked.
7. **Live session trades count.** Trades in Live Trading sessions count toward accounts (old and new). Backtest
   trades and potential trades never count.
8. **Existing accounts unchanged.** Accounts without firm rules keep the Apex card, calculations and payout
   numbers exactly as today (apart from requirement 7). Editing one lets the user switch it to firm rules.
9. **Live card** (rule-based accounts): balance, floor, room, stage progress (eval: profit vs target, days, best
   day %; funded: progress to payout goal, qualifying days, payout available), payouts, fees, the plan's next trade.
   If the floor was touched, show "looks blown" with a button to mark it blown (never automatic).
10. **Forecast from today.** Monte Carlo from the account's current state with the account's plan and the user's
    real live stats (all live trades by default; "this account only" switch): eval → pass / fail chance; funded →
    reach next payout / blow first, average days and trades to it.
11. **Scorecard.** Rule-based accounts grouped by plan: real eval pass rate, 1st payout rate, blown before payout,
    average funded days to 1st payout, net $ per eval bought — next to the simulator's prediction for the same
    rules and plan. Small samples are labelled with a 95% range and "too few to judge" under 5 accounts.

## Data (no SQL: accounts are JSONB in `apex_accounts.data`)
Optional fields on `ApexAccount`: `rules?: SimSetup`, `firmLabel?: string`, `stage?: 'eval' | 'funded'`,
`passedOn?: string`, `fees?: FeeEntry[]`, `payouts?: PayoutEntry[]`, `plan?: AccountPlan`, `copySize?: number`,
`opening?: { balance, floor }` (when tracking starts mid-way). Optional `accountPL?: Record<string, number>` on
`Trade` for per-account overrides.

## Out of scope
Changing the simulator page, the Prop Firm EV page, or old Apex calculations (except live-session trades).
Automatic status changes.
