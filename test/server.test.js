'use strict';

const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { createApp } = require('../server');

const secret = 'test-secret-value';
const server = createApp({ webhookSecret: secret });
let baseUrl;

before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

async function postWebhook(payload, headers = {}) {
  return fetch(`${baseUrl}/webhook`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(payload),
  });
}

test('health endpoint reports server status', async () => {
  const response = await fetch(`${baseUrl}/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok' });
});

test('latest endpoint starts with empty BTCUSD and XAUUSD values', async () => {
  const response = await fetch(`${baseUrl}/latest`);
  assert.deepEqual(await response.json(), { BTCUSD: null, XAUUSD: null });
});

test('webhook rejects missing or incorrect secrets', async () => {
  const payload = { symbol: 'BTCUSD', open: 100, high: 110, low: 90, close: 105 };
  assert.equal((await postWebhook(payload)).status, 401);
  assert.equal((await postWebhook(payload, { 'x-webhook-secret': 'wrong' })).status, 401);
});

test('webhook stores normalized candles for each supported symbol', async () => {
  const btc = await postWebhook(
    { secret, symbol: 'BINANCE:BTCUSD.P', time: '2025-01-02T03:04:05Z', open: '100', high: '110', low: '90', close: '105', volume: '12' },
  );
  assert.equal(btc.status, 202);
  assert.equal((await btc.json()).candle.symbol, 'BTCUSD');

  const gold = await postWebhook(
    { symbol: 'XAUUSD', time: 1735787045, open: 2600, high: 2610, low: 2590, close: 2605 },
    { authorization: `Bearer ${secret}` },
  );
  assert.equal(gold.status, 202);

  const latest = await (await fetch(`${baseUrl}/latest`)).json();
  assert.equal(latest.BTCUSD.close, 105);
  assert.equal(latest.BTCUSD.volume, 12);
  assert.equal(latest.XAUUSD.close, 2605);
  assert.equal(Object.hasOwn(latest.BTCUSD, 'secret'), false);
});

test('webhook rejects invalid candle values and malformed JSON', async () => {
  const invalid = await postWebhook(
    { secret, symbol: 'BTCUSD', open: 110, high: 100, low: 90, close: 105 },
  );
  assert.equal(invalid.status, 400);

  const nonObject = await fetch(`${baseUrl}/webhook`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-webhook-secret': secret },
    body: 'null',
  });
  assert.equal(nonObject.status, 400);

  const malformed = await fetch(`${baseUrl}/webhook`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-webhook-secret': secret },
    body: '{',
  });
  assert.equal(malformed.status, 400);
});

test('dashboard is served from the root endpoint', async () => {
  const response = await fetch(`${baseUrl}/`);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /StreetTrader/);
});
