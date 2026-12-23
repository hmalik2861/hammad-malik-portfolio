const { once } = require('node:events');
const { readFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const path = require('node:path');

async function serveOrders() {
  const html = await readFile(path.join(__dirname, 'orders.html'));
  const server = createServer((request, response) => {
    if (request.method === 'GET' && request.url === '/') {
      response.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      response.end(html);
      return;
    }

    response.writeHead(404);
    response.end();
  });

  const listening = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await listening;
  return {
    baseUrl: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    }),
  };
}

module.exports = { serveOrders };
