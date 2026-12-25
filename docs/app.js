'use strict';

(() => {
  const $ = (id) => document.getElementById(id);
  const A = window.SatForgeArt;
  const params = new URLSearchParams(location.search);
  const priceSats = Math.max(1, Math.min(21000000, Number(params.get('price')) || 21));

  const state = {
    design: {
      handle: 'SATOSHI', message: 'STACKING SATS', sats: priceSats,
      palette: 'satoshi', pattern: 'rings', seed: 'genesis',
    },
    address: params.get('ln') || localStorage.getItem('satforge_ln') || '',
    paidSvg: null,
    pow: null,
  };
  const currentSats = () => Math.max(1, priceSats - (state.pow ? state.pow.discountSats : 0));

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function renderQr(text) {
    const q = qrcode(0, 'M');
    q.addData(text, 'Byte');
    q.make();
    $('modal-qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 8, scalable: true });
  }
  function setStatus(text, kind = '') {
    $('modal-status').textContent = text;
    $('modal-status').className = 'status-line' + (kind ? ' ' + kind : '');
  }
  function updatePreview() {
    state.design.handle = $('handle').value;
    state.design.message = $('message').value;
    state.design.seed = $('seed').value;
    $('proof-code').textContent = 'PROOF ' + A.proofId(A.normalizeDesign(state.design));
    $('preview').innerHTML = A.renderSvg(state.design);
  }
  function updateWalletMode() {
    const addr = $('ln-address').value.trim();
    state.address = addr;
    if (addr) localStorage.setItem('satforge_ln', addr);
    else localStorage.removeItem('satforge_ln');
    const live = Boolean(addr);
    $('mode-pill').textContent = live ? 'LIVE ⚡' : 'DEMO';
    $('mode-pill').className = 'pill ' + (live ? 'live' : 'demo');
    $('tip-link').href = live ? `lightning:${encodeURIComponent(addr)}` : '#';
  }
  function unlock(paidSats) {
    state.paidSvg = A.renderSvg(state.design, { paid: true, paidSats: paidSats || currentSats() });
    $('preview').innerHTML = state.paidSvg;
    $('unlocked-actions').hidden = false;
    $('modal').hidden = true;
  }

  async function resolveLightningAddress(address, msats) {
    const at = address.indexOf('@');
    if (at < 1 || at === address.length - 1) throw new Error('Enter a Lightning Address like you@getalby.com');
    const user = address.slice(0, at);
    const domain = address.slice(at + 1);
    const res = await fetch(`https://${domain}/.well-known/lnurlp/${encodeURIComponent(user)}`);
    if (!res.ok) throw new Error(`Could not load Lightning Address (${res.status})`);
    const info = await res.json();
    if (info.tag !== 'payRequest' || !info.callback) throw new Error('Invalid LNURL-pay endpoint');
    if (msats < info.minSendable || msats > info.maxSendable) {
      throw new Error(`Amount must be between ${info.minSendable / 1000} and ${info.maxSendable / 1000} sats`);
    }
    const sep = info.callback.includes('?') ? '&' : '?';
    const inv = await fetch(`${info.callback}${sep}amount=${msats}`);
    if (!inv.ok) throw new Error(`Invoice creation failed (${inv.status})`);
    const data = await inv.json();
    if (!data.pr) throw new Error('No BOLT11 invoice returned');
    return data.pr;
  }

  function buildPickers() {
    $('palette-picker').innerHTML = Object.entries(A.PALETTES).map(([key, p]) => `
      <button type="button" class="swatch ${key === state.design.palette ? 'active' : ''}" data-palette="${key}"
        title="${p.name}" aria-label="${p.name}" style="background:${p.bg};--swatch-ink:${p.ink}"></button>`).join('');
    $('palette-picker').onclick = (e) => {
      const b = e.target.closest('[data-palette]'); if (!b) return;
      state.design.palette = b.dataset.palette;
      $('palette-picker').querySelectorAll('.swatch').forEach((s) => s.classList.toggle('active', s === b));
      updatePreview();
    };
    $('pattern-picker').innerHTML = Object.entries(A.PATTERNS).map(([key, name]) => `
      <button type="button" class="chip ${key === state.design.pattern ? 'active' : ''}" data-pattern="${key}">${name}</button>`).join('');
    $('pattern-picker').onclick = (e) => {
      const b = e.target.closest('[data-pattern]'); if (!b) return;
      state.design.pattern = b.dataset.pattern;
      $('pattern-picker').querySelectorAll('.chip').forEach((s) => s.classList.toggle('active', s === b));
      updatePreview();
    };
  }

  function downloadBlob(content, filename, mime) {
    const url = URL.createObjectURL(new Blob([content], { type: mime }));
    const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  async function downloadPng() {
    const img = new Image();
    img.src = 'data:image/svg+xml;base64,' + utf8ToBase64(state.paidSvg);
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
    const c = document.createElement('canvas'); c.width = 1600; c.height = 1600;
    c.getContext('2d').drawImage(img, 0, 0, 1600, 1600);
    const a = document.createElement('a'); a.href = c.toDataURL('image/png');
    a.download = `satforge-${A.proofId(A.normalizeDesign(state.design))}.png`; a.click();
  }

  function switchTab(name) {
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + name));
    if (window.SatForgeTcg) window.SatForgeTcg.refresh();
    if (window.SatForgeI18n) window.SatForgeI18n.apply();
  }

  function setupPulseAndPow() {
    const P = window.SatForgePulse;
    if (!P) return;
    P.refresh();
    $('btc-refresh').addEventListener('click', () => P.refresh());
    const slider = $('pow-difficulty');
    const btn = $('pow-btn');
    const discountEl = $('pow-discount');
    const statusEl = $('pow-status');
    const update = () => {
      discountEl.textContent = `−${state.pow ? state.pow.discountSats : 0} sats`;
      $('cta-price').textContent = currentSats();
    };
    slider.addEventListener('input', () => {
      if (state.pow) { state.pow = null; P.setSolution(null); statusEl.textContent = 'Not solved'; }
      discountEl.textContent = `−${P.discountFor(slider.value)} sats (max)`;
      update();
    });
    btn.addEventListener('click', async () => {
      btn.disabled = true; statusEl.textContent = 'Hashing…';
      try {
        state.pow = await P.solvePow(slider.value, ({ hashes, elapsedMs }) => {
          statusEl.textContent = `${hashes.toLocaleString('en-US')} hashes · ${(elapsedMs / 1000).toFixed(1)}s`;
        });
        statusEl.textContent = `✅ Solved in ${state.pow.hashes.toLocaleString('en-US')} hashes · d=${state.pow.difficulty}`;
        update();
      } catch (e) { statusEl.textContent = 'Failed: ' + e.message; }
      finally { btn.disabled = false; }
    });
    update();
  }

  function init() {
    document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => switchTab(t.dataset.tab)));
    if ($('hero-price')) $('hero-price').textContent = `${priceSats} sats`;
    $('cta-price').textContent = priceSats;
    $('ln-address').value = state.address;
    buildPickers();
    setupPulseAndPow();
    updatePreview();
    updateWalletMode();

    ['handle', 'message', 'seed'].forEach((id) => $(id).addEventListener('input', updatePreview));
    $('ln-address').addEventListener('input', updateWalletMode);
    $('randomize').addEventListener('click', () => {
      const words = ['genesis', 'halving', 'satoshi', 'utxo', 'lightning', 'block', 'sats', 'orange', 'mempool'];
      $('seed').value = words[Math.floor(Math.random() * words.length)] + '-' + Math.random().toString(36).slice(2, 7);
      updatePreview();
    });

    $('mint-btn').addEventListener('click', async () => {
      $('mint-error').hidden = true;
      const btn = $('mint-btn'); btn.disabled = true;
      const addr = state.address.trim();
      const sats = currentSats();
      $('modal').hidden = false;
      $('demo-banner').hidden = Boolean(addr);
      $('confirm-paid').hidden = !addr;
      $('modal-sats').textContent = sats.toLocaleString('en-US');
      $('modal-invoice').value = '';
      $('modal-qr').innerHTML = '<div class="loading" style="color:#666">Generating…</div>';
      setStatus('Waiting for payment…');

      const open = $('modal-open');
      if (!addr) {
        $('modal-subtitle').textContent = 'Demo invoice — simulate payment to unlock your card.';
        $('modal-invoice').value = `lnbc${sats}ndemo1satforge...DEMO-INVOICE-NOT-PAYABLE`;
        renderQr($('modal-invoice').value);
        open.style.display = 'none';
      } else {
        $('modal-subtitle').textContent = `Paying ${escapeHtml(addr)} via Lightning Address.`;
        try {
          const bolt11 = await resolveLightningAddress(addr, sats * 1000);
          $('modal-invoice').value = bolt11;
          renderQr(bolt11);
          open.href = 'lightning:' + bolt11;
          open.style.display = 'inline-flex';
          setStatus('Invoice ready. Scan the QR or open your wallet.');
        } catch (err) {
          // Even when CORS blocks fetching the invoice, the lightning: URI works in any wallet.
          const uri = `lightning:${addr}`;
          renderQr(uri);
          $('modal-invoice').value = uri;
          open.href = uri;
          open.style.display = 'inline-flex';
          setStatus(`Could not auto-fetch invoice (${err.message}). Use the lightning: link with your wallet.`, 'bad');
        }
      }
      btn.disabled = false;
    });

    $('demo-pay').onclick = () => unlock(currentSats());
    $('confirm-paid').onclick = () => unlock(currentSats());
    $('modal-close').onclick = $('modal').querySelector('[data-close]').onclick = () => { $('modal').hidden = true; };
    $('modal-copy').onclick = async () => {
      await navigator.clipboard.writeText($('modal-invoice').value);
      $('modal-copy').textContent = 'Copied!';
      setTimeout(() => ($('modal-copy').textContent = 'Copy'), 1500);
    };
    $('dl-svg').onclick = () => downloadBlob(state.paidSvg, `satforge-${A.proofId(A.normalizeDesign(state.design))}.svg`, 'image/svg+xml');
    $('dl-png').onclick = () => downloadPng().catch(() => alert('Could not export PNG'));
  }
  init();
})();
