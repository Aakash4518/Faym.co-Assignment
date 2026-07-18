const { PayoutCalculationService } = require('../src/services/PayoutCalculationService');

describe('PayoutCalculationService', () => {
  const calc = new PayoutCalculationService();

  test('advance is 10% of earning', () => {
    expect(calc.calculateAdvanceAmount(40)).toBe(4);
    expect(calc.calculateAdvanceAmount(30)).toBe(3);
    expect(calc.calculateAdvanceAmount(50)).toBe(5);
  });

  test('approved sale pays remaining earning after advance (assignment case 1: 30 -> 27)', () => {
    const adjustment = calc.calculateReconciliationAdjustment({
      status: 'approved',
      earning: 30,
      advancePaid: 3,
    });
    expect(adjustment).toBe(27);
  });

  test('rejected sale claws back the advance (assignment case 2: -5)', () => {
    const adjustment = calc.calculateReconciliationAdjustment({
      status: 'rejected',
      earning: 50,
      advancePaid: 5,
    });
    expect(adjustment).toBe(-5);
  });

  test('unknown status throws instead of silently returning 0', () => {
    expect(() =>
      calc.calculateReconciliationAdjustment({ status: 'pending', earning: 10, advancePaid: 1 })
    ).toThrow();
  });

  test('available balance = ledger total minus held/settled withdrawals', () => {
    const balance = calc.calculateAvailableBalance({
      ledgerTotal: 100,
      heldOrSettledWithdrawals: 40,
    });
    expect(balance).toBe(60);
  });
});
