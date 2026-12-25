'use strict';

(() => {
  const $ = (id) => document.getElementById(id);

  const state = {
    config: null,
    design: {
      handle: 'SATOSHI',
      message: 'STACKING SATS',
      sats: 21,
      palette: 'satoshi',
      pattern: 'rings',
      seed: 'genesis',
    },
    tipAmount: 210,
    activeInvoice: null,
    tipInvoice: null,
    pollTimer: null,
    tickTimer: null,
    unlockedToken: null,
    unlockedSvg: null,
  };

  async function api(path, options = {}) {
    const res = await fetch(path, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  function showError(id, msg) {
    const el = $(id);
    if (!msg) { el.hidden = true; return; }
    el.textContent = msg;
    el.hidden = false;
  }

  function setStatus(el, text, kind = '') {
    el.textContent = text;
    el.className = 'status-line' + (kind ? ' ' + kind : '');
  }

  function renderQr(element, text) {
    const qr = qrcode(0, 'M');
    qr.addData(text, 'Byte');
    qr.make();
    element.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 8, scalable: true });
  }

  function shortHash(design) {
    const str = JSON.stringify(design);
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).toUpperCase().padStart(8, '0');
  }

  function syncDesignFromInputs() {
    state.design.handle = $('handle').value;
    state.design.message = $('message').value;
    state.design.seed = $('seed').value;
  }

  let previewDebounce;
  async function updatePreview() {
    syncDesignFromInputs();
    $('proof-code').textContent = 'PROOF ' + shortHash(state.design);
    const q = new URLSearchParams(state.design).toString();
    try {
      const res = await fetch('/api/preview?' + q);
      if (!res.ok) throw new Error('preview failed');
      $('preview').innerHTML = await res.text();
    } catch {
      $('preview').innerHTML = '<div class="loading">Preview unavailable</div>';
    }
  }

  function schedulePreview() {
    clearTimeout(previewDebounce);
    previewDebounce = setTimeout(updatePreview, 120);
  }

  function buildPickers() {
    const palettes = state.config.palettes;
    $('palette-picker').innerHTML = Object.entries(palettes).map(([key, p]) => `
      <button type="button" class="swatch ${key === state.design.palette ? 'active' : ''}"
        data-palette="${key}" title="${p.name}" aria-label="${p.name}"
        style="background:${p.bg};--swatch-ink:${p.ink}"></button>
    `).join('');

    $('palette-picker').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-palette]');
      if (!btn) return;
      state.design.palette = btn.dataset.palette;
      $('palette-picker').querySelectorAll('.swatch').forEach((s) => s.classList.toggle('active', s === btn));
      schedulePreview();
    });

    const patterns = state.config.patterns;
    $('pattern-picker').innerHTML = Object.entries(patterns).map(([key, name]) => `
      <button type="button" class="chip ${key === state.design.pattern ? 'active' : ''}"
        data-pattern="${key}">${name}</button>
    `).join('');

    $('pattern-picker').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-pattern]');
      if (!btn) return;
      state.design.pattern = btn.dataset.pattern;
      $('pattern-picker').querySelectorAll('.chip').forEach((s) => s.classList.toggle('active', s === btn));
      schedulePreview();
    });
  }

  function buildTipPresets() {
    const amounts = [21, 100, 210, 1000];
    $('tip-presets').innerHTML = amounts.map((a) => `
      <button type="button" class="tip-preset ${a === state.tipAmount ? 'active' : ''}" data-amount="${a}">${a}</button>
    `).join('');
    $('tip-presets').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-amount]');
      if (!btn) return;
      state.tipAmount = Number(btn.dataset.amount);
      $('tip-custom').value = String(state.tipAmount);
      $('tip-presets').querySelectorAll('.tip-preset').forEach((b) => b.classList.toggle('active', b === btn));
    });
    $('tip-custom').addEventListener('input', () => {
      const v = Number($('tip-custom').value);
      state.tipAmount = v;
      $('tip-presets').querySelectorAll('.tip-preset').forEach((b) => b.classList.toggle('active', Number(b.dataset.amount) === v));
    });
  }

  function stopPolling() {
    clearInterval(state.pollTimer);
    clearInterval(state.tickTimer);
    state.pollTimer = null;
    state.tickTimer = null;
  }

  function closeModal() {
    stopPolling();
    $('modal').hidden = true;
    state.activeInvoice = null;
  }

  async function pollInvoice(invoice, onPaid, statusEl = $('modal-status')) {
    stopPolling();
    const expires = Date.now() + 15 * 60_000;
    let busy = false;

    const tick = async () => {
      if (busy) return;
      busy = true;
      try {
        const status = await api('/api/invoice/' + invoice.id);
        if (status.paid) {
          stopPolling();
          await onPaid(status);
          return;
        }
      } catch (err) {
        setStatus(statusEl, err.message, 'bad');
      } finally {
        busy = false;
      }
    };

    state.tickTimer = setInterval(() => {
      const left = Math.max(0, Math.floor((expires - Date.now()) / 1000));
      if (statusEl === $('modal-status')) {
        $('modal-timer').textContent = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
      }
      if (left === 0) {
        stopPolling();
        setStatus(statusEl, 'Invoice expired.', 'bad');
      }
    }, 1000);

    state.pollTimer = setInterval(tick, 2500);
  }

  async function openInvoiceModal(invoice, onPaid, title) {
    state.activeInvoice = invoice;
    $('modal-title').innerHTML = title || `Pay <span class="orange">${invoice.sats.toLocaleString('en-US')} sats</span>`;
    $('modal-sats').textContent = invoice.sats.toLocaleString('en-US');
    $('modal-invoice').value = invoice.bolt11;
    $('modal-open').href = 'lightning:' + invoice.bolt11;
    $('demo-banner').hidden = !invoice.demo;
    $('modal-subtitle').textContent = invoice.demo
      ? 'Demo invoice — use the button below to simulate a Lightning settlement.'
      : 'Scan with any Lightning wallet, or tap Open to pay in your wallet app.';
    setStatus($('modal-status'), 'Waiting for payment…');
    $('modal-timer').textContent = '15:00';
    renderQr($('modal-qr'), invoice.bolt11);
    $('modal').hidden = false;
    await pollInvoice(invoice, onPaid);
  }

  async function unlockCard(token) {
    state.unlockedToken = token;
    const res = await fetch('/api/receipt/' + token);
    if (!res.ok) throw new Error('Could not load unlocked card');
    state.unlockedSvg = await res.text();
    $('preview').innerHTML = state.unlockedSvg;
    $('unlocked-actions').hidden = false;
  }

  async function refreshLedger() {
    try {
      const data = await api('/api/ledger');
      $('earned-total').textContent = data.totalSats.toLocaleString('en-US');
      $('stat-total').textContent = data.totalSats.toLocaleString('en-US');
      $('stat-mints').textContent = data.mintCount.toLocaleString('en-US');
      $('stat-tips').textContent = data.tipCount.toLocaleString('en-US');
      $('stat-mint-sats').innerHTML = `${data.mintSats.toLocaleString('en-US')} <em>sats</em>`;

      const rows = data.entries;
      $('ledger-rows').innerHTML = rows.length
        ? rows.map((e) => `<tr>
            <td class="mono">${new Date(e.paidAt).toLocaleString()}</td>
            <td><span class="tag">${e.type === 'tip' ? 'Tip' : 'Mint'}</span></td>
            <td>${escapeHtml(e.label)}</td>
            <td class="sats">${e.sats.toLocaleString('en-US')}</td>
            <td><span class="tag ${e.demo ? 'demo' : 'live'}">${e.demo ? 'DEMO' : 'LIVE'}</span></td>
          </tr>`).join('')
        : '<tr><td colspan="5" class="empty">No settlements yet — mint a card or send a tip to see sats roll in.</td></tr>';
    } catch (err) {
      console.error(err);
    }
  }

  async function refreshGallery() {
    try {
      const data = await api('/api/gallery');
      const items = data.items || [];
      const el = $('gallery');
      if (!el) return;
      el.innerHTML = items.length ? items.map((it) => `
        <a class="gallery-item" href="/r/${it.token}" target="_blank" rel="noopener" title="@${escapeHtml(it.handle)} — ${escapeHtml(it.rarity)}">
          <img src="${it.image}" alt="Proof of Stack card for ${escapeHtml(it.handle)}" loading="lazy">
          <div class="gallery-meta">
            <strong>@${escapeHtml(it.handle)}</strong>
            <span>${Number(it.sats).toLocaleString('en-US')} sats · ${escapeHtml(it.rarity)}</span>
          </div>
        </a>`).join('') : '<div class="empty">No mints yet. Be the first to forge a Proof-of-Stack card.</div>';
    } catch (err) { console.error(err); }
  }

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function downloadBlob(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }

  async function downloadPng() {
    if (!state.unlockedSvg) return;
    const img = new Image();
    img.src = 'data:image/svg+xml;base64,' + utf8ToBase64(state.unlockedSvg);
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error('SVG could not be rasterized'));
    });
    const canvas = document.createElement('canvas');
    canvas.width = 1600;
    canvas.height = 1600;
    canvas.getContext('2d').drawImage(img, 0, 0, 1600, 1600);
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `satforge-${state.unlockedToken.slice(0, 8)}.png`;
    a.click();
  }

  function switchTab(name) {
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + name));
    if (name === 'ledger') refreshLedger();
    if (name === 'tcg' && window.SatForgeTcg) window.SatForgeTcg.refresh();
    if (window.SatForgePulse) window.SatForgePulse.refresh();
    if (window.SatForgeI18n) window.SatForgeI18n.apply();
  }

  function setupPulseAndPow() {
    const P = window.SatForgePulse;
    if (!P) return;
    P.refresh();
    const refreshBtn = $('btc-refresh');
    if (refreshBtn) refreshBtn.addEventListener('click', () => P.refresh());

    const slider = $('pow-difficulty');
    const discountEl = $('pow-discount');
    const statusEl = $('pow-status');
    const btn = $('pow-btn');
    if (!slider || !btn) return;

    let solved = null;
    const updatePrice = () => {
      const base = state.config.mintPriceSats;
      const off = solved ? solved.discountSats : 0;
      discountEl.textContent = `−${off} sats`;
      $('cta-price').textContent = Math.max(1, base - off);
    };
    const reset = () => { solved = null; P.setSolution(null); statusEl.textContent = 'Not solved'; updatePrice(); };

    slider.addEventListener('input', () => {
      discountEl.textContent = `−${P.discountFor(slider.value)} sats (max)`;
      if (solved) reset();
    });
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      statusEl.textContent = 'Hashing…';
      try {
        solved = await P.solvePow(slider.value, ({ hashes, elapsedMs }) => {
          statusEl.textContent = `${hashes.toLocaleString('en-US')} hashes · ${(elapsedMs / 1000).toFixed(1)}s`;
        });
        statusEl.textContent = `✅ Solved in ${solved.hashes.toLocaleString('en-US')} hashes (${(solved.ms / 1000).toFixed(1)}s) · d=${solved.difficulty}`;
        updatePrice();
      } catch (err) {
        statusEl.textContent = 'Failed: ' + err.message;
      } finally {
        btn.disabled = false;
      }
    });
    state.getPow = () => solved;
    state.clearPow = reset;
    updatePrice();
  }

  async function init() {
    try {
      state.config = await api('/api/config');
    } catch (err) {
      document.body.insertAdjacentHTML('afterbegin', `<div style="padding:16px;color:#ff6b6b">Failed to reach server: ${escapeHtml(err.message)}</div>`);
      return;
    }

    $('site-title').textContent = state.config.title;
    if ($('hero-price')) $('hero-price').textContent = `${state.config.mintPriceSats} sats`;
    $('mint-price').textContent = state.config.mintPriceSats;
    $('cta-price').textContent = state.config.mintPriceSats;
    state.design.sats = state.config.mintPriceSats;

    const pill = $('mode-pill');
    pill.textContent = state.config.mode.toUpperCase();
    pill.className = 'pill ' + state.config.mode;
    $('earned-total').textContent = state.config.ledger.totalSats.toLocaleString('en-US');

    buildPickers();
    buildTipPresets();
    setupPulseAndPow();
    updatePreview();
    refreshLedger();
    refreshGallery();

    // Deep link to a paid receipt
    const receipt = new URLSearchParams(location.search).get('receipt');
    if (receipt && /^[a-f0-9]{48}$/.test(receipt)) {
      unlockCard(receipt).catch(() => {});
    }

    // Tab navigation
    document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => switchTab(t.dataset.tab)));

    // Live preview inputs
    ['handle', 'message', 'seed'].forEach((id) => $(id).addEventListener('input', schedulePreview));
    $('randomize').addEventListener('click', () => {
      const words = ['genesis', 'halving', 'satoshi', 'utxo', 'lightning', 'block', 'sats', 'orange', 'mempool', 'difficulty'];
      $('seed').value = words[Math.floor(Math.random() * words.length)] + '-' + Math.random().toString(36).slice(2, 7);
      schedulePreview();
    });

    // Mint flow
    $('mint-btn').addEventListener('click', async () => {
      showError('mint-error', '');
      const btn = $('mint-btn');
      btn.disabled = true;
      try {
        syncDesignFromInputs();
        const pow = state.getPow ? state.getPow() : null;
        const invoice = await api('/api/invoice', {
          method: 'POST',
          body: JSON.stringify({ kind: 'mint', design: state.design, ...(pow ? { pow } : {}) }),
        });
        if (state.clearPow) state.clearPow();
        await openInvoiceModal(invoice, async (paid) => {
          closeModal();
          await unlockCard(paid.token);
          await refreshLedger();
        });
      } catch (err) {
        showError('mint-error', err.message);
      } finally {
        btn.disabled = false;
      }
    });

    // Tip flow
    $('tip-btn').addEventListener('click', async () => {
      showError('tip-error', '');
      const amount = Number($('tip-custom').value);
      if (!Number.isFinite(amount) || amount < 1 || amount > 1_000_000) {
        showError('tip-error', 'Enter an amount between 1 and 1,000,000 sats.');
        return;
      }
      const btn = $('tip-btn');
      btn.disabled = true;
      try {
        const invoice = await api('/api/invoice', {
          method: 'POST',
          body: JSON.stringify({ kind: 'tip', amount }),
        });
        state.tipInvoice = invoice;
        $('tip-qr-panel').hidden = false;
        $('tip-amount-label').textContent = invoice.sats.toLocaleString('en-US') + ' sats';
        $('tip-mode-note').textContent = invoice.demo
          ? 'DEMO MODE: connect LNbits in setup.js to receive real sats.'
          : 'Real Lightning invoice — settles straight to your wallet.';
        setStatus($('tip-status'), 'Waiting for payment…');
        renderQr($('tip-qr'), invoice.bolt11);
        $('tip-open').href = 'lightning:' + invoice.bolt11;
        $('tip-check').textContent = invoice.demo ? 'Simulate payment ⚡' : 'Check payment';
        $('tip-check').onclick = async () => {
          stopPolling();
          try {
            if (invoice.demo) {
              const paid = await api(`/api/invoice/${invoice.id}/demo-pay`, { method: 'POST' });
              setStatus($('tip-status'), `✅ Demo payment of ${paid.sats.toLocaleString('en-US')} sats simulated!`, 'ok');
              await refreshLedger();
            } else {
              await pollInvoice(invoice, async (paid) => {
                setStatus($('tip-status'), `✅ Received ${paid.sats.toLocaleString('en-US')} sats!`, 'ok');
                await refreshLedger();
              }, $('tip-status'));
            }
          } catch (err) {
            setStatus($('tip-status'), err.message, 'bad');
          }
        };
      } catch (err) {
        showError('tip-error', err.message);
      } finally {
        btn.disabled = false;
      }
    });

    $('tip-copy').addEventListener('click', async () => {
      if (!state.tipInvoice) return;
      await navigator.clipboard.writeText(state.tipInvoice.bolt11);
      $('tip-copy').textContent = 'Copied!';
      setTimeout(() => ($('tip-copy').textContent = 'Copy invoice'), 1500);
    });
    $('tip-open').addEventListener('click', (e) => {
      if (!state.tipInvoice) { e.preventDefault(); return; }
      $('tip-open').href = 'lightning:' + state.tipInvoice.bolt11;
    });

    // Modal controls
    $('modal-close').addEventListener('click', closeModal);
    $('modal').querySelector('[data-close]').addEventListener('click', closeModal);
    $('modal-copy').addEventListener('click', async () => {
      await navigator.clipboard.writeText($('modal-invoice').value);
      $('modal-copy').textContent = 'Copied!';
      setTimeout(() => ($('modal-copy').textContent = 'Copy'), 1500);
    });
    $('demo-pay').addEventListener('click', async () => {
      const inv = state.activeInvoice;
      if (!inv) return;
      try {
        const paid = await api(`/api/invoice/${inv.id}/demo-pay`, { method: 'POST' });
        closeModal();
        if (inv.kind === 'mint') {
          await unlockCard(paid.token);
        }
        await refreshLedger();
        refreshGallery();
      } catch (err) {
        setStatus($('modal-status'), err.message, 'bad');
      }
    });

    // Unlocked actions
    $('dl-svg').addEventListener('click', () => {
      if (!state.unlockedSvg) return;
      downloadBlob(state.unlockedSvg, `satforge-${state.unlockedToken.slice(0, 8)}.svg`, 'image/svg+xml');
    });
    $('dl-png').addEventListener('click', () => downloadPng().catch((e) => alert(e.message)));
    $('copy-receipt').addEventListener('click', async () => {
      if (!state.unlockedToken) return;
      const link = `${location.origin}/r/${state.unlockedToken}`;
      await navigator.clipboard.writeText(link);
      $('copy-receipt').textContent = 'Link copied!';
      setTimeout(() => ($('copy-receipt').textContent = 'Copy share link'), 1500);
    });
    $('export-csv').addEventListener('click', () => { location.href = '/api/ledger.csv'; });
  }

  init();
})();
