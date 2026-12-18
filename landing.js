// Landing page toys: the G-A-M-E tiles, a round anyone can play, and the game mode preview.
(() => {
  const $ = id => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const party = n => window.fxConfetti && fxConfetti(n);

  const head = document.querySelector('body>header');
  const stuck = () => head.classList.toggle('stuck', scrollY > 8);
  addEventListener('scroll', stuck, {passive: true}); stuck();

  /* ---- G A M E: four answer tiles. Press all four for a surprise. ---- */
  const pressed = new Set();
  [...document.querySelectorAll('.game b')].forEach((tile, i) => tile.addEventListener('click', () => {
    tile.classList.add('down'); setTimeout(() => tile.classList.remove('down'), 140);
    pressed.add(i); Crowd.hop(i * 2);
    if (pressed.size === 4){ pressed.clear(); Crowd.wave(); party(70); }
  }));
  // Each PIN digit someone types gets a hop from the crowd
  $('boxes').addEventListener('input', () => {
    const n = [...$('boxes').children].filter(d => d.value).length;
    if (n === 6) Crowd.wave(); else if (n) Crowd.hop(n - 1);
  });

  /* ---- Try a round ---- */
  const TILES = [['▲', '#E5322D', '#fff'], ['◆', '#2563EB', '#fff'], ['●', '#FFD23F', '#1B1033'], ['■', '#15803D', '#fff']];
  const POOL = {
    Maths: [['What is 7 × 8?', ['54', '56', '64', '48'], 1], ['What is 25% of 80?', ['20', '25', '15', '40'], 0], ['Which of these is a prime number?', ['21', '27', '33', '29'], 3]],
    Science: [['Which planet is known as the Red Planet?', ['Venus', 'Jupiter', 'Mars', 'Mercury'], 2], ['What gas do plants take in from the air?', ['Carbon dioxide', 'Oxygen', 'Helium', 'Hydrogen'], 0], ['What is the chemical symbol for gold?', ['Go', 'Ag', 'Gd', 'Au'], 3]],
    Geography: [['Which river flows through Cairo?', ['Amazon', 'Nile', 'Danube', 'Ganges'], 1], ['What is the capital of Canada?', ['Toronto', 'Vancouver', 'Ottawa', 'Montreal'], 2], ['Which is the largest ocean?', ['Pacific', 'Atlantic', 'Indian', 'Arctic'], 0]],
    English: [['What is the past tense of “teach”?', ['Teached', 'Taught', 'Teaching', 'Tought'], 1], ['Which word is an adjective?', ['Quickly', 'Run', 'Table', 'Brave'], 3], ['Which is the opposite of “ancient”?', ['Modern', 'Old', 'Huge', 'Distant'], 0]]
  };
  let subject = 'Maths', at = 0, points = 0, right = 0, streak = 0, since = 0, marks = [];
  const box = $('round');
  const pal = el('span', {className: 'pal'}), pips = el('div', {className: 'pips'}), score = el('output');
  pal.setAttribute('aria-hidden', 'true'); pips.setAttribute('aria-hidden', 'true'); score.setAttribute('aria-label', 'Points');
  const top = el('div', {className: 'round-top'}, pal, pips, score), body = el('div');
  box.append(top, body);
  Skin.fill(pal, 'rookie');

  function frame(){
    pips.replaceChildren(...POOL[subject].map((_, i) => el('i', {className: marks[i] ?? (i === at ? 'now' : '')})));
    score.textContent = points.toLocaleString('en');
  }
  function ask(focus){
    const [text, answers, correct] = POOL[subject][at];
    const title = el('h3', {textContent: text, tabIndex: -1}), note = el('p', {textContent: 'Faster answers score more.'});
    note.setAttribute('role', 'status');
    const foot = el('div', {className: 'round-foot'}, note);
    const four = el('div', {className: 'four'}, ...answers.map((a, i) => {
      const [shape, c, on] = TILES[i], icon = el('i', {textContent: shape}); icon.setAttribute('aria-hidden', 'true');
      const b = el('button', {type: 'button'}, icon, a);
      b.style.cssText = `--c:${c};--on:${on}`;
      b.addEventListener('click', () => {
        const ok = i === correct, secs = (performance.now() - since) / 1000;
        [...four.children].forEach((t, k) => { t.disabled = true; if (k === correct) t.classList.add('yes'); });
        b.classList.add('mine'); marks[at] = ok ? 'ok' : 'no';
        if (ok){
          const gain = Math.round(1000 - Math.min(secs, 20) * 25);
          points += gain; right++; streak++;
          note.textContent = `Correct! +${gain}${streak > 1 ? `, ${streak} in a row` : ''}`;
          Crowd.react(pal);
        } else { streak = 0; note.textContent = `Not quite. It’s ${answers[correct]}.`; }
        frame();
        const next = el('button', {type: 'button', className: 'btn lime', textContent: at === POOL[subject].length - 1 ? 'See my score' : 'Next question'});
        next.addEventListener('click', () => { at++; at < POOL[subject].length ? ask(true) : finish(); });
        foot.append(next); next.focus({preventScroll: true});
      });
      return b;
    }));
    body.replaceChildren(title, four, foot);
    frame(); since = performance.now();
    if (focus) title.focus({preventScroll: true});
  }
  function finish(){
    const total = POOL[subject].length, title = el('h3', {tabIndex: -1, textContent: right === total ? 'Perfect round!' : right ? `${right} out of ${total}` : 'Rematch?'});
    const again = el('button', {type: 'button', className: 'btn white', textContent: 'Play again'});
    again.addEventListener('click', () => start(true));
    body.replaceChildren(el('div', {className: 'fin'}, Skin.span(right === total ? 'champion' : right ? 'rocket' : 'sloth'), title,
      el('p', {textContent: `${points.toLocaleString('en')} points. Now picture 30 students racing for it.`}),
      el('div', {className: 'cta'}, el('a', {className: 'btn lime', href: 'create.html', textContent: 'Host a game'}), again)));
    frame(); title.focus({preventScroll: true});
    if (right === total) party(80);
  }
  function start(focus){ at = points = right = streak = 0; marks = []; ask(focus); }
  $('subjects').replaceChildren(...Object.keys(POOL).map(name => {
    const b = el('button', {type: 'button', textContent: name}); b.setAttribute('aria-pressed', name === subject);
    b.addEventListener('click', () => { subject = name; [...$('subjects').children].forEach(x => x.setAttribute('aria-pressed', x === b)); start(false); });
    return b;
  }));
  start(false);

  /* ---- Game modes: pick one, see it in its own theme ---- */
  const stage = $('modeStage'), tabs = $('modeTabs');
  function show(m, animate){
    stage.dataset.mode = m.id;
    [...tabs.children].forEach(t => { const on = t.dataset.id === m.id; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; });
    stage.setAttribute('aria-labelledby', 'mt-' + m.id);
    const star = Skin.span(m.skin, 'star'); star.addEventListener('click', () => Crowd.react(star));
    stage.replaceChildren(el('div', {className: 'txt'}, el('h3', {textContent: m.name}), el('p', {textContent: m.blurb}), el('p', {className: 'how', textContent: m.how}),
      el('a', {className: 'btn', href: `create.html?mode=${m.id}`, textContent: `Host ${m.name}`})), star);
    stage.classList.remove('swap');
    if (animate){ void stage.offsetWidth; stage.classList.add('swap'); }
  }
  tabs.replaceChildren(...MODE_INFO.map(m => {
    const t = el('button', {type: 'button', id: 'mt-' + m.id}, Skin.img(m.skin), m.name);
    t.dataset.id = m.id; t.setAttribute('role', 'tab'); t.setAttribute('aria-controls', 'modeStage');
    t.addEventListener('click', () => show(m, true));
    return t;
  }));
  tabs.addEventListener('keydown', e => {
    const dir = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1}[e.key]; if (!dir) return;
    e.preventDefault();
    const list = [...tabs.children], next = list[(list.indexOf(document.activeElement) + dir + list.length) % list.length];
    next.focus(); next.click();
  });
  show(MODE_INFO[0], false);
})();
