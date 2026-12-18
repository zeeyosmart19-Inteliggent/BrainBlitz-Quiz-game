// The engine behind the playable game modes: one full-screen canvas, a loop, mascot sprites, particles and a
// round clock. Each mode adds a scene in ocean.js or arcade-games.js. The scene stays on screen for the whole
// game; the answer pad sits on top of it. online-player.js calls enter / offer / question / verdict / leave.
//
// A scene reports what the player did ("12 hits"). The server (backend/modes.py) decides what it is worth.
(() => {
  const el = (tag, cls, text) => Object.assign(document.createElement(tag), {className: cls || '', textContent: text ?? ''});
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const ease = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const scenes = {};

  const layer = el('div'); layer.id = 'arena'; layer.hidden = true;
  const canvas = el('canvas'); canvas.setAttribute('aria-hidden', 'true');
  const top = el('div', 'ar-top'), bar = el('div', 'ar-time'), fillBar = el('i'), hint = el('p', 'ar-hint'), ui = el('div', 'ar-ui'), big = el('div', 'ar-big');
  bar.append(fillBar); bar.hidden = true; hint.setAttribute('role', 'status'); top.append(bar, hint);
  layer.append(canvas, big, top, ui); document.body.append(layer);
  const g = canvas.getContext('2d');

  /* ----- sprites: an SVG drawn once into a small canvas, so a frame only copies pixels ----- */
  const sprites = new Map();
  function sprite(key, svg, w, h){
    if (sprites.has(key)) return sprites.get(key);
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.ready = false;
    sprites.set(key, c);
    if (svg){
      const img = new Image();
      img.onload = () => { c.getContext('2d').drawImage(img, 0, 0, w, h); c.ready = true; };
      // an <img> needs a size of its own before a canvas can draw it
      img.src = 'data:image/svg+xml,' + encodeURIComponent(svg.replace('<svg ', `<svg width="${w}" height="${h}" `));
    }
    return c;
  }
  function mascot(id){
    if (window.Skin && Skin.info(id)) return sprite('m:' + id, decodeURIComponent(Skin.url(id).split(',').slice(1).join(',')), 420, 462);
    const c = sprite('t:' + id, null, 420, 462);                       // an old emoji avatar
    if (!c.ready){ const x = c.getContext('2d'); x.font = '300px system-ui'; x.textAlign = 'center'; x.fillText(id || '🙂', 210, 400); c.ready = true; }
    return c;
  }
  function fish(f){
    const svg = window.fishSVG(f, 432).replace(/style="overflow[^"]*"/, 'xmlns="http://www.w3.org/2000/svg"').replace(/ height="\d+"/, '');
    return sprite('f:' + f.name, svg, 512, 432);
  }
  // Draws a mascot standing with its feet at (x, y), h tall. squash > 0 is flatter, lean is radians.
  function stand(id, x, y, h, {lean = 0, squash = 0, flip = false, alpha = 1, ctx = g} = {}){
    const c = mascot(id), w = h * 420 / 462;
    ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); ctx.rotate(lean); ctx.scale((flip ? -1 : 1) * (1 + squash * .6), 1 - squash);
    ctx.drawImage(c, -w / 2, -h * .9, w, h); ctx.restore();
  }

  /* ----- particles and floating numbers ----- */
  let parts = [];
  function emit(x, y, n, o = {}){
    if (calm.matches) n = Math.ceil(n / 4);
    for (let i = 0; i < n; i++){
      const a = o.angle !== undefined ? o.angle + rand(-1, 1) * (o.spread ?? .5) : rand(0, Math.PI * 2), v = rand(.4, 1) * (o.speed ?? 200);
      parts.push({x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: rand(.6, 1) * (o.life ?? .7), r: rand(.5, 1) * (o.size ?? 5),
        c: Array.isArray(o.color) ? o.color[i % o.color.length] : o.color || '#fff', g: o.gravity ?? 500, glow: o.glow});
    }
  }
  const float = (x, y, text, color = '#fff', size = 26) => parts.push({x, y, vx: 0, vy: -70, life: 0, max: 1, text, c: color, g: 0, size});
  function drawParts(dt){
    parts = parts.filter(p => (p.life += dt) < p.max);
    for (const p of parts){
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const left = 1 - p.life / p.max;
      g.globalAlpha = Math.min(1, left * 1.6); g.fillStyle = p.c;
      if (p.text){ label(p.text, p.x, p.y, p.size, p.c); continue; }
      if (p.glow){ g.globalAlpha *= .3; g.beginPath(); g.arc(p.x, p.y, p.r * left * 2.6, 0, 7); g.fill(); g.globalAlpha /= .3; }
      g.beginPath(); g.arc(p.x, p.y, p.r * (.35 + .65 * left), 0, 7); g.fill();
    }
    g.globalAlpha = 1;
  }
  function label(text, x, y, size, color = '#fff', edge = '#1B1033', align = 'center'){
    g.font = `800 ${size}px ${getComputedStyle(layer).fontFamily}`; g.textAlign = align; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = size * .24; g.strokeStyle = edge; g.strokeText(text, x, y); g.fillStyle = color; g.fillText(text, x, y);
  }

  /* ----- the loop ----- */
  let scene = null, mode = null, last = 0, frame = 0, shake = 0, clock = null, playing = false, send = null, bigTimer = null, waiting = null;
  const A = window.Arcade = {g, layer, ui, el, rand, clamp, ease, calm, mascot, fish, stand, emit, float, label, scenes, W: 0, H: 0, T: 0, me: {name: '', avatar: ''},
    shake(n = 10){ if (!calm.matches) shake = n; },
    hint(text){ hint.textContent = text || ''; },
    say(text, small, ms = 1200){
      clearTimeout(bigTimer); big.textContent = text || ''; if (small) big.append(el('small', '', small));
      big.classList.remove('pop'); void big.offsetWidth; big.classList.add('pop');
      if (text) bigTimer = setTimeout(() => big.textContent = '', ms);
    },
    // A round: "Ready…", then `secs` of play, then end(). Scenes move things only while live().
    round(secs, end){ clock = {t: -1.1, secs, end}; A.say('Ready?', '', 1000); bar.hidden = false; fillBar.style.transform = 'none'; },
    live: () => !!clock && clock.t >= 0,
    left: () => clock ? clock.secs - Math.max(clock.t, 0) : 0,
    stopClock(){ clock = null; bar.hidden = true; },
    finish(report){
      if (!playing) return;
      playing = false; A.stopClock(); A.hint('');
      send?.(report);
    },
    has: m => !!scenes[m],
    enter(m, me){
      A.me = {...A.me, ...me};
      if (mode === m || !scenes[m]) return;
      A.leave(); mode = m;
      layer.hidden = false; document.body.classList.add('arcade');
      size(); scene = scenes[m](A); scene.resize?.();
      last = performance.now(); cancelAnimationFrame(frame); frame = requestAnimationFrame(tick);
    },
    leave(){
      clearTimeout(waiting); cancelAnimationFrame(frame); scene?.destroy?.(); scene = mode = null; playing = false; parts = []; A.stopClock();
      ui.replaceChildren(); A.hint(''); A.say(''); layer.hidden = true; document.body.classList.remove('arcade', 'arcade-play');
    },
    show(){ document.body.classList.add('arcade-play'); },               // the scene without the answer tiles
    // The server offers something to play. `delay` leaves time to see the right answer first.
    offer(o, reply, delay = 0){
      clearTimeout(waiting);
      waiting = setTimeout(() => {
        if (!scene) return;
        playing = true; send = reply; ui.replaceChildren(); A.show();
        scene.play(o);
      }, delay);
    },
    question(){
      clearTimeout(waiting); playing = false; A.stopClock(); ui.replaceChildren(); A.hint(''); A.say('');
      document.body.classList.remove('arcade-play');
      scene?.question?.();
    },
    verdict(right, event){ scene?.verdict?.(right, event); },
    tell(event){ scene?.tell?.(event); },
  };
  function size(){
    const dpr = Math.min(devicePixelRatio || 1, 2);
    A.W = layer.clientWidth || innerWidth; A.H = layer.clientHeight || innerHeight;
    canvas.width = A.W * dpr; canvas.height = A.H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    scene?.resize?.();
  }
  addEventListener('resize', () => { if (mode) size(); });
  function tick(now){
    frame = requestAnimationFrame(tick);
    const dt = Math.min((now - last) / 1000, .05); last = now; A.T += dt;
    if (clock){
      const was = clock.t; clock.t += dt;
      if (was < 0 && clock.t >= 0) A.say('GO!', '', 600);
      fillBar.style.transform = `scaleX(${clamp(1 - clock.t / clock.secs, 0, 1)})`;
    }
    g.save();
    if (shake > .3){ g.translate(rand(-shake, shake), rand(-shake, shake)); shake *= Math.pow(.004, dt); }
    scene.frame(dt);
    drawParts(dt);
    scene.over?.(dt);
    g.restore();
    if (clock && clock.t >= clock.secs){ const end = clock.end; A.stopClock(); end(); }
  }

  /* ----- sound: tiny synthesised effects, no files; a speaker button mutes them ----- */
  let ac = null, muted = false;
  try { muted = localStorage.getItem('bb-mute') === '1'; } catch (e) {}
  function tone(f, d, type = 'square', slide = 0, vol = .12, delay = 0){
    if (muted) return;
    try {
      ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
      const t = ac.currentTime + delay, o = ac.createOscillator(), v = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
      v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(v).connect(ac.destination); o.start(t); o.stop(t + d + .02);
    } catch (e) {}
  }
  const SFX = {
    coin: () => { tone(988, .08, 'square'); tone(1319, .16, 'square', 0, .1, .07); }, hit: () => tone(180, .14, 'sawtooth', -120, .16),
    boom: () => { tone(110, .35, 'sawtooth', -80, .2); tone(60, .4, 'square', -30, .16); }, pop: () => tone(520, .09, 'sine', 400, .14),
    shoot: () => tone(900, .09, 'square', -700, .09), whoosh: () => tone(300, .25, 'sawtooth', 700, .06), miss: () => tone(200, .18, 'triangle', -100, .12),
    good: () => { tone(523, .09, 'triangle'); tone(659, .09, 'triangle', 0, .12, .08); tone(784, .18, 'triangle', 0, .12, .16); },
    perfect: () => { tone(659, .08, 'square'); tone(880, .08, 'square', 0, .1, .07); tone(1175, .22, 'square', 0, .1, .14); },
    bad: () => { tone(220, .15, 'sawtooth', -60, .14); tone(160, .25, 'sawtooth', -60, .14, .12); }, bell: () => { tone(1568, .3, 'sine', 0, .14); tone(2093, .4, 'sine', 0, .08, .05); },
    tick: () => tone(700, .04, 'square', 0, .06), nitro: () => { tone(200, .5, 'sawtooth', 900, .1); }, step: () => tone(140 + Math.random() * 40, .05, 'triangle', 0, .05),
  };
  A.sfx = (name, buzz = 0) => { SFX[name]?.(); if (buzz && navigator.vibrate && !muted && !calm.matches) navigator.vibrate(buzz); };
  const sound = el('button', 'ar-sound', muted ? '🔇' : '🔊'); sound.type = 'button'; sound.setAttribute('aria-label', 'Sound on or off');
  sound.addEventListener('click', () => { muted = !muted; sound.textContent = muted ? '🔇' : '🔊'; try { localStorage.setItem('bb-mute', muted ? '1' : '0'); } catch (e) {} if (!muted) SFX.pop(); });
  layer.append(sound);

  /* ----- one pointer, and the arrow keys / space for laptops ----- */
  const at = e => { const r = layer.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.addEventListener('pointerdown', e => { if (playing){ canvas.setPointerCapture?.(e.pointerId); scene?.down?.(...at(e)); } });
  canvas.addEventListener('pointermove', e => { if (playing) scene?.move?.(...at(e), e.buttons > 0 || e.pointerType === 'mouse'); });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, e => { if (playing) scene?.up?.(...at(e)); });
  const keys = A.keys = {};
  addEventListener('keydown', e => {
    if (!playing || e.target.closest?.('input')) return;
    const key = {ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down', ' ': 'space'}[e.key];
    if (key === 'space' && e.target.closest?.('button')) return;
    if (key){ e.preventDefault(); if (!keys[key]) scene?.key?.(key, true); keys[key] = true; }
    else if (/^[1-9]$/.test(e.key)) ui.querySelectorAll('button')[+e.key - 1]?.click();
  });
  addEventListener('keyup', e => {
    const key = {ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down', ' ': 'space'}[e.key];
    if (key){ keys[key] = false; if (playing) scene?.key?.(key, false); }
  });
})();
