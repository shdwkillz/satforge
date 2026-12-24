'use strict';

const crypto = require('crypto');

const PALETTES = {
  satoshi: { name: 'Satoshi Orange', bg: '#0b0908', bg2: '#21140a', ink: '#f7931a', soft: '#ffcf9b', line: '#3a2616', text: '#fff6ec' },
  cyber:   { name: 'Cyber Lightning', bg: '#050e14', bg2: '#0b2430', ink: '#00e5ff', soft: '#f7931a', line: '#154356', text: '#e6fbff' },
  genesis: { name: 'Genesis Block', bg: '#0e0e12', bg2: '#22222c', ink: '#f7931a', soft: '#e4e4ec', line: '#343440', text: '#f6f6fa' },
  ordinal: { name: 'Ordinal Paper', bg: '#f4f0e8', bg2: '#e5ddd0', ink: '#141414', soft: '#f7931a', line: '#c9bfb0', text: '#141414' },
  liquid:  { name: 'Liquid Green', bg: '#06120e', bg2: '#0f2c22', ink: '#4ade80', soft: '#f7931a', line: '#1b4a38', text: '#e7fff2' },
};

const PATTERNS = {
  rings: 'Halving Rings',
  blocks: 'Block Grid',
  waves: 'Entropy Waves',
  constellation: 'UTXO Constellation',
};

function escapeXml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function normalizeDesign(raw = {}) {
  const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
  const sats = Number(raw.sats);
  return {
    handle: clean(raw.handle, 24) || 'ANON',
    message: clean(raw.message, 56) || 'STACKING SATS',
    sats: Number.isFinite(sats) ? Math.max(1, Math.min(21000000, Math.floor(sats))) : 21,
    palette: Object.prototype.hasOwnProperty.call(PALETTES, raw.palette) ? raw.palette : 'satoshi',
    pattern: Object.prototype.hasOwnProperty.call(PATTERNS, raw.pattern) ? raw.pattern : 'rings',
    seed: clean(raw.seed, 40) || 'genesis',
  };
}

function proofId(design) {
  return crypto.createHash('sha256').update(JSON.stringify(design)).digest('hex').slice(0, 12).toUpperCase();
}

// Deterministic PRNG so the same design always renders the same artwork.
function makeRng(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function renderPattern(pattern, p, rng) {
  const out = [];

  if (pattern === 'rings') {
    for (let i = 0; i < 14; i++) {
      const r = 90 + i * 27;
      const accent = i % 4 === 0;
      out.push(`<circle cx="400" cy="355" r="${r}" fill="none" stroke="${accent ? p.ink : p.line}" stroke-width="${accent ? 2.2 : 1.2}" ${accent ? '' : 'stroke-dasharray="4 9"'} opacity="${(0.25 + rng() * 0.55).toFixed(2)}"/>`);
    }
    for (let i = 0; i < 72; i++) {
      const angle = (i / 72) * Math.PI * 2;
      const r1 = 430 + (i % 3) * 8;
      const r2 = r1 + 12 + rng() * 22;
      out.push(`<line x1="${(400 + Math.cos(angle) * r1).toFixed(1)}" y1="${(355 + Math.sin(angle) * r1).toFixed(1)}" x2="${(400 + Math.cos(angle) * r2).toFixed(1)}" y2="${(355 + Math.sin(angle) * r2).toFixed(1)}" stroke="${i % 6 === 0 ? p.ink : p.line}" stroke-width="1.6" opacity="0.5"/>`);
    }
  } else if (pattern === 'blocks') {
    const cell = 44;
    for (let row = 0; row < 19; row++) {
      for (let col = 0; col < 19; col++) {
        const v = rng();
        if (v < 0.42) continue;
        const x = col * cell + 2;
        const y = row * cell + 2;
        const size = cell - 5;
        const isAccent = v > 0.93;
        const fill = isAccent ? p.ink : p.line;
        const opacity = isAccent ? 0.85 : (0.18 + v * 0.45).toFixed(2);
        out.push(`<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="3" fill="${fill}" opacity="${opacity}"/>`);
        if (v > 0.86 && v <= 0.93) {
          out.push(`<rect x="${x + 6}" y="${y + 6}" width="${size - 12}" height="${size - 12}" rx="2" fill="none" stroke="${p.soft}" stroke-width="1.4" opacity="0.7"/>`);
        }
      }
    }
  } else if (pattern === 'waves') {
    for (let w = 0; w < 11; w++) {
      const baseY = 90 + w * 56;
      const amp = 18 + rng() * 42;
      const phase = rng() * Math.PI * 2;
      const freq = 0.008 + rng() * 0.006;
      let d = '';
      for (let x = 0; x <= 800; x += 16) {
        const y = baseY + Math.sin(x * freq + phase) * amp + Math.cos(x * freq * 0.5 + w) * 8;
        d += (x === 0 ? 'M' : 'L') + x + ',' + y.toFixed(1) + ' ';
      }
      out.push(`<path d="${d}" fill="none" stroke="${w % 3 === 0 ? p.ink : p.line}" stroke-width="${w % 3 === 0 ? 2.4 : 1.3}" opacity="${(0.3 + rng() * 0.5).toFixed(2)}"/>`);
    }
    for (let i = 0; i < 24; i++) {
      const x = rng() * 800;
      out.push(`<line x1="${x.toFixed(1)}" y1="0" x2="${x.toFixed(1)}" y2="800" stroke="${p.line}" stroke-width="0.8" opacity="0.25"/>`);
    }
  } else {
    // constellation
    const nodes = [];
    for (let i = 0; i < 44; i++) {
      nodes.push({ x: 40 + rng() * 720, y: 40 + rng() * 640, r: 2 + rng() * 4 });
    }
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (dist < 145) {
          out.push(`<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="${dist < 90 ? p.ink : p.line}" stroke-width="1" opacity="${(0.15 + (145 - dist) / 400).toFixed(2)}"/>`);
        }
      }
    }
    for (const n of nodes) {
      const accent = n.r > 4.6;
      out.push(`<circle cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${n.r.toFixed(1)}" fill="${accent ? p.ink : p.soft}" opacity="${accent ? 0.95 : 0.55}"/>`);
      if (accent) out.push(`<circle cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${(n.r * 3).toFixed(1)}" fill="none" stroke="${p.ink}" stroke-width="1" opacity="0.35"/>`);
    }
  }
  return out.join('\n');
}

