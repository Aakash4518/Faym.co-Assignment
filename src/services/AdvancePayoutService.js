const { LedgerEntry, LedgerEntryType } = require('../entities/LedgerEntry');
const { generateId } = require('../utils/idGenerator');

/**
 * Runs the advance payout job for one user (or could be looped over all
 * users from a cron entrypoint - see scripts/runAdvancePayoutJob.js).
 *
 * I made this idempotent on purpose: it's meant to be safe to run the
 * same job twice, or run it for a user who has zero eligible sales.
 * That matches the assignment note "even if the advance payout job runs
 * multiple times" directly.
 *
 * Alternative I considered: a single giant "processAllUsers" method that
 * does the whole sweep in one call. Rejected because per-user calls are
 * easier to retry individually if one user's job throws (bad data,
 * whatever) - a monolithic sweep means one bad row can kill the batch
 * for everyone unless you wrap every iteration in try/catch anyway, at
 * which point you've basically rebuilt "process per user" with extra
 * steps.
 */
class AdvancePayoutService {
  constructor({ saleRepository, ledgerRepository, payoutCalculationService }) {
    this.saleRepository = saleRepository;
    this.ledgerRepository = ledgerRepository;
    this.payoutCalculationService = payoutCalculationService;
  }

  async runForUser(userId) {
    const pendingSales = await this.saleRepository.findPendingSalesByUser(userId);
    const results = [];

    for (const sale of pendingSales) {
      const alreadyAdvanced = await this.ledgerRepository.findBySaleIdAndType(
        sale.id,
        LedgerEntryType.ADVANCE
      );

      if (alreadyAdvanced) {
        // this sale already got its advance in a previous run - skip it.
        // this is the guard against "never advance the same sale twice".
        results.push({ saleId: sale.id, skipped: true, reason: 'already advanced' });
        continue;
      }

      const amount = this.payoutCalculationService.calculateAdvanceAmount(sale.earning);
      const entry = new LedgerEntry({
        id: generateId('ledger'),
        userId,
        saleId: sale.id,
        type: LedgerEntryType.ADVANCE,
        amount,
      });

      await this.ledgerRepository.save(entry);
      results.push({ saleId: sale.id, skipped: false, amount });
    }

    return results;
  }
}

module.exports = { AdvancePayoutService };
