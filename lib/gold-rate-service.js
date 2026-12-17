'use strict';

const TROY_OUNCE_TO_GRAMS = 31.1034768;
const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000;
const DEFAULT_MAX_AGE_MS = 30 * 60 * 1000;
const MANUAL_REFRESH_COOLDOWN_MS = 15 * 1000;
const LOCATION_LABEL = 'Karattangadu, Tiruppur, Tamil Nadu, India';

const WEIGHT_ROWS = [
  { label: '1 Gram', grams: 1 },
  { label: '2 Grams', grams: 2 },
  { label: '4 Grams', grams: 4 },
  { label: '8 Grams (1 Sovereign)', grams: 8 },
  { label: '10 Grams', grams: 10 },
  { label: '100 Grams', grams: 100 }
];

function isPositiveNumber(val) {
  return typeof val === 'number' && Number.isFinite(val) && val > 0;
}

/**
 * Computes 24K, 22K, and 18K per-gram INR rates.
 * Uses provider-supplied 22K/18K rates when available, otherwise derives 22/24 and 18/24 from 24K.
 */
function calculatePurityRates({ rate24k, rate22k, rate18k }) {
  if (!isPositiveNumber(rate24k)) {
    throw new Error('Invalid 24K gold rate received from provider.');
  }

  const hasDirect22 = isPositiveNumber(rate22k);
  const hasDirect18 = isPositiveNumber(rate18k);

  return {
    k24: Number(rate24k.toFixed(2)),
    k22: Number((hasDirect22 ? rate22k : (rate24k * 22) / 24).toFixed(2)),
    k18: Number((hasDirect18 ? rate18k : (rate24k * 18) / 24).toFixed(2)),
    puritySource: hasDirect22 && hasDirect18 ? 'provider-purity' : 'derived-from-24k'
  };
}

/**
 * Builds the 6 standard Indian retail gold weight rows.
 */
function buildWeightTable(ratesPerGram) {
  return WEIGHT_ROWS.map((row) => ({
    label: row.label,
    grams: row.grams,
    k22: Math.round(ratesPerGram.k22 * row.grams),
    k24: Math.round(ratesPerGram.k24 * row.grams),
    k18: Math.round(ratesPerGram.k18 * row.grams)
  }));
}

async function fetchJsonWithTimeout(url, options, fetchImpl, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { ...options, signal: controller.signal });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = (data && (data.error || data.message)) || `HTTP ${res.status}`;
      throw new Error(`Upstream API error: ${msg}`);
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFromGoldApi(apiKey, fetchImpl) {
  const data = await fetchJsonWithTimeout(
    'https://www.goldapi.io/api/XAU/INR',
    { headers: { 'x-access-token': apiKey, Accept: 'application/json' } },
    fetchImpl
  );

  const rate24k = isPositiveNumber(data && data.price_gram_24k)
    ? data.price_gram_24k
    : isPositiveNumber(data && data.price)
      ? data.price / TROY_OUNCE_TO_GRAMS
      : null;

  if (!isPositiveNumber(rate24k)) {
    throw new Error('GoldAPI.io response missing INR gold price.');
  }

  const providerUpdatedAt = isPositiveNumber(data && data.timestamp)
    ? new Date(data.timestamp * 1000).toISOString()
    : new Date().toISOString();

  return {
    provider: 'GoldAPI.io (XAU/INR)',
    providerUpdatedAt,
    ratesPerGram: calculatePurityRates({
      rate24k,
      rate22k: data.price_gram_22k,
      rate18k: data.price_gram_18k
    })
  };
}

async function fetchFromMetalpriceApi(apiKey, fetchImpl) {
  const url = `https://api.metalpriceapi.com/v1/latest?api_key=${encodeURIComponent(apiKey)}&base=INR&currencies=XAU`;
  const data = await fetchJsonWithTimeout(url, { headers: { Accept: 'application/json' } }, fetchImpl);

  const xauPerInr = data && data.rates && data.rates.XAU;
  const inrPerOunce = isPositiveNumber(data && data.rates && data.rates.INRXAU)
    ? data.rates.INRXAU
    : isPositiveNumber(xauPerInr)
      ? 1 / xauPerInr
      : null;

  if (!isPositiveNumber(inrPerOunce)) {
    throw new Error('MetalpriceAPI response missing XAU/INR rate.');
  }

  const providerUpdatedAt = isPositiveNumber(data && data.timestamp)
    ? new Date(data.timestamp * 1000).toISOString()
    : new Date().toISOString();

  return {
    provider: 'MetalpriceAPI (XAU/INR)',
    providerUpdatedAt,
    ratesPerGram: calculatePurityRates({
      rate24k: inrPerOunce / TROY_OUNCE_TO_GRAMS
    })
  };
}

