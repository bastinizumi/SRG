'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { calculatePurityRates, buildWeightTable, createGoldRateService } = require('../lib/gold-rate-service');
const { createAppServer } = require('../server');

test('calculatePurityRates derives 22K and 18K from 24K when provider omits them', () => {
  const result = calculatePurityRates({ rate24k: 12000 });
  assert.equal(result.k24, 12000);
  assert.equal(result.k22, 11000);
  assert.equal(result.k18, 9000);
  assert.equal(result.puritySource, 'derived-from-24k');
});

test('calculatePurityRates uses provider-supplied 22K and 18K when present', () => {
  const result = calculatePurityRates({ rate24k: 12764, rate22k: 11700, rate18k: 9573 });
  assert.equal(result.k22, 11700);
  assert.equal(result.k18, 9573);
  assert.equal(result.puritySource, 'provider-purity');
});

test('buildWeightTable computes all 6 weight rows accurately', () => {
  const rows = buildWeightTable({ k24: 12763.64, k22: 11700, k18: 9572.73 });
  assert.equal(rows.length, 6);
  assert.deepEqual(rows.map((r) => r.label), [
    '1 Gram',
    '2 Grams',
    '4 Grams',
    '8 Grams (1 Sovereign)',
    '10 Grams',
    '100 Grams'
  ]);
  assert.equal(rows[0].k22, 11700);
  assert.equal(rows[3].k22, 93600);
  assert.equal(rows[4].k22, 117000);
  assert.equal(rows[5].k22, 1170000);
});

test('service returns 503 and never fakes live rates when API key is missing', async () => {
  const service = createGoldRateService({ apiKey: '' });
  const res = await service.getRates();
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.ok, false);
  assert.equal(res.body.isLive, false);
  assert.equal(res.body.code, 'API_KEY_NOT_CONFIGURED');
  assert.equal(res.body.rows[0].k22, null);
});

test('service caches upstream responses and marks stale cache when refresh fails', async () => {
  let fetchCount = 0;
  let shouldFail = false;
  let currentNow = 1_700_000_000_000;

  const service = createGoldRateService({
    apiKey: 'test-key',
    provider: 'goldapi',
    cacheTtlMs: 300_000,
    nowFn: () => currentNow,
    fetchImpl: async () => {
      fetchCount += 1;
      if (shouldFail) {
        return { ok: false, status: 503, json: async () => ({ error: 'Upstream down' }) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          timestamp: 1700000000,
          price_gram_24k: 12000,
          price_gram_22k: 11000,
          price_gram_18k: 9000
        })
      };
    }
  });

  const first = await service.getRates();
  assert.equal(first.statusCode, 200);
  assert.equal(first.body.isLive, true);
  assert.equal(first.body.cached, false);
  assert.equal(first.body.ratesPerGram.k22, 11000);
  assert.equal(fetchCount, 1);

  // Within cache TTL -> uses cache without calling upstream
  currentNow += 60_000;
  const second = await service.getRates();
  assert.equal(second.statusCode, 200);
  assert.equal(second.body.cached, true);
  assert.equal(second.body.isLive, true);
  assert.equal(fetchCount, 1);

  // Cache expired & upstream fails -> returns stale cached data with isLive: false
  currentNow += 300_000;
  shouldFail = true;
  const third = await service.getRates();
  assert.equal(third.statusCode, 200);
  assert.equal(third.body.isLive, false);
  assert.equal(third.body.isStale, true);
  assert.equal(fetchCount, 2);
});

test('HTTP server serves index, /api/gold-rate, and blocks private files', async () => {
  const mockService = createGoldRateService({
    apiKey: 'demo',
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ timestamp: 1700000000, price_gram_24k: 12000 })
    })
  });

  const server = createAppServer({ goldService: mockService });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    const htmlText = await htmlRes.text();
    assert.match(htmlText, /Today's Gold Rates/);

    const apiRes = await fetch(`${baseUrl}/api/gold-rate`);
    assert.equal(apiRes.status, 200);
    const apiJson = await apiRes.json();
    assert.equal(apiJson.ok, true);
    assert.equal(apiJson.ratesPerGram.k22, 11000);
    assert.equal(apiJson.rows[3].label, '8 Grams (1 Sovereign)');
    assert.equal(apiJson.rows[3].k22, 88000);

    const blockedEnv = await fetch(`${baseUrl}/.env`);
    assert.equal(blockedEnv.status, 404);

    const blockedServer = await fetch(`${baseUrl}/server.js`);
    assert.equal(blockedServer.status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
