const { buildContainer } = require('../src/config/container');
const { Sale } = require('../src/entities/Sale');
const { generateId } = require('../src/utils/idGenerator');

describe('AdvancePayoutService', () => {
  test('running the job twice does not double-pay the same sale', async () => {
    const { repositories, services } = buildContainer();
    const { saleRepository, ledgerRepository } = repositories;
    const { advancePayoutService } = services;

    const sale = new Sale({
      id: generateId('sale'),
      userId: 'jane_doe',
      brand: 'brand_2',
      status: 'pending',
      earning: 100,
    });
    await saleRepository.save(sale);

    await advancePayoutService.runForUser('jane_doe');
    const secondRun = await advancePayoutService.runForUser('jane_doe');

    expect(secondRun[0].skipped).toBe(true);
    const total = await ledgerRepository.sumByUser('jane_doe');
    expect(total).toBe(10); // only one advance of 10, not 20
  });

  test('sale that is not pending is not touched by the job', async () => {
    const { repositories, services } = buildContainer();
    const { saleRepository } = repositories;
    const { advancePayoutService } = services;

    const sale = new Sale({
      id: generateId('sale'),
      userId: 'user_x',
      brand: 'brand_1',
      status: 'approved',
      earning: 100,
    });
    await saleRepository.save(sale);

    const results = await advancePayoutService.runForUser('user_x');
    expect(results).toHaveLength(0);
  });
});
