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
      code = pin; wear(room.mode); pinError(''); go(1);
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
    $('shopLink').hidden = !(window.BB?.user()?.role === 'student');       // students can shop while they wait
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
[data-mode=crypto_crunch]{--hk:#39FF14;--hk2:#B6FFA6;--hkd:#0B3D0B;font-family:ui-monospace,"SF Mono",Menlo,Consolas,monospace}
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
#mlayer[data-mode=crypto_crunch] .mopt .mi{font-size:1.9rem;animation:none}
#mlayer[data-mode=crypto_crunch] .mres{border-radius:8px;padding:0 0 22px;gap:10px;background:#020A03;border:1px solid var(--c,var(--hk));box-shadow:0 0 30px var(--g);overflow:hidden;animation:hkBoot .5s steps(6)}
@keyframes hkBoot{from{opacity:0;clip-path:inset(0 0 100% 0)}}
#mlayer[data-mode=crypto_crunch] .mres::before{content:"root@brainblitz:~# ./result";justify-self:stretch;text-align:left;padding:7px 12px;font-size:.78rem;background:var(--c,var(--hk));color:#020A03;text-shadow:none;font-weight:700}
#mlayer[data-mode=crypto_crunch] .mres.good{--c:#39FF14;--g:rgba(57,255,20,.4)}
#mlayer[data-mode=crypto_crunch] .mres.bad{--c:#39FF14;--g:rgba(57,255,20,.2);color:#39FF14;border-style:dashed;text-shadow:0 0 8px rgba(57,255,20,.6)}
#mlayer[data-mode=crypto_crunch] .mres.epic{--c:#B6FFA6;--g:rgba(182,255,166,.55);color:#B6FFA6;text-shadow:0 0 10px rgba(182,255,166,.7)}
#mlayer[data-mode=crypto_crunch] .mres h2{font-size:1.6rem}#mlayer[data-mode=crypto_crunch] .mres h2::after{content:""}
#mlayer[data-mode=crypto_crunch] .mres p{color:inherit;font-weight:500;padding:0 14px}
#mlayer[data-mode=crypto_crunch] .mres.bad h2,#mlayer[data-mode=crypto_crunch] .mres.epic h2{animation:hkGlitch .9s steps(2) 2}
@keyframes hkGlitch{0%{text-shadow:3px 0 #39FF14,-3px 0 #0B6B2B;translate:2px 0}50%{text-shadow:-3px 0 #39FF14,3px 0 #0B6B2B;translate:-2px 0}100%{text-shadow:none;translate:0}}
#mlayer[data-mode=crypto_crunch] .mtap{color:#7CFF6B}#mlayer[data-mode=crypto_crunch] .mtap::before{content:"> "}
#mhud[data-mode=crypto_crunch]{background:#020A03;color:var(--hk);border:1px solid var(--hk);border-radius:6px;font:700 .9rem ui-monospace,"SF Mono",Menlo,monospace;box-shadow:0 0 14px rgba(57,255,20,.45);text-shadow:0 0 6px rgba(57,255,20,.6)}
#mtoast[data-mode=crypto_crunch]{background:#020A03;color:var(--hk);border:1px solid var(--hk);border-radius:6px;font-family:ui-monospace,"SF Mono",Menlo,monospace;box-shadow:0 0 16px rgba(57,255,20,.4)}
#mtoast[data-mode=crypto_crunch].bad{color:#39FF14;border-style:dashed;border-color:#39FF14;background:#020A03;box-shadow:0 0 16px rgba(57,255,20,.45)}
@media (prefers-reduced-motion:reduce){#mlayer[data-mode=crypto_crunch] *{animation:none!important}}
`}));
  const mhud = Object.assign(document.createElement('div'), {id: 'mhud', hidden: true});
  const mlayer = Object.assign(document.createElement('div'), {id: 'mlayer'});
  mlayer.setAttribute('role', 'dialog'); mlayer.setAttribute('aria-modal', 'true'); mlayer.setAttribute('aria-live', 'polite');
  const mtoast = Object.assign(document.createElement('div'), {id: 'mtoast', role: 'status'});
  document.body.append(mhud, mlayer, mtoast);
  let offerTimer = null, lastAction = 0, resultTimer = null, toastTimer = null;
  const make = (tag, cls, text) => Object.assign(document.createElement(tag), {className: cls || '', textContent: text ?? ''});
  // The phone wears the host's chosen mode (themes.css) from the moment it knows the PIN's game
  const wear = mode => { if (mode && mode !== 'classic') document.body.dataset.mode = mode; else delete document.body.dataset.mode; };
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
    if (offer.step === 'play'){                       // a game to play, not a list to pick from
      const m = document.body.dataset.mode;
      if (window.Arcade?.has(m)){ Arcade.enter(m, {avatar: seat?.face}); Arcade.offer(offer, act, offer.game === 'cast' || now && !lastAction ? 0 : 1300); }
      else act({});
      return;
    }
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

  // Crypto Crunch: a short "jacking in" sequence before the first question
  function boot(){
    const box = Object.assign(document.createElement('pre'), {id: 'boot'});
    box.style.cssText = 'position:fixed;inset:0;z-index:700;margin:0;padding:22vh 8vw;background:#020A03;color:#39FF14;font:700 1.05rem/1.9 ui-monospace,Menlo,monospace;text-shadow:0 0 8px rgba(57,255,20,.6);white-space:pre-wrap;pointer-events:none';
    document.body.append(box);
    const lines = ['> ssh root@mainframe', '> bypassing firewall ........ OK', '> mounting wallet ........... OK', '> cracking ice .............. OK', '> ACCESS GRANTED', '> hack the planet_'];
    lines.forEach((line, i) => setTimeout(() => { box.textContent += line + '\n'; }, i * 230));
    setTimeout(() => box.remove(), lines.length * 230 + 350);
  }
  function question(event){
    if (event.index === 0 && document.body.dataset.mode === 'crypto_crunch' && !document.getElementById('boot') && !question.booted){ question.booted = true; boot(); }
    chosen = null; verdict = '';
    layerOff(); mtoast.classList.remove('on');
    const arcade = document.body.dataset.mode;
    if (window.Arcade?.has(arcade)){ Arcade.enter(arcade, {avatar: seat?.face}); Arcade.tell({type: 'progress', index: event.index, total: event.total}); Arcade.question(); }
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

  function showVerdict(correctIndex){
    stopCountdown();
    lock(verdict);
    const pad = $('pad');
    if (correctIndex !== null && correctIndex !== undefined && shapes[correctIndex]){
      shapes[correctIndex].classList.remove('dim'); shapes[correctIndex].classList.add('correct');
      pad.classList.remove('is-right', 'is-wrong'); void pad.offsetWidth;
      if (chosen === correctIndex){ pad.classList.add('is-right'); if (window.fxConfetti) fxConfetti(60); }
      else if (chosen !== null) pad.classList.add('is-wrong');
    }
  }
  function showFinishedWaiting(score){
    window.Arcade?.leave();
    clearTimeout(offerTimer); clearTimeout(resultTimer);
    const card = make('div', 'mres good');
    card.append(make('div', 'big', '🏁'), make('h2', '', 'You finished!'),
      make('p', '', `${Number(score || 0).toLocaleString('en')} so far. Waiting for the others…`));
    mlayer.replaceChildren(card); mlayer.classList.add('on'); mlayer.onclick = null;
  }

  function handle(event){
    if (event.type === 'mode_hud') showHud(event);
    if (event.type === 'mode_offer') showOffer(event, Date.now() - lastAction < 6000);
    if (event.type === 'mode_result') showResult(event);
    if (event.type === 'hooked') Arcade.tell(event);
    if (event.type === 'state' && event.status === 'lobby') wearEquipped();
    if (event.type === 'state'){ wear(event.mode); showHud(event.hud); }
    if (event.type === 'state' && event.question){
      question(event.question);
      if (event.answered) lock('Answer sent. Look at the host screen.');
    }
    if (event.type === 'state'){                   // a pick or the finish line that was waiting when they reconnected
      if (event.offer) showOffer(event.offer, true);
      if (event.done) showFinishedWaiting(event.you?.score);
    }
    if (event.type === 'question_shown') question(event);
    if (event.type === 'reveal'){
      verdict = event.correct_index === null ? 'Thanks for voting!' : chosen === null ? 'Time’s up!'
        : chosen === event.correct_index ? '✓ Correct!' : 'Not quite. The next one is yours.';
      showVerdict(event.correct_index);
      if (event.correct_index !== null && chosen === event.correct_index && document.body.dataset.mode === 'blitz_racer' && window.Arcade?.has('blitz_racer')) Arcade.offer({game: 'nitro'}, act, 1100);
    }
    if (event.type === 'paced_result'){          // self-paced modes: told straight away, the next question follows by itself
      verdict = event.correct === null ? 'Time’s up!' : event.correct ? `✓ Correct! +${event.points}` : 'Not quite. Here comes the next one…';
      showVerdict(event.correct_index);
      window.Arcade?.verdict(event.correct, event);
    }
    if (event.type === 'player_finished') showFinishedWaiting(event.score);
    if (event.type === 'leaderboard' && verdict){
      const place = event.players.findIndex(p => p.nickname === seat.name);
      if (place >= 0) $('sent').textContent = `${verdict} ${event.players[place].score.toLocaleString('en')} ${event.unit || 'points'}, number ${place + 1}.`;
    }
    if (event.type === 'game_over'){ window.Arcade?.leave(); layerOff(); mhud.hidden = true; finished(); }
  }

  // Back from the shop: wear the skin they equipped there (lobby only, the server checks they own it)
  async function wearEquipped(){
    const user = window.BB && await window.BB.check();
    if (!user || user.role !== 'student' || !user.skin || !seat || user.skin === seat.face) return;
    try {
      await api(`/rooms/${seat.pin}/avatar`, {method: 'POST', headers: {'Content-Type': 'application/json', 'X-Player-Id': seat.id,
        Authorization: `Bearer ${window.BB.token()}`}, body: JSON.stringify({avatar: user.skin})});
      seat.face = user.skin; sit(seat); Skin.fill($('me'), seat.face);
    } catch (e) {}
  }

  /* ----- the game-over screen: your place and the coins you won ----- */
  document.head.append(Object.assign(document.createElement('style'), {textContent: `
#endcard{position:fixed;inset:0;z-index:600;display:none;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px 16px;overflow:auto;text-align:center;color:#fff;background:radial-gradient(600px 420px at 50% 0,rgba(251,191,36,.35),transparent 70%),var(--t-layer,#1B0A3A);font-family:var(--t-font,inherit)}
#endcard.on{display:flex;animation:mIn .5s var(--spring)}
#endcard .medal{font-size:6rem;line-height:1;animation:medalIn .9s var(--spring)}@keyframes medalIn{from{scale:.2;rotate:-40deg;opacity:0}}
#endcard h2{font:800 clamp(2rem,9vw,3rem)/1.05 var(--display);color:var(--t-accent,#FDE047)}
#endcard .of{opacity:.9;font-weight:700}
#endcard .coins{display:flex;align-items:center;gap:10px;padding:12px 26px;border-radius:999px;background:#FEF3C7;color:#78350F;font:800 2rem var(--display);box-shadow:0 6px 0 #B45309;animation:coinPop .7s .5s var(--spring) both}
@keyframes coinPop{from{scale:.3;opacity:0}}
#endcard .stats{display:flex;flex-wrap:wrap;gap:8px 18px;justify-content:center;font-weight:700;opacity:.95}
#endcard .row{display:flex;flex-wrap:wrap;gap:12px;justify-content:center;margin-top:8px}
#endcard .nudge{max-width:30ch;opacity:.9}
`}));
  const endcard = Object.assign(document.createElement('div'), {id: 'endcard'});
  endcard.setAttribute('role', 'dialog'); endcard.setAttribute('aria-modal', 'true'); endcard.setAttribute('aria-label', 'Game over');
  document.body.append(endcard);
  const ordinal = n => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
  const button = (label, cls, onclick, href) => {
    const b = Object.assign(document.createElement(href ? 'a' : 'button'), {className: 'btn ' + cls, textContent: label});
    if (href) b.href = href; else { b.type = 'button'; b.onclick = onclick; }
    return b;
  };

  async function finished(){
    const done = seat, ws = socket;
    socket = null; ws?.close();
    stopCountdown();
    closePad(); layerOff(); mhud.hidden = true;
    waiting();
    let data = null;
    try { data = await api(`/rooms/${done.pin}/results`, {headers: {'X-Player-Id': done.id}}); } catch (error) {}
    sit(null);
    fit();
    if (!data){ prompt.textContent = 'Game over. Look at the host screen.'; return; }
    const {you, leaderboard, coins, mode} = data, total = leaderboard.length;
    const medal = {1: '🥇', 2: '🥈', 3: '🥉'}[you.rank] || '🏁';
    const unit = window.modeUnit ? modeUnit(mode) : 'points';
    const kids = [make('div', 'medal', medal), make('h2', '', you.rank === 1 ? 'You won!' : `${ordinal(you.rank)} place`),
      make('p', 'of', `${ordinal(you.rank)} out of ${total} player${total === 1 ? '' : 's'}`)];
    if (coins){
      const amount = make('b', '', '0'), pill = make('div', 'coins'); pill.append(make('span', '', '🪙'), make('span', '', '+'), amount, make('span', '', ' coins'));
      kids.push(pill, make('p', 'nudge', 'Added to your account. Spend them in the Shop!'));
      const start = performance.now();                                   // count up to the prize
      const tick = now => { const t = Math.min((now - start) / 1200, 1); amount.textContent = Math.round(coins * t); if (t < 1) requestAnimationFrame(tick); };
      setTimeout(() => requestAnimationFrame(tick), 500);
    } else kids.push(make('p', 'nudge', 'Log in as a student next time to win 50 to 100 coins a game and keep your progress.'));
    kids.push(make('div', 'stats', ''));
    kids[kids.length - 1].append(make('span', '', `${you.score.toLocaleString('en')} ${unit}`), make('span', '', `${you.accuracy ?? 0}% accuracy`), make('span', '', `best streak ${you.best_streak}`));
    kids.push(make('p', '', you.badges.filter(b => b.earned).map(b => `${b.icon} ${b.name}`).join('  ')));
    const row = make('div', 'row');
    if (coins) row.append(button('🛍️ Shop', 'lime', null, 'shop.html'));
    else row.append(button('Log in', 'lime', null, 'login.html?next=index.html'));
    row.append(button('Play another game', 'white', () => { endcard.classList.remove('on'); quit(); }));
    kids.push(row);
    endcard.replaceChildren(...kids); endcard.classList.add('on');
    if (window.fxConfetti && you.rank <= 3) fxConfetti(you.rank === 1 ? 140 : 70);
  }

  const el = (tag, textContent) => Object.assign(document.createElement(tag), {textContent});
  const panel = $('waiting'), title = panel.querySelector('h2'), prompt = panel.querySelector('p');
  $('myName').after(Object.assign(document.createElement('div'), {id: 'phoneResult', hidden: true}));
  const quit = () => {
    leaveSeat(); wear(null); window.Arcade?.leave(); endcard.classList.remove('on'); question.booted = false;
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
