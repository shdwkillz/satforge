/* SatForge Tactical Battle Engine v2 — shared by Node server and browser builds.
 * Deterministic: identical decks + seed + block hash => identical combat log.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SatForgeBattle = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const RARITY_BONUS = { COMMON: 0, UNCOMMON: 2, RARE: 4, EPIC: 6, LEGENDARY: 9, MYTHIC: 12 };
  const BEATS = { lightning: 'water', water: 'fire', fire: 'earth', earth: 'wind', wind: 'lightning' };
  const ELEMENT_MOVE = {
    lightning: 'Thunderstrike', water: 'Tidal Mend', fire: 'Ember Burn',
    earth: 'Stone Aegis', wind: 'Gale Pierce', bitcoin: 'HODL Shield', void: 'Void Drain',
  };

  function hashSeedSync(str) {
    const s = String(str || '');
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    let h2 = 1779033703 ^ s.length;
    for (let i = 0; i < s.length; i++) { h2 = Math.imul(h2 ^ s.charCodeAt(i), 3432918353); h2 = (h2 << 13) | (h2 >>> 19); }
    return ((h >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0'));
  }

  function makeRng(seedStr) {
    let a = parseInt(hashSeedSync(seedStr).slice(0, 8), 16) >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function elemMultiplier(attacker, defender) {
    if (BEATS[attacker] === defender) return 1.35;
    if (BEATS[defender] === attacker) return 0.75;
    return 1;
  }

  function prepare(card, side) {
    const st = card.stats || {};
    const bonus = RARITY_BONUS[String(card.rarity || 'COMMON').toUpperCase()] || 0;
    return {
      side, id: card.id, name: card.name, owner: card.owner, element: card.element || 'bitcoin',
      rarity: card.rarity || 'COMMON', imageHash: card.imageHash || card.id || '',
      atk: (Number(st.atk) || 20) + bonus,
      def: Number(st.def) || 20,
      maxHp: (Number(st.hp) || 60) + bonus * 2,
      hp: (Number(st.hp) || 60) + bonus * 2,
      spd: Number(st.spd) || 20,
      mana: Math.max(1, Math.min(5, Math.ceil((Number(st.mana) || 10) / 10))),
      shield: 0, guard: false, burn: 0, down: false,
    };
  }

  function active(team) { return team.find((c) => !c.down) || null; }

  function battle({ deckA, deckB, seed = 'genesis', stakeSats = 0, payoutLn = '', blockHash = '' }) {
    if (!Array.isArray(deckA) || !deckA.length || !Array.isArray(deckB) || !deckB.length) {
      throw new Error('Each battler needs at least one card');
    }
    const A = deckA.slice(0, 5).map((c, i) => prepare(c, 'A' + i));
    const B = deckB.slice(0, 5).map((c, i) => prepare(c, 'B' + i));
    const seedString = [
      seed,
      A.map((c) => c.imageHash).join(','),
      B.map((c) => c.imageHash).join(','),
      blockHash || 'no-block',
    ].join('|');
    const rand = makeRng(seedString);
    const energy = { A: 3, B: 3 };
    const log = [];
    let round = 0;

    function strike(attacker, defender, sideKey, oppKey) {
      const mult = elemMultiplier(attacker.element, defender.element);
      const special = energy[sideKey] >= attacker.mana;
      const move = special ? (ELEMENT_MOVE[attacker.element] || 'Strike') : 'Strike';
      const variance = 0.9 + rand() * 0.2;
      let raw = attacker.atk * (special ? 1.45 : 1) * mult * variance;

      // Elemental abilities
      let note = '';
      if (special) {
        if (attacker.element === 'earth' || attacker.element === 'bitcoin') {
          attacker.shield += Math.round(attacker.def * 0.35);
          note = `+${Math.round(attacker.def * 0.35)} shield`;
        }
        if (attacker.element === 'wind') raw -= defender.def * 0.5;
        else raw -= defender.def * 0.22;
        if (attacker.element === 'fire') { defender.burn = Math.max(defender.burn, 3); note = 'burn applied'; }
      } else {
        raw -= defender.def * 0.2;
      }

      if (special && attacker.element === 'lightning' && rand() > 0.55) {
        raw *= 1.35;
        note = 'double shock!';
      }
      if (defender.guard) { raw *= 0.5; defender.guard = false; }
      if (defender.shield > 0) {
        const absorbed = Math.min(defender.shield, Math.floor(raw));
        defender.shield -= absorbed;
        raw -= absorbed;
      }
      const dmg = Math.max(3, Math.floor(raw));
      defender.hp = Math.max(0, defender.hp - dmg);

      if (special && attacker.element === 'water') attacker.hp = Math.min(attacker.maxHp, attacker.hp + Math.ceil(dmg * 0.25));
      if (special && attacker.element === 'void') attacker.hp = Math.min(attacker.maxHp, attacker.hp + Math.ceil(dmg * 0.4));

      if (defender.hp === 0) {
        defender.down = true;
        if (Array.isArray(defender.team)) { /* no-op */ }
      }
      log.push({
        round, side: sideKey, actor: attacker.name, target: defender.name,
        action: move, dmg, note, special,
        hpA: active(A) ? active(A).hp : 0,
        hpB: active(B) ? active(B).hp : 0,
        aDown: !active(A), bDown: !active(B),
      });
    }

    while (round < 20 && active(A) && active(B)) {
      round++;
      energy.A = Math.min(8, energy.A + 2);
      energy.B = Math.min(8, energy.B + 2);

      // Burn ticks
      for (const team of [A, B]) {
        const c = active(team);
        if (c && c.burn > 0) {
          c.hp = Math.max(0, c.hp - c.burn);
          c.burn--;
          if (c.hp === 0) c.down = true;
        }
      }
      if (!active(A) || !active(B)) break;

      const a = active(A), b = active(B);
      const first = (a.spd + (rand() * 12 - 6)) >= (b.spd + (rand() * 12 - 6)) ? 'A' : 'B';
      const order = first === 'A' ? [['A', a, b], ['B', b, a]] : [['B', b, a], ['A', a, b]];
      for (const [sideKey, atk, def] of order) {
        if (!active(A) || !active(B)) break;
        const target = active(sideKey === 'A' ? B : A);
        if (!target) break;
        if (atk.hp < atk.maxHp * 0.28 && energy[sideKey] >= 2 && rand() > 0.45) {
          atk.guard = true;
          energy[sideKey] -= 1;
          log.push({ round, side: sideKey, actor: atk.name, target: atk.name, action: 'Guard', dmg: 0, note: 'brace for 50% reduction', hpA: active(A) ? active(A).hp : 0, hpB: active(B) ? active(B).hp : 0 });
        } else {
          const cost = (energy[sideKey] >= atk.mana) ? atk.mana : 1;
          energy[sideKey] -= cost;
          strike(atk, target, sideKey, sideKey === 'A' ? 'B' : 'A');
        }
      }
    }

    const hpPct = (team) => team.reduce((sum, c) => sum + c.hp / c.maxHp, 0);
    const scoreA = hpPct(A), scoreB = hpPct(B);
    const winnerSide = scoreA === scoreB ? (A[0].atk + A[0].spd >= B[0].atk + B[0].spd ? 'A' : 'B') : (scoreA > scoreB ? 'A' : 'B');
    const winnerTeam = winnerSide === 'A' ? A : B;
    const loserTeam = winnerSide === 'A' ? B : A;
    const challengeHash = hashSeedSync(seedString + '|' + winnerSide + '|' + log.length);

    return {
      engine: 'satforge-tactical-v2',
      seedString,
      challengeHash,
      rounds: round,
      deckA: A.map((c) => ({ id: c.id, name: c.name, element: c.element, rarity: c.rarity, hp: c.hp, maxHp: c.maxHp })),
      deckB: B.map((c) => ({ id: c.id, name: c.name, element: c.element, rarity: c.rarity, hp: c.hp, maxHp: c.maxHp })),
      winnerSide,
      winnerCardId: winnerTeam[0].id,
      winnerName: winnerTeam[0].name,
      winnerOwner: winnerTeam[0].owner,
      loserName: loserTeam[0].name,
      stakeSats: Number(stakeSats) || 0,
      prizeSats: (Number(stakeSats) || 0) * 2,
      payoutLn: payoutLn || '',
      payoutUri: (Number(stakeSats) || 0) > 0 && payoutLn ? `lightning:${payoutLn}` : null,
      log,
    };
  }

  return { battle, hashSeedSync, makeRng, elemMultiplier, BEATS, ELEMENT_MOVE, RARITY_BONUS };
});
