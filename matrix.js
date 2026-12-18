// Crypto Crunch only: falling green code behind every screen. Starts and stops with <body data-mode="crypto_crunch">.
(() => {
  const quiet = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let canvas = null, timer = null, drops = [];
  const GLYPHS = '01{}[]<>/\\$#%&*=+-;:ABCDEF0123456789';
  const SIZE = 16;

  function start(){
    if (canvas || quiet) return;
    canvas = Object.assign(document.createElement('canvas'), {id: 'rain'});
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:36;pointer-events:none;opacity:.16';
    document.body.prepend(canvas);
    const ctx = canvas.getContext('2d');
    const fit = () => {
      canvas.width = innerWidth; canvas.height = innerHeight;
      drops = Array.from({length: Math.ceil(innerWidth / SIZE)}, () => Math.random() * -40);
    };
    fit(); addEventListener('resize', fit);
    timer = setInterval(() => {
      ctx.globalCompositeOperation = 'destination-out';          // fade the old trail
      ctx.fillStyle = 'rgba(0,0,0,.14)'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = 'source-over';
      ctx.font = `${SIZE}px ui-monospace,Menlo,monospace`;
      drops.forEach((y, i) => {
        ctx.fillStyle = y > 1 && Math.random() < .08 ? '#B6FFA6' : '#39FF14';
        ctx.fillText(GLYPHS[Math.floor(Math.random() * GLYPHS.length)], i * SIZE, y * SIZE);
        drops[i] = y * SIZE > canvas.height && Math.random() > .975 ? 0 : y + 1;
      });
    }, 70);
  }
  function stop(){ clearInterval(timer); timer = null; canvas?.remove(); canvas = null; }
  const sync = () => document.body.dataset.mode === 'crypto_crunch' ? start() : stop();
  new MutationObserver(sync).observe(document.body, {attributes: true, attributeFilter: ['data-mode']});
  sync();
})();
