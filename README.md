# SatForge ⚡

[![License: MIT](https://img.shields.io/badge/License-MIT-f7931a.svg)](LICENSE)

**Live site:** https://shdwkillz.github.io/satforge/ · **Source:** https://github.com/shdwkillz/satforge

A zero-dependency Bitcoin sidekick that **actually earns sats over the Lightning Network**.

Visitors design a deterministic **Proof-of-Stack card** (generative SVG art with handle, motto, palette, pattern, and seed), pay a Lightning invoice, and unlock watermark-free SVG + PNG downloads. There's also a tip jar and a live sats ledger.

Plus a full **Bitcoin TCG Arena**: upload your own artwork to forge a collectible trading card, trade peer-to-peer, and battle worldwide in any of 12 languages. Card stats and rarity derive deterministically from the SHA-256 of your image, timestamped against a real Bitcoin mainnet block hash. Ask prices and battle wagers settle directly between Lightning wallets via LNURL-pay / Lightning Address — **self-custody, zero platform escrow, zero keys held by SatForge**.

**v2 upgrades:** live Bitcoin mainnet telemetry (block height, BTC/USD price, sats per dollar, fee rate) from mempool.space; a **verifiable SHA-256 Proof-of-Work discount** bound to the current block (solve real hashes to pay fewer sats for a mint); a tactical 5-card deck battle engine with elemental advantages, mana-powered ultimates, shields, burn, guards, and animated round-by-round replay; and printable 640×896 collectible card PNGs embedding your uploaded art, stats, rarity, Bitcoin anchor, and Lightning details.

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
| `lib/tcg.js` | Bitcoin-anchored TCG engine (SHA-256 stats, rarity, trades, battles, settlement proofs, leaderboard) |
| `lib/bitcoin.js` | Live Bitcoin telemetry + verifiable PoW discount challenges (honest work-for-discount) |
| `lib/battle.js` | Tactical deck battle engine (UMD — shared by Node and browser, deterministic) |
| `lib/cardart.js` | 640×896 collectible card SVG/PNG renderer (UMD — shared by Node and browser) |
| `setup.js` | Interactive wallet setup + `--check` / `--demo` |
| `public/` | Full app UI (Bitcoin Pulse, PoW mint, TCG Arena, tip jar, ledger, gallery), 12-language i18n, vendored MIT QR generator |
| `docs/` | Static GitHub Pages build (LNURL-pay + browser-only self-custody TCG wallet, no backend) |

### API

- `GET /api/config` — public config, palettes, patterns, ledger summary
- `GET /api/preview?handle=...&message=...&palette=...&pattern=...&seed=...` — live SVG preview
- `GET /api/bitcoin` — live Bitcoin mainnet height, tip hash, BTC/USD price, sats/USD, fee estimates
- `GET /api/pow/challenge` / `POST /api/pow/verify` — honest SHA-256 work-for-discount bound to the tip block
- `POST /api/invoice` — `{ "kind": "mint", "design": {...}, "pow": {...} }` or `{ "kind": "tip", "amount": 210 }`
- `GET /api/invoice/:id` — poll payment status (settles on paid)
- `POST /api/invoice/:id/demo-pay` — simulate settlement (demo mode only)
- `GET /api/receipt/:token` — unlocked paid SVG
- `GET /api/ledger` / `GET /api/ledger.csv` — earnings + export
- `GET/POST /api/tcg/cards` — global P2P card market (POST accepts a PNG/JPG/WEBP/GIF data URL, anchors to the current Bitcoin block)
- `GET /api/tcg/cards/:id` / `GET /api/tcg/cards/:id/card.svg` / `POST /api/tcg/cards/:id/settle` — card lookup, printable collectible card SVG, and Lightning payment_hash proof
- `GET/POST /api/tcg/offers`, `POST /api/tcg/offers/:id/(accept|decline|cancel)` — peer-to-peer card swaps
- `POST /api/tcg/battle`, `GET /api/tcg/battles` — deterministic tactical deck battles (`deckAIds` / `deckBIds`, up to 5 each) with optional P2P sats wagers paid to the winner's Lightning Address
- `GET /api/tcg/settlements`, `GET /api/tcg/leaderboard` — recorded Lightning sales and earnings rankings

## Static site (GitHub Pages / `docs/`)

`docs/` is a **zero-backend browser build** published to GitHub Pages. It runs the same generative card studio and collects real sats through a **Lightning Address (LNURL-pay)** — no server or API keys needed:

- Set your address in the field (saved locally) or share `?ln=you@getalby.com&price=21`.
- The page resolves `https://domain/.well-known/lnurlp/user`, fetches a real BOLT11 invoice, shows a QR, and unlocks downloads once paid.
- If CORS blocks invoice fetching, it falls back to a `lightning:` URI that any Lightning wallet can open.
- Includes the browser-only **TCG Arena**: forge Bitcoin-anchored cards from uploaded images, keep them in a self-custody wallet (export/import JSON or `SFTCG1:` share codes), pay sellers directly via LNURL-pay, and battle with optional P2P wagers — all verified locally with Web Crypto SHA-256.
- UI available in 12 languages (EN, ES, FR, DE, PT, JA, ZH, KO, RU, AR with RTL, HI, IT); card lore accepts any language.
- Self-host by serving `docs/` with any static host (GitHub Pages, Netlify, Cloudflare Pages, etc.).

For the shared global card market, real-time payment verification, trade offers, leaderboards, a tip jar, and a persistent sats ledger, run the full Node.js server from the repo root.

## Reality check on "earn bitcoin" apps

Bitcoin mining is SHA-256 proof-of-work at industrial ASIC scale. A JavaScript loop hashing random strings (including `miner.js` scripts floating around the internet that print `SHARE FOUND` every few thousand hashes) **cannot** mine BTC or submit valid shares to a real pool — it just burns CPU and displays fake numbers.

SatForge takes the honest route: it sells a real digital good and accepts real Lightning payments, so every sat in the ledger is money someone actually sent you. The Proof-of-Work widget is **work-for-a-discount** on the mint price (verifiable SHA-256 hashes bound to a real Bitcoin block tip), not a claim to mine blocks or earn block rewards.

## Credits

QR generation uses [qrcode-generator](http://www.d-project.com/) by Kazuhiko Arase, MIT licensed, vendored at `public/qrcode.js`.
