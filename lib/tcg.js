'use strict';

/**
 * SatForge TCG engine — self-custody trading card game.
 *
 * - Card provenance is derived from SHA-256 of the uploaded image bytes plus a
 *   Bitcoin mainnet block hash from mempool.space (honest on-chain timestamp notary).
 * - Value transfer happens P2P over Lightning (LNURL-pay / Lightning Address).
 *   The server never holds player funds or keys.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DATA_DIR, ensureDataDir } = require('./config');

const TCG_PATH = path.join(DATA_DIR, 'tcg.json');
const ELEMENTS = ['bitcoin', 'lightning', 'fire', 'water', 'earth', 'wind', 'void'];
const RARITIES = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC'];
const LN_ADDR_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let cachedTip = { at: 0, data: null };

function read() {
  if (!fs.existsSync(TCG_PATH)) return { cards: [], offers: [], battles: [], settlements: [] };
  try {
    const p = JSON.parse(fs.readFileSync(TCG_PATH, 'utf8'));
    return {
      cards: Array.isArray(p.cards) ? p.cards : [],
      offers: Array.isArray(p.offers) ? p.offers : [],
      battles: Array.isArray(p.battles) ? p.battles : [],
      settlements: Array.isArray(p.settlements) ? p.settlements : [],
    };
  } catch {
    return { cards: [], offers: [], battles: [], settlements: [] };
  }
}

function write(state) {
  ensureDataDir();
  const tmp = TCG_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, TCG_PATH);
}

function id(n = 8) { return crypto.randomBytes(n).toString('hex'); }
function sha256(s) { return crypto.createHash('sha256').update(s).digest('hex'); }
function sanitize(s, max) {
  return String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
}
function isLnAddress(s) { return LN_ADDR_RE.test(String(s || '').trim().slice(0, 120)); }

function statsFromHash(hex) {
  const n = (i) => parseInt(hex.slice(i, i + 2), 16);
  return {
    atk: 20 + (n(0) % 81),
    def: 20 + (n(2) % 81),
    hp: 60 + (n(4) % 91),
    spd: 20 + (n(6) % 81),
    mana: 10 + (n(8) % 41),
  };
}

function rarityFromHash(hex) {
  const n = parseInt(hex.slice(-2), 16);
  if (n >= 250) return 'MYTHIC';
  if (n >= 235) return 'LEGENDARY';
  if (n >= 200) return 'EPIC';
  if (n >= 140) return 'RARE';
  if (n >= 80) return 'UNCOMMON';
  return 'COMMON';
}

async function bitcoinTip() {
  if (cachedTip.data && Date.now() - cachedTip.at < 60_000) return cachedTip.data;
  try {
    const [hashRes, heightRes] = await Promise.all([
      fetch('https://mempool.space/api/blocks/tip/hash', { signal: AbortSignal.timeout(4000) }),
      fetch('https://mempool.space/api/blocks/tip/height', { signal: AbortSignal.timeout(4000) }),
    ]);
    if (!hashRes.ok || !heightRes.ok) return cachedTip.data;
    const hash = (await hashRes.text()).trim();
    const height = Number((await heightRes.text()).trim());
    if (!/^[a-f0-9]{64}$/i.test(hash) || !Number.isFinite(height)) return cachedTip.data;
    cachedTip = { at: Date.now(), data: { height, hash } };
    return cachedTip.data;
  } catch {
    return cachedTip.data; // offline: anchor is null, card still works
  }
}

function pubCard(c) {
  return {
    id: c.id,
    name: c.name,
    owner: c.owner,
    lore: c.lore,
    element: c.element,
    lang: c.lang,
    imageDataUrl: c.imageDataUrl,
    imageHash: c.imageHash,
    proof: c.proof,
    stats: c.stats,
    rarity: c.rarity,
    priceSats: c.priceSats,
    lnAddress: c.lnAddress,
    custody: c.custody,
    anchor: c.anchor,
    settlements: c.settlements || [],
    createdAt: c.createdAt,
  };
}

async function createCard(input = {}) {
  const m = String(input.imageDataUrl || '')
    .match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([a-zA-Z0-9+/=]+)$/);
  if (!m) throw new Error('Image must be a PNG/JPG/WEBP/GIF data URL');
  const mime = m[1] === 'image/jpg' ? 'image/jpeg' : m[1];
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length < 32) throw new Error('Image too small');
  if (buf.length > 600_000) throw new Error('Image too large (max 450KB recommended)');

  const imageHash = sha256(buf);
  const anchor = await bitcoinTip();
  const stats = statsFromHash(imageHash);
  const rarity = rarityFromHash(imageHash);
  const name = sanitize(input.name, 28) || 'Untitled Card';
  const owner = sanitize(input.owner, 24) || 'anon';
  const lore = sanitize(input.lore, 140);
  const element = ELEMENTS.includes(input.element) ? input.element : 'bitcoin';
  const lang = sanitize(input.lang, 8) || 'en';
  const lnAddress = sanitize(input.lnAddress, 120);
  if (lnAddress && !isLnAddress(lnAddress)) throw new Error('Lightning Address must look like you@domain.com');
  const priceSats = Math.max(0, Math.min(21_000_000, Math.floor(Number(input.priceSats) || 0)));
  const createdAt = new Date().toISOString();
  const proof = sha256([imageHash, anchor ? anchor.hash : 'offline', name, owner, element, createdAt].join('|')).slice(0, 32);

  const card = {
    id: id(8),
    name, owner, lore, element, lang,
    imageDataUrl: `data:${mime};base64,${m[2]}`,
    imageHash,
    proof,
    stats,
    rarity,
    priceSats,
    lnAddress,
    custody: input.custody === 'self' ? 'self' : 'custodial-demo',
    anchor: anchor ? { ...anchor, anchoredAt: createdAt } : null,
    settlements: [],
    createdAt,
  };

  const state = read();
  state.cards.unshift(card);
  state.cards = state.cards.slice(0, 300);
  write(state);
  return pubCard(card);
}

function listCards(limit = 80) { return read().cards.slice(0, limit).map(pubCard); }
function getCard(cardId) {
  const c = read().cards.find((x) => x.id === cardId);
  return c ? pubCard(c) : null;
}

function recordSettlement(cardId, { paymentHash, sats, buyer, note }) {
  const state = read();
  const card = state.cards.find((c) => c.id === cardId);
  if (!card) throw new Error('Card not found');
  const hash = sanitize(paymentHash, 128);
  if (!hash || hash.length < 16) throw new Error('A real Lightning payment_hash is required as settlement proof');
  const entry = {
    paymentHash: hash,
    sats: Math.max(1, Math.min(21_000_000, Math.floor(Number(sats) || card.priceSats || 1))),
    buyer: sanitize(buyer, 24) || 'anonymous',
    note: sanitize(note, 140),
    at: new Date().toISOString(),
  };
  card.settlements = card.settlements || [];
  if (card.settlements.some((s) => s.paymentHash === hash)) throw new Error('Payment hash already recorded');
  card.settlements.unshift(entry);
  card.settlements = card.settlements.slice(0, 40);
  state.settlements.unshift({ cardId, cardName: card.name, owner: card.owner, ...entry });
  state.settlements = state.settlements.slice(0, 300);
  write(state);
  return pubCard(card);
}

function listSettlements(limit = 60) { return read().settlements.slice(0, limit); }

function createOffer({ fromCardId, toCardId, fromOwner, message, fromLn }) {
  const state = read();
  const from = state.cards.find((c) => c.id === fromCardId);
  const to = state.cards.find((c) => c.id === toCardId);
  if (!from || !to) throw new Error('Card not found');
  if (from.id === to.id) throw new Error('Cannot trade a card for itself');
  if (fromLn && !isLnAddress(fromLn)) throw new Error('Lightning Address must look like you@domain.com');
  const offer = {
    id: id(8),
    fromCardId, toCardId,
    fromOwner: sanitize(fromOwner, 24) || from.owner,
    toOwner: to.owner,
    fromLn: sanitize(fromLn, 120),
    message: sanitize(message, 160),
    status: 'open',
    createdAt: new Date().toISOString(),
  };
  state.offers.unshift(offer);
  state.offers = state.offers.slice(0, 200);
  write(state);
  return offer;
}

function listOffers(limit = 80) { return read().offers.slice(0, limit); }

function actOnOffer(offerId, action) {
  const state = read();
  const o = state.offers.find((x) => x.id === offerId);
  if (!o) throw new Error('Offer not found');
  if (o.status !== 'open') return o;
  if (action === 'accept') {
    const a = state.cards.find((c) => c.id === o.fromCardId);
    const b = state.cards.find((c) => c.id === o.toCardId);
    if (!a || !b) o.status = 'cancelled';
    else {
      const tmpOwner = a.owner;
      a.owner = b.owner;
      b.owner = tmpOwner;
      o.status = 'accepted';
      o.settledAt = new Date().toISOString();
    }
  } else if (action === 'decline') o.status = 'declined';
  else if (action === 'cancel') o.status = 'cancelled';
  else throw new Error('Unknown action');
  write(state);
  return o;
}

function battle({ cardAId, cardBId, stakeSats = 0, challengerLn = '', opponentLn = '' }) {
  const state = read();
  const a = state.cards.find((c) => c.id === cardAId);
  const b = state.cards.find((c) => c.id === cardBId);
  if (!a || !b) throw new Error('Card not found');
  if (a.id === b.id) throw new Error('Pick two different cards');

  const stake = Math.max(0, Math.min(1_000_000, Math.floor(Number(stakeSats) || 0)));
  const cLn = sanitize(challengerLn, 120);
  const oLn = sanitize(opponentLn, 120);
  if (stake > 0 && (!isLnAddress(cLn) || !isLnAddress(oLn))) {
    throw new Error('Both battlers need a Lightning Address (you@domain.com) for a sats wager');
  }

  const seed = sha256(a.imageHash + '|' + b.imageHash + '|' + Date.now() + '|' + id(4));
  let r = parseInt(seed.slice(0, 8), 16) >>> 0;
  const rand = () => {
    r = (r + 0x6d2b79f5) >>> 0;
    let t = Math.imul(r ^ (r >>> 15), 1 | r);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  let hpA = a.stats.hp;
  let hpB = b.stats.hp;
  const log = [];
  let turn = 0;
  const first = a.stats.spd === b.stats.spd ? (rand() > 0.5 ? 'A' : 'B') : (a.stats.spd > b.stats.spd ? 'A' : 'B');
  let atkSide = first;

  while (hpA > 0 && hpB > 0 && turn < 24) {
    turn++;
    if (atkSide === 'A') {
      const dmg = Math.max(5, Math.floor(a.stats.atk * (0.85 + rand() * 0.3) - b.stats.def * 0.25 + rand() * 8));
      hpB = Math.max(0, hpB - dmg);
      log.push({ turn, by: a.name, target: b.name, dmg, hpA, hpB });
      atkSide = 'B';
    } else {
      const dmg = Math.max(5, Math.floor(b.stats.atk * (0.85 + rand() * 0.3) - a.stats.def * 0.25 + rand() * 8));
      hpA = Math.max(0, hpA - dmg);
      log.push({ turn, by: b.name, target: a.name, dmg, hpA, hpB });
      atkSide = 'A';
    }
  }

  const winnerId = hpA === hpB
    ? (a.stats.atk + a.stats.spd >= b.stats.atk + b.stats.spd ? a.id : b.id)
    : (hpA > hpB ? a.id : b.id);
  const payoutLn = winnerId === a.id ? oLn : cLn; // loser pays winner directly, P2P
  const prizeSats = stake * 2;
  const challengeHash = sha256(JSON.stringify({ seed, winnerId, stake, cLn, oLn, hpA, hpB })).slice(0, 32);

  const result = {
    id: id(8),
    cardAId: a.id, cardBId: b.id,
    a: { id: a.id, name: a.name, owner: a.owner, stats: a.stats },
    b: { id: b.id, name: b.name, owner: b.owner, stats: b.stats },
    winnerCardId: winnerId,
    winnerName: winnerId === a.id ? a.name : b.name,
    winnerOwner: winnerId === a.id ? a.owner : b.owner,
    stakeSats: stake,
    prizeSats,
    payoutLn,
    payoutUri: stake > 0 ? `lightning:${payoutLn}` : null,
    challengeHash,
    log,
    createdAt: new Date().toISOString(),
  };
  state.battles.unshift(result);
  state.battles = state.battles.slice(0, 150);
  write(state);
  return result;
}

function listBattles(limit = 40) { return read().battles.slice(0, limit); }

function leaderboard(limit = 20) {
  const state = read();
  const players = new Map();
  const touch = (handle) => {
    const key = sanitize(handle, 24) || 'anon';
    if (!players.has(key)) players.set(key, { handle: key, wins: 0, losses: 0, earnedSats: 0, cards: 0, settlements: 0 });
    return players.get(key);
  };
  for (const c of state.cards) touch(c.owner).cards++;
  for (const s of state.settlements) {
    const p = touch(s.owner);
    p.earnedSats += s.sats;
    p.settlements++;
  }
  for (const b of state.battles) {
    const wa = b.winnerCardId === b.a.id ? b.a.owner : b.b.owner;
    const la = b.winnerCardId === b.a.id ? b.b.owner : b.a.owner;
    touch(wa).wins++;
    touch(la).losses++;
    if (b.stakeSats) touch(wa).earnedSats += b.stakeSats;
  }
  const rows = [...players.values()]
    .map((p) => ({ ...p, elo: 1000 + p.wins * 24 - p.losses * 12 }))
    .sort((x, y) => y.earnedSats - x.earnedSats || y.wins - x.wins || y.elo - x.elo)
    .slice(0, limit);
  return rows;
}

module.exports = {
  ELEMENTS, RARITIES, isLnAddress,
  createCard, listCards, getCard,
  recordSettlement, listSettlements,
  createOffer, listOffers, actOnOffer,
  battle, listBattles, leaderboard,
  bitcoinTip,
};
