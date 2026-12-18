/* BrainBlitz fun layer. Decoration only: if this file fails to load, nothing else changes. */
(() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (calm) return;
  const COLOURS = ['#7C3AED', '#A3E635', '#FACC15', '#DC2626', '#2563EB', '#DB2777', '#2DD4BF', '#F97316'];
  const hacking = () => document.body.dataset.mode === 'crypto_crunch';
  const tint = () => hacking() ? pick(['#39FF14', '#0B6B2B', '#B6FFA6']) : pick(COLOURS);
  const pick = list => list[Math.floor(Math.random() * list.length)];
  const rand = (a, b) => a + Math.random() * (b - a);

  /* 1. Scroll reveal */
  const reveal = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    reveal.unobserve(e.target);
    e.target.classList.remove('fx-hide'); e.target.classList.add('fx-in');
  }), {threshold: .12});
  document.querySelectorAll('.block h2, .block .lead, .bento > *, .row > li, #teachers .card, .band, .card.join').forEach((el, i) => {
    el.style.setProperty('--d', (i % 5) * 0.08 + 's');
    el.classList.add('fx-hide'); reveal.observe(el);
  });

  /* Shine sweep only on buttons that are not already positioned (so nothing else moves) */
  document.querySelectorAll('.btn').forEach(b => { if (getComputedStyle(b).position === 'static') b.classList.add('fx-shine'); });

  /* 2. Floating shapes in marked containers */
  document.querySelectorAll('[data-fx-float]').forEach(host => {
    const box = document.createElement('div'); box.className = 'fx-floats'; box.setAttribute('aria-hidden', 'true');
    ['astronaut','dragon','▲','ninja','unicorn','◆','botty','wizard','●','golden-panda','■','pirate'].forEach((s, i) => {
      const n = document.createElement('span');
      if (window.Skin && Skin.info(s)) Skin.fill(n, s); else if ('▲◆●■'.includes(s)) n.textContent = s; else return;
      n.style.cssText = `left:${(i * 83 + 7) % 96}%;top:${(i * 47 + 11) % 86}%;--s:${rand(1.4, 2.8)}rem;--t:${rand(7, 13)}s;--dl:${-rand(0, 9)}s;--r:${rand(-20, 20)}deg;--dx:${rand(-30, 30)}px`;
      if ('▲◆●■'.includes(s)) n.style.color = COLOURS[i % COLOURS.length];
      box.append(n);
    });
    host.prepend(box);
  });

  /* 3. Ticker under the landing hero */
  const hero = document.querySelector('.hero');
  if (hero) {
    const items = ['⚡ Live quizzes in seconds', '🏎️ Blitz Racer', '🏆 Podium moments', '🎯 Join with just a PIN', '🔥 Streaks and speed bonuses', '📊 Instant teacher reports', '🧠 Learning that feels like a game'];
    const t = document.createElement('div'); t.className = 'fx-ticker'; t.setAttribute('aria-hidden', 'true');
    const track = document.createElement('div');
    [...items, ...items].forEach(s => track.append(Object.assign(document.createElement('span'), {textContent: s})));
    t.append(track); hero.after(t);
  }

  /* 4. Scroll progress bar (only where the page scrolls) */
  if (document.querySelector('[data-fx-float], .hero')) {
    const bar = document.createElement('div'); bar.className = 'fx-bar'; bar.setAttribute('aria-hidden', 'true'); document.body.append(bar);
    const upd = () => { const max = document.documentElement.scrollHeight - innerHeight; bar.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`; };
    addEventListener('scroll', upd, {passive: true}); upd();
  }

  /* 5. Click sparks */
  addEventListener('pointerdown', e => {
    if (!e.target.closest('.btn, .chip, .set, .qcard, .swatch, button.card, .card.tile')) return;
    for (let i = 0; i < 10; i++) {
      const s = document.createElement('i'); s.className = 'fx-spark';
      s.style.cssText = `left:${e.clientX}px;top:${e.clientY}px;background:${tint()}`;
      document.body.append(s);
      const a = rand(0, Math.PI * 2), d = rand(30, 80);
      s.animate([{transform: 'translate(-50%,-50%) scale(1) rotate(0)', opacity: 1},
                 {transform: `translate(${Math.cos(a) * d - 4}px,${Math.sin(a) * d - 4}px) scale(0) rotate(180deg)`, opacity: 0}],
                {duration: rand(450, 750), easing: 'cubic-bezier(.2,.7,.3,1)'}).onfinish = () => s.remove();
    }
  }, true);

  /* 6. Card tilt that follows the pointer */
  if (matchMedia('(hover:hover)').matches) {
    document.addEventListener('pointermove', e => {
      const card = e.target.closest('.card.tile, .card.quiz, .grid .set, .qcard');
      document.querySelectorAll('[data-tilting]').forEach(o => { if (o !== card) { o.style.transform = ''; delete o.dataset.tilting; } });
      if (!card) return;
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      card.dataset.tilting = '1';
      card.style.transform = `perspective(700px) rotateY(${x * 10}deg) rotateX(${-y * 10}deg) translateY(-6px)`;
    });
  }

  /* 7. Confetti */
  function confetti(n = 90) {
    const box = document.createElement('div'); box.className = 'fx-confetti'; box.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < n; i++) {
      const p = document.createElement('i');
      p.style.cssText = `left:${rand(0, 100)}%;background:${tint()};--x:${rand(-120, 120)}px;--rot:${rand(200, 900)}deg;--t:${rand(1.8, 3.4)}s;animation-delay:${rand(0, .6)}s`;
      box.append(p);
    }
    document.body.append(box); setTimeout(() => box.remove(), 4500);
  }
  window.fxConfetti = confetti;
  // Celebrate whenever a results screen is revealed (host podium, Blitz Racer finish, phone result)
  const watched = new Set();
  const watch = () => ['results', 'raceResults', 'phoneResult'].forEach(id => {
    const el = document.getElementById(id);
    if (!el || watched.has(el)) return;
    watched.add(el);
    new MutationObserver(() => { if (!el.hidden) confetti(); }).observe(el, {attributes: true, attributeFilter: ['hidden']});
  });
  watch(); setTimeout(watch, 1500); document.addEventListener('click', () => setTimeout(watch, 300), true);
})();
