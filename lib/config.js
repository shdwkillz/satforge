'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const CONFIG_PATH = path.join(DATA_DIR, 'config.json');

const DEFAULTS = {
  port: 3000,
  mintPriceSats: 21,
  title: 'SatForge',
  tagline: 'Mint a Proof-of-Stack card with real sats',
  lnbitsUrl: '',
  lnbitsApiKey: '',
  memoPrefix: 'SatForge',
  demoAutoPayMs: 2200,
  ownerKey: '',
};

function ensureDataDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function load() {
  let fileConfig = {};
  if (fs.existsSync(CONFIG_PATH)) {
    try {
      fileConfig = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    } catch (err) {
      console.error('[config] Could not parse config.json:', err.message);
    }
  }

  const cfg = { ...DEFAULTS, ...fileConfig };

  // Environment variables win over the file so hosting platforms work out of the box.
  if (process.env.PORT) cfg.port = Number(process.env.PORT) || cfg.port;
  if (process.env.LNBITS_URL) cfg.lnbitsUrl = process.env.LNBITS_URL.trim();
  if (process.env.LNBITS_API_KEY) cfg.lnbitsApiKey = process.env.LNBITS_API_KEY.trim();
  if (process.env.MINT_PRICE_SATS) cfg.mintPriceSats = Number(process.env.MINT_PRICE_SATS) || cfg.mintPriceSats;
  if (process.env.MEMO_PREFIX) cfg.memoPrefix = process.env.MEMO_PREFIX;
  if (process.env.OWNER_KEY) cfg.ownerKey = process.env.OWNER_KEY.trim();

  cfg.lnbitsUrl = String(cfg.lnbitsUrl || '').replace(/\/+$/, '');
  cfg.port = Math.max(1, Math.min(65535, Number(cfg.port) || 3000));
  cfg.mintPriceSats = Math.max(1, Math.min(21000000, Math.floor(Number(cfg.mintPriceSats) || 21)));

  return cfg;
}

function save(patch) {
  ensureDataDir();
  const current = fs.existsSync(CONFIG_PATH)
    ? JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'))
    : {};
  const next = { ...current, ...patch };
  const tmp = CONFIG_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(next, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, CONFIG_PATH);
  return next;
}

function isLive(cfg) {
  return Boolean(cfg.lnbitsUrl && cfg.lnbitsApiKey);
}

function publicConfig(cfg) {
  return {
    title: cfg.title,
    tagline: cfg.tagline,
    mintPriceSats: cfg.mintPriceSats,
    mode: isLive(cfg) ? 'live' : 'demo',
    walletHost: isLive(cfg) ? safeHost(cfg.lnbitsUrl) : null,
  };
}

function safeHost(url) {
  try {
    return new URL(url).host;
  } catch {
    return 'custom LNbits';
  }
}

module.exports = { ROOT, DATA_DIR, CONFIG_PATH, DEFAULTS, ensureDataDir, load, save, isLive, publicConfig };
