// Tower Defense: build and upgrade towers, then fight a wave of goblins, wolves and ogres. Tap the field to call lightning.
(() => {
  const A = window.Arcade, S = A.scenes;
  S.tower_defense = A => {
    const g = A.g, {el, rand, clamp} = A, COL = {archer: '#65A30D', frost: '#38BDF8', cannon: '#64748B', mage: '#A855F7'};
    const PATH = [[-.06, .2], [.75, .2], [.75, .5], [.2, .5], [.2, .8], [.88, .8]];
    const SLOTS = [[.2, .33], [.45, .33], [.6, .33], [.9, .35], [.9, .64], [.6, .65], [.4, .65], [.08, .65], [.08, .33], [.42, .07]];
    const KINDS = {goblin: {sprite: 'goblin', hp: 1, v: 1, h: 8.5}, wolf: {sprite: 'wolf', hp: .55, v: 1.65, h: 7.5}, ogre: {sprite: 'troll', hp: 3.4, v: .62, h: 12.5}};
    let R, u, pts, len, grid = {}, data = null, coins = 0, builds = [], sel = 'archer', mob = [], shots = [], towers = {}, phase = 'idle', spawned = 0, spawnT = 0, leaked = 0, bolt = 0, castleHit = 0, fx = [], trees = [], lastBuilt = null;
    const resize = () => { R = {x: 0, y: 128, w: A.W, h: Math.max(240, A.H - 128 - 175)}; u = Math.min(R.w, R.h) / 100;
      pts = PATH.map(([x, y]) => [R.x + x * R.w, R.y + y * R.h]); len = []; let s = 0; pts.forEach((p, i) => { if (i) s += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); len.push(s); });
      trees = Array.from({length: 26}, (_, i) => [((i * 61) % 97) / 97, ((i * 37) % 89) / 89, .7 + (i % 5) * .12]); };
    const slotAt = i => [R.x + SLOTS[i][0] * R.w, R.y + SLOTS[i][1] * R.h];
    const along = d => { let i = 1; while (i < len.length - 1 && d > len[i]) i++; const k = clamp((d - len[i - 1]) / (len[i] - len[i - 1]), 0, 1); return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k]; };
    const price = (k, l) => data.towers[k].cost * Math.max(l, 1);
    const stat = (k, l) => { const t = data.towers[k]; return {...t, dmg: t.dmg * (1 + .55 * (l - 1)), range: t.range * (1 + .08 * (l - 1)), rate: t.rate * (1 - .08 * (l - 1))}; };
    const typeAt = n => { const w = data.wave, r = Math.random(); return w >= 3 && r < .18 ? 'ogre' : w >= 2 && r < .42 ? 'wolf' : 'goblin'; };
    function icon(k){ const c = document.createElement('canvas'); c.width = c.height = 88; const x = c.getContext('2d'); drawTower(x, k, 44, 60, 30, 1, 0, 0); return c; }
    function drawTower(c, k, x, y, s, lvl, aim, kick){
      c.save(); c.translate(x, y); c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(0, s * .35, s * .9, s * .3, 0, 0, 7); c.fill();
      c.strokeStyle = '#1B1033'; c.lineWidth = Math.max(2, s * .09); c.lineJoin = 'round';
      c.fillStyle = '#94A3B8'; c.beginPath(); c.roundRect(-s * .7, -s * .15, s * 1.4, s * .55, s * .12); c.fill(); c.stroke();
      c.fillStyle = '#CBD5E1'; for (let i = 0; i < 3; i++) c.fillRect(-s * .55 + i * s * .38, -s * .02, s * .26, s * .12);
      c.fillStyle = '#A16207'; c.beginPath(); c.roundRect(-s * .5, -s * .85, s, s * .75, s * .1); c.fill(); c.stroke();
      c.fillStyle = COL[k]; c.beginPath(); c.moveTo(-s * .62, -s * .85); c.lineTo(0, -s * (1.45 + (lvl - 1) * .12)); c.lineTo(s * .62, -s * .85); c.closePath(); c.fill(); c.stroke();
      c.save(); c.translate(0, -s * .55); c.rotate(aim); c.translate(-kick, 0);
      if (k === 'archer'){ c.strokeStyle = '#7C2D12'; c.lineWidth = s * .1; c.beginPath(); c.arc(s * .2, 0, s * .38, -1.2, 1.2); c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(s * .2 + Math.cos(-1.2) * s * .38, Math.sin(-1.2) * s * .38); c.lineTo(s * .2 + Math.cos(1.2) * s * .38, Math.sin(1.2) * s * .38); c.stroke(); }
      else if (k === 'cannon'){ c.fillStyle = '#1F2937'; c.beginPath(); c.roundRect(-s * .1, -s * .16, s * .85, s * .32, s * .08); c.fill(); c.stroke(); }
      else if (k === 'frost'){ c.fillStyle = '#BAE6FD'; c.beginPath(); c.moveTo(s * .3, -s * .4); c.lineTo(s * .55, 0); c.lineTo(s * .3, s * .4); c.lineTo(s * .05, 0); c.fill(); c.stroke(); }
      else { c.fillStyle = '#E9D5FF'; c.shadowColor = '#A855F7'; c.shadowBlur = s * .6; c.beginPath(); c.arc(s * .3, 0, s * .25, 0, 7); c.fill(); c.shadowBlur = 0; c.stroke(); }
      c.restore(); c.fillStyle = '#FDE047'; c.strokeStyle = '#1B1033'; c.lineWidth = 1.5; for (let i = 0; i < lvl; i++){ c.beginPath(); c.arc((i - (lvl - 1) / 2) * s * .36, s * .22, s * .11, 0, 7); c.fill(); c.stroke(); } c.restore();
    }
    function picker(){
      A.ui.replaceChildren(); const row = el('div', 'ar-row');
      for (const k of Object.keys(data.towers)){ const b = el('button', 'ar-pick'); b.type = 'button'; b.setAttribute('aria-pressed', k === sel); b.append(icon(k), el('span', '', data.towers[k].name), el('small', '', `🪙 ${data.towers[k].cost}`)); b.addEventListener('click', () => { sel = k; A.sfx('tick'); picker(); }); row.append(b); }
      const go = el('button', 'ar-btn', `⚔️ Start wave ${data.wave}`); go.type = 'button'; go.addEventListener('click', run); A.ui.append(row, go); status();
    }
    const status = () => A.hint(phase === 'build' ? `🪙 ${coins} · tap a spot to build, tap again to upgrade` : '⚡ Tap the field to strike with lightning!');
    function run(){ A.ui.replaceChildren(); phase = 'wave'; spawned = 0; spawnT = 0; leaked = 0; mob = []; shots = []; towers = {}; bolt = 0; status(); A.sfx('whoosh'); A.say(`Wave ${data.wave}`, data.chief ? '👑 A chief approaches!' : `${data.count} raiders`, 1200); }
    function done(){ phase = 'idle'; A.hint(''); A.sfx(leaked ? 'bad' : 'perfect'); A.say(leaked ? `${leaked} got through!` : 'Wave cleared!', '', 1500); A.finish({builds, leaked}); }
    const near = (x, y) => { let b = -1, d = 50; SLOTS.forEach((_, i) => { const [sx, sy] = slotAt(i), dd = Math.hypot(sx - x, sy - y); if (dd < d){ d = dd; b = i; } }); return b; };
    return {
      resize,
      play(o){ data = o.data; grid = JSON.parse(JSON.stringify(data.grid)); coins = data.coins; builds = []; phase = 'build'; if (!data.towers[sel]) sel = 'archer'; picker(); },
      down(x, y){
        if (phase === 'wave'){ if (bolt > 0) return; bolt = 4; A.sfx('boom', 30); A.shake(10); fx.push({x, y, t: 0});
          for (const m of mob){ const [mx, my] = along(m.d); if (Math.hypot(mx - x, my - y) < u * 11){ m.hp -= data.hp * .9; m.stun = 1.2; A.emit(mx, my, 10, {color: ['#FDE047', '#fff'], speed: 240, glow: 1}); } } return; }
        if (phase !== 'build') return; const i = near(x, y); if (i < 0) return;
        const [k, l] = grid[i] || [sel, 0], p = price(k, l), [sx, sy] = slotAt(i);
        if (k !== sel && l) return A.float('Different tower', sx, sy - 40, '#fff', 20);
        if (l >= data.levels) return A.float('Max level', sx, sy - 40, '#fff', 20);
        if (p > coins){ A.sfx('miss'); A.shake(4); return A.float(`Need 🪙 ${p}`, sx, sy - 40, '#F87171', 22); }
        coins -= p; grid[i] = [k, l + 1]; builds.push([i, k]); lastBuilt = {i, t: 0}; A.sfx(l ? 'good' : 'pop', 15); A.emit(sx, sy, 18, {color: ['#FDE047', '#fff', COL[k]], speed: 230, glow: 1}); A.float(`-${p}`, sx, sy - 40, '#FDE047', 22); status();
      },
      frame(dt){
        const T = A.T; bolt = Math.max(0, bolt - dt); castleHit = Math.max(0, castleHit - dt);
        g.fillStyle = '#6DBB5C'; g.fillRect(0, 0, A.W, A.H); const gr = g.createLinearGradient(0, 0, 0, A.H); gr.addColorStop(0, 'rgba(255,255,255,.25)'); gr.addColorStop(1, 'rgba(0,40,0,.25)'); g.fillStyle = gr; g.fillRect(0, 0, A.W, A.H);
        g.fillStyle = 'rgba(0,60,10,.12)'; for (let i = 0; i < 50; i++) g.fillRect((i * 97) % A.W, (i * 53) % A.H, 8, 3);
        g.fillStyle = '#5BA3D9'; g.beginPath(); g.ellipse(A.W * .12, R.y + R.h * .9, u * 16, u * 5, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(A.W * .12 - u * 6 + Math.sin(T * 2) * 6, R.y + R.h * .9 - 2, u * 6, 3);
        g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#6B4F2A'; g.lineWidth = u * 11.5; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.stroke(); g.strokeStyle = '#C9A66B'; g.lineWidth = u * 8.6; g.stroke(); g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = u * 2; g.setLineDash([u * 2, u * 4]); g.stroke(); g.setLineDash([]);
        for (const [tx, ty, s] of trees){ const x = tx * A.W, y = R.y + ty * R.h; if (SLOTS.some((_, i) => Math.hypot(slotAt(i)[0] - x, slotAt(i)[1] - y) < u * 9) || pts.some((p, i) => i && distSeg(x, y, pts[i - 1], p) < u * 8)) continue; g.fillStyle = '#4B2E12'; g.fillRect(x - 3, y, 6, u * 2.5); g.fillStyle = '#2F8F46'; g.beginPath(); g.arc(x, y - u * .5, u * 3.4 * s, 0, 7); g.fill(); g.fillStyle = '#3FA85A'; g.beginPath(); g.arc(x - u, y - u * 1.4, u * 2 * s, 0, 7); g.fill(); }
        const [cx, cy] = pts[pts.length - 1]; g.save(); g.translate(cx + Math.sin(castleHit * 60) * castleHit * 20, cy - u * 1); g.fillStyle = '#94A3B8'; g.strokeStyle = '#1B1033'; g.lineWidth = 3; g.beginPath(); g.roundRect(-u * 6, -u * 7, u * 12, u * 9, 4); g.fill(); g.stroke(); for (const x of [-5, -1.6, 1.8]){ g.fillRect(u * x, -u * 9, u * 2.4, u * 2.2); g.strokeRect(u * x, -u * 9, u * 2.4, u * 2.2); } g.fillStyle = '#7C2D12'; g.beginPath(); g.roundRect(-u * 1.6, -u * 3, u * 3.2, u * 5, [u * 1.6, u * 1.6, 0, 0]); g.fill(); g.stroke(); g.fillStyle = '#EF4444'; g.fillRect(-1.5, -u * 14, 3, u * 6); g.beginPath(); g.moveTo(0, -u * 14); g.lineTo(u * 4, -u * 12.4 + Math.sin(T * 6) * 3); g.lineTo(0, -u * 10.8); g.fill(); g.restore();
        SLOTS.forEach((_, i) => { const [x, y] = slotAt(i), t = grid[i]; if (!t){ if (phase === 'build'){ g.strokeStyle = `rgba(255,255,255,${.55 + .3 * Math.sin(T * 4 + i)})`; g.setLineDash([7, 6]); g.lineWidth = 3; g.beginPath(); g.ellipse(x, y + u, u * 5, u * 2.6, 0, 0, 7); g.stroke(); g.setLineDash([]); } return; }
          const tw = towers[i], pop = lastBuilt?.i === i ? Math.min(1, (lastBuilt.t += dt) * 5) : 1; if (phase === 'build' && sel === t[0]){ g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, stat(t[0], t[1]).range * u, 0, 7); g.stroke(); }
          drawTower(g, t[0], x, y + u * 2, u * 4.6 * (.4 + .6 * pop + Math.sin(pop * 3.14) * .15), t[1], tw?.aim || 0, tw?.kick || 0); });
        if (phase === 'wave'){
          spawnT -= dt; if (spawned < data.count && spawnT <= 0){ const chief = data.chief && spawned === data.count - 1, k = chief ? 'ogre' : typeAt(spawned), c = KINDS[k], hp = data.hp * c.hp * (chief ? 2 : 1); mob.push({k, c, d: 0, hp, max: hp, slow: 0, stun: 0, chief, w: rand(0, 6)}); spawned++; spawnT = .75 + rand(0, .3); }
          for (const m of mob){ m.slow = Math.max(0, m.slow - dt); m.stun = Math.max(0, m.stun - dt); m.d += m.stun ? 0 : data.speed * u * m.c.v * (m.slow ? .5 : 1) * dt; if (m.d >= len[len.length - 1] && !m.dead){ m.dead = true; leaked++; castleHit = .4; A.sfx('bad', 60); A.shake(12); A.emit(cx, cy - u * 3, 18, {color: ['#F87171', '#FDE047'], speed: 280}); } }
          for (const key of Object.keys(grid)){ const i = +key, s = stat(...grid[i]), [x, y] = slotAt(i); const t = towers[i] ||= {cool: 0, aim: 0, kick: 0}; t.cool -= dt; t.kick *= .8;
            let tg = null; for (const m of mob){ if (m.dead) continue; const [mx, my] = along(m.d); if (Math.hypot(mx - x, my - y) <= s.range * u && (!tg || m.d > tg.d)) tg = m; }
            if (tg){ const [mx, my] = along(tg.d); t.aim = Math.atan2(my - y, mx - x); if (t.cool <= 0){ t.cool = s.rate; t.kick = u * .8; shots.push({x, y: y - u * 2, m: tg, s, k: grid[i][0]}); A.sfx('shoot'); } } }
          for (const b of shots){ if (b.m.dead){ b.gone = true; continue; } const [tx, ty] = along(b.m.d), a = Math.atan2(ty - b.y, tx - b.x), st = (b.k === 'cannon' ? 520 : 760) * dt;
            if (Math.hypot(tx - b.x, ty - b.y) < st + 8){ b.gone = true; const tg = b.s.splash ? mob.filter(q => !q.dead && Math.hypot(along(q.d)[0] - tx, along(q.d)[1] - ty) < b.s.splash * u) : [b.m]; for (const q of tg){ q.hp -= b.s.dmg; q.flash = .1; if (b.s.slow) q.slow = b.s.slow; } if (b.s.splash){ A.sfx('boom'); A.shake(4); } A.emit(tx, ty, b.s.splash ? 16 : 6, {color: [COL[b.k], '#fff'], speed: 170, size: 4}); } else { b.x += Math.cos(a) * st; b.y += Math.sin(a) * st; b.a = a; } }
          for (const m of mob) if (m.hp <= 0 && !m.dead){ m.dead = true; const [x, y] = along(m.d); A.sfx('pop'); A.emit(x, y, 16, {color: ['#FDE047', '#fff', '#84CC16'], speed: 260, glow: 1}); A.float(m.chief ? '👑 +' : '+', x, y - 24, '#FDE047', 22); }
          mob = mob.filter(m => !m.dead); shots = shots.filter(b => !b.gone); if (spawned >= data.count && !mob.length) done();
        }
        for (const m of [...mob].sort((a, b) => along(a.d)[1] - along(b.d)[1])){ const [x, y] = along(m.d), h = u * m.c.h, hop = Math.abs(Math.sin(T * (m.k === 'wolf' ? 14 : 9) + m.w)) * (m.k === 'ogre' ? 3 : 7); m.flash = Math.max(0, (m.flash || 0) - dt);
          g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(x, y + 2, h * .35, h * .1, 0, 0, 7); g.fill(); A.stand(m.c.sprite, x, y + h * .3 - hop, h, {flip: false, lean: Math.sin(T * 8 + m.w) * .06}); if (m.flash){ g.globalAlpha = .6; g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y - h * .3, h * .35, 0, 7); g.fill(); g.globalAlpha = 1; }
          g.fillStyle = '#1B1033'; g.fillRect(x - h * .38, y - h * .78, h * .76, 6); g.fillStyle = m.chief ? '#FACC15' : '#4ADE80'; g.fillRect(x - h * .36, y - h * .76, h * .72 * clamp(m.hp / m.max, 0, 1), 3); if (m.slow) A.label('❄', x, y - h * .95, 16, '#7DD3FC'); if (m.stun) A.label('⚡', x, y - h * .95, 18, '#FDE047'); if (m.chief) A.label('👑', x, y - h * 1.05, 20); }
        for (const b of shots){ g.save(); g.translate(b.x, b.y); g.rotate(b.a || 0); g.fillStyle = COL[b.k]; if (b.k === 'archer'){ g.fillStyle = '#7C2D12'; g.fillRect(-9, -1.5, 18, 3); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(9, -4); g.lineTo(14, 0); g.lineTo(9, 4); g.fill(); } else { g.shadowColor = COL[b.k]; g.shadowBlur = 10; g.beginPath(); g.arc(0, 0, b.k === 'cannon' ? 7 : 5, 0, 7); g.fill(); } g.restore(); }
        fx = fx.filter(f => (f.t += dt) < .5); for (const f of fx){ const k = f.t / .5; g.strokeStyle = `rgba(253,224,71,${1 - k})`; g.lineWidth = 6 * (1 - k) + 1; g.beginPath(); g.arc(f.x, f.y, u * 11 * k, 0, 7); g.stroke(); g.fillStyle = `rgba(255,255,255,${(1 - k) * .9})`; g.fillRect(f.x - 4, 0, 8, f.y); }
        if (phase === 'wave'){ g.fillStyle = 'rgba(11,18,32,.6)'; g.beginPath(); g.roundRect(A.W - 120, 106, 108, 12, 6); g.fill(); g.fillStyle = bolt ? '#94A3B8' : '#FDE047'; g.beginPath(); g.roundRect(A.W - 118, 108, 104 * (1 - bolt / 4), 8, 4); g.fill(); A.label('⚡', A.W - 132, 112, 18); }
      },
    };
    function distSeg(px, py, a, b){ const dx = b[0] - a[0], dy = b[1] - a[1], k = clamp(((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(px - (a[0] + dx * k), py - (a[1] + dy * k)); }
  };
})();
