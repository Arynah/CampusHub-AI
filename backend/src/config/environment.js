const path = require('node:path');

const targets = {
  development: { database: 'campushub_ai_v3', user: 'campushub_ai_app', file: '.env' },
  test: { database: 'campushub_ai_v3_test', user: 'campushub_ai_test', file: '.env.test' },
};

function targetFor(mode) {
  if (!Object.hasOwn(targets, mode)) throw new Error('Unsupported NODE_ENV');
  return targets[mode];
}

function databaseConfig(env) {
  const target = targetFor(env.NODE_ENV);
  if (env.DB_HOST !== '127.0.0.1' || env.DB_PORT !== '33106' ||
      env.DB_NAME !== target.database || env.DB_USER !== target.user || !env.DB_PASSWORD?.trim()) {
    throw new Error('Refusing unexpected database, host, port or credentials');
  }
  return { host: env.DB_HOST, port: Number(env.DB_PORT), user: target.user,
    password: env.DB_PASSWORD, database: target.database, charset: 'utf8mb4' };
}

function loadEnvironment() {
  const mode = process.env.NODE_ENV || 'development';
  const target = targetFor(mode);
  require('dotenv').config({ path: path.resolve(__dirname, '../..', target.file) });
  process.env.NODE_ENV ??= mode;
  if (process.env.NODE_ENV !== mode) throw new Error('Environment file mismatch');
  return databaseConfig(process.env);
}

function serverConfig(env) {
  if (env.PORT !== '3100') throw new Error('Expected PORT=3100');
  if (!env.JWT_SECRET || env.JWT_SECRET.trim().length < 32) throw new Error('Missing or short JWT_SECRET');
  if (!['rule', 'cloud', 'local'].includes(env.MODEL_MODE)) throw new Error('Invalid MODEL_MODE');
  return { port: Number(env.PORT), modelMode: env.MODEL_MODE };
}

async function checkConnection(conn, config) {
  const [[row]] = await conn.query('SELECT DATABASE() AS db, @@port AS port, CURRENT_USER() AS account');
  if (row.db !== config.database || row.port !== config.port ||
      row.account !== config.user + '@127.0.0.1') {
    throw new Error('Connected database or account mismatch');
  }
}

module.exports = { targetFor, loadEnvironment, databaseConfig, serverConfig, checkConnection };
