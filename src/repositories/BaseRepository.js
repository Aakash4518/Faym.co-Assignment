/**
 * Not using an abstract class enforcement library or TypeScript interfaces
 * here - this is just a contract comment. In JS, "duck typing + tests"
 * does the job of an interface for a project this size. If this grows,
 * TypeScript would be the right call, but introducing it for a single
 * assignment felt like overkill.
 *
 * Every repository below implements: findById, save, and whatever
 * query methods the service layer actually needs. I didn't build a
 * generic findAll/findOne query builder because none of the services
 * need arbitrary queries - YAGNI.
 */
class BaseRepository {
  async findById(id) {
    throw new Error('not implemented');
  }

  async save(entity) {
    throw new Error('not implemented');
  }
}

module.exports = { BaseRepository };
