// Team Battle: a carnival shooting gallery. Tap to shoot the other team's targets as they slide past; spare your own team.
(() => {
  const A = window.Arcade, S = A.scenes;
  S.team_battle = A => {
    const g = A.g, {rand, clamp, ease} = A, TEAM = {red: '#EF4444', blue: '#3B82F6'};
    let play = false, who = [], ts = [], tags = 0, oops = 0, team = 'red', spawn = 0, flashes = [], combo = 0, aim = null, cool = 0, kick = 0, row = 0;
    const other = t => t === 'red' ? 'blue' : 'red', rows = () => [.42, .58, .74].map(f => A.H * f), area = () => ({top: A.H * .24});
    const sz = () => Math.min(A.H * .14, A.W * .2, 120);
    function shoot(x, y){
      if (!play || !A.live() || cool > 0) return; cool = .16; kick = 1; aim = {x, y, t: 0}; A.sfx('shoot', 12);
      const hit = ts.filter(t => !t.down).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
      flashes.push({x, y, t: 0});
      if (!hit || Math.hypot(hit.x - x, hit.y - hit.s * .45 - y) > hit.s * .62){ combo = 0; return; }
      hit.down = 1; hit.spin = 0;
      if (hit.p.mate){ oops++; combo = 0; A.sfx('bad', 60); A.shake(8); A.float('FRIENDLY! -1', hit.x, hit.y - hit.s, '#fff', 24); A.emit(hit.x, hit.y - hit.s * .5, 12, {color: [TEAM[team], '#fff'], speed: 220}); }
      else { tags++; combo++; A.sfx(combo > 2 ? 'perfect' : 'pop', 25); A.float(combo > 1 ? `TAG! x${combo}` : 'TAG!', hit.x, hit.y - hit.s, '#FDE047', 26 + Math.min(combo, 5) * 2); A.emit(hit.x, hit.y - hit.s * .5, 18, {color: [TEAM[other(team)], '#FDE047', '#fff'], speed: 280, glow: 1}); }
    }
    return {
      play(o){ team = o.data.team; tags = oops = combo = 0; ts = []; flashes = []; play = true; spawn = .2;
        const rv = o.data.rivals.map(p => ({...p, mate: false})), mt = o.data.mates.map(p => ({...p, mate: true}));
        while (rv.length < 3) rv.push({name: 'Bot', avatar: ['goblin', 'slime', 'botty'][rv.length % 3], mate: false});
        while (mt.length < 1) mt.push({name: 'Pal', avatar: 'rookie', mate: true});
        who = [...rv, ...rv, ...rv, ...mt]; A.hint(`Shoot the ${other(team).toUpperCase()} team. Spare your ${team} friends!`); A.round(o.data.secs, () => { play = false; A.sfx('good'); A.say(`${tags} tags`, oops ? `${oops} friendly hit${oops > 1 ? 's' : ''}` : 'Clean shooting!'); A.finish({tags, oops}); }); },
      question(){ play = false; }, down: shoot, move: (x, y) => { aim = {x, y, t: 0, hover: 1}; }, key: (k, on) => k === 'space' && on && aim && shoot(aim.x, aim.y),
      frame(dt){
        const T = A.T, R = rows(), s = sz(); cool = Math.max(0, cool - dt); kick = Math.max(0, kick - dt * 6);
        const sky = g.createLinearGradient(0, 0, 0, A.H); sky.addColorStop(0, '#312E81'); sky.addColorStop(.7, '#7C3AED'); sky.addColorStop(1, '#DB2777'); g.fillStyle = sky; g.fillRect(0, 0, A.W, A.H);
        const sw = 46; for (let x = 0; x < A.W + sw; x += sw){ g.fillStyle = (x / sw) % 2 ? '#fff' : '#EF4444'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + sw, 0); g.lineTo(x + sw, A.H * .15); g.quadraticCurveTo(x + sw / 2, A.H * .15 + 26, x, A.H * .15); g.fill(); }
        for (let x = 20; x < A.W; x += 54){ const on = Math.floor(T * 2 + x / 54) % 2; g.fillStyle = on ? '#FDE047' : '#FB923C'; g.shadowColor = '#FDE047'; g.shadowBlur = on ? 14 : 4; g.beginPath(); g.arc(x, A.H * .15 + 30 + Math.sin(x) * 4, 6, 0, 7); g.fill(); } g.shadowBlur = 0;
        A.label(team === 'red' ? '🔴 RED TEAM' : '🔵 BLUE TEAM', A.W / 2, A.H * .205, 24, '#fff');
        g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, A.H * .26, A.W, A.H * .56);
        R.forEach((y, i) => { g.fillStyle = '#7C2D12'; g.fillRect(0, y + 4, A.W, 16); g.fillStyle = '#B45309'; g.fillRect(0, y + 4, A.W, 5); g.fillStyle = 'rgba(0,0,0,.2)'; for (let x = (i * 20) % 60; x < A.W; x += 60) g.fillRect(x, y + 10, 3, 10); });
        if (play && A.live()){ spawn -= dt; if (spawn <= 0 && ts.filter(t => !t.down).length < 7){ spawn = .62 + rand(0, .3); row = (row + 1 + Math.floor(Math.random() * 2)) % 3; const p = who[Math.floor(Math.random() * who.length)], dir = row % 2 ? -1 : 1; ts.push({p, row, x: dir > 0 ? -s : A.W + s, y: R[row], v: dir * (150 + rand(0, 90) + row * 25), s: s * (1 - row * .08), age: 0}); } }
        for (const t of ts){ t.age += dt; t.x += t.v * dt; if (t.down){ t.spin += dt * 9; t.y += dt * 300 * Math.min(1, t.spin / 3); } t.y = t.down ? t.y : R[t.row]; }
        ts = ts.filter(t => t.x > -s * 2 && t.x < A.W + s * 2 && t.y < A.H);
        for (const t of ts){ const mate = t.p.mate, c = mate ? TEAM[team] : TEAM[other(team)], pop = ease(t.age * 4); g.save(); g.translate(t.x, t.y); if (t.down) g.rotate(t.spin * Math.sign(t.v)); g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(0, 4, t.s * .38, t.s * .09, 0, 0, 7); g.fill();
          g.fillStyle = '#A16207'; g.fillRect(-4, -t.s * .12, 8, t.s * .16); g.strokeStyle = c; g.lineWidth = 6; g.beginPath(); g.arc(0, -t.s * .52, t.s * .5 * pop, 0, 7); g.stroke(); g.fillStyle = 'rgba(255,255,255,.88)'; g.beginPath(); g.arc(0, -t.s * .52, t.s * .46 * pop, 0, 7); g.fill();
          A.stand(t.p.avatar, 0, -t.s * .08, t.s * .95 * pop); g.fillStyle = c; g.beginPath(); g.roundRect(-t.s * .34, -t.s * 1.12 * pop, t.s * .68, 14, 7); g.fill(); g.restore(); if (t.p.name !== 'Bot' && t.p.name !== 'Pal') A.label(t.p.name.slice(0, 9), t.x, t.y + 22, 13); if (mate && !t.down) A.label('FRIEND', t.x, t.y - t.s * 1.3, 12, '#fff', c); }
        g.fillStyle = '#5B2A0E'; g.fillRect(0, A.H * .82, A.W, A.H * .18); g.fillStyle = '#92400E'; g.fillRect(0, A.H * .82, A.W, 10); for (let x = 0; x < A.W; x += 80){ g.fillStyle = '#FDE047'; g.fillRect(x + 10, A.H * .82 + 24, 40, 6); }
        const rx = A.W / 2 + (aim ? (aim.x - A.W / 2) * .25 : 0), ry = A.H * .97 + kick * 14; g.save(); g.translate(rx, ry); g.rotate(aim ? Math.atan2(aim.y - ry, aim.x - rx) + Math.PI / 2 : 0); g.fillStyle = '#374151'; g.strokeStyle = '#1B1033'; g.lineWidth = 3; g.beginPath(); g.roundRect(-9, -A.H * .12 - kick * 10, 18, A.H * .12, 6); g.fill(); g.stroke(); g.fillStyle = '#92400E'; g.beginPath(); g.roundRect(-16, -8, 32, 40, 8); g.fill(); g.stroke(); g.restore();
        flashes = flashes.filter(f => (f.t += dt) < .25); for (const f of flashes){ const k = f.t / .25; g.strokeStyle = `rgba(255,255,255,${1 - k})`; g.lineWidth = 3; g.beginPath(); g.arc(f.x, f.y, 10 + k * 22, 0, 7); g.stroke(); g.fillStyle = `rgba(253,224,71,${1 - k})`; g.beginPath(); g.arc(rx, ry - A.H * .13, 18 * (1 - k), 0, 7); g.fill(); }
        if (aim && play){ g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.shadowColor = '#000'; g.shadowBlur = 4; const {x, y} = aim, r = 18 - kick * 5; g.beginPath(); g.arc(x, y, r, 0, 7); g.moveTo(x - r - 8, y); g.lineTo(x - 5, y); g.moveTo(x + 5, y); g.lineTo(x + r + 8, y); g.moveTo(x, y - r - 8); g.lineTo(x, y - 5); g.moveTo(x, y + 5); g.lineTo(x, y + r + 8); g.stroke(); g.shadowBlur = 0; }
        if (play){ A.label(`🎯 ${tags}`, A.W / 2, A.H * .88, 34, '#FDE047'); if (combo > 1) A.label(`x${combo} streak`, A.W / 2, A.H * .88 + 34, 18, '#fff'); }
      },
    };
  };
})();
