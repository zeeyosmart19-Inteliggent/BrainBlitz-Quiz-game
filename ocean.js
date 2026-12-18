// Fishy Blob: you stand on the dock, hold to cast, something bites, and the right answer reels it in.
// The sea and sky are a WebGL shader (rolling waves, reflections, sun glitter, clouds); without WebGL it falls
// back to plain gradients. The day moves from noon to sunset as the quiz goes on.
(() => {
  const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const FRAG = `precision highp float;
uniform vec2 R; uniform float T,H,D;
float hash(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
vec2 sunAt(){return vec2(.30,mix(.40,.085,D));}
vec3 air(vec2 p){                                   // sky without clouds; p.y is height above the horizon
  float y=clamp(p.y,0.,1.2);
  vec3 hi=mix(vec3(.10,.36,.74),vec3(.17,.17,.42),D), lo=mix(vec3(.70,.88,.96),vec3(1.,.60,.36),D);
  vec3 mid=mix(vec3(.34,.64,.90),vec3(.78,.38,.45),D);
  vec3 c=mix(mix(lo,mid,smoothstep(0.,.26,y)),hi,smoothstep(.14,.8,y));
  float d=length(p-sunAt());
  return c+mix(vec3(1.,.95,.8),vec3(1.,.55,.25),D)*(.30*exp(-d*4.5)+.35*exp(-d*14.));
}
vec3 sky(vec2 p){
  vec3 c=air(p); float d=length(p-sunAt());
  c=mix(c,mix(vec3(1.,.99,.92),vec3(1.,.86,.6),D),smoothstep(.042,.034,d));
  vec2 q=vec2(p.x,1.)/(max(p.y,0.)+.22); q.x+=T*.02;
  float f=fbm(q*.95), lit=fbm(q*.95+vec2(-.16,.14));
  float cover=smoothstep(.46,.72,f)*smoothstep(.015,.16,p.y);
  vec3 bright=mix(vec3(1.),vec3(1.,.80,.66),D), dark=mix(vec3(.66,.75,.86),vec3(.50,.32,.46),D);
  return mix(c,mix(dark,bright,smoothstep(-.10,.16,f-lit+.04)),cover*.94);
}
float ridge(float x,float s,float a,float w){return a*(.35+fbm(vec2(x*s+w,w)))*smoothstep(.0,.35,noise(vec2(x*1.1+w*2.,w))-.28);}
vec3 land(vec3 c,vec2 p){                           // two rows of islands, paler the farther they are
  vec3 haze=mix(vec3(.66,.82,.90),vec3(.93,.58,.45),D);
  float a=ridge(p.x,2.2,.15,3.7), b=ridge(p.x,4.5,.085,9.2);
  c=mix(c,mix(vec3(.30,.48,.55),haze,.62),smoothstep(0.,.003,a-p.y));
  float tex=fbm(vec2(p.x*60.,p.y*90.));
  vec3 green=mix(vec3(.13,.34,.22),vec3(.26,.48,.24),tex);
  green=mix(green,vec3(.82,.74,.55),smoothstep(.012,.004,p.y));   // a strip of beach
  return mix(c,mix(green*mix(1.,.62,D),haze,.26),smoothstep(0.,.003,b-p.y));
}
vec3 swell(vec2 p,float far){                       // height, and the slope in x and y
  float a=1.,sum=0.,h=0.,k=1.15,v=1.05,th=.4; vec2 s=vec2(0.);
  for(int i=0;i<15;i++){
    vec2 d=vec2(sin(th),cos(th)); float x=dot(d,p)*k+T*v, w=exp(sin(x)-1.), dx=w*cos(x);
    p-=d*dx*a*.30; s+=d*dx*k*a; h+=w*a; sum+=a;
    th+=2.399; k*=1.21; v*=1.075; a*=mix(.82,.70,far);
  }
  return vec3(h,s)/sum;
}
void main(){
  vec2 uv=gl_FragCoord.xy/R.y; float px=uv.x-.5*R.x/R.y, y=uv.y-H; vec3 c;
  if(y>0.){ c=land(sky(vec2(px,y)),vec2(px,y)); }
  else{
    float d=-y, z=1./(d+.012); vec2 w=vec2(px*z,z)*1.9; w.y+=T*.25;
    float far=clamp(z/40.,0.,1.);
    vec3 s=swell(w,far); float calm=1./(1.+z*.055);
    vec3 n=normalize(vec3(-s.y*calm*.62,1.,-s.z*calm*.62)), v=normalize(vec3(px,-d-.10,1.));
    vec3 r=reflect(v,n); r.y=abs(r.y)+.01;
    float fres=.03+.97*pow(1.-max(dot(-v,n),0.),5.);
    vec2 up=vec2(r.x,r.y)/max(r.z,.18);
    vec3 refl=air(up);
    refl=mix(refl,refl*vec3(.45,.58,.55),smoothstep(.10,.0,up.y)*smoothstep(.3,.75,noise(vec2(px*1.1+18.4,9.2))));
    vec3 deep=mix(vec3(.00,.13,.25),vec3(.04,.08,.20),D), shallow=mix(vec3(.02,.46,.52),vec3(.10,.30,.40),D);
    vec3 body=mix(deep,shallow,smoothstep(.02,.62,d)*.62+s.x*.30);
    body+=shallow*pow(max(s.x-.42,0.)*2.1,2.)*.9;                                  // light through the crests
    c=mix(body,refl,clamp(fres,0.,1.));
    vec2 sp=sunAt(); vec3 sd=normalize(vec3(sp.x,sp.y,1.));
    float g=clamp(dot(normalize(r),sd),.0001,1.);
    c+=mix(vec3(1.,.96,.84),vec3(1.,.62,.30),D)*min(pow(g,420.)*2.6+pow(g,40.)*.22,1.6);  // sun glitter
    float foam=smoothstep(.60,.80,s.x)*smoothstep(.42,.70,noise(w*3.1+T*.3))*smoothstep(.08,.35,d);
    c=mix(c,vec3(.93,.98,1.)*mix(1.,.86,D),foam*.5);
    c=mix(c,air(vec2(px,.012)),exp(-d*34.)*.75);                                   // haze on the horizon
  }
  c=clamp(c,0.,1.);c=mix(c,c*c*(3.-2.*c),.35);
  c*=1.-.22*pow(length(gl_FragCoord.xy/R-.5)*1.25,3.);
  gl_FragColor=vec4(c,1.);
}`;

  function seaView(){
    const view = document.createElement('canvas');
    const gl = view.getContext('webgl', {antialias: false, depth: false, powerPreference: 'low-power'});
    if (!gl) return null;
    const prog = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]){
      const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(prog, s);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(prog, 'p'), 2, gl.FLOAT, false, 0, 0);
    const u = Object.fromEntries(['R', 'T', 'H', 'D'].map(n => [n, gl.getUniformLocation(prog, n)]));
    let scale = 1, slow = 0, lastDraw = 0;
    return {
      view, gone: () => gl.isContextLost(),
      size(w, h){ const most = 760 * scale; const k = Math.min(1, most / Math.max(w, h)); view.width = Math.round(w * k); view.height = Math.round(h * k); gl.viewport(0, 0, view.width, view.height); },
      draw(t, horizon, day, w, h){
        // A phone that can't keep up gets a softer picture rather than a slow one
        const now = performance.now(); if (lastDraw && now - lastDraw > 38 && now - lastDraw < 500) slow++; else slow = Math.max(0, slow - .5); lastDraw = now;
        if (slow > 25 && scale > .4){ scale *= .72; slow = 0; this.size(w, h); }
        gl.uniform2f(u.R, view.width, view.height); gl.uniform1f(u.T, t); gl.uniform1f(u.H, horizon); gl.uniform1f(u.D, day);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      free(){ gl.getExtension('WEBGL_lose_context')?.loseContext(); }
    };
  }

  window.Arcade.scenes.fishy_blob = A => {
    const {g, el, rand, clamp, ease} = A, sea = seaView();
    let Hz, ms, dockX, dockY, dock, state = 'idle', t = 0, power = 0, dir = 1, holding = false, done = 0, total = 10, day = 0;
    let bob = null, bite = {size: 1}, caught = null, rings = [], marker = null, button = null, swing = 0, splashAt = 0, bucket = [], cutAt = 0;
    const gulls = [0, 1, 2].map(i => ({x: rand(0, 1), y: rand(.05, .2), s: rand(.6, 1.1), v: rand(.012, .022), p: i * 2}));
    const shoal = Array.from({length: 9}, () => ({x: rand(.3, 1.05), z: rand(.08, .9), v: rand(.02, .06) * (Math.random() < .5 ? -1 : 1), l: rand(.5, 1.5), p: rand(0, 6)}));

    const resize = () => {
      Hz = A.H * (A.W > A.H ? .37 : .34);
      ms = clamp(Math.min(A.W * .27, A.H * .2), 78, 190);
      dockY = A.H * .575; dockX = A.W > A.H ? Math.max(A.W * .33, ms * 2) : A.W * .44;
      sea?.size(A.W, A.H); dock = buildDock();
      if (bob && state !== 'idle') bob = target(power);
    };
    const depth = y => clamp((y - Hz) / (A.H - Hz), 0, 1);                    // 0 at the horizon, 1 at your feet
    const target = p => ({x: dockX + ms * .9 + (A.W * .95 - dockX - ms * .9) * (.12 + p / 100 * .8), y: Hz + (A.H - Hz) * (.46 - .36 * p / 100)});

    /* ----- the dock, drawn once: weathered planks, posts, rope, lantern, bucket ----- */
    function buildDock(){
      const c = document.createElement('canvas'), k = Math.min(devicePixelRatio || 1, 2), w = dockX + ms * .5, h = ms * 2.6;
      c.width = w * k; c.height = h * k; c.w = w; c.h = h;
      const x = c.getContext('2d'); x.scale(k, k);
      const deck = ms * 1.2, back = deck - ms * .26, front = deck + ms * .16, thick = ms * .17, end = dockX;
      const wood = (a, b, y0, y1) => { const f = x.createLinearGradient(0, y0, 0, y1); f.addColorStop(0, a); f.addColorStop(1, b); return f; };
      const post = (px, y, pw, ph) => {
        const f = x.createLinearGradient(px, 0, px + pw, 0); f.addColorStop(0, '#3B2413'); f.addColorStop(.35, '#8A5A34'); f.addColorStop(1, '#2A180C');
        x.fillStyle = f; x.fillRect(px, y, pw, ph);
        const wet = x.createLinearGradient(0, y + ph * .45, 0, y + ph); wet.addColorStop(0, 'rgba(10,30,30,0)'); wet.addColorStop(.6, 'rgba(8,34,30,.75)'); wet.addColorStop(1, 'rgba(8,60,66,.95)');
        x.fillStyle = wet; x.fillRect(px, y + ph * .45, pw, ph * .55);
      };
      for (let px = end - ms * .42; px > -ms; px -= ms * 1.25) post(px, back, ms * .12, ms * .75);          // far posts
      for (let px = end - ms * .22; px > -ms; px -= ms * 1.25) post(px, front, ms * .17, ms * 1.05);        // near posts
      // deck boards run away from us; the far edge is shorter
      const boards = Math.ceil((end + ms) / (ms * .2));
      for (let i = 0; i < boards; i++){
        const a = end - i * ms * .2, b = a - ms * .2 + 1.4, lean = ms * .16, tone = 30 + ((i * 37) % 13);
        x.beginPath(); x.moveTo(a, front); x.lineTo(b, front); x.lineTo(b - lean, back); x.lineTo(a - lean, back); x.closePath();
        x.fillStyle = wood(`hsl(27 ${32 + i % 3 * 4}% ${tone + 18}%)`, `hsl(25 ${38 + i % 4 * 3}% ${tone + 8}%)`, back, front); x.fill();
        x.strokeStyle = 'rgba(40,20,8,.28)'; x.lineWidth = 1;                                              // grain
        for (let k2 = 1; k2 < 5; k2++){ const gx = a - ms * .2 * (k2 / 5) ; x.beginPath(); x.moveTo(gx, front); x.quadraticCurveTo(gx - lean * .4 + Math.sin(i * 3 + k2) * 3, (front + back) / 2, gx - lean, back); x.stroke(); }
        x.fillStyle = '#2B2320'; for (const v of [.14, .84]){ x.beginPath(); x.ellipse(a - ms * .1 - lean * v, front + (back - front) * v, 1.8, 1.1, 0, 0, 7); x.fill(); }
        x.fillStyle = wood(`hsl(24 42% ${tone}%)`, `hsl(22 46% ${tone - 13}%)`, front, front + thick); x.fillRect(b - 1.2, front, ms * .2, thick);    // the cut ends
        x.strokeStyle = 'rgba(20,10,4,.55)'; x.strokeRect(b - 1.2, front, ms * .2, thick);
      }
      const lit = x.createLinearGradient(0, front - 3, 0, front + 2); lit.addColorStop(0, 'rgba(255,236,200,0)'); lit.addColorStop(1, 'rgba(255,236,200,.5)'); x.fillStyle = lit; x.fillRect(0, front - 3, end, 4);
      // rope over the corner post
      const rx = end - ms * .13; post(rx - ms * .085, deck - ms * .42, ms * .17, ms * .55);
      x.fillStyle = '#A97B4E'; x.beginPath(); x.ellipse(rx, deck - ms * .42, ms * .085, ms * .03, 0, 0, 7); x.fill();
      x.lineWidth = ms * .035; for (let i = 0; i < 4; i++){ x.strokeStyle = i % 2 ? '#E3CFA0' : '#C9AF78'; x.beginPath(); x.ellipse(rx, deck - ms * (.2 + i * .033), ms * .095, ms * .03, 0, 0, 7); x.stroke(); }
      // lantern on a pole
      const lx = Math.max(ms * .22, end - ms * 1.75), ly = deck - ms * .95;
      x.strokeStyle = '#2B2320'; x.lineWidth = ms * .045; x.beginPath(); x.moveTo(lx, deck); x.lineTo(lx, ly); x.quadraticCurveTo(lx, ly - ms * .12, lx + ms * .16, ly - ms * .1); x.stroke();
      c.lantern = [lx + ms * .16, ly + ms * .03]; c.deck = deck; c.bucket = [end - ms * 1.12, deck + ms * .06];
      x.fillStyle = '#2B2320'; x.fillRect(lx + ms * .1, ly - ms * .1, ms * .12, ms * .04); x.fillRect(lx + ms * .1, ly + ms * .1, ms * .12, ms * .03);
      x.fillStyle = '#FFE08A'; x.fillRect(lx + ms * .11, ly - ms * .06, ms * .1, ms * .16); x.strokeStyle = '#2B2320'; x.lineWidth = 1.5; x.strokeRect(lx + ms * .11, ly - ms * .06, ms * .1, ms * .16);
      return c;
    }
    function drawBucket(x, y){
      const w = ms * .3, h = ms * .27;
      bucket.slice(-3).forEach((f, i) => { const s = A.fish(f), fh = ms * .34; g.save(); g.translate(x + (i - 1) * w * .28, y - h * 1.02); g.rotate(1.9 + i * .28); g.drawImage(s, -fh * .6, -fh * .5, fh * 1.18, fh); g.restore(); });
      const f = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0); f.addColorStop(0, '#64748B'); f.addColorStop(.3, '#E2E8F0'); f.addColorStop(.6, '#94A3B8'); f.addColorStop(1, '#475569');
      g.fillStyle = f; g.beginPath(); g.moveTo(x - w * .5, y - h); g.lineTo(x + w * .5, y - h); g.lineTo(x + w * .38, y); g.quadraticCurveTo(x, y + h * .16, x - w * .38, y); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(30,41,59,.6)'; g.lineWidth = 1.5; for (const v of [.3, .75]){ g.beginPath(); g.ellipse(x, y - h * (1 - v), w * (.5 - .12 * v), h * .08, 0, 0, Math.PI); g.stroke(); }
      g.strokeStyle = '#CBD5E1'; g.lineWidth = 2.4; g.beginPath(); g.ellipse(x, y - h, w * .5, h * .1, 0, 0, Math.PI); g.stroke();
      if (bucket.length) A.label('×' + bucket.length, x, y - h * .45, ms * .13);
    }

    /* ----- things in the water ----- */
    const ring = (x, y, s = 1) => rings.push({x, y, t: 0, s});
    const splash = (x, y, n, power = 1) => {
      const s = .45 + depth(y);
      A.emit(x, y, n, {angle: -Math.PI / 2, spread: .9, speed: 330 * power * s, size: 6 * s + 1, life: .8, gravity: 760, color: ['#fff', '#E0F7FF', '#A5E3F5']});
      ring(x, y, power); ring(x, y, power * .6);
    };
    function shadow(x, y, len, facing, wave, alpha){
      g.save(); g.translate(x, y); g.scale(facing < 0 ? -1 : 1, 1);
      for (const [k, a] of [[1.25, .3], [1.08, .4], [.9, .6]]){
        g.globalAlpha = alpha * a; g.fillStyle = '#03202F';
        g.beginPath(); g.ellipse(0, 0, len * .5 * k, len * .13 * k, 0, 0, 7);
        g.moveTo(-len * .4, 0); g.quadraticCurveTo(-len * .6, wave * len * .04, -len * .78 * k, -len * .13 + wave * len * .09);
        g.lineTo(-len * .7, wave * len * .06); g.lineTo(-len * .78 * k, len * .13 + wave * len * .09); g.closePath(); g.fill();
      }
      g.restore(); g.globalAlpha = 1;
    }
    function rod(tipX, tipY, bend){
      const hx = dockX - ms * .22, hy = dockY - ms * .26, cx = hx + (tipX - hx) * .45 - bend * ms * .1, cy = hy + (tipY - hy) * .75 - bend * ms * .34;
      const P = u => [(1 - u) ** 2 * hx + 2 * u * (1 - u) * cx + u * u * tipX, (1 - u) ** 2 * hy + 2 * u * (1 - u) * cy + u * u * tipY];
      g.lineCap = 'round';
      for (let i = 0; i < 18; i++){ const a = P(i / 18), b = P((i + 1) / 18); g.lineWidth = ms * .042 * (1 - i / 21); g.strokeStyle = i < 4 ? '#C08A52' : i % 5 === 0 ? '#B91C1C' : '#3A2A22'; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
      const [rx, ry] = P(.2); g.fillStyle = '#334155'; g.beginPath(); g.arc(rx, ry + ms * .06, ms * .062, 0, 7); g.fill(); g.fillStyle = '#CBD5E1'; g.beginPath(); g.arc(rx, ry + ms * .06, ms * .034, 0, 7); g.fill();
      const turn = state === 'fight' || state === 'land' ? A.T * 11 : 0; g.strokeStyle = '#E2E8F0'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(rx, ry + ms * .06); g.lineTo(rx + Math.cos(turn) * ms * .09, ry + ms * .06 + Math.sin(turn) * ms * .09); g.stroke();
    }
    function line(x0, y0, x1, y1, sag){
      g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2, Math.max(y0, y1) * .5 + Math.min(y0, y1) * .5 + sag, x1, y1); g.stroke();
    }
    function floatAt(x, y, dip){
      const s = ms * (.05 + .07 * depth(y) * 2); y += dip * s;
      g.fillStyle = 'rgba(3,32,47,.35)'; g.beginPath(); g.ellipse(x, y + s * .5, s * 1.1, s * .3, 0, 0, 7); g.fill();
      g.save(); g.beginPath(); g.rect(x - s * 2, y - s * 4, s * 4, s * 4.45); g.clip();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill();
      const f = g.createLinearGradient(x - s, 0, x + s, 0); f.addColorStop(0, '#B91C1C'); f.addColorStop(.35, '#F87171'); f.addColorStop(1, '#991B1B'); g.fillStyle = f; g.beginPath(); g.arc(x, y, s, Math.PI, 0); g.fill();
      g.strokeStyle = '#1B1033'; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, s, 0, 7); g.stroke(); g.lineWidth = s * .3; g.beginPath(); g.moveTo(x, y - s); g.lineTo(x, y - s * 1.7); g.stroke(); g.restore();
    }

    /* ----- casting ----- */
    const start = () => { if (state !== 'ready' || holding) return; holding = true; power = 0; dir = 1; A.hint('Let go to cast!'); };
    const release = () => {
      if (!holding) return;
      holding = false; power = Math.round(clamp(power, 4, 100)); state = 'fly'; t = 0; swing = 1; bob = target(power);
      const where = power >= 78 ? 'Deep sea!' : power >= 42 ? 'Coral reef!' : 'Shallows';
      A.ui.replaceChildren(); A.hint(''); A.say(where, '', 900);
      A.finish({power});
    };

    const scene = {
      resize,
      destroy(){ sea?.free(); },
      tell(e){
        if (e.type === 'hooked'){ bite = e; if (state === 'ready' || state === 'idle'){ power = 25; state = 'fly'; t = 0; bob = target(power); A.ui.replaceChildren(); A.hint(''); } }
        if (e.type === 'progress'){ done = e.index; total = e.total; }
      },
      play(){
        state = 'ready'; t = 0; caught = null; bob = null; holding = false;
        marker = el('i'); const meter = el('div', 'ar-meter'); meter.append(el('span', '', 'Shallows'), el('span', '', 'Reef'), el('span', '', 'Deep'), marker);
        button = el('button', 'ar-btn', '🎣 Hold to cast'); button.type = 'button';
        button.addEventListener('pointerdown', e => { e.preventDefault(); button.setPointerCapture?.(e.pointerId); start(); });
        for (const n of ['pointerup', 'pointercancel']) button.addEventListener(n, release);
        button.addEventListener('keydown', e => { if ([' ', 'Enter'].includes(e.key) && !e.repeat){ e.preventDefault(); start(); } });
        button.addEventListener('keyup', e => { if ([' ', 'Enter'].includes(e.key)){ e.preventDefault(); release(); } });
        A.ui.append(meter, button); A.hint('Hold to charge, let go to cast. Farther out, bigger fish!');
      },
      down: start, up: release, key: (k, on) => k === 'space' && (on ? start() : release()),
      question(){ if (state !== 'fight'){ bob ||= target(power ||= 55); state = 'fight'; t = 0; } },
      verdict(right, e){
        setTimeout(() => { if (state === 'fight' || state === 'land') A.show(); }, 450);
        if (right && e.fish){
          caught = e.fish; state = 'land'; t = -.5;
        } else {
          state = 'lost'; t = -.5; cutAt = 0;
        }
      },
      frame(dt){
        t += dt; day += (clamp(done / Math.max(total - 1, 1), 0, 1) * .96 - day) * Math.min(1, dt * .5);
        if (sea && !sea.gone()){ sea.draw(A.T, 1 - Hz / A.H, day, A.W, A.H); g.drawImage(sea.view, 0, 0, A.W, A.H); }
        else {
          const s = g.createLinearGradient(0, 0, 0, A.H), k = Hz / A.H; s.addColorStop(0, '#3B82C4'); s.addColorStop(k, '#CFE9F5'); s.addColorStop(k + .001, '#3D8FA8'); s.addColorStop(1, '#063B4F'); g.fillStyle = s; g.fillRect(0, 0, A.W, A.H);
        }
        // gulls
        g.strokeStyle = day > .6 ? '#3B2A44' : '#F8FAFC'; g.lineWidth = 2; g.lineCap = 'round';
        for (const b of gulls){ b.x = (b.x + b.v * dt) % 1.15; const x = b.x * A.W, y = b.y * A.H + Math.sin(A.T + b.p) * 6, w = 11 * b.s, f = Math.sin(A.T * 5 + b.p) * 5 * b.s; g.beginPath(); g.moveTo(x - w, y - f); g.quadraticCurveTo(x - w * .4, y - 4 * b.s, x, y); g.quadraticCurveTo(x + w * .4, y - 4 * b.s, x + w, y - f); g.stroke(); }
        // fish passing below the surface
        for (const f of shoal){
          f.x += f.v * dt; if (f.x > 1.15) f.x = -.1; if (f.x < -.15) f.x = 1.1;
          const y = Hz + (A.H - Hz) * (.12 + f.z * .8), s = .25 + depth(y); shadow(f.x * A.W, y, ms * .55 * f.l * s, f.v, Math.sin(A.T * 6 + f.p), .42);
        }
        // ripples round the posts and from splashes
        if (Math.random() < dt * 1.6) ring(dockX - ms * .14, dockY + ms * 1.02, .35);
        rings = rings.filter(r => (r.t += dt) < 1.7);
        for (const r of rings){ const s = (.35 + depth(r.y)) * ms * r.s * (.15 + r.t * .75); g.strokeStyle = `rgba(255,255,255,${.6 * (1 - r.t / 1.7)})`; g.lineWidth = 2; g.beginPath(); g.ellipse(r.x, r.y, s, s * .26, 0, 0, 7); g.stroke(); }

        if (holding){ power += dir * dt * (55 + power * .9); if (power >= 100){ power = 100; dir = -1; } if (power <= 0){ power = 0; dir = 1; } marker.style.left = power + '%'; }
        const hx = dockX - ms * .22, hy = dockY - ms * .26, len = ms * 1.2;
        let angle = -.95, bend = .25, tip, dip = Math.sin(A.T * 2.4) * .2, size = (.55 + bite.size * .28);
        if (holding) angle = -.95 - 1.15 * (power / 100);
        if (state === 'fly' && t < .5) angle = -2.1 + 1.75 * ease(t / .28);
        if (state === 'fight'){ angle = -.7 + Math.sin(A.T * 9) * .05; bend = 1 + Math.sin(A.T * 7) * .2; }
        if (state === 'land'){ angle = t < 0 ? -.7 : -.7 - .75 * ease(t * 2); bend = t < 0 ? 1.2 : 1.4 - ease(t) * 1.1; }
        tip = [hx + Math.cos(angle) * len, hy + Math.sin(angle) * len];

        // under the line: the fish that is coming, biting or fighting
        if (bob && state === 'fly'){
          const k = clamp(t / .95, 0, 1);
          if (k >= 1 && !splashAt){ splashAt = 1; splash(bob.x, bob.y, 26); }
          if (t > 1.3){ const a = ease((t - 1.3) / 1.4); shadow(bob.x + (1 - a) * A.W * .28, bob.y + ms * .05 + Math.sin(t * 5) * 4 * (1 - a), ms * size * (.35 + depth(bob.y)), -1, Math.sin(A.T * 11), .85 * a); }
          if (t > 2.7){ dip = .9; if (splashAt === 1){ splashAt = 2; splash(bob.x, bob.y, 30, 1.15); A.shake(6); A.say('BITE!', 'Answer to reel it in', 1300); } }
        } else if (bob && (state === 'fight' || (state === 'land' || state === 'lost') && t < 0)){
          const a = A.T * 3.1, s = .35 + depth(bob.y);
          shadow(bob.x + Math.cos(a) * ms * .28 * s, bob.y + Math.sin(a) * ms * .09 * s, ms * size * s, -Math.sin(a), Math.sin(A.T * 15), .85);
          dip = .75 + Math.sin(A.T * 13) * .3; if (Math.random() < dt * 5) splash(bob.x + rand(-14, 14), bob.y, 5, .6);
        }
        if (state !== 'fly') splashAt = 0;

        // dock and everyone on it
        if (dock.width) g.drawImage(dock, 0, dockY - dock.deck, dock.w, dock.h);
        const [lx, ly] = dock.lantern; if (day > .35){ const r = ms * .95, f = g.createRadialGradient(lx, dockY - dock.deck + ly, 0, lx, dockY - dock.deck + ly, r); f.addColorStop(0, `rgba(255,208,110,${.55 * day})`); f.addColorStop(1, 'rgba(255,208,110,0)'); g.fillStyle = f; g.fillRect(lx - r, dockY - dock.deck + ly - r, r * 2, r * 2); }
        drawBucket(dock.bucket[0], dockY + ms * .05);
        const me = dockX - ms * .48, tug = state === 'fight' ? Math.sin(A.T * 9) * .04 + .08 : holding ? -.16 * power / 100 : state === 'fly' && t < .4 ? .2 * Math.sin(t * 8) : 0;
        const hop = state === 'land' && t > 1.2 ? Math.abs(Math.sin((t - 1.2) * 7)) * ms * .14 * Math.max(0, 1 - (t - 1.2) / 1.6) : 0;
        g.fillStyle = 'rgba(20,10,4,.35)'; g.beginPath(); g.ellipse(me, dockY + ms * .03, ms * .36, ms * .07, 0, 0, 7); g.fill();
        A.stand(A.me.avatar, me, dockY + ms * .05 - hop, ms, {lean: tug, squash: Math.sin(A.T * 2.6) * .015});
        rod(tip[0], tip[1], bend);

        // the line and the float
        if (state === 'idle' || state === 'ready'){ line(tip[0], tip[1], tip[0] + Math.sin(A.T * 2) * 4, tip[1] + ms * .42, 0); floatAt(tip[0] + Math.sin(A.T * 2) * 4, tip[1] + ms * .46, 0); }
        else if (state === 'fly'){
          const k = clamp((t - .12) / .83, 0, 1), x = tip[0] + (bob.x - tip[0]) * k, y = tip[1] + (bob.y - tip[1]) * k - Math.sin(k * Math.PI) * A.H * .2;
          line(tip[0], tip[1], x, y, k < 1 ? 10 : 34); floatAt(x, y, k < 1 ? 0 : dip);
        } else if (state === 'fight' || (t < 0 && bob)){ line(tip[0], tip[1], bob.x, bob.y, -4 + Math.sin(A.T * 30) * 2); floatAt(bob.x, bob.y, dip); }
        else if (state === 'lost'){
          if (!cutAt){ cutAt = 1; splash(bob.x, bob.y, 34, 1.2); A.say(bite.size >= 3 ? 'The big one got away!' : 'It got away!', '', 1700); }
          const k = clamp(t / .5, 0, 1); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(...tip); g.bezierCurveTo(tip[0] + 60 * (1 - k), tip[1] + 30, tip[0] - 20, tip[1] + ms * .3, tip[0] + 8, tip[1] + ms * .55); g.stroke();
          shadow(bob.x + t * A.W * .5, bob.y - t * 10, ms * size * (.35 + depth(bob.y)), 1, Math.sin(A.T * 20), Math.max(0, .85 - t * .6));
        }
      },
      over(){
        if (state !== 'land' || t < 0 || !caught) return;
        // the catch leaps out of the water, flies over and is held up beside you
        const k = ease(t / .95), show = [A.W > A.H ? dockX + ms * 1.35 : A.W * .62, dockY - ms * 1.0];
        if (!caught.shown){ caught.shown = 1; splash(bob.x, bob.y, 60, 1.7); A.shake(9); }
        const big = ms * (caught.junk ? .8 : 1 + (bite.size || 0) * .13), h = big * (.35 + .65 * k), x = bob.x + (show[0] - bob.x) * k, y = bob.y + (show[1] - bob.y) * k - Math.sin(k * Math.PI) * A.H * .16;
        const r = window.MODE_RARITY[caught.rarity] || {label: 'Junk', c: '#CBD5E1'};
        if (k > .9){ const f = g.createRadialGradient(x, y, 0, x, y, big * 1.1); f.addColorStop(0, r.c + 'CC'); f.addColorStop(1, r.c + '00'); g.fillStyle = f; g.fillRect(x - big * 1.2, y - big * 1.2, big * 2.4, big * 2.4);
          g.save(); g.translate(x, y); g.rotate(A.T * .5); g.fillStyle = 'rgba(255,255,255,.22)'; if ((bite.size || 0) >= 3) for (let i = 0; i < 10; i++){ g.rotate(Math.PI / 5); g.beginPath(); g.moveTo(0, 0); g.lineTo(-big * .12, -big * 1.2); g.lineTo(big * .12, -big * 1.2); g.fill(); } g.restore(); }
        g.save(); g.translate(x, y); g.rotate((1 - k) * 5 + Math.sin(A.T * 10) * .08);
        if (caught.junk){ g.font = `${h * .8}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(caught.icon, 0, 0); } else { g.scale(-1, 1); g.drawImage(A.fish(caught), -h * .6, -h * .5, h * 1.18, h); }
        g.restore();
        if (k > .95 && !caught.card){
          caught.card = 1; const card = el('div', 'ar-fish'); card.style.setProperty('--rc', r.c);
          card.append(el('b', '', caught.name), el('span', '', r.label), el('strong', '', `+${caught.lbs} lbs`)); A.ui.replaceChildren(card);
          if (!caught.junk) bucket.push(caught);
          if ((bite.size || 0) >= 2 && window.fxConfetti) fxConfetti(40 + bite.size * 20);
        }
      },
    };
    return scene;
  };
})();
