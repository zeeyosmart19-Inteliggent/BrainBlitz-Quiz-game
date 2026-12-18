// Connects the phone screens to the server. Does nothing in demo mode (no address in config.js).
(() => {
  const BASE = (window.BRAINBLITZ_API || '').replace(/\/+$/, '');
  if (!BASE) return;
  const SEAT = 'brainblitz-seat';
  let seat = null, socket = null, chosen = null, code = null, verdict = '';
  try { seat = JSON.parse(sessionStorage.getItem(SEAT)); } catch (e) {}

  async function api(path, options = {}){
    let res;
    try { res = await fetch(BASE + path, options); }
    catch (e) { throw new Error('Can’t reach the game. Check your connection.'); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok){
      const detail = data.detail;
      throw Object.assign(new Error(Array.isArray(detail) ? detail[0].msg.replace(/^Value error, /, '') : detail || 'Something went wrong.'), {status: res.status});
    }
    return data;
  }
  function take(form, handler){
    // runs instead of the page's demo handler
    form.addEventListener('submit', e => { e.preventDefault(); e.stopImmediatePropagation(); handler(); }, true);
  }

  $('pinForm').addEventListener('submit', async e => {
    e.preventDefault(); e.stopImmediatePropagation();
    const pin = digits.map(d => d.value).join('');
    if (pin.length < 6) return pinError('Enter all 6 digits.');
    try {
      const room = await api(`/rooms/${pin}`);
      if (room.status !== 'lobby' && !['classic', 'blitz_racer'].includes(room.mode)) return go(5);
      if (room.players.length >= 100) return go(4);
      code = pin; pinError(''); go(1);
    } catch (error) {
      pinError(error.status === 404 ? 'Hmm, we can’t find that game' : error.message);
      shake(boxes);
    }
  }, true);

  take($('avatarForm'), async () => {
    if (!picked || $('ready').disabled) return;
    $('ready').disabled = true;
    const name = nick.value.trim().replace(/\s+/g, ' ');
    try {
      const auth = window.BB?.token() ? {Authorization: `Bearer ${window.BB.token()}`} : {};   // a logged-in student's game is saved to their account
      const joined = await api(`/rooms/${code}/join`, {method: 'POST', headers: {'Content-Type': 'application/json', ...auth},
        body: JSON.stringify({nickname: name, avatar: picked})});
      sit({pin: code, id: joined.player_id, name, face: picked});
      waiting();
      connect();
    } catch (error) {
      if (/full/i.test(error.message)) go(4);
      else if (/started/i.test(error.message)) go(5);
      else { go(1); $('nameMsg').textContent = error.message; }
    } finally { $('ready').disabled = false; }
  });

  function sit(next){
    seat = next;
    try { next ? sessionStorage.setItem(SEAT, JSON.stringify(next)) : sessionStorage.removeItem(SEAT); } catch (e) {}
  }
  function waiting(){
    Skin.fill($('me'), seat.face);
    $('myName').textContent = seat.name;
    go(3);
  }
  function connect(){
    const ws = new WebSocket(BASE.replace(/^http/, 'ws') + `/rooms/${seat.pin}/ws`);
    socket = ws;
    ws.onopen = () => { ws.send(JSON.stringify({type: 'auth', player_id: seat.id})); connection(true); };
    ws.onmessage = e => { if (socket === ws) handle(JSON.parse(e.data)); };
    ws.onclose = e => {
      if (socket !== ws) return;
      if (e.code === 4409) return;                    // this seat was opened somewhere else
      if (e.code === 4401 || e.code === 4404){ leaveSeat(); return reset(); }
      connection(false);
      setTimeout(() => { if (socket === ws && seat) connect(); }, 1500);
    };
  }
  function leaveSeat(){
    const ws = socket;
    socket = null; sit(null);
    ws?.close();
    layerOff(); mhud.hidden = true;
  }


  /* ----- the extra game modes: a status pill, the pick panel and result cards ----- */
  document.head.append(Object.assign(document.createElement('style'), {textContent: `
#mhud{position:fixed;z-index:450;left:50%;top:max(8px,env(safe-area-inset-top));translate:-50% 0;max-width:calc(100% - 20px);padding:7px 16px;border-radius:999px;background:rgba(20,10,46,.88);color:#fff;font:800 .95rem var(--display);box-shadow:0 4px 0 rgba(0,0,0,.25),0 0 18px rgba(236,72,153,.45);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none}
#mhud.bump{animation:hudBump .5s var(--spring)}@keyframes hudBump{40%{scale:1.15}}
#mlayer{position:fixed;inset:0;z-index:500;display:none;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:64px 16px 20px;overflow:auto;background:radial-gradient(600px 400px at 50% 0,rgba(236,72,153,.5),transparent 70%),rgba(27,10,58,.94);color:#fff;text-align:center}
#mlayer.on{display:flex;animation:mIn .35s var(--spring)}@keyframes mIn{from{opacity:0;scale:.92}}
#mlayer h2{font:800 clamp(1.7rem,7vw,2.4rem)/1.05 var(--display)}#mlayer .msub{max-width:34ch;color:#F5D0FE}
.mopts{display:grid;gap:12px;width:min(420px,100%)}
.mopt{display:flex;align-items:center;gap:14px;text-align:left;border:0;border-radius:18px;padding:14px 16px;color:#fff;cursor:pointer;background:linear-gradient(135deg,var(--a,#A21CAF),var(--b,#DB2777));box-shadow:0 6px 0 var(--e,#701A75);font:inherit;transition:transform .2s var(--spring)}
.mopt:nth-child(1){--a:#7C3AED;--b:#C026D3;--e:#5B21B6}.mopt:nth-child(2){--a:#C026D3;--b:#DB2777;--e:#86198F}.mopt:nth-child(3){--a:#DB2777;--b:#EA580C;--e:#9D174D}.mopt:nth-child(4){--a:#0E7490;--b:#7C3AED;--e:#155E75}
.mopt:hover,.mopt:focus-visible{transform:translateY(-3px) scale(1.02)}.mopt:active{transform:translateY(3px);box-shadow:0 2px 0 var(--e)}
.mopt:disabled{opacity:.6}.mopt .mi{font-size:2.3rem;line-height:1;flex:none}.mopt .mi .skin{height:2.4rem}
.mopt b{display:block;font:800 1.2rem var(--display)}.mopt small{display:block;opacity:.92}
@media (prefers-reduced-motion:no-preference){.mopt .mi{animation:chestBob 2.2s ease-in-out infinite}.mopt:nth-child(2) .mi{animation-delay:-.7s}.mopt:nth-child(3) .mi{animation-delay:-1.4s}@keyframes chestBob{50%{transform:translateY(-5px) rotate(-6deg)}}}
.mpw{display:grid;gap:12px;width:min(380px,100%)}
.mpw input{width:100%;min-height:58px;border:3px solid #F0ABFC;border-radius:16px;background:#fff;color:#1B1033;text-align:center;font:800 1.5rem var(--display);letter-spacing:.08em}
.mpw button{border:0;border-radius:16px;padding:16px;font:800 1.2rem var(--display);color:#fff;background:linear-gradient(90deg,#7C3AED,#DB2777);box-shadow:0 5px 0 #86198F;cursor:pointer}
.mres{display:grid;gap:8px;place-items:center;width:min(420px,100%);padding:26px 20px;border-radius:26px;background:linear-gradient(160deg,var(--a),var(--b));box-shadow:0 8px 0 var(--e),0 0 36px var(--g);animation:mPop .55s var(--spring)}
@keyframes mPop{from{scale:.5;rotate:-5deg;opacity:0}}
.mres.good{--a:#7C3AED;--b:#C026D3;--e:#5B21B6;--g:rgba(192,38,211,.5)}.mres.bad{--a:#475569;--b:#7F1D1D;--e:#1E293B;--g:rgba(0,0,0,.3)}.mres.epic{--a:#F59E0B;--b:#DB2777;--e:#9D174D;--g:rgba(251,191,36,.7)}
.mres .big{font-size:4rem;line-height:1}.mres h2{font-size:2rem}.mres p{color:#fff;opacity:.95;font-weight:600}
.mres .tag{display:inline-block;margin-top:4px;padding:3px 14px;border-radius:999px;font:800 .9rem var(--display);color:#1B1033;background:var(--rc,#fff)}
.mres .fishbox svg{filter:none}.mres .fishbox{animation:fishIn .9s var(--spring)}@keyframes fishIn{from{translate:0 -80px;scale:.2;rotate:-25deg}}
.spk{transform-box:fill-box;transform-origin:center;animation:spk 1.4s ease-in-out infinite}@keyframes spk{50%{scale:1.7;opacity:.4}}
.mtap{margin-top:6px;color:#F5D0FE;font-weight:700}
#mtoast{position:fixed;z-index:520;left:50%;top:56px;translate:-50% 0;max-width:calc(100% - 24px);padding:10px 16px;border-radius:16px;background:#fff;color:#1B1033;font-weight:800;box-shadow:0 6px 0 rgba(0,0,0,.25);display:none;text-align:center}
#mtoast.on{display:block;animation:mIn .35s var(--spring)}#mtoast.bad{background:#FEE2E2;color:#7F1D1D}

/* ---- per-mode themes: #mlayer / #mhud / #mtoast carry data-mode ---- */
[data-mode=crypto_crunch]{--hk:#39FF14;--hk2:#00E5FF;--hkd:#0B3D0B;font-family:ui-monospace,"SF Mono",Menlo,Consolas,monospace}
#mlayer[data-mode=crypto_crunch]{background:repeating-linear-gradient(0deg,rgba(57,255,20,.05) 0 1px,transparent 1px 3px),radial-gradient(700px 420px at 50% 0,rgba(57,255,20,.18),transparent 70%),#020A03;color:var(--hk);text-shadow:0 0 8px rgba(57,255,20,.55)}
#mlayer[data-mode=crypto_crunch] h2{font:700 clamp(1.3rem,6vw,1.9rem)/1.2 ui-monospace,"SF Mono",Menlo,monospace;letter-spacing:.04em;text-transform:uppercase}
#mlayer[data-mode=crypto_crunch] h2::after{content:"█";margin-left:.25em;animation:hkBlink 1s steps(1) infinite}
@keyframes hkBlink{50%{opacity:0}}
#mlayer[data-mode=crypto_crunch] .msub{color:#7CFF6B;font-size:.95rem}
#mlayer[data-mode=crypto_crunch] .msub::before{content:"// "}
#mlayer[data-mode=crypto_crunch] .mopts{gap:10px}
#mlayer[data-mode=crypto_crunch] .mopt{background:rgba(2,20,4,.9);border:1px solid var(--hk);border-radius:6px;box-shadow:0 0 14px rgba(57,255,20,.25),inset 0 0 18px rgba(57,255,20,.07);color:var(--hk);font-family:inherit;padding:13px 14px;position:relative}
#mlayer[data-mode=crypto_crunch] .mopt::before{content:"$";position:absolute;left:8px;top:6px;font-size:.7rem;opacity:.6}
#mlayer[data-mode=crypto_crunch] .mopt:hover,#mlayer[data-mode=crypto_crunch] .mopt:focus-visible{background:rgba(57,255,20,.16);box-shadow:0 0 22px rgba(57,255,20,.55);transform:none}
#mlayer[data-mode=crypto_crunch] .mopt:active{background:var(--hk);color:#020A03;text-shadow:none;transform:none;box-shadow:0 0 28px var(--hk)}
#mlayer[data-mode=crypto_crunch] .mopt b{font:700 1.15rem ui-monospace,"SF Mono",Menlo,monospace;letter-spacing:.03em;word-break:break-all}
#mlayer[data-mode=crypto_crunch] .mopt small{color:#7CFF6B;font-size:.8rem;opacity:.85}
#mlayer[data-mode=crypto_crunch] .mopt .mi{font-size:1.9rem;animation:none;filter:hue-rotate(60deg) saturate(2)}
#mlayer[data-mode=crypto_crunch] .mres{border-radius:8px;padding:0 0 22px;gap:10px;background:#020A03;border:1px solid var(--c,var(--hk));box-shadow:0 0 30px var(--g);overflow:hidden;animation:hkBoot .5s steps(6)}
@keyframes hkBoot{from{opacity:0;clip-path:inset(0 0 100% 0)}}
#mlayer[data-mode=crypto_crunch] .mres::before{content:"root@brainblitz:~# ./result";justify-self:stretch;text-align:left;padding:7px 12px;font-size:.78rem;background:var(--c,var(--hk));color:#020A03;text-shadow:none;font-weight:700}
#mlayer[data-mode=crypto_crunch] .mres.good{--c:#39FF14;--g:rgba(57,255,20,.4)}
#mlayer[data-mode=crypto_crunch] .mres.bad{--c:#FF3B3B;--g:rgba(255,59,59,.45);color:#FF3B3B;text-shadow:0 0 8px rgba(255,59,59,.6)}
#mlayer[data-mode=crypto_crunch] .mres.epic{--c:#00E5FF;--g:rgba(0,229,255,.55);color:#00E5FF;text-shadow:0 0 10px rgba(0,229,255,.7)}
#mlayer[data-mode=crypto_crunch] .mres h2{font-size:1.6rem}#mlayer[data-mode=crypto_crunch] .mres h2::after{content:""}
#mlayer[data-mode=crypto_crunch] .mres p{color:inherit;font-weight:500;padding:0 14px}
#mlayer[data-mode=crypto_crunch] .mres.bad h2,#mlayer[data-mode=crypto_crunch] .mres.epic h2{animation:hkGlitch .9s steps(2) 2}
@keyframes hkGlitch{0%{text-shadow:3px 0 #f0f,-3px 0 #0ff;translate:2px 0}50%{text-shadow:-3px 0 #f0f,3px 0 #0ff;translate:-2px 0}100%{text-shadow:none;translate:0}}
#mlayer[data-mode=crypto_crunch] .mtap{color:#7CFF6B}#mlayer[data-mode=crypto_crunch] .mtap::before{content:"> "}
#mhud[data-mode=crypto_crunch]{background:#020A03;color:var(--hk);border:1px solid var(--hk);border-radius:6px;font:700 .9rem ui-monospace,"SF Mono",Menlo,monospace;box-shadow:0 0 14px rgba(57,255,20,.45);text-shadow:0 0 6px rgba(57,255,20,.6)}
#mtoast[data-mode=crypto_crunch]{background:#020A03;color:var(--hk);border:1px solid var(--hk);border-radius:6px;font-family:ui-monospace,"SF Mono",Menlo,monospace;box-shadow:0 0 16px rgba(57,255,20,.4)}
#mtoast[data-mode=crypto_crunch].bad{color:#FF3B3B;border-color:#FF3B3B;background:#120303;box-shadow:0 0 16px rgba(255,59,59,.45)}
@media (prefers-reduced-motion:reduce){#mlayer[data-mode=crypto_crunch] *{animation:none!important}}
`}));
  const mhud = Object.assign(document.createElement('div'), {id: 'mhud', hidden: true});
  const mlayer = Object.assign(document.createElement('div'), {id: 'mlayer'});
  mlayer.setAttribute('role', 'dialog'); mlayer.setAttribute('aria-modal', 'true'); mlayer.setAttribute('aria-live', 'polite');
  const mtoast = Object.assign(document.createElement('div'), {id: 'mtoast', role: 'status'});
  document.body.append(mhud, mlayer, mtoast);
  let offerTimer = null, lastAction = 0, resultTimer = null, toastTimer = null;
  const make = (tag, cls, text) => Object.assign(document.createElement(tag), {className: cls || '', textContent: text ?? ''});
  const act = choice => { if (socket && socket.readyState === 1){ lastAction = Date.now(); socket.send(JSON.stringify({type: 'mode_action', choice})); } };

  function showHud(h){
    if (!h || !h.line){ mhud.hidden = true; return; }
    if (h.mode) mhud.dataset.mode = mlayer.dataset.mode = mtoast.dataset.mode = h.mode;
    const changed = mhud.textContent !== h.line;
    mhud.hidden = false; mhud.textContent = h.line;
    if (changed){ mhud.classList.remove('bump'); void mhud.offsetWidth; mhud.classList.add('bump'); }
  }
  function layerOff(){ clearTimeout(offerTimer); clearTimeout(resultTimer); mlayer.classList.remove('on'); mlayer.replaceChildren(); }
  function showOffer(offer, now){
    clearTimeout(offerTimer);
    const open = () => {
      const kids = [make('h2', '', offer.title), make('p', 'msub', offer.sub)];
      {
        const list = make('div', 'mopts');
        offer.options.forEach((o, i) => {
          const b = make('button', 'mopt'); b.type = 'button';
          const icon = make('span', 'mi'); o.avatar ? Skin.fill(icon, o.avatar) : icon.textContent = o.icon;
          const text = make('span'); text.append(make('b', '', o.label), make('small', '', o.sub));
          b.append(icon, text);
          b.addEventListener('click', () => { list.querySelectorAll('button').forEach(x => x.disabled = true); b.style.outline = '4px solid #A3E635'; act(i); });
          list.append(b);
        });
        kids.push(list);
      }
      mlayer.replaceChildren(...kids); mlayer.classList.add('on'); mlayer.scrollTop = 0;
    };
    now ? open() : offerTimer = setTimeout(open, 1500);      // let them see ✓ Correct first
  }
  function showResult(r){
    const stay = !r.retry;
    if (r.quiet && mlayer.querySelector('.mopts')) layerOff();   // the password was accepted
    if (r.quiet){                                            // something that happened to them: a small banner
      mtoast.textContent = `${r.icon} ${r.title} ${r.text}`; mtoast.className = 'on ' + r.tone;
      clearTimeout(toastTimer); toastTimer = setTimeout(() => mtoast.classList.remove('on'), 4200);
      return;
    }
    if (r.retry){ mtoast.textContent = `${r.icon} ${r.text}`; mtoast.className = 'on bad'; clearTimeout(toastTimer); toastTimer = setTimeout(() => mtoast.classList.remove('on'), 2600); return; }
    const card = make('div', 'mres ' + r.tone);
    if (r.fish){
      const box = make('div', 'fishbox'); box.innerHTML = window.fishSVG(r.fish, 150); card.append(box);
      const rar = window.MODE_RARITY[r.fish.rarity];
      card.append(make('h2', '', r.fish.name), Object.assign(make('span', 'tag', `${rar.label} · ${r.fish.lbs} lbs`), {style: `--rc:${rar.c}`}));
    } else card.append(make('div', 'big', r.icon), make('h2', '', r.title), make('p', '', r.text));
    const done = make('p', 'mtap', 'Tap to keep playing');
    mlayer.replaceChildren(card, done); mlayer.classList.add('on');
    if (window.fxConfetti && (r.tone === 'epic' || r.fish && ['epic', 'legendary', 'mythic'].includes(r.fish.rarity))) fxConfetti(r.tone === 'epic' ? 90 : 60);
    const close = () => layerOff();
    mlayer.onclick = close;
    clearTimeout(resultTimer); resultTimer = setTimeout(close, 4500);
  }

  function question(event){
    chosen = null; verdict = '';
    layerOff(); mtoast.classList.remove('on');
    openPad();
    newRound();
    shapes.forEach((b, i) => {
      const answer = event.question.answers.find(a => a.index === i);
      b.hidden = !answer;
      b.querySelector('.t').textContent = answer ? answer.text : '';
    });
    // The phone shows the question and each answer's words, not just the shapes
    $('padQ').textContent = event.question.text;
    $('padQ').hidden = !event.question.text;
    $('pad').classList.add('has-text');
    countdown(event.seconds_left ?? event.time_limit_seconds, event.time_limit_seconds);
  }
  // A purely visual countdown: the server's clock decides when time is up
  let tick = null;
  function countdown(left, total){
    clearInterval(tick);
    const box = $('ptime'), bar = $('pbar'), num = $('pnum');
    if (!left || !total){ box.hidden = true; return; }
    box.hidden = false; box.classList.remove('low');
    bar.style.transition = 'none'; bar.style.width = `${Math.min(100, left / total * 100)}%`;
    void bar.offsetWidth;
    bar.style.transition = `width ${left}s linear`; bar.style.width = '0%';
    const end = Date.now() + left * 1000;
    const paint = () => { const s = Math.max(0, Math.ceil((end - Date.now()) / 1000)); num.textContent = `${s}s`; box.classList.toggle('low', s <= 5); if (s <= 0) clearInterval(tick); };
    paint(); tick = setInterval(paint, 250);
  }
  function stopCountdown(){ clearInterval(tick); const box = $('ptime'); if (box) box.hidden = true; }
  function lock(message){
    shapes.forEach((b, i) => { b.disabled = true; b.className = i === chosen ? 'chosen' : 'dim'; });
    $('sent').textContent = message;
  }
  // replaces the demo version, which also reopened the tiles after a few seconds
  pick = button => {
    if (button.disabled || !socket || socket.readyState !== 1) return;
    chosen = shapes.indexOf(button);
    socket.send(JSON.stringify({type: 'answer_submitted', chosen_index: chosen}));
    lock(`${button.getAttribute('aria-label')} sent! Look at the host screen.`);
  };

  function handle(event){
    if (event.type === 'mode_hud') showHud(event);
    if (event.type === 'mode_offer') showOffer(event, Date.now() - lastAction < 6000);
    if (event.type === 'mode_result') showResult(event);
    if (event.type === 'state'){ showHud(event.hud); if (event.offer) showOffer(event.offer, true); }
    if (event.type === 'state' && event.question){
      question(event.question);
      if (event.answered) lock('Answer sent. Look at the host screen.');
    }
    if (event.type === 'question_shown') question(event);
    if (event.type === 'reveal'){
      verdict = event.correct_index === null ? 'Thanks for voting!' : chosen === null ? 'Time’s up!'
        : chosen === event.correct_index ? '✓ Correct!' : 'Not quite. The next one is yours.';
      stopCountdown();
      lock(verdict);
      const pad = $('pad');
      if (event.correct_index !== null && shapes[event.correct_index]){
        shapes[event.correct_index].classList.remove('dim'); shapes[event.correct_index].classList.add('correct');
        pad.classList.remove('is-right', 'is-wrong'); void pad.offsetWidth;
        if (chosen === event.correct_index){ pad.classList.add('is-right'); if (window.fxConfetti) fxConfetti(60); }
        else if (chosen !== null) pad.classList.add('is-wrong');
      }
    }
    if (event.type === 'leaderboard' && verdict){
      const place = event.players.findIndex(p => p.nickname === seat.name);
      if (place >= 0) $('sent').textContent = `${verdict} ${event.players[place].score.toLocaleString('en')} ${event.unit || 'points'}, number ${place + 1}.`;
    }
    if (event.type === 'game_over'){ layerOff(); mhud.hidden = true; finished(); }
  }

  async function finished(){
    const done = seat, ws = socket;
    socket = null; ws?.close();
    stopCountdown();
    closePad();
    waiting();
    try {
      const {you, leaderboard, coins, mode} = await api(`/rooms/${done.pin}/results`, {headers: {'X-Player-Id': done.id}});
      const box = $('phoneResult');
      box.replaceChildren(
        el('p', `You came number ${you.rank} of ${leaderboard.length}`),
        el('p', `${you.score.toLocaleString('en')} ${window.modeUnit ? modeUnit(mode) : 'points'} · ${you.accuracy ?? 0}% accuracy · best streak ${you.best_streak}`),
        el('p', you.badges.map(b => b.earned ? `${b.icon} ${b.name}` : `🔒 ${b.name}`).join('  ')),
        el('p', coins ? `🪙 +${coins} coins added to your account!` : 'Log in as a student next time to earn coins and save your progress.'));
      box.hidden = false;
      title.textContent = 'Game over 🏁';
      prompt.hidden = true;
    } catch (error) { prompt.textContent = 'Game over. Look at the host screen.'; }
    sit(null);
    fit();
  }

  const el = (tag, textContent) => Object.assign(document.createElement(tag), {textContent});
  const panel = $('waiting'), title = panel.querySelector('h2'), prompt = panel.querySelector('p');
  $('myName').after(Object.assign(document.createElement('div'), {id: 'phoneResult', hidden: true}));
  const quit = () => {
    leaveSeat();
    $('phoneResult').hidden = true;
    title.textContent = 'You’re in! 🎉';
    prompt.textContent = 'See your name on the screen?';
    prompt.hidden = false;
    shapes.forEach(b => b.hidden = false);
  };
  [$('leave'), $('padLeave'), ...document.querySelectorAll('.retry')].forEach(b => b.addEventListener('click', quit));

  // A locked or reloaded phone comes back to the same seat
  if (seat){ code = seat.pin; nick.value = seat.name; picked = seat.face; waiting(); connect(); }

  // Coming from a student's home page: the PIN is in the address, and their name is a good default nickname
  addEventListener('load', async () => {
    const user = window.BB && await window.BB.check();
    if (user && user.role === 'student' && !nick.value) nick.value = user.name.slice(0, 20);
    const pin = new URLSearchParams(location.search).get('pin');
    if (!seat && /^\d{6}$/.test(pin || '')){ fill(0, pin); $('pinForm').requestSubmit(); }
  });
})();
