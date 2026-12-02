// Run with plain node, not inside Jest: node-sqlite3 only binds a Date as a number
// when it is an instance of the main-realm Date, and Jest's sandboxed Date is not.
const request = require('supertest');
const express = require('express');
const { getDatabase, initializeDatabase, closeDatabase } = require('../../database/init');
const workEntryRoutes = require('../../routes/workEntries');
const clientRoutes = require('../../routes/clients');

console.log = () => {};

const isoDay = (offsetDays) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().split('T')[0];
};

async function main() {
  await initializeDatabase();
  const app = express();
  app.use(express.json());
  app.use('/api/clients', clientRoutes);
  app.use('/api/work-entries', workEntryRoutes);
  const agent = () => ({
    post: (url) => request(app).post(url).set('x-user-email', 'test@example.com'),
    get: (url) => request(app).get(url).set('x-user-email', 'test@example.com')
  });

  const client = await agent().post('/api/clients').send({ name: 'Acme' });
  const clientId = client.body.client.id;
  const create = (date) =>
    agent().post('/api/work-entries').send({ clientId, hours: 2, description: date, date });

  const oldId = (await create(isoDay(-7))).body.workEntry.id;
  const tomorrowId = (await create(isoDay(1))).body.workEntry.id;
  const dup = await agent().post(`/api/work-entries/${oldId}/duplicate`);
  const list = await agent().get('/api/work-entries');

  const types = await new Promise((resolve, reject) =>
    getDatabase().all('SELECT DISTINCT typeof(date) AS t FROM work_entries', (err, rows) =>
      err ? reject(err) : resolve(rows.map((r) => r.t))
    )
  );

  await closeDatabase();
  process.stdout.write(JSON.stringify({
    dupStatus: dup.status,
    expectedOrder: [tomorrowId, dup.body.workEntry && dup.body.workEntry.id, oldId],
    actualOrder: list.body.workEntries.map((e) => e.id),
    dateTypes: types
  }));
}

main().catch((err) => {
  process.stderr.write(String(err && err.stack));
  process.exit(1);
});
