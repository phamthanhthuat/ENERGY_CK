const assert = require('assert');

delete process.env.DB_TYPE;
delete process.env.DB_SERVER;
delete process.env.DB_INSTANCE;
delete process.env.DB_DATABASE;
delete process.env.DB_USER;
delete process.env.DB_PASSWORD;

(async () => {
  const { initDatabase, getActiveEngine } = require('./database/db');

  const result = Promise.race([
    initDatabase(),
    new Promise((_, reject) => setTimeout(() => reject(new Error('Database fallback timed out')), 10000))
  ]);

  await result;
  assert.strictEqual(getActiveEngine(), 'sqlite', 'Expected SQLite fallback when the default local SQL Server instance is unavailable');
  console.log('PASS: default local startup falls back to SQLite.');
  process.exit(0);
})().catch((err) => {
  console.error('FAIL:', err.message);
  process.exit(1);
});
