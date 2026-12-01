const { test, after, mock } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
// These tests isolate route authorization; session persistence is covered in auth-session.test.js.
const authService = require('../dist/services/auth-session.service');
mock.method(authService, 'authenticateAccessToken', async token => jwt.verify(token, process.env.ACCESS_TOKEN_SECRET));
const router = require('../dist/routes/socket/socket.routes').default;
const { ConversationModel } = require('../dist/models/socket/conversation.model');
const { MessageModel } = require('../dist/models/socket/message.models');

const ownerId = new mongoose.Types.ObjectId().toString();
const otherId = new mongoose.Types.ObjectId().toString();
const conversationId = new mongoose.Types.ObjectId().toString();
const originalSecret = process.env.ACCESS_TOKEN_SECRET;
process.env.ACCESS_TOKEN_SECRET = 'chat-rbac-test-secret';
after(() => {
  mock.restoreAll();
  if (originalSecret === undefined) delete process.env.ACCESS_TOKEN_SECRET;
  else process.env.ACCESS_TOKEN_SECRET = originalSecret;
});

async function request(path, { role = 'user', id = ownerId, token = true, chatId = conversationId } = {}) {
  const route = router.stack.find(layer => layer.route?.path === path).route;
  const req = {
    headers: token ? { authorization: `Bearer ${jwt.sign({ id, role }, process.env.ACCESS_TOKEN_SECRET)}` } : {},
    params: { conversationId: chatId },
  };
  const res = {
    code: 200, body: undefined,
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; return this; },
  };
  for (const layer of route.stack) {
    let proceed = false;
    await layer.handle(req, res, () => { proceed = true; });
    if (!proceed) break;
  }
  return res;
}

const messagesPath = '/messages/:conversationId';
test('both chat routes require authentication', async () => {
  for (const path of ['/conversations', messagesPath]) {
    assert.equal((await request(path, { token: false })).code, 401);
  }
});

test('conversation listing is admin-only', async (t) => {
  t.mock.method(ConversationModel, 'find', () => ({ populate: async () => [] }));
  assert.equal((await request('/conversations')).code, 403);
  assert.equal((await request('/conversations', { role: 'admin' })).code, 200);
});

test('owner and admin can read messages; other users cannot', async (t) => {
  t.mock.method(ConversationModel, 'findById', async () => ({ userId: new mongoose.Types.ObjectId(ownerId) }));
  const find = t.mock.method(MessageModel, 'find', () => ({ sort: async () => [{ text: 'Hello' }] }));
  assert.equal((await request(messagesPath)).code, 200);
  assert.equal((await request(messagesPath, { id: otherId })).code, 403);
  assert.equal((await request(messagesPath, { role: 'admin', id: otherId })).code, 200);
  assert.equal(find.mock.callCount(), 2);
  assert.deepEqual(find.mock.calls[0].arguments[0], { conversationId });
});

test('invalid and missing conversations return 400 and 404 without reading messages', async (t) => {
  const lookup = t.mock.method(ConversationModel, 'findById', async () => null);
  const messages = t.mock.method(MessageModel, 'find', () => { throw new Error('Must not query messages'); });
  assert.equal((await request(messagesPath, { chatId: 'invalid' })).code, 400);
  assert.equal(lookup.mock.callCount(), 0);
  assert.equal((await request(messagesPath)).code, 404);
  assert.equal(messages.mock.callCount(), 0);
});

test('unknown roles are denied', async () => {
  for (const path of ['/conversations', messagesPath]) {
    assert.equal((await request(path, { role: 'guest' })).code, 403);
  }
});
