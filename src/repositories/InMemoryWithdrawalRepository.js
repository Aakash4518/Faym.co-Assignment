const { BaseRepository } = require('./BaseRepository');
const { WithdrawalStatus } = require('../entities/WithdrawalRequest');

class InMemoryWithdrawalRepository extends BaseRepository {
  constructor() {
    super();
    this.store = new Map();
  }

  async findById(id) {
    return this.store.get(id) || null;
  }

  async save(request) {
    this.store.set(request.id, request);
    return request;
  }

  async findAllByUser(userId) {
    return [...this.store.values()].filter((w) => w.userId === userId);
  }

  // used for the 24h cooldown check
  async findLastSuccessfulByUser(userId) {
    const successful = (await this.findAllByUser(userId)).filter(
      (w) => w.status === WithdrawalStatus.SUCCESS
    );
    if (successful.length === 0) return null;
    return successful.sort((a, b) => b.settledAt - a.settledAt)[0];
  }

  // pending withdrawals count as "held" money, so we need this to compute
  // available balance correctly
  async sumHeldOrSuccessfulByUser(userId) {
    const relevant = (await this.findAllByUser(userId)).filter(
      (w) => w.status === WithdrawalStatus.PENDING || w.status === WithdrawalStatus.SUCCESS
    );
    return relevant.reduce((total, w) => total + w.amount, 0);
  }
}

module.exports = { InMemoryWithdrawalRepository };
