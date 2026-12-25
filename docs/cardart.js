/* SatForge Collectible Card Renderer v2 — UMD (Node server + browser)
 * Renders a 640x896 printable PNG-ready SVG from a forged card + uploaded artwork.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SatForgeCardArt = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const RARITY_THEME = {
    COMMON:    { a: '#1c1917', b: '#0c0a09', accent: '#a8a29e', glow: '#57534e' },
    UNCOMMON:  { a: '#123024', b: '#09150f', accent: '#4ade80', glow: '#166534' },
    RARE:      { a: '#0f2740', b: '#081321', accent: '#60a5fa', glow: '#1d4ed8' },
    EPIC:      { a: '#2b1540', b: '#12091d', accent: '#c084fc', glow: '#7e22ce' },
    LEGENDARY: { a: '#42250d', b: '#1a0e05', accent: '#fbbf24', glow: '#d97706' },
    MYTHIC:    { a: '#45101d', b: '#1a060d', accent: '#fda4af', glow: '#f7931a' },
  };
  const ELEMENT_ICON = {
    bitcoin: '₿', lightning: '⚡', fire: '🔥', water: '💧',
    earth: '⛰', wind: '🌪', void: '✦',
  };

  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function wrap(text, maxUnits, maxLines) {
    const out = [];
    let line = '', units = 0;
    for (const ch of Array.from(String(text || ''))) {
      const u = /[\u3000-\u9fff\uff00-\uffef]/.test(ch) ? 2 : 1;
      if (units + u > maxUnits) { out.push(line); line = ''; units = 0; if (out.length >= maxLines) break; }
      line += ch; units += u;
    }
    if (line && out.length < maxLines) out.push(line);
    return out;
  }

  function svg(card) {
    const rarity = String(card.rarity || 'COMMON').toUpperCase();
    const t = RARITY_THEME[rarity] || RARITY_THEME.COMMON;
    const st = card.stats || {};
    const elem = String(card.element || 'bitcoin').toLowerCase();
    const icon = ELEMENT_ICON[elem] || '₿';
    const name = wrap(card.name || 'Untitled', 28, 2);
    const loreLines = wrap(card.lore || '', 46, 3);
    const anchor = card.anchor ? `#${card.anchor.height}` : 'PENDING';
    const proof = String(card.proof || card.imageHash || '').slice(0, 24).toUpperCase();
    const settlements = (card.settlements || []).length;
    const img = String(card.imageDataUrl || '').replace(/"/g, '');
    const isImg = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+$/.test(img);
    const stats = [
      ['ATK', st.atk ?? 20], ['DEF', st.def ?? 20], ['HP', st.hp ?? 60],
      ['SPD', st.spd ?? 20], ['MANA', st.mana ?? 10],
    ];
    const foil = Array.from({ length: 14 }, (_, i) =>
      `<path d="M${-200 + i * 76} 0 L${-40 + i * 76} 896" stroke="${t.accent}" stroke-opacity="0.05" stroke-width="18"/>`).join('');
    const statBoxes = stats.map(([k, v], i) => {
      const x = 40 + i * 114;
      return `<g transform="translate(${x},694)">
        <rect width="104" height="72" rx="12" fill="#0c0a09" fill-opacity="0.85" stroke="${t.accent}" stroke-opacity="0.45"/>
        <text x="52" y="24" text-anchor="middle" font-size="12" font-weight="800" letter-spacing="1.5" fill="${t.accent}">${k}</text>
        <text x="52" y="56" text-anchor="middle" font-size="27" font-weight="900" fill="#faf7f2">${esc(v)}</text>
      </g>`;
    }).join('');

    return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="896" viewBox="0 0 640 896" role="img" aria-label="${esc(card.name || 'SatForge card')}">
 <defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${t.a}"/><stop offset="100%" stop-color="${t.b}"/></linearGradient>
  <linearGradient id="foil" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff" stop-opacity="0.14"/><stop offset="45%" stop-color="${t.accent}" stop-opacity="0.06"/><stop offset="100%" stop-color="#fff" stop-opacity="0.02"/></linearGradient>
  <clipPath id="artclip"><rect x="40" y="128" width="560" height="376" rx="16"/></clipPath>
 </defs>
 <rect x="6" y="6" width="628" height="884" rx="30" fill="url(#bg)" stroke="${t.accent}" stroke-width="3"/>
 <rect x="16" y="16" width="608" height="864" rx="24" fill="url(#foil)"/>
 ${foil}
 <text x="40" y="62" font-family="system-ui,sans-serif" font-size="22" font-weight="900" letter-spacing="2" fill="${t.accent}">₿ SATFORGE</text>
 <rect x="436" y="36" width="164" height="34" rx="17" fill="${t.accent}" fill-opacity="0.16" stroke="${t.accent}"/>
 <text x="518" y="59" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" font-weight="900" letter-spacing="2" fill="${t.accent}">${esc(rarity)}</text>
 <rect x="40" y="80" width="560" height="32" rx="10" fill="#0c0a09" fill-opacity="0.6" stroke="${t.accent}" stroke-opacity="0.25"/>
 <text x="56" y="102" font-family="system-ui,sans-serif" font-size="15" font-weight="700" fill="#e7e5e4">${esc(icon)} ${esc(elem.toUpperCase())}</text>
 <text x="584" y="102" text-anchor="end" font-family="monospace" font-size="13" fill="${t.accent}">BTC ${esc(anchor)}</text>
 <g clip-path="url(#artclip)">
  <rect x="40" y="128" width="560" height="376" fill="#0c0a09"/>
  ${isImg ? `<image href="${img}" x="40" y="128" width="560" height="376" preserveAspectRatio="xMidYMid slice"/>` : ''}
  <rect x="40" y="128" width="560" height="376" fill="url(#foil)"/>
 </g>
 <rect x="40" y="128" width="560" height="376" rx="16" fill="none" stroke="${t.accent}" stroke-opacity="0.65" stroke-width="2"/>
 ${name.map((line, i) => `<text x="40" y="${552 + i * 34}" font-family="system-ui,sans-serif" font-size="30" font-weight="900" fill="#faf7f2">${esc(line)}</text>`).join('')}
 <text x="40" y="${552 + name.length * 34 + 4}" font-family="monospace" font-size="13" fill="${t.accent}">OWNER @${esc(card.owner || 'anon')} · ${esc(card.lang || 'en').toUpperCase()}</text>
 ${loreLines.map((line, i) => `<text x="40" y="${626 + i * 20}" font-family="system-ui,sans-serif" font-size="14" fill="#d6d3d1">${esc(line)}</text>`).join('')}
 ${statBoxes}
 <line x1="40" y1="790" x2="600" y2="790" stroke="${t.accent}" stroke-opacity="0.3"/>
 <text x="40" y="816" font-family="monospace" font-size="13" fill="#a8a29e">PROOF ${esc(proof)}</text>
 <text x="600" y="816" text-anchor="end" font-family="monospace" font-size="13" fill="${t.accent}">${esc(card.priceSats || 0)} SATS · ${settlements} SALES</text>
 <text x="40" y="844" font-family="monospace" font-size="12" fill="#78716c">${esc(String(card.lnAddress || 'SELF-CUSTODY').slice(0, 42))}</text>
 <text x="600" y="844" text-anchor="end" font-family="system-ui,sans-serif" font-size="11" font-weight="700" fill="#f7931a">LIGHTNING P2P ⚡</text>
</svg>`;
  }

  async function toPngDataUrl(card, width = 960) {
    const s = svg(card);
    const bytes = new TextEncoder().encode(s);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const src = 'data:image/svg+xml;base64,' + btoa(bin);
    const img = new Image();
    await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = src; });
    const h = Math.round(width * 896 / 640);
    const c = document.createElement('canvas');
    c.width = width; c.height = h;
    c.getContext('2d').drawImage(img, 0, 0, width, h);
    return c.toDataURL('image/png');
  }

  async function downloadPng(card, filename) {
    const url = await toPngDataUrl(card);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || `satforge-${(card.name || 'card').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
    a.click();
  }

  return { svg, toPngDataUrl, downloadPng, RARITY_THEME, ELEMENT_ICON };
});
