const express = require('express');
const { makeSaleController } = require('../controllers/saleController');
const { makePayoutController } = require('../controllers/payoutController');
const { makeWithdrawalController } = require('../controllers/withdrawalController');

function buildRoutes(container) {
  const router = express.Router();

  const saleController = makeSaleController({
    saleRepository: container.repositories.saleRepository,
    reconciliationService: container.services.reconciliationService,
  });

  const payoutController = makePayoutController({
    advancePayoutService: container.services.advancePayoutService,
    ledgerRepository: container.repositories.ledgerRepository,
  });

  const withdrawalController = makeWithdrawalController({
    withdrawalService: container.services.withdrawalService,
  });

  // sales
  router.post('/sales', saleController.createSale);
  router.post('/sales/:id/reconcile', saleController.reconcileSale);
  router.get('/users/:userId/sales', saleController.getSalesForUser);

  // payouts / ledger
  router.post('/users/:userId/advance-payout/run', payoutController.runAdvancePayout);
  router.get('/users/:userId/ledger', payoutController.getLedger);

  // withdrawals
  router.get('/users/:userId/balance', withdrawalController.getBalance);
  router.post('/users/:userId/withdrawals', withdrawalController.requestWithdrawal);
  router.post('/withdrawals/:id/webhook', withdrawalController.webhookSettleWithdrawal);

  return router;
}

module.exports = { buildRoutes };
