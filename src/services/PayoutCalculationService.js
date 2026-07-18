const ADVANCE_PAYOUT_PERCENTAGE = 0.10;

/**
 * All the money-math lives here so it's tested and reasoned about in one
 * place instead of scattered across withdrawal/reconciliation code.
 *
 * The balance formula:
 *   available balance = sum(ledger entries) - sum(pending or successful withdrawals)
 *
 * Why subtract "pending" withdrawals too, not just successful ones?
 * Because if I only subtracted successful ones, a user could fire off
 * ten withdrawal requests at once before any of them settle, and all
 * ten would read the same "available" balance and pass the check.
 * Treating pending as a hold on the balance closes that gap.
 *
 * Why does a failed/cancelled/rejected withdrawal automatically restore
 * the balance without any special "refund" code path? Because it stops
 * being pending or successful, so it just drops out of the subtraction
 * above on the very next balance read. This was actually a nice side
 * effect of the ledger design - Q2 in the assignment (failed payout
 * recovery) needed zero extra code once this formula was in place.
 */
class PayoutCalculationService {
  calculateAdvanceAmount(earning) {
    return Math.round(earning * ADVANCE_PAYOUT_PERCENTAGE * 100) / 100;
  }

  /**
   * Approved -> remaining = earning - advancePaid
   * Rejected -> adjustment = -advancePaid (claw back what was already sent)
   */
  calculateReconciliationAdjustment({ status, earning, advancePaid }) {
    if (status === 'approved') {
      return earning - advancePaid;
    }
    if (status === 'rejected') {
      return -advancePaid;
    }
    throw new Error(`cannot calculate adjustment for status: ${status}`);
  }

  calculateAvailableBalance({ ledgerTotal, heldOrSettledWithdrawals }) {
    return ledgerTotal - heldOrSettledWithdrawals;
  }
}

module.exports = { PayoutCalculationService, ADVANCE_PAYOUT_PERCENTAGE };
