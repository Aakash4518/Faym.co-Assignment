const { BaseRepository } = require('./BaseRepository');

class InMemoryUserRepository extends BaseRepository {
  constructor() {
    super();
    this.store = new Map();
  }

  async findById(id) {
    return this.store.get(id) || null;
  }

  async save(user) {
    this.store.set(user.id, user);
    return user;
  }
}

module.exports = { InMemoryUserRepository };
