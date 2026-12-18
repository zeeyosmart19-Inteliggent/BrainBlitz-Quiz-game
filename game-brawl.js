// Boss Brawl: a timing duel. Strike when the shrinking ring closes on the boss; tap to parry when it rears back.
(() => {
  const A = window.Arcade, S = A.scenes;
  S.boss_brawl = A => {
    const g = A.g, {rand, clamp, ease} = A, TARGET = 34;
    let play = false, hits = 0, hp = 1, max = 1, cur = null, count = 0, lunge = 0, hurt = 0, rear = 0, stunBoss = 0, slashes = [], flash = 0, last = '';
    const pos = () => { const w = A.W, h = A.H, bh = Math.min(h * .36, w * .5); return {hx: w * .2, hy: h * .74, hh: Math.min(h * .17, 120), bx: w * .72, by: h * .74, bh}; };
    const next = () => { const parry = count % 3 === 2 && count > 0 ? true : Math.random() < .12 && count > 1; cur = {type: parry ? 'parry' : 'strike', t: 0, done: false}; count++; };
    function resolveStrike(r){
      const e = Math.abs(r - TARGET); let n = 0, word = 'MISS';
      if (r > TARGET + 28){ word = 'TOO EARLY'; } else if (e <= 8){ n = 3; word = 'PERFECT!'; } else if (e <= 20){ n = 2; word = 'GOOD'; } else if (r < TARGET - 20) word = 'MISS';
      const P = pos(); cur.done = true; cur.result = n;
      if (n){ hits += n; hp = Math.max(0, hp - n); lunge = .3; flash = .12; stunBoss = .25; slashes.push({t: 0, big: n === 3}); A.sfx(n === 3 ? 'perfect' : 'hit', n === 3 ? 40 : 20); A.shake(n * 4); A.emit(P.bx - P.bh * .1, P.by - P.bh * .5, n * 8, {color: ['#FDE047', '#fff', '#F97316'], speed: 300, glow: 1}); A.float(`-${n}`, P.bx, P.by - P.bh * .9, n === 3 ? '#FDE047' : '#fff', 34); }
      else { A.sfx('miss'); }
      A.float(word, P.bx - P.bh * .4, P.by - P.bh * 1.05, n === 3 ? '#FDE047' : n ? '#86EFAC' : '#F87171', 26);
    }
    function tap(){
      if (!play || !A.live() || !cur || cur.done) return; const P = pos();
      if (cur.type === 'strike'){ resolveStrike(110 - cur.t / 1.1 * 76); return; }
      const d = cur.t - .9;
      if (Math.abs(d) <= .26){ cur.done = true; cur.result = 2; hits += 2; hp = Math.max(0, hp - 2); stunBoss = .6; flash = .15; slashes.push({t: 0, big: true}); A.sfx('perfect', 40); A.shake(10); A.emit(P.hx + P.hh * .6, P.hy - P.hh * .5, 24, {color: ['#7DD3FC', '#fff'], speed: 340, glow: 1}); A.float('PARRY! -2', P.hx + P.hh, P.hy - P.hh * 1.5, '#7DD3FC', 32); }
      else if (d < 0){ cur.done = true; cur.result = 0; hurt = .4; A.sfx('miss'); A.float('Too early!', P.hx + P.hh, P.hy - P.hh * 1.5, '#F87171', 24); }
    }
    return {
      play(o){ hp = o.data.hp; max = o.data.max; play = true; hits = count = 0; cur = null; hurt = 0; A.hint('Tap when the ring closes. Tap to PARRY when the dragon rears!'); A.round(12, () => { play = false; A.sfx(hits >= 12 ? 'perfect' : 'good'); A.say(`${hits} damage!`, hits >= 16 ? 'Dragon slayer' : ''); A.finish({hits}); }); },
      question(){ play = false; }, down: tap, key: (k, on) => k === 'space' && on && tap(),
      frame(dt){
        const T = A.T, P = pos(); lunge = Math.max(0, lunge - dt); hurt = Math.max(0, hurt - dt); stunBoss = Math.max(0, stunBoss - dt); flash = Math.max(0, flash - dt);
        const bg = g.createLinearGradient(0, 0, 0, A.H); bg.addColorStop(0, '#12081F'); bg.addColorStop(.6, '#3B0D1D'); bg.addColorStop(1, '#7C2D12'); g.fillStyle = bg; g.fillRect(0, 0, A.W, A.H);
        g.fillStyle = '#1F1030'; for (let i = 0; i < 4; i++){ const x = A.W * (.12 + i * .26); g.fillRect(x - 26, A.H * .1, 52, A.H * .62); g.beginPath(); g.arc(x, A.H * .1, 26, Math.PI, 0); g.fill(); }
        for (const x of [.34, .6]){ const fx = A.W * x, fy = A.H * .3, f = .8 + .2 * Math.sin(T * 9 + x * 20); const r = g.createRadialGradient(fx, fy, 0, fx, fy, 110); r.addColorStop(0, `rgba(251,146,60,${.5 * f})`); r.addColorStop(1, 'rgba(251,146,60,0)'); g.fillStyle = r; g.fillRect(fx - 110, fy - 110, 220, 220); g.fillStyle = '#FDBA74'; g.beginPath(); g.ellipse(fx, fy, 7 * f, 14 * f, 0, 0, 7); g.fill(); g.fillStyle = '#44403C'; g.fillRect(fx - 4, fy + 14, 8, 30); }
        g.fillStyle = '#2A1218'; g.fillRect(0, P.by, A.W, A.H - P.by); g.fillStyle = '#F97316'; g.fillRect(0, P.by - 2, A.W, 4); g.fillStyle = 'rgba(249,115,22,.35)'; for (let x = 0; x < A.W; x += 70) g.fillRect(x + Math.sin(T * 2 + x) * 6, P.by + 14, 40, 3);
        if (play && A.live()){ if (!cur) next(); cur.t += dt; const lim = cur.type === 'strike' ? 1.4 : 1.35;
          if (cur.type === 'strike' && !cur.done && cur.t > 1.1){ resolveStrike(0); } if (cur.type === 'parry' && !cur.done && cur.t > 1.16){ cur.done = true; cur.result = 0; hurt = .5; A.sfx('bad', 80); A.shake(14); A.emit(P.hx, P.hy - P.hh * .5, 18, {color: ['#F97316', '#FDE047'], speed: 300}); A.float('OUCH!', P.hx + P.hh, P.hy - P.hh * 1.5, '#F87171', 30); }
          if (cur.t > lim) cur = null; }
        rear = cur?.type === 'parry' && !cur.done ? clamp(cur.t / .9, 0, 1) : Math.max(0, rear - dt * 4);
        g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(P.bx, P.by + 6, P.bh * .5, P.bh * .08, 0, 0, 7); g.fill();
        const shake = stunBoss ? Math.sin(T * 60) * 6 : 0, bounce = Math.sin(T * 2.2) * 6, lean = -rear * .18 + (cur?.type === 'parry' && cur.t > .9 ? .25 : 0);
        A.stand('dragon', P.bx + shake - (cur?.type === 'parry' && cur.t > .9 && !cur.done ? 40 : 0), P.by + bounce, P.bh * (1 + rear * .12), {lean, flip: true, squash: rear * -.04});
        if (rear > .1){ const r = g.createRadialGradient(P.bx, P.by - P.bh * .5, 0, P.bx, P.by - P.bh * .5, P.bh * .8); r.addColorStop(0, `rgba(239,68,68,${.4 * rear})`); r.addColorStop(1, 'rgba(239,68,68,0)'); g.fillStyle = r; g.fillRect(P.bx - P.bh, P.by - P.bh * 1.4, P.bh * 2, P.bh * 1.6); }
        if (flash){ g.fillStyle = `rgba(255,255,255,${flash * 4})`; g.fillRect(0, 0, A.W, A.H); }
        const hx = P.hx + (lunge ? Math.sin(lunge / .3 * 3.14) * P.bh * .55 : 0) - (hurt ? 14 : 0);
        g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(hx, P.hy + 4, P.hh * .4, P.hh * .08, 0, 0, 7); g.fill(); A.stand(A.me.avatar, hx, P.hy - Math.abs(Math.sin(T * 3)) * 3, P.hh, {alpha: hurt ? .5 + .5 * Math.sin(T * 50) : 1, lean: lunge ? .3 : 0});
        slashes = slashes.filter(s => (s.t += dt) < .3); for (const s of slashes){ const k = s.t / .3; g.strokeStyle = `rgba(255,255,255,${1 - k})`; g.lineWidth = (s.big ? 14 : 8) * (1 - k); g.lineCap = 'round'; g.beginPath(); g.arc(P.bx - P.bh * .15, P.by - P.bh * .5, P.bh * .45, -2.4 + k * .6, -.8 + k * .6); g.stroke(); }
        if (cur && !cur.done && play){
          if (cur.type === 'strike'){ const r = 110 - clamp(cur.t / 1.1, 0, 1) * 76, cx = P.bx - P.bh * .1, cy = P.by - P.bh * .5; g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(cx, cy, TARGET, 0, 7); g.stroke(); g.strokeStyle = Math.abs(r - TARGET) <= 8 ? '#FDE047' : '#fff'; g.lineWidth = 8; g.shadowColor = '#FDE047'; g.shadowBlur = Math.abs(r - TARGET) <= 20 ? 20 : 0; g.beginPath(); g.arc(cx, cy, Math.max(4, r), 0, 7); g.stroke(); g.shadowBlur = 0; A.label('⚔️', cx, cy, 26); }
          else { const k = clamp((cur.t - .64) / .52, 0, 1), px = P.hx + P.hh * .5, py = P.hy - P.hh * 1.6; g.fillStyle = `rgba(239,68,68,${.25 + .5 * Math.abs(Math.sin(T * 14))})`; g.beginPath(); g.arc(px, py, 34 + k * 8, 0, 7); g.fill(); A.label('🛡️', px, py, 34); A.label('PARRY!', px, py - 46, 22, '#FCA5A5'); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 5; g.beginPath(); g.arc(px, py, 44, -1.57, -1.57 + 6.28 * clamp(cur.t / .9, 0, 1)); g.stroke(); } }
        g.fillStyle = '#1B1033'; g.fillRect(A.W * .12 - 4, 155, A.W * .76 + 8, 26); g.fillStyle = '#3B0D1D'; g.fillRect(A.W * .12, 159, A.W * .76, 18); const hf = g.createLinearGradient(0, 159, 0, 177); hf.addColorStop(0, '#FB7185'); hf.addColorStop(1, '#BE123C'); g.fillStyle = hf; g.fillRect(A.W * .12, 159, A.W * .76 * clamp(hp / max, 0, 1), 18); A.label('🐲 DRAGON', A.W * .12 + 56, 146, 16, '#FCA5A5');
        if (play) A.label(`💥 ${hits}`, A.W / 2, A.H * .3, 34, '#FDE047');
      },
    };
  };
})();