function renderSvg(rawDesign, opts = {}) {
  const d = normalizeDesign(rawDesign);
  const p = PALETTES[d.palette];
  const id = proofId(d);
  const paid = Boolean(opts.paid);
  const paidSats = Number(opts.paidSats) || d.sats;
  const rng = makeRng(`${d.seed}|${d.handle}|${d.message}|${d.pattern}|${d.palette}|${d.sats}`);
  const satsLabel = paidSats.toLocaleString('en-US');

  const stamp = paid
    ? `<g transform="translate(655,120) rotate(12)">
         <rect x="-86" y="-30" width="172" height="60" rx="8" fill="${p.bg}" stroke="${p.ink}" stroke-width="2.5"/>
         <text x="0" y="-3" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="13" font-weight="700" letter-spacing="2" fill="${p.ink}">PAID · LIGHTNING</text>
         <text x="0" y="18" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="15" font-weight="700" letter-spacing="1" fill="${p.text}">${escapeXml(satsLabel)} SATS</text>
       </g>`
    : `<g transform="translate(400,400) rotate(-24)" opacity="0.16">
         <text x="0" y="0" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="86" font-weight="900" letter-spacing="14" fill="${p.ink}">PREVIEW</text>
       </g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800" role="img" aria-label="Proof of Stack card for ${escapeXml(d.handle)}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${p.bg}"/>
      <stop offset="100%" stop-color="${p.bg2}"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="44%" r="48%">
      <stop offset="0%" stop-color="${p.ink}" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="${p.ink}" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="frame"><rect x="0" y="0" width="800" height="800" rx="28"/></clipPath>
  </defs>
  <g clip-path="url(#frame)">
    <rect width="800" height="800" fill="url(#bg)"/>
    ${renderPattern(d.pattern, p, rng)}
    <rect width="800" height="800" fill="url(#glow)"/>

    <rect x="22" y="22" width="756" height="756" rx="22" fill="none" stroke="${p.line}" stroke-width="2"/>
    <rect x="34" y="34" width="732" height="732" rx="16" fill="none" stroke="${p.line}" stroke-width="1" stroke-dasharray="6 8" opacity="0.7"/>

    <text x="60" y="82" font-family="Arial, Helvetica, sans-serif" font-size="16" font-weight="700" letter-spacing="5" fill="${p.ink}">PROOF OF STACK</text>
    <text x="740" y="82" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="13" letter-spacing="2" fill="${p.soft}" opacity="0.85">${escapeXml(PATTERNS[d.pattern].toUpperCase())}</text>
    <line x1="60" y1="100" x2="740" y2="100" stroke="${p.line}" stroke-width="1.5"/>

    <circle cx="400" cy="355" r="126" fill="${p.bg}" stroke="${p.ink}" stroke-width="3"/>
    <circle cx="400" cy="355" r="114" fill="none" stroke="${p.line}" stroke-width="1.5" stroke-dasharray="3 7"/>
    <text x="400" y="399" text-anchor="middle" font-family="Arial Black, Impact, Arial, sans-serif" font-size="148" font-weight="900" fill="${p.ink}">B</text>
    <rect x="377" y="263" width="10" height="28" rx="2" fill="${p.ink}"/>
    <rect x="413" y="263" width="10" height="28" rx="2" fill="${p.ink}"/>
    <rect x="377" y="419" width="10" height="28" rx="2" fill="${p.ink}"/>
    <rect x="413" y="419" width="10" height="28" rx="2" fill="${p.ink}"/>

    <rect x="230" y="520" width="340" height="52" rx="26" fill="${p.bg}" stroke="${p.ink}" stroke-width="2"/>
    <text x="400" y="554" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="24" font-weight="800" letter-spacing="2" fill="${p.text}">${escapeXml(satsLabel)} SATS</text>

    <text x="400" y="628" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="36" font-weight="800" fill="${p.text}">@${escapeXml(d.handle)}</text>
    <text x="400" y="664" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="17" letter-spacing="1" fill="${p.soft}">${escapeXml(d.message)}</text>

    <line x1="60" y1="706" x2="740" y2="706" stroke="${p.line}" stroke-width="1.5"/>
    <text x="60" y="740" font-family="Courier New, monospace" font-size="13" letter-spacing="1" fill="${p.soft}">PROOF ${escapeXml(id)}</text>
    <text x="740" y="740" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="13" font-weight="700" letter-spacing="3" fill="${p.ink}">SATFORGE</text>

    ${stamp}
  </g>
</svg>`;
}

module.exports = { PALETTES, PATTERNS, normalizeDesign, proofId, renderSvg };
