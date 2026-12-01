const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');
const mongoose = require('mongoose');
const { UserModel } = require('../dist/models/user.model');
const { AuthSessionModel } = require('../dist/models/auth-session.model');
const { RefreshTokenModel } = require('../dist/models/refresh-token.model');
const service = require('../dist/services/auth-session.service');
const { verifyAuthToken } = require('../dist/utils/jwt');
const { authMiddleware } = require('../dist/middlewares/auth.middleware');
const controller = require('../dist/controllers/auth.controller');
const { hashPassword } = require('../dist/utils/hash');
const uri = process.env.TEST_MONGO_URI;
const oldAccess = process.env.ACCESS_TOKEN_SECRET;
const oldRefresh = process.env.REFRESH_TOKEN_SECRET;
let user, other;
process.env.ACCESS_TOKEN_SECRET = 'test-access-secret';
process.env.REFRESH_TOKEN_SECRET = 'test-refresh-secret';

before(async () => {
  if (!uri) return;
  await mongoose.connect(uri, { dbName: `auth_session_test_${crypto.randomUUID().replaceAll('-', '')}` });
  await Promise.all([UserModel.init(), AuthSessionModel.init(), RefreshTokenModel.init()]);
});
after(async () => {
  if (uri) { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); }
  if (oldAccess === undefined) delete process.env.ACCESS_TOKEN_SECRET; else process.env.ACCESS_TOKEN_SECRET = oldAccess;
  if (oldRefresh === undefined) delete process.env.REFRESH_TOKEN_SECRET; else process.env.REFRESH_TOKEN_SECRET = oldRefresh;
});
beforeEach(async () => {
  if (!uri) return;
  for (const model of [RefreshTokenModel, AuthSessionModel, UserModel]) await model.deleteMany({});
  user = await UserModel.create({ name: 'Test', email: 'auth@example.test', password: await hashPassword('test-password') });
  other = await UserModel.create({ name: 'Other', email: 'other@example.test', password: 'unused' });
});
const integration = (name, fn) => test(name, { skip: !uri && 'Set TEST_MONGO_URI to a local replica set' }, fn);
const login = (who = user, agent = 'Chrome') => service.createLoginSession({ id: who.id, role: who.role }, agent);
const response = () => ({ code: 200, body: undefined, headers: {},
  status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; },
  set(key, value) { this.headers[key] = value; return this; },
});

integration('separate browser logins get separate sessions/families and only hashes are stored', async () => {
  const chrome = await login(), firefox = await login(user, 'Firefox');
  assert.notEqual(chrome.sessionId, firefox.sessionId);
  assert.notEqual(chrome.familyId, firefox.familyId);
  const access = verifyAuthToken(chrome.accessToken, 'access');
  const refresh = verifyAuthToken(chrome.refreshToken, 'refresh');
  assert.equal(access.exp - access.iat, 900);
  assert.equal(refresh.exp - refresh.iat, 7 * 86400);
  const record = await RefreshTokenModel.findOne({ sessionId: chrome.sessionId }).select('+tokenHash');
  assert.equal(record.tokenHash, crypto.createHash('sha256').update(chrome.refreshToken).digest('hex'));
  assert.equal(JSON.stringify(record).includes(chrome.refreshToken), false);
  assert.equal((await service.authenticateAccessToken(firefox.accessToken)).id, user.id);
});

integration('rotation returns both tokens, retains family, revokes old token and slides expiry', async (t) => {
  const first = await login();
  const oldExpiry = (await AuthSessionModel.findById(first.sessionId)).expiresAt;
  const now = verifyAuthToken(first.refreshToken, 'refresh').iat * 1000;
  const clock = t.mock.method(Date, 'now', () => now + 15 * 60 * 1000);
  const next = await service.rotateRefreshToken(first.refreshToken);
  clock.mock.restore();
  assert.equal(next.familyId, first.familyId);
  assert.equal(next.sessionId, first.sessionId);
  assert.notEqual(next.refreshToken, first.refreshToken);
  assert.notEqual(next.accessToken, first.accessToken);
  assert.equal(verifyAuthToken(next.refreshToken, 'refresh').exp - verifyAuthToken(first.refreshToken, 'refresh').exp, 900);
  assert.equal((await AuthSessionModel.findById(first.sessionId)).expiresAt.getTime() - oldExpiry.getTime(), 900000);
  const rows = await RefreshTokenModel.find({ sessionId: first.sessionId }).sort({ createdAt: 1 });
  assert.equal(rows.length, 2);
  assert.equal(rows[0].revoked, true);
  assert.equal(rows[0].replacedByTokenId, rows[1].tokenId);
  assert.equal(rows[1].revoked, false);
});

integration('reuse revokes entire family including new access token, but not other browser family', async () => {
  const first = await login(), independent = await login(user, 'Firefox');
  const next = await service.rotateRefreshToken(first.refreshToken);
  await assert.rejects(service.rotateRefreshToken(first.refreshToken), /reused/);
  await assert.rejects(service.authenticateAccessToken(next.accessToken), /revoked/);
  await assert.rejects(service.rotateRefreshToken(next.refreshToken));
  assert.equal(await RefreshTokenModel.countDocuments({ familyId: first.familyId, revoked: false }), 0);
  assert.equal((await service.authenticateAccessToken(independent.accessToken)).id, user.id);
});

