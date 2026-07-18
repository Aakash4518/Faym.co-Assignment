const LedgerEntryType = Object.freeze({
  ADVANCE: 'advance',       // 10% paid out when sale is still pending
  ADJUSTMENT: 'adjustment', // +/- amount settled at reconciliation time
});

/**
 * This is the important entity in the whole system. Everything the user
 * is owed or has been paid gets written here as an immutable row. Never
 * update an existing entry - if something needs correcting, write a new
 * entry that cancels it out. That gives us a full audit trail for free,
 * which matters a lot for anything touching money (support tickets,
 * "why is my balance wrong" disputes, etc).
 *
 * amount can be negative (rejected sale adjustment is -advancePaid).
 */
class LedgerEntry {
  constructor({ id, userId, saleId, type, amount, createdAt }) {
    this.id = id;
    this.userId = userId;
    this.saleId = saleId; // which sale this credit/debit belongs to
    this.type = type;
    this.amount = amount;
    this.createdAt = createdAt || new Date();
  }
}

module.exports = { LedgerEntry, LedgerEntryType };
