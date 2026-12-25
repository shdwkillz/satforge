/* SatForge Bitcoin Pulse + Verifiable Proof-of-Work Discount (browser, zero deps).
 * Shared by the full Node UI and the static GitHub Pages build.
 * Honest work-for-discount: this never claims to mine Bitcoin.
 */
(function (root) {
  'use strict';

  const DISCOUNT_SATS = { 1: 2, 2: 5, 3: 12, 4: 25, 5: 50 };
  const STATIC = !!root.SATFORGE_STATIC;
  const $ = (id) => document.getElementById(id);
  let telemetry = null;
  let solution = null;

  async function json(url, timeout = 6000) {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeout) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  }
  async function text(url, timeout = 6000) {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeout) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return (await res.text()).trim();
  }

  async function refresh() {
    try {
      telemetry = STATIC
        ? await (async () => {
            const [height, hash, price, fees] = await Promise.all([
              text('https://mempool.space/api/blocks/tip/height'),
              text('https://mempool.space/api/blocks/tip/hash'),
              json('https://mempool.space/api/v1/prices'),
              json('https://mempool.space/api/v1/fees/recommended'),
            ]);
            return { source: 'mempool.space', height: Number(height), hash, priceUsd: price.USD, satsPerUsd: Math.round(1e8 / price.USD), feeFast: fees.fastestFee };
          })()
        : await json('/api/bitcoin');
      if (!telemetry.height) throw new Error('offline');
      const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
      set('btc-height', '#' + telemetry.height.toLocaleString('en-US'));
      set('btc-price', telemetry.priceUsd ? '$' + Math.round(telemetry.priceUsd).toLocaleString('en-US') : '—');
      set('btc-sats-usd', telemetry.satsPerUsd ? telemetry.satsPerUsd.toLocaleString('en-US') + ' sats/$' : '—');
      set('btc-fee', telemetry.feeFast != null ? telemetry.feeFast + ' sat/vB' : '—');
      set('btc-status', '● MAINNET LIVE');
      const st = $('btc-status'); if (st) st.className = 'pulse-status live';
      return telemetry;
    } catch (err) {
      console.warn('[SatForgePulse] telemetry unavailable:', err.message);
      const st = $('btc-status');
      if (st) { st.textContent = '○ OFFLINE'; st.className = 'pulse-status'; }
      return null;
    }
  }

  const enc = new TextEncoder();
  async function sha256Hex(str) {
    const buf = await crypto.subtle.digest('SHA-256', enc.encode(str));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function solvePow(difficulty, onProgress) {
    const d = Math.max(1, Math.min(5, Number(difficulty) || 1));
    let challenge;
    if (!STATIC) {
      const ch = await json('/api/pow/challenge');
      challenge = ch.challenge;
    } else {
      if (!telemetry) await refresh();
      if (!telemetry || !telemetry.height) throw new Error('Bitcoin tip unavailable — try again later');
      challenge = `satforge-pow-v2|satforge-mint-v2|${telemetry.height}`;
    }
    const prefix = '0'.repeat(d);
    const start = performance.now();
    let nonce = 0;
    const batch = 120;
    while (true) {
      for (let i = 0; i < batch; i++, nonce++) {
        const digest = await sha256Hex(`${challenge}:${nonce}`);
        if (digest.startsWith(prefix)) {
          solution = { challenge, difficulty: d, nonce: String(nonce), digest, discountSats: DISCOUNT_SATS[d], satforgeStatic: STATIC, hashes: nonce + 1, ms: Math.round(performance.now() - start) };
          return solution;
        }
      }
      if (onProgress) onProgress({ hashes: nonce, elapsedMs: Math.round(performance.now() - start) });
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  function discountFor(difficulty) {
    return DISCOUNT_SATS[Math.max(1, Math.min(5, Number(difficulty) || 1))];
  }

  root.SatForgePulse = { refresh, solvePow, discountFor, shau: sha256Hex, get solution() { return solution; }, setSolution(s) { solution = s; }, DISCOUNT_SATS };
})(window);
