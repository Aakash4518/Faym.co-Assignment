const express = require('express');
const { buildContainer } = require('./config/container');
const { buildRoutes } = require('./routes');

function createApp() {
  const app = express();
  app.use(express.json());

  const container = buildContainer();
  app.use('/api', buildRoutes(container));

  // quick health check, mostly useful for the deploy pipeline / uptime checks
  app.get('/health', (req, res) => res.json({ status: 'ok' }));

  app.use((err, req, res, next) => {
    // eslint-disable-next-line no-console
    console.error(err);
    res.status(500).json({ error: 'internal server error' });
  });

  return app;
}

if (require.main === module) {
  const app = createApp();
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => console.log(`payout system listening on port ${PORT}`));
}

module.exports = { createApp };
