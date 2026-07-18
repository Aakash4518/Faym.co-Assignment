const { WithdrawalRequest, WithdrawalStatus } = require('../entities/WithdrawalRequest');
const { generateId } = require('../utils/idGenerator');

const WITHDRAWAL_COOLDOWN_MS = 24 * 60 * 60 * 1000;

class WithdrawalService {
  constructor({ ledgerRepository, withdrawalRepository, payoutCalculationService, clock = () => new Date() }) {
    this.ledgerRepository = ledgerRepository;
    this.withdrawalRepository = withdrawalRepository;
    this.payoutCalculationService = payoutCalculationService;
    // clock is injected so tests can freeze time instead of mocking Date
    // globally - saved me a headache when writing the 24h cooldown tests
    this.clock = clock;
  }

  async getAvailableBalance(userId) {
    const ledgerTotal = await this.ledgerRepository.sumByUser(userId);
    const heldOrSettledWithdrawals = await this.withdrawalRepository.sumHeldOrSuccessfulByUser(userId);
    return this.payoutCalculationService.calculateAvailableBalance({
      ledgerTotal,
      heldOrSettledWithdrawals,
    });
  }

  async requestWithdrawal(userId, amount) {
    const lastSuccess = await this.withdrawalRepository.findLastSuccessfulByUser(userId);
    if (lastSuccess) {
      const elapsed = this.clock() - lastSuccess.settledAt;
      if (elapsed < WITHDRAWAL_COOLDOWN_MS) {
        const hoursLeft = ((WITHDRAWAL_COOLDOWN_MS - elapsed) / (60 * 60 * 1000)).toFixed(1);
        throw new Error(`withdrawal not allowed yet, try again in ${hoursLeft}h`);
      }
    }

    const available = await this.getAvailableBalance(userId);
    if (amount > available) {
      throw new Error(`insufficient balance: requested ${amount}, available ${available}`);
    }

    const request = new WithdrawalRequest({
      id: generateId('wd'),
      userId,
      amount,
      status: WithdrawalStatus.PENDING,
    });
    await this.withdrawalRepository.save(request);
    return request;
  }

  /**
   * Called by whatever settles the withdrawal - a payment gateway webhook
   * in a real system, or a manual admin action. finalStatus is one of
   * success / failed / cancelled / rejected.
   *
   * I did not write separate methods for markFailed/markCancelled/markRejected
   * because the handling is identical for all three (money goes back to
   * available balance) - only "success" behaves differently. Splitting
   * them into three near-identical methods felt like it'd just be noise.
   */
  async settleWithdrawal(withdrawalId, finalStatus) {
    const request = await this.withdrawalRepository.findById(withdrawalId);
    if (!request) throw new Error(`withdrawal ${withdrawalId} not found`);

    request.markSettled(finalStatus);
    await this.withdrawalRepository.save(request);
    return request;
  }
}

module.exports = { WithdrawalService, WITHDRAWAL_COOLDOWN_MS };
