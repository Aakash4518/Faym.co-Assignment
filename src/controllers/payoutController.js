function makePayoutController({ advancePayoutService, ledgerRepository }) {
  return {
    // in production this would be called by a cron job / queue worker,
    // not a public endpoint - exposing it as a route here just so it's
    // easy to demo and test manually
    async runAdvancePayout(req, res) {
      try {
        const { userId } = req.params;
        const results = await advancePayoutService.runForUser(userId);
        res.json({ userId, results });
      } catch (err) {
        res.status(400).json({ error: err.message });
      }
    },

    async getLedger(req, res) {
      const { userId } = req.params;
      const entries = await ledgerRepository.findAllByUser(userId);
      res.json(entries);
    },
  };
}

module.exports = { makePayoutController };
