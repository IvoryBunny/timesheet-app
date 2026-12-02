// Runs the report date filter against a real in-memory SQLite database, because the
// global sqlite3 mock in setup.js hides how work_entries.date is stored (integer ms).
jest.unmock('sqlite3');
jest.mock('../../middleware/auth', () => ({
  authenticateUser: (req, res, next) => {
    req.userEmail = 'test@example.com';
    next();
  }
}));

const request = require('supertest');
const express = require('express');
const { getDatabase, initializeDatabase, closeDatabase } = require('../../database/init');
const reportRoutes = require('../../routes/reports');

const app = express();
app.use('/api/reports', reportRoutes);

const dbRun = (sql, params = []) =>
  new Promise((resolve, reject) =>
    getDatabase().run(sql, params, function (err) { return err ? reject(err) : resolve(this); })
  );

describe('GET /api/reports/client/:id date range (real SQLite)', () => {
  let logSpy, clientId;

  beforeAll(async () => {
    logSpy = jest.spyOn(console, 'log').mockImplementation();
    await initializeDatabase();
    await dbRun('INSERT INTO users (email) VALUES (?)', ['test@example.com']);
    clientId = (await dbRun('INSERT INTO clients (name, user_email) VALUES (?, ?)',
      ['Acme', 'test@example.com'])).lastID;
    // Same storage as the create route: Joi.date() value bound as epoch ms
    for (const day of ['2023-12-31', '2024-01-01', '2024-01-15', '2024-01-31', '2024-02-01']) {
      await dbRun(
        'INSERT INTO work_entries (client_id, user_email, hours, description, date) VALUES (?, ?, ?, ?, ?)',
        [clientId, 'test@example.com', 1, day, Date.parse(day)]
      );
    }
  });

  afterAll(async () => {
    await closeDatabase();
    logSpy.mockRestore();
  });

  const descriptions = (res) => res.body.workEntries.map((e) => e.description).sort();

  test('includes both boundary days of an inclusive range', async () => {
    const res = await request(app)
      .get(`/api/reports/client/${clientId}?startDate=2024-01-01&endDate=2024-01-31`);

    expect(res.status).toBe(200);
    expect(descriptions(res)).toEqual(['2024-01-01', '2024-01-15', '2024-01-31']);
    expect(res.body.totalHours).toBe(3);
  });

  test('applies open-ended startDate and endDate filters', async () => {
    const from = await request(app).get(`/api/reports/client/${clientId}?startDate=2024-01-31`);
    const to = await request(app).get(`/api/reports/client/${clientId}?endDate=2024-01-01`);

    expect(descriptions(from)).toEqual(['2024-01-31', '2024-02-01']);
    expect(descriptions(to)).toEqual(['2023-12-31', '2024-01-01']);
  });

  test('returns all entries without date params', async () => {
    const res = await request(app).get(`/api/reports/client/${clientId}`);

    expect(res.body.entryCount).toBe(5);
  });
});
