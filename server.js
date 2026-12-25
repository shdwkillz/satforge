'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { URL } = require('url');

const configLib = require('./lib/config');
const art = require('./lib/art');
const ledger = require('./lib/ledger');
const lnbits = require('./lib/lnbits');
const tcg = require('./lib/tcg');
const bitcoin = require('./lib/bitcoin');
const battleEngine = require('./lib/battle');
const cardart = require('./lib/cardart');

const cfg = configLib.load();
configLib.ensureDataDir();
const ORDERS_PATH = path.join(configLib.DATA_DIR, 'orders.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

const STATIC_FILES = {
  '/': { file: 'index.html', type: 'text/html; charset=utf-8' },
  '/index.html': { file: 'index.html', type: 'text/html; charset=utf-8' },
  '/style.css': { file: 'style.css', type: 'text/css; charset=utf-8' },
  '/app.js': { file: 'app.js', type: 'application/javascript; charset=utf-8' },
  '/tcg.js': { file: 'tcg.js', type: 'application/javascript; charset=utf-8' },
  '/i18n.js': { file: 'i18n.js', type: 'application/javascript; charset=utf-8' },
  '/battle.js': { file: '../lib/battle.js', type: 'application/javascript; charset=utf-8' },
  '/cardart.js': { file: '../lib/cardart.js', type: 'application/javascript; charset=utf-8' },
  '/pulse.js': { file: 'pulse.js', type: 'application/javascript; charset=utf-8' },
  '/qrcode.js': { file: 'qrcode.js', type: 'application/javascript; charset=utf-8' },
  '/favicon.svg': { file: 'favicon.svg', type: 'image/svg+xml' },
};

const pending = new Map(); // invoice id -> order
const rateLimit = new Map(); // ip -> { count, resetAt }

function loadOrders() {
  if (!fs.existsSync(ORDERS_PATH)) return {};
  try {
    return JSON.parse(fs.readFileSync(ORDERS_PATH, 'utf8')) || {};
  } catch {
    return {};
  }
}

let settledOrders = loadOrders();

function saveOrders() {
  const tmp = ORDERS_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(settledOrders, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, ORDERS_PATH);
}

function setHeaders(res, status, type, extra = {}) {
  res.writeHead(status, {
    'Content-Type': type,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Access-Control-Allow-Origin': '*',
    ...extra,
  });
}

function sendJson(res, status, obj) {
  setHeaders(res, status, 'application/json; charset=utf-8');
  res.end(JSON.stringify(obj));
}

function sendHtml(res, html, status = 200) {
  setHeaders(res, status, 'text/html; charset=utf-8', {
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; object-src 'none'; base-uri 'none'",
    'Cache-Control': 'no-store',
  });
  res.end(html);
}

function sendSvg(res, svg, status = 200) {
  setHeaders(res, status, 'image/svg+xml; charset=utf-8', {
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    'Cache-Control': 'no-store',
  });
  res.end(svg);
}

function readBody(req, limit = 65536) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('Request too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function clientIp(req) {
  return (req.socket.remoteAddress || 'unknown').replace(/^::ffff:/, '');
}

function checkRateLimit(ip) {
  const now = Date.now();
  let entry = rateLimit.get(ip);
  if (!entry || now > entry.resetAt) {
    entry = { count: 0, resetAt: now + 60_000 };
    rateLimit.set(ip, entry);
  }
  entry.count += 1;
  return entry.count <= 60;
}

function publicOrder(order) {
  return {
    id: order.id,
    kind: order.kind,
    sats: order.sats,
    bolt11: order.bolt11,
    paymentHash: order.paymentHash,
    demo: order.demo,
    paid: order.paid,
    token: order.paid ? order.token : null,
    pow: order.pow || null,
    createdAt: order.createdAt,
  };
}

function settle(order) {
  if (order.paid) return order;
  order.paid = true;
  order.token = crypto.randomBytes(24).toString('hex');
  order.paidAt = new Date().toISOString();

  settledOrders[order.token] = {
    design: order.design,
    sats: order.sats,
    id: order.id,
    paidAt: order.paidAt,
    kind: order.kind,
    pow: order.pow || null,
  };
  saveOrders();

  ledger.addEntry({
    id: order.id,
    type: order.kind,
    sats: order.sats,
    label: order.kind === 'mint' ? `@${order.design.handle}` : (order.label || 'Lightning tip'),
    demo: order.demo,
  });
  return order;
}

function gallery() {
  return Object.entries(settledOrders)
    .filter(([, o]) => o.kind === 'mint' && o.design)
    .sort((a, b) => String(b[1].paidAt).localeCompare(String(a[1].paidAt)))
    .slice(0, 24)
    .map(([token, o]) => {
      const d = art.normalizeDesign(o.design);
      const id = art.proofId(d);
      return {
        token,
        handle: d.handle,
        message: d.message,
        palette: d.palette,
        pattern: d.pattern,
        sats: o.sats,
        paidAt: o.paidAt,
        proof: id,
        rarity: art.rarityFromId(id).name,
        image: `/api/receipt/${token}`,
      };
    });
}

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function receiptPage(token, order) {
  const d = art.normalizeDesign(order.design);
  const svg = art.renderSvg(d, { paid: true, paidSats: order.sats });
  const id = art.proofId(d);
  const rarity = art.rarityFromId(id).name;
  const title = `SatForge — @${d.handle} (${rarity})`;
  const desc = `${d.message} · ${order.sats} sats · Proof ${id}`;
  const img = `/api/receipt/${token}`;
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(img)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>
  :root{--bg:#0a0908;--panel:#141210;--line:#2d2721;--orange:#f7931a;--text:#f7f2ec;--muted:#9c9186}
  *{box-sizing:border-box} body{margin:0;min-height:100vh;background:var(--bg);color:var(--text);font-family:Inter,system-ui,-apple-system,sans-serif;display:grid;place-items:center;padding:24px}
  .wrap{max-width:760px;width:100%}
  .top{display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;gap:12px}
  .brand{color:var(--orange);font-weight:900;letter-spacing:1px;text-decoration:none;font-size:20px}
  .pill{font-size:11px;padding:6px 10px;border-radius:999px;border:1px solid #245a3f;background:#123124;color:#4ade80;font-weight:800}
  .card{background:linear-gradient(180deg,var(--panel),#100e0c);border:1px solid var(--line);border-radius:18px;padding:20px;box-shadow:0 20px 60px rgba(0,0,0,.4)}
  .art{width:100%;max-width:640px;margin:0 auto;border-radius:14px;overflow:hidden;border:1px solid var(--line)}
  .art svg{width:100%;height:auto;display:block}
  .meta{display:flex;flex-wrap:wrap;gap:10px 18px;margin:18px 0;color:var(--muted);font-size:13px}
  .meta strong{color:var(--text)}
  .actions{display:flex;gap:10px;flex-wrap:wrap}
  .btn{border:1px solid var(--line);background:#1b1815;color:var(--text);padding:10px 16px;border-radius:10px;font-weight:700;cursor:pointer;text-decoration:none;font-size:14px}
  .btn.primary{background:var(--orange);color:#150f09;border-color:var(--orange)}
  .foot{margin-top:16px;color:var(--muted);font-size:12px}
  .foot a{color:var(--orange)}
</style></head><body>
<div class="wrap">
  <div class="top"><a class="brand" href="/">₿ SatForge</a><span class="pill">PAID · LIGHTNING</span></div>
  <div class="card">
    <div class="art">${svg}</div>
    <div class="meta">
      <span><strong>@${esc(d.handle)}</strong></span>
      <span>${esc(d.message)}</span>
      <span>${order.sats.toLocaleString('en-US')} sats${order.pow ? ` (PoW −${order.pow.discountSats})` : ''}</span>
      <span>${esc(rarity)}</span>
      <span style="font-family:monospace">PROOF ${esc(id)}</span>
    </div>
    <div class="actions">
      <a class="btn primary" href="${esc(img)}" download="satforge-${esc(id)}.svg">Download SVG</a>
      <button class="btn" id="png">Download PNG</button>
      <button class="btn" id="copy">Copy link</button>
      <a class="btn" href="/">Mint your own ⚡</a>
    </div>
    <div class="foot">Deterministic Proof-of-Stack card · settled over Lightning · <a href="https://github.com/shdwkillz/satforge">open source</a></div>
  </div>
</div>
<script>
const svg = ${JSON.stringify(svg)};
const name = ${JSON.stringify(`satforge-${id}`)};
document.getElementById('copy').onclick = async () => { await navigator.clipboard.writeText(location.href); document.getElementById('copy').textContent='Copied!'; };
document.getElementById('png').onclick = async () => {
  const img = new Image();
  const bytes = new TextEncoder().encode(svg); let bin=''; for(let i=0;i<bytes.length;i++) bin+=String.fromCharCode(bytes[i]);
  img.src = 'data:image/svg+xml;base64,' + btoa(bin);
  await new Promise((r,j)=>{img.onload=r; img.onerror=j;});
  const c=document.createElement('canvas'); c.width=1600; c.height=1600; c.getContext('2d').drawImage(img,0,0,1600,1600);
  const a=document.createElement('a'); a.href=c.toDataURL('image/png'); a.download=name+'.png'; a.click();
};
</script></body></html>`;
}

async function handleApi(req, res, url) {
  const p = url.pathname;

  if (req.method === 'OPTIONS') {
    setHeaders(res, 204, 'text/plain', {
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    return res.end();
  }

  if (req.method === 'GET' && p === '/api/config') {
    return sendJson(res, 200, {
      ...configLib.publicConfig(cfg),
      palettes: art.PALETTES,
      patterns: art.PATTERNS,
      bitcoin: await bitcoin.telemetry(),
      ledger: ledger.summary(),
      gallery: gallery(),
    });
  }

  if (req.method === 'GET' && p === '/api/bitcoin') {
    return sendJson(res, 200, await bitcoin.telemetry());
  }

  if (req.method === 'GET' && p === '/api/pow/challenge') {
    const tip = await bitcoin.telemetry();
    return sendJson(res, 200, {
      challenge: bitcoin.powChallenge('satforge-mint-v2', tip.height),
      difficulty: 1,
      maxDifficulty: 5,
      discounts: bitcoin.DISCOUNT_SATS,
      baseSats: cfg.mintPriceSats,
      height: tip.height,
      source: tip.source,
    });
  }

  if (req.method === 'POST' && p === '/api/pow/verify') {
    let body; try { body = await readBody(req); } catch (err) { return sendJson(res, 400, { error: err.message }); }
    const tip = await bitcoin.telemetry();
    if (!bitcoin.verifyChallenge(body.challenge, 'satforge-mint-v2', tip.height)) {
      return sendJson(res, 400, { error: 'Challenge is stale — refresh and try again' });
    }
    const check = bitcoin.verifyPow(body || {}, cfg.mintPriceSats);
    if (!check.ok) return sendJson(res, 400, check);
    return sendJson(res, 200, check);
  }

  if (req.method === 'GET' && p === '/api/gallery') {
    return sendJson(res, 200, { items: gallery() });
  }

  // --- TCG (self-custody, Bitcoin-anchored, Lightning-settled) ---
  if (req.method === 'GET' && p === '/api/tcg/cards') {
    return sendJson(res, 200, { items: tcg.listCards(80), anchor: await tcg.bitcoinTip() });
  }
  if (req.method === 'POST' && p === '/api/tcg/cards') {
    if (!checkRateLimit(clientIp(req))) return sendJson(res, 429, { error: 'Too many requests. Try again in a minute.' });
    let body; try { body = await readBody(req, 900000); } catch (err) { return sendJson(res, 400, { error: err.message }); }
    try {
      const card = await tcg.createCard(body || {});
      return sendJson(res, 201, { card });
    } catch (err) { return sendJson(res, 400, { error: err.message }); }
  }
  const matchTcgCard = p.match(/^\/api\/tcg\/cards\/([a-f0-9]{16})$/);
  if (req.method === 'GET' && matchTcgCard) {
    const card = tcg.getCard(matchTcgCard[1]);
    if (!card) return sendJson(res, 404, { error: 'Card not found' });
    return sendJson(res, 200, { card });
  }
  const matchCardSvg = p.match(/^\/api\/tcg\/cards\/([a-f0-9]{16})\/card\.svg$/);
  if (req.method === 'GET' && matchCardSvg) {
    const card = tcg.getCard(matchCardSvg[1]);
    if (!card) return sendJson(res, 404, { error: 'Card not found' });
    setHeaders(res, 200, 'image/svg+xml; charset=utf-8', {
      'Content-Security-Policy': "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox",
      'Cache-Control': 'no-cache',
    });
    return res.end(cardart.svg(card));
  }
  const matchSettle = p.match(/^\/api\/tcg\/cards\/([a-f0-9]{16})\/settle$/);
  if (req.method === 'POST' && matchSettle) {
    let body; try { body = await readBody(req); } catch (err) { return sendJson(res, 400, { error: err.message }); }
    try { return sendJson(res, 200, { card: tcg.recordSettlement(matchSettle[1], body || {}) }); }
    catch (err) { return sendJson(res, 400, { error: err.message }); }
  }
  if (req.method === 'GET' && p === '/api/tcg/settlements') {
    return sendJson(res, 200, { items: tcg.listSettlements(60) });
  }
  if (req.method === 'GET' && p === '/api/tcg/leaderboard') {
    return sendJson(res, 200, { items: tcg.leaderboard(20) });
  }
  if (req.method === 'GET' && p === '/api/tcg/offers') {
    return sendJson(res, 200, { items: tcg.listOffers(80) });
  }
  if (req.method === 'POST' && p === '/api/tcg/offers') {
    let body; try { body = await readBody(req); } catch (err) { return sendJson(res, 400, { error: err.message }); }
    try { return sendJson(res, 201, { offer: tcg.createOffer(body||{}) }); }
    catch (err) { return sendJson(res, 400, { error: err.message }); }
  }
  const matchOffer = p.match(/^\/api\/tcg\/offers\/([a-f0-9]{16})\/(accept|decline|cancel)$/);
  if (req.method === 'POST' && matchOffer) {
    try { return sendJson(res, 200, { offer: tcg.actOnOffer(matchOffer[1], matchOffer[2]) }); }
    catch (err) { return sendJson(res, 400, { error: err.message }); }
  }
  if (req.method === 'POST' && p === '/api/tcg/battle') {
    let body; try { body = await readBody(req); } catch (err) { return sendJson(res, 400, { error: err.message }); }
    try { return sendJson(res, 201, { result: tcg.battle(body||{}) }); }
    catch (err) { return sendJson(res, 400, { error: err.message }); }
  }
  if (req.method === 'GET' && p === '/api/tcg/battles') {
    return sendJson(res, 200, { items: tcg.listBattles(40) });
  }

  if (req.method === 'GET' && p === '/api/preview') {
    const q = Object.fromEntries(url.searchParams.entries());
    return sendSvg(res, art.renderSvg(q));
  }

  if (req.method === 'GET' && p === '/api/ledger') {
    return sendJson(res, 200, ledger.summary());
  }

  if (req.method === 'GET' && p === '/api/ledger.csv') {
    setHeaders(res, 200, 'text/csv; charset=utf-8', {
      'Content-Disposition': 'attachment; filename="satforge-ledger.csv"',
    });
    return res.end(ledger.toCsv());
  }

  if (req.method === 'GET' && p === '/api/health') {
    let wallet = { status: configLib.isLive(cfg) ? 'configured' : 'demo' };
    if (configLib.isLive(cfg)) {
      try { wallet = { status: 'ok', ...(await lnbits.health(cfg)) }; }
      catch (err) { wallet = { status: 'error', detail: err.message }; }
    }
    return sendJson(res, 200, { ok: true, mode: configLib.isLive(cfg) ? 'live' : 'demo', wallet, uptime: process.uptime() });
  }

  if (req.method === 'POST' && p === '/api/invoice') {
    if (!checkRateLimit(clientIp(req))) {
      return sendJson(res, 429, { error: 'Too many invoices. Try again in a minute.' });
    }

    let body;
    try { body = await readBody(req); } catch (err) { return sendJson(res, 400, { error: err.message }); }

    const kind = body.kind === 'tip' ? 'tip' : 'mint';
    const live = configLib.isLive(cfg);
    const demo = !live;
    let sats, design = null, memo, label;

    let pow = null;
    if (kind === 'mint') {
      design = art.normalizeDesign(body.design || {});
      sats = cfg.mintPriceSats;
      if (body.pow) {
        const tip = await bitcoin.telemetry();
        if (!bitcoin.verifyChallenge(body.pow.challenge, 'satforge-mint-v2', tip.height)) {
          return sendJson(res, 400, { error: 'Proof-of-Work challenge expired. Recompute it.' });
        }
        const check = bitcoin.verifyPow(body.pow, cfg.mintPriceSats);
        if (!check.ok) return sendJson(res, 400, check);
        sats = check.finalSats;
        pow = { difficulty: check.difficulty, nonce: check.nonce, digest: check.digest, discountSats: check.discountSats };
      }
      memo = `${cfg.memoPrefix}: Proof of Stack @${design.handle}`;
      label = `@${design.handle}`;
    } else {
      const raw = Number(body.amount);
      if (!Number.isFinite(raw) || raw < 1 || raw > 1_000_000) {
        return sendJson(res, 400, { error: 'Tip must be between 1 and 1,000,000 sats.' });
      }
      sats = Math.floor(raw);
      memo = `${cfg.memoPrefix}: Lightning tip`;
      label = String(body.label || '').slice(0, 60) || 'Lightning tip';
    }

    const id = crypto.randomBytes(9).toString('hex');
    let paymentHash, bolt11;

    if (live) {
      try {
        const inv = await lnbits.createInvoice(cfg, { amount: sats, memo });
        paymentHash = inv.paymentHash;
        bolt11 = inv.bolt11;
      } catch (err) {
        return sendJson(res, 502, { error: `Wallet error: ${err.message}` });
      }
    } else {
      paymentHash = crypto.createHash('sha256').update(`demo:${id}`).digest('hex');
      bolt11 = `lnbc${sats}ndemo1${id}...DEMO-INVOICE-NOT-PAYABLE`;
    }

    const order = { id, kind, sats, design, label, pow, paymentHash, bolt11, demo, paid: false, token: null, createdAt: new Date().toISOString(), expiresAt: Date.now() + 15 * 60_000 };
    pending.set(id, order);
    return sendJson(res, 201, publicOrder(order));
  }

  const matchInvoice = p.match(/^\/api\/invoice\/([a-f0-9]{18})$/);
  if (req.method === 'GET' && matchInvoice) {
    const order = pending.get(matchInvoice[1]);
    if (!order) return sendJson(res, 404, { error: 'Invoice not found or expired.' });
    if (!order.paid && Date.now() > order.expiresAt) { pending.delete(order.id); return sendJson(res, 410, { error: 'Invoice expired.' }); }
    if (!order.paid && !order.demo) {
      try {
        const status = await lnbits.checkInvoice(cfg, order.paymentHash);
        if (status.paid) settle(order);
      } catch (err) { return sendJson(res, 502, { error: `Wallet error: ${err.message}` }); }
    }
    return sendJson(res, 200, publicOrder(order));
  }

  const matchDemoPay = p.match(/^\/api\/invoice\/([a-f0-9]{18})\/demo-pay$/);
  if (req.method === 'POST' && matchDemoPay) {
    if (configLib.isLive(cfg)) return sendJson(res, 403, { error: 'Demo payments are disabled in live mode.' });
    const order = pending.get(matchDemoPay[1]);
    if (!order) return sendJson(res, 404, { error: 'Invoice not found or expired.' });
    settle(order);
    return sendJson(res, 200, publicOrder(order));
  }

  const matchReceipt = p.match(/^\/api\/receipt\/([a-f0-9]{48})$/);
  if (req.method === 'GET' && matchReceipt) {
    const order = settledOrders[matchReceipt[1]];
    if (!order) return sendJson(res, 404, { error: 'Receipt not found.' });
    return sendSvg(res, art.renderSvg(order.design, { paid: true, paidSats: order.sats }));
  }

  return sendJson(res, 404, { error: 'Not found' });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const p = url.pathname;

    if (p.startsWith('/api/')) return await handleApi(req, res, url);

    const matchPage = p.match(/^\/r\/([a-f0-9]{48})$/);
    if (req.method === 'GET' && matchPage) {
      const order = settledOrders[matchPage[1]];
      if (!order) return sendHtml(res, '<h1>Not found</h1>', 404);
      return sendHtml(res, receiptPage(matchPage[1], order));
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { error: 'Method not allowed' });

    const entry = STATIC_FILES[p];
    if (!entry) return sendJson(res, 404, { error: 'Not found' });

    const filePath = path.join(PUBLIC_DIR, entry.file);
    let content;
    try { content = fs.readFileSync(filePath); } catch { return sendJson(res, 500, { error: 'Static file missing' }); }

    setHeaders(res, 200, entry.type, {
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' https:; object-src 'none'; base-uri 'none'",
      'Cache-Control': 'no-cache',
    });
    return res.end(req.method === 'HEAD' ? undefined : content);
  } catch (err) {
    console.error('[server]', err);
    if (!res.headersSent) sendJson(res, 500, { error: 'Internal server error' });
    else res.end();
  }
});

server.listen(cfg.port, () => {
  const mode = configLib.isLive(cfg) ? 'LIVE ⚡ (LNbits connected)' : 'DEMO (no wallet configured yet)';
  console.log('');
  console.log('  SatForge ⚡  ' + mode);
  console.log(`  → http://localhost:${cfg.port}`);
  console.log(`  → Mint price: ${cfg.mintPriceSats} sats`);
  if (!configLib.isLive(cfg)) console.log('  → Run "node setup.js" to connect a free LNbits wallet and earn REAL sats.');
  console.log('');
});
