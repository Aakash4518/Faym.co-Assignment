const SaleStatus = Object.freeze({
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
});

/**
 * Sale is a plain data entity. No business logic lives here on purpose -
 * calculations depend on ledger data too (advance already paid), so it
 * doesn't make sense to put "calculateFinalPayout" as a method on this class.
 * Keeping it dumb keeps it easy to swap for a DB row / ORM model later.
 */
class Sale {
  constructor({ id, userId, brand, status, earning, createdAt, reconciledAt = null }) {
    if (earning < 0) throw new Error('earning cannot be negative');

    this.id = id;
    this.userId = userId;
    this.brand = brand;
    this.status = status;
    this.earning = earning;
    this.createdAt = createdAt || new Date();
    this.reconciledAt = reconciledAt;
  }

  isPending() {
    return this.status === SaleStatus.PENDING;
  }

  markReconciled(newStatus) {
    if (!this.isPending()) {
      // this is what stops double reconciliation - a sale can only leave
      // "pending" once. if the admin panel accidentally fires the same
      // request twice, second call just no-ops at the service layer.
      throw new Error(`Sale ${this.id} is already ${this.status}, cannot reconcile again`);
    }
    if (newStatus !== SaleStatus.APPROVED && newStatus !== SaleStatus.REJECTED) {
      throw new Error(`Invalid reconciliation status: ${newStatus}`);
    }
    this.status = newStatus;
    this.reconciledAt = new Date();
  }
}

module.exports = { Sale, SaleStatus };
