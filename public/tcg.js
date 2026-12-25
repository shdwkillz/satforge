/* SatForge TCG — self-custody card studio, global market, battles, P2P Lightning trade.
 * Shared by the Node server (window.SATFORGE_STATIC = false) and GitHub Pages
 * static build (window.SATFORGE_STATIC = true).
 */
(function (global) {
  'use strict';

  const STATIC = Boolean(global.SATFORGE_STATIC);
  const WALLET_KEY = 'satforge_tcg_wallet_v2';
  const LN_KEY = 'satforge_ln';
  const ELEMENTS = ['bitcoin', 'lightning', 'fire', 'water', 'earth', 'wind', 'void'];
  const cache = { cards: [], offers: [], battles: [], settlements: [], leaderboard: [] };

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const tr = (key) => (global.SatForgeI18n ? global.SatForgeI18n.t(key) : key);
  const LN_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function wallet() {
    try {
      const w = JSON.parse(localStorage.getItem(WALLET_KEY) || '{}') || {};
      w.cards = Array.isArray(w.cards) ? w.cards : [];
      w.owner = w.owner || localStorage.getItem('tcg_owner') || '';
      return w;
    } catch { return { cards: [], owner: '' }; }
  }
  function saveWallet(w) { localStorage.setItem(WALLET_KEY, JSON.stringify(w)); }
  function upsertMyCard(card) {
    const w = wallet();
    const i = w.cards.findIndex((c) => c.id === card.id);
    if (i >= 0) w.cards[i] = card; else w.cards.unshift(card);
    saveWallet(w);
  }

  async function api(path, options = {}) {
    const res = await fetch(path, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  function bytesFromDataUrl(url) {
    const m = String(url || '').match(/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,([a-zA-Z0-9+/=]+)$/);
    if (!m) throw new Error('Use a PNG, JPG, WEBP or GIF image');
    const bin = atob(m[1]);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function sha256Hex(bytes) {
    if (global.crypto && global.crypto.subtle) {
      const digest = await global.crypto.subtle.digest('SHA-256', bytes);
      return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    return null;
  }

  function statsFromHash(hex) {
    const n = (i) => parseInt(hex.slice(i, i + 2), 16);
    return {
      atk: 20 + (n(0) % 81), def: 20 + (n(2) % 81), hp: 60 + (n(4) % 91),
      spd: 20 + (n(6) % 81), mana: 10 + (n(8) % 41),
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
  function makeRng(seedStr) {
    let h = 1779033703 ^ seedStr.length;
    for (let i = 0; i < seedStr.length; i++) {
      h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    let a = h >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function simBattle(deckA, deckB, opts = {}) {
    const engine = global.SatForgeBattle;
    if (engine) {
      const sim = engine.battle({
        deckA, deckB, seed: opts.seed || 'local-arena',
        stakeSats: opts.stakeSats || 0,
        payoutLn: opts.payoutLn || '',
        blockHash: opts.blockHash || '',
      });
      const winnerTeam = sim.winnerSide === 'A' ? deckA : deckB;
      const loserTeam = sim.winnerSide === 'A' ? deckB : deckA;
      const payoutLn = sim.winnerSide === 'A' ? (opts.opponentLn || '') : (opts.challengerLn || '');
      return {
        engine: sim.engine,
        cardAId: deckA[0].id, cardBId: deckB[0].id,
        deckAIds: deckA.map((c) => c.id), deckBIds: deckB.map((c) => c.id),
        a: { id: deckA[0].id, name: deckA[0].name, owner: deckA[0].owner, stats: deckA[0].stats },
        b: { id: deckB[0].id, name: deckB[0].name, owner: deckB[0].owner, stats: deckB[0].stats },
        deckA: sim.deckA, deckB: sim.deckB,
        winnerSide: sim.winnerSide,
        winnerCardId: sim.winnerCardId,
        winnerName: sim.winnerName,
        winnerOwner: sim.winnerOwner,
        loserName: sim.loserName,
        rounds: sim.rounds,
        challengeHash: sim.challengeHash,
        log: sim.log,
        createdAt: new Date().toISOString(),
      };
    }
    throw new Error('Tactical battle engine (battle.js) not loaded');
  }

  // LNURL-pay: resolve a Lightning Address to a real BOLT11 invoice (self-custody, no server).
  async function lnurlInvoice(addr, sats) {
    if (!LN_RE.test(addr)) throw new Error('Enter a valid Lightning Address (you@domain.com)');
    const [user, domain] = addr.trim().split('@');
    const url = `https://${domain}/.well-known/lnurlp/${encodeURIComponent(user)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`LNURL-pay lookup failed (HTTP ${res.status})`);
    const info = await res.json();
    if (info.tag !== 'payRequest') throw new Error('Not an LNURL-pay address');
    const min = Math.ceil((info.minSendable || 1) / 1000);
    const max = Math.floor((info.maxSendable || 21000000000) / 1000);
    const amount = Math.max(min, Math.min(max, Math.round(sats)));
    const cb = new URL(info.callback);
    cb.searchParams.set('amount', String(amount * 1000));
    const invRes = await fetch(cb.toString(), { signal: AbortSignal.timeout(8000) });
    if (!invRes.ok) throw new Error(`Invoice request failed (HTTP ${invRes.status})`);
    const inv = await invRes.json();
    if (!inv.pr) throw new Error('Address did not return a BOLT11 invoice');
    return { pr: inv.pr, amount, description: info.description || '' };
  }

  async function bitcoinTip() {
    try {
      const [h, n] = await Promise.all([
        fetch('https://mempool.space/api/blocks/tip/hash', { signal: AbortSignal.timeout(4000) }),
        fetch('https://mempool.space/api/blocks/tip/height', { signal: AbortSignal.timeout(4000) }),
      ]);
      if (!h.ok || !n.ok) return null;
      return { hash: (await h.text()).trim(), height: Number((await n.text()).trim()) };
    } catch { return null; }
  }

  function readFile(file) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('Choose an image file'));
      if (file.size > 450000) return reject(new Error('Image must be under 450KB'));
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result));
      fr.onerror = () => reject(new Error('Could not read image'));
      fr.readAsDataURL(file);
    });
  }

  function renderQr(el, text) {
    if (!el) return;
    el.innerHTML = '';
    if (global.qrcode && global.qrcode(0, 'M')) {
      const qr = global.qrcode(0, 'M');
      qr.addData(text);
      qr.make();
      el.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    } else {
      el.textContent = text;
    }
  }

  function showError(msg) {
    const el = $('tcg-error');
    if (!el) return;
    el.textContent = msg || '';
    el.hidden = !msg;
  }

  function anchorHtml(anchor) {
    if (!anchor || !anchor.hash) return '<span class="muted small">offline · no anchor</span>';
    return `<a class="mono small" href="https://mempool.space/block/${esc(anchor.hash)}" target="_blank" rel="noopener" title="Bitcoin mainnet block ${anchor.height}">⛓ #${anchor.height}</a>`;
  }

  function cardHtml(c) {
    const s = c.stats || {};
    const settlements = c.settlements || [];
    const earned = settlements.reduce((a, x) => a + (Number(x.sats) || 0), 0);
    const pay = c.lnAddress && c.priceSats
      ? `<button class="btn ghost small-btn" data-pay="${esc(c.id)}">Pay ${Number(c.priceSats).toLocaleString('en-US')} sats ⚡</button>`
      : `<span class="muted small">${c.priceSats ? 'trade only' : 'not for sale'}</span>`;
    return `<div class="tcg-card" data-card="${esc(c.id)}">
      <img src="${esc(c.imageDataUrl)}" alt="${esc(c.name)}" loading="lazy">
      <div class="tcg-card-body">
        <div class="tcg-card-top"><strong>${esc(c.name)}</strong><span class="rarity r-${esc(String(c.rarity || 'COMMON').toLowerCase())}">${esc(c.rarity || 'COMMON')}</span></div>
        <div class="muted small">@${esc(c.owner)} · ${esc(c.element)} · ${esc(c.lang || 'en')} · ${anchorHtml(c.anchor)}</div>
        <div class="muted small lore">${esc(c.lore || '')}</div>
        <div class="stats-grid"><span>ATK ${s.atk || 0}</span><span>DEF ${s.def || 0}</span><span>HP ${s.hp || 0}</span><span>SPD ${s.spd || 0}</span><span>MANA ${s.mana || 0}</span></div>
        <div class="tcg-card-foot">${pay}<button class="btn ghost small-btn" data-print="${esc(c.id)}">${esc(tr('card_png'))}</button><button class="btn ghost small-btn" data-share="${esc(c.id)}">Share ⤴</button></div>
        <div class="muted small mono" style="margin-top:6px">SHA256 ${esc(String(c.imageHash || '').slice(0, 16))}… · ${earned ? earned.toLocaleString('en-US') + ' sats earned' : '0 sats'}</div>
      </div>
    </div>`;
  }

  function renderCards() {
    const el = $('tcg-cards');
    if (!el) return;
    el.innerHTML = cache.cards.length ? cache.cards.map(cardHtml).join('')
      : `<div class="empty">${STATIC ? 'Your local card wallet is empty. Forge a card above or import a shared card.' : 'No cards forged yet. Be the first.'}</div>`;
    const opts = cache.cards.map((c) => `<option value="${esc(c.id)}">${esc(c.name)} · ${esc(c.rarity || 'COMMON')} · ${esc(c.element)} (@${esc(c.owner)})</option>`).join('');
    ['battle-a', 'battle-b'].forEach((id) => {
      const e = $(id); if (e) e.innerHTML = opts;
    });
    const theirs = $('trade-theirs');
    if (theirs) theirs.innerHTML = `<option value="">Select a card…</option>${opts}`;
    const mine = STATIC ? cache.cards : wallet().cards;
    const mEl = $('trade-mine');
    if (mEl) mEl.innerHTML = `<option value="">Select your card…</option>${mine.map((c) => `<option value="${esc(c.id)}">${esc(c.name)} (mine)</option>`).join('')}`;
    el.querySelectorAll('[data-pay]').forEach((b) => b.addEventListener('click', () => openPayModal(b.dataset.pay)));
    el.querySelectorAll('[data-share]').forEach((b) => b.addEventListener('click', () => shareCard(b.dataset.share)));
    el.querySelectorAll('[data-print]').forEach((b) => b.addEventListener('click', () => downloadCard(b.dataset.print)));
  }

  function renderOffers() {
    const el = $('offers-list');
    if (!el) return;
    if (STATIC) {
      el.innerHTML = `<div class="muted small">P2P offers travel as share codes. Export your card wallet and swap codes directly with any trader.</div>`;
      return;
    }
    el.innerHTML = cache.offers.length ? cache.offers.slice(0, 10).map((o) => `
      <div class="offer">
        <div><strong>${esc(o.status.toUpperCase())}</strong> <span class="muted small">${esc(o.fromOwner)} → ${esc(o.toOwner)}</span></div>
        <div class="muted small mono">${o.fromCardId.slice(0, 8)} ⇄ ${o.toCardId.slice(0, 8)}</div>
        ${o.message ? `<div class="muted small">${esc(o.message)}</div>` : ''}
        ${o.status === 'open' ? `<div class="action-row">
          <button class="btn ghost small-btn" data-offer="accept" data-id="${esc(o.id)}">Accept</button>
          <button class="btn ghost small-btn" data-offer="decline" data-id="${esc(o.id)}">Decline</button>
        </div>` : ''}
      </div>`).join('') : '<div class="muted small">No offers yet.</div>';
    el.querySelectorAll('[data-offer]').forEach((btn) => btn.addEventListener('click', async () => {
      try {
        await api(`/api/tcg/offers/${btn.dataset.id}/${btn.dataset.offer}`, { method: 'POST', body: '{}' });
        await refresh();
      } catch (e) { showError(e.message); }
    }));
  }

  function renderLeaderboard() {
    const el = $('tcg-leaderboard');
    if (!el || STATIC) return;
    el.innerHTML = cache.leaderboard.length ? cache.leaderboard.slice(0, 8).map((p, i) => `
      <div class="lb-row"><span>#${i + 1}</span><strong>@${esc(p.handle)}</strong><span>${p.wins}W / ${p.losses}L · ELO ${p.elo}</span><span class="orange mono">${p.earnedSats.toLocaleString('en-US')} sats</span></div>
    `).join('') : '<div class="muted small">No earnings yet.</div>';
  }

  function renderStatic() {
    // Called by i18n when language changes — re-render localized chrome.
    const btn = $('tcg-create'); if (btn) btn.textContent = tr('tcg_create');
    const bb = $('battle-btn'); if (bb) bb.textContent = tr('battle_btn');
    const tb = $('trade-offer-btn'); if (tb) tb.textContent = tr('trade_btn');
  }

  async function openPayModal(cardId) {
    const c = cache.cards.find((x) => x.id === cardId);
    if (!c) return;
    const modal = $('pay-modal');
    if (!modal) return;
    $('pay-title').textContent = `Buy ${c.name}`;
    $('pay-sub').textContent = `Direct Lightning payment to @${c.owner} (${c.lnAddress}) — self-custody P2P`;
    $('pay-status').textContent = 'Resolving Lightning Address…';
    $('pay-hash').value = '';
    $('pay-settle').dataset.card = c.id;
    $('pay-settle').dataset.sats = String(c.priceSats || 0);
    $('pay-settle').disabled = STATIC;
    $('pay-hint').hidden = !STATIC;
    modal.hidden = false;
    try {
      const inv = await lnurlInvoice(c.lnAddress, c.priceSats);
      $('pay-status').textContent = `Invoice ready: ${inv.amount.toLocaleString('en-US')} sats. Pay from your own Lightning wallet.`;
      renderQr($('pay-qr'), inv.pr);
      $('pay-uri').href = 'lightning:' + inv.pr;
      $('pay-invoice').value = inv.pr;
      $('pay-copy').onclick = async () => {
        await navigator.clipboard.writeText(inv.pr);
        $('pay-copy').textContent = 'Copied!';
      };
    } catch (e) {
      $('pay-status').textContent = `Could not fetch BOLT11 (${e.message}). Pay directly: lightning:${c.lnAddress}?amount=${c.priceSats}`;
      renderQr($('pay-qr'), `lightning:${c.lnAddress}?amount=${c.priceSats}`);
      $('pay-uri').href = `lightning:${c.lnAddress}?amount=${c.priceSats}`;
      $('pay-invoice').value = `lightning:${c.lnAddress}?amount=${c.priceSats}`;
    }
  }

  async function shareCard(cardId) {
    const c = cache.cards.find((x) => x.id === cardId);
    if (!c) return;
    const code = 'SFTCG1:' + btoa(unescape(encodeURIComponent(JSON.stringify({
      name: c.name, owner: c.owner, lore: c.lore, element: c.element, lang: c.lang,
      imageDataUrl: c.imageDataUrl, priceSats: c.priceSats, lnAddress: c.lnAddress,
      anchor: c.anchor, imageHash: c.imageHash, stats: c.stats, rarity: c.rarity,
    }))));
    try {
      await navigator.clipboard.writeText(code);
      alert('P2P card share code copied! Anyone can paste it into "Import card / code" to receive a verified copy.');
    } catch { prompt('Copy this card share code:', code); }
  }

  async function downloadCard(cardId) {
    const c = cache.cards.find((x) => x.id === cardId);
    if (!c) return;
    const art = global.SatForgeCardArt;
    if (!art) return alert('Card renderer (cardart.js) not loaded');
    try {
      await art.downloadPng(c);
    } catch (e) {
      const svg = await api(`/api/tcg/cards/${cardId}/card.svg`).catch(() => null);
      if (svg) window.open(`/api/tcg/cards/${cardId}/card.svg`, '_blank');
      else alert('Could not render card: ' + e.message);
    }
  }

  function download(filename, data) {
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  }

  async function importCardCode(text) {
    const t = String(text || '').trim();
    if (t.startsWith('SFTCG1:')) {
      const parsed = JSON.parse(decodeURIComponent(escape(atob(t.slice(7)))));
      const bytes = bytesFromDataUrl(parsed.imageDataUrl);
      const h = await sha256Hex(bytes);
      if (!h || (parsed.imageHash && h !== parsed.imageHash)) throw new Error('Card image hash mismatch — not authentic');
      const card = { ...parsed, id: h.slice(0, 16), imageHash: h, custody: 'self', settlements: [], createdAt: new Date().toISOString() };
      upsertMyCard(card);
      if (STATIC) { cache.cards.unshift(card); renderCards(); }
      else await refresh();
      return 'Card imported and hash-verified.';
    }
    const obj = JSON.parse(t);
    const list = Array.isArray(obj) ? obj : (Array.isArray(obj.cards) ? obj.cards : [obj]);
    let n = 0;
    for (const c of list) {
      if (!c || !c.imageDataUrl) continue;
      const h = await sha256Hex(bytesFromDataUrl(c.imageDataUrl));
      if (h && (c.imageHash ? h === c.imageHash : true)) {
        upsertMyCard({ ...c, imageHash: h, custody: 'self', settlements: c.settlements || [] });
        n++;
      }
    }
    if (STATIC) { cache.cards = wallet().cards; renderCards(); }
    else await refresh();
    return `${n} card(s) imported into your self-custody wallet.`;
  }

  async function refresh() {
    if (STATIC) {
      cache.cards = wallet().cards;
      renderCards();
      renderOffers();
      return;
    }
    try {
      const [cards, offers, battles, settlements, leaderboard] = await Promise.all([
        api('/api/tcg/cards'), api('/api/tcg/offers'), api('/api/tcg/battles'),
        api('/api/tcg/settlements'), api('/api/tcg/leaderboard'),
      ]);
      cache.cards = cards.items || [];
      cache.offers = offers.items || [];
      cache.battles = battles.items || [];
      cache.settlements = settlements.items || [];
      cache.leaderboard = leaderboard.items || [];
      renderCards();
      renderOffers();
      renderLeaderboard();
      renderBattles();
    } catch (e) { showError(e.message); }
  }

  function renderBattles() {
    const el = $('battle-history');
    if (!el || STATIC) return;
    el.innerHTML = cache.battles.length ? cache.battles.slice(0, 5).map((b) => `
      <div class="muted small">🏆 <strong>${esc(b.winnerName)}</strong> beat ${esc(b.loserName || (b.winnerCardId === b.a.id ? b.b.name : b.a.name))}${b.stakeSats ? ` · ${Number(b.prizeSats).toLocaleString('en-US')} sats pot` : ''} · ${b.rounds ? `R${b.rounds} · ` : ''}<span class="mono">${esc(String(b.challengeHash || '').slice(0, 10))}</span></div>
    `).join('') : '';
  }

  async function createCard() {
    showError('');
    try {
      const file = $('tcg-image').files && $('tcg-image').files[0];
      const imageDataUrl = await readFile(file);
      const bytes = bytesFromDataUrl(imageDataUrl);
      const imageHash = await sha256Hex(bytes);
      if (!imageHash) throw new Error('Your browser needs Web Crypto (HTTPS or localhost) to forge cards');
      const body = {
        name: $('tcg-name').value,
        owner: $('tcg-owner').value,
        lore: $('tcg-lore').value,
        element: $('tcg-element').value,
        lang: $('tcg-lang').value,
        imageDataUrl,
        priceSats: Number($('tcg-price').value || 0),
        lnAddress: $('tcg-ln').value,
        custody: 'self',
      };
      if (body.lnAddress && !LN_RE.test(body.lnAddress)) throw new Error('Lightning Address must look like you@domain.com');
      let card;
      if (STATIC) {
        const anchor = await bitcoinTip();
        const createdAt = new Date().toISOString();
        card = {
          ...body, id: imageHash.slice(0, 16), imageHash,
          stats: statsFromHash(imageHash), rarity: rarityFromHash(imageHash),
          proof: imageHash.slice(0, 32),
          anchor: anchor ? { ...anchor, anchoredAt: createdAt } : null,
          settlements: [], createdAt,
        };
        upsertMyCard(card);
      } else {
        const res = await api('/api/tcg/cards', { method: 'POST', body: JSON.stringify(body) });
        card = res.card;
        upsertMyCard(card);
      }
      const w = wallet(); w.owner = body.owner; saveWallet(w);
      if (body.lnAddress) localStorage.setItem(LN_KEY, body.lnAddress);
      $('tcg-name').value = ''; $('tcg-lore').value = ''; $('tcg-image').value = '';
      $('tcg-preview').innerHTML = `<span class="muted">${tr('no_image')}</span>`;
      await refresh();
      showError(`Forged ${card.name} · ${card.rarity} · SHA256 ${card.imageHash.slice(0, 12)}…`);
    } catch (e) { showError(e.message); }
  }

  function logLineHtml(l) {
    if (l.by) return `<div class="log-line">${esc(l.by)} hits ${esc(l.target)} for <strong>${l.dmg}</strong> (HP ${l.hpA}/${l.hpB})</div>`;
    return `<div class="log-line ${l.special ? 'special' : ''}"><span class="mono muted">R${l.round}</span> <strong>${esc(l.actor)}</strong> ${l.action === 'Guard' ? 'guards' : `uses <span class="orange">${esc(l.action)}</span> on ${esc(l.target)} for <strong>${l.dmg}</strong>`}${l.note ? ` <span class="muted">(${esc(l.note)})</span>` : ''}</div>`;
  }

  async function doBattle() {
    const aSel = $('battle-a'), bSel = $('battle-b');
    const aIds = aSel ? Array.from(aSel.selectedOptions).map((o) => o.value).filter(Boolean).slice(0, 5) : [];
    const bIds = bSel ? Array.from(bSel.selectedOptions).map((o) => o.value).filter(Boolean).slice(0, 5) : [];
    if (!aIds.length || !bIds.length) return alert('Pick at least one card for each deck');
    if (aIds.some((id) => bIds.includes(id))) return alert('A card cannot fight itself');
    const stake = Math.max(0, Math.floor(Number($('battle-stake')?.value || 0)));
    const cLn = $('tcg-ln').value.trim();
    const oLn = $('battle-opp-ln')?.value.trim() || '';
    const out = $('battle-result');
    try {
      let r;
      if (STATIC) {
        const deckA = aIds.map((id) => cache.cards.find((c) => c.id === id));
        const deckB = bIds.map((id) => cache.cards.find((c) => c.id === id));
        if (deckA.some((x) => !x) || deckB.some((x) => !x)) throw new Error('Card not found');
        const pulse = global.SatForgePulse;
        const seed = 'p2p-' + Date.now().toString(36);
        r = simBattle(deckA, deckB, { stakeSats: stake, challengerLn: cLn, opponentLn: oLn, seed });
        const payoutLn = r.winnerSide === 'A' ? oLn : cLn;
        r.stakeSats = stake;
        r.prizeSats = stake * 2;
        r.payoutLn = payoutLn;
        r.payoutUri = stake > 0 && payoutLn ? `lightning:${payoutLn}` : null;
      } else {
        const res = await api('/api/tcg/battle', {
          method: 'POST',
          body: JSON.stringify({ deckAIds: aIds, deckBIds: bIds, stakeSats: stake, challengerLn: cLn, opponentLn: oLn }),
        });
        r = res.result;
      }
      // Animated round-by-round replay
      let i = 0;
      const render = () => {
        const shown = r.log.slice(0, i);
        const a = (r.deckA && r.deckA[0]) ? r.deckA[0] : r.a;
        const b = (r.deckB && r.deckB[0]) ? r.deckB[0] : r.b;
        const hp = shown.length ? shown[shown.length - 1] : {};
        out.innerHTML = `<div class="battle-win">🏆 ${esc(r.winnerName)} wins${r.prizeSats ? ` · ${r.prizeSats.toLocaleString('en-US')} sats to @${esc(r.winnerOwner)}` : ''}</div>
          ${r.payoutUri ? `<div class="action-row" style="margin-bottom:8px"><a class="btn ghost small-btn" href="${esc(r.payoutUri)}">Loser pays winner ${Number(r.stakeSats).toLocaleString('en-US')} sats ⚡</a></div>` : ''}
          <div class="hp-bars"><span>${esc(a.name)} ${hp.hpA ?? a.hp ?? '?'} HP</span><span>${esc(b.name)} ${hp.hpB ?? b.hp ?? '?'} HP</span></div>
          <div class="muted small mono">Challenge ${esc(r.challengeHash)} · ${esc(r.engine || 'tactical-v2')} · Round ${hp.round || r.rounds || 0}</div>
          <div class="battle-log">${shown.map(logLineHtml).join('')}</div>`;
      };
      render();
      const timer = setInterval(() => {
        i++;
        render();
        if (i >= r.log.length) clearInterval(timer);
      }, 90);
      if (!STATIC) await refresh();
    } catch (e) { showError(e.message); }
  }

  async function sendOffer() {
    const fromCardId = $('trade-mine').value, toCardId = $('trade-theirs').value;
    if (!fromCardId || !toCardId) return alert('Select your card and their card');
    if (STATIC) {
      const c = cache.cards.find((x) => x.id === fromCardId);
      return shareCard(c.id);
    }
    try {
      await api('/api/tcg/offers', {
        method: 'POST',
        body: JSON.stringify({ fromCardId, toCardId, fromOwner: $('tcg-owner').value, fromLn: $('tcg-ln').value, message: 'P2P trade offer' }),
      });
      await refresh();
      showError('Trade offer sent.');
    } catch (e) { showError(e.message); }
  }

  function init() {
    const w = wallet();
    if ($('tcg-owner') && !$('tcg-owner').value) $('tcg-owner').value = w.owner || '';
    if ($('tcg-ln') && !$('tcg-ln').value) $('tcg-ln').value = localStorage.getItem(LN_KEY) || '';
    if ($('tcg-owner')) $('tcg-owner').addEventListener('input', (e) => {
      const x = wallet(); x.owner = e.target.value.trim(); saveWallet(x);
    });

    const img = $('tcg-image');
    if (img) img.addEventListener('change', async () => {
      const f = img.files && img.files[0];
      if (!f) return;
      try {
        const url = await readFile(f);
        $('tcg-preview').innerHTML = `<img src="${url}" alt="preview">`;
      } catch (e) { showError(e.message); }
    });
    $('tcg-create')?.addEventListener('click', createCard);
    $('battle-btn')?.addEventListener('click', doBattle);
    $('trade-offer-btn')?.addEventListener('click', sendOffer);

    $('export-wallet')?.addEventListener('click', () => {
      download('satforge-cards-self-custody.json', JSON.stringify({ version: 2, cards: wallet().cards }, null, 2));
    });
    $('import-wallet')?.addEventListener('click', () => $('import-file').click());
    $('import-file')?.addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      try { showError(await importCardCode(await f.text())); }
      catch (err) { showError(err.message); }
      e.target.value = '';
    });
    $('import-code-btn')?.addEventListener('click', async () => {
      try { showError(await importCardCode($('import-code').value)); $('import-code').value = ''; }
      catch (e) { showError(e.message); }
    });
    $('pay-close')?.addEventListener('click', () => { $('pay-modal').hidden = true; });
    $('pay-settle')?.addEventListener('click', async () => {
      const cardId = $('pay-settle').dataset.card;
      const paymentHash = $('pay-hash').value.trim();
      if (!paymentHash) return showError('Paste the Lightning payment_hash from your wallet receipt');
      try {
        await api(`/api/tcg/cards/${cardId}/settle`, {
          method: 'POST',
          body: JSON.stringify({ paymentHash, sats: Number($('pay-settle').dataset.sats || 0), buyer: $('tcg-owner').value }),
        });
        $('pay-modal').hidden = true;
        await refresh();
        showError('Lightning settlement proof recorded on the card.');
      } catch (e) { showError(e.message); }
    });
    renderStatic();
    refresh();
  }

  global.SatForgeTcg = { init, refresh, renderStatic, lnurlInvoice, bitcoinTip, cardHtml, downloadCard, simBattle, sha256Hex, statsFromHash, rarityFromHash };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