integration('logout invalidates access/refresh for all browsers immediately, leaves another user logged in', async () => {
  const browsers = await Promise.all([login(), login(user, 'Firefox'), login(user, 'Safari')]);
  const unrelated = await login(other);
  const res = response();
  await controller.logout({ user: await service.authenticateAccessToken(browsers[0].accessToken) }, res);
  assert.equal(res.code, 200);
  for (const pair of browsers) {
    await assert.rejects(service.authenticateAccessToken(pair.accessToken));
    await assert.rejects(service.rotateRefreshToken(pair.refreshToken));
  }
  assert.equal((await service.authenticateAccessToken(unrelated.accessToken)).id, other.id);
  const fresh = await login();
  assert.equal((await service.authenticateAccessToken(fresh.accessToken)).id, user.id);
});

integration('concurrent refresh of one token has one winner and fails closed on reuse', async () => {
  const first = await login();
  const result = await Promise.allSettled([service.rotateRefreshToken(first.refreshToken), service.rotateRefreshToken(first.refreshToken)]);
  assert.equal(result.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal((await AuthSessionModel.findById(first.sessionId)).revoked, true);
  assert.equal(await RefreshTokenModel.countDocuments({ sessionId: first.sessionId, revoked: false }), 0);
});

integration('expired, malformed, wrong-type and legacy tokens are denied', async () => {
  const first = await login();
  await assert.rejects(service.authenticateAccessToken(first.refreshToken));
  await assert.rejects(service.rotateRefreshToken(first.accessToken));
  await assert.rejects(service.rotateRefreshToken('invalid'));
  const old = jwt.sign({ id: user.id, role: 'user' }, process.env.ACCESS_TOKEN_SECRET, { expiresIn: '15m' });
  await assert.rejects(service.authenticateAccessToken(old));
  const claims = verifyAuthToken(first.refreshToken, 'refresh');
  delete claims.iat; delete claims.exp;
  const expired = jwt.sign(claims, process.env.REFRESH_TOKEN_SECRET, { expiresIn: -1 });
  await assert.rejects(service.rotateRefreshToken(expired));
  await AuthSessionModel.updateOne({ _id: first.sessionId }, { $set: { expiresAt: new Date(0) } });
  await assert.rejects(service.authenticateAccessToken(first.accessToken));
  await assert.rejects(service.rotateRefreshToken(first.refreshToken));
});

integration('middleware rejects revoked access and refresh preserves latest database role', async () => {
  const pair = await login();
  await UserModel.updateOne({ _id: user.id }, { $set: { role: 'admin' } });
  const rotated = await service.rotateRefreshToken(pair.refreshToken);
  assert.equal(verifyAuthToken(rotated.accessToken, 'access').role, 'admin');
  let called = false;
  const req = { headers: { authorization: `Bearer ${rotated.accessToken}` } };
  await authMiddleware(req, response(), () => { called = true; });
  assert.equal(called, true);
  assert.equal(req.user.role, 'admin');
  await service.revokeAllUserSessions(user.id);
  const res = response(); called = false;
  await authMiddleware(req, res, () => { called = true; });
  assert.equal(res.code, 401); assert.equal(called, false);
});

integration('login, refresh and session listing response contracts', async () => {
  const res = response();
  await controller.login({ body: { email: user.email, password: 'test-password' }, get: () => 'Firefox' }, res);
  assert.equal(res.code, 200);
  assert.equal(res.headers['Cache-Control'], 'no-store');
  assert.ok(res.body.data.accessToken); assert.ok(res.body.data.refreshToken);
  const rotated = response();
  await controller.refreshToken({ body: { refreshToken: res.body.data.refreshToken } }, rotated);
  assert.equal(rotated.code, 200);
  assert.ok(rotated.body.accessToken); assert.ok(rotated.body.refreshToken);
  const list = response();
  await controller.getSessions({ user: await service.authenticateAccessToken(rotated.body.accessToken) }, list);
  assert.equal(list.body.data.length, 1);
  assert.equal(list.body.data[0].userAgent, 'Firefox');
  assert.equal(JSON.stringify(list.body).includes('tokenHash'), false);
  const invalid = response();
  await controller.refreshToken({ body: { refreshToken: 'invalid' } }, invalid);
  assert.equal(invalid.code, 401);
});

integration('socket rejects invalid login and disconnects connected browser immediately on logout', async () => {
  const express = require('express');
  const { once } = require('node:events');
  const { createSocketServer } = require('../dist/socket/socket.server');
  const server = createSocketServer(express());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `ws://127.0.0.1:${server.address().port}/socket.io/?EIO=4&transport=websocket`;
  const clients = [];
  function packet(ws, prefix) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { cleanup(); reject(new Error(`Timed out waiting for ${prefix}`)); }, 3000);
      const handler = event => {
        const text = String(event.data);
        if (text === '2') ws.send('3');
        if (text.startsWith(prefix)) { cleanup(); resolve(text); }
      };
      function cleanup() { clearTimeout(timer); ws.removeEventListener('message', handler); }
      ws.addEventListener('message', handler);
    });
  }
  async function connect(token, expected) {
    const ws = new WebSocket(url); clients.push(ws);
    await packet(ws, '0');
    const reply = packet(ws, expected);
    ws.send('40' + JSON.stringify({ token }));
    await reply;
    return ws;
  }
  try {
    await connect('invalid', '44');
    const pair = await login();
    const ws = await connect(pair.accessToken, '40');
    const disconnected = packet(ws, '41');
    await service.revokeAllUserSessions(user.id);
    await disconnected;
    await connect(pair.accessToken, '44');
  } finally {
    await Promise.all(clients.map(async ws => {
      if (ws.readyState === WebSocket.CLOSED) return;
      const closed = new Promise(resolve => ws.addEventListener('close', resolve, { once: true }));
      ws.close(); await closed;
    }));
    await new Promise(resolve => server.close(resolve));
  }
});
