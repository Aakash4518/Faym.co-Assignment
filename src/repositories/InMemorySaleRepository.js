const { BaseRepository } = require('./BaseRepository');

class InMemorySaleRepository extends BaseRepository {
  constructor() {
    super();
    this.store = new Map();
  }

  async findById(id) {
    return this.store.get(id) || null;
  }

  async save(sale) {
    this.store.set(sale.id, sale);
    return sale;
  }

  async findPendingSalesByUser(userId) {
    return [...this.store.values()].filter((s) => s.userId === userId && s.isPending());
  }

  async findAllPending() {
    return [...this.store.values()].filter((s) => s.isPending());
  }

  async findAllByUser(userId) {
    return [...this.store.values()].filter((s) => s.userId === userId);
  }
}

module.exports = { InMemorySaleRepository };
