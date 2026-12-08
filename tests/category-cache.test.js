const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { redisClient } = require('../dist/redis/client');
const { CategoryModel } = require('../dist/models/category.model');
const controller = require('../dist/controllers/category.controller');
const response = () => ({ code: 200,
  status(code) { this.code = code; return this; },
  json(body) { this.body = body; return this; },
});
function ready(t) { t.mock.getter(redisClient, 'isReady', () => true); }
function database(t) {
  t.mock.method(CategoryModel, 'find', () => ({ sort: () => ({ skip: () => ({ limit: async () => [{ name: 'books' }] }) }) }));
  t.mock.method(CategoryModel, 'countDocuments', async () => 1);
}

test('cached category list skips MongoDB', async (t) => {
  ready(t);
  const cached = { data: [{ name: 'books' }], totalData: 1 };
  t.mock.method(redisClient, 'hGet', async () => JSON.stringify(cached));
  t.mock.method(CategoryModel, 'find', () => { throw new Error('Must use cache'); });
  const res = response();
  await controller.getCategories({ query: {} }, res);
  assert.equal(res.code, 200);
  assert.deepEqual(res.body, cached);
});

test('cache miss stores MongoDB response; pages and filters have distinct entries', async (t) => {
  ready(t); database(t);
  t.mock.method(redisClient, 'hGet', async () => null);
  const saved = [];
  const transaction = {
    hSet(key, field, value) { saved.push({ key, field, value }); return this; },
    expire(key, ttl, option) { assert.equal(ttl, 300); assert.equal(option, 'NX'); return this; },
    async exec() {},
  };
  t.mock.method(redisClient, 'multi', () => transaction);
  for (const query of [{}, { page: '2', search: 'book', status: 'active' }]) {
    const res = response();
    await controller.getCategories({ query }, res);
    assert.equal(res.code, 200);
    assert.deepEqual(JSON.parse(saved.at(-1).value), res.body);
  }
  assert.notEqual(saved[0].field, saved[1].field);
  assert.equal(saved[0].key, 'ecommerce:categories');
});

test('Redis command errors still return MongoDB response', async (t) => {
  ready(t); database(t);
  t.mock.method(redisClient, 'hGet', async () => { throw new Error('Redis unavailable'); });
  t.mock.method(redisClient, 'multi', () => { throw new Error('Redis unavailable'); });
  const res = response();
  await controller.getCategories({ query: {} }, res);
  assert.equal(res.code, 200);
  assert.equal(res.body.totalData, 1);
});

test('create/update/delete/bulk delete clear only category cache after successful writes', async (t) => {
  ready(t);
  const del = t.mock.method(redisClient, 'del', async () => 1);
  const id = new mongoose.Types.ObjectId().toString();
  t.mock.method(CategoryModel, 'findOne', async () => null);
  t.mock.method(CategoryModel, 'create', async () => ({ name: 'books' }));
  t.mock.method(CategoryModel, 'findById', async () => ({ _id: id }));
  t.mock.method(CategoryModel, 'findByIdAndUpdate', async () => ({ _id: id }));
  t.mock.method(CategoryModel, 'findByIdAndDelete', async () => ({ _id: id }));
  t.mock.method(CategoryModel, 'deleteMany', async () => ({ deletedCount: 1 }));
  for (const fn of ['createCategory', 'updateCategory', 'deleteCategory', 'bulkDeleteCategory']) {
    const res = response();
    await controller[fn]({ params: { id }, body: { name: 'books', ids: [id] } }, res);
    assert.ok(res.code === 200 || res.code === 201, fn);
  }
  assert.equal(del.mock.callCount(), 4);
  assert.ok(del.mock.calls.every(call => call.arguments[0] === 'ecommerce:categories'));
});

test('duplicate category does not clear cache', async (t) => {
  ready(t);
  const del = t.mock.method(redisClient, 'del', async () => 1);
  t.mock.method(CategoryModel, 'findOne', async () => ({ name: 'books' }));
  const res = response();
  await controller.createCategory({ body: { name: 'books' } }, res);
  assert.equal(res.code, 409);
  assert.equal(del.mock.callCount(), 0);
});
