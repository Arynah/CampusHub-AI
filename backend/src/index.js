const { once } = require('node:events');
const { serverConfig } = require('./config/environment');
const db = require('./config/db');
const { createApp } = require('./app');

async function start() {
  await db.testConnection();
  const { port, modelMode } = serverConfig(process.env);
  const server = createApp().listen(port, '127.0.0.1');
  await once(server, 'listening');
  console.log(`CampusHub http://127.0.0.1:${port} (${process.env.NODE_ENV}, MODEL_MODE=${modelMode})`);
  return server;
}

if (require.main === module) {
  start().catch(async err => {
    console.error('Startup refused:', err.code || err.message);
    await db.close();
    process.exitCode = 1;
  });
}

module.exports = { start };
