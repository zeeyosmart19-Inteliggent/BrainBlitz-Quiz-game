// Connects the host screens to the server. Does nothing in demo mode (no address in config.js).
(() => {
  const BASE = (window.BRAINBLITZ_API || '').replace(/\/+$/, '');
  if (!BASE) return;
  const TOKEN = 'brainblitz-token';
  let token = null;
  try { token = localStorage.getItem(TOKEN); } catch (e) {}   // shared with the login page
  let pin = null, socket = null, roomMode = null, generation = 0;
  let current = null, shown = null, board = [], order = [], final = null, raceClock = null, revealed = false;
  const rows = new Map();
  let boardInfo = null, boardUnit = '';
  let pacedGame = false;                       // self-paced modes: the host watches a live board instead of questions

  /* ----- page additions ----- */
  document.head.append(el('style', {textContent: `
#liveNote{position:fixed;z-index:40;left:50%;translate:-50% 0;bottom:96px;max-width:calc(100% - 32px);padding:12px 20px;border-radius:var(--radius);background:var(--night);color:#fff;font-weight:700;box-shadow:var(--shadow-lift)}
#raceQ{flex:none;width:100%;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px 20px;padding:0 16px;color:#fff}
#rqText{font:800 clamp(1.3rem,2.6vw,2.2rem)/1.15 var(--display)}
#rqAnswers{list-style:none;display:flex;flex-wrap:wrap;justify-content:center;gap:8px;flex-basis:100%}
#rqAnswers li{padding:6px 16px;border-radius:var(--radius-btn);background:var(--c);color:var(--on);font-weight:700}
#rqAnswers li.faded{opacity:.3}
#rqSecs{font:800 1.8rem var(--display);color:var(--lime);min-width:2ch;text-align:center}`}));
  const note = text => {
    $('liveNote').textContent = text; $('liveNote').hidden = !text;
    clearTimeout(note.timer); note.timer = setTimeout(() => $('liveNote').hidden = true, 5000);
  };
  document.body.append(el('p', {id:'liveNote', role:'status', hidden:true}));
  $('positions').before(el('div', {id:'raceQ', hidden:true},
    el('b', {id:'rqSecs'}), el('p', {id:'rqText'}), el('span', {id:'rqCount'}),
    el('button', {id:'rqNext', type:'button', className:'btn lime', hidden:true}), el('ul', {id:'rqAnswers'})));

  /* ----- talking to the server ----- */
  async function api(path, {method = 'GET', body, raw} = {}){
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body) headers['Content-Type'] = 'application/json';
    let res;
    try { res = await fetch(BASE + path, {method, headers, body: body && JSON.stringify(body)}); }
    catch (e) { throw new Error('Can’t reach the server. Check your connection.'); }
    if (!res.ok){
      if (res.status === 401 && token && token !== guestToken) remember(null);
      const detail = (await res.json().catch(() => ({}))).detail;
      throw Object.assign(new Error(Array.isArray(detail) ? detail[0].msg.replace(/^Value error, /, '') : detail || 'Something went wrong.'), {status: res.status});
    }
    return raw ? res : res.json();
  }
  function remember(value){
    token = value;
    try { value ? localStorage.setItem(TOKEN, value) : localStorage.removeItem(TOKEN); } catch (e) {}
  }
  // Anyone can host, no account needed (like Kahoot and Blooket). A logged-in teacher hosts as themselves;
  // everyone else gets a throwaway guest account that lasts as long as this tab.
  const GUEST = 'brainblitz-guest';
  let guestToken = null;
  try { guestToken = sessionStorage.getItem(GUEST); } catch (e) {}
  async function signedIn(){
    for (const candidate of [token, guestToken]){
      if (!candidate) continue;
      const wasGuest = candidate === guestToken && candidate !== token;
      token = candidate;
      try { if ((await api('/me')).role === 'teacher') return true; }
      catch (error) { if (error.status !== 401) throw error; }
      if (wasGuest) guestToken = null;
    }
    token = null;
    const made = await api('/guest', {method:'POST'});
    guestToken = token = made.access_token;
    try { sessionStorage.setItem(GUEST, guestToken); } catch (e) {}
    return true;
  }
  // My Quizzes stays in this browser; hosting sends the server a copy
  async function upload(){
    if (quiz.questions.some(item => item.type === 'quiz' && item.correct.filter(Boolean).length > 1))
      throw new Error('Online games allow one correct answer per question. Untick the extras.');
    const body = {title: quiz.title, cover_color: quiz.colour, visibility: quiz.visibility, questions: quiz.questions.map(item => {
      const tf = item.type === 'tf', answers = tf ? ['True','False'] : item.answers;
      return {text: item.text, type: tf ? 'true_false' : item.type, answers,
        correct_index: item.type === 'poll' ? null : tf ? item.tf : item.correct.findIndex((on, i) => on && answers[i].trim()),
        time_limit_seconds: item.time, points_mode: item.points === 2 ? 'double' : 'standard'};
    })};
    if (quiz.serverId){
      try { return (await api(`/quizzes/${quiz.serverId}`, {method:'PUT', body})).id; }
      catch (error) { if (![404, 409].includes(error.status)) throw error; }
    }
    quiz.serverId = (await api('/quizzes', {method:'POST', body})).id;
    save();
    return quiz.serverId;
  }

  function disconnect(){ const ws = socket; socket = null; ws?.close(); }
  function leave(){
    generation++;
    pacedGame = false; $('next').hidden = false;
    const room = pin;
    pin = null;
    disconnect();
    clearInterval(raceClock);
    if (room) api(`/rooms/${room}/end`, {method:'POST'}).catch(error => note(error.message));
  }
  function connect(){
    const room = pin, ws = new WebSocket(BASE.replace(/^http/, 'ws') + `/rooms/${room}/ws`);
    socket = ws;
    ws.onopen = () => ws.send(JSON.stringify({type:'auth', token}));
    ws.onmessage = e => { if (socket === ws) handle(JSON.parse(e.data)); };
    ws.onclose = e => {
      if (socket !== ws || pin !== room) return;
      if (e.code === 4401 || e.code === 4404) return note('This game can’t be reached any more.');
      note('Reconnecting…');
      setTimeout(() => { if (socket === ws && pin === room) connect(); }, 1500);
    };
  }
  function arrive(p){
    if (gameState === 'race'){
      if (!race.racers.some(r => r.name === p.nickname)) addLateRacer({name: p.nickname, face: p.avatar, car: p.car});
      return;
    }
    if (roster.some(r => r.name === p.nickname)) return;
    roster.push({name: p.nickname, face: p.avatar, car: p.car});
    players = roster.length;
    if (gameState === 'lobby'){
      const li = el('li', {className:'player'}, Skin.span(p.avatar), p.nickname);
      li.dataset.name = p.nickname;
      $('players').append(li);
    }
    updateCount();
  }
  function handle(event){
    const type = event.type;
    if (type === 'state'){
      event.players.forEach(arrive);
      if (event.paced && !pacedGame){ pacedGame = true; current = {index: 0, total: 1}; setState('leaderboard'); }
      if (event.question && current?.index !== event.question.index) ask(event.question);
    }
    if (type === 'paced_start'){ pacedGame = true; current = {index: 0, total: event.total}; setState('leaderboard'); }
    if (type === 'game_over' && event.game_result_id && pin) finish(event.game_result_id);
    if (type === 'player_joined') arrive(event);
    if (type === 'player_avatar'){          // someone wore a new skin in the lobby
      const mine = roster.find(r => r.name === event.nickname); if (mine) mine.face = event.avatar;
      const li = [...$('players').children].find(x => x.dataset.name === event.nickname);
      if (li) li.firstChild.replaceWith(Skin.span(event.avatar));
    }
    if (type === 'player_reconnecting' && ['lobby', 'question', 'reveal', 'leaderboard', 'race'].includes(gameState)) note(`${event.nickname} is reconnecting…`);
    if (type === 'player_reconnected') note(`${event.nickname} is back`);
    if (type === 'question_shown') ask(event);
    if (type === 'answer_count'){
      $('answered').textContent = event.answered; $('total').textContent = event.players;
      $('rqCount').textContent = `${event.answered} of ${event.players} answered`;
    }
    if (type === 'leaderboard'){
      board = event.players; boardInfo = event.info || null; boardUnit = event.unit || ''; paintInfo();
      if (pacedGame && gameState === 'leaderboard') showBoard();
    }
    if (type === 'mode_feed') feed(event);
    if (type === 'reveal') reveal(event);
    if (type === 'player_answered' && gameState === 'race'){
      const i = race.racers.findIndex(r => r.name === event.nickname);
      // the server's distance is the truth: 500 is the finish line
      if (i >= 0) markAnswer(i, event.correct, event.used, event.position >= 500 ? 1 : event.position / 500 - race.racers[i].at);
    }
    if (type === 'race_over' && gameState === 'race'){
      race.over = true;
      showBanner('Race over!', event.reason === 'all_finished' ? 'Every car finished' : 'Out of questions', false);
      nextButton();
    }
  }


  /* ----- the extra game modes: a status bar (boss, teams, who is left) and a live feed of big moments ----- */
  document.head.append(el('style', {textContent: `
#mbar{position:fixed;z-index:35;left:50%;translate:-50% 0;bottom:16px;display:none;gap:14px;align-items:center;justify-content:center;padding:8px 20px;border-radius:999px;background:rgba(20,10,46,.9);color:#fff;font:800 1.05rem var(--display);box-shadow:0 5px 0 rgba(0,0,0,.25),0 0 22px rgba(236,72,153,.45);max-width:calc(100% - 24px)}
#mbar.on{display:flex}
#mbar .hp{position:relative;width:min(46vw,420px);height:22px;border-radius:99px;background:rgba(255,255,255,.18);overflow:hidden}
#mbar .hp i{position:absolute;inset:0 auto 0 0;border-radius:99px;background:linear-gradient(90deg,#F43F5E,#F97316);transition:width .8s var(--spring)}
#mbar .tm{padding:4px 14px;border-radius:99px}#mbar .tm.red{background:#BE123C}#mbar .tm.blue{background:#1D4ED8}
#mfeed{position:fixed;z-index:35;left:16px;bottom:76px;display:none;flex-direction:column;gap:8px;max-width:min(380px,calc(100% - 32px));pointer-events:none}
#mfeed.on{display:flex}
#mfeed li{list-style:none;display:flex;gap:10px;align-items:center;padding:10px 14px;border-radius:16px;background:rgba(20,10,46,.92);color:#fff;font-weight:700;box-shadow:0 5px 0 rgba(0,0,0,.25);animation:feedIn .5s var(--spring)}
#mfeed li.epic{background:linear-gradient(120deg,#B45309,#DB2777);box-shadow:0 5px 0 #7C2D12,0 0 24px rgba(251,191,36,.6)}
#mfeed li.bad{background:rgba(127,29,29,.92)}
#mfeed li svg{flex:none}
#mfeed[data-mode=crypto_crunch] li,#mbar[data-mode=crypto_crunch]{background:#020A03;color:#39FF14;border:1px solid #39FF14;border-radius:6px;font-family:ui-monospace,"SF Mono",Menlo,monospace;box-shadow:0 0 14px rgba(57,255,20,.4);text-shadow:0 0 6px rgba(57,255,20,.6)}
#mfeed[data-mode=crypto_crunch] li::before{content:">";opacity:.7}
#mfeed[data-mode=crypto_crunch] li.epic{color:#B6FFA6;border-color:#B6FFA6;box-shadow:0 0 22px rgba(182,255,166,.6);text-shadow:0 0 8px rgba(182,255,166,.7)}
#mfeed[data-mode=crypto_crunch] li.bad{color:#39FF14;border-color:#39FF14;background:#020A03;box-shadow:0 0 14px rgba(57,255,20,.4)}
@keyframes feedIn{from{opacity:0;translate:-40px 0;scale:.9}}`}));
  const mbar = el('div', {id:'mbar', role:'status'}), mfeed = el('ul', {id:'mfeed', ariaLive:'polite'});
  document.body.append(mbar, mfeed);
  const MODES_NEW = () => window.MODE_BY_ID && gameMode && !['classic', 'blitz_racer'].includes(gameMode);
  function syncPanels(){
    const live = !!pin && MODES_NEW() && ['question', 'reveal', 'leaderboard'].includes(gameState);
    mbar.dataset.mode = mfeed.dataset.mode = gameMode || '';
    mbar.classList.toggle('on', live && !!boardInfo); mfeed.classList.toggle('on', live);
  }
  setInterval(syncPanels, 400);
  function paintInfo(){
    const i = boardInfo;
    if (!i){ mbar.replaceChildren(); return; }
    if (i.kind === 'boss'){
      const bar = el('div', {className:'hp'}, el('i'));
      bar.firstChild.style.width = `${Math.max(0, i.hp / i.max * 100)}%`;
      mbar.replaceChildren(el('span', {textContent:'🐲 Boss'}), bar, el('span', {textContent: i.hp > 0 ? `${i.hp} / ${i.max}` : 'DEFEATED!'}));
    } else if (i.kind === 'teams'){
      mbar.replaceChildren(...i.teams.map(t => el('span', {className:`tm ${t.id}`, textContent: `${t.name}: ${t.score.toLocaleString('en')}`})));
    } else if (i.kind === 'alive'){
      mbar.replaceChildren(el('span', {textContent: `${gameMode === 'tower_defense' ? '🏰 Castles standing' : '🫧 Still standing'}: ${i.alive} of ${i.total}`}));
    }
    syncPanels();
  }
  function feed(event){
    const li = el('li', {className: event.tone || ''});
    if (event.fish) li.append(Object.assign(el('span'), {innerHTML: window.fishSVG(event.fish, 46)}));
    else li.append(el('span', {textContent: event.icon, ariaHidden:'true'}));
    li.append(el('span', {textContent: event.text}));
    mfeed.append(li);
    while (mfeed.children.length > 4) mfeed.firstChild.remove();
    setTimeout(() => li.remove(), 9000);
  }

  /* ----- lobby ----- */
  openLobby = async () => {
    leave();
    const mine = generation;
    players = 0; roster = []; waiting = []; order = []; board = []; current = null; rows.clear();
    $('players').replaceChildren(); $('ranks').replaceChildren(); $('pin').textContent = '··· ···'; $('qr').innerHTML = '<span aria-hidden="true">📱</span>Scan to join'; $('qrcap').textContent = '';
    updateCount();
    try {
      if (!await signedIn()) return setState('editor');
      const quiz_id = await upload();
      const made = await api('/rooms', {method:'POST', body: {quiz_id, mode: gameMode}});
      if (mine !== generation || gameState !== 'lobby') return api(`/rooms/${made.pin}/end`, {method:'POST'});
      pin = made.pin; roomMode = made.mode;
      $('pin').textContent = `${pin.slice(0, 3)} ${pin.slice(3)}`;
      const room = pin;
      BBQR.show($('qr'), $('qrcap'), room, () => pin === room);
      connect();
    } catch (error) { note(error.message); setState('editor'); }
  };
  updateCount = () => {
    $('count').textContent = players;
    $('noun').textContent = players === 1 ? 'player' : 'players';
    const short = MIN_PLAYERS - players;
    $('start').disabled = short > 0;
    $('need').textContent = short > 0 ? `Waiting for ${short} more player${short === 1 ? '' : 's'} to start` : 'Everyone in? Press Start.';
  };
  function instead(id, action){
    $(id).addEventListener('click', e => { e.stopImmediatePropagation(); action().catch(error => note(error.message)); }, true);
  }
  instead('start', () => api(`/rooms/${pin}/start`, {method:'POST'}));
  ['closeRace', 'closeLobby'].forEach(id => $(id).addEventListener('click', leave, true));
  // Ending a self-paced game early still shows the podium and the report
  $('endGame').addEventListener('click', async e => {
    if (!pacedGame) return leave();
    e.stopImmediatePropagation();
    try { await finish((await api(`/rooms/${pin}/end`, {method:'POST'})).game_result_id); } catch (error) { note(error.message); }
  }, true);

  /* ----- questions ----- */
  function ask(event){
    current = event; shown = null; revealed = false;
    if (gameMode !== 'blitz_racer') return setState('question');
    if (gameState !== 'race') setState('race');
    askRace(event);
  }
  const countdown = (seconds, paint) => {
    const end = performance.now() + seconds * 1000;
    const step = () => paint(Math.max((end - performance.now()) / 1000, 0));
    step();
    return setInterval(step, 100);
  };
  startQuestion = () => {
    const {question, index, total, time_limit_seconds, seconds_left} = current;
    game = {index, list: {length: total}};
    round = {mine: 0, options: []};          // the host doesn't answer, so keys 1–4 do nothing
    showProgress();
    $('pause').hidden = $('skip').hidden = true;
    $('qtext').textContent = question.text;
    const image = quiz.questions[index]?.image;
    $('qimg').hidden = !image;
    if (image) $('qimg').src = image;
    $('total').textContent = players; $('answered').textContent = 0;
    $('live').hidden = false; $('chart').hidden = true; $('verdict').textContent = '';
    $('tiles').replaceChildren(...question.answers.map(a => {
      const colour = COLOURS[a.index];
      const tile = el('button', {type:'button', className:'tile', tabIndex: -1},
        el('span', {className:'shape', textContent: colour.shape, ariaHidden:'true'}),
        el('span', {className:'label', textContent: a.text}));
      tile.style.setProperty('--c', colour.c); tile.style.setProperty('--on', colour.on); tile.style.setProperty('--edge', colour.edge);
      tile.dataset.i = a.index;
      return tile;
    }));
    $('arc').style.strokeDasharray = ARC;
    clock = countdown(seconds_left, left => {
      $('arc').style.strokeDashoffset = ARC * (1 - left / time_limit_seconds);
      $('secs').textContent = Math.ceil(left);
      $('ring').classList.toggle('urgent', left <= 5);
    });
    setTimeout(() => $('qtext').focus());
  };
  function reveal(event){
    shown = event; revealed = true;
    if (gameState === 'race') return revealRace(event);
    if (gameState === 'question') setState('reveal');
  }
  showReveal = () => {
    const {correct_index, counts} = shown, poll = correct_index === null;
    const most = Math.max(...counts, 1);
    $('live').hidden = true; $('chart').hidden = false;
    $('pause').hidden = $('skip').hidden = true;
    $('chart').replaceChildren(...current.question.answers.map(a => {
      const colour = COLOURS[a.index], right = a.index === correct_index;
      const bar = el('i'); bar.style.height = `${Math.round(counts[a.index] / most * 150)}px`;
      const li = el('li', {}, el('b', {textContent: counts[a.index]}), bar, el('span', {textContent: colour.shape + (right ? ' ✓' : '')}));
      li.style.setProperty('--c', colour.c); li.style.setProperty('--on', colour.on);
      li.setAttribute('aria-label', `${a.text}: ${counts[a.index]}${right ? ', correct' : ''}`);
      return li;
    }));
    if (!poll) [...$('tiles').children].forEach(t => t.classList.add(+t.dataset.i === correct_index ? 'right' : 'faded'));
    $('verdict').textContent = poll ? 'Here’s how everyone voted' : 'Here’s how everyone answered';
    later(() => setState('leaderboard'), 3500);
  };
  showBoard = () => {
    if (pacedGame) $('next').hidden = true;
    const after = board.map(b => {
      let p = rows.get(b.nickname);
      if (!p){
        p = {name: b.nickname, shown: 0, row: el('li', {className:'rank'}, el('span', {className:'place'}),
          Skin.span(b.avatar, 'face'), el('span', {className:'who', textContent: b.nickname}), el('span', {className:'pts'}))};
        rows.set(b.nickname, p);
        $('ranks').append(p.row);
      }
      p.score = b.score;
      p.row.querySelector('.who').textContent = b.extra ? `${b.nickname}  ${b.extra}` : b.nickname;
      return p;
    });
    const before = [...order.filter(p => after.includes(p)), ...after.filter(p => !order.includes(p))];
    const paint = () => before.forEach(p => p.row.querySelector('.pts').textContent = p.shown.toLocaleString('en') + (boardUnit && boardUnit !== 'pts' ? ' ' + boardUnit : ''));
    paint(); placeRows(before);
    later(() => { before.forEach(p => p.shown = p.score); paint(); placeRows(after); order = after; }, 700);
    const last = !pacedGame && current.index === current.total - 1;
    $('pause').hidden = $('skip').hidden = true;
    $('ranksText').replaceChildren(...after.slice(0, 5).map(p => el('li', {textContent: `${p.name}, ${p.score} ${boardUnit || 'points'}`})));
    $('mine-rank').textContent = `${after.length} players`;
    $('boardTitle').textContent = pacedGame ? (gameMode === 'crypto_crunch' ? '> TOP HACKERS' : '🏁 Live leaderboard') : last ? '🏆 Final Top 5' : 'Top 5';
    $('next').textContent = last ? 'See final results' : 'Next question';
    if (!pacedGame) setTimeout(() => $('boardTitle').focus());
  };
  async function next(){
    const reply = await api(`/rooms/${pin}/next`, {method:'POST'});
    if (reply.status === 'ended') await finish(reply.game_result_id);
  }
  instead('next', next);

  /* ----- Blitz Racer: the question sits above the track, the server moves the cars ----- */
  const demoRace = showRace;
  showRace = () => {
    demoRace();
    clearTimeout(raceTimer);
    race.questions = Infinity;
    $('racePause').hidden = true;
    $('raceQ').hidden = false;
  };
  checkRaceOver = () => {};
  function askRace({question, seconds_left}){
    clearInterval(raceClock);
    $('rqText').textContent = question.text;
    $('rqCount').textContent = `0 of ${players} answered`;
    $('rqNext').hidden = true;
    $('rqAnswers').replaceChildren(...question.answers.map(a => {
      const colour = COLOURS[a.index];
      const li = el('li', {textContent: `${colour.shape} ${a.text}`});
      li.style.setProperty('--c', colour.c); li.style.setProperty('--on', colour.on);
      li.dataset.i = a.index;
      return li;
    }));
    raceClock = countdown(seconds_left, left => $('rqSecs').textContent = Math.ceil(left));
  }
  function nextButton(){
    const last = race.over || current.index === current.total - 1;
    $('rqNext').textContent = last ? 'See the podium' : 'Next question';
    $('rqNext').hidden = false;
  }
  function revealRace({correct_index}){
    clearInterval(raceClock);
    $('rqSecs').textContent = '';
    [...$('rqAnswers').children].forEach(li => {
      if (correct_index === null) return;
      if (+li.dataset.i === correct_index) li.textContent += ' ✓'; else li.className = 'faded';
    });
    nextButton();
  }
  instead('rqNext', async () => {
    if (race.over && !revealed) return finish((await api(`/rooms/${pin}/end`, {method:'POST'})).game_result_id);
    await next();
  });

  /* ----- results, report and export, all from the server ----- */
  async function finish(id){
    const results = await api(`/rooms/${pin}/results`);
    const report = await api(`/results/${id}/report`);
    pin = null; pacedGame = false; $('next').hidden = false; disconnect(); clearInterval(raceClock); boardInfo = null; mfeed.replaceChildren(); syncPanels();
    final = {id, results, report};
    setState('results');
  }
  showResults = () => {
    const racing = final.results.mode === 'blitz_racer';
    const unitText = window.modeUnit ? modeUnit(final.results.mode) : 'points';
    const line = p => racing && p.finished ? 'Finished' : p.score.toLocaleString('en') + (['points', 'pts'].includes(unitText) ? '' : ' ' + unitText);
    const top = final.results.leaderboard.map(r => ({...r, name: r.nickname, face: r.avatar}));
    $('standings').replaceChildren(...top.map((p, i) => el('li', {},
      el('span', {className:'place', textContent: i + 1}), Skin.span(p.face),
      el('span', {className:'who', textContent: p.name}), el('span', {className:'pts', textContent: line(p)}))));
    document.querySelector('.result-card').hidden = true;   // each player sees their own on their phone
    paintReport(final.report);
    // Coins for hosting, from the server
    let note = $('coinNote');
    if (!note){ note = el('p', {id:'coinNote'}); note.style.cssText = 'margin:0 auto 14px;width:max-content;max-width:100%;padding:8px 18px;border-radius:999px;background:#FEF3C7;color:#78350F;font-weight:800'; $('podium').before(note); }
    note.hidden = !final.results.coins;
    note.textContent = final.results.coins ? `🪙 +${final.results.coins} coins for hosting this game` : '';
    showTab('podium');
    revealPodium(top, line, p => `, ${line(p)}`);
  };
  const percentText = value => value === null ? '—' : `${value}%`;
  function paintReport(data){
    $('repPlayers').textContent = data.player_count;
    $('repScore').textContent = (data.avg_score ?? 0).toLocaleString('en');
    $('repAcc').textContent = percentText(data.avg_accuracy);
    $('qreport').replaceChildren(...data.questions.map(q => {
      const hardest = q.number === data.hardest;
      const li = el('li', {className: 'qrep' + (hardest ? ' hardest' : '')});
      if (hardest) li.append(el('span', {className:'flag-hard', textContent:'Hardest question'}));
      li.append(el('h3', {textContent: `${q.number}. ${q.text}`}));
      if (q.accuracy === null){
        const votes = q.answers.map((text, i) => text && `${text}: ${q.votes[i]}`).filter(Boolean);
        li.append(el('p', {textContent: `Poll (no right answer). ${votes.join(' · ')}`}));
        return li;
      }
      const level = q.accuracy >= 70 ? 'good-q' : q.accuracy >= 40 ? 'mid-q' : 'low-q';
      const word = {'good-q':'✓ Easy', 'mid-q':'◐ Mixed', 'low-q':'! Hard'}[level];
      const fill = el('i'); fill.style.width = `${q.accuracy}%`;
      li.append(el('div', {className:`meter ${level}`}, el('span', {ariaHidden:'true'}, fill), el('b', {textContent: `${word} · ${q.accuracy}%`})),
        el('p', {textContent: `Answer: ${q.answers[q.correct_index]} · ${q.correct} of ${q.players} got it · ${q.missed} didn’t answer`}));
      return li;
    }));
    $('helpNote').textContent = data.avg_accuracy === null ? 'There was nothing to score.'
      : data.needs_help.length ? 'Below 50% accuracy' : 'Nobody was below 50%. Great work, everyone!';
    $('help').replaceChildren(...data.needs_help.map(p => el('li', {},
      el('span', {}, Skin.span(p.avatar), ` ${p.nickname}`),
      el('span', {textContent: `${p.accuracy}% (${p.correct} of ${p.scored})`}))));
  }
  instead('export', async () => {
    const res = await api(`/results/${final.id}/report.csv`, {raw: true});
    const url = URL.createObjectURL(await res.blob());
    const name = res.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] || 'brainblitz-report.csv';
    const link = el('a', {href: url, download: name});
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
})();
