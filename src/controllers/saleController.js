const { Sale } = require('../entities/Sale');
const { generateId } = require('../utils/idGenerator');

/**
 * Controllers stay thin - parse request, call a service, shape the
 * response. No business logic here. If you're tempted to write an if/else
 * on sale.status inside a controller, it belongs in a service instead.
 */
function makeSaleController({ saleRepository, reconciliationService }) {
  return {
    async createSale(req, res) {
      try {
        const { userId, brand, earning } = req.body;
        if (!userId || !brand || earning === undefined) {
          return res.status(400).json({ error: 'userId, brand and earning are required' });
        }

        const sale = new Sale({
          id: generateId('sale'),
          userId,
          brand,
          status: 'pending',
          earning,
        });
        await saleRepository.save(sale);
        res.status(201).json(sale);
      } catch (err) {
        res.status(400).json({ error: err.message });
      }
    },

    async reconcileSale(req, res) {
      try {
        const { id } = req.params;
        const { status } = req.body;
        if (!['approved', 'rejected'].includes(status)) {
          return res.status(400).json({ error: 'status must be approved or rejected' });
        }

        const result = await reconciliationService.reconcileSale(id, status);
        res.json(result);
      } catch (err) {
        res.status(400).json({ error: err.message });
      }
    },

    async getSalesForUser(req, res) {
      const { userId } = req.params;
      const sales = await saleRepository.findAllByUser(userId);
      res.json(sales);
    },
  };
}

module.exports = { makeSaleController };
