function makeWithdrawalController({ withdrawalService }) {
  return {
    async getBalance(req, res) {
      const { userId } = req.params;
      const balance = await withdrawalService.getAvailableBalance(userId);
      res.json({ userId, availableBalance: balance });
    },

    async requestWithdrawal(req, res) {
      try {
        const { userId } = req.params;
        const { amount } = req.body;
        if (!amount || amount <= 0) {
          return res.status(400).json({ error: 'amount must be a positive number' });
        }
        const request = await withdrawalService.requestWithdrawal(userId, amount);
        res.status(201).json(request);
      } catch (err) {
        // insufficient balance / cooldown errors both land here as 400s -
        // could split into 402/429 but didn't want to over-engineer status
        // codes for what's essentially two flavors of "not right now"
        res.status(400).json({ error: err.message });
      }
    },

    // simulates the payment gateway calling back to tell us what happened
    async webhookSettleWithdrawal(req, res) {
      try {
        const { id } = req.params;
        const { status } = req.body;
        const allowed = ['success', 'failed', 'cancelled', 'rejected'];
        if (!allowed.includes(status)) {
          return res.status(400).json({ error: `status must be one of ${allowed.join(', ')}` });
        }
        const request = await withdrawalService.settleWithdrawal(id, status);
        res.json(request);
      } catch (err) {
        res.status(400).json({ error: err.message });
      }
    },
  };
}

module.exports = { makeWithdrawalController };
