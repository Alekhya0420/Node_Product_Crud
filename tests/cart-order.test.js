const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { CartModel } = require('../dist/models/user/cart.module');
const { ProductModel } = require('../dist/models/product.model');
const { InventoryModel } = require('../dist/models/inventory.model');
const { OrderModel } = require('../dist/models/user/order.model');
const cart = require('../dist/controllers/user/cart.controller');
const { placeOrder } = require('../dist/controllers/user/order.controller');
const uri = process.env.TEST_MONGO_URI;
const userId = new mongoose.Types.ObjectId().toString();
const otherUserId = new mongoose.Types.ObjectId().toString();

async function call(handler, body = {}, user = userId) {
  const response = { code: 200, body: undefined,
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; return this; },
  };
  await handler({ user: { id: user, role: 'user' }, body }, response);
  return response;
}

async function product(sku, stock = 5) {
  const p = await ProductModel.create({ name: sku, sku, costPrice: 5, sellingPrice: 12.5 });
  await InventoryModel.create({ productId: p._id, quantity: stock, minThreshold: 1 });
  return p;
}

before(async () => {
  if (!uri) return;
  // Always use a fresh test database, never the database named in the URI.
  await mongoose.connect(uri, { dbName: `cart_order_test_${Date.now()}` });
  await Promise.all([CartModel.init(), ProductModel.init(), InventoryModel.init(), OrderModel.init()]);
});
after(async () => {
  if (!uri) return;
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
beforeEach(async () => {
  if (!uri) return;
  for (const model of [CartModel, ProductModel, InventoryModel, OrderModel]) await model.deleteMany({});
});
const integration = (name, fn) => test(name, { skip: !uri && 'Set TEST_MONGO_URI to a local replica set' }, fn);

integration('cart add, merge, edit, view, remove; ownership stays isolated', async () => {
  const p = await product('CART');
  const input = { productId: p.id, quantity: 2 };
  assert.equal((await call(cart.addToCart, input)).code, 200);
  await call(cart.addToCart, input);
  assert.equal((await CartModel.findOne()).items[0].quantity, 4);
  assert.equal((await call(cart.updateCartItem, { ...input, quantity: 3 })).code, 200);
  const view = await call(cart.getMyCart);
  assert.equal(view.body.data.items[0].productId.sellingPrice, 12.5);
  assert.equal(view.body.data.items[0].quantity, 3);
  assert.deepEqual((await call(cart.getMyCart, {}, otherUserId)).body.data.items, []);
  assert.equal((await call(cart.removeFromCart, input, otherUserId)).code, 404);
  assert.equal((await call(cart.removeFromCart, input)).code, 200);
  assert.equal((await CartModel.findOne()).items.length, 0);
});

integration('reject invalid ids, fractional/string/negative quantities, inactive and missing products', async () => {
  const p = await product('INVALID');
  for (const quantity of [0, -1, 1.5, '2', null, Number.MAX_SAFE_INTEGER + 1]) {
    for (const handler of [cart.addToCart, cart.updateCartItem]) {
      assert.equal((await call(handler, { productId: p.id, quantity })).code, 400);
    }
  }
  assert.equal((await call(cart.addToCart, { productId: 'bad', quantity: 1 })).code, 400);
  assert.equal((await call(cart.removeFromCart, {})).code, 400);
  assert.equal((await call(cart.addToCart, { productId: new mongoose.Types.ObjectId().toString(), quantity: 1 })).code, 404);
  p.status = 'inactive'; await p.save();
  assert.equal((await call(cart.addToCart, { productId: p.id, quantity: 1 })).code, 400);
});

integration('checkout all items uses server prices and clears only buyer cart', async () => {
  const a = await product('A', 3), b = await product('B', 1);
  await call(cart.addToCart, { productId: a.id, quantity: 2 });
  await call(cart.addToCart, { productId: b.id, quantity: 1 });
  await call(cart.addToCart, { productId: a.id, quantity: 1 }, otherUserId);
  const result = await call(placeOrder, { totalAmount: 0, price: 0 });
  assert.equal(result.code, 201);
  assert.equal(result.body.data.totalAmount, 37.5);
  assert.equal(result.body.data.items.length, 2);
  assert.equal(result.body.data.status, 'pending');
  assert.equal(await CartModel.countDocuments({ userId }), 0);
  assert.equal(await CartModel.countDocuments({ userId: otherUserId }), 1);
  assert.equal((await InventoryModel.findOne({ productId: a._id })).status, 'low_stock');
  assert.equal((await InventoryModel.findOne({ productId: b._id })).status, 'out_of_stock');
  a.sellingPrice = 100; await a.save();
  assert.equal((await OrderModel.findOne()).items[0].price, 12.5);
  assert.equal((await call(placeOrder)).code, 400);
});

integration('later stock failure rolls back earlier stock change, keeps cart, creates no order', async () => {
  const a = await product('FIRST', 5), b = await product('SHORT', 0);
  await call(cart.addToCart, { productId: a.id, quantity: 2 });
  await call(cart.addToCart, { productId: b.id, quantity: 1 });
  assert.equal((await call(placeOrder)).code, 409);
  assert.equal((await InventoryModel.findOne({ productId: a._id })).quantity, 5);
  assert.equal((await CartModel.findOne()).items.length, 2);
  assert.equal(await OrderModel.countDocuments(), 0);
});

integration('missing or inactive products cannot be ordered', async () => {
  const p = await product('UNAVAILABLE');
  await call(cart.addToCart, { productId: p.id, quantity: 1 });
  p.status = 'inactive'; await p.save();
  assert.equal((await call(placeOrder)).code, 400);
  await p.deleteOne();
  assert.equal((await call(placeOrder)).code, 400);
  assert.equal(await OrderModel.countDocuments(), 0);
  assert.equal((await InventoryModel.findOne()).quantity, 5);
});

integration('concurrent buyers cannot oversell final unit', async () => {
  const p = await product('LAST', 1);
  for (const user of [userId, otherUserId]) await call(cart.addToCart, { productId: p.id, quantity: 1 }, user);
  const results = await Promise.all([call(placeOrder), call(placeOrder, {}, otherUserId)]);
  assert.deepEqual(results.map(r => r.code).sort(), [201, 409]);
  assert.equal((await InventoryModel.findOne()).quantity, 0);
  assert.equal(await OrderModel.countDocuments(), 1);
  assert.equal(await CartModel.countDocuments(), 1);
});

integration('concurrent checkout of same cart creates one order', async () => {
  const p = await product('DOUBLE', 5);
  await call(cart.addToCart, { productId: p.id, quantity: 2 });
  const results = await Promise.all([call(placeOrder), call(placeOrder)]);
  assert.deepEqual(results.map(r => r.code).sort(), [201, 400]);
  assert.equal(await OrderModel.countDocuments(), 1);
  assert.equal((await InventoryModel.findOne()).quantity, 3);
});

integration('stale cart save cannot overwrite another edit', async () => {
  const p = await product('STALE');
  await call(cart.addToCart, { productId: p.id, quantity: 1 });
  const first = await CartModel.findOne(), stale = await CartModel.findOne();
  first.items[0].quantity = 2; await first.save();
  stale.items[0].quantity = 3;
  await assert.rejects(stale.save(), mongoose.Error.VersionError);
});
