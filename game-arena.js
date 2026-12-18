// Last Blob Standing: a top-down arena. Eat stars and small blobs, flee the big ones, stay inside the closing ring.
(() => {
  const A = window.Arcade, S = A.scenes;
  S.last_blob = A => {
    const g = A.g, {rand, clamp} = A, WORLD = 1500, FACES = ['slime', 'ghost', 'donut', 'goblin', 'penguin', 'botty', 'pirate', 'knight'];
    let play = false, me, stars = 0, pel = [], prey = [], hunt = [], power = null, powerKind = 'heart', gotPower = false, zone = 720, stick = null, vec = [0, 0], stun = 0, hurt = 0, burn = 0, pellets0 = 0;
    const reset = () => { me = {x: WORLD / 2 + rand(-80, 80), y: WORLD / 2 + rand(-80, 80), vx: 0, vy: 0, r: 34}; };
    const scale = () => Math.min(A.W, A.H) / 560;
    const blob = (x, y, r, face, ring, a = 1) => {
      g.save(); g.globalAlpha = a; g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.ellipse(x, y + r * .25, r * 1.05, r * .95, 0, 0, 7); g.fill();
      const f = g.createRadialGradient(x - r * .3, y - r * .3, r * .1, x, y, r); f.addColorStop(0, '#fff'); f.addColorStop(1, ring); g.fillStyle = f; g.strokeStyle = '#1B1033'; g.lineWidth = Math.max(2, r * .08); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke();
      const c = A.mascot(face); g.drawImage(c, x - r * .85, y - r * .95, r * 1.7, r * 1.87); g.restore();
    };
    function spawn(){
      reset(); pel = Array.from({length: 70}, () => ({x: rand(120, WORLD - 120), y: rand(120, WORLD - 120), p: rand(0, 6)}));
      prey = Array.from({length: 9}, (_, i) => ({x: rand(150, WORLD - 150), y: rand(150, WORLD - 150), r: rand(16, 24), face: FACES[i % 8], a: rand(0, 6), c: ['#86EFAC', '#FDE68A', '#F9A8D4', '#A5F3FC'][i % 4]}));
      hunt = Array.from({length: 3}, (_, i) => ({x: rand(200, WORLD - 200), y: rand(200, WORLD - 200), r: 62 + i * 6, face: ['dragon', 'werewolf', 'troll'][i], a: rand(0, 6), t: 0}));
      power = {x: rand(500, 1000), y: rand(500, 1000), t: 0};
    }
    function go(x, y){ if (!stick) stick = {x, y}; vec = [clamp((x - stick.x) / 60, -1, 1), clamp((y - stick.y) / 60, -1, 1)]; }
    return {
      resize(){ },
      play(o){ play = true; stars = 0; stun = hurt = burn = 0; zone = 720; gotPower = false; powerKind = o.data.power; spawn(); stick = null; vec = [0, 0]; A.hint('Drag to steer. Eat ⭐ and small blobs. Flee the big ones. Stay in the ring!'); A.round(o.data.secs, () => { play = false; A.sfx('good'); A.say(`${stars} stars!`, gotPower ? (powerKind === 'heart' ? '+ a heart' : '+ a shield') : ''); A.finish({stars, power: gotPower}); }); },
      question(){ play = false; stick = null; vec = [0, 0]; },
      down: (x, y) => { stick = {x, y}; vec = [0, 0]; }, move: (x, y, d) => d && go(x, y), up: () => { stick = null; vec = [0, 0]; },
      frame(dt){
        if (!me) spawn(); const T = A.T, live = play && A.live(); stun = Math.max(0, stun - dt); hurt = Math.max(0, hurt - dt);
        let ix = vec[0] + (A.keys.right ? 1 : 0) - (A.keys.left ? 1 : 0), iy = vec[1] + (A.keys.down ? 1 : 0) - (A.keys.up ? 1 : 0); const m = Math.hypot(ix, iy); if (m > 1){ ix /= m; iy /= m; }
        const sp = live && !stun ? 230 - stars * 4 : live ? 60 : 70; me.vx += (ix * sp - me.vx) * Math.min(1, dt * 6); me.vy += (iy * sp - me.vy) * Math.min(1, dt * 6);
        if (!live){ me.vx += Math.cos(T * .5) * 2; me.vy += Math.sin(T * .7) * 2; } me.x = clamp(me.x + me.vx * dt, 30, WORLD - 30); me.y = clamp(me.y + me.vy * dt, 30, WORLD - 30); me.r = 34 + Math.min(stars, 12) * 1.6;
        const s = scale() * (1 - Math.min(stars, 12) * .012), ox = A.W / 2 - me.x * s, oy = A.H * .5 - me.y * s, w2s = (x, y) => [x * s + ox, y * s + oy];
        if (live) zone = 720 - (1 - A.left() / 12) * 400;
        const dz = Math.hypot(me.x - WORLD / 2, me.y - WORLD / 2) > zone; burn = dz && live ? burn + dt : 0; if (burn > 1){ burn = 0; if (stars) { stars--; A.float('-1 ⭐', A.W / 2, A.H * .5, '#F87171', 28); } A.sfx('hit', 20); A.shake(5); hurt = .3; }
        if (live){
          for (const q of pel){ if (!q.gone && Math.hypot(q.x - me.x, q.y - me.y) < me.r + 14){ q.gone = true; stars++; A.sfx('coin', 8); A.emit(...w2s(q.x, q.y), 8, {color: ['#FDE047', '#fff'], speed: 200, glow: 1}); A.float('+1', ...w2s(q.x, q.y - 20), '#FDE047', 22); setTimeout(() => { q.gone = false; q.x = rand(120, WORLD - 120); q.y = rand(120, WORLD - 120); }, 3000); } }
          for (const p of prey){ const d = Math.hypot(p.x - me.x, p.y - me.y); if (d < 260){ p.a = Math.atan2(p.y - me.y, p.x - me.x); } else p.a += rand(-1, 1) * dt * 2; p.x = clamp(p.x + Math.cos(p.a) * 150 * dt, 40, WORLD - 40); p.y = clamp(p.y + Math.sin(p.a) * 150 * dt, 40, WORLD - 40); if (d < me.r + p.r * .4 && me.r > p.r && !p.gone){ p.gone = true; stars += 2; A.sfx('pop', 15); A.emit(...w2s(p.x, p.y), 16, {color: [p.c, '#fff'], speed: 280, glow: 1}); A.float('+2 ⭐', ...w2s(p.x, p.y - 30), '#86EFAC', 26); setTimeout(() => { p.gone = false; p.x = rand(150, WORLD - 150); p.y = rand(150, WORLD - 150); }, 3500); } }
          for (const h of hunt){ const d = Math.hypot(h.x - me.x, h.y - me.y); h.a = d < 380 ? Math.atan2(me.y - h.y, me.x - h.x) : h.a + rand(-1, 1) * dt; const v = d < 380 ? 165 : 80; h.x = clamp(h.x + Math.cos(h.a) * v * dt, 60, WORLD - 60); h.y = clamp(h.y + Math.sin(h.a) * v * dt, 60, WORLD - 60);
            if (d < me.r + h.r * .7 && !stun){ stun = 1.1; stars = Math.max(0, stars - 2); me.vx = -Math.cos(h.a) * 520; me.vy = -Math.sin(h.a) * 520; h.x -= Math.cos(h.a) * 120; h.y -= Math.sin(h.a) * 120; A.sfx('bad', 90); A.shake(14); hurt = .5; A.emit(...w2s(me.x, me.y), 20, {color: ['#F97316', '#FDE047'], speed: 320}); A.float('-2 ⭐', A.W / 2, A.H * .42, '#F87171', 30); } }
          if (!gotPower && power && Math.hypot(power.x - me.x, power.y - me.y) < me.r + 24){ gotPower = true; A.sfx('perfect', 40); A.say(powerKind === 'heart' ? '❤️ Heart!' : '🛡️ Shield!', '', 900); A.emit(...w2s(power.x, power.y), 30, {color: ['#F0ABFC', '#fff'], speed: 320, glow: 1}); }
        }
        g.fillStyle = '#0F172A'; g.fillRect(0, 0, A.W, A.H); g.save(); g.translate(ox, oy); g.scale(s, s);
        g.fillStyle = '#1E293B'; g.fillRect(0, 0, WORLD, WORLD); g.strokeStyle = 'rgba(148,163,184,.12)'; g.lineWidth = 2; for (let k = 0; k <= WORLD; k += 75){ g.beginPath(); g.moveTo(k, 0); g.lineTo(k, WORLD); g.moveTo(0, k); g.lineTo(WORLD, k); g.stroke(); }
        g.save(); g.beginPath(); g.rect(0, 0, WORLD, WORLD); g.arc(WORLD / 2, WORLD / 2, zone, 0, 7, true); g.clip('evenodd'); g.fillStyle = `rgba(190,18,60,${.35 + .1 * Math.sin(T * 6)})`; g.fillRect(0, 0, WORLD, WORLD); g.restore();
        g.strokeStyle = '#FB7185'; g.lineWidth = 8; g.shadowColor = '#FB7185'; g.shadowBlur = 20; g.beginPath(); g.arc(WORLD / 2, WORLD / 2, zone, 0, 7); g.stroke(); g.shadowBlur = 0;
        for (const q of pel){ if (q.gone) continue; g.fillStyle = '#FDE047'; g.shadowColor = '#FDE047'; g.shadowBlur = 12; g.save(); g.translate(q.x, q.y); g.rotate(T * 2 + q.p); g.beginPath(); for (let i = 0; i < 10; i++){ const a = i * .628, r = i % 2 ? 6 : 14; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); g.restore(); } g.shadowBlur = 0;
        if (power && !gotPower){ const b = Math.sin(T * 5) * 4; g.shadowColor = '#F0ABFC'; g.shadowBlur = 24; g.font = '40px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(powerKind === 'heart' ? '💖' : '🛡️', power.x, power.y + b); g.shadowBlur = 0; }
        for (const p of prey) if (!p.gone) blob(p.x, p.y, p.r, p.face, p.c);
        for (const h of hunt){ blob(h.x, h.y, h.r, h.face, '#FB7185'); g.strokeStyle = 'rgba(251,113,133,.35)'; g.lineWidth = 3; g.setLineDash([8, 8]); g.beginPath(); g.arc(h.x, h.y, h.r + 14 + Math.sin(T * 5) * 4, 0, 7); g.stroke(); g.setLineDash([]); }
        blob(me.x, me.y, me.r, A.me.avatar || 'rookie', '#A7F3D0', stun ? .5 + .5 * Math.sin(T * 40) : 1);
        g.restore();
        if (hurt || (dz && live)){ const v = g.createRadialGradient(A.W / 2, A.H / 2, A.H * .25, A.W / 2, A.H / 2, A.H * .75); v.addColorStop(0, 'rgba(220,38,38,0)'); v.addColorStop(1, `rgba(220,38,38,${hurt ? .6 : .35})`); g.fillStyle = v; g.fillRect(0, 0, A.W, A.H); }
        if (dz && live) A.label('⚠ GET IN THE RING!', A.W / 2, A.H * .3, 26, '#FCA5A5');
        if (stick && play){ g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 4; g.beginPath(); g.arc(stick.x, stick.y, 60, 0, 7); g.stroke(); g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(stick.x + vec[0] * 60, stick.y + vec[1] * 60, 24, 0, 7); g.fill(); }
        if (play){ A.label(`⭐ ${stars}`, A.W / 2, A.H * .24, 34, '#FDE047'); const mm = 70, mx = A.W - mm - 12, my = A.H - mm - 140; g.fillStyle = 'rgba(15,23,42,.7)'; g.beginPath(); g.arc(mx, my, mm / 2, 0, 7); g.fill(); g.strokeStyle = '#FB7185'; g.lineWidth = 2; g.beginPath(); g.arc(mx, my, zone / WORLD * mm, 0, 7); g.stroke(); const dot = (o, c, r) => { g.fillStyle = c; g.beginPath(); g.arc(mx + (o.x / WORLD - .5) * mm, my + (o.y / WORLD - .5) * mm, r, 0, 7); g.fill(); }; hunt.forEach(h => dot(h, '#FB7185', 3)); dot(me, '#fff', 3.5); }
      },
    };
  };
})();
