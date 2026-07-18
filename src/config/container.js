const { InMemorySaleRepository } = require('../repositories/InMemorySaleRepository');
const { InMemoryLedgerRepository } = require('../repositories/InMemoryLedgerRepository');
const { InMemoryWithdrawalRepository } = require('../repositories/InMemoryWithdrawalRepository');
const { InMemoryUserRepository } = require('../repositories/InMemoryUserRepository');

const { PayoutCalculationService } = require('../services/PayoutCalculationService');
const { AdvancePayoutService } = require('../services/AdvancePayoutService');
const { ReconciliationService } = require('../services/ReconciliationService');
const { WithdrawalService } = require('../services/WithdrawalService');

/**
 * Manual DI - no container library (inversify, awilix, etc). For a
 * project this size a library just adds a decorator/config layer on top
 * of what's basically "new up the things in the right order". If this
 * grew past ~15-20 services with more complex lifetimes (scoped/request-
 * level instances), I'd reach for awilix. Not there yet.
 *
 * buildContainer() is a function (not a singleton export) so tests can
 * call it fresh and get isolated in-memory stores per test file, instead
 * of state leaking between test suites.
 */
function buildContainer() {
  const saleRepository = new InMemorySaleRepository();
  const ledgerRepository = new InMemoryLedgerRepository();
  const withdrawalRepository = new InMemoryWithdrawalRepository();
  const userRepository = new InMemoryUserRepository();

  const payoutCalculationService = new PayoutCalculationService();

  const advancePayoutService = new AdvancePayoutService({
    saleRepository,
    ledgerRepository,
    payoutCalculationService,
  });

  const reconciliationService = new ReconciliationService({
    saleRepository,
    ledgerRepository,
    payoutCalculationService,
  });

  const withdrawalService = new WithdrawalService({
    ledgerRepository,
    withdrawalRepository,
    payoutCalculationService,
  });

  return {
    repositories: { saleRepository, ledgerRepository, withdrawalRepository, userRepository },
    services: {
      payoutCalculationService,
      advancePayoutService,
      reconciliationService,
      withdrawalService,
    },
  };
}

module.exports = { buildContainer };
