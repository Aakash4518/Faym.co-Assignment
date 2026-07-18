/**
 * Deliberately NOT storing a balance field on User. Balance is always
 * derived from ledger + withdrawal history (see PayoutCalculationService).
 *
 * Considered caching balance directly on the user row for faster reads
 * (avoids recomputing a sum every time someone checks their balance).
 * Rejected for this assignment because a cached balance needs to be kept
 * in sync on every ledger write and every withdrawal status change, and
 * getting that out of sync is exactly the kind of bug that loses people
 * real money. For a system with heavier read traffic I'd add a cached
 * balance + reconcile it against the ledger sum on a schedule, but that's
 * an optimization, not a correctness requirement, so I left it out.
 */
class User {
  constructor({ id, name }) {
    this.id = id;
    this.name = name;
  }
}

module.exports = { User };
