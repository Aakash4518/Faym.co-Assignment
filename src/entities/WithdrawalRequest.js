const WithdrawalStatus = Object.freeze({
  PENDING: 'pending',
  SUCCESS: 'success',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
  REJECTED: 'rejected',
});

/**
 * Unlike LedgerEntry, this one IS mutable - its status changes as the
 * payment gateway processes it (pending -> success/failed/cancelled/rejected).
 * That's fine because this row represents "an attempt", not a settled
 * financial fact. The settled fact (money actually moved) only exists
 * once status = success, and balance calculations know to ignore anything
 * else except while it's still pending (see PayoutCalculationService).
 */
class WithdrawalRequest {
  constructor({ id, userId, amount, status = WithdrawalStatus.PENDING, createdAt, settledAt = null }) {
    if (amount <= 0) throw new Error('withdrawal amount must be positive');

    this.id = id;
    this.userId = userId;
    this.amount = amount;
    this.status = status;
    this.createdAt = createdAt || new Date();
    this.settledAt = settledAt;
  }

  isTerminal() {
    return this.status !== WithdrawalStatus.PENDING;
  }

  markSettled(newStatus) {
    if (this.isTerminal()) {
      throw new Error(`Withdrawal ${this.id} already settled as ${this.status}`);
    }
    this.status = newStatus;
    this.settledAt = new Date();
  }
}

module.exports = { WithdrawalRequest, WithdrawalStatus };