async function fetchFromMetalsDev(apiKey, fetchImpl) {
  const url = `https://api.metals.dev/v1/latest?api_key=${encodeURIComponent(apiKey)}&currency=INR&unit=g`;
  const data = await fetchJsonWithTimeout(url, { headers: { Accept: 'application/json' } }, fetchImpl);

  const rate24k = data && data.metals && data.metals.gold;
  if (!isPositiveNumber(rate24k)) {
    throw new Error('Metals.Dev response missing INR/g gold price.');
  }

  const providerUpdatedAt =
    data && data.timestamps && data.timestamps.metal
      ? new Date(data.timestamps.metal).toISOString()
      : new Date().toISOString();

  return {
    provider: 'Metals.Dev (INR/g)',
    providerUpdatedAt,
    ratesPerGram: calculatePurityRates({ rate24k })
  };
}

function createGoldRateService(config = {}) {
  const fetchImpl = config.fetchImpl || globalThis.fetch;
  const nowFn = config.nowFn || (() => Date.now());
  const cacheTtlMs = Number(config.cacheTtlMs || process.env.GOLD_CACHE_TTL_MS || DEFAULT_CACHE_TTL_MS);
  const maxAgeMs = Number(config.maxAgeMs || process.env.RATE_MAX_AGE_MS || DEFAULT_MAX_AGE_MS);

  let cacheEntry = null;
  let lastUpstreamAttemptMs = 0;

  async function fetchUpstream(providerName, apiKey) {
    switch (providerName) {
      case 'metalpriceapi':
        return fetchFromMetalpriceApi(apiKey, fetchImpl);
      case 'metalsdev':
        return fetchFromMetalsDev(apiKey, fetchImpl);
      case 'goldapi':
      default:
        return fetchFromGoldApi(apiKey, fetchImpl);
    }
  }

  async function getRates({ forceRefresh = false } = {}) {
    const now = nowFn();
    const apiKey = (config.apiKey !== undefined ? config.apiKey : process.env.GOLD_API_KEY || '').trim();
    const providerName = (config.provider || process.env.GOLD_API_PROVIDER || 'goldapi').trim().toLowerCase();

    if (!apiKey) {
      return {
        statusCode: 503,
        body: {
          ok: false,
          code: 'API_KEY_NOT_CONFIGURED',
          isLive: false,
          isStale: false,
          location: LOCATION_LABEL,
          currency: 'INR',
          error: 'Live gold rate API key is not configured on the server.',
          rows: WEIGHT_ROWS.map((r) => ({ label: r.label, grams: r.grams, k22: null, k24: null, k18: null }))
        }
      };
    }

    const cacheValid = cacheEntry && now - cacheEntry.fetchedAtMs < cacheTtlMs;
    const withinCooldown = cacheEntry && now - lastUpstreamAttemptMs < MANUAL_REFRESH_COOLDOWN_MS;

    if (cacheValid && (!forceRefresh || withinCooldown)) {
      const isFresh = now - cacheEntry.fetchedAtMs <= maxAgeMs;
      return {
        statusCode: 200,
        body: {
          ...cacheEntry.payload,
          cached: true,
          isLive: isFresh,
          isStale: !isFresh
        }
      };
    }

    lastUpstreamAttemptMs = now;
    try {
      const upstream = await fetchUpstream(providerName, apiKey);
      const fetchedAtIso = new Date(now).toISOString();
      const payload = {
        ok: true,
        isLive: true,
        isStale: false,
        cached: false,
        location: LOCATION_LABEL,
        currency: 'INR',
        provider: upstream.provider,
        puritySource: upstream.ratesPerGram.puritySource,
        fetchedAt: fetchedAtIso,
        providerUpdatedAt: upstream.providerUpdatedAt,
        ratesPerGram: {
          k24: Math.round(upstream.ratesPerGram.k24),
          k22: Math.round(upstream.ratesPerGram.k22),
          k18: Math.round(upstream.ratesPerGram.k18)
        },
        rows: buildWeightTable(upstream.ratesPerGram)
      };

      cacheEntry = { fetchedAtMs: now, payload };
      return { statusCode: 200, body: payload };
    } catch (err) {
      if (cacheEntry) {
        return {
          statusCode: 200,
          body: {
            ...cacheEntry.payload,
            cached: true,
            isLive: false,
            isStale: true,
            warning: `Showing previously fetched rate; live refresh failed (${err.message}).`
          }
        };
      }

      return {
        statusCode: 502,
        body: {
          ok: false,
          code: 'UPSTREAM_UNAVAILABLE',
          isLive: false,
          isStale: false,
          location: LOCATION_LABEL,
          currency: 'INR',
          error: `Unable to fetch live gold rate right now (${err.message}).`,
          rows: WEIGHT_ROWS.map((r) => ({ label: r.label, grams: r.grams, k22: null, k24: null, k18: null }))
        }
      };
    }
  }

  return { getRates };
}

module.exports = {
  TROY_OUNCE_TO_GRAMS,
  WEIGHT_ROWS,
  calculatePurityRates,
  buildWeightTable,
  createGoldRateService
};
