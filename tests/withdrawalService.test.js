const { buildContainer } = require('../src/config/container');
const { Sale } = require('../src/entities/Sale');
const { generateId } = require('../src/utils/idGenerator');

async function seedApprovedSale({ repositories, services }, userId, earning) {
  const sale = new Sale({
    id: generateId('sale'),
    userId,
    brand: 'brand_1',
    status: 'pending',
    earning,
  });
  await repositories.saleRepository.save(sale);
  await services.reconciliationService.reconcileSale(sale.id, 'approved');
}

describe('WithdrawalService', () => {
  test('cannot withdraw more than available balance', async () => {
    const { repositories, services } = buildContainer();
    await seedApprovedSale({ repositories, services }, 'user_c', 50);

    await expect(services.withdrawalService.requestWithdrawal('user_c', 51)).rejects.toThrow(
      /insufficient balance/
    );
  });

  test('second withdrawal within 24h is rejected', async () => {
    const fixedNow = new Date('2026-07-18T10:00:00Z');
    let now = fixedNow;
    const { repositories, services } = buildContainer();
    // rebuild withdrawalService with an injectable clock for this test
    const { WithdrawalService } = require('../src/services/WithdrawalService');
    services.withdrawalService = new WithdrawalService({
      ledgerRepository: repositories.ledgerRepository,
      withdrawalRepository: repositories.withdrawalRepository,
      payoutCalculationService: services.payoutCalculationService,
      clock: () => now,
    });

    await seedApprovedSale({ repositories, services }, 'user_d', 200);

    const first = await services.withdrawalService.requestWithdrawal('user_d', 50);
    await services.withdrawalService.settleWithdrawal(first.id, 'success');

    // still within the same day
    now = new Date('2026-07-18T15:00:00Z');
    await expect(services.withdrawalService.requestWithdrawal('user_d', 20)).rejects.toThrow(
      /not allowed yet/
    );

    // 25 hours later, should be allowed
    now = new Date('2026-07-19T11:00:00Z');
    const second = await services.withdrawalService.requestWithdrawal('user_d', 20);
    expect(second.status).toBe('pending');
  });

  test('a failed withdrawal frees up the balance for another attempt (Q2)', async () => {
    const { repositories, services } = buildContainer();
    await seedApprovedSale({ repositories, services }, 'user_e', 100);

    const first = await services.withdrawalService.requestWithdrawal('user_e', 100);
    // balance should be fully held while pending
    expect(await services.withdrawalService.getAvailableBalance('user_e')).toBe(0);

    await services.withdrawalService.settleWithdrawal(first.id, 'failed');

    // money should be back
    expect(await services.withdrawalService.getAvailableBalance('user_e')).toBe(100);

    // and the user should be able to withdraw it again
    const retry = await services.withdrawalService.requestWithdrawal('user_e', 100);
    expect(retry.status).toBe('pending');
  });

  test('cannot settle the same withdrawal twice', async () => {
    const { repositories, services } = buildContainer();
    await seedApprovedSale({ repositories, services }, 'user_f', 30);

    const request = await services.withdrawalService.requestWithdrawal('user_f', 30);
    await services.withdrawalService.settleWithdrawal(request.id, 'success');

    await expect(services.withdrawalService.settleWithdrawal(request.id, 'failed')).rejects.toThrow(
      /already settled/
    );
  });
});
