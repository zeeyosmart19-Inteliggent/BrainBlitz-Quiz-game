// Shared by the landing page, the host screen and the phones: the game modes and the fish drawings.
(() => {
  // id, name, icon, unit and a mascot skin for its tile. a/b are the tile's gradient (kept dark enough for white text).
  const MODES = [
    {id: 'classic', name: 'Classic', icon: '🎯', unit: 'points', skin: 'champion', a: '#6D28D9', b: '#C026D3', live: true,
     blurb: 'Everyone answers the same question. Fast and correct climbs the leaderboard.', how: 'Answer fast for more points.'},
    {id: 'blitz_racer', name: 'Blitz Racer', icon: '🏎️', unit: 'points', skin: 'zorp', a: '#0E7490', b: '#2563EB', live: true,
     blurb: 'Every right answer boosts your car down the track. First over the line wins.', how: 'Right answers push your car forward.'},
    {id: 'crypto_crunch', name: 'Crypto Crunch', icon: '🪙', unit: 'crypto', skin: 'botty', a: '#022C10', b: '#0B6B2B',
     blurb: 'Jack into the mainframe. Choose a hacker password, crack chests for crypto, and breach rivals to steal theirs.',
     how: 'Pick 1 of 5 generated passwords. Right answers open 3 chests. Find a Hack chest, pick a target and crack their password!'},
    {id: 'fishy_blob', name: 'Fishy Blob', icon: '🎣', unit: 'lbs', skin: 'octopus', a: '#0369A1', b: '#4338CA',
     blurb: 'Answer to cast your line. Catch rare fish, from minnows to a Megalodon. Heaviest haul wins.',
     how: 'Right answers let you fish. Deeper water means rarer fish and more junk. Fast answers are luckier.'},
    {id: 'gold_rush', name: 'Gold Rush', icon: '🏴‍☠️', unit: 'gold', skin: 'pirate', a: '#B45309', b: '#B91C1C',
     blurb: 'Open chests for gold… or steal it, swap piles with a rival, or lose it to bandits.',
     how: 'Right answers open 3 chests. Anything can be inside!'},
    {id: 'tower_defense', name: 'Tower Defense', icon: '🏰', unit: 'defense', skin: 'knight', a: '#166534', b: '#0F766E',
     blurb: 'Earn towers with correct answers. A bigger wave comes after every question.',
     how: 'Right answers build towers. Each wave needs more power than the last or you lose a heart.'},
    {id: 'cafe_rush', name: 'Cafe Rush', icon: '☕', unit: '$', skin: 'donut', a: '#9D174D', b: '#C2410C',
     blurb: 'Serve a customer with every right answer, then upgrade your cafe to earn even more.',
     how: 'Each right answer serves a customer. Pick upgrades so every customer pays more.'},
    {id: 'boss_brawl', name: 'Boss Brawl', icon: '🐲', unit: 'damage', skin: 'dragon', a: '#7F1D1D', b: '#6D28D9',
     blurb: 'The whole class fights one giant boss. Every right answer hits it. Beat it together!',
     how: 'Right answers hurt the boss. Choose a finishing move for bonus damage. Defeat it before the questions run out.'},
    {id: 'last_blob', name: 'Last Blob Standing', icon: '🫧', unit: 'pts', skin: 'ghost', a: '#1D4ED8', b: '#7E22CE',
     blurb: 'Three hearts each. Every mistake pops one. Can you outlast the whole class?',
     how: 'Wrong or missed answers cost a heart. Right answers earn power-ups: heal, shield, double.'},
    {id: 'team_battle', name: 'Team Battle', icon: '⚔️', unit: 'pts', skin: 'rookie', a: '#BE123C', b: '#1D4ED8',
     blurb: 'Red versus Blue. Everyone’s points go to the team, and rallies help your teammates.',
     how: 'You’re put on a team. Right answers score for you and your team. Use Rally to boost teammates.'},
  ];
  const BY_ID = Object.fromEntries(MODES.map(m => [m.id, m]));

  const RARITY = {
    common: {label: 'Common', c: '#94A3B8'}, uncommon: {label: 'Uncommon', c: '#4ADE80'},
    rare: {label: 'Rare', c: '#38BDF8'}, epic: {label: 'Epic', c: '#C084FC'},
    legendary: {label: 'Legendary', c: '#FBBF24'}, mythic: {label: 'Mythic', c: '#FB7185'},
  };

  // ---- fish, drawn with plain shapes: 24 species from 9 body plans ----
  const mix = (hex, to, t) => {
    const n = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    const [a, b] = [n(hex), n(to)];
    return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('');
  };
  const eye = (x, y, r = 5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${x + 1}" cy="${y}" r="${r * .5}" fill="#0F172A"/>`;

  const BODIES = {
    fish: c => `<path d="M22 40 L4 22 Q10 40 4 58Z" fill="${mix(c, '#000000', .2)}"/>
      <path d="M45 20 Q58 6 72 20Z" fill="${mix(c, '#000000', .2)}"/>
      <ellipse cx="62" cy="40" rx="42" ry="23" fill="${c}"/>
      <path d="M26 44 Q62 66 98 44 Q62 56 26 44Z" fill="${mix(c, '#ffffff', .55)}"/>
      <path d="M48 20 Q44 40 48 60M60 18 Q56 40 60 62" stroke="${mix(c, '#000000', .25)}" stroke-width="3" fill="none" opacity=".5"/>
      ${eye(88, 34)}<path d="M96 46 Q90 50 84 47" stroke="#0F172A" stroke-width="2" fill="none" stroke-linecap="round"/>`,
    puffer: c => `<g fill="${mix(c, '#000000', .25)}">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => {
        const a = i / 10 * Math.PI * 2, x = 60 + Math.cos(a) * 30, y = 40 + Math.sin(a) * 30;
        return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"/>`; }).join('')}</g>
      <path d="M26 40 L8 28 L8 52Z" fill="${mix(c, '#000000', .2)}"/>
      <circle cx="60" cy="40" r="28" fill="${c}"/><ellipse cx="60" cy="52" rx="20" ry="10" fill="${mix(c, '#ffffff', .6)}"/>
      ${eye(74, 33, 6)}<ellipse cx="82" cy="46" rx="4" ry="3" fill="#0F172A"/>`,
    jelly: c => `<path d="M24 44 Q24 8 60 8 Q96 8 96 44Z" fill="${c}" opacity=".95"/>
      <path d="M32 30 Q60 18 88 30" stroke="#fff" stroke-width="3" fill="none" opacity=".5"/>
      ${[30, 42, 54, 66, 78, 90].map((x, i) => `<path d="M${x} 44 q${i % 2 ? 8 : -8} 12 0 22 t0 22" stroke="${mix(c, '#ffffff', .25)}" stroke-width="4" fill="none" stroke-linecap="round"/>`).join('')}
      ${eye(48, 30, 4)}${eye(72, 30, 4)}`,
    eel: c => `<path d="M10 62 Q30 20 52 48 T98 28" stroke="${mix(c, '#000000', .25)}" stroke-width="22" fill="none" stroke-linecap="round"/>
      <path d="M10 62 Q30 20 52 48 T98 28" stroke="${c}" stroke-width="16" fill="none" stroke-linecap="round"/>
      <path d="M14 60 Q32 28 52 52 T96 32" stroke="${mix(c, '#ffffff', .45)}" stroke-width="4" fill="none" stroke-linecap="round" stroke-dasharray="2 9"/>
      <circle cx="102" cy="26" r="12" fill="${c}"/>${eye(104, 23, 4)}<path d="M108 32 q4 1 8 -2" stroke="#0F172A" stroke-width="2" fill="none"/>`,
    ray: c => `<path d="M60 12 Q112 36 60 62 Q8 36 60 12Z" fill="${c}"/>
      <path d="M60 60 Q60 72 62 78" stroke="${mix(c, '#000000', .3)}" stroke-width="4" fill="none" stroke-linecap="round"/>
      <path d="M60 22 Q90 38 60 52 Q30 38 60 22Z" fill="${mix(c, '#ffffff', .35)}" opacity=".6"/>
      ${eye(48, 34, 4)}${eye(72, 34, 4)}<path d="M52 46 Q60 50 68 46" stroke="#0F172A" stroke-width="2" fill="none"/>`,
    angler: c => `<path d="M70 16 Q92 4 100 18" stroke="${mix(c, '#000000', .2)}" stroke-width="3" fill="none"/>
      <circle cx="100" cy="20" r="6" fill="#FDE047"/><circle cx="100" cy="20" r="11" fill="#FDE047" opacity=".3"/>
      <path d="M26 44 L6 26 Q12 44 6 62Z" fill="${mix(c, '#000000', .2)}"/>
      <ellipse cx="62" cy="44" rx="38" ry="26" fill="${c}"/>
      <path d="M72 50 q10 12 28 4 l-4 -8 -6 6 -6 -8 -6 8 -6 -6Z" fill="#fff"/>
      ${eye(80, 34, 6)}`,
    shark: c => `<path d="M24 44 L4 22 Q12 44 6 66Z" fill="${mix(c, '#000000', .2)}"/>
      <path d="M52 22 L66 2 L78 24Z" fill="${mix(c, '#000000', .15)}"/>
      <path d="M12 44 Q50 14 108 38 Q112 44 108 48 Q50 74 12 44Z" fill="${c}"/>
      <path d="M30 50 Q70 70 106 48 Q70 58 30 50Z" fill="${mix(c, '#ffffff', .7)}"/>
      <path d="M84 48 l3 6 3 -6 3 6 3 -6 3 6" stroke="#fff" stroke-width="2.5" fill="none"/>
      ${eye(88, 38, 4)}<path d="M66 40 q4 6 0 12" stroke="${mix(c, '#000000', .3)}" stroke-width="2" fill="none"/>`,
    octo: c => `${[0, 1, 2, 3, 4, 5].map(i => `<path d="M${30 + i * 12} 54 q${i % 2 ? 10 : -10} 14 0 24 t${i < 3 ? -4 : 4} 12" stroke="${mix(c, '#000000', .15)}" stroke-width="8" fill="none" stroke-linecap="round"/>`).join('')}
      <ellipse cx="60" cy="34" rx="34" ry="30" fill="${c}"/>
      <ellipse cx="50" cy="20" rx="12" ry="6" fill="#fff" opacity=".25"/>
      ${eye(46, 36, 7)}${eye(74, 36, 7)}<path d="M52 52 Q60 58 68 52" stroke="#0F172A" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
    whale: c => `<path d="M24 46 Q6 40 4 18 Q18 28 30 34Z" fill="${mix(c, '#000000', .2)}"/><path d="M24 46 Q6 52 4 74 Q18 64 30 58Z" fill="${mix(c, '#000000', .2)}"/>
      <path d="M14 48 Q16 12 66 12 Q112 14 112 48 Q112 70 70 70 Q20 70 14 48Z" fill="${c}"/>
      <path d="M26 56 Q66 78 112 52 Q70 66 26 56Z" fill="${mix(c, '#ffffff', .65)}"/>
      <path d="M84 8 q-4 -10 0 -16M84 8 q8 -8 14 -4M84 8 q-10 -6 -16 -2" stroke="#7DD3FC" stroke-width="3" fill="none" stroke-linecap="round" opacity=".8"/>
      ${eye(92, 36, 5)}<path d="M98 50 Q88 56 78 52" stroke="#0F172A" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  };

  // size = pixel height. Rarer fish glow brighter; mythic ones sparkle.
  function fishSVG(fish, size = 120) {
    const r = RARITY[fish.rarity] || RARITY.common, draw = BODIES[fish.kind] || BODIES.fish;
    const glow = {common: 0, uncommon: 2, rare: 4, epic: 7, legendary: 10, mythic: 14}[fish.rarity] || 0;
    const spark = fish.rarity === 'mythic' || fish.rarity === 'legendary'
      ? [[10, 12], [112, 14], [100, 70], [16, 68]].map(([x, y], i) => `<path class="spk" style="animation-delay:${i * .35}s" d="M${x} ${y - 6} l2 4 4 2 -4 2 -2 4 -2 -4 -4 -2 4 -2Z" fill="${r.c}"/>`).join('') : '';
    return `<svg viewBox="-4 -14 128 108" height="${size}" role="img" aria-label="${fish.name}, ${r.label}" style="overflow:visible;filter:drop-shadow(0 0 ${glow}px ${r.c})">${draw(fish.colour)}${spark}</svg>`;
  }

  window.MODE_INFO = MODES;
  window.MODE_BY_ID = BY_ID;
  window.MODE_RARITY = RARITY;
  window.fishSVG = fishSVG;
  window.modeUnit = id => (BY_ID[id] || {}).unit || 'points';
})();
