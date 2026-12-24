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

const cfg = configLib.load();
configLib.ensureDataDir();
const ORDERS_PATH = path.join(configLib.DATA_DIR, 'orders.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

const STATIC_FILES = {
  '/': { file: 'index.html', type: 'text/html; charset=utf-8' },
  '/index.html': { file: 'index.html', type: 'text/html; charset=utf-8' },
  '/style.css': { file: 'style.css', type: 'text/css; charset=utf-8' },
  '/app.js': { file: 'app.js', type: 'application/javascript; charset=utf-8' },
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
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    ...extra,
  });
}

function sendJson(res, status, obj) {
  setHeaders(res, status, 'application/json; charset=utf-8');
  res.end(JSON.stringify(obj));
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
  return entry.count <= 40;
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

async function handleApi(req, res, url) {
  const p = url.pathname;

  if (req.method === 'GET' && p === '/api/config') {
    return sendJson(res, 200, {
      ...configLib.publicConfig(cfg),
      palettes: art.PALETTES,
      patterns: art.PATTERNS,
      ledger: ledger.summary(),
    });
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
    let wallet = { status: configLib.isLive(cfg) ? 'live' : 'demo' };
    if (configLib.isLive(cfg)) {
      try {
        wallet = await lnbits.health(cfg);
      } catch (err) {
        wallet = { status: 'error', detail: err.message };
      }
    }
    return sendJson(res, 200, { ok: true, mode: configLib.isLive(cfg) ? 'live' : 'demo', wallet });
  }

  if (req.method === 'POST' && p === '/api/invoice') {
    if (!checkRateLimit(clientIp(req))) {
      return sendJson(res, 429, { error: 'Too many invoices. Try again in a minute.' });
    }

    let body;
    try {
      body = await readBody(req);
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }

    const kind = body.kind === 'tip' ? 'tip' : 'mint';
    const live = configLib.isLive(cfg);
    const demo = !live;
    let sats;
    let design = null;
    let memo;
    let label;

    if (kind === 'mint') {
      // Price is always enforced by the server, never trusted from the browser.
      sats = cfg.mintPriceSats;
      design = art.normalizeDesign(body.design || {});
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
    let paymentHash;
    let bolt11;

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

    const order = {
      id,
      kind,
      sats,
      design,
      label,
      paymentHash,
      bolt11,
      demo,
      paid: false,
      token: null,
      createdAt: new Date().toISOString(),
      expiresAt: Date.now() + 15 * 60_000,
    };
    pending.set(id, order);
    return sendJson(res, 201, publicOrder(order));
  }

  const matchInvoice = p.match(/^\/api\/invoice\/([a-f0-9]{18})$/);
  if (req.method === 'GET' && matchInvoice) {
    const order = pending.get(matchInvoice[1]);
    if (!order) return sendJson(res, 404, { error: 'Invoice not found or expired.' });

    if (!order.paid && Date.now() > order.expiresAt) {
      pending.delete(order.id);
      return sendJson(res, 410, { error: 'Invoice expired.' });
    }

    if (!order.paid && !order.demo) {
      try {
        const status = await lnbits.checkInvoice(cfg, order.paymentHash);
        if (status.paid) settle(order);
      } catch (err) {
        return sendJson(res, 502, { error: `Wallet error: ${err.message}` });
      }
    }
    return sendJson(res, 200, publicOrder(order));
  }

  const matchDemoPay = p.match(/^\/api\/invoice\/([a-f0-9]{18})\/demo-pay$/);
  if (req.method === 'POST' && matchDemoPay) {
    if (configLib.isLive(cfg)) {
      return sendJson(res, 403, { error: 'Demo payments are disabled in live mode.' });
    }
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

    if (url.pathname.startsWith('/api/')) {
      return await handleApi(req, res, url);
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return sendJson(res, 405, { error: 'Method not allowed' });
    }

    const entry = STATIC_FILES[url.pathname];
    if (!entry) {
      return sendJson(res, 404, { error: 'Not found' });
    }

    const filePath = path.join(PUBLIC_DIR, entry.file);
    let content;
    try {
      content = fs.readFileSync(filePath);
    } catch {
      return sendJson(res, 500, { error: 'Static file missing' });
    }

    setHeaders(res, 200, entry.type, {
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'",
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
  console.log('  ██████╗ ███████╗███████╗██╗  ██╗ ██████╗ ███████╗███████╗');
  console.log('  ██╔══██╗██╔════╝██╔════╝██║  ██║██╔═══██╗██╔════╝██╔════╝');
  console.log('  ██████╔╝███████╗███████╗███████║██║   ██║███████╗███████╗');
  console.log('  ██╔══██╗╚════██║╚════██║██╔══██║██║   ██║╚════██║╚════██║');
  console.log('  ██████╔╝███████║███████║██║  ██║╚██████╔╝███████║███████║');
  console.log('  ╚═════╝ ╚══════╝╚══════╝╚═╝  ╚═╝ ╚═════╝ ╚══════╝╚══════╝');
  console.log('');
  console.log(`  → http://localhost:${cfg.port}`);
  console.log(`  → Mode: ${mode}`);
  console.log(`  → Mint price: ${cfg.mintPriceSats} sats`);
  if (!configLib.isLive(cfg)) {
    console.log('  → Run "node setup.js" to connect a free LNbits wallet and earn REAL sats.');
  }
  console.log('');
});
