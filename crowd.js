// Mascots that peek over an edge and react: they hop as the pointer passes and say something when poked.
// Markup: <div class="crowd" data-crowd="astronaut,dragon,…"></div>. Decoration only, hidden from screen readers.
(() => {
  const LINES = ['Pick me!', 'Is it A? It’s A.', 'I studied. Kind of.', 'Boing!', 'What’s the PIN?', 'Fastest finger wins', 'Again! Again!', 'I call first place', 'Wait, start over', 'That tickles'];
  let line = Math.floor(Math.random() * LINES.length);
  const all = [];
  function hop(who, text){
    if (!who) return;
    who.classList.remove('hop'); void who.offsetWidth; who.classList.add('hop');
    if (!text) return;
    document.querySelectorAll('.say').forEach(s => s.remove());
    const say = Object.assign(document.createElement('b'), {className: 'say', textContent: text});
    who.append(say); clearTimeout(hop.timer); hop.timer = setTimeout(() => say.remove(), 1900);
  }
  document.querySelectorAll('[data-crowd]').forEach(box => {
    box.setAttribute('aria-hidden', 'true');
    box.dataset.crowd.split(',').forEach((id, i) => {
      if (!window.Skin || !Skin.info(id)) return;
      const who = document.createElement('span');
      who.style.setProperty('--lean', (i % 2 ? -7 : 7) + 'deg');
      who.append(Skin.img(id));
      who.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') hop(who); });
      who.addEventListener('click', () => hop(who, LINES[line++ % LINES.length]));
      box.append(who); all.push(who);
    });
  });
  const visible = () => all.filter(w => w.offsetParent);
  window.Crowd = {
    hop: (i, text) => { const v = visible(); if (v.length) hop(v[i % v.length], text); },
    wave: () => visible().forEach((w, i) => setTimeout(() => hop(w), i * 70)),
    react: hop
  };
})();
