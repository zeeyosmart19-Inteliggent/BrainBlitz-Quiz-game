/* Tiny QR code generator (byte mode, error correction M, versions 1-10). window.BBQR.svg(text) -> SVG markup */
(function(){
  // [ecc codewords per block, [[blocks, data codewords per block], ...]]
  const EC = {1:[10,[[1,16]]],2:[16,[[1,28]]],3:[26,[[1,44]]],4:[18,[[2,32]]],5:[24,[[2,43]]],6:[16,[[4,27]]],
    7:[18,[[4,31]]],8:[22,[[2,38],[2,39]]],9:[22,[[3,36],[2,37]]],10:[26,[[4,43],[1,44]]]};
  const ALIGN = {1:[],2:[6,18],3:[6,22],4:[6,26],5:[6,30],6:[6,34],7:[6,22,38],8:[6,24,42],9:[6,26,46],10:[6,28,50]};
  const EXP = [], LOG = [];
  for (let i = 0, x = 1; i < 255; i++){ EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const mul = (a, b) => a && b ? EXP[LOG[a] + LOG[b]] : 0;

  function rs(data, n){
    let g = [1];
    for (let i = 0; i < n; i++){
      const ng = new Array(g.length + 1).fill(0);
      g.forEach((c, j) => { ng[j] ^= c; ng[j + 1] ^= mul(c, EXP[i]); });
      g = ng;
    }
    const res = new Array(n).fill(0);
    for (const b of data){
      const f = b ^ res.shift(); res.push(0);
      if (f) for (let j = 0; j < n; j++) res[j] ^= mul(g[j + 1], f);
    }
    return res;
  }

  function encode(text){
    const bytes = Array.from(new TextEncoder().encode(text));
    let ver = 0;
    for (let v = 1; v <= 10; v++){
      const cap = EC[v][1].reduce((s, [n, d]) => s + n * d, 0);
      if (4 + (v < 10 ? 8 : 16) + bytes.length * 8 <= cap * 8){ ver = v; break; }
    }
    if (!ver) throw new Error('Text too long for QR');
    const [eccLen, groups] = EC[ver];
    const cap = groups.reduce((s, [n, d]) => s + n * d, 0);
    const bits = [];
    const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
    put(4, 4); put(bytes.length, ver < 10 ? 8 : 16); bytes.forEach(b => put(b, 8));
    put(0, Math.min(4, cap * 8 - bits.length));
    while (bits.length % 8) bits.push(0);
    for (let pad = 0xEC; bits.length < cap * 8; pad ^= 0xEC ^ 0x11) put(pad, 8);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    // split into blocks, add error correction, interleave
    const blocks = []; let at = 0;
    groups.forEach(([n, d]) => { for (let i = 0; i < n; i++){ const part = data.slice(at, at + d); at += d; blocks.push([part, rs(part, eccLen)]); } });
    const out = [];
    const longest = Math.max(...blocks.map(b => b[0].length));
    for (let i = 0; i < longest; i++) blocks.forEach(b => { if (i < b[0].length) out.push(b[0][i]); });
    for (let i = 0; i < eccLen; i++) blocks.forEach(b => out.push(b[1][i]));
    return {ver, codewords: out};
  }

  function matrix(text){
    const {ver, codewords} = encode(text);
    const size = 17 + ver * 4;
    const m = Array.from({length: size}, () => new Array(size).fill(false));
    const fn = Array.from({length: size}, () => new Array(size).fill(false));
    const setFn = (x, y, v) => { m[y][x] = !!v; fn[y][x] = true; };

    for (let i = 0; i < size; i++){ setFn(6, i, i % 2 === 0); setFn(i, 6, i % 2 === 0); }
    const finder = (cx, cy) => {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++){
        const x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        setFn(x, y, d !== 2 && d !== 4);
      }
    };
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    const pos = ALIGN[ver];
    pos.forEach((cy, i) => pos.forEach((cx, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === pos.length - 1) || (i === pos.length - 1 && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++)
        setFn(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
    const formatBits = mask => {
      const d = mask; let rem = d;                 // error level M = 00
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
      const bits = ((d << 10) | rem) ^ 0x5412;
      const b = i => (bits >> i) & 1;
      for (let i = 0; i <= 5; i++) setFn(8, i, b(i));
      setFn(8, 7, b(6)); setFn(8, 8, b(7)); setFn(7, 8, b(8));
      for (let i = 9; i < 15; i++) setFn(14 - i, 8, b(i));
      for (let i = 0; i < 8; i++) setFn(size - 1 - i, 8, b(i));
      for (let i = 8; i < 15; i++) setFn(8, size - 15 + i, b(i));
      setFn(8, size - 8, true);
    };
    formatBits(0);
    if (ver >= 7){
      let rem = ver;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >> 11) * 0x1F25);
      const bits = (ver << 12) | rem;
      for (let i = 0; i < 18; i++){
        const a = size - 11 + (i % 3), b = Math.floor(i / 3);
        setFn(a, b, (bits >> i) & 1); setFn(b, a, (bits >> i) & 1);
      }
    }
    // data bits in the zig-zag order
    let i = 0;
    for (let right = size - 1; right >= 1; right -= 2){
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++){
        const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
        if (!fn[y][x] && i < codewords.length * 8){ m[y][x] = ((codewords[i >> 3] >> (7 - (i & 7))) & 1) === 1; i++; }
      }
    }
    const MASKS = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x, y) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
      (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => (x * y) % 2 + (x * y) % 3 === 0,
      (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0, (x, y) => ((x + y) % 2 + (x * y) % 3) % 2 === 0];
    const applyMask = k => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && MASKS[k](x, y)) m[y][x] = !m[y][x]; };
    const penalty = () => {
      let p = 0;
      const line = get => {
        for (let a = 0; a < size; a++){
          let run = 1;
          for (let b = 1; b < size; b++){
            if (get(a, b) === get(a, b - 1)) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1;
          }
        }
      };
      line((a, b) => m[a][b]); line((a, b) => m[b][a]);
      for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++)
        if (m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) p += 3;
      const dark = m.flat().filter(Boolean).length;
      p += Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
      return p;
    };
    let best = 0, bestScore = Infinity;
    for (let k = 0; k < 8; k++){
      applyMask(k); formatBits(k);
      const s = penalty();
      if (s < bestScore){ bestScore = s; best = k; }
      applyMask(k);                                  // undo
    }
    if (window.BBQR_FORCE != null) best = window.BBQR_FORCE;
    applyMask(best); formatBits(best);
    return m;
  }

  function svg(text, {dark = '#1B1038', light = '#FFFFFF', quiet = 4} = {}){
    const m = matrix(text), n = m.length + quiet * 2;
    let path = '';
    m.forEach((row, y) => { let x = 0; while (x < row.length){
      if (!row[x]) { x++; continue; }
      let w = 0; while (x + w < row.length && row[x + w]) w++;
      path += `M${x + quiet} ${y + quiet}h${w}v1h-${w}z`; x += w;
    } });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" width="100%" height="100%">` +
      `<rect width="${n}" height="${n}" fill="${light}"/><path d="${path}" fill="${dark}"/></svg>`;
  }
  // Fills the lobby QR box with a code that opens the join page with the PIN filled in.
  async function show(box, caption, pin, stillWanted = () => true){
    let url;
    try {
      url = new URL('index.html', location.href);
      if (url.protocol === 'file:') throw new Error('file');
      if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname)){   // phones can't open "localhost": use the Wi-Fi address
        const lan = await (await fetch(new URL('/lan', location.href))).json().catch(() => ({}));
        if (lan.ip) url.hostname = lan.ip;
      }
      url.search = '?pin=' + pin;
    } catch (e) { url = null; }
    if (!stillWanted()) return;                     // the host moved on to another room while we waited
    if (!url){ box.textContent = 'QR needs the app running'; caption.textContent = ''; return; }
    box.innerHTML = svg(url.href);
    box.setAttribute('aria-label', 'QR code to join game ' + pin);
    caption.textContent = '';                      // the address is never shown under the code
  }
  window.BBQR = {svg, matrix, show};
})();
