// Cafe Rush: a cooking game. Each customer holds up a ticket; tap the ingredients in order to build it and ring the bell.
(() => {
  const A = window.Arcade, S = A.scenes;
  S.cafe_rush = A => {
    const g = A.g, {el, rand, clamp, ease} = A;
    const RECIPES = [['Toast', ['🍞', '🧀']], ['Burger', ['🍞', '🥩', '🥬']], ['Cheeseburger', ['🍞', '🥩', '🧀', '🍞']], ['Sundae', ['🍨', '🍫', '🍒']],
      ['Ramen', ['🍜', '🍳', '🥬']], ['Pizza', ['🍞', '🍅', '🧀']], ['Deluxe', ['🍞', '🥩', '🍅', '🧀', '🥬']]];
    const FACES = ['penguin', 'ghost', 'donut', 'knight', 'pirate', 'slime', 'goblin', 'botty'];
    let data = null, menu = [], queue = [], plate = [], served = 0, fast = 0, buy = null, play = false, spawned = 0, spawnT = 0, shakeP = 0, bellT = 0, steam = [], combo = 0, flyers = [];
    const slotX = i => A.W * (.2 + .3 * i), counterY = () => A.H * .6;
    function bar(){
      const ing = [...new Set(menu.flatMap(r => r[1]))]; const row = el('div', 'ar-row wrap');
      for (const e of ing){ const b = el('button', 'ar-pick ar-dish', e); b.type = 'button'; b.setAttribute('aria-label', `Add ${e}`); b.addEventListener('click', () => add(e, b)); row.append(b); }
      const clear = el('button', 'ar-btn', '🗑'); clear.type = 'button'; clear.style.minHeight = '44px'; clear.setAttribute('aria-label', 'Clear plate'); clear.addEventListener('click', () => { plate = []; A.sfx('tick'); }); row.append(clear);
      A.ui.replaceChildren(row);
    }
    function add(e, b){
      if (!play || !A.live()) return; plate.push(e); A.sfx('pop', 8);
      const open = queue.filter(c => !c.done), ok = open.filter(c => c.recipe[1].slice(0, plate.length).every((x, i) => x === plate[i]));
      const win = ok.find(c => c.recipe[1].length === plate.length);
      const x = A.W / 2, y = counterY() - 8 - (plate.length - 1) * 16; flyers.push({e, x: b ? b.getBoundingClientRect().left + b.offsetWidth / 2 : x, y: A.H - 80, tx: x, ty: y, t: 0});
      if (win){ win.done = true; win.happy = 1; served++; const quick = win.wait < 4; if (quick) fast++; combo++; plate = []; bellT = .4; A.sfx('bell', 25);
        A.float(quick ? 'Quick! 💨' : 'Yum!', win.x, win.y - 150, '#FDE047', 26); A.emit(win.x, win.y - 90, 18, {color: ['#FDE047', '#F9A8D4', '#fff'], speed: 260, glow: 1}); for (let i = 0; i < 4; i++) A.emit(win.x, win.y - 120, 1, {color: '#FDE047', speed: 200, gravity: 300, size: 7, text: 0}); }
      else if (!ok.length){ plate = []; shakeP = .4; combo = 0; A.sfx('miss', 30); A.float('Wrong order!', A.W / 2, counterY() - 90, '#F87171', 24); b?.classList.remove('no'); void b?.offsetWidth; b?.classList.add('no'); }
    }
    function open(){ play = true; queue = []; flyers = []; plate = []; served = fast = spawned = combo = 0; spawnT = .3; bar(); A.hint('Match the ticket: tap ingredients in order!'); A.round(data.secs, () => { play = false; A.sfx('good'); A.say(`${served} served!`, fast ? `${fast} lightning fast` : ''); A.finish({served, fast, buy}); }); }
    return {
      play(o){
        data = o.data; buy = null; menu = RECIPES.slice(0, clamp(data.dishes, 3, 7)); const card = el('div', 'ar-card'); card.append(el('h2', '', '☕ Open for business!'), el('p', '', `💵 $${data.cash} · $${data.dish} a dish · ${data.customers} customers today`));
        const rec = el('p', '', menu.map(r => `${r[0]} ${r[1].join('')}`).join('   ')); rec.style.cssText = 'font-size:.95rem;line-height:1.5'; card.append(rec);
        if (data.shop.length){ const row = el('div', 'ar-row wrap'); for (const it of data.shop){ const b = el('button', 'ar-pick'); b.type = 'button'; b.setAttribute('aria-pressed', 'false'); b.disabled = it.cost > data.cash; b.append(el('span', '', it.name), el('small', '', `${it.sub} · $${it.cost}`));
          b.addEventListener('click', () => { buy = buy === it.id ? null : it.id; row.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b && buy ? 'true' : 'false')); A.sfx('tick'); }); row.append(b); } card.append(row); }
        const go = el('button', 'ar-btn', 'Open the doors!'); go.type = 'button'; go.addEventListener('click', () => { A.sfx('bell'); open(); }); card.append(go); A.ui.replaceChildren(card); A.hint('');
      },
      key(k, on){ },
      frame(dt){
        const T = A.T, cy = counterY(); bellT = Math.max(0, bellT - dt); shakeP = Math.max(0, shakeP - dt);
        const w = g.createLinearGradient(0, 0, 0, cy); w.addColorStop(0, '#FCE8C8'); w.addColorStop(1, '#F3C98E'); g.fillStyle = w; g.fillRect(0, 0, A.W, cy);
        g.fillStyle = '#F59E0B'; for (let x = 0; x < A.W; x += 44) g.fillRect(x, 0, 22, cy * .68); g.fillStyle = 'rgba(255,255,255,.28)'; for (let x = 0; x < A.W; x += 44) g.fillRect(x, 0, 22, cy * .68);
        g.fillStyle = '#9A3412'; g.fillRect(0, cy * .68, A.W, 10);
        const pulse = .7 + .3 * Math.sin(T * 5); g.save(); g.shadowColor = '#F43F5E'; g.shadowBlur = 20 * pulse; g.fillStyle = '#FFF1F2'; g.strokeStyle = '#F43F5E'; g.lineWidth = 4; g.beginPath(); g.roundRect(A.W / 2 - 78, cy * .17, 156, 44, 12); g.fill(); g.stroke(); g.restore(); A.label('☕ CAFÉ', A.W / 2, cy * .17 + 23, 26, '#F43F5E', '#fff');
        for (const [x, e] of [[.08, '🪴'], [.92, '🪴'], [.88, '🖼️']]){ g.font = '44px system-ui'; g.textAlign = 'center'; g.fillText(e, A.W * x, cy * .55); }
        g.fillStyle = '#7C2D12'; g.fillRect(0, cy, A.W, A.H - cy); g.fillStyle = '#C0884A'; g.fillRect(0, cy, A.W, 12); g.fillStyle = 'rgba(255,255,255,.2)'; for (let x = 0; x < A.W; x += 90) g.fillRect(x, cy + 40, 48, 4);
        if (play && A.live()){ spawnT -= dt; if (spawned < data.customers && spawnT <= 0 && queue.filter(c => !c.done).length < 3){ const free = [0, 1, 2].find(i => !queue.some(c => !c.done && c.slot === i)); const r = menu[Math.floor(Math.random() * menu.length)]; queue.push({slot: free, recipe: r, face: FACES[spawned % FACES.length], wait: 0, x: slotX(free), y: cy + 6, enter: 0}); spawned++; spawnT = data.secs / (data.customers + 1.2); A.sfx('step'); }
          for (const c of queue) if (!c.done){ c.wait += dt; if (c.wait > 8){ c.done = true; c.angry = 1; combo = 0; A.sfx('miss'); A.float('😠', c.x, c.y - 130, '#fff', 30); } } }
        const hh = Math.min(A.H * .21, 150);
        for (const c of queue){ if (c.done) c.leave = (c.leave || 0) + dt; c.enter = Math.min(1, c.enter + dt * 3); if (c.leave > 1.3) continue; const out = c.leave ? c.leave / 1.3 : 0, dx = c.leave ? (c.happy ? 1 : -1) * ease(out) * A.W * .4 : 0, bounce = c.done ? (c.happy ? Math.abs(Math.sin(T * 12)) * 12 : 0) : Math.abs(Math.sin(T * 4 + c.slot)) * 3;
          A.stand(c.face, c.x + dx, c.y + hh * .15 - bounce - (1 - ease(c.enter)) * 60, hh, {alpha: (1 - out) * c.enter, squash: c.angry ? .06 : 0});
          if (!c.done){ const px = c.x, py = c.y - hh - 6, n = c.recipe[1].length, bw = Math.max(86, n * 30 + 22), left = 1 - c.wait / 8; const sc = Math.min(1, A.W * .29 / bw); g.save(); g.translate(px, py); g.scale(sc, sc); g.rotate(Math.sin(T * 3 + c.slot) * .03); g.fillStyle = '#FFFEF5'; g.strokeStyle = '#1B1033'; g.lineWidth = 3; g.beginPath(); g.roundRect(-bw / 2, -54, bw, 62, 10); g.fill(); g.stroke(); g.fillStyle = '#1B1033'; g.font = '800 11px system-ui'; g.textAlign = 'center'; g.fillText(c.recipe[0].toUpperCase(), 0, -41);
            c.recipe[1].forEach((e, i) => { const done = i < plate.length && c.recipe[1].slice(0, plate.length).every((x, j) => x === plate[j]); g.globalAlpha = done ? .35 : 1; g.font = '24px system-ui'; g.fillText(e, (i - (n - 1) / 2) * 28, -10); if (done){ g.globalAlpha = 1; g.font = '800 18px system-ui'; g.fillStyle = '#16A34A'; g.fillText('✓', (i - (n - 1) / 2) * 28, -10); g.fillStyle = '#1B1033'; } g.globalAlpha = 1; });
            g.fillStyle = '#E5E7EB'; g.fillRect(-bw / 2 + 6, 1, bw - 12, 5); g.fillStyle = left > .5 ? '#4ADE80' : left > .25 ? '#FACC15' : '#EF4444'; g.fillRect(-bw / 2 + 6, 1, (bw - 12) * left, 5); g.restore(); } }
        queue = queue.filter(c => !(c.leave > 1.3));
        g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.ellipse(A.W / 2, cy + 4, 70, 10, 0, 0, 7); g.fill(); g.fillStyle = '#F8FAFC'; g.strokeStyle = '#1B1033'; g.lineWidth = 3; g.beginPath(); g.ellipse(A.W / 2, cy + 2, 66, 11, 0, 0, 7); g.fill(); g.stroke();
        g.save(); g.translate(shakeP ? Math.sin(T * 80) * 6 : 0, 0); plate.forEach((e, i) => { g.font = '40px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, A.W / 2, cy - 12 - i * 16); }); g.restore();
        flyers = flyers.filter(f => (f.t += dt * 5) < 1); for (const f of flyers){ g.font = '34px system-ui'; g.textAlign = 'center'; g.fillText(f.e, f.x + (f.tx - f.x) * ease(f.t), f.y + (f.ty - f.y) * ease(f.t) - Math.sin(f.t * 3.14) * 60); }
        g.save(); g.translate(A.W * .88, cy - 8); g.rotate(bellT ? Math.sin(T * 60) * .3 : 0); g.fillStyle = '#FACC15'; g.strokeStyle = '#1B1033'; g.lineWidth = 2.5; g.beginPath(); g.arc(0, 0, 20, Math.PI, 0); g.lineTo(24, 6); g.lineTo(-24, 6); g.fill(); g.stroke(); g.restore();
        if (Math.random() < dt * 5 && plate.length){ steam.push({x: A.W / 2 + rand(-20, 20), y: cy - 30 - plate.length * 14, t: 0}); } steam = steam.filter(s => (s.t += dt) < 1); for (const s of steam){ g.fillStyle = `rgba(255,255,255,${.35 * (1 - s.t)})`; g.beginPath(); g.arc(s.x + Math.sin(s.t * 6) * 6, s.y - s.t * 40, 6 + s.t * 8, 0, 7); g.fill(); }
        if (play){ A.label(`✅ ${served}`, A.W * .13, 120 + 46, 26, '#fff'); if (combo > 1) A.label(`x${combo} combo`, A.W * .13, 120 + 76, 18, '#FDE047'); }
      },
    };
  };
})();
