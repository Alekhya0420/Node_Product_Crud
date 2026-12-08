const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const mongoose = require('mongoose');
const { UserModel } = require('../dist/models/user.model');
const service = require('../dist/Authcontext/auth.service');
const { verifyAuthToken, generateAccessToken, generateRefreshToken } = require('../dist/Authcontext/jwt');
const { authMiddleware } = require('../dist/Authcontext/auth.middleware');
const controller = require('../dist/controllers/auth.controller');
const identity = { id: new mongoose.Types.ObjectId().toString(), role: 'user', tokenVersion: 0 };
const hash = token => crypto.createHash('sha256').update(token).digest('hex');
const oldAccess = process.env.ACCESS_TOKEN_SECRET;
const oldRefresh = process.env.REFRESH_TOKEN_SECRET;
before(() => {
  process.env.ACCESS_TOKEN_SECRET = 'test-access-secret';
  process.env.REFRESH_TOKEN_SECRET = 'test-refresh-secret';
});
after(() => {
  if (oldAccess === undefined) delete process.env.ACCESS_TOKEN_SECRET;
  else process.env.ACCESS_TOKEN_SECRET = oldAccess;
  if (oldRefresh === undefined) delete process.env.REFRESH_TOKEN_SECRET;
  else process.env.REFRESH_TOKEN_SECRET = oldRefresh;
});

// Model stand-in enforces the same hash condition used by the database update.
function account(t) {
  let stored, version = 0;
  t.mock.method(UserModel, 'findByIdAndUpdate', async () => {
    stored = undefined;
    version++;
    return { ...identity, tokenVersion: version };
  });
  t.mock.method(UserModel, 'findById', () => ({ select: async () => ({ role: 'user', tokenVersion: version }) }));
  t.mock.method(UserModel, 'findOneAndUpdate', async (filter, update) => {
    if (filter._id !== identity.id || filter.tokenVersion !== version) return null;
    if (filter.refreshTokenHash !== undefined && filter.refreshTokenHash !== stored) return null;
    stored = update.$set.refreshTokenHash;
    return identity;
  });
  t.mock.method(UserModel, 'updateOne', async () => { stored = undefined; version++; });
  return () => stored;
}

test('access lasts 15 minutes, refresh lasts 7 days, with no session or family claims', (t) => {
  const access = generateAccessToken(identity);
  const refresh = generateRefreshToken(identity, crypto.randomUUID());
  const a = verifyAuthToken(access, 'access'), r = verifyAuthToken(refresh, 'refresh');
  assert.equal(a.exp - a.iat, 900);
  assert.equal(r.exp - r.iat, 7 * 86400);
  for (const claims of [a, r]) {
    assert.equal('sessionId' in claims, false);
    assert.equal('familyId' in claims, false);
  }
  t.mock.method(Date, 'now', () => a.exp * 1000);
  assert.throws(() => verifyAuthToken(access, 'access'), /expired/);
  assert.equal(verifyAuthToken(refresh, 'refresh').id, identity.id);
  Date.now.mock.restore();
  t.mock.method(Date, 'now', () => r.exp * 1000);
  assert.throws(() => verifyAuthToken(refresh, 'refresh'), /expired/);
});

test('login stores only the hash; refresh replaces both tokens and extends expiry', async (t) => {
  const stored = account(t);
  const first = await service.createLoginTokens(identity);
  assert.deepEqual(Object.keys(first).sort(), ['accessToken', 'refreshToken']);
  assert.equal(stored(), hash(first.refreshToken));
  const time = verifyAuthToken(first.refreshToken, 'refresh').iat * 1000;
  t.mock.method(Date, 'now', () => time + 900000);
  const next = await service.rotateRefreshToken(first.refreshToken);
  assert.notEqual(next.accessToken, first.accessToken);
  assert.notEqual(next.refreshToken, first.refreshToken);
  assert.equal(stored(), hash(next.refreshToken));
  assert.equal(verifyAuthToken(next.refreshToken, 'refresh').exp * 1000, time + 900000 + 7 * 86400000);
  await assert.rejects(service.rotateRefreshToken(first.refreshToken), /already used/);
  // A rejected old token does not clear the current token.
  await service.rotateRefreshToken(next.refreshToken);
});

test('concurrent refresh allows one winner; another login replaces the stored refresh token', async (t) => {
  account(t);
  const first = await service.createLoginTokens(identity);
  const results = await Promise.allSettled([
    service.rotateRefreshToken(first.refreshToken), service.rotateRefreshToken(first.refreshToken),
  ]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  const winner = results.find(result => result.status === 'fulfilled').value;
  await service.createLoginTokens(identity);
  await assert.rejects(service.rotateRefreshToken(winner.refreshToken), /already used|revoked/);
});

test('logout immediately invalidates both tokens; old access stays invalid after new login', async (t) => {
  const stored = account(t);
  const pair = await service.createLoginTokens(identity);
  const res = { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  await controller.logout({ user: identity }, res);
  assert.equal(res.code, 200);
  assert.equal(stored(), undefined);
  await assert.rejects(service.rotateRefreshToken(pair.refreshToken));
  await assert.rejects(service.authenticateAccessToken(pair.accessToken), /revoked/);
  const fresh = await service.createLoginTokens(identity);
  assert.equal((await service.authenticateAccessToken(fresh.accessToken)).id, identity.id);
  await assert.rejects(service.authenticateAccessToken(pair.accessToken), /revoked/);
});

test('middleware accepts access tokens and rejects refresh, malformed, and expired tokens', async (t) => {
  t.mock.method(UserModel, 'findById', () => ({ select: async () => identity }));
  const access = generateAccessToken(identity);
  const refresh = generateRefreshToken(identity, crypto.randomUUID());
  const res = { status(code) { this.code = code; return this; }, json() { return this; } };
  let called = false;
  await authMiddleware({ headers: { authorization: `Bearer ${access}` } }, res, () => { called = true; });
  assert.equal(called, true);
  for (const token of [refresh, 'invalid', '']) {
    called = false;
    await authMiddleware({ headers: { authorization: `Bearer ${token}` } }, res, () => { called = true; });
    assert.equal(called, false);
    assert.equal(res.code, 401);
  }
  const verifyExpiry = verifyAuthToken(access, 'access').exp * 1000;
  t.mock.method(Date, 'now', () => verifyExpiry);
  called = false;
  await authMiddleware({ headers: { authorization: `Bearer ${access}` } }, res, () => { called = true; });
  assert.equal(called, false);
});
