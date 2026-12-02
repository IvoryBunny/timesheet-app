// Runs the duplicate route against a real in-memory SQLite database, because the
// global sqlite3 mock in setup.js hides storage-type and foreign-key behaviour.
jest.unmock('sqlite3');
jest.mock('../../middleware/auth', () => ({
  authenticateUser: (req, res, next) => {
    req.userEmail = 'test@example.com';
    next();
  }
}));

const path = require('path');
const { execFileSync } = require('child_process');
const request = require('supertest');
const express = require('express');
const { getDatabase, initializeDatabase, closeDatabase } = require('../../database/init');
const workEntryRoutes = require('../../routes/workEntries');
const clientRoutes = require('../../routes/clients');

const app = express();
app.use(express.json());
app.use('/api/clients', clientRoutes);
app.use('/api/work-entries', workEntryRoutes);

const dbAll = (sql, params = []) =>
  new Promise((resolve, reject) =>
    getDatabase().all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)))
  );

describe('POST /api/work-entries/:id/duplicate (real SQLite)', () => {
  let logSpy, errorSpy;

  beforeAll(async () => {
    logSpy = jest.spyOn(console, 'log').mockImplementation();
    errorSpy = jest.spyOn(console, 'error').mockImplementation();
    await initializeDatabase();
  });

  afterAll(async () => {
    await closeDatabase();
    logSpy.mockRestore();
    errorSpy.mockRestore();
  });

  test('returns 404 and inserts nothing for an entry whose client was deleted', async () => {
    const client = await request(app).post('/api/clients').send({ name: 'Acme' });
    const clientId = client.body.client.id;
    const entry = await request(app)
      .post('/api/work-entries')
      .send({ clientId, hours: 2, description: 'Orphan', date: '2026-01-15' });
    const sourceId = entry.body.workEntry.id;

    const del = await request(app).delete(`/api/clients/${clientId}`);
    expect(del.status).toBe(200);
    const before = await dbAll('SELECT COUNT(*) AS n FROM work_entries');

    const res = await request(app).post(`/api/work-entries/${sourceId}/duplicate`);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Work entry not found' });
    expect(await dbAll('SELECT COUNT(*) AS n FROM work_entries')).toEqual(before);
  });

  test('stores the duplicate date like created entries and sorts it below newer ones', () => {
    // Plain node child process: see the note in fixtures/duplicateSortOrder.js
    const output = execFileSync(
      process.execPath,
      [path.join(__dirname, '../fixtures/duplicateSortOrder.js')],
      { encoding: 'utf8' }
    );
    const result = JSON.parse(output);

    expect(result.dupStatus).toBe(201);
    expect(result.dateTypes).toEqual(['integer']);
    expect(result.actualOrder).toEqual(result.expectedOrder);
  });
});
