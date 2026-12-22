const { databaseConfig, serverConfig, checkConnection } = require('../src/config/environment');
const env = { NODE_ENV: 'test', DB_HOST: '127.0.0.1', DB_PORT: '33106',
  DB_NAME: 'campushub_ai_v3_test', DB_USER: 'campushub_ai_test', DB_PASSWORD: 'placeholder' };

test.each([
  { DB_NAME: 'campushub' }, { DB_NAME: 'campushub_ai_v3' }, { NODE_ENV: 'development' },
  { NODE_ENV: 'other' }, { DB_PORT: '33306' }, { DB_HOST: 'remote' }, { DB_USER: 'root' }, { DB_PASSWORD: '' },
])('reject unsafe configuration %j', change => {
  expect(() => databaseConfig({ ...env, ...change })).toThrow();
});

test.each([{ db: 'campushub_ai_v3' }, { port: 33306 }, { account: 'root@localhost' }])(
  'reject mismatched live connection %j', async change => {
    const row = { db: env.DB_NAME, port: 33106, account: env.DB_USER + '@127.0.0.1', ...change };
    await expect(checkConnection({ query: async () => [[row]] }, databaseConfig(env))).rejects.toThrow('mismatch');
  });

test('validate runtime settings', () => {
  const valid = { PORT: '3100', JWT_SECRET: 'x'.repeat(32), MODEL_MODE: 'rule' };
  expect(serverConfig(valid).port).toBe(3100);
  expect(() => serverConfig({ ...valid, JWT_SECRET: '' })).toThrow();
  expect(() => serverConfig({ ...valid, PORT: '3000' })).toThrow();
  expect(() => serverConfig({ ...valid, MODEL_MODE: 'other' })).toThrow();
});

test('importing app and listener does not bind a port', () => {
  const listen = jest.spyOn(require('node:net').Server.prototype, 'listen').mockImplementation(() => {});
  try {
    require('../src/index');
    require('../src/app').createApp();
    expect(listen).not.toHaveBeenCalled();
  } finally {
    listen.mockRestore();
  }
});
