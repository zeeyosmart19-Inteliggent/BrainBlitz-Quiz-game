// The mini-games of the other modes. Each scene draws its world all game long and, when the server offers a
// "play" step, runs a short round and reports what happened. Rules and prizes are the server's (backend/modes.py).
(() => {
  const A = window.Arcade, {el, rand, clamp, ease} = A, S = A.scenes;
  const grad = (y0, y1, stops) => { const f = A.g.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, c]) => f.addColorStop(o, c)); return f; };
  const emoji = (t, x, y, s, rot = 0) => { const g = A.g; g.save(); g.translate(x, y); g.rotate(rot); g.font = `${s}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, 0); g.restore(); };
  const shadow = (x, y, w) => { const g = A.g; g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(x, y, w, w * .22, 0, 0, 7); g.fill(); };
  // left/right steering from a finger, a mouse or the arrow keys
  const steer = (speed = 1.1) => { let x = .5; return {get x(){ return x; }, set(px){ x = clamp(px / A.W, .07, .93); }, step(dt){ if (A.keys.left) x -= dt * speed; if (A.keys.right) x += dt * speed; x = clamp(x, .07, .93); }}; };
  const hit = (ax, ay, aw, bx, by, bw) => Math.abs(ax - bx) < (aw + bw) / 2 && Math.abs(ay - by) < (aw + bw) / 2;

  /* ---------- Blitz Racer: grab the nitro cans on the road ---------- */
  S.blitz_racer = A => {
    const g = A.g, me = steer(1.2); let things = [], cans = 0, scroll = 0, play = false, spawn = 0, stun = 0, colour = '#A3E635';
    const road = () => { const w = Math.min(A.W * .9, 460); return [A.W / 2 - w / 2, w]; };
    const car = (x, y, w, c, lean = 0) => {
      g.save(); g.translate(x, y); g.rotate(lean); shadow(0, w * .55, w * .62);
      g.fillStyle = '#111'; for (const [dx, dy] of [[-.5, -.55], [.5, -.55], [-.5, .5], [.5, .5]]) g.fillRect(w * dx - w * .1, w * dy - w * .17, w * .2, w * .36);
      g.fillStyle = c; g.strokeStyle = '#1B1033'; g.lineWidth = 3; g.beginPath(); g.roundRect(-w * .42, -w * .85, w * .84, w * 1.7, w * .3); g.fill(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(-w * .08, -w * .8, w * .16, w * 1.6);
      g.fillStyle = '#1E293B'; g.beginPath(); g.roundRect(-w * .3, -w * .28, w * .6, w * .42, w * .12); g.fill();
      g.restore();
    };
    return {
      play(){ play = true; cans = 0; things = []; stun = 0; A.hint('Drag to steer. Grab the cans, dodge the cones!'); A.round(8, () => { play = false; A.say(`${cans} cans!`, 'Nitro boost'); A.finish({nitro: cans}); }); },
      move: (x, y, d) => d && (me.x = x), down: x => (me.x = x),
      frame(dt){
        const [rx, rw] = road(), speed = play && A.live() ? 520 : 260; me.step(dt); scroll = (scroll + speed * dt) % 80; stun = Math.max(0, stun - dt);
        g.fillStyle = grad(0, A.H, [[0, '#1E3A2F'], [1, '#14281F']]); g.fillRect(0, 0, A.W, A.H);
        g.fillStyle = '#2B3340'; g.fillRect(rx, 0, rw, A.H); g.fillStyle = '#FACC15'; g.fillRect(rx - 6, 0, 6, A.H); g.fillRect(rx + rw, 0, 6, A.H);
        g.fillStyle = 'rgba(255,255,255,.7)'; for (let l = 1; l < 3; l++) for (let y = -80 + scroll; y < A.H; y += 80) g.fillRect(rx + rw * l / 3 - 3, y, 6, 40);
        if (play && A.live()){
          spawn -= dt; if (spawn <= 0){ spawn = .4; things.push({x: rx + rw * (.12 + .76 * Math.random()), y: -30, can: Math.random() < .72}); }
          for (const t of things){ t.y += speed * dt; }
          const cx = clamp(me.x * A.W, rx + 28, rx + rw - 28), cy = A.H * .66;
          for (const t of things) if (!t.gone && hit(t.x, t.y, 34, cx, cy, 50)){ t.gone = true; if (t.can){ cans++; A.float(`+${cans}`, t.x, t.y, '#FACC15'); A.emit(t.x, t.y, 12, {color: ['#FACC15', '#fff'], speed: 220, glow: 1}); } else { stun = .5; cans = Math.max(0, cans - 1); A.shake(8); A.float('-1', t.x, t.y, '#F87171'); } }
          things = things.filter(t => !t.gone && t.y < A.H + 40);
        }
        for (const t of things){ if (t.can){ emoji('⛽', t.x, t.y, 38); } else { g.fillStyle = '#F97316'; g.beginPath(); g.moveTo(t.x, t.y - 22); g.lineTo(t.x + 17, t.y + 16); g.lineTo(t.x - 17, t.y + 16); g.fill(); g.fillStyle = '#fff'; g.fillRect(t.x - 10, t.y, 20, 6); } }
        const x = clamp(me.x * A.W, rx + 28, rx + rw - 28);
        car(x, A.H * .66, Math.min(A.W * .13, 58), colour, stun ? Math.sin(A.T * 40) * .15 : 0);
        if (play) A.label(`⛽ ${cans}`, A.W / 2, A.H * .32, 30, '#FACC15');
      },
    };
  };

  /* ---------- Tower Defense: build, then watch the goblins run the gauntlet ---------- */
  S.tower_defense = A => {
    const g = A.g, PATH = [[-.06, .2], [.75, .2], [.75, .5], [.2, .5], [.2, .8], [.9, .8]];
    const SLOTS = [[.2, .33], [.45, .33], [.6, .33], [.88, .35], [.88, .64], [.6, .65], [.4, .65], [.08, .65], [.08, .33], [.42, .07]];
    const COLOUR = {archer: '#65A30D', frost: '#38BDF8', cannon: '#475569', mage: '#A855F7'};
    let R, u, pts, len, grid = {}, data = null, coins = 0, builds = [], sel = 'archer', mob = [], shots = [], towers = {}, phase = 'idle', spawned = 0, spawnT = 0, leaked = 0, hearts = 3;
    const resize = () => { R = {x: 0, y: 128, w: A.W, h: Math.max(240, A.H - 128 - 175)}; u = Math.min(R.w, R.h) / 100;
      pts = PATH.map(([x, y]) => [R.x + x * R.w, R.y + y * R.h]); len = []; let s = 0; pts.forEach((p, i) => { if (i) s += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); len.push(s); }); };
    const slotAt = i => [R.x + SLOTS[i][0] * R.w, R.y + SLOTS[i][1] * R.h];
    const along = d => { let i = 1; while (i < len.length - 1 && d > len[i]) i++; const k = clamp((d - len[i - 1]) / (len[i] - len[i - 1]), 0, 1); return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k]; };
    const price = (kind, level) => data.towers[kind].cost * Math.max(level, 1);
    const stat = (kind, lvl) => { const t = data.towers[kind]; return {...t, dmg: t.dmg * (1 + .55 * (lvl - 1)), range: t.range * (1 + .08 * (lvl - 1))}; };
    function picker(){
      A.ui.replaceChildren();
      const row = el('div', 'ar-row');
      for (const k of Object.keys(data.towers)){
        const b = el('button', 'ar-pick'); b.type = 'button'; b.setAttribute('aria-pressed', k === sel);
        const c = document.createElement('canvas'); c.width = c.height = 88; const x = c.getContext('2d'); x.fillStyle = '#9CA3AF'; x.beginPath(); x.arc(44, 56, 30, 0, 7); x.fill(); x.fillStyle = COLOUR[k]; x.beginPath(); x.arc(44, 40, 26, 0, 7); x.fill(); x.strokeStyle = '#1B1033'; x.lineWidth = 4; x.stroke();
        b.append(c, el('span', '', data.towers[k].name), el('small', '', `🪙 ${data.towers[k].cost}`));
        b.addEventListener('click', () => { sel = k; picker(); });
        row.append(b);
      }
      const go = el('button', 'ar-btn', `Start wave ${data.wave}`); go.type = 'button'; go.addEventListener('click', run);
      A.ui.append(row, go); status();
    }
    const status = () => A.hint(phase === 'build' ? `🪙 ${coins} · tap a spot to build or upgrade (up to level ${data.levels})` : 'Hold the line!');
    function run(){ A.ui.replaceChildren(); phase = 'wave'; spawned = 0; spawnT = 0; leaked = 0; mob = []; shots = []; towers = {}; status(); A.say(`Wave ${data.wave}`, data.chief ? 'A chief is coming!' : '', 1100); }
    function finishWave(){
      phase = 'idle'; A.hint('');
      A.say(leaked ? `${leaked} got through!` : 'Wave cleared!', '', 1500);
      A.finish({builds, leaked});
    }
    return {
      resize,
      play(o){ data = o.data; grid = JSON.parse(JSON.stringify(data.grid)); coins = data.coins; hearts = data.hearts; builds = []; phase = 'build'; if (!data.towers[sel]) sel = 'archer'; picker(); },
      down(x, y){
        if (phase !== 'build') return;
        let best = -1, d = 48; SLOTS.forEach((_, i) => { const [sx, sy] = slotAt(i), dd = Math.hypot(sx - x, sy - y); if (dd < d){ d = dd; best = i; } });
        if (best < 0) return;
        const [kind, lvl] = grid[best] || [sel, 0], p = price(kind, lvl), [sx, sy] = slotAt(best);
        if (kind !== sel && lvl) return A.float('Different tower', sx, sy - 30, '#fff', 20);
        if (lvl >= data.levels) return A.float('Max level', sx, sy - 30, '#fff', 20);
        if (p > coins){ A.shake(4); return A.float(`Need 🪙 ${p}`, sx, sy - 30, '#F87171', 22); }
        coins -= p; grid[best] = [kind, lvl + 1]; builds.push([best, kind]); A.emit(sx, sy, 16, {color: ['#FDE047', '#fff'], speed: 200, glow: 1}); A.float(`-${p}`, sx, sy - 30, '#FDE047', 22); status();
      },
      frame(dt){
        const T = A.T; g.fillStyle = grad(0, A.H, [[0, '#7CC96B'], [1, '#4E9A4A']]); g.fillRect(0, 0, A.W, A.H);
        g.fillStyle = 'rgba(0,0,0,.05)'; for (let i = 0; i < 40; i++) g.fillRect((i * 97) % A.W, (i * 53) % A.H, 5, 3);
        g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#8A6A3F'; g.lineWidth = u * 11; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.stroke();
        g.strokeStyle = '#C9A66B'; g.lineWidth = u * 8.2; g.stroke();
        const [cx, cy] = pts[pts.length - 1]; emoji('🏰', cx, cy - u * 2, u * 15);
        SLOTS.forEach((_, i) => { const [x, y] = slotAt(i), t = grid[i]; g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.ellipse(x, y + u * 3, u * 6, u * 2.4, 0, 0, 7); g.fill();
          if (!t){ if (phase === 'build'){ g.strokeStyle = 'rgba(255,255,255,.8)'; g.setLineDash([6, 6]); g.lineWidth = 3; g.beginPath(); g.arc(x, y, u * 5, 0, 7); g.stroke(); g.setLineDash([]); } return; }
          const [k, l] = t, aim = towers[i]?.aim || 0; g.fillStyle = '#9CA3AF'; g.strokeStyle = '#1B1033'; g.lineWidth = 3; g.beginPath(); g.roundRect(x - u * 4.8, y - u * 1, u * 9.6, u * 4.6, 6); g.fill(); g.stroke();
          g.fillStyle = COLOUR[k]; g.beginPath(); g.arc(x, y - u * 2, u * 4.6, 0, 7); g.fill(); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y - u * 2); g.lineTo(x + Math.cos(aim) * u * 5.5, y - u * 2 + Math.sin(aim) * u * 5.5); g.stroke();
          g.fillStyle = '#FDE047'; for (let s = 0; s < l; s++){ g.beginPath(); g.arc(x - (l - 1) * 6 + s * 12, y + u * 2.6, 3.4, 0, 7); g.fill(); } });
        if (phase === 'wave'){
          spawnT -= dt; if (spawned < data.count && spawnT <= 0){ const chief = data.chief && spawned === data.count - 1; mob.push({d: 0, hp: data.hp * (chief ? 4 : 1), max: data.hp * (chief ? 4 : 1), chief, slow: 0, w: rand(0, 6)}); spawned++; spawnT = .85; }
          for (const m of mob){ m.slow = Math.max(0, m.slow - dt); m.d += data.speed * u * (m.slow ? .5 : 1) * dt * (m.chief ? .75 : 1); if (m.d >= len[len.length - 1]){ m.dead = m.leaked = true; leaked++; A.shake(8); A.emit(cx, cy, 14, {color: '#F87171', speed: 200}); } }
          for (const key of Object.keys(grid)){ const i = +key, [k, l] = grid[i], s = stat(k, l), [x, y] = slotAt(i); towers[i] ||= {cool: 0, aim: 0}; const t = towers[i]; t.cool -= dt;
            let target = null; for (const m of mob){ if (m.dead) continue; const [mx, my] = along(m.d); if (Math.hypot(mx - x, my - y) <= s.range * u && (!target || m.d > target.d)) target = m; }
            if (target){ const [mx, my] = along(target.d); t.aim = Math.atan2(my - y + u * 2, mx - x); if (t.cool <= 0){ t.cool = s.rate; shots.push({x, y: y - u * 2, m: target, s, k}); } } }
          for (const b of shots){ if (b.m.dead){ b.gone = true; continue; } const [tx, ty] = along(b.m.d), a = Math.atan2(ty - b.y, tx - b.x), step = 700 * dt;
            if (Math.hypot(tx - b.x, ty - b.y) < step + 8){ b.gone = true; const targets = b.s.splash ? mob.filter(q => !q.dead && Math.hypot(along(q.d)[0] - tx, along(q.d)[1] - ty) < b.s.splash * u) : [b.m];
              for (const q of targets){ q.hp -= b.s.dmg; if (b.s.slow) q.slow = b.s.slow; } A.emit(tx, ty, b.s.splash ? 14 : 5, {color: [COLOUR[b.k], '#fff'], speed: 150, size: 4}); } else { b.x += Math.cos(a) * step; b.y += Math.sin(a) * step; } }
          for (const m of mob) if (m.hp <= 0 && !m.dead){ m.dead = true; const [x, y] = along(m.d); A.emit(x, y, 14, {color: ['#FDE047', '#fff', '#84CC16'], speed: 240, glow: 1}); A.float('+', x, y - 20, '#FDE047', 22); }
          mob = mob.filter(m => !m.dead); shots = shots.filter(b => !b.gone);
          if (spawned >= data.count && !mob.length) finishWave();
        }
        for (const m of mob){ const [x, y] = along(m.d), h = u * (m.chief ? 13 : 8.5), hop = Math.abs(Math.sin(T * 9 + m.w)) * 6; A.stand('goblin', x, y + h * .5 - hop, h, {flip: false}); g.fillStyle = '#1B1033'; g.fillRect(x - h * .35, y - h * .55, h * .7, 5); g.fillStyle = '#4ADE80'; g.fillRect(x - h * .35, y - h * .55, h * .7 * clamp(m.hp / m.max, 0, 1), 5); if (m.slow) emoji('❄️', x, y - h * .8, 16); }
        for (const b of shots){ g.fillStyle = COLOUR[b.k]; g.beginPath(); g.arc(b.x, b.y, 5, 0, 7); g.fill(); }
      },
    };
  };

  /* ---------- Cafe Rush: serve the right dish before they lose patience ---------- */
  S.cafe_rush = A => {
    const g = A.g, DISH = ['☕', '🥐', '🍩', '🍰', '🥪', '🍕', '🍜', '🧁'], FACES = ['penguin', 'ghost', 'donut', 'knight', 'pirate', 'slime', 'goblin', 'botty'];
    let queue = [], data = null, served = 0, fast = 0, buy = null, play = false, spawned = 0, spawnT = 0, line = 0;
    const dishRow = () => { const row = el('div', 'ar-row'); for (let i = 0; i < data.dishes && i < DISH.length; i++){ const b = el('button', 'ar-pick ar-dish', DISH[i]); b.type = 'button'; b.setAttribute('aria-label', `Serve ${DISH[i]}`); b.addEventListener('click', () => serve(i, b)); row.append(b); } return row; };
    function serve(i, b){
      const c = queue.find(q => q.want === i && !q.done);
      if (!c){ b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); A.shake(3); return; }
      c.done = true; c.happy = 1; served++; const quick = c.wait < 2.6; if (quick) fast++;
      A.float(quick ? 'Fast! 💨' : 'Yum!', c.x, c.y - 120, '#FDE047', 24); A.emit(c.x, c.y - 80, 14, {color: ['#FDE047', '#F9A8D4', '#fff'], speed: 220, glow: 1});
    }
    function open(){ A.ui.replaceChildren(dishRow()); A.hint('Tap the dish each customer wants!'); play = true; queue = []; served = fast = spawned = 0; spawnT = 0;
      A.round(data.secs, () => { play = false; A.say(`${served} served!`, fast ? `${fast} lightning fast` : ''); A.finish({served, fast, buy}); }); }
    const slotX = i => A.W * (.2 + .3 * i);
    return {
      play(o){
        data = o.data; buy = null; const card = el('div', 'ar-card'); card.append(el('h2', '', 'Open for business!'));
        const cash = el('p', '', `💵 $${data.cash} · each dish earns $${data.dish}, ${data.customers} customers today`); card.append(cash);
        if (data.shop.length){ const row = el('div', 'ar-row wrap'); for (const it of data.shop){ const b = el('button', 'ar-pick'); b.type = 'button'; b.setAttribute('aria-pressed', 'false'); b.disabled = it.cost > data.cash; b.append(el('span', '', it.name), el('small', '', `${it.sub} · $${it.cost}`));
          b.addEventListener('click', () => { buy = buy === it.id ? null : it.id; row.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b && buy ? 'true' : 'false')); }); row.append(b); } card.append(row); }
        const go = el('button', 'ar-btn', 'Open the doors!'); go.type = 'button'; go.addEventListener('click', open); card.append(go); A.ui.append(card); A.hint('');
      },
      frame(dt){
        const T = A.T; g.fillStyle = grad(0, A.H, [[0, '#F7E3C4'], [.55, '#E7C79A'], [.56, '#8B5A33'], [1, '#5E3A1E']]); g.fillRect(0, 0, A.W, A.H);
        g.fillStyle = '#C0884A'; for (let x = 20; x < A.W; x += 120) g.fillRect(x, A.H * .12, 70, 54); emoji('🪴', A.W * .9, A.H * .26, 46); emoji('🖼️', A.W * .5, A.H * .14, 50);
        if (play && A.live()){
          spawnT -= dt; if (spawned < data.customers && spawnT <= 0 && queue.filter(q => !q.done).length < 3){ const free = [0, 1, 2].find(i => !queue.some(q => !q.done && q.slot === i)); queue.push({slot: free, want: Math.floor(Math.random() * Math.min(data.dishes, DISH.length)), face: FACES[spawned % FACES.length], wait: 0, x: slotX(free), y: A.H * .5}); spawned++; spawnT = data.secs / (data.customers + 1); }
          for (const c of queue) if (!c.done){ c.wait += dt; if (c.wait > 6){ c.done = true; c.angry = 1; A.float('😠', c.x, c.y - 120, '#fff', 30); } }
        }
        for (const c of queue){ if (c.done){ c.leave = (c.leave || 0) + dt; } const x = c.x + (c.leave ? c.leave * 260 * (c.happy ? 1 : -1) : 0); if (c.leave > 1.4) continue;
          const bounce = c.done ? 0 : Math.abs(Math.sin(T * 5 + c.slot)) * 4; A.stand(c.face, x, c.y + 80 - bounce, A.H * .2, {alpha: c.leave ? 1 - c.leave / 1.4 : 1});
          if (!c.done){ const px = c.x, py = c.y - A.H * .06; g.fillStyle = '#fff'; g.strokeStyle = '#1B1033'; g.lineWidth = 3; g.beginPath(); g.roundRect(px - 34, py - 76, 68, 62, 16); g.fill(); g.stroke(); emoji(DISH[c.want], px, py - 44, 38);
            g.fillStyle = '#1B1033'; g.fillRect(px - 30, py - 10, 60, 6); g.fillStyle = c.wait > 4 ? '#EF4444' : '#4ADE80'; g.fillRect(px - 30, py - 10, 60 * (1 - c.wait / 6), 6); } }
        queue = queue.filter(c => !(c.leave > 1.4));
        g.fillStyle = grad(A.H * .6, A.H * .7, [[0, '#B87333'], [1, '#7A4A22']]); g.fillRect(0, A.H * .6, A.W, A.H * .1); g.fillStyle = '#E9C99B'; g.fillRect(0, A.H * .6, A.W, 8);
        for (let i = 0; i < 3; i++) emoji(DISH[(i * 3) % DISH.length], A.W * (.22 + i * .28), A.H * .6 - 6, 30);
        if (play) A.label(`✅ ${served}`, A.W / 2, A.H * .3, 30, '#fff');
      },
    };
  };

  /* ---------- Boss Brawl: dodge the fireballs, your blaster fires by itself ---------- */
  S.boss_brawl = A => {
    const g = A.g, me = steer(1.2); let play = false, hits = 0, bolts = [], balls = [], cool = 0, bossT = 0, fireT = 1, stun = 0, hp = 1, max = 1, flash = 0;
    return {
      play(o){ hp = o.data.hp; max = o.data.max; play = true; hits = 0; bolts = []; balls = []; stun = 0; A.hint('Drag to dodge. You fire by yourself!'); A.round(12, () => { play = false; A.say(`${hits} hits!`); A.finish({hits}); }); },
      move: (x, y, d) => d && (me.x = x), down: x => (me.x = x),
      frame(dt){
        const T = A.T; me.step(dt); g.fillStyle = grad(0, A.H, [[0, '#0A0A0A'], [.6, '#3B0D0D'], [1, '#7C2D12']]); g.fillRect(0, 0, A.W, A.H);
        const lava = A.H * .88; g.fillStyle = grad(lava, A.H, [[0, '#F97316'], [1, '#DC2626']]); g.fillRect(0, lava, A.W, A.H - lava); g.fillStyle = 'rgba(255,200,80,.5)'; for (let x = 0; x < A.W; x += 60) g.fillRect(x + Math.sin(T * 2 + x) * 8, lava + 6, 34, 3);
        bossT += dt; const bx = A.W / 2 + Math.sin(bossT * .9) * A.W * .28, bh = Math.min(A.H * .3, A.W * .55), by = A.H * .08 + bh + Math.sin(bossT * 2) * 8;
        const px = me.x * A.W, py = A.H * .8, ph = Math.min(A.H * .14, 90);
        if (play && A.live()){
          if (!stun){ cool -= dt; if (cool <= 0){ cool = .33; bolts.push({x: px, y: py - ph}); } } else stun -= dt;
          fireT -= dt; if (fireT <= 0){ fireT = .75; balls.push({x: bx + rand(-bh * .2, bh * .2), y: by - bh * .3, vx: (px - bx) * rand(0, .3) / 1.4, vy: 330 + rand(0, 120)}); }
          for (const b of bolts){ b.y -= 760 * dt; if (Math.abs(b.x - bx) < bh * .42 && Math.abs(b.y - (by - bh * .45)) < bh * .45){ b.gone = true; hits++; hp = Math.max(0, hp - 1); flash = .12; A.emit(b.x, b.y, 4, {color: ['#FDE047', '#fff'], speed: 160, size: 4}); } else if (b.y < 0) b.gone = true; }
          for (const f of balls){ f.x += f.vx * dt; f.y += f.vy * dt; if (hit(f.x, f.y, 30, px, py - ph * .5, ph * .6)){ f.gone = true; stun = 1; A.shake(10); A.emit(px, py - ph / 2, 16, {color: ['#F97316', '#FDE047'], speed: 260}); A.float('Ouch!', px, py - ph, '#F87171', 26); } else if (f.y > A.H) f.gone = true; }
          bolts = bolts.filter(b => !b.gone); balls = balls.filter(f => !f.gone);
        }
        flash = Math.max(0, flash - dt); g.globalAlpha = 1 - flash * 3; A.stand('dragon', bx, by, bh); g.globalAlpha = 1;
        g.fillStyle = '#1B1033'; g.fillRect(A.W * .15 - 3, 157, A.W * .7 + 6, 20); g.fillStyle = '#EF4444'; g.fillRect(A.W * .15, 160, A.W * .7 * clamp(hp / max, 0, 1), 14);
        g.fillStyle = '#FDE047'; for (const b of bolts){ g.fillRect(b.x - 3, b.y - 12, 6, 20); }
        for (const f of balls){ const r = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, 26); r.addColorStop(0, '#FEF08A'); r.addColorStop(.4, '#F97316'); r.addColorStop(1, 'rgba(220,38,38,0)'); g.fillStyle = r; g.beginPath(); g.arc(f.x, f.y, 26, 0, 7); g.fill(); }
        shadow(px, py, ph * .4); A.stand(A.me.avatar, px, py, ph, {alpha: stun ? .5 + .5 * Math.sin(T * 40) : 1});
        if (play) A.label(`💥 ${hits}`, A.W / 2, A.H * .5, 34, '#FDE047');
      },
    };
  };

  /* ---------- Last Blob Standing: dodge the meteors, catch the stars ---------- */
  S.last_blob = A => {
    const g = A.g, me = steer(1.25); let play = false, stars = 0, things = [], spawn = 0, stun = 0, power = false, powerKind = 'heart', powerAt = 0, bg = Array.from({length: 40}, () => [Math.random(), Math.random(), Math.random()]);
    return {
      play(o){ play = true; stars = 0; things = []; stun = 0; power = false; powerKind = o.data.power; powerAt = rand(3, 8); A.hint('Drag to dodge the meteors. Catch ⭐!'); A.round(o.data.secs, () => { play = false; A.say(`${stars} stars!`); A.finish({stars, power}); }); },
      move: (x, y, d) => d && (me.x = x), down: x => (me.x = x),
      frame(dt){
        const T = A.T; me.step(dt); g.fillStyle = grad(0, A.H, [[0, '#1E1B4B'], [.6, '#6D28D9'], [1, '#BE185D']]); g.fillRect(0, 0, A.W, A.H);
        g.fillStyle = '#fff'; for (const [x, y, s] of bg){ g.globalAlpha = .3 + .5 * Math.abs(Math.sin(T * s * 2 + x * 9)); g.fillRect(x * A.W, ((y * A.H) + T * 20 * s) % A.H, 2 + s * 2, 2 + s * 2); } g.globalAlpha = 1;
        const px = me.x * A.W, py = A.H * .8, ph = Math.min(A.H * .13, 84);
        if (play && A.live()){
          spawn -= dt; if (spawn <= 0){ spawn = .3; const k = Math.random(); things.push({x: rand(.06, .94) * A.W, y: -30, v: rand(260, 420) + (12 - A.left()) * 14, type: k < .55 ? 'rock' : 'star', r: rand(.8, 1.3)}); }
          if (!power && 12 - A.left() > powerAt && !things.some(t => t.type === 'power')) things.push({x: rand(.15, .85) * A.W, y: -30, v: 240, type: 'power', r: 1});
          stun = Math.max(0, stun - dt);
          for (const t of things){ t.y += t.v * dt; if (!t.gone && hit(t.x, t.y, 34 * t.r, px, py - ph * .5, ph * .6)){
            t.gone = true; if (t.type === 'star'){ stars++; A.float('⭐', t.x, t.y, '#FDE047', 28); A.emit(t.x, t.y, 12, {color: ['#FDE047', '#fff'], speed: 200, glow: 1}); }
            else if (t.type === 'power'){ power = true; A.say(powerKind === 'heart' ? '❤️ Heart!' : '🛡️ Shield!', '', 900); A.emit(t.x, t.y, 30, {color: ['#F0ABFC', '#fff'], speed: 300, glow: 1}); }
            else if (!stun){ stun = 1; stars = Math.max(0, stars - 1); A.shake(10); A.emit(t.x, t.y, 16, {color: ['#F97316', '#78350F'], speed: 260}); A.float('Ouch!', px, py - ph, '#F87171', 26); } } }
          things = things.filter(t => !t.gone && t.y < A.H + 50);
        }
        for (const t of things){ if (t.type === 'rock'){ g.save(); g.translate(t.x, t.y); g.rotate(T * 3 + t.x); const r = 30 * t.r; g.fillStyle = '#78350F'; g.strokeStyle = '#1B1033'; g.lineWidth = 3; g.beginPath(); for (let i = 0; i < 8; i++){ const a = i / 8 * 6.283, rr = r * (.8 + .25 * Math.sin(i * 7)); g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill(); g.stroke(); g.restore();
            const f = g.createLinearGradient(t.x, t.y - 80, t.x, t.y); f.addColorStop(0, 'rgba(249,115,22,0)'); f.addColorStop(1, 'rgba(249,115,22,.6)'); g.fillStyle = f; g.fillRect(t.x - 12, t.y - 80, 24, 80); }
          else emoji(t.type === 'star' ? '⭐' : powerKind === 'heart' ? '💖' : '🛡️', t.x, t.y, t.type === 'star' ? 42 : 50, Math.sin(T * 4) * .2); }
        shadow(px, py, ph * .4); A.stand(A.me.avatar, px, py - Math.abs(Math.sin(T * 8)) * (play ? 5 : 0), ph, {alpha: stun ? .5 + .5 * Math.sin(T * 40) : 1, squash: Math.sin(T * 6) * .03});
        if (power) emoji(powerKind === 'heart' ? '💖' : '🛡️', px + ph * .45, py - ph * 1.05, 28);
        if (play) A.label(`⭐ ${stars}`, A.W / 2, A.H * .32, 34, '#FDE047');
      },
    };
  };

  /* ---------- Team Battle: laser tag, tag the other team and spare your own ---------- */
  S.team_battle = A => {
    const g = A.g; let play = false, who = [], active = [], tags = 0, oops = 0, team = 'red', spawn = 0, flash = 0;
    const teamColour = t => t === 'red' ? '#EF4444' : '#3B82F6', other = t => t === 'red' ? 'blue' : 'red', area = () => ({x: A.W * .08, y: 130, w: A.W * .84, h: A.H - 130 - 120});
    return {
      play(o){ team = o.data.team; tags = oops = 0; active = []; play = true;
        const rival = o.data.rivals.map(p => ({...p, mate: false})), mates = o.data.mates.map(p => ({...p, mate: true}));
        while (rival.length < 3) rival.push({name: 'Bot', avatar: ['goblin', 'slime', 'botty'][rival.length % 3], mate: false});
        who = [...rival, ...rival, ...mates]; A.hint(`Tag the ${other(team).toUpperCase()} team. Don't tag your own!`); A.round(o.data.secs, () => { play = false; A.say(`${tags} tags`, oops ? `${oops} oops` : ''); A.finish({tags, oops}); }); },
      down(x, y){
        if (!play || !A.live()) return;
        const c = active.filter(t => !t.gone).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
        if (!c || Math.hypot(c.x - x, c.y - c.h * .4 - y) > c.h * .65) return;
        c.gone = true; if (c.p.mate){ oops++; flash = .3; A.shake(8); A.float('Friendly!', c.x, c.y - c.h, '#fff', 24); } else { tags++; A.float('TAG!', c.x, c.y - c.h, '#FDE047', 28); A.emit(c.x, c.y - c.h / 2, 16, {color: [teamColour(team), '#fff'], speed: 260, glow: 1}); }
      },
      frame(dt){
        const T = A.T, h = A.H; g.fillStyle = grad(0, h, [[0, '#1F2937'], [1, '#0F172A']]); g.fillRect(0, 0, A.W, h);
        g.fillStyle = 'rgba(239,68,68,.22)'; g.fillRect(0, 0, A.W / 2, h); g.fillStyle = 'rgba(59,130,246,.22)'; g.fillRect(A.W / 2, 0, A.W / 2, h);
        g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 2; for (let x = 0; x < A.W; x += 50){ g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y < h; y += 50){ g.beginPath(); g.moveTo(0, y); g.lineTo(A.W, y); g.stroke(); }
        if (play && A.live()){
          spawn -= dt; if (spawn <= 0 && active.filter(t => !t.gone).length < 5){ spawn = .45; const r = area(), p = who[Math.floor(Math.random() * who.length)]; active.push({p, x: r.x + Math.random() * r.w, y: r.y + .3 * r.h + Math.random() * .7 * r.h, h: Math.min(A.H * .17, 110), life: p.mate ? 2.4 : 1.7, age: 0}); }
          for (const t of active){ t.age += dt; if (t.age > t.life) t.gone = true; }
        }
        for (const t of active.filter(t => !t.gone).sort((a, b) => a.y - b.y)){ const k = ease(t.age * 4), pop = Math.min(1, k); g.fillStyle = (t.p.mate ? teamColour(team) : teamColour(other(team))) + '55'; g.beginPath(); g.ellipse(t.x, t.y, t.h * .45 * pop, t.h * .12 * pop, 0, 0, 7); g.fill();
          A.stand(t.p.avatar, t.x, t.y, t.h * pop, {squash: (1 - pop) * .4}); g.strokeStyle = t.p.mate ? teamColour(team) : teamColour(other(team)); g.lineWidth = 4; g.beginPath(); g.ellipse(t.x, t.y, t.h * .45 * pop, t.h * .12 * pop, 0, 0, 7); g.stroke();
          A.label(t.p.name.slice(0, 10), t.x, t.y + 16, 15); }
        active = active.filter(t => !t.gone);
        flash = Math.max(0, flash - dt); if (flash){ g.fillStyle = `rgba(255,255,255,${flash})`; g.fillRect(0, 0, A.W, h); }
        A.label(team === 'red' ? '🔴 RED TEAM' : '🔵 BLUE TEAM', A.W / 2, 112, 24, '#fff');
        if (play) A.label(`🎯 ${tags}`, A.W / 2, h - 150, 34, '#FDE047');
      },
    };
  };
})();
