'use strict';

/**
 * Live Bitcoin mainnet telemetry + verifiable Proof-of-Work discount engine.
 * Uses public mempool.space endpoints (zero dependencies, zero keys).
 * PoW here is honest work-for-a-discount: it NEVER claims to mine BTC.
 */

const crypto = require('crypto');

const CACHE_MS = 60_000;
let cache = { at: 0, data: null };

const DISCOUNT_SATS = { 1: 2, 2: 5, 3: 12, 4: 25, 5: 50 };

function sha256(s) { return crypto.createHash('sha256').update(String(s)).digest('hex'); }

async function getJson(url, timeout = 4000) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeout) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function getText(url, timeout = 4000) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeout) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.text()).trim();
}

async function telemetry() {
  if (cache.data && Date.now() - cache.at < CACHE_MS) return cache.data;
  try {
    const [height, hash, price, fees] = await Promise.all([
      getText('https://mempool.space/api/blocks/tip/height'),
      getText('https://mempool.space/api/blocks/tip/hash'),
      getJson('https://mempool.space/api/v1/prices'),
      getJson('https://mempool.space/api/v1/fees/recommended'),
    ]);
    const h = Number(height);
    const p = Number(price && price.USD);
    if (!Number.isFinite(h) || !/^[a-f0-9]{64}$/i.test(hash)) throw new Error('Bad tip response');
    const data = {
      source: 'mempool.space',
      height: h,
      hash,
      priceUsd: Number.isFinite(p) ? p : null,
      satsPerUsd: Number.isFinite(p) && p > 0 ? Math.round(100_000_000 / p) : null,
      feeFast: fees?.fastestFee ?? null,
      feeHalfHour: fees?.halfHourFee ?? null,
      feeHour: fees?.hourFee ?? null,
      fetchedAt: new Date().toISOString(),
    };
    cache = { at: Date.now(), data };
    return data;
  } catch (err) {
    if (cache.data) return cache.data;
    return { source: 'offline', error: err.message, height: null, hash: null, priceUsd: null, satsPerUsd: null };
  }
}

function powChallenge(proof, height) {
  return `satforge-pow-v2|${String(proof || '').slice(0, 64)}|${height ?? 'live'}`;
}

/** Accepts challenges from the tip or up to 2 blocks back (~20 min tolerance). */
function verifyChallenge(challenge, proof, tipHeight) {
  const c = String(challenge || '');
  const p = String(proof || '').slice(0, 64);
  if (Number.isFinite(tipHeight)) {
    for (let h = tipHeight; h >= Math.max(0, tipHeight - 2); h--) {
      if (c === powChallenge(p, h)) return true;
    }
    return false;
  }
  return c === powChallenge(p, 'live');
}

function verifyPow({ challenge, difficulty, nonce }, basePriceSats) {
  const d = Number(difficulty);
  if (!Number.isInteger(d) || d < 1 || d > 5) return { ok: false, reason: 'Difficulty must be 1–5' };
  const n = String(nonce ?? '');
  if (!/^[a-zA-Z0-9_-]{1,40}$/.test(n)) return { ok: false, reason: 'Invalid nonce' };
  const c = String(challenge || '');
  if (c.length > 160) return { ok: false, reason: 'Invalid challenge' };
  const digest = sha256(`${c}:${n}`);
  if (!digest.startsWith('0'.repeat(d))) return { ok: false, reason: 'Hash does not meet difficulty', digest };
  const raw = DISCOUNT_SATS[d] || 0;
  const cap = Math.floor(Number(basePriceSats || 21) * 0.8);
  const discountSats = Math.min(raw, cap);
  return { ok: true, difficulty: d, nonce: n, digest, discountSats, finalSats: Math.max(1, Math.floor(basePriceSats) - discountSats) };
}

module.exports = { telemetry, powChallenge, verifyChallenge, verifyPow, sha256, DISCOUNT_SATS };
