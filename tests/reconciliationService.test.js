const { buildContainer } = require('../src/config/container');
const { Sale } = require('../src/entities/Sale');
const { generateId } = require('../src/utils/idGenerator');

describe('ReconciliationService', () => {
  test('reconciling the same sale twice throws', async () => {
    const { repositories, services } = buildContainer();
    const { saleRepository } = repositories;
    const { reconciliationService } = services;

    const sale = new Sale({
      id: generateId('sale'),
      userId: 'user_a',
      brand: 'brand_3',
      status: 'pending',
      earning: 20,
    });
    await saleRepository.save(sale);

    await reconciliationService.reconcileSale(sale.id, 'approved');
    await expect(reconciliationService.reconcileSale(sale.id, 'rejected')).rejects.toThrow();
  });

  test('reconciling without a prior advance still pays full earning on approval', async () => {
    const { repositories, services } = buildContainer();
    const { saleRepository, ledgerRepository } = repositories;
    const { reconciliationService } = services;

    // sale reconciled same-day, before the nightly advance job ever ran
    const sale = new Sale({
      id: generateId('sale'),
      userId: 'user_b',
      brand: 'brand_1',
      status: 'pending',
      earning: 75,
    });
    await saleRepository.save(sale);

    await reconciliationService.reconcileSale(sale.id, 'approved');
    const total = await ledgerRepository.sumByUser('user_b');
    expect(total).toBe(75);
  });
});
