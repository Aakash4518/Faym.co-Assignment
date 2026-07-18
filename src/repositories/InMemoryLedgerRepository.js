const { BaseRepository } = require('./BaseRepository');

/**
 * In a real DB this repo would rely on a unique index on (sale_id, type)
 * to make "one advance per sale" and "one adjustment per sale" hold even
 * under concurrent requests - two advance-payout job workers racing on
 * the same sale would have one of them fail on a constraint violation
 * instead of both succeeding.
 *
 * In-memory here, I fake that guarantee with an explicit check inside
 * save(). It's not truly atomic (a real race between two async calls
 * could slip through in Node without a lock), which is a known gap of
 * mocking a DB constraint in application code. Noting it rather than
 * pretending it's solved.
 */
class InMemoryLedgerRepository extends BaseRepository {
  constructor() {
    super();
    this.store = new Map();
  }

  async findById(id) {
    return this.store.get(id) || null;
  }

  async save(entry) {
    const clash = [...this.store.values()].find(
      (e) => e.saleId === entry.saleId && e.type === entry.type
    );
    if (clash) {
      throw new Error(
        `duplicate ledger entry: sale ${entry.saleId} already has a ${entry.type} entry`
      );
    }
    this.store.set(entry.id, entry);
    return entry;
  }

  async findBySaleIdAndType(saleId, type) {
    return [...this.store.values()].find((e) => e.saleId === saleId && e.type === type) || null;
  }

  async findAllByUser(userId) {
    return [...this.store.values()].filter((e) => e.userId === userId);
  }

  async sumByUser(userId) {
    const entries = await this.findAllByUser(userId);
    return entries.reduce((total, e) => total + e.amount, 0);
  }

  // useful for reporting "final payout" numbers the way the assignment
  // describes it - the adjustment made *at reconciliation time*, separate
  // from the advance that already went out earlier
  async sumByUserAndType(userId, type) {
    const entries = await this.findAllByUser(userId);
    return entries.filter((e) => e.type === type).reduce((total, e) => total + e.amount, 0);
  }
}

module.exports = { InMemoryLedgerRepository };
