const { test, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const { createApp } = require('../../src/app');
const History = require('../../src/models/history.model');
const { connectTestDatabase, clearTestDatabase, disconnectTestDatabase } = require('../helpers/database');

before(connectTestDatabase);
afterEach(clearTestDatabase);
after(disconnectTestDatabase);

test('history filters by stored repairment id, including missing and null ids', async () => {
  const itemId = new mongoose.Types.ObjectId();
  const repairmentId = new mongoose.Types.ObjectId();
  await History.collection.insertMany([
    { item_id: itemId, date: new Date() },
    { item_id: itemId, repairment_id: null, date: new Date() },
    { item_id: itemId, repairment_id: repairmentId, date: new Date() },
  ]);
  const app = createApp();
  for (const [type, count] of [['all', 3], ['item', 2], ['repairment', 1]]) {
    const response = await request(app).get('/api/history').query({ type });
    assert.equal(response.status, 200);
    assert.equal(response.body.data.total, count);
    assert.equal(response.body.data.logs.length, count);
    if (type !== 'all') assert.ok(response.body.data.logs.every(log => log.log_type === type));
  }
});
