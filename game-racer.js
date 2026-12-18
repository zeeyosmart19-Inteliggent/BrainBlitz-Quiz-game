// Blitz Racer: a pseudo-3D sunset road. After a right answer you drive for nitro cans; three in a row fires the nitro.
(() => {
  const A = window.Arcade, S = A.scenes;
  S.blitz_racer = A => {
    const g = A.g, {rand, clamp} = A, D0 = 14, P0 = D0 * (1 / .86 - 1), CAR = '#A3E635';
    let dist = 0, speed = 60, p = 0, goal = 0, play = false, cans = 0, objs = [], boost = 0, stun = 0, row = 0, chain = 0, lines = [], flash = 0;
    const world = w => Math.sin(w * .0042) * .3 + Math.sin(w * .0017 + 1) * .2;                       // road bend at a distance
    const hz = () => A.H * .4, yOf = t => hz() + (A.H - hz()) * t, tOf = dz => D0 / (D0 + dz), half = t => A.W * .42 * t;
    const bend = dz => (world(dist + dz) - world(dist + P0)) * A.W * 1.4;
    const X = (dz, l) => { const t = tOf(dz); return A.W / 2 + bend(dz) * (1 - t) + (l - p * .5) * half(t); };
    const grass = band => band ? '#2F8F46' : '#287D3C', tarmac = band => band ? '#4A4F5C' : '#444956';
    const add = (type, l, z, extra = {}) => objs.push({type, l, z, ...extra});
    function spawnRow(){
      const z = dist + 420, lane = [-.62, 0, .62][Math.floor(Math.random() * 3)], r = Math.random();
      if (r < .5){ for (let i = 0; i < 5; i++) add('can', clamp(lane + Math.sin(i * .9) * .25 * (Math.random() < .5 ? 1 : -1), -.8, .8), z + i * 16); }
      else if (r < .8){ const gap = Math.floor(Math.random() * 3); [-.62, 0, .62].forEach((l, i) => i !== gap && add('cone', l, z)); add('can', [-.62, 0, .62][gap], z - 8); add('can', [-.62, 0, .62][gap], z + 10); }
      else add('rival', lane, z, {c: ['#38BDF8', '#F472B6', '#FACC15'][Math.floor(Math.random() * 3)], v: .55});
    }
    function rear(x, y, w, c, lean = 0, flame = 0){
      g.save(); g.translate(x, y); g.rotate(lean);
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(0, w * .28, w * .62, w * .12, 0, 0, 7); g.fill();
      g.fillStyle = '#111827'; g.fillRect(-w * .55, -w * .12, w * .2, w * .38); g.fillRect(w * .35, -w * .12, w * .2, w * .38);
      g.fillStyle = c; g.strokeStyle = '#1B1033'; g.lineWidth = Math.max(2, w * .03);
      g.beginPath(); g.moveTo(-w * .5, w * .2); g.lineTo(-w * .46, -w * .08); g.lineTo(-w * .3, -w * .3); g.lineTo(w * .3, -w * .3); g.lineTo(w * .46, -w * .08); g.lineTo(w * .5, w * .2); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#1E293B'; g.beginPath(); g.moveTo(-w * .27, -w * .27); g.lineTo(w * .27, -w * .27); g.lineTo(w * .33, -w * .1); g.lineTo(-w * .33, -w * .1); g.fill();
      g.fillStyle = flame ? '#FFF7AE' : '#EF4444'; g.shadowColor = '#EF4444'; g.shadowBlur = w * .2; g.fillRect(-w * .44, -w * .04, w * .22, w * .08); g.fillRect(w * .22, -w * .04, w * .22, w * .08); g.shadowBlur = 0;
      g.fillStyle = '#111827'; g.fillRect(-w * .46, -w * .38, w * .92, w * .07); g.fillRect(-w * .4, -w * .34, w * .06, w * .1); g.fillRect(w * .34, -w * .34, w * .06, w * .1);
      if (flame){ for (const dx of [-.26, .26]){ const f = g.createLinearGradient(0, w * .2, 0, w * .2 + w * .7 * flame); f.addColorStop(0, '#FFF'); f.addColorStop(.3, '#38BDF8'); f.addColorStop(1, 'rgba(99,102,241,0)'); g.fillStyle = f; g.beginPath(); g.moveTo(w * dx - w * .08, w * .2); g.lineTo(w * dx + w * .08, w * .2); g.lineTo(w * dx, w * .2 + w * .7 * flame * (.8 + Math.random() * .3)); g.fill(); } }
      g.restore();
    }
    function sky(){
      const s = g.createLinearGradient(0, 0, 0, hz()); s.addColorStop(0, '#2D1B69'); s.addColorStop(.5, '#C2410C'); s.addColorStop(1, '#FBBF24'); g.fillStyle = s; g.fillRect(0, 0, A.W, hz() + 2);
      g.fillStyle = '#FFF3B0'; g.shadowColor = '#FDBA74'; g.shadowBlur = 60; g.beginPath(); g.arc(A.W * .5 - bend(300) * .05, hz() - A.H * .06, A.H * .075, 0, 7); g.fill(); g.shadowBlur = 0;
      for (const [k, c] of [[.9, '#7C2D5A'], [.5, '#4C1D4A']]){ g.fillStyle = c; g.beginPath(); g.moveTo(0, hz()); for (let x = 0; x <= A.W + 20; x += 20) g.lineTo(x, hz() - A.H * .07 * k * (.55 + .45 * Math.sin((x + world(dist) * A.W * k * 1.5) * .014 * (2 - k) + k * 9))); g.lineTo(A.W, hz()); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 4; i++){ const x = ((i * 310 - dist * .6) % (A.W + 300) + A.W + 300) % (A.W + 300) - 150; g.beginPath(); g.ellipse(x, A.H * (.1 + i * .05), 70, 14, 0, 0, 7); g.fill(); }
    }
    return {
      play(){ play = true; cans = chain = 0; objs = []; row = dist + 80; stun = boost = 0; A.hint('Slide to steer. Grab ⛽ cans, dodge cones. 3 in a row = NITRO!'); A.round(8, () => { play = false; A.sfx('good'); A.say(`${cans} cans!`, cans >= 5 ? 'Turbo finish' : 'Nitro boost'); A.finish({nitro: cans}); }); },
      question(){ play = false; },
      move: (x, y, d) => d && (goal = clamp((x / A.W - .5) * 2.4, -.85, .85)), down: x => (goal = clamp((x / A.W - .5) * 2.4, -.85, .85)),
      frame(dt){
        const live = play && A.live(); const want = live ? 100 + (boost ? 90 : 0) + cans * 3 : 55;
        speed += (want - speed) * Math.min(1, dt * (boost ? 6 : 2)); dist += speed * dt; boost = Math.max(0, boost - dt); stun = Math.max(0, stun - dt); flash = Math.max(0, flash - dt);
        if (A.keys.left) goal = clamp(goal - dt * 1.6, -.85, .85); if (A.keys.right) goal = clamp(goal + dt * 1.6, -.85, .85);
        const old = p; p += (goal - p) * Math.min(1, dt * 7); const lean = clamp((p - old) * 9, -.3, .3);
        if (live && dist > row){ spawnRow(); row = dist + 55 + rand(0, 25); }
        sky();
        const top = Math.ceil(hz()); for (let y = top; y < A.H; y += 2){ const t = (y - hz()) / (A.H - hz()); if (t < .012) continue; const dz = D0 * (1 / t - 1), band = Math.floor((dz + dist) / 7) % 2 ? 1 : 0, w = half(t), cx = A.W / 2 + bend(dz) * (1 - t) - p * .5 * w;
          g.fillStyle = grass(band); g.fillRect(0, y, A.W, 2); g.fillStyle = band ? '#E5E7EB' : '#DC2626'; g.fillRect(cx - w * 1.09, y, w * 2.18, 2); g.fillStyle = tarmac(band); g.fillRect(cx - w, y, w * 2, 2);
          if (band){ g.fillStyle = 'rgba(255,255,255,.75)'; for (const l of [-.33, .33]) g.fillRect(cx + l * w - w * .012, y, w * .024, 2); } }
        const sorted = objs.filter(o => o.z - dist > 1).sort((a, b) => b.z - a.z);
        const trees = []; for (let k = Math.ceil(dist / 36); k < dist / 36 + 14; k++) for (const side of [-1, 1]) trees.push({z: k * 36 + (side > 0 ? 18 : 0), l: side * 1.55});
        for (const o of [...trees.map(t => ({...t, type: 'tree'})), ...sorted].sort((a, b) => b.z - a.z)){
          const dz = o.z - dist; if (dz < 1 || dz > 380) continue; const t = tOf(dz), x = X(dz, o.l), y = yOf(t), s = t * A.W * .0016 * 62;
          if (o.type === 'tree'){ g.fillStyle = '#5B3A1E'; g.fillRect(x - s * .12, y - s * 1.1, s * .24, s * 1.1); g.fillStyle = '#16A34A'; for (let i = 0; i < 5; i++){ const a = i * 1.26 - 1.9; g.beginPath(); g.ellipse(x + Math.cos(a) * s * .5, y - s * 1.15 + Math.sin(a) * s * .2, s * .55, s * .13, a * .5, 0, 7); g.fill(); } continue; }
          if (o.type === 'can'){ if (o.got) continue; const bob = Math.sin(A.T * 6 + o.z) * s * .1; g.save(); g.translate(x, y - s * .55 + bob); g.shadowColor = '#FACC15'; g.shadowBlur = s * .5; g.fillStyle = '#DC2626'; g.strokeStyle = '#1B1033'; g.lineWidth = Math.max(1.5, s * .05); g.beginPath(); g.roundRect(-s * .3, -s * .38, s * .6, s * .76, s * .1); g.fill(); g.stroke(); g.shadowBlur = 0; g.fillStyle = '#FACC15'; g.fillRect(-s * .1, -s * .52, s * .26, s * .14); g.fillRect(-s * .2, -s * .06, s * .4, s * .22); g.restore(); }
          else if (o.type === 'cone'){ g.fillStyle = '#F97316'; g.beginPath(); g.moveTo(x, y - s * .9); g.lineTo(x + s * .38, y); g.lineTo(x - s * .38, y); g.fill(); g.fillStyle = '#fff'; g.fillRect(x - s * .24, y - s * .5, s * .48, s * .13); g.fillStyle = '#1B1033'; g.fillRect(x - s * .46, y - s * .05, s * .92, s * .1); }
          else { rear(x, y - s * .15, s * 1.5, o.c, 0, 0); }
        }
        const live2 = live; for (const o of objs){ if (o.type === 'rival') o.z += speed * o.v * dt * .6; if (!live2 || o.hit || o.got) continue; const dz = o.z - dist;
          if (Math.abs(dz - P0) < 5 && Math.abs(o.l - p) < (o.type === 'rival' ? .3 : .24)){
            if (o.type === 'can'){ o.got = true; cans++; chain++; A.sfx('coin', 8); const x = A.W / 2 + p * .5 * half(.86); A.float(`+1`, x, yOf(.86) - 70, '#FACC15', 30); A.emit(x, yOf(.86) - 30, 12, {color: ['#FACC15', '#fff'], speed: 260, glow: 1});
              if (chain === 3){ chain = 0; boost = 1.5; flash = .25; A.sfx('nitro', 40); A.say('NITRO!', '', 900); for (let i = 0; i < 24; i++) lines.push({a: rand(0, 6.28), r: rand(.1, .4), t: 0}); } }
            else { o.hit = true; chain = 0; stun = .7; boost = 0; speed *= .45; cans = Math.max(0, cans - 1); A.sfx('bad', 60); A.shake(12); A.float('CRASH', A.W / 2, A.H * .55, '#F87171', 34); A.emit(A.W / 2, yOf(.86), 24, {color: ['#F97316', '#fff', '#FACC15'], speed: 340}); } } }
        objs = objs.filter(o => o.z - dist > -10);
        if (boost || speed > 130){ lines = lines.filter(l => (l.t += dt) < .35); if (boost && Math.random() < .8) lines.push({a: rand(0, 6.28), r: rand(.15, .45), t: 0}); g.lineCap = 'round'; for (const l of lines){ const k = l.t / .35, r0 = A.H * (l.r + k * .8), r1 = r0 + A.H * .12 * (1 + k); g.strokeStyle = `rgba(255,255,255,${.7 * (1 - k)})`; g.lineWidth = 2 + k * 3; g.beginPath(); g.moveTo(A.W / 2 + Math.cos(l.a) * r0, hz() + Math.sin(l.a) * r0 * .7); g.lineTo(A.W / 2 + Math.cos(l.a) * r1, hz() + Math.sin(l.a) * r1 * .7); g.stroke(); } }
        const cw = Math.min(A.W * .3, 150), cy = yOf(.86) + 24, cx = A.W / 2 + p * .5 * half(.86);
        rear(cx, cy + Math.sin(A.T * 40) * (speed > 90 ? 1.2 : .4), cw, CAR, stun ? Math.sin(A.T * 50) * .12 : lean, boost ? 1 : 0);
        if (flash){ g.fillStyle = `rgba(255,255,255,${flash * 1.4})`; g.fillRect(0, 0, A.W, A.H); }
        if (play){ A.label(`⛽ ${cans}`, A.W / 2, A.H * .3, 34, '#FACC15'); for (let i = 0; i < 3; i++){ g.fillStyle = i < chain ? '#38BDF8' : 'rgba(0,0,0,.4)'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(A.W / 2 + (i - 1) * 26, A.H * .3 + 34, 9, 0, 7); g.fill(); g.stroke(); } }
        g.fillStyle = 'rgba(255,255,255,.9)'; g.font = '800 14px system-ui'; g.textAlign = 'right'; g.fillText(`${Math.round(speed * 2.2)} km/h`, A.W - 14, A.H - 16);
      },
    };
  };
})();
