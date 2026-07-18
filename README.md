# Payout System

Low-level design and working implementation for the user payout / advance
payout / reconciliation assignment. Node.js + Express, in-memory
repositories (swap-friendly for Postgres/Mongo later, see Assumptions).

## Running it

```bash
npm install
npm start          # server on http://localhost:3000
npm test           # jest, 16 tests
```

There's no persistent DB wired in - everything lives in memory and resets
when the process restarts. That was a deliberate scope call, explained
under Assumptions.

## Contents

- [Core idea](#core-idea)
- [Database schema](#database-schema)
- [Entity relationships](#entity-relationships)
- [Class design](#class-design)
- [API design](#api-design)
- [Folder structure](#folder-structure)
- [Sequence flow](#sequence-flow)
- [Edge cases](#edge-cases)
- [Failure recovery (Q2)](#failure-recovery-q2)
- [Design decisions and trade-offs](#design-decisions-and-trade-offs)
- [Assumptions](#assumptions)
- [Future improvements](#future-improvements)

## Core idea

The whole system rests on one decision: **never store a balance, always
derive it.**

There's a `ledger_entries` table that only ever gets rows appended to it,
never updated. Two kinds of rows:

- `advance` - written once per sale, when the 10% advance job pays it out.
- `adjustment` - written once per sale, at reconciliation time. Positive
  for approved (remaining earning), negative for rejected (claw back the
  advance).

A user's total earned = sum of their ledger rows. Withdrawals are a
separate table that debits against that sum. Nothing is ever mutated to
"fix" a balance - if something needs correcting, you'd add a new ledger
row, not edit an old one.

Once I landed on this, most of the assignment's tricky requirements
(no double advance, no double reconciliation, failed withdrawal recovery)
turned into "add a uniqueness check" or "just don't count that row",
rather than needing separate custom logic for each one.

## Database schema

Written as SQL DDL since that's the easiest way to show types and
constraints, even though the actual implementation here uses in-memory
Maps standing in for tables.

```sql
CREATE TABLE users (
  id          VARCHAR(64) PRIMARY KEY,
  name        VARCHAR(255) NOT NULL,
  created_at  TIMESTAMP DEFAULT now()
);

CREATE TABLE sales (
  id            VARCHAR(64) PRIMARY KEY,
  user_id       VARCHAR(64) NOT NULL REFERENCES users(id),
  brand         VARCHAR(64) NOT NULL,
  status        VARCHAR(16) NOT NULL DEFAULT 'pending', -- pending/approved/rejected
  earning       DECIMAL(12,2) NOT NULL CHECK (earning >= 0),
  created_at    TIMESTAMP DEFAULT now(),
  reconciled_at TIMESTAMP NULL
);
CREATE INDEX idx_sales_user_status ON sales(user_id, status);

CREATE TABLE ledger_entries (
  id          VARCHAR(64) PRIMARY KEY,
  user_id     VARCHAR(64) NOT NULL REFERENCES users(id),
  sale_id     VARCHAR(64) NOT NULL REFERENCES sales(id),
  type        VARCHAR(16) NOT NULL, -- advance / adjustment
  amount      DECIMAL(12,2) NOT NULL, -- can be negative for adjustments
  created_at  TIMESTAMP DEFAULT now(),

  -- this is the constraint that actually enforces "never advance the
  -- same sale twice" and "never reconcile the same sale twice" at the
  -- DB layer, not just in application code
  UNIQUE (sale_id, type)
);
CREATE INDEX idx_ledger_user ON ledger_entries(user_id);

CREATE TABLE withdrawal_requests (
  id          VARCHAR(64) PRIMARY KEY,
  user_id     VARCHAR(64) NOT NULL REFERENCES users(id),
  amount      DECIMAL(12,2) NOT NULL CHECK (amount > 0),
  status      VARCHAR(16) NOT NULL DEFAULT 'pending', -- pending/success/failed/cancelled/rejected
  created_at  TIMESTAMP DEFAULT now(),
  settled_at  TIMESTAMP NULL
);
CREATE INDEX idx_withdrawal_user_status ON withdrawal_requests(user_id, status);
CREATE INDEX idx_withdrawal_user_settled ON withdrawal_requests(user_id, settled_at);
```

Note on the `UNIQUE (sale_id, type)` constraint on `ledger_entries`: a
sale can have at most one `advance` row and at most one `adjustment` row,
so this single index covers both "no double advance" and "no double
reconciliation" guarantees. I didn't need two separate constraints.

## Entity relationships

```
users (1) ----< (many) sales
users (1) ----< (many) ledger_entries
sales (1) ----< (0..2) ledger_entries      [max one 'advance', max one 'adjustment']
users (1) ----< (many) withdrawal_requests
```

A `sale` doesn't point at a `withdrawal_request` at all - withdrawals are
a user-level concept, not tied to any specific sale. This matters because
by the time a user withdraws, their money has already been merged from
however many sales contributed to it. Trying to track "which sale did
this withdrawal come from" would mean allocating withdrawals across
sales proportionally, which nobody asked for and would add a lot of
complexity for no real benefit.

## Class design

```
entities/
  Sale                - status transitions (pending -> approved/rejected)
  LedgerEntry         - immutable credit/debit record
  WithdrawalRequest   - mutable status (pending -> success/failed/...)
  User                - just id + name, no balance field

repositories/         (Repository Pattern - one interface per entity)
  BaseRepository            - contract: findById, save
  InMemorySaleRepository
  InMemoryLedgerRepository
  InMemoryWithdrawalRepository
  InMemoryUserRepository

services/              (business logic, Single Responsibility per service)
  PayoutCalculationService  - pure math, no I/O. advance %, adjustment, balance formula
  AdvancePayoutService      - runs the 10% advance job over pending sales
  ReconciliationService     - admin approve/reject action
  WithdrawalService         - balance check, 24h cooldown, settle withdrawal

controllers/           (thin - parse request, call service, shape response)
  saleController
  payoutController
  withdrawalController

config/
  container.js         - manual dependency injection / composition root
```

Each service takes its dependencies (repositories, other services) as
constructor arguments (`{ saleRepository, ledgerRepository, ... }`)
instead of importing concrete repo classes directly. That's what makes
the unit tests possible without spinning up a real DB - tests just pass
in-memory repos or hand-rolled fakes.

## API design

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/sales` | create a sale (defaults to pending) |
| POST | `/api/sales/:id/reconcile` | admin sets status to approved/rejected |
| GET | `/api/users/:userId/sales` | list a user's sales |
| POST | `/api/users/:userId/advance-payout/run` | trigger advance payout job (cron/queue in prod) |
| GET | `/api/users/:userId/ledger` | view all ledger entries for a user |
| GET | `/api/users/:userId/balance` | current available (withdrawable) balance |
| POST | `/api/users/:userId/withdrawals` | request a withdrawal |
| POST | `/api/withdrawals/:id/webhook` | payment gateway callback: success/failed/cancelled/rejected |

`advance-payout/run` and the withdrawal webhook are modeled as endpoints
here so they're easy to hit with curl/Postman for a demo, but in a real
deployment the advance job would be a cron/queue worker and the webhook
would be called by the actual payment provider, not a client.

## Folder structure

```
payout-system/
  src/
    entities/
    repositories/
    services/
    controllers/
    routes/
    config/
    utils/
    app.js
  tests/
  package.json
  README.md
```

## Sequence flow

**Advance payout (batch job, runs periodically):**

```
Job -> AdvancePayoutService.runForUser(userId)
  -> SaleRepository.findPendingSalesByUser(userId)
  for each pending sale:
    -> LedgerRepository.findBySaleIdAndType(saleId, 'advance')
       if found: skip (already paid)
       else:
         -> PayoutCalculationService.calculateAdvanceAmount(earning)
         -> LedgerRepository.save(new advance entry)
```

**Reconciliation (admin action):**

```
Admin -> POST /sales/:id/reconcile { status }
  -> ReconciliationService.reconcileSale(saleId, status)
    -> SaleRepository.findById(saleId)
    -> check no existing 'adjustment' entry (guards double reconciliation)
    -> LedgerRepository.findBySaleIdAndType(saleId, 'advance') -> advancePaid
    -> sale.markReconciled(status)   [throws if sale wasn't pending]
    -> PayoutCalculationService.calculateReconciliationAdjustment(...)
    -> LedgerRepository.save(new adjustment entry)
```

**Withdrawal:**

```
User -> POST /users/:id/withdrawals { amount }
  -> WithdrawalService.requestWithdrawal(userId, amount)
    -> check last successful withdrawal - if < 24h ago, reject
    -> getAvailableBalance = ledgerTotal - (pending + successful withdrawals)
    -> if amount > available: reject
    -> WithdrawalRepository.save(new pending request)

[later] Payment gateway -> POST /withdrawals/:id/webhook { status }
  -> WithdrawalService.settleWithdrawal(id, status)
    -> request.markSettled(status)   [throws if already settled]
```

## Edge cases

- **Advance job runs twice for the same sale** - second run finds the
  existing `advance` ledger entry and skips. Tested in
  `advancePayoutService.test.js`.
- **Sale reconciled twice** (admin double-clicks, or two systems both
  send the update) - `Sale.markReconciled` throws if the sale isn't
  currently `pending`, and `ReconciliationService` also checks for an
  existing `adjustment` entry before writing. Belt and suspenders,
  but reconciliation touches money so I'd rather over-check here.
- **Sale reconciled before advance job ever ran** - `advancePaid`
  defaults to 0, adjustment math still works (approved pays full earning,
  rejected pays/adjusts nothing).
- **User has zero pending sales when advance job runs** - loop just does
  nothing, returns an empty results array. Not an error.
- **Withdrawal requested for more than available balance** - rejected
  with a clear message showing requested vs available.
- **Multiple withdrawal requests fired before any settle** - each pending
  withdrawal is treated as a hold against the balance (see next section),
  so a user can't request the same money twice while the first request
  is still in flight.
- **Negative or zero earning / withdrawal amount** - entity constructors
  throw immediately (`Sale` rejects negative earning, `WithdrawalRequest`
  rejects amount <= 0). Fail fast at the model layer rather than trusting
  every caller to validate.
- **Unknown reconciliation status** (something other than
  approved/rejected) - controller validates this before even calling the
  service, and the service/calculation layer would throw anyway as a
  second line of defense.

## Failure recovery (Q2)

This is the part I spent the most time thinking through, because the
naive approach (write a "refund" transaction when a withdrawal fails)
adds a whole extra code path and another place for bugs to hide.

Instead: available balance is calculated as

```
available = ledgerTotal - sum(withdrawals where status IN (pending, success))
```

A withdrawal only counts against the balance while it's `pending` (a
hold, so the user can't double-spend money that's mid-flight) or once
it's `success` (money is actually gone). The moment a withdrawal becomes
`failed`, `cancelled`, or `rejected`, it drops out of that sum on the very
next balance read - no separate "credit it back" step needed. I didn't
have to write any recovery-specific code for this; it fell out of how
the balance formula already worked.

Tested directly in `withdrawalService.test.js` ("a failed withdrawal
frees up the balance for another attempt").

## Design decisions and trade-offs

**Append-only ledger vs. a mutable balance column on the user table.**
Chose the ledger because it gives a full audit trail for free (you can
always answer "why is this user's balance what it is") and makes
concurrent-safety easier to reason about - two advance jobs racing on the
same sale hit a uniqueness check instead of both mutating the same
counter. Rejected the mutable-column approach because keeping a cached
balance in sync on every write is exactly the kind of thing that goes
subtly wrong under concurrency, and this is money, not a page-view
counter.

**Deriving balance on read vs. caching it.**
Chose derive-on-read for correctness - there's no cache to go stale.
Trade-off is that every balance check is an O(n) scan over a user's
ledger and withdrawal rows in the current in-memory implementation. Fine
at this scale; in Postgres this becomes an indexed `SUM()` query, still
cheap. Rejected pre-computed caching for now - see Future Improvements
for when I'd actually add it back.

**Manual dependency injection vs. a DI container library.**
Chose manual (just `new` things up in the right order in
`config/container.js`). A library like awilix earns its keep once you've
got a lot of services with different lifetimes (request-scoped vs.
singleton). Four services and four repos didn't justify pulling in a
new dependency just to save a few lines of wiring code.

**Withdrawal status as a mutable field vs. treating it like the ledger
(append-only).**
The ledger needs to be append-only because it represents settled
financial facts. A withdrawal request isn't a settled fact until it
resolves - it's more like a state machine (pending -> one terminal
state). Modeling it as a mutable status field matched that better than
forcing it into the same append-only pattern as the ledger, and kept the
withdrawal repository a lot simpler.

**Holding pending withdrawals against the balance vs. only holding
after success.**
If pending withdrawals didn't count against balance, a user could fire
off several withdrawal requests in a row before any of them settle and
get all of them approved against the same balance. Rejected the simpler
"only successful withdrawals count" version once I noticed this hole
while writing test cases for it.

**One service per business capability (advance, reconciliation,
withdrawal) vs. one big PayoutService doing everything.**
Split them up because each has a distinct trigger (a cron job, an admin
action, a user action) and different failure modes worth reasoning about
separately. A single God-service would probably still work for a system
this small, but it stops being maintainable the moment more payout rules
get added, and splitting later is more painful than splitting early.

## Assumptions

- No auth/authorization layer - assumed out of scope for this exercise.
  In a real system, the reconcile and withdrawal-webhook endpoints would
  need to be locked down to admin/gateway callers only.
- In-memory storage instead of a real database. The repository interfaces
  are written so swapping `InMemorySaleRepository` for a
  `PostgresSaleRepository` (same method signatures) wouldn't require
  touching any service code. Didn't wire up an actual DB because the
  assignment's focus seemed to be the design and business logic, not
  ORM/migration setup.
- Currency handled as plain JS numbers (no big-decimal library). Fine
  for the numbers in this assignment; flagged as a real risk under
  Future Improvements since floating point and money don't mix well at
  scale.
- "24 hours" cooldown is measured from the last **successful** withdrawal,
  not the last attempt. Read the requirement as protecting against
  withdrawal spam/abuse, not penalizing a user whose previous attempt
  happened to fail.
- Assumed a sale can only be advanced while `pending` and only
  reconciled once, moving straight from `pending` to a terminal state
  (`approved`/`rejected`) with no path back to `pending`.

## Future improvements

- Swap in a real database (Postgres) with the constraints from the
  schema section actually enforced at the DB level, not just checked in
  application code.
- Move the advance payout job to an actual scheduler (node-cron, or a
  proper job queue like BullMQ) instead of an HTTP-triggered endpoint.
- Use a fixed-point/decimal library (e.g. `decimal.js`) instead of raw
  JS numbers for money math, to avoid floating point rounding creeping
  in over many transactions.
- Add idempotency keys on the withdrawal-request endpoint so a retried
  client request (e.g. after a network timeout) can't accidentally create
  two withdrawal requests.
- Add pagination on the ledger/sales list endpoints - fine to skip for a
  demo, not fine once a user has thousands of sales.
- Rate-limit the reconciliation and webhook endpoints once they're
  actually exposed to external callers.
