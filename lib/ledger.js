'use strict';

const fs = require('fs');
const path = require('path');
const { DATA_DIR, ensureDataDir } = require('./config');

const LEDGER_PATH = path.join(DATA_DIR, 'ledger.json');

function read() {
  if (!fs.existsSync(LEDGER_PATH)) return { entries: [] };
  try {
    const parsed = JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
    return { entries: Array.isArray(parsed.entries) ? parsed.entries : [] };
  } catch {
    return { entries: [] };
  }
}

function write(state) {
  ensureDataDir();
  const tmp = LEDGER_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, LEDGER_PATH);
}

function addEntry(entry) {
  const state = read();
  const record = {
    id: entry.id,
    type: entry.type === 'tip' ? 'tip' : 'mint',
    sats: Math.floor(entry.sats),
    label: String(entry.label || '').slice(0, 80),
    demo: Boolean(entry.demo),
    paidAt: new Date().toISOString(),
  };
  state.entries.unshift(record);
  // Keep the file tidy; 500 recent entries is plenty for a personal project.
  state.entries = state.entries.slice(0, 500);
  write(state);
  return record;
}

function summary() {
  const { entries } = read();
  const real = entries.filter((e) => !e.demo);
  const totalSats = real.reduce((sum, e) => sum + e.sats, 0);
  const mints = real.filter((e) => e.type === 'mint');
  const tips = real.filter((e) => e.type === 'tip');
  return {
    totalSats,
    mintCount: mints.length,
    mintSats: mints.reduce((sum, e) => sum + e.sats, 0),
    tipCount: tips.length,
    tipSats: tips.reduce((sum, e) => sum + e.sats, 0),
    entries: entries.slice(0, 40),
  };
}

function toCsv() {
  const { entries } = read();
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = ['paid_at,id,type,sats,label,demo'];
  for (const e of entries) {
    lines.push([e.paidAt, e.id, e.type, e.sats, e.label, e.demo ? 'true' : 'false'].map(esc).join(','));
  }
  return lines.join('\n') + '\n';
}

module.exports = { LEDGER_PATH, addEntry, summary, toCsv };
