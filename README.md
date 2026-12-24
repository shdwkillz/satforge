# SatForge ⚡

[![License: MIT](https://img.shields.io/badge/License-MIT-f7931a.svg)](LICENSE)

**Live site:** https://shdwkillz.github.io/satforge/ · **Source:** https://github.com/shdwkillz/satforge

A zero-dependency Bitcoin sidekick that **actually earns sats over the Lightning Network**.

Visitors design a deterministic **Proof-of-Stack card** (generative SVG art with handle, motto, palette, pattern, and seed), pay a Lightning invoice, and unlock watermark-free SVG + PNG downloads. There's also a tip jar and a live sats ledger.

No fake mining, no "send 0.001 BTC to get 1 BTC", no cloud service taking a cut. Invoices settle straight into your own wallet.

## Quick start

```bash
cd satforge
node server.js
```

Open <http://localhost:3000>. It starts in **DEMO mode** so you can try the whole flow (including simulated payment) without a wallet.

## Turn it on for real sats (2 minutes)

1. Create a free Lightning wallet at [legend.lnbits.com](https://legend.lnbits.com) (no KYC, no signup email needed).
2. Open your wallet → **API info** → copy the **Wallet URL** and the **Invoice/read key**.
3. Run the setup wizard:

   ```bash
   node setup.js
   ```

   Paste the URL, the invoice key, and choose your mint price (default `21` sats).
4. Restart the server: `node server.js`. You'll see `Mode: LIVE ⚡ (LNbits connected)`.
5. Share the page (or expose it with a tunnel like `cloudflared tunnel --url http://localhost:3000`) and real sats land in your LNbits wallet.

Environment variables also work (handy for hosting): `PORT`, `LNBITS_URL`, `LNBITS_API_KEY`, `MINT_PRICE_SATS`, `MEMO_PREFIX`.

## What's inside

| File | Purpose |
| --- | --- |
| `server.js` | Zero-dependency HTTP server, invoice lifecycle, public receipt pages, gallery API, CORS, rate limiting |
| `lib/art.js` | Deterministic generative SVG card engine (6 patterns, 7 palettes) + rarity tiers |
| `lib/lnbits.js` | Tiny LNbits API client (create + check invoices) |
| `lib/ledger.js` | Persistent sats ledger (`data/ledger.json`) + CSV export |
| `lib/config.js` | Config with env overrides (`data/config.json`) |
| `setup.js` | Interactive wallet setup + `--check` / `--demo` |
| `public/` | Full app UI (mint, tip jar, ledger, gallery) + vendored MIT QR generator |
| `docs/` | Static GitHub Pages build (LNURL-pay Lightning Address flow, no backend) |

### API

- `GET /api/config` — public config, palettes, patterns, ledger summary
- `GET /api/preview?handle=...&message=...&palette=...&pattern=...&seed=...` — live SVG preview
- `POST /api/invoice` — `{ "kind": "mint", "design": {...} }` or `{ "kind": "tip", "amount": 210 }`
- `GET /api/invoice/:id` — poll payment status (settles on paid)
- `POST /api/invoice/:id/demo-pay` — simulate settlement (demo mode only)
- `GET /api/receipt/:token` — unlocked paid SVG
- `GET /api/ledger` / `GET /api/ledger.csv` — earnings + export

## Static site (GitHub Pages / `docs/`)

`docs/` is a **zero-backend browser build** published to GitHub Pages. It runs the same generative card studio and collects real sats through a **Lightning Address (LNURL-pay)** — no server or API keys needed:

- Set your address in the field (saved locally) or share `?ln=you@getalby.com&price=21`.
- The page resolves `https://domain/.well-known/lnurlp/user`, fetches a real BOLT11 invoice, shows a QR, and unlocks downloads once paid.
- If CORS blocks invoice fetching, it falls back to a `lightning:` URI that any Lightning wallet can open.
- Self-host by serving `docs/` with any static host (GitHub Pages, Netlify, Cloudflare Pages, etc.).

For real-time payment verification, a tip jar, and a persistent sats ledger, run the full Node.js server from the repo root.

## Reality check on "earn bitcoin" apps

Bitcoin mining is SHA-256 proof-of-work at industrial ASIC scale. A JavaScript loop hashing random strings (including `miner.js` scripts floating around the internet that print `SHARE FOUND` every few thousand hashes) **cannot** mine BTC or submit valid shares to a real pool — it just burns CPU and displays fake numbers.

SatForge takes the honest route: it sells a real digital good and accepts real Lightning payments, so every sat in the ledger is money someone actually sent you.

## Credits

QR generation uses [qrcode-generator](http://www.d-project.com/) by Kazuhiko Arase, MIT licensed, vendored at `public/qrcode.js`.
