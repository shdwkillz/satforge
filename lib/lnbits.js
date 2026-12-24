'use strict';

/**
 * Minimal LNbits wallet API client.
 * Docs: https://legend.lnbits.com/api-docs
 * Uses Node's built-in fetch (Node 18+). Zero dependencies.
 */

async function request(baseUrl, apiKey, method, endpoint, body) {
  const url = `${baseUrl.replace(/\/+$/, '')}${endpoint}`;
  const res = await fetch(url, {
    method,
    headers: {
      'X-Api-Key': apiKey,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(12000),
  });

  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { detail: text.slice(0, 300) };
  }

  if (!res.ok) {
    const msg = data.detail || data.message || `HTTP ${res.status}`;
    throw new Error(`LNbits: ${typeof msg === 'string' ? msg : JSON.stringify(msg)}`);
  }
  return data;
}

async function health(cfg) {
  const res = await fetch(`${cfg.lnbitsUrl}/api/v1/health`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`LNbits health HTTP ${res.status}`);
  return res.json();
}

async function createInvoice(cfg, { amount, memo, expiry = 900 }) {
  const data = await request(cfg.lnbitsUrl, cfg.lnbitsApiKey, 'POST', '/api/v1/payments', {
    out: false,
    amount: Math.floor(amount),
    memo: String(memo || 'SatForge').slice(0, 180),
    expiry,
  });

  if (!data.payment_hash || !data.payment_request) {
    throw new Error('LNbits returned an incomplete invoice');
  }

  return {
    paymentHash: data.payment_hash,
    bolt11: data.payment_request,
    checkingId: data.checking_id || data.payment_hash,
  };
}

async function checkInvoice(cfg, paymentHash) {
  const data = await request(cfg.lnbitsUrl, cfg.lnbitsApiKey, 'GET', `/api/v1/payments/${encodeURIComponent(paymentHash)}`);
  return {
    paid: Boolean(data.paid),
    amount: data.details?.amount ?? null,
    memo: data.details?.memo ?? null,
  };
}

module.exports = { health, createInvoice, checkInvoice };
