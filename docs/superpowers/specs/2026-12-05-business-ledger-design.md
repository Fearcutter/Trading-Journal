# Business page (expenses vs revenue): plan

## Context
You want to run your trading like a business: see what it costs, what it earns, and what's left after tax.
- **Now:** expense and income logging.
- **Later:** a "business plan" part (goals and targets).

Funded Accounts already logs every eval, reset and activation fee and every payout on firm-rule accounts. The new page reads those directly, so a new account's cost shows up with nothing to type twice.

**Your answers:**
- **Track:** subscriptions, coaching and education, money set aside for tax, plus eval, reset and activation fees.
- **Tax:** you set a % target and log what you actually move to savings.
- **Old Apex accounts:** left out. You'll re-enter their history by hand, with real dates.
- **Privacy:** only you see it. The coach never does, and there's no password.

---

## Part 1: In plain language

### Where it goes
- A new **"Business"** page in the sidebar, under Funded Accounts.
- It's hidden when someone views your journal as your coach.

### What the page shows (top to bottom)
1. **Year picker**, with "All time" as an option.
2. **Four summary boxes:**
   - **Money in:** payouts you kept, after the firm's split.
   - **Money out:** all expenses.
   - **Net profit:** money in minus money out.
   - **Tax:** "Should have set aside $X (30% of profit) · Set aside $Y", with "behind by $Z" in amber, or "covered" in green.
3. **Month-by-month table.** For each month: money in, prop fees, subscriptions, coaching, other, net, and a running total. A plain table with no busy chart.
4. **Subscriptions box.**
   - Each subscription has a name, an amount, monthly or yearly, and a start date.
   - The journal adds the charge every month or year by itself.
   - When you cancel one, set "Stopped on" and the charges stop from that date.
5. **All entries list.** Newest first, with filters by category.
   - Buttons: **Add expense**, **Add income**, **Log tax transfer**.
   - Entries that come from Funded Accounts carry a small "Funded Accounts · Tradeify Select Flex 25K" tag. You edit those on the account itself, and the Business page follows.
   - Hand-entered ones you can edit or delete right there.

### Categories
- **Money out:**
  - Prop firm fees (eval, reset, activation; automatic from accounts, or by hand for old history)
  - Subscriptions
  - Coaching & education
  - Other
- **Money in:**
  - Payouts (automatic from accounts, or by hand for old history)
  - Other income
- **Tax transfers** are tracked on their own. They aren't an expense, just money you moved aside.

### How the numbers work
- **A payout counts as income on its date,** at the amount you kept after the firm's split. Example: a $2,000 payout at a 90% split counts $1,800.
- **A fee counts on its date.**
- **Re-entering old history:** add a "Prop firm fee" or a "Payout" by hand, with the firm name and the real date. Note that the account window's "already traded: earlier payouts" box does count on the Business page, so don't also add those payouts by hand.
- **Tax target** = your rate × net profit for the year so far. It's never below $0, so a losing year means $0 owed. This is just a savings guide, not tax advice.

### Not in this round
- The "business plan" part (monthly goals, targets, how many accounts to run). We can design it next, once the logging is in use.
- Charts.
- Receipt uploads.

### One SQL paste
A new private table, so only you can see these entries. I'll copy the SQL to your clipboard and you paste it into Supabase, like before.

---

## Part 2: Build notes (for me)

**Process:** on approval, write the spec to `docs/superpowers/specs/2026-12-05-business-ledger-design.md` and the plan to `docs/superpowers/plans/`, then execute inline with TDD. Merge to main and push.

**New**
- `supabase-business-entries.sql`
  - Table `business_entries`, following the `apex_accounts` pattern in `supabase-schema.sql:34` (`id uuid`, `user_id`, `data jsonb`, timestamps).
  - Owner-only RLS. **No** coach policy.
- `src/types/business.ts`: `BusinessEntry`, a union on `kind`:
  - `expense` {date, category, amount, note}
  - `income` {date, category: 'payout'|'other', amount, note, firm?}
  - `subscription` {name, amount, every: 'month'|'year', start, end?}
  - `tax-transfer` {date, amount}
  - `settings` {taxRate}: a single row.
- `src/utils/business-ledger.ts`, all pure functions:
  - `ledgerItems(entries, accounts, today)`:
    - Merges manual entries.
    - Expands subscriptions into dated charges up to today (and the end date).
    - Turns firm-account `fees` into expense items, with `source: {accountId, label}`.
    - Turns firm-account `payouts` into income items worth `gross × rules.funded.split`.
    - Skips legacy accounts, i.e. those without `rules`.
  - `monthlySummary(items, year|'all')`.
  - `taxStatus(items, rate, year)`.
  - Reuses the split logic already used in `funded-scorecard.ts:61`.
- `src/utils/business-ledger.test.ts` covers:
  - fees and payouts pulled from accounts, with the split applied;
  - legacy accounts ignored;
  - subscription expansion: monthly, yearly, end date, a start on the 31st falling in short months;
  - year filter;
  - a negative-profit year gives a $0 tax target;
  - tax transfers excluded from expenses.
- `src/pages/BusinessPage.tsx`, plus `src/components/business/`:
  - `SummaryBoxes`
  - `MonthlyTable`
  - `SubscriptionsCard`
  - `EntriesList`
  - `EntryForm`
  - Uses `useSupabaseList<BusinessEntry>('business_entries')` and the accounts from `ApexAccountContext`.

**Edited (small)**
- `src/App.tsx`: route `/business`.
- `src/components/layout/Sidebar.tsx`: a "Business" link after Funded Accounts, hidden in the coach's read-only view (check how `visibleItems` filters).

## Verification
- `npx vitest run` (185 plus the new tests), `npx tsc --noEmit -p tsconfig.app.json`, `npm run build`, and lint back at the 26 baseline.
- Hand you the SQL on the clipboard. Merge to main, push, and tell you to refresh.
- No browser check is possible here, so you'll click through it. Add a subscription and check that a funded account's fees show up.

## Rulings during the build
- "Earlier payouts" typed into the account form as a count and total have no real date, so they are left out of the Business page (not counted, unlike Part 1 said). The user re-enters old history by hand with real dates.
- $0 fees from Funded Accounts are left out of the entries list.
- A subscription's "Stopped on" date: no charge on or after it.
- The tax target for "All time" adds up each year separately, so a losing year doesn't reduce what a winning year owes.
