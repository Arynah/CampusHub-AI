// Only this one-shot tool reads the local admin credential.
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const mysql = require('mysql2/promise');
const { targetFor } = require('../src/config/environment');

const infra = path.resolve(__dirname, '../../infra');
const host = '127.0.0.1';
const port = 33106;
const secret = () => randomBytes(32).toString('hex');

async function migrate(conn, database) {
  await conn.changeUser({ database });
  const [[row]] = await conn.query('SELECT DATABASE() AS db');
  if (row.db !== database) throw new Error('Wrong schema');
  await conn.query('SELECT max_acceptors FROM task LIMIT 0');
  const ddl = ['002-drafts.sql','003-workflow.sql','004-invitation.sql','005-sync.sql'].map(f => fs.readFileSync(path.join(infra, f), 'utf8')).join('\n');
  for (const sql of ddl.split(';').map(s => s.trim()).filter(Boolean)) {
    if (!/^CREATE TABLE IF NOT EXISTS ai_(draft|turn|flow|response|action|event|handoff|invitation|feed|cursor|chat) \(/.test(sql)) throw new Error('Invalid migration');
    await conn.query(sql);
  }
  await conn.query('SELECT id, owner_id, version, snapshot, sources FROM ai_draft LIMIT 0');
  await conn.query('SELECT owner_id, request_key, digest, result FROM ai_turn LIMIT 0');
  console.log(database, '002/003/004/005 checked');
}

async function main() {
  const action = process.argv[2];
  if (!['init', 'stop', 'migrate'].includes(action)) throw new Error('Expected init, migrate or stop');
  const admin = require('dotenv').parse(fs.readFileSync(path.join(infra, 'data/.env.admin')));
  if (!admin.MYSQL_ADMIN_PASSWORD) throw new Error('Missing project credential');
  const conn = await mysql.createConnection({ host, port, user: 'root', password: admin.MYSQL_ADMIN_PASSWORD });
  try {
    const [[server]] = await conn.query('SELECT @@datadir AS dir, @@port AS port, DATABASE() AS db');
    if (server.port !== port || server.db !== null ||
        fs.realpathSync(server.dir) !== fs.realpathSync(path.join(infra, 'data/mysql'))) {
      throw new Error('Unexpected MySQL instance');
    }
    if (action === 'stop') {
      await conn.query('SHUTDOWN');
      return;
    }
    if (action === 'migrate') {
      for (const mode of ['test', 'development']) await migrate(conn, targetFor(mode).database);
      return;
    }
    const sql = fs.readFileSync(path.join(infra, '001-schema.sql'), 'utf8')
      .replace(/^--.*$/gm, '').split(';').map(s => s.trim()).filter(Boolean);
    if (sql.filter(s => /^CREATE TABLE /.test(s)).length !== 12 ||
        sql.some(s => !/^CREATE (TABLE|INDEX) \w+\s/.test(s) || /\b(DROP|TRUNCATE|USE)\b/i.test(s))) {
      throw new Error('Invalid schema');
    }
    const configs = ['development', 'test'].map(mode => {
      const target = targetFor(mode);
      return { ...target, mode, file: path.resolve(__dirname, '..', target.file) };
    });
    for (const { database, user, file } of configs) {
      const [dbs] = await conn.query('SELECT 1 FROM information_schema.schemata WHERE schema_name=?', [database]);
      const [users] = await conn.query('SELECT 1 FROM mysql.user WHERE user=?', [user]);
      if (dbs.length || users.length || fs.existsSync(file)) {
        throw new Error('Existing schema, account or file. Use a versioned migration.');
      }
    }
    for (const { database, user, mode, file } of configs) {
      const password = secret();
      const config = fs.readFileSync(path.resolve(__dirname, '../.env.example'), 'utf8')
        .replace(/^NODE_ENV=.*$/m, 'NODE_ENV=' + mode)
        .replace(/^DB_NAME=.*$/m, 'DB_NAME=' + database)
        .replace(/^DB_USER=.*$/m, 'DB_USER=' + user)
        .replace(/^DB_PASSWORD=.*$/m, 'DB_PASSWORD=' + password)
        .replace(/^JWT_SECRET=.*$/m, 'JWT_SECRET=' + secret());
      fs.writeFileSync(file, config, { flag: 'wx', mode: 0o600 });
      await conn.query('CREATE DATABASE ?? CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci', [database]);
      await conn.changeUser({ database });
      const [[row]] = await conn.query('SELECT DATABASE() AS db');
      const [tables] = await conn.query('SHOW TABLES');
      if (row.db !== database || tables.length) throw new Error('Expected new empty schema');
      for (const statement of sql) await conn.query(statement);
      await migrate(conn, database);
      await conn.query('CREATE USER ?@? IDENTIFIED BY ?', [user, host, password]);
      // MySQL schema grants use wildcard matching even for quoted identifiers.
      await conn.query('GRANT SELECT, INSERT, UPDATE, DELETE ON ??.* TO ?@?',
        [database.replaceAll('_', '\\_'), user, host]);
      console.log(database, (await conn.query('SHOW TABLES'))[0].length, 'tables');
    }
  } finally {
    await conn.end();
  }
}

main().catch(err => {
  console.error('Database operation refused:', err.code || err.message);
  process.exitCode = 1;
});
