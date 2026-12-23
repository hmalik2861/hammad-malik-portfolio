const { defineConfig } = require('cypress');
const { serveOrders } = require('./orders-server.cjs');

module.exports = defineConfig({
  allowCypressEnv: false,
  screenshotsFolder: 'test-results/cypress/screenshots',
  video: false,
  e2e: {
    supportFile: false,
    async setupNodeEvents(on, config) {
      const app = await serveOrders();
      on('after:run', app.close);
      config.baseUrl = app.baseUrl;
      return config;
    },
  },
});
