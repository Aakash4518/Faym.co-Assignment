const { LedgerEntry, LedgerEntryType } = require('../entities/LedgerEntry');
const { generateId } = require('../utils/idGenerator');

/**
 * One sale reconciled at a time - matches how an admin panel would
 * actually call this (a person clicking "approve" on one row, or a
 * webhook from the brand's system telling us a return happened).
 *
 * If advancePaid is 0 (sale had no advance job run against it yet,
 * e.g. it was reconciled same-day before the advance job's cron fired),
 * the adjustment math still works - approved just pays the full earning,
 * rejected pays/adjusts nothing. No special-casing needed.
 */
class ReconciliationService {
  constructor({ saleRepository, ledgerRepository, payoutCalculationService }) {
    this.saleRepository = saleRepository;
    this.ledgerRepository = ledgerRepository;
    this.payoutCalculationService = payoutCalculationService;
  }

  async reconcileSale(saleId, newStatus) {
    const sale = await this.saleRepository.findById(saleId);
    if (!sale) throw new Error(`sale ${saleId} not found`);

    const existingAdjustment = await this.ledgerRepository.findBySaleIdAndType(
      saleId,
      LedgerEntryType.ADJUSTMENT
    );
    if (existingAdjustment) {
      throw new Error(`sale ${saleId} was already reconciled`);
    }

    const advanceEntry = await this.ledgerRepository.findBySaleIdAndType(
      saleId,
      LedgerEntryType.ADVANCE
    );
    const advancePaid = advanceEntry ? advanceEntry.amount : 0;

    // this throws if sale isn't currently pending - keeps us from
    // reconciling the same sale twice through two different entry points
    sale.markReconciled(newStatus);
    await this.saleRepository.save(sale);

    const adjustmentAmount = this.payoutCalculationService.calculateReconciliationAdjustment({
      status: newStatus,
      earning: sale.earning,
      advancePaid,
    });

    const entry = new LedgerEntry({
      id: generateId('ledger'),
      userId: sale.userId,
      saleId: sale.id,
      type: LedgerEntryType.ADJUSTMENT,
      amount: adjustmentAmount,
    });
    await this.ledgerRepository.save(entry);

    return { sale, adjustmentAmount, advancePaid };
  }
}

module.exports = { ReconciliationService };
