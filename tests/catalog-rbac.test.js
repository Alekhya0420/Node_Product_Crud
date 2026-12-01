const { test, after, mock } = require('node:test');
const assert = require('node:assert/strict');
const service = require('../dist/services/auth-session.service');
// Isolate routing/permissions. Session verification has its own integration tests.
mock.method(service, 'authenticateAccessToken', async token => {
  if (!['admin', 'user'].includes(token)) throw new Error('Invalid token');
  return { id: 'test-account', role: token, sessionId: 'test-session', familyId: 'test-family' };
});
for (const name of ['product', 'category', 'inventory', 'dashboard']) {
  const controllers = require(`../dist/controllers/${name}.controller`);
  for (const key of Object.keys(controllers)) {
    mock.method(controllers, key, (_req, res) => res.json({ controller: key }));
  }
}
const routers = Object.fromEntries(['product', 'category', 'inventory', 'dashboard'].map(name =>
  [name, require(`../dist/routes/${name}.routes`).default]));
after(() => mock.restoreAll());

async function request(name, method, path, role) {
  const router = routers[name];
  const res = { code: 200, body: undefined,
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; return this; },
  };
  const req = { headers: role ? { authorization: `Bearer ${role}` } : {}, params: {}, body: {} };
  const route = router.stack.find(layer => layer.route?.path === path && layer.route.methods[method]);
  assert.ok(route, `${name}: ${method} ${path} exists`);
  for (const layer of [...router.stack.filter(layer => !layer.route), ...route.route.stack]) {
    let next = false;
    await layer.handle(req, res, () => { next = true; });
    if (!next) return res;
  }
  return res;
}
const matrix = [
  ['product', 'get', '/', 'getAllProducts', true],
  ['product', 'get', '/:id', 'getOneProduct', true],
  ['product', 'post', '/', 'createProduct'],
  ['product', 'patch', '/:id', 'updateProduct'],
  ['product', 'delete', '/bulk', 'bulkDeleteProduct'],
  ['product', 'delete', '/:id', 'deleteProduct'],
  ['category', 'get', '/', 'getCategories'],
  ['category', 'get', '/:id', 'getCategoryById'],
  ['category', 'post', '/', 'createCategory'],
  ['category', 'patch', '/:id', 'updateCategory'],
  ['category', 'delete', '/bulk', 'bulkDeleteCategory'],
  ['category', 'delete', '/:id', 'deleteCategory'],
  ['inventory', 'get', '/getAllInventories', 'getInventories'],
  ['inventory', 'get', '/low-stock', 'getLowStockInventory'],
  ['inventory', 'get', '/:id', 'getInventoryById'],
  ['inventory', 'post', '/create-inventory', 'createInventory'],
  ['inventory', 'patch', '/:id', 'updateInventory'],
  ['inventory', 'delete', '/:id', 'deleteInventory'],
  ['dashboard', 'get', '/summary', 'getDashboardSummary'],
];

test('users can view products but cannot access management APIs', async () => {
  for (const [name, method, path, controller, userAllowed] of matrix) {
    const res = await request(name, method, path, 'user');
    assert.equal(res.code, userAllowed ? 200 : 403, `${name}: ${method} ${path}`);
    if (userAllowed) assert.equal(res.body.controller, controller);
    else assert.equal(res.body.controller, undefined);
  }
});
test('admin routes call the correct catalog/inventory/dashboard controllers', async () => {
  for (const [name, method, path, controller] of matrix) {
    const res = await request(name, method, path, 'admin');
    assert.equal(res.code, 200);
    assert.equal(res.body.controller, controller, `${name}: ${method} ${path}`);
  }
});
test('all catalog/management routes require authentication', async () => {
  for (const [name, method, path] of matrix) {
    assert.equal((await request(name, method, path)).code, 401);
  }
});
test('bulk delete routes precede parameter routes', () => {
  for (const name of ['product', 'category']) {
    const deletes = routers[name].stack.filter(layer => layer.route?.methods.delete);
    assert.deepEqual(deletes.map(layer => layer.route.path), ['/bulk', '/:id']);
  }
});
