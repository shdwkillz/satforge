'use strict';

const readline = require('readline');
const configLib = require('./lib/config');
const lnbits = require('./lib/lnbits');

async function main() {
  const cfg = configLib.load();
  const args = process.argv.slice(2);

  if (args.includes('--check')) {
    if (!configLib.isLive(cfg)) {
      console.log('Mode: DEMO (no LNbits wallet configured).');
      return;
    }
    console.log(`Checking ${cfg.lnbitsUrl} ...`);
    try {
      const health = await lnbits.health(cfg);
      console.log('Wallet connected:', health);
    } catch (err) {
      console.error('Wallet check failed:', err.message);
      process.exitCode = 1;
    }
    return;
  }

  if (args.includes('--demo')) {
    configLib.save({ lnbitsUrl: '', lnbitsApiKey: '' });
    console.log('Switched back to DEMO mode.');
    return;
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = (q, def = '') => new Promise((resolve) => {
    const suffix = def ? ` [${def}]` : '';
    rl.question(`${q}${suffix}: `, (ans) => resolve((ans || '').trim() || def));
  });

  console.log('');
  console.log('  SatForge setup — connect a free LNbits wallet to earn REAL sats');
  console.log('  1. Open https://legend.lnbits.com (or your own LNbits instance)');
  console.log('  2. Create a wallet');
  console.log('  3. Copy the Wallet URL + Invoice/read key from the API info section');
  console.log('');

  const url = await ask('LNbits base URL (e.g. https://legend.lnbits.com)', cfg.lnbitsUrl);
  const key = await ask('LNbits API invoice key', cfg.lnbitsApiKey ? '(leave blank to keep existing)' : '');
  const price = await ask('Price per minted card in sats', String(cfg.mintPriceSats));
  const title = await ask('Site title', cfg.title);

  const patch = {
    lnbitsUrl: url,
    lnbitsApiKey: key === '(leave blank to keep existing)' ? cfg.lnbitsApiKey : key,
    mintPriceSats: Number(price) || 21,
    title,
  };
  configLib.save(patch);
  const updated = configLib.load();

  console.log('');
  if (configLib.isLive(updated)) {
    try {
      const health = await lnbits.health(updated);
      console.log('✅ Wallet connected:', JSON.stringify(health));
      console.log('✅ LIVE MODE ENABLED — real Lightning invoices now pay into your wallet.');
    } catch (err) {
      console.log('⚠️  Saved, but wallet check failed:', err.message);
      console.log('   Double-check the URL and invoice key, then run "node setup.js --check".');
    }
  } else {
    console.log('DEMO mode saved. No wallet connected yet.');
  }
  console.log('Start (or restart) the server with: node server.js');
  rl.close();
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
